"""운영자용 로그인 서버 경로 다섯: 목록, 하나, 등록, 고치기, 지우기(ADR 0070, 명세
portal-login-admin "저장 경로", "이름 바꾸기", "지우기", "비밀 값의 상태", "등록할 주소").

**등록의 차례는 검사, 암호화, 저장이다.** 어긋난 칸이 하나라도 있으면 비밀 값을 어디에도 보내지
않는다. 암호화를 맡기는 동안은 트랜잭션을 열지 않아 데이터베이스의 줄을 잠그지 않는다. 그사이 같은
이름이 등록됐으면 저장이 `name_taken` 이 된다. 암호화한 글을 얻지 못하면 502 이고 아무것도 저장하지
않는다.

**고치기의 차례는 잠그지 않고 읽기, 검사, 맡기기, 잠그고 다시 견주기다.** 먼저 읽어 없으면 404,
저장 번호가 다르면 409 다. 검사에 어긋나면 422 이고 아무것도 맡기지 않는다. 다만 요청의 형이 틀린
본문은 라우트가 돌기 전에 프레임워크가 먼저 422 `malformed` 로 낸다. 비밀 값이 있으면 암호화를,
이름을 바꾸면 주소의 틀을 함께 맡기고 하나라도 얻지 못하면 502 이고 아무것도 저장하지 않는다.
그다음에야 트랜잭션을 열어 줄을 잠그고 저장 번호를 다시 견준 뒤 쓴다. 맡기는 동안 다른 저장이
끝났으면 409 이고(그 저장이 이름을 바꿨거나 지웠으면 404) 앞선 저장이 남는다. 지우기는 줄을 잠그고
견준 뒤 지우며, 그 항목을 쓰는 사이트가 있으면 422 `in_use` 다. 이름을 바꾸면 쓰는 사이트도 같은
트랜잭션에서 고친다(`login_server_store`).

**비밀 값의 상태와 등록할 주소는 답을 지을 때마다 위젯 테스트 페이지의 서버에 묻고 기억하지
않는다.** 묻지 못하면 상태는 `unknown` 이고 주소의 틀은 `null` 이며, 나머지 답은 그대로 낸다.
"""

# `from __future__ import annotations` 를 두지 않는다. 라우트가 라우터 안에서 만든 의존성을 주해의
# `Depends(...)` 로 가리켜서 FastAPI 가 문자열 주해를 풀지 못한다(`site_routes` 와 같은 까닭이다).

import asyncio
from collections.abc import Sequence
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response

from widget_admin.address import url_problem
from widget_admin.errors import (
    CONFLICT_MESSAGE,
    Reason,
    RejectedValues,
    Violation,
    documented_errors,
)
from widget_admin.login_server_models import (
    LoginServer,
    LoginServerAddresses,
    LoginServerCreate,
    LoginServerDetail,
    LoginServerList,
    LoginServerUpdate,
    SecretState,
)
from widget_admin.login_server_rules import CheckedLoginServer, checked_login_server, rejection
from widget_admin.login_server_store import (
    LoginServerNotFound,
    LoginServerStore,
    StoredLoginServer,
)
from widget_admin.operator_login import LoginCheck
from widget_admin.portal_check import AddressTemplates, LoginServerToCheck, PortalCheck
from widget_admin.settings import is_site_name
from widget_admin.site_store import SaveNumberMismatch

LOGIN_SERVERS_PATH = "/login-servers"
_ONE_PATH = LOGIN_SERVERS_PATH + "/{name}"
# 사이트가 주소를 받는지는 가장 긴 이름을 넣은 로그인 주소로 본다. 사이트의 주소 칸과 같은 검사다.
_LONGEST_NAME = "a" * 63


async def _answers(
    portal: PortalCheck, stored: Sequence[StoredLoginServer]
) -> tuple[list[LoginServer], LoginServerAddresses | None]:
    """항목마다의 답과 주소의 틀. 상태와 틀은 위젯 테스트 페이지의 서버에 한 번 묻는다."""
    states = await portal.login_server_states(
        [
            LoginServerToCheck(
                name=item.fields.name,
                issuer=item.fields.issuer,
                client_id=item.fields.client_id,
                client_secret_sealed=item.client_secret_sealed,
            )
            for item in stored
        ]
    )
    addresses = None
    if states is not None:
        login = states.addresses.login.replace("{name}", _LONGEST_NAME)
        addresses = LoginServerAddresses(
            **states.addresses.model_dump(), accepted_by_sites=url_problem(login) is None
        )

    def state_of(name: str) -> SecretState:
        if states is None:
            return SecretState.UNKNOWN
        return SecretState.MUST_REENTER if name in states.unreadable else SecretState.SET

    items = [
        LoginServer(
            **item.fields.model_dump(),
            secret_state=state_of(item.fields.name),
            sites=item.sites,
            save_number=item.save_number,
            last_changed_at=item.last_changed_at,
            last_changed_by=item.last_changed_by,
        )
        for item in stored
    ]
    return items, addresses


async def _detail(portal: PortalCheck, stored: StoredLoginServer) -> LoginServerDetail:
    [item], addresses = await _answers(portal, [stored])
    return LoginServerDetail(login_server=item, addresses=addresses)


def _not_found() -> HTTPException:
    return HTTPException(status_code=404)


def _conflict() -> HTTPException:
    return HTTPException(status_code=409, detail=CONFLICT_MESSAGE)


