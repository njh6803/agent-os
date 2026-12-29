"""평가 세트를 만들고 고치고 읽고 지우는 경로와 파일 검사 경로를 앱에 넣어 바깥 행동만 본다
(answer-eval 01).

저장소는 가짜가 아니라 시험마다 복제한 진짜 데이터베이스다. 둘이 같은 때에 저장하면 하나만 이기는
일은 행 잠금과 트랜잭션이 정하므로 가짜로는 증명되지 않는다. 계정도 같은 데이터베이스에 심고
로그인해 부른다.
"""

from __future__ import annotations

import asyncio
import io
import json
from collections.abc import AsyncIterator, Mapping
from dataclasses import dataclass, replace
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import anyio
import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient, Response
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from sqlalchemy import text
from tests.fake_backups import BACKUP_INPUTS, UnusedBackups
from tests.fake_database import FakeDatabase
from tests.fake_evaluations import UnusedEvaluationTraces, UnusedWorkerLock
from tests.fake_models import DEFAULT_MODEL, FakeModels
from tests.fake_schedules import FakeSchedules
from tests.postgres_support import plain
from tests.test_server import FakePlugins, FakeTrace, IdleTools
from tools.database_for_tests import ScopedDatabase

from agent_os.adapters.postgres.database import PostgresDatabase, parse_database_url
from agent_os.adapters.postgres.evaluations import PostgresEvaluationWork
from agent_os.core.ports import Clock
from agent_os.evaluation.content import UNSTORABLE_REASON
from agent_os.evaluation.store import EvaluationStore, StoredSet
from agent_os.http.accounts import AccountStore, Tier
from agent_os.http.login_tokens import ACCESS_COOKIE, LoginDurations
from agent_os.http.passwords import hash_password
from agent_os.http.sites import Sites
from agent_os.sdk import Principal, RunId
from agent_os.server import create_app

START = datetime(2026, 12, 24, 9, 0, tzinfo=UTC)
PASSWORD = "Correct-horse-9!"

READING = {
    "tool": "search",
    "document": "key",
    "text": "text",
    "title": "title",
    "updated_at": "updated_at",
    "source_line": "{번호}. {제목}, {위치} (갱신일 {갱신일})",
}
EMPTY_READING = dict.fromkeys(READING, "")
SETTINGS = {"reading": READING, "judging_instructions": ""}
# 서버는 적지 않은 검사를 빈 목록으로 돌려주므로, 돌려받은 항목과 그대로 견주게 함께 적는다
NO_NAMES: dict[str, list[str]] = {"required": [], "forbidden": []}
ITEM = {
    "id": "leave-01",
    "type": "휴가",
    "request": "입사 첫해에는 연차가 며칠 생기나요?",
    "evidence": [{"document": "leave-policy.docx", "passage": "한 달을 개근할 때마다 하루"}],
    "tools": NO_NAMES,
    "phrases": NO_NAMES,
    "criterion": None,
}
OTHER_ITEM = {
    "id": "leave-02",
    "type": None,
    "request": "병가는 며칠까지 쓸 수 있나요?",
    "evidence": [{"document": "sick-leave.docx", "passage": "병가는 연 30일까지"}],
    "tools": NO_NAMES,
    "phrases": NO_NAMES,
    "criterion": None,
}


class MovingClock:
    """시험이 움직이는 시계. 앱과 서비스와 데이터베이스에 적는 시각이 모두 이것을 따른다."""

    def __init__(self) -> None:
        self.at = START

    def now(self) -> datetime:
        return self.at

    def new_run_id(self) -> RunId:
        raise NotImplementedError("평가 세트를 다루는 일은 실행을 일으키지 않는다")

    def advance(self, **delta: float) -> None:
        self.at += timedelta(**delta)


@dataclass(frozen=True)
class SeedAccount:
    name: str
    tier: Tier
    password_hash: str | None
    created_at: datetime


@dataclass(frozen=True)
class Stores:
    accounts: AccountStore
    evaluations: EvaluationStore


def _ignore(_message: str) -> None:
    """기다린다는 알림을 찍지 않는다."""


@pytest_asyncio.fixture
async def stores(database: ScopedDatabase) -> AsyncIterator[Stores]:
    url = parse_database_url(database.address.text_for(database.name))
    assert url is not None
    adapter = PostgresDatabase(url, notice=_ignore)
    accounts: AccountStore = adapter.accounts()
    evaluations: EvaluationStore = adapter.evaluations()
    try:
        yield Stores(accounts, evaluations)
    finally:
        await adapter.close()


@pytest.fixture
def clock() -> MovingClock:
    return MovingClock()


