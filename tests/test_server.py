"""주 이음매. create_app() 이 만든 앱에 ASGI 로 요청을 넣고 바깥 행동만 단언한다.

바탕으로 재는 것은 셋이다 — 모든 라우트가 보호를 켜지 않아도 기본으로 막힌다는 것, 에러가 언제나
같은 봉투로 나간다는 것, 인증 없이 경계 밖으로 나가는 응답이 /health 하나뿐이라는 것. 그 위에
데이터 라우트가 하나씩 붙는다. 플러그인 둘과 트레이스 목록과 상세가 파일 끝에 있다.

가짜 포트는 상속하지 않고 시그니처로 만족하며 픽스처가 포트 타입으로 annotate 한다. 그 한 줄이
포트 적합성이 검증되는 자리다. 네트워크도 디스크도 타지 않는다.
"""

import asyncio
import base64
import contextlib
import dataclasses
import inspect
import io
import json
import re
import threading
import time
from collections.abc import AsyncGenerator, AsyncIterator, Callable, Iterable, Mapping, Sequence
from datetime import UTC, datetime, timedelta, timezone
from importlib.metadata import version as installed_version
from pathlib import Path
from typing import Literal, get_type_hints
from uuid import UUID

import anyio
import httpx
import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from pydantic import TypeAdapter
from starlette.exceptions import HTTPException as StarletteHTTPException
from tests.fake_accounts import LOGIN_KEY, UnusedAccounts, operator_cookie
from tests.fake_backups import BACKUP_INPUTS, FakeBackups, FakeFile, UnusedBackups
from tests.fake_checks import UnusedToolChecks
from tests.fake_database import FakeDatabase
from tests.fake_evaluations import UnusedEvaluations, UnusedEvaluationTraces, UnusedWorkerLock
from tests.fake_models import DEFAULT_MODEL, FakeModels
from tests.fake_schedules import FakeScheduleRow, FakeSchedules
from tests.signing import (
    AUDIENCE,
    SigningKey,
    bearer,
    claims,
    hs256_with,
    new_key,
    sign,
    unsigned,
)

from agent_os import server as server_module
from agent_os.adapters.filesystem import FilesystemPlugins
from agent_os.admin import backups as admin_backups
from agent_os.admin import conversations as admin_conversations
from agent_os.admin import http as admin_http
from agent_os.admin import traces as admin_traces
from agent_os.admin.connection_check import AutomaticChecks, LaunchingChecks
from agent_os.admin.http import Health
from agent_os.admin.traces import CURSOR_PATTERN
from agent_os.channel.http.end_user import END_USER_PREFIX
from agent_os.channel.http.router import CHANNEL_PREFIX
from agent_os.core.conversations import list_conversations
from agent_os.core.ports import (
    DEFAULT_LIMIT,
    MAX_LIMIT,
    Absent,
    CheckOutcome,
    Clock,
    ConversationLine,
    ConversationRow,
    Cursor,
    Disabled,
    ManifestRow,
    ModelSource,
    NotResumable,
    PluginError,
    PluginKey,
    PluginSource,
    Reached,
    Rules,
    RunRecord,
    RunRow,
    RunStatus,
    RunSummary,
    ToolConnection,
    ToolSource,
    Trace,
    TraceSchemaVersion,
    TraceStore,
    UnknownEvent,
    Unreached,
    UnreadableManifest,
    UnreadableTrace,
    WriteOutcome,
    cursor_of,
    order_key,
)
from agent_os.http import auth as auth_module
from agent_os.http.auth import PUBLIC_PATHS
from agent_os.http.backup_admin import BackupAdmin, StartedBackup
from agent_os.http.backup_schedules import ScheduleStore
from agent_os.http.backups import BACKUP_NAME_PATTERN, BackupCursor, BackupVolume
from agent_os.http.errors import (
    INTERNAL_MESSAGE,
    REQUEST_ID_HEADER,
    UNAUTHORIZED_MESSAGE,
    LimitExceeded,
    LimitKind,
    Surface,
    failure_for,
)
from agent_os.http.login_tokens import ACCESS_COOKIE, LoginDurations, issue_token
from agent_os.http.sites import EndUser, Site, Sites, verify_signed
from agent_os.sdk import (
    PLUGIN_NAME_PATTERN,
    RUN_ID_PATTERN,
    AgentName,
    BaseAgent,
    Event,
    HttpServer,
    LlmCalled,
    McpServer,
    PluginKind,
    PluginManifest,
    PluginName,
    Principal,
    RunFinished,
    RunId,
    RunPaused,
    RunStarted,
    Skill,
    StdioServer,
    ToolCall,
    is_run_id,
    parse_manifest,
)
from agent_os.server import create_app

# 운영자 로그인(관리자 단계). 이 파일의 대부분이 관리 라우트를 밀어서 이름을 짧게 둔다. 운영자
# 경로는 로그인 쿠키의 짧은 JWT 로만 열린다(ADR 0062).
OPERATOR = operator_cookie()
# 공유 토큰을 걷기 전에 운영자 경로를 열던 머리. 지금은 `Authorization` 머리를 운영자 경로에서 읽지
# 않아 어떤 값을 실어도 401 이다.
OLD_BEARER = {"Authorization": "Bearer t0ken-that-only-tests-know"}
# allowlist 밖이면서 라우트가 없는 경로. 로그인이 없으면 401 이고 있으면 404 라는 것이 곧 미들웨어가
# 라우팅보다 먼저라는 사실이다. 데이터 라우트가 붙어도 이 경로는 문서에 없어 그 대조가 유지된다.
GUARDED = "/unrouted"
# 운영자 채널 쪽의 같은 대조. `/runs` 와 `/runs/{run_id}/approval` 을 쓰지 않는 이유는 라우트가 있어
# 로그인한 요청의 답이 404 가 아니기 때문이다. 이 경로는 그 둘 어느 것에도 맞지 않는다 — 승인
# 라우트는 `verbatim` 이 슬래시까지 잡아도 `/approval` 로 끝나야 맞는다. 실행 식별자 하나로 끝나는
# 라우트(`/runs/{run_id}`)를 더하는 티켓은 이 경로가 그 라우트에 닿는지 다시 본다.
CHANNEL_GUARDED = "/runs/unrouted"


CALC = parse_manifest(
    """
schema_version = "1"
kind = "agent"
name = "calc"
version = "0.1.0"
entrypoint = "agent:Calc"
mcp = ["everything"]
requires_approval = ["add"]
"""
)
EVERYTHING = parse_manifest(
    """
schema_version = "1"
kind = "mcp"
name = "everything"
version = "0.1.0"

[server]
command = "npx"
args = ["-y", "@modelcontextprotocol/server-everything"]
"""
)
SUMMARIZE = parse_manifest(
    """
schema_version = "1"
kind = "skill"
name = "summarize"
version = "0.1.0"
"""
)
SONNET = parse_manifest(
    """
schema_version = "1"
kind = "model"
name = "sonnet"
version = "0.1.0"
provider = "anthropic"
model_id = "claude-sonnet-5-5"
max_tokens = 4096
temperature = 0.5
"""
)
PICKY = parse_manifest(
    """
schema_version = "1"
kind = "agent"
name = "picky"
version = "0.1.0"
entrypoint = "agent:Picky"
model = "sonnet"
"""
)
BROKEN = UnreadableManifest(
    kind=PluginKind.AGENT,
    name="broken",
    reason="매니페스트를 읽을 수 없다: plugins/agents/broken/plugin.toml",
)
# 공통 넷만 적은 옛 모델 파일이 sdk 에서 거부될 때의 모양이다. 어댑터가 거부 까닭을 reason 에
# 싣는다.
OLD_MODEL = UnreadableManifest(
    kind=PluginKind.MODEL,
    name="old",
    reason=(
        "매니페스트를 읽을 수 없다: plugins/models/old/plugin.toml: "
        "model 플러그인은 provider가 필요하다"
    ),
)


class FakePlugins:
    """디렉터리 대신 행 목록과 꺼진 집합을 든다. 부른 횟수를 세어 검증이 포트보다 먼저 끝나는지
    본다.

    읽히지 않는 행에는 어댑터와 같은 비대칭으로 답한다 — 목록에서는 표지, 단건에서는 PluginError.
    켜짐도 어댑터의 규칙으로 답한다 — 쓰기는 부재 판정이 먼저이고, 운영자 파일의 손상(`corrupt`)이
    그다음이며, 바뀌는 것이 없어도 성공이다. 쓰기는 읽고, 디스크 시간(`disk_seconds`)을 들인 뒤
    쓴다. 즉시 끝나면 스레드풀에서 도는 동기 라우트도 스레드 타이밍에 따라 초록으로 지나간다
    (채널 테스트의 선례). 어댑터가 실제로 이렇게 답한다는 것은 `tests/adapters/test_filesystem.py`
    가 잰다.
    """

    def __init__(
        self,
        rows: Sequence[ManifestRow] = (),
        *,
        disabled: Iterable[PluginKey] = (),
        corrupt: str | None = None,
        unwritable: str | None = None,
        disk_seconds: float = 0.0,
    ) -> None:
        self._rows = tuple(rows)
        self.disabled = frozenset(disabled)
        self._corrupt = corrupt
        self._unwritable = unwritable
        self._disk_seconds = disk_seconds
        self.calls = 0
        self.disabled_reads = 0
        self.writes: list[tuple[PluginKey, bool]] = []

    def read_manifest(self, kind: PluginKind, name: PluginName) -> PluginManifest | None:
        self.calls += 1
        for row in self._rows:
            if row.kind is not kind or row.name != name:
                continue
            if isinstance(row, UnreadableManifest):
                raise PluginError(row.reason)
            return row
        return None

    def list_manifests(self, kind: PluginKind) -> Sequence[ManifestRow]:
        self.calls += 1
        return tuple(row for row in self._rows if row.kind is kind)

    def load_agent(self, manifest: PluginManifest) -> BaseAgent:
        raise NotImplementedError("관리는 실행을 일으키지 않는다")

    def read_skill(self, name: PluginName) -> Skill | None:
        raise NotImplementedError("관리는 스킬 문서를 읽지 않는다")

    def read_disabled(self) -> frozenset[PluginKey]:
        self.calls += 1
        self.disabled_reads += 1
        if self._corrupt is not None:
            raise PluginError(self._corrupt)
        return self.disabled

    def read_rules(self) -> Rules:
        self.calls += 1
        return Rules()

    def write_enabled(self, kind: PluginKind, name: PluginName, *, enabled: bool) -> WriteOutcome:
        self.calls += 1
        if not any(row.kind is kind and row.name == name for row in self._rows):
            return "absent"
        if self._corrupt is not None:
            raise PluginError(self._corrupt)
        if self._unwritable is not None:
            raise PluginError(self._unwritable)
        current = self.disabled
        time.sleep(self._disk_seconds)
        key = PluginKey(kind=kind, name=name)
        self.writes.append((key, enabled))
        self.disabled = current - {key} if enabled else current | {key}
        return "applied"


T0 = datetime(2026, 9, 23, 12, 0, tzinfo=UTC)


def _summary(
    run_id: str,
    status: RunStatus,
    *,
    started: timedelta,
    last: timedelta,
    schema_version: TraceSchemaVersion = "2",
    principal: str = "alice",
) -> RunSummary:
    return RunSummary(
        run_id=RunId(run_id),
        status=status,
        schema_version=schema_version,
        started_at=T0 + started,
        last_at=T0 + last,
        agent=AgentName("calc"),
        principal=Principal(principal),
    )


# 상태 넷과 형식 1 과 표지 하나. 시작 시각은 전부 다르고 가장 오래된 것이 형식 1 이다. 멈춘 실행의
# 마지막 시각은 뒤에 시작한 실행들보다 오래됐다 — 방치를 알아보는 길이 그 시각뿐이다(스토리 12).
PAUSED = _summary("7c1e2d9a", "paused", started=timedelta(minutes=0), last=timedelta(minutes=1))
FINISHED = _summary("a41f0b33", "finished", started=timedelta(minutes=2), last=timedelta(minutes=3))
FAILED = _summary("5d0c8e71", "failed", started=timedelta(minutes=4), last=timedelta(minutes=4))
UNFINISHED = _summary(
    "e93b6f02", "unfinished", started=timedelta(minutes=6), last=timedelta(minutes=7)
)
LEGACY = _summary(
    "0b7d4c18", "finished", started=-timedelta(days=1), last=-timedelta(days=1), schema_version="1"
)
UNREADABLE = UnreadableTrace(
    run_id=RunId("c2f85a90"), reason="traces/c2f85a90.jsonl: 헤더를 읽을 수 없다"
)
NEWEST_FIRST = (UNFINISHED, FAILED, FINISHED, PAUSED, LEGACY, UNREADABLE)

SUMMARY_FIELDS = {
    "run_id",
    "status",
    "schema_version",
    "started_at",
    "last_at",
    "agent",
    "principal",
}

# 멈춘 실행 하나의 트레이스. 가운데에 이 런타임이 모르는 종류가 한 줄 끼어 있다 — 재개는 그런 줄이
# 하나라도 있으면 거부되므로 화면이 그 줄을 보지 못하면 재개 불가의 원인을 못 찾는다. 그 줄의 원문도
# `type` 을 들고 있어, 원문을 펼쳐 판별자를 얹으면 덮어쓰게 된다는 것을 이 데이터가 드러낸다.
FUTURE_LINE = '{"type":"run_rewound","run_id":"7c1e2d9a","ts":"2026-09-23T12:00:30Z","to":"llm-1"}'
PAUSED_EVENTS: tuple[Event | UnknownEvent, ...] = (
    RunStarted(
        run_id=PAUSED.run_id,
        ts=T0,
        agent=AgentName("calc"),
        request="2+3?",
        principal=Principal("alice"),
    ),
    LlmCalled(
        run_id=PAUSED.run_id,
        ts=T0 + timedelta(seconds=10),
        model="claude",
        input_tokens=12,
        output_tokens=5,
        prompt="2+3?",
        tool_calls=(ToolCall(id="call-1", name="add", args={"a": 2, "b": 3}),),
    ),
    UnknownEvent(raw=FUTURE_LINE),
    RunPaused(
        run_id=PAUSED.run_id, ts=T0 + timedelta(minutes=1), tool="add", args={"a": 2, "b": 3}
    ),
)
PAUSED_TRACE = Trace(run_id=PAUSED.run_id, schema_version="2", events=PAUSED_EVENTS)
LEGACY_TRACE = Trace(
    run_id=LEGACY.run_id,
    schema_version="1",
    events=(
        RunStarted(
            run_id=LEGACY.run_id,
            ts=LEGACY.started_at,
            agent=AgentName("calc"),
            request="2+2?",
            principal=Principal("alice"),
        ),
        RunFinished(run_id=LEGACY.run_id, ts=LEGACY.last_at, output="4"),
    ),
)


@dataclasses.dataclass(frozen=True)
class ListCall:
    status: RunStatus | None
    limit: int | None
    after: Cursor | None


class FakeTrace:
    """디렉터리 대신 행 목록과 트레이스들을 들고 어댑터의 규칙으로 답한다. 받은 인자를 적어 둔다.

    목록의 규칙은 상태로 거르고 정렬 키 역순으로 세운 뒤 커서 다음부터 limit 만큼 자르는 것이고,
    키는 core 의 `cursor_of`·`order_key` 로 만든다. 가짜가 정렬을 따로 지으면 HTTP 가 되돌려 준
    커서가 어댑터와 같은 키를 가리키는지 재지 못한다. 단건은 읽히지 않는 행에 어댑터와 같은
    비대칭으로 답한다 — 목록에서는 표지, 단건에서는 PluginError. 어댑터가 실제로 이렇게 답한다는
    것은 `tests/adapters/test_jsonl.py` 가 잰다. 쓰기는 불리면 그 자체가 결함이라 터뜨린다.
    """

    def __init__(
        self,
        rows: Sequence[RunRow] = (),
        traces: Sequence[Trace] = (),
        records: Sequence[RunRecord | UnreadableTrace] = (),
    ) -> None:
        self.rows: Sequence[RunRow] = tuple(rows)
        self.traces: Mapping[RunId, Trace] = {trace.run_id: trace for trace in traces}
        self.records: Sequence[RunRecord | UnreadableTrace] = tuple(records)
        self.calls: list[ListCall] = []
        self.conversation_calls: list[ListCall] = []
        self.reads: list[RunId] = []

    def write(self, event: Event) -> None:
        raise NotImplementedError("관리는 읽기 전용이다")

    def read(self, run_id: RunId) -> Trace | None:
        self.reads.append(run_id)
        for row in self.rows:
            if isinstance(row, UnreadableTrace) and row.run_id == run_id:
                raise PluginError(row.reason)
        return self.traces.get(run_id)

    def list(
        self,
        *,
        status: RunStatus | None = None,
        limit: int | None = None,
        after: Cursor | None = None,
    ) -> Sequence[RunRow]:
        self.calls.append(ListCall(status=status, limit=limit, after=after))
        rows = [
            row
            for row in self.rows
            if status is None or (isinstance(row, RunSummary) and row.status == status)
        ]
        rows.sort(key=lambda row: order_key(cursor_of(row)), reverse=True)
        if after is not None:
            rows = [row for row in rows if order_key(cursor_of(row)) < order_key(after)]
        return tuple(rows[: DEFAULT_LIMIT if limit is None else limit])

    def list_conversations(
        self,
        *,
        status: RunStatus | None = None,
        limit: int | None = None,
        after: Cursor | None = None,
    ) -> Sequence[ConversationRow]:
        """묶는 규칙은 core 의 함수 하나라 가짜가 따로 짓지 않는다. 받은 인자를 적어 둔다."""
        self.conversation_calls.append(ListCall(status=status, limit=limit, after=after))
        return list_conversations(self.records, status=status, limit=limit, after=after)


class IdleTools(UnusedToolChecks):
    """이 파일은 관리를 민다. 관리는 실행을 일으키지 않으므로 불리면 그 자체가 결함이다.
    채널이 이 포트를 쓰는 것은 `tests/channel/http/test_router.py` 가 잰다."""

    def connect(
        self, servers: Mapping[PluginName, McpServer]
    ) -> contextlib.AbstractAsyncContextManager[ToolConnection]:
        raise NotImplementedError("관리는 실행을 일으키지 않는다")


NOW = datetime(2026, 10, 5, 12, 0, tzinfo=UTC)


class StillClock:
    """테스트가 정한 시각에 서 있는 시계. 서명 토큰의 시간 클레임과 로그인 쿠키의 만료를 이것으로
    센다.

    `now()` 만 답한다. 관리는 실행을 일으키지 않으므로 실행 식별자를 달라고 하면 그 자체가
    결함이다."""

    def __init__(self, at: datetime) -> None:
        self.at = at

    def now(self) -> datetime:
        return self.at

    def new_run_id(self) -> RunId:
        raise NotImplementedError("관리는 실행을 일으키지 않는다")


def _admin_app(
    *,
    plugins: PluginSource,
    trace: TraceStore,
    stderr: io.StringIO,
    sites: Sites | None = None,
    clock: Clock | None = None,
    tools: ToolSource | None = None,
    models: ModelSource | None = None,
    backups: BackupVolume | None = None,
    schedules: ScheduleStore | None = None,
) -> FastAPI:
    """관리를 미는 앱. 채널의 포트 셋은 불리지 않는 자리표시자다. 인자 타입이 포트 적합성을
    검증하는 자리다. 시계는 지금만 답하는 `StillClock` 이다 — 운영자 쿠키를 검증하는 데 필요하다.
    서명 토큰의 시간을 움직여 재는 테스트만 자기 시계를 주고, 접속 확인을 재는 테스트만 확인
    메서드가 답하는 도구와 모델 포트를 준다. 백업 경로를 재는 테스트만 백업 볼륨을 주고, 백업 예약
    경로를 재는 테스트만 예약 표를 준다."""
    return create_app(
        plugins=plugins,
        trace=trace,
        models=models or FakeModels(GenericFakeChatModel(messages=iter(()))),
        default_model=DEFAULT_MODEL,
        tools=tools or IdleTools(),
        clock=clock or StillClock(NOW),
        principal=Principal("alice"),
        sites=sites or Sites(),
        run_timeout_seconds=None,
        end_user_concurrent_runs=None,
        stderr=stderr,
        database=FakeDatabase(),
        accounts=UnusedAccounts(),
        login_durations=LoginDurations(),
        backups=backups or UnusedBackups(),
        backup_inputs=BACKUP_INPUTS,
        schedules=schedules or FakeSchedules(),
        evaluations=UnusedEvaluations(),
        worker_lock=UnusedWorkerLock(),
        evaluation_traces=UnusedEvaluationTraces(),
        sleep=anyio.sleep,
    )


@pytest.fixture
def stderr() -> io.StringIO:
    """서버 표준 에러. 실패 하나가 남기는 한 줄을 테스트가 읽는 자리다."""
    return io.StringIO()


EVERYTHING_KEY = PluginKey(kind=PluginKind.MCP, name=PluginName("everything"))
BROKEN_KEY = PluginKey(kind=PluginKind.AGENT, name=PluginName("broken"))
CALC_KEY = PluginKey(kind=PluginKind.AGENT, name=PluginName("calc"))


@pytest.fixture
def plugins() -> FakePlugins:
    """종류 넷에 하나 이상씩과 읽을 수 없는 것 하나. 행 순서는 어댑터처럼 종류 안에서 이름순이다.
    mcp 하나가 꺼져 있다."""
    return FakePlugins(
        rows=(BROKEN, CALC, EVERYTHING, SUMMARIZE, SONNET), disabled={EVERYTHING_KEY}
    )


@pytest.fixture
def traces() -> FakeTrace:
    """상태 넷과 형식 1 과 표지 하나. 순서를 섞어 넣어 정렬이 포트의 일임을 드러낸다. 단건으로
    읽히는 것은 멈춘 실행과 형식 1 실행 둘이다."""
    return FakeTrace(
        rows=(UNREADABLE, PAUSED, UNFINISHED, LEGACY, FAILED, FINISHED),
        traces=(PAUSED_TRACE, LEGACY_TRACE),
    )


@pytest.fixture
def app(stderr: io.StringIO, plugins: FakePlugins, traces: FakeTrace) -> FastAPI:
    return _admin_app(plugins=plugins, trace=traces, stderr=stderr)


@pytest.fixture
async def client(app: FastAPI) -> AsyncIterator[AsyncClient]:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://admin.test") as opened:
        yield opened


def _documented_paths(app: FastAPI) -> tuple[str, ...]:
    """앱이 아는 경로 전부. 라우트를 더하면 전수 검사의 대상이 저절로 는다."""
    paths = app.openapi().get("paths", {})
    return tuple(str(path) for path in paths)


def _route_that_raises(app: FastAPI, path: str, error: Exception) -> None:
    """예외를 상태 코드로 옮기는 표를 미는 지렛대.

    표의 갈래 중에는 진짜 라우트로 일으키기 어려운 것이 있다(예기치 않은 예외). 이 라우트는 표가
    실제로 도는지 보기 위한 것이고, 진짜 라우트가 닿는 갈래는 그 라우트로 다시 잰다.
    """

    @app.get(path)
    def _raise() -> Health:
        raise error


async def test_헬스체크만_로그인_없이_답한다(client: AsyncClient) -> None:
    response = await client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_인증_없이_지나가는_경로의_목록은_다섯이다() -> None:
    """목록이 문서 없이 자라는 것이 fail-open 으로 돌아가는 길이다(ADR 0011)."""
    assert PUBLIC_PATHS == frozenset(
        {"/health", "/auth/login", "/auth/refresh", "/auth/setup", "/auth/set-password"}
    )


async def test_serve_의_API_문서_판_칸이_설치된_패키지의_판이다(client: AsyncClient) -> None:
    """판의 원천은 설치된 패키지다. 번호를 글자로 박지 않아, 이미지를 지을 때 넣은 번호로도 같은
    성질이 선다(release-image 07)."""
    response = await client.get("/openapi.json", headers=OPERATOR)

    assert response.status_code == 200
    assert response.json()["info"]["version"] == installed_version("agent-os")


async def test_헬스체크_응답이_내부_구성을_싣지_않는다(client: AsyncClient) -> None:
    """인증 없이 경계 밖으로 나가는 유일한 응답이다(스토리 42)."""
    body = (await client.get("/health")).json()

    assert list(body) == ["status"]


async def test_allowlist_밖의_모든_경로가_로그인_없이_401이다(
    app: FastAPI, client: AsyncClient
) -> None:
    """라우트를 더하고 보호를 잊으면 이 테스트가 깨진다. fail-closed 라 벨트이지 전부가 아니다."""
    documented = _documented_paths(app)
    guarded = [path for path in documented if path not in PUBLIC_PATHS]
    assert guarded, "allowlist 밖 경로가 없으면 이 전수 검사는 401 을 한 번도 재지 않는다"

    for path in documented:
        response = await client.get(path)
        if path == "/health":
            assert response.status_code == 200, path
        elif path in ("/auth/login", "/auth/refresh"):
            # POST 만 받는 경로다. 인증을 지나 라우터에 닿아 GET 은 405 다. 동작은 로그인 시험이
            # 잰다
            assert response.status_code == 405, path
        elif path in PUBLIC_PATHS:
            # 첫 계정 확인은 계정 저장소를 읽는데 이 앱의 대역은 저장소를 쓰지 않는다. 그래서 답은
            # 재지 않고 인증(401)과 출처 검사(403)에 막히지 않았다는 것만 본다. 답은 로그인 시험이
            # 잰다
            assert response.status_code not in (401, 403), path
        else:
            assert response.status_code == 401, path


async def test_문서에_없는_경로도_로그인_없이는_404가_아니라_401이다(client: AsyncClient) -> None:
    """미들웨어가 라우팅보다 먼저다. 인증 없는 요청이 어떤 경로가 실재하는지 알 수 없다."""
    assert (await client.get(GUARDED)).status_code == 401


async def test_다른_출처의_preflight_는_로그인이_없어도_관리_경로도_채널_경로도_403이다(
    client: AsyncClient,
) -> None:
    """관리 화면의 중계는 `OPTIONS` 를 그대로 상류로 넘긴다(ADR 0019). 관리 경로와 채널 경로에는
    CORS 가 없고 그것이 곧 차단이라는 것은 미들웨어가 메서드를 가르지 않는다는 데 기댄다(ADR 0011
    이력, 스토리 65). 허용 헤더도 없다. 요청 출처 검사가 자격보다 먼저라(ADR 0062) 이 요청은
    로그인이 없어도 401 이 아니라 403 이다. CORS 가 preflight 에 답하는 것은 최종 사용자
    접두사뿐이고 (ADR 0023), 그 범위는 아래 CORS 절의 전수 검사가 잰다."""
    preflight = {
        "Origin": "http://evil.example",
        "Access-Control-Request-Method": "GET",
        "Access-Control-Request-Headers": "authorization",
    }

    for path in ("/plugins", CHANNEL_PREFIX):
        response = await client.options(path, headers=preflight)
        assert response.status_code == 403, path
        assert "access-control-allow-origin" not in response.headers, path


def _cookie_of(token: str) -> dict[str, str]:
    return {"Cookie": f"{ACCESS_COOKIE}={token}"}


def _login_token(key: bytes, *, issued: datetime, minutes: int = 60) -> str:
    return issue_token(
        key,
        name="kim.min",
        login_id=UUID(int=1),
        tier="admin",
        now=issued,
        token_minutes=minutes,
    )


async def test_쿠키가_없거나_비었거나_틀리거나_만료돼도_401이다(client: AsyncClient) -> None:
    """헤더 부재를 빈 문자열로 다루는 구현과 겹치면 그 자체가 fail-open 이다. 남의 키로 서명한
    쿠키와 만료된 쿠키도 같은 401 이다."""
    headers: tuple[dict[str, str], ...] = (
        {},
        _cookie_of(""),
        _cookie_of("not-a-jwt"),
        {"Cookie": "other=1"},
        _cookie_of(_login_token(b"someone-elses-signing-key-0123456789ab", issued=NOW)),
        _cookie_of(_login_token(LOGIN_KEY, issued=NOW - timedelta(hours=2), minutes=60)),
    )

    for header in headers:
        response = await client.get(GUARDED, headers=header)
        assert response.status_code == 401, header


async def test_옛_공유_토큰으로는_운영자_경로가_401이고_챌린지_머리도_없다(
    client: AsyncClient,
) -> None:
    """공유 토큰을 걷었다. `Authorization` 머리는 운영자 경로에서 읽지 않으므로 어떤 값을 실어도
    관리 조회도 실행 시작도 열리지 않는다. 그 경로는 `Authorization` 으로 인증하지 않아 401 에
    `WWW-Authenticate` 도 싣지 않는다."""
    attempts: tuple[tuple[str, str, dict[str, str] | None], ...] = (
        ("GET", "/plugins", None),
        ("GET", GUARDED, None),
        ("POST", CHANNEL_PREFIX, {"agent": "calc", "request": "안녕"}),
    )
    odd = (
        {"Authorization": "Bearer wrong-token"},
        {"Authorization": "Bearer"},
        {"Authorization": ""},
        {"Authorization": "Basic t0ken-that-only-tests-know"},
        OLD_BEARER,
    )

    for method, path, body in attempts:
        for header in odd:
            response = await client.request(method, path, headers=header, json=body)
            assert response.status_code == 401, (method, path, header)
            assert "www-authenticate" not in response.headers, (method, path, header)
            assert response.json()["code"] == "unauthorized"


async def test_최종_사용자_경로는_서명_토큰이_없으면_401이고_챌린지_머리를_싣는다(
    client: AsyncClient,
) -> None:
    """운영자 경로와 달리 이 경로는 `Authorization: Bearer` 로 인증한다. 로그인 쿠키는 이 경로에서
    통하지 않는다."""
    nothing = await client.get(END_USER_GUARDED)
    cookie = await client.get(END_USER_GUARDED, headers=OPERATOR)
    old = await client.get(END_USER_GUARDED, headers=OLD_BEARER)

    for response in (nothing, cookie, old):
        assert response.status_code == 401
        assert response.headers["WWW-Authenticate"] == "Bearer"


async def test_Authorization_머리는_운영자_경로에서_읽지_않는다(client: AsyncClient) -> None:
    """원격 입력이 상태 코드를 바꾸지 못한다. 로그인 쿠키가 맞으면 `Authorization` 머리가 어떤
    값이든 — 비 ASCII 바이트도 — 쿠키만 보고 지나간다. 머리를 읽는다면 파싱이 500 이나 401 로
    갈린다. 바이트로 미는 이유는 헤더가 원래 바이트이기 때문이다."""
    odd = (
        {"Authorization": "Bearer wrong-token"},
        {"Authorization": ""},
    )
    for header in odd:
        response = await client.get(GUARDED, headers=OPERATOR | header)
        assert response.status_code == 404, header

    non_ascii = {b"Authorization": "Bearer 토큰이-아닌-값".encode()}
    with_cookie = non_ascii | {b"Cookie": OPERATOR["Cookie"].encode()}
    assert (await client.get(GUARDED, headers=with_cookie)).status_code == 404
    # 쿠키가 없으면 그 머리가 아니라 쿠키의 부재 때문에 401 이다
    assert (await client.get(GUARDED, headers=non_ascii)).status_code == 401


async def test_허용되지_않는_메서드도_봉투이고_어휘_안에_있다(client: AsyncClient) -> None:
    """405 는 프레임워크가 내는 것이라 표에 없다. 어휘를 늘리지 않으려고 계열로 접는다."""
    response = await client.post("/health")

    assert response.status_code == 405
    assert response.json()["code"] == "invalid_request"


