"""운영자 로그인 확인의 두 경로를 Agent OS 대역을 두고 본다(명세 portal-admin "로그인 확인", Testing
Decisions의 위젯 관리 서버 사례).

위젯 관리 서버는 받은 로그인 쿠키를 Agent OS 의 "지금 누구인지"에 전해 확인하고, "갱신"은 쿠키를
전해 Agent OS 가 낸 `Set-Cookie` 줄들을 글자 그대로 되돌린다. 대역은 진짜 소켓에 서서 받은 요청을
모두 적어 둔다. 서버가 보낸 머리와 쿠키는 그 기록으로만 본다.
"""

from __future__ import annotations

import io
import re

import pytest
from fastapi import FastAPI
from httpx import AsyncClient, Response
from sqlalchemy import text
from tests.postgres_support import plain
from tests.widget_admin.agent_os_stub import AgentOsStub, Answer
from tests.widget_admin.support import PATIENT_ATTEMPT, UNUSED_AGENT_OS, client_for, client_of
from tools.database_for_tests import ScopedDatabase

from widget_admin.database import WidgetAdminDatabase
from widget_admin.operator_login import OPERATOR_PREFIX
from widget_admin.paths import is_under
from widget_admin.server import create_app

LOGIN_COOKIE = "__Host-aos_at=ACCESS-1; __Host-aos_rt=REFRESH-1"
# 브라우저가 보낸 것 가운데 Agent OS 에 전하지 않는 머리.
BROWSER_ONLY = ("sec-fetch-site", "origin", "referer", "x-forwarded-for", "authorization")
# 갱신이 거절될 때 Agent OS 가 쿠키를 지우는 줄 둘.
CLEARING = [
    "__Host-aos_at=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Strict",
    "__Host-aos_rt=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Strict",
]
# 갱신이 받아 줄 때 내는 새 쿠키 줄 둘. 두 줄을 한 값으로 합쳐 옮기면 줄의 수가 달라진다.
REFRESHED = [
    "__Host-aos_at=ACCESS-2; Path=/; Secure; HttpOnly; SameSite=Strict",
    "__Host-aos_rt=REFRESH-2; Max-Age=600; Path=/; Secure; HttpOnly; SameSite=Strict",
]
# `Secure` 가 없는 표식 쿠키. 대역은 `http` 주소라 `Secure` 쿠키는 쿠키 통이 싣지 않아, 기억하는
# 클라이언트도 `Secure` 쿠키만으로는 시험을 지난다.
MARKER_LINE = "marker=remember-me; Path=/"


def _lines(response: Response) -> list[str]:
    """응답의 `Set-Cookie` 줄을 한 줄씩 그대로 꺼낸다."""
    return [
        value.decode("latin-1") for name, value in response.headers.raw if name == b"set-cookie"
    ]


def _unauthorized(response: Response) -> None:
    body = response.json()
    assert response.status_code == 401
    assert body["code"] == "unauthorized"
    assert "www-authenticate" not in response.headers


def _unavailable(response: Response) -> None:
    body = response.json()
    assert response.status_code == 503
    assert body["code"] == "service_unavailable"
    assert body["code"] != "unauthorized"
    assert "www-authenticate" not in response.headers


async def test_로그인한_운영자의_계정_이름을_답한다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with client_for(opened, agent_os_url=agent_os.url) as client:
        response = await client.get("/operator/me", headers={"Cookie": LOGIN_COOKIE})

    assert response.status_code == 200
    assert response.json() == {"name": "alice"}
    assert agent_os.paths() == ["GET /auth/me"]


@pytest.mark.parametrize("cookie", [LOGIN_COOKIE, None], ids=["쿠키가 있다", "쿠키가 없다"])
async def test_Agent_OS가_거절하면_401이고_WWW_Authenticate가_없다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, cookie: str | None
) -> None:
    agent_os.me = Answer(401, {"code": "unauthorized"})
    headers = {} if cookie is None else {"Cookie": cookie}

    async with client_for(opened, agent_os_url=agent_os.url) as client:
        response = await client.get("/operator/me", headers=headers)

    _unauthorized(response)
    # 쿠키가 없어도 Agent OS 에 묻는다. 서버가 쿠키가 없다는 것을 스스로 판단하지 않는다.
    assert agent_os.paths() == ["GET /auth/me"]


