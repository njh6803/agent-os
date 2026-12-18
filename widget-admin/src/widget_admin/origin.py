"""요청 출처 검사. 운영자용 경로는 같은 출처의 페이지가 보낸 요청과 브라우저가 아닌 프로그램의
요청만 받는다(ADR 0062 결정 "요청 출처 검사").

`agent_os.http.origin` 의 사본이고 규칙이 같다. 두 설치 묶음은 서로를 import 하지 않는다. 운영자의
브라우저에 로그인 쿠키가 있으면 다른 사이트의 페이지가 그 브라우저를 빌려 운영자용 경로를 부를 수
있다. 막는 규칙은 둘이다.

- `Sec-Fetch-Site` 가 있으면 값이 `same-origin` 일 때만 지난다. `same-site`·`cross-site`·`none` 과
  그 밖의 값은 403 이다. 브라우저가 이 머리를 붙이고 페이지의 스크립트는 바꿀 수 없다.
- 없으면 `Origin` 도 없을 때만 지난다. 브라우저가 아닌 프로그램은 둘 다 보내지 않는다.

그 밖의 머리(`Sec-Fetch-Mode`, `Referer`, `Host` 따위)는 보지 않는다. Node 의 fetch 는
`Sec-Fetch-Mode: cors` 를 보내므로 그 머리를 보면 중계가 막힌다.

**검사는 로그인 확인보다 앞에 선다.** 출처가 틀린 요청에는 쿠키가 있든 없든 403 이고, 어느 경로가
로그인을 요구하는지 다른 사이트에 알리지 않는다. 403 봉투의 문구는 고정이고 머리의 이름이나 값을
싣지 않는다. 서버 기록에도 값을 남기지 않는다.

**이 서버에서 검사가 서는 곳은 운영자용 접두사와 안쪽 길 접두사 아래뿐이다.** `/widget-settings` 는
다른 사이트의 페이지가 부르는 것이 본래 용도이고 `/health` 는 프로세스가 답하는지만 본다.

**안쪽 길(`/internal/`)은 규칙이 다르다.** 위젯 테스트 페이지 서버가 부르고 브라우저는 부르지
않는다. 그래서 `Sec-Fetch-Site` 나 `Origin` 이 하나라도 있으면 값이 무엇이든(`same-origin` 도) 403
이다. 머리가 둘 다 없는 요청만 지난다.
"""

from __future__ import annotations

from typing import Literal

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.types import ASGIApp

from widget_admin.errors import FORBIDDEN_MESSAGE, error_envelope, remember_failure
from widget_admin.paths import is_under

_FETCH_SITE = "sec-fetch-site"
_ORIGIN = "origin"
# 같은 출처의 페이지가 보낸 요청에 브라우저가 붙이는 값. 이것만 지난다.
_SAME_ORIGIN = "same-origin"


class CheckOrigin(BaseHTTPMiddleware):
    """출처가 맞지 않는 요청은 403 이고 라우팅에 닿지 않는다.

    `caller` 가 `"server"` 이면 브라우저가 붙이는 머리(`Sec-Fetch-Site`, `Origin`)가 하나라도 있는
    요청을 `same-origin` 이어도 거절한다. 브라우저가 부르지 않는 안쪽 길의 규칙이다. 기본값
    `"browser"` 는 위 모듈 독스트링의 첫 규칙을 쓴다.
    """

    def __init__(
        self, app: ASGIApp, *, prefix: str, caller: Literal["browser", "server"] = "browser"
    ) -> None:
        super().__init__(app)
        self._prefix = prefix
        self._caller = caller

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        if not is_under(request.url.path, self._prefix) or self._accepted(request):
            return await call_next(request)
        # 서버 기록의 문구에도 머리의 값을 싣지 않는다. 값은 요청하는 쪽이 정하는 글이다.
        remember_failure(request, "요청 출처 검사에 걸렸다")
        return error_envelope(request, status=403, message=FORBIDDEN_MESSAGE)

    def _accepted(self, request: Request) -> bool:
        """출처 검사를 지나는가(질의). 위 모듈 독스트링의 규칙이 전부다."""
        site = request.headers.get(_FETCH_SITE)
        origin = request.headers.get(_ORIGIN)
        if self._caller == "server":
            return site is None and origin is None
        if site is not None:
            return site == _SAME_ORIGIN
        return origin is None
