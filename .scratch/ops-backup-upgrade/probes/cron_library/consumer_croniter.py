"""croniter 를 쓰는 소비 지점. 서버가 예약의 다음 실행 시각을 낼 때 쓸 모양 그대로다.

표현식을 읽고, 시간대가 붙은 `datetime` 에서 다음 시각 `count` 개를 얻고, 잘못된 표현식을
라이브러리의 예외로 갈라 `BadSchedule` 로 올린다. `probe.py` 가 이 파일을 점 없는 임시 폴더로 옮겨
저장소의 pyright (strict)로 보고, `run_cases.py` 가 같은 파일로 동작을 잰다. 다섯 칸인지 따로 보지
않는다. 라이브러리가 무엇을 받아들이는지를 재려는 것이다. `CroniterError` 는 표현식
오류(`CroniterBadCronError`)와 다음 시각을 찾지 못한 것(`CroniterBadDateError`)의 부모다(croniter
7.0.0 의 `croniter/croniter.py` 를 읽었다).
"""

from __future__ import annotations

from datetime import datetime

from croniter import CroniterError, croniter


class BadSchedule(Exception):
    """잘못된 예약. `kind` 는 라이브러리가 낸 예외의 이름, `detail` 은 그 문구다."""

    def __init__(self, kind: str, detail: str) -> None:
        super().__init__(f"{kind}: {detail}")
        self.kind = kind
        self.detail = detail


def next_runs(expression: str, start: datetime, count: int) -> list[datetime]:
    """`start` 뒤의 실행 시각 `count` 개. 표현식이 잘못이면 `BadSchedule`."""
    try:
        schedule = croniter(expression, start)
        return [schedule.get_next(datetime) for _ in range(count)]
    except CroniterError as error:
        raise BadSchedule(type(error).__name__, str(error)) from error
