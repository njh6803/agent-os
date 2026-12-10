"""백업 예약 표 포트(`agent_os.http.backup_schedules.ScheduleStore`)의 가짜.

관리 경로를 미는 시험이 `create_app`에 넘긴다. 포트를 상속하지 않고 시그니처로 만족하며, 시험이
`schedules: ScheduleStore = FakeSchedules()`처럼 포트 타입으로 annotate해 적합성을 검증한다
(`.claude/rules/tests.md`). 규칙(표현식 읽기, 다음 때 세기, 제때 돌지 않은 예약)은 진짜 규칙이 돌고
이 가짜는 줄을 메모리에 들고 있을 뿐이다. 그래서 가짜가 규칙을 대신 판정하지 않는다.

트랜잭션의 되돌림은 흉내 내지 않는다. 실제 표와 줄을 잠그고 읽는 길은 어댑터 시험이 진짜 테스트
데이터베이스로 본다.
"""

from __future__ import annotations

from collections.abc import AsyncGenerator, Sequence
from contextlib import AbstractAsyncContextManager, asynccontextmanager
from dataclasses import dataclass, field, replace
from datetime import datetime
from uuid import UUID

from agent_os.http.backup_schedules import NewSchedule, ScheduleRow, ScheduleWork

_UNUSED = "이 시험은 백업 예약 표를 쓰지 않는다"


@dataclass(frozen=True)
class FakeScheduleRow:
    """예약의 줄 하나. 포트의 읽기 전용 줄을 시그니처로 만족한다."""

    id: UUID
    cron: str
    timezone: str
    keep: int
    enabled: bool
    next_run_at: datetime | None
    created_at: datetime
    updated_at: datetime


class FakeScheduleWork:
    def __init__(self, store: FakeSchedules) -> None:
        self._store = store

    async def list_all(self) -> Sequence[FakeScheduleRow]:
        self._store.calls.append("list_all")
        return sorted(self._store.rows.values(), key=lambda row: (row.created_at, str(row.id)))

    async def lock(self, schedule_id: UUID) -> FakeScheduleRow | None:
        self._store.calls.append("lock")
        return self._store.rows.get(schedule_id)

    async def add(self, schedule: NewSchedule) -> None:
        self._store.calls.append("add")
        self._store.rows[schedule.id] = FakeScheduleRow(
            id=schedule.id,
            cron=schedule.cron,
            timezone=schedule.timezone,
            keep=schedule.keep,
            enabled=True,
            next_run_at=schedule.next_run_at,
            created_at=schedule.created_at,
            updated_at=schedule.created_at,
        )

    async def update(
        self,
        schedule_id: UUID,
        *,
        cron: str,
        timezone: str,
        keep: int,
        enabled: bool,
        next_run_at: datetime | None,
        at: datetime,
    ) -> None:
        self._store.calls.append("update")
        before = self._store.rows[schedule_id]
        self._store.rows[schedule_id] = FakeScheduleRow(
            id=schedule_id,
            cron=cron,
            timezone=timezone,
            keep=keep,
            enabled=enabled,
            next_run_at=next_run_at,
            created_at=before.created_at,
            updated_at=at,
        )

    async def delete(self, schedule_id: UUID) -> None:
        self._store.calls.append("delete")
        del self._store.rows[schedule_id]

    async def advance(self, seen: ScheduleRow, *, next_run_at: datetime) -> bool:
        self._store.calls.append("advance")
        before = self._store.rows.get(seen.id)
        if (
            before is None
            or not before.enabled
            or (before.next_run_at, before.cron, before.timezone, before.keep)
            != (seen.next_run_at, seen.cron, seen.timezone, seen.keep)
        ):
            return False
        self._store.rows[seen.id] = replace(before, next_run_at=next_run_at)
        return True


@dataclass
class FakeSchedules:
    """예약 표 하나. 시험이 `rows`를 채워 두고 불린 것을 `calls`에서 읽는다."""

    rows: dict[UUID, FakeScheduleRow] = field(default_factory=lambda: dict[UUID, FakeScheduleRow]())
    calls: list[str] = field(default_factory=lambda: list[str]())

    def transaction(self) -> AbstractAsyncContextManager[ScheduleWork]:
        return self._open()

    @asynccontextmanager
    async def _open(self) -> AsyncGenerator[FakeScheduleWork]:
        yield FakeScheduleWork(self)


class UnusedSchedules:
    """예약을 쓰지 않는 시험이 `create_app`에 넘기는 대역. 불리면 터진다."""

    def transaction(self) -> AbstractAsyncContextManager[ScheduleWork]:
        raise AssertionError(_UNUSED)
