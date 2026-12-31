"""`agent-os backup create`와 `agent-os backup list`(`agent_os.main.main`)를 실제 테스트
데이터베이스와 임시 폴더 셋에 붙여 본다(명세 ops-backup-upgrade Testing Decisions 1의 만들기 몫).

운영자가 보는 것을 본다. 종료 코드, 표준 출력과 표준 에러의 글, 백업 폴더에 남은 파일과 그 머리
정보다. 데이터베이스와 도구를 가짜로 바꾸지 않는다. 도구는 테스트 컨테이너 안에서 부른다
(`tests/backup_tools.py`). 시험마다 복제한 데이터베이스를 쓰고, 시계는 시험이 정한다.
"""

from __future__ import annotations

import errno
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import tarfile
from collections.abc import Callable, Sequence
from importlib.metadata import version
from pathlib import Path
from typing import IO

import pytest
from tests.backup_tools import (
    MARKER,
    FrozenClock,
    TickingClock,
    hold_lock,
    replace_tooling,
    tooling_for,
    use_clock,
    use_tooling,
    wait_until,
)
from tests.postgres_support import revisions
from tools.database_for_tests import ScopedDatabase

from agent_os import main as main_module
from agent_os.adapters import backups as backups_adapter
from agent_os.adapters.backups import HeldLock, LocalBackups, ToolConnection
from agent_os.main import DATABASE_URL_ENV, BackupTooling, main

BUSY = "다른 백업이나 복원이 도는 중이다.\n"
MEMBERS = ["manifest.json", "database.pgdump", "plugins.tar.gz", "traces.tar.gz", "finished.json"]
NAME = re.compile(r"agent-os-backup-[0-9]{8}T[0-9]{6}Z(-[1-9][0-9]*)?")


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

    def create_args(self) -> list[str]:
        return [
            "backup",
            "create",
            "--plugins-root",
            str(self.plugins),
            "--traces",
            str(self.traces),
            "--backups",
            str(self.backups),
        ]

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
        import io

        archive.addfile(info, io.BytesIO(data))


def _failure_record(started: str, reason: str, trigger: dict[str, object]) -> str:
    return json.dumps(
        {
            "format": 1,
            "side": "agent-os",
            "started_at": started,
            "finished_at": started,
            "trigger": trigger,
            "reason": reason,
        },
        ensure_ascii=False,
    )


# --- 만들기 -----------------------------------------------------------------------------------


async def test_만들면_백업_하나가_이름_꼴대로_생기고_멤버가_차례대로_든다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    use_tooling(monkeypatch, database)
    use_clock(monkeypatch, TickingClock())
    assert main(folders.create_args()) == 0
    captured = capsys.readouterr()
    files = folders.names()
    assert len(files) == 1
    assert files[0].endswith(".tar")
    name = files[0].removesuffix(".tar")
    assert NAME.fullmatch(name)
    assert captured.out == f"백업을 만들었다: {name}\n"
    path = folders.backups / files[0]
    assert _members(path) == MEMBERS
    manifest = json.loads(_member_text(path, "manifest.json"))
    assert manifest == {
        "format": 1,
        "side": "agent-os",
        "product_version": version("agent-os"),
        "schema_revision": (await revisions(database))[0],
        "trace_format": "3",
        "contents": MEMBERS,
        "started_at": manifest["started_at"],
        "trigger": {"kind": "command"},
    }
    assert re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", manifest["started_at"])
    assert json.loads(_member_text(path, "finished.json"))["finished_at"] > manifest["started_at"]
    with tarfile.open(path, mode="r:") as archive:
        dump = archive.extractfile("database.pgdump")
        assert dump is not None
        assert dump.read(5) == b"PGDMP"
        plugins = archive.extractfile("plugins.tar.gz")
        assert plugins is not None
    with tarfile.open(path, mode="r:") as archive:
        inner = archive.extractfile("plugins.tar.gz")
        assert inner is not None
        with tarfile.open(fileobj=inner, mode="r:gz") as plugins_archive:
            assert "./agents/plugin.toml" in plugins_archive.getnames()


async def test_만든_뒤에는_만드는_중의_파일이_남지_않는다(
    database: ScopedDatabase, folders: Folders, monkeypatch: pytest.MonkeyPatch
) -> None:
    use_tooling(monkeypatch, database)
    use_clock(monkeypatch, TickingClock())
    assert main(folders.create_args()) == 0
    assert not [name for name in folders.names() if name.endswith((".partial", ".failed.json"))]
    leftovers = [p.name for p in folders.backups.iterdir() if p.name.startswith(".")]
    assert leftovers == [".backup.lock"]


