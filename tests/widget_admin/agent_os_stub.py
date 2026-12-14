"""Agent OS 서버의 대역. 위젯 관리 서버가 부르는 두 경로만 흉내 내고 받은 요청을 모두 적어 둔다.

진짜 소켓으로 선다. 위젯 관리 서버의 클라이언트가 쿠키를 기억하는지와 어떤 머리를 싣는지는 진짜
`http` 연결에서만 드러난다. 대역은 `http` 주소로 서므로 `Secure` 쿠키는 쿠키 통이 싣지 않는다.
그래서 기억하는 클라이언트를 잡으려는 시험은 `Secure` 가 없는 표식 쿠키를 갱신의 답에 더 싣는다(명세
portal-admin Testing Decisions).
"""

from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from dataclasses import dataclass, field

import uvicorn
from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import RequestResponseEndpoint


@dataclass
class Answer:
    """대역이 한 경로에 답하는 것. `delay` 초 뒤에 답한다."""

    status: int
    body: dict[str, object] | None = None
    set_cookies: list[str] = field(default_factory=list[str])
    delay: float = 0.0


@dataclass(frozen=True)
class Call:
    """대역이 받은 요청 하나. 머리의 이름은 소문자다."""

    method: str
    path: str
    headers: tuple[tuple[str, str], ...]

    def header_names(self) -> set[str]:
        return {name for name, _ in self.headers}

    def cookie(self) -> str | None:
        found = [value for name, value in self.headers if name == "cookie"]
        return "; ".join(found) if found else None


class AgentOsStub:
    """대역의 상태. 시험이 답을 바꾸고 받은 요청을 읽는다."""

    def __init__(self) -> None:
        self.calls: list[Call] = []
        self.me = Answer(200, {"name": "alice", "tier": "admin"})
        self.refresh = Answer(204)
        self.url = ""

    def paths(self) -> list[str]:
        return [f"{call.method} {call.path}" for call in self.calls]


def _app(stub: AgentOsStub) -> FastAPI:
    app = FastAPI()

    @app.middleware("http")
    async def record(request: Request, call_next: RequestResponseEndpoint) -> Response:
        # 흉내 내는 두 경로 밖의 요청(로그인, 로그아웃 등)도 적는다. 라우트 안에서만 적으면 서버가
        # 엉뚱한 경로를 불러도 대역이 404 를 내고 기록은 비어 "두 경로뿐" 시험이 빨개지지 못한다.
        stub.calls.append(
            Call(request.method, request.url.path, tuple(request.headers.items())),
        )
        return await call_next(request)

    async def answer(planned: Answer) -> Response:
        if planned.delay:
            await asyncio.sleep(planned.delay)
        if planned.body is None:
            response: Response = Response(status_code=planned.status)
        else:
            response = JSONResponse(planned.body, status_code=planned.status)
        for line in planned.set_cookies:
            response.headers.append("set-cookie", line)
        return response

    @app.get("/auth/me")
    async def me() -> Response:
        return await answer(stub.me)

    @app.post("/auth/refresh")
    async def refresh() -> Response:
        return await answer(stub.refresh)

    return app


@asynccontextmanager
async def serving(stub: AgentOsStub) -> AsyncGenerator[AgentOsStub]:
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
                raise RuntimeError("Agent OS 대역이 서지 않았다")
            await asyncio.sleep(0.01)
        port = int(server.servers[0].sockets[0].getsockname()[1])
        stub.url = f"http://127.0.0.1:{port}"
        yield stub
    finally:
        server.should_exit = True
        await task
