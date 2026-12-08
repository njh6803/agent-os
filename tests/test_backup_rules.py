"""백업의 순수한 규칙(`agent_os.http.backups`)을 파일도 도구도 없이 잰다.

이름 가리기, 머리 정보와 실패의 기록 읽기, 실패의 글, 목록의 행 정렬이다. 파일과 잠금과 도구를
붙인 동작은 `tests/test_backup_command.py`가 실제 데이터베이스와 폴더로 잰다.
"""

from __future__ import annotations

import io
import itertools
import json
import re
import typing
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime

import pytest

from agent_os.adapters.backups import Step
from agent_os.adapters.jsonl import READABLE_TRACE_FORMATS
from agent_os.adapters.postgres.database import DatabaseParts, known_revisions, parse_database_url
from agent_os.channel.cli.backup import write_tool_error
from agent_os.core.ports import TraceSchemaVersion
from agent_os.http.backups import (
    BACKUP_NAME_PATTERN,
    NO_HEAD_REASON,
    NO_MARK_REASON,
    NOT_FOUND_REASON,
    OTHER_SIDE_REASON,
    UNKNOWN_FORMAT_REASON,
    UNREADABLE_BUNDLE_REASON,
    UNREADABLE_RECORD_REASON,
    UNREADABLE_TAR_REASON,
    WRONG_MEMBERS_REASON,
    WRONG_NAME_REASON,
    FailedStep,
    Manifest,
    OwnBuild,
    ProductOrder,
    classify,
    compare_product,
    failure_reason,
    failure_stems,
    name_time,
    read_failure,
    read_manifest,
    restore_failure_text,
    restore_problem,
    rows_of,
)

NAME = "agent-os-backup-20261205T030000Z"


@dataclass(frozen=True)
class File:
    filename: str
    size: int
    head: str | None


def _manifest(started: str, version: str = "1.2.3") -> str:
    return json.dumps(
        {
            "format": 1,
            "side": "agent-os",
            "product_version": version,
            "schema_revision": "0002",
            "trace_format": "3",
            "contents": ["manifest.json"],
            "started_at": started,
            "trigger": {"kind": "command"},
        }
    )


def _record(started: str, reason: str = "디스크에 자리가 없다.", kind: str = "command") -> str:
    return json.dumps(
        {
            "format": 1,
            "side": "agent-os",
            "started_at": started,
            "finished_at": started,
            "trigger": {"kind": kind},
            "reason": reason,
        }
    )


@pytest.mark.parametrize(
    "name",
    [NAME, f"{NAME}-2", f"{NAME}-10"],
)
def test_이름_패턴은_번호가_붙은_이름도_받는다(name: str) -> None:
    assert re.fullmatch(BACKUP_NAME_PATTERN, name)


@pytest.mark.parametrize(
    "name",
    [
        "agent-os-backup-bad",
        f"{NAME}-0",
        f"{NAME}-01",
        f"{NAME}-",
        f"x{NAME}",
        f"{NAME}\n",
        "agent-os-backup-20261205T03000Z",
    ],
)
def test_이름_패턴은_꼴이_다른_이름을_거른다(name: str) -> None:
    assert re.fullmatch(BACKUP_NAME_PATTERN, name) is None


@pytest.mark.parametrize(
    ("filename", "kind"),
    [
        (f"{NAME}.tar", "tar"),
        (f"{NAME}.tar.partial", "partial"),
        (f"{NAME}.failed.json", "failed"),
        (f"{NAME}-2.failed.json", "failed"),
    ],
)
def test_파일_이름에서_이름과_꼴을_가린다(filename: str, kind: str) -> None:
    named = classify(filename)
    assert named is not None
    assert named.kind == kind
    assert named.name == filename.removesuffix(
        {"tar": ".tar", "partial": ".tar.partial", "failed": ".failed.json"}[kind]
    )
    assert named.started_at == datetime(2026, 12, 5, 3, 0, 0, tzinfo=UTC)


@pytest.mark.parametrize(
    "filename",
    [
        ".backup.lock",
        "notes.txt",
        f"{NAME}.zip",
        f"{NAME}.tar.gz",
        "agent-os-backup-bad.tar",
        "agent-os-backup-20261345T010000Z.tar",
        "agent-os-backup-20261205T250000Z.failed.json",
    ],
)
def test_이름_꼴이_아니거나_날짜가_아니면_백업이_아니다(filename: str) -> None:
    assert classify(filename) is None