@pytest_asyncio.fixture
async def client(stores: Stores, clock: MovingClock) -> AsyncIterator[AsyncClient]:
    ports_clock: Clock = clock
    app = create_app(
        plugins=FakePlugins(),
        trace=FakeTrace(),
        models=FakeModels(GenericFakeChatModel(messages=iter(()))),
        default_model=DEFAULT_MODEL,
        tools=IdleTools(),
        clock=ports_clock,
        principal=Principal("alice"),
        sites=Sites(),
        run_timeout_seconds=None,
        end_user_concurrent_runs=None,
        stderr=io.StringIO(),
        database=FakeDatabase(),
        accounts=stores.accounts,
        login_durations=LoginDurations(),
        backups=UnusedBackups(),
        backup_inputs=BACKUP_INPUTS,
        schedules=FakeSchedules(),
        evaluations=stores.evaluations,
        worker_lock=UnusedWorkerLock(),
        evaluation_traces=UnusedEvaluationTraces(),
        sleep=anyio.sleep,
    )
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="https://admin.test") as opened:
        yield opened


@pytest_asyncio.fixture
async def editor(client: AsyncClient, stores: Stores) -> dict[str, str]:
    """'평가 관리' 권한이 있는 관리자로 로그인한 쿠키 머리."""
    return await _session(client, stores.accounts, "editor.one")


async def _session(client: AsyncClient, accounts: AccountStore, name: str) -> dict[str, str]:
    async with accounts.transaction() as work:
        await work.add(
            SeedAccount(
                name=name,
                tier="admin",
                password_hash=hash_password(PASSWORD),
                created_at=START,
            )
        )
    response = await client.post("/auth/login", json={"name": name, "password": PASSWORD})
    assert response.status_code == 204
    token = ""
    for line in response.headers.get_list("set-cookie"):
        key, _, rest = line.partition("=")
        if key == ACCESS_COOKIE:
            token = rest.partition(";")[0]
    client.cookies.clear()
    return {"Cookie": f"{ACCESS_COOKIE}={token}"}


async def _create(
    client: AsyncClient,
    headers: Mapping[str, str],
    *,
    name: str = "공개 문서",
    settings: object = SETTINGS,
    items: object = (ITEM,),
) -> Response:
    body = {"name": name, "settings": settings, "items": items}
    return await client.post("/evaluation-sets", json=body, headers=headers)


async def _created(
    client: AsyncClient,
    headers: Mapping[str, str],
    *,
    name: str = "공개 문서",
    settings: object = SETTINGS,
    items: object = (ITEM,),
) -> str:
    response = await _create(client, headers, name=name, settings=settings, items=items)
    assert response.status_code == 201, response.text
    return str(response.json()["id"])


async def _save(
    client: AsyncClient,
    headers: Mapping[str, str],
    set_id: str,
    *,
    base_version: int = 1,
    base_name: str = "공개 문서",
    name: str = "공개 문서",
    settings: object = SETTINGS,
    items: object = (ITEM,),
) -> Response:
    body = {
        "base_version": base_version,
        "base_name": base_name,
        "name": name,
        "settings": settings,
        "items": items,
    }
    return await client.put(f"/evaluation-sets/{set_id}", json=body, headers=headers)


async def _read(
    client: AsyncClient, headers: Mapping[str, str], set_id: str, version: int | None = None
) -> Response:
    query = "" if version is None else f"?version={version}"
    return await client.get(f"/evaluation-sets/{set_id}{query}", headers=headers)


async def _names(client: AsyncClient, headers: Mapping[str, str]) -> list[str]:
    response = await client.get("/evaluation-sets", headers=headers)
    assert response.status_code == 200
    return [str(row["name"]) for row in response.json()["evaluation_sets"]]


def _message(response: Response) -> str:
    return str(response.json()["message"])


def _fields(response: Response) -> list[str]:
    return [str(one["field"]) for one in response.json()["violations"]]


async def test_이름만_보내면_항목이_없는_판_1이_생긴다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    response = await client.post("/evaluation-sets", json={"name": "빈 세트"}, headers=editor)
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["name"] == "빈 세트"
    assert (body["version"], body["latest_version"], body["item_count"]) == (1, 1, 0)
    assert body["items"] == []
    assert body["settings"] == {"reading": EMPTY_READING, "judging_instructions": ""}
    assert body["has_reading"] is False
    assert body["evaluation_count"] == 0
    assert body["saved_by"] == "editor.one"


async def test_만들면_판_1에_내용이_들고_읽힌다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    set_id = await _created(client, editor, items=[ITEM, OTHER_ITEM])
    body = (await _read(client, editor, set_id)).json()
    assert (body["version"], body["item_count"], body["has_reading"]) == (1, 2, True)
    assert body["items"] == [ITEM, OTHER_ITEM]
    assert body["settings"] == SETTINGS
    assert [(v["version"], v["item_count"], v["saved_by"]) for v in body["versions"]] == [
        (1, 2, "editor.one")
    ]


