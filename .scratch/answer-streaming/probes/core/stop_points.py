"""사람이 누른 '멈추기'가 실행의 어느 자리에 떨어져도 결말이 하나로 남는지 잰다.

    uv run python .scratch/answer-streaming/probes/core/stop_points.py

명세가 정한 규칙은 둘이다.
1. 누른 순간에 결말이 정해져 있으면 거절하고 아무것도 바꾸지 않는다. 결말이 정해진 것은 다음 넷이다.
   결말을 이미 썼다. 쓸 실패를 붙잡았다. 에이전트가 끝남 이벤트를 냈다. 기한이 먼저 끊었다.
2. 그렇지 않으면 받아들인다. 받아들인 중지는 뒤에 무슨 일이 나도(실패, 기한, 일시정지, 에이전트가 낸
   끝남) 중지로 끝난다.

저장소의 `run()` 을 그대로 부르고, 받아들였다는 표지 하나(`Stop.accepted`)를 보는 자리 여섯을 바꿔
끼운다(`stoppable`). 진입점의 취소 범위(밖에서 끊고, 취소가 닿지 않았어도 결말을 묻는다),
`_Body.deadline_failure`(중지의 결말을 준다), `_Body._write_held`(뒤에 붙잡은 실패를 쓰지 않는다),
`_Context.halted`(그 뒤에 에이전트가 낸 이벤트를 통과시키지 않는다), `_Context.take_events`(줄에 서
있던 에이전트의 끝남을 뺀다), `_Context.resumable_pause`(일시정지를 쓰지 않는다)다. 가짜 포트는 코어
시험(`tests/core/test_run.py`)의 것이고, 실행은 채널의 `Runs._drive` 처럼 태스크 그룹의 자식이
이벤트 사이에 await 없이 몬다. 누르는 것은 다른 태스크다.

받아들여야 하는 사례.
- `모델`: 모델의 답을 기다리는 중. `도구`: 도구 하나가 도는 중. `겹친 도구`: 도구 둘이 함께 도는 중.
  `두 번`: 도구가 도는 중에 거듭 누른다.
- `도구가 막 끝남`: 도구가 끝나는 것과 누르는 것이 같은 순간이다. `도구, 닫는 데 걸리는 서버`:
  연결을 닫는 데 0.3초가 걸려, 결말이 닫은 뒤에 온다.
- `연결`: 도구 서버에 붙는 중. `요약`: 앞 대화를 요약하는 중.
- `승인을 앞두고 기다리는 중`: 승인 대상을 만나 곁의 호출이 끝나기를 기다리는 중.
- `끝남을 막 냄`: 에이전트가 끝남 이벤트를 냈고 몸통이 아직 쓰지 않았다.
- `취소를 삼키는 에이전트`: 취소를 삼키고 도구를 더 부르고 자기 답을 낸다. `취소를 실패로 바꾸는
  에이전트`: 취소를 받아 다른 예외를 던진다.

거절해야 하는 사례.
- `끝난 뒤 닫는 중`, `일시정지 뒤 닫는 중`, `실패 뒤 닫는 중`: 결말을 쓰거나 붙잡은 뒤 도구 연결을
  닫는 중이다.
- `끝남을 내고 정리 중`: 에이전트의 끝남이 트레이스에 있고 에이전트가 아직 돌아오지 않았다.
- `기한이 먼저`: 기한이 끊은 뒤 도구 연결을 닫는 중이다.

표지: 누른 순간에 재려는 상황이었다(사례마다 `at` 이 본다). 받아들였는지, 결말의 종류와 수, 결말을
중지가 썼는지가 기대와 다르면 "어긋남"으로 세어 종료 코드를 1로 둔다. 누른 때부터 실행이 끝날
때까지의 시간도 찍는다.
"""

from __future__ import annotations

import asyncio
import json
import sys
import time
from collections.abc import AsyncGenerator, AsyncIterator, Awaitable, Callable, Iterator, Mapping
from contextlib import asynccontextmanager, contextmanager
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT))

import anyio  # noqa: E402
from langchain_core.callbacks import AsyncCallbackManagerForLLMRun  # noqa: E402
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel  # noqa: E402
from langchain_core.messages import BaseMessage  # noqa: E402
from langchain_core.outputs import ChatResult  # noqa: E402
from tests.core import test_run as t  # noqa: E402
from tools.probe_kit import Rounds  # noqa: E402

from agent_os.core import run as core  # noqa: E402
from agent_os.core.ports import ToolConnection, ToolResult  # noqa: E402
from agent_os.sdk import (  # noqa: E402
    AgentContext,
    AgentName,
    Event,
    Json,
    RunFailed,
    RunFinished,
    RunId,
    RunPaused,
    ToolCalled,
)

