"""`widget-admin serve` 가 백업 폴더의 `.server.lock` 을 쥐는 것을 본다(명세 ops-backup-upgrade "한
번에 하나", "만들다 만 것 치우기"). 처음 셋은 uvicorn 을 바꿔 끼우고 `main` 을 부르며, 마지막은 같은
`--backups` 로 실제 서버 프로세스 둘을 띄운다.
"""

from __future__ import annotations

import io
import json
import os
import re
import subprocess
import sys
import tarfile
import time
from collections.abc import Generator
from contextlib import contextmanager
from pathlib import Path

import pytest
from tests.backup_tools import hold_widget_lock, hold_widget_server_lock, server_lock_state
from tests.postgres_support import closed_port
from tests.widget_admin.support import SECRET
from tests.widget_admin.support import main_with_backups as main
from tools.database_for_tests import ScopedDatabase

from widget_admin import main as main_module
from widget_admin.main import DATABASE_URL_ENV

BUSY_LINE = "같은 백업 폴더를 쓰는 서버가 떠 있거나 복원이 도는 중이다.\n"
MODULE = "widget_admin.backups"


@pytest.fixture(autouse=True)
def _database_url(monkeypatch: pytest.MonkeyPatch) -> None:
    """읽히는 주소를 준다. uvicorn 을 바꿔 끼우므로 닿지 않는다."""
    monkeypatch.setenv(DATABASE_URL_ENV, f"postgresql://widget_admin:{SECRET}@127.0.0.1:1/probe")


@pytest.fixture
def uvicorn_calls(monkeypatch: pytest.MonkeyPatch) -> list[dict[str, object]]:
    calls: list[dict[str, object]] = []

    def run(app: object, **kwargs: object) -> None:
        calls.append({"app": app, **kwargs})

    monkeypatch.setattr(main_module.uvicorn, "run", run)
    return calls


def _left_partial(backups: Path, name: str) -> None:
    """머리 정보를 읽을 수 있는 만들다 만 파일(`.tar.partial`)을 둔다."""
    manifest = json.dumps(
        {
            "format": 1,
            "side": "widget",
            "product_version": "0.0.0",
            "schema_revision": "0001",
            "contents": [],
            "started_at": "2026-12-04T10:00:00Z",
            "trigger": {"kind": "command"},
        }
    ).encode("utf-8")
    backups.mkdir(parents=True, exist_ok=True)
    with tarfile.open(backups / f"{name}.tar.partial", mode="w") as archive:
        info = tarfile.TarInfo("manifest.json")
        info.size = len(manifest)
        archive.addfile(info, io.BytesIO(manifest))


def test_serve는_뜨는_동안_서버_잠금을_쥐고_끝나면_푼다(
    monkeypatch: pytest.MonkeyPatch, serve_backups_folder: Path
) -> None:
    """떠 있는 내내 쥐어야 같은 백업 폴더로 둘째 서버나 복원 명령이 시작하지 않는다. 다른
    프로세스에서 걸어 보아 가린다."""
    seen: list[str] = []

    def run(app: object, **kwargs: object) -> None:
        seen.append(server_lock_state(serve_backups_folder, module=MODULE))

    monkeypatch.setattr(main_module.uvicorn, "run", run)

    assert main(["serve"]) == 0

    assert seen == ["busy"]
    assert server_lock_state(serve_backups_folder, module=MODULE) == "free"


def test_서버_잠금을_다른_프로세스가_쥐고_있으면_serve는_한_줄을_찍고_뜨지_않는다(
    capsys: pytest.CaptureFixture[str],
    uvicorn_calls: list[dict[str, object]],
    serve_backups_folder: Path,
) -> None:
    serve_backups_folder.mkdir()
    holder = hold_widget_server_lock(serve_backups_folder)
    try:
        code = main(["serve"])
    finally:
        holder.kill()
        holder.wait()

    captured = capsys.readouterr()
    assert code == 1
    assert (captured.out, captured.err) == ("", BUSY_LINE)
    assert uvicorn_calls == []


