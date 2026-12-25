"""백업 시험이 PostgreSQL 도구를 띄우는 이음매(명세 ops-backup-upgrade Testing Decisions "도구를
띄우는 이음매").

윈도 개발 PC에는 `pg_dump`와 `psql`이 없다. 그래서 도구를 테스트 데이터베이스 컨테이너 안에서
`docker exec -i`로 부른다. 도구가 그 컨테이너 안에서 돌므로 접속 정보는 시험이 서버에 넘기는 주소
(호스트의 25432)가 아니라 컨테이너 안의 `localhost:5432`다. 로컬의 컨테이너 이름은
`agent-os-test-postgres`(`compose.test.yaml`)이고, CI의 서비스 컨테이너는 이름이 정해지지 않아
워크플로가 `job.services.postgres.id`를 환경 변수로 넘긴다(`.github/workflows/ci.yml`).

그 컨테이너 안의 접속은 비밀번호를 묻지 않는다(`trust`). 그래서 이 이음매로는 비밀번호를 환경으로
넘기는 길을 보지 못하고, 시험이 비밀번호 자리에 표지 글(`MARKER`)을 넣어 그 글이 출력과 기록에
없는지만 본다. 시험 데이터베이스의 계정과 비밀번호와 이름이 모두 `agent_os`라 그 글로는 샌 것을
가르지 못하기 때문이다. 앞머리의 `-e PGPASSWORD`는 호스트의 환경 변수를 컨테이너 안의 도구로 넘긴다.

위젯 쪽 시험(티켓 02·05)도 이 도우미를 쓴다. 위젯 쪽은 `widget_admin`의 조립 함수와 잠금을 갈아
끼우므로 같은 일을 하는 `widget_*`·`*_widget_*` 짝이 따로 있다(두 패키지는 서로 가져오지 않는다).
"""

from __future__ import annotations

import os
import subprocess
import sys
import time
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from tools.database_for_tests import ScopedDatabase

from agent_os import main as main_module
from agent_os.adapters.backups import ToolConnection
from agent_os.adapters.postgres.database import DatabaseUrl
from agent_os.main import DATABASE_URL_ENV, BackupTooling
from agent_os.sdk import RunId
from widget_admin import main as widget_main_module
from widget_admin.backups import ToolConnection as WidgetToolConnection
from widget_admin.database import DatabaseUrl as WidgetDatabaseUrl
from widget_admin.main import DATABASE_URL_ENV as WIDGET_DATABASE_URL_ENV
from widget_admin.main import BackupTooling as WidgetBackupTooling

CONTAINER_ENV = "AGENT_OS_TEST_POSTGRES_CONTAINER"
LOCAL_CONTAINER = "agent-os-test-postgres"
# 도구에 넘기는 비밀번호 자리의 표지 글. 출력과 기록에 이 글이 있으면 샌 것이다.
MARKER = "leak_probe_pw_7f3a"
T0 = datetime(2026, 12, 5, 3, 0, 0, tzinfo=UTC)


def container_name() -> str:
    return os.environ.get(CONTAINER_ENV) or LOCAL_CONTAINER


def tooling_for(
    database: ScopedDatabase, *, port: int = 5432, password: str = MARKER
) -> BackupTooling:
    """컨테이너 안에서 도구를 부르는 앞머리와 그 안의 접속 정보."""
    return BackupTooling(
        prefix=("docker", "exec", "-i", "-e", "PGPASSWORD", container_name()),
        connection=ToolConnection(
            host="localhost",
            port=port,
            user=database.address.url.username or "agent_os",
            database=database.name,
            password=password,
        ),
    )


def use_tooling(
    monkeypatch: pytest.MonkeyPatch,
    database: ScopedDatabase,
    *,
    port: int = 5432,
    password: str = MARKER,
) -> None:
    """명령이 이 시험 데이터베이스에 이음매로 붙게 한다. 주소 환경 변수도 함께 준다."""
    replace_tooling(monkeypatch, tooling_for(database, port=port, password=password))
    monkeypatch.setenv(DATABASE_URL_ENV, database.text())


