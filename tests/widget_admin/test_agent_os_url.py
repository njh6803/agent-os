"""`widget-admin serve` 가 읽는 Agent OS 서버의 주소(`WIDGET_ADMIN_AGENT_OS_URL`).

로그인 확인이 이 주소로 가므로 `serve` 는 주소가 없으면 뜨지 않는다. 값이 없는 것과 읽지 못한 것은
같은 글로 멈추고 값은 글에 싣지 않는다. 데이터베이스만 쓰는 명령은 이 주소를 읽지 않는다.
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
from widget_admin.operator_login import AGENT_OS_URL_ENV, parse_agent_os_url

DATABASE = f"postgresql://widget_admin:{SECRET}@127.0.0.1:1/probe"
EXPECTED_TEXT = (
    "WIDGET_ADMIN_AGENT_OS_URL 이 비어 있거나 읽지 못했습니다."
    " widget-admin 의 serve 는 로그인을 확인할 Agent OS 서버의 주소가 있어야 뜹니다.\n"
    "  http:// 나 https:// 로 시작하는 서버의 주소 하나여야 하고,"
    " 경로, 사용자 정보, 쿼리, 조각은 들 수 없습니다. 값은 여기 찍지 않습니다.\n"
    "  단독 배포에서는 compose 가 이 값을 줍니다.\n"
)
UNREADABLE = [
    "ftp://agent-os:8000",
    "agent-os:8000",
    "http://",
    "http://agent-os:8000/auth",
    "http://agent-os:8000/?next=1",
    "http://agent-os:8000/#top",
    f"http://operator:{SECRET}@agent-os:8000",
    "http://agent-os:99999",
    "http://agent-os:port",
    "http://agent-os:8000?",
    "http://agent-os:8000#",
    "http://agent-os:",
    "http://agent os:8000",
    "http://agent\x1bos:8000",
]


class Recorder:
    """`create_app` 에 넘어간 Agent OS 주소와 uvicorn 을 부른 횟수."""

    def __init__(self) -> None:
        self.addresses: list[str] = []
        self.runs = 0


@pytest.fixture
def served(monkeypatch: pytest.MonkeyPatch) -> Recorder:
    """uvicorn 을 바꿔 끼워 서버를 띄우지 않고, 앱을 지을 때 받은 Agent OS 주소를 모은다."""
    recorder = Recorder()
    real = main_module.create_app

    def create_app(
        *,
        database: WidgetAdminDatabase,
        stderr: TextIO,
        agent_os_url: str,
        portal_url: str | None = None,
    ) -> FastAPI:
        recorder.addresses.append(agent_os_url)
        return real(
            database=database, stderr=stderr, agent_os_url=agent_os_url, portal_url=portal_url
        )

    def run(app: object, **kwargs: object) -> None:
        del app, kwargs
        recorder.runs += 1

    monkeypatch.setattr(main_module.uvicorn, "run", run)
    monkeypatch.setattr(main_module, "create_app", create_app)
    monkeypatch.setenv(DATABASE_URL_ENV, DATABASE)
    return recorder


@pytest.mark.parametrize("value", [None, "", "   "])
def test_주소가_비어_있으면_이유를_알리고_1로_끝난다(
    value: str | None,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    served: Recorder,
) -> None:
    if value is None:
        monkeypatch.delenv(AGENT_OS_URL_ENV)
    else:
        monkeypatch.setenv(AGENT_OS_URL_ENV, value)

    assert main(["serve"]) == 1

    captured = capsys.readouterr()
    assert (captured.out, captured.err) == ("", EXPECTED_TEXT)
    assert served.addresses == []
    assert served.runs == 0


@pytest.mark.parametrize("value", UNREADABLE)
def test_주소를_읽지_못하면_값을_싣지_않고_같은_글로_1로_끝난다(
    value: str,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    served: Recorder,
) -> None:
    monkeypatch.setenv(AGENT_OS_URL_ENV, value)

    assert main(["serve"]) == 1

    captured = capsys.readouterr()
    assert (captured.out, captured.err) == ("", EXPECTED_TEXT)
    assert SECRET not in captured.out + captured.err
    assert served.addresses == []


def test_읽은_주소는_앱을_지을_때_그대로_넘어가고_끝의_슬래시만_뗀다(
    monkeypatch: pytest.MonkeyPatch, served: Recorder
) -> None:
    monkeypatch.setenv(AGENT_OS_URL_ENV, "  http://agent-os:8000/ \n")

    assert main(["serve"]) == 0

    assert served.addresses == ["http://agent-os:8000"]
    assert served.runs == 1


def test_주소와_데이터베이스가_둘_다_틀리면_둘의_글을_모두_찍는다(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str], served: Recorder
) -> None:
    monkeypatch.setenv(DATABASE_URL_ENV, "mysql://x")
    monkeypatch.delenv(AGENT_OS_URL_ENV)

    assert main(["serve"]) == 1

    err = capsys.readouterr().err
    assert "WIDGET_ADMIN_DATABASE_URL 을 읽지 못했습니다." in err
    assert EXPECTED_TEXT in err
    assert served.runs == 0


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("http://agent-os:8000", "http://agent-os:8000"),
        ("https://aos.example.test", "https://aos.example.test"),
        ("http://127.0.0.1:8000/", "http://127.0.0.1:8000"),
        ("http://[::1]:8000", "http://[::1]:8000"),
        ("  http://agent-os:8000  ", "http://agent-os:8000"),
        *[(value, None) for value in UNREADABLE],
        ("", None),
    ],
)
def test_주소의_읽는_규칙(text: str, expected: str | None) -> None:
    assert parse_agent_os_url(text) == expected
