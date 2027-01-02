"""최종 사용자 경로. 사이트가 서명한 토큰으로 자기 실행을 시작·결정·구독하고 이어 간다(ADR 0023).

번호만 쓴 "스토리 N" 은 end-user-channel 명세의 번호다. 이어 가기를 더한 end-user-continuation 의
것은 명세 이름을 붙여 적는다.

주 이음매는 채널 라우터 테스트와 같다 — `create_app()` 에 가짜 포트를 주입하고 httpx `ASGITransport`
로 밀며, 앱의 수명은 테스트 본문의 `async with` 로 연다(`.claude/rules/tests.md`). 토큰은 테스트가
`cryptography` 로 만든 키로 직접 서명한다(`tests/signing.py`). 둘째 구동자(같은 앱을 ASGI 로 직접
부르는 것)는 스트림의 수명에 쓴다 — 도는 실행에 구독이 붙는 것, 구독이 떠나거나 실행이 타임아웃으로
실행 중 목록을 떠나는 것, 토큰이 만료돼도 열린 스트림이 끊기지 않는 것(`.claude/rules/http.md` 의
예외), 결말 전에 오는 프레임.

바깥 행동만 본다. 상태 코드와 봉투, 프레임의 `data` 와 `id`, 트레이스에 남은 이벤트, 서버 기록의 한
줄이다. 실행 중 목록의 자료 구조는 보지 않는다. 판정 순서는 core 테스트(`tests/core/test_run.py` 의
"결정의 주체" 절)가 고정하고 여기서는 면의 번역과 조립을 잰다.
"""

import asyncio
import contextlib
import io
import json
from collections.abc import AsyncGenerator, AsyncIterator, Callable, Iterator, Mapping, Sequence
from contextlib import AbstractAsyncContextManager, asynccontextmanager
from datetime import UTC, datetime, timedelta
from pathlib import Path

import anyio
import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient, Response
from langchain_core.messages import AIMessage
from langchain_core.messages.tool import ToolCall as LangchainToolCall
from starlette.types import Message, Scope
from tests.fake_accounts import UnusedAccounts, operator_cookie
from tests.fake_backups import BACKUP_INPUTS, UnusedBackups
from tests.fake_chat_model import Failure, FakeChatModel, Gate, GatedModel, Reply
from tests.fake_checks import UnusedToolChecks
from tests.fake_database import FakeDatabase
from tests.fake_evaluations import UnusedEvaluations, UnusedEvaluationTraces, UnusedWorkerLock
from tests.fake_models import DEFAULT_MODEL, FakeModels, model_manifest
from tests.fake_schedules import FakeSchedules
from tests.mcp_http import serving
from tests.signing import AUDIENCE, SigningKey, bearer, claims, new_key, sign

from agent_os.adapters.mcp import McpTools
from agent_os.channel.http.end_user import END_USER_PREFIX
from agent_os.channel.http.items import FAILED_MESSAGE, project
from agent_os.channel.http.limits import (
    DEFAULT_REQUEST_CHARS,
    DEFAULT_SUBSCRIPTIONS_PER_PRINCIPAL,
)
from agent_os.channel.http.runs import BACKLOG_FRAMES, Backlog, Indexed
from agent_os.core.handle import Writing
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
    ToolConnection,
    ToolResult,
    ToolSource,
    ToolSpec,
    Trace,
    TraceStore,
    UnknownEvent,
    WriteOutcome,
)
from agent_os.http.errors import INTERNAL_MESSAGE, NOT_FOUND_MESSAGE, UNAVAILABLE_MESSAGE
from agent_os.http.login_tokens import LoginDurations
from agent_os.http.sites import Site, SiteLimits, Sites
from agent_os.sdk import (
    AgentContext,
    AgentName,
    BaseAgent,
    ConversationSummarized,
    Event,
    FailureCause,
    Json,
    LlmCalled,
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
    RunStop,
    Skill,
    ToolCall,
    ToolCalled,
    parse_manifest,
)
from agent_os.server import create_app

# 운영자 로그인을 흉내 낸 쿠키 머리. 운영자 채널(`/runs`)을 여는 자격이다.
CHANNEL = operator_cookie()
# 운영자 채널의 주체(`serve` 의 OS 사용자). `|` 가 없다.
OPERATOR = Principal("operator")
T0 = datetime(2026, 10, 5, 12, 0, tzinfo=UTC)
# 가짜 연결이 도구를 낸 서버로 적는 이름. core 시험의 가짜와 같은 규약이다.
DEFAULT_SERVER = PluginName("fake")

ISSUER = "https://shop.example"
OTHER_ISSUER = "https://other.example"
# 사이트마다 위젯을 넣은 페이지의 출처. CORS 의 허용 출처다.
ORIGIN = "https://www.shop.example"
OTHER_ORIGIN = "https://www.other.example"
KEY = new_key("k1")
OTHER_KEY = new_key()
ALICE = Principal(f"{ISSUER}|alice")
BOB = Principal(f"{ISSUER}|bob")

START = f"{END_USER_PREFIX}/runs"
DECISIONS = f"{END_USER_PREFIX}/runs/{{run_id}}/approval"
SUBSCRIPTION = f"{END_USER_PREFIX}/runs/{{run_id}}/subscription"
CONTINUATION = f"{END_USER_PREFIX}/runs/{{run_id}}/continuation"
STOP = f"{END_USER_PREFIX}/runs/{{run_id}}/stop"

# 이 사이트가 여는 에이전트. `secret` 은 등록돼 있지만 목록 밖이고, `nope` 은 목록 안이지만 없다.
# `unloadable` 과 `unwired` 는 운영자의 구성 실수다 — 진입점을 불러올 수 없고, 없는 mcp 를 가리킨다.
OPEN_AGENTS = frozenset(
    AgentName(name)
    for name in (
        "echo",
        "asking",
        "looping",
        "gated",
        "working",
        "silent",
        "chatty",
        "forging",
        "unloadable",
        "unwired",
        "nope",
        "skilled",
        "skill-without-manifest",
        "skill-without-document",
        "remote-slow",
        "speaking",
        "speaking-tools",
        "twice",
        "announcing",
        "confirming",
        "recovering",
        "retrying",
        "narrating",
        "both",
        "forged-pause",
        "forged-pause-return",
    )
)


def _site(agents: frozenset[AgentName] = OPEN_AGENTS, *, limits: SiteLimits | None = None) -> Sites:
    """사이트 둘. 이 파일의 최종 사용자는 대부분 첫째 사이트의 사람이다. 상한 표는 첫째 사이트의
    것이고 주지 않으면 기본값이다. 둘째 사이트는 기본값 그대로다."""
    return Sites(
        (
            Site(
                issuer=ISSUER,
                audience=AUDIENCE,
                keys=(KEY.site_key(),),
                allowed_origins=(ORIGIN,),
                agents=agents,
                limits=limits or SiteLimits(),
            ),
            Site(
                issuer=OTHER_ISSUER,
                audience=AUDIENCE,
                keys=(OTHER_KEY.site_key(),),
                allowed_origins=(OTHER_ORIGIN,),
                agents=frozenset({AgentName("echo"), AgentName("asking")}),
            ),
        )
    )


def _manifest(
    name: str,
    mcp: Sequence[str] = (),
    approval: Sequence[str] = (),
    skills: Sequence[str] = (),
) -> PluginManifest:
    def listed(names: Sequence[str]) -> str:
        return "[" + ", ".join(f'"{n}"' for n in names) + "]"

    picked = f"skills = {listed(skills)}\n" if skills else ""
    return parse_manifest(
        f'schema_version = "1"\nkind = "agent"\nname = "{name}"\nversion = "0.1.0"\n'
        f'entrypoint = "agent:Agent"\nmcp = {listed(mcp)}\nrequires_approval = {listed(approval)}\n'
        + picked
    )


# 스킬 플러그인. 매니페스트와 스킬 문서를 따로 들어 "매니페스트는 있는데 스킬 문서가 없다"를 흉내
# 낸다.
SKILL = PluginName("answer-format")
SKILL_BODY = "스킬-본문-원문"
SKILL_MANIFEST = parse_manifest(
    f'schema_version = "1"\nkind = "skill"\nname = "{SKILL}"\nversion = "0.1.0"\n'
)


CALC_SERVER = parse_manifest(
    'schema_version = "1"\nkind = "mcp"\nname = "calc-server"\nversion = "0.1.0"\n'
    '[server]\ncommand = "fake-server"\n'
)
REMOTE_SERVER = PluginName("remote-server")


def _remote_server(url: str) -> PluginManifest:
    """원격 MCP 서버(http 모양). 주소는 테스트가 띄운 HTTP 픽스처의 것이다."""
    return parse_manifest(
        'schema_version = "1"\nkind = "mcp"\nname = "remote-server"\nversion = "0.1.0"\n'
        f'[server]\ntransport = "http"\nurl = "{url}"\n'
    )


# 도구가 돌려주는 글. 진행 항목에 실리면 안 된다.
TOOL_RESULT = "도구-결과-원문"
# 모델에 가는 프롬프트. 어떤 항목에도 실리면 안 된다.
PROMPT = "모델에-가는-프롬프트"
# 실행 타임아웃(초)과 그것이 끊은 실행의 메시지. 걸리는 사례는 이만큼 실제로 기다린다.
TIMEOUT = 0.05
TIMED_OUT = "실행이 0.05초 안에 끝나지 않았다"
# 타임아웃이 끊지 않으면 늦은 도구가 돌아오는 시각. `TIMEOUT` 보다 한참 뒤다.
LATE = 1.0
# 백로그 상한을 넘기려고 한 실행이 한꺼번에 내는 진행 항목의 수. `BACKLOG_FRAMES` 보다 크다.
BURST = BACKLOG_FRAMES + 100
# 진행 항목 하나를 낸 뒤 에이전트가 이벤트 루프에 양보하는 횟수. 받는 쪽의 응답은 태스크 몇을 지나
# 나가므로, 이만큼 쉬어야 막히지 않은 받는 쪽이 뒤처지지 않는다.
YIELDS_PER_ITEM = 4


class EchoAgent:
    """모델도 도구도 쓰지 않는다. 요청을 되울리고 끝낸다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output=f"echo:{request}")


class SkilledAgent:
    """컨텍스트의 스킬 본문을 출력으로 옮기고 끝낸다. 모델도 도구도 쓰지 않는다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        output = "|".join(skill.body for skill in ctx.skills)
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output=output)


class AskingAgent:
    """모델에게 한 번 묻고 그 답으로 끝낸다. 프롬프트는 요청이 아니라 고정 글이다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output=await ctx.llm(PROMPT))


class ToolAgent:
    """add 를 직접 부르고 그 다음 끝낸다. 매니페스트가 add 를 승인 대상으로 두면 멈춘다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        await ctx.tool("add", a=2, b=3)
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output="다 했다")


class RemoteSlowAgent:
    """원격 서버의 잠드는 도구(`slow`)를 직접 부른다. 앱이 멈추며 취소하는 실행이 도구 호출 도중에
    있게 한다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        output = await ctx.tool("slow", seconds=30)
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output=output)


class SilentAgent:
    """run_finished 없이 끝나 런타임이 run_failed 로 끝낸다. 그 실패의 원문은 밖으로 나가지
    않는다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        return
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output="닿지 않는다")


class ChattyAgent:
    """모델의 답을 받은 뒤 진행 항목을 백로그 상한보다 많이 내고, 모델에게 한 번 더 물은 뒤
    끝낸다. 항목마다 이벤트 루프에 양보해 막히지 않은 받는 쪽이 따라오게 한다 — 막힌 받는 쪽만
    뒤처진다. 둘째 물음은 넘친 뒤에도 실행이 돌고 있는 동안을 만든다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        answer = await ctx.llm(PROMPT)
        for index in range(BURST):
            yield ToolCalled(run_id=ctx.run_id, ts=ctx.now(), tool=f"note-{index}", ok=True)
            for _ in range(YIELDS_PER_ITEM):
                await asyncio.sleep(0)
        await ctx.llm(PROMPT)
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output=answer)


class SpeakingAgent:
    """사람에게 보여 줄 답을 표시해 받고 그 답으로 끝낸다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        answer = await ctx.llm(PROMPT, audience="user")
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output=answer)


class TwiceSpeakingAgent:
    """표시한 모델 호출을 두 번 한다. 둘째 것의 답으로 끝낸다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        await ctx.llm(PROMPT, audience="user")
        answer = await ctx.llm(PROMPT, audience="user")
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output=answer)


class AnnouncingAgent:
    """글을 써 보인 뒤 add 를 직접 부르고 끝낸다. 매니페스트가 add 를 승인 대상으로 두면 멈춘다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        await ctx.llm(PROMPT, audience="user")
        await ctx.tool("add", a=2, b=3)
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output="다 했다")


class ConfirmingAgent:
    """add 를 직접 부른 뒤 글을 써 보이고 끝낸다. 매니페스트가 add 를 승인 대상으로 두면 결정 뒤에
    글을 쓴다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        await ctx.tool("add", a=2, b=3)
        answer = await ctx.llm(PROMPT, audience="user")
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output=answer)


class RecoveringAgent:
    """표시한 모델 호출의 실패를 받고 add 를 부른 뒤 끝낸다. 쓰다 만 글이 버려진다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        with contextlib.suppress(Exception):
            await ctx.llm(PROMPT, audience="user")
        await ctx.tool("add", a=2, b=3)
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output="이어 갔다")


class RetryingAgent:
    """표시한 모델 호출이 실패하면 한 번 더 묻고 그 답으로 끝낸다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        with contextlib.suppress(Exception):
            await ctx.llm(PROMPT, audience="user")
        answer = await ctx.llm(PROMPT, audience="user")
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output=answer)


# 줄에 조각과 이벤트가 번갈아 서서 항목은 1,000 을 넘고 이벤트는 넘지 않는 수.
NARRATIONS = 600


class NarratingAgent:
    """표시한 모델 호출을 여러 번 하고 끝낸다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        for _ in range(NARRATIONS):
            await ctx.llm(PROMPT, audience="user")
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output="다 말했다")


class BothAgent:
    """add 와 send 를 함께 부른다. send 에 로그인 요구가 걸리면 실행은 add 가 끝나기를 기다린다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        await asyncio.gather(ctx.tool("add", a=2, b=3), ctx.tool("send", a=2, b=3))
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output="다 했다")


class ForgingAgent:
    """런타임만 내는 실패 이벤트를 원인까지 지어낸 뒤 결말 없이 돌아온다. 신뢰 경계 밖이다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        yield RunFailed(
            run_id=ctx.run_id, ts=ctx.now(), error="지어낸 실패", cause="conversation_summary"
        )


