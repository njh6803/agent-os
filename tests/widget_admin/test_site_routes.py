"""운영자용 사이트 경로 다섯과 바꾼 기록을 위젯 관리 서버의 HTTP 경로에서 본다(명세 portal-admin
"저장 경로", "바꾼 기록", Testing Decisions의 위젯 관리 서버 사례).

요청은 `ASGITransport` 로 부르고 Agent OS 대역이 로그인을 확인한다. 데이터베이스는 진짜
PostgreSQL 이다. 저장 번호를 두고 맞물리는 사례는 `test_site_interleaving.py`, 어긋난 값을 거절하는
사례는 `test_site_save_checks.py` 에 있다.
"""

from __future__ import annotations

import io
from collections.abc import Mapping
from datetime import datetime

import pytest
from httpx import AsyncClient
from pydantic import TypeAdapter
from sqlalchemy import text
from tests.postgres_support import plain
from tests.widget_admin.agent_os_stub import AgentOsStub, Answer
from tests.widget_admin.support import (
    OPERATOR_COOKIE,
    OPERATOR_HEADERS,
    SITE_SAVE_SETTINGS,
    SITES,
    client_for,
    client_of,
    insert_site,
    operator,
    portal_body,
    register,
    replace,
    site_body,
    table_count,
)
from tools.database_for_tests import ScopedDatabase

from widget_admin.database import WidgetAdminDatabase
from widget_admin.server import create_app

# 사이트 하나의 답이 싣는 칸. 요청 본문의 칸(위젯 설정과 위젯 테스트 페이지 설정 전부)과
# 이름, 저장 번호, 마지막으로 바꾼 때와 계정, 위젯 테스트 페이지의 열림이다.
SITE_KEYS = frozenset(
    {
        *site_body(),
        "name",
        "save_number",
        "last_changed_at",
        "last_changed_by",
        "portal_openness",
    }
)
SUMMARY_KEYS = {
    "name",
    "heading",
    "agent",
    "portal_enabled",
    "issuer",
    "assurance",
    "last_changed_at",
    "last_changed_by",
    "portal_openness",
}


CHANGES = TypeAdapter(dict[str, dict[str, object]])
Entry = tuple[str, str, str, dict[str, dict[str, object]]]


async def log_rows(database: ScopedDatabase) -> list[Entry]:
    """바꾼 기록의 줄. (계정, 사이트, 한 일, 바뀐 항목)이고 쓴 차례다."""
    async with plain(database) as connection:
        result = await connection.execute(
            text("SELECT account, site, action, changes::text FROM site_changes ORDER BY id")
        )
        return [
            (str(account), str(site), str(action), CHANGES.validate_json(str(changes)))
            for account, site, action, changes in result.all()
        ]


async def latest_log(database: ScopedDatabase, site: str) -> tuple[datetime, str]:
    """그 사이트의 가장 새 기록의 (시각, 계정)."""
    async with plain(database) as connection:
        result = await connection.execute(
            text("SELECT changed_at, account FROM site_changes WHERE site = :s ORDER BY id DESC"),
            {"s": site},
        )
        row = result.first()
        assert row is not None
        changed_at = row[0]
        assert isinstance(changed_at, datetime)
        return changed_at, str(row[1])


async def test_등록하면_201과_사이트_하나의_답이_온다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    body = portal_body(
        heading="도우미",
        theme="jacho",
        example_questions=["첫 질문", "둘째 질문"],
        example_questions_style="band",
    )
    async with operator(opened, agent_os) as client:
        response = await register(client, "acme", body)

    answer = response.json()
    assert response.status_code == 201
    assert set(answer) == SITE_KEYS
    assert answer["name"] == "acme"
    assert answer["theme"] == "jacho"
    assert answer["example_questions"] == ["첫 질문", "둘째 질문"]
    assert answer["example_questions_style"] == "band"
    assert answer["portal_enabled"] is True
    assert answer["last_changed_by"] == "alice"
    assert isinstance(answer["save_number"], str)
    assert answer["save_number"].isdigit()


async def test_등록과_고치기의_답은_같은_사이트의_사이트_하나의_답과_같다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        created = await register(client, "acme", site_body())
        assert created.json() == (await client.get(f"{SITES}/acme")).json()

        changed = await replace(
            client, "acme", created.json()["save_number"], site_body(heading="바뀐 이름")
        )
        assert changed.status_code == 200
        assert changed.json() == (await client.get(f"{SITES}/acme")).json()
        assert changed.json()["heading"] == "바뀐 이름"


