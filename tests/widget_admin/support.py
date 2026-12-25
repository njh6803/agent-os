"""위젯 관리 서버 시험의 도우미. 표에 줄을 SQL 로 직접 넣고, 앱을 지어 부른다.

데이터베이스를 가짜로 바꾸지 않는다. 이 서버의 일은 거의 다 표를 읽는 질의라 가짜로 본 시험은 질의를
보지 못한다(명세 widget-admin-server Testing Decisions).
"""

from __future__ import annotations

import asyncio
import io
from collections.abc import AsyncGenerator, Mapping, Sequence
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient, Response
from sqlalchemy import text
from tests.postgres_support import plain
from tests.widget_admin.agent_os_stub import AgentOsStub
from tests.widget_admin.portal_stub import PortalStub
from tools.database_for_tests import ScopedDatabase

from widget_admin.database import DatabaseUrl, WidgetAdminDatabase, parse_database_url
from widget_admin.main import main as real_main
from widget_admin.operator_login import AgentOsLogin
from widget_admin.portal_check import LOGIN_SERVER_SECRET_PATH, PortalCheck
from widget_admin.server import create_app

# 시험이 짧게 주는 다시 시도 시간과 시도 하나의 제한 시간. 기본값(30초, 5초)을 쓰면 시험이 느리다.
SHORT_RETRY = 0.6
SHORT_INTERVAL = 0.1
SHORT_ATTEMPT = 0.4
# 닿아야 하는 시험은 부하가 큰 실행에서도 시간 때문에 빨개지지 않게 넉넉히 준다. 짧은 값은 시간이
# 지나는 갈래를 일부러 보는 시험만 쓴다(`.claude/rules/tests.md`).
PATIENT_RETRY = 8.0
PATIENT_ATTEMPT = 8.0
# 시간 단언의 상한은 홀로 돈 시간의 넉넉한 배수다(`.claude/rules/tests.md`).
GENEROUS = 20.0
# 비밀번호가 글에 실리는지 보려고 계정 이름과 다른, 알아볼 수 있는 값을 쓴다.
SECRET = "leak_probe_pw"

# `serve` 가 쥐는 백업 폴더. 시험마다 자기 폴더를 쓰도록 `conftest.py` 의 autouse 픽스처가 넣고
# 뺀다. 같은 폴더를 나란히 도는 세션의 서버가 함께 쓰면 둘째가 뜨지 않는다(명세 ops-backup-upgrade
# "서버 명령")
SERVE_BACKUPS: list[Path] = []


def serve_argv(argv: Sequence[str]) -> list[str]:
    """`serve` 에 `--backups` 가 없으면 이 시험의 백업 폴더를 준다. 그 밖의 명령은 그대로 둔다."""
    if argv[0] != "serve" or any(arg.startswith("--backups") for arg in argv):
        return list(argv)
    return [*argv, "--backups", str(SERVE_BACKUPS[-1])]


def main_with_backups(argv: Sequence[str]) -> int:
    """`widget_admin.main.main` 을 부르되 `serve` 에는 이 시험의 백업 폴더를 준다."""
    return real_main(serve_argv(argv))


# 첫 판(마이그레이션 0001)의 위젯 설정 열아홉 칸을 전부 채운 값. 0001 판의 표에도 들어가야 해서
# 둘째 판이 더한 예시 질문의 모양(`EXAMPLE_STYLE_SETTING`)은 넣지 않는다.
FULL_SETTINGS: Mapping[str, object] = {
    "agent": "assistant",
    "heading": "도우미",
    "intro": "무엇이든 물어보세요.",
    "theme": "nokcheong",
    "mode": "dark",
    "placeholder": "질문을 입력하세요",
    "notice_summary": "답변은 부정확할 수 있습니다.",
    "notice_full": "첫째 문단입니다.\n\n둘째 문단입니다.\n줄바꿈이 한 번 있습니다.",
    "login_url": "https://example.com/login",
    "login_label": "로그인",
    "logout_url": "https://example.com/logout",
    "logout_method": "new_window",
    "expiry_notice_style": "banner",
    "tab_title": "도우미 창",
    "contact_url": "https://example.com/contact",
    "example_questions": ["첫 질문", "둘째 질문"],
    "hide_mode_switch": True,
    "login_prompt_style": "intro_button",
    "notice_full_style": "overlay",
}