async def test_405가_어떤_메서드를_쓸_수_있는지_알려_준다(client: AsyncClient) -> None:
    """RFC 9110 이 405 에 Allow 를 요구한다. 라우터가 붙인 헤더를 봉투가 버리면 안 된다."""
    response = await client.post("/health")

    assert "GET" in response.headers["Allow"]


async def test_최종_사용자_경로의_401이_어떤_인증을_쓰는지_알려_준다(client: AsyncClient) -> None:
    """RFC 9110 이 401 에 WWW-Authenticate 를 요구한다. 방식을 알리는 것은 노출이 아니다 —
    401 자체가 이미 인증이 필요하다고 말한다. 운영자 경로는 쿠키로 인증하고 `Authorization` 을
    읽지 않으므로 그 경로의 401 에는 싣지 않는다."""
    end_user = await client.get(END_USER_GUARDED)
    operator = await client.get(GUARDED)

    assert end_user.headers["WWW-Authenticate"] == "Bearer"
    assert "www-authenticate" not in operator.headers


async def test_맞는_쿠키는_미들웨어를_지나_라우팅까지_간다(client: AsyncClient) -> None:
    """401 이 아니라 404 라는 것이 곧 지나갔다는 뜻이다. 이 경로에는 라우트가 없다."""
    assert (await client.get(GUARDED, headers=OPERATOR)).status_code == 404


# 면과 자격 — `/end-user` 아래는 사이트가 서명한 토큰만, 그 밖은 `/runs` 를 포함해 로그인 쿠키만
# 연다 (ADR 0062, ADR 0023)


type _Surface = Literal["end_user", "channel", "admin"]


def _surface_of(path: str) -> _Surface:
    """전수 검사가 세 면을 가르는 기준이고 경로 조각 단위다. 미들웨어의 규칙을 여기서 다시 적은
    것이라, 둘이 같은 규칙이라는 것은 `/end-userx` 대조가 잰다. 접두사는 채널이 소유한
    그것이다. 둘로만 가르면 최종 사용자 경로가 관리로 분류되어, 새 접두사에서 운영자 쿠키가 401
    인지가 재어지지 않은 채 초록이다(end-user-channel 명세 검토가 짚었다)."""
    prefixes: tuple[tuple[str, _Surface], ...] = (
        (END_USER_PREFIX, "end_user"),
        (CHANNEL_PREFIX, "channel"),
    )
    for prefix, surface in prefixes:
        if path == prefix or path.startswith(f"{prefix}/"):
            return surface
    return "admin"


async def test_운영자_채널_경로도_관리_경로와_같은_로그인_쿠키로_열리고_옛_토큰으로는_401이다(
    client: AsyncClient,
) -> None:
    """트레이스를 읽는 일과 실행을 일으키는 일은 로그인한 계정의 단계(권한 표)가 가른다. 자격은
    같다. 404 가 곧 미들웨어를 지나 라우팅까지 갔다는 뜻이다. `/runs` 에는 라우트가 있어 GET 은
    405 지만 401 이 아니다."""
    nothing = await client.get(CHANNEL_GUARDED)
    old = await client.get(CHANNEL_GUARDED, headers=OLD_BEARER)
    cookie = await client.get(CHANNEL_GUARDED, headers=OPERATOR)
    root = await client.get(CHANNEL_PREFIX, headers=OPERATOR)

    assert nothing.status_code == 401
    assert old.status_code == 401
    assert cookie.status_code == 404
    assert root.status_code not in (401, 403)


def _documented_operations(app: FastAPI) -> tuple[tuple[str, str], ...]:
    """앱이 아는 (메서드, 경로) 전부. 라우트를 더하면 자격 세 방향의 전수 검사가 저절로 는다."""
    paths = app.openapi().get("paths", {})
    return tuple(
        (str(method).upper(), str(path))
        for path, operations in paths.items()
        for method in operations
    )


async def test_자격은_자기_면만_연다_최종_사용자_면과_운영자_면의_다른_자격은_401이다(
    stderr: io.StringIO,
) -> None:
    """트레이스를 읽는 권한이 실행을 일으키는 권한이 되지 않고(스토리 51), 위젯에 준 토큰으로 모든
    실행의 트레이스를 읽지 못한다(스토리 52). 운영자 로그인은 최종 사용자 접두사를 열지 못하고
    사이트가 서명한 토큰은 그 밖을 열지 못한다. 옛 공유 토큰은 어느 면도 열지 못한다(ADR 0062,
    ADR 0023, end-user-channel 스토리 69). 서명 토큰은 최종 사용자 접두사에서는 통하는 토큰이다 —
    사이트 목록이 비어 아무것도 열지 못하는 토큰으로 재면 이 방향은 비어 있어도 초록이다. 방향마다
    열거가 비면 그 방향은 아무것도 재지 않는다. 401 의 챌린지 머리는 최종 사용자 면에만 있다."""
    app = _signed_app(stderr)
    signed = bearer(sign(KEY_A1, _good()))
    operations = [
        (method, path) for method, path in _documented_operations(app) if path not in PUBLIC_PATHS
    ]
    end_user = [op for op in operations if _surface_of(op[1]) == "end_user"]
    channel = [op for op in operations if _surface_of(op[1]) == "channel"]
    admin = [op for op in operations if _surface_of(op[1]) == "admin"]
    assert end_user, "최종 사용자 경로가 없으면 로그인과 옛 토큰 방향은 401 을 한 번도 재지 않는다"
    assert channel, "채널 경로가 없으면 서명 토큰과 옛 토큰 쪽 방향은 비어 있다"
    assert admin, "관리 경로가 없으면 서명 토큰과 옛 토큰 쪽 방향은 비어 있다"

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://all.test") as client:
        assert (await client.get(END_USER_GUARDED, headers=signed)).status_code == 404
        for (method, path), wrong in [
            *((op, header) for op in end_user for header in (OPERATOR, OLD_BEARER)),
            *((op, header) for op in channel + admin for header in (signed, OLD_BEARER)),
        ]:
            response = await client.request(method, path, headers=wrong)
            assert response.status_code == 401, (method, path, wrong)
            challenge = response.headers.get("WWW-Authenticate")
            assert challenge == ("Bearer" if _surface_of(path) == "end_user" else None), (
                method,
                path,
            )


def _cookie_value(headers: dict[str, str]) -> str:
    """`operator_cookie` 가 만든 머리에서 짧은 JWT 문자열만."""
    return headers["Cookie"].split("=", 1)[1]


async def test_운영자_쿠키도_서명_토큰도_응답에도_서버_기록에도_나타나지_않는다(
    stderr: io.StringIO,
) -> None:
    """원칙 V. 틀린 면에 내민 자격도, 맞는 면에 내민 자격도 되울리지 않는다."""
    app = _signed_app(stderr)
    cookie = _cookie_value(OPERATOR)
    token = sign(KEY_A1, _good())
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://all.test") as c:
        responses = [
            await c.get(END_USER_GUARDED, headers=OPERATOR),
            await c.get(GUARDED, headers=bearer(token)),
            await c.get(CHANNEL_GUARDED, headers=OPERATOR),
            await c.get(END_USER_GUARDED, headers=bearer(token)),
        ]

    for response in responses:
        assert cookie not in response.text
        assert token not in response.text
    assert cookie not in stderr.getvalue()
    assert token not in stderr.getvalue()


# 서명 토큰 — 최종 사용자 접두사 아래는 사이트가 서명한 토큰만 연다(ADR 0023, end-user-channel
# 티켓 01). 검증을 지났는지는 라우트가 없는 경로의 404(지났다)와 401(막혔다)로 본다. 받아들인 토큰의
# 주체가 실행에 드는 것은 최종 사용자 경로의 테스트(`tests/channel/http/test_end_user.py`)가 잰다.

# 최종 사용자 접두사 아래이면서 라우트가 없는 경로.
END_USER_GUARDED = f"{END_USER_PREFIX}/unrouted"
ISSUER_A = "https://a.example"
ISSUER_B = "https://b.example"
# 사이트마다 위젯을 넣은 페이지의 출처 하나. CORS 의 허용 출처다.
ORIGIN_A = "https://www.a.example"
ORIGIN_B = "https://www.b.example"
# 사이트 A 는 키를 바꾸는 중이라 kid 둘이고, 사이트 B 는 kid 없는 키 하나다.
KEY_A1 = new_key("k1")
KEY_A2 = new_key("k2")
KEY_B = new_key()
SITES = Sites(
    (
        Site(
            issuer=ISSUER_A,
            audience=AUDIENCE,
            keys=(KEY_A1.site_key(), KEY_A2.site_key()),
            allowed_origins=(ORIGIN_A,),
            agents=frozenset(),
        ),
        Site(
            issuer=ISSUER_B,
            audience=AUDIENCE,
            keys=(KEY_B.site_key(),),
            allowed_origins=(ORIGIN_B,),
            agents=frozenset(),
        ),
    )
)


def _signed_app(stderr: io.StringIO, clock: Clock | None = None) -> FastAPI:
    """사이트 둘을 받아들이는 앱. 시계는 주지 않으면 `NOW` 에 서 있다."""
    return _admin_app(
        plugins=FakePlugins(), trace=FakeTrace(), stderr=stderr, sites=SITES, clock=clock
    )


def _good(**changed: object) -> dict[str, object]:
    """사이트 A 의 사용자 alice 가 지금 받은 토큰의 클레임. 바꿀 것만 준다. `None` 은 뺀다."""
    payload = claims(ISSUER_A, "alice", NOW) | changed
    return {name: value for name, value in payload.items() if value is not None}


