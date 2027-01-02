"""권한 표와 그 검사. 운영자 오퍼레이션마다 필요한 권한을 `operationId` 로 적고, 요청한 계정의
단계가 그 권한을 가지는지 본다(ADR 0062 결정 "두 단계와 권한 표", 명세 admin-login "권한 표").

**권한은 일곱이고 단계가 가진 것을 정한다.** 시스템 관리자는 일곱 모두를, 관리자는 계정을 다루는
권한(`manage_accounts`)과 백업을 다루는 권한(`manage_backups`)을 뺀 다섯을 가진다. 운영자 경로는
로그인한 계정만 연다(ADR 0062). 평가를 다루는 권한(`manage_evaluations`)은 ADR 0069가 더했다.

**표의 값은 셋 가운데 하나다.** 로그인 없이 연다(`Open`), 로그인만 요구한다(`LoginOnly`), 권한
하나를 요구한다(`Permission`). 앞의 둘은 권한을 보지 않는다. 로그인 여부는 인증 미들웨어가 라우팅
전에 이미 가렸다(`PUBLIC_PATHS`). 표가 그것을 다시 적는 까닭은 계약의 모든
운영자 오퍼레이션이 표에 한 줄씩 있다는 전수 검사 하나가 "권한을 정하지 않은 경로"를 잡게 하려는
것이다.

**검사는 운영자 경로의 라우터들에 건 의존성 하나다.** 미들웨어는 경로를 찾기 전에 돌아 `operationId`
를 모른다. 의존성은 경로를 찾은 뒤에 돌아 그 요청의 라우트에서 `operationId` 를 읽는다. FastAPI 는
라우터에 건 의존성을 경로 파라미터와 질의와 본문의 형식 검사보다 먼저 푼다. 그래서 권한이 모자란
계정은 JSON 으로 읽히는 본문이 틀렸어도 422 가 아니라 403 을 받는다. 다만 본문이 JSON 으로 읽히지
않으면 FastAPI 가 의존성을 풀기 전에 422(`json_invalid`)를 낸다. 이 순서의 예외는 받아들인 것이다
(명세 "요청을 판정하는 차례"의 5와 6).

**표가 가르지 못하는 권한이 하나 있다.** 도구를 미리 승인한 평가를 시작하거나 이어 돌리거나 다시
돌리려면 표의 '평가 관리'에 더해 '승인 결정'이 있어야 한다. 도구를 골랐는지는 본문이나 평가의 줄을
봐야 알아 라우트 안에서 `check_approval_permission`으로 본다. 그래서 이 403만은 본문의 형식
검사(422)보다 뒤다. 도는 동안 그 계정이 지금도 결정할 수
있는지 묻는 함수도 계정 표와 권한 표를 묶은 것이라 여기 있다(`approval_check`. `main`이 worker에
넘긴다).

**표에 없는 오퍼레이션은 열린 것으로 읽지 않는다.** 그 경로에 닿으면 500 이다. 조립의 결함이고,
새 경로가 권한 없이 열리는 쪽보다 닫히는 쪽이 낫다. 전수 검사가 먼저 잡는다.
"""

from __future__ import annotations

from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass
from enum import StrEnum

from fastapi import Depends, HTTPException, Request
from fastapi.params import Depends as DependsMarker
from fastapi.routing import APIRoute

from agent_os.http.accounts import AccountStore, Tier
from agent_os.http.auth import operator_of

# 로그인한 계정의 단계가 요구한 권한을 갖지 못했을 때의 403 문구. 고정이고 어느 권한이 모자랐는지
# 싣지 않는다(명세 "로그인하지 않은 요청의 응답"). 요청 출처를 받지 않는 403 의 문구와 다르다.
FORBIDDEN_FOR_ACCOUNT_MESSAGE = "이 계정으로는 할 수 없다"


class Permission(StrEnum):
    """운영자가 할 수 있는 일의 일곱 갈래. 값은 계약과 코드가 같이 쓰는 이름이다."""

    VIEW = "view"
    TOGGLE_PLUGINS = "toggle_plugins"
    START_RUNS = "start_runs"
    DECIDE = "decide"
    MANAGE_ACCOUNTS = "manage_accounts"
    MANAGE_BACKUPS = "manage_backups"
    MANAGE_EVALUATIONS = "manage_evaluations"


