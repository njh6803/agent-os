"""평가의 요약 숫자(명세 answer-eval "셈"). 숫자는 자리의 결과, 곧 자리마다 마지막으로 끝난 시도에서
센다. 시도를 따로 보는 것이 있다. 토큰과 호출 수와 걸린 시간은 모든 시도를 더하고, 처음 실패한 수는
첫 시도를, 다시 돌린 수는 둘째부터의 시도를 세며, 남은 때는 끝난 시도 전부의 평균에서 어림한다."""

from __future__ import annotations

import enum
from collections.abc import Sequence
from dataclasses import dataclass

from agent_os.evaluation.content import EvaluationItem, ReadingRule
from agent_os.evaluation.reading import AttemptReading
from agent_os.evaluation.slots import results_by_slot
from agent_os.evaluation.source_lines import recognizable
from agent_os.evaluation.store import StoredAttempt

# 0회부터 세어 줄이 열을 넘으면 10회부터를 한 줄로 묶는다
_MANY_SEARCHES = 10


class CheckOutcome(enum.Enum):
    """코드가 하는 검사의 결과. `NOT_COUNTED`는 분모에 넣지 않는다."""

    PASSED = "passed"
    FAILED = "failed"
    NOT_COUNTED = "not_counted"


@dataclass(frozen=True)
class Ratio:
    numerator: int
    denominator: int


@dataclass(frozen=True)
class SearchHits:
    """검색 적중. 첫 검색에서 찾은 것과 다시 검색해 찾은 것을 가른다."""

    first: int
    later: int
    denominator: int


@dataclass(frozen=True)
class TypeRatio:
    type: str | None
    numerator: int
    denominator: int


@dataclass(frozen=True)
class SearchCountRow:
    searches: int
    or_more: bool
    runs: int


@dataclass(frozen=True)
class Numbers:
    """비율과 분포는 한 번도 돌지 않은 자리가 있으면 `None`이다."""

    search_hit: SearchHits | None
    source_hit: Ratio | None
    unlisted_source: Ratio | None
    # 모양만으로 출처 줄을 알아볼 수 없으면 검색 결과에 없는 출처를 세지 않는다
    unlisted_source_counted: bool
    types: tuple[TypeRatio, ...] | None
    search_counts: tuple[SearchCountRow, ...] | None
    tool_failures: int
    # 첫 시도에서 답을 받지 못한 자리의 수와, 다시 돌린 실행의 수
    first_failed_count: int
    rerun_count: int
    tool_call_count: int
    model_call_count: int
    input_tokens: int
    output_tokens: int
    duration_ms: int


# 남은 때를 어림하기 전에 있어야 하는 끝난 시도의 수
_ESTIMATE_AFTER = 3


def remaining_seconds(left: int, attempts: Sequence[StoredAttempt]) -> int | None:
    """끝난 시도가 걸린 시간의 평균에 실행이 남은 자리의 수를 곱한 어림. 걸린 시간을 아는 끝난
    시도가 셋이 되기 전에는 어림하지 않는다."""
    durations = [
        each.duration_ms
        for each in attempts
        if each.ended_at is not None and each.duration_ms is not None
    ]
    if len(durations) < _ESTIMATE_AFTER:
        return None
    return round(sum(durations) / len(durations) * left / 1000)


def reading_of(attempt: StoredAttempt) -> AttemptReading | None:
    if attempt.evidence_result is None:
        return None
    return AttemptReading.model_validate(attempt.evidence_result)


def check_outcome(item: EvaluationItem, result: StoredAttempt) -> CheckOutcome:
    """코드가 하는 검사에 모두 맞았는가. 답이 없거나, 도구 실패이거나, 재지 않았거나, 코드가 하는
    검사가 없으면 셀 수 없다."""
    if not item.evidence or not result.answered or result.tool_failure is not False:
        return CheckOutcome.NOT_COUNTED
    read = reading_of(result)
    if read is None or read.found is None or read.source is None:
        return CheckOutcome.NOT_COUNTED
    if read.search is not None and read.source == "hit":
        return CheckOutcome.PASSED
    return CheckOutcome.FAILED


