"""줄에서 평가를 집어 끝까지 돌린다(명세 answer-eval "worker", "미리 승인").

한 번에 평가 하나, 실행 하나다. 자리마다 시도의 줄을 먼저 적고, 실행 식별자를 시계에서 먼저 받아
같은 식별자로 core의 `run()`을 돌린다. 그래서 worker가 도중에 죽어도 그 실행이 어느 시도의 것인지
남는다. 실패할 수 있는 일은 시도의 줄을 적은 뒤에 한다(읽기만 하는 계정의 물음은 앞이다). 이벤트를
받는 동안에는 데이터베이스를 기다리지 않는다.

실행이 승인에서 멈추면 worker가 결정을 낸다. 평가를 시작하며 고른 도구(`서버:도구`)는 허가하고
나머지는 거부한다. 결정한 계정은 이번 바퀴를 시작했거나 이어 돌리기를 누른 계정이다. 고른 도구가
있는 평가는 도구를 부를 자리를 시작할 때와 결정을 낼 때마다 그 계정이 지금도 결정할 수 있는지
묻고(`may_decide`), 아니면 결정을 내지 않고 평가를 중단됨으로 둔다.

`run()`과 `resume()`에서 난 `Exception`은 시도에 적고 다음 자리로 간다. 멈춤 신호의 취소는
`Exception`이 아니라 그대로 올라간다. 로그에는 평가와 실행의 식별자, 항목 번호, 실패한 원인만
싣는다.
"""

from __future__ import annotations

from collections.abc import AsyncIterator, Awaitable, Callable
from dataclasses import dataclass, replace
from datetime import datetime
from typing import Literal, NoReturn
from uuid import UUID

from agent_os.core.ports import (
    Clock,
    ModelSource,
    PluginError,
    PluginSource,
    ToolSource,
    TraceStore,
    UnknownEvent,
)
from agent_os.core.run import Approve, Decision, Deny, NoLoginCheck, resume, run
from agent_os.evaluation.approvals import ApprovedTool, approved_tools_of
from agent_os.evaluation.checks import check_phrases, check_tools
from agent_os.evaluation.content import EvaluationItem, EvaluationSetSettings, replace_unstorable
from agent_os.evaluation.fingerprint import judge_fingerprint, settings_fingerprint
from agent_os.evaluation.measures import measure
from agent_os.evaluation.ports import EvaluationTraces
from agent_os.evaluation.reading import read_attempt
from agent_os.evaluation.retrieval import search_failed
from agent_os.evaluation.slots import CUT_OFF_JUDGING, Slot, in_run_order, remaining_slots
from agent_os.evaluation.store import (
    AttemptFailureCause,
    EvaluationStore,
    EvaluationWork,
    StoredAttempt,
    StoredEvaluation,
    StoredVersion,
)
from agent_os.evaluation.verdicts import by_run
from agent_os.sdk import (
    AgentName,
    ApprovalDenied,
    Event,
    PluginName,
    Principal,
    RunFailed,
    RunFinished,
    RunId,
    RunPaused,
)
from agent_os.worker.failure import failure_line
from agent_os.worker.judge import JUDGE_TIMEOUT_SECONDS, Judge

POLL_SECONDS = 2.0
# 결정을 거듭 내도 끝나지 않는 실행을 끊는 끝. 한 실행의 결정 수다
MAX_DECISIONS = 100
DENY_REASON = "이 평가를 시작할 때 미리 승인하지 않은 도구"
_CUT_OFF_TEXT = "도중에 끊김"
_TOO_MANY_DECISIONS = f"승인 결정을 {MAX_DECISIONS}번 내도 실행이 끝나지 않았다"
_ACCOUNT_BLOCKED = "승인을 맡은 계정이 막혔거나 '승인 결정' 권한을 잃었다"
_NOT_FINISHED = "실행이 끝 이벤트 없이 끝났다"


@dataclass(frozen=True)
class _Outcome:
    """실행 하나의 결말."""

    events: list[Event]
    run_id: RunId | None
    answered: bool
    cause: AttemptFailureCause | None
    text: str | None
    denied: dict[str, int]
    # 결정을 낼 때 그 계정이 막혀 있었으면 시도를 적으며 평가를 이 까닭으로 중단한다
    interrupts: Literal["account_blocked"] | None = None


