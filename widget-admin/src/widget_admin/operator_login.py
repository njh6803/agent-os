"""운영자 로그인 확인과 갱신 중계(ADR 0064 결정 "로그인", 명세 portal-admin "로그인 확인").

위젯 관리 서버는 운영자의 로그인 쿠키를 Agent OS 서버에 전해 로그인을 확인한다. 부르는 경로는
둘뿐이다. "지금 누구인지"(`GET /auth/me`)와 "갱신"(`POST /auth/refresh`)이고, 로그인과 로그아웃과
계정을 다루는 경로는 부르지 않는다.

**확인은 요청마다 하고 답을 기억하지 않는다.** 그래서 관리 화면에서 로그아웃하면 다음 요청부터 이
서버에서도 나간다. Agent OS 가 로그인 시간이 끝났다고 답해도 서버가 스스로 갱신하지 않고 401 을
낸다. 갱신을 일으키는 쪽은 화면이다. 서버가 스스로 이어 주면 탭 하나가 동시에 보낸 요청들이 같은
갱신용 번호로 갱신을 여럿 불러 로그인이 끊긴다(명세의 프로브가 잰 것).

**Agent OS 에 보내는 요청에는 로그인 쿠키 둘만 담은 `Cookie` 머리를 싣는다.** `Sec-Fetch-Site`,
`Origin`, `Referer`, `X-Forwarded-For` 와 로그인 쿠키가 아닌 쿠키는 싣지 않는다. 요청 출처는 이
서버가 자기 포트에서 `widget_admin.origin` 으로 본다.

**"갱신"의 `Set-Cookie` 는 줄마다 글자 그대로 옮긴다.** 줄의 수와 차례를 바꾸지 않고 한 값으로
합치지 않는다. 합치면 갱신용 번호 쿠키가 옛 값으로 남아 다음 갱신이 옛 번호의 재사용이 된다. Agent
OS 가 갱신을 거절하며 쿠키를 지우는 줄을 내면 그것도 같은 방식으로 옮긴다.

**Agent OS 를 부르는 클라이언트는 응답의 `Set-Cookie` 를 기억하지 않는다.** `httpx2` 2.13.0 의
`AsyncClient` 에는 쿠키 저장을 끄는 인자가 없다. 그래서 받는 도메인이 하나도 없는 정책의 쿠키 통을
주어, 받은 쿠키가 통에 들지 않게 한다(명세의 프로브가 같은 방식을 잰 것). 기억하면 앞선 운영자의
쿠키가 다음 운영자의 요청에 실린다.

쿠키 값은 기록에도 응답에도 싣지 않는다(원칙 V). 서버 기록에는 실패의 원인 클래스 이름만 간다.
"""

# `from __future__ import annotations` 를 두지 않는다. 라우트가 라우터 안에서 만든 의존성을 주해의
# `Depends(...)` 로 가리키는데, FastAPI 는 문자열 주해를 모듈 전역에서만 풀어 지역의 클로저를 찾지
# 못하고 그 인자를 쿼리 값으로 읽어 422 를 낸다(`agent_os.channel.http.router` 가 같은 이유로 같은
# 선택을 했다).

import asyncio
from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass
from http.cookiejar import CookieJar, DefaultCookiePolicy
from typing import Annotated
from urllib.parse import urlsplit

import httpx2
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, ValidationError

from widget_admin.errors import (
    UNAUTHORIZED_MESSAGE,
    UNAVAILABLE_MESSAGE,
    documented_errors,
    error_envelope,
    remember_failure,
)

OPERATOR_PREFIX = "/operator"
ACCESS_COOKIE = "__Host-aos_at"
REFRESH_COOKIE = "__Host-aos_rt"
# Agent OS 에 전하는 쿠키는 이 둘뿐이고, 이 차례로 싣는다.
LOGIN_COOKIES = (ACCESS_COOKIE, REFRESH_COOKIE)
# 두 호출 하나의 제한 시간(초). 시험이 짧은 값으로 도는 자리는 `create_app` 의 인자다.
LOGIN_TIMEOUT_SECONDS = 2.0
AGENT_OS_URL_ENV = "WIDGET_ADMIN_AGENT_OS_URL"

_ME_PATH = "/auth/me"
_REFRESH_PATH = "/auth/refresh"
# 계약에 적는 `Set-Cookie` 머리의 설명. 줄마다 하나씩 실린다.
_SET_COOKIE_HEADER = {
    "description": "Agent OS 가 낸 `Set-Cookie` 줄들을 줄마다 글자 그대로 옮긴다",
    "schema": {"type": "string"},
}

LoginCheck = Callable[[Request], Awaitable[str]]


