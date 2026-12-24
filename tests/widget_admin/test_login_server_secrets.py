"""로그인 서버의 비밀 값이 지나는 길(ADR 0070, 명세 portal-login-admin "비밀 값이 지나는 길"과
Testing Decisions 의 비밀 값 사례).

비밀 값이 남지 않는 것은 남은 글 전체에서 넣은 값을 찾아 본다. 답의 본문과 머리, 두 기록 표, 항목
표의 모든 줄, 앱이 받은 표준 오류와 프로세스의 표준 출력과 표준 오류와 로그 기록이다. 같은 찾기가
값을 정말 찾아내는지도 함께 본다. 위젯 테스트 페이지의 서버는 대역이다.
"""

from __future__ import annotations

import asyncio
import io
import logging
import sys

import pytest
from httpx import AsyncClient, Response
from sqlalchemy import text
from tests.postgres_support import plain
from tests.widget_admin.agent_os_stub import AgentOsStub
from tests.widget_admin.portal_stub import SEALED, PortalStub, Raw
from tests.widget_admin.support import (
    GENEROUS,
    LOGIN_SERVERS,
    OPERATOR_HEADERS,
    client_for,
    insert_login_server,
    login_server_body,
    operator,
    register_login_server,
    table_count,
    violation_pairs,
)
from tools.database_for_tests import ScopedDatabase

from widget_admin.database import WidgetAdminDatabase
from widget_admin.login_server_models import LoginServerCreate
from widget_admin.portal_check import LOGIN_SERVER_SECRET_PATH

# 남은 글에서 찾아낼 수 있게 다른 곳에 없는 값을 쓴다.
SECRET = "leak-probe-client-secret-9f3a"
TABLES = ("login_servers", "login_server_changes", "site_changes", "sites")
SHORT = 0.3


async def stored_text(database: ScopedDatabase) -> str:
    """표마다의 모든 줄을 글로 이은 것."""
    parts: list[str] = []
    async with plain(database) as connection:
        for table in TABLES:
            result = await connection.execute(text(f"SELECT row_to_json(t)::text FROM {table} t"))
            parts.extend(str(value) for value in result.scalars())
    return "\n".join(parts)


def shown(response: Response) -> str:
    """답의 본문과 머리."""
    headers = "\n".join(f"{name}: {value}" for name, value in response.headers.multi_items())
    return f"{headers}\n{response.text}"


class Outputs:
    """앱이 남긴 글을 한데 모은다."""

    def __init__(self, capfd: pytest.CaptureFixture[str], caplog: pytest.LogCaptureFixture) -> None:
        caplog.set_level(logging.DEBUG)
        self.stderr = io.StringIO()
        self._capfd = capfd
        self._caplog = caplog

    def text(self) -> str:
        captured = self._capfd.readouterr()
        records = "\n".join(
            f"{record.getMessage()} {record.args!r} {record.exc_text or ''}"
            for record in self._caplog.records
        )
        return "\n".join((self.stderr.getvalue(), captured.out, captured.err, records))


@pytest.fixture
def outputs(capfd: pytest.CaptureFixture[str], caplog: pytest.LogCaptureFixture) -> Outputs:
    return Outputs(capfd, caplog)


async def post(
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    outputs: Outputs,
    body: dict[str, object],
    *,
    portal_url: str | None,
    portal_timeout: float = GENEROUS,
) -> Response:
    async with client_for(
        opened,
        outputs.stderr,
        agent_os_url=agent_os.url,
        portal_url=portal_url,
        portal_timeout=portal_timeout,
    ) as client:
        return await client.post(LOGIN_SERVERS, json=body, headers=OPERATOR_HEADERS)


# --- 남지 않는다 -------------------------------------------------------------------------------


