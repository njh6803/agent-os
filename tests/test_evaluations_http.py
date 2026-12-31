"""평가를 시작하고 worker가 끝까지 돌린 결과를 읽는 길을 바깥 행동만 본다(answer-eval 02).

도우미는 `tests/evaluation_support.py`다.
"""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator, Generator, Iterator
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import NoReturn, TypedDict
from uuid import UUID, uuid4

import pytest
import pytest_asyncio
from httpx import AsyncClient
from langchain_core.messages import AIMessage
from langchain_core.messages.tool import tool_call
from sqlalchemy import text
from tests.evaluation_support import (
    AUTHORIZATION,
    CHOSEN_MODEL,
    DEFAULT_MODEL,
    OPERATOR,
    READING,
    WORKER_USER,
    Rig,
    item,
    metered,
    model,
    reads,
    rig_and_client,
    says,
    search,
)
from tests.fake_chat_model import FakeChatModel
from tests.fake_doc_search import DocSearchFixture, serving
from tests.fake_models import FakeModels
from tests.postgres_support import plain, strings
from tools.database_for_tests import ScopedDatabase

from agent_os.adapters.backups import WorkerLockFile
from agent_os.adapters.clock import SystemClock
from agent_os.adapters.jsonl import JsonlTrace
from agent_os.adapters.postgres.evaluations import PostgresEvaluationWork
from agent_os.core.ports import ChatModel
from agent_os.evaluation.store import EvaluationState, StoredAttempt, StoredEvaluation
from agent_os.sdk import ApprovalDenied, PluginManifest, RunFinished, RunId, RunStarted

PARENTAL = ("parental-leave.docx", "육아휴직은 자녀 1명당 최대 1년까지")
APPLY = ("parental-leave.docx", "휴직 개시 예정일 30일 전까지")
ABSENT = ("parental-leave.docx", "육아휴직은 자녀 1명당 최대 3년까지")

PARENTAL_QUERY = "육아휴직 휴직 기간 자녀 1명당 최대"
APPLY_QUERY = "육아휴직 신청 절차 개시 예정일 30일 전"
CAR_QUERY = "법인차량 대여 기간 예약 반납"

ITEMS = (
    item("first", "육아휴직은 얼마나 쓸 수 있나요?", PARENTAL),
    item("again", "육아휴직은 언제까지 신청하나요?", APPLY),
    item("missed", "법인차량은 며칠 빌리나요?", PARENTAL),
    item("partly", "육아휴직 기간을 알려 주세요.", PARENTAL, ABSENT),
)


