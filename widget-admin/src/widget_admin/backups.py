"""위젯 쪽 백업의 규칙과 백업 폴더(ADR 0068 결정 "위젯 쪽"·"백업 하나의 꼴"·"한 번에 하나", 명세
ops-backup-upgrade "백업 하나의 꼴"·"한 번에 하나"·"만들다 만 것 치우기"·"실패의 기록").

Agent OS 쪽 `agent_os.http.backups`와 `agent_os.adapters.backups`와 같은 꼴을 `widget_admin` 안에
따로 짓는다. 두 패키지는 서로 가져오지 않고 코드를 나눠 쓰지 않는다(ADR 0064). 위젯 관리 서버에는
바깥을 모르게 지킬 core가 없으므로 포트와 어댑터를 나누지 않고 한 모듈에
둔다(`widget_admin.database`가 같은 까닭으로 나누지 않았다). 위쪽은 판정의 규칙(이름, 머리 정보와
실패의 기록, 실패의 글, 목록의 행, 지울 것 고르기)이고, 가운데는 파일과 잠금과 도구와 묶음을 다루는
`LocalBackups`이며, 맨 아래는 그 둘을 잇는 일(만들다 만 것 치우기, 백업 하나 만들기)이다. 찍는 글과
종료 코드는 `widget_admin.backup_command`가 정한다.

**위젯 쪽 백업은 파일 하나다.** 멤버는 `manifest.json`, `database.pgdump`, `finished.json` 차례이고
압축하지 않은 tar다. 위젯 쪽에는 플러그인 폴더도 트레이스 폴더도 없어서 Agent OS 쪽 멤버 둘과
머리 정보의 `trace_format` 칸이 없다. 머리 정보의 `side`는 `widget`이다.

**잠금.** 백업 폴더의 `.backup.lock`에 배타 잠금을 기다리지 않고 건다. 리눅스는 `fcntl.flock`,
윈도(개발 PC)는 `msvcrt.locking`이다. 운영 체제를 고르는 자리는 이 모듈 위쪽의 `sys.platform` 갈래
하나(`_lock`, `_unlock`, `PASS_FDS`를 함께 정한다)다. 쥔 프로세스가 끝나면 커널이 잠금을 풀어서
"파일이 있다"는 표지가 아니고 "잠금을 쥘 수 있다"가 표지다. 리눅스에서만 잠금 파일의 열린 핸들을
도구에 넘겨(`pass_fds`), 이 명령이 `kill -9`로 죽어도 도구가 끝날 때까지 잠금이 이어지게 한다.
윈도의 파이썬은 `pass_fds`를 받지 않는다. `Ctrl-C` 같은 중단은 `.partial`을 지우지 않고 올려,
`kill -9`로 죽었을 때와 같게 다음에 잠금을 쥔 쪽이 그 파일을 실패의 기록으로 바꾼다.

**도구.** `pg_dump`와 `psql`을 `<앞머리> <도구> <인자>`로 띄운다. 운영에서 앞머리는 비어 이미지 안의
도구를 부르고, 시험에서는 `docker exec -i -e PGPASSWORD <컨테이너>`다(명세 Testing Decisions의
"도구를 띄우는 이음매"). 비밀번호는 환경 변수 `PGPASSWORD`로만 넘기고 접속 정보(호스트, 포트, 계정,
데이터베이스)는 낱 인자로 넘긴다. 비밀번호가 든 연결 문자열을 넘기지 않으므로 도구의 환경에서도
서버의 주소 환경 변수(`WIDGET_ADMIN_DATABASE_URL`)를 뺀다(원칙 V). 도구가 낸 오류 글은 결과로만
올라가 명령의 표준 에러에 찍히고, 실패의 기록에는 서버가 지은 한 줄만 싣는다.

머리 정보와 실패의 기록과 이름에 담기는 시각은 모두 부르는 쪽이 `Clock`에서 읽어 넘긴 값이다. 규칙의
함수는 시스템 시계를 읽지 않는다. 묶음에서 tar 멤버의 수정 시각(`mtime`)만 시스템 시계에서 읽고, 그
값은 어느 판정에도 쓰이지 않는다.
"""

