"""평가 세트 파일(한 줄에 JSON 하나를 적은 글)을 읽어 항목과 설정과 틀린 줄을 낸다(명세 "평가 세트
파일").

파일을 저장하지 않는다. 저장은 읽어 낸 항목과 설정을 저장 경로에 보내고 그 경로가 같은 규칙
(`content`)으로 다시 본다. 틀린 줄의 항목은 결과에 싣지 않는다.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

from pydantic import JsonValue, TypeAdapter, ValidationError
from pydantic_core import ErrorDetails

from agent_os.evaluation.content import (
    MAX_ITEMS,
    MAX_VERSION_BYTES,
    NO_READING_REASON,
    UNSTORABLE_REASON,
    EvaluationItem,
    EvaluationSetSettings,
    Problem,
    item_problems,
    lacks_reading,
    reading_problems,
    under,
    unstorable_path,
    version_bytes,
)

MAX_LISTED_PROBLEMS = 100

type SettingsSource = Literal["file", "previous", "none"]

_JSON: TypeAdapter[JsonValue] = TypeAdapter(JsonValue)

# pydantic의 영문 오류를 사람이 읽을 까닭으로 바꾼다. 칸 이름이 열쇠다
_SHAPES = {
    "id": "영문, 숫자, 점, 밑줄, 붙임표로 1~64자여야 한다",
    "type": "1~40자의 글이어야 한다",
    "request": "1자 이상의 글이어야 한다",
    "evidence": "document 와 passage 를 든 객체의 목록이어야 한다",
    "document": "1자 이상의 글이어야 한다",
    "passage": "1자 이상의 글이어야 한다",
    "tools": "required 와 forbidden 을 든 객체여야 한다",
    "phrases": "required 와 forbidden 을 든 객체여야 한다",
    "required": "1자 이상의 글의 목록이어야 한다",
    "forbidden": "1자 이상의 글의 목록이어야 한다",
    "source_line": "200자까지의 글이어야 한다",
    "criterion": "1자 이상의 글이어야 한다",
    "judging_instructions": "20,000자까지의 글이어야 한다",
    "reading": "객체여야 한다",
    "settings": "객체여야 한다",
}


class SetFileTooLarge(Exception):
    """파일이 크기의 상한을 넘었다."""


@dataclass(frozen=True)
class FileProblem:
    """틀린 줄 하나. 줄에 매이지 않은 문제는 `line`이 없다."""

    line: int | None
    field: str | None
    reason: str


@dataclass(frozen=True)
class FileCheck:
    """파일에서 읽어 낸 것. `problems`는 앞의 100개이고 `problem_count`가 모든 수다."""

    items: tuple[EvaluationItem, ...]
    settings: EvaluationSetSettings
    settings_from: SettingsSource
    problems: tuple[FileProblem, ...]
    problem_count: int


def _dotted(path: tuple[str | int, ...]) -> str | None:
    return ".".join(str(part) for part in path) or None


def _reason(error: ErrorDetails) -> str:
    if error["type"] == "extra_forbidden":
        return "모르는 칸이다"
    if error["type"] == "missing":
        return "꼭 있어야 하는 칸이다"
    names = [part for part in error["loc"] if isinstance(part, str)]
    name = names[-1] if names else ""
    # 읽는 법의 칸은 근거의 같은 이름 칸(`document`)과 달리 비어 있어도 되는 글이다
    if "reading" in names[:-1] and name != "source_line":
        return "글이어야 한다"
    return _SHAPES.get(name, "칸의 꼴이 다르다")


def _shape_problems(error: ValidationError) -> list[Problem]:
    return [Problem(one["loc"], _reason(one)) for one in error.errors()]


def _settings_line(value: dict[str, JsonValue]) -> tuple[EvaluationSetSettings, list[Problem]]:
    found = [Problem((name,), "모르는 칸이다") for name in value if name != "settings"]
    try:
        settings = EvaluationSetSettings.model_validate(value["settings"])
    except ValidationError as error:
        return EvaluationSetSettings(), [*found, *under(("settings",), _shape_problems(error))]
    found.extend(under(("settings", "reading"), reading_problems(settings.reading)))
    return settings, found


def _item_line(value: dict[str, JsonValue]) -> tuple[EvaluationItem | None, list[Problem]]:
    try:
        item = EvaluationItem.model_validate(value)
    except ValidationError as error:
        return None, _shape_problems(error)
    found = item_problems(item)
    return (None, found) if found else (item, [])


def _object_of(line: str) -> dict[str, JsonValue] | str:
    """줄의 JSON 객체. 객체가 아니면 까닭의 글이다."""
    try:
        value = _JSON.validate_json(line)
    except ValidationError:
        return "JSON 으로 읽지 못했다"
    return value if isinstance(value, dict) else "JSON 객체가 아니다"


def read_set_file(text: str, previous: EvaluationSetSettings | None) -> FileCheck:
    """`text`를 읽는다. `previous`는 설정 줄이 없을 때 쓸 바탕 세트의 최신 설정이다.

    크기의 상한(글과 판의 바이트, 항목 줄의 수)을 넘으면 `SetFileTooLarge`다. 틀린 줄은 예외가
    아니라 결과에 싣는다.
    """
    if len(text.encode("utf-8")) > MAX_VERSION_BYTES:
        raise SetFileTooLarge(f"파일은 {MAX_VERSION_BYTES:,}바이트까지다")

    problems: list[FileProblem] = []

    def report(line: int | None, found: list[Problem]) -> None:
        problems.extend(FileProblem(line, _dotted(one.path), one.reason) for one in found)

    declared: EvaluationSetSettings | None = None
    broken_settings = False
    items: list[EvaluationItem] = []
    lines_of: dict[str, int] = {}
    item_lines = 0
    first = True
    for number, raw in enumerate(text.removeprefix("\ufeff").split("\n"), start=1):
        line = raw.removesuffix("\r")
        if not line.strip():
            continue
        is_first, first = first, False
        value = _object_of(line)
        if isinstance(value, str):
            item_lines += 1
            # 첫 줄은 설정 줄의 자리라, 읽지 못하면 읽는 법이 거기 적혔는지 알 수 없다
            broken_settings = broken_settings or is_first
            report(number, [Problem((), value)])
            continue
        is_settings = "settings" in value
        if not is_settings:
            item_lines += 1
        if is_settings and not is_first:
            report(number, [Problem(("settings",), "설정 줄은 첫 줄에만 적는다")])
            continue
        # 앞 줄이 다른 까닭으로 틀렸어도 그 번호는 이미 쓴 것이다
        item_id = None if is_settings else value.get("id")
        earlier = lines_of.setdefault(item_id, number) if isinstance(item_id, str) else number
        unstorable = unstorable_path(value)
        if unstorable is not None:
            broken_settings = broken_settings or is_settings
            report(number, [Problem(unstorable, UNSTORABLE_REASON)])
            if is_settings:
                declared = EvaluationSetSettings()
            continue
        if is_settings:
            declared, found = _settings_line(value)
            broken_settings = bool(found)
            report(number, found)
            continue
        item, found = _item_line(value)
        if item is not None and earlier != number:
            item, found = None, [Problem(("id",), f"{earlier}번 줄과 항목 번호가 같다")]
        report(number, found)
        if item is not None:
            items.append(item)

    if item_lines > MAX_ITEMS:
        raise SetFileTooLarge(f"항목은 {MAX_ITEMS:,}개까지다")

    source: SettingsSource
    if declared is not None:
        settings, source = declared, "file"
    elif previous is not None:
        settings, source = previous, "previous"
    else:
        settings, source = EvaluationSetSettings(), "none"
    if version_bytes(settings, items) > MAX_VERSION_BYTES:
        raise SetFileTooLarge(f"판 하나는 {MAX_VERSION_BYTES:,}바이트까지다")
    # 설정 줄이 틀렸거나 첫 줄을 읽지 못했으면 그 줄의 문제만 알린다. 읽는 법은 거기 적혀 있다
    if not broken_settings and lacks_reading(settings, items):
        line_less = FileProblem(None, "settings.reading", NO_READING_REASON)
        # 앞의 100개만 싣는데 줄에 매이지 않은 문제가 잘리지 않게 맨 앞에 둔다
        problems.insert(0, line_less)

    return FileCheck(
        items=tuple(items),
        settings=settings,
        settings_from=source,
        problems=tuple(problems[:MAX_LISTED_PROBLEMS]),
        problem_count=len(problems),
    )