async def test_고치면_판이_오르고_옛_판의_항목과_설정이_그대로_읽힌다(
    client: AsyncClient, editor: dict[str, str], clock: MovingClock
) -> None:
    set_id = await _created(client, editor, items=[ITEM])
    clock.advance(minutes=2)
    narrower = {
        **SETTINGS,
        "reading": {**READING, "updated_at": "", "source_line": "{번호}. {제목}"},
    }
    saved = await _save(client, editor, set_id, settings=narrower, items=[OTHER_ITEM])
    assert saved.status_code == 200, saved.text
    assert (saved.json()["version"], saved.json()["latest_version"]) == (2, 2)

    latest = (await _read(client, editor, set_id)).json()
    assert latest["items"] == [OTHER_ITEM]
    assert latest["settings"] == narrower
    assert [v["version"] for v in latest["versions"]] == [1, 2]

    old = (await _read(client, editor, set_id, version=1)).json()
    assert (old["version"], old["latest_version"]) == (1, 2)
    assert old["items"] == [ITEM]
    assert old["settings"] == SETTINGS
    assert old["saved_at"] < latest["saved_at"]


async def test_같은_내용을_저장하면_판이_오르지_않는다(
    client: AsyncClient, editor: dict[str, str], clock: MovingClock
) -> None:
    set_id = await _created(client, editor)
    first = (await _read(client, editor, set_id)).json()
    clock.advance(minutes=2)
    saved = await _save(client, editor, set_id)
    assert saved.status_code == 200
    assert saved.json()["latest_version"] == 1
    assert saved.json()["saved_at"] == first["saved_at"]


async def test_항목의_차례를_바꾸면_판이_오른다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    set_id = await _created(client, editor, items=[ITEM, OTHER_ITEM])
    saved = await _save(client, editor, set_id, items=[OTHER_ITEM, ITEM])
    assert saved.json()["latest_version"] == 2


async def test_이름만_바꾸면_판이_오르지_않는다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    set_id = await _created(client, editor)
    saved = await _save(client, editor, set_id, name="공개 문서 2")
    assert saved.status_code == 200, saved.text
    assert (saved.json()["name"], saved.json()["latest_version"]) == ("공개 문서 2", 1)
    assert await _names(client, editor) == ["공개 문서 2"]


async def test_다른_사람이_먼저_저장했으면_409이고_덮어쓰지_않는다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    set_id = await _created(client, editor)
    assert (await _save(client, editor, set_id, items=[OTHER_ITEM])).status_code == 200
    late = await _save(client, editor, set_id, items=[ITEM, OTHER_ITEM])
    assert late.status_code == 409
    assert _message(late) == (
        "다른 사람이 먼저 저장해 최신 판이 2다. 고친 것을 옮겨 적은 뒤 다시 저장한다"
    )
    assert (await _read(client, editor, set_id)).json()["items"] == [OTHER_ITEM]


@pytest.mark.parametrize(
    ("renamed", "told"),
    [
        ("공개 문서 2", "'공개 문서 2'로"),
        ("사내 지침", "'사내 지침'으로"),
        ("규칙", "'규칙'으로"),
        ("용어 사전 3", "'용어 사전 3'으로"),
    ],
)
async def test_다른_사람이_이름만_바꿨어도_409이고_바뀐_이름을_알린다(
    client: AsyncClient, editor: dict[str, str], renamed: str, told: str
) -> None:
    set_id = await _created(client, editor)
    assert (await _save(client, editor, set_id, name=renamed)).status_code == 200
    late = await _save(client, editor, set_id, items=[OTHER_ITEM])
    assert late.status_code == 409
    assert _message(late) == (
        f"다른 사람이 먼저 저장해 이름이 {told} 바뀌었다. 고친 것을 옮겨 적은 뒤 다시 저장한다"
    )
    assert (await _read(client, editor, set_id)).json()["latest_version"] == 1


async def test_둘이_같은_때에_저장하면_하나만_이긴다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    set_id = await _created(client, editor)
    answers = await asyncio.gather(
        _save(client, editor, set_id, items=[OTHER_ITEM]),
        _save(client, editor, set_id, items=[ITEM, OTHER_ITEM]),
    )
    assert sorted(response.status_code for response in answers) == [200, 409]
    body = (await _read(client, editor, set_id)).json()
    assert body["latest_version"] == 2
    winner = next(response for response in answers if response.status_code == 200)
    assert body["items"] == winner.json()["items"]


async def test_같은_이름의_세트가_있으면_만들기도_바꾸기도_409다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    await _created(client, editor, name="공개 문서")
    again = await _create(client, editor, name="공개 문서")
    assert again.status_code == 409
    assert _message(again) == "같은 이름의 평가 세트가 이미 있다"

    other = await _created(client, editor, name="사내 지침")
    renamed = await _save(client, editor, other, base_name="사내 지침", name="공개 문서")
    assert renamed.status_code == 409
    assert _message(renamed) == "같은 이름의 평가 세트가 이미 있다"
    assert sorted(await _names(client, editor)) == ["공개 문서", "사내 지침"]