def test_이름의_시각은_UTC이고_날짜가_아니면_없다() -> None:
    assert name_time(NAME) == datetime(2026, 12, 5, 3, 0, 0, tzinfo=UTC)
    assert name_time("agent-os-backup-20261301T000000Z") is None


def test_실패의_기록_이름_후보는_맨_이름_다음에_번호가_이어진다() -> None:
    assert list(itertools.islice(failure_stems(NAME), 4)) == [
        NAME,
        f"{NAME}-2",
        f"{NAME}-3",
        f"{NAME}-4",
    ]


def test_모르는_트리거나_형식이면_기록과_머리_정보를_읽지_못한다() -> None:
    assert read_failure(_record("2026-12-05T03:00:00Z")) is not None
    assert read_failure(_record("2026-12-05T03:00:00Z", kind="future")) is None
    assert read_failure("not json") is None
    assert read_failure(None) is None
    assert read_manifest(_manifest("2026-12-05T03:00:00Z")) is not None
    assert (
        read_manifest(_manifest("2026-12-05T03:00:00Z").replace('"format": 1', '"format": 2'))
        is None
    )
    assert read_manifest("{}") is None
    assert read_manifest(None) is None


def test_예약이_만든_기록은_예약의_cron과_시간대를_싣는다() -> None:
    text = json.dumps(
        {
            "format": 1,
            "side": "agent-os",
            "started_at": "2026-12-05T03:00:00Z",
            "finished_at": "2026-12-05T03:00:05Z",
            "trigger": {
                "kind": "schedule",
                "schedule_id": 7,
                "cron": "0 3 * * *",
                "timezone": "Asia/Seoul",
                "scheduled_for": "2026-12-05T03:00:00Z",
            },
            "reason": "x",
        }
    )
    record = read_failure(text)
    assert record is not None
    assert record.trigger.kind == "schedule"
    assert record.trigger.cron == "0 3 * * *"


@pytest.mark.parametrize(
    ("step", "code", "expected"),
    [
        ("database", 1, "데이터베이스를 내보내지 못했다(종료 코드 1)."),
        ("database", None, "데이터베이스를 내보내지 못했다."),
        ("plugins", None, "플러그인 폴더를 묶지 못했다."),
        ("traces", None, "트레이스 폴더를 묶지 못했다."),
        ("disk", None, "디스크에 자리가 없다."),
        ("exists", None, "같은 이름의 백업이 이미 있다."),
    ],
)
def test_실패의_글은_단계마다_고정이고_도구의_글을_싣지_않는다(
    step: FailedStep, code: int | None, expected: str
) -> None:
    assert failure_reason(step, code) == expected


def test_어댑터의_단계_이름은_실패의_글이_아는_단계와_같다() -> None:
    # pyright는 어댑터의 목록이 규칙의 목록보다 좁아도 통과시키므로 두 목록이 같은지는 여기서 본다.
    adapter_steps = set(typing.get_args(Step.__value__))
    rule_steps = set(typing.get_args(FailedStep.__value__))
    assert adapter_steps == rule_steps, f"어댑터 {sorted(adapter_steps)}, 규칙 {sorted(rule_steps)}"


def test_도구의_오류_글은_마지막_스무_줄만_표준_에러에_들여써_찍는다() -> None:
    stderr = io.StringIO()
    write_tool_error(stderr, "\n".join(f"줄 {number}" for number in range(1, 31)))
    lines = stderr.getvalue().splitlines()
    assert lines == [f"  줄 {number}" for number in range(11, 31)]
    short = io.StringIO()
    write_tool_error(short, "pg_dump: 접속하지 못했다\n")
    assert short.getvalue() == "  pg_dump: 접속하지 못했다\n"
    empty = io.StringIO()
    write_tool_error(empty, "")
    assert empty.getvalue() == ""


def test_목록은_새_것이_앞이고_같은_때는_이름_차례로_정렬한다() -> None:
    files = [
        File("agent-os-backup-20261203T010000Z.tar", 10, _manifest("2026-12-03T01:00:00Z")),
        File("agent-os-backup-20261205T010000Z.tar", 30, _manifest("2026-12-05T01:00:00Z")),
        File("agent-os-backup-20261204T010000Z.tar.partial", 5, None),
        File("agent-os-backup-20261205T010000Z-2.failed.json", 7, _record("2026-12-05T01:00:00Z")),
        File("notes.txt", 1, None),
    ]
    rows = rows_of(files)
    assert [row.name for row in rows] == [
        "agent-os-backup-20261205T010000Z-2",
        "agent-os-backup-20261205T010000Z",
        "agent-os-backup-20261204T010000Z",
        "agent-os-backup-20261203T010000Z",
    ]
    assert [row.status for row in rows] == ["failed", "success", "running", "success"]
    assert rows[1].product_version == "1.2.3"
    assert rows[0].reason == "디스크에 자리가 없다."


