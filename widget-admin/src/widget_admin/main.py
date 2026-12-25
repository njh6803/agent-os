"""`widget-admin` 명령의 진입점: `serve`, `migrate`, `backup`(ADR 0064, ADR 0066, ADR 0068).

`widget-admin serve --backups <폴더> [--host <주소>] [--port <번호>]` 는 위젯 관리 서버를 띄운다.
기본 주소는 `127.0.0.1:8100` 이다. 서버는 떠 있는 동안 백업 폴더의 `.server.lock` 을 쥐고(백업
명령과 복원이 그 사이에 돌지 못하게), 뜰 때 `.backup.lock` 이 비어 있으면 만들다 만 `.partial` 을
치운다. `widget-admin migrate` 는 위젯 쪽 표를 마지막 판까지 앞으로만 올린다.
`widget-admin backup create --backups <폴더> [--keep <개수>]` 는 위젯 쪽 백업 하나를 만들고,
`widget-admin backup list --backups <폴더>` 는 그 목록을 찍고, `widget-admin backup restore <이름>
--backups <폴더> [--yes]` 는 위젯 쪽 데이터베이스를 그 백업으로 덮어쓴다(서버를 멈춘 뒤 친다.
`migrate` 를 거치지 않는다). 셋은 `widget_admin.backups` 와 `widget_admin.backup_command` 가 한다.
모두 `python -m widget_admin.main` 으로도 돈다.

**연결 문자열은 환경 변수 `WIDGET_ADMIN_DATABASE_URL` 하나로만 받는다.** 비밀번호가 든 값이라 명령줄
인자로 받지 않는다(프로세스 목록과 셸 이력에 남는다). 그 밖의 환경 변수와 파일은 서버의 구성으로
읽지 않는다. 읽지 못하는 진단도 값을 싣지 않는다(원칙 V). 비밀번호가 든 값이라 표준 오류가 셸 이력과
CI 로그로 흘러가기 때문이다. `backup list` 는 도구를 부르지 않으므로 이 값을 읽지 않는다.

**백업 명령의 폴더 인자 `--backups` 는 기본값이 없다.** 빠지면 argparse 가 2 로 끝내고 아무것도
바꾸지 않는다. 도구(`pg_dump`, `pg_restore`, `psql`)를 띄우는 앞머리와 접속 정보는 `_backup_tooling`
하나가 짓고(운영에서 앞머리는 비어 있다), 시험이 그 함수를 갈아 끼운다. 앞머리를 바꾸는 환경 변수나
인자는 두지 않는다.

**닿는지와 표의 판은 여기서 보지 않는다.** 앱의 수명이 열릴 때 가장 바깥 미들웨어가 본다
(`widget_admin.lifespan`). 그래서 uvicorn 에 수명을 늘 켜라고 넘기고(`lifespan="on"`), 확인에서
멈추면 uvicorn 이 종료 코드 3 으로 끝난다. 이 함수가 3 을 1 로 바꾸지 않는다.

**`--host` 판정은 Agent OS 의 `serve` 와 같은 사본이다**(ADR 0056 결정 "루프백 규칙의 예외"). 판정
사례는 `tests/fixtures/container_network/cases.json` 이 잠근다. 진단의 글은 `serve` 의 것에서 까닭의
줄 하나만 다르다. 이 서버에는 토큰도 트레이스도 없어서다.

이 모듈은 `agent_os` 를 import 하지 않는다(import-linter 의 독립 계약).
"""

from __future__ import annotations

import argparse
import asyncio
import io
import os
import sys
from collections.abc import Sequence
from importlib.metadata import version
from pathlib import Path
from typing import NamedTuple, TextIO

import uvicorn

from widget_admin.backup_command import create_command, list_command, restore_command
from widget_admin.backups import (
    SERVER_BUSY_MESSAGE,
    HeldLock,
    LocalBackups,
    OwnBuild,
    SystemClock,
    ToolConnection,
    sweep_if_free,
)
from widget_admin.database import (
    DatabaseUrl,
    WidgetAdminDatabase,
    known_revisions,
    parse_database_url,
)
from widget_admin.exit_codes import EXIT_FAILED, EXIT_FINISHED
from widget_admin.operator_login import AGENT_OS_URL_ENV, parse_agent_os_url
from widget_admin.portal_check import PORTAL_URL_ENV, parse_portal_url
from widget_admin.server import create_app

DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 8100
# 데이터베이스 주소도 환경 변수로만 들어온다. 비밀번호가 든 값이라 명령줄 인자로 받지 않는다.
DATABASE_URL_ENV = "WIDGET_ADMIN_DATABASE_URL"
# 바인딩을 허용하는 주소 전부. 진단에 그대로 실려서, 순서가 실행마다 달라지면 운영자가 읽는 문장이
# 달라진다. Agent OS 의 `serve`(`agent_os.main`)와 관리 화면, 위젯, 위젯 테스트 페이지, 위젯 관리
# 화면이 같은 목록과 같은 예외를 따로 든다. 바꾸면 여섯을 함께 고치고, 같은 판정을 내는지는
# `tests/fixtures/container_network/cases.json` 이 잠근다.
LOOPBACK_HOSTS = ("127.0.0.1", "::1")
# 루프백 규칙의 예외. 둘이 함께 있을 때만 `0.0.0.0` 하나가 더 허용된다. 표지 파일은 이미지를 지을 때
# root 소유로 굽고(앱 사용자는 만들 수 없고 개발 PC 에는 그 경로가 없다) "이미지 안에서만"을,
# compose 가 주는 환경 변수가 "명시적"을 맡는다. 이름과 경로는 여섯 프로세스가 같은 것을 쓴다.
IMAGE_MARKER = Path("/etc/agent-os/image")
CONTAINER_NETWORK_ENV = "AGENT_OS_CONTAINER_NETWORK"
CONTAINER_NETWORK_HOST = "0.0.0.0"
# 서버를 멈출 때 연결이 남은 응답을 기다리는 상한(초). Agent OS 와 같다. uvicorn 의 기본값은 연결이
# 전부 끝날 때까지 앱의 수명을 닫지 않는다.
SHUTDOWN_GRACE_SECONDS = 5

