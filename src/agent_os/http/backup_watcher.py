"""예약을 지켜보는 작업: 때가 된 예약의 백업을 만든다(ADR 0068 결정 "백업 예약", 명세
ops-backup-upgrade "예약과 cron"·"층과 포트").

서버가 뜨는 동안 도는 작업 하나다. 앱의 수명이 소유하고(`lifespan`), 서버가 내려가면 이 작업과
이 작업이 띄운 백업의 기다림이 함께 취소된다. 이미 도는 백업 도구는 되돌릴 수 없어 끝까지 돌고
잠금은 그때 풀린다(`agent_os.http.backup_run`). 잠드는 함수와 시계는 부르는 쪽이 넘겨, 시험이
시간을 쥔다.

**한 바퀴는 이렇다.** 켜진 예약 가운데 다음 실행이 지금 이하인 것(때가 된 예약)을 읽고, 하나씩
다음 실행을 그다음 때로 옮겨 적은 뒤 백업을 띄운다. 옮겨 적기가 먼저다. 백업이 오래 걸려도 다음
바퀴가 같은 때를 다시 만들지 않고, 서버가 그 사이 죽어도 같은 때가 두 번 돌지 않는다. 그 대가로
옮겨 적은 뒤 잠금을 걸지 못하고 끝나거나 서버가 죽으면 그 때는 백업도 기록도 없이 빠진다(서버가
꺼져 있던 동안의 때와 같게 둔다). 옮겨 적기는
조건부다(`ScheduleWork.advance`). 읽은 뒤 사람이 예약을 끄거나 고치거나 지웠으면 거짓이 돌아오고
그 예약은 이번에 돌지 않는다. 줄을 잠그고 읽지 않으므로 이 작업이 사람의 고치기를 기다리지 않는다.

**백업의 끝을 기다리지 않는다.** 잠금을 걸어 보아 쥐면 백업을 앱의 태스크 그룹에 띄우고 곧바로
다음 예약으로 간다. 쥐지 못하면 다른 백업이나 복원이 도는 중이라(같은 때에 둘 이상의 예약이 돌
때도 그렇다) 그 때를 건너뛰고, 번호가 `-2`부터 시작하는 이름의 실패의 기록을 남긴다. 맨 이름은 그
때에 만들 백업의 자리라 기록이 차지하지 않는다. 기록과 백업은 한 바퀴의 같은 `now`로 이름을 짓는다.

**예약이 만든 백업만 보관 수를 지킨다.** 만들기에 성공하면, 같은 잠금 안에서 그 예약의 성공한
백업 가운데 보관 수를 넘는 오래된 것을 지운다(`expired_of`). 잠금 안이라 복원이 그 파일을 읽는 중에
지워지지 않는다.

**서버가 뜰 때 켜진 모든 예약의 다음 실행을 지금부터 다시 센다.** 서버가 꺼져 있던 동안 지난 때는
돌리지 않는다. 한꺼번에 몰려 돌지 않게 하려는 것이다. 이 작업은 첫 바퀴 앞에서 이것을 하고, 실패하면
60초 뒤에 다시 한다. 꺼진 예약은 건드리지 않는다.

**한 예약이 읽을 수 없어도 다른 예약과 서버는 선다.** 시간대나 표현식을 이 서버가 읽지 못하는
예약(다른 서버에서 옮겨 온 표)은 서버 기록에 식별자만 한 번 적고 건너뛴다. 값은 적지 않는다.
데이터베이스를 읽지 못하는 것 같은 바퀴 전체의 실패는 종류만 적고 60초 뒤에 다시 본다.

**잠드는 시간은 다음 때까지이고 60초를 넘지 않는다.** 사람이 방금 만든 예약이 60초 안에 보이게
하려는 것이다. 때가 지났는데 옮기지 못한 예약이 있으면 60초를 잔다(바쁘게 돌지 않게).
"""

from __future__ import annotations

from collections.abc import AsyncGenerator, Awaitable, Callable
from contextlib import asynccontextmanager
from datetime import datetime
from typing import TextIO
from uuid import UUID

import anyio
import anyio.to_thread
from anyio.abc import TaskGroup