@dataclass(frozen=True)
class Open:
    """로그인 없이 여는 오퍼레이션. 권한을 보지 않는다."""


@dataclass(frozen=True)
class LoginOnly:
    """로그인만 요구하는 오퍼레이션. 단계에 따른 권한은 보지 않는다."""


type Requirement = Open | LoginOnly | Permission

# 단계마다 가진 권한. 역할 기능(admin-roles)이 오면 계정에 붙은 역할에서 읽게 바꾸고 표와 검사하는
# 자리는 그대로 쓴다.
TIER_PERMISSIONS: Mapping[Tier, frozenset[Permission]] = {
    "system_admin": frozenset(Permission),
    "admin": frozenset(Permission) - {Permission.MANAGE_ACCOUNTS, Permission.MANAGE_BACKUPS},
}

# 계약의 운영자 오퍼레이션(최종 사용자 경로와 `/health` 를 뺀 것)이 `operationId` 마다 한 줄씩이다.
# 오퍼레이션을 더하는 티켓이 그 줄을 더한다. 전수 검사(`tests/test_permissions.py`)가 계약과 이 표가
# 같은 집합인지 본다.
PERMISSION_TABLE: Mapping[str, Requirement] = {
    "log_in": Open(),
    "refresh_login": Open(),
    "get_setup": Open(),
    "set_password_by_link": Open(),
    "log_out": LoginOnly(),
    "get_me": LoginOnly(),
    "change_my_password": LoginOnly(),
    "list_accounts": Permission.MANAGE_ACCOUNTS,
    "create_account": Permission.MANAGE_ACCOUNTS,
    "create_password_link": Permission.MANAGE_ACCOUNTS,
    "set_account_active": Permission.MANAGE_ACCOUNTS,
    "unlock_account": Permission.MANAGE_ACCOUNTS,
    "list_backups": Permission.MANAGE_BACKUPS,
    "create_backup": Permission.MANAGE_BACKUPS,
    "delete_backup": Permission.MANAGE_BACKUPS,
    "list_backup_schedules": Permission.MANAGE_BACKUPS,
    "create_backup_schedule": Permission.MANAGE_BACKUPS,
    "update_backup_schedule": Permission.MANAGE_BACKUPS,
    "set_backup_schedule_enabled": Permission.MANAGE_BACKUPS,
    "delete_backup_schedule": Permission.MANAGE_BACKUPS,
    "preview_backup_schedule": Permission.MANAGE_BACKUPS,
    "get_backup_status": Permission.MANAGE_BACKUPS,
    "list_plugins": Permission.VIEW,
    "read_plugin": Permission.VIEW,
    "list_traces": Permission.VIEW,
    "read_trace": Permission.VIEW,
    "list_conversations": Permission.VIEW,
    "check_connection": Permission.VIEW,
    "check_connection_by_launching": Permission.TOGGLE_PLUGINS,
    "set_plugin_enabled": Permission.TOGGLE_PLUGINS,
    "start_run": Permission.START_RUNS,
    "continue_run": Permission.START_RUNS,
    "decide_approval": Permission.DECIDE,
    "subscribe_run": Permission.VIEW,
    # 실행을 일으키는 권한을 쓴다. 멈추는 것은 일으키는 것의 짝이고, `start_runs` 가 없는 계정은
    # 남의 실행을 끝내지 못한다(answer-streaming 명세).
    "stop_run": Permission.START_RUNS,
    "list_evaluation_sets": Permission.VIEW,
    "read_evaluation_set": Permission.VIEW,
    "create_evaluation_set": Permission.MANAGE_EVALUATIONS,
    "check_evaluation_set_file": Permission.MANAGE_EVALUATIONS,
    "update_evaluation_set": Permission.MANAGE_EVALUATIONS,
    "delete_evaluation_set": Permission.MANAGE_EVALUATIONS,
    "list_evaluations": Permission.VIEW,
    "read_evaluation": Permission.VIEW,
    "list_evaluation_answers": Permission.VIEW,
    "read_evaluation_answer": Permission.VIEW,
    "set_evaluation_verdict": Permission.MANAGE_EVALUATIONS,
    "delete_evaluation_verdict": Permission.MANAGE_EVALUATIONS,
    "list_evaluation_items": Permission.VIEW,
    "read_evaluation_run": Permission.VIEW,
    "read_evaluation_report": Permission.MANAGE_EVALUATIONS,
    "compare_evaluations": Permission.VIEW,
    "read_comparison_report": Permission.MANAGE_EVALUATIONS,
    "read_evaluation_agent": Permission.MANAGE_EVALUATIONS,
    "start_evaluation": Permission.MANAGE_EVALUATIONS,
    "stop_evaluation": Permission.MANAGE_EVALUATIONS,
    "resume_evaluation": Permission.MANAGE_EVALUATIONS,
    "retry_evaluation": Permission.MANAGE_EVALUATIONS,
    "delete_evaluation": Permission.MANAGE_EVALUATIONS,
}