# 마이그레이션 0002 가 더한 예시 질문의 모양. 위젯 설정을 받아 가는 답이 싣는 스무째 칸이다.
EXAMPLE_STYLE_SETTING: Mapping[str, object] = {"example_questions_style": "pills"}

# 답의 열쇠는 `schema_version` 과 위젯 설정 스무 칸(`FULL_SETTINGS` 의 열아홉과 예시 질문의
# 모양)이다.
BODY_KEYS = frozenset({"schema_version", *FULL_SETTINGS, *EXAMPLE_STYLE_SETTING})

# 마이그레이션 0002 가 더한 칸(`example_questions_style` 과 위젯 테스트 페이지 설정의 넷). 저장 번호
# 는 수열이 줄마다 채워서 줄에 넣을 값이 아니다. `insert_site` 가 이 칸들도 그대로 받는다.
SITE_SAVE_SETTINGS: Mapping[str, object] = {
    **EXAMPLE_STYLE_SETTING,
    "portal_enabled": True,
    "issuer": "https://issuer.example.test",
    "assurance": "both",
    "report_url": "https://reports.example.test/acme",
}

# 로그인한 운영자의 쿠키. Agent OS 대역은 쿠키의 값을 보지 않고 정해진 답을 낸다.
OPERATOR_COOKIE = "__Host-aos_at=ACCESS-1; __Host-aos_rt=REFRESH-1"
OPERATOR_HEADERS = {"Cookie": OPERATOR_COOKIE}


def site_body(**overrides: object) -> dict[str, object]:
    """사이트를 저장하는 요청의 본문. 모든 칸이 있고 값은 가장 작게 유효한 것이다."""
    body: dict[str, object] = {
        "agent": "assistant",
        "heading": None,
        "intro": None,
        "theme": "nokcheong",
        "mode": None,
        "placeholder": None,
        "notice_summary": None,
        "notice_full": None,
        "login_url": None,
        "login_label": None,
        "logout_url": None,
        "logout_method": "background",
        "expiry_notice_style": "card",
        "tab_title": None,
        "contact_url": None,
        "example_questions": [],
        "example_questions_style": "list",
        "hide_mode_switch": False,
        "login_prompt_style": "card",
        "notice_full_style": "inline",
        "portal_enabled": False,
        "issuer": None,
        "assurance": None,
        "login_server": None,
        "report_url": None,
    }
    return {**body, **overrides}


def portal_body(**overrides: object) -> dict[str, object]:
    """위젯 테스트 페이지에 담는 사이트의 본문. 발급자와 신원 확인 방식과 고지 전문이 있다."""
    portal: dict[str, object] = {
        "portal_enabled": True,
        "issuer": "https://issuer.example.test",
        "assurance": "anonymous",
        "notice_full": "이 위젯에서 보낸 질문은 기록됩니다.",
    }
    return site_body(**{**portal, **overrides})


SITES = "/operator/sites"


@asynccontextmanager
async def operator(
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    *,
    portal_url: str | None = None,
    portal_timeout: float = PATIENT_ATTEMPT,
    stderr: io.StringIO | None = None,
) -> AsyncGenerator[AsyncClient]:
    """로그인한 운영자의 쿠키를 싣고 Agent OS 대역을 부르는 클라이언트.

    위젯 테스트 페이지의 서버의 주소를 주면 사이트의 열림을 그 주소에 묻고, 주지 않으면 묻지 않는다.
    앱이 남기는 실패 줄을 보려면 `stderr` 를 준다.
    """
    async with client_for(
        opened,
        stderr,
        agent_os_url=agent_os.url,
        portal_url=portal_url,
        portal_timeout=portal_timeout,
    ) as client:
        client.headers.update(OPERATOR_HEADERS)
        yield client


async def register(client: AsyncClient, name: str, body: Mapping[str, object]) -> Response:
    """사이트 등록을 부른다."""
    return await client.post(SITES, json={"name": name, **body})


async def replace(
    client: AsyncClient, name: str, save_number: str, body: Mapping[str, object]
) -> Response:
    """사이트 고치기를 부른다."""
    return await client.put(f"{SITES}/{name}", json={**body, "save_number": save_number})


LOGIN_SERVERS = "/operator/login-servers"


def login_server_body(**overrides: object) -> dict[str, object]:
    """로그인 서버를 등록하는 요청의 본문. 등록 화면이 채우는 처음 값과 회사에서 받은 값 셋이다."""
    body: dict[str, object] = {
        "name": "corp",
        "method": "oidc",
        "issuer": "https://idp.example.test",
        "client_id": "agent-os-portal",
        "client_secret": "registered-secret",
        "client_auth": "basic",
        "subject_claim": "sub",
        "scopes": ["openid", "profile"],
        "session": "fixed",
        "session_minutes": 480,
        "logout": "local",
    }
    return {**body, **overrides}


