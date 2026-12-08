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
from dataclasses import dataclass
from datetime import UTC, datetime

import pytest

from agent_os.adapters.backups import Step
from agent_os.adapters.postgres.database import DatabaseParts, parse_database_url
from agent_os.channel.cli.backup import write_tool_error
from agent_os.http.backups import (
    BACKUP_NAME_PATTERN,
    UNREADABLE_RECORD_REASON,
    UNREADABLE_TAR_REASON,
    BackupCursor,
    FailedStep,
    ScheduleTrigger,
    ToDelete,
    choose_to_delete,
    classify,
    cursor_of,
    failure_reason,
    failure_stems,
    name_time,
    page_of,
    read_failure,
    read_finished,
    read_manifest,
    rows_of,
    summary_of,
)

NAME = "agent-os-backup-20261205T030000Z"


@dataclass(frozen=True)
class File:
    filename: str
    size: int
    head: str | None
    finished: str | None = None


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
    [NAME, f"{NAME}-2", f"{NAME}-10", f"{NAME}-9999"],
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
        # 번호는 네 자리까지다. 이름이 그대로 목록 커서에 실려 커서의 길이 제한(256자)에 들어야 한다
        f"{NAME}-10000",
        f"{NAME}-" + "1" * 127,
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


def test_실패의_기록_이름_후보는_이름_패턴이_받는_번호에서_끝난다() -> None:
    stems = list(failure_stems(NAME))

    assert stems[-1] == f"{NAME}-9999"
    assert all(re.fullmatch(BACKUP_NAME_PATTERN, stem) for stem in stems)


_OUT_OF_RANGE = "0001-01-01T00:00:00+01:00"


def test_UTC로_옮기면_범위를_벗어나는_시각이_든_파일은_읽지_못한_것이다() -> None:
    """디스크에서 읽은 시각이다. 예외가 `OverflowError`로 새면 파일 하나 때문에 목록 전체가
    500이 된다."""
    assert read_finished(json.dumps({"finished_at": _OUT_OF_RANGE})) is None
    assert read_manifest(_manifest(_OUT_OF_RANGE)) is None
    assert read_failure(_record(_OUT_OF_RANGE)) is None


def test_범위를_벗어나는_시각이_든_파일은_목록에서_읽지_못한_행이_된다() -> None:
    tar = File(f"{NAME}.tar", 10, _manifest(_OUT_OF_RANGE))
    failed = File(f"{NAME}-2.failed.json", 5, _record(_OUT_OF_RANGE))

    rows = {row.name: row for row in rows_of([tar, failed])}

    assert rows[NAME].status == "failed"
    assert rows[NAME].reason == UNREADABLE_TAR_REASON
    assert rows[f"{NAME}-2"].status == "failed"
    assert rows[f"{NAME}-2"].reason == UNREADABLE_RECORD_REASON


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


# --- 관리 경로가 쓰는 규칙(ops-backup-upgrade 06) ----------------------------------------------


def _finished(at: str) -> str:
    return json.dumps({"finished_at": at})


def test_성공한_행은_끝난_때와_트리거를_든다() -> None:
    rows = rows_of(
        [
            File(
                f"{NAME}.tar",
                100,
                _manifest("2026-12-05T03:00:00Z"),
                _finished("2026-12-05T03:04:09Z"),
            )
        ]
    )
    assert rows[0].status == "success"
    assert rows[0].finished_at == datetime(2026, 12, 5, 3, 4, 9, tzinfo=UTC)
    assert rows[0].trigger is not None
    assert rows[0].trigger.kind == "command"


def test_끝난_때를_읽지_못하면_성공한_행의_끝난_때는_비었다() -> None:
    for broken in (None, "not json", json.dumps({"finished_at": "2026-12-05T03:04:09"})):
        rows = rows_of([File(f"{NAME}.tar", 1, _manifest("2026-12-05T03:00:00Z"), broken)])
        assert rows[0].status == "success"
        assert rows[0].finished_at is None


def test_실패의_기록의_행은_기록의_끝난_때와_트리거를_든다() -> None:
    record = json.dumps(
        {
            "format": 1,
            "side": "agent-os",
            "started_at": "2026-12-05T03:00:00Z",
            "finished_at": "2026-12-05T03:00:07Z",
            "trigger": {
                "kind": "schedule",
                "schedule_id": "sid",
                "cron": "0 3 * * *",
                "timezone": "Asia/Seoul",
                "scheduled_for": "2026-12-05T03:00:00Z",
            },
            "reason": "디스크에 자리가 없다.",
        }
    )
    rows = rows_of([File(f"{NAME}.failed.json", 9, record)])
    assert rows[0].finished_at == datetime(2026, 12, 5, 3, 0, 7, tzinfo=UTC)
    assert isinstance(rows[0].trigger, ScheduleTrigger)
    assert rows[0].trigger.cron == "0 3 * * *"


