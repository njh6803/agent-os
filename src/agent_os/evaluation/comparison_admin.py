"""평가 둘을 읽어 견주는 일(명세 answer-eval "평가 둘 견주기", "관리 경로와 권한"). 견주는 셈은
`comparison.py`가, HTTP 모양은 `agent_os.admin.evaluation_comparisons`가 갖는다.

검사의 차례는 없는 평가(404), 다른 세트(422), 돌고 있거나 한 번도 돌지 않은 자리(409)다. 두 평가를
한 시점(`snapshot`)에서 읽는다. 견준 보고서에 글을 실을 때만 그 뒤에 실행 기록을 읽고, 다
읽은 뒤 두 평가의 줄을 잠가 아직 있는지 다시 본다(`report_admin.py`와 같다). 두 줄은 식별자
차례로 잠가, 둘을 거꾸로 견주는 요청과 교착하지 않는다.
"""

from __future__ import annotations

from dataclasses import dataclass
from uuid import UUID

from agent_os.evaluation.comparison import Compared, Comparison, compare
from agent_os.evaluation.comparison_layout import comparison_layout, comparison_title
from agent_os.evaluation.comparison_report import build_comparison_report
from agent_os.evaluation.ports import EvaluationTraces
from agent_os.evaluation.report import ReportDocument, RunRecord, build_report
from agent_os.evaluation.report_admin import (
    RUNNING_STATES,
    ReportFile,
    ReportFormat,
    records_of,
    report_file,
)
from agent_os.evaluation.run_admin import (
    EvaluationAbsent,
    EvaluationConflict,
    EvaluationRow,
    evaluation_rows,
    locked_evaluation,
    version_of,
)
from agent_os.evaluation.slots import results_by_slot
from agent_os.evaluation.store import (
    EvaluationStore,
    EvaluationWork,
    StoredEvaluation,
)
from agent_os.evaluation.verdicts import by_run

_RUNNING_REASON = "기다리는 중이거나 도는 중이거나 중지하는 중인 평가는 견주지 못한다"
_UNFINISHED_REASON = "한 번도 돌지 않은 자리가 있는 평가는 견주지 못한다"


class ComparisonSetsDiffer(Exception):
    """같은 평가 세트로 돌린 평가 둘이 아니다."""


@dataclass(frozen=True)
class ComparisonView:
    """견주기의 답. `base`와 `other`는 평가의 줄이다."""

    base: EvaluationRow
    other: EvaluationRow
    comparison: Comparison


class ComparisonAdmin:
    """관리 API가 평가 둘에 하는 일."""

    def __init__(self, store: EvaluationStore, traces: EvaluationTraces) -> None:
        self._store = store
        self._traces = traces

    async def compare(self, base_id: UUID, other_id: UUID) -> ComparisonView:
        async with self._store.snapshot() as work:
            base, other = await _both(work, base_id, other_id)
            read = ([*base.attempts, *other.attempts], {**base.humans, **other.humans})
            first, second = await evaluation_rows(work, [base.record, other.record], {}, read=read)
        return ComparisonView(base=first, other=second, comparison=compare(base, other))

    async def report(
        self, base_id: UUID, other_id: UUID, *, report_format: ReportFormat, texts: bool
    ) -> ReportFile:
        async with self._store.snapshot() as work:
            base, other = await _both(work, base_id, other_id)
            found = await work.find_set(base.record.set_id)
        if found is None:
            raise AssertionError("평가가 있는 세트는 지워지지 않는다")
        first = await self._document(base, found.name, texts=texts)
        second = await self._document(other, found.name, texts=texts)
        if texts:
            async with self._store.transaction() as work:
                for evaluation_id in sorted({base_id, other_id}):
                    await locked_evaluation(work, evaluation_id)
        document = build_comparison_report(compare(base, other), first, second)
        stem = (
            f"comparison-{base.record.started_at:%Y%m%d-%H%M}-{base_id.hex[:8]}-{other_id.hex[:8]}"
        )
        heading, blocks = comparison_title(document), comparison_layout(document)
        return report_file(stem, report_format, document, heading, blocks)

    async def _document(self, side: Compared, set_name: str, *, texts: bool) -> ReportDocument:
        """평가 하나의 보고서 값. 보고서 하나를 내려받는 것과 같은 규칙으로 짓는다."""
        records: dict[str, RunRecord] | None = None
        if texts:
            records = await records_of(
                self._traces, side.record.id, side.attempts, side.version.settings.reading
            )
        return build_report(
            side.record, set_name, side.version, side.attempts, side.humans, records
        )


async def _both(work: EvaluationWork, base_id: UUID, other_id: UUID) -> tuple[Compared, Compared]:
    records = [await _found(work, base_id), await _found(work, other_id)]
    if records[0].set_id != records[1].set_id:
        raise ComparisonSetsDiffer
    base, other = [await _compared(work, record) for record in records]
    return base, other


async def _found(work: EvaluationWork, evaluation_id: UUID) -> StoredEvaluation:
    record = await work.find_evaluation(evaluation_id)
    if record is None:
        raise EvaluationAbsent
    return record


async def _compared(work: EvaluationWork, record: StoredEvaluation) -> Compared:
    if record.state in RUNNING_STATES:
        raise EvaluationConflict(_RUNNING_REASON)
    version = await version_of(work, record)
    attempts = await work.list_attempts([record.id])
    if len(results_by_slot(attempts)) < len(version.items) * (record.rounds or 1):
        raise EvaluationConflict(_UNFINISHED_REASON)
    return Compared(
        record=record,
        version=version,
        attempts=attempts,
        humans=by_run(await work.list_verdicts([record.id])),
    )
