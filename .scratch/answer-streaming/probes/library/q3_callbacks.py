"""`ainvoke` 를 그대로 부르면서 조각을 받을 수 있는지, `disable_streaming` 이 각 길을 어떻게
바꾸는지 잰다.

사례는 `<제공사>.<길>.<disable_streaming>.<도구를 붙였나>` 다. 길은 여섯이다.
- `astream`: `bound.astream`.
- `ainvoke`: 콜백 없이 `bound.ainvoke`.
- `handler`: 보통의 `AsyncCallbackHandler` 를 단 `ainvoke`.
- `private_handler`: `_StreamingCallbackHandler`(langchain-core 의 밑줄 붙은 표지 클래스)까지
  물려받은 콜백을 단 `ainvoke`.
- `streaming_true`: 모델에 `streaming=True` 를 주고 보통의 콜백을 단 `ainvoke`.
- `stream_kwarg`: 보통의 콜백을 달고 `ainvoke(..., stream=True)`.

줄마다 서버가 받은 `stream` 의 참거짓(`wire_stream`), 조각을 받은 횟수(`pieces`. `astream` 은
yield, 나머지는 `on_llm_new_token`), 글이 든 횟수(`with_text`), 돌려받은 것의 타입, 콜백이 부른
쪽과 같은 태스크에서 돌았는지를 찍는다.

`errors.*` 는 콜백 안에서 난 예외가 어떻게 되는지다. `raise_error` 의 기본(거짓)과 참을 잰다.

`disable_streaming` 이 스트리밍을 끈 자리에 `stream=True` 나 `streaming=True` 를 함께 주면
요청에는 `stream` 이 참으로 실리고 응답은 비스트리밍 길로 읽혀 예외로 끝난다. 그 회차의 결과는
"깨짐"이다.

표지: 서버가 요청을 정확히 한 건 받았고 부름이 답 전체의 글을 돌려받았다. "깨짐"의 표지는 서버가
받은 `stream` 이 참이고 예외 글에 `AsyncStream` 이 있는 것이다. `errors.*` 의 표지는 콜백이 불렸고
서버가 요청을 한 건 받았고, `raise_error` 가 거짓이면 답 전체를 돌려받은 것, 참이면 콜백의 예외가
올라온 것이다.
"""

from __future__ import annotations

import asyncio
import logging
import sys

import support
from fake_sse import (
    OPENAI_USAGE,
    FakeSse,
    Responder,
    Text,
    anthropic_body,
    anthropic_events,
    body,
    by_mode,
    openai_body,
    openai_events,
    stream,
)
from langchain_core.callbacks import AsyncCallbackHandler
from langchain_core.messages import HumanMessage
from langchain_core.tracers._streaming import _StreamingCallbackHandler
from tools.probe_kit import Rounds

BLOCKS = (Text(("하나 ", "둘 ", "셋")),)
WHOLE = "하나 둘 셋"
ROUTES = ("astream", "ainvoke", "handler", "private_handler", "streaming_true", "stream_kwarg")
MODES: tuple[object, ...] = (False, True, "tool_calling")


class Collect(AsyncCallbackHandler):
    def __init__(self) -> None:
        self.tokens: list[object] = []
        self.texts: list[str] = []
        self.tasks: set[object] = set()

    async def on_llm_new_token(self, token, *, chunk=None, **kwargs) -> None:
        self.tokens.append(token)
        self.texts.append(str(chunk.message.text) if chunk is not None else "")
        self.tasks.add(asyncio.current_task())


class CollectPrivate(Collect, _StreamingCallbackHandler):
    def tap_output_aiter(self, run_id, output):
        return output

    def tap_output_iter(self, run_id, output):
        return output


class Failing(AsyncCallbackHandler):
    def __init__(self, *, raise_error: bool) -> None:
        self.raise_error = raise_error
        self.calls = 0

    async def on_llm_new_token(self, token, **kwargs) -> None:
        self.calls += 1
        raise LookupError("콜백 안의 예외")


def responder(provider: str) -> Responder:
    if provider == "anthropic":
        return by_mode(stream(anthropic_events(BLOCKS)), body(anthropic_body(BLOCKS)))
    return by_mode(
        stream(openai_events(BLOCKS, usage=OPENAI_USAGE)),
        body(openai_body(BLOCKS)),
    )