@pytest.mark.parametrize(
    "answer",
    [
        Answer(500, {"code": "internal_error"}),
        Answer(503, {"code": "service_unavailable"}),
        Answer(403, {"code": "forbidden"}),
        Answer(200, {"unexpected": "shape"}),
        Answer(200),
    ],
    ids=["서버 오류 500", "서버 오류 503", "출처 거절 403", "이름이 없는 답", "몸이 없는 답"],
)
async def test_Agent_OS가_서버_오류나_꼴이_맞지_않는_답을_내면_503이고_401과_다르다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, answer: Answer
) -> None:
    agent_os.me = answer

    async with client_for(opened, agent_os_url=agent_os.url) as client:
        response = await client.get("/operator/me", headers={"Cookie": LOGIN_COOKIE})

    _unavailable(response)


async def test_Agent_OS가_제한_시간_안에_답하지_않으면_503이고_기다림이_길지_않다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    agent_os.me = Answer(200, {"name": "alice"}, delay=30.0)
    agent_os.refresh = Answer(204, delay=30.0)

    # 요청이 대역에 닿은 뒤에 기한이 넘어야 하므로 기한을 넉넉히 둔다. 시험 전체를 한 프로세스로
    # 돌면 메모리 청소(GC)로 멈춰, 짧은 기한은 요청이 닿기 전에 넘는다.
    async with client_for(opened, agent_os_url=agent_os.url, login_timeout=3.0) as client:
        me = await client.get("/operator/me", headers={"Cookie": LOGIN_COOKIE})
        refresh = await client.post("/operator/refresh", headers={"Cookie": LOGIN_COOKIE})

    _unavailable(me)
    _unavailable(refresh)
    assert _lines(refresh) == []
    # 받은 요청은 기록에 남았으니 대역에 닿았는데 답이 늦은 것이다. 닿지 못한 것과 섞이지 않는다.
    assert agent_os.paths() == ["GET /auth/me", "POST /auth/refresh"]


async def test_Agent_OS에_닿지_못해도_503이다(opened: WidgetAdminDatabase) -> None:
    async with client_for(opened, agent_os_url=UNUSED_AGENT_OS) as client:
        response = await client.get("/operator/me", headers={"Cookie": LOGIN_COOKIE})

    _unavailable(response)


async def test_확인하지_못한_503의_서버_기록은_원인의_클래스_이름으로_가를_수_있다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    # 늦는 답의 사례는 기한을 짧게 두어 일부러 넘기게 하고, 곧바로 오는 500 의 사례는 기한을
    # 넉넉히 둔 다른 앱에서 본다. 부하로 500 의 답이 짧은 기한을 넘으면 서버 오류가 시간 초과로
    # 읽힌다.
    slow_stderr = io.StringIO()
    slow_app = create_app(
        database=opened, stderr=slow_stderr, agent_os_url=agent_os.url, login_timeout=0.3
    )
    async with client_of(slow_app) as client:
        agent_os.me = Answer(200, {"name": "alice"}, delay=2.0)
        await client.get("/operator/me", headers={"Cookie": LOGIN_COOKIE})

    failed_stderr = io.StringIO()
    failed_app = create_app(
        database=opened,
        stderr=failed_stderr,
        agent_os_url=agent_os.url,
        login_timeout=PATIENT_ATTEMPT,
    )
    async with client_of(failed_app) as client:
        agent_os.me = Answer(500)
        await client.get("/operator/me", headers={"Cookie": LOGIN_COOKIE})

    (timed_out,) = slow_stderr.getvalue().splitlines()
    (server_error,) = failed_stderr.getvalue().splitlines()
    # 어느 제한(호출 전체의 `asyncio.timeout`, 클라이언트의 읽기 제한)이 먼저 걸리느냐에 따라 사슬의
    # 모양이 다르다. 어느 쪽이든 원인의 이름에 시간 초과가 든다.
    assert "<- LoginUnavailable <- " in timed_out
    assert "Timeout" in timed_out.partition("<- LoginUnavailable")[2]
    assert server_error.endswith("<- LoginUnavailable")
    assert "TimeoutError" not in server_error


async def test_Agent_OS가_로그인_시간이_끝났다고_답해도_서버가_스스로_갱신하지_않는다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    agent_os.me = Answer(401, {"code": "unauthorized"})
    agent_os.refresh = Answer(204, set_cookies=REFRESHED)

    async with client_for(opened, agent_os_url=agent_os.url) as client:
        response = await client.get("/operator/me", headers={"Cookie": LOGIN_COOKIE})

    _unauthorized(response)
    assert _lines(response) == []
    assert agent_os.paths() == ["GET /auth/me"]