class _DeciderBlocked(Exception):
    """결정을 내려는데 그 계정이 결정할 수 없다. 결정 없이 실행을 둔다."""


class _RunClock:
    """다음 실행 식별자가 정해진 시계. 시도의 줄에 먼저 적은 식별자로 core가 실행하게 한다."""

    def __init__(self, clock: Clock, run_id: RunId) -> None:
        self._clock = clock
        self._run_id = run_id

    def now(self) -> datetime:
        return self._clock.now()

    def new_run_id(self) -> RunId:
        return self._run_id


class Worker:
    def __init__(
        self,
        *,
        principal: Principal,
        plugins: PluginSource,
        models: ModelSource,
        tools: ToolSource,
        clock: Clock,
        evaluations: EvaluationStore,
        traces: EvaluationTraces,
        run_timeout_seconds: float | None,
        may_decide: Callable[[str], Awaitable[bool]],
        log: Callable[[str], None],
        judge_timeout_seconds: float = JUDGE_TIMEOUT_SECONDS,
    ) -> None:
        self._principal = principal
        self._plugins = plugins
        self._models = models
        self._tools = tools
        self._clock = clock
        self._evaluations = evaluations
        self._traces = traces
        self._run_timeout_seconds = run_timeout_seconds
        self._may_decide = may_decide
        self._log = log
        self._judge = Judge(plugins, models, clock, judge_timeout_seconds)

    async def serve(self, sleep: Callable[[float], Awaitable[object]]) -> NoReturn:
        """줄이 비면 `POLL_SECONDS`마다 다시 본다. 스스로 끝나지 않는다."""
        while True:
            if not await self.run_next():
                await sleep(POLL_SECONDS)

    async def run_next(self) -> bool:
        """평가 하나를 집어 이번 바퀴의 끝까지(또는 중지까지) 돌린다. 집을 것이 없으면 거짓이다."""
        evaluation = await self._claim()
        if evaluation is None:
            return False
        await self._close_unfinished(evaluation.id)
        while await self._run_one_slot(evaluation.id):
            pass
        return True

    async def _claim(self) -> StoredEvaluation | None:
        """돌리다 만 것(도는 중, 중지하는 중)이 먼저이고 그다음이 가장 먼저 줄에 선 것이다."""
        while True:
            async with self._evaluations.transaction() as work:
                order = in_run_order(await work.list_evaluations(None))
                if not order:
                    return None
                first = order[0]
                if first.state != "queued":
                    return first
                # 잠그고 다시 읽는다. 읽은 줄 전체를 다시 적는데 조건은 상태뿐이라, 그사이 중지와
                # 이어 돌리기가 모두 끝나면 실행 계정과 줄에 선 때가 옛 값으로 돌아간다
                if await work.lock_evaluation(first.id) != first:
                    continue
                claimed = replace(first, state="running")
                if await work.replace_evaluation(claimed, expected="queued"):
                    return claimed
            # 집으려는 사이에 서버가 상태를 바꿨다. 줄을 다시 본다

    async def _close_unfinished(self, evaluation_id: UUID) -> None:
        """끝난 때가 없는 시도는 앞선 worker가 돌리다 멈춘 것이다. 실행 기록이 읽히면 거기까지의
        호출 수와 토큰과 거부한 도구를 센다. 읽지 못하면 그 칸은 재지 않은 것이라 비운다.

        판정을 부른 바퀴를 적었는데 판정도 까닭도 없는 시도는 판정을 받다 멈춘 것이라 까닭을
        적는다. 그 바퀴에서는 다시 부르지 않는다."""
        async with self._evaluations.transaction() as work:
            record = await work.find_evaluation(evaluation_id)
            attempts = await work.list_attempts([evaluation_id])
            version = None if record is None else await _version_of(work, record)
        if version is None:
            return
        unfinished = [one for one in attempts if one.ended_at is None]
        traces = self._traces.for_evaluation(evaluation_id)
        closed: list[StoredAttempt] = [
            replace(one, unjudged_reason=CUT_OFF_JUDGING)
            for one in attempts
            if one.judge_pass is not None
            and one.model_correct is None
            and one.unjudged_reason is None
        ]
        for attempt in unfinished:
            run_id, events = _recorded(traces, attempt.run_id)
            outcome = _Outcome(
                events=events or [],
                run_id=run_id,
                answered=False,
                cause="cut_off",
                text=_CUT_OFF_TEXT,
                denied=_denied_tools(events or []),
            )
            # 걸린 시간은 마지막 이벤트까지다. worker가 죽어 있던 시간은 들지 않는다(명세 "셈")
            ran_until = events[-1].ts if events else None
            ended = self._ended(attempt, outcome, version.settings, None, ran_until)
            closed.append(_unmeasured(ended) if events is None else ended)
        if not closed:
            return
        async with self._evaluations.transaction() as work:
            for attempt in closed:
                await work.replace_attempt(attempt)

    async def _run_one_slot(self, evaluation_id: UUID) -> bool:
        """상태와 남은 자리를 함께 다시 보고 자리 하나를 돌린다. 더 돌릴 것이 없으면 거짓이다."""
        async with self._evaluations.transaction() as work:
            record = await work.find_evaluation(evaluation_id)
            if record is None or record.state not in ("running", "stopping"):
                return False
            version = await _version_of(work, record)
            attempts = await work.list_attempts([evaluation_id])
            # 끝났거나 중단된 동안 사람이 판정을 적은 답은 판정을 다시 받지 않는다
            humans = by_run(await work.list_verdicts([evaluation_id]))
            left = remaining_slots(version.items, record, attempts, humans)
            if not left:
                finished = replace(record, state="finished", finished_at=self._clock.now())
                if not await work.replace_evaluation(finished, expected=record.state):
                    return True
                self._log(f"평가 {evaluation_id} 끝남")
                return False
            if record.state == "stopping":
                stopped = replace(record, state="interrupted", interruption="stopped")
                return not await work.replace_evaluation(stopped, expected="stopping")
        slot = left[0]
        if slot.judge_only is not None:
            # 판정만 받는 자리는 도구를 부르지 않아 계정을 묻지 않는다
            await self._judge_answer(record, version, slot.item, slot.judge_only)
        elif await self._decider_blocked(record):
            async with self._evaluations.transaction() as work:
                await _interrupt_blocked(work, evaluation_id)
            self._log(f"평가 {evaluation_id} 중단됨 account_blocked")
            return False
        else:
            await self._run_slot(record, version, slot, attempts)
        return True

    async def _decider_blocked(self, evaluation: StoredEvaluation) -> bool:
        """미리 승인한 도구가 있는 평가에서, 이번 바퀴를 돌게 한 계정이 지금은 결정할 수 없는지
        본다. 고른 도구가 없는 평가는 묻지 않는다."""
        if not approved_tools_of(evaluation.approved_tools):
            return False
        return not await self._may_decide(_account(evaluation))

    async def _run_slot(
        self,
        evaluation: StoredEvaluation,
        version: StoredVersion,
        slot: Slot,
        attempts: list[StoredAttempt],
    ) -> None:
        earlier = [one.attempt for one in attempts if (one.item_id, one.round) == slot.key]
        run_id = self._clock.new_run_id()
        attempt = replace(
            _new_attempt(evaluation, slot, max(earlier, default=0) + 1, run_id, self._clock.now()),
            settings_fingerprint=settings_fingerprint(
                self._plugins, PluginName(evaluation.agent), PluginName(evaluation.model)
            ),
        )
        async with self._evaluations.transaction() as work:
            await work.add_attempt(attempt)
        outcome = await self._execute(evaluation, slot.item.request, run_id)
        ended = self._ended(attempt, outcome, version.settings, slot, self._clock.now())
        async with self._evaluations.transaction() as work:
            await work.replace_attempt(ended)
            if outcome.interrupts is not None:
                await _interrupt_blocked(work, evaluation.id)
        self._log(
            f"평가 {evaluation.id} 항목 {slot.item.id} 실행 {outcome.run_id or '-'} "
            f"{outcome.cause or '답'}"
        )
        if outcome.interrupts is not None:
            self._log(f"평가 {evaluation.id} 중단됨 account_blocked")
        if slot.item.criterion is not None and ended.answered:
            await self._judge_answer(evaluation, version, slot.item, ended)

    async def _judge_answer(
        self,
        evaluation: StoredEvaluation,
        version: StoredVersion,
        item: EvaluationItem,
        attempt: StoredAttempt,
    ) -> None:
        """답 하나의 판정을 받아 시도에 적는다. 판정 모델의 지문과 판정을 부른 바퀴를 먼저 적어,
        도중에 멈춰도 같은 바퀴에서 다시 부르지 않는다. 판정에 쓴 토큰과 시간은 앞의 것에 더한다."""
        judge = evaluation.judge_model
        judging = replace(
            attempt,
            judge_pass=evaluation.pass_number,
            unjudged_reason=None,
            judge_fingerprint=(
                None if judge is None else judge_fingerprint(self._plugins, PluginName(judge))
            ),
        )
        async with self._evaluations.transaction() as work:
            await work.replace_attempt(judging)
        judgment = await self._judge.judge(
            evaluation,
            item,
            version.settings.reading,
            attempt,
            self._traces.for_evaluation(evaluation.id),
        )
        judged = replace(
            judging,
            model_correct=None,
            model_ungrounded=None,
            model_reason=None,
            unjudged_reason=(
                None if judgment.reason is None else replace_unstorable(judgment.reason)
            ),
            judge_input_tokens=_added(attempt.judge_input_tokens, judgment.input_tokens),
            judge_output_tokens=_added(attempt.judge_output_tokens, judgment.output_tokens),
            judge_duration_ms=_added(attempt.judge_duration_ms, judgment.duration_ms),
        )
        if judgment.verdict is not None:
            judged = replace(
                judged,
                model_correct=judgment.verdict.correct,
                model_ungrounded=judgment.verdict.ungrounded,
                model_reason=replace_unstorable(judgment.verdict.reason),
            )
        async with self._evaluations.transaction() as work:
            await work.replace_attempt(judged)
        self._log(
            f"평가 {evaluation.id} 항목 {item.id} 실행 {attempt.run_id or '-'} "
            f"{'판정' if judgment.verdict is not None else '판정 없음'}"
        )

    async def _execute(self, evaluation: StoredEvaluation, request: str, run_id: RunId) -> _Outcome:
        events: list[Event] = []
        try:
            async for event in self._drive(evaluation, request, run_id):
                events.append(event)
        except _DeciderBlocked:
            return _Outcome(
                events=events,
                run_id=run_id,
                answered=False,
                cause="cut_off",
                text=_ACCOUNT_BLOCKED,
                denied=_denied_tools(events),
                interrupts="account_blocked",
            )
        except Exception as error:
            # 이벤트를 하나도 받지 못했으면 준비에서 막혀 실행 기록이 없다
            return _Outcome(
                events=events,
                run_id=run_id if events else None,
                answered=False,
                cause="cut_off" if events else "not_started",
                text=failure_line(error),
                denied=_denied_tools(events),
            )
        last = events[-1] if events else None
        cause: AttemptFailureCause | None = "cut_off"
        # `_drive`가 멈춘 실행으로 끝나는 것은 결정의 끝을 넘었을 때뿐이다
        text: str | None = _TOO_MANY_DECISIONS if isinstance(last, RunPaused) else _NOT_FINISHED
        if isinstance(last, RunFinished):
            cause, text = None, None
        elif isinstance(last, RunFailed):
            cause, text = last.cause or "other", last.error
        return _Outcome(
            events=events,
            run_id=run_id,
            answered=isinstance(last, RunFinished),
            cause=cause,
            text=text,
            denied=_denied_tools(events),
        )

    async def _drive(
        self, evaluation: StoredEvaluation, request: str, run_id: RunId
    ) -> AsyncIterator[Event]:
        """실행 하나를 끝까지 밀며 이벤트를 내보낸다. 승인에서 멈추면 허가나 거부로 잇고, 결정을
        `MAX_DECISIONS`번 내고도 멈춰 있으면 그 멈춤을 마지막으로 끝난다. 결정할 계정이 막혔으면
        `_DeciderBlocked`다."""
        clock = _RunClock(self._clock, run_id)
        traces = self._traces.for_evaluation(evaluation.id)
        account = _account(evaluation)
        approved = approved_tools_of(evaluation.approved_tools)
        model = PluginName(evaluation.model)
        stream: AsyncIterator[Event] = run(
            AgentName(evaluation.agent),
            request,
            self._principal,
            requesting_account=account,
            login=NoLoginCheck(),
            timeout_seconds=self._run_timeout_seconds,
            default_model=model,
            plugins=self._plugins,
            models=self._models,
            tools=self._tools,
            trace=traces,
            clock=clock,
        )
        received = 0
        paused: RunPaused | None = None
        async for event in stream:
            received += 1
            paused = event if isinstance(event, RunPaused) else None
            yield event
        for _ in range(MAX_DECISIONS):
            if paused is None:
                return
            if await self._decider_blocked(evaluation):
                raise _DeciderBlocked
            # 일시정지의 자리는 트레이스에서 0부터 센 것이고, 받은 이벤트가 곧 트레이스다
            async for event in resume(
                run_id,
                received - 1,
                _decision(paused, approved),
                self._principal,
                deciding_account=account,
                login=NoLoginCheck(),
                timeout_seconds=self._run_timeout_seconds,
                default_model=model,
                plugins=self._plugins,
                models=self._models,
                tools=self._tools,
                trace=traces,
                clock=clock,
            ):
                received += 1
                paused = event if isinstance(event, RunPaused) else None
                yield event

    def _ended(
        self,
        attempt: StoredAttempt,
        outcome: _Outcome,
        settings: EvaluationSetSettings,
        slot: Slot | None,
        ran_until: datetime | None,
    ) -> StoredAttempt:
        """결말과 이벤트에서 센 값을 적은 시도. 검색 적중과 출처 적중, 도구 호출 검사와 글귀 검사는
        답이 있는 자리에만 적는다. 읽는 법이 없는 세트는 어느 도구가 검색인지 몰라 도구 실패를
        세지 않는다. 걸린 시간은 `ran_until`까지이고, 모르면(`None`) 비운다."""
        reading = settings.reading
        measures = measure(outcome.events, reading)
        last = outcome.events[-1] if outcome.events else None
        answer = last.output if outcome.answered and isinstance(last, RunFinished) else None
        read = None
        tool_failure = False
        if not reading.is_empty:
            tool_failure = search_failed(outcome.events, reading)
            evidence = () if slot is None else slot.item.evidence
            read = read_attempt(outcome.events, reading, evidence, answer).model_dump(mode="json")
        tools = phrases = None
        if slot is not None and answer is not None:
            tools = check_tools(outcome.events, slot.item.tools)
            phrases = check_phrases(answer, slot.item.phrases)
        duration = None if ran_until is None else ran_until - attempt.started_at
        return replace(
            attempt,
            run_id=outcome.run_id,
            ended_at=self._clock.now(),
            answered=outcome.answered,
            failure_cause=outcome.cause,
            failure_text=None if outcome.text is None else replace_unstorable(outcome.text),
            tool_failure=tool_failure,
            evidence_result=read,
            tools_result=None if tools is None else tools.model_dump(mode="json"),
            phrases_result=None if phrases is None else phrases.model_dump(mode="json"),
            search_count=measures.search_count,
            tool_call_count=measures.tool_call_count,
            model_call_count=measures.model_call_count,
            input_tokens=measures.input_tokens,
            output_tokens=measures.output_tokens,
            duration_ms=None if duration is None else int(duration.total_seconds() * 1000),
            denied_tools={replace_unstorable(tool): n for tool, n in outcome.denied.items()},
        )


