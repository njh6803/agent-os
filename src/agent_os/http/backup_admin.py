"""백업을 다루는 판정: 목록, '지금 백업', 지우기(ADR 0068, 명세 ops-backup-upgrade "관리 경로"·
"층과 포트").

계정의 선례(`agent_os.http.account_admin`)를 따른다. 판정의 규칙(정렬, 쪽 나누기, 요약, 지울 파일을
고르고 404와 409를 가르는 것, 만들기)은 `agent_os.http.backups`의 함수가 갖고, 이 모듈은 그 함수를
포트(`BackupVolume`)와 이어 어느 일을 언제 부를지 정한다. 파일과 잠금과 도구는 포트 뒤에 있다.

**'지금 백업'은 앱의 수명이 소유하는 작업이다.** 요청은 `.backup.lock`을 기다리지 않고 걸어 보아
쥐면 그 작업을 앱의 태스크 그룹에 띄우고 이름을 바로 돌려준다. 쥐지 못하면 다른 백업이나 복원이 도는
중이라 아무것도 만들지 않는다. 작업은 잠금을 쥔 채 끝까지 돌고 마지막에 푼다. 목록이 남은
`.partial`을 치우려고 잠금을 잠깐 쥐는 동안 온 요청도 같은 409를 받는다. 서버가 내려가면 도구를
띄우기 전의 작업은 취소되지만 이미 띄운 도구의 스레드는 되돌릴 수 없어 끝까지 돌고, 잠금은 그
스레드가 끝날 때 푼다. 그 사이 다른 프로세스가 아직 쓰이는 `.partial`을 치우지 못하게 하기 위해서다.
서버가 죽어 남은 `.partial` 은 다음에 뜰 때나 목록을 읽을 때 치운다. 블로킹인 파일과 도구 일은 모두
스레드에서 돌려 이벤트 루프를 막지 않는다.

**도구가 낸 오류 글은 서버의 표준 에러에만 마지막 스무 줄까지 간다.** 실패의 기록과 응답에는 싣지
않는다(원칙 V). 백업이 끝나는 자리에 사람이 없으므로 서버 기록이 그 글을 볼 유일한 자리다.
"""

from __future__ import annotations

import threading
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import datetime
from typing import Literal, TextIO

import anyio
import anyio.to_thread
from anyio.abc import TaskGroup

from agent_os.core.ports import Clock
from agent_os.http.backups import (
    BackupCursor,
    BackupInputs,
    BackupLock,
    BackupResult,
    BackupRow,
    BackupVolume,
    NowTrigger,
    ToDelete,
    VolumeSummary,
    backup_name,
    choose_to_delete,
    make_backup,
    page_of,
    rows_of,
    summary_of,
    sweep_if_free,
    tool_error_tail,
)


@dataclass(frozen=True)
class BackupListing:
    """목록 한 쪽. 행은 정렬된 볼륨 전체에서 자른 것이고 요약은 볼륨 전체의 값이다."""

    rows: list[BackupRow]
    summary: VolumeSummary


@dataclass(frozen=True)
class StartedBackup:
    """띄운 '지금 백업'. 이름은 요청을 받은 때로 짓는다.

    같은 초에 그 이름의 백업이 이미 있으면 새 백업은 만들어지지 않고 번호가 붙은 이름의 실패의
    기록이 남는다. 이 이름의 행은 먼저 있던 백업을 가리킨다.
    """

    name: str


type DeleteOutcome = Literal["deleted", "absent", "running"]


class _Handover:
    """잠금을 푸는 쪽을 한 번만 정하는 표지. 스레드와 이벤트 루프가 서로 다른 스레드에서 부른다."""

    def __init__(self) -> None:
        self._guard = threading.Lock()
        self._owner: Literal["none", "thread", "caller"] = "none"

    def claim_for_thread(self) -> bool:
        """스레드가 도구를 띄워도 되는지. 호출자가 이미 가져갔으면 거짓이다."""
        with self._guard:
            if self._owner == "caller":
                return False
            self._owner = "thread"
            return True

    def claim_for_caller(self) -> bool:
        """호출자가 잠금을 풀어야 하는지. 스레드가 도구를 띄웠으면 그쪽이 풀므로 거짓이다."""
        with self._guard:
            if self._owner == "thread":
                return False
            self._owner = "caller"
            return True