async def _gate(app: FastAPI, token: str) -> httpx.Response:
    """라우트가 없는 최종 사용자 경로에 그 토큰을 내민다. 404 면 지났고 401 이면 막혔다."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://site.test") as c:
        return await c.get(END_USER_GUARDED, headers=bearer(token))


_ISSUED = int(NOW.timestamp())


def _claimed(name: str, value: object) -> str:
    """사이트 A 의 토큰에 주장 하나를 그 값 그대로 적은 것. `_good` 과 달리 `None` 도 `null` 로
    적는다."""
    return sign(KEY_A1, _good() | {name: value})


# 거절 스물하나. 이름, 토큰, 서버 기록이 원인으로 드는 말.
_REFUSED: tuple[tuple[str, str, str], ...] = (
    ("서명 틀림", sign(KEY_B, _good(), kid="k1"), "서명"),
    ("만료", sign(KEY_A1, _good(iat=_ISSUED - 400, exp=_ISSUED - 30)), "만료"),
    ("미래 iat", sign(KEY_A1, _good(iat=_ISSUED + 31, exp=_ISSUED + 331)), "iat"),
    ("수명 601초", sign(KEY_A1, _good(exp=_ISSUED + 601)), "수명"),
    ("iat 없음", sign(KEY_A1, _good(iat=None)), "MissingRequiredClaimError"),
    ("sub 없음", sign(KEY_A1, _good(sub=None)), "MissingRequiredClaimError"),
    ("aud 없음", sign(KEY_A1, _good(aud=None)), "MissingRequiredClaimError"),
    ("exp 없음", sign(KEY_A1, _good(exp=None)), "MissingRequiredClaimError"),
    ("iss 없음", sign(KEY_A1, _good(iss=None)), "발급자"),
    ("다른 대상", sign(KEY_A1, _good(aud="someone-else")), "InvalidAudienceError"),
    ("모르는 발급자", sign(KEY_A1, _good(iss="https://c.example")), "모르는 발급자"),
    ("모르는 kid", sign(KEY_A1, _good(), kid="k9"), "kid"),
    ("alg none", unsigned(_good()), "InvalidAlgorithmError"),
    ("HS256", hs256_with(KEY_A1.public_pem().encode(), _good()), "InvalidAlgorithmError"),
    ("형식 깨짐", "not-a-jwt", "형식"),
    ("login_verified 가 글자", _claimed("login_verified", "true"), "login_verified"),
    ("login_verified 가 수", _claimed("login_verified", 1), "login_verified"),
    ("login_verified 가 null", _claimed("login_verified", None), "login_verified"),
    ("anonymous_sub 가 빈 글", _claimed("anonymous_sub", ""), "anonymous_sub"),
    ("anonymous_sub 가 수", _claimed("anonymous_sub", 7), "anonymous_sub"),
    ("anonymous_sub 가 null", _claimed("anonymous_sub", None), "anonymous_sub"),
)


@pytest.mark.parametrize(
    ("token", "reason"),
    [(token, reason) for _, token, reason in _REFUSED],
    ids=[name for name, _, _ in _REFUSED],
)
async def test_서명_토큰의_거절은_전부_같은_401_고정_문구이고_원인은_서버_기록에만_있다(
    token: str, reason: str, stderr: io.StringIO
) -> None:
    """만료인지 서명인지 밖으로 말하면 토큰을 다듬어 가며 단계를 알아낼 수 있다(스토리 51). 운영자는
    서버 기록에서 원인을 본다. 토큰 값은 응답에도 기록에도 싣지 않는다(원칙 V)."""
    response = await _gate(_signed_app(stderr), token)

    assert response.status_code == 401
    assert response.json()["message"] == UNAUTHORIZED_MESSAGE
    assert response.headers["WWW-Authenticate"] == "Bearer"
    assert reason in stderr.getvalue()
    assert token not in response.text
    assert token not in stderr.getvalue()


def test_거절_사례는_스물하나이고_서로_다른_토큰이다() -> None:
    """사례가 줄거나 둘이 같은 토큰이 되면 그 거절은 재어지지 않는다."""
    assert len(_REFUSED) == 21
    assert len({token for _, token, _ in _REFUSED}) == 21


@pytest.mark.parametrize(
    ("extra", "refused_claim"),
    [
        ({"login_verified": "leaked-mark-7731"}, "login_verified"),
        ({"login_verified": True, "anonymous_sub": ["leaked-anon-7731"]}, "anonymous_sub"),
        (
            {"login_verified": "leaked-mark-7731", "anonymous_sub": "leaked-anon-7731"},
            "login_verified",
        ),
    ],
    ids=["표시가 틀림", "익명 식별자가 틀림", "표시가 틀리고 익명 식별자는 맞음"],
)
async def test_거절한_토큰의_두_주장의_값은_서버_기록에_없다(
    extra: dict[str, object], refused_claim: str, stderr: io.StringIO
) -> None:
    """원인은 어느 주장이 틀렸는지까지다. 익명 식별자는 사람을 가리키는 값이고 토큰의 값은 기록에
    싣지 않는다(원칙 V)."""
    response = await _gate(_signed_app(stderr), sign(KEY_A1, _good() | extra))

    assert response.status_code == 401
    assert refused_claim in stderr.getvalue()
    assert "leaked-" not in stderr.getvalue()
    assert "leaked-" not in response.text


@pytest.mark.parametrize(
    ("extra", "login_verified", "anonymous_principal"),
    [
        ({}, False, None),
        ({"login_verified": False}, False, None),
        ({"login_verified": True}, True, None),
        ({"login_verified": True, "anonymous_sub": "anon-1"}, True, f"{ISSUER_A}|anon-1"),
        ({"login_verified": False, "anonymous_sub": "anon-1"}, False, None),
        ({"anonymous_sub": "anon-1"}, False, None),
    ],
    ids=[
        "둘 다 없음",
        "표시가 거짓",
        "표시만",
        "표시와 익명 식별자",
        "표시가 거짓인데 익명 식별자",
        "익명 식별자만",
    ],
)
def test_토큰에서_로그인_확인_표시와_넘겨받을_익명_주체를_읽는다(
    extra: dict[str, object], *, login_verified: bool, anonymous_principal: str | None
) -> None:
    """두 주장은 선택이고 적지 않은 토큰은 지금과 같다. 익명 식별자는 표시가 참일 때만 쓰고, 주체의
    이름은 `sub` 처럼 그 토큰의 발급자를 앞에 붙인다(ADR 0060, step-up-login 명세)."""
    verified = verify_signed(sign(KEY_A1, _good() | extra), SITES, StillClock(NOW))

    assert isinstance(verified, EndUser)
    assert verified.principal == f"{ISSUER_A}|alice"
    assert verified.login_verified is login_verified
    assert verified.anonymous_principal == anonymous_principal


@pytest.mark.parametrize(
    "token",
    [
        sign(KEY_A1, _good()),
        sign(KEY_A2, _good()),
        sign(SigningKey(KEY_A2.private, None), _good()),
        sign(KEY_B, _good(iss=ISSUER_B)),
        sign(KEY_A1, _good(exp=_ISSUED + 600)),
        sign(KEY_A1, _good(aud=[AUDIENCE, "other"])),
    ],
    ids=[
        "옛 키(k1)",
        "새 키(k2)",
        "kid 없이 키 둘인 사이트 — 차례로 시도",
        "kid 없는 키 하나인 사이트",
        "수명이 꼭 600초",
        "대상 배열에 우리가 든다",
    ],
)
async def test_받아들이는_토큰은_라우팅까지_간다(token: str, stderr: io.StringIO) -> None:
    """키를 바꾸는 동안 옛 키와 새 키가 함께 받아들여진다(스토리 19). 키가 하나인 작은 사이트는
    kid 없이 서명한다(스토리 20). 수명이 꼭 600초인 토큰은 경계 안이다 — 경계는 명세가 정했다."""
    response = await _gate(_signed_app(stderr), token)

    assert response.status_code == 404


@pytest.mark.parametrize(
    "token",
    [
        sign(SigningKey(KEY_A1.private, None), _good(iss=ISSUER_B)),
        sign(KEY_B, _good()),
        sign(KEY_B, _good(), kid="k2"),
    ],
    ids=["A 의 키로 B 를 주장", "B 의 키로 A 를 주장(kid 없음)", "B 의 키로 A 를 주장(A 의 kid)"],
)
async def test_다른_사이트의_키로_서명한_토큰은_401이다(token: str, stderr: io.StringIO) -> None:
    """발급자로 고른 항목의 키로만 검증한다. 한 사이트가 다른 사이트의 발급자를 주장해 그 사용자로
    서명할 수 없다(스토리 21, ADR 0023)."""
    assert (await _gate(_signed_app(stderr), token)).status_code == 401


@pytest.mark.parametrize(
    "token",
    [sign(KEY_A1, _good(sub="")), sign(KEY_A1, _good(sub=7))],
    ids=["빈 sub", "숫자 sub"],
)
async def test_sub_는_비지_않은_문자열이어야_한다(token: str, stderr: io.StringIO) -> None:
    """주체 이름 `발급자|sub` 의 뒤가 빈 것도, 수를 글자로 바꿔 받는 것도 막는다."""
    assert (await _gate(_signed_app(stderr), token)).status_code == 401


async def test_수명은_정수로_자르지_않은_값으로_센다(stderr: io.StringIO) -> None:
    """NumericDate 는 소수일 수 있다. 자른 값으로 세면 600.5초가 600초로 읽혀 경계를 넘은 토큰이
    지나간다. 만료와 미래는 라이브러리처럼 자른 값으로 견준다."""
    token = sign(KEY_A1, _good(exp=_ISSUED + 600.5))

    response = await _gate(_signed_app(stderr), token)

    assert response.status_code == 401
    assert "수명 600.5초" in stderr.getvalue()


@pytest.mark.parametrize(
    ("changed", "expected"),
    [
        ({"iat": _ISSUED - 400, "exp": _ISSUED - 29}, 404),
        ({"iat": _ISSUED - 400, "exp": _ISSUED - 30}, 401),
        ({"iat": _ISSUED + 30, "exp": _ISSUED + 330}, 404),
        ({"iat": _ISSUED + 31, "exp": _ISSUED + 331}, 401),
        ({"nbf": _ISSUED + 30}, 404),
        ({"nbf": _ISSUED + 31}, 401),
    ],
    ids=[
        "만료 29초 지남",
        "만료 30초 지남",
        "iat 가 30초 뒤",
        "iat 가 31초 뒤",
        "nbf 가 30초 뒤",
        "nbf 가 31초 뒤",
    ],
)
async def test_시계_여유_30초가_exp_iat_nbf_에_같이_걸린다(
    changed: dict[str, object], expected: int, stderr: io.StringIO
) -> None:
    """라이브러리의 시간 비교식(PyJWT 2.14.0 `api_jwt.py`, 코드를 읽었다)을 검증 자리가 시계
    포트로 옮긴다. 만료는 `exp <= 지금 - 여유`, 미래는 `> 지금 + 여유` 다."""
    response = await _gate(_signed_app(stderr), sign(KEY_A1, _good(**changed)))

    assert response.status_code == expected


async def test_토큰의_시간은_앱이_받은_시계로_센다(stderr: io.StringIO) -> None:
    """같은 토큰이 시계를 돌리면 만료된다. 라이브러리가 벽시계로 세면 가짜 시계로는 만료를 잴 수
    없고, 열린 스트림이 만료 뒤에도 끊기지 않는 것(스토리 15)도 잴 수 없다(티켓 01의 결정)."""
    clock = StillClock(NOW)
    app = _signed_app(stderr, clock)
    token = sign(KEY_A1, _good())

    before = await _gate(app, token)
    clock.at = NOW + timedelta(seconds=300 + 30)
    after = await _gate(app, token)

    assert before.status_code == 404
    assert after.status_code == 401
    assert "만료" in stderr.getvalue()


async def test_사이트가_없으면_서명_토큰이_전부_401이다(
    client: AsyncClient, stderr: io.StringIO
) -> None:
    """사이트 파일을 주지 않은 배치. 최종 사용자 경로는 서되 받아들일 사이트가 없다(스토리 41).
    모르는 발급자에서 끝나 시계에 닿지 않는다."""
    response = await client.get(END_USER_GUARDED, headers=bearer(sign(KEY_A1, _good())))

    assert response.status_code == 401
    assert "모르는 발급자" in stderr.getvalue()


async def test_접두사를_문자열로만_공유하는_경로는_최종_사용자_면이_아니다(
    stderr: io.StringIO,
) -> None:
    """접두사 비교는 경로 조각 단위다. `/end-userx` 는 운영자 로그인의 면이다."""
    app = _signed_app(stderr)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://site.test") as c:
        signed = await c.get("/end-userx", headers=bearer(sign(KEY_A1, _good())))
        admin = await c.get("/end-userx", headers=OPERATOR)

    assert signed.status_code == 401
    assert admin.status_code == 404


# CORS — 최종 사용자 접두사에만 걸고 에러 응답에도 붙는다(ADR 0023, end-user-channel 티켓 04).
# 브라우저가 허용 출처의 페이지에서 보낸 요청만 응답을 읽는다. 서버는 막지 않고 허용 밖 출처에
# `Allow-Origin` 을 내지 않을 뿐이다. 여기서는 미들웨어의 자리와 범위를 잰다. 라우트가 낸 상태
# 코드 전부에 헤더가 붙는 것은 최종 사용자 경로의 테스트(`tests/channel/http/test_end_user.py`)가
# 잰다.

ALLOW_ORIGIN = "access-control-allow-origin"
# 허용 출처의 응답에 붙는 셋. 허용 밖 출처에는 `Allow-Origin` 이 없다.
CORS_HEADERS = (ALLOW_ORIGIN, "vary", "access-control-expose-headers")
EXPOSED = "Retry-After, X-Request-Id"
EVIL_ORIGIN = "https://evil.example"


def _preflight(
    origin: str | None, method: str = "POST", asked: str = "authorization"
) -> dict[str, str]:
    """preflight 의 헤더. 묻는 메서드와 묻는 헤더 목록(`asked`)을 싣고, 출처가 없으면 `Origin` 을
    싣지 않는다."""
    sent = {"Access-Control-Request-Method": method, "Access-Control-Request-Headers": asked}
    return sent if origin is None else sent | {"Origin": origin}


def _cors_of(response: httpx.Response) -> list[str]:
    """응답에 붙은 CORS 헤더의 이름들. 접두사 밖에서는 비어야 한다."""
    return [name for name in CORS_HEADERS if name in response.headers]


async def test_허용_출처의_preflight_는_최종_사용자_접두사에서만_토큰_없이_200이고_그_밖은_403이다(
    stderr: io.StringIO,
) -> None:
    """ADR 0011 의 2026-10-03 이력이 "allowlist가 메서드 하나만큼 자란다"고 한 범위를 판정한다.
    앱이 아는 오퍼레이션 가운데 allowlist 밖의 전부에 허용 출처의 preflight 를 토큰 없이 보낸다.
    CORS 미들웨어가 답하는 것은 최종 사용자 접두사뿐이고, 그 밖은 허용 출처라도 `Origin` 이 있는
    요청이라 출처 검사가 인증보다 먼저 403 으로 막으며 그 403 에는 CORS 헤더도 없다(이 기능 전에는
    인증의 401 이었다). `PUBLIC_PATHS` 에 든 로그인 경로도 이 열거 밖이다 — preflight 는
    그 목록의 원소가 아니라 CORS 미들웨어의 몫이다(`/health` 의 preflight 는 인증을 지나 라우터의
    405 다). 방향마다 열거가 비면 그 방향은 아무것도 재지 않는다."""
    app = _signed_app(stderr)
    operations = [
        (method, path) for method, path in _documented_operations(app) if path not in PUBLIC_PATHS
    ]
    end_user = [op for op in operations if _surface_of(op[1]) == "end_user"]
    others = [op for op in operations if _surface_of(op[1]) != "end_user"]
    assert end_user, "최종 사용자 경로가 없으면 preflight 가 지나가는 쪽은 아무것도 재지 않는다"
    assert {_surface_of(path) for _, path in others} == {"channel", "admin"}

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://site.test") as c:
        for method, path in end_user:
            response = await c.options(path, headers=_preflight(ORIGIN_A, method))
            assert response.status_code == 200, (method, path)
            assert response.headers[ALLOW_ORIGIN] == ORIGIN_A, (method, path)
        for method, path in others:
            response = await c.options(path, headers=_preflight(ORIGIN_A, method))
            assert response.status_code == 403, (method, path)
            assert _cors_of(response) == [], (method, path)


async def test_접두사의_preflight_는_허용_출처면_200_허용_밖이면_400_평문_출처가_없으면_401이다(
    stderr: io.StringIO,
) -> None:
    """preflight 는 CORS 미들웨어가 인증 앞에서 답하고 갈래는 셋이다. 허용 밖 출처의 400 은
    라이브러리의 평문이고 봉투가 아니다 — 봉투 규칙의 유일한 예외다(`.claude/rules/http.md`).
    브라우저는 preflight 의 실패를 페이지 스크립트에 드러내지 않아 봉투가 있어도 읽히지 않는다.
    `Origin` 이 없으면 CORS 요청이 아니라서 미들웨어가 안쪽으로 넘기고 인증이 막는다. 셋 다 추적
    식별자를 든다 — 식별자를 심는 미들웨어가 CORS 바깥이다. 라우트가 없는 경로로 재는 이유는
    preflight 가 라우팅에 닿지 않아서다."""
    app = _signed_app(stderr)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://site.test") as c:
        allowed = await c.options(END_USER_GUARDED, headers=_preflight(ORIGIN_A))
        disallowed = await c.options(END_USER_GUARDED, headers=_preflight(EVIL_ORIGIN))
        no_origin = await c.options(END_USER_GUARDED, headers=_preflight(None))

    assert allowed.status_code == 200
    assert allowed.headers[ALLOW_ORIGIN] == ORIGIN_A
    assert allowed.headers["vary"] == "Origin"
    assert (disallowed.status_code, disallowed.text) == (400, "Disallowed CORS origin")
    assert disallowed.headers["content-type"].startswith("text/plain")
    assert ALLOW_ORIGIN not in disallowed.headers
    assert no_origin.status_code == 401
    assert no_origin.json()["code"] == "unauthorized"
    for response in (allowed, disallowed, no_origin):
        assert REQUEST_ID_HEADER in response.headers


async def test_preflight_는_허용_밖의_메서드와_헤더를_400으로_막고_자격_증명은_허용하지_않는다(
    stderr: io.StringIO,
) -> None:
    """허용 메서드는 `GET`·`POST`·`OPTIONS`, 허용 헤더는 `Authorization`·`Content-Type`·
    `Last-Event-ID` 다(end-user-channel 명세 "CORS"). 라이브러리가 CORS 안전 목록 헤더를 늘 더하므로
    허용되는 헤더는 그보다 넓지만, 그 밖의 메서드나 헤더를 묻는 preflight 는 허용 출처라도
    라이브러리의 400 이다. 쿠키를 쓰지 않으므로 자격 증명은 허용하지 않는다."""
    app = _signed_app(stderr)
    asked = "authorization, content-type, last-event-id"
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://site.test") as c:
        allowed = await c.options(END_USER_GUARDED, headers=_preflight(ORIGIN_A, "GET", asked))
        method = await c.options(END_USER_GUARDED, headers=_preflight(ORIGIN_A, "DELETE"))
        header = await c.options(
            END_USER_GUARDED, headers=_preflight(ORIGIN_A, "POST", "x-api-key")
        )

    assert allowed.status_code == 200
    assert allowed.headers["access-control-allow-methods"] == "GET, POST, OPTIONS"
    assert "access-control-allow-credentials" not in allowed.headers
    assert (method.status_code, method.text) == (400, "Disallowed CORS method")
    assert (header.status_code, header.text) == (400, "Disallowed CORS headers")


async def test_허용_밖_출처의_요청에는_Allow_Origin_이_없고_요청_자체는_막지_않는다(
    stderr: io.StringIO,
) -> None:
    """읽지 못하게 하는 것은 브라우저다(스토리 23). 그래서 허용 밖 출처의 요청도 인증과 라우팅을
    그대로 지난다 — 토큰이 없으면 401 이고 맞는 토큰이면 라우팅까지 간다."""
    app = _signed_app(stderr)
    evil = {"Origin": EVIL_ORIGIN}
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://site.test") as c:
        refused = await c.get(END_USER_GUARDED, headers=evil)
        routed = await c.get(END_USER_GUARDED, headers=evil | bearer(sign(KEY_A1, _good())))

    assert refused.status_code == 401
    assert routed.status_code == 404
    for response in (refused, routed):
        assert ALLOW_ORIGIN not in response.headers
        assert "access-control-allow-credentials" not in response.headers


async def test_접두사_밖에는_허용_출처의_요청에도_CORS_헤더가_없다(stderr: io.StringIO) -> None:
    """관리와 운영자 채널은 브라우저가 다른 출처에서 부르는 면이 아니다(관리 화면의 중계는 같은
    출처다, ADR 0019). 허용 출처는 최종 사용자 접두사에만 걸린다. 접두사를 문자열로만 공유하는
    경로도 밖이다 — 분기의 비교가 경로 조각 단위다. 요청 출처 검사가 `Origin` 만 든 요청을 자격보다
    먼저 403 으로 막으므로(ADR 0062) 넷 모두 403 이고, CORS 헤더는 그 403 에도 붙지 않는다."""
    app = _signed_app(stderr)
    origin = {"Origin": ORIGIN_A}
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://site.test") as c:
        admin = await c.get("/plugins", headers=origin | OPERATOR)
        channel = await c.get(CHANNEL_GUARDED, headers=origin | OPERATOR)
        refused = await c.get(GUARDED, headers=origin)
        lookalike = await c.get("/end-userx", headers=origin | OPERATOR)

    assert [r.status_code for r in (admin, channel, refused, lookalike)] == [403, 403, 403, 403]
    for response in (admin, channel, refused, lookalike):
        assert _cors_of(response) == [], response.url


async def test_사이트_둘의_출처가_모두_허용되고_출처와_토큰의_사이트를_묶지_않는다(
    stderr: io.StringIO,
) -> None:
    """허용 출처는 모든 사이트의 것을 합친 하나다(명세가 정했다). preflight 에는 토큰이 없어
    미들웨어가 출처의 사이트를 토큰보다 먼저 가를 수 없기 때문이다. 그래서 사이트 B 의 페이지에서
    사이트 A 의 토큰으로 보낸 요청도 읽힌다 — 둘 다 운영자가 사이트 파일에 올린 사이트라 믿는 범위
    안이다."""
    app = _signed_app(stderr)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://site.test") as c:
        preflights = [
            await c.options(END_USER_GUARDED, headers=_preflight(origin))
            for origin in (ORIGIN_A, ORIGIN_B)
        ]
        crossed = await c.get(
            END_USER_GUARDED, headers={"Origin": ORIGIN_B} | bearer(sign(KEY_A1, _good()))
        )

    assert [(r.status_code, r.headers.get(ALLOW_ORIGIN)) for r in preflights] == [
        (200, ORIGIN_A),
        (200, ORIGIN_B),
    ]
    assert crossed.status_code == 404
    assert crossed.headers[ALLOW_ORIGIN] == ORIGIN_B


async def test_사이트_파일이_없으면_허용_출처가_비어_어느_출처에도_붙지_않고_preflight_는_400이다(
    client: AsyncClient,
) -> None:
    """사이트 파일을 주지 않은 배치(스토리 41). 최종 사용자 경로는 서되 받아들일 사이트도 출처도
    없다."""
    preflight = await client.options(END_USER_GUARDED, headers=_preflight(ORIGIN_A))
    simple = await client.get(END_USER_GUARDED, headers={"Origin": ORIGIN_A})

    assert (preflight.status_code, preflight.text) == (400, "Disallowed CORS origin")
    assert simple.status_code == 401
    assert ALLOW_ORIGIN not in preflight.headers
    assert ALLOW_ORIGIN not in simple.headers


async def test_최종_사용자_면의_예기치_않은_500도_봉투이고_CORS_헤더와_추적_식별자를_든다(
    stderr: io.StringIO,
) -> None:
    """핸들러가 놓친 예외를 봉투로 바꾸는 자리가 CORS 안쪽이라 페이지가 그 500 의 봉투를 읽는다.
    변환이 CORS 바깥에만 있으면 그 500 에는 헤더가 붙지 않는다(`cors_scoped.py` 사례 7 과 대조군).
    원인은 서버 기록에만 간다. 운영자 면의 같은 500 은 "예기치 않은 실패도 봉투" 테스트가 잰다."""
    app = _signed_app(stderr)
    _route_that_raises(app, f"{END_USER_PREFIX}/oops", RuntimeError("내부 사정이 담긴 문구"))
    headers = {"Origin": ORIGIN_A} | bearer(sign(KEY_A1, _good()))
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://site.test") as c:
        response = await c.get(f"{END_USER_PREFIX}/oops", headers=headers)

    assert response.status_code == 500
    assert response.json()["code"] == "internal_error"
    assert response.json()["message"] == INTERNAL_MESSAGE
    assert response.headers[ALLOW_ORIGIN] == ORIGIN_A
    assert response.headers["vary"] == "Origin"
    assert response.headers["access-control-expose-headers"] == EXPOSED
    assert response.headers[REQUEST_ID_HEADER] == response.json()["request_id"]
    assert "내부 사정이 담긴 문구" not in response.text
    assert "내부 사정이 담긴 문구" in stderr.getvalue()


async def test_CORS_분기는_인증과_같은_경로로_면을_가른다(stderr: io.StringIO) -> None:
    """인증 표와 예외 표와 CORS 분기가 같은 비교(`is_under`)에 같은 경로(`request.url.path`)를
    넣는다. 경로에 퍼센트 인코딩된 `?` 가 들면 ASGI 의 `path` 와 다시 파싱한 URL 의 경로가 갈린다.
    인증은 이 경로를 최종 사용자 면으로 보아 운영자 쿠키를 401 로 막는데, CORS 가 다른 경로를 보면
    그 401 의 봉투를 페이지가 읽지 못한다."""
    app = _signed_app(stderr)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://site.test") as c:
        response = await c.get(f"{END_USER_PREFIX}%3Fx", headers={"Origin": ORIGIN_A} | OPERATOR)

    assert response.status_code == 401
    assert response.headers[ALLOW_ORIGIN] == ORIGIN_A


async def test_에러_응답이_봉투이고_code_가_상태_코드와_짝이다(client: AsyncClient) -> None:
    response = await client.get(GUARDED)
    body = response.json()

    assert set(body) == {"code", "message", "violations", "request_id"}
    assert body["code"] == "unauthorized"
    assert body["message"]
    assert body["violations"] == []


async def test_성공_응답은_봉투가_아니고_추적_식별자가_헤더로_나간다(client: AsyncClient) -> None:
    response = await client.get("/health")

    assert response.headers["X-Request-Id"]
    assert "request_id" not in response.json()


async def test_에러_봉투의_추적_식별자가_헤더와_같은_값이다(client: AsyncClient) -> None:
    response = await client.get(GUARDED)

    assert response.json()["request_id"] == response.headers["X-Request-Id"]


async def test_요청마다_추적_식별자가_다르다(client: AsyncClient) -> None:
    first = (await client.get("/health")).headers["X-Request-Id"]
    second = (await client.get("/health")).headers["X-Request-Id"]

    assert first != second


async def test_에러_하나가_서버_표준_에러에_같은_추적_식별자로_한_줄_남는다(
    client: AsyncClient, stderr: io.StringIO
) -> None:
    """화면에서 본 오류를 서버 기록과 잇는 상관 키다. 감사 로그가 아니다(스토리 31)."""
    response = await client.get(GUARDED)

    lines = stderr.getvalue().splitlines()
    assert len(lines) == 1
    assert response.headers["X-Request-Id"] in lines[0]


async def test_성공한_요청은_서버_표준_에러에_남지_않는다(
    client: AsyncClient, stderr: io.StringIO
) -> None:
    """누가 무엇을 조회했는지는 남기지 않는다. 감사 로그는 비목표다."""
    await client.get("/health")

    assert stderr.getvalue() == ""


async def test_요청이_들고_온_자격이_응답에도_서버_기록에도_나타나지_않는다(
    client: AsyncClient, stderr: io.StringIO
) -> None:
    """원칙 V. 맞는 쿠키도 틀린 쿠키도 틀린 `Authorization` 도 되울리지 않는다."""
    wrong = "secret-looking-value-from-the-wire"
    cookie = _cookie_value(OPERATOR)

    rejected = await client.get(
        GUARDED, headers={"Authorization": f"Bearer {wrong}"} | _cookie_of(wrong)
    )
    accepted = await client.get(GUARDED, headers=OPERATOR)

    assert wrong not in rejected.text
    assert wrong not in stderr.getvalue()
    assert cookie not in accepted.text
    assert cookie not in stderr.getvalue()


async def test_없는_경로는_404이고_code_가_not_found_다(client: AsyncClient) -> None:
    response = await client.get("/nowhere", headers=OPERATOR)

    assert response.status_code == 404
    assert response.json()["code"] == "not_found"


async def test_core_의_구성_오류는_500이고_code_가_internal_error_다(
    app: FastAPI, client: AsyncClient
) -> None:
    """부재가 이미 404 로 갈리므로 PluginError 에 남는 것은 서버 디스크의 문제뿐이다(ADR 0010)."""
    _route_that_raises(app, "/broken", PluginError("매니페스트를 읽을 수 없다: plugin.toml"))

    response = await client.get("/broken", headers=OPERATOR)

    assert response.status_code == 500
    assert response.json()["code"] == "internal_error"
    assert "plugin.toml" in response.json()["message"]


async def test_core_의_부재는_404이고_code_가_not_found_다(
    app: FastAPI, client: AsyncClient
) -> None:
    """요청이 이름을 댄 에이전트나 실행이 없다(ADR 0014). 표가 MRO 로 옮기므로 이 갈래가 기반
    타입의 갈래보다 먼저여야 한다 — 순서가 뒤집히면 이것이 500 이 된다."""
    _route_that_raises(app, "/absent", Absent("에이전트 플러그인이 없다: nope"))

    response = await client.get("/absent", headers=OPERATOR)

    assert response.status_code == 404
    assert response.json()["code"] == "not_found"
    assert "nope" in response.json()["message"]


async def test_core_의_재개_불가는_409이고_code_가_conflict_다(
    app: FastAPI, client: AsyncClient
) -> None:
    """실행은 있는데 지금 상태가 요청과 맞지 않다. 부재도 형식 오류도 아니다(ADR 0010 의
    2026-09-24 이력). 이 갈래도 기반 타입의 갈래보다 먼저여야 한다."""
    _route_that_raises(app, "/done", NotResumable("일시정지 상태가 아니라 재개할 수 없다: run-1"))

    response = await client.get("/done", headers=OPERATOR)

    assert response.status_code == 409
    assert response.json()["code"] == "conflict"
    assert "run-1" in response.json()["message"]


async def test_core_의_꺼짐은_409이고_code_가_conflict_다(
    app: FastAPI, client: AsyncClient
) -> None:
    """대상은 있는데 운영자가 끈 상태라 요청을 허락하지 않는다. 깨진 것이 아니라 500 이 아니고,
    없는 것이 아니라 404 가 아니다(ADR 0017, ADR 0014 의 2026-09-26 이력). 이 갈래도 기반 타입의
    갈래보다 먼저여야 한다 — 뒤집히면 500 이 된다. 던지는 쪽은 core 의 준비 단계이고 그 순서는
    `tests/core/test_run.py` 가 잰다. 여기서는 표만 잰다."""
    _route_that_raises(app, "/off", Disabled("꺼진 플러그인이다: agent calc"))

    response = await client.get("/off", headers=OPERATOR)

    assert response.status_code == 409
    assert response.json()["code"] == "conflict"
    assert "calc" in response.json()["message"]


async def test_예기치_않은_실패도_봉투이고_내부_문구를_밖으로_내지_않는다(
    app: FastAPI, client: AsyncClient, stderr: io.StringIO
) -> None:
    """운영자는 서버 기록에서 원인을 찾고 클라이언트는 상관 키만 받는다."""
    _route_that_raises(app, "/oops", RuntimeError("내부 사정이 담긴 문구"))

    response = await client.get("/oops", headers=OPERATOR)

    assert response.status_code == 500
    assert response.json()["code"] == "internal_error"
    assert "내부 사정이 담긴 문구" not in response.text
    assert "내부 사정이 담긴 문구" in stderr.getvalue()
    assert response.headers["X-Request-Id"] == response.json()["request_id"]


async def test_질의_형식_오류는_422이고_violations_가_점으로_이은_경로를_든다(
    app: FastAPI, client: AsyncClient
) -> None:
    """422 는 FastAPI 가 내고 봉투만 우리 것이다. 진짜 라우트의 질의 검증은 `/traces` 쪽이 잰다."""

    @app.get("/paged")
    def _paged(limit: int = 1) -> Health:  # pragma: no cover - 검증에서 끝나 몸통에 닿지 않는다
        return Health(status="ok")

    response = await client.get("/paged?limit=not-a-number", headers=OPERATOR)

    assert response.status_code == 422
    body = response.json()
    assert body["code"] == "invalid_request"
    assert [violation["field"] for violation in body["violations"]] == ["query.limit"]
    assert body["violations"][0]["message"]


def test_스키마에_이름_있는_타입이_나온다(app: FastAPI) -> None:
    """생성 클라이언트의 타입 이름이 익명 구조체가 되지 않는다(스토리 28)."""
    components = app.openapi().get("components", {})
    schemas = components.get("schemas", {})

    assert {"Health", "ErrorEnvelope", "Violation"} <= set(schemas)


def test_에러_봉투의_code_어휘가_상태_코드와_1대1인_일곱이다(app: FastAPI) -> None:
    """어휘가 openapi.json 에 박힌다. 슬라이스 3 이 에러 처리를 한 곳에서 받는 근거다. conflict 는
    대상이 있지만 그 상태나 주체가 요청을 허락하지 않는 409 이고, 표가 재개 불가와 꺼짐과 다른
    주체와 이어 갈 수 없음을 거기로 옮긴다(ADR 0010 의 2026-09-24·2026-09-26 이력, ADR 0022). 관리
    라우트는 내지 않는다. 여섯째인 too_many_requests 는 요청하는 쪽의 상한에 걸린 429 다(ADR 0023,
    ADR 0010 의 2026-10-03 이력). 일곱째인 forbidden 은 요청 출처 검사의 403 이다(ADR 0062)."""
    schemas = app.openapi().get("components", {}).get("schemas", {})

    assert set(schemas["ErrorCode"]["enum"]) == {
        "unauthorized",
        "forbidden",
        "invalid_request",
        "not_found",
        "conflict",
        "too_many_requests",
        "internal_error",
    }


async def test_429_는_계열로_접히지_않고_too_many_requests_다(
    app: FastAPI, client: AsyncClient
) -> None:
    """어휘 테스트는 enum 의 집합만 본다. 상태 코드→어휘 표에 429 가 없으면 4xx 계열로 접혀
    `invalid_request` 가 되고 그 테스트는 초록이다(end-user-channel 명세 검토). 진짜 라우트가 내는
    429 의 어휘는 `tests/channel/http/test_end_user.py` 의 상한 절이 다시 잰다."""
    _route_that_raises(app, "/busy", StarletteHTTPException(status_code=429, detail="바쁘다"))

    response = await client.get("/busy", headers=OPERATOR)

    assert response.status_code == 429
    assert response.json()["code"] == "too_many_requests"


async def test_상한_초과는_429와_Retry_After_이고_범위는_서버_기록에만_있다(
    app: FastAPI, client: AsyncClient, stderr: io.StringIO
) -> None:
    """예외 타입은 공용 층이 소유하고 채널이 던진다(end-user-channel 티켓 02). 라우트가 상태 코드를
    정하지 않고 표의 갈래 하나가 429 와 헤더로 옮긴다. 봉투는 어느 상한인지만 말하고 주체별인지
    사이트별인지 전역인지는 말하지 않는다 — 사이트 전체가 바쁘다는 것을 한 사용자에게 말할 이유가
    없다. 운영자는 서버 기록에서 어느 사이트가 어느 범위의 상한에 걸렸는지 본다(스토리 53)."""
    detail = "사이트 https://shop.example — 사이트별 시간당 실행 수 상한 1000"
    exceeded = LimitExceeded(detail, limit=LimitKind.HOURLY_RUNS, retry_after_seconds=42)
    _route_that_raises(app, "/busy", exceeded)

    response = await client.get("/busy", headers=OPERATOR)

    assert response.status_code == 429
    assert response.headers["Retry-After"] == "42"
    assert response.json()["code"] == "too_many_requests"
    assert response.json()["message"] == "시간당 실행 수의 상한을 넘었다"
    assert response.json()["limit"] == "hourly_runs"
    assert "사이트별" not in response.text
    assert "shop.example" not in response.text
    assert f"status=429 LimitExceeded: {detail}" in stderr.getvalue()


@pytest.mark.parametrize(
    ("limit", "message"),
    [
        (LimitKind.CONCURRENT_RUNS, "동시 실행 수의 상한을 넘었다"),
        (LimitKind.HOURLY_RUNS, "시간당 실행 수의 상한을 넘었다"),
        (LimitKind.SUBSCRIPTIONS, "구독 수의 상한을 넘었다"),
    ],
)
def test_상한의_문구는_세_가지이고_범위를_들지_않는다(limit: LimitKind, message: str) -> None:
    """어느 상한인지는 셋으로 갈린다. 운영자 면이든 최종 사용자 면이든 같은 429 다."""
    exceeded = LimitExceeded("기록", limit=limit, retry_after_seconds=5)

    for surface in Surface:
        failure = failure_for(exceeded, surface)

        assert (failure.status, failure.message, failure.limit) == (429, message, limit)
        assert failure.headers == {"Retry-After": "5"}


def test_관리_라우터가_도구_포트도_모델_포트도_받지_않고_확인_함수_묶음_둘만_받는다() -> None:
    """조회가 MCP 서버를 띄우는 것이 구조적으로 불가능하다(스토리 7). 앱은 채널을 위해 도구 포트를
    받지만 그 성질을 지키던 것은 관리 라우터의 시그니처다(ADR 0010 의 2026-09-24 이력). 접속
    확인이 붙은 뒤에도 같다 — 라우터는 포트가 아니라 확인 함수를 담은 묶음 둘만 받으므로
    `connect` 를 부를 길이 없다(ADR 0067)."""
    parameters = inspect.signature(admin_http.admin_router).parameters
    hints = get_type_hints(admin_http.admin_router)

    assert "tools" not in parameters
    assert "models" not in parameters
    assert ToolSource not in hints.values()
    assert ModelSource not in hints.values()
    assert hints["automatic"] is AutomaticChecks
    assert hints["launching"] is LaunchingChecks


def test_모듈_수준_전역_앱이_없다() -> None:
    """전역 앱은 import 시점에 경로를 고정해 테스트가 진짜 파일시스템을 쓰게 만든다(ADR 0010)."""
    assert "app" not in vars(server_module)


# 플러그인 — 등록된 것을 한 곳에서 본다(티켓 04)


async def test_플러그인_목록이_종류들을_한_평평한_목록으로_주고_항목마다_종류를_든다(
    client: AsyncClient,
) -> None:
    """클라이언트가 종류로 가른다. 종류마다 경로가 갈리면 PRD 의 "한 곳"이 아니다(스토리 2)."""
    response = await client.get("/plugins", headers=OPERATOR)

    assert response.status_code == 200
    rows = response.json()
    assert [(row["kind"], row["name"]) for row in rows] == [
        ("agent", "broken"),
        ("agent", "calc"),
        ("mcp", "everything"),
        ("skill", "summarize"),
        ("model", "sonnet"),
    ]


async def test_행의_겉은_종류_이름_켜짐이고_읽히는_행은_매니페스트를_표지_행은_이유를_든다(
    client: AsyncClient,
) -> None:
    """읽히든 안 읽히든 모든 행에 스위치를 그릴 수 있다(스토리 56). 켜짐은 매니페스트 안이 아니라
    행의 겉에 있어 `plugin.toml` 에 적으면 된다고 믿게 하지 않는다(스토리 10, ADR 0017)."""
    rows = (await client.get("/plugins", headers=OPERATOR)).json()

    shapes = {frozenset(row) for row in rows}
    assert shapes == {
        frozenset({"kind", "name", "enabled", "manifest"}),
        frozenset({"kind", "name", "enabled", "reason"}),
    }
    assert all("enabled" not in row["manifest"] for row in rows if "manifest" in row)


async def test_목록의_행이_매니페스트를_통째로_담아_승인_대상_도구가_보인다(
    client: AsyncClient,
) -> None:
    """가드레일의 범위를 코드를 읽지 않고 안다(스토리 3). interrupts 가 필드로 닫은 것을 읽는
    면이다. 매니페스트는 sdk 의 것 그대로다(ADR 0010 의 2026-09-23·2026-09-26 이력)."""
    rows = (await client.get("/plugins", headers=OPERATOR)).json()

    calc = next(row for row in rows if row["name"] == "calc")
    assert calc["manifest"] == CALC.model_dump(mode="json")
    assert calc["manifest"]["requires_approval"] == ["add"]


async def test_모델_행은_제공사_모델_id_파라미터를_매니페스트에_싣는다(
    client: AsyncClient,
) -> None:
    """모델 상세는 이 매니페스트 JSON 그대로 그린다(스토리 12). 다른 종류의 행은 같은 다섯 칸이
    `null` 로 실린다 — 늘 실리는 칸이 required 인 계약이다(ADR 0010 의 2026-09-23 이력)."""
    rows = (await client.get("/plugins", headers=OPERATOR)).json()

    sonnet = next(row for row in rows if row["name"] == "sonnet")["manifest"]
    assert sonnet["provider"] == "anthropic"
    assert sonnet["model_id"] == "claude-sonnet-5-5"
    assert sonnet["max_tokens"] == 4096
    assert sonnet["temperature"] == 0.5
    assert sonnet["model"] is None
    calc = next(row for row in rows if row["name"] == "calc")["manifest"]
    assert [calc[field] for field in ("provider", "model_id", "max_tokens", "temperature")] == [
        None,
        None,
        None,
        None,
    ]


async def test_에이전트_행의_매니페스트는_고른_모델을_싣고_안_고른_에이전트는_없음이다(
    stderr: io.StringIO,
) -> None:
    plugins = FakePlugins(rows=(CALC, PICKY, SONNET))
    transport = ASGITransport(app=_admin_app(plugins=plugins, trace=FakeTrace(), stderr=stderr))

    async with AsyncClient(transport=transport, base_url="http://admin.test") as client:
        rows = (await client.get("/plugins", headers=OPERATOR)).json()
        single = await client.get("/plugins/agent/picky", headers=OPERATOR)

    picky = next(row for row in rows if row["name"] == "picky")["manifest"]
    calc = next(row for row in rows if row["name"] == "calc")["manifest"]
    assert picky["model"] == "sonnet"
    assert calc["model"] is None
    assert single.json()["manifest"]["model"] == "sonnet"


async def test_mcp_매니페스트의_command_와_args_도_가리지_않고_내보낸다(
    client: AsyncClient,
) -> None:
    """가리지 않는 것이 결정이고 경계는 인증이다(ADR 0009 의 2026-09-22 이력, 네 번째 열린 문제).

    MCP 구성을 디버깅하는 사람이 정확히 이 둘을 봐야 한다. 가리는 날에는 이 테스트가 먼저 바뀐다.
    """
    rows = (await client.get("/plugins", headers=OPERATOR)).json()

    everything = next(row for row in rows if row["name"] == "everything")
    assert everything["manifest"]["server"]["transport"] == "stdio"
    assert everything["manifest"]["server"]["command"] == "npx"
    assert everything["manifest"]["server"]["args"] == [
        "-y",
        "@modelcontextprotocol/server-everything",
    ]


async def test_http_모양의_mcp_매니페스트는_파일에_적은_글자_그대로_내보낸다(
    tmp_path: Path, stderr: io.StringIO, traces: FakeTrace
) -> None:
    """스토리 14. 파일을 읽는 어댑터를 지나 관리 API 응답까지 간다. `url` 은 대문자가 든 호스트와 빈
    경로로 적어, `AnyHttpUrl` 처럼 `/` 를 붙이고 호스트를 소문자로 바꾸는 정규화가 끼면 빨개진다
    (ADR 0049 결정 "주소"). 헤더는 값이 아니라 환경 변수의 이름만 실린다."""
    directory = tmp_path / "mcp" / "doc-search"
    directory.mkdir(parents=True)
    (directory / "plugin.toml").write_text(
        'schema_version = "1"\nkind = "mcp"\nname = "doc-search"\nversion = "0.1.0"\n\n'
        '[server]\ntransport = "http"\nurl = "http://Rag-Engine:8000"\n\n'
        '[server.headers]\nAuthorization = "DOC_SEARCH_TOKEN"\n',
        encoding="utf-8",
    )
    plugins: PluginSource = FilesystemPlugins(tmp_path)
    transport = ASGITransport(app=_admin_app(plugins=plugins, trace=traces, stderr=stderr))

    async with AsyncClient(transport=transport, base_url="http://admin.test") as client:
        single = await client.get("/plugins/mcp/doc-search", headers=OPERATOR)
        listed = (await client.get("/plugins", headers=OPERATOR)).json()

    expected = {
        "transport": "http",
        "url": "http://Rag-Engine:8000",
        "headers": {"Authorization": "DOC_SEARCH_TOKEN"},
        "secret_args": {},
    }
    assert single.json()["manifest"]["server"] == expected
    assert [row["manifest"]["server"] for row in listed] == [expected]


async def test_openai_compatible_모델의_주소와_키_변수는_파일에_적은_글자_그대로_내보낸다(
    tmp_path: Path, stderr: io.StringIO, traces: FakeTrace
) -> None:
    """스토리 14. 파일을 읽는 어댑터를 지나 관리 API 응답까지 간다. `base_url` 은 대문자가 든
    호스트와 끝의 `/` 로 적어, `AnyHttpUrl` 처럼 호스트를 소문자로 바꾸는 정규화가 끼면 빨개진다.
    키는 값이 아니라 환경 변수의 이름만 실린다. `anthropic` 모델의 응답에는 두 칸이 `null` 이다."""
    directory = tmp_path / "models" / "ax-4-light"
    directory.mkdir(parents=True)
    (directory / "plugin.toml").write_text(
        'schema_version = "1"\nkind = "model"\nname = "ax-4-light"\nversion = "0.1.0"\n'
        'provider = "openai-compatible"\nmodel_id = "skt/A.X-4.0-Light"\n'
        'base_url = "http://Model-Server:8000/v1/"\napi_key_env = "MODEL_SERVER_API_KEY"\n',
        encoding="utf-8",
    )
    claude = tmp_path / "models" / "claude"
    claude.mkdir(parents=True)
    (claude / "plugin.toml").write_text(
        'schema_version = "1"\nkind = "model"\nname = "claude"\nversion = "0.1.0"\n'
        'provider = "anthropic"\nmodel_id = "claude-opus-5"\n',
        encoding="utf-8",
    )
    plugins: PluginSource = FilesystemPlugins(tmp_path)
    transport = ASGITransport(app=_admin_app(plugins=plugins, trace=traces, stderr=stderr))

    async with AsyncClient(transport=transport, base_url="http://admin.test") as client:
        single = (await client.get("/plugins/model/ax-4-light", headers=OPERATOR)).json()
        listed = (await client.get("/plugins", headers=OPERATOR)).json()

    manifest = single["manifest"]
    assert manifest["provider"] == "openai-compatible"
    assert manifest["base_url"] == "http://Model-Server:8000/v1/"
    assert manifest["api_key_env"] == "MODEL_SERVER_API_KEY"
    by_name = {row["name"]: row["manifest"] for row in listed}
    assert by_name["ax-4-light"] == manifest
    assert (by_name["claude"]["base_url"], by_name["claude"]["api_key_env"]) == (None, None)


async def test_읽을_수_없는_매니페스트가_있어도_나머지가_오고_그것은_켜짐과_이유를_든_표지다(
    client: AsyncClient,
) -> None:
    """조용히 빠지면 등록했다고 믿는 것과 실제가 어긋나고, 전체가 실패하면 무엇이 살아 있는지조차
    모른다(스토리 5·6). 표지에도 켜짐이 있어 깨진 것을 끈 채로 고치고 있는지 안다(스토리 8)."""
    response = await client.get("/plugins", headers=OPERATOR)

    assert response.status_code == 200
    rows = response.json()
    assert {
        "kind": "agent",
        "name": "broken",
        "enabled": True,
        "reason": "매니페스트를 읽을 수 없다: plugins/agents/broken/plugin.toml",
    } in rows
    assert {row["name"] for row in rows} == {"broken", "calc", "everything", "summarize", "sonnet"}


async def test_꺼진_것은_목록에서_enabled_가_거짓이고_표지_행도_꺼질_수_있다(
    client: AsyncClient, plugins: FakePlugins
) -> None:
    """무엇이 꺼져 있는지 한 곳에서 본다(스토리 7·8). 켜짐은 매니페스트가 아니라 운영자 파일에서
    온다."""
    plugins.disabled = frozenset({EVERYTHING_KEY, BROKEN_KEY})

    rows = (await client.get("/plugins", headers=OPERATOR)).json()

    assert {row["name"]: row["enabled"] for row in rows} == {
        "broken": False,
        "calc": True,
        "everything": False,
        "summarize": True,
        "sonnet": True,
    }


async def test_이름이_패턴을_어긴_표지_행은_언제나_켜짐이다(
    stderr: io.StringIO,
) -> None:
    """그런 이름은 운영자 파일에 들 수 없다 — 들면 파일이 손상이다. 꺼진 집합에 같은 문자열이 있어도
    유효한 이름의 타입으로 감싸 견주지 않는다."""
    odd = UnreadableManifest(
        kind=PluginKind.AGENT,
        name="MyAgent",
        reason="디렉터리 이름이 플러그인 이름의 패턴을 어긴다",
    )
    plugins = FakePlugins(rows=(odd, CALC), disabled={CALC_KEY})
    transport = ASGITransport(app=_admin_app(plugins=plugins, trace=FakeTrace(), stderr=stderr))

    async with AsyncClient(transport=transport, base_url="http://admin.test") as client:
        rows = (await client.get("/plugins", headers=OPERATOR)).json()

    assert {row["name"]: row["enabled"] for row in rows} == {"MyAgent": True, "calc": False}


async def test_꺼진_집합은_목록_요청_하나에_한_번_읽는다(
    client: AsyncClient, plugins: FakePlugins
) -> None:
    """행마다 파일을 다시 읽지 않는다(ADR 0012 의 2026-09-26 이력)."""
    await client.get("/plugins", headers=OPERATOR)

    assert plugins.disabled_reads == 1


async def test_운영자_파일이_깨지면_목록_전체가_500_봉투다(stderr: io.StringIO) -> None:
    """매니페스트 하나가 깨졌을 때 그 행만 표지가 되는 것과 다르다. 행마다 "알 수 없음"을 실으면
    행의 타입이 약해진다(ADR 0017). 메시지가 파일 경로를 든다(스토리 21)."""
    plugins = FakePlugins(rows=(CALC,), corrupt="운영자 파일이 깨졌다: plugins/disabled.toml")
    transport = ASGITransport(app=_admin_app(plugins=plugins, trace=FakeTrace(), stderr=stderr))

    async with AsyncClient(transport=transport, base_url="http://admin.test") as client:
        response = await client.get("/plugins", headers=OPERATOR)

    assert response.status_code == 500
    assert response.json()["code"] == "internal_error"
    assert "plugins/disabled.toml" in response.json()["message"]


async def test_플러그인_하나를_물으면_켜짐과_매니페스트를_통째로_든_행을_돌려준다(
    client: AsyncClient,
) -> None:
    """목록이 말해 주지 않는 세부를 확인하고(스토리 4), 목록을 다 받지 않고 켜짐 하나를 본다
    (스토리 9)."""
    calc = await client.get("/plugins/agent/calc", headers=OPERATOR)
    everything = await client.get("/plugins/mcp/everything", headers=OPERATOR)

    assert calc.status_code == 200
    assert calc.json() == {
        "kind": "agent",
        "name": "calc",
        "enabled": True,
        "manifest": CALC.model_dump(mode="json"),
    }
    assert everything.json()["enabled"] is False


async def test_단건_조회의_판정_순서는_부재_깨진_매니페스트_운영자_파일의_손상이다(
    stderr: io.StringIO,
) -> None:
    """운영자 파일이 깨졌어도 없는 이름은 404 다(ADR 0017 의 2026-09-27 둘째 이력). 깨진
    매니페스트는 운영자 파일보다 먼저 500 이라 메시지가 매니페스트를 가리킨다."""
    operator_file = "운영자 파일이 깨졌다: plugins/disabled.toml"
    plugins = FakePlugins(rows=(BROKEN, CALC), corrupt=operator_file)
    transport = ASGITransport(app=_admin_app(plugins=plugins, trace=FakeTrace(), stderr=stderr))

    async with AsyncClient(transport=transport, base_url="http://admin.test") as client:
        absent = await client.get("/plugins/agent/nothing", headers=OPERATOR)
        broken = await client.get("/plugins/agent/broken", headers=OPERATOR)
        present = await client.get("/plugins/agent/calc", headers=OPERATOR)

    assert absent.status_code == 404
    assert broken.status_code == 500
    assert "plugins/agents/broken/plugin.toml" in broken.json()["message"]
    assert "disabled.toml" not in broken.json()["message"]
    assert present.status_code == 500
    assert "plugins/disabled.toml" in present.json()["message"]


async def test_없는_플러그인은_404이고_code_가_not_found_다(client: AsyncClient) -> None:
    """내 오타와 서버의 문제가 갈린다(스토리 18). 같은 이름이라도 종류가 다르면 없는 것이다."""
    for path in ("/plugins/agent/nothing", "/plugins/mcp/calc"):
        response = await client.get(path, headers=OPERATOR)

        assert response.status_code == 404, path
        assert response.json()["code"] == "not_found", path


async def test_읽을_수_없는_매니페스트는_목록에서는_표지이고_단건으로는_500이다(
    client: AsyncClient,
) -> None:
    """비대칭이 의도다(ADR 0012 의 2026-09-22 이력). 목록은 "무엇이 있나"라서 하나가 깨져도 나머지가
    답이고, 단건은 그 파일 하나를 달라는 것이라 실패가 곧 답이다. 4xx 면 운영자가 잘못 요청했다고
    믿고 깨진 파일을 못 찾는다(스토리 19)."""
    rows = (await client.get("/plugins", headers=OPERATOR)).json()
    single = await client.get("/plugins/agent/broken", headers=OPERATOR)

    assert any(row["name"] == "broken" and "reason" in row for row in rows)
    assert single.status_code == 500
    assert single.json()["code"] == "internal_error"
    assert "plugins/agents/broken/plugin.toml" in single.json()["message"]


async def test_공통_넷만_적은_모델_파일은_목록에서_그_행만_표지이고_단건으로는_500이다(
    stderr: io.StringIO,
) -> None:
    """모델 종류도 에이전트와 같은 비대칭이다. 목록 전체가 500 이 되지 않고, 새 칸을 단 정상 모델
    행은 그대로 읽힌다."""
    plugins = FakePlugins(rows=(CALC, OLD_MODEL, SONNET))
    transport = ASGITransport(app=_admin_app(plugins=plugins, trace=FakeTrace(), stderr=stderr))

    async with AsyncClient(transport=transport, base_url="http://admin.test") as client:
        listing = await client.get("/plugins", headers=OPERATOR)
        single = await client.get("/plugins/model/old", headers=OPERATOR)

    rows = listing.json()
    assert listing.status_code == 200
    old = next(row for row in rows if row["name"] == "old")
    assert "provider가 필요하다" in old["reason"]
    assert "manifest" not in old
    sonnet = next(row for row in rows if row["name"] == "sonnet")
    assert sonnet["manifest"]["provider"] == "anthropic"
    assert single.status_code == 500
    assert single.json()["code"] == "internal_error"
    assert "plugins/models/old/plugin.toml" in single.json()["message"]


async def test_skills를_적은_에이전트는_목록과_단건이_적은_순서대로_싣고_안_적으면_빈_목록이다(
    stderr: io.StringIO,
) -> None:
    """관리 API 의 매니페스트 응답에 `skills` 가 늘 실린다. 읽는 단계의 거부(패턴, 중복, 다른
    종류)는 어댑터가 목록의 표지와 단건 500 으로 옮긴다(`tests/adapters/test_filesystem.py`)."""
    picky = parse_manifest(
        """
