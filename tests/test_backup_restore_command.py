"""`agent-os backup restore`(`agent_os.main.main`)를 실제 테스트 데이터베이스와 임시 폴더 셋에 붙여
본다(명세 ops-backup-upgrade Testing Decisions 1의 복원 몫, 티켓 04).

운영자가 보는 것을 본다. 종료 코드, 표준 출력과 표준 에러의 글, 데이터베이스와 폴더에 남은 것이다.
데이터베이스와 도구를 가짜로 바꾸지 않는다. 예외는 명세가 허락한 두 사례(데이터 줄 거르기와 다시
치기의 5단계)이고 거기서는 도구 앞머리가 `psql`만 실패시킨다(`tests/backup_tools.py`).
"""

from __future__ import annotations

import errno
import io
import json
import os
import shutil
import signal
import subprocess
import sys
import tarfile
import tempfile
import time
from collections.abc import Callable, Generator, Iterator
from contextlib import contextmanager
from pathlib import Path

import pytest
from sqlalchemy import text
from tests.backup_tools import (
    TickingClock,
    failing_psql_prefix,
    hold_lock,
    hold_server_lock,
    hold_worker_lock,
    replace_tooling,
    server_lock_state,
    tooling_for,
    use_clock,
    use_tooling,
    wait_until,
)
from tests.postgres_support import plain, revisions, tables
from tools.database_for_tests import ScopedDatabase

from agent_os import main as main_module
from agent_os.adapters import backups as backups_module
from agent_os.adapters.backups import LocalBackups, ToolConnection, WorkerLockFile
from agent_os.http.backups import without_data_lines
from agent_os.main import DATABASE_URL_ENV, BackupTooling, main

BUSY = "서버나 worker가 떠 있거나 백업이나 복원이 도는 중이다. 서버와 worker를 멈춘 뒤 다시 친다.\n"
RETRY = "같은 백업으로 다시 친다. 성공하기 전에는 서버와 worker를 띄우지 않는다."
NOT_A_TERMINAL = "터미널이 아니다. 확인 없이 덮으려면 --yes를 준다.\n"
SECRET = "OBU-SECRET-MARKER-9c1b"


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

    def _folders(self) -> list[str]:
        return [
            "--plugins-root",
            str(self.plugins),
            "--traces",
            str(self.traces),
            "--backups",
            str(self.backups),
        ]

    def create_args(self) -> list[str]:
        return ["backup", "create", *self._folders()]

    def restore_args(self, name: str, *, yes: bool = True) -> list[str]:
        return ["backup", "restore", name, *self._folders(), *(["--yes"] if yes else [])]

    def names(self) -> list[str]:
        """백업 폴더의 파일 이름들. 잠금 파일은 뺀다."""
        if not self.backups.exists():
            return []
        return sorted(p.name for p in self.backups.iterdir() if not p.name.startswith("."))

    def tree(self, root: Path) -> dict[str, str]:
        """폴더 안의 파일 경로와 글."""
        return {
            path.relative_to(root).as_posix(): path.read_text(encoding="utf-8")
            for path in sorted(root.rglob("*"))
            if path.is_file()
        }


@pytest.fixture
def folders(tmp_path: Path) -> Folders:
    return Folders(tmp_path)


class Terminal(io.StringIO):
    """터미널인 척하는 표준 입력."""

    def isatty(self) -> bool:
        return True


def _make_backup(
    database: ScopedDatabase, folders: Folders, monkeypatch: pytest.MonkeyPatch
) -> str:
    """진짜 만들기 명령으로 백업 하나를 만들고 그 이름을 돌려준다."""
    use_tooling(monkeypatch, database)
    use_clock(monkeypatch, TickingClock())
    assert main(folders.create_args()) == 0
    names = [n for n in folders.names() if n.endswith(".tar")]
    assert len(names) == 1
    return names[0].removesuffix(".tar")


async def _add_account(database: ScopedDatabase, name: str) -> None:
    async with plain(database, autocommit=True) as connection:
        await connection.execute(
            text(
                "INSERT INTO operator_accounts"
                " (name, tier, password_hash, failures, created_at)"
                " VALUES (:name, 'admin', NULL, 0, now())"
            ),
            {"name": name},
        )


def _visible_backup_files(folders: Folders) -> list[str]:
    # 잠금 파일처럼 점으로 시작하는 것은 복원이 만들고 쥐는 것이라 뺀다.
    return sorted(p.name for p in folders.backups.iterdir() if not p.name.startswith("."))


async def _accounts(database: ScopedDatabase) -> list[str]:
    async with plain(database) as connection:
        result = await connection.execute(text("SELECT name FROM operator_accounts ORDER BY name"))
        return [str(value) for value in result.scalars().all()]


async def _add_table(database: ScopedDatabase) -> None:
    async with plain(database, autocommit=True) as connection:
        await connection.execute(text("CREATE TABLE obu_extra (id integer PRIMARY KEY)"))


def _read_members(path: Path) -> list[tuple[str, bytes]]:
    with tarfile.open(path, mode="r:") as archive:
        members: list[tuple[str, bytes]] = []
        for member in archive:
            extracted = archive.extractfile(member)
            assert extracted is not None
            members.append((member.name, extracted.read()))
        return members


def _write_members(path: Path, members: list[tuple[str, bytes]]) -> None:
    with tarfile.open(path, mode="w") as archive:
        for name, data in members:
            info = tarfile.TarInfo(name)
            info.size = len(data)
            archive.addfile(info, io.BytesIO(data))


def _rewrite(
    folders: Folders,
    name: str,
    change: Callable[[list[tuple[str, bytes]]], list[tuple[str, bytes]]],
) -> None:
    path = folders.backups / f"{name}.tar"
    _write_members(path, change(_read_members(path)))


def _with_manifest(
    **changes: object,
) -> Callable[[list[tuple[str, bytes]]], list[tuple[str, bytes]]]:
    def change(members: list[tuple[str, bytes]]) -> list[tuple[str, bytes]]:
        manifest = json.loads(members[0][1])
        manifest.update(changes)
        return [(members[0][0], json.dumps(manifest).encode("utf-8")), *members[1:]]

    return change


def _truncate_dump(members: list[tuple[str, bytes]]) -> list[tuple[str, bytes]]:
    return [(n, d[:-40] if n == "database.pgdump" else d) for n, d in members]


def _without_mark(members: list[tuple[str, bytes]]) -> list[tuple[str, bytes]]:
    return members[:-1]


def _without_head(members: list[tuple[str, bytes]]) -> list[tuple[str, bytes]]:
    return members[1:]


# --- 덮어쓰기 ---------------------------------------------------------------------------------


