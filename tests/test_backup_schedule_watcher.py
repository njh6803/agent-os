"""예약을 지켜보는 작업(`agent_os.http.backup_watcher`)을 진짜 어댑터에 붙여 본다(명세
ops-backup-upgrade Testing Decisions 3).

예약 표는 시험마다 복제한 테스트 데이터베이스이고 백업은 임시 폴더와 테스트 컨테이너 안에서 부르는
도구(`tests/backup_tools.py`)로 진짜로 만든다. 시험이 정하는 것은 시계와 잠드는 함수 둘이다. 잠드는
함수는 시험이 깨기를 하나씩 허락하는 대역이라, 지켜보는 작업이 한 바퀴를 마치고 다시 잠드는 순간이
"한 바퀴가 끝났다"는 신호다. 시간대 사례(서울의 하루 간격, 뉴욕의 가을과 봄 서머타임)는 프로브
`cron_library`의 사례를 옮겼다. 서울에는 서머타임이 없고 프로브의 서울 사례는 주간이라, 여기서는
시간대를 붙여 하루 간격으로 센다. 시간대 사례는 백업 폴더의 잠금을 시험이 쥐어, 때가 될 때마다
건너뛴 기록(그 때를 든 트리거)이 남게 해서 읽는다. 진짜 백업을 사례마다 여러 번 만들지 않으려는
것이다.
"""

from __future__ import annotations

import io
import json
import tarfile
import threading
from collections.abc import AsyncGenerator, AsyncIterator, Awaitable, Callable, Iterable, Sequence
from contextlib import AbstractAsyncContextManager, asynccontextmanager
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

import anyio
import pytest_asyncio
from anyio.streams.memory import MemoryObjectReceiveStream, MemoryObjectSendStream
from tests.backup_tools import tooling_for
from tools.database_for_tests import ScopedDatabase

from agent_os.adapters.backups import LocalBackups
from agent_os.adapters.postgres.database import PostgresDatabase, parse_database_url
from agent_os.http.backup_schedule_admin import ScheduleAdmin, ScheduleView
from agent_os.http.backup_schedules import NewSchedule, ScheduleRow, ScheduleStore, ScheduleWork
from agent_os.http.backup_watcher import ScheduleWatcher
from agent_os.http.backups import (
    BackupInputs,
    BackupLock,
    BackupVolume,
    CommandTrigger,
    CreateOutcome,
    NowTrigger,
    ScheduleTrigger,
    StoredFile,
    finished_bytes,
    manifest_bytes,
)
from agent_os.sdk import RunId

SKIPPED = "다른 백업이나 복원이 도는 중이라 건너뛰었다."
START = datetime(2026, 12, 9, 2, 0, 0, tzinfo=UTC)
THREE = datetime(2026, 12, 9, 3, 0, 0, tzinfo=UTC)
TIME_STAMP = "%Y%m%dT%H%M%SZ"
WAIT_SECONDS = 30.0


class MovableClock:
    """시험이 옮기는 시계."""

    def __init__(self, at: datetime) -> None:
        self.at = at

    def now(self) -> datetime:
        return self.at

    def new_run_id(self) -> RunId:
        return RunId("run-unused")


class Stepper:
    """잠드는 함수의 대역. 부르면 잠들 초를 알리고 시험이 깨우기 전에는 돌아오지 않는다.

    지켜보는 작업이 한 바퀴를 마치면 잠든다. 그래서 `idle`이 돌아온 것이 한 바퀴가 끝났다는
    신호이고, 기다리지 않아야 할 일(백업의 끝)을 기다리면 `idle`이 돌아오지 못해 시험이 실패한다.
    """

    def __init__(self, clock: MovableClock) -> None:
        self._clock = clock
        self.asked: list[float] = []
        self._asks_in: MemoryObjectSendStream[float]
        self._asks_out: MemoryObjectReceiveStream[float]
        self._asks_in, self._asks_out = anyio.create_memory_object_stream[float](100)
        self._wakes_in: MemoryObjectSendStream[None]
        self._wakes_out: MemoryObjectReceiveStream[None]
        self._wakes_in, self._wakes_out = anyio.create_memory_object_stream[None](100)

    async def sleep(self, seconds: float) -> None:
        self.asked.append(seconds)
        await self._asks_in.send(seconds)
        await self._wakes_out.receive()

    async def idle(self) -> float:
        """지켜보는 작업이 다시 잠들기를 기다려 그 잠들 초를 돌려준다."""
        with anyio.fail_after(WAIT_SECONDS):
            return await self._asks_out.receive()

    async def wake(self, at: datetime | None = None) -> float:
        """시계를 `at`으로 옮기고(주면) 깨운 뒤, 한 바퀴를 마치고 다시 잠들 때까지 기다린다."""
        if at is not None:
            self._clock.at = at
        await self._wakes_in.send(None)
        return await self.idle()


