"""옛 트레이스 견본을 지금 코드로 읽는 시험(ADR 0068 결정 "옛 트레이스의 견본").

`trace_samples/<판 번호>.jsonl` 은 낸 판의 이미지에서 `agent-os run` 으로 뽑은 트레이스 파일이다.
판을 올린 운영자의 옛 실행이 새 판의 관리 화면에서 그대로 열리는 것을 이 시험이 커밋마다 지킨다.
견본은 `tools/trace_sample.py` 가 뽑고 더한다. 옛 견본은 지우지 않는다.

견본은 이벤트 둘(`run_started`, `run_finished`)뿐이다. 도구 호출, 실패, 승인, 이어 가기의 옛 모양은
이 길로 얻지 못해 `test_jsonl.py` 의 옛 형식 시험이 지킨다.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from tools.trace_sample import (
    SAMPLES_DIR,
    extract_current,
    sample_names,
    shape_difference,
    shape_of,
)

from agent_os.adapters.jsonl import JsonlTrace
from agent_os.core.ports import PluginError, RunSummary, UnknownEvent, UnreadableTrace
from agent_os.sdk import RunId

# 이 판들의 견본은 저장소에 이미 있고 지우지 않는다. 폴더 경로가 틀리면 아래 시험이 위반 0으로
# 조용히 초록이 되므로 이 여섯이 있는지를 먼저 본다.
RELEASED = [f"0.1.0-rc.{number}" for number in range(1, 7)]
SAMPLES = sample_names(SAMPLES_DIR)


def _run_id_of(sample: Path) -> RunId:
    header = json.loads(sample.read_text(encoding="utf-8").splitlines()[0])
    return RunId(header["run_id"])


def _stored(sample: Path, directory: Path) -> RunId:
    """저장소가 읽는 이름(`<실행 식별자>.jsonl`)으로 견본을 놓는다. 바이트 그대로 옮긴다."""
    run_id = _run_id_of(sample)
    (directory / f"{run_id}.jsonl").write_bytes(sample.read_bytes())
    return run_id


def test_이미_낸_판_여섯의_견본이_모두_있다() -> None:
    assert set(RELEASED) <= set(SAMPLES), (
        f"견본 폴더 {SAMPLES_DIR} 에 이미 낸 판의 견본이 빠졌다. 옛 견본은 지우지 않는다."
    )


@pytest.mark.parametrize("name", SAMPLES)
def test_견본을_지금_코드의_단건_읽기가_예외_없이_읽고_모르는_이벤트가_없다(
    name: str, tmp_path: Path
) -> None:
    run_id = _stored(SAMPLES_DIR / f"{name}.jsonl", tmp_path)
    trace = JsonlTrace(tmp_path).read(run_id)
    assert trace is not None
    known = [event for event in trace.events if not isinstance(event, UnknownEvent)]
    assert len(known) == len(trace.events), "모르는 이벤트가 있다"
    assert [event.type for event in known] == ["run_started", "run_finished"]


@pytest.mark.parametrize("name", SAMPLES)
def test_견본이_목록에서_읽지_못하는_표지가_아니라_요약으로_나온다(
    name: str, tmp_path: Path
) -> None:
    run_id = _stored(SAMPLES_DIR / f"{name}.jsonl", tmp_path)
    (row,) = JsonlTrace(tmp_path).list()
    assert isinstance(row, RunSummary), row
    assert row.run_id == run_id
    assert row.status == "finished"


def test_형식_번호가_모르는_값인_견본은_읽히지_않아_위의_시험이_읽기를_가른다(
    tmp_path: Path,
) -> None:
    sample = SAMPLES_DIR / f"{RELEASED[-1]}.jsonl"
    run_id = _run_id_of(sample)
    broken = sample.read_text(encoding="utf-8").replace(
        '"schema_version":"3"', '"schema_version":"99"'
    )
    assert broken != sample.read_text(encoding="utf-8")
    (tmp_path / f"{run_id}.jsonl").write_text(broken, encoding="utf-8", newline="\n")
    store = JsonlTrace(tmp_path)
    with pytest.raises(PluginError, match="schema_version"):
        store.read(run_id)
    (row,) = store.list()
    assert isinstance(row, UnreadableTrace)


def test_지금_코드가_쓰는_트레이스의_꼴이_가장_새_견본과_같다() -> None:
    newest = SAMPLES_DIR / f"{SAMPLES[-1]}.jsonl"
    differences = shape_difference(shape_of(newest.read_bytes()), shape_of(extract_current()))
    assert differences == [], (
        f"지금 코드가 쓰는 트레이스의 꼴이 가장 새 견본({SAMPLES[-1]})과 달라졌다:\n  "
        + "\n  ".join(differences)
        + "\n지금 코드의 새 견본을 더한다(이 변경이 실릴 판 번호를 이름으로 준다):\n"
        "  uv run python tools/trace_sample.py current <판 번호>\n"
        "옛 견본은 지우지 않는다. 옛 견본이 지금 코드로 읽히지 않으면 읽는 쪽을 고친다."
    )
