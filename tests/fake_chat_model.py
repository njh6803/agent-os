"""시험이 나눠 쓰는 가짜 모델. 대본의 답을 한꺼번에도(`ainvoke`) 조금씩도(`astream`) 낸다.

라이브러리의 가짜 모델은 조금씩 받으면 글을 공백에서 자르고, 토큰 수와 모델 이름과
끝난 이유와 도구 호출을 잃고, 글이 비면 예외를 낸다. 그래서 따로 둔다(answer-streaming 명세
"이음매와 사례").

대본(`messages`)의 항목은 글(`str`), `AIMessage`, `Reply` 다. 앞의 둘은 그대로 온전한 답이고,
나눌 자리, 끝난 이유의 유무, 문, 예외를 정할 때 `Reply` 를 쓴다. 글, 도구 호출, 토큰 수, 모델
이름은 `AIMessage` 에 적는다. 글은 문자열만 받는다. 이 가짜는 모델 이름과 토큰 수를 지어내지
않고, 끝난 이유만 적지 않은 답에 붙인다. 모델을 조금씩 받게 하면(answer-streaming 티켓 02) 끝난
이유 없이 온 응답이 끊긴 응답이 되기 때문이다.

깨진 도구 호출(`invalid_tool_calls`)은 조각에 그 글 그대로 싣는다. 두 방식이 같다는 약속은 이
갈래에 서지 않는다. 한꺼번에 받으면 적은 대로 깨진 호출이고, 조각을 라이브러리로 이으면 라이브러리가
다시 읽어 정상 호출이 될 수 있다(덜 온 JSON, 빈 글, 날 줄바꿈이 든 글, 이름 없는 호출이 그랬다).

가짜에 일을 더하려면(기다리기, 훅) `before_reply` 를 덮어쓴다. 두 방식이 모두 그 자리를 지난다.
`_agenerate` 만 덮어쓰면 조금씩 받을 때 그 일이 일어나지 않는데 시험은 초록일 수 있다.
"""

from __future__ import annotations

import asyncio
import json
import re
from collections.abc import AsyncIterator, Awaitable, Callable, Iterator, Mapping, Sequence
from dataclasses import dataclass, field
from enum import Enum
from typing import Literal, TypeGuard, override

from langchain_core.callbacks import AsyncCallbackManagerForLLMRun, CallbackManagerForLLMRun
from langchain_core.language_models import BaseChatModel, LanguageModelInput
from langchain_core.messages import AIMessage, AIMessageChunk, BaseMessage
from langchain_core.messages.tool import ToolCallChunk, tool_call_chunk
from langchain_core.outputs import ChatGeneration, ChatGenerationChunk, ChatResult
from langchain_core.runnables import Runnable
from pydantic import Field

# 끝난 이유를 담는 `response_metadata` 의 키. 앞의 것은 OpenAI 호환, 뒤의 것은 Anthropic 이다.
_FINISH_KEYS = ("finish_reason", "stop_reason")


class Gate:
    """가짜 모델이 정한 조각 앞에서 기다리는 문. 시험이 연다.

    `reached` 는 모델이 문 앞에 닿으면 켜진다. 몇 밀리초를 재지 않고 "답을 쓰는 도중" 을 본다.
    """

    def __init__(self) -> None:
        self.reached = asyncio.Event()
        self.opened = asyncio.Event()

    async def wait(self) -> None:
        self.reached.set()
        await self.opened.wait()

    def open(self) -> None:
        self.opened.set()


@dataclass(frozen=True)
class Failure:
    """조각을 `after` 개 낸 뒤에 `error` 를 던진다. 0 은 첫 조각 전이다.

    한꺼번에 받으면 같은 자리까지의 문을 지난 뒤에 던진다.
    """

    error: BaseException
    after: int = 0


def _joined(pieces: Sequence[str]) -> str:
    """조각을 이은 글. 두 조각에 반쪽씩 온 그림글자는 하나로 합친다. 짝 없는 반쪽은 남는다."""
    return "".join(pieces).encode("utf-16-le", "surrogatepass").decode("utf-16-le", "surrogatepass")


class Ending(Enum):
    """응답이 어떻게 닫히는가."""

    FINISHED = "finished"
    # 조각은 오지만 끝난 이유가 없다.
    UNFINISHED = "unfinished"
    # 조각이 하나도 없다. 한꺼번에 받으면 끝난 이유 없는 빈 답이다.
    NO_CHUNKS = "no_chunks"


