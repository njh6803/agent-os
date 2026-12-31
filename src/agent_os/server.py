"""HTTP 표면의 조립 층. `create_app()` 하나만 내보낸다(ADR 0010).

모듈 수준 전역 `app` 을 두지 않는다. 두면 어댑터를 넘길 자리가 없어져 조립 층이 둘로 갈리고,
import 시점에 플러그인 경로와 트레이스 디렉터리가 고정되어 테스트가 가짜 포트 대신 진짜
파일시스템을 쓰게 된다.

라우터를 마운트하는 자리도 여기다. 관리 라우터와 채널 라우터 둘이고, 채널 라우터가 운영자 채널과
최종 사용자 면의 두 접두사를 든다. 채널과 관리는 서로를 import 하지 않는다. 트레이스 포트 하나를 두
라우터가 함께 쓴다.
"""

from __future__ import annotations

from importlib.metadata import version
from typing import TextIO

from fastapi import FastAPI

from agent_os.admin.accounts import accounts_router
from agent_os.admin.auth import auth_router
from agent_os.admin.backup_schedules import backup_schedules_router
from agent_os.admin.backups import backups_router
from agent_os.admin.connection_check import AutomaticChecks, LaunchingChecks
from agent_os.admin.evaluation_answers import add_answer_routes
from agent_os.admin.evaluation_comparisons import add_comparison_routes
from agent_os.admin.evaluation_reports import add_report_routes
from agent_os.admin.evaluation_sets import evaluation_sets_router
from agent_os.admin.evaluations import evaluations_router
from agent_os.admin.http import Health, admin_router
from agent_os.channel.http.end_user import END_USER_PREFIX
from agent_os.channel.http.router import channel_router
from agent_os.core.ports import Clock, ModelSource, PluginSource, ToolSource, TraceStore
from agent_os.core.run import DEFAULT_RUN_TIMEOUT_SECONDS
from agent_os.evaluation.answer_admin import AnswerAdmin
from agent_os.evaluation.comparison_admin import ComparisonAdmin
from agent_os.evaluation.ports import EvaluationTraces, WorkerLock
from agent_os.evaluation.report_admin import ReportAdmin
from agent_os.evaluation.run_admin import EvaluationAdmin
from agent_os.evaluation.set_admin import EvaluationSetAdmin
from agent_os.evaluation.store import EvaluationStore
from agent_os.http.account_admin import AccountAdmin
from agent_os.http.accounts import AccountStore
from agent_os.http.auth import RequireToken, SiteSigned
from agent_os.http.backup_admin import BackupAdmin
from agent_os.http.backup_schedule_admin import ScheduleAdmin
from agent_os.http.backup_schedules import ScheduleStore
from agent_os.http.backup_watcher import ScheduleWatcher, Sleep
from agent_os.http.backups import BackupInputs, BackupVolume
from agent_os.http.cors import CorsUnderPrefix
from agent_os.http.database import CheckDatabase, Database
from agent_os.http.errors import (
    AssignRequestId,
    CatchUnexpected,
    EndUserPaths,
    install_error_handlers,
)
from agent_os.http.login_tokens import LoginDurations
from agent_os.http.logins import LoginService
from agent_os.http.origin import CheckOrigin
from agent_os.http.sites import Sites
from agent_os.sdk import PluginName, Principal

# 계약 파일의 머리. 세 면을 함께 말한다(ADR 0010 의 2026-09-24 이력, ADR 0023). 관리만 말하면 채널이
# 붙은 순간 "실행을 일으키지 않는다"가 거짓이 되고, 읽기만 말하면 켜고 끄는 경로가 선 순간
# (2026-09-26 이력) "읽는다"가 거짓이 된다. 최종 사용자 경로를 빼면 위젯이 이 계약에서 자기 면을
# 찾지 못한다.
_TITLE = "Agent OS HTTP API"
_DESCRIPTION = (
    "관리는 등록된 플러그인과 지나간 실행을 읽고 플러그인을 켜고 끄며 실행을 일으키지 않는다. "
    "채널은 실행을 일으켜 그 이벤트 스트림을 돌려준다. "
    "최종 사용자 경로는 사이트가 서명한 토큰으로 열고 이벤트 대신 걸러진 항목을 받는다. "
    "관리와 채널은 로그인한 운영자 계정으로 열고, 최종 사용자 경로는 서명한 토큰으로 연다."
)