schema_version = "1"
kind = "agent"
name = "picky"
version = "0.1.0"
entrypoint = "agent:Picky"
skills = ["zeta-skill", "alpha-skill"]
"""
    )
    plugins = FakePlugins(rows=(CALC, picky))
    transport = ASGITransport(app=_admin_app(plugins=plugins, trace=FakeTrace(), stderr=stderr))

    async with AsyncClient(transport=transport, base_url="http://admin.test") as client:
        rows = (await client.get("/plugins", headers=OPERATOR)).json()
        single = (await client.get("/plugins/agent/picky", headers=OPERATOR)).json()

    by_name = {row["name"]: row["manifest"]["skills"] for row in rows}
    assert by_name == {"calc": [], "picky": ["zeta-skill", "alpha-skill"]}
    assert single["manifest"]["skills"] == ["zeta-skill", "alpha-skill"]


async def test_skills가_패턴을_어긴_에이전트는_목록에서_그_행만_표지이고_단건으로는_500이다(
    stderr: io.StringIO,
) -> None:
    """읽는 단계의 거부가 어댑터에서 표지가 되어 오는 모양(`reason` 에 거부 까닭)을 서버가 그대로
    낸다. 목록 전체가 500 이 되지 않고 읽히는 행은 그대로 온다."""
    skewed = UnreadableManifest(
        kind=PluginKind.AGENT,
        name="skewed",
        reason=(
            "매니페스트를 읽을 수 없다: plugins/agents/skewed/plugin.toml: "
            "string_pattern_mismatch (skills.0): 이름 패턴을 어긴다"
        ),
    )
    plugins = FakePlugins(rows=(CALC, skewed))
    transport = ASGITransport(app=_admin_app(plugins=plugins, trace=FakeTrace(), stderr=stderr))

    async with AsyncClient(transport=transport, base_url="http://admin.test") as client:
        listing = await client.get("/plugins", headers=OPERATOR)
        single = await client.get("/plugins/agent/skewed", headers=OPERATOR)

    rows = listing.json()
    assert listing.status_code == 200
    marker = next(row for row in rows if row["name"] == "skewed")
    assert "string_pattern_mismatch" in marker["reason"]
    assert "manifest" not in marker
    assert next(row for row in rows if row["name"] == "calc")["manifest"]["skills"] == []
    assert single.status_code == 500
    assert single.json()["code"] == "internal_error"
    assert "plugins/agents/skewed/plugin.toml" in single.json()["message"]


async def test_없는_종류는_422이고_포트가_불리지_않는다(
    client: AsyncClient, plugins: FakePlugins
) -> None:
    """없는 종류는 부재가 아니라 형식 오류다. 404 면 그런 종류가 있는데 비었다고 읽힌다."""
    response = await client.get("/plugins/agents/calc", headers=OPERATOR)

    assert response.status_code == 422
    assert [violation["field"] for violation in response.json()["violations"]] == ["path.kind"]
    assert plugins.calls == 0


# 루트를 벗어나려는 이름들. 경로 조각이 `plugins/{kind}/{name}/plugin.toml` 로 그대로 조립되므로
# 하나라도 포트에 닿으면 루트 밖을 읽는다. 퍼센트 인코딩으로 적는 이유는 httpx 가 맨 `..` 조각을
# 보내기 전에 정규화해 지워 버리기 때문이다 — 그러면 요청이 `/plugins` 로 가서 이 단언이 엉뚱한
# 이유로 통과한다. 서버는 이것들을 디코딩된 채로 받는다(`%2F` 는 `/` 가 된다).
ESCAPING_NAMES = (
    "%2E%2E",  # ..
    "..%2F..%2Fetc",  # ../../etc
    "..%5C..%5Csecret",  # ..\..\secret — 윈도가 주 환경이라 역슬래시도 구분자다
    "%2Fetc%2Fpasswd",  # /etc/passwd — pathlib 의 / 는 오른쪽이 절대 경로면 왼쪽을 버린다
    "C:%5CWindows",  # C:\Windows
    "C:%2FWindows",  # C:/Windows
)


async def test_루트를_벗어나려는_이름은_422이고_포트가_아예_불리지_않는다(
    client: AsyncClient, plugins: FakePlugins
) -> None:
    """검증이 파일시스템에 닿기 전에 끝난다(스토리 43). 404 와 500 이 갈리는 것 자체가 임의 경로의
    파일 존재를 알려 주는 오라클이라, 포트가 한 번이라도 불리면 그 오라클이 열린다."""
    for name in ESCAPING_NAMES:
        response = await client.get(f"/plugins/agent/{name}", headers=OPERATOR)

        assert response.status_code == 422, name
        fields = [violation["field"] for violation in response.json()["violations"]]
        assert fields == ["path.name"], name
    assert plugins.calls == 0


async def test_개행이_섞인_이름도_422이고_포트가_불리지_않는다(
    client: AsyncClient, plugins: FakePlugins
) -> None:
    """형식 위반은 자리가 어디든 422 다. 라우팅 정규식이 파이썬 `re` 라서 `.` 은 개행을 넘지 못하고
    `$` 는 마지막 개행 앞에서도 맞는다. 그 규칙대로면 가운데 개행은 라우트가 안 맞아 404 가 되고
    꼬리 개행은 떼어져 `calc` 로 읽힌다. 둘 다 내 오타와 서버의 문제를 가르는 표를 어긴다."""
    for name in ("calc%0A", "%0Acalc", "calc%0Ax"):
        response = await client.get(f"/plugins/agent/{name}", headers=OPERATOR)

        assert response.status_code == 422, name
    assert plugins.calls == 0


def test_경로에_거는_이름_패턴이_sdk_가_매니페스트에_거는_그것이고_계약에_박힌다(
    app: FastAPI,
) -> None:
    """새 규칙이 아니라 있는 계약을 조회 쪽에도 거는 것이다."""
    parameters = app.openapi()["paths"]["/plugins/{kind}/{name}"]["get"]["parameters"]
    name = next(parameter for parameter in parameters if parameter["name"] == "name")

    assert name["schema"]["pattern"] == PLUGIN_NAME_PATTERN


def test_문서화된_에러_응답이_전부_봉투이고_내는_에러를_빠뜨리지_않는다(app: FastAPI) -> None:
    """라우트를 더하며 적는 것을 잊으면 이 테스트가 깨진다. 401 은 미들웨어가 내는 것이라
    프레임워크가 적어 주지 않고, FastAPI 가 파라미터 있는 라우트에 붙이는 제 422 모양은 우리 봉투가
    아니라 그대로 두면 계약이 거짓말을 한다. 429 는 상한의 종류를 더 든 봉투이고 그것을 적는 것은
    최종 사용자 면의 경로뿐이다(ADR 0023 의 2026-10-23 이력)."""
    document = app.openapi()
    envelope = {"$ref": "#/components/schemas/ErrorEnvelope"}
    limited = {"$ref": "#/components/schemas/LimitEnvelope"}
    refusing: list[str] = []

    for path, operations in document["paths"].items():
        for method, operation in operations.items():
            where = f"{method} {path}"
            responses = operation["responses"]
            errors = {status for status in responses if not status.startswith("2")}
            assert "500" in errors, where
            if path not in PUBLIC_PATHS:
                assert "401" in errors, where
            if operation.get("parameters"):
                assert "422" in errors, where
            if "429" in errors:
                refusing.append(path)
            for status in errors:
                content = responses[status]["content"]
                expected = limited if status == "429" else envelope
                assert content == {"application/json": {"schema": expected}}, (where, status)
    assert len(refusing) == 4
    assert all(path.startswith(f"{END_USER_PREFIX}/") for path in refusing), refusing
    assert "404" in document["paths"]["/plugins/{kind}/{name}"]["get"]["responses"]
    assert "404" in document["paths"]["/plugins/{kind}/{name}/enabled"]["put"]["responses"]
    assert "404" in document["paths"]["/traces/{run_id}"]["get"]["responses"]
    assert "HTTPValidationError" not in document["components"]["schemas"]


def test_표지_행의_HTTP_모양이_core_의_표지에_켜짐을_더한_것이다() -> None:
    """관리 쪽 행이 core 의 표지를 옮긴 것이라 필드 목록이 두 곳이다. core 에 필드가 늘면 여기가
    빨개져 관리 쪽이 조용히 뒤처지지 않는다. 더한 하나가 켜짐이고 그것은 표지가 아니라 행의
    것이다(ADR 0010 의 2026-09-26 이력). 읽히는 행은 매니페스트를 통째로 담아 별도 타입이 없다."""
    assert set(admin_http.PluginPlaceholder.model_fields) == {
        field.name for field in dataclasses.fields(UnreadableManifest)
    } | {"enabled"}
    assert set(admin_http.Plugin.model_fields) == {"kind", "name", "enabled", "manifest"}


def test_늘_실리는_매니페스트_필드와_행의_필드는_계약에서도_required_다(app: FastAPI) -> None:
    """서버는 필드를 언제나 전부 싣는다. 기본값 있는 필드가 required 에서 빠지면 생성 클라이언트가
    `requires_approval` 을 선택 필드로 받는다. 행 둘은 기본값이 없어 전부 required 이고, 그래서
    `manifest` 와 `reason` 으로 갈린다(스토리 57)."""
    schemas = app.openapi()["components"]["schemas"]

    assert set(schemas["PluginManifest"]["required"]) == set(PluginManifest.model_fields)
    assert set(schemas["StdioServer"]["required"]) == set(StdioServer.model_fields)
    assert set(schemas["HttpServer"]["required"]) == set(HttpServer.model_fields)
    assert "McpServer" not in schemas
    assert set(schemas["Plugin"]["required"]) == {"kind", "name", "enabled", "manifest"}
    assert set(schemas["PluginPlaceholder"]["required"]) == {"kind", "name", "enabled", "reason"}
    assert schemas["Plugin"]["additionalProperties"] is False
    assert schemas["PluginPlaceholder"]["additionalProperties"] is False


def test_플러그인_목록의_행_타입이_이름_있는_스키마다(app: FastAPI) -> None:
    """생성 클라이언트가 익명 유니온 대신 이름 있는 타입을 받는다(스토리 28·57). 단건도 같은
    행이다."""
    document = app.openapi()
    schemas = document["components"]["schemas"]
    ok = document["paths"]["/plugins"]["get"]["responses"]["200"]
    items = ok["content"]["application/json"]["schema"]["items"]
    single = document["paths"]["/plugins/{kind}/{name}"]["get"]["responses"]["200"]

    assert items == {"$ref": "#/components/schemas/PluginRow"}
    assert schemas["PluginRow"] == {
        "anyOf": [
            {"$ref": "#/components/schemas/Plugin"},
            {"$ref": "#/components/schemas/PluginPlaceholder"},
        ]
    }
    assert single["content"]["application/json"]["schema"] == {
        "$ref": "#/components/schemas/Plugin"
    }
    assert schemas["Plugin"]["properties"]["manifest"] == {
        "$ref": "#/components/schemas/PluginManifest"
    }


def test_읽히는_행의_이름은_sdk_의_패턴을_계약에_싣고_표지_행의_이름은_싣지_않는다(
    app: FastAPI,
) -> None:
    """목록에서 얻은 이름을 켜고 끄는 경로에 그대로 넘길 수 있다. 표지는 패턴을 어긴 디렉터리
    이름일 수 있어 `str` 그대로다(`.claude/rules/core.md`)."""
    schemas = app.openapi()["components"]["schemas"]

    assert schemas["Plugin"]["properties"]["name"]["pattern"] == PLUGIN_NAME_PATTERN
    assert "pattern" not in schemas["PluginPlaceholder"]["properties"]["name"]


# 켜고 끄기 — 관리의 첫 쓰기 경로(plugin-toggle 티켓 01, ADR 0010 의 2026-09-26 이력)

ENABLED_PATH = "/plugins/agent/calc/enabled"
OFF = {"enabled": False}
ON = {"enabled": True}


async def _enabled_of(client: AsyncClient, name: str) -> bool:
    rows = (await client.get("/plugins", headers=OPERATOR)).json()
    return bool(next(row for row in rows if row["name"] == name)["enabled"])


async def test_켜고_끄기가_본문_없는_204이고_다음_목록에_반영된다(
    client: AsyncClient, plugins: FakePlugins
) -> None:
    """HTTP 요청 하나로 끄고 같은 길로 켠다(스토리 1·2). 204 인 이유는 깨진 매니페스트를 끈 직후의
    응답이 단건 조회(500)와 모양이 갈리지 않게 하기 위해서다(스토리 4, ADR 0010 의 2026-09-26
    이력)."""
    off = await client.put(ENABLED_PATH, json=OFF, headers=OPERATOR)
    after_off = await _enabled_of(client, "calc")
    on = await client.put(ENABLED_PATH, json=ON, headers=OPERATOR)
    after_on = await _enabled_of(client, "calc")

    assert off.status_code == 204
    assert off.content == b""
    assert after_off is False
    assert on.status_code == 204
    assert after_on is True
    assert plugins.writes == [(CALC_KEY, False), (CALC_KEY, True)]


async def test_이미_꺼진_것을_다시_꺼도_204다(client: AsyncClient) -> None:
    """두 번 누른 버튼이나 재시도가 에러가 되면 안 된다(스토리 3)."""
    response = await client.put("/plugins/mcp/everything/enabled", json=OFF, headers=OPERATOR)

    assert response.status_code == 204
    assert await _enabled_of(client, "everything") is False


async def test_없는_플러그인의_켜고_끄기는_404이고_운영자_파일이_깨졌어도_그렇다(
    client: AsyncClient, stderr: io.StringIO
) -> None:
    """오타로 지은 이름이 파일에 쌓이면 안 된다(스토리 5). 부재 판정이 손상 판정보다 먼저다(ADR
    0017 의 2026-09-27 둘째 이력). 같은 이름이라도 종류가 다르면 없는 것이다."""
    for path in ("/plugins/agent/nothing/enabled", "/plugins/mcp/calc/enabled"):
        response = await client.put(path, json=OFF, headers=OPERATOR)

        assert response.status_code == 404, path
        assert response.json()["code"] == "not_found", path

    corrupt = FakePlugins(rows=(CALC,), corrupt="운영자 파일이 깨졌다: plugins/disabled.toml")
    transport = ASGITransport(app=_admin_app(plugins=corrupt, trace=FakeTrace(), stderr=stderr))
    async with AsyncClient(transport=transport, base_url="http://admin.test") as other:
        response = await other.put("/plugins/agent/nothing/enabled", json=OFF, headers=OPERATOR)

    assert response.status_code == 404
    assert corrupt.writes == []


async def test_매니페스트가_깨진_플러그인도_켜고_끌_수_있다(client: AsyncClient) -> None:
    """고칠 때까지 런타임이 부르지 않게 하려는 것이 끄는 이유일 수 있다(스토리 6). 끄는 키는
    매니페스트가 아니라 이름이다."""
    response = await client.put("/plugins/agent/broken/enabled", json=OFF, headers=OPERATOR)

    assert response.status_code == 204
    assert await _enabled_of(client, "broken") is False


@pytest.mark.parametrize(
    "fake",
    [
        pytest.param(
            FakePlugins(rows=(CALC,), corrupt="운영자 파일이 깨졌다: plugins/disabled.toml"),
            id="운영자 파일의 손상",
        ),
        pytest.param(
            FakePlugins(rows=(CALC,), unwritable="운영자 파일을 쓸 수 없다: plugins/disabled.toml"),
            id="쓰기 실패",
        ),
    ],
)
async def test_있는_이름이라도_운영자_파일이_깨졌거나_쓰지_못하면_500_봉투이고_쓰지_않는다(
    stderr: io.StringIO, fake: FakePlugins
) -> None:
    """깨진 파일을 덮어쓰면 끈 것이 조용히 켜질 수 있다(스토리 22). 실패한 쓰기가 켜짐을 바꾸면 안
    된다(스토리 29)."""
    transport = ASGITransport(app=_admin_app(plugins=fake, trace=FakeTrace(), stderr=stderr))

    async with AsyncClient(transport=transport, base_url="http://admin.test") as client:
        response = await client.put(ENABLED_PATH, json=OFF, headers=OPERATOR)

    assert response.status_code == 500
    assert response.json()["code"] == "internal_error"
    assert "plugins/disabled.toml" in response.json()["message"]
    assert fake.writes == []


async def test_skill_과_model_의_켜고_끄기도_204이고_기록된다(
    client: AsyncClient, plugins: FakePlugins
) -> None:
    """등록된 것을 한 가지 방법으로 다룬다(스토리 17). 효과가 나는 때는 로더가 생긴 뒤이고 그것은
    `README.md` 가 말한다(스토리 18)."""
    skill = await client.put("/plugins/skill/summarize/enabled", json=OFF, headers=OPERATOR)
    model = await client.put("/plugins/model/sonnet/enabled", json=OFF, headers=OPERATOR)

    assert (skill.status_code, model.status_code) == (204, 204)
    assert plugins.writes == [
        (PluginKey(kind=PluginKind.SKILL, name=PluginName("summarize")), False),
        (PluginKey(kind=PluginKind.MODEL, name=PluginName("sonnet")), False),
    ]
    assert await _enabled_of(client, "summarize") is False
    assert await _enabled_of(client, "sonnet") is False


async def test_켜고_끄는_경로의_이름이_루트를_벗어나거나_개행이_섞이면_422이고_포트가_불리지_않는다(
    client: AsyncClient, plugins: FakePlugins
) -> None:
    """단건 조회와 같은 규칙이다(스토리 40). 이름이 파일 경로로 조립되기 전에 sdk 의 패턴을
    지난다."""
    for name in (*ESCAPING_NAMES, "calc%0A", "%0Acalc", "calc%0Ax"):
        response = await client.put(f"/plugins/agent/{name}/enabled", json=OFF, headers=OPERATOR)

        assert response.status_code == 422, name
        fields = [violation["field"] for violation in response.json()["violations"]]
        assert fields == ["path.name"], name
    assert plugins.calls == 0


async def test_enabled_를_GET_하면_422이고_이름까지만_PUT_하면_405다(client: AsyncClient) -> None:
    """`{name:verbatim}` 이 슬래시까지 잡아 GET 은 이름 `calc/enabled` 로 단건에 맞은 뒤 패턴이
    거른다. PUT 은 단건 경로에 라우트가 없다(ADR 0010 의 2026-09-26 이력)."""
    get = await client.get(ENABLED_PATH, headers=OPERATOR)
    put = await client.put("/plugins/agent/calc", json=OFF, headers=OPERATOR)

    assert get.status_code == 422
    assert [violation["field"] for violation in get.json()["violations"]] == ["path.name"]
    assert put.status_code == 405
    assert put.json()["code"] == "invalid_request"


async def test_enabled_뒤에_꼬리_개행이_붙은_경로는_이름_calc_로_맞아_204다(
    client: AsyncClient, plugins: FakePlugins
) -> None:
    """명세 검토의 프로브를 실제 변환기로 다시 잰 결과다. 라우팅 정규식이 파이썬 `re` 라 `$` 가
    리터럴 `/enabled` 뒤의 꼬리 개행 앞에서도 맞는다. 포트에 닿는 이름은 `calc` 그대로라 패턴을
    지나고 경로가 플러그인 루트를 벗어나지 않으므로 그대로 둔다."""
    response = await client.put(f"{ENABLED_PATH}%0A", json=OFF, headers=OPERATOR)

    assert response.status_code == 204
    assert plugins.writes == [(CALC_KEY, False)]


@pytest.mark.parametrize(
    ("body", "field"),
    [
        pytest.param({}, "body.enabled", id="enabled 없음"),
        pytest.param({"enabled": "false"}, "body.enabled", id="문자열 false"),
        pytest.param({"enabled": 0}, "body.enabled", id="숫자 0"),
        pytest.param({"enabled": False, "reason": "위험"}, "body.reason", id="추가 필드"),
    ],
)
async def test_enabled_가_없거나_불린이_아니거나_추가_필드가_있으면_422이고_포트가_불리지_않는다(
    client: AsyncClient, plugins: FakePlugins, body: dict[str, object], field: str
) -> None:
    """`"false"` 나 `0` 을 조용히 뜻으로 읽으면 계약에 없는 값이 켜짐을 정한다(스토리 41). 모르는
    필드를 받으면 보낸 쪽이 자기 값이 쓰였다고 믿는다(스토리 42)."""
    response = await client.put(ENABLED_PATH, json=body, headers=OPERATOR)

    assert response.status_code == 422
    assert response.json()["code"] == "invalid_request"
    assert [violation["field"] for violation in response.json()["violations"]] == [field]
    assert plugins.calls == 0


def test_본문_모델은_enabled_하나가_필수인_boolean_이고_추가_필드를_받지_않는다(
    app: FastAPI,
) -> None:
    """엄격한 불린이어도 계약의 스키마는 `boolean` 그대로다. 본문 모델의 이름이 기존 컴포넌트와
    겹치지 않아 컴포넌트가 `-Input`·`-Output` 으로 갈라지지 않는다."""
    schemas = app.openapi()["components"]["schemas"]
    body = schemas["SetEnabled"]

    assert body["properties"] == {"enabled": {"type": "boolean", "title": "Enabled"}}
    assert body["required"] == ["enabled"]
    assert body["additionalProperties"] is False
    assert not {name for name in schemas if name.endswith(("-Input", "-Output"))}


def test_켜고_끄는_라우트가_operation_id_와_봉투_에러_문서를_들고_409는_없다(app: FastAPI) -> None:
    """생성 클라이언트의 함수 이름이 `operationId` 다. 끄는 것은 꺼진 것을 거부하지 않으므로 409 가
    없다. 경로의 패턴은 단건 조회와 같은 sdk 의 것이다."""
    document = app.openapi()
    operation = document["paths"]["/plugins/{kind}/{name}/enabled"]["put"]
    envelope = {"$ref": "#/components/schemas/ErrorEnvelope"}

    assert operation["operationId"] == "set_plugin_enabled"
    errors = {status for status in operation["responses"] if not status.startswith("2")}
    assert errors == {"401", "403", "404", "422", "500"}
    for status in errors:
        schema = operation["responses"][status]["content"]["application/json"]["schema"]
        assert schema == envelope, status
    assert "content" not in operation["responses"]["204"]
    name = next(parameter for parameter in operation["parameters"] if parameter["name"] == "name")
    assert name["schema"]["pattern"] == PLUGIN_NAME_PATTERN
    body = operation["requestBody"]["content"]["application/json"]["schema"]
    assert body == {"$ref": "#/components/schemas/SetEnabled"}


async def test_동시에_온_켜고_끄기_둘이_둘_다_남는다(stderr: io.StringIO) -> None:
    """갱신 하나가 사라지면 끈 줄 아는 것이 돈다(스토리 43). 한 프로세스 안의 쓰기 둘은 이벤트
    루프가 줄세운다는 ADR 0017 의 전제는 쓰기 라우트가 루프 위에서 돌 때만 참이다 — 동기 `def` 면
    FastAPI 가 워커 스레드에서 돌려 읽고 고치고 쓰기 둘이 겹친다. 가짜의 쓰기가 디스크 시간을 들이는
    이유는 즉시 끝나면 그 겹침이 스레드 타이밍에 달려 초록으로 지나가기 때문이다."""
    plugins = FakePlugins(rows=(CALC, EVERYTHING), disk_seconds=0.05)
    transport = ASGITransport(app=_admin_app(plugins=plugins, trace=FakeTrace(), stderr=stderr))

    async with AsyncClient(transport=transport, base_url="http://admin.test") as client:
        responses = await asyncio.gather(
            client.put(ENABLED_PATH, json=OFF, headers=OPERATOR),
            client.put("/plugins/mcp/everything/enabled", json=OFF, headers=OPERATOR),
        )
        rows = (await client.get("/plugins", headers=OPERATOR)).json()

    assert [response.status_code for response in responses] == [204, 204]
    assert {row["name"]: row["enabled"] for row in rows} == {"calc": False, "everything": False}


# 접속 확인 — 켜 둔 원격 MCP 서버와 모델과 stdio MCP 서버에 붙는지(connection-check 티켓 01)

REMOTE = parse_manifest(
    """
schema_version = "1"
kind = "mcp"
name = "remote"
version = "0.1.0"

