"""백업 볼륨의 파일 어댑터(ADR 0068, 명세 ops-backup-upgrade "층과 포트"·"한 번에 하나").

파일, 잠금, 도구를 띄우는 것, 묶는 것만 다룬다. 이름의 규칙(짓기, 가려내기), 머리 정보와 실패의
기록의 칸, 실패의 글은 `agent_os.http.backups`가 갖는다. 어댑터는 그 모듈을 가져오지 못하므로 그
모듈이 선언한 포트(`BackupVolume`)를 시그니처로 만족한다. 이름은 부르는 쪽이 지어 넘기고, 목록은
세 끝(`.tar`, `.tar.partial`, `.failed.json`)을 가진 파일을 읽은 그대로 돌려준다.

**잠금.** 백업 폴더의 `.backup.lock`에 배타 잠금을 기다리지 않고 건다. 리눅스는 `fcntl.flock`,
윈도(개발 PC)는 `msvcrt.locking`이다. 운영 체제를 고르는 자리는 이 모듈 위쪽의 `sys.platform`
갈래 하나(`_lock`, `_unlock`, `PASS_FDS`를 함께 정한다)다. pyright는 한 판정에서 지금 플랫폼의
갈래만 보므로 두 갈래는 pre-commit의 러너가 플랫폼을 바꿔 한 번씩 본다. 쥔 프로세스가 끝나면
커널이 잠금을 풀어서 "파일이 있다"는 표지가 아니고 "잠금을 쥘 수 있다"가 표지다.

**도구.** `pg_dump`와 `psql`을 `<앞머리> <도구> <인자>`로 띄운다. 운영에서 앞머리는 비어 이미지 안의
도구를 부르고, 시험에서는 `docker exec -i -e PGPASSWORD <컨테이너>`다(명세 Testing Decisions의
"도구를 띄우는 이음매"). 비밀번호는 환경 변수 `PGPASSWORD`로만 넘기고 접속 정보(호스트, 포트, 계정,
데이터베이스)는 낱 인자로 넘긴다. 비밀번호가 든 연결 문자열을 넘기지 않으므로 도구의 환경에서도
서버의 주소 환경 변수(`AGENT_OS_DATABASE_URL`)를 뺀다(원칙 V). 리눅스에서만 잠금 파일의 열린
핸들을 도구에 넘겨(`pass_fds`), 이 명령이 `kill -9`로 죽어도 도구가 끝날 때까지 잠금이 이어지게
한다. 윈도의 파이썬은 `pass_fds`를 받지 않는다.

**묶음.** 백업 하나는 압축하지 않은 tar 파일 하나다. 만드는 동안은 `<이름>.tar.partial`이고, 마지막
멤버까지 쓰고 디스크에 내린 뒤에 `.tar`로 이름을 바꾼다. 덤프와 폴더 묶음은 백업 폴더 안의 이름
없는 임시 파일에 먼저 만들고(크기를 알아야 tar에 싣는다) 곧바로 멤버로 옮긴다.

임시 파일은 이름 없는 임시 파일(`tempfile.TemporaryFile`)이라 프로세스가 죽어도 남지 않는다.
리눅스는 만들자마자 이름이 지워지고, 윈도는 닫으면 지워지는 표지로 열린다(열어 둔 프로세스를 죽이고
폴더가 비는 것을 윈도에서 봤다).

`Ctrl-C` 같은 중단은 `.partial`을 지우지 않고 올린다. `kill -9`로 죽었을 때와 같게 다음에 잠금을
쥔 쪽이 그 파일을 치우고 실패의 기록으로 바꾼다.
"""

from __future__ import annotations

import errno
import gzip
import io
import os
import posixpath
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
import zlib
from collections.abc import Callable, Generator, Iterable, Sequence
from contextlib import ExitStack, contextmanager
from dataclasses import dataclass, field
from pathlib import Path
from typing import IO, Literal, override

LOCK_NAME = ".backup.lock"
SERVER_LOCK_NAME = ".server.lock"
WORKER_LOCK_NAME = ".worker.lock"
# 서버가 데이터베이스 주소를 받는 환경 변수의 이름(`agent_os.main.DATABASE_URL_ENV`와 같다. 어댑터는
# main을 가져오지 못해 같은 값을 따로 적는다). 도구의 환경에서 뺀다.
_DATABASE_URL_ENV = "AGENT_OS_DATABASE_URL"
# 도구가 접속할 곳을 정하는 libpq 환경 변수. 주소는 낱 인자(`-h` 등)로 주므로 상속하지 않는다.
# 특히 `PGHOSTADDR`는 `-h`보다 앞서 접속 주소를 정해, 복원이 주소 밖의 서버를 비울 수 있다.
_CONNECTION_TARGET_ENV = (
    "PGHOSTADDR",
    "PGHOST",
    "PGPORT",
    "PGUSER",
    "PGDATABASE",
    "PGSERVICE",
    "PGSERVICEFILE",
)
# 도구가 낸 오류 글에서 글로 바꾸는 꼬리의 상한(바이트). 도구의 표준 에러는 끝까지 모은 뒤 이만큼만
# 남기고, 명령은 그 가운데 마지막 20줄까지만 찍는다.
_TOOL_ERROR_TAIL_BYTES = 64 * 1024
# 머리 정보로 읽는 글의 상한. 이보다 크면 머리 정보가 아니라고 본다.
_HEAD_LIMIT_BYTES = 1024 * 1024
_ENDINGS = (".tar", ".tar.partial", ".failed.json")
_NO_SPACE = "No space left on device"

# 만들다 실패한 단계. `agent_os.http.backups.FailedStep`과 같은 닫힌 목록이다(어댑터는 그 모듈을
# 가져오지 못해 같은 값을 따로 적는다. 두 목록이 같은지는 `tests/test_backup_rules.py`가 본다).
type Step = Literal["database", "plugins", "traces", "disk", "exists"]


@dataclass(frozen=True)
class ToolConnection:
    """도구가 붙을 데이터베이스의 접속 정보. 비밀번호는 `repr`에 싣지 않는다."""

    host: str
    port: int
    user: str
    database: str
    password: str = field(repr=False)


