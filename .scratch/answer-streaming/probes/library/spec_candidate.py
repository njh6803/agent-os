"""모델의 답을 조금씩 받는 길의 후보(측정이 아니다). `s1_ask_in_pieces.py` 가 잰다.

명세 "모델의 답을 조금씩 받는다"가 정한 규칙을 저장소의 타입 규칙(pyright strict, 타입 우회 없음)
안에서 지어 본 것이다. 구현 티켓이 이 파일을 옮기는 것이 아니라 여기서 본 모양으로 새로 짓는다.

**core 몫**
- `ask_in_pieces`: 조각을 받아 더하고, 끝난 이유를 보고, 엄격하게 읽는다. 끊긴 응답은 그 호출의
  글이 화면에 나가기 전에만 다시 시도한다.
- `Speech`: 받은 글을 화면에 보낼 조각으로 다듬는다. 글의 첫머리가 공백뿐인 동안은 보내지 않고,
  반쪽만 온 그림글자는 나머지 반쪽이 올 때까지 붙잡는다.
- `read_reply`: 조금씩 받은 응답과 한꺼번에 받은 응답이 함께 지나는 판정이다.
- `ResponseCut`: 응답이 시작된 뒤에 끊겼다는 예외. 다시 시도할지를 이것 하나로 가른다.

**어댑터 몫**
- `StreamingServerChat`: 조금씩 받는 길까지 키를 가리고, 응답 머리(2xx)를 받은 뒤의 실패를
  `ResponseCut` 으로 바꾼다. 머리를 받았는지는 모델마다 따로 만드는 클라이언트의 훅으로 안다. 머리만
  오고 끊긴 것과 아예 붙지 못한 것이 같은 예외(`openai.APIConnectionError`)로 올라오기 때문이다.
- `StreamingClaude`: 응답이 시작된 뒤의 실패를 예외의 종류로 가른다.
"""

from __future__ import annotations

import json
from collections.abc import AsyncGenerator, AsyncIterator, Callable, Mapping, Sequence
from contextlib import asynccontextmanager
from contextvars import ContextVar
from dataclasses import dataclass
from typing import override

import anthropic
import anyio
import httpx2
import openai
from langchain_anthropic import ChatAnthropic
from langchain_core.callbacks import AsyncCallbackManagerForLLMRun
from langchain_core.language_models import LanguageModelInput
from langchain_core.messages import AIMessage, AIMessageChunk, BaseMessage
from langchain_core.messages.tool import ToolCall, tool_call
from langchain_core.outputs import ChatGenerationChunk
from langchain_core.runnables import Runnable
from pydantic import TypeAdapter, ValidationError

from agent_os.adapters.openai_compatible import _failure, _ModelServerChat

type Say = Callable[[str], None]

# 조각과 조각 사이(첫 조각까지도)를 기다리는 시간. 그 뒤에는 끊긴 것으로 본다.
SILENCE_SECONDS = 300.0
# 끊긴 응답을 다시 부르기 전에 쉬는 시간. 수가 곧 다시 부르는 횟수다.
RETRY_DELAYS = (0.5, 1.0)

WHOLE_HINT = '모델 파일에 receive = "whole" 을 적으면 답을 한꺼번에 받는다'


# ---- core 몫 ----


class ResponseCut(Exception):
    """모델의 응답이 시작된 뒤에 끊겼다. 같은 요청을 다시 보내면 될 수 있는 실패다."""


@asynccontextmanager
async def closing[T](stream: AsyncIterator[T]) -> AsyncGenerator[AsyncIterator[T]]:
    """나갈 때 스트림을 그 자리에서 닫는다. langchain 은 `AsyncIterator` 를 돌려준다고만 적는다.
    `core/run.py` 의 `_closing` 과 같은 모양이다."""
    try:
        yield stream
    finally:
        if isinstance(stream, AsyncGenerator):
            await stream.aclose()


def _is_high_half(char: str) -> bool:
    return "\ud800" <= char <= "\udbff"


def _has_half(text: str) -> bool:
    return any("\ud800" <= char <= "\udfff" for char in text)


def mended(text: str) -> str:
    """반쪽씩 온 그림글자를 하나로 합친다. 짝이 없는 반쪽은 U+FFFD 다. 그대로 두면 이벤트를
    JSON 으로 바꿀 때 `UnicodeEncodeError` 가 난다."""
    if not _has_half(text):
        return text
    return text.encode("utf-16-le", "surrogatepass").decode("utf-16-le", "replace")


class Speech:
    """모델 호출 하나가 쓰는 글을 화면에 보낼 조각으로 다듬는다."""

    def __init__(self, say: Say | None) -> None:
        self._say = say
        self._held = ""
        self.begun = False

    def write(self, text: str) -> None:
        if self._say is None or not text:
            return
        ready, self._held = self._held + text, ""
        if _is_high_half(ready[-1]):
            ready, self._held = ready[:-1], ready[-1]
        if not self.begun and not ready.strip():
            self._held = ready + self._held
            return
        if ready:
            self.begun = True
            self._say(mended(ready))

    def end(self) -> None:
        """응답이 다 왔다. 짝을 기다리던 반쪽은 U+FFFD 로 내보낸다. 끊기거나 거절한 응답에는
        부르지 않는다."""
        rest, self._held = mended(self._held), ""
        if self._say is not None and rest and (self.begun or rest.strip()):
            self.begun = True
            self._say(rest)