[server]
transport = "http"
url = "https://mcp.example.test/mcp"
"""
)
REMOTE_KEY = PluginKey(kind=PluginKind.MCP, name=PluginName("remote"))
SONNET_KEY = PluginKey(kind=PluginKind.MODEL, name=PluginName("sonnet"))
CHECK_ROWS = (BROKEN, CALC, EVERYTHING, OLD_MODEL, REMOTE, SONNET, SUMMARIZE)
NO_STORE = "no-store"


class Checks:
    """접속 확인 메서드 셋이 받은 인자를 적고, 정해 둔 답을 낸다(`error` 가 있으면 던진다).

    도구 포트와 모델 포트가 한 기록을 나눠 써서, 어느 오퍼레이션이 어느 메서드를 몇 번 불렀는지를
    한 객체에서 본다. 확인 함수가 한 번도 불리지 않아야 하는 판정(꺼짐, 대상 아님, 형식 오류)은
    `calls` 가 0 이라는 단언 하나로 잰다.
    """

    def __init__(self, outcome: CheckOutcome | None = None, *, error: Exception | None = None):
        self.outcome: CheckOutcome = Reached() if outcome is None else outcome
        self.error = error
        self.remote: list[tuple[PluginName, HttpServer]] = []
        self.stdio: list[tuple[PluginName, StdioServer]] = []
        self.model: list[PluginManifest] = []

    @property
    def calls(self) -> int:
        return len(self.remote) + len(self.stdio) + len(self.model)

    def answer(self) -> CheckOutcome:
        if self.error is not None:
            raise self.error
        return self.outcome


class CheckingTools(IdleTools):
    """확인 메서드만 쓰이는 도구 포트. 연결을 여는 길은 `IdleTools` 의 것이라 불리면 결함이다."""

    def __init__(self, checks: Checks) -> None:
        self._checks = checks

    async def check_remote(self, name: PluginName, server: HttpServer) -> CheckOutcome:
        self._checks.remote.append((name, server))
        return self._checks.answer()

    async def check_stdio(self, name: PluginName, server: StdioServer) -> CheckOutcome:
        self._checks.stdio.append((name, server))
        return self._checks.answer()


class CheckingModels(FakeModels):
    """확인 메서드만 쓰이는 모델 포트. 모델을 만드는 길은 부르지 않는다."""

    def __init__(self, checks: Checks) -> None:
        super().__init__(GenericFakeChatModel(messages=iter(())))
        self._checks = checks

    async def check(self, manifest: PluginManifest) -> CheckOutcome:
        self._checks.model.append(manifest)
        return self._checks.answer()


@contextlib.asynccontextmanager
async def _checking_client(
    stderr: io.StringIO, checks: Checks, plugins: FakePlugins
) -> AsyncGenerator[AsyncClient]:
    """접속 확인을 미는 앱의 클라이언트. 포트 둘이 `checks` 의 기록으로 답한다."""
    tools: ToolSource = CheckingTools(checks)
    models: ModelSource = CheckingModels(checks)
    app = _admin_app(plugins=plugins, trace=FakeTrace(), stderr=stderr, tools=tools, models=models)
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://admin.test"
    ) as opened:
        yield opened


def _check_path(kind: str, name: str) -> str:
    return f"/plugins/{kind}/{name}/connection-check"


async def _send(client: AsyncClient, method: str, path: str) -> httpx.Response:
    return await client.request(method, path, headers=OPERATOR)


@pytest.fixture
def check_plugins() -> FakePlugins:
    """읽을 수 있는 mcp 둘(stdio 하나와 http 하나)과 모델 하나와 에이전트와 스킬, 읽을 수 없는 모델
    하나. 켜져 있다."""
    return FakePlugins(rows=CHECK_ROWS)


@pytest.fixture
def checks() -> Checks:
    return Checks()


@pytest.mark.parametrize(
    ("kind", "name"),
    [pytest.param("model", "sonnet", id="모델"), pytest.param("mcp", "remote", id="원격 mcp")],
)
async def test_GET_확인이_붙으면_200_reached_이고_결과를_다시_쓰지_못하게_한다(
    stderr: io.StringIO, checks: Checks, check_plugins: FakePlugins, kind: str, name: str
) -> None:
    """바깥 서버에 요청이 나가므로 결과가 캐시에 남으면 화면이 낡은 초록을 보인다(ADR 0067)."""
    async with _checking_client(stderr, checks, check_plugins) as client:
        response = await _send(client, "GET", _check_path(kind, name))

    assert response.status_code == 200
    assert response.json() == {"status": "reached"}
    assert response.headers["Cache-Control"] == NO_STORE
    assert checks.calls == 1


async def test_GET_은_모델_확인에_읽은_매니페스트를_그대로_넘긴다(
    stderr: io.StringIO, checks: Checks, check_plugins: FakePlugins
) -> None:
    async with _checking_client(stderr, checks, check_plugins) as client:
        await _send(client, "GET", _check_path("model", "sonnet"))

    assert checks.model == [SONNET]


async def test_GET_은_원격_mcp_확인에_이름과_서버_정보를_넘긴다(
    stderr: io.StringIO, checks: Checks, check_plugins: FakePlugins
) -> None:
    async with _checking_client(stderr, checks, check_plugins) as client:
        await _send(client, "GET", _check_path("mcp", "remote"))

    assert isinstance(REMOTE.server, HttpServer)
    assert checks.remote == [(PluginName("remote"), REMOTE.server)]


async def test_POST_는_stdio_mcp_확인에_이름과_서버_정보를_넘긴다(
    stderr: io.StringIO, checks: Checks, check_plugins: FakePlugins
) -> None:
    async with _checking_client(stderr, checks, check_plugins) as client:
        response = await _send(client, "POST", _check_path("mcp", "everything"))

    assert response.status_code == 200
    assert response.json() == {"status": "reached"}
    assert response.headers["Cache-Control"] == NO_STORE
    assert isinstance(EVERYTHING.server, StdioServer)
    assert checks.stdio == [(PluginName("everything"), EVERYTHING.server)]
    assert checks.remote == [] and checks.model == []


@pytest.mark.parametrize(
    ("method", "kind", "name"),
    [
        pytest.param("GET", "model", "sonnet", id="GET 모델"),
        pytest.param("GET", "mcp", "remote", id="GET 원격 mcp"),
        pytest.param("POST", "mcp", "everything", id="POST stdio mcp"),
    ],
)
async def test_붙지_못한_확인은_오류가_아니라_200_unreached_와_이유이고_서버_기록을_남기지_않는다(
    stderr: io.StringIO,
    check_plugins: FakePlugins,
    method: str,
    kind: str,
    name: str,
) -> None:
    """화면이 지금 이 서버가 닿지 않는다고 보이는 것이 이 오퍼레이션의 일이다. 실패가 일이라 4xx 나
    5xx 로 말하지 않고, 운영자가 서버 기록에서 찾을 사고도 아니라 기록 한 줄도 남기지 않는다."""
    checks = Checks(Unreached("연결이 거부됐다"))
    async with _checking_client(stderr, checks, check_plugins) as client:
        response = await _send(client, method, _check_path(kind, name))

    assert response.status_code == 200
    assert response.json() == {"status": "unreached", "reason": "연결이 거부됐다"}
    assert response.headers["Cache-Control"] == NO_STORE
    assert stderr.getvalue() == ""


@pytest.mark.parametrize(
    ("method", "kind", "name"),
    [
        pytest.param("GET", "mcp", "everything", id="GET 으로 stdio mcp"),
        pytest.param("POST", "mcp", "remote", id="POST 로 원격 mcp"),
        pytest.param("POST", "model", "sonnet", id="POST 로 모델"),
    ],
)
async def test_확인_대상이_아니면_not_applicable_이고_확인_함수를_부르지_않는다(
    stderr: io.StringIO,
    checks: Checks,
    check_plugins: FakePlugins,
    method: str,
    kind: str,
    name: str,
) -> None:
    """눌러서 하는 확인은 stdio 만, 자동 확인은 원격과 모델만 맡는다. 서로의 대상에는 붙지
    않는다."""
    async with _checking_client(stderr, checks, check_plugins) as client:
        response = await _send(client, method, _check_path(kind, name))

    assert response.status_code == 200
    assert response.json() == {"status": "not_applicable"}
    assert response.headers["Cache-Control"] == NO_STORE
    assert checks.calls == 0


@pytest.mark.parametrize(
    ("method", "key"),
    [
        pytest.param("GET", SONNET_KEY, id="GET 모델"),
        pytest.param("GET", REMOTE_KEY, id="GET 원격 mcp"),
        pytest.param("POST", EVERYTHING_KEY, id="POST stdio mcp"),
        pytest.param("GET", EVERYTHING_KEY, id="꺼진 stdio mcp 를 GET 으로는 대상 아님보다 꺼짐"),
        pytest.param("POST", SONNET_KEY, id="꺼진 모델을 POST 로는 대상 아님보다 꺼짐"),
    ],
)
async def test_꺼_둔_플러그인은_disabled_이고_확인_함수를_부르지_않는다(
    stderr: io.StringIO, checks: Checks, method: str, key: PluginKey
) -> None:
    """켜짐은 화면이 보낸 값이 아니라 서버가 읽은 것으로 판정한다. 꺼짐이 대상 아님보다 먼저다 —
    꺼 둔 서버에 붙으면 끈 뜻이 사라지고, 꺼 둔 서버의 대상 여부는 화면이 말할 이유가 없다."""
    plugins = FakePlugins(rows=CHECK_ROWS, disabled={key})
    async with _checking_client(stderr, checks, plugins) as client:
        response = await _send(client, method, _check_path(str(key.kind), key.name))

    assert response.status_code == 200
    assert response.json() == {"status": "disabled"}
    assert response.headers["Cache-Control"] == NO_STORE
    assert checks.calls == 0


@pytest.mark.parametrize("method", ["GET", "POST"])
@pytest.mark.parametrize("kind", ["agent", "skill", "nothing"])
async def test_종류가_mcp_나_model_이_아니면_422이고_포트가_불리지_않는다(
    stderr: io.StringIO,
    checks: Checks,
    check_plugins: FakePlugins,
    method: str,
    kind: str,
) -> None:
    """확인할 수 있는 종류는 닫힌 둘이다. 에이전트나 스킬을 대상 아님으로 답하지 않고 형식 오류로
    거절한다 — 그런 요청은 화면이 보낼 수 없는 것이다."""
    async with _checking_client(stderr, checks, check_plugins) as client:
        response = await _send(client, method, _check_path(kind, "calc"))

    assert response.status_code == 422
    assert [violation["field"] for violation in response.json()["violations"]] == ["path.kind"]
    assert "Cache-Control" not in response.headers
    assert check_plugins.calls == 0
    assert checks.calls == 0


@pytest.mark.parametrize("method", ["GET", "POST"])
async def test_확인_경로의_이름이_루트를_벗어나거나_개행이_섞이면_422이고_포트가_불리지_않는다(
    stderr: io.StringIO, checks: Checks, check_plugins: FakePlugins, method: str
) -> None:
    """단건 조회와 같은 규칙이다. 이름이 파일 경로로 조립되기 전에 sdk 의 패턴을 지난다."""
    async with _checking_client(stderr, checks, check_plugins) as client:
        for name in (*ESCAPING_NAMES, "remote%0A", "%0Aremote", "remote%0Ax"):
            response = await _send(client, method, _check_path("mcp", name))

            assert response.status_code == 422, name
            fields = [violation["field"] for violation in response.json()["violations"]]
            assert fields == ["path.name"], name
    assert check_plugins.calls == 0
    assert checks.calls == 0


@pytest.mark.parametrize("method", ["GET", "POST"])
async def test_없는_플러그인은_404이고_같은_이름이라도_종류가_다르면_없는_것이다(
    stderr: io.StringIO, checks: Checks, check_plugins: FakePlugins, method: str
) -> None:
    async with _checking_client(stderr, checks, check_plugins) as client:
        for kind, name in (("mcp", "nothing"), ("model", "nothing"), ("mcp", "calc")):
            response = await _send(client, method, _check_path(kind, name))

            assert response.status_code == 404, (kind, name)
            assert response.json()["code"] == "not_found", (kind, name)
            assert "Cache-Control" not in response.headers, (kind, name)
    assert checks.calls == 0


@pytest.mark.parametrize("method", ["GET", "POST"])
async def test_운영자_파일이_깨졌어도_없는_이름은_404이고_있는_이름은_500이다(
    stderr: io.StringIO, checks: Checks, method: str
) -> None:
    """부재가 손상보다 먼저다(ADR 0017 의 2026-09-27 둘째 이력). 있는 이름은 꺼짐을 읽다 손상을
    만나므로 500 이고, 그때도 확인 함수는 불리지 않는다."""
    corrupt = FakePlugins(rows=CHECK_ROWS, corrupt="운영자 파일이 깨졌다: plugins/disabled.toml")
    async with _checking_client(stderr, checks, corrupt) as client:
        absent = await _send(client, method, _check_path("mcp", "nothing"))
        present = await _send(client, method, _check_path("mcp", "remote"))

    assert absent.status_code == 404
    assert present.status_code == 500
    assert present.json()["code"] == "internal_error"
    assert "plugins/disabled.toml" in present.json()["message"]
    assert checks.calls == 0


@pytest.mark.parametrize("method", ["GET", "POST"])
async def test_매니페스트가_깨진_플러그인은_500이고_확인_함수를_부르지_않는다(
    stderr: io.StringIO, checks: Checks, check_plugins: FakePlugins, method: str
) -> None:
    async with _checking_client(stderr, checks, check_plugins) as client:
        response = await _send(client, method, _check_path("model", "old"))

    assert response.status_code == 500
    assert response.json()["code"] == "internal_error"
    assert "plugin.toml" in response.json()["message"]
    assert checks.calls == 0


@pytest.mark.parametrize(
    ("method", "kind", "name"),
    [
        pytest.param("GET", "model", "sonnet", id="모델"),
        pytest.param("GET", "mcp", "remote", id="원격 mcp"),
        pytest.param("POST", "mcp", "everything", id="stdio mcp"),
    ],
)
async def test_확인_함수가_예외를_던지면_고정_문구의_500이고_원인은_서버_기록에만_간다(
    stderr: io.StringIO, check_plugins: FakePlugins, method: str, kind: str, name: str
) -> None:
    """붙지 못한 것은 결과(`unreached`)이고 예외는 결함이다. 결함의 원인은 밖으로 나가지 않는다.
    실제 어댑터가 아직 구현되지 않은 동안(`NotImplementedError`)에도 같은 길을 지난다."""
    checks = Checks(error=NotImplementedError("내부 사정이 담긴 문구"))
    async with _checking_client(stderr, checks, check_plugins) as client:
        response = await _send(client, method, _check_path(kind, name))

    assert response.status_code == 500
    assert response.json()["code"] == "internal_error"
    assert response.json()["message"] == INTERNAL_MESSAGE
    assert "내부 사정이 담긴 문구" not in response.text
    assert "내부 사정이 담긴 문구" in stderr.getvalue()
    assert "Cache-Control" not in response.headers


@pytest.mark.parametrize(
    ("method", "kind", "name"),
    [
        pytest.param("GET", "model", "sonnet", id="모델"),
        pytest.param("POST", "mcp", "everything", id="stdio mcp"),
    ],
)
async def test_확인_함수가_구성_오류를_올리면_운영자에게_그_글이_가는_500이다(
    stderr: io.StringIO, check_plugins: FakePlugins, method: str, kind: str, name: str
) -> None:
    """구성 오류는 실행 전 실패와 같은 `PluginError` 이고 표가 운영자 면에서는 글을 그대로 싣는다.
    그것이 아닌 예외의 고정 문구와 다른 길이라 따로 고정한다."""
    checks = Checks(error=PluginError("모델 파일의 model_id 가 비어 있다"))
    async with _checking_client(stderr, checks, check_plugins) as client:
        response = await _send(client, method, _check_path(kind, name))

    assert response.status_code == 500
    assert response.json()["code"] == "internal_error"
    assert response.json()["message"] == "모델 파일의 model_id 가 비어 있다"
    assert "Cache-Control" not in response.headers


@pytest.mark.parametrize("method", ["GET", "POST"])
async def test_확인_경로는_로그인_쿠키만_열고_로그인_없음이나_옛_공유_토큰은_401이다(
    stderr: io.StringIO, checks: Checks, check_plugins: FakePlugins, method: str
) -> None:
    async with _checking_client(stderr, checks, check_plugins) as client:
        path = _check_path("mcp", "remote")
        anonymous = await client.request(method, path)
        old = await client.request(method, path, headers=OLD_BEARER)

    assert anonymous.status_code == 401
    assert old.status_code == 401
    # 오류 응답은 다시 쓰일 결과가 아니라 요청의 문제라 `no-store` 를 싣지 않는다. 미들웨어가 내는
    # 401 도 같다.
    assert "Cache-Control" not in anonymous.headers
    assert "Cache-Control" not in old.headers
    assert checks.calls == 0


async def test_확인_경로가_단건_조회에_이름의_일부로_잡히지_않는다(
    stderr: io.StringIO, checks: Checks, check_plugins: FakePlugins
) -> None:
    """단건 조회의 이름 변환기가 슬래시까지 잡으므로 확인 경로를 단건 조회 뒤에 선언하면
    `remote/connection-check` 가 이름으로 읽혀 패턴이 422 로 거른다. 선언 순서가 그것을 막는다."""
    async with _checking_client(stderr, checks, check_plugins) as client:
        response = await _send(client, "GET", _check_path("mcp", "remote"))

    assert response.status_code == 200


# 계약: 응답은 `status` 로 갈리는 네 모양이고 `reason` 은 붙지 못한 모양에만 있다.
def test_확인_오퍼레이션_둘이_계약에_이름과_에러_문서와_no_store_헤더로_선다(app: FastAPI) -> None:
    """생성 클라이언트의 함수 이름이 `operationId` 다. 형식 오류와 부재와 인증 실패는 에러 봉투로
    말하고, 붙지 못한 것은 에러가 아니라 200 의 한 모양이다."""
    document = app.openapi()
    path = document["paths"]["/plugins/{kind}/{name}/connection-check"]
    envelope = {"$ref": "#/components/schemas/ErrorEnvelope"}

    assert set(path) == {"get", "post"}
    assert path["get"]["operationId"] == "check_connection"
    assert path["post"]["operationId"] == "check_connection_by_launching"
    for operation in path.values():
        errors = {status for status in operation["responses"] if not status.startswith("2")}
        assert errors == {"401", "403", "404", "422", "500"}
        for status in errors:
            schema = operation["responses"][status]["content"]["application/json"]["schema"]
            assert schema == envelope, status
        ok = operation["responses"]["200"]
        assert ok["headers"]["Cache-Control"]["schema"] == {"type": "string"}
        name = next(item for item in operation["parameters"] if item["name"] == "name")
        assert name["schema"]["pattern"] == PLUGIN_NAME_PATTERN
        assert "requestBody" not in operation


def test_확인_경로의_종류는_mcp_와_model_의_닫힌_열거다(app: FastAPI) -> None:
    document = app.openapi()
    schemas = document["components"]["schemas"]
    operation = document["paths"]["/plugins/{kind}/{name}/connection-check"]["get"]
    kind = next(item for item in operation["parameters"] if item["name"] == "kind")

    assert kind["schema"] == {"$ref": "#/components/schemas/CheckableKind"}
    assert schemas["CheckableKind"]["enum"] == ["mcp", "model"]


def test_확인_응답은_status_로_갈리는_네_모양이고_reason_은_unreached_에만_있다(
    app: FastAPI,
) -> None:
    """판별 유니온이라 생성 클라이언트에서 `status` 로 좁히면 `reason` 이 있는 값이 된다. 이유는
    비어 있을 수 없다(`minLength` 1) — 붙지 못했다는 말에 까닭이 없으면 화면이 비운다."""
    schemas = app.openapi()["components"]["schemas"]
    members = {
        "reached": "ConnectionReached",
        "unreached": "ConnectionUnreached",
        "disabled": "ConnectionDisabled",
        "not_applicable": "ConnectionNotApplicable",
    }

    for status, name in members.items():
        shape = schemas[name]
        assert shape["properties"]["status"] == {
            "type": "string",
            "const": status,
            "title": "Status",
        }
        assert shape["additionalProperties"] is False
        expected = ["reason", "status"] if status == "unreached" else ["status"]
        assert sorted(shape["required"]) == expected
        assert set(shape["properties"]) == set(expected)
    assert schemas["ConnectionUnreached"]["properties"]["reason"]["minLength"] == 1
    union = schemas["ConnectionCheck"]
    assert union["discriminator"]["propertyName"] == "status"
    assert union["discriminator"]["mapping"] == {
        status: f"#/components/schemas/{name}" for status, name in members.items()
    }
    assert {ref["$ref"] for ref in union["oneOf"]} == {
        f"#/components/schemas/{name}" for name in members.values()
    }
    # 두 오퍼레이션 모두 200 이 이름 있는 유니온을 가리킨다. 익명 유니온이면 생성 클라이언트가
    # 타입 이름을 얻지 못한다.
    paths = app.openapi()["paths"]["/plugins/{kind}/{name}/connection-check"]
    for operation in paths.values():
        schema = operation["responses"]["200"]["content"]["application/json"]["schema"]
        assert schema == {"$ref": "#/components/schemas/ConnectionCheck"}


# 트레이스 목록 — 지나간 실행과 멈춘 실행(티켓 05)


def _run_ids(response: httpx.Response) -> list[str]:
    return [str(row["run_id"]) for row in response.json()["runs"]]


def _opaque(payload: str) -> str:
    """손으로 짠 커서. 형식 오류를 밀 때만 쓴다 — 클라이언트는 받은 것을 되돌려 줄 뿐이다."""
    return base64.urlsafe_b64encode(payload.encode()).rstrip(b"=").decode("ascii")


async def test_트레이스_목록이_실행_요약과_다음_커서를_돌려준다(client: AsyncClient) -> None:
    """무엇이 돌았는지 기억과 스크롤백에 의존하지 않는다(스토리 8·9·12). 행마다 어떤 에이전트의
    것이고 누가 요청했고 언제 시작해 언제 마지막으로 움직였는지가 보인다."""
    response = await client.get("/traces", headers=OPERATOR)

    assert response.status_code == 200
    body = response.json()
    assert set(body) == {"runs", "next_cursor"}
    paused = next(row for row in body["runs"] if row["run_id"] == PAUSED.run_id)
    assert paused == {
        "run_id": "7c1e2d9a",
        "status": "paused",
        "schema_version": "2",
        "started_at": "2026-09-23T12:00:00Z",
        "last_at": "2026-09-23T12:01:00Z",
        "agent": "calc",
        "principal": "alice",
    }


async def test_요약의_필드는_일곱이고_프롬프트도_토큰_수도_없다(
    app: FastAPI, client: AsyncClient
) -> None:
    """목록은 개요를 보는 자리이지 내용을 읽는 자리가 아니다(스토리 15, ADR 0012 이력)."""
    rows = (await client.get("/traces", headers=OPERATOR)).json()["runs"]
    schema = app.openapi()["components"]["schemas"]["RunSummary"]

    assert all(set(row) == SUMMARY_FIELDS for row in rows if "reason" not in row)
    assert set(schema["properties"]) == SUMMARY_FIELDS


async def test_최근_실행이_먼저_오고_상태_넷이_갈린다(client: AsyncClient) -> None:
    """스크립트가 셋을 같게 다루면 멈춘 실행을 잃어버린다(스토리 10·13)."""
    rows = (await client.get("/traces", headers=OPERATOR)).json()["runs"]

    assert [row["run_id"] for row in rows] == [row.run_id for row in NEWEST_FIRST]
    assert [row.get("status") for row in rows[:4]] == ["unfinished", "failed", "finished", "paused"]


def test_끝_이벤트가_없는_실행을_진행_중이라_부르지_않는다(app: FastAPI) -> None:
    """돌고 있는 실행과 죽어 사라진 실행이 파일 위에서 똑같이 보인다(스토리 11). 어휘가 계약에
    박히므로 생성 클라이언트도 "진행 중"이라는 값을 모른다."""
    schemas = app.openapi()["components"]["schemas"]

    assert schemas["RunStatus"]["enum"] == ["paused", "finished", "failed", "unfinished"]


async def test_형식_1_실행도_목록에_나오고_요약이_형식_버전을_싣는다(client: AsyncClient) -> None:
    """화면이 "이 실행은 재개할 수 없다"를 말할 수 있다(스토리 17)."""
    rows = (await client.get("/traces", headers=OPERATOR)).json()["runs"]

    legacy = next(row for row in rows if row["run_id"] == LEGACY.run_id)
    assert legacy["schema_version"] == "1"


async def test_읽을_수_없는_트레이스가_있어도_나머지가_오고_그것은_표지다(
    client: AsyncClient,
) -> None:
    """트레이스 하나가 /traces 전체를 죽이지 않는다(ADR 0012 의 2026-09-22 이력)."""
    response = await client.get("/traces", headers=OPERATOR)

    assert response.status_code == 200
    rows = response.json()["runs"]
    assert {"run_id": UNREADABLE.run_id, "reason": UNREADABLE.reason} in rows
    assert len(rows) == len(NEWEST_FIRST)


async def test_질의가_없으면_포트가_상태_없이_기본_개수로_첫_쪽을_받는다(
    client: AsyncClient, traces: FakeTrace
) -> None:
    """셋 다 선택이고 status 가 없으면 전부다. 기본 개수는 계약에 박힌 그 숫자다."""
    await client.get("/traces", headers=OPERATOR)

    assert traces.calls == [ListCall(status=None, limit=DEFAULT_LIMIT, after=None)]


async def test_status_limit_after_가_포트에_그대로_전달된다(
    client: AsyncClient, traces: FakeTrace
) -> None:
    first = await client.get("/traces", params={"limit": "2"}, headers=OPERATOR)
    cursor = first.json()["next_cursor"]

    await client.get(
        "/traces", params={"status": "paused", "limit": "3", "after": cursor}, headers=OPERATOR
    )

    assert traces.calls[-1] == ListCall(status="paused", limit=3, after=cursor_of(FAILED))


async def test_status_paused_가_곧_멈춘_실행_목록이다(client: AsyncClient) -> None:
    """승인자가 멈춘 실행을 찾는 길이 이 질의 하나다(스토리 22). 표지는 상태가 없어 섞이지
    않는다."""
    response = await client.get("/traces", params={"status": "paused"}, headers=OPERATOR)

    assert response.status_code == 200
    assert _run_ids(response) == [PAUSED.run_id]


async def test_멈춘_실행에_별도_경로가_없다(
    app: FastAPI, client: AsyncClient, traces: FakeTrace
) -> None:
    """상태는 요약의 한 필드이지 다른 자원이 아니다(스토리 23). 경로를 두면 `paused` 라는 실행
    식별자가 생길 수 없게 되고 상태가 늘 때마다 경로가 는다. 그 경로는 상세이고 `paused` 는 그냥
    실행 식별자다."""
    response = await client.get("/traces/paused", headers=OPERATOR)

    assert "/traces/paused" not in _documented_paths(app)
    assert response.status_code == 404
    assert traces.calls == []
    assert traces.reads == ["paused"]


async def test_잘못된_status_는_422이고_포트가_불리지_않는다(
    client: AsyncClient, traces: FakeTrace
) -> None:
    for status in ("running", "in_progress", "PAUSED", ""):
        response = await client.get("/traces", params={"status": status}, headers=OPERATOR)

        assert response.status_code == 422, status
        fields = [violation["field"] for violation in response.json()["violations"]]
        assert fields == ["query.status"], status
    assert traces.calls == []


async def test_영_이하이거나_상한을_넘는_limit_은_422이고_포트가_불리지_않는다(
    client: AsyncClient, traces: FakeTrace
) -> None:
    """상한이 없으면 요청 하나가 "실행이 쌓여도 응답이 그만큼 커지지 않는다"를 무력화한다."""
    for limit in ("0", "-1", str(MAX_LIMIT + 1), "many"):
        response = await client.get("/traces", params={"limit": limit}, headers=OPERATOR)

        assert response.status_code == 422, limit
        fields = [violation["field"] for violation in response.json()["violations"]]
        assert fields == ["query.limit"], limit
    assert traces.calls == []


async def test_limit_의_경계값은_받는다(client: AsyncClient, traces: FakeTrace) -> None:
    for limit in (1, MAX_LIMIT):
        response = await client.get("/traces", params={"limit": str(limit)}, headers=OPERATOR)

        assert response.status_code == 200, limit
    assert [call.limit for call in traces.calls] == [1, MAX_LIMIT]


def test_limit_의_기본값과_상한이_계약에_박힌다(app: FastAPI) -> None:
    """숫자는 core 가 소유하고 질의 검증과 openapi.json 이 그것을 읽는다
    (`.claude/rules/core.md`)."""
    parameters = app.openapi()["paths"]["/traces"]["get"]["parameters"]
    limit = next(parameter for parameter in parameters if parameter["name"] == "limit")

    assert limit["schema"]["default"] == DEFAULT_LIMIT
    assert limit["schema"]["minimum"] == 1
    assert limit["schema"]["maximum"] == MAX_LIMIT


# 형식에 맞지 않는 커서들. 앞의 넷은 문자 집합과 길이에서, 뒤의 것들은 해독과 검증에서 걸린다. 둘 다
# 포트에 닿기 전에 끝나야 한다 — 없으면 조작된 커서가 처리되지 않은 500 이 된다.
MALFORMED_AFTER = (
    "",
    "!!!!",
    "../../etc",
    "a" * 257,
    "a",  # base64 로 해독되지 않는 길이
    _opaque("not json"),
    _opaque("[]"),
    _opaque('{"started_at":null}'),  # 식별자가 빠졌다
    _opaque('{"started_at":null,"run_id":"../x"}'),  # 식별자 패턴 위반
    _opaque('{"started_at":"2026-09-23T12:00:00","run_id":"r1"}'),  # 시간대가 없다
    _opaque('{"started_at":"not-a-time","run_id":"r1"}'),
    _opaque('{"started_at":null,"run_id":"r1","offset":3}'),  # 모르는 필드
)


async def test_형식에_맞지_않는_after_는_422이고_포트가_불리지_않는다(
    client: AsyncClient, traces: FakeTrace
) -> None:
    """04·06 이 경로 파라미터에 거는 것과 같은 종류의 검증이다. violations 가 after 를 가리켜야
    검증이 실제로 돌았다는 것까지 본다."""
    for after in MALFORMED_AFTER:
        response = await client.get("/traces", params={"after": after}, headers=OPERATOR)

        assert response.status_code == 422, after
        assert response.json()["code"] == "invalid_request", after
        fields = [violation["field"] for violation in response.json()["violations"]]
        assert fields == ["query.after"], after
    assert traces.calls == []


async def test_받은_행이_limit_개보다_적으면_다음_커서가_null_이다(client: AsyncClient) -> None:
    response = await client.get("/traces", params={"limit": str(MAX_LIMIT)}, headers=OPERATOR)

    assert response.json()["next_cursor"] is None


async def test_딱_떨어지면_다음_쪽이_비고_그때_커서가_null_이다(client: AsyncClient) -> None:
    """포트에 limit 을 그대로 넘기므로 하나 더 읽어 끝을 미리 볼 수 없다. 대가는 요청 하나다."""
    size = str(len(NEWEST_FIRST))
    full = await client.get("/traces", params={"limit": size}, headers=OPERATOR)
    after = full.json()["next_cursor"]
    rest = await client.get("/traces", params={"limit": size, "after": after}, headers=OPERATOR)

    assert after is not None
    assert rest.json() == {"runs": [], "next_cursor": None}


async def test_다음_커서가_마지막_행의_정렬_키를_잃지_않고_포트에_되돌아간다(
    client: AsyncClient, traces: FakeTrace
) -> None:
    """마이크로초와 UTC 가 아닌 오프셋과 시각 없는 표지까지. 하나라도 잃으면 경계의 행이 두 번
    오거나 빠진다."""
    seoul = timezone(timedelta(hours=9))
    precise = dataclasses.replace(
        FAILED, started_at=datetime(2026, 9, 23, 21, 4, 0, 123456, tzinfo=seoul)
    )
    traces.rows = [precise, UNREADABLE]

    first = await client.get("/traces", params={"limit": "1"}, headers=OPERATOR)
    second = await client.get(
        "/traces", params={"limit": "1", "after": first.json()["next_cursor"]}, headers=OPERATOR
    )
    await client.get(
        "/traces", params={"limit": "1", "after": second.json()["next_cursor"]}, headers=OPERATOR
    )

    afters = [call.after for call in traces.calls]
    assert afters == [None, cursor_of(precise), cursor_of(UNREADABLE)]
    returned = afters[1]
    assert returned is not None
    assert returned.started_at is not None
    assert returned.started_at.utcoffset() == timedelta(hours=9)


async def test_포트가_받는_커서의_시각대는_pydantic_의_것이_아니라_표준_라이브러리의_것이다(
    client: AsyncClient, traces: FakeTrace
) -> None:
    """서드파티 타입이 경계를 넘어 core 의 값에 실리지 않는다(`CODING_STANDARDS.md`). pydantic 이
    JSON 에서 만든 시각은 pydantic-core 의 `TzInfo` 를 든다. 그것이 인터프리터 종료까지 살아 있으면
    종료 중 GC 가 그 해제에서 세그폴트를 낸다 — FastAPI 가 라우트 함수를 모듈 전역 캐시에 두어 그
    클로저가 붙잡은 포트(여기서는 이 가짜)가 프로세스 끝까지 살기 때문이다(PR #78 의 CI, 종료 코드
    139)."""
    seoul = timezone(timedelta(hours=9))
    traces.rows = [
        dataclasses.replace(FAILED, started_at=datetime(2026, 9, 23, 21, 4, tzinfo=seoul)),
        UNREADABLE,
    ]

    first = await client.get("/traces", params={"limit": "1"}, headers=OPERATOR)
    await client.get(
        "/traces", params={"limit": "1", "after": first.json()["next_cursor"]}, headers=OPERATOR
    )

    returned = traces.calls[-1].after
    assert returned is not None
    assert returned.started_at is not None
    assert type(returned.started_at.tzinfo) is timezone
    assert returned.started_at.utcoffset() == timedelta(hours=9)


async def test_쪽_사이에_새_실행이_생겨도_같은_항목이_두_번_오거나_건너뛰지_않는다(
    client: AsyncClient, traces: FakeTrace
) -> None:
    """오프셋과 커서를 가르는 성질이다(스토리 33). 정적인 목록으로는 재지 못한다 — 오프셋도 목록이
    그대로면 겹치지도 빠지지도 않는다."""
    everything = _run_ids(await client.get("/traces", headers=OPERATOR))

    first = await client.get("/traces", params={"limit": "2"}, headers=OPERATOR)
    newest = _summary("f00d4e5b", "unfinished", started=timedelta(hours=1), last=timedelta(hours=1))
    traces.rows = [*traces.rows, newest]
    seen = _run_ids(first)
    cursor = first.json()["next_cursor"]
    while cursor is not None:
        page = await client.get("/traces", params={"limit": "2", "after": cursor}, headers=OPERATOR)
        seen.extend(_run_ids(page))
        cursor = page.json()["next_cursor"]

    assert seen == everything
    assert _run_ids(await client.get("/traces", headers=OPERATOR)) == [newest.run_id, *everything]


async def test_응답의_실행_식별자가_패턴을_만족하고_계약에_박힌다(
    app: FastAPI, client: AsyncClient
) -> None:
    """그대로 `agent-os resume` 에도 `/traces/{run_id}` 에도 넘길 수 있다(스토리 24)."""
    rows = (await client.get("/traces", headers=OPERATOR)).json()["runs"]
    schemas = app.openapi()["components"]["schemas"]

    assert all(is_run_id(row["run_id"]) for row in rows)
    assert schemas["RunSummary"]["properties"]["run_id"]["pattern"] == RUN_ID_PATTERN
    assert schemas["UnreadableTrace"]["properties"]["run_id"]["pattern"] == RUN_ID_PATTERN


async def test_패턴을_어기는_식별자는_응답에_실리지_않는다(
    client: AsyncClient, traces: FakeTrace
) -> None:
    """어댑터는 그런 이름의 파일을 목록에서 뺀다. 그래도 새면 계약을 어긴 응답 대신 500 이다."""
    traces.rows = [dataclasses.replace(PAUSED, run_id=RunId("../escaped"))]

    response = await client.get("/traces", headers=OPERATOR)

    assert response.status_code == 500
    assert "../escaped" not in response.text


def test_다음_커서의_모양이_계약에_박힌다(app: FastAPI) -> None:
    """불투명 문자열이고 문자 집합과 길이만 약속한다. 클라이언트는 받은 것을 되돌려 줄 뿐이라
    정렬 키를 바꾸는 날에도 이 약속은 그대로다."""
    document = app.openapi()
    parameters = document["paths"]["/traces"]["get"]["parameters"]
    after = next(parameter for parameter in parameters if parameter["name"] == "after")
    next_cursor = document["components"]["schemas"]["TracePage"]["properties"]["next_cursor"]
    opaque = {"type": "string", "pattern": CURSOR_PATTERN}

    assert opaque in after["schema"]["anyOf"]
    assert opaque in next_cursor["anyOf"]


def test_트레이스_목록의_타입이_이름_있는_스키마다(app: FastAPI) -> None:
    """생성 클라이언트가 익명 구조체 대신 이 이름들을 받는다(스토리 28)."""
    document = app.openapi()
    schemas = document["components"]["schemas"]
    ok = document["paths"]["/traces"]["get"]["responses"]["200"]

    assert ok["content"]["application/json"]["schema"] == {"$ref": "#/components/schemas/TracePage"}
    assert schemas["TracePage"]["properties"]["runs"]["items"] == {
        "$ref": "#/components/schemas/RunRow"
    }
    assert schemas["RunRow"] == {
        "anyOf": [
            {"$ref": "#/components/schemas/RunSummary"},
            {"$ref": "#/components/schemas/UnreadableTrace"},
        ]
    }
    assert {"RunStatus", "TraceSchemaVersion"} <= set(schemas)


def test_늘_실리는_트레이스_목록_필드는_계약에서도_required_다(app: FastAPI) -> None:
    """next_cursor 가 null 일 수 있어도 키는 언제나 있다. 선택 필드로 보이면 생성 클라이언트가
    "키가 없음"과 "마지막 쪽"을 가르는 코드를 따로 짠다."""
    schemas = app.openapi()["components"]["schemas"]

    assert set(schemas["TracePage"]["required"]) == {"runs", "next_cursor"}
    assert set(schemas["RunSummary"]["required"]) == SUMMARY_FIELDS
    assert set(schemas["UnreadableTrace"]["required"]) == {"run_id", "reason"}


def test_트레이스_목록의_HTTP_모양이_core_의_요약과_표지와_같은_필드를_든다() -> None:
    """관리 쪽 모델이 core 의 것을 옮긴 것이라 필드 목록이 두 곳이다. core 에 필드가 늘면 여기가
    빨개져 관리 쪽이 조용히 뒤처지지 않는다."""
    assert set(admin_traces.RunSummary.model_fields) == {
        field.name for field in dataclasses.fields(RunSummary)
    }
    assert set(admin_traces.UnreadableTrace.model_fields) == {
        field.name for field in dataclasses.fields(UnreadableTrace)
    }


# 대화 목록 — 이어 가기로 이어진 실행들을 한 줄로(admin-login 07)

CONVERSATION_FIELDS = {
    "last_run",
    "status",
    "agent",
    "first_request",
    "requesting_account",
    "principal",
    "run_count",
    "last_started_at",
    "last_at",
    "complete",
}


def _record(
    run_id: str,
    status: RunStatus,
    *,
    started: int,
    previous: str | None = None,
    request: str = "질문",
    account: str | None = None,
    principal: str = "alice",
) -> RunRecord:
    """분 단위로 시작 시각을 준 실행 기록. 마지막 시각은 시작 30초 뒤다."""
    return RunRecord(
        summary=_summary(
            run_id,
            status,
            started=timedelta(minutes=started),
            last=timedelta(minutes=started, seconds=30),
            principal=principal,
        ),
        previous_run=None if previous is None else RunId(previous),
        request=request,
        requesting_account=account,
    )


# 이어 간 대화 하나(conv-a → conv-b. 익명 주체가 시작하고 로그인한 사람이 넘겨받았다), 혼자인 실행
# 하나, 읽히지 않는 트레이스 하나.
CONVERSATION_BROKEN = UnreadableTrace(run_id=RunId("conv-broken"), reason="깨졌다")
ANONYMOUS_PRINCIPAL = "https://shop.example|anon-7"
SIGNED_IN_PRINCIPAL = "https://shop.example|user-17"
CONVERSATION_RECORDS: tuple[RunRecord | UnreadableTrace, ...] = (
    _record(
        "conv-a",
        "finished",
        started=0,
        request="처음 질문",
        account="kim",
        principal=ANONYMOUS_PRINCIPAL,
    ),
    _record(
        "conv-b",
        "paused",
        started=5,
        previous="conv-a",
        request="이어서",
        principal=SIGNED_IN_PRINCIPAL,
    ),
    _record("conv-solo", "failed", started=3, request="가" * 130),
    CONVERSATION_BROKEN,
)


@pytest.fixture
def conversation_traces() -> FakeTrace:
    return FakeTrace(records=CONVERSATION_RECORDS)


@pytest.fixture
def conversation_app(
    stderr: io.StringIO, plugins: FakePlugins, conversation_traces: FakeTrace
) -> FastAPI:
    return _admin_app(plugins=plugins, trace=conversation_traces, stderr=stderr)


@pytest.fixture
async def conversation_client(conversation_app: FastAPI) -> AsyncIterator[AsyncClient]:
    transport = ASGITransport(app=conversation_app)
    async with AsyncClient(transport=transport, base_url="http://admin.test") as opened:
        yield opened


def _ends(response: httpx.Response) -> list[str]:
    return [
        str(row["last_run"] if "last_run" in row else row["run_id"])
        for row in response.json()["conversations"]
    ]


async def test_대화_목록이_이어_간_실행들을_한_줄로_묶고_표지를_맨_뒤에_낸다(
    conversation_client: AsyncClient,
) -> None:
    response = await conversation_client.get("/conversations", headers=OPERATOR)

    assert response.status_code == 200
    body = response.json()
    assert set(body) == {"conversations", "next_cursor"}
    assert body["next_cursor"] is None
    assert _ends(response) == ["conv-b", "conv-solo", "conv-broken"]
    assert body["conversations"][0] == {
        "last_run": "conv-b",
        "status": "paused",
        "agent": "calc",
        "first_request": "처음 질문",
        "requesting_account": "kim",
        # 첫 질문의 글과 요청한 계정은 첫 실행의 것이고 주체는 마지막 실행의 것이다(step-up-login
        # 08).
        "principal": SIGNED_IN_PRINCIPAL,
        "run_count": 2,
        "last_started_at": "2026-09-23T12:05:00Z",
        "last_at": "2026-09-23T12:05:30Z",
        "complete": True,
    }
    assert body["conversations"][2] == {"run_id": "conv-broken", "reason": "깨졌다"}


async def test_첫_요청은_앞_120자만_싣고_요청한_계정이_없으면_null_이다(
    conversation_client: AsyncClient,
) -> None:
    response = await conversation_client.get("/conversations", headers=OPERATOR)

    solo = next(
        row for row in response.json()["conversations"] if row.get("last_run") == "conv-solo"
    )
    assert solo["first_request"] == "가" * 120
    assert solo["requesting_account"] is None


async def test_대화_목록은_질의가_없으면_포트가_상태_없이_기본_개수로_첫_쪽을_받는다(
    conversation_client: AsyncClient, conversation_traces: FakeTrace
) -> None:
    await conversation_client.get("/conversations", headers=OPERATOR)

    assert conversation_traces.conversation_calls == [
        ListCall(status=None, limit=DEFAULT_LIMIT, after=None)
    ]
    assert conversation_traces.calls == []  # 트레이스 목록 경로는 부르지 않는다


async def test_대화_목록의_status_limit_after_가_포트에_그대로_전달된다(
    conversation_client: AsyncClient, conversation_traces: FakeTrace
) -> None:
    first = await conversation_client.get("/conversations", params={"limit": "1"}, headers=OPERATOR)
    cursor = first.json()["next_cursor"]

    await conversation_client.get(
        "/conversations",
        params={"status": "failed", "limit": "3", "after": cursor},
        headers=OPERATOR,
    )

    # 커서는 끝 실행의 (시작 시각, 식별자)이고 실행 목록의 커서와 같은 모양이다.
    assert conversation_traces.conversation_calls[-1] == ListCall(
        status="failed",
        limit=3,
        after=Cursor(started_at=T0 + timedelta(minutes=5), run_id=RunId("conv-b")),
    )


async def test_대화_목록을_쪽으로_넘기며_읽으면_겹치거나_빠지지_않는다(
    conversation_client: AsyncClient,
) -> None:
    seen: list[str] = []
    after: str | None = None
    for _ in range(5):
        params = {"limit": "1", **({} if after is None else {"after": after})}
        response = await conversation_client.get("/conversations", params=params, headers=OPERATOR)
        seen.extend(_ends(response))
        after = response.json()["next_cursor"]
        if after is None:
            break

    assert seen == ["conv-b", "conv-solo", "conv-broken"]


async def test_대화_목록의_status_는_끝_실행의_상태로_가르고_표지가_빠진다(
    conversation_client: AsyncClient,
) -> None:
    paused = await conversation_client.get(
        "/conversations", params={"status": "paused"}, headers=OPERATOR
    )
    finished = await conversation_client.get(
        "/conversations", params={"status": "finished"}, headers=OPERATOR
    )

    assert _ends(paused) == ["conv-b"]
    # 이어 간 앞 실행 conv-a 는 끝이 아니라 줄이 되지 않는다.
    assert _ends(finished) == []


async def test_잘못된_대화_질의는_422이고_포트가_불리지_않는다(
    conversation_client: AsyncClient, conversation_traces: FakeTrace
) -> None:
    bad: list[tuple[dict[str, str], str]] = [
        ({"status": "running"}, "query.status"),
        ({"limit": "0"}, "query.limit"),
        ({"limit": str(MAX_LIMIT + 1)}, "query.limit"),
        ({"after": "!!!!"}, "query.after"),
        ({"after": _opaque("not json")}, "query.after"),
    ]
    for params, field in bad:
        response = await conversation_client.get("/conversations", params=params, headers=OPERATOR)

        assert response.status_code == 422, params
        assert response.json()["code"] == "invalid_request", params
        assert [v["field"] for v in response.json()["violations"]] == [field], params
    assert conversation_traces.conversation_calls == []


async def test_대화_목록은_로그인이_없으면_401이고_포트가_불리지_않는다(
    conversation_client: AsyncClient, conversation_traces: FakeTrace
) -> None:
    response = await conversation_client.get("/conversations")

    assert response.status_code == 401
    assert conversation_traces.conversation_calls == []


def test_대화_목록이_계약에_이름_있는_스키마로_박힌다(conversation_app: FastAPI) -> None:
    document = conversation_app.openapi()
    schemas = document["components"]["schemas"]
    operation = document["paths"]["/conversations"]["get"]

    assert operation["operationId"] == "list_conversations"
    assert operation["responses"]["200"]["content"]["application/json"]["schema"] == {
        "$ref": "#/components/schemas/ConversationPage"
    }
    # 401·403·422 와 라우터 공통의 500 만 적는다. 409 도 429 도 내지 않는다.
    assert set(operation["responses"]) == {"200", "401", "403", "422", "500"}
    assert schemas["ConversationPage"]["properties"]["conversations"]["items"] == {
        "$ref": "#/components/schemas/ConversationRow"
    }
    assert schemas["ConversationRow"] == {
        "anyOf": [
            {"$ref": "#/components/schemas/Conversation"},
            {"$ref": "#/components/schemas/UnreadableTrace"},
        ]
    }
    assert set(schemas["ConversationPage"]["required"]) == {"conversations", "next_cursor"}
    assert set(schemas["Conversation"]["required"]) == CONVERSATION_FIELDS
    assert schemas["Conversation"]["properties"]["first_request"]["maxLength"] == 120


def test_대화_목록의_질의가_트레이스_목록과_같은_셋이다(app: FastAPI) -> None:
    document = app.openapi()

    def query_of(path: str) -> dict[str, object]:
        """질의 이름과 타입과 한도. 설명 글은 `status` 의 뜻이 달라 견주지 않는다."""
        parameters = document["paths"][path]["get"]["parameters"]
        return {
            parameter["name"]: {
                key: value for key, value in parameter["schema"].items() if key != "description"
            }
            for parameter in parameters
        }

    assert query_of("/conversations") == query_of("/traces")


def test_대화_목록의_HTTP_모양이_core_의_대화_줄과_같은_필드를_든다() -> None:
    """관리 쪽 모델이 core 의 것을 옮긴 것이라 필드 목록이 두 곳이다. core 에 필드가 늘면 여기가
    빨개져 관리 쪽이 조용히 뒤처지지 않는다."""
    assert set(admin_conversations.Conversation.model_fields) == {
        field.name for field in dataclasses.fields(ConversationLine)
    }


# 트레이스 상세 — 무엇이 어긋났는지 되짚는 자리(티켓 06)


def _expected_json(event: Event | UnknownEvent) -> dict[str, object]:
    """이벤트 하나가 응답에서 보여야 하는 모양. 아는 종류는 sdk 의 직렬화 그대로이고 모르는 종류는
    판별자와 원문 문자열을 나란히 든 표지다(ADR 0010 의 2026-09-22 이력)."""
    if isinstance(event, UnknownEvent):
        return {"type": "unknown", "raw": event.raw}
    return event.model_dump(mode="json")


async def test_트레이스_상세가_한_실행의_이벤트를_쓴_순서_그대로_돌려준다(
    client: AsyncClient,
) -> None:
    """무엇이 어긋났는지 되짚는 자리다(스토리 16). 승인자는 무엇을 승인해 달라는지를 목록이 아니라
    여기서 본다(스토리 25) — 마지막 이벤트가 멈춘 도구와 그 인자를 든다."""
    response = await client.get(f"/traces/{PAUSED.run_id}", headers=OPERATOR)

    assert response.status_code == 200
    body = response.json()
    assert body == {
        "run_id": PAUSED.run_id,
        "schema_version": "2",
        "events": [_expected_json(event) for event in PAUSED_EVENTS],
    }
    assert body["events"][-1]["tool"] == "add"
    assert body["events"][-1]["args"] == {"a": 2, "b": 3}


async def test_모르는_종류의_이벤트가_판별자를_달고_원문_문자열_그대로_실린다(
    client: AsyncClient,
) -> None:
    """빼면 화면이 실행에 대해 거짓말을 하고, 그 줄이 곧 재개 불가의 원인이다. 원문을 펼쳐 판별자를
    얹지 않는다 — 원문이 이미 `type` 을 들고 있어 덮어쓰게 된다(ADR 0010 의 2026-09-22 이력)."""
    events = (await client.get(f"/traces/{PAUSED.run_id}", headers=OPERATOR)).json()["events"]

    unknown = events[2]
    assert unknown == {"type": "unknown", "raw": FUTURE_LINE}
    assert json.loads(unknown["raw"])["type"] == "run_rewound"


async def test_형식_1_트레이스도_상세가_읽히고_형식_버전을_싣는다(client: AsyncClient) -> None:
    """읽기는 되고 재개만 안 된다. 목록을 거치지 않고 상세로 곧장 들어온 화면도 "이 실행은 재개할
    수 없다"를 말할 수 있다(스토리 17)."""
    response = await client.get(f"/traces/{LEGACY.run_id}", headers=OPERATOR)

    assert response.status_code == 200
    assert response.json()["schema_version"] == "1"
    assert response.json()["events"] == [_expected_json(event) for event in LEGACY_TRACE.events]


