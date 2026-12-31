"""평가를 시작하고 멈추고 다시 줄에 세우고 읽고 지우는 일(명세 "관리 경로와 권한", "상태와 차례",
"지우기와 백업"). HTTP 모양은 `agent_os.admin.evaluations`가 갖는다.

지우기는 평가의 줄을 잠근 채 트레이스를 지운 뒤 줄을 지운다. 트레이스를 지운 뒤에 죽으면 목록에
평가가 남고 다시 지울 수 있다. 여러 문장으로 응답을 짓는 읽기는 한 시점(`snapshot`)을 본다.

시작은 실행을 일으키지 않고 줄에 세울 뿐이다. 에이전트와 그 모델, 연결, 스킬이 있는지와 켜졌는지는
core의 공개 포트를 읽어 본다(core는 고치지 않는다, ADR 0069). 깨진 구성은 그것을 읽는 차례에
`PluginError`다. `run()`의 준비가 보는 나머지(운영자 규칙 파일, 진입점 불러오기 따위)는 여기서 보지
않고, 그 실패는 worker가 실행할 때 시도에 남는다.

상태를 바꾸는 쓰기는 모두 읽었던 상태를 조건으로 건다. worker가 같은 줄을 바꾸므로 진 쪽의 요청은
`EvaluationConflict`다. 중지는 worker의 잠금을 걸어 보고, 걸리면 worker가 없는 것이라 쥔 채 바꾼다.
중지와 이어 돌리기와 다시 돌리기는 지우기처럼 평가의 줄을 잠근 뒤에 상태를 본다. 읽은 줄 전체를
다시 적는데 조건은 상태뿐이라, 잠그지 않으면 그사이의 변경이 옛 값으로 돌아간다. 지우는 사이에 온
요청은 없는 평가를 보고, 이어 돌리기나 다시 돌리기가 먼저였으면 뒤의 지우기는 기다리는 중인 평가를
본다.
"""

from __future__ import annotations

from collections.abc import AsyncGenerator, Mapping, Sequence
from contextlib import asynccontextmanager
from dataclasses import dataclass, replace
from datetime import datetime
from typing import Literal
from uuid import UUID, uuid4

import anyio
import anyio.to_thread
from pydantic import TypeAdapter

from agent_os.core.ports import Clock, PluginError, PluginKey, PluginSource, Trace
from agent_os.evaluation.approvals import (
    ApprovableTool,
    ApprovedTool,
    approvable_tools,
    approved_tools_of,
    stored_tools,
)
from agent_os.evaluation.checks import PhraseCheckResult, ToolCheckResult
from agent_os.evaluation.content import EvaluationItem, Problem
from agent_os.evaluation.fingerprint import (
    ChangedCount,
    changed_since,
    judge_fingerprint,
    settings_fingerprint,
)
from agent_os.evaluation.judging import Verdict, instructions_for
from agent_os.evaluation.ports import EvaluationTraces, WorkerLock
from agent_os.evaluation.reading import SourceOutcome
from agent_os.evaluation.retrieval import EvidenceResult
from agent_os.evaluation.slots import (
    SlotKey,
    being_judged,
    in_run_order,
    needs_rerun,
    remaining_slots,
    results_by_slot,
    unanswered_count,
)
from agent_os.evaluation.store import (
    AttemptFailureCause,
    EvaluationState,
    EvaluationStore,
    EvaluationWork,
    Interruption,
    StoredAttempt,
    StoredEvaluation,
    StoredVerdict,
    StoredVersion,
    VersionSummary,
)
from agent_os.evaluation.summary import (
    CheckOutcome,
    Numbers,
    agreement,
    check_outcome,
    phrases_of,
    reading_of,
    remaining_seconds,
    summarize,
    tools_of,
    unread_pieces,
)
from agent_os.evaluation.verdicts import (
    Correctness,
    HumanVerdicts,
    by_run,
    counted_correct,
    human_of,
)
from agent_os.sdk import PluginKind, PluginManifest, PluginName, RunId

# 반복 횟수의 끝. 시작하는 본문이 1부터 여기까지를 받는다
MAX_ROUNDS = 5
_FIRST_ROUNDS = 1
_FIRST_PASS = 1
_RACED = "그사이 평가의 상태가 바뀌었다. 새로 고친 뒤 다시 누른다"
_DELETABLE: frozenset[EvaluationState] = frozenset({"finished", "interrupted"})
_DENIED: TypeAdapter[dict[str, int]] = TypeAdapter(dict[str, int])

type ItemFilter = Literal[
    "all", "finished", "remaining", "failed", "incorrect", "unexpected", "varied"
]


class EvaluationAbsent(Exception):
    """그런 평가가 없다."""


class EvaluationRunAbsent(Exception):
    """그 평가에 그런 실행이 없다."""


class EvaluationConflict(Exception):
    """평가의 상태가 요청을 허락하지 않는다. 글은 까닭이다."""


