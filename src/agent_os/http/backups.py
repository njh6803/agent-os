"""Agent OS 쪽 백업의 규칙과 포트(ADR 0068 결정 "백업 하나의 꼴"·"층과 계약", 명세
ops-backup-upgrade "층과 포트").

계정의 선례(`agent_os.http.accounts`)를 따른다. 판정의 규칙은 이 모듈의 함수가 갖고, 어댑터
(`agent_os.adapters.backups`)는 파일과 잠금과 도구와 묶음만 다룬다. 어댑터는 이 모듈을 가져오지
못하므로, 이 모듈이 선언한 포트(`BackupVolume`)를 시그니처로 만족하고 어긋남은 `main.py`의 조립
자리가 pyright로 잡는다(포트의 메서드와 매개변수가 어긋나면 잡는다. 단계 이름의 목록은 어댑터의
`Step`이 `FailedStep`의 부분집합이어도 읽기 전용 속성이라 통과하므로, 두 목록이 같은지는
`tests/test_backup_rules.py`가 따로 본다).
이 모듈이 가진 규칙은 다음과 같다.

- 이름: 짓기, 파일 이름에서 백업 이름 가려내기, 경로 파라미터의 패턴(`BACKUP_NAME_PATTERN`).
  이름 꼴에 맞지 않는 파일은 백업 폴더에 있어도 목록과 명령이 보지 않는다.
- 머리 정보(`manifest.json`)와 실패의 기록(`<이름>.failed.json`)의 칸과 읽기. 읽지 못하는 것은
  예외가 아니라 실패한 행으로 보인다.
- 실패의 글: 단계마다 서버가 지은 한 줄이다. 도구가 낸 오류 글은 싣지 않는다(원칙 V).
- 만들다 만 것 치우기, 목록의 행 짓기, 백업 하나 만들기(잠금을 쥔 채 부른다).
- 관리 경로의 몫(ops-backup-upgrade 06): 쪽 나누기(`page_of`, 커서의 키 `BackupCursor`), 볼륨 전체의
  요약(`summary_of`), 지우기가 지울 파일을 고르고 404와 409를 가르는 것(`choose_to_delete`)이다.
  어댑터가 고르면 가짜 포트를 넣는 경로 시험이 그 판정을 재지 못한다.

머리 정보와 실패의 기록과 이름에 담기는 시각은 모두 부르는 쪽이 `Clock`에서 읽어 넘긴 값이다. 이
모듈은 시스템 시계를 읽지 않는다(만드는 도중의 끝 시각은 `Clock`에서 읽는 함수로 넘어온다).
어댑터는 tar 멤버의 수정 시각(`mtime`)만 시스템 시계에서 읽고, 그 값은 어느 판정에도 쓰이지 않는다.
"""

from __future__ import annotations

import json
import re
from collections.abc import Callable, Iterable, Iterator, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Literal, Protocol

from pydantic import AwareDatetime, BaseModel, ConfigDict, ValidationError

from agent_os.core.ports import Clock

SIDE = "agent-os"
# 백업 형식 번호와 실패 기록의 형식 번호. 이 기능은 둘 다 1이다.
BACKUP_FORMAT = 1
FAILURE_FORMAT = 1
# 묶음 안의 멤버. 차례가 곧 파일 안의 차례다(명세 "백업 하나의 꼴").
MANIFEST_MEMBER = "manifest.json"
DATABASE_MEMBER = "database.pgdump"
PLUGINS_MEMBER = "plugins.tar.gz"
TRACES_MEMBER = "traces.tar.gz"
FINISHED_MEMBER = "finished.json"
MEMBERS = (MANIFEST_MEMBER, DATABASE_MEMBER, PLUGINS_MEMBER, TRACES_MEMBER, FINISHED_MEMBER)

