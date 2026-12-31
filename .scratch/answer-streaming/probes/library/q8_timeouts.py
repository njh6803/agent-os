"""시간 제한이 어디에 얼마로 걸리는지, 서버가 도중에 말이 없으면 어떻게 되는지 잰다.

사례.
- `wire.<누가 만들었나>.<길>`: 요청에 실제로 실린 httpx2 시간 제한. SDK 를 바로 만든 것(`*_sdk`),
  langchain 모델을 기본값으로 만든 것(`*_lib`), 저장소의 어댑터(`*_adapter`).
- `limit.<누가>.<길>`: `max_tokens` 를 64000 으로 부를 때 라이브러리가 부르기 전에
  거절하는가(비스트리밍이 10분을 넘길 요청이라며 거절하는 Anthropic SDK 의 규칙).
- `silent.<제공사>.<꼴>`: 글 조각 둘을 보낸 뒤 서버가 말이 없다. 꼴마다 켠 손잡이가
  다르다(`SILENT`). 3초(`PATIENCE`)까지 기다려 끝나지 않으면 "3초 뒤에도 기다린다"로 적는다.
- `first.*`: 첫 조각이 늦는 서버. `head_then_wait` 는 머리를 곧바로 보내고 첫 이벤트를 1.5초
  늦추고, `head_late` 는 머리부터 1.5초 늦춘다. 조각 시간 제한은 0.5초다.

표지: `wire`, `silent`, `first` 는 서버가 요청을 받은 것이고, `silent` 는 그에 더해 글 둘이 닿은
것이다. `limit` 는 거절이면 예외 글에 "Streaming is required" 가 있고 아니면 서버가 요청을 받은
것이다.
"""

from __future__ import annotations

import asyncio
import logging
import sys
import time

import anthropic
import anyio
import httpx2
import openai
import support
from candidate import WrappedStreamChat
from fake_sse import (
    Answer,
    FakeSse,
    Pause,
    Send,
    Step,
    Text,
    always,
    anthropic_body,
    anthropic_events,
    body,
    by_mode,
    named,
    openai_body,
    openai_events,
    stream,
)
from langchain_anthropic import ChatAnthropic
from langchain_core.messages import HumanMessage
from langchain_openai import ChatOpenAI
from tools.probe_kit import Rounds

BLOCKS = (Text(("하나 ", "둘 ", "셋")),)
PATIENCE = 3.0
SHORT = 0.5
QUESTION = [HumanMessage("세어 봐")]
WIRE: list[object] = []


def watch_wire() -> None:
    original = httpx2.AsyncClient.send

    async def send(self, request, **kwargs):
        WIRE.append(request.extensions.get("timeout"))
        return await original(self, request, **kwargs)

    httpx2.AsyncClient.send = send


def both(provider: str):
    if provider == "anthropic":
        return by_mode(stream(anthropic_events(BLOCKS)), body(anthropic_body(BLOCKS)))
    return by_mode(stream(openai_events(BLOCKS)), body(openai_body(BLOCKS)))


async def call(
    owner: str, server: FakeSse, *, streamed: bool, max_tokens: int | None = None
) -> None:
    """`owner` 가 만든 것으로 한 번 부르고 끝까지 읽는다."""
    provider, kind = owner.split("_")
    chat = [{"role": "user", "content": "세어 봐"}]
    if kind == "sdk":
        if provider == "anthropic":
            client = anthropic.AsyncAnthropic(api_key=support.KEY, base_url=server.root_url)
            make = client.messages.create(
                model="m", max_tokens=max_tokens or 1000, messages=chat, stream=streamed
            )
        else:
            client = openai.AsyncOpenAI(api_key=support.KEY, base_url=server.v1_url)
            make = client.chat.completions.create(model="m", messages=chat, stream=streamed)
        result = await make
        if streamed:
            async for _ in result:
                pass
        return
    if provider == "anthropic":
        if kind == "lib":
            model = ChatAnthropic(
                model="m",
                api_key=support.KEY,
                base_url=server.root_url,
                max_tokens=max_tokens or 1000,
            )
        else:
            model = support.claude(server.root_url, max_tokens)
    elif kind == "lib":
        model = ChatOpenAI(model="m", api_key=support.KEY, base_url=server.v1_url)
    else:
        model = support.server_model(server.v1_url)
    if streamed:
        async for _ in model.astream(QUESTION):
            pass
    else:
        await model.ainvoke(QUESTION)


async def wire(owner: str, rounds: Rounds, *, streamed: bool) -> None:
    label = f"wire.{owner}.{'stream' if streamed else 'whole'}"
    with rounds.round(label) as current, FakeSse(both(owner.split("_")[0])) as server:
        WIRE.clear()
        await call(owner, server, streamed=streamed)
        support.show(label, timeout=WIRE[0])
        current.mark(measured=len(server.seen) == 1, result=f"{owner}: {WIRE[0]}")


async def limit(owner: str, rounds: Rounds, *, streamed: bool) -> None:
    label = f"limit.{owner}.{'stream' if streamed else 'whole'}"
    with rounds.round(label) as current, FakeSse(both("anthropic")) as server:
        text = ""
        try:
            await call(owner, server, streamed=streamed, max_tokens=64000)
        except ValueError as error:
            text = str(error)
        refused = "Streaming is required" in text
        support.show(label, refused=refused, text=text[:120], requests=len(server.seen))
        current.mark(
            measured=refused or len(server.seen) == 1,
            result=f"{label}: " + ("거절" if refused else "보냄"),
        )