HELD_TEXT = "쓰던 글"
LONG = 30.0
MISSED: list[str] = []


class Scope:
    """진입점이 여는 취소 범위. 중지를 받아들였으면 취소가 닿지 않았어도 끊긴 것으로 읽힌다."""

    def __init__(self, stop: Stop, seconds: float) -> None:
        self._stop = stop
        self.inner = anyio.move_on_after(seconds)

    def __enter__(self) -> Scope:
        self.inner.__enter__()
        return self

    def __exit__(self, *failure: object) -> bool | None:
        return self.inner.__exit__(*failure)

    @property
    def cancelled_caught(self) -> bool:
        return self.inner.cancelled_caught or self._stop.accepted


class Stop:
    """후보. 결말이 정해지지 않았으면 표지를 세우고 진입점의 범위를 끊는다."""

    def __init__(self) -> None:
        self.scope: Scope | None = None
        self.body: core._Body | None = None
        self.accepted = False
        self.answers: list[bool] = []
        self.pressed_at: float | None = None

    @property
    def decided(self) -> bool:
        """결말이 이미 정해졌는가. 규칙 1의 넷이다."""
        scope, body = self.scope, self.body
        if scope is None or body is None:
            raise RuntimeError("몸통이 아직 열리지 않았다")
        return (
            body._settled
            or body._held is not None
            or isinstance(body._last, RunFinished)
            or scope.inner.cancel_called
        )

    def press(self) -> None:
        if self.pressed_at is None:
            self.pressed_at = time.monotonic()
        if not self.accepted:
            if self.decided:
                self.answers.append(False)
                return
            self.accepted = True
        self.answers.append(True)
        if self.scope is not None:
            self.scope.inner.cancel()


@contextmanager
def stoppable(stop: Stop) -> Iterator[None]:
    class Shim:
        """`move_on_after` 만 바꾼 anyio. 나머지 이름은 진짜 모듈에서 찾는다."""

        def __getattr__(self, name: str) -> object:
            return getattr(anyio, name)

        def move_on_after(self, seconds: float) -> Scope:
            stop.scope = Scope(stop, seconds)
            return stop.scope

    body, context = core._Body, core._Context
    real = {
        (body, "events"): body.events,
        (body, "deadline_failure"): body.deadline_failure,
        (body, "_write_held"): body._write_held,
        (context, "take_events"): context.take_events,
        (context, "halted"): context.halted,
        (context, "resumable_pause"): context.resumable_pause,
    }

    def events(self: core._Body) -> AsyncGenerator[Event]:
        stop.body = self
        return real[body, "events"](self)

    def ending(self: core._Body, seconds: float) -> Event | None:
        if not stop.accepted:
            return real[body, "deadline_failure"](self, seconds)
        run_id, now = self._started.run_id, self._clock.now()
        return RunFinished(run_id=run_id, ts=now, output=HELD_TEXT)

    def write_held(self: core._Body) -> RunFailed | None:
        return None if stop.accepted else real[body, "_write_held"](self)

    def take_events(self: core._Context) -> list[Event]:
        taken = real[context, "take_events"](self)
        if not stop.accepted:
            return taken
        return [event for event in taken if not isinstance(event, RunFinished)]

    def halted(self: core._Context) -> bool:
        return stop.accepted or real[context, "halted"].fget(self)

    def resumable_pause(self: core._Context) -> RunPaused | None:
        return None if stop.accepted else real[context, "resumable_pause"].fget(self)

    vars(core)["anyio"] = Shim()
    body.events, body.deadline_failure, body._write_held = events, ending, write_held
    context.take_events = take_events
    context.halted = property(halted)
    context.resumable_pause = property(resumable_pause)
    try:
        yield
    finally:
        vars(core)["anyio"] = anyio
        for (owner, name), value in real.items():
            setattr(owner, name, value)


class Busy(t.FakeConnection):
    """부르면 `free` 가 켜질 때까지 도는 연결. `add` 와 `slow` 가 그렇고 나머지는 바로 끝난다."""

    def __init__(self) -> None:
        super().__init__({"add": "4", "slow": "ok", "send": "sent"}, {})
        self.free = anyio.Event()
        self.cut: list[str] = []
        self.running = 0

    async def call(self, name: str, args: Mapping[str, Json]) -> ToolResult:
        self.calls.append((name, args))
        if name == "send":
            return ToolResult(ok=True, content="sent")
        self.running += 1
        try:
            await self.free.wait()
        except BaseException:
            self.cut.append(name)
            raise
        finally:
            self.running -= 1
        return ToolResult(ok=True, content="ok")


