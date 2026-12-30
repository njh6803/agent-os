"""평가의 HTTP 모양과 라우터: 목록, 시작, 중지, 이어 돌리기, 다시 돌리기, 읽기, 항목 목록,
실행 하나, 지우기, 평가할 에이전트(ADR 0069, 명세 answer-eval "관리 경로와 권한"). 판정할 답과
사람의 판정의 라우트는 `evaluation_answers.py`가 이 라우터에 더한다.

평가를 읽는 경로 넷은 '보기' 권한이, 평가를 바꾸는 경로 다섯(시작, 중지, 이어 돌리기, 다시 돌리기,
지우기)과 평가할 에이전트를 읽는 경로는 '평가 관리'(`manage_evaluations`) 권한이 있는 계정만
부른다. 도구를 미리 승인한 평가의 시작, 이어 돌리기, 다시 돌리기는 '승인 결정' 권한도 있어야 한다.
시작, 중지, 이어 돌리기, 다시 돌리기는 평가를 줄에 적을 뿐 실행은 worker가 일으켜서 202다. 판정과
저장은 `agent_os.evaluation`이 하고 이 모듈은 요청을 풀어 넘기고 답을 모양으로 옮긴다. 모델과 도구
포트는 받지 않는다.

**커서는 실행 목록과 같은 약속이다.** (시작한 때, 평가 식별자)를 JSON으로 적어 패딩 없는
base64url로 감싼 불투명한 글이고, 해독되지 않으면 `query.after`를 가리키는 422다.
"""

from __future__ import annotations

import binascii
import re
from collections.abc import Generator
from contextlib import contextmanager
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Path, Query, Request
from fastapi.exceptions import RequestValidationError
from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    ValidationError,
    field_validator,
)

from agent_os.admin.auth import actor_name
from agent_os.admin.evaluation_sets import StorableBody, rejected
from agent_os.admin.traces import (
    CURSOR_PATTERN,
    TraceEvent,
    b64url_decode,
    b64url_encode,
    trace_detail,
)
from agent_os.core.ports import DEFAULT_LIMIT, MAX_LIMIT
from agent_os.evaluation.approvals import ApprovedTool, WrittenIn, approved_tools_of
from agent_os.evaluation.checks import PhraseCheckResult, ToolCheckResult
from agent_os.evaluation.content import EvaluationItem
from agent_os.evaluation.fingerprint import ChangedCount
from agent_os.evaluation.reading import SourceOutcome
from agent_os.evaluation.retrieval import EvidenceResult
from agent_os.evaluation.run_admin import (
    MAX_ROUNDS,
    AttemptView,
    Checks,
    EvaluationAbsent,
    EvaluationAdmin,
    EvaluationConflict,
    EvaluationDetail,
    EvaluationNotDeletable,
    EvaluationRow,
    EvaluationRunAbsent,
    ItemFilter,
    ItemView,
    ModelCard,
    NewEvaluation,
    RoundView,
    RunView,
    StartRejected,
    TargetAbsent,
    TargetDisabled,
)
from agent_os.evaluation.store import AttemptFailureCause, EvaluationState, Interruption
from agent_os.http.permissions import (
    REQUIRE_PERMISSION,
    check_approval_permission,
    granted_permissions,
)
from agent_os.http.routes import documented_errors
from agent_os.sdk import PLUGIN_NAME_PATTERN, RUN_ID_PATTERN, RunId

EVALUATION_ABSENT_MESSAGE = "그런 평가가 없다"
EVALUATION_RUN_ABSENT_MESSAGE = "이 평가에 그런 실행이 없다"
EVALUATION_NOT_DELETABLE_MESSAGE = "끝났거나 중단된 평가만 지울 수 있다"
MAX_MODEL_CARD_LENGTH = 200
# 판 번호 칸은 32비트 정수다
_MAX_VERSION_NUMBER = 2**31 - 1
_CURSOR = re.compile(CURSOR_PATTERN)

_PluginName = Annotated[str, Field(pattern=PLUGIN_NAME_PATTERN)]
_CardValue = Annotated[str, Field(min_length=1, max_length=MAX_MODEL_CARD_LENGTH)]


