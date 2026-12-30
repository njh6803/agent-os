"""평가의 중지, 이어 돌리기, 다시 돌리기(answer-eval 명세 Testing Decisions 1의 "상태").

첫째 시험 자리(`tests/evaluation_support.py`)다. 도는 평가에 요청을 보내는 사례는 모델이 불리는 그
순간에 요청을 넣고(`HookedModel`), 살아 있는 worker는 시험이 worker 잠금을 대신 쥐어 흉내 낸다.
"""

from __future__ import annotations

import asyncio
import json
from collections.abc import AsyncIterator, Awaitable, Callable, Generator, Iterator
from contextlib import contextmanager
from dataclasses import replace
from datetime import timedelta
from pathlib import Path
from typing import TypedDict
from uuid import UUID

import pytest
import pytest_asyncio
from httpx import AsyncClient, Response
from langchain_core.language_models import LanguageModelInput
from langchain_core.messages import AIMessage
from langchain_core.runnables import RunnableConfig
from pydantic import Field
from tests.evaluation_support import (
    AUTHORIZATION,
    CHOSEN_MODEL,
    OPERATOR,
    READING,
    Rig,
    ToolAwareModel,
    item,
    login_cookie,
    model,
    rig_and_client,
    says,
    search,
)
from tests.fake_doc_search import serving
from tests.postgres_support import strings
from tools.database_for_tests import ScopedDatabase

from agent_os.adapters.backups import WorkerLockFile
from agent_os.adapters.evaluation_traces import JsonlEvaluationTraces
from agent_os.adapters.postgres.evaluations import PostgresEvaluationWork
from agent_os.evaluation.store import EvaluationState, StoredEvaluation

PARENTAL = ("parental-leave.docx", "육아휴직은 자녀 1명당 최대 1년까지")
# 가짜 검색 서버가 이 질의에는 `search_unavailable` 도구 오류로 답한다
DOWN_QUERY = "q-down"
HIT_QUERY = "육아휴직 휴직 기간 자녀 1명당 최대"
SECOND_OPERATOR = "editor.two"
NOTHING_TO_STOP = "멈출 것이 없다. 끝났거나 이미 중단된 평가다"
NOT_INTERRUPTED = "중단된 평가만 이어 돌린다"
NOT_FINISHED = "끝난 평가만 다시 돌린다"
NOTHING_TO_RETRY = "다시 돌릴 실패한 항목이나 다시 받을 판정이 없다"
RACED = "그사이 평가의 상태가 바뀌었다. 새로 고친 뒤 다시 누른다"


