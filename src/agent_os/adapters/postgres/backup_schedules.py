"""백업 예약 표의 PostgreSQL 구현(포트는 `agent_os.http.backup_schedules`의 `ScheduleStore`).

이 모듈은 포트를 가져오지도 상속하지도 않는다. 시그니처(메서드의 이름과 인자와 돌려주는 타입)로
만족한다(원칙 IV. 어댑터는 `agent_os.http`를 가져오지 못한다). 줄은 이 모듈이 자기 타입
(`ScheduleRecord`)으로 낸다. 어긋나면 포트 타입을 적은 시험 픽스처와 조립하는 `main`의 타입 검사가
잡는다.

**시각은 받아서 적는다.** 이 모듈은 SQL의 `now()`도 칸의 기본값도 쓰지 않는다. 시각은 모두 부르는
쪽이 시계에서 읽어 넘긴 값이다. 그래야 시험의 가짜 시계가 그 칸을 움직인다. 꺼진 예약의 다음 실행
(`next_run_at`)은 비어 있다.

**판정은 `http`가 갖는다.** 이 모듈은 줄을 잠그고(`SELECT ... FOR UPDATE`) 읽고 적는 일만 한다. 다음
실행 시각이 어떤 값이어야 하는지, 켜졌는지는 부르는 쪽이 정해 넘긴다.

예약 표에는 비밀이 없다(표현식, 시간대, 보관 수, 켜짐, 시각). 그래서 계정 어댑터와 달리 데이터베이스
예외를 바꿔 던지지 않는다. 실패는 그대로 올라가 서버가 500으로 말한다.
"""

from __future__ import annotations

from collections.abc import AsyncGenerator, Sequence
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import datetime
from typing import Protocol
from uuid import UUID

from sqlalchemy import Select, delete, insert, select, update
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine

from agent_os.adapters.postgres.backup_schedule_tables import (
    BACKUP_SCHEDULES,
    SCHEDULE_CREATED_AT,
    SCHEDULE_CRON,
    SCHEDULE_ENABLED,
    SCHEDULE_ID,
    SCHEDULE_KEEP,
    SCHEDULE_NEXT_RUN_AT,
    SCHEDULE_TIMEZONE,
    SCHEDULE_UPDATED_AT,
)

# 줄에서 읽는 칸의 차례. `ScheduleRecord`의 칸이 같은 차례로 받는다.
type _Row = Select[UUID, str, str, int, bool, datetime | None, datetime, datetime]


@dataclass(frozen=True, slots=True)
class ScheduleRecord:
    """예약의 줄 하나. 포트의 읽기 전용 줄(`ScheduleRow`)을 시그니처로 만족한다."""

    id: UUID
    cron: str
    timezone: str
    keep: int
    enabled: bool
    next_run_at: datetime | None
    created_at: datetime
    updated_at: datetime


class _SeenSchedule(Protocol):
    """옮겨 적기 전에 읽은 예약. 포트의 `ScheduleRow`와 같은 칸을 읽고, 이 모듈은 포트를 가져오지
    않는다."""

    @property
    def id(self) -> UUID: ...

    @property
    def cron(self) -> str: ...

    @property
    def timezone(self) -> str: ...

    @property
    def keep(self) -> int: ...

    @property
    def next_run_at(self) -> datetime | None: ...


class _NewSchedule(Protocol):
    """넣을 예약. 포트의 `NewSchedule`과 같은 모양이고, 이 모듈은 포트를 가져오지 않는다."""

    @property
    def id(self) -> UUID: ...

    @property
    def cron(self) -> str: ...

    @property
    def timezone(self) -> str: ...

    @property
    def keep(self) -> int: ...

    @property
    def next_run_at(self) -> datetime | None: ...

    @property
    def created_at(self) -> datetime: ...


def _select_schedules() -> _Row:
    return select(
        SCHEDULE_ID,
        SCHEDULE_CRON,
        SCHEDULE_TIMEZONE,
        SCHEDULE_KEEP,
        SCHEDULE_ENABLED,
        SCHEDULE_NEXT_RUN_AT,
        SCHEDULE_CREATED_AT,
        SCHEDULE_UPDATED_AT,
    )


