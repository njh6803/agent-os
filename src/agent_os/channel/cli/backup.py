"""`agent-os backup create`, `list`, `restore`(ADR 0068, 명세 ops-backup-upgrade "서버 명령").

규칙(이름, 머리 정보, 실패의 글, 치우기, 목록의 행)은 `agent_os.http.backups`가 갖고, 이 모듈은 그
규칙과 백업 볼륨 포트(`BackupVolume`)를 이어 종료 코드와 찍는 글을 정한다. 조립(어댑터와 도구
앞머리와 접속 정보)은 `main.py`가 하고 여기서는 포트로만 받는다.

종료 코드는 0(성공), 1(실패했거나 거절했다)이다. 인자가 틀린 2는 argparse가 낸다. 표준 출력에는
결과를, 표준 에러에는 진행과 까닭을 찍는다. 도구가 낸 오류 글(표준 에러)은 명령의 표준 에러에만
마지막 20줄까지 찍고(`write_tool_error`), 실패의 기록과 화면에는 싣지 않는다. 그 찍는 자리를
복원 명령도 쓰도록 한 곳에 둔다.
"""

from __future__ import annotations

import re
from collections.abc import Callable
from datetime import UTC
from pathlib import Path
from typing import TextIO

from agent_os.channel.cli.main import EXIT_FAILED, EXIT_FINISHED
from agent_os.core.ports import Clock
from agent_os.http.backups import (
    BUSY_MESSAGE,
    DUMP_REASON,
    NO_PLUGINS_FOLDER_REASON,
    NO_TRACES_FOLDER_REASON,
    NOT_A_TERMINAL_MESSAGE,
    OVERLAPPING_FOLDERS_REASON,
    PLUGINS_BUNDLE_REASON,
    PLUGINS_MEMBER,
    RESTORE_BUSY_MESSAGE,
    RETRY_MESSAGE,
    TRACES_BUNDLE_REASON,
    TRACES_MEMBER,
    BackupResult,
    BackupRow,
    BackupVolume,
    CommandTrigger,
    Manifest,
    OwnBuild,
    RestoreStep,
    StepResult,
    make_backup,
    restore_failure_text,
    restore_problem,
    restore_summary,
    rows_of,
    sweep_interrupted,
)

TOOL_ERROR_LINES = 20
_STATUS_TEXT = {"success": "성공", "failed": "실패", "running": "백업 중"}
_NO_BACKUPS = "백업이 없다."
# 데이터베이스가 오류에 곁들이는 `CONTEXT:`, `DETAIL:`, `QUERY:`, `LINE <번호>:`는 틀린 줄의
# 내용(표의 값)을 싣는다. 값에는 비밀이 들 수 있어 찍지 않는다(원칙 V). 여러 줄일 수 있어, 다음 라벨
# 줄이 나올 때까지 이어진 줄도 함께 거른다.
_DATA_LABEL = re.compile(r"^(?:psql:\S+ )?(?:CONTEXT|DETAIL|QUERY|LINE [0-9]+):")
_OTHER_LABEL = re.compile(
    r"^(?:psql:\S+ )?(?:ERROR|FATAL|WARNING|NOTICE|HINT|STATEMENT|LOCATION):"
    r"|^(?:pg_restore|pg_dump|psql):"
)
_CONFIRM_PROMPT = "계속하려면 y를 친다 [y/N]: "
_ANSWERS_YES = frozenset({"y", "yes"})


def write_tool_error(stderr: TextIO, text: str) -> None:
    """도구가 낸 오류 글의 마지막 20줄을 명령의 표준 에러에 찍는다. 만들기와 복원이 함께 쓴다.

    값이 들 수 있는 `CONTEXT:`와 `DETAIL:` 줄은 먼저 거르고, 20줄은 거른 뒤에 센다.
    """
    for line in _without_data_lines(text)[-TOOL_ERROR_LINES:]:
        stderr.write(f"  {line}\n")


def _without_data_lines(text: str) -> list[str]:
    kept: list[str] = []
    skipping = False
    for line in text.splitlines():
        if _DATA_LABEL.match(line):
            skipping = True
        elif _OTHER_LABEL.match(line):
            skipping = False
        if not skipping:
            kept.append(line)
    return kept