class EvaluationModelCard(BaseModel):
    """운영자가 모델카드를 보고 적는 값. 모두 비울 수 있다."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    license: _CardValue | None = None
    quantization: _CardValue | None = None
    gpu: _CardValue | None = None


class EvaluationApprovedTool(BaseModel):
    """미리 승인하는 도구 하나."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    server: _PluginName
    # `*`가 든 이름은 멈춘 실행에 남는 진짜 도구 이름과 같아지지 않는다
    tool: Annotated[str, Field(min_length=1, pattern=r"^[^*]+$")]


class EvaluationStart(StorableBody):
    """시작할 평가. 매니페스트가 모델을 정한 에이전트에는 `model`을 적지 않는다."""

    set_id: UUID
    version: Annotated[int, Field(strict=True, ge=1, le=_MAX_VERSION_NUMBER)]
    agent: _PluginName
    model: _PluginName | None = None
    model_card: EvaluationModelCard = EvaluationModelCard()
    # 같은 항목을 몇 번 돌리는지. 1회차를 모두 돌고 2회차로 넘어간다
    rounds: Annotated[int, Field(strict=True, ge=1, le=MAX_ROUNDS)] = 1
    # 도는 동안 worker가 허가하는 도구. 고르지 않은 도구의 승인은 거부한다
    approved_tools: list[EvaluationApprovedTool] = []
    # 판정 기준이 하나라도 든 판이면 있어야 하고, 하나도 없으면 없어야 한다
    judge_model: _PluginName | None = None


# 판정이 없는 자리는 분모에 없고 `unjudged`가 센다
class EvaluationAccuracy(BaseModel):
    """평가의 정답률."""

    correct: int
    counted: int
    unjudged: int


class EvaluationChangedCount(BaseModel):
    """시작할 때와 지문이 다른 것의 수(`changed`)와 지문이 있는 것의 수(`total`)."""

    changed: int
    total: int


class EvaluationSummaryRow(BaseModel):
    """평가의 줄."""

    id: UUID
    set_id: UUID
    set_name: str
    version: int
    agent: str
    model: str
    rounds: int
    state: EvaluationState
    interruption: Interruption | None
    # 도는 차례에서 앞에 있는 평가의 수. 도는 것도 기다리는 것도 아니면 빈 값
    ahead: int | None
    started_at: AwareDatetime
    started_by: str
    slot_count: int
    finished_count: int
    failed_count: int
    # 다시 돌리기를 누르면 실행할 자리의 수. 끝난 평가가 아니면 0
    retry_runs: int
    # 있으면 이어 돌리기와 다시 돌리기에 '승인 결정' 권한이 든다
    has_approved_tools: bool
    judge_model: str | None
    # 판정 기준이 붙은 항목의 수
    criterion_count: int
    # 다시 돌리기를 누르면 판정만 다시 받을 답의 수. 끝난 평가가 아니면 0
    retry_verdicts: int
    # 판정 기준이 없거나 돌지 않은 자리가 있으면 빈 값
    accuracy: EvaluationAccuracy | None


class EvaluationList(BaseModel):
    """도는 것과 기다리는 것 전부와 나머지의 한 쪽."""

    worker_running: bool
    total: int
    active: list[EvaluationSummaryRow]
    evaluations: list[EvaluationSummaryRow]
    next_cursor: Annotated[str, Field(pattern=CURSOR_PATTERN)] | None


class EvaluationConditions(BaseModel):
    """시작할 때 적은 조건."""

    agent_version: str | None
    model_id: str | None
    model_version: str | None
    model_card: EvaluationModelCard
    agent_os_version: str | None
    approved_tools: list[EvaluationApprovedTool]
    judge_model_id: str | None
    # 판정 모델에 실제로 준 지시문 전체
    judge_instructions: str | None


class EvaluationAgentTool(BaseModel):
    """승인을 묻거나 막히는 도구 하나. `blocked`면 승인해도 부르지 않는다."""

    server: str
    tool: str
    blocked: bool
    # 이름이 적힌 곳. 에이전트의 매니페스트(`manifest`)와 운영자 규칙 파일(`rules`)
    written_in: list[WrittenIn]