from __future__ import annotations

import io
import json
import os
import re
import subprocess
import sys
import tarfile
import tempfile
import time
from collections.abc import Callable, Iterable, Iterator, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import IO, Literal, Protocol

from pydantic import AwareDatetime, BaseModel, ConfigDict, ValidationError

SIDE = "widget"
# 백업 형식 번호와 실패 기록의 형식 번호. 이 기능은 둘 다 1이다.
BACKUP_FORMAT = 1
FAILURE_FORMAT = 1
# 묶음 안의 멤버. 차례가 곧 파일 안의 차례다(명세 "백업 하나의 꼴").
MANIFEST_MEMBER = "manifest.json"
DATABASE_MEMBER = "database.pgdump"
FINISHED_MEMBER = "finished.json"
MEMBERS = (MANIFEST_MEMBER, DATABASE_MEMBER, FINISHED_MEMBER)

NAME_PREFIX = "widget-backup-"
_TIME_RULE = r"[0-9]{8}T[0-9]{6}Z"
_NAME_RULE = rf"widget-backup-{_TIME_RULE}(-[1-9][0-9]*)?"
# 백업 이름 전체의 꼴(시험이 쓴다). 기록의 번호(`-2`)가 붙은 이름도 받는다.
BACKUP_NAME_PATTERN = f"^{_NAME_RULE}$"
_NAME = re.compile(_NAME_RULE)
_TIME_FORMAT = "%Y%m%dT%H%M%SZ"
_ISO_FORMAT = "%Y-%m-%dT%H:%M:%SZ"

ENDING_TAR = ".tar"
ENDING_PARTIAL = ".tar.partial"
ENDING_FAILED = ".failed.json"

BUSY_MESSAGE = "다른 백업이나 복원이 도는 중이다."
SERVER_BUSY_MESSAGE = "같은 백업 폴더를 쓰는 서버가 떠 있거나 복원이 도는 중이다."
INTERRUPTED_REASON = "만드는 중에 서버나 명령이 꺼졌다."
UNREADABLE_TAR_REASON = "머리 정보를 읽지 못했다."
UNREADABLE_RECORD_REASON = "기록을 읽지 못했다."

LOCK_NAME = ".backup.lock"
SERVER_LOCK_NAME = ".server.lock"
# 서버가 데이터베이스 주소를 받는 환경 변수의 이름(`widget_admin.main.DATABASE_URL_ENV`와 같다. 이
# 모듈은 main을 가져오지 못해 같은 값을 따로 적는다). 도구의 환경에서 뺀다.
_DATABASE_URL_ENV = "WIDGET_ADMIN_DATABASE_URL"
# 도구가 낸 오류 글에서 글로 바꾸는 꼬리의 상한(바이트). 도구의 표준 에러는 끝까지 모은 뒤 이만큼만
# 남기고, 명령은 그 가운데 마지막 20줄까지만 찍는다.
_TOOL_ERROR_TAIL_BYTES = 64 * 1024
# 머리 정보로 읽는 글의 상한. 이보다 크면 머리 정보가 아니라고 본다.
_HEAD_LIMIT_BYTES = 1024 * 1024
_ENDINGS = (ENDING_TAR, ENDING_PARTIAL, ENDING_FAILED)
_NO_SPACE = "No space left on device"
_REVISION_QUERY = "SELECT version_num FROM alembic_version"

type FileKind = Literal["tar", "partial", "failed"]
type FailedStep = Literal["database", "disk", "exists"]
type RowStatus = Literal["success", "failed", "running"]
type TriggerKind = Literal["command", "now", "schedule"]

_KINDS: tuple[tuple[str, FileKind], ...] = (
    (ENDING_PARTIAL, "partial"),
    (ENDING_FAILED, "failed"),
    (ENDING_TAR, "tar"),
)


