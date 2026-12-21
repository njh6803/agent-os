"""`widget-admin serve` 가 읽는 위젯 테스트 페이지 서버의 주소(`WIDGET_ADMIN_PORTAL_URL`).

사이트가 위젯 테스트 페이지에서 열리는지 묻는 주소다. 없어도 뜬다(없으면 열림을 "확인하지 못했다"로
답한다). 적었는데 읽지 못한 값은 운영자가 잘못 적은 것이라 뜨지 않고, 값은 글에 싣지 않는다.
"""

from __future__ import annotations

from typing import TextIO

import pytest
from fastapi import FastAPI
from tests.widget_admin.support import SECRET
from tests.widget_admin.support import main_with_backups as main

from widget_admin import main as main_module
from widget_admin.database import WidgetAdminDatabase
from widget_admin.main import DATABASE_URL_ENV
from widget_admin.operator_login import AGENT_OS_URL_ENV
from widget_admin.portal_check import PORTAL_URL_ENV, parse_portal_url

DATABASE = f"postgresql://widget_admin:{SECRET}@127.0.0.1:1/probe"
EXPECTED_TEXT = (
    "WIDGET_ADMIN_PORTAL_URL 을 읽지 못했습니다. 위젯 테스트 페이지의 서버의 주소는 선택 값이지만"
    " 적었으면 읽을 수 있어야 뜹니다.\n"
    "  http:// 나 https:// 로 시작하는 서버의 주소 하나여야 하고,"
    " 경로, 사용자 정보, 쿼리, 조각은 들 수 없습니다. 값은 여기 찍지 않습니다.\n"
    "  단독 배포에서는 compose 가 이 값을 줍니다.\n"
)
UNREADABLE = [
    "ftp://portal:3000",
    "portal:3000",
    "http://",
    "http://portal:3000/portal",
    "http://portal:3000/?next=1",
    f"http://operator:{SECRET}@portal:3000",
    "http://portal:99999",
]


class Recorder:
    """`create_app` 에 넘어간 위젯 테스트 페이지 서버의 주소와 uvicorn 을 부른 횟수."""

    def __init__(self) -> None:
        self.addresses: list[str | None] = []
        self.runs = 0


@pytest.fixture
def served(monkeypatch: pytest.MonkeyPatch) -> Recorder:
    """uvicorn 을 바꿔 끼워 서버를 띄우지 않고, 앱을 지을 때 받은 주소를 모은다."""
    recorder = Recorder()
    real = main_module.create_app

    def create_app(
        *,
        database: WidgetAdminDatabase,
        stderr: TextIO,
        agent_os_url: str,
        portal_url: str | None = None,
    ) -> FastAPI:
        recorder.addresses.append(portal_url)
        return real(
            database=database, stderr=stderr, agent_os_url=agent_os_url, portal_url=portal_url
        )

    def run(app: object, **kwargs: object) -> None:
        del app, kwargs
        recorder.runs += 1

    monkeypatch.setattr(main_module.uvicorn, "run", run)
    monkeypatch.setattr(main_module, "create_app", create_app)
    monkeypatch.setenv(DATABASE_URL_ENV, DATABASE)
    monkeypatch.setenv(AGENT_OS_URL_ENV, "http://agent-os:8000")
    return recorder


@pytest.mark.parametrize("value", [None, "", "   "])
def test_주소가_없어도_뜨고_앱에는_주소_없음이_넘어간다(
    value: str | None, monkeypatch: pytest.MonkeyPatch, served: Recorder
) -> None:
    if value is None:
        monkeypatch.delenv(PORTAL_URL_ENV, raising=False)
    else:
        monkeypatch.setenv(PORTAL_URL_ENV, value)

    assert main(["serve"]) == 0

    assert served.addresses == [None]
    assert served.runs == 1


def test_읽은_주소는_앱을_지을_때_그대로_넘어가고_끝의_슬래시만_뗀다(
    monkeypatch: pytest.MonkeyPatch, served: Recorder
) -> None:
    monkeypatch.setenv(PORTAL_URL_ENV, "  http://portal:3000/ \n")

    assert main(["serve"]) == 0

    assert served.addresses == ["http://portal:3000"]


@pytest.mark.parametrize("value", UNREADABLE)
def test_적었는데_읽지_못하면_값을_싣지_않고_1로_끝난다(
    value: str,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    served: Recorder,
) -> None:
    monkeypatch.setenv(PORTAL_URL_ENV, value)

    assert main(["serve"]) == 1

    captured = capsys.readouterr()
    assert (captured.out, captured.err) == ("", EXPECTED_TEXT)
    assert SECRET not in captured.out + captured.err
    assert served.addresses == []
    assert served.runs == 0


def test_주소를_읽는_규칙은_Agent_OS_주소와_같다() -> None:
    assert parse_portal_url("http://portal:3000/") == "http://portal:3000"
    assert parse_portal_url("portal:3000") is None
