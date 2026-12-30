"""에이전트 평가의 첫째 시험 자리를 나눠 쓰는 도우미(answer-eval 명세 Testing Decisions 1).

관리 API로 평가를 시작하고, worker의 한 바퀴를 시험 안에서 돌리고, 관리 API로 읽는다. 저장소는 진짜
데이터베이스, 플러그인과 트레이스는 `tmp_path`의 파일, 도구는 가짜 문서 검색 서버에 붙는 진짜 MCP
어댑터다. 모델만 가짜다. 모델을 부르는 차례가 곧 항목의 차례라, 대본을 항목 차례대로 적는다.
"""

from __future__ import annotations

import io
import json
import shutil
from collections.abc import AsyncGenerator, Awaitable, Callable, Generator, Mapping, Sequence
from contextlib import asynccontextmanager, contextmanager
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path

import anyio
import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from langchain_core.callbacks import AsyncCallbackManagerForLLMRun, CallbackManagerForLLMRun
from langchain_core.language_models import BaseChatModel, LanguageModelInput
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage, BaseMessage
from langchain_core.messages.tool import tool_call
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.runnables import Runnable
from tests.fake_backups import BACKUP_INPUTS, UnusedBackups
from tests.fake_database import FakeDatabase
from tests.fake_doc_search import serving
from tests.fake_models import FakeModels
from tests.fake_schedules import FakeSchedules
from tools.database_for_tests import ScopedDatabase

from agent_os.adapters.backups import WorkerLockFile
from agent_os.adapters.clock import SystemClock
from agent_os.adapters.evaluation_traces import JsonlEvaluationTraces
from agent_os.adapters.filesystem import FilesystemPlugins
from agent_os.adapters.jsonl import JsonlTrace
from agent_os.adapters.mcp import McpTools
from agent_os.adapters.postgres.database import PostgresDatabase, parse_database_url
from agent_os.core.ports import Clock
from agent_os.evaluation.store import EvaluationStore
from agent_os.http.accounts import AccountStore, Tier
from agent_os.http.login_tokens import ACCESS_COOKIE, LoginDurations
from agent_os.http.passwords import hash_password
from agent_os.http.permissions import approval_check
from agent_os.http.sites import Sites
from agent_os.sdk import PluginName, Principal
from agent_os.server import create_app
from agent_os.worker.runner import Worker

REPO_PLUGINS = Path(__file__).resolve().parents[1] / "plugins"
AUTHORIZATION = "Bearer evaluation-test-token"
SERVER_URL_LINE = 'url = "http://rag-engine:8000/mcp"'
PASSWORD = "Correct-horse-9!"
OPERATOR = "editor.one"
WORKER_USER = "worker-user"
CHOSEN_MODEL = "chosen-model"
JUDGE_MODEL = "judge-model"
DEFAULT_MODEL = PluginName("default-model")

READING = {
    "tool": "search",
    "document": "key",
    "text": "text",
    "title": "title",
    "updated_at": "updated_at",
    "source_line": "{번호}. {제목}, {위치} (갱신일 {갱신일})",
}


class ToolAwareModel(GenericFakeChatModel):
    """도구를 묶어도 자기 자신인 가짜 모델. core는 연결이 도구를 주면 `bind_tools`를 부른다."""

    def bind_tools(
        self,
        tools: Sequence[object],
        *,
        tool_choice: str | None = None,
        **kwargs: object,
    ) -> Runnable[LanguageModelInput, AIMessage]:
        return self


class Hang:
    """답을 주지 않고 끝없이 기다리는 판정 모델의 턴."""


@dataclass(frozen=True)
class Watched:
    """판정 도중에 `look`을 부른 뒤 `reply`로 답하는 판정 모델의 턴."""

    look: Callable[[], Awaitable[None]]
    reply: AIMessage


class JudgeModel(BaseChatModel):
    """대본대로 답하고 받은 글을 `asked`에 쌓는 가짜 판정 모델. 턴은 답, 던질 예외, `Hang`,
    `Watched`다."""

    turns: list[object]
    asked: list[list[BaseMessage]]

    @property
    def _llm_type(self) -> str:
        return "judge-fake"

    def _generate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: CallbackManagerForLLMRun | None = None,
        **kwargs: object,
    ) -> ChatResult:
        raise AssertionError("worker는 판정 모델을 비동기로 부른다")

    async def _agenerate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: AsyncCallbackManagerForLLMRun | None = None,
        **kwargs: object,
    ) -> ChatResult:
        self.asked.append(messages)
        turn = self.turns.pop(0)
        if isinstance(turn, Hang):
            await anyio.sleep_forever()
        if isinstance(turn, Watched):
            await turn.look()
            turn = turn.reply
        if isinstance(turn, BaseException):
            raise turn
        assert isinstance(turn, AIMessage)
        return ChatResult(generations=[ChatGeneration(message=turn)])


def judge(*turns: AIMessage | BaseException | Hang | Watched) -> JudgeModel:
    return JudgeModel(turns=list(turns), asked=[])