class Folders:
    """시험이 쓰는 폴더 셋. 플러그인과 트레이스에는 파일 하나씩 둔다."""

    def __init__(self, root: Path) -> None:
        self.plugins = root / "plugins"
        self.traces = root / "traces"
        self.backups = root / "backups"
        (self.plugins / "agents").mkdir(parents=True)
        (self.plugins / "agents" / "plugin.toml").write_text("name = 'x'\n", encoding="utf-8")
        self.traces.mkdir()
        (self.traces / "run-1.jsonl").write_text('{"schema_version": "3"}\n', encoding="utf-8")
        self.backups.mkdir()

    def names(self) -> list[str]:
        """백업 폴더의 파일 이름들. 잠금 파일은 뺀다."""
        return sorted(p.name for p in self.backups.iterdir() if p.name != ".backup.lock")

    def tars(self) -> list[str]:
        return [name for name in self.names() if name.endswith(".tar")]

    def records(self) -> list[str]:
        return [name for name in self.names() if name.endswith(".failed.json")]

    def record(self, name: str) -> dict[str, object]:
        loaded: dict[str, object] = json.loads((self.backups / name).read_text(encoding="utf-8"))
        return loaded

    def trigger_of(self, name: str) -> dict[str, object]:
        """실패의 기록에 든 트리거."""
        loaded: dict[str, dict[str, object]] = json.loads(
            (self.backups / name).read_text(encoding="utf-8")
        )
        return loaded["trigger"]

    def manifest(self, name: str) -> dict[str, object]:
        with tarfile.open(self.backups / name, mode="r:") as archive:
            member = archive.extractfile("manifest.json")
            assert member is not None
            loaded: dict[str, object] = json.loads(member.read().decode("utf-8"))
            return loaded


def stamp(moment: datetime) -> str:
    return moment.astimezone(UTC).strftime(TIME_STAMP)


def _ignore(_message: str) -> None:
    """기다린다는 알림을 찍지 않는다."""


@dataclass
class Rig:
    """시험 한 건이 쓰는 것 모두."""

    clock: MovableClock
    stepper: Stepper
    folders: Folders
    volume: BackupVolume
    schedules: ScheduleStore
    admin: ScheduleAdmin
    stderr: io.StringIO

    def watcher(
        self, *, schedules: ScheduleStore | None = None, volume: BackupVolume | None = None
    ) -> ScheduleWatcher:
        return ScheduleWatcher(
            schedules=self.schedules if schedules is None else schedules,
            volume=self.volume if volume is None else volume,
            clock=self.clock,
            inputs=BackupInputs(
                product_version="0.1.0-test",
                trace_format="3",
                plugins_root=self.folders.plugins,
                traces=self.folders.traces,
            ),
            sleep=self.stepper.sleep,
            stderr=self.stderr,
        )

    async def next_run_of(self, schedule_id: UUID) -> datetime | None:
        async with self.schedules.transaction() as work:
            row = await work.lock(schedule_id)
        assert row is not None
        return row.next_run_at

    async def exists(self, schedule_id: UUID) -> bool:
        async with self.schedules.transaction() as work:
            return await work.lock(schedule_id) is not None

    async def settled(self) -> None:
        """도는 백업이 끝나 `.backup.lock`이 풀리기를 기다린다. 보관 수를 넘는 것을 지우는 일도
        그 잠금 안이라 이 신호 뒤에 끝나 있다."""

        def free() -> bool:
            lock = LocalBackups(self.folders.backups).try_lock()
            if lock is None:
                return False
            lock.release()
            return True

        await wait_for(free)


async def wait_for(condition: Callable[[], bool], seconds: float = WAIT_SECONDS) -> None:
    with anyio.fail_after(seconds):
        while not condition():
            await anyio.sleep(0.05)