def create_app(
    *,
    plugins: PluginSource,
    trace: TraceStore,
    models: ModelSource,
    default_model: PluginName,
    tools: ToolSource,
    clock: Clock,
    principal: Principal,
    sites: Sites,
    run_timeout_seconds: float | None,
    end_user_concurrent_runs: int | None,
    stderr: TextIO,
    database: Database,
    accounts: AccountStore,
    login_durations: LoginDurations,
    backups: BackupVolume,
    backup_inputs: BackupInputs,
    schedules: ScheduleStore,
    sleep: Sleep,
    evaluations: EvaluationStore,
    worker_lock: WorkerLock,
    evaluation_traces: EvaluationTraces,
) -> FastAPI:
    """관리 API 와 HTTP 채널과 최종 사용자 경로가 선 앱 하나. 포트는 부르는 쪽이 만들어 넘긴다.

    관리 라우터는 플러그인과 트레이스 포트, 그리고 접속 확인 함수를 담은 묶음 둘만 받는다. 도구
    연결을 여는 길(`ToolSource.connect`)을 받지 않으므로 조회 하나가 MCP 서버 여럿을 띄우는 것이
    구조적으로 불가능하다(ADR 0010 의 2026-09-24 이력, ADR 0067). 묶음은 여기서 도구 포트와 모델
    포트에서 확인 메서드만 꺼내 채운다. 모델과 도구와 시계는 채널이 통째로 받는다. 모델은 만들어진
    것이 아니라 모델 소스(`models`)와 기본 모델의 이름 (`default_model`)을 받아, 실행마다 core 가
    에이전트가 고른 모델 매니페스트를 읽어 만든다(ADR 0040). 운영자 채널의 주체도 채널이 받는다 —
    요청에서 받지 않고, 그 출처(`serve` 의 OS 사용자)를 정하는 것은 부르는 쪽이다(ADR 0015).
    어댑터를 만들어 넘기는 자리는 `main.py` 이고 라우터는 받은 것만 쓴다(ADR 0010). 평가는 서버가
    돌리지 않는다. 평가 라우터는 평가를 줄에 적고 읽고 지울 뿐이고, `worker_lock` 은 worker 가 떠
    있는지 물어보는 데만, 평가 실행의 트레이스(`evaluation_traces`)는 평가의 실행 하나를 열 때 그
    기록을 읽고 평가를 지울 때 지우는 데만 쓴다(ADR 0069). 평가 실행은 worker 가 그 자리에
    적는다.

    최종 사용자 경로의 주체는 요청마다 사이트가 서명한 토큰이 정한다. 사이트 목록은 `serve` 가
    사이트 파일에서 읽어 넘긴다 — 토큰이 들어오는 자리와 같다(ADR 0011·0023). 비면 그 경로는 서되
    모든 토큰이 401 이다. 토큰의 시간 클레임은 채널에 넘기는 것과 같은 시계로 센다.

    채널의 실행은 앱의 수명이 소유한다. 채널 라우터가 들고 온 수명이 앱의 수명에 합쳐지므로 서버가
    수명을 열어야 실행을 받고, 닫으면 남은 실행이 취소된다(ADR 0014).

    실행 타임아웃은 채널이 일으키는 모든 실행(운영자 채널과 최종 사용자 경로)에 걸리는 값 하나이고
    채널이 core 에 그대로 넘긴다. 없음은 core 의 기본값이다 — 여기서도 `serve` 에서도 기본값을 짓지
    않는다(ADR 0014 의 2026-10-05 이력 "실행에 타임아웃이 생긴다").

    전역 동시 실행 상한은 모든 사이트를 합친 최종 사용자 경로의 동시 실행 수이고 채널이 센다. 없음은
    채널의 기본값이다 — 같은 이유로 여기서 짓지 않는다. 사이트마다의 상한은 사이트 목록이 든다
    (ADR 0023).

    계정 저장소(`accounts`)와 유지 시간(`login_durations`)은 로그인 경로의 몫이다. 운영자 경로(최종
    사용자 접두사와 `/health` 를 뺀 모든 경로)는 로그인 쿠키로만 열린다(`RequireToken`). 공유
    토큰은 없다(ADR 0062). 로그인 경로의 수명(해시 전용 스레드와 서명 키의 줄)은 라우터가 들고 와
    앱의 수명에 합쳐진다.

    백업 볼륨(`backups`)과 백업에 담을 것(`backup_inputs`)은 백업 경로의 몫이다. '지금 백업'은 앱의
    수명이 소유하는 작업이라 서버가 수명을 열어야 돌고, 닫으면 취소된다(ADR 0068). 서버 명령이
    쓰는 같은 포트다. 도구 앞머리와 접속 정보는 어댑터를 만드는 `main.py`가 안다.

    백업 예약의 표(`schedules`)는 예약 경로의 몫이다. 예약 경로는 예약 표와 백업 볼륨을 함께 읽어
    예약마다 가장 최근 백업을 붙이고, 같은 시계로 다음 실행과 제때 돌지 않은 때를 센다(ADR 0068).
    때가 되면 백업을 만드는 지켜보는 작업(`ScheduleWatcher`)도 같은 표와 볼륨과 시계로 여기서 지어
    예약 라우터의 수명에 건다. 서버가 앱의 수명을 열면 뜨고 닫으면 그 작업이 띄운 백업과 함께
    취소된다. 잠드는 함수(`sleep`)는 부르는 쪽이 넘긴다. 시험이 시간을 쥐게 하려는 것이다.

    평가 저장소(`evaluations`)는 평가 세트 경로의 몫이다. 규칙은 `agent_os.evaluation`이 갖고 같은
    시계로 저장한 때를 적는다(ADR 0069).

    미들웨어의 순서가 의도다. 나중에 건 것이 바깥이므로 안쪽부터 건다. 바깥에서 안쪽으로 추적
    식별자 → CORS 분기 → 핸들러가 놓친 예외의 변환 → 요청 출처 검사 → 인증 → 라우터다. 추적
    식별자가 앱에 건 것 가운데 가장 바깥이라 인증이 낸 401 과 출처 검사가 낸 403 과 라우터가 낸 500
    과 CORS 가 직접 답한 preflight 가 모두 식별자를 들고 나간다. 출처 검사는 인증보다 앞이라 출처가
    틀린 요청은 토큰이 없어도 403 이고, `/health` 와 최종 사용자 접두사에는 걸리지 않는다. CORS
    분기는 최종 사용자 접두사의 요청만 CORS 로 두르고(allowlist 밖의 그 밖 경로에서 preflight 는
    인증이 401 로 막는다), 그것이 변환과 인증을 감싸므로 인증의 401 에도 예기치 않은 500 의 봉투에도
    CORS 헤더가 붙는다. 허용 출처는 모든 사이트의 것을 합친 하나다(`Sites.origins`). 변환이 운영자
    면에 서는 자리는 식별자 심기와 인증 사이로, 둘이 한 미들웨어였을 때와 같다. 인증 표와 예외 표와
    CORS 분기는 같은 접두사를 같은 비교(`is_under`)로 보아, 서명 토큰으로 열린 경로가 곧 최종 사용자
    면으로 번역되고 CORS 헤더를 받는다.

    데이터베이스(`database`)는 인자이고 기본값이 없다. 수명을 열 때 표의 판이 맞는 데이터베이스에
    닿는지 확인하고 닫을 때 연결 묶음을 닫는 일은 가장 바깥 미들웨어(`CheckDatabase`)가 한다 — HTTP
    요청에는 손대지 않고 수명 범위만 본다. 앱의 시작 단계(MCP 서버 같은 시작 일)보다 먼저 확인해야
    하므로 앱 안쪽의 수명 함수에 두지 않는다. 확인이 막으면 앱의 시작 단계는 돌지 않는다(ADR 0066).
    """
    app = FastAPI(
        title=_TITLE,
        description=_DESCRIPTION,
        version=version("agent-os"),
    )
    login = LoginService(accounts=accounts, clock=clock, durations=login_durations)
    # 지금 누구인지의 답에 싣는 실행 제한 시간. 주지 않았으면 core 가 쓰는 기본값을 읽어 채운다.
    # 여기에도 관리 층에도 600 을 따로 적지 않는다
    app.include_router(
        auth_router(
            login=login,
            token_minutes=login_durations.token_minutes,
            run_timeout_seconds=float(
                DEFAULT_RUN_TIMEOUT_SECONDS if run_timeout_seconds is None else run_timeout_seconds
            ),
        )
    )
    # 계정을 다루는 경로. 해시를 만들지 않아 해시 전용 스레드를 쓰는 로그인 서비스와 따로 선다
    app.include_router(accounts_router(admin=AccountAdmin(accounts=accounts, clock=clock)))
    # 백업을 다루는 경로. 계정 경로처럼 자기 권한(`manage_backups`)을 요구하고 '지금 백업'의 수명을
    # 들고 온다
    app.include_router(
        backups_router(
            admin=BackupAdmin(volume=backups, clock=clock, inputs=backup_inputs, stderr=stderr)
        )
    )
    # 백업 예약을 다루는 경로. 같은 권한이고 예약 표와 백업 볼륨을 함께 읽고, 예약을 지켜보는 작업의
    # 수명을 들고 온다
    app.include_router(
        backup_schedules_router(
            admin=ScheduleAdmin(schedules=schedules, volume=backups, clock=clock),
            watcher=ScheduleWatcher(
                schedules=schedules,
                volume=backups,
                clock=clock,
                inputs=backup_inputs,
                sleep=sleep,
                stderr=stderr,
            ),
        )
    )
    # 평가 세트를 다루는 경로. 규칙은 `agent_os.evaluation`이 갖는다(ADR 0069)
    app.include_router(evaluation_sets_router(admin=EvaluationSetAdmin(evaluations, clock)))
    evaluation_admin = EvaluationAdmin(
        evaluations, plugins, clock, worker_lock, backup_inputs.product_version, evaluation_traces
    )
    # 판정할 답과 사람의 판정의 라우트는 평가 라우터에 더해 같은 권한 검사를 받는다
    evaluation_routes = evaluations_router(admin=evaluation_admin)
    add_answer_routes(evaluation_routes, admin=AnswerAdmin(evaluations, clock, evaluation_traces))
    add_report_routes(evaluation_routes, admin=ReportAdmin(evaluations, evaluation_traces))
    add_comparison_routes(evaluation_routes, admin=ComparisonAdmin(evaluations, evaluation_traces))
    app.include_router(evaluation_routes)
    # 접속 확인은 포트가 아니라 포트에서 꺼낸 확인 함수만 관리에 넘긴다. `connect` 는 넘기지 않는다.
    app.include_router(
        admin_router(
            health=Health(status="ok"),
            plugins=plugins,
            trace=trace,
            automatic=AutomaticChecks(
                plugins=plugins, remote=tools.check_remote, model=models.check
            ),
            launching=LaunchingChecks(plugins=plugins, stdio=tools.check_stdio),
        )
    )
    app.include_router(
        channel_router(
            plugins=plugins,
            default_model=default_model,
            models=models,
            tools=tools,
            trace=trace,
            clock=clock,
            principal=principal,
            run_timeout_seconds=run_timeout_seconds,
            end_user_concurrent_runs=end_user_concurrent_runs,
            stderr=stderr,
        )
    )
    end_user = EndUserPaths(prefix=END_USER_PREFIX)
    install_error_handlers(app, end_user=end_user)
    app.add_middleware(
        RequireToken,
        prefixes={END_USER_PREFIX: SiteSigned(sites=sites, clock=clock)},
        login=login,
    )
    app.add_middleware(CheckOrigin, exempt_prefix=END_USER_PREFIX)
    app.add_middleware(CatchUnexpected, end_user=end_user)
    app.add_middleware(CorsUnderPrefix, prefix=END_USER_PREFIX, origins=sites.origins())
    app.add_middleware(AssignRequestId, stderr=stderr)
    app.add_middleware(CheckDatabase, database=database)
    return app
