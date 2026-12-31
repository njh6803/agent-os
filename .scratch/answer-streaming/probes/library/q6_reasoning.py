"""모델의 사고 글이 `chunk.text` 에 섞이는지 잰다.

사례.
- `openai.<자리>`: 모델 서버가 사고 글을 `delta.reasoning_content` 나 `delta.reasoning` 에 답과
  따로 싣는다. `inline_think` 는 따로 싣지 않고 `content` 안에 `<think>…</think>` 로 섞어 보내는
  서버다.
- `anthropic.thinking.<도구>`: `thinking_delta` 뒤에 글이 온다. 도구를 붙인 것과 붙이지 않은
  것(라이브러리가 조각의 content 를 글자로 바꾸는 길)을 본다.

줄마다 조각의 `text` 를 이은 것, 사고 글이 조각의 다른 칸(`content`, `additional_kwargs`)에
있는지, 더한 메시지의 `text`, 비스트리밍의 `text` 를 찍는다.

표지: 서버가 `stream` 이 참인 요청을 받았고 답 글이 조각의 `text` 에 있다.
"""

from __future__ import annotations

import asyncio
import json
import sys

import support
from fake_sse import (
    Block,
    FakeSse,
    Text,
    Thought,
    anthropic_body,
    anthropic_events,
    body,
    by_mode,
    openai_body,
    openai_events,
    stream,
)
from langchain_core.messages import HumanMessage
from tools.probe_kit import Rounds

THOUGHT = "속으로 하는 생각"
ANSWER = "답은 셋이다"
SPLIT: tuple[Block, ...] = (Thought(("속으로 ", "하는 생각")), Text(("답은 ", "셋이다")))
INLINE: tuple[Block, ...] = (Text(("<think>속으로 ", "하는 생각</think>", "답은 ", "셋이다")),)


async def measure(label: str, server_answer, model_of, rounds: Rounds, *, tools: bool) -> None:
    with rounds.round(label) as current, FakeSse(server_answer) as server:
        bound = support.bound(model_of(server), tools=tools)
        question = [HumanMessage("세어 봐")]
        pieces = [piece async for piece in bound.astream(question)]
        total = support.summed(pieces)
        whole = await bound.ainvoke(question)
        joined = "".join(str(piece.text) for piece in pieces)
        elsewhere = [
            name
            for name in ("content", "additional_kwargs")
            if any("속으로" in json.dumps(getattr(p, name), ensure_ascii=False) for p in pieces)
        ]
        support.show(
            label,
            chunk_text=joined,
            texts=[str(piece.text) for piece in pieces],
            thought_in_chunk_fields=elsewhere,
            aggregate_text=str(total.text),
            ainvoke_text=str(whole.text),
            content_types=sorted({type(piece.content).__name__ for piece in pieces}),
        )
        current.mark(
            measured=server.seen[0].streams and ANSWER in joined,
            result=f"{label}: 사고 글이 text 에 " + ("섞인다" if "속으로" in joined else "없다"),
        )


async def main() -> int:
    rounds = Rounds()

    def adapter(server: FakeSse):
        return support.server_model(server.v1_url, stream_usage=True)

    for key in ("reasoning_content", "reasoning"):
        answer = by_mode(
            stream(openai_events(SPLIT, thought_key=key)),
            body(openai_body(SPLIT, thought_key=key)),
        )
        await measure(f"openai.{key}", answer, adapter, rounds, tools=False)
    answer = by_mode(stream(openai_events(INLINE)), body(openai_body(INLINE)))
    await measure("openai.inline_think", answer, adapter, rounds, tools=False)
    for tools in (False, True):
        answer = by_mode(stream(anthropic_events(SPLIT)), body(anthropic_body(SPLIT)))
        await measure(
            f"anthropic.thinking.{'tools' if tools else 'no_tools'}",
            answer,
            lambda server: support.claude(server.root_url),
            rounds,
            tools=tools,
        )
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