NAME_PREFIX = "agent-os-backup-"
_TIME_RULE = r"[0-9]{8}T[0-9]{6}Z"
# 같은 이름이 이미 쓰였을 때 붙는 번호는 네 자리까지다. 이름이 응답과 경로와 목록 커서에 그대로
# 실려 커서의 길이 제한(256자)에 들어야 하는데, 번호의 자릿수에 상한이 없으면 파일 이름 하나로 그
# 제한을 넘겨 목록 전체를 500으로 만들 수 있다. 같은 초에 기록이 만 개 넘게 쌓이는 일은 없다.
_MAX_NUMBER = 9999
_NAME_RULE = rf"agent-os-backup-{_TIME_RULE}(-[1-9][0-9]{{0,{len(str(_MAX_NUMBER)) - 1}}})?"
# 경로 파라미터의 패턴. 기록의 번호(`-2`)가 붙은 이름도 받는다.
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

type FileKind = Literal["tar", "partial", "failed"]
type FailedStep = Literal["database", "plugins", "traces", "disk", "exists"]
type RowStatus = Literal["success", "failed", "running"]

_ENDINGS: tuple[tuple[str, FileKind], ...] = (
    (ENDING_PARTIAL, "partial"),
    (ENDING_FAILED, "failed"),
    (ENDING_TAR, "tar"),
)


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
    `BACKUP_NAME_PATTERN`에 맞아야 하며, 이름의 시각이 실제 날짜여야 한다.
    """
    for ending, kind in _ENDINGS:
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
    """실패의 기록이 쓸 이름의 후보를 차례로. 맨 이름, `-2`, `-3`, …, `-9999`에서 끝난다.

    기록의 이름은 어느 꼴로든 이미 쓰였으면 끝에 번호를 붙인다. 어느 후보를 쓸 수 있는지는
    파일을 만들어 보는 어댑터가 가린다(`O_EXCL`). 번호의 끝은 이름 패턴이 받는 번호의 끝이라,
    후보가 모두 쓰였으면 어댑터가 쓸 이름이 없다고 알린다.
    """
    yield name
    for number in range(2, _MAX_NUMBER + 1):
        yield f"{name}-{number}"


# --- 머리 정보와 실패의 기록 ---------------------------------------------------------------------


class CommandTrigger(BaseModel):
    """서버 명령이 만들었다."""

    model_config = ConfigDict(extra="ignore", frozen=True)
    kind: Literal["command"]


class NowTrigger(BaseModel):
    """관리 화면의 '지금 백업'이 만들었다."""

    model_config = ConfigDict(extra="ignore", frozen=True)
    kind: Literal["now"]


# 그때의 cron과 시간대를 함께 적어 예약을 고쳐도 목록이 그때의 것을 보인다. 이 모델은 관리 경로의
# 응답에도 그대로 실려 독스트링이 계약의 설명이 되므로 한 줄로 둔다.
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
    """머리 정보 `manifest.json`. 칸은 명세 "백업 하나의 꼴"의 표다."""

    model_config = ConfigDict(extra="ignore", frozen=True)
    format: Literal[1]
    side: Literal["agent-os"]
    product_version: str
    schema_revision: str
    trace_format: str
    contents: list[str]
    # 시간대가 없는 시각은 읽지 못한 기록으로 본다. 시간대가 있는 시각과 견주면 정렬이 죽는다.
    started_at: AwareDatetime
    trigger: CommandTrigger | NowTrigger | ScheduleTrigger


class Finished(BaseModel):
    """다 만들었다는 표지 `finished.json`. 읽는 칸은 끝난 때 하나다."""

    model_config = ConfigDict(extra="ignore", frozen=True)
    finished_at: AwareDatetime


class FailureRecord(BaseModel):
    """실패의 기록 `<이름>.failed.json`. 칸은 명세 "실패의 기록"이다."""

    model_config = ConfigDict(extra="ignore", frozen=True)
    format: Literal[1]
    side: Literal["agent-os"]
    started_at: AwareDatetime
    finished_at: AwareDatetime
    trigger: CommandTrigger | NowTrigger | ScheduleTrigger
    reason: str


def iso(moment: datetime) -> str:
    """UTC, 초까지, `Z`로 끝나는 ISO 8601."""
    return moment.astimezone(UTC).strftime(_ISO_FORMAT)


def manifest_bytes(
    *,
    started_at: datetime,
    product_version: str,
    schema_revision: str,
    trace_format: str,
    trigger: Trigger,
) -> bytes:
    """머리 정보의 글(UTF-8 JSON)."""
    document = {
        "format": BACKUP_FORMAT,
        "side": SIDE,
        "product_version": product_version,
        "schema_revision": schema_revision,
        "trace_format": trace_format,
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


def _in_range(*moments: datetime) -> bool:
    """모두 UTC로 옮길 수 있는 시각인가(질의). 날짜 범위의 끝에 가까운 시각은 옮기다
    `OverflowError`가 나므로, 디스크에서 읽은 시각은 행을 짓기 전에 여기서 거른다. 거르지 않으면
    파일 하나 때문에 목록 전체가 500이 된다."""
    try:
        for moment in moments:
            moment.astimezone(UTC)
    except OverflowError:
        return False
    return True


def read_manifest(text: str | None) -> Manifest | None:
    """머리 정보를 읽는다. 읽지 못하거나 모르는 형식·쪽·트리거·시각이면 `None`."""
    if text is None:
        return None
    try:
        manifest = Manifest.model_validate_json(text)
    except ValidationError:
        return None
    return manifest if _in_range(manifest.started_at) else None


def read_finished(text: str | None) -> datetime | None:
    """끝 표지에서 끝난 때를 읽는다. 읽지 못하면 `None`이다."""
    if text is None:
        return None
    try:
        finished_at = Finished.model_validate_json(text).finished_at
    except ValidationError:
        return None
    return finished_at.astimezone(UTC) if _in_range(finished_at) else None


def read_failure(text: str | None) -> FailureRecord | None:
    """실패의 기록을 읽는다. JSON이 아니거나 모르는 형식·쪽·트리거·시각이면 `None`."""
    if text is None:
        return None
    try:
        record = FailureRecord.model_validate_json(text)
    except ValidationError:
        return None
    return record if _in_range(record.started_at, record.finished_at) else None


def failure_reason(step: FailedStep, exit_code: int | None) -> str:
    """단계마다 서버가 지은 한 줄. 도구의 오류 글은 싣지 않는다(원칙 V)."""
    match step:
        case "database":
            suffix = "" if exit_code is None else f"(종료 코드 {exit_code})"
            return f"데이터베이스를 내보내지 못했다{suffix}."
        case "plugins":
            return "플러그인 폴더를 묶지 못했다."
        case "traces":
            return "트레이스 폴더를 묶지 못했다."
        case "disk":
            return "디스크에 자리가 없다."
        case "exists":
            return "같은 이름의 백업이 이미 있다."


# --- 포트 -------------------------------------------------------------------------------------


class StoredFile(Protocol):
    """백업 폴더에서 읽은 파일 하나. `head`는 `.tar`와 `.tar.partial`이면 첫 멤버
    `manifest.json`의 글, `.failed.json`이면 파일 전체의 글이다. 읽지 못하면 `None`이다."""

    @property
    def filename(self) -> str: ...

    @property
    def size(self) -> int: ...

    @property
    def head(self) -> str | None: ...

    @property
    def finished(self) -> str | None:
        """`.tar`의 끝 멤버 `finished.json`의 글. 다른 꼴이거나 읽지 못하면 `None`이다."""
        ...


class CreateOutcome(Protocol):
    """백업 하나를 만든 결과. `step`이 `None`이면 만들었다. 아니면 실패한 단계다.

    `exit_code`는 도구가 낸 종료 코드(없으면 `None`), `tool_error`는 도구가 낸 오류 글이다.
    `tool_error`는 명령의 표준 에러에만 가고 기록과 화면에는 가지 않는다.
    """

    @property
    def step(self) -> FailedStep | None: ...

    @property
    def exit_code(self) -> int | None: ...

    @property
    def tool_error(self) -> str: ...


class BackupLock(Protocol):
    """`.backup.lock`을 쥔 것. 놓으면 다른 쪽이 쥘 수 있다."""

    def release(self) -> None: ...


class BackupVolume(Protocol):
    """백업 볼륨과 도구를 맡는 포트. 이름은 부르는 쪽이 지어 넘긴다.

    `files`는 세 끝(`.tar`, `.tar.partial`, `.failed.json`)을 가진 파일을 읽은 그대로 돌려주고,
    이름의 꼴로 가려내는 것은 부르는 쪽이다(`classify`). `remove`는 부르는 쪽이 고른 파일 이름
    하나를 지우고, `free_bytes`는 백업 폴더가 든 디스크의 남은 자리(바이트)다.
    """

    def prepare(self) -> None: ...

    def try_lock(self) -> BackupLock | None: ...

    def try_server_lock(self) -> BackupLock | None: ...

    def files(self) -> Sequence[StoredFile]: ...

    def create(
        self,
        name: str,
        *,
        make_manifest: Callable[[str], bytes],
        make_finished: Callable[[], bytes],
        plugins_root: Path,
        traces: Path,
    ) -> CreateOutcome: ...

    def remove_partial(self, name: str) -> None: ...

    def write_failure(self, stems: Iterable[str], content: bytes) -> str: ...

    def remove(self, filename: str) -> None: ...

    def free_bytes(self) -> int: ...


# --- 규칙 -------------------------------------------------------------------------------------


@dataclass(frozen=True)
class BackupInputs:
    """백업에 담는 것을 정하는 값들. 만든 서버의 판, 트레이스 형식, 두 폴더다. 조립이 넘긴다."""

    product_version: str
    trace_format: str
    plugins_root: Path
    traces: Path


@dataclass(frozen=True)
class BackupRow:
    """목록의 행 하나. 실패한 행에는 서버가 지은 까닭이 든다.

    `finished_at`은 성공한 행이면 끝 표지의 시각이고(읽지 못하면 비었다), 실패의 기록이면 기록의
    끝난 때이며, 백업 중인 행과 읽지 못하는 행은 비었다. `trigger`는 머리 정보나 기록을 읽을 수
    있을 때만 있다.
    """

    name: str
    started_at: datetime
    size: int
    status: RowStatus
    product_version: str | None
    reason: str | None
    finished_at: datetime | None = None
    trigger: Trigger | None = None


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
    rows.sort(key=lambda row: (row.started_at, row.name), reverse=True)
    return rows


def _row_of(named: NamedFile, file: StoredFile) -> BackupRow:
    match named.kind:
        case "partial":
            # 만드는 중이라도 머리 정보(첫 멤버)는 이미 써 있을 수 있어 읽히면 트리거를 보인다
            manifest = read_manifest(file.head)
            return BackupRow(
                named.name,
                named.started_at,
                file.size,
                "running",
                None,
                None,
                trigger=None if manifest is None else manifest.trigger,
            )
        case "tar":
            manifest = read_manifest(file.head)
            if manifest is None:
                return BackupRow(
                    named.name,
                    named.started_at,
                    file.size,
                    "failed",
                    None,
                    UNREADABLE_TAR_REASON,
                )
            return BackupRow(
                named.name,
                manifest.started_at.astimezone(UTC),
                file.size,
                "success",
                manifest.product_version,
                None,
                finished_at=read_finished(file.finished),
                trigger=manifest.trigger,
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
                named.name,
                record.started_at.astimezone(UTC),
                file.size,
                "failed",
                None,
                record.reason,
                finished_at=record.finished_at.astimezone(UTC),
                trigger=record.trigger,
            )


# --- 쪽 나누기, 요약, 지우기의 판정 ---------------------------------------------------------------


@dataclass(frozen=True)
class BackupCursor:
    """쪽 나누기의 커서가 가리키는 자리. 정렬의 키 `(시작한 때, 이름)` 그대로다."""

    started_at: datetime
    name: str


def cursor_of(row: BackupRow) -> BackupCursor:
    """한 쪽의 끝 행에서 다음 쪽을 이어 받을 커서를 만든다."""
    return BackupCursor(started_at=row.started_at.astimezone(UTC), name=row.name)


def page_of(
    rows: Sequence[BackupRow], *, limit: int, after: BackupCursor | None
) -> list[BackupRow]:
    """정렬된 행(`rows_of`의 결과)에서 커서 다음부터 `limit`개를 자른다.

    정렬이 `(시작한 때, 이름)`의 내림차순이라 커서보다 키가 작은 행이 다음 쪽이다. 커서가 가리키던
    행이 그 사이 지워졌어도 키로 견주므로 그 다음 행부터 이어진다. 같은 초의 행들은 이름이 키에
    들어 있어 두 쪽에 걸리거나 빠지지 않는다.
    """
    if after is None:
        rest = list(rows)
    else:
        key = (after.started_at, after.name)
        rest = [row for row in rows if (row.started_at, row.name) < key]
    return rest[:limit]


@dataclass(frozen=True)
class VolumeSummary:
    """볼륨 전체의 요약. 쪽과 상관없이 모든 행의 수와 크기의 합, 디스크의 남은 자리다."""

    count: int
    total_bytes: int
    free_bytes: int


def summary_of(rows: Iterable[BackupRow], *, free_bytes: int) -> VolumeSummary:
    """모든 행에서 요약을 만든다. 크기의 합에는 백업 중인 파일과 실패의 기록도 든다."""
    count = 0
    total = 0
    for row in rows:
        count += 1
        total += row.size
    return VolumeSummary(count=count, total_bytes=total, free_bytes=free_bytes)


@dataclass(frozen=True)
class ToDelete:
    """지우기가 지울 파일의 이름 하나."""

    filename: str


def choose_to_delete(
    files: Iterable[StoredFile], name: str
) -> ToDelete | Literal["running", "absent"]:
    """그 이름의 지울 파일을 고른다. `.tar`나 `.failed.json` 하나면 `ToDelete`, 만드는 중
    (`.tar.partial`)이 있으면 `"running"`(409), 아무것도 없으면 `"absent"`(404)다.

    같은 이름에 만드는 중인 파일이 있으면 그것이 먼저다. 이름 꼴이 아닌 파일과 번호가 다른
    이름은 보지 않는다.
    """
    chosen: str | None = None
    for file in files:
        named = classify(file.filename)
        if named is None or named.name != name:
            continue
        if named.kind == "partial":
            return "running"
        if chosen is None:
            chosen = file.filename
    return "absent" if chosen is None else ToDelete(chosen)


TOOL_ERROR_LINES = 20


def tool_error_tail(text: str) -> list[str]:
    """도구가 낸 오류 글의 마지막 20줄. 명령과 서버가 표준 에러에 찍을 때만 쓴다."""
    return text.splitlines()[-TOOL_ERROR_LINES:]


def sweep_interrupted(volume: BackupVolume, clock: Clock) -> list[str]:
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


def sweep_if_free(volume: BackupVolume, clock: Clock) -> list[str]:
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
    volume: BackupVolume,
    clock: Clock,
    *,
    trigger: Trigger,
    product_version: str,
    trace_format: str,
    plugins_root: Path,
    traces: Path,
    started_at: datetime | None = None,
) -> BackupResult:
    """백업 하나를 만든다. 부르는 쪽이 `.backup.lock`을 쥔 채여야 한다.

    먼저 남은 `.partial`을 치우고, 이름을 짓고, 만든다. 실패하면 `.partial`을 지우고 실패의
    기록을 남긴다. 이름이 어느 꼴로든 이미 있으면 그 백업은 "같은 이름의 백업이 이미 있다"로
    실패하고, 기록은 번호를 붙인 이름으로 남는다. `started_at`을 주면 그 시각이 시작한 때이고
    이름이 된다(요청을 받은 때 이름을 돌려주려는 관리 경로가 쓴다). 안 주면 지금이다.
    """
    sweep_interrupted(volume, clock)
    started_at = clock.now() if started_at is None else started_at
    name = backup_name(started_at)

    def make_manifest(schema_revision: str) -> bytes:
        return manifest_bytes(
            started_at=started_at,
            product_version=product_version,
            schema_revision=schema_revision,
            trace_format=trace_format,
            trigger=trigger,
        )

    outcome = volume.create(
        name,
        make_manifest=make_manifest,
        make_finished=lambda: finished_bytes(clock.now()),
        plugins_root=plugins_root,
        traces=traces,
    )
    if outcome.step is None:
        return BackupResult(name, None, "")
    reason = failure_reason(outcome.step, outcome.exit_code)
    record = failure_bytes(
        started_at=started_at, finished_at=clock.now(), trigger=trigger, reason=reason
    )
    written = volume.write_failure(failure_stems(name), record)
    return BackupResult(written, reason, outcome.tool_error)