def verdict(*, correct: bool, ungrounded: bool = False, reason: str = "까닭") -> AIMessage:
    """판정 하나를 적은 답."""
    return _judged({"correct": correct, "ungrounded": ungrounded, "reason": reason})


def verdict_without_grounding(*, correct: bool, reason: str = "까닭") -> AIMessage:
    """`ungrounded`를 적지 않은 답. 읽는 법이 없는 세트의 판정이다."""
    return _judged({"correct": correct, "reason": reason})


def _judged(body: dict[str, object]) -> AIMessage:
    usage = {"input_tokens": 100, "output_tokens": 20, "total_tokens": 120}
    return AIMessage(content=json.dumps(body, ensure_ascii=False), usage_metadata=usage)


def model(*turns: AIMessage) -> ToolAwareModel:
    return ToolAwareModel(messages=iter(turns))


def search(query: str, call_id: str = "s1", *, top_k: int | None = None) -> AIMessage:
    """검색 한 번을 청하는 모델의 턴. 가짜 검색 서버는 `top_k`를 생략하면 조각 여러 개를 돌려줘
    관계없는 질의에도 다른 문서의 조각이 섞이므로, 빗나가야 하는 검색은 하나만 받는다."""
    args: dict[str, object] = {"query": query}
    if top_k is not None:
        args["top_k"] = top_k
    call = tool_call(name="search", args=args, id=call_id)
    return AIMessage(content="", tool_calls=[call])


def says(text: str) -> AIMessage:
    return AIMessage(content=text)


def metered(text: str) -> AIMessage:
    """토큰 사용량을 적은 답."""
    usage = {"input_tokens": 11, "output_tokens": 7, "total_tokens": 18}
    return AIMessage(content=text, usage_metadata=usage)


def reads(call_id: str = "g1") -> AIMessage:
    """저장소의 기본 규칙이 묻는 도구(`get_document`)를 청하는 모델의 턴."""
    call = tool_call(name="get_document", args={"document_id": "none"}, id=call_id)
    return AIMessage(content="", tool_calls=[call])


def item(item_id: str, request: str, *evidence: tuple[str, str]) -> dict[str, object]:
    return {
        "id": item_id,
        "type": "휴가",
        "request": request,
        "evidence": [{"document": document, "passage": passage} for document, passage in evidence],
    }


def plugins_root(folder: Path, search_url: str) -> Path:
    """저장소의 기본 에이전트와 그 연결과 스킬과 규칙의 사본. 검색 서버의 주소만 바꾸고 모델 셋을
    더한다. 에이전트는 모델을 정하지 않는다."""
    root = folder / "plugins"
    for relative in ("agents/assistant", "skills/cite-sources", "mcp/doc-search"):
        shutil.copytree(
            REPO_PLUGINS / relative,
            root / relative,
            ignore=shutil.ignore_patterns("__pycache__"),
        )
    shutil.copy(REPO_PLUGINS / "rules.toml", root / "rules.toml")
    manifest = root / "mcp" / "doc-search" / "plugin.toml"
    text = manifest.read_text(encoding="utf-8")
    assert text.count(SERVER_URL_LINE) == 1, text
    manifest.write_text(text.replace(SERVER_URL_LINE, f'url = "{search_url}"'), encoding="utf-8")
    for name in (DEFAULT_MODEL, CHOSEN_MODEL, JUDGE_MODEL):
        directory = root / "models" / name
        directory.mkdir(parents=True)
        (directory / "plugin.toml").write_text(
            f'schema_version = "1"\nkind = "model"\nname = "{name}"\nversion = "0.2.0"\n'
            f'provider = "anthropic"\nmodel_id = "{name}-id"\n',
            encoding="utf-8",
        )
    return root


@dataclass(frozen=True)
class _SeedAccount:
    name: str
    tier: Tier
    password_hash: str | None
    created_at: datetime


def _ignore(_message: str) -> None:
    """기다린다는 알림을 찍지 않는다."""


@dataclass
class Rig:
    """한 시험의 서버와 worker가 나눠 쓰는 폴더와 저장소. 실행 경로를 부르는 시험은 `server`의
    수명을 본문에서 연다."""

    plugins: Path
    traces: Path
    backups: Path
    accounts: AccountStore
    evaluations: EvaluationStore
    server: FastAPI
    server_log: io.StringIO
    log: list[str] = field(default_factory=list[str])

    def worker(
        self,
        chosen: ToolAwareModel,
        *,
        models: FakeModels | None = None,
        clock: Clock | None = None,
        may_decide: Callable[[str], Awaitable[bool]] | None = None,
        judging: BaseChatModel | None = None,
        judge_timeout_seconds: float = 5.0,
    ) -> tuple[Worker, FakeModels]:
        """`chosen`은 고른 모델의 대본이다. 기본 모델은 대본이 비어 있어, 고른 모델 대신 쓰이면
        실행이 실패한다. `judging`은 판정 모델이다. `models`를 주면 `chosen`과 `judging` 대신
        그것을 쓰고, `clock`은 worker의 시계다. `may_decide`는 계정이 지금도 승인을 결정할 수
        있는지 묻는 함수이고, 주지 않으면 `main`이 짓는 것과 같다."""
        by_name: dict[str, BaseChatModel] = {CHOSEN_MODEL: chosen, JUDGE_MODEL: judging or judge()}
        models = models or FakeModels(model(), by_name=by_name)
        worker = Worker(
            principal=Principal(WORKER_USER),
            plugins=FilesystemPlugins(self.plugins),
            models=models,
            tools=McpTools(),
            clock=clock or SystemClock(),
            evaluations=self.evaluations,
            traces=JsonlEvaluationTraces(self.traces),
            run_timeout_seconds=None,
            may_decide=may_decide or approval_check(self.accounts),
            judge_timeout_seconds=judge_timeout_seconds,
            log=self.log.append,
        )
        return worker, models


