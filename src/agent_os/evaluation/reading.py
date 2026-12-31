"""시도 하나의 이벤트와 답에서 검색 결과와 출처를 읽는다(명세 answer-eval "검색 결과와 출처 줄
읽기"). worker가 읽은 것을 표의 `evidence_result` 칸에 적고 관리 API가 숫자를 셀 때 다시 읽는다.
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import Literal

from pydantic import BaseModel, ConfigDict

from agent_os.evaluation.content import ExpectedEvidence, ReadingRule
from agent_os.evaluation.retrieval import EvidenceResult, check_search, pieces_in
from agent_os.evaluation.source_lines import cited
from agent_os.sdk import Event, ToolCalled

type SourceOutcome = Literal["hit", "other", "none"]


# 앞 티켓이 적은 `{search, found}`도 그대로 읽힌다
class AttemptReading(BaseModel):
    """시도 하나에서 검색 결과와 답을 읽은 것. 재지 않은 값은 비운다."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    # 문서 근거 검사가 없거나 답이 없으면 `found`가 비고 `search`도 읽지 않는다
    search: int | None = None
    found: int | None = None
    source: SourceOutcome | None = None
    unlisted_source: bool | None = None
    # 성공한 검색이 없었으면 비고, 있었으면 거기서 읽은 조각의 수다
    pieces: int | None = None

    @property
    def evidence(self) -> EvidenceResult | None:
        if self.found is None:
            return None
        return EvidenceResult(search=self.search, found=self.found)


def read_attempt(
    events: Sequence[Event],
    reading: ReadingRule,
    evidence: Sequence[ExpectedEvidence],
    answer: str | None,
) -> AttemptReading:
    """`answer`는 답이 있는 시도의 답이고 없으면 `None`이다. 검색 적중과 출처는 답과 문서 근거
    검사가 둘 다 있을 때만 읽고, 검색 결과에 없는 출처는 답이 있으면 읽는다."""
    calls = [event for event in events if isinstance(event, ToolCalled)]
    succeeded = [call for call in calls if call.tool == reading.tool and call.ok]
    pieces = [piece for call in succeeded for piece in pieces_in(call.content, reading)]
    read = AttemptReading(pieces=len(pieces) if succeeded else None)
    if answer is None:
        return read
    citations = cited(answer, pieces, reading.source_line)
    read = read.model_copy(update={"unlisted_source": citations.unlisted})
    if not evidence:
        return read
    found = check_search(calls, reading, evidence)
    source: SourceOutcome = "other" if citations.has_source_line else "none"
    if citations.documents & {expected.document for expected in evidence}:
        source = "hit"
    return read.model_copy(update={"search": found.search, "found": found.found, "source": source})
