"""OpenAI 와 조금 다르게 스트리밍하는 모델 서버에서 두 길이 갈리는지 잰다.

모두 `disable_streaming=True` 를 뺀 어댑터에 `stream_usage=True` 를 준 것이고, 서버는 비스트리밍
요청에는 같은 내용을 온전한 JSON 하나로 답한다. 사례.
- `no_model`: 조각과 응답에 `model` 이 없다.
- `finish_repeated`: 멈춤 이유가 든 조각이 둘이다.
- `no_index`: 도구 호출 조각에 `index` 가 없다.
- `same_index_whole`: 도구 호출 둘이 저마다 한 조각에 온전히 오는데 `index` 가 둘 다 0 이다(id 는
  다르다).
- `same_index_split`: 도구 호출 둘의 `index` 가 둘 다 0 이고, 인자가 id 없는 다음 조각으로 온다.
- `ignores_stream`: `stream` 이 참인 요청에도 온전한 JSON 하나로 답한다.
- `split_emoji`: 그림글자 하나가 두 조각에 반쪽씩(`\\ud83d`, `\\ude00`) 온다.

줄마다 두 길의 `ModelReply` 나 예외, 그리고 더한 조각에 남은 도구 인자의 날 글자(`raw_args`)를
찍는다.

표지: 서버가 받은 두 요청이 차례로 `stream` 이 없는 것과 참인 것이다.
"""

from __future__ import annotations

import asyncio
import sys
from collections.abc import Awaitable

import support
from fake_sse import (
    DONE,
    OPENAI_USAGE,
    Answer,
    Call,
    FakeSse,
    Text,
    body,
    by_mode,
    openai_body,
    openai_chunk,
    openai_events,
    stream,
)
from langchain_core.messages import HumanMessage
from tools.probe_kit import Rounds

from agent_os.core.model import reply_from

QUESTION = [HumanMessage("세어 봐")]
HELLO = (Text(("하나 ", "둘")),)
ONE = Call("call_1", "search", ('{"query": ', '"환불"}'))
TWO = Call("call_2", "search", ('{"query": ', '"배송"}'))


def call_delta(call: Call, arguments: str | None, *, opening: bool) -> bytes:
    function: dict[str, object] = {"arguments": arguments}
    item: dict[str, object] = {"index": 0, "function": function}
    if opening:
        function["name"] = call.name
        item |= {"id": call.id, "type": "function"}
    return openai_chunk({"tool_calls": [item]})


def ending(reason: str) -> list[bytes]:
    return [openai_chunk({}, finish=reason), openai_chunk(None, usage=OPENAI_USAGE), DONE]


def same_index(*, split: bool) -> list[bytes]:
    out = [openai_chunk({"role": "assistant", "content": ""})]
    for call in (ONE, TWO):
        if split:
            out.append(call_delta(call, "", opening=True))
            out.append(call_delta(call, call.raw, opening=False))
        else:
            out.append(call_delta(call, call.raw, opening=True))
    return [*out, *ending("tool_calls")]


def split_emoji() -> list[bytes]:
    whole = openai_events((Text(("MARK",)),), usage=OPENAI_USAGE)
    halves = [
        openai_chunk({"content": "MARK"}).replace(b"MARK", half)
        for half in (b"\\ud83d", b"\\ude00")
    ]
    return [whole[0], *halves, *whole[2:]]


def cases() -> dict[str, tuple[Answer, Answer]]:
    calls = (ONE, TWO)
    repeated = openai_events(HELLO)[:-2]
    whole_calls = body(openai_body(calls, finish_reason="tool_calls"))
    return {
        "no_model": (
            stream(openai_events(HELLO, usage=OPENAI_USAGE, model=None)),
            body(openai_body(HELLO, model=None)),
        ),
        "finish_repeated": (
            stream([*repeated, openai_chunk({}, finish="stop"), *ending("stop")]),
            body(openai_body(HELLO)),
        ),
        "no_index": (
            stream(
                openai_events(
                    (ONE,), finish_reason="tool_calls", usage=OPENAI_USAGE, with_index=False
                )
            ),
            body(openai_body((ONE,), finish_reason="tool_calls")),
        ),
        "same_index_whole": (stream(same_index(split=False)), whole_calls),
        "same_index_split": (stream(same_index(split=True)), whole_calls),
        "ignores_stream": (body(openai_body(HELLO)), body(openai_body(HELLO))),
        "split_emoji": (stream(split_emoji()), body(openai_body((Text(("😀",)),)))),
    }


async def whole_reply(bound) -> str:
    return repr(reply_from(await bound.ainvoke(QUESTION)))


async def summed_reply(bound, raw: list[str]) -> str:
    """조각을 더해 읽은 답. 도구 인자의 날 글자를 `raw` 에 담는다."""
    total = support.summed([piece async for piece in bound.astream(QUESTION)])
    raw.extend(chunk["args"] or "" for chunk in total.tool_call_chunks)
    return repr(reply_from(support.as_message(total)))


async def outcome(reply: Awaitable[str]) -> str:
    try:
        return await reply
    except Exception as error:
        return f"{support.name_of(error)}: {str(error)[:180]}"


async def main() -> int:
    rounds = Rounds()
    for name, (streamed, whole) in cases().items():
        with rounds.round(name) as current, FakeSse(by_mode(streamed, whole)) as server:
            model = support.server_model(server.v1_url, stream_usage=True)
            bound = support.bound(model, tools=True)
            raw: list[str] = []
            left = await outcome(whole_reply(bound))
            right = await outcome(summed_reply(bound, raw))
            support.show(name, ainvoke=left, astream=right, raw_args=raw)
            modes = [seen.streams for seen in server.seen]
            current.mark(
                measured=modes == [False, True],
                result=f"{name}: " + ("같음" if left == right else "갈림"),
            )
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
