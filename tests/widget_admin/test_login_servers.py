"""로그인 서버를 등록하고 읽는 운영자용 경로(명세 portal-login-admin "항목의 칸", "저장 경로", "비밀
값의 상태", "등록할 주소", "바꾼 기록"과 Testing Decisions (가)).

위젯 테스트 페이지의 서버는 대역이다. 대역은 암호화를 맡기면 정해 둔 글을, 상태를 물으면 정해 둔
이름들과 주소의 틀을 답한다.
"""

from __future__ import annotations

import io
from collections.abc import Mapping

import pytest
from httpx import AsyncClient
from sqlalchemy import text
from tests.postgres_support import plain
from tests.widget_admin.agent_os_stub import AgentOsStub, Answer
from tests.widget_admin.portal_stub import SEALED, PortalStub, Raw, address_templates
from tests.widget_admin.support import (
    GENEROUS,
    LOGIN_SERVERS,
    SITE_SAVE_SETTINGS,
    insert_login_server,
    insert_site,
    login_server_body,
    operator,
    register,
    register_login_server,
    site_body,
    table_count,
    violation_pairs,
)
from tools.database_for_tests import ScopedDatabase

from widget_admin.database import WidgetAdminDatabase
from widget_admin.portal_check import (
    LOGIN_SERVER_SECRET_PATH,
    LOGIN_SERVER_STATES_PATH,
    LoginServerSecretRequest,
    LoginServerStatesRequest,
)

# 대역의 주소 틀이 `https://` 라 사이트가 받는다.
ADDRESSES = {**address_templates().model_dump(), "accepted_by_sites": True}
FIELDS = (
    "name",
    "method",
    "issuer",
    "client_id",
    "client_auth",
    "subject_claim",
    "scopes",
    "session",
    "session_minutes",
    "logout",
)
ITEM_KEYS = {
    *FIELDS,
    "secret_state",
    "sites",
    "save_number",
    "last_changed_at",
    "last_changed_by",
}


async def rows(database: ScopedDatabase, sql: str) -> list[Mapping[str, object]]:
    async with plain(database) as connection:
        result = await connection.execute(text(sql))
        return [dict(row) for row in result.mappings()]


def secrets_sent(portal: PortalStub) -> list[LoginServerSecretRequest]:
    """대역이 받은 암호화 물음들."""
    return [
        LoginServerSecretRequest.model_validate_json(call.body)
        for call in portal.calls_to(LOGIN_SERVER_SECRET_PATH)
    ]


def asked_states(portal: PortalStub) -> list[list[str]]:
    """대역이 받은 상태 물음마다의 항목 이름들."""
    return [
        [
            item.name
            for item in LoginServerStatesRequest.model_validate_json(call.body).login_servers
        ]
        for call in portal.calls_to(LOGIN_SERVER_STATES_PATH)
    ]


async def read(client: AsyncClient, name: str) -> dict[str, object]:
    """항목 하나를 읽은 답의 `login_server`."""
    response = await client.get(f"{LOGIN_SERVERS}/{name}")
    assert response.status_code == 200
    return response.json()["login_server"]


# --- 등록과 읽기 -------------------------------------------------------------------------------


async def test_등록하면_암호화한_글이_남고_등록한_값과_상태와_주소를_답한다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        response = await register_login_server(client)
        detail = response.json()
        again = (await client.get(f"{LOGIN_SERVERS}/corp")).json()

    assert response.status_code == 201
    assert set(detail) == {"login_server", "addresses"}
    assert detail["addresses"] == ADDRESSES
    item = detail["login_server"]
    assert set(item) == ITEM_KEYS
    sent = login_server_body()
    assert {key: item[key] for key in FIELDS} == {key: sent[key] for key in FIELDS}
    assert (item["secret_state"], item["sites"], item["last_changed_by"]) == ("set", [], "alice")
    assert isinstance(item["save_number"], str) and int(item["save_number"]) > 0
    assert item["last_changed_at"] is not None
    assert again == detail

    [asked] = secrets_sent(portal)
    assert (asked.issuer, asked.client_id, asked.client_secret) == (
        "https://idp.example.test",
        "agent-os-portal",
        "registered-secret",
    )
    [row] = await rows(database, "SELECT * FROM login_servers")
    assert row["client_secret_sealed"] == SEALED