@pytest_asyncio.fixture
async def rig(database: ScopedDatabase, tmp_path: Path) -> AsyncIterator[Rig]:
    url = parse_database_url(database.address.text_for(database.name))
    assert url is not None
    adapter = PostgresDatabase(url, notice=_ignore)
    schedules: ScheduleStore = adapter.backup_schedules()
    folders = Folders(tmp_path)
    real = tooling_for(database)
    volume: BackupVolume = LocalBackups(
        folders.backups, tool_prefix=real.prefix, connection=real.connection
    )
    clock = MovableClock(START)
    try:
        yield Rig(
            clock=clock,
            stepper=Stepper(clock),
            folders=folders,
            volume=volume,
            schedules=schedules,
            admin=ScheduleAdmin(schedules=schedules, volume=volume, clock=clock),
            stderr=io.StringIO(),
        )
    finally:
        await adapter.close()


def seed_backup(
    folders: Folders, started_at: datetime, trigger: ScheduleTrigger | NowTrigger | CommandTrigger
) -> str:
    """머리 정보와 끝 표지만 든 성공한 백업을 폴더에 놓는다. 이름을 돌려준다."""
    name = f"agent-os-backup-{stamp(started_at)}"
    members = {
        "manifest.json": manifest_bytes(
            started_at=started_at,
            product_version="0.1.0-test",
            schema_revision="0003",
            trace_format="3",
            trigger=trigger,
        ),
        "finished.json": finished_bytes(started_at + timedelta(seconds=5)),
    }
    with tarfile.open(folders.backups / f"{name}.tar", mode="w") as archive:
        for member, data in members.items():
            info = tarfile.TarInfo(member)
            info.size = len(data)
            archive.addfile(info, io.BytesIO(data))
    return f"{name}.tar"


def schedule_trigger(schedule_id: UUID | str) -> ScheduleTrigger:
    return ScheduleTrigger(
        kind="schedule",
        schedule_id=str(schedule_id),
        cron="0 3 * * *",
        timezone="UTC",
        scheduled_for="2026-12-01T03:00:00Z",
    )


# --- 때가 되면 만든다 ----------------------------------------------------------------------------


async def test_때가_되면_백업이_만들어지고_다음_실행이_그다음_때로_옮겨진다(rig: Rig) -> None:
    view = await rig.admin.create(cron="0 3 * * *", timezone="UTC", keep=8)
    async with rig.watcher().lifespan():
        assert await rig.stepper.idle() == 60.0  # 한 시간 뒤라 60초에서 끊어 깬다
        assert rig.folders.names() == []
        assert await rig.stepper.wake(THREE) == 60.0
        await rig.settled()

    assert rig.folders.names() == ["agent-os-backup-20261209T030000Z.tar"]
    manifest = rig.folders.manifest("agent-os-backup-20261209T030000Z.tar")
    assert manifest["trigger"] == {
        "kind": "schedule",
        "schedule_id": str(view.id),
        "cron": "0 3 * * *",
        "timezone": "UTC",
        "scheduled_for": "2026-12-09T03:00:00Z",
    }
    assert manifest["started_at"] == "2026-12-09T03:00:00Z"
    assert await rig.next_run_of(view.id) == THREE + timedelta(days=1)


async def test_다음_때가_가까우면_그때까지만_잠들고_멀면_60초에서_깬다(rig: Rig) -> None:
    await rig.admin.create(cron="*/1 * * * *", timezone="UTC", keep=8)
    async with rig.watcher().lifespan():
        assert await rig.stepper.idle() == 60.0  # 다음 때 02:01:00까지 60초
        # 40초 뒤에 깨면 아직 때가 아니고 남은 20초만 잠든다
        assert await rig.stepper.wake(START + timedelta(seconds=40)) == 20.0
    assert rig.folders.names() == []


