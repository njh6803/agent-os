"""`widget-admin backup create`와 `widget-admin backup list`(`widget_admin.main.main`)를 실제 테스트
데이터베이스와 임시 폴더에 붙여 본다(명세 ops-backup-upgrade Testing Decisions 1의 위젯 쪽).

Agent OS 쪽 `tests/test_backup_command.py`와 같은 사례를 위젯 쪽 이름으로 두고, 위젯 쪽에만 있는
`--keep`을 더한다. 운영자가 보는 것을 본다. 종료 코드, 표준 출력과 표준 에러의 글, 백업 폴더에
남은 파일과 그 머리 정보다. 데이터베이스와 도구를 가짜로 바꾸지 않는다. 도구는 테스트 컨테이너
안에서 부른다(`tests/backup_tools.py`). 시험마다 복제한 데이터베이스를 쓰고, 시계는 시험이 정한다.
"""

from __future__ import annotations

import errno
import io
import json
import os
import re
import signal
import subprocess
import sys
import tarfile
from collections.abc import Sequence
from importlib.metadata import version
from pathlib import Path
from typing import IO

import pytest
from tests.backup_tools import (
    MARKER,
    FrozenClock,
    TickingClock,
    hold_widget_lock,
    replace_widget_tooling,
    use_widget_clock,
    use_widget_tooling,
    wait_until,
    widget_tooling_for,
)
from tests.postgres_support import revisions
from tools.database_for_tests import ScopedDatabase

from widget_admin import backups as backups_module
from widget_admin import main as main_module
from widget_admin.backups import HeldLock, LocalBackups, StoredFile, ToolConnection
from widget_admin.main import DATABASE_URL_ENV, NO_DATABASE_URL_DIAGNOSTIC, BackupTooling, main

BUSY = "다른 백업이나 복원이 도는 중이다.\n"
MEMBERS = ["manifest.json", "database.pgdump", "finished.json"]
NAME = re.compile(r"widget-backup-[0-9]{8}T[0-9]{6}Z(-[1-9][0-9]*)?")


class Folders:
    """시험이 쓰는 백업 폴더 하나."""

    def __init__(self, root: Path) -> None:
        self.backups = root / "backups"

    def create_args(self, keep: str | None = None) -> list[str]:
        arguments = ["backup", "create", "--backups", str(self.backups)]
        return arguments if keep is None else [*arguments, "--keep", keep]

    def list_args(self) -> list[str]:
        return ["backup", "list", "--backups", str(self.backups)]

    def names(self) -> list[str]:
        """백업 폴더의 파일 이름들. 잠금 파일은 뺀다."""
        if not self.backups.exists():
            return []
        return sorted(p.name for p in self.backups.iterdir() if p.name != ".backup.lock")


@pytest.fixture
def folders(tmp_path: Path) -> Folders:
    return Folders(tmp_path)


def _members(path: Path) -> list[str]:
    with tarfile.open(path, mode="r:") as archive:
        return archive.getnames()


def _member_text(path: Path, member: str) -> str:
    with tarfile.open(path, mode="r:") as archive:
        extracted = archive.extractfile(member)
        assert extracted is not None
        return extracted.read().decode("utf-8")


def _write_tar(path: Path, first: str, text: str) -> None:
    """첫 멤버가 `first`이고 글이 `text`인 tar를 쓴다."""
    data = text.encode("utf-8")
    with tarfile.open(path, mode="w") as archive:
        info = tarfile.TarInfo(first)
        info.size = len(data)
        archive.addfile(info, io.BytesIO(data))


def _manifest(started: str, *, kind: str = "command", side: str = "widget") -> str:
    return json.dumps(
        {
            "format": 1,
            "side": side,
            "product_version": "0.0.0",
            "schema_revision": "0001",
            "contents": MEMBERS,
            "started_at": started,
            "trigger": {"kind": kind},
        }
    )


def _failure_record(started: str, reason: str, trigger: dict[str, object]) -> str:
    return json.dumps(
        {
            "format": 1,
            "side": "widget",
            "started_at": started,
            "finished_at": started,
            "trigger": trigger,
            "reason": reason,
        },
        ensure_ascii=False,
    )


