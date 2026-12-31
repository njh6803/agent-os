"""CLI 채널. 실행을 일으키는 명령 둘, run 과 resume 이 여기에 붙는다.

serve 는 관리 API 와 HTTP 채널을 한 앱으로 세운다. 앱을 세우는 것은 조립이라 `main.py` 의 일이고,
채널은 `server` 를 import 할 수 없다(원칙 IV). 그래서 serve 는 명령 자체가 여기 없고 인자만 여기서
갈린다. 기본 모델의 이름은 받고 진행 표시는 받지 않는다 — HTTP 채널이 실행을 일으키므로 기본 모델의
이름을 시작 때 한 번 정하고(모델은 실행마다 만든다, ADR 0040), 진행 이벤트가 가는 곳은 표준 에러가
아니라 요청마다의 스트림이다.

표준 출력은 실행의 결말만 싣는다. 끝나면 출력 문자열, 멈추면 실행 식별자와 승인 요청(도구 이름과
인자. 마스킹된 인자는 마스킹된 채로)과 그 실행을 잇는 명령 둘(승인, 사유를 붙이는 거부). 표준
에러는 둘을 싣고 규칙이 다르다.
실패 진단은 언제나 나가고, 진행 이벤트는 progress 스트림이 주어졌을 때만 한 줄에 JSON 하나로
나간다(트레이스와 같은 직렬화). 종료 코드는 성공 0, 실패 1, 일시정지 3. 일시정지가 전용 코드인
이유는 성공도 실패도 아니라는 것을 스크립트가 알아야 하기 때문이다(ADR 0009). 2 는 argparse 가
인자 오류에 쓴다. Ctrl+C 로 중단한 실행은 코드가 아니라 처리하지 않은 KeyboardInterrupt 와 같은
꼴로 끝난다. POSIX 는 SIGINT 로 죽고(셸에서 130), 윈도우는 3221225786(STATUS_CONTROL_C_EXIT)이다
(`interrupt.py`, ADR 0034). 어댑터는 main.py 가 만들어 넘기고 채널은 표시만 결정한다.

멈춘 실행의 목록 조회는 만들지 않는다. 채널은 실행을 일으키는 면이고 관찰은 관리의 일이다.
재개는 실행 식별자와 결정이 답하는 일시정지의 자리를 받는다. 에이전트도 요청도 주체도 트레이스가
안다.

run 은 이어 갈 끝난 실행을 `--continuation` 으로 받는다(ADR 0022, conversation 명세 "CLI"). 끝난
실행에 이어 가기 안내를 찍지 않는다 — 찍으면 성공한 실행의 표준 에러가 비지 않거나 표준 출력이
출력 아닌 것을 싣는다. 식별자는 `--verbose` 의 시작 이벤트, 관리 화면, 트레이스 디렉터리에서 얻는다.
거절(없음, 남의 실행, 끝나지 않음, 고리 깨짐)은 다른 실행 전 오류와 같은 진단과 종료 코드 1 이다.

run 과 resume 에는 실행 타임아웃의 플래그가 없다. core 의 기본값이 그대로 걸리고, 그 시간을 넘긴
실행은 다른 실행 안의 실패처럼 진단과 종료 코드 1 이다(end-user-channel 명세 "실행 타임아웃").
serve 만 `--run-timeout` 으로 바꾼다. 필요가 생기면 둘에도 더한다.

serve 의 `--end-user-concurrent-runs` 는 최종 사용자 경로에만 걸리는 전역 동시 실행 상한이다. 그
기본값은 HTTP 채널의 상수 하나라(`agent_os.channel.http.limits`) 도움말이 거기서 읽는다.
"""

from __future__ import annotations

import argparse
import json
import shlex
from collections.abc import AsyncIterator
from dataclasses import dataclass
from importlib.metadata import version
from pathlib import Path
from typing import TextIO

from agent_os.channel.http.limits import DEFAULT_CONCURRENT_RUNS
from agent_os.core.ports import (
    Clock,
    ModelSource,
    PluginError,
    PluginSource,
    ToolSource,
    TraceStore,
)
from agent_os.core.run import (
    DEFAULT_RUN_TIMEOUT_SECONDS,
    Approve,
    Decision,
    Deny,
    NoLoginCheck,
    resume,
    run,
)
from agent_os.sdk import (
    AgentName,
    Event,
    PluginName,
    Principal,
    RunFailed,
    RunFinished,
    RunId,
    RunPaused,
)