async def test_보관_수를_넘는_그_예약의_성공한_백업만_오래된_것부터_지워진다(rig: Rig) -> None:
    view = await rig.admin.create(cron="0 3 * * *", timezone="UTC", keep=2)
    own = schedule_trigger(view.id)
    old_one = seed_backup(rig.folders, datetime(2026, 12, 6, 3, tzinfo=UTC), own)
    old_two = seed_backup(rig.folders, datetime(2026, 12, 7, 3, tzinfo=UTC), own)
    now_trigger = NowTrigger(kind="now")
    command_trigger = CommandTrigger(kind="command")
    others = [
        seed_backup(rig.folders, datetime(2026, 11, 1, 3, tzinfo=UTC), schedule_trigger(uuid4())),
        seed_backup(rig.folders, datetime(2026, 11, 2, 3, tzinfo=UTC), now_trigger),
        seed_backup(rig.folders, datetime(2026, 11, 3, 3, tzinfo=UTC), command_trigger),
    ]
    record = "agent-os-backup-20261105T030000Z.failed.json"
    (rig.folders.backups / record).write_text(
        json.dumps(
            {
                "format": 1,
                "side": "agent-os",
                "started_at": "2026-11-05T03:00:00Z",
                "finished_at": "2026-11-05T03:00:01Z",
                "trigger": schedule_trigger(view.id).model_dump(mode="json"),
                "reason": "디스크에 자리가 없다.",
            }
        ),
        encoding="utf-8",
    )
    async with rig.watcher().lifespan():
        await rig.stepper.idle()
        await rig.stepper.wake(THREE)
        await rig.settled()
        assert old_one not in rig.folders.names()
        assert old_two in rig.folders.names()
        await rig.stepper.wake(THREE + timedelta(days=1))
        await rig.settled()

    assert rig.folders.tars() == sorted(
        [
            *others,
            "agent-os-backup-20261209T030000Z.tar",
            "agent-os-backup-20261210T030000Z.tar",
        ]
    )
    assert record in rig.folders.names()


# --- 건너뛰는 때 ---------------------------------------------------------------------------------


async def test_잠금이_잡혀_있으면_건너뛰었다는_실패의_기록이_번호_2로_남고_다음_실행은_옮겨진다(
    rig: Rig,
) -> None:
    view = await rig.admin.create(cron="0 3 * * *", timezone="UTC", keep=8)
    other_process = LocalBackups(rig.folders.backups).try_lock()
    assert other_process is not None
    try:
        async with rig.watcher().lifespan():
            await rig.stepper.idle()
            await rig.stepper.wake(THREE)
    finally:
        other_process.release()

    assert rig.folders.tars() == []
    assert rig.folders.records() == ["agent-os-backup-20261209T030000Z-2.failed.json"]
    record = rig.folders.record("agent-os-backup-20261209T030000Z-2.failed.json")
    assert record["reason"] == SKIPPED
    assert record["started_at"] == "2026-12-09T03:00:00Z"
    assert record["trigger"] == {
        "kind": "schedule",
        "schedule_id": str(view.id),
        "cron": "0 3 * * *",
        "timezone": "UTC",
        "scheduled_for": "2026-12-09T03:00:00Z",
    }
    assert await rig.next_run_of(view.id) == THREE + timedelta(days=1)


async def test_같은_때가_된_예약_셋은_백업_하나와_건너뛴_기록_둘을_남긴다(rig: Rig) -> None:
    views: list[ScheduleView] = []
    for _ in range(3):
        views.append(await rig.admin.create(cron="0 3 * * *", timezone="UTC", keep=8))
        rig.clock.at += timedelta(seconds=1)  # 만든 차례가 갈리도록
    rig.clock.at = START
    async with rig.watcher().lifespan():
        await rig.stepper.idle()
        await rig.stepper.wake(THREE)
        await rig.settled()

    assert rig.folders.names() == [
        "agent-os-backup-20261209T030000Z-2.failed.json",
        "agent-os-backup-20261209T030000Z-3.failed.json",
        "agent-os-backup-20261209T030000Z.tar",
    ]
    made = rig.folders.manifest("agent-os-backup-20261209T030000Z.tar")["trigger"]
    assert isinstance(made, dict)
    assert made["schedule_id"] == str(views[0].id)
    skipped = {str(rig.folders.trigger_of(name)["schedule_id"]) for name in rig.folders.records()}
    assert skipped == {str(views[1].id), str(views[2].id)}
    for view in views:
        assert await rig.next_run_of(view.id) == THREE + timedelta(days=1)


async def test_꺼진_예약은_돌지_않는다(rig: Rig) -> None:
    view = await rig.admin.create(cron="0 3 * * *", timezone="UTC", keep=8)
    await rig.admin.set_enabled(view.id, enabled=False)
    async with rig.watcher().lifespan():
        assert await rig.stepper.idle() == 60.0
        await rig.stepper.wake(THREE + timedelta(days=3))
        await rig.settled()

    assert rig.folders.names() == []
    assert await rig.next_run_of(view.id) is None