_NOT_LOOPBACK_DIAGNOSTIC = (
    "--host 는 루프백만 받는다({allowed}). 받은 값: {host}\n"
    "  벗어나면 TLS 없이 평문으로 열리고, 앞단 프록시가 넘기는 경로의 목록도 지나지 않는다.\n"
    "  원격에서 보려면 SSH 포트 포워딩을 쓴다: ssh -L {port}:127.0.0.1:{port} <서버>"
)
_ENV_HINT_DIAGNOSTIC = (
    "  이미지 안에서 컨테이너 네트워크 주소({container})에 묶으려면"
    f" 환경 변수 {CONTAINER_NETWORK_ENV}=1 도 준다."
)
_OUTSIDE_IMAGE_DIAGNOSTIC = (
    f"  {CONTAINER_NETWORK_ENV} 는 이미지 밖에서는 켜지지 않는다"
    f"(표지 파일 {IMAGE_MARKER.as_posix()} 가 없다)."
)
_CONTAINER_NETWORK_DIAGNOSTIC = (
    "--host 는 루프백이나 컨테이너 네트워크 주소만 받는다({allowed}). 받은 값: {host}\n"
    "  컨테이너 네트워크 주소는 {container} 하나다. 다른 주소와 이름은 받지 않는다.\n"
    "  원격에서 보려면 SSH 포트 포워딩을 쓴다: ssh -L {port}:127.0.0.1:{port} <서버>"
)
_NOT_ONE_ENV_DIAGNOSTIC = (
    f"{CONTAINER_NETWORK_ENV} 는 비우거나 1 만 받는다. 받은 값: {{value}}\n"
    "  오타가 조용히 꺼짐으로 읽히지 않게 시작 자리에서 끝낸다."
)
# 데이터베이스 주소의 진단은 높임말이다. 글은 명세 widget-admin-server 의 "멈출 때의 글"이 원천이고,
# `serve` 와 `migrate` 가 같은 글을 쓴다. 비밀번호가 든 값이라 값은 싣지 않는다(원칙 V). 이름이
# 공개인 까닭은 배포 안내의 시험(widget-admin-server 04 가 더한다)이 이 글을 안내의 표와 견주려고
# 읽기 때문이다. 글에 ADR 번호를
# 싣지 않는다. 운영자는 ADR 을 모르고, 안내는 저장소 안의 말을 쓰지 않아 옮겨 적을 수 없다.
NO_DATABASE_URL_DIAGNOSTIC = (
    f"{DATABASE_URL_ENV} 이 비어 있습니다. widget-admin 의 serve 와 migrate 는 PostgreSQL"
    " 데이터베이스가 있어야 돕니다.\n"
    "  단독 배포에서는 compose 가 .env 의 WIDGET_ADMIN_DATABASE_PASSWORD 로 이 값을 짓습니다."
    " 개발 PC 의 값은 README 에 있습니다."
)
UNREADABLE_DATABASE_URL_DIAGNOSTIC = (
    f"{DATABASE_URL_ENV} 을 읽지 못했습니다."
    " postgresql://계정:비밀번호@호스트:포트/데이터베이스 꼴이어야 합니다.\n"
    "  값에는 비밀번호가 들어 있어 여기 찍지 않습니다. 비밀번호에 @ 가 들면 주소를 읽지 못하므로,"
    " 비밀번호는 영문자와 숫자만 씁니다."
)
# Agent OS 서버의 주소의 진단도 높임말이고 데이터베이스 주소의 글과 같은 꼴이다. 값이 없는 것과 읽지
# 못한 것을 한 글로 말한다. 주소에 사용자 정보가 들 수 있어 값은 싣지 않는다(원칙 V).
NO_AGENT_OS_URL_DIAGNOSTIC = (
    f"{AGENT_OS_URL_ENV} 이 비어 있거나 읽지 못했습니다. widget-admin 의 serve 는 로그인을 확인할"
    " Agent OS 서버의 주소가 있어야 뜹니다.\n"
    "  http:// 나 https:// 로 시작하는 서버의 주소 하나여야 하고,"
    " 경로, 사용자 정보, 쿼리, 조각은 들 수 없습니다. 값은 여기 찍지 않습니다.\n"
    "  단독 배포에서는 compose 가 이 값을 줍니다."
)


# 환경 변수에 값이 있는데 읽지 못했다는 표지. 주소는 `http://` 로 시작하므로 이 값과 겹치지 않는다.
UNREADABLE_PORTAL_URL = "unreadable"
UNREADABLE_PORTAL_URL_DIAGNOSTIC = (
    f"{PORTAL_URL_ENV} 을 읽지 못했습니다. 위젯 테스트 페이지의 서버의 주소는 선택 값이지만"
    " 적었으면 읽을 수 있어야 뜹니다.\n"
    "  http:// 나 https:// 로 시작하는 서버의 주소 하나여야 하고,"
    " 경로, 사용자 정보, 쿼리, 조각은 들 수 없습니다. 값은 여기 찍지 않습니다.\n"
    "  단독 배포에서는 compose 가 이 값을 줍니다."
)


class ContainerNetwork(NamedTuple):
    """루프백 규칙의 예외를 켜는 두 입력. 판정은 이 값만 보고 파일도 환경도 읽지 않는다.

    `image_marker` 는 표지 파일(`IMAGE_MARKER`)이 있는가(파일인지는 가리지 않는다), `env` 는 환경
    변수의 값(없으면 `None`)이다.
    """

    image_marker: bool
    env: str | None


def main(argv: Sequence[str] | None = None) -> int:
    _use_utf8(sys.stdout, sys.stderr)
    args = _parser().parse_args(argv)
    if args.command == "serve":
        return _serve(str(args.host), int(args.port), Path(str(args.backups)))
    if args.command == "backup":
        backups = Path(str(args.backups))
        if args.backup_command == "create":
            return _backup_create(backups, None if args.keep is None else int(args.keep))
        if args.backup_command == "restore":
            return _backup_restore(backups, str(args.name), yes=bool(args.yes))
        return _backup_list(backups)
    return _migrate()