class EvaluationNotDeletable(Exception):
    """끝났거나 중단된 평가만 지운다. 기다리는 중, 도는 중, 중지하는 중인 평가는 지우지 않는다."""


class TargetAbsent(Exception):
    """시작이 가리키거나 다시 돌릴 때 쓸 세트, 판, 에이전트, 모델 가운데 없는 것이 있다. 글은 무엇이
    없는지다."""


class StartRejected(Exception):
    """본문의 뜻이 맞지 않는다. 저장된 세트나 매니페스트를 읽어야 아는 것이다."""

    def __init__(self, problem: Problem) -> None:
        super().__init__(problem.reason)
        self.problem = problem


class TargetDisabled(Exception):
    """에이전트나 그 연결과 스킬, 모델 가운데 꺼진 것이 있다. 글은 무엇이 꺼졌는지다."""


@dataclass(frozen=True)
class ModelCard:
    """운영자가 적는 모델카드 값. 셋 다 비울 수 있다."""

    license: str | None = None
    quantization: str | None = None
    gpu: str | None = None


@dataclass(frozen=True)
class NewEvaluation:
    set_id: UUID
    version: int
    agent: str
    model: str | None
    model_card: ModelCard
    rounds: int
    approved_tools: tuple[ApprovedTool, ...] = ()
    # 판정 기준이 하나라도 든 판이면 있어야 하고, 하나도 없으면 없어야 한다
    judge_model: str | None = None


@dataclass(frozen=True)
class EvaluationAgent:
    """평가를 시작하며 고를 것. `servers`는 그 에이전트가 쓰는 연결의 이름들이다."""

    servers: tuple[str, ...]
    tools: tuple[ApprovableTool, ...]


@dataclass(frozen=True)
class Accuracy:
    """평가의 줄에 보이는 정답률. 모든 자리를 한 번씩 돌았을 때만 센다."""

    correct: int
    counted: int
    # 답이 없거나 판정 모델이 판정하지 못했고 사람도 적지 않아 판정이 없는 판정 기준 자리
    unjudged: int


@dataclass(frozen=True)
class EvaluationRow:
    """평가의 줄에 보이는 값. `ahead`는 도는 차례에서 앞에 있는 평가의 수이고 차례에 없으면
    없다."""

    id: UUID
    set_id: UUID
    set_name: str
    version: int
    agent: str
    model: str
    rounds: int
    state: EvaluationState
    interruption: Interruption | None
    ahead: int | None
    started_at: datetime
    started_by: str
    slot_count: int
    finished_count: int
    failed_count: int
    # 다시 돌리기를 누르면 실행할 자리의 수. 끝난 평가가 아니면 0이다
    retry_runs: int
    has_approved_tools: bool
    judge_model: str | None
    criterion_count: int
    # 다시 돌리기를 누르면 판정만 다시 받을 답의 수. 끝난 평가가 아니면 0이다
    retry_verdicts: int
    accuracy: Accuracy | None


@dataclass(frozen=True)
class DeniedTool:
    tool: str
    count: int


@dataclass(frozen=True)
class EvaluationDetail:
    row: EvaluationRow
    worker_running: bool
    record: StoredEvaluation
    denied_tools: tuple[DeniedTool, ...]
    numbers: Numbers
    # 성공한 검색이 있었는데 평가 전체에서 조각을 하나도 읽지 못했다
    unread_pieces: bool
    # 시작할 때와 다른 지문으로 돈 시도와, 판정 모델의 지문이 다른 판정. 다른 것이 없으면 없다
    settings_changed: ChangedCount | None
    judge_changed: ChangedCount | None
    # 도는 평가가 아니거나 끝난 시도가 모자라면 없다
    remaining_seconds: int | None


@dataclass(frozen=True)
class EvaluationListing:
    """도는 것과 기다리는 것 전부와 나머지의 한 쪽."""

    worker_running: bool
    total: int
    active: tuple[EvaluationRow, ...]
    page: tuple[EvaluationRow, ...]


@dataclass(frozen=True)
class AttemptView:
    round: int
    attempt: int
    run_id: str | None
    failure_cause: AttemptFailureCause | None
    failure_text: str | None


@dataclass(frozen=True)
class Checks:
    """시도 하나를 재고 검사한 것. 재지 않은 것은 비었다."""

    tool_failure: bool | None = None
    search_count: int | None = None
    evidence: EvidenceResult | None = None
    source: SourceOutcome | None = None
    unlisted_source: bool | None = None
    tools: ToolCheckResult | None = None
    phrases: PhraseCheckResult | None = None
    duration_ms: int | None = None
    # 모델의 판정과, 판정 모델이 판정하지 못한 까닭과, 사람의 판정
    verdict: Verdict | None = None
    unjudged_reason: str | None = None
    human_verdict: StoredVerdict | None = None


