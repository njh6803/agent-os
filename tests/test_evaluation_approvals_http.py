"""평가를 시작할 때 고른 도구를 worker가 운영자의 이름으로 허가하는 길을 바깥 행동만 본다
(answer-eval 09).

도우미는 `tests/evaluation_support.py`다.
"""

from __future__ import annotations

from collections.abc import AsyncIterator, Awaitable, Callable, Generator
from datetime import UTC, datetime
from pathlib import Path
from uuid import UUID, uuid4

import pytest
import pytest_asyncio
from httpx import AsyncClient
from tests.evaluation_support import (
    AUTHORIZATION,
    CHOSEN_MODEL,
    JUDGE_MODEL,
    OPERATOR,
    READING,
    Rig,
    item,
    judge,
    login_cookie,
    model,
    reads,
    rig_and_client,
    says,
    search,
    verdict,
)
from tests.fake_doc_search import DocSearchFixture, serving
from tests.mcp_http import serving as serving_calculator
from tools.database_for_tests import ScopedDatabase

from agent_os.adapters.jsonl import JsonlTrace
from agent_os.core.ports import UnknownEvent
from agent_os.http.permissions import TIER_PERMISSIONS, Permission, approval_check
from agent_os.sdk import ApprovalDenied, ApprovalGranted, Event, RunId

SECOND_OPERATOR = "editor.two"
DOCUMENT = "doc-search"
ASKING = {"server": DOCUMENT, "tool": "get_document"}
NOT_APPROVED = "이 평가를 시작할 때 미리 승인하지 않은 도구"
PASSAGE = ("parental-leave.docx", "육아휴직은 자녀 1명당 최대 1년까지")
ONE = (item("a", "첫 질문", PASSAGE),)
TWO = (*ONE, item("b", "둘째 질문", PASSAGE))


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


def _rules(rig: Rig, text: str) -> None:
    (rig.plugins / "rules.toml").write_text(f'schema_version = "1"\n{text}', encoding="utf-8")


async def _set(client: AsyncClient, items: tuple[dict[str, object], ...]) -> str:
    created = await client.post(
        "/evaluation-sets",
        json={"name": str(uuid4()), "settings": {"reading": READING}, "items": list(items)},
    )
    assert created.status_code == 201, created.text
    return created.json()["id"]


def _body(set_id: str, approved: list[dict[str, str]]) -> dict[str, object]:
    return {
        "set_id": set_id,
        "version": 1,
        "agent": "assistant",
        "model": CHOSEN_MODEL,
        "approved_tools": approved,
    }


async def _start(
    client: AsyncClient,
    approved: list[dict[str, str]],
    items: tuple[dict[str, object], ...] = ONE,
) -> dict[str, object]:
    set_id = await _set(client, items)
    started = await client.post("/evaluations", json=_body(set_id, approved))
    assert started.status_code == 202, started.text
    return started.json()


async def _detail(client: AsyncClient, row: dict[str, object]) -> dict[str, object]:
    response = await client.get(f"/evaluations/{row['id']}")
    assert response.status_code == 200, response.text
    return response.json()


async def _events(rig: Rig, row: dict[str, object]) -> list[list[Event]]:
    """시도마다의 실행 기록. 자리의 차례다."""
    async with rig.evaluations.transaction() as work:
        attempts = await work.list_attempts([UUID(str(row["id"]))])
    traces = JsonlTrace(rig.traces / "evaluations" / str(row["id"]))
    found: list[list[Event]] = []
    for attempt in sorted(attempts, key=lambda one: one.item_id):
        assert attempt.run_id is not None
        trace = traces.read(RunId(attempt.run_id))
        assert trace is not None
        found.append([event for event in trace.events if not isinstance(event, UnknownEvent)])
    return found


def _decisions(events: list[Event]) -> list[tuple[str, str | None]]:
    """실행에서 난 결정의 종류와 결정한 계정."""
    return [
        (event.type, event.deciding_account)
        for event in events
        if isinstance(event, ApprovalGranted | ApprovalDenied)
    ]


def _called(server: DocSearchFixture) -> list[object]:
    return [call["name"] for call in server.tool_calls()]


async def _disable(rig: Rig, name: str) -> None:
    async with rig.accounts.transaction() as work:
        await work.set_disabled(name, at=datetime.now(UTC))


