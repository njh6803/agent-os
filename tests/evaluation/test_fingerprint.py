"""설정의 지문(answer-eval 명세 "도는 동안 바뀐 설정"). 파일을 고친 뒤의 알림은
`tests/test_evaluation_settings_http.py`가 본다."""

from __future__ import annotations

from pathlib import Path

import pytest
from tests.evaluation_support import CHOSEN_MODEL, JUDGE_MODEL, plugins_root

from agent_os.adapters.filesystem import FilesystemPlugins
from agent_os.core.ports import Rules
from agent_os.evaluation.fingerprint import (
    ChangedCount,
    changed_since,
    judge_fingerprint,
    settings_fingerprint,
)
from agent_os.sdk import PluginKind, PluginManifest, PluginName, Skill

ASSISTANT = PluginName("assistant")
MODEL = PluginName(CHOSEN_MODEL)
RULES = 'schema_version = "1"\n'


class _Unreadable(FilesystemPlugins):
    """무엇을 읽든 뜻하지 않은 예외를 내는 플러그인 소스."""

    def read_manifest(self, kind: PluginKind, name: PluginName) -> PluginManifest | None:
        raise OSError("읽기가 안 된다")

    def read_skill(self, name: PluginName) -> Skill | None:
        raise OSError("읽기가 안 된다")

    def read_rules(self) -> Rules:
        raise OSError("읽기가 안 된다")


class _NoDocument(FilesystemPlugins):
    """스킬의 글만 뜻하지 않은 예외를 내는 플러그인 소스."""

    def read_skill(self, name: PluginName) -> Skill | None:
        raise OSError("읽기가 안 된다")


def _fingerprint(root: Path) -> str:
    return settings_fingerprint(FilesystemPlugins(root), ASSISTANT, MODEL)


def _root(folder: Path) -> Path:
    return plugins_root(folder, "http://doc-search.test/mcp")


# 이 시험이 직접 짓는 설정이라 저장소의 플러그인을 고쳐도 바뀌지 않는다
FIXED = {
    "agents/helper/plugin.toml": (
        'schema_version = "1"\nkind = "agent"\nname = "helper"\nversion = "0.1.0"\n'
        'entrypoint = "agent:Helper"\nmcp = ["search"]\nskills = ["cite"]\n'
    ),
    "mcp/search/plugin.toml": (
        'schema_version = "1"\nkind = "mcp"\nname = "search"\nversion = "0.1.0"\n'
        '[server]\ncommand = "run"\n'
    ),
    "skills/cite/plugin.toml": (
        'schema_version = "1"\nkind = "skill"\nname = "cite"\nversion = "0.1.0"\n'
    ),
    "skills/cite/SKILL.md": "---\nname: cite\ndescription: 설명\n---\n\n본문\n",
    "models/small/plugin.toml": (
        'schema_version = "1"\nkind = "model"\nname = "small"\nversion = "0.1.0"\n'
        'provider = "anthropic"\nmodel_id = "small-1"\n'
    ),
    "rules.toml": RULES + '[agents.helper]\nask = ["search:find"]\n',
}


def test_고정한_설정의_지문은_그대로다(tmp_path: Path) -> None:
    """빨갛다면 지문의 모양이 바뀐 것이고, 그러면 이미 끝난 평가를 다시 돌릴 때 설정이 바뀐 것으로
    읽힌다. 매니페스트에 기본값이 있는 칸을 더하는 것으로는 바뀌지 않아야 한다."""
    for relative, text in FIXED.items():
        file = tmp_path / relative
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(text, encoding="utf-8")
    source = FilesystemPlugins(tmp_path)

    assert (
        settings_fingerprint(source, PluginName("helper"), PluginName("small")),
        judge_fingerprint(source, PluginName("small")),
    ) == (
        "8bed021c80f73a7137e671e39a4c3dc4bb8c957d13a60e624c5a6d5bffb60d00",
        "8527e4c7d199248088e29e1d89664dabd22b30807bec8f4c63fa18cc414b08ba",
    )


def test_읽기가_뜻하지_않은_예외를_내도_지문을_뜬다(tmp_path: Path) -> None:
    source = _Unreadable(tmp_path)

    assert settings_fingerprint(source, ASSISTANT, MODEL)
    assert judge_fingerprint(source, PluginName(JUDGE_MODEL))


@pytest.mark.parametrize(
    "broken",
    [
        "agents/assistant/plugin.toml",
        "skills/cite-sources/SKILL.md",
        "skills/cite-sources/plugin.toml",
        "mcp/doc-search/plugin.toml",
        f"models/{CHOSEN_MODEL}/plugin.toml",
        "rules.toml",
    ],
)
def test_없거나_깨진_파일은_지문을_바꾼다(tmp_path: Path, broken: str) -> None:
    root = _root(tmp_path)
    before = _fingerprint(root)

    (root / broken).write_bytes(b"\xff\xfe [")
    garbled = _fingerprint(root)
    (root / broken).unlink()
    missing = _fingerprint(root)

    assert before not in (garbled, missing)


def test_규칙_줄의_차례와_반복은_같은_지문이고_표와_목록은_다른_지문이다(tmp_path: Path) -> None:
    root = _root(tmp_path)

    def written(tables: str) -> str:
        (root / "rules.toml").write_text(RULES + tables, encoding="utf-8")
        return _fingerprint(root)

    own = written('[agents.assistant]\ndeny = ["a", "doc-search:b"]\n')
    reordered = written('[agents.assistant]\ndeny = ["doc-search:b", "a", "a"]\n')
    moved = written('[common]\ndeny = ["a"]\n[agents.assistant]\ndeny = ["doc-search:b"]\n')
    asked = written('[agents.assistant]\nask = ["a", "doc-search:b"]\n')

    assert (reordered == own, moved == own, asked == own) == (True, False, False)


def test_스킬의_글을_읽다_난_뜻밖의_예외도_읽지_못함으로_센다(tmp_path: Path) -> None:
    root = _root(tmp_path)

    assert settings_fingerprint(_NoDocument(root), ASSISTANT, MODEL) != _fingerprint(root)


def test_매니페스트가_모델을_정한_에이전트는_그_모델의_설정을_본다(tmp_path: Path) -> None:
    root = _root(tmp_path)
    agent = root / "agents" / "assistant" / "plugin.toml"
    agent.write_text(
        agent.read_text(encoding="utf-8") + 'model = "default-model"\n', encoding="utf-8"
    )
    before = _fingerprint(root)

    chosen = root / "models" / CHOSEN_MODEL / "plugin.toml"
    chosen.write_text(chosen.read_text(encoding="utf-8").replace("0.2.0", "0.3.0"), "utf-8")
    other_model_edited = _fingerprint(root)
    declared = root / "models" / "default-model" / "plugin.toml"
    declared.write_text(declared.read_text(encoding="utf-8").replace("0.2.0", "0.3.0"), "utf-8")

    after = _fingerprint(root)

    # 평가의 모델을 고친 것은 지문에 들지 않고, 매니페스트가 정한 모델을 고친 것은 든다
    assert (other_model_edited == before, after == before) == (True, False)


def test_시작할_때의_지문이_없으면_알리지_않고_빈_지문은_세지_않는다() -> None:
    assert changed_since(None, ["a", "b"]) is None
    assert changed_since("a", ["a", None]) is None
    assert changed_since("a", []) is None
    assert changed_since("a", ["a", "b", None, "b"]) == ChangedCount(changed=2, total=3)
