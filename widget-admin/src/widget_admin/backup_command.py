"""`widget-admin backup create`와 `widget-admin backup list`(ADR 0068, 명세 ops-backup-upgrade "서버
명령").

규칙(이름, 머리 정보, 실패의 글, 치우기, 목록의 행, 지울 것 고르기)과 백업 폴더(`LocalBackups`)는
`widget_admin.backups`가 갖고, 이 모듈은 그 둘을 이어 종료 코드와 찍는 글을 정한다. 조립(도구
앞머리와 접속 정보, 시계)은 `main.py`가 하고 여기서는 받아 쓴다.

종료 코드는 0(성공), 1(실패했거나 거절했다)이다. 인자가 틀린 2는 argparse가 낸다. 표준 출력에는
결과를, 표준 에러에는 진행과 까닭을 찍는다. 도구가 낸 오류 글(표준 에러)은 명령의 표준 에러에만
마지막 20줄까지 찍고(`write_tool_error`), 실패의 기록과 화면에는 싣지 않는다. 그 찍는 자리를 복원
명령도 쓰도록 만들기와 복원이 함께 부르는 이 한 곳에 둔다.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC
from typing import TextIO

from widget_admin.backups import (
    BUSY_MESSAGE,
    BackupResult,
    BackupRow,
    Clock,
    CommandTrigger,
    LocalBackups,
    make_backup,
    prunable,
    rows_of,
    sweep_interrupted,
)
from widget_admin.exit_codes import EXIT_FAILED, EXIT_FINISHED

TOOL_ERROR_LINES = 20
_STATUS_TEXT = {"success": "성공", "failed": "실패", "running": "백업 중"}
_NO_BACKUPS = "백업이 없다."


def write_tool_error(stderr: TextIO, text: str) -> None:
    """도구가 낸 오류 글의 마지막 20줄을 명령의 표준 에러에 찍는다. 만들기와 복원이 함께 쓴다."""
    for line in text.splitlines()[-TOOL_ERROR_LINES:]:
        stderr.write(f"  {line}\n")


@dataclass(frozen=True)
class _Made:
    """잠금을 쥐고 한 일의 결과. `prune_failed`는 오래된 백업을 지우다 실패했다는 뜻이다."""

    result: BackupResult
    prune_failed: bool


def create_command(
    volume: LocalBackups,
    clock: Clock,
    *,
    product_version: str,
    keep: int | None,
    stdout: TextIO,
    stderr: TextIO,
) -> int:
    """위젯 쪽 백업 하나를 만든다. 트리거는 `command`다.

    `.backup.lock`을 쥐지 못하면 아무것도 만들지 않고 한 줄과 1로 끝난다. 쥐면 남은 `.partial`을
    치우고 만든다. 만들다 실패하면 백업 폴더에 실패의 기록이 남는다. `keep`이 있고 만들었으면 서버
    명령이 만든 백업을 최근 `keep`개만 남기고 지운다.
    """
    try:
        made = _make_under_lock(
            volume, clock, product_version=product_version, keep=keep, stderr=stderr
        )
    except OSError as error:
        stderr.write(f"백업 폴더를 쓰지 못했다({type(error).__name__}).\n")
        return EXIT_FAILED
    if made is None:
        stderr.write(f"{BUSY_MESSAGE}\n")
        return EXIT_FAILED
    result = made.result
    if result.reason is None:
        stdout.write(f"백업을 만들었다: {result.name}\n")
        return EXIT_FAILED if made.prune_failed else EXIT_FINISHED
    write_tool_error(stderr, result.tool_error)
    stderr.write(f"백업을 만들지 못했다: {result.reason}\n")
    stderr.write(f"실패의 기록: {result.name}.failed.json\n")
    return EXIT_FAILED


def _make_under_lock(
    volume: LocalBackups, clock: Clock, *, product_version: str, keep: int | None, stderr: TextIO
) -> _Made | None:
    """잠금을 쥐고 백업을 만든다. 다른 쪽이 잠금을 쥐고 있으면 만들지 않고 `None`이다.

    오래된 백업을 지우는 일도 잠금을 쥔 채 한다. 만들기가 실패했으면 지우지 않는다. 방금 만들지 못한
    것을 대신할 백업을 지우지 않기 위해서다.
    """
    volume.prepare()
    lock = volume.try_lock()
    if lock is None:
        return None
    try:
        stderr.write("백업을 만든다.\n")
        result = make_backup(
            volume, clock, trigger=CommandTrigger(kind="command"), product_version=product_version
        )
        prune_failed = False
        if keep is not None and result.reason is None:
            prune_failed = not _prune(volume, keep, stderr)
        return _Made(result, prune_failed=prune_failed)
    finally:
        lock.release()


def _prune(volume: LocalBackups, keep: int, stderr: TextIO) -> bool:
    """서버 명령이 만든 백업 가운데 최근 `keep`개를 넘는 오래된 것을 지운다. 끝까지 했으면
    참이다."""
    try:
        for name in prunable(rows_of(volume.files()), keep=keep):
            volume.remove_backup(name)
            stderr.write(f"오래된 백업을 지웠다: {name}\n")
    except OSError as error:
        stderr.write(f"오래된 백업을 지우지 못했다({type(error).__name__}).\n")
        return False
    return True


def list_command(volume: LocalBackups, clock: Clock, *, stdout: TextIO, stderr: TextIO) -> int:
    """백업마다 이름, 시작한 때, 크기, 상태, 만든 판을 찍는다.

    목록은 잠금을 기다리지 않고 걸어 보아 쥐었을 때만 남은 `.partial`을 치운 뒤 바로 푼다. 쥐지
    못하면 그 `.partial`은 지금 만들어지고 있는 것이라 건드리지 않고 "백업 중"으로 보인다. 읽지
    못하는 파일은 실패한 행으로 찍고 목록 전체는 실패하지 않는다.
    """
    try:
        lock = volume.try_lock()
    except FileNotFoundError:
        stdout.write(f"{_NO_BACKUPS}\n")
        return EXIT_FINISHED
    except OSError as error:
        stderr.write(f"백업 폴더를 읽지 못했다({type(error).__name__}).\n")
        return EXIT_FAILED
    try:
        if lock is not None:
            sweep_interrupted(volume, clock)
    except OSError as error:
        stderr.write(f"만들다 만 것을 치우지 못했다({type(error).__name__}).\n")
    finally:
        if lock is not None:
            lock.release()
    try:
        rows = rows_of(volume.files())
    except OSError as error:
        stderr.write(f"백업 폴더를 읽지 못했다({type(error).__name__}).\n")
        return EXIT_FAILED
    if not rows:
        stdout.write(f"{_NO_BACKUPS}\n")
        return EXIT_FINISHED
    for row in rows:
        stdout.write(f"{_line_of(row)}\n")
    return EXIT_FINISHED


def _line_of(row: BackupRow) -> str:
    started = row.started_at.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    cells = [
        row.name,
        started,
        _size_text(row.size),
        _STATUS_TEXT[row.status],
        row.product_version or "-",
    ]
    line = "  ".join(cells)
    return line if row.reason is None else f"{line}  {row.reason}"


def _size_text(size: int) -> str:
    """바이트를 읽기 쉬운 글로. 1024 단위다."""
    if size < 1024:
        return f"{size} B"
    value = float(size) / 1024
    for unit in ("KiB", "MiB"):
        if value < 1024:
            return f"{value:.1f} {unit}"
        value /= 1024
    return f"{value:.1f} GiB"