class Clock(Protocol):
    """지금 시각을 읽는 자리. 시험이 가짜 시계로 바꿔 끼운다."""

    def now(self) -> datetime: ...


class SystemClock:
    """시스템 시계(UTC)."""

    def now(self) -> datetime:
        return datetime.now(UTC)


# --- 이름 -------------------------------------------------------------------------------------


@dataclass(frozen=True)
class NamedFile:
    """백업 폴더의 파일 하나에서 가려낸 이름과 꼴. `started_at`은 이름이 든 시각이다."""

    name: str
    kind: FileKind
    started_at: datetime


def backup_name(started_at: datetime) -> str:
    """만들기 시작한 시각(UTC, 초까지)으로 지은 이름."""
    return f"{NAME_PREFIX}{started_at.astimezone(UTC).strftime(_TIME_FORMAT)}"


def classify(filename: str) -> NamedFile | None:
    """파일 이름에서 백업의 이름과 꼴을 가린다. 이름 꼴에 맞지 않으면 `None`이다.

    세 끝(`.tar.partial`, `.failed.json`, `.tar`) 가운데 하나로 끝나야 하고, 끝을 뗀 이름이
    `BACKUP_NAME_PATTERN`에 맞아야 하며, 이름의 시각이 실제 날짜여야 한다. Agent OS 쪽 백업의 이름
    (`agent-os-backup-…`)은 맞지 않아 이 쪽에서 보이지 않는다.
    """
    for ending, kind in _KINDS:
        if not filename.endswith(ending):
            continue
        name = filename.removesuffix(ending)
        if _NAME.fullmatch(name) is None:
            return None
        started_at = name_time(name)
        return None if started_at is None else NamedFile(name, kind, started_at)
    return None


def name_time(name: str) -> datetime | None:
    """이름이 든 시각. 날짜가 아닌 글(`20261345T…`)이면 `None`."""
    stem = name.removeprefix(NAME_PREFIX)[: len("20261201T030000Z")]
    try:
        return datetime.strptime(stem, _TIME_FORMAT).replace(tzinfo=UTC)
    except ValueError:
        return None


def failure_stems(name: str) -> Iterator[str]:
    """실패의 기록이 쓸 이름의 후보를 차례로. 맨 이름, `-2`, `-3`, …

    기록의 이름은 어느 꼴로든 이미 쓰였으면 끝에 번호를 붙인다. 어느 후보를 쓸 수 있는지는
    파일을 만들어 보는 `LocalBackups.write_failure`가 가린다(`O_EXCL`).
    """
    yield name
    number = 2
    while True:
        yield f"{name}-{number}"
        number += 1


# --- 머리 정보와 실패의 기록 ---------------------------------------------------------------------


class CommandTrigger(BaseModel):
    """서버 명령이 만들었다."""

    model_config = ConfigDict(extra="ignore", frozen=True)
    kind: Literal["command"]


class NowTrigger(BaseModel):
    """관리 화면의 '지금 백업'이 만들었다."""

    model_config = ConfigDict(extra="ignore", frozen=True)
    kind: Literal["now"]


class ScheduleTrigger(BaseModel):
    """백업 예약이 만들었다."""

    model_config = ConfigDict(extra="ignore", frozen=True)
    kind: Literal["schedule"]
    schedule_id: int | str
    cron: str
    timezone: str
    scheduled_for: str


type Trigger = CommandTrigger | NowTrigger | ScheduleTrigger


class Manifest(BaseModel):
    """머리 정보 `manifest.json`. 칸은 명세 "백업 하나의 꼴"의 표에서 `trace_format`을 뺀 것이다."""

    model_config = ConfigDict(extra="ignore", frozen=True)
    format: Literal[1]
    side: Literal["widget"]
    product_version: str
    schema_revision: str
    contents: list[str]
    # 시간대가 없는 시각은 읽지 못한 기록으로 본다. 시간대가 있는 시각과 견주면 정렬이 죽는다.
    started_at: AwareDatetime
    trigger: CommandTrigger | NowTrigger | ScheduleTrigger