@dataclass(frozen=True)
class StoredFile:
    """백업 폴더에서 읽은 파일 하나. `head`는 `.tar`와 `.tar.partial`이면 첫 멤버 `manifest.json`의
    글, `.failed.json`이면 파일 전체의 글이다. 읽지 못하면 `None`이다. `finished`는 `.tar`의 마지막
    멤버가 `finished.json`일 때 그 글이고, 그 밖의 꼴이거나 읽지 못하면 `None`이다."""

    filename: str
    size: int
    head: str | None
    finished: str | None = None


@dataclass(frozen=True)
class CreateOutcome:
    """백업 하나를 만든 결과. `step`이 `None`이면 만들었다."""

    step: Step | None
    exit_code: int | None
    tool_error: str


_DONE = CreateOutcome(None, None, "")


@dataclass(frozen=True)
class Inspection:
    """묶음을 헤더만 훑어 본 결과. `readable`이 아니면 끝까지 훑지 못한 것이다. `manifest`는 첫
    멤버가 머리 정보 파일일 때 그 글이다."""

    readable: bool
    members: tuple[str, ...]
    manifest: str | None


@dataclass(frozen=True)
class StepResult:
    """복원의 한 단계를 한 결과. `tool_error`는 도구나 파일이 낸 오류 글이다."""

    ok: bool
    tool_error: str = ""


# 복원이 데이터베이스를 비우는 문장들. 스키마의 주인과 권한과 설명을 처음 값으로 되돌리는 세 문장이
# 뒤따른다(프로브 `restore_tools`와 `pg_tools_and_major`의 C3).
_RESET_SQL = (
    b"DROP SCHEMA public CASCADE; CREATE SCHEMA public;\n"
    b"ALTER SCHEMA public OWNER TO pg_database_owner;\n"
    b"GRANT USAGE ON SCHEMA public TO PUBLIC;\n"
    b"COMMENT ON SCHEMA public IS 'standard public schema';\n"
)
# `pg_restore`가 0이 아닌 코드로 끝났을 때 흐름 끝에 붙이는 실패하는 문장. 앞의 `\.`은 덤프가 COPY
# 데이터 한가운데에서 끊겨도 그 데이터를 끝내 이 문장이 SQL로 읽히게 한다.
_GUARD_SQL = b"\n\\.\nDO $$ BEGIN RAISE EXCEPTION 'agent-os: pg_restore failed'; END $$;\n"
# 복원 입력 전체를 `\if true` ... `\endif`로 감싼다. `psql --single-transaction`은 입력의 끝(EOF)을
# 정상 끝으로 받아 커밋하므로, 복원 명령이 `kill -9`로 죽어 커널이 파이프를 닫아도 `\endif`가 오지
# 않으면 `psql`은 "reached EOF without finding closing \endif(s)"로 비정상 종료하고 되돌린다.
# `\endif`는 `pg_restore`가 0으로 끝난 뒤에만 보낸다(실제 `psql`로 손으로 봤다, 일지
# 2026-12-08-2102).
_OPEN_SQL = b"\\if true\n"
_COMPLETE_SQL = b"\n\\endif\n"
# 복원한 데이터베이스에서 돌던 것과 줄에 있던 것을 사람이 누르기 전에는 돌지 않게 중단됨으로
# 바꾼다(ADR 0069). 그 백업에 평가 표가 없으면 아무것도 하지 않는다. `pg_restore`의 출력이 검색
# 경로를 비우므로 이름에 `public.`을 붙인다
_HOLD_EVALUATIONS_SQL = (
    b"\nDO $evaluations$ BEGIN\n"
    b"  IF to_regclass('public.evaluations') IS NOT NULL THEN\n"
    b"    UPDATE public.evaluations SET state = 'interrupted', interruption = 'restored'\n"
    b"    WHERE state IN ('running', 'queued', 'stopping');\n"
    b"  END IF;\n"
    b"END $evaluations$;\n"
)
_PIPE_CHUNK = 64 * 1024
_DUMP_MEMBER = "database.pgdump"
_NO_DUMP = f"{_DUMP_MEMBER}를 찾지 못했다."


class _StepFailed(Exception):
    """만들다 한 단계에서 실패했다. 어댑터 안에서만 오가고 `create`가 결과로 바꾼다."""

    def __init__(self, step: Step, exit_code: int | None = None, tool_error: str = "") -> None:
        super().__init__(step)
        self.step: Step = step
        self.exit_code = exit_code
        self.tool_error = tool_error


class HeldLock:
    """`.backup.lock`을 쥔 것. 놓으면 다른 쪽이 쥘 수 있다."""

    def __init__(self, handle: IO[bytes]) -> None:
        self._handle = handle

    @property
    def fileno(self) -> int:
        return self._handle.fileno()

    @property
    def held(self) -> bool:
        return not self._handle.closed

    def release(self) -> None:
        if self._handle.closed:
            return
        try:
            _unlock(self._handle)
        finally:
            self._handle.close()


class HeldLocks:
    """복원 명령이 쥔 잠금 셋(서버, worker, 백업의 잠금 파일). 놓으면 모두 풀린다."""

    def __init__(self, locks: Sequence[HeldLock]) -> None:
        self._locks = tuple(locks)

    def release(self) -> None:
        # 뒤에 쥔 것부터 놓고, 하나를 놓다 실패해도 나머지는 놓는다
        with ExitStack() as stack:
            for lock in self._locks:
                stack.callback(lock.release)


# 운영 체제를 고르는 유일한 자리. 도구에 잠금 핸들을 물려주는지(`PASS_FDS`)도 여기서 정한다.
# 윈도의 파이썬은 `subprocess.run`의 `pass_fds`를 받지 않는다.
if sys.platform == "win32":
    import msvcrt

    PASS_FDS = False

    def _lock(handle: IO[bytes]) -> None:
        """기다리지 않고 잠근다. 다른 쪽이 쥐었으면 `PermissionError`다."""
        handle.seek(0)
        msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)

    def _unlock(handle: IO[bytes]) -> None:
        handle.seek(0)
        msvcrt.locking(handle.fileno(), msvcrt.LK_UNLCK, 1)