DEFAULT_TRACES = Path("traces")
DEFAULT_PLUGINS_ROOT = Path("plugins")
# 루프백만 받는 규칙과 컨테이너 이미지 안의 예외(ADR 0056)는 main.py 가 판정한다(ADR 0011).
# 여기는 그 규칙 안의 기본값 하나다.
DEFAULT_HOST = "127.0.0.1"
# uvicorn 자신의 기본값이라 직접 띄울 때와 같은 포트다(ADR 0010 의 2026-09-23 이력).
DEFAULT_PORT = 8000
MAX_PORT = 65535
EXIT_FINISHED = 0
EXIT_FAILED = 1
EXIT_PAUSED = 3


@dataclass(frozen=True)
class RunArgs:
    """`previous_run` 은 이어 갈 끝난 실행이고 없음은 새 대화라는 뜻 하나뿐이다(ADR 0022)."""

    agent: AgentName
    request: str
    previous_run: RunId | None
    model: str | None
    traces: Path
    plugins_root: Path
    verbose: bool


@dataclass(frozen=True)
class ResumeArgs:
    run_id: RunId
    pause_index: int
    decision: Decision
    model: str | None
    traces: Path
    plugins_root: Path
    verbose: bool


@dataclass(frozen=True)
class ServeArgs:
    """관리 API 와 채널을 세우는 데 필요한 값 아홉. 비밀은 없다 — 비밀은 환경변수로만 온다.

    사이트 파일은 공개 키라 비밀이 아니고 경로로 받는다. 없음은 받아들일 사이트가 없다는 뜻이다(ADR
    0023). 실행 타임아웃의 없음은 core 의 기본값이고, 전역 동시 실행 상한의 없음은 HTTP 채널의
    기본값이다 — 여기서 기본값을 짓지 않는다. 0 이하인지는 `main.py` 가 다른 구성 오류와 함께 본다.
    """

    host: str
    port: int
    model: str | None
    traces: Path
    plugins_root: Path
    backups: Path
    site_file: Path | None
    run_timeout_seconds: int | None
    end_user_concurrent_runs: int | None


@dataclass(frozen=True)
class WorkerArgs:
    """`worker`의 폴더 셋과 실행 제한 시간. 폴더 셋은 기본값이 없고, 모델은 받지 않는다. 평가마다
    모델이 적혀 있기 때문이다. 주소와 비밀은 `serve`와 같은 환경 변수로만 온다."""

    plugins_root: Path
    traces: Path
    backups: Path
    run_timeout_seconds: int | None


@dataclass(frozen=True)
class MigrateArgs:
    """`migrate` 는 인자가 없다. 연결 문자열은 환경 변수 하나로만 받는다(비밀번호가 든 값을 명령줄에
    두면 같은 기계의 다른 사용자가 프로세스 목록으로 본다)."""


@dataclass(frozen=True)
class SystemAdminArgs:
    """`operator system-admin` 의 인자는 계정 이름 하나다. 비밀번호는 인자로 받지 않는다. 프로세스
    목록과 셸 이력에 남기 때문이다(ADR 0062 결정 "첫 계정"). 이름은 받은 그대로이고 이름 규칙은
    `operator.py` 가 본다."""

    name: str


@dataclass(frozen=True)
class RotateKeyArgs:
    """`operator rotate-key` 는 인자가 없다. 주소는 `serve` 와 같은 환경 변수 하나로 받는다."""


@dataclass(frozen=True)
class BackupCreateArgs:
    """`backup create` 의 폴더 셋. 셋 다 기본값이 없다. 주소는 환경 변수 하나로만 받는다."""

    plugins_root: Path
    traces: Path
    backups: Path


@dataclass(frozen=True)
class BackupRestoreArgs:
    """`backup restore` 의 백업 이름과 폴더 셋과 확인 생략. 폴더 셋은 기본값이 없다."""

    name: str
    plugins_root: Path
    traces: Path
    backups: Path
    yes: bool


