"""백업 목록, '지금 백업', 지우기의 HTTP 모양과 라우터(ADR 0068, 명세 ops-backup-upgrade "관리
경로").

세 경로 모두 백업을 다룰 권한(`manage_backups`)이 있는 계정만 부른다. 권한은 라우터에 건 의존성이
형식 검사보다 먼저 가린다. 판정(정렬, 쪽 나누기, 요약, 지울 파일을 고르는 것)은
`agent_os.http.backups`가 하고 이 모듈은 요청을 풀어 넘기고 답을 모양으로 옮긴다. 파일과 잠금과
도구는 포트 뒤에 있다.

응답 모델의 독스트링은 한 줄이고 논증은 `#` 주석에 둔다. 라우트는 `operation_id`를 손으로 주고
자기가 내는 에러를 문서에 적는다. 경로의 `{name}`은 파일 이름으로 조립되므로 `verbatim` 변환기로
받아 이름 패턴에 댄다.

**커서는 불투명하다.** 정렬 키 `(시작한 때, 이름)`를 JSON으로 적어 패딩 없는 base64url로 감싼 것이고
계약이 약속하는 것은 문자 집합과 길이뿐이다(실행 목록의 커서와 같은 약속, `admin/traces.py`).
"""

from __future__ import annotations

import binascii
import re
from collections.abc import Sequence
from datetime import UTC
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Path, Query, Response
from fastapi.exceptions import RequestValidationError
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, ValidationError

from agent_os.admin.traces import CURSOR_PATTERN, b64url_decode, b64url_encode
from agent_os.core.ports import DEFAULT_LIMIT, MAX_LIMIT
from agent_os.http.backup_admin import BackupAdmin
from agent_os.http.backups import (
    BACKUP_NAME_PATTERN,
    BUSY_MESSAGE,
    BackupCursor,
    BackupRow,
    CommandTrigger,
    NowTrigger,
    ScheduleTrigger,
    VolumeSummary,
    cursor_of,
)
from agent_os.http.permissions import REQUIRE_PERMISSION
from agent_os.http.routes import documented_errors

BACKUP_ABSENT_MESSAGE = "그런 백업이 없다"
BACKUP_RUNNING_MESSAGE = "만드는 중인 백업은 지울 수 없다"

_MODEL_CONFIG = ConfigDict(extra="forbid", frozen=True)

# 응답의 백업 이름. 패턴을 거는 이유는 이 값이 그대로 `DELETE /backups/{name}`의 경로가 되기
# 때문이다. `type` 별칭으로 쓰지 않는 이유는 그러면 pydantic이 이것을 이름 있는 스키마로 떼어 내기
# 때문이다.
_WireName = Annotated[str, Field(pattern=BACKUP_NAME_PATTERN)]
_CURSOR = re.compile(CURSOR_PATTERN)

# 누가 만들었나. 디스크 형식의 모델(`http/backups.py`)을 그대로 싣는다. 판별자 `kind`로 갈리고,
# 머리 정보나 기록을 읽지 못한 행에는 없다.
type BackupTrigger = Annotated[
    CommandTrigger | NowTrigger | ScheduleTrigger, Field(discriminator="kind")
]


# 행의 상태는 규칙의 말(`success`)과 계약의 말(`succeeded`)이 다르다. 계약이 약속하는 쪽을 쓴다.
# 백업 중인 행은 `finished_at`과 `size_bytes`가 비고, 실패한 행은 `size_bytes`가 비며, 머리 정보나
# 기록을 읽지 못한 행은 `trigger`와 `finished_at`도 빈다. 칸에 기본값을 두지 않아 모두 required다.
class Backup(BaseModel):
    """백업 볼륨의 행 하나. 성공한 백업이거나 만드는 중인 것이거나 실패의 기록이다."""

    model_config = _MODEL_CONFIG

    name: _WireName
    started_at: AwareDatetime
    finished_at: AwareDatetime | None
    trigger: BackupTrigger | None
    size_bytes: Annotated[int, Field(ge=0)] | None
    status: Literal["succeeded", "failed", "running"]
    reason: str | None