async def test_갱신의_답이_Agent_OS가_낸_Set_Cookie_줄들과_줄의_수까지_글자_그대로_같다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    agent_os.refresh = Answer(204, set_cookies=REFRESHED)

    async with client_for(opened, agent_os_url=agent_os.url) as client:
        response = await client.post("/operator/refresh", headers={"Cookie": LOGIN_COOKIE})

    assert response.status_code == 204
    assert response.content == b""
    assert _lines(response) == REFRESHED
    assert agent_os.paths() == ["POST /auth/refresh"]


async def test_갱신이_거절되며_쿠키를_지우는_줄을_내도_그_줄이_글자_그대로_돌아오고_401이다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    agent_os.refresh = Answer(401, {"code": "unauthorized"}, set_cookies=CLEARING)

    async with client_for(opened, agent_os_url=agent_os.url) as client:
        response = await client.post("/operator/refresh", headers={"Cookie": LOGIN_COOKIE})

    _unauthorized(response)
    assert _lines(response) == CLEARING


@pytest.mark.parametrize(
    "answer",
    [Answer(500), Answer(503), Answer(403), Answer(429)],
    ids=["500", "503", "403", "429"],
)
async def test_갱신에서_Agent_OS가_받아_주지도_거절하지도_않으면_503이고_줄을_옮기지_않는다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, answer: Answer
) -> None:
    answer.set_cookies = list(REFRESHED)
    agent_os.refresh = answer

    async with client_for(opened, agent_os_url=agent_os.url) as client:
        response = await client.post("/operator/refresh", headers={"Cookie": LOGIN_COOKIE})

    _unavailable(response)
    assert _lines(response) == []


@pytest.mark.parametrize(
    ("method", "path"), [("GET", "/operator/me"), ("POST", "/operator/refresh")]
)
async def test_Agent_OS에는_로그인_쿠키_둘만_담은_Cookie_머리를_싣고_브라우저의_머리는_싣지_않는다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub, method: str, path: str
) -> None:
    sent = {
        "Cookie": f"session=other; {LOGIN_COOKIE.split('; ')[0]}; analytics=x; "
        f"{LOGIN_COOKIE.split('; ')[1]}",
        "Sec-Fetch-Site": "same-origin",
        "Sec-Fetch-Mode": "cors",
        "Origin": "https://widget.example.test:8444",
        "Referer": "https://widget.example.test:8444/sites",
        "X-Forwarded-For": "203.0.113.9",
        "Authorization": "Bearer browser-token",
    }

    async with client_for(opened, agent_os_url=agent_os.url) as client:
        response = await client.request(method, path, headers=sent)

    assert response.status_code in (200, 204)
    [call] = agent_os.calls
    assert call.cookie() == LOGIN_COOKIE
    assert not set(BROWSER_ONLY) & call.header_names()


async def test_Agent_OS에_로그인_쿠키가_없는_요청은_Cookie_머리_없이_간다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    async with client_for(opened, agent_os_url=agent_os.url) as client:
        await client.get("/operator/me", headers={"Cookie": "session=other; analytics=x"})

    [call] = agent_os.calls
    assert call.cookie() is None


async def test_갱신을_지난_뒤_쿠키_없이_보낸_요청에서도_Agent_OS가_받은_요청에_쿠키가_없다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    agent_os.refresh = Answer(204, set_cookies=[*REFRESHED, MARKER_LINE])

    async with client_for(opened, agent_os_url=agent_os.url) as client:
        refreshed = await client.post("/operator/refresh", headers={"Cookie": LOGIN_COOKIE})
        await client.get("/operator/me")
        await client.post("/operator/refresh")

    assert refreshed.status_code == 204
    assert _lines(refreshed) == [*REFRESHED, MARKER_LINE]
    after_first = agent_os.calls[1:]
    assert [call.path for call in after_first] == ["/auth/me", "/auth/refresh"]
    assert [call.cookie() for call in after_first] == [None, None]


def _operator_requests(app: FastAPI) -> list[tuple[str, str]]:
    """계약의 운영자용 오퍼레이션마다 부를 (메서드, 채운 경로). 뒤 티켓이 더하는 경로도 든다."""
    found: list[tuple[str, str]] = []
    for raw_path, operations in app.openapi()["paths"].items():
        path = str(raw_path)
        if not is_under(path, OPERATOR_PREFIX):
            continue
        filled = re.sub(r"\{[^}]+\}", "x", path)
        found.extend((str(method).upper(), filled) for method in operations)
    return found


