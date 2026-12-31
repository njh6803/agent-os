"""평가의 요약 숫자(명세 answer-eval "셈"). 숫자는 자리의 결과, 곧 자리마다 마지막으로 끝난 시도에서
센다. 여러 회차를 돌렸으면 모든 회차의 자리를 합쳐 센다. 시도를 따로 보는 것이 있다. 토큰과 호출
수와 걸린 시간은 모든 시도를 더하고, 처음 실패한 수는 첫 시도를, 다시 돌린 수는 둘째부터의 시도를
세며, 남은 때는 끝난 시도 전부의 평균에서 어림한다."""

from __future__ import annotations

import enum
from collections.abc import Mapping, Sequence
from dataclasses import dataclass

from agent_os.evaluation.checks import PhraseCheckResult, ToolCheckResult
from agent_os.evaluation.content import EvaluationItem, ReadingRule
from agent_os.evaluation.reading import AttemptReading
from agent_os.evaluation.slots import Slot, results_by_slot, unanswered_count
from agent_os.evaluation.source_lines import recognizable
from agent_os.evaluation.store import StoredAttempt
from agent_os.evaluation.verdicts import (
    Correctness,
    HumanVerdicts,
    counted_correct,
    counted_ungrounded,
    human_of,
)

# 0회부터 세어 줄이 열을 넘으면 10회부터를 한 줄로 묶는다
_MANY_SEARCHES = 10


class CheckOutcome(enum.Enum):
    """코드가 하는 검사의 결과. `NOT_COUNTED`는 분모에 넣지 않는다."""

    PASSED = "passed"
    FAILED = "failed"
    NOT_COUNTED = "not_counted"


class CheckKind(enum.Enum):
    """회차 사이에 결과가 같았는지를 세는 검사의 종류. 문서 근거 검사는 검색 적중과 출처 적중
    둘이다. `VERDICT`만 코드가 하는 검사가 아니라 판정 모델의 판정(답이 맞나)이고, 한결같음과 그것을
    보는 `varied` 거르기에만 든다."""

    SEARCH = "search"
    SOURCE = "source"
    TOOLS = "tools"
    PHRASES = "phrases"
    VERDICT = "verdict"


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
class Consistency:
    """검사마다의 한결같음. 분모는 모든 회차에서 셀 수 있는 항목이고 분자는 결과가 모두 같은
    항목이다."""

    search_hit: Ratio
    source_hit: Ratio
    tool_check: Ratio
    phrase_check: Ratio
    verdict: Ratio


@dataclass(frozen=True)
class VerdictCounts:
    """정답률 옆에 적는 수. 판정 기준이 붙은 자리, 모델의 판정으로 센 수, 사람의 판정으로 센 수,
    판정이 없는 수(답이 없는 것과 판정 모델이 판정하지 못한 것), 도구 실패인데 판정된 수다."""

    criterion_slots: int
    judged_by_model: int
    judged_by_human: int
    no_answer: int
    not_judged: int
    tool_failure_judged: int


@dataclass(frozen=True)
class Numbers:
    """비율과 분포는 한 번도 돌지 않은 자리가 있으면 `None`이다. 한결같음은 1회만 돌렸어도
    `None`이다."""

    search_hit: SearchHits | None
    source_hit: Ratio | None
    unlisted_source: Ratio | None
    # 모양만으로 출처 줄을 알아볼 수 없으면 검색 결과에 없는 출처를 세지 않는다
    unlisted_source_counted: bool
    tool_check: Ratio | None
    phrase_check: Ratio | None
    consistency: Consistency | None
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
    # 실행과 판정에 든 시간의 합
    duration_ms: int
    # 판정 기준이 붙은 항목이 없으면 넷 다 없다. 비율 셋은 돌지 않은 자리가 있어도 없다
    accuracy: Ratio | None
    ungrounded: Ratio | None
    verdicts: VerdictCounts | None
    # 사람이 본 답이 하나라도 있을 때만 있다. 모델과 사람의 판정이 모두 있는 자리 가운데 맞나가
    # 같은 것이다
    human_agreement: Ratio | None
    judge_input_tokens: int
    judge_output_tokens: int


# 남은 때를 어림하기 전에 있어야 하는 끝난 시도의 수
_ESTIMATE_AFTER = 3


def remaining_seconds(left: Sequence[Slot], attempts: Sequence[StoredAttempt]) -> int | None:
    """끝난 시도가 걸린 시간(실행과 판정)의 평균에 실행이 남은 자리의 수를 곱하고, 판정만 남은
    자리는 판정에 걸린 시간의 평균으로 센 어림. 걸린 시간을 아는 끝난 시도가 셋이 되기 전에는
    어림하지 않는다."""
    durations = [
        each.duration_ms + (each.judge_duration_ms or 0)
        for each in attempts
        if each.ended_at is not None and each.duration_ms is not None
    ]
    if len(durations) < _ESTIMATE_AFTER:
        return None
    judging = [each.judge_duration_ms for each in attempts if each.judge_duration_ms is not None]
    runs = sum(slot.judge_only is None for slot in left)
    total = sum(durations) / len(durations) * runs
    if judging:
        total += sum(judging) / len(judging) * (len(left) - runs)
    return round(total / 1000)


