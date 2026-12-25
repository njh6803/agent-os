"""위젯 테스트 페이지 서버가 부르는 안쪽 길 `GET /internal/portal-settings`(명세 portal-admin "저장
경로"의 안쪽 길, 티켓 15).

로그인을 보지 않고, 위젯 테스트 페이지에 담은 사이트의 정해진 여섯 칸과 로그인 서버 항목의
목록을 싣고, 요청마다 데이터베이스에서 읽는다(사이트와 항목을 같은 시점의 값으로 읽는지는
`test_site_interleaving.py` 가 본다). 요청 출처 검사가 운영자용 경로와 다르다. 안쪽 길은 브라우저가
부르지 않으므로 `Sec-Fetch-Site` 나 `Origin` 이 하나라도 있으면 `same-origin` 이어도 403 이다.
사이트는 저장 경로(운영자 로그인 대역을 거친 등록·고치기·지우기)로 넣는다.
"""

from __future__ import annotations

import io

import pytest
from httpx import AsyncClient
from tests.widget_admin.agent_os_stub import AgentOsStub
from tests.widget_admin.portal_stub import PortalStub
from tests.widget_admin.support import (
    OPERATOR_HEADERS,
    client_for,
    operator,
    portal_body,
    register,
    registered_login_server,
    replace,
    site_body,
)

from widget_admin.database import WidgetAdminDatabase

PATH = "/internal/portal-settings"
SITE_KEYS = {"name", "issuer", "assurance", "report_url", "widget_name", "login_server"}
# 항목의 칸 열과 암호화한 글이다. 저장 번호와 바꾼 기록과 쓰는 사이트는 싣지 않는다.
LOGIN_SERVER_KEYS = {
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
    "client_secret_sealed",
}


def _issuer(name: str) -> str:
    return f"https://{name}.example.test"


async def _put_portal(writer: AsyncClient, name: str, **overrides: object) -> str:
    """위젯 테스트 페이지에 담는 사이트를 저장 경로로 등록하고 저장 번호를 돌려준다."""
    body = portal_body(issuer=_issuer(name), **overrides)
    response = await register(writer, name, body)
    assert response.status_code == 201
    return str(response.json()["save_number"])


async def test_담은_사이트만_정해진_여섯_칸만_실린다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as writer:
        await _put_portal(
            writer,
            "acme",
            heading="아크미 도우미",
            assurance="both",
            report_url="https://reports.example.test/acme",
            agent="secret-agent",
            intro="소개 글",
            notice_full="고지 전문입니다.",
        )
    async with client_for(opened, agent_os_url=agent_os.url) as client:
        response = await client.get(PATH)

    assert response.status_code == 200
    body = response.json()
    assert set(body) == {"sites", "login_servers"}
    assert body["sites"] == [
        {
            "name": "acme",
            "issuer": "https://acme.example.test",
            "assurance": "both",
            "report_url": "https://reports.example.test/acme",
            "widget_name": "아크미 도우미",
            "login_server": None,
        }
    ]
    assert set(body["sites"][0]) == SITE_KEYS
    # 에이전트와 고지 전문과 저장 번호 같은 다른 칸의 값은 어디에도 실리지 않는다.
    assert "secret-agent" not in response.text
    assert "고지 전문입니다." not in response.text
    assert "save_number" not in response.text


async def test_보고서_링크가_없는_사이트는_null로_실린다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as writer:
        await _put_portal(writer, "acme", report_url=None)
    async with client_for(opened, agent_os_url=agent_os.url) as client:
        response = await client.get(PATH)

    assert response.json()["sites"][0]["report_url"] is None


async def test_담지_않은_사이트는_빠진다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as writer:
        await _put_portal(writer, "kept")
        response = await register(writer, "plain", site_body(heading="담지 않은 위젯"))
        assert response.status_code == 201
    async with client_for(opened, agent_os_url=agent_os.url) as client:
        response = await client.get(PATH)

    assert [site["name"] for site in response.json()["sites"]] == ["kept"]
    assert "담지 않은 위젯" not in response.text


async def test_담은_사이트가_하나도_없으면_빈_목록이다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as writer:
        response = await register(writer, "plain", site_body())
        assert response.status_code == 201
    async with client_for(opened, agent_os_url=agent_os.url) as client:
        response = await client.get(PATH)

    assert response.status_code == 200
    assert response.json() == {"sites": [], "login_servers": []}


