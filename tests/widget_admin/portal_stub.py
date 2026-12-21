"""위젯 테스트 페이지 서버의 대역. 위젯 관리 서버가 사이트의 열림을 묻는 길 하나만 흉내 내고 받은
요청을 모두 적어 둔다.

진짜 소켓으로 선다. 위젯 관리 서버의 클라이언트가 어떤 머리를 싣는지는 진짜 `http` 연결에서만
드러난다. 답의 모양은 계약 파일의 컴포넌트(`SiteOpennessAnswer`)로 짓는다. 그래서 계약이 바뀌면
시험이 따라 바뀐다. 계약에 없는 모양의 답은 `raw` 로 직접 준다(명세 portal-admin Testing Decisions).
"""

from __future__ import annotations

import asyncio
import json
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from dataclasses import dataclass

import uvicorn
from fastapi import FastAPI, Request, Response
from starlette.middleware.base import RequestResponseEndpoint

from widget_admin.portal_check import (
    SITE_OPENNESS_PATH,
    ClosedReason,
    PortalClosed,
    PortalOpen,
    SiteOpenness,
    SiteOpennessAnswer,
    SiteOpennessRequest,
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
    """대역의 상태. 시험이 사이트마다의 열림을 정하고 받은 요청을 읽는다."""

    def __init__(self) -> None:
        self.calls: list[Call] = []
        # 사이트 이름마다 닫힌 까닭들. 여기 없는 이름은 열린다.
        self.closed: dict[str, list[ClosedReason]] = {}
        # 이름이 들어 있으면 그 사이트는 답에서 뺀다.
        self.omitted: set[str] = set()
        # 주면 계약의 모양이 아니라 이 답을 그대로 낸다.
        self.raw: Raw | None = None
        self.url = ""

    def answer_for(self, names: list[str]) -> SiteOpennessAnswer:
        """받은 사이트마다 정해 둔 열림으로 계약의 답을 짓는다."""
        items: list[SiteOpenness] = []
        for name in names:
            if name in self.omitted:
                continue
            reasons = self.closed.get(name)
            openness = (
                PortalOpen(state="open")
                if reasons is None
                else PortalClosed(state="closed", reasons=reasons)
            )
            items.append(SiteOpenness(name=name, openness=openness))
        return SiteOpennessAnswer(sites=items)


def _app(stub: PortalStub) -> FastAPI:
    app = FastAPI()

    @app.middleware("http")
    async def record(request: Request, call_next: RequestResponseEndpoint) -> Response:
        body = await request.body()
        stub.calls.append(
            Call(request.method, request.url.path, tuple(request.headers.items()), body)
        )
        return await call_next(request)

    @app.post(SITE_OPENNESS_PATH)
    async def openness(request: Request) -> Response:
        body = await request.body()
        raw = stub.raw
        if raw is not None:
            if raw.delay:
                await asyncio.sleep(raw.delay)
            return Response(raw.text, status_code=raw.status, media_type="application/json")
        names = [site["name"] for site in json.loads(body)["sites"]]
        return Response(
            stub.answer_for(names).model_dump_json(),
            status_code=200,
            media_type="application/json",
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
