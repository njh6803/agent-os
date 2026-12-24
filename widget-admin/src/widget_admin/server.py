"""위젯 관리 서버의 HTTP 표면을 짓는 자리(ADR 0064).

앱을 만드는 함수는 `create_app()` 하나이고 모듈 수준 전역 `app` 이 없다. 전역 앱은 import 시점에
데이터베이스를 고정해 시험이 시험마다 다른 데이터베이스를 쓰지 못하게 하고, 내보내기 도구가 앱을
짓는 것만으로 데이터베이스에 닿게 된다. 데이터베이스 객체는 기본값 없는 인자로 받는다.

**미들웨어는 바깥에서 안쪽으로 `CheckDatabase` → `AssignRequestId` → 응답 머리 →
`CatchUnexpected` → 요청 출처 검사(운영자용과 안쪽 길 둘) → 라우터다.** 데이터베이스
확인(`widget_admin.lifespan`)은 수명 메시지만 만지고 요청은 그대로 지나보내므로 머리 이야기에 끼지
않는다. 추적 식별자를 심는 것이 요청에서는 가장 바깥이라 모든 응답이 같은 식별자를 든다. 머리를 다는
자리가 `CatchUnexpected` 보다 바깥이라 핸들러가 놓친 예외의 500에도 머리가 붙는다. 머리를 달아야
하는 경로는 경로로 가르고, 그 비교는 `is_under` 하나다.

**읽는 경로의 갈래는 넷이다.** 등록된 이름은 200, 등록되지 않은 이름과 꼴이 틀린 이름은 글자까지
같은 404 봉투, 데이터베이스가 답하지 못하면 500 봉투다. 꼴은 `re.fullmatch` 로 이름 전체에 걸고 꼴이
틀린 이름은 데이터베이스에 묻지 않는다. 경로 인자의 `pattern` 은 쓰지 않는다. 그것은 맞지 않는
이름에 422 를 내어 등록되지 않은 이름의 404 와 갈린다. 꼴이 틀린 이름과 등록되지 않은 이름의 답이
같아야 위젯이 이름의 꼴을 따로 알 필요가 없다.
"""

from __future__ import annotations

import importlib.metadata
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from typing import Literal, TextIO

from fastapi import APIRouter, FastAPI, HTTPException, Request, Response
from fastapi.openapi.utils import get_openapi
from fastapi.routing import APIRoute
from pydantic import BaseModel, ConfigDict
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint

from widget_admin.database import WidgetAdminDatabase
from widget_admin.errors import (
    AssignRequestId,
    CatchUnexpected,
    documented_errors,
    install_error_handlers,
)
from widget_admin.lifespan import CheckDatabase
from widget_admin.login_server_routes import login_servers_router
from widget_admin.login_server_store import LoginServerStore
from widget_admin.operator_login import (
    LOGIN_TIMEOUT_SECONDS,
    OPERATOR_PREFIX,
    AgentOsLogin,
    login_check,
    operator_router,
)
from widget_admin.origin import CheckOrigin
from widget_admin.paths import is_under
from widget_admin.portal_check import (
    PORTAL_TIMEOUT_SECONDS,
    LoginServerSecretAnswer,
    LoginServerSecretRequest,
    LoginServerStatesAnswer,
    LoginServerStatesRequest,
    PortalCheck,
    SiteOpennessAnswer,
    SiteOpennessRequest,
)
from widget_admin.portal_settings import INTERNAL_PREFIX, portal_settings_router
from widget_admin.settings import WidgetSettings, is_site_name
from widget_admin.site_routes import sites_router
from widget_admin.site_store import SiteStore

WIDGET_SETTINGS_PREFIX = "/widget-settings"

