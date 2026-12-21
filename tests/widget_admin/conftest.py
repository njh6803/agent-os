"""위젯 관리 서버의 시험 픽스처.

`tests/database.py` 의 픽스처 함수에 자기 마이그레이션을 올리는 함수와 접두 `widget_admin` 을 넘겨,
이 폴더의 시험이 `widget_admin_test_…` 데이터베이스를 받게 한다. 뿌리의 시험은 지금처럼
`agent_os_test_…` 를 받는다(명세 widget-admin-server "시험 폴더와 도우미").

`database_address`(서버 주소) 는 뿌리 `conftest.py` 의 것을 그대로 쓴다. 두 묶음의 시험이 같은
테스트 컨테이너의 서버를 쓰고, 이름의 접두만 다르다.

시험이 연 `WidgetAdminDatabase` 는 픽스처가 닫는다. 닫지 않은 엔진은 연결이 남아 데이터베이스를
지울 때 걸리거나 경고를 낸다.
"""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator, Iterator
from pathlib import Path

import pytest
import pytest_asyncio
from tests.database import (
    database_fixture,
    database_template_fixture,
    empty_database_fixture,
)
from tests.widget_admin.agent_os_stub import AgentOsStub, serving
from tests.widget_admin.portal_stub import PortalStub
from tests.widget_admin.portal_stub import serving as portal_serving
from tests.widget_admin.support import SERVE_BACKUPS, UNUSED_AGENT_OS, database_url
from tools.database_for_tests import ScopedDatabase

from widget_admin.database import WidgetAdminDatabase
from widget_admin.operator_login import AGENT_OS_URL_ENV

DATABASE_PREFIX = "widget_admin"


@pytest.fixture(autouse=True)
def serve_backups_folder(tmp_path: Path) -> Iterator[Path]:
    """`serve` 시험이 쥘 백업 폴더. 시험마다 따로라서 나란히 도는 세션의 서버와 다투지 않는다."""
    folder = tmp_path / "serve-backups"
    SERVE_BACKUPS.append(folder)
    yield folder
    SERVE_BACKUPS.remove(folder)


@pytest.fixture(autouse=True)
def agent_os_address(monkeypatch: pytest.MonkeyPatch) -> None:
    """`serve` 가 뜨려면 Agent OS 서버의 주소가 있어야 한다. 값이 없는 갈래를 보는 시험만 지운다."""
    monkeypatch.setenv(AGENT_OS_URL_ENV, UNUSED_AGENT_OS)


def _ignore(_message: str) -> None:
    """다시 시도한다는 알림을 버린다. 이 폴더의 대부분의 시험은 닿는 서버를 상대로 한다."""


def _open(url_text: str) -> WidgetAdminDatabase:
    return WidgetAdminDatabase(database_url(url_text), notice=_ignore)


async def _migrate_product(url_text: str) -> None:
    """위젯 쪽 제품 마이그레이션 폴더를 템플릿 데이터베이스에 올린다. 멈추면 예외를 던진다."""
    database = _open(url_text)
    try:
        result = await database.migrate()
    finally:
        await database.close()
    if not result.ok:
        raise RuntimeError(result.message)


database_template = database_template_fixture(DATABASE_PREFIX, _migrate_product)
database = database_fixture(DATABASE_PREFIX)
empty_database = empty_database_fixture(DATABASE_PREFIX)


@pytest_asyncio.fixture
async def opened(database: ScopedDatabase) -> AsyncIterator[WidgetAdminDatabase]:
    """표가 마지막 판까지 올라간 데이터베이스에 연 객체. 시험이 끝나면 닫는다."""
    opened_database = _open(database.text())
    try:
        yield opened_database
    finally:
        await opened_database.close()


@pytest_asyncio.fixture
async def agent_os() -> AsyncIterator[AgentOsStub]:
    """루프백에 선 Agent OS 서버의 대역. 시험이 답을 바꾸고 받은 요청을 읽는다."""
    async with serving(AgentOsStub()) as stub:
        yield stub


@pytest_asyncio.fixture
async def portal() -> AsyncIterator[PortalStub]:
    """루프백에 선 위젯 테스트 페이지 서버의 대역. 시험이 열림을 정하고 받은 요청을 읽는다."""
    async with portal_serving(PortalStub()) as stub:
        yield stub


@pytest_asyncio.fixture
async def silent_port() -> AsyncIterator[int]:
    """접속은 받되 아무 말도 하지 않는 빈 TCP 서버의 포트."""
    writers: list[asyncio.StreamWriter] = []

    async def hold(reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        writers.append(writer)
        await reader.read()

    server = await asyncio.start_server(hold, "127.0.0.1", 0)
    port = int(server.sockets[0].getsockname()[1])
    try:
        yield port
    finally:
        server.close()
        for writer in writers:
            writer.close()
        await server.wait_closed()


@pytest_asyncio.fixture
async def opened_on_empty(empty_database: ScopedDatabase) -> AsyncIterator[WidgetAdminDatabase]:
    """표가 하나도 없는 빈 데이터베이스에 연 객체. 질의는 모두 실패한다."""
    opened_database = _open(empty_database.text())
    try:
        yield opened_database
    finally:
        await opened_database.close()
