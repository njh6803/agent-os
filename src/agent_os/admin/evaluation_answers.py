"""판정 화면의 HTTP 모양과 라우트: 판정할 답의 목록, 답 하나, 사람의 판정 적기와 지우기(ADR 0069,
명세 answer-eval "관리 경로와 권한").

라우트는 평가 라우터에 더해 그 라우터의 권한 검사를 같이 받는다. 읽는 둘은 '보기', 쓰는 둘은
'평가 관리'(`manage_evaluations`)다. 판정과 저장은 `agent_os.evaluation`의 `AnswerAdmin`이 하고 이
모듈은 요청을 풀어 넘기고 답을 모양으로 옮긴다.

**커서는 실행 목록과 같은 약속이다.** (회차, 판 안의 항목 차례)를 JSON으로 적어 패딩 없는
base64url로 감싼 불투명한 글이고, 해독되지 않으면 `query.after`를 가리키는 422다.
"""

from __future__ import annotations

import binascii
import re
from collections.abc import Generator
from contextlib import contextmanager
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Path, Query, Request
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, ConfigDict, Field, StrictBool, ValidationError

from agent_os.admin.auth import actor_name
from agent_os.admin.evaluation_sets import StorableBody
from agent_os.admin.evaluations import (
    EVALUATION_ABSENT_MESSAGE,
    EvaluationHumanVerdict,
    EvaluationVerdict,
)
from agent_os.admin.traces import CURSOR_PATTERN, b64url_decode, b64url_encode
from agent_os.core.ports import DEFAULT_LIMIT, MAX_LIMIT
from agent_os.evaluation.answer_admin import (
    Answer,
    AnswerAbsent,
    AnswerAdmin,
    AnswerFilter,
    AnswerList,
    AnswerPosition,
    AnswerRecord,
    NewVerdict,
)
from agent_os.evaluation.content import MAX_VERDICT_REASON_LENGTH
from agent_os.evaluation.run_admin import EvaluationAbsent, EvaluationConflict
from agent_os.http.routes import documented_errors
from agent_os.sdk import RUN_ID_PATTERN, RunId

ANSWER_ABSENT_MESSAGE = "이 평가에 판정할 그런 답이 없다"
_CURSOR = re.compile(CURSOR_PATTERN)
_ANSWERS = "/evaluations/{evaluation_id}/answers"
_ANSWER = f"{_ANSWERS}/{{run_id:verbatim}}"
_VERDICT = f"{_ANSWER}/verdict"
_NOT_WRITABLE = "기다리는 중이거나 도는 중이거나 중지하는 중인 평가다"

_RunIdPath = Annotated[str, Path(pattern=RUN_ID_PATTERN)]


class EvaluationVerdictSave(StorableBody):
    """적을 사람의 판정."""

    correct: StrictBool
    # 비우면 섞였나는 모델의 것을 센다
    ungrounded: StrictBool | None = None
    reason: Annotated[str, Field(max_length=MAX_VERDICT_REASON_LENGTH)] = ""


class EvaluationAnswerCounts(BaseModel):
    """거르기마다의 답의 수."""

    all: int
    unseen: int
    incorrect: int
    unjudged: int


class EvaluationAnswerRow(BaseModel):
    """판정할 답의 줄."""

    run_id: str
    item_id: str
    round: int
    request: str
    verdict: EvaluationVerdict | None
    human_verdict: EvaluationHumanVerdict | None


class EvaluationAnswerList(BaseModel):
    """판정할 답의 한 쪽. 회차, 항목 차례다."""

    counts: EvaluationAnswerCounts
    answers: list[EvaluationAnswerRow]
    next_cursor: str | None


class EvaluationAnswerPiece(BaseModel):
    """검색한 조각 하나."""

    # 몇 번째 검색의 것인지. 1부터 세고 실패한 검색도 센다
    search: int
    document: str
    # 제목과 갱신일은 검색 결과에 없으면 빈 글
    title: str
    updated_at: str
    text: str


class EvaluationOtherResult(BaseModel):
    """검색 도구가 아닌 도구의 결과 하나."""

    tool: str
    content: str


class EvaluationAnswerRecord(BaseModel):
    """실행 기록에서 읽은 답과 검색한 조각과 다른 도구의 결과."""

    answer: str
    pieces: list[EvaluationAnswerPiece]
    other_results: list[EvaluationOtherResult]


class EvaluationAnswer(BaseModel):
    """판정할 답 하나."""

    run_id: str
    item_id: str
    round: int
    type: str | None
    request: str
    # 판정 기준(요지)
    criterion: str
    expected_documents: list[str]
    # 답을 쓴 모델과 걸린 시간
    model: str
    duration_ms: int | None
    # 실행 기록이 없으면 빈 값
    record: EvaluationAnswerRecord | None
    verdict: EvaluationVerdict | None
    # 판정 모델이 판정하지 못한 까닭
    unjudged_reason: str | None
    human_verdict: EvaluationHumanVerdict | None


class _CursorWire(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True, strict=True)

    round: int
    item: int