class NotLoggedIn(Exception):
    """Agent OS 가 로그인하지 않았다고 답했다. 쿠키가 없는 것과 시간이 끝난 것을 가르지 않는다."""


class LoginUnavailable(Exception):
    """로그인을 확인하지 못했다. Agent OS 가 제한 시간 안에 답하지 않았거나 서버 오류를 답했다."""


@dataclass(frozen=True)
class Relayed:
    """ "갱신"의 답. `status` 는 Agent OS 가 받아 준 2xx 이거나 거절한 401 이다."""

    status: int
    set_cookies: tuple[str, ...]


class _Me(BaseModel):
    """Agent OS 의 "지금 누구인지"에서 읽는 것. 나머지 칸은 읽지 않는다."""

    model_config = ConfigDict(extra="ignore", frozen=True)

    name: str


class OperatorMe(BaseModel):
    """로그인한 운영자 계정의 이름."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    name: str


def _refusing_jar() -> CookieJar:
    """어느 도메인의 쿠키도 받지 않고 싣지 않는 통."""
    return CookieJar(policy=DefaultCookiePolicy(allowed_domains=[]))


def login_cookie_header(raw_headers: Sequence[str]) -> str | None:
    """받은 `Cookie` 머리에서 로그인 쿠키 둘만 골라 Agent OS 에 보낼 머리를 짓는다(질의).

    값은 받은 글자 그대로 싣는다. 같은 이름이 둘 이상이면 앞의 것을 쓴다. 로그인 쿠키가 하나도
    없으면 `None` 이고, 그때도 호출은 한다. 쿠키 없는 요청에 Agent OS 가 어떻게 답하는지는 Agent OS
    가 정한다.
    """
    found: dict[str, str] = {}
    for raw in raw_headers:
        for part in raw.split(";"):
            name, separator, value = part.strip().partition("=")
            if separator and name in LOGIN_COOKIES and name not in found:
                found[name] = value
    pairs = [f"{name}={found[name]}" for name in LOGIN_COOKIES if name in found]
    return "; ".join(pairs) if pairs else None


def parse_agent_os_url(text: str) -> str | None:
    """Agent OS 서버의 주소를 읽는다. 읽지 못하면 `None`(질의).

    `http://` 나 `https://` 로 시작하고 호스트가 있는 주소만 받는다. 사용자 정보, 쿼리(`?` 만 있는
    빈 쿼리도), 조각(`#` 만 있는 빈 조각도), 공백이나 제어 문자가 들었거나 경로가 있거나 포트 없이
    `:` 로 끝나면 읽지 못한 것이다. 제어 문자가 든 주소는 `httpx2` 가 첫 요청에서 `InvalidURL` 을
    던져 두 경로가 500 이 되므로 시작 단계에서 거절한다. 이 서버는 Agent OS 의 루트 아래 두 경로만
    부른다. 끝의 `/` 는 뗀다.
    """
    stripped = text.strip()
    if "?" in stripped or "#" in stripped:
        return None
    if any(char.isspace() or not char.isprintable() for char in stripped):
        return None
    try:
        parts = urlsplit(stripped)
        has_port_problem = parts.port is not None and not 0 < parts.port < 65536
    except ValueError:
        return None
    if parts.scheme not in ("http", "https") or not parts.hostname or has_port_problem:
        return None
    if parts.username is not None or parts.password is not None or parts.netloc.endswith(":"):
        return None
    if parts.path not in ("", "/"):
        return None
    return f"{parts.scheme}://{parts.netloc}"


class AgentOsLogin:
    """Agent OS 의 두 경로만 부르는 클라이언트. 쿠키를 기억하지 않는다."""

    def __init__(self, base_url: str, *, timeout: float) -> None:
        self._base_url = base_url
        self._timeout = timeout
        # 첫 호출 때 짓는다. 앱을 짓는 시점에는 이벤트 루프가 없을 수 있다.
        self._client: httpx2.AsyncClient | None = None

    async def who(self, cookie: str | None) -> str:
        """로그인한 계정의 이름. 로그인하지 않았으면 `NotLoggedIn`, 확인하지 못했으면
        `LoginUnavailable` 을 던진다."""
        answer = await self._call("GET", _ME_PATH, cookie)
        if answer.status_code == 401:
            raise NotLoggedIn
        if answer.status_code != 200:
            raise LoginUnavailable
        try:
            return _Me.model_validate_json(answer.content).name
        except ValidationError as error:
            raise LoginUnavailable from error

    async def refresh(self, cookie: str | None) -> Relayed:
        """Agent OS 의 "갱신"을 부르고 상태와 `Set-Cookie` 줄들을 돌려준다.

        받아 주었으면(2xx)와 거절했으면(401)만 돌려준다. 그 밖의 답은 `LoginUnavailable` 이다.
        쿠키를 지우는 줄은 거절의 답에 실려 오므로 거절도 줄을 돌려준다.
        """
        answer = await self._call("POST", _REFRESH_PATH, cookie)
        if answer.is_success or answer.status_code == 401:
            return Relayed(answer.status_code, tuple(answer.headers.get_list("set-cookie")))
        raise LoginUnavailable

    async def close(self) -> None:
        if self._client is not None:
            await self._client.aclose()

    def _http(self) -> httpx2.AsyncClient:
        if self._client is None:
            self._client = httpx2.AsyncClient(
                base_url=self._base_url, timeout=self._timeout, cookies=_refusing_jar()
            )
        return self._client

    async def _call(self, method: str, path: str, cookie: str | None) -> httpx2.Response:
        headers = {} if cookie is None else {"Cookie": cookie}
        try:
            # 클라이언트의 제한 시간은 단계마다 걸리므로, 호출 전체에 따로 건다.
            async with asyncio.timeout(self._timeout):
                return await self._http().request(method, path, headers=headers)
        except (httpx2.HTTPError, TimeoutError, OSError) as error:
            raise LoginUnavailable from error


def login_check(login: AgentOsLogin) -> LoginCheck:
    """운영자용 경로가 라우터에 `Depends` 로 거는 로그인 확인. 계정 이름을 돌려준다.

    같은 요청 안에서 여러 번 걸려도 FastAPI 가 결과를 한 번만 구해 Agent OS 호출은 하나다.
    로그인하지 않았으면 401, 확인하지 못했으면 503 이다. 401 은 `WWW-Authenticate` 를 싣지 않는다.
    """

    async def check(request: Request) -> str:
        cookie = login_cookie_header(request.headers.getlist("cookie"))
        try:
            return await login.who(cookie)
        except NotLoggedIn:
            raise HTTPException(status_code=401, detail=UNAUTHORIZED_MESSAGE) from None
        except LoginUnavailable as error:
            # 원인(제한 시간, 연결 실패, 서버 오류)이 기록에 남게 이어 둔다. 응답 글은 그대로다.
            raise HTTPException(status_code=503, detail=UNAVAILABLE_MESSAGE) from error

    return check


def operator_router(login: AgentOsLogin, check: LoginCheck) -> APIRouter:
    """로그인 확인의 두 경로. 운영자용 접두사 아래에 선다.

    "지금 누구인지"는 확인 의존성을 그대로 쓴다. "갱신"은 로그인 시간이 끝난 요청이 부르는 경로라
    확인을 걸지 않고 Agent OS 의 갱신에 쿠키를 전한다.
    """
    router = APIRouter(prefix=OPERATOR_PREFIX)

    @router.get(
        "/me",
        operation_id="read_operator_me",
        response_model=OperatorMe,
        responses=documented_errors(401, 403, 503, 500),
        summary="로그인한 운영자 계정의 이름을 답한다",
    )
    async def read_operator_me(name: Annotated[str, Depends(check)]) -> OperatorMe:
        return OperatorMe(name=name)

    @router.post(
        "/refresh",
        operation_id="refresh_operator_login",
        status_code=204,
        response_class=Response,
        responses={
            204: {"description": "갱신했다", "headers": {"Set-Cookie": _SET_COOKIE_HEADER}},
            **documented_errors(
                401, 403, 503, 500, headers={401: {"Set-Cookie": _SET_COOKIE_HEADER}}
            ),
        },
        summary="받은 로그인 쿠키로 Agent OS 의 로그인을 갱신하고 새 쿠키를 그대로 돌려준다",
    )
    async def refresh_operator_login(request: Request) -> Response:
        cookie = login_cookie_header(request.headers.getlist("cookie"))
        try:
            relayed = await login.refresh(cookie)
        except LoginUnavailable as error:
            raise HTTPException(status_code=503, detail=UNAVAILABLE_MESSAGE) from error
        if relayed.status == 401:
            # 거절하는 답에도 쿠키를 지우는 줄이 실려야 화면이 낡은 쿠키를 들고 다시 오지 않는다.
            # 예외로 던지면 줄을 얹을 자리가 없어 봉투를 직접 만든다.
            remember_failure(request, "갱신을 거절했다")
            response: Response = error_envelope(request, status=401, message=UNAUTHORIZED_MESSAGE)
        else:
            response = Response(status_code=relayed.status)
        for line in relayed.set_cookies:
            response.headers.append("set-cookie", line)
        return response

    return router