@pytest_asyncio.fixture
async def opened(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> AsyncIterator[tuple[Rig, AsyncClient]]:
    monkeypatch.setenv("DOC_SEARCH_AUTHORIZATION", AUTHORIZATION)
    folder = tmp_path / "doc-search"
    folder.mkdir()
    script = folder / "scripted.json"
    script.write_text(json.dumps({DOWN_QUERY: None}), encoding="utf-8")
    flags = ("--expect-authorization", AUTHORIZATION, "--scripted-results", str(script))
    with serving(folder, *flags) as server:
        async with rig_and_client(tmp_path, database, server.url) as pair:
            yield pair


class HookedModel(ToolAwareModel):
    """`n`번째 호출(0부터) 앞에 시험이 준 일을 한다. 실행이 도는 동안 서버에 요청을 보내거나 그
    실행을 실패시키는 시험이 쓴다."""

    hooks: dict[int, Callable[[], Awaitable[None]]] = Field(
        default_factory=dict[int, Callable[[], Awaitable[None]]]
    )
    calls: int = 0

    async def ainvoke(
        self,
        input: LanguageModelInput,
        config: RunnableConfig | None = None,
        *,
        stop: list[str] | None = None,
        **kwargs: object,
    ) -> AIMessage:
        hook = self.hooks.get(self.calls)
        self.calls += 1
        if hook is not None:
            await hook()
        return await super().ainvoke(input, config, stop=stop)


def _answers(*texts: str) -> Iterator[AIMessage]:
    return iter([says(text) for text in texts])


async def _fail() -> None:
    raise RuntimeError("모델이 답하지 못했다")


@contextmanager
def _live_worker(rig: Rig) -> Generator[None]:
    """worker 프로세스가 쥐는 잠금을 시험이 쥔다. 서버는 worker가 떠 있다고 본다."""
    held = WorkerLockFile(rig.backups).try_hold()
    assert held is not None
    try:
        yield
    finally:
        held.release()


class _Row(TypedDict):
    id: str
    state: str
    interruption: str | None
    ahead: int | None
    finished_count: int
    failed_count: int
    retry_runs: int


class _Numbers(TypedDict):
    search_hit: dict[str, int] | None
    tool_failures: int
    first_failed_count: int
    rerun_count: int


class _Detail(_Row):
    pass_number: int
    last_run_by: str
    remaining_seconds: int | None
    numbers: _Numbers


class _Attempt(TypedDict):
    attempt: int
    run_id: str | None


class _Item(TypedDict):
    item_id: str
    attempts: list[_Attempt]


async def _new_set(client: AsyncClient, count: int) -> str:
    items = [item(f"i{number}", f"{number}번 질문", PARENTAL) for number in range(count)]
    created = await client.post(
        "/evaluation-sets",
        json={"name": "휴가 규정", "settings": {"reading": READING}, "items": items},
    )
    assert created.status_code == 201, created.text
    return created.json()["id"]


async def _start(client: AsyncClient, set_id: str) -> str:
    started = await client.post(
        "/evaluations",
        json={"set_id": set_id, "version": 1, "agent": "assistant", "model": CHOSEN_MODEL},
    )
    assert started.status_code == 202, started.text
    return started.json()["id"]


async def _act(client: AsyncClient, evaluation_id: str, action: str) -> _Row:
    response = await client.post(f"/evaluations/{evaluation_id}/{action}")
    assert response.status_code == 202, response.text
    return response.json()


def _refusal(response: Response, status: int) -> str:
    assert response.status_code == status, response.text
    return response.json()["message"]


async def _refused(client: AsyncClient, evaluation_id: str, action: str, status: int = 409) -> str:
    return _refusal(await client.post(f"/evaluations/{evaluation_id}/{action}"), status)


async def _detail(client: AsyncClient, evaluation_id: str) -> _Detail:
    response = await client.get(f"/evaluations/{evaluation_id}")
    assert response.status_code == 200, response.text
    return response.json()


async def _attempts(client: AsyncClient, evaluation_id: str) -> dict[str, list[_Attempt]]:
    response = await client.get(f"/evaluations/{evaluation_id}/items")
    assert response.status_code == 200, response.text
    items: list[_Item] = response.json()["items"]
    return {one["item_id"]: one["attempts"] for one in items}


async def _record(rig: Rig, evaluation_id: str) -> StoredEvaluation:
    async with rig.evaluations.transaction() as work:
        record = await work.find_evaluation(UUID(evaluation_id))
    assert record is not None
    return record


async def _force_state(rig: Rig, evaluation_id: str, state: EvaluationState) -> None:
    """worker가 그 상태를 남기고 죽은 모양을 저장소에 직접 적는다."""
    record = await _record(rig, evaluation_id)
    async with rig.evaluations.transaction() as work:
        assert await work.replace_evaluation(replace(record, state=state), expected=record.state)


async def _run(rig: Rig, chosen: ToolAwareModel) -> None:
    worker, _ = rig.worker(chosen)
    assert await worker.run_next() is True


async def test_기다리던_평가의_중지는_바로_중단됨이고_이어_돌리면_줄의_끝에_선다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    set_id = await _new_set(client, 1)
    first = await _start(client, set_id)
    second = await _start(client, set_id)

    stopped = await _act(client, first, "stop")
    assert (stopped["state"], stopped["interruption"], stopped["ahead"]) == (
        "interrupted",
        "stopped",
        None,
    )
    assert await _refused(client, first, "stop") == NOTHING_TO_STOP

    other = await login_cookie(client, rig.accounts, SECOND_OPERATOR)
    response = await client.post(f"/evaluations/{first}/resume", headers={"Cookie": other})
    assert response.status_code == 202, response.text
    resumed: _Row = response.json()
    # 먼저 시작했어도 이어 돌리면 뒤에 선다
    assert (resumed["state"], resumed["interruption"], resumed["ahead"]) == ("queued", None, 1)
    assert (await _detail(client, second))["ahead"] == 0

    await _run(rig, model(says("답")))
    assert (await _detail(client, second))["state"] == "finished"
    assert (await _detail(client, first))["state"] == "queued"
    await _run(rig, model(says("답")))

    detail = await _detail(client, first)
    assert (detail["state"], detail["last_run_by"]) == ("finished", SECOND_OPERATOR)
    assert (await _detail(client, second))["last_run_by"] == OPERATOR
    ((attempt,),) = (await _attempts(client, first)).values()
    run = await client.get(f"/evaluations/{first}/runs/{attempt['run_id']}")
    assert run.json()["events"][0]["requesting_account"] == SECOND_OPERATOR


async def test_도는_평가의_중지는_지금_도는_자리_뒤에_듣고_이어_돌리면_남은_자리만_돈다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    evaluation_id = await _start(client, await _new_set(client, 3))
    seen: list[str] = []

    async def stop() -> None:
        seen.append((await _act(client, evaluation_id, "stop"))["state"])
        seen.append(await _refused(client, evaluation_id, "stop"))

    with _live_worker(rig):
        # 첫 자리는 실패하고, 둘째 자리를 도는 동안 중지한다
        await _run(rig, HookedModel(messages=_answers("답"), hooks={0: _fail, 1: stop}))

    assert seen == ["stopping", "이미 중지하는 중이다"]
    detail = await _detail(client, evaluation_id)
    assert (detail["state"], detail["interruption"]) == ("interrupted", "stopped")
    assert (detail["finished_count"], detail["failed_count"]) == (2, 1)

    await _act(client, evaluation_id, "resume")
    await _run(rig, model(says("답")))

    detail = await _detail(client, evaluation_id)
    assert (detail["state"], detail["pass_number"]) == ("finished", 1)
    # 실패한 자리는 다시 돌리지 않았다
    assert (detail["finished_count"], detail["failed_count"]) == (3, 1)
    attempts = await _attempts(client, evaluation_id)
    assert [len(one) for one in attempts.values()] == [1, 1, 1]


async def test_마지막_자리를_도는_동안의_중지는_끝남이_된다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    evaluation_id = await _start(client, await _new_set(client, 1))
    seen: list[str] = []

    async def stop() -> None:
        seen.append((await _act(client, evaluation_id, "stop"))["state"])

    with _live_worker(rig):
        await _run(rig, HookedModel(messages=_answers("답"), hooks={0: stop}))

    # 콜백 안의 단언은 worker가 실패한 시도로 삼키므로 밖에서 본다
    assert seen == ["stopping"]
    detail = await _detail(client, evaluation_id)
    assert (detail["state"], detail["interruption"]) == ("finished", None)


async def test_worker가_없으면_도는_중과_중지하는_중도_바로_중단됨이다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    set_id = await _new_set(client, 1)
    running = await _start(client, set_id)
    stopping = await _start(client, set_id)
    await _force_state(rig, running, "running")
    await _force_state(rig, stopping, "stopping")

    # 둘을 함께 보낸다. 서버가 쥔 잠금을 다른 요청이 worker로 읽으면 하나가 '중지하는 중'이 된다
    rows = await asyncio.gather(_act(client, running, "stop"), _act(client, stopping, "stop"))

    assert [(row["state"], row["interruption"]) for row in rows] == [
        ("interrupted", "stopped"),
        ("interrupted", "stopped"),
    ]
    # 서버는 잠금을 놓았다
    assert WorkerLockFile(rig.backups).worker_running() is False


async def test_worker가_없는_중지는_잠금을_쥔_채_적고_그_잠금을_worker로_읽지_않는다(
    opened: tuple[Rig, AsyncClient], monkeypatch: pytest.MonkeyPatch
) -> None:
    rig, client = opened
    evaluation_id = await _start(client, await _new_set(client, 1))
    await _force_state(rig, evaluation_id, "running")
    original = PostgresEvaluationWork.replace_evaluation
    seen: list[tuple[bool, bool]] = []

    async def watched(
        work: PostgresEvaluationWork, evaluation: StoredEvaluation, *, expected: EvaluationState
    ) -> bool:
        # 적기 직전에 worker가 뜨려 해 보고, 화면은 목록을 읽어 본다
        other = WorkerLockFile(rig.backups).try_hold()
        listing = await client.get("/evaluations")
        seen.append((other is None, listing.json()["worker_running"]))
        if other is not None:
            other.release()
        return await original(work, evaluation, expected=expected)

    monkeypatch.setattr(PostgresEvaluationWork, "replace_evaluation", watched)

    await _act(client, evaluation_id, "stop")

    assert seen == [(True, False)]


async def test_상태를_바꾸는_사이에_다른_쪽이_먼저_바꾸면_409다(
    opened: tuple[Rig, AsyncClient], monkeypatch: pytest.MonkeyPatch
) -> None:
    _, client = opened
    evaluation_id = await _start(client, await _new_set(client, 1))

    async def lost(*_arguments: object, **_keywords: object) -> bool:
        return False

    monkeypatch.setattr(PostgresEvaluationWork, "replace_evaluation", lost)

    assert await _refused(client, evaluation_id, "stop") == RACED


async def _to_resume(rig: Rig, client: AsyncClient) -> str:
    """'이어 돌리기'를 받는 평가."""
    evaluation_id = await _start(client, await _new_set(client, 1))
    await _act(client, evaluation_id, "stop")
    return evaluation_id


async def _to_retry(rig: Rig, client: AsyncClient) -> str:
    """'다시 돌리기'를 받는 평가. 항목 하나가 실패한 채 끝났다."""
    evaluation_id = await _start(client, await _new_set(client, 1))
    await _run(rig, HookedModel(messages=_answers(), hooks={0: _fail}))
    return evaluation_id


async def _until_waiting_or_done(database: ScopedDatabase, sent: asyncio.Task[object]) -> None:
    """보낸 요청이나 worker의 일이 데이터베이스의 잠금을 기다리거나 끝날 때까지 기다린다."""
    waiting = (
        "SELECT count(*) FROM pg_stat_activity "
        f"WHERE datname = '{database.name}' AND wait_event_type = 'Lock'"
    )
    async with asyncio.timeout(10):
        while not sent.done() and await strings(database, waiting) == ["0"]:
            await asyncio.sleep(0.05)


_REVIVERS = pytest.mark.parametrize(
    ("action", "prepare"), [("resume", _to_resume), ("retry", _to_retry)]
)


@_REVIVERS
async def test_지우는_사이에_온_이어_돌리기와_다시_돌리기는_404다(
    opened: tuple[Rig, AsyncClient],
    database: ScopedDatabase,
    monkeypatch: pytest.MonkeyPatch,
    action: str,
    prepare: Callable[[Rig, AsyncClient], Awaitable[str]],
) -> None:
    rig, client = opened
    evaluation_id = await prepare(rig, client)
    remove = JsonlEvaluationTraces.remove
    requests: list[asyncio.Task[Response]] = []

    async def asked_while_removing(traces: JsonlEvaluationTraces, removed: UUID) -> None:
        # 지우기가 평가의 줄을 잠근 지금 요청을 보낸다
        requests.append(asyncio.create_task(client.post(f"/evaluations/{removed}/{action}")))
        await _until_waiting_or_done(database, requests[0])
        await remove(traces, removed)

    monkeypatch.setattr(JsonlEvaluationTraces, "remove", asked_while_removing)

    deleted = await client.delete(f"/evaluations/{evaluation_id}")

    assert deleted.status_code == 204, deleted.text
    assert _refusal(await requests[0], 404) == "그런 평가가 없다"


@_REVIVERS
async def test_이어_돌리기와_다시_돌리기가_먼저면_지우기는_409다(
    opened: tuple[Rig, AsyncClient],
    database: ScopedDatabase,
    monkeypatch: pytest.MonkeyPatch,
    action: str,
    prepare: Callable[[Rig, AsyncClient], Awaitable[str]],
) -> None:
    rig, client = opened
    evaluation_id = await prepare(rig, client)
    replace_row = PostgresEvaluationWork.replace_evaluation
    requests: list[asyncio.Task[Response]] = []

    async def deleted_while_writing(
        work: PostgresEvaluationWork, evaluation: StoredEvaluation, *, expected: EvaluationState
    ) -> bool:
        # 상태를 적기 직전에 지우기를 보낸다
        requests.append(asyncio.create_task(client.delete(f"/evaluations/{evaluation_id}")))
        await _until_waiting_or_done(database, requests[0])
        return await replace_row(work, evaluation, expected=expected)

    monkeypatch.setattr(PostgresEvaluationWork, "replace_evaluation", deleted_while_writing)

    assert (await _act(client, evaluation_id, action))["state"] == "queued"

    assert _refusal(await requests[0], 409) == "끝났거나 중단된 평가만 지울 수 있다"


async def test_중지는_읽는_사이에_바뀐_바퀴와_실행_계정을_덮지_않는다(
    opened: tuple[Rig, AsyncClient], database: ScopedDatabase
) -> None:
    rig, client = opened
    evaluation_id = await _start(client, await _new_set(client, 1))
    await _force_state(rig, evaluation_id, "running")

    with _live_worker(rig):
        # 줄을 쥔 채 중지를 보내고, 그사이 평가가 한 바퀴를 더 돈 모양을 적는다
        async with rig.evaluations.transaction() as work:
            record = await work.lock_evaluation(UUID(evaluation_id))
            assert record is not None
            request = asyncio.create_task(client.post(f"/evaluations/{evaluation_id}/stop"))
            await _until_waiting_or_done(database, request)
            turned = replace(record, pass_number=2, last_run_by=SECOND_OPERATOR)
            assert await work.replace_evaluation(turned, expected="running")
        response = await request

    assert response.status_code == 202, response.text
    after = await _record(rig, evaluation_id)
    assert (after.state, after.pass_number, after.last_run_by) == ("stopping", 2, SECOND_OPERATOR)


async def test_worker가_집는_사이에_다시_줄에_선_평가의_실행_계정을_덮지_않는다(
    opened: tuple[Rig, AsyncClient], database: ScopedDatabase
) -> None:
    rig, client = opened
    evaluation_id = await _start(client, await _new_set(client, 1))
    worker, _ = rig.worker(HookedModel(messages=_answers("90일")))

    # 줄을 쥔 채 worker를 돌리고, 그사이 중지와 이어 돌리기가 모두 끝난 모양을 적는다
    async with rig.evaluations.transaction() as work:
        record = await work.lock_evaluation(UUID(evaluation_id))
        assert record is not None
        claim = asyncio.create_task(worker.run_next())
        await _until_waiting_or_done(database, claim)
        later = record.queued_at + timedelta(seconds=1)
        requeued = replace(record, queued_at=later, last_run_by=SECOND_OPERATOR)
        assert await work.replace_evaluation(requeued, expected="queued")

    assert await claim is True
    after = await _record(rig, evaluation_id)
    assert (after.state, after.last_run_by) == ("finished", SECOND_OPERATOR)


async def test_상태가_맞지_않으면_409이고_없는_평가는_404다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    evaluation_id = await _start(client, await _new_set(client, 1))
    assert await _refused(client, evaluation_id, "resume") == NOT_INTERRUPTED
    assert await _refused(client, evaluation_id, "retry") == NOT_FINISHED

    await _run(rig, model(says("답")))
    assert await _refused(client, evaluation_id, "stop") == NOTHING_TO_STOP
    assert await _refused(client, evaluation_id, "resume") == NOT_INTERRUPTED
    # 답을 받은 평가에는 다시 할 것이 없다
    assert (await _detail(client, evaluation_id))["retry_runs"] == 0
    assert await _refused(client, evaluation_id, "retry") == NOTHING_TO_RETRY

    for action in ("stop", "resume", "retry"):
        absent = await _refused(client, "00000000-0000-0000-0000-000000000000", action, 404)
        assert absent == "그런 평가가 없다"
        malformed = await client.post(f"/evaluations/not-a-uuid/{action}")
        assert malformed.status_code == 422, malformed.text
        assert malformed.json()["violations"][0]["field"] == "path.evaluation_id"


@pytest.mark.parametrize(
    ("disabled", "name"),
    [
        ('agent = ["assistant"]', "assistant"),
        (f'model = ["{CHOSEN_MODEL}"]', CHOSEN_MODEL),
        ('mcp = ["doc-search"]', "doc-search"),
        ('skill = ["cite-sources"]', "cite-sources"),
    ],
)
async def test_꺼_둔_것으로는_이어_돌리지도_다시_돌리지도_못한다(
    opened: tuple[Rig, AsyncClient], disabled: str, name: str
) -> None:
    rig, client = opened
    set_id = await _new_set(client, 1)
    stopped = await _start(client, set_id)
    await _act(client, stopped, "stop")
    failed = await _start(client, set_id)
    await _run(rig, HookedModel(messages=_answers(), hooks={0: _fail}))
    (rig.plugins / "disabled.toml").write_text(
        f'schema_version = "1"\n{disabled}\n', encoding="utf-8"
    )

    for evaluation_id, action, state in (
        (stopped, "resume", "interrupted"),
        (failed, "retry", "finished"),
    ):
        assert (await _refused(client, evaluation_id, action)).endswith(name)
        assert (await _detail(client, evaluation_id))["state"] == state


async def test_끊긴_시도만_남은_평가는_꺼진_에이전트로도_이어_돌린다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    """worker가 마지막 자리를 돌다 죽고 중지한 평가다. 이어 돌리면 worker는 그 시도를 실패로 닫을 뿐
    실행하지 않으므로 쓸 것을 보지 않는다."""
    rig, client = opened
    evaluation_id = await _start(client, await _new_set(client, 1))
    await _run(rig, model(says("답")))
    async with rig.evaluations.transaction() as work:
        (attempt,) = await work.list_attempts([UUID(evaluation_id)])
        await work.replace_attempt(replace(attempt, ended_at=None, answered=None))
    await _force_state(rig, evaluation_id, "interrupted")
    (rig.plugins / "disabled.toml").write_text(
        'schema_version = "1"\nagent = ["assistant"]\n', encoding="utf-8"
    )

    await _act(client, evaluation_id, "resume")
    await _run(rig, model())

    detail = await _detail(client, evaluation_id)
    assert (detail["state"], detail["failed_count"]) == ("finished", 1)


async def test_없는_것은_404이고_상태가_먼저다(opened: tuple[Rig, AsyncClient]) -> None:
    rig, client = opened
    evaluation_id = await _start(client, await _new_set(client, 1))
    await _act(client, evaluation_id, "stop")
    manifest = rig.plugins / "models" / CHOSEN_MODEL / "plugin.toml"
    manifest.unlink()

    assert await _refused(client, evaluation_id, "resume", 404) == "그런 모델이 없다"
    # 상태가 맞지 않으면 쓸 것을 보기 전에 409다
    assert await _refused(client, evaluation_id, "retry") == NOT_FINISHED


async def test_다시_돌리기는_답이_없는_자리와_도구_실패인_자리만_새로_돌린다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    evaluation_id = await _start(client, await _new_set(client, 3))
    first_turns = iter(
        [search(HIT_QUERY), says("답"), search(DOWN_QUERY), says("찾지 못했습니다.")]
    )
    await _run(rig, HookedModel(messages=first_turns, hooks={4: _fail}))
    before = await _detail(client, evaluation_id)
    assert (before["retry_runs"], before["pass_number"]) == (2, 1)
    assert (before["numbers"]["first_failed_count"], before["numbers"]["rerun_count"]) == (1, 0)

    queued = await _act(client, evaluation_id, "retry")
    assert (queued["state"], queued["retry_runs"]) == ("queued", 0)
    during: list[_Detail] = []

    async def read() -> None:
        during.append(await _detail(client, evaluation_id))

    second_turns = iter([search(HIT_QUERY), says("답"), search(HIT_QUERY, "s2"), says("답")])
    await _run(rig, HookedModel(messages=second_turns, hooks={0: read}))

    # 새 시도가 끝날 때까지 앞 시도의 결과와 비율이 남는다
    (seen,) = during
    assert (seen["state"], seen["pass_number"], seen["failed_count"]) == ("running", 2, 1)
    assert seen["numbers"]["tool_failures"] == 1
    assert seen["numbers"]["search_hit"] == before["numbers"]["search_hit"]

    after = await _detail(client, evaluation_id)
    assert (after["state"], after["failed_count"], after["retry_runs"]) == ("finished", 0, 0)
    numbers = after["numbers"]
    assert (numbers["tool_failures"], numbers["first_failed_count"], numbers["rerun_count"]) == (
        0,
        1,
        2,
    )
    attempts = await _attempts(client, evaluation_id)
    assert [[one["attempt"] for one in found] for found in attempts.values()] == [
        [1],
        [1, 2],
        [1, 2],
    ]


async def test_도구_실패인지가_빈_옛_자리는_답이_있으면_다시_돌리지_않는다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    evaluation_id = await _start(client, await _new_set(client, 1))
    await _run(rig, model(search(DOWN_QUERY), says("찾지 못했습니다.")))
    assert (await _detail(client, evaluation_id))["retry_runs"] == 1

    async with rig.evaluations.transaction() as work:
        (attempt,) = await work.list_attempts([UUID(evaluation_id)])
        await work.replace_attempt(replace(attempt, tool_failure=None))

    detail = await _detail(client, evaluation_id)
    assert (detail["retry_runs"], detail["state"]) == (0, "finished")
    assert await _refused(client, evaluation_id, "retry") == NOTHING_TO_RETRY


async def test_남은_때는_끝난_시도_셋부터_평균에_남은_자리를_곱한다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    evaluation_id = await _start(client, await _new_set(client, 5))
    estimates: list[int | None] = []

    async def read() -> None:
        async with rig.evaluations.transaction() as work:
            for attempt in await work.list_attempts([UUID(evaluation_id)]):
                if attempt.ended_at is not None:
                    await work.replace_attempt(replace(attempt, duration_ms=60_000))
        estimates.append((await _detail(client, evaluation_id))["remaining_seconds"])

    await _run(rig, HookedModel(messages=_answers(*["답"] * 5), hooks={2: read, 3: read}))

    # 둘이 끝났을 때는 비고, 셋이 끝나면 1분씩 남은 두 자리(도는 것을 센다)다
    assert estimates == [None, 120]
    # 도는 평가가 아니면 어림하지 않는다
    assert (await _detail(client, evaluation_id))["remaining_seconds"] is None
