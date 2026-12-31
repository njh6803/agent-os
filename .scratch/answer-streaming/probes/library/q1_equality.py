"""같은 모델 출력을 `ainvoke`(비스트리밍)로 받은 것과 `astream` 의 조각을 더한 것이 같은지 잰다.

사례는 `<제공사>.<모양>` 이다. 모양은 `text`(도구를 붙이지 않은 글), `text_tools_bound`(도구를
붙였고 글만), `text_and_call`(글과 도구 호출 하나), `two_calls`(도구 호출 둘),
`no_args_call`(인자가 빈 도구 호출)이다.

사례마다 넷을 본다.
- `reply_equal`: `core/model.py` 의 `reply_from` 이 읽은 결과(`ModelReply`)가 같은가.
- `diff`: 메시지의 칸 가운데 다른 것과 양쪽 값.
- `history_equal`: 그 메시지를 대화에 넣고 다시 부를 때 나가는 요청 본문이 같은가. 비스트리밍으로
  받은 메시지, 조각을 더해 `AIMessage` 로 바꾼 것, 바꾸지 않은 `AIMessageChunk` 셋을 견준다.
- `request_diff`: 두 길의 요청 본문에서 다른 칸.

표지: 서버가 받은 앞의 두 요청이 차례로 `stream` 이 없는 것과 참인 것이고, 뒤의 세 요청이
도착했다.

`openai` 는 `stream_usage=True` 를 준 것이다(주지 않은 것은 `q5_usage.py`).
"""

from __future__ import annotations

import asyncio
import sys

import support
from fake_sse import (
    OPENAI_USAGE,
    Block,
    Call,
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
from langchain_core.messages import HumanMessage, ToolMessage
from tools.probe_kit import Rounds

from agent_os.core.model import reply_from

GREETING = Text(("안녕", "하세요. ", "반갑습니다."))
FIRST = Call("call_1", "search", ('{"que', 'ry": "환', '불", "limit": 3}'))
SECOND = Call("call_2", "search", ('{"query": ', '"배송"}'))
SHAPES: dict[str, tuple[tuple[Block, ...], bool]] = {
    "text": ((GREETING,), False),
    "text_tools_bound": ((GREETING,), True),
    "text_and_call": ((Text(("찾아 ", "보겠습니다.")), FIRST), True),
    "two_calls": ((FIRST, SECOND), True),
    "no_args_call": ((Call("call_3", "search", ()),), True),
}
QUESTION = HumanMessage("환불 규정을 알려 줘")


def responder(provider: str, blocks: tuple[Block, ...]) -> Responder:
    called = any(isinstance(block, Call) for block in blocks)
    if provider == "anthropic":
        stop = "tool_use" if called else "end_turn"
        return by_mode(
            stream(anthropic_events(blocks, stop_reason=stop)),
            body(anthropic_body(blocks, stop_reason=stop)),
        )
    stop = "tool_calls" if called else "stop"
    return by_mode(
        stream(openai_events(blocks, finish_reason=stop, usage=OPENAI_USAGE)),
        body(openai_body(blocks, finish_reason=stop)),
    )


async def next_bodies(bound, server: FakeSse, replies) -> list[dict[str, object]]:
    """받은 답을 저마다 대화에 넣고 다시 부를 때 나간 요청 본문."""
    bodies = []
    for reply in replies:
        results = [ToolMessage("결과", tool_call_id=call["id"] or "") for call in reply.tool_calls]
        await bound.ainvoke([QUESTION, reply, *results, HumanMessage("이어서")])
        bodies.append(server.seen[-1].body)
    return bodies


async def measure(provider: str, shape: str, rounds: Rounds) -> None:
    blocks, tools = SHAPES[shape]
    with (
        rounds.round(f"{provider}.{shape}") as current,
        FakeSse(responder(provider, blocks)) as server,
    ):
        model = (
            support.claude(server.root_url)
            if provider == "anthropic"
            else support.server_model(server.v1_url, stream_usage=True)
        )
        bound = support.bound(model, tools=tools)
        whole = await bound.ainvoke([QUESTION])
        pieces = [piece async for piece in bound.astream([QUESTION])]
        total = support.summed(pieces)
        streamed = support.as_message(total)
        left, right = support.facts(whole), support.facts(streamed)
        asked = [seen.body for seen in server.seen]
        bodies = await next_bodies(bound, server, (whole, streamed, total))
        one, two = reply_from(whole), reply_from(streamed)
        support.show(
            current.label,
            reply_equal=one == two,
            reply=repr(one) if one == two else [repr(one), repr(two)],
            request_diff=support.differences(asked[0], asked[1]),
            history_equal=[bodies[0] == bodies[1], bodies[0] == bodies[2]],
            history=[
                bodies[0]["messages"][1],
                "같음" if bodies[0] == bodies[1] else bodies[1]["messages"][1],
            ],
            piece_types=sorted({type(piece).__name__ for piece in pieces}),
            diff=support.differences(left, right),
        )
        modes = [seen.streams for seen in server.seen]
        current.mark(
            measured=modes == [False, True, False, False, False],
            result="reply 같음" if one == two else "reply 다름",
        )


async def main() -> int:
    rounds = Rounds()
    for provider in ("anthropic", "openai"):
        for shape in SHAPES:
            await measure(provider, shape, rounds)
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