def test_서버가_뜰_때_잠금이_풀린_만들다_만_파일은_실패의_기록으로_바뀐다(
    uvicorn_calls: list[dict[str, object]], serve_backups_folder: Path
) -> None:
    left = "widget-backup-20261204T100000Z"
    _left_partial(serve_backups_folder, left)

    assert main(["serve"]) == 0

    names = sorted(entry.name for entry in serve_backups_folder.iterdir())
    assert f"{left}.tar.partial" not in names
    assert f"{left}.failed.json" in names
    record = json.loads((serve_backups_folder / f"{left}.failed.json").read_text(encoding="utf-8"))
    assert record["reason"] == "만드는 중에 서버나 명령이 꺼졌다."
    assert len(uvicorn_calls) == 1


def test_백업을_만드는_중이면_서버는_그_파일을_건드리지_않고_그래도_뜬다(
    uvicorn_calls: list[dict[str, object]], serve_backups_folder: Path
) -> None:
    """`.backup.lock` 을 쥔 쪽이 있으면 그 `.partial` 은 지금 만들어지고 있는 것이다."""
    left = "widget-backup-20261204T100000Z"
    _left_partial(serve_backups_folder, left)
    holder = hold_widget_lock(serve_backups_folder)
    try:
        code = main(["serve"])
    finally:
        holder.kill()
        holder.wait()

    assert code == 0
    assert (serve_backups_folder / f"{left}.tar.partial").exists()
    assert not (serve_backups_folder / f"{left}.failed.json").exists()
    assert len(uvicorn_calls) == 1


# --- 실제 프로세스 둘 -------------------------------------------------------------------------

LISTENING = re.compile(r"Uvicorn running on")


def _environment(database: ScopedDatabase) -> dict[str, str]:
    return {
        **os.environ,
        "PYTHONIOENCODING": "utf-8",
        "PYTHONUTF8": "1",
        DATABASE_URL_ENV: database.text(),
    }


@contextmanager
def _serving(database: ScopedDatabase, backups: Path, log: Path) -> Generator[None]:
    """실제 서버 프로세스 하나를 띄우고 소켓이 열릴 때까지 기다린다. 나갈 때 거둔다."""
    argv = [sys.executable, "-m", "widget_admin.main", "serve", "--port", str(closed_port())]
    argv += ["--backups", str(backups)]
    with log.open("w", encoding="utf-8") as sink:
        process = subprocess.Popen(argv, stdout=sink, stderr=sink, env=_environment(database))
        try:
            deadline = time.monotonic() + 60
            while time.monotonic() < deadline:
                if LISTENING.search(log.read_text(encoding="utf-8", errors="replace")):
                    break
                if process.poll() is not None:
                    break
                time.sleep(0.05)
            else:
                pytest.fail("위젯 관리 서버가 서지 않았다")
            assert process.poll() is None, log.read_text(encoding="utf-8", errors="replace")
            yield
        finally:
            process.terminate()
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()


def test_같은_백업_폴더로_서버를_둘_띄우면_둘째는_한_줄을_찍고_0이_아닌_코드로_끝난다(
    database: ScopedDatabase, tmp_path: Path
) -> None:
    backups = tmp_path / "shared-backups"
    with _serving(database, backups, tmp_path / "first.log"):
        second = subprocess.run(
            [
                sys.executable,
                "-m",
                "widget_admin.main",
                "serve",
                "--port",
                str(closed_port()),
                "--backups",
                str(backups),
            ],
            capture_output=True,
            env=_environment(database),
            timeout=120,
            check=False,
        )

    assert second.returncode == 1
    assert second.stderr.decode("utf-8").replace("\r\n", "\n") == BUSY_LINE
    assert second.stdout == b""
    # 첫째 서버가 끝나면 잠금이 풀려 다음 서버가 같은 폴더로 뜬다
    with _serving(database, backups, tmp_path / "third.log"):
        pass
