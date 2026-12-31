"""사이트가 위젯 테스트 페이지에서 열리는지를 운영자용 답에 싣는다(명세 portal-admin "닫힌 사이트를
알리는 길", 티켓 16).

위젯 관리 서버는 사이트 파일을 읽지 않아 스스로 열림을 알 수 없다. 운영자용 답을 지을 때마다 위젯
테스트 페이지 서버의 안쪽 길에 묻고, 묻지 못하거나 답이 계약에 맞지 않으면 열림만 `unknown` 이다.
그때에도 저장과 나머지 답은 그대로다. 위젯 테스트 페이지 서버는 대역이고, 대역의 답은 계약의
컴포넌트(`SiteOpennessAnswer`)로 짓는다.
"""

from __future__ import annotations

import json

import pytest
from httpx import AsyncClient
from tests.widget_admin.agent_os_stub import AgentOsStub
from tests.widget_admin.portal_stub import PortalStub, Raw
from tests.widget_admin.support import (
    SITES,
    operator,
    portal_body,
    register,
    registered_login_server,
    replace,
    site_body,
)

from widget_admin.database import WidgetAdminDatabase
from widget_admin.portal_check import ClosedReason, PortalOpen, SiteOpenness, SiteOpennessAnswer

OPEN = {"state": "open"}
UNKNOWN = {"state": "unknown"}
# 요청이 대역에 닿은 뒤에 제한 시간이 넘어야 하므로 넉넉히 둔다. 시험 전체를 한 프로세스로 돌면
# 메모리 청소(GC)로 멈춰, 짧게 두면 요청이 닿기 전에 넘는다. 대역은 이보다 훨씬 오래 늦는다.
SHORT = 3.0
LATE = 30.0


def _closed(*reasons: str) -> dict[str, object]:
    return {"state": "closed", "reasons": list(reasons)}


def _issuer(name: str) -> str:
    return f"https://{name}.example.test"


async def _put(client: AsyncClient, name: str, **overrides: object) -> str:
    """위젯 테스트 페이지에 담는 사이트를 등록하고 저장 번호를 돌려준다."""
    response = await register(client, name, portal_body(issuer=_issuer(name), **overrides))
    assert response.status_code == 201
    return str(response.json()["save_number"])


async def _list_openness(client: AsyncClient) -> dict[str, object]:
    listed = (await client.get(SITES)).json()["sites"]
    return {site["name"]: site["portal_openness"] for site in listed}


async def test_목록은_닫힌_사이트에_까닭을_싣고_열린_사이트에는_열림을_싣는다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    portal.closed["broken"] = [ClosedReason.ISSUER_NOT_IN_SITE_FILE, ClosedReason.KEY_MISMATCH]
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        await _put(client, "fine")
        await _put(client, "broken")

        assert await _list_openness(client) == {
            "fine": OPEN,
            "broken": _closed("issuer_not_in_site_file", "key_mismatch"),
        }


async def test_담지_않은_사이트는_묻지_않고_열림이_null이다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        assert (await register(client, "plain", site_body())).status_code == 201

        assert await _list_openness(client) == {"plain": None}
        one = (await client.get(f"{SITES}/plain")).json()
        assert one["portal_openness"] is None

    assert portal.calls == []


async def test_물음은_담은_사이트의_판정에_쓰는_칸만_싣고_브라우저의_머리가_없다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        await _put(client, "acme", assurance="both", agent="secret-agent")
        assert (await register(client, "plain", site_body())).status_code == 201
        portal.calls.clear()

        await client.get(SITES)

    (call,) = portal.calls
    assert (call.method, call.path) == ("POST", "/internal/site-openness")
    assert json.loads(call.body) == {
        "sites": [
            {"name": "acme", "issuer": _issuer("acme"), "assurance": "both", "login_server": None}
        ]
    }
    # 로그인 쿠키와 브라우저가 붙이는 머리를 싣지 않는다. 안쪽 길이 그런 요청을 거절한다.
    assert not call.header_names() & {"cookie", "origin", "sec-fetch-site", "authorization"}


async def test_물음은_지금_저장된_로그인_서버의_이름을_싣고_그_까닭을_답에_옮긴다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    portal.closed["bare"] = [ClosedReason.LOGIN_SERVER_MISSING]
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        await registered_login_server(client)
        await _put(client, "chosen", assurance="login", login_server="corp")
        await _put(client, "bare", assurance="both")
        portal.calls.clear()

        listed = await _list_openness(client)

    assert listed["bare"] == _closed("login_server_missing")
    (call,) = portal.calls
    assert {site["name"]: site["login_server"] for site in json.loads(call.body)["sites"]} == {
        "bare": None,
        "chosen": "corp",
    }


async def test_사이트_하나의_답을_짓는_물음도_저장된_로그인_서버의_이름을_싣는다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    # 목록의 물음은 저장소가 짓고 사이트 하나의 물음은 라우트가 짓는다. 둘을 따로 본다.
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        await registered_login_server(client)
        await _put(client, "chosen", assurance="login", login_server="corp")
        portal.calls.clear()

        await client.get(f"{SITES}/chosen")

    (call,) = portal.calls
    sent = json.loads(call.body)["sites"][0]["login_server"]
    assert sent == "corp", f"사이트 하나의 물음에 실린 로그인 서버: {sent!r}"


async def test_사이트_하나의_답은_데이터베이스의_지금_값으로_묻는다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        await _put(client, "acme")
        portal.calls.clear()
        portal.closed["acme"] = [ClosedReason.ORIGIN_NOT_ALLOWED]

        one = (await client.get(f"{SITES}/acme")).json()

    assert one["portal_openness"] == _closed("origin_not_allowed")
    (call,) = portal.calls
    assert call.asked_names() == ["acme"]