else:
    import fcntl

    PASS_FDS = True

    def _lock(handle: IO[bytes]) -> None:
        """기다리지 않고 잠근다. 다른 쪽이 쥐었으면 `BlockingIOError`다."""
        fcntl.flock(handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)

    def _unlock(handle: IO[bytes]) -> None:
        fcntl.flock(handle.fileno(), fcntl.LOCK_UN)


def _acquire(path: Path) -> HeldLock | None:
    """잠금을 기다리지 않고 걸어 본다. 쥐었으면 그것을, 다른 쪽이 쥐었으면 `None`을 돌려준다."""
    handle = open(path, "a+b")  # noqa: SIM115 - 놓을 때까지 열어 둔다
    try:
        _lock(handle)
    except OSError as error:
        handle.close()
        if isinstance(error, BlockingIOError | PermissionError):
            return None
        raise  # 잠금이 되지 않는 파일시스템 같은 것은 "도는 중"이 아니라 폴더를 쓰지 못한 것이다
    return HeldLock(handle)


class WorkerLockFile:
    """백업 폴더의 `.worker.lock`. worker가 떠 있는 내내 쥐고, 서버는 잠깐 걸어 보아 worker가 떠
    있는지 안다. `agent_os.evaluation.ports`의 `WorkerLock` 포트를 시그니처로 만족한다."""

    def __init__(self, directory: Path) -> None:
        self._directory = directory

    def try_hold(self) -> HeldLock | None:
        """기다리지 않고 걸어 본다. 폴더가 없으면 `FileNotFoundError`다."""
        return _acquire(self._directory / WORKER_LOCK_NAME)

    def worker_running(self) -> bool:
        # 걸기와 놓기 사이에 기다림이 없어 한 프로세스의 요청끼리는 겹치지 않는다
        try:
            lock = self.try_hold()
        except FileNotFoundError:
            return False
        if lock is None:
            return True
        lock.release()
        return False


