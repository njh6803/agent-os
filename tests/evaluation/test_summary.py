"""평가의 숫자 가운데 모델과 서버 없이 볼 수 있는 규칙(answer-eval 03)."""

from __future__ import annotations

from dataclasses import replace
from datetime import UTC, datetime
from uuid import UUID

import pytest

from agent_os.evaluation.content import EvaluationItem, ExpectedEvidence, ReadingRule
from agent_os.evaluation.reading import AttemptReading, SourceOutcome
from agent_os.evaluation.slots import Slot
from agent_os.evaluation.store import StoredAttempt
from agent_os.evaluation.summary import (
    CheckOutcome,
    SearchCountRow,
    check_outcome,
    remaining_seconds,
    search_count_rows,
    summarize,
)

NOW = datetime(2026, 12, 27, tzinfo=UTC)
READING = ReadingRule(
    tool="search",
    document="key",
    text="text",
    title="title",
    updated_at="updated_at",
    source_line="{제목}",
)
ITEM = EvaluationItem(
    id="a", request="질문", evidence=(ExpectedEvidence(document="a.docx", passage="구절"),)
)


def _answered(read: AttemptReading) -> StoredAttempt:
    """답이 있고 도구 실패가 아닌 시도. 검사가 보는 것은 읽은 값뿐이다."""
    return StoredAttempt(
        evaluation_id=UUID(int=1),
        item_id=ITEM.id,
        round=1,
        attempt=1,
        pass_number=1,
        run_id="r1",
        started_at=NOW,
        ended_at=NOW,
        answered=True,
        failure_cause=None,
        failure_text=None,
        tool_failure=False,
        evidence_result=read.model_dump(mode="json"),
        tools_result=None,
        phrases_result=None,
        search_count=1,
        tool_call_count=1,
        model_call_count=2,
        input_tokens=0,
        output_tokens=0,
        duration_ms=0,
        denied_tools=None,
        settings_fingerprint=None,
        model_correct=None,
        model_ungrounded=None,
        model_reason=None,
        unjudged_reason=None,
        judge_pass=None,
        judge_fingerprint=None,
        judge_input_tokens=None,
        judge_output_tokens=None,
        judge_duration_ms=None,
    )


@pytest.mark.parametrize(
    ("search", "source", "outcome"),
    [
        (1, "hit", CheckOutcome.PASSED),
        (2, "hit", CheckOutcome.PASSED),
        # 기대한 문서를 적었어도 검색 결과에 그 구절이 없었으면 맞은 것이 아니다
        (None, "hit", CheckOutcome.FAILED),
        (1, "other", CheckOutcome.FAILED),
        (1, "none", CheckOutcome.FAILED),
    ],
)
def test_문서_근거_검사는_검색_적중과_출처_적중이_둘_다여야_맞은_것이다(
    search: int | None, source: SourceOutcome, outcome: CheckOutcome
) -> None:
    read = AttemptReading(search=search, found=0 if search is None else 1, source=source)
    assert check_outcome(ITEM, _answered(read)) is outcome


def test_답_없이_끝난_실행은_검색이_실패했어도_도구_실패에_세지_않는다() -> None:
    # "도구 실패"는 검색이 실패한 채로 낸 답이다. 답이 없는 자리는 "실패"에서 센다
    failed = replace(
        _answered(AttemptReading(search=None, found=0, source="none")),
        answered=False,
        tool_failure=True,
    )
    assert summarize([ITEM], 1, READING, [failed], {}).tool_failures == 0


def test_검색_횟수의_분포는_0회부터_세고_없는_횟수도_줄을_세운다() -> None:
    assert search_count_rows([2, 0, 2]) == (
        SearchCountRow(searches=0, or_more=False, runs=1),
        SearchCountRow(searches=1, or_more=False, runs=0),
        SearchCountRow(searches=2, or_more=False, runs=2),
    )


def test_줄이_열을_넘으면_마지막을_10회_이상으로_묶는다() -> None:
    rows = search_count_rows([9, 10, 11, 25])
    assert [(row.searches, row.or_more, row.runs) for row in rows][9:] == [
        (9, False, 1),
        (10, True, 3),
    ]
    assert len(rows) == 11


def test_답이_있는_실행이_없으면_줄이_없다() -> None:
    assert search_count_rows([]) == ()


def test_남은_때는_판정만_남은_자리를_판정에_걸린_시간으로_센다() -> None:
    done = replace(
        _answered(AttemptReading(search=1, found=1, source="hit")),
        duration_ms=8_000,
        judge_duration_ms=2_000,
    )
    run = Slot(ITEM, 1)
    verdict_only = Slot(ITEM, 1, judge_only=done)

    # 실행 자리 하나(실행과 판정 10초)와 판정만 남은 자리 둘(2초씩)
    assert remaining_seconds([run, verdict_only, verdict_only], [done] * 3) == 14
    assert remaining_seconds([run], [done] * 2) is None