def _disabling_at(rig: Rig, asked: int) -> Callable[[str], Awaitable[bool]]:
    """진짜 묻는 함수. `asked`번째 물음 바로 앞에서 시작한 계정을 막는다."""
    real = approval_check(rig.accounts)
    count = 0

    async def may_decide(name: str) -> bool:
        nonlocal count
        count += 1
        if count == asked:
            await _disable(rig, OPERATOR)
        return await real(name)

    return may_decide


async def test_고른_도구만_허가하고_나머지는_거부한다(
    opened: tuple[Rig, AsyncClient], doc_search: DocSearchFixture
) -> None:
    rig, client = opened
    _rules(rig, '[agents.assistant]\nask = ["doc-search:get_document", "doc-search:search"]\n')
    row = await _start(client, [ASKING])
    assert row["has_approved_tools"] is True

    worker, _ = rig.worker(model(search("육아휴직"), reads(), says("1년")))
    assert await worker.run_next()

    detail = await _detail(client, row)
    assert (detail["state"], detail["failed_count"]) == ("finished", 0)
    assert detail["has_approved_tools"] is True
    conditions = detail["conditions"]
    assert isinstance(conditions, dict) and conditions["approved_tools"] == [ASKING]
    assert detail["denied_tools"] == [{"tool": "doc-search:search", "count": 1}]
    assert _called(doc_search) == ["get_document"]
    (events,) = await _events(rig, row)
    assert _decisions(events) == [("approval_denied", OPERATOR), ("approval_granted", OPERATOR)]
    reasons = [event.reason for event in events if isinstance(event, ApprovalDenied)]
    assert reasons == [NOT_APPROVED]


async def test_규칙이_막는_도구는_미리_승인해도_부르지_않는다(
    opened: tuple[Rig, AsyncClient], doc_search: DocSearchFixture
) -> None:
    rig, client = opened
    _rules(rig, '[agents.assistant]\ndeny = ["doc-search:get_document"]\n')
    row = await _start(client, [ASKING])

    worker, _ = rig.worker(model(reads(), says("1년")))
    assert await worker.run_next()

    detail = await _detail(client, row)
    assert (detail["state"], detail["failed_count"]) == ("finished", 0)
    assert _called(doc_search) == []


async def test_다른_서버의_이름으로_승인하면_부르지_않고_거부를_남긴다(
    opened: tuple[Rig, AsyncClient], doc_search: DocSearchFixture, tmp_path: Path
) -> None:
    rig, client = opened
    calculator = tmp_path / "calculator"
    calculator.mkdir()
    with serving_calculator(calculator) as server:
        _add_calculator(rig, server.url)
        row = await _start(client, [{"server": "calculator", "tool": "get_document"}])

        worker, _ = rig.worker(model(reads(), says("1년")))
        assert await worker.run_next()

    detail = await _detail(client, row)
    assert (detail["state"], detail["failed_count"]) == ("finished", 0)
    assert detail["denied_tools"] == [{"tool": "doc-search:get_document", "count": 1}]
    assert _called(doc_search) == []
    (events,) = await _events(rig, row)
    assert _decisions(events) == [("approval_denied", OPERATOR)]


def _add_calculator(rig: Rig, url: str) -> None:
    """도구 `get_document`를 내지 않는 둘째 연결을 기본 에이전트에 더한다."""
    directory = rig.plugins / "mcp" / "calculator"
    directory.mkdir(parents=True)
    (directory / "plugin.toml").write_text(
        'schema_version = "1"\nkind = "mcp"\nname = "calculator"\nversion = "0.1.0"\n\n'
        f'[server]\ntransport = "http"\nurl = "{url}"\n',
        encoding="utf-8",
    )
    manifest = rig.plugins / "agents/assistant/plugin.toml"
    text = manifest.read_text(encoding="utf-8")
    assert text.count('mcp = ["doc-search"]') == 1
    manifest.write_text(
        text.replace('mcp = ["doc-search"]', 'mcp = ["doc-search", "calculator"]'),
        encoding="utf-8",
    )