async def register_login_server(client: AsyncClient, **overrides: object) -> Response:
    """로그인 서버 등록을 부른다."""
    return await client.post(LOGIN_SERVERS, json=login_server_body(**overrides))


def login_server_update_body(item: Mapping[str, object], **overrides: object) -> dict[str, object]:
    """등록한 값 그대로의 고치기 본문. 비밀 값은 비우고(`null`) `item` 의 저장 번호를 싣는다."""
    return {
        **login_server_body(client_secret=None),
        "save_number": item["save_number"],
        **overrides,
    }


async def update_login_server(
    client: AsyncClient, current: str, item: Mapping[str, object], /, **overrides: object
) -> Response:
    """`current` 이름의 로그인 서버 고치기를 부른다. 덮어쓸 칸의 `name` 은 새 이름이다."""
    body = login_server_update_body(item, **overrides)
    return await client.put(f"{LOGIN_SERVERS}/{current}", json=body)


async def remove_login_server(client: AsyncClient, name: str, save_number: object) -> Response:
    """로그인 서버 지우기를 부른다."""
    return await client.delete(f"{LOGIN_SERVERS}/{name}", params={"save_number": str(save_number)})


async def registered_login_server(client: AsyncClient, **overrides: object) -> Mapping[str, object]:
    """항목을 하나 등록하고 그 답의 `login_server` 를 돌려준다."""
    response = await register_login_server(client, **overrides)
    assert response.status_code == 201
    return response.json()["login_server"]


# 저장해 둔 글과 가를 수 있게 새 비밀 값의 암호화에는 다른 글을 답하게 한다.
SEALED_AGAIN = "v1.sealed-again-by-the-portal-stub"


async def until_asked_for_secret(portal: PortalStub) -> None:
    """대역이 암호화 요청을 받을 때까지 기다린다. 받지 못하면 `GENEROUS` 뒤에 실패한다."""
    async with asyncio.timeout(GENEROUS):
        while not portal.calls_to(LOGIN_SERVER_SECRET_PATH):
            await asyncio.sleep(0.02)


# `login_servers` 에 곧바로 넣는 줄의 값. 시험의 처음 값은 등록 경로로 넣고, 이것은 등록 경로를
# 거칠 수 없는 자리에서만 쓴다(표의 제약, 바꾼 기록이 없는 줄, 암호화를 맡긴 사이에 끼어드는 다른
# 쓰기가 그런 자리다). 저장 번호는 수열이 줄마다 채운다.
LOGIN_SERVER_ROW: Mapping[str, object] = {
    "method": "oidc",
    "issuer": "https://idp.example.test",
    "client_id": "agent-os-portal",
    "client_secret_sealed": "v1.row-inserted-by-a-test",
    "client_auth": "basic",
    "subject_claim": "sub",
    "scopes": ["openid", "profile"],
    "session": "fixed",
    "session_minutes": 480,
    "logout": "local",
}


async def insert_login_server(
    database: ScopedDatabase, name: str, settings: Mapping[str, object] | None = None
) -> None:
    """`login_servers` 에 줄 하나를 넣는다. 주지 않은 칸은 `LOGIN_SERVER_ROW` 의 값이다."""
    values = {"name": name, **LOGIN_SERVER_ROW, **(settings or {})}
    columns = ", ".join(values)
    marks = ", ".join(f":{key}" for key in values)
    async with plain(database) as connection:
        await connection.execute(
            text(f"INSERT INTO login_servers ({columns}) VALUES ({marks})"), values
        )
        await connection.commit()


async def table_count(database: ScopedDatabase, table: str) -> int:
    """표의 줄 수."""
    async with plain(database) as connection:
        result = await connection.execute(text(f"SELECT count(*) FROM {table}"))
        return int(result.scalar_one())


def violation_pairs(response: Response) -> set[tuple[str, str]]:
    """거절 한 줄마다의 (칸, 까닭)."""
    return {(line["field"], line["reason"]) for line in response.json()["violations"]}


