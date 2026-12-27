"""사이트가 로그인 서버를 가리키는 저장과, 그 때문에 달라지는 이름 바꾸기와 지우기(명세
portal-login-admin "데이터베이스", "이름 바꾸기", "지우기", Testing Decisions (가)).

위젯 테스트 페이지의 서버는 대역이고 주소의 틀은 대역이 답한 것이다. 겹친 저장의 맞물림은
`test_site_interleaving.py` 가 본다.
"""

from __future__ import annotations

from collections.abc import Mapping

import pytest
from httpx import AsyncClient
from sqlalchemy import text
from tests.postgres_support import plain
from tests.widget_admin.agent_os_stub import AgentOsStub
from tests.widget_admin.portal_stub import PortalStub, address_templates
from tests.widget_admin.support import (
    LOGIN_SERVERS,
    SITES,
    operator,
    portal_body,
    register,
    registered_login_server,
    remove_login_server,
    replace,
    site_body,
    table_count,
    update_login_server,
    violation_pairs,
)
from tools.database_for_tests import ScopedDatabase

from widget_admin.database import WidgetAdminDatabase

TEMPLATES = address_templates()


def login_url(server: str) -> str:
    """화면이 그 항목의 로그인 주소로 채우는 값."""
    return TEMPLATES.login.replace("{name}", server)


def logout_url(server: str) -> str:
    return TEMPLATES.logout.replace("{name}", server)


async def signed_site(client: AsyncClient, name: str, **fields: object) -> Mapping[str, object]:
    """위젯 테스트 페이지에 담고 로그인으로 신원을 확인하는 사이트를 등록해 답을 돌려준다. 발급자는
    사이트마다 겹치지 않게 짓는다."""
    body = portal_body(
        **{"assurance": "login", "issuer": f"https://{name}.issuer.example.test", **fields}
    )
    response = await register(client, name, body)
    assert response.status_code == 201, response.text
    return response.json()


async def site_of(client: AsyncClient, name: str) -> Mapping[str, object]:
    return (await client.get(f"{SITES}/{name}")).json()


async def site_log(database: ScopedDatabase, site: str) -> list[Mapping[str, object]]:
    """그 사이트의 등록 뒤에 남은 바꾼 기록."""
    async with plain(database) as connection:
        result = await connection.execute(
            text(
                "SELECT account, action, changes FROM site_changes "
                "WHERE site = :site AND action <> 'create' ORDER BY id"
            ),
            {"site": site},
        )
        return [dict(row) for row in result.mappings()]


# --- 사이트의 저장 -----------------------------------------------------------------------------


async def test_사이트가_고른_로그인_서버는_답과_읽기와_바꾼_기록에_든다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        await registered_login_server(client)
        await registered_login_server(client, name="other")
        created = await signed_site(client, "acme", login_server="corp")
        changed = await replace(
            client,
            "acme",
            str(created["save_number"]),
            portal_body(
                assurance="login",
                issuer="https://acme.issuer.example.test",
                login_server="other",
            ),
        )
        read = await site_of(client, "acme")

    assert created["login_server"] == "corp"
    assert changed.status_code == 200
    assert changed.json()["login_server"] == "other"
    assert read["login_server"] == "other"
    async with plain(database) as connection:
        recorded = (
            await connection.execute(
                text("SELECT changes -> 'login_server' FROM site_changes WHERE action = 'create'")
            )
        ).scalar_one()
    assert recorded == {"after": "corp"}
    [update_log] = await site_log(database, "acme")
    assert update_log["changes"] == {"login_server": {"before": "corp", "after": "other"}}


@pytest.mark.parametrize("name", ["nobody", "Corp", "a", "co\x00rp"])
async def test_없는_항목의_이름은_다른_칸의_까닭과_함께_unknown_login_server다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
    name: str,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        await registered_login_server(client)
        response = await register(
            client,
            "acme",
            portal_body(assurance="login", login_server=name, heading="가" * 61),
        )

    assert response.status_code == 422
    assert violation_pairs(response) == {
        ("body.login_server", "unknown_login_server"),
        ("body.heading", "too_long"),
    }
    assert await table_count(database, "sites") == 0