@pytest.mark.parametrize(
    ("settings", "items", "field"),
    [
        ({"reading": EMPTY_READING}, [ITEM], "body.settings.reading"),
        (SETTINGS, [ITEM, ITEM], "body.items.1.id"),
        (
            SETTINGS,
            [{**ITEM, "evidence": [{"document": "a.docx", "passage": " \n\t"}]}],
            "body.items.0.evidence.0.passage",
        ),
        (SETTINGS, [{**ITEM, "evidence": []}], "body.items.0"),
        (SETTINGS, [{**ITEM, "criterion": ""}], "body.items.0.criterion"),
        (SETTINGS, [{**ITEM, "id": "leave 01"}], "body.items.0.id"),
        (SETTINGS, [{**ITEM, "type": "가" * 41}], "body.items.0.type"),
        ({"reading": {**READING, "title": ""}}, [ITEM], "body.settings.reading.title"),
        (
            {"reading": {**READING, "source_line": "{번호}. {위치}"}},
            [ITEM],
            "body.settings.reading.source_line",
        ),
        (
            {"reading": {**READING, "source_line": "{제목}" + "가" * 197}},
            [ITEM],
            "body.settings.reading.source_line",
        ),
    ],
)
async def test_내용이_틀리면_422이고_세트가_생기지_않는다(
    client: AsyncClient, editor: dict[str, str], settings: object, items: object, field: str
) -> None:
    response = await _create(client, editor, settings=settings, items=items)
    assert response.status_code == 422, response.text
    assert field in _fields(response)
    assert await _names(client, editor) == []


@pytest.mark.parametrize("name", ["", "가" * 101])
async def test_이름은_1자에서_100자까지다(
    client: AsyncClient, editor: dict[str, str], name: str
) -> None:
    response = await _create(client, editor, name=name)
    assert response.status_code == 422
    assert "body.name" in _fields(response)


async def test_판_하나가_500000바이트를_넘으면_422다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    large = [{**ITEM, "id": f"item-{number}", "request": "가" * 2000} for number in range(100)]
    response = await _create(client, editor, items=large)
    assert response.status_code == 422
    assert "body.items" in _fields(response)
    assert await _names(client, editor) == []


async def test_항목이_1000개를_넘으면_422다(client: AsyncClient, editor: dict[str, str]) -> None:
    many = [{**ITEM, "id": f"item-{number}"} for number in range(1001)]
    response = await _create(client, editor, items=many)
    assert response.status_code == 422
    assert "body.items" in _fields(response)


@pytest.mark.parametrize(
    "body",
    [
        {"name": "a\x00b"},
        {"name": "a\ud800b"},
        {"name": "세트", "items": [{**ITEM, "request": "a\x00"}], "settings": SETTINGS},
        {"name": "세트", "items": [{**ITEM, "request": "a\udfff"}], "settings": SETTINGS},
        {"name": "세트", "모르는\ud800칸": 1},
    ],
    ids=["이름-0", "이름-서로게이트", "요청-0", "요청-서로게이트", "칸이름-서로게이트"],
)
async def test_데이터베이스가_받지_못하는_글자가_든_본문은_422다(
    client: AsyncClient, editor: dict[str, str], body: object
) -> None:
    response = await client.post(
        "/evaluation-sets",
        content=json.dumps(body).encode(),
        headers={**editor, "Content-Type": "application/json"},
    )
    assert response.status_code == 422, response.text
    assert await _names(client, editor) == []


async def test_저장도_같은_규칙으로_막는다(client: AsyncClient, editor: dict[str, str]) -> None:
    set_id = await _created(client, editor)
    response = await _save(client, editor, set_id, items=[ITEM, ITEM])
    assert response.status_code == 422
    assert "body.items.1.id" in _fields(response)
    assert (await _read(client, editor, set_id)).json()["latest_version"] == 1


async def test_없는_세트와_판은_404이고_식별자의_꼴이_틀리면_422다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    absent = str(uuid4())
    set_id = await _created(client, editor)
    assert (await _read(client, editor, absent)).status_code == 404
    assert (await _read(client, editor, set_id, version=2)).status_code == 404
    assert (await _save(client, editor, absent)).status_code == 404
    assert (await client.delete(f"/evaluation-sets/{absent}", headers=editor)).status_code == 404
    assert (await _read(client, editor, "nope")).status_code == 422
    assert (await _read(client, editor, set_id, version=0)).status_code == 422
    # 판 번호 칸은 32비트 정수다. 그보다 큰 수는 데이터베이스에 닿기 전에 막는다
    assert (await _read(client, editor, set_id, version=2**31)).status_code == 422


