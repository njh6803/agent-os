"""평가 둘 견주기의 HTTP 모양과 라우트(ADR 0069, 명세 answer-eval "관리 경로와 권한", "평가 둘
견주기").

라우트는 평가 라우터에 더해 그 라우터의 권한 검사를 같이 받는다. 견주기는 '보기' 권한이고,
견준 보고서는 글을 실어 밖으로 낼 수 있어 '평가 관리'(`manage_evaluations`) 권한이다.
보고서는 보고서 하나처럼 글을 JSON의 `text`로 준다. 판정과 셈은 `agent_os.evaluation`이 하고
이 모듈은 요청을 풀어 넘기고 답을 모양으로 옮긴다.
"""

from __future__ import annotations

from collections.abc import Generator
from contextlib import contextmanager
from uuid import UUID

from fastapi import APIRouter, HTTPException
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel

from agent_os.admin.evaluation_reports import EvaluationReport
from agent_os.admin.evaluations import (
    EVALUATION_ABSENT_MESSAGE,
    EvaluationRatio,
    EvaluationSummaryRow,
)
from agent_os.evaluation.comparison import EvaluationChange
from agent_os.evaluation.comparison_admin import (
    ComparisonAdmin,
    ComparisonSetsDiffer,
    ComparisonView,
)
from agent_os.evaluation.report_admin import ReportFormat
from agent_os.evaluation.run_admin import EvaluationAbsent, EvaluationConflict
from agent_os.http.routes import documented_errors

SETS_DIFFER_MESSAGE = "같은 평가 세트로 돌린 평가만 견준다"
_NOT_COMPARABLE = (
    "기다리는 중이거나 도는 중이거나 중지하는 중인 평가이거나, 한 번도 돌지 않은 자리가 있다"
)


class EvaluationComparedAccuracySide(BaseModel):
    """평가 하나의 정답률. `unjudged`는 판정이 없는 자리의 수다."""

    numerator: int
    denominator: int
    judged_by_model: int
    judged_by_human: int
    unjudged: int
    # `unjudged` 가운데 답이 없는 것과 판정 모델이 판정하지 못한 것, 도구 실패인데 판정된 수
    no_answer: int
    not_judged: int
    tool_failure_judged: int


# 판정 기준이 없는 평가의 것은 비었다. `difference`는 견줄 평가에서 기준을 뺀 비율의 차이(-1~1)다
class EvaluationComparedAccuracy(BaseModel):
    """정답률 둘과 그 차이."""

    base: EvaluationComparedAccuracySide | None
    other: EvaluationComparedAccuracySide | None
    difference: float | None


# `difference`는 견줄 평가에서 기준을 뺀 비율의 차이(-1~1)이고, 분모가 없는 쪽이 있으면 비었다
class EvaluationComparedRatio(BaseModel):
    """비율 둘과 그 차이."""

    base: EvaluationRatio | None
    other: EvaluationRatio | None
    difference: float | None


class EvaluationComparedCount(BaseModel):
    """수 둘. `difference`는 견줄 평가에서 기준을 뺀 값이다."""

    base: int
    other: int
    difference: int


# 실패는 답이 없는 자리의 수, 걸린 시간은 실행과 판정의 합(밀리초), 토큰은 에이전트가 쓴 입력과
# 출력의 합이다
class EvaluationComparedNumbers(BaseModel):
    """평가 둘의 숫자와 차이."""

    accuracy: EvaluationComparedAccuracy
    search_hit: EvaluationComparedRatio
    source_hit: EvaluationComparedRatio
    ungrounded: EvaluationComparedRatio
    failed: EvaluationComparedCount
    duration_ms: EvaluationComparedCount
    tokens: EvaluationComparedCount


class EvaluationComparedType(BaseModel):
    """유형 하나의 기대대로 답한 비율 둘. 그 유형의 항목이 없는 판이면 비었다."""

    type: str | None
    base: EvaluationRatio | None
    other: EvaluationRatio | None


# `measured`는 잴 수 있는 회차, `good`은 그 가운데 좋은 것, `failed`는 답이 없는 것의 수다
class EvaluationRoundsOutcome(BaseModel):
    """항목 하나의 회차들."""

    good: int
    measured: int
    failed: int


class EvaluationComparedItem(BaseModel):
    """항목 하나. 그 판에 없는 쪽은 비었다. 바뀜은 좋은 회차의 비율로 가른다."""

    item_id: str
    type: str | None
    request: str
    base: EvaluationRoundsOutcome | None
    other: EvaluationRoundsOutcome | None
    change: EvaluationChange


class EvaluationChangeCounts(BaseModel):
    """바뀜마다의 항목 수."""

    all: int
    worse: int
    better: int
    same: int
    incomparable: int


class EvaluationComparisonNotices(BaseModel):
    """차이를 모델 탓으로 읽지 않게 알리는 것."""

    version_differs: bool
    judge_differs: bool
    human_verdicts_differ: bool
    tool_failures: bool
    settings_changed: bool


class EvaluationComparison(BaseModel):
    """같은 평가 세트로 돌린 평가 둘. `items`는 나빠짐, 나아짐, 같음, 견줄 수 없음의 차례다."""

    base: EvaluationSummaryRow
    other: EvaluationSummaryRow
    notices: EvaluationComparisonNotices
    numbers: EvaluationComparedNumbers
    types: list[EvaluationComparedType]
    counts: EvaluationChangeCounts
    items: list[EvaluationComparedItem]


@contextmanager
def _refusals() -> Generator[None]:
    """견줄 수 없는 까닭을 상태 코드로 옮긴다."""
    try:
        yield
    except EvaluationAbsent:
        raise HTTPException(status_code=404, detail=EVALUATION_ABSENT_MESSAGE) from None
    except ComparisonSetsDiffer:
        detail = {"type": "value_error", "loc": ("query", "other"), "msg": SETS_DIFFER_MESSAGE}
        raise RequestValidationError([detail]) from None
    except EvaluationConflict as error:
        raise HTTPException(status_code=409, detail=str(error)) from None


def _comparison(view: ComparisonView) -> EvaluationComparison:
    found = view.comparison
    return EvaluationComparison.model_validate(
        {
            "base": view.base,
            "other": view.other,
            "notices": found.notices,
            "numbers": found.numbers,
            "types": found.types,
            "counts": found.counts,
            "items": found.items,
        },
        from_attributes=True,
    )


def add_comparison_routes(router: APIRouter, *, admin: ComparisonAdmin) -> None:
    """`create_app`이 평가 라우터에 더한다."""

    @router.get(
        "/evaluation-comparison",
        operation_id="compare_evaluations",
        responses=documented_errors(401, 403, 404, 409, 422, descriptions={409: _NOT_COMPARABLE}),
    )
    async def compare_evaluations(*, base: UUID, other: UUID) -> EvaluationComparison:
        with _refusals():
            return _comparison(await admin.compare(base, other))

    @router.get(
        "/evaluation-comparison/report",
        operation_id="read_comparison_report",
        responses=documented_errors(401, 403, 404, 409, 422, descriptions={409: _NOT_COMPARABLE}),
    )
    async def read_comparison_report(
        *, base: UUID, other: UUID, format: ReportFormat = "html", texts: bool = False
    ) -> EvaluationReport:
        with _refusals():
            file = await admin.report(base, other, report_format=format, texts=texts)
        return EvaluationReport.model_validate(file, from_attributes=True)