@dataclass(frozen=True)
class BackupListArgs:
    """`backup list` 의 백업 폴더. 기본값이 없다."""

    backups: Path


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="agent-os", description="플러그인 기반 에이전트 런타임")
    parser.add_argument("--version", action="version", version=version("agent-os"))
    commands = parser.add_subparsers(dest="command", required=True)
    run_parser = commands.add_parser("run", help="에이전트에 요청 하나를 던진다")
    run_parser.add_argument("agent", help="plugins/agents/ 아래 에이전트 이름")
    run_parser.add_argument("request", help="요청 문자열")
    # 낱말은 HTTP 경로 `/runs/{run_id}/continuation` 과 같다. 재개에는 두지 않는다 — 재개는 앞
    # 실행을 트레이스가 안다(conversation 명세 "CLI"). 끝난 실행에 이 옵션을 안내하지 않으므로
    # 식별자는 --verbose 의 시작 이벤트, 관리 화면, 트레이스 디렉터리에서 얻는다.
    run_parser.add_argument(
        "--continuation",
        metavar="RUN_ID",
        help="이어 갈 끝난 실행의 식별자. 같은 주체의 run_finished 로 끝난 실행만 이어 간다",
    )
    _add_shared(run_parser)
    resume_parser = commands.add_parser("resume", help="일시정지한 실행을 이어 간다")
    resume_parser.add_argument("run_id", help="멈출 때 표준 출력에 찍힌 실행 식별자")
    # 결정이 답하는 일시정지의 자리. 필수이고 기본값이 없다 — 없으면 CLI 가 지금의 일시정지로
    # 짐작하게 되고, 그러면 터미널에 남은 옛 안내 줄이 승인자가 본 적 없는 호출을 승인한다(ADR 0014
    # 의 2026-09-28 이력). 이름은 HTTP 결정 본문의 필드와 같다.
    resume_parser.add_argument(
        "--pause-index",
        type=_pause_index,
        required=True,
        help="멈출 때 안내된 일시정지의 자리. 트레이스 상세 events 의 0부터 센 인덱스",
    )
    # 승인과 거부 중 하나를 반드시 골라야 한다. 거부의 사유 필수는 argparse 로 표현되지 않아
    # _decision 이 본다.
    decision = resume_parser.add_mutually_exclusive_group(required=True)
    decision.add_argument("--approve", action="store_true", help="이 도구 호출을 승인한다")
    decision.add_argument(
        "--deny", action="store_true", help="이 도구 호출을 거부한다. --reason 이 필수다"
    )
    resume_parser.add_argument(
        "--reason", help="거부 사유. 실패한 도구 결과로 모델에게 돌아가고 트레이스에 남는다"
    )
    _add_shared(resume_parser)
    commands.add_parser(
        "migrate",
        help="데이터베이스의 표를 이 판의 마지막 판까지 올린다(AGENT_OS_DATABASE_URL 로 받는다)",
    )
    # 운영자 명령. 비밀번호는 인자로 받지 않는다(`SystemAdminArgs`). 데이터베이스 주소는 `serve` 와
    # 같은 환경 변수 하나다
    operator_parser = commands.add_parser(
        "operator", help="서버에서만 치는 운영자 명령(AGENT_OS_DATABASE_URL 로 받는다)"
    )
    operator_commands = operator_parser.add_subparsers(dest="operator_command", required=True)
    system_admin_parser = operator_commands.add_parser(
        "system-admin",
        help="시스템 관리자를 만들거나 비밀번호를 다시 정한다. 비밀번호는 표준 입력으로 받는다",
    )
    system_admin_parser.add_argument("name", help="시스템 관리자의 계정 이름")
    operator_commands.add_parser(
        "rotate-key",
        help="로그인 쿠키의 서명 키를 새 난수로 바꾼다. 도는 serve 는 10초 안에 새 키를 쓴다",
    )
    # 백업 명령은 폴더 인자를 기본값 없이 반드시 받는다. 배포한 서버에서 `docker compose run` 으로
    # 치면 이미지의 기본 명령(CMD)이 바뀌어 그 명령이 주던 폴더 인자가 붙지 않고, 상대 경로의
    # 기본값은 작업 폴더(/app)를 보기 때문이다. 하나라도 빠지면 argparse 가 2 로 끝낸다.
    backup_parser = commands.add_parser(
        "backup", help="Agent OS 쪽 백업을 만들고 본다(AGENT_OS_DATABASE_URL 로 받는다)"
    )
    backup_commands = backup_parser.add_subparsers(dest="backup_command", required=True)
    backup_create = backup_commands.add_parser(
        "create", help="백업 하나를 백업 폴더에 만든다. 다른 백업이 도는 중이면 만들지 않는다"
    )
    backup_create.add_argument(
        "--plugins-root", type=Path, required=True, help="백업에 담을 플러그인 디렉터리"
    )
    backup_create.add_argument(
        "--traces", type=Path, required=True, help="백업에 담을 트레이스 디렉터리"
    )
    backup_create.add_argument("--backups", type=Path, required=True, help="백업 폴더")
    backup_restore = backup_commands.add_parser(
        "restore",
        help=(
            "백업 하나로 데이터베이스와 플러그인 폴더와 트레이스 폴더를 덮는다."
            " 서버를 멈추고 데이터베이스만 띄운 채 친다"
        ),
    )
    backup_restore.add_argument("name", help="복원할 백업의 이름(backup list 가 찍는 이름)")
    backup_restore.add_argument(
        "--plugins-root", type=Path, required=True, help="백업으로 덮을 플러그인 디렉터리"
    )
    backup_restore.add_argument(
        "--traces", type=Path, required=True, help="백업으로 덮을 트레이스 디렉터리"
    )
    backup_restore.add_argument("--backups", type=Path, required=True, help="백업 폴더")
    backup_restore.add_argument(
        "--yes", action="store_true", help="무엇이 사라지는지 보이고도 묻지 않고 복원한다"
    )
    backup_list = backup_commands.add_parser(
        "list", help="백업 폴더의 백업을 이름, 시작한 때, 크기, 상태, 만든 판으로 찍는다"
    )
    backup_list.add_argument("--backups", type=Path, required=True, help="백업 폴더")
    worker_parser = commands.add_parser(
        "worker",
        help="줄에 선 에이전트 평가를 돌린다(AGENT_OS_DATABASE_URL 로 받는다)",
    )
    worker_parser.add_argument(
        "--plugins-root", type=Path, required=True, help="플러그인 루트 폴더"
    )
    worker_parser.add_argument(
        "--traces", type=Path, required=True, help="트레이스 폴더. 서버와 같은 폴더다"
    )
    worker_parser.add_argument(
        "--backups",
        type=Path,
        required=True,
        help="백업 폴더. 서버와 같은 폴더이고 worker가 떠 있는 내내 잠금을 쥔다",
    )
    worker_parser.add_argument(
        "--run-timeout",
        type=_run_timeout,
        metavar="SECONDS",
        help=f"실행 하나가 결말까지 갈 수 있는 초(기본 {DEFAULT_RUN_TIMEOUT_SECONDS})",
    )
    serve_parser = commands.add_parser(
        "serve", help="관리 API 와 HTTP 채널을 루프백에 세운다(컨테이너 이미지 안의 예외는 --host)"
    )
    serve_parser.add_argument(
        "--host",
        default=DEFAULT_HOST,
        help=(
            f"바인딩 주소. 루프백만(기본 {DEFAULT_HOST}). 컨테이너 이미지 안에서 "
            "AGENT_OS_CONTAINER_NETWORK=1 이 있으면 0.0.0.0 도 받는다"
        ),
    )
    serve_parser.add_argument(
        "--port", type=_port, default=DEFAULT_PORT, help=f"바인딩 포트 (기본 {DEFAULT_PORT})"
    )
    # 낱말은 용어집의 "사이트 파일"이다. 시작할 때 한 번 읽고, 바꾸면 다시 시작한다(ADR 0023).
    serve_parser.add_argument(
        "--site-file",
        type=Path,
        help="받아들일 사이트를 적은 TOML. 없으면 최종 사용자 경로의 모든 토큰이 401 이다",
    )
    # 기본값을 두지 않는다. 없음이 core 에 가서 core 의 기본값이 된다 — 그 값이 서는 자리가 하나다
    # (end-user-channel 명세 검토). 도움말은 그 값을 읽어 적는다. CLI 의 run·resume 은 이 플래그
    # 없이 같은 기본값이다.
    serve_parser.add_argument(
        "--run-timeout",
        type=_run_timeout,
        metavar="SECONDS",
        help=(
            "실행 하나가 시작(재개는 결정) 뒤 결말까지 갈 수 있는 초. 넘기면 run_failed 로 끝난다 "
            f"(기본 {DEFAULT_RUN_TIMEOUT_SECONDS})"
        ),
    )
    # 낱말은 그 상한이 걸리는 면을 든다 — 운영자 채널(`/runs`)에는 상한이 없다(ADR 0023). 기본값을
    # 두지 않는 이유는 `--run-timeout` 과 같다. 값이 서는 자리는 HTTP 채널의 상수 하나다.
    serve_parser.add_argument(
        "--end-user-concurrent-runs",
        type=_concurrent_runs,
        metavar="N",
        help=(
            "모든 사이트를 합친 최종 사용자 경로의 동시 실행 수. 넘으면 429 다 "
            f"(기본 {DEFAULT_CONCURRENT_RUNS})"
        ),
    )
    # 기본값이 없다. 상대 경로 기본값이면 같은 작업 폴더에서 뜨는 서버들이 같은 `.server.lock`을
    # 다퉈 둘째가 뜨지 않는다(명세 ops-backup-upgrade "서버 명령"). 서버를 띄우는 자리마다 자기
    # 폴더를 준다. 서버는 이 폴더의 `.server.lock`을 떠 있는 내내 쥔다.
    serve_parser.add_argument(
        "--backups", type=Path, required=True, help="백업 폴더. 서버가 떠 있는 내내 잠금을 쥔다"
    )
    _add_model(serve_parser)
    _add_directories(serve_parser)
    return parser