async def test_없는_항목을_가리키게_고치면_422이고_바뀌지_않는다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        await registered_login_server(client)
        created = await signed_site(client, "acme", login_server="corp")
        response = await replace(
            client,
            "acme",
            str(created["save_number"]),
            portal_body(
                assurance="login",
                issuer="https://acme.issuer.example.test",
                login_server="nobody",
            ),
        )
        read = await site_of(client, "acme")

    assert response.status_code == 422
    assert violation_pairs(response) == {("body.login_server", "unknown_login_server")}
    assert read["login_server"] == "corp"
    assert read["save_number"] == created["save_number"]


@pytest.mark.parametrize(
    "body",
    [
        portal_body(assurance="anonymous", login_server="corp"),
        site_body(login_server="corp"),
        site_body(login_server="nobody"),
    ],
    ids=["익명", "담지_않음", "담지_않음_없는_이름"],
)
async def test_익명이거나_담지_않는_저장은_그_칸을_비운다(
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
    body: dict[str, object],
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        await registered_login_server(client)
        response = await register(client, "acme", body)

    assert response.status_code == 201, f"칸을 비우는 저장이 {response.status_code}"
    assert response.json()["login_server"] is None


async def test_쓰던_사이트를_익명으로_바꾸면_그_칸이_비고_기록에_남는다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        await registered_login_server(client)
        created = await signed_site(client, "acme", login_server="corp")
        response = await replace(
            client,
            "acme",
            str(created["save_number"]),
            portal_body(
                assurance="anonymous",
                issuer="https://acme.issuer.example.test",
                login_server="corp",
            ),
        )

    assert response.json()["login_server"] is None
    [entry] = await site_log(database, "acme")
    assert entry["changes"] == {
        "assurance": {"before": "login", "after": "anonymous"},
        "login_server": {"before": "corp", "after": None},
    }


@pytest.mark.parametrize("assurance", ["login", "both"])
async def test_로그인을_받는_사이트가_그_칸을_비워도_저장된다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, assurance: str
) -> None:
    async with operator(opened, agent_os) as client:
        response = await register(client, "acme", portal_body(assurance=assurance))

    assert response.status_code == 201
    assert response.json()["login_server"] is None