async def test_읽는_사이에_저장된_판은_아직_없는_판이다(
    client: AsyncClient, editor: dict[str, str], monkeypatch: pytest.MonkeyPatch
) -> None:
    set_id = await _created(client, editor)
    assert (await _save(client, editor, set_id, items=(OTHER_ITEM,))).status_code == 200
    find_set = PostgresEvaluationWork.find_set

    # 세트의 줄을 읽은 뒤에 판 2가 저장된 것을 포트에서 흉내 낸다
    async def before_the_save(work: PostgresEvaluationWork, set_id: UUID) -> StoredSet | None:
        found = await find_set(work, set_id)
        return None if found is None else replace(found, latest_version=1)

    monkeypatch.setattr(PostgresEvaluationWork, "find_set", before_the_save)
    assert (await _read(client, editor, set_id, version=2)).status_code == 404


async def test_목록은_세트마다_최신_판의_줄을_낸다(
    client: AsyncClient, editor: dict[str, str], clock: MovingClock
) -> None:
    first = await _created(client, editor, name="첫째")
    clock.advance(minutes=1)
    await _created(client, editor, name="둘째", settings={}, items=[])
    clock.advance(minutes=1)
    await _save(client, editor, first, base_name="첫째", name="첫째", items=[ITEM, OTHER_ITEM])

    response = await client.get("/evaluation-sets", headers=editor)
    rows = {row["name"]: row for row in response.json()["evaluation_sets"]}
    assert [row["name"] for row in response.json()["evaluation_sets"]] == ["둘째", "첫째"]
    assert (rows["첫째"]["version"], rows["첫째"]["item_count"]) == (2, 2)
    assert rows["첫째"]["has_reading"] is True
    assert rows["둘째"]["has_reading"] is False
    assert rows["첫째"]["evaluation_count"] == 0
    assert rows["첫째"]["saved_by"] == "editor.one"


async def test_지우면_세트와_판이_사라진다(
    client: AsyncClient, editor: dict[str, str], database: ScopedDatabase
) -> None:
    set_id = await _created(client, editor)
    assert (await _save(client, editor, set_id, items=[OTHER_ITEM])).status_code == 200
    response = await client.delete(f"/evaluation-sets/{set_id}", headers=editor)
    assert response.status_code == 204
    assert (await _read(client, editor, set_id)).status_code == 404
    async with plain(database) as connection:
        left = await connection.execute(text("SELECT count(*) FROM evaluation_set_versions"))
        assert left.scalar_one() == 0


async def test_평가를_돌린_세트는_지우지_못하고_그_수를_알린다(
    client: AsyncClient, editor: dict[str, str], database: ScopedDatabase
) -> None:
    # 평가의 줄을 직접 넣는다. 시작 경로로 만든 평가가 막는 것은 `test_evaluations_http.py`가 본다
    set_id = await _created(client, editor)
    async with plain(database, autocommit=True) as connection:
        for _ in range(2):
            await connection.execute(
                text(
                    "INSERT INTO evaluations (id, set_id, set_version, agent, model, state,"
                    " queued_at, started_at, started_by) VALUES (:id, :set_id, 1, 'calc', 'm',"
                    " 'queued', :at, :at, 'editor.one')"
                ),
                {"id": uuid4(), "set_id": set_id, "at": START},
            )

    response = await client.delete(f"/evaluation-sets/{set_id}", headers=editor)
    assert response.status_code == 409
    assert _message(response) == "이 평가 세트로 돌린 평가가 2개라 지우지 못한다"
    body = (await _read(client, editor, set_id)).json()
    assert body["evaluation_count"] == 2
    listed = (await client.get("/evaluation-sets", headers=editor)).json()["evaluation_sets"]
    assert [row["evaluation_count"] for row in listed] == [2]


# 파일 검사


def _file(*lines: object, settings: object | None = SETTINGS) -> str:
    """설정 줄(없으면 `settings=None`)과 항목 줄을 이은 파일의 글."""
    head = [] if settings is None else [json.dumps({"settings": settings}, ensure_ascii=False)]
    body = [
        line if isinstance(line, str) else json.dumps(line, ensure_ascii=False) for line in lines
    ]
    return "\n".join([*head, *body])


async def _check(
    client: AsyncClient,
    headers: Mapping[str, str],
    content: str,
    *,
    set_id: str | None = None,
) -> Response:
    body: dict[str, object] = {"text": content}
    if set_id is not None:
        body["set_id"] = set_id
    return await client.post("/evaluation-sets/check", json=body, headers=headers)


def _problems(response: Response) -> list[tuple[int | None, str | None]]:
    return [(one["line"], one["field"]) for one in response.json()["problems"]]


async def test_틀린_줄이_없으면_항목과_설정과_수를_돌려주고_저장하지_않는다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    response = await _check(client, editor, _file(ITEM, OTHER_ITEM) + "\n")
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["items"] == [ITEM, OTHER_ITEM]
    assert body["settings"] == SETTINGS
    assert (body["settings_from"], body["item_count"]) == ("file", 2)
    assert (body["problems"], body["problem_count"]) == ([], 0)
    assert await _names(client, editor) == []