async def test_목록은_이름_순이고_하나의_답과_같은_항목을_싣는다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        for name in ("zeta", "alpha", "mid"):
            assert (await register_login_server(client, name=name)).status_code == 201
        listed = (await client.get(LOGIN_SERVERS)).json()
        alpha = await read(client, "alpha")

    assert set(listed) == {"login_servers", "addresses"}
    assert listed["addresses"] == ADDRESSES
    assert [item["name"] for item in listed["login_servers"]] == ["alpha", "mid", "zeta"]
    assert listed["login_servers"][0] == alpha
    numbers = [int(item["save_number"]) for item in listed["login_servers"]]
    assert len(set(numbers)) == 3


async def test_항목이_없어도_주소를_답한다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        listed = (await client.get(LOGIN_SERVERS)).json()

    assert listed == {"login_servers": [], "addresses": ADDRESSES}
    assert asked_states(portal) == [[]]


@pytest.mark.parametrize("name", ["nobody", "Corp", "a", "a" * 64, "corp%20"])
async def test_없는_이름과_꼴이_틀린_이름의_읽기는_404다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub, name: str
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        assert (await register_login_server(client)).status_code == 201
        response = await client.get(f"{LOGIN_SERVERS}/{name}")

    assert response.status_code == 404
    assert response.json()["code"] == "not_found"


async def test_그_항목을_쓰는_사이트의_이름이_이름_순으로_온다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    using = {**SITE_SAVE_SETTINGS, "login_server": "corp"}

    async with operator(opened, agent_os, portal_url=portal.url) as client:
        for name in ("corp", "other"):
            assert (await register_login_server(client, name=name)).status_code == 201
        # 사이트가 항목을 가리키게 하는 저장 경로는 아직 없어 표에 직접 넣는다.
        await insert_site(database, "zeta", {**using, "issuer": "https://z.example.test"})
        await insert_site(database, "acme", {**using, "issuer": "https://a.example.test"})
        await insert_site(database, "nothing", {})
        listed = (await client.get(LOGIN_SERVERS)).json()["login_servers"]
        corp = await read(client, "corp")

    assert [(item["name"], item["sites"]) for item in listed] == [
        ("corp", ["acme", "zeta"]),
        ("other", []),
    ]
    assert corp["sites"] == ["acme", "zeta"]


async def test_바꾼_기록이_없는_항목은_바꾼_때와_계정이_비어_온다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    # 등록 경로는 기록을 늘 남겨, 기록이 없는 줄은 표에 직접 넣어야 생긴다.
    await insert_login_server(database, "corp")

    async with operator(opened, agent_os, portal_url=portal.url) as client:
        corp = await read(client, "corp")

    assert (corp["last_changed_at"], corp["last_changed_by"]) == (None, None)


async def test_발급자와_클라이언트_식별자가_같아도_이름이_다르면_등록된다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        first = await register_login_server(client, name="corp")
        second = await register_login_server(client, name="corp-two")

    assert (first.status_code, second.status_code) == (201, 201)
    assert await table_count(database, "login_servers") == 2


@pytest.mark.parametrize(
    ("method", "path"),
    [("GET", LOGIN_SERVERS), ("POST", LOGIN_SERVERS), ("GET", f"{LOGIN_SERVERS}/corp")],
)
async def test_로그인하지_않았으면_401이고_아무것도_묻지_않고_남기지_않는다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
    method: str,
    path: str,
) -> None:
    agent_os.me = Answer(401, {"code": "unauthorized"})
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        body = login_server_body() if method == "POST" else None
        response = await client.request(method, path, json=body)

    assert response.status_code == 401
    assert portal.calls == []
    assert await table_count(database, "login_servers") == 0


# --- 값을 다듬는 규칙 --------------------------------------------------------------------------


async def test_글_칸의_앞뒤_공백과_줄바꿈을_떼고_저장하고_암호화에도_같은_글자가_간다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        response = await register_login_server(
            client,
            name="  corp\n",
            issuer=" https://idp.example.test/realms/acme/ \r\n",
            client_id="\tagent-os-portal  ",
            client_secret="  registered secret\n",
            subject_claim=" preferred_username ",
            scopes=[" openid ", "email\n"],
        )

    item = response.json()["login_server"]
    assert response.status_code == 201
    # 발급자는 받은 글자 그대로다. 끝의 `/` 를 떼거나 붙이지 않는다.
    assert item["name"] == "corp"
    assert item["issuer"] == "https://idp.example.test/realms/acme/"
    assert (item["client_id"], item["subject_claim"]) == ("agent-os-portal", "preferred_username")
    assert item["scopes"] == ["openid", "email"]
    [asked] = secrets_sent(portal)
    assert (asked.issuer, asked.client_id, asked.client_secret) == (
        item["issuer"],
        item["client_id"],
        "registered secret",
    )


