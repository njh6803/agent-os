"""평가 보고서를 읽어 파일 하나로 짓는 일(명세 answer-eval "관리 경로와 권한"의 "보고서", "보고서
파일"). HTTP 모양은 `agent_os.admin.evaluation_reports`가 갖는다.

저장소는 한 시점(`snapshot`)을 읽고, 글을 싣기로 골랐을 때만 그 뒤에 실행 기록을 읽는다. 기록을
읽는 사이에 평가가 지워지면 기록이 없는 보고서가 지어지므로, 다 읽은 뒤에 평가의 줄을 잠가 아직
있는지 다시 본다. 지우기는 줄을 잠근 채 기록을 먼저 지우므로, 잠그지 않고 보면 지우는 중인 평가가
아직 있는 것으로 보인다.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal
from uuid import UUID

import anyio.to_thread
from pydantic import BaseModel

from agent_os.core.ports import PluginError, TraceStore, UnknownEvent
from agent_os.evaluation.content import ReadingRule
from agent_os.evaluation.ports import EvaluationTraces
from agent_os.evaluation.report import (
    NO_RECORD,
    UNREADABLE_RECORD,
    RunRecord,
    build_report,
    run_record,
)
from agent_os.evaluation.report_layout import Block, Inline, layout, title
from agent_os.evaluation.report_render import render_html, render_json, render_markdown
from agent_os.evaluation.run_admin import (
    EvaluationAbsent,
    EvaluationConflict,
    locked_evaluation,
    version_of,
)
from agent_os.evaluation.slots import results_by_slot
from agent_os.evaluation.store import EvaluationState, EvaluationStore, StoredAttempt
from agent_os.evaluation.verdicts import by_run
from agent_os.sdk import RunId

type ReportFormat = Literal["html", "markdown", "json"]

RUNNING_STATES: frozenset[EvaluationState] = frozenset({"queued", "running", "stopping"})
_RUNNING_REASON = "기다리는 중이거나 도는 중이거나 중지하는 중인 평가는 내려받지 못한다"


@dataclass(frozen=True)
class ReportFile:
    """내려받을 파일 하나."""

    file_name: str
    media_type: str
    text: str


class ReportAdmin:
    """관리 API가 평가 보고서에 하는 일."""

    def __init__(self, store: EvaluationStore, traces: EvaluationTraces) -> None:
        self._store = store
        self._traces = traces

    async def report(
        self, evaluation_id: UUID, *, report_format: ReportFormat, texts: bool
    ) -> ReportFile:
        async with self._store.snapshot() as work:
            record = await work.find_evaluation(evaluation_id)
            if record is None:
                raise EvaluationAbsent
            if record.state in RUNNING_STATES:
                raise EvaluationConflict(_RUNNING_REASON)
            found = await work.find_set(record.set_id)
            if found is None:
                raise AssertionError("평가가 있는 세트는 지워지지 않는다")
            version = await version_of(work, record)
            attempts = await work.list_attempts([record.id])
            humans = by_run(await work.list_verdicts([record.id]))
        records: dict[str, RunRecord] | None = None
        if texts:
            records = await records_of(
                self._traces, evaluation_id, attempts, version.settings.reading
            )
            async with self._store.transaction() as work:
                await locked_evaluation(work, evaluation_id)
        document = build_report(record, found.name, version, attempts, humans, records)
        stem = f"evaluation-{record.started_at:%Y%m%d-%H%M}-{record.id.hex[:8]}"
        return report_file(stem, report_format, document, title(document), layout(document))


async def records_of(
    traces: EvaluationTraces,
    evaluation_id: UUID,
    attempts: Sequence[StoredAttempt],
    reading: ReadingRule,
) -> dict[str, RunRecord]:
    """자리의 결과마다의 실행 기록. 실행 식별자가 열쇠다."""
    run_ids = [
        result.run_id for result in results_by_slot(attempts).values() if result.run_id is not None
    ]
    # 기록은 파일이라 클 수 있어, 읽는 동안 다른 요청이 서지 않게 다른 스레드에서 읽는다
    return await anyio.to_thread.run_sync(
        _read_records, traces.for_evaluation(evaluation_id), run_ids, reading
    )


def _read_records(
    traces: TraceStore, run_ids: Sequence[str], reading: ReadingRule
) -> dict[str, RunRecord]:
    """기록 하나가 없거나 깨졌어도 보고서는 나온다. 그 자리에 그렇게 적는다."""
    records: dict[str, RunRecord] = {}
    for run_id in run_ids:
        try:
            trace = traces.read(RunId(run_id))
        except PluginError:
            records[run_id] = RunRecord(note=UNREADABLE_RECORD)
            continue
        if trace is None:
            records[run_id] = RunRecord(note=NO_RECORD)
            continue
        events = [event for event in trace.events if not isinstance(event, UnknownEvent)]
        records[run_id] = run_record(events, reading)
    return records


def report_file(
    stem: str,
    report_format: ReportFormat,
    document: BaseModel,
    heading: Inline,
    blocks: Sequence[Block],
) -> ReportFile:
    """파일 이름은 `stem`에 확장자를 붙인 것이다. JSON은 `document`를, HTML과 마크다운은 제목과
    문단과 표를 그린다."""
    match report_format:
        case "html":
            return ReportFile(f"{stem}.html", "text/html", render_html(heading, blocks))
        case "markdown":
            return ReportFile(f"{stem}.md", "text/markdown", render_markdown(heading, blocks))
        case "json":
            return ReportFile(f"{stem}.json", "application/json", render_json(document))