from agent_os.core.ports import Clock
from agent_os.http.backup_run import run_under_lock
from agent_os.http.backup_schedules import (
    ScheduleRow,
    ScheduleStore,
    expired_of,
    next_after,
)
from agent_os.http.backups import (
    ENDING_TAR,
    SKIPPED_REASON,
    BackupInputs,
    BackupLock,
    BackupResult,
    BackupVolume,
    ScheduleTrigger,
    backup_name,
    failure_bytes,
    iso,
    rows_of,
    skipped_stems,
)

# 한 번에 잘 수 있는 가장 긴 시간(초). 사람이 만든 예약이 이 안에 지켜보는 눈에 들어온다
MAX_SLEEP = 60.0

type Sleep = Callable[[float], Awaitable[None]]


class ScheduleWatcher:
    """때가 된 예약의 백업을 만든다. 시계와 잠드는 함수와 예약 표와 백업 볼륨은 조립이 넘긴다."""

    def __init__(
        self,
        *,
        schedules: ScheduleStore,
        volume: BackupVolume,
        clock: Clock,
        inputs: BackupInputs,
        sleep: Sleep,
        stderr: TextIO,
    ) -> None:
        self._schedules = schedules
        self._volume = volume
        self._clock = clock
        self._inputs = inputs
        self._sleep = sleep
        self._stderr = stderr
        self._group: TaskGroup | None = None
        self._recounted = False
        # 읽을 수 없어 이미 서버 기록에 적은 예약. 한 바퀴마다 같은 줄을 되풀이하지 않는다
        self._reported: set[UUID] = set()

    @asynccontextmanager
    async def lifespan(self) -> AsyncGenerator[None]:
        """서버가 뜰 때 지켜보는 작업을 띄우고, 멈출 때 그 작업과 도는 백업을 취소한다. 앱의 수명에
        건다. 이미 띄운 도구의 스레드는 되돌릴 수 없어 끝까지 돌고 잠금은 그 스레드가 끝날 때 푼다
        (`agent_os.http.backup_run`)."""
        async with anyio.create_task_group() as group:
            self._group = group
            group.start_soon(self._watch)
            try:
                yield
            finally:
                self._group = None
                group.cancel_scope.cancel()

    async def _watch(self) -> None:
        while True:
            await self._sleep(await self._pass())

    async def _pass(self) -> float:
        """한 바퀴를 돌고 잘 시간(초)을 돌려준다. 바퀴 전체의 실패는 여기서 삼킨다."""
        try:
            if not self._recounted:
                await self._recount()
                self._recounted = True
            return await self._fire_due()
        except Exception as error:
            # 값을 되울리지 않게 종류만 적는다. 데이터베이스가 돌아오면 다음 바퀴가 이어 간다
            self._stderr.write(f"예약을 지켜보지 못했다({type(error).__name__}). 다시 본다.\n")
            return MAX_SLEEP

    async def _read_all(self) -> list[ScheduleRow]:
        async with self._schedules.transaction() as work:
            return list(await work.list_all())

    async def _recount(self) -> None:
        """켜진 예약마다 다음 실행을 지금부터 다시 센다. 꺼진 예약과 읽을 수 없는 예약은 두고 간다.
        `updated_at`은 사람이 고친 때라 그대로 둔다."""
        for row in await self._read_all():
            if not row.enabled:
                continue
            try:
                await self._recount_one(row.id)
            except ValueError:
                self._report_unreadable(row.id)

    async def _recount_one(self, schedule_id: UUID) -> None:
        async with self._schedules.transaction() as work:
            locked = await work.lock(schedule_id)
            if locked is None or not locked.enabled:
                return
            # 줄 잠금을 얻은 뒤에 읽는다. 잠금을 기다리는 동안 사람이 고친 예약의 미래 실행을
            # 옛 시각으로 센 과거로 되돌리지 않는다(`ScheduleAdmin.update`와 같은 까닭)
            now = self._clock.now()
            await work.update(
                locked.id,
                cron=locked.cron,
                timezone=locked.timezone,
                keep=locked.keep,
                enabled=True,
                next_run_at=next_after(locked.cron, locked.timezone, now),
                at=locked.updated_at,
            )

    async def _fire_due(self) -> float:
        now = self._clock.now()
        started = False  # 이 바퀴에서 이미 백업을 띄웠는가
        for row in await self._read_all():
            if row.enabled and row.next_run_at is not None and row.next_run_at <= now:
                try:
                    started = await self._fire(row, row.next_run_at, now, taken=started) or started
                except ValueError:
                    self._report_unreadable(row.id)
        # 처리하는 사이 줄이 바뀌었을 수 있어 다시 읽고, 처리에 든 시간만큼 지난 지금으로 잔다
        return _sleep_for(await self._read_all(), self._clock.now())

    async def _fire(
        self, row: ScheduleRow, expected: datetime, now: datetime, *, taken: bool
    ) -> bool:
        """때가 된 예약 하나: 다음 실행을 옮기고 백업을 띄우거나 건너뛴 기록을 남긴다. 백업을
        띄웠으면 참이다. 같은 바퀴(같은 때)에 이미 백업을 띄웠다면(`taken`) 잠금을 걸어 보지
        않고 건너뛴다. 앞 백업이 벌써 끝나 잠금이 풀렸어도 같은 이름의 백업을 또 만들 수 없다."""
        # 읽을 수 없는 예약이 옮겨 적기 앞에서 걸러지도록, 옮겨 적기 전에 값을 모두 짓는다
        following = next_after(row.cron, row.timezone, now)
        trigger = ScheduleTrigger(
            kind="schedule",
            schedule_id=str(row.id),
            cron=row.cron,
            timezone=row.timezone,
            scheduled_for=iso(expected),
        )
        async with self._schedules.transaction() as work:
            if not await work.advance(row, next_run_at=following):
                # 읽은 뒤 꺼졌거나 지워졌거나 고쳐졌다. 이번에는 돌지 않는다. 고쳐졌어도 다음 실행이
                # 그대로면 줄이 아직 때가 된 채라 다음 바퀴가 고친 값으로 다시 집는다
                return False
        lock = None if taken else await anyio.to_thread.run_sync(self._lock)
        if lock is None:
            await anyio.to_thread.run_sync(self._write_skipped, trigger, now)
            return False
        group = self._group
        if group is None:
            lock.release()
            raise RuntimeError("앱의 수명이 열리지 않았다")
        group.start_soon(self._run, lock, trigger, now, row)
        return True

    def _lock(self) -> BackupLock | None:
        self._volume.prepare()
        return self._volume.try_lock()

    def _write_skipped(self, trigger: ScheduleTrigger, now: datetime) -> None:
        record = failure_bytes(
            started_at=now, finished_at=self._clock.now(), trigger=trigger, reason=SKIPPED_REASON
        )
        self._volume.write_failure(skipped_stems(backup_name(now)), record)

    async def _run(
        self, lock: BackupLock, trigger: ScheduleTrigger, started_at: datetime, row: ScheduleRow
    ) -> None:
        def trim(_result: BackupResult) -> None:
            self._trim(row.id, row.keep)

        await run_under_lock(
            volume=self._volume,
            clock=self._clock,
            inputs=self._inputs,
            stderr=self._stderr,
            lock=lock,
            trigger=trigger,
            started_at=started_at,
            label="예약 백업",
            on_success=trim,
        )

    def _trim(self, schedule_id: UUID, keep: int) -> None:
        """그 예약의 성공한 백업 가운데 보관 수를 넘는 오래된 것을 지운다. 잠금 안의 스레드에서
        돈다."""
        try:
            for name in expired_of(schedule_id, keep, rows_of(self._volume.files())):
                self._volume.remove(f"{name}{ENDING_TAR}")
        except OSError as error:
            self._stderr.write(f"보관 수를 넘는 백업을 지우지 못했다({type(error).__name__}).\n")

    def _report_unreadable(self, schedule_id: UUID) -> None:
        if schedule_id in self._reported:
            return
        self._reported.add(schedule_id)
        self._stderr.write(f"예약 {schedule_id}의 다음 때를 셀 수 없어 건너뛴다.\n")


def _sleep_for(rows: list[ScheduleRow], now: datetime) -> float:
    """다음 때까지 잘 초. 60초를 넘지 않고, 때가 지났는데 옮기지 못한 예약이 있어도 60초다."""
    soonest = MAX_SLEEP
    for row in rows:
        if not row.enabled or row.next_run_at is None:
            continue
        wait = (row.next_run_at - now).total_seconds()
        if 0 < wait < soonest:
            soonest = wait
    return soonest
