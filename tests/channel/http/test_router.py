"""HTTP 채널. `create_app()` 이 만든 앱에 실행을 일으켜 그 이벤트 스트림과 트레이스를 본다.

주 이음매는 관리 API 와 같다 — 가짜 포트를 주입하고 httpx `ASGITransport` 로 민다. 다른 점은 둘이다.
채널의 실행은 앱의 수명이 소유하므로 **테스트가 앱의 수명을 연다**(`ASGITransport` 는 lifespan 을
보내지 않는다). 그 수명은 anyio 태스크 그룹이라 픽스처가 아니라 테스트 본문의 `async with` 로
연다 — 픽스처의 setup 과 teardown 은 다른 태스크다(`.claude/rules/tests.md`).

둘째 구동자는 같은 앱을 `app(scope, receive, send)` 로 직접 부른다. 스트림의 수명 넷(조각별 전달,
끊겨도 끝까지, 느린 수신자, 서버가 멈추면 결말 없음)에만 쓴다(`.claude/rules/http.md`). 가짜 모델이
테스트가 풀어 줄 때까지 기다려서 실행의 진행을 테스트가 쥔다.

가짜 포트는 상속하지 않고 시그니처로 만족하며 `_app` 의 인자 타입이 포트 적합성을 검증한다.
네트워크도 디스크도 타지 않는다. 가짜 트레이스는 JSONL 어댑터와 같은 직렬화로 줄을 들고 있고
어댑터가 실제로 그렇게 쓴다는 것은 `tests/adapters/test_jsonl.py` 가 잰다.
"""

import asyncio
import contextlib
import io
import json
import time
from collections.abc import AsyncGenerator, AsyncIterator, Callable, Iterator, Mapping, Sequence
from contextlib import AbstractAsyncContextManager, asynccontextmanager, suppress
from datetime import UTC, datetime, timedelta

import anyio
import fastapi.routing
import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient, Response
from langchain_core.messages import AIMessage
from langchain_core.messages.tool import ToolCall as LangchainToolCall
from starlette.types import Message, Scope
from tests.fake_accounts import UnusedAccounts, operator_cookie
from tests.fake_backups import BACKUP_INPUTS, UnusedBackups
from tests.fake_chat_model import FakeChatModel, Gate, GatedModel, Reply
from tests.fake_checks import UnusedToolChecks
from tests.fake_database import FakeDatabase
from tests.fake_evaluations import UnusedEvaluations, UnusedEvaluationTraces, UnusedWorkerLock
from tests.fake_models import DEFAULT_MODEL, FakeModels, model_manifest
from tests.fake_schedules import FakeSchedules

from agent_os.channel.http.runs import BACKLOG_FRAMES, Backlog
from agent_os.core.ports import (
    ChatModel,
    Clock,
    ConversationRow,
    Cursor,
    ManifestRow,
    ModelSource,
    PluginError,
    PluginKey,
    PluginSource,
    Rule,
    Rules,
    RuleSet,
    RunRow,
    RunStatus,
    RunSummary,
    ToolConnection,
    ToolResult,
    ToolSource,
    ToolSpec,
    Trace,
    TraceSchemaVersion,
    TraceStore,
    UnknownEvent,
    WriteOutcome,
    run_status,
)
from agent_os.core.run import NoLoginCheck, run
from agent_os.http.errors import INTERNAL_MESSAGE
from agent_os.http.login_tokens import LoginDurations
from agent_os.http.sites import Sites
from agent_os.sdk import (
    RUN_ID_PATTERN,
    AgentContext,
    AgentName,
    BaseAgent,
    Event,
    Json,
    McpServer,
    PluginKind,
    PluginManifest,
    PluginName,
    Principal,
    RunFailed,
    RunFinished,
    RunId,
    RunPaused,
    RunStarted,
    Skill,
    ToolCalled,
    parse_manifest,
)
from agent_os.server import create_app

# 운영자 로그인을 흉내 낸 쿠키 머리. 관리자 단계라 관리 API와 운영자 채널의 권한 다섯을 모두 가진다.
OPERATOR = operator_cookie()
PRINCIPAL = Principal("alice")
T0 = datetime(2026, 9, 26, 12, 0, tzinfo=UTC)
# 가짜 연결이 도구를 낸 서버로 적는 이름. core 시험의 가짜와 같은 규약이다.
DEFAULT_SERVER = PluginName("fake")

# 실행 한 번이 트레이스에 남기는 결말. 스트림이 이것 가운데 하나를 보낸 뒤 닫힌다.
TERMINAL = frozenset({"run_finished", "run_failed", "run_paused"})

# 받는 쪽을 막아 둔 사이에 실행이 내는 이벤트 수. FastAPI 와 미들웨어 사이의 버퍼보다 훨씬 커서,
# 크기가 제한된 큐에 기다리며 넣는 구현이면 실행이 그 큐 앞에서 멈춘다. 백로그 상한보다는 작아
# 받는 쪽은 결국 전부 받는다.
BURST = 100
# 백로그 상한을 넘기는 이벤트 수(end-user-channel 티켓 02).
FLOOD = BACKLOG_FRAMES + 100

# 실행 타임아웃(초)과 그것이 끊은 실행의 메시지. 걸리는 사례는 이만큼 실제로 기다린다.
TIMEOUT = 0.05
TIMED_OUT = "실행이 0.05초 안에 끝나지 않았다"
# 타임아웃이 끊지 않으면 늦은 도구가 돌아오는 시각. `TIMEOUT` 보다 한참 뒤다.
LATE = 1.0


def _toml_list(names: Sequence[str]) -> str:
    return "[" + ", ".join(f'"{name}"' for name in names) + "]"


def _agent(
    name: str, mcp: Sequence[str] = (), requires_approval: Sequence[str] = ()
) -> PluginManifest:
    return parse_manifest(
        f'schema_version = "1"\nkind = "agent"\nname = "{name}"\nversion = "0.1.0"\n'
        f'entrypoint = "agent:Agent"\nmcp = {_toml_list(mcp)}\n'
        f"requires_approval = {_toml_list(requires_approval)}\n"
    )


def _mcp(name: str, secret_args: Mapping[str, Sequence[str]] | None = None) -> PluginManifest:
    table = "".join(f"{tool} = {_toml_list(args)}\n" for tool, args in (secret_args or {}).items())
    return parse_manifest(
        f'schema_version = "1"\nkind = "mcp"\nname = "{name}"\nversion = "0.1.0"\n'
        '[server]\ncommand = "fake-server"\n'
        + (f"\n[server.secret_args]\n{table}" if table else "")
    )


class EchoAgent:
    """모델도 도구도 쓰지 않는다. 요청을 되울리고 끝낸다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output=f"echo:{request}")


class AskingAgent:
    """모델에게 한 번 묻고 그 답으로 끝낸다. 모델이 조용한 동안이 곧 실행이 조용한 동안이다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output=await ctx.llm(request))


class ChattyAgent:
    """모델의 답을 받은 뒤 이벤트를 한꺼번에 많이 낸다. 느린 수신자 앞에서 쌓일 것을 만든다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        answer = await ctx.llm(request)
        for index in range(BURST):
            yield ToolCalled(run_id=ctx.run_id, ts=ctx.now(), tool=f"note-{index}", ok=True)
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output=answer)


class FloodingAgent:
    """모델의 답을 받은 뒤 백로그 상한보다 많은 이벤트를 쉬지 않고 내고, 모델에게 한 번 더 물은 뒤
    끝낸다. 막힌 받는 쪽을 넘치게 하고, 둘째 물음이 넘친 뒤에도 실행이 돌고 있는 동안을 만든다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        answer = await ctx.llm(request)
        for index in range(FLOOD):
            yield ToolCalled(run_id=ctx.run_id, ts=ctx.now(), tool=f"note-{index}", ok=True)
        await ctx.llm(request)
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output=answer)


class ToolAgent:
    """모델을 거치지 않고 add 를 직접 부른다. 매니페스트가 그것을 승인 대상으로 두면 멈춘다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        total = await ctx.tool("add", a=2, b=3)
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output=total)


class SpeakingAgent:
    """사람에게 보여 줄 답을 표시해 받고 그 답으로 끝낸다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        answer = await ctx.llm(request, audience="user")
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output=answer)


