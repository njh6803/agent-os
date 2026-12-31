"""검색 결과에서 조각을 읽고 기대한 근거를 찾았는지 가른다(명세 answer-eval "검색 결과와 출처 줄
읽기").

문서 검색 서버의 이름도 결과의 모양도 여기에 없다(ADR 0048). 평가 세트의 읽는 법에 적힌 도구 이름과
칸 이름만 쓴다.
"""

from __future__ import annotations

import unicodedata
from collections.abc import Iterator, Sequence
from dataclasses import dataclass

from pydantic import BaseModel, ConfigDict, JsonValue, TypeAdapter, ValidationError

from agent_os.evaluation.content import ExpectedEvidence, ReadingRule
from agent_os.sdk import ApprovalDenied, Event, ToolCalled

_DATE_LENGTH = 10
_JSON: TypeAdapter[JsonValue] = TypeAdapter(JsonValue)


@dataclass(frozen=True)
class Piece:
    """검색 결과에서 읽은 조각 하나. 제목과 갱신일은 없으면 빈 글이다."""

    document: str
    text: str
    title: str
    updated_at: str


# `search`는 근거를 처음 찾은 검색이 몇 번째인지이고 없으면 못 찾은 것이다
class EvidenceResult(BaseModel):
    """문서 근거 검사의 결과."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    search: int | None
    found: int


def search_failed(events: Sequence[Event], reading: ReadingRule) -> bool:
    """검색 도구를 불렀는데 성공으로 돌아온 검색이 없고, 그 가운데 서버까지 갔다가 실패로 돌아온
    것이 있는가(명세 "셈"의 도구 실패). 결과의 글이 아니라 기록으로 가른다. 적용 규칙이 비었으면
    상한을 넘었거나 연결에 없는 이름이고, `deny`면 운영자 규칙이며, `require_login`이면 로그인
    요구이고, 승인 거부 뒤 처음 오는 도구 호출은 그 결정이 답한 호출이라 서버에 가지 않았다."""
    denied = False
    reached = False
    for event in events:
        if isinstance(event, ApprovalDenied):
            denied = True
        elif isinstance(event, ToolCalled):
            refused, denied = denied, False
            if event.tool != reading.tool:
                continue
            if event.ok:
                return False
            if not refused and event.rule not in (None, "deny", "require_login"):
                reached = True
    return reached


def pieces_in(content: str, reading: ReadingRule) -> list[Piece]:
    """도구 결과를 JSON으로 읽고 안으로 내려가며, 문서 이름 칸과 본문 칸을 둘 다 글로 가진 객체를
    조각 하나로 본다. 그 객체의 안쪽은 더 보지 않는다. JSON이 아니면 조각이 없다."""
    try:
        value = _JSON.validate_json(content)
    except ValidationError:
        return []
    return list(_collect(value, reading))


def check_search(
    calls: Sequence[ToolCalled], reading: ReadingRule, evidence: Sequence[ExpectedEvidence]
) -> EvidenceResult:
    """실행의 도구 호출에서 검색 도구를 부른 차례로 세며 기대한 근거를 찾는다. 실패한 호출도 한
    번으로 세지만 그 결과에서는 찾지 않는다. 근거가 여럿이면 하나라도 찾은 검색이 적중이다."""
    found: set[int] = set()
    first: int | None = None
    searches = [call for call in calls if call.tool == reading.tool]
    for number, call in enumerate(searches, start=1):
        if not call.ok:
            continue
        pieces = pieces_in(call.content, reading)
        hits = {
            index
            for index, expected in enumerate(evidence)
            if any(_holds(piece, expected) for piece in pieces)
        }
        if hits and first is None:
            first = number
        found |= hits
    return EvidenceResult(search=first, found=len(found))


def _collect(value: JsonValue, reading: ReadingRule) -> Iterator[Piece]:
    if isinstance(value, list):
        for one in value:
            yield from _collect(one, reading)
    elif isinstance(value, dict):
        document = value.get(reading.document)
        text = value.get(reading.text)
        if isinstance(document, str) and isinstance(text, str):
            title = value.get(reading.title)
            updated_at = value.get(reading.updated_at)
            yield Piece(
                document=document,
                text=text,
                title=title if isinstance(title, str) else "",
                updated_at=updated_at[:_DATE_LENGTH] if isinstance(updated_at, str) else "",
            )
            return
        for one in value.values():
            yield from _collect(one, reading)


def _holds(piece: Piece, expected: ExpectedEvidence) -> bool:
    """문서 이름이 글자 그대로 같고 본문에 구절이 든 조각인가. 구절과 본문은 NFC로 맞추고 공백을
    모두 지운 뒤 견준다. 문서 검색 서버의 검색 평가와 같은 규칙이다."""
    return piece.document == expected.document and _squeeze(expected.passage) in _squeeze(
        piece.text
    )


def _squeeze(text: str) -> str:
    return "".join(unicodedata.normalize("NFC", text).split())