def replace_tooling(monkeypatch: pytest.MonkeyPatch, tooling: BackupTooling) -> None:
    """명령이 조립 함수 대신 이 도구 앞머리와 접속 정보를 쓰게 한다."""

    def build(url: DatabaseUrl) -> BackupTooling:
        return tooling

    monkeypatch.setattr(main_module, "_backup_tooling", build)


class TickingClock:
    """부를 때마다 1초씩 가는 시계. 명령마다 이름의 시각이 겹치지 않게 한다."""

    def __init__(self, start: datetime = T0, step: timedelta = timedelta(seconds=1)) -> None:
        self._at = start
        self._step = step

    def now(self) -> datetime:
        value = self._at
        self._at += self._step
        return value

    def new_run_id(self) -> RunId:
        return RunId("run-unused")


class FrozenClock(TickingClock):
    """늘 같은 시각을 돌려주는 시계. 같은 이름이 겹치는 사례에 쓴다."""

    def now(self) -> datetime:
        return T0


def use_clock(monkeypatch: pytest.MonkeyPatch, clock: TickingClock) -> None:
    """명령이 쓰는 시스템 시계를 시험의 시계로 바꾼다."""
    monkeypatch.setattr(main_module, "SystemClock", lambda: clock)


def widget_tooling_for(
    database: ScopedDatabase, *, port: int = 5432, password: str = MARKER
) -> WidgetBackupTooling:
    """위젯 쪽 시험의 도구 앞머리와 접속 정보. 컨테이너 안에서 부르는 것은 Agent OS 쪽과 같다."""
    return WidgetBackupTooling(
        prefix=("docker", "exec", "-i", "-e", "PGPASSWORD", container_name()),
        connection=WidgetToolConnection(
            host="localhost",
            port=port,
            user=database.address.url.username or "widget_admin",
            database=database.name,
            password=password,
        ),
    )


def use_widget_tooling(
    monkeypatch: pytest.MonkeyPatch,
    database: ScopedDatabase,
    *,
    port: int = 5432,
    password: str = MARKER,
) -> None:
    """위젯 쪽 명령이 이 시험 데이터베이스에 이음매로 붙게 한다. 주소 환경 변수도 함께 준다."""
    replace_widget_tooling(monkeypatch, widget_tooling_for(database, port=port, password=password))
    monkeypatch.setenv(WIDGET_DATABASE_URL_ENV, database.text())


def replace_widget_tooling(monkeypatch: pytest.MonkeyPatch, tooling: WidgetBackupTooling) -> None:
    """위젯 쪽 명령이 조립 함수 대신 이 도구 앞머리와 접속 정보를 쓰게 한다."""

    def build(url: WidgetDatabaseUrl) -> WidgetBackupTooling:
        return tooling

    monkeypatch.setattr(widget_main_module, "_backup_tooling", build)


def use_widget_clock(monkeypatch: pytest.MonkeyPatch, clock: TickingClock) -> None:
    """위젯 쪽 명령이 쓰는 시스템 시계를 시험의 시계로 바꾼다."""
    monkeypatch.setattr(widget_main_module, "SystemClock", lambda: clock)


def hold_lock(directory: Path) -> subprocess.Popen[str]:
    """다른 프로세스가 Agent OS 쪽 `.backup.lock`을 쥐게 한다. 쥔 뒤에 돌아온다. 끝내려면
    `kill()`한다."""
    code = (
        "import sys, time\n"
        "from pathlib import Path\n"
        "from agent_os.adapters.backups import LocalBackups, ToolConnection\n"
        "volume = LocalBackups(Path(sys.argv[1]), tool_prefix=(),"
        " connection=ToolConnection('h', 1, 'u', 'd', 'p'))\n"
        "lock = volume.try_lock()\n"
        "print('held' if lock is not None else 'busy', flush=True)\n"
        "time.sleep(120)\n"
    )
    return _hold(code, directory)


def hold_widget_lock(directory: Path) -> subprocess.Popen[str]:
    """다른 프로세스가 위젯 쪽 `.backup.lock`을 쥐게 한다. 쥔 뒤에 돌아온다. 끝내려면
    `kill()`한다."""
    code = (
        "import sys, time\n"
        "from pathlib import Path\n"
        "from widget_admin.backups import LocalBackups, ToolConnection\n"
        "volume = LocalBackups(Path(sys.argv[1]), tool_prefix=(),"
        " connection=ToolConnection('h', 1, 'u', 'd', 'p'))\n"
        "lock = volume.try_lock()\n"
        "print('held' if lock is not None else 'busy', flush=True)\n"
        "time.sleep(120)\n"
    )
    return _hold(code, directory)