def finish_reason(message: AIMessage) -> str | None:
    """응답이 끝난 이유. 칸의 이름은 제공사마다 다르다(`stop_reason`, `finish_reason`)."""
    for key in ("stop_reason", "finish_reason"):
        reason = message.response_metadata.get(key)
        if isinstance(reason, str) and reason:
            return reason
    return None


# 답의 길이 상한에 걸려 끝났다는 뜻의 이유. 뒤의 셋이 Anthropic 이고 앞의 하나가 OpenAI 다.
LENGTH_REASONS = frozenset({"length", "max_tokens", "model_context_window_exceeded"})


_OBJECT = TypeAdapter(dict[str, object])


def _arguments(raw: str | None) -> Mapping[str, object] | None:
    """도구 인자의 날 글자를 고치지 않고 읽는다. 객체가 아니거나 깨졌으면 없음이다. 글 안에
    그대로 든 줄바꿈은 받고(`strict=False`) 빈 글은 인자 없는 호출이다."""
    if not raw:
        return {}
    try:
        return _OBJECT.validate_python(json.loads(mended(raw), strict=False))
    except ValueError:
        return None


def _strict_calls(whole: AIMessageChunk) -> list[ToolCall]:
    """더한 조각의 날 글자로 도구 호출을 다시 짓는다. 하나라도 읽지 못하면 응답 전체를 거절한다.

    라이브러리는 잘린 글(`{"query": "abc`)을 고쳐 멀쩡한 호출로 만들고, 번호가 겹쳐 한 줄로 붙은 두
    호출의 뒤 인자를 말없이 버린다."""
    calls: list[ToolCall] = []
    broken: list[str] = []
    taken: set[int] = set()
    for chunk in whole.tool_call_chunks:
        name = chunk["name"]
        arguments = _arguments(chunk["args"])
        # 더하고도 번호가 같은 줄이 둘이면 id 가 다른 두 호출이다. 번호 없이 온 인자가 어느 쪽의
        # 것인지 알 수 없다.
        index = chunk["index"]
        shared = index in taken
        if isinstance(index, int):
            taken.add(index)
        if not name or arguments is None or shared:
            broken.append(name or "(이름 없음)")
            continue
        calls.append(tool_call(name=name, args=dict(arguments), id=chunk["id"]))
    if broken:
        raise ValueError(f"모델이 낸 도구 호출의 인자가 올바른 JSON 이 아니다: {', '.join(broken)}")
    return calls


def _mended_content(message: AIMessage) -> str | list[str | dict[str, object]]:
    if isinstance(message.content, str):
        return mended(message.content)
    blocks: list[str | dict[str, object]] = []
    for block in message.content:
        if isinstance(block, str):
            blocks.append(mended(block))
            continue
        copied = {str(key): value for key, value in block.items()}
        written = copied.get("text")
        if isinstance(written, str):
            copied["text"] = mended(written)
        blocks.append(copied)
    return blocks


def as_message(whole: AIMessageChunk) -> AIMessage:
    """더한 조각을 한꺼번에 받은 것과 같은 메시지로 바꾼다."""
    return AIMessage(
        content=_mended_content(whole),
        additional_kwargs=dict(whole.additional_kwargs),
        response_metadata=dict(whole.response_metadata),
        usage_metadata=whole.usage_metadata,
        tool_calls=_strict_calls(whole),
        id=whole.id,
    )


def read_reply(message: AIMessage, *, advice: str = "") -> AIMessage:
    """두 방식의 응답이 함께 지나는 판정. 거절한 것은 다시 시도하지 않는다. `advice` 는 빈 답의 문구
    끝에 붙일 안내이고, 조금씩 받을 때만 준다."""
    if message.invalid_tool_calls:
        names = ", ".join(call["name"] or "(이름 없음)" for call in message.invalid_tool_calls)
        raise ValueError(f"모델이 낸 도구 호출의 인자가 올바른 JSON 이 아니다: {names}")
    if message.tool_calls and finish_reason(message) in LENGTH_REASONS:
        names = ", ".join(call["name"] for call in message.tool_calls)
        raise ValueError(f"답의 길이 상한에 걸려 도구 호출이 잘렸을 수 있다: {names}")
    if not message.tool_calls and not str(message.text).strip():
        why = f"모델이 빈 글로 답했다(끝난 이유: {finish_reason(message)})"
        raise ValueError(f"{why}. {advice}" if advice else why)
    return message


