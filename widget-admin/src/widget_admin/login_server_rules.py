"""로그인 서버를 저장할 때의 검사와 값 다듬기(명세 portal-login-admin "항목의 칸"의 두 표).

데이터베이스를 읽지 않는 순수한 검사만 든다. 이름이 이미 있는지는 저장 경로가 본다.

**첫 어긋남에서 멈추지 않고 모두 모은다.** 칸 하나에는 까닭 하나다. 어긋난 값 자체는 거절 한 줄에
싣지 않는다. 비밀 값의 거절도 마찬가지이고, 그 글은 422 의 설명과 서버 기록에 그대로 실린다.

**글 칸은 앞뒤 공백과 줄바꿈을 떼고 받는다.** 비밀 값도 같다. 발급자는 그 밖의 글자를 바꾸지 않는다.
로그인 서버가 알리는 발급자와 글자가 같아야 한다. 암호화한 글은 발급자와 클라이언트 식별자에
묶이므로 암호화를 맡길 때 보내는 값과 저장하는 값은 여기서 다듬은 같은 글자다.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from widget_admin.address import url_problem
from widget_admin.errors import Reason, Violation
from widget_admin.login_server_models import LoginServerCreate, LoginServerFields, SessionKind
from widget_admin.settings import is_site_name
from widget_admin.site_rules import BODY, has_break, unstorable

_ISSUER_MAX_LENGTH = 2000
_CLIENT_ID_MAX_LENGTH = 200
_CLIENT_SECRET_MAX_LENGTH = 2000
_SUBJECT_CLAIM_MAX_LENGTH = 100
_SCOPES_MAX_LENGTH = 1000
_SESSION_MINUTES = range(1, 43200 + 1)
_REQUIRED_SCOPE = "openid"
# OAuth 2.0 의 `VSCHAR`(RFC 6749 부록 A)와 `scope-token`(부록 A.4).
_VSCHARS = re.compile(r"[\x20-\x7e]+")
_SCOPE_TOKEN = re.compile(r"[\x21\x23-\x5b\x5d-\x7e]+")

_MESSAGES = {
    Reason.REQUIRED: "value is required",
    Reason.BAD_FORMAT: "value has the wrong format",
    Reason.TOO_LONG: "value is too long",
    Reason.NOT_URL: "value is not an acceptable address",
    Reason.URL_USERINFO: "address must not contain a user name or password",
    Reason.OUT_OF_RANGE: "value is out of range",
    Reason.NAME_TAKEN: "login server name is already taken",
}


@dataclass(frozen=True)
class CheckedLoginServer:
    """다듬은 값과 모은 어긋남. 어긋남이 있으면 값은 쓰지 않는다."""

    fields: LoginServerFields
    client_secret: str | None = field(repr=False)
    violations: tuple[Violation, ...]


def rejection(name: str, reason: Reason) -> Violation:
    """거절 한 줄. `name` 은 `body.` 를 뺀 칸 이름이다. 값은 싣지 않는다."""
    return Violation(field=f"{BODY}.{name}", message=_MESSAGES[reason], reason=reason, site=None)


def used_by(site: str) -> Violation:
    """쓰는 사이트가 있는 항목을 지우려 할 때의 거절 한 줄. 사이트마다 하나다."""
    return Violation(
        field="path.name",
        message="login server is used by a site",
        reason=Reason.IN_USE,
        site=site,
    )


def _name_problem(value: str) -> Reason | None:
    if not value:
        return Reason.REQUIRED
    return None if is_site_name(value) else Reason.BAD_FORMAT


def _issuer_problem(value: str) -> Reason | None:
    if not value:
        return Reason.REQUIRED
    if len(value) > _ISSUER_MAX_LENGTH:
        return Reason.TOO_LONG
    # 주소의 검사는 `http://localhost` 를 받지만 발급자는 `https://` 만 받고 `?` 와 `#` 뒤도 없다.
    if not value.lower().startswith("https://") or "?" in value or "#" in value:
        return Reason.NOT_URL
    return url_problem(value)


def _plain_text_problem(value: str, *, limit: int) -> Reason | None:
    """`VSCHAR` 만 드는 한 줄 글(클라이언트 식별자와 비밀 값)."""
    if not value:
        return Reason.REQUIRED
    if not _VSCHARS.fullmatch(value):
        return Reason.BAD_FORMAT
    return Reason.TOO_LONG if len(value) > limit else None


def _subject_claim_problem(value: str) -> Reason | None:
    if not value:
        return Reason.REQUIRED
    if has_break(value) or unstorable(value):
        return Reason.BAD_FORMAT
    return Reason.TOO_LONG if len(value) > _SUBJECT_CLAIM_MAX_LENGTH else None


def _scopes_problem(values: list[str]) -> Reason | None:
    """겹친 값을 뺀 목록 전체의 까닭 하나."""
    if not all(_SCOPE_TOKEN.fullmatch(value) for value in values):
        return Reason.BAD_FORMAT
    if len(" ".join(values)) > _SCOPES_MAX_LENGTH:
        return Reason.TOO_LONG
    return None if _REQUIRED_SCOPE in values else Reason.REQUIRED


def _minutes_problem(value: int | None) -> Reason | None:
    if value is None:
        return Reason.REQUIRED
    return None if value in _SESSION_MINUTES else Reason.OUT_OF_RANGE


def checked_login_server(
    request: LoginServerCreate, stored: LoginServerFields | None = None
) -> CheckedLoginServer:
    """요청의 칸을 다듬고 데이터베이스를 읽지 않는 검사를 모두 돌린다.

    `stored` 를 주면 고치기다. 그때는 다듬은 발급자와 클라이언트 식별자가 저장된 값과 같으면 비밀
    값을 `null` 로 비워도 된다. 그때 `client_secret` 은 `None` 이고 저장해 둔 글을 그대로 둔다. 둘
    가운데 하나라도 다르면 비밀 값을 꼭 넣어야 한다. 암호화한 글이 그 둘에 묶여 있어 그대로 두면
    풀리지 않기 때문이다.
    """
    name = request.name.strip()
    issuer = request.issuer.strip()
    client_id = request.client_id.strip()
    client_secret = None if request.client_secret is None else request.client_secret.strip()
    subject_claim = request.subject_claim.strip()
    # 차례는 받은 그대로 두고 같은 값은 처음 것만 남긴다.
    scopes = list(dict.fromkeys(value.strip() for value in request.scopes))
    fixed = request.session == SessionKind.FIXED
    # 로그인 서버가 정한 시각을 쓰면 길이는 요청에 있어도 지운다.
    minutes = request.session_minutes if fixed else None
    keeps_secret = (
        client_secret is None
        and stored is not None
        and (issuer, client_id) == (stored.issuer, stored.client_id)
    )
    secret_problem = (
        None
        if keeps_secret
        else _plain_text_problem(client_secret or "", limit=_CLIENT_SECRET_MAX_LENGTH)
    )
    problems = {
        "name": _name_problem(name),
        "issuer": _issuer_problem(issuer),
        "client_id": _plain_text_problem(client_id, limit=_CLIENT_ID_MAX_LENGTH),
        "client_secret": secret_problem,
        "subject_claim": _subject_claim_problem(subject_claim),
        "scopes": _scopes_problem(scopes),
        "session_minutes": _minutes_problem(minutes) if fixed else None,
    }
    fields = LoginServerFields(
        name=name,
        method=request.method,
        issuer=issuer,
        client_id=client_id,
        client_auth=request.client_auth,
        subject_claim=subject_claim,
        scopes=scopes,
        session=request.session,
        session_minutes=minutes,
        logout=request.logout,
    )
    violations = tuple(
        rejection(field_name, reason)
        for field_name, reason in problems.items()
        if reason is not None
    )
    return CheckedLoginServer(fields=fields, client_secret=client_secret, violations=violations)