class FailureRecord(BaseModel):
    """실패의 기록 `<이름>.failed.json`. 칸은 명세 "실패의 기록"이다."""

    model_config = ConfigDict(extra="ignore", frozen=True)
    format: Literal[1]
    side: Literal["widget"]
    started_at: AwareDatetime
    finished_at: AwareDatetime
    trigger: CommandTrigger | NowTrigger | ScheduleTrigger
    reason: str


def iso(moment: datetime) -> str:
    """UTC, 초까지, `Z`로 끝나는 ISO 8601."""
    return moment.astimezone(UTC).strftime(_ISO_FORMAT)


def manifest_bytes(
    *, started_at: datetime, product_version: str, schema_revision: str, trigger: Trigger
) -> bytes:
    """머리 정보의 글(UTF-8 JSON)."""
    document = {
        "format": BACKUP_FORMAT,
        "side": SIDE,
        "product_version": product_version,
        "schema_revision": schema_revision,
        "contents": list(MEMBERS),
        "started_at": iso(started_at),
        "trigger": trigger.model_dump(mode="json"),
    }
    return json.dumps(document, ensure_ascii=False).encode("utf-8")


def finished_bytes(finished_at: datetime) -> bytes:
    """다 만들었다는 표지 `finished.json`의 글."""
    return json.dumps({"finished_at": iso(finished_at)}).encode("utf-8")


def failure_bytes(
    *, started_at: datetime, finished_at: datetime, trigger: Trigger, reason: str
) -> bytes:
    """실패의 기록의 글(UTF-8 JSON)."""
    document = {
        "format": FAILURE_FORMAT,
        "side": SIDE,
        "started_at": iso(started_at),
        "finished_at": iso(finished_at),
        "trigger": trigger.model_dump(mode="json"),
        "reason": reason,
    }
    return json.dumps(document, ensure_ascii=False).encode("utf-8")


def read_manifest(text: str | None) -> Manifest | None:
    """머리 정보를 읽는다. 읽지 못하거나 모르는 형식·쪽·트리거면 `None`."""
    if text is None:
        return None
    try:
        return Manifest.model_validate_json(text)
    except ValidationError:
        return None


def read_failure(text: str | None) -> FailureRecord | None:
    """실패의 기록을 읽는다. JSON이 아니거나 모르는 형식·쪽·트리거면 `None`."""
    if text is None:
        return None
    try:
        return FailureRecord.model_validate_json(text)
    except ValidationError:
        return None


def failure_reason(step: FailedStep, exit_code: int | None) -> str:
    """단계마다 서버가 지은 한 줄. 도구의 오류 글은 싣지 않는다(원칙 V)."""
    match step:
        case "database":
            suffix = "" if exit_code is None else f"(종료 코드 {exit_code})"
            return f"데이터베이스를 내보내지 못했다{suffix}."
        case "disk":
            return "디스크에 자리가 없다."
        case "exists":
            return "같은 이름의 백업이 이미 있다."


# --- 목록 -------------------------------------------------------------------------------------


@dataclass(frozen=True)
class StoredFile:
    """백업 폴더에서 읽은 파일 하나. `head`는 `.tar`와 `.tar.partial`이면 첫 멤버 `manifest.json`의
    글, `.failed.json`이면 파일 전체의 글이다. 읽지 못하면 `None`이다."""

    filename: str
    size: int
    head: str | None


@dataclass(frozen=True)
class BackupRow:
    """목록의 행 하나. 실패한 행에는 서버가 지은 까닭이 든다. `trigger_kind`는 머리 정보를 읽은
    성공한 행에만 있다."""

    name: str
    started_at: datetime
    size: int
    status: RowStatus
    product_version: str | None
    reason: str | None
    trigger_kind: TriggerKind | None = None