async def test_복원하면_더한_표와_계정과_파일이_사라지고_백업한_때의_것만_남는다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    await _add_account(database, "kept")
    name = _make_backup(database, folders, monkeypatch)
    before_plugins = folders.tree(folders.plugins)
    before_traces = folders.tree(folders.traces)
    before_tables = await tables(database)
    before_revisions = await revisions(database)
    await _add_table(database)
    await _add_account(database, "added")
    (folders.plugins / "agents" / "later.toml").write_text("x\n", encoding="utf-8")
    (folders.plugins / "extra_dir").mkdir()
    (folders.traces / "run-2.jsonl").write_text("{}\n", encoding="utf-8")
    (folders.traces / "run-1.jsonl").write_text("changed\n", encoding="utf-8")
    capsys.readouterr()
    code = main(folders.restore_args(name))
    captured = capsys.readouterr()
    assert code == 0, captured.err
    assert captured.out == f"복원했다: {name}\n"
    assert await tables(database) == before_tables
    assert await revisions(database) == before_revisions
    assert await _accounts(database) == ["kept"]
    assert folders.tree(folders.plugins) == before_plugins
    assert folders.tree(folders.traces) == before_traces
    assert not (folders.plugins / "extra_dir").exists()
    assert folders.plugins.is_dir()
    assert folders.traces.is_dir()


async def test_쓸_수_있는_기본_임시_폴더가_없어도_복원한다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    # 단독 배포의 serve 는 읽기 전용 루트이고 쓸 수 있는 곳이 볼륨과 홈의 메모리 폴더뿐이라 기본
    # 임시 폴더가 없다. 도구의 오류 글을 받는 임시 파일이 기본 임시 폴더에 놓이면 복원이 "덤프를
    # 읽지 못했다"로 실패한다(단독 배포 e2e 가 처음 본 일). 백업을 만든 뒤에 기본 임시 폴더를 없는
    # 경로로 돌려, 복원이 그 폴더에 기대지 않는지 본다.
    await _add_account(database, "kept")
    name = _make_backup(database, folders, monkeypatch)
    await _add_account(database, "added")
    monkeypatch.setattr(tempfile, "tempdir", str(folders.backups.parent / "no-such-temp"))
    before_files = _visible_backup_files(folders)
    capsys.readouterr()
    code = main(folders.restore_args(name))
    captured = capsys.readouterr()
    assert code == 0, captured.err
    assert await _accounts(database) == ["kept"]
    # 오류 글 임시 파일이 백업 폴더에 놓여도 복원 뒤에 남거나 목록에 비치지 않는다.
    assert _visible_backup_files(folders) == before_files


async def test_복원은_무엇이_사라지는지_보이고_백업을_먼저_만들라고_알린다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    name = _make_backup(database, folders, monkeypatch)
    capsys.readouterr()
    assert main(folders.restore_args(name)) == 0
    err = capsys.readouterr().err
    assert f"복원할 백업: {name}" in err
    assert "만든 판: 0.0.0" in err
    assert "트리거: 서버 명령" in err
    assert "시작한 때: " in err
    assert str(folders.plugins) in err
    assert str(folders.traces) in err
    assert "agent-os backup create" in err


async def test_복원_뒤에도_같은_백업으로_다시_복원하면_같은_결과다(
    database: ScopedDatabase, folders: Folders, monkeypatch: pytest.MonkeyPatch
) -> None:
    name = _make_backup(database, folders, monkeypatch)
    assert main(folders.restore_args(name)) == 0
    assert main(folders.restore_args(name)) == 0
    assert (folders.backups / f"{name}.tar").exists()


# --- 확인 -------------------------------------------------------------------------------------


async def test_터미널이_아니고_yes도_없으면_1이고_아무것도_바뀌지_않는다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    name = _make_backup(database, folders, monkeypatch)
    await _add_table(database)
    (folders.plugins / "agents" / "later.toml").write_text("x\n", encoding="utf-8")
    monkeypatch.setattr(sys, "stdin", io.StringIO("y\n"))
    capsys.readouterr()
    assert main(folders.restore_args(name, yes=False)) == 1
    err = capsys.readouterr().err
    assert NOT_A_TERMINAL in err
    assert "obu_extra" in await tables(database)
    assert (folders.plugins / "agents" / "later.toml").exists()


async def test_터미널에서_n이면_바뀌지_않고_y면_복원한다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    name = _make_backup(database, folders, monkeypatch)
    await _add_table(database)
    monkeypatch.setattr(sys, "stdin", Terminal("n\n"))
    capsys.readouterr()
    assert main(folders.restore_args(name, yes=False)) == 1
    captured = capsys.readouterr()
    assert "복원하지 않았다" in captured.err
    assert captured.out == ""
    assert "obu_extra" in await tables(database)
    monkeypatch.setattr(sys, "stdin", Terminal("y\n"))
    assert main(folders.restore_args(name, yes=False)) == 0
    assert "obu_extra" not in await tables(database)


async def test_yes면_묻지_않는다(
    database: ScopedDatabase, folders: Folders, monkeypatch: pytest.MonkeyPatch
) -> None:
    name = _make_backup(database, folders, monkeypatch)
    await _add_table(database)

    class NeverRead(io.StringIO):
        def readline(self, size: int | None = -1) -> str:
            raise AssertionError("묻지 않아야 한다")

        def isatty(self) -> bool:
            return True

    monkeypatch.setattr(sys, "stdin", NeverRead())
    assert main(folders.restore_args(name)) == 0
    assert "obu_extra" not in await tables(database)


# --- 거절 -------------------------------------------------------------------------------------


REJECTIONS: list[tuple[str, Callable[[list[tuple[str, bytes]]], list[tuple[str, bytes]]], str]] = [
    ("머리_정보_없음", _without_head, "머리 정보"),
    ("표지_없음", _without_mark, "finished.json"),
    ("덤프_끝_잘림", _truncate_dump, "덤프"),
    ("위젯_쪽_백업", _with_manifest(side="widget"), "이 쪽(agent-os)의 백업이 아니다"),
    ("모르는_형식_번호", _with_manifest(format=2), "모르는 백업 형식 번호"),
    ("사슬에_없는_표의_판", _with_manifest(schema_revision="9999"), "새로운 판이 만든 백업"),
    ("읽지_못하는_트레이스_형식", _with_manifest(trace_format="9"), "트레이스 형식"),
]


