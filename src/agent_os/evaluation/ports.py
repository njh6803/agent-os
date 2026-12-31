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


class WorkerHold(Protocol):
    """서버가 쥔 worker의 잠금. 놓으면 worker가 뜰 수 있다."""

    def release(self) -> None: ...


class WorkerLock(Protocol):
    """worker가 떠 있는 동안 쥐는 잠금."""

    def worker_running(self) -> bool:
        """지금 worker가 떠 있는가."""
        ...

    def try_hold(self) -> WorkerHold | None:
        """worker가 떠 있지 않으면 잠금을 쥔 것을 주고, 떠 있으면 `None`이다. 놓기 전까지 worker가
        뜨지 못한다. 쥔 동안에는 `worker_running`이 그 잠금을 worker로 읽으므로, 한 프로세스에서
        쥐는 일과 묻는 일은 부르는 쪽이 줄 세운다. 잠금 파일의 폴더가 있을 때만 부른다."""
        ...