@dataclass(frozen=True)
class RunView:
    """실행 하나. 시도의 값과 그 항목의 정의와 같은 자리의 시도들과 실행 기록이다. 기록이 없으면
    `trace`가 비었다."""

    item: EvaluationItem
    attempt: AttemptView
    answered: bool | None
    checks: Checks
    tool_call_count: int | None
    model_call_count: int | None
    input_tokens: int | None
    output_tokens: int | None
    attempts: tuple[AttemptView, ...]
    trace: Trace | None


@dataclass(frozen=True)
class RoundView:
    """항목의 한 회차. 그 자리에서 마지막으로 끝난 시도의 값이고, 끝난 시도가 없으면
    `attempt`가 비었다."""

    round: int
    attempt: int | None
    answered: bool | None
    checks: Checks


@dataclass(frozen=True)
class ItemView:
    """항목의 줄. 검사 결과와 걸린 시간은 회차마다 있다."""

    item_id: str
    type: str | None
    request: str
    evidence_count: int
    attempts: tuple[AttemptView, ...]
    rounds: tuple[RoundView, ...]


@dataclass(frozen=True)
class ItemCounts:
    all: int
    finished: int
    remaining: int
    failed: int
    incorrect: int
    unexpected: int
    varied: int


@dataclass(frozen=True)
class ItemsPage:
    counts: ItemCounts
    items: tuple[ItemView, ...]


