"""평가 저장소 포트(`agent_os.evaluation.store.EvaluationStore`)와 평가 실행의 트레이스와 worker
잠금의 가짜.

평가를 다루지 않는 시험이 `create_app`에 넘긴다. 포트를 상속하지 않고 시그니처로 만족한다. 평가
경로를 미는 시험(`test_evaluation_sets_http.py`)은 가짜가 아니라 진짜 테스트 데이터베이스를 쓴다.
저장의 겹침과 지우기의 거부가 트랜잭션과 외래 키에 기대기 때문이다.
"""

from __future__ import annotations

from contextlib import AbstractAsyncContextManager
from uuid import UUID

from agent_os.core.ports import TraceStore
from agent_os.evaluation.ports import WorkerHold
from agent_os.evaluation.store import EvaluationWork

_UNUSED = "이 시험은 평가 저장소를 쓰지 않는다"


class UnusedEvaluations:
    """트랜잭션을 열면 시험의 전제가 틀린 것이라 터뜨린다."""

    def transaction(self) -> AbstractAsyncContextManager[EvaluationWork]:
        raise AssertionError(_UNUSED)

    def snapshot(self) -> AbstractAsyncContextManager[EvaluationWork]:
        raise AssertionError(_UNUSED)


class UnusedEvaluationTraces:
    """평가의 실행 기록을 읽지도 지우지도 않는 시험이 넘긴다."""

    def for_evaluation(self, evaluation_id: UUID) -> TraceStore:
        raise AssertionError("이 시험은 평가의 실행 기록을 열지 않는다")

    async def remove(self, evaluation_id: UUID) -> None:
        raise AssertionError("이 시험은 평가를 지우지 않는다")


class UnusedWorkerLock:
    """평가를 읽지 않는 시험이 넘긴다. 불리면 시험의 전제가 틀린 것이라 터뜨린다."""

    def worker_running(self) -> bool:
        raise AssertionError("이 시험은 worker 잠금을 쓰지 않는다")

    def try_hold(self) -> WorkerHold | None:
        raise AssertionError("이 시험은 worker 잠금을 쓰지 않는다")