def _old_backup(folders: Folders, day: int, *, kind: str = "command") -> str:
    """12월 `day`일 01시에 시작한 것으로 적힌 위젯 쪽 백업을 폴더에 놓는다. 이름을 돌려준다."""
    folders.backups.mkdir(exist_ok=True)
    name = f"widget-backup-202612{day:02d}T010000Z"
    started = f"2026-12-{day:02d}T01:00:00Z"
    _write_tar(folders.backups / f"{name}.tar", "manifest.json", _manifest(started, kind=kind))
    return name


# --- 만들기 -----------------------------------------------------------------------------------


async def test_만들면_백업_하나가_이름_꼴대로_생기고_멤버가_차례대로_든다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    use_widget_tooling(monkeypatch, database)
    use_widget_clock(monkeypatch, TickingClock())
    assert main(folders.create_args()) == 0
    captured = capsys.readouterr()
    files = folders.names()
    assert len(files) == 1
    assert files[0].endswith(".tar")
    name = files[0].removesuffix(".tar")
    assert NAME.fullmatch(name)
    assert name == "widget-backup-20261205T030000Z"
    assert captured.out == f"백업을 만들었다: {name}\n"
    path = folders.backups / files[0]
    assert _members(path) == MEMBERS
    manifest = json.loads(_member_text(path, "manifest.json"))
    assert manifest == {
        "format": 1,
        "side": "widget",
        "product_version": version("widget-admin"),
        "schema_revision": (await revisions(database))[0],
        "contents": MEMBERS,
        "started_at": manifest["started_at"],
        "trigger": {"kind": "command"},
    }
    assert "trace_format" not in manifest
    assert re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", manifest["started_at"])
    assert json.loads(_member_text(path, "finished.json"))["finished_at"] > manifest["started_at"]
    with tarfile.open(path, mode="r:") as archive:
        dump = archive.extractfile("database.pgdump")
        assert dump is not None
        assert dump.read(5) == b"PGDMP"


async def test_만든_뒤에는_만드는_중의_파일이_남지_않는다(
    database: ScopedDatabase, folders: Folders, monkeypatch: pytest.MonkeyPatch
) -> None:
    use_widget_tooling(monkeypatch, database)
    use_widget_clock(monkeypatch, TickingClock())
    assert main(folders.create_args()) == 0
    assert not [name for name in folders.names() if name.endswith((".partial", ".failed.json"))]
    leftovers = [p.name for p in folders.backups.iterdir() if p.name.startswith(".")]
    assert leftovers == [".backup.lock"]


async def test_같은_이름의_백업이_이미_있으면_실패의_기록이_번호를_붙여_남는다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    use_widget_tooling(monkeypatch, database)
    use_widget_clock(monkeypatch, FrozenClock())
    assert main(folders.create_args()) == 0
    first = folders.names()
    capsys.readouterr()
    assert main(folders.create_args()) == 1
    captured = capsys.readouterr()
    name = first[0].removesuffix(".tar")
    assert folders.names() == sorted([*first, f"{name}-2.failed.json"]), (
        f"받은 파일 이름: {folders.names()}"
    )
    assert "같은 이름의 백업이 이미 있다." in captured.err
    record = json.loads((folders.backups / f"{name}-2.failed.json").read_text(encoding="utf-8"))
    assert record["reason"] == "같은 이름의 백업이 이미 있다."
    assert record["trigger"] == {"kind": "command"}
    assert (record["format"], record["side"]) == (1, "widget")


# --- 잠금 -------------------------------------------------------------------------------------


async def test_다른_프로세스가_잠금을_쥐고_있으면_아무것도_만들지_않고_1로_끝난다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    use_widget_tooling(monkeypatch, database)
    use_widget_clock(monkeypatch, TickingClock())
    folders.backups.mkdir()
    holder = hold_widget_lock(folders.backups)
    try:
        code = main(folders.create_args())
        assert code == 1, f"잠금이 막았는데 끝난 코드: {code}"
        captured = capsys.readouterr()
        assert (captured.out, captured.err) == ("", BUSY)
        assert folders.names() == []
    finally:
        holder.kill()
        holder.wait()
    # 죽은 프로세스의 잠금은 운영체제가 곧 풀지만 `wait()`이 돌아온 바로 뒤는 아닐 수 있다.
    assert wait_until(lambda: _can_lock(folders.backups))
    assert main(folders.create_args()) == 0
    assert len(folders.names()) == 1


def _lock_unsupported(_handle: IO[bytes]) -> None:
    """다른 쪽이 쥔 것이 아니라 잠금 자체가 되지 않는 파일시스템을 흉내 낸다."""
    raise OSError(errno.ENOLCK, "No locks available")


