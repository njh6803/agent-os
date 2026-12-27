"""사이트가 위젯 테스트 페이지에서 열리는지 위젯 테스트 페이지의 서버에 묻는 길(명세 portal-admin
"닫힌 사이트를 알리는 길", ADR 0064 결정 "시작 검사가 가는 자리"의 끝).

사이트 파일과 개인 키를 든 프로그램은 위젯 테스트 페이지의 서버뿐이라 이 서버는 사이트가 열리는지를
스스로 알 수 없다. 운영자용 답에 열림을 실을 때마다 그 서버의 안쪽
길(`POST /internal/site-openness`)에 묻는다. 받은 답을 기억하지 않는다. 그래서 저장한 직후의 화면이
방금 저장한 값의 판정을 본다.

**묻지 못했거나 답이 계약에 맞지 않으면 열림은 `unknown` 이고 나머지 답은 그대로 나간다.** 주소가
없는 것, 제한 시간 안에 답이 오지 않은 것, 연결이 되지 않은 것, 오류 상태를 받은 것, 몸이 계약의
모양이 아닌 것(계약에 없는 까닭의 이름을 포함한다)이 모두 그렇다. 저장은 이 물음이 실패해도 된다.
요청한 사이트가 답에 없으면 그 사이트만 `unknown` 이다.

이 길의 요청과 답의 모양과 까닭 이름은 계약 파일(`widget-admin/openapi.json`)에 컴포넌트로만 싣고
경로는 싣지 않는다. 위젯 테스트 페이지의 서버가 생성 클라이언트의 같은 타입으로 답을 짓는다.

로그인 서버 항목의 비밀 값을 암호화하는 길과 항목의 상태를 묻는 길도 그 서버의 안쪽 길이라, 요청과
답의 모양을 여기에 두고 같은 방법으로 계약에 싣는다(명세 portal-login-admin "비밀 값이 지나는 길").
"""

# `from __future__ import annotations` 를 두지 않는다. pydantic 이 주해를 곧바로 읽고, 이 모듈의
# 모델이 계약 파일의 컴포넌트가 된다.

import asyncio
from collections.abc import Sequence
from enum import StrEnum
from http.cookiejar import CookieJar, DefaultCookiePolicy
from typing import Annotated, Literal

import httpx2
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from widget_admin.errors import PortalUnavailable
from widget_admin.operator_login import parse_agent_os_url
from widget_admin.settings import Assurance

PORTAL_URL_ENV = "WIDGET_ADMIN_PORTAL_URL"
# 물음 하나의 제한 시간(초). 시험이 짧은 값으로 도는 자리는 `create_app` 의 인자다.
PORTAL_TIMEOUT_SECONDS = 2.0
# 위젯 테스트 페이지의 서버가 이 길을 내는 경로. `/portal/` 밖이라 프록시가 밖으로 내지 않는다.
SITE_OPENNESS_PATH = "/internal/site-openness"
LOGIN_SERVER_SECRET_PATH = "/internal/login-server-secret"
LOGIN_SERVER_STATES_PATH = "/internal/login-server-states"


def parse_portal_url(text: str) -> str | None:
    """위젯 테스트 페이지의 서버의 주소를 읽는다. 읽지 못하면 `None`(질의).

    Agent OS 서버의 주소와 같은 꼴이다. `http://` 나 `https://` 로 시작하는 서버의 주소 하나이고
    경로, 사용자 정보, 쿼리, 조각은 들 수 없다.
    """
    return parse_agent_os_url(text)


class ClosedReason(StrEnum):
    """사이트가 위젯 테스트 페이지에서 닫히는 까닭. 이름은 위젯 테스트 페이지의 서버 로그에도
    남는다."""

    ISSUER_NOT_IN_SITE_FILE = "issuer_not_in_site_file"
    ORIGIN_NOT_ALLOWED = "origin_not_allowed"
    KEY_MISMATCH = "key_mismatch"
    LOGIN_SERVER_MISSING = "login_server_missing"


class PortalOpen(BaseModel):
    """위젯 테스트 페이지가 그 사이트를 연다."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    state: Literal["open"]


class PortalClosed(BaseModel):
    """위젯 테스트 페이지가 그 사이트를 열지 않는다. 까닭이 하나 이상 붙는다."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    state: Literal["closed"]
    reasons: Annotated[list[ClosedReason], Field(min_length=1)]


