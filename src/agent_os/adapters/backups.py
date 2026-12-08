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
import io
import os
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
from collections.abc import Callable, Iterable, Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import IO, Literal

LOCK_NAME = ".backup.lock"
SERVER_LOCK_NAME = ".server.lock"
# 서버가 데이터베이스 주소를 받는 환경 변수의 이름(`agent_os.main.DATABASE_URL_ENV`와 같다. 어댑터는
# main을 가져오지 못해 같은 값을 따로 적는다). 도구의 환경에서 뺀다.
_DATABASE_URL_ENV = "AGENT_OS_DATABASE_URL"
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
    ) -> None:
        self._directory = directory
        self._prefix = list(tool_prefix)
        self._connection: ToolConnection | None = connection
        self._held: HeldLock | None = None

    def prepare(self) -> None:
        """백업 폴더를 만든다. 만들기가 부른다. 목록은 없는 폴더를 만들지 않는다."""
        self._directory.mkdir(parents=True, exist_ok=True)

    @property
    def held(self) -> HeldLock | None:
        """도구에 물려줄 잠금. 마지막으로 쥔 것이다."""
        return self._held

    def try_lock(self) -> HeldLock | None:
        """`.backup.lock`을 기다리지 않고 걸어 본다. 폴더가 없으면 `FileNotFoundError`다.

        서버에서는 한 어댑터를 여러 요청이 함께 쓴다. 백업이 도는 동안 목록이 거는 시도는
        실패하는데, 그 실패가 도는 백업이 도구에 넘길 잠금을 지우지 않도록 쥐는 데 성공했을 때만
        기억한다.
        """
        lock = _acquire(self._directory / LOCK_NAME)
        if lock is not None:
            self._held = lock
        return lock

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
                _pack(traces, packed, "traces")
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
            raise _StepFailed("database", completed.returncode, _tail(completed.stderr))
        return revision

    def _export_database(self, target: IO[bytes]) -> None:
        completed = self._run(["pg_dump", "-Fc", "-w", *self._target()], stdout=target)
        if completed.returncode != 0:
            text = _tail(completed.stderr)
            step: Step = "disk" if _NO_SPACE in text else "database"
            raise _StepFailed(step, completed.returncode, text)

    def _connection_of(self) -> ToolConnection:
        if self._connection is None:
            raise ValueError("도구를 부르려면 접속 정보가 있어야 한다")
        return self._connection

    def _target(self) -> list[str]:
        c = self._connection_of()
        return ["-h", c.host, "-p", str(c.port), "-U", c.user, "-d", c.database]

    def _run(
        self, arguments: list[str], *, stdout: int | IO[bytes]
    ) -> subprocess.CompletedProcess[bytes]:
        # 서버의 주소 환경 변수에는 비밀번호가 든 연결 문자열이 있어 도구의 환경에 싣지 않는다.
        environment = {k: v for k, v in os.environ.items() if k != _DATABASE_URL_ENV}
        environment["PGPASSWORD"] = self._connection_of().password
        # 리눅스에서만 잠금 핸들을 도구에 넘긴다(위 `PASS_FDS`).
        held = self._held
        inherit = (held.fileno,) if PASS_FDS and held is not None and held.held else ()
        try:
            return subprocess.run(
                [*self._prefix, *arguments],
                env=environment,
                stdout=stdout,
                stderr=subprocess.PIPE,
                pass_fds=inherit,
                check=False,
            )
        except OSError as error:
            # 도구를 띄우지 못했다(앞머리나 도구가 없다). 글은 값을 되울리지 않게 종류만 싣는다.
            raise _StepFailed(
                "database", None, f"도구를 띄우지 못했다({type(error).__name__})"
            ) from None


_REVISION_QUERY = "SELECT version_num FROM alembic_version"


def _step_of(error: OSError, fallback: Step) -> Step:
    """파일을 쓰다 난 오류의 단계. 자리가 없으면 `disk`, 그 밖은 부른 자리의 단계다."""
    return "disk" if error.errno == errno.ENOSPC else fallback


def _tail(stderr: bytes) -> str:
    """도구의 오류 글. 꼬리 일부만 글로 바꾼다."""
    return stderr[-_TOOL_ERROR_TAIL_BYTES:].decode("utf-8", errors="replace")


def _pack(directory: Path, target: IO[bytes], step: Step) -> None:
    """폴더의 내용을 gzip tar로 임시 파일에 묶는다. 실패는 그 단계의 실패다."""
    try:
        with tarfile.open(fileobj=target, mode="w:gz") as archive:
            archive.add(directory, arcname=".")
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