async def _call_all(client: AsyncClient, app: FastAPI, cookie: str) -> None:
    for method, path in _operator_requests(app):
        await client.request(
            method,
            path,
            headers={"Cookie": cookie},
            json=None if method == "GET" else {},
        )


async def test_계약의_모든_운영자용_경로를_불러도_Agent_OS에_간_요청은_두_경로뿐이다(
    opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    app = create_app(database=opened, stderr=io.StringIO(), agent_os_url=agent_os.url)
    requests = _operator_requests(app)
    agent_os.refresh = Answer(204, set_cookies=REFRESHED)

    async with client_of(app) as client:
        await _call_all(client, app, LOGIN_COOKIE)
        agent_os.me = Answer(401)
        agent_os.refresh = Answer(401, set_cookies=CLEARING)
        await _call_all(client, app, LOGIN_COOKIE)

    # 훑은 범위가 비면 아무것도 부르지 않아 조용히 초록이 된다. 운영자용 경로는 열둘이다.
    assert sorted(requests) == [
        ("DELETE", "/operator/login-servers/x"),
        ("DELETE", "/operator/sites/x"),
        ("GET", "/operator/login-servers"),
        ("GET", "/operator/login-servers/x"),
        ("GET", "/operator/me"),
        ("GET", "/operator/sites"),
        ("GET", "/operator/sites/x"),
        ("POST", "/operator/login-servers"),
        ("POST", "/operator/refresh"),
        ("POST", "/operator/sites"),
        ("PUT", "/operator/login-servers/x"),
        ("PUT", "/operator/sites/x"),
    ]
    assert agent_os.calls
    assert {f"{call.method} {call.path}" for call in agent_os.calls} <= {
        "GET /auth/me",
        "POST /auth/refresh",
    }


async def test_대역은_흉내_내지_않는_경로로_온_요청도_적어_둔다(agent_os: AgentOsStub) -> None:
    # "두 경로뿐" 시험이 서버가 엉뚱한 경로를 불러도 초록이 되지 않게 하는 바닥이다.
    async with AsyncClient(base_url=agent_os.url) as client:
        answer = await client.post("/auth/logout")

    assert answer.status_code == 404
    assert agent_os.paths() == ["POST /auth/logout"]


async def _database_text(database: ScopedDatabase) -> str:
    """데이터베이스의 모든 표의 모든 줄을 글 하나로 모은다."""
    rows: list[str] = []
    async with plain(database) as connection:
        tables = await connection.execute(
            text("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'")
        )
        for (name,) in tables.all():
            dumped = await connection.execute(text(f'SELECT t::text FROM "{name}" t'))
            rows.extend(str(row[0]) for row in dumped.all())
    return "\n".join(rows)


async def test_쿠키_값은_서버의_로그_출력과_데이터베이스의_어느_표에도_남지_않는다(
    database: ScopedDatabase, opened: WidgetAdminDatabase, agent_os: AgentOsStub
) -> None:
    mark = "leak-mark-7f3a9c"
    cookie = f"__Host-aos_at=AT-{mark}; __Host-aos_rt=RT-{mark}; other=OTHER-{mark}"
    stderr = io.StringIO()
    app = create_app(database=opened, stderr=stderr, agent_os_url=agent_os.url)
    agent_os.refresh = Answer(204, set_cookies=REFRESHED)

    async with client_of(app) as client:
        await _call_all(client, app, cookie)
        # 실패 기록이 남는 갈래도 지난다. 기록이 비어 있으면 아래 단언이 아무것도 보지 못한다.
        agent_os.me = Answer(401)
        agent_os.refresh = Answer(401, set_cookies=CLEARING)
        failed = [
            await client.get("/operator/me", headers={"Cookie": cookie}),
            await client.post("/operator/refresh", headers={"Cookie": cookie}),
        ]
        agent_os.me = Answer(500)
        failed.append(await client.get("/operator/me", headers={"Cookie": cookie}))

    assert [response.status_code for response in failed] == [401, 401, 503]
    # 사이트 경로를 빈 본문으로 부른 요청의 실패 줄도 함께 있다. 로그인 쪽 실패 셋은 그대로 센다.
    lines = stderr.getvalue().splitlines()
    assert len([line for line in lines if " status=401 " in line]) == 2
    assert len([line for line in lines if " status=503 " in line]) == 1
    assert len(lines) > 3
    assert mark not in stderr.getvalue()
    assert mark not in "".join(response.text for response in failed)
    assert mark not in await _database_text(database)
    assert await _database_text(database) != ""