def reading_of(attempt: StoredAttempt) -> AttemptReading | None:
    if attempt.evidence_result is None:
        return None
    return AttemptReading.model_validate(attempt.evidence_result)


def tools_of(attempt: StoredAttempt) -> ToolCheckResult | None:
    if attempt.tools_result is None:
        return None
    return ToolCheckResult.model_validate(attempt.tools_result)


def phrases_of(attempt: StoredAttempt) -> PhraseCheckResult | None:
    if attempt.phrases_result is None:
        return None
    return PhraseCheckResult.model_validate(attempt.phrases_result)


def check_results(item: EvaluationItem, result: StoredAttempt) -> dict[CheckKind, CheckOutcome]:
    """항목에 든 검사마다의 결과. 답이 없으면 비었다. 도구 실패인 자리는 도구 호출 검사만 센다."""
    if not result.answered:
        return {}
    found: dict[CheckKind, CheckOutcome] = {}
    searched = result.tool_failure is False
    if item.evidence:
        read = reading_of(result) if searched else None
        if read is None or read.found is None:
            found[CheckKind.SEARCH] = found[CheckKind.SOURCE] = CheckOutcome.NOT_COUNTED
        else:
            found[CheckKind.SEARCH] = _outcome(passed=read.search is not None)
            found[CheckKind.SOURCE] = (
                CheckOutcome.NOT_COUNTED
                if read.source is None
                else _outcome(passed=read.source == "hit")
            )
    if item.tools.required or item.tools.forbidden:
        tools = tools_of(result)
        found[CheckKind.TOOLS] = (
            CheckOutcome.NOT_COUNTED if tools is None else _outcome(passed=tools.passed)
        )
    if item.phrases.required or item.phrases.forbidden:
        phrases = phrases_of(result) if searched else None
        found[CheckKind.PHRASES] = (
            CheckOutcome.NOT_COUNTED if phrases is None else _outcome(passed=phrases.passed)
        )
    return found


def _outcome(*, passed: bool) -> CheckOutcome:
    return CheckOutcome.PASSED if passed else CheckOutcome.FAILED


def check_outcome(item: EvaluationItem, result: StoredAttempt) -> CheckOutcome:
    """코드가 하는 검사에 모두 맞았는가. 답이 없거나, 도구 실패이거나, 재지 않은 검사가 있거나,
    코드가 하는 검사가 없으면 셀 수 없다."""
    if result.tool_failure is not False:
        return CheckOutcome.NOT_COUNTED
    outcomes = set(check_results(item, result).values())
    if not outcomes or CheckOutcome.NOT_COUNTED in outcomes:
        return CheckOutcome.NOT_COUNTED
    return _outcome(passed=CheckOutcome.FAILED not in outcomes)


