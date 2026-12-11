"""위젯 쪽 백업의 규칙과 백업 폴더(ADR 0068 결정 "위젯 쪽"·"백업 하나의 꼴"·"한 번에 하나", 명세
ops-backup-upgrade "백업 하나의 꼴"·"한 번에 하나"·"만들다 만 것 치우기"·"실패의 기록").

Agent OS 쪽 `agent_os.http.backups`와 `agent_os.adapters.backups`와 같은 꼴을 `widget_admin` 안에
따로 짓는다. 두 패키지는 서로 가져오지 않고 코드를 나눠 쓰지 않는다(ADR 0064). 위젯 관리 서버에는
바깥을 모르게 지킬 core가 없으므로 포트와 어댑터를 나누지 않고 한 모듈에
둔다(`widget_admin.database`가 같은 까닭으로 나누지 않았다). 위쪽은 판정의 규칙(이름, 머리 정보와
실패의 기록, 실패의 글, 목록의 행, 지울 것 고르기)이고, 가운데는 파일과 잠금과 도구와 묶음을 다루는
`LocalBackups`이며, 맨 아래는 그 둘을 잇는 일(만들다 만 것 치우기, 백업 하나 만들기)이다. 복원의
규칙(받는 백업 확인, 판 견주기, 확인에 보이는 글)은 위쪽에 따로 한 절을 이룬다. 찍는 글과 종료
코드는 `widget_admin.backup_command`가 정한다.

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

import enum
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
from collections.abc import Callable, Generator, Iterable, Iterator, Sequence
from contextlib import contextmanager
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import IO, Literal, Protocol

from pydantic import AwareDatetime, BaseModel, ConfigDict, TypeAdapter, ValidationError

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

# 복원 명령이 찍는 글. 판정의 글은 Agent OS 쪽과 같고 "이 쪽"과 폴더 몫만 다르다.
RESTORE_BUSY_MESSAGE = "서버가 떠 있거나 백업이나 복원이 도는 중이다. 서버를 멈춘 뒤 다시 친다."
NOT_A_TERMINAL_MESSAGE = "터미널이 아니다. 확인 없이 덮으려면 --yes를 준다."
RETRY_MESSAGE = "같은 백업으로 다시 친다. 성공하기 전에는 서버를 띄우지 않는다."
WRONG_NAME_REASON = "백업 이름의 꼴이 아니다."
NOT_FOUND_REASON = "그 이름의 백업이 백업 폴더에 없다."
NO_HEAD_REASON = "묶음의 첫 멤버가 머리 정보(manifest.json)가 아니다."
NO_MARK_REASON = "묶음의 끝에 다 만들었다는 표지(finished.json)가 없다."
UNREADABLE_BUNDLE_REASON = "묶음을 끝까지 읽지 못했다."
WRONG_MEMBERS_REASON = "묶음의 멤버가 이 판이 만든 꼴과 다르다."
OTHER_SIDE_REASON = "이 쪽(widget)의 백업이 아니다."
UNKNOWN_FORMAT_REASON = "모르는 백업 형식 번호다."
DUMP_REASON = "데이터베이스 덤프를 끝까지 풀지 못했다."
RESTORE_FAILURE_TEXT = "복원에 실패했다: 데이터베이스 단계."

LOCK_NAME = ".backup.lock"
SERVER_LOCK_NAME = ".server.lock"
# 서버가 데이터베이스 주소를 받는 환경 변수의 이름(`widget_admin.main.DATABASE_URL_ENV`와 같다. 이
# 모듈은 main을 가져오지 못해 같은 값을 따로 적는다). 도구의 환경에서 뺀다.
_DATABASE_URL_ENV = "WIDGET_ADMIN_DATABASE_URL"
# 도구가 접속할 곳을 정하는 libpq 환경 변수. 주소는 낱 인자(`-h` 등)로 주므로 상속하지 않는다.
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
_ENDINGS = (ENDING_TAR, ENDING_PARTIAL, ENDING_FAILED)
_NO_SPACE = "No space left on device"
_REVISION_QUERY = "SELECT version_num FROM alembic_version"
_BAD_NAME = "백업의 이름이 이름 꼴이 아니다."
_NO_DUMP = f"{DATABASE_MEMBER}를 찾지 못했다."
_PIPE_CHUNK = 64 * 1024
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
_GUARD_SQL = b"\n\\.\nDO $$ BEGIN RAISE EXCEPTION 'widget-admin: pg_restore failed'; END $$;\n"
# 복원 입력 전체를 `\if true` ... `\endif`로 감싼다. `psql --single-transaction`은 입력의 끝(EOF)을
# 정상 끝으로 받아 커밋하므로, 복원 명령이 `kill -9`로 죽어 커널이 파이프를 닫아도 `\endif`가 오지
# 않으면 `psql`은 "reached EOF without finding closing \endif(s)"로 비정상 종료하고 되돌린다.
# `\endif`는 `pg_restore`가 0으로 끝난 뒤에만 보낸다(Agent OS 쪽 `agent_os.adapters.backups`와
# 같다).
_OPEN_SQL = b"\\if true\n"
_COMPLETE_SQL = b"\n\\endif\n"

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


# --- 복원의 규칙 ---------------------------------------------------------------------------------
#
# 복원 명령의 판정. 지우기 전에 백업을 읽기만 하는 확인(명세 "받는 백업과 판 견주기"의 1~5)과
# 사람에게 보이는 글이다. 파일을 읽고 도구를 띄우는 것은 `LocalBackups`가 하고, 여기는 읽은 것을
# 견주기만 한다.

_DOCUMENT = TypeAdapter(dict[str, object])
_PRODUCT_VERSION = re.compile(r"([0-9]+)\.([0-9]+)\.([0-9]+)(?:-rc\.([0-9]+))?")
_UNSET_VERSION = "0.0.0"

TOOL_ERROR_LINES = 20

# 데이터베이스가 오류에 곁들이는 `CONTEXT:`, `DETAIL:`, `QUERY:`, `LINE <번호>:`는 틀린 줄의
# 내용(표의 값)을 싣는다. 값에는 비밀이 들 수 있어 찍지 않는다(원칙 V). 여러 줄일 수 있어, 다음 라벨
# 줄이 나올 때까지 이어진 줄도 함께 거른다. 거르는 것은 이 네 라벨뿐이다. `ERROR:`와 `STATEMENT:`
# 줄이 값을 되울릴 수 있는 길은 Agent OS 쪽 사본과 같게 열어 두었다.
_DATA_LABEL = re.compile(r"^(?:psql:\S+ )?(?:CONTEXT|DETAIL|QUERY|LINE [0-9]+):")
_OTHER_LABEL = re.compile(
    r"^(?:psql:\S+ )?(?:ERROR|FATAL|WARNING|NOTICE|HINT|STATEMENT|LOCATION):"
    r"|^(?:pg_restore|pg_dump|psql):"
)


def without_data_lines(text: str) -> list[str]:
    """도구가 낸 오류 글에서 값이 들 수 있는 `CONTEXT:`·`DETAIL:`·`QUERY:`·`LINE n:` 줄과 그 이어진
    줄을 뺀 줄들."""
    kept: list[str] = []
    skipping = False
    for line in text.splitlines():
        if _DATA_LABEL.match(line):
            skipping = True
        elif _OTHER_LABEL.match(line):
            skipping = False
        if not skipping:
            kept.append(line)
    return kept


def tool_error_tail(text: str) -> list[str]:
    """도구가 낸 오류 글의 마지막 20줄. 명령이 표준 에러에 찍을 때만 쓴다. 값이 들 수 있는 줄은 먼저
    거르고, 20줄은 거른 뒤에 센다."""
    return without_data_lines(text)[-TOOL_ERROR_LINES:]


# 숫자 하나의 견주는 값: (앞의 0을 뗀 글자 수, 그 글자). 글자 수가 많은 쪽이 크고, 글자 수가 같으면
# 글자 순서가 숫자 순서다. 판 내기 도구가 내는 판의 숫자는 길이에 상한이 없어(`tools/release.py`의
# `_VERSION`) `int()`로 바꾸면 자리 수 제한(`ValueError`)에 걸리고, 상한을 두어 읽지 못한 판으로
# 거절하면 이 빌드의 판이 그 상한을 넘을 때 더 새로운 백업의 거절이 풀린다. 그래서 글자로 견준다.
type NumberKey = tuple[int, str]
type VersionKey = tuple[NumberKey, NumberKey, NumberKey, int, NumberKey]


def _number(digits: str) -> NumberKey:
    significant = digits.lstrip("0") or "0"
    return (len(significant), significant)


def version_key(text: str) -> VersionKey | None:
    """`X.Y.Z`나 `X.Y.Z-rc.N` 꼴의 제품 판을 견줄 수 있는 값으로 바꾼다. 다른 꼴이면 `None`.

    숫자 셋을 차례로 견주고, 같으면 `-rc.N`이 없는 판이 있는 판보다 새롭고, 둘 다 `-rc.N`이면 N을
    숫자로 견준다(`0.1.0-rc.10`이 `0.1.0-rc.9`보다 새롭다). 숫자는 `int()`로 바꾸지 않고 글자로
    견주므로 길이에 상한이 없다.
    """
    found = _PRODUCT_VERSION.fullmatch(text)
    if found is None:
        return None
    major, minor, patch, candidate = found.groups()
    if candidate is None:
        return (_number(major), _number(minor), _number(patch), 1, _number("0"))
    return (_number(major), _number(minor), _number(patch), 0, _number(candidate))


class ProductOrder(enum.Enum):
    """백업의 제품 판을 이 빌드의 것에 견준 결과."""

    NEWER = "newer"
    NOT_NEWER = "not_newer"
    UNREADABLE = "unreadable"


def compare_product(backup: str, own: str) -> ProductOrder:
    """백업의 제품 판이 이 빌드의 것보다 새로운지. 백업의 판이 읽히지 않는 꼴이면 `UNREADABLE`이다.

    둘 가운데 하나라도 `0.0.0`(저장소에서 띄운 서버)이면 견주지 않고 `NOT_NEWER`다. 이 빌드의 판이
    읽히지 않는 꼴이어도 견줄 수 없어 `NOT_NEWER`로 보고, 그때는 표의 판 견주기만 막는다.
    """
    if _UNSET_VERSION in (backup, own):
        return ProductOrder.NOT_NEWER
    backup_key, own_key = version_key(backup), version_key(own)
    if own_key is None:
        return ProductOrder.NOT_NEWER
    if backup_key is None:
        return ProductOrder.UNREADABLE
    return ProductOrder.NEWER if backup_key > own_key else ProductOrder.NOT_NEWER


@dataclass(frozen=True)
class OwnBuild:
    """복원 명령이 백업과 견주는 이 빌드의 것. 표의 판 사슬과 제품 판. 위젯 쪽에는 트레이스가
    없다."""

    product_version: str
    revisions: frozenset[str]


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


def is_backup_name(name: str) -> bool:
    """`<이름>.tar`가 이 쪽의 백업 파일 이름 꼴인지. 경로를 짓기 전에 본다."""
    named = classify(f"{name}{ENDING_TAR}")
    return named is not None and named.kind == "tar"


def restore_problem(name: str, inspection: Inspection | None, own: OwnBuild) -> Manifest | str:
    """받는 백업의 확인 1~5. 어긋나면 까닭 한 줄이고, 맞으면 머리 정보다(명세 "받는 백업과 판
    견주기").

    이름은 `<이름>.tar`의 꼴이어야 한다. 파일이 없으면(`inspection`이 `None`) 없는 백업이고, 끝까지
    훑지 못하면 읽지 못한 묶음이다. 덤프를 끝까지 푸는 6은 파일과 도구가 필요해 `LocalBackups`가
    한다.
    """
    if not is_backup_name(name):
        return WRONG_NAME_REASON
    if inspection is None:
        return NOT_FOUND_REASON
    if not inspection.readable:
        return UNREADABLE_BUNDLE_REASON
    members = list(inspection.members)
    if not members or members[0] != MANIFEST_MEMBER or inspection.manifest is None:
        return NO_HEAD_REASON
    if members[-1] != FINISHED_MEMBER:
        return NO_MARK_REASON
    if members != list(MEMBERS):
        return WRONG_MEMBERS_REASON
    return _manifest_problem(inspection.manifest, own)


def _manifest_problem(text: str, own: OwnBuild) -> Manifest | str:
    try:
        document = _DOCUMENT.validate_json(text)
    except ValidationError:
        return UNREADABLE_TAR_REASON
    if document.get("side") != SIDE:
        return OTHER_SIDE_REASON
    if document.get("format") != BACKUP_FORMAT:
        return UNKNOWN_FORMAT_REASON
    manifest = read_manifest(text)
    if manifest is None:
        return UNREADABLE_TAR_REASON
    if manifest.schema_revision not in own.revisions:
        return f"이 판보다 새로운 판이 만든 백업이다(표의 판 {manifest.schema_revision})."
    match compare_product(manifest.product_version, own.product_version):
        case ProductOrder.UNREADABLE:
            return f"백업의 제품 판을 읽지 못했다({manifest.product_version})."
        case ProductOrder.NEWER:
            return (
                f"이 판보다 새로운 판이 만든 백업이다(제품 판 {manifest.product_version},"
                f" 이 판 {own.product_version})."
            )
        case ProductOrder.NOT_NEWER:
            return manifest


def trigger_text(trigger: Trigger) -> str:
    """복원 확인에 보이는 트리거 한 줄."""
    match trigger:
        case CommandTrigger():
            return "서버 명령"
        case NowTrigger():
            return "지금 백업"
        case ScheduleTrigger():
            return f"백업 예약({trigger.cron}, {trigger.timezone})"


def restore_summary(name: str, manifest: Manifest) -> list[str]:
    """무엇을 바꾸는지 보이는 줄들. 백업의 이름, 만든 판, 시작한 때, 트리거와 사라질 것, 지금
    데이터를 남기는 길이다."""
    return [
        f"복원할 백업: {name}",
        f"  만든 판: {manifest.product_version}",
        f"  시작한 때: {iso(manifest.started_at)}",
        f"  트리거: {trigger_text(manifest.trigger)}",
        "지금 데이터에서 사라지는 것:",
        "  - 위젯 쪽 데이터베이스의 모든 표와 줄",
        "지금 데이터를 남기려면 먼저 `widget-admin backup create`를 친다.",
    ]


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


class HeldLocks:
    """복원 명령이 쥔 `.server.lock`과 `.backup.lock`. 놓으면 둘 다 풀린다."""

    def __init__(self, server: HeldLock, backup: HeldLock) -> None:
        self._server = server
        self._backup = backup

    def release(self) -> None:
        try:
            self._backup.release()
        finally:
            self._server.release()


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
        # 도구에 물려주는 잠금. 만들기는 `.backup.lock` 하나, 복원은 두 잠금이다.
        self._held: list[HeldLock] = []

    def prepare(self) -> None:
        """백업 폴더를 만든다. 만들기가 부른다. 목록은 없는 폴더를 만들지 않는다."""
        self._directory.mkdir(parents=True, exist_ok=True)

    def try_lock(self) -> HeldLock | None:
        """`.backup.lock`을 기다리지 않고 걸어 본다. 폴더가 없으면 `FileNotFoundError`다."""
        lock = _acquire(self._directory / LOCK_NAME)
        if lock is not None:
            self._held = [lock]
        return lock

    def try_restore_locks(self) -> HeldLocks | None:
        """`.server.lock`과 `.backup.lock`을 모두 기다리지 않고 걸어 본다. 하나라도 쥐지 못하면
        쥔 것을 놓고 `None`이다. 쥐면 복원이 띄우는 도구가 두 잠금의 핸들을 물려받는다(리눅스).
        폴더가 없으면 `FileNotFoundError`다."""
        server = _acquire(self._directory / SERVER_LOCK_NAME)
        if server is None:
            return None
        try:
            backup = _acquire(self._directory / LOCK_NAME)
        except BaseException:
            server.release()
            raise
        if backup is None:
            server.release()
            return None
        self._held = [server, backup]
        return HeldLocks(server, backup)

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
            # 이름 길이 한도 등으로 상태를 읽지 못했다. 읽지 못한 백업으로 거절한다.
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
            return _failed(_tail(done.stderr))
        return StepResult(ok=True)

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

    def _backup_path(self, name: str) -> Path | None:
        """백업 이름의 파일 경로. 폴더 밖을 가리킬 수 있는 이름이면 `None`이다."""
        if not name or Path(name).name != name or "\\" in name:
            return None
        return self._directory / f"{name}{ENDING_TAR}"

    @contextmanager
    def _dump(self, name: str) -> Generator[IO[bytes]]:
        """백업의 덤프 멤버를 이름 없는 임시 파일에 옮겨 처음 위치로 돌려 둔다."""
        path = self._backup_path(name)
        if path is None:
            raise _StepFailed("database", None, _BAD_NAME)
        with tempfile.TemporaryFile(dir=self._directory) as dump:
            _copy_member(path, DATABASE_MEMBER, dump)
            yield dump

    def _pipe_restore(self, dump: IO[bytes]) -> StepResult:
        """`pg_restore -f -`의 출력을 앞머리 문장과 함께 `psql`의 한 트랜잭션에 흘려 넣는다."""
        # 도구의 오류 글을 받는 임시 파일도 덤프처럼 백업 폴더에 둔다. 단독 배포의 compose는 위젯
        # 관리 서버의 루트를 읽기 전용으로 두고 tmpfs를 달지 않아 기본 임시 폴더에 쓸 수 없는 반면,
        # 백업 폴더는 이 명령이 쓸 수 있어야 하는 볼륨이다.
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
            text = "\n".join(t for t in (_tail_of(restore_errors), _tail_of(psql_errors)) if t)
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

    def _tool_environment(self) -> dict[str, str]:
        # 서버의 주소 환경 변수에는 비밀번호가 든 연결 문자열이 있어 도구의 환경에 싣지 않는다. 접속
        # 대상을 바꾸는 `PG*` 변수도 싣지 않는다. 특히 `PGHOSTADDR`는 `-h`보다 앞서 접속 주소를
        # 정해, 복원이 주소가 가리키지 않은 서버에서 도는 길을 연다.
        dropped = {_DATABASE_URL_ENV, *_CONNECTION_TARGET_ENV}
        environment = {k: v for k, v in os.environ.items() if k not in dropped}
        environment["PGPASSWORD"] = self._connection_of().password
        return environment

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


def _tail(stderr: bytes) -> str:
    """도구의 오류 글. 값이 들 수 있는 줄을 먼저 거른 뒤 꼬리 일부만 글로 바꾼다.

    자르고 나서 거르면 64KiB를 넘는 `CONTEXT:` 줄은 앞이 잘려 라벨 없이 값이 남는다.
    """
    kept = "\n".join(without_data_lines(stderr.decode("utf-8", errors="replace")))
    return kept.encode("utf-8")[-_TOOL_ERROR_TAIL_BYTES:].decode("utf-8", errors="replace")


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


def _first_manifest(archive: tarfile.TarFile, first: tarfile.TarInfo) -> str | None:
    """첫 멤버가 머리 정보 파일이면 그 글이다. 아니면 `None`이다."""
    if not first.isfile() or first.name != MANIFEST_MEMBER or first.size > _HEAD_LIMIT_BYTES:
        return None
    member = archive.extractfile(first)
    return None if member is None else member.read().decode("utf-8")


def _copy_member(path: Path, member: str, target: IO[bytes]) -> None:
    """묶음의 멤버 하나를 `target`에 옮기고 처음 위치로 돌려 둔다."""
    with tarfile.open(path, mode="r:") as outer:
        # 링크가 가리키는 곳을 따라가다 순환에 걸리지 않게, 일반 파일일 때만 내용을 연다.
        if not outer.getmember(member).isfile():
            raise _MissingMember(member)
        source = outer.extractfile(member)
        if source is None:
            raise _MissingMember(member)
        shutil.copyfileobj(source, target)
    target.flush()
    target.seek(0)


def _stop(*processes: subprocess.Popen[bytes]) -> None:
    """아직 도는 것을 끊고 거둔다."""
    for process in processes:
        if process.poll() is None:
            process.kill()
            process.wait()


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
    sink.write(_COMPLETE_SQL if restored else _GUARD_SQL)
    return restored


def _tail_of(stream: IO[bytes]) -> str:
    """임시 파일에 받은 표준 에러의 꼬리."""
    stream.flush()
    stream.seek(0)
    return _tail(stream.read())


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