# 다른 출처의 페이지가 읽도록 여는 머리 셋. 위젯은 사이트의 페이지에서 돌아 출처가 사이트마다
# 다르다. 허용 출처가 `*` 하나이고 자격 증명을 허락하지 않으므로 출처를 견줄 일이 없다. 그래서
# Starlette 의 CORS 미들웨어를 쓰지 않는다. 그것이 하는 일(출처 견주기, preflight 답하기)이 하나도
# 들지 않는다. `Allow-Methods` 와 `Allow-Credentials` 를 싣지 않는다.
_OPEN_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Expose-Headers": "X-Request-Id",
    "Cache-Control": "no-store",
}


class Health(BaseModel):
    """살아 있다는 것만 답한다. 내부 구성을 싣지 않는다."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    status: Literal["ok"]


class _OpenHeaders(BaseHTTPMiddleware):
    """위젯 설정 접두사 아래의 모든 응답에 머리 셋을 단다. 에러 응답에도 붙는다."""

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        response = await call_next(request)
        if is_under(request.url.path, WIDGET_SETTINGS_PREFIX):
            for name, value in _OPEN_HEADERS.items():
                response.headers[name] = value
        return response


def _product_version() -> str:
    """계약의 `info.version`. 설치된 `widget-admin` 묶음의 판이다."""
    return importlib.metadata.version("widget-admin")


def _router(database: WidgetAdminDatabase, login: AgentOsLogin, portal: PortalCheck) -> APIRouter:
    router = APIRouter()
    # 운영자용 경로는 라우터마다 로그인 확인 의존성을 건다. 운영자용 경로를 더하는 라우터는 같은
    # `check` 를 받는다.
    check = login_check(login)
    router.include_router(operator_router(login, check))
    router.include_router(sites_router(SiteStore(database), check, portal, prefix=OPERATOR_PREFIX))
    router.include_router(
        login_servers_router(LoginServerStore(database), check, portal, prefix=OPERATOR_PREFIX)
    )
    # 안쪽 길은 로그인 확인을 걸지 않는다. 막는 것은 요청 출처 검사(브라우저의 머리가 있으면 403)다.
    router.include_router(portal_settings_router(database))

    @router.get(
        f"{WIDGET_SETTINGS_PREFIX}/{{site}}",
        operation_id="read_widget_settings",
        response_model=WidgetSettings,
        # 422 는 이 라우트가 내지 않는다(경로 인자에 제약이 없다). 라우터가 모든 라우트에 붙이는
        # 것이라 봉투로 적어 둔다.
        responses=documented_errors(404, 422, 500),
        summary="사이트 하나의 위젯 설정을 읽는다",
    )
    async def read_widget_settings(site: str) -> WidgetSettings:
        # 꼴이 틀린 이름은 데이터베이스에 묻지 않고 등록되지 않은 이름과 같은 404 로 답한다.
        if not is_site_name(site):
            raise HTTPException(status_code=404)
        found = await database.read_widget_settings(site)
        if found is None:
            raise HTTPException(status_code=404)
        return found

    @router.get("/health", operation_id="read_health", response_model=Health)
    async def read_health() -> Health:
        # 프로세스가 답하는지만 본다. 데이터베이스에 묻지 않는다.
        return Health(status="ok")

    return router


_CONTRACT_ONLY_PATH = "/contract-only"


def _contract_only_routes() -> list[APIRoute]:
    """위젯 테스트 페이지의 안쪽 길들의 요청과 답을 계약 파일의 컴포넌트로 싣기 위한 길.

    이 경로들은 앱에 달지 않는다. 계약을 지을 때만 스키마를 뽑는 데 쓰고 그 경로는 계약에 싣지
    않는다. 위젯 관리 서버의 경로가 아니기 때문이다(명세 portal-admin "닫힌 사이트를 알리는 길",
    portal-login-admin "계약에 느는 것").
    """

    async def site_openness(body: SiteOpennessRequest) -> SiteOpennessAnswer:
        raise NotImplementedError(body)

    async def login_server_secret(body: LoginServerSecretRequest) -> LoginServerSecretAnswer:
        raise NotImplementedError(body)

    async def login_server_states(body: LoginServerStatesRequest) -> LoginServerStatesAnswer:
        raise NotImplementedError(body)

    return [
        APIRoute(
            f"{_CONTRACT_ONLY_PATH}/{endpoint.__name__}",
            endpoint,
            methods=["POST"],
            response_model=answer,
            responses=documented_errors(422),
        )
        for endpoint, answer in (
            (site_openness, SiteOpennessAnswer),
            (login_server_secret, LoginServerSecretAnswer),
            (login_server_states, LoginServerStatesAnswer),
        )
    ]


def _install_contract_components(app: FastAPI) -> None:
    """계약 파일에 경로 없이 컴포넌트만 더한다.

    앱의 계약(`app.openapi()`)에 `_contract_only_routes` 의 스키마를 합치고 그 경로는 싣지 않는다.
    """
    default = app.openapi

    def openapi() -> dict[str, object]:
        if app.openapi_schema is None:
            schema = default()
            extra = get_openapi(
                title=app.title, version=app.version, routes=_contract_only_routes()
            )
            schemas = schema["components"]["schemas"]
            for name, definition in extra["components"]["schemas"].items():
                schemas.setdefault(name, definition)
            app.openapi_schema = schema
        return app.openapi_schema

    app.openapi = openapi


def create_app(
    *,
    database: WidgetAdminDatabase,
    stderr: TextIO,
    agent_os_url: str,
    login_timeout: float = LOGIN_TIMEOUT_SECONDS,
    portal_url: str | None = None,
    portal_timeout: float = PORTAL_TIMEOUT_SECONDS,
) -> FastAPI:
    """위젯 관리 서버의 앱을 짓는다.

    데이터베이스 객체와 실패 기록을 남길 출력과 Agent OS 서버의 주소를 받는다. 위젯 테스트 페이지의
    서버의 주소는 없어도 된다. 없으면 사이트의 열림과 로그인 서버 비밀 값의 상태를 "확인하지
    못했다"로 답하고 로그인 서버 등록과 비밀 값이나 이름을 바꾸는 고치기는 502 다. 로그인 확인과
    위젯 테스트 페이지 서버를 부르는 일의 제한 시간은 시험이 짧은 값으로 줄 수 있게 인자로 둔다.
    """
    login = AgentOsLogin(agent_os_url, timeout=login_timeout)
    portal = PortalCheck(portal_url, timeout=portal_timeout)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncGenerator[None]:
        try:
            yield
        finally:
            await login.close()
            await portal.close()

    # 끝 `/` 를 다르게 쓴 경로를 다른 경로로 돌려보내지 않는다. 돌려보내면 사이트 이름 뒤에 `/` 를
    # 붙인 요청이 307 로 갈라 위젯이 갈래를 가르게 된다.
    app = FastAPI(
        title="위젯 관리 서버",
        version=_product_version(),
        redirect_slashes=False,
        lifespan=lifespan,
    )
    # 수명이 닫지 않는 ASGI 전송으로 부르는 시험이 Agent OS 클라이언트를 직접 닫을 수 있게 둔다.
    app.state.operator_login = login
    app.state.portal_check = portal
    install_error_handlers(app)
    app.include_router(_router(database, login, portal))
    _install_contract_components(app)
    # 나중에 건 것이 바깥이다. 안쪽에서 바깥으로 요청 출처 검사, 변환, 머리, 식별자, 데이터베이스
    # 확인 순이다. 출처 검사는 운영자용 접두사와 안쪽 접두사 아래에 서고, 운영자용 쪽은 로그인
    # 확인보다 앞이다.
    app.add_middleware(CheckOrigin, prefix=OPERATOR_PREFIX)
    app.add_middleware(CheckOrigin, prefix=INTERNAL_PREFIX, caller="server")
    app.add_middleware(CatchUnexpected)
    app.add_middleware(_OpenHeaders)
    app.add_middleware(AssignRequestId, stderr=stderr)
    app.add_middleware(CheckDatabase, database=database)
    return app