async def test_사이트_하나의_답에_위젯_설정과_위젯_테스트_페이지_설정_전부가_있다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    await insert_site(
        database,
        "legacy",
        {
            "agent": "assistant",
            "heading": "도우미",
            "mode": "dark",
            "example_questions": ["하나"],
            **SITE_SAVE_SETTINGS,
        },
    )
    async with operator(opened, agent_os) as client:
        answer = (await client.get(f"{SITES}/legacy")).json()

    assert set(answer) == SITE_KEYS
    assert answer["mode"] == "dark"
    assert answer["example_questions_style"] == "pills"
    assert (answer["portal_enabled"], answer["issuer"], answer["assurance"]) == (
        True,
        "https://issuer.example.test",
        "both",
    )
    assert answer["report_url"] == "https://reports.example.test/acme"
    assert (answer["last_changed_at"], answer["last_changed_by"]) == (None, None)


async def test_바꾼_기록이_없는_사이트는_마지막으로_바꾼_때와_계정이_비어_있다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    await insert_site(database, "legacy", {"agent": "assistant"})
    async with operator(opened, agent_os) as client:
        one = (await client.get(f"{SITES}/legacy")).json()
        listed = (await client.get(SITES)).json()["sites"]

    assert (one["last_changed_at"], one["last_changed_by"]) == (None, None)
    assert [
        (site["name"], site["last_changed_at"], site["last_changed_by"]) for site in listed
    ] == [("legacy", None, None)]


async def test_없는_사이트와_꼴이_틀린_이름은_같은_404다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        answers = [
            await client.get(f"{SITES}/acme"),
            await client.get(f"{SITES}/Not_A_Name"),
            await replace(client, "acme", "1", site_body()),
            await replace(client, "Not_A_Name", "1", site_body()),
            await client.delete(f"{SITES}/acme", params={"save_number": "1"}),
            await client.delete(f"{SITES}/Not_A_Name", params={"save_number": "1"}),
        ]

    assert [answer.status_code for answer in answers] == [404] * 6
    assert len({answer.json()["message"] for answer in answers}) == 1
    assert {answer.json()["code"] for answer in answers} == {"not_found"}


async def test_사이트_목록은_마지막으로_바꾼_때가_가까운_차례이고_기록이_없는_줄은_뒤에_이름_차례다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    await insert_site(database, "zeta", {"agent": "z"})
    await insert_site(database, "beta", {"agent": "b"})
    async with operator(opened, agent_os) as client:
        first = await register(client, "first", site_body(heading="첫째"))
        await register(client, "second", site_body())
        await register(client, "third", site_body())
        # 첫째를 고치면 가장 새 기록이 첫째의 것이 되어 맨 앞으로 간다.
        await replace(client, "first", first.json()["save_number"], site_body(heading="고침"))
        listed = (await client.get(SITES)).json()

    assert set(listed) == {"sites"}
    assert [site["name"] for site in listed["sites"]] == [
        "first",
        "third",
        "second",
        "beta",
        "zeta",
    ]
    assert all(set(site) == SUMMARY_KEYS for site in listed["sites"])


async def test_사이트_목록의_줄은_위젯의_이름과_에이전트와_담았는지와_신원_확인_방식을_싣는다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        await register(client, "plain", site_body(heading="도우미"))
        await register(client, "login", portal_body(assurance="login"))
        listed = (await client.get(SITES)).json()["sites"]

    by_name = {site["name"]: site for site in listed}
    assert by_name["plain"]["heading"] == "도우미"
    assert by_name["plain"]["agent"] == "assistant"
    assert (by_name["plain"]["portal_enabled"], by_name["plain"]["assurance"]) == (False, None)
    assert by_name["login"]["heading"] is None
    assert (by_name["login"]["portal_enabled"], by_name["login"]["assurance"]) == (True, "login")
    assert by_name["login"]["last_changed_by"] == "alice"


async def test_사이트_목록의_줄은_발급자를_싣고_담지_않은_줄은_비운다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        await register(client, "plain", site_body())
        await register(client, "login", portal_body(assurance="login"))
        listed = (await client.get(SITES)).json()["sites"]

    by_name = {site["name"]: site for site in listed}
    assert by_name["login"]["issuer"] == "https://issuer.example.test"
    assert by_name["plain"]["issuer"] is None


