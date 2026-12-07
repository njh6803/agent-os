"""위젯 쪽 백업의 순수한 규칙(`widget_admin.backups`)을 파일도 도구도 없이 잰다.

이름 가리기, 머리 정보와 실패의 기록 읽기, 실패의 글, 목록의 행 정렬, `--keep`이 지울 것 고르기,
도구가 낸 오류 글 찍기다. 파일과 잠금과 도구를 붙인 동작은 `test_backup_command.py`가 실제
데이터베이스와 폴더로 잰다. Agent OS 쪽 `tests/test_backup_rules.py`와 같은 사례를 위젯 쪽
이름으로 둔다(두 패키지는 서로 가져오지 않아 규칙이 따로 있다. ADR 0064).
"""

from __future__ import annotations

import io
import itertools
import json
import re
from datetime import UTC, datetime

import pytest
from tests.widget_admin.support import SECRET

from widget_admin.backup_command import write_tool_error
from widget_admin.backups import (
    BACKUP_NAME_PATTERN,
    UNREADABLE_RECORD_REASON,
    UNREADABLE_TAR_REASON,
    FailedStep,
    classify,
    failure_reason,
    failure_stems,
    name_time,
    prunable,
    read_failure,
    read_manifest,
    rows_of,
)
from widget_admin.backups import StoredFile as File
from widget_admin.database import parse_database_url

NAME = "widget-backup-20261205T030000Z"


def _manifest(started: str, version: str = "1.2.3", kind: str = "command") -> str:
    return json.dumps(
        {
            "format": 1,
            "side": "widget",
            "product_version": version,
            "schema_revision": "0001",
            "contents": ["manifest.json", "database.pgdump", "finished.json"],
            "started_at": started,
            "trigger": {"kind": kind},
        }
    )


def _record(started: str, reason: str = "디스크에 자리가 없다.", kind: str = "command") -> str:
    return json.dumps(
        {
            "format": 1,
            "side": "widget",
            "started_at": started,
            "finished_at": started,
            "trigger": {"kind": kind},
            "reason": reason,
        }
    )


@pytest.mark.parametrize("name", [NAME, f"{NAME}-2", f"{NAME}-10"])
def test_이름_패턴은_번호가_붙은_이름도_받는다(name: str) -> None:
    assert re.fullmatch(BACKUP_NAME_PATTERN, name)


@pytest.mark.parametrize(
    "name",
    [
        "widget-backup-bad",
        f"{NAME}-0",
        f"{NAME}-01",
        f"{NAME}-",
        f"x{NAME}",
        f"{NAME}\n",
        "widget-backup-20261205T03000Z",
        "agent-os-backup-20261205T030000Z",
    ],
)
def test_이름_패턴은_꼴이_다른_이름과_다른_쪽의_이름을_거른다(name: str) -> None:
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
        "widget-backup-bad.tar",
        "widget-backup-20261345T010000Z.tar",
        "widget-backup-20261205T250000Z.failed.json",
        "agent-os-backup-20261205T030000Z.tar",
    ],
)
def test_이름_꼴이_아니거나_날짜가_아니거나_다른_쪽의_것이면_백업이_아니다(filename: str) -> None:
    assert classify(filename) is None


def test_이름의_시각은_UTC이고_날짜가_아니면_없다() -> None:
    assert name_time(NAME) == datetime(2026, 12, 5, 3, 0, 0, tzinfo=UTC)
    assert name_time("widget-backup-20261301T000000Z") is None


def test_실패의_기록_이름_후보는_맨_이름_다음에_번호가_이어진다() -> None:
    assert list(itertools.islice(failure_stems(NAME), 4)) == [
        NAME,
        f"{NAME}-2",
        f"{NAME}-3",
        f"{NAME}-4",
    ]


def test_모르는_트리거나_형식이나_쪽이면_기록과_머리_정보를_읽지_못한다() -> None:
    assert read_failure(_record("2026-12-05T03:00:00Z")) is not None
    assert read_failure(_record("2026-12-05T03:00:00Z", kind="future")) is None
    assert read_failure(_record("2026-12-05T03:00:00Z").replace("widget", "agent-os")) is None
    assert read_failure("not json") is None
    assert read_failure(None) is None
    assert read_manifest(_manifest("2026-12-05T03:00:00Z")) is not None
    assert read_manifest(_manifest("2026-12-05T03:00:00Z", kind="now")) is not None
    assert (
        read_manifest(_manifest("2026-12-05T03:00:00Z").replace('"format": 1', '"format": 2'))
        is None
    )
    assert (
        read_manifest(_manifest("2026-12-05T03:00:00Z").replace('"widget"', '"agent-os"')) is None
    )
    assert read_manifest("{}") is None
    assert read_manifest(None) is None


@pytest.mark.parametrize(
    ("step", "code", "expected"),
    [
        ("database", 1, "데이터베이스를 내보내지 못했다(종료 코드 1)."),
        ("database", None, "데이터베이스를 내보내지 못했다."),
        ("disk", None, "디스크에 자리가 없다."),
        ("exists", None, "같은 이름의 백업이 이미 있다."),
    ],
)
def test_실패의_글은_단계마다_고정이고_도구의_글을_싣지_않는다(
    step: FailedStep, code: int | None, expected: str
) -> None:
    assert failure_reason(step, code) == expected