def permission_check(table: Mapping[str, Requirement]) -> Callable[[Request], None]:
    """표대로 요청을 가르는 의존성(질의 아님: 모자라면 403 을 던진다).

    표를 인자로 받는 까닭은 시험이 `manage_accounts` 를 요구하는 줄을 넣은 표로 이 동작을 따로
    재기 위해서다. 조립은 `PERMISSION_TABLE` 로 만든 `require_permission` 하나를 쓴다.
    """

    def check(request: Request) -> None:
        route = request.scope.get("route")
        operation_id = route.operation_id if isinstance(route, APIRoute) else None
        requirement = None if operation_id is None else table.get(operation_id)
        if requirement is None:
            # 표에 없는 오퍼레이션을 열린 것으로 읽지 않는다. 조립의 결함이라 500 이다
            raise LookupError(f"권한 표에 없는 오퍼레이션이다: {operation_id}")
        match requirement:
            case Open() | LoginOnly():
                return
            case Permission() as needed:
                if needed not in granted_permissions(request):
                    raise HTTPException(status_code=403, detail=FORBIDDEN_FOR_ACCOUNT_MESSAGE)

    return check


def granted_permissions(request: Request) -> frozenset[Permission]:
    """요청을 보낸 계정이 가진 권한(질의). 인증 미들웨어가 짧은 JWT 를 검증했을 때만 로그인이 요청에
    심긴다. 로그인 없이 지나가는 경로(`Open`)는 권한을 보지 않으므로, 권한을 요구하는 자리에 로그인
    없는 요청이 닿으면 조립의 결함이라 500 이다.
    """
    claims = operator_of(request)
    if claims is None:
        raise LookupError("권한을 요구하는 오퍼레이션에 로그인 없는 요청이 닿았다")
    return TIER_PERMISSIONS[claims.tier]


def check_approval_permission(granted: frozenset[Permission]) -> None:
    """미리 승인한 도구가 있는 평가를 돌리게 하려면 '승인 결정'도 있어야 한다. 그런 요청에만 부르고,
    권한이 없으면 403이다.

    권한의 집합을 인자로 받는 까닭은 지금은 두 단계가 모두 그 권한을 가져, 계정으로는 이 403을
    만들 수 없기 때문이다.
    """
    if Permission.DECIDE not in granted:
        raise HTTPException(status_code=403, detail=FORBIDDEN_FOR_ACCOUNT_MESSAGE)


def approval_check(accounts: AccountStore) -> Callable[[str], Awaitable[bool]]:
    """그 이름의 계정이 지금도 승인을 결정할 수 있는지 묻는 함수. 계정이 비활성이 아니고 '승인 결정'
    권한이 있어야 한다. 로그인 실패로 잠깐 잠긴 것은 막힌 것이 아니다."""

    async def may_decide(name: str) -> bool:
        async with accounts.transaction() as work:
            account = await work.read_account(name)
        if account is None or account.disabled_at is not None:
            return False
        return Permission.DECIDE in TIER_PERMISSIONS[account.tier]

    return may_decide


# 운영자 경로의 라우터가 `dependencies=[REQUIRE_PERMISSION]` 로 건다. 라우트마다 걸지 않는다 — 걸지
# 않은 라우트가 곧 권한 없이 열린 경로가 된다.
REQUIRE_PERMISSION: DependsMarker = Depends(permission_check(PERMISSION_TABLE))