def build(provider: str, server: FakeSse, mode: object, *, streaming: bool = False):
    if provider == "anthropic":
        model = support.claude(server.root_url)
        model.disable_streaming = mode
    else:
        model = support.server_model(server.v1_url, disable_streaming=mode, stream_usage=True)
    if streaming:
        model.streaming = True
    return model


async def measure(provider: str, route: str, mode: object, rounds: Rounds, *, tools: bool) -> None:
    label = f"{provider}.{route}.{mode}.{'tools' if tools else 'no_tools'}"
    with rounds.round(label) as current, FakeSse(responder(provider)) as server:
        model = build(provider, server, mode, streaming=route == "streaming_true")
        bound = support.bound(model, tools=tools)
        question = [HumanMessage("세어 봐")]
        same_task: object = None
        if route == "astream":
            items = [item async for item in bound.astream(question)]
            kinds = sorted({type(item).__name__ for item in items})
            texts = [str(item.text) for item in items]
            pieces, whole = len(items), "".join(texts)
            token_types: list[str] = []
        else:
            handler = CollectPrivate() if route == "private_handler" else Collect()
            config = {} if route == "ainvoke" else {"callbacks": [handler]}
            extra = {"stream": True} if route == "stream_kwarg" else {}
            try:
                reply = await bound.ainvoke(question, config=config, **extra)
            except Exception as error:
                # 요청에는 `stream` 이 참으로 실렸는데 비스트리밍 길로 읽다 깨진 것이다.
                wire = [seen.streams for seen in server.seen]
                text = f"{support.name_of(error)}: {error}"
                support.show(label, wire_stream=wire, raised=text[:260])
                current.mark(
                    measured=wire == [True] and "AsyncStream" in text,
                    result=f"{route}/{mode}/{'도구' if tools else '도구 없음'}: 깨짐",
                )
                return
            kinds, whole = [type(reply).__name__], str(reply.text)
            texts, pieces = handler.texts, len(handler.tokens)
            token_types = sorted({type(token).__name__ for token in handler.tokens})
            if handler.tasks:
                same_task = handler.tasks == {asyncio.current_task()}
        wire = [seen.streams for seen in server.seen]
        support.show(
            label,
            wire_stream=wire,
            pieces=pieces,
            with_text=sum(1 for text in texts if text),
            returned=kinds,
            token_types=token_types,
            callback_in_caller_task=same_task,
        )
        several = sum(1 for text in texts if text) > 1
        current.mark(
            measured=len(wire) == 1 and whole == WHOLE,
            result=f"{route}/{mode}/{'도구' if tools else '도구 없음'}: "
            + ("조각으로 받음" if several else "조각 없음"),
        )


async def failing(rounds: Rounds, *, raise_error: bool) -> None:
    label = f"errors.raise_error_{str(raise_error).lower()}"
    with rounds.round(label) as current, FakeSse(responder("anthropic")) as server:
        model = build("anthropic", server, mode=False, streaming=True)
        handler = Failing(raise_error=raise_error)
        whole = ""
        try:
            reply = await model.ainvoke([HumanMessage("세어 봐")], config={"callbacks": [handler]})
            whole = str(reply.text)
            ended = f"돌려받음: {whole}"
        except LookupError as error:
            ended = f"예외가 올라옴: {error}"
        support.show(label, ended=ended, handler_calls=handler.calls)
        current.mark(
            measured=handler.calls > 0
            and len(server.seen) == 1
            and (ended.startswith("예외가") if raise_error else whole == WHOLE),
            result=f"raise_error={raise_error}: {ended.split(':')[0]}",
        )


async def main() -> int:
    logging.getLogger("langchain_core").setLevel(logging.ERROR)
    rounds = Rounds()
    for provider in ("anthropic", "openai"):
        for route in ROUTES:
            for mode in MODES:
                for tools in (False, True):
                    await measure(provider, route, mode, rounds, tools=tools)
    await failing(rounds, raise_error=False)
    await failing(rounds, raise_error=True)
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