def _port(value: str) -> int:
    """포트가 될 수 있는 값인지 여기서 본다. `type=int` 는 정수인지만 보고 범위를 모른다.

    막지 않으면 범위 밖 값이 uvicorn 이 **뜬 뒤** 바인딩에서 `OverflowError` 로 터진다. 구성
    오류를 시작 자리에서 끝낸다는 이 명령의 성격이 호스트에만 걸리는 것이 아니고, 같은
    종류의 잘못(정수 아님, 범위 밖)이 종료 코드 둘로 갈리지도 않아야 한다.

    0 은 남겨 둔다. 빈 포트를 골라 달라는 뜻이고 그것을 막는 것은 TCP 가 정한 것 위에 새 정책을
    얹는 일이다. 루프백만 받는 규칙과 달리 여기에는 그럴 근거가 없다.
    """
    try:
        port = int(value)
    except ValueError:
        raise argparse.ArgumentTypeError(f"포트는 정수다. 받은 값: {value}") from None
    if not 0 <= port <= MAX_PORT:
        raise argparse.ArgumentTypeError(f"포트는 0~{MAX_PORT} 다. 받은 값: {port}")
    return port


def _run_timeout(value: str) -> int:
    """초 단위의 정수인지만 여기서 본다. 0 이하는 `main.py` 의 구성 오류다.

    `_port` 와 달리 범위를 여기서 보지 않는다. 티켓(end-user-channel 03)이 0 이하를 구성 오류(종료
    코드 1과 진단)로 정했고, 명세의 `serve` 절이 구성 오류를 호스트·모델 진단과 한 번에 모아
    낸다. 그래서 `_port` 가 피하려는 갈림(정수 아님은 2, 범위 밖은 1)이 여기서는 생긴다. 알고 둔
    것이고 경위는 일지 2026-10-06-06 의 "갈린 곳"이다.
    """
    try:
        return int(value)
    except ValueError:
        raise argparse.ArgumentTypeError(f"실행 타임아웃은 정수(초)다. 받은 값: {value}") from None


