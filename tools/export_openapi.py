"""`openapi.json` 생성기. 계약 파일은 저장소 루트에 커밋된다(ADR 0010).

슬라이스 3 의 `packages/api-client` 가 이 파일에서 생성되므로, 파일이 앱과 어긋나면 생성된
클라이언트가 조용히 틀린다. 최신성은 pytest 하나가 판정한다 — `CLAUDE.md` 의 검증 명령이 그대로
게이트이고 새 훅을 만들지 않는다.

    PYTHONUTF8=1 uv run python tools/export_openapi.py

포트를 스텁으로 세우는 이유는 스키마가 포트를 읽지 않기 때문이다. 진짜 어댑터를 만들면 어댑터를
조립하는 자리가 `main.py` 와 `server.py` 말고 셋째가 생기고(ADR 0010), 뜻 없는 디렉터리 경로가
이 파일에 나타난다.
"""

from __future__ import annotations

import io
import json
from collections.abc import Callable, Iterable, Mapping, Sequence
from contextlib import AbstractAsyncContextManager
from datetime import datetime
from pathlib import Path
from uuid import UUID

import anyio

from agent_os.core.ports import (
    ChatModel,
    CheckOutcome,
    Clock,
    ConversationRow,
    Cursor,
    ManifestRow,
    ModelSource,
    PluginKey,
    PluginSource,
    Rules,
    RunRow,
    RunStatus,
    ToolConnection,
    ToolSource,
    Trace,
    TraceStore,
    WriteOutcome,
)
from agent_os.evaluation.ports import WorkerHold
from agent_os.evaluation.store import EvaluationStore, EvaluationWork
from agent_os.http.accounts import AccountStore, AccountWork
from agent_os.http.backup_schedules import ScheduleStore, ScheduleWork
from agent_os.http.backups import (
    BackupInputs,
    BackupLock,
    BackupVolume,
    CreateOutcome,
    StoredFile,
)
from agent_os.http.database import Database
from agent_os.http.login_tokens import LoginDurations
from agent_os.http.sites import Sites
from agent_os.sdk import (
    BaseAgent,
    Event,
    HttpServer,
    McpServer,
    PluginKind,
    PluginManifest,
    PluginName,
    Principal,
    RunId,
    Skill,
    StdioServer,
)
from agent_os.server import create_app

ROOT = Path(__file__).resolve().parent.parent
OPENAPI_PATH = ROOT / "openapi.json"

# 스키마는 주체도 모델도 읽지 않는다. 이 값들은 앱을 세우기 위한 자리표시자이고 어떤 서버에도
# 쓰이지 않는다.
_PLACEHOLDER_PRINCIPAL = Principal("openapi-export-only")
_PLACEHOLDER_MODEL = PluginName("openapi-export-only")


class _SchemaOnlyPlugins:
    """스키마를 뽑는 동안 아무것도 열지 않는다. 불리면 그 자체가 결함이라 터뜨린다."""

    def read_manifest(self, kind: PluginKind, name: PluginName) -> PluginManifest | None:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    def list_manifests(self, kind: PluginKind) -> Sequence[ManifestRow]:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    def read_skill(self, name: PluginName) -> Skill | None:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    def load_agent(self, manifest: PluginManifest) -> BaseAgent:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    def read_disabled(self) -> frozenset[PluginKey]:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    def read_rules(self) -> Rules:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    def write_enabled(self, kind: PluginKind, name: PluginName, *, enabled: bool) -> WriteOutcome:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")


class _SchemaOnlyModels:
    def build(self, manifest: PluginManifest) -> ChatModel:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    async def check(self, manifest: PluginManifest) -> CheckOutcome:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")


class _SchemaOnlyTools:
    def connect(
        self, servers: Mapping[PluginName, McpServer]
    ) -> AbstractAsyncContextManager[ToolConnection]:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    async def check_remote(self, name: PluginName, server: HttpServer) -> CheckOutcome:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    async def check_stdio(self, name: PluginName, server: StdioServer) -> CheckOutcome:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")


class _SchemaOnlyClock:
    def now(self) -> datetime:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    def new_run_id(self) -> RunId:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")


class _SchemaOnlyTrace:
    def write(self, event: Event) -> None:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    def read(self, run_id: RunId) -> Trace | None:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    def list(
        self,
        *,
        status: RunStatus | None = None,
        limit: int | None = None,
        after: Cursor | None = None,
    ) -> Sequence[RunRow]:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    def list_conversations(
        self,
        *,
        status: RunStatus | None = None,
        limit: int | None = None,
        after: Cursor | None = None,
    ) -> Sequence[ConversationRow]:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")


class _SchemaOnlyAccounts:
    """스키마를 뽑는 동안 계정 저장소를 열지 않는다. 불리면 그 자체가 결함이라 터뜨린다."""

    def transaction(self) -> AbstractAsyncContextManager[AccountWork]:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")


class _SchemaOnlySchedules:
    """스키마를 뽑는 동안 예약 표를 열지 않는다. 불리면 그 자체가 결함이라 터뜨린다."""

    def transaction(self) -> AbstractAsyncContextManager[ScheduleWork]:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")


