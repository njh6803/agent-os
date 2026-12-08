"""같은 `--backups` 로 실제 `serve` 프로세스 둘을 띄우면 둘째가 뜨지 않는다(명세 ops-backup-upgrade
"한 번에 하나", Testing Decisions 1의 "서버 잠금"). 첫째가 끝나면 잠금이 풀려 다음 서버가 뜬다.

잠금을 쥐는 자리와 한 줄의 글은 `tests/test_main.py` 가 uvicorn 을 바꿔 끼워 보고, 여기서는
운영체제의 잠금이 서버 프로세스 사이에서 실제로 서로를 막는 것을 본다.
"""

from __future__ import annotations

import os
import re
import subprocess
import sys
import time
from collections.abc import Generator
from contextlib import contextmanager
from pathlib import Path

from tools.database_for_tests import ScopedDatabase

from agent_os.main import DATABASE_URL_ENV

REPO_ROOT = Path(__file__).resolve().parents[1]
BUSY_LINE = "같은 백업 폴더를 쓰는 서버가 떠 있거나 복원이 도는 중이다.\n"
# uvicorn 이 빈 포트를 고른 뒤 찍는 기동 줄. 앱의 수명이 열리고 소켓이 듣기 시작한 뒤에 나온다.
LISTENING = re.compile(r"Uvicorn running on")
STARTUP_SECONDS = 60
# 저장소의 기본 모델 플러그인. 서버는 기본 모델의 이름이 있어야 뜬다.
MODEL = "claude-opus-5"
# 더 쓰지 않는 공유 토큰 변수가 남아 있으면 서버가 표준 에러에 안내 줄을 더해 글이 한 줄이 아니다.
RETIRED = ("AGENT_OS_ADMIN_TOKEN", "AGENT_OS_CHANNEL_TOKEN")


def _environment(database: ScopedDatabase) -> dict[str, str]:
    env = {key: value for key, value in os.environ.items() if key not in RETIRED}
    return {
        **env,
        "PYTHONIOENCODING": "utf-8",
        "PYTHONUTF8": "1",
        DATABASE_URL_ENV: database.text(),
    }


def _argv(tmp_path: Path, backups: Path) -> list[str]:
    return [
        sys.executable,
        "-m",
        "agent_os.main",
        "serve",
        "--port",
        "0",
        "--model",
        MODEL,
        "--plugins-root",
        str(REPO_ROOT / "plugins"),
        "--traces",
        str(tmp_path / "traces"),
        "--backups",
        str(backups),
    ]


@contextmanager
def _serving(database: ScopedDatabase, tmp_path: Path, backups: Path, log: Path) -> Generator[None]:
    """실제 `serve` 하나를 띄우고 소켓이 열릴 때까지 기다린다. 나갈 때 거둔다."""
    with log.open("w", encoding="utf-8") as sink:
        process = subprocess.Popen(
            _argv(tmp_path, backups),
            cwd=tmp_path,
            stdout=sink,
            stderr=sink,
            env=_environment(database),
        )
        try:
            deadline = time.monotonic() + STARTUP_SECONDS
            while time.monotonic() < deadline:
                text = log.read_text(encoding="utf-8", errors="replace")
                if LISTENING.search(text) or process.poll() is not None:
                    break
                time.sleep(0.05)
            text = log.read_text(encoding="utf-8", errors="replace")
            assert LISTENING.search(text), f"serve 가 서지 않았다:\n{text}"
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
    with _serving(database, tmp_path, backups, tmp_path / "first.log"):
        second = subprocess.run(
            _argv(tmp_path, backups),
            cwd=tmp_path,
            capture_output=True,
            env=_environment(database),
            timeout=120,
            check=False,
        )

    assert second.returncode == 1
    assert second.stderr.decode("utf-8").replace("\r\n", "\n") == BUSY_LINE
    assert second.stdout == b""
    # 첫째 서버가 끝나면 잠금이 풀려 다음 서버가 같은 폴더로 뜬다
    with _serving(database, tmp_path, backups, tmp_path / "third.log"):
        pass
