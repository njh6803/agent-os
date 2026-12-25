"""운영자용 사이트 경로의 요청과 답의 모양, 비어 있는 고르는 칸의 기본값(ADR 0064, 명세
portal-admin "저장 경로").

계약 파일(`widget-admin/openapi.json`)의 스키마가 여기서 나온다. 모델의 독스트링은 한 줄로 쓰고
논증은 `#` 주석에 둔다. pydantic 이 그것을 스키마의 `description` 으로 그대로 싣기 때문이다.

**칸의 이름이 표의 칸 이름과 같다.** 요청, 답, 바꾼 기록의 항목 이름이 모두 같은 글자라서 저장과
견주기와 기록이 칸 목록 하나(`SiteFields.model_fields`)를 따른다.

**요청 스키마는 형만 본다.** 글이나 `null`, 참거짓, 목록, 고르는 값이다. 글자 수와 꼴과 주소와
겹침은 라우트가 모두 모아 본다. 요청 스키마에 상한이나 꼴을 걸면 라우트가 돌기 전에 프레임워크가
어긋난 칸 하나만 422 로 내 "모두 모아 낸다" 가 깨진다. 고르는 값이 목록 밖이면 형이 틀린 것과 같은
까닭(`malformed`)으로 온다.

**고르는 칸은 요청에서 비울 수 없다.** 화면은 늘 하나를 골라 보낸다. 표에는 비어 있는 줄이 있을 수
있지만(psql 로 넣은 줄), 그 줄도 운영자용 답에서는 위젯이 그 칸이 비었을 때 쓰는 기본값으로 채워
나가므로 화면이 받는 값에도 보내는 값에도 빈 고르는 칸이 없다. 처음 밝기(`mode`)만 비운 것이
"기기 설정을 따른다" 라는 고르는 값이라 비울 수 있다.
"""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict

from widget_admin.portal_check import PortalOpenness
from widget_admin.settings import (
    Assurance,
    ExampleQuestionsStyle,
    ExpiryNoticeStyle,
    LoginPromptStyle,
    LogoutMethod,
    Mode,
    NoticeFullStyle,
    Theme,
)

# 위젯이 그 칸이 비었을 때 쓰는 기본값(`web/apps/widget/lib/resolve.ts`, `web/packages/ui` 의
# `DEFAULT_THEME`, `web/packages/widget-ui` 의 `DEFAULT_EXAMPLE_STYLE`). 운영자용 답이 표의 빈
# 고르는 칸을 이 값으로 채우고, 서버는 바뀐 항목을 이 값으로 견준다.
DEFAULT_THEME = Theme.NOKCHEONG
DEFAULT_LOGOUT_METHOD = LogoutMethod.BACKGROUND
DEFAULT_EXPIRY_NOTICE_STYLE = ExpiryNoticeStyle.CARD
DEFAULT_LOGIN_PROMPT_STYLE = LoginPromptStyle.CARD
DEFAULT_NOTICE_FULL_STYLE = NoticeFullStyle.INLINE
DEFAULT_EXAMPLE_QUESTIONS_STYLE = ExampleQuestionsStyle.LIST


class SiteFields(BaseModel):
    """사이트의 위젯 설정과 위젯 테스트 페이지 설정. 등록과 고치기가 같은 칸을 통째로 보낸다."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    agent: str | None
    heading: str | None
    intro: str | None
    theme: Theme
    mode: Mode | None
    placeholder: str | None
    notice_summary: str | None
    notice_full: str | None
    login_url: str | None
    login_label: str | None
    logout_url: str | None
    logout_method: LogoutMethod
    expiry_notice_style: ExpiryNoticeStyle
    tab_title: str | None
    contact_url: str | None
    example_questions: list[str]
    example_questions_style: ExampleQuestionsStyle
    hide_mode_switch: bool
    login_prompt_style: LoginPromptStyle
    notice_full_style: NoticeFullStyle
    portal_enabled: bool
    issuer: str | None
    assurance: Assurance | None
    login_server: str | None
    report_url: str | None


# 이름은 등록할 때만 받고 그 뒤에는 고치지 못한다. 고치기는 경로의 이름이 사이트를 가린다.
class SiteCreate(SiteFields):
    """사이트 등록의 요청. 이름과 모든 칸을 보낸다."""

    name: str


# 저장 번호는 화면이 읽은 것을 뜻을 읽지 않고 되돌려 보낸다. 글자로 두는 까닭은 서버가 그 수의
# 꼴(지금은 데이터베이스 전체에서 오르는 수)을 계약을 바꾸지 않고 고를 수 있게 하려는 것이다.
class SiteUpdate(SiteFields):
    """사이트 고치기의 요청. 모든 칸과 화면이 읽은 저장 번호를 보낸다."""

    save_number: str


class Site(SiteFields):
    """사이트 하나. 모든 칸과 저장 번호와 마지막으로 바꾼 때와 계정과 열림이다."""

    name: str
    save_number: str
    last_changed_at: datetime | None
    last_changed_by: str | None
    # 위젯 테스트 페이지에 담지 않은 사이트는 열림을 묻지 않으므로 `null` 이다. 저장 요청에는 싣지
    # 않는 칸이라 `SiteFields` 가 아니라 이 답에만 있다.
    portal_openness: PortalOpenness | None


class SiteSummary(BaseModel):
    """사이트 목록의 줄 하나."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    name: str
    heading: str | None
    agent: str | None
    portal_enabled: bool
    # 닫힌 사이트를 알리는 목록의 알림이 "발급자 <값>이 사이트 파일에 없다"를 적는 데 쓴다.
    # 사이트 하나의 답과 같이 저장된 값 그대로이고, 담지 않은 사이트는 저장 경로가 비워 `null` 이다.
    issuer: str | None
    assurance: Assurance | None
    last_changed_at: datetime | None
    last_changed_by: str | None
    portal_openness: PortalOpenness | None


class SiteList(BaseModel):
    """사이트 목록. 마지막으로 바꾼 때가 가까운 차례이고 쪽을 나누지 않는다."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    sites: list[SiteSummary]