def rows_of(files: Iterable[StoredFile]) -> list[BackupRow]:
    """파일들에서 목록의 행을 짓는다. 이름 꼴에 맞지 않는 파일은 건너뛴다.

    머리 정보를 읽지 못하는 `.tar`와 읽지 못하는 실패의 기록은 목록 전체를 깨지 않고 실패한 행이다.
    그 행의 시작한 때는 이름의 시각이다. 새 것이 앞이고, 같은 때는 이름의 차례다.
    """
    rows: list[BackupRow] = []
    for file in files:
        named = classify(file.filename)
        if named is None:
            continue
        rows.append(_row_of(named, file))
    rows.sort(key=_order, reverse=True)
    return rows


def _order(row: BackupRow) -> tuple[datetime, str]:
    return (row.started_at, row.name)


def _row_of(named: NamedFile, file: StoredFile) -> BackupRow:
    match named.kind:
        case "partial":
            return BackupRow(named.name, named.started_at, file.size, "running", None, None)
        case "tar":
            manifest = read_manifest(file.head)
            if manifest is None:
                return BackupRow(
                    named.name, named.started_at, file.size, "failed", None, UNREADABLE_TAR_REASON
                )
            return BackupRow(
                named.name,
                manifest.started_at,
                file.size,
                "success",
                manifest.product_version,
                None,
                manifest.trigger.kind,
            )
        case "failed":
            record = read_failure(file.head)
            if record is None:
                return BackupRow(
                    named.name,
                    named.started_at,
                    file.size,
                    "failed",
                    None,
                    UNREADABLE_RECORD_REASON,
                )
            return BackupRow(
                named.name, record.started_at, file.size, "failed", None, record.reason
            )


def prunable(rows: Iterable[BackupRow], *, keep: int) -> list[str]:
    """`--keep`이 지울 백업의 이름. 새 것이 앞이다.

    세는 것은 서버 명령(`command`)이 만든 성공한 백업뿐이다. 시작한 때(머리 정보의 `started_at`)의
    차례로 세어 가장 최근 `keep`개를 남기고 나머지를 돌려준다. 실패의 기록, 만드는 중인 것, 머리
    정보를 읽지 못하는 것, 서버 명령이 만들지 않은 것은 세지도 지우지도 않는다.
    """
    counted = [row for row in rows if row.status == "success" and row.trigger_kind == "command"]
    counted.sort(key=_order, reverse=True)
    return [row.name for row in counted[keep:]]


# --- 볼륨 -------------------------------------------------------------------------------------


@dataclass(frozen=True)
class ToolConnection:
    """도구가 붙을 데이터베이스의 접속 정보. 비밀번호는 `repr`에 싣지 않는다."""

    host: str
    port: int
    user: str
    database: str
    password: str = field(repr=False)


@dataclass(frozen=True)
class CreateOutcome:
    """백업 하나를 만든 결과. `step`이 `None`이면 만들었다. `exit_code`는 도구가 낸 종료 코드(없으면
    `None`), `tool_error`는 도구가 낸 오류 글이고 명령의 표준 에러에만 간다."""

    step: FailedStep | None
    exit_code: int | None
    tool_error: str


_DONE = CreateOutcome(None, None, "")


