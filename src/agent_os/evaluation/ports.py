"""평가가 저장소 밖에서 쓰는 포트 둘: 평가 실행의 트레이스와 worker의 잠금(ADR 0069).

저장소 포트는 `store.py`에 있다. 어댑터가 시그니처로 만족하고 `main`이 조립한다.
"""

from __future__ import annotations

from typing import Protocol
from uuid import UUID

from agent_os.core.ports import TraceStore


class EvaluationTraces(Protocol):
    """평가 실행의 트레이스. 운영자의 실행 목록과 대화 목록에 섞이지 않는 자리에 둔다."""

    def for_evaluation(self, evaluation_id: UUID) -> TraceStore:
        """그 평가의 실행만 쓰고 읽는 트레이스 저장소."""
        ...

    async def remove(self, evaluation_id: UUID) -> None:
        """그 평가의 트레이스를 모두 지운다. 하나도 없어도 오류가 아니다."""
        ...


class WorkerLock(Protocol):
    """worker가 떠 있는 동안 쥐는 잠금."""

    def worker_running(self) -> bool:
        """지금 worker가 떠 있는가."""
        ...