async def test_같은_범위가_두_번이면_하나로_줄이고_차례는_받은_대로다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        response = await register_login_server(
            client, scopes=["profile", "openid", "profile", "email", "openid"]
        )

    assert response.json()["login_server"]["scopes"] == ["profile", "openid", "email"]


@pytest.mark.parametrize("minutes", [None, 480, 0, 99999])
async def test_로그인_서버가_정한_시각을_고르면_길이는_비어_저장된다(
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
    minutes: int | None,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        response = await register_login_server(client, session="id_token", session_minutes=minutes)

    assert response.status_code == 201, f"답 {response.status_code}"
    assert response.json()["login_server"]["session_minutes"] is None


@pytest.mark.parametrize(
    "overrides",
    [
        {"name": "ab"},
        {"name": "a" * 63},
        {"issuer": "https://idp.example.test/" + "a" * (2000 - len("https://idp.example.test/"))},
        {"client_id": "a" * 200},
        {"client_id": "with space ~ !"},
        {"client_secret": "a" * 2000},
        {"subject_claim": "a" * 100},
        {"scopes": ["openid", "a" * (1000 - len("openid "))]},
        {"scopes": ["openid", "!#[]~", "https://example.test/scope"]},
        {"session_minutes": 1},
        {"session_minutes": 43200},
        {"client_auth": "post", "logout": "login_server"},
    ],
    ids=lambda overrides: ",".join(overrides),
)
async def test_경계에_닿는_값은_받는다(
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
    overrides: dict[str, object],
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        response = await register_login_server(client, **overrides)

    assert response.status_code == 201


# --- 거절 --------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("overrides", "expected"),
    [
        ({"name": "  "}, ("body.name", "required")),
        ({"name": "Corp"}, ("body.name", "bad_format")),
        ({"name": "a"}, ("body.name", "bad_format")),
        ({"name": "a" * 64}, ("body.name", "bad_format")),
        ({"issuer": ""}, ("body.issuer", "required")),
        ({"issuer": "http://idp.example.test"}, ("body.issuer", "not_url")),
        ({"issuer": "http://localhost:8080"}, ("body.issuer", "not_url")),
        ({"issuer": "idp.example.test"}, ("body.issuer", "not_url")),
        ({"issuer": "https://idp.example.test?x=1"}, ("body.issuer", "not_url")),
        ({"issuer": "https://idp.example.test?"}, ("body.issuer", "not_url")),
        ({"issuer": "https://idp.example.test#frag"}, ("body.issuer", "not_url")),
        ({"issuer": "https://idp.example.test#"}, ("body.issuer", "not_url")),
        ({"issuer": "https://user@idp.example.test"}, ("body.issuer", "url_userinfo")),
        ({"issuer": "https://idp.example.test/" + "a" * 2000}, ("body.issuer", "too_long")),
        ({"client_id": " "}, ("body.client_id", "required")),
        ({"client_id": "식별자"}, ("body.client_id", "bad_format")),
        ({"client_id": "a\nb"}, ("body.client_id", "bad_format")),
        ({"client_id": "a" * 201}, ("body.client_id", "too_long")),
        ({"client_secret": None}, ("body.client_secret", "required")),
        ({"client_secret": " \n"}, ("body.client_secret", "required")),
        ({"client_secret": "a\tb"}, ("body.client_secret", "bad_format")),
        ({"client_secret": "비밀"}, ("body.client_secret", "bad_format")),
        ({"client_secret": "a" * 2001}, ("body.client_secret", "too_long")),
        ({"subject_claim": ""}, ("body.subject_claim", "required")),
        ({"subject_claim": "a\nb"}, ("body.subject_claim", "bad_format")),
        ({"subject_claim": "a\x00b"}, ("body.subject_claim", "bad_format")),
        ({"subject_claim": "a" * 101}, ("body.subject_claim", "too_long")),
        ({"scopes": []}, ("body.scopes", "required")),
        ({"scopes": ["profile"]}, ("body.scopes", "required")),
        ({"scopes": ["openid", ""]}, ("body.scopes", "bad_format")),
        ({"scopes": ["openid", "two words"]}, ("body.scopes", "bad_format")),
        ({"scopes": ["openid", 'a"b']}, ("body.scopes", "bad_format")),
        ({"scopes": ["openid", "a\\b"]}, ("body.scopes", "bad_format")),
        ({"scopes": ["openid", "a" * (1001 - len("openid "))]}, ("body.scopes", "too_long")),
        ({"session_minutes": None}, ("body.session_minutes", "required")),
        ({"session_minutes": 0}, ("body.session_minutes", "out_of_range")),
        ({"session_minutes": 43201}, ("body.session_minutes", "out_of_range")),
        ({"session_minutes": -1}, ("body.session_minutes", "out_of_range")),
        ({"session_minutes": "480"}, ("body.session_minutes", "malformed")),
        ({"session_minutes": 480.5}, ("body.session_minutes", "malformed")),
        ({"session_minutes": True}, ("body.session_minutes", "malformed")),
        ({"method": "ldap"}, ("body.method", "malformed")),
        ({"client_auth": "none"}, ("body.client_auth", "malformed")),
        ({"session": "forever"}, ("body.session", "malformed")),
        ({"logout": "everywhere"}, ("body.logout", "malformed")),
        ({"scopes": "openid"}, ("body.scopes", "malformed")),
        ({"unknown_field": 1}, ("body.unknown_field", "malformed")),
    ],
)
async def test_어긋난_칸은_까닭과_함께_422이고_아무것도_남기지_않고_비밀_값을_보내지_않는다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
    overrides: dict[str, object],
    expected: tuple[str, str],
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        response = await register_login_server(client, **overrides)

    assert response.status_code == 422
    assert response.json()["code"] == "invalid_request"
    assert violation_pairs(response) == {expected}
    assert await table_count(database, "login_servers") == 0
    assert await table_count(database, "login_server_changes") == 0
    assert portal.calls_to(LOGIN_SERVER_SECRET_PATH) == []


@pytest.mark.parametrize("missing", [*FIELDS, "client_secret"])
async def test_빠진_칸을_기본값으로_메우지_않고_거절한다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
    missing: str,
) -> None:
    body = login_server_body()
    del body[missing]
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        response = await client.post(LOGIN_SERVERS, json=body)

    assert response.status_code == 422
    assert violation_pairs(response) == {(f"body.{missing}", "malformed")}
    assert await table_count(database, "login_servers") == 0


