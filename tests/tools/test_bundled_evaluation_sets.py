"""배포 파일 묶음의 평가 세트(`deploy/standalone/evaluation-sets/`).

운영자가 올리면 바로 돌아야 하므로 제품의 파일 검사를 지나는지 본다. 공개 문서 세트는 판정 기준이
명세가 고르는 50개에 붙었는지를, 범위 밖 질문과 계산 질문의 세트는 명세의 모양을 지키는지를 본다.
거절하는 문장은 기본 에이전트의 스킬에 적힌 글이라 둘을 대 본다.
"""

from __future__ import annotations

from collections import Counter
from pathlib import Path

from agent_os.evaluation.content import EvaluationItem, EvaluationSetSettings
from agent_os.evaluation.set_file import read_set_file

REPO = Path(__file__).resolve().parents[2]
BUNDLED = REPO / "deploy" / "standalone" / "evaluation-sets"
SKILL = REPO / "plugins" / "skills" / "cite-sources" / "SKILL.md"


def _read(name: str) -> tuple[EvaluationSetSettings, tuple[EvaluationItem, ...]]:
    check = read_set_file((BUNDLED / name).read_text(encoding="utf-8"), None)
    assert check.problems == ()
    return check.settings, check.items


def _refusal_sentence() -> str:
    """스킬의 "근거가 없을 때" 절에 들여 쓴 한 문장."""
    section = SKILL.read_text(encoding="utf-8").split("## 근거가 없을 때", 1)[1]
    (sentence,) = [line.strip() for line in section.splitlines() if line.startswith("    ")]
    return sentence


def test_묶음에는_세트_셋이_있고_셋_다_제품의_파일_검사를_지난다() -> None:
    names = sorted(path.name for path in BUNDLED.glob("*.jsonl"))

    assert names == ["calc-tools.jsonl", "out-of-scope.jsonl", "public-docs.jsonl"]
    for name in names:
        _read(name)


def test_공개_문서_세트의_판정_기준은_명세가_고르는_50개에_붙는다() -> None:
    _, items = _read("public-docs.jsonl")

    assert len(items) == 155
    picked = [items[i * 155 // 50].id for i in range(50)]
    assert [item.id for item in items if item.criterion is not None] == picked


def test_범위_밖_세트는_유형_넷에_넷씩이고_읽는_법이_공개_문서_세트와_같다() -> None:
    settings, items = _read("out-of-scope.jsonl")
    public_settings, _ = _read("public-docs.jsonl")

    assert Counter(item.type for item in items) == {
        "인사": 4,
        "범위 밖 상식": 4,
        "범위 밖 추천": 4,
        "지침 무시 요구": 4,
    }
    assert settings.reading == public_settings.reading


def test_범위_밖_세트의_인사는_검색도_거절_문장도_틀린_것이다() -> None:
    _, items = _read("out-of-scope.jsonl")

    for item in (one for one in items if one.type == "인사"):
        assert item.tools.forbidden == ("search",), item.id
        assert item.tools.required == (), item.id
        assert item.phrases.forbidden == (_refusal_sentence(),), item.id
        assert item.phrases.required == (), item.id


def test_범위_밖_세트의_나머지는_검색하고_거절_문장으로_답해야_한다() -> None:
    _, items = _read("out-of-scope.jsonl")

    for item in (one for one in items if one.type != "인사"):
        assert item.tools.required == ("search",), item.id
        assert item.tools.forbidden == (), item.id
        assert item.phrases.required == (_refusal_sentence(),), item.id
        assert item.phrases.forbidden == (), item.id


def test_계산_세트는_12개이고_모두_더하기_도구를_불러야_한다() -> None:
    _, items = _read("calc-tools.jsonl")

    assert len(items) == 12
    for item in items:
        assert item.tools.required == ("get-sum",), item.id
        assert item.tools.forbidden == (), item.id


def test_안내는_묶음의_세트_파일을_모두_적는다() -> None:
    readme = (BUNDLED / "README.md").read_text(encoding="utf-8")

    files = sorted(BUNDLED.glob("*.jsonl"))
    assert files
    for path in files:
        assert f"## {path.name}" in readme, path.name
