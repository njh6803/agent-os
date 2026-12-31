"""평가 세트의 내용: 평가 세트 설정과 평가 항목의 모양, 그리고 저장과 파일 검사가 함께 쓰는 규칙.

칸의 꼴(타입, 길이, 패턴, 모르는 칸)은 pydantic 모델이 본다. 여러 칸에 걸친 규칙은 아래 함수가 보고
어긋난 칸의 자리(`Problem.path`)와 까닭을 낸다. 저장 경로는 본문 전체에, 파일 검사는 줄마다 같은
함수를 건다(명세 "평가 세트 파일").
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, JsonValue

from agent_os.evaluation.plain_text import plain

MAX_ITEMS = 1000
# 설정과 항목을 파일의 형식으로 적은 크기다. 값의 근거는 명세 "평가 세트 파일"의 "크기의 근거"다
MAX_VERSION_BYTES = 500_000
MAX_TYPE_LENGTH = 40
MAX_SOURCE_LINE_LENGTH = 200
MAX_NAME_LENGTH = 100
MAX_JUDGING_INSTRUCTIONS_LENGTH = 20_000
MAX_VERDICT_REASON_LENGTH = 2_000
ITEM_ID_PATTERN = r"^[A-Za-z0-9._-]{1,64}$"

NO_READING_REASON = "문서 근거 검사가 있는데 읽는 법이 비어 있다"
# 값이 0인 글자와 짝 없는 서로게이트는 PostgreSQL의 JSONB가 받지 않는다
UNSTORABLE_REASON = "저장할 수 없는 글자(값이 0인 글자나 짝 없는 서로게이트)가 들었다"
_UNSTORABLE = re.compile("[\x00\ud800-\udfff]")

_TITLE_SLOT = "{제목}"
_UPDATED_AT_SLOT = "{갱신일}"
_OPTIONAL_SLOTS = ("{번호}", "{위치}", _UPDATED_AT_SLOT)

_MODEL_CONFIG = ConfigDict(extra="forbid", frozen=True)


class ReadingRule(BaseModel):
    """검색 결과와 답의 출처 줄에서 무엇을 읽는지. 통째로 비우거나 필요한 칸을 모두 적는다."""

    model_config = _MODEL_CONFIG

    tool: str = ""
    document: str = ""
    text: str = ""
    title: str = ""
    updated_at: str = ""
    source_line: Annotated[str, Field(max_length=MAX_SOURCE_LINE_LENGTH)] = ""

    @property
    def is_empty(self) -> bool:
        return not any(
            (self.tool, self.document, self.text, self.title, self.updated_at, self.source_line)
        )


class EvaluationSetSettings(BaseModel):
    """평가 세트 설정."""

    model_config = _MODEL_CONFIG

    reading: ReadingRule = ReadingRule()
    # 판정 지시문. 비우면 제품의 기본 지시문(`judging`)을 쓴다
    judging_instructions: Annotated[str, Field(max_length=MAX_JUDGING_INSTRUCTIONS_LENGTH)] = ""


class ExpectedEvidence(BaseModel):
    """검색이 찾아야 하는 문서와 그 문서의 구절."""

    model_config = _MODEL_CONFIG

    document: Annotated[str, Field(min_length=1)]
    passage: Annotated[str, Field(min_length=1)]


_NonEmpty = Annotated[str, Field(min_length=1)]


class ExpectedTools(BaseModel):
    """꼭 불러야 하는 도구와 부르면 안 되는 도구. 이름은 트레이스에 남는 도구 이름이다."""

    model_config = _MODEL_CONFIG

    required: tuple[_NonEmpty, ...] = ()
    forbidden: tuple[_NonEmpty, ...] = ()


class ExpectedPhrases(BaseModel):
    """답에 들어 있어야 하는 말과 들어 있으면 안 되는 말."""

    model_config = _MODEL_CONFIG

    required: tuple[_NonEmpty, ...] = ()
    forbidden: tuple[_NonEmpty, ...] = ()


class EvaluationItem(BaseModel):
    """평가 항목 하나. 에이전트에게 보낼 요청과 그 실행에 거는 검사다."""

    model_config = _MODEL_CONFIG

    id: Annotated[str, Field(pattern=ITEM_ID_PATTERN)]
    type: Annotated[str, Field(min_length=1, max_length=MAX_TYPE_LENGTH)] | None = None
    request: Annotated[str, Field(min_length=1)]
    evidence: tuple[ExpectedEvidence, ...] = ()
    tools: ExpectedTools = ExpectedTools()
    phrases: ExpectedPhrases = ExpectedPhrases()
    # 판정 기준(기대하는 답의 요지). 있으면 판정 모델이 답을 판정한다
    criterion: _NonEmpty | None = None


@dataclass(frozen=True)
class Problem:
    """어긋난 칸의 자리와 까닭. 자리가 비면 그 항목이나 줄 전체다."""

    path: tuple[str | int, ...]
    reason: str


def under(prefix: tuple[str | int, ...], problems: Sequence[Problem]) -> list[Problem]:
    """문제의 자리 앞에 `prefix`를 붙인다."""
    return [Problem((*prefix, *one.path), one.reason) for one in problems]


def item_problems(item: EvaluationItem) -> list[Problem]:
    """항목 하나만 보고 아는 문제. 자리는 항목 안의 칸이다."""
    found: list[Problem] = []
    checks = (
        item.evidence,
        item.tools.required,
        item.tools.forbidden,
        item.phrases.required,
        item.phrases.forbidden,
    )
    if not any(checks) and item.criterion is None:
        found.append(Problem((), "평가 검사가 하나도 없다"))
    for index, evidence in enumerate(item.evidence):
        # 견줄 때 공백을 지우므로 공백뿐인 구절은 어느 글에나 든 것으로 세어진다
        if not "".join(evidence.passage.split()):
            found.append(Problem(("evidence", index, "passage"), "공백을 지우면 빈 구절이다"))
    required = set(item.tools.required)
    for index, name in enumerate(item.tools.forbidden):
        if name in required:
            found.append(Problem(("tools", "forbidden", index), "required 에도 있는 도구다"))
    return [*found, *_phrase_problems(item.phrases)]


def _phrase_problems(phrases: ExpectedPhrases) -> list[Problem]:
    """글귀는 견주는 꼴(`plain`)로 본다. 지우면 비는 글귀는 어느 답에나 든 것으로 세어진다."""
    found: list[Problem] = []
    lists = (("required", phrases.required), ("forbidden", phrases.forbidden))
    for side, texts in lists:
        for index, text in enumerate(texts):
            if not plain(text):
                found.append(
                    Problem(
                        ("phrases", side, index),
                        "공백과 별표와 밑줄과 백틱을 지우면 빈 글귀다",
                    )
                )
    required = {plain(text) for text in phrases.required} - {""}
    for index, text in enumerate(phrases.forbidden):
        if plain(text) in required:
            found.append(Problem(("phrases", "forbidden", index), "required 에도 있는 글귀다"))
    return found


def reading_problems(reading: ReadingRule) -> list[Problem]:
    """읽는 법의 문제. 자리는 읽는 법 안의 칸이다."""
    if reading.is_empty:
        return []
    found: list[Problem] = []
    required = (
        ("tool", reading.tool),
        ("document", reading.document),
        ("text", reading.text),
        ("title", reading.title),
        ("source_line", reading.source_line),
    )
    for name, value in required:
        if not value:
            found.append(Problem((name,), "읽는 법을 적으면 꼭 있어야 하는 칸이다"))
    shape = reading.source_line
    if shape and shape.count(_TITLE_SLOT) != 1:
        found.append(Problem(("source_line",), f"{_TITLE_SLOT} 이 꼭 한 번 들어야 한다"))
    for slot in _OPTIONAL_SLOTS:
        if shape.count(slot) > 1:
            found.append(Problem(("source_line",), f"{slot} 은 두 번 적지 못한다"))
    if _UPDATED_AT_SLOT in shape and not reading.updated_at:
        found.append(Problem(("updated_at",), f"모양에 {_UPDATED_AT_SLOT} 이 있으면 적어야 한다"))
    return found


def lacks_reading(settings: EvaluationSetSettings, items: Sequence[EvaluationItem]) -> bool:
    """문서 근거 검사가 든 항목이 있는데 읽는 법이 비었는가."""
    return settings.reading.is_empty and any(item.evidence for item in items)


def version_bytes(settings: EvaluationSetSettings, items: Sequence[EvaluationItem]) -> int:
    """설정 줄과 항목 줄을 파일의 형식으로 적은 UTF-8 크기. 비운 칸은 적지 않는다."""
    lines = ['{"settings":' + settings.model_dump_json(exclude_defaults=True) + "}"]
    lines.extend(item.model_dump_json(exclude_defaults=True) for item in items)
    return sum(len(line.encode("utf-8")) + 1 for line in lines)


def criterion_count(items: Sequence[EvaluationItem]) -> int:
    """판정 기준이 붙은 항목의 수."""
    return sum(item.criterion is not None for item in items)


def content_problems(
    settings: EvaluationSetSettings, items: Sequence[EvaluationItem]
) -> list[Problem]:
    """저장이 거절할 것 모두. 자리는 저장 본문(`settings`, `items`)의 칸이다."""
    found = under(("settings", "reading"), reading_problems(settings.reading))
    if len(items) > MAX_ITEMS:
        found.append(Problem(("items",), f"항목은 {MAX_ITEMS:,}개까지다"))
        return found
    seen: set[str] = set()
    for index, item in enumerate(items):
        found.extend(under(("items", index), item_problems(item)))
        if item.id in seen:
            found.append(Problem(("items", index, "id"), "앞의 항목과 번호가 같다"))
        seen.add(item.id)
    if lacks_reading(settings, items):
        found.append(Problem(("settings", "reading"), NO_READING_REASON))
    if version_bytes(settings, items) > MAX_VERSION_BYTES:
        found.append(Problem(("items",), f"판 하나는 {MAX_VERSION_BYTES:,}바이트까지다"))
    return found


def replace_unstorable(text: str) -> str:
    """저장할 수 없는 글자만 대체 글자(U+FFFD)로 바꾼다. 모델과 도구가 낸 글은 거절할 곳이 없어
    바꿔 적는다."""
    return _UNSTORABLE.sub("\ufffd", text)


def unstorable_path(value: JsonValue) -> tuple[str | int, ...] | None:
    """데이터베이스가 받지 못하는 글자가 든 첫 자리. 없으면 `None`이다. 객체의 칸 이름에 든 것은
    그 객체의 자리다(깨진 이름을 자리에 싣지 않는다)."""
    if isinstance(value, str):
        return () if _UNSTORABLE.search(value) else None
    if isinstance(value, list):
        for index, one in enumerate(value):
            found = unstorable_path(one)
            if found is not None:
                return (index, *found)
    if isinstance(value, dict):
        for name, one in value.items():
            if _UNSTORABLE.search(name):
                return ()
            found = unstorable_path(one)
            if found is not None:
                return (name, *found)
    return None