def create_command(
    volume: BackupVolume,
    clock: Clock,
    *,
    product_version: str,
    trace_format: str,
    plugins_root: Path,
    traces: Path,
    stdout: TextIO,
    stderr: TextIO,
) -> int:
    """Agent OS 쪽 백업 하나를 만든다. 트리거는 `command`다.

    `.backup.lock`을 쥐지 못하면 아무것도 만들지 않고 한 줄과 1로 끝난다. 쥐면 남은 `.partial`을
    치우고 만든다. 만들다 실패하면 백업 폴더에 실패의 기록이 남는다.
    """
    try:
        result = _make_under_lock(
            volume,
            clock,
            product_version=product_version,
            trace_format=trace_format,
            plugins_root=plugins_root,
            traces=traces,
            stderr=stderr,
        )
    except OSError as error:
        stderr.write(f"백업 폴더를 쓰지 못했다({type(error).__name__}).\n")
        return EXIT_FAILED
    if result is None:
        stderr.write(f"{BUSY_MESSAGE}\n")
        return EXIT_FAILED
    if result.reason is None:
        stdout.write(f"백업을 만들었다: {result.name}\n")
        return EXIT_FINISHED
    write_tool_error(stderr, result.tool_error)
    stderr.write(f"백업을 만들지 못했다: {result.reason}\n")
    stderr.write(f"실패의 기록: {result.name}.failed.json\n")
    return EXIT_FAILED


def _make_under_lock(
    volume: BackupVolume,
    clock: Clock,
    *,
    product_version: str,
    trace_format: str,
    plugins_root: Path,
    traces: Path,
    stderr: TextIO,
) -> BackupResult | None:
    """잠금을 쥐고 백업을 만든다. 다른 쪽이 잠금을 쥐고 있으면 만들지 않고 `None`이다."""
    volume.prepare()
    lock = volume.try_lock()
    if lock is None:
        return None
    try:
        stderr.write("백업을 만든다.\n")
        return make_backup(
            volume,
            clock,
            trigger=CommandTrigger(kind="command"),
            product_version=product_version,
            trace_format=trace_format,
            plugins_root=plugins_root,
            traces=traces,
        )
    finally:
        lock.release()


def list_command(volume: BackupVolume, clock: Clock, *, stdout: TextIO, stderr: TextIO) -> int:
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
    rows = rows_of(volume.files())
    if not rows:
        stdout.write(f"{_NO_BACKUPS}\n")
        return EXIT_FINISHED
    for row in rows:
        stdout.write(f"{_line_of(row)}\n")
    return EXIT_FINISHED