def agreement(
    item: EvaluationItem, rounds: int, results: Mapping[tuple[str, int], StoredAttempt]
) -> dict[CheckKind, bool]:
    """모든 회차에서 셀 수 있는 검사마다 결과가 모두 같았는가. 1회만 돌렸으면 비었다."""
    if rounds == 1:
        return {}
    per_round: list[dict[CheckKind, CheckOutcome]] = []
    for number in _rounds(rounds):
        result = results.get((item.id, number))
        if result is None:
            per_round.append({})
            continue
        found_round = check_results(item, result)
        if item.criterion is not None and result.answered and result.model_correct is not None:
            found_round[CheckKind.VERDICT] = _outcome(passed=result.model_correct)
        per_round.append(found_round)
    found: dict[CheckKind, bool] = {}
    for kind in CheckKind:
        values = {one.get(kind, CheckOutcome.NOT_COUNTED) for one in per_round}
        if CheckOutcome.NOT_COUNTED not in values:
            found[kind] = len(values) == 1
    return found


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
    humans: HumanVerdicts,
) -> Numbers:
    results = results_by_slot(attempts)
    slots = [(item, results.get((item.id, number))) for item in items for number in _rounds(rounds)]
    done = [(item, result) for item, result in slots if result is not None]
    complete = len(done) == len(slots)
    countable = not reading.is_empty and recognizable(reading.source_line)
    answered = [(item, result) for item, result in done if result.answered]
    graded = [(check_results(item, result), result) for item, result in answered]
    outcomes = [found for found, _ in graded]
    checked = [
        read
        for found, result in graded
        if _counted(found, CheckKind.SEARCH)
        if (read := reading_of(result)) is not None
    ]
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
    criteria = sum(item.criterion is not None for item, _ in slots)
    judged_slots = [result for item, result in done if item.criterion is not None]
    seen = [one for one in judged_slots if human_of(one, humans) is not None]
    return Numbers(
        search_hit=SearchHits(
            first=sum(read.search == 1 for read in checked),
            later=sum(read.search is not None and read.search > 1 for read in checked),
            denominator=len(checked),
        )
        if complete
        else None,
        source_hit=_passed(outcomes, CheckKind.SOURCE) if complete else None,
        unlisted_source=Ratio(sum(unlisted), len(unlisted)) if complete and countable else None,
        unlisted_source_counted=countable,
        tool_check=_passed(outcomes, CheckKind.TOOLS) if complete else None,
        phrase_check=_passed(outcomes, CheckKind.PHRASES) if complete else None,
        consistency=_consistency(items, rounds, results) if complete and rounds > 1 else None,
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
        duration_ms=sum(
            (each.duration_ms or 0) + (each.judge_duration_ms or 0) for each in attempts
        ),
        accuracy=_accuracy(judged_slots, humans) if complete and criteria else None,
        ungrounded=_ungrounded(judged_slots, humans) if complete and criteria else None,
        verdicts=_verdict_counts(criteria, judged_slots, humans) if criteria else None,
        human_agreement=_human_agreement(seen, humans) if complete and seen else None,
        judge_input_tokens=sum(each.judge_input_tokens or 0 for each in attempts),
        judge_output_tokens=sum(each.judge_output_tokens or 0 for each in attempts),
    )


def _accuracy(results: Sequence[StoredAttempt], humans: HumanVerdicts) -> Ratio:
    values = [counted_correct(one, humans) for one in results]
    counted = [each for each in values if each is not Correctness.UNJUDGED]
    return Ratio(counted.count(Correctness.CORRECT), len(counted))


def _ungrounded(results: Sequence[StoredAttempt], humans: HumanVerdicts) -> Ratio:
    values = counted_ungrounded(results, humans)
    return Ratio(sum(values), len(values))


def _verdict_counts(
    criteria: int, results: Sequence[StoredAttempt], humans: HumanVerdicts
) -> VerdictCounts:
    """`results`는 판정 기준이 붙은 자리 가운데 끝난 것의 결과다."""
    judged = [one for one in results if counted_correct(one, humans) is not Correctness.UNJUDGED]
    by_human = sum(human_of(one, humans) is not None for one in judged)
    return VerdictCounts(
        criterion_slots=criteria,
        judged_by_model=len(judged) - by_human,
        judged_by_human=by_human,
        no_answer=unanswered_count(results),
        not_judged=sum(
            one.unjudged_reason is not None and human_of(one, humans) is None for one in results
        ),
        tool_failure_judged=sum(one.tool_failure is True for one in judged),
    )


def _human_agreement(seen: Sequence[StoredAttempt], humans: HumanVerdicts) -> Ratio:
    """`seen`은 사람이 판정을 적은 자리의 결과다. 모델의 판정도 있는 것만 분모에 든다."""
    same = [
        one.model_correct == human.correct
        for one in seen
        if one.model_correct is not None and (human := human_of(one, humans)) is not None
    ]
    return Ratio(sum(same), len(same))


def _rounds(rounds: int) -> range:
    return range(1, rounds + 1)


def _counted(outcomes: Mapping[CheckKind, CheckOutcome], kind: CheckKind) -> bool:
    """이 자리를 그 검사의 분모에 넣는가."""
    return outcomes.get(kind, CheckOutcome.NOT_COUNTED) is not CheckOutcome.NOT_COUNTED


def _passed(outcomes: Sequence[Mapping[CheckKind, CheckOutcome]], kind: CheckKind) -> Ratio:
    counted = [one[kind] for one in outcomes if _counted(one, kind)]
    return Ratio(sum(each is CheckOutcome.PASSED for each in counted), len(counted))


def _consistency(
    items: Sequence[EvaluationItem],
    rounds: int,
    results: Mapping[tuple[str, int], StoredAttempt],
) -> Consistency:
    agreed = [agreement(item, rounds, results) for item in items]

    def same(kind: CheckKind) -> Ratio:
        counted = [one[kind] for one in agreed if kind in one]
        return Ratio(sum(counted), len(counted))

    return Consistency(
        search_hit=same(CheckKind.SEARCH),
        source_hit=same(CheckKind.SOURCE),
        tool_check=same(CheckKind.TOOLS),
        phrase_check=same(CheckKind.PHRASES),
        verdict=same(CheckKind.VERDICT),
    )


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