async def test_BOM과_CR을_견디고_빈_줄은_건너뛰되_번호에_센다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    text_of = "\ufeff" + _file(ITEM, "", "  ", "not json", OTHER_ITEM).replace("\n", "\r\n")
    body = (await _check(client, editor, text_of)).json()
    assert body["items"] == [ITEM, OTHER_ITEM]
    assert [(one["line"], one["field"]) for one in body["problems"]] == [(5, None)]
    assert body["settings"] == SETTINGS


async def test_설정_줄_앞의_빈_줄은_설정_줄의_자리를_바꾸지_않는다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    body = (await _check(client, editor, "\n" + _file(ITEM))).json()
    assert (body["settings_from"], body["problems"]) == ("file", [])


async def test_도구_호출이나_글귀_검사만_있는_항목도_받고_읽힌다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    items = [
        {"id": "a", "request": "안녕", "tools": {"forbidden": ["search"]}},
        {"id": "b", "request": "비밀번호", "phrases": {"required": ["담당 부서"]}},
    ]
    checked = (await _check(client, editor, _file(*items, settings=None))).json()
    assert checked["problems"] == []
    set_id = await _created(client, editor, items=items, settings={})
    saved = (await _read(client, editor, set_id)).json()["items"]
    assert [(one["tools"], one["phrases"]) for one in saved] == [
        ({"required": [], "forbidden": ["search"]}, NO_NAMES),
        (NO_NAMES, {"required": ["담당 부서"], "forbidden": []}),
    ]


_NOT_JSON = "JSON 으로 읽지 못했다"
_NOT_OBJECT = "JSON 객체가 아니다"
_UNKNOWN = "모르는 칸이다"
_MISSING = "꼭 있어야 하는 칸이다"
_TEXT = "1자 이상의 글이어야 한다"
_TYPE = "1~40자의 글이어야 한다"
_ID = "영문, 숫자, 점, 밑줄, 붙임표로 1~64자여야 한다"
_EVIDENCE = "document 와 passage 를 든 객체의 목록이어야 한다"
_BLANK = "공백을 지우면 빈 구절이다"
_NO_CHECK = "평가 검사가 하나도 없다"
_NAME_LISTS = "required 와 forbidden 을 든 객체여야 한다"
_NAMES = "1자 이상의 글의 목록이어야 한다"
_BLANK_PHRASE = "공백과 별표와 밑줄과 백틱을 지우면 빈 글귀다"
_BOTH_TOOLS = "required 에도 있는 도구다"
_BOTH_PHRASES = "required 에도 있는 글귀다"