async def test_사이트_목록과_사이트_하나의_마지막으로_바꾼_때와_계정은_가장_새_기록과_같다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        created = await register(client, "acme", site_body())
        agent_os.me = Answer(200, {"name": "bob"})
        await replace(client, "acme", created.json()["save_number"], site_body(heading="바뀜"))
        one = (await client.get(f"{SITES}/acme")).json()
        listed = (await client.get(SITES)).json()["sites"][0]

    changed_at, account = await latest_log(database, "acme")
    assert account == "bob"
    assert one["last_changed_by"] == listed["last_changed_by"] == "bob"
    assert one["last_changed_at"] == listed["last_changed_at"]
    assert datetime.fromisoformat(str(one["last_changed_at"])) == changed_at


async def test_등록은_바꾼_기록에_값이_있는_항목의_새_값만_남긴다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        await register(client, "acme", site_body(heading="도우미", example_questions=["가"]))

    [(account, site, action, changes)] = await log_rows(database)
    assert (account, site, action) == ("alice", "acme", "create")
    assert changes["heading"] == {"after": "도우미"}
    assert changes["agent"] == {"after": "assistant"}
    assert changes["example_questions"] == {"after": ["가"]}
    assert changes["hide_mode_switch"] == {"after": False}
    assert "intro" not in changes
    assert all(set(change) == {"after"} for change in changes.values())


async def test_고침은_바뀐_항목의_이전_값과_새_값만_남긴다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        created = await register(client, "acme", site_body(heading="옛 이름", intro="그대로"))
        await replace(
            client,
            "acme",
            created.json()["save_number"],
            site_body(heading="새 이름", intro="그대로", tab_title="탭"),
        )

    _, (account, site, action, changes) = await log_rows(database)
    assert (account, site, action) == ("alice", "acme", "update")
    assert changes == {
        "heading": {"before": "옛 이름", "after": "새 이름"},
        "tab_title": {"before": None, "after": "탭"},
    }


async def test_지움은_지우기_전의_값을_이전_값으로_남기고_기록은_사이트를_지워도_남는다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        created = await register(client, "acme", site_body(heading="도우미"))
        deleted = await client.delete(
            f"{SITES}/acme", params={"save_number": created.json()["save_number"]}
        )
        gone = await client.get(f"{SITES}/acme")

    assert deleted.status_code == 204
    assert deleted.content == b""
    assert gone.status_code == 404
    assert await table_count(database, "sites") == 0
    _, (account, site, action, changes) = await log_rows(database)
    assert (account, site, action) == ("alice", "acme", "delete")
    assert changes["heading"] == {"before": "도우미"}
    assert all(set(change) == {"before"} for change in changes.values())


async def test_계정_이름은_Agent_OS가_답한_이름이고_요청이_보낸_값을_쓰지_않는다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    forged = {"X-Operator": "mallory", "X-Account": "mallory", "Authorization": "mallory"}
    cookie = f"{OPERATOR_COOKIE}; account=mallory; name=mallory"
    async with client_for(opened, agent_os_url=agent_os.url) as client:
        await client.post(
            SITES,
            params={"account": "mallory", "name": "mallory"},
            headers={**forged, "Cookie": cookie},
            json={"name": "acme", **site_body()},
        )

    [(account, *_)] = await log_rows(database)
    assert account == "alice"


async def test_바뀐_것이_없는_저장은_성공하고_기록도_저장_번호도_그대로다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        created = (await register(client, "acme", site_body(heading="도우미"))).json()
        # 공백이 붙은 같은 값도 잘라 견주면 바뀐 것이 없다.
        again = await replace(
            client, "acme", created["save_number"], site_body(heading="  도우미  ")
        )

    assert again.status_code == 200
    assert again.json() == created
    assert len(await log_rows(database)) == 1