async def test_자리_사이에_계정이_막히면_중단되고_다른_계정이_이어_돌린다(
    opened: tuple[Rig, AsyncClient], doc_search: DocSearchFixture
) -> None:
    rig, client = opened
    row = await _start(client, [ASKING], TWO)
    second = await login_cookie(client, rig.accounts, SECOND_OPERATOR)

    worker, _ = rig.worker(model(says("1년")), may_decide=_disabling_at(rig, 2))
    assert await worker.run_next()
    assert await worker.run_next() is False

    client.headers["Cookie"] = second
    detail = await _detail(client, row)
    assert (detail["state"], detail["interruption"], detail["finished_count"]) == (
        "interrupted",
        "account_blocked",
        1,
    )

    resumed = await client.post(f"/evaluations/{row['id']}/resume")
    assert resumed.status_code == 202, resumed.text
    worker, _ = rig.worker(model(reads(), says("30일 전")))
    assert await worker.run_next()

    detail = await _detail(client, row)
    assert (detail["state"], detail["finished_count"], detail["failed_count"]) == ("finished", 2, 0)
    assert (detail["started_by"], detail["last_run_by"]) == (OPERATOR, SECOND_OPERATOR)
    _, later = await _events(rig, row)
    assert _decisions(later) == [("approval_granted", SECOND_OPERATOR)]
    assert _called(doc_search) == ["get_document"]


async def test_결정을_낼_때_계정이_막혀_있으면_결정하지_않고_중단한다(
    opened: tuple[Rig, AsyncClient], doc_search: DocSearchFixture
) -> None:
    rig, client = opened
    row = await _start(client, [ASKING], TWO)
    second = await login_cookie(client, rig.accounts, SECOND_OPERATOR)

    worker, _ = rig.worker(model(reads(), says("1년")), may_decide=_disabling_at(rig, 2))
    assert await worker.run_next()

    client.headers["Cookie"] = second
    detail = await _detail(client, row)
    assert (detail["state"], detail["interruption"]) == ("interrupted", "account_blocked")
    assert (detail["finished_count"], detail["failed_count"]) == (1, 1)
    assert detail["denied_tools"] == []
    items = (await client.get(f"/evaluations/{row['id']}/items")).json()["items"]
    (attempt,) = items[0]["attempts"]
    assert attempt["failure_cause"] == "cut_off"
    assert "승인 결정" in attempt["failure_text"]
    assert items[1]["attempts"] == []
    (events,) = await _events(rig, row)
    assert _decisions(events) == []
    assert events[-1].type == "run_paused"
    assert _called(doc_search) == []


async def test_미리_승인한_도구가_없는_평가는_계정이_막혀도_묻지_않고_끝까지_돈다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    row = await _start(client, [], TWO)
    second = await login_cookie(client, rig.accounts, SECOND_OPERATOR)
    await _disable(rig, OPERATOR)
    asked: list[str] = []

    async def may_decide(name: str) -> bool:
        asked.append(name)
        return False

    worker, _ = rig.worker(model(reads(), says("1년"), says("2년")), may_decide=may_decide)
    assert await worker.run_next()

    client.headers["Cookie"] = second
    detail = await _detail(client, row)
    assert (detail["state"], detail["finished_count"], detail["failed_count"]) == ("finished", 2, 0)
    assert (row["has_approved_tools"], detail["has_approved_tools"]) == (False, False)
    assert asked == []


async def test_판정만_다시_받는_자리는_계정이_막혀도_묻지_않고_판정한다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    judged = {**item("a", "첫 질문", PASSAGE), "criterion": "1년까지 쓸 수 있다."}
    body = _body(await _set(client, (judged,)), [ASKING]) | {"judge_model": JUDGE_MODEL}
    started = await client.post("/evaluations", json=body)
    assert started.status_code == 202, started.text
    row = started.json()
    unreadable = judge(says("모르겠다"), says("모르겠다"))
    worker, _ = rig.worker(model(search("육아휴직"), says("1년")), judging=unreadable)
    assert await worker.run_next()
    again = await client.post(f"/evaluations/{row['id']}/retry")
    assert again.status_code == 202, again.text
    await _disable(rig, OPERATOR)

    judging = judge(verdict(correct=True))
    worker, _ = rig.worker(model(), judging=judging)
    assert await worker.run_next()

    detail = await _detail(client, row)
    assert (detail["state"], detail["interruption"]) == ("finished", None)
    assert len(judging.asked) == 1


async def test_도구_이름에_별표가_있거나_서버_이름이_틀리면_422다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    _, client = opened
    set_id = await _set(client, ONE)

    async def refused(approved: list[dict[str, str]]) -> list[str]:
        response = await client.post("/evaluations", json=_body(set_id, approved))
        assert response.status_code == 422, response.text
        return [one["field"] for one in response.json()["violations"]]

    field = "body.approved_tools.0."
    assert await refused([{"server": DOCUMENT, "tool": "*"}]) == [field + "tool"]
    assert await refused([{"server": DOCUMENT, "tool": "send_*"}]) == [field + "tool"]
    assert await refused([{"server": DOCUMENT, "tool": ""}]) == [field + "tool"]
    assert await refused([{"server": "Doc Search", "tool": "search"}]) == [field + "server"]