def quiet(provider: str, keepalive: bytes | None) -> Answer:
    """글 둘 뒤에 5초 동안 말이 없다. `keepalive` 를 주면 그동안 0.2초마다 그것만 보낸다."""
    events = anthropic_events(BLOCKS) if provider == "anthropic" else openai_events(BLOCKS)
    split = 5 if provider == "anthropic" else 3
    steps: list[Step] = [Send(event) for event in events[:split]]
    if keepalive is None:
        steps.append(Pause(5))
    else:
        for _ in range(25):
            steps.extend((Send(keepalive), Pause(0.2)))
    steps.extend(Send(event) for event in events[split:])
    return Answer(tuple(steps))


PING = named("ping", {"type": "ping"})
COMMENT = b": keepalive\n\n"
# 이름: (제공사, 모델을 만드는 함수, 말이 없는 동안 보내는 것)
SILENT = {
    "anthropic.adapter": ("anthropic", lambda s: support.claude(s.root_url), None),
    "anthropic.timeout_0.5": ("anthropic", lambda s: timed_claude(s), None),
    "anthropic.timeout_0.5_pings": ("anthropic", lambda s: timed_claude(s), PING),
    "openai.adapter": ("openai", lambda s: support.server_model(s.v1_url), None),
    "openai.chunk_timeout_0.5": (
        "openai",
        lambda s: support.server_model(s.v1_url, stream_chunk_timeout=SHORT),
        None,
    ),
    "openai.chunk_timeout_0.5_comments": (
        "openai",
        lambda s: support.server_model(s.v1_url, stream_chunk_timeout=SHORT),
        COMMENT,
    ),
    "openai.chunk_timeout_0.5_wrapped": (
        "openai",
        lambda s: support.server_model(
            s.v1_url, stream_chunk_timeout=SHORT, kind=WrappedStreamChat
        ),
        None,
    ),
    "openai.request_timeout_0.5": (
        "openai",
        lambda s: support.server_model(s.v1_url, timeout=SHORT),
        None,
    ),
    "openai.request_timeout_0.5_comments": (
        "openai",
        lambda s: support.server_model(s.v1_url, timeout=SHORT, stream_chunk_timeout=None),
        COMMENT,
    ),
}


def timed_claude(server: FakeSse) -> ChatAnthropic:
    return ChatAnthropic(
        model="m", api_key=support.KEY, base_url=server.root_url, max_tokens=1000, timeout=SHORT
    )


async def read(model, route: str = "astream") -> dict[str, object]:
    got, error = "", None
    started = time.monotonic()
    finished = False
    with anyio.move_on_after(PATIENCE):
        try:
            if route == "astream":
                async for piece in model.astream(QUESTION):
                    got += str(piece.text)
            else:
                got = str((await model.ainvoke(QUESTION)).text)
            finished = True
        except Exception as raised:
            error = raised
    ended = "끝까지 읽음" if finished else f"{PATIENCE:.0f}초 뒤에도 기다린다"
    if error is not None:
        ended = support.name_of(error)
    return {
        "got": got,
        "ended": ended,
        "seconds": round(time.monotonic() - started, 2),
        "text": "" if error is None else str(error)[:200],
        "chain": [] if error is None else [support.name_of(e) for e in support.chain(error)[1:]],
        "key_at": [] if error is None else support.leaks(error),
    }


async def silent(name: str, rounds: Rounds) -> None:
    label = f"silent.{name}"
    provider, build, keepalive = SILENT[name]
    with rounds.round(label) as current, FakeSse(always(quiet(provider, keepalive))) as server:
        model = build(server)
        found = await read(model)
        support.show(
            label,
            attempts=len(server.seen),
            chunk_timeout=getattr(model, "stream_chunk_timeout", None),
            **found,
        )
        current.mark(
            measured=len(server.seen) > 0 and found["got"] == "하나 둘 ",
            result=f"{name}: {found['ended']}",
        )


async def first(shape: str, rounds: Rounds, route: str = "astream") -> None:
    label = f"first.{shape}.{route}"
    events = tuple(Send(event) for event in openai_events(BLOCKS))
    late = 1.5
    if shape == "head_late":
        answer = Answer(events, head_delay=late)
    else:
        answer = Answer((Pause(late), *events))
    good = body(openai_body(BLOCKS))
    assert isinstance(good.steps[0], Send)
    whole = Answer((Pause(late), good.steps[0]), content_type="application/json")
    with rounds.round(label) as current, FakeSse(by_mode(answer, whole)) as server:
        found = await read(support.server_model(server.v1_url, stream_chunk_timeout=SHORT), route)
        support.show(label, **found)
        current.mark(measured=len(server.seen) == 1, result=f"{label}: {found['ended']}")


async def main() -> int:
    logging.getLogger("langchain_openai").setLevel(logging.ERROR)
    watch_wire()
    rounds = Rounds()
    owners = [f"{p}_{k}" for p in ("anthropic", "openai") for k in ("sdk", "lib", "adapter")]
    for owner in owners:
        for streamed in (False, True):
            await wire(owner, rounds, streamed=streamed)
    for owner in ("anthropic_sdk", "anthropic_lib", "anthropic_adapter"):
        for streamed in (False, True):
            await limit(owner, rounds, streamed=streamed)
    for name in SILENT:
        await silent(name, rounds)
    await first("head_then_wait", rounds)
    await first("head_late", rounds)
    await first("head_then_wait", rounds, "ainvoke")
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