def unread_pieces(attempts: Sequence[StoredAttempt]) -> bool:
    """성공한 검색이 있었는데 평가 전체에서 조각을 하나도 읽지 못했는가. 읽는 법의 칸 이름이 검색
    결과와 맞지 않으면 이렇게 된다."""
    counts = [
        read.pieces
        for each in attempts
        if (read := reading_of(each)) is not None and read.pieces is not None
    ]
    return bool(counts) and not any(counts)


def search_count_rows(counts: Sequence[int]) -> tuple[SearchCountRow, ...]:
    """검색 횟수의 분포. 0회부터 가장 많은 횟수까지 줄을 세우고, 10회부터는 한 줄로 묶는다."""
    if not counts:
        return ()
    capped = [min(count, _MANY_SEARCHES) for count in counts]
    return tuple(
        SearchCountRow(searches=number, or_more=number == _MANY_SEARCHES, runs=capped.count(number))
        for number in range(max(capped) + 1)
    )


def summarize(
    items: Sequence[EvaluationItem],
    rounds: int,
    reading: ReadingRule,
    attempts: Sequence[StoredAttempt],
) -> Numbers:
    results = results_by_slot(attempts)
    slots = [(item, results.get((item.id, number))) for item in items for number in _rounds(rounds)]
    done = [(item, result) for item, result in slots if result is not None]
    complete = len(done) == len(slots)
    countable = not reading.is_empty and recognizable(reading.source_line)
    answered = [(item, result) for item, result in done if result.answered]
    checked = [
        read
        for item, result in answered
        if item.evidence and result.tool_failure is False
        if (read := reading_of(result)) is not None and read.found is not None
    ]
    sources = [read for read in checked if read.source is not None]
    unlisted = [
        read.unlisted_source
        for _, result in answered
        if (read := reading_of(result)) is not None and read.unlisted_source is not None
    ]
    searches = [
        result.search_count
        for _, result in answered
        if not reading.is_empty and result.search_count is not None
    ]
    return Numbers(
        search_hit=SearchHits(
            first=sum(read.search == 1 for read in checked),
            later=sum(read.search is not None and read.search > 1 for read in checked),
            denominator=len(checked),
        )
        if complete
        else None,
        source_hit=Ratio(sum(read.source == "hit" for read in sources), len(sources))
        if complete
        else None,
        unlisted_source=Ratio(sum(unlisted), len(unlisted)) if complete and countable else None,
        unlisted_source_counted=countable,
        types=_types(items, done) if complete else None,
        search_counts=search_count_rows(searches) if complete else None,
        tool_failures=sum(result.tool_failure is True for _, result in answered),
        first_failed_count=sum(
            each.attempt == 1 and each.ended_at is not None and not each.answered
            for each in attempts
        ),
        rerun_count=sum(each.attempt > 1 and each.ended_at is not None for each in attempts),
        tool_call_count=sum(each.tool_call_count or 0 for each in attempts),
        model_call_count=sum(each.model_call_count or 0 for each in attempts),
        input_tokens=sum(each.input_tokens or 0 for each in attempts),
        output_tokens=sum(each.output_tokens or 0 for each in attempts),
        duration_ms=sum(each.duration_ms or 0 for each in attempts),
    )


def _rounds(rounds: int) -> range:
    return range(1, rounds + 1)


def _types(
    items: Sequence[EvaluationItem],
    done: Sequence[tuple[EvaluationItem, StoredAttempt]],
) -> tuple[TypeRatio, ...]:
    """유형마다 기대대로 답한 비율. 유형은 항목에 처음 나온 차례다."""
    passed: dict[str | None, int] = {}
    counted: dict[str | None, int] = {}
    for item in items:
        passed.setdefault(item.type, 0)
        counted.setdefault(item.type, 0)
    for item, result in done:
        outcome = check_outcome(item, result)
        if outcome is not CheckOutcome.NOT_COUNTED:
            counted[item.type] += 1
            passed[item.type] += outcome is CheckOutcome.PASSED
    return tuple(TypeRatio(name, passed[name], counted[name]) for name in counted)
