"""로그인 서버 항목의 요청과 답의 모양(명세 portal-login-admin "항목의 칸", "계약에 느는 것").

계약 파일의 컴포넌트가 되므로 모델의 독스트링은 한 줄이다. 값의 어긋남은 `login_server_rules` 가
보고, 여기서는 형과 고르는 값만 본다. 빠진 칸을 기본값으로 메우지 않는다.
"""

# `from __future__ import annotations` 를 두지 않는다. pydantic 이 주해를 곧바로 읽는다.

from datetime import datetime
from enum import StrEnum

from pydantic import BaseModel, ConfigDict, Field, StrictInt

from widget_admin.portal_check import AddressTemplates


class LoginMethod(StrEnum):
    """로그인 방식."""

    OIDC = "oidc"


class ClientAuth(StrEnum):
    """비밀 값을 로그인 서버에 보내는 방법."""

    BASIC = "basic"
    POST = "post"


class SessionKind(StrEnum):
    """로그인을 유지하는 시간의 기준."""

    FIXED = "fixed"
    ID_TOKEN = "id_token"


class LoginServerLogout(StrEnum):
    """로그아웃 방식."""

    LOCAL = "local"
    LOGIN_SERVER = "login_server"


class SecretState(StrEnum):
    """저장한 비밀 값의 상태."""

    SET = "set"
    MUST_REENTER = "must_reenter"
    UNKNOWN = "unknown"


# `session_minutes` 를 `StrictInt` 로 두는 까닭은 `"480"` 이나 `true` 가 수로 바뀌어 저장되지 않게
# 하려는 것이다. 비밀 값의 원래 값이 검증 오류의 글에 되울리지 않게 `hide_input_in_errors` 를 켠다.
class LoginServerFields(BaseModel):
    """로그인 서버 항목에서 다시 읽을 수 있는 칸."""

    model_config = ConfigDict(extra="forbid", frozen=True, hide_input_in_errors=True)

    name: str
    method: LoginMethod
    issuer: str
    client_id: str
    client_auth: ClientAuth
    subject_claim: str
    scopes: list[str]
    session: SessionKind
    session_minutes: StrictInt | None
    logout: LoginServerLogout


class LoginServerCreate(LoginServerFields):
    """로그인 서버를 등록하는 요청."""

    client_secret: str | None = Field(repr=False)


class LoginServerUpdate(LoginServerCreate):
    """로그인 서버를 고치는 요청."""

    save_number: str


class LoginServer(LoginServerFields):
    """로그인 서버 항목 하나."""

    secret_state: SecretState
    sites: list[str]
    save_number: str
    last_changed_at: datetime | None
    last_changed_by: str | None


class LoginServerAddresses(AddressTemplates):
    """회사에 등록할 주소의 틀과, 사이트가 그 주소를 받는지의 표시."""

    accepted_by_sites: bool


class LoginServerList(BaseModel):
    """로그인 서버의 목록."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    login_servers: list[LoginServer]
    addresses: LoginServerAddresses | None


class LoginServerDetail(BaseModel):
    """로그인 서버 항목 하나의 답."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    login_server: LoginServer
    addresses: LoginServerAddresses | None
