"""로그인 서버를 고치고 이름을 바꾸고 지우는 운영자용 경로(명세 portal-login-admin "저장 경로",
"이름 바꾸기", "지우기", "바꾼 기록"과 Testing Decisions (가)).

위젯 테스트 페이지의 서버는 대역이다. 겹친 저장의 맞물림은 `test_site_interleaving.py` 가 보고, 비밀
값이 남지 않는 것은 `test_login_server_secrets.py` 가 본다.
"""

from __future__ import annotations

import asyncio
import io
from collections.abc import Mapping

import pytest
from sqlalchemy import text
from tests.postgres_support import plain
from tests.widget_admin.agent_os_stub import AgentOsStub, Answer
from tests.widget_admin.portal_stub import SEALED, PortalStub, Raw
from tests.widget_admin.support import (
    GENEROUS,
    LOGIN_SERVERS,
    OPERATOR_HEADERS,
    SEALED_AGAIN,
    client_for,
    insert_login_server,
    login_server_body,
    login_server_update_body,
    operator,
    registered_login_server,
    remove_login_server,
    table_count,
    until_asked_for_secret,
    update_login_server,
    violation_pairs,
)
from tools.database_for_tests import ScopedDatabase

from widget_admin.database import WidgetAdminDatabase
from widget_admin.portal_check import (
    LOGIN_SERVER_SECRET_PATH,
    LOGIN_SERVER_STATES_PATH,
    LoginServerSecretRequest,
)

SHORT = 0.3
UNREACHABLE = "http://127.0.0.1:1"


async def rows(database: ScopedDatabase, sql: str) -> list[Mapping[str, object]]:
    async with plain(database) as connection:
        result = await connection.execute(text(sql))
        return [dict(row) for row in result.mappings()]


async def stored_row(database: ScopedDatabase, name: str) -> Mapping[str, object]:
    [row] = await rows(database, f"SELECT * FROM login_servers WHERE name = '{name}'")
    return row


async def changes_after_registration(database: ScopedDatabase) -> list[Mapping[str, object]]:
    """등록 뒤에 남은 바꾼 기록."""
    return await rows(
        database,
        "SELECT account, login_server, action, changes FROM login_server_changes "
        "WHERE action <> 'create' ORDER BY id",
    )


def sealed_requests(portal: PortalStub) -> list[LoginServerSecretRequest]:
    return [
        LoginServerSecretRequest.model_validate_json(call.body)
        for call in portal.calls_to(LOGIN_SERVER_SECRET_PATH)
    ]


# --- 고치기 ------------------------------------------------------------------------------------


async def test_고치면_칸이_바뀌고_저장_번호가_오르고_답은_고친_항목이다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        response = await update_login_server(
            client,
            "corp",
            item,
            client_auth="post",
            subject_claim="preferred_username",
            scopes=["openid", "email"],
            session_minutes=60,
            logout="login_server",
        )
        again = (await client.get(f"{LOGIN_SERVERS}/corp")).json()

    assert response.status_code == 200
    updated = response.json()["login_server"]
    assert response.json() == again
    assert (updated["client_auth"], updated["subject_claim"]) == ("post", "preferred_username")
    assert updated["scopes"] == ["openid", "email"]
    assert (updated["session_minutes"], updated["logout"]) == (60, "login_server")
    assert int(str(updated["save_number"])) > int(str(item["save_number"]))
    assert updated["last_changed_at"] != item["last_changed_at"]
    row = await stored_row(database, "corp")
    assert row["client_secret_sealed"] == SEALED


async def test_비밀_값을_비운_고치기는_저장해_둔_글을_그대로_두고_맡기지_않는다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        portal.calls.clear()
        portal.sealed = SEALED_AGAIN
        response = await update_login_server(client, "corp", item, session_minutes=60)

    assert response.status_code == 200
    assert sealed_requests(portal) == []
    assert (await stored_row(database, "corp"))["client_secret_sealed"] == SEALED