async def test_잠금을_걸지_못하는_까닭이_다른_쪽이_쥔_것이_아니면_도는_중이라_하지_않는다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    use_widget_tooling(monkeypatch, database)
    use_widget_clock(monkeypatch, TickingClock())
    monkeypatch.setattr(backups_module, "_lock", _lock_unsupported)
    code = main(folders.create_args())
    captured = capsys.readouterr()
    assert code == 1, f"잠금이 되지 않는데 끝난 코드: {code}"
    assert captured.err == "백업 폴더를 쓰지 못했다(OSError).\n", f"받은 글: {captured.err!r}"
    folders.backups.mkdir(exist_ok=True)
    code = main(folders.list_args())
    captured = capsys.readouterr()
    assert code == 1, f"잠금이 되지 않는데 끝난 코드: {code}"
    assert captured.err == "백업 폴더를 읽지 못했다(OSError).\n", f"받은 글: {captured.err!r}"


_SLEEPER = (
    "import os, sys, time\n"
    "open(os.environ['SLEEPER_PID_FILE'], 'w').write(str(os.getpid()))\n"
    "time.sleep(120)\n"
)
_RUN_COMMAND = (
    "import sys\n"
    "from widget_admin import main as m\n"
    "from widget_admin.backups import ToolConnection\n"
    "def tooling(url):\n"
    "    return m.BackupTooling(\n"
    "        prefix=(sys.executable, '-c', sys.argv[1]),\n"
    "        connection=ToolConnection('h', 1, 'u', 'd', 'p'),\n"
    "    )\n"
    "m._backup_tooling = tooling\n"
    "sys.exit(m.main(sys.argv[2:]))\n"
)


def _can_lock(directory: Path) -> bool:
    volume = LocalBackups(
        directory, tool_prefix=(), connection=ToolConnection("h", 1, "u", "d", "p")
    )
    lock = volume.try_lock()
    if lock is None:
        return False
    lock.release()
    return True


async def test_명령이_죽어도_띄운_도구가_살아_있는_동안은_잠금이_이어진다(
    database: ScopedDatabase, folders: Folders, tmp_path: Path
) -> None:
    """만들기 명령을 별도 프로세스로 띄우고 도구 앞머리를 오래 자는 명령으로 바꿔 `kill -9`로
    죽인다. 별도 프로세스에는 `monkeypatch`가 닿지 않아 조립 함수를 갈아 끼우는 짧은 코드를
    `sys.executable -c`로 띄운다. 리눅스는 도구가 잠금 핸들을 물려받아 도구가 살아 있는 동안 잠금이
    막고 도구가 끝나면 풀린다. 윈도의 `msvcrt.locking`은 도구에 이어지지 않아 명령이 죽으면 바로
    풀린다. 갈래는 본문에서 플랫폼으로 가른다(`tests/conftest.py`가 skip을 세션 실패로 만든다)."""
    pid_file = tmp_path / "sleeper.pid"
    environment = {
        **os.environ,
        "SLEEPER_PID_FILE": str(pid_file),
        DATABASE_URL_ENV: database.text(),
    }
    error_file = tmp_path / "command.stderr"
    with error_file.open("wb") as errors:
        command = subprocess.Popen(
            [sys.executable, "-c", _RUN_COMMAND, _SLEEPER, *folders.create_args()],
            env=environment,
            stderr=errors,
        )
    sleeper_killed = False
    try:
        # 별도 프로세스가 `widget_admin`을 불러오는 데 시간이 든다.
        started = wait_until(lambda: pid_file.exists() and pid_file.read_text() != "", seconds=90)
        assert started, error_file.read_text(encoding="utf-8", errors="replace")
        sleeper = int(pid_file.read_text())
        assert not _can_lock(folders.backups)
        command.kill()
        command.wait()
        if sys.platform == "win32":
            assert wait_until(lambda: _can_lock(folders.backups))
        else:
            assert not _can_lock(folders.backups)
            os.kill(sleeper, signal.SIGKILL)
            sleeper_killed = True
            assert wait_until(lambda: _can_lock(folders.backups))
    finally:
        command.kill()
        # 자는 프로세스를 어느 플랫폼에서나 거둔다(남기면 120초 동안 산다). 이미 죽인 sleeper의
        # PID는 다른 프로세스가 받았을 수 있어 다시 신호를 보내지 않는다.
        if not sleeper_killed and pid_file.exists() and pid_file.read_text() != "":
            try:
                os.kill(int(pid_file.read_text()), signal.SIGTERM)
            except (ProcessLookupError, PermissionError):
                pass


