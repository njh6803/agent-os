"""`widget-admin backup create`, `list`, `restore`(ADR 0068, 명세 ops-backup-upgrade "서버 명령").

규칙(이름, 머리 정보, 실패의 글, 치우기, 목록의 행, 지울 것 고르기)과 백업 폴더(`LocalBackups`)는
`widget_admin.backups`가 갖고, 이 모듈은 그 둘을 이어 종료 코드와 찍는 글을 정한다. 조립(도구
앞머리와 접속 정보, 시계)은 `main.py`가 하고 여기서는 받아 쓴다.

종료 코드는 0(성공), 1(실패했거나 거절했다)이다. 인자가 틀린 2는 argparse가 낸다. 표준 출력에는
결과를, 표준 에러에는 진행과 까닭을 찍는다. 도구가 낸 오류 글(표준 에러)은 명령의 표준 에러에만
마지막 20줄까지 찍고(`write_tool_error`), 실패의 기록과 화면에는 싣지 않는다. 그 찍는 자리를
만들기와 복원이 함께 부르는 이 한 곳에 둔다. 값이 들 수 있는 `CONTEXT:`·`DETAIL:` 줄은 거기서
거른다.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC
from typing import TextIO

from widget_admin.backups import (
    BUSY_MESSAGE,
    DUMP_REASON,
    NOT_A_TERMINAL_MESSAGE,
    RESTORE_BUSY_MESSAGE,
    RESTORE_FAILURE_TEXT,
    RETRY_MESSAGE,
    BackupResult,
    BackupRow,
    Clock,
    CommandTrigger,
    LocalBackups,
    Manifest,
    OwnBuild,
    make_backup,
    prunable,
    restore_problem,
    restore_summary,
    rows_of,
    sweep_interrupted,
    tool_error_tail,
    without_data_lines,
)
from widget_admin.exit_codes import EXIT_FAILED, EXIT_FINISHED

_CONFIRM_PROMPT = "계속하려면 y를 친다 [y/N]: "
_ANSWERS_YES = frozenset({"y", "yes"})
_STATUS_TEXT = {"success": "성공", "failed": "실패", "running": "백업 중"}
_NO_BACKUPS = "백업이 없다."


def write_tool_error(stderr: TextIO, text: str) -> None:
    """도구가 낸 오류 글의 마지막 20줄을 명령의 표준 에러에 찍는다. 만들기와 복원이 함께 쓴다.

    값이 들 수 있는 `CONTEXT:`와 `DETAIL:` 줄은 먼저 거르고, 20줄은 거른 뒤에 센다
    (`tool_error_tail`).
    """
    for line in tool_error_tail(text):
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


def restore_command(
    volume: LocalBackups,
    clock: Clock,
    *,
    name: str,
    own: OwnBuild,
    yes: bool,
    stdin: TextIO,
    stdout: TextIO,
    stderr: TextIO,
) -> int:
    """백업 하나로 위젯 쪽 데이터베이스를 덮어쓴다(ADR 0068).

    순서는 잠금(서버 잠금과 백업 잠금 둘) → 남은 `.partial` 치우기 → 받는 백업 확인(지우기 전에
    읽기만 한다) → 무엇이 사라지는지 보이고 묻기 → 데이터베이스다. 위젯 쪽에는 폴더가 없다. 잠금을
    쥐지 못하거나 확인에서 어긋나거나 사용자가 거절하면 데이터베이스는 그대로 두고 1로 끝난다(남은
    `.partial`을 실패의 기록으로 바꾸는 것만 확인 앞에서 일어난다). 비우기 시작한 뒤의 실패는 단계를
    알리고 1로 끝나며, 데이터베이스는 한 트랜잭션이 되돌려 복원 전 그대로다. 같은 백업으로 다시 치면
    끝까지 간다.
    """
    try:
        locks = volume.try_restore_locks()
    except OSError as error:
        stderr.write(f"백업 폴더를 읽지 못했다({type(error).__name__}).\n")
        return EXIT_FAILED
    if locks is None:
        stderr.write(f"{RESTORE_BUSY_MESSAGE}\n")
        return EXIT_FAILED
    try:
        return _restore_under_locks(
            volume, clock, name=name, own=own, yes=yes, stdin=stdin, stdout=stdout, stderr=stderr
        )
    finally:
        locks.release()


def _restore_under_locks(
    volume: LocalBackups,
    clock: Clock,
    *,
    name: str,
    own: OwnBuild,
    yes: bool,
    stdin: TextIO,
    stdout: TextIO,
    stderr: TextIO,
) -> int:
    try:
        sweep_interrupted(volume, clock)
    except OSError as error:
        stderr.write(f"만들다 만 것을 치우지 못했다({type(error).__name__}).\n")
    checked = _check_before_erasing(volume, name, own)
    if isinstance(checked, str):
        return _rejected(stderr, checked)
    for line in restore_summary(name, checked):
        stderr.write(f"{line}\n")
    refusal = _confirmation_refusal(yes=yes, stdin=stdin, stderr=stderr)
    if refusal is not None:
        return _rejected(stderr, refusal)
    stderr.write("복원한다.\n")
    result = volume.restore_database(name)
    if not result.ok:
        write_tool_error(stderr, result.tool_error)
        stderr.write(f"{RESTORE_FAILURE_TEXT}\n{RETRY_MESSAGE}\n")
        return EXIT_FAILED
    stdout.write(f"복원했다: {name}\n")
    return EXIT_FINISHED


def _rejected(stderr: TextIO, reason: str) -> int:
    stderr.write(f"복원하지 않았다: {reason}\n")
    return EXIT_FAILED


def _check_before_erasing(volume: LocalBackups, name: str, own: OwnBuild) -> Manifest | str:
    """지우기 전에 받는 백업을 읽기만 하며 본다. 어긋나면 까닭 한 줄이고, 맞으면 머리 정보다. 도구가
    낸 오류 글은 데이터 줄을 거른 마지막 한 줄만 까닭 뒤에 붙인다."""
    manifest = restore_problem(name, volume.inspect(name), own)
    if isinstance(manifest, str):
        return manifest
    dump = volume.verify_dump(name)
    if not dump.ok:
        return f"{DUMP_REASON} {_one_line(dump.tool_error)}".strip()
    return manifest


def _one_line(text: str) -> str:
    """도구가 낸 글의 마지막 줄 하나. 데이터 줄은 거른 뒤의 것이다."""
    lines = without_data_lines(text)
    return lines[-1].strip() if lines else ""


def _confirmation_refusal(*, yes: bool, stdin: TextIO, stderr: TextIO) -> str | None:
    """`--yes`가 없으면 터미널에서 묻는다. 거절의 까닭이고, 확인을 받았으면 `None`이다."""
    if yes:
        return None
    if not stdin.isatty():
        return NOT_A_TERMINAL_MESSAGE
    stderr.write(_CONFIRM_PROMPT)
    stderr.flush()
    answer = stdin.readline().strip().lower()
    return None if answer in _ANSWERS_YES else "확인하지 않았다."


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