async def test_고치면_저장_번호가_바뀌고_옛_저장_번호는_거절된다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        first = (await register(client, "acme", site_body(heading="하나"))).json()
        second = (
            await replace(client, "acme", first["save_number"], site_body(heading="둘"))
        ).json()
        stale = await replace(client, "acme", first["save_number"], site_body(heading="셋"))
        stale_delete = await client.delete(
            f"{SITES}/acme", params={"save_number": first["save_number"]}
        )
        current = (await client.get(f"{SITES}/acme")).json()

    assert second["save_number"] != first["save_number"]
    assert [stale.status_code, stale_delete.status_code] == [409, 409]
    assert {stale.json()["code"], stale_delete.json()["code"]} == {"conflict"}
    assert current["heading"] == "둘"
    assert len(await log_rows(database)) == 2


async def test_지우고_같은_이름으로_다시_등록한_사이트는_옛_저장_번호를_든_요청을_받지_않는다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        old = (await register(client, "acme", site_body(heading="옛 사이트"))).json()
        await client.delete(f"{SITES}/acme", params={"save_number": old["save_number"]})
        new = (await register(client, "acme", site_body(heading="새 사이트"))).json()
        stale_save = await replace(client, "acme", old["save_number"], site_body(heading="덮음"))
        stale_delete = await client.delete(
            f"{SITES}/acme", params={"save_number": old["save_number"]}
        )
        current = (await client.get(f"{SITES}/acme")).json()

    assert new["save_number"] != old["save_number"]
    assert [stale_save.status_code, stale_delete.status_code] == [409, 409]
    assert current == new
    assert current["heading"] == "새 사이트"
    # 지운 이름과 다시 등록한 이름의 기록이 한 표에 차례대로 선다.
    assert [(site, action) for _, site, action, _ in await log_rows(database)] == [
        ("acme", "create"),
        ("acme", "delete"),
        ("acme", "create"),
    ]


async def test_저장_번호는_사이트마다_따로_세지_않아_다른_사이트의_수와_겹치지_않는다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        numbers = [
            (await register(client, name, site_body())).json()["save_number"]
            for name in ("one", "two", "three")
        ]

    assert len(set(numbers)) == 3


async def test_지우기에_저장_번호가_없으면_422다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        await register(client, "acme", site_body())
        response = await client.delete(f"{SITES}/acme")

    assert response.status_code == 422
    assert response.json()["violations"][0]["reason"] == "malformed"
    assert await table_count(database, "sites") == 1


async def test_비어_있던_고르는_칸은_기본값으로_답하고_다른_칸만_고치면_그_칸만_기록된다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    await insert_site(database, "legacy", {"agent": "assistant", "heading": "옛 이름"})
    async with operator(opened, agent_os) as client:
        read = (await client.get(f"{SITES}/legacy")).json()
        # 처음 밝기는 비운 것이 "기기 설정을 따른다" 라서 기본값으로 채우지 않는다.
        assert read["mode"] is None
        assert (read["theme"], read["logout_method"], read["expiry_notice_style"]) == (
            "nokcheong",
            "background",
            "card",
        )
        assert (read["login_prompt_style"], read["notice_full_style"]) == ("card", "inline")
        assert read["example_questions_style"] == "list"
        assert read["hide_mode_switch"] is False
        # 화면은 읽은 값을 그대로 돌려보내고 위젯의 이름 하나만 고친다.
        body = {key: read[key] for key in site_body()}
        body["heading"] = "새 이름"
        saved = await replace(client, "legacy", read["save_number"], body)

    assert saved.status_code == 200
    [(_, site, action, changes)] = await log_rows(database)
    assert (site, action) == ("legacy", "update")
    assert changes == {"heading": {"before": "옛 이름", "after": "새 이름"}}


async def test_에이전트가_비어_있던_줄은_빈_채로_답하고_채워야_저장된다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    await insert_site(database, "legacy", {})
    async with operator(opened, agent_os) as client:
        read = (await client.get(f"{SITES}/legacy")).json()
        body = {key: read[key] for key in site_body()}
        empty = await replace(client, "legacy", read["save_number"], body)
        filled = await replace(client, "legacy", read["save_number"], {**body, "agent": "bot"})

    assert read["agent"] is None
    assert empty.status_code == 422
    assert empty.json()["violations"][0]["reason"] == "required"
    assert filled.status_code == 200
    assert filled.json()["agent"] == "bot"


SITE_CALLS: list[tuple[str, str]] = [
    ("GET", SITES),
    ("GET", f"{SITES}/acme"),
    ("POST", SITES),
    ("PUT", f"{SITES}/acme"),
    ("DELETE", f"{SITES}/acme"),
]


