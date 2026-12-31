"""평가 실행의 트레이스. `agent_os.evaluation.ports`의 `EvaluationTraces` 포트를 시그니처로
만족한다.

트레이스 폴더의 `evaluations/<평가 식별자>/`에 지금의 JSONL 어댑터를 그대로 쓴다. 운영자의 실행
목록과 대화 목록은 하위 폴더를 훑지 않아 섞이지 않고, 백업은 트레이스 폴더를 통째로 묶어 함께
담는다(ADR 0069).
"""

from __future__ import annotations

import shutil
from pathlib import Path
from uuid import UUID

from anyio import to_thread

from agent_os.adapters.jsonl import JsonlTrace

FOLDER = "evaluations"


class JsonlEvaluationTraces:
    def __init__(self, traces: Path) -> None:
        self._traces = traces

    def for_evaluation(self, evaluation_id: UUID) -> JsonlTrace:
        return JsonlTrace(self._folder(evaluation_id))

    async def remove(self, evaluation_id: UUID) -> None:
        # anyio의 취소 범위에서 온 취소는 지우던 일이 끝난 뒤에 올라온다(`run_sync`의 기본값). 그
        # 취소에는 평가의 줄 잠금이 풀린 뒤에 지우기가 남지 않는다
        await to_thread.run_sync(_remove_folder, self._folder(evaluation_id))

    def _folder(self, evaluation_id: UUID) -> Path:
        # 식별자는 UUID로 읽고 다시 적은 글만 경로에 쓴다
        return self._traces / FOLDER / str(evaluation_id)


def _remove_folder(folder: Path) -> None:
    """폴더와 그 안을 지운다. 링크를 따라가지 않는다. 폴더 자리가 링크면 링크만 없애고, 안의 링크는
    `shutil.rmtree`가 링크째 없앤다. 폴더가 없으면 할 일이 없다."""
    if folder.is_junction():
        folder.rmdir()
    elif folder.is_symlink():
        folder.unlink()
    elif folder.exists():
        shutil.rmtree(folder)
