"""조각을 `run()` 의 이벤트 사이에 끼워 내보내면 무엇이 깨지는지와, 답을 쓰는 도중에 다시 연결한
쪽이 무엇을 받는지 본다(answer-streaming 설계의 근거).

    uv run python .scratch/answer-streaming/probes/wire/stream_positions.py

저장소의 채널 시험이 쓰는 가짜 앱(`tests/channel/http/test_end_user.py`)을 그대로 띄운다. 모델도
네트워크도 쓰지 않는다. 회차는 넷이다.

- `대조 다시 연결`: 고치지 않은 `run()`. 끝난 실행에 마지막 프레임의 `id` 로 다시 연결하면 200 이다.
- `끼움 다시 연결`: `run()` 이 기록하지 않은 메시지 셋을 이벤트 사이에 내게 바꾸고 같은 일을 한다.
  표지는 마지막 프레임의 `id` 가 트레이스의 마지막 자리보다 셋 큰 것이다.
- `끼움 결정`: 같은 상태에서 멈춘 실행의 프레임 `id` 로 결정을 보낸다. 표지는 위와 같다.
- `도중에 다시 연결`: 모델이 답을 쓰는 동안(가짜 모델이 기다린다) 구독을 연다. 표지는 구독이 받은
  것을 셀 때 모델이 아직 기다리고 있었다는 것이다.
"""

from __future__ import annotations

import asyncio
import sys
from collections.abc import AsyncIterator, Iterator
from contextlib import contextmanager
from pathlib import Path

REPO = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(REPO))

from tests.channel.http import test_end_user as t  # noqa: E402
from tools.probe_kit import Rounds  # noqa: E402

from agent_os.channel.http import end_user as channel  # noqa: E402
from agent_os.sdk import LlmCalled  # noqa: E402

PIECES = ("답", "은 ", "5")


@contextmanager
def pieces_in_run() -> Iterator[None]:
    """첫 이벤트 바로 뒤에 기록하지 않은 메시지 셋을 끼우는 `run()` 으로 바꾼다."""
    real = channel.run

    async def leaky(*args: object, **kwargs: object) -> AsyncIterator[object]:
        first = True
        async for event in real(*args, **kwargs):
            yield event
            if first:
                first = False
                for piece in PIECES:
                    yield LlmCalled(
                        run_id=event.run_id,
                        ts=event.ts,
                        model="piece",
                        input_tokens=0,
                        output_tokens=0,
                        text=piece,
                    )

    vars(channel)["run"] = leaky
    try:
        yield
    finally:
        vars(channel)["run"] = real


async def attach_after_end(rounds: Rounds, label: str, *, shift: int) -> None:
    trace = t.FakeTrace()
    async with t._serving(t._app(trace=trace)) as client:
        with rounds.round(label) as slot:
            sent = await client.post(t.START, json=t._start("asking"), headers=t._as())
            last = t._frames(sent.text)[-1][0]
            again = await client.get(
                t._subscribe_path("run-1"), headers=t._as() | {"Last-Event-ID": str(last)}
            )
            slot.mark(
                measured=last == len(trace.events) - 1 + shift,
                result=f"{label}: HTTP {again.status_code}",
            )


async def decide(rounds: Rounds) -> None:
    trace = t.FakeTrace()
    async with t._serving(t._app(trace=trace)) as client:
        with rounds.round("끼움 결정") as slot:
            sent = await client.post(t.START, json=t._start("gated"), headers=t._as())
            last = t._frames(sent.text)[-1][0]
            stored = len(trace.events)
            decided = await client.post(
                t.DECISIONS.format(run_id="run-1"),
                json={"decision": "approve", "pause_index": last},
                headers=t._as(),
            )
            slot.mark(
                measured=last == stored - 1 + len(PIECES),
                result=f"끼움 결정: HTTP {decided.status_code}",
            )


async def attach_midway(rounds: Rounds) -> None:
    model, trace = t._gated_model("완성된 답"), t.FakeTrace()
    app, token = t._app(model=model, trace=trace), t._token()
    async with t._lifespan(app):
        with rounds.round("도중에 다시 연결") as slot:
            start, _ = await t._held(app, t._starting(token), t._start("asking"))
            await model.waiting.wait()
            watch, watching = await t._held(app, t._subscribing(token))
            await asyncio.sleep(0.2)
            during = [kind for _, kind in t._types(watching.frames())]
            writing = not model.gate.is_set()
            model.gate.set()
            await start
            await watch
            after = [kind for _, kind in t._types(watching.frames())]
            slot.mark(measured=writing, result=f"쓰는 동안 {during}, 끝난 뒤 {after}")


async def main() -> int:
    rounds = Rounds()
    await attach_after_end(rounds, "대조 다시 연결", shift=0)
    with pieces_in_run():
        await attach_after_end(rounds, "끼움 다시 연결", shift=len(PIECES))
        await decide(rounds)
    await attach_midway(rounds)
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
