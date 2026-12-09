"""백업 예약을 다루는 판정: 목록, 만들기, 고치기, 켜고 끄기, 지우기, 다음 실행 미리 보기, 메뉴의
경고(ADR 0068, 명세 ops-backup-upgrade "관리 경로"·"제때 돌지 않은 예약과 경고").

계정의 선례(`agent_os.http.account_admin`)를 따른다. 판정의 규칙(표현식 읽기, 다음 때 세기, 제때
돌지 않은 예약, 예약의 가장 최근 백업, 메뉴 경고의 차례)은 `agent_os.http.backup_schedules`의 함수가
갖고, 이 모듈은 그 함수를 포트와 이어 어느 일을 언제 부를지 정한다. 예약 표와 백업 볼륨은 포트 뒤에
있다.

**이 모듈은 예약을 저장하고 셈만 한다.** 때가 되면 백업을 만드는 지켜보는 작업은 따로 짓는다
(ops-backup-upgrade 08). 그래서 켜진 예약의 시각이 지나면 `missed_at`이 서는데, 그것이 사실이다
(예약이 돌지 않았다).

예약을 만들거나, 고치거나, 켜면 다음 실행 시각을 지금부터 센다. 끄면 비운다. 꺼진 예약을 고쳐도
다음 실행 시각은 빈 채로 둔다. 시각은 모두 주입된 시계에서 읽는다. 다음 실행 시각은 UTC로 적고
읽을 때 그 예약의 시간대로 옮긴다.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Literal
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

import anyio.to_thread

from agent_os.core.ports import Clock
from agent_os.http.backup_schedules import (
    PREVIEW_COUNT,
    BackupWarning,
    ScheduleRow,
    ScheduleStore,
    last_of,
    missed_at,
    next_runs,
    warning_of,
    zone_of,
)
from agent_os.http.backups import BackupRow, BackupVolume, rows_of

_UTC = ZoneInfo("UTC")


@dataclass(frozen=True)
class ScheduleView:
    """목록의 예약 한 줄. 시각은 그 예약의 시간대를 붙인 값이다.

    `last`는 그 예약의 가장 최근 백업이나 실패의 기록이고, `missed_at`은 제때 돌지 않았으면 그
    때(다음 실행 시각)다.
    """

    id: UUID
    cron: str
    timezone: str
    keep: int
    enabled: bool
    next_run: datetime | None
    last: BackupRow | None
    missed_at: datetime | None


@dataclass(frozen=True)
class _NewSchedule:
    id: UUID
    cron: str
    timezone: str
    keep: int
    next_run_at: datetime | None
    created_at: datetime


type Absent = Literal["absent"]


class ScheduleAdmin:
    """백업 예약을 다루는 일. 백업을 다룰 권한은 라우터가 먼저 가렸다."""

    def __init__(self, *, schedules: ScheduleStore, volume: BackupVolume, clock: Clock) -> None:
        self._schedules = schedules
        self._volume = volume
        self._clock = clock

    async def list(self) -> list[ScheduleView]:
        """모든 예약을 만든 차례로. 줄마다 그 예약의 가장 최근 백업이 붙는다."""
        async with self._schedules.transaction() as work:
            rows = await work.list_all()
        backups = await self._backup_rows()
        now = self._clock.now()
        return [_view(row, last_of(row.id, backups), now) for row in rows]

    async def warning(self) -> BackupWarning | None:
        """'백업' 메뉴 옆에 붙일 경고 하나. 없으면 `None`이다.

        차례와 판정은 규칙(`warning_of`)이 갖는다. 예약 표와 백업 볼륨을 한 번씩 읽는다. 화면이
        백업 목록과 예약 목록을 모두 읽지 않게 이 길을 따로 둔다.
        """
        async with self._schedules.transaction() as work:
            rows = await work.list_all()
        backups = await self._backup_rows()
        return warning_of(rows, backups, self._clock.now())

    async def create(self, *, cron: str, timezone: str, keep: int) -> ScheduleView:
        """켜진 예약 하나를 만든다. 표현식과 시간대는 읽을 수 있다고 이미 확인했어야 한다."""
        now = self._clock.now()
        new = _NewSchedule(
            id=uuid4(),
            cron=cron,
            timezone=timezone,
            keep=keep,
            next_run_at=_next_after(cron, timezone, now),
            created_at=now,
        )
        async with self._schedules.transaction() as work:
            await work.add(new)
            stored = await work.lock(new.id)
        if stored is None:
            raise LookupError("방금 넣은 예약을 읽지 못했다")
        # 방금 만든 예약이라 그 예약이 만든 백업은 없다
        return _view(stored, None, now)

    async def update(
        self, schedule_id: UUID, *, cron: str, timezone: str, keep: int
    ) -> ScheduleView | Absent:
        """예약의 표현식과 시간대와 보관 수를 고친다. 켜져 있으면 다음 실행 시각을 다시 센다."""
        async with self._schedules.transaction() as work:
            current = await work.lock(schedule_id)
            if current is None:
                return "absent"
            # 줄 잠금을 얻은 뒤에 읽는다. 다른 쪽이 줄을 쥐고 있던 동안의 옛 시각으로 다음 실행을
            # 세면 방금 돈 때와 같거나 이미 지난 시각이 된다
            now = self._clock.now()
            await work.update(
                schedule_id,
                cron=cron,
                timezone=timezone,
                keep=keep,
                enabled=current.enabled,
                next_run_at=_next_after(cron, timezone, now) if current.enabled else None,
                at=now,
            )
            stored = await work.lock(schedule_id)
        if stored is None:
            raise LookupError("방금 고친 예약을 읽지 못했다")
        return _view(stored, last_of(schedule_id, await self._backup_rows()), now)

    async def set_enabled(self, schedule_id: UUID, *, enabled: bool) -> Absent | None:
        """예약을 켜거나 끈다. 켜면 다음 실행 시각을 지금부터 세고, 끄면 비운다."""
        async with self._schedules.transaction() as work:
            current = await work.lock(schedule_id)
            if current is None:
                return "absent"
            now = self._clock.now()  # 줄 잠금을 얻은 뒤에 읽는다(`update`와 같은 까닭)
            await work.update(
                schedule_id,
                cron=current.cron,
                timezone=current.timezone,
                keep=current.keep,
                enabled=enabled,
                next_run_at=_next_after(current.cron, current.timezone, now) if enabled else None,
                at=now,
            )
        return None

    async def delete(self, schedule_id: UUID) -> Absent | None:
        """예약을 지운다. 그 예약이 만든 백업은 백업 볼륨에 남는다."""
        async with self._schedules.transaction() as work:
            if await work.lock(schedule_id) is None:
                return "absent"
            await work.delete(schedule_id)
        return None

    def preview(self, *, cron: str, timezone: str) -> list[datetime]:
        """표현식과 시간대로 지금 뒤에 다음에 도는 세 때를 그 시간대로(질의)."""
        zone = _zone(timezone)
        return next_runs(cron, zone, self._clock.now(), PREVIEW_COUNT)

    async def _backup_rows(self) -> list[BackupRow]:
        files = await anyio.to_thread.run_sync(self._volume.files)
        return rows_of(files)


def _zone(name: str) -> ZoneInfo:
    zone = zone_of(name)
    if zone is None:
        raise ValueError("모르는 시간대다")
    return zone


def _next_after(cron: str, timezone: str, now: datetime) -> datetime:
    """지금 뒤의 첫 때를 UTC로. 표를 적는 값이다."""
    return next_runs(cron, _zone(timezone), now, 1)[0].astimezone(UTC)


def _view(row: ScheduleRow, last: BackupRow | None, now: datetime) -> ScheduleView:
    zone = zone_of(row.timezone) or _UTC
    next_run = None if row.next_run_at is None else row.next_run_at.astimezone(zone)
    missed = missed_at(enabled=row.enabled, next_run_at=row.next_run_at, now=now)
    return ScheduleView(
        id=row.id,
        cron=row.cron,
        timezone=row.timezone,
        keep=row.keep,
        enabled=row.enabled,
        next_run=next_run,
        last=last,
        missed_at=None if missed is None else missed.astimezone(zone),
    )