class EvaluationAdmin:
    """관리 API가 평가에 하는 일."""

    def __init__(
        self,
        store: EvaluationStore,
        plugins: PluginSource,
        clock: Clock,
        worker_lock: WorkerLock,
        product_version: str,
        traces: EvaluationTraces,
    ) -> None:
        self._store = store
        self._plugins = plugins
        self._clock = clock
        self._worker_lock = worker_lock
        self._product_version = product_version
        self._traces = traces
        # worker의 잠금은 서버 안에서 한 번에 요청 하나만 건다. 둘이 겹치면 서로를 worker로 본다
        self._hold_gate = anyio.Lock()
        self._holding = False

    async def start(self, new: NewEvaluation, actor: str) -> EvaluationRow:
        """검사는 없는 것, 본문의 뜻, 꺼진 것의 차례다. 판정 모델을 받으면 실제로 쓸 지시문 전체를
        평가의 줄에 적어, 이어 돌리기와 다시 돌리기도 그 글을 쓴다."""
        async with self._store.transaction() as work:
            # 지우는 요청도 이 줄을 잠그므로 검사와 넣기 사이에 세트가 사라지지 않는다
            found = await work.lock_set(new.set_id)
            if found is None:
                raise TargetAbsent("그런 평가 세트가 없다")
            version = (
                None
                if new.version > found.latest_version
                else await work.find_version(new.set_id, new.version)
            )
            if version is None:
                raise TargetAbsent("그런 판이 없다")
            agent = self._plugins.read_manifest(PluginKind.AGENT, PluginName(new.agent))
            if agent is None:
                raise TargetAbsent("그런 에이전트가 없다")
            named = None if new.model is None else self._model(PluginName(new.model))
            if new.model is not None and named is None:
                raise TargetAbsent("그런 모델이 없다")
            judge = None if new.judge_model is None else self._model(PluginName(new.judge_model))
            if new.judge_model is not None and judge is None:
                raise TargetAbsent("그런 판정 모델이 없다")
            if not version.items:
                raise StartRejected(Problem(("version",), "항목이 없는 판이다"))
            judged = version.criterion_count > 0
            if judged != (judge is not None):
                reason = (
                    "판정 기준이 든 판에는 판정 모델을 적는다"
                    if judged
                    else "판정 기준이 없는 판에는 판정 모델을 적지 않는다"
                )
                raise StartRejected(Problem(("judge_model",), reason))
            if agent.model is not None and new.model is not None:
                raise StartRejected(
                    Problem(("model",), "매니페스트가 모델을 정한 에이전트에는 모델을 적지 않는다")
                )
            model = named if agent.model is None else self._model(agent.model)
            if model is None:
                if agent.model is None:
                    raise StartRejected(
                        Problem(("model",), "모델을 정하지 않은 에이전트에는 모델을 적는다")
                    )
                raise PluginError(f"모델 플러그인이 없다: {agent.model}")
            self._check_enabled(agent, model.name)
            if judge is not None:
                self._check_judge_enabled(judge.name)
            now = self._clock.now()
            evaluation = StoredEvaluation(
                id=uuid4(),
                set_id=new.set_id,
                set_version=new.version,
                agent=agent.name,
                agent_version=agent.version,
                model=model.name,
                model_id=model.model_id,
                model_version=model.version,
                judge_model=None if judge is None else judge.name,
                judge_model_id=None if judge is None else judge.model_id,
                rounds=new.rounds,
                approved_tools=stored_tools(new.approved_tools),
                license=new.model_card.license,
                quantization=new.model_card.quantization,
                gpu=new.model_card.gpu,
                agent_os_version=self._product_version,
                judge_instructions=None if judge is None else instructions_for(version.settings),
                settings_fingerprint=settings_fingerprint(self._plugins, agent.name, model.name),
                judge_fingerprint=(
                    None if judge is None else judge_fingerprint(self._plugins, judge.name)
                ),
                state="queued",
                interruption=None,
                pass_number=_FIRST_PASS,
                queued_at=now,
                started_at=now,
                started_by=actor,
                last_run_by=None,
                finished_at=None,
            )
            await work.add_evaluation(evaluation)
            everything = await work.list_evaluations(None)
            (row,) = await evaluation_rows(work, [evaluation], _positions(everything))
            return row

    def read_agent(self, name: str) -> EvaluationAgent:
        """그 에이전트의 연결과, 승인을 묻거나 막히는 도구 가운데 이름이 적힌 것."""
        agent = self._plugins.read_manifest(PluginKind.AGENT, PluginName(name))
        if agent is None:
            raise TargetAbsent("그런 에이전트가 없다")
        return EvaluationAgent(
            servers=agent.mcp, tools=approvable_tools(self._plugins.read_rules(), agent)
        )

    async def has_approved_tools(self, evaluation_id: UUID) -> bool:
        """평가를 시작하며 도구를 골랐는지. 고른 것은 바뀌지 않아 잠그지 않고 읽는다."""
        async with self._store.transaction() as work:
            record = await work.find_evaluation(evaluation_id)
        if record is None:
            raise EvaluationAbsent
        return bool(approved_tools_of(record.approved_tools))

    async def stop(self, evaluation_id: UUID) -> EvaluationRow:
        """기다리던 평가는 바로 중단됨이고, 도는 평가는 지금 도는 자리가 끝난 뒤에 듣는다. worker가
        떠 있지 않으면 도는 중이던 것과 중지하는 중이던 것도 바로 중단됨이다."""
        async with self._without_worker() as absent, self._store.transaction() as work:
            record = await locked_evaluation(work, evaluation_id)
            return await _changed(work, record, _stopped(record, worker_absent=absent))

    async def resume(self, evaluation_id: UUID, actor: str) -> EvaluationRow:
        """중단된 평가를 같은 바퀴로 줄의 끝에 세운다. 실행할 자리가 남았으면 에이전트 쪽을, 받을
        판정이 남았으면 판정 모델을 본다."""
        async with self._store.transaction() as work:
            record = await locked_evaluation(work, evaluation_id)
            if record.state != "interrupted":
                raise EvaluationConflict("중단된 평가만 이어 돌린다")
            version = await version_of(work, record)
            attempts = await work.list_attempts([record.id])
            humans = by_run(await work.list_verdicts([record.id]))
            # 끝난 때가 없는 시도의 자리는 worker가 집을 때 실패로 닫고 이번 바퀴에 실행하지 않는다
            cut_off = {(one.item_id, one.round) for one in attempts if one.ended_at is None}
            left = [
                slot
                for slot in remaining_slots(version.items, record, attempts, humans)
                if slot.key not in cut_off
            ]
            self._check_usable(
                record,
                to_run=[slot.key for slot in left if slot.judge_only is None],
                to_judge=[slot.key for slot in left if slot.item.criterion is not None],
            )
            pass_number = record.pass_number or _FIRST_PASS
            return await _changed(work, record, self._queued(record, actor, pass_number))

    async def retry(self, evaluation_id: UUID, actor: str) -> EvaluationRow:
        """끝난 평가의 바퀴를 하나 늘려 줄의 끝에 세운다. 답이 없는 자리와 도구 실패인 자리를
        worker가 새로 실행하고, 판정을 받지 못한 답은 판정만 다시 받는다."""
        async with self._store.transaction() as work:
            record = await locked_evaluation(work, evaluation_id)
            if record.state != "finished":
                raise EvaluationConflict("끝난 평가만 다시 돌린다")
            version = await version_of(work, record)
            results = results_by_slot(await work.list_attempts([record.id]))
            humans = by_run(await work.list_verdicts([record.id]))
            criteria = {item.id for item in version.items if item.criterion is not None}
            reruns = [key for key, result in results.items() if needs_rerun(result)]
            unjudged = _unjudged_answers(results, humans)
            if not reruns and not unjudged:
                raise EvaluationConflict("다시 돌릴 실패한 항목이나 다시 받을 판정이 없다")
            judged = [key for key in reruns if key[0] in criteria]
            self._check_usable(record, to_run=reruns, to_judge=[*unjudged, *judged])
            pass_number = (record.pass_number or _FIRST_PASS) + 1
            return await _changed(work, record, self._queued(record, actor, pass_number))

    def _queued(self, record: StoredEvaluation, actor: str, pass_number: int) -> StoredEvaluation:
        return replace(
            record,
            state="queued",
            interruption=None,
            pass_number=pass_number,
            queued_at=self._clock.now(),
            last_run_by=actor,
            finished_at=None,
        )

    def _check_usable(
        self, record: StoredEvaluation, *, to_run: Sequence[SlotKey], to_judge: Sequence[SlotKey]
    ) -> None:
        """이번에 쓸 것을 시작과 같은 규칙으로 본다. 실행할 자리(`to_run`)가 있으면 에이전트와
        모델과
        연결과 스킬을, 받을 판정(`to_judge`)이 있으면 판정 모델을 본다. 판정만 받으면 에이전트가
        꺼져 있어도 된다. 없는 것(404)을 모두 본 뒤에 꺼진 것(409)을 본다."""
        agent = self._recorded_agent(record) if to_run else None
        judge = self._recorded_judge(record) if to_judge else None
        if agent is not None:
            self._check_enabled(*agent)
        if judge is not None:
            self._check_judge_enabled(judge)

    def _recorded_agent(self, record: StoredEvaluation) -> tuple[PluginManifest, PluginName]:
        """평가가 적어 둔 에이전트와 그것이 쓸 모델. 매니페스트가 모델을 정한 에이전트는 그 모델로
        돈다."""
        agent = self._plugins.read_manifest(PluginKind.AGENT, PluginName(record.agent))
        if agent is None:
            raise TargetAbsent("그런 에이전트가 없다")
        model = self._model(agent.model or PluginName(record.model))
        if model is None:
            if agent.model is None:
                raise TargetAbsent("그런 모델이 없다")
            raise PluginError(f"모델 플러그인이 없다: {agent.model}")
        return agent, model.name

    def _recorded_judge(self, record: StoredEvaluation) -> PluginName | None:
        if record.judge_model is None:
            return None
        judge = self._model(PluginName(record.judge_model))
        if judge is None:
            raise TargetAbsent("그런 판정 모델이 없다")
        return judge.name

    def _check_judge_enabled(self, judge: PluginName) -> None:
        key = PluginKey(kind=PluginKind.MODEL, name=judge)
        if key in self._plugins.read_disabled():
            raise TargetDisabled(f"꺼진 플러그인이다: {key.kind} {key.name}")

    def _worker_running(self) -> bool:
        # 서버가 쥔 동안에는 worker가 뜨지 못하고, 그 잠금을 worker로 읽지 않는다
        return False if self._holding else self._worker_lock.worker_running()

    @asynccontextmanager
    async def _without_worker(self) -> AsyncGenerator[bool]:
        """worker가 떠 있지 않은지를 주고, 떠 있지 않으면 나갈 때까지 worker가 뜨지 못하게 한다."""
        async with self._hold_gate:
            hold = self._worker_lock.try_hold()
            self._holding = hold is not None
            try:
                yield hold is not None
            finally:
                self._holding = False
                if hold is not None:
                    hold.release()

    def _model(self, name: PluginName) -> PluginManifest | None:
        return self._plugins.read_manifest(PluginKind.MODEL, name)

    def _check_enabled(self, agent: PluginManifest, model: PluginName) -> None:
        """에이전트가 쓰는 연결과 스킬이 있는지 읽고, 그 뒤에 꺼진 것을 본다. 없거나 깨진 것은
        요청이 이름을 댄 것이 아니라 서버의 구성이 깨진 것이다."""
        for server in agent.mcp:
            name = PluginName(server)
            if self._plugins.read_manifest(PluginKind.MCP, name) is None:
                raise PluginError(f"mcp 플러그인이 없다: {name}")
        for skill in agent.skills:
            manifest = self._plugins.read_manifest(PluginKind.SKILL, skill)
            if manifest is None or self._plugins.read_skill(skill) is None:
                raise PluginError(f"skill 플러그인이 없다: {skill}")
        disabled = self._plugins.read_disabled()
        keys = [
            PluginKey(kind=PluginKind.AGENT, name=agent.name),
            *(PluginKey(kind=PluginKind.MCP, name=PluginName(server)) for server in agent.mcp),
            PluginKey(kind=PluginKind.MODEL, name=model),
            *(PluginKey(kind=PluginKind.SKILL, name=skill) for skill in agent.skills),
        ]
        for key in keys:
            if key in disabled:
                raise TargetDisabled(f"꺼진 플러그인이다: {key.kind} {key.name}")

    async def listing(
        self, *, after: tuple[datetime, UUID] | None, limit: int, set_id: UUID | None
    ) -> EvaluationListing:
        """도는 것과 기다리는 것은 도는 차례로 모두, 나머지는 최근에 시작한 것부터 한 쪽이다."""
        async with self._store.snapshot() as work:
            everything = await work.list_evaluations(None)
            order = in_run_order(everything)
            ahead = {one.id: index for index, one in enumerate(order)}
            wanted = [one for one in everything if set_id is None or one.set_id == set_id]
            active = [one for one in order if set_id is None or one.set_id == set_id]
            rest = sorted(
                (one for one in wanted if one.id not in ahead),
                key=_newest_key,
                reverse=True,
            )
            if after is not None:
                rest = [one for one in rest if _newest_key(one) < after]
            return EvaluationListing(
                worker_running=self._worker_running(),
                total=len(wanted),
                active=tuple(await evaluation_rows(work, active, ahead)),
                page=tuple(await evaluation_rows(work, rest[:limit], ahead)),
            )

    async def read(self, evaluation_id: UUID) -> EvaluationDetail:
        async with self._store.snapshot() as work:
            everything = await work.list_evaluations(None)
            record = next((one for one in everything if one.id == evaluation_id), None)
            if record is None:
                raise EvaluationAbsent
            (row,) = await evaluation_rows(work, [record], _positions(everything))
            version = await version_of(work, record)
            attempts = await work.list_attempts([record.id])
            humans = by_run(await work.list_verdicts([record.id]))
        rounds = record.rounds or _FIRST_ROUNDS
        return EvaluationDetail(
            row=row,
            worker_running=self._worker_running(),
            record=record,
            denied_tools=denied_tools_of(attempts),
            numbers=summarize(version.items, rounds, version.settings.reading, attempts, humans),
            unread_pieces=unread_pieces(attempts),
            settings_changed=settings_changed_of(record, attempts),
            judge_changed=judge_changed_of(record, attempts),
            remaining_seconds=(
                _remaining(version.items, record, attempts, humans)
                if record.state == "running"
                else None
            ),
        )

    async def delete(self, evaluation_id: UUID) -> None:
        """끝났거나 중단된 평가를 실행 기록까지 지운다. 상태는 줄을 잠근 뒤에 본다."""
        async with self._store.transaction() as work:
            record = await work.lock_evaluation(evaluation_id)
            if record is None:
                raise EvaluationAbsent
            if record.state not in _DELETABLE:
                raise EvaluationNotDeletable
            await self._traces.remove(evaluation_id)
            await work.delete_evaluation(evaluation_id)

    async def items(self, evaluation_id: UUID, show: ItemFilter) -> ItemsPage:
        async with self._store.snapshot() as work:
            record = await work.find_evaluation(evaluation_id)
            if record is None:
                raise EvaluationAbsent
            version = await version_of(work, record)
            attempts = await work.list_attempts([record.id])
            humans = by_run(await work.list_verdicts([record.id]))
        rounds = record.rounds or _FIRST_ROUNDS
        results = results_by_slot(attempts)
        views: list[tuple[ItemView, set[ItemFilter]]] = []
        for item in version.items:
            kinds: set[ItemFilter] = {"all"}
            for number in range(1, rounds + 1):
                result = results.get((item.id, number))
                if result is None:
                    kinds.add("remaining")
                    continue
                kinds.add("finished")
                if not result.answered:
                    kinds.add("failed")
                if counted_correct(result, humans) is Correctness.WRONG:
                    kinds.add("incorrect")
                if check_outcome(item, result) is CheckOutcome.FAILED:
                    kinds.add("unexpected")
            if False in agreement(item, rounds, results).values():
                kinds.add("varied")
            views.append((_item_view(item, rounds, attempts, results, humans), kinds))
        counts = ItemCounts(
            all=len(views),
            finished=sum("finished" in kinds for _, kinds in views),
            remaining=sum("remaining" in kinds for _, kinds in views),
            failed=sum("failed" in kinds for _, kinds in views),
            incorrect=sum("incorrect" in kinds for _, kinds in views),
            unexpected=sum("unexpected" in kinds for _, kinds in views),
            varied=sum("varied" in kinds for _, kinds in views),
        )
        return ItemsPage(counts=counts, items=tuple(view for view, kinds in views if show in kinds))

    async def read_run(self, evaluation_id: UUID, run_id: RunId) -> RunView:
        """그 실행이 그 평가의 시도인지를 표에서 먼저 보고, 맞을 때만 평가의 트레이스를 연다."""
        async with self._store.snapshot() as work:
            record = await work.find_evaluation(evaluation_id)
            if record is None:
                raise EvaluationAbsent
            version = await version_of(work, record)
            attempts = await work.list_attempts([record.id])
            humans = by_run(await work.list_verdicts([record.id]))
        found = next((each for each in attempts if each.run_id == run_id), None)
        if found is None:
            raise EvaluationRunAbsent
        (item,) = (one for one in version.items if one.id == found.item_id)
        slot = [each for each in attempts if (each.item_id, each.round) == (item.id, found.round)]
        return RunView(
            item=item,
            attempt=_attempt_view(found),
            answered=found.answered,
            checks=_checks(found, humans),
            tool_call_count=found.tool_call_count,
            model_call_count=found.model_call_count,
            input_tokens=found.input_tokens,
            output_tokens=found.output_tokens,
            attempts=tuple(_attempt_view(each) for each in slot),
            # 기록은 파일이라 클 수 있어, 읽는 동안 다른 요청이 서지 않게 다른 스레드에서 읽는다
            trace=await anyio.to_thread.run_sync(
                self._traces.for_evaluation(evaluation_id).read, run_id
            ),
        )