def _account(evaluation: StoredEvaluation) -> str:
    """이번 바퀴를 돌게 한 계정. 실행을 요청한 계정이고 결정한 계정이다."""
    return evaluation.last_run_by or evaluation.started_by


def _decision(pause: RunPaused, approved: tuple[ApprovedTool, ...]) -> Decision:
    """고른 도구면 허가하고 아니면 거부한다. 멈춤의 서버가 비었으면(`None`) 고른 도구의 서버
    이름과 같을 수 없어 거부한다."""
    if any(one.server == pause.server and one.tool == pause.tool for one in approved):
        return Approve()
    return Deny(reason=DENY_REASON)


async def _interrupt_blocked(work: EvaluationWork, evaluation_id: UUID) -> None:
    """도는 중이거나 중지하는 중인 평가를, 계정이 막혀 중단됨으로 둔다. 서버가 중지를 적을 수 있어
    줄을 잠근 뒤에 상태를 본다."""
    record = await work.lock_evaluation(evaluation_id)
    if record is None or record.state not in ("running", "stopping"):
        return
    blocked = replace(record, state="interrupted", interruption="account_blocked")
    await work.replace_evaluation(blocked, expected=record.state)


def _added(before: int | None, more: int | None) -> int | None:
    """앞의 값에 더한 값. 둘 다 없으면 없다."""
    if before is None and more is None:
        return None
    return (before or 0) + (more or 0)


