"""평가 저장소 어댑터가 세트와 판의 줄을 칸 전부로 읽고 쓰는지 본다(answer-eval 01, 명세 "저장").

경로의 동작(만들기, 저장, 지우기, 409)은 `tests/test_evaluation_sets_http.py`가 잰다. 여기서는 그
경로로 아직 드러나지 않는 칸(판정 기준의 수, 만든 계정과 때)이 저장소를 지나 그대로 돌아오는지
본다. 뒤 티켓이 그 칸을 채우기 시작해도 어댑터를 고치지 않아야 한다.
"""

from __future__ import annotations

from collections.abc import AsyncIterator
from dataclasses import replace
from datetime import UTC, datetime
from uuid import UUID, uuid4

import pytest_asyncio
from tools.database_for_tests import ScopedDatabase

from agent_os.adapters.postgres.database import PostgresDatabase, parse_database_url
from agent_os.evaluation.content import EvaluationItem, EvaluationSetSettings, ExpectedEvidence
from agent_os.evaluation.store import (
    EvaluationStore,
    StoredAttempt,
    StoredEvaluation,
    StoredVersion,
)

NOW = datetime(2026, 12, 24, 9, 0, tzinfo=UTC)
ITEM = EvaluationItem(
    id="a-1",
    request="휴가는 며칠인가?",
    evidence=(ExpectedEvidence(document="규정", passage="15일"),),
)


def _ignore(_message: str) -> None:
    """기다린다는 알림을 찍지 않는다."""


@pytest_asyncio.fixture
async def evaluations(database: ScopedDatabase) -> AsyncIterator[EvaluationStore]:
    url = parse_database_url(database.address.text_for(database.name))
    assert url is not None
    adapter = PostgresDatabase(url, notice=_ignore)
    try:
        yield adapter.evaluations()
    finally:
        await adapter.close()


async def test_세트와_판의_줄은_넣은_칸이_그대로_돌아온다(evaluations: EvaluationStore) -> None:
    set_id = uuid4()
    version = StoredVersion(
        version=1,
        saved_at=NOW,
        saved_by="editor.one",
        settings=EvaluationSetSettings(),
        items=(ITEM,),
        criterion_count=3,
    )
    async with evaluations.transaction() as work:
        await work.add_set(set_id, name="공개 문서", at=NOW, by="editor.one")
        await work.add_version(set_id, version)

    async with evaluations.transaction() as work:
        found = await work.find_set(set_id)
        shown = await work.find_version(set_id, 1)
        summaries = await work.list_sets()
        versions = await work.list_versions(set_id)

    assert found is not None
    assert (found.name, found.latest_version, found.created_at, found.created_by) == (
        "공개 문서",
        1,
        NOW,
        "editor.one",
    )
    assert shown == version
    assert [(one.item_count, one.criterion_count) for one in summaries] == [(1, 3)]
    assert [(one.item_count, one.criterion_count) for one in versions] == [(1, 3)]


async def _seeded_set(evaluations: EvaluationStore) -> UUID:
    set_id = uuid4()
    async with evaluations.transaction() as work:
        await work.add_set(set_id, name=str(set_id), at=NOW, by="editor.one")
        await work.add_version(
            set_id,
            StoredVersion(
                version=1,
                saved_at=NOW,
                saved_by="editor.one",
                settings=EvaluationSetSettings(),
                items=(ITEM,),
                criterion_count=0,
            ),
        )
    return set_id