async def locked_evaluation(work: EvaluationWork, evaluation_id: UUID) -> StoredEvaluation:
    """평가를 읽고 트랜잭션이 끝날 때까지 그 줄을 잠근다. 끝났거나 중단된 평가를 바꾸는 길이
    지우기와 같은 줄을 잠근다. 중지도 잠근다. 읽은 줄 전체를 다시 적는데 조건은 상태뿐이라, 그사이
    평가가 한 바퀴를 더 돌면 바퀴 번호와 실행 계정이 옛 값으로 돌아간다."""
    record = await work.lock_evaluation(evaluation_id)
    if record is None:
        raise EvaluationAbsent
    return record


def _stopped(record: StoredEvaluation, *, worker_absent: bool) -> StoredEvaluation:
    """중지를 누른 평가의 다음 모양."""
    if record.state in ("finished", "interrupted"):
        raise EvaluationConflict("멈출 것이 없다. 끝났거나 이미 중단된 평가다")
    if record.state == "queued" or worker_absent:
        return replace(record, state="interrupted", interruption="stopped")
    if record.state == "stopping":
        raise EvaluationConflict("이미 중지하는 중이다")
    return replace(record, state="stopping")


async def _changed(
    work: EvaluationWork, before: StoredEvaluation, after: StoredEvaluation
) -> EvaluationRow:
    """읽었던 상태일 때만 고쳐 적고 바뀐 평가의 줄을 준다."""
    if not await work.replace_evaluation(after, expected=before.state):
        raise EvaluationConflict(_RACED)
    everything = await work.list_evaluations(None)
    (row,) = await evaluation_rows(work, [after], _positions(everything))
    return row