async def test_위젯의_이름이_비어_있으면_빈_글자로_실린다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as writer:
        await _put_portal(writer, "unnamed", heading=None)
    async with client_for(opened, agent_os_url=agent_os.url) as client:
        response = await client.get(PATH)

    assert response.json()["sites"][0]["widget_name"] == ""


async def test_사이트는_이름의_오름차순으로_실린다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as writer:
        for name in ("zeta", "alpha", "mid-site", "midas"):
            await _put_portal(writer, name)
    async with client_for(opened, agent_os_url=agent_os.url) as client:
        response = await client.get(PATH)

    # 붙임표(0x2d)는 소문자보다 앞이라 `C` 정렬에서는 `mid-site` 가 `midas` 보다 앞선다. 언어 정렬
    # (`en_US.utf8`)은 붙임표를 건너뛰고 견줘 `midas` 를 앞에 둔다.
    assert [site["name"] for site in response.json()["sites"]] == [
        "alpha",
        "mid-site",
        "midas",
        "zeta",
    ]


async def test_로그인_쿠키가_없어도_답하고_Agent_OS를_부르지_않는다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as writer:
        await _put_portal(writer, "acme")
    agent_os.calls.clear()
    async with client_for(opened, agent_os_url=agent_os.url) as client:
        without_cookie = await client.get(PATH)
        with_cookie = await client.get(PATH, headers=OPERATOR_HEADERS)

    assert without_cookie.status_code == 200
    assert with_cookie.status_code == 200
    assert agent_os.calls == []


async def test_응답은_저장하지_않게_한다(opened: WidgetAdminDatabase) -> None:
    async with client_for(opened) as client:
        response = await client.get(PATH)

    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    assert "x-request-id" in response.headers


REJECTED = [
    {"Sec-Fetch-Site": "same-origin"},
    {"Sec-Fetch-Site": "cross-site"},
    {"Sec-Fetch-Site": "same-site"},
    {"Sec-Fetch-Site": "none"},
    {"Origin": "https://other.example.test"},
    # 운영자용 경로는 이 둘을 받는다. 안쪽 길은 `Origin` 이 같은 출처의 것이어도 받지 않는다.
    {"Sec-Fetch-Site": "same-origin", "Origin": "http://widget-admin.test"},
]
REJECTED_IDS = [
    "same-origin",
    "cross-site",
    "same-site",
    "none",
    "Origin만 있다",
    "same-origin과 Origin",
]


@pytest.mark.parametrize("extra", REJECTED, ids=REJECTED_IDS)
async def test_브라우저의_머리가_있는_요청은_거절한다(
    opened: WidgetAdminDatabase, extra: dict[str, str]
) -> None:
    stderr = io.StringIO()
    async with client_for(opened, stderr) as client:
        response = await client.get(PATH, headers=extra)

    body = response.json()
    assert response.status_code == 403
    assert body["code"] == "forbidden"
    assert body["violations"] == []
    assert "www-authenticate" not in response.headers
    assert "x-request-id" in response.headers
    # 봉투와 기록에는 어느 머리가 무슨 값이었는지 싣지 않는다.
    shown = response.text + stderr.getvalue()
    for name, value in extra.items():
        assert name.lower() not in shown.lower()
        assert value not in shown


async def test_머리가_전혀_없거나_브라우저가_아닌_머리만_있으면_지난다(
    opened: WidgetAdminDatabase,
) -> None:
    """Node 의 fetch 는 `Sec-Fetch-Mode: cors` 를 보낸다. 그 머리는 보지 않는다."""
    async with client_for(opened) as client:
        bare = await client.get(PATH)
        node = await client.get(PATH, headers={"Sec-Fetch-Mode": "cors"})

    assert bare.status_code == 200
    assert node.status_code == 200


async def test_안쪽_길_접두사의_없는_경로도_머리가_있으면_403이고_없으면_404다(
    opened: WidgetAdminDatabase,
) -> None:
    async with client_for(opened) as client:
        rejected = await client.get("/internal/nothing", headers={"Sec-Fetch-Site": "same-origin"})
        accepted = await client.get("/internal/nothing")

    assert rejected.status_code == 403
    assert accepted.status_code == 404


async def test_안쪽_길의_출처_검사는_운영자용_경로의_규칙을_바꾸지_않는다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    """운영자용 경로는 `same-origin` 을 받고 안쪽 길은 받지 않는다. 둘이 서로를 끌고 가지 않는다."""
    async with client_for(opened, agent_os_url=agent_os.url) as client:
        operator_path = await client.get(
            "/operator/me", headers={**OPERATOR_HEADERS, "Sec-Fetch-Site": "same-origin"}
        )
        internal = await client.get(PATH, headers={"Sec-Fetch-Site": "same-origin"})

    assert operator_path.status_code == 200
    assert internal.status_code == 403


