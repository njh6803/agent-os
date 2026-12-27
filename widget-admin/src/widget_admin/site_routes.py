"""운영자용 사이트 경로 다섯(명세 portal-admin "저장 경로", ADR 0064).

목록, 하나, 등록, 고치기, 지우기이고 모두 요청마다 로그인을 확인한다. 로그인한 운영자 계정이면
누구나 읽고 쓴다. 계정의 단계는 묻지 않는다. 바꾼 기록에 남는 계정 이름은 로그인 확인이 Agent OS
에서 받은 것이고 요청이 보낸 값이 아니다.

**이름의 꼴이 틀린 사이트와 없는 사이트는 같은 404 다.** 꼴이 틀린 이름은 데이터베이스에 묻지
않는다. 고치기와 지우기는 값을 보기 전에 줄을 잠그고 저장 번호를 견주므로, 없는 사이트의 고치기는
글자 수나 주소가 어긋나 있어도 404 이고 저장 번호가 다른 고치기는 그래도 409 다. 값의 어긋남(422)은
그 뒤에 본다. 다만 요청의 형이 틀린 본문은 라우트가 돌기 전에 프레임워크가 먼저 422 `malformed` 로
낸다.
"""

# `from __future__ import annotations` 를 두지 않는다. 라우트가 라우터 안에서 만든 의존성을 주해의
# `Depends(...)` 로 가리켜서, FastAPI 가 문자열 주해를 모듈 전역에서만 풀면 그 인자를 쿼리 값으로
# 읽어 422 를 낸다(`widget_admin.operator_login` 과 같은 까닭이다).

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response

from widget_admin.errors import CONFLICT_MESSAGE, documented_errors
from widget_admin.operator_login import LoginCheck
from widget_admin.portal_check import PortalCheck, SiteToCheck
from widget_admin.settings import is_site_name
from widget_admin.site_models import Site, SiteCreate, SiteFields, SiteList, SiteUpdate
from widget_admin.site_rules import checked_fields, trimmed_name
from widget_admin.site_store import SaveNumberMismatch, SiteNotFound, SiteStore

SITES_PATH = "/sites"
_ONE_PATH = SITES_PATH + "/{name}"


def _not_found() -> HTTPException:
    return HTTPException(status_code=404)


def _to_check(site: Site) -> SiteToCheck | None:
    """위젯 테스트 페이지에 담은 사이트면 열림을 물을 값, 아니면 `None`."""
    if not site.portal_enabled or site.issuer is None or site.assurance is None:
        return None
    return SiteToCheck(
        name=site.name,
        issuer=site.issuer,
        assurance=site.assurance,
        login_server=site.login_server,
    )


async def _with_openness(portal: PortalCheck, site: Site) -> Site:
    """사이트 하나의 답에 열림을 싣는다. 담지 않은 사이트는 묻지 않고 `null` 로 둔다."""
    candidate = _to_check(site)
    if candidate is None:
        return site
    found = await portal.opennesses([candidate])
    return site.model_copy(update={"portal_openness": found[site.name]})


def sites_router(
    store: SiteStore, check: LoginCheck, portal: PortalCheck, *, prefix: str
) -> APIRouter:
    """사이트를 읽고 저장하는 다섯 경로. 운영자용 접두사 아래에 선다.

    목록과 "사이트 하나"와 등록과 고치기의 답이 위젯 테스트 페이지의 열림을 싣는다. 저장 뒤의 답도
    방금 저장한 값으로 묻는다. 묻지 못해도 저장은 되고 열림만 `unknown` 이다.
    """
    router = APIRouter(prefix=prefix)

    @router.get(
        SITES_PATH,
        operation_id="list_sites",
        response_model=SiteList,
        responses=documented_errors(401, 403, 500, 503),
        summary="사이트 목록을 답한다",
    )
    async def list_sites(account: Annotated[str, Depends(check)]) -> SiteList:
        del account
        listing = await store.listing()
        found = await portal.opennesses(listing.to_check)
        return SiteList(
            sites=[
                site.model_copy(update={"portal_openness": found.get(site.name)})
                for site in listing.sites.sites
            ]
        )

    @router.get(
        _ONE_PATH,
        operation_id="read_site",
        response_model=Site,
        responses=documented_errors(401, 403, 404, 422, 500, 503),
        summary="사이트 하나의 위젯 설정과 위젯 테스트 페이지 설정을 답한다",
    )
    async def read_site(name: str, account: Annotated[str, Depends(check)]) -> Site:
        del account
        if not is_site_name(name):
            raise _not_found()
        found = await store.read(name)
        if found is None:
            raise _not_found()
        return await _with_openness(portal, found)

    @router.post(
        SITES_PATH,
        operation_id="create_site",
        status_code=201,
        response_model=Site,
        responses=documented_errors(401, 403, 422, 500, 503),
        summary="새 사이트를 등록한다",
    )
    async def create_site(body: SiteCreate, account: Annotated[str, Depends(check)]) -> Site:
        name, name_violations = trimmed_name(body.name)
        fields = SiteFields.model_validate(body.model_dump(exclude={"name"}))
        # 이름의 어긋남도 다른 칸의 어긋남과 함께 모아 한 번에 낸다.
        created = await store.create(account, name, checked_fields(fields, name_violations))
        return await _with_openness(portal, created)

    @router.put(
        _ONE_PATH,
        operation_id="update_site",
        response_model=Site,
        responses=documented_errors(401, 403, 404, 409, 422, 500, 503),
        summary="사이트의 위젯 설정과 위젯 테스트 페이지 설정을 통째로 바꾼다",
    )
    async def update_site(
        name: str, body: SiteUpdate, account: Annotated[str, Depends(check)]
    ) -> Site:
        if not is_site_name(name):
            raise _not_found()
        fields = SiteFields.model_validate(body.model_dump(exclude={"save_number"}))
        try:
            updated = await store.update(account, name, body.save_number, checked_fields(fields))
        except SiteNotFound:
            raise _not_found() from None
        except SaveNumberMismatch:
            raise HTTPException(status_code=409, detail=CONFLICT_MESSAGE) from None
        return await _with_openness(portal, updated)

    @router.delete(
        _ONE_PATH,
        operation_id="delete_site",
        status_code=204,
        response_class=Response,
        responses=documented_errors(401, 403, 404, 409, 422, 500, 503),
        summary="사이트를 지운다. 바꾼 기록은 남는다",
    )
    async def delete_site(
        name: str,
        save_number: Annotated[str, Query()],
        account: Annotated[str, Depends(check)],
    ) -> Response:
        if not is_site_name(name):
            raise _not_found()
        try:
            await store.delete(account, name, save_number)
        except SiteNotFound:
            raise _not_found() from None
        except SaveNumberMismatch:
            raise HTTPException(status_code=409, detail=CONFLICT_MESSAGE) from None
        return Response(status_code=204)

    return router
