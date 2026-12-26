"""오류 봉투와 추적 식별자, 예외를 상태 코드로 옮기는 표(ADR 0064).

`agent_os.http.errors` 의 사본이고 봉투의 네 필드 `{code, message, violations, request_id}` 가 같다.
두 설치 묶음은 서로를 import 하지 않으므로 사본을 둔다. 사본은 위젯 관리 서버가 쓰는 만큼만 든다.
면이 하나이고 core 의 예외가 없어, 표는 프레임워크의 예외 둘(HTTP 예외, 요청 검증 오류)과 이
서버의 예외 둘(`RejectedValues`, `PortalUnavailable`), 그 밖만 가른다. `code` 의 어휘는 여덟이고 표
안의 상태 코드와 1:1 이다. 같은 상태 코드에는 Agent OS 와 같은 글자를 쓴다(`unauthorized` 401,
`forbidden` 403, `invalid_request` 422, `not_found` 404, `conflict` 409, `internal_error` 500).
Agent OS 에 없는 502 와 503 은 새 글자 `portal_unavailable` 과 `service_unavailable` 이다. 표 밖의
상태 코드는 계열로 접는다(5xx 는 `internal_error`, 그 밖의 4xx 는 `invalid_request`).

**거절 한 줄(`Violation`)은 Agent OS 의 사본에서 칸 둘이 갈라졌다.** 늘 있는 `reason`(까닭의 이름,
열한 값의 닫힌 목록)과, 발급자가 겹쳤을 때와 쓰는 사이트가 있는 로그인 서버를 지울 때만
값이 있고 그 밖에는 `None` 인 `site` 다. 프레임워크가
요청의 형을 보다 낸 어긋남(422)은 형의 어긋남만 모아 `reason` 을 `malformed`, `site` 를 `None` 으로
낸다. 글자 수와 꼴과 겹침의 어긋남은 저장 경로의 검사가 `RejectedValues` 로 낸다.

**실패 하나가 기록 한 줄이다.** 봉투를 만드는 것과 기록하는 것을 가른다. 봉투 만들기는 질의라
부수효과가 없고, 기록은 `AssignRequestId` 가 응답이 나갈 때 한 번 한다. 기록에는 경로도 사이트
이름도 적지 않는다. 사이트 이름은 누구나 고를 수 있는 값이라, 적으면 기록에 남이 적은 글이 들어간다.

**계약에 박히는 모델의 독스트링은 한 줄로 쓰고 논증은 `#` 주석에 둔다.** pydantic 이 클래스
독스트링을 스키마의 `description` 으로 그대로 싣고 그것이 계약 파일에 들어간다.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from enum import StrEnum
from typing import Literal, TextIO
from uuid import uuid4

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, TypeAdapter
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.types import ASGIApp

REQUEST_ID_HEADER = "X-Request-Id"
INVALID_REQUEST_MESSAGE = "요청의 형식이 올바르지 않다"
# 로그인하지 않았거나 로그인 시간이 끝났다는 것의 문구. 쿠키가 없는 것과 시간이 끝난 것과 갱신이
# 거절된 것을 가르지 않는다. 가르면 다른 사이트가 어느 쪽인지 알아낸다.
UNAUTHORIZED_MESSAGE = "로그인하지 않았다"
# 요청 출처 검사에 걸린 것의 문구. 머리의 이름이나 값을 싣지 않는다. 값은 요청하는 쪽이 정하는
# 글이다.
FORBIDDEN_MESSAGE = "이 요청의 출처를 받지 않는다"
# Agent OS 가 답하지 않아 로그인을 확인하지 못했다는 것의 문구. 로그인하지 않았다는 것과 다르다.
UNAVAILABLE_MESSAGE = "로그인을 확인하지 못했다"
# 위젯 테스트 페이지의 서버에서 저장에 필요한 답(비밀 값의 암호화, 이름을 바꿀 때 주소의 틀)을 얻지
# 못했다는 것의 문구. 까닭의 종류는 서버 기록에만 남는다.
PORTAL_UNAVAILABLE_MESSAGE = "위젯 테스트 페이지의 서버가 답하지 않아 저장하지 못했다"
# 저장 번호가 다르다는 것의 문구. 다른 운영자가 그사이 같은 사이트나 로그인 서버를 저장했거나 지우고
# 다시 등록했다는 말이고, 둘을 가르지 않는다.
CONFLICT_MESSAGE = "다른 저장이 먼저 있었다"
# 없다는 것의 문구. 계약의 404 설명이고 404 는 전부 이 문구 하나다. 등록되지 않은 이름과 꼴이 틀린
# 이름과 라우터가 찾지 못한 경로가 글자까지 같아야 위젯이 갈래를 가르지 못한다. Agent OS 의 최종
# 사용자 면이 쓰는 고정 문구와 같다.
NOT_FOUND_MESSAGE = "찾는 것이 없다"
# 예기치 않은 실패의 문구. 원인은 서버 기록에만 남는다. 밖으로 내면 내부 사정이 함께 나간다.
INTERNAL_MESSAGE = "서버가 요청을 처리하지 못했다"

# 추적 식별자와 기록에 남길 문구를 담는 ASGI scope 의 키. 미들웨어와 예외 핸들러가 이것으로 만나,
# 헤더와 봉투가 같은 값을 쓰고 실패 하나가 한 줄만 남는다. 남의 키와 부딪히지 않게 패키지 이름을
# 앞에 둔다.
_REQUEST_ID_KEY = "widget_admin.request_id"
_FAILURE_KEY = "widget_admin.failure_detail"


# StrEnum 인 이유는 생성 클라이언트가 이름 있는 타입을 받기 위해서다. 값이 늘면 계약 파일이
# 바뀌므로 어휘를 늘리는 것은 계약 변경이다.
class ErrorCode(StrEnum):
    """에러 봉투의 어휘. 표 안의 상태 코드와 1:1 이다."""

    UNAUTHORIZED = "unauthorized"
    FORBIDDEN = "forbidden"
    INVALID_REQUEST = "invalid_request"
    NOT_FOUND = "not_found"
    CONFLICT = "conflict"
    SERVICE_UNAVAILABLE = "service_unavailable"
    PORTAL_UNAVAILABLE = "portal_unavailable"
    INTERNAL_ERROR = "internal_error"


# StrEnum 인 이유는 에러 코드와 같다. 이름 열한 개는 계약에 고르는 값의 목록으로 박히므로 늘리거나
# 바꾸는 것은 계약 변경이다. 화면은 모르는 이름을 받으면 요청 실패의 글을 보인다. 값의 뜻은 명세
# portal-admin "저장할 때의 검사"의 표가 원천이고, `out_of_range` 와 `unknown_login_server` 와
# `in_use` 는 명세 portal-login-admin 의 것이다.
class Reason(StrEnum):
    """거절 한 줄의 까닭 이름."""

    REQUIRED = "required"
    BAD_FORMAT = "bad_format"
    TOO_LONG = "too_long"
    MALFORMED = "malformed"
    NOT_URL = "not_url"
    URL_USERINFO = "url_userinfo"
    NAME_TAKEN = "name_taken"
    ISSUER_TAKEN = "issuer_taken"
    OUT_OF_RANGE = "out_of_range"
    UNKNOWN_LOGIN_SERVER = "unknown_login_server"
    IN_USE = "in_use"


# `reason` 과 `site` 에 기본값을 두지 않는 까닭은 봉투의 `violations` 와 같다. 기본값이 있으면
# 스키마의 required 에서 빠져 서버는 언제나 싣는데 생성 클라이언트는 선택 필드로 받는다. `message`
# 는 사람이 읽는 영어 한 줄이고 화면은 읽지 않는다. 화면에 보일 문장은 화면이 든다.
class Violation(BaseModel):
    """거절 한 줄. field 는 `body.login_url` 처럼 점으로 이은 경로 문자열이다."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    field: str
    message: str
    reason: Reason
    site: str | None