class _SchemaOnlyEvaluations:
    """스키마를 뽑는 동안 평가의 표를 열지 않는다. 불리면 그 자체가 결함이라 터뜨린다."""

    def transaction(self) -> AbstractAsyncContextManager[EvaluationWork]:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    def snapshot(self) -> AbstractAsyncContextManager[EvaluationWork]:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")


class _SchemaOnlyEvaluationTraces:
    def for_evaluation(self, evaluation_id: UUID) -> TraceStore:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    async def remove(self, evaluation_id: UUID) -> None:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")


class _SchemaOnlyWorkerLock:
    def worker_running(self) -> bool:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    def try_hold(self) -> WorkerHold | None:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")


class _SchemaOnlyBackups:
    """스키마를 뽑는 동안 백업 폴더를 열지 않는다. 불리면 그 자체가 결함이라 터뜨린다."""

    def prepare(self) -> None:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    def try_lock(self) -> BackupLock | None:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    def try_server_lock(self) -> BackupLock | None:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    def files(self) -> Sequence[StoredFile]:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    def create(
        self,
        name: str,
        *,
        make_manifest: Callable[[str], bytes],
        make_finished: Callable[[], bytes],
        plugins_root: Path,
        traces: Path,
    ) -> CreateOutcome:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    def remove_partial(self, name: str) -> None:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    def write_failure(self, stems: Iterable[str], content: bytes) -> str:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    def remove(self, filename: str) -> None:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    def free_bytes(self) -> int:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")


class _SchemaOnlyDatabase:
    """스키마를 뽑는 동안은 수명을 열지 않으므로 불릴 일이 없다. 불리면 곧바로 터뜨린다."""

    async def startup_problem(self) -> str | None:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    async def close(self) -> None:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    def unexpected_problem(self, error: BaseException) -> str:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")

    def close_problem(self, error: BaseException) -> str:
        raise NotImplementedError("스키마 추출은 포트를 부르지 않는다")


def document() -> str:
    """계약 파일의 내용. 테스트가 이것과 커밋된 파일을 비교한다.

    키를 정렬하는 이유는 diff 를 안정시키기 위해서다 — 파이썬 사전의 순서는 삽입 순서라
    프레임워크가 필드를 더하는 자리에 따라 파일 전체가 흔들린다. ASCII 로 이스케이프하지 않는
    이유는 한국어 설명이 그대로 읽혀야 하기 때문이고, 파일은 UTF-8 이다.
    """
    plugins: PluginSource = _SchemaOnlyPlugins()
    trace: TraceStore = _SchemaOnlyTrace()
    models: ModelSource = _SchemaOnlyModels()
    tools: ToolSource = _SchemaOnlyTools()
    clock: Clock = _SchemaOnlyClock()
    database: Database = _SchemaOnlyDatabase()
    accounts: AccountStore = _SchemaOnlyAccounts()
    backups: BackupVolume = _SchemaOnlyBackups()
    schedules: ScheduleStore = _SchemaOnlySchedules()
    evaluations: EvaluationStore = _SchemaOnlyEvaluations()
    app = create_app(
        plugins=plugins,
        trace=trace,
        # 불리면 곧바로 터진다. 포트 스텁들과 같은 뜻이다. 기본 모델의 이름은 자리표시자다.
        models=models,
        default_model=_PLACEHOLDER_MODEL,
        tools=tools,
        clock=clock,
        principal=_PLACEHOLDER_PRINCIPAL,
        # 사이트가 없다. 스키마는 사이트 목록을 읽지 않는다.
        sites=Sites(),
        # core 의 기본값이다. 스키마는 실행 타임아웃을 싣지 않는다.
        run_timeout_seconds=None,
        # 채널의 기본값이다. 스키마는 상한의 값을 싣지 않는다.
        end_user_concurrent_runs=None,
        stderr=io.StringIO(),
        database=database,
        accounts=accounts,
        # 스키마는 유지 시간을 싣지 않는다. 기본값이다
        login_durations=LoginDurations(),
        backups=backups,
        schedules=schedules,
        evaluations=evaluations,
        worker_lock=_SchemaOnlyWorkerLock(),
        evaluation_traces=_SchemaOnlyEvaluationTraces(),
        # 수명을 열지 않아 지켜보는 작업이 뜨지 않는다. 잠드는 함수는 불리지 않는다
        sleep=anyio.sleep,
        # 스키마는 백업에 담을 것을 싣지 않는다. 자리표시자다
        backup_inputs=BackupInputs(
            product_version="openapi-export-only",
            trace_format="openapi-export-only",
            plugins_root=Path("openapi-export-only"),
            traces=Path("openapi-export-only"),
        ),
    )
    return json.dumps(app.openapi(), indent=2, ensure_ascii=False, sort_keys=True) + "\n"


def main() -> None:
    # 줄 끝을 고정한다. 기본값은 플랫폼에 따라 CRLF 가 되어 계약 파일이 OS 마다 달라진다.
    OPENAPI_PATH.write_text(document(), encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