def _denied_tools(events: list[Event]) -> dict[str, int]:
    """거부로 이어 돌린 도구(`서버:도구`)와 횟수. 런타임의 멈춤은 서버를 채운다. 서버가 빈 것은
    에이전트가 지어낸 것이라 세지 않는다."""
    denied: dict[str, int] = {}
    pause: RunPaused | None = None
    for event in events:
        if isinstance(event, RunPaused):
            pause = event
        elif isinstance(event, ApprovalDenied) and pause is not None and pause.server is not None:
            tool = f"{pause.server}:{pause.tool}"
            denied[tool] = denied.get(tool, 0) + 1
            # 멈춤 하나의 거부는 하나다
            pause = None
    return denied


async def _version_of(work: EvaluationWork, record: StoredEvaluation) -> StoredVersion:
    version = await work.find_version(record.set_id, record.set_version)
    if version is None:
        raise AssertionError("평가가 가리키는 판은 외래 키가 지킨다")
    return version


def _recorded(traces: TraceStore, run_id: str | None) -> tuple[RunId | None, list[Event] | None]:
    """실행 기록의 식별자와 이벤트. 기록이 없으면 식별자가 없고 이벤트가 비며, 기록은 있는데 읽지
    못하면 이벤트를 모른다(`None`)."""
    if run_id is None:
        return None, []
    try:
        trace = traces.read(RunId(run_id))
    except PluginError:
        return RunId(run_id), None
    if trace is None:
        return None, []
    return RunId(run_id), [event for event in trace.events if not isinstance(event, UnknownEvent)]