@pytest.mark.parametrize(
    ("change", "reason"),
    [(c, r) for _, c, r in REJECTIONS],
    ids=[n for n, _, _ in REJECTIONS],
)
async def test_깨졌거나_받을_수_없는_백업은_1이고_데이터가_그대로다(
    change: Callable[[list[tuple[str, bytes]]], list[tuple[str, bytes]]],
    reason: str,
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    name = _make_backup(database, folders, monkeypatch)
    _rewrite(folders, name, change)
    await _add_table(database)
    await _add_account(database, "added")
    (folders.plugins / "agents" / "later.toml").write_text("x\n", encoding="utf-8")
    plugins, traces = folders.tree(folders.plugins), folders.tree(folders.traces)
    capsys.readouterr()
    code = main(folders.restore_args(name))
    captured = capsys.readouterr()
    assert code == 1, captured.err
    assert captured.out == ""
    assert "복원하지 않았다: " in captured.err
    assert reason in captured.err, f"받은 글: {captured.err!r}"
    assert "obu_extra" in await tables(database)
    assert await _accounts(database) == ["added"]
    assert folders.tree(folders.plugins) == plugins
    assert folders.tree(folders.traces) == traces


@pytest.mark.parametrize("kind", [tarfile.DIRTYPE, tarfile.SYMTYPE], ids=["디렉터리", "링크"])
async def test_덤프_멤버가_일반_파일이_아닌_백업은_1이고_데이터가_그대로다(
    kind: bytes,
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    """멤버 이름은 `database.pgdump`인데 디렉터리거나 자기를 가리키는 링크다. 트레이스백이 아니라
    글 한 줄의 거절이어야 하고, 지우기 전에 읽기만 하는 확인에서 멈춰 데이터가 그대로여야 한다."""
    name = _make_backup(database, folders, monkeypatch)
    path = folders.backups / f"{name}.tar"
    members = _read_members(path)
    with tarfile.open(path, mode="w") as archive:
        for member_name, data in members:
            info = tarfile.TarInfo(member_name)
            if member_name == "database.pgdump":
                info.type = kind
                if kind == tarfile.SYMTYPE:
                    info.linkname = "database.pgdump"
                archive.addfile(info)
            else:
                info.size = len(data)
                archive.addfile(info, io.BytesIO(data))
    await _add_table(database)
    await _add_account(database, "added")
    plugins, traces = folders.tree(folders.plugins), folders.tree(folders.traces)
    capsys.readouterr()
    code = main(folders.restore_args(name))
    captured = capsys.readouterr()
    assert code == 1, captured.err
    assert captured.out == ""
    assert "복원하지 않았다: " in captured.err
    assert "database.pgdump를 찾지 못했다." in captured.err
    assert "Traceback" not in captured.err
    assert "obu_extra" in await tables(database)
    assert await _accounts(database) == ["added"]
    assert folders.tree(folders.plugins) == plugins
    assert folders.tree(folders.traces) == traces


@pytest.mark.parametrize(
    ("member", "reason"),
    [("plugins.tar.gz", "플러그인 묶음"), ("traces.tar.gz", "트레이스 묶음")],
    ids=["플러그인", "트레이스"],
)
async def test_폴더_묶음_멤버가_자기를_가리키는_링크인_백업은_1이고_데이터가_그대로다(
    member: str,
    reason: str,
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    """링크를 따라 멤버를 열면 순환에 걸려 `RecursionError`가 난다(티켓 17). 트레이스백이 아니라
    글 한 줄의 거절이어야 하고, 지우기 전에 읽기만 하는 확인에서 멈춰 데이터가 그대로여야 한다."""
    name = _make_backup(database, folders, monkeypatch)
    path = folders.backups / f"{name}.tar"
    members = _read_members(path)
    with tarfile.open(path, mode="w") as archive:
        for member_name, data in members:
            info = tarfile.TarInfo(member_name)
            if member_name == member:
                info.type = tarfile.SYMTYPE
                info.linkname = member
                archive.addfile(info)
            else:
                info.size = len(data)
                archive.addfile(info, io.BytesIO(data))
    await _add_table(database)
    await _add_account(database, "added")
    plugins, traces = folders.tree(folders.plugins), folders.tree(folders.traces)
    capsys.readouterr()
    code = main(folders.restore_args(name))
    captured = capsys.readouterr()
    assert code == 1, captured.err
    assert captured.out == ""
    assert "복원하지 않았다: " in captured.err
    assert reason in captured.err, f"받은 글: {captured.err!r}"
    assert f"{member}를 찾지 못했다." in captured.err
    assert "Traceback" not in captured.err
    assert "obu_extra" in await tables(database)
    assert await _accounts(database) == ["added"]
    assert folders.tree(folders.plugins) == plugins
    assert folders.tree(folders.traces) == traces


async def test_묶음의_끝을_자른_백업도_거절한다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    name = _make_backup(database, folders, monkeypatch)
    path = folders.backups / f"{name}.tar"
    path.write_bytes(path.read_bytes()[: path.stat().st_size // 2])
    await _add_table(database)
    capsys.readouterr()
    assert main(folders.restore_args(name)) == 1
    err = capsys.readouterr().err
    assert "복원하지 않았다: " in err
    assert "묶음" in err
    assert "obu_extra" in await tables(database)


async def test_폴더_묶음이_끝까지_풀리지_않으면_지우기_전에_거절한다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    name = _make_backup(database, folders, monkeypatch)

    def broken(members: list[tuple[str, bytes]]) -> list[tuple[str, bytes]]:
        return [(n, d[:-8] if n == "plugins.tar.gz" else d) for n, d in members]

    _rewrite(folders, name, broken)
    await _add_table(database)
    capsys.readouterr()
    assert main(folders.restore_args(name)) == 1
    assert "플러그인 묶음" in capsys.readouterr().err
    assert "obu_extra" in await tables(database)


async def test_폴더_밖을_가리키는_묶음은_거절한다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    name = _make_backup(database, folders, monkeypatch)
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode="w:gz") as inner:
        info = tarfile.TarInfo("../escaped.txt")
        info.size = 2
        inner.addfile(info, io.BytesIO(b"x\n"))

    def escaping(members: list[tuple[str, bytes]]) -> list[tuple[str, bytes]]:
        return [(n, buffer.getvalue() if n == "traces.tar.gz" else d) for n, d in members]

    _rewrite(folders, name, escaping)
    await _add_table(database)
    capsys.readouterr()
    assert main(folders.restore_args(name)) == 1
    assert "트레이스 묶음" in capsys.readouterr().err
    assert "obu_extra" in await tables(database)
    assert not (folders.traces.parent / "escaped.txt").exists()


def _traces_bundle(entries: list[tuple[str, str, str]]) -> bytes:
    """트레이스 묶음(gzip tar)을 짓는다. 항목은 (종류, 이름, 내용이나 링크 대상)이고 종류는
    `file`이나 `hardlink`다."""
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode="w:gz") as inner:
        for kind, name, value in entries:
            info = tarfile.TarInfo(name)
            if kind == "hardlink":
                info.type = tarfile.LNKTYPE
                info.linkname = value
                inner.addfile(info)
            else:
                data = value.encode("utf-8")
                info.size = len(data)
                inner.addfile(info, io.BytesIO(data))
    return buffer.getvalue()


@pytest.mark.parametrize(
    "entries",
    [
        pytest.param([("hardlink", "b.jsonl", "ghost.jsonl")], id="대상이_묶음에_없다"),
        pytest.param(
            [("hardlink", "b.jsonl", "a.jsonl"), ("file", "a.jsonl", "x\n")],
            id="대상이_뒤에_나온다",
        ),
    ],
)
async def test_대상이_앞에_없는_하드링크_묶음은_지우기_전에_거절한다(
    entries: list[tuple[str, str, str]],
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    name = _make_backup(database, folders, monkeypatch)
    bundle = _traces_bundle(entries)

    def broken_link(members: list[tuple[str, bytes]]) -> list[tuple[str, bytes]]:
        return [(n, bundle if n == "traces.tar.gz" else d) for n, d in members]

    _rewrite(folders, name, broken_link)
    await _add_table(database)
    before = folders.tree(folders.traces)
    capsys.readouterr()
    assert main(folders.restore_args(name)) == 1
    assert "트레이스 묶음" in capsys.readouterr().err
    assert "obu_extra" in await tables(database)
    assert folders.tree(folders.traces) == before


async def test_대상이_앞에_있는_하드링크_묶음은_받는다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    name = _make_backup(database, folders, monkeypatch)
    bundle = _traces_bundle([("file", "a.jsonl", "x\n"), ("hardlink", "b.jsonl", "a.jsonl")])

    def linked(members: list[tuple[str, bytes]]) -> list[tuple[str, bytes]]:
        return [(n, bundle if n == "traces.tar.gz" else d) for n, d in members]

    _rewrite(folders, name, linked)
    capsys.readouterr()
    assert main(folders.restore_args(name)) == 0
    assert folders.tree(folders.traces) == {"a.jsonl": "x\n", "b.jsonl": "x\n"}


def test_폴더를_열거할_수_없으면_쓸_수_없는_폴더다(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """쓰기와 실행 권한만 있고 읽기 권한이 없는 폴더는 `os.access`를 지나지만, 폴더를 비우는
    단계가 열거에 실패한다. 윈도에서는 그 권한 조합을 만들 수 없어 열거 실패를 흉내 낸다."""
    folder = tmp_path / "plugins"
    folder.mkdir()
    volume = LocalBackups(tmp_path / "backups")
    assert volume.usable_folder(folder)

    real_scandir = os.scandir

    def refusing(path: Path) -> Iterator[os.DirEntry[str]]:
        if Path(path) == folder:
            raise PermissionError(13, "Permission denied", str(path))
        return real_scandir(path)

    monkeypatch.setattr(backups_module.os, "scandir", refusing)
    assert not volume.usable_folder(folder)


@pytest.mark.parametrize(
    ("own", "theirs", "expected"),
    [
        ("0.1.0-rc.9", "0.1.0-rc.10", 1),
        ("0.1.0-rc.10", "0.1.0-rc.9", 0),
        ("0.1.0-rc.9", "0.1.0", 1),
        ("0.1.0", "0.1.0-rc.9", 0),
        ("0.1.0", "0.1.0", 0),
        ("0.1.0", "0.2.0", 1),
        ("0.0.0", "9.9.9", 0),
        ("0.1.0", "0.0.0", 0),
        ("0.1.0", "banana", 1),
    ],
)
async def test_제품_판이_더_새로운_백업은_거절하고_견줄_수_없으면_건너뛴다(
    own: str,
    theirs: str,
    expected: int,
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    name = _make_backup(database, folders, monkeypatch)
    _rewrite(folders, name, _with_manifest(product_version=theirs))

    def own_version(_name: str) -> str:
        return own

    monkeypatch.setattr(main_module, "version", own_version)
    capsys.readouterr()
    assert main(folders.restore_args(name)) == expected
    err = capsys.readouterr().err
    if expected == 1:
        assert "복원하지 않았다: " in err
        assert "제품 판" in err
    else:
        assert "복원하지 않았다" not in err


async def test_없는_백업이나_이름_꼴이_아닌_것은_거절한다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    _make_backup(database, folders, monkeypatch)
    capsys.readouterr()
    assert main(folders.restore_args("agent-os-backup-20260101T000000Z")) == 1
    assert "복원하지 않았다: 그 이름의 백업이 백업 폴더에 없다." in capsys.readouterr().err
    assert main(folders.restore_args("../escape")) == 1
    assert "복원하지 않았다: 백업 이름의 꼴이 아니다." in capsys.readouterr().err


async def test_플러그인_폴더가_없으면_지우기_전에_거절한다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    name = _make_backup(database, folders, monkeypatch)
    await _add_table(database)
    capsys.readouterr()
    args = folders.restore_args(name)
    args[args.index("--plugins-root") + 1] = str(folders.plugins.parent / "nowhere")
    assert main(args) == 1
    assert "플러그인 폴더" in capsys.readouterr().err
    assert "obu_extra" in await tables(database)


def _with_folder(args: list[str], option: str, folder: Path) -> list[str]:
    changed = list(args)
    changed[changed.index(option) + 1] = str(folder)
    return changed


def _names_under(root: Path) -> list[str]:
    """폴더 안의 경로 이름들. 백업 파일(이진)이 들어 있을 수 있어 글을 읽지 않고, 명령이 거절하기
    전에 만드는 잠금 파일(점으로 시작)은 뺀다."""
    return sorted(
        path.relative_to(root).as_posix()
        for path in root.rglob("*")
        if not path.name.startswith(".")
    )


@pytest.mark.parametrize(
    "overlap",
    [
        "백업이 플러그인 폴더 안",
        "백업이 트레이스 폴더 안",
        "두 폴더가 같다",
        "트레이스가 플러그인 폴더 안",
    ],
)
async def test_세_폴더가_겹치면_지우기_전에_거절한다(
    overlap: str,
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    """백업 폴더가 지울 폴더 안에 있으면 복원이 백업 파일까지 지워 같은 백업으로 다시 칠 수 없고,
    두 폴더가 겹치면 뒤의 복원이 앞의 결과를 덮는다. 데이터베이스를 바꾸기 전에 막는다."""
    name = _make_backup(database, folders, monkeypatch)
    await _add_table(database)
    args = folders.restore_args(name)
    if overlap == "백업이 플러그인 폴더 안":
        moved = folders.plugins / "kept-backups"
        folders.backups.rename(moved)
        args = _with_folder(args, "--backups", moved)
    elif overlap == "백업이 트레이스 폴더 안":
        moved = folders.traces / "kept-backups"
        folders.backups.rename(moved)
        args = _with_folder(args, "--backups", moved)
    elif overlap == "두 폴더가 같다":
        args = _with_folder(args, "--traces", folders.plugins)
    else:
        args = _with_folder(args, "--traces", folders.plugins / "agents")
    before = _names_under(folders.plugins)
    capsys.readouterr()
    assert main(args) == 1
    err = capsys.readouterr().err
    assert "겹친다" in err
    assert "복원한다." not in err
    assert "obu_extra" in await tables(database)
    assert _names_under(folders.plugins) == before


async def test_폴더가_서로_떨어져_있으면_거절하지_않는다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    """이름만 앞부분이 같은 폴더(`plugins`와 `plugins-extra`)는 겹침이 아니다."""
    name = _make_backup(database, folders, monkeypatch)
    sibling = folders.plugins.parent / "plugins-extra"
    sibling.mkdir()
    capsys.readouterr()
    assert main(_with_folder(folders.restore_args(name), "--traces", sibling)) == 0
    assert "겹친다" not in capsys.readouterr().err


# --- 잠금-------------------------------------------------------------------------------------


def _can_lock(directory: Path) -> bool:
    lock = LocalBackups(directory).try_lock()
    if lock is None:
        return False
    lock.release()
    return True


def _is_free(which: str, directory: Path) -> bool:
    """`which`(`backup`이나 `server`나 `worker`)의 잠금이 비었는지 본다."""
    if which == "backup":
        return _can_lock(directory)
    if which == "worker":
        return not WorkerLockFile(directory).worker_running()
    return server_lock_state(directory, module="agent_os.adapters.backups") == "free"


@pytest.mark.parametrize("which", ["backup", "server", "worker"])
async def test_다른_프로세스가_잠금을_쥐고_있으면_1이고_바뀌지_않으며_죽인_뒤에는_된다(
    which: str,
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    name = _make_backup(database, folders, monkeypatch)
    await _add_table(database)
    hold = {"backup": hold_lock, "server": hold_server_lock, "worker": hold_worker_lock}[which]
    holder = hold(folders.backups)
    try:
        capsys.readouterr()
        assert main(folders.restore_args(name)) == 1
        captured = capsys.readouterr()
        assert (captured.out, captured.err) == ("", BUSY)
        assert "obu_extra" in await tables(database)
    finally:
        holder.kill()
        holder.wait()
    # 쥐었던 잠금이 풀리기를 기다린다. 다른 쪽 잠금이 비어 있는 것만 보면 곧바로 참이 된다.
    assert wait_until(lambda: _is_free(which, folders.backups))
    assert main(folders.restore_args(name)) == 0
    assert "obu_extra" not in await tables(database)


async def test_복원이_끝나면_세_잠금이_풀린다(
    database: ScopedDatabase, folders: Folders, monkeypatch: pytest.MonkeyPatch
) -> None:
    name = _make_backup(database, folders, monkeypatch)
    assert main(folders.restore_args(name)) == 0
    assert _can_lock(folders.backups)
    assert server_lock_state(folders.backups, module="agent_os.adapters.backups") == "free"
    assert _is_free("worker", folders.backups)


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


async def test_명령이_죽어도_띄운_도구가_살아_있는_동안은_세_잠금이_막는다(
    database: ScopedDatabase, folders: Folders, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    """복원 명령을 별도 프로세스로 띄우고 도구 앞머리를 오래 자는 명령으로 바꿔 `kill -9`로 죽인다.
    리눅스는 도구가 세 잠금의 핸들을 물려받아 도구가 살아 있는 동안 막고 끝나면 풀린다. 윈도의
    `msvcrt.locking`은 도구에 이어지지 않아 명령이 죽으면 바로 풀린다. 갈래는 본문에서 플랫폼으로
    가른다(`tests/conftest.py`가 skip을 세션 실패로 만든다)."""
    name = _make_backup(database, folders, monkeypatch)
    pid_file = tmp_path / "sleeper.pid"
    environment = {
        **os.environ,
        "SLEEPER_PID_FILE": str(pid_file),
        DATABASE_URL_ENV: database.text(),
    }
    error_file = tmp_path / "command.stderr"
    with error_file.open("wb") as errors:
        command = subprocess.Popen(
            [sys.executable, "-c", _RUN_COMMAND, _SLEEPER, *folders.restore_args(name)],
            env=environment,
            stderr=errors,
        )

    def server_free() -> bool:
        return server_lock_state(folders.backups, module="agent_os.adapters.backups") == "free"

    def worker_free() -> bool:
        return _is_free("worker", folders.backups)

    sleeper_killed = False
    try:
        started = wait_until(lambda: pid_file.exists() and pid_file.read_text() != "", seconds=90)
        assert started, error_file.read_text(encoding="utf-8", errors="replace")
        sleeper = int(pid_file.read_text())
        assert not _can_lock(folders.backups)
        assert not server_free() and not worker_free()
        command.kill()
        command.wait()

        def all_free() -> bool:
            return _can_lock(folders.backups) and server_free() and worker_free()

        if sys.platform == "win32":
            assert wait_until(all_free)
        else:
            assert not _can_lock(folders.backups)
            assert not server_free() and not worker_free()
            os.kill(sleeper, signal.SIGKILL)
            sleeper_killed = True
            assert wait_until(all_free)
    finally:
        command.kill()
        # 이미 죽인 sleeper의 PID는 다른 프로세스가 받았을 수 있어 다시 신호를 보내지 않는다.
        if not sleeper_killed and pid_file.exists() and pid_file.read_text() != "":
            try:
                os.kill(int(pid_file.read_text()), signal.SIGTERM)
            except (ProcessLookupError, PermissionError):
                pass


# --- 복원한 뒤의 평가 -------------------------------------------------------------------------


async def _add_evaluations(database: ScopedDatabase, states: list[tuple[str, str | None]]) -> None:
    """상태와 중단된 까닭만 다른 평가를 차례로 넣는다."""
    async with plain(database, autocommit=True) as connection:
        await connection.execute(
            text(
                "INSERT INTO evaluation_sets (id, name, latest_version, created_at, created_by)"
                " VALUES ('00000000-0000-0000-0000-000000000001', 'set', 1, now(), 'a')"
            )
        )
        await connection.execute(
            text(
                "INSERT INTO evaluation_set_versions (set_id, version, saved_at, saved_by,"
                " settings, items, item_count, criterion_count) VALUES"
                " ('00000000-0000-0000-0000-000000000001', 1, now(), 'a', '{}', '[]', 0, 0)"
            )
        )
        for number, (state, interruption) in enumerate(states):
            await connection.execute(
                text(
                    "INSERT INTO evaluations (id, set_id, set_version, agent, model, state,"
                    " interruption, queued_at, started_at, started_by) VALUES"
                    " (gen_random_uuid(), '00000000-0000-0000-0000-000000000001', 1, :agent,"
                    " 'm', :state, :interruption, now(), now(), 'a')"
                ),
                {"agent": f"agent-{number}", "state": state, "interruption": interruption},
            )


async def _evaluation_states(database: ScopedDatabase) -> list[tuple[str, str | None]]:
    async with plain(database) as connection:
        result = await connection.execute(
            text("SELECT state, interruption FROM evaluations ORDER BY agent")
        )
        return [(row.state, row.interruption) for row in result]


async def test_복원하면_끝나지_않은_평가만_복원으로_중단됨이_된다(
    database: ScopedDatabase, folders: Folders, monkeypatch: pytest.MonkeyPatch
) -> None:
    await _add_evaluations(
        database,
        [
            ("running", None),
            ("queued", None),
            ("stopping", None),
            ("finished", None),
            ("interrupted", "stopped"),
        ],
    )
    name = _make_backup(database, folders, monkeypatch)

    assert main(folders.restore_args(name)) == 0

    assert await _evaluation_states(database) == [
        ("interrupted", "restored"),
        ("interrupted", "restored"),
        ("interrupted", "restored"),
        ("finished", None),
        ("interrupted", "stopped"),
    ]


async def test_평가_표가_없는_백업도_복원한다(
    database: ScopedDatabase, folders: Folders, monkeypatch: pytest.MonkeyPatch
) -> None:
    async with plain(database, autocommit=True) as connection:
        await connection.execute(
            text(
                "DROP TABLE evaluation_verdicts, evaluation_attempts, evaluations,"
                " evaluation_set_versions, evaluation_sets"
            )
        )
    name = _make_backup(database, folders, monkeypatch)

    assert main(folders.restore_args(name)) == 0


# --- 남은 것 ----------------------------------------------------------------------------------


async def test_잠금이_풀린_만들다_만_파일은_복원이_실패의_기록으로_바꾼다(
    database: ScopedDatabase, folders: Folders, monkeypatch: pytest.MonkeyPatch
) -> None:
    name = _make_backup(database, folders, monkeypatch)
    started = "2026-12-04T10:00:00Z"
    manifest = json.dumps(
        {
            "format": 1,
            "side": "agent-os",
            "product_version": "0.0.0",
            "schema_revision": "0002",
            "trace_format": "3",
            "contents": [],
            "started_at": started,
            "trigger": {"kind": "command"},
        }
    ).encode("utf-8")
    left = "agent-os-backup-20261204T100000Z"
    _write_members(folders.backups / f"{left}.tar.partial", [("manifest.json", manifest)])
    assert main(folders.restore_args(name)) == 0
    names = folders.names()
    assert f"{left}.tar.partial" not in names
    assert f"{left}.failed.json" in names
    record = json.loads((folders.backups / f"{left}.failed.json").read_text(encoding="utf-8"))
    assert record["reason"] == "만드는 중에 서버나 명령이 꺼졌다."


# --- 데이터 줄과 다시 치기 ----------------------------------------------------------------------


def _failing_psql(database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch, text_: str) -> None:
    real = tooling_for(database)
    replace_tooling(
        monkeypatch, BackupTooling(prefix=failing_psql_prefix(text_), connection=real.connection)
    )


async def test_도구_오류_글의_데이터_줄은_표준_에러에_싣지_않는다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    name = _make_backup(database, folders, monkeypatch)
    _failing_psql(
        database,
        monkeypatch,
        "psql:<stdin>:7: ERROR:  invalid input syntax\n"
        f"LINE 1: INSERT INTO t VALUES ('{SECRET}')\n"
        "        ^\n"
        f'CONTEXT:  COPY operator_refresh_tokens, line 2: "{SECRET}"\n'
        f"  이어진 줄 {SECRET}\n"
        f"DETAIL:  Key (name)=({SECRET}) already exists.\n"
        "psql: error: 끝\n",
    )
    capsys.readouterr()
    assert main(folders.restore_args(name)) == 1
    err = capsys.readouterr().err
    assert "psql:<stdin>:7: ERROR:  invalid input syntax" in err
    assert "psql: error: 끝" in err
    assert SECRET not in err
    assert "CONTEXT:" not in err
    assert "DETAIL:" not in err
    assert "LINE 1:" not in err


async def test_데이터베이스_단계가_실패하면_단계를_알리고_폴더는_그대로이며_다시_치면_끝까지_간다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    name = _make_backup(database, folders, monkeypatch)
    await _add_table(database)
    (folders.plugins / "agents" / "later.toml").write_text("x\n", encoding="utf-8")
    plugins, traces = folders.tree(folders.plugins), folders.tree(folders.traces)
    _failing_psql(database, monkeypatch, "ERROR:  boom\n")
    capsys.readouterr()
    assert main(folders.restore_args(name)) == 1
    err = capsys.readouterr().err
    assert "복원에 실패했다: 데이터베이스 단계." in err
    assert RETRY in err
    assert folders.tree(folders.plugins) == plugins
    assert folders.tree(folders.traces) == traces
    assert "obu_extra" in await tables(database)
    use_tooling(monkeypatch, database)
    assert main(folders.restore_args(name)) == 0
    assert "obu_extra" not in await tables(database)
    assert not (folders.plugins / "agents" / "later.toml").exists()


def _fake_tools(marker: Path, *, restore_sleeps: bool) -> str:
    """가짜 도구. `pg_restore`는 오래 자거나 바로 0으로 끝난다. `psql`은 입력을 끝까지 읽으면
    `marker` 파일을 쓴다(입력의 끝을 정상 끝으로 받아 커밋한 것의 대역)."""
    restore = "time.sleep(60)" if restore_sleeps else "pass"
    return (
        "import sys, time\n"
        "if sys.argv[1] == 'pg_restore':\n"
        f"    {restore}\n"
        "else:\n"
        "    sys.stdin.buffer.read()\n"
        f"    open({str(marker)!r}, 'w').write('committed')\n"
    )


def _volume_with_dump(tmp_path: Path, tool_code: str) -> tuple[LocalBackups, str]:
    folder = tmp_path / "backups"
    folder.mkdir()
    name = "agent-os-backup-20261205T030000Z"
    _write_members(folder / f"{name}.tar", [("database.pgdump", b"dump")])
    volume = LocalBackups(
        folder,
        tool_prefix=(sys.executable, "-c", tool_code),
        connection=ToolConnection("h", 1, "u", "d", "p"),
        tool_error_lines=without_data_lines,
    )
    return volume, name


@pytest.mark.parametrize("failure", [OSError("읽기 실패"), KeyboardInterrupt()])
def test_흘리다_끊기면_psql을_끊어_잘린_입력이_커밋되지_않는다(
    failure: BaseException, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """`psql`은 입력의 끝(EOF)을 정상 끝으로 받아 커밋한다. 가드를 붙일 수 없는 끊김에서는 입력을
    닫기 전에 `psql`을 끊어야 한다. 가짜 `psql`은 입력을 끝까지 읽으면 표지 파일을 쓴다."""
    marker = tmp_path / "committed"
    volume, name = _volume_with_dump(tmp_path, _fake_tools(marker, restore_sleeps=True))

    def broken(*_arguments: object) -> bool:
        raise failure

    monkeypatch.setattr(backups_module, "_pump", broken)
    if isinstance(failure, KeyboardInterrupt):
        with pytest.raises(KeyboardInterrupt):
            volume.restore_database(name)
    else:
        assert not volume.restore_database(name).ok
    assert not marker.exists()


def test_끊기지_않으면_가짜_psql은_입력을_끝까지_읽고_표지를_쓴다(tmp_path: Path) -> None:
    """위 시험의 대조군. 표지 파일이 입력을 끝까지 읽은 것을 실제로 알리는지 본다. 이 대조군이
    없으면 표지가 영영 안 생기는 시험(경로를 잘못 가리킴)도 초록이다."""
    marker = tmp_path / "committed"
    volume, name = _volume_with_dump(tmp_path, _fake_tools(marker, restore_sleeps=False))
    assert volume.restore_database(name).ok
    assert marker.read_text(encoding="utf-8") == "committed"


def test_두_번째_도구가_뜨지_못하면_먼저_띄운_도구를_거둔다(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """`psql`을 띄우다 실패해도 이미 띄운 `pg_restore`가 남지 않아야 한다. 가짜 `pg_restore`는
    50밀리초마다 박동 파일을 쓰고, 거둔 뒤에는 박동이 멈춰 있어야 한다."""
    beat = tmp_path / "beat"
    tool_code = (
        "import sys, time\n"
        "if sys.argv[1] == 'pg_restore':\n"
        "    while True:\n"
        f"        open({str(beat)!r}, 'w').write(str(time.time()))\n"
        "        time.sleep(0.05)\n"
    )
    volume, name = _volume_with_dump(tmp_path, tool_code)

    def psql_arguments(self: LocalBackups) -> list[str]:
        # `pg_restore`가 떠서 박동을 쓴 뒤에 `psql`이 못 뜨는 상황을 만든다.
        assert wait_until(beat.exists)
        raise OSError("psql 없음")

    monkeypatch.setattr(LocalBackups, "_psql_arguments", psql_arguments)
    result = volume.restore_database(name)
    assert not result.ok
    assert "도구를 띄우지 못했다" in result.tool_error
    stopped = beat.read_text(encoding="utf-8")
    time.sleep(0.5)
    assert beat.read_text(encoding="utf-8") == stopped


async def test_정상_끝_표지_없이_입력만_닫히면_진짜_psql은_커밋하지_않고_되돌린다(
    database: ScopedDatabase, folders: Folders, monkeypatch: pytest.MonkeyPatch
) -> None:
    """복원 명령이 `kill -9`로 죽으면 커널이 파이프를 닫아 `psql`이 입력의 끝만 받는다. 정상 끝 표지
    (`\\endif`)가 끝내 오지 않는 흐름을 만들어, 진짜 `psql`이 그 트랜잭션을 되돌리는지 본다.
    복원이 커밋됐다면 비우는 문장이 `obu_extra`를 지웠을 것이다."""
    name = _make_backup(database, folders, monkeypatch)
    await _add_table(database)
    real = tooling_for(database)
    # 정상 끝 표지를 붙이는 줄만 빈 줄로 바꿔, 입력이 표지 없이 닫히는 때를 만든다.
    monkeypatch.setattr(backups_module, "_COMPLETE_SQL", b"")
    volume = LocalBackups(
        folders.backups,
        tool_prefix=real.prefix,
        connection=real.connection,
        tool_error_lines=without_data_lines,
    )
    result = volume.restore_database(name)
    assert not result.ok
    assert "endif" in result.tool_error
    assert "obu_extra" in await tables(database)


@contextmanager
def _undeletable(folder: Path, monkeypatch: pytest.MonkeyPatch) -> Generator[None]:
    """플러그인 폴더 안에 지울 수 없는 것을 둔다. 윈도는 열어 둔 파일이다. 그 밖에서는 쓰기 권한을
    빼도 root(uid 0)인 클라우드 컨테이너에서 지워지므로, 하위 폴더를 지우는 `rmtree`만 실패하게
    만든다(대기열 80과 같은 길)."""
    if sys.platform == "win32":
        held = folder / "agents" / "held.txt"
        held.write_text("x\n", encoding="utf-8")
        with held.open("r"):
            yield
        return
    locked = folder / "locked"
    locked.mkdir()
    (locked / "file.txt").write_text("x\n", encoding="utf-8")
    real_rmtree = shutil.rmtree

    def refusing(path: Path) -> None:
        if Path(path) == locked:
            raise PermissionError(13, "Permission denied", str(path))
        real_rmtree(path)

    with monkeypatch.context() as patched:
        patched.setattr(backups_module.shutil, "rmtree", refusing)
        yield


async def test_폴더_단계가_실패하면_단계를_알리고_치운_뒤_다시_치면_백업한_때의_것만_남는다(
    database: ScopedDatabase,
    folders: Folders,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    name = _make_backup(database, folders, monkeypatch)
    before = folders.tree(folders.plugins)
    (folders.plugins / "agents" / "later.toml").write_text("x\n", encoding="utf-8")
    capsys.readouterr()
    with _undeletable(folders.plugins, monkeypatch):
        code = main(folders.restore_args(name))
        assert code == 1, f"지우지 못했는데 복원의 종료 코드가 {code} 이다"
        err = capsys.readouterr().err
        assert "복원에 실패했다: 플러그인 폴더 단계." in err
        assert RETRY in err
    assert main(folders.restore_args(name)) == 0
    assert folders.tree(folders.plugins) == before


# --- 위젯 쪽 복원(05)을 만들며 짚은 같은 틈 여섯(티켓 16) ---------------------------------------


def test_64KiB를_넘는_데이터_줄은_잘리기_전에_거른다(tmp_path: Path) -> None:
    """꼬리 64KiB만 남긴 뒤 거르면 `CONTEXT:` 줄의 앞(라벨)이 잘려 값이 그대로 남는다."""
    tool_code = (
        "import sys\n"
        "if sys.argv[1] == 'psql':\n"
        "    sys.stdin.buffer.read()\n"
        "    sys.stderr.write('ERROR:  boom\\n')\n"
        f"    sys.stderr.write('CONTEXT:  ' + 'x' * 70000 + '{SECRET}\\n')\n"
        "    sys.stderr.write('psql: error: 끝\\n')\n"
        "    sys.exit(1)\n"
    )
    volume, name = _volume_with_dump(tmp_path, tool_code)
    result = volume.restore_database(name)
    assert not result.ok
    assert "ERROR:  boom" in result.tool_error
    assert "psql: error: 끝" in result.tool_error
    assert SECRET not in result.tool_error


@pytest.mark.parametrize("kind", [tarfile.DIRTYPE, tarfile.SYMTYPE])
@pytest.mark.parametrize("step", ["verify_dump", "restore_database"])
def test_덤프_멤버가_일반_파일이_아닌_묶음은_글_한_줄로_실패한다(
    tmp_path: Path, step: str, kind: bytes
) -> None:
    """멤버 이름은 `database.pgdump`인데 디렉터리거나 자기를 가리키는 링크라 내용을 읽을 수 없다.
    트레이스백이 아니라 실패 결과여야 한다."""
    folder = tmp_path / "backups"
    folder.mkdir()
    name = "agent-os-backup-20261205T030000Z"
    with tarfile.open(folder / f"{name}.tar", mode="w") as archive:
        info = tarfile.TarInfo("database.pgdump")
        info.type = kind
        if kind == tarfile.SYMTYPE:
            info.linkname = "database.pgdump"
        archive.addfile(info)
    volume = LocalBackups(
        folder,
        tool_prefix=(sys.executable, "-c", "pass"),
        connection=ToolConnection("h", 1, "u", "d", "p"),
    )
    result = getattr(volume, step)(name)
    assert not result.ok
    assert result.tool_error == "database.pgdump를 찾지 못했다."


@pytest.mark.parametrize(
    ("kind", "linkname"),
    [
        pytest.param(tarfile.SYMTYPE, "plugins.tar.gz", id="자기를_가리키는_링크"),
        pytest.param(tarfile.SYMTYPE, "other.tar.gz", id="정상_멤버를_가리키는_링크"),
        pytest.param(tarfile.LNKTYPE, "other.tar.gz", id="정상_멤버를_가리키는_하드_링크"),
        pytest.param(tarfile.DIRTYPE, "", id="디렉터리"),
    ],
)
@pytest.mark.parametrize("step", ["verify_bundle", "restore_folder"])
def test_폴더_묶음_멤버가_일반_파일이_아니면_글_한_줄로_실패한다(
    tmp_path: Path, step: str, kind: bytes, linkname: str
) -> None:
    """멤버 이름은 `plugins.tar.gz`인데 일반 파일이 아니다. 자기를 가리키는 링크는 따라 열면 순환에
    걸려 `RecursionError`가 났다(티켓 17). 앞선 정상 묶음(`other.tar.gz`, 빈 gzip tar)을 가리키는
    링크도 따라가 열지 않고 거절한다(덤프 멤버와 같다, 티켓 16). 트레이스백이 아니라 실패 결과여야
    한다."""
    folder = tmp_path / "backups"
    folder.mkdir()
    target = tmp_path / "plugins"
    target.mkdir()
    name = "agent-os-backup-20261205T030000Z"
    empty = _traces_bundle([])
    with tarfile.open(folder / f"{name}.tar", mode="w") as archive:
        other = tarfile.TarInfo("other.tar.gz")
        other.size = len(empty)
        archive.addfile(other, io.BytesIO(empty))
        info = tarfile.TarInfo("plugins.tar.gz")
        info.type = kind
        info.linkname = linkname
        archive.addfile(info)
    volume = LocalBackups(
        folder,
        tool_prefix=(sys.executable, "-c", "pass"),
        connection=ToolConnection("h", 1, "u", "d", "p"),
    )
    result = getattr(volume, step)(name, "plugins.tar.gz", target)
    assert not result.ok
    assert result.tool_error == "plugins.tar.gz를 찾지 못했다."


def test_도구_환경에서_접속_대상을_바꾸는_변수를_뺀다(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """`PGHOSTADDR`는 `-h`보다 앞서 접속 주소를 정한다. 상속하면 복원이 주소가 가리키지 않은 서버를
    비울 수 있다. 가짜 `pg_restore`가 자기 환경에 그 변수가 있는지 표지 파일에 적는다."""
    seen = tmp_path / "seen"
    tool_code = (
        "import os, sys\n"
        "if sys.argv[1] == 'pg_restore':\n"
        f"    open({str(seen)!r}, 'w').write(','.join(\n"
        "        k for k in ('PGHOSTADDR', 'PGHOST', 'PGPORT', 'PGUSER', 'PGDATABASE',\n"
        "                    'PGSERVICE', 'PGSERVICEFILE', 'PGPASSWORD') if k in os.environ))\n"
        "else:\n"
        "    sys.stdin.buffer.read()\n"
    )
    volume, name = _volume_with_dump(tmp_path, tool_code)
    for variable in (
        "PGHOSTADDR",
        "PGHOST",
        "PGPORT",
        "PGUSER",
        "PGDATABASE",
        "PGSERVICE",
        "PGSERVICEFILE",
    ):
        monkeypatch.setenv(variable, "elsewhere")
    assert volume.restore_database(name).ok
    assert seen.read_text(encoding="utf-8") == "PGPASSWORD"


@pytest.mark.parametrize("ending", ["", "\n"], ids=["줄바꿈_없이_끝남", "줄바꿈으로_끝남"])
def test_두_도구가_모두_오류를_내면_줄을_바꿔_잇는다(tmp_path: Path, ending: str) -> None:
    """도구의 글이 줄바꿈 없이 끝나면 두 글이 한 줄로 붙는다. 줄바꿈으로 끝나도 끝 줄바꿈이 남지
    않아야 한다."""
    tool_code = (
        "import sys\n"
        "if sys.argv[1] == 'pg_restore':\n"
        f"    sys.stderr.write('restore-error' + {ending!r})\n"
        "    sys.exit(1)\n"
        "sys.stdin.buffer.read()\n"
        f"sys.stderr.write('psql-error' + {ending!r})\n"
        "sys.exit(1)\n"
    )
    volume, name = _volume_with_dump(tmp_path, tool_code)
    result = volume.restore_database(name)
    assert not result.ok
    assert result.tool_error == "restore-error\npsql-error"


def test_파일_상태를_읽지_못하면_읽지_못한_백업으로_거절한다(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """이름 길이 한도(`ENAMETOOLONG`)처럼 `is_file`이 예외를 내도 트레이스백이 아니라 읽지 못한
    백업이다."""
    volume, name = _volume_with_dump(tmp_path, "pass")

    def refuse(self: Path) -> bool:
        raise OSError(errno.ENAMETOOLONG, "File name too long")

    monkeypatch.setattr(Path, "is_file", refuse)
    inspection = volume.inspect(name)
    assert inspection is not None
    assert not inspection.readable


async def test_파일_상태를_읽지_못하는_백업은_복원이_거절하고_1로_끝난다(
    folders: Folders,
    database: ScopedDatabase,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    name = _make_backup(database, folders, monkeypatch)
    plain_is_file = Path.is_file

    def refuse(self: Path) -> bool:
        if self.name == f"{name}.tar":
            raise OSError(errno.ENAMETOOLONG, "File name too long")
        return plain_is_file(self)

    monkeypatch.setattr(Path, "is_file", refuse)
    capsys.readouterr()
    assert main(folders.restore_args(name)) == 1
    err = capsys.readouterr().err
    assert "묶음을 끝까지 읽지 못했다." in err
    assert "Traceback" not in err


# --- 인자 -------------------------------------------------------------------------------------


def test_폴더_인자가_하나라도_빠지면_2로_끝난다(
    folders: Folders, capsys: pytest.CaptureFixture[str]
) -> None:
    for drop in ("--plugins-root", "--traces", "--backups"):
        args = folders.restore_args("agent-os-backup-20261201T030000Z")
        index = args.index(drop)
        del args[index : index + 2]
        with pytest.raises(SystemExit) as stopped:
            main(args)
        assert stopped.value.code == 2
        capsys.readouterr()


def test_주소가_비어_있으면_이유를_알리고_1로_끝난다(
    folders: Folders, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.delenv(DATABASE_URL_ENV, raising=False)
    assert main(folders.restore_args("agent-os-backup-20261201T030000Z")) == 1
    assert "AGENT_OS_DATABASE_URL" in capsys.readouterr().err
