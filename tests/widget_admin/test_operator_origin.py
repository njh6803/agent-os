"""운영자용 경로의 요청 출처 검사(명세 portal-admin "저장 경로", ADR 0062 결정 "요청 출처 검사").

Agent OS 와 같은 규칙이다. `Sec-Fetch-Site` 가 있으면 `same-origin` 만 받고, 없으면 `Origin` 도 없을
때만 받는다. `Sec-Fetch-Mode` 와 그 밖의 머리는 보지 않는다. 검사는 로그인 확인보다 앞에 서고,
운영자용 접두사 아래에만 선다.
"""

from __future__ import annotations

import io

import pytest
from tests.widget_admin.agent_os_stub import AgentOsStub
from tests.widget_admin.support import client_for

from widget_admin.database import WidgetAdminDatabase

LOGIN_COOKIE = "__Host-aos_at=ACCESS-1; __Host-aos_rt=REFRESH-1"
# 셋째 값은 검사와 로그인 확인을 지난 뒤의 답이다. 로그인 서버의 등록과 고치기는 본문 없이, 지우기는
# 저장 번호 없이 불러 422 이고, 항목이 없는 표에서 하나를 읽으면 404 다.
OPERATOR_REQUESTS = [
    ("GET", "/operator/me", 200),
    ("POST", "/operator/refresh", 204),
    ("GET", "/operator/login-servers", 200),
    ("POST", "/operator/login-servers", 422),
    ("GET", "/operator/login-servers/corp", 404),
    ("PUT", "/operator/login-servers/corp", 422),
    ("DELETE", "/operator/login-servers/corp", 422),
]

REJECTED = [
    {"Sec-Fetch-Site": "cross-site"},
    {"Sec-Fetch-Site": "same-site"},
    {"Sec-Fetch-Site": "none"},
    {"Origin": "https://other.example.test"},
    # `Sec-Fetch-Site` 가 있으면 `Origin` 이 같은 출처의 것이어도 `same-origin` 만 지난다.
    {"Sec-Fetch-Site": "cross-site", "Origin": "http://widget-admin.test"},
    {"Sec-Fetch-Site": "same-origin-ish"},
]
REJECTED_IDS = [
    "cross-site",
    "same-site",
    "none",
    "Origin만 있다",
    "머리 둘이 있고 cross-site",
    "모르는 값",
]
ACCEPTED = [
    {"Sec-Fetch-Site": "same-origin"},
    {"Sec-Fetch-Site": "same-origin", "Origin": "http://widget-admin.test"},
    {},
    {"Sec-Fetch-Mode": "cors"},
]
ACCEPTED_IDS = ["same-origin", "same-origin과 Origin", "머리가 둘 다 없다", "Sec-Fetch-Mode만 있다"]


@pytest.mark.parametrize(("method", "path", "passed"), OPERATOR_REQUESTS)
@pytest.mark.parametrize("extra", REJECTED, ids=REJECTED_IDS)
async def test_출처가_어긋난_요청은_403이고_Agent_OS에_묻지_않는다(
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    method: str,
    path: str,
    passed: int,
    extra: dict[str, str],
) -> None:
    del passed
    async with client_for(opened, agent_os_url=agent_os.url) as client:
        response = await client.request(method, path, headers={"Cookie": LOGIN_COOKIE, **extra})

    body = response.json()
    assert response.status_code == 403
    assert body["code"] == "forbidden"
    assert body["violations"] == []
    assert "www-authenticate" not in response.headers
    assert "x-request-id" in response.headers
    # 로그인 확인보다 앞이라 Agent OS 에 아무것도 가지 않는다.
    assert agent_os.calls == []


@pytest.mark.parametrize("extra", REJECTED, ids=REJECTED_IDS)
async def test_403의_봉투와_기록은_어느_머리가_무슨_값이었는지_싣지_않는다(
    opened: WidgetAdminDatabase, extra: dict[str, str]
) -> None:
    stderr = io.StringIO()
    async with client_for(opened, stderr, agent_os_url="http://127.0.0.1:1") as client:
        response = await client.get("/operator/me", headers=extra)

    assert response.status_code == 403
    shown = response.text + stderr.getvalue()
    for name, value in extra.items():
        assert name.lower() not in shown.lower()
        assert value not in shown
    assert len(stderr.getvalue().splitlines()) == 1


@pytest.mark.parametrize(("method", "path", "passed"), OPERATOR_REQUESTS)
@pytest.mark.parametrize("extra", ACCEPTED, ids=ACCEPTED_IDS)
async def test_같은_출처이거나_브라우저가_아닌_요청은_지나_Agent_OS에_묻는다(
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    method: str,
    path: str,
    passed: int,
    extra: dict[str, str],
) -> None:
    async with client_for(opened, agent_os_url=agent_os.url) as client:
        response = await client.request(method, path, headers={"Cookie": LOGIN_COOKIE, **extra})

    assert response.status_code == passed
    assert len(agent_os.calls) == 1


async def test_없는_운영자용_경로도_출처가_어긋나면_403이고_맞으면_404다(
    opened: WidgetAdminDatabase,
) -> None:
    """미들웨어가 라우팅보다 바깥이라 문서에 없는 경로도 검사에 걸린다."""
    async with client_for(opened) as client:
        rejected = await client.get("/operator/nothing", headers={"Sec-Fetch-Site": "cross-site"})
        accepted = await client.get("/operator/nothing")

    assert rejected.status_code == 403
    assert accepted.status_code == 404


async def test_위젯_설정과_상태_확인은_출처_검사를_받지_않는다(
    opened: WidgetAdminDatabase,
) -> None:
    """위젯은 다른 사이트의 페이지에서 설정을 읽는 것이 본래 용도다."""
    headers = {"Sec-Fetch-Site": "cross-site", "Origin": "https://customer.example.test"}
    async with client_for(opened) as client:
        settings = await client.get("/widget-settings/nobody", headers=headers)
        health = await client.get("/health", headers=headers)

    assert settings.status_code == 404
    assert settings.json()["code"] == "not_found"
    assert health.status_code == 200