async def test_등록한_비밀_값은_답과_표와_출력_어디에도_없고_암호화한_글은_항목_표에만_있다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
    outputs: Outputs,
) -> None:
    response = await post(
        opened,
        agent_os,
        outputs,
        login_server_body(client_secret=SECRET),
        portal_url=portal.url,
    )

    assert response.status_code == 201
    stored = await stored_text(database)
    # 잡힌 출력은 읽으면 비므로 한 번만 읽어 둔 글을 쓴다.
    printed = outputs.text()
    assert SECRET not in "\n".join((shown(response), stored, printed))
    # 대역은 원래 값을 받았고, 표에는 대역이 준 글이 있다.
    [call] = portal.calls_to(LOGIN_SERVER_SECRET_PATH)
    assert SECRET in call.body.decode()
    assert SEALED in stored
    assert SEALED not in shown(response) + printed
    async with plain(database) as connection:
        changes = await connection.execute(text("SELECT changes::text FROM login_server_changes"))
        assert SEALED not in str(changes.scalar_one())


async def test_같은_찾기가_일부러_남긴_값을_찾아낸다(
    database: ScopedDatabase, outputs: Outputs
) -> None:
    """위의 시험들이 "없다"를 보는 자리마다 값을 일부러 남겨 찾아지는지 본다."""
    outputs.stderr.write(f"app {SECRET}\n")
    print(f"stdout {SECRET}")
    print(f"stderr {SECRET}", file=sys.stderr)
    logging.getLogger("leak-probe").warning("log %s", SECRET)
    await insert_login_server(database, "corp", {"client_secret_sealed": f"row {SECRET}"})

    printed = outputs.text()
    for mark in ("app", "stdout", "stderr", "log"):
        assert f"{mark} {SECRET}" in printed
    assert f"row {SECRET}" in await stored_text(database)
    answer = Response(200, headers={"x-echo": f"head {SECRET}"}, text=f"body {SECRET}")
    assert f"head {SECRET}" in shown(answer)
    assert f"body {SECRET}" in shown(answer)


@pytest.mark.parametrize(
    ("overrides", "expected"),
    [
        ({"name": "Corp"}, ("body.name", "bad_format")),
        ({"client_secret": f"{SECRET}\t{SECRET}"}, ("body.client_secret", "bad_format")),
        ({"client_secret": [SECRET]}, ("body.client_secret", "malformed")),
        ({"client_secret": {"value": SECRET}}, ("body.client_secret", "malformed")),
        ({"client_secrett": SECRET}, ("body.client_secrett", "malformed")),
    ],
    ids=["다른 칸 거절", "비밀 값 거절", "글의 목록", "객체", "모르는 칸"],
)
async def test_거절한_등록의_답과_출력에_비밀_값이_없다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
    outputs: Outputs,
    overrides: dict[str, object],
    expected: tuple[str, str],
) -> None:
    body = login_server_body(**{"client_secret": SECRET, **overrides})
    response = await post(opened, agent_os, outputs, body, portal_url=portal.url)

    assert response.status_code == 422
    assert violation_pairs(response) == {expected}
    assert SECRET not in "\n".join((shown(response), await stored_text(database), outputs.text()))
    assert portal.calls == []


async def test_JSON이_아닌_본문의_답과_출력에_비밀_값이_없다(
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
    outputs: Outputs,
) -> None:
    async with client_for(
        opened, outputs.stderr, agent_os_url=agent_os.url, portal_url=portal.url
    ) as client:
        response = await client.post(
            LOGIN_SERVERS,
            content=f'{{"client_secret": "{SECRET}", '.encode(),
            headers={**OPERATOR_HEADERS, "Content-Type": "application/json"},
        )

    assert response.status_code == 422
    assert {reason for _, reason in violation_pairs(response)} == {"malformed"}
    assert SECRET not in shown(response) + outputs.text()


# --- 위젯 테스트 페이지의 서버가 답하지 않을 때 ------------------------------------------------