def test_시간대가_없는_시각은_읽지_못한_기록이라_목록이_깨지지_않는다() -> None:
    files = [
        File("agent-os-backup-20261205T030000Z.tar", 1, _manifest("2026-12-05T03:00:00")),
        File("agent-os-backup-20261204T030000Z.tar", 1, _manifest("2026-12-04T03:00:00Z")),
        File("agent-os-backup-20261203T030000Z.failed.json", 1, _record("2026-12-03T03:00:00")),
    ]
    rows = rows_of(files)
    assert [(row.name, row.status) for row in rows] == [
        ("agent-os-backup-20261205T030000Z", "failed"),
        ("agent-os-backup-20261204T030000Z", "success"),
        ("agent-os-backup-20261203T030000Z", "failed"),
    ]
    assert rows[0].reason == UNREADABLE_TAR_REASON
    assert rows[2].reason == UNREADABLE_RECORD_REASON


def test_연결_문자열의_조각이_호스트_포트_계정_데이터베이스_비밀번호로_나뉜다() -> None:
    url = parse_database_url("postgresql://acct:secret_pw@db.example:6543/mydb")
    assert url is not None
    assert url.parts() == DatabaseParts("db.example", 6543, "acct", "mydb", "secret_pw")
    assert "secret_pw" not in repr(url.parts())
    default = parse_database_url("postgresql://acct:pw@db.example/mydb")
    assert default is not None
    assert default.parts().port == 5432


def test_읽지_못하는_것은_목록을_깨지_않고_실패한_행이_된다() -> None:
    rows = rows_of(
        [
            File("agent-os-backup-20261202T010000Z.tar", 1, None),
            File("agent-os-backup-20261201T010000Z.failed.json", 1, "not json"),
        ]
    )
    assert [(row.status, row.reason) for row in rows] == [
        ("failed", UNREADABLE_TAR_REASON),
        ("failed", UNREADABLE_RECORD_REASON),
    ]
    assert rows[0].started_at == datetime(2026, 12, 2, 1, 0, 0, tzinfo=UTC)


# --- 복원 ---------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("backup", "own", "expected"),
    [
        ("0.1.0-rc.10", "0.1.0-rc.9", "새롭다"),
        ("0.1.0-rc.9", "0.1.0-rc.10", "새롭지 않다"),
        ("0.1.0", "0.1.0-rc.9", "새롭다"),
        ("0.1.0-rc.9", "0.1.0", "새롭지 않다"),
        ("0.2.0", "0.1.9", "새롭다"),
        ("0.1.0", "0.1.0", "새롭지 않다"),
        ("9.9.9", "0.0.0", "새롭지 않다"),
        ("0.0.0", "0.1.0", "새롭지 않다"),
        ("banana", "0.1.0", "읽지 못한다"),
        ("0.1.0", "banana", "새롭지 않다"),
    ],
)
def test_제품_판은_숫자_셋과_후보_번호를_숫자로_견준다(
    backup: str, own: str, expected: str
) -> None:
    outcome = {
        ProductOrder.NEWER: "새롭다",
        ProductOrder.NOT_NEWER: "새롭지 않다",
        ProductOrder.UNREADABLE: "읽지 못한다",
    }
    assert outcome[compare_product(backup, own)] == expected


OWN = OwnBuild(
    product_version="1.2.3",
    revisions=frozenset({"0001", "0002"}),
    trace_formats=frozenset({"1", "2", "3"}),
)
MEMBER_NAMES = [
    "manifest.json",
    "database.pgdump",
    "plugins.tar.gz",
    "traces.tar.gz",
    "finished.json",
]


@dataclass(frozen=True)
class Skimmed:
    readable: bool
    members: Sequence[str]
    manifest: str | None


def _skimmed(
    *, manifest: str | None = None, members: Sequence[str] = MEMBER_NAMES, readable: bool = True
) -> Skimmed:
    head = _manifest("2026-12-05T03:00:00Z") if manifest is None else manifest
    return Skimmed(readable=readable, members=members, manifest=head)