class LocalBackups:
    """백업 폴더 하나와 그 안의 잠금, 도구 앞머리, 접속 정보를 묶은 어댑터.

    접속 정보는 도구를 부르는 쪽(만들기)만 필요하다. 목록은 도구를 부르지 않으므로 `None`으로 둔다.
    """

    def __init__(
        self,
        directory: Path,
        *,
        tool_prefix: Sequence[str] = (),
        connection: ToolConnection | None = None,
        tool_error_lines: Callable[[str], Sequence[str]] | None = None,
    ) -> None:
        self._directory = directory
        self._prefix = list(tool_prefix)
        self._connection: ToolConnection | None = connection
        # 도구가 낸 오류 글에서 값이 들 수 있는 줄을 빼고 남은 줄을 돌려주는 규칙. 규칙은 `http`가
        # 갖고(`without_data_lines`) 어댑터는 `http`를 가져오지 못해 조립이 넘긴다. 자르기 전에
        # 걸러야 하므로 어댑터가 부른다. 없으면 도구의 글을 싣지 않는다(거르지 않은 글이 나가는
        # 것보다 낫다). 그 글로 가르는 디스크 가득 참 판별(`_NO_SPACE`)도 함께 꺼진다. 운영 조립은
        # 항상 넘긴다.
        self._tool_error_lines = tool_error_lines
        # 도구에 물려주는 잠금. 만들기는 `.backup.lock` 하나, 복원은 세 잠금이다.
        self._held: list[HeldLock] = []

    def prepare(self) -> None:
        """백업 폴더를 만든다. 만들기가 부른다. 목록은 없는 폴더를 만들지 않는다."""
        self._directory.mkdir(parents=True, exist_ok=True)

    @property
    def held(self) -> HeldLock | None:
        """도구에 물려줄 잠금. 마지막으로 쥔 것이다. 복원이 쥔 잠금이면 `.backup.lock`이다."""
        return self._held[-1] if self._held else None

    def try_lock(self) -> HeldLock | None:
        """`.backup.lock`을 기다리지 않고 걸어 본다. 폴더가 없으면 `FileNotFoundError`다.

        서버에서는 한 어댑터를 여러 요청이 함께 쓴다. 백업이 도는 동안 목록이 거는 시도는
        실패하는데, 그 실패가 도는 백업이 도구에 넘길 잠금을 지우지 않도록 쥐는 데 성공했을 때만
        기억한다.
        """
        lock = _acquire(self._directory / LOCK_NAME)
        if lock is not None:
            self._held = [lock]
        return lock

    def try_restore_locks(self) -> HeldLocks | None:
        """`.server.lock`, `.worker.lock`, `.backup.lock`을 모두 기다리지 않고 걸어 본다. 하나라도
        쥐지 못하면 쥔 것을 놓고 `None`이다. 쥐면 복원이 띄우는 도구가 세 잠금의 핸들을
        물려받는다(리눅스). 폴더가 없으면 `FileNotFoundError`다."""
        held: list[HeldLock] = []
        try:
            for name in (SERVER_LOCK_NAME, WORKER_LOCK_NAME, LOCK_NAME):
                lock = _acquire(self._directory / name)
                if lock is None:
                    HeldLocks(held).release()
                    return None
                held.append(lock)
        except BaseException:
            HeldLocks(held).release()
            raise
        self._held = held
        return HeldLocks(held)

    def try_server_lock(self) -> HeldLock | None:
        """`.server.lock`을 기다리지 않고 걸어 본다. 서버가 뜰 때 쥐고 떠 있는 내내 쥔다. 도구에
        넘기는 잠금(`_held`)이 아니다. 폴더가 없으면 `FileNotFoundError`다."""
        return _acquire(self._directory / SERVER_LOCK_NAME)

    def files(self) -> list[StoredFile]:
        """세 끝 가운데 하나로 끝나는 파일을 읽은 그대로 돌려준다. 폴더가 없으면 빈 목록이다."""
        try:
            entries = list(os.scandir(self._directory))
        except FileNotFoundError:
            return []
        found: list[StoredFile] = []
        for entry in entries:
            if not entry.name.endswith(_ENDINGS):
                continue
            try:
                if not entry.is_file():
                    continue
                size = entry.stat().st_size
            except OSError:
                continue
            path = Path(entry.path)
            found.append(StoredFile(entry.name, size, _head_of(path), _finished_of(path)))
        return found

    def remove_partial(self, name: str) -> None:
        (self._directory / f"{name}.tar.partial").unlink(missing_ok=True)

    def remove(self, filename: str) -> None:
        """부르는 쪽이 고른 파일 이름 하나를 지운다. 이미 없어도 오류가 아니다.

        폴더 밖을 가리키는 이름(경로 구분자, `..`, 드라이브 문자나 스트림 이름을 가르는 `:`이 든
        것)과 세 끝이 아닌 이름은 `ValueError`다. 부르는 쪽은 `choose_to_delete`가 고른 이름만
        넘기지만, 어댑터가 파일 이름 하나가 아닌 것을 지우지 못하게 마지막으로 닫는다.
        """
        if (
            filename in ("", ".", "..")
            or "/" in filename
            or "\\" in filename
            or ":" in filename
            or not filename.endswith(_ENDINGS)
        ):
            raise ValueError("백업 폴더 안의 파일 이름 하나가 아니다")
        (self._directory / filename).unlink(missing_ok=True)

    def free_bytes(self) -> int:
        """백업 폴더가 든 디스크의 남은 자리(바이트). 폴더가 아직 없으면 있는 가장 가까운 위쪽
        폴더에 묻고, 폴더를 만들지 않는다."""
        probe = self._directory
        while not probe.exists() and probe != probe.parent:
            probe = probe.parent
        return shutil.disk_usage(probe).free

    def write_failure(self, stems: Iterable[str], content: bytes) -> str:
        """실패의 기록을 새 파일로 쓴다. 이름은 후보를 차례로 보며 어느 꼴로든 쓰이지 않은 것이다.

        `.tar`나 `.tar.partial`이 이미 있는 이름은 건너뛴다. `.failed.json`은 이미 있으면 만들기가
        실패하는 방식(`O_EXCL`)으로 잡아, 같은 이름을 두 기록이 함께 잡지 못하게 한다. 쓴 이름을
        돌려준다.
        """
        for stem in stems:
            if (self._directory / f"{stem}.tar").exists():
                continue
            if (self._directory / f"{stem}.tar.partial").exists():
                continue
            path = self._directory / f"{stem}.failed.json"
            try:
                descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o644)
            except FileExistsError:
                continue
            with os.fdopen(descriptor, "wb") as record:
                record.write(content)
                record.flush()
                os.fsync(record.fileno())
            return stem
        raise ValueError("실패의 기록을 쓸 이름 후보가 없다")

    def inspect(self, name: str) -> Inspection | None:
        """`<이름>.tar`의 멤버 이름과 머리 정보를 헤더만 훑어 읽는다. 파일이 없으면 `None`이고,
        끝까지 훑지 못하면 읽지 못한 것(`readable`이 아님)이다."""
        path = self._backup_path(name)
        if path is None:
            return None
        try:
            if not path.is_file():
                return None
        except OSError:
            # 이름 길이 한도(`ENAMETOOLONG`) 등으로 상태를 읽지 못했다. 읽지 못한 백업으로 거절한다.
            return Inspection(readable=False, members=(), manifest=None)
        members: list[str] = []
        try:
            manifest = _skim(path, members)
        except (OSError, tarfile.TarError, UnicodeDecodeError, EOFError):
            return Inspection(readable=False, members=tuple(members), manifest=None)
        return Inspection(readable=True, members=tuple(members), manifest=manifest)

    def verify_dump(self, name: str) -> StepResult:
        """덤프를 `pg_restore -f /dev/null`로 끝까지 풀어 본다. 아무것도 바꾸지 않는다."""
        try:
            with self._dump(name) as dump:
                done = self._run(
                    ["pg_restore", "-f", "/dev/null"], stdout=subprocess.DEVNULL, stdin=dump
                )
        except _StepFailed as failed:
            return _failed(failed.tool_error)
        except _MissingMember:
            return _failed(_NO_DUMP)
        except (OSError, tarfile.TarError, KeyError) as error:
            return _failed(f"백업에서 덤프를 읽지 못했다({type(error).__name__}).")
        if done.returncode != 0:
            return _failed(self._tail(done.stderr))
        return StepResult(ok=True)

    def verify_bundle(self, name: str, member: str, folder: Path) -> StepResult:
        """폴더 묶음 멤버를 끝까지 풀어 읽는다. 디스크에 풀지 않고, 폴더 밖을 가리키는 경로나 링크와
        특수 파일이 있으면 실패다(풀 때와 같은 거름 `data`로 본다)."""
        path = self._backup_path(name)
        if path is None:
            return _failed(_BAD_NAME)
        try:
            _check_bundle(path, member, folder)
        except _MissingMember:
            return _failed(f"{member}를 찾지 못했다.")
        except _BUNDLE_ERRORS as error:
            return _failed(f"{type(error).__name__}: {error}")
        return StepResult(ok=True)

    def usable_folder(self, folder: Path) -> bool:
        """폴더가 있고 이 명령이 쓸 수 있는지. 폴더를 비우는 단계가 하는 열거까지 해 본다.

        쓰기와 실행 권한만 있고 읽기 권한이 없는 폴더는 `os.access`를 지나지만, 데이터베이스를
        커밋한 뒤 비우는 단계에서 열거에 실패해 일부만 복원된 채 멈춘다.
        """
        if not folder.is_dir() or not os.access(folder, os.W_OK | os.X_OK):
            return False
        try:
            with os.scandir(folder):
                pass
        except OSError:
            return False
        return True

    def folders_overlap(self, plugins_root: Path, traces: Path) -> bool:
        """백업 폴더와 두 복원 폴더 가운데 어느 둘이 같거나 하나가 다른 하나 안에 있는지.

        경로는 링크를 따라 풀어 견준다. 이름의 앞부분만 같은 폴더(`plugins`와 `plugins-extra`)는
        겹침이 아니다.
        """
        resolved = [folder.resolve() for folder in (self._directory, plugins_root, traces)]
        return any(
            first == second or first.is_relative_to(second) or second.is_relative_to(first)
            for index, first in enumerate(resolved)
            for second in resolved[index + 1 :]
        )

    def restore_database(self, name: str) -> StepResult:
        """데이터베이스를 한 트랜잭션으로 비우고 덤프로 채운다.

        `pg_restore -f -`가 낸 SQL 앞에 비우는 문장을 붙여 `psql --single-transaction`에 넣는다.
        `pg_restore`가 0이 아닌 코드로 끝나면 흐름 끝에 실패하는 문장(가드)을 붙여, 잘린 SQL이
        정상 끝으로 커밋되지 않게 한다. 어느 쪽이든 실패하면 한 트랜잭션이 되돌려 데이터베이스는
        복원 전 그대로다.
        """
        try:
            with self._dump(name) as dump:
                return self._pipe_restore(dump)
        except _StepFailed as failed:
            return _failed(failed.tool_error)
        except _MissingMember:
            return _failed(_NO_DUMP)
        except (OSError, tarfile.TarError, KeyError) as error:
            return _failed(f"백업에서 덤프를 읽지 못했다({type(error).__name__}).")

    def restore_folder(self, name: str, member: str, folder: Path) -> StepResult:
        """폴더의 내용을 모두 지운 뒤 백업의 멤버를 푼다. 폴더 자체는 지우지 않는다(볼륨의 뿌리다).

        푸는 것은 `filter="data"`라 폴더 밖을 가리키는 경로와 링크를 받지 않는다. 푼 파일은 이
        명령을 돌린 사용자의 소유가 된다.
        """
        path = self._backup_path(name)
        if path is None:
            return _failed(_BAD_NAME)
        try:
            _clear(folder)
            _extract_bundle(path, member, folder)
        except _MissingMember:
            return _failed(f"{member}를 찾지 못했다.")
        except _BUNDLE_ERRORS as error:
            return _failed(f"{type(error).__name__}: {error}")
        return StepResult(ok=True)

    def _backup_path(self, name: str) -> Path | None:
        """백업 이름의 파일 경로. 폴더 밖을 가리킬 수 있는 이름이면 `None`이다."""
        if not name or Path(name).name != name or "\\" in name:
            return None
        return self._directory / f"{name}.tar"

    @contextmanager
    def _dump(self, name: str) -> Generator[IO[bytes]]:
        """백업의 덤프 멤버를 이름 없는 임시 파일에 옮겨 처음 위치로 돌려 둔다."""
        path = self._backup_path(name)
        if path is None:
            raise _StepFailed("database", None, _BAD_NAME)
        with tempfile.TemporaryFile(dir=self._directory) as dump:
            _copy_member(path, _DUMP_MEMBER, dump)
            yield dump

    def _pipe_restore(self, dump: IO[bytes]) -> StepResult:
        """`pg_restore -f -`의 출력을 앞머리 문장과 함께 `psql`의 한 트랜잭션에 흘려 넣는다."""
        # 도구의 오류 글을 받는 임시 파일도 덤프처럼 백업 폴더에 둔다. 단독 배포의 compose는 serve의
        # 루트를 읽기 전용으로 두고 tmpfs를 `/home/agentos`에만 달아 기본 임시 폴더에 쓸 수 없는
        # 반면, 백업 폴더는 이 명령이 쓸 수 있어야 하는 볼륨이다.
        with (
            tempfile.TemporaryFile(dir=self._directory) as restore_errors,
            tempfile.TemporaryFile(dir=self._directory) as psql_errors,
        ):
            started: list[subprocess.Popen[bytes]] = []
            try:
                try:
                    restore = self._spawn(
                        ["pg_restore", "-f", "-"], stdin=dump, stderr=restore_errors
                    )
                    started.append(restore)
                    psql = self._spawn(
                        self._psql_arguments(), stdin=subprocess.PIPE, stderr=psql_errors
                    )
                    started.append(psql)
                except OSError as error:
                    return _failed(f"도구를 띄우지 못했다({type(error).__name__})")
                completed = _feed(restore, psql)
                psql_code = psql.wait()
            finally:
                _stop(*started)
            # 두 도구의 마지막 줄과 첫 줄이 한 줄로 붙지 않게, 비지 않은 글만 줄바꿈으로 잇는다.
            text = "\n".join(
                part for part in (self._tail_of(restore_errors), self._tail_of(psql_errors)) if part
            )
        return StepResult(ok=completed and psql_code == 0, tool_error=text)

    def _psql_arguments(self) -> list[str]:
        flags = ["-X", "-q", "-w", "-v", "ON_ERROR_STOP=1", "--single-transaction"]
        return ["psql", *flags, *self._target(), "-f", "-"]

    def _spawn(
        self, arguments: list[str], *, stdin: int | IO[bytes], stderr: IO[bytes]
    ) -> subprocess.Popen[bytes]:
        """도구 하나를 띄운다. 출력은 `pg_restore`만 파이프로 받고 `psql`은 버린다. 뜨지 못하면 이미
        띄운 것을 거두도록 `OSError`가 올라간다."""
        is_restore = arguments[0] == "pg_restore"
        return subprocess.Popen(
            [*self._prefix, *arguments],
            env=self._tool_environment(),
            stdin=stdin,
            stdout=subprocess.PIPE if is_restore else subprocess.DEVNULL,
            stderr=stderr,
            pass_fds=self._inherited(),
        )

    def create(
        self,
        name: str,
        *,
        make_manifest: Callable[[str], bytes],
        make_finished: Callable[[], bytes],
        plugins_root: Path,
        traces: Path,
    ) -> CreateOutcome:
        """백업 하나를 만든다. 부르는 쪽이 `.backup.lock`을 쥔 채여야 한다.

        같은 이름이 어느 꼴로든 이미 있으면 만들지 않고 `exists`다. 실패하면 `.partial`을 지우고
        실패한 단계를 돌려준다. 실패의 기록은 부르는 쪽이 남긴다.
        """
        if any((self._directory / f"{name}{ending}").exists() for ending in _ENDINGS):
            return CreateOutcome("exists", None, "")
        partial = self._directory / f"{name}.tar.partial"
        try:
            raw = open(partial, "xb")  # noqa: SIM115 - 아래 try 안에서 닫는다
        except FileExistsError:
            return CreateOutcome("exists", None, "")
        except OSError as error:
            return CreateOutcome(_step_of(error, "disk"), None, "")
        # 단계의 실패가 아닌 예외(`Ctrl-C` 등)는 `.partial`을 남긴 채 올린다. 다음에 잠금을 쥔 쪽이
        # 그 파일을 실패의 기록으로 바꾼다(`kill -9`로 죽었을 때와 같다).
        return self._write(raw, partial, make_manifest, make_finished, plugins_root, traces)

    def _write(
        self,
        raw: IO[bytes],
        partial: Path,
        make_manifest: Callable[[str], bytes],
        make_finished: Callable[[], bytes],
        plugins_root: Path,
        traces: Path,
    ) -> CreateOutcome:
        """열어 둔 `.partial`을 채우고 `.tar`로 바꾼다. 단계의 실패는 `.partial`을 지우고
        돌려준다."""
        try:
            with raw:
                self._fill(raw, make_manifest, make_finished, plugins_root, traces)
        except _StepFailed as failed:
            partial.unlink(missing_ok=True)
            return CreateOutcome(failed.step, failed.exit_code, failed.tool_error)
        except OSError as error:
            partial.unlink(missing_ok=True)
            return CreateOutcome(_step_of(error, "disk"), None, "")
        os.replace(partial, partial.with_name(partial.name.removesuffix(".partial")))
        return _DONE

    def _fill(
        self,
        raw: IO[bytes],
        make_manifest: Callable[[str], bytes],
        make_finished: Callable[[], bytes],
        plugins_root: Path,
        traces: Path,
    ) -> None:
        revision = self._schema_revision()
        with tarfile.open(fileobj=raw, mode="w") as archive:
            _add_bytes(archive, "manifest.json", make_manifest(revision))
            with tempfile.TemporaryFile(dir=self._directory) as dump:
                self._export_database(dump)
                _add_file(archive, "database.pgdump", dump)
            with tempfile.TemporaryFile(dir=self._directory) as plugins:
                _pack(plugins_root, plugins, "plugins")
                _add_file(archive, "plugins.tar.gz", plugins)
            with tempfile.TemporaryFile(dir=self._directory) as packed:
                # 평가를 지우면 서버가 묶는 도중에도 트레이스 폴더를 지운다
                _pack(traces, packed, "traces", _SkipsVanished)
                _add_file(archive, "traces.tar.gz", packed)
            _add_bytes(archive, "finished.json", make_finished())
        raw.flush()
        os.fsync(raw.fileno())

    def _schema_revision(self) -> str:
        """내보내기 직전의 표의 판(`alembic_version`)을 도구로 읽는다."""
        completed = self._run(
            ["psql", "-X", "-A", "-t", "-w", *self._target(), "-c", _REVISION_QUERY],
            stdout=subprocess.PIPE,
        )
        revision = completed.stdout.decode("utf-8", errors="replace").strip()
        if completed.returncode != 0 or not revision:
            raise _StepFailed("database", completed.returncode, self._tail(completed.stderr))
        return revision

    def _export_database(self, target: IO[bytes]) -> None:
        completed = self._run(["pg_dump", "-Fc", "-w", *self._target()], stdout=target)
        if completed.returncode != 0:
            text = self._tail(completed.stderr)
            step: Step = "disk" if _NO_SPACE in text else "database"
            raise _StepFailed(step, completed.returncode, text)

    def _connection_of(self) -> ToolConnection:
        if self._connection is None:
            raise ValueError("도구를 부르려면 접속 정보가 있어야 한다")
        return self._connection

    def _target(self) -> list[str]:
        c = self._connection_of()
        return ["-h", c.host, "-p", str(c.port), "-U", c.user, "-d", c.database]

    def _tool_environment(self) -> dict[str, str]:
        # 서버의 주소 환경 변수에는 비밀번호가 든 연결 문자열이 있어 도구의 환경에 싣지 않는다. 접속
        # 대상을 바꾸는 `PG*` 변수도 싣지 않는다. 대상은 낱 인자로만 정한다.
        dropped = {_DATABASE_URL_ENV, *_CONNECTION_TARGET_ENV}
        environment = {k: v for k, v in os.environ.items() if k not in dropped}
        environment["PGPASSWORD"] = self._connection_of().password
        return environment

    def _tail(self, stderr: bytes) -> str:
        """도구의 오류 글. 값이 들 수 있는 줄을 먼저 거른 뒤 꼬리 일부만 글로 바꾼다.

        자르고 나서 거르면 64KiB를 넘는 `CONTEXT:` 줄은 앞이 잘려 라벨 없이 값이 남는다.
        """
        if self._tool_error_lines is None:
            return ""
        kept = "\n".join(self._tool_error_lines(stderr.decode("utf-8", errors="replace")))
        return kept.encode("utf-8")[-_TOOL_ERROR_TAIL_BYTES:].decode("utf-8", errors="replace")

    def _tail_of(self, stream: IO[bytes]) -> str:
        """임시 파일에 받은 표준 에러의 꼬리."""
        stream.flush()
        stream.seek(0)
        return self._tail(stream.read())

    def _inherited(self) -> tuple[int, ...]:
        # 리눅스에서만 잠금 핸들을 도구에 넘긴다(위 `PASS_FDS`).
        if not PASS_FDS:
            return ()
        return tuple(lock.fileno for lock in self._held if lock.held)

    def _run(
        self,
        arguments: list[str],
        *,
        stdout: int | IO[bytes],
        stdin: int | IO[bytes] | None = None,
    ) -> subprocess.CompletedProcess[bytes]:
        try:
            return subprocess.run(
                [*self._prefix, *arguments],
                env=self._tool_environment(),
                stdin=stdin,
                stdout=stdout,
                stderr=subprocess.PIPE,
                pass_fds=self._inherited(),
                check=False,
            )
        except OSError as error:
            # 도구를 띄우지 못했다(앞머리나 도구가 없다). 글은 값을 되울리지 않게 종류만 싣는다.
            raise _StepFailed(
                "database", None, f"도구를 띄우지 못했다({type(error).__name__})"
            ) from None


