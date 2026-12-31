"""평가 보고서에 담는 값(명세 answer-eval "보고서 파일").

JSON 파일은 `ReportDocument`를 그대로 적은 것이고, HTML과 마크다운은 `report_layout.py`가 같은
모델에서 지은 문단과 표를 `report_render.py`가 그린 것이다. 세 형식이 한 모델에서 나오므로 숫자가
어긋날 자리가 없다.

글(질문, 요지, 답, 판정의 까닭, 실패의 글, 문서의 이름, 검색 인자)은 고를 때만 `texts` 칸에 담고,
고르지 않으면 항목 번호와 유형과 결과만 있다. 검색한 조각의 본문을 담는 칸은 없다. 답이나 판정의
까닭이 조각의 글을 옮겨 적었으면 그 글에는 실린다.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, JsonValue, TypeAdapter

from agent_os.evaluation.approvals import ApprovedTool, approved_tools_of
from agent_os.evaluation.content import EvaluationItem, ReadingRule
from agent_os.evaluation.fingerprint import ChangedCount
from agent_os.evaluation.measures import answer_of, tool_calls
from agent_os.evaluation.reading import SourceOutcome
from agent_os.evaluation.retrieval import EvidenceResult, pieces_in
from agent_os.evaluation.run_admin import (
    DeniedTool,
    ModelCard,
    denied_tools_of,
    judge_changed_of,
    settings_changed_of,
)
from agent_os.evaluation.slots import results_by_slot
from agent_os.evaluation.store import (
    AttemptFailureCause,
    EvaluationState,
    Interruption,
    StoredAttempt,
    StoredEvaluation,
    StoredVersion,
)
from agent_os.evaluation.summary import (
    Numbers,
    phrases_of,
    reading_of,
    summarize,
    tools_of,
    unread_pieces,
)
from agent_os.evaluation.verdicts import (
    Correctness,
    HumanVerdicts,
    counted_correct,
    counted_ungrounded,
    human_of,
)
from agent_os.sdk import Event

FORMAT_VERSION = 1
NO_RECORD = "이 실행의 기록이 없다"
UNREADABLE_RECORD = "이 실행의 기록을 읽을 수 없다"
# 설정의 지문이 보지 않는 것이다(`fingerprint.py`)
UNKNOWABLE = "에이전트의 코드와 문서 검색 서버의 문서가 바뀐 것은 이 제품이 알 수 없다"

_ARGS: TypeAdapter[dict[str, JsonValue]] = TypeAdapter(dict[str, JsonValue])
_MODEL_CONFIG = ConfigDict(frozen=True)


class SearchCall(BaseModel):
    """검색 도구를 부른 것 하나. `search`는 부른 차례(1부터, 실패한 것도 센다)다."""

    model_config = _MODEL_CONFIG

    search: int
    ok: bool
    args: dict[str, JsonValue]
    documents: tuple[str, ...]


@dataclass(frozen=True)
class RunRecord:
    """실행 기록에서 보고서가 쓰는 것. 기록이 없거나 읽히지 않으면 `note`만 있다."""

    answer: str | None = None
    searches: tuple[SearchCall, ...] = ()
    note: str | None = None


def run_record(events: Sequence[Event], reading: ReadingRule) -> RunRecord:
    """이벤트 전체를 들고 있지 않도록 답과 검색 호출만 뽑는다."""
    searches = [call for call in tool_calls(events) if call.tool == reading.tool]
    return RunRecord(
        answer=answer_of(events),
        searches=tuple(
            SearchCall(
                search=number,
                ok=call.ok,
                args=_ARGS.validate_python(call.args),
                documents=tuple(
                    dict.fromkeys(piece.document for piece in pieces_in(call.content, reading))
                )
                if call.ok
                else (),
            )
            for number, call in enumerate(searches, start=1)
        ),
    )


class ReportProgress(BaseModel):
    """돌지 않은 자리가 있는 평가가 어디에서 멈췄는지."""

    model_config = _MODEL_CONFIG

    finished: int
    total: int


class ReportConditions(BaseModel):
    """시작할 때 적은 조건. 계정은 시작한 것과 마지막으로 돌린 것이다."""

    model_config = _MODEL_CONFIG

    set_name: str
    set_version: int
    agent: str
    agent_version: str | None
    model: str
    model_id: str | None
    model_version: str | None
    judge_model: str | None
    judge_model_id: str | None
    rounds: int
    approved_tools: tuple[ApprovedTool, ...]
    started_by: str
    last_run_by: str
    started_at: datetime
    finished_at: datetime | None
    agent_os_version: str | None
    unknowable: str


class ReportNotices(BaseModel):
    """결과 위에 알리는 것."""

    model_config = _MODEL_CONFIG

    settings_changed: ChangedCount | None
    judge_changed: ChangedCount | None
    unread_pieces: bool
    denied_tools: tuple[DeniedTool, ...]


class ReportFailure(BaseModel):
    """답이 없는 자리와 그 원인."""

    model_config = _MODEL_CONFIG

    item_id: str
    type: str | None
    round: int
    cause: AttemptFailureCause | None


class ReportVerdict(BaseModel):
    """판정으로 센 것. `name`은 `by`가 `model`이면 판정 모델, `human`이면 적은 계정이다."""

    model_config = _MODEL_CONFIG

    correct: bool
    ungrounded: bool | None
    by: Literal["model", "human"]
    name: str


class ReportRoundTexts(BaseModel):
    """자리 하나의 글."""

    model_config = _MODEL_CONFIG

    # 실행 기록이 없거나 읽히지 않으면 그렇게 적고 답과 검색은 비운다
    record_note: str | None
    answer: str | None
    model_reason: str | None
    unjudged_reason: str | None
    human_reason: str | None
    failure_text: str | None
    searches: tuple[SearchCall, ...]


type RoundStatus = Literal["answered", "failed", "not_run"]


class ReportRound(BaseModel):
    """항목의 한 회차. 그 자리에서 마지막으로 끝난 시도의 값이고, 끝난 시도가 없으면 `status`가
    `not_run`이고 나머지가 비었다."""

    model_config = _MODEL_CONFIG

    round: int
    status: RoundStatus
    attempt: int | None = None
    failure_cause: AttemptFailureCause | None = None
    tool_failure: bool | None = None
    search_count: int | None = None
    evidence: EvidenceResult | None = None
    source: SourceOutcome | None = None
    unlisted_source: bool | None = None
    tool_check: bool | None = None
    phrase_check: bool | None = None
    duration_ms: int | None = None
    verdict: ReportVerdict | None = None
    texts: ReportRoundTexts | None = None


class ReportItemTexts(BaseModel):
    """항목의 글."""

    model_config = _MODEL_CONFIG

    request: str
    criterion: str | None
    expected_documents: tuple[str, ...]


class ReportItem(BaseModel):
    """평가 항목 하나의 결과."""

    model_config = _MODEL_CONFIG

    item_id: str
    type: str | None
    # 판정 기준이 있는 항목인지. 판정이 없는 것이 "판정 없음"인지 가른다
    judged: bool
    texts: ReportItemTexts | None
    rounds: tuple[ReportRound, ...]


class ReportDocument(BaseModel):
    """보고서 하나. JSON 파일이 이 모양이다."""

    model_config = _MODEL_CONFIG

    format_version: int
    texts_included: bool
    evaluation_id: UUID
    state: EvaluationState
    interruption: Interruption | None
    # 돌지 않은 자리가 있을 때만 있고, 그러면 비율이 비었다
    stopped_at: ReportProgress | None
    conditions: ReportConditions
    model_card: ModelCard
    slot_count: int
    finished_count: int
    failed_count: int
    numbers: Numbers
    notices: ReportNotices
    failures: tuple[ReportFailure, ...]
    items: tuple[ReportItem, ...]


def build_report(
    record: StoredEvaluation,
    set_name: str,
    version: StoredVersion,
    attempts: Sequence[StoredAttempt],
    humans: HumanVerdicts,
    records: Mapping[str, RunRecord] | None,
) -> ReportDocument:
    """`records`는 글을 싣기로 골랐을 때만 주는, 자리의 결과마다의 실행 기록(실행 식별자가 열쇠)
    이다. `None`이면 글을 하나도 담지 않는다."""
    rounds = record.rounds or 1
    results = results_by_slot(attempts)
    items = tuple(_item(item, rounds, results, record, humans, records) for item in version.items)
    slot_count = len(version.items) * rounds
    return ReportDocument(
        format_version=FORMAT_VERSION,
        texts_included=records is not None,
        evaluation_id=record.id,
        state=record.state,
        interruption=record.interruption,
        stopped_at=ReportProgress(finished=len(results), total=slot_count)
        if len(results) < slot_count
        else None,
        conditions=_conditions(record, set_name),
        model_card=ModelCard(
            license=record.license, quantization=record.quantization, gpu=record.gpu
        ),
        slot_count=slot_count,
        finished_count=len(results),
        failed_count=sum(not result.answered for result in results.values()),
        numbers=summarize(version.items, rounds, version.settings.reading, attempts, humans),
        notices=ReportNotices(
            settings_changed=settings_changed_of(record, attempts),
            judge_changed=judge_changed_of(record, attempts),
            unread_pieces=unread_pieces(attempts),
            denied_tools=denied_tools_of(attempts),
        ),
        failures=tuple(
            ReportFailure(
                item_id=item.item_id,
                type=item.type,
                round=one.round,
                cause=one.failure_cause,
            )
            for item in items
            for one in item.rounds
            if one.status == "failed"
        ),
        items=items,
    )


def _conditions(record: StoredEvaluation, set_name: str) -> ReportConditions:
    return ReportConditions(
        set_name=set_name,
        set_version=record.set_version,
        agent=record.agent,
        agent_version=record.agent_version,
        model=record.model,
        model_id=record.model_id,
        model_version=record.model_version,
        judge_model=record.judge_model,
        judge_model_id=record.judge_model_id,
        rounds=record.rounds or 1,
        approved_tools=approved_tools_of(record.approved_tools),
        started_by=record.started_by,
        last_run_by=record.last_run_by or record.started_by,
        started_at=record.started_at,
        finished_at=record.finished_at,
        agent_os_version=record.agent_os_version,
        unknowable=UNKNOWABLE,
    )


def _item(
    item: EvaluationItem,
    rounds: int,
    results: Mapping[tuple[str, int], StoredAttempt],
    record: StoredEvaluation,
    humans: HumanVerdicts,
    records: Mapping[str, RunRecord] | None,
) -> ReportItem:
    return ReportItem(
        item_id=item.id,
        type=item.type,
        judged=item.criterion is not None,
        texts=None
        if records is None
        else ReportItemTexts(
            request=item.request,
            criterion=item.criterion,
            expected_documents=tuple(dict.fromkeys(each.document for each in item.evidence)),
        ),
        rounds=tuple(
            _round(number, item, results.get((item.id, number)), record, humans, records)
            for number in range(1, rounds + 1)
        ),
    )


def _round(
    number: int,
    item: EvaluationItem,
    result: StoredAttempt | None,
    record: StoredEvaluation,
    humans: HumanVerdicts,
    records: Mapping[str, RunRecord] | None,
) -> ReportRound:
    if result is None:
        return ReportRound(round=number, status="not_run")
    read = reading_of(result)
    tools = tools_of(result)
    phrases = phrases_of(result)
    return ReportRound(
        round=number,
        status="answered" if result.answered else "failed",
        attempt=result.attempt,
        failure_cause=result.failure_cause,
        tool_failure=result.tool_failure,
        search_count=result.search_count,
        evidence=None if read is None else read.evidence,
        source=None if read is None else read.source,
        unlisted_source=None if read is None else read.unlisted_source,
        tool_check=None if tools is None else tools.passed,
        phrase_check=None if phrases is None else phrases.passed,
        duration_ms=result.duration_ms,
        verdict=_verdict(item, result, record, humans),
        texts=None if records is None else _round_texts(result, humans, records),
    )


def _verdict(
    item: EvaluationItem,
    result: StoredAttempt,
    record: StoredEvaluation,
    humans: HumanVerdicts,
) -> ReportVerdict | None:
    """셈과 같은 규칙으로 센 판정. 판정 기준이 없는 항목의 것은 없다."""
    correct = counted_correct(result, humans)
    if item.criterion is None or correct is Correctness.UNJUDGED:
        return None
    human = human_of(result, humans)
    # 섞였나를 비운 사람의 판정은 모델의 것을 센다
    ungrounded = counted_ungrounded([result], humans)
    return ReportVerdict(
        correct=correct is Correctness.CORRECT,
        ungrounded=ungrounded[0] if ungrounded else None,
        by="model" if human is None else "human",
        name=(record.judge_model or "") if human is None else human.account,
    )


def _round_texts(
    result: StoredAttempt, humans: HumanVerdicts, records: Mapping[str, RunRecord]
) -> ReportRoundTexts:
    # 실행을 시작하지 못한 시도는 실행 식별자가 없고 기록도 없다
    found = RunRecord(note=NO_RECORD) if result.run_id is None else records[result.run_id]
    human = human_of(result, humans)
    return ReportRoundTexts(
        record_note=found.note,
        answer=found.answer if result.answered else None,
        model_reason=result.model_reason,
        unjudged_reason=result.unjudged_reason,
        human_reason=None if human is None else human.reason,
        failure_text=result.failure_text,
        searches=found.searches,
    )