@pytest.mark.parametrize(
    "overrides",
    [
        {"issuer": "https://other.example.test"},
        {"client_id": "another-client"},
        {"issuer": "https://other.example.test", "client_id": "another-client"},
    ],
    ids=["발급자", "클라이언트 식별자", "둘 다"],
)
async def test_발급자나_클라이언트_식별자를_고치며_비밀_값을_비우면_required다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
    overrides: dict[str, object],
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        portal.calls.clear()
        response = await update_login_server(client, "corp", item, **overrides)

    assert response.status_code == 422
    assert violation_pairs(response) == {("body.client_secret", "required")}
    assert portal.calls == []
    row = await stored_row(database, "corp")
    assert (row["issuer"], row["client_id"]) == ("https://idp.example.test", "agent-os-portal")
    assert await changes_after_registration(database) == []


async def test_발급자를_고치며_비밀_값을_넣으면_새_값에_묶어_암호화해_저장한다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        portal.calls.clear()
        portal.sealed = SEALED_AGAIN
        response = await update_login_server(
            client,
            "corp",
            item,
            issuer="  https://new.example.test\n",
            client_secret=" new-secret ",
        )

    assert response.status_code == 200
    [asked] = sealed_requests(portal)
    assert (asked.issuer, asked.client_id, asked.client_secret) == (
        "https://new.example.test",
        "agent-os-portal",
        "new-secret",
    )
    assert (await stored_row(database, "corp"))["client_secret_sealed"] == SEALED_AGAIN