def restore_command(
    volume: BackupVolume,
    clock: Clock,
    *,
    name: str,
    own: OwnBuild,
    plugins_root: Path,
    traces: Path,
    yes: bool,
    stdin: TextIO,
    stdout: TextIO,
    stderr: TextIO,
) -> int:
    """백업 하나로 데이터베이스와 플러그인 폴더와 트레이스 폴더를 덮어쓴다(ADR 0068).

    순서는 잠금(서버 잠금과 백업 잠금 둘) → 남은 `.partial` 치우기 → 받는 백업 확인(지우기 전에
    읽기만 한다) → 무엇이 사라지는지 보이고 묻기 → 데이터베이스 → 플러그인 폴더 → 트레이스 폴더다.
    잠금을 쥐지 못하거나 확인에서 어긋나거나 사용자가 거절하면 데이터베이스와 두 폴더는 그대로 두고
    1로 끝난다(남은 `.partial`을 실패의 기록으로 바꾸는 것만 확인 앞에서 일어난다). 지우기 시작한
    뒤의 실패는 단계를 알리고 1로 끝나며, 같은 백업으로 다시 치면 끝까지 간다.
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
            volume,
            clock,
            name=name,
            own=own,
            plugins_root=plugins_root,
            traces=traces,
            yes=yes,
            stdin=stdin,
            stdout=stdout,
            stderr=stderr,
        )
    finally:
        locks.release()


def _restore_under_locks(
    volume: BackupVolume,
    clock: Clock,
    *,
    name: str,
    own: OwnBuild,
    plugins_root: Path,
    traces: Path,
    yes: bool,
    stdin: TextIO,
    stdout: TextIO,
    stderr: TextIO,
) -> int:
    try:
        sweep_interrupted(volume, clock)
    except OSError as error:
        stderr.write(f"만들다 만 것을 치우지 못했다({type(error).__name__}).\n")
    checked = _check_before_erasing(volume, name, own, plugins_root=plugins_root, traces=traces)
    if isinstance(checked, str):
        return _rejected(stderr, checked)
    for line in restore_summary(name, checked, plugins_root=plugins_root, traces=traces):
        stderr.write(f"{line}\n")
    refusal = _confirmation_refusal(yes=yes, stdin=stdin, stderr=stderr)
    if refusal is not None:
        return _rejected(stderr, refusal)
    stderr.write("복원한다.\n")
    steps: list[tuple[RestoreStep, Callable[[], StepResult]]] = [
        ("database", lambda: volume.restore_database(name)),
        ("plugins", lambda: volume.restore_folder(name, PLUGINS_MEMBER, plugins_root)),
        ("traces", lambda: volume.restore_folder(name, TRACES_MEMBER, traces)),
    ]
    for step, run_step in steps:
        result = run_step()
        if not result.ok:
            write_tool_error(stderr, result.tool_error)
            stderr.write(f"{restore_failure_text(step)}\n{RETRY_MESSAGE}\n")
            return EXIT_FAILED
    stdout.write(f"복원했다: {name}\n")
    return EXIT_FINISHED


def _rejected(stderr: TextIO, reason: str) -> int:
    stderr.write(f"복원하지 않았다: {reason}\n")
    return EXIT_FAILED


def _check_before_erasing(
    volume: BackupVolume, name: str, own: OwnBuild, *, plugins_root: Path, traces: Path
) -> Manifest | str:
    """지우기 전에 받는 백업과 두 폴더를 읽기만 하며 본다. 어긋나면 까닭 한 줄이고, 맞으면 머리
    정보다. 도구가 낸 오류 글은 데이터 줄을 거른 마지막 한 줄만 까닭 뒤에 붙인다. 앞의 확인에서
    어긋나면 뒤의 확인은 하지 않는다."""
    manifest = restore_problem(name, volume.inspect(name), own)
    if isinstance(manifest, str):
        return manifest
    if not volume.usable_folder(plugins_root):
        return NO_PLUGINS_FOLDER_REASON
    if not volume.usable_folder(traces):
        return NO_TRACES_FOLDER_REASON
    if volume.folders_overlap(plugins_root, traces):
        return OVERLAPPING_FOLDERS_REASON
    checks: list[tuple[Callable[[], StepResult], str]] = [
        (lambda: volume.verify_dump(name), DUMP_REASON),
        (lambda: volume.verify_bundle(name, PLUGINS_MEMBER, plugins_root), PLUGINS_BUNDLE_REASON),
        (lambda: volume.verify_bundle(name, TRACES_MEMBER, traces), TRACES_BUNDLE_REASON),
    ]
    for check, reason in checks:
        result = check()
        if not result.ok:
            return f"{reason} {_one_line(result.tool_error)}".strip()
    return manifest


def _one_line(text: str) -> str:
    """도구가 낸 글의 마지막 줄 하나. 데이터 줄은 거른 뒤의 것이다."""
    lines = _without_data_lines(text)
    return lines[-1].strip() if lines else ""


def _confirmation_refusal(*, yes: bool, stdin: TextIO, stderr: TextIO) -> str | None:
    """`--yes`가 없으면 터미널에서 묻는다. 거절의 까닭이고, 확인을 받았으면 `None`이다."""
    if yes:
        return None
    if not stdin.isatty():
        return NOT_A_TERMINAL_MESSAGE.rstrip("\n")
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
    value = float(size)
    for unit in ("KiB", "MiB"):
        value /= 1024
        if value < 1024:
            return f"{value:.1f} {unit}"
    return f"{value / 1024:.1f} GiB"