def _positive_int(text: str) -> int:
    """`--keep` 의 값. 1 이상의 정수만 받는다. 0 은 방금 만든 백업까지 지우는 값이다."""
    try:
        number = int(text)
    except ValueError:
        raise argparse.ArgumentTypeError(f"정수가 아니다: {text}") from None
    if number < 1:
        raise argparse.ArgumentTypeError(f"1 이상이어야 한다: {text}")
    return number


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="widget-admin", description="위젯 관리 서버")
    commands = parser.add_subparsers(dest="command", required=True)
    serve = commands.add_parser("serve", help="위젯 관리 서버를 띄운다")
    serve.add_argument("--host", default=DEFAULT_HOST, help="듣는 주소(루프백만 받는다)")
    serve.add_argument("--port", type=int, default=DEFAULT_PORT, help="듣는 포트")
    # 기본값이 없다. 상대 경로 기본값이면 같은 작업 폴더에서 뜨는 서버들이 같은 `.server.lock`을
    # 다퉈 둘째가 뜨지 않는다(명세 ops-backup-upgrade "서버 명령").
    serve.add_argument(
        "--backups", type=Path, required=True, help="백업 폴더. 서버가 떠 있는 내내 잠금을 쥔다"
    )
    commands.add_parser("migrate", help="위젯 쪽 표를 마지막 판까지 올린다")
    backup = commands.add_parser(
        "backup", help="위젯 쪽 백업을 만들고 본다(WIDGET_ADMIN_DATABASE_URL 로 받는다)"
    )
    backup_commands = backup.add_subparsers(dest="backup_command", required=True)
    create = backup_commands.add_parser("create", help="위젯 쪽 백업 하나를 만든다")
    create.add_argument("--backups", type=Path, required=True, help="백업 폴더")
    create.add_argument(
        "--keep",
        type=_positive_int,
        default=None,
        help="서버 명령으로 만든 백업 가운데 최근 이 개수만 남기고 지운다(1 이상)",
    )
    backup_list = backup_commands.add_parser("list", help="위젯 쪽 백업 목록을 찍는다")
    backup_list.add_argument("--backups", type=Path, required=True, help="백업 폴더")
    restore = backup_commands.add_parser(
        "restore", help="위젯 쪽 데이터베이스를 그 백업으로 덮어쓴다(서버를 멈춘 뒤 친다)"
    )
    restore.add_argument("name", help="복원할 백업의 이름(확장자 없이)")
    restore.add_argument("--backups", type=Path, required=True, help="백업 폴더")
    restore.add_argument("--yes", action="store_true", help="확인을 묻지 않고 덮어쓴다")
    return parser


def _serve(host: str, port: int, backups: Path) -> int:
    """위젯 관리 서버를 세운다. 구성 오류는 요청 시점이 아니라 여기서 끝난다.

    진단을 모아 한 번에 낸다. 하나씩 내면 운영자가 고치고 다시 치고 또 막힌다. 값이 있으면 객체를
    지어 앱에 넘기기만 한다. 닿는지와 표의 판은 앱의 수명이 열릴 때 가장 바깥 미들웨어가 본다.
    """
    database_url = _read_database_url()
    agent_os_url = _read_agent_os_url()
    portal_url = _read_portal_url()
    problems: list[str] = []
    binding = binding_problem(host, str(port), _container_network())
    if binding is not None:
        problems.append(binding)
    if isinstance(database_url, str):
        problems.append(database_url)
    if agent_os_url is None:
        problems.append(_agent_os_url_problem())
    if portal_url == UNREADABLE_PORTAL_URL:
        problems.append(UNREADABLE_PORTAL_URL_DIAGNOSTIC)
    if problems or isinstance(database_url, str) or agent_os_url is None:
        sys.stderr.write("".join(f"{problem}\n" for problem in problems))
        return EXIT_FAILED
    # 서버 잠금은 설정을 다 확인한 뒤, 소켓을 열기 전에 쥔다(명세 "한 번에 하나")
    volume = LocalBackups(backups)
    server_lock = _hold_server_lock(volume)
    if server_lock is None:
        return EXIT_FAILED
    try:
        _sweep_on_start(volume)
        uvicorn.run(
            create_app(
                database=_build_database(database_url),
                stderr=sys.stderr,
                agent_os_url=agent_os_url,
                portal_url=None if portal_url == UNREADABLE_PORTAL_URL else portal_url,
            ),
            host=host,
            port=port,
            timeout_graceful_shutdown=SHUTDOWN_GRACE_SECONDS,
            # `auto` 는 앱이 수명을 모른다고 보면 경고만 찍고 소켓을 연다. 데이터베이스를 확인하지
            # 못한 서버가 뜨는 길이라, 수명은 늘 켜고 확인이 막으면 uvicorn 이 3 으로 끝나게 한다.
            lifespan="on",
        )
    finally:
        server_lock.release()
    return EXIT_FINISHED