# violations 에 기본값을 두지 않는 이유는 그것이 곧 스키마의 required 에서 빠지는 것이라, 서버는
# 언제나 넷을 싣는데 생성 클라이언트는 선택 필드로 받게 되기 때문이다. 봉투를 만드는 자리가 한
# 곳이라 비용이 없다. request_id 가 본문에 있는 것은 성공 응답을 감싸지 않기로 한 결과다. 성공
# 쪽에서는 그 값이 헤더로만 나간다.
class ErrorEnvelope(BaseModel):
    """에러 응답의 모양. 성공 응답은 이것으로 감싸지 않는다."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    code: ErrorCode
    message: str
    violations: tuple[Violation, ...]
    request_id: str


class _ErrorDetail(BaseModel):
    """FastAPI 검증 오류 하나에서 읽는 것. 나머지 필드는 봉투에 싣지 않는다.

    pydantic 으로 다시 읽는 이유는 `RequestValidationError.errors()` 의 항목이 느슨한 타입이라
    손으로 좁히면 그 자리가 곧 타입 우회가 되기 때문이다.
    """

    model_config = ConfigDict(extra="ignore", frozen=True)

    loc: tuple[str | int, ...] = ()
    msg: str = ""


_DETAILS = TypeAdapter[tuple[_ErrorDetail, ...]](tuple[_ErrorDetail, ...])


class RejectedValues(Exception):
    """저장하려는 값이 어긋났다. 어긋난 칸마다의 까닭을 모아 422 로 낸다."""

    def __init__(self, violations: Sequence[Violation]) -> None:
        super().__init__()
        self.violations = tuple(violations)


# 암호화를 맡기지 못한 까닭의 종류. 서버 기록에는 이 낱말만 남고 주소와 받은 글은 남지 않는다.
PortalFailureKind = Literal["no_address", "timeout", "unreachable", "bad_status", "bad_answer"]


class PortalUnavailable(Exception):
    """위젯 테스트 페이지의 서버에서 쓸 수 있는 답을 얻지 못해 저장할 수 없다. 502 로 낸다."""

    def __init__(self, kind: PortalFailureKind) -> None:
        super().__init__(kind)
        self.kind = kind


@dataclass(frozen=True)
class _Failure:
    """예외 하나가 밖에서 어떻게 보이는가. 상태 코드와 문구와 형식 오류와 헤더가 한 항목이다.

    헤더가 여기 있는 이유는 상태 코드가 요구하는 헤더가 있기 때문이다. 405 의 `Allow` 는 라우터가
    예외에 붙여 주는데, 봉투를 새 응답으로 만들면서 버리면 RFC 9110 이 요구하는 것을 잃는다.
    """

    status: int
    message: str
    violations: tuple[Violation, ...] = ()
    headers: Mapping[str, str] | None = None


_CODE_BY_STATUS = {
    401: ErrorCode.UNAUTHORIZED,
    403: ErrorCode.FORBIDDEN,
    404: ErrorCode.NOT_FOUND,
    409: ErrorCode.CONFLICT,
    422: ErrorCode.INVALID_REQUEST,
    500: ErrorCode.INTERNAL_ERROR,
    502: ErrorCode.PORTAL_UNAVAILABLE,
    503: ErrorCode.SERVICE_UNAVAILABLE,
}


def failure_for(error: Exception) -> _Failure:
    """예외를 상태 코드와 문구로 옮기는 표. 이 함수가 그 표의 유일한 자리다.

    라우트는 상태 코드를 스스로 정하지 않는다. 없는 것은 라우트가 `HTTPException(404)` 로 말하고
    그것이 첫 갈래로 들어온다. 라우터가 내는 404(경로 없음)와 405(메서드 불일치)도 같은 갈래다. 404
    는 어디서 났든 고정 문구 하나다. 그 밖의 예외는 500 이고 문구는 고정이다. 원인은 기록에만 간다.
    """
    match error:
        case StarletteHTTPException():
            status = error.status_code
            message = NOT_FOUND_MESSAGE if status == 404 else str(error.detail)
            return _Failure(status=status, message=message, headers=error.headers)
        case RequestValidationError():
            return _Failure(
                status=422, message=INVALID_REQUEST_MESSAGE, violations=_violations(error)
            )
        case RejectedValues():
            return _Failure(
                status=422, message=INVALID_REQUEST_MESSAGE, violations=error.violations
            )
        case PortalUnavailable():
            return _Failure(status=502, message=PORTAL_UNAVAILABLE_MESSAGE)
        case _:
            return _Failure(status=500, message=INTERNAL_MESSAGE)


# 라우트가 계약에 적는 에러의 설명. 상태 코드마다 하나이고 계약의 설명이 이 글이다. 422 를 적지
# 않으면 FastAPI 가 제 모양(`HTTPValidationError`)을 붙여 계약이 봉투가 아닌 것을 약속한다.
_DESCRIPTIONS = {
    401: UNAUTHORIZED_MESSAGE,
    403: FORBIDDEN_MESSAGE,
    404: NOT_FOUND_MESSAGE,
    409: CONFLICT_MESSAGE,
    422: INVALID_REQUEST_MESSAGE,
    500: INTERNAL_MESSAGE,
    502: PORTAL_UNAVAILABLE_MESSAGE,
    503: UNAVAILABLE_MESSAGE,
}


def documented_errors(
    *statuses: int, headers: Mapping[int, Mapping[str, object]] | None = None
) -> dict[int | str, dict[str, object]]:
    """라우트의 `responses=` 에 넣을 에러 문서. 상태 코드마다 봉투 스키마와 설명을 단다.

    `headers` 는 상태 코드가 요구하는 머리를 문서에 더한다(갱신의 401 이 싣는 `Set-Cookie`).
    """
    extra = headers or {}
    return {
        status: {
            "model": ErrorEnvelope,
            "description": _DESCRIPTIONS[status],
            **({"headers": dict(extra[status])} if status in extra else {}),
        }
        for status in statuses
    }


def _code_for(status: int) -> ErrorCode:
    found = _CODE_BY_STATUS.get(status)
    if found is not None:
        return found
    return ErrorCode.INTERNAL_ERROR if status >= 500 else ErrorCode.INVALID_REQUEST


def _violations(error: RequestValidationError) -> tuple[Violation, ...]:
    details = _DETAILS.validate_python(error.errors())
    return tuple(
        Violation(
            field=".".join(str(part) for part in detail.loc),
            message=detail.msg,
            reason=Reason.MALFORMED,
            site=None,
        )
        for detail in details
    )


def request_id_of(request: Request) -> str:
    """미들웨어가 심은 추적 식별자.

    `AssignRequestId` 가 최외곽이라 지금은 언제나 심겨 있다. 그래도 갈래가 있는 것은 scope 에서 읽은
    값이 문자열인지 타입이 모르기 때문이고, 빈 값을 봉투에 실으면 상관 키가 거짓이 되기 때문이다.
    """
    found = request.scope.get(_REQUEST_ID_KEY)
    return found if isinstance(found, str) else _new_request_id()


def remember_failure(request: Request, detail: str) -> None:
    """이 요청이 왜 실패했는지 기록에 남길 문구를 적어 둔다(명령).

    실제 기록은 응답이 나갈 때 `AssignRequestId` 가 한 번 한다. 적어 두는 것과 기록하는 것을 가른
    이유는 실패 하나가 두 줄이 되지 않게 하기 위해서다.
    """
    request.scope[_FAILURE_KEY] = detail


def error_envelope(
    request: Request,
    *,
    status: int,
    message: str,
    violations: Sequence[Violation] = (),
    headers: Mapping[str, str] | None = None,
) -> JSONResponse:
    """에러 봉투 하나(질의). 기록하지 않는다. 405 의 `Allow` 같은 상태 코드가 요구하는 헤더를
    받는다."""
    envelope = ErrorEnvelope(
        code=_code_for(status),
        message=message,
        violations=tuple(violations),
        request_id=request_id_of(request),
    )
    return JSONResponse(
        status_code=status, content=envelope.model_dump(mode="json"), headers=headers
    )


class AssignRequestId(BaseHTTPMiddleware):
    """추적 식별자를 심고 응답에 실어 보내며, 실패 하나를 서버 기록에 한 줄 남긴다.

    이 미들웨어가 앱에 거는 것 가운데 가장 바깥인 이유는 모든 응답이 같은 식별자를 들어야 하기
    때문이다. 기록에 경로도 사이트 이름도 적지 않는다. 이 한 줄은 실패 하나의 상관 키다. 핸들러가
    놓친 예외를 봉투로 바꾸는 일은 여기가 아니라 `CatchUnexpected` 다. 둘이 한 미들웨어면 그 변환이
    머리를 다는 미들웨어보다 바깥에 서서 예기치 않은 500 에 머리가 붙지 않는다.
    """

    def __init__(self, app: ASGIApp, *, stderr: TextIO) -> None:
        super().__init__(app)
        self._stderr = stderr

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        request_id = _new_request_id()
        request.scope[_REQUEST_ID_KEY] = request_id
        response = await call_next(request)
        response.headers[REQUEST_ID_HEADER] = request_id
        if response.status_code >= 400:
            detail = _failure_detail(request)
            status = response.status_code
            self._stderr.write(f"요청 실패: request_id={request_id} status={status} {detail}\n")
        return response


class CatchUnexpected(BaseHTTPMiddleware):
    """핸들러가 놓친 예외를 봉투로 바꿔 답한다.

    등록된 예외 핸들러는 라우터 쪽에서 도는데, 거기 걸리지 않은 예외는 여기까지 올라온다. 잡지
    않으면 봉투가 아닌 기본 500 이 나가고 추적 식별자도 없다. 자리는 머리를 다는 미들웨어의
    안쪽이다. 여기서도 `failure_for()` 를 지나는 이유는 표가 한 곳이어야 하기 때문이다.
    """

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        try:
            return await call_next(request)
        except Exception as error:
            return _answered(request, error)


def install_error_handlers(app: FastAPI) -> None:
    """예외를 상태 코드로 옮기는 표를 앱에 건다. 라우트가 각자 거는 자리를 두지 않는다."""

    async def handle(request: Request, error: Exception) -> Response:
        return _answered(request, error)

    app.add_exception_handler(StarletteHTTPException, handle)
    app.add_exception_handler(RequestValidationError, handle)
    app.add_exception_handler(RejectedValues, handle)
    app.add_exception_handler(PortalUnavailable, handle)


def _answered(request: Request, error: Exception) -> JSONResponse:
    """예외 하나를 표에 넣어 봉투로 답하고 기록할 문구를 적어 둔다. 핸들러와 미들웨어가 같이
    쓴다."""
    failure = failure_for(error)
    remember_failure(request, _detail_of(error, failure))
    return error_envelope(
        request,
        status=failure.status,
        message=failure.message,
        violations=failure.violations,
        headers=failure.headers,
    )


def _failure_detail(request: Request) -> str:
    """기록에 남길 문구(질의). 적어 둔 것이 없으면 상태 코드만 남는다."""
    found = request.scope.get(_FAILURE_KEY)
    return found if isinstance(found, str) else ""


def _detail_of(error: Exception, failure: _Failure) -> str:
    """서버 기록에만 가는 문구(질의). 밖으로 나가는 `message` 와 가른 이유는 예기치 않은 실패의
    원인을 운영자는 봐야 하고 클라이언트는 보면 안 되기 때문이다.

    형식 오류는 위치와 문구만 싣는다. 검증 오류의 문자열은 받은 값을 되울리기 때문이다. 그 밖의
    예외는 글을 싣지 않고 원인 사슬의 클래스 이름만 싣는다. 드라이버와 서버가 낸 글에는 질의 문장과
    주소의 조각이 섞일 수 있고, 여러 줄이라 실패 하나가 기록 한 줄이라는 약속도 깬다.
    """
    name = type(error).__name__
    if failure.violations:
        return f"{name}: " + "; ".join(f"{v.field}: {v.message}" for v in failure.violations)
    if isinstance(error, StarletteHTTPException):
        # 코드가 `from` 으로 일부러 이은 원인만 클래스 이름으로 덧붙인다(글은 싣지 않는다).
        causes = _chain(error.__cause__) if error.__cause__ is not None else []
        return " <- ".join([f"{name}: {error.detail}", *(type(item).__name__ for item in causes)])
    if isinstance(error, PortalUnavailable):
        return f"{name}: {error.kind}"
    return " <- ".join(type(item).__name__ for item in _chain(error))


def _chain(error: BaseException) -> list[BaseException]:
    """예외와 그 원인들(질의). 감싼 예외 안의 드라이버 예외까지 따라간다."""
    seen: list[BaseException] = []
    current: BaseException | None = error
    while current is not None and all(current is not item for item in seen):
        seen.append(current)
        current = current.__cause__ or current.__context__
    return seen


def _new_request_id() -> str:
    """요청 하나의 상관 키다. 위젯 설정의 어느 값과도 관계가 없다."""
    return uuid4().hex