_REVISION_QUERY = "SELECT version_num FROM alembic_version"
# 폴더 묶음에서 묶는 폴더 자체의 이름. 그 안의 것은 이 이름 아래에 담긴다
_ROOT_MEMBER = "."


def _step_of(error: OSError, fallback: Step) -> Step:
    """파일을 쓰다 난 오류의 단계. 자리가 없으면 `disk`, 그 밖은 부른 자리의 단계다."""
    return "disk" if error.errno == errno.ENOSPC else fallback


class _SkipsVanished(tarfile.TarFile):
    """묶는 도중 사라진 파일과 폴더를 건너뛰는 tar.

    폴더는 자식마다 `add`를 다시 부르므로 사라진 그 자리만 빠지고 이미 담은 것은 남는다. 폴더를
    적은 뒤 안의 목록을 읽기 전에 사라지면 빈 폴더로 남는다. 묶는 폴더 자체를 적거나 그 목록을 읽을
    때 없는 것과 사라진 것이 아닌 오류(권한 없음 따위)는 그대로 올린다.
    """

    # 표준 라이브러리가 하드링크를 알아보려고 담은 파일의 (inode, 장치)와 이름을 적는 곳이다.
    # typeshed가 선언하지 않아 여기서 타입만 적는다
    inodes: dict[tuple[int, int], str]

    @override
    def add(
        self,
        name: str | os.PathLike[str],
        arcname: str | os.PathLike[str] | None = None,
        recursive: bool = True,
        *,
        filter: Callable[[tarfile.TarInfo], tarfile.TarInfo | None] | None = None,
    ) -> None:
        try:
            super().add(name, arcname, recursive, filter=filter)
        except FileNotFoundError:
            if arcname == _ROOT_MEMBER:
                raise
            # tar는 파일을 열기 전에 inode를 적는다. 남겨 두면 같은 파일의 다른 이름이 묶음에 없는
            # 멤버를 가리키는 하드링크가 되어 복원이 거절한다. 어느 것인지는 알 수 없어 모두 잊는다.
            # 뒤의 하드링크가 내용을 한 번 더 담을 뿐이다
            self.inodes.clear()


