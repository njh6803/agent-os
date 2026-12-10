"""백업 예약 표 어댑터(`agent_os.adapters.postgres.backup_schedules`)를 실제 테스트 데이터베이스에
대고 본다.

포트 타입(`ScheduleStore`)을 적은 픽스처로 넣기, 읽기, 고치기, 지우기, 잠금을 본다. 어댑터는 포트를
상속하지 않고 시그니처로 만족하므로, 픽스처의 주해가 포트 적합성을 검증하는 유일한 자리다.

시각은 모두 부르는 쪽이 넘긴 값이어야 한다. 그래서 표에서 읽은 시각이 넘긴 시각과 같은지 본다.
"""

from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator, AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass, replace
from datetime import UTC, datetime, timedelta
from uuid import UUID

import pytest_asyncio
from tools.database_for_tests import ScopedDatabase

from agent_os.adapters.postgres.database import PostgresDatabase, parse_database_url
from agent_os.http.backup_schedules import ScheduleStore, ScheduleWork

NOW = datetime(2026, 12, 9, 9, 0, tzinfo=UTC)
LATER = NOW + timedelta(hours=1)
FIRST = UUID("11111111-1111-4111-8111-111111111111")
SECOND = UUID("22222222-2222-4222-8222-222222222222")
THIRD = UUID("33333333-3333-4333-8333-333333333333")


@dataclass(frozen=True)
class NewSchedule:
    id: UUID
    cron: str
    timezone: str
    keep: int
    next_run_at: datetime | None
    created_at: datetime


@dataclass(frozen=True)
class Seen:
    """감시 작업이 먼저 읽어 둔 줄. 기본값은 `_new`로 넣은 줄과 같다."""

    id: UUID
    cron: str = "0 3 * * *"
    timezone: str = "Asia/Seoul"
    keep: int = 8
    enabled: bool = True
    next_run_at: datetime | None = LATER
    created_at: datetime = NOW
    updated_at: datetime = NOW


def _ignore(_message: str) -> None:
    """기다린다는 알림을 찍지 않는다."""


@pytest_asyncio.fixture
async def schedules(database: ScopedDatabase) -> AsyncIterator[ScheduleStore]:
    url = parse_database_url(database.address.text_for(database.name))
    assert url is not None
    adapter = PostgresDatabase(url, notice=_ignore)
    store: ScheduleStore = adapter.backup_schedules()
    try:
        yield store
    finally:
        await adapter.close()


@asynccontextmanager
async def _work(store: ScheduleStore) -> AsyncGenerator[ScheduleWork]:
    """트랜잭션 하나. 작업 객체를 포트 타입에 한 번 적는다(어긋남이 메서드 이름까지 드러난다)."""
    async with store.transaction() as opened:
        work: ScheduleWork = opened
        yield work


def _new(
    schedule_id: UUID,
    *,
    cron: str = "0 3 * * *",
    timezone: str = "Asia/Seoul",
    keep: int = 8,
    next_run_at: datetime | None = LATER,
    at: datetime = NOW,
) -> NewSchedule:
    return NewSchedule(
        id=schedule_id,
        cron=cron,
        timezone=timezone,
        keep=keep,
        next_run_at=next_run_at,
        created_at=at,
    )


async def test_예약을_넣고_읽으면_넣은_값이_켜진_채_그대로_돌아온다(
    schedules: ScheduleStore,
) -> None:
    async with _work(schedules) as work:
        await work.add(_new(FIRST, cron="30 4 * * 1", timezone="America/New_York", keep=3))
    async with _work(schedules) as work:
        rows = await work.list_all()

    assert len(rows) == 1
    row = rows[0]
    assert (row.id, row.cron, row.timezone, row.keep) == (
        FIRST,
        "30 4 * * 1",
        "America/New_York",
        3,
    )
    assert row.enabled is True
    assert row.next_run_at == LATER
    assert (row.created_at, row.updated_at) == (NOW, NOW)


async def test_없는_예약을_잠그면_없음이다(schedules: ScheduleStore) -> None:
    async with _work(schedules) as work:
        assert await work.lock(FIRST) is None
        assert await work.list_all() == []


async def test_목록은_만든_때의_차례이고_같은_때는_식별자_차례다(schedules: ScheduleStore) -> None:
    async with _work(schedules) as work:
        await work.add(_new(THIRD, at=NOW + timedelta(minutes=5)))
        await work.add(_new(SECOND, at=NOW))
        await work.add(_new(FIRST, at=NOW))
    async with _work(schedules) as work:
        rows = await work.list_all()
    assert [row.id for row in rows] == [FIRST, SECOND, THIRD]