def _hold_server_lock(volume: LocalBackups) -> HeldLock | None:
    """백업 폴더의 `.server.lock`을 쥔다. 쥐었으면 그것을, 못 쥐었으면 한 줄을 찍고 `None`이다.

    폴더가 없으면 만든다. 폴더를 쓰지 못하면(읽기 전용 같은 것) 그 사실을 한 줄로 찍고 `None`이다.
    """
    try:
        volume.prepare()
        lock = volume.try_server_lock()
    except OSError as error:
        sys.stderr.write(f"백업 폴더를 쓰지 못했다({type(error).__name__}).\n")
        return None
    if lock is None:
        sys.stderr.write(f"{SERVER_BUSY_MESSAGE}\n")
    return lock


def _sweep_on_start(volume: LocalBackups) -> None:
    """서버가 뜰 때 남은 `.partial`을 치운다. 치우지 못해도 서버는 뜬다(명세 "만들다 만 것
    치우기")."""
    try:
        sweep_if_free(volume, SystemClock())
    except OSError as error:
        sys.stderr.write(f"만들다 만 것을 치우지 못했다({type(error).__name__}).\n")


def _read_database_url() -> DatabaseUrl | str:
    """환경 변수의 주소를 읽는다. 읽었으면 주소, 못 읽었으면 그 진단이다.

    `serve` 와 `migrate` 와 `backup create` 와 `backup restore` 가 같은 판정과 같은 글을 쓴다.
    값에는 비밀번호가 들어 있어 진단은 값을 싣지 않는다(원칙 V). 앞뒤의 공백과 개행은 걷고 읽는다.
    """
    value = os.environ.get(DATABASE_URL_ENV, "").strip()
    if not value:
        return NO_DATABASE_URL_DIAGNOSTIC
    url = parse_database_url(value)
    if url is None:
        return UNREADABLE_DATABASE_URL_DIAGNOSTIC
    return url


def _read_agent_os_url() -> str | None:
    """환경 변수의 Agent OS 서버 주소를 읽는다. 읽었으면 주소, 없거나 못 읽었으면 `None`.

    `serve` 만 읽는다. 로그인 확인이 이 주소로 가고, `migrate` 와 백업 명령은 Agent OS 를 부르지
    않는다. 값이 없는 것과 읽지 못한 것은 같은 진단으로 멈춘다. 둘 다 운영자가 같은 자리를 고친다.
    """
    return parse_agent_os_url(os.environ.get(AGENT_OS_URL_ENV, ""))


def _read_portal_url() -> str | None:
    """환경 변수의 위젯 테스트 페이지의 서버 주소를 읽는다. 없으면 `None`, 읽지 못하면 표지.

    `serve` 만 읽는다. 사이트의 열림을 묻고 로그인 서버의 비밀 값 암호화와 상태를 맡기는 주소이고
    없어도 뜬다(없으면 열림과 상태를 "확인하지 못했다"로 답하고 로그인 서버 등록과 비밀 값이나
    이름을 바꾸는 고치기는 502 다). 적었는데 읽지 못한 값은 운영자가 잘못 적은 것이라 뜨지 않는다.
    """
    value = os.environ.get(PORTAL_URL_ENV, "").strip()
    if not value:
        return None
    return parse_portal_url(value) or UNREADABLE_PORTAL_URL


