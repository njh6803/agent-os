"""오류 코드 어휘 여덟과 거절 한 줄의 모양(명세 portal-admin "저장 경로"의 거절의 꼴과 답의 갈래).

같은 상태 코드에는 Agent OS 와 같은 글자를 쓰고, Agent OS 에 없는 502 와 503 만 새 글자다. 표 밖의
상태 코드는 계열로 접는다. 거절 한 줄은 Agent OS 의 사본에 `reason` 과 `site` 가 더해진 모양이고,
프레임워크가 요청의 형을 보다 낸 어긋남은 형의 어긋남만 모아 `malformed` 로 낸다.
"""

from __future__ import annotations

import io

import pytest
from fastapi import APIRouter, FastAPI, HTTPException
from pydantic import BaseModel
from tests.widget_admin.support import UNUSED_AGENT_OS, client_of

from widget_admin.database import WidgetAdminDatabase
from widget_admin.errors import ErrorCode, Reason
from widget_admin.server import create_app

# 같은 상태 코드에 Agent OS 와 같은 글자다. Agent OS 쪽 어휘는 `src/agent_os/http/errors.py` 의
# `ErrorCode` 이고 두 묶음이 서로를 import 하지 못해 글자를 여기 적는다.
CODES_BY_STATUS = {
    401: "unauthorized",
    403: "forbidden",
    404: "not_found",
    409: "conflict",
    422: "invalid_request",
    500: "internal_error",
    502: "portal_unavailable",
    503: "service_unavailable",
}
# 표 밖의 상태 코드는 계열로 접힌다. 5xx 는 `internal_error`, 그 밖의 4xx 는 `invalid_request` 다.
FOLDED = {400: "invalid_request", 405: "invalid_request", 418: "invalid_request"}
FOLDED_5XX = {501: "internal_error", 504: "internal_error"}


class _Body(BaseModel):
    login_url: str
    example_questions: list[str]


def _app(database: WidgetAdminDatabase) -> FastAPI:
    app = create_app(database=database, stderr=io.StringIO(), agent_os_url=UNUSED_AGENT_OS)
    router = APIRouter()

    @router.get("/_status/{status}")
    async def status(status: int) -> None:
        raise HTTPException(status_code=status, detail="x")

    @router.post("/_body")
    async def body(payload: _Body) -> None:
        del payload

    app.include_router(router)
    return app


def test_오류_코드의_어휘는_여덟이고_글자가_정해져_있다() -> None:
    assert {code.value for code in ErrorCode} == set(CODES_BY_STATUS.values())
    assert len(ErrorCode) == 8


def test_까닭의_이름은_열하나이고_글자가_정해져_있다() -> None:
    assert [reason.value for reason in Reason] == [
        "required",
        "bad_format",
        "too_long",
        "malformed",
        "not_url",
        "url_userinfo",
        "name_taken",
        "issuer_taken",
        "out_of_range",
        "unknown_login_server",
        "in_use",
    ]


@pytest.mark.parametrize(("status", "code"), [*CODES_BY_STATUS.items()])
async def test_상태_코드마다_정해진_코드를_봉투에_싣는다(
    opened: WidgetAdminDatabase, status: int, code: str
) -> None:
    async with client_of(_app(opened)) as client:
        response = await client.get(f"/_status/{status}")

    assert response.status_code == status
    assert response.json()["code"] == code


@pytest.mark.parametrize(("status", "code"), [*FOLDED.items(), *FOLDED_5XX.items()])
async def test_표_밖의_상태_코드는_계열로_접는다(
    opened: WidgetAdminDatabase, status: int, code: str
) -> None:
    async with client_of(_app(opened)) as client:
        response = await client.get(f"/_status/{status}")

    assert response.status_code == status
    assert response.json()["code"] == code


async def test_요청의_형이_어긋나면_형의_어긋남만_모아_malformed_로_낸다(
    opened: WidgetAdminDatabase,
) -> None:
    async with client_of(_app(opened)) as client:
        response = await client.post("/_body", json={"login_url": 3, "example_questions": "x"})

    body = response.json()
    assert response.status_code == 422
    assert body["code"] == "invalid_request"
    fields = [line["field"] for line in body["violations"]]
    assert fields == ["body.login_url", "body.example_questions"]
    for line in body["violations"]:
        assert set(line) == {"field", "message", "reason", "site"}
        assert line["reason"] == "malformed"
        assert line["site"] is None
        # 화면은 읽지 않는 사람이 읽는 영어 한 줄이다.
        assert line["message"].isascii()
        assert "\n" not in line["message"]


async def test_형이_어긋난_값은_거절_한_줄과_로그에_실리지_않는다(
    opened: WidgetAdminDatabase,
) -> None:
    stderr = io.StringIO()
    app = create_app(database=opened, stderr=stderr, agent_os_url=UNUSED_AGENT_OS)
    router = APIRouter()

    @router.post("/_body")
    async def body(payload: _Body) -> None:
        del payload

    app.include_router(router)
    secret = "https://user:secret-pw-91@example.test/"

    async with client_of(app) as client:
        response = await client.post(
            "/_body", json={"login_url": [secret], "example_questions": []}
        )

    assert response.status_code == 422
    assert "secret-pw-91" not in response.text
    assert "secret-pw-91" not in stderr.getvalue()