class Entered(t.SleepyModel):
    """답을 만들기 시작했는지 남기는 모델."""

    entered: bool = False

    async def _agenerate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: AsyncCallbackManagerForLLMRun | None = None,
        **kwargs: object,
    ) -> ChatResult:
        self.entered = True
        return await super()._agenerate(messages, stop, run_manager, **kwargs)


class SlowOpen(t.FakeTools):
    """붙는 데 오래 걸리는 서버."""

    def __init__(self) -> None:
        super().__init__({"add": "4"})
        self.opening = False

    @asynccontextmanager
    async def connect(self, servers: object) -> AsyncGenerator[ToolConnection]:
        self.opening = True
        await anyio.sleep(LONG)
        yield self.connection


class ShieldedClose(t.ScopedTools):
    """닫는 데 0.3초가 걸리고 그 닫기가 취소에서 보호된 서버. MCP 어댑터의 닫기가 그렇다."""

    @asynccontextmanager
    async def connect(self, servers: object) -> AsyncGenerator[ToolConnection]:
        try:
            yield self.connection
        finally:
            self.closed = True
            with anyio.CancelScope(shield=True):
                await anyio.sleep(0.3)


class TwoAtOnce:
    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        await asyncio.gather(ctx.tool("add", a=1), ctx.tool("slow", b=2))
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output="unreachable")


class GatedBesideRunning:
    """도구 하나가 도는 동안 승인 대상을 부른다. 게이트는 도는 호출을 기다린 뒤에 멈춘다."""

    def __init__(self) -> None:
        self._asked_at: float | None = None

    @property
    def asked_long_ago(self) -> bool:
        return self._asked_at is not None and time.monotonic() - self._asked_at > 0.1

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        beside = asyncio.create_task(ctx.tool("add", a=1))
        await asyncio.sleep(0.05)
        self._asked_at = time.monotonic()
        try:
            await ctx.tool("send", b=2)
        finally:
            beside.cancel()
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output="unreachable")


class FinishesThenLingers:
    """끝남을 낸 뒤 0.5초를 더 머문다."""

    def __init__(self) -> None:
        self.lingering = False

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output="에이전트의 답")
        self.lingering = True
        await anyio.sleep(0.5)


class PressedAsItFinishes:
    """끝남을 내는 바로 그 걸음에 누르게 한다. 몸통이 깨어 그것을 쓰기 전에 누름이 먼저 돈다."""

    def __init__(self, stop: Stop) -> None:
        self._stop = stop

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        asyncio.get_running_loop().call_soon(self._stop.press)
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output="에이전트의 답")


class Swallows:
    """취소를 삼키고 도구를 더 부르려 하고, 끝에 자기 답을 낸다."""

    def __init__(self) -> None:
        self.swallowed = 0

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        for _ in range(3):
            try:
                await ctx.tool("add", a=1)
            except BaseException:
                self.swallowed += 1
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output="삼킨 뒤의 답")


class TurnsIntoFailure:
    """취소를 받아 다른 예외로 바꾼다."""

    def __init__(self) -> None:
        self.turned = False

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        try:
            await ctx.tool("add", a=1)
        except BaseException as error:
            self.turned = True
            raise RuntimeError("에이전트의 실패") from error
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output="unreachable")


class Drive:
    """실행 하나를 채널처럼 몰고, 자리가 될 때까지 기다렸다가 누른다."""

    def __init__(self, events: AsyncIterator[Event]) -> None:
        self._events = events
        self.received: list[Event] = []
        self.ended_at = 0.0
        self.was_there = False

    async def go(self, at: Callable[[], bool], press: Callable[[], Awaitable[None]]) -> None:
        async def drive() -> None:
            async for event in self._events:
                self.received.append(event)
            self.ended_at = time.monotonic()

        async with anyio.create_task_group() as group:
            group.start_soon(drive)
            with anyio.move_on_after(5):
                while not at():
                    await anyio.sleep(0.005)
            self.was_there = at()
            await press()

    @property
    def endings(self) -> list[str]:
        """결말이 되는 이벤트의 종류들."""
        kinds = (RunFinished, RunFailed, RunPaused)
        return [event.type for event in self.received if isinstance(event, kinds)]

    @property
    def by_stop(self) -> bool:
        last = self.received[-1]
        return isinstance(last, RunFinished) and last.output == HELD_TEXT


type Begin = Callable[[t.FakeTrace], AsyncIterator[Event]]


