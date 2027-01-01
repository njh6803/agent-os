"""실제 `agent-os worker` 프로세스의 바깥 행동(answer-eval 명세 Testing Decisions 2).

평가는 첫째 시험 자리의 도우미로 관리 API에서 시작하고, 돌리는 것만 진짜 프로세스다. 모델은 가짜
모델 서버이고 문서 검색은 가짜 문서 검색 서버다. 복원이 끝나지 않은 평가를 중단됨으로 바꾸는 것과
worker 잠금을 쥔 채의 복원 거절은 `tests/test_backup_restore_command.py`가 본다.
"""

from __future__ import annotations

import os
import re
import signal
import socket
import subprocess
import sys
import threading
import time
from collections.abc import Generator
from contextlib import contextmanager, suppress
from datetime import UTC, datetime
from pathlib import Path
from typing import Self

import anyio
import pytest
from httpx import AsyncClient
from tests.adapters.fake_model_server import (
    FakeModelServer,
    Received,
    Reply,
    completion,
    completion_chunks,
)
from tests.backup_tools import wait_until
from tests.evaluation_support import (
    AUTHORIZATION,
    OPERATOR,
    READING,
    Rig,
    item,
    login_cookie,
    rig_and_client,
)
from tests.fake_doc_search import serving
from tools.database_for_tests import ScopedDatabase

from agent_os.adapters.backups import LocalBackups, WorkerLockFile
from agent_os.channel.cli.interrupt import INTERRUPTED
from agent_os.main import DATABASE_URL_ENV

BUSY_LINE = "이미 worker가 떠 있거나 복원이 도는 중이다."
LOCAL_MODEL = "local-model"
QUESTION = "OBU-QUESTION-육아휴직은 얼마나 쓸 수 있나요?"
ANSWER = "OBU-ANSWER-1년입니다."
PARENTAL = ("parental-leave.docx", "자녀 1명당 최대 1년까지")
# 첫 worker가 이 응답을 기다리는 동안 죽는다. 시험이 기다리는 시간이 아니라 끝나지 않게 하는 값이다
NEVER_IN_TEST_SECONDS = 60.0
STARTUP_SECONDS = 60.0
# PostgreSQL 프로토콜에서 클라이언트가 연결을 끝낼 때 보내는 Terminate 메시지
POSTGRES_TERMINATE = b"X\x00\x00\x00\x04"
# 서버의 ReadyForQuery 가운데 트랜잭션 밖(I)이라는 것
POSTGRES_IDLE = b"Z\x00\x00\x00\x05I"
# 중계는 답을 넘기기 전에 적어, 적힌 때에는 worker가 아직 그 답을 처리하지 않았을 수 있다. 처리해
# 연결을 돌려줄 틈이고, worker가 줄을 다시 보는 간격(2초)보다 짧다
SETTLE_SECONDS = 0.5


def _environment(database_url: str | None) -> dict[str, str]:
    env = {key: value for key, value in os.environ.items() if key != DATABASE_URL_ENV}
    env.update(PYTHONIOENCODING="utf-8", PYTHONUTF8="1")
    if database_url is not None:
        env[DATABASE_URL_ENV] = database_url
    return env


def _argv(plugins: Path, traces: Path, backups: Path, *extra: str) -> list[str]:
    return [
        sys.executable,
        "-m",
        "agent_os.main",
        "worker",
        "--plugins-root",
        str(plugins),
        "--traces",
        str(traces),
        "--backups",
        str(backups),
        *extra,
    ]


def _run_to_end(
    folder: Path, database_url: str | None, *extra: str
) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        _argv(folder / "plugins", folder / "traces", folder / "backups", *extra),
        cwd=folder,
        env=_environment(database_url),
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=STARTUP_SECONDS,
    )


@contextmanager
def _working(rig: Rig, database: ScopedDatabase, log: Path) -> Generator[subprocess.Popen[bytes]]:
    """실제 worker 하나를 띄운다. 나갈 때 거둔다."""
    argv = _argv(rig.plugins, rig.traces, rig.backups)
    with _process(argv, rig.plugins.parent, database.text(), log) as process:
        yield process


@contextmanager
def _process(
    argv: list[str], cwd: Path, database_url: str, log: Path
) -> Generator[subprocess.Popen[bytes]]:
    with log.open("wb") as sink:
        process = subprocess.Popen(
            argv,
            cwd=cwd,
            env=_environment(database_url),
            stdout=sink,
            stderr=sink,
        )
        try:
            yield process
        finally:
            process.kill()
            process.wait()