@pytest.mark.parametrize(
    ("line", "field", "reason"),
    [
        ("그냥 글", None, _NOT_JSON),
        ("[1, 2]", None, _NOT_OBJECT),
        ('"글"', None, _NOT_OBJECT),
        ('{"a": ' + "[" * 100_000 + "]" * 100_000 + "}", None, _NOT_JSON),
        ('{"id": "a", "request": "q\\ud800"}', None, _NOT_JSON),
        ({**ITEM, "evidnce": []}, "evidnce", _UNKNOWN),
        ({**ITEM, "criterion": ""}, "criterion", _TEXT),
        ({**ITEM, "tools": ["search"]}, "tools", _NAME_LISTS),
        ({**ITEM, "tools": {"allowed": []}}, "tools.allowed", _UNKNOWN),
        ({**ITEM, "tools": {"forbidden": "search"}}, "tools.forbidden", _NAMES),
        ({**ITEM, "phrases": {"required": [""]}}, "phrases.required.0", _NAMES),
        (
            {**ITEM, "tools": {"required": ["search"], "forbidden": ["search"]}},
            "tools.forbidden.0",
            _BOTH_TOOLS,
        ),
        (
            # 별표와 공백을 지우고 견주면 같은 글귀다
            {**ITEM, "phrases": {"required": ["최대 1년"], "forbidden": ["최대**1년**"]}},
            "phrases.forbidden.0",
            _BOTH_PHRASES,
        ),
        ({**ITEM, "phrases": {"required": [" *_` "]}}, "phrases.required.0", _BLANK_PHRASE),
        ({"request": "질문", "evidence": ITEM["evidence"]}, "id", _MISSING),
        ({**ITEM, "id": "한글"}, "id", _ID),
        ({**ITEM, "id": "a" * 65}, "id", _ID),
        ({**ITEM, "id": 7}, "id", _ID),
        ({**ITEM, "type": ""}, "type", _TYPE),
        ({**ITEM, "type": "가" * 41}, "type", _TYPE),
        ({**ITEM, "request": ""}, "request", _TEXT),
        ({**ITEM, "evidence": {"document": "a", "passage": "b"}}, "evidence", _EVIDENCE),
        ({**ITEM, "evidence": [{"document": "a"}]}, "evidence.0.passage", _MISSING),
        ({**ITEM, "evidence": [{"document": "", "passage": "b"}]}, "evidence.0.document", _TEXT),
        (
            {**ITEM, "evidence": [{"document": "a", "passage": "b", "page": 1}]},
            "evidence.0.page",
            _UNKNOWN,
        ),
        (
            {**ITEM, "evidence": [{"document": "a", "passage": " \u3000\t"}]},
            "evidence.0.passage",
            _BLANK,
        ),
        ({**ITEM, "evidence": []}, None, _NO_CHECK),
        ({"id": "no-check", "request": "질문"}, None, _NO_CHECK),
        ({"id": "no-check", "request": "질문", "tools": {}, "phrases": {}}, None, _NO_CHECK),
        ({**ITEM, "request": "a\x00b"}, "request", UNSTORABLE_REASON),
    ],
    ids=[
        "글",
        "배열",
        "문자열",
        "깊게-겹친-배열",
        "짝-없는-서로게이트",
        "오타-칸",
        "criterion",
        "tools-목록",
        "tools-모르는-칸",
        "tools-글",
        "phrases-빈-글",
        "두-목록의-같은-도구",
        "두-목록의-같은-글귀",
        "글귀-지우면-빈-글",
        "id-없음",
        "id-한글",
        "id-65자",
        "id-수",
        "type-빈-글",
        "type-41자",
        "request-빈-글",
        "evidence-객체",
        "passage-없음",
        "document-빈-글",
        "evidence-모르는-칸",
        "passage-공백뿐",
        "검사-빈-목록",
        "검사-없음",
        "검사-셋-다-빔",
        "값이-0인-글자",
    ],
)
async def test_틀린_줄은_줄_번호와_칸과_까닭을_준다(
    client: AsyncClient,
    editor: dict[str, str],
    line: object,
    field: str | None,
    reason: str,
) -> None:
    response = await _check(client, editor, _file(ITEM, line, OTHER_ITEM))
    assert response.status_code == 200, response.text
    body = response.json()
    assert [(one["line"], one["field"]) for one in body["problems"]] == [(3, field)]
    assert body["problems"][0]["reason"] == reason
    assert body["problem_count"] == 1
    # 틀린 줄의 항목은 싣지 않는다
    assert body["items"] == [ITEM, OTHER_ITEM]


async def test_읽는_법의_칸이_글이_아니면_그_칸의_까닭을_준다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    settings = {"reading": {**READING, "document": 1}}
    body = (await _check(client, editor, _file(ITEM, settings=settings))).json()
    assert [(one["line"], one["field"], one["reason"]) for one in body["problems"]] == [
        (1, "settings.reading.document", "글이어야 한다")
    ]


async def test_같은_항목_번호는_뒤의_줄이_틀린_줄이다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    body = (await _check(client, editor, _file(ITEM, OTHER_ITEM, ITEM))).json()
    assert [(one["line"], one["field"]) for one in body["problems"]] == [(4, "id")]
    assert "2" in body["problems"][0]["reason"]
    assert body["items"] == [ITEM, OTHER_ITEM]


async def test_앞_줄이_다른_까닭으로_틀려도_같은_항목_번호는_알린다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    broken = {**ITEM, "request": ""}
    body = (await _check(client, editor, _file(broken, ITEM))).json()
    assert [(one["line"], one["field"]) for one in body["problems"]] == [
        (2, "request"),
        (3, "id"),
    ]
    assert body["items"] == []


async def test_앞_줄이_저장할_수_없는_글자로_틀려도_같은_항목_번호는_알린다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    unstorable = {**ITEM, "request": "값이 0인 글자 \u0000"}
    body = (await _check(client, editor, _file(unstorable, ITEM))).json()
    assert [(one["line"], one["field"]) for one in body["problems"]] == [
        (2, "request"),
        (3, "id"),
    ]
    assert body["items"] == []


async def test_첫_줄을_읽지_못하면_읽는_법이_비었다고_따로_말하지_않는다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    # 첫 줄은 설정 줄의 자리라, 읽지 못하면 읽는 법이 거기 적혔는지 알 수 없다
    text_of = _file('{"settings": {', ITEM, settings=None)
    body = (await _check(client, editor, text_of)).json()
    assert [(one["line"], one["field"]) for one in body["problems"]] == [(1, None)]