async def test_뜰_때_지난_때는_건너뛰고_다음_실행을_지금부터_다시_센다(rig: Rig) -> None:
    view = await rig.admin.create(cron="0 3 * * *", timezone="UTC", keep=8)
    off = await rig.admin.create(cron="0 4 * * *", timezone="UTC", keep=8)
    await rig.admin.set_enabled(off.id, enabled=False)
    # 서버가 꺼져 있던 동안에 때가 지났다. 12-09 03:00이 지나 12-09 10:00에 서버가 뜬다
    rig.clock.at = datetime(2026, 12, 9, 10, 0, tzinfo=UTC)
    async with rig.watcher().lifespan():
        assert await rig.stepper.idle() == 60.0

    assert rig.folders.names() == []
    assert await rig.next_run_of(view.id) == datetime(2026, 12, 10, 3, 0, tzinfo=UTC)
    assert await rig.next_run_of(off.id) is None


async def test_다음_실행이_10분_넘게_지난_켜진_예약은_제때_돌지_않은_것으로_나온다(
    rig: Rig,
) -> None:
    view = await rig.admin.create(cron="0 3 * * *", timezone="UTC", keep=8)
    rig.clock.at = THREE + timedelta(minutes=11)  # 지켜보는 작업이 없어 지난 채로 있다
    (stuck,) = await rig.admin.list()
    assert stuck.missed_at == THREE
    # 지켜보는 작업이 뜨면 지난 때를 건너뛰고 다음 실행이 미래로 옮겨져 더는 지난 것이 아니다
    async with rig.watcher().lifespan():
        await rig.stepper.idle()
        (caught,) = await rig.admin.list()
    assert caught.id == view.id
    assert caught.missed_at is None


# --- 읽은 뒤 바뀐 예약 ---------------------------------------------------------------------------


class HookedWork:
    """옮겨 적기 직전에 시험이 정한 일을 하는 작업 객체. 나머지는 그대로 넘긴다."""

    def __init__(self, inner: ScheduleWork, hook: Callable[[], Awaitable[None]]) -> None:
        self._inner = inner
        self._hook = hook

    async def list_all(self) -> Sequence[ScheduleRow]:
        return await self._inner.list_all()

    async def lock(self, schedule_id: UUID) -> ScheduleRow | None:
        return await self._inner.lock(schedule_id)

    async def add(self, schedule: NewSchedule) -> None:
        await self._inner.add(schedule)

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
        await self._inner.update(
            schedule_id,
            cron=cron,
            timezone=timezone,
            keep=keep,
            enabled=enabled,
            next_run_at=next_run_at,
            at=at,
        )

    async def delete(self, schedule_id: UUID) -> None:
        await self._inner.delete(schedule_id)

    async def advance(self, seen: ScheduleRow, *, next_run_at: datetime) -> bool:
        await self._hook()
        return await self._inner.advance(seen, next_run_at=next_run_at)


class HookedStore:
    """작업 객체가 `HookedWork`인 예약 표. 시험이 지켜보는 작업이 예약을 읽은 뒤의 변화를 낸다."""

    def __init__(self, inner: ScheduleStore, hook: Callable[[], Awaitable[None]]) -> None:
        self._inner = inner
        self._hook = hook

    def transaction(self) -> AbstractAsyncContextManager[ScheduleWork]:
        return self._open()

    @asynccontextmanager
    async def _open(self) -> AsyncGenerator[HookedWork]:
        async with self._inner.transaction() as work:
            yield HookedWork(work, self._hook)


def once(action: Callable[[], Awaitable[None]]) -> Callable[[], Awaitable[None]]:
    """처음 부를 때만 `action`을 하는 함수."""
    done = False

    async def run() -> None:
        nonlocal done
        if done:
            return
        done = True
        await action()

    return run


async def _change_after_read(rig: Rig, change: Callable[[UUID], Awaitable[None]]) -> UUID:
    """때가 된 예약을 지켜보는 작업이 읽은 뒤, 옮겨 적기 직전에 `change`를 한 채로 한 바퀴를
    돈다."""
    view = await rig.admin.create(cron="0 3 * * *", timezone="UTC", keep=8)

    async def hook() -> None:
        await change(view.id)

    store = HookedStore(rig.schedules, once(hook))
    async with rig.watcher(schedules=store).lifespan():
        await rig.stepper.idle()
        await rig.stepper.wake(THREE)
        await rig.settled()
    return view.id