def _concurrent_runs(value: str) -> int:
    """정수인지만 여기서 본다. 0 이하는 `_run_timeout` 과 같은 이유로 `main.py` 의 구성 오류다."""
    try:
        return int(value)
    except ValueError:
        raise argparse.ArgumentTypeError(f"동시 실행 상한은 정수다. 받은 값: {value}") from None


def _pause_index(value: str) -> int:
    """자리가 될 수 있는 값인지 여기서 본다. ASCII 숫자만 받는다.

    `int()` 로 읽으면 `1_0`(10), 앞뒤 공백, 전각이나 다른 문자 체계의 숫자도 받아, 엄격한 정수만
    받는 HTTP 결정 본문과 받는 값이 갈린다. 음수는 core 도 받지 않지만 형식이 틀린 값이라 진단과
    종료 코드 1이 아니라 인자 오류(종료 코드 2)다. HTTP 에서 422 인 것과 같다.
    """
    if not (value.isascii() and value.isdigit()):
        raise argparse.ArgumentTypeError(f"자리는 0 이상의 정수다. 받은 값: {value}")
    return int(value)


def _add_shared(parser: argparse.ArgumentParser) -> None:
    """두 명령이 같이 받는 것. 재개도 재생 뒤 실제로 이어 가므로 모델이 필요하다."""
    _add_model(parser)
    parser.add_argument("--verbose", action="store_true", help="진행 이벤트를 표준 에러로")
    _add_directories(parser)


def _add_model(parser: argparse.ArgumentParser) -> None:
    """명령 셋이 같이 받는 것. 푸는 규칙은 `main.py` 가 쓰는 `resolve_model_name` 하나다. 코드의
    기본값은 없어서 이름을 넘기는 길은 이것과 환경변수 둘뿐이다."""
    parser.add_argument(
        "--model",
        help="기본 모델 플러그인의 이름. 없으면 AGENT_OS_MODEL. 둘 다 없으면 시작하지 않는다",
    )


def _add_directories(parser: argparse.ArgumentParser) -> None:
    """명령 셋이 같이 받는 것. 읽고 쓰는 디렉터리가 작업 디렉터리에 묶이지 않게 한다."""
    parser.add_argument(
        "--traces", type=Path, default=DEFAULT_TRACES, help="트레이스 디렉터리 (기본 traces/)"
    )
    parser.add_argument(
        "--plugins-root",
        type=Path,
        default=DEFAULT_PLUGINS_ROOT,
        help="플러그인 디렉터리 (기본 plugins/)",
    )