async def test_어긋난_칸을_모두_모아_답한다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        assert (await register_login_server(client)).status_code == 201
        response = await register_login_server(
            client,
            issuer="http://idp.example.test",
            client_id="",
            client_secret=None,
            subject_claim="a" * 101,
            scopes=["profile"],
            session_minutes=0,
        )

    assert violation_pairs(response) == {
        ("body.name", "name_taken"),
        ("body.issuer", "not_url"),
        ("body.client_id", "required"),
        ("body.client_secret", "required"),
        ("body.subject_claim", "too_long"),
        ("body.scopes", "required"),
        ("body.session_minutes", "out_of_range"),
    }


async def test_같은_이름의_항목이_있으면_name_taken이고_앞선_항목이_남는다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        first = await register_login_server(client)
        second = await register_login_server(client, issuer="https://other.example.test")

    assert second.status_code == 422
    assert violation_pairs(second) == {("body.name", "name_taken")}
    assert len(secrets_sent(portal)) == 1
    [row] = await rows(database, "SELECT issuer FROM login_servers")
    assert row["issuer"] == first.json()["login_server"]["issuer"]


# --- 비밀 값의 상태와 등록할 주소 --------------------------------------------------------------


async def test_풀리지_않는_항목은_다시_넣기이고_답마다_새로_묻는다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        for name in ("broken", "fine"):
            assert (await register_login_server(client, name=name)).status_code == 201
        portal.calls.clear()
        portal.unreadable = {"broken"}
        first = (await client.get(LOGIN_SERVERS)).json()["login_servers"]
        portal.unreadable = set()
        second = (await client.get(LOGIN_SERVERS)).json()["login_servers"]
        portal.unreadable = {"fine"}
        one = await read(client, "fine")

    assert [item["secret_state"] for item in first] == ["must_reenter", "set"]
    assert [item["secret_state"] for item in second] == ["set", "set"]
    assert one["secret_state"] == "must_reenter"
    assert asked_states(portal) == [["broken", "fine"], ["broken", "fine"], ["fine"]]
    sent = LoginServerStatesRequest.model_validate_json(portal.calls[0].body).login_servers[0]
    assert (sent.issuer, sent.client_id, sent.client_secret_sealed) == (
        "https://idp.example.test",
        "agent-os-portal",
        SEALED,
    )