class PostgresScheduleWork:
    """트랜잭션 하나 안의 읽기와 쓰기. 연결은 트랜잭션을 연 쪽이 쥐고 닫는다."""

    def __init__(self, connection: AsyncConnection) -> None:
        self._connection = connection

    async def list_all(self) -> Sequence[ScheduleRecord]:
        # 만든 차례다. 같은 때에 만든 것은 식별자로 가른다
        query = _select_schedules().order_by(SCHEDULE_CREATED_AT, SCHEDULE_ID)
        rows = (await self._connection.execute(query)).all()
        return [ScheduleRecord(*row) for row in rows]

    async def lock(self, schedule_id: UUID) -> ScheduleRecord | None:
        query = _select_schedules().where(SCHEDULE_ID == schedule_id).with_for_update()
        row = (await self._connection.execute(query)).one_or_none()
        return None if row is None else ScheduleRecord(*row)

    async def add(self, schedule: _NewSchedule) -> None:
        statement = insert(BACKUP_SCHEDULES).values(
            {
                SCHEDULE_ID.name: schedule.id,
                SCHEDULE_CRON.name: schedule.cron,
                SCHEDULE_TIMEZONE.name: schedule.timezone,
                SCHEDULE_KEEP.name: schedule.keep,
                SCHEDULE_ENABLED.name: True,
                SCHEDULE_NEXT_RUN_AT.name: schedule.next_run_at,
                SCHEDULE_CREATED_AT.name: schedule.created_at,
                SCHEDULE_UPDATED_AT.name: schedule.created_at,
            }
        )
        await self._connection.execute(statement)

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
        statement = (
            update(BACKUP_SCHEDULES)
            .where(SCHEDULE_ID == schedule_id)
            .values(
                {
                    SCHEDULE_CRON.name: cron,
                    SCHEDULE_TIMEZONE.name: timezone,
                    SCHEDULE_KEEP.name: keep,
                    SCHEDULE_ENABLED.name: enabled,
                    SCHEDULE_NEXT_RUN_AT.name: next_run_at,
                    SCHEDULE_UPDATED_AT.name: at,
                }
            )
        )
        await self._connection.execute(statement)

    async def delete(self, schedule_id: UUID) -> None:
        await self._connection.execute(delete(BACKUP_SCHEDULES).where(SCHEDULE_ID == schedule_id))

    async def advance(self, seen: _SeenSchedule, *, next_run_at: datetime) -> bool:
        # 켜져 있고 읽은 값(다음 실행, 표현식, 시간대, 보관 수) 그대로일 때만 적는다. 조건이 문장
        # 안에 있어 읽은 뒤 사람이 끄거나 고치거나 지웠으면 한 줄도 바뀌지 않는다. 다음 실행이
        # 같아도 보관 수나 표현식을 고쳤다면 옛 값으로 백업을 띄우지 않게 그 값들도 견준다. 같은
        # 때에 두 곳이 옮겨도 하나만 적힌다
        statement = (
            update(BACKUP_SCHEDULES)
            .where(
                SCHEDULE_ID == seen.id,
                SCHEDULE_ENABLED.is_(True),
                SCHEDULE_NEXT_RUN_AT == seen.next_run_at,
                SCHEDULE_CRON == seen.cron,
                SCHEDULE_TIMEZONE == seen.timezone,
                SCHEDULE_KEEP == seen.keep,
            )
            .values({SCHEDULE_NEXT_RUN_AT.name: next_run_at})
        )
        result = await self._connection.execute(statement)
        return result.rowcount == 1


class PostgresBackupSchedules:
    """백업 예약 표. 엔진은 `PostgresDatabase`가 쥐고 닫는다."""

    def __init__(self, engine: AsyncEngine) -> None:
        self._engine = engine

    @asynccontextmanager
    async def transaction(self) -> AsyncGenerator[PostgresScheduleWork]:
        """트랜잭션 하나를 연다. 블록을 정상으로 나오면 적고 예외로 나오면 되돌린다."""
        async with self._engine.connect() as connection, connection.begin():
            yield PostgresScheduleWork(connection)
