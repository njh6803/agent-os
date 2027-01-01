"""Anthropic 모듈이 `ChatAnthropic` 을 만드는 것. 제공사로 가르는 것은 `test_models.py` 가 본다."""

import asyncio

import anthropic
import anyio
import pytest
from langchain_anthropic import ChatAnthropic
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, AIMessageChunk
from tests.adapters.fake_model_server import (
    Cut,
    FakeModelServer,
    Pause,
    Reply,
    anthropic_error_event,
    anthropic_error_reply,
    anthropic_events,
    anthropic_message,
)

from agent_os.adapters.anthropic import MAX_TOKENS, chat_anthropic
from agent_os.core.model import finish_reason, reply_from
from agent_os.core.ports import ResponseCut

# 연결이 닫히기를 기다리는 기한(초). 홀로 돌면 0.1초 안쪽이다.
PATIENCE_SECONDS = 20.0


def _build(max_tokens: int | None = None, temperature: float | None = None) -> ChatAnthropic:
    model = chat_anthropic("claude-haiku-4-5", max_tokens, temperature)
    assert isinstance(model, ChatAnthropic)
    return model


def test_모델_id_가_모델에_닿는다() -> None:
    assert _build().model == "claude-haiku-4-5"


def test_max_tokens_를_적지_않으면_어댑터의_기본값이_닿는다() -> None:
    assert _build().max_tokens == MAX_TOKENS


def test_max_tokens_를_적으면_그_값이_닿는다() -> None:
    assert _build(max_tokens=2048).max_tokens == 2048


def test_temperature_를_적지_않으면_제공사의_기본값에_맡긴다() -> None:
    assert _build().temperature is None


def test_temperature_를_적으면_그_값이_닿는다() -> None:
    assert _build(temperature=0.25).temperature == 0.25


# 조금씩 받기 (answer-streaming 02) ------------------------------------------------------------

TOOL_USE = ("add", {"a": 2, "b": 3})
ADD_TOOL: dict[str, object] = {
    "type": "function",
    "function": {
        "name": "add",
        "description": "두 수를 더한다",
        "parameters": {
            "type": "object",
            "properties": {"a": {"type": "integer"}, "b": {"type": "integer"}},
            "required": ["a", "b"],
        },
    },
}


@pytest.fixture(autouse=True)
def _clean_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    """바깥 환경의 변수가 이 시험의 요청을 다른 곳으로 보내지 않게 한다."""
    for name in (
        "ANTHROPIC_API_URL",
        "ANTHROPIC_BASE_URL",
        "ANTHROPIC_PROXY",
        "ANTHROPIC_AUTH_TOKEN",
        "ANTHROPIC_CUSTOM_HEADERS",
    ):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-ant-test-key")


def _served(monkeypatch: pytest.MonkeyPatch, server: FakeModelServer) -> BaseChatModel:
    monkeypatch.setenv("ANTHROPIC_API_URL", server.root_url)
    return _build()


async def _in_pieces(model: BaseChatModel) -> AIMessage:
    """core 가 조각으로 받는 길(`bind_tools` 뒤 `astream`). 조각을 더해 하나로 만든다."""
    whole: AIMessageChunk | None = None
    async for piece in model.bind_tools([ADD_TOOL]).astream("2 더하기 3은?"):
        assert isinstance(piece, AIMessageChunk)
        whole = piece if whole is None else whole + piece
    assert whole is not None
    return whole


async def _stream_failure(model: BaseChatModel) -> Exception:
    try:
        await _in_pieces(model)
    except Exception as error:
        failure = error
    else:
        raise AssertionError("호출이 실패해야 한다")
    return failure


async def test_조금씩_받은_답은_한꺼번에_받은_답과_같다(monkeypatch: pytest.MonkeyPatch) -> None:
    whole_reply = anthropic_message(text="다섯", tool_use=TOOL_USE, stop_reason="tool_use")
    events = anthropic_events(text=("다", "섯"), tool_use=TOOL_USE, stop_reason="tool_use")
    with FakeModelServer(whole_reply, Reply.sse(*events)) as server:
        model = _served(monkeypatch, server)
        whole = await model.bind_tools([ADD_TOOL]).ainvoke("2 더하기 3은?")
        joined = await _in_pieces(model)

    assert reply_from(joined) == reply_from(whole)
    assert finish_reason(joined) == finish_reason(whole) == "tool_use"
    assert server.requests[1].json() is not None


START = anthropic_events(text=("반쯤",))[:3]


@pytest.mark.parametrize(
    "reply",
    [
        Reply.sse(Cut()),
        Reply.sse(*START, Cut()),
        Reply.sse(*START, anthropic_error_event("과부하")),
    ],
    ids=["머리만", "조각_뒤", "도중_오류"],
)
async def test_머리를_받은_뒤의_끊김은_ResponseCut_이고_라이브러리는_다시_보내지_않는다(
    monkeypatch: pytest.MonkeyPatch, reply: Reply
) -> None:
    with FakeModelServer(reply) as server:
        failure = await _stream_failure(_served(monkeypatch, server))

    assert type(failure) is ResponseCut, repr(failure)
    assert failure.__cause__ is None
    assert failure.__context__ is None
    assert len(server.requests) == 1


async def test_머리도_받지_못한_끊김은_ResponseCut_이_아니고_라이브러리가_세_번_보낸다(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    with FakeModelServer(*[Reply.dropped() for _ in range(3)]) as server:
        failure = await _stream_failure(_served(monkeypatch, server))

    assert isinstance(failure, anthropic.APIConnectionError), repr(failure)
    assert len(server.requests) == 3


async def test_거절한_응답은_ResponseCut_이_아니다(monkeypatch: pytest.MonkeyPatch) -> None:
    refused = anthropic_error_reply(400, "잘못된 요청", kind="invalid_request_error")
    with FakeModelServer(refused) as server:
        failure = await _stream_failure(_served(monkeypatch, server))

    assert isinstance(failure, anthropic.BadRequestError), repr(failure)


async def test_취소하면_조금씩_받던_연결을_닫는다(monkeypatch: pytest.MonkeyPatch) -> None:
    with FakeModelServer(Reply.sse(*START, Pause(PATIENCE_SECONDS * 2))) as server:
        model = _served(monkeypatch, server)
        with anyio.move_on_after(1.0) as scope:
            await _in_pieces(model)

        assert scope.cancelled_caught
        assert len(server.requests) == 1
        assert await asyncio.to_thread(server.connections_settled, PATIENCE_SECONDS)