async def test_읽은_뒤_꺼진_예약은_백업도_기록도_없고_다음_실행이_빈_채로_남는다(rig: Rig) -> None:
    async def turn_off(schedule_id: UUID) -> None:
        await rig.admin.set_enabled(schedule_id, enabled=False)

    schedule_id = await _change_after_read(rig, turn_off)

    assert rig.folders.names() == []
    assert await rig.next_run_of(schedule_id) is None


async def test_읽은_뒤_지워진_예약은_백업도_기록도_없다(rig: Rig) -> None:
    async def remove(schedule_id: UUID) -> None:
        await rig.admin.delete(schedule_id)

    schedule_id = await _change_after_read(rig, remove)

    assert rig.folders.names() == []
    assert not await rig.exists(schedule_id)


async def test_읽은_뒤_고쳐진_예약은_백업도_기록도_없고_새_다음_실행이_덮이지_않는다(
    rig: Rig,
) -> None:
    async def edit(schedule_id: UUID) -> None:
        await rig.admin.update(schedule_id, cron="0 5 * * *", timezone="UTC", keep=8)

    schedule_id = await _change_after_read(rig, edit)

    assert rig.folders.names() == []
    # 고치기가 새로 센 다음 실행(그날 05:00)이 옛 표현식으로 센 다음 날 03:00에 덮이지 않았다
    assert await rig.next_run_of(schedule_id) == datetime(2026, 12, 9, 5, 0, tzinfo=UTC)


async def test_읽은_뒤_보관_수만_고쳐져_다음_실행이_그대로여도_옛_값으로_백업을_띄우지_않는다(
    rig: Rig,
) -> None:
    """고치기가 다음 실행을 그대로 두는 때(02:59에 보관 수만 고친 경우)에도 감시 작업은 읽었던
    줄과 달라진 것을 알아본다. 안 그러면 옛 보관 수 1로 성공한 백업을 지운다."""
    stale = datetime(2026, 12, 9, 3, 0, tzinfo=UTC)

    async def edit_keep_only(schedule_id: UUID) -> None:
        async with rig.schedules.transaction() as work:
            await work.update(
                schedule_id,
                cron="0 3 * * *",
                timezone="UTC",
                keep=20,
                enabled=True,
                next_run_at=stale,
                at=stale,
            )

    schedule_id = await _change_after_read(rig, edit_keep_only)

    assert rig.folders.names() == []
    # 줄은 사람이 고친 그대로이고, 다음 바퀴가 새 보관 수로 다시 집는다
    assert await rig.next_run_of(schedule_id) == stale


# --- 서머타임 ------------------------------------------------------------------------------------


async def _scheduled_for_when_busy(rig: Rig, schedule_id: UUID, times: int) -> list[str]:
    """백업 폴더의 잠금을 쥔 채 때를 `times`번 지나 보내 건너뛴 기록이 든 `scheduled_for`를 모은다.

    때마다 시계를 그 예약의 다음 실행 시각으로 옮긴다.
    """
    holder = LocalBackups(rig.folders.backups).try_lock()
    assert holder is not None
    try:
        async with rig.watcher().lifespan():
            await rig.stepper.idle()
            for _ in range(times):
                due = await rig.next_run_of(schedule_id)
                assert due is not None
                await rig.stepper.wake(due)
    finally:
        holder.release()
    found: list[str] = []
    for name in rig.folders.records():
        found.append(str(rig.folders.trigger_of(name)["scheduled_for"]))
    return sorted(found)


def _local(scheduled_for: str, zone: str) -> str:
    moment = datetime.strptime(scheduled_for, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=UTC)
    return moment.astimezone(ZoneInfo(zone)).strftime("%m-%d %H:%M")


async def test_서울의_매일_0430은_서울_시각으로_하루_간격으로_돈다(rig: Rig) -> None:
    rig.clock.at = datetime(2026, 12, 9, 12, 0, tzinfo=UTC)  # 서울 21:00
    view = await rig.admin.create(cron="30 4 * * *", timezone="Asia/Seoul", keep=8)

    found = await _scheduled_for_when_busy(rig, view.id, 2)

    assert found == ["2026-12-09T19:30:00Z", "2026-12-10T19:30:00Z"]
    assert [_local(moment, "Asia/Seoul") for moment in found] == ["12-10 04:30", "12-11 04:30"]