class EvaluationAgent(BaseModel):
    """평가를 시작하며 고를 것. `servers`는 그 에이전트가 쓰는 연결의 이름들이다."""

    servers: list[str]
    tools: list[EvaluationAgentTool]


class EvaluationDeniedTool(BaseModel):
    """승인을 거부한 도구와 횟수."""

    tool: str
    count: int


class EvaluationRatio(BaseModel):
    """분자와 분모로 주는 비율."""

    numerator: int
    denominator: int


class EvaluationSearchHits(BaseModel):
    """검색 적중. 첫 검색에서 찾은 수와 다시 검색해 찾은 수다."""

    first: int
    later: int
    denominator: int


class EvaluationTypeRatio(BaseModel):
    """유형 하나에서 기대대로 답한 비율. 유형이 없는 항목의 `type`은 비었다."""

    type: str | None
    numerator: int
    denominator: int


class EvaluationSearchCount(BaseModel):
    """검색을 `searches`번 한 실행의 수. `or_more`면 그 이상을 모두 센다."""

    searches: int
    or_more: bool
    runs: int


# 분모는 모든 회차에서 셀 수 있는 항목이고 분자는 그 가운데 결과가 모두 같은 항목이다
class EvaluationConsistency(BaseModel):
    """검사마다 회차 사이에 결과가 같았던 항목의 비율."""

    search_hit: EvaluationRatio
    source_hit: EvaluationRatio
    tool_check: EvaluationRatio
    phrase_check: EvaluationRatio
    verdict: EvaluationRatio


class EvaluationVerdictCounts(BaseModel):
    """정답률 옆에 적는 수."""

    criterion_slots: int
    # 모델의 판정으로 센 수와 사람의 판정으로 센 수. 겹치지 않는다
    judged_by_model: int
    judged_by_human: int
    # 판정이 없는 자리 가운데 답이 없는 것과 판정 모델이 판정하지 못한 것을 센다. 덜 돈 평가에는
    # 아직 돌지 않았거나 판정을 받기 전인 자리도 있다
    no_answer: int
    not_judged: int
    tool_failure_judged: int


class EvaluationNumbers(BaseModel):
    """평가의 요약 숫자. 비율과 분포는 한 번도 돌지 않은 자리가 있으면 비었다."""

    search_hit: EvaluationSearchHits | None
    source_hit: EvaluationRatio | None
    unlisted_source: EvaluationRatio | None
    unlisted_source_counted: bool
    tool_check: EvaluationRatio | None
    phrase_check: EvaluationRatio | None
    # 1회만 돌렸으면 재지 않아 빈 값이다
    consistency: EvaluationConsistency | None
    types: list[EvaluationTypeRatio] | None
    search_counts: list[EvaluationSearchCount] | None
    tool_failures: int
    # 첫 시도가 실패한 자리의 수와, 다시 실행해 끝난 시도의 수
    first_failed_count: int
    rerun_count: int
    tool_call_count: int
    model_call_count: int
    input_tokens: int
    output_tokens: int
    # 실행과 판정에 든 시간의 합
    duration_ms: int
    # 판정 기준이 붙은 항목이 없으면 넷 다 빈 값이고, 비율 셋은 돌지 않은 자리가 있어도 빈 값이다
    accuracy: EvaluationRatio | None
    ungrounded: EvaluationRatio | None
    verdicts: EvaluationVerdictCounts | None
    # 사람이 본 답이 하나라도 있을 때만 있다. 모델과 사람의 맞나가 같은 수다
    human_agreement: EvaluationRatio | None
    judge_input_tokens: int
    judge_output_tokens: int


class Evaluation(EvaluationSummaryRow):
    """평가 하나."""

    worker_running: bool
    conditions: EvaluationConditions
    denied_tools: list[EvaluationDeniedTool]
    numbers: EvaluationNumbers
    # 성공한 검색이 있었는데 평가 전체에서 조각을 하나도 읽지 못했다
    unread_pieces: bool
    # 시작할 때와 설정의 지문이 다른 시도의 수. 다른 것이 없거나 지문을 적기 전의 평가면 없다
    settings_changed: EvaluationChangedCount | None
    # 시작할 때와 판정 모델의 지문이 다른 판정의 수. 없는 때는 위와 같다
    judge_changed: EvaluationChangedCount | None
    # 몇 번째 바퀴인지. 다시 돌릴 때마다 하나 는다
    pass_number: int
    # 마지막으로 시작하거나 이어 돌리거나 다시 돌린 계정
    last_run_by: str
    # 도는 중이고 끝난 시도가 셋 이상일 때만 있다
    remaining_seconds: int | None