def hold_server_lock(directory: Path) -> subprocess.Popen[str]:
    """다른 프로세스가 Agent OS 쪽 `.server.lock`을 쥐게 한다. 쥔 뒤에 돌아온다. 끝내려면
    `kill()`한다."""
    return _hold(_SERVER_LOCK_HOLDER.format(module="agent_os.adapters.backups"), directory)


def hold_worker_lock(directory: Path) -> subprocess.Popen[str]:
    """다른 프로세스가 `.worker.lock`을 쥐게 한다. 쥔 뒤에 돌아온다. 끝내려면 `kill()`한다."""
    code = (
        "import sys, time\n"
        "from pathlib import Path\n"
        "from agent_os.adapters.backups import WorkerLockFile\n"
        "lock = WorkerLockFile(Path(sys.argv[1])).try_hold()\n"
        "print('held' if lock is not None else 'busy', flush=True)\n"
        "time.sleep(120)\n"
    )
    return _hold(code, directory)


def hold_widget_server_lock(directory: Path) -> subprocess.Popen[str]:
    """다른 프로세스가 위젯 쪽 `.server.lock`을 쥐게 한다. 쥔 뒤에 돌아온다. 끝내려면
    `kill()`한다."""
    return _hold(_SERVER_LOCK_HOLDER.format(module="widget_admin.backups"), directory)


def server_lock_state(directory: Path, *, module: str) -> str:
    """다른 프로세스에서 `.server.lock`을 걸어 본 결과. 쥘 수 있으면 `free`, 막히면 `busy`다."""
    code = (
        "import sys\n"
        "from pathlib import Path\n"
        f"from {module} import LocalBackups\n"
        "lock = LocalBackups(Path(sys.argv[1])).try_server_lock()\n"
        "print('free' if lock is not None else 'busy', flush=True)\n"
    )
    done = subprocess.run(
        [sys.executable, "-c", code, str(directory)],
        capture_output=True,
        text=True,
        check=True,
        timeout=60,
    )
    return done.stdout.strip()


_SERVER_LOCK_HOLDER = (
    "import sys, time\n"
    "from pathlib import Path\n"
    "from {module} import LocalBackups\n"
    "lock = LocalBackups(Path(sys.argv[1])).try_server_lock()\n"
    "print('held' if lock is not None else 'busy', flush=True)\n"
    "time.sleep(120)\n"
)


def _hold(code: str, directory: Path) -> subprocess.Popen[str]:
    process = subprocess.Popen(
        [sys.executable, "-c", code, str(directory)],
        stdout=subprocess.PIPE,
        text=True,
    )
    assert process.stdout is not None
    assert process.stdout.readline().strip() == "held"
    return process


def wait_until(condition: Callable[[], bool], seconds: float = 10.0) -> bool:
    """조건이 참이 되기를 기다린다. 참이 되면 `True`, 시간이 지나면 `False`다."""
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        if condition():
            return True
        time.sleep(0.05)
    return condition()


_FAILING_PSQL = (
    "import subprocess, sys\n"
    "text, code, container, tool, *rest = sys.argv[1:]\n"
    "if tool == 'psql':\n"
    "    sys.stderr.write(text)\n"
    "    sys.exit(int(code))\n"
    "sys.exit(subprocess.run(\n"
    "    ['docker', 'exec', '-i', '-e', 'PGPASSWORD', container, tool, *rest]\n"
    ").returncode)\n"
)


def failing_psql_prefix(text: str, code: int = 3) -> tuple[str, ...]:
    """`psql`만 정해진 글을 표준 에러에 찍고 `code`로 끝나게 하는 도구 앞머리. 다른 도구는
    테스트 컨테이너 안에서 그대로 돈다. 명세가 허락한 두 사례(복원의 데이터 줄 거르기와 다시 치기의
    5단계)에만 쓴다. 위젯 쪽 복원 시험(05)도 같은 앞머리를 쓴다."""
    return (sys.executable, "-c", _FAILING_PSQL, text, str(code), container_name())