def _agent_os_url_problem() -> str:
    """Agent OS 서버의 주소가 없거나 읽지 못했을 때의 멈출 때의 글. 값은 싣지 않는다."""
    return NO_AGENT_OS_URL_DIAGNOSTIC


def _build_database(url: DatabaseUrl) -> WidgetAdminDatabase:
    """데이터베이스 객체를 짓는 자리. 닿지 못해 기다리는 알림은 표준 오류로 간다.

    조립이라 여기 하나로 모았고, 시험이 기다림의 길이를 줄인 객체로 바꿔 끼운다.
    """
    return WidgetAdminDatabase(url, notice=_notice)


def _notice(message: str) -> None:
    sys.stderr.write(f"{message}\n")


def _migrate() -> int:
    """위젯 쪽 표를 이 판의 마지막 판까지 올린다. 주소는 환경 변수로만 받는다.

    결과 글은 성공이면 표준 출력, 멈췄으면 표준 오류로 간다. 객체가 글 대신 예외를 던지면 예외의
    글을 싣지 않고 까닭만 싣는 글로 바꿔 끝낸다.
    """
    url = _read_database_url()
    if isinstance(url, str):
        sys.stderr.write(f"{url}\n")
        return EXIT_FAILED
    return asyncio.run(_migrate_database(_build_database(url)))


async def _migrate_database(database: WidgetAdminDatabase) -> int:
    try:
        result = await database.migrate()
    except Exception as error:  # 어떤 예외든 까닭만 싣는 글로 바꿔 끝낸다
        sys.stderr.write(f"{database.unexpected_problem(error)}\n")
        code = EXIT_FAILED
    else:
        (sys.stdout if result.ok else sys.stderr).write(f"{result.message}\n")
        code = EXIT_FINISHED if result.ok else EXIT_FAILED
    try:
        await database.close()
    except Exception as error:  # 닫다 실패해도 예외의 글과 역추적은 싣지 않는다
        sys.stderr.write(f"{database.close_problem(error)}\n")
        return EXIT_FAILED
    return code


class BackupTooling(NamedTuple):
    """백업 도구를 띄우는 방법. `prefix` 는 도구 앞에 붙이는 명령이고 `connection` 은 도구가 붙을
    데이터베이스다."""

    prefix: Sequence[str]
    connection: ToolConnection


def _backup_tooling(url: DatabaseUrl) -> BackupTooling:
    """도구 앞머리와 접속 정보를 짓는 자리. 조립이라 여기 하나로 모았고, 시험이 갈아 끼운다.

    운영에서 앞머리는 비어 이미지 안의 `pg_dump` 와 `psql` 을 그대로 부르고, 접속 정보는 서버가 쓰는
    데이터베이스 주소와 같다. 시험의 앞머리는 테스트 데이터베이스 컨테이너 안에서 도구를 부르는
    `docker exec` 이고 접속 정보는 그 컨테이너 안의 것이다(명세 Testing Decisions "도구를 띄우는
    이음매"). 앞머리를 바꾸는 환경 변수나 인자는 두지 않는다.
    """
    parts = url.parts()
    return BackupTooling(
        prefix=(),
        connection=ToolConnection(
            host=parts.host,
            port=parts.port,
            user=parts.user,
            database=parts.database,
            password=parts.password,
        ),
    )


def _backup_create(backups: Path, keep: int | None) -> int:
    """위젯 쪽 백업 하나를 만든다. 주소는 환경 변수로만 받는다. 값은 글에 싣지 않는다."""
    url = _read_database_url()
    if isinstance(url, str):
        sys.stderr.write(f"{url}\n")
        return EXIT_FAILED
    tooling = _backup_tooling(url)
    return create_command(
        LocalBackups(backups, tool_prefix=tooling.prefix, connection=tooling.connection),
        SystemClock(),
        product_version=version("widget-admin"),
        keep=keep,
        stdout=sys.stdout,
        stderr=sys.stderr,
    )