def parse_args(
    argv: list[str] | None,
) -> (
    RunArgs
    | ResumeArgs
    | ServeArgs
    | MigrateArgs
    | SystemAdminArgs
    | RotateKeyArgs
    | BackupCreateArgs
    | BackupRestoreArgs
    | BackupListArgs
    | WorkerArgs
):
    parser = build_parser()
    namespace = parser.parse_args(argv)
    if namespace.command == "migrate":
        return MigrateArgs()
    if namespace.command == "backup":
        if namespace.backup_command == "create":
            return BackupCreateArgs(
                plugins_root=Path(namespace.plugins_root),
                traces=Path(namespace.traces),
                backups=Path(namespace.backups),
            )
        if namespace.backup_command == "restore":
            return BackupRestoreArgs(
                name=str(namespace.name),
                plugins_root=Path(namespace.plugins_root),
                traces=Path(namespace.traces),
                backups=Path(namespace.backups),
                yes=bool(namespace.yes),
            )
        if namespace.backup_command == "list":
            return BackupListArgs(backups=Path(namespace.backups))
        raise ValueError(f"모르는 backup 하위 명령: {namespace.backup_command}")
    if namespace.command == "operator":
        if namespace.operator_command == "rotate-key":
            return RotateKeyArgs()
        if namespace.operator_command == "system-admin":
            return SystemAdminArgs(name=str(namespace.name))
        raise ValueError(f"모르는 operator 하위 명령: {namespace.operator_command}")
    if namespace.command == "worker":
        run_timeout = namespace.run_timeout
        return WorkerArgs(
            plugins_root=Path(namespace.plugins_root),
            traces=Path(namespace.traces),
            backups=Path(namespace.backups),
            run_timeout_seconds=None if run_timeout is None else int(run_timeout),
        )
    traces = Path(namespace.traces)
    plugins_root = Path(namespace.plugins_root)
    model = None if namespace.model is None else str(namespace.model)
    if namespace.command == "serve":
        site_file = namespace.site_file
        run_timeout = namespace.run_timeout
        concurrent_runs = namespace.end_user_concurrent_runs
        return ServeArgs(
            host=str(namespace.host),
            port=int(namespace.port),
            model=model,
            traces=traces,
            plugins_root=plugins_root,
            backups=Path(namespace.backups),
            site_file=None if site_file is None else Path(site_file),
            run_timeout_seconds=None if run_timeout is None else int(run_timeout),
            end_user_concurrent_runs=None if concurrent_runs is None else int(concurrent_runs),
        )
    verbose = bool(namespace.verbose)
    if namespace.command == "resume":
        return ResumeArgs(
            run_id=RunId(str(namespace.run_id)),
            pause_index=int(namespace.pause_index),
            decision=_decision(parser, namespace),
            model=model,
            traces=traces,
            plugins_root=plugins_root,
            verbose=verbose,
        )
    continuation = namespace.continuation
    return RunArgs(
        agent=AgentName(str(namespace.agent)),
        request=str(namespace.request),
        previous_run=None if continuation is None else RunId(str(continuation)),
        model=model,
        traces=traces,
        plugins_root=plugins_root,
        verbose=verbose,
    )


def _decision(parser: argparse.ArgumentParser, namespace: argparse.Namespace) -> Decision:
    """고른 플래그를 core 가 받는 결정으로 바꾼다. 어긋난 조합은 인자 오류(종료 코드 2)다.

    거부에는 사유가 필수다. ApprovalDenied.reason 이 필수 필드라 여기서 빈 문자열을 지어내면
    사유 없는 거부가 기본값으로 굳는다(ADR 0009). 공백만 있는 사유도 없는 것으로 본다. 반대로
    승인에는 사유를 담을 자리가 없어, 조용히 버리는 대신 거부한다. 승인자가 적은 말이 어디에도
    남지 않는 것을 막기 위해서다.

    상호배타 그룹이 하나를 반드시 고르게 하므로 마지막 줄은 도달하지 않는다. 그래도 두는 것은
    플래그가 늘 때 여기를 고치지 않으면 거부가 조용히 승인으로 도는 것을 타입이 잡아 주지 않기
    때문이다.
    """
    reason = None if namespace.reason is None else str(namespace.reason).strip()
    if bool(namespace.deny):
        if not reason:
            parser.error("거부에는 --reason 으로 사유를 붙여야 한다")
        return Deny(reason=reason)
    if bool(namespace.approve):
        if reason is not None:
            parser.error("--reason 은 거부(--deny)에만 쓴다. 승인에는 사유를 담을 자리가 없다")
        return Approve()
    parser.error("승인과 거부 중 하나를 골라야 한다")