@dataclass(frozen=True)
class Reply:
    """대본의 답 하나에 `AIMessage` 가 말하지 못하는 것을 더한다.

    `pieces` 는 글을 나눌 자리이고 이으면 `message` 의 글이다. 정하지 않으면 공백과 줄바꿈 뒤에서
    나눈다. 그림글자를 반쪽씩 보내려면 그 반쪽을 조각 둘로 적는다.
    `ending` 은 끝난 이유가 없는 답과 조각이 하나도 없는 답을 정한다(`Ending`).
    `gates` 와 `failure` 의 자리는 조금씩 낼 조각의 차례(0부터)다. 차례는 글 조각, 도구 호출마다
    둘(이름, 인자), 끝을 알리는 조각의 순이다. 그래서 글 조각의 차례가 곧 그 번호다.
    """

    message: AIMessage
    pieces: Sequence[str] | None = None
    ending: Ending = Ending.FINISHED
    gates: Mapping[int, Gate] = field(default_factory=dict[int, Gate])
    failure: Failure | None = None
    # 도구 호출의 번호. 정하지 않으면 0부터의 차례다. 번호를 겹쳐 보내는 서버를 흉내 낼 때 쓴다.
    indexes: Sequence[int] | None = None
    # 도구 인자의 글을 이 글자 수씩 나눠 보낸다. 정하지 않으면 조각 하나다.
    argument_size: int | None = None
    # 끝난 이유와 모델 이름을 마지막 앞의 조각에도 싣는 서버를 흉내 낸다.
    echoed: bool = False

    def __post_init__(self) -> None:
        if not isinstance(self.message.content, str):
            raise ValueError("답의 글은 문자열이다. 블록 목록은 조각으로 내면 글만 남는다")
        if self.pieces is not None and _joined(self.pieces) != self.message.text:
            raise ValueError(f"조각을 이은 글이 답의 글과 다르다: {list(self.pieces)!r}")
        calls = self.message.tool_calls or self.message.invalid_tool_calls
        if self.ending is Ending.NO_CHUNKS and (self.message.text or calls):
            raise ValueError("조각이 없는 답에는 글도 도구 호출도 적지 않는다")
        places = [*self.gates, *([] if self.failure is None else [self.failure.after])]
        last = len(self.chunks())
        if any(not 0 <= place <= last for place in places):
            raise ValueError(f"문이나 예외의 자리가 0부터 {last} 밖이다: {places}")

    def whole(self) -> AIMessage:
        """한꺼번에 받는 모양. 대본의 메시지를 고치지 않고 베낀다."""
        return self.message.model_copy(update={"response_metadata": self._metadata()})

    def chunks(self) -> list[AIMessageChunk]:
        """조금씩 받는 모양. 토큰 수와 모델 이름과 끝난 이유는 마지막 조각에만 싣는다(`echoed` 는
        뒤의 둘을 앞에도 싣는다). 두 조각에 실으면 라이브러리가 더하거나 이어 붙인다."""
        if self.ending is Ending.NO_CHUNKS:
            return []
        pieces = self.pieces
        if pieces is None:
            text = self.message.text
            pieces = re.split(r"(?<=\s)(?=\S)", text) if text else []
        chunks = [AIMessageChunk(content=piece) for piece in pieces]
        chunks += [AIMessageChunk(content="", tool_call_chunks=[part]) for part in self._calls()]
        if self.echoed:
            chunks.append(AIMessageChunk(content="", response_metadata=self._metadata()))
        last = AIMessageChunk(
            content="",
            additional_kwargs=self.message.additional_kwargs,
            response_metadata=self._metadata(),
            usage_metadata=self.message.usage_metadata,
        )
        return [*chunks, last]

    def _metadata(self) -> dict[str, object]:
        metadata: dict[str, object] = dict(self.message.response_metadata)
        if self.ending is not Ending.FINISHED:
            return {key: value for key, value in metadata.items() if key not in _FINISH_KEYS}
        if not any(key in metadata for key in _FINISH_KEYS):
            calls = self.message.tool_calls or self.message.invalid_tool_calls
            metadata["finish_reason"] = "tool_calls" if calls else "stop"
        return metadata

    def _calls(self) -> Iterator[ToolCallChunk]:
        """서버가 보내는 모양대로 이름과 식별자를 먼저, 인자의 글을 뒤에 낸다. 깨진 인자는 고치지
        않고 그 글 그대로 낸다."""
        calls = [
            (call["name"], call["id"], json.dumps(call["args"], ensure_ascii=False))
            for call in self.message.tool_calls
        ] + [
            (call["name"], call["id"], call["args"] or "")
            for call in self.message.invalid_tool_calls
        ]
        for position, (name, call_id, args) in enumerate(calls):
            index = position if self.indexes is None else self.indexes[position]
            yield tool_call_chunk(name=name, args="", id=call_id, index=index)
            size = self.argument_size or max(len(args), 1)
            for start in range(0, max(len(args), 1), size):
                piece = args[start : start + size]
                yield tool_call_chunk(name=None, args=piece, id=None, index=index)


def _is_named(tool: object) -> TypeGuard[Mapping[str, object]]:
    """langchain 에 넘기는 도구 dict. `isinstance` 로 좁히면 타입 인자가 Unknown 이 된다."""
    return isinstance(tool, Mapping) and "name" in tool