def _unmeasured(attempt: StoredAttempt) -> StoredAttempt:
    """이벤트에서 세는 칸을 비운 시도."""
    return replace(
        attempt,
        tool_failure=None,
        evidence_result=None,
        search_count=None,
        tool_call_count=None,
        model_call_count=None,
        input_tokens=None,
        output_tokens=None,
        denied_tools=None,
    )


def _new_attempt(
    evaluation: StoredEvaluation,
    slot: Slot,
    number: int,
    run_id: RunId,
    now: datetime,
) -> StoredAttempt:
    return StoredAttempt(
        evaluation_id=evaluation.id,
        item_id=slot.item.id,
        round=slot.round,
        attempt=number,
        pass_number=evaluation.pass_number,
        run_id=run_id,
        started_at=now,
        ended_at=None,
        answered=None,
        failure_cause=None,
        failure_text=None,
        tool_failure=None,
        evidence_result=None,
        tools_result=None,
        phrases_result=None,
        search_count=None,
        tool_call_count=None,
        model_call_count=None,
        input_tokens=None,
        output_tokens=None,
        duration_ms=None,
        denied_tools=None,
        settings_fingerprint=None,
        model_correct=None,
        model_ungrounded=None,
        model_reason=None,
        unjudged_reason=None,
        judge_pass=None,
        judge_fingerprint=None,
        judge_input_tokens=None,
        judge_output_tokens=None,
        judge_duration_ms=None,
    )