async def _taken_name(store: LoginServerStore, checked: CheckedLoginServer) -> list[Violation]:
    """새로 쓰려는 이름이 이미 쓰였으면 그 거절 한 줄. 꼴이 어긋난 이름은 묻지 않는다."""
    flagged = {line.field for line in checked.violations}
    if "body.name" not in flagged and await store.name_taken(checked.fields.name):
        return [rejection("name", Reason.NAME_TAKEN)]
    return []


async def _sealed(portal: PortalCheck, checked: CheckedLoginServer) -> str | None:
    """요청이 준 비밀 값을 암호화한 글. 비워 둔 저장이면 아무것도 보내지 않고 `None`."""
    if checked.client_secret is None:
        return None
    return await portal.sealed_secret(
        issuer=checked.fields.issuer,
        client_id=checked.fields.client_id,
        client_secret=checked.client_secret,
    )


async def _require_addresses(
    portal: PortalCheck, current: str, new: str
) -> AddressTemplates | None:
    """이름을 바꾸는 저장은 회사에 다시 등록할 주소를 보일 수 있어야 하고, 그 틀로 쓰는 사이트의
    주소를 고친다. 이름이 그대로면 묻지 않고 `None` 이다. 틀을 얻지 못하면 `PortalUnavailable`
    이다."""
    if new == current:
        return None
    return await portal.login_server_addresses()


def login_servers_router(
    store: LoginServerStore, check: LoginCheck, portal: PortalCheck, *, prefix: str
) -> APIRouter:
    """로그인 서버를 읽고 저장하는 경로. 운영자용 접두사 아래에 선다."""
    router = APIRouter(prefix=prefix)

    async def stored_or_404(name: str) -> StoredLoginServer:
        found = await store.read(name) if is_site_name(name) else None
        if found is None:
            raise _not_found()
        return found

    @router.get(
        LOGIN_SERVERS_PATH,
        operation_id="list_login_servers",
        response_model=LoginServerList,
        responses=documented_errors(401, 403, 500, 503),
        summary="로그인 서버 목록과 회사에 등록할 주소의 틀을 답한다",
    )
    async def list_login_servers(account: Annotated[str, Depends(check)]) -> LoginServerList:
        del account
        items, addresses = await _answers(portal, await store.listing())
        return LoginServerList(login_servers=items, addresses=addresses)

    @router.get(
        _ONE_PATH,
        operation_id="read_login_server",
        response_model=LoginServerDetail,
        responses=documented_errors(401, 403, 404, 422, 500, 503),
        summary="로그인 서버 하나와 회사에 등록할 주소의 틀을 답한다",
    )
    async def read_login_server(
        name: str, account: Annotated[str, Depends(check)]
    ) -> LoginServerDetail:
        del account
        return await _detail(portal, await stored_or_404(name))

    @router.post(
        LOGIN_SERVERS_PATH,
        operation_id="create_login_server",
        status_code=201,
        response_model=LoginServerDetail,
        responses=documented_errors(401, 403, 422, 500, 502, 503),
        summary="새 로그인 서버를 등록한다",
    )
    async def create_login_server(
        body: LoginServerCreate, account: Annotated[str, Depends(check)]
    ) -> LoginServerDetail:
        checked = checked_login_server(body)
        found = [*checked.violations, *await _taken_name(store, checked)]
        if found or checked.client_secret is None:
            raise RejectedValues(found)
        sealed = await portal.sealed_secret(
            issuer=checked.fields.issuer,
            client_id=checked.fields.client_id,
            client_secret=checked.client_secret,
        )
        return await _detail(portal, await store.create(account, checked.fields, sealed))

    @router.put(
        _ONE_PATH,
        operation_id="update_login_server",
        response_model=LoginServerDetail,
        responses=documented_errors(401, 403, 404, 409, 422, 500, 502, 503),
        summary="로그인 서버를 고친다. 본문의 이름이 경로의 이름과 다르면 이름 바꾸기다",
    )
    async def update_login_server(
        name: str, body: LoginServerUpdate, account: Annotated[str, Depends(check)]
    ) -> LoginServerDetail:
        stored = await stored_or_404(name)
        # 저장 번호가 다르면 칸의 값이 어긋나 있어도 409 이고 아무것도 맡기지 않는다. 쓰기 직전에
        # 줄을 잠그고 한 번 더 견준다.
        if stored.save_number != body.save_number:
            raise _conflict()
        checked = checked_login_server(body, stored.fields)
        found = list(checked.violations)
        if checked.fields.name != name:
            found += await _taken_name(store, checked)
        if found:
            raise RejectedValues(found)
        sealed, addresses = await asyncio.gather(
            _sealed(portal, checked), _require_addresses(portal, name, checked.fields.name)
        )
        try:
            updated = await store.update(
                account, name, body.save_number, checked.fields, sealed, addresses
            )
        except LoginServerNotFound:
            raise _not_found() from None
        except SaveNumberMismatch:
            raise _conflict() from None
        return await _detail(portal, updated)

    @router.delete(
        _ONE_PATH,
        operation_id="delete_login_server",
        status_code=204,
        response_class=Response,
        responses=documented_errors(401, 403, 404, 409, 422, 500, 503),
        summary="로그인 서버를 지운다. 바꾼 기록은 남는다",
    )
    async def delete_login_server(
        name: str,
        save_number: Annotated[str, Query()],
        account: Annotated[str, Depends(check)],
    ) -> Response:
        if not is_site_name(name):
            raise _not_found()
        try:
            await store.delete(account, name, save_number)
        except LoginServerNotFound:
            raise _not_found() from None
        except SaveNumberMismatch:
            raise _conflict() from None
        return Response(status_code=204)

    return router
