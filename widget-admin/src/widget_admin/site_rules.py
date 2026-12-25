"""저장할 때의 검사와 공백 자르기, 바뀐 항목 가르기(명세 portal-admin "저장할 때의 검사", "사이트
하나의 화면과 칸"의 표).

데이터베이스를 읽지 않는 순수한 검사만 든다. 이름이 이미 있는지와 발급자가 겹치는지는 다른 사이트의
줄을 보는 검사라 `site_store` 가 같은 트랜잭션 안에서 본다.

**첫 어긋남에서 멈추지 않고 모두 모은다.** 칸 하나에는 까닭 하나다(꼴, 글자 수 차례로 본다).
어긋난 값 자체는 거절 한 줄에 싣지 않는다. `message` 는 사람이 읽는 영어 한 줄이고 화면에 보일
문장은 화면이 든다.

**글 칸은 앞뒤 공백을 자르고, 잘라서 빈 글이면 비운 것으로 저장한다.** 고지 전문은 줄바꿈을 `\\n`
으로 고르게 한 뒤 앞뒤만 자르고 문단 사이의 빈 줄은 둔다. 위젯 테스트 페이지에 담지 않는 사이트의
발급자와 신원 확인 방식과 보고서 링크는 보낸 값과 상관없이 지운다. 로그인 서버는 그런 사이트와
신원 확인 방식이 익명인 사이트에서 지운다. 그 이름의 항목이 있는지는 다른 표를 보는 검사라
`site_store` 가 본다.
"""

from __future__ import annotations

from dataclasses import dataclass

from widget_admin.address import url_problem
from widget_admin.errors import Reason, Violation
from widget_admin.settings import Assurance, is_site_name
from widget_admin.site_models import SiteFields

BODY = "body"
EXAMPLE_QUESTIONS_MAX_COUNT = 4
EXAMPLE_QUESTION_MAX_LENGTH = 100

# 한 줄인 글 칸과 글자 수 상한. 값이 없어도 되는 칸이다(에이전트와 발급자는 아래에서 따로 본다).
_LINES = {
    "heading": 60,
    "intro": 200,
    "placeholder": 100,
    "notice_summary": 200,
    "login_label": 40,
    "tab_title": 100,
}
_AGENT_MAX_LENGTH = 100
_ISSUER_MAX_LENGTH = 500
_NOTICE_FULL_MAX_LENGTH = 4000
# 주소인 칸 넷. 보고서 링크는 위젯 테스트 페이지에 담을 때만 본다.
_URLS = ("contact_url", "login_url", "logout_url")
_REPORT_URL = "report_url"

_MESSAGES = {
    Reason.REQUIRED: "value is required",
    Reason.BAD_FORMAT: "value has the wrong format",
    Reason.TOO_LONG: "value is too long",
    Reason.NOT_URL: "value is not an acceptable address",
    Reason.URL_USERINFO: "address must not contain a user name or password",
    Reason.NAME_TAKEN: "site name is already taken",
    Reason.ISSUER_TAKEN: "issuer is used by another site",
    Reason.UNKNOWN_LOGIN_SERVER: "no login server has this name",
}


@dataclass(frozen=True)
class Checked:
    """검사를 지난 값(공백을 자른)과 모은 어긋남. 어긋남이 있으면 값은 쓰지 않는다."""

    fields: SiteFields
    violations: tuple[Violation, ...]


def violation(field: str, reason: Reason, *, site: str | None = None) -> Violation:
    """거절 한 줄. `field` 는 `body.` 를 뺀 이름이다. 값은 싣지 않는다."""
    return Violation(field=f"{BODY}.{field}", message=_MESSAGES[reason], reason=reason, site=site)


def _one_line(value: str | None) -> str | None:
    """앞뒤 공백을 자르고 빈 글이면 `None` 이다(질의)."""
    if value is None:
        return None
    stripped = value.strip()
    return stripped or None


def has_break(value: str) -> bool:
    return len(value.splitlines()) > 1


def unstorable(value: str) -> bool:
    """데이터베이스의 글 칸이 받지 못하는 글인가(질의). NUL 문자와, UTF-8 로 쓸 수 없는 짝 없는
    surrogate 가 그렇다. 쓰기까지 가면 500 이 된다."""
    if "\x00" in value:
        return True
    try:
        value.encode("utf-8")
    except UnicodeEncodeError:
        return True
    return False


