"""위젯 테스트 페이지 서버가 부르는 안쪽 길 `GET /internal/portal-settings`(명세 portal-admin "저장
경로", ADR 0064).

위젯 테스트 페이지에 담은 사이트(`portal_enabled` 가 참인 줄)마다 사이트 이름, 발급자, 신원 확인
방식, 보고서 링크, 위젯의 이름만 싣는다. 담지 않은 사이트와 바꾼 기록과 저장 번호와 다른 칸은 싣지
않는다. 질의는 칸을 이름으로 골라 읽고 `SELECT *` 를 쓰지 않는다. 요청마다 데이터베이스에서 읽고
기억하지 않는다.

**로그인을 보지 않는다.** 이 길은 위젯 테스트 페이지 서버가 부르고 브라우저가 부르지 않는다. 막는
것은 요청 출처 검사다(`widget_admin.origin.CheckOrigin`, `from_browser=False`). `Sec-Fetch-Site` 나
`Origin` 이 하나라도 있는 요청은 `same-origin` 이어도 403 이다.

**담은 사이트의 발급자와 신원 확인 방식은 비어 있지 않다.** 표의 `sites_portal_check` 가 담은 줄에는
둘이 모두 있음을(NULL 이 아님을), `sites_issuer_check` 가 발급자가 빈 글자가 아님을,
`sites_assurance_check` 가 신원 확인 방식이 세 값 중 하나임을 보장한다. 그래서 답의 두 칸은 비어
있을 수 없고, 읽은 줄이 그 규칙을 어기면 모델 검증이 예외를 던져 500 이 된다.
"""

from fastapi import APIRouter, Response
from pydantic import BaseModel, ConfigDict
from sqlalchemy import text

from widget_admin.database import WidgetAdminDatabase
from widget_admin.errors import documented_errors
from widget_admin.settings import Assurance

INTERNAL_PREFIX = "/internal"
PORTAL_SETTINGS_PATH = "/portal-settings"

# 사이트 이름 차례를 `C` 정렬로 정한다. 언어 설정의 정렬이면 차례가 데이터베이스마다 달라진다.
_PORTAL_SITES = text(
    "SELECT name, issuer, assurance, report_url, heading FROM sites "
    'WHERE portal_enabled ORDER BY name COLLATE "C"'
)


class PortalSite(BaseModel):
    """위젯 테스트 페이지에 담은 사이트 하나. 사이트 이름과 신원 확인에 필요한 칸만 싣는다."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    name: str
    issuer: str
    assurance: Assurance
    report_url: str | None
    widget_name: str


class PortalSettings(BaseModel):
    """위젯 테스트 페이지에 담은 사이트의 목록. 사이트 이름의 오름차순이다."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    sites: list[PortalSite]


async def read_portal_settings(database: WidgetAdminDatabase) -> PortalSettings:
    """담은 사이트를 읽는다(질의). 위젯의 이름이 비었으면 빈 글자로 싣는다."""
    async with database.reading() as connection:
        rows = (await connection.execute(_PORTAL_SITES)).mappings().all()
    return PortalSettings(
        sites=[
            PortalSite(
                name=row["name"],
                issuer=row["issuer"],
                assurance=Assurance(row["assurance"]),
                report_url=row["report_url"],
                widget_name=row["heading"] or "",
            )
            for row in rows
        ]
    )


def portal_settings_router(database: WidgetAdminDatabase) -> APIRouter:
    """안쪽 길의 경로 하나. 로그인 확인을 걸지 않는다."""
    router = APIRouter(prefix=INTERNAL_PREFIX)

    @router.get(
        PORTAL_SETTINGS_PATH,
        operation_id="read_portal_settings",
        response_model=PortalSettings,
        responses=documented_errors(403, 500),
        summary="위젯 테스트 페이지에 담은 사이트의 설정을 답한다",
    )
    async def read_portal_settings_route(response: Response) -> PortalSettings:
        # 요청마다 읽고 기억하지 않으므로 중간에서도 저장하지 않게 한다.
        response.headers["Cache-Control"] = "no-store"
        return await read_portal_settings(database)

    return router