class BackupSummary(BaseModel):
    """볼륨 전체의 요약. 백업 수, 크기의 합, 백업 폴더가 든 디스크의 남은 자리다."""

    model_config = _MODEL_CONFIG

    count: Annotated[int, Field(ge=0)]
    total_bytes: Annotated[int, Field(ge=0)]
    free_bytes: Annotated[int, Field(ge=0)]


# 봉투가 아니라 이 자원의 모양이다. `next_cursor`에 기본값을 두지 않는 이유는 그것이 곧 스키마의
# required에서 빠지는 것이기 때문이다. 요약은 쪽과 상관없이 볼륨 전체의 값이다.
class BackupPage(BaseModel):
    """백업 목록의 한 쪽. 최근 것이 먼저다. next_cursor가 null이면 더 없다."""

    model_config = _MODEL_CONFIG

    backups: tuple[Backup, ...]
    next_cursor: Annotated[str, Field(pattern=CURSOR_PATTERN)] | None
    summary: BackupSummary


class BackupStarted(BaseModel):
    """띄운 '지금 백업'의 이름. 목록에는 잠시 뒤에 만드는 중이거나 끝난 행으로 나타난다."""

    model_config = _MODEL_CONFIG

    name: _WireName


class _CursorWire(BaseModel):
    """커서 안의 JSON. 해독의 판정자가 이 모델 하나라 손으로 파싱하는 자리가 없다."""

    model_config = ConfigDict(extra="forbid", frozen=True, strict=True)

    started_at: AwareDatetime
    name: _WireName


def encode_cursor(cursor: BackupCursor) -> str:
    """정렬 키를 커서 문자열로(질의)."""
    wire = _CursorWire(started_at=cursor.started_at, name=cursor.name)
    return b64url_encode(wire.model_dump_json().encode())


def decode_cursor(text: str) -> BackupCursor:
    """커서 문자열을 정렬 키로(질의). 형식에 맞지 않으면 `ValueError`이고 부르는 쪽이 422로 옮긴다.

    문자 집합을 여기서도 보는 이유는 이 함수가 혼자서도 판정자여야 하기 때문이다(`b64url_decode`가
    `+`와 `/`도 받는다). 문구는 고정이다. pydantic의 검증 문구는 여러 줄이고 받은 값을 되울린다.
    """
    if _CURSOR.fullmatch(text) is None:
        raise ValueError("커서의 문자 집합이나 길이가 맞지 않다")
    try:
        wire = _CursorWire.model_validate_json(b64url_decode(text))
        # 날짜 범위의 끝에 가까운 시각은 UTC로 옮기다 `OverflowError`가 난다. 그대로 두면 422가
        # 아니라 500이 된다
        started_at = wire.started_at.astimezone(UTC)
    except (binascii.Error, ValidationError, OverflowError) as error:
        raise ValueError("앞 쪽의 next_cursor가 아니다") from error
    return BackupCursor(started_at=started_at, name=wire.name)