def _backup_restore(backups: Path, name: str, *, yes: bool) -> int:
    """백업 하나로 위젯 쪽 데이터베이스를 덮어쓴다. 주소는 환경 변수로만 받는다.

    이 빌드가 아는 것(표의 판 사슬과 제품 판)을 여기서 모아 규칙에 넘긴다. 표의 판 사슬은
    마이그레이션 파일을 읽어 얻고 데이터베이스에는 붙지 않는다. `migrate`를 거치지 않는다.
    """
    url = _read_database_url()
    if isinstance(url, str):
        sys.stderr.write(f"{url}\n")
        return EXIT_FAILED
    tooling = _backup_tooling(url)
    return restore_command(
        LocalBackups(backups, tool_prefix=tooling.prefix, connection=tooling.connection),
        SystemClock(),
        name=name,
        own=OwnBuild(product_version=version("widget-admin"), revisions=known_revisions()),
        yes=yes,
        stdin=sys.stdin,
        stdout=sys.stdout,
        stderr=sys.stderr,
    )


def _backup_list(backups: Path) -> int:
    """백업 목록을 찍는다. 도구를 부르지 않으므로 데이터베이스 주소를 읽지 않는다."""
    return list_command(LocalBackups(backups), SystemClock(), stdout=sys.stdout, stderr=sys.stderr)


def _container_network() -> ContainerNetwork:
    """지금 프로세스의 두 입력. 판정(`binding_problem`)과 달리 파일과 환경을 읽는 자리다."""
    return ContainerNetwork(
        image_marker=IMAGE_MARKER.exists(), env=os.environ.get(CONTAINER_NETWORK_ENV)
    )


def binding_problem(host: str, port: str, network: ContainerNetwork) -> str | None:
    """듣는 주소의 구성 오류. 받으면 `None`. `port` 는 SSH 안내에 싣는다.

    루프백 둘은 늘 받는다. `0.0.0.0` 하나는 표지 파일이 있고 환경 변수가 `1` 일 때만 더 받는다.
    다른 IPv4 주소, `::`, 이름은 예외가 켜져도 거부한다. 컨테이너 네트워크의 주소는 뜰 때마다 바뀌고
    프록시는 뒷단에 IPv4 로만 걸기 때문이다. 환경 변수가 없거나 비었으면 꺼진 것이고, `1` 이 아닌
    값은 호스트와 상관없이 구성 오류다.

    진단은 경우마다 다르다. 환경 변수만 있고 표지 파일이 없으면 이미지 밖에서는 켜지지 않는다고
    말하고, 표지 파일만 있고 환경 변수가 없으면 지금의 진단에 그 환경 변수를 알린다. 사례는
    `tests/fixtures/container_network/cases.json` 이다.
    """
    if network.env not in (None, "", "1"):
        return _NOT_ONE_ENV_DIAGNOSTIC.format(value=network.env)
    if host in LOOPBACK_HOSTS:
        return None
    enabled = network.image_marker and network.env == "1"
    if enabled and host == CONTAINER_NETWORK_HOST:
        return None
    if enabled:
        return _CONTAINER_NETWORK_DIAGNOSTIC.format(
            allowed=", ".join((*LOOPBACK_HOSTS, CONTAINER_NETWORK_HOST)),
            host=host,
            container=CONTAINER_NETWORK_HOST,
            port=port,
        )
    base = _NOT_LOOPBACK_DIAGNOSTIC.format(allowed=", ".join(LOOPBACK_HOSTS), host=host, port=port)
    if host != CONTAINER_NETWORK_HOST:
        return base
    if network.image_marker:
        return f"{base}\n{_ENV_HINT_DIAGNOSTIC.format(container=CONTAINER_NETWORK_HOST)}"
    if network.env == "1":
        return f"{base}\n{_OUTSIDE_IMAGE_DIAGNOSTIC}"
    return base


def _use_utf8(*streams: TextIO) -> None:
    """Windows 콘솔의 cp949 가 한국어 진단을 깨뜨리지 않게 한다(CLAUDE.md 환경 함정)."""
    for stream in streams:
        if isinstance(stream, io.TextIOWrapper):
            stream.reconfigure(encoding="utf-8")


if __name__ == "__main__":
    sys.exit(main())