class FakeChatModel(BaseChatModel):
    """대본의 답을 차례로 낸다. 받은 요청을 남긴다.

    `calls` 는 받은 모델 호출의 수, `received` 는 호출마다 받은 메시지, `binds` 와 `bound` 는 도구를
    붙인 횟수와 그때마다의 도구 이름이다. 도구를 붙여도 자기 자신이다. `asked` 는 호출마다 어느
    방식으로 불렸는지다. 보통의 답은 두 방식이 같아, 이것을 단언하지 않으면 방식이 바뀌어도 시험이
    초록이다.
    """

    messages: Iterator[object]
    calls: int = 0
    binds: int = 0
    received: list[list[BaseMessage]] = Field(default_factory=list[list[BaseMessage]])
    bound: list[list[str]] = Field(default_factory=list[list[str]])
    asked: list[Literal["whole", "pieces"]] = Field(
        default_factory=list[Literal["whole", "pieces"]]
    )

    @property
    def _llm_type(self) -> str:
        return "scripted-fake"

    def bind_tools(
        self,
        tools: Sequence[object],
        *,
        tool_choice: str | None = None,
        **kwargs: object,
    ) -> Runnable[LanguageModelInput, AIMessage]:
        self.binds += 1
        self.bound.append([str(tool["name"]) for tool in tools if _is_named(tool)])
        return self

    async def before_reply(self) -> None:
        """답을 대본에서 꺼내기 전에 할 일. 이은 가짜가 덮어쓴다. `calls` 는 이 호출을 센 값이다."""

    async def _reply(self, messages: Sequence[BaseMessage]) -> Reply:
        self.calls += 1
        self.received.append(list(messages))
        await self.before_reply()
        # 실제 모델은 답을 기다리는 동안 이벤트 루프를 내준다. 라이브러리의 가짜 모델도 다른
        # 스레드에서 답해 내주었다.
        await asyncio.sleep(0)
        item = next(self.messages, None)
        if isinstance(item, Reply):
            return item
        if isinstance(item, AIMessage):
            return Reply(item)
        if isinstance(item, str):
            return Reply(AIMessage(content=item))
        if item is None:
            raise RuntimeError("가짜 모델의 대본이 끝났다")
        raise TypeError(f"대본에 둘 수 없는 것이다: {item!r}")

    @staticmethod
    async def _reach(reply: Reply, index: int) -> None:
        """조각 `index` 를 내기 앞의 문과 예외."""
        gate = reply.gates.get(index)
        if gate is not None:
            await gate.wait()
        if reply.failure is not None and reply.failure.after == index:
            raise reply.failure.error

    def _generate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: CallbackManagerForLLMRun | None = None,
        **kwargs: object,
    ) -> ChatResult:
        raise NotImplementedError("시험의 가짜 모델은 비동기로 부른다")

    async def _agenerate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: AsyncCallbackManagerForLLMRun | None = None,
        **kwargs: object,
    ) -> ChatResult:
        self.asked.append("whole")
        reply = await self._reply(messages)
        for index in range(len(reply.chunks()) + 1):
            await self._reach(reply, index)
        return ChatResult(generations=[ChatGeneration(message=reply.whole())])

    async def _astream(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: AsyncCallbackManagerForLLMRun | None = None,
        **kwargs: object,
    ) -> AsyncIterator[ChatGenerationChunk]:
        self.asked.append("pieces")
        reply = await self._reply(messages)
        chunks = reply.chunks()
        for index, chunk in enumerate(chunks):
            await self._reach(reply, index)
            yield ChatGenerationChunk(message=chunk)
        await self._reach(reply, len(chunks))


class GatedModel(FakeChatModel):
    """시험이 `gate` 를 열 때까지 어느 답도 내지 않는다. 실행의 진행을 시험이 쥔다.

    `waiting` 은 모델이 문 앞에 닿아 기다리기 시작하면 켜진다. 답 하나의 도중에 멈추는 것은
    `Reply.gates` 다.
    """

    gate: asyncio.Event = Field(default_factory=asyncio.Event)
    waiting: asyncio.Event = Field(default_factory=asyncio.Event)

    async def before_reply(self) -> None:
        self.waiting.set()
        await self.gate.wait()


class SleepyModel(FakeChatModel):
    """답하기 전에 `delay` 초를 잔다. 실행의 기한이 오면 그 잠이 취소된다."""

    delay: float = 0.0

    async def before_reply(self) -> None:
        await asyncio.sleep(self.delay)


class PacedModel(FakeChatModel):
    """조금씩 낼 때 처음 두 조각 앞에서 저마다 `delay` 초를 잔다. 기다림 하나는 짧고 합은 긴
    답이다."""

    delay: float = 0.0

    @override
    async def _astream(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: AsyncCallbackManagerForLLMRun | None = None,
        **kwargs: object,
    ) -> AsyncIterator[ChatGenerationChunk]:
        sent = 0
        async for chunk in super()._astream(messages, stop, run_manager, **kwargs):
            if sent < 2:
                await asyncio.sleep(self.delay)
            sent += 1
            yield chunk


class HookedModel(FakeChatModel):
    """`n`번째 호출(0부터) 앞에 시험이 준 일을 한다. 훅이 던지면 그 호출의 실패이고 대본의 답은
    다음 호출이 받는다."""

    hooks: dict[int, Callable[[], Awaitable[None]]] = Field(
        default_factory=dict[int, Callable[[], Awaitable[None]]]
    )

    async def before_reply(self) -> None:
        hook = self.hooks.get(self.calls - 1)
        if hook is not None:
            await hook()