async def _in_pieces(stream: AsyncIterator[AIMessage], speech: Speech, silence: float) -> AIMessage:
    """조각을 끝까지 받아 더한다. 받은 조각은 기다림 없이 다루므로 취소는 늘 다음 조각을 기다리는
    자리에 온다. 두 제공사 모두 그 자리의 취소에서 연결을 닫는다."""
    whole: AIMessageChunk | None = None
    async with closing(stream) as pieces:
        while True:
            piece: AIMessage | None = None
            with anyio.move_on_after(silence) as gap:
                piece = await anext(pieces, None)
            if gap.cancelled_caught:
                raise ResponseCut(f"모델이 {silence:g}초 동안 아무것도 보내지 않았다")
            if piece is None:
                break
            if not isinstance(piece, AIMessageChunk):
                raise TypeError(f"모델이 조각이 아닌 것을 보냈다: {type(piece).__name__}")
            whole = piece if whole is None else whole + piece
            speech.write(str(piece.text))
    if whole is None:
        raise ValueError(f"모델이 조각 하나 보내지 않고 응답을 끝냈다. {WHOLE_HINT}")
    if finish_reason(whole) is None:
        raise ResponseCut(
            "모델의 응답이 끝난 이유 없이 끝났다. 모델 서버가 끝난 이유(finish_reason)를 보내지 "
            f"않으면 {WHOLE_HINT}"
        )
    return as_message(whole)


async def ask_in_pieces(
    model: Runnable[LanguageModelInput, AIMessage],
    messages: Sequence[BaseMessage],
    say: Say | None,
    *,
    silence: float = SILENCE_SECONDS,
    delays: Sequence[float] = RETRY_DELAYS,
) -> AIMessage:
    """모델을 한 번 부른다. 끊긴 응답은 글이 화면에 나가기 전에만 다시 부른다."""
    for delay in (*delays, None):
        speech = Speech(say)
        try:
            reply = await _in_pieces(model.astream(list(messages)), speech, silence)
            answer = read_reply(reply, advice=WHOLE_HINT)
            speech.end()
            return answer
        except ResponseCut:
            if speech.begun or delay is None:
                raise
        await anyio.sleep(delay)
    raise AssertionError("닿지 않는다")


async def ask_whole(
    model: Runnable[LanguageModelInput, AIMessage], messages: Sequence[BaseMessage], say: Say | None
) -> AIMessage:
    """한꺼번에 받는 모델. 받은 글은 조각 하나로 내보낸다. 끝난 이유가 없어도 받는다."""
    reply = read_reply(await model.ainvoke(list(messages)))
    Speech(say).write(str(reply.text))
    return reply


# ---- 어댑터 몫 ----


@dataclass
class _Answered:
    """이 호출이 2xx 의 머리를 받았는가."""

    yes: bool = False


_ANSWERED: ContextVar[_Answered | None] = ContextVar("answered", default=None)


async def _note_answer(response: httpx2.Response) -> None:
    answered = _ANSWERED.get()
    if answered is not None and response.is_success:
        answered.yes = True


def noting_client() -> httpx2.AsyncClient:
    """`own_client` 에 응답 머리를 적는 훅 하나를 더한 것."""
    limits = httpx2.Limits(max_connections=1000, max_keepalive_connections=0)
    return openai.DefaultAsyncHttpxClient(limits=limits, event_hooks={"response": [_note_answer]})


class StreamingServerChat(_ModelServerChat):
    @override
    async def _astream(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: AsyncCallbackManagerForLLMRun | None = None,
        *,
        stream_usage: bool | None = None,
        **kwargs: object,
    ) -> AsyncIterator[ChatGenerationChunk]:
        key = self._key_source()
        started_with = key()
        answered = _Answered()
        _ANSWERED.set(answered)
        received = False
        failure: Exception | None = None
        inner = super()._astream(messages, stop, run_manager, stream_usage=stream_usage, **kwargs)
        try:
            async with closing(inner) as chunks:
                async for chunk in chunks:
                    received = True
                    yield chunk
        except Exception as error:
            failure = _failure(error, key, started_with, self.openai_api_base)
            if answered.yes and not isinstance(error, ValidationError):
                failure = ResponseCut(str(failure))
        if failure is None and not received:
            failure = RuntimeError(
                f"모델 서버 {self.openai_api_base} 가 조금씩 달라는 요청에 조각을 보내지 않았다. "
                f"{WHOLE_HINT}"
            )
        if failure is not None:
            raise failure


class StreamingClaude(ChatAnthropic):
    @override
    async def _astream(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: AsyncCallbackManagerForLLMRun | None = None,
        *,
        stream_usage: bool | None = None,
        **kwargs: object,
    ) -> AsyncIterator[ChatGenerationChunk]:
        failure: Exception
        inner = super()._astream(messages, stop, run_manager, stream_usage=stream_usage, **kwargs)
        try:
            async with closing(inner) as chunks:
                async for chunk in chunks:
                    yield chunk
            return
        except anthropic.APIStatusError as error:
            # 스트림 안의 오류 이벤트는 상태 코드가 200 인 상태 오류로 올라온다.
            if error.status_code != 200:
                raise
            failure = ResponseCut(f"모델의 응답 도중에 오류가 왔다: {error}")
        except httpx2.TransportError as error:
            # 응답이 시작되기 전의 연결 실패는 SDK 가 자기 예외로 감싸 여기 오지 않는다.
            failure = ResponseCut(f"모델의 응답이 도중에 끊겼다: {type(error).__name__}")
        raise failure
