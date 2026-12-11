"""백업 예약의 HTTP 모양과 라우터: 목록, 만들기, 고치기, 켜고 끄기, 지우기, 다음 실행 미리 보기,
메뉴의 경고 상태(ADR 0068, 명세 ops-backup-upgrade "관리 경로").

일곱 경로 모두 백업을 다룰 권한(`manage_backups`)이 있는 계정만 부른다. 권한은 라우터에 건 의존성이
형식 검사보다 먼저 가린다. 판정(표현식과 시간대 읽기, 다음 때 세기, 제때 돌지 않은 예약, 예약의
가장 최근 백업, 경고의 차례)은 `agent_os.http.backup_schedules`와
`agent_os.http.backup_schedule_admin`이 하고 이 모듈은 요청을 풀어 넘기고 답을 모양으로 옮긴다.
예약 표와 백업 볼륨은 포트 뒤에 있다.

응답 모델의 독스트링은 한 줄이고 논증은 `#` 주석에 둔다. 라우트는 `operation_id`를 손으로 주고
자기가 내는 에러를 문서에 적는다. 경로의 `{schedule_id}`는 uuid로 받고 꼴이 틀리면 422다.
예약 목록은 쪽을 나누지 않는다. 예약은 운영자가 손으로 만드는 것이라 수가 적다.

표현식과 시간대의 위반은 `violations`의 `field`가 `body.cron`과 `body.timezone`이다. 보관 수의
범위(1에서 100까지의 정수)는 본문 모델이 보고 `body.keep`을 가리킨다.
"""

from __future__ import annotations

from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Response
from fastapi.exceptions import RequestValidationError
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StrictBool

from agent_os.http.backup_schedule_admin import ScheduleAdmin, ScheduleView
from agent_os.http.backup_schedules import (
    KEEP_MAX,
    KEEP_MIN,
    MAX_CRON_LENGTH,
    BackupWarning,
    violations_of,
)
from agent_os.http.backup_watcher import ScheduleWatcher
from agent_os.http.backups import BackupRow
from agent_os.http.permissions import REQUIRE_PERMISSION
from agent_os.http.routes import documented_errors

SCHEDULE_ABSENT_MESSAGE = "그런 백업 예약이 없다"

_MODEL_CONFIG = ConfigDict(extra="forbid", frozen=True)

# 시간대 이름은 실제 이름보다 넉넉하게 길이를 막는다. 표현식의 상한은 규칙의
# 것(`MAX_CRON_LENGTH`)이다. 이 상한을 넘는 글은 본문의 형식 검사가 막고, 안쪽의 글은 규칙이 칸마다
# 글로 나무란다
_TIMEZONE_TEXT_MAX = 100


# 만들기와 고치기의 본문이다. 만든 예약은 켜진 채로 선다(예약 창에는 켜고 끄는 칸이 없다)
class BackupScheduleFields(BaseModel):
    """예약의 표현식과 시간대와 남길 개수. 만들기와 고치기의 본문이다."""

    model_config = _MODEL_CONFIG

    cron: Annotated[str, Field(max_length=MAX_CRON_LENGTH)]
    timezone: Annotated[str, Field(max_length=_TIMEZONE_TEXT_MAX)]
    keep: Annotated[int, Field(strict=True, ge=KEEP_MIN, le=KEEP_MAX)]


# 엄격한 불린이다. pydantic의 `bool`은 본문에서 `"false"`·`0`을 거짓으로 받아 계약에 없는 값이
# 켜짐을 정하게 된다. 플러그인을 켜고 끄는 본문 `SetEnabled`와 컴포넌트 이름이 부딪히지 않게 따로
# 짓는다
class BackupScheduleEnabled(BaseModel):
    """예약을 켜거나 끄는 본문. 엄격한 불린 하나다."""

    model_config = _MODEL_CONFIG

    enabled: StrictBool


class BackupSchedulePreview(BaseModel):
    """다음 실행을 미리 볼 표현식과 시간대."""

    model_config = _MODEL_CONFIG

    cron: Annotated[str, Field(max_length=MAX_CRON_LENGTH)]
    timezone: Annotated[str, Field(max_length=_TIMEZONE_TEXT_MAX)]