async def test_저장_경로로_값을_바꾸면_바로_다음_요청이_새_값을_답한다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as writer:
        save_number = await _put_portal(
            writer, "acme", assurance="anonymous", report_url=None, heading="처음 이름"
        )
        async with client_for(opened, agent_os_url=agent_os.url) as client:
            first = await client.get(PATH)

            changed = await replace(
                writer,
                "acme",
                save_number,
                portal_body(
                    issuer=_issuer("acme"),
                    assurance="login",
                    report_url="https://reports.example.test/new",
                    heading="바뀐 이름",
                ),
            )
            assert changed.status_code == 200
            second = await client.get(PATH)

    assert first.json()["sites"][0]["assurance"] == "anonymous"
    assert first.json()["sites"][0]["widget_name"] == "처음 이름"
    assert second.json()["sites"] == [
        {
            "name": "acme",
            "issuer": "https://acme.example.test",
            "assurance": "login",
            "report_url": "https://reports.example.test/new",
            "widget_name": "바뀐 이름",
            "login_server": None,
        }
    ]


async def test_쓰는_도중_담거나_뺀_사이트가_다음_요청에_보인다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as writer:
        async with client_for(opened, agent_os_url=agent_os.url) as client:
            empty = await client.get(PATH)
            save_number = await _put_portal(writer, "acme")
            added = await client.get(PATH)
            removed = await replace(
                writer, "acme", save_number, site_body(portal_enabled=False, issuer=None)
            )
            assert removed.status_code == 200
            after_removal = await client.get(PATH)

    assert empty.json()["sites"] == []
    assert [site["name"] for site in added.json()["sites"]] == ["acme"]
    assert after_removal.json()["sites"] == []


async def test_지운_사이트는_다음_요청에_빠진다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as writer:
        save_number = await _put_portal(writer, "acme")
        async with client_for(opened, agent_os_url=agent_os.url) as client:
            before = await client.get(PATH)
            deleted = await writer.delete(f"/operator/sites/acme?save_number={save_number}")
            assert deleted.status_code == 204
            after = await client.get(PATH)

    assert [site["name"] for site in before.json()["sites"]] == ["acme"]
    assert after.json()["sites"] == []


# --- 로그인 서버 항목 ---------------------------------------------------------------------------


async def test_고른_로그인_서버의_이름과_항목의_칸과_암호화한_글이_실린다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as writer:
        await registered_login_server(
            writer, client_secret="raw-secret-value", session="id_token", session_minutes=None
        )
        await _put_portal(writer, "acme", assurance="login", login_server="corp")
    async with client_for(opened, agent_os_url=agent_os.url) as client:
        response = await client.get(PATH)

    body = response.json()
    assert body["sites"][0]["login_server"] == "corp"
    assert body["login_servers"] == [
        {
            "name": "corp",
            "method": "oidc",
            "issuer": "https://idp.example.test",
            "client_id": "agent-os-portal",
            "client_auth": "basic",
            "subject_claim": "sub",
            "scopes": ["openid", "profile"],
            "session": "id_token",
            "session_minutes": None,
            "logout": "local",
            "client_secret_sealed": portal.sealed,
        }
    ]
    assert set(body["login_servers"][0]) == LOGIN_SERVER_KEYS
    # 원래 값과 저장 번호와 바꾼 기록은 실리지 않는다.
    assert "raw-secret-value" not in response.text
    assert "save_number" not in response.text
    assert "last_changed" not in response.text


async def test_사이트가_쓰지_않는_항목도_모두_이름_차례로_실린다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as writer:
        for name in ("zeta", "midas", "mid-corp", "alpha"):
            await registered_login_server(writer, name=name)
    async with client_for(opened, agent_os_url=agent_os.url) as client:
        response = await client.get(PATH)

    # 붙임표(0x2d)는 소문자보다 앞이라 `C` 정렬에서는 `mid-corp` 가 `midas` 보다 앞선다. 언어 정렬
    # (`en_US.utf8`)은 붙임표를 건너뛰고 견줘 `midas` 를 앞에 둔다.
    assert [item["name"] for item in response.json()["login_servers"]] == [
        "alpha",
        "mid-corp",
        "midas",
        "zeta",
    ]