class EvaluationAttemptRow(BaseModel):
    """자리의 시도 하나. 실행을 시작하지 못했으면 `run_id`가 없다."""

    round: int
    attempt: int
    run_id: str | None
    failure_cause: AttemptFailureCause | None
    failure_text: str | None


class EvaluationVerdict(BaseModel):
    """판정 모델의 판정 하나."""

    correct: bool
    # 근거 없는 문장이 섞였나. 읽는 법이 없는 세트에서는 묻지 않아 빈 값
    ungrounded: bool | None
    reason: str


class EvaluationHumanVerdict(BaseModel):
    """사람의 판정 하나."""

    correct: bool
    # 비었으면 섞였나는 모델의 것을 센다
    ungrounded: bool | None
    # 비워 두었으면 빈 글
    reason: str
    account: str
    decided_at: AwareDatetime

    @field_validator("reason", mode="before")
    @classmethod
    def _blank(cls, value: object) -> object:
        return "" if value is None else value


# 재지 않은 것과 항목에 없는 검사의 결과는 빈 값이다
class EvaluationChecks(BaseModel):
    """시도 하나를 재고 검사한 것."""

    tool_failure: bool | None
    search_count: int | None
    evidence: EvidenceResult | None
    source: SourceOutcome | None
    unlisted_source: bool | None
    tools: ToolCheckResult | None
    phrases: PhraseCheckResult | None
    duration_ms: int | None
    verdict: EvaluationVerdict | None
    # 판정 모델이 판정하지 못한 까닭
    unjudged_reason: str | None
    # 있으면 판정으로 세는 것은 이것이다
    human_verdict: EvaluationHumanVerdict | None


class EvaluationItemRound(EvaluationChecks):
    """항목의 한 회차. 마지막으로 끝난 시도의 값이고, 끝난 시도가 없으면 `attempt`가 비었다."""

    round: int
    attempt: int | None
    answered: bool | None


class EvaluationItemRow(BaseModel):
    """항목의 줄. 검사 결과와 걸린 시간은 회차마다 있다."""

    item_id: str
    type: str | None
    request: str
    evidence_count: int
    attempts: list[EvaluationAttemptRow]
    rounds: list[EvaluationItemRound]


class EvaluationItemCounts(BaseModel):
    """거르는 값마다의 항목 수."""

    all: int
    finished: int
    remaining: int
    failed: int
    # 모델이 틀렸다고 판정한 회차가 있는 항목
    incorrect: int
    unexpected: int
    # 2회 이상 돌린 평가에서만 0이 아닐 수 있다
    varied: int


class EvaluationItemList(BaseModel):
    """평가의 항목 목록."""

    counts: EvaluationItemCounts
    items: list[EvaluationItemRow]


class EvaluationRun(EvaluationChecks):
    """평가의 실행 하나. 실행 기록이 없으면 `events`가 비었다."""

    item_id: str
    item: EvaluationItem
    round: int
    attempt: int
    run_id: Annotated[str, Field(pattern=RUN_ID_PATTERN)]
    answered: bool | None
    failure_cause: AttemptFailureCause | None
    failure_text: str | None
    tool_call_count: int | None
    model_call_count: int | None
    input_tokens: int | None
    output_tokens: int | None
    attempts: list[EvaluationAttemptRow]
    events: tuple[TraceEvent, ...] | None


class _CursorWire(BaseModel):
    """커서 안의 JSON."""

    model_config = ConfigDict(extra="forbid", frozen=True, strict=True)

    started_at: AwareDatetime
    evaluation_id: Annotated[UUID, Field(strict=False)]