async def test_뉴욕의_가을에_두_번_오는_0130은_그날_한_번만_돈다(rig: Rig) -> None:
    rig.clock.at = datetime(2026, 10, 30, 16, 0, tzinfo=UTC)  # 뉴욕 12:00(EDT)
    view = await rig.admin.create(cron="30 1 * * *", timezone="America/New_York", keep=8)

    found = await _scheduled_for_when_busy(rig, view.id, 3)

    # 11월 1일 01:30은 시계가 되돌아 두 번(05:30Z의 EDT와 06:30Z의 EST) 오지만 한 번만 돈다
    assert found == ["2026-10-31T05:30:00Z", "2026-11-01T05:30:00Z", "2026-11-02T06:30:00Z"]
    assert [_local(moment, "America/New_York") for moment in found] == [
        "10-31 01:30",
        "11-01 01:30",
        "11-02 01:30",
    ]


async def test_뉴욕의_봄에_없는_0230은_그날_03시대에_한_번_돈다(rig: Rig) -> None:
    rig.clock.at = datetime(2026, 3, 6, 17, 0, tzinfo=UTC)  # 뉴욕 12:00(EST)
    view = await rig.admin.create(cron="30 2 * * *", timezone="America/New_York", keep=8)

    found = await _scheduled_for_when_busy(rig, view.id, 3)

    hours = [_local(moment, "America/New_York") for moment in found]
    assert [text.split()[0] for text in hours] == ["03-07", "03-08", "03-09"]
    assert [text.split()[1].split(":")[0] for text in hours] == ["02", "03", "02"]


# --- 읽을 수 없는 예약 ---------------------------------------------------------------------------


@dataclass(frozen=True)
class NewRow:
    id: UUID
    cron: str
    timezone: str
    keep: int
    next_run_at: datetime | None
    created_at: datetime


async def test_다음_때를_셀_수_없는_예약_하나가_다른_예약의_백업을_막지_않고_서버를_멈추지_않는다(
    rig: Rig,
) -> None:
    good = await rig.admin.create(cron="0 3 * * *", timezone="UTC", keep=8)
    bad = uuid4()
    # 다른 서버에서 옮겨 온 표처럼 이 서버가 모르는 시간대가 든 줄이다
    async with rig.schedules.transaction() as work:
        schedule: NewSchedule = NewRow(
            id=bad,
            cron="0 3 * * *",
            timezone="Mars/Base",
            keep=8,
            next_run_at=THREE,
            created_at=START,
        )
        await work.add(schedule)
    async with rig.watcher().lifespan():
        await rig.stepper.idle()  # 뜰 때 그 줄을 세지 못해도 서버는 뜬다
        assert await rig.stepper.wake(THREE) == 60.0  # 풀리지 않는 줄이 있으면 60초 뒤에 다시 본다
        await rig.settled()
        assert len(rig.folders.tars()) == 1
        # 다음 바퀴에도 살아 있다
        assert await rig.stepper.wake(THREE + timedelta(seconds=60)) == 60.0

    assert str(bad) in rig.stderr.getvalue()
    assert "Mars/Base" not in rig.stderr.getvalue()
    assert await rig.next_run_of(good.id) == THREE + timedelta(days=1)


# --- 백업의 끝을 기다리지 않는다 -----------------------------------------------------------------


class HoldingVolume:
    """`create`가 시험이 풀 때까지 멈추는 백업 볼륨. 나머지는 그대로 넘긴다."""

    def __init__(self, inner: BackupVolume) -> None:
        self._inner = inner
        self.entered = threading.Event()
        self.release = threading.Event()

    def prepare(self) -> None:
        self._inner.prepare()

    def try_lock(self) -> BackupLock | None:
        return self._inner.try_lock()

    def try_server_lock(self) -> BackupLock | None:
        return self._inner.try_server_lock()

    def files(self) -> Sequence[StoredFile]:
        return self._inner.files()

    def create(
        self,
        name: str,
        *,
        make_manifest: Callable[[str], bytes],
        make_finished: Callable[[], bytes],
        plugins_root: Path,
        traces: Path,
    ) -> CreateOutcome:
        self.entered.set()
        assert self.release.wait(WAIT_SECONDS), "시험이 백업을 풀지 않았다"
        return self._inner.create(
            name,
            make_manifest=make_manifest,
            make_finished=make_finished,
            plugins_root=plugins_root,
            traces=traces,
        )

    def remove_partial(self, name: str) -> None:
        self._inner.remove_partial(name)

    def write_failure(self, stems: Iterable[str], content: bytes) -> str:
        return self._inner.write_failure(stems, content)

    def remove(self, filename: str) -> None:
        self._inner.remove(filename)

    def free_bytes(self) -> int:
        return self._inner.free_bytes()


