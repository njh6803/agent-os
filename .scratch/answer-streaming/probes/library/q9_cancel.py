"""`astream` 을 읽다 그만두면 HTTP 연결이 언제 닫히는지, 서버 쪽에서 본 시각으로 잰다.

서버는 글 조각을 0.05초마다 보내고(3초 남짓) 클라이언트가 끊은 시각을 적는다. 사례는
`<모델>.<그만두는 꼴>` 이다. 모델은 `anthropic`(저장소의 어댑터),
`openai`(`disable_streaming=True` 를 뺀 어댑터), 그리고 `candidate.py` 의 두 후보
`anthropic_closing` 과 `openai_wrapped` 다.
- `await_next`: 다음 조각을 기다리는 동안 바깥 태스크가 anyio 취소 범위를 취소한다.
- `deadline`: `anyio.move_on_after` 의 기한이 온다(본문은 곧바로 다음 조각을 기다린다).
- `callback`, `callback_handling`: `streaming=True` 와 콜백으로 부른 `ainvoke` 를 취소한다.
  뒤의 것은 콜백이 둘째 조각에서 다른 것을 기다리는 동안이다.
- `handling`: 둘째 조각을 처리하느라 다른 것을 기다리는 동안 취소된다. 제너레이터는 yield 에 멈춰
  있다.
- `handling_closing`: `handling` 을 `aclosing` 으로 감싼 것이다.
- `handling_collect`: `handling_closing` 뒤에 `gc.collect()` 를 한 번 부른다. 닫히지 않는 까닭이
  순환 참조라는 해석의 양성 대조다.
- `handling_drain`: 나갈 때 이미 취소된 범위 안에서 제너레이터를 한 번 더 돌린다(`drain`). 취소가
  라이브러리의 읽기 안에서 나게 해 그쪽의 `finally` 가 응답을 닫게 하는 길이다.
- `break`, `break_closing`: 둘째 조각 뒤에 `break` 한다.
- `raise_held`, `raise_held_closing`: 둘째 조각 뒤에 본문이 예외를 내고, 부른 쪽이 그 예외를 쥐고
  있다. 제너레이터를 지역 변수에 담아 둔 꼴이다(예외의 트레이스백이 그 변수를 붙잡는다).

순환 참조 수거(gc)는 재는 동안 끈다. 수거가 우연히 돌아 닫아 주는 것을 빼려는 것이다. 켜 둔
프로세스에서는 다음 수거 때 닫히고, 그때가 언제인지는 이 프로브가 재지 않는다.

줄마다 그만둔 때부터 서버가 끊김을 본 때까지의 시간(`closed_after_ms`)과 그 사이 서버가 더 보낸
조각 수 (`sent_after`)를 찍는다. 1.5초 안에 끊기지 않으면 `closed_after_ms` 가 없음이다.

표지: 그만두기 전에 글 조각이 둘 이상 닿았고, 서버가 끝까지 보내지 않았다.

사례 이름을 인자로 주면 그것만 돈다. 닫히지 않은 채 버려진 스트림은 뒤의 수거 때 표준 에러에
`aclose(): asynchronous generator is already running` 을 남긴다.
"""

from __future__ import annotations

import asyncio
import gc
import sys
import time
from contextlib import aclosing
from dataclasses import dataclass

import anyio
import support
from candidate import ClosingClaude, WrappedStreamChat, drain
from fake_sse import (
    Answer,
    FakeSse,
    Pause,
    Send,
    Step,
    Text,
    always,
    anthropic_events,
    openai_events,
)
from langchain_core.callbacks import AsyncCallbackHandler
from langchain_core.messages import HumanMessage
from tools.probe_kit import Rounds

QUESTION = [HumanMessage("세어 봐")]
SHAPES = (
    "await_next",
    "deadline",
    "callback",
    "callback_handling",
    "handling",
    "handling_closing",
    "handling_collect",
    "handling_drain",
    "break",
    "break_closing",
    "raise_held",
    "raise_held_closing",
)


class Boom(Exception):
    pass


@dataclass
class Left:
    """그만둔 결과. 글 조각의 수, 그만둔 시각, 부른 쪽이 쥔 예외."""

    count: int = 0
    stopped: float = 0.0
    held: object = None


class Counting(AsyncCallbackHandler):
    def __init__(self, left: Left, *, stay: bool) -> None:
        self.left = left
        self.stay = stay

    async def on_llm_new_token(self, token, *, chunk=None, **kwargs) -> None:
        self.left.count += bool(chunk is not None and chunk.message.text)
        if self.stay and self.left.count == 2:
            await anyio.sleep(10)


def slow(provider: str) -> Answer:
    blocks = (Text(tuple(f"낱말{number:02d} " for number in range(60))),)
    events = anthropic_events(blocks) if provider == "anthropic" else openai_events(blocks)
    steps: list[Step] = []
    for event in events:
        steps.extend((Send(event), Pause(0.05)))
    return Answer(tuple(steps))