def _line(
    name: str, value: str | None, *, limit: int, required: bool, found: list[Violation]
) -> str | None:
    """한 줄인 글 칸 하나를 자르고 본다. 까닭은 꼴, 글자 수 차례로 하나만 낸다."""
    text = _one_line(value)
    if text is None:
        if required:
            found.append(violation(name, Reason.REQUIRED))
        return None
    if has_break(text) or unstorable(text):
        found.append(violation(name, Reason.BAD_FORMAT))
    elif len(text) > limit:
        found.append(violation(name, Reason.TOO_LONG))
    return text


def _address(name: str, value: str | None, found: list[Violation]) -> str | None:
    text = _one_line(value)
    if text is None:
        return None
    problem = url_problem(text)
    if problem is not None:
        found.append(violation(name, problem))
    return text


def _notice_full(value: str | None, *, required: bool, found: list[Violation]) -> str | None:
    """줄바꿈을 고르게 하고 앞뒤만 자른다. 문단 사이의 빈 줄은 둔다."""
    if value is None:
        text = None
    else:
        text = (value.replace("\r\n", "\n").replace("\r", "\n").strip()) or None
    if text is None:
        if required:
            found.append(violation("notice_full", Reason.REQUIRED))
        return None
    if unstorable(text):
        found.append(violation("notice_full", Reason.BAD_FORMAT))
    elif len(text) > _NOTICE_FULL_MAX_LENGTH:
        found.append(violation("notice_full", Reason.TOO_LONG))
    return text


def _questions(values: list[str], found: list[Violation]) -> list[str]:
    """예시 질문. 줄마다 자르고 빈 줄은 뺀다. 순번은 보낸 목록에서 0부터 센다."""
    kept: list[str] = []
    for index, value in enumerate(values):
        text = _one_line(value)
        if text is None:
            continue
        kept.append(text)
        if has_break(text) or unstorable(text):
            found.append(violation(f"example_questions.{index}", Reason.BAD_FORMAT))
        elif len(text) > EXAMPLE_QUESTION_MAX_LENGTH:
            found.append(violation(f"example_questions.{index}", Reason.TOO_LONG))
    if len(kept) > EXAMPLE_QUESTIONS_MAX_COUNT:
        found.append(violation("example_questions", Reason.TOO_LONG))
    return kept


def trimmed_name(value: str) -> tuple[str, list[Violation]]:
    """등록할 사이트 이름을 자르고 본다. 이름은 한 줄이고 표의 꼴을 따른다."""
    found: list[Violation] = []
    text = value.strip()
    if not text:
        found.append(violation("name", Reason.REQUIRED))
    elif not is_site_name(text):
        found.append(violation("name", Reason.BAD_FORMAT))
    return text, found


def checked_fields(fields: SiteFields, extra: list[Violation] | None = None) -> Checked:
    """칸을 자르고 데이터베이스를 읽지 않는 검사를 모두 돌린다. `extra` 는 먼저 모은 어긋남이다."""
    found: list[Violation] = list(extra or [])
    portal = fields.portal_enabled
    texts = {
        name: _line(name, getattr(fields, name), limit=limit, required=False, found=found)
        for name, limit in _LINES.items()
    }
    agent = _line("agent", fields.agent, limit=_AGENT_MAX_LENGTH, required=True, found=found)
    addresses = {name: _address(name, getattr(fields, name), found) for name in _URLS}
    notice_full = _notice_full(fields.notice_full, required=portal, found=found)
    questions = _questions(fields.example_questions, found)
    issuer: str | None = None
    report_url: str | None = None
    assurance = None
    login_server: str | None = None
    if portal:
        issuer = _line(
            "issuer", fields.issuer, limit=_ISSUER_MAX_LENGTH, required=True, found=found
        )
        assurance = fields.assurance
        if assurance is None:
            found.append(violation("assurance", Reason.REQUIRED))
        report_url = _address(_REPORT_URL, fields.report_url, found)
        if assurance in (Assurance.LOGIN, Assurance.BOTH):
            login_server = _one_line(fields.login_server)
    cleaned = fields.model_copy(
        update={
            **texts,
            **addresses,
            "agent": agent,
            "notice_full": notice_full,
            "example_questions": questions,
            "issuer": issuer,
            "assurance": assurance,
            "login_server": login_server,
            "report_url": report_url,
        }
    )
    return Checked(fields=cleaned, violations=tuple(found))
