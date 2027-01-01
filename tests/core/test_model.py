"""모델이 돌려준 것이 경계에서 우리 타입으로 감싸이는지. 그리고 실제 호출 하나."""

import os
from collections.abc import Mapping, Sequence
from pathlib import Path

import pytest
from langchain_core.messages import AIMessage, BaseMessage
from langchain_core.messages.tool import ToolCall as LangchainToolCall
from tests.fake_chat_model import FakeChatModel

from agent_os.adapters.filesystem import FilesystemPlugins
from agent_os.adapters.models import ManifestModels
from agent_os.core.loop import ModelCaller, model_caller, run_loop
from agent_os.core.model import ModelReply, reply_from
from agent_os.core.ports import ChatModel, ModelSource, PluginSource, ToolResult, ToolSpec
from agent_os.core.receiving import Receiving
from agent_os.sdk import Json, ModelReceive, PluginKind, PluginName, ToolCall

NO_TOOLS: Sequence[ToolSpec] = []
REPO_ROOT = Path(__file__).resolve().parents[2]
# 저장소가 싣는 기본 모델 플러그인(`plugins/models/claude-opus-5`).
DEFAULT_MODEL_PLUGIN = PluginName("claude-opus-5")


async def _no_tool(name: str, args: Mapping[str, Json]) -> ToolResult:
    """도구가 없으니 불리면 안 된다. 불리면 시끄럽게."""
    raise LookupError(name)


def _recording(model: ChatModel, calls: list[ModelReply]) -> ModelCaller:
    """모델 호출자를 기록으로 감싼다. 컨텍스트가 재생과 기록으로 감싸는 자리와 같은 이음매다."""
    invoke = model_caller(model, NO_TOOLS, Receiving(ModelReceive.PIECES, silence=300))

    async def ask(messages: Sequence[BaseMessage]) -> AIMessage:
        message = await invoke(messages)
        calls.append(reply_from(message))
        return message

    return ask


def test_모델_응답은_이름_텍스트_토큰_수를_우리_타입으로_바꾼다() -> None:
    message = AIMessage(
        content="4",
        response_metadata={"model_name": "m"},
        usage_metadata={"input_tokens": 7, "output_tokens": 1, "total_tokens": 8},
    )

    assert reply_from(message) == ModelReply(
        model="m", text="4", input_tokens=7, output_tokens=1, tool_calls=()
    )


def test_토큰과_이름_정보가_없는_응답은_0과_unknown으로_센다() -> None:
    assert reply_from(AIMessage(content="ok")) == ModelReply(
        model="unknown", text="ok", input_tokens=0, output_tokens=0, tool_calls=()
    )


def test_모델이_요청한_도구_호출도_우리_타입으로_바뀐다() -> None:
    message = AIMessage(
        content="",
        tool_calls=[LangchainToolCall(name="add", args={"a": 2, "b": 2}, id="c1")],
    )

    assert reply_from(message).tool_calls == (ToolCall(id="c1", name="add", args={"a": 2, "b": 2}),)


async def test_도구_없는_루프는_한_바퀴로_끝나고_마지막_텍스트를_돌려준다() -> None:
    model: ChatModel = FakeChatModel(messages=iter([AIMessage(content="4")]))
    calls: list[ModelReply] = []

    text = await run_loop(_recording(model, calls), "2+2?", call=_no_tool)

    assert text == "4"
    assert len(calls) == 1


@pytest.mark.llm
async def test_Anthropic_모델이_실제로_답한다() -> None:
    """원칙 I의 판정. 키가 없으면 skip이 아니라 실패한다. 저장소의 모델 매니페스트를 읽어 모델
    소스가 만든 모델로 부른다."""
    assert "ANTHROPIC_API_KEY" in os.environ, "ANTHROPIC_API_KEY 가 없다. .env 를 확인한다"
    plugins: PluginSource = FilesystemPlugins(REPO_ROOT / "plugins")
    models: ModelSource = ManifestModels()
    manifest = plugins.read_manifest(PluginKind.MODEL, DEFAULT_MODEL_PLUGIN)
    assert manifest is not None, "저장소의 기본 모델 플러그인이 없다"
    model = models.build(manifest)
    calls: list[ModelReply] = []

    text = await run_loop(
        _recording(model, calls), "숫자 하나만 답한다. 2 더하기 2는?", call=_no_tool
    )

    assert "4" in text
    assert calls[0].model == manifest.model_id
    assert calls[0].input_tokens > 0
    assert calls[0].output_tokens > 0
