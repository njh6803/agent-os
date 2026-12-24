"""평가 저장소 어댑터가 세트와 판의 줄을 칸 전부로 읽고 쓰는지 본다(answer-eval 01, 명세 "저장").

경로의 동작(만들기, 저장, 지우기, 409)은 `tests/test_evaluation_sets_http.py`가 잰다. 여기서는 그
경로로 아직 드러나지 않는 칸(판정 기준의 수, 만든 계정과 때)이 저장소를 지나 그대로 돌아오는지
본다. 뒤 티켓이 그 칸을 채우기 시작해도 어댑터를 고치지 않아야 한다.
"""

from __future__ import annotations

from collections.abc import AsyncIterator
from datetime import UTC, datetime
from uuid import uuid4

import pytest_asyncio
from tools.database_for_tests import ScopedDatabase

from agent_os.adapters.postgres.database import PostgresDatabase, parse_database_url
from agent_os.evaluation.content import EvaluationItem, EvaluationSetSettings, ExpectedEvidence
from agent_os.evaluation.store import EvaluationStore, StoredVersion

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