# --- 묶는 도중 사라지는 것 ----------------------------------------------------------------------


def _on_tar_entry(
    monkeypatch: pytest.MonkeyPatch,
    *,
    before: Callable[[Path], None],
    after: Callable[[Path], None],
) -> None:
    """tar가 파일이나 폴더 하나를 적기 앞뒤에 끼어든다. 뒤의 것은 내용을 읽기 전이다(파일은 열기
    전, 폴더는 안의 목록을 읽기 전)."""
    original = tarfile.TarFile.gettarinfo

    def gettarinfo(
        archive: tarfile.TarFile,
        name: str | bytes | os.PathLike[str] | os.PathLike[bytes] | None = None,
        arcname: str | None = None,
        fileobj: IO[bytes] | None = None,
    ) -> tarfile.TarInfo:
        assert isinstance(name, str | os.PathLike)
        path = Path(os.fsdecode(name))
        before(path)
        info = original(archive, name, arcname, fileobj)
        after(path)
        return info

    monkeypatch.setattr(tarfile.TarFile, "gettarinfo", gettarinfo)


def _bundled(path: Path, member: str) -> dict[str, str]:
    """묶음 멤버 안의 이름과 글. 폴더의 글은 비어 있다. 글의 줄 끝은 `\\n`으로 맞춘다(시험이 쓴
    파일의 줄 끝은 플랫폼을 따른다)."""
    with tarfile.open(path, mode="r:") as outer:
        inner = outer.extractfile(member)
        assert inner is not None
        with tarfile.open(fileobj=inner, mode="r:gz") as bundle:
            found: dict[str, str] = {}
            for entry in bundle.getmembers():
                content = bundle.extractfile(entry) if entry.isfile() else None
                text = "" if content is None else content.read().decode("utf-8")
                found[entry.name] = text.replace("\r\n", "\n")
            return found


def _write_traces(traces: Path, *names: str) -> None:
    for name in names:
        path = traces / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(f"{name}\n", encoding="utf-8")


async def test_묶는_도중_사라진_트레이스_파일과_폴더는_건너뛰고_나머지를_담는다(
    database: ScopedDatabase, folders: Folders, monkeypatch: pytest.MonkeyPatch
) -> None:
    use_tooling(monkeypatch, database)
    use_clock(monkeypatch, TickingClock())
    traces = folders.traces
    _write_traces(
        traces,
        "gone.jsonl",
        "evaluations/a/opened.jsonl",
        "evaluations/a/kept.jsonl",
        "evaluations/b/whole-folder.jsonl",
        "evaluations/c/kept.jsonl",
    )

    def before(path: Path) -> None:
        # 목록을 읽은 뒤 적기 전에 사라진 파일
        if path == traces / "gone.jsonl":
            path.unlink()

    def after(path: Path) -> None:
        # 적은 뒤 열기 전에 사라진 파일과, 적은 뒤 안의 목록을 읽기 전에 사라진 평가의 폴더
        if path == traces / "evaluations" / "a" / "opened.jsonl":
            path.unlink()
        if path == traces / "evaluations" / "b":
            shutil.rmtree(path)

    _on_tar_entry(monkeypatch, before=before, after=after)

    assert main(folders.create_args()) == 0

    (name,) = folders.names()
    # 사라진 폴더는 적힌 뒤에 사라져 빈 폴더로 남는다
    assert _bundled(folders.backups / name, "traces.tar.gz") == {
        ".": "",
        "./evaluations": "",
        "./evaluations/a": "",
        "./evaluations/a/kept.jsonl": "evaluations/a/kept.jsonl\n",
        "./evaluations/b": "",
        "./evaluations/c": "",
        "./evaluations/c/kept.jsonl": "evaluations/c/kept.jsonl\n",
        "./run-1.jsonl": '{"schema_version": "3"}\n',
    }


