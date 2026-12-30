"""판정 화면이 하는 일. 판정할 답의 목록과 답 하나를 읽고, 사람의 판정을 적고 지운다(명세
answer-eval "관리 경로와 권한", "모델의 판정과 사람의 판정"). HTTP 모양은
`agent_os.admin.evaluation_answers`가 갖는다.

판정할 답은 판정 기준이 붙은 항목의 답이 있는 실행이다. 목록에는 자리마다 마지막으로 끝난 시도만
들고, 답 하나 읽기와 판정 쓰기는 다시 실행해 뒤로 밀린 앞 시도도 받는다. 사람의 판정은 실행에 붙어
앞 시도에 남는다.

판정을 쓰는 길은 평가의 줄을 잠근 뒤에 상태를 본다. 지우기와 worker가 같은 줄을 잠근다.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, replace
from typing import Literal
from uuid import UUID

import anyio.to_thread

from agent_os.core.ports import Clock, UnknownEvent
from agent_os.evaluation.content import EvaluationItem, ReadingRule
from agent_os.evaluation.judging import Verdict
from agent_os.evaluation.measures import answer_of, tool_calls
from agent_os.evaluation.ports import EvaluationTraces
from agent_os.evaluation.retrieval import Piece, pieces_in
from agent_os.evaluation.run_admin import (
    EvaluationAbsent,
    EvaluationConflict,
    locked_evaluation,
    verdict_of,
    version_of,
)
from agent_os.evaluation.slots import CUT_OFF_JUDGING, results_by_slot
from agent_os.evaluation.store import (
    EvaluationState,
    EvaluationStore,
    EvaluationWork,
    StoredAttempt,
    StoredEvaluation,
    StoredVerdict,
)
from agent_os.evaluation.verdicts import (
    Correctness,
    HumanVerdicts,
    by_run,
    counted_correct,
    human_of,
)
from agent_os.sdk import RunId, ToolCalled

_WRITABLE: frozenset[EvaluationState] = frozenset({"finished", "interrupted"})
_NEVER_JUDGED = "판정을 부르기 전에 사람이 적은 답이라 판정 모델을 부르지 않았다"

# `unseen`은 사람이 보지 않은 답, `unjudged`는 모델의 판정도 사람의 판정도 없는 답이다
type AnswerFilter = Literal["all", "unseen", "incorrect", "unjudged"]

# 목록에서 답의 자리. 회차와 판 안의 항목 차례(0부터)다. 평가의 판은 바뀌지 않아 차례가 그대로다
type AnswerPosition = tuple[int, int]


class AnswerAbsent(Exception):
    """그 평가에 판정할 그런 답이 없다. 판정 기준이 없거나 답이 없는 실행도 같다."""


@dataclass(frozen=True)
class AnswerCounts:
    all: int
    unseen: int
    incorrect: int
    unjudged: int


@dataclass(frozen=True)
class AnswerRow:
    run_id: str
    item_id: str
    round: int
    request: str
    verdict: Verdict | None
    human_verdict: StoredVerdict | None


@dataclass(frozen=True)
class AnswerList:
    counts: AnswerCounts
    answers: tuple[AnswerRow, ...]
    # 이 쪽이 `limit`개를 채웠을 때만 있고, 마지막 줄의 자리다
    next_after: AnswerPosition | None


@dataclass(frozen=True)
class SearchedPiece:
    """검색한 조각 하나와 그것이 몇 번째 검색의 것인지(1부터, 실패한 검색도 센다)."""

    search: int
    piece: Piece


@dataclass(frozen=True)
class OtherResult:
    tool: str
    content: str


@dataclass(frozen=True)
class AnswerRecord:
    """실행 기록에서 읽은 답과 검색한 조각과, 검색 도구가 아닌 도구의 성공한 결과."""

    answer: str
    pieces: tuple[SearchedPiece, ...]
    other_results: tuple[OtherResult, ...]


@dataclass(frozen=True)
class Answer:
    run_id: str
    item_id: str
    round: int
    type: str | None
    request: str
    criterion: str
    expected_documents: tuple[str, ...]
    model: str
    duration_ms: int | None
    # 실행 기록이 없거나 답으로 끝나지 않았으면 없다
    record: AnswerRecord | None
    verdict: Verdict | None
    unjudged_reason: str | None
    human_verdict: StoredVerdict | None


@dataclass(frozen=True)
class NewVerdict:
    correct: bool
    ungrounded: bool | None
    reason: str | None


@dataclass(frozen=True)
class _Judgeable:
    """판정할 수 있는 시도와 그 항목."""

    item: EvaluationItem
    criterion: str
    attempt: StoredAttempt
    run_id: str


class AnswerAdmin:
    """관리 API가 평가의 답과 사람의 판정에 하는 일."""

    def __init__(self, store: EvaluationStore, clock: Clock, traces: EvaluationTraces) -> None:
        self._store = store
        self._clock = clock
        self._traces = traces

    async def answers(
        self,
        evaluation_id: UUID,
        *,
        show: AnswerFilter,
        after: AnswerPosition | None,
        limit: int,
    ) -> AnswerList:
        """판정할 답을 회차, 항목 차례로 준다. 수는 거르기와 쪽에 상관없이 전체를 센다."""
        async with self._store.snapshot() as work:
            record = await work.find_evaluation(evaluation_id)
            if record is None:
                raise EvaluationAbsent
            version = await version_of(work, record)
            results = results_by_slot(await work.list_attempts([record.id]))
            humans = by_run(await work.list_verdicts([record.id]))
        rows: list[tuple[AnswerPosition, AnswerRow, set[AnswerFilter]]] = []
        for number in range(1, max((each for _, each in results), default=0) + 1):
            for index, item in enumerate(version.items):
                result = results.get((item.id, number))
                found = None if result is None else _judgeable(item, result)
                if found is None:
                    continue
                rows.append(((number, index), _row(found, humans), _kinds(found.attempt, humans)))
        counts = AnswerCounts(
            all=len(rows),
            unseen=sum("unseen" in kinds for _, _, kinds in rows),
            incorrect=sum("incorrect" in kinds for _, _, kinds in rows),
            unjudged=sum("unjudged" in kinds for _, _, kinds in rows),
        )
        shown = [
            (position, row)
            for position, row, kinds in rows
            if show in kinds and (after is None or position > after)
        ][:limit]
        return AnswerList(
            counts=counts,
            answers=tuple(row for _, row in shown),
            next_after=shown[-1][0] if len(shown) == limit else None,
        )

    async def answer(self, evaluation_id: UUID, run_id: RunId) -> Answer:
        async with self._store.snapshot() as work:
            record = await work.find_evaluation(evaluation_id)
            if record is None:
                raise EvaluationAbsent
            found, reading = await _find(work, record, run_id)
            humans = by_run(await work.list_verdicts([record.id]))
        # 기록은 파일이라 클 수 있어, 읽는 동안 다른 요청이 서지 않게 다른 스레드에서 읽는다
        trace = await anyio.to_thread.run_sync(
            self._traces.for_evaluation(evaluation_id).read, run_id
        )
        events = (
            []
            if trace is None
            else [event for event in trace.events if not isinstance(event, UnknownEvent)]
        )
        answered = answer_of(events)
        return Answer(
            run_id=found.run_id,
            item_id=found.item.id,
            round=found.attempt.round,
            type=found.item.type,
            request=found.item.request,
            criterion=found.criterion,
            expected_documents=tuple(dict.fromkeys(each.document for each in found.item.evidence)),
            model=record.model,
            duration_ms=found.attempt.duration_ms,
            record=None if answered is None else _record(answered, tool_calls(events), reading),
            verdict=verdict_of(found.attempt),
            unjudged_reason=found.attempt.unjudged_reason,
            human_verdict=human_of(found.attempt, humans),
        )

    async def save(
        self, evaluation_id: UUID, run_id: RunId, verdict: NewVerdict, actor: str
    ) -> None:
        """사람의 판정을 적는다. 있던 것은 통째로 바뀌어 나중에 저장한 것이 남는다."""
        async with self._store.transaction() as work:
            found = await _writable(work, evaluation_id, run_id)
            await work.save_verdict(
                StoredVerdict(
                    run_id=found.run_id,
                    correct=verdict.correct,
                    ungrounded=verdict.ungrounded,
                    reason=verdict.reason,
                    account=actor,
                    decided_at=self._clock.now(),
                )
            )

    async def revert(self, evaluation_id: UUID, run_id: RunId) -> None:
        """사람의 판정을 지워 모델의 판정으로 되돌린다. 적은 것이 없어도 성공이다. 모델의 판정도
        까닭도 없는 답(worker가 판정 앞이나 판정 도중에 멈춘 답)이면 까닭을 적는다. 그래야 정답률
        옆의 판정이 없는 수에 들고 다시 돌리기가 판정을 다시 받는다."""
        async with self._store.transaction() as work:
            found = await _writable(work, evaluation_id, run_id)
            humans = by_run(await work.list_verdicts([evaluation_id]))
            if human_of(found.attempt, humans) is None:
                return
            await work.delete_verdict(found.run_id)
            attempt = found.attempt
            if attempt.model_correct is None and attempt.unjudged_reason is None:
                reason = _NEVER_JUDGED if attempt.judge_pass is None else CUT_OFF_JUDGING
                await work.replace_attempt(replace(attempt, unjudged_reason=reason))


async def _writable(work: EvaluationWork, evaluation_id: UUID, run_id: RunId) -> _Judgeable:
    """판정을 쓸 답. 평가의 줄을 잠그고 상태를 본 뒤에 답을 찾는다."""
    record = await locked_evaluation(work, evaluation_id)
    if record.state not in _WRITABLE:
        raise EvaluationConflict("판정은 평가가 끝난 뒤에 고칠 수 있다")
    found, _ = await _find(work, record, run_id)
    return found


async def _find(
    work: EvaluationWork, record: StoredEvaluation, run_id: RunId
) -> tuple[_Judgeable, ReadingRule]:
    version = await version_of(work, record)
    attempts = await work.list_attempts([record.id])
    attempt = next((each for each in attempts if each.run_id == run_id), None)
    if attempt is not None:
        (item,) = (one for one in version.items if one.id == attempt.item_id)
        found = _judgeable(item, attempt)
        if found is not None:
            return found, version.settings.reading
    raise AnswerAbsent


def _judgeable(item: EvaluationItem, attempt: StoredAttempt) -> _Judgeable | None:
    if item.criterion is None or not attempt.answered or attempt.run_id is None:
        return None
    return _Judgeable(item, item.criterion, attempt, attempt.run_id)


def _row(found: _Judgeable, humans: HumanVerdicts) -> AnswerRow:
    return AnswerRow(
        run_id=found.run_id,
        item_id=found.item.id,
        round=found.attempt.round,
        request=found.item.request,
        verdict=verdict_of(found.attempt),
        human_verdict=human_of(found.attempt, humans),
    )


def _kinds(attempt: StoredAttempt, humans: HumanVerdicts) -> set[AnswerFilter]:
    kinds: set[AnswerFilter] = {"all"}
    if human_of(attempt, humans) is None:
        kinds.add("unseen")
    correct = counted_correct(attempt, humans)
    if correct is Correctness.UNJUDGED:
        kinds.add("unjudged")
    elif correct is Correctness.WRONG:
        kinds.add("incorrect")
    return kinds


def _record(answer: str, calls: Sequence[ToolCalled], reading: ReadingRule) -> AnswerRecord:
    searches = [call for call in calls if call.tool == reading.tool]
    return AnswerRecord(
        answer=answer,
        pieces=tuple(
            SearchedPiece(number, piece)
            for number, call in enumerate(searches, start=1)
            if call.ok
            for piece in pieces_in(call.content, reading)
        ),
        other_results=tuple(
            OtherResult(call.tool, call.content)
            for call in calls
            if call.ok and call.tool != reading.tool
        ),
    )