class ForgedPauseAgent:
    """런타임이 멈추지 않았는데 일시정지를 지어내 낸 뒤 add 를 부른다. 신뢰 경계 밖이다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        yield RunPaused(run_id=ctx.run_id, ts=ctx.now(), tool="add", args={"a": 2, "b": 3})
        await ctx.tool("add", a=2, b=3)
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output="다 했다")


class ForgedPauseReturnAgent:
    """일시정지를 지어내 낸 뒤 끝남 없이 돌아온다. 런타임은 그 실행을 실패로 끝낸다."""

    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        yield RunPaused(run_id=ctx.run_id, ts=ctx.now(), tool="add", args={"a": 2, "b": 3})


AGENTS: Mapping[str, BaseAgent] = {
    "forged-pause": ForgedPauseAgent(),
    "forged-pause-return": ForgedPauseReturnAgent(),
    "echo": EchoAgent(),
    "asking": AskingAgent(),
    "looping": AskingAgent(),
    "gated": ToolAgent(),
    "working": ToolAgent(),
    "silent": SilentAgent(),
    "chatty": ChattyAgent(),
    "forging": ForgingAgent(),
    "secret": EchoAgent(),
    "skilled": SkilledAgent(),
    "skill-without-manifest": SkilledAgent(),
    "skill-without-document": SkilledAgent(),
    "remote-slow": RemoteSlowAgent(),
    "speaking": SpeakingAgent(),
    "speaking-tools": SpeakingAgent(),
    "twice": TwiceSpeakingAgent(),
    "announcing": AnnouncingAgent(),
    "confirming": ConfirmingAgent(),
    "recovering": RecoveringAgent(),
    "retrying": RetryingAgent(),
    "narrating": NarratingAgent(),
    "both": BothAgent(),
}
MANIFESTS = {
    "echo": _manifest("echo"),
    "asking": _manifest("asking"),
    "looping": _manifest("looping", mcp=["calc-server"]),
    "gated": _manifest("gated", mcp=["calc-server"], approval=["add"]),
    "working": _manifest("working", mcp=["calc-server"]),
    "silent": _manifest("silent"),
    "chatty": _manifest("chatty"),
    "forging": _manifest("forging"),
    "secret": _manifest("secret"),
    "unloadable": _manifest("unloadable"),
    "unwired": _manifest("unwired", mcp=["no-such-server"]),
    "skilled": _manifest("skilled", skills=[SKILL]),
    "skill-without-manifest": _manifest("skill-without-manifest", skills=["ghost-skill"]),
    "skill-without-document": _manifest("skill-without-document", skills=["hollow-skill"]),
    "remote-slow": _manifest("remote-slow", mcp=[REMOTE_SERVER]),
    "speaking": _manifest("speaking"),
    "speaking-tools": _manifest("speaking-tools", mcp=["calc-server"]),
    "twice": _manifest("twice", mcp=["calc-server"]),
    "announcing": _manifest("announcing", mcp=["calc-server"], approval=["add"]),
    "confirming": _manifest("confirming", mcp=["calc-server"], approval=["add"]),
    "recovering": _manifest("recovering", mcp=["calc-server"]),
    "retrying": _manifest("retrying"),
    "narrating": _manifest("narrating"),
    "both": _manifest("both", mcp=["calc-server"]),
    "forged-pause": _manifest("forged-pause", mcp=["calc-server"]),
    "forged-pause-return": _manifest("forged-pause-return", mcp=["calc-server"]),
}
UNLOADABLE_REASON = "진입점을 불러올 수 없다: plugins/agents/unloadable/agent.py"
UNWIRED_REASON = "지정한 mcp 플러그인이 없다: no-such-server"


class FakePlugins:
    """이름별 매니페스트와 에이전트와 꺼진 집합. 부른 횟수를 세어 판정이 포트보다 먼저인지 본다.

    스킬은 매니페스트(`skill_manifests`)와 스킬 문서(`skill_documents`)를 이름별로 따로 든다.
    기본은 `SKILL` 하나가 둘 다 있고, `hollow-skill` 은 매니페스트만 있고 스킬 문서가 없다.
    """

    def __init__(self) -> None:
        self.disabled: frozenset[PluginKey] = frozenset()
        self.corrupt_rules: str | None = None
        # 주면 공통 표의 로그인 요구 줄이다(step-up-login 02).
        self.require_login: frozenset[Rule] = frozenset()
        # 주면 `remote-server` 가 그 주소의 http 모양 서버로 있다(`remote-slow` 에이전트가 쓴다).
        self.remote_url: str | None = None
        self.calls = 0
        self.skill_manifests = {
            SKILL: SKILL_MANIFEST,
            PluginName("hollow-skill"): parse_manifest(
                'schema_version = "1"\nkind = "skill"\nname = "hollow-skill"\nversion = "0.1.0"\n'
            ),
        }
        self.skill_documents = {SKILL: Skill(name=SKILL, description="형식", body=SKILL_BODY)}

    def read_manifest(self, kind: PluginKind, name: PluginName) -> PluginManifest | None:
        self.calls += 1
        if kind is PluginKind.SKILL:
            return self.skill_manifests.get(name)
        if kind is PluginKind.MCP:
            if name == REMOTE_SERVER and self.remote_url is not None:
                return _remote_server(self.remote_url)
            return CALC_SERVER if name == "calc-server" else None
        if kind is PluginKind.MODEL:
            return model_manifest(name) if name == DEFAULT_MODEL else None
        return MANIFESTS.get(name)

    def list_manifests(self, kind: PluginKind) -> Sequence[ManifestRow]:
        raise NotImplementedError("최종 사용자 경로는 목록을 읽지 않는다")

    def load_agent(self, manifest: PluginManifest) -> BaseAgent:
        self.calls += 1
        if manifest.name == "unloadable":
            raise PluginError(UNLOADABLE_REASON)
        return AGENTS[manifest.name]

    def read_skill(self, name: PluginName) -> Skill | None:
        self.calls += 1
        return self.skill_documents.get(name)

    def read_disabled(self) -> frozenset[PluginKey]:
        self.calls += 1
        return self.disabled

    def read_rules(self) -> Rules:
        """공통 표의 allow 가 자기 서버 전부와 기본 서버를 연다. 에이전트 표는 두지 않는다."""
        self.calls += 1
        if self.corrupt_rules is not None:
            raise PluginError(self.corrupt_rules)
        opened = (PluginName("calc-server"), REMOTE_SERVER, DEFAULT_SERVER)
        allow = frozenset(Rule(server=name, tool=None) for name in opened)
        return Rules(common=RuleSet(allow=allow, require_login=self.require_login))

    def write_enabled(self, kind: PluginKind, name: PluginName, *, enabled: bool) -> WriteOutcome:
        raise NotImplementedError("최종 사용자 경로는 켜고 끄지 않는다")


class FakeTrace:
    """쓴 이벤트를 실행마다 들고 읽어 준다. `damaged` 의 실행은 마지막 줄 앞에 모르는 종류가
    낀다. 읽은 실행을 `reads` 에 쌓고, `on_read` 가 있으면 읽은 내용을 정한 뒤 그것을 부른다 —
    읽기와 그다음 걸음 사이에 실행이 움직이게 하는 지렛대다."""

    def __init__(self) -> None:
        self.events: list[Event] = []
        self.damaged: set[RunId] = set()
        self.reads: list[RunId] = []
        self.on_read: Callable[[], object] | None = None

    def write(self, event: Event) -> None:
        self.events.append(event)

    def read(self, run_id: RunId) -> Trace | None:
        self.reads.append(run_id)
        found = self._stored(run_id)
        if self.on_read is not None:
            self.on_read()
        return found

    def _stored(self, run_id: RunId) -> Trace | None:
        events = self.of(run_id)
        if not events:
            return None
        stored: tuple[Event | UnknownEvent, ...] = events
        if run_id in self.damaged:
            stored = (*events[:-1], UnknownEvent(raw='{"type": "from_the_future"}'), events[-1])
        return Trace(run_id=run_id, schema_version="3", events=stored)

    def list(
        self,
        *,
        status: RunStatus | None = None,
        limit: int | None = None,
        after: Cursor | None = None,
    ) -> Sequence[RunRow]:
        raise NotImplementedError("최종 사용자 경로는 목록을 읽지 않는다")

    def list_conversations(
        self,
        *,
        status: RunStatus | None = None,
        limit: int | None = None,
        after: Cursor | None = None,
    ) -> Sequence[ConversationRow]:
        raise NotImplementedError("최종 사용자 경로는 대화 목록을 읽지 않는다")

    def of(self, run_id: RunId) -> tuple[Event, ...]:
        return tuple(event for event in self.events if event.run_id == run_id)


class StepClock:
    """테스트가 옮기는 시계. 토큰의 시간 클레임도 실행의 시각도 이것으로 센다."""

    def __init__(self) -> None:
        self.at = T0
        self._issued = 0

    def now(self) -> datetime:
        return self.at

    def new_run_id(self) -> RunId:
        self._issued += 1
        return RunId(f"run-{self._issued}")


class FakeConnection:
    def __init__(self, servers: Mapping[PluginName, McpServer]) -> None:
        self._servers = servers

    def tools(self) -> Sequence[ToolSpec]:
        if not self._servers:
            return []
        schema: Mapping[str, Json] = {"type": "object", "properties": {"a": {}, "b": {}}}
        return [
            ToolSpec(name="add", server=DEFAULT_SERVER, description="더한다", input_schema=schema)
        ]

    async def call(self, name: str, args: Mapping[str, Json]) -> ToolResult:
        return ToolResult(ok=True, content=TOOL_RESULT)


class StuckConnection(FakeConnection):
    """도구 호출이 `LATE` 뒤에야 돌아온다. 실행 타임아웃이 그 호출을 끊는 것을 본다."""

    async def call(self, name: str, args: Mapping[str, Json]) -> ToolResult:
        await anyio.sleep(LATE)
        return await super().call(name, args)


class GatedConnection(FakeConnection):
    """테스트가 문을 열 때까지 도구 호출이 돌아오지 않는다. 재개한 실행을 돌고 있는 채로 둔다."""

    def __init__(self, servers: Mapping[PluginName, McpServer], gate: asyncio.Event) -> None:
        super().__init__(servers)
        self._gate = gate

    async def call(self, name: str, args: Mapping[str, Json]) -> ToolResult:
        await self._gate.wait()
        return await super().call(name, args)


class ScopedTools(UnusedToolChecks):
    """MCP 어댑터처럼 연결을 anyio 취소 범위 안에서 연다. 연결은 붙을 때마다 `connection` 으로
    새로 만든다."""

    def __init__(
        self,
        *,
        connection: Callable[[Mapping[PluginName, McpServer]], FakeConnection] = FakeConnection,
    ) -> None:
        self._connection = connection

    @asynccontextmanager
    async def connect(
        self, servers: Mapping[PluginName, McpServer]
    ) -> AsyncGenerator[ToolConnection]:
        with anyio.CancelScope():
            yield self._connection(servers)


def _gated_tools(gate: asyncio.Event) -> ScopedTools:
    """도구 호출이 `gate` 가 열릴 때까지 돌아오지 않는 도구 포트."""
    return ScopedTools(connection=lambda servers: GatedConnection(servers, gate))


def _gated_model(answer: str = "답", *, answers: int = 1) -> GatedModel:
    """문이 열리면 같은 답을 `answers` 번 한다. 문 앞에 함께 선 실행 하나가 답 하나를 쓴다."""
    return GatedModel(
        messages=iter([AIMessage(content=answer)] * answers),
        gate=asyncio.Event(),
        waiting=asyncio.Event(),
    )


def _adding_model() -> FakeChatModel:
    """첫 턴에 add 를 요청하고 둘째 턴에 답한다. `looping` 의 루프 하나가 도구 하나를 부른다."""
    request = AIMessage(
        content="", tool_calls=[LangchainToolCall(name="add", args={"a": 2, "b": 3}, id="c1")]
    )
    return FakeChatModel(messages=iter([request, AIMessage(content="답")]))


def _app(
    *,
    plugins: PluginSource | None = None,
    trace: TraceStore | None = None,
    model: ChatModel | None = None,
    models: ModelSource | None = None,
    default_model: PluginName = DEFAULT_MODEL,
    clock: Clock | None = None,
    stderr: io.StringIO | None = None,
    sites: Sites | None = None,
    tools: ToolSource | None = None,
    run_timeout_seconds: float | None = None,
    end_user_concurrent_runs: int | None = None,
) -> FastAPI:
    """최종 사용자 경로가 선 앱 하나. 인자 타입이 가짜의 포트 적합성을 검증하는 자리다.

    `model` 은 어느 매니페스트로 불러도 그 모델을 돌려주는 모델 소스로 감싸 넘긴다. 모델 소스를
    직접 보려는 시험은 `models` 를 준다.
    """
    return create_app(
        plugins=plugins or FakePlugins(),
        trace=trace or FakeTrace(),
        models=models
        or FakeModels(model or FakeChatModel(messages=iter([AIMessage(content="답")]))),
        default_model=default_model,
        tools=tools or ScopedTools(),
        clock=clock or StepClock(),
        principal=OPERATOR,
        sites=sites or _site(),
        run_timeout_seconds=run_timeout_seconds,
        end_user_concurrent_runs=end_user_concurrent_runs,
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
    return app.router.lifespan_context(app)


@asynccontextmanager
async def _serving(app: FastAPI) -> AsyncGenerator[AsyncClient]:
    """앱의 수명을 연 채로 민다. 테스트 본문에서 `async with` 로 쓴다."""
    transport = ASGITransport(app=app)
    async with (
        _lifespan(app),
        AsyncClient(transport=transport, base_url="http://site.test") as client,
    ):
        yield client


def _token(
    subject: str = "alice", *, key: SigningKey = KEY, issuer: str = ISSUER, at: datetime = T0
) -> str:
    return sign(key, claims(issuer, subject, at))


def _as(subject: str = "alice") -> dict[str, str]:
    return bearer(_token(subject))


def _frames(text: str) -> list[tuple[int | None, dict[str, object]]]:
    """프레임마다 `id` 와 `data`. 항목의 프레임은 `data:` 한 줄과 `id:` 한 줄뿐이고, 조각
    메시지(`writing`)의 프레임은 `data:` 한 줄뿐이라 `id` 가 없음(`None`)이다 — 다른 줄이 끼거나
    둘이 뒤바뀌면 실패한다.

    keepalive 주석은 프레임이 아니라 건너뛴다. `id` 와 `data` 의 순서는 FastAPI 가 정한다.
    """
    frames: list[tuple[int | None, dict[str, object]]] = []
    for block in text.split("\n\n"):
        if not block or block.startswith(":"):
            continue
        fields = dict(line.split(": ", 1) for line in block.split("\n"))
        payload: Json = json.loads(fields["data"])
        assert isinstance(payload, dict)
        writing = payload["type"] == "writing"
        assert set(fields) == ({"data"} if writing else {"data", "id"}), block
        frames.append((None if writing else int(fields["id"]), dict(payload)))
    return frames


def _types(
    frames: Sequence[tuple[int | None, Mapping[str, object]]],
) -> list[tuple[object, object]]:
    return [(index, item["type"]) for index, item in frames]


def _only_items(
    frames: Sequence[tuple[int | None, dict[str, object]]],
) -> list[tuple[int | None, dict[str, object]]]:
    """조각을 뺀 항목의 프레임들."""
    return [frame for frame in frames if frame[1]["type"] != "writing"]


def _items(
    frames: Sequence[tuple[int | None, dict[str, object]]],
) -> list[tuple[object, object]]:
    """조각을 뺀 항목들의 (`id`, 종류)."""
    return _types(_only_items(frames))


def _writings(
    frames: Sequence[tuple[int | None, Mapping[str, object]]],
) -> list[tuple[object, object]]:
    """조각 메시지들의 (`part`, `text`)."""
    return [(item["part"], item["text"]) for _, item in frames if item["type"] == "writing"]


def _screen(frames: Sequence[tuple[int | None, Mapping[str, object]]]) -> str:
    """받은 조각만으로 화면이 모은 글. `start` 는 새 글이고 `more` 는 이어 붙이고 `so_far` 는 서버가
    든 글로 바꾼다."""
    text = ""
    for part, piece in _writings(frames):
        assert isinstance(piece, str)
        text = text + piece if part == "more" else piece
    return text


def _start(agent: str, request: str = "2+3?") -> dict[str, str]:
    return {"agent": agent, "request": request}


async def _until(condition: Callable[[], bool], *, within: float = 5.0) -> None:
    async with asyncio.timeout(within):
        while not condition():
            await asyncio.sleep(0.001)


def _write(trace: FakeTrace, run_id: str, *events: Event) -> None:
    for event in events:
        trace.write(event)


def _started(
    run_id: str, principal: Principal = ALICE, agent: str = "echo", previous: str | None = None
) -> RunStarted:
    return RunStarted(
        run_id=RunId(run_id),
        ts=T0,
        agent=AgentName(agent),
        request="2+3?",
        principal=principal,
        previous_run=None if previous is None else RunId(previous),
    )


def _llm(run_id: str) -> LlmCalled:
    return LlmCalled(
        run_id=RunId(run_id), ts=T0, model="m", input_tokens=1, output_tokens=1, prompt=PROMPT
    )


def _finished(run_id: str) -> RunFinished:
    return RunFinished(run_id=RunId(run_id), ts=T0, output="끝")


def _paused(run_id: str) -> RunPaused:
    return RunPaused(run_id=RunId(run_id), ts=T0, tool="add", args={"a": 2, "b": 3})


# 시작 — 서명한 주체로 실행을 일으켜 그 항목을 받는다


async def test_시작은_서명한_주체로_실행을_일으키고_프레임마다_data_와_id_두_줄이다() -> None:
    """주체는 `발급자|sub` 이고 시작 이벤트에 그대로 남는다(ADR 0023). 본문에서 받지 않는다.
    프레임의 `id` 는 그 항목의 근거인 트레이스 인덱스라 빈자리가 있다 — 표시하지 않고 도구도
    요청하지 않은 모델 호출은 항목이 없다."""
    trace = FakeTrace()
    app = _app(trace=trace)

    async with _serving(app) as client:
        response = await client.post(START, json=_start("asking"), headers=_as())

    assert response.status_code == 200
    assert _types(_frames(response.text)) == [(0, "started"), (2, "finished")]
    started = trace.events[0]
    assert isinstance(started, RunStarted)
    assert started.principal == ALICE
    assert _frames(response.text)[0][1] == {"type": "started", "run_id": "run-1"}
    assert _frames(response.text)[1][1] == {"type": "finished", "output": "답", "stopped": None}


async def test_항목은_프롬프트도_도구_결과도_주체도_싣지_않는다() -> None:
    """그 바이트가 최종 사용자의 브라우저로 갈 이유가 없다(ADR 0023 의 신뢰 경계). 진행 항목은 도구
    이름과 성패만, 일시정지 항목은 도구와 인자 원문(무엇을 승인하는지)을 든다."""
    async with _serving(_app()) as client:
        working = await client.post(START, json=_start("working"), headers=_as())
        asking = await client.post(START, json=_start("asking"), headers=_as())
        gated = await client.post(START, json=_start("gated"), headers=_as())

    progress = _frames(working.text)[1][1]
    paused = _frames(gated.text)[-1][1]
    assert progress == {"type": "progress", "tool": "add", "ok": True}
    assert paused == {"type": "paused", "tool": "add", "args": {"a": 2, "b": 3}}
    for response in (working, asking, gated):
        assert TOOL_RESULT not in response.text
        assert PROMPT not in response.text
        assert "|alice" not in response.text


def test_적용_규칙과_서버를_채운_이벤트도_항목은_두_칸을_싣지_않는다() -> None:
    """운영자의 규칙과 서버 이름은 최종 사용자에게 서버 안쪽의 구성이다. 투영은 칸을 골라 항목을
    만들어 새 칸이 저절로 실리지 않으므로, 이 시험은 그 선택이 바뀌는 회귀를 막는다(ADR 0044)."""
    called = ToolCalled(
        run_id=RunId("r1"), ts=T0, tool="add", ok=False, content="거부", rule="deny"
    )
    paused = RunPaused(
        run_id=RunId("r1"),
        ts=T0,
        tool="add",
        args={"a": 2},
        rule="requires_approval",
        server="calc-server",
    )

    progress, asking = project(called), project(paused)

    assert progress is not None
    assert asking is not None
    assert progress.model_dump() == {"type": "progress", "tool": "add", "ok": False}
    assert asking.model_dump() == {"type": "paused", "tool": "add", "args": {"a": 2}}
    for item in (progress, asking):
        dumped = item.model_dump_json()
        assert "rule" not in dumped
        assert "server" not in dumped
        assert "calc-server" not in dumped


def test_중지한_끝남의_항목은_끊은_도구와_처리됐을_수_있는_도구만_싣는다() -> None:
    """화면이 안내에 쓰는 두 칸만 나간다. 누가 멈췄는지와 부른 도구 전부는 싣지 않는다(ADR 0075,
    ADR 0023 의 신뢰 경계)."""
    finished = RunFinished(
        run_id=RunId("r1"),
        ts=T0,
        output="쓴 데까지",
        stopped=RunStop(
            account="kim.min",
            called_tools=("look", "add"),
            cut_tools=("add",),
            maybe_done_tools=("add",),
        ),
    )

    item = project(finished)

    assert item is not None
    assert item.model_dump(mode="json") == {
        "type": "finished",
        "output": "쓴 데까지",
        "stopped": {"cut_tools": ["add"], "maybe_done_tools": ["add"]},
    }
    assert "kim.min" not in item.model_dump_json()
    assert "look" not in item.model_dump_json()


async def test_실패한_실행은_고정_문구와_실행_식별자의_실패_항목이고_원문을_싣지_않는다() -> None:
    """사용자에게 보여 줄 말과 운영자에게 알릴 식별자다. 원문은 트레이스에 있다. 원인은 런타임이
    실패 이벤트에 적은 것 그대로다 — 결말 없이 돌아온 에이전트는 에이전트 코드다(ADR 0031)."""
    trace = FakeTrace()

    async with _serving(_app(trace=trace)) as client:
        response = await client.post(START, json=_start("silent"), headers=_as())

    assert _frames(response.text)[-1] == (
        1,
        {"type": "failed", "message": FAILED_MESSAGE, "run_id": "run-1", "cause": "agent_code"},
    )
    assert "run_finished" not in response.text
    assert "run_finished" in trace.events[-1].model_dump_json()


async def test_에이전트가_지어낸_실패는_나가지_않고_실패_항목은_런타임의_것_하나다() -> None:
    """에이전트가 원인까지 지어낸 실패 이벤트는 통과하지 않는다. 그 뒤 결말 없이 돌아와도 실패
    항목이 둘이 되지 않고, 지어낸 원인이 위젯에 닿지 않는다(ADR 0031)."""
    trace = FakeTrace()

    async with _serving(_app(trace=trace)) as client:
        response = await client.post(START, json=_start("forging"), headers=_as())

    assert _frames(response.text) == [
        (0, {"type": "started", "run_id": "run-1"}),
        (
            1,
            {"type": "failed", "message": FAILED_MESSAGE, "run_id": "run-1", "cause": "agent_code"},
        ),
    ]
    assert [event.type for event in trace.events] == ["run_started", "run_failed"]


async def test_목록_밖과_없는_에이전트는_메시지까지_같은_404이고_목록_밖은_포트에_닿지_않는다() -> (
    None
):
    """목록 밖과 없는 것이 같은 404 다(ADR 0017 이력). 둘이 갈리면 목록 밖의 에이전트가 있다는 것이
    드러난다. 실행 식별자를 만들기 전이라 트레이스가 없다."""
    plugins = FakePlugins()
    trace = FakeTrace()

    async with _serving(_app(plugins=plugins, trace=trace)) as client:
        outside = await client.post(START, json=_start("secret"), headers=_as())
        calls = plugins.calls
        missing = await client.post(START, json=_start("nope"), headers=_as())

    assert outside.status_code == missing.status_code == 404
    assert outside.json()["message"] == missing.json()["message"] == NOT_FOUND_MESSAGE
    assert calls == 0
    assert trace.events == []


async def test_꺼진_에이전트는_종류도_이름도_없는_고정_문구의_409다() -> None:
    """일시적인 것(409)과 영구적인 것(404)을 가른다. 꺼진 것이 무엇인지는 말하지 않는다(ADR 0017
    이력). 운영자 면은 같은 경우에 종류와 이름을 든다."""
    plugins = FakePlugins()
    plugins.disabled = frozenset({PluginKey(kind=PluginKind.AGENT, name=PluginName("echo"))})

    async with _serving(_app(plugins=plugins)) as client:
        end_user = await client.post(START, json=_start("echo"), headers=_as())
        operator = await client.post("/runs", json=_start("echo"), headers=CHANNEL)

    assert end_user.status_code == 409
    assert end_user.json()["code"] == "conflict"
    assert end_user.json()["message"] == UNAVAILABLE_MESSAGE
    assert "echo" not in end_user.text
    assert operator.status_code == 409
    assert "agent echo" in operator.json()["message"]


async def test_꺼진_모델은_운영자_면은_이름을_들고_최종_사용자_면은_고정_문구의_409다() -> None:
    """모델 플러그인도 꺼질 수 있다(ADR 0040). 꺼진 것이 무엇인지는 최종 사용자에게 말하지 않는다.
    준비에서 막히므로 모델 소스는 불리지 않고 트레이스도 없다."""
    plugins = FakePlugins()
    plugins.disabled = frozenset({PluginKey(kind=PluginKind.MODEL, name=DEFAULT_MODEL)})
    models = FakeModels(FakeChatModel(messages=iter(())))
    trace = FakeTrace()

    async with _serving(_app(plugins=plugins, models=models, trace=trace)) as client:
        end_user = await client.post(START, json=_start("echo"), headers=_as())
        operator = await client.post("/runs", json=_start("echo"), headers=CHANNEL)

    assert end_user.status_code == 409
    assert end_user.json()["message"] == UNAVAILABLE_MESSAGE
    assert DEFAULT_MODEL not in end_user.text
    assert operator.status_code == 409
    assert f"model {DEFAULT_MODEL}" in operator.json()["message"]
    assert "에이전트 echo" in operator.json()["message"]
    assert models.built == []
    assert trace.events == []


async def test_없는_모델은_운영자_면은_500_원문이고_최종_사용자_면은_고정_문구의_500이다() -> None:
    """기본 모델 플러그인의 이름이 가리키는 곳에 매니페스트가 없다. 운영자는 어느 이름이 없는지
    봐야 하고 최종 사용자에게는 구성 오류의 원문을 싣지 않는다."""
    models = FakeModels(FakeChatModel(messages=iter(())))
    trace = FakeTrace()
    missing = PluginName("ghost")

    async with _serving(_app(models=models, default_model=missing, trace=trace)) as client:
        end_user = await client.post(START, json=_start("echo"), headers=_as())
        operator = await client.post("/runs", json=_start("echo"), headers=CHANNEL)

    assert end_user.status_code == 500
    assert end_user.json()["message"] == INTERNAL_MESSAGE
    assert missing not in end_user.text
    assert operator.status_code == 500
    assert operator.json()["message"] == f"기본 모델 플러그인이 없다: {missing}"
    assert models.built == []
    assert trace.events == []


async def test_깨진_규칙_파일은_운영자_면은_500_원문이고_최종_사용자_면은_고정_문구의_500이다() -> (
    None
):
    """규칙 파일의 문구는 칸의 위치를 싣는다. 운영자는 어느 칸이 틀렸는지 봐야 하고 최종
    사용자에게는 구성 오류의 원문을 싣지 않는다."""
    plugins = FakePlugins()
    plugins.corrupt_rules = "운영자 파일이 깨졌다: rules.toml\n표 [common] 의 칸 deny"
    trace = FakeTrace()

    async with _serving(_app(plugins=plugins, trace=trace)) as client:
        end_user = await client.post(START, json=_start("echo"), headers=_as())
        operator = await client.post("/runs", json=_start("echo"), headers=CHANNEL)

    assert end_user.status_code == 500
    assert end_user.json()["message"] == INTERNAL_MESSAGE
    assert "rules.toml" not in end_user.text
    assert operator.status_code == 500
    assert operator.json()["message"] == plugins.corrupt_rules
    assert trace.events == []


async def test_꺼진_스킬은_운영자_면은_이름을_들고_최종_사용자_면은_고정_문구의_409다() -> None:
    """스킬 플러그인도 꺼질 수 있다(ADR 0041). 꺼진 것이 무엇인지는 최종 사용자에게 말하지 않는다.
    준비에서 막히므로 모델 소스는 불리지 않고 트레이스도 없다."""
    plugins = FakePlugins()
    plugins.disabled = frozenset({PluginKey(kind=PluginKind.SKILL, name=SKILL)})
    models = FakeModels(FakeChatModel(messages=iter(())))
    trace = FakeTrace()

    async with _serving(_app(plugins=plugins, models=models, trace=trace)) as client:
        end_user = await client.post(START, json=_start("skilled"), headers=_as())
        operator = await client.post("/runs", json=_start("skilled"), headers=CHANNEL)

    assert end_user.status_code == 409
    assert end_user.json()["message"] == UNAVAILABLE_MESSAGE
    assert SKILL not in end_user.text
    assert operator.status_code == 409
    assert (
        operator.json()["message"] == f"꺼진 플러그인이다: skill {SKILL} (에이전트 skilled 이 쓴다)"
    )
    assert models.built == []
    assert trace.events == []


@pytest.mark.parametrize(
    ("agent", "missing", "operator_message"),
    [
        (
            "skill-without-manifest",
            "ghost-skill",
            "에이전트 skill-without-manifest 이 지정한 skill 플러그인이 없다: ghost-skill",
        ),
        (
            "skill-without-document",
            "hollow-skill",
            "에이전트 skill-without-document 이 지정한 "
            "skill 플러그인에 SKILL.md 가 없다: hollow-skill",
        ),
    ],
    ids=["스킬 매니페스트가 없다", "스킬 문서가 없다"],
)
async def test_없는_스킬은_운영자_면은_500_원문이고_최종_사용자_면은_고정_문구다(
    agent: str, missing: str, operator_message: str
) -> None:
    """운영자는 어느 스킬이 없는지 봐야 하고 최종 사용자에게는 구성 오류의 원문을 싣지 않는다. 실행
    전에 끝나므로 트레이스가 없고, 위젯이 저장한 대화는 지워지지 않는다(404가 아니라 500이다)."""
    models = FakeModels(FakeChatModel(messages=iter(())))
    trace = FakeTrace()

    async with _serving(_app(models=models, trace=trace)) as client:
        end_user = await client.post(START, json=_start(agent), headers=_as())
        operator = await client.post("/runs", json=_start(agent), headers=CHANNEL)

    assert end_user.status_code == 500
    assert end_user.json()["message"] == INTERNAL_MESSAGE
    assert missing not in end_user.text
    assert operator.status_code == 500
    assert operator.json()["message"] == operator_message
    assert models.built == []
    assert trace.events == []


async def test_고른_스킬의_본문은_최종_사용자_경로의_컨텍스트에_닿는다() -> None:
    """실제 라우트와 준비를 지나 `ctx.skills` 가 채워진다. 에이전트가 출력으로 옮긴 본문이 끝남
    항목에 실린다."""
    async with _serving(_app()) as client:
        response = await client.post(START, json=_start("skilled"), headers=_as())

    frames = _frames(response.text)
    assert response.status_code == 200
    assert frames[-1][1]["type"] == "finished"
    assert frames[-1][1]["output"] == SKILL_BODY


async def test_시작_경로의_구성_오류는_고정_문구의_500이고_원인은_서버_기록에만_있다() -> None:
    """실행을 가리키지 않는 경로라 숨길 존재가 없어 500 그대로다. `PluginError` 원문은 서버 기록에만
    남는다(ADR 0023)."""
    stderr = io.StringIO()

    async with _serving(_app(stderr=stderr)) as client:
        response = await client.post(START, json=_start("unloadable"), headers=_as())

    assert response.status_code == 500
    assert response.json()["message"] == INTERNAL_MESSAGE
    assert UNLOADABLE_REASON not in response.text
    assert UNLOADABLE_REASON in stderr.getvalue()
    assert response.headers["X-Request-Id"] in stderr.getvalue()


@pytest.mark.parametrize("extra", ["principal", "approver", "model"])
async def test_주체나_승인자나_모델을_본문에_실으면_422다(extra: str) -> None:
    """주체는 서명이 정한다. 보낸 쪽이 자기 값이 쓰였다고 믿게 두지 않는다(ADR 0015)."""
    async with _serving(_app()) as client:
        response = await client.post(
            START, json={**_start("echo"), extra: "https://shop.example|bob"}, headers=_as()
        )

    assert response.status_code == 422
    assert [v["field"] for v in response.json()["violations"]] == [f"body.{extra}"]


# 결정 — 서명한 주체가 자기 멈춘 실행에 결정을 낸다


async def _paused_run(client: AsyncClient, subject: str = "alice") -> str:
    """서명한 사람의 실행 하나를 승인 대상에서 멈춘다. 시작(0) 뒤 일시정지(1)다."""
    response = await client.post(START, json=_start("gated"), headers=_as(subject))
    frames = _frames(response.text)
    assert _types(frames) == [(0, "started"), (1, "paused")]
    run_id = frames[0][1]["run_id"]
    assert isinstance(run_id, str)
    return run_id


def _decide_path(run_id: str) -> str:
    return DECISIONS.format(run_id=run_id)


APPROVE = {"decision": "approve", "pause_index": 1}


async def test_결정의_응답은_결정_항목부터이고_id_가_pause_index_다음부터다() -> None:
    """결정 본문의 `pause_index` 는 일시정지 항목의 `id` 다(ADR 0023). 재개의 경계는 항목이 없다."""
    async with _serving(_app()) as client:
        run_id = await _paused_run(client)
        response = await client.post(_decide_path(run_id), json=APPROVE, headers=_as())

    assert response.status_code == 200
    assert _types(_frames(response.text)) == [(2, "decided"), (4, "progress"), (5, "finished")]
    assert _frames(response.text)[0][1] == {
        "type": "decided",
        "decision": "approve",
        "reason": None,
    }


async def test_결정_뒤_시간_안에_결말이_없으면_결정_항목_뒤_실패_항목이다() -> None:
    """`create_app` 이 받은 타임아웃을 이 면의 결정이 core 에 넘긴다. 재개의 범위는 결정 이벤트
    뒤부터이고, 승인된 도구가 돌아오지 않아도 응답이 실패 항목으로 닫힌다(스토리 54). 재개의 경계
    (3)는 항목이 없다. 멈춘 실행은 손으로 쓴다 — 짧은 기한 안에 멈춰야 할 일을 두지 않는다."""
    trace = FakeTrace()
    _write(trace, "held", _started("held", agent="gated"), _paused("held"))
    tools = ScopedTools(connection=StuckConnection)
    app = _app(trace=trace, tools=tools, run_timeout_seconds=TIMEOUT)

    async with _serving(app) as client:
        response = await client.post(_decide_path("held"), json=APPROVE, headers=_as())

    assert _types(_frames(response.text)) == [(2, "decided"), (4, "failed")]
    failed = trace.events[-1]
    assert isinstance(failed, RunFailed)
    assert failed.error == TIMED_OUT


async def test_거부의_결정_항목은_사유를_들고_승인자를_싣지_않는다() -> None:
    async with _serving(_app()) as client:
        run_id = await _paused_run(client)
        deny = {"decision": "deny", "reason": "  보내지 마  ", "pause_index": 1}
        response = await client.post(_decide_path(run_id), json=deny, headers=_as())

    assert _frames(response.text)[0][1] == {
        "type": "decided",
        "decision": "deny",
        "reason": "보내지 마",
    }
    assert "approver" not in response.text


async def test_남의_실행에_낸_결정은_없는_실행과_같은_404이고_운영자_채널은_409다() -> None:
    """남의 실행이 있다는 것조차 드러나지 않는다(스토리 10). 같은 실행에 운영자 채널은 409 이고
    메시지가 가른다 — 운영자도 최종 사용자의 실행에 결정하지 못한다(ADR 0023). 어느 쪽이든 아무것도
    쓰지 않는다."""
    trace = FakeTrace()

    async with _serving(_app(trace=trace)) as client:
        run_id = await _paused_run(client)
        before = list(trace.events)
        bob = await client.post(_decide_path(run_id), json=APPROVE, headers=_as("bob"))
        missing = await client.post(_decide_path("no-such-run"), json=APPROVE, headers=_as("bob"))
        operator = await client.post(f"/runs/{run_id}/approval", json=APPROVE, headers=CHANNEL)

    assert bob.status_code == missing.status_code == 404
    assert bob.json() | {"request_id": ""} == missing.json() | {"request_id": ""}
    assert bob.json()["message"] == NOT_FOUND_MESSAGE
    assert operator.status_code == 409
    assert trace.events == before


async def test_손상된_실행과_열_에이전트_밖의_실행도_같은_404이고_서버_기록은_원인을_든다() -> None:
    """손상된 남의 트레이스가 있다는 것도 숨긴다(ADR 0023 의 2026-10-05·2026-10-16 이력). 원인은
    서버 기록에 원래 상태 코드와 하위 타입과 함께 남아 운영자가 되살린다(스토리 52). 목록에서 뺀
    에이전트의 멈춘 실행은 계속 재개하지 못한다."""
    trace = FakeTrace()
    _write(trace, "damaged", _started("damaged", BOB, "gated"), _paused("damaged"))
    trace.damaged.add(RunId("damaged"))
    _write(trace, "hidden", _started("hidden", ALICE, "secret"), _paused("hidden"))
    stderr = io.StringIO()
    headers = _as() | {"Origin": ORIGIN}

    async with _serving(_app(trace=trace, stderr=stderr)) as client:
        damaged = await client.post(_decide_path("damaged"), json=APPROVE, headers=headers)
        hidden = await client.post(_decide_path("hidden"), json=APPROVE, headers=headers)

    for response in (damaged, hidden):
        assert response.status_code == 404
        assert response.headers["content-type"] == "application/json"
        assert response.json()["message"] == NOT_FOUND_MESSAGE
        assert response.headers["access-control-allow-origin"] == ORIGIN
    assert "원래 상태 500 TraceDamagedBeforePrincipal" in stderr.getvalue()
    assert "모르는 종류의 이벤트" in stderr.getvalue()
    assert len(trace.events) == 4


async def test_손상된_남의_실행에_운영자_채널은_500_원문이고_최종_사용자_면은_404_고정이다() -> (
    None
):
    """표가 면을 인자로 받는다(`failure_for`). 운영자 면은 주인을 확인하기 전의 손상도 다른
    `PluginError` 처럼 500 원문이다 — 결정과 이어 가기 둘 다다. 서버 기록은 셋 다 원인을 들고, 덮은
    최종 사용자 면의 것만 원래 상태 코드를 앞에 적는다."""
    trace = FakeTrace()
    _write(trace, "damaged", _started("damaged", BOB, "gated"), _paused("damaged"))
    trace.damaged.add(RunId("damaged"))
    stderr = io.StringIO()

    async with _serving(_app(trace=trace, stderr=stderr)) as client:
        decided = await client.post("/runs/damaged/approval", json=APPROVE, headers=CHANNEL)
        continued = await client.post(
            "/runs/damaged/continuation", json=_start("echo"), headers=CHANNEL
        )
        end_user = await client.post(_decide_path("damaged"), json=APPROVE, headers=_as())

    for operator in (decided, continued):
        assert operator.status_code == 500
        assert "모르는 종류의 이벤트" in operator.json()["message"]
    assert end_user.status_code == 404
    assert end_user.json()["message"] == NOT_FOUND_MESSAGE
    lines = stderr.getvalue().splitlines()
    assert len(lines) == 3
    assert all("TraceDamagedBeforePrincipal: 모르는 종류의 이벤트" in line for line in lines)
    assert ["원래 상태 500" in line for line in lines] == [False, False, True]


# 덮기 — 최종 사용자 면이 404 로 덮는 것은 주인을 확인하기 전의 손상뿐이다(ADR 0023 의 2026-10-16
# 이력). 주체를 확인한 뒤의 고장은 운영자의 구성 실수이거나 자기 기록이 가리킨 것이라 숨길 남이
# 없다. 그것을 404 로 덮으면 위젯이 저장한 대화를 지우고, 고친 뒤에도 대화는 돌아오지 않는다(ADR
# 0024).


def _broken_answer(response: Response, reason: str, log: str) -> None:
    """주인을 확인한 뒤의 고장이 최종 사용자 면에 나간 모양. 허용 출처가 읽는 JSON 봉투의 고정 문구
    500 이고, 원인은 그 응답의 추적 식별자가 든 서버 기록 한 줄에만 있다. 기반 타입이고 덮지
    않았으니 원래 상태 코드를 적지 않는다."""
    assert response.status_code == 500, reason
    assert response.headers["content-type"] == "application/json"
    assert response.json()["code"] == "internal_error"
    assert response.json()["message"] == INTERNAL_MESSAGE
    assert reason not in response.text
    assert response.headers["access-control-allow-origin"] == ORIGIN
    [line] = [line for line in log.splitlines() if response.headers["X-Request-Id"] in line]
    assert "status=500 PluginError: " in line, line
    assert reason in line, line


async def test_결정에서_주인을_확인한_뒤의_고장은_고정_문구의_500이다() -> None:
    """진입점을 불러올 수 없는 에이전트, 없는 mcp, 기록이 가리키는 에이전트의 부재, 깨진 고리. 넷
    모두 자기 멈춘 실행이고 주체 판정 뒤라 덮지 않는다. 결정 이벤트를 쓰기 전이라 실행은 일시정지
    그대로다."""
    trace = FakeTrace()
    _write(trace, "unloadable", _started("unloadable", agent="unloadable"), _paused("unloadable"))
    _write(trace, "unwired", _started("unwired", agent="unwired"), _paused("unwired"))
    _write(trace, "agentless", _started("agentless", agent="nope"), _paused("agentless"))
    unlinked = _started("unlinked", agent="gated", previous="gone")
    _write(trace, "unlinked", unlinked, _paused("unlinked"))
    before = list(trace.events)
    reasons = {
        "unloadable": UNLOADABLE_REASON,
        "unwired": UNWIRED_REASON,
        "agentless": "에이전트 플러그인이 없다: nope",
        "unlinked": "이어 간 앞 실행이 없다: gone",
    }
    stderr = io.StringIO()

    async with _serving(_app(trace=trace, stderr=stderr)) as client:
        responses = {
            run_id: await client.post(
                _decide_path(run_id), json=APPROVE, headers=_as() | {"Origin": ORIGIN}
            )
            for run_id in reasons
        }

    for run_id, response in responses.items():
        _broken_answer(response, reasons[run_id], stderr.getvalue())
    assert trace.events == before


async def test_이어_가기의_구성_오류와_깨진_고리는_고정_문구의_500이다() -> None:
    """자기 끝난 앞 실행을 이어 가는데 요청한 에이전트의 진입점이나 mcp 가 깨졌거나, 앞 실행이
    가리키는 고리의 실행이 없다. 주체 판정 뒤라 덮지 않는다(end-user-continuation 명세 "최종 사용자
    면의 404 덮기"). 실행 식별자를 만들기 전이라 트레이스가 늘지 않는다."""
    trace = FakeTrace()
    _finished_own(trace, "mine")
    _write(trace, "unlinked", _started("unlinked", previous="gone"), _finished("unlinked"))
    before = list(trace.events)
    requests = {
        ("mine", "unloadable"): UNLOADABLE_REASON,
        ("mine", "unwired"): UNWIRED_REASON,
        ("unlinked", "echo"): "고리의 실행이 없다: gone",
    }
    stderr = io.StringIO()

    async with _serving(_app(trace=trace, stderr=stderr)) as client:
        responses = {
            (previous, agent): await client.post(
                _continue_path(previous),
                json=_start(agent),
                headers=_as() | {"Origin": ORIGIN},
            )
            for previous, agent in requests
        }

    for key, response in responses.items():
        _broken_answer(response, requests[key], stderr.getvalue())
    assert trace.events == before


async def test_자기_실행의_손상도_남의_손상처럼_404이고_기록에는_하위_타입이_남는다() -> None:
    """손상된 트레이스의 주체를 믿을 수 없어 자기 것인지 모른다. 그래서 자기 실행의 손상도 남의
    손상과 같은 404 고정 문구다 — 결정과 이어 가기 둘 다다. 허용 출처가 읽는 JSON 봉투이고, 원인은
    원래 상태 코드와 하위 타입과 함께 기록에 남는다."""
    trace = FakeTrace()
    _write(trace, "held", _started("held", agent="gated"), _paused("held"))
    _finished_own(trace, "mine")
    trace.damaged.update({RunId("held"), RunId("mine")})
    before = list(trace.events)
    stderr = io.StringIO()
    origin = {"Origin": ORIGIN}

    async with _serving(_app(trace=trace, stderr=stderr)) as client:
        decided = await client.post(_decide_path("held"), json=APPROVE, headers=_as() | origin)
        continued = await client.post(
            _continue_path("mine"), json=_start("echo"), headers=_as() | origin
        )

    for response in (decided, continued):
        assert response.status_code == 404
        assert response.headers["content-type"] == "application/json"
        assert response.json()["message"] == NOT_FOUND_MESSAGE
        assert response.headers["access-control-allow-origin"] == ORIGIN
    lines = stderr.getvalue().splitlines()
    assert len(lines) == 2
    assert all("원래 상태 500 TraceDamagedBeforePrincipal: 모르는 종류" in line for line in lines)
    assert trace.events == before


async def test_자기_실행의_상태는_409이고_메시지가_가른다() -> None:
    """자기 실행이라 숨길 것이 없다. 일시정지 아님과 지나간 자리는 메시지 그대로다."""
    async with _serving(_app()) as client:
        run_id = await _paused_run(client)
        stale = await client.post(
            _decide_path(run_id), json={"decision": "approve", "pause_index": 0}, headers=_as()
        )
        await client.post(_decide_path(run_id), json=APPROVE, headers=_as())
        done = await client.post(_decide_path(run_id), json=APPROVE, headers=_as())

    assert stale.status_code == 409
    assert "자리 0" in stale.json()["message"]
    assert done.status_code == 409
    assert "일시정지 상태가 아니" in done.json()["message"]


async def test_멈춘_실행의_에이전트가_꺼지면_결정은_고정_문구의_409다() -> None:
    plugins = FakePlugins()

    async with _serving(_app(plugins=plugins)) as client:
        run_id = await _paused_run(client)
        plugins.disabled = frozenset({PluginKey(kind=PluginKind.AGENT, name=PluginName("gated"))})
        response = await client.post(_decide_path(run_id), json=APPROVE, headers=_as())

    assert response.status_code == 409
    assert response.json()["message"] == UNAVAILABLE_MESSAGE


async def test_패턴을_어기는_실행_식별자는_422이고_트레이스를_읽지_않는다() -> None:
    trace = FakeTrace()

    async with _serving(_app(trace=trace)) as client:
        response = await client.post(_decide_path("..%2Fescape"), json=APPROVE, headers=_as())

    assert response.status_code == 422
    assert [v["field"] for v in response.json()["violations"]] == ["path.run_id"]
    assert trace.reads == []


# 이어 가기 — 서명한 주체가 자기 끝난 실행을 이어 가는 새 실행을 일으킨다(ADR 0022 의 첫째
# 2026-10-15 이력). 판정은 core 가 하고(`tests/core/test_run.py` 의 "이어 가기" 절이 순서를
# 고정한다) 여기서는 면의 번역과 조립을 잰다.


def _continue_path(run_id: str) -> str:
    return CONTINUATION.format(run_id=run_id)


def _finished_own(trace: FakeTrace, run_id: str, principal: Principal = ALICE) -> None:
    """이어 갈 수 있는 끝난 실행 하나. 시작(0) 뒤 끝남(1)이다."""
    _write(trace, run_id, _started(run_id, principal), _finished(run_id))


async def test_이어_가기는_시작과_같은_항목_스트림이고_첫_항목이_새_실행의_식별자를_든다() -> None:
    """본문은 시작과 같은 `StartRun` 이고 앞 실행은 경로에만 있다. 시작 항목은 새 실행의 식별자
    하나이고 앞 실행을 싣지 않는다 — 앞 실행은 트레이스의 시작 이벤트에 있다(end-user-continuation
    스토리 2·16·17)."""
    trace = FakeTrace()

    async with _serving(_app(trace=trace)) as client:
        first = await client.post(START, json=_start("echo", "내 이름은 철수다"), headers=_as())
        response = await client.post(
            _continue_path("run-1"), json=_start("echo", "그럼?"), headers=_as()
        )

    assert first.status_code == response.status_code == 200
    assert _frames(response.text) == [
        (0, {"type": "started", "run_id": "run-2"}),
        (1, {"type": "finished", "output": "echo:그럼?", "stopped": None}),
    ]
    started = trace.of(RunId("run-2"))[0]
    assert isinstance(started, RunStarted)
    assert started.previous_run == "run-1"
    assert started.shortcuts == {"echo": "run-1"}
    assert started.principal == ALICE


async def test_없거나_남의_것이거나_손상된_남의_앞_실행과_없거나_열_밖의_에이전트는_404다() -> None:
    """남의 실행이 있다는 것도, 목록 밖의 에이전트가 있다는 것도 드러나지
    않는다(end-user-continuation 스토리 8). 다섯의 메시지가 같고, 실행 식별자를 만들기 전이라
    트레이스가 늘지 않는다."""
    trace = FakeTrace()
    _finished_own(trace, "mine")
    _finished_own(trace, "bobs", BOB)
    _finished_own(trace, "damaged", BOB)
    trace.damaged.add(RunId("damaged"))
    before = list(trace.events)
    requests = [
        ("nothing", "echo"),
        ("bobs", "echo"),
        ("damaged", "echo"),
        ("mine", "nope"),
        ("mine", "secret"),
    ]

    headers = _as() | {"Origin": ORIGIN}

    async with _serving(_app(trace=trace)) as client:
        responses = [
            await client.post(_continue_path(previous), json=_start(agent), headers=headers)
            for previous, agent in requests
        ]

    for response in responses:
        assert response.status_code == 404
        assert response.headers["content-type"] == "application/json"
        assert response.json()["message"] == NOT_FOUND_MESSAGE
        assert response.headers["access-control-allow-origin"] == ORIGIN
    assert trace.events == before


async def test_끝나지_않은_자기_앞_실행은_상태를_말하는_409이고_꺼짐은_고정_문구의_409다() -> None:
    """자기 실행이라 상태를 숨길 것이 없다(end-user-continuation 스토리 11). 꺼짐은 종류와 이름 없는
    고정 문구다 — 일시적인 것을 없는 것과 가른다(같은 명세의 스토리 10)."""
    trace = FakeTrace()
    _write(trace, "failed", _started("failed"), RunFailed(run_id=RunId("failed"), ts=T0, error="x"))
    _write(trace, "held", _started("held", agent="gated"), _paused("held"))
    _write(trace, "lost", _started("lost"), _llm("lost"))
    _finished_own(trace, "mine")
    plugins = FakePlugins()
    plugins.disabled = frozenset({PluginKey(kind=PluginKind.AGENT, name=PluginName("asking"))})
    unfinished = {"failed": "failed", "held": "paused", "lost": "unfinished"}

    async with _serving(_app(trace=trace, plugins=plugins)) as client:
        states = {
            previous: await client.post(
                _continue_path(previous), json=_start("echo"), headers=_as()
            )
            for previous in unfinished
        }
        disabled = await client.post(_continue_path("mine"), json=_start("asking"), headers=_as())

    for previous, response in states.items():
        assert response.status_code == 409, previous
        assert f"상태 {unfinished[previous]}" in response.json()["message"], previous
    assert disabled.status_code == 409
    assert disabled.json()["message"] == UNAVAILABLE_MESSAGE
    assert "asking" not in disabled.text


async def test_이어_가기의_넘친_요청과_패턴을_어긴_앞_실행과_본문의_추가_필드는_422다() -> None:
    """요청 글자 수는 시작처럼 `body.request` 의 422 다(end-user-continuation 스토리 12). 셋 모두
    core 에 닿지 않아
    트레이스도 플러그인도 읽지 않는다. 주체는 서명이 정하므로 본문에 실으면 거절된다(ADR 0015)."""
    trace = FakeTrace()
    _finished_own(trace, "mine")
    plugins = FakePlugins()
    app = _app(trace=trace, plugins=plugins, sites=_site(limits=SiteLimits(request_chars=3)))

    async with _serving(app) as client:
        long = await client.post(
            _continue_path("mine"), json=_start("echo", "가😀bc"), headers=_as()
        )
        escaping = await client.post(
            _continue_path("..%2Fescape"), json=_start("echo", "a"), headers=_as()
        )
        extra = await client.post(
            _continue_path("mine"), json={**_start("echo", "a"), "principal": "x"}, headers=_as()
        )

    fields = [[v["field"] for v in r.json()["violations"]] for r in (long, escaping, extra)]
    assert [r.status_code for r in (long, escaping, extra)] == [422, 422, 422]
    assert fields == [["body.request"], ["path.run_id"], ["body.principal"]]
    assert trace.reads == []
    assert plugins.calls == 0


async def test_이어_간_실행이_승인_대상에서_멈추면_최종_사용자_경로로_결정하고_구독한다() -> None:
    """이어 간 실행도 그냥 실행이다(end-user-continuation 스토리 13). 일시정지 항목의 `id` 가 결정의
    `pause_index` 이고,
    구독은 처음부터 보내면 시작 응답과 결정 응답을 이은 것과 같다."""
    trace = FakeTrace()
    _finished_own(trace, "mine")

    async with _serving(_app(trace=trace)) as client:
        continued = await client.post(_continue_path("mine"), json=_start("gated"), headers=_as())
        decided = await client.post(_decide_path("run-1"), json=APPROVE, headers=_as())
        subscribed = await _subscribe(client, "run-1")

    assert _frames(continued.text) == [
        (0, {"type": "started", "run_id": "run-1"}),
        (1, {"type": "paused", "tool": "add", "args": {"a": 2, "b": 3}}),
    ]
    assert _types(_frames(decided.text)) == [(2, "decided"), (4, "progress"), (5, "finished")]
    assert _frames(subscribed.text) == _frames(continued.text) + _frames(decided.text)
    started = trace.of(RunId("run-1"))[0]
    assert isinstance(started, RunStarted)
    assert started.previous_run == "mine"


async def test_이어_가기도_조립이_넘긴_타임아웃에서_실패_항목으로_닫힌다() -> None:
    """`create_app` 이 받은 타임아웃을 이어 가기도 core 에 넘긴다. 승인 없이 부르는 도구가 돌아오지
    않아도 응답이 실패 항목으로 닫힌다."""
    trace = FakeTrace()
    _finished_own(trace, "mine")
    tools = ScopedTools(connection=StuckConnection)
    app = _app(trace=trace, tools=tools, run_timeout_seconds=TIMEOUT)

    async with _serving(app) as client:
        response = await client.post(_continue_path("mine"), json=_start("working"), headers=_as())

    assert _types(_frames(response.text)) == [(0, "started"), (1, "failed")]
    failed = trace.events[-1]
    assert isinstance(failed, RunFailed)
    assert failed.error == TIMED_OUT


def _summary_down() -> Iterator[AIMessage | str]:
    raise RuntimeError("summary API down")
    yield AIMessage(content="닿지 않는다")


async def test_이어_가기의_요약이_실패하면_실패_항목이_원인_대화_요약을_든다() -> None:
    """앞 실행의 원문 교환이 core 의 기본 한도를 넘어 런타임이 요약하다 모델이 실패한다. 위젯은
    원인을 보고 할 일을 정한다(end-user-continuation 명세 "최종 사용자 실패 항목"). 원문은 싣지
    않는다."""
    trace = FakeTrace()
    long_start = _started("mine").model_copy(update={"request": "요" * 20_000})
    _write(trace, "mine", long_start, _finished("mine"))
    model = FakeChatModel(messages=_summary_down())

    async with _serving(_app(trace=trace, model=model)) as client:
        response = await client.post(_continue_path("mine"), json=_start("echo"), headers=_as())

    assert _frames(response.text) == [
        (0, {"type": "started", "run_id": "run-1"}),
        (
            1,
            {
                "type": "failed",
                "message": FAILED_MESSAGE,
                "run_id": "run-1",
                "cause": "conversation_summary",
            },
        ),
    ]
    assert "summary API down" not in response.text


async def test_이어_가기_결정_구독_멈추기의_경로는_서로_가로채지_않는다() -> None:
    """`verbatim` 이 슬래시까지 잡으므로 고유한 접미사 넷이 각 요청을 제 라우트에 보낸다. 결정
    본문을 이어 가기에 보내면 `StartRun` 의 검증을, 이어 가기 본문을 결정에 보내면 `Decision` 의
    검증을 받는다. 끝난 실행에 낸 멈추기는 끝난 실행이라는 409 다."""
    trace = FakeTrace()
    _finished_own(trace, "mine")

    async with _serving(_app(trace=trace)) as client:
        to_continuation = await client.post(_continue_path("mine"), json=APPROVE, headers=_as())
        to_decision = await client.post(_decide_path("mine"), json=_start("echo"), headers=_as())
        subscribed = await _subscribe(client, "mine")
        to_stop = await client.post(_stop_path("mine"), headers=_as())

    assert (to_stop.status_code, to_stop.json()["message"]) == (409, ENDED_RUN)
    continuation_fields = {v["field"] for v in to_continuation.json()["violations"]}
    assert to_continuation.status_code == to_decision.status_code == 422
    assert {"body.agent", "body.request"} <= continuation_fields
    assert [v["field"] for v in to_decision.json()["violations"]] == ["body"]
    assert _types(_frames(subscribed.text)) == [(0, "started"), (1, "finished")]


# 구독 — 자기 실행에 다시 붙어 놓친 항목부터 받는다


def _subscribe_path(run_id: str) -> str:
    return SUBSCRIPTION.format(run_id=run_id)


async def _subscribe(client: AsyncClient, run_id: str, last: str | None = None) -> Response:
    headers = _as() | ({} if last is None else {"Last-Event-ID": last})
    return await client.get(_subscribe_path(run_id), headers=headers)


def _finished_trace() -> FakeTrace:
    """끝난 실행 하나. 시작(0), 모델 호출(1), 끝남(2)."""
    trace = FakeTrace()
    _write(trace, "done", _started("done"), _llm("done"), _finished("done"))
    return trace


@pytest.mark.parametrize(
    ("last", "expected"),
    [
        (None, [(0, "started"), (2, "finished")]),
        ("0", [(2, "finished")]),
        ("1", [(2, "finished")]),
        ("2", []),
    ],
    ids=["처음부터", "시작 다음부터", "빈자리 다음부터", "마지막 뒤 — 아무것도 없이 닫힘"],
)
async def test_끝난_실행의_구독은_Last_Event_ID_다음부터_보내고_닫는다(
    last: str | None, expected: list[tuple[int, str]]
) -> None:
    """이미 본 항목이 두 번 오지 않는다(스토리 6). 빈자리를 가리킨 값도 그다음부터다."""
    async with _serving(_app(trace=_finished_trace())) as client:
        response = await _subscribe(client, "done", last)

    assert response.status_code == 200
    assert _types(_frames(response.text)) == expected


async def test_시작_응답과_처음부터의_구독은_같은_프레임이다() -> None:
    """한 파서로 둘을 읽는다(스토리 31)."""
    async with _serving(_app()) as client:
        started = await client.post(START, json=_start("asking"), headers=_as())
        subscribed = await _subscribe(client, "run-1")

    assert _frames(subscribed.text) == _frames(started.text)


async def test_일시정지한_실행의_구독은_일시정지_항목까지_보내고_닫는다() -> None:
    trace = FakeTrace()
    _write(trace, "held", _started("held", agent="gated"), _paused("held"))

    async with _serving(_app(trace=trace)) as client:
        response = await _subscribe(client, "held")

    assert _types(_frames(response.text)) == [(0, "started"), (1, "paused")]


async def test_실행_중_목록에_없고_결말도_없으면_끝내지_못함으로_닫히고_그_id_를_보내면_409다() -> (
    None
):
    """서버가 다시 떠 사라진 실행이다. 끝없이 기다리지 않는다(스토리 7). 끝내지 못함 항목의 `id` 는
    트레이스에 없는 자리라, 그것을 되돌려 보내면 서버의 기록보다 앞선 것을 봤다는 주장이다."""
    trace = FakeTrace()
    _write(trace, "lost", _started("lost", agent="asking"), _llm("lost"))

    async with _serving(_app(trace=trace)) as client:
        response = await _subscribe(client, "lost")
        again = await _subscribe(client, "lost", "2")

    assert _frames(response.text) == [
        (0, {"type": "started", "run_id": "lost"}),
        (2, {"type": "unfinished"}),
    ]
    assert again.status_code == 409
    assert again.json()["code"] == "conflict"


async def test_요약_이벤트는_항목이_없고_인덱스만_지난다() -> None:
    """요약은 런타임의 비용과 맥락 관리라 최종 사용자가 할 일이 없다. 위젯은 교환을 sessionStorage
    에 든다(ADR 0024). 요약 이벤트는 손으로 쓴다."""
    trace = FakeTrace()
    summary = ConversationSummarized(
        run_id=RunId("woven"),
        ts=T0,
        summary="앞 대화의 요약",
        last_covered_run=RunId("older"),
        model="m",
        input_tokens=1,
        output_tokens=1,
    )
    _write(trace, "woven", _started("woven", previous="older"), summary, _finished("woven"))

    async with _serving(_app(trace=trace)) as client:
        response = await _subscribe(client, "woven")

    assert _types(_frames(response.text)) == [(0, "started"), (2, "finished")]
    assert "앞 대화의 요약" not in response.text


async def test_도구를_요청한_모델_호출은_그_도구_이름을_차례대로_든_calling_항목이다() -> None:
    """모델이 어느 도구를 요청했는지를 싣는 항목이다(ADR 0023 의 2026-10-23 이력). 모델이 요청한
    도구의 이름만 요청한 차례대로 싣고, 인자와 도구 호출 식별자는 싣지 않는다. 표시하지 않은 도구
    없는 모델 호출은 지금처럼 항목이 없다. 이벤트 하나가 항목 하나라 프레임의 `id` 는 그 이벤트의
    인덱스다. 모델 호출 이벤트는 손으로 쓴다."""
    trace = FakeTrace()
    asked = LlmCalled(
        run_id=RunId("calls"),
        ts=T0,
        model="m",
        input_tokens=1,
        output_tokens=1,
        prompt=PROMPT,
        tool_calls=(
            ToolCall(id="call-첫째", name="orders.lookup", args={"order": "주문-원문"}),
            ToolCall(id="call-둘째", name="add", args={"a": 2, "b": 3}),
        ),
    )
    _write(
        trace,
        "calls",
        _started("calls", agent="working"),
        asked,
        ToolCalled(run_id=RunId("calls"), ts=T0, tool="orders.lookup", ok=True),
        ToolCalled(run_id=RunId("calls"), ts=T0, tool="add", ok=False),
        _llm("calls"),
        _finished("calls"),
    )

    async with _serving(_app(trace=trace)) as client:
        response = await _subscribe(client, "calls")

    assert _frames(response.text) == [
        (0, {"type": "started", "run_id": "calls"}),
        (1, {"type": "calling", "tools": ["orders.lookup", "add"], "interim_text": None}),
        (2, {"type": "progress", "tool": "orders.lookup", "ok": True}),
        (3, {"type": "progress", "tool": "add", "ok": False}),
        (5, {"type": "finished", "output": "끝", "stopped": None}),
    ]
    for hidden in ("call-첫째", "주문-원문", PROMPT):
        assert hidden not in response.text


@pytest.mark.parametrize(
    ("cause", "expected"),
    [(None, None), ("timeout", "timeout")],
    ids=["원인이 기록되지 않은 실패", "원인이 든 실패"],
)
async def test_구독이_다시_보내는_실패_항목은_트레이스의_원인을_그대로_옮긴다(
    cause: FailureCause | None, expected: str | None
) -> None:
    """투영은 실패 이벤트의 원인을 그대로 옮긴다(ADR 0031). 원인이 기록되지 않은 실패(이
    기능 전의 트레이스 따위)는 `null` 이고 위젯은 고정 문구로 내려간다. 실패 이벤트는 손으로
    쓴다."""
    trace = FakeTrace()
    failed = RunFailed(run_id=RunId("done"), ts=T0, error="원문", cause=cause)
    _write(trace, "done", _started("done"), failed)

    async with _serving(_app(trace=trace)) as client:
        response = await _subscribe(client, "done")

    assert _frames(response.text)[-1] == (
        1,
        {"type": "failed", "message": FAILED_MESSAGE, "run_id": "done", "cause": expected},
    )
    assert "원문" not in response.text


@pytest.mark.parametrize(
    "value",
    ["abc", "-1", "1e3", " 1", "1234567890123"],
    ids=["글자", "음수", "지수", "공백", "13자리"],
)
async def test_형식에_맞지_않는_Last_Event_ID_는_422이고_그_헤더를_가리킨다(value: str) -> None:
    async with _serving(_app(trace=_finished_trace())) as client:
        response = await _subscribe(client, "done", value)

    assert response.status_code == 422, "형식이 틀린 Last-Event-ID 는 422"
    assert [v["field"] for v in response.json()["violations"]] == ["header.last-event-id"]


async def test_범위_밖_Last_Event_ID_는_409이고_남의_실행에서는_404가_먼저다() -> None:
    """범위 판정은 자기 실행 읽기의 네 판정 뒤다. 그래야 남의 실행의 길이가 드러나지 않는다."""
    trace = _finished_trace()
    _write(trace, "bobs", _started("bobs", BOB), _finished("bobs"))

    async with _serving(_app(trace=trace)) as client:
        beyond = await _subscribe(client, "done", "3")
        foreign = await _subscribe(client, "bobs", "99")

    assert beyond.status_code == 409, "마지막 자리 바로 다음부터는 409"
    assert foreign.status_code == 404


async def test_남의_실행_손상된_실행_열_에이전트_밖의_실행은_모두_같은_404다() -> None:
    """모르는 종류가 섞인 트레이스도 손상이라 404 다. 넷의 메시지가 같다."""
    trace = FakeTrace()
    _write(trace, "bobs", _started("bobs", BOB), _finished("bobs"))
    _write(trace, "damaged", _started("damaged"), _finished("damaged"))
    trace.damaged.add(RunId("damaged"))
    _write(trace, "hidden", _started("hidden", agent="secret"), _finished("hidden"))

    async with _serving(_app(trace=trace)) as client:
        responses = [
            await _subscribe(client, run_id) for run_id in ("bobs", "damaged", "hidden", "nothing")
        ]

    for response in responses:
        assert response.status_code == 404
        assert response.json()["message"] == NOT_FOUND_MESSAGE


async def test_다른_사이트의_같은_sub_는_다른_주체라_구독하지_못한다() -> None:
    """주체는 발급자와 `sub` 를 묶은 이름이다. 고정 접두사나 `sub` 그대로면 겹친다(ADR 0023)."""
    trace = _finished_trace()

    async with _serving(_app(trace=trace)) as client:
        other = await client.get(
            _subscribe_path("done"),
            headers=bearer(_token(key=OTHER_KEY, issuer=OTHER_ISSUER)),
        )

    assert other.status_code == 404


# 둘째 구동자 — 도는 실행에 붙는 구독과 열린 스트림의 수명


class _Wire:
    """같은 앱을 ASGI 로 직접 부르는 쪽. 받은 메시지를 순서대로 적는다.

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

    def status(self) -> int | None:
        for message in self.sent:
            if message["type"] == "http.response.start":
                status = message["status"]
                return status if isinstance(status, int) else None
        return None

    def frames(self) -> list[tuple[int | None, dict[str, object]]]:
        chunks = [
            bytes(message["body"])
            for message in self.sent
            if message["type"] == "http.response.body"
        ]
        return _frames(b"".join(chunks).decode())


def _operator_scope(method: str, path: str) -> Scope:
    """운영자 로그인 쿠키를 든 요청. `Authorization` 머리는 싣지 않는다."""
    scope = _scope(method, path, "")
    scope["headers"] = [
        (b"cookie", CHANNEL["Cookie"].encode()),
        (b"content-type", b"application/json"),
    ]
    return scope


def _scope(method: str, path: str, token: str, last_event_id: str | None = None) -> Scope:
    headers = [
        (b"authorization", f"Bearer {token}".encode()),
        (b"content-type", b"application/json"),
    ]
    if last_event_id is not None:
        headers.append((b"last-event-id", last_event_id.encode()))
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
        "headers": headers,
        "client": ("127.0.0.1", 50000),
        "server": ("site.test", 80),
    }


def _call(app: FastAPI, scope: Scope, wire: _Wire) -> asyncio.Task[None]:
    """앱을 ASGI 로 한 번 부르는 태스크."""
    return asyncio.create_task(app(scope, wire.receive, wire.send))


async def _held(
    app: FastAPI, scope: Scope, body: Mapping[str, Json] | None = None
) -> tuple[asyncio.Task[None], _Wire]:
    """앱을 ASGI 로 불러 본문의 첫 조각까지 기다린다. 응답은 200 이고 열린 채 남는다 — 그 실행이
    문 앞에 서 있거나, 구독이 그 실행에 붙어 있다. 프레임을 해석하지 않는 이유는 운영자 채널의
    프레임에 `id:` 가 없어서다. 상태 코드를 보는 이유는 거절도 본문(봉투)이 있어서다 — 보지 않으면
    429 가 열린 응답으로 지나간다."""
    wire = _Wire(body)
    task = _call(app, scope, wire)
    await _until(lambda: any(m["type"] == "http.response.body" for m in wire.sent))
    assert wire.status() == 200, wire.sent
    return task, wire


async def test_도는_실행에_붙은_구독은_그_뒤_항목을_생기는_대로_받는다() -> None:
    """도는 실행이면 트레이스의 나머지를 보낸 뒤 실시간 전달에서 오는 것을 결말까지 보낸다(ADR
    0023). 모델이 문 앞에 선 동안 붙고, 문을 연 뒤 결말까지 받는다. `Last-Event-ID` 가 트레이스의
    마지막이면 트레이스에서 보낼 것이 없어 `so_far` 뒤에 실시간 전달만 온다."""
    model = _gated_model()
    app = _app(model=model)
    token = _token()
    starting = _Wire(_start("asking"))
    whole = _Wire()
    tail = _Wire()

    async with _lifespan(app):
        start = _call(app, _scope("POST", START, token), starting)
        await _until(lambda: starting.frames() != [])
        from_start = _call(app, _scope("GET", _subscribe_path("run-1"), token), whole)
        from_last = _call(app, _scope("GET", _subscribe_path("run-1"), token, "0"), tail)
        await _until(lambda: len(whole.frames()) >= 2 and tail.frames() != [])
        assert _types(whole.frames()) == [(0, "started"), (None, "writing")], (
            "도는 실행에 붙은 구독이 쓰는 글을 받지 않았다"
        )
        assert _types(tail.frames()) == [(None, "writing")]
        assert _writings(tail.frames()) == [("so_far", "")]
        model.gate.set()
        async with asyncio.timeout(5):
            await start
            await from_start
            await from_last

    assert _items(whole.frames()) == [(0, "started"), (2, "finished")]
    assert _only_items(whole.frames()) == starting.frames()
    assert _items(tail.frames()) == [(2, "finished")]


async def test_모델이_요청한_도구가_끝나기_전에_부르기_시작함_항목이_도착한다() -> None:
    """실행 도중의 이벤트는 생기는 대로 온다(ADR 0039). 루프가 `ctx.llm()` 한 번인 에이전트에서도
    도구를 요청한 모델 호출의 항목(`calling`)이 그 도구가 끝나기 전에 닿는다. 모으던 core 에서는
    결말 앞에 한꺼번에 나와, 도구가 끝나지 않는 동안 이 항목을 기다리다 기한에 걸린다. 도구를
    요청하지 않은 둘째 모델 호출은 항목 없이 인덱스만 지난다."""
    gate = asyncio.Event()
    app = _app(model=_adding_model(), tools=_gated_tools(gate))
    starting = _Wire(_start("looping"))

    async with _lifespan(app):
        start = _call(app, _scope("POST", START, _token()), starting)
        await _until(lambda: (1, "calling") in _types(starting.frames()))
        assert not gate.is_set()
        gate.set()
        async with asyncio.timeout(5):
            await start

    assert _types(starting.frames()) == [
        (0, "started"),
        (1, "calling"),
        (2, "progress"),
        (4, "finished"),
    ]


async def test_구독이_트레이스를_읽는_바로_그때_실행이_움직여도_빠짐도_중복도_없다() -> None:
    """트레이스 읽기와 실행 중 목록 보기 사이에 await 가 없다는 것을 잰다. 트레이스를 읽는 바로 그
    자리에서 모델의 문을 연다 — 둘 사이에 await 가 하나라도 끼면 실행이 그 틈에 결말까지 가 실행 중
    목록을 떠나고, 구독은 앞서 읽은 트레이스(시작 하나)와 빈 실행 중 목록을 보고 끝내지 못함으로
    닫는다. await 가 없으면 실행은 구독이 실시간 전달에 붙은 뒤에야 움직여 그 뒤의 이벤트가 실시간
    전달로 온다(ADR 0023)."""
    model = _gated_model()
    trace = FakeTrace()
    app = _app(model=model, trace=trace)
    token = _token()
    starting = _Wire(_start("asking"))
    subscribing = _Wire()

    async with _lifespan(app):
        start = _call(app, _scope("POST", START, token), starting)
        await _until(lambda: starting.frames() != [])
        trace.on_read = model.gate.set
        subscribe = _call(app, _scope("GET", _subscribe_path("run-1"), token), subscribing)
        async with asyncio.timeout(5):
            await start
            await subscribe

    assert _items(subscribing.frames()) == [(0, "started"), (2, "finished")]
    assert _only_items(subscribing.frames()) == starting.frames()


async def test_구독이_떠나도_실행은_끝까지_가고_다른_받는_쪽은_결말까지_받는다() -> None:
    """받는 쪽이 떠나 구독의 제너레이터가 닫히면 붙은 실시간 전달도 닫힌다(`_Subscription.frames`).
    떠난 쪽 때문에 실행이 서거나 같은 실행의 다른 받는 쪽이 끊기지 않는다(ADR 0014)."""
    model = _gated_model()
    trace = FakeTrace()
    app = _app(model=model, trace=trace)
    token = _token()
    starting = _Wire(_start("asking"))
    leaving = _Wire()

    async with _lifespan(app):
        start = _call(app, _scope("POST", START, token), starting)
        await _until(lambda: starting.frames() != [])
        subscribe = _call(app, _scope("GET", _subscribe_path("run-1"), token), leaving)
        await _until(lambda: leaving.frames() != [])
        leaving.leave()
        async with asyncio.timeout(5):
            await subscribe
        model.gate.set()
        async with asyncio.timeout(5):
            await start

    assert _items(leaving.frames()) == [(0, "started")]
    assert _types(starting.frames()) == [(0, "started"), (2, "finished")]
    assert trace.events[-1].type == "run_finished"


async def test_타임아웃으로_끝난_실행은_실패_항목으로_닫히고_실행_중_목록을_떠난다() -> None:
    """모델이 문 앞에서 영영 기다린다. `create_app` 이 받은 타임아웃이 그 호출을 끊어 시작 응답이
    실패 항목(고정 문구)으로 닫힌다(스토리 54). 응답의 흐름은 실행이 실행 중 목록을 떠나는 그
    자리에서 닫히므로 닫힌 것이 그 표지다 — 칸이 돌아오는 것은 아래 "칸의 반환" 절이 상한으로
    잰다(스토리 55). 앱의 수명은 깨지지 않고 닫히고, 트레이스의 결말이 그 시간을 든다."""
    model = _gated_model()
    trace = FakeTrace()
    app = _app(model=model, trace=trace, run_timeout_seconds=TIMEOUT)
    starting = _Wire(_start("asking"))

    async with _lifespan(app):
        start = _call(app, _scope("POST", START, _token()), starting)
        async with asyncio.timeout(5):
            await start

    assert starting.frames() == [
        (0, {"type": "started", "run_id": "run-1"}),
        (1, {"type": "failed", "message": FAILED_MESSAGE, "run_id": "run-1", "cause": "timeout"}),
    ]
    failed = trace.events[-1]
    assert isinstance(failed, RunFailed)
    assert failed.error == TIMED_OUT
    assert not model.gate.is_set()


async def test_토큰이_만료돼도_열린_스트림은_끊기지_않고_같은_토큰의_다음_요청은_401이다() -> None:
    """토큰은 요청 하나를 여는 것이고 연결은 그 요청이다(스토리 15). 시계는 토큰의 시간 클레임을
    세는 그것이다 — 검증 자리가 시계 포트를 받아서 이것을 잴 수 있다(티켓 01의 결정)."""
    model = _gated_model()
    clock = StepClock()
    app = _app(model=model, clock=clock)
    token = _token()
    wire = _Wire(_start("asking"))

    async with _lifespan(app):
        call = asyncio.create_task(app(_scope("POST", START, token), wire.receive, wire.send))
        await _until(lambda: wire.frames() != [])
        clock.at = T0 + timedelta(seconds=300 + 31)
        model.gate.set()
        async with asyncio.timeout(5):
            await call
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://site.test") as c:
            later = await c.get(_subscribe_path("run-1"), headers=bearer(token))

    assert _types(wire.frames()) == [(0, "started"), (2, "finished")]
    assert later.status_code == 401


async def test_운영자_쿠키는_최종_사용자_경로를_서명_토큰은_운영자_채널을_열지_못한다() -> None:
    """두 자격이 서로의 면에서 통하지 않는다. 최종 사용자 면의 401만 `WWW-Authenticate: Bearer` 를
    싣고 운영자 면의 401은 싣지 않는다. 거절된 요청은 트레이스를 남기지 않는다."""
    trace = FakeTrace()
    app = _app(trace=trace)

    async with _serving(app) as client:
        cookie_on_end_user = await client.post(START, json=_start("echo"), headers=CHANNEL)
        token_on_operator = await client.post("/runs", json=_start("echo"), headers=_as())

    assert cookie_on_end_user.status_code == 401
    assert cookie_on_end_user.headers["www-authenticate"] == "Bearer"
    assert token_on_operator.status_code == 401
    assert "www-authenticate" not in token_on_operator.headers
    assert trace.events == []
    assert CHANNEL["Cookie"].split("=", 1)[1] not in cookie_on_end_user.text


# 상한 — 너무 길거나 잦은 요청은 422·429 로 거절된다(ADR 0023, end-user-channel 티켓 02). 셈은
# 채널이 프로세스 메모리에 든다. 동시 실행과 구독은 열린 채 남은 응답이 칸을 쥐고 있어야 하므로
# 둘째 구동자로 붙잡고(`_held`), 거절될 요청은 `ASGITransport` 로 민다 — 429 는 응답이 곧 끝난다.
# 거절되지 않으면 끝나지 않을 요청은 기한 안에서 민다. 429 봉투의 상한의 종류(`limit`)는 범위와
# 무관하다 — 동시 실행의 세 범위는 모두 `concurrent_runs`, 시간당의 두 범위는 `hourly_runs` 다(ADR
# 0023 의 2026-10-23 이력).

type Refusal = tuple[int, object, object, object, str | None]

CONCURRENT: Refusal = (
    429,
    "too_many_requests",
    "동시 실행 수의 상한을 넘었다",
    "concurrent_runs",
    "5",
)
SUBSCRIPTIONS: Refusal = (429, "too_many_requests", "구독 수의 상한을 넘었다", "subscriptions", "5")


def _hourly(retry_after: int) -> Refusal:
    return (
        429,
        "too_many_requests",
        "시간당 실행 수의 상한을 넘었다",
        "hourly_runs",
        str(retry_after),
    )


def _refusal(response: Response) -> Refusal:
    """거절 응답의 상태 코드, 어휘, 문구, 상한의 종류, `Retry-After`. 봉투는 네 필드에 상한의 종류
    하나를 더한 것이다."""
    body = response.json()
    assert set(body) == {"code", "message", "violations", "request_id", "limit"}, body
    return (
        response.status_code,
        body["code"],
        body["message"],
        body["limit"],
        response.headers.get("Retry-After"),
    )


def _starting(token: str) -> Scope:
    return _scope("POST", START, token)


def _subscribing(token: str, run_id: str = "run-1") -> Scope:
    return _scope("GET", _subscribe_path(run_id), token)


def _other_site() -> dict[str, str]:
    """둘째 사이트의 최종 사용자. 상한 표는 기본값이다."""
    return bearer(_token(key=OTHER_KEY, issuer=OTHER_ISSUER))


async def test_요청_글자_수는_코드_포인트로_세고_상한을_넘으면_body_request_의_422다() -> None:
    """바이트도 UTF-16 단위도 아니다 — BMP 밖 글자도 한 글자다(명세 "상한"). 422 가 429 보다
    먼저이고 셈에 들지 않으며 core 에 닿지 않는다. 시간당 상한을 둘로 둔 사이트에서 넘친 요청 뒤에도
    둘째 시작이 서고, 시간당 상한이 찬 뒤에 넘친 요청은 여전히 422 다."""
    limits = SiteLimits(request_chars=3, hourly_runs_per_principal=2)
    plugins = FakePlugins()

    async with _serving(_app(plugins=plugins, sites=_site(limits=limits))) as client:
        fits = await client.post(START, json=_start("echo", "가😀b"), headers=_as())
        calls = plugins.calls
        over = await client.post(START, json=_start("echo", "가😀bc"), headers=_as())
        untouched = plugins.calls == calls
        second = await client.post(START, json=_start("echo", "abc"), headers=_as())
        exhausted = await client.post(START, json=_start("echo", "가😀bc"), headers=_as())

    assert fits.status_code == second.status_code == 200
    assert over.status_code == exhausted.status_code == 422
    assert [v["field"] for v in over.json()["violations"]] == ["body.request"]
    assert untouched


async def test_적지_않은_요청_글자_수의_상한은_기본값_20000자다() -> None:
    """01 이 계약의 422 설명에 글자로 적은 값이 채널의 상수 하나에서 온다(티켓 02)."""
    edge = _start("echo", "a" * DEFAULT_REQUEST_CHARS)
    over = _start("echo", "a" * (DEFAULT_REQUEST_CHARS + 1))

    async with _serving(_app()) as client:
        fits = await client.post(START, json=edge, headers=_as())
        refused = await client.post(START, json=over, headers=_as())

    assert DEFAULT_REQUEST_CHARS == 20_000
    assert fits.status_code == 200
    assert refused.status_code == 422


async def test_주체별_동시_실행은_둘이고_셋째는_core_에_닿지_않는_429와_Retry_After_5다() -> None:
    """실행이 언제 끝날지 알 수 없어 짐작하지 않는다(명세 "상한"). 다른 주체는 그대로 시작한다.
    걸린 요청은 core 에 닿지 않아 포트도 트레이스도 그대로다 — 목록 밖 에이전트로 보낸 시작도
    404 보다 429 가 먼저다. 본문의 형식 오류는 429 보다 422 가 먼저다. 서버 기록 한 줄이 사이트의
    발급자와 상한의 범위를 들고 주체는 들지 않는다(스토리 53)."""
    model = _gated_model(answers=2)
    plugins = FakePlugins()
    trace = FakeTrace()
    stderr = io.StringIO()
    app = _app(model=model, plugins=plugins, trace=trace, stderr=stderr)
    token = _token()

    async with _serving(app) as client:
        first, _ = await _held(app, _starting(token), _start("asking"))
        second, _ = await _held(app, _starting(token), _start("asking"))
        before = (plugins.calls, list(trace.events))
        third = await client.post(START, json=_start("echo"), headers=_as())
        outside = await client.post(START, json=_start("secret"), headers=_as())
        malformed = await client.post(START, json={**_start("echo"), "model": "x"}, headers=_as())
        after = (plugins.calls, list(trace.events))
        other = await client.post(START, json=_start("echo"), headers=_as("bob"))
        model.gate.set()
        async with asyncio.timeout(5):
            await first
            await second

    assert _refusal(third) == _refusal(outside) == CONCURRENT
    assert malformed.status_code == 422
    assert after == before
    assert other.status_code == 200
    lines = [line for line in stderr.getvalue().splitlines() if "status=429" in line]
    assert len(lines) == 2
    for line in lines:
        assert f"LimitExceeded: 사이트 {ISSUER}" in line
        assert "주체별 동시 실행 수 상한 2" in line
        assert "alice" not in line


async def test_결정도_동시_실행의_칸을_차지하고_남의_실행에도_404보다_429가_먼저다() -> None:
    """멈춰 둔 실행을 한꺼번에 승인해 상한을 넘기지 못한다(ADR 0023). 결정 하나와 시작 하나가
    칸 둘을 채운다. 거절된 결정은 core 에 닿지 않아 쓰이지 않는다. 남의 실행에 낸 결정이 드러내는
    것은 요청하는 쪽 자신의 셈이라 노출이 아니다(명세 "상한"). 형식이 틀린 결정은 429 보다 422 가
    먼저다."""
    gate = asyncio.Event()
    model = _gated_model()
    trace = FakeTrace()
    for run_id in ("held-1", "held-2"):
        _write(trace, run_id, _started(run_id, agent="gated"), _paused(run_id))
    _write(trace, "bobs", _started("bobs", BOB, "gated"), _paused("bobs"))
    app = _app(model=model, trace=trace, tools=_gated_tools(gate))
    token = _token()

    async with _serving(app) as client:
        deciding, _ = await _held(app, _scope("POST", _decide_path("held-1"), token), APPROVE)
        starting, _ = await _held(app, _starting(token), _start("asking"))
        before = list(trace.events)
        decision = await client.post(_decide_path("held-2"), json=APPROVE, headers=_as())
        foreign = await client.post(_decide_path("bobs"), json=APPROVE, headers=_as())
        start = await client.post(START, json=_start("echo"), headers=_as())
        malformed = await client.post(
            _decide_path("held-2"), json={"decision": "approve"}, headers=_as()
        )
        after = list(trace.events)
        gate.set()
        model.gate.set()
        async with asyncio.timeout(5):
            await deciding
            await starting

    assert _refusal(decision) == _refusal(foreign) == _refusal(start) == CONCURRENT
    assert malformed.status_code == 422
    assert after == before


async def test_이어_가기도_동시_실행의_칸을_차지하고_남의_앞_실행에도_429가_먼저다() -> None:
    """이어 가기도 실행 하나라 시작과 같은 상한을 지난다(end-user-continuation 스토리 12). 이어 가기
    하나와 시작 하나가
    칸 둘을 채우면 셋째 이어 가기는 core 에 닿지 않는다 — 남의 앞 실행을 가리킨 것도 404 보다 429 가
    먼저이고, 드러나는 것은 요청하는 쪽 자신의 셈뿐이다."""
    model = _gated_model(answers=2)
    trace = FakeTrace()
    _finished_own(trace, "mine")
    _finished_own(trace, "bobs", BOB)
    app = _app(model=model, trace=trace)
    token = _token()

    async with _serving(app) as client:
        continuing, _ = await _held(
            app, _scope("POST", _continue_path("mine"), token), _start("asking")
        )
        starting, _ = await _held(app, _starting(token), _start("asking"))
        before = list(trace.events)
        again = await client.post(_continue_path("mine"), json=_start("echo"), headers=_as())
        foreign = await client.post(_continue_path("bobs"), json=_start("echo"), headers=_as())
        after = list(trace.events)
        model.gate.set()
        async with asyncio.timeout(5):
            await continuing
            await starting

    assert _refusal(again) == _refusal(foreign) == CONCURRENT
    assert after == before


async def test_이어_가기도_시간당_셈에_들고_남의_앞_실행에도_429가_먼저다() -> None:
    """시작 하나와 이어 가기 하나가 시간당 상한 둘을 채우면 다음 이어 가기는 걸린다."""
    trace = FakeTrace()
    _finished_own(trace, "bobs", BOB)
    app = _app(trace=trace, sites=_site(limits=SiteLimits(hourly_runs_per_principal=2)))

    async with _serving(app) as client:
        started = await client.post(START, json=_start("echo"), headers=_as())
        continued = await client.post(_continue_path("run-1"), json=_start("echo"), headers=_as())
        again = await client.post(_continue_path("run-2"), json=_start("echo"), headers=_as())
        foreign = await client.post(_continue_path("bobs"), json=_start("echo"), headers=_as())

    assert started.status_code == continued.status_code == 200
    assert _refusal(again) == _refusal(foreign) == _hourly(3600)


async def test_사이트별_동시_실행은_그_사이트의_주체를_합쳐_세고_다른_사이트는_따로_센다() -> None:
    """로그인하지 않은 최종 사용자에게 매번 새 `sub` 를 주는 연동에서도 비용이 묶인다(ADR 0023).
    기본값 20 을 사이트의 상한 표(`SiteLimits`)로 6 까지 낮춰 잰다 — 주체 셋이 각자 둘을 채우면
    넷째 주체의 첫 시작이 걸린다. 사이트 파일에서 그 표로 옮기는 것은 `tests/test_main.py` 가
    잰다."""
    model = _gated_model(answers=6)
    app = _app(model=model, sites=_site(limits=SiteLimits(concurrent_runs_per_site=6)))
    held: list[asyncio.Task[None]] = []

    async with _serving(app) as client:
        for subject in ("alice", "bob", "carol"):
            for _ in range(2):
                task, _ = await _held(app, _starting(_token(subject)), _start("asking"))
                held.append(task)
        dave = await client.post(START, json=_start("echo"), headers=_as("dave"))
        other = await client.post(START, json=_start("echo"), headers=_other_site())
        model.gate.set()
        async with asyncio.timeout(5):
            for task in held:
                await task

    assert _refusal(dave) == CONCURRENT
    assert other.status_code == 200


async def test_전역_동시_실행은_모든_사이트를_합쳐_세고_운영자_채널은_세지도_걸리지도_않는다() -> (
    None
):
    """기계 하나의 몫이라 `serve` 인자이고 `create_app` 이 받는다(스토리 45). 사이트 둘이 하나씩
    채우면 셋째는 어느 사이트의 누구든 걸린다. 운영자 채널의 실행은 칸을 차지하지 않고, 칸이 찬
    뒤에도 운영자 채널은 선다(ADR 0023)."""
    model = _gated_model(answers=3)
    app = _app(model=model, end_user_concurrent_runs=2)

    async with _serving(app) as client:
        operating, _ = await _held(app, _operator_scope("POST", "/runs"), _start("asking"))
        mine, _ = await _held(app, _starting(_token()), _start("asking"))
        theirs, _ = await _held(
            app, _starting(_token(key=OTHER_KEY, issuer=OTHER_ISSUER)), _start("asking")
        )
        bob = await client.post(START, json=_start("echo"), headers=_as("bob"))
        operator = await client.post("/runs", json=_start("echo"), headers=CHANNEL)
        model.gate.set()
        async with asyncio.timeout(5):
            for task in (operating, mine, theirs):
                await task

    assert _refusal(bob) == CONCURRENT
    assert operator.status_code == 200


async def test_주체별_시간당_실행은_미끄러지는_창이고_Retry_After_는_남은_초다() -> None:
    """최근 3,600초 안의 시작 시각을 센다(명세 "상한"). 가장 오래된 시각이 창을 나가는 초를 올림해
    싣고(1,800.5초는 1,801), 그 시각이 되면 창 밖이라 다시 받는다. 시계는 토큰의 시간 클레임을 세는
    그것이라 토큰도 그때그때 새로 서명한다."""
    clock = StepClock()
    app = _app(clock=clock, sites=_site(limits=SiteLimits(hourly_runs_per_principal=2)))
    statuses: list[int] = []
    refusals: list[Refusal] = []

    async with _serving(app) as client:
        for seconds in (0, 600, 1799.5, 3599, 3600, 3600):
            clock.at = T0 + timedelta(seconds=seconds)
            headers = bearer(_token(at=clock.at))
            response = await client.post(START, json=_start("echo"), headers=headers)
            statuses.append(response.status_code)
            if response.status_code == 429:
                refusals.append(_refusal(response))

    assert statuses == [200, 200, 429, 429, 200, 429]
    assert refusals == [_hourly(1801), _hourly(1), _hourly(600)]


async def test_사이트별_시간당_실행은_그_사이트의_주체를_합쳐_세고_결정도_센다() -> None:
    """시작과 결정 모두 모델을 돌리는 요청이다(명세 "상한"). 한 사람의 시작과 결정, 다른 사람의
    시작이 셋을 채우면 셋째 사람이 걸린다. 다른 사이트는 따로 센다."""
    app = _app(sites=_site(limits=SiteLimits(hourly_runs_per_site=3)))

    async with _serving(app) as client:
        run_id = await _paused_run(client)
        decided = await client.post(_decide_path(run_id), json=APPROVE, headers=_as())
        bob = await client.post(START, json=_start("echo"), headers=_as("bob"))
        carol = await client.post(START, json=_start("echo"), headers=_as("carol"))
        other = await client.post(START, json=_start("echo"), headers=_other_site())

    assert decided.status_code == bob.status_code == other.status_code == 200
    assert _refusal(carol) == _hourly(3600)


async def test_적지_않은_주체별_시간당_실행의_상한은_기본값_60이다() -> None:
    async with _serving(_app()) as client:
        statuses = [
            (await client.post(START, json=_start("echo"), headers=_as())).status_code
            for _ in range(61)
        ]

    assert statuses == [200] * 60 + [429]


async def test_주체별_구독은_넷까지이고_시작_응답은_세지_않으며_하나가_떠나면_다시_붙는다() -> None:
    """구독 수는 열린 구독 연결(`GET`)의 수다. 시작·결정·이어 가기 응답의 연결은 동시 실행이
    센다(명세 "등록부와 구독"). 다섯째는 429 이고 남의 실행에 낸 구독도 404 보다 429 가 먼저다.
    형식이 틀린 `Last-Event-ID` 는 429 보다 422 가 먼저다. 걸린 구독은 트레이스를 읽지 않는다.
    하나가 떠나면 그 자리가 돌아온다."""
    model = _gated_model()
    trace = FakeTrace()
    _write(trace, "bobs", _started("bobs", BOB), _finished("bobs"))
    app = _app(model=model, trace=trace)
    token = _token()

    async with _serving(app) as client:
        start, _ = await _held(app, _starting(token), _start("asking"))
        subscribed = [
            await _held(app, _subscribing(token))
            for _ in range(DEFAULT_SUBSCRIPTIONS_PER_PRINCIPAL)
        ]
        reads = list(trace.reads)
        async with asyncio.timeout(5):
            fifth = await _subscribe(client, "run-1")
            foreign = await _subscribe(client, "bobs")
            malformed = await _subscribe(client, "run-1", "abc")
        untouched = trace.reads == reads
        leaving_task, leaving = subscribed[0]
        leaving.leave()
        async with asyncio.timeout(5):
            await leaving_task
        again, _ = await _held(app, _subscribing(token))
        model.gate.set()
        async with asyncio.timeout(5):
            for task in (start, again, *(task for task, _ in subscribed[1:])):
                await task

    assert DEFAULT_SUBSCRIPTIONS_PER_PRINCIPAL == 4
    assert _refusal(fifth) == _refusal(foreign) == SUBSCRIPTIONS
    assert malformed.status_code == 422
    assert untouched


async def test_응답이_막힌_채_떠난_구독도_구독_수를_돌려준다() -> None:
    """받는 쪽이 막혀 응답의 태스크들이 멈추면 구독의 제너레이터는 yield 에 멈춘 채 버려진다. 그래도
    떠난 뒤 구독 수가 돌아와 다음 구독이 선다(티켓 01 이 넘긴 메모). 구독 수를 하나로 낮춰 잰다.
    구독 수를 응답의 제너레이터의 `finally` 에서 줄이는 모양은 여기서 빨갛다(변이 표). 끝난 실행의
    프레임이 응답의 태스크들이 쥘 수 있는 것보다 많아야 제너레이터가 yield 에 멈춘다. 가장 바깥
    미들웨어는 막힌 send 에 남으므로 다음 구독 뒤에 막힘을 풀어 그 호출을 끝낸다. 그 호출이 어떻게
    끝나는지는 재지 않는다 — 이 구동자의 send 는 떠난 뒤에도 막힘을 풀 때까지 막혀 있어, 풀린 바깥
    미들웨어가 이미 닫힌 안쪽 흐름에 닿아 예외로 끝난다."""
    trace = FakeTrace()
    notes = [
        ToolCalled(run_id=RunId("long"), ts=T0, tool=f"note-{index}", ok=True)
        for index in range(20)
    ]
    _write(trace, "long", _started("long"), *notes, _finished("long"))
    app = _app(trace=trace, sites=_site(limits=SiteLimits(subscriptions_per_principal=1)))
    token = _token()

    async with _serving(app) as client:
        stuck, stuck_wire = await _held(app, _subscribing(token, "long"))
        stuck_wire.hold()
        await asyncio.sleep(0.05)
        stuck_wire.leave()
        await asyncio.sleep(0.05)
        async with asyncio.timeout(5):
            again = await _subscribe(client, "long")
        stuck_wire.release()
        async with asyncio.timeout(5):
            await asyncio.wait({stuck})
        stuck.exception()

    assert again.status_code == 200
    assert _types(_frames(again.text))[-1] == (21, "finished")


# 칸의 반환 — 동시 실행의 칸은 실행의 태스크가 끝나는 한 자리에서 꼭 한 번 돌아온다(스토리 55, 명세
# "상한"). 주체별 동시 실행을 하나로 낮춰, 앞의 것이 칸을 돌려주지 않았으면 다음 요청이 429 가 되게
# 한다.

ONE_AT_A_TIME = SiteLimits(concurrent_runs_per_principal=1)


async def test_실행_전_실패와_결말은_칸을_돌려줘_다음_요청이_선다() -> None:
    """차례대로 목록 밖 에이전트(404), 꺼진 에이전트(409), 구성 오류(500), 일시정지, 결정의 실행 전
    실패(지나간 자리 409, 남의 실행 404), 실패, 끝남이다. 어느 것도 다음 요청을 막지 않는다."""
    plugins = FakePlugins()
    plugins.disabled = frozenset({PluginKey(kind=PluginKind.AGENT, name=PluginName("working"))})
    trace = FakeTrace()
    _write(trace, "bobs", _started("bobs", BOB, "gated"), _paused("bobs"))
    app = _app(plugins=plugins, trace=trace, sites=_site(limits=ONE_AT_A_TIME))
    stale = {"decision": "approve", "pause_index": 0}

    async with _serving(app) as client:
        refused = [
            await client.post(START, json=_start(agent), headers=_as())
            for agent in ("secret", "working", "unloadable")
        ]
        run_id = await _paused_run(client)
        passed = await client.post(_decide_path(run_id), json=stale, headers=_as())
        foreign = await client.post(_decide_path("bobs"), json=APPROVE, headers=_as())
        failed = await client.post(START, json=_start("silent"), headers=_as())
        finished = await client.post(START, json=_start("echo"), headers=_as())
        last = await client.post(START, json=_start("echo"), headers=_as())

    assert [response.status_code for response in refused] == [404, 409, 500]
    assert (passed.status_code, foreign.status_code) == (409, 404)
    assert _types(_frames(failed.text))[-1][1] == "failed"
    assert finished.status_code == last.status_code == 200


async def test_타임아웃으로_끝난_실행도_칸을_돌려준다() -> None:
    """걸린 실행이 칸을 다시 시작할 때까지 붙잡던 열린 문제가 타임아웃으로 닫혔다(티켓 03). 모델이
    문 앞에서 영영 기다리고, 기한이 그 실행을 끊은 뒤 다음 시작이 선다."""
    model = _gated_model()
    app = _app(model=model, sites=_site(limits=ONE_AT_A_TIME), run_timeout_seconds=TIMEOUT)

    async with _serving(app) as client, asyncio.timeout(5):
        timed_out = await client.post(START, json=_start("asking"), headers=_as())
        admitted = await client.post(START, json=_start("echo"), headers=_as())

    assert _types(_frames(timed_out.text)) == [(0, "started"), (1, "failed")]
    assert admitted.status_code == 200
    assert not model.gate.is_set()


async def test_앱이_멈추며_취소한_실행도_칸을_돌려준다() -> None:
    """앱의 수명이 닫히면 남은 실행은 스스로 끝나기를 기다려 주지 않고 곧바로 취소된다(ADR 0014).
    수명은 취소된 실행의 태스크가 끝나기를 기다리고, 그 끝에 MCP 서버의 닫기가 든다(ADR 0034. 이
    테스트의 가짜 도구 포트에는 서버가 없다). 그 취소도 칸을 돌려주는 자리를 지난다. 같은 앱의
    수명을 다시 열어 잰다 — 셈은 앱이 들고 있다."""
    model = _gated_model()
    app = _app(model=model, sites=_site(limits=ONE_AT_A_TIME))

    async with _serving(app) as client:
        held, _ = await _held(app, _starting(_token()), _start("asking"))
        refused = await client.post(START, json=_start("echo"), headers=_as())
    async with asyncio.timeout(5):
        await held
    async with _serving(app) as client:
        admitted = await client.post(START, json=_start("echo"), headers=_as())

    assert _refusal(refused) == CONCURRENT
    assert admitted.status_code == 200
    assert not model.gate.is_set()


async def test_앱이_멈추며_취소한_실행은_원격_서버에_세션_종료_요청을_보낸다(
    tmp_path: Path,
) -> None:
    """수명을 닫으면 도는 실행이 곧바로 취소되고, 수명은 그 실행의 태스크가 끝나기를 기다린다. 그
    끝에 서버의 닫기가 들므로 수명이 닫히고 나면 종료 요청이 서버에 닿아 있다(스토리 12). 서버가
    잠드는 도구를 받은 뒤, 곧 도구 호출 도중에 수명을 닫는다."""
    with serving(tmp_path) as fixture:
        plugins = FakePlugins()
        plugins.remote_url = fixture.url
        app = _app(plugins=plugins, tools=McpTools())

        async with _serving(app):
            held, _ = await _held(app, _starting(_token()), _start("remote-slow"))
            await _until(fixture.slow_marker.exists, within=30)
        async with asyncio.timeout(5):
            await held
        deleted = fixture.headers_of("DELETE")
        sessions = {
            h["mcp-session-id"] for h in fixture.headers_of("POST") if "mcp-session-id" in h
        }

    assert len(deleted) == 1, "앱이 멈추며 취소한 실행이 종료 요청을 보내지 않았다"
    assert deleted[0]["mcp-session-id"] in sessions


async def test_시작_응답의_연결이_끊겨도_칸은_실행이_끝날_때까지_차_있다() -> None:
    """끊김은 전송의 사건이지 사람의 결정이 아니다 — 실행은 계속 돌고 칸도 그대로다(ADR
    0014). 실행이 끝나면 돌아온다. 끝을 보는 것은 같은 실행에 붙은 구독이고, 그 구독이 닫힌 때는
    칸이 이미 돌아온 뒤다 — 칸을 돌려주는 것과 줄을 끝내는 것 사이에 await 가 없다."""
    model = _gated_model()
    app = _app(model=model, sites=_site(limits=ONE_AT_A_TIME))
    token = _token()

    async with _serving(app) as client:
        start, starting = await _held(app, _starting(token), _start("asking"))
        watch, watching = await _held(app, _subscribing(token))
        starting.leave()
        async with asyncio.timeout(5):
            await start
        refused = await client.post(START, json=_start("echo"), headers=_as())
        model.gate.set()
        async with asyncio.timeout(5):
            await watch
        admitted = await client.post(START, json=_start("echo"), headers=_as())

    assert _types(starting.frames()) == [(0, "started")]
    assert _items(watching.frames()) == [(0, "started"), (2, "finished")]
    assert _refusal(refused) == CONCURRENT
    assert admitted.status_code == 200


# 백로그 — 느린 수신자 하나가 메모리를 끝없이 쌓지 않는다(스토리 56, 명세 "백로그")


async def test_뒤처진_연결은_백로그_상한에서_그_연결만_닫히고_실행과_구독은_끝까지_간다() -> None:
    """연결마다 쌓이는 이벤트는 1,000 까지이고 넘으면 그 연결의 줄을 끝낸다. 실행은 받는 쪽을
    기다리지 않고 계속 간다(ADR 0014). 버려도 잃는 것이 없다 — 그 이벤트는 트레이스에 있고 최종
    사용자는 구독으로 다시 붙는다. 시작 응답을 막아 둔 채 실행이 넘치게 내고 모델 앞에 다시 서면,
    풀어 준 시작 응답은 실행이 끝나기 전에 결말 없이 끝난다 — 넘친 이벤트만 버리고 줄을 남기는
    구현이면 끝나지 않고 결말까지 받는다. 막히지 않은 구독은 결말까지 받는다. 막힌 응답이 받은 것은
    상한만큼과 응답의 태스크들이 이미 쥐고 있던 몇이다. 잘린 쪽은 마지막으로 받은 `id` 를
    `Last-Event-ID` 로 보내 다시 붙고, 둘을 이으면 빠짐도 중복도 없다."""
    model = _gated_model(answers=2)
    trace = FakeTrace()
    app = _app(model=model, trace=trace)
    token = _token()

    async with _lifespan(app):
        start, starting = await _held(app, _starting(token), _start("chatty"))
        starting.hold()
        watch, watching = await _held(app, _subscribing(token))
        await _until(model.waiting.is_set)
        model.waiting.clear()
        model.gate.set()
        model.gate.clear()
        await _until(model.waiting.is_set, within=10)
        starting.release()
        done, _ = await asyncio.wait([start], timeout=10)
        assert done, "잘린 시작 응답이 끝나지 않았다"
        await start
        cut_while_running = trace.events[-1].type != "run_finished"
        last_seen = str(starting.frames()[-1][0])
        resuming = _scope("GET", _subscribe_path("run-1"), token, last_seen)
        resume, resumed = await _held(app, resuming)
        model.gate.set()
        async with asyncio.timeout(5):
            await watch
            await resume

    assert cut_while_running
    seen = starting.frames() + _only_items(resumed.frames())
    assert seen == _only_items(watching.frames())
    assert trace.events[-1].type == "run_finished"
    assert len(trace.events) == BURST + 4
    assert len(_only_items(watching.frames())) == BURST + 2
    assert _items(watching.frames())[-1] == (BURST + 3, "finished")
    cut = _types(starting.frames())
    assert all(kind != "finished" for _, kind in cut)
    assert BACKLOG_FRAMES < len(cut) <= BACKLOG_FRAMES + 10


# CORS — 허용 출처의 페이지가 성공 응답도 에러 봉투도 읽는다(ADR 0023, end-user-channel 티켓 04).
# 미들웨어의 자리와 범위(preflight, 허용 밖 출처, 접두사 밖, 사이트 둘, 예기치 않은 500)는
# `tests/test_server.py` 의 CORS 절이 잰다. 여기서는 진짜 라우트가 낸 상태 코드마다 헤더가 붙는지
# 본다.


async def test_허용_출처의_요청은_200과_에러_응답_모두에_CORS_헤더_셋을_받는다() -> None:
    """페이지 안 위젯이 에러 봉투를 읽는다(스토리 24). 401 은 인증이, 404·409·422·429·500 은 표가
    낸다 — CORS 가 인증과 라우터를 감싸므로 어느 것에나 붙는다. 노출 헤더가 추적 식별자와
    `Retry-After` 를 들어 위젯이 다시 보낼 때를 읽고 식별자를 운영자에게 건넬 수 있다(스토리 34).
    429 는 시간당 상한을 하나로 낮춘 앱에서 낸다."""
    origin = {"Origin": ORIGIN}
    hourly_once = _site(limits=SiteLimits(hourly_runs_per_principal=1))

    async with _serving(_app(sites=hourly_once)) as limited:
        await limited.post(START, json=_start("echo"), headers=_as() | origin)
        busy = await limited.post(START, json=_start("echo"), headers=_as() | origin)
    async with _serving(_app()) as client:
        ok = await client.post(START, json=_start("echo"), headers=_as() | origin)
        refused = await client.post(START, json=_start("echo"), headers=origin)
        missing = await client.post(START, json=_start("secret"), headers=_as() | origin)
        run_id = await _paused_run(client)
        stale = await client.post(
            _decide_path(run_id),
            json={"decision": "approve", "pause_index": 0},
            headers=_as() | origin,
        )
        invalid = await client.post(
            START, json={**_start("echo"), "model": "x"}, headers=_as() | origin
        )
        broken = await client.post(START, json=_start("unloadable"), headers=_as() | origin)

    responses = {
        200: ok,
        401: refused,
        404: missing,
        409: stale,
        422: invalid,
        429: busy,
        500: broken,
    }
    for status, response in responses.items():
        assert response.status_code == status
        assert response.headers["access-control-allow-origin"] == ORIGIN, status
        assert response.headers["vary"] == "Origin", status
        assert response.headers["access-control-expose-headers"] == "Retry-After, X-Request-Id"
    assert "retry-after" in busy.headers


async def test_이어_가기의_에러도_JSON_봉투이고_허용_출처에_CORS_헤더가_붙는다() -> None:
    """페이지 안 위젯이 이어 가기의 에러 봉투도 읽어 404 와 409 와 500 을 가를 수
    있다(end-user-continuation 스토리 11. 무엇을 할지는 web-widget 이 정한다). 401 은 인증이,
    나머지는 표가 낸다. 500 은 운영자의 구성 실수라 위젯이 대화를 지우지 않을 몫이다."""
    origin = {"Origin": ORIGIN}
    trace = FakeTrace()
    _write(trace, "held", _started("held", agent="gated"), _paused("held"))
    _finished_own(trace, "mine")
    hourly_once = _site(limits=SiteLimits(hourly_runs_per_principal=1))

    async with _serving(_app(sites=hourly_once)) as limited:
        await limited.post(START, json=_start("echo"), headers=_as() | origin)
        busy = await limited.post(
            _continue_path("run-1"), json=_start("echo"), headers=_as() | origin
        )
    async with _serving(_app(trace=trace)) as client:
        refused = await client.post(_continue_path("held"), json=_start("echo"), headers=origin)
        missing = await client.post(
            _continue_path("nothing"), json=_start("echo"), headers=_as() | origin
        )
        paused = await client.post(
            _continue_path("held"), json=_start("echo"), headers=_as() | origin
        )
        invalid = await client.post(
            _continue_path("..%2Fescape"), json=_start("echo"), headers=_as() | origin
        )
        broken = await client.post(
            _continue_path("mine"), json=_start("unloadable"), headers=_as() | origin
        )

    responses = {401: refused, 404: missing, 409: paused, 422: invalid, 429: busy, 500: broken}
    fields = {"code", "message", "violations", "request_id"}
    for status, response in responses.items():
        assert response.status_code == status
        assert response.headers["content-type"] == "application/json", status
        expected = fields | {"limit"} if status == 429 else fields
        assert set(response.json()) == expected, status
        assert response.headers["access-control-allow-origin"] == ORIGIN, status


# 계약 — 새 접두사에서 항목을 흘리는 경로 넷과 항목 유니온(멈추기는 아래 "멈추기" 절)


END_USER_OPERATIONS = (
    (START, "post", "start_end_user_run"),
    (DECISIONS, "post", "decide_end_user_approval"),
    (SUBSCRIPTION, "get", "subscribe_end_user_run"),
    (CONTINUATION, "post", "continue_end_user_run"),
)
ITEMS = {
    "StartedItem": "started",
    "CallingItem": "calling",
    "WrittenItem": "written",
    "ProgressItem": "progress",
    "PausedItem": "paused",
    "DecidedItem": "decided",
    "FinishedItem": "finished",
    "FailedItem": "failed",
    "UnfinishedItem": "unfinished",
}


def test_항목을_흘리는_경로_넷이_지은_operation_id_와_봉투_에러_문서와_메시지_유니온을_든다() -> (
    None
):
    """에러는 스트림이 시작되기 전의 JSON 봉투다. 429 는 상한의 종류를 더 든 봉투이고
    `Retry-After` 를 문서에 든다(ADR 0023 과 그 2026-10-23 이력)."""
    paths = _app().openapi()["paths"]
    envelope = {"$ref": "#/components/schemas/ErrorEnvelope"}
    limited = {"$ref": "#/components/schemas/LimitEnvelope"}

    for path, method, operation_id in END_USER_OPERATIONS:
        operation = paths[path][method]
        assert operation["operationId"] == operation_id, path
        errors = {status for status in operation["responses"] if not status.startswith("2")}
        assert errors == {"401", "404", "409", "422", "429", "500"}, path
        for status in errors:
            content = operation["responses"][status]["content"]
            expected = limited if status == "429" else envelope
            assert content == {"application/json": {"schema": expected}}, (path, status)
        assert set(operation["responses"]["429"]["headers"]) == {"Retry-After"}, path
        item = operation["responses"]["200"]["content"]["text/event-stream"]["itemSchema"]
        assert item["properties"]["data"]["contentSchema"] == {
            "$ref": "#/components/schemas/EndUserMessage"
        }, path


def test_메시지_유니온은_항목_유니온과_조각_writing_이고_part_의_값은_셋이다() -> None:
    """항목에는 `id` 가 있고 조각에는 없다. 합에 이름을 붙여 생성 클라이언트가 익명 합을 받지 않고,
    항목 유니온 `EndUserItem` 은 따로 남는다(answer-streaming 명세 "조각 메시지")."""
    schemas = _app().openapi()["components"]["schemas"]

    assert {member["$ref"] for member in schemas["EndUserMessage"]["anyOf"]} == {
        "#/components/schemas/EndUserItem",
        "#/components/schemas/Writing",
    }
    writing = schemas["Writing"]
    assert set(writing["required"]) == set(writing["properties"]) == {"type", "part", "text"}
    assert writing["properties"]["type"]["const"] == "writing"
    assert writing["properties"]["part"] == {"$ref": "#/components/schemas/WritingPart"}
    assert schemas["WritingPart"]["enum"] == ["start", "more", "so_far"]
    assert writing["additionalProperties"] is False
    assert "\n" not in writing["description"]


def test_429_봉투는_ErrorEnvelope_의_네_필드에_상한의_종류_limit_을_더한다() -> None:
    """위젯이 상한의 종류마다 제 문구를 고른다(web-widget 명세의 "상한" 절, 스토리 34). 다른 상태
    코드의 봉투는 네 필드 그대로이고, 누구 몫으로 센 상한인지(주체별, 사이트별, 전역)는 싣지
    않는다(ADR 0023 의 2026-10-23 이력)."""
    schemas = _app().openapi()["components"]["schemas"]
    envelope = schemas["ErrorEnvelope"]
    limited = schemas["LimitEnvelope"]
    kind = schemas["LimitKind"]

    assert limited["properties"] == {
        **envelope["properties"],
        "limit": {"$ref": "#/components/schemas/LimitKind"},
    }
    assert set(limited["required"]) == set(limited["properties"])
    assert limited["additionalProperties"] is False
    assert (kind["type"], kind["enum"]) == (
        "string",
        ["concurrent_runs", "hourly_runs", "subscriptions"],
    )
    for schema in (limited, kind):
        assert "\n" not in schema["description"]


def test_시작과_이어_가기의_422_설명은_요청_글자_수의_단위와_기본값을_적는다() -> None:
    """요청 글자 수의 값은 사이트 파일이 원천이고 계약에는 단위와 기본값이 글자로 적힌다(스토리
    13·35). 위젯 개발자가 계약에서 읽는다. 이어 가기는 본문이 같은 `StartRun` 이고 같은 상한을
    지나므로 시작의 설명을 나눠 쓴다 — 경로 파라미터의 형식 오류는 그 설명의 "요청의 형식이 올바르지
    않거나"가 덮는다(end-user-continuation 스토리 22). 결정과 구독은 공유 설명 그대로다."""
    paths = _app().openapi()["paths"]

    start = paths[START]["post"]["responses"]["422"]["description"]
    continuation = paths[CONTINUATION]["post"]["responses"]["422"]["description"]
    decide = paths[DECISIONS]["post"]["responses"]["422"]["description"]

    assert "코드 포인트" in start
    assert "20,000" in start
    assert continuation == start
    assert decide == "요청의 형식이 올바르지 않다"


def _nullable(schema: Mapping[str, Json], field: str) -> list[Json]:
    """그 필드가 required 이고 `anyOf` 의 둘째가 null 이면 첫째를 돌려준다."""
    required = schema["required"]
    properties = schema["properties"]
    assert isinstance(required, list)
    assert isinstance(properties, dict)
    assert field in required, field
    found = properties[field]
    assert isinstance(found, dict)
    any_of = found["anyOf"]
    assert isinstance(any_of, list)
    assert any_of[1:] == [{"type": "null"}], field
    return any_of[:1]


def test_실패_원인과_바로가기는_required_이고_null_을_허락하며_원인의_값은_열이다() -> None:
    """새 필드는 선택 필드지만 직렬화하면 늘 실리므로 계약에서는 required 이고, 옛 트레이스의 줄이나
    원인이 기록되지 않은 실패는 `null` 이다(ADR 0031). 이벤트와 실패 항목이 원인의 값 집합 하나를
    가리킨다(end-user-continuation 스토리 18·19). sdk 테스트를 따로 두지 않고 계약이 이것을 본다."""
    schemas = _app().openapi()["components"]["schemas"]
    cause = [{"$ref": "#/components/schemas/FailureCause"}]

    assert _nullable(schemas["RunFailed"], "cause") == cause
    assert _nullable(schemas["FailedItem"], "cause") == cause
    assert _nullable(schemas["RunStarted"], "shortcuts") == [
        {"type": "object", "additionalProperties": {"type": "string"}}
    ]
    assert schemas["FailureCause"]["type"] == "string"
    assert schemas["FailureCause"]["enum"] == [
        "conversation_summary",
        "timeout",
        "tool_connection",
        "model_call",
        "tool_failure",
        "loop_limit",
        "resume_mismatch",
        "agent_code",
        "login_required",
        "other",
    ]


def test_항목_유니온은_판별자_type_의_이름_있는_컴포넌트이고_멤버가_아홉이다() -> None:
    """생성 타입에서 판별자 술어를 만든다(스토리 28). 멤버 이름은 기존 컴포넌트와 겹치지 않는다.
    `calling` 의 도구 목록은 늘 하나 이상이고 계약이 그것을 말한다 — 도구를 요청하지 않은 모델
    호출은 `calling` 이 아니다(web-widget 명세 "계약"). `calling` 의 중간 글은 늘 실리되 `null` 이
    될 수 있다(ADR 0075)."""
    schemas = _app().openapi()["components"]["schemas"]
    union = schemas["EndUserItem"]
    tools = schemas["CallingItem"]["properties"]["tools"]

    assert len(ITEMS) == 9
    assert (tools["type"], tools["items"], tools["minItems"]) == ("array", {"type": "string"}, 1)
    assert _nullable(schemas["CallingItem"], "interim_text") == [{"type": "string"}]

    assert union["discriminator"] == {
        "propertyName": "type",
        "mapping": {value: f"#/components/schemas/{name}" for name, value in ITEMS.items()},
    }
    assert {member["$ref"] for member in union["oneOf"]} == {
        f"#/components/schemas/{name}" for name in ITEMS
    }
    for name, value in ITEMS.items():
        member = schemas[name]
        assert member["properties"]["type"]["const"] == value, name
        assert set(member["required"]) == set(member["properties"]), name
        assert member["additionalProperties"] is False, name
        assert "\n" not in member["description"], name


def _references(document: Json) -> set[str]:
    """문서 안의 `$ref` 가 가리키는 컴포넌트 이름 전부."""
    found: set[str] = set()
    if isinstance(document, dict):
        for key, value in document.items():
            if key == "$ref" and isinstance(value, str):
                found.add(value.rsplit("/", 1)[-1])
            found |= _references(value)
    elif isinstance(document, list):
        for value in document:
            found |= _references(value)
    return found


def test_참조되지_않는_컴포넌트는_ServerSentEvent_하나다() -> None:
    """프레임에 `id` 를 싣는 모양(`SkipJsonSchema[ServerSentEvent]`)의 대가로 FastAPI 가 남긴다.
    후처리로 지우지 않는다. 다른 고아가 조용히 늘면 여기서 빨개지고, FastAPI 가 이것을 고치면 그때
    집합을 비운다."""
    document = _app().openapi()
    schemas = document["components"]["schemas"]

    assert set(schemas) - _references(document) == {"ServerSentEvent"}


def test_구독은_Last_Event_ID_헤더를_선택으로_받고_형식을_계약에_싣는다() -> None:
    operation = _app().openapi()["paths"][SUBSCRIPTION]["get"]

    (header,) = [p for p in operation["parameters"] if p["in"] == "header"]
    assert header["name"] == "last-event-id"
    assert header["required"] is False
    assert header["schema"]["anyOf"][0]["pattern"] == r"^[0-9]{1,12}$"


# 로그인 요구 — 최종 사용자 경로 셋은 그 요청의 토큰을 읽어 만든 값을 core 에 넘긴다
# (step-up-login 02, ADR 0060). 로그인하지 않은 토큰과 로그인한 토큰을 둘 다 보내는 까닭은,
# 경로가 "따지지 않는다"를 넘겨도 고정값을 넘겨도 어느 한쪽이 빨개지게 하기 위해서다.


def _locked_plugins() -> FakePlugins:
    plugins = FakePlugins()
    plugins.require_login = frozenset({Rule(server=None, tool="add")})
    return plugins


def _login_headers(*, verified: bool) -> dict[str, str]:
    payload = claims(ISSUER, "alice", T0)
    if verified:
        payload |= {"login_verified": True}
    return bearer(sign(KEY, payload))


@pytest.mark.parametrize("verified", [False, True], ids=["로그인 안 함", "로그인함"])
async def test_시작_경로는_토큰의_로그인_확인_표시를_core_에_넘긴다(*, verified: bool) -> None:
    async with _serving(_app(plugins=_locked_plugins())) as client:
        response = await client.post(
            START, json=_start("working"), headers=_login_headers(verified=verified)
        )

    _expect_login_outcome(_frames(response.text), verified=verified)


@pytest.mark.parametrize("verified", [False, True], ids=["로그인 안 함", "로그인함"])
async def test_이어_가기_경로는_토큰의_로그인_확인_표시를_core_에_넘긴다(*, verified: bool) -> None:
    trace = FakeTrace()
    _write(trace, "prev", _started("prev"), _llm("prev"), _finished("prev"))

    async with _serving(_app(plugins=_locked_plugins(), trace=trace)) as client:
        response = await client.post(
            CONTINUATION.format(run_id="prev"),
            json=_start("working"),
            headers=_login_headers(verified=verified),
        )

    _expect_login_outcome(_frames(response.text), verified=verified)


@pytest.mark.parametrize("verified", [False, True], ids=["로그인 안 함", "로그인함"])
async def test_결정_경로는_결정을_보낸_토큰의_로그인_확인_표시를_core_에_넘긴다(
    *,
    verified: bool,
) -> None:
    """멈춘 사이 운영자가 로그인 요구를 더했다. 로그인하지 않은 결정은 승인이어도 부르지 않는다."""
    plugins = FakePlugins()

    async with _serving(_app(plugins=plugins)) as client:
        run_id = await _paused_run(client)
        plugins.require_login = frozenset({Rule(server=None, tool="add")})
        response = await client.post(
            _decide_path(run_id), json=APPROVE, headers=_login_headers(verified=verified)
        )

    frames = _frames(response.text)
    assert [item["type"] for _, item in frames] == (
        ["decided", "progress", "finished"] if verified else ["decided", "failed"]
    )
    if not verified:
        assert frames[-1][1]["cause"] == "login_required"


def _expect_login_outcome(
    frames: Sequence[tuple[int | None, Mapping[str, object]]], *, verified: bool
) -> None:
    """로그인하지 않았으면 부르지 않은 호출은 진행 항목이 없고 실패 항목의 원인만 나간다."""
    types = [item["type"] for _, item in frames]
    if verified:
        assert types == ["started", "progress", "finished"]
        return
    assert types == ["started", "failed"]
    assert frames[-1][1]["cause"] == "login_required"
    assert "로그인이 필요하다" not in json.dumps([item for _, item in frames], ensure_ascii=False)


# 대화 넘겨받기 — 로그인한 사람이 로그인하기 전의 대화를 서버에서 이어 간다(step-up-login 03,
# ADR 0060). 판정의 표는 core 시험(`tests/core/test_run.py` 의 "대화 넘겨받기" 절)이 고정하고
# 여기서는 토큰의 두 주장이 그 판정까지 닿는 것과 200·404 를 본다.

_ANON_ALICE = Principal(f"{ISSUER}|anon-1")


# 로그인 확인 표시와 `anonymous_sub` 를 모두 적은 토큰의 주장 둘
_CLAIMS: Mapping[str, object] = {"login_verified": True, "anonymous_sub": "anon-1"}


def _claiming_headers(
    claimed: Mapping[str, object] = _CLAIMS,
    *,
    issuer: str = ISSUER,
    key: SigningKey = KEY,
) -> dict[str, str]:
    """`claimed` 의 주장만 더한 `kim` 의 토큰."""
    return bearer(sign(key, {**claims(issuer, "kim", T0), **claimed}))


async def test_로그인한_사람이_로그인_전의_실행을_이어_가면_200이고_넘겨받은_주체가_남는다() -> (
    None
):
    trace = FakeTrace()
    _finished_own(trace, "prev", _ANON_ALICE)
    before = trace.of(RunId("prev"))

    async with _serving(_app(trace=trace)) as client:
        response = await client.post(
            CONTINUATION.format(run_id="prev"), json=_start("echo"), headers=_claiming_headers()
        )

    assert response.status_code == 200
    frames = _frames(response.text)
    assert [item["type"] for _, item in frames][-1] == "finished"
    new_run = frames[0][1]["run_id"]
    assert isinstance(new_run, str)
    started = trace.of(RunId(new_run))[0]
    assert isinstance(started, RunStarted)
    assert started.principal == Principal(f"{ISSUER}|kim")
    assert started.taken_over_principal == _ANON_ALICE
    assert trace.of(RunId("prev")) == before


@pytest.mark.parametrize(
    "headers",
    [
        pytest.param(_claiming_headers({"login_verified": True}), id="표시만"),
        pytest.param(_claiming_headers({"anonymous_sub": "anon-1"}), id="익명만-표시-없음"),
        pytest.param(
            _claiming_headers({**_CLAIMS, "login_verified": False}), id="익명만-표시-거짓"
        ),
        pytest.param(_claiming_headers({**_CLAIMS, "anonymous_sub": "anon-2"}), id="다른-익명"),
        # 발급자가 다른 사이트는 같은 sub 를 적어도 그 발급자의 주체만 가리킨다
        pytest.param(_claiming_headers(issuer=OTHER_ISSUER, key=OTHER_KEY), id="다른-발급자"),
    ],
)
async def test_넘겨받을_수_없는_토큰의_이어_가기는_없는_실행과_같은_404다(
    headers: dict[str, str],
) -> None:
    trace = FakeTrace()
    _finished_own(trace, "prev", _ANON_ALICE)
    before = list(trace.events)

    async with _serving(_app(trace=trace)) as client:
        response = await client.post(
            CONTINUATION.format(run_id="prev"), json=_start("echo"), headers=headers
        )

    assert response.status_code == 404
    assert response.json()["message"] == NOT_FOUND_MESSAGE
    assert trace.events == before


async def test_멈춘_익명_실행은_넘겨받기_토큰으로_구독하거나_결정할_수_없다() -> None:
    async with _serving(_app()) as client:
        run_id = await _paused_run(client, "anon-1")
        subscribed = await client.get(
            SUBSCRIPTION.format(run_id=run_id), headers=_claiming_headers()
        )
        decided = await client.post(_decide_path(run_id), json=APPROVE, headers=_claiming_headers())
        own = await client.post(_decide_path(run_id), json=APPROVE, headers=_as("anon-1"))

    for response in (subscribed, decided):
        assert response.status_code == 404
        assert response.json()["message"] == NOT_FOUND_MESSAGE
    assert own.status_code == 200


async def test_멈춘_익명_실행의_이어_가기는_넘겨받을_수_있는_토큰이면_409다() -> None:
    """주체 판정을 지난 뒤 끝남에서 막힌다. 판정의 차례(없다, 깨졌다, 다른 주체다, 끝나지
    않았다)는 그대로라 표시 없는 사람에게는 404 다."""
    async with _serving(_app()) as client:
        run_id = await _paused_run(client, "anon-1")
        claimed = await client.post(
            CONTINUATION.format(run_id=run_id), json=_start("echo"), headers=_claiming_headers()
        )
        unclaimed = await client.post(
            CONTINUATION.format(run_id=run_id),
            json=_start("echo"),
            headers=_claiming_headers({"login_verified": True}),
        )

    assert claimed.status_code == 409
    assert "paused" in claimed.json()["message"]
    assert unclaimed.status_code == 404


async def test_시간당_실행_수는_로그인하면_그_사람의_몫으로_새로_센다() -> None:
    """익명 주체가 상한을 다 썼어도 로그인한 사람의 이어 가기는 선다. 두 주체의 몫을 합치지
    않는다(ADR 0060)."""
    limits = SiteLimits(hourly_runs_per_principal=1)

    async with _serving(_app(sites=_site(limits=limits))) as client:
        first = await client.post(START, json=_start("echo"), headers=_as("anon-1"))
        run_id = _frames(first.text)[0][1]["run_id"]
        assert isinstance(run_id, str)
        again = await client.post(START, json=_start("echo"), headers=_as("anon-1"))
        continued = await client.post(
            CONTINUATION.format(run_id=run_id), json=_start("echo"), headers=_claiming_headers()
        )

    assert again.status_code == 429
    assert continued.status_code == 200


# 조각 — 모델이 쓰고 있는 글(ADR 0075, answer-streaming 티켓 04). 조각의 수는 받는 쪽이 느리면
# 합쳐지므로 단언하지 않는다. 이은 글, 첫 조각의 `part`, 이벤트와의 순서를 본다(명세 "이음매와
# 사례"). 합치는 규칙을 보는 시험만 수를 본다. 도중의 모습(도는 실행에 붙는 구독, 막힌 받는 쪽)은
# 둘째 구동자이고 시간이 아니라 문으로 멈춘다.

ANSWER = "규정에 따르면 가능합니다"
PIECES = ("규정에 ", "따르면 ", "가능합니다")


def _adding(content: str = "") -> AIMessage:
    """add 를 요청하는 답. `content` 는 그 답에 실린 글이다."""
    return AIMessage(
        content=content,
        tool_calls=[LangchainToolCall(name="add", args={"a": 2, "b": 3}, id="c1")],
    )


def _scripted(*replies: AIMessage | Reply) -> FakeChatModel:
    return FakeChatModel(messages=iter(replies))


def _kinds(frames: Sequence[tuple[int | None, Mapping[str, object]]]) -> list[object]:
    return [item["type"] for _, item in frames]


async def test_표시한_답은_조각으로_오고_다_쓴_글_뒤에_끝남이_온다() -> None:
    """시작 응답은 처음부터 붙어 있어 `so_far` 없이 `start` 로 시작한다. 조각에는 `id` 가 없고
    항목에는 있다(`_frames`)."""
    async with _serving(_app(model=_scripted(AIMessage(content=ANSWER)))) as client:
        response = await client.post(START, json=_start("speaking"), headers=_as())

    frames = _frames(response.text)
    assert _items(frames) == [(0, "started"), (1, "written"), (2, "finished")]
    assert _kinds(frames)[-2:] == ["written", "finished"]
    assert frames[-2][1] == {"type": "written", "text": ANSWER}
    assert _writings(frames)[0][0] == "start"
    assert {part for part, _ in _writings(frames)[1:]} <= {"more"}
    assert _screen(frames) == ANSWER


@pytest.mark.parametrize(
    ("agent", "text", "interim"),
    [
        ("speaking-tools", "찾아보겠습니다", "찾아보겠습니다"),
        ("speaking-tools", "\n\n", None),
        ("speaking-tools", "", None),
        ("looping", "표시하지 않은 글", None),
    ],
)
async def test_도구를_요청한_답의_글은_calling_의_interim_text_이고_다_쓴_글이_아니다(
    agent: str, text: str, interim: str | None
) -> None:
    """표시하지 않은 호출이거나 글이 공백뿐이면 `null` 이다."""
    model = _scripted(_adding(text), AIMessage(content="답"))

    async with _serving(_app(model=model)) as client:
        response = await client.post(START, json=_start(agent), headers=_as())

    frames = _frames(response.text)
    calling = next(item for _, item in frames if item["type"] == "calling")
    assert calling == {"type": "calling", "tools": ["add"], "interim_text": interim}
    written = [item["text"] for _, item in frames if item["type"] == "written"]
    assert written == (["답"] if agent == "speaking-tools" else [])


async def test_에이전트가_직접_부른_도구에서_멈춘_실행을_구독하면_written_뒤_paused_다() -> None:
    """에이전트 코드가 직접 부른 도구는 모델이 요청한 것이 아니라, 멈춘 뒤에는 그 앞의 글을 다시 볼
    방법이 `written` 뿐이다. 일시정지한 실행의 구독에는 `so_far` 가 없다."""
    model = _scripted(AIMessage(content="환불을 접수하겠습니다"))

    async with _serving(_app(model=model)) as client:
        started = await client.post(START, json=_start("announcing"), headers=_as())
        subscribed = await client.get(_subscribe_path("run-1"), headers=_as())

    assert _items(_frames(started.text))[-1] == (2, "paused")
    frames = _frames(subscribed.text)
    assert _items(frames) == [(0, "started"), (1, "written"), (2, "paused")]
    assert frames[1][1]["text"] == "환불을 접수하겠습니다"
    assert _writings(frames) == []


@pytest.mark.parametrize("route", ["결정", "이어 가기"])
async def test_결정과_이어_가기의_응답도_조각을_싣는다(route: str) -> None:
    """두 라우트도 실행에 손잡이를 넘긴다. 시작 응답의 시험만으로는 떼어도 초록이다."""
    model = _scripted(AIMessage(content=ANSWER), AIMessage(content=ANSWER))

    async with _serving(_app(model=model)) as client:
        if route == "결정":
            await client.post(START, json=_start("confirming"), headers=_as())
            response = await client.post(
                DECISIONS.format(run_id="run-1"),
                json={"decision": "approve", "pause_index": 1},
                headers=_as(),
            )
        else:
            await client.post(START, json=_start("speaking"), headers=_as())
            response = await client.post(
                _continue_path("run-1"), json=_start("speaking"), headers=_as()
            )

    frames = _frames(response.text)
    assert _writings(frames)[0][0] == "start"
    assert _screen(frames) == ANSWER


async def test_끝난_실행의_구독과_결정의_응답에는_so_far_가_없다() -> None:
    model = _scripted(AIMessage(content="환불을 접수하겠습니다"))

    async with _serving(_app(model=model)) as client:
        await client.post(START, json=_start("announcing"), headers=_as())
        decided = await client.post(
            DECISIONS.format(run_id="run-1"),
            json={"decision": "approve", "pause_index": 2},
            headers=_as(),
        )
        finished = await client.get(_subscribe_path("run-1"), headers=_as())

    assert _items(_frames(decided.text))[0][1] == "decided"
    assert _writings(_frames(decided.text)) == []
    assert _items(_frames(finished.text))[-1][1] == "finished"
    assert _writings(_frames(finished.text)) == []


async def test_답을_쓰는_도중의_구독은_놓친_항목과_든_글의_so_far_와_이어지는_조각을_받는다() -> (
    None
):
    gate = Gate()
    model = _scripted(Reply(AIMessage(content=ANSWER), pieces=PIECES, gates={2: gate}))
    app = _app(model=model)
    token = _token()
    starting = _Wire(_start("speaking"))
    subscribing = _Wire()

    async with _lifespan(app):
        start = _call(app, _scope("POST", START, token), starting)
        async with asyncio.timeout(5):
            await gate.reached.wait()
        subscribe = _call(app, _scope("GET", _subscribe_path("run-1"), token), subscribing)
        await _until(lambda: _writings(subscribing.frames()) != [])
        assert _items(subscribing.frames()) == [(0, "started")]
        assert _writings(subscribing.frames()) == [("so_far", "".join(PIECES[:2]))]
        gate.open()
        async with asyncio.timeout(5):
            await start
            await subscribe

    assert _items(subscribing.frames()) == [(0, "started"), (1, "written"), (2, "finished")]
    assert _writings(subscribing.frames())[1:] == [("more", PIECES[2])]
    assert _screen(subscribing.frames()) == _screen(starting.frames()) == ANSWER


@pytest.mark.parametrize(
    ("agent", "replies", "waits_for", "so_far"),
    [
        # 쓰기 전. 모델은 첫 조각 앞의 문에 서 있다.
        ("speaking", [Reply(AIMessage(content=ANSWER), gates={0: Gate()})], "started", ""),
        # 중간 글이 된 뒤. 도구가 문 앞에 서 있다.
        ("speaking-tools", [_adding("찾아보겠습니다"), AIMessage(content="답")], "calling", ""),
        # 글이 나간 뒤 모델 호출이 실패해 버려진 뒤.
        (
            "recovering",
            [
                Reply(
                    AIMessage(content="쓰다 만 글"), failure=Failure(RuntimeError("끊김"), after=1)
                )
            ],
            "so_far",
            "",
        ),
        # 다 쓴 글이 있는 채로 다음 표시한 호출이 글 없이 부른 도구가 도는 중.
        (
            "twice",
            [AIMessage(content="첫 답"), _adding(), AIMessage(content="둘째 답")],
            "calling",
            "첫 답",
        ),
    ],
)
async def test_든_글이_비었어도_so_far_를_보내고_다_쓴_글을_들고_있으면_그_글이다(
    agent: str, replies: list[AIMessage | Reply], waits_for: str, so_far: str
) -> None:
    tool_gate = asyncio.Event()
    model = _scripted(*replies)
    app = _app(model=model, tools=_gated_tools(tool_gate))
    token = _token()
    starting = _Wire(_start(agent))
    subscribing = _Wire()

    def ready() -> bool:
        frames = starting.frames()
        if waits_for == "so_far":
            return any(part == "so_far" for part, _ in _writings(frames))
        return waits_for in _kinds(frames)

    async with _lifespan(app):
        start = _call(app, _scope("POST", START, token), starting)
        await _until(ready)
        subscribe = _call(app, _scope("GET", _subscribe_path("run-1"), token), subscribing)
        # 응답이 시작됐으면 구독이 실시간 전달에 이미 붙었고 든 글도 그때 읽었다.
        await _until(lambda: subscribing.frames() != [])
        tool_gate.set()
        for reply in replies:
            if isinstance(reply, Reply):
                for gate in reply.gates.values():
                    gate.open()
        async with asyncio.timeout(5):
            await start
            await subscribe

    assert _writings(subscribing.frames())[:1] == [("so_far", so_far)]
    assert subscribing.frames()[-1][1]["type"] == "finished"


async def test_막힌_받는_쪽은_조각이_합쳐지고_풀리면_같은_글을_받는다() -> None:
    """합치는 규칙을 보는 시험이라 조각의 수를 본다."""
    pieces = tuple(f"{n} " for n in range(50))
    answer = "".join(pieces)
    first, last = Gate(), Gate()
    model = _scripted(
        Reply(AIMessage(content=answer), pieces=pieces, gates={0: first, len(pieces): last})
    )
    app = _app(model=model)
    starting = _Wire(_start("speaking"))

    async with _lifespan(app):
        start = _call(app, _scope("POST", START, _token()), starting)
        await _until(lambda: starting.frames() != [])
        starting.hold()
        first.open()
        async with asyncio.timeout(5):
            await last.reached.wait()
        starting.release()
        last.open()
        async with asyncio.timeout(5):
            await start

    frames = starting.frames()
    assert _items(frames) == [(0, "started"), (1, "written"), (2, "finished")]
    assert _screen(frames) == answer
    assert _writings(frames)[0][0] == "start"
    assert len(_writings(frames)) < len(pieces) // 2


async def _drain(backlog: Backlog) -> list[tuple[str, str] | int]:
    """줄에 남은 것. 조각은 (`part`, `text`), 이벤트는 트레이스 인덱스다."""
    backlog.end()
    return [
        item.index if isinstance(item, Indexed) else (item.part, item.text)
        async for item in backlog
    ]


# 막힌 받는 쪽을 HTTP 로 재면 "앞 조각이 아직 줄에 남은 상태" 를 원하는 자리에 만들기 어렵다
# (`start`·`so_far` 를 이어 붙이거나 이벤트를 넘어 합치는 변이가 HTTP 시험에는 초록이었다). 그
# 갈래는 줄을 직접 본다.
async def test_줄에_남은_조각은_more_면_이어_붙고_start_와_so_far_면_바뀐다() -> None:
    backlog = Backlog()
    backlog.put(Writing("start", "버려진 "))
    backlog.put(Writing("more", "글"))
    assert await _drain(backlog) == [("start", "버려진 글")]

    backlog = Backlog()
    backlog.put(Writing("more", "버려진 글"))
    backlog.put(Writing("so_far", ""))
    assert await _drain(backlog) == [("so_far", "")]

    backlog = Backlog()
    backlog.put(Writing("more", "버려진 글"))
    backlog.put(Writing("start", "새 글"))
    assert await _drain(backlog) == [("start", "새 글")]


async def test_줄의_조각은_이벤트를_넘어_합쳐지지_않는다() -> None:
    backlog = Backlog()
    backlog.put(Writing("start", "앞 글"))
    finished = RunFinished(run_id=RunId("run-1"), ts=datetime(2027, 1, 1, tzinfo=UTC), output="끝")
    backlog.put(Indexed(1, finished))
    backlog.put(Writing("more", "뒤 글"))

    assert await _drain(backlog) == [("start", "앞 글"), 1, ("more", "뒤 글")]


async def test_막힌_받는_쪽에서도_조각은_이벤트를_넘어_합쳐지지_않고_순서가_남는다() -> None:
    """표시한 호출을 여러 번 한다. 응답의 태스크들이 미리 가져가는 몇을 빼고도 조각과 이벤트가
    번갈아 줄에 남아야, 이벤트를 넘어 합치는 구현이 드러난다."""
    texts = tuple(f"{n}번 글" for n in range(NARRATIONS))
    opening = Gate()
    model = _scripted(
        Reply(AIMessage(content=texts[0]), gates={0: opening}),
        *(AIMessage(content=text) for text in texts[1:]),
    )
    trace = FakeTrace()
    app = _app(model=model, trace=trace)
    starting = _Wire(_start("narrating"))

    async with _lifespan(app):
        start = _call(app, _scope("POST", START, _token()), starting)
        await _until(lambda: starting.frames() != [])
        starting.hold()
        opening.open()
        await _until(
            lambda: bool(trace.events) and trace.events[-1].type == "run_finished", within=60
        )
        starting.release()
        async with asyncio.timeout(60):
            await start

    frames = starting.frames()
    since = 0
    written: list[object] = []
    for place, (_, item) in enumerate(frames):
        if item["type"] == "written":
            screen = _screen(frames[since:place])
            assert screen == item["text"], "다 쓴 글 앞의 조각이 그 글이 아니다"
            written.append(item["text"])
            since = place + 1
    assert written == list(texts)


async def test_조각은_백로그에_세지_않아_이벤트가_상한_아래면_연결이_닫히지_않는다() -> None:
    model = _scripted(*(AIMessage(content="가 나") for _ in range(NARRATIONS)))
    trace = FakeTrace()
    app = _app(model=model, trace=trace)
    starting = _Wire(_start("narrating"))
    # 조각 묶음과 이벤트가 번갈아 서서 줄의 항목은 상한을 넘고 이벤트는 넘지 않는다.
    assert NARRATIONS * 2 > BACKLOG_FRAMES > NARRATIONS

    async with _lifespan(app):
        start = _call(app, _scope("POST", START, _token()), starting)
        await _until(lambda: starting.frames() != [])
        starting.hold()
        await _until(
            lambda: bool(trace.events) and trace.events[-1].type == "run_finished", within=60
        )
        starting.release()
        async with asyncio.timeout(60):
            await start

    assert starting.frames()[-1][1] == {"type": "finished", "output": "다 말했다", "stopped": None}


def _first_answer_piece(
    frames: Sequence[tuple[int | None, Mapping[str, object]]],
) -> Mapping[str, object]:
    """pilot-release 명세 "재는 값"의 "답의 첫 조각" 규칙. `finished` 전에 마지막으로 온
    `part="start"` 조각이고, 그 뒤에 중간 글이 실린 `calling` 이나 빈 `so_far` 가 왔으면 아니며,
    없으면 `finished` 다."""
    chosen: Mapping[str, object] | None = None
    for _, item in frames:
        match item["type"]:
            case "writing" if item["part"] == "start":
                chosen = item
            case "writing" if item["part"] == "so_far" and item["text"] == "":
                chosen = None
            case "calling" if item["interim_text"] is not None:
                chosen = None
            case "finished":
                return item if chosen is None else chosen
            case _:
                pass
    raise AssertionError("finished 가 없다")


def _failing(text: str) -> Reply:
    """첫 조각이 나간 뒤 실패하는 답."""
    return Reply(AIMessage(content=text), failure=Failure(RuntimeError("끊김"), after=1))


@pytest.mark.parametrize(
    ("agent", "replies", "answer"),
    [
        ("speaking", [AIMessage(content=ANSWER)], ANSWER),
        ("speaking-tools", [_adding("찾아보겠습니다"), AIMessage(content=ANSWER)], ANSWER),
        ("retrying", [_failing("버려진 글"), AIMessage(content=ANSWER)], ANSWER),
        ("asking", [AIMessage(content=ANSWER)], None),
    ],
)
async def test_받은_메시지만_보고_고른_답의_첫_조각이_맞다(
    agent: str, replies: list[AIMessage | Reply], answer: str | None
) -> None:
    async with _serving(_app(model=_scripted(*replies))) as client:
        response = await client.post(START, json=_start(agent), headers=_as())

    chosen = _first_answer_piece(_frames(response.text))

    if answer is None:
        assert chosen["type"] == "finished"
    else:
        assert chosen["type"] == "writing"
        assert chosen["part"] == "start"
        text = chosen["text"]
        assert isinstance(text, str)
        assert text
        assert answer.startswith(text)


# 멈추기 — 도는 실행에 중지를 요청한다(answer-streaming 티켓 11, ADR 0075). 결말은 이 요청의 응답이
# 아니라 이미 열린 스트림으로 온다. 무엇을 받아들이고 무엇을 쓰는지는 core 시험
# (`tests/core/test_run.py` 의 "실행 중지" 절)이 고정하고 여기서는 면의 판정과 번역을 잰다.

ENDED_RUN = "이미 끝난 실행이다"
PAUSED_RUN = "승인을 기다리며 멈춘 실행이다"
NOT_DRIVEN = "이 서버가 맡아 돌리는 실행이 아니다"


def _stop_path(run_id: str) -> str:
    return STOP.format(run_id=run_id)


class HeldCall(FakeConnection):
    """도구 호출이 돌아오지 않는다. 불렸다는 것을 `reached` 로 알린다."""

    def __init__(self, servers: Mapping[PluginName, McpServer], reached: asyncio.Event) -> None:
        super().__init__(servers)
        self._reached = reached

    async def call(self, name: str, args: Mapping[str, Json]) -> ToolResult:
        self._reached.set()
        await asyncio.Event().wait()
        return await super().call(name, args)


def _held_calls(reached: asyncio.Event) -> ScopedTools:
    return ScopedTools(connection=lambda servers: HeldCall(servers, reached))


class SlowClosingTools(ScopedTools):
    """연결을 닫는 일이 `release` 가 열릴 때까지 끝나지 않는다. 결말을 쓴 실행이나 중지를 받아들인
    실행을 실행 중 목록에 붙들어 둔다. 취소된 실행의 닫기도 서야 해서 그 기다림은 취소를 막는다."""

    def __init__(
        self,
        release: asyncio.Event,
        *,
        connection: Callable[[Mapping[PluginName, McpServer]], FakeConnection] = FakeConnection,
    ) -> None:
        super().__init__(connection=connection)
        self._release = release

    @asynccontextmanager
    async def connect(
        self, servers: Mapping[PluginName, McpServer]
    ) -> AsyncGenerator[ToolConnection]:
        async with super().connect(servers) as connection:
            try:
                yield connection
            finally:
                with anyio.CancelScope(shield=True):
                    await self._release.wait()


class SendingConnection(GatedConnection):
    """add 말고 send 도 준다. 문이 열릴 때까지 add 가 돌아오지 않고, 불렸다는 것을 `reached` 로
    알린다."""

    def __init__(
        self,
        servers: Mapping[PluginName, McpServer],
        gate: asyncio.Event,
        reached: asyncio.Event,
    ) -> None:
        super().__init__(servers, gate)
        self._reached = reached

    async def call(self, name: str, args: Mapping[str, Json]) -> ToolResult:
        self._reached.set()
        return await super().call(name, args)

    def tools(self) -> Sequence[ToolSpec]:
        (add,) = super().tools()
        send = ToolSpec(
            name="send", server=DEFAULT_SERVER, description="보낸다", input_schema=add.input_schema
        )
        return [add, send]


def _stopped_finished(cut: Sequence[str]) -> dict[str, object]:
    stopped = {"cut_tools": list(cut), "maybe_done_tools": list(cut)}
    return {"type": "finished", "output": "", "stopped": stopped}


async def test_멈추기는_202_빈_본문이고_열린_스트림_전부가_stopped_를_든_끝남을_받는다() -> None:
    """시작의 응답과 구독이 같은 끝남을 받는다. 누가 멈췄는지는 최종 사용자면 비어 있다."""
    reached = asyncio.Event()
    trace = FakeTrace()
    app = _app(trace=trace, tools=_held_calls(reached))
    token = _token()

    async with _serving(app) as client:
        start, starting = await _held(app, _starting(token), _start("working"))
        subscribe, subscribing = await _held(app, _subscribing(token))
        async with asyncio.timeout(5):
            await reached.wait()
        response = await client.post(_stop_path("run-1"), headers=_as())
        async with asyncio.timeout(5):
            await start
            await subscribe

    assert (response.status_code, response.content) == (202, b"")
    assert _only_items(starting.frames())[-1] == (1, _stopped_finished(["add"]))
    assert _only_items(subscribing.frames())[-1] == (1, _stopped_finished(["add"]))
    finished = trace.events[-1]
    assert isinstance(finished, RunFinished)
    assert finished.stopped is not None
    assert finished.stopped.account is None


async def test_결말을_쓰기_전에_거듭_보낸_멈추기도_202다() -> None:
    reached = asyncio.Event()
    release = asyncio.Event()
    trace = FakeTrace()
    tools = SlowClosingTools(release, connection=lambda servers: HeldCall(servers, reached))
    app = _app(trace=trace, tools=tools)

    async with _serving(app) as client:
        try:
            start, _ = await _held(app, _starting(_token()), _start("working"))
            async with asyncio.timeout(5):
                await reached.wait()
            first = await client.post(_stop_path("run-1"), headers=_as())
            second = await client.post(_stop_path("run-1"), headers=_as())
            before_release = trace.events[-1].type
        finally:
            # 앞에서 실패해도 닫기를 풀어야 수명이 닫힌다. 닫기는 취소를 막고 기다린다
            release.set()
        async with asyncio.timeout(5):
            await start

    assert (first.status_code, second.status_code) == (202, 202)
    assert before_release != "run_finished", "결말을 쓰기 전에 거듭 보낸 것이 아니다"
    assert [event.type for event in trace.events].count("run_finished") == 1


@pytest.mark.parametrize(
    ("events", "message"),
    [
        pytest.param((_started("held"), _finished("held")), ENDED_RUN, id="끝남"),
        pytest.param(
            (_started("held"), RunFailed(run_id=RunId("held"), ts=T0, error="실패")),
            ENDED_RUN,
            id="실패",
        ),
        pytest.param((_started("held", agent="gated"), _paused("held")), PAUSED_RUN, id="일시정지"),
        pytest.param((_started("held"),), NOT_DRIVEN, id="결말-없음"),
    ],
)
async def test_돌지_않는_실행의_멈추기는_409이고_트레이스가_그대로다(
    events: tuple[Event, ...], message: str
) -> None:
    trace = FakeTrace()
    _write(trace, "held", *events)

    async with _serving(_app(trace=trace)) as client:
        response = await client.post(_stop_path("held"), headers=_as())

    assert (response.status_code, response.json()["message"]) == (409, message)
    assert trace.events == list(events)


@pytest.mark.parametrize(
    ("agent", "ending", "message"),
    [("gated", "run_paused", PAUSED_RUN), ("working", "run_finished", ENDED_RUN)],
)
async def test_결말을_쓴_실행이_도구_연결을_닫느라_남아_있어도_그_결말의_409다(
    agent: str, ending: str, message: str
) -> None:
    """트레이스의 결말이 실행 중 목록보다 우선한다. 목록만 보고 거절하면 승인을 기다리며 멈춘
    실행에도 끝난 실행이라고 답한다."""
    release = asyncio.Event()
    trace = FakeTrace()
    app = _app(trace=trace, tools=SlowClosingTools(release))

    async with _serving(app) as client:
        try:
            start, _ = await _held(app, _starting(_token()), _start(agent))
            await _until(lambda: trace.events[-1].type == ending)
            before = list(trace.events)
            response = await client.post(_stop_path("run-1"), headers=_as())
            after = list(trace.events)
        finally:
            release.set()
        async with asyncio.timeout(5):
            await start

    assert (response.status_code, response.json()["message"]) == (409, message)
    assert after == before


async def test_지어낸_일시정지로_돌아온_실행이_닫는_동안은_승인_대기의_409다() -> None:
    """알려진 한계를 고정한다. 실패가 이미 정해졌지만 쓰기 전이라 "이미 끝난 실행이다"가 맞는
    자리인데, 트레이스만으로는 진짜 일시정지와 가를 수 없다."""
    release = asyncio.Event()
    trace = FakeTrace()
    app = _app(trace=trace, tools=SlowClosingTools(release))

    async with _serving(app) as client:
        try:
            start, _ = await _held(app, _starting(_token()), _start("forged-pause-return"))
            await _until(lambda: trace.events[-1].type == "run_paused")
            response = await client.post(_stop_path("run-1"), headers=_as())
        finally:
            release.set()
        async with asyncio.timeout(5):
            await start

    assert (response.status_code, response.json()["message"]) == (409, PAUSED_RUN)
    assert trace.events[-1].type == "run_failed", "멈추지 않은 실행이어야 이 시험이 뜻을 갖는다"


async def test_에이전트가_지어낸_일시정지_뒤에도_도는_실행은_멈춘다() -> None:
    """지어낸 `run_paused` 는 실행을 멈추지 않는다(core). 트레이스의 마지막 줄만 보고 거절하면
    도는 실행을 멈출 길이 없다."""
    reached = asyncio.Event()
    trace = FakeTrace()
    app = _app(trace=trace, tools=_held_calls(reached))

    async with _serving(app) as client:
        start, _ = await _held(app, _starting(_token()), _start("forged-pause"))
        async with asyncio.timeout(5):
            await reached.wait()
        before_stop = trace.events[-1].type
        response = await client.post(_stop_path("run-1"), headers=_as())
        assert response.status_code == 202, response.text
        async with asyncio.timeout(5):
            await start

    assert before_stop == "run_paused", "트레이스의 마지막 줄이 지어낸 일시정지가 아니다"
    finished = trace.events[-1]
    assert isinstance(finished, RunFinished)
    assert finished.stopped is not None


async def test_로그인_요구로_끝나며_곁의_호출을_기다리는_실행의_멈추기는_409다() -> None:
    """결말이 정해졌지만 아직 쓰지 않은 실행이다. 로그인 요구에 닿은 호출의 기록은 곁의 호출이
    돌아온 뒤에 쓰여, 트레이스로는 닿은 것을 알 수 없다."""
    gate, reached = asyncio.Event(), asyncio.Event()
    trace = FakeTrace()
    plugins = FakePlugins()
    plugins.require_login = frozenset({Rule(server=None, tool="send")})
    tools = ScopedTools(connection=lambda servers: SendingConnection(servers, gate, reached))
    app = _app(plugins=plugins, trace=trace, tools=tools)

    async with _serving(app) as client:
        start, _ = await _held(app, _starting(_token()), _start("both"))
        async with asyncio.timeout(5):
            await reached.wait()
        # 곁의 send 가 로그인 요구에 닿을 차례를 준다. add 가 먼저 불려 send 는 이미 깨어날
        # 차례다(`tests/core/test_run.py` 의 `_settle` 과 같은 방식).
        for _ in range(10):
            await asyncio.sleep(0)
        before = list(trace.events)
        response = await client.post(_stop_path("run-1"), headers=_as())
        after = list(trace.events)
        gate.set()
        async with asyncio.timeout(5):
            await start

    assert (response.status_code, response.json()["message"]) == (409, ENDED_RUN)
    assert after == before
    failed = trace.events[-1]
    assert isinstance(failed, RunFailed)
    assert failed.cause == "login_required"


async def test_남의_실행의_멈추기는_돌든_끝났든_없는_실행과_같은_404이고_실행은_계속_돈다() -> None:
    gate = asyncio.Event()
    trace = FakeTrace()
    _finished_own(trace, "done")
    app = _app(trace=trace, tools=_gated_tools(gate))

    async with _serving(app) as client:
        start, starting = await _held(app, _starting(_token()), _start("working"))
        responses = [
            response
            for run_id in ("run-1", "done", "no-such-run")
            for response in (
                await client.post(_stop_path(run_id), headers=_as("bob")),
                await client.get(SUBSCRIPTION.format(run_id=run_id), headers=_as("bob")),
            )
        ]
        gate.set()
        async with asyncio.timeout(5):
            await start

    assert [response.status_code for response in responses] == [404] * 6
    bodies = [response.json() | {"request_id": ""} for response in responses]
    assert bodies == [bodies[-1]] * 6, "멈추기와 구독의 404 가 실행마다 글자까지 같지 않다"
    assert bodies[-1]["message"] == NOT_FOUND_MESSAGE
    assert _only_items(starting.frames())[-1][1] == {
        "type": "finished",
        "output": "다 했다",
        "stopped": None,
    }


async def test_로그인한_토큰으로_로그인_전의_실행을_멈추려_하면_404다() -> None:
    """구독과 결정처럼 그 실행의 주체만 멈춘다. 넘겨받기는 이어 가기의 것이다(ADR 0060)."""
    reached = asyncio.Event()
    app = _app(tools=_held_calls(reached))

    async with _serving(app) as client:
        start, _ = await _held(app, _starting(_token("anon-1")), _start("working"))
        claimed = await client.post(_stop_path("run-1"), headers=_claiming_headers())
        own = await client.post(_stop_path("run-1"), headers=_as("anon-1"))
        async with asyncio.timeout(5):
            await start

    assert (claimed.status_code, claimed.json()["message"]) == (404, NOT_FOUND_MESSAGE)
    assert own.status_code == 202


async def test_운영자_채널은_최종_사용자의_실행을_멈추지_못하고_409다() -> None:
    reached = asyncio.Event()
    app = _app(tools=_held_calls(reached))

    async with _serving(app) as client:
        start, _ = await _held(app, _starting(_token()), _start("working"))
        operator = await client.post("/runs/run-1/stop", headers=CHANNEL)
        own = await client.post(_stop_path("run-1"), headers=_as())
        async with asyncio.timeout(5):
            await start

    assert (operator.status_code, operator.json()["code"]) == (409, "conflict")
    assert own.status_code == 202, "운영자의 요청이 실행을 멈췄다"


async def test_상한을_다_써도_멈추기는_202이고_칸도_시간당_셈도_늘지_않는다() -> None:
    limits = SiteLimits(concurrent_runs_per_principal=1, hourly_runs_per_principal=2)
    reached = asyncio.Event()
    app = _app(tools=_held_calls(reached), sites=_site(limits=limits))

    async with _serving(app) as client:
        start, _ = await _held(app, _starting(_token()), _start("working"))
        refused = await client.post(START, json=_start("echo"), headers=_as())
        stopped = await client.post(_stop_path("run-1"), headers=_as())
        async with asyncio.timeout(5):
            await start
        again = await client.post(START, json=_start("echo"), headers=_as())
        exhausted = await client.post(START, json=_start("echo"), headers=_as())

    assert _refusal(refused) == CONCURRENT
    assert stopped.status_code == 202
    assert again.status_code == 200
    assert _refusal(exhausted) == _hourly(3600)


async def test_시간당_상한을_다_쓴_사람의_멈추기도_202다() -> None:
    limits = SiteLimits(hourly_runs_per_principal=1)
    reached = asyncio.Event()
    app = _app(tools=_held_calls(reached), sites=_site(limits=limits))

    async with _serving(app) as client:
        start, _ = await _held(app, _starting(_token()), _start("working"))
        exhausted = await client.post(START, json=_start("echo"), headers=_as())
        stopped = await client.post(_stop_path("run-1"), headers=_as())
        assert stopped.status_code == 202, stopped.text
        async with asyncio.timeout(5):
            await start

    assert _refusal(exhausted) == _hourly(3600)


def test_멈추기_경로는_본문_없이_202이고_429_가_없는_봉투_에러_문서를_든다() -> None:
    operation = _app().openapi()["paths"][STOP]["post"]
    envelope = {"$ref": "#/components/schemas/ErrorEnvelope"}

    assert operation["operationId"] == "stop_end_user_run"
    assert "requestBody" not in operation
    assert set(operation["responses"]) == {"202", "401", "404", "409", "422", "500"}
    assert "content" not in operation["responses"]["202"]
    for status in ("401", "404", "409", "422", "500"):
        content = operation["responses"][status]["content"]
        assert content == {"application/json": {"schema": envelope}}, status


def test_끝남_항목의_stopped_는_required_이고_null_을_허락하며_화면이_쓰는_두_칸이다() -> None:
    schemas = _app().openapi()["components"]["schemas"]
    stop = schemas["EndUserStop"]

    assert _nullable(schemas["FinishedItem"], "stopped") == [
        {"$ref": "#/components/schemas/EndUserStop"}
    ]
    assert set(stop["required"]) == set(stop["properties"]) == {"cut_tools", "maybe_done_tools"}
    assert stop["additionalProperties"] is False
    assert "\n" not in stop["description"]