async def test_도구를_골랐으면_승인_결정_권한이_없는_계정은_403이다(
    opened: tuple[Rig, AsyncClient], monkeypatch: pytest.MonkeyPatch
) -> None:
    _, client = opened
    with_tools = await _start(client, [ASKING])
    without = await _start(client, [])
    set_id = await _set(client, ONE)
    for row in (with_tools, without):
        stopped = await client.post(f"/evaluations/{row['id']}/stop")
        assert stopped.status_code == 202, stopped.text
    monkeypatch.setattr(
        "agent_os.http.permissions.TIER_PERMISSIONS",
        {"admin": TIER_PERMISSIONS["admin"] - {Permission.DECIDE}},
    )

    async def status(path: str, body: dict[str, object] | None = None) -> int:
        return (await client.post(path, json=body)).status_code

    # 권한은 없는 것(404)보다 먼저 본다
    assert await status("/evaluations", _body(str(uuid4()), [ASKING])) == 403
    assert await status("/evaluations", _body(set_id, [ASKING])) == 403
    assert await status("/evaluations", _body(set_id, [])) == 202
    assert await status(f"/evaluations/{with_tools['id']}/resume") == 403
    assert await status(f"/evaluations/{without['id']}/resume") == 202
    # 상태(409)보다 먼저이고, 없는 평가(404)가 그보다 먼저다
    assert await status(f"/evaluations/{with_tools['id']}/retry") == 403
    assert await status(f"/evaluations/{uuid4()}/resume") == 404
    assert await status(f"/evaluations/{uuid4()}/retry") == 404
    assert (await _detail(client, with_tools))["state"] == "interrupted"


async def test_평가할_에이전트의_연결과_승인할_수_있는_도구를_읽는다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    _add_calculator(rig, "http://127.0.0.1:1/mcp")
    _rules(
        rig,
        '[common]\nask = ["add", "send_*", "*"]\ndeny = ["elsewhere:drop"]\n\n'
        "[agents.assistant]\n"
        'ask = ["doc-search:get_document", "calculator:*", "doc-search:fetch_*"]\n'
        'deny = ["doc-search:list_knowledge_bases", "calculator:add"]\n'
        'allow = ["doc-search:search"]\n\n'
        '[agents.other]\nask = ["doc-search:other_only"]\n',
    )
    manifest = rig.plugins / "agents/assistant/plugin.toml"
    text = manifest.read_text(encoding="utf-8")
    manifest.write_text(text + 'requires_approval = ["get_document", "keep"]\n', encoding="utf-8")

    response = await client.get("/evaluation-agents/assistant")

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["servers"] == ["doc-search", "calculator"]
    assert [
        (one["server"], one["tool"], one["blocked"], one["written_in"]) for one in body["tools"]
    ] == [
        ("doc-search", "add", False, ["rules"]),
        ("doc-search", "get_document", False, ["manifest", "rules"]),
        ("doc-search", "keep", False, ["manifest"]),
        ("doc-search", "list_knowledge_bases", True, ["rules"]),
        ("calculator", "add", True, ["rules"]),
        ("calculator", "get_document", False, ["manifest"]),
        ("calculator", "keep", False, ["manifest"]),
    ]


async def test_로그인_요구만_적힌_도구는_평가에서_묻는_도구라_목록에_든다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    _rules(
        rig,
        "[agents.assistant]\n"
        'require_login = ["doc-search:get_document", "doc-search:search"]\n'
        'allow = ["doc-search:search"]\n',
    )

    response = await client.get("/evaluation-agents/assistant")

    assert response.status_code == 200, response.text
    assert [
        (one["server"], one["tool"], one["blocked"], one["written_in"])
        for one in response.json()["tools"]
    ] == [("doc-search", "get_document", False, ["rules"])]


async def test_없는_에이전트의_도구_목록은_404이고_이름의_꼴이_틀리면_422다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    _, client = opened
    absent = await client.get("/evaluation-agents/nope")
    assert (absent.status_code, absent.json()["message"]) == (404, "그런 에이전트가 없다")
    bad = await client.get("/evaluation-agents/..%2Fassistant")
    assert bad.status_code == 422, bad.text
    assert [one["field"] for one in bad.json()["violations"]] == ["path.name"]