@pytest.fixture
def doc_search(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Generator[DocSearchFixture]:
    monkeypatch.setenv("DOC_SEARCH_AUTHORIZATION", AUTHORIZATION)
    folder = tmp_path / "doc-search"
    folder.mkdir()
    with serving(folder, "--expect-authorization", AUTHORIZATION) as server:
        yield server


@pytest_asyncio.fixture
async def opened(
    tmp_path: Path, database: ScopedDatabase, doc_search: DocSearchFixture
) -> AsyncIterator[tuple[Rig, AsyncClient]]:
    async with rig_and_client(tmp_path, database, doc_search.url) as pair:
        yield pair


async def _start(
    client: AsyncClient, items: tuple[dict[str, object], ...], *, agent: str = "assistant"
) -> dict[str, object]:
    created = await client.post(
        "/evaluation-sets",
        json={"name": "휴가 규정", "settings": {"reading": READING}, "items": list(items)},
    )
    assert created.status_code == 201, created.text
    started = await client.post(
        "/evaluations",
        json={
            "set_id": created.json()["id"],
            "version": 1,
            "agent": agent,
            "model": CHOSEN_MODEL,
            "model_card": {"license": "apache-2.0", "quantization": "int8"},
        },
    )
    assert started.status_code == 202, started.text
    return started.json()


async def test_시작한_평가를_worker가_끝까지_돌리고_검색_적중을_읽는다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    row = await _start(client, ITEMS)
    assert (row["state"], row["slot_count"], row["finished_count"], row["ahead"]) == (
        "queued",
        4,
        0,
        0,
    )

    worker, models = rig.worker(
        model(
            search(PARENTAL_QUERY),
            says("1년입니다."),
            search(CAR_QUERY, top_k=1),
            search(APPLY_QUERY, "s2"),
            says("30일 전까지입니다."),
            search(CAR_QUERY, top_k=1),
            says("4일입니다."),
            search(PARENTAL_QUERY),
            says("1년입니다."),
        )
    )
    assert await worker.run_next() is True
    assert await worker.run_next() is False

    detail = (await client.get(f"/evaluations/{row['id']}")).json()
    assert detail["state"] == "finished"
    assert (detail["slot_count"], detail["finished_count"], detail["failed_count"]) == (4, 4, 0)
    assert detail["model"] == CHOSEN_MODEL
    assert detail["started_by"] == OPERATOR
    assert detail["conditions"] == {
        "agent_version": "0.1.0",
        "model_id": f"{CHOSEN_MODEL}-id",
        "model_version": "0.2.0",
        "model_card": {"license": "apache-2.0", "quantization": "int8", "gpu": None},
        "agent_os_version": detail["conditions"]["agent_os_version"],
        "approved_tools": [],
        "judge_model_id": None,
        "judge_instructions": None,
    }
    assert detail["conditions"]["agent_os_version"]
    assert detail["denied_tools"] == []
    assert [built.name for built in models.built] == [CHOSEN_MODEL] * 4

    page = (await client.get(f"/evaluations/{row['id']}/items")).json()
    # 답에 출처 줄이 없어 검색 적중이 있어도 문서 근거 검사를 넷 다 통과하지 못한다
    expected_counts = {
        "all": 4,
        "finished": 4,
        "remaining": 0,
        "failed": 0,
        "incorrect": 0,
        "unexpected": 4,
        "varied": 0,
    }
    assert page["counts"] == expected_counts
    shown = {one["item_id"]: one for one in page["items"]}
    assert list(shown) == ["first", "again", "missed", "partly"]
    assert shown["first"]["rounds"][0]["evidence"] == {"search": 1, "found": 1}
    assert shown["again"]["rounds"][0]["evidence"] == {"search": 2, "found": 1}
    assert shown["missed"]["rounds"][0]["evidence"] == {"search": None, "found": 0}
    assert shown["partly"]["rounds"][0]["evidence"] == {"search": 1, "found": 1}
    assert [shown[key]["evidence_count"] for key in shown] == [1, 1, 1, 2]
    assert all(one["rounds"][0]["duration_ms"] >= 0 for one in page["items"])

    traces = JsonlTrace(rig.traces / "evaluations" / str(row["id"]))
    (attempt,) = shown["first"]["attempts"]
    assert (attempt["round"], attempt["attempt"], attempt["failure_cause"]) == (1, 1, None)
    trace = traces.read(RunId(attempt["run_id"]))
    assert trace is not None
    started = trace.events[0]
    assert isinstance(started, RunStarted)
    assert (started.requesting_account, started.principal) == (OPERATOR, WORKER_USER)
    assert isinstance(trace.events[-1], RunFinished)
    # 평가 실행은 운영자의 실행 목록과 대화 목록에 나오지 않고, 실행 읽기와 이어 하기와 승인 결정
    # 경로는 404를 낸다
    run_id = attempt["run_id"]
    assert (await client.get("/traces")).json()["runs"] == []
    assert (await client.get("/conversations")).json()["conversations"] == []
    assert (await client.get(f"/traces/{run_id}")).status_code == 404
    async with rig.server.router.lifespan_context(rig.server):
        continued = await client.post(
            f"/runs/{run_id}/continuation", json={"agent": "assistant", "request": "이어서"}
        )
        decided = await client.post(
            f"/runs/{run_id}/approval", json={"decision": "approve", "pause_index": 1}
        )
    assert (continued.status_code, continued.json()["code"]) == (404, "not_found"), continued.text
    assert (decided.status_code, decided.json()["code"]) == (404, "not_found"), decided.text


# 여기부터는 구현 뒤에 더한 사례다. 지키는 줄을 망가뜨리면 빨개지는지 `tools/mutate.py`로 본다

SECRET = "SECRET-do-not-record"
TWO = (item("a", "첫 질문", PARENTAL), item("b", "둘째 질문", PARENTAL))
ASKING = "doc-search:get_document"


@pytest_asyncio.fixture
async def plain_opened(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> AsyncIterator[tuple[Rig, AsyncClient]]:
    monkeypatch.setenv("DOC_SEARCH_AUTHORIZATION", AUTHORIZATION)
    folder = tmp_path / "doc-search"
    folder.mkdir()
    with serving(folder, "--expect-authorization", AUTHORIZATION, "--plain-search") as server:
        async with rig_and_client(tmp_path, database, server.url) as pair:
            yield pair


class _Attempt(TypedDict):
    round: int
    attempt: int
    run_id: str | None
    failure_cause: str | None
    failure_text: str | None


class _Round(TypedDict):
    evidence: dict[str, int | None] | None


class _Item(TypedDict):
    item_id: str
    attempts: list[_Attempt]
    rounds: list[_Round]


class _Denied(TypedDict):
    tool: str
    count: int


class _Detail(TypedDict):
    state: str
    finished_count: int
    failed_count: int
    denied_tools: list[_Denied]


class _Row(TypedDict):
    id: str
    ahead: int | None


class _Violation(TypedDict):
    field: str


class _Refusal(TypedDict):
    code: str
    message: str
    violations: list[_Violation]


class _Listing(TypedDict):
    worker_running: bool
    total: int
    active: list[_Row]
    evaluations: list[_Row]
    next_cursor: str | None


async def _read(client: AsyncClient, row: dict[str, object]) -> tuple[_Detail, dict[str, _Item]]:
    detail = await client.get(f"/evaluations/{row['id']}")
    page = await client.get(f"/evaluations/{row['id']}/items")
    assert (detail.status_code, page.status_code) == (200, 200)
    items: list[_Item] = page.json()["items"]
    read: _Detail = detail.json()
    return read, {one["item_id"]: one for one in items}


async def _stored(rig: Rig, row: dict[str, object]) -> dict[str, StoredAttempt]:
    """항목마다의 마지막 시도 줄. 응답에 아직 없는 칸(토큰)을 본다."""
    async with rig.evaluations.transaction() as work:
        attempts = await work.list_attempts([UUID(str(row["id"]))])
    return {one.item_id: one for one in sorted(attempts, key=lambda one: one.attempt)}


async def test_JSON이_아닌_검색_결과는_적중이_없다(
    plain_opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = plain_opened
    row = await _start(client, (item("a", "첫 질문", PARENTAL),))
    worker, _ = rig.worker(model(search(PARENTAL_QUERY), says("1년입니다.")))
    assert await worker.run_next()

    detail, shown = await _read(client, row)
    assert (detail["state"], detail["failed_count"]) == ("finished", 0)
    assert shown["a"]["rounds"][0]["evidence"] == {"search": None, "found": 0}
    assert (await _stored(rig, row))["a"].search_count == 1


async def test_도는_동안_매니페스트가_깨지면_남은_자리는_실패로_적고_평가가_끝난다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    row = await _start(client, TWO)

    def turns() -> Iterator[AIMessage]:
        yield search(PARENTAL_QUERY)
        (rig.plugins / "agents/assistant/plugin.toml").write_text("깨짐 [", encoding="utf-8")
        yield says("1년입니다.")

    worker, _ = rig.worker(FakeChatModel(messages=turns()))
    assert await worker.run_next()

    detail, shown = await _read(client, row)
    assert (detail["state"], detail["finished_count"], detail["failed_count"]) == ("finished", 2, 1)
    (broken,) = shown["b"]["attempts"]
    assert (broken["failure_cause"], broken["run_id"]) == ("not_started", None)
    assert broken["failure_text"] and "\n" not in broken["failure_text"]
    assert shown["b"]["rounds"][0]["evidence"] is None
    failed = await client.get(f"/evaluations/{row['id']}/items", params={"show": "failed"})
    assert [one["item_id"] for one in failed.json()["items"]] == ["b"]
    remaining = await client.get(f"/evaluations/{row['id']}/items", params={"show": "remaining"})
    assert remaining.json()["items"] == []


async def test_승인에서_멈춘_사이_에이전트가_꺼지면_끊김으로_적고_거기까지의_토큰이_남는다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    row = await _start(client, (item("a", "첫 질문", PARENTAL),))

    def turns() -> Iterator[AIMessage]:
        (rig.plugins / "disabled.toml").write_text(
            'schema_version = "1"\nagent = ["assistant"]\n', encoding="utf-8"
        )
        call = tool_call(name="get_document", args={"document_id": "none"}, id="g1")
        usage = {"input_tokens": 11, "output_tokens": 7, "total_tokens": 18}
        yield AIMessage(content="", tool_calls=[call], usage_metadata=usage)

    worker, _ = rig.worker(FakeChatModel(messages=turns()))
    assert await worker.run_next()

    detail, shown = await _read(client, row)
    assert (detail["state"], detail["failed_count"]) == ("finished", 1)
    (cut,) = shown["a"]["attempts"]
    assert cut["failure_cause"] == "cut_off"
    assert cut["run_id"] is not None and cut["failure_text"]
    stored = (await _stored(rig, row))["a"]
    assert (stored.input_tokens, stored.output_tokens) == (11, 7)


class _FailingFirst(FakeModels):
    """첫 만들기에서 뜻하지 않은 예외를 낸다."""

    def build(self, manifest: PluginManifest) -> ChatModel:
        if not self.built:
            self.built.append(manifest)
            raise RuntimeError(SECRET)
        return super().build(manifest)


async def test_뜻하지_않은_예외로_끝나도_다음_자리가_돌고_예외의_글은_어디에도_없다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    row = await _start(client, TWO)
    chosen = model(says("답"))
    worker, _ = rig.worker(chosen, models=_FailingFirst(chosen))
    assert await worker.run_next()

    detail, shown = await _read(client, row)
    assert (detail["state"], detail["finished_count"], detail["failed_count"]) == ("finished", 2, 1)
    (first,) = shown["a"]["attempts"]
    assert (first["failure_cause"], first["failure_text"]) == ("not_started", "RuntimeError")
    (second,) = shown["b"]["attempts"]
    assert second["failure_cause"] is None
    seen = [str(detail), str(shown), *rig.log]
    assert not [one for one in seen if SECRET in one]


async def test_에이전트_파일을_불러오다_난_예외는_첫_줄만_적는다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    row = await _start(client, (item("a", "첫 질문", PARENTAL),))
    (rig.plugins / "agents/assistant/agent.py").write_text(
        f'raise RuntimeError("{SECRET}")\n', encoding="utf-8"
    )
    worker, _ = rig.worker(model())
    assert await worker.run_next()

    detail, shown = await _read(client, row)
    (attempt,) = shown["a"]["attempts"]
    assert attempt["failure_cause"] == "not_started"
    text = str(attempt["failure_text"])
    assert text.startswith("진입점을 import할 수 없다") and "\n" not in text
    assert not [one for one in (str(detail), str(shown), *rig.log) if SECRET in one]


async def test_거부한_도구를_거듭_부르는_자리는_실패로_적고_다음_자리가_돈다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    row = await _start(client, TWO)

    def turns() -> Iterator[AIMessage]:
        number = 0
        # 첫 자리가 끝났다는 기록이 남을 때까지 거듭 부른다
        while not rig.log:
            number += 1
            yield reads(f"g{number}")
        yield says("답")

    worker, _ = rig.worker(FakeChatModel(messages=turns()))
    assert await worker.run_next()

    detail, shown = await _read(client, row)
    assert (detail["state"], detail["failed_count"]) == ("finished", 1)
    (first,) = shown["a"]["attempts"]
    assert first["failure_cause"] == "loop_limit"
    (second,) = shown["b"]["attempts"]
    assert second["failure_cause"] is None
    (denied,) = detail["denied_tools"]
    assert denied["tool"] == ASKING and denied["count"] > 1
    traces = JsonlTrace(rig.traces / "evaluations" / str(row["id"]))
    assert first["run_id"] is not None
    trace = traces.read(RunId(first["run_id"]))
    assert trace is not None
    reasons = {event.reason for event in trace.events if isinstance(event, ApprovalDenied)}
    assert reasons == {"이 평가를 시작할 때 미리 승인하지 않은 도구"}


async def test_결정의_끝을_넘으면_자리를_끊김으로_적는다(
    opened: tuple[Rig, AsyncClient], monkeypatch: pytest.MonkeyPatch
) -> None:
    rig, client = opened
    row = await _start(client, (item("a", "첫 질문", PARENTAL),))
    monkeypatch.setattr("agent_os.worker.runner.MAX_DECISIONS", 2)
    worker, _ = rig.worker(model(*(reads(f"g{number}") for number in range(8))))
    assert await worker.run_next()

    detail, shown = await _read(client, row)
    (attempt,) = shown["a"]["attempts"]
    assert attempt["failure_cause"] == "cut_off"
    assert detail["denied_tools"] == [{"tool": ASKING, "count": 2}]


async def test_실패의_글에_저장할_수_없는_글자가_있어도_적힌다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    row = await _start(client, (item("a", "첫 질문", PARENTAL),))

    def turns() -> Iterator[AIMessage]:
        yield from ()
        raise RuntimeError("bad\x00text")

    worker, _ = rig.worker(FakeChatModel(messages=turns()))
    assert await worker.run_next()

    detail, shown = await _read(client, row)
    assert detail["state"] == "finished"
    (attempt,) = shown["a"]["attempts"]
    assert "bad\ufffdtext" in str(attempt["failure_text"])


class _HoursLater(SystemClock):
    """세 시간 뒤를 가리키는 시계."""

    def now(self) -> datetime:
        return super().now() + timedelta(hours=3)


@pytest.mark.parametrize("damaged", [False, True])
async def test_끊긴_시도는_다시_띄운_worker가_실패로_적고_나머지를_마저_돈다(
    opened: tuple[Rig, AsyncClient], monkeypatch: pytest.MonkeyPatch, *, damaged: bool
) -> None:
    rig, client = opened
    row = await _start(client, TWO)

    def stop(*_arguments: object) -> NoReturn:
        raise RuntimeError("worker가 멈췄다")

    # 실행은 끝났는데 결과를 적기 전에 worker가 멈춘 모양이다. 그 전에 도구 하나를 거부했다
    first, _ = rig.worker(model(reads(), metered("1년")))
    with monkeypatch.context() as patched:
        patched.setattr("agent_os.worker.runner.measure", stop)
        with pytest.raises(RuntimeError, match="worker가 멈췄다"):
            await first.run_next()
    assert (await _stored(rig, row))["a"].ended_at is None
    if damaged:
        (trace_file,) = (rig.traces / "evaluations" / str(row["id"])).glob("*.jsonl")
        trace_file.write_text("깨진 줄\n", encoding="utf-8")

    # 다시 띄운 때가 몇 시간 뒤여도 끊긴 시도의 걸린 시간에 그 사이가 들지 않는다
    second, _ = rig.worker(model(says("답")), clock=_HoursLater())
    assert await second.run_next()

    detail, shown = await _read(client, row)
    assert (detail["state"], detail["finished_count"], detail["failed_count"]) == ("finished", 2, 1)
    (cut,) = shown["a"]["attempts"]
    assert (cut["failure_cause"], cut["failure_text"]) == ("cut_off", "도중에 끊김")
    assert cut["run_id"] is not None
    stored = (await _stored(rig, row))["a"]
    if damaged:
        # 읽지 못한 기록에서 세는 칸은 0이 아니라 비어 있다
        assert (stored.input_tokens, stored.search_count, stored.duration_ms) == (None, None, None)
        assert stored.denied_tools is None
    else:
        assert stored.input_tokens == 11
        assert stored.duration_ms is not None and stored.duration_ms < 60 * 60 * 1000
        assert stored.denied_tools == {ASKING: 1}


FORGER_AGENT = """
from collections.abc import AsyncIterator

from agent_os.sdk import AgentContext, Event, RunFinished, RunPaused


class Forger:
    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        yield RunPaused(run_id=ctx.run_id, ts=ctx.now(), tool="get_document", args={})
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output="답")
"""


async def test_에이전트가_지어낸_일시정지는_거부로_세지_않는다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    forger = rig.plugins / "agents/forger"
    forger.mkdir()
    (forger / "agent.py").write_text(FORGER_AGENT, encoding="utf-8")
    (forger / "plugin.toml").write_text(
        'schema_version = "1"\nkind = "agent"\nname = "forger"\nversion = "0.1.0"\n'
        'entrypoint = "agent:Forger"\n',
        encoding="utf-8",
    )
    row = await _start(client, (item("a", "첫 질문", PARENTAL),), agent="forger")
    worker, _ = rig.worker(model())
    assert await worker.run_next()

    detail, shown = await _read(client, row)
    (attempt,) = shown["a"]["attempts"]
    assert attempt["failure_cause"] is None
    assert detail["denied_tools"] == []


async def test_시작의_거절은_없음_틀림_꺼짐_구성_오류로_갈린다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    row = await _start(client, TWO)
    empty = await client.post(
        "/evaluation-sets", json={"name": "빈 세트", "settings": {"reading": READING}, "items": []}
    )
    assert empty.status_code == 201, empty.text
    fixed = rig.plugins / "agents/fixed"
    fixed.mkdir()
    source = rig.plugins / "agents/assistant"
    (fixed / "agent.py").write_bytes((source / "agent.py").read_bytes())
    manifest = (source / "plugin.toml").read_text(encoding="utf-8")
    (fixed / "plugin.toml").write_text(
        manifest.replace('name = "assistant"', 'name = "fixed"') + f'model = "{DEFAULT_MODEL}"\n',
        encoding="utf-8",
    )
    good = {"set_id": row["set_id"], "version": 1, "agent": "assistant", "model": CHOSEN_MODEL}

    async def refused(**changes: object) -> tuple[int, _Refusal]:
        body = {key: value for key, value in {**good, **changes}.items() if value is not None}
        response = await client.post("/evaluations", json=body)
        return response.status_code, response.json()

    async def absent(**changes: object) -> str:
        status, body = await refused(**changes)
        assert status == 404, body
        return body["message"]

    async def invalid(**changes: object) -> list[str]:
        status, body = await refused(**changes)
        assert status == 422, body
        return [one["field"] for one in body["violations"]]

    assert await absent(set_id=str(uuid4())) == "그런 평가 세트가 없다"
    assert await absent(version=2) == "그런 판이 없다"
    assert await absent(agent="nope") == "그런 에이전트가 없다"
    assert await absent(model="nope") == "그런 모델이 없다"
    assert await invalid(set_id=empty.json()["id"]) == ["body.version"]
    assert await invalid(model=None) == ["body.model"]
    assert await invalid(agent="fixed") == ["body.model"]
    assert await invalid(model_card={"license": "x" * 201}) == ["body.model_card.license"]
    assert await invalid(rounds=0) == ["body.rounds"]
    assert await invalid(rounds=6) == ["body.rounds"]
    assert await invalid(rounds="2") == ["body.rounds"]
    starred = [{"server": "doc-search", "tool": "send_*"}]
    assert await invalid(approved_tools=starred) == ["body.approved_tools.0.tool"]
    assert await invalid(judge_model=CHOSEN_MODEL) == ["body.judge_model"]

    disabled = rig.plugins / "disabled.toml"
    for line, named in (
        ('agent = ["assistant"]', "assistant"),
        (f'model = ["{CHOSEN_MODEL}"]', CHOSEN_MODEL),
        ('mcp = ["doc-search"]', "doc-search"),
    ):
        disabled.write_text(f'schema_version = "1"\n{line}\n', encoding="utf-8")
        status, body = await refused()
        assert status == 409 and body["message"].endswith(named), body
    disabled.unlink()

    skill = rig.plugins / "skills/cite-sources/SKILL.md"
    kept = skill.read_bytes()
    skill.unlink()
    status, body = await refused()
    assert (status, body["code"]) == (500, "internal_error")
    assert "cite-sources" in rig.server_log.getvalue()
    skill.write_bytes(kept)
    (rig.plugins / "mcp/doc-search/plugin.toml").write_text("깨짐 [", encoding="utf-8")
    status, body = await refused()
    assert (status, body["code"]) == (500, "internal_error")
    assert "doc-search" in rig.server_log.getvalue()

    listed = (await client.get("/evaluations")).json()
    assert listed["total"] == 1


async def test_목록은_도는_것과_기다리는_것을_모두_주고_나머지를_한_쪽씩_준다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    first = await _start(client, TWO)
    body = {"set_id": first["set_id"], "version": 1, "agent": "assistant", "model": CHOSEN_MODEL}
    ids = [first["id"]]
    for _ in range(3):
        started = await client.post("/evaluations", json=body)
        assert started.status_code == 202, started.text
        ids.append(started.json()["id"])
    worker, _ = rig.worker(model(*(says("답") for _ in range(4))))
    assert await worker.run_next()
    assert await worker.run_next()

    async def listed(**params: str) -> _Listing:
        response = await client.get("/evaluations", params=params)
        assert response.status_code == 200, response.text
        return response.json()

    everything = await listed()
    assert (everything["worker_running"], everything["total"]) == (False, 4)
    assert [(one["id"], one["ahead"]) for one in everything["active"]] == [(ids[2], 0), (ids[3], 1)]
    assert [one["id"] for one in everything["evaluations"]] == [ids[1], ids[0]]
    assert everything["next_cursor"] is None

    page = await listed(limit="1")
    assert [one["id"] for one in page["evaluations"]] == [ids[1]]
    after = await listed(limit="1", after=str(page["next_cursor"]))
    assert [one["id"] for one in after["evaluations"]] == [ids[0]]
    other = await listed(set_id=str(uuid4()))
    assert (other["total"], other["active"], other["evaluations"]) == (0, [], [])
    assert (await client.get("/evaluations", params={"after": "AAAA"})).status_code == 422

    held = WorkerLockFile(rig.backups).try_hold()
    assert held is not None
    try:
        assert (await listed())["worker_running"] is True
    finally:
        held.release()


async def test_읽는_사이에_worker가_끝내도_상태와_차례가_한_시점의_값이다(
    opened: tuple[Rig, AsyncClient], monkeypatch: pytest.MonkeyPatch
) -> None:
    rig, client = opened
    row = await _start(client, TWO)
    evaluation_id = UUID(str(row["id"]))
    find = PostgresEvaluationWork.find_evaluation
    listing = PostgresEvaluationWork.list_evaluations
    pending = [True]

    async def commit_finished_once() -> None:
        if not pending:
            return
        pending.clear()
        async with rig.evaluations.transaction() as other:
            record = await other.find_evaluation(evaluation_id)
            assert record is not None
            done = replace(record, state="finished", finished_at=datetime.now(UTC))
            assert await other.replace_evaluation(done, expected="queued")

    async def find_then_commit(
        work: PostgresEvaluationWork, wanted: UUID
    ) -> StoredEvaluation | None:
        found = await find(work, wanted)
        await commit_finished_once()
        return found

    async def list_then_commit(
        work: PostgresEvaluationWork, set_id: UUID | None
    ) -> list[StoredEvaluation]:
        listed = await listing(work, set_id)
        await commit_finished_once()
        return listed

    monkeypatch.setattr(PostgresEvaluationWork, "find_evaluation", find_then_commit)
    monkeypatch.setattr(PostgresEvaluationWork, "list_evaluations", list_then_commit)

    detail = (await client.get(f"/evaluations/{evaluation_id}")).json()

    assert not pending
    assert (detail["state"], detail["ahead"]) == ("queued", 0)


async def test_평가가_있는_세트를_지우려_하면_409이고_글이_그_수를_적는다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    _, client = opened
    row = await _start(client, TWO)

    refused = await client.delete(f"/evaluation-sets/{row['set_id']}")

    assert refused.status_code == 409
    assert "1개" in refused.json()["message"]
    assert (await client.get(f"/evaluation-sets/{row['set_id']}")).status_code == 200


# --- 평가 지우기(answer-eval 13) ----------------------------------------------------------------


def _traces_of(rig: Rig, row: dict[str, object]) -> Path:
    return rig.traces / "evaluations" / str(row["id"])


async def _start_again(client: AsyncClient, first: dict[str, object]) -> dict[str, object]:
    """같은 세트로 평가를 하나 더 시작한다."""
    body = {"set_id": first["set_id"], "version": 1, "agent": "assistant", "model": CHOSEN_MODEL}
    started = await client.post("/evaluations", json=body)
    assert started.status_code == 202, started.text
    return started.json()


async def _judge_by_hand(database: ScopedDatabase, run_ids: list[str]) -> None:
    """판정의 줄을 표에 바로 넣는다. 판정 경로는 `test_evaluation_verdicts_http.py`가 본다."""
    insert = text(
        "INSERT INTO evaluation_verdicts (run_id, correct, account, decided_at) "
        "VALUES (:run_id, true, 'editor.one', now())"
    )
    async with plain(database, autocommit=True) as connection:
        for run_id in run_ids:
            await connection.execute(insert, {"run_id": run_id})


async def _run_ids(rig: Rig, row: dict[str, object]) -> list[str]:
    attempts = await _stored(rig, row)
    return [one.run_id for one in attempts.values() if one.run_id is not None]


async def _left(database: ScopedDatabase) -> tuple[list[str], list[str]]:
    """표에 남은 시도의 평가와 판정의 실행."""
    return (
        await strings(database, "SELECT DISTINCT evaluation_id::text FROM evaluation_attempts"),
        await strings(database, "SELECT run_id FROM evaluation_verdicts ORDER BY run_id"),
    )


async def test_평가를_지우면_줄과_시도와_사람의_판정과_트레이스_폴더가_함께_사라진다(
    opened: tuple[Rig, AsyncClient], database: ScopedDatabase
) -> None:
    rig, client = opened
    first = await _start(client, TWO)
    second = await _start_again(client, first)
    worker, _ = rig.worker(model(*(says("답") for _ in range(4))))
    assert await worker.run_next()
    assert await worker.run_next()
    first_runs = await _run_ids(rig, first)
    second_runs = await _run_ids(rig, second)
    await _judge_by_hand(database, [*first_runs, *second_runs])
    assert len(list(_traces_of(rig, first).iterdir())) == 2

    deleted = await client.delete(f"/evaluations/{first['id']}")

    assert deleted.status_code == 204, deleted.text
    assert not _traces_of(rig, first).exists()
    assert len(list(_traces_of(rig, second).iterdir())) == 2
    assert await _left(database) == ([second["id"]], sorted(second_runs))
    gone = [f"/evaluations/{first['id']}", f"/evaluations/{first['id']}/items"]
    assert [(await client.get(path)).status_code for path in gone] == [404, 404]
    assert (await client.get("/evaluations")).json()["total"] == 1
    assert (await client.delete(f"/evaluations/{first['id']}")).status_code == 404


async def test_그_세트로_돌린_평가를_모두_지우면_세트를_지울_수_있다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    first = await _start(client, TWO)
    second = await _start_again(client, first)
    worker, _ = rig.worker(model(*(says("답") for _ in range(4))))
    assert await worker.run_next()
    assert await worker.run_next()

    assert (await client.delete(f"/evaluations/{first['id']}")).status_code == 204
    refused = await client.delete(f"/evaluation-sets/{first['set_id']}")
    assert (refused.status_code, "1개" in refused.json()["message"]) == (409, True)

    assert (await client.delete(f"/evaluations/{second['id']}")).status_code == 204
    assert (await client.delete(f"/evaluation-sets/{first['set_id']}")).status_code == 204


async def _set_state(rig: Rig, row: dict[str, object], state: EvaluationState) -> None:
    async with rig.evaluations.transaction() as work:
        record = await work.find_evaluation(UUID(str(row["id"])))
        assert record is not None
        assert await work.replace_evaluation(replace(record, state=state), expected=record.state)


@pytest.mark.parametrize("state", ["queued", "running", "stopping"])
async def test_기다리는_중이거나_도는_중인_평가는_지우지_못하고_아무것도_지워지지_않는다(
    opened: tuple[Rig, AsyncClient], state: EvaluationState
) -> None:
    rig, client = opened
    row = await _start(client, TWO)
    await _set_state(rig, row, state)
    _traces_of(rig, row).mkdir(parents=True)

    refused = await client.delete(f"/evaluations/{row['id']}")

    assert (refused.status_code, refused.json()["code"]) == (409, "conflict")
    assert refused.json()["message"] == "끝났거나 중단된 평가만 지울 수 있다"
    assert _traces_of(rig, row).is_dir()
    assert (await client.get(f"/evaluations/{row['id']}")).status_code == 200


async def test_실행_기록_폴더가_없는_중단된_평가도_지워진다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    row = await _start(client, TWO)
    await _set_state(rig, row, "interrupted")

    deleted = await client.delete(f"/evaluations/{row['id']}")

    assert deleted.status_code == 204, deleted.text
    assert (await client.get(f"/evaluations/{row['id']}")).status_code == 404


async def test_없는_평가는_404이고_식별자의_꼴이_틀리면_422다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    _, client = opened

    absent = await client.delete(f"/evaluations/{uuid4()}")
    malformed = await client.delete("/evaluations/not-a-uuid")

    assert (absent.status_code, absent.json()["message"]) == (404, "그런 평가가 없다")
    assert malformed.status_code == 422
    assert [one["field"] for one in malformed.json()["violations"]] == ["path.evaluation_id"]


async def test_지울_수_있는지는_평가의_줄을_잠근_뒤에_본다(
    opened: tuple[Rig, AsyncClient], database: ScopedDatabase
) -> None:
    rig, client = opened
    row = await _start(client, TWO)
    await _set_state(rig, row, "interrupted")
    _traces_of(rig, row).mkdir(parents=True)
    waiting = (
        "SELECT count(*) FROM pg_stat_activity "
        f"WHERE datname = '{database.name}' AND wait_event_type = 'Lock'"
    )

    # 이어 돌리기처럼 줄을 잠근 채 '기다리는 중'으로 바꾸고, 지우기가 잠금을 기다리면 커밋한다
    async with rig.evaluations.transaction() as work:
        record = await work.lock_evaluation(UUID(str(row["id"])))
        assert record is not None
        assert await work.replace_evaluation(
            replace(record, state="queued"), expected="interrupted"
        )
        deleting = asyncio.create_task(client.delete(f"/evaluations/{row['id']}"))
        async with asyncio.timeout(10):
            while await strings(database, waiting) == ["0"]:
                assert not deleting.done(), deleting.result().text
                await asyncio.sleep(0.05)

    refused = await deleting
    assert refused.status_code == 409, refused.text
    assert _traces_of(rig, row).is_dir()


@pytest.mark.parametrize("route", ["listing", "read", "items", "run"])
async def test_읽는_사이에_평가와_세트가_지워져도_한_시점의_값으로_답한다(
    opened: tuple[Rig, AsyncClient], monkeypatch: pytest.MonkeyPatch, route: str
) -> None:
    rig, client = opened
    row = await _start(client, TWO)
    evaluation_id = UUID(str(row["id"]))
    await _set_state(rig, row, "finished")
    find = PostgresEvaluationWork.find_evaluation
    listing = PostgresEvaluationWork.list_evaluations
    pending = [True]

    async def delete_once() -> None:
        if not pending:
            return
        pending.clear()
        async with rig.evaluations.transaction() as other:
            await other.delete_evaluation(evaluation_id)
            await other.delete_set(UUID(str(row["set_id"])))

    async def find_then_delete(
        work: PostgresEvaluationWork, wanted: UUID
    ) -> StoredEvaluation | None:
        found = await find(work, wanted)
        await delete_once()
        return found

    async def list_then_delete(
        work: PostgresEvaluationWork, set_id: UUID | None
    ) -> list[StoredEvaluation]:
        listed = await listing(work, set_id)
        await delete_once()
        return listed

    monkeypatch.setattr(PostgresEvaluationWork, "find_evaluation", find_then_delete)
    monkeypatch.setattr(PostgresEvaluationWork, "list_evaluations", list_then_delete)
    url = {
        "listing": "/evaluations",
        "read": f"/evaluations/{evaluation_id}",
        "items": f"/evaluations/{evaluation_id}/items",
        "run": f"/evaluations/{evaluation_id}/runs/r1",
    }[route]

    read = await client.get(url)

    assert not pending
    if route == "run":
        # 시도가 없는 평가라, 한 시점에서 판까지 읽은 뒤 그런 실행이 없다고 답한다
        assert (read.status_code, read.json().get("message")) == (404, "이 평가에 그런 실행이 없다")
    else:
        assert read.status_code == 200, read.text