def test_읽지_못하는_행은_트리거가_비고_백업_중인_행은_머리_정보가_있어야_있다() -> None:
    rows = {
        row.name: row
        for row in rows_of(
            [
                File("agent-os-backup-20261201T010000Z.tar", 1, None),
                File("agent-os-backup-20261202T010000Z.failed.json", 1, "not json"),
                File(
                    "agent-os-backup-20261203T010000Z.tar.partial",
                    1,
                    _manifest("2026-12-03T01:00:00Z"),
                ),
                File("agent-os-backup-20261204T010000Z.tar.partial", 1, None),
            ]
        )
    }
    for unreadable in ("agent-os-backup-20261201T010000Z", "agent-os-backup-20261202T010000Z"):
        assert rows[unreadable].trigger is None
        assert rows[unreadable].finished_at is None
    assert rows["agent-os-backup-20261203T010000Z"].trigger is not None
    assert rows["agent-os-backup-20261204T010000Z"].trigger is None
    for running in ("agent-os-backup-20261203T010000Z", "agent-os-backup-20261204T010000Z"):
        assert rows[running].finished_at is None


def _numbered(count: int) -> list[File]:
    return [
        File(
            f"agent-os-backup-202612{day:02d}T010000Z.tar",
            10 * day,
            _manifest(f"2026-12-{day:02d}T01:00:00Z"),
            _finished(f"2026-12-{day:02d}T01:00:05Z"),
        )
        for day in range(1, count + 1)
    ]


def test_쪽_나누기는_앞_쪽의_끝_행_다음부터_이어_받고_같은_행이_두_쪽에_걸리지_않는다() -> None:
    rows = rows_of(_numbered(7))
    first = page_of(rows, limit=3, after=None)
    second = page_of(rows, limit=3, after=cursor_of(first[-1]))
    third = page_of(rows, limit=3, after=cursor_of(second[-1]))
    assert [row.name for row in first + second + third] == [row.name for row in rows]
    assert [len(first), len(second), len(third)] == [3, 3, 1]


def test_커서가_가리키던_행이_지워져도_그_다음_행부터_이어진다() -> None:
    rows = rows_of(_numbered(5))
    cursor = cursor_of(rows[1])
    without = [row for row in rows if row.name != rows[1].name]
    assert [row.name for row in page_of(without, limit=10, after=cursor)] == [
        row.name for row in rows[2:]
    ]


def test_같은_초의_행_셋은_이름의_내림차순이고_쪽_나누기가_하나도_빠뜨리지_않는다() -> None:
    stem = "agent-os-backup-20261205T030000Z"
    started = "2026-12-05T03:00:00Z"
    files = [
        File(f"{stem}.tar", 1, _manifest(started), _finished(started)),
        File(f"{stem}-2.failed.json", 1, _record(started)),
        File(f"{stem}-3.failed.json", 1, _record(started)),
    ]
    rows = rows_of(files)
    assert [row.name for row in rows] == [f"{stem}-3", f"{stem}-2", stem]
    one = page_of(rows, limit=1, after=None)
    two = page_of(rows, limit=1, after=cursor_of(one[-1]))
    three = page_of(rows, limit=1, after=cursor_of(two[-1]))
    assert [one[0].name, two[0].name, three[0].name] == [f"{stem}-3", f"{stem}-2", stem]


def test_요약은_쪽과_상관없이_볼륨_전체의_행_수와_크기의_합이다() -> None:
    rows = rows_of(_numbered(4))
    summary = summary_of(rows, free_bytes=999)
    assert (summary.count, summary.total_bytes, summary.free_bytes) == (4, 10 + 20 + 30 + 40, 999)
    empty = summary_of([], free_bytes=5)
    assert (empty.count, empty.total_bytes, empty.free_bytes) == (0, 0, 5)


def test_지울_파일은_그_이름의_tar나_실패의_기록_하나이고_백업_중이면_지우지_않는다() -> None:
    tar = File(f"{NAME}.tar", 1, _manifest("2026-12-05T03:00:00Z"))
    failed = File(f"{NAME}-2.failed.json", 1, _record("2026-12-05T03:00:00Z"))
    running = File("agent-os-backup-20261206T030000Z.tar.partial", 1, None)
    files = [tar, failed, running]
    assert choose_to_delete(files, NAME) == ToDelete(f"{NAME}.tar")
    assert choose_to_delete(files, f"{NAME}-2") == ToDelete(f"{NAME}-2.failed.json")
    assert choose_to_delete(files, "agent-os-backup-20261206T030000Z") == "running"
    assert choose_to_delete(files, "agent-os-backup-20261207T030000Z") == "absent"
    assert choose_to_delete(files, f"{NAME}-3") == "absent"


def test_지울_파일을_고를_때_이름_꼴이_아닌_파일과_번호가_다른_이름은_보지_않는다() -> None:
    files = [File("notes.txt", 1, None), File(f"{NAME}-2.tar", 1, None)]
    assert choose_to_delete(files, NAME) == "absent"


def test_같은_이름에_백업_중인_파일과_tar가_함께_있으면_백업_중이_먼저다() -> None:
    files = [File(f"{NAME}.tar", 1, None), File(f"{NAME}.tar.partial", 1, None)]
    assert choose_to_delete(files, NAME) == "running"


def test_커서의_모양은_시작한_때와_이름_둘이다() -> None:
    row = rows_of([File(f"{NAME}.tar", 1, _manifest("2026-12-05T03:00:00Z"))])[0]
    cursor = cursor_of(row)
    assert cursor == BackupCursor(started_at=datetime(2026, 12, 5, 3, 0, 0, tzinfo=UTC), name=NAME)