def test_도구의_오류_글은_마지막_스무_줄만_표준_에러에_들여써_찍는다() -> None:
    stderr = io.StringIO()
    write_tool_error(stderr, "\n".join(f"줄 {number}" for number in range(1, 31)))
    assert stderr.getvalue().splitlines() == [f"  줄 {number}" for number in range(11, 31)]
    short = io.StringIO()
    write_tool_error(short, "pg_dump: 접속하지 못했다\n")
    assert short.getvalue() == "  pg_dump: 접속하지 못했다\n"
    empty = io.StringIO()
    write_tool_error(empty, "")
    assert empty.getvalue() == ""


def test_목록은_새_것이_앞이고_같은_때는_이름_차례로_정렬한다() -> None:
    files = [
        File("widget-backup-20261203T010000Z.tar", 10, _manifest("2026-12-03T01:00:00Z")),
        File("widget-backup-20261205T010000Z.tar", 30, _manifest("2026-12-05T01:00:00Z")),
        File("widget-backup-20261204T010000Z.tar.partial", 5, None),
        File("widget-backup-20261205T010000Z-2.failed.json", 7, _record("2026-12-05T01:00:00Z")),
        File("notes.txt", 1, None),
    ]
    rows = rows_of(files)
    assert [row.name for row in rows] == [
        "widget-backup-20261205T010000Z-2",
        "widget-backup-20261205T010000Z",
        "widget-backup-20261204T010000Z",
        "widget-backup-20261203T010000Z",
    ]
    assert [row.status for row in rows] == ["failed", "success", "running", "success"]
    assert rows[1].product_version == "1.2.3"
    assert rows[0].reason == "디스크에 자리가 없다."


def test_시간대가_없는_시각은_읽지_못한_기록이라_목록이_깨지지_않는다() -> None:
    files = [
        File("widget-backup-20261205T030000Z.tar", 1, _manifest("2026-12-05T03:00:00")),
        File("widget-backup-20261204T030000Z.tar", 1, _manifest("2026-12-04T03:00:00Z")),
        File("widget-backup-20261203T030000Z.failed.json", 1, _record("2026-12-03T03:00:00")),
    ]
    rows = rows_of(files)
    assert [(row.name, row.status) for row in rows] == [
        ("widget-backup-20261205T030000Z", "failed"),
        ("widget-backup-20261204T030000Z", "success"),
        ("widget-backup-20261203T030000Z", "failed"),
    ]
    assert rows[0].reason == UNREADABLE_TAR_REASON
    assert rows[2].reason == UNREADABLE_RECORD_REASON


def test_읽지_못하는_것은_목록을_깨지_않고_실패한_행이_된다() -> None:
    rows = rows_of(
        [
            File("widget-backup-20261202T010000Z.tar", 1, None),
            File("widget-backup-20261201T010000Z.failed.json", 1, "not json"),
        ]
    )
    assert [(row.status, row.reason) for row in rows] == [
        ("failed", UNREADABLE_TAR_REASON),
        ("failed", UNREADABLE_RECORD_REASON),
    ]
    assert rows[0].started_at == datetime(2026, 12, 2, 1, 0, 0, tzinfo=UTC)


def _tar(day: int, kind: str = "command", *, head: str | None = "") -> File:
    started = f"2026-12-{day:02d}T01:00:00Z"
    text = _manifest(started, kind=kind) if head == "" else head
    return File(f"widget-backup-202612{day:02d}T010000Z.tar", 1, text)


def test_지울_것은_서버_명령이_만든_성공한_백업_가운데_오래된_것이다() -> None:
    files = [
        _tar(1),
        _tar(2),
        _tar(3),
        _tar(4),
        _tar(5, kind="now"),  # 서버 명령이 만든 것이 아니다
        _tar(6, head=None),  # 머리 정보를 읽지 못한다
        File("widget-backup-20261207T010000Z.failed.json", 1, _record("2026-12-07T01:00:00Z")),
        File("widget-backup-20261208T010000Z.tar.partial", 1, None),
    ]
    names = prunable(rows_of(files), keep=2)
    assert names == [
        "widget-backup-20261202T010000Z",
        "widget-backup-20261201T010000Z",
    ], f"지울 것: {names}"
    assert prunable(rows_of(files), keep=4) == []
    assert prunable(rows_of(files), keep=10) == []


def test_지울_것을_고를_때_시작한_때는_이름이_아니라_머리_정보의_것이다() -> None:
    older_name_newer_start = File(
        "widget-backup-20261201T010000Z.tar", 1, _manifest("2026-12-09T01:00:00Z")
    )
    newer_name_older_start = File(
        "widget-backup-20261205T010000Z.tar", 1, _manifest("2026-12-02T01:00:00Z")
    )
    names = prunable(rows_of([older_name_newer_start, newer_name_older_start]), keep=1)
    assert names == ["widget-backup-20261205T010000Z"]


def test_연결_문자열의_조각이_호스트_포트_계정_데이터베이스_비밀번호로_나뉜다() -> None:
    url = parse_database_url(f"postgresql://acct:{SECRET}@db.example:6543/mydb")
    assert url is not None
    parts = url.parts()
    assert (parts.host, parts.port, parts.user, parts.database, parts.password) == (
        "db.example",
        6543,
        "acct",
        "mydb",
        SECRET,
    )
    assert SECRET not in repr(parts)
    default = parse_database_url("postgresql://acct:pw@db.example/mydb")
    assert default is not None
    assert default.parts().port == 5432
