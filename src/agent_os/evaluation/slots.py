"""자리와 시도의 규칙(명세 answer-eval "자리와 시도와 바퀴")과 평가들의 도는 차례("상태와 차례").

자리는 항목 하나의 회차 하나다. 시도는 자리의 실행을 한 번 일으킨 것이고, 자리의 결과는 마지막으로
끝난 시도의 것이다.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from dataclasses import dataclass, replace

from agent_os.evaluation.content import EvaluationItem
from agent_os.evaluation.store import EvaluationState, StoredAttempt, StoredEvaluation
from agent_os.evaluation.verdicts import Correctness, HumanVerdicts, counted_correct

type SlotKey = tuple[str, int]

# 판정을 부른 바퀴를 적었는데 판정도 까닭도 없는 시도의 까닭
CUT_OFF_JUDGING = "판정을 받는 도중 worker가 멈췄다"

# 도는 차례에 드는 상태와 그 앞뒤. 도는 것과 중지하는 것이 먼저이고 기다리는 것이 뒤를 잇는다
_ACTIVE: dict[EvaluationState, int] = {"running": 0, "stopping": 0, "queued": 1}


def in_run_order(evaluations: Sequence[StoredEvaluation]) -> list[StoredEvaluation]:
    """도는 것과 기다리는 것만 도는 차례로. 같은 갈래 안에서는 먼저 줄에 선 것부터다. worker가
    집는 차례이자 관리 API가 보이는 차례다."""
    return sorted(
        (one for one in evaluations if one.state in _ACTIVE),
        key=lambda one: (_ACTIVE[one.state], one.queued_at, one.id),
    )


@dataclass(frozen=True)
class Slot:
    item: EvaluationItem
    round: int
    # 판정만 받을 자리면 그 판정을 받을 시도. 새로 실행할 자리면 없다
    judge_only: StoredAttempt | None = None

    @property
    def key(self) -> SlotKey:
        return (self.item.id, self.round)


def results_by_slot(attempts: Sequence[StoredAttempt]) -> dict[SlotKey, StoredAttempt]:
    """자리마다의 결과. 끝난 시도가 없는 자리는 없다."""
    results: dict[SlotKey, StoredAttempt] = {}
    for attempt in attempts:
        if attempt.ended_at is None:
            continue
        key = (attempt.item_id, attempt.round)
        current = results.get(key)
        if current is None or current.attempt < attempt.attempt:
            results[key] = attempt
    return results


def unanswered_count(results: Iterable[StoredAttempt]) -> int:
    """답을 받지 못한 결과의 수. 견주기, 평가 하나의 보고서, 평가 목록, 판정 수가 같이 쓴다."""
    return sum(not result.answered for result in results)


def _all_slots(items: Sequence[EvaluationItem], rounds: int) -> list[Slot]:
    """평가의 모든 자리를 도는 차례로. 1회차의 항목을 모두 돈 뒤 2회차다."""
    slots = [Slot(item, number) for number in range(1, rounds + 1) for item in items]
    return slots


def remaining_slots(
    items: Sequence[EvaluationItem],
    evaluation: StoredEvaluation,
    attempts: Sequence[StoredAttempt],
    humans: HumanVerdicts,
) -> list[Slot]:
    """이번 바퀴에 일이 남은 자리를 도는 차례(1회차의 항목을 모두 돈 뒤 2회차)로 준다. 새로
    실행할 자리는 결과가 없는 자리와, 앞 바퀴에서 답을 받지 못했거나 도구 실패였던 자리다. 판정만
    받을 자리(`judge_only`)는 판정 기준이 있고 답이 있는데 판정이 없고 이번 바퀴에 판정을 부르지
    않은 자리다. 판정은 모델의 것과 사람의 것을 모두 본다."""
    results = results_by_slot(attempts)
    rounds = evaluation.rounds or 1
    pass_number = evaluation.pass_number or 1
    left: list[Slot] = []
    for slot in _all_slots(items, rounds):
        result = results.get(slot.key)
        if _to_run(result, pass_number):
            left.append(slot)
        elif result is not None and needs_verdict(slot.item, result, humans):
            if result.judge_pass is None or result.judge_pass < pass_number:
                left.append(replace(slot, judge_only=result))
    return left


def being_judged(
    items: Sequence[EvaluationItem],
    evaluation: StoredEvaluation,
    attempts: Sequence[StoredAttempt],
    humans: HumanVerdicts,
) -> list[Slot]:
    """지금 판정을 받는 자리. 이번 바퀴에 판정을 불렀는데 판정도 까닭도 아직 없다. worker에게는 남은
    일이 아니라 `remaining_slots`에 들지 않고, 남은 때를 어림할 때 더한다."""
    results = results_by_slot(attempts)
    rounds = evaluation.rounds or 1
    pass_number = evaluation.pass_number or 1
    judging: list[Slot] = []
    for slot in _all_slots(items, rounds):
        result = results.get(slot.key)
        if result is None or not needs_verdict(slot.item, result, humans):
            continue
        if result.judge_pass == pass_number and result.unjudged_reason is None:
            judging.append(replace(slot, judge_only=result))
    return judging


def needs_rerun(result: StoredAttempt) -> bool:
    """다시 돌리기가 새로 실행하는 자리의 결과인가. 답을 받지 못했거나 도구 실패다. 도구 실패인지가
    빈 것은 재지 않은 것이라 답이 있으면 아니다."""
    return not result.answered or bool(result.tool_failure)


def needs_verdict(item: EvaluationItem, result: StoredAttempt, humans: HumanVerdicts) -> bool:
    """판정 기준이 있고 답이 있는데 아직 판정이 없는 결과인가. 사람이 적은 판정도 판정이다."""
    return (
        item.criterion is not None
        and bool(result.answered)
        and counted_correct(result, humans) is Correctness.UNJUDGED
    )


def _to_run(result: StoredAttempt | None, pass_number: int) -> bool:
    if result is None:
        return True
    earlier = result.pass_number is not None and result.pass_number < pass_number
    return earlier and needs_rerun(result)