class PortalUnknown(BaseModel):
    """위젯 테스트 페이지에 묻지 못했거나 답을 읽지 못해 열리는지 확인하지 못했다."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    state: Literal["unknown"]


# 운영자용 답에 싣는 열림. 위젯 테스트 페이지에 담지 않은 사이트에는 싣지 않고 `null` 이다.
PortalOpenness = Annotated[PortalOpen | PortalClosed | PortalUnknown, Field(discriminator="state")]


class SiteToCheck(BaseModel):
    """열리는지 물을 사이트 하나. 이름, 발급자, 신원 확인 방식, 로그인 서버 이름이다."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    name: str
    issuer: str
    assurance: Assurance
    login_server: str | None


class SiteOpennessRequest(BaseModel):
    """위젯 테스트 페이지의 서버에 보내는 물음. 사이트의 목록이다."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    sites: list[SiteToCheck]


class SiteOpenness(BaseModel):
    """물은 사이트 하나의 답. 위젯 테스트 페이지의 서버가 정하므로 열림과 닫힘 둘뿐이다."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    name: str
    openness: Annotated[PortalOpen | PortalClosed, Field(discriminator="state")]


class SiteOpennessAnswer(BaseModel):
    """위젯 테스트 페이지의 서버가 답하는 사이트마다의 열림. 받은 사이트의 이름만 싣는다."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    sites: list[SiteOpenness]


# 아래는 로그인 서버 항목의 안쪽 길 둘(`POST /internal/login-server-secret`, `POST
# /internal/login-server-states`)의 요청과 답이다. 비밀 값의 원래 값과 암호화한 글은 모델을 글로
# 찍어도 보이지 않게 `repr=False` 를 준다.


class LoginServerSecretRequest(BaseModel):
    """비밀 값 하나를 암호화해 달라는 물음. 발급자와 클라이언트 식별자에 묶인다."""

    model_config = ConfigDict(extra="forbid", frozen=True, hide_input_in_errors=True)

    issuer: str
    client_id: str
    client_secret: str = Field(repr=False)


class LoginServerSecretAnswer(BaseModel):
    """위젯 테스트 페이지의 서버가 암호화한 글."""

    model_config = ConfigDict(extra="forbid", frozen=True, hide_input_in_errors=True)

    client_secret_sealed: str = Field(min_length=1, repr=False)


class LoginServerToCheck(BaseModel):
    """암호화한 글이 풀리는지 물을 항목 하나."""

    model_config = ConfigDict(extra="forbid", frozen=True, hide_input_in_errors=True)

    name: str
    issuer: str
    client_id: str
    client_secret_sealed: str = Field(repr=False)


class LoginServerStatesRequest(BaseModel):
    """위젯 테스트 페이지의 서버에 보내는 항목의 목록. 비어 있어도 되고 1,000개까지다."""

    model_config = ConfigDict(extra="forbid", frozen=True, hide_input_in_errors=True)

    login_servers: list[LoginServerToCheck]


class AddressTemplates(BaseModel):
    """회사에 등록할 주소 넷의 틀. 이름이 들 자리는 `{name}` 이다."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    login: str
    logout: str
    login_callback: str
    logout_done: str