async def test_사라진_파일과_같은_파일의_다른_이름은_풀_수_있게_담는다(
    database: ScopedDatabase, folders: Folders, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    use_tooling(monkeypatch, database)
    use_clock(monkeypatch, TickingClock())
    traces = folders.traces
    _write_traces(traces, "linked-a.jsonl")
    os.link(traces / "linked-a.jsonl", traces / "linked-b.jsonl")
    os.link(traces / "linked-a.jsonl", traces / "linked-c.jsonl")

    def after(path: Path) -> None:
        # 적은 뒤 열기 전에 사라지는 첫 이름. tar는 열기 전에 이 파일을 담았다고 적어 둔다
        if path == traces / "linked-a.jsonl":
            path.unlink()

    _on_tar_entry(monkeypatch, before=lambda _: None, after=after)

    assert main(folders.create_args()) == 0

    (name,) = folders.names()
    restored = tmp_path / "restored"
    with tarfile.open(folders.backups / name, mode="r:") as outer:
        inner = outer.extractfile("traces.tar.gz")
        assert inner is not None
        with tarfile.open(fileobj=inner, mode="r:gz") as bundle:
            bundle.extractall(restored, filter="data")
    assert not (restored / "linked-a.jsonl").exists()
    assert (restored / "linked-b.jsonl").read_text(encoding="utf-8") == "linked-a.jsonl\n"
    assert (restored / "linked-c.jsonl").read_text(encoding="utf-8") == "linked-a.jsonl\n"


@pytest.mark.parametrize(
    ("folder", "error", "reason"),
    [
        ("traces", PermissionError, "트레이스 폴더를 묶지 못했다."),
        # 묶는 폴더 자체가 사라진 것은 건너뛰지 않는다. 빈 묶음이 성공한 백업이 되지 않는다
        ("traces_root", FileNotFoundError, "트레이스 폴더를 묶지 못했다."),
        # 플러그인 폴더를 묶는 규칙은 바꾸지 않는다
        ("plugins", FileNotFoundError, "플러그인 폴더를 묶지 못했다."),
    ],
)
async def test_사라진_것이_아닌_오류와_플러그인의_사라진_파일은_그_단계의_실패다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    folder: str,
    error: type[OSError],
    reason: str,
) -> None:
    use_tooling(monkeypatch, database)
    use_clock(monkeypatch, TickingClock())
    broken = {
        "traces": folders.traces / "run-1.jsonl",
        "traces_root": folders.traces,
        "plugins": folders.plugins / "agents" / "plugin.toml",
    }[folder]

    def before(path: Path) -> None:
        if path == broken:
            raise error(path)

    _on_tar_entry(monkeypatch, before=before, after=lambda _: None)

    assert main(folders.create_args()) == 1

    (name,) = folders.names()
    record = json.loads((folders.backups / name).read_text(encoding="utf-8"))
    assert record["reason"] == reason


async def test_같은_이름의_백업이_이미_있으면_실패의_기록이_번호를_붙여_남는다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    use_tooling(monkeypatch, database)
    use_clock(monkeypatch, FrozenClock())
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
    assert (record["format"], record["side"]) == (1, "agent-os")


# --- 잠금 -------------------------------------------------------------------------------------


async def test_다른_프로세스가_잠금을_쥐고_있으면_아무것도_만들지_않고_1로_끝난다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    use_tooling(monkeypatch, database)
    use_clock(monkeypatch, TickingClock())
    folders.backups.mkdir()
    holder = hold_lock(folders.backups)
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
    use_tooling(monkeypatch, database)
    use_clock(monkeypatch, TickingClock())
    monkeypatch.setattr(backups_adapter, "_lock", _lock_unsupported)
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
    "from agent_os import main as m\n"
    "from agent_os.adapters.backups import ToolConnection\n"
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
        # 별도 프로세스가 `agent_os`를 불러오는 데 시간이 든다(이 PC에서 10초를 넘겼다).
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
    use_tooling(monkeypatch, database)
    use_clock(monkeypatch, TickingClock())
    folders.backups.mkdir()
    started = "2026-12-04T10:00:00Z"
    manifest = json.dumps(
        {
            "format": 1,
            "side": "agent-os",
            "product_version": "0.0.0",
            "schema_revision": "0002",
            "trace_format": "3",
            "contents": MEMBERS,
            "started_at": started,
            "trigger": {"kind": "command"},
        }
    )
    left = "agent-os-backup-20261204T100000Z"
    _write_tar(folders.backups / f"{left}.tar.partial", "manifest.json", manifest)
    assert main(folders.create_args()) == 0
    names = folders.names()
    assert f"{left}.tar.partial" not in names
    assert f"{left}.failed.json" in names
    record = json.loads((folders.backups / f"{left}.failed.json").read_text(encoding="utf-8"))
    assert record["reason"] == "만드는 중에 서버나 명령이 꺼졌다."
    assert record["trigger"] == {"kind": "command"}
    assert record["started_at"] == started