async def case(
    label: str,
    rounds: Rounds,
    begin: Begin,
    at: Callable[[Drive], bool],
    *,
    refused: str | None = None,
    presses: int = 1,
    just_before: Callable[[], None] | None = None,
    also: Callable[[Drive], bool] = lambda _drive: True,
    trace: t.FakeTrace | None = None,
    stop: Stop | None = None,
) -> None:
    """`refused` 는 거절해야 하는 사례의 결말 종류다. 없으면 받아들여 중지로 끝나야 한다."""
    trace = trace or t.FakeTrace()
    stop = stop or Stop()

    async def press() -> None:
        if just_before is not None:
            just_before()
        for _ in range(presses):
            stop.press()
            await anyio.sleep(0)

    with rounds.round(label) as current, stoppable(stop):
        drive = Drive(begin(trace))
        await drive.go(lambda: at(drive), press)
        run_id = drive.received[0].run_id
        written = [event for event in trace.events if event.run_id == run_id]
        expected = "run_finished" if refused is None else refused
        holds = (
            drive.endings == [expected]
            and drive.by_stop == (refused is None)
            and set(stop.answers) == {refused is None}
            and written == drive.received
            and also(drive)
        )
        line = {
            "case": label,
            "holds": holds,
            "accepted": stop.answers,
            "events": [event.type for event in drive.received],
            "milliseconds": round((drive.ended_at - (stop.pressed_at or 0.0)) * 1000, 1),
        }
        print(json.dumps(line, ensure_ascii=False), flush=True)
        if not holds:
            MISSED.append(label)
        kind = "받아들여 중지로 끝남" if refused is None else f"거절, 결말 {drive.endings}"
        current.mark(
            measured=drive.was_there and stop.pressed_at is not None,
            result=kind if holds else "어긋남",
        )


def started(
    agent: object,
    model: object,
    tools: t.FakeTools,
    trace: t.FakeTrace,
    *,
    previous: str | None = None,
    seconds: float = LONG,
    **plugins: object,
) -> AsyncIterator[Event]:
    return core.run(
        AgentName("calc"),
        "2+2?",
        t.PRINCIPAL,
        previous_run=None if previous is None else RunId(previous),
        login=core.NoLoginCheck(),
        timeout_seconds=seconds,
        default_model=t.DEFAULT_MODEL,
        plugins=t.FakePlugins({"calc": agent}, mcp=["srv"], servers=["srv"], **plugins),
        models=t.FakeModels(model),
        tools=tools,
        trace=trace,
        clock=t.FakeClock(),
    )


def silent() -> GenericFakeChatModel:
    return GenericFakeChatModel(messages=iter([]))


def direct(connection: Busy, agent: object | None = None) -> Begin:
    """모델 없이 도구를 바로 부르는 에이전트의 실행."""
    tools = t.ScopedTools(connection)
    return lambda trace: started(agent or t.DirectToolAgent(), silent(), tools, trace)


async def while_running(rounds: Rounds) -> None:
    sleepy = Entered(messages=iter([t._reply("늦은 답")]), delay=LONG)
    await case(
        "모델",
        rounds,
        lambda trace: started(t.OneShotAgent(), sleepy, t.FakeTools({"add": "4"}), trace),
        lambda drive: len(drive.received) == 1 and sleepy.entered,
    )
    for label, presses in (("도구", 1), ("두 번", 3)):
        one = Busy()
        await case(
            label,
            rounds,
            direct(one),
            lambda _drive, one=one: one.running == 1,
            presses=presses,
            also=lambda drive, one=one: (
                one.cut == ["add"] and drive.received[-2].type == "run_started"
            ),
        )
    two = Busy()
    await case(
        "겹친 도구",
        rounds,
        direct(two, TwoAtOnce()),
        lambda _drive: two.running == 2,
        also=lambda _drive: sorted(two.cut) == ["add", "slow"],
    )
    ending = Busy()
    await case(
        "도구가 막 끝남",
        rounds,
        direct(ending),
        lambda _drive: ending.running == 1,
        just_before=ending.free.set,
        also=lambda drive: (
            ending.cut == []
            and [(e.tool, e.ok) for e in drive.received if isinstance(e, ToolCalled)]
            == [("add", True)]
        ),
    )
    slow = Busy()
    closes = ShieldedClose(slow)
    await case(
        "도구, 닫는 데 걸리는 서버",
        rounds,
        lambda trace: started(t.DirectToolAgent(), silent(), closes, trace),
        lambda _drive: slow.running == 1,
        also=lambda _drive: closes.closed,
    )
    opening = SlowOpen()
    await case(
        "연결",
        rounds,
        lambda trace: started(t.DirectToolAgent(), silent(), opening, trace),
        lambda _drive: opening.opening,
    )
    trace = t.FakeTrace()
    last = t._chain(trace, 6, 6)
    model = Entered(messages=iter([t._reply("요약 글")]), delay=LONG)
    tools = t.FakeTools({"add": "4"})
    await case(
        "요약",
        rounds,
        lambda trace: started(
            t.WeavingAgent(), model, tools, trace, previous=last, conversation_limit=10
        ),
        lambda drive: len(drive.received) == 1 and model.entered,
        also=lambda _drive: tools.servers is None,
        trace=trace,
    )