async def test_첫_백업이_끝나기를_기다리지_않고_다른_예약은_건너뛴_기록을_남긴다(rig: Rig) -> None:
    first = await rig.admin.create(cron="0 3 * * *", timezone="UTC", keep=8)
    rig.clock.at += timedelta(seconds=1)
    second = await rig.admin.create(cron="0 3 * * *", timezone="UTC", keep=8)
    rig.clock.at = START
    holding = HoldingVolume(rig.volume)
    async with rig.watcher(volume=holding).lifespan():
        await rig.stepper.idle()
        # 첫 백업이 도구 자리에서 멈춰 있는데도 한 바퀴가 끝난다. 끝을 기다렸다면 여기서 시간이
        # 다 간다
        await rig.stepper.wake(THREE)
        await wait_for(holding.entered.is_set)
        assert rig.folders.tars() == []
        assert rig.folders.records() == ["agent-os-backup-20261209T030000Z-2.failed.json"]
        for view in (first, second):
            assert await rig.next_run_of(view.id) == THREE + timedelta(days=1)
        holding.release.set()
        await rig.settled()

    assert rig.folders.tars() == ["agent-os-backup-20261209T030000Z.tar"]


class CountingLocks(HoldingVolume):
    """잠금을 걸어 본 횟수를 세는 볼륨. 첫 백업은 멈추지 않고 곧바로 만든다."""

    def __init__(self, inner: BackupVolume) -> None:
        super().__init__(inner)
        self.release.set()
        self.attempts = 0

    def try_lock(self) -> BackupLock | None:
        self.attempts += 1
        return super().try_lock()


async def test_같은_바퀴에서_백업을_띄웠으면_뒤의_예약은_잠금을_걸어_보지_않고_건너뛴다(
    rig: Rig,
) -> None:
    # 앞 백업이 벌써 끝나 잠금이 풀렸어도 같은 때의 이름(`…Z.tar`)을 또 만들 수 없으므로, 뒤의
    # 예약은 "이미 있다"로 실패하지 않고 건너뛴 기록을 남긴다
    for _ in range(2):
        await rig.admin.create(cron="0 3 * * *", timezone="UTC", keep=8)
        rig.clock.at += timedelta(seconds=1)
    rig.clock.at = START
    counting = CountingLocks(rig.volume)
    async with rig.watcher(volume=counting).lifespan():
        await rig.stepper.idle()
        await rig.stepper.wake(THREE)
        await rig.settled()

    assert counting.attempts == 1
    assert rig.folders.names() == [
        "agent-os-backup-20261209T030000Z-2.failed.json",
        "agent-os-backup-20261209T030000Z.tar",
    ]


async def test_서버가_내려가도_이미_띄운_백업은_끝까지_돌고_잠금은_그때_풀린다(rig: Rig) -> None:
    await rig.admin.create(cron="0 3 * * *", timezone="UTC", keep=8)
    holding = HoldingVolume(rig.volume)
    with anyio.fail_after(WAIT_SECONDS):
        async with rig.watcher(volume=holding).lifespan():
            await rig.stepper.idle()
            await rig.stepper.wake(THREE)
            await wait_for(holding.entered.is_set)
        # 수명이 닫혔다. 멈춘 백업을 기다리지 않고 돌아왔다

    # 도구를 띄운 스레드를 되돌릴 수 없어 그 스레드가 끝날 때까지 잠금이 이어진다. 다른 프로세스가
    # 아직 쓰이는 `.partial`을 치우지 못한다
    assert LocalBackups(rig.folders.backups).try_lock() is None
    holding.release.set()
    await rig.settled()
    assert rig.folders.tars() == ["agent-os-backup-20261209T030000Z.tar"]