@pytest.mark.parametrize(
    ("first", "field"),
    [
        ({"settings": {"reading": {**READING, "title": ""}}}, "settings.reading.title"),
        (
            {"settings": {"reading": {**READING, "updated_at": ""}}},
            "settings.reading.updated_at",
        ),
        (
            {"settings": {"reading": {**READING, "source_line": ""}}},
            "settings.reading.source_line",
        ),
        (
            {"settings": {"reading": {**READING, "source_line": "{제목} {제목}"}}},
            "settings.reading.source_line",
        ),
        (
            {"settings": {"reading": {**READING, "source_line": "{번호}{번호} {제목}"}}},
            "settings.reading.source_line",
        ),
        ({"settings": {"reading": {**READING, "typo": "x"}}}, "settings.reading.typo"),
        (
            {"settings": {"reading": READING, "judging_instructions": "가" * 20_001}},
            "settings.judging_instructions",
        ),
        ({"settings": []}, "settings"),
        ({"settings": {}, "id": "a"}, "id"),
    ],
    ids=[
        "title-빠짐",
        "updated_at-빠짐",
        "모양-빠짐",
        "제목-두번",
        "번호-두번",
        "읽는-법-모르는-칸",
        "지시문",
        "설정이-목록",
        "설정-줄의-모르는-칸",
    ],
)
async def test_틀린_설정_줄은_첫_줄의_틀린_줄이다(
    client: AsyncClient, editor: dict[str, str], first: object, field: str
) -> None:
    text_of = _file(json.dumps(first), ITEM, settings=None)
    body = (await _check(client, editor, text_of)).json()
    assert [(one["line"], one["field"]) for one in body["problems"]] == [(1, field)]
    assert body["settings_from"] == "file"


async def test_설정_줄이_첫_줄이_아니면_틀린_줄이다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    text_of = _file(ITEM, {"settings": SETTINGS}, settings=None)
    response = await _check(client, editor, text_of)
    assert response.json()["settings_from"] == "none"
    assert (2, "settings") in _problems(response)


async def test_설정_줄이_없으면_바탕_세트의_설정을_쓴다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    set_id = await _created(client, editor)
    body = (await _check(client, editor, _file(OTHER_ITEM, settings=None), set_id=set_id)).json()
    assert (body["settings_from"], body["settings"]) == ("previous", SETTINGS)
    assert body["problems"] == []


async def test_설정_줄은_설정_전체를_바꾼다(client: AsyncClient, editor: dict[str, str]) -> None:
    set_id = await _created(client, editor)
    short = {"tool": "s", "document": "d", "text": "t", "title": "n", "source_line": "{제목}"}
    body = (
        await _check(client, editor, _file(ITEM, settings={"reading": short}), set_id=set_id)
    ).json()
    assert body["settings_from"] == "file"
    assert body["settings"]["reading"] == {**short, "updated_at": ""}


async def test_설정_줄도_바탕_세트도_없으면_설정이_비고_문서_근거_검사는_읽는_법을_요구한다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    body = (await _check(client, editor, _file(ITEM, settings=None))).json()
    assert (body["settings_from"], body["settings"]["reading"]) == ("none", EMPTY_READING)
    assert [(one["line"], one["field"]) for one in body["problems"]] == [(None, "settings.reading")]
    assert body["items"] == [ITEM]


async def test_빈_바탕_설정도_previous이고_읽는_법이_없으면_줄에_매이지_않은_문제다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    set_id = await _created(client, editor, settings={}, items=[])
    response = await _check(client, editor, _file(ITEM, settings=None), set_id=set_id)
    assert response.json()["settings_from"] == "previous"
    assert _problems(response) == [(None, "settings.reading")]


async def test_틀린_줄은_앞의_100개까지_싣고_모두_몇_개인지_함께_준다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    text_of = _file(*["틀림"] * 130)
    body = (await _check(client, editor, text_of)).json()
    assert len(body["problems"]) == 100
    assert body["problem_count"] == 130
    assert [one["line"] for one in body["problems"][:2]] == [2, 3]


async def test_바탕_세트가_없으면_404다(client: AsyncClient, editor: dict[str, str]) -> None:
    response = await _check(client, editor, _file(ITEM), set_id=str(uuid4()))
    assert response.status_code == 404


async def test_검사하는_사이에_바탕_세트가_지워지면_404다(
    client: AsyncClient, editor: dict[str, str], monkeypatch: pytest.MonkeyPatch
) -> None:
    set_id = await _created(client, editor)

    # 세트의 줄을 읽은 뒤 판을 읽기 전에 지워진 것을 포트에서 흉내 낸다
    async def gone(work: PostgresEvaluationWork, set_id: UUID, version: int) -> None:
        return None

    monkeypatch.setattr(PostgresEvaluationWork, "find_version", gone)
    response = await _check(client, editor, _file(ITEM), set_id=set_id)
    assert response.status_code == 404


async def test_파일이_500000바이트를_넘으면_422다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    response = await _check(client, editor, _file("x" * 500_000))
    assert response.status_code == 422
    assert "body.text" in _fields(response)


async def test_파일의_항목이_1000개를_넘으면_422다(
    client: AsyncClient, editor: dict[str, str]
) -> None:
    items = [{**ITEM, "id": f"item-{number}"} for number in range(1001)]
    response = await _check(client, editor, _file(*items))
    assert response.status_code == 422
    assert "body.text" in _fields(response)
