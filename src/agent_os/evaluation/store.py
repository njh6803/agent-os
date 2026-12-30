"""평가의 저장소 포트(ADR 0069 결정 "층"). 세트와 판을 읽고 쓰는 일은 모두 한 트랜잭션 안에서
한다. 어댑터는 이 포트를 상속하지 않고 시그니처로 만족한다.

줄의 모양과 저장소가 던지는 예외도 여기 둔다. 어댑터는 `evaluation`을 import하므로 같은 모양을
따로 적지 않는다. 줄은 칸 전부를 든다. 뒤 티켓이 칸을 채우기 시작해도 어댑터를 고치지 않게
하려는 것이다(명세 "저장").
"""

from __future__ import annotations

from collections.abc import Sequence
from contextlib import AbstractAsyncContextManager
from dataclasses import dataclass
from datetime import datetime
from typing import Literal, Protocol
from uuid import UUID

from pydantic import JsonValue

from agent_os.evaluation.content import EvaluationItem, EvaluationSetSettings
from agent_os.sdk import FailureCause


class EvaluationSetNameTaken(Exception):
    """같은 이름의 평가 세트가 있다."""


@dataclass(frozen=True)
class StoredSet:
    """평가 세트의 줄."""

    id: UUID
    name: str
    latest_version: int
    created_at: datetime
    created_by: str


@dataclass(frozen=True)
class StoredVersion:
    """판 하나. 항목의 수는 `items`에서 센다."""

    version: int
    saved_at: datetime
    saved_by: str
    settings: EvaluationSetSettings
    items: tuple[EvaluationItem, ...]
    criterion_count: int


@dataclass(frozen=True)
class VersionSummary:
    """판 하나의 요약."""

    version: int
    saved_at: datetime
    saved_by: str
    item_count: int
    criterion_count: int


@dataclass(frozen=True)
class SetSummary:
    """목록의 한 줄. 판의 값은 최신 판의 것이다."""

    id: UUID
    name: str
    latest_version: int
    saved_at: datetime
    saved_by: str
    item_count: int
    criterion_count: int
    settings: EvaluationSetSettings
    evaluation_count: int


type EvaluationState = Literal["queued", "running", "stopping", "finished", "interrupted"]
type Interruption = Literal["stopped", "restored", "account_blocked"]
# sdk의 실패 원인 열에 평가의 둘을 더한다. sdk의 열거는 최종 사용자의 계약에도 실려 늘리지
# 않는다
type AttemptFailureCause = FailureCause | Literal["not_started", "cut_off"]


@dataclass(frozen=True)
class StoredEvaluation:
    """평가의 줄. `approved_tools`는 `{server, tool}` 객체의 목록이다."""

    id: UUID
    set_id: UUID
    set_version: int
    agent: str
    agent_version: str | None
    model: str
    model_id: str | None
    model_version: str | None
    judge_model: str | None
    judge_model_id: str | None
    rounds: int | None
    approved_tools: JsonValue
    license: str | None
    quantization: str | None
    gpu: str | None
    agent_os_version: str | None
    judge_instructions: str | None
    settings_fingerprint: str | None
    judge_fingerprint: str | None
    state: EvaluationState
    interruption: Interruption | None
    pass_number: int | None
    queued_at: datetime
    started_at: datetime
    started_by: str
    last_run_by: str | None
    finished_at: datetime | None


@dataclass(frozen=True)
class StoredAttempt:
    """시도의 줄. 자리(항목, 회차)마다 실행을 한 번 일으킨 것이 하나다. 끝난 때가 비면 도는 중이거나
    worker가 도중에 멈춘 것이다."""

    evaluation_id: UUID
    item_id: str
    round: int
    attempt: int
    pass_number: int | None
    run_id: str | None
    started_at: datetime
    ended_at: datetime | None
    answered: bool | None
    failure_cause: AttemptFailureCause | None
    failure_text: str | None
    tool_failure: bool | None
    evidence_result: JsonValue
    tools_result: JsonValue
    phrases_result: JsonValue
    search_count: int | None
    tool_call_count: int | None
    model_call_count: int | None
    input_tokens: int | None
    output_tokens: int | None
    duration_ms: int | None
    denied_tools: JsonValue
    settings_fingerprint: str | None
    model_correct: bool | None
    model_ungrounded: bool | None
    model_reason: str | None
    unjudged_reason: str | None
    judge_pass: int | None
    judge_fingerprint: str | None
    judge_input_tokens: int | None
    judge_output_tokens: int | None
    judge_duration_ms: int | None