async def run_command(
    agent: AgentName,
    request: str,
    principal: Principal,
    *,
    previous_run: RunId | None,
    default_model: PluginName,
    plugins: PluginSource,
    models: ModelSource,
    tools: ToolSource,
    trace: TraceStore,
    clock: Clock,
    stdout: TextIO,
    stderr: TextIO,
    progress: TextIO | None,
    traces: Path,
    plugins_root: Path,
) -> int:
    """종료 코드를 돌려준다. 실행 전 오류(PluginError)는 트레이스 없이 진단만 적는다.

    거절된 이어 가기(없음, 남의 실행, 끝나지 않음, 고리 깨짐)도 같은 자리다 — core 가 가른 하위
    타입을 CLI 는 가르지 않고 기반 타입 하나로 잡는다. 면마다 응답이 다른 것은 HTTP 의 일이고 CLI 의
    답은 진단과 종료 코드 1 하나다(ADR 0022, ADR 0023)."""
    events = run(
        agent,
        request,
        principal,
        previous_run=previous_run,
        login=NoLoginCheck(),
        default_model=default_model,
        plugins=plugins,
        models=models,
        tools=tools,
        trace=trace,
        clock=clock,
    )
    return await _report(
        events,
        first_index=0,
        stdout=stdout,
        stderr=stderr,
        progress=progress,
        default_model=default_model,
        traces=traces,
        plugins_root=plugins_root,
    )


async def resume_command(
    run_id: RunId,
    pause_index: int,
    decision: Decision,
    approver: Principal,
    *,
    default_model: PluginName,
    plugins: PluginSource,
    models: ModelSource,
    tools: ToolSource,
    trace: TraceStore,
    clock: Clock,
    stdout: TextIO,
    stderr: TextIO,
    progress: TextIO | None,
    traces: Path,
    plugins_root: Path,
) -> int:
    """재개할 수 없는 실행(없음, 형식 1, 손상, 일시정지 아님), 지나간 자리를 든 결정, 지금은 결정을
    받지 않는 실행(그 에이전트나 그것이 쓰는 mcp 나 모델이나 스킬이 꺼짐, 운영자 파일의 손상)은
    PluginError 로 진단만 적는다. 결정을 쓰기 전에 끝나 트레이스가 그대로다. 꺼짐과 손상은 다시
    켜거나 고친 뒤 같은 명령으로 이어 간다. 지나간 자리는 같은 명령으로는 이어 가지 못한다. 그
    결정이 본 일시정지가 이미 지나갔다.

    재개 스트림의 첫 이벤트(결정)는 받은 자리 바로 다음에 선다. core 가 그 자리가 마지막 이벤트임을
    확인한 뒤에 결정을 쓰기 때문이다."""
    events = resume(
        run_id,
        pause_index,
        decision,
        approver,
        login=NoLoginCheck(),
        default_model=default_model,
        plugins=plugins,
        models=models,
        tools=tools,
        trace=trace,
        clock=clock,
    )
    return await _report(
        events,
        first_index=pause_index + 1,
        stdout=stdout,
        stderr=stderr,
        progress=progress,
        default_model=default_model,
        traces=traces,
        plugins_root=plugins_root,
    )


async def _report(
    events: AsyncIterator[Event],
    *,
    first_index: int,
    stdout: TextIO,
    stderr: TextIO,
    progress: TextIO | None,
    default_model: PluginName,
    traces: Path,
    plugins_root: Path,
) -> int:
    try:
        return await _show(
            events,
            first_index=first_index,
            stdout=stdout,
            stderr=stderr,
            progress=progress,
            default_model=default_model,
            traces=traces,
            plugins_root=plugins_root,
        )
    except PluginError as error:
        stderr.write(f"{error}\n")
        return EXIT_FAILED