async def test_고치면_받은_값과_받은_시각이_적히고_만든_때는_그대로다(
    schedules: ScheduleStore,
) -> None:
    async with _work(schedules) as work:
        await work.add(_new(FIRST))
    async with _work(schedules) as work:
        await work.update(
            FIRST,
            cron="15 6 * * *",
            timezone="UTC",
            keep=100,
            enabled=True,
            next_run_at=LATER + timedelta(days=1),
            at=LATER,
        )
    async with _work(schedules) as work:
        row = await work.lock(FIRST)

    assert row is not None
    assert (row.cron, row.timezone, row.keep, row.enabled) == ("15 6 * * *", "UTC", 100, True)
    assert row.next_run_at == LATER + timedelta(days=1)
    assert (row.created_at, row.updated_at) == (NOW, LATER)


async def test_끄면_다음_실행이_비고_다시_켜면_받은_값이_선다(schedules: ScheduleStore) -> None:
    async with _work(schedules) as work:
        await work.add(_new(FIRST))
    async with _work(schedules) as work:
        await work.update(
            FIRST,
            cron="0 3 * * *",
            timezone="Asia/Seoul",
            keep=8,
            enabled=False,
            next_run_at=None,
            at=LATER,
        )
    async with _work(schedules) as work:
        off = await work.lock(FIRST)
        assert off is not None
        assert (off.enabled, off.next_run_at) == (False, None)
        await work.update(
            FIRST,
            cron=off.cron,
            timezone=off.timezone,
            keep=off.keep,
            enabled=True,
            next_run_at=LATER,
            at=LATER,
        )
    async with _work(schedules) as work:
        on = await work.lock(FIRST)
    assert on is not None
    assert (on.enabled, on.next_run_at) == (True, LATER)


async def test_지우면_그_예약만_사라진다(schedules: ScheduleStore) -> None:
    async with _work(schedules) as work:
        await work.add(_new(FIRST))
        await work.add(_new(SECOND, at=LATER))
    async with _work(schedules) as work:
        await work.delete(FIRST)
    async with _work(schedules) as work:
        rows = await work.list_all()
    assert [row.id for row in rows] == [SECOND]


async def test_읽은_값_그대로면_다음_실행만_옮겨_적고_참이다(schedules: ScheduleStore) -> None:
    async with _work(schedules) as work:
        await work.add(_new(FIRST, cron="30 4 * * 1", timezone="America/New_York", keep=3))
    later_day = LATER + timedelta(days=1)
    async with _work(schedules) as work:
        moved = await work.advance(
            Seen(FIRST, cron="30 4 * * 1", timezone="America/New_York", keep=3),
            next_run_at=later_day,
        )
    async with _work(schedules) as work:
        row = await work.lock(FIRST)

    assert moved is True
    assert row is not None
    assert row.next_run_at == later_day
    # 고친 때와 다른 칸은 손대지 않는다. 옮겨 적는 것은 고치는 것이 아니다
    assert (row.cron, row.timezone, row.keep, row.enabled) == (
        "30 4 * * 1",
        "America/New_York",
        3,
        True,
    )
    assert (row.created_at, row.updated_at) == (NOW, NOW)


async def test_읽은_값이_다르면_옮겨_적지_않고_거짓을_돌려준다(schedules: ScheduleStore) -> None:
    async with _work(schedules) as work:
        await work.add(_new(FIRST))
    async with _work(schedules) as work:
        moved = await work.advance(
            replace(Seen(FIRST), next_run_at=LATER + timedelta(minutes=1)),
            next_run_at=LATER + timedelta(days=1),
        )
    async with _work(schedules) as work:
        row = await work.lock(FIRST)

    assert moved is False
    assert row is not None
    assert row.next_run_at == LATER


async def test_꺼진_예약은_다음_실행이_비어_있어_옮겨_적지_않는다(schedules: ScheduleStore) -> None:
    async with _work(schedules) as work:
        await work.add(_new(FIRST))
    async with _work(schedules) as work:
        await work.update(
            FIRST,
            cron="0 3 * * *",
            timezone="Asia/Seoul",
            keep=8,
            enabled=False,
            next_run_at=None,
            at=LATER,
        )
    async with _work(schedules) as work:
        moved = await work.advance(Seen(FIRST), next_run_at=LATER + timedelta(days=1))
    async with _work(schedules) as work:
        row = await work.lock(FIRST)

    assert moved is False
    assert row is not None
    assert (row.enabled, row.next_run_at) == (False, None)


async def test_꺼졌어도_값이_같아_보이는_줄은_옮겨_적지_않는다(schedules: ScheduleStore) -> None:
    """저장소가 꺼짐과 다음 실행을 따로 두므로 두 칸이 어긋난 줄(꺼졌는데 시각이 남음)도 켜짐을
    조건에서 따로 본다."""
    async with _work(schedules) as work:
        await work.add(_new(FIRST))
    async with _work(schedules) as work:
        await work.update(
            FIRST,
            cron="0 3 * * *",
            timezone="Asia/Seoul",
            keep=8,
            enabled=False,
            next_run_at=LATER,
            at=LATER,
        )
    async with _work(schedules) as work:
        moved = await work.advance(Seen(FIRST), next_run_at=LATER + timedelta(days=1))
    assert moved is False