def _encode_cursor(position: AnswerPosition) -> str:
    number, item = position
    return b64url_encode(_CursorWire(round=number, item=item).model_dump_json().encode())


def _decode_after(text: str | None) -> AnswerPosition | None:
    if text is None:
        return None
    try:
        if _CURSOR.fullmatch(text) is None:
            raise ValueError
        wire = _CursorWire.model_validate_json(b64url_decode(text))
        return wire.round, wire.item
    except (ValueError, binascii.Error, ValidationError):
        detail = {
            "type": "value_error",
            "loc": ("query", "after"),
            "msg": "앞 쪽의 next_cursor가 아니다",
        }
        raise RequestValidationError([detail]) from None


def _list(page: AnswerList) -> EvaluationAnswerList:
    return EvaluationAnswerList(
        counts=EvaluationAnswerCounts.model_validate(page.counts, from_attributes=True),
        answers=[
            EvaluationAnswerRow.model_validate(row, from_attributes=True) for row in page.answers
        ],
        next_cursor=None if page.next_after is None else _encode_cursor(page.next_after),
    )


def _record(record: AnswerRecord) -> EvaluationAnswerRecord:
    return EvaluationAnswerRecord(
        answer=record.answer,
        pieces=[
            EvaluationAnswerPiece(
                search=each.search,
                document=each.piece.document,
                title=each.piece.title,
                updated_at=each.piece.updated_at,
                text=each.piece.text,
            )
            for each in record.pieces
        ],
        other_results=[
            EvaluationOtherResult(tool=each.tool, content=each.content)
            for each in record.other_results
        ],
    )


def _answer(answer: Answer) -> EvaluationAnswer:
    return EvaluationAnswer(
        run_id=answer.run_id,
        item_id=answer.item_id,
        round=answer.round,
        type=answer.type,
        request=answer.request,
        criterion=answer.criterion,
        expected_documents=list(answer.expected_documents),
        model=answer.model,
        duration_ms=answer.duration_ms,
        record=None if answer.record is None else _record(answer.record),
        verdict=None
        if answer.verdict is None
        else EvaluationVerdict.model_validate(answer.verdict, from_attributes=True),
        unjudged_reason=answer.unjudged_reason,
        human_verdict=None
        if answer.human_verdict is None
        else EvaluationHumanVerdict.model_validate(answer.human_verdict, from_attributes=True),
    )


@contextmanager
def _refusals() -> Generator[None]:
    try:
        yield
    except EvaluationAbsent:
        raise HTTPException(status_code=404, detail=EVALUATION_ABSENT_MESSAGE) from None
    except AnswerAbsent:
        raise HTTPException(status_code=404, detail=ANSWER_ABSENT_MESSAGE) from None
    except EvaluationConflict as error:
        raise HTTPException(status_code=409, detail=str(error)) from None


def add_answer_routes(router: APIRouter, *, admin: AnswerAdmin) -> None:
    """`create_app`이 평가 라우터에 더한다."""

    @router.get(
        _ANSWERS,
        operation_id="list_evaluation_answers",
        responses=documented_errors(401, 403, 404, 422),
    )
    async def list_answers(
        evaluation_id: UUID,
        show: AnswerFilter = "all",
        limit: Annotated[int, Query(ge=1, le=MAX_LIMIT)] = DEFAULT_LIMIT,
        after: Annotated[
            str | None,
            Query(pattern=CURSOR_PATTERN, description="앞 쪽의 next_cursor를 그대로 넘긴다"),
        ] = None,
    ) -> EvaluationAnswerList:
        position = _decode_after(after)
        with _refusals():
            return _list(await admin.answers(evaluation_id, show=show, after=position, limit=limit))

    @router.get(
        _ANSWER,
        operation_id="read_evaluation_answer",
        responses=documented_errors(401, 403, 404, 422),
    )
    async def read_answer(evaluation_id: UUID, run_id: _RunIdPath) -> EvaluationAnswer:
        with _refusals():
            return _answer(await admin.answer(evaluation_id, RunId(run_id)))

    @router.put(
        _VERDICT,
        status_code=204,
        operation_id="set_evaluation_verdict",
        responses=documented_errors(401, 403, 404, 409, 422, descriptions={409: _NOT_WRITABLE}),
    )
    async def set_verdict(
        evaluation_id: UUID, run_id: _RunIdPath, body: EvaluationVerdictSave, request: Request
    ) -> None:
        verdict = NewVerdict(body.correct, body.ungrounded, body.reason or None)
        with _refusals():
            await admin.save(evaluation_id, RunId(run_id), verdict, actor_name(request))

    @router.delete(
        _VERDICT,
        status_code=204,
        operation_id="delete_evaluation_verdict",
        responses=documented_errors(401, 403, 404, 409, 422, descriptions={409: _NOT_WRITABLE}),
    )
    async def delete_verdict(evaluation_id: UUID, run_id: _RunIdPath) -> None:
        with _refusals():
            await admin.revert(evaluation_id, RunId(run_id))
