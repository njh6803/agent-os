"""위젯 테스트 페이지 서버의 대역. 위젯 관리 서버가 부르는 안쪽 길 셋(사이트의 열림, 비밀 값의
암호화, 로그인 서버의 상태)을 흉내 내고 받은 요청을 모두 적어 둔다.

진짜 소켓으로 선다. 위젯 관리 서버의 클라이언트가 어떤 머리를 싣는지는 진짜 `http` 연결에서만
드러난다. 답의 모양은 계약 파일의 컴포넌트로 짓는다. 그래서 계약이 바뀌면 시험이 따라 바뀐다. 계약에
없는 모양의 답은 길마다의 `raw` 로 직접 준다(명세 portal-admin Testing Decisions).

길마다 답을 붙들어 두었다가 놓을 수 있다(`hold`, `release`). 시험이 위젯 관리 서버가 답을 기다리는
사이에 다른 일을 끼워 넣는 데 쓴다.
"""

from __future__ import annotations

import asyncio
import json
from collections.abc import AsyncGenerator, Callable
from contextlib import asynccontextmanager
from dataclasses import dataclass

import uvicorn
from fastapi import FastAPI, Request, Response
from starlette.middleware.base import RequestResponseEndpoint

from widget_admin.portal_check import (
    LOGIN_SERVER_SECRET_PATH,
    LOGIN_SERVER_STATES_PATH,
    SITE_OPENNESS_PATH,
    AddressTemplates,
    ClosedReason,
    LoginServerSecretAnswer,
    LoginServerStatesAnswer,
    LoginServerStatesRequest,
    PortalClosed,
    PortalOpen,
    SiteOpenness,
    SiteOpennessAnswer,
    SiteOpennessRequest,
)

# 대역이 암호화했다고 답하는 글. 원래 값과 겹치지 않는 글자라 어디에 남았는지 가릴 수 있다.
SEALED = "v1.sealed-by-the-portal-stub"


def address_templates(origin: str = "https://portal.example.test") -> AddressTemplates:
    """공개 주소 `origin` 으로 지은 주소 넷의 틀. 위젯 테스트 페이지의 서버가 답하는 경로와 같다."""
    return AddressTemplates(
        login=f"{origin}/portal/login/{{name}}",
        logout=f"{origin}/portal/logout/{{name}}",
        login_callback=f"{origin}/portal/login/{{name}}/callback",
        logout_done=f"{origin}/portal/logout/{{name}}/done",
    )


@dataclass(frozen=True)
class Call:
    """대역이 받은 요청 하나. 머리의 이름은 소문자다."""

    method: str
    path: str
    headers: tuple[tuple[str, str], ...]
    body: bytes

    def header_names(self) -> set[str]:
        return {name for name, _ in self.headers}

    def asked_names(self) -> list[str]:
        """요청이 물은 사이트의 이름들."""
        return [site.name for site in SiteOpennessRequest.model_validate_json(self.body).sites]


@dataclass
class Raw:
    """계약의 모양을 따르지 않고 그대로 내는 답. `delay` 초 뒤에 답한다."""

    status: int
    text: str = ""
    delay: float = 0.0