@dataclass(frozen=True)
class StoredVerdict:
    """사람의 판정의 줄. 실행에 붙는다. `ungrounded`가 비면 그 칸은 모델의 것을 센다."""

    run_id: str
    correct: bool
    ungrounded: bool | None
    reason: str | None
    account: str
    decided_at: datetime


class EvaluationWork(Protocol):
    """한 트랜잭션 안에서 하는 일."""

    async def list_sets(self) -> list[SetSummary]:
        """평가 세트 전부. 새로 만든 것부터."""
        ...

    async def find_set(self, set_id: UUID) -> StoredSet | None: ...

    async def lock_set(self, set_id: UUID) -> StoredSet | None:
        """`find_set`과 같되 트랜잭션이 끝날 때까지 그 세트의 줄을 잠근다."""
        ...

    async def find_version(self, set_id: UUID, version: int) -> StoredVersion | None: ...

    async def list_versions(self, set_id: UUID) -> list[VersionSummary]:
        """판 번호 차례."""
        ...

    async def evaluation_count(self, set_id: UUID) -> int:
        """그 세트로 시작한 평가의 수."""
        ...

    async def add_set(self, set_id: UUID, *, name: str, at: datetime, by: str) -> None:
        """판 번호가 1인 세트의 줄을 넣는다. 같은 이름이 있으면 `EvaluationSetNameTaken`이고
        아무것도 넣지 않는다."""
        ...

    async def add_version(self, set_id: UUID, version: StoredVersion) -> None: ...

    async def update_set(self, set_id: UUID, *, name: str, latest_version: int) -> None:
        """이름과 최신 판 번호를 고쳐 적는다. 같은 이름이 있으면 `EvaluationSetNameTaken`이고
        아무것도 고치지 않는다."""
        ...

    async def delete_set(self, set_id: UUID) -> None:
        """세트와 그 판을 지운다. 평가가 있는 세트에는 부르지 않는다."""
        ...

    async def add_evaluation(self, evaluation: StoredEvaluation) -> None: ...

    async def find_evaluation(self, evaluation_id: UUID) -> StoredEvaluation | None: ...

    async def lock_evaluation(self, evaluation_id: UUID) -> StoredEvaluation | None:
        """`find_evaluation`과 같되 트랜잭션이 끝날 때까지 그 평가의 줄을 잠근다."""
        ...

    async def delete_evaluation(self, evaluation_id: UUID) -> None:
        """평가의 줄과 그 시도, 그 시도의 사람의 판정을 지운다."""
        ...

    async def list_evaluations(self, set_id: UUID | None) -> list[StoredEvaluation]:
        """평가 전부. `set_id`를 주면 그 세트로 돌린 것만. 차례는 정하지 않는다."""
        ...

    async def replace_evaluation(
        self, evaluation: StoredEvaluation, *, expected: EvaluationState
    ) -> bool:
        """같은 식별자의 줄을 고쳐 적는다. 지금 상태가 `expected`가 아니면 고치지 않고 거짓이다."""
        ...

    async def add_attempt(self, attempt: StoredAttempt) -> None: ...

    async def replace_attempt(self, attempt: StoredAttempt) -> None:
        """같은 평가, 항목, 회차, 시도 번호의 줄을 고쳐 적는다."""
        ...

    async def list_attempts(self, evaluation_ids: Sequence[UUID]) -> list[StoredAttempt]:
        """그 평가들의 시도. 평가 안에서는 항목, 회차, 시도 번호 차례다."""
        ...

    async def list_verdicts(self, evaluation_ids: Sequence[UUID]) -> list[StoredVerdict]:
        """그 평가들의 시도에 적은 사람의 판정. 차례는 정하지 않는다."""
        ...

    async def save_verdict(self, verdict: StoredVerdict) -> None:
        """같은 실행의 판정이 있으면 통째로 바꾼다."""
        ...

    async def delete_verdict(self, run_id: str) -> None:
        """그 실행의 사람의 판정을 지운다. 없으면 아무 일도 없다."""
        ...


class EvaluationStore(Protocol):
    def transaction(self) -> AbstractAsyncContextManager[EvaluationWork]:
        """정상으로 나가면 커밋하고 예외로 나가면 되돌린다."""
        ...

    def snapshot(self) -> AbstractAsyncContextManager[EvaluationWork]:
        """읽기만 하는 트랜잭션. 안의 모든 문장이 처음 문장의 시점을 본다. 여러 문장으로 응답을 짓는
        읽기가 쓴다. 그사이에 지워지거나 바뀐 줄이 섞이지 않는다."""
        ...