def _encode_cursor(started_at: datetime, evaluation_id: UUID) -> str:
    wire = _CursorWire(started_at=started_at, evaluation_id=evaluation_id)
    return b64url_encode(wire.model_dump_json().encode())


def _decode_after(text: str | None) -> tuple[datetime, UUID] | None:
    if text is None:
        return None
    try:
        if _CURSOR.fullmatch(text) is None:
            raise ValueError
        wire = _CursorWire.model_validate_json(b64url_decode(text))
        # 날짜 범위의 끝에 가까운 시각은 UTC로 옮기다 `OverflowError`가 난다
        return wire.started_at.astimezone(UTC), wire.evaluation_id
    except (ValueError, binascii.Error, ValidationError, OverflowError):
        detail = {
            "type": "value_error",
            "loc": ("query", "after"),
            "msg": "앞 쪽의 next_cursor가 아니다",
        }
        raise RequestValidationError([detail]) from None


def _summary(row: EvaluationRow) -> EvaluationSummaryRow:
    return EvaluationSummaryRow.model_validate(row, from_attributes=True)


def _changed_count(changed: ChangedCount | None) -> EvaluationChangedCount | None:
    if changed is None:
        return None
    return EvaluationChangedCount.model_validate(changed, from_attributes=True)


def _evaluation(detail: EvaluationDetail) -> Evaluation:
    record = detail.record
    row = _summary(detail.row)
    return Evaluation(
        **row.model_dump(),
        worker_running=detail.worker_running,
        conditions=EvaluationConditions(
            agent_version=record.agent_version,
            model_id=record.model_id,
            model_version=record.model_version,
            model_card=EvaluationModelCard(
                license=record.license, quantization=record.quantization, gpu=record.gpu
            ),
            agent_os_version=record.agent_os_version,
            approved_tools=[
                EvaluationApprovedTool(server=one.server, tool=one.tool)
                for one in approved_tools_of(record.approved_tools)
            ],
            judge_model_id=record.judge_model_id,
            judge_instructions=record.judge_instructions,
        ),
        denied_tools=[
            EvaluationDeniedTool(tool=one.tool, count=one.count) for one in detail.denied_tools
        ],
        numbers=EvaluationNumbers.model_validate(detail.numbers, from_attributes=True),
        unread_pieces=detail.unread_pieces,
        settings_changed=_changed_count(detail.settings_changed),
        judge_changed=_changed_count(detail.judge_changed),
        pass_number=record.pass_number or 1,
        last_run_by=record.last_run_by or record.started_by,
        remaining_seconds=detail.remaining_seconds,
    )


def _item_row(view: ItemView) -> EvaluationItemRow:
    return EvaluationItemRow(
        item_id=view.item_id,
        type=view.type,
        request=view.request,
        evidence_count=view.evidence_count,
        attempts=[_attempt_row(one) for one in view.attempts],
        rounds=[_item_round(one) for one in view.rounds],
    )


def _item_round(view: RoundView) -> EvaluationItemRound:
    return EvaluationItemRound(
        **_checks(view.checks).model_dump(),
        round=view.round,
        attempt=view.attempt,
        answered=view.answered,
    )


def _checks(checks: Checks) -> EvaluationChecks:
    return EvaluationChecks.model_validate(checks, from_attributes=True)


def _attempt_row(view: AttemptView) -> EvaluationAttemptRow:
    return EvaluationAttemptRow.model_validate(view, from_attributes=True)


def _run(run_id: RunId, view: RunView) -> EvaluationRun:
    return EvaluationRun(
        **_checks(view.checks).model_dump(),
        item_id=view.item.id,
        item=view.item,
        round=view.attempt.round,
        attempt=view.attempt.attempt,
        run_id=run_id,
        answered=view.answered,
        failure_cause=view.attempt.failure_cause,
        failure_text=view.attempt.failure_text,
        tool_call_count=view.tool_call_count,
        model_call_count=view.model_call_count,
        input_tokens=view.input_tokens,
        output_tokens=view.output_tokens,
        attempts=[_attempt_row(one) for one in view.attempts],
        events=None if view.trace is None else trace_detail(view.trace).events,
    )