# 대역이 답을 늦출 때 앱이 먼저 끊도록 앱의 제한 시간을 짧게 준다.
SHORT = 0.3
UNREACHABLE = "http://127.0.0.1:1"


@pytest.mark.parametrize(
    ("raw", "address"),
    [
        (None, None),
        (None, UNREACHABLE),
        (Raw(500, "boom"), "stub"),
        (Raw(200, "not json"), "stub"),
        (Raw(200, '{"unreadable": []}'), "stub"),
        (Raw(200, "{}", delay=1.0), "stub"),
    ],
    ids=["주소가 없다", "닿지 않는다", "오류 상태", "JSON이 아니다", "칸이 빠졌다", "늦다"],
)
async def test_상태를_묻지_못하면_확인하지_못함과_null_주소이고_로그에_줄을_남기지_않는다(
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
    capfd: pytest.CaptureFixture[str],
    raw: Raw | None,
    address: str | None,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        assert (await register_login_server(client)).status_code == 201
    portal.calls.clear()
    portal.states_raw = raw
    url = portal.url if address == "stub" else address
    log = io.StringIO()
    async with operator(
        opened,
        agent_os,
        portal_url=url,
        portal_timeout=SHORT if raw is not None and raw.delay else GENEROUS,
        stderr=log,
    ) as client:
        listed = (await client.get(LOGIN_SERVERS)).json()
        for _ in range(2):
            assert (await client.get(LOGIN_SERVERS)).json() == listed
        one = (await client.get(f"{LOGIN_SERVERS}/corp")).json()

    assert listed["addresses"] is None
    assert [item["secret_state"] for item in listed["login_servers"]] == ["unknown"]
    assert (one["addresses"], one["login_server"]["secret_state"]) == (None, "unknown")
    assert len(portal.calls) == (4 if address == "stub" else 0)
    assert log.getvalue() == ""
    assert capfd.readouterr().err == ""


@pytest.mark.parametrize(
    ("origin", "status"),
    [
        ("https://portal.example.test", 201),
        ("http://localhost:3000", 201),
        ("http://portal.localhost:3000", 201),
        ("http://portal.example.internal", 422),
    ],
)
async def test_사이트가_주소를_받는지의_표시는_사이트_저장의_거절과_같다(
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
    origin: str,
    status: int,
) -> None:
    portal.addresses = address_templates(origin)
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        addresses = (await client.get(LOGIN_SERVERS)).json()["addresses"]
        saved = await register(
            client,
            "acme",
            site_body(
                login_url=addresses["login"].replace("{name}", "corp"),
                logout_url=addresses["logout"].replace("{name}", "corp"),
            ),
        )

    assert saved.status_code == status
    assert addresses["accepted_by_sites"] is (status == 201)


# --- 바꾼 기록 ---------------------------------------------------------------------------------


async def test_등록은_바꾼_기록_한_줄을_남기고_비밀_값은_바뀌었다는_표시만_남긴다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        response = await register_login_server(client, session="id_token")

    assert response.status_code == 201
    [row] = await rows(
        database, "SELECT account, login_server, action, changes FROM login_server_changes"
    )
    assert (row["account"], row["login_server"], row["action"]) == ("alice", "corp", "create")
    sent = login_server_body(session="id_token")
    expected = {
        key: {"after": sent[key]} for key in FIELDS if key not in ("name", "session_minutes")
    }
    assert row["changes"] == {**expected, "client_secret": {"changed": True}}


async def test_바꾼_기록을_남기지_못하면_항목도_남지_않는다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with plain(database) as connection:
        await connection.execute(
            text("ALTER TABLE login_server_changes ADD CONSTRAINT probe_refuses CHECK (false)")
        )
        await connection.commit()

    log = io.StringIO()
    async with operator(opened, agent_os, portal_url=portal.url, stderr=log) as client:
        response = await register_login_server(client)

    assert response.status_code == 500
    assert "IntegrityError" in log.getvalue()
    left = await table_count(database, "login_servers")
    assert left == 0, f"남은 항목 {left}"


async def test_거절한_등록은_바꾼_기록을_남기지_않는다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        assert (await register_login_server(client)).status_code == 201
        assert (await register_login_server(client)).status_code == 422

    assert await table_count(database, "login_server_changes") == 1