async def _show(
    events: AsyncIterator[Event],
    *,
    first_index: int,
    stdout: TextIO,
    stderr: TextIO,
    progress: TextIO | None,
    default_model: PluginName,
    traces: Path,
    plugins_root: Path,
) -> int:
    """마지막 종료 이벤트가 종료 코드를 정한다. 종료 이벤트가 없으면 실패다.

    일시정지의 자리는 센다. core 는 이벤트를 트레이스에 쓴 뒤에 내므로, 스트림의 첫 이벤트가
    서는 자리(`first_index`)에서 센 수가 곧 트레이스 상세 `events` 의 인덱스다. HTTP 클라이언트가
    스트림만 보고 세는 것과 같은 규칙이다(스토리 61). 재개 스트림에는 재생된 사실이 없으므로 0 부터
    세면 틀린다. 트레이스 포트로 다시 읽지 않는 이유는 그 사이에 다른 결정이 끼면 이 스트림이 낸
    일시정지가 아닌 자리를 안내하게 되기 때문이다.
    """
    exit_code = EXIT_FAILED
    async for index, event in _numbered(events, first_index):
        if progress is not None:
            progress.write(event.model_dump_json() + "\n")
        if isinstance(event, RunFinished):
            stdout.write(event.output + "\n")
            exit_code = EXIT_FINISHED
        elif isinstance(event, RunPaused):
            stdout.write(_approval_request(event, index, default_model, traces, plugins_root))
            exit_code = EXIT_PAUSED
        elif isinstance(event, RunFailed):
            stderr.write(f"실행 실패: {event.error}\n")
            exit_code = EXIT_FAILED
    return exit_code


async def _numbered(events: AsyncIterator[Event], start: int) -> AsyncIterator[tuple[int, Event]]:
    """이벤트와 그것이 트레이스에서 서는 자리. 비동기 열에는 `enumerate` 가 없다."""
    index = start
    async for event in events:
        yield index, event
        index += 1


def _approval_request(
    event: RunPaused, index: int, default_model: PluginName, traces: Path, plugins_root: Path
) -> str:
    """승인자가 보는 것. 무엇을 승인하는지 모르고 승인하지 않게 도구와 인자를 그대로 보인다.

    안내하는 명령은 그대로 복사해 쓸 수 있어야 한다. 거부 줄은 `--reason` 에서 끝나 사유를 이어
    적게 한다. 자리표시자를 두면 그대로 친 것이 진짜 사유로 기록되어, 사유 없는 거부를 막자는
    규칙이 안내 줄로 우회된다. 두 줄이 이 일시정지의 자리를 싣는다. 그래서 이 줄은 이 일시정지에만
    쓰이고, 재개가 다시 멈춘 뒤 옛 줄을 그대로 치면 새 일시정지를 승인하지 않고 진단으로 끝난다.
    """
    args = json.dumps(event.args, ensure_ascii=False)
    command = f"agent-os resume {event.run_id} --pause-index {index}"
    options = _inherited_options(default_model, traces, plugins_root)
    return (
        f"일시정지: {event.run_id}\n"
        f"도구: {event.tool}\n"
        f"인자: {args}\n"
        f"승인: {command}{options} --approve\n"
        f"거부: {command}{options} --deny --reason\n"
    )


def _inherited_options(default_model: PluginName, traces: Path, plugins_root: Path) -> str:
    """재개가 같은 모델과 디렉터리를 쓰도록 물려준다. 디렉터리는 기본값에서 벗어난 것만 붙인다.

    기본 모델의 이름은 코드의 기본값이 없어 언제나 운영자가 고른 값이므로 언제나 싣는다. 환경변수로
    골랐어도 같다. 싣지 않으면 환경변수가 없는 셸에서 안내한 명령을 그대로 친 재개가 이름 없음으로
    끝난다.

    디렉터리를 옮겨 실행했으면 재개도 거기서 읽어야 한다. 트레이스만 물려주고 플러그인 루트를
    빠뜨리면 안내한 명령이 에이전트를 못 찾아 그대로 실패한다 — 안내가 작동하지 않으면 안내가
    아니다. 디렉터리 옵션이 늘면 여기 한 줄이 는다.
    """
    directories = (
        (traces, DEFAULT_TRACES, "--traces"),
        (plugins_root, DEFAULT_PLUGINS_ROOT, "--plugins-root"),
    )
    return f" --model {_as_argument(default_model)}" + "".join(
        f" {flag} {_as_argument(chosen)}"
        for chosen, default, flag in directories
        if chosen != default
    )


def _as_argument(path: Path | str) -> str:
    """셸이 한 인자로 읽도록 인용한다. 공백뿐 아니라 `$` 와 따옴표도 그대로 전달돼야 한다.

    직접 큰따옴표를 씌우면 그 안에서 셸이 `$` 와 백틱을 여전히 해석해, 안내한 명령이 다른
    디렉터리를 읽게 된다. 이 함수가 고치려던 실패와 같은 모양이다. 테스트가 `shlex.split` 으로
    되읽으므로 둘이 서로의 역이다.
    """
    return shlex.quote(str(path))