class ScheduleRuns(BaseModel):
    """다음에 도는 세 때. 시간대를 붙인 ISO 8601이다."""

    model_config = _MODEL_CONFIG

    runs: tuple[AwareDatetime, ...]


# 백업 목록의 행과 같은 말을 쓴다. 규칙의 말(`success`)과 계약의 말(`succeeded`)이 달라 계약 쪽을
# 쓴다. 칸에 기본값을 두지 않아 모두 required다. 백업 중인 것은 `finished_at`이 비었다
class BackupScheduleLast(BaseModel):
    """그 예약의 가장 최근 백업이나 실패의 기록 하나."""

    model_config = _MODEL_CONFIG

    started_at: AwareDatetime
    finished_at: AwareDatetime | None
    status: Literal["succeeded", "failed", "running"]
    reason: str | None


# 서버가 마지막 종료 시각을 따로 기록하지 않는다. `last`의 종료 시각은 백업 파일의 `finished.json`과
# 실패의 기록의 `finished_at`이다. `next_run`은 꺼진 예약이면 비고, `missed_at`은 켜진 예약의 다음
# 실행 시각이 지금보다 10분 넘게 지났을 때만 있다. 시각은 그 예약의 시간대를 붙인 값이다
class BackupSchedule(BaseModel):
    """백업 예약 하나와 다음 실행, 가장 최근 백업, 제때 돌지 않은 때."""

    model_config = _MODEL_CONFIG

    id: UUID
    cron: str
    timezone: str
    keep: Annotated[int, Field(ge=KEEP_MIN, le=KEEP_MAX)]
    enabled: bool
    next_run: AwareDatetime | None
    last: BackupScheduleLast | None
    missed_at: AwareDatetime | None


class BackupSchedules(BaseModel):
    """백업 예약 전부. 만든 차례다."""

    model_config = _MODEL_CONFIG

    schedules: tuple[BackupSchedule, ...]


# 메뉴가 백업 목록과 예약 목록을 모두 읽지 않고 이 값 하나로 경고 세모를 정한다. 넷은 차례가 앞인
# 것부터 `missed`, `latest_failed`, `none_enabled`, `no_schedules`이고 경고가 없으면 비었다. 칸은
# 늘 실린다
class BackupStatus(BaseModel):
    """'백업' 메뉴 옆에 붙일 경고 하나. 없으면 비었다."""

    model_config = _MODEL_CONFIG

    warning: BackupWarning | None


