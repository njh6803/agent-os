"""운영자용 로그인 서버 경로 셋: 목록, 하나, 등록(ADR 0070, 명세 portal-login-admin "저장 경로",
"비밀 값의 상태", "등록할 주소").

**등록의 차례는 검사, 암호화, 저장이다.** 어긋난 칸이 하나라도 있으면 비밀 값을 어디에도 보내지
않는다. 암호화를 맡기는 동안은 트랜잭션을 열지 않아 데이터베이스의 줄을 잠그지 않는다. 그사이 같은
이름이 등록됐으면 저장이 `name_taken` 이 된다. 암호화한 글을 얻지 못하면 502 이고 아무것도 저장하지
않는다.

**비밀 값의 상태와 등록할 주소는 답을 지을 때마다 위젯 테스트 페이지의 서버에 묻고 기억하지
않는다.** 묻지 못하면 상태는 `unknown` 이고 주소의 틀은 `null` 이며, 나머지 답은 그대로 낸다.
"""

# `from __future__ import annotations` 를 두지 않는다. 라우트가 라우터 안에서 만든 의존성을 주해의
# `Depends(...)` 로 가리켜서 FastAPI 가 문자열 주해를 풀지 못한다(`site_routes` 와 같은 까닭이다).

from collections.abc import Sequence
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException

from widget_admin.address import url_problem
from widget_admin.errors import Reason, RejectedValues, documented_errors
from widget_admin.login_server_models import (
    LoginServer,
    LoginServerAddresses,
    LoginServerCreate,
    LoginServerDetail,
    LoginServerList,
    SecretState,
)
from widget_admin.login_server_rules import checked_login_server, rejection
from widget_admin.login_server_store import LoginServerStore, StoredLoginServer
from widget_admin.operator_login import LoginCheck
from widget_admin.portal_check import LoginServerToCheck, PortalCheck
from widget_admin.settings import is_site_name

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


def login_servers_router(
    store: LoginServerStore, check: LoginCheck, portal: PortalCheck, *, prefix: str
) -> APIRouter:
    """로그인 서버를 읽고 등록하는 경로. 운영자용 접두사 아래에 선다."""
    router = APIRouter(prefix=prefix)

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
        found = await store.read(name) if is_site_name(name) else None
        if found is None:
            raise HTTPException(status_code=404)
        return await _detail(portal, found)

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
        found = list(checked.violations)
        flagged = {line.field for line in found}
        # 꼴이 어긋난 이름은 데이터베이스에 묻지 않는다.
        if "body.name" not in flagged and await store.name_taken(checked.fields.name):
            found.append(rejection("name", Reason.NAME_TAKEN))
        if found or checked.client_secret is None:
            raise RejectedValues(found)
        sealed = await portal.sealed_secret(
            issuer=checked.fields.issuer,
            client_id=checked.fields.client_id,
            client_secret=checked.client_secret,
        )
        return await _detail(portal, await store.create(account, checked.fields, sealed))

    return router
