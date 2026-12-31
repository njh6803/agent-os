"""서버가 글 조각 둘을 보낸 뒤 오래 말이 없을 때, 손잡이를 건드리지 않은 두 어댑터가 언제 끝나는지
끝까지 기다려 본다. 한 번 도는 데 130초가 든다.

사례는 `anthropic`(저장소의 어댑터), `openai`(`disable_streaming=True` 를 뺀 어댑터),
`openai.first`(같은 어댑터인데 서버가 머리만 곧바로 보내고 첫 이벤트부터 말이 없다),
`openai.ainvoke`(같은 서버를 비스트리밍으로 부른다)다. 넷을 함께 돌린다. 130초에 끊으면
"130초 뒤에도 기다린다"로 적는다.

표지: 서버가 요청을 한 건 받았고, 앞의 둘은 글 둘이 닿았다.
"""

from __future__ import annotations

import asyncio
import logging
import sys
import time

import anyio
import support
from fake_sse import (
    Answer,
    FakeSse,
    Pause,
    Send,
    Text,
    always,
    anthropic_events,
    openai_events,
)
from langchain_core.messages import HumanMessage
from tools.probe_kit import Rounds

BLOCKS = (Text(("하나 ", "둘 ", "셋")),)
QUESTION = [HumanMessage("세어 봐")]
PATIENCE = 130.0
SILENCE = Pause(PATIENCE + 20)


def quiet(name: str) -> Answer:
    if name == "anthropic":
        return Answer((*(Send(event) for event in anthropic_events(BLOCKS)[:5]), SILENCE))
    if name == "openai":
        return Answer((*(Send(event) for event in openai_events(BLOCKS)[:3]), SILENCE))
    return Answer((SILENCE,))


async def read(model, name: str) -> tuple[str, str, float]:
    got = ""
    ended = f"{PATIENCE:.0f}초 뒤에도 기다린다"
    started = time.monotonic()
    with anyio.move_on_after(PATIENCE):
        try:
            if name == "openai.ainvoke":
                await model.ainvoke(QUESTION)
            else:
                async for piece in model.astream(QUESTION):
                    got += str(piece.text)
            ended = "끝까지 읽음"
        except Exception as error:
            ended = support.name_of(error)
    return got, ended, round(time.monotonic() - started, 1)


async def measure(name: str, rounds: Rounds) -> None:
    with rounds.round(name) as current, FakeSse(always(quiet(name))) as server:
        if name == "anthropic":
            model = support.claude(server.root_url)
        else:
            model = support.server_model(server.v1_url)
        got, ended, seconds = await read(model, name)
        support.show(name, got=got, ended=ended, seconds=seconds)
        expected = "하나 둘 " if name in ("anthropic", "openai") else ""
        current.mark(
            measured=len(server.seen) == 1 and got == expected,
            result=f"{name}: {ended} ({seconds}초)",
        )


async def main() -> int:
    logging.getLogger("langchain_openai").setLevel(logging.ERROR)
    rounds = Rounds()
    names = ("anthropic", "openai", "openai.first", "openai.ainvoke")
    await asyncio.gather(*(measure(name, rounds) for name in names))
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