async def version_of(work: EvaluationWork, record: StoredEvaluation) -> StoredVersion:
    version = await work.find_version(record.set_id, record.set_version)
    if version is None:
        raise AssertionError("평가가 가리키는 판은 외래 키가 지킨다")
    return version


def _newest_key(evaluation: StoredEvaluation) -> tuple[datetime, UUID]:
    return (evaluation.started_at, evaluation.id)


def _positions(evaluations: Sequence[StoredEvaluation]) -> dict[UUID, int]:
    """도는 것과 기다리는 것의 차례. 끝난 것은 없다."""
    return {one.id: index for index, one in enumerate(in_run_order(evaluations))}


async def evaluation_rows(
    work: EvaluationWork,
    evaluations: Sequence[StoredEvaluation],
    ahead: dict[UUID, int],
    *,
    read: tuple[Sequence[StoredAttempt], HumanVerdicts] | None = None,
) -> list[EvaluationRow]:
    """`read`는 부르는 쪽이 이미 읽은 시도와 사람의 판정이다. 주면 다시 읽지 않는다."""
    names: dict[UUID, str] = {}
    summaries: dict[tuple[UUID, int], VersionSummary] = {}
    for set_id in {one.set_id for one in evaluations}:
        found = await work.find_set(set_id)
        if found is None:
            raise AssertionError("평가가 있는 세트는 지워지지 않는다")
        names[set_id] = found.name
        for summary in await work.list_versions(set_id):
            summaries[(set_id, summary.version)] = summary
    if read is None:
        ids = [one.id for one in evaluations]
        read = (await work.list_attempts(ids), by_run(await work.list_verdicts(ids)))
    attempts, humans = read
    rows: list[EvaluationRow] = []
    for one in evaluations:
        results = results_by_slot([each for each in attempts if each.evaluation_id == one.id])
        rounds = one.rounds or _FIRST_ROUNDS
        summary = summaries[(one.set_id, one.set_version)]
        slot_count = summary.item_count * rounds
        # 정답률은 판정 기준이 든 판을 다 돌아야 나온다. 그때만 그 판의 항목을 읽는다
        accuracy = None
        if summary.criterion_count > 0 and len(results) == slot_count:
            version = await version_of(work, one)
            accuracy = _accuracy(version.items, results, slot_count, humans)
        finished = one.state == "finished"
        rows.append(
            EvaluationRow(
                id=one.id,
                set_id=one.set_id,
                set_name=names[one.set_id],
                version=one.set_version,
                agent=one.agent,
                model=one.model,
                rounds=rounds,
                state=one.state,
                interruption=one.interruption,
                ahead=ahead.get(one.id),
                started_at=one.started_at,
                started_by=one.started_by,
                slot_count=slot_count,
                finished_count=len(results),
                failed_count=unanswered_count(results.values()),
                retry_runs=sum(map(needs_rerun, results.values())) if finished else 0,
                judge_model=one.judge_model,
                criterion_count=summary.criterion_count,
                retry_verdicts=len(_unjudged_answers(results, humans)) if finished else 0,
                accuracy=accuracy,
                has_approved_tools=bool(approved_tools_of(one.approved_tools)),
            )
        )
    return rows