# --- 만들다 만 것 -------------------------------------------------------------------------------


async def test_잠금이_풀린_만들다_만_파일은_다음_만들기가_실패의_기록으로_바꾼다(
    database: ScopedDatabase, folders: Folders, monkeypatch: pytest.MonkeyPatch
) -> None:
    use_widget_tooling(monkeypatch, database)
    use_widget_clock(monkeypatch, TickingClock())
    folders.backups.mkdir()
    started = "2026-12-04T10:00:00Z"
    left = "widget-backup-20261204T100000Z"
    _write_tar(folders.backups / f"{left}.tar.partial", "manifest.json", _manifest(started))
    assert main(folders.create_args()) == 0
    names = folders.names()
    assert f"{left}.tar.partial" not in names
    assert f"{left}.failed.json" in names
    record = json.loads((folders.backups / f"{left}.failed.json").read_text(encoding="utf-8"))
    assert record["reason"] == "만드는 중에 서버나 명령이 꺼졌다."
    assert record["trigger"] == {"kind": "command"}
    assert record["started_at"] == started
    assert record["side"] == "widget"


async def test_머리_정보를_읽을_수_없는_만들다_만_파일은_지우기만_한다(
    database: ScopedDatabase, folders: Folders, monkeypatch: pytest.MonkeyPatch
) -> None:
    use_widget_tooling(monkeypatch, database)
    use_widget_clock(monkeypatch, TickingClock())
    folders.backups.mkdir()
    left = "widget-backup-20261204T100000Z"
    (folders.backups / f"{left}.tar.partial").write_bytes(b"not a tar")
    assert main(folders.create_args()) == 0
    assert [name for name in folders.names() if name.startswith(left)] == []


# --- 목록 -------------------------------------------------------------------------------------


def _line_of(output: str, name: str) -> list[str]:
    lines = [line for line in output.splitlines() if line.startswith(name)]
    assert len(lines) == 1, output
    return lines[0].split("  ")


async def test_목록은_백업마다_이름과_시작한_때와_크기와_상태와_판을_찍는다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    use_widget_tooling(monkeypatch, database)
    use_widget_clock(monkeypatch, TickingClock())
    assert main(folders.create_args()) == 0
    made = capsys.readouterr().out.strip().removeprefix("백업을 만들었다: ")
    folders.backups.mkdir(exist_ok=True)
    failed = "widget-backup-20261203T010000Z"
    (folders.backups / f"{failed}.failed.json").write_text(
        _failure_record("2026-12-03T01:00:00Z", "디스크에 자리가 없다.", {"kind": "now"}),
        encoding="utf-8",
    )
    headless = "widget-backup-20261202T010000Z"
    _write_tar(folders.backups / f"{headless}.tar", "other.txt", "x")
    unreadable = "widget-backup-20261201T010000Z"
    (folders.backups / f"{unreadable}.failed.json").write_text("not json", encoding="utf-8")
    (folders.backups / "widget-backup-bad.tar").write_bytes(b"x")
    (folders.backups / "notes.txt").write_text("x", encoding="utf-8")
    (folders.backups / "widget-backup-20261345T010000Z.tar").write_bytes(b"x")
    # 다른 쪽(Agent OS)의 백업은 이름 꼴이 달라 위젯 쪽 목록이 보지 않는다.
    (folders.backups / "agent-os-backup-20261130T010000Z.tar").write_bytes(b"x")
    assert main(folders.list_args()) == 0
    captured = capsys.readouterr()
    assert captured.err == ""
    ok = _line_of(captured.out, made)
    assert ok[1] == "2026-12-05T03:00:00Z"
    assert ok[3] == "성공"
    assert ok[4] == version("widget-admin")
    assert re.fullmatch(r"[0-9.]+ (KiB|MiB|GiB)|[0-9]+ B", ok[2])
    row = _line_of(captured.out, failed)
    assert (row[1], row[3], row[4], row[5]) == (
        "2026-12-03T01:00:00Z",
        "실패",
        "-",
        "디스크에 자리가 없다.",
    )
    row = _line_of(captured.out, headless)
    assert (row[1], row[3], row[5]) == ("2026-12-02T01:00:00Z", "실패", "머리 정보를 읽지 못했다.")
    row = _line_of(captured.out, unreadable)
    assert (row[1], row[3], row[5]) == ("2026-12-01T01:00:00Z", "실패", "기록을 읽지 못했다.")
    for hidden in ("widget-backup-bad", "notes.txt", "20261345", "agent-os-backup"):
        assert hidden not in captured.out
    assert len(captured.out.splitlines()) == 4