@pytest.mark.parametrize(
    ("raw", "kind"),
    [
        (None, "no_address"),
        (Raw(500, SECRET), "bad_status"),
        (Raw(403, "{}"), "bad_status"),
        (Raw(200, "not json"), "bad_answer"),
        (Raw(200, "{}"), "bad_answer"),
        (Raw(200, '{"client_secret_sealed": ""}'), "bad_answer"),
        (Raw(200, f'{{"client_secret_sealed": 1, "echo": "{SECRET}"}}'), "bad_answer"),
        (Raw(200, '{"client_secret_sealed": "v1.late"}', delay=1.0), "timeout"),
    ],
    ids=[
        "주소가 없다",
        "500",
        "403",
        "JSON이 아니다",
        "칸이 빠졌다",
        "빈 글",
        "형이 다르다",
        "늦다",
    ],
)
async def test_암호화를_맡기지_못하면_502이고_아무것도_남기지_않고_종류만_한_줄_남긴다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
    outputs: Outputs,
    raw: Raw | None,
    kind: str,
) -> None:
    url = None
    if raw is not None:
        portal.secret_raw, url = raw, portal.url
    response = await post(
        opened,
        agent_os,
        outputs,
        login_server_body(client_secret=SECRET),
        portal_url=url,
        portal_timeout=SHORT if kind == "timeout" else GENEROUS,
    )

    assert response.status_code == 502
    assert response.json()["code"] == "portal_unavailable"
    assert response.json()["violations"] == []
    assert await table_count(database, "login_servers") == 0
    assert await table_count(database, "login_server_changes") == 0
    [line] = outputs.stderr.getvalue().splitlines()
    assert f"PortalUnavailable: {kind}" in line
    assert SECRET not in "\n".join((shown(response), outputs.text()))


async def test_닿지_않는_주소로는_502다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    outputs: Outputs,
) -> None:
    response = await post(
        opened,
        agent_os,
        outputs,
        login_server_body(client_secret=SECRET),
        portal_url="http://127.0.0.1:1",
    )

    assert response.status_code == 502
    assert await table_count(database, "login_servers") == 0
    assert "PortalUnavailable: unreachable" in outputs.stderr.getvalue()
    assert SECRET not in "\n".join((shown(response), outputs.text()))


# --- 맡기는 동안 -------------------------------------------------------------------------------


async def until_asked(portal: PortalStub) -> None:
    async with asyncio.timeout(GENEROUS):
        while not portal.calls_to(LOGIN_SERVER_SECRET_PATH):
            await asyncio.sleep(0.02)


async def held_registration(client: AsyncClient, portal: PortalStub) -> asyncio.Task[Response]:
    """대역이 암호화의 답을 붙든 채 요청을 받은 등록."""
    portal.hold(LOGIN_SERVER_SECRET_PATH)
    task = asyncio.create_task(register_login_server(client))
    await until_asked(portal)
    return task


async def test_암호화를_맡기는_동안_데이터베이스의_줄을_잠그지_않는다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        assert (await register_login_server(client, name="other")).status_code == 201
        portal.calls.clear()
        task = await held_registration(client, portal)
        try:
            async with plain(database) as connection:
                await connection.execute(
                    text("LOCK TABLE login_servers IN ACCESS EXCLUSIVE MODE NOWAIT")
                )
                await connection.rollback()
        finally:
            portal.release(LOGIN_SERVER_SECRET_PATH)
        response = await task

    assert response.status_code == 201


async def test_암호화를_맡긴_사이에_같은_이름이_등록되면_name_taken이다(
    database: ScopedDatabase,
    opened: WidgetAdminDatabase,
    agent_os: AgentOsStub,
    portal: PortalStub,
) -> None:
    async with operator(opened, agent_os, portal_url=portal.url) as client:
        task = await held_registration(client, portal)
        try:
            await insert_login_server(database, "corp")
        finally:
            portal.release(LOGIN_SERVER_SECRET_PATH)
        response = await task

    assert response.status_code == 422, f"답 {response.status_code}"
    assert violation_pairs(response) == {("body.name", "name_taken")}
    assert await table_count(database, "login_servers") == 1
    assert await table_count(database, "login_server_changes") == 0


# --- 모델 --------------------------------------------------------------------------------------


def test_등록_요청_모델을_글로_찍어도_비밀_값이_보이지_않는다() -> None:
    request = LoginServerCreate.model_validate(login_server_body(client_secret=SECRET))

    assert request.client_secret == SECRET
    assert SECRET not in f"{request!r} {request}"