async def insert_site(
    database: ScopedDatabase, name: str, settings: Mapping[str, object] | None = None
) -> None:
    """`sites` 에 줄 하나를 넣는다. 넣지 않은 칸은 표의 기본값이다."""
    values = {"name": name, **(settings or {})}
    columns = ", ".join(values)
    marks = ", ".join(f":{key}" for key in values)
    async with plain(database) as connection:
        await connection.execute(text(f"INSERT INTO sites ({columns}) VALUES ({marks})"), values)
        await connection.commit()


# 운영자용 경로를 부르지 않는 시험이 앱을 지을 때 주는 Agent OS 서버의 주소. 닿는 서버가 없고,
# 시험이 그 경로를 부르면 로그인을 확인하지 못했다는 답이 온다.
UNUSED_AGENT_OS = "http://127.0.0.1:1"


@asynccontextmanager
async def client_for(
    database: WidgetAdminDatabase,
    stderr: io.StringIO | None = None,
    *,
    agent_os_url: str = UNUSED_AGENT_OS,
    login_timeout: float = PATIENT_ATTEMPT,
    portal_url: str | None = None,
    portal_timeout: float = PATIENT_ATTEMPT,
) -> AsyncGenerator[AsyncClient]:
    """지은 앱을 `ASGITransport` 로 부르는 클라이언트."""
    app = create_app(
        database=database,
        stderr=stderr or io.StringIO(),
        agent_os_url=agent_os_url,
        login_timeout=login_timeout,
        portal_url=portal_url,
        portal_timeout=portal_timeout,
    )
    async with client_of(app) as client:
        yield client


@asynccontextmanager
async def client_of(app: FastAPI) -> AsyncGenerator[AsyncClient]:
    """앱을 `ASGITransport` 로 부르는 클라이언트.

    `ASGITransport` 는 수명 메시지를 보내지 않는다. 그래서 앱이 열어 둔 Agent OS 클라이언트는 끝날
    때 이 도우미가 직접 닫는다. 앱의 수명을 열지 않는 까닭은 수명을 재는 시험이 `LifespanDriver`
    로만 수명을 보기 때문이다. 두 가지를 섞으면 시작과 닫기가 두 번 센다.
    """
    transport = ASGITransport(app=app)
    login = app.state.operator_login
    assert isinstance(login, AgentOsLogin)
    portal = app.state.portal_check
    assert isinstance(portal, PortalCheck)
    try:
        async with AsyncClient(transport=transport, base_url="http://widget-admin.test") as client:
            yield client
    finally:
        await login.close()
        await portal.close()


def database_url(value: str) -> DatabaseUrl:
    """주소 글을 읽는다. 읽지 못하면 시험이 잘못된 것이다."""
    url = parse_database_url(value)
    if url is None:
        raise AssertionError("위젯 관리 서버가 읽지 못한 주소다")
    return url


class Notices:
    """데이터베이스 객체가 알린 글을 모은다."""

    def __init__(self) -> None:
        self.lines: list[str] = []

    def __call__(self, message: str) -> None:
        self.lines.append(message)


def adapter(
    address: str,
    versions: Path,
    notices: Notices,
    *,
    retry_seconds: float = SHORT_RETRY,
    attempt_seconds: float = SHORT_ATTEMPT,
) -> WidgetAdminDatabase:
    """다시 시도 시간과 시도 하나의 제한 시간을 짧게 준 객체. 마이그레이션 폴더도 시험이 고른다."""
    return WidgetAdminDatabase(
        database_url(address),
        notice=notices,
        versions=versions,
        retry_seconds=retry_seconds,
        retry_interval=SHORT_INTERVAL,
        attempt_seconds=attempt_seconds,
    )


def patient(address: str, versions: Path, notices: Notices) -> WidgetAdminDatabase:
    """닿는 서버를 상대로 시간 제한에 걸리지 않을 넉넉한 값으로 객체를 짓는다."""
    return adapter(
        address,
        versions,
        notices,
        retry_seconds=PATIENT_RETRY,
        attempt_seconds=PATIENT_ATTEMPT,
    )


def address_of(
    database: ScopedDatabase,
    *,
    username: str | None = None,
    password: str | None = None,
    port: int | None = None,
    name: str | None = None,
) -> str:
    """접속 문자열. 계정, 비밀번호, 포트, 데이터베이스 이름 가운데 바꿀 것만 바꾼다."""
    url = database.address.url.set(database=name or database.name)
    if username is not None:
        url = url.set(username=username)
    if password is not None:
        url = url.set(password=password)
    if port is not None:
        url = url.set(port=port)
    return url.render_as_string(hide_password=False)