class _StepFailed(Exception):
    """만들다 한 단계에서 실패했다. 이 모듈 안에서만 오가고 `create`가 결과로 바꾼다."""

    def __init__(
        self, step: FailedStep, exit_code: int | None = None, tool_error: str = ""
    ) -> None:
        super().__init__(step)
        self.step: FailedStep = step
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
    """백업 폴더 하나와 그 안의 잠금, 도구 앞머리, 접속 정보를 묶은 것.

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

    def try_lock(self) -> HeldLock | None:
        """`.backup.lock`을 기다리지 않고 걸어 본다. 폴더가 없으면 `FileNotFoundError`다."""
        lock = _acquire(self._directory / LOCK_NAME)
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
            found.append(StoredFile(entry.name, size, _head_of(Path(entry.path))))
        return found

    def remove_partial(self, name: str) -> None:
        (self._directory / f"{name}{ENDING_PARTIAL}").unlink(missing_ok=True)

    def remove_backup(self, name: str) -> None:
        """다 만든 백업 하나(`<이름>.tar`)를 지운다. 이미 없으면 지나간다."""
        (self._directory / f"{name}{ENDING_TAR}").unlink(missing_ok=True)

    def write_failure(self, stems: Iterable[str], content: bytes) -> str:
        """실패의 기록을 새 파일로 쓴다. 이름은 후보를 차례로 보며 어느 꼴로든 쓰이지 않은 것이다.

        `.tar`나 `.tar.partial`이 이미 있는 이름은 건너뛴다. `.failed.json`은 이미 있으면 만들기가
        실패하는 방식(`O_EXCL`)으로 잡아, 같은 이름을 두 기록이 함께 잡지 못하게 한다. 쓴 이름을
        돌려준다.
        """
        for stem in stems:
            if (self._directory / f"{stem}{ENDING_TAR}").exists():
                continue
            if (self._directory / f"{stem}{ENDING_PARTIAL}").exists():
                continue
            path = self._directory / f"{stem}{ENDING_FAILED}"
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
    ) -> CreateOutcome:
        """백업 하나를 만든다. 부르는 쪽이 `.backup.lock`을 쥔 채여야 한다.

        같은 이름이 어느 꼴로든 이미 있으면 만들지 않고 `exists`다. 실패하면 `.partial`을 지우고
        실패한 단계를 돌려준다. 실패의 기록은 부르는 쪽이 남긴다.
        """
        if any((self._directory / f"{name}{ending}").exists() for ending in _ENDINGS):
            return CreateOutcome("exists", None, "")
        partial = self._directory / f"{name}{ENDING_PARTIAL}"
        try:
            raw = open(partial, "xb")  # noqa: SIM115 - 아래 `_write`가 닫는다
        except FileExistsError:
            return CreateOutcome("exists", None, "")
        except OSError:
            return CreateOutcome("disk", None, "")
        # 단계의 실패가 아닌 예외(`Ctrl-C` 등)는 `.partial`을 남긴 채 올린다. 다음에 잠금을 쥔 쪽이
        # 그 파일을 실패의 기록으로 바꾼다(`kill -9`로 죽었을 때와 같다).
        return self._write(raw, partial, make_manifest, make_finished)

    def _write(
        self,
        raw: IO[bytes],
        partial: Path,
        make_manifest: Callable[[str], bytes],
        make_finished: Callable[[], bytes],
    ) -> CreateOutcome:
        """열어 둔 `.partial`을 채우고 `.tar`로 바꾼다. 채우기와 이름 바꾸기의 실패는 모두
        `.partial`을 지우고 돌려준다."""
        try:
            with raw:
                self._fill(raw, make_manifest, make_finished)
            os.replace(partial, partial.with_name(partial.name.removesuffix(".partial")))
        except _StepFailed as failed:
            partial.unlink(missing_ok=True)
            return CreateOutcome(failed.step, failed.exit_code, failed.tool_error)
        except OSError:
            partial.unlink(missing_ok=True)
            return CreateOutcome("disk", None, "")
        return _DONE

    def _fill(
        self,
        raw: IO[bytes],
        make_manifest: Callable[[str], bytes],
        make_finished: Callable[[], bytes],
    ) -> None:
        revision = self._schema_revision()
        with tarfile.open(fileobj=raw, mode="w") as archive:
            _add_bytes(archive, MANIFEST_MEMBER, make_manifest(revision))
            with tempfile.TemporaryFile(dir=self._directory) as dump:
                self._export_database(dump)
                _add_file(archive, DATABASE_MEMBER, dump)
            _add_bytes(archive, FINISHED_MEMBER, make_finished())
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
            step: FailedStep = "disk" if _NO_SPACE in text else "database"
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


def _tail(stderr: bytes) -> str:
    """도구의 오류 글. 꼬리 일부만 글로 바꾼다."""
    return stderr[-_TOOL_ERROR_TAIL_BYTES:].decode("utf-8", errors="replace")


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
        if path.name.endswith(ENDING_FAILED):
            return _record_text(path)
        return _manifest_text(path)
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
            or first.name != MANIFEST_MEMBER
            or first.size > _HEAD_LIMIT_BYTES
        ):
            return None
        member = archive.extractfile(first)
        if member is None:
            return None
        return member.read().decode("utf-8")


# --- 일 ---------------------------------------------------------------------------------------


def sweep_interrupted(volume: LocalBackups, clock: Clock) -> list[str]:
    """만들다 만 것(`.partial`)을 치운다. `.backup.lock`을 쥔 쪽만 부른다(명세 "만들다 만 것
    치우기").

    `.partial`을 지우고, 그 파일의 머리 정보를 읽을 수 있으면 그 트리거를 담아 실패의 기록을
    남긴다. 읽지 못하면 지우기만 한다. 잠금을 쥐지 못한 쪽은 부르지 않는다. 그 `.partial`은 지금
    만들어지고 있는 것이다. 치운 이름을 돌려준다.
    """
    swept: list[str] = []
    for file in volume.files():
        named = classify(file.filename)
        if named is None or named.kind != "partial":
            continue
        manifest = read_manifest(file.head)
        volume.remove_partial(named.name)
        swept.append(named.name)
        if manifest is None:
            continue
        record = failure_bytes(
            started_at=manifest.started_at,
            finished_at=clock.now(),
            trigger=manifest.trigger,
            reason=INTERRUPTED_REASON,
        )
        volume.write_failure(failure_stems(named.name), record)
    return swept


def sweep_if_free(volume: LocalBackups, clock: Clock) -> list[str]:
    """`.backup.lock`을 기다리지 않고 걸어 보아, 쥐었을 때만 남은 `.partial`을 치운 뒤 바로 푼다.
    서버가 뜰 때 부른다(명세 "만들다 만 것 치우기"). 쥐지 못하면 그 `.partial`은 지금 만들어지고
    있는 것이라 건드리지 않고, 서버는 그래도 뜬다. 치운 이름을 돌려준다.
    """
    lock = volume.try_lock()
    if lock is None:
        return []
    try:
        return sweep_interrupted(volume, clock)
    finally:
        lock.release()


@dataclass(frozen=True)
class BackupResult:
    """`make_backup`의 결과. `reason`이 `None`이면 만든 것이고 `name`은 그 백업의 이름이다.
    실패했으면 `name`은 기록을 남긴 이름이고 `reason`은 서버가 지은 한 줄이다."""

    name: str
    reason: str | None
    tool_error: str


def make_backup(
    volume: LocalBackups, clock: Clock, *, trigger: Trigger, product_version: str
) -> BackupResult:
    """백업 하나를 만든다. 부르는 쪽이 `.backup.lock`을 쥔 채여야 한다.

    먼저 남은 `.partial`을 치우고, 이름을 짓고, 만든다. 실패하면 `.partial`을 지우고 실패의
    기록을 남긴다. 이름이 어느 꼴로든 이미 있으면 그 백업은 "같은 이름의 백업이 이미 있다"로
    실패하고, 기록은 번호를 붙인 이름으로 남는다.
    """
    sweep_interrupted(volume, clock)
    started_at = clock.now()
    name = backup_name(started_at)

    def make_manifest(schema_revision: str) -> bytes:
        return manifest_bytes(
            started_at=started_at,
            product_version=product_version,
            schema_revision=schema_revision,
            trigger=trigger,
        )

    outcome = volume.create(
        name, make_manifest=make_manifest, make_finished=lambda: finished_bytes(clock.now())
    )
    if outcome.step is None:
        return BackupResult(name, None, "")
    reason = failure_reason(outcome.step, outcome.exit_code)
    record = failure_bytes(
        started_at=started_at, finished_at=clock.now(), trigger=trigger, reason=reason
    )
    written = volume.write_failure(failure_stems(name), record)
    return BackupResult(written, reason, outcome.tool_error)