async def test_첫_멤버가_링크인_묶음도_목록을_죽이지_않고_머리_정보를_읽지_못한_행이_된다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    use_widget_tooling(monkeypatch, database)
    folders.backups.mkdir()
    linked = "widget-backup-20261202T010000Z"
    info = tarfile.TarInfo("manifest.json")
    info.type = tarfile.SYMTYPE
    info.linkname = "elsewhere"
    with tarfile.open(folders.backups / f"{linked}.tar", mode="w:") as archive:
        archive.addfile(info)
    code = main(folders.list_args())
    captured = capsys.readouterr()
    assert code == 0, f"끝난 코드: {code}, 받은 글: {captured.err!r}"
    row = _line_of(captured.out, linked)
    assert (row[3], row[5]) == ("실패", "머리 정보를 읽지 못했다.")


async def test_백업이_도는_중이면_목록이_그_파일을_치우지_않고_백업_중으로_찍는다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    use_widget_tooling(monkeypatch, database)
    use_widget_clock(monkeypatch, TickingClock())
    folders.backups.mkdir()
    running = "widget-backup-20261205T020000Z"
    _write_tar(folders.backups / f"{running}.tar.partial", "manifest.json", "{}")
    holder = hold_widget_lock(folders.backups)
    try:
        assert main(folders.list_args()) == 0
    finally:
        holder.kill()
        holder.wait()
    captured = capsys.readouterr()
    left = folders.names()
    assert f"{running}.tar.partial" in left, f"도는 중인 파일이 치워졌다: {left}"
    row = _line_of(captured.out, running)
    assert (row[1], row[3]) == ("2026-12-05T02:00:00Z", "백업 중")


async def test_백업_폴더가_없거나_비었으면_백업이_없다고_찍고_폴더를_만들지_않는다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    use_widget_tooling(monkeypatch, database)
    assert main(folders.list_args()) == 0
    assert capsys.readouterr().out == "백업이 없다.\n"
    assert not folders.backups.exists()
    folders.backups.mkdir()
    assert main(folders.list_args()) == 0
    assert capsys.readouterr().out == "백업이 없다.\n"


# --- 실패의 글 --------------------------------------------------------------------------------


async def test_데이터베이스에_닿지_못하면_실패의_기록이_남고_계정과_비밀번호가_글에_없다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    use_widget_tooling(monkeypatch, database, port=1)
    use_widget_clock(monkeypatch, TickingClock())
    assert main(folders.create_args()) == 1
    captured = capsys.readouterr()
    names = folders.names()
    assert len(names) == 1
    assert names[0].endswith(".failed.json")
    text = (folders.backups / names[0]).read_text(encoding="utf-8")
    record = json.loads(text)
    assert re.fullmatch(r"데이터베이스를 내보내지 못했다\(종료 코드 [0-9]+\)\.", record["reason"])
    assert record["trigger"] == {"kind": "command"}
    assert captured.out == ""
    assert "백업을 만들지 못했다: " + record["reason"] in captured.err
    assert "실패의 기록: " + names[0] in captured.err
    for text_out in (text, captured.err):
        assert MARKER not in text_out
        assert "widget_admin:" + MARKER + "@" not in text_out
        assert re.search(r"[a-z_]+:[^\s@/]+@", text_out) is None


_RECORDER = (
    "import json, os, subprocess, sys\n"
    "with open(sys.argv[1], 'a', encoding='utf-8') as out:\n"
    "    out.write(json.dumps({'argv': sys.argv[2:], 'pgpassword': os.environ.get('PGPASSWORD'),"
    " 'url': os.environ.get('WIDGET_ADMIN_DATABASE_URL')}) + '\\n')\n"
    "sys.exit(subprocess.run(sys.argv[2:]).returncode)\n"
)


