"""평가의 HTTP 모양과 라우터: 목록, 시작, 읽기, 항목 목록(ADR 0069, 명세 answer-eval "관리
경로와 권한").

읽는 경로 셋은 '보기' 권한이, 시작은 '평가 관리'(`manage_evaluations`) 권한이 있는 계정만 부른다.
시작은 평가를 줄에 세울 뿐 실행은 worker가 일으켜서 202다. 판정과 저장은 `agent_os.evaluation`이
하고 이 모듈은 요청을 풀어 넘기고 답을 모양으로 옮긴다. 모델과 도구 포트는 받지 않는다.

**커서는 실행 목록과 같은 약속이다.** (시작한 때, 평가 식별자)를 JSON으로 적어 패딩 없는
base64url로 감싼 불투명한 글이고, 해독되지 않으면 `query.after`를 가리키는 422다.
"""

from __future__ import annotations

import binascii
import re
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, ValidationError

from agent_os.admin.auth import actor_name
from agent_os.admin.evaluation_sets import StorableBody, rejected
from agent_os.admin.traces import CURSOR_PATTERN, b64url_decode, b64url_encode
from agent_os.core.ports import DEFAULT_LIMIT, MAX_LIMIT
from agent_os.evaluation.retrieval import EvidenceResult
from agent_os.evaluation.run_admin import (
    EvaluationAbsent,
    EvaluationAdmin,
    EvaluationDetail,
    EvaluationRow,
    ItemFilter,
    ModelCard,
    NewEvaluation,
    StartDisabled,
    StartRejected,
    StartTargetAbsent,
)
from agent_os.evaluation.store import AttemptFailureCause, EvaluationState, Interruption
from agent_os.http.permissions import REQUIRE_PERMISSION
from agent_os.http.routes import documented_errors
from agent_os.sdk import PLUGIN_NAME_PATTERN

EVALUATION_ABSENT_MESSAGE = "그런 평가가 없다"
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


class EvaluationStart(StorableBody):
    """시작할 평가. 매니페스트가 모델을 정한 에이전트에는 `model`을 적지 않는다."""

    set_id: UUID
    version: Annotated[int, Field(strict=True, ge=1, le=_MAX_VERSION_NUMBER)]
    agent: _PluginName
    model: _PluginName | None = None
    model_card: EvaluationModelCard = EvaluationModelCard()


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


class EvaluationDeniedTool(BaseModel):
    """승인을 거부한 도구와 횟수."""

    tool: str
    count: int


class Evaluation(EvaluationSummaryRow):
    """평가 하나."""

    worker_running: bool
    conditions: EvaluationConditions
    denied_tools: list[EvaluationDeniedTool]


class EvaluationAttemptRow(BaseModel):
    """자리의 시도 하나. 실행을 시작하지 못했으면 `run_id`가 없다."""

    round: int
    attempt: int
    run_id: str | None
    failure_cause: AttemptFailureCause | None
    failure_text: str | None


class EvaluationItemRow(BaseModel):
    """항목의 줄. 검사 결과와 걸린 시간은 마지막으로 끝난 시도의 것이다."""

    item_id: str
    type: str | None
    request: str
    evidence_count: int
    attempts: list[EvaluationAttemptRow]
    evidence: EvidenceResult | None
    duration_ms: int | None


class EvaluationItemCounts(BaseModel):
    """거르는 값마다의 항목 수."""

    all: int
    finished: int
    remaining: int
    failed: int


class EvaluationItemList(BaseModel):
    """평가의 항목 목록."""

    counts: EvaluationItemCounts
    items: list[EvaluationItemRow]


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
        ),
        denied_tools=[
            EvaluationDeniedTool(tool=one.tool, count=one.count) for one in detail.denied_tools
        ],
    )


def evaluations_router(*, admin: EvaluationAdmin) -> APIRouter:
    """`create_app`이 앱에 붙인다."""
    router = APIRouter(responses=documented_errors(500), dependencies=[REQUIRE_PERMISSION])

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
            descriptions={409: "에이전트나 그 연결, 스킬, 모델 가운데 꺼진 것이 있다"},
        ),
    )
    async def start_evaluation(body: EvaluationStart, request: Request) -> EvaluationSummaryRow:
        card = body.model_card
        new = NewEvaluation(
            set_id=body.set_id,
            version=body.version,
            agent=body.agent,
            model=body.model,
            model_card=ModelCard(
                license=card.license, quantization=card.quantization, gpu=card.gpu
            ),
        )
        try:
            return _summary(await admin.start(new, actor_name(request)))
        except StartTargetAbsent as error:
            raise HTTPException(status_code=404, detail=str(error)) from None
        except StartRejected as error:
            raise rejected([error.problem]) from None
        except StartDisabled as error:
            raise HTTPException(status_code=409, detail=str(error)) from None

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
        return EvaluationItemList.model_validate(page, from_attributes=True)

    return router