async def test_머리_정보를_읽을_수_없는_만들다_만_파일은_지우기만_한다(
    database: ScopedDatabase, folders: Folders, monkeypatch: pytest.MonkeyPatch
) -> None:
    use_tooling(monkeypatch, database)
    use_clock(monkeypatch, TickingClock())
    folders.backups.mkdir()
    left = "agent-os-backup-20261204T100000Z"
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
    use_tooling(monkeypatch, database)
    use_clock(monkeypatch, TickingClock())
    assert main(folders.create_args()) == 0
    made = capsys.readouterr().out.strip().removeprefix("백업을 만들었다: ")
    folders.backups.mkdir(exist_ok=True)
    failed = "agent-os-backup-20261203T010000Z"
    (folders.backups / f"{failed}.failed.json").write_text(
        _failure_record("2026-12-03T01:00:00Z", "디스크에 자리가 없다.", {"kind": "now"}),
        encoding="utf-8",
    )
    headless = "agent-os-backup-20261202T010000Z"
    _write_tar(folders.backups / f"{headless}.tar", "other.txt", "x")
    unreadable = "agent-os-backup-20261201T010000Z"
    (folders.backups / f"{unreadable}.failed.json").write_text("not json", encoding="utf-8")
    (folders.backups / "agent-os-backup-bad.tar").write_bytes(b"x")
    (folders.backups / "notes.txt").write_text("x", encoding="utf-8")
    (folders.backups / "agent-os-backup-20261345T010000Z.tar").write_bytes(b"x")
    assert main(folders.list_args()) == 0
    captured = capsys.readouterr()
    assert captured.err == ""
    ok = _line_of(captured.out, made)
    assert ok[1] == "2026-12-05T03:00:00Z"
    assert ok[3] == "성공"
    assert ok[4] == version("agent-os")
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
    assert "agent-os-backup-bad" not in captured.out
    assert "notes.txt" not in captured.out
    assert "20261345" not in captured.out
    assert len(captured.out.splitlines()) == 4


async def test_첫_멤버가_링크인_묶음도_목록을_죽이지_않고_머리_정보를_읽지_못한_행이_된다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    use_tooling(monkeypatch, database)
    folders.backups.mkdir()
    linked = "agent-os-backup-20261202T010000Z"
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
    use_tooling(monkeypatch, database)
    use_clock(monkeypatch, TickingClock())
    folders.backups.mkdir()
    running = "agent-os-backup-20261205T020000Z"
    _write_tar(folders.backups / f"{running}.tar.partial", "manifest.json", "{}")
    holder = hold_lock(folders.backups)
    try:
        assert main(folders.list_args()) == 0
    finally:
        holder.kill()
        holder.wait()
    captured = capsys.readouterr()
    row = _line_of(captured.out, running)
    assert (row[1], row[3]) == ("2026-12-05T02:00:00Z", "백업 중")
    assert f"{running}.tar.partial" in folders.names()


async def test_백업_폴더가_없거나_비었으면_백업이_없다고_찍고_폴더를_만들지_않는다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    use_tooling(monkeypatch, database)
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
    use_tooling(monkeypatch, database, port=1)
    use_clock(monkeypatch, TickingClock())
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
    for text_out in (text, captured.err):
        assert MARKER not in text_out
        assert "agent_os:" + MARKER + "@" not in text_out
        assert re.search(r"[a-z_]+:[^\s@/]+@", text_out) is None


_RECORDER = (
    "import json, os, subprocess, sys\n"
    "with open(sys.argv[1], 'a', encoding='utf-8') as out:\n"
    "    out.write(json.dumps({'argv': sys.argv[2:], 'pgpassword': os.environ.get('PGPASSWORD'),"
    " 'url': os.environ.get('AGENT_OS_DATABASE_URL')}) + '\\n')\n"
    "sys.exit(subprocess.run(sys.argv[2:]).returncode)\n"
)