def _pack(
    directory: Path, target: IO[bytes], step: Step, kind: type[tarfile.TarFile] = tarfile.TarFile
) -> None:
    """폴더의 내용을 gzip tar로 임시 파일에 묶는다. 실패는 그 단계의 실패다."""
    try:
        with kind.open(fileobj=target, mode="w:gz") as archive:
            archive.add(directory, arcname=_ROOT_MEMBER)
    except OSError as error:
        raise _StepFailed(_step_of(error, step)) from None
    except tarfile.TarError:
        raise _StepFailed(step) from None


def _add_bytes(archive: tarfile.TarFile, member: str, content: bytes) -> None:
    info = tarfile.TarInfo(member)
    info.size = len(content)
    info.mtime = int(time.time())
    archive.addfile(info, io.BytesIO(content))


def _add_file(archive: tarfile.TarFile, member: str, source: IO[bytes]) -> None:
    # 버퍼에 남은 것을 먼저 내보내야 운영체제가 보는 크기가 쓴 만큼이 된다.
    source.flush()
    info = tarfile.TarInfo(member)
    info.size = os.fstat(source.fileno()).st_size
    info.mtime = int(time.time())
    source.seek(0)
    archive.addfile(info, source)


def _head_of(path: Path) -> str | None:
    """목록이 읽는 머리 글. 읽지 못하거나 UTF-8이 아니거나 크면 `None`이다."""
    try:
        if path.name.endswith(".failed.json"):
            return _record_text(path)
        return _manifest_text(path)
    except (OSError, tarfile.TarError, UnicodeDecodeError, EOFError):
        return None