def test_설정이_틀리면_진단을_모아_찍고_1로_끝난다(tmp_path: Path) -> None:
    done = _run_to_end(tmp_path, None, "--run-timeout", "0")

    assert done.returncode == 1, done.stderr
    assert DATABASE_URL_ENV in done.stderr
    assert "--run-timeout" in done.stderr
    assert done.stdout == ""
    assert not (tmp_path / "backups").exists()


def test_데이터베이스에_닿지_못하면_1로_끝난다(tmp_path: Path, database: ScopedDatabase) -> None:
    unreachable, replaced = re.subn(r"@[^/]+/", "@127.0.0.1:1/", database.text())
    assert replaced == 1

    done = _run_to_end(tmp_path, unreachable)

    assert done.returncode == 1, done.stderr
    # `serve`처럼 기다린다는 알림 한 줄과 닿지 못했다는 한 줄이다. 역추적은 없다
    assert len(done.stderr.splitlines()) == 2, done.stderr
    password = re.search(r"://[^:]+:([^@]+)@", unreachable)
    assert password is not None and f":{password[1]}@" not in done.stderr


def _add_local_model(plugins: Path, base_url: str) -> None:
    directory = plugins / "models" / LOCAL_MODEL
    directory.mkdir()
    (directory / "plugin.toml").write_text(
        f'schema_version = "1"\nkind = "model"\nname = "{LOCAL_MODEL}"\nversion = "0.1.0"\n'
        f'provider = "openai-compatible"\nmodel_id = "served"\nbase_url = "{base_url}"\n',
        encoding="utf-8",
    )


async def _start(
    client: AsyncClient,
    names: tuple[str, ...] = ("first", "second"),
    *,
    approved_tools: list[dict[str, str]] | None = None,
) -> str:
    created = await client.post(
        "/evaluation-sets",
        json={
            "name": "휴가 규정",
            "settings": {"reading": READING},
            "items": [item(name, QUESTION, PARENTAL) for name in names],
        },
    )
    assert created.status_code == 201, created.text
    started = await client.post(
        "/evaluations",
        json={
            "set_id": created.json()["id"],
            "version": 1,
            "agent": "assistant",
            "model": LOCAL_MODEL,
            "approved_tools": approved_tools or [],
        },
    )
    assert started.status_code == 202, started.text
    return str(started.json()["id"])


async def _reaching(client: AsyncClient, evaluation_id: str, state: str) -> dict[str, object]:
    with anyio.fail_after(STARTUP_SECONDS):
        while True:
            detail: dict[str, object] = (await client.get(f"/evaluations/{evaluation_id}")).json()
            if detail["state"] == state:
                return detail
            await anyio.sleep(0.2)


def _answer() -> Reply:
    """worker 가 끝까지 받는 답. 에이전트의 모델 호출은 조각으로 받는다."""
    return Reply.sse(*completion_chunks(content=[ANSWER]))


