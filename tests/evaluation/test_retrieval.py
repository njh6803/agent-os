"""검색 결과에서 조각을 읽고 기대한 근거를 찾았는지 가르는 규칙.

명세 answer-eval "검색 결과와 출처 줄 읽기"의 조각 찾기, 검색 적중, 몇 번째 검색인가다. 검색 서버의
이름도 결과의 모양도 코드에 없고 평가 세트의 읽는 법에 적힌 이름만 쓴다.
"""

from __future__ import annotations

import json
import unicodedata
from datetime import UTC, datetime

import pytest

from agent_os.evaluation.content import ExpectedEvidence, ReadingRule
from agent_os.evaluation.retrieval import (
    EvidenceResult,
    Piece,
    check_search,
    pieces_in,
    search_failed,
)
from agent_os.sdk import AppliedRule, ApprovalDenied, Event, Principal, RunId, ToolCalled

READING = ReadingRule(
    tool="search",
    document="key",
    text="text",
    title="title",
    updated_at="updated_at",
    source_line="{번호}. {제목}",
)
NOW = datetime(2026, 12, 25, 9, 0, tzinfo=UTC)


def _call(content: str, *, tool: str = "search", ok: bool = True) -> ToolCalled:
    return ToolCalled(run_id=RunId("r1"), ts=NOW, tool=tool, ok=ok, content=content)


def _results(*pieces: dict[str, str]) -> str:
    return json.dumps({"results": list(pieces)}, ensure_ascii=False)


def _evidence(document: str, passage: str) -> ExpectedEvidence:
    return ExpectedEvidence(document=document, passage=passage)


def test_문서_이름_칸과_본문_칸을_글로_가진_객체가_조각이다() -> None:
    content = json.dumps(
        {
            "page": {"hits": [{"key": "a.docx", "text": "본문", "title": "제목", "extra": 1}]},
            "note": {"key": "b.docx"},
            "number": {"key": "c.docx", "text": 3},
        }
    )
    assert pieces_in(content, READING) == [Piece("a.docx", "본문", "제목", "")]


def test_조각의_안쪽은_더_보지_않는다() -> None:
    content = json.dumps(
        {"key": "a.docx", "text": "바깥", "child": {"key": "b.docx", "text": "안"}}
    )
    assert [piece.document for piece in pieces_in(content, READING)] == ["a.docx"]


def test_갱신일은_앞의_열_글자만_쓴다() -> None:
    content = _results({"key": "a", "text": "t", "updated_at": "2026-10-01T02:30:00Z"})
    assert pieces_in(content, READING)[0].updated_at == "2026-10-01"


def test_결과가_JSON_이_아니면_조각이_없다() -> None:
    assert pieces_in("서버가 죽었습니다", READING) == []


def test_첫_검색에서_찾으면_첫_검색_적중이다() -> None:
    calls = [_call(_results({"key": "a.docx", "text": "병가는 연 30일까지 쓴다"}))]
    result = check_search(calls, READING, [_evidence("a.docx", "병가는 연 30일까지")])
    assert result == EvidenceResult(search=1, found=1)


def test_다시_검색해_찾으면_몇_번째_검색인지_적는다() -> None:
    calls = [
        _call(_results({"key": "b.docx", "text": "다른 문서"})),
        _call("서버 오류", ok=False),
        _call(_results({"key": "a.docx", "text": "병가는 연 30일까지"})),
    ]
    result = check_search(calls, READING, [_evidence("a.docx", "병가는 연 30일까지")])
    # 실패한 호출도 한 번으로 센다
    assert result == EvidenceResult(search=3, found=1)


def test_검색_도구가_아닌_호출은_세지_않는다() -> None:
    calls = [
        _call(_results({"key": "a.docx", "text": "병가"}), tool="get_document"),
        _call(_results({"key": "a.docx", "text": "병가"})),
    ]
    assert check_search(calls, READING, [_evidence("a.docx", "병가")]).search == 1


def test_못_찾으면_검색이_없고_찾은_근거가_0_이다() -> None:
    calls = [_call(_results({"key": "a.docx", "text": "병가는 연 20일"}))]
    result = check_search(calls, READING, [_evidence("a.docx", "병가는 연 30일")])
    assert result == EvidenceResult(search=None, found=0)


def test_검색하지_않았으면_못_찾은_것이다() -> None:
    assert check_search([], READING, [_evidence("a.docx", "병가")]) == EvidenceResult(
        search=None, found=0
    )


def test_근거가_여럿이면_찾은_수를_따로_센다() -> None:
    calls = [
        _call(_results({"key": "a.docx", "text": "첫 구절"})),
        _call(_results({"key": "a.docx", "text": "첫 구절"}, {"key": "b.docx", "text": "둘째"})),
    ]
    evidence = [
        _evidence("a.docx", "첫 구절"),
        _evidence("b.docx", "둘째"),
        _evidence("c.docx", "셋째"),
    ]
    assert check_search(calls, READING, evidence) == EvidenceResult(search=1, found=2)


def test_문서_이름은_글자_그대로_같아야_한다() -> None:
    calls = [_call(_results({"key": "A.docx", "text": "병가"}))]
    assert check_search(calls, READING, [_evidence("a.docx", "병가")]).search is None


def test_구절은_NFC_로_맞추고_공백을_지운_뒤_견준다() -> None:
    decomposed = unicodedata.normalize("NFD", "병가는 연\n30일")
    calls = [_call(_results({"key": "a.docx", "text": decomposed}))]
    result = check_search(calls, READING, [_evidence("a.docx", "병가는 연30일")])
    assert result.search == 1


def test_실패한_호출의_결과에서는_찾지_않는다() -> None:
    calls = [_call(_results({"key": "a.docx", "text": "병가"}), ok=False)]
    assert check_search(calls, READING, [_evidence("a.docx", "병가")]).search is None


def _denied() -> ApprovalDenied:
    return ApprovalDenied(run_id=RunId("r1"), ts=NOW, approver=Principal("worker"), reason="")


def _search(*, ok: bool, rule: AppliedRule | None = "allow", tool: str = "search") -> ToolCalled:
    return ToolCalled(run_id=RunId("r1"), ts=NOW, tool=tool, ok=ok, rule=rule)


@pytest.mark.parametrize(
    ("events", "failed"),
    [
        ([_search(ok=False)], True),
        ([_search(ok=False, rule="ask")], True),
        ([_search(ok=False), _search(ok=True)], False),
        ([_search(ok=True)], False),
        ([], False),
        ([_search(ok=False, tool="get_document")], False),
        # 서버까지 가지 않은 넷: 상한을 넘었거나 없는 이름, 규칙이 막음, 로그인 요구, 승인을 거부함
        ([_search(ok=False, rule=None)], False),
        ([_search(ok=False, rule="deny")], False),
        ([_search(ok=False, rule="require_login")], False),
        ([_denied(), _search(ok=False, rule="ask")], False),
        # 거부는 바로 다음 도구 호출 하나에만 걸린다
        ([_denied(), _search(ok=False, rule="ask", tool="get_document"), _search(ok=False)], True),
    ],
)
def test_검색이_서버까지_갔다가_실패하고_성공한_검색이_없으면_도구_실패다(
    events: list[Event], *, failed: bool
) -> None:
    assert search_failed(events, READING) is failed
