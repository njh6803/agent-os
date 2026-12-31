"""같은 평가 세트로 돌린 평가 둘을 견준다(명세 answer-eval "평가 둘 견주기"). 값만 받아 값을 낸다.

비율과 토큰과 시간은 평가마다의 요약(`summary.py`)을, 실패 수는 자리의 결과를 나란히 놓고 차이를
적은 것이라 평가마다의 보고서(`report.py`)의 것과 같다. 차이는
견줄 평가에서 기준을 뺀 값이라 둘을 바꾸면 부호가 뒤집힌다. 비율의 차이는 백분율이 아니라 비율의
차이(-1~1)이고, 어느 한쪽에 분모가 없으면 비운다.

항목의 바뀜은 좋은 회차의 비율로 가른다. 판정 기준이 있는 항목은 맞음이, 없는 항목은 코드가 하는
검사에 모두 맞은 것이 좋은 것이다. 답이 없는 회차는 좋지 않은 것으로 세고, 잴 수 없는 회차는 뺀다.
답은 있는데 판정이 없는 회차와, 판정 기준이 없는 항목의 도구 실패처럼 검사를 셀 수 없는 회차다.
두 판에서 번호와 요청과 검사가 모두 같은 항목만 견준다.

받는 평가는 모든 자리를 한 번씩 돈 것이어야 한다. 부르는 쪽(`comparison_admin.py`)이 먼저 본다.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from fractions import Fraction
from typing import Literal

from agent_os.evaluation.content import EvaluationItem
from agent_os.evaluation.run_admin import judge_changed_of, settings_changed_of
from agent_os.evaluation.slots import results_by_slot
from agent_os.evaluation.store import StoredAttempt, StoredEvaluation, StoredVersion
from agent_os.evaluation.summary import (
    CheckOutcome,
    Numbers,
    Ratio,
    check_outcome,
    summarize,
)
from agent_os.evaluation.verdicts import Correctness, HumanVerdicts, counted_correct

type EvaluationChange = Literal["worse", "better", "same", "incomparable"]

# 항목을 늘어놓는 차례. 평균이 가린 손해를 먼저 보인다
_CHANGE_ORDER: dict[EvaluationChange, int] = {"worse": 0, "better": 1, "same": 2, "incomparable": 3}


@dataclass(frozen=True)
class Compared:
    """견주는 평가 하나의 저장된 값."""

    record: StoredEvaluation
    version: StoredVersion
    attempts: Sequence[StoredAttempt]
    humans: HumanVerdicts


@dataclass(frozen=True)
class AccuracySide:
    """평가 하나의 정답률과 그 옆에 적는 수. 판정 기준이 든 평가에만 있다."""

    numerator: int
    denominator: int
    judged_by_model: int
    judged_by_human: int
    unjudged: int
    # `unjudged` 가운데 답이 없는 것과 판정 모델이 판정하지 못한 것. 도구 실패인데 판정된 수도 센다
    no_answer: int
    not_judged: int
    tool_failure_judged: int


@dataclass(frozen=True)
class ComparedAccuracy:
    base: AccuracySide | None
    other: AccuracySide | None
    difference: float | None


@dataclass(frozen=True)
class ComparedRatio:
    base: Ratio | None
    other: Ratio | None
    difference: float | None


@dataclass(frozen=True)
class ComparedCount:
    base: int
    other: int
    difference: int


@dataclass(frozen=True)
class ComparedNumbers:
    """실패는 답이 없는 자리의 수, 걸린 시간은 실행과 판정의 합, 토큰은 에이전트가 쓴 입력과 출력의
    합이다(판정 모델의 것은 뺀다)."""

    accuracy: ComparedAccuracy
    search_hit: ComparedRatio
    source_hit: ComparedRatio
    ungrounded: ComparedRatio
    failed: ComparedCount
    duration_ms: ComparedCount
    tokens: ComparedCount


@dataclass(frozen=True)
class ComparedType:
    """유형 하나의 두 비율. 그 유형의 항목이 없는 판이면 비었다."""

    type: str | None
    base: Ratio | None
    other: Ratio | None


@dataclass(frozen=True)
class RoundsOutcome:
    """항목 하나의 회차들. `measured`는 잴 수 있는 회차, `good`은 그 가운데 좋은 것, `failed`는 답이
    없는 것이다(`measured`에 든다)."""

    good: int
    measured: int
    failed: int


@dataclass(frozen=True)
class ComparedItem:
    """항목 하나. 판에 없는 쪽은 비었다. 요청과 유형은 기준의 것이고 기준에 없으면 견줄 쪽의
    것이다."""

    item_id: str
    type: str | None
    request: str
    base: RoundsOutcome | None
    other: RoundsOutcome | None
    change: EvaluationChange


@dataclass(frozen=True)
class ChangeCounts:
    all: int
    worse: int
    better: int
    same: int
    incomparable: int


@dataclass(frozen=True)
class ComparisonNotices:
    """차이를 모델 탓으로 읽지 않게 알리는 것."""

    version_differs: bool
    # 판정 모델이나 판정 지시문. 둘 다 판정 모델이 있을 때만 본다
    judge_differs: bool
    human_verdicts_differ: bool
    tool_failures: bool
    # 둘 가운데 하나라도 도는 동안 설정이나 판정 모델의 설정이 바뀌었다
    settings_changed: bool


@dataclass(frozen=True)
class Comparison:
    notices: ComparisonNotices
    numbers: ComparedNumbers
    types: tuple[ComparedType, ...]
    counts: ChangeCounts
    # 나빠짐, 나아짐, 같음, 견줄 수 없음의 차례이고 같은 갈래 안에서는 판의 항목 차례다
    items: tuple[ComparedItem, ...]


def compare(base: Compared, other: Compared) -> Comparison:
    base_numbers, other_numbers = _numbers(base), _numbers(other)
    items = _items(base, other)
    return Comparison(
        notices=_notices(base, other, base_numbers, other_numbers),
        numbers=ComparedNumbers(
            accuracy=_accuracy(base_numbers, other_numbers),
            search_hit=_ratios(_search_hit(base_numbers), _search_hit(other_numbers)),
            source_hit=_ratios(base_numbers.source_hit, other_numbers.source_hit),
            ungrounded=_ratios(base_numbers.ungrounded, other_numbers.ungrounded),
            failed=_counts(_failed(base), _failed(other)),
            duration_ms=_counts(base_numbers.duration_ms, other_numbers.duration_ms),
            tokens=_counts(_tokens(base_numbers), _tokens(other_numbers)),
        ),
        types=_types(base_numbers, other_numbers),
        counts=ChangeCounts(
            all=len(items),
            worse=sum(one.change == "worse" for one in items),
            better=sum(one.change == "better" for one in items),
            same=sum(one.change == "same" for one in items),
            incomparable=sum(one.change == "incomparable" for one in items),
        ),
        items=items,
    )


def _numbers(side: Compared) -> Numbers:
    return summarize(
        side.version.items,
        side.record.rounds or 1,
        side.version.settings.reading,
        side.attempts,
        side.humans,
    )


def _search_hit(numbers: Numbers) -> Ratio | None:
    hit = numbers.search_hit
    return None if hit is None else Ratio(hit.first + hit.later, hit.denominator)


def _failed(side: Compared) -> int:
    return sum(not result.answered for result in results_by_slot(side.attempts).values())


def _tokens(numbers: Numbers) -> int:
    return numbers.input_tokens + numbers.output_tokens


def _counts(base: int, other: int) -> ComparedCount:
    return ComparedCount(base=base, other=other, difference=other - base)


def _ratios(base: Ratio | None, other: Ratio | None) -> ComparedRatio:
    return ComparedRatio(base=base, other=other, difference=_difference(base, other))


def ratio_difference(base: Ratio | None, other: Ratio | None) -> Fraction | None:
    """견줄 평가의 비율에서 기준의 비율을 뺀 것. 분모가 없는 쪽이 있으면 `None`이다."""
    if base is None or other is None or not base.denominator or not other.denominator:
        return None
    return Fraction(other.numerator, other.denominator) - Fraction(base.numerator, base.denominator)


def _difference(base: Ratio | None, other: Ratio | None) -> float | None:
    found = ratio_difference(base, other)
    return None if found is None else float(found)


def _accuracy(base: Numbers, other: Numbers) -> ComparedAccuracy:
    return ComparedAccuracy(
        base=_accuracy_side(base),
        other=_accuracy_side(other),
        difference=_difference(base.accuracy, other.accuracy),
    )


def _accuracy_side(numbers: Numbers) -> AccuracySide | None:
    verdicts, ratio = numbers.verdicts, numbers.accuracy
    if verdicts is None or ratio is None:
        return None
    return AccuracySide(
        numerator=ratio.numerator,
        denominator=ratio.denominator,
        judged_by_model=verdicts.judged_by_model,
        judged_by_human=verdicts.judged_by_human,
        unjudged=verdicts.criterion_slots - verdicts.judged_by_model - verdicts.judged_by_human,
        no_answer=verdicts.no_answer,
        not_judged=verdicts.not_judged,
        tool_failure_judged=verdicts.tool_failure_judged,
    )


def _types(base: Numbers, other: Numbers) -> tuple[ComparedType, ...]:
    """유형은 기준의 차례이고 견줄 쪽에만 있는 유형이 뒤를 잇는다."""
    first = {one.type: Ratio(one.numerator, one.denominator) for one in base.types or ()}
    second = {one.type: Ratio(one.numerator, one.denominator) for one in other.types or ()}
    return tuple(
        ComparedType(type=name, base=first.get(name), other=second.get(name))
        for name in {**first, **second}
    )


def _items(base: Compared, other: Compared) -> tuple[ComparedItem, ...]:
    first = {item.id: item for item in base.version.items}
    second = {item.id: item for item in other.version.items}
    base_results = results_by_slot(base.attempts)
    other_results = results_by_slot(other.attempts)
    found: list[ComparedItem] = []
    for item_id in {**first, **second}:
        before, after = first.get(item_id), second.get(item_id)
        left = None if before is None else _outcome(before, base, base_results)
        right = None if after is None else _outcome(after, other, other_results)
        shown = before or after
        if shown is None:
            raise AssertionError("항목 번호는 두 판 가운데 하나에서 왔다")
        found.append(
            ComparedItem(
                item_id=item_id,
                type=shown.type,
                request=shown.request,
                base=left,
                other=right,
                change=_change(before, after, left, right),
            )
        )
    return tuple(sorted(found, key=lambda one: _CHANGE_ORDER[one.change]))


def _outcome(
    item: EvaluationItem, side: Compared, results: Mapping[tuple[str, int], StoredAttempt]
) -> RoundsOutcome:
    good = measured = failed = 0
    for number in range(1, (side.record.rounds or 1) + 1):
        result = results[(item.id, number)]
        if not result.answered:
            measured += 1
            failed += 1
            continue
        outcome = _good(item, result, side.humans)
        if outcome is CheckOutcome.NOT_COUNTED:
            continue
        measured += 1
        good += outcome is CheckOutcome.PASSED
    return RoundsOutcome(good=good, measured=measured, failed=failed)


def _good(item: EvaluationItem, result: StoredAttempt, humans: HumanVerdicts) -> CheckOutcome:
    """답이 있는 회차가 좋은가(`PASSED`), 아닌가(`FAILED`), 잴 수 없는가(`NOT_COUNTED`)."""
    if item.criterion is None:
        return check_outcome(item, result)
    match counted_correct(result, humans):
        case Correctness.CORRECT:
            return CheckOutcome.PASSED
        case Correctness.WRONG:
            return CheckOutcome.FAILED
        case Correctness.UNJUDGED:
            return CheckOutcome.NOT_COUNTED


def _change(
    base: EvaluationItem | None,
    other: EvaluationItem | None,
    left: RoundsOutcome | None,
    right: RoundsOutcome | None,
) -> EvaluationChange:
    if base is None or other is None or left is None or right is None:
        return "incomparable"
    if _asked(base) != _asked(other) or not left.measured or not right.measured:
        return "incomparable"
    before = Fraction(left.good, left.measured)
    after = Fraction(right.good, right.measured)
    if after < before:
        return "worse"
    return "better" if after > before else "same"


def _asked(item: EvaluationItem) -> tuple[object, ...]:
    """요청과 검사. 검사의 목록은 차례를 보지 않는다. 유형은 검사가 아니다."""
    return (
        item.request,
        frozenset(item.evidence),
        frozenset(item.tools.required),
        frozenset(item.tools.forbidden),
        frozenset(item.phrases.required),
        frozenset(item.phrases.forbidden),
        item.criterion,
    )


def _notices(
    base: Compared, other: Compared, base_numbers: Numbers, other_numbers: Numbers
) -> ComparisonNotices:
    first, second = base.record, other.record
    return ComparisonNotices(
        version_differs=first.set_version != second.set_version,
        judge_differs=first.judge_model is not None
        and second.judge_model is not None
        and _judge(first) != _judge(second),
        human_verdicts_differ=_seen(base_numbers) != _seen(other_numbers),
        tool_failures=bool(base_numbers.tool_failures or other_numbers.tool_failures),
        settings_changed=any(
            settings_changed_of(one.record, one.attempts) is not None
            or judge_changed_of(one.record, one.attempts) is not None
            for one in (base, other)
        ),
    )


def _judge(record: StoredEvaluation) -> tuple[str | None, str | None, str | None]:
    return (record.judge_model, record.judge_model_id, record.judge_instructions)


def _seen(numbers: Numbers) -> int:
    return 0 if numbers.verdicts is None else numbers.verdicts.judged_by_human