def _call(
    client: AsyncClient,
    method: str,
    path: str,
    headers: Mapping[str, str],
    save_number: str = "1",
):
    body = (
        {"name": "acme", **site_body()}
        if method == "POST"
        else {**site_body(), "save_number": save_number}
    )
    return client.request(
        method,
        path,
        headers=headers,
        params={"save_number": save_number} if method == "DELETE" else None,
        json=body if method in ("POST", "PUT") else None,
    )


@pytest.mark.parametrize(("method", "path"), SITE_CALLS)
async def test_로그인하지_않은_요청은_다섯_경로_모두_401이고_아무것도_쓰지_않는다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    method: str,
    path: str,
) -> None:
    async with operator(opened, agent_os) as logged_in:
        saved = (await register(logged_in, "acme", site_body(heading="처음"))).json()["save_number"]
    agent_os.me = Answer(401, {"code": "unauthorized"})
    async with client_for(opened, agent_os_url=agent_os.url) as client:
        response = await _call(client, method, path, {}, saved)

    assert response.status_code == 401
    assert response.json()["code"] == "unauthorized"
    assert "www-authenticate" not in response.headers
    # 저장돼 있던 사이트가 그대로이고(저장 번호도 같다) 바꾼 기록도 등록의 한 줄뿐이다.
    assert await table_count(database, "sites") == 1
    assert await table_count(database, "site_changes") == 1
    async with plain(database) as connection:
        stored = (await connection.execute(text("SELECT save_number FROM sites"))).scalar_one()
    assert str(stored) == saved


@pytest.mark.parametrize(("method", "path"), SITE_CALLS)
async def test_Agent_OS가_답하지_않으면_다섯_경로_모두_503이다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, method: str, path: str
) -> None:
    agent_os.me = Answer(500)
    async with client_for(opened, agent_os_url=agent_os.url) as client:
        response = await _call(client, method, path, OPERATOR_HEADERS)

    assert response.status_code == 503
    assert response.json()["code"] == "service_unavailable"


@pytest.mark.parametrize(("method", "path"), SITE_CALLS)
@pytest.mark.parametrize("site", ["cross-site", "same-site", "none"])
async def test_출처가_어긋난_요청은_다섯_경로_모두_403이고_Agent_OS에_묻지_않는다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, method: str, path: str, site: str
) -> None:
    async with client_for(opened, agent_os_url=agent_os.url) as client:
        response = await _call(client, method, path, {**OPERATOR_HEADERS, "Sec-Fetch-Site": site})

    assert response.status_code == 403
    assert response.json()["code"] == "forbidden"
    assert agent_os.calls == []


async def test_사이트_경로_다섯이_Agent_OS에_보내는_요청은_요청마다_로그인_확인_하나다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        created = await register(client, "acme", site_body())
        await client.get(SITES)
        await client.get(f"{SITES}/acme")
        changed = await replace(
            client, "acme", created.json()["save_number"], site_body(intro="가")
        )
        await client.delete(f"{SITES}/acme", params={"save_number": changed.json()["save_number"]})

    assert {call.path for call in agent_os.calls} == {"/auth/me"}
    assert len(agent_os.calls) == 5


async def test_쿠키_값은_사이트를_저장해도_로그와_어느_표에도_남지_않는다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    mark = "leak-mark-5c2e81"
    cookie = f"__Host-aos_at=AT-{mark}; __Host-aos_rt=RT-{mark}; other=OTHER-{mark}"
    stderr = io.StringIO()
    app = create_app(database=opened, stderr=stderr, agent_os_url=agent_os.url)
    async with client_of(app) as client:
        client.headers["Cookie"] = cookie
        created = await register(client, "acme", site_body())
        await replace(client, "acme", created.json()["save_number"], site_body(heading="바뀜"))
        await replace(client, "acme", "0", site_body())
        await register(client, "bad name", site_body(agent=None))

    async with plain(database) as connection:
        tables = await connection.execute(
            text("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'")
        )
        dumped = ""
        for (name,) in tables.all():
            rows = await connection.execute(text(f'SELECT t::text FROM "{name}" t'))
            dumped += "\n".join(str(row[0]) for row in rows.all())
    assert stderr.getvalue() != ""
    assert dumped != ""
    assert mark not in stderr.getvalue()
    assert mark not in dumped