@pytest.mark.parametrize(
    "overrides",
    [{"subject_claim": "email"}, {"name": "corp-two"}, {"issuer": " https://idp.example.test "}],
    ids=["사람을 구별하는 값", "이름", "공백만 다른 발급자"],
)
async def test_발급자와_식별자가_저장된_값이면_비밀_값_없이_받는다(
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
    overrides: dict[str, object],
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        response = await update_login_server(client, "corp", item, **overrides)

    assert response.status_code == 200


async def test_빈_글의_비밀_값은_비운_것이_아니라_required다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        response = await update_login_server(client, "corp", item, client_secret="  ")

    assert violation_pairs(response) == {("body.client_secret", "required")}


async def test_다시_넣어야_하는_항목도_다른_칸만_고치는_저장은_된다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        portal.unreadable = {"corp"}
        response = await update_login_server(client, "corp", item, session_minutes=60)

    assert response.status_code == 200
    assert response.json()["login_server"]["secret_state"] == "must_reenter"


async def test_어긋난_칸은_모두_모아_422이고_바뀌지_않고_비밀_값을_보내지_않는다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        await registered_login_server(client, name="other")
        item = await registered_login_server(client)
        before = await stored_row(database, "corp")
        portal.calls.clear()
        response = await update_login_server(
            client,
            "corp",
            item,
            name="other",
            issuer="http://idp.example.test",
            client_secret="비밀",
            scopes=["profile"],
            session_minutes=0,
        )

    assert response.status_code == 422
    assert violation_pairs(response) == {
        ("body.name", "name_taken"),
        ("body.issuer", "not_url"),
        ("body.client_secret", "bad_format"),
        ("body.scopes", "required"),
        ("body.session_minutes", "out_of_range"),
    }
    assert portal.calls == []
    assert await stored_row(database, "corp") == before
    assert await changes_after_registration(database) == []


@pytest.mark.parametrize(
    ("overrides", "expected"),
    [
        ({"name": "Corp"}, ("body.name", "bad_format")),
        ({"method": "ldap"}, ("body.method", "malformed")),
        ({"session_minutes": "480"}, ("body.session_minutes", "malformed")),
        ({"unknown_field": 1}, ("body.unknown_field", "malformed")),
    ],
)
async def test_꼴이_틀린_칸은_등록과_같은_까닭으로_거절한다(
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
    overrides: dict[str, object],
    expected: tuple[str, str],
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        response = await update_login_server(client, "corp", item, **overrides)

    assert response.status_code == 422
    assert violation_pairs(response) == {expected}


@pytest.mark.parametrize("missing", ["client_secret", "save_number", "name", "logout"])
async def test_빠진_칸은_malformed다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub, missing: str
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        body = login_server_update_body(item)
        del body[missing]
        response = await client.put(f"{LOGIN_SERVERS}/corp", json=body)

    assert response.status_code == 422
    assert violation_pairs(response) == {(f"body.{missing}", "malformed")}


@pytest.mark.parametrize("name", ["nobody", "Corp", "a", "a" * 64])
async def test_없는_이름과_꼴이_틀린_이름의_고치기는_404다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub, name: str
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        # 칸의 값이 어긋나 있어도 404 가 앞선다.
        response = await update_login_server(client, name, item, session_minutes=0)

    assert response.status_code == 404
    assert response.json()["code"] == "not_found"


async def test_저장_번호가_다르면_칸의_까닭_없이_409이고_비밀_값을_보내지_않는다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        portal.calls.clear()
        response = await update_login_server(
            client, "corp", {**item, "save_number": "0"}, client_secret="s", session_minutes=0
        )

    assert response.status_code == 409
    assert response.json()["code"] == "conflict"
    assert response.json()["violations"] == []
    assert portal.calls == []
    assert await changes_after_registration(database) == []


async def test_바뀐_칸이_없는_저장은_기록도_저장_번호도_그대로다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        response = await update_login_server(client, "corp", item)

    assert response.status_code == 200
    assert response.json()["login_server"] == item
    assert await changes_after_registration(database) == []


async def test_같은_비밀_값을_다시_넣은_저장은_바뀐_저장이다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        response = await update_login_server(
            client, "corp", item, client_secret="registered-secret"
        )

    updated = response.json()["login_server"]
    assert int(str(updated["save_number"])) > int(str(item["save_number"]))
    [change] = await changes_after_registration(database)
    assert change["changes"] == {"client_secret": {"changed": True}}


async def test_고침의_기록은_바뀐_칸의_이전_값과_새_값이고_비밀_값_없이는_표시가_없다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        # `id_token` 으로 바꾸면 길이가 비어 저장된다. 요청에 값이 있어도 지운다.
        response = await update_login_server(
            client, "corp", item, session="id_token", scopes=["openid"]
        )

    assert response.status_code == 200
    assert response.json()["login_server"]["session_minutes"] is None
    [change] = await changes_after_registration(database)
    assert (change["account"], change["login_server"], change["action"]) == (
        "alice",
        "corp",
        "update",
    )
    assert change["changes"] == {
        "scopes": {"before": ["openid", "profile"], "after": ["openid"]},
        "session": {"before": "fixed", "after": "id_token"},
        "session_minutes": {"before": 480, "after": None},
    }


async def test_차례만_바뀐_범위도_바뀐_저장이다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        response = await update_login_server(client, "corp", item, scopes=["profile", "openid"])

    assert response.status_code == 200
    [change] = await changes_after_registration(database)
    assert change["changes"] == {
        "scopes": {"before": ["openid", "profile"], "after": ["profile", "openid"]}
    }


async def test_바꾼_기록을_남기지_못하면_고친_값도_남지_않는다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
    before = await stored_row(database, "corp")
    async with plain(database) as connection:
        await connection.execute(
            text(
                "ALTER TABLE login_server_changes ADD CONSTRAINT probe_refuses "
                "CHECK (action = 'create')"
            )
        )
        await connection.commit()

    log = io.StringIO()
    async with operator(opened, agent_os, portal_url=portal.url, stderr=log) as client:
        response = await update_login_server(client, "corp", item, session_minutes=60)

    assert response.status_code == 500
    assert "IntegrityError" in log.getvalue()
    assert await stored_row(database, "corp") == before


# --- 위젯 테스트 페이지의 서버가 답하지 않을 때 ------------------------------------------------


@pytest.mark.parametrize(
    "raw",
    [None, Raw(500, "boom")],
    ids=["주소가 없다", "오류 상태"],
)
async def test_비밀_값도_이름도_바꾸지_않는_저장은_그_서버가_답하지_않아도_된다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
    raw: Raw | None,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
    portal.secret_raw = portal.states_raw = raw
    log = io.StringIO()
    async with operator(
        opened, agent_os, portal_url=None if raw is None else portal.url, stderr=log
    ) as client:
        response = await update_login_server(client, "corp", item, session_minutes=60)

    assert response.status_code == 200
    assert response.json()["login_server"]["secret_state"] == "unknown"
    assert response.json()["addresses"] is None
    assert (await stored_row(database, "corp"))["session_minutes"] == 60
    assert log.getvalue() == ""


@pytest.mark.parametrize(
    ("overrides", "failing"),
    [
        ({"client_secret": "new-secret"}, "secret"),
        ({"name": "corp-two"}, "states"),
        ({"name": "corp-two", "client_secret": "new-secret"}, "secret"),
        ({"name": "corp-two", "client_secret": "new-secret"}, "states"),
    ],
    ids=["비밀 값", "이름", "둘 다에서 암호화", "둘 다에서 주소"],
)
@pytest.mark.parametrize(
    ("raw", "kind"),
    [
        (None, "no_address"),
        (Raw(500, "boom"), "bad_status"),
        (Raw(200, "{}"), "bad_answer"),
        (Raw(200, "{}", delay=1.0), "timeout"),
    ],
    ids=["주소가 없다", "오류 상태", "꼴이 틀리다", "늦다"],
)
async def test_답을_얻지_못한_저장은_502이고_아무것도_바뀌지_않고_종류만_한_줄_남긴다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
    overrides: dict[str, object],
    failing: str,
    raw: Raw | None,
    kind: str,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
    before = await stored_row(database, "corp")
    if failing == "secret":
        portal.secret_raw = raw
    else:
        portal.states_raw = raw
    log = io.StringIO()
    async with operator(
        opened,
        agent_os,
        portal_url=None if raw is None else portal.url,
        portal_timeout=SHORT if kind == "timeout" else GENEROUS,
        stderr=log,
    ) as client:
        response = await update_login_server(client, "corp", item, **overrides)

    assert response.status_code == 502, f"답 {response.status_code}"
    assert response.json()["code"] == "portal_unavailable"
    assert response.json()["violations"] == []
    [line] = log.getvalue().splitlines()
    assert f"PortalUnavailable: {kind}" in line
    assert await stored_row(database, "corp") == before
    assert await table_count(database, "login_servers") == 1
    assert await changes_after_registration(database) == []


async def test_이름을_바꾸는_저장은_닿지_않는_주소로는_502다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
    async with operator(opened, agent_os, portal_url=UNREACHABLE) as client:
        response = await update_login_server(client, "corp", item, name="corp-two")

    assert response.status_code == 502
    assert (await stored_row(database, "corp"))["name"] == "corp"


async def test_비밀_값과_이름을_함께_바꾸면_두_물음을_함께_보낸다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        portal.calls.clear()
        portal.hold(LOGIN_SERVER_SECRET_PATH)
        portal.hold(LOGIN_SERVER_STATES_PATH)
        task = asyncio.create_task(
            update_login_server(client, "corp", item, name="corp-two", client_secret="new-secret")
        )
        try:
            # 둘을 차례로 보내면 첫째의 답이 붙들려 있어 둘째가 오지 않는다.
            async with asyncio.timeout(GENEROUS):
                while not (
                    portal.calls_to(LOGIN_SERVER_SECRET_PATH)
                    and portal.calls_to(LOGIN_SERVER_STATES_PATH)
                ):
                    await asyncio.sleep(0.02)
        finally:
            portal.release(LOGIN_SERVER_SECRET_PATH)
            portal.release(LOGIN_SERVER_STATES_PATH)
        response = await task

    assert response.status_code == 200


async def test_그_서버의_답을_기다리는_동안_줄을_잠그지_않는다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        portal.calls.clear()
        portal.hold(LOGIN_SERVER_SECRET_PATH)
        task = asyncio.create_task(
            update_login_server(client, "corp", item, client_secret="new-secret")
        )
        try:
            await until_asked_for_secret(portal)
            async with plain(database) as connection:
                await connection.execute(
                    text("LOCK TABLE login_servers IN ACCESS EXCLUSIVE MODE NOWAIT")
                )
                await connection.rollback()
        finally:
            portal.release(LOGIN_SERVER_SECRET_PATH)
        response = await task

    assert response.status_code == 200


async def test_암호화를_맡긴_동안_다른_저장이_끝났으면_409이고_앞선_저장이_남는다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        portal.calls.clear()
        portal.sealed = SEALED_AGAIN
        portal.hold(LOGIN_SERVER_SECRET_PATH)
        late = asyncio.create_task(
            update_login_server(
                client, "corp", item, client_secret="new-secret", session_minutes=60
            )
        )
        try:
            await until_asked_for_secret(portal)
            early = await update_login_server(client, "corp", item, session_minutes=120)
        finally:
            portal.release(LOGIN_SERVER_SECRET_PATH)
        response = await late

    assert early.status_code == 200
    assert response.status_code == 409, f"답 {response.status_code}"
    row = await stored_row(database, "corp")
    assert (row["session_minutes"], row["client_secret_sealed"]) == (120, SEALED)
    assert len(await changes_after_registration(database)) == 1


# --- 이름 바꾸기 --------------------------------------------------------------------------------


async def test_이름을_바꾸면_새_이름으로_읽히고_바꾼_때와_계정이_이어진다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        response = await update_login_server(client, "corp", item, name="  corp-two ")
        old = await client.get(f"{LOGIN_SERVERS}/corp")
        renamed = (await client.get(f"{LOGIN_SERVERS}/corp-two")).json()["login_server"]

    assert response.status_code == 200
    assert response.json()["login_server"] == renamed
    assert old.status_code == 404
    assert renamed["last_changed_by"] == "alice"
    assert renamed["last_changed_at"] != item["last_changed_at"]
    assert int(renamed["save_number"]) > int(str(item["save_number"]))
    [change] = await changes_after_registration(database)
    assert (change["login_server"], change["action"]) == ("corp-two", "update")
    assert change["changes"] == {"name": {"before": "corp", "after": "corp-two"}}
    assert (await stored_row(database, "corp-two"))["client_secret_sealed"] == SEALED


async def test_본문의_이름이_앞뒤_공백만_다르면_이름_바꾸기가_아니다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        portal.states_raw = Raw(500, "boom")
        response = await update_login_server(client, "corp", item, name=" corp ")

    assert response.status_code == 200
    assert response.json()["login_server"]["name"] == "corp"


async def test_새_이름을_쓰는_항목이_있으면_name_taken이고_답이_먼저다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        await registered_login_server(client, name="other")
        item = await registered_login_server(client)
        portal.calls.clear()
        portal.states_raw = Raw(500, "boom")
        response = await update_login_server(client, "corp", item, name="other")

    assert response.status_code == 422
    assert violation_pairs(response) == {("body.name", "name_taken")}
    assert portal.calls == []
    assert await table_count(database, "login_servers") == 2


async def test_암호화를_맡긴_사이에_새_이름이_등록되면_name_taken이다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        portal.calls.clear()
        portal.hold(LOGIN_SERVER_SECRET_PATH)
        task = asyncio.create_task(
            update_login_server(client, "corp", item, name="taken", client_secret="new-secret")
        )
        try:
            await until_asked_for_secret(portal)
            await insert_login_server(database, "taken")
        finally:
            portal.release(LOGIN_SERVER_SECRET_PATH)
        response = await task

    assert response.status_code == 422, f"답 {response.status_code}"
    assert violation_pairs(response) == {("body.name", "name_taken")}
    assert await changes_after_registration(database) == []


# --- 지우기 ------------------------------------------------------------------------------------


async def test_지우면_항목과_암호화한_글이_없어지고_지운_기록이_남는다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client, session="id_token")
        portal.calls.clear()
        response = await remove_login_server(client, "corp", item["save_number"])
        listed = (await client.get(LOGIN_SERVERS)).json()["login_servers"]

    assert (response.status_code, response.content) == (204, b"")
    assert listed == []
    assert await table_count(database, "login_servers") == 0
    assert portal.calls_to(LOGIN_SERVER_SECRET_PATH) == []
    [change] = await changes_after_registration(database)
    assert (change["account"], change["login_server"], change["action"]) == (
        "alice",
        "corp",
        "delete",
    )
    sent = login_server_body(session="id_token")
    assert change["changes"] == {
        key: {"before": sent[key]}
        for key in (
            "method",
            "issuer",
            "client_id",
            "client_auth",
            "subject_claim",
            "scopes",
            "session",
            "logout",
        )
    }


async def test_지우기는_위젯_테스트_페이지의_서버를_부르지_않는다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        portal.calls.clear()
        assert (await remove_login_server(client, "corp", item["save_number"])).status_code == 204

    assert portal.calls == []


async def test_지운_이름은_다시_등록되고_바꾼_때가_새_등록의_것이다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        assert (await remove_login_server(client, "corp", item["save_number"])).status_code == 204
        again = await registered_login_server(client)

    assert int(str(again["save_number"])) > int(str(item["save_number"]))
    assert again["last_changed_at"] != item["last_changed_at"]


@pytest.mark.parametrize("name", ["nobody", "Corp", "a" * 64])
async def test_없는_이름과_꼴이_틀린_이름의_지우기는_404다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub, name: str
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        response = await remove_login_server(client, name, item["save_number"])

    assert response.status_code == 404


async def test_저장_번호가_다른_지우기는_409이고_남는다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
        response = await remove_login_server(client, "corp", f"0{item['save_number']}")

    assert response.status_code == 409
    assert response.json()["code"] == "conflict"
    assert await table_count(database, "login_servers") == 1
    assert await changes_after_registration(database) == []


async def test_저장_번호가_없는_지우기는_422다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        await registered_login_server(client)
        response = await client.delete(f"{LOGIN_SERVERS}/corp")

    assert response.status_code == 422
    assert violation_pairs(response) == {("query.save_number", "malformed")}
    assert await table_count(database, "login_servers") == 1


@pytest.mark.parametrize("method", ["PUT", "DELETE"])
async def test_로그인하지_않았으면_고치기와_지우기가_401이고_바뀌지_않는다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
    method: str,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        item = await registered_login_server(client)
    portal.calls.clear()
    agent_os.me = Answer(401, {"code": "unauthorized"})
    async with client_for(opened, agent_os_url=agent_os.url, portal_url=portal.url) as client:
        # 로그인을 확인하지 않으면 저장 번호가 맞아 고치거나 지워지는 요청이다.
        body = login_server_update_body(item, session_minutes=60) if method == "PUT" else None
        response = await client.request(
            method,
            f"{LOGIN_SERVERS}/corp",
            json=body,
            params=None if method == "PUT" else {"save_number": str(item["save_number"])},
            headers=OPERATOR_HEADERS,
        )

    assert response.status_code == 401
    assert portal.calls == []
    assert await table_count(database, "login_servers") == 1
    assert await changes_after_registration(database) == []