def _finished_of(path: Path) -> str | None:
    """`.tar`의 마지막 멤버가 `finished.json`이면 그 글. 아니거나 읽지 못하면 `None`이다.

    멤버의 머리만 따라 가며 내용은 건너뛰므로 큰 백업도 머리 수만큼만 읽는다.
    """
    if not path.name.endswith(".tar"):
        return None
    try:
        with tarfile.open(path, mode="r:") as archive:
            last: tarfile.TarInfo | None = None
            for member in archive:
                last = member
            if (
                last is None
                or not last.isfile()
                or last.name != "finished.json"
                or last.size > _HEAD_LIMIT_BYTES
            ):
                return None
            content = archive.extractfile(last)
            return None if content is None else content.read().decode("utf-8")
    except (OSError, tarfile.TarError, UnicodeDecodeError, EOFError):
        return None


def _record_text(path: Path) -> str | None:
    if path.stat().st_size > _HEAD_LIMIT_BYTES:
        return None
    return path.read_bytes().decode("utf-8")


def _manifest_text(path: Path) -> str | None:
    with tarfile.open(path, mode="r:") as archive:
        first = archive.next()
        if (
            first is None
            or not first.isfile()  # 링크는 가리키는 멤버를 찾다 `KeyError`가 난다
            or first.name != "manifest.json"
            or first.size > _HEAD_LIMIT_BYTES
        ):
            return None
        member = archive.extractfile(first)
        if member is None:
            return None
        return member.read().decode("utf-8")


_BAD_NAME = "백업의 이름이 이름 꼴이 아니다."
# 묶음을 읽거나 풀다 날 수 있는 예외. gzip이 깨지면 `zlib.error`나 `EOFError`다.
_BUNDLE_ERRORS = (OSError, tarfile.TarError, EOFError, KeyError, zlib.error)


class _MissingMember(Exception):
    """백업 묶음에 찾는 멤버가 없다."""


def _failed(text: str) -> StepResult:
    return StepResult(ok=False, tool_error=text)


def _skim(path: Path, members: list[str]) -> str | None:
    """묶음의 헤더만 훑어 멤버 이름을 `members`에 쌓고, 첫 멤버가 머리 정보면 그 글을 돌려준다."""
    manifest: str | None = None
    with tarfile.open(path, mode="r:") as archive:
        for member in archive:
            members.append(member.name)
            if len(members) == 1:
                manifest = _first_manifest(archive, member)
    return manifest


def _copy_member(path: Path, member: str, target: IO[bytes]) -> None:
    """묶음의 멤버 하나를 `target`에 옮기고 처음 위치로 돌려 둔다."""
    with tarfile.open(path, mode="r:") as outer:
        shutil.copyfileobj(_open_file_member(outer, member), target)
    target.flush()
    target.seek(0)