async def test_도는_중에_멈췄다가_다시_띄우면_돌던_자리는_실패로_남고_나머지를_마저_돈다(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> None:
    """첫 worker를 모델의 답을 기다리는 동안 멈춘다. 리눅스의 `terminate`는 컨테이너를 멈추는
    SIGTERM이라 10초 안에 스스로 끝나는 것까지 보고, 윈도에서는 곧바로 죽이는 것이다."""
    monkeypatch.setenv("DOC_SEARCH_AUTHORIZATION", AUTHORIZATION)
    search_folder = tmp_path / "doc-search"
    search_folder.mkdir()
    script = (
        completion(content="늦은 답", delay_seconds=NEVER_IN_TEST_SECONDS),
        _answer(),
    )
    with (
        serving(search_folder, "--expect-authorization", AUTHORIZATION) as search,
        FakeModelServer(*script) as models,
    ):
        async with rig_and_client(tmp_path, database, search.url) as (rig, client):
            _add_local_model(rig.plugins, models.base_url)
            evaluation_id = await _start(client)
            first_log, second_log = tmp_path / "first.log", tmp_path / "second.log"

            with _working(rig, database, first_log) as first:
                asked = wait_until(lambda: len(models.requests) == 1, seconds=STARTUP_SECONDS)
                assert asked, first_log.read_text(encoding="utf-8", errors="replace")
                assert (await client.get("/evaluations")).json()["worker_running"] is True
                assert LocalBackups(rig.backups).try_restore_locks() is None

                second = _run_to_end(tmp_path, database.text())
                assert (second.returncode, second.stderr) == (1, f"{BUSY_LINE}\n")

                first.terminate()
                code = first.wait(timeout=10)
                if sys.platform != "win32":
                    assert code == -signal.SIGINT, first_log.read_text(encoding="utf-8")

            assert wait_until(lambda: not WorkerLockFile(rig.backups).worker_running())
            assert (await client.get("/evaluations")).json()["worker_running"] is False

            with _working(rig, database, second_log):
                detail = await _reaching(client, evaluation_id, "finished")

            assert (detail["finished_count"], detail["failed_count"]) == (2, 1)
            page = (await client.get(f"/evaluations/{evaluation_id}/items")).json()
            cut, answered = [one["attempts"] for one in page["items"]]
            assert [(a["failure_cause"], a["failure_text"]) for a in cut] == [
                ("cut_off", "도중에 끊김")
            ]
            assert [a["failure_cause"] for a in answered] == [None]

    for log in (first_log, second_log):
        written = log.read_text(encoding="utf-8")
        assert "OBU-QUESTION" not in written and "OBU-ANSWER" not in written
    assert "끝남" in second_log.read_text(encoding="utf-8")


async def test_도는_중에_죽인_worker를_다시_띄운_뒤_중지하고_이어_돌린다(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("DOC_SEARCH_AUTHORIZATION", AUTHORIZATION)
    search_folder = tmp_path / "doc-search"
    search_folder.mkdir()
    stop_requested = threading.Event()

    def held_until_stop(_: Received) -> Reply:
        # 둘째 자리의 답은 중지 요청이 들어간 뒤에 보낸다. 상한은 시험이 실패해도 끝나게 하는 값이다
        stop_requested.wait(STARTUP_SECONDS)
        return _answer()

    script = (
        completion(content="늦은 답", delay_seconds=NEVER_IN_TEST_SECONDS),
        held_until_stop,
        _answer(),
    )
    with (
        serving(search_folder, "--expect-authorization", AUTHORIZATION) as search,
        FakeModelServer(*script) as models,
    ):
        async with rig_and_client(tmp_path, database, search.url) as (rig, client):
            _add_local_model(rig.plugins, models.base_url)
            evaluation_id = await _start(client, ("first", "second", "third"))
            first_log, second_log = tmp_path / "first.log", tmp_path / "second.log"

            with _working(rig, database, first_log) as first:
                asked = wait_until(lambda: len(models.requests) == 1, seconds=STARTUP_SECONDS)
                assert asked, first_log.read_text(encoding="utf-8", errors="replace")
                first.kill()
                first.wait()
            assert wait_until(lambda: not WorkerLockFile(rig.backups).worker_running())

            with _working(rig, database, second_log):
                asked = wait_until(lambda: len(models.requests) == 2, seconds=STARTUP_SECONDS)
                assert asked, second_log.read_text(encoding="utf-8", errors="replace")
                stopped = await client.post(f"/evaluations/{evaluation_id}/stop")
                assert (stopped.status_code, stopped.json()["state"]) == (202, "stopping")
                stop_requested.set()
                detail = await _reaching(client, evaluation_id, "interrupted")
                assert (detail["interruption"], detail["finished_count"]) == ("stopped", 2)

                resumed = await client.post(f"/evaluations/{evaluation_id}/resume")
                assert resumed.status_code == 202, resumed.text
                detail = await _reaching(client, evaluation_id, "finished")
                assert (detail["finished_count"], detail["failed_count"]) == (3, 1)


async def test_시작한_계정이_막혔으면_띄운_worker가_평가를_중단됨으로_둔다(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> None:
    """`main`이 계정과 권한을 묶은 함수를 worker에 넘기는 조립을 본다. 자리를 시작할 때 묻고
    막혀 있어 모델도 도구도 부르지 않는다."""
    monkeypatch.setenv("DOC_SEARCH_AUTHORIZATION", AUTHORIZATION)
    search_folder = tmp_path / "doc-search"
    search_folder.mkdir()
    with serving(search_folder, "--expect-authorization", AUTHORIZATION) as doc_search:
        async with rig_and_client(tmp_path, database, doc_search.url) as (rig, client):
            _add_local_model(rig.plugins, "http://127.0.0.1:1/v1")
            approved = [{"server": "doc-search", "tool": "get_document"}]
            evaluation = await _start(client, approved_tools=approved)
            second = await login_cookie(client, rig.accounts, "editor.two")
            async with rig.accounts.transaction() as work:
                await work.set_disabled(OPERATOR, at=datetime.now(UTC))
            client.headers["Cookie"] = second

            with _working(rig, database, tmp_path / "worker.log"):
                detail = await _reaching(client, evaluation, "interrupted")

            assert (detail["interruption"], detail["finished_count"]) == ("account_blocked", 0)
            items = (await client.get(f"/evaluations/{evaluation}/items")).json()["items"]
            assert [one["attempts"] for one in items] == [[], []]
            assert doc_search.tool_calls() == []


class _Relay:
    """worker와 시험 데이터베이스 사이의 TCP 중계. 연결마다 양쪽이 보낸 바이트를 남기고, 얼리면
    더 넘기지 않아 답하지 않는 데이터베이스가 된다. 나갈 때 소켓을 끊고 닫는다."""

    def __init__(self, database: ScopedDatabase) -> None:
        url = database.address.url
        assert url.host is not None
        self._upstream = (url.host, url.port or 5432)
        self._listener = socket.create_server(("127.0.0.1", 0))
        self._frozen = threading.Event()
        self._sockets: list[socket.socket] = []
        # 연결마다 (worker가 보낸 것, 데이터베이스가 보낸 것)
        self.connections: list[tuple[bytearray, bytearray]] = []
        port = self._listener.getsockname()[1]
        self.url, replaced = re.subn(r"@[^/]+/", f"@127.0.0.1:{port}/", database.text())
        assert replaced == 1

    def __enter__(self) -> Self:
        threading.Thread(target=self._accept, daemon=True).start()
        return self

    def __exit__(self, *_: object) -> None:
        for one in (self._listener, *self._sockets):
            # 닫기만 해서는 리눅스에서 `accept`와 `recv`에 든 스레드가 깨지 않는다
            with suppress(OSError):
                one.shutdown(socket.SHUT_RDWR)
            one.close()

    def freeze(self) -> None:
        self._frozen.set()

    def committed(self) -> bool:
        """트랜잭션을 확정하고 그 답까지 받은 연결이 있다. 답의 끝은 트랜잭션 밖이라는 표지다."""
        return any(
            b"COMMIT" in sent and received.endswith(POSTGRES_IDLE)
            for sent, received in self.connections
        )

    def _accept(self) -> None:
        with suppress(OSError):
            while True:
                near, _ = self._listener.accept()
                far = socket.create_connection(self._upstream)
                self._sockets += [near, far]
                sent, received = bytearray(), bytearray()
                self.connections.append((sent, received))
                for source, sink, record in ((near, far, sent), (far, near, received)):
                    threading.Thread(
                        target=self._pump, args=(source, sink, record), daemon=True
                    ).start()

    def _pump(self, source: socket.socket, sink: socket.socket, record: bytearray) -> None:
        with suppress(OSError):
            while chunk := source.recv(65536):
                if not self._frozen.is_set():
                    record += chunk
                    sink.sendall(chunk)
            if not self._frozen.is_set():
                sink.shutdown(socket.SHUT_WR)


@pytest.mark.parametrize("answer", ["answering", "silent"])
def test_노는_중에_SIGTERM으로_끄면_연결을_닫고_데이터베이스가_답하지_않아도_끝난다(
    tmp_path: Path, database: ScopedDatabase, answer: str
) -> None:
    """줄이 빈 worker는 연결을 쥔 채 다음 차례를 기다린다. 그때 끄면 역추적 없이 데이터베이스에
    끝 인사를 보내고 닫는다. 데이터베이스가 답하지 않으면 닫기를 잠시만 기다리고 끝난다. 윈도의
    `terminate`는 신호 없이 곧바로 죽여, 이 시험이 재는 것은 리눅스에서다."""
    log = tmp_path / "worker.log"
    argv = _argv(tmp_path / "plugins", tmp_path / "traces", tmp_path / "backups")
    with _Relay(database) as relay, _process(argv, tmp_path, relay.url, log) as worker:
        # 줄을 본 트랜잭션이 끝났으면 연결이 묶음에 돌아오고 worker는 다음 차례까지 잔다
        looked = wait_until(relay.committed, seconds=STARTUP_SECONDS)
        assert looked, log.read_text(encoding="utf-8", errors="replace")
        time.sleep(SETTLE_SECONDS)
        if answer == "silent":
            relay.freeze()
        worker.terminate()
        worker.wait(timeout=STARTUP_SECONDS)

        if answer == "answering" and sys.platform != "win32":
            written = log.read_text(encoding="utf-8")
            assert written == f"{INTERRUPTED}\n", written
            said_goodbye = wait_until(
                lambda: all(sent.endswith(POSTGRES_TERMINATE) for sent, _ in relay.connections)
            )
            assert said_goodbye, [bytes(sent[-16:]) for sent, _ in relay.connections]