def _unjudged_answers(
    results: Mapping[tuple[str, int], StoredAttempt], humans: HumanVerdicts
) -> list[tuple[str, int]]:
    """판정 모델이 판정하지 못해 판정만 다시 받을 답의 자리. 다시 실행할 자리는 실행한 뒤에
    판정을 받으므로 빠지고, 사람이 판정을 적은 답은 다시 부르지 않는다."""
    return [
        key
        for key, result in results.items()
        if result.unjudged_reason is not None
        and human_of(result, humans) is None
        and not needs_rerun(result)
    ]


def _remaining(
    items: Sequence[EvaluationItem],
    record: StoredEvaluation,
    attempts: Sequence[StoredAttempt],
    humans: HumanVerdicts,
) -> int | None:
    """도는 중인 자리와 판정을 받는 자리도 아직 끝나지 않았으므로 남은 자리에 센다."""
    left = [
        *remaining_slots(items, record, attempts, humans),
        *being_judged(items, record, attempts, humans),
    ]
    return remaining_seconds(left, attempts)


def _accuracy(
    items: Sequence[EvaluationItem],
    results: Mapping[tuple[str, int], StoredAttempt],
    slot_count: int,
    humans: HumanVerdicts,
) -> Accuracy | None:
    """판정 기준이 없거나 돌지 않은 자리가 있으면 없다."""
    criteria = {item.id for item in items if item.criterion is not None}
    if not criteria or len(results) < slot_count:
        return None
    judged = [result for (item_id, _), result in results.items() if item_id in criteria]
    values = [counted_correct(result, humans) for result in judged]
    counted = [each for each in values if each is not Correctness.UNJUDGED]
    return Accuracy(
        correct=counted.count(Correctness.CORRECT),
        counted=len(counted),
        unjudged=sum(
            not result.answered
            or (result.unjudged_reason is not None and human_of(result, humans) is None)
            for result in judged
        ),
    )