def backup_schedules_router(*, admin: ScheduleAdmin, watcher: ScheduleWatcher) -> APIRouter:
    """백업 예약과 경고 상태를 다루는 라우터. 일곱 라우트 모두 백업을 다룰 권한이 있어야 지난다.

    예약을 지켜보는 작업(`watcher`)의 수명을 들고 온다. 서버가 앱의 수명을 열면 작업이 뜨고,
    닫으면 작업과 그 작업이 띄운 백업이 취소된다(ADR 0068). 라우트는 작업을 부르지 않는다.
    """
    router = APIRouter(
        responses=documented_errors(500),
        dependencies=[REQUIRE_PERMISSION],
        lifespan=lambda _app: watcher.lifespan(),
    )

    @router.get(
        "/backup-status",
        operation_id="get_backup_status",
        summary="'백업' 메뉴 옆에 붙일 경고 하나를 읽는다",
        responses=documented_errors(401, 403),
    )
    async def get_backup_status() -> BackupStatus:
        return BackupStatus(warning=await admin.warning())

    @router.get(
        "/backup-schedules",
        operation_id="list_backup_schedules",
        summary="백업 예약 전부를 다음 실행과 가장 최근 백업과 함께 읽는다",
        responses=documented_errors(401, 403),
    )
    async def list_backup_schedules() -> BackupSchedules:
        views = await admin.list()
        return BackupSchedules(schedules=tuple(_schedule(view) for view in views))

    @router.post(
        "/backup-schedules",
        operation_id="create_backup_schedule",
        summary="켜진 백업 예약 하나를 만든다",
        status_code=201,
        responses=documented_errors(401, 403, 422),
    )
    async def create_backup_schedule(body: BackupScheduleFields) -> BackupSchedule:
        _check(body.cron, body.timezone)
        view = await admin.create(cron=body.cron, timezone=body.timezone, keep=body.keep)
        return _schedule(view)

    # 미리 보기는 예약을 만들지 않는다. 같은 경로 아래 `{schedule_id}`와 겹치지 않도록 POST 하나다
    @router.post(
        "/backup-schedules/preview",
        operation_id="preview_backup_schedule",
        summary="적은 표현식과 시간대로 다음에 도는 세 때를 서버가 센다",
        responses=documented_errors(401, 403, 422),
    )
    async def preview_backup_schedule(body: BackupSchedulePreview) -> ScheduleRuns:
        _check(body.cron, body.timezone)
        return ScheduleRuns(runs=tuple(admin.preview(cron=body.cron, timezone=body.timezone)))

    @router.put(
        "/backup-schedules/{schedule_id}",
        operation_id="update_backup_schedule",
        summary="예약의 표현식과 시간대와 남길 개수를 고친다",
        responses=documented_errors(401, 403, 404, 422),
    )
    async def update_backup_schedule(
        schedule_id: UUID, body: BackupScheduleFields
    ) -> BackupSchedule:
        _check(body.cron, body.timezone)
        updated = await admin.update(
            schedule_id, cron=body.cron, timezone=body.timezone, keep=body.keep
        )
        if updated == "absent":
            raise HTTPException(status_code=404, detail=SCHEDULE_ABSENT_MESSAGE)
        return _schedule(updated)

    @router.put(
        "/backup-schedules/{schedule_id}/enabled",
        operation_id="set_backup_schedule_enabled",
        summary="예약을 켜거나 끈다. 켜면 다음 실행을 지금부터 세고 끄면 비운다",
        status_code=204,
        response_class=Response,
        responses=documented_errors(401, 403, 404, 422),
    )
    async def set_backup_schedule_enabled(
        schedule_id: UUID, body: BackupScheduleEnabled
    ) -> Response:
        if await admin.set_enabled(schedule_id, enabled=body.enabled) == "absent":
            raise HTTPException(status_code=404, detail=SCHEDULE_ABSENT_MESSAGE)
        return Response(status_code=204)

    @router.delete(
        "/backup-schedules/{schedule_id}",
        operation_id="delete_backup_schedule",
        summary="예약을 지운다. 그 예약이 만든 백업은 남는다",
        status_code=204,
        response_class=Response,
        responses=documented_errors(401, 403, 404, 422),
    )
    async def delete_backup_schedule(schedule_id: UUID) -> Response:
        if await admin.delete(schedule_id) == "absent":
            raise HTTPException(status_code=404, detail=SCHEDULE_ABSENT_MESSAGE)
        return Response(status_code=204)

    return router


def _check(cron: str, timezone: str) -> None:
    """표현식과 시간대가 틀렸으면 칸마다 글을 단 422를 던진다. 받은 값은 싣지 않는다."""
    found = violations_of(cron, timezone)
    if found:
        raise RequestValidationError(
            [
                {"type": "value_error", "loc": tuple(field.split(".")), "msg": message}
                for field, message in found
            ]
        )


def _schedule(view: ScheduleView) -> BackupSchedule:
    """규칙의 줄을 응답의 줄로(질의). 필드를 하나씩 옮겨 pyright가 이름을 보게 한다."""
    return BackupSchedule(
        id=view.id,
        cron=view.cron,
        timezone=view.timezone,
        keep=view.keep,
        enabled=view.enabled,
        next_run=view.next_run,
        last=None if view.last is None else _last(view.last),
        missed_at=view.missed_at,
    )


def _last(row: BackupRow) -> BackupScheduleLast:
    status: Literal["succeeded", "failed", "running"] = (
        "succeeded" if row.status == "success" else row.status
    )
    return BackupScheduleLast(
        started_at=row.started_at,
        finished_at=row.finished_at,
        status=status,
        reason=row.reason,
    )