async def test_도구에는_비밀번호가_환경_변수로만_가고_연결_문자열은_가지_않는다(
    database: ScopedDatabase,
    folders: Folders,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """실제 도구 앞에 받은 인자와 환경을 적어 두는 앞머리를 끼워, 도구가 받은 것을 직접 본다."""
    use_tooling(monkeypatch, database)
    use_clock(monkeypatch, TickingClock())
    real = tooling_for(database)
    record = tmp_path / "calls.jsonl"
    wrapped = BackupTooling(
        prefix=(sys.executable, "-c", _RECORDER, str(record), *real.prefix),
        connection=real.connection,
    )
    replace_tooling(monkeypatch, wrapped)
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
            tool_error_lines: Callable[[str], Sequence[str]] | None = None,
        ) -> None:
            seen.append((tuple(tool_prefix), connection))
            super().__init__(
                directory,
                tool_prefix=tool_prefix,
                connection=connection,
                tool_error_lines=tool_error_lines,
            )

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
    use_tooling(monkeypatch, database)
    use_clock(monkeypatch, TickingClock())
    broken = BackupTooling(
        prefix=("no-such-tool-for-backup-test",), connection=tooling_for(database).connection
    )
    replace_tooling(monkeypatch, broken)
    assert main(folders.create_args()) == 1
    err = capsys.readouterr().err
    assert "도구를 띄우지 못했다(FileNotFoundError)" in err
    assert "no-such-tool-for-backup-test" not in err
    names = folders.names()
    assert len(names) == 1 and names[0].endswith(".failed.json")
    record = json.loads((folders.backups / names[0]).read_text(encoding="utf-8"))
    assert record["reason"] == "데이터베이스를 내보내지 못했다."


def test_64KiB를_넘는_데이터_줄은_만들기_명령의_표준_에러에도_싣지_않는다(
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    """만들기도 복원과 같은 오류 글 찍기 자리를 쓴다. 꼬리 64KiB만 남긴 뒤 거르면 `CONTEXT:` 줄의
    앞(라벨)이 잘려 값이 그대로 찍힌다. 가짜 도구가 첫 호출(`psql`)에서 그런 글을 내고 실패한다."""
    secret = "BACKUP-SECRET-MARKER-5d2e"
    tool_code = (
        "import sys\n"
        "sys.stderr.write('ERROR:  boom\\n')\n"
        f"sys.stderr.write('CONTEXT:  ' + 'x' * 70000 + '{secret}\\n')\n"
        "sys.stderr.write('psql: error: 끝\\n')\n"
        "sys.exit(1)\n"
    )
    replace_tooling(
        monkeypatch,
        BackupTooling(
            prefix=(sys.executable, "-c", tool_code),
            connection=ToolConnection("h", 1, "u", "d", "p"),
        ),
    )
    monkeypatch.setenv(DATABASE_URL_ENV, "postgresql://u:p@h:1/d")
    use_clock(monkeypatch, TickingClock())
    assert main(folders.create_args()) == 1
    err = capsys.readouterr().err
    assert "ERROR:  boom" in err
    assert "psql: error: 끝" in err
    assert secret not in err


async def test_같은_이름의_기록이_어느_꼴로든_있으면_번호를_붙여_실패한다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    use_tooling(monkeypatch, database)
    use_clock(monkeypatch, FrozenClock())
    folders.backups.mkdir()
    name = "agent-os-backup-20261205T030000Z"
    # 만들다 만 것(머리 정보를 읽을 수 있다)은 먼저 `<이름>.failed.json`이 되고, 이어 만들기가
    # 그 이름이 쓰여서 실패하며 기록은 `-2`로 남는다.
    started = "2026-12-05T03:00:00Z"
    manifest = json.dumps(
        {
            "format": 1,
            "side": "agent-os",
            "product_version": "0.0.0",
            "schema_revision": "0002",
            "trace_format": "3",
            "contents": MEMBERS,
            "started_at": started,
            "trigger": {"kind": "command"},
        }
    )
    _write_tar(folders.backups / f"{name}.tar.partial", "manifest.json", manifest)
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


# --- 인자 -------------------------------------------------------------------------------------


@pytest.mark.parametrize("omitted", ["--plugins-root", "--traces", "--backups"])
def test_폴더_인자가_하나라도_빠지면_2로_끝나고_아무것도_바뀌지_않는다(
    omitted: str,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    monkeypatch.setenv(DATABASE_URL_ENV, "postgresql://u:p@127.0.0.1:1/x")
    arguments = folders.create_args()
    at = arguments.index(omitted)
    del arguments[at : at + 2]
    with pytest.raises(SystemExit) as exit_info:
        main(arguments)
    assert exit_info.value.code == 2
    assert omitted in capsys.readouterr().err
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
    assert captured.err.startswith("AGENT_OS_DATABASE_URL 이 비어 있습니다.")
    assert not folders.backups.exists()
