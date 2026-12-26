"""평가 실행의 트레이스. `agent_os.evaluation.ports`의 `EvaluationTraces` 포트를 시그니처로
만족한다.

트레이스 폴더의 `evaluations/<평가 식별자>/`에 지금의 JSONL 어댑터를 그대로 쓴다. 운영자의 실행
목록과 대화 목록은 하위 폴더를 훑지 않아 섞이지 않고, 백업은 트레이스 폴더를 통째로 묶어 함께
담는다(ADR 0069).
"""

from __future__ import annotations

from pathlib import Path
from uuid import UUID

from agent_os.adapters.jsonl import JsonlTrace

FOLDER = "evaluations"


class JsonlEvaluationTraces:
    def __init__(self, traces: Path) -> None:
        self._traces = traces

    def for_evaluation(self, evaluation_id: UUID) -> JsonlTrace:
        # 식별자는 UUID로 읽고 다시 적은 글만 경로에 쓴다
        return JsonlTrace(self._traces / FOLDER / str(evaluation_id))
