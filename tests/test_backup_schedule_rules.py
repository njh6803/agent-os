"""백업 예약의 규칙(`agent_os.http.backup_schedules`)을 직접 본다.

cron 표현식과 시간대를 읽고 다음 때를 세는 것, 제때 돌지 않은 예약을 가르는 것, 예약의 가장 최근
백업을 고르는 것이다. 서울과 뉴욕의 서머타임 사례는 프로브 `cron_library`의 사례를 옮겼다
(`.scratch/ops-backup-upgrade/probes/cron_library/`). 포트도 파일도 시계도 쓰지 않는 순수 함수의
시험이다.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from uuid import UUID
from zoneinfo import ZoneInfo

import pytest

from agent_os.http.backup_schedules import (
    CRON_FIELDS_MESSAGE,
    CRON_UNREADABLE_MESSAGE,
    TIMEZONE_MESSAGE,
    check_cron,
    expired_of,
    last_of,
    missed_at,
    next_runs,
    violations_of,
    zone_of,
)
from agent_os.http.backups import BackupRow, CommandTrigger, NowTrigger, ScheduleTrigger

SEOUL = ZoneInfo("Asia/Seoul")
NEW_YORK = ZoneInfo("America/New_York")
SCHEDULE = UUID("11111111-1111-4111-8111-111111111111")
OTHER = UUID("22222222-2222-4222-8222-222222222222")


def _iso(moments: list[datetime]) -> list[str]:
    return [moment.isoformat() for moment in moments]


# --- 표현식
# ----------------------------------------------------------------------------------------


@pytest.mark.parametrize("expression", ["0 3 * * *", "*/15 * * * *", "0 3 1 * 1", "0 0 29 2 *"])
def test_다섯_칸의_읽을_수_있는_표현식은_문제가_없다(expression: str) -> None:
    assert check_cron(expression) is None


@pytest.mark.parametrize("expression", ["0 0 3 * * *", "@daily", "", "0 3 * *", "* * * * * * *"])
def test_칸이_다섯이_아니면_칸_수의_문제다(expression: str) -> None:
    """cronsim은 여섯 칸을 받아 맨 앞을 초로 읽으므로 넘기기 전에 칸을 센다. `@daily`도 칸이
    하나다."""
    assert check_cron(expression) == "fields"


@pytest.mark.parametrize("expression", ["61 * * * *", "0 3 * * 8", "0 3 30 2 *", "a b c d e"])
def test_cronsim이_거부한_표현식은_읽을_수_없는_문제다(expression: str) -> None:
    assert check_cron(expression) == "unreadable"


def test_너무_긴_표현식은_읽을_수_없는_문제다() -> None:
    assert check_cron("1 1 1 1 1" + " " * 400) == "unreadable"
    assert check_cron(",".join(["1"] * 300) + " * * * *") == "unreadable"


# --- 시간대
# ----------------------------------------------------------------------------------------


def test_아는_시간대는_읽고_모르는_이름은_없음이다() -> None:
    assert zone_of("Asia/Seoul") == SEOUL
    # `Asia\Seoul`은 윈도의 `zoneinfo`만 받는 꼴이라 어느 서버에서든 같게 거절한다
    for name in (
        "Mars/Base",
        "",
        "../etc/passwd",
        "Asia/Seoul\n",
        "a\x00b",
        "Asia/",
        "Asia\\Seoul",
    ):
        assert zone_of(name) is None, repr(name)


def test_윈도의_장치_이름과_대소문자와_공백만_다른_이름도_모르는_이름이다() -> None:
    # 윈도의 `zoneinfo`는 `CON`을 장치 파일로 열어 호출이 돌아오지 않았고(이 PC에서 15초 제한에
    # 걸렸다), `utc`와 `Asia/Seoul `은 파일 이름의 대소문자와 끝 공백을 무시해 받았다. 리눅스로
    # 옮기면 읽히지 않는 이름이라, 이름 목록에 있는 것만 받는다
    for name in ("CON", "COM1", "Asia/CON", "utc", "Asia/Seoul "):
        assert zone_of(name) is None, repr(name)
    assert zone_of("UTC") == ZoneInfo("UTC")
    assert zone_of("Etc/GMT-14") == ZoneInfo("Etc/GMT-14")


def test_위반은_칸_이름과_글로_돌아오고_둘_다_틀리면_둘이다() -> None:
    assert violations_of("0 3 * * *", "Asia/Seoul") == []
    assert violations_of("0 0 3 * * *", "Asia/Seoul") == [("body.cron", CRON_FIELDS_MESSAGE)]
    assert violations_of("61 * * * *", "Asia/Seoul") == [("body.cron", CRON_UNREADABLE_MESSAGE)]
    assert violations_of("0 3 * * *", "Mars/Base") == [("body.timezone", TIMEZONE_MESSAGE)]
    assert violations_of("@daily", "Mars/Base") == [
        ("body.cron", CRON_FIELDS_MESSAGE),
        ("body.timezone", TIMEZONE_MESSAGE),
    ]


def test_위반의_글은_명세가_정한_글이다() -> None:
    assert CRON_FIELDS_MESSAGE == "다섯 칸이 아니다. 분 시 일 월 요일로 적는다."
    assert CRON_UNREADABLE_MESSAGE == "읽을 수 없는 표현식이다. 분 시 일 월 요일로 적는다."
    assert TIMEZONE_MESSAGE == "모르는 시간대다."


# --- 다음 때
# ---------------------------------------------------------------------------------------


def test_다음_세_때는_그_시간대의_지금_뒤에서_센다() -> None:
    after = datetime(2026, 12, 9, 12, 0, tzinfo=UTC)  # 서울은 21:00
    runs = next_runs("30 4 * * *", SEOUL, after, 3)
    assert _iso(runs) == [
        "2026-12-10T04:30:00+09:00",
        "2026-12-11T04:30:00+09:00",
        "2026-12-12T04:30:00+09:00",
    ]


def test_지금과_같은_때는_세지_않고_그_다음이다() -> None:
    after = datetime(2026, 12, 9, 4, 30, tzinfo=SEOUL)
    assert _iso(next_runs("30 4 * * *", SEOUL, after, 1)) == ["2026-12-10T04:30:00+09:00"]


def test_뉴욕의_가을에_두_번_오는_0130은_그날_한_번만_돈다() -> None:
    after = datetime(2026, 10, 30, 12, 0, tzinfo=NEW_YORK)
    runs = next_runs("30 1 * * *", NEW_YORK, after, 3)
    days = [(run.astimezone(NEW_YORK).month, run.astimezone(NEW_YORK).day) for run in runs]
    assert days == [(10, 31), (11, 1), (11, 2)]
    assert all(run.astimezone(NEW_YORK).strftime("%H:%M") == "01:30" for run in runs)


def test_뉴욕의_가을에_두_번째_0120에서_세면_이미_지난_첫째_0130이_아니라_다음날이다() -> None:
    # 2026-11-01 06:20Z는 시계가 되돌아 두 번째로 온 01:20(EST)이다. 첫째 01:30(EDT)은 05:30Z에
    # 이미 지났다
    after = datetime(2026, 11, 1, 6, 20, tzinfo=UTC)
    runs = next_runs("30 1 * * *", NEW_YORK, after, 3)
    assert all(run.astimezone(UTC) > after for run in runs)
    assert [run.astimezone(NEW_YORK).strftime("%m-%d %H:%M") for run in runs] == [
        "11-02 01:30",
        "11-03 01:30",
        "11-04 01:30",
    ]


def test_뉴욕의_가을_두_번째_시각에서도_주기_표현식은_가까운_다음_때를_준다() -> None:
    after = datetime(2026, 11, 1, 6, 20, tzinfo=UTC)
    runs = next_runs("*/15 * * * *", NEW_YORK, after, 2)
    assert [run.astimezone(UTC).strftime("%H:%M") for run in runs] == ["06:30", "06:45"]


def test_뉴욕의_봄에_없는_0230은_그날_03시대에_한_번_돈다() -> None:
    after = datetime(2026, 3, 6, 12, 0, tzinfo=NEW_YORK)
    runs = next_runs("30 2 * * *", NEW_YORK, after, 3)
    local = [run.astimezone(NEW_YORK) for run in runs]
    assert [(moment.month, moment.day) for moment in local] == [(3, 7), (3, 8), (3, 9)]
    assert [moment.hour for moment in local] == [2, 3, 2]


def test_31일_예약은_31일이_없는_달을_건너뛴다() -> None:
    after = datetime(2026, 12, 9, 0, 0, tzinfo=SEOUL)
    runs = next_runs("0 3 31 * *", SEOUL, after, 3)
    assert [(run.month, run.day) for run in runs] == [(12, 31), (1, 31), (3, 31)]


def test_다음_때는_시간대를_붙인_값이다() -> None:
    after = datetime(2026, 12, 9, 12, 0, tzinfo=UTC)
    for run in next_runs("0 3 * * *", SEOUL, after, 3):
        assert run.tzinfo is not None
        assert run.utcoffset() == timedelta(hours=9)


# --- 제때 돌지 않은 예약
# ---------------------------------------------------------------------------


def test_다음_실행이_10분_넘게_지났으면_그_시각이_제때_돌지_않은_때다() -> None:
    due = datetime(2026, 12, 9, 4, 30, tzinfo=UTC)
    assert missed_at(enabled=True, next_run_at=due, now=due) is None
    assert missed_at(enabled=True, next_run_at=due, now=due + timedelta(minutes=10)) is None
    late = due + timedelta(minutes=10, seconds=1)
    assert missed_at(enabled=True, next_run_at=due, now=late) == due


def test_아직_오지_않은_때와_꺼진_예약과_다음_실행이_없는_예약은_대상이_아니다() -> None:
    due = datetime(2026, 12, 9, 4, 30, tzinfo=UTC)
    long_after = due + timedelta(days=3)
    assert missed_at(enabled=True, next_run_at=due, now=due - timedelta(hours=1)) is None
    assert missed_at(enabled=False, next_run_at=due, now=long_after) is None
    assert missed_at(enabled=True, next_run_at=None, now=long_after) is None


# --- 그 예약의 가장 최근 백업
# ----------------------------------------------------------------------


def _row(
    name: str,
    started: str,
    trigger: CommandTrigger | NowTrigger | ScheduleTrigger | None,
    status: str = "success",
) -> BackupRow:
    started_at = datetime.fromisoformat(started)
    return BackupRow(
        name=name,
        started_at=started_at,
        size=10,
        status="failed" if status == "failed" else "running" if status == "running" else "success",
        product_version=None,
        reason="디스크에 자리가 없다." if status == "failed" else None,
        finished_at=None if status == "running" else started_at + timedelta(seconds=20),
        trigger=trigger,
    )


def _by(schedule: UUID) -> ScheduleTrigger:
    return ScheduleTrigger(
        kind="schedule",
        schedule_id=str(schedule),
        cron="0 3 * * *",
        timezone="UTC",
        scheduled_for="2026-12-01T03:00:00Z",
    )


def test_그_예약의_식별자를_트리거에_든_가장_최근_행을_고른다() -> None:
    rows = [
        _row("c", "2026-12-04T03:00:00+00:00", _by(OTHER)),
        _row("b", "2026-12-03T03:00:00+00:00", _by(SCHEDULE), status="failed"),
        _row("a", "2026-12-02T03:00:00+00:00", _by(SCHEDULE)),
    ]
    chosen = last_of(SCHEDULE, rows)
    assert chosen is not None
    assert chosen.name == "b"
    assert chosen.status == "failed"


def test_지금_백업과_서버_명령과_트리거를_읽지_못한_행은_예약의_것이_아니다() -> None:
    rows = [
        _row("now", "2026-12-04T03:00:00+00:00", NowTrigger(kind="now")),
        _row("cmd", "2026-12-03T03:00:00+00:00", CommandTrigger(kind="command")),
        _row("none", "2026-12-02T03:00:00+00:00", None, status="failed"),
    ]
    assert last_of(SCHEDULE, rows) is None


def test_만드는_중인_행도_그_예약의_가장_최근_행이다() -> None:
    rows = [
        _row("running", "2026-12-05T03:00:00+00:00", _by(SCHEDULE), status="running"),
        _row("done", "2026-12-04T03:00:00+00:00", _by(SCHEDULE)),
    ]
    chosen = last_of(SCHEDULE, rows)
    assert chosen is not None
    assert chosen.name == "running"
    assert chosen.finished_at is None


def test_옮겨_온_백업의_예약_번호가_숫자여도_글로_견주어_이_서버의_예약과_섞이지_않는다() -> None:
    foreign = ScheduleTrigger(
        kind="schedule",
        schedule_id=7,
        cron="0 3 * * *",
        timezone="UTC",
        scheduled_for="2026-12-01T03:00:00Z",
    )
    assert last_of(SCHEDULE, [_row("x", "2026-12-04T03:00:00+00:00", foreign)]) is None


# --- 보관 수를 넘는 백업
# ---------------------------------------------------------------------------


def test_보관_수를_넘는_그_예약의_성공한_백업만_오래된_것부터_고른다() -> None:
    rows = [
        _row("e", "2026-12-05T03:00:00+00:00", _by(SCHEDULE)),
        _row("d", "2026-12-04T03:00:00+00:00", _by(SCHEDULE)),
        _row("c", "2026-12-03T03:00:00+00:00", _by(SCHEDULE)),
        _row("b", "2026-12-02T03:00:00+00:00", _by(SCHEDULE)),
        _row("a", "2026-12-01T03:00:00+00:00", _by(SCHEDULE)),
    ]
    assert expired_of(SCHEDULE, 2, rows) == ["c", "b", "a"]


def test_보관_수_안이면_고를_것이_없다() -> None:
    rows = [
        _row("b", "2026-12-02T03:00:00+00:00", _by(SCHEDULE)),
        _row("a", "2026-12-01T03:00:00+00:00", _by(SCHEDULE)),
    ]
    assert expired_of(SCHEDULE, 2, rows) == []
    assert expired_of(SCHEDULE, 8, rows) == []


def test_실패의_기록과_백업_중인_행과_다른_출처의_것은_세지도_고르지도_않는다() -> None:
    rows = [
        _row("failed", "2026-12-08T03:00:00+00:00", _by(SCHEDULE), status="failed"),
        _row("running", "2026-12-07T03:00:00+00:00", _by(SCHEDULE), status="running"),
        _row("now", "2026-12-06T03:00:00+00:00", NowTrigger(kind="now")),
        _row("cmd", "2026-12-05T03:00:00+00:00", CommandTrigger(kind="command")),
        _row("other", "2026-12-04T03:00:00+00:00", _by(OTHER)),
        _row("unreadable", "2026-12-03T03:00:00+00:00", None),
        _row("own-new", "2026-12-02T03:00:00+00:00", _by(SCHEDULE)),
        _row("own-old", "2026-12-01T03:00:00+00:00", _by(SCHEDULE)),
    ]
    # 보관 수가 1이어도 실패의 기록이 성공한 백업을 밀어내지 못한다
    assert expired_of(SCHEDULE, 1, rows) == ["own-old"]


def test_차례는_입력의_순서가_아니라_시작한_때다() -> None:
    rows = [
        _row("a", "2026-12-01T03:00:00+00:00", _by(SCHEDULE)),
        _row("c", "2026-12-03T03:00:00+00:00", _by(SCHEDULE)),
        _row("b", "2026-12-02T03:00:00+00:00", _by(SCHEDULE)),
    ]
    assert expired_of(SCHEDULE, 1, rows) == ["b", "a"]


def test_옮겨_온_백업의_숫자_예약_번호는_이_서버의_예약의_것으로_세지_않는다() -> None:
    foreign = ScheduleTrigger(
        kind="schedule",
        schedule_id=7,
        cron="0 3 * * *",
        timezone="UTC",
        scheduled_for="2026-12-01T03:00:00Z",
    )
    rows = [
        _row("own", "2026-12-02T03:00:00+00:00", _by(SCHEDULE)),
        _row("foreign", "2026-12-01T03:00:00+00:00", foreign),
    ]
    assert expired_of(SCHEDULE, 1, rows) == []