async def test_도구에는_비밀번호가_환경_변수로만_가고_연결_문자열은_가지_않는다(
    database: ScopedDatabase,
    folders: Folders,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """실제 도구 앞에 받은 인자와 환경을 적어 두는 앞머리를 끼워, 도구가 받은 것을 직접 본다."""
    use_widget_tooling(monkeypatch, database)
    use_widget_clock(monkeypatch, TickingClock())
    real = widget_tooling_for(database)
    record = tmp_path / "calls.jsonl"
    wrapped = BackupTooling(
        prefix=(sys.executable, "-c", _RECORDER, str(record), *real.prefix),
        connection=real.connection,
    )
    replace_widget_tooling(monkeypatch, wrapped)
    assert main(folders.create_args()) == 0
    calls = [json.loads(line) for line in record.read_text(encoding="utf-8").splitlines()]
    tools = [call["argv"][call["argv"].index(real.prefix[-1]) + 1] for call in calls]
    assert tools == ["psql", "pg_dump"]
    for call in calls:
        assert call["pgpassword"] == MARKER
        assert call["url"] is None
        assert not [
            argument for argument in call["argv"] if "://" in argument or MARKER in argument
        ]
        for flag, value in (("-h", "localhost"), ("-p", "5432"), ("-d", database.name)):
            assert call["argv"][call["argv"].index(flag) + 1] == value


async def test_운영_조립은_앞머리가_비고_주소의_조각을_낱_접속_정보로_넘긴다(
    folders: Folders, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    seen: list[tuple[tuple[str, ...], ToolConnection | None]] = []

    class Recording(LocalBackups):
        def __init__(
            self,
            directory: Path,
            *,
            tool_prefix: Sequence[str] = (),
            connection: ToolConnection | None = None,
        ) -> None:
            seen.append((tuple(tool_prefix), connection))
            super().__init__(directory, tool_prefix=tool_prefix, connection=connection)

        def try_lock(self) -> HeldLock | None:
            return None

    monkeypatch.setattr(main_module, "LocalBackups", Recording)
    monkeypatch.setenv(DATABASE_URL_ENV, "postgresql://acct:secret_pw@db.example:6543/mydb")
    assert main(folders.create_args()) == 1
    assert seen == [((), ToolConnection("db.example", 6543, "acct", "mydb", "secret_pw"))]
    assert capsys.readouterr().err == BUSY


async def test_도구를_띄우지_못하면_실패의_기록이_남고_글은_종류만_싣는다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    use_widget_tooling(monkeypatch, database)
    use_widget_clock(monkeypatch, TickingClock())
    broken = BackupTooling(
        prefix=("no-such-tool-for-backup-test",), connection=widget_tooling_for(database).connection
    )
    replace_widget_tooling(monkeypatch, broken)
    assert main(folders.create_args()) == 1
    err = capsys.readouterr().err
    assert "도구를 띄우지 못했다(FileNotFoundError)" in err
    assert "no-such-tool-for-backup-test" not in err
    names = folders.names()
    assert len(names) == 1 and names[0].endswith(".failed.json")
    record = json.loads((folders.backups / names[0]).read_text(encoding="utf-8"))
    assert record["reason"] == "데이터베이스를 내보내지 못했다."


async def test_같은_이름의_기록이_어느_꼴로든_있으면_번호를_붙여_실패한다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    use_widget_tooling(monkeypatch, database)
    use_widget_clock(monkeypatch, FrozenClock())
    folders.backups.mkdir()
    name = "widget-backup-20261205T030000Z"
    # 만들다 만 것(머리 정보를 읽을 수 있다)은 먼저 `<이름>.failed.json`이 되고, 이어 만들기가
    # 그 이름이 쓰여서 실패하며 기록은 `-2`로 남는다.
    _write_tar(
        folders.backups / f"{name}.tar.partial", "manifest.json", _manifest("2026-12-05T03:00:00Z")
    )
    assert main(folders.create_args()) == 1
    assert "같은 이름의 백업이 이미 있다." in capsys.readouterr().err
    assert folders.names() == [f"{name}-2.failed.json", f"{name}.failed.json"]
    interrupted = json.loads((folders.backups / f"{name}.failed.json").read_text(encoding="utf-8"))
    assert interrupted["reason"] == "만드는 중에 서버나 명령이 꺼졌다."
    # 이미 있는 기록이 이름을 쓴 경우에도 같다.
    assert main(folders.create_args()) == 1
    assert folders.names() == [
        f"{name}-2.failed.json",
        f"{name}-3.failed.json",
        f"{name}.failed.json",
    ]


# --- 남길 개수 ---------------------------------------------------------------------------------


async def test_keep은_서버_명령이_만든_성공한_백업_가운데_최근_N개만_남기고_센_뒤_지운다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    use_widget_tooling(monkeypatch, database)
    use_widget_clock(monkeypatch, TickingClock())
    old = [_old_backup(folders, day) for day in (1, 2, 3)]
    assert main(folders.create_args(keep="3")) == 0
    captured = capsys.readouterr()
    # 방금 만든 것도 센다. 넷 가운데 가장 오래된 하나만 지워진다.
    assert f"{old[0]}.tar" not in folders.names()
    assert [f"{name}.tar" in folders.names() for name in old[1:]] == [True, True]
    assert len(folders.names()) == 3
    made = captured.out.strip().removeprefix("백업을 만들었다: ")
    assert f"{made}.tar" in folders.names()
    assert captured.out == f"백업을 만들었다: {made}\n"
    assert f"오래된 백업을 지웠다: {old[0]}\n" in captured.err


async def test_keep이_없으면_아무것도_지우지_않는다(
    database: ScopedDatabase, folders: Folders, monkeypatch: pytest.MonkeyPatch
) -> None:
    use_widget_tooling(monkeypatch, database)
    use_widget_clock(monkeypatch, TickingClock())
    old = [_old_backup(folders, day) for day in (1, 2, 3)]
    assert main(folders.create_args()) == 0
    assert all(f"{name}.tar" in folders.names() for name in old)
    assert len(folders.names()) == 4


async def test_keep은_세지_않는_것을_지우지도_않는다(
    database: ScopedDatabase, folders: Folders, monkeypatch: pytest.MonkeyPatch
) -> None:
    """실패의 기록, 서버 명령이 만든 것이 아닌 것, 머리 정보를 읽지 못하는 것, 다른 쪽의 것이다."""
    use_widget_tooling(monkeypatch, database)
    use_widget_clock(monkeypatch, TickingClock())
    command = [_old_backup(folders, day) for day in (1, 2)]
    now = _old_backup(folders, 3, kind="now")
    record = "widget-backup-20261204T010000Z.failed.json"
    (folders.backups / record).write_text(
        _failure_record("2026-12-04T01:00:00Z", "디스크에 자리가 없다.", {"kind": "command"}),
        encoding="utf-8",
    )
    unreadable = "widget-backup-20261130T010000Z.tar"
    (folders.backups / unreadable).write_bytes(b"not a tar")
    other_side = "widget-backup-20261129T010000Z.tar"
    _write_tar(
        folders.backups / other_side,
        "manifest.json",
        _manifest("2026-11-29T01:00:00Z", side="agent-os"),
    )
    agent_os = "agent-os-backup-20261128T010000Z.tar"
    _write_tar(folders.backups / agent_os, "manifest.json", "{}")
    assert main(folders.create_args(keep="1")) == 0
    names = folders.names()
    # 서버 명령이 만든 성공한 것은 방금 만든 것과 12월 1일, 2일 셋이고, 최근 하나(방금 만든 것)만
    # 남는다.
    assert [f"{name}.tar" in names for name in command] == [False, False]
    for kept in (f"{now}.tar", record, unreadable, other_side, agent_os):
        assert kept in names, f"지워진 파일: {kept}, 남은 파일: {names}"
    assert len(names) == 6


async def test_keep은_만들기가_실패하면_아무것도_지우지_않는다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    use_widget_tooling(monkeypatch, database, port=1)
    use_widget_clock(monkeypatch, TickingClock())
    old = [_old_backup(folders, day) for day in (1, 2)]
    assert main(folders.create_args(keep="1")) == 1
    left = folders.names()
    assert all(f"{name}.tar" in left for name in old), f"실패한 뒤 남은 파일: {left}"
    error_text = capsys.readouterr().err
    assert "백업을 만들지 못했다" in error_text, f"받은 글: {error_text!r}"
    assert "오래된 백업을 지웠다" not in error_text


async def test_keep으로_지우다_실패하면_만든_것은_알리고_1로_끝난다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    use_widget_tooling(monkeypatch, database)
    use_widget_clock(monkeypatch, TickingClock())
    old = [_old_backup(folders, day) for day in (1, 2)]

    def refuse(self: LocalBackups, name: str) -> None:
        raise PermissionError(name)

    monkeypatch.setattr(LocalBackups, "remove_backup", refuse)
    code = main(folders.create_args(keep="1"))
    captured = capsys.readouterr()
    assert code == 1, f"지우기가 실패했는데 끝난 코드: {code}"
    assert captured.out == "백업을 만들었다: widget-backup-20261205T030000Z\n", (
        f"받은 글: {captured.out!r}"
    )
    assert captured.err.endswith("오래된 백업을 지우지 못했다(PermissionError).\n"), (
        f"받은 글: {captured.err!r}"
    )
    left = folders.names()
    assert all(f"{name}.tar" in left for name in old), f"지우지 못한 뒤 남은 파일: {left}"


async def test_파일_이름을_바꾸지_못하면_만들다_만_것을_치우고_실패의_기록을_남긴다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    use_widget_tooling(monkeypatch, database)
    use_widget_clock(monkeypatch, TickingClock())
    real_replace = os.replace

    def refuse_partial(source: str | os.PathLike[str], target: str | os.PathLike[str]) -> None:
        if str(source).endswith(".partial"):
            raise PermissionError(str(source))
        real_replace(source, target)

    monkeypatch.setattr(os, "replace", refuse_partial)
    code = main(folders.create_args())
    captured = capsys.readouterr()
    names = folders.names()
    assert code == 1, f"이름을 바꾸지 못했는데 끝난 코드: {code}"
    assert names == ["widget-backup-20261205T030000Z.failed.json"], f"남은 파일: {names}"
    assert "백업을 만들지 못했다" in captured.err, f"받은 글: {captured.err!r}"


def test_목록을_읽다_폴더를_읽지_못하면_진단_한_줄과_1로_끝난다(
    folders: Folders, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    folders.backups.mkdir()

    def refuse(self: LocalBackups) -> list[StoredFile]:
        raise PermissionError(str(self))

    monkeypatch.setattr(LocalBackups, "files", refuse)
    code = main(folders.list_args())
    captured = capsys.readouterr()
    assert code == 1, f"폴더를 읽지 못했는데 끝난 코드: {code}"
    # 치우는 단계도 같은 목록을 읽다 실패해 그 줄이 앞에 한 줄 더 찍힌다. 목록의 진단은 끝 줄이다.
    expected = "백업 폴더를 읽지 못했다(PermissionError).\n"
    assert captured.err.endswith(expected), f"받은 글: {captured.err!r}"
    assert captured.out == "", f"받은 글: {captured.out!r}"


@pytest.mark.parametrize("keep", ["0", "-1", "x", "1.5"])
def test_keep이_1보다_작거나_수가_아니면_2로_끝나고_아무것도_바뀌지_않는다(
    keep: str,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    monkeypatch.setenv(DATABASE_URL_ENV, "postgresql://u:p@127.0.0.1:1/x")
    with pytest.raises(SystemExit) as exit_info:
        main(folders.create_args(keep=keep))
    assert exit_info.value.code == 2
    assert "--keep" in capsys.readouterr().err
    assert not folders.backups.exists()


# --- 인자 -------------------------------------------------------------------------------------


def test_만들기는_백업_폴더가_빠지면_2로_끝나고_아무것도_바뀌지_않는다(
    folders: Folders, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setenv(DATABASE_URL_ENV, "postgresql://u:p@127.0.0.1:1/x")
    with pytest.raises(SystemExit) as exit_info:
        main(["backup", "create"])
    assert exit_info.value.code == 2
    assert "--backups" in capsys.readouterr().err
    assert not folders.backups.exists()


def test_목록도_백업_폴더가_빠지면_2로_끝난다(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setenv(DATABASE_URL_ENV, "postgresql://u:p@127.0.0.1:1/x")
    with pytest.raises(SystemExit) as exit_info:
        main(["backup", "list"])
    assert exit_info.value.code == 2
    assert "--backups" in capsys.readouterr().err


def test_목록은_데이터베이스_주소가_없어도_돈다(
    folders: Folders, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    """목록은 도구를 부르지 않으므로 주소를 읽지 않는다(명세 "서버 명령"의 목록 인자는
    `--backups`뿐)."""
    monkeypatch.delenv(DATABASE_URL_ENV, raising=False)
    folders.backups.mkdir()
    assert main(folders.list_args()) == 0
    assert capsys.readouterr().out == "백업이 없다.\n"


def test_주소가_비어_있으면_이유를_알리고_1로_끝난다(
    folders: Folders, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.delenv(DATABASE_URL_ENV, raising=False)
    assert main(folders.create_args()) == 1
    captured = capsys.readouterr()
    assert captured.out == ""
    assert captured.err == f"{NO_DATABASE_URL_DIAGNOSTIC}\n"
    assert not folders.backups.exists()