async def test_다음_실행이_같아도_보관_수나_표현식이나_시간대가_고쳐졌으면_옮겨_적지_않는다(
    schedules: ScheduleStore,
) -> None:
    """읽은 뒤 사람이 다음 실행은 그대로 두고 다른 칸만 고쳤다면, 옛 값으로 백업을 띄우지 않도록
    옮겨 적기를 거절한다. 거절돼도 줄은 그 사람이 적은 그대로다."""
    async with _work(schedules) as work:
        await work.add(_new(FIRST))
    async with _work(schedules) as work:
        await work.update(
            FIRST,
            cron="0 4 * * *",
            timezone="UTC",
            keep=20,
            enabled=True,
            next_run_at=LATER,
            at=LATER,
        )
    target = LATER + timedelta(days=1)
    async with _work(schedules) as work:
        by_keep = await work.advance(
            Seen(FIRST, cron="0 4 * * *", timezone="UTC"), next_run_at=target
        )
        by_cron = await work.advance(Seen(FIRST, timezone="UTC", keep=20), next_run_at=target)
        by_zone = await work.advance(Seen(FIRST, cron="0 4 * * *", keep=20), next_run_at=target)
        row = await work.lock(FIRST)

    assert (by_keep, by_cron, by_zone) == (False, False, False)
    assert row is not None
    assert (row.cron, row.timezone, row.keep, row.next_run_at) == ("0 4 * * *", "UTC", 20, LATER)
    assert row.updated_at == LATER


async def test_다음_실행이_같고_모든_칸이_읽은_값_그대로면_옮겨_적는다(
    schedules: ScheduleStore,
) -> None:
    async with _work(schedules) as work:
        await work.add(_new(FIRST, cron="0 4 * * *", timezone="UTC", keep=20))
    async with _work(schedules) as work:
        moved = await work.advance(
            Seen(FIRST, cron="0 4 * * *", timezone="UTC", keep=20),
            next_run_at=LATER + timedelta(days=1),
        )
    assert moved is True


async def test_없는_예약은_옮겨_적지_않고_거짓을_돌려준다(schedules: ScheduleStore) -> None:
    async with _work(schedules) as work:
        moved = await work.advance(Seen(FIRST), next_run_at=LATER + timedelta(days=1))
    assert moved is False


async def test_같은_읽은_값으로_둘이_동시에_옮기면_하나만_참이다(schedules: ScheduleStore) -> None:
    async with _work(schedules) as work:
        await work.add(_new(FIRST))

    async def move(target: datetime) -> bool:
        async with _work(schedules) as work:
            return await work.advance(Seen(FIRST), next_run_at=target)

    first, second = await asyncio.gather(
        move(LATER + timedelta(days=1)), move(LATER + timedelta(days=2))
    )
    async with _work(schedules) as work:
        row = await work.lock(FIRST)

    assert sorted([first, second]) == [False, True]
    assert row is not None
    assert row.next_run_at in (LATER + timedelta(days=1), LATER + timedelta(days=2))


async def test_블록이_예외로_나오면_그_트랜잭션의_쓰기는_되돌아간다(
    schedules: ScheduleStore,
) -> None:
    async with _work(schedules) as work:
        await work.add(_new(FIRST))
    try:
        async with _work(schedules) as work:
            await work.delete(FIRST)
            await work.add(_new(SECOND))
            raise RuntimeError("일부러 낸 실패")
    except RuntimeError:
        pass
    async with _work(schedules) as work:
        rows = await work.list_all()
    assert [row.id for row in rows] == [FIRST]


async def test_잠근_줄은_트랜잭션이_끝날_때까지_다른_잠금이_기다린다(
    schedules: ScheduleStore,
) -> None:
    async with _work(schedules) as work:
        await work.add(_new(FIRST))

    holder_has_lock = asyncio.Event()
    release_holder = asyncio.Event()
    order: list[str] = []

    async def holder() -> None:
        async with _work(schedules) as work:
            assert await work.lock(FIRST) is not None
            holder_has_lock.set()
            await release_holder.wait()
            order.append("holder 끝")

    async def waiter() -> None:
        await holder_has_lock.wait()
        async with _work(schedules) as work:
            await work.lock(FIRST)
            order.append("waiter 잠금")

    holding = asyncio.create_task(holder())
    waiting = asyncio.create_task(waiter())
    # 쥐는 쪽이 잠금을 얻다 실패하면 이벤트가 서지 않아 영원히 기다리므로, 끝난 쪽의 예외를 먼저
    # 올린다
    ready = asyncio.create_task(holder_has_lock.wait())
    await asyncio.wait({ready, holding}, timeout=10, return_when=asyncio.FIRST_COMPLETED)
    if holding.done():
        holding.result()
    assert holder_has_lock.is_set()
    # 기다리는 쪽이 잠금에 닿을 만큼 흘려 보내도 쥔 쪽이 끝나기 전에는 잠금을 얻지 못한다
    await asyncio.sleep(0.5)
    assert order == []
    release_holder.set()
    await asyncio.wait_for(asyncio.gather(holding, waiting), timeout=10)
    assert order == ["holder 끝", "waiter 잠금"]