@contextmanager
def _refusals() -> Generator[None]:
    """평가의 상태를 바꾸는 요청을 거절한 까닭을 상태 코드로 옮긴다."""
    try:
        yield
    except EvaluationAbsent:
        raise HTTPException(status_code=404, detail=EVALUATION_ABSENT_MESSAGE) from None
    except TargetAbsent as error:
        raise HTTPException(status_code=404, detail=str(error)) from None
    except (EvaluationConflict, TargetDisabled) as error:
        raise HTTPException(status_code=409, detail=str(error)) from None


def evaluations_router(*, admin: EvaluationAdmin) -> APIRouter:
    """`create_app`이 앱에 붙인다."""
    router = APIRouter(responses=documented_errors(500), dependencies=[REQUIRE_PERMISSION])

    async def _check_decide(evaluation_id: UUID, request: Request) -> None:
        """도구를 미리 승인한 평가를 다시 돌리게 하는 요청은 '승인 결정'도 본다. 없는 평가(404)가
        먼저이고 평가의 상태(409)보다 앞이다. 고른 도구는 바뀌지 않아 뒤의 요청과 다른
        트랜잭션에서 읽는다."""
        if await admin.has_approved_tools(evaluation_id):
            check_approval_permission(granted_permissions(request))

    @router.get(
        "/evaluation-agents/{name:verbatim}",
        operation_id="read_evaluation_agent",
        responses=documented_errors(401, 403, 404, 422),
    )
    async def read_evaluation_agent(
        name: Annotated[str, Path(pattern=PLUGIN_NAME_PATTERN)],
    ) -> EvaluationAgent:
        with _refusals():
            agent = admin.read_agent(name)
        return EvaluationAgent.model_validate(agent, from_attributes=True)

    @router.get(
        "/evaluations",
        operation_id="list_evaluations",
        responses=documented_errors(401, 403, 422),
    )
    async def list_evaluations(
        limit: Annotated[int, Query(ge=1, le=MAX_LIMIT)] = DEFAULT_LIMIT,
        after: Annotated[
            str | None,
            Query(pattern=CURSOR_PATTERN, description="앞 쪽의 next_cursor를 그대로 넘긴다"),
        ] = None,
        set_id: UUID | None = None,
    ) -> EvaluationList:
        listing = await admin.listing(after=_decode_after(after), limit=limit, set_id=set_id)
        page = listing.page
        full = len(page) == limit
        return EvaluationList(
            worker_running=listing.worker_running,
            total=listing.total,
            active=[_summary(row) for row in listing.active],
            evaluations=[_summary(row) for row in page],
            next_cursor=_encode_cursor(page[-1].started_at, page[-1].id) if full else None,
        )

    @router.post(
        "/evaluations",
        status_code=202,
        operation_id="start_evaluation",
        responses=documented_errors(
            401,
            403,
            404,
            409,
            422,
            descriptions={409: "에이전트나 그 연결, 스킬, 모델, 판정 모델 가운데 꺼진 것이 있다"},
        ),
    )
    async def start_evaluation(body: EvaluationStart, request: Request) -> EvaluationSummaryRow:
        card = body.model_card
        new = NewEvaluation(
            set_id=body.set_id,
            version=body.version,
            agent=body.agent,
            model=body.model,
            rounds=body.rounds,
            model_card=ModelCard(
                license=card.license, quantization=card.quantization, gpu=card.gpu
            ),
            approved_tools=tuple(
                ApprovedTool(server=one.server, tool=one.tool) for one in body.approved_tools
            ),
            judge_model=body.judge_model,
        )
        if new.approved_tools:
            check_approval_permission(granted_permissions(request))
        try:
            return _summary(await admin.start(new, actor_name(request)))
        except TargetAbsent as error:
            raise HTTPException(status_code=404, detail=str(error)) from None
        except StartRejected as error:
            raise rejected([error.problem]) from None
        except TargetDisabled as error:
            raise HTTPException(status_code=409, detail=str(error)) from None

    @router.post(
        "/evaluations/{evaluation_id}/stop",
        status_code=202,
        operation_id="stop_evaluation",
        responses=documented_errors(
            401,
            403,
            404,
            409,
            422,
            descriptions={
                409: "끝났거나 중단된 평가이거나, 이미 중지하는 중이거나, 상태가 바뀌었다"
            },
        ),
    )
    async def stop_evaluation(evaluation_id: UUID) -> EvaluationSummaryRow:
        with _refusals():
            return _summary(await admin.stop(evaluation_id))

    @router.post(
        "/evaluations/{evaluation_id}/resume",
        status_code=202,
        operation_id="resume_evaluation",
        responses=documented_errors(
            401,
            403,
            404,
            409,
            422,
            descriptions={
                409: "중단된 평가가 아니거나, 다시 쓸 것이 꺼졌거나, 그사이 상태가 바뀌었다"
            },
        ),
    )
    async def resume_evaluation(evaluation_id: UUID, request: Request) -> EvaluationSummaryRow:
        with _refusals():
            await _check_decide(evaluation_id, request)
            return _summary(await admin.resume(evaluation_id, actor_name(request)))

    @router.post(
        "/evaluations/{evaluation_id}/retry",
        status_code=202,
        operation_id="retry_evaluation",
        responses=documented_errors(
            401,
            403,
            404,
            409,
            422,
            descriptions={409: "끝나지 않았거나, 다시 돌릴 게 없거나, 꺼졌거나, 상태가 바뀌었다"},
        ),
    )
    async def retry_evaluation(evaluation_id: UUID, request: Request) -> EvaluationSummaryRow:
        with _refusals():
            await _check_decide(evaluation_id, request)
            return _summary(await admin.retry(evaluation_id, actor_name(request)))

    @router.get(
        "/evaluations/{evaluation_id}",
        operation_id="read_evaluation",
        responses=documented_errors(401, 403, 404, 422),
    )
    async def read_evaluation(evaluation_id: UUID) -> Evaluation:
        try:
            return _evaluation(await admin.read(evaluation_id))
        except EvaluationAbsent:
            raise HTTPException(status_code=404, detail=EVALUATION_ABSENT_MESSAGE) from None

    @router.delete(
        "/evaluations/{evaluation_id}",
        status_code=204,
        operation_id="delete_evaluation",
        responses=documented_errors(
            401,
            403,
            404,
            409,
            422,
            descriptions={409: "기다리는 중이거나 도는 중이거나 중지하는 중인 평가다"},
        ),
    )
    async def delete_evaluation(evaluation_id: UUID) -> None:
        try:
            await admin.delete(evaluation_id)
        except EvaluationAbsent:
            raise HTTPException(status_code=404, detail=EVALUATION_ABSENT_MESSAGE) from None
        except EvaluationNotDeletable:
            raise HTTPException(status_code=409, detail=EVALUATION_NOT_DELETABLE_MESSAGE) from None

    @router.get(
        "/evaluations/{evaluation_id}/items",
        operation_id="list_evaluation_items",
        responses=documented_errors(401, 403, 404, 422),
    )
    async def list_items(evaluation_id: UUID, show: ItemFilter = "all") -> EvaluationItemList:
        try:
            page = await admin.items(evaluation_id, show)
        except EvaluationAbsent:
            raise HTTPException(status_code=404, detail=EVALUATION_ABSENT_MESSAGE) from None
        return EvaluationItemList(
            counts=EvaluationItemCounts.model_validate(page.counts, from_attributes=True),
            items=[_item_row(one) for one in page.items],
        )

    @router.get(
        "/evaluations/{evaluation_id}/runs/{run_id:verbatim}",
        operation_id="read_evaluation_run",
        responses=documented_errors(401, 403, 404, 422),
    )
    async def read_evaluation_run(
        evaluation_id: UUID, run_id: Annotated[str, Path(pattern=RUN_ID_PATTERN)]
    ) -> EvaluationRun:
        try:
            view = await admin.read_run(evaluation_id, RunId(run_id))
        except EvaluationAbsent:
            raise HTTPException(status_code=404, detail=EVALUATION_ABSENT_MESSAGE) from None
        except EvaluationRunAbsent:
            raise HTTPException(status_code=404, detail=EVALUATION_RUN_ABSENT_MESSAGE) from None
        return _run(RunId(run_id), view)

    return router