class ConfirmingAgent:
    """add 를 직접 부른 뒤 글을 써 보이고 끝낸다. 매니페스트가 add 를 승인 대상으로 두면 결정 뒤에
    글을 쓴다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        await ctx.tool("add", a=2, b=3)
        answer = await ctx.llm(request, audience="user")
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output=answer)


# 등록된 것 전부. 이름이 곧 테스트가 부르는 에이전트다. 모델이 도구를 고르는 둘은 AskingAgent 다 —
# `gated-asking` 은 add 에서, `careful` 은 login 에서 멈춘다.
ECHO = _agent("echo")
ASKING = _agent("asking")
CHATTY = _agent("chatty")
FLOODING = _agent("flooding")
ADDING = _agent("adding", mcp=["calc-server"])
GATED = _agent("gated", mcp=["calc-server"], requires_approval=["add"])
GATED_ASKING = _agent("gated-asking", mcp=["calc-server"], requires_approval=["add"])
CAREFUL = _agent("careful", mcp=["calc-server"], requires_approval=["login"])
GHOSTLY = _agent("ghostly", mcp=["ghost"])
LEAKY = _agent("leaky", mcp=["secret-server"], requires_approval=["login"])
UNLOADABLE = _agent("unloadable")
SPEAKING = _agent("speaking")
CONFIRMING = _agent("confirming", mcp=["calc-server"], requires_approval=["add"])
CALC_SERVER = _mcp("calc-server")
SECRET_SERVER = _mcp("secret-server", {"login": ["password"]})
AGENTS: Mapping[str, BaseAgent] = {
    "echo": EchoAgent(),
    "asking": AskingAgent(),
    "chatty": ChattyAgent(),
    "flooding": FloodingAgent(),
    "adding": ToolAgent(),
    "gated": ToolAgent(),
    "gated-asking": AskingAgent(),
    "careful": AskingAgent(),
    "ghostly": EchoAgent(),
    "leaky": EchoAgent(),
    "speaking": SpeakingAgent(),
    "confirming": ConfirmingAgent(),
}
# 매니페스트로 읽히지 않는 에이전트와 진입점을 불러올 수 없는 에이전트. 문구가 곧 봉투의 message 다.
UNREADABLE_REASON = "매니페스트를 읽을 수 없다: plugins/agents/broken/plugin.toml"
UNLOADABLE_REASON = (
    "진입점을 불러올 수 없다: plugins/agents/unloadable/agent.py: No module named 'nope'"
)


class FakePlugins:
    """이름별 매니페스트와 에이전트와 꺼진 집합. 부른 횟수를 세어 검증이 포트보다 먼저 끝나는지
    본다.

    읽을 수 없는 매니페스트와 불러올 수 없는 진입점은 어댑터처럼 PluginError 로 답한다. 켜짐 쓰기는
    어댑터처럼 부재를 값으로 말하고 꺼진 집합에 반영한다. 관리 라우터와 채널이 이 포트 하나를 함께
    받으므로, 관리로 끈 것을 채널이 거부하는 흐름을 이 이음매에서 잰다.
    """

    def __init__(self) -> None:
        manifests = (
            *(ECHO, ASKING, CHATTY, FLOODING, ADDING, GATED, GATED_ASKING, CAREFUL),
            *(GHOSTLY, LEAKY, UNLOADABLE, SPEAKING, CONFIRMING),
        )
        self._manifests = {(m.kind, m.name): m for m in (*manifests, CALC_SERVER, SECRET_SERVER)}
        self.disabled: frozenset[PluginKey] = frozenset()
        self.corrupt_rules: str | None = None
        self.calls = 0

    def read_manifest(self, kind: PluginKind, name: PluginName) -> PluginManifest | None:
        self.calls += 1
        if kind is PluginKind.AGENT and name == "broken":
            raise PluginError(UNREADABLE_REASON)
        if kind is PluginKind.MODEL:
            return model_manifest(name) if name == DEFAULT_MODEL else None
        return self._manifests.get((kind, name))

    def list_manifests(self, kind: PluginKind) -> Sequence[ManifestRow]:
        self.calls += 1
        return tuple(m for (k, _), m in self._manifests.items() if k is kind)

    def load_agent(self, manifest: PluginManifest) -> BaseAgent:
        self.calls += 1
        if manifest.name == "unloadable":
            raise PluginError(UNLOADABLE_REASON)
        return AGENTS[manifest.name]

    def read_skill(self, name: PluginName) -> Skill | None:
        self.calls += 1
        return None

    def read_disabled(self) -> frozenset[PluginKey]:
        self.calls += 1
        return self.disabled

    require_login: frozenset[Rule] = frozenset()

    def read_rules(self) -> Rules:
        """공통 표의 allow 가 자기 서버 전부와 기본 서버를 연다. 에이전트 표는 두지 않는다."""
        self.calls += 1
        if self.corrupt_rules is not None:
            raise PluginError(self.corrupt_rules)
        opened = (PluginName("calc-server"), PluginName("secret-server"), DEFAULT_SERVER)
        allow = frozenset(Rule(server=name, tool=None) for name in opened)
        return Rules(common=RuleSet(allow=allow, require_login=self.require_login))

    def write_enabled(self, kind: PluginKind, name: PluginName, *, enabled: bool) -> WriteOutcome:
        self.calls += 1
        if (kind, name) not in self._manifests:
            return "absent"
        key = PluginKey(kind=kind, name=name)
        self.disabled = self.disabled - {key} if enabled else self.disabled | {key}
        return "applied"


class FakeTrace:
    """쓴 이벤트를 JSONL 어댑터와 같은 직렬화의 줄로 들고 읽기와 목록에 답한다.

    관리 API 가 같은 포트를 읽으므로 목록은 어댑터의 규칙대로 실행마다 요약 하나를 만든다. 상태는
    core 의 `run_status()` 로 파생한다. `broken_after` 번째 쓰기부터 실패하는 것은 디스크가 가득
    찬 것과 같다. `legacy` 의 실행은 형식 1 로 읽히고, `damaged` 의 실행은 마지막 줄 앞에 모르는
    종류의 줄이 낀 채로 읽힌다 — 마지막 이벤트는 그대로라 상태만 보면 멀쩡하다. 읽기를 세어 검증이
    포트보다 먼저 끝나는지 본다.

    `disk_seconds` 는 디스크에 한 번 닿는 데 드는 시간이다. 읽은 내용은 읽기를 시작한 순간의 것이고
    쓴 내용은 그 시간이 지난 뒤에 보인다. 읽기나 쓰기가 루프 밖(스레드)으로 나가면 그동안 다른
    요청이 같은 실행을 읽기 시작해 같은 옛 내용을 볼 수 있다. 0 이면 그 창이 스레드의 타이밍에 달려
    경합이 드러나다 말다 한다.
    """

    def __init__(
        self,
        *,
        broken_after: int | None = None,
        legacy: frozenset[RunId] = frozenset(),
        damaged: frozenset[RunId] = frozenset(),
        disk_seconds: float = 0.0,
    ) -> None:
        self.lines: list[str] = []
        self.reads: list[RunId] = []
        # 읽기 바로 뒤에 부를 것. 읽기와 다음 걸음 사이의 틈을 시험이 쥔다.
        self.on_read: Callable[[], None] | None = None
        self._events: list[Event] = []
        self._broken_after = broken_after
        self._legacy = legacy
        self._damaged = damaged
        self._disk_seconds = disk_seconds

    def write(self, event: Event) -> None:
        if self._broken_after is not None and len(self._events) >= self._broken_after:
            raise OSError("트레이스를 쓸 수 없다: 디스크가 가득 찼다")
        time.sleep(self._disk_seconds)
        self._events.append(event)
        self.lines.append(event.model_dump_json())

    def read(self, run_id: RunId) -> Trace | None:
        self.reads.append(run_id)
        events = self.events_of(run_id)
        time.sleep(self._disk_seconds)
        if self.on_read is not None:
            self.on_read()
        if not events:
            return None
        stored: tuple[Event | UnknownEvent, ...] = events
        if run_id in self._damaged:
            stored = (*events[:-1], UnknownEvent(raw='{"type": "from_the_future"}'), events[-1])
        version: TraceSchemaVersion = "1" if run_id in self._legacy else "3"
        return Trace(run_id=run_id, schema_version=version, events=stored)

    def list(
        self,
        *,
        status: RunStatus | None = None,
        limit: int | None = None,
        after: Cursor | None = None,
    ) -> Sequence[RunRow]:
        rows: list[RunRow] = []
        for run_id in dict.fromkeys(event.run_id for event in self._events):
            events = self.events_of(run_id)
            started = events[0]
            assert isinstance(started, RunStarted)
            summary = RunSummary(
                run_id=run_id,
                status=run_status(events[-1]),
                schema_version="3",
                started_at=started.ts,
                last_at=events[-1].ts,
                agent=started.agent,
                principal=started.principal,
            )
            if status is None or summary.status == status:
                rows.append(summary)
        return rows

    def list_conversations(
        self,
        *,
        status: RunStatus | None = None,
        limit: int | None = None,
        after: Cursor | None = None,
    ) -> Sequence[ConversationRow]:
        raise NotImplementedError("채널은 대화 목록을 읽지 않는다")

    def events_of(self, run_id: RunId) -> tuple[Event, ...]:
        return tuple(event for event in self._events if event.run_id == run_id)

    def status(self, run_id: RunId) -> RunStatus | None:
        events = self.events_of(run_id)
        return run_status(events[-1]) if events else None


class FakeClock:
    def __init__(self) -> None:
        self._issued = 0
        self._ticks = 0

    def now(self) -> datetime:
        self._ticks += 1
        return T0 + timedelta(seconds=self._ticks)

    def new_run_id(self) -> RunId:
        self._issued += 1
        return RunId(f"run-{self._issued}")


class FakeConnection:
    """붙은 서버가 있으면 add 와 login 을 준다. 실제 어댑터처럼 서버가 없으면 도구도 없다."""

    def __init__(self, servers: Mapping[PluginName, McpServer]) -> None:
        self._servers = servers
        self.calls: list[tuple[str, Mapping[str, Json]]] = []

    def tools(self) -> Sequence[ToolSpec]:
        if not self._servers:
            return []
        schema: Mapping[str, Json] = {"type": "object", "properties": {"a": {}, "b": {}}}
        login: Mapping[str, Json] = {"type": "object", "properties": {"password": {}}}
        return [
            ToolSpec(name="add", server=DEFAULT_SERVER, description="더한다", input_schema=schema),
            ToolSpec(name="login", server=DEFAULT_SERVER, description="로그인", input_schema=login),
        ]

    async def call(self, name: str, args: Mapping[str, Json]) -> ToolResult:
        self.calls.append((name, args))
        return ToolResult(ok=True, content="5")


class StuckConnection(FakeConnection):
    """도구 호출이 `LATE` 뒤에야 돌아온다. 실행 타임아웃이 그 호출을 끊는 것을 본다."""

    async def call(self, name: str, args: Mapping[str, Json]) -> ToolResult:
        self.calls.append((name, args))
        await anyio.sleep(LATE)
        return ToolResult(ok=True, content="5")


class ScopedTools(UnusedToolChecks):
    """MCP 어댑터처럼 연결을 anyio 취소 범위 안에서 연다.

    취소 범위는 들어간 태스크와 다른 태스크에서 닫으면 RuntimeError 를 낸다. 그러면 실행은
    run_finished 가 아니라 run_failed 로 끝난다. 연결은 붙을 때마다 `connection` 으로 새로 만든다.
    """

    def __init__(
        self,
        *,
        connection: Callable[[Mapping[PluginName, McpServer]], FakeConnection] = FakeConnection,
    ) -> None:
        self.connections: list[FakeConnection] = []
        self.closed = False
        self._connection = connection

    @property
    def calls(self) -> list[tuple[str, Mapping[str, Json]]]:
        """연 연결들에서 불린 도구 전부."""
        return [call for connection in self.connections for call in connection.calls]

    @asynccontextmanager
    async def connect(
        self, servers: Mapping[PluginName, McpServer]
    ) -> AsyncGenerator[ToolConnection]:
        connection = self._connection(servers)
        self.connections.append(connection)
        with anyio.CancelScope():
            yield connection
        self.closed = True


class BrokenTools(UnusedToolChecks):
    """MCP 서버 기동 실패."""

    @asynccontextmanager
    async def connect(
        self, servers: Mapping[PluginName, McpServer]
    ) -> AsyncGenerator[ToolConnection]:
        raise ConnectionError("server did not start")
        yield FakeConnection(servers)


def _gated_model(answer: str = "4", *, answers: int = 1) -> GatedModel:
    """문이 열리면 같은 답을 `answers` 번 한다."""
    return GatedModel(
        messages=iter([AIMessage(content=answer)] * answers),
        gate=asyncio.Event(),
        waiting=asyncio.Event(),
    )


def _tool_request(*calls: tuple[str, Mapping[str, Json]]) -> AIMessage:
    """모델이 한 턴에 낸 도구 호출들."""
    requested = [
        LangchainToolCall(name=name, args=dict(args), id=f"c{index}")
        for index, (name, args) in enumerate(calls, start=1)
    ]
    return AIMessage(content="", tool_calls=requested)


def _tool_calling_model(*replies: AIMessage) -> FakeChatModel:
    return FakeChatModel(messages=iter(replies))


def _failing_replies() -> Iterator[AIMessage | str]:
    raise RuntimeError("API down")
    yield AIMessage(content="unreachable")


def _app(
    *,
    plugins: PluginSource | None = None,
    trace: TraceStore | None = None,
    model: ChatModel | None = None,
    models: ModelSource | None = None,
    default_model: PluginName = DEFAULT_MODEL,
    tools: ToolSource | None = None,
    clock: Clock | None = None,
    stderr: io.StringIO | None = None,
    run_timeout_seconds: float | None = None,
) -> FastAPI:
    """채널이 붙은 앱 하나. 인자 타입이 가짜의 포트 적합성을 검증하는 자리다.

    `model` 은 어느 매니페스트로 불러도 그 모델을 돌려주는 모델 소스로 감싸 넘긴다. 모델 소스를
    직접 보려는 시험은 `models` 를 준다.
    """
    return create_app(
        plugins=plugins or FakePlugins(),
        trace=trace or FakeTrace(),
        models=models or FakeModels(model or FakeChatModel(messages=iter(()))),
        default_model=default_model,
        tools=tools or ScopedTools(),
        clock=clock or FakeClock(),
        principal=PRINCIPAL,
        sites=Sites(),
        run_timeout_seconds=run_timeout_seconds,
        end_user_concurrent_runs=None,
        stderr=stderr or io.StringIO(),
        database=FakeDatabase(),
        accounts=UnusedAccounts(),
        login_durations=LoginDurations(),
        backups=UnusedBackups(),
        backup_inputs=BACKUP_INPUTS,
        schedules=FakeSchedules(),
        evaluations=UnusedEvaluations(),
        worker_lock=UnusedWorkerLock(),
        evaluation_traces=UnusedEvaluationTraces(),
        sleep=anyio.sleep,
    )


def _lifespan(app: FastAPI) -> AbstractAsyncContextManager[object]:
    """앱의 수명. 서버가 뜰 때 열고 멈출 때 닫는 그것이다."""
    return app.router.lifespan_context(app)


@asynccontextmanager
async def _serving(app: FastAPI) -> AsyncGenerator[AsyncClient]:
    """앱의 수명을 연 채로 민다. 테스트 본문에서 `async with` 로 쓴다."""
    transport = ASGITransport(app=app)
    async with (
        _lifespan(app),
        AsyncClient(transport=transport, base_url="http://channel.test") as c,
    ):
        yield c


def _blocks(text: str) -> list[str]:
    """스트림을 빈 줄로 가른 덩어리들. 주석(keepalive)도 한 덩어리다."""
    return [block for block in text.split("\n\n") if block]


def _numbered(text: str) -> list[tuple[int | None, str]]:
    """프레임마다 `id` 와 `data`. 이벤트의 프레임은 `data:` 한 줄과 `id:` 한 줄뿐이고, 조각 메시지
    (`writing`)의 프레임은 `data:` 한 줄뿐이라 `id` 가 없음(`None`)이다. 다른 줄이 끼거나 둘이
    뒤바뀌면 실패한다. keepalive 주석은 프레임이 아니라 건너뛴다. `id` 와 `data` 의 순서는
    FastAPI 가 정한다."""
    frames: list[tuple[int | None, str]] = []
    for block in _blocks(text):
        if block.startswith(":"):
            continue
        fields = dict(line.split(": ", 1) for line in block.split("\n"))
        writing = json.loads(fields["data"])["type"] == "writing"
        assert set(fields) == ({"data"} if writing else {"data", "id"}), (
            f"이벤트는 data 와 id, 조각은 data 뿐이어야 한다: {block}"
        )
        frames.append((None if writing else int(fields["id"]), fields["data"]))
    return frames


def _frames(text: str) -> list[str]:
    """프레임마다의 data 값."""
    return [data for _, data in _numbered(text)]


def _ids(frames: Sequence[tuple[int | None, str]]) -> list[tuple[int | None, str]]:
    """프레임마다 (`id`, 종류)."""
    return [(index, str(json.loads(data)["type"])) for index, data in frames]


def _types(frames: Sequence[str]) -> list[str]:
    return [str(json.loads(frame)["type"]) for frame in frames]


def _start(agent: str, request: str = "2+3?") -> dict[str, str]:
    return {"agent": agent, "request": request}


async def _until(condition: Callable[[], bool], *, within: float = 5.0) -> None:
    """조건이 설 때까지 이벤트 루프를 돌린다. 서지 않으면 시간 초과로 실패한다."""
    async with asyncio.timeout(within):
        while not condition():
            await asyncio.sleep(0.001)


# 스트림 — 실행을 일으켜 그 이벤트를 생기는 대로 받는다


async def test_실행을_일으키면_스트림이_트레이스와_같은_줄을_같은_순서로_싣는다() -> None:
    """프레임 하나가 트레이스 한 줄과 **문자열로** 같다(스토리 4·16). 파싱한 뒤 비교하면 두 직렬화
    (트레이스는 이벤트 하나, 스트림은 유니온)가 어긋나는 날을 놓친다."""
    trace = FakeTrace()
    app = _app(trace=trace)

    async with _serving(app) as client:
        response = await client.post("/runs", json=_start("echo"), headers=OPERATOR)

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    frames = _frames(response.text)
    assert frames == trace.lines
    assert _types(frames) == ["run_started", "run_finished"]
    assert json.loads(frames[-1])["output"] == "echo:2+3?"


async def test_이벤트의_프레임은_data_와_id_두_줄이고_id_는_트레이스의_자리다() -> None:
    """종류는 JSON 의 `type` 한 곳에서 읽는다(스토리 5). `id` 는 그 이벤트가 트레이스에서 서는 자리
    (0부터)라, 받는 쪽은 그 수를 `Last-Event-ID` 로 보내 이어 받는다. `event:`·`retry:` 는 싣지
    않는다(`_numbered`)."""
    trace = FakeTrace()
    async with _serving(_app(trace=trace)) as client:
        response = await client.post("/runs", json=_start("echo"), headers=OPERATOR)

    frames = _numbered(response.text)
    assert [index for index, _ in frames] == list(range(len(trace.lines)))
    assert [data for _, data in frames] == trace.lines


async def test_실행의_주체는_앱이_받은_것이고_스트림의_첫_이벤트가_실행_식별자를_든다() -> None:
    """주체는 본문에서 받지 않는다(ADR 0015). 첫 이벤트에서 얻은 식별자가 승인과 관리 API 의
    열쇠다(스토리 7)."""
    async with _serving(_app()) as client:
        response = await client.post("/runs", json=_start("echo"), headers=OPERATOR)

    first = json.loads(_frames(response.text)[0])
    assert first["type"] == "run_started"
    assert first["principal"] == PRINCIPAL
    assert first["agent"] == "echo"
    assert first["run_id"] == "run-1"


async def test_승인_대상에서_멈춘_실행의_스트림은_run_paused_로_끝나고_도구와_인자를_든다() -> None:
    """시작한 쪽은 무엇을 승인해 달라는지 스트림의 마지막 이벤트에서 본다(스토리 25)."""
    tools = ScopedTools()
    trace = FakeTrace()
    app = _app(trace=trace, tools=tools)

    async with _serving(app) as client:
        response = await client.post("/runs", json=_start("gated"), headers=OPERATOR)

    frames = _frames(response.text)
    assert frames == trace.lines
    paused = json.loads(frames[-1])
    assert paused["type"] == "run_paused"
    assert paused["tool"] == "add"
    assert paused["args"] == {"a": 2, "b": 3}
    assert tools.calls == []


async def test_응답에_추적_식별자와_버퍼링을_막는_헤더가_있다() -> None:
    """스트림이 이상했던 요청을 서버 기록과 잇고(스토리 14), 중간 장치가 모았다 보내지 않는다
    (스토리 20)."""
    async with _serving(_app()) as client:
        response = await client.post("/runs", json=_start("echo"), headers=OPERATOR)

    assert response.headers["X-Request-Id"]
    assert response.headers["Cache-Control"] == "no-cache"
    assert response.headers["X-Accel-Buffering"] == "no"


async def test_모델이_조용한_동안_keepalive_주석이_나간다(monkeypatch: pytest.MonkeyPatch) -> None:
    """중간 프록시가 유휴 연결을 자른다(스토리 19). 첫 이벤트를 기다리는 방식이 FastAPI 의 SSE
    경로를 벗어나면 keepalive 를 잃는데, 이 테스트가 그 자리를 닫는다. 간격을 줄여 잰다.

    침묵 0.2초는 모델이 기다리기 시작한 뒤부터 센다. 전에는 서버를 띄우기 전에 0.2초 타이머를 걸어,
    수집이 늘어 GC(어림 0.15초)가 그 창에 떨어지면 무관한 변경에도 빨강이었다(손으로 봤다, 일지
    2026-10-05-05). 지금 테스트가 같은 지연을 견디는 것은
    `.scratch/harness/probes/worktree_guards_mutations.toml` 의 기동 지연 변이가 잰다."""
    monkeypatch.setattr(fastapi.routing, "_PING_INTERVAL", 0.01)
    model = _gated_model()

    async def open_after_silence() -> None:
        await model.waiting.wait()
        await asyncio.sleep(0.2)
        model.gate.set()

    opener = asyncio.create_task(open_after_silence())
    try:
        async with _serving(_app(model=model)) as client:
            response = await client.post("/runs", json=_start("asking"), headers=OPERATOR)
    finally:
        opener.cancel()
        with suppress(asyncio.CancelledError):
            await opener

    blocks = _blocks(response.text)
    assert ": ping" in blocks
    assert _types(_frames(response.text)) == ["run_started", "llm_called", "run_finished"]


# 관리 화면의 중계(Next 의 rewrites)가 연결을 끊는 침묵의 길이. 프록시 타임아웃의 기본값이다
# (ADR 0019).
RELAY_SILENCE_LIMIT_SECONDS = 30


def test_keepalive_간격이_관리_화면_중계의_침묵_한도보다_짧다() -> None:
    """keepalive 와 중계의 한도는 짝이다. 간격이 한도를 넘으면 모델이 조용한 동안 관리 화면의 재개
    스트림이 끊긴다(ADR 0019, 스토리 67).

    바깥 행동만 재는 규칙의 예외다(web-admin 명세 "e2e"). 행동으로 재려면 기본 스위트에서 15초 넘게
    기다려야 해서 FastAPI 의 사적 이름을 읽는다. 위 테스트가 이미 같은 이름을 줄여 쓰므로 새로 느는
    결합은 없다. FastAPI 를 올리며 이름이 사라지면 두 테스트가 함께 깨지고, 그것이 다시 볼 신호다.
    """
    interval: object = vars(fastapi.routing)["_PING_INTERVAL"]

    assert isinstance(interval, int | float)
    assert interval < RELAY_SILENCE_LIMIT_SECONDS


@pytest.mark.parametrize(
    ("agent", "model", "tools", "message", "cause"),
    [
        (
            "adding",
            FakeChatModel(messages=iter(())),
            BrokenTools(),
            "server did not start",
            "tool_connection",
        ),
        (
            "asking",
            FakeChatModel(messages=_failing_replies()),
            ScopedTools(),
            "API down",
            "model_call",
        ),
    ],
    ids=["도구 연결 실패", "모델 실패"],
)
async def test_실행_안의_실패는_200_스트림_속_run_failed_다(
    agent: str, model: ChatModel, tools: ToolSource, message: str, cause: str
) -> None:
    """트레이스가 남는 실패와 남지 않는 실패가 CLI 와 같은 경계로 갈린다(스토리 9). 경계는 첫
    이벤트다. 프레임은 원문 이벤트라 런타임이 적은 실패 원인도 저절로 실린다(ADR 0031)."""
    trace = FakeTrace()
    app = _app(trace=trace, model=model, tools=tools)

    async with _serving(app) as client:
        response = await client.post("/runs", json=_start(agent), headers=OPERATOR)

    assert response.status_code == 200
    frames = _frames(response.text)
    assert _types(frames) == ["run_started", "run_failed"]
    failed = json.loads(frames[-1])
    assert message in failed["error"]
    assert failed["cause"] == cause
    assert frames == trace.lines


async def test_시작과_이어_가기와_결정은_앱이_받은_타임아웃으로_끊긴다() -> None:
    """`create_app` 이 받은 값을 운영자 채널의 세 경로가 core 에 넘긴다. 시작과 이어 가기는 모델이
    문 앞에서 영영 기다리고, 결정은 승인된 도구가 돌아오지 않는다. 셋 다 200 스트림 안의 run_failed
    이고 결말이 그 시간을 든다(ADR 0014 의 2026-10-05 이력)."""
    earlier = RunId("stored-2")
    trace = _stored(
        _stored_start(),
        _stored_pause(),
        RunStarted(
            run_id=earlier, ts=T0, agent=AgentName("asking"), request="2+3?", principal=PRINCIPAL
        ),
        RunFinished(run_id=earlier, ts=T0, output="5"),
    )
    tools = ScopedTools(connection=StuckConnection)
    app = _app(trace=trace, model=_gated_model(), tools=tools, run_timeout_seconds=TIMEOUT)

    async with _serving(app) as client, asyncio.timeout(5):
        started = await client.post("/runs", json=_start("asking"), headers=OPERATOR)
        continued = await _continue(client, earlier, _start("asking"))
        decided = await _decide(client, STORED, APPROVE)

    assert _types(_frames(started.text)) == ["run_started", "run_failed"]
    assert _types(_frames(continued.text)) == ["run_started", "run_failed"]
    assert _types(_frames(decided.text)) == ["approval_granted", "run_resumed", "run_failed"]
    for response in (started, continued, decided):
        assert json.loads(_frames(response.text)[-1])["error"] == TIMED_OUT
    assert tools.calls == [("add", ADD_2_3)]


async def test_채널에서_일으킨_실행이_같은_앱의_관리_API_목록과_상세에_바로_보인다() -> None:
    """두 면이 트레이스 포트 하나를 함께 쓴다(스토리 49). 떠난 쪽이 나머지를 보는 자리가 이것이다
    (스토리 17)."""
    async with _serving(_app()) as client:
        streamed = await client.post("/runs", json=_start("echo"), headers=OPERATOR)
        run_id = json.loads(_frames(streamed.text)[0])["run_id"]
        listed = await client.get("/traces", headers=OPERATOR)
        detail = await client.get(f"/traces/{run_id}", headers=OPERATOR)

    assert [(row["run_id"], row["status"]) for row in listed.json()["runs"]] == [
        (run_id, "finished")
    ]
    assert detail.json()["events"] == [json.loads(frame) for frame in _frames(streamed.text)]


# 실행 전 실패 — 응답은 첫 이벤트를 받은 뒤에 시작한다


async def test_없는_에이전트는_404_봉투이고_트레이스가_생기지_않는다() -> None:
    """내 오타와 서버 고장이 갈린다(스토리 10). 200 으로 시작한 뒤 끊긴 스트림이 아니다."""
    trace = FakeTrace()

    async with _serving(_app(trace=trace)) as client:
        response = await client.post("/runs", json=_start("nobody"), headers=OPERATOR)

    assert response.status_code == 404
    body = response.json()
    assert body["code"] == "not_found"
    assert "nobody" in body["message"]
    assert body["request_id"] == response.headers["X-Request-Id"]
    assert trace.lines == []


async def _pre_run_error(agent: str) -> PluginError:
    """core 가 그 에이전트에 대해 실행 전에 던지는 것. 봉투의 문구를 대조할 기준이다."""
    events = run(
        AgentName(agent),
        "2+3?",
        PRINCIPAL,
        login=NoLoginCheck(),
        plugins=FakePlugins(),
        default_model=DEFAULT_MODEL,
        models=FakeModels(FakeChatModel(messages=iter(()))),
        tools=ScopedTools(),
        trace=FakeTrace(),
        clock=FakeClock(),
    )
    with pytest.raises(PluginError) as caught:
        await anext(events)
    return caught.value


@pytest.mark.parametrize(
    "agent",
    ["broken", "ghostly", "leaky", "unloadable"],
    ids=["깨진 매니페스트", "없는 mcp", "마스킹과 승인이 겹침", "진입점 import 실패"],
)
async def test_실행_전_구성_오류는_500_봉투이고_message_가_그_PluginError_의_문구다(
    agent: str,
) -> None:
    """상태 코드만 보면 제너레이터 안에서 첫 yield 전에 던지는 구현도 초록이다. 그 예외는 예외
    그룹으로 감싸져 표의 마지막 갈래(고정 문구)로 간다(명세 검토의 프로브). 4xx 면 운영자에게
    알리지 않는다(스토리 11)."""
    expected = await _pre_run_error(agent)
    trace = FakeTrace()

    async with _serving(_app(trace=trace)) as client:
        response = await client.post("/runs", json=_start(agent), headers=OPERATOR)

    assert response.status_code == 500
    body = response.json()
    assert body["code"] == "internal_error"
    assert body["message"] == str(expected)
    assert body["message"] != INTERNAL_MESSAGE
    assert trace.lines == []


async def test_깨진_규칙_파일은_500_봉투이고_message_가_그_PluginError_의_원문이다() -> None:
    """운영자 채널은 구성 오류의 원문을 본다. 실행 식별자가 생기기 전이라 트레이스가 없다."""
    plugins = FakePlugins()
    plugins.corrupt_rules = "운영자 파일이 깨졌다: rules.toml\n표 [common] 의 칸 deny"
    trace = FakeTrace()

    async with _serving(_app(plugins=plugins, trace=trace)) as client:
        response = await client.post("/runs", json=_start("echo"), headers=OPERATOR)

    assert response.status_code == 500
    assert response.json()["code"] == "internal_error"
    assert response.json()["message"] == plugins.corrupt_rules
    assert trace.lines == []


# 본문 — 원격 입력이 파일 경로로 조립되기 전에 끝난다


# 플러그인 루트를 벗어나려는 이름과 패턴을 어기는 이름. `plugins/agents/{agent}/plugin.toml` 로
# 조립되므로 하나라도 포트에 닿으면 루트 밖을 읽는다. 본문이라 퍼센트 인코딩 없이 그대로 싣는다.
ESCAPING_AGENTS = (
    "..",
    "../../etc",
    "..\\..\\secret",
    "/etc/passwd",
    "C:\\Windows",
    "C:/Windows",
    "calc\n",
    "\ncalc",
    "Calc",
    "",
)


async def test_패턴을_어기는_에이전트_이름은_422이고_플러그인_포트가_불리지_않는다() -> None:
    """관리의 `{name}` 과 같은 규칙이고 같은 이유다(스토리 56). 404 와 500 이 갈리는 것 자체가 임의
    경로의 파일 존재를 알려 주는 오라클이다."""
    plugins = FakePlugins()

    async with _serving(_app(plugins=plugins)) as client:
        for agent in ESCAPING_AGENTS:
            response = await client.post("/runs", json=_start(agent), headers=OPERATOR)

            assert response.status_code == 422, agent
            fields = [violation["field"] for violation in response.json()["violations"]]
            assert fields == ["body.agent"], agent
    assert plugins.calls == 0


@pytest.mark.parametrize(
    ("body", "field"),
    [
        ({"request": "2+3?"}, "body.agent"),
        ({"agent": "echo"}, "body.request"),
        ({"agent": "echo", "request": 42}, "body.request"),
    ],
    ids=["에이전트 없음", "요청 없음", "요청이 문자열이 아님"],
)
async def test_필드가_빠지거나_모양이_틀리면_422이고_violations_가_그_필드를_가리킨다(
    body: Mapping[str, Json], field: str
) -> None:
    """어느 필드가 왜 틀렸는지 받는다(스토리 12)."""
    plugins = FakePlugins()

    async with _serving(_app(plugins=plugins)) as client:
        response = await client.post("/runs", json=body, headers=OPERATOR)

    assert response.status_code == 422
    assert response.json()["code"] == "invalid_request"
    assert [violation["field"] for violation in response.json()["violations"]] == [field]
    assert plugins.calls == 0


@pytest.mark.parametrize("extra", ["principal", "approver", "model"])
async def test_주체_승인자_모델을_본문에_실으면_무시하지_않고_422다(extra: str) -> None:
    """보낸 쪽이 자기 값이 쓰였다고 믿게 두지 않는다(ADR 0015, 스토리 23·45)."""
    plugins = FakePlugins()

    async with _serving(_app(plugins=plugins)) as client:
        response = await client.post(
            "/runs", json={**_start("echo"), extra: "mallory"}, headers=OPERATOR
        )

    assert response.status_code == 422
    assert [violation["field"] for violation in response.json()["violations"]] == [f"body.{extra}"]
    assert plugins.calls == 0


async def test_요청은_문자열이면_되고_그대로_실행에_실린다() -> None:
    """CLI 가 받는 것과 같다. 여러 줄도 빈 문자열도 요청이다."""
    async with _serving(_app()) as client:
        for request in ("여러\n줄의 요청", ""):
            response = await client.post("/runs", json=_start("echo", request), headers=OPERATOR)

            first = json.loads(_frames(response.text)[0])
            assert first["request"] == request, request


async def test_422의_서버_기록은_위치와_문구만_싣고_입력값을_싣지_않는다() -> None:
    """채널의 본문은 사람이 쓴 요청 문자열이다(원칙 V). 공용 층의 규칙이라 관리 API 에도 함께
    걸린다."""
    stderr = io.StringIO()

    async with _serving(_app(stderr=stderr)) as client:
        await client.post(
            "/runs",
            json={"agent": "../XYZZY-agent", "request": "PLUGH-request", "principal": "FROB-who"},
            headers=OPERATOR,
        )

    logged = stderr.getvalue()
    assert "body.agent" in logged
    assert "body.principal" in logged
    for value in ("XYZZY", "PLUGH", "FROB"):
        assert value not in logged, value


# 승인 — 멈춘 실행에 결정을 내고 재개된 실행의 스트림을 받는다


def _approve(pause_index: int) -> Mapping[str, Json]:
    """결정이 답하는 일시정지의 자리(트레이스 상세 `events` 의 인덱스)를 든 승인."""
    return {"decision": "approve", "pause_index": pause_index}


# `gated` 와 아래 `STORED` 는 시작(0) 바로 뒤가 일시정지(1)다. 자리가 다른 실행은 `_approve` 로
# 적는다.
APPROVE = _approve(1)
DENY: Mapping[str, Json] = {"decision": "deny", "reason": "너무 크다", "pause_index": 1}

# 채널을 지나지 않고 트레이스에 직접 둔 실행. 식별자가 `FakeClock` 이 내는 것과 겹치지 않는다.
STORED = RunId("stored-1")
NO_RUNS: frozenset[RunId] = frozenset()
ADD_2_3: Mapping[str, Json] = {"a": 2, "b": 3}


def _stored_start(agent: str = "gated") -> RunStarted:
    return RunStarted(
        run_id=STORED, ts=T0, agent=AgentName(agent), request="2+3?", principal=PRINCIPAL
    )


def _stored_pause(args: Mapping[str, Json] = ADD_2_3) -> RunPaused:
    return RunPaused(run_id=STORED, ts=T0, tool="add", args=args)


def _stored(*events: Event, into: FakeTrace | None = None) -> FakeTrace:
    """그 이벤트들이 이미 쓰인 트레이스. 앱을 세우기 전에 채운다."""
    trace = into or FakeTrace()
    for event in events:
        trace.write(event)
    return trace


async def _decide(client: AsyncClient, run_id: str, decision: Mapping[str, Json]) -> Response:
    return await client.post(f"/runs/{run_id}/approval", json=decision, headers=OPERATOR)


async def test_승인의_스트림은_결정에서_시작해_결말로_끝나고_승인자는_앱의_주체다() -> None:
    """재개 스트림의 첫 이벤트가 내 결정이다(스토리 29·30). 프레임은 트레이스의 새 줄과 문자열로
    같다. 승인자는 본문이 아니라 `create_app` 에 넘긴 주체다(ADR 0015)."""
    tools = ScopedTools()
    trace = FakeTrace()
    app = _app(trace=trace, tools=tools)

    async with _serving(app) as client:
        started = await client.post("/runs", json=_start("gated"), headers=OPERATOR)
        before = len(trace.lines)
        response = await _decide(client, "run-1", APPROVE)

    assert _types(_frames(started.text))[-1] == "run_paused"
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    frames = _frames(response.text)
    assert frames == trace.lines[before:]
    assert _types(frames) == ["approval_granted", "run_resumed", "tool_called", "run_finished"]
    assert json.loads(frames[0])["approver"] == PRINCIPAL
    assert tools.calls == [("add", ADD_2_3)]


async def test_거부하면_approval_denied_가_다듬은_사유를_싣고_거부된_도구는_불리지_않는다() -> None:
    """CLI 의 결정 해석은 다듬은 사유를 넘긴다. 두 채널에서 같은 결정이 같게 기록된다(스토리 27).
    다듬는 규칙도 CLI 의 것(파이썬 `str.strip`)이다 — pydantic 의 다듬기는 U+001C~U+001F 를
    공백으로 보지 않는다. 거부는 실행을 끝내지 않는다 — 사유가 모델에 돌아가고 실행이 이어서
    끝난다(ADR 0009)."""
    tools = ScopedTools()
    trace = FakeTrace()
    model = _tool_calling_model(_tool_request(("add", ADD_2_3)), AIMessage(content="못 더했다"))
    app = _app(trace=trace, tools=tools, model=model)

    async with _serving(app) as client:
        await client.post("/runs", json=_start("gated-asking"), headers=OPERATOR)
        before = len(trace.lines)
        response = await _decide(
            client,
            "run-1",
            {"decision": "deny", "reason": " \x1c 너무 크다 \x1f\n", "pause_index": 2},
        )

    frames = _frames(response.text)
    assert frames == trace.lines[before:]
    assert _types(frames) == [
        "approval_denied",
        "run_resumed",
        "tool_called",
        "llm_called",
        "run_finished",
    ]
    denied = json.loads(frames[0])
    assert denied["reason"] == "너무 크다"
    assert denied["approver"] == PRINCIPAL
    refused = json.loads(frames[2])
    assert refused["ok"] is False
    assert "너무 크다" in refused["content"]
    assert tools.calls == []


async def test_재개_스트림은_멈추기_전에_이미_본_사실을_되풀이하지_않는다() -> None:
    """재생된 사실은 새 사실이 아니다(스토리 31, ADR 0009). 멈추기 전에 시작과 모델 호출과 도구
    호출이 하나씩 있었고, 재개 스트림에는 멈춘 그 호출부터의 새 사실만 있다. core 가 지키는 것이
    채널을 지나도 그대로임을 한 번 본다."""
    tools = ScopedTools()
    trace = FakeTrace()
    login: Mapping[str, Json] = {"password": "letmein"}
    model = _tool_calling_model(
        _tool_request(("add", ADD_2_3), ("login", login)), AIMessage(content="들어갔다")
    )
    app = _app(trace=trace, tools=tools, model=model)

    async with _serving(app) as client:
        started = await client.post("/runs", json=_start("careful"), headers=OPERATOR)
        response = await _decide(client, "run-1", _approve(3))

    assert _types(_frames(started.text)) == [
        "run_started",
        "llm_called",
        "tool_called",
        "run_paused",
    ]
    frames = _frames(response.text)
    assert _types(frames) == [
        "approval_granted",
        "run_resumed",
        "tool_called",
        "llm_called",
        "run_finished",
    ]
    assert json.loads(frames[2])["tool"] == "login"
    assert json.loads(frames[3])["prompt"] == ""
    assert tools.calls == [("add", ADD_2_3), ("login", login)]


async def test_재개_뒤_첫_호출이_멈춘_호출이_아니면_run_resumed_없이_run_failed_로_끝난다() -> None:
    """결정은 어긋난 호출에 적용되지 않는다(스토리 38). 멈춘 것은 add(9, 9) 인데 에이전트는
    add(2, 3) 을 부른다. core 가 지키는 것이 채널을 지나도 그대로다."""
    tools = ScopedTools()
    trace = _stored(_stored_start(), _stored_pause({"a": 9, "b": 9}))
    before = len(trace.lines)
    app = _app(trace=trace, tools=tools)

    async with _serving(app) as client:
        response = await _decide(client, STORED, APPROVE)

    frames = _frames(response.text)
    assert frames == trace.lines[before:]
    assert _types(frames) == ["approval_granted", "run_failed"]
    assert "멈춘 자리와 다르다" in json.loads(frames[-1])["error"]
    assert tools.calls == []


async def test_재개가_다시_멈추면_같은_경로로_둘째_결정을_내_끝까지_간다() -> None:
    """한 턴에 승인 대상이 둘이면 두 번 멈춘다(스토리 36). 결정 하나는 도구 하나만 판정한다."""
    tools = ScopedTools()
    trace = FakeTrace()
    add_4_5: Mapping[str, Json] = {"a": 4, "b": 5}
    model = _tool_calling_model(
        _tool_request(("add", ADD_2_3), ("add", add_4_5)), AIMessage(content="5 와 9")
    )
    app = _app(trace=trace, tools=tools, model=model)

    async with _serving(app) as client:
        started = await client.post("/runs", json=_start("gated-asking"), headers=OPERATOR)
        first = await _decide(client, "run-1", _approve(2))
        second = await _decide(client, "run-1", _approve(6))

    assert json.loads(_frames(started.text)[-1])["args"] == ADD_2_3
    assert _types(_frames(first.text)) == [
        "approval_granted",
        "run_resumed",
        "tool_called",
        "run_paused",
    ]
    assert json.loads(_frames(first.text)[-1])["args"] == add_4_5
    assert _types(_frames(second.text)) == [
        "approval_granted",
        "run_resumed",
        "tool_called",
        "llm_called",
        "run_finished",
    ]
    assert json.loads(_frames(second.text)[-1])["output"] == "5 와 9"
    assert tools.calls == [("add", ADD_2_3), ("add", add_4_5)]


def _twice_paused() -> tuple[FakeChatModel, ScopedTools, FakeTrace]:
    """한 턴에 승인 대상 add 가 둘이다. 첫 일시정지는 자리 2, 승인하면 둘째가 자리 6 이다."""
    model = _tool_calling_model(
        _tool_request(("add", ADD_2_3), ("add", {"a": 4, "b": 5})), AIMessage(content="5 와 9")
    )
    return model, ScopedTools(), FakeTrace()


async def test_지나간_자리를_든_결정은_409_봉투이고_두_자리를_들며_트레이스가_바뀌지_않는다() -> (
    None
):
    """오래된 화면의 결정이다(ADR 0014 의 2026-09-28 이력). 화면이 첫 일시정지를 보여 주는 동안
    다른 곳이 그것을 승인해 실행이 둘째에서 다시 멈췄다. 그 뒤 화면에서 누른 결정은 화면이 본 적
    없는 둘째 호출을 실행하지 않는다. 받지 않은 결정은 쓰이지 않아 맞는 자리로 다시 낼 수 있다."""
    model, tools, trace = _twice_paused()
    app = _app(trace=trace, tools=tools, model=model)

    async with _serving(app) as client:
        await client.post("/runs", json=_start("gated-asking"), headers=OPERATOR)
        await _decide(client, "run-1", _approve(2))
        before, called = list(trace.lines), list(tools.calls)
        stale = await _decide(client, "run-1", _approve(2))
        after = list(trace.lines)
        fresh = await _decide(client, "run-1", _approve(6))

    assert stale.status_code == 409
    body = stale.json()
    assert body["code"] == "conflict"
    assert "자리 2" in body["message"]
    assert "자리 6" in body["message"]
    assert body["request_id"] == stale.headers["X-Request-Id"]
    assert after == before
    assert called == [("add", ADD_2_3)]
    assert fresh.status_code == 200
    assert _types(_frames(fresh.text))[-1] == "run_finished"


async def test_스트림만_본_클라이언트도_센_프레임_수로_다음_결정의_자리를_낸다() -> None:
    """트레이스 상세를 읽지 않아도 된다(스토리 61). 스트림의 이벤트 프레임은 트레이스의 줄과 1:1
    이고 재개 스트림은 재생된 사실을 싣지 않으므로, 본 이벤트 프레임의 총수에서 1을 뺀 것이 마지막
    이벤트, 곧 새 일시정지의 자리다. 첫 스트림이 셋이고 재개 스트림이 넷이면 자리는 6이다. 1을 빼지
    않은 수는 409다."""
    model, tools, trace = _twice_paused()
    app = _app(trace=trace, tools=tools, model=model)

    async with _serving(app) as client:
        started = await client.post("/runs", json=_start("gated-asking"), headers=OPERATOR)
        seen = len(_frames(started.text))
        first = await _decide(client, "run-1", _approve(seen - 1))
        seen += len(_frames(first.text))
        uncounted = await _decide(client, "run-1", _approve(seen))
        second = await _decide(client, "run-1", _approve(seen - 1))

    assert len(_frames(started.text)) == 3
    assert len(_frames(first.text)) == 4
    assert seen - 1 == 6
    assert uncounted.status_code == 409
    assert second.status_code == 200
    assert _types(_frames(second.text))[-1] == "run_finished"
    assert tools.calls == [("add", ADD_2_3), ("add", {"a": 4, "b": 5})]


async def _paused_outside(
    principal: Principal,
    plugins: FakePlugins,
    tools: ScopedTools,
    trace: FakeTrace,
    clock: FakeClock,
) -> RunPaused:
    """채널을 지나지 않고 core 로 일으켜 멈춘 실행. CLI 에서 시작한 것과 같은 모양이다."""
    outside = [
        event
        async for event in run(
            AgentName("gated"),
            "2+3?",
            principal,
            login=NoLoginCheck(),
            plugins=plugins,
            default_model=DEFAULT_MODEL,
            models=FakeModels(FakeChatModel(messages=iter(()))),
            tools=tools,
            trace=trace,
            clock=clock,
        )
    ]
    paused = outside[-1]
    assert isinstance(paused, RunPaused)
    return paused


async def test_채널_밖에서_멈춘_실행을_채널이_재개하고_승인자는_채널의_주체다() -> None:
    """CLI 에서 시작한 실행을 HTTP 로 승인하는 것과 같은 모양이다(스토리 37, end-user-channel
    스토리 60). 트레이스가 같으면 같은 실행이다. 운영자가 CLI 로 시작한 실행의 주체는 `serve` 의 OS
    사용자와 같아 HTTP 로도 그대로 결정한다."""
    plugins = FakePlugins()
    tools = ScopedTools()
    trace = FakeTrace()
    clock = FakeClock()
    paused = await _paused_outside(PRINCIPAL, plugins, tools, trace, clock)
    app = _app(plugins=plugins, trace=trace, tools=tools, clock=clock)

    async with _serving(app) as client:
        response = await _decide(client, paused.run_id, APPROVE)

    frames = _frames(response.text)
    assert _types(frames) == ["approval_granted", "run_resumed", "tool_called", "run_finished"]
    assert json.loads(frames[0])["approver"] == PRINCIPAL
    assert tools.calls == [("add", ADD_2_3)]


async def test_다른_주체의_멈춘_실행에_채널이_결정하면_409_봉투이고_결정이_쓰이지_않는다() -> None:
    """결정은 그 실행의 주체만 내린다(ADR 0009 의 2026-10-03 이력). 운영자 면은 409 이고 메시지가
    가른다 — 최종 사용자 면은 같은 실행을 없는 실행과 같은 404 로 덮는다(최종 사용자 경로의 테스트).
    메시지는 그 실행의 주체 이름을 들지 않는다."""
    plugins = FakePlugins()
    tools = ScopedTools()
    trace = FakeTrace()
    clock = FakeClock()
    paused = await _paused_outside(Principal("bob"), plugins, tools, trace, clock)
    before = list(trace.lines)
    app = _app(plugins=plugins, trace=trace, tools=tools, clock=clock)

    async with _serving(app) as client:
        response = await _decide(client, paused.run_id, APPROVE)

    assert response.status_code == 409
    assert response.json()["code"] == "conflict"
    assert paused.run_id in response.json()["message"]
    assert "bob" not in response.json()["message"]
    assert trace.lines == before
    assert tools.calls == []


async def test_한_루프에서_동시에_온_결정_둘은_하나만_받아들여져_도구가_한_번_불린다() -> None:
    """두 번 누른 버튼 하나가 승인된 도구를 두 번 실행하지 않는다(스토리 34·35·73, ADR 0014).

    두 결정은 같은 자리(1)를 든다 — 같은 화면을 두 번 누른 것이다. 자리 판정이 이것을 막지 않는다.
    이것을 지키는 것은 설계가 아니라 `resume()` 의 첫 걸음(트레이스 읽기, 일시정지와 자리 확인,
    결정 쓰기)에 await 가 없다는 사실 하나다. 둘째는 첫째의 결정을 마지막 이벤트로 읽어 "일시정지
    아님"을 듣는다. 트레이스 쓰기를 비동기로 바꾸거나 스레드로 보내는 변경은
    성능 개선처럼 보이지만 둘째 결정이 마지막 이벤트를 아직 일시정지로 읽게 만든다. 그 순간 여기가
    깨진다. 범위는 이벤트 루프 하나(워커 하나)다. 프로세스 사이의 경합 — CLI `resume` 과 HTTP 승인이
    같은 순간 같은 실행에 오는 것 — 은 알려진 한계이고 이 테스트가 재지 않는다.

    디스크에 닿는 데 시간이 들게 두는 이유는 읽기나 쓰기를 스레드로 보내는 변경이 스레드 타이밍과
    무관하게 여기서 깨지게 하기 위해서다. 즉시 끝나면 둘째 요청이 첫째의 결정보다 먼저 읽을지가
    타이밍에 달려, `asyncio.to_thread` 로 쓰기를 보내는 변경이 초록으로 지나갔다(셀프 리뷰)."""
    tools = ScopedTools()
    trace = FakeTrace(disk_seconds=0.05)
    app = _app(trace=trace, tools=tools)

    async with _serving(app) as client:
        await client.post("/runs", json=_start("gated"), headers=OPERATOR)
        responses = await asyncio.gather(
            _decide(client, "run-1", APPROVE), _decide(client, "run-1", APPROVE)
        )

    assert sorted(response.status_code for response in responses) == [200, 409]
    accepted = next(response for response in responses if response.status_code == 200)
    rejected = next(response for response in responses if response.status_code == 409)
    assert _types(_frames(accepted.text)) == [
        "approval_granted",
        "run_resumed",
        "tool_called",
        "run_finished",
    ]
    assert rejected.json()["code"] == "conflict"
    assert "일시정지 상태가 아니" in rejected.json()["message"]
    decisions = [kind for kind in _types(trace.lines) if kind.startswith("approval_")]
    assert decisions == ["approval_granted"]
    assert tools.calls == [("add", ADD_2_3)]


# 결정이 받아들여지지 않는 실행 — 상태 코드가 가르고 트레이스에 결정이 쓰이지 않는다


async def test_없는_실행에_결정을_내면_404_봉투이고_아무것도_쓰이지_않는다() -> None:
    """식별자를 잘못 적은 것이다(스토리 32). 200 으로 시작한 뒤 끊긴 스트림이 아니다."""
    trace = FakeTrace()

    async with _serving(_app(trace=trace)) as client:
        response = await _decide(client, "nobody-1", APPROVE)

    assert response.status_code == 404
    body = response.json()
    assert body["code"] == "not_found"
    assert "nobody-1" in body["message"]
    assert body["request_id"] == response.headers["X-Request-Id"]
    assert trace.lines == []


@pytest.mark.parametrize(
    ("events", "legacy"),
    [
        ((_stored_start(), RunFinished(run_id=STORED, ts=T0, output="5")), NO_RUNS),
        ((_stored_start(), RunFailed(run_id=STORED, ts=T0, error="API down")), NO_RUNS),
        ((_stored_start(),), NO_RUNS),
        ((_stored_start(), _stored_pause()), frozenset({STORED})),
    ],
    ids=["끝난 실행", "실패한 실행", "결말 없는 실행", "형식 1 트레이스"],
)
async def test_재개할_수_없는_실행은_409_봉투이고_결정이_쓰이지_않는다(
    events: tuple[Event, ...], legacy: frozenset[RunId]
) -> None:
    """이미 누군가 결정한 것과 식별자를 잘못 적은 것은 다른 일이다(스토리 32·33). 형식 1 은 멈춘
    실행이어도 읽을 수만 있고 재개할 수 없다."""
    tools = ScopedTools()
    trace = _stored(*events, into=FakeTrace(legacy=legacy))
    before = list(trace.lines)

    async with _serving(_app(trace=trace, tools=tools)) as client:
        response = await _decide(client, STORED, APPROVE)

    assert response.status_code == 409
    body = response.json()
    assert body["code"] == "conflict"
    assert STORED in body["message"]
    assert trace.lines == before
    assert tools.calls == []


@pytest.mark.parametrize(
    ("agent", "damaged", "cause"),
    [("gated", frozenset({STORED}), "모르는 종류"), ("vanished", NO_RUNS, "vanished")],
    ids=["손상된 트레이스", "트레이스가 가리키는 에이전트가 사라진 실행"],
)
async def test_기록이_깨진_실행은_404_가_아니라_500_봉투이고_결정이_쓰이지_않는다(
    agent: str, damaged: frozenset[RunId], cause: str
) -> None:
    """요청이 가리킨 실행은 있다. 깨진 것은 요청이 아니라 서버의 기록이나 플러그인 루트라, 404 로
    말하면 식별자를 잘못 적었다고 믿게 된다(ADR 0014 의 2026-09-24 이력). 문구가 core 의 것이라는
    단언은 예외 그룹에 감싸져 고정 문구로 가는 구현이 엉뚱한 이유로 초록이 되지 않게 한다."""
    trace = _stored(_stored_start(agent), _stored_pause(), into=FakeTrace(damaged=damaged))
    before = list(trace.lines)

    async with _serving(_app(trace=trace)) as client:
        response = await _decide(client, STORED, APPROVE)

    assert response.status_code == 500
    body = response.json()
    assert body["code"] == "internal_error"
    assert cause in body["message"]
    assert body["message"] != INTERNAL_MESSAGE
    assert trace.lines == before


# 꺼진 플러그인 — 관리로 끈 것을 채널이 실행 전에 409 로 거부한다. 채널은 켜짐을 먼저 확인하지
# 않고 core 가 던진 `Disabled` 를 표가 옮긴다(`.claude/rules/channel.md`). 판정 순서는 core 테스트가
# 고정하고 여기서는 관리와 채널이 같은 포트를 받는다는 조립과 번역을 잰다.


async def _set_enabled(client: AsyncClient, kind: str, name: str, *, enabled: bool) -> None:
    """같은 앱의 관리 라우트로 켜고 끈다. 운영자 쿠키이고 받는 포트는 채널과 같은 것이다."""
    response = await client.put(
        f"/plugins/{kind}/{name}/enabled", json={"enabled": enabled}, headers=OPERATOR
    )
    assert response.status_code == 204


@pytest.mark.parametrize(
    ("kind", "name", "agent"),
    [("agent", "echo", "echo"), ("mcp", "calc-server", "adding")],
    ids=["에이전트를 끔", "에이전트가 쓰는 mcp 를 끔"],
)
async def test_관리로_끈_것을_부른_실행은_409_봉투이고_메시지에_종류와_이름이_있고_트레이스가_없다(
    kind: str, name: str, agent: str
) -> None:
    """없는 것(404)과 서버가 깨진 것(500)을 구분한다(스토리 45). 켜진 에이전트가 꺼진 mcp 때문에
    거부되면 메시지는 그 mcp 를 든다 — 운영자에게 무엇을 켜 달라고 할지 알아야 한다(스토리 46).
    실행 전 실패라 스트림이 아니라 봉투이고 트레이스가 없으며(스토리 47) MCP 서버도 뜨지 않는다."""
    trace = FakeTrace()
    tools = ScopedTools()

    async with _serving(_app(trace=trace, tools=tools)) as client:
        await _set_enabled(client, kind, name, enabled=False)
        response = await client.post("/runs", json=_start(agent), headers=OPERATOR)

    assert response.status_code == 409
    body = response.json()
    assert body["code"] == "conflict"
    assert f"{kind} {name}" in body["message"]
    assert body["request_id"] == response.headers["X-Request-Id"]
    assert trace.lines == []
    assert tools.connections == []


async def test_멈춘_실행의_에이전트를_끄면_결정이_409_이고_다시_켜면_이어_간다() -> None:
    """승인을 기다리는 것이 바로 그 에이전트의 도구 호출이다(스토리 31·50). 받지 않은 결정은
    트레이스에 남지 않아 실행이 일시정지 그대로이고(스토리 52), 다시 켜면 같은 결정이 결정
    이벤트로 시작하는 스트림을 준다(스토리 32). 409 의 뜻 넷(형식 1 트레이스, 일시정지가 아닌 실행,
    지나간 자리를 든 결정, 꺼진 플러그인)은 메시지가 가른다(스토리 51)."""
    trace = FakeTrace()
    tools = ScopedTools()

    async with _serving(_app(trace=trace, tools=tools)) as client:
        await client.post("/runs", json=_start("gated"), headers=OPERATOR)
        paused = list(trace.lines)
        await _set_enabled(client, "agent", "gated", enabled=False)
        refused = await _decide(client, "run-1", APPROVE)
        after_refusal, connected = list(trace.lines), len(tools.connections)
        await _set_enabled(client, "agent", "gated", enabled=True)
        resumed = await _decide(client, "run-1", APPROVE)

    assert refused.status_code == 409
    body = refused.json()
    assert body["code"] == "conflict"
    assert "agent gated" in body["message"]
    assert after_refusal == paused
    assert json.loads(after_refusal[-1])["type"] == "run_paused"
    assert connected == 1
    assert resumed.status_code == 200
    assert _types(_frames(resumed.text)) == [
        "approval_granted",
        "run_resumed",
        "tool_called",
        "run_finished",
    ]
    assert tools.calls == [("add", ADD_2_3)]


# 결정 본문과 경로 — 형식이 틀리면 트레이스에 닿기 전에 끝난다


@pytest.mark.parametrize(
    ("decision", "field"),
    [
        ({**APPROVE, "reason": "좋다"}, "body.approve.reason"),
        ({**APPROVE, "reason": ""}, "body.approve.reason"),
        ({"decision": "deny", "pause_index": 1}, "body.deny.reason"),
        ({**DENY, "reason": ""}, "body.deny.reason"),
        ({**DENY, "reason": " \t\n "}, "body.deny.reason"),
        ({**DENY, "reason": "\x1c\x1f"}, "body.deny.reason"),
        ({}, "body"),
        ({"reason": "좋다"}, "body"),
        ({"decision": "maybe"}, "body"),
    ],
    ids=[
        "승인에 사유",
        "승인에 빈 사유",
        "거부에 사유 없음",
        "거부에 빈 사유",
        "거부에 공백뿐인 사유",
        "거부에 파이썬만 공백으로 보는 사유",
        "판별자 없음",
        "판별자 없이 사유만",
        "모르는 결정",
    ],
)
async def test_결정의_모양이_틀리면_422이고_violations_가_그_필드를_가리키며_결정이_쓰이지_않는다(
    decision: Mapping[str, Json], field: str
) -> None:
    """사유 없는 거부가 기본값으로 굳지 않고(스토리 26·27), 승인에 적은 말이 조용히 버려지지 않는다
    (스토리 28). 멤버 안의 필드는 판별자 값을 경로에 든다 — pydantic 이 판별 유니온의 오류 위치에
    태그를 넣는다. 트레이스를 읽지도 않는다."""
    trace = _stored(_stored_start(), _stored_pause())
    before = list(trace.lines)

    async with _serving(_app(trace=trace)) as client:
        response = await _decide(client, STORED, decision)

    assert response.status_code == 422
    assert response.json()["code"] == "invalid_request"
    assert [violation["field"] for violation in response.json()["violations"]] == [field]
    assert trace.reads == []
    assert trace.lines == before


@pytest.mark.parametrize("extra", ["approver", "principal"])
@pytest.mark.parametrize("decision", [APPROVE, DENY], ids=["승인", "거부"])
async def test_결정에_승인자나_주체를_실으면_무시하지_않고_422다(
    decision: Mapping[str, Json], extra: str
) -> None:
    """결정 이벤트의 승인자는 `create_app` 에 넘긴 주체다(ADR 0015, 스토리 45). 보낸 쪽이 자기
    값이 쓰였다고 믿게 두지 않는다."""
    trace = _stored(_stored_start(), _stored_pause())

    async with _serving(_app(trace=trace)) as client:
        response = await _decide(client, STORED, {**decision, extra: "mallory"})

    assert response.status_code == 422
    fields = [violation["field"] for violation in response.json()["violations"]]
    assert fields == [f"body.{decision['decision']}.{extra}"]
    assert trace.reads == []


def _without_pause_index(decision: Mapping[str, Json]) -> Mapping[str, Json]:
    return {key: value for key, value in decision.items() if key != "pause_index"}


# 자리로 받지 않는 값. 문자열, 실수, 불린은 멈춘 자리(1)로 읽힐 수 있는 것을 고른다 — 본문 모델이
# lax 검증이면 셋이 모두 1 로 읽혀 결정이 받아들여지고 재개까지 간다(`probe_lax_index.py`). 계약이
# `integer` 라 적는데 문자열이 자리를 정하면 안 된다. 이 셋이 없는 사례 집합은 lax 로도 초록이다.
MALFORMED_PAUSE_INDEXES: tuple[Json, ...] = (-1, "1", 1.0, True, 1.5, None)


@pytest.mark.parametrize(
    "pause_index", MALFORMED_PAUSE_INDEXES, ids=["음수", "문자열", "실수", "불린", "소수", "null"]
)
@pytest.mark.parametrize("decision", [APPROVE, DENY], ids=["승인", "거부"])
async def test_자리가_0_이상의_정수가_아니면_422이고_violations_가_그_필드를_가리킨다(
    decision: Mapping[str, Json], pause_index: Json
) -> None:
    """자리는 엄격한 정수다(명세의 계약 티켓 절). 음수는 core 도 받지 않지만 형식이 틀린 값이라
    409 가 아니라 422 다(ADR 0014 의 2026-09-28 이력)."""
    trace = _stored(_stored_start(), _stored_pause())
    before = list(trace.lines)
    body = {**decision, "pause_index": pause_index}

    async with _serving(_app(trace=trace)) as client:
        response = await _decide(client, STORED, body)

    assert response.status_code == 422
    assert response.json()["code"] == "invalid_request"
    fields = [violation["field"] for violation in response.json()["violations"]]
    assert fields == [f"body.{decision['decision']}.pause_index"]
    assert trace.reads == []
    assert trace.lines == before


@pytest.mark.parametrize("decision", [APPROVE, DENY], ids=["승인", "거부"])
async def test_자리가_없는_결정은_422이고_마지막_일시정지로_짐작하지_않는다(
    decision: Mapping[str, Json],
) -> None:
    """자리를 선택으로 두면 기본값이 곧 "지금의 일시정지"라 오래된 결정이 다시 받아들여진다
    (fail-open, ADR 0014 의 2026-09-28 이력). 멈춘 실행 하나뿐이라 짐작이 맞을 자리에서도 422다."""
    trace = _stored(_stored_start(), _stored_pause())

    async with _serving(_app(trace=trace)) as client:
        response = await _decide(client, STORED, _without_pause_index(decision))

    assert response.status_code == 422
    fields = [violation["field"] for violation in response.json()["violations"]]
    assert fields == [f"body.{decision['decision']}.pause_index"]
    assert trace.reads == []


# 루트를 벗어나려는 식별자와 패턴을 어기는 식별자. `traces/{run_id}.jsonl` 로 조립되므로 하나라도
# 포트에 닿으면 루트 밖을 읽는다. 퍼센트 인코딩으로 적는 이유는 httpx 가 맨 `..` 조각을 보내기 전에
# 지워 요청이 다른 경로로 가기 때문이다. 개행이 꼬리에 붙은 것은 떼어지면 멈춘 실행 `stored-1` 로
# 읽히는 값이다.
ESCAPING_RUN_IDS = (
    "%2E%2E",
    "..%2F..%2Fetc",
    "..%5C..%5Csecret",
    "%2Fetc%2Fpasswd",
    "C:%5CWindows",
    "C:%2FWindows",
    "stored-1%0A",
    "%0Astored-1",
    "stored%0A-1",
    "a" * 65,
)


async def test_패턴을_어기는_실행_식별자는_422이고_트레이스_포트가_불리지_않는다() -> None:
    """관리의 `/traces/{run_id}` 와 같은 규칙이고 같은 이유다(스토리 56). 404 와 500 이 갈리는 것
    자체가 임의 경로의 파일 존재를 알려 주는 오라클이다."""
    trace = _stored(_stored_start(), _stored_pause())
    before = list(trace.lines)

    async with _serving(_app(trace=trace)) as client:
        for run_id in ESCAPING_RUN_IDS:
            response = await _decide(client, run_id, APPROVE)

            assert response.status_code == 422, run_id
            fields = [violation["field"] for violation in response.json()["violations"]]
            assert fields == ["path.run_id"], run_id
    assert trace.reads == []
    assert trace.lines == before


# 실행은 앱이 소유한다 — 둘째 구동자(스트림의 수명 넷)


class _Wire:
    """같은 앱을 ASGI 로 직접 부르는 쪽. 받은 메시지를 순서대로 적고 끊김과 막힘을 테스트가 낸다.

    receive 는 본문을 한 번 주고 그 뒤로는 테스트가 떠날 때까지 기다린다. send 는 막아 두면 그
    자리에서 기다린다 — 느린 수신자다.
    """

    def __init__(self, body: Mapping[str, Json] | None = None) -> None:
        self.sent: list[Message] = []
        self._body = b"" if body is None else json.dumps(body).encode()
        self._requested = False
        self._gone = asyncio.Event()
        self._flowing = asyncio.Event()
        self._flowing.set()

    async def receive(self) -> Message:
        if not self._requested:
            self._requested = True
            return {"type": "http.request", "body": self._body, "more_body": False}
        await self._gone.wait()
        return {"type": "http.disconnect"}

    async def send(self, message: Message) -> None:
        await self._flowing.wait()
        self.sent.append(message)

    def leave(self) -> None:
        self._gone.set()

    def hold(self) -> None:
        self._flowing.clear()

    def release(self) -> None:
        self._flowing.set()

    def numbered(self) -> list[tuple[int | None, str]]:
        chunks = [
            bytes(message["body"])
            for message in self.sent
            if message["type"] == "http.response.body"
        ]
        return _numbered(b"".join(chunks).decode())

    def frames(self) -> list[str]:
        return [data for _, data in self.numbered()]


def _scope(method: str = "POST", path: str = "/runs") -> Scope:
    """운영자 채널의 요청 하나(기본은 `POST /runs`). 운영자 로그인 쿠키를 든다."""
    return {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": method,
        "scheme": "http",
        "path": path,
        "raw_path": path.encode(),
        "root_path": "",
        "query_string": b"",
        "headers": [
            (b"cookie", OPERATOR["Cookie"].encode()),
            (b"content-type", b"application/json"),
        ],
        "client": ("127.0.0.1", 50000),
        "server": ("channel.test", 80),
    }


async def test_미들웨어_둘_뒤에서도_모델을_풀기_전에_run_started_프레임이_도착한다() -> None:
    """스트림이 모이지 않는다(스토리 75). 실행이 모델 앞에 서 있는 동안 첫 프레임이 `send` 에
    닿으려면 응답이 이미 시작해 있어야 하므로, "첫 이벤트가 나오면 응답이 바로 시작한다"도 함께
    잰다(명세의 이음매)."""
    model = _gated_model()
    app = _app(model=model)
    wire = _Wire(_start("asking"))

    async with _lifespan(app):
        call = asyncio.create_task(app(_scope(), wire.receive, wire.send))
        await _until(lambda: wire.frames() != [])

        assert _types(wire.frames()) == ["run_started"]
        assert not model.gate.is_set()
        model.gate.set()
        await call

    assert _types(wire.frames()) == ["run_started", "llm_called", "run_finished"]


class GatedConnection(FakeConnection):
    """테스트가 문을 열 때까지 도구 호출이 돌아오지 않는다."""

    def __init__(self, servers: Mapping[PluginName, McpServer], gate: asyncio.Event) -> None:
        super().__init__(servers)
        self._gate = gate

    async def call(self, name: str, args: Mapping[str, Json]) -> ToolResult:
        self.calls.append((name, args))
        await self._gate.wait()
        return ToolResult(ok=True, content="5")


async def test_모델이_요청한_도구가_끝나기_전에_그_모델_호출의_프레임이_도착한다() -> None:
    """실행 도중의 이벤트는 생기는 대로 온다(ADR 0039). 루프가 `ctx.llm()` 한 번인 에이전트에서도
    모델 호출의 이벤트는 그것이 요청한 도구를 부르기 전에 나간다. 모으던 core 에서는 결말 앞에
    한꺼번에 나와, 도구가 끝나지 않는 동안 이 프레임을 기다리다 기한에 걸린다."""
    gate = asyncio.Event()
    tools = ScopedTools(connection=lambda servers: GatedConnection(servers, gate))
    model = _tool_calling_model(_tool_request(("add", {"a": 2, "b": 3})), AIMessage(content="5"))
    app = _app(model=model, tools=tools)
    wire = _Wire(_start("careful"))

    async with _lifespan(app):
        call = asyncio.create_task(app(_scope(), wire.receive, wire.send))
        await _until(lambda: "llm_called" in _types(wire.frames()))
        await _until(lambda: tools.calls != [])
        assert not gate.is_set()
        gate.set()
        async with asyncio.timeout(5):
            await call

    assert _types(wire.frames()) == [
        "run_started",
        "llm_called",
        "tool_called",
        "llm_called",
        "run_finished",
    ]


async def test_끊겨도_실행은_끝까지_가서_트레이스가_결말로_끝난다() -> None:
    """연결이 끊기는 것은 전송의 사건이지 사람의 결정이 아니다(스토리 15·74, ADR 0014). 앱
    호출은 실행을 기다리지 않고 돌아온다."""
    model = _gated_model()
    trace = FakeTrace()
    app = _app(model=model, trace=trace)
    wire = _Wire(_start("asking"))

    async with _lifespan(app):
        call = asyncio.create_task(app(_scope(), wire.receive, wire.send))
        await _until(lambda: wire.frames() != [])
        wire.leave()
        async with asyncio.timeout(5):
            await call
        model.gate.set()
        await _until(lambda: trace.status(RunId("run-1")) != "unfinished")

    assert trace.status(RunId("run-1")) == "finished"
    assert _types(wire.frames()) == ["run_started"]


async def test_받는_쪽이_느려도_실행은_기다리지_않고_끝까지_간다() -> None:
    """받는 쪽이 느리면 그 실행의 이벤트가 쌓이고 실행은 트레이스에 계속 쓴다(명세). 크기가 제한된
    큐에 기다리며 넣는 구현은 이것만 어기고 나머지를 모두 통과한다(명세 검토)."""
    model = _gated_model()
    trace = FakeTrace()
    app = _app(model=model, trace=trace)
    wire = _Wire(_start("chatty"))

    async with _lifespan(app):
        call = asyncio.create_task(app(_scope(), wire.receive, wire.send))
        await _until(lambda: wire.frames() != [])
        wire.hold()
        model.gate.set()
        await _until(lambda: trace.status(RunId("run-1")) == "finished")
        wire.release()
        await call

    assert wire.frames() == trace.lines
    assert len(trace.lines) == BURST + 3


async def test_받는_쪽이_백로그_상한만큼_뒤처지면_그_연결만_닫히고_실행은_끝까지_간다() -> None:
    """연결마다 쌓이는 이벤트는 1,000 까지다(ADR 0023, end-user-channel 티켓 02). 넘으면 그 연결의
    줄을 끝낸다. 운영자는 결말 없이 끝난 스트림을 보고 구독으로 다시 붙거나 트레이스로 이어 본다.
    실행은 받는 쪽을 기다리지 않는다. 받는 쪽을 막아 둔 채 실행이 넘치게 내고 모델 앞에 다시 서면,
    풀어 준 응답은 실행이 끝나기 전에 끝난다 — 넘친 이벤트만 버리고 줄을 남기는 구현이면 끝나지 않고
    결말까지 받는다. 막힌 응답이 받은 것은 상한만큼과 응답의 태스크들이 이미 쥐고 있던 몇이다."""
    model = _gated_model(answers=2)
    trace = FakeTrace()
    app = _app(model=model, trace=trace)
    wire = _Wire(_start("flooding"))

    async with _lifespan(app):
        call = asyncio.create_task(app(_scope(), wire.receive, wire.send))
        await _until(lambda: wire.frames() != [])
        await _until(model.waiting.is_set)
        wire.hold()
        model.waiting.clear()
        model.gate.set()
        model.gate.clear()
        await _until(model.waiting.is_set)
        wire.release()
        done, _ = await asyncio.wait([call], timeout=5)
        assert done, "잘린 응답이 끝나지 않았다"
        await call
        cut_while_running = trace.status(RunId("run-1")) == "unfinished"
        model.gate.set()
        await _until(lambda: trace.status(RunId("run-1")) == "finished")

    received = _types(wire.frames())
    assert cut_while_running
    assert len(trace.lines) == FLOOD + 4
    assert "run_finished" not in received
    assert BACKLOG_FRAMES < len(received) <= BACKLOG_FRAMES + 10


async def test_서버가_멈추면_떠난_실행은_기다리지_않고_취소되어_결말_없음이다() -> None:
    """멈추라는 명령이 실행 하나가 끝나기를 기다리지 않는다(스토리 47). 끝내지 못한 실행을
    실패라고 적지 않는다(스토리 48). 모델의 문은 끝내 열리지 않는다."""
    model = _gated_model()
    trace = FakeTrace()
    app = _app(model=model, trace=trace)
    wire = _Wire(_start("asking"))
    lifespan = _lifespan(app)

    await lifespan.__aenter__()
    call = asyncio.create_task(app(_scope(), wire.receive, wire.send))
    await _until(lambda: wire.frames() != [])
    wire.leave()
    await call
    async with asyncio.timeout(5):
        await lifespan.__aexit__(None, None, None)

    assert not model.gate.is_set()
    assert trace.status(RunId("run-1")) == "unfinished"
    assert _types(trace.lines) == ["run_started"]


async def test_도구를_쓰는_실행이_끝까지_가고_도구_연결이_닫힌다() -> None:
    """가짜 도구 포트는 MCP 어댑터처럼 anyio 취소 범위 안에서 연결을 연다. 이것은 기본 경로다.
    연결이 연 태스크가 아닌 곳에서 닫히는 길은 트레이스를 쓰지 못한 실행과 서버가 멈출 때 생기고,
    그 둘을 아래 테스트와 수명을 닫는 테스트가 가른다."""
    tools = ScopedTools()
    app = _app(tools=tools)

    async with _serving(app) as client:
        response = await client.post("/runs", json=_start("adding"), headers=OPERATOR)

    assert _types(_frames(response.text)) == ["run_started", "tool_called", "run_finished"]
    assert tools.closed


async def test_트레이스를_쓰지_못해_멈춘_실행은_스트림을_결말_없이_닫고_앱은_계속_선다() -> None:
    """결말 없이 닫힌 스트림은 서버가 그 실행을 끝내지 못했다는 뜻이다(스토리 18). 실행 하나의
    실패가 앱의 수명이 소유한 다른 실행들을 함께 끝내지 않는다. 원인은 서버 기록에 남는다."""
    stderr = io.StringIO()
    trace = FakeTrace(broken_after=1)
    app = _app(trace=trace, stderr=stderr)

    async with _serving(app) as client:
        broken = await client.post("/runs", json=_start("echo"), headers=OPERATOR)
        health = await client.get("/health")

    assert broken.status_code == 200
    assert _types(_frames(broken.text)) == ["run_started"]
    assert "run-1" in stderr.getvalue()
    assert broken.headers["X-Request-Id"] in stderr.getvalue()
    assert "디스크가 가득 찼다" in stderr.getvalue()
    assert health.status_code == 200


# 계약 — 스트림 항목과 본문이 이름 있는 타입으로 실린다


# 채널 라우트가 붙기 전 계약의 컴포넌트 이름 전부. 채널은 이름을 더하기만 하고 기존 이름을 바꾸지
# 않는다. 바뀌면 생성 클라이언트의 타입 이름이 바뀐다. 결정의 멤버를 `ApprovalGranted` 처럼 이벤트와
# 같은 이름으로 지으면 여기 있는 이벤트 컴포넌트가 입력과 출력으로 갈라진다(명세 검토의 프로브).
# 관리 쪽 이름이 바뀐 것은 여기도 따라간다 — plugin-toggle 이 `UnreadableManifest` 행을 `Plugin`·
# `PluginPlaceholder` 로 감싸고 본문 `SetEnabled` 를 더했다(ADR 0010 의 2026-09-26 이력). 접속
# 확인의 응답 유니온과 멤버 넷과 종류 열거도 관리 쪽이 더한 이름이다(ADR 0067). 대화 목록의 줄과
# 쪽과 행 유니온도 관리 쪽이 더한 이름이다(admin-login 티켓 07). 계정 목록과 계정 만들기와 링크와
# 활성 바꾸기와 비밀번호 요청 둘도 관리 쪽이 더한 이름이다(admin-login 티켓 06). 백업의 행과 쪽과
# 요약과 '지금 백업'의 답, 만든 이를 가르는 유니온과 그 멤버 셋도 관리 쪽이 더한 이름이다
# (ops-backup-upgrade 티켓 06). 백업 예약의 줄과 목록과 만들기·고치기 본문과 켜고 끄기 본문과
# 미리보기의 요청과 답, 가장 최근 기록과 실행을 일으킨 이를 가르는 이름도 같다(티켓 07). 메뉴의
# 경고 상태의 답과 그 경고 넷의 열거도 같다(티켓 09). 평가 세트 경로의 본문과 답, 그 안의 항목과
# 근거 위치, 파일 검사의 답과 틀린 줄, 설정의 출처도 관리 쪽이 더한 이름이다(answer-eval 티켓 01).
# 평가 경로의 본문과 답도 같다(티켓 02). 평가 항목의 도구 호출 검사와 글귀 검사 칸, 그 결과와
# 한결같음과 항목의 회차도 같다(티켓 06). 모델 매니페스트의 받는 방식(`ModelReceive`)도 같은
# 목록에 둔다(answer-streaming 티켓 02). 모델 호출의 글을 보는 쪽(`Audience`)도 같다(티켓 03).
EXISTING_COMPONENTS = frozenset(
    {
        "AccountList",
        "AccountSummary",
        "AppliedRule",
        "ApprovalDenied",
        "ApprovalGranted",
        "AttemptFailureCause",
        "Audience",
        "Backup",
        "BackupPage",
        "BackupSchedule",
        "BackupScheduleEnabled",
        "BackupScheduleFields",
        "BackupScheduleLast",
        "BackupSchedulePreview",
        "BackupSchedules",
        "BackupStarted",
        "BackupStatus",
        "BackupSummary",
        "BackupTrigger",
        "BackupWarning",
        "ChangePasswordRequest",
        "CheckableKind",
        "CommandTrigger",
        "ConnectionCheck",
        "ConnectionDisabled",
        "ConnectionNotApplicable",
        "ConnectionReached",
        "ConnectionUnreached",
        "Conversation",
        "ConversationPage",
        "ConversationRow",
        "ConversationSummarized",
        "CreateAccountRequest",
        "CreatedAccount",
        "ErrorCode",
        "ErrorEnvelope",
        "Evaluation",
        "EvaluationAgent",
        "EvaluationAgentTool",
        "EvaluationApprovedTool",
        "EvaluationAttemptRow",
        "EvaluationChangedCount",
        "EvaluationConditions",
        "EvaluationConsistency",
        "EvaluationDeniedTool",
        "EvaluationItem",
        "EvaluationItemCounts",
        "EvaluationItemList",
        "EvaluationItemRound",
        "EvaluationItemRow",
        "EvaluationList",
        "EvaluationModelCard",
        "EvaluationNumbers",
        "EvaluationAccuracy",
        "EvaluationDefaultInstructions",
        "EvaluationVerdict",
        "EvaluationAnswer",
        "EvaluationAnswerCounts",
        "EvaluationAnswerList",
        "EvaluationAnswerPiece",
        "EvaluationAnswerRecord",
        "EvaluationAnswerRow",
        "EvaluationHumanVerdict",
        "EvaluationOtherResult",
        "EvaluationVerdictSave",
        "EvaluationVerdictCounts",
        "EvaluationRatio",
        "EvaluationReport",
        "EvaluationChange",
        "EvaluationChangeCounts",
        "EvaluationComparedAccuracy",
        "EvaluationComparedAccuracySide",
        "EvaluationComparedCount",
        "EvaluationComparedItem",
        "EvaluationComparedNumbers",
        "EvaluationComparedRatio",
        "EvaluationComparedType",
        "EvaluationComparison",
        "EvaluationComparisonNotices",
        "EvaluationRoundsOutcome",
        "EvaluationRun",
        "EvaluationSearchCount",
        "EvaluationSearchHits",
        "EvaluationSetFile",
        "EvaluationSetFileCheck",
        "EvaluationSetList",
        "EvaluationSetRow",
        "EvaluationSetSave",
        "EvaluationSetSettings",
        "EvaluationSetVersion",
        "EvaluationSetVersionRow",
        "EvaluationStart",
        "EvaluationState",
        "EvaluationSummaryRow",
        "EvaluationTypeRatio",
        "EvidenceResult",
        "ExpectedEvidence",
        "ExpectedPhrases",
        "ExpectedTools",
        "FailureCause",
        "Health",
        "HttpServer",
        "Interruption",
        "Json",
        "LlmCalled",
        "LoginRequest",
        "Me",
        "ModelProvider",
        "ModelReceive",
        "NewEvaluationSet",
        "NowTrigger",
        "PasswordLink",
        "PhraseCheckResult",
        "Plugin",
        "PluginKind",
        "PluginManifest",
        "PluginPlaceholder",
        "PluginRow",
        "ReadingRule",
        "RunFailed",
        "RunFinished",
        "RunPaused",
        "RunResumed",
        "RunRow",
        "RunStarted",
        "RunStatus",
        "RunStop",
        "RunSummary",
        "SetActiveRequest",
        "SetEnabled",
        "SetFileProblemRow",
        "ScheduleRuns",
        "ScheduleTrigger",
        "SetPasswordRequest",
        "SettingsSource",
        "Setup",
        "SourceOutcome",
        "StdioServer",
        "ToolCall",
        "ToolCalled",
        "ToolCheckResult",
        "Trace",
        "TraceEvent",
        "TracePage",
        "TraceSchemaVersion",
        "UnknownEvent",
        "UnreadableTrace",
        "Violation",
        "WrittenIn",
    }
)


def _members(schema: Mapping[str, Json]) -> list[str]:
    one_of = schema["oneOf"]
    assert isinstance(one_of, list)
    references: list[str] = []
    for member in one_of:
        assert isinstance(member, dict)
        references.append(str(member["$ref"]))
    return references


CHANNEL_OPERATIONS = (
    ("/runs", "post"),
    ("/runs/{run_id}/approval", "post"),
    ("/runs/{run_id}/continuation", "post"),
    ("/runs/{run_id}/subscription", "get"),
)
# 최종 사용자 면의 오퍼레이션 목록. 운영자 채널의 목록과 따로 든다 — 스트림 항목의 합이 운영자의
# `OperatorMessage` 와 최종 사용자의 `EndUserMessage` 로 달라 항목 스키마의 단언이 목록마다 다르다.
# 이 둘은 스트림을 여는 오퍼레이션이고, 409 를 문서화한 채널 오퍼레이션은 여기에 본문 없이 202 를
# 내는 멈추기 둘(`STOP_OPERATIONS`)을 더한 것이다. 그 경로들의 나머지 계약은
# `tests/channel/http/test_end_user.py` 가 잰다.
END_USER_OPERATIONS = (
    ("/end-user/runs", "post"),
    ("/end-user/runs/{run_id}/approval", "post"),
    ("/end-user/runs/{run_id}/subscription", "get"),
    ("/end-user/runs/{run_id}/continuation", "post"),
)
STOP_OPERATIONS = (("/runs/{run_id}/stop", "post"), ("/end-user/runs/{run_id}/stop", "post"))
# 최종 사용자 면이 계약에 더한 컴포넌트. 메시지 유니온, 항목 유니온과 멤버 아홉, 조각 메시지와 그
# `part`, 상한에 걸린 429 의 봉투와 상한의 종류, 그리고 프레임에 `id` 를 싣는 모양의 대가로 FastAPI
# 가 남기는 고아 `ServerSentEvent` 하나다(ADR 0023 과 그 2026-10-23 이력, 명세의 프레임 절, ADR
# 0075).
END_USER_COMPONENTS = frozenset(
    {
        "EndUserMessage",
        "Writing",
        "WritingPart",
        "EndUserItem",
        "StartedItem",
        "CallingItem",
        "WrittenItem",
        "ProgressItem",
        "PausedItem",
        "DecidedItem",
        "FinishedItem",
        "FailedItem",
        "UnfinishedItem",
        "EndUserStop",
        "LimitEnvelope",
        "LimitKind",
        "ServerSentEvent",
    }
)


def test_스트림_항목이_이름_있는_합이고_Event_는_TraceEvent_와_같은_멤버를_가리킨다() -> None:
    """생성 클라이언트가 `Streamitem Start Run` 같은 익명 유니온을 받지 않고(스토리 21), 같은
    이벤트를 두 타입으로 다루지 않는다(스토리 22). 기존 이름은 그대로이고 새 이름만 늘며 입력과
    출력으로 갈라진 이름이 없다. 네 채널 라우트의 스트림이 같은 합(`OperatorMessage`, 이벤트와 조각)
    을 가리키고 `Event` 는 컴포넌트로 남는다(ADR 0075)."""
    document = _app().openapi()
    schemas = document["components"]["schemas"]

    for operations, item_name in (
        (CHANNEL_OPERATIONS, "OperatorMessage"),
        (END_USER_OPERATIONS, "EndUserMessage"),
    ):
        for path, method in operations:
            ok = document["paths"][path][method]["responses"]["200"]
            item = ok["content"]["text/event-stream"]["itemSchema"]
            assert item["properties"]["data"]["contentSchema"] == {
                "$ref": f"#/components/schemas/{item_name}"
            }, path
    assert EXISTING_COMPONENTS <= set(schemas)
    assert set(schemas) - EXISTING_COMPONENTS == {
        "Event",
        "OperatorMessage",
        "StartRun",
        "Decision",
        "Approve",
        "Deny",
        *END_USER_COMPONENTS,
    }
    assert not any(name.endswith(("-Input", "-Output")) for name in schemas)
    assert not any("Streamitem" in name for name in schemas)
    trace_members = _members(schemas["TraceEvent"])
    assert _members(schemas["Event"]) == [
        member for member in trace_members if member != "#/components/schemas/UnknownEvent"
    ]


def test_스트림_항목_스키마는_FastAPI_의_정형_그대로_data_만_필수다() -> None:
    """광고를 그대로 둔다. 서버는 data 만 보내고 그것은 프레임 테스트가 고정한다(ADR 0014 의
    2026-09-24 이력)."""
    paths = _app().openapi()["paths"]

    for path, method in CHANNEL_OPERATIONS:
        item = paths[path][method]["responses"]["200"]["content"]["text/event-stream"]["itemSchema"]
        assert item["required"] == ["data"], path
        assert set(item["properties"]) == {"data", "event", "id", "retry"}, path


def test_POST_runs_가_사람이_지은_operation_id_와_봉투_에러_문서를_든다() -> None:
    """생성 클라이언트의 함수 이름이 `operationId` 다(스토리 64). 409 는 꺼진 것을 부르면 core 가
    던지는 `Disabled` 를 표가 옮긴 것이다(ADR 0017)."""
    operation = _app().openapi()["paths"]["/runs"]["post"]
    envelope = {"$ref": "#/components/schemas/ErrorEnvelope"}

    assert operation["operationId"] == "start_run"
    errors = {status for status in operation["responses"] if not status.startswith("2")}
    assert errors == {"401", "403", "404", "409", "422", "500"}
    for status in errors:
        content = operation["responses"][status]["content"]
        assert set(content) == {"application/json"}, status
        assert content["application/json"]["schema"] == envelope, status
    body = operation["requestBody"]["content"]["application/json"]["schema"]
    assert body == {"$ref": "#/components/schemas/StartRun"}


def test_본문_타입은_필드가_전부_필수이고_한_줄_설명을_든다() -> None:
    """요청 본문은 검증 스키마라 기본값이 있으면 계약이 "선택"이라 말하고 서버는 필수로 받는다
    (명세 검토의 프로브). 그래서 본문 모델에는 기본값 있는 필드를 두지 않는다."""
    schema = _app().openapi()["components"]["schemas"]["StartRun"]

    assert set(schema["required"]) == set(schema["properties"]) == {"agent", "request"}
    assert schema["additionalProperties"] is False
    assert "\n" not in schema["description"]


def test_승인_라우트가_지은_operation_id_와_봉투_에러_문서와_식별자_패턴을_든다() -> None:
    """생성 클라이언트의 함수 이름이 `operationId` 다(스토리 64). 에러는 전부 스트림이 시작되기 전의
    JSON 봉투다. 경로의 패턴은 관리의 `/traces/{run_id}` 와 같은 sdk 의 것이라, 목록에서 얻은
    식별자를 그대로 넘길 수 있다."""
    operation = _app().openapi()["paths"]["/runs/{run_id}/approval"]["post"]
    envelope = {"$ref": "#/components/schemas/ErrorEnvelope"}

    assert operation["operationId"] == "decide_approval"
    errors = {status for status in operation["responses"] if not status.startswith("2")}
    assert errors == {"401", "403", "404", "409", "422", "500"}
    for status in errors:
        content = operation["responses"][status]["content"]
        assert set(content) == {"application/json"}, status
        assert content["application/json"]["schema"] == envelope, status
    run_id = next(p for p in operation["parameters"] if p["name"] == "run_id")
    assert run_id["in"] == "path"
    assert run_id["schema"]["pattern"] == RUN_ID_PATTERN
    body = operation["requestBody"]["content"]["application/json"]["schema"]
    assert body == {"$ref": "#/components/schemas/Decision"}


# 계정을 다루는 경로 셋과 내 비밀번호 바꾸기는 409 를 낸다(admin-login 티켓 06). 같은 이름이 이미
# 있다, 시스템 관리자나 비활성 계정에는 할 수 없다, 계정이 잠겼다.
ACCOUNT_CONFLICTS = {
    ("/auth/password", "post"),
    ("/accounts", "post"),
    ("/accounts/{name}/link", "post"),
    ("/accounts/{name}/active", "put"),
}
# 백업을 다루는 경로 둘도 409 를 낸다(ops-backup-upgrade 티켓 06). 다른 백업이나 복원이 도는 중에
# 온 '지금 백업', 만드는 중인 백업의 지우기다.
BACKUP_CONFLICTS = {
    ("/backups", "post"),
    ("/backups/{name}", "delete"),
}
# 평가 세트 경로 셋도 409 를 낸다(answer-eval 티켓 01). 같은 이름의 세트, 다른 사람이 먼저 한 저장,
# 돌린 평가가 있는 세트의 지우기다. 평가 시작도 낸다(티켓 02). 꺼진 에이전트나 모델 따위다.
# 중지, 이어 돌리기, 다시 돌리기도 낸다(티켓 08). 상태가 그 요청을 허락하지 않는 것 따위다.
# 평가 지우기도 낸다(티켓 13). 끝나지도 중단되지도 않은 평가다.
# 사람의 판정 적기와 지우기도 낸다(티켓 11). 같은 상태 조건이다.
# 견주기와 견준 보고서도 낸다(티켓 15). 돌고 있거나 돌지 않은 자리가 있는 평가다.
EVALUATION_CONFLICTS = {
    ("/evaluation-sets", "post"),
    ("/evaluation-sets/{set_id}", "put"),
    ("/evaluation-sets/{set_id}", "delete"),
    ("/evaluations", "post"),
    ("/evaluations/{evaluation_id}/stop", "post"),
    ("/evaluations/{evaluation_id}/resume", "post"),
    ("/evaluations/{evaluation_id}/retry", "post"),
    ("/evaluations/{evaluation_id}", "delete"),
    ("/evaluations/{evaluation_id}/answers/{run_id}/verdict", "put"),
    ("/evaluations/{evaluation_id}/answers/{run_id}/verdict", "delete"),
    ("/evaluations/{evaluation_id}/report", "get"),
    ("/evaluation-comparison", "get"),
    ("/evaluation-comparison/report", "get"),
}
ADMIN_CONFLICTS = ACCOUNT_CONFLICTS | BACKUP_CONFLICTS | EVALUATION_CONFLICTS


def test_409_는_채널_라우트와_계정과_백업과_평가를_다루는_라우트에만_있다() -> None:
    """대상의 상태나 주체가 요청을 허락하지 않는 것(재개 불가, 꺼짐, 다른 주체, 이어 갈 수 없음)을
    만나는 것은 실행을 일으키거나 가리키는 라우트뿐이다 — 운영자 채널의 다섯과 최종 사용자 면의
    다섯. 관리의 플러그인과 실행 라우트는 실행을 일으키지 않고, 켜고 끄는 라우트는 꺼진 것을
    거부하지 않는다. 409 를 내는 관리 라우트는 계정을 다루는 것(`ACCOUNT_CONFLICTS`)과 백업을
    다루는 것(`BACKUP_CONFLICTS`)과 평가를 다루는 것(`EVALUATION_CONFLICTS`)뿐이다."""
    paths = _app().openapi()["paths"]

    conflicting = [
        (path, method)
        for path, operations in paths.items()
        for method, operation in operations.items()
        if "409" in operation["responses"]
    ]

    assert {each for each in conflicting if each in ADMIN_CONFLICTS} == ADMIN_CONFLICTS
    assert [each for each in conflicting if each not in ADMIN_CONFLICTS] == [
        *CHANNEL_OPERATIONS,
        ("/runs/{run_id}/stop", "post"),
        *END_USER_OPERATIONS,
        ("/end-user/runs/{run_id}/stop", "post"),
    ]


def test_결정_본문이_판별자_decision_의_이름_있는_유니온이고_허가와_거부가_섞이지_않는다() -> None:
    """생성 타입이 "사유 있는 허가"를 허용하지 않는다(스토리 65). 판별자에도 기본값이 없어
    `decision` 이 required 다 — 있으면 계약은 선택이라 말하고 서버는 판별자 없는 본문을 거부한다
    (명세 검토의 프로브). 멤버의 설명은 한 줄이다."""
    schemas = _app().openapi()["components"]["schemas"]
    decision = schemas["Decision"]

    assert _members(decision) == ["#/components/schemas/Approve", "#/components/schemas/Deny"]
    assert decision["discriminator"] == {
        "propertyName": "decision",
        "mapping": {
            "approve": "#/components/schemas/Approve",
            "deny": "#/components/schemas/Deny",
        },
    }
    approve, deny = schemas["Approve"], schemas["Deny"]
    assert set(approve["required"]) == set(approve["properties"]) == {"decision", "pause_index"}
    assert (
        set(deny["required"])
        == set(deny["properties"])
        == {
            "decision",
            "reason",
            "pause_index",
        }
    )
    assert approve["properties"]["decision"]["const"] == "approve"
    assert deny["properties"]["decision"]["const"] == "deny"
    for member in (approve, deny):
        assert member["additionalProperties"] is False
        assert "\n" not in member["description"]


def test_결정의_자리는_두_멤버에_같은_0_이상_정수이고_트레이스_상세의_인덱스라고_말한다() -> None:
    """생성 클라이언트가 자리를 빠뜨린 결정을 타입으로 막는다(ADR 0014 의 2026-09-28 이력). 필드에는
    독스트링을 둘 자리가 없어 설명이 스키마의 `description` 에 실린다. 자리를 어디서 세는지 모르면
    클라이언트는 그 값을 만들 수 없다."""
    schemas = _app().openapi()["components"]["schemas"]

    for name in ("Approve", "Deny"):
        pause_index = schemas[name]["properties"]["pause_index"]
        assert pause_index["type"] == "integer", name
        assert pause_index["minimum"] == 0, name
        assert "default" not in pause_index, name
        assert "events" in pause_index["description"], name
        assert "\n" not in pause_index["description"], name
    assert (
        schemas["Approve"]["properties"]["pause_index"]
        == (schemas["Deny"]["properties"]["pause_index"])
    )


def test_채널에는_승인_요청을_읽는_경로가_없다() -> None:
    """관찰은 관리의 일이다(ADR 0014). 시작한 쪽은 스트림 마지막의 `run_paused` 에서, 운영자는 관리
    API 의 트레이스 상세에서 무엇을 승인하는지 본다(스토리 25)."""
    paths = _app().openapi()["paths"]

    channel = {
        path: set(operations) for path, operations in paths.items() if path.startswith("/runs")
    }

    assert channel == {
        "/runs": {"post"},
        "/runs/{run_id}/approval": {"post"},
        "/runs/{run_id}/continuation": {"post"},
        "/runs/{run_id}/subscription": {"get"},
        "/runs/{run_id}/stop": {"post"},
    }


def test_계약의_제목과_설명이_관리와_채널을_함께_말한다() -> None:
    """옛 머리의 "읽기 전용이고 실행을 일으키지 않는다"는 채널이 붙는 순간 거짓이다(스토리 63)."""
    info = _app().openapi()["info"]

    assert "관리" in info["description"]
    assert "채널" in info["description"]
    assert "읽기 전용" not in info["title"] + info["description"]
    assert info["title"] != "Agent OS 관리 API"


# 이어 가기 — 끝난 실행을 가리켜 새 실행을 일으킨다(ADR 0022). 채널은 앞 실행을 먼저 확인하지 않고
# core 가 던진 타입을 표가 옮긴다(`.claude/rules/channel.md`). 판정 순서는 core 테스트가 고정하고
# 여기서는 경로, 스트림, 상태 코드와 봉투, 계약을 잰다.

CONTINUATION = f"/runs/{STORED}/continuation"


def _finished_stored(agent: str = "echo", principal: Principal = PRINCIPAL) -> FakeTrace:
    """채널을 지나지 않고 트레이스에 둔 끝난 실행 하나."""
    started = RunStarted(
        run_id=STORED, ts=T0, agent=AgentName(agent), request="2+3?", principal=principal
    )
    return _stored(started, RunFinished(run_id=STORED, ts=T0, output="5"))


async def _continue(client: AsyncClient, run_id: str, body: Mapping[str, Json]) -> Response:
    return await client.post(f"/runs/{run_id}/continuation", json=body, headers=OPERATOR)


async def test_이어_가기는_같은_SSE_스트림이고_첫_이벤트가_앞_실행을_든_run_started_다() -> None:
    """프레임이 트레이스 한 줄과 글자로 같고(스토리 23), 새 실행은 새 식별자다."""
    trace = _finished_stored()

    async with _serving(_app(trace=trace)) as client:
        response = await _continue(client, STORED, _start("echo", "그럼?"))

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    frames = _frames(response.text)
    assert _types(frames) == ["run_started", "run_finished"]
    started = json.loads(frames[0])
    assert started["previous_run"] == STORED
    assert started["run_id"] == "run-1"
    assert started["request"] == "그럼?"
    assert started["shortcuts"] is None
    assert frames == trace.lines[2:]


async def test_채널로_시작한_실행을_이어_가면_시작_이벤트가_앞_실행을_가리키는_지도다() -> None:
    """지도는 core 한 자리가 짓는다. 위 사례의 저장된 실행은 지도가 없는 옛 실행이라 없음이 이어진다
    (end-user-continuation 명세 "바로가기")."""
    async with _serving(_app()) as client:
        first = await client.post("/runs", json=_start("echo"), headers=OPERATOR)
        response = await _continue(client, "run-1", _start("echo", "그럼?"))

    assert json.loads(_frames(first.text)[0])["shortcuts"] == {}
    assert json.loads(_frames(response.text)[0])["shortcuts"] == {"echo": "run-1"}


def _long_finished_stored() -> FakeTrace:
    """원문 교환이 core 의 기본 한도 20,000자를 하나 넘는 끝난 실행. 이어 가면 런타임이 요약한다."""
    started = RunStarted(
        run_id=STORED, ts=T0, agent=AgentName("echo"), request="요" * 20_000, principal=PRINCIPAL
    )
    return _stored(started, RunFinished(run_id=STORED, ts=T0, output="답"))


async def test_런타임이_요약하면_요약_이벤트가_스트림의_둘째_프레임이고_트레이스의_줄과_같다() -> (
    None
):
    """쓰기만 하고 흘리지 않으면 CLI 가 스트림에서 센 안내 줄의 자리가 하나 밀린다(스토리 24, 명세
    검토)."""
    trace = _long_finished_stored()
    model = FakeChatModel(messages=iter([AIMessage(content="요약 글")]))

    async with _serving(_app(trace=trace, model=model)) as client:
        response = await _continue(client, STORED, _start("echo", "그럼?"))

    assert response.status_code == 200
    frames = _frames(response.text)
    assert _types(frames) == ["run_started", "conversation_summarized", "run_finished"]
    summarized = json.loads(frames[1])
    assert summarized["summary"] == "요약 글"
    assert summarized["last_covered_run"] == STORED
    assert frames == trace.lines[2:]


async def test_요약_실패는_200_스트림_안의_run_failed_다() -> None:
    """첫 이벤트 run_started 는 이미 나갔다(스토리 15). 요약 이벤트는 없다."""
    trace = _long_finished_stored()
    model = FakeChatModel(messages=_failing_replies())

    async with _serving(_app(trace=trace, model=model)) as client:
        response = await _continue(client, STORED, _start("echo", "그럼?"))

    assert response.status_code == 200
    frames = _frames(response.text)
    assert _types(frames) == ["run_started", "run_failed"]
    assert "대화 요약" in json.loads(frames[-1])["error"]
    assert frames == trace.lines[2:]


async def test_없는_앞_실행과_없는_에이전트는_404_봉투이고_메시지가_가른다() -> None:
    """앞 실행이 없는 것과 요청한 에이전트가 없는 것은 같은 `Absent` 이고 메시지가 가른다."""
    trace = _finished_stored()

    async with _serving(_app(trace=trace)) as client:
        no_run = await _continue(client, "nobody-1", _start("echo"))
        no_agent = await _continue(client, STORED, _start("nobody"))

    for response, word in ((no_run, "nobody-1"), (no_agent, "nobody")):
        assert response.status_code == 404
        body = response.json()
        assert body["code"] == "not_found"
        assert word in body["message"]
    assert trace.lines == trace.lines[:2]


@pytest.mark.parametrize(
    ("trace", "disabled", "word"),
    [
        pytest.param(_finished_stored(principal=Principal("bob")), None, "주체", id="다른 주체"),
        pytest.param(
            _stored(_stored_start("echo"), _stored_pause()), None, "paused", id="끝나지 않음"
        ),
        pytest.param(_finished_stored(), "echo", "꺼진", id="꺼짐"),
    ],
)
async def test_다른_주체와_끝나지_않음과_꺼짐은_409_봉투이고_트레이스가_생기지_않는다(
    trace: FakeTrace, disabled: str | None, word: str
) -> None:
    """에러 코드는 늘지 않고 `conflict` 의 뜻이 는다(스토리 28). 메시지가 가른다 — 남의 실행, 끝나지
    않은 실행의 상태, 꺼진 것의 이름이다."""
    before = list(trace.lines)
    app = _app(trace=trace)

    async with _serving(app) as client:
        if disabled is not None:
            await _set_enabled(client, "agent", disabled, enabled=False)
        response = await _continue(client, STORED, _start("echo"))

    assert response.status_code == 409
    body = response.json()
    assert body["code"] == "conflict"
    assert word in body["message"]
    assert "bob" not in body["message"]
    assert trace.lines == before


async def test_고리가_깨지면_500_봉투이고_message_가_그_PluginError_의_문구다() -> None:
    """요청이 가리킨 앞 실행은 있지만 그것이 가리키는 실행이 없다. 서버의 기록이 깨진 것이라 404 가
    아니다(ADR 0022). 문구는 어느 실행이 없는지 든다(스토리 46)."""
    started = RunStarted(
        run_id=STORED,
        ts=T0,
        agent=AgentName("echo"),
        request="2+3?",
        principal=PRINCIPAL,
        previous_run=RunId("vanished-1"),
    )
    trace = _stored(started, RunFinished(run_id=STORED, ts=T0, output="5"))
    before = list(trace.lines)

    async with _serving(_app(trace=trace)) as client:
        response = await _continue(client, STORED, _start("echo"))

    assert response.status_code == 500
    body = response.json()
    assert body["code"] == "internal_error"
    assert "vanished-1" in body["message"]
    assert body["message"] != INTERNAL_MESSAGE
    assert trace.lines == before


async def test_패턴을_어기는_앞_실행은_422이고_트레이스_포트가_불리지_않는다() -> None:
    """경로의 식별자는 `traces/{run_id}.jsonl` 로 조립되는 원격 입력이다(스토리 27)."""
    trace = _finished_stored()
    before = list(trace.lines)

    async with _serving(_app(trace=trace)) as client:
        for run_id in ESCAPING_RUN_IDS:
            response = await _continue(client, run_id, _start("echo"))

            assert response.status_code == 422, run_id
            fields = [violation["field"] for violation in response.json()["violations"]]
            assert fields == ["path.run_id"], run_id
    assert trace.reads == []
    assert trace.lines == before


@pytest.mark.parametrize("extra", ["principal", "model", "previous_run"])
async def test_이어_가기_본문에_추가_필드를_실으면_무시하지_않고_422다(extra: str) -> None:
    """본문은 `POST /runs` 의 것 그대로다. 앞 실행은 경로에 있지 본문에 없다."""
    trace = _finished_stored()

    async with _serving(_app(trace=trace)) as client:
        response = await _continue(client, STORED, {**_start("echo"), extra: "x"})

    assert response.status_code == 422
    fields = [violation["field"] for violation in response.json()["violations"]]
    assert fields == [f"body.{extra}"]
    assert trace.reads == []


async def test_이어_가기_경로와_결정_경로는_서로_가로채지_않는다() -> None:
    """`verbatim` 이 슬래시까지 잡으므로 접미사 없는 경로를 결정 경로 앞에 두면 `{id}/approval` 을
    통째로 잡는다(명세 검토). 고유한 접미사 둘이라 각 요청이 제 라우트에 닿는다."""
    trace = _stored(_stored_start(), _stored_pause())

    async with _serving(_app(trace=trace)) as client:
        decided = await _decide(client, STORED, APPROVE)
        misrouted = await _continue(client, STORED, APPROVE)

    assert decided.status_code == 200
    assert _types(_frames(decided.text))[0] == "approval_granted"
    assert misrouted.status_code == 422
    fields = {violation["field"] for violation in misrouted.json()["violations"]}
    assert {"body.agent", "body.request"} <= fields


# 계약 — 이어 가기 경로


def test_이어_가기_라우트가_지은_operation_id_와_봉투_에러_문서와_같은_본문을_든다() -> None:
    """본문은 `StartRun` 그대로라 새 본문 컴포넌트가 없다. 409 의 설명은 채널 라우트들이 나눠 쓰는
    공유 설명이고 다른 주체를 덮는다(명세 검토)."""
    operation = _app().openapi()["paths"]["/runs/{run_id}/continuation"]["post"]
    envelope = {"$ref": "#/components/schemas/ErrorEnvelope"}

    assert operation["operationId"] == "continue_run"
    errors = {status for status in operation["responses"] if not status.startswith("2")}
    assert errors == {"401", "403", "404", "409", "422", "500"}
    for status in errors:
        content = operation["responses"][status]["content"]
        assert set(content) == {"application/json"}, status
        assert content["application/json"]["schema"] == envelope, status
    assert "주체" in operation["responses"]["409"]["description"]
    run_id = next(p for p in operation["parameters"] if p["name"] == "run_id")
    assert run_id["in"] == "path"
    assert run_id["schema"]["pattern"] == RUN_ID_PATTERN
    body = operation["requestBody"]["content"]["application/json"]["schema"]
    assert body == {"$ref": "#/components/schemas/StartRun"}


def test_공유_409_설명은_모든_채널_라우트에서_같고_상태와_주체를_함께_말한다() -> None:
    """운영자 채널의 다섯과 최종 사용자 면의 다섯이 같은 설명을 나눠 쓴다. 최종 사용자 면의 꺼짐은
    메시지만 고정 문구이고 설명은 공유 설명 그대로다(ADR 0017 이력)."""
    paths = _app().openapi()["paths"]

    descriptions = {
        paths[path][method]["responses"]["409"]["description"]
        for path, method in (*CHANNEL_OPERATIONS, *END_USER_OPERATIONS, *STOP_OPERATIONS)
    }

    assert len(descriptions) == 1
    description = descriptions.pop()
    assert "상태" in description
    assert "주체" in description


async def test_운영자_채널의_시작과_결정은_로그인_요구를_따지지_않고_지금처럼_부른다() -> None:
    """관리 화면에서 시작한 실행에는 로그인 요구가 없다(ADR 0060). 시작이 따지면 승인 대상에 닿기
    전에 실패하고, 결정이 따지면 승인해도 도구를 부르지 못한다."""
    plugins = FakePlugins()
    plugins.require_login = frozenset({Rule(server=None, tool="add")})

    async with _serving(_app(plugins=plugins)) as client:
        started = await client.post("/runs", json=_start("gated"), headers=OPERATOR)
        first = _frames(started.text)
        run_id = json.loads(first[0])["run_id"]
        decided = await client.post(f"/runs/{run_id}/approval", json=_approve(1), headers=OPERATOR)

    assert _types(first) == ["run_started", "run_paused"]
    rest = _frames(decided.text)
    assert _types(rest) == ["approval_granted", "run_resumed", "tool_called", "run_finished"]
    assert json.loads(rest[2])["ok"] is True


# 조각 — 모델이 쓰고 있는 글(ADR 0075, answer-streaming 티켓 07). 합치는 규칙과 조각의 모양은
# 최종 사용자 면과 같은 것이라 `test_end_user.py` 가 잰다. 여기서는 운영자 채널이 조각을 싣는지,
# 이벤트의 `id` 가 트레이스의 자리인지, 다시 연결한 쪽이 같은 글을 받는지를 잰다. 조각의 수는
# 받는 쪽이 느리면 합쳐지므로 단언하지 않는다. 합치는 규칙을 보는 시험만 수를 본다.

ANSWER = "규정에 따르면 가능합니다"
PIECES = ("규정에 ", "따르면 ", "가능합니다")


def _speaking_model(*, gate: Gate | None = None, pieces: Sequence[str] = PIECES) -> FakeChatModel:
    """`pieces` 를 이은 글로 답한다. `gate` 를 주면 조각 2개를 낸 뒤 그 문에서 기다린다."""
    gates: dict[int, Gate] = {} if gate is None else {2: gate}
    reply = Reply(AIMessage(content="".join(pieces)), pieces=pieces, gates=gates)
    return FakeChatModel(messages=iter([reply]))


def _writings(frames: Sequence[tuple[int | None, str]]) -> list[tuple[str, str]]:
    """조각 메시지들의 (`part`, `text`)."""
    messages = [json.loads(data) for _, data in frames]
    return [(m["part"], m["text"]) for m in messages if m["type"] == "writing"]


def _screen(frames: Sequence[tuple[int | None, str]]) -> str:
    """받은 조각만으로 화면이 모은 글. `start` 는 새 글이고 `more` 는 이어 붙이고 `so_far` 는 서버가
    든 글로 바꾼다."""
    text = ""
    for part, piece in _writings(frames):
        text = text + piece if part == "more" else piece
    return text


def _only_events(frames: Sequence[tuple[int | None, str]]) -> list[tuple[int | None, str]]:
    """조각을 뺀 이벤트의 프레임들."""
    return [frame for frame in frames if frame[0] is not None]


def _traced(trace: FakeTrace, frames: Sequence[tuple[int | None, str]]) -> None:
    """이벤트의 프레임이 트레이스의 줄과 같은 글자이고 `id` 가 그 줄의 자리다."""
    for index, data in _only_events(frames):
        assert index is not None
        run_id = RunId(str(json.loads(data)["run_id"]))
        assert data == trace.events_of(run_id)[index].model_dump_json()


async def test_결정의_응답은_결정_이벤트의_순번부터다() -> None:
    trace = FakeTrace()
    async with _serving(_app(trace=trace)) as client:
        started = await client.post("/runs", json=_start("gated"), headers=OPERATOR)
        run_id = str(json.loads(_frames(started.text)[0])["run_id"])
        decided = await _decide(client, run_id, _approve(1))

    assert [index for index, _ in _numbered(started.text)] == [0, 1], (
        "이벤트 프레임의 id 는 트레이스의 자리"
    )
    frames = _numbered(decided.text)
    assert [index for index, _ in frames] == list(range(2, len(trace.lines)))
    assert _types([data for _, data in frames])[0] == "approval_granted"
    _traced(trace, frames)


@pytest.mark.parametrize("route", ["start", "continuation", "decision"])
async def test_실행을_일으키는_응답은_표시한_답을_조각으로_싣고_조각에는_id_가_없다(
    route: str,
) -> None:
    """시작, 이어 가기, 결정의 응답이 이벤트 사이에 `writing` 을 싣는다. 응답은 처음부터 붙어 있어
    `so_far` 없이 `start` 로 시작한다. 조각 프레임에 `id:` 가 없는 것은 `_numbered` 가 본다."""
    trace = _finished_stored() if route == "continuation" else FakeTrace()
    app = _app(trace=trace, model=_speaking_model())

    async with _serving(app) as client:
        if route == "start":
            response = await client.post("/runs", json=_start("speaking"), headers=OPERATOR)
        elif route == "continuation":
            response = await _continue(client, "stored-1", _start("speaking"))
        else:
            paused = await client.post("/runs", json=_start("confirming"), headers=OPERATOR)
            run_id = str(json.loads(_frames(paused.text)[0])["run_id"])
            response = await _decide(client, run_id, _approve(1))

    frames = _numbered(response.text)
    assert _writings(frames)[0][0] == "start"
    assert {part for part, _ in _writings(frames)[1:]} <= {"more"}
    assert _screen(frames) == ANSWER
    assert _types([data for _, data in frames])[-1] == "run_finished"
    events = [index for index, _ in frames if index is not None]
    assert events == sorted(set(events))
    _traced(trace, frames)


async def test_운영자_채널도_막힌_받는_쪽은_조각이_합쳐지고_풀리면_같은_글을_받는다() -> None:
    """합치는 규칙은 최종 사용자 면과 같다. 막힌 받는 쪽이 풀리면 조각의 수는 줄고 글은 같다."""
    pieces = tuple(f"{n} " for n in range(50))
    first, last = Gate(), Gate()
    reply = Reply(
        AIMessage(content="".join(pieces)), pieces=pieces, gates={0: first, len(pieces): last}
    )
    app = _app(model=FakeChatModel(messages=iter([reply])))
    wire = _Wire(_start("speaking"))

    async with _lifespan(app):
        call = asyncio.create_task(app(_scope(), wire.receive, wire.send))
        await _until(lambda: wire.numbered() != [])
        wire.hold()
        first.open()
        async with asyncio.timeout(5):
            await last.reached.wait()
        wire.release()
        last.open()
        async with asyncio.timeout(5):
            await call

    frames = wire.numbered()
    assert _screen(frames) == "".join(pieces)
    assert _writings(frames)[0][0] == "start"
    assert len(_writings(frames)) < len(pieces) // 2


# 다시 연결 — `GET /runs/{run_id}/subscription`(ADR 0075). 첫 걸음의 판정은 core 의 자기 실행
# 읽기이고 최종 사용자 면의 구독과 같은 자리다(`test_end_user.py`).


def _subscription_path(run_id: str) -> str:
    return f"/runs/{run_id}/subscription"


async def _resubscribe(client: AsyncClient, run_id: str, last: str | None = None) -> Response:
    headers = dict(OPERATOR)
    if last is not None:
        headers["Last-Event-ID"] = last
    return await client.get(_subscription_path(run_id), headers=headers)


def _ended(status: str) -> Event:
    """`stored-1` 의 결말 하나."""
    if status == "finished":
        return RunFinished(run_id=STORED, ts=T0, output="끝")
    if status == "failed":
        return RunFailed(run_id=STORED, ts=T0, error="실패")
    return _stored_pause()


@pytest.mark.parametrize("status", ["finished", "failed", "paused"])
@pytest.mark.parametrize("last", [None, "0", "1"])
async def test_결말_있는_실행의_구독은_Last_Event_ID_다음부터_보내고_닫는다(
    status: str, last: str | None
) -> None:
    """남은 이벤트를 보내고 닫는다. 붙을 실시간 전달이 없어 `so_far` 도 없다. 마지막 자리를 들고
    온 것은 보낼 것이 없는 정상 요청이다. 일시정지도 같다."""
    trace = _stored(_stored_start(), _ended(status))

    async with _serving(_app(trace=trace)) as client:
        response = await _resubscribe(client, STORED, last)

    assert response.status_code == 200, "결말 있는 실행의 구독은 열린다"
    start = 0 if last is None else int(last) + 1
    assert _numbered(response.text) == [(n, trace.lines[n]) for n in range(start, 2)], (
        "Last-Event-ID 다음 자리부터 보낸다"
    )


async def test_도는_실행에_붙은_구독은_놓친_이벤트와_so_far_하나와_이어지는_조각을_받는다() -> None:
    """`so_far` 는 든 글 전부이고 하나뿐이다. 그 뒤의 조각을 이으면 처음부터 받은 쪽과 글이 같다."""
    gate = Gate()
    trace = FakeTrace()
    app = _app(trace=trace, model=_speaking_model(gate=gate))
    starting = _Wire(_start("speaking"))
    subscribing = _Wire()

    async with _lifespan(app):
        start = asyncio.create_task(app(_scope(), starting.receive, starting.send))
        async with asyncio.timeout(5):
            await gate.reached.wait()
        scope = _scope("GET", _subscription_path("run-1"))
        subscribe = asyncio.create_task(app(scope, subscribing.receive, subscribing.send))
        await _until(lambda: _writings(subscribing.numbered()) != [])
        assert _ids(subscribing.numbered()) == [(0, "run_started"), (None, "writing")]
        assert _writings(subscribing.numbered()) == [("so_far", "".join(PIECES[:2]))]
        gate.open()
        async with asyncio.timeout(5):
            await start
            await subscribe

    assert _writings(subscribing.numbered())[1:] == [("more", PIECES[2])]
    assert _screen(subscribing.numbered()) == _screen(starting.numbered()) == ANSWER
    assert _only_events(subscribing.numbered()) == _only_events(starting.numbered())


async def test_도는_실행에_마지막_자리를_들고_붙으면_든_글이_비어도_so_far_부터_받는다() -> None:
    """트레이스에서 보낼 것이 없어 `so_far` 뒤에 실시간 전달만 온다. 모델이 답을 쓰기 전이라 든
    글은 비었다."""
    model = _gated_model()
    app = _app(model=model)
    starting = _Wire(_start("asking"))
    subscribing = _Wire()

    async with _lifespan(app):
        start = asyncio.create_task(app(_scope(), starting.receive, starting.send))
        await _until(lambda: starting.numbered() != [])
        scope = _scope("GET", _subscription_path("run-1"))
        scope["headers"] = [*scope["headers"], (b"last-event-id", b"0")]
        subscribe = asyncio.create_task(app(scope, subscribing.receive, subscribing.send))
        try:
            await _until(lambda: subscribing.numbered() != [], within=2)
        except TimeoutError:
            pytest.fail("든 글이 비어도 so_far 를 먼저 보내야 한다")
        assert _writings(subscribing.numbered()) == [("so_far", "")]
        model.gate.set()
        async with asyncio.timeout(5):
            await start
            await subscribe

    assert _ids(subscribing.numbered()) == [
        (None, "writing"),
        (1, "llm_called"),
        (2, "run_finished"),
    ]


async def test_구독이_트레이스를_읽는_바로_그때_실행이_움직여도_빠짐도_중복도_없다() -> None:
    """트레이스 읽기와 실행 중 목록 보기 사이에 await 가 없다. 읽는 바로 그 자리에서 모델의 문을
    연다 — 둘 사이에 await 가 끼면 실행이 그 틈에 결말까지 가 실행 중 목록을 떠나고, 구독은 앞서
    읽은 트레이스와 빈 실행 중 목록을 보고 409 를 낸다."""
    model = _gated_model()
    trace = FakeTrace()
    app = _app(model=model, trace=trace)
    starting = _Wire(_start("asking"))
    subscribing = _Wire()

    async with _lifespan(app):
        start = asyncio.create_task(app(_scope(), starting.receive, starting.send))
        await _until(lambda: starting.numbered() != [])
        trace.on_read = model.gate.set
        scope = _scope("GET", _subscription_path("run-1"))
        subscribe = asyncio.create_task(app(scope, subscribing.receive, subscribing.send))
        async with asyncio.timeout(5):
            await start
            await subscribe

    assert subscribing.sent[0]["status"] == 200, "읽는 바로 그때 움직인 실행의 구독은 열린다"
    assert _only_events(subscribing.numbered()) == _only_events(starting.numbered()), (
        "트레이스를 읽는 바로 그때 움직인 실행에서도 빠짐이 없다"
    )


@pytest.mark.parametrize("blocked", [False, True])
async def test_구독이_떠나면_붙은_줄이_닫힌다(
    monkeypatch: pytest.MonkeyPatch, *, blocked: bool
) -> None:
    """연결이 끊기면 붙은 자리가 정리된다. 줄을 닫는 것은 의존성의 정리라 받는 쪽이 막힌 채 떠나도
    닫힌다. 닫지 않은 줄은 이벤트가 1,000 개 쌓일 때까지 실행이 계속 넣는다. 막힌 갈래는 첫 send
    부터 막고, 줄이 닫힌 것을 본 뒤에 풀어 그 호출을 끝낸다."""
    closed: list[Backlog] = []
    original = Backlog.close

    def close(backlog: Backlog) -> None:
        closed.append(backlog)
        original(backlog)

    monkeypatch.setattr(Backlog, "close", close)
    model = _gated_model()
    app = _app(model=model)
    starting = _Wire(_start("asking"))
    subscribing = _Wire()

    async with _lifespan(app):
        start = asyncio.create_task(app(_scope(), starting.receive, starting.send))
        await _until(lambda: starting.numbered() != [])
        scope = _scope("GET", _subscription_path("run-1"))
        if blocked:
            subscribing.hold()
        subscribe = asyncio.create_task(app(scope, subscribing.receive, subscribing.send))
        await asyncio.sleep(0.05)
        assert closed == []
        subscribing.leave()
        with contextlib.suppress(TimeoutError):
            await _until(lambda: len(closed) == 1)
        assert len(closed) == 1, "떠난 구독의 줄이 닫히지 않았다"
        subscribing.release()
        async with asyncio.timeout(5):
            await subscribe
        model.gate.set()
        async with asyncio.timeout(5):
            await start


async def test_결말이_없고_이_서버가_맡지_않은_실행의_구독은_스트림_없이_409다() -> None:
    """서버가 다시 떠 사라졌거나 다른 프로세스가 돌리는 실행이다. 화면은 트레이스를 다시 읽는
    길로 돌아간다."""
    trace = _stored(_stored_start())

    async with _serving(_app(trace=trace)) as client:
        response = await _resubscribe(client, STORED)

    assert response.status_code == 409, "이 서버가 맡지 않은 실행의 구독은 409"
    assert response.headers["content-type"] == "application/json"
    assert "맡아 돌리는 실행이 아니다" in response.json()["message"]


async def test_최종_사용자의_실행은_결정과_같이_구독도_409다() -> None:
    started = _stored_start().model_copy(update={"principal": Principal("https://shop|alice")})
    trace = _stored(started, _ended("finished"))

    async with _serving(_app(trace=trace)) as client:
        response = await _resubscribe(client, STORED)

    assert response.status_code == 409, "남의 실행의 구독은 409"
    assert "주체" in response.json()["message"]


async def test_없는_실행의_구독은_404다() -> None:
    async with _serving(_app()) as client:
        response = await _resubscribe(client, "missing-1")

    assert response.status_code == 404, "없는 실행의 구독은 404"
    assert response.json()["code"] == "not_found"


@pytest.mark.parametrize("last", ["-1", "1.5", "abc", "1" * 13, ""])
async def test_형식에_맞지_않는_Last_Event_ID_는_422이고_그_헤더를_가리킨다(last: str) -> None:
    trace = _stored(_stored_start(), _ended("finished"))

    async with _serving(_app(trace=trace)) as client:
        response = await _resubscribe(client, STORED, last)

    assert response.status_code == 422, "형식이 틀린 Last-Event-ID 의 구독은 422"
    assert [v["field"] for v in response.json()["violations"]] == ["header.last-event-id"]
    assert trace.reads == []


async def test_트레이스의_마지막보다_큰_Last_Event_ID_는_409다() -> None:
    trace = _stored(_stored_start(), _ended("finished"))

    async with _serving(_app(trace=trace)) as client:
        response = await _resubscribe(client, STORED, "2")

    assert response.status_code == 409, "마지막 자리보다 큰 Last-Event-ID 는 409"
    assert "Last-Event-ID 2" in response.json()["message"]


async def test_패턴을_어기는_실행_식별자의_구독은_422이고_트레이스를_읽지_않는다() -> None:
    trace = FakeTrace()

    async with _serving(_app(trace=trace)) as client:
        response = await client.get(_subscription_path("stored-1%0A"), headers=OPERATOR)

    assert response.status_code == 422, "패턴을 어긴 실행 식별자의 구독은 422"
    assert trace.reads == []


# 멈추기 — `POST /runs/{run_id}/stop`(answer-streaming 티켓 11, ADR 0075). 결말은 이 요청의 응답이
# 아니라 이미 열린 스트림으로 온다. 최종 사용자 면과 나눠 쓰는 판정은 `test_end_user.py` 가 더 잰다.

ENDED_RUN = "이미 끝난 실행이다"
PAUSED_RUN = "승인을 기다리며 멈춘 실행이다"
NOT_DRIVEN = "이 서버가 맡아 돌리는 실행이 아니다"


def _stop_path(run_id: str) -> str:
    return f"/runs/{run_id}/stop"


async def test_운영자의_멈추기는_202이고_두_스트림이_멈춘_계정을_든_끝남을_받는다() -> None:
    """남이 시작한 실행도 멈춘다. 멈춘 계정은 시작한 계정이 아니라 요청을 보낸 계정이다."""
    gate = asyncio.Event()
    tools = ScopedTools(connection=lambda servers: GatedConnection(servers, gate))
    trace = FakeTrace()
    app = _app(trace=trace, tools=tools)
    starting = _Wire(_start("adding"))
    subscribing = _Wire()

    async with _serving(app) as client:
        start = asyncio.create_task(app(_scope(), starting.receive, starting.send))
        await _until(lambda: tools.calls != [])
        scope = _scope("GET", _subscription_path("run-1"))
        subscribe = asyncio.create_task(app(scope, subscribing.receive, subscribing.send))
        await _until(lambda: subscribing.numbered() != [])
        response = await client.post(_stop_path("run-1"), headers=operator_cookie(name="lee.sun"))
        async with asyncio.timeout(5):
            await start
            await subscribe

    assert (response.status_code, response.content) == (202, b"")
    assert _only_events(starting.numbered())[-1] == (1, trace.lines[-1])
    assert _only_events(subscribing.numbered())[-1] == (1, trace.lines[-1])
    started, finished = trace.events_of(RunId("run-1"))
    assert isinstance(started, RunStarted)
    assert isinstance(finished, RunFinished)
    assert started.requesting_account == "kim.min"
    assert finished.stopped is not None
    assert finished.stopped.account == "lee.sun"
    assert finished.stopped.cut_tools == ("add",)


@pytest.mark.parametrize(
    ("status", "message"),
    [
        ("finished", ENDED_RUN),
        ("failed", ENDED_RUN),
        ("paused", PAUSED_RUN),
        ("unfinished", NOT_DRIVEN),
    ],
)
async def test_돌지_않는_운영자_실행의_멈추기는_409이고_트레이스가_그대로다(
    status: str, message: str
) -> None:
    rest = () if status == "unfinished" else (_ended(status),)
    trace = _stored(_stored_start(), *rest)
    before = list(trace.lines)

    async with _serving(_app(trace=trace)) as client:
        response = await client.post(_stop_path(STORED), headers=OPERATOR)

    assert (response.status_code, response.json()["message"]) == (409, message)
    assert trace.lines == before


async def test_운영자_채널의_멈추기는_최종_사용자의_실행이면_409이고_없는_실행이면_404다() -> None:
    """운영자는 최종 사용자의 실행을 멈추지 못한다. 결정·구독과 같은 core 의 판정이다."""
    foreign = _stored_start().model_copy(update={"principal": Principal("https://shop|alice")})
    trace = _stored(foreign)

    async with _serving(_app(trace=trace)) as client:
        theirs = await client.post(_stop_path(STORED), headers=OPERATOR)
        missing = await client.post(_stop_path("no-such-run"), headers=OPERATOR)

    assert (theirs.status_code, theirs.json()["code"]) == (409, "conflict")
    assert theirs.json()["message"] != NOT_DRIVEN, "남의 실행의 상태를 말했다"
    assert missing.status_code == 404


async def test_패턴을_어기는_실행_식별자의_멈추기는_422이고_트레이스를_읽지_않는다() -> None:
    trace = FakeTrace()

    async with _serving(_app(trace=trace)) as client:
        response = await client.post(_stop_path("stored-1%0A"), headers=OPERATOR)

    assert response.status_code == 422
    assert trace.reads == []


def test_운영자의_멈추기_경로는_본문_없이_202이고_봉투_에러_문서를_든다() -> None:
    operation = _app().openapi()["paths"]["/runs/{run_id}/stop"]["post"]
    envelope = {"$ref": "#/components/schemas/ErrorEnvelope"}

    assert operation["operationId"] == "stop_run"
    assert "requestBody" not in operation
    assert set(operation["responses"]) == {"202", "401", "403", "404", "409", "422", "500"}
    assert "content" not in operation["responses"]["202"]
    for status in ("401", "403", "404", "409", "422", "500"):
        content = operation["responses"][status]["content"]
        assert content == {"application/json": {"schema": envelope}}, status
    run_id = next(p for p in operation["parameters"] if p["name"] == "run_id")
    assert run_id["schema"]["pattern"] == RUN_ID_PATTERN