def settings_changed_of(
    record: StoredEvaluation, attempts: Sequence[StoredAttempt]
) -> ChangedCount | None:
    """시작할 때와 다른 지문으로 돈 시도의 수."""
    return changed_since(
        record.settings_fingerprint, (one.settings_fingerprint for one in attempts)
    )


def judge_changed_of(
    record: StoredEvaluation, attempts: Sequence[StoredAttempt]
) -> ChangedCount | None:
    """판정 모델의 지문이 시작할 때와 다른 판정의 수. 자리의 결과에 남은 판정만 센다."""
    return changed_since(
        record.judge_fingerprint,
        (
            one.judge_fingerprint
            for one in results_by_slot(attempts).values()
            if one.model_correct is not None
        ),
    )


def denied_tools_of(attempts: Sequence[StoredAttempt]) -> tuple[DeniedTool, ...]:
    total: dict[str, int] = {}
    for attempt in attempts:
        if attempt.denied_tools is None:
            continue
        for tool, count in _DENIED.validate_python(attempt.denied_tools).items():
            total[tool] = total.get(tool, 0) + count
    return tuple(DeniedTool(tool, total[tool]) for tool in sorted(total))


def _item_view(
    item: EvaluationItem,
    rounds: int,
    attempts: Sequence[StoredAttempt],
    results: Mapping[tuple[str, int], StoredAttempt],
    humans: HumanVerdicts,
) -> ItemView:
    return ItemView(
        item_id=item.id,
        type=item.type,
        request=item.request,
        evidence_count=len(item.evidence),
        attempts=tuple(_attempt_view(each) for each in attempts if each.item_id == item.id),
        rounds=tuple(
            _round_view(number, results.get((item.id, number)), humans)
            for number in range(1, rounds + 1)
        ),
    )


def _round_view(number: int, result: StoredAttempt | None, humans: HumanVerdicts) -> RoundView:
    if result is None:
        return RoundView(round=number, attempt=None, answered=None, checks=Checks())
    return RoundView(
        round=number,
        attempt=result.attempt,
        answered=result.answered,
        checks=_checks(result, humans),
    )


def _attempt_view(attempt: StoredAttempt) -> AttemptView:
    return AttemptView(
        round=attempt.round,
        attempt=attempt.attempt,
        run_id=attempt.run_id,
        failure_cause=attempt.failure_cause,
        failure_text=attempt.failure_text,
    )


def _checks(attempt: StoredAttempt, humans: HumanVerdicts) -> Checks:
    read = reading_of(attempt)
    return Checks(
        tool_failure=attempt.tool_failure,
        search_count=attempt.search_count,
        evidence=None if read is None else read.evidence,
        source=None if read is None else read.source,
        unlisted_source=None if read is None else read.unlisted_source,
        tools=tools_of(attempt),
        phrases=phrases_of(attempt),
        duration_ms=attempt.duration_ms,
        verdict=verdict_of(attempt),
        unjudged_reason=attempt.unjudged_reason,
        human_verdict=human_of(attempt, humans),
    )


def verdict_of(attempt: StoredAttempt) -> Verdict | None:
    if attempt.model_correct is None:
        return None
    return Verdict(
        correct=attempt.model_correct,
        ungrounded=attempt.model_ungrounded,
        reason=attempt.model_reason or "",
    )