def _with_manifest_fields(**changes: object) -> str:
    return json.dumps({**json.loads(_manifest("2026-12-05T03:00:00Z")), **changes})


def test_받는_백업이_맞으면_머리_정보를_돌려준다() -> None:
    result = restore_problem(NAME, _skimmed(), OWN)
    assert isinstance(result, Manifest)
    assert result.product_version == "1.2.3"


@pytest.mark.parametrize(
    ("name", "inspection", "reason"),
    [
        ("../escape", _skimmed(), WRONG_NAME_REASON),
        (NAME, None, NOT_FOUND_REASON),
        (NAME, _skimmed(readable=False), UNREADABLE_BUNDLE_REASON),
        (NAME, _skimmed(members=MEMBER_NAMES[1:]), NO_HEAD_REASON),
        (NAME, _skimmed(members=MEMBER_NAMES[:-1]), NO_MARK_REASON),
        (NAME, _skimmed(members=[*MEMBER_NAMES[:2], MEMBER_NAMES[-1]]), WRONG_MEMBERS_REASON),
        (NAME, _skimmed(manifest=_with_manifest_fields(side="widget")), OTHER_SIDE_REASON),
        (NAME, _skimmed(manifest=_with_manifest_fields(format=2)), UNKNOWN_FORMAT_REASON),
        (NAME, _skimmed(manifest="not json"), UNREADABLE_TAR_REASON),
    ],
)
def test_받을_수_없는_백업은_까닭_한_줄이다(
    name: str, inspection: Skimmed | None, reason: str
) -> None:
    assert restore_problem(name, inspection, OWN) == reason


def test_판이_다르면_까닭에_두_판을_싣는다() -> None:
    revision = restore_problem(
        NAME, _skimmed(manifest=_with_manifest_fields(schema_revision="9")), OWN
    )
    assert isinstance(revision, str)
    assert "표의 판 9" in revision
    trace = restore_problem(NAME, _skimmed(manifest=_with_manifest_fields(trace_format="9")), OWN)
    assert isinstance(trace, str)
    assert "트레이스 형식" in trace
    newer = restore_problem(
        NAME, _skimmed(manifest=_with_manifest_fields(product_version="1.3.0")), OWN
    )
    assert isinstance(newer, str)
    assert "1.3.0" in newer
    assert "1.2.3" in newer
    unreadable = restore_problem(
        NAME, _skimmed(manifest=_with_manifest_fields(product_version="banana")), OWN
    )
    assert isinstance(unreadable, str)
    assert "banana" in unreadable


def test_도구_오류_글의_데이터_줄은_거르고_스무_줄은_거른_뒤에_센다() -> None:
    text = "\n".join(
        [
            *(f"앞 {number}" for number in range(30)),
            "psql:<stdin>:12: ERROR:  duplicate key",
            "DETAIL:  Key (name)=(비밀) already exists.",
            "  이어진 줄",
            "LINE 1: INSERT INTO accounts VALUES ('비밀')",
            "        ^",
            "QUERY:  SELECT '비밀'",
            "CONTEXT:  COPY accounts, line 2",
            "psql: error: 끝",
        ]
    )
    stderr = io.StringIO()
    write_tool_error(stderr, text)
    lines = stderr.getvalue().splitlines()
    assert len(lines) == 20
    assert lines[-2:] == ["  psql:<stdin>:12: ERROR:  duplicate key", "  psql: error: 끝"]
    assert "비밀" not in stderr.getvalue()
    assert "이어진 줄" not in stderr.getvalue()


def test_복원의_단계_글은_단계마다_고정이다() -> None:
    assert restore_failure_text("database") == "복원에 실패했다: 데이터베이스 단계."
    assert restore_failure_text("plugins") == "복원에 실패했다: 플러그인 폴더 단계."
    assert restore_failure_text("traces") == "복원에 실패했다: 트레이스 폴더 단계."


def test_이_빌드가_읽는_트레이스_형식은_포트의_형식_목록과_같다() -> None:
    declared = set(typing.get_args(TraceSchemaVersion.__value__))
    assert set(READABLE_TRACE_FORMATS) == declared


def test_이_빌드의_표의_판_사슬은_데이터베이스에_붙지_않고_읽는다() -> None:
    revisions = known_revisions()
    assert "0001" in revisions
    assert all(len(item) == 4 for item in revisions)