def _open_file_member(outer: tarfile.TarFile, member: str) -> IO[bytes]:
    """바깥 묶음의 멤버가 일반 파일일 때만 내용을 연다. 링크, 하드 링크, 디렉터리면
    `_MissingMember`다. 링크를 따라 열면 자기를 가리키는 링크에서 순환에 걸려 `RecursionError`가
    난다(티켓 16·17)."""
    if not outer.getmember(member).isfile():
        raise _MissingMember(member)
    opened = outer.extractfile(member)
    if opened is None:
        raise _MissingMember(member)
    return opened


@contextmanager
def _bundle(path: Path, member: str) -> Generator[tarfile.TarFile]:
    """폴더 묶음 멤버(gzip tar)를 스트림으로 연다. 쓰는 쪽이 다 읽은 뒤 gzip의 끝까지 읽어, 꼬리가
    잘린 묶음이 지나가지 않게 한다. tar는 끝 표시를 만나면 멈춰 gzip의 꼬리(검사 합과 크기)를 읽지
    않으므로 gzip을 직접 연다."""
    with tarfile.open(path, mode="r:") as outer:
        with gzip.GzipFile(fileobj=_open_file_member(outer, member)) as unzipped:
            with tarfile.open(fileobj=unzipped, mode="r|") as bundle:
                yield bundle
            while unzipped.read(_PIPE_CHUNK):
                pass


def _check_bundle(path: Path, member: str, folder: Path) -> None:
    """묶음을 디스크에 풀지 않고 끝까지 읽는다. 푸는 것과 같은 거름(`data`)을 지나지 못하는 것이
    있으면 실패다. 하드링크는 대상이 앞서 나온 파일이어야 한다. 거름은 대상이 있는지 보지 않아
    대상이 없는 링크가 지나가면, 풀 때 폴더를 비운 뒤에야 `KeyError`로 실패한다."""
    earlier: set[str] = set()
    with _bundle(path, member) as bundle:
        for entry in bundle:
            filtered = tarfile.data_filter(entry, str(folder))
            if filtered.islnk() and posixpath.normpath(filtered.linkname) not in earlier:
                raise tarfile.TarError(f"하드링크의 대상이 앞서 나온 파일이 아니다: {entry.name}")
            if filtered.isreg() or filtered.islnk():
                earlier.add(posixpath.normpath(filtered.name))
            _drain(bundle, entry)


def _extract_bundle(path: Path, member: str, folder: Path) -> None:
    """묶음을 `folder`에 푼다. 폴더 밖을 가리키는 경로와 링크는 거름(`data`)이 받지 않는다."""
    with _bundle(path, member) as bundle:
        bundle.extractall(folder, filter="data")


def _stop(*processes: subprocess.Popen[bytes]) -> None:
    """아직 도는 것을 끊고 거둔다."""
    for process in processes:
        if process.poll() is None:
            process.kill()
            process.wait()


def _first_manifest(archive: tarfile.TarFile, first: tarfile.TarInfo) -> str | None:
    """첫 멤버가 머리 정보 파일이면 그 글이다. 아니면 `None`이다."""
    if not first.isfile() or first.name != "manifest.json" or first.size > _HEAD_LIMIT_BYTES:
        return None
    member = archive.extractfile(first)
    return None if member is None else member.read().decode("utf-8")


def _drain(bundle: tarfile.TarFile, entry: tarfile.TarInfo) -> None:
    """묶음 안의 파일 하나를 끝까지 읽어 흘려보낸다. 파일이 아니면 읽을 것이 없다."""
    if not entry.isfile():
        return
    member = bundle.extractfile(entry)
    if member is None:
        return
    while member.read(_PIPE_CHUNK):
        pass


def _clear(folder: Path) -> None:
    """폴더의 내용을 모두 지운다. 폴더 자체는 남긴다. 지울 수 없는 것이 있으면 `OSError`다."""
    for entry in list(os.scandir(folder)):
        path = Path(entry.path)
        if entry.is_dir(follow_symlinks=False):
            shutil.rmtree(path)
        else:
            path.unlink()


def _feed(restore: subprocess.Popen[bytes], psql: subprocess.Popen[bytes]) -> bool:
    """`pg_restore`의 출력을 `psql`의 입력에 흘린다. 둘이 모두 끝까지 잘 갔으면 `True`다.

    입력은 `\\if true`로 열고 `pg_restore`가 0으로 끝났을 때만 `\\endif`로 닫는다. 0이 아니면
    뒤에 가드를 붙인다. 흘리다 중간에 끊기면(`psql`이 먼저 끝나 입력이 막힘, `pg_restore`의 출력을
    읽다 실패, 중단 신호) 가드도 닫기도 붙일 수 없으니, 입력을 닫기 전에 `psql`을 끊는다. 연결이
    끊긴 트랜잭션은 서버가 되돌린다. 입력만 닫으면 `psql`이 잘린 SQL을 정상 끝으로 받아 커밋할 수
    있다. 명령이 `kill -9`로 죽어 이 함수가 끝까지 돌지 못하면 `\\endif`가 오지 않아 `psql`이 스스로
    되돌린다.
    """
    sink, source = psql.stdin, restore.stdout
    if sink is None or source is None:
        raise ValueError("파이프가 열리지 않았다")
    pumped = False
    try:
        completed = _pump(restore, sink, source)
        pumped = True
        return completed
    except OSError:
        restore.kill()
        restore.wait()
        return False
    finally:
        source.close()
        if not pumped:
            psql.kill()
        try:
            sink.close()
        except OSError:
            pass  # 입력이 막힌 채 닫힌다. `psql`의 종료 코드가 말한다


def _pump(restore: subprocess.Popen[bytes], sink: IO[bytes], source: IO[bytes]) -> bool:
    """열기, 비우는 문장, `pg_restore`의 출력을 쓴다. 0으로 끝났으면 닫기를, 아니면 가드를 쓴다.

    쓰기가 막히면 `OSError`다.
    """
    sink.write(_OPEN_SQL + _RESET_SQL)
    while chunk := source.read(_PIPE_CHUNK):
        sink.write(chunk)
    restored = restore.wait() == 0
    sink.write(_HOLD_EVALUATIONS_SQL + _COMPLETE_SQL if restored else _GUARD_SQL)
    return restored