def backups_router(*, admin: BackupAdmin) -> APIRouter:
    """백업을 다루는 라우터. 세 라우트 모두 백업을 다룰 권한이 있는 계정만 지난다.

    수명은 서버가 뜰 때 '지금 백업'이 돌 자리를 열고 멈출 때 도는 작업을 취소한다.
    """
    router = APIRouter(
        lifespan=lambda _app: admin.lifespan(),
        responses=documented_errors(500),
        dependencies=[REQUIRE_PERMISSION],
    )

    @router.get(
        "/backups",
        operation_id="list_backups",
        summary="Agent OS 쪽 백업을 최근 것부터 한 쪽씩, 볼륨 전체의 요약과 함께 읽는다",
        responses=documented_errors(401, 403, 422),
    )
    async def list_backups(
        limit: Annotated[int, Query(ge=1, le=MAX_LIMIT)] = DEFAULT_LIMIT,
        after: Annotated[
            str | None,
            Query(pattern=CURSOR_PATTERN, description="앞 쪽의 next_cursor를 그대로 넘긴다"),
        ] = None,
    ) -> BackupPage:
        listing = await admin.list(limit=limit, after=_decode_after(after))
        return _page(listing.rows, listing.summary, limit=limit)

    @router.post(
        "/backups",
        operation_id="create_backup",
        summary="'지금 백업'을 따로 띄우고 그 이름을 바로 돌려준다",
        status_code=202,
        responses=documented_errors(
            401, 403, 409, descriptions={409: "다른 백업이나 복원이 도는 중이다."}
        ),
    )
    async def create_backup() -> BackupStarted:
        started = await admin.start()
        if started == "busy":
            raise HTTPException(status_code=409, detail=BUSY_MESSAGE)
        return BackupStarted(name=started.name)

    @router.delete(
        "/backups/{name:verbatim}",
        operation_id="delete_backup",
        summary="백업이나 실패의 기록 하나를 지운다",
        status_code=204,
        response_class=Response,
        responses=documented_errors(
            401, 403, 404, 409, 422, descriptions={409: "만드는 중인 백업은 지울 수 없다."}
        ),
    )
    async def delete_backup(
        name: Annotated[str, Path(pattern=BACKUP_NAME_PATTERN)],
    ) -> Response:
        outcome = await admin.delete(name)
        if outcome == "absent":
            raise HTTPException(status_code=404, detail=BACKUP_ABSENT_MESSAGE)
        if outcome == "running":
            raise HTTPException(status_code=409, detail=BACKUP_RUNNING_MESSAGE)
        return Response(status_code=204)

    return router


def _decode_after(text: str | None) -> BackupCursor | None:
    """질의의 커서를 정렬 키로(질의). 해독되지 않으면 FastAPI의 검증 오류와 같은 모양으로 던진다.

    문자 집합에서 걸리든 해독에서 걸리든 클라이언트가 같은 422와 같은 `query.after`를 받게 한다.
    """
    if text is None:
        return None
    try:
        return decode_cursor(text)
    except ValueError as error:
        detail = {"type": "value_error", "loc": ("query", "after"), "msg": str(error)}
        raise RequestValidationError([detail]) from error


def _page(rows: Sequence[BackupRow], summary: VolumeSummary, *, limit: int) -> BackupPage:
    """규칙이 자른 한 쪽을 응답의 한 쪽으로(질의).

    다음 커서는 받은 행이 limit개일 때만 준다. 실행 목록과 같은 규칙이고 대가도 같다. 딱 떨어지면
    다음 요청이 빈 쪽과 null을 받는다.
    """
    next_cursor = encode_cursor(cursor_of(rows[-1])) if len(rows) >= limit else None
    return BackupPage(
        backups=tuple(_backup(row) for row in rows),
        next_cursor=next_cursor,
        summary=BackupSummary(
            count=summary.count, total_bytes=summary.total_bytes, free_bytes=summary.free_bytes
        ),
    )


def _backup(row: BackupRow) -> Backup:
    """규칙의 행을 응답의 행으로(질의). 필드를 하나씩 옮겨 pyright가 이름을 보게 한다."""
    succeeded = row.status == "success"
    status: Literal["succeeded", "failed", "running"] = (
        "succeeded" if row.status == "success" else row.status
    )
    return Backup(
        name=row.name,
        started_at=row.started_at,
        finished_at=row.finished_at,
        trigger=row.trigger,
        # 크기는 완성된 백업에만 있다. 실패의 기록과 만드는 중인 파일의 크기는 백업의 크기가 아니다
        size_bytes=row.size if succeeded else None,
        status=status,
        reason=row.reason,
    )
