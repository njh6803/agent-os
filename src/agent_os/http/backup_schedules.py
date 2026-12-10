"""백업 예약의 규칙과 포트(ADR 0068 결정 "백업 예약", 명세 ops-backup-upgrade "예약과 cron"·
"관리 경로"·"층과 포트").

계정의 선례(`agent_os.http.accounts`)를 따른다. 판정의 규칙은 이 모듈의 함수가 갖고, 어댑터
(`agent_os.adapters.postgres.backup_schedules`)는 줄을 잠그고 읽고 적는 일만 한다. 어댑터는 이
모듈을 가져오지 못하므로 이 모듈이 선언한 포트(`ScheduleStore`)를 시그니처로 만족하고, 어긋남은
`main.py`의 조립 자리가 pyright로 잡는다.

이 모듈이 가진 규칙은 다음과 같다.

- cron 표현식 읽기: 칸이 다섯인지 먼저 센 뒤 cronsim에 넘긴다. cronsim은 여섯 칸을 받아 맨 앞을
  초로 읽기 때문이다. cronsim의 예외는 `ValueError`가 아니라 `CronSimError`다.
- 시간대: `zoneinfo`가 아는 이름만 받는다.
- 다음 때 세기: 그 시간대의 지금 시각(시간대를 붙인 값)을 cronsim에 넣어 센다. 서머타임에 두 번
  오는 때는 그날 한 번, 없는 때는 그날 뒤 시각에 한 번 돈다(프로브 `cron_library`).
- 제때 돌지 않은 예약: 켜진 예약의 다음 실행 시각이 지금보다 10분 넘게 지났다.
- 예약의 가장 최근 백업: 그 예약의 식별자를 트리거에 든 행 가운데 가장 앞의 것(행은 새 것이 앞이다).
- 경고(`warning_of`): 제때 돌지 않음, 가장 최근 예약 백업의 실패, 켜진 예약 없음, 예약 없음의 차례
  (ops-backup-upgrade 09).

시각은 모두 부르는 쪽이 `Clock`에서 읽어 넘긴 값이다. 이 모듈은 시스템 시계를 읽지 않는다.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from contextlib import AbstractAsyncContextManager
from datetime import UTC, datetime, timedelta
from functools import cache
from typing import Literal, Protocol
from uuid import UUID
from zoneinfo import ZoneInfo, available_timezones

from cronsim import CronSim, CronSimError

from agent_os.http.backups import BackupRow, ScheduleTrigger

CRON_FIELDS_MESSAGE = "다섯 칸이 아니다. 분 시 일 월 요일로 적는다."
CRON_UNREADABLE_MESSAGE = "읽을 수 없는 표현식이다. 분 시 일 월 요일로 적는다."
TIMEZONE_MESSAGE = "모르는 시간대다."

CRON_FIELD_COUNT = 5
# 끝없이 긴 글을 라이브러리에 넘기지 않으려는 상한이다. 분 칸에 0부터 59까지를 쉼표로 다 적은
# 표현식도 170자쯤이라, 읽을 수 있는 표현식이 걸리지 않게 넉넉히 둔다. 관리 경로의 본문 모델도
# 이 값으로 길이를 막는다
MAX_CRON_LENGTH = 200
KEEP_MIN = 1
KEEP_MAX = 100
PREVIEW_COUNT = 3
# 켜진 예약의 다음 실행 시각이 이만큼을 넘게 지나 있으면 제때 돌지 않은 것이다. 지켜보는 작업은
# 때가 되자마자 다음 실행 시각을 옮겨 적으므로, 그 시각이 그대로면 작업이 멈췄거나 막힌 것이다
MISSED_AFTER = timedelta(minutes=10)

type CronProblem = Literal["fields", "unreadable"]
type BackupWarning = Literal["missed", "latest_failed", "none_enabled", "no_schedules"]


# --- 표현식과 시간대 ---------------------------------------------------------------------------


def check_cron(expression: str) -> CronProblem | None:
    """표현식을 읽을 수 있는가(질의). 읽을 수 있으면 `None`이다.

    칸 수를 먼저 센다. `@daily` 같은 이름도 칸이 하나라 여기서 걸린다. cronsim이 거부한 것
    (`61 * * * *`, `0 3 * * 8`, `0 3 30 2 *`)은 읽을 수 없는 표현식이다.
    """
    if len(expression.split()) != CRON_FIELD_COUNT:
        return "fields"
    if len(expression) > MAX_CRON_LENGTH:
        return "unreadable"
    try:
        next(CronSim(expression, _PROBE_START))
    except (CronSimError, StopIteration):
        return "unreadable"
    return None


# 읽을 수 있는지만 보는 자리의 기준 시각이다. 어느 시각이든 읽을 수 있는지의 답은 같다
_PROBE_START = datetime(2026, 1, 1, tzinfo=ZoneInfo("UTC"))


@cache
def _known_zone_names() -> frozenset[str]:
    return frozenset(available_timezones())


def zone_of(name: str) -> ZoneInfo | None:
    """`zoneinfo`가 아는 이름이면 그 시간대, 아니면 `None`(질의)."""
    # 이름 목록에 있는 것만 파일로 연다. 윈도의 `zoneinfo`는 이름을 파일 이름으로 열어 `CON` 같은
    # 장치 이름에서 돌아오지 않고, `Asia\Seoul`·`utc`·`Asia/Seoul `처럼 리눅스는 받지 않는 꼴도
    # 받는다. 옮겨 간 서버에서 저장한 예약이 읽히지 않게 되므로 어느 서버에서든 같은 이름만 받는다
    if name not in _known_zone_names():
        return None
    try:
        return ZoneInfo(name)
    except (KeyError, ValueError, OSError):
        # 없는 이름은 `ZoneInfoNotFoundError`(`KeyError`의 자식), 꼴이 틀린 이름은 `ValueError`,
        # 폴더 이름은 `OSError`다
        return None


def violations_of(cron: str, timezone: str) -> list[tuple[str, str]]:
    """본문의 표현식과 시간대가 틀린 곳. `(칸, 글)`의 목록이고 틀린 것이 없으면 비었다(질의).

    칸은 계약의 위반 칸 이름(`body.cron`, `body.timezone`)이다. 보관 수의 범위는 본문의 형식
    검사가 보고 여기서 보지 않는다.
    """
    found: list[tuple[str, str]] = []
    match check_cron(cron):
        case "fields":
            found.append(("body.cron", CRON_FIELDS_MESSAGE))
        case "unreadable":
            found.append(("body.cron", CRON_UNREADABLE_MESSAGE))
        case None:
            pass
    if zone_of(timezone) is None:
        found.append(("body.timezone", TIMEZONE_MESSAGE))
    return found


def next_runs(cron: str, zone: ZoneInfo, after: datetime, count: int) -> list[datetime]:
    """`after`(시간대가 있는 시각) 뒤에 도는 다음 `count`개의 때를 그 시간대로(질의).

    표현식은 읽을 수 있다고 이미 확인했어야 한다. 읽을 수 없으면 `ValueError`다.

    가을에 시계가 되돌아 같은 시각이 두 번 오는 때의 둘째 번(`fold=1`) 시각에서 시작하면, cronsim이
    고정 시각의 표현식에 첫째 번을 돌려준다. 그것은 `after`보다 앞선 과거이므로 건너뛴다. 그날의
    실행은 첫째 번에 이미 지났다.
    """
    start = after.astimezone(zone)
    after_utc = after.astimezone(UTC)
    found: list[datetime] = []
    try:
        simulation = CronSim(cron, start)
        while len(found) < count:
            run = next(simulation)
            if run.astimezone(UTC) > after_utc:
                found.append(run)
    except (CronSimError, StopIteration) as error:
        raise ValueError("읽을 수 없는 표현식이다") from error
    return found


def next_after(cron: str, timezone: str, after: datetime) -> datetime:
    """`after` 뒤의 첫 때를 UTC로(질의). 표에 적는 값이다. 모르는 시간대나 읽을 수 없는 표현식이면
    `ValueError`다."""
    zone = zone_of(timezone)
    if zone is None:
        raise ValueError("모르는 시간대다")
    return next_runs(cron, zone, after, 1)[0].astimezone(UTC)


def missed_at(*, enabled: bool, next_run_at: datetime | None, now: datetime) -> datetime | None:
    """켜진 예약의 다음 실행 시각이 지금보다 10분 넘게 지났으면 그 시각, 아니면 `None`(질의)."""
    if not enabled or next_run_at is None:
        return None
    return next_run_at if now - next_run_at > MISSED_AFTER else None


# --- 그 예약의 가장 최근 백업 ---------------------------------------------------------------------


def last_of(schedule_id: UUID, rows: Iterable[BackupRow]) -> BackupRow | None:
    """그 예약의 식별자를 트리거에 든 가장 최근 행 하나(질의). 없으면 `None`.

    `rows`는 `rows_of`의 결과라 새 것이 앞이다. 만드는 중인 행도 센다. 식별자는 글로 견주어, 다른
    서버에서 옮겨 온 백업이 든 다른 꼴의 번호와 섞이지 않는다.
    """
    wanted = str(schedule_id)
    for row in rows:
        trigger = row.trigger
        if isinstance(trigger, ScheduleTrigger) and str(trigger.schedule_id) == wanted:
            return row
    return None


def expired_of(schedule_id: UUID, keep: int, rows: Iterable[BackupRow]) -> list[str]:
    """그 예약이 만든 성공한 백업 가운데 보관 수를 넘는 것의 이름. 새 것이 앞이다(질의).

    센 것은 트리거에 그 예약의 식별자가 든 성공한 행뿐이다. 실패의 기록, 만드는 중인 행, 읽지
    못하는 행, '지금 백업'과 명령이 만든 백업, 다른 예약의 백업은 세지도 고르지도 않는다. 보관 수가
    1이어도 실패의 기록이 성공한 백업을 밀어내지 못하게 하려는 것이다. 차례는 입력의 순서가 아니라
    시작한 때(같으면 이름)이고, 식별자는 `last_of`처럼 글로 견준다. 넘는 것은 오래된 쪽이다.
    """
    wanted = str(schedule_id)
    own = [
        row
        for row in rows
        if row.status == "success"
        and isinstance(row.trigger, ScheduleTrigger)
        and str(row.trigger.schedule_id) == wanted
    ]
    own.sort(key=lambda row: (row.started_at, row.name), reverse=True)
    return [row.name for row in own[keep:]]


# --- 경고 -------------------------------------------------------------------------------------


def _latest_scheduled(schedule_ids: frozenset[str], rows: Iterable[BackupRow]) -> BackupRow | None:
    """지금 예약 표에 있는 예약이 만든 백업과 실패의 기록 가운데 시작한 때가 가장 늦은 것(질의).

    백업 중인 행은 세지 않는다. 같은 때는 이름이 뒤인 것이다(`rows_of`의 정렬과 같은 키).
    """
    latest: BackupRow | None = None
    for row in rows:
        trigger = row.trigger
        if row.status == "running" or not isinstance(trigger, ScheduleTrigger):
            continue
        if str(trigger.schedule_id) not in schedule_ids:
            continue
        if latest is None or (row.started_at, row.name) > (latest.started_at, latest.name):
            latest = row
    return latest


def warning_of(
    schedules: Sequence[ScheduleRow], rows: Iterable[BackupRow], now: datetime
) -> BackupWarning | None:
    """'백업' 메뉴 옆의 경고 하나(질의). 여럿이 겹치면 차례의 앞 것 하나이고, 없으면 `None`이다.

    차례는 1 `missed`(제때 돌지 않은 켜진 예약), 2 `latest_failed`(가장 최근의 예약 백업이
    실패), 3 `none_enabled`(예약은 있지만 켜진 것이 없다), 4 `no_schedules`(예약이 없다)다. 2는
    지금 표에 있는 예약의 백업만 세므로, 예약을 모두 지우면 지운 예약의 마지막 백업이 실패였어도
    4다. 다른 서버에서 옮겨 온 백업도 그 예약 번호가 이 서버의 표에 없어 세지 않는다.
    """
    if not schedules:
        return "no_schedules"
    if any(
        missed_at(enabled=row.enabled, next_run_at=row.next_run_at, now=now) is not None
        for row in schedules
    ):
        return "missed"
    latest = _latest_scheduled(frozenset(str(row.id) for row in schedules), rows)
    if latest is not None and latest.status == "failed":
        return "latest_failed"
    if not any(row.enabled for row in schedules):
        return "none_enabled"
    return None


# --- 포트 -------------------------------------------------------------------------------------


class ScheduleRow(Protocol):
    """예약의 줄 하나. 읽기 전용이다. 꺼진 예약의 `next_run_at`은 비었다."""

    @property
    def id(self) -> UUID: ...

    @property
    def cron(self) -> str: ...

    @property
    def timezone(self) -> str: ...

    @property
    def keep(self) -> int: ...

    @property
    def enabled(self) -> bool: ...

    @property
    def next_run_at(self) -> datetime | None: ...

    @property
    def created_at(self) -> datetime: ...

    @property
    def updated_at(self) -> datetime: ...


class NewSchedule(Protocol):
    """넣을 예약. 켜진 채 서므로 켜짐 칸은 없다. 시각은 부르는 쪽이 시계에서 읽어 넘긴다."""

    @property
    def id(self) -> UUID: ...

    @property
    def cron(self) -> str: ...

    @property
    def timezone(self) -> str: ...

    @property
    def keep(self) -> int: ...

    @property
    def next_run_at(self) -> datetime | None: ...

    @property
    def created_at(self) -> datetime: ...


class ScheduleWork(Protocol):
    """트랜잭션 하나 안의 읽기와 쓰기. 어댑터는 줄을 잠그고 읽고 적는 일만 한다."""

    async def list_all(self) -> Sequence[ScheduleRow]:
        """모든 예약을 만든 차례로."""
        ...

    async def lock(self, schedule_id: UUID) -> ScheduleRow | None:
        """그 예약의 줄을 잠그고 읽는다. 없으면 `None`."""
        ...

    async def add(self, schedule: NewSchedule) -> None:
        """켜진 예약 하나를 넣는다."""
        ...

    async def update(
        self,
        schedule_id: UUID,
        *,
        cron: str,
        timezone: str,
        keep: int,
        enabled: bool,
        next_run_at: datetime | None,
        at: datetime,
    ) -> None:
        """그 예약의 바꿀 수 있는 칸을 모두 적는다. 줄은 `lock`으로 잠근 뒤여야 한다."""
        ...

    async def delete(self, schedule_id: UUID) -> None:
        """그 예약을 지운다. 그 예약이 만든 백업은 백업 볼륨에 남는다."""
        ...

    async def advance(self, seen: ScheduleRow, *, next_run_at: datetime) -> bool:
        """때가 된 예약의 다음 실행을 옮겨 적는다. 옮겼으면 참이다.

        그 예약이 지금도 켜져 있고 읽었던 그대로(`seen`의 다음 실행과 표현식과 시간대와 보관 수)일
        때만 옮긴다. 읽은 뒤 꺼졌거나 지워졌거나 고쳐졌으면 아무것도 바꾸지 않고 거짓이다. 다음
        실행이 같아도 보관 수나 표현식을 고쳤으면 거짓이라, 옛 값으로 백업을 띄우거나 보관 수를
        넘는 백업을 지우지 않는다. 그 조건은 줄을 적는 문장 하나가 갖는다. 줄을 먼저 잠그지 않으므로
        지켜보는 작업이 사람의 고치기를 기다리지 않는다. `updated_at`은 바꾸지 않는다. 사람이 고친
        때가 아니기 때문이다.
        """
        ...


class ScheduleStore(Protocol):
    """예약 표를 읽고 쓰는 포트. 어댑터는 상속하지 않고 시그니처로 만족한다."""

    def transaction(self) -> AbstractAsyncContextManager[ScheduleWork]:
        """트랜잭션 하나를 연다. 블록을 정상으로 나오면 적고, 예외로 나오면 되돌린다."""
        ...