async def test_없는_실행은_404이고_code_가_not_found_다(
    client: AsyncClient, traces: FakeTrace
) -> None:
    """내 오타와 서버의 문제가 갈린다(스토리 18). 포트가 불렸는지 보는 이유는 라우트가 없어도 같은
    404 가 나기 때문이다 — 포트가 None 이라고 답한 404 여야 한다."""
    response = await client.get("/traces/0000dead", headers=OPERATOR)

    assert response.status_code == 404
    assert response.json()["code"] == "not_found"
    assert traces.reads == ["0000dead"]


async def test_읽을_수_없는_트레이스는_목록에서는_표지이고_단건으로는_500이다(
    client: AsyncClient,
) -> None:
    """4xx 면 운영자가 잘못 요청했다고 믿고 깨진 파일을 못 찾는다(스토리 19). 명세의 상태 코드 표는
    PluginError 를 매니페스트로만 적었지만 ADR 0012 의 2026-09-22 이력이 트레이스로 넓혔다.

    쓰는 중인 파일은 여기 오지 않는다. 개행으로 끝나지 않은 마지막 줄은 아직 쓰이지 않은 것이라
    어댑터가 그 앞 줄까지 돌려주고, 그것은 이 라우트에서 200 이다(ADR 0012 의 2026-09-23 이력 둘째,
    `tests/adapters/test_jsonl.py`)."""
    rows = (await client.get("/traces", headers=OPERATOR)).json()["runs"]
    single = await client.get(f"/traces/{UNREADABLE.run_id}", headers=OPERATOR)

    assert {"run_id": UNREADABLE.run_id, "reason": UNREADABLE.reason} in rows
    assert single.status_code == 500
    body = single.json()
    assert set(body) == {"code", "message", "violations", "request_id"}
    assert body["code"] == "internal_error"
    assert "traces/c2f85a90.jsonl" in body["message"]


async def test_루트를_벗어나려는_실행_식별자는_422이고_포트가_아예_불리지_않는다(
    client: AsyncClient, traces: FakeTrace
) -> None:
    """`traces/{run_id}.jsonl` 로 그대로 조립되므로 하나라도 포트에 닿으면 루트 밖을 읽는다. 404 와
    500 이 갈리는 것 자체가 임의 경로의 파일 존재 오라클이다. CLI 에서는 argv 라 신뢰 경계 안이던
    값을 HTTP 가 원격 입력으로 바꾼다. 개행과 길이도 같은 판정자가 본다."""
    for run_id in (*ESCAPING_NAMES, "7c1e2d9a%0A", "%0A7c1e2d9a", "7c1e%0A2d9a", "a" * 65):
        response = await client.get(f"/traces/{run_id}", headers=OPERATOR)

        assert response.status_code == 422, run_id
        fields = [violation["field"] for violation in response.json()["violations"]]
        assert fields == ["path.run_id"], run_id
    assert traces.reads == []


def test_경로에_거는_실행_식별자_패턴이_sdk_의_그것이고_계약에_박힌다(app: FastAPI) -> None:
    """`RunId` 는 제약 없는 NewType 이라 런타임 검증이 0 이다. 패턴은 목록이 내는 식별자에 거는 것과
    같은 것이라, 목록에서 얻은 식별자를 그대로 넘길 수 있다(스토리 24)."""
    parameters = app.openapi()["paths"]["/traces/{run_id}"]["get"]["parameters"]
    run_id = next(parameter for parameter in parameters if parameter["name"] == "run_id")

    assert run_id["schema"]["pattern"] == RUN_ID_PATTERN


def test_트레이스_상세의_타입이_이름_있는_판별_유니온이다(app: FastAPI) -> None:
    """생성 클라이언트가 `type` 하나로 항목을 가른다. 모르는 종류의 표지가 같은 판별자를 달고 한
    유니온에 들어간다(스토리 28, ADR 0010 의 2026-09-22 이력)."""
    document = app.openapi()
    schemas = document["components"]["schemas"]
    ok = document["paths"]["/traces/{run_id}"]["get"]["responses"]["200"]

    assert ok["content"]["application/json"]["schema"] == {"$ref": "#/components/schemas/Trace"}
    assert schemas["Trace"]["properties"]["events"]["items"] == {
        "$ref": "#/components/schemas/TraceEvent"
    }
    discriminator = schemas["TraceEvent"]["discriminator"]
    assert discriminator["propertyName"] == "type"
    assert discriminator["mapping"]["unknown"] == "#/components/schemas/UnknownEvent"


def test_모르는_종류의_판별자가_실제_이벤트_종류와_겹치지_않고_sdk_의_이벤트를_빠뜨리지_않는다(
    app: FastAPI,
) -> None:
    """겹치면 생성 클라이언트가 그 값의 항목을 어느 쪽으로 읽을지 모른다. 상세의 유니온이 sdk 의
    이벤트를 하나라도 빠뜨리면 그 종류가 여기서 읽히지 않는다."""
    sdk_types = set(TypeAdapter[Event](Event).json_schema()["discriminator"]["mapping"])
    mapping = app.openapi()["components"]["schemas"]["TraceEvent"]["discriminator"]["mapping"]

    assert "unknown" not in sdk_types
    assert set(mapping) == sdk_types | {"unknown"}


def test_늘_실리는_이벤트_필드는_계약에서도_required_다(app: FastAPI) -> None:
    """서버는 이벤트의 필드를 언제나 전부 싣는다. 기본값 있는 필드가 required 에서 빠지면 생성
    클라이언트가 판별자 `type` 까지 선택 필드로 받아 그것으로 항목을 가르지 못한다."""
    schemas = app.openapi()["components"]["schemas"]
    mapping = schemas["TraceEvent"]["discriminator"]["mapping"]

    for reference in mapping.values():
        name = str(reference).rsplit("/", 1)[-1]
        assert set(schemas[name]["required"]) == set(schemas[name]["properties"]), name
    assert set(schemas["Trace"]["required"]) == {"run_id", "schema_version", "events"}
    assert set(schemas["UnknownEvent"]["required"]) == {"type", "raw"}


def test_이벤트의_스키마가_전부_한_줄_설명을_싣는다(app: FastAPI) -> None:
    """이벤트가 계약에 박히므로 독스트링이 곧 생성 클라이언트의 문서다. 없으면 그 종류만 문서 없이
    나가고, 여러 줄이면 주석을 다듬는 것이 계약 변경으로 보인다(`.claude/rules/sdk.md`, PR #63 의
    claude-review 가 설명이 빠진 셋을 찾았다)."""
    schemas = app.openapi()["components"]["schemas"]
    mapping = schemas["TraceEvent"]["discriminator"]["mapping"]

    for reference in mapping.values():
        name = str(reference).rsplit("/", 1)[-1]
        description = str(schemas[name].get("description", ""))
        assert description, name
        assert "\n" not in description, name


def test_트레이스_상세의_HTTP_모양이_core_의_트레이스와_같은_필드를_든다() -> None:
    """관리 쪽 모델이 core 의 것을 옮긴 것이라 필드 목록이 두 곳이다. core 에 필드가 늘면 여기가
    빨개져 관리 쪽이 조용히 뒤처지지 않는다. 표지만 판별자 하나를 더 든다."""
    assert set(admin_traces.Trace.model_fields) == {
        field.name for field in dataclasses.fields(Trace)
    }
    assert set(admin_traces.UnknownEvent.model_fields) == {
        field.name for field in dataclasses.fields(UnknownEvent)
    } | {"type"}


# --- 요청 출처 검사(admin-login 01, ADR 0062 결정 "요청 출처 검사") ------------------------
#
# 다른 사이트나 같은 서버의 다른 페이지가 운영자의 브라우저를 빌려 관리 API와 운영자 채널을 부르면
# 403 `forbidden` 이다. `Sec-Fetch-Site` 가 있으면 `same-origin` 만 받고, 없으면 `Origin` 도 없을
# 때만 받는다(브라우저가 아닌 프로그램). 그 밖의 머리는 보지 않는다. 검사는 자격보다 앞이고
# `/health` 와 최종 사용자 경로에는 걸리지 않는다.

# (머리, 지나는가). 로그인이 필요한 경로 둘(관리 API 하나와 운영자 채널 하나)에 같은 표를 넣는다.
ORIGIN_CASES: tuple[tuple[dict[str, str], bool], ...] = (
    ({"Sec-Fetch-Site": "same-origin"}, True),
    ({"Sec-Fetch-Site": "same-origin", "Origin": "https://admin.test"}, True),
    ({"Sec-Fetch-Site": "same-site"}, False),
    ({"Sec-Fetch-Site": "cross-site"}, False),
    ({"Sec-Fetch-Site": "none"}, False),
    ({"Sec-Fetch-Site": "cross-site", "Origin": "https://evil.example"}, False),
    ({"Origin": "https://evil.example"}, False),
    ({}, True),
    ({"Sec-Fetch-Mode": "cors"}, True),
)
FORBIDDEN_CODE = "forbidden"
FORBIDDEN_TEXT = "이 요청의 출처를 받지 않는다"


@pytest.mark.parametrize(("headers", "passes"), ORIGIN_CASES)
async def test_요청_출처_검사의_사례_표가_관리_API와_운영자_채널에_같다(
    headers: dict[str, str], client: AsyncClient, *, passes: bool
) -> None:
    """지나는 요청은 자격까지 가서 그 경로의 답을 받는다(관리 200, 채널은 없는 경로라 404). 막힌
    요청은 같은 쿠키를 들고도 403 이다."""
    admin = await client.get("/plugins", headers=OPERATOR | headers)
    channel = await client.get(CHANNEL_GUARDED, headers=OPERATOR | headers)

    if passes:
        assert (admin.status_code, channel.status_code) == (200, 404)
        return
    for response in (admin, channel):
        assert response.status_code == 403
        body = response.json()
        assert body["code"] == FORBIDDEN_CODE
        assert body["message"] == FORBIDDEN_TEXT
        assert body["violations"] == []
        assert body["request_id"] == response.headers[REQUEST_ID_HEADER]


async def test_요청_출처_검사의_403_봉투는_머리의_값을_싣지_않는다(client: AsyncClient) -> None:
    headers = {"Sec-Fetch-Site": "cross-site", "Origin": "https://canary-origin.example"}

    response = await client.get("/plugins", headers=OPERATOR | headers)

    assert response.status_code == 403
    assert "canary-origin" not in response.text
    assert "cross-site" not in response.text
    assert "www-authenticate" not in response.headers


async def test_요청_출처_검사는_자격보다_먼저라_로그인이_없어도_출처가_틀리면_403이다(
    client: AsyncClient,
) -> None:
    """`Origin` 이 있고 로그인이 없는 요청은 401 이 아니라 403 이다. 어느 경로가 로그인을 요구하는지
    다른 사이트에 알리지 않는다. 출처가 맞고 로그인이 없으면 지금처럼 401 이다."""
    foreign = await client.get("/plugins", headers={"Origin": "https://evil.example"})
    plain = await client.get("/plugins")
    same = await client.get("/plugins", headers={"Sec-Fetch-Site": "same-origin"})

    assert (foreign.status_code, plain.status_code, same.status_code) == (403, 401, 401)


async def test_요청_출처_검사는_없는_경로에도_걸려_404가_아니라_403이다(
    client: AsyncClient,
) -> None:
    response = await client.get(GUARDED, headers={"Origin": "https://evil.example"})

    assert response.status_code == 403


async def test_요청_출처_검사는_health_와_최종_사용자_경로에는_걸리지_않는다(
    stderr: io.StringIO,
) -> None:
    """`Origin` 과 `Sec-Fetch-Site: cross-site` 가 있어도 `/health` 는 200 이고, 최종 사용자 경로는
    토큰이 없으면 401, 맞는 토큰이면 라우팅까지 가며 허용 출처의 CORS 헤더가 지금처럼 붙는다."""
    app = _signed_app(stderr)
    foreign = {"Origin": ORIGIN_A, "Sec-Fetch-Site": "cross-site"}
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://site.test") as c:
        health = await c.get("/health", headers=foreign)
        refused = await c.get(END_USER_GUARDED, headers=foreign)
        routed = await c.get(END_USER_GUARDED, headers=foreign | bearer(sign(KEY_A1, _good())))
        preflight = await c.options(END_USER_GUARDED, headers=_preflight(ORIGIN_A))

    assert health.status_code == 200
    assert refused.status_code == 401
    assert routed.status_code == 404
    assert routed.headers[ALLOW_ORIGIN] == ORIGIN_A
    assert preflight.status_code == 200


async def test_접두사를_문자열로만_공유하는_경로에는_검사가_걸린다(client: AsyncClient) -> None:
    """검사의 면 가르기도 경로 조각 단위다. `/end-userx` 와 `/healthz` 는 운영자 경로다."""
    foreign = {"Origin": "https://evil.example"}

    lookalike = await client.get("/end-userx", headers=OPERATOR | foreign)
    health_like = await client.get("/health/", headers=OPERATOR | foreign)

    assert lookalike.status_code == 403
    assert health_like.status_code == 403


async def test_출처_머리가_없는_OPTIONS_는_검사를_지나_운영자_경로에서_인증의_401이다(
    client: AsyncClient,
) -> None:
    """`Origin` 도 `Sec-Fetch-Site` 도 없는 `OPTIONS` 는 브라우저가 아닌 프로그램의 요청이다. 출처
    검사를 지나 인증이 받으므로 403 이 아니라 401 이다(CORS 독스트링과 `http.md` 가 말한 갈래)."""
    for path in ("/plugins", CHANNEL_PREFIX):
        response = await client.options(path)
        assert response.status_code == 401, path