def _filled_evaluation(set_id: UUID) -> StoredEvaluation:
    """칸마다 값을 채운 평가의 줄. 뒤 티켓이 채울 칸도 넣는다."""
    return StoredEvaluation(
        id=uuid4(),
        set_id=set_id,
        set_version=1,
        agent="assistant",
        agent_version="0.1.0",
        model="claude",
        model_id="claude-id",
        model_version="0.2.0",
        judge_model="judge",
        judge_model_id="judge-id",
        rounds=2,
        approved_tools=[{"server": "doc-search", "tool": "get_document"}],
        license="apache-2.0",
        quantization="int8",
        gpu="A40",
        agent_os_version="0.1.0",
        judge_instructions="판정하라",
        settings_fingerprint="abc",
        judge_fingerprint="def",
        state="interrupted",
        interruption="account_blocked",
        pass_number=2,
        queued_at=NOW,
        started_at=NOW,
        started_by="editor.one",
        last_run_by="editor.two",
        finished_at=NOW,
    )


def _filled_attempt(evaluation_id: UUID) -> StoredAttempt:
    return StoredAttempt(
        evaluation_id=evaluation_id,
        item_id="a-1",
        round=2,
        attempt=3,
        pass_number=2,
        run_id="run-1",
        started_at=NOW,
        ended_at=NOW,
        answered=False,
        failure_cause="cut_off",
        failure_text="끊겼다",
        tool_failure=True,
        evidence_result={"search": 2, "found": 1},
        tools_result={"called": ["a"]},
        phrases_result={"found": []},
        search_count=2,
        tool_call_count=3,
        model_call_count=4,
        input_tokens=5,
        output_tokens=6,
        duration_ms=7,
        denied_tools={"doc-search:get_document": 2},
        settings_fingerprint="abc",
        model_correct=True,
        model_ungrounded=False,
        model_reason="맞다",
        unjudged_reason="없음",
        judge_pass=2,
        judge_fingerprint="def",
        judge_input_tokens=8,
        judge_output_tokens=9,
        judge_duration_ms=10,
    )


async def test_평가와_시도의_줄은_칸_전부가_그대로_돌아온다(
    evaluations: EvaluationStore,
) -> None:
    set_id = await _seeded_set(evaluations)
    filled = _filled_evaluation(set_id)
    empty = replace(
        filled,
        id=uuid4(),
        approved_tools=None,
        rounds=None,
        interruption=None,
        finished_at=None,
        state="queued",
    )
    attempt = _filled_attempt(filled.id)
    blank = replace(
        attempt,
        attempt=4,
        run_id=None,
        ended_at=None,
        answered=None,
        failure_cause=None,
        evidence_result=None,
        denied_tools=None,
    )
    async with evaluations.transaction() as work:
        await work.add_evaluation(filled)
        await work.add_evaluation(empty)
        await work.add_attempt(attempt)
        await work.add_attempt(blank)

    async with evaluations.transaction() as work:
        assert await work.find_evaluation(filled.id) == filled
        assert await work.find_evaluation(uuid4()) is None
        assert sorted(await work.list_evaluations(None), key=lambda row: str(row.id)) == sorted(
            [filled, empty], key=lambda row: str(row.id)
        )
        assert await work.list_evaluations(uuid4()) == []
        assert await work.list_attempts([filled.id, empty.id]) == [attempt, blank]
        assert await work.list_attempts([]) == []


async def test_평가의_줄은_앞의_상태가_맞을_때만_고쳐_적는다(
    evaluations: EvaluationStore,
) -> None:
    set_id = await _seeded_set(evaluations)
    queued = replace(_filled_evaluation(set_id), state="queued", interruption=None)
    attempt = replace(_filled_attempt(queued.id), ended_at=None, answered=None)
    async with evaluations.transaction() as work:
        await work.add_evaluation(queued)
        await work.add_attempt(attempt)

    running = replace(queued, state="running")
    ended = replace(attempt, ended_at=NOW, answered=True)
    async with evaluations.transaction() as work:
        assert await work.replace_evaluation(running, expected="queued") is True
        assert await work.replace_evaluation(queued, expected="queued") is False
        await work.replace_attempt(ended)

    async with evaluations.transaction() as work:
        assert await work.find_evaluation(queued.id) == running
        assert await work.list_attempts([queued.id]) == [ended]
