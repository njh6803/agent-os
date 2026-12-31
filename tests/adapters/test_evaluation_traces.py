"""평가 하나의 트레이스를 모두 지우는 길을 바깥 행동만 본다(answer-eval 13).

지우기는 그 평가의 폴더 안만 지운다. 링크가 들어 있어도 가리킨 곳은 건드리지 않는다.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path
from uuid import UUID, uuid4

from agent_os.adapters.evaluation_traces import JsonlEvaluationTraces
from agent_os.evaluation.ports import EvaluationTraces


def _link(target: Path, link: Path) -> None:
    """폴더를 가리키는 링크. 윈도는 권한 없이 만들 수 있는 정션, 그 밖은 심볼릭 링크다."""
    if sys.platform == "win32":
        import _winapi

        _winapi.CreateJunction(str(target), str(link))
    else:
        os.symlink(target, link, target_is_directory=True)


def _folder(traces: Path, evaluation_id: UUID) -> Path:
    folder = traces / "evaluations" / str(evaluation_id)
    folder.mkdir(parents=True)
    (folder / "one.jsonl").write_text("{}\n", encoding="utf-8")
    return folder


def _outside(root: Path) -> Path:
    outside = root / "outside"
    outside.mkdir()
    (outside / "keep.txt").write_text("남아야 한다", encoding="utf-8")
    return outside


async def test_평가의_폴더만_지우고_다른_평가의_폴더는_둔다(tmp_path: Path) -> None:
    traces: EvaluationTraces = JsonlEvaluationTraces(tmp_path)
    mine, other = uuid4(), uuid4()
    folder, kept = _folder(tmp_path, mine), _folder(tmp_path, other)

    await traces.remove(mine)

    assert not folder.exists()
    assert (kept / "one.jsonl").is_file()


async def test_폴더가_없는_평가를_지워도_오류가_아니다(tmp_path: Path) -> None:
    traces: EvaluationTraces = JsonlEvaluationTraces(tmp_path)

    await traces.remove(uuid4())

    assert not (tmp_path / "evaluations").exists()


async def test_폴더_안의_링크는_따라가지_않는다(tmp_path: Path) -> None:
    traces: EvaluationTraces = JsonlEvaluationTraces(tmp_path / "traces")
    mine = uuid4()
    folder = _folder(tmp_path / "traces", mine)
    outside = _outside(tmp_path)
    _link(outside, folder / "link")

    await traces.remove(mine)

    assert not folder.exists()
    assert (outside / "keep.txt").read_text(encoding="utf-8") == "남아야 한다"


async def test_폴더_자리가_링크면_링크만_없앤다(tmp_path: Path) -> None:
    traces: EvaluationTraces = JsonlEvaluationTraces(tmp_path / "traces")
    mine = uuid4()
    outside = _outside(tmp_path)
    (tmp_path / "traces" / "evaluations").mkdir(parents=True)
    link = tmp_path / "traces" / "evaluations" / str(mine)
    _link(outside, link)

    await traces.remove(mine)

    assert not os.path.lexists(link)
    assert (outside / "keep.txt").read_text(encoding="utf-8") == "남아야 한다"