async def test_인증_없이_열린_경로의_목록이_늘어도_그_경로는_출처_검사를_받는다(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    """검사는 `/health` 를 이름으로 뺀다. 인증 없이 열린 경로(`PUBLIC_PATHS`)가 로그인 같은 경로로
    늘어도 그 경로는 다른 사이트가 부를 수 없어야 한다(ADR 0011 2026-11-15 이력)."""
    monkeypatch.setattr(auth_module, "PUBLIC_PATHS", frozenset({"/health", "/opened-later"}))

    foreign = await client.get("/opened-later", headers={"Origin": "https://evil.example"})
    same = await client.get("/opened-later", headers={"Sec-Fetch-Site": "same-origin"})

    # 막히지 않은 쪽은 인증을 지나 라우터에 닿아 이 경로가 없다는 404 가 된다.
    assert (foreign.status_code, same.status_code) == (403, 404)


def test_403은_운영자_경로_전부가_문서에_적고_health_와_최종_사용자_경로는_적지_않는다(
    app: FastAPI,
) -> None:
    """내는 쪽(검사)과 적는 쪽(문서)이 같은 티켓에 있어야 계약 밖의 403 이 나가지 않는다."""
    operations = _documented_operations(app)
    paths = app.openapi()["paths"]
    assert operations, "경로가 없으면 이 전수 검사는 403 을 한 번도 재지 않는다"

    for method, path in operations:
        responses = paths[path][method.lower()]["responses"]
        # 로그인과 첫 계정 확인은 인증 없이 열리지만 출처 검사는 받으므로 403 을 문서에 적는다
        checked = path != "/health" and _surface_of(path) != "end_user"
        assert ("403" in responses) is checked, (method, path)
        if checked:
            reference = responses["403"]["content"]["application/json"]["schema"]["$ref"]
            assert str(reference).endswith("/ErrorEnvelope"), (method, path)


def test_429를_내는_라우트는_최종_사용자_경로의_넷_그대로다(app: FastAPI) -> None:
    """이 기능은 429 를 내지 않는다. 403 을 더해도 429 의 봉투와 라우트 수는 바뀌지 않는다."""
    paths = app.openapi()["paths"]
    emitting = sorted(
        (method.upper(), path)
        for path, operations in paths.items()
        for method, operation in operations.items()
        if "429" in operation["responses"]
    )

    assert len(emitting) == 4
    assert all(_surface_of(path) == "end_user" for _, path in emitting)


# --- 백업 목록, '지금 백업', 지우기(ops-backup-upgrade 06) ---------------------------------------
#
# 포트는 가짜(`tests/fake_backups.py`)이고 규칙은 진짜가 돈다. 시각은 앱이 받은 시계가 정한다.

SYSTEM_ADMIN = operator_cookie("system_admin")
BACKUP_TIME = "20261201T030000Z"
BACKUP = f"agent-os-backup-{BACKUP_TIME}"
SECOND_BACKUP = "agent-os-backup-20261202T030000Z"
# `StillClock(NOW)` 가 가리키는 때에 '지금 백업' 이 짓는 이름
NOW_BACKUP = "agent-os-backup-20261005T120000Z"
BUSY_TEXT = "다른 백업이나 복원이 도는 중이다."


def _manifest_text(started: str, kind: str = "command") -> str:
    return json.dumps(
        {
            "format": 1,
            "side": "agent-os",
            "product_version": "0.1.0",
            "schema_revision": "0003",
            "trace_format": "3",
            "contents": ["manifest.json"],
            "started_at": started,
            "trigger": {"kind": kind},
        }
    )


def _tar_file(name: str, started: str, finished: str, size: int = 2048) -> FakeFile:
    return FakeFile(
        f"{name}.tar",
        size=size,
        head=_manifest_text(started),
        finished=json.dumps({"finished_at": finished}),
    )


def _failed_file(stem: str, started: str, reason: str = "디스크에 자리가 없다.") -> FakeFile:
    record = json.dumps(
        {
            "format": 1,
            "side": "agent-os",
            "started_at": started,
            "finished_at": started,
            "trigger": {"kind": "now"},
            "reason": reason,
        }
    )
    return FakeFile(f"{stem}.failed.json", size=len(record), head=record)


def _backup_app(
    volume: BackupVolume, stderr: io.StringIO, *, clock: Clock | None = None
) -> FastAPI:
    return _admin_app(
        plugins=FakePlugins(rows=()),
        trace=FakeTrace(rows=(), traces=()),
        stderr=stderr,
        clock=clock,
        backups=volume,
    )


@contextlib.asynccontextmanager
async def _serving(app: FastAPI) -> AsyncGenerator[AsyncClient]:
    """앱의 수명을 열고 그 안에서 요청을 보내는 클라이언트. '지금 백업' 은 수명이 소유한다."""
    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://admin.test") as opened:
            yield opened


async def _until(check: Callable[[], bool], what: str, *, seconds: float = 10.0) -> None:
    deadline = time.monotonic() + seconds
    while not check():
        assert time.monotonic() < deadline, f"기다린 일이 일어나지 않았다: {what}"
        await asyncio.sleep(0.01)


def _two_months() -> list[FakeFile]:
    return [
        _tar_file(BACKUP, "2026-12-01T03:00:00Z", "2026-12-01T03:00:20Z", size=3000),
        _tar_file(SECOND_BACKUP, "2026-12-02T03:00:00Z", "2026-12-02T03:01:00Z", size=5000),
        FakeFile("notes.txt", size=999),
    ]


async def test_백업_경로는_시스템_관리자만_되고_관리자는_403_로그인_없으면_401이다(
    stderr: io.StringIO,
) -> None:
    volume = FakeBackups(_two_months())
    admin = operator_cookie("admin")
    async with _serving(_backup_app(volume, stderr)) as c:
        for method, path in (
            ("GET", "/backups"),
            ("POST", "/backups"),
            ("DELETE", f"/backups/{BACKUP}"),
        ):
            allowed = await c.request(method, path, headers=SYSTEM_ADMIN)
            refused = await c.request(method, path, headers=admin)
            anonymous = await c.request(method, path)
            assert allowed.status_code in (200, 202, 204), (method, allowed.text)
            assert refused.status_code == 403, method
            assert refused.json()["code"] == "forbidden"
            assert anonymous.status_code == 401, method
            await _until(lambda: not volume.locked, "'지금 백업' 이 끝난다")


async def test_권한은_형식보다_먼저_보므로_관리자에게는_꼴이_틀린_이름도_질의도_403이다(
    stderr: io.StringIO,
) -> None:
    volume = FakeBackups(_two_months())
    admin = operator_cookie("admin")
    async with _serving(_backup_app(volume, stderr)) as c:
        bad_name = await c.delete("/backups/not-a-backup", headers=admin)
        bad_limit = await c.get("/backups?limit=0", headers=admin)
        bad_cursor = await c.get("/backups?after=!!", headers=admin)
    assert (bad_name.status_code, bad_limit.status_code, bad_cursor.status_code) == (403, 403, 403)
    assert volume.calls == []


async def test_목록은_시작한_때의_내림차순으로_행의_모양과_요약을_준다(
    stderr: io.StringIO,
) -> None:
    volume = FakeBackups(_two_months(), free=12345)
    async with _serving(_backup_app(volume, stderr)) as c:
        response = await c.get("/backups", headers=SYSTEM_ADMIN)

    assert response.status_code == 200
    body = response.json()
    assert [row["name"] for row in body["backups"]] == [SECOND_BACKUP, BACKUP]
    assert body["backups"][0] == {
        "name": SECOND_BACKUP,
        "started_at": "2026-12-02T03:00:00Z",
        "finished_at": "2026-12-02T03:01:00Z",
        "trigger": {"kind": "command"},
        "size_bytes": 5000,
        "status": "succeeded",
        "reason": None,
    }
    assert body["next_cursor"] is None
    assert body["summary"] == {"count": 2, "total_bytes": 8000, "free_bytes": 12345}
    assert response.headers["x-request-id"]


async def test_목록의_쪽_나누기는_불투명_커서로_이어지고_요약은_쪽과_상관없다(
    stderr: io.StringIO,
) -> None:
    files = [
        _tar_file(
            f"agent-os-backup-202612{day:02d}T030000Z",
            f"2026-12-{day:02d}T03:00:00Z",
            f"2026-12-{day:02d}T03:00:05Z",
            size=100,
        )
        for day in range(1, 6)
    ]
    volume = FakeBackups(files)
    async with _serving(_backup_app(volume, stderr)) as c:
        first = (await c.get("/backups?limit=2", headers=SYSTEM_ADMIN)).json()
        second = (
            await c.get(f"/backups?limit=2&after={first['next_cursor']}", headers=SYSTEM_ADMIN)
        ).json()
        third = (
            await c.get(f"/backups?limit=2&after={second['next_cursor']}", headers=SYSTEM_ADMIN)
        ).json()

    names = [row["name"] for page in (first, second, third) for row in page["backups"]]
    assert names == [f"agent-os-backup-202612{day:02d}T030000Z" for day in range(5, 0, -1)]
    assert [len(page["backups"]) for page in (first, second, third)] == [2, 2, 1]
    # 받은 행이 limit 개일 때만 다음 커서를 준다
    assert first["next_cursor"] and second["next_cursor"] and third["next_cursor"] is None
    for page in (first, second, third):
        assert page["summary"]["count"] == 5
        assert page["summary"]["total_bytes"] == 500


@pytest.mark.parametrize(
    "query",
    ["limit=0", f"limit={MAX_LIMIT + 1}", "after=!!", "after=bm90LWEtY3Vyc29y", "after="],
)
async def test_목록의_질의가_틀리면_422이고_커서의_위반은_query_after다(
    stderr: io.StringIO, query: str
) -> None:
    volume = FakeBackups(_two_months())
    async with _serving(_backup_app(volume, stderr)) as c:
        response = await c.get(f"/backups?{query}", headers=SYSTEM_ADMIN)

    assert response.status_code == 422
    assert response.json()["code"] == "invalid_request"
    fields = {violation["field"] for violation in response.json()["violations"]}
    assert fields <= {"query.after", "query.limit"}
    assert "files" not in volume.calls


async def test_실패한_행과_읽지_못하는_행과_백업_중인_행이_목록에_보인다(
    stderr: io.StringIO,
) -> None:
    partial = FakeFile(
        f"{BACKUP}.tar.partial", size=77, head=_manifest_text("2026-12-01T03:00:00Z")
    )
    volume = FakeBackups(
        [
            partial,
            _failed_file("agent-os-backup-20261203T030000Z", "2026-12-03T03:00:00Z"),
            FakeFile("agent-os-backup-20261204T030000Z.tar", size=9, head=None),
            FakeFile("agent-os-backup-20261205T030000Z.failed.json", size=9, head="not json"),
        ],
        locked=True,  # 다른 쪽이 만드는 중이라 치우지 않는다
    )
    async with _serving(_backup_app(volume, stderr)) as c:
        rows = (await c.get("/backups", headers=SYSTEM_ADMIN)).json()["backups"]

    by_name = {row["name"]: row for row in rows}
    running = by_name[BACKUP]
    assert running["status"] == "running"
    assert running["finished_at"] is None and running["size_bytes"] is None
    failed = by_name["agent-os-backup-20261203T030000Z"]
    assert failed["status"] == "failed"
    assert failed["size_bytes"] is None
    assert failed["reason"] == "디스크에 자리가 없다."
    assert failed["trigger"] == {"kind": "now"}
    for unreadable, reason, started in (
        ("agent-os-backup-20261204T030000Z", "머리 정보를 읽지 못했다.", "2026-12-04T03:00:00Z"),
        ("agent-os-backup-20261205T030000Z", "기록을 읽지 못했다.", "2026-12-05T03:00:00Z"),
    ):
        row = by_name[unreadable]
        assert row["status"] == "failed" and row["reason"] == reason
        assert row["trigger"] is None and row["finished_at"] is None
        assert row["size_bytes"] is None
        # 시작한 때는 이름의 시각이다
        assert row["started_at"] == started


async def test_목록은_읽기_전에_남은_partial을_치워_실패의_기록으로_바꾼다(
    stderr: io.StringIO,
) -> None:
    partial = FakeFile(
        f"{BACKUP}.tar.partial", size=77, head=_manifest_text("2026-12-01T03:00:00Z")
    )
    volume = FakeBackups([partial])
    async with _serving(_backup_app(volume, stderr)) as c:
        rows = (await c.get("/backups", headers=SYSTEM_ADMIN)).json()["backups"]

    assert [(row["name"], row["status"]) for row in rows] == [(BACKUP, "failed")]
    assert rows[0]["reason"] == "만드는 중에 서버나 명령이 꺼졌다."
    assert rows[0]["trigger"] == {"kind": "command"}
    # 치우기가 읽기보다 앞서고 잠금은 바로 풀린다. 앞섬은 치우기가 읽는 `files`가 아니라 행을 읽는
    # 마지막 `files`와 견준다
    last_read = len(volume.calls) - 1 - volume.calls[::-1].index("files")
    assert volume.calls.index("remove_partial") < last_read
    assert volume.locked is False


async def test_치우기가_잠금을_쥐지_못하면_남은_partial은_백업_중인_행으로_남는다(
    stderr: io.StringIO,
) -> None:
    partial = FakeFile(
        f"{BACKUP}.tar.partial", size=77, head=_manifest_text("2026-12-01T03:00:00Z")
    )
    volume = FakeBackups([partial], locked=True)
    async with _serving(_backup_app(volume, stderr)) as c:
        rows = (await c.get("/backups", headers=SYSTEM_ADMIN)).json()["backups"]

    assert [(row["name"], row["status"]) for row in rows] == [(BACKUP, "running")]
    assert "remove_partial" not in volume.calls
    assert volume.locked is True  # 남의 잠금을 건드리지 않았다


async def test_지금_백업은_202와_그_이름을_바로_주고_백업은_따로_돌아_끝난다(
    stderr: io.StringIO,
) -> None:
    volume = FakeBackups()
    async with _serving(_backup_app(volume, stderr)) as c:
        response = await c.post("/backups", headers=SYSTEM_ADMIN)
        assert response.status_code == 202
        assert response.json() == {"name": NOW_BACKUP}
        await _until(lambda: volume.released == 1, "백업이 끝나 잠금이 풀린다")
        rows = (await c.get("/backups", headers=SYSTEM_ADMIN)).json()["backups"]

    assert volume.created == [NOW_BACKUP]
    assert json.loads(volume.manifests[0])["trigger"] == {"kind": "now"}
    assert json.loads(volume.manifests[0])["product_version"] == BACKUP_INPUTS.product_version
    assert volume.create_inputs == [(BACKUP_INPUTS.plugins_root, BACKUP_INPUTS.traces)]
    assert [(row["name"], row["status"], row["trigger"]) for row in rows] == [
        (NOW_BACKUP, "succeeded", {"kind": "now"})
    ]
    assert stderr.getvalue() == ""


async def test_지금_백업은_돌고_있는_백업과_겹치면_409이고_끝나면_다시_된다(
    stderr: io.StringIO,
) -> None:
    gate = threading.Event()
    volume = FakeBackups(hold_create=gate)
    clock = StillClock(NOW)
    async with _serving(_backup_app(volume, stderr, clock=clock)) as c:
        try:
            first = await c.post("/backups", headers=SYSTEM_ADMIN)
            await _until(lambda: volume.created == [NOW_BACKUP], "백업이 시작된다")
            second = await c.post("/backups", headers=SYSTEM_ADMIN)
        finally:
            gate.set()
        await _until(lambda: volume.released == 1, "첫 백업이 끝난다")
        clock.at = NOW + timedelta(seconds=30)
        third = await c.post("/backups", headers=SYSTEM_ADMIN)

    assert first.status_code == 202
    assert second.status_code == 409
    assert second.json()["code"] == "conflict"
    assert second.json()["message"] == BUSY_TEXT
    assert volume.created[:1] == [NOW_BACKUP]
    assert third.status_code == 202
    assert third.json() == {"name": "agent-os-backup-20261005T120030Z"}


async def test_서버가_내려가도_도구가_도는_동안은_잠금을_쥐고_도구가_끝나면_푼다(
    stderr: io.StringIO,
) -> None:
    gate = threading.Event()
    volume = FakeBackups(hold_create=gate)
    try:
        async with _serving(_backup_app(volume, stderr)) as c:
            response = await c.post("/backups", headers=SYSTEM_ADMIN)
            await _until(lambda: volume.created == [NOW_BACKUP], "도구가 돌기 시작한다")
        # 수명이 닫혔다. 스레드는 되돌릴 수 없어 도구는 아직 돌고, 그 사이 다른 프로세스가 남은
        # `.partial`을 치우지 못하게 잠금은 그대로다
        assert response.status_code == 202
        assert volume.locked is True
        assert volume.released == 0
    finally:
        gate.set()
    await _until(lambda: volume.released == 1, "도구가 끝나 잠금이 풀린다")
    assert volume.locked is False


async def test_서버가_내려가기_전에_시작하지_못한_작업은_잠금을_풀고_사라진다(
    stderr: io.StringIO,
) -> None:
    volume = FakeBackups()
    admin = BackupAdmin(volume=volume, clock=StillClock(NOW), inputs=BACKUP_INPUTS, stderr=stderr)
    async with admin.lifespan():
        started = await admin.start()
    # 수명이 닫혀 작업이 스레드를 부르기 전에 취소됐거나, 부른 뒤라면 끝까지 돌았다.
    # 어느 쪽이든 잠금은 남지 않고 오류도 없다
    assert started == StartedBackup(name=NOW_BACKUP)
    await _until(lambda: volume.locked is False, "잠금이 남지 않는다")
    assert volume.created in ([], [NOW_BACKUP])
    assert stderr.getvalue() == ""


async def test_지금_백업이_잠금을_쥐지_못하면_409이고_백업을_만들지_않는다(
    stderr: io.StringIO,
) -> None:
    volume = FakeBackups(locked=True)  # 서버 명령이나 복원이 쥐고 있다
    async with _serving(_backup_app(volume, stderr)) as c:
        response = await c.post("/backups", headers=SYSTEM_ADMIN)

    assert response.status_code == 409
    assert response.json()["message"] == BUSY_TEXT
    assert volume.created == []
    assert volume.locked is True


async def test_지금_백업이_실패하면_실패의_기록이_목록에_남고_도구의_글은_서버_기록에만_간다(
    stderr: io.StringIO,
) -> None:
    tool_error = "\n".join(f"pg_dump 줄 {number}" for number in range(1, 31))
    volume = FakeBackups(create_step="database", create_exit_code=1, create_tool_error=tool_error)
    async with _serving(_backup_app(volume, stderr)) as c:
        response = await c.post("/backups", headers=SYSTEM_ADMIN)
        await _until(lambda: volume.released == 1, "실패한 백업이 끝난다")
        listing = await c.get("/backups", headers=SYSTEM_ADMIN)

    assert response.status_code == 202
    rows = listing.json()["backups"]
    assert [(row["name"], row["status"]) for row in rows] == [(NOW_BACKUP, "failed")]
    assert rows[0]["reason"] == "데이터베이스를 내보내지 못했다(종료 코드 1)."
    assert "pg_dump" not in listing.text and "pg_dump" not in response.text
    logged = stderr.getvalue()
    assert "pg_dump 줄 30" in logged and "pg_dump 줄 11" in logged
    assert "pg_dump 줄 10\n" not in logged


@pytest.mark.parametrize("text", ["+/8", "abc=", "가나다", "", "a" * 3000])
def test_백업_커서의_해독은_문자_집합이_틀리면_혼자서도_거절한다(text: str) -> None:
    with pytest.raises(ValueError):
        admin_backups.decode_cursor(text)


@pytest.mark.parametrize("started_at", ["0001-01-01T00:00:00+01:00", "9999-12-31T23:59:59-01:00"])
def test_백업_커서의_시각이_UTC로_옮기면_범위를_벗어나면_거절한다(started_at: str) -> None:
    """문자 집합과 JSON 모양은 맞지만 UTC로 옮기면 날짜 범위를 벗어나는 시각이다. 예외가
    `OverflowError`로 새면 422가 아니라 500이 된다."""
    body = json.dumps({"started_at": started_at, "name": BACKUP}).encode()

    with pytest.raises(ValueError):
        admin_backups.decode_cursor(admin_traces.b64url_encode(body))


def test_이름_패턴이_받는_가장_긴_이름의_커서도_커서의_길이_제한_안이다() -> None:
    """이름이 그대로 커서에 실린다. 이름 패턴이 이 제한을 넘는 이름을 받으면 그 이름이 쪽의 끝 행일
    때 목록이 500으로 끝난다."""
    name = "agent-os-backup-99991231T235959Z-9999"
    assert re.fullmatch(BACKUP_NAME_PATTERN, name)

    cursor = admin_backups.encode_cursor(
        BackupCursor(started_at=datetime(9999, 12, 31, 23, 59, 59, tzinfo=UTC), name=name)
    )

    assert re.fullmatch(CURSOR_PATTERN, cursor)


async def test_지우기는_그_이름의_tar_하나만_지우고_204다(stderr: io.StringIO) -> None:
    volume = FakeBackups(_two_months())
    async with _serving(_backup_app(volume, stderr)) as c:
        response = await c.delete(f"/backups/{BACKUP}", headers=SYSTEM_ADMIN)
        rows = (await c.get("/backups", headers=SYSTEM_ADMIN)).json()["backups"]

    assert response.status_code == 204
    assert response.content == b""
    assert volume.removed == [f"{BACKUP}.tar"]
    assert [row["name"] for row in rows] == [SECOND_BACKUP]


async def test_없는_이름의_지우기는_404이고_백업_중이면_409이고_포트의_지우기는_불리지_않는다(
    stderr: io.StringIO,
) -> None:
    partial = FakeFile(
        f"{BACKUP}.tar.partial", size=77, head=_manifest_text("2026-12-01T03:00:00Z")
    )
    volume = FakeBackups([partial])
    async with _serving(_backup_app(volume, stderr)) as c:
        absent = await c.delete(f"/backups/{SECOND_BACKUP}", headers=SYSTEM_ADMIN)
        running = await c.delete(f"/backups/{BACKUP}", headers=SYSTEM_ADMIN)

    assert absent.status_code == 404
    assert absent.json()["code"] == "not_found"
    assert running.status_code == 409
    assert running.json()["code"] == "conflict"
    assert volume.removed == []


async def test_지우기는_치우기를_부르지_않아_남은_partial은_목록을_한_번_읽은_뒤에야_지울_수_있다(
    stderr: io.StringIO,
) -> None:
    partial = FakeFile(
        f"{BACKUP}.tar.partial", size=77, head=_manifest_text("2026-12-01T03:00:00Z")
    )
    volume = FakeBackups([partial])
    async with _serving(_backup_app(volume, stderr)) as c:
        before = await c.delete(f"/backups/{BACKUP}", headers=SYSTEM_ADMIN)
        assert "try_lock" not in volume.calls and "remove_partial" not in volume.calls
        await c.get("/backups", headers=SYSTEM_ADMIN)
        after = await c.delete(f"/backups/{BACKUP}", headers=SYSTEM_ADMIN)

    assert before.status_code == 409
    assert after.status_code == 204
    assert volume.removed == [f"{BACKUP}.failed.json"]


@pytest.mark.parametrize(
    "name",
    [
        "not-a-backup",
        f"{BACKUP}-0",
        f"{BACKUP}.tar",
        "agent-os-backup-20261201T03000Z",
        "%2e%2e%2fsecret",
        f"{BACKUP}%0a",
        f"{BACKUP}%2f..%2f..%2fetc",
    ],
)
async def test_꼴이_틀린_이름의_지우기는_422이고_포트가_불리지_않는다(
    stderr: io.StringIO, name: str
) -> None:
    volume = FakeBackups(_two_months())
    async with _serving(_backup_app(volume, stderr)) as c:
        response = await c.delete(f"/backups/{name}", headers=SYSTEM_ADMIN)

    assert response.status_code == 422
    assert {v["field"] for v in response.json()["violations"]} == {"path.name"}
    assert volume.calls == [] and volume.removed == []


async def test_같은_초의_기록_셋은_세_행으로_보이고_지우기는_이름_하나만_지운다(
    stderr: io.StringIO,
) -> None:
    started = "2026-12-01T03:00:00Z"
    volume = FakeBackups(
        [
            _tar_file(BACKUP, started, started),
            _failed_file(f"{BACKUP}-2", started),
            _failed_file(f"{BACKUP}-3", started),
        ]
    )
    async with _serving(_backup_app(volume, stderr)) as c:
        rows = (await c.get("/backups", headers=SYSTEM_ADMIN)).json()["backups"]
        deleted = await c.delete(f"/backups/{BACKUP}-2", headers=SYSTEM_ADMIN)
        left = (await c.get("/backups", headers=SYSTEM_ADMIN)).json()["backups"]

    assert [row["name"] for row in rows] == [f"{BACKUP}-3", f"{BACKUP}-2", BACKUP]
    assert deleted.status_code == 204
    assert volume.removed == [f"{BACKUP}-2.failed.json"]
    assert [row["name"] for row in left] == [f"{BACKUP}-3", BACKUP]


def test_백업_경로의_계약은_202와_세_경로와_이름_패턴을_싣는다(app: FastAPI) -> None:
    paths = app.openapi()["paths"]
    assert paths["/backups"]["post"]["responses"]["202"]
    assert "200" in paths["/backups"]["get"]["responses"]
    assert "204" in paths["/backups/{name}"]["delete"]["responses"]
    parameter = paths["/backups/{name}"]["delete"]["parameters"][0]
    assert (
        parameter["schema"]["pattern"] == "^agent-os-backup-[0-9]{8}T[0-9]{6}Z(-[1-9][0-9]{0,3})?$"
    )
    for operation in (paths["/backups"]["post"], paths["/backups/{name}"]["delete"]):
        assert "409" in operation["responses"]


# --- 백업 예약: 목록, 만들기, 고치기, 켜고 끄기, 지우기, 미리 보기(ops-backup-upgrade 07) ---------
#
# 포트는 가짜(`tests/fake_schedules.py`, `tests/fake_backups.py`)이고 규칙은 진짜가 돈다. 시각은
# 앱이 받은 시계(`StillClock`)가 정한다. `NOW`는 2026-10-05 12:00 UTC(서울은 21:00)다.

SCHEDULE_ID = UUID("11111111-1111-4111-8111-111111111111")
OTHER_SCHEDULE_ID = UUID("22222222-2222-4222-8222-222222222222")
THIRD_SCHEDULE_ID = UUID("33333333-3333-4333-8333-333333333333")
DAILY_SEOUL = {"cron": "0 3 * * *", "timezone": "Asia/Seoul", "keep": 8}
FIELDS_TEXT = "다섯 칸이 아니다. 분 시 일 월 요일로 적는다."
UNREADABLE_TEXT = "읽을 수 없는 표현식이다. 분 시 일 월 요일로 적는다."
UNKNOWN_ZONE_TEXT = "모르는 시간대다."
# NOW 다음의 서울 03:00(UTC로 2026-10-05 18:00)
SEOUL_NEXT_UTC = datetime(2026, 10, 5, 18, 0, tzinfo=UTC)


def _schedule_row(
    schedule_id: UUID = SCHEDULE_ID,
    *,
    cron: str = "0 3 * * *",
    timezone: str = "Asia/Seoul",
    keep: int = 8,
    enabled: bool = True,
    next_run_at: datetime | None = SEOUL_NEXT_UTC,
    created_at: datetime = datetime(2026, 10, 1, 0, 0, tzinfo=UTC),
) -> FakeScheduleRow:
    return FakeScheduleRow(
        id=schedule_id,
        cron=cron,
        timezone=timezone,
        keep=keep,
        enabled=enabled,
        next_run_at=next_run_at if enabled else None,
        created_at=created_at,
        updated_at=created_at,
    )


def _schedule_app(
    schedules: ScheduleStore,
    stderr: io.StringIO,
    *,
    volume: BackupVolume | None = None,
    clock: Clock | None = None,
) -> FastAPI:
    return _admin_app(
        plugins=FakePlugins(rows=()),
        trace=FakeTrace(rows=(), traces=()),
        stderr=stderr,
        clock=clock,
        backups=volume or FakeBackups(),
        schedules=schedules,
    )


@contextlib.asynccontextmanager
async def _unwatched(app: FastAPI) -> AsyncGenerator[AsyncClient]:
    """수명을 열지 않고 요청만 보내는 클라이언트. 수명을 열면 지켜보는 작업이 떠서 같은 예약 표를
    부르므로, 경로가 표를 건드렸는지(`store.calls`)를 재는 시험은 이쪽을 쓴다."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://admin.test") as opened:
        yield opened


def _violations(response: httpx.Response) -> list[tuple[str, str]]:
    return [(item["field"], item["message"]) for item in response.json()["violations"]]


async def test_예약_경로_여섯은_시스템_관리자만_되고_관리자는_403_로그인_없으면_401이다(
    stderr: io.StringIO,
) -> None:
    store = FakeSchedules({SCHEDULE_ID: _schedule_row()})
    admin = operator_cookie("admin")
    base = "/backup-schedules"
    cases: list[tuple[str, str, dict[str, object] | None, int]] = [
        ("GET", base, None, 200),
        ("POST", base, dict(DAILY_SEOUL), 201),
        ("POST", f"{base}/preview", {"cron": "0 3 * * *", "timezone": "UTC"}, 200),
        ("PUT", f"{base}/{SCHEDULE_ID}", dict(DAILY_SEOUL), 200),
        ("PUT", f"{base}/{SCHEDULE_ID}/enabled", {"enabled": False}, 204),
        ("DELETE", f"{base}/{SCHEDULE_ID}", None, 204),
    ]
    async with _serving(_schedule_app(store, stderr)) as c:
        for method, path, body, expected in cases:
            allowed = await c.request(method, path, headers=SYSTEM_ADMIN, json=body)
            refused = await c.request(method, path, headers=admin, json=body)
            anonymous = await c.request(method, path, json=body)
            assert allowed.status_code == expected, (method, path, allowed.text)
            assert refused.status_code == 403, (method, path)
            assert refused.json()["code"] == "forbidden"
            assert anonymous.status_code == 401, (method, path)


async def test_예약_경로의_권한은_형식보다_먼저_보므로_관리자에게는_틀린_번호도_본문도_403이다(
    stderr: io.StringIO,
) -> None:
    store = FakeSchedules()
    admin = operator_cookie("admin")
    async with _unwatched(_schedule_app(store, stderr)) as c:
        responses = [
            await c.put("/backup-schedules/not-a-uuid", headers=admin, json={"nope": 1}),
            await c.put("/backup-schedules/not-a-uuid/enabled", headers=admin, json={}),
            await c.delete("/backup-schedules/not-a-uuid", headers=admin),
            await c.post("/backup-schedules", headers=admin, json={"cron": "@daily"}),
            await c.post("/backup-schedules/preview", headers=admin, json={}),
        ]
    assert [response.status_code for response in responses] == [403] * 5
    assert store.calls == []


async def test_예약을_만들면_켜진_채_서고_다음_실행은_그_시간대로_지금부터_센_때다(
    stderr: io.StringIO,
) -> None:
    store = FakeSchedules()
    async with _serving(_schedule_app(store, stderr)) as c:
        created = await c.post("/backup-schedules", headers=SYSTEM_ADMIN, json=DAILY_SEOUL)
        listed = await c.get("/backup-schedules", headers=SYSTEM_ADMIN)

    assert created.status_code == 201
    body = created.json()
    assert UUID(body.pop("id")) in store.rows
    assert body == {
        "cron": "0 3 * * *",
        "timezone": "Asia/Seoul",
        "keep": 8,
        "enabled": True,
        "next_run": "2026-10-06T03:00:00+09:00",
        "last": None,
        "missed_at": None,
    }
    stored = next(iter(store.rows.values()))
    assert stored.enabled is True
    assert stored.next_run_at == SEOUL_NEXT_UTC
    assert stored.created_at == NOW
    assert [row["cron"] for row in listed.json()["schedules"]] == ["0 3 * * *"]


async def test_목록은_만든_차례로_모든_예약을_쪽_나누기_없이_준다(stderr: io.StringIO) -> None:
    store = FakeSchedules(
        {
            OTHER_SCHEDULE_ID: _schedule_row(
                OTHER_SCHEDULE_ID, cron="30 4 * * 1", created_at=datetime(2026, 10, 2, tzinfo=UTC)
            ),
            SCHEDULE_ID: _schedule_row(),
        }
    )
    async with _serving(_schedule_app(store, stderr)) as c:
        response = await c.get("/backup-schedules", headers=SYSTEM_ADMIN)

    assert response.status_code == 200
    body = response.json()
    assert set(body) == {"schedules"}
    assert [row["id"] for row in body["schedules"]] == [str(SCHEDULE_ID), str(OTHER_SCHEDULE_ID)]
    assert set(body["schedules"][0]) == {
        "id",
        "cron",
        "timezone",
        "keep",
        "enabled",
        "next_run",
        "last",
        "missed_at",
    }


async def test_예약이_없으면_빈_목록이다(stderr: io.StringIO) -> None:
    async with _serving(_schedule_app(FakeSchedules(), stderr)) as c:
        response = await c.get("/backup-schedules", headers=SYSTEM_ADMIN)
    assert response.json() == {"schedules": []}


async def test_예약을_고치면_켜진_예약의_다음_실행을_지금부터_다시_센다(
    stderr: io.StringIO,
) -> None:
    store = FakeSchedules({SCHEDULE_ID: _schedule_row()})
    changed = {"cron": "15 6 * * *", "timezone": "America/New_York", "keep": 3}
    async with _serving(_schedule_app(store, stderr)) as c:
        response = await c.put(
            f"/backup-schedules/{SCHEDULE_ID}", headers=SYSTEM_ADMIN, json=changed
        )

    assert response.status_code == 200
    body = response.json()
    assert (body["cron"], body["timezone"], body["keep"], body["enabled"]) == (
        "15 6 * * *",
        "America/New_York",
        3,
        True,
    )
    assert body["next_run"] == "2026-10-06T06:15:00-04:00"
    assert store.rows[SCHEDULE_ID].next_run_at == datetime(2026, 10, 6, 10, 15, tzinfo=UTC)


async def test_꺼진_예약을_고쳐도_다음_실행은_빈_채_꺼져_있다(stderr: io.StringIO) -> None:
    store = FakeSchedules({SCHEDULE_ID: _schedule_row(enabled=False)})
    async with _serving(_schedule_app(store, stderr)) as c:
        response = await c.put(
            f"/backup-schedules/{SCHEDULE_ID}", headers=SYSTEM_ADMIN, json=DAILY_SEOUL | {"keep": 2}
        )
    body = response.json()
    assert (body["enabled"], body["next_run"], body["keep"]) == (False, None, 2)
    assert store.rows[SCHEDULE_ID].next_run_at is None


async def test_없는_예약은_고치기와_켜고_끄기와_지우기_모두_404다(stderr: io.StringIO) -> None:
    store = FakeSchedules({SCHEDULE_ID: _schedule_row()})
    missing = f"/backup-schedules/{OTHER_SCHEDULE_ID}"
    async with _serving(_schedule_app(store, stderr)) as c:
        put = await c.put(missing, headers=SYSTEM_ADMIN, json=DAILY_SEOUL)
        enabled = await c.put(f"{missing}/enabled", headers=SYSTEM_ADMIN, json={"enabled": True})
        deleted = await c.delete(missing, headers=SYSTEM_ADMIN)

    assert [put.status_code, enabled.status_code, deleted.status_code] == [404, 404, 404]
    assert put.json()["code"] == "not_found"
    assert list(store.rows) == [SCHEDULE_ID]


async def test_끄면_다음_실행이_비고_켜면_그때의_지금부터_다시_센다(stderr: io.StringIO) -> None:
    clock = StillClock(NOW)
    store = FakeSchedules({SCHEDULE_ID: _schedule_row()})
    path = f"/backup-schedules/{SCHEDULE_ID}/enabled"
    async with _serving(_schedule_app(store, stderr, clock=clock)) as c:
        off = await c.put(path, headers=SYSTEM_ADMIN, json={"enabled": False})
        after_off = (await c.get("/backup-schedules", headers=SYSTEM_ADMIN)).json()["schedules"][0]
        clock.at = NOW + timedelta(days=2)
        on = await c.put(path, headers=SYSTEM_ADMIN, json={"enabled": True})
        after_on = (await c.get("/backup-schedules", headers=SYSTEM_ADMIN)).json()["schedules"][0]

    assert (off.status_code, on.status_code) == (204, 204)
    assert off.content == b""
    assert (after_off["enabled"], after_off["next_run"], after_off["missed_at"]) == (
        False,
        None,
        None,
    )
    assert (after_on["enabled"], after_on["next_run"]) == (True, "2026-10-08T03:00:00+09:00")
    assert store.rows[SCHEDULE_ID].updated_at == clock.at


async def test_켜고_끄는_본문은_엄격한_불린만_받는다(stderr: io.StringIO) -> None:
    store = FakeSchedules({SCHEDULE_ID: _schedule_row()})
    path = f"/backup-schedules/{SCHEDULE_ID}/enabled"
    async with _serving(_schedule_app(store, stderr)) as c:
        responses = [
            await c.put(path, headers=SYSTEM_ADMIN, json={"enabled": "false"}),
            await c.put(path, headers=SYSTEM_ADMIN, json={"enabled": 0}),
            await c.put(path, headers=SYSTEM_ADMIN, json={}),
        ]
    assert [response.status_code for response in responses] == [422] * 3
    assert store.rows[SCHEDULE_ID].enabled is True


def _schedule_trigger(schedule_id: UUID) -> dict[str, str]:
    return {
        "kind": "schedule",
        "schedule_id": str(schedule_id),
        "cron": "0 3 * * *",
        "timezone": "Asia/Seoul",
        "scheduled_for": "2026-12-01T03:00:00Z",
    }


def _scheduled_tar(name: str, started: str, finished: str, schedule_id: UUID) -> FakeFile:
    manifest = json.loads(_manifest_text(started)) | {"trigger": _schedule_trigger(schedule_id)}
    return FakeFile(
        f"{name}.tar",
        size=2048,
        head=json.dumps(manifest),
        finished=json.dumps({"finished_at": finished}),
    )


def _scheduled_failure(stem: str, started: str, finished: str, schedule_id: UUID) -> FakeFile:
    record = json.dumps(
        {
            "format": 1,
            "side": "agent-os",
            "started_at": started,
            "finished_at": finished,
            "trigger": _schedule_trigger(schedule_id),
            "reason": "디스크에 자리가 없다.",
        }
    )
    return FakeFile(f"{stem}.failed.json", size=len(record), head=record)


async def test_예약을_지워도_그_예약이_만든_백업은_백업_목록에_남는다(stderr: io.StringIO) -> None:
    kept = _scheduled_tar(BACKUP, "2026-12-01T03:00:00Z", "2026-12-01T03:00:20Z", SCHEDULE_ID)
    volume = FakeBackups([kept])
    store = FakeSchedules({SCHEDULE_ID: _schedule_row()})
    async with _serving(_schedule_app(store, stderr, volume=volume)) as c:
        deleted = await c.delete(f"/backup-schedules/{SCHEDULE_ID}", headers=SYSTEM_ADMIN)
        backups = (await c.get("/backups", headers=SYSTEM_ADMIN)).json()["backups"]

    assert deleted.status_code == 204
    assert store.rows == {}
    assert [row["name"] for row in backups] == [BACKUP]
    assert volume.removed == []


@pytest.mark.parametrize(
    ("cron", "message"),
    [
        ("0 0 3 * * *", FIELDS_TEXT),
        ("@daily", FIELDS_TEXT),
        ("", FIELDS_TEXT),
        ("61 * * * *", UNREADABLE_TEXT),
        ("0 3 * * 8", UNREADABLE_TEXT),
        ("0 3 30 2 *", UNREADABLE_TEXT),
    ],
)
async def test_표현식이_틀리면_422와_칸의_위반_글이다(
    cron: str, message: str, stderr: io.StringIO
) -> None:
    store = FakeSchedules({SCHEDULE_ID: _schedule_row()})
    body = DAILY_SEOUL | {"cron": cron}
    async with _serving(_schedule_app(store, stderr)) as c:
        created = await c.post("/backup-schedules", headers=SYSTEM_ADMIN, json=body)
        updated = await c.put(f"/backup-schedules/{SCHEDULE_ID}", headers=SYSTEM_ADMIN, json=body)
        previewed = await c.post(
            "/backup-schedules/preview",
            headers=SYSTEM_ADMIN,
            json={"cron": cron, "timezone": "Asia/Seoul"},
        )

    for response in (created, updated, previewed):
        assert response.status_code == 422
        assert response.json()["code"] == "invalid_request"
        assert _violations(response) == [("body.cron", message)]
    assert list(store.rows) == [SCHEDULE_ID]
    assert store.rows[SCHEDULE_ID].cron == "0 3 * * *"


async def test_모르는_시간대는_422이고_표현식도_틀리면_위반이_둘이다(stderr: io.StringIO) -> None:
    store = FakeSchedules()
    async with _serving(_schedule_app(store, stderr)) as c:
        zone = await c.post(
            "/backup-schedules", headers=SYSTEM_ADMIN, json=DAILY_SEOUL | {"timezone": "Mars/Base"}
        )
        both = await c.post(
            "/backup-schedules",
            headers=SYSTEM_ADMIN,
            json={"cron": "@daily", "timezone": "Mars/Base", "keep": 8},
        )
    assert zone.status_code == 422
    assert _violations(zone) == [("body.timezone", UNKNOWN_ZONE_TEXT)]
    assert _violations(both) == [("body.cron", FIELDS_TEXT), ("body.timezone", UNKNOWN_ZONE_TEXT)]
    assert store.rows == {}


@pytest.mark.parametrize("keep", [0, 101, -1, 1.5, "8", True, None])
async def test_보관_수는_1에서_100까지의_정수가_아니면_422이고_칸은_body_keep이다(
    keep: object, stderr: io.StringIO
) -> None:
    store = FakeSchedules()
    async with _serving(_schedule_app(store, stderr)) as c:
        response = await c.post(
            "/backup-schedules", headers=SYSTEM_ADMIN, json=DAILY_SEOUL | {"keep": keep}
        )
    assert response.status_code == 422
    assert [field for field, _ in _violations(response)] == ["body.keep"]
    assert store.rows == {}


@pytest.mark.parametrize("keep", [1, 100])
async def test_보관_수의_두_끝은_받는다(keep: int, stderr: io.StringIO) -> None:
    async with _serving(_schedule_app(FakeSchedules(), stderr)) as c:
        response = await c.post(
            "/backup-schedules", headers=SYSTEM_ADMIN, json=DAILY_SEOUL | {"keep": keep}
        )
    assert response.status_code == 201
    assert response.json()["keep"] == keep


async def test_형식이_틀린_예약_번호는_고치기와_켜고_끄기와_지우기_모두_422다(
    stderr: io.StringIO,
) -> None:
    store = FakeSchedules({SCHEDULE_ID: _schedule_row()})
    async with _unwatched(_schedule_app(store, stderr)) as c:
        put = await c.put("/backup-schedules/not-a-uuid", headers=SYSTEM_ADMIN, json=DAILY_SEOUL)
        enabled = await c.put(
            "/backup-schedules/not-a-uuid/enabled", headers=SYSTEM_ADMIN, json={"enabled": True}
        )
        deleted = await c.delete("/backup-schedules/not-a-uuid", headers=SYSTEM_ADMIN)

    for response in (put, enabled, deleted):
        assert response.status_code == 422
        assert [field for field, _ in _violations(response)] == ["path.schedule_id"]
    assert store.calls == []


async def test_앱의_수명을_열면_지켜보는_작업이_떠서_켜진_예약의_다음_실행을_다시_센다(
    stderr: io.StringIO,
) -> None:
    # 다음 실행이 빈 켜진 예약. 수명에 건 작업이 뜰 때 지금부터 다시 세어 채운다
    store = FakeSchedules({SCHEDULE_ID: _schedule_row(next_run_at=None)})
    async with _serving(_schedule_app(store, stderr)):
        await _until(
            lambda: store.rows[SCHEDULE_ID].next_run_at is not None, "다음 실행이 다시 세어진다"
        )
    assert stderr.getvalue() == ""


async def test_미리_보기는_서버가_센_다음_세_때를_그_시간대로_주고_표를_건드리지_않는다(
    stderr: io.StringIO,
) -> None:
    store = FakeSchedules()
    async with _unwatched(_schedule_app(store, stderr)) as c:
        response = await c.post(
            "/backup-schedules/preview",
            headers=SYSTEM_ADMIN,
            json={"cron": "30 4 * * *", "timezone": "Asia/Seoul"},
        )
    assert response.status_code == 200
    assert response.json() == {
        "runs": [
            "2026-10-06T04:30:00+09:00",
            "2026-10-07T04:30:00+09:00",
            "2026-10-08T04:30:00+09:00",
        ]
    }
    assert store.calls == []


async def test_미리_보기는_뉴욕의_가을에_두_번_오는_0130을_그날_한_번만_센다(
    stderr: io.StringIO,
) -> None:
    clock = StillClock(datetime(2026, 10, 30, 16, 0, tzinfo=UTC))
    async with _serving(_schedule_app(FakeSchedules(), stderr, clock=clock)) as c:
        response = await c.post(
            "/backup-schedules/preview",
            headers=SYSTEM_ADMIN,
            json={"cron": "30 1 * * *", "timezone": "America/New_York"},
        )
    # 그 시간대의 벽시계 값만 본다. 두 번 오는 01:30의 오프셋은 어느 쪽이든 하루에 한 번이면 된다
    assert [run[:16] for run in response.json()["runs"]] == [
        "2026-10-31T01:30",
        "2026-11-01T01:30",
        "2026-11-02T01:30",
    ]


async def test_미리_보기는_뉴욕의_봄에_없는_0230을_그날_03시대에_한_번_센다(
    stderr: io.StringIO,
) -> None:
    clock = StillClock(datetime(2026, 3, 6, 17, 0, tzinfo=UTC))
    async with _serving(_schedule_app(FakeSchedules(), stderr, clock=clock)) as c:
        response = await c.post(
            "/backup-schedules/preview",
            headers=SYSTEM_ADMIN,
            json={"cron": "30 2 * * *", "timezone": "America/New_York"},
        )
    runs = response.json()["runs"]
    assert [run[:13] for run in runs] == ["2026-03-07T02", "2026-03-08T03", "2026-03-09T02"]


async def test_서울의_31일_예약은_31일이_있는_달에만_온다(stderr: io.StringIO) -> None:
    clock = StillClock(datetime(2026, 12, 9, 0, 0, tzinfo=UTC))
    async with _serving(_schedule_app(FakeSchedules(), stderr, clock=clock)) as c:
        response = await c.post(
            "/backup-schedules/preview",
            headers=SYSTEM_ADMIN,
            json={"cron": "0 3 31 * *", "timezone": "Asia/Seoul"},
        )
    days = [run[:10] for run in response.json()["runs"]]
    assert days == ["2026-12-31", "2027-01-31", "2027-03-31"]


async def test_예약_행의_last는_그_예약의_가장_최근_백업이나_실패의_기록이다(
    stderr: io.StringIO,
) -> None:
    volume = FakeBackups(
        [
            _scheduled_tar(BACKUP, "2026-12-01T03:00:00Z", "2026-12-01T03:00:20Z", SCHEDULE_ID),
            _scheduled_tar(
                SECOND_BACKUP, "2026-12-02T03:00:00Z", "2026-12-02T03:01:00Z", OTHER_SCHEDULE_ID
            ),
            _scheduled_failure(
                "agent-os-backup-20261203T030000Z",
                "2026-12-03T03:00:00Z",
                "2026-12-03T03:00:05Z",
                SCHEDULE_ID,
            ),
            _tar_file(
                "agent-os-backup-20261204T030000Z", "2026-12-04T03:00:00Z", "2026-12-04T03:00:09Z"
            ),
        ]
    )
    store = FakeSchedules(
        {
            SCHEDULE_ID: _schedule_row(),
            OTHER_SCHEDULE_ID: _schedule_row(
                OTHER_SCHEDULE_ID, created_at=datetime(2026, 10, 3, tzinfo=UTC)
            ),
            THIRD_SCHEDULE_ID: _schedule_row(
                THIRD_SCHEDULE_ID, created_at=datetime(2026, 10, 4, tzinfo=UTC)
            ),
        }
    )
    async with _serving(_schedule_app(store, stderr, volume=volume)) as c:
        rows = (await c.get("/backup-schedules", headers=SYSTEM_ADMIN)).json()["schedules"]

    assert rows[0]["last"] == {
        "started_at": "2026-12-03T03:00:00Z",
        "finished_at": "2026-12-03T03:00:05Z",
        "status": "failed",
        "reason": "디스크에 자리가 없다.",
    }
    assert rows[1]["last"] == {
        "started_at": "2026-12-02T03:00:00Z",
        "finished_at": "2026-12-02T03:01:00Z",
        "status": "succeeded",
        "reason": None,
    }
    assert rows[2]["last"] is None


async def test_고친_예약의_응답도_가장_최근_백업을_싣는다(stderr: io.StringIO) -> None:
    volume = FakeBackups(
        [_scheduled_tar(BACKUP, "2026-12-01T03:00:00Z", "2026-12-01T03:00:20Z", SCHEDULE_ID)]
    )
    store = FakeSchedules({SCHEDULE_ID: _schedule_row()})
    async with _serving(_schedule_app(store, stderr, volume=volume)) as c:
        response = await c.put(
            f"/backup-schedules/{SCHEDULE_ID}", headers=SYSTEM_ADMIN, json=DAILY_SEOUL
        )
    assert response.json()["last"]["status"] == "succeeded"


async def test_켜진_예약의_다음_실행이_10분_넘게_지나야_제때_돌지_않은_때가_선다(
    stderr: io.StringIO,
) -> None:
    clock = StillClock(NOW)
    due = SEOUL_NEXT_UTC
    store = FakeSchedules(
        {
            SCHEDULE_ID: _schedule_row(next_run_at=due),
            OTHER_SCHEDULE_ID: _schedule_row(
                OTHER_SCHEDULE_ID, enabled=False, created_at=datetime(2026, 10, 3, tzinfo=UTC)
            ),
        }
    )
    seen: list[tuple[str | None, str | None]] = []
    async with _serving(_schedule_app(store, stderr, clock=clock)) as c:
        for at in (
            due - timedelta(hours=1),
            due,
            due + timedelta(minutes=10),
            due + timedelta(minutes=10, seconds=1),
            due + timedelta(days=3),
        ):
            clock.at = at
            rows = (await c.get("/backup-schedules", headers=SYSTEM_ADMIN)).json()["schedules"]
            seen.append((rows[0]["missed_at"], rows[1]["missed_at"]))

    expected = "2026-10-06T03:00:00+09:00"
    assert seen == [(None, None), (None, None), (None, None), (expected, None), (expected, None)]


def test_예약_경로의_계약은_여섯_오퍼레이션과_본문과_응답의_이름을_싣는다(app: FastAPI) -> None:
    spec = app.openapi()
    paths = spec["paths"]
    one = paths["/backup-schedules/{schedule_id}"]
    enabled = paths["/backup-schedules/{schedule_id}/enabled"]["put"]
    assert paths["/backup-schedules"]["get"]["operationId"] == "list_backup_schedules"
    assert paths["/backup-schedules"]["post"]["operationId"] == "create_backup_schedule"
    assert "201" in paths["/backup-schedules"]["post"]["responses"]
    assert paths["/backup-schedules/preview"]["post"]["operationId"] == "preview_backup_schedule"
    assert one["put"]["operationId"] == "update_backup_schedule"
    assert "204" in one["delete"]["responses"]
    assert enabled["operationId"] == "set_backup_schedule_enabled"
    assert "204" in enabled["responses"]
    for operation in (one["put"], enabled, one["delete"]):
        assert {"404", "422"} <= set(operation["responses"])
    schemas = spec["components"]["schemas"]
    for name in (
        "BackupSchedule",
        "BackupSchedules",
        "BackupScheduleFields",
        "BackupScheduleEnabled",
        "BackupSchedulePreview",
        "BackupScheduleLast",
        "ScheduleRuns",
    ):
        assert name in schemas, name
    keep = schemas["BackupScheduleFields"]["properties"]["keep"]
    assert (keep["minimum"], keep["maximum"]) == (1, 100)


# --- 백업 경고 상태(ops-backup-upgrade 09) -----------------------------------------------------
#
# 포트는 가짜이고 경고의 차례와 판정은 진짜 규칙(`http.backup_schedules.warning_of`)이 돈다.
# `NOW`는 2026-10-05 12:00 UTC이고 `_schedule_row`의 기본 다음 실행(서울 03:00, UTC 18:00)은 그보다
# 뒤라 제때 돌지 않은 것이 아니다.

OVERDUE_NEXT_RUN = NOW - timedelta(minutes=11)
FAILED_STEM = "agent-os-backup-20261203T030000Z"
THIRD_BACKUP = "agent-os-backup-20261204T030000Z"


def _status_app(
    stderr: io.StringIO,
    rows: Mapping[UUID, FakeScheduleRow],
    files: Sequence[FakeFile] = (),
) -> FastAPI:
    return _schedule_app(FakeSchedules(dict(rows)), stderr, volume=FakeBackups(list(files)))


async def _warning(app: FastAPI) -> str | None:
    # 수명을 열면 지켜보는 작업이 뜰 때 밀린 예약의 다음 실행을 다시 세어 `missed`가 사라진다.
    # 이 시험은 경로가 읽는 상태만 재므로 수명을 열지 않는다
    async with _unwatched(app) as c:
        response = await c.get("/backup-status", headers=SYSTEM_ADMIN)
    assert response.status_code == 200, response.text
    body = response.json()
    assert set(body) == {"warning"}
    return body["warning"]


def _partial_file(stem: str, started: str, schedule_id: UUID) -> FakeFile:
    manifest = json.loads(_manifest_text(started)) | {"trigger": _schedule_trigger(schedule_id)}
    return FakeFile(f"{stem}.tar.partial", size=512, head=json.dumps(manifest))


async def test_경고_상태_경로는_시스템_관리자만_되고_관리자는_403_로그인_없으면_401이다(
    stderr: io.StringIO,
) -> None:
    app = _status_app(stderr, {SCHEDULE_ID: _schedule_row()})
    async with _serving(app) as c:
        allowed = await c.get("/backup-status", headers=SYSTEM_ADMIN)
        refused = await c.get("/backup-status", headers=operator_cookie("admin"))
        anonymous = await c.get("/backup-status")
    assert allowed.status_code == 200
    assert refused.status_code == 403
    assert refused.json()["code"] == "forbidden"
    assert anonymous.status_code == 401


async def test_예약이_하나도_없으면_no_schedules_다(stderr: io.StringIO) -> None:
    assert await _warning(_status_app(stderr, {})) == "no_schedules"


async def test_예약이_있지만_켜진_것이_없으면_none_enabled_다(stderr: io.StringIO) -> None:
    rows = {
        SCHEDULE_ID: _schedule_row(enabled=False),
        OTHER_SCHEDULE_ID: _schedule_row(OTHER_SCHEDULE_ID, enabled=False),
    }
    assert await _warning(_status_app(stderr, rows)) == "none_enabled"


async def test_켜진_예약의_다음_실행이_10분_넘게_지나면_missed_다(stderr: io.StringIO) -> None:
    rows = {SCHEDULE_ID: _schedule_row(next_run_at=OVERDUE_NEXT_RUN)}
    assert await _warning(_status_app(stderr, rows)) == "missed"


async def test_다음_실행이_딱_10분_지났거나_꺼진_예약이면_missed_가_아니다(
    stderr: io.StringIO,
) -> None:
    # 켜진 예약은 10분을 넘기지 않았고, 꺼진 예약은 다음 실행 칸이 비어 있다
    rows = {
        SCHEDULE_ID: _schedule_row(next_run_at=NOW - timedelta(minutes=10)),
        OTHER_SCHEDULE_ID: _schedule_row(OTHER_SCHEDULE_ID, enabled=False),
    }
    assert await _warning(_status_app(stderr, rows)) is None


async def test_가장_최근의_예약_백업이_실패했으면_latest_failed_다(stderr: io.StringIO) -> None:
    files = [
        _scheduled_tar(BACKUP, "2026-12-01T03:00:00Z", "2026-12-01T03:00:20Z", SCHEDULE_ID),
        _scheduled_failure(
            FAILED_STEM, "2026-12-03T03:00:00Z", "2026-12-03T03:00:05Z", SCHEDULE_ID
        ),
    ]
    app = _status_app(stderr, {SCHEDULE_ID: _schedule_row()}, files)
    assert await _warning(app) == "latest_failed"


async def test_실패_뒤에_성공한_백업이_있으면_경고가_없다(stderr: io.StringIO) -> None:
    files = [
        _scheduled_failure(
            FAILED_STEM, "2026-12-03T03:00:00Z", "2026-12-03T03:00:05Z", SCHEDULE_ID
        ),
        _scheduled_tar(THIRD_BACKUP, "2026-12-04T03:00:00Z", "2026-12-04T03:00:20Z", SCHEDULE_ID),
    ]
    app = _status_app(stderr, {SCHEDULE_ID: _schedule_row()}, files)
    assert await _warning(app) is None


async def test_예약이_켜져_있고_백업이_아직_없으면_경고가_없다(stderr: io.StringIO) -> None:
    assert await _warning(_status_app(stderr, {SCHEDULE_ID: _schedule_row()})) is None


async def test_가장_최근은_예약_하나가_아니라_모든_예약_백업_가운데서_고른다(
    stderr: io.StringIO,
) -> None:
    # 첫 예약은 오래전에 실패했고 둘째 예약은 더 나중에 성공했다. 가장 최근이 성공이라 경고가 없다
    files = [
        _scheduled_failure(
            FAILED_STEM, "2026-12-03T03:00:00Z", "2026-12-03T03:00:05Z", SCHEDULE_ID
        ),
        _scheduled_tar(
            THIRD_BACKUP, "2026-12-04T03:00:00Z", "2026-12-04T03:00:20Z", OTHER_SCHEDULE_ID
        ),
    ]
    rows = {SCHEDULE_ID: _schedule_row(), OTHER_SCHEDULE_ID: _schedule_row(OTHER_SCHEDULE_ID)}
    assert await _warning(_status_app(stderr, rows, files)) is None


async def test_경고가_겹치면_차례의_앞_것_하나만_나온다(stderr: io.StringIO) -> None:
    failure = _scheduled_failure(
        FAILED_STEM, "2026-12-03T03:00:00Z", "2026-12-03T03:00:05Z", SCHEDULE_ID
    )
    # 제때 돌지 않음(1)과 최근 실패(2)가 함께 서면 1이다
    both = {SCHEDULE_ID: _schedule_row(next_run_at=OVERDUE_NEXT_RUN)}
    assert await _warning(_status_app(stderr, both, [failure])) == "missed"
    # 최근 실패(2)와 켜진 예약 없음(3)이 함께 서면 2다
    off = {SCHEDULE_ID: _schedule_row(enabled=False)}
    assert await _warning(_status_app(stderr, off, [failure])) == "latest_failed"


async def test_백업_중인_행은_가장_최근의_예약_백업으로_세지_않는다(stderr: io.StringIO) -> None:
    rows = {SCHEDULE_ID: _schedule_row()}
    failure = _scheduled_failure(
        FAILED_STEM, "2026-12-03T03:00:00Z", "2026-12-03T03:00:05Z", SCHEDULE_ID
    )
    success = _scheduled_tar(BACKUP, "2026-12-01T03:00:00Z", "2026-12-01T03:00:20Z", SCHEDULE_ID)
    running = _partial_file(THIRD_BACKUP, "2026-12-04T03:00:00Z", SCHEDULE_ID)
    # 가장 늦게 시작한 것이 백업 중이어도 그 앞의 실패가 가장 최근이다
    assert await _warning(_status_app(stderr, rows, [failure, running])) == "latest_failed"
    # 가장 늦게 시작한 것이 백업 중이어도 그 앞의 성공이 가장 최근이라 경고가 없다
    assert await _warning(_status_app(stderr, rows, [success, running])) is None
    # 백업 중인 것뿐이면 센 것이 없어 경고가 없다
    assert await _warning(_status_app(stderr, rows, [running])) is None


async def test_지금_표에_없는_예약의_실패는_latest_failed_로_세지_않는다(
    stderr: io.StringIO,
) -> None:
    gone = UUID("99999999-9999-4999-8999-999999999999")
    stray = _scheduled_failure(FAILED_STEM, "2026-12-03T03:00:00Z", "2026-12-03T03:00:05Z", gone)
    own = _scheduled_tar(BACKUP, "2026-12-01T03:00:00Z", "2026-12-01T03:00:20Z", SCHEDULE_ID)
    app = _status_app(stderr, {SCHEDULE_ID: _schedule_row()}, [own, stray])
    assert await _warning(app) is None


async def test_예약을_모두_지우면_지운_예약의_마지막_백업이_실패여도_no_schedules_다(
    stderr: io.StringIO,
) -> None:
    failure = _scheduled_failure(
        FAILED_STEM, "2026-12-03T03:00:00Z", "2026-12-03T03:00:05Z", SCHEDULE_ID
    )
    app = _status_app(stderr, {SCHEDULE_ID: _schedule_row()}, [failure])
    async with _serving(app) as c:
        before = (await c.get("/backup-status", headers=SYSTEM_ADMIN)).json()
        deleted = await c.delete(f"/backup-schedules/{SCHEDULE_ID}", headers=SYSTEM_ADMIN)
        after = (await c.get("/backup-status", headers=SYSTEM_ADMIN)).json()
    assert deleted.status_code == 204
    assert (before["warning"], after["warning"]) == ("latest_failed", "no_schedules")


async def test_예약_트리거가_아닌_백업과_읽지_못하는_기록은_세지_않는다(
    stderr: io.StringIO,
) -> None:
    others = [
        _failed_file(FAILED_STEM, "2026-12-03T03:00:00Z"),  # '지금 백업'의 실패
        FakeFile(f"{THIRD_BACKUP}.failed.json", size=7, head="not json"),  # 읽지 못하는 기록
    ]
    app = _status_app(stderr, {SCHEDULE_ID: _schedule_row()}, others)
    assert await _warning(app) is None


async def test_읽지_못하는_백업_파일도_가장_최근으로_세지_않는다(stderr: io.StringIO) -> None:
    # 매니페스트를 읽지 못하는 `.tar` 는 트리거를 알 수 없어 예약의 백업이 아니다
    files = [
        _scheduled_tar(BACKUP, "2026-12-01T03:00:00Z", "2026-12-01T03:00:20Z", SCHEDULE_ID),
        FakeFile(f"{THIRD_BACKUP}.tar", size=7, head="not a manifest"),
    ]
    app = _status_app(stderr, {SCHEDULE_ID: _schedule_row()}, files)
    assert await _warning(app) is None


# 시작한 때가 같으면 이름이 뒤인 것이 가장 최근이다. 이름의 차이는 1초뿐이라 시작한 때를 직접 맞춘다
SAME_START = "2026-12-03T03:00:00Z"
EARLIER_NAME = "agent-os-backup-20261203T030000Z"
LATER_NAME = "agent-os-backup-20261203T030001Z"


async def test_시작한_때가_같으면_이름이_뒤인_백업이_가장_최근이다_실패가_뒤면_latest_failed_다(
    stderr: io.StringIO,
) -> None:
    files = [
        _scheduled_tar(EARLIER_NAME, SAME_START, "2026-12-03T03:00:20Z", SCHEDULE_ID),
        _scheduled_failure(LATER_NAME, SAME_START, "2026-12-03T03:00:05Z", SCHEDULE_ID),
    ]
    app = _status_app(stderr, {SCHEDULE_ID: _schedule_row()}, files)
    assert await _warning(app) == "latest_failed"


async def test_시작한_때가_같으면_이름이_뒤인_백업이_가장_최근이다_성공이_뒤면_경고가_없다(
    stderr: io.StringIO,
) -> None:
    files = [
        _scheduled_failure(EARLIER_NAME, SAME_START, "2026-12-03T03:00:05Z", SCHEDULE_ID),
        _scheduled_tar(LATER_NAME, SAME_START, "2026-12-03T03:00:20Z", SCHEDULE_ID),
    ]
    app = _status_app(stderr, {SCHEDULE_ID: _schedule_row()}, files)
    assert await _warning(app) is None


def test_경고_상태_경로의_계약은_이름과_넷의_닫힌_열거와_에러_문서를_싣는다(app: FastAPI) -> None:
    spec = app.openapi()
    operation = spec["paths"]["/backup-status"]["get"]
    assert operation["operationId"] == "get_backup_status"
    assert {"200", "401", "403", "500"} <= set(operation["responses"])
    schemas = spec["components"]["schemas"]
    status = schemas["BackupStatus"]
    assert status["required"] == ["warning"]
    branches = status["properties"]["warning"]["anyOf"]
    assert {"$ref": "#/components/schemas/BackupWarning"} in branches
    assert {"type": "null"} in branches
    assert schemas["BackupWarning"]["enum"] == [
        "missed",
        "latest_failed",
        "none_enabled",
        "no_schedules",
    ]