async def handle(stream, left: Left, *, stay: bool) -> None:
    """조각을 읽는다. `stay` 면 둘째 글 조각에서 다른 것을 기다린다."""
    async for piece in stream:
        left.count += bool(piece.text)
        if stay and left.count == 2:
            await anyio.sleep(10)


async def cancelled(model, shape: str, left: Left) -> None:
    """0.4초 뒤 바깥에서 취소한다."""

    async def read() -> None:
        if shape.startswith("callback"):
            model.streaming = True
            handler = Counting(left, stay=shape == "callback_handling")
            await model.ainvoke(QUESTION, config={"callbacks": [handler]})
            return
        stream = model.astream(QUESTION)
        if shape in ("handling_closing", "handling_collect"):
            async with aclosing(stream):
                await handle(stream, left, stay=True)
        elif shape == "handling_drain":
            try:
                await handle(stream, left, stay=True)
            finally:
                await drain(stream)
        else:
            await handle(stream, left, stay=shape == "handling")

    async def later(scope: anyio.CancelScope) -> None:
        await anyio.sleep(0.4)
        left.stopped = time.monotonic()
        scope.cancel()

    with anyio.CancelScope() as scope:
        async with anyio.create_task_group() as group:
            group.start_soon(later, scope)
            await read()


async def deadline(model, left: Left) -> None:
    left.stopped = time.monotonic() + 0.4
    with anyio.move_on_after(0.4):
        await handle(model.astream(QUESTION), left, stay=False)


async def broke(model, left: Left, *, closing: bool) -> None:
    async def two(stream) -> None:
        async for piece in stream:
            left.count += bool(piece.text)
            if left.count == 2:
                left.stopped = time.monotonic()
                break

    if closing:
        async with aclosing(model.astream(QUESTION)) as chunks:
            await two(chunks)
    else:
        await two(model.astream(QUESTION))


async def raised(model, left: Left, *, closing: bool) -> None:
    async def fail() -> None:
        stream = model.astream(QUESTION)

        async def body() -> None:
            async for piece in stream:
                left.count += bool(piece.text)
                if left.count == 2:
                    left.stopped = time.monotonic()
                    raise Boom

        if closing:
            async with aclosing(stream):
                await body()
        else:
            await body()

    try:
        await fail()
    except Boom as error:
        left.held = error


async def leave(model, shape: str, left: Left) -> None:
    if shape == "deadline":
        await deadline(model, left)
    elif shape.startswith("break"):
        await broke(model, left, closing=shape.endswith("closing"))
    elif shape.startswith("raise"):
        await raised(model, left, closing=shape.endswith("closing"))
    else:
        await cancelled(model, shape, left)
    if shape == "handling_collect":
        # 바깥 제너레이터를 닫는 태스크가 먼저 돌아야 안쪽 스트림에 닿는 참조가 순환만 남는다.
        await asyncio.sleep(0.05)
        gc.collect()


async def measure(owner: str, shape: str, rounds: Rounds) -> None:
    label = f"{owner}.{shape}"
    provider = owner.split("_")[0]
    with rounds.round(label) as current, FakeSse(always(slow(provider))) as server:
        if provider == "anthropic":
            model = support.claude(server.root_url)
            if owner.endswith("closing"):
                model = ClosingClaude(
                    model_name=support.MODEL_ID,
                    max_tokens_to_sample=model.max_tokens,
                    timeout=None,
                    stop=None,
                )
        else:
            kind = WrappedStreamChat if owner.endswith("wrapped") else support._ModelServerChat
            model = support.server_model(server.v1_url, kind=kind)
        left = Left()
        gc.collect()
        gc.disable()
        try:
            await leave(model, shape, left)
            seen = server.seen[0]
            limit = time.monotonic() + 1.5
            while seen.client_gone_at is None and time.monotonic() < limit:
                await asyncio.sleep(0.005)
        finally:
            gc.enable()
        gone = seen.client_gone_at
        after = None if gone is None else round((gone - left.stopped) * 1000, 1)
        support.show(
            label,
            chunks_before=left.count,
            closed_after_ms=after,
            sent_after=sum(1 for at in seen.sent_at if at > left.stopped),
        )
        ended = "1.5초 안에 닫히지 않음" if after is None else "곧 닫힘"
        current.mark(
            measured=left.count >= 2 and not seen.finished,
            result=f"{label}: {ended}",
        )


async def main() -> int:
    rounds = Rounds()
    for owner in ("anthropic", "anthropic_closing", "openai", "openai_wrapped"):
        for shape in SHAPES:
            if not sys.argv[1:] or f"{owner}.{shape}" in sys.argv[1:]:
                await measure(owner, shape, rounds)
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
