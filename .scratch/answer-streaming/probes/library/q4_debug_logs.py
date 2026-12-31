"""루트 로거를 DEBUG 로 켰을 때, 스트리밍이 비스트리밍보다 더 찍는 것이 있는지 본다.

사례는 `<제공사>.<길>` 이고 길은 `ainvoke` 와 `astream` 이다. 로그 레코드의 글에서 키, 질문의 글,
답의 글을 찾는다. 답의 글은 조각 하나에만 있는 낱말로 찾는다.

표지: 레벨이 DEBUG 인 레코드가 하나 이상 모였고 답 전체를 받았다.
"""

from __future__ import annotations

import asyncio
import logging
import sys

import support
from fake_sse import (
    FakeSse,
    Text,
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

BLOCKS = (Text(("ANSWERPIECE ", "둘 ", "셋")),)
PROMPT = "PROMPTWORD 세어 봐"


class Records(logging.Handler):
    def __init__(self) -> None:
        super().__init__(logging.DEBUG)
        self.rows: list[tuple[str, str]] = []
        self.levels: set[int] = set()

    def emit(self, record: logging.LogRecord) -> None:
        self.rows.append((record.name, record.getMessage()))
        self.levels.add(record.levelno)


async def measure(provider: str, route: str, rounds: Rounds) -> None:
    label = f"{provider}.{route}"
    if provider == "anthropic":
        answer = by_mode(stream(anthropic_events(BLOCKS)), body(anthropic_body(BLOCKS)))
    else:
        answer = by_mode(stream(openai_events(BLOCKS)), body(openai_body(BLOCKS)))
    with rounds.round(label) as current, FakeSse(answer) as server:
        model = (
            support.claude(server.root_url)
            if provider == "anthropic"
            else support.server_model(server.v1_url)
        )
        handler = Records()
        root = logging.getLogger()
        root.addHandler(handler)
        level = root.level
        root.setLevel(logging.DEBUG)
        try:
            if route == "ainvoke":
                text = str((await model.ainvoke([HumanMessage(PROMPT)])).text)
            else:
                text = "".join([str(p.text) async for p in model.astream([HumanMessage(PROMPT)])])
        finally:
            root.setLevel(level)
            root.removeHandler(handler)
        found = {
            what: sorted({name for name, message in handler.rows if needle in message})
            for what, needle in (
                ("key", support.KEY),
                ("prompt", "PROMPTWORD"),
                ("answer", "ANSWERPIECE"),
            )
        }
        support.show(label, records=len(handler.rows), found_in_loggers=found)
        current.mark(
            measured=logging.DEBUG in handler.levels and text == "ANSWERPIECE 둘 셋",
            result=f"{label}: "
            + ", ".join(f"{k}={'있음' if v else '없음'}" for k, v in found.items()),
        )


async def main() -> int:
    rounds = Rounds()
    for provider in ("anthropic", "openai"):
        for route in ("ainvoke", "astream"):
            await measure(provider, route, rounds)
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