class PortalStub:
    """대역의 상태. 시험이 길마다의 답을 정하고 받은 요청을 읽는다."""

    def __init__(self) -> None:
        self.calls: list[Call] = []
        # 사이트 이름마다 닫힌 까닭들. 여기 없는 이름은 열린다.
        self.closed: dict[str, list[ClosedReason]] = {}
        # 이름이 들어 있으면 그 사이트는 답에서 뺀다.
        self.omitted: set[str] = set()
        # 주면 열림을 묻는 길이 계약의 모양이 아니라 이 답을 그대로 낸다.
        self.raw: Raw | None = None
        # 암호화의 길이 답하는 글.
        self.sealed = SEALED
        # 상태의 길이 풀리지 않는다고 답하는 항목의 이름들과 주소의 틀.
        self.unreadable: set[str] = set()
        self.addresses = address_templates()
        # 주면 그 길이 계약의 모양이 아니라 이 답을 그대로 낸다.
        self.secret_raw: Raw | None = None
        self.states_raw: Raw | None = None
        self._gates: dict[str, asyncio.Event] = {}
        self.url = ""

    def calls_to(self, path: str) -> list[Call]:
        """그 경로로 받은 요청들."""
        return [call for call in self.calls if call.path == path]

    def hold(self, path: str) -> None:
        """그 경로의 답을 `release` 를 부를 때까지 붙든다. 요청은 받는 대로 적는다."""
        self._gates[path] = asyncio.Event()

    def release(self, path: str) -> None:
        """붙든 답을 놓는다. 그 뒤의 요청은 붙들지 않는다."""
        self._gates.pop(path).set()

    async def wait_released(self, path: str) -> None:
        gate = self._gates.get(path)
        if gate is not None:
            await gate.wait()

    def openness_answer(self, body: bytes) -> str:
        """받은 사이트마다 정해 둔 열림으로 계약의 답을 짓는다."""
        items: list[SiteOpenness] = []
        for name in [site["name"] for site in json.loads(body)["sites"]]:
            if name in self.omitted:
                continue
            reasons = self.closed.get(name)
            openness = (
                PortalOpen(state="open")
                if reasons is None
                else PortalClosed(state="closed", reasons=reasons)
            )
            items.append(SiteOpenness(name=name, openness=openness))
        return SiteOpennessAnswer(sites=items).model_dump_json()

    def secret_answer(self, body: bytes) -> str:
        del body
        return LoginServerSecretAnswer(client_secret_sealed=self.sealed).model_dump_json()

    def states_answer(self, body: bytes) -> str:
        asked = LoginServerStatesRequest.model_validate_json(body).login_servers
        return LoginServerStatesAnswer(
            unreadable=[item.name for item in asked if item.name in self.unreadable],
            addresses=self.addresses,
        ).model_dump_json()


def _app(stub: PortalStub) -> FastAPI:
    app = FastAPI()

    @app.middleware("http")
    async def record(request: Request, call_next: RequestResponseEndpoint) -> Response:
        body = await request.body()
        stub.calls.append(
            Call(request.method, request.url.path, tuple(request.headers.items()), body)
        )
        return await call_next(request)

    async def answered(
        request: Request, path: str, raw: Raw | None, build: Callable[[bytes], str]
    ) -> Response:
        body = await request.body()
        await stub.wait_released(path)
        if raw is not None:
            if raw.delay:
                await asyncio.sleep(raw.delay)
            return Response(raw.text, status_code=raw.status, media_type="application/json")
        return Response(build(body), status_code=200, media_type="application/json")

    @app.post(SITE_OPENNESS_PATH)
    async def openness(request: Request) -> Response:
        return await answered(request, SITE_OPENNESS_PATH, stub.raw, stub.openness_answer)

    @app.post(LOGIN_SERVER_SECRET_PATH)
    async def secret(request: Request) -> Response:
        return await answered(
            request, LOGIN_SERVER_SECRET_PATH, stub.secret_raw, stub.secret_answer
        )

    @app.post(LOGIN_SERVER_STATES_PATH)
    async def states(request: Request) -> Response:
        return await answered(
            request, LOGIN_SERVER_STATES_PATH, stub.states_raw, stub.states_answer
        )

    return app


@asynccontextmanager
async def serving(stub: PortalStub) -> AsyncGenerator[PortalStub]:
    """대역을 루프백의 빈 포트에 세우고 `stub.url` 을 채운다. 끝나면 내린다."""
    config = uvicorn.Config(
        _app(stub), host="127.0.0.1", port=0, log_level="warning", lifespan="off"
    )
    config.timeout_graceful_shutdown = 1
    server = uvicorn.Server(config)
    task = asyncio.create_task(server.serve())
    try:
        while not server.started:
            if task.done():
                raise RuntimeError("위젯 테스트 페이지 대역이 서지 않았다")
            await asyncio.sleep(0.01)
        port = int(server.servers[0].sockets[0].getsockname()[1])
        stub.url = f"http://127.0.0.1:{port}"
        yield stub
    finally:
        server.should_exit = True
        await task
