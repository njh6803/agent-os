"""판정으로 세는 것(명세 answer-eval "모델의 판정과 사람의 판정", "셈"). 사람의 판정이 있으면 사람의
것, 없으면 모델의 것이다. 사람이 섞였나를 비워 두었으면 그 칸만 모델의 것을 센다. 사람의 판정은
실행에 붙는다. 정답을 세는 셈 가운데 한결같음(`summary.agreement`)만 모델의 판정을 본다.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from enum import Enum

from agent_os.evaluation.store import StoredAttempt, StoredVerdict

# 실행 식별자마다의 사람의 판정
type HumanVerdicts = Mapping[str, StoredVerdict]


class Correctness(Enum):
    """답이 맞는지의 판정으로 세는 값."""

    CORRECT = "correct"
    WRONG = "wrong"
    UNJUDGED = "unjudged"


def by_run(verdicts: Sequence[StoredVerdict]) -> dict[str, StoredVerdict]:
    return {one.run_id: one for one in verdicts}


def human_of(attempt: StoredAttempt, humans: HumanVerdicts) -> StoredVerdict | None:
    return None if attempt.run_id is None else humans.get(attempt.run_id)


def counted_correct(attempt: StoredAttempt, humans: HumanVerdicts) -> Correctness:
    human = human_of(attempt, humans)
    value = attempt.model_correct if human is None else human.correct
    if value is None:
        return Correctness.UNJUDGED
    return Correctness.CORRECT if value else Correctness.WRONG


def counted_ungrounded(results: Sequence[StoredAttempt], humans: HumanVerdicts) -> list[bool]:
    """근거 없는 문장이 섞였나가 있는 답마다의 값."""
    found: list[bool] = []
    for attempt in results:
        human = human_of(attempt, humans)
        value = (
            attempt.model_ungrounded
            if human is None or human.ungrounded is None
            else human.ungrounded
        )
        if value is not None:
            found.append(value)
    return found