class BackupAdmin:
    """백업 목록과 '지금 백업'과 지우기. 백업을 다룰 권한은 라우터가 먼저 가렸다."""

    def __init__(
        self,
        *,
        volume: BackupVolume,
        clock: Clock,
        inputs: BackupInputs,
        stderr: TextIO,
    ) -> None:
        self._volume = volume
        self._clock = clock
        self._inputs = inputs
        self._stderr = stderr
        self._group: TaskGroup | None = None

    @asynccontextmanager
    async def lifespan(self) -> AsyncGenerator[None]:
        """서버가 뜰 때 '지금 백업'이 돌 자리를 열고, 멈출 때 도는 작업을 취소한다. 라우터의 수명에
        건다."""
        async with anyio.create_task_group() as group:
            self._group = group
            try:
                yield
            finally:
                self._group = None
                group.cancel_scope.cancel()

    async def list(self, *, limit: int, after: BackupCursor | None) -> BackupListing:
        """목록 한 쪽과 볼륨 전체의 요약.

        읽기 전에 남은 `.partial`을 치운다. `.backup.lock`을 기다리지 않고 걸어 보아 쥐었을 때만
        치우므로 지금 만들어지는 것은 그대로 백업 중인 행이다. 치우다 폴더를 쓰지 못해도 목록은
        읽는다.
        """
        await anyio.to_thread.run_sync(self._sweep)
        files = await anyio.to_thread.run_sync(self._volume.files)
        free = await anyio.to_thread.run_sync(self._volume.free_bytes)
        rows = rows_of(files)
        return BackupListing(
            rows=page_of(rows, limit=limit, after=after),
            summary=summary_of(rows, free_bytes=free),
        )

    async def start(self) -> StartedBackup | Literal["busy"]:
        """'지금 백업'을 띄운다. 잠금을 쥐지 못하면 `"busy"`다."""
        started_at = self._clock.now()
        lock = await anyio.to_thread.run_sync(self._lock)
        if lock is None:
            return "busy"
        group = self._group
        if group is None:
            lock.release()
            raise RuntimeError("앱의 수명이 열리지 않았다")
        group.start_soon(self._run, lock, started_at)
        return StartedBackup(name=backup_name(started_at))

    async def delete(self, name: str) -> DeleteOutcome:
        """그 이름의 `.tar`나 `.failed.json` 하나를 지운다. 없으면 `"absent"`, 만드는 중이면
        `"running"`이고 아무것도 지우지 않는다. 치우기는 부르지 않는다."""
        files = await anyio.to_thread.run_sync(self._volume.files)
        chosen = choose_to_delete(files, name)
        if isinstance(chosen, ToDelete):
            await anyio.to_thread.run_sync(self._volume.remove, chosen.filename)
            return "deleted"
        return chosen

    def _sweep(self) -> None:
        try:
            sweep_if_free(self._volume, self._clock)
        except FileNotFoundError:
            pass  # 백업 폴더가 아직 없다. 치울 것이 없고 목록은 빈 채로 나온다
        except OSError as error:
            self._stderr.write(f"만들다 만 것을 치우지 못했다({type(error).__name__}).\n")

    def _lock(self) -> BackupLock | None:
        self._volume.prepare()
        return self._volume.try_lock()

    async def _run(self, lock: BackupLock, started_at: datetime) -> None:
        """잠금을 쥔 채 백업 하나를 만든다. 어떻게 끝나든 잠금은 푼다.

        잠금을 푸는 쪽은 둘 가운데 하나다. 스레드가 도구를 띄웠으면 스레드가 끝날 때 풀고, 띄우기
        전에 취소됐으면 여기서 푼다. 취소가 스레드를 되돌리지 못하므로 취소됐다고 바로 풀면 도구가
        아직 `.partial`을 쓰는 동안 다른 프로세스가 그것을 치울 수 있다. 어느 쪽이 풀지는 한 번만
        정해진다.
        """
        handover = _Handover()
        try:
            result = await anyio.to_thread.run_sync(
                self._make_and_release, lock, started_at, handover, abandon_on_cancel=True
            )
            if result is not None and result.reason is not None:
                for line in tool_error_tail(result.tool_error):
                    self._stderr.write(f"  {line}\n")
                self._stderr.write(f"지금 백업을 만들지 못했다: {result.reason}\n")
        except Exception as error:
            # 이 작업이 던지면 앱의 태스크 그룹이 무너져 서버가 선다. 값을 되울리지 않게 종류만
            # 적는다
            self._stderr.write(f"지금 백업이 멈췄다({type(error).__name__}).\n")
        finally:
            if handover.claim_for_caller():
                lock.release()

    def _make_and_release(
        self, lock: BackupLock, started_at: datetime, handover: _Handover
    ) -> BackupResult | None:
        """스레드에서 도는 몸통. 도구를 띄우기 전에 이미 취소됐으면 아무것도 하지 않는다."""
        if not handover.claim_for_thread():
            return None
        try:
            return self._make(started_at)
        finally:
            lock.release()

    def _make(self, started_at: datetime) -> BackupResult:
        return make_backup(
            self._volume,
            self._clock,
            trigger=NowTrigger(kind="now"),
            product_version=self._inputs.product_version,
            trace_format=self._inputs.trace_format,
            plugins_root=self._inputs.plugins_root,
            traces=self._inputs.traces,
            started_at=started_at,
        )
