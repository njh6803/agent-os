"""견준 보고서에 담는 값(명세 answer-eval "보고서 파일", "평가 둘 견주기").

JSON 파일은 `ComparisonDocument`를 그대로 적은 것이고, HTML과 마크다운은 `comparison_layout.py`가
같은 모델에서 지은 문단과 표를 `report_render.py`가 그린 것이다. 숫자와 바뀜은 `comparison.py`의
것을, 평가마다의 조건과 회차와 글은 `report.py`의 `ReportDocument`를 옮긴 것이라 보고서 하나와 같은
규칙을 따른다. 글은 고를 때만 담기고, 고르지 않으면 질문이 어디에도 없다.
"""

from __future__ import annotations

from collections.abc import Mapping
from uuid import UUID

from pydantic import BaseModel, ConfigDict

from agent_os.evaluation.comparison import (
    ChangeCounts,
    ComparedNumbers,
    ComparedType,
    Comparison,
    ComparisonNotices,
    EvaluationChange,
    RoundsOutcome,
)
from agent_os.evaluation.report import (
    FORMAT_VERSION,
    ReportConditions,
    ReportDocument,
    ReportItem,
    ReportItemTexts,
    ReportRound,
)
from agent_os.evaluation.run_admin import ModelCard
from agent_os.evaluation.store import EvaluationState, Interruption

_MODEL_CONFIG = ConfigDict(frozen=True)


class ComparisonSide(BaseModel):
    """견주는 평가 하나의 조건."""

    model_config = _MODEL_CONFIG

    evaluation_id: UUID
    state: EvaluationState
    interruption: Interruption | None
    conditions: ReportConditions
    model_card: ModelCard


class ComparisonItemSide(BaseModel):
    """평가 하나에서 본 항목 하나."""

    model_config = _MODEL_CONFIG

    outcome: RoundsOutcome
    texts: ReportItemTexts | None
    rounds: tuple[ReportRound, ...]


class ComparisonDocumentItem(BaseModel):
    """항목 하나. 그 판에 없는 쪽은 비었다."""

    model_config = _MODEL_CONFIG

    item_id: str
    type: str | None
    change: EvaluationChange
    base: ComparisonItemSide | None
    other: ComparisonItemSide | None


class ComparisonDocument(BaseModel):
    """견준 보고서 하나. JSON 파일이 이 모양이다."""

    model_config = _MODEL_CONFIG

    format_version: int
    texts_included: bool
    base: ComparisonSide
    other: ComparisonSide
    notices: ComparisonNotices
    numbers: ComparedNumbers
    types: tuple[ComparedType, ...]
    counts: ChangeCounts
    items: tuple[ComparisonDocumentItem, ...]


def build_comparison_report(
    comparison: Comparison, base: ReportDocument, other: ReportDocument
) -> ComparisonDocument:
    """`base`와 `other`는 평가마다의 보고서 값이고 둘 다 글을 싣는지가 같다."""
    first = {item.item_id: item for item in base.items}
    second = {item.item_id: item for item in other.items}
    return ComparisonDocument(
        format_version=FORMAT_VERSION,
        texts_included=base.texts_included,
        base=_side(base),
        other=_side(other),
        notices=comparison.notices,
        numbers=comparison.numbers,
        types=comparison.types,
        counts=comparison.counts,
        items=tuple(
            ComparisonDocumentItem(
                item_id=item.item_id,
                type=item.type,
                change=item.change,
                base=_item_side(first, item.item_id, item.base),
                other=_item_side(second, item.item_id, item.other),
            )
            for item in comparison.items
        ),
    )


def _side(document: ReportDocument) -> ComparisonSide:
    return ComparisonSide(
        evaluation_id=document.evaluation_id,
        state=document.state,
        interruption=document.interruption,
        conditions=document.conditions,
        model_card=document.model_card,
    )


def _item_side(
    items: Mapping[str, ReportItem], item_id: str, outcome: RoundsOutcome | None
) -> ComparisonItemSide | None:
    if outcome is None:
        return None
    item = items[item_id]
    return ComparisonItemSide(outcome=outcome, texts=item.texts, rounds=item.rounds)
