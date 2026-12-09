"""잠금을 쥔 채 백업 하나를 만드는 일(ADR 0068, 명세 ops-backup-upgrade "층과 포트").

'지금 백업'(`agent_os.http.backup_admin`)과 예약 백업(`agent_os.http.backup_watcher`)이 같이 쓴다.
두 쪽이 다른 것은 트리거와 끝난 뒤에 할 일뿐이고, 잠금을 어떻게 넘기고 푸는지는 같아야 해서 한
곳에 둔다.

**잠금을 푸는 쪽은 둘 가운데 하나다.** 스레드가 도구를 띄웠으면 스레드가 끝날 때 풀고, 띄우기
전에 취소됐으면 부른 쪽이 푼다. 취소가 스레드를 되돌리지 못하므로 취소됐다고 바로 풀면 도구가
아직 `.partial`을 쓰는 동안 다른 프로세스가 그것을 치울 수 있다. 어느 쪽이 풀지는 한 번만 정해진다.

**도구가 낸 오류 글은 서버의 표준 에러에만 마지막 스무 줄까지 간다.** 실패의 기록과 응답에는 싣지
않는다(원칙 V). 백업이 끝나는 자리에 사람이 없으므로 서버 기록이 그 글을 볼 유일한 자리다.
"""

from __future__ import annotations

import threading
from collections.abc import Callable
from datetime import datetime
from typing import Literal, TextIO

import anyio.to_thread

from agent_os.core.ports import Clock
from agent_os.http.backups import (
    BackupInputs,
    BackupLock,
    BackupResult,
    BackupVolume,
    Trigger,
    make_backup,
    tool_error_tail,
)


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


async def run_under_lock(
    *,
    volume: BackupVolume,
    clock: Clock,
    inputs: BackupInputs,
    stderr: TextIO,
    lock: BackupLock,
    trigger: Trigger,
    started_at: datetime,
    label: str,
    on_success: Callable[[BackupResult], None] | None = None,
) -> None:
    """잠금을 쥔 채 백업 하나를 만들고 어떻게 끝나든 잠금을 푼다.

    `label`은 서버 기록의 글에 들어가는 이름이다("지금 백업"). `on_success`는 만들기에 성공했을
    때만 같은 스레드에서 잠금이 풀리기 전에 부른다. 예약 백업이 보관 수를 넘는 것을 지우는 자리다.
    이 작업이 던지면 앱의 태스크 그룹이 무너져 서버가 서므로 예외는 종류만 적고 삼킨다.
    """
    handover = _Handover()

    def make_and_release() -> BackupResult | None:
        """스레드에서 도는 몸통. 도구를 띄우기 전에 이미 취소됐으면 아무것도 하지 않는다."""
        if not handover.claim_for_thread():
            return None
        try:
            result = make_backup(
                volume,
                clock,
                trigger=trigger,
                product_version=inputs.product_version,
                trace_format=inputs.trace_format,
                plugins_root=inputs.plugins_root,
                traces=inputs.traces,
                started_at=started_at,
            )
            if on_success is not None and result.reason is None:
                on_success(result)
            return result
        finally:
            lock.release()

    try:
        result = await anyio.to_thread.run_sync(make_and_release, abandon_on_cancel=True)
        if result is not None and result.reason is not None:
            for line in tool_error_tail(result.tool_error):
                stderr.write(f"  {line}\n")
            stderr.write(f"{label}을 만들지 못했다: {result.reason}\n")
    except Exception as error:
        # 값을 되울리지 않게 종류만 적는다
        stderr.write(f"{label}이 멈췄다({type(error).__name__}).\n")
    finally:
        if handover.claim_for_caller():
            lock.release()