@contextmanager
def live_worker(rig: Rig) -> Generator[None]:
    """worker 프로세스가 쥐는 잠금을 시험이 쥔다. 서버는 worker가 떠 있다고 본다."""
    held = WorkerLockFile(rig.backups).try_hold()
    assert held is not None
    try:
        yield
    finally:
        held.release()


@asynccontextmanager
async def rig_and_client(
    folder: Path, database: ScopedDatabase, search_url: str
) -> AsyncGenerator[tuple[Rig, AsyncClient]]:
    """서버 앱 하나와 '평가 관리' 권한이 있는 계정으로 로그인한 클라이언트를 연다."""
    url = parse_database_url(database.address.text_for(database.name))
    assert url is not None
    adapter = PostgresDatabase(url, notice=_ignore)
    accounts: AccountStore = adapter.accounts()
    evaluations: EvaluationStore = adapter.evaluations()
    plugins = plugins_root(folder, search_url)
    traces = folder / "traces"
    backups = folder / "backups"
    backups.mkdir()
    server_log = io.StringIO()
    app = create_app(
        plugins=FilesystemPlugins(plugins),
        trace=JsonlTrace(traces),
        models=FakeModels(model()),
        default_model=DEFAULT_MODEL,
        tools=McpTools(),
        clock=SystemClock(),
        principal=Principal("server-user"),
        sites=Sites(),
        run_timeout_seconds=None,
        end_user_concurrent_runs=None,
        stderr=server_log,
        database=FakeDatabase(),
        accounts=accounts,
        login_durations=LoginDurations(),
        backups=UnusedBackups(),
        backup_inputs=BACKUP_INPUTS,
        schedules=FakeSchedules(),
        evaluations=evaluations,
        worker_lock=WorkerLockFile(backups),
        evaluation_traces=JsonlEvaluationTraces(traces),
        sleep=anyio.sleep,
    )
    rig = Rig(
        plugins=plugins,
        traces=traces,
        backups=backups,
        accounts=accounts,
        evaluations=evaluations,
        server=app,
        server_log=server_log,
    )
    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="https://admin.test") as client:
            await _log_in(client, accounts)
            yield rig, client
    finally:
        await adapter.close()


@asynccontextmanager
async def scripted_search(
    folder: Path,
    database: ScopedDatabase,
    monkeypatch: pytest.MonkeyPatch,
    scripted: Mapping[str, list[dict[str, str]] | None],
    *options: str,
) -> AsyncGenerator[tuple[Rig, AsyncClient]]:
    """질의마다의 검색 결과를 대본으로 정한 가짜 검색 서버와 `rig_and_client`를 함께 연다. 값이
    `None`인 질의는 검색이 실패한다."""
    monkeypatch.setenv("DOC_SEARCH_AUTHORIZATION", AUTHORIZATION)
    server_folder = folder / "doc-search"
    server_folder.mkdir()
    script = server_folder / "scripted.json"
    script.write_text(json.dumps(scripted, ensure_ascii=False), encoding="utf-8")
    flags = ("--expect-authorization", AUTHORIZATION, "--scripted-results", str(script))
    with serving(server_folder, *flags, *options) as server:
        async with rig_and_client(folder, database, server.url) as pair:
            yield pair


async def _log_in(client: AsyncClient, accounts: AccountStore) -> None:
    client.headers["Cookie"] = await login_cookie(client, accounts, OPERATOR)


async def login_cookie(client: AsyncClient, accounts: AccountStore, name: str) -> str:
    """'평가 관리' 권한이 있는 계정을 만들어 로그인하고 그 계정의 `Cookie` 머리 값을 준다. 두 번째
    계정으로 요청하는 시험은 이 값을 요청의 머리에 싣는다."""
    async with accounts.transaction() as work:
        await work.add(
            _SeedAccount(
                name=name,
                tier="admin",
                password_hash=hash_password(PASSWORD),
                created_at=datetime.now(UTC),
            )
        )
    response = await client.post("/auth/login", json={"name": name, "password": PASSWORD})
    assert response.status_code == 204, response.text
    token = ""
    for line in response.headers.get_list("set-cookie"):
        key, _, rest = line.partition("=")
        if key == ACCESS_COOKIE:
            token = rest.partition(";")[0]
    client.cookies.clear()
    return f"{ACCESS_COOKIE}={token}"