async def with_odd_agents(rounds: Rounds) -> None:
    beside, gated = Busy(), GatedBesideRunning()
    await case(
        "승인을 앞두고 기다리는 중",
        rounds,
        lambda trace: started(
            gated, silent(), t.ScopedTools(beside), trace, requires_approval=("send",)
        ),
        # `send` 를 부르려 한 지 0.1초가 지났고, 게이트가 곁의 호출을 기다리느라 아직 나가지 않았다.
        lambda _drive: beside.running == 1 and gated.asked_long_ago,
        also=lambda _drive: [name for name, _ in beside.calls] == ["add"],
    )
    stop = Stop()
    await case(
        "끝남을 막 냄",
        rounds,
        lambda trace: started(PressedAsItFinishes(stop), silent(), t.FakeTools(), trace),
        lambda _drive: stop.pressed_at is not None,
        presses=0,
        stop=stop,
    )
    swallows, held = Swallows(), Busy()
    await case(
        "취소를 삼키는 에이전트",
        rounds,
        direct(held, swallows),
        lambda _drive: held.running == 1,
        also=lambda _drive: swallows.swallowed > 0 and len(held.calls) == 1,
    )
    turns, cut = TurnsIntoFailure(), Busy()
    await case(
        "취소를 실패로 바꾸는 에이전트",
        rounds,
        direct(cut, turns),
        lambda _drive: cut.running == 1,
        also=lambda _drive: turns.turned,
    )


async def when_decided(rounds: Rounds) -> None:
    def closing(results: Mapping[str, str]) -> t.ScopedTools:
        return t.ScopedTools(t.FakeConnection(results, {}), close_seconds=0.3)

    done = closing({"add": "4"})
    answering = t.ToolAwareFakeModel(messages=iter([t._reply("4")]))
    await case(
        "끝난 뒤 닫는 중",
        rounds,
        lambda trace: started(t.OneShotAgent(), answering, done, trace),
        lambda drive: done.closed and drive.endings == ["run_finished"],
        refused="run_finished",
    )
    paused = closing({"send": "sent"})
    asking = t.ToolAwareFakeModel(messages=iter([t._tool_request("send")]))
    await case(
        "일시정지 뒤 닫는 중",
        rounds,
        lambda trace: started(t.OneShotAgent(), asking, paused, trace, requires_approval=("send",)),
        lambda drive: paused.closed and drive.endings == ["run_paused"],
        refused="run_paused",
    )
    failing = closing({"add": "4"})
    await case(
        "실패 뒤 닫는 중",
        rounds,
        lambda trace: started(t.SilentAgent(), silent(), failing, trace),
        lambda drive: failing.closed and drive.endings == [],
        refused="run_failed",
    )
    lingers = FinishesThenLingers()
    await case(
        "끝남을 내고 정리 중",
        rounds,
        lambda trace: started(lingers, silent(), t.FakeTools(), trace),
        lambda _drive: lingers.lingering,
        refused="run_finished",
    )
    late = ShieldedClose(t.FakeConnection({"add": "4"}, {}))
    asleep = t.SleepyModel(messages=iter([t._reply("늦은 답")]), delay=LONG)
    await case(
        "기한이 먼저",
        rounds,
        lambda trace: started(t.OneShotAgent(), asleep, late, trace, seconds=0.2),
        lambda drive: late.closed and drive.endings == [],
        refused="run_failed",
        also=lambda drive: (
            isinstance(drive.received[-1], RunFailed) and drive.received[-1].cause == "timeout"
        ),
    )


async def main() -> int:
    rounds = Rounds()
    await while_running(rounds)
    await with_odd_agents(rounds)
    await when_decided(rounds)
    print(rounds.summary())
    print(f"어긋남 {len(MISSED)}: {MISSED}")
    return rounds.exit_code() or (1 if MISSED else 0)


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
