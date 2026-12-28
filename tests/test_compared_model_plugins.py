"""저장소에 든 견줄 모델 플러그인 넷. 평가를 시작할 때 고르는 모델이고, 기본 모델
(`claude-opus-5`)과 모델 이름만 다른 같은 모양이다(명세 `.scratch/answer-eval/spec.md` "모델
플러그인 넷"). 실물 플러그인 루트(`plugins/`)를 실제 파일시스템 어댑터로 읽는다.
"""

from pathlib import Path

import pytest

from agent_os.adapters.filesystem import FilesystemPlugins
from agent_os.core.ports import PluginSource
from agent_os.sdk import PluginKind, PluginManifest, PluginName

REPO_ROOT = Path(__file__).resolve().parents[1]
DEFAULT = PluginName("claude-opus-5")
COMPARED = ("claude-haiku-5-5", "claude-sonnet-5-6", "claude-opus-5-6", "claude-opus-5-5")


def _read(name: PluginName) -> PluginManifest:
    plugins: PluginSource = FilesystemPlugins(REPO_ROOT / "plugins")
    found = plugins.read_manifest(PluginKind.MODEL, name)
    assert found is not None, f"모델 플러그인 {name} 이 없다"
    return found


@pytest.mark.parametrize("name", COMPARED)
def test_견줄_모델_플러그인은_기본_모델과_이름만_다른_같은_모양이다(name: str) -> None:
    expected = _read(DEFAULT).model_copy(update={"name": PluginName(name), "model_id": name})

    assert _read(PluginName(name)) == expected