async def test_등록과_고치기의_답이_방금_저장한_값의_열림을_싣는다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    portal.closed["acme"] = [ClosedReason.ISSUER_NOT_IN_SITE_FILE]
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        created = await register(client, "acme", portal_body(issuer=_issuer("acme")))
        assert created.status_code == 201
        assert created.json()["portal_openness"] == _closed("issuer_not_in_site_file")

        # 발급자를 고쳐 저장하면 고친 값으로 묻는다. 대역이 이제 열린다고 답한다.
        del portal.closed["acme"]
        portal.calls.clear()
        updated = await replace(
            client,
            "acme",
            str(created.json()["save_number"]),
            portal_body(issuer="https://fixed.example.test"),
        )

    assert updated.status_code == 200
    assert updated.json()["portal_openness"] == OPEN
    assert json.loads(portal.calls[0].body)["sites"][0]["issuer"] == "https://fixed.example.test"


async def test_담기를_끄고_저장하면_그_답의_열림이_null이다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        save_number = await _put(client, "acme")
        portal.calls.clear()

        updated = await replace(client, "acme", save_number, site_body())

    assert updated.status_code == 200
    assert updated.json()["portal_openness"] is None
    assert portal.calls == []


async def test_사이트_파일의_사이트가_없는_사이트만_확인하지_못함이고_나머지는_답한다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    portal.omitted.add("missing")
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        await _put(client, "fine")
        await _put(client, "missing")

        assert await _list_openness(client) == {"fine": OPEN, "missing": UNKNOWN}


async def test_위젯_테스트_페이지에_담은_사이트가_없으면_묻지_않는다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        assert (await client.get(SITES)).json() == {"sites": []}

    assert portal.calls == []


FAILURES = [
    pytest.param(Raw(500, "{}"), id="오류 상태"),
    pytest.param(Raw(200, "이 답은 JSON이 아니다"), id="JSON이 아닌 답"),
    pytest.param(Raw(200, '{"sites": "목록이 아니다"}'), id="꼴이 아닌 답"),
    pytest.param(
        Raw(
            200,
            json.dumps(
                {
                    "sites": [
                        {
                            "name": "acme",
                            "openness": {"state": "closed", "reasons": ["계약에_없는_까닭"]},
                        }
                    ]
                }
            ),
        ),
        id="계약에 없는 까닭의 이름",
    ),
    pytest.param(
        Raw(200, json.dumps({"sites": [{"name": "acme", "openness": {"state": "unknown"}}]})),
        id="확인하지 못함은 위젯 테스트 페이지가 정하는 값이 아니다",
    ),
    pytest.param(
        Raw(200, json.dumps({"sites": [{"name": "acme", "openness": {"state": "closed"}}]})),
        id="까닭 없는 닫힘",
    ),
]


@pytest.mark.parametrize("raw", FAILURES)
async def test_답이_계약에_맞지_않으면_확인하지_못함이고_저장과_나머지_답은_그대로다(
    raw: Raw, opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    portal.raw = raw
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        created = await register(client, "acme", portal_body(issuer=_issuer("acme")))
        assert created.status_code == 201
        # 물음이 대역까지 가 그 답을 받았다는 표지다. 대역이 서지 않았거나 물음이 나가지 않았어도
        # 같은 값이 나온다.
        assert len(portal.calls) == 1
        assert created.json()["portal_openness"] == UNKNOWN
        assert created.json()["issuer"] == _issuer("acme")

        listed = (await client.get(SITES)).json()["sites"]
        assert [(site["name"], site["portal_openness"]) for site in listed] == [("acme", UNKNOWN)]


async def test_답이_제한_시간_안에_오지_않으면_확인하지_못함이다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, portal: PortalStub
) -> None:
    # 늦게 오는 답은 물은 사이트를 열림으로 답한다. 끝까지 기다리는 클라이언트라면 `open` 이 되어
    # 이 시험이 빨개지고, 제한 시간에 끊어야만 `unknown` 이다.
    late_answer = SiteOpennessAnswer(
        sites=[SiteOpenness(name="acme", openness=PortalOpen(state="open"))]
    )
    portal.raw = Raw(200, late_answer.model_dump_json(), delay=LATE)
    async with operator(opened, agent_os, portal_url=portal.url, portal_timeout=SHORT) as client:
        created = await register(client, "acme", portal_body(issuer=_issuer("acme")))

        assert created.status_code == 201
        # 물음이 대역에 닿았고(대역이 받자마자 적는다) 답이 늦어 기다리다 끊은 것이다.
        assert len(portal.calls) == 1
        assert created.json()["portal_openness"] == UNKNOWN


async def test_닿지_않는_주소는_확인하지_못함이다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os, portal_url="http://127.0.0.1:1") as client:
        created = await register(client, "acme", portal_body(issuer=_issuer("acme")))

        assert created.status_code == 201
        assert created.json()["portal_openness"] == UNKNOWN


async def test_주소가_주어지지_않으면_확인하지_못함이고_뜨는_데_지장이_없다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with operator(opened, agent_os) as client:
        created = await register(client, "acme", portal_body(issuer=_issuer("acme")))

        assert created.status_code == 201
        assert created.json()["portal_openness"] == UNKNOWN
        assert await _list_openness(client) == {"acme": UNKNOWN}
        assert (await client.get(f"{SITES}/acme")).json()["portal_openness"] == UNKNOWN