class LoginServerStatesAnswer(BaseModel):
    """풀리지 않는 항목의 이름들과 등록할 주소의 틀."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    unreadable: list[str]
    addresses: AddressTemplates


_UNKNOWN = PortalUnknown(state="unknown")


def _refusing_jar() -> CookieJar:
    """어느 도메인의 쿠키도 받지 않고 싣지 않는 통."""
    return CookieJar(policy=DefaultCookiePolicy(allowed_domains=[]))


class PortalCheck:
    """위젯 테스트 페이지의 서버의 안쪽 길 셋을 부르는 클라이언트. 아무것도 기억하지 않는다."""

    def __init__(self, base_url: str | None, *, timeout: float) -> None:
        self._base_url = base_url
        self._timeout = timeout
        # 첫 호출 때 짓는다. 앱을 짓는 시점에는 이벤트 루프가 없을 수 있다.
        self._client: httpx2.AsyncClient | None = None

    async def opennesses(self, sites: Sequence[SiteToCheck]) -> dict[str, PortalOpenness]:
        """사이트마다의 열림. 사이트가 없으면 묻지 않는다. 묻지 못하면 모두 `unknown` 이다."""
        if not sites:
            return {}
        answer = await self._ask(sites)
        found = {} if answer is None else {item.name: item.openness for item in answer.sites}
        return {site.name: found.get(site.name, _UNKNOWN) for site in sites}

    async def sealed_secret(self, *, issuer: str, client_id: str, client_secret: str) -> str:
        """비밀 값을 발급자와 클라이언트 식별자에 묶어 암호화한 글. 얻지 못하면 `PortalUnavailable`.

        오류에는 종류만 남는다. 원래 예외는 주소나 받은 글을 담을 수 있어 잇지 않는다.
        """
        request = LoginServerSecretRequest(
            issuer=issuer, client_id=client_id, client_secret=client_secret
        )
        answer = await self._required(LOGIN_SERVER_SECRET_PATH, request, LoginServerSecretAnswer)
        return answer.client_secret_sealed

    async def login_server_addresses(self) -> AddressTemplates:
        """회사에 등록할 주소의 틀. 얻지 못하면 `PortalUnavailable`. 이름을 바꾸는 저장은 이것이
        있어야 한다. 상태의 길로 묻고 항목은 싣지 않는다."""
        request = LoginServerStatesRequest(login_servers=[])
        answer = await self._required(LOGIN_SERVER_STATES_PATH, request, LoginServerStatesAnswer)
        return answer.addresses

    async def _required[Answer: BaseModel](
        self, path: str, request: BaseModel, model: type[Answer]
    ) -> Answer:
        """답이 꼭 있어야 하는 물음. 얻지 못하면 종류만 담은 `PortalUnavailable` 이다."""
        if self._base_url is None:
            raise PortalUnavailable("no_address")
        try:
            response = await self._post(self._base_url, path, request.model_dump_json())
        except (httpx2.TimeoutException, TimeoutError):
            raise PortalUnavailable("timeout") from None
        except (httpx2.HTTPError, OSError):
            raise PortalUnavailable("unreachable") from None
        if response.status_code != 200:
            raise PortalUnavailable("bad_status")
        try:
            return model.model_validate_json(response.content)
        except ValidationError:
            raise PortalUnavailable("bad_answer") from None

    async def login_server_states(
        self, items: Sequence[LoginServerToCheck]
    ) -> LoginServerStatesAnswer | None:
        """풀리지 않는 항목과 등록할 주소의 틀. 묻지 못하면 `None` 이고 아무것도 남기지 않는다.

        항목이 없어도 묻는다. 등록 화면이 회사에 등록할 주소를 보여야 하기 때문이다.
        """
        if self._base_url is None:
            return None
        body = LoginServerStatesRequest(login_servers=list(items)).model_dump_json()
        try:
            response = await self._post(self._base_url, LOGIN_SERVER_STATES_PATH, body)
        except (httpx2.HTTPError, TimeoutError, OSError):
            return None
        if response.status_code != 200:
            return None
        try:
            return LoginServerStatesAnswer.model_validate_json(response.content)
        except ValidationError:
            return None

    async def close(self) -> None:
        if self._client is not None:
            await self._client.aclose()

    def _http(self, base_url: str) -> httpx2.AsyncClient:
        if self._client is None:
            # 쿠키를 기억하지 않고 머리도 싣지 않는다. 이 길은 로그인을 보지 않고, `Sec-Fetch-Site`
            # 와 `Origin` 이 없는 요청만 받는다.
            self._client = httpx2.AsyncClient(
                base_url=base_url, timeout=self._timeout, cookies=_refusing_jar()
            )
        return self._client

    async def _post(self, base_url: str, path: str, body: str) -> httpx2.Response:
        # 클라이언트의 제한 시간은 단계마다 걸리므로, 호출 전체에 따로 건다.
        async with asyncio.timeout(self._timeout):
            return await self._http(base_url).post(
                path, content=body, headers={"Content-Type": "application/json"}
            )

    async def _ask(self, sites: Sequence[SiteToCheck]) -> SiteOpennessAnswer | None:
        if self._base_url is None:
            return None
        body = SiteOpennessRequest(sites=list(sites)).model_dump_json()
        try:
            response = await self._post(self._base_url, SITE_OPENNESS_PATH, body)
        except (httpx2.HTTPError, TimeoutError, OSError):
            return None
        if response.status_code != 200:
            return None
        try:
            return SiteOpennessAnswer.model_validate_json(response.content)
        except ValidationError:
            return None
