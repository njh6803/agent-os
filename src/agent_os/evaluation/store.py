"""평가의 저장소 포트(ADR 0069 결정 "층"). 세트와 판을 읽고 쓰는 일은 모두 한 트랜잭션 안에서
한다. 어댑터는 이 포트를 상속하지 않고 시그니처로 만족한다.

줄의 모양과 저장소가 던지는 예외도 여기 둔다. 어댑터는 `evaluation`을 import하므로 같은 모양을
따로 적지 않는다. 줄은 칸 전부를 든다. 뒤 티켓이 칸을 채우기 시작해도 어댑터를 고치지 않게
하려는 것이다(명세 "저장").
"""

from __future__ import annotations

from contextlib import AbstractAsyncContextManager
from dataclasses import dataclass
from datetime import datetime
from typing import Protocol
from uuid import UUID

from agent_os.evaluation.content import EvaluationItem, EvaluationSetSettings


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


class EvaluationStore(Protocol):
    def transaction(self) -> AbstractAsyncContextManager[EvaluationWork]:
        """정상으로 나가면 커밋하고 예외로 나가면 되돌린다."""
        ...