@pytest.mark.parametrize(("sent", "stored"), [("  corp \n", "corp"), ("   ", None)])
async def test_그_칸의_앞뒤_공백은_자르고_빈_글은_비운_것이다(
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
    sent: str,
    stored: str | None,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        await registered_login_server(client)
        response = await register(client, "acme", portal_body(assurance="login", login_server=sent))

    assert response.status_code == 201
    assert response.json()["login_server"] == stored


# --- 이름 바꾸기 -------------------------------------------------------------------------------


async def test_이름을_바꾸면_옛_이름의_주소만_새_이름의_주소로_바뀐다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    hand_login, hand_logout = "https://intra.example.test/in", "https://intra.example.test/out"
    # 사이트마다 (로그인 주소, 로그아웃 주소) 를 저장해 두고, 바꾼 뒤의 값을 본다.
    sites: Mapping[str, tuple[tuple[str | None, str | None], tuple[str | None, str | None]]] = {
        "filled": (
            (login_url("corp"), logout_url("corp")),
            (login_url("staff"), logout_url("staff")),
        ),
        "login-only": (
            (login_url("corp"), hand_logout),
            (login_url("staff"), hand_logout),
        ),
        "logout-only": (
            (hand_login, logout_url("corp")),
            (hand_login, logout_url("staff")),
        ),
        "by-hand": ((hand_login, hand_logout), (hand_login, hand_logout)),
        "empty": ((None, None), (None, None)),
        # 로그인 주소 칸에 로그아웃 주소를 적은 것은 그 칸이 채운 값이 아니라 그대로다.
        "swapped": (
            (logout_url("corp"), login_url("corp")),
            (logout_url("corp"), login_url("corp")),
        ),
    }
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        for name, ((login, logout), _) in sites.items():
            await signed_site(client, name, login_server="corp", login_url=login, logout_url=logout)
        response = await update_login_server(client, "corp", item, name="staff")
        after = {name: await site_of(client, name) for name in sites}

    assert response.status_code == 200
    assert response.json()["login_server"]["sites"] == sorted(sites)
    for name, (_, expected) in sites.items():
        read = after[name]
        assert (read["login_url"], read["logout_url"]) == expected, name
        assert read["login_server"] == "staff", name


async def test_이름을_바꾸면_쓰는_사이트의_저장_번호가_오르고_기록이_한_줄씩_남는다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        await registered_login_server(client, name="other")
        users = [
            await signed_site(client, "filled", login_server="corp", login_url=login_url("corp")),
            await signed_site(client, "by-hand", login_server="corp"),
        ]
        others = [
            await signed_site(
                client, "elsewhere", login_server="other", login_url=login_url("corp")
            ),
            await signed_site(client, "unchosen", login_url=login_url("corp")),
        ]
        response = await update_login_server(client, "corp", item, name="staff")
        after_users = [await site_of(client, str(site["name"])) for site in users]
        after_others = [await site_of(client, str(site["name"])) for site in others]

    assert response.status_code == 200
    for before, after in zip(users, after_users, strict=True):
        assert int(str(after["save_number"])) > int(str(before["save_number"]))
        assert after["last_changed_by"] == "alice"
    assert after_others == others
    assert await site_log(database, "filled") == [
        {
            "account": "alice",
            "action": "update",
            "changes": {
                "login_server": {"before": "corp", "after": "staff"},
                "login_url": {"before": login_url("corp"), "after": login_url("staff")},
            },
        }
    ]
    assert await site_log(database, "by-hand") == [
        {
            "account": "alice",
            "action": "update",
            "changes": {"login_server": {"before": "corp", "after": "staff"}},
        }
    ]
    assert await site_log(database, "elsewhere") == []
    assert await site_log(database, "unchosen") == []


async def test_이름을_바꾸지_않는_저장은_쓰는_사이트를_건드리지_않는다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        before = await signed_site(client, "acme", login_server="corp")
        response = await update_login_server(client, "corp", item, session_minutes=60)
        after = await site_of(client, "acme")

    assert response.status_code == 200
    assert after == before
    assert await site_log(database, "acme") == []


async def test_옛_이름을_다시_등록해도_그_항목을_쓰던_사이트의_옛_화면은_409다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    hand = "https://intra.example.test/login"
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        old = await signed_site(client, "acme", login_server="corp", login_url=hand)
        await update_login_server(client, "corp", item, name="staff")
        await registered_login_server(client, issuer="https://stranger.example.test")
        stale = await replace(
            client,
            "acme",
            str(old["save_number"]),
            portal_body(
                assurance="login",
                issuer="https://acme.issuer.example.test",
                login_server="corp",
                login_url=hand,
            ),
        )
        after = await site_of(client, "acme")

    assert stale.status_code == 409, f"옛 화면의 저장이 {stale.status_code}"
    assert after["login_server"] == "staff"


# --- 지우기 ------------------------------------------------------------------------------------


async def test_쓰는_사이트가_있는_항목의_지우기는_사이트마다_한_줄의_422다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        for name in ("beta", "acme"):
            await signed_site(client, name, login_server="corp")
        response = await remove_login_server(client, "corp", item["save_number"])
        listed = (await client.get(LOGIN_SERVERS)).json()["login_servers"]

    assert response.status_code == 422, f"쓰는 항목의 지우기가 {response.status_code}"
    lines = response.json()["violations"]
    assert [(line["field"], line["reason"], line["site"]) for line in lines] == [
        ("path.name", "in_use", "acme"),
        ("path.name", "in_use", "beta"),
    ]
    assert [entry["name"] for entry in listed] == ["corp"]
    assert await table_count(database, "login_server_changes") == 1


async def test_저장_번호가_다른_지우기는_쓰는_사이트가_있어도_409다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        await registered_login_server(client)
        await signed_site(client, "acme", login_server="corp")
        response = await remove_login_server(client, "corp", "0")

    assert response.status_code == 409
    assert response.json()["violations"] == []


async def test_쓰던_사이트가_놓으면_지워진다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        created = await signed_site(client, "acme", login_server="corp")
        await replace(client, "acme", str(created["save_number"]), site_body())
        response = await remove_login_server(client, "corp", item["save_number"])

    assert response.status_code == 204
    assert await table_count(database, "login_servers") == 0
