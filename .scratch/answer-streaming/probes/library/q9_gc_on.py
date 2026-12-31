"""`q9_cancel.py` 의 `anthropic.handling_closing` 을 순환 참조 수거(gc)를 켠 보통 프로세스에서
되풀이한다.

그만둔 뒤 부른 쪽은 이벤트 루프만 돈다(`idle`)거나, 같은 루프에서 다른 모델 부름을
되풀이한다(`busy`). 연결이 닫히기까지 걸린 시간을 회차마다 낸다. 8초 안에 닫히지 않으면 없음이다.
수거의 때는 그 프로세스가 객체를 얼마나 만드는지에 달려 있어, 여기 나온 수는 이 두 상황의 것일
뿐이다.

표지: 그만두기 전에 글 조각이 둘 닿았다.
"""

from __future__ import annotations

import asyncio
import sys
import time
from contextlib import aclosing

import anyio
import support
from fake_sse import (
    Answer,
    FakeSse,
    Pause,
    Send,
    Step,
    Text,
    always,
    anthropic_events,
    stream,
)
from langchain_core.messages import HumanMessage
from tools.probe_kit import Rounds

QUESTION = [HumanMessage("세어 봐")]
LIMIT = 8.0


def slow() -> Answer:
    events = anthropic_events((Text(tuple(f"낱말{n:03d} " for n in range(200))),))
    steps: list[Step] = []
    for event in events:
        steps.extend((Send(event), Pause(0.05)))
    return Answer(tuple(steps))


async def round_of(kind: str, number: int, rounds: Rounds) -> None:
    label = f"{kind}.{number}"
    short = stream(anthropic_events((Text(("하나",)),)))
    with (
        rounds.round(label) as current,
        FakeSse(always(slow())) as server,
        FakeSse(always(short)) as other,
    ):
        model = support.claude(server.root_url)
        busy_model = support.claude(other.root_url)
        count = 0
        with anyio.move_on_after(0.4):
            async with aclosing(model.astream(QUESTION)) as chunks:
                async for piece in chunks:
                    count += bool(piece.text)
                    if count == 2:
                        await anyio.sleep(10)
        stopped = time.monotonic()
        seen = server.seen[0]
        while seen.client_gone_at is None and time.monotonic() < stopped + LIMIT:
            if kind == "busy":
                async for _ in busy_model.astream(QUESTION):
                    pass
            else:
                await asyncio.sleep(0.01)
        gone = seen.client_gone_at
        after = None if gone is None else round((gone - stopped) * 1000)
        support.show(label, closed_after_ms=after)
        current.mark(measured=count == 2, result=f"{kind}: {after}ms")


async def main() -> int:
    rounds = Rounds()
    for kind in ("idle", "busy"):
        for number in range(4):
            await round_of(kind, number, rounds)
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
