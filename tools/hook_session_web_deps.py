"""SessionStart 훅(startup|resume|clear|fork). 클라우드 세션이면 커밋 전 검사가 돌 준비를 한다.

준비는 여섯이다. git 훅(pre-commit), 맞는 판의 Node, Docker 데몬, web 의존성, web 시험의 브라우저,
`origin/HEAD`. 파일 이름은 처음 하던 일(web 의존성)대로다. 등록과 훅 러너의 사례가 그 이름을 든다.

**git 훅과 web 의존성.** 클라우드 세션의 VM 에는 `web/node_modules` 가 없어, web verify 와
러너(tools/run_checks.py)를 돌리기 전에 `pnpm -C web install --frozen-lockfile` 을 손으로 쳐야
했다(일지 2026-10-07-05, 대기열 138). 새 클론이라 pre-commit 의 git 훅도 없어, 손으로
`uv run pre-commit install` 을 치기 전의 커밋은 인용 대조·변이 표 원문 확인·헌법 판 검사·커밋 메시지
검사(넷 다 CI 에 없다)를 조용히 건너뛴다(일지 2026-10-07-10 의 회고, 헌법 판 검사는 대기열 31). 공식
문서(code.claude.com 의 cloud-environments, "Setup scripts vs. SessionStart hooks", 2026-10-07
읽음)는 설정 스크립트를 VM 을 갖추는 자리로, 프로젝트 설치를 SessionStart 훅의 자리로 가른다. 설정
스크립트는 환경 캐시가 있으면 건너뛰고, 훅은 시작과 이어짐마다 돈다. 클라우드 세션에서만 깔려면
`CLAUDE_CODE_REMOTE` 가 `true` 인지 보는 예를 같은 문서가 든다.

**origin/HEAD**(harness cloud-session-sets-origin-head, 대기열
cloud-session-clone-has-no-origin-head). 클라우드 세션의 클론에는 `origin/HEAD` 가 없었다(2026-12-31
의 클라우드 컨테이너에서 `git symbolic-ref refs/remotes/origin/HEAD` 가 실패하는 것을 손으로 봤다).
내장 `/security-review` 는 `git diff origin/HEAD...` 로 변경을 모아, 없으면 실패해 손으로
`git remote set-head origin dev` 를 쳐야 했다. `origin/HEAD` 가 커밋을 가리키지 않을 때만 기준
브랜치 `dev` 로 세우고, `origin/dev` 를 받은 적이 없는 클론이면 먼저 받는다(그 ref 가 없으면
`set-head` 가 `Not a valid ref` 로 실패한다). 받지 못하면 `main` 으로 대신 세우지 않고 알린다.
`main` 으로 세우면 보안 리뷰가 조용히 다른 범위를 본다.

**Node, Docker, 브라우저**(harness cloud-session-runs-precommit, 2026-12-28 의 클라우드 컨테이너에서
손으로 봤다). 셋 다 없으면 문서만 바꾼 커밋도 pre-commit 에서 막혔다.

- 기본 `node` 가 22판인데 `web/package.json` 의 `engines` 는 24판이다. 이미지의 `/opt/node24` 를
  `PATH` 앞에 둔다. 뒤의 Bash 명령에는 `CLAUDE_ENV_FILE` 에 적은 `export` 줄로 닿고(공식 hooks
  문서의 "Persist environment variables", 2026-12-28 읽음), 훅 자신의 뒤 단계에는 `os.environ` 으로
  닿는다.
- 데이터베이스 시험이 붙는 테스트 컨테이너(`compose.test.yaml`)를 띄울 Docker 데몬이 없다. 데몬을
  제 세션으로 띄워 훅이 끝난 뒤에도 남긴다. 컨테이너는 러너가 띄운다. Docker Hub 는 주소를 여럿이 써
  `429` 를 낸 적이 있어 우회 저장소(`DOCKER_MIRROR`)를 건다. 이미지는 digest 로 고정돼 어디서 받아도
  같다.
- 이미지의 `chromium_headless_shell-<판 번호>` 폴더에 Playwright 가 기대하는 것과 다른 Chrome 이 든
  날이 있다(2026-12-28 에 본 이미지는 153 자리에 159 였고, 159 에서는 web 시험 하나가 실패했다). 그
  폴더의 실행 파일은 감싸개이고, Playwright 가 받았던 원래 판을 `headless_shell_as_downloaded` 에
  남겨 둔다. 감싸개의 스위치 `CHROMIUM_HEADLESS_SHELL=playwright` 를 뒤의 명령에 켜면 감싸개를 거친
  채 원래 판이 뜬다(root 의 브라우저에게서 토큰·로그인·로그 자리를 가리는 일은 그대로다. 이미지의
  기본값 `CHROMIUM_CONFINE=hide-only` 라 샌드박스를 켜 주지는 않는다). 기대하는 판은 설치된
  playwright 의 `browsers.json` 에서 읽는다.

판정은 넷이다. 환경 변수 `CLAUDE_CODE_REMOTE` 가 `true` 이고, 페이로드의 `source` 가 startup·resume·
clear·fork 일 때만 돈다(`/clear` 와 fork 는 새 세션이라 `CLAUDE_ENV_FILE` 에 적은 줄이 이어지지
않는다고 보고 다시 적는다. 재지 않은 어림이다. compact 는 같은 세션이라 뺐다). 그 위에서 단계마다
프로젝트 루트의 파일을 본다(`plan`). `.pre-commit-config.yaml` 이
있으면 git 훅, `.git` 이 있으면 origin/HEAD, `web/package.json` 의 `engines.node` 가 있으면 Node,
`compose.test.yaml` 이 있으면 Docker, `web/pnpm-lock.yaml` 이 있으면 pnpm, `web/package.json` 이
playwright 를 쓰면 브라우저다. git 훅이 먼저고 origin/HEAD 가 맨 뒤다(원격에서 받을 수 있어, 앞에
두면 느리거나 멈춘 fetch 가 뒤 준비의 시간을 쓴다). 앞의 것이 빠진 커밋은 조용하고 뒤의 것이 빠진
검사는 시끄럽게 빨갛다. Node 는 pnpm 앞에, 브라우저는 playwright 가 깔린 뒤에 온다. `uv run` 은 빈
`.venv` 를 먼저 맞춘다(등록의 `--no-sync` 가 만든 빈 `.venv`, 일지 2026-10-07-10). 모든 단계는 훅
안의 시간 제한 하나를 나눠 쓴다(`run_steps`). 루트는 `CLAUDE_PROJECT_DIR` 이 먼저다. 페이로드의
`cwd` 는 Claude 가 `cd` 하면 따라 움직이고 `CLAUDE_PROJECT_DIR` 은 세션이 시작된 루트에 머문다(공식
hooks 문서). 이미 맞게 갖춰져 있으면 곧 끝난다(시간은 `.claude/rules/tools.md`). 성공하면 아무것도
내지 않는다. 실패하거나 명령을 찾지 못하거나 시간 안에 끝나지 않으면, 모델에게 `additionalContext`
로, 사용자에게 `systemMessage` 로 손으로 칠 명령(있으면)과 함께 알리고 0 으로 끝난다. SessionStart
는 종료 코드로 세션을 막지 못한다(공식 hooks 문서). 명령은 `shutil.which` 로 찾는다.

못 보는 것: 로컬 세션에서는 아무것도 하지 않는다. 로컬은 주 체크아웃에서 한 번 치는 pre-commit
install 과 체크아웃마다 손으로 까는 pnpm 의 규약이 `docs/constitution/operations.md` 가드레일에
있다. 루트가 워크트리이면 pre-commit install 이 공유 git 훅의 인터프리터를 그 워크트리의 것으로
덮는다(같은 가드레일의 경고. 클라우드 세션은 새 클론이라 워크트리에 서지 않는다). 여러 저장소를 연
클라우드 세션은 저장소의 `.claude/settings.json` 훅을 싣지 않는다(공식 문서). Claude 의 첫 응답은
SessionStart 훅이 끝날 때까지 기다리므로(공식 hooks 문서), 시간 제한까지 가면 첫 응답이 그만큼
늦는다. 이미 답하는 Docker 데몬은 우회 저장소 없이 그대로 둔다. 디스크가 남은 채 다시 열린
컨테이너에서 옛 데몬의 pid 파일이 남고 그 번호를 다른 프로세스가 쓰면 데몬이 뜨지 못한다(지우지 않고
로그 끝을 알린다. 겪어 보지 않은 어림이다). Playwright 를 올려 기대하는 판이 이미지에 없으면
받아 오지 않고 알리기만 한다. 감싸개의 스위치는 이미지의 약속이라, 이미지가 바뀌면 판정이
실패로 알린다. `origin/HEAD` 는 이미 커밋을 가리키면 `main` 이나 다른 브랜치를 가리켜도 그대로
둔다. 이미 받은 `origin/dev` 는 낡았어도 새로 받지 않는다. 기준이 `main` 인 `hotfix/*` 브랜치에서도
`dev` 를 가리킨다(클론에 하나뿐인 ref 다). `origin/dev` 를 받은 적이 없고 원격에도 dev 가 없는
저장소에서는 세우지 않고 시작마다 알린다. 얕은 클론이라 지금 브랜치와 `dev` 의 merge-base 가 없으면
`git diff origin/HEAD...` 는 여전히 실패하는데, 이 훅은 그것을 보지 않는다. e2e 와 사진 비교가
클라우드에서 도는지는 보지 않는다. 진짜 dockerd 와 진짜 브라우저는 시험이 띄우지 않고 클라우드
세션에서 본다.
"""

from __future__ import annotations

import json
import os
import re
import shlex
import shutil
import subprocess
import sys
import tempfile
import time
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import NamedTuple, TypedDict, TypeGuard

INSTALL_SOURCES = frozenset({"startup", "resume", "clear", "fork"})
# 등록의 timeout(300초)보다 짧게 두어, 넘기면 훅이 스스로 알리고 끝난다. 단계들이 나눠 쓴다.
# 테스트가 대조한다.
TIMEOUT_SECONDS = 240.0
MIN_STEP_SECONDS = 1.0
INSTALL_ARGS = ("install", "--frozen-lockfile")
PRE_COMMIT_CONFIG = ".pre-commit-config.yaml"
GIT_HOOKS_LABEL = "git 훅(pre-commit) 설치"
WEB_DEPS_LABEL = "web 의존성 설치"
PNPM_MISSING = "pnpm 을 PATH 에서 찾지 못했다. 위 명령은 pnpm 을 갖춘 뒤에 친다"
UV_MISSING = "uv 를 PATH 에서 찾지 못했다. 위 명령은 uv 를 갖춘 뒤에 친다"
_TAIL_LINES = 20

NODE_HOMES = Path("/opt")  # 클라우드 이미지는 판마다 `/opt/node<major>/bin` 에 Node 를 둔다
NODE_MISSING = "node 를 PATH 에서 찾지 못했다"

DOCKER_LABEL = "Docker 데몬 띄우기"
DOCKER_MISSING = "docker 를 PATH 에서 찾지 못했다"
DOCKER_MIRROR = "https://mirror.gcr.io"  # Docker Hub 의 우회 저장소
DOCKER_WAIT_SECONDS = 60.0
DOCKER_INFO_SECONDS = 10.0
DOCKER_POLL_SECONDS = 0.5
DOCKERD_LOG = "agent-os-dockerd.log"
COMPOSE_FILE = "compose.test.yaml"

ORIGIN_HEAD_LABEL = "origin/HEAD 세우기"
GIT_MISSING = "git 을 PATH 에서 찾지 못했다"
BASE_BRANCH = "dev"  # 기준 브랜치(`tools/base_rule.py` 의 DEV. 테스트가 대조한다)
_ORIGIN_HEAD = "refs/remotes/origin/HEAD"
_BASE_REF = f"refs/remotes/origin/{BASE_BRANCH}"
_BASE_REFSPEC = f"+refs/heads/{BASE_BRANCH}:{_BASE_REF}"

BROWSER_LABEL = "web 시험의 브라우저 판 맞추기"
IMAGE_BROWSERS = "/opt/pw-browsers"  # `PLAYWRIGHT_BROWSERS_PATH` 가 없을 때의 이미지 자리
SHELL_SWITCH = "CHROMIUM_HEADLESS_SHELL"  # 이미지 감싸개의 스위치
SHELL_AS_DOWNLOADED = "playwright"  # Playwright 가 받았던 원래 판으로 띄운다
SHELL_LINE = f"export {SHELL_SWITCH}={SHELL_AS_DOWNLOADED}"
# 셸 상태는 Bash 호출 사이에 남지 않는다
SAME_CALL = " && <커밋이나 검증 명령>"
_SHELL_NAME = "chromium-headless-shell"  # browsers.json 의 이름
_SHELL_PREFIX = "chromium_headless_shell"  # 브라우저 폴더의 이름


class Failure(NamedTuple):
    what: str
    reason: str
    command: str  # 손으로 칠 명령


@dataclass(frozen=True)
class Step:
    """설치 하나. 띄울 프로그램을 찾아 `run(프로그램 경로, 시간 제한)` 으로 깐다. 실패하면 까닭.
    `program` 이 None 이면 찾을 프로그램이 없는 준비라 `run("", 시간 제한)` 이다. `command` 가
    비면 손으로 칠 명령이 없는 준비다."""

    what: str
    program: str | None
    missing: str
    run: Callable[[str, float], str | None]
    command: str


class HookPayload(TypedDict, total=False):
    """Claude Code 가 stdin 으로 주는 SessionStart 입력 중 이 훅이 읽는 부분."""

    source: str
    cwd: str


class _Specific(TypedDict):
    hookEventName: str
    additionalContext: str


class HookOutput(TypedDict):
    hookSpecificOutput: _Specific
    systemMessage: str


def should_install(remote: str | None, source: str | None) -> bool:
    """클라우드 세션에서 시작·이어 하기·`/clear`·fork 일 때만 참이다."""
    return remote == "true" and source in INSTALL_SOURCES


def project_root(project_dir: str | None, cwd: str | None) -> str:
    """설치할 프로젝트의 루트. `CLAUDE_PROJECT_DIR`, 페이로드의 `cwd`, 현재 디렉터리 차례다."""
    return project_dir or cwd or os.getcwd()


def pre_commit_root(root: str) -> Path | None:
    """`root` 에 pre-commit 설정이 있으면 그 루트. 없으면 None 이다."""
    path = Path(root)
    return path if (path / PRE_COMMIT_CONFIG).is_file() else None


def web_dir(root: str) -> Path | None:
    """`root` 아래 `web/pnpm-lock.yaml` 이 있으면 그 `web/`. 없으면 None 이다."""
    web = Path(root) / "web"
    return web if (web / "pnpm-lock.yaml").is_file() else None


def pre_commit_args(root: Path) -> list[str]:
    """`uv` 뒤에 붙여 `root` 의 저장소에 git 훅을 까는 인자. pre-commit 은 지금 디렉터리의 저장소에
    까므로 uv 가 `--directory` 로 그리 옮겨 띄운다."""
    return ["run", "--directory", str(root), "pre-commit", "install"]


def manual_command(web: Path) -> str:
    """사람이나 모델이 어디서 쳐도 같은 `web/` 에 까는 명령."""
    return shlex.join(["pnpm", "-C", str(web), *INSTALL_ARGS])


def pre_commit_command(root: Path) -> str:
    """사람이나 모델이 어디서 쳐도 같은 저장소에 git 훅을 까는 명령."""
    return shlex.join(["uv", *pre_commit_args(root)])


def step_timeout(deadline: float, now: float) -> float:
    """단계들이 나눠 쓰는 시간 제한에서 이번 단계가 받는 몫. 다 썼어도 1초는 받는다."""
    return max(deadline - now, MIN_STEP_SECONDS)


def _output(
    argv: list[str], timeout: float, extra: dict[str, str] | None = None
) -> tuple[str | None, str]:
    """`argv` 를 `extra` 를 덧씌운 환경에서 띄운다. 까닭(성공하면 None)과 모은 출력이다."""
    try:
        process = subprocess.run(
            argv,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            timeout=timeout,
            check=False,
            env={**os.environ, **(extra or {})},
        )
    except subprocess.TimeoutExpired:
        return f"{timeout}초 안에 끝나지 않았다", ""
    except OSError as error:
        return f"{argv[0]} 를 띄우지 못했다: {error}", ""
    text = process.stdout.decode("utf-8", "replace")
    if process.returncode == 0:
        return None, text
    return f"종료 코드 {process.returncode}\n{_tail(text)}", text


def _tail(text: str) -> str:
    return "\n".join(text.splitlines()[-_TAIL_LINES:])


def _run(argv: list[str], timeout: float) -> str | None:
    """`argv` 를 띄운다. 성공하면 None, 아니면 까닭이다."""
    reason, _ = _output(argv, timeout)
    return reason


def install(command: list[str], web: Path, timeout: float) -> str | None:
    """`command` 에 `-C <web> install --frozen-lockfile` 을 붙여 띄운다. 성공하면 None, 아니면
    까닭이다."""
    return _run([*command, "-C", str(web), *INSTALL_ARGS], timeout)


def install_pre_commit(command: list[str], root: Path, timeout: float) -> str | None:
    """`command` 에 `run --directory <root> pre-commit install` 을 붙여 띄운다. 성공하면 None,
    아니면 까닭이다."""
    return _run([*command, *pre_commit_args(root)], timeout)


def _is_object(value: object) -> TypeGuard[dict[str, object]]:
    return isinstance(value, dict)


def _is_array(value: object) -> TypeGuard[list[object]]:
    return isinstance(value, list)


def _read_object(path: Path) -> dict[str, object]:
    """JSON 객체 파일. 읽지 못하거나 객체가 아니면 빈 것이다."""
    try:
        data: object = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return data if _is_object(data) else {}


def _persist(env_file: str | None, line: str) -> str | None:
    """뒤의 Bash 명령이 읽을 줄을 `CLAUDE_ENV_FILE` 에 덧붙인다. 성공하면 None, 아니면 까닭."""
    if not env_file:
        return "CLAUDE_ENV_FILE 이 없어 뒤의 명령에 넘기지 못한다"
    try:
        with open(env_file, "a", encoding="utf-8") as handle:
            handle.write(line + "\n")
    except OSError as error:
        return f"{env_file} 에 적지 못했다: {error}"
    return None


def required_node_major(root: str) -> int | None:
    """`web/package.json` 의 `engines.node` 가 요구하는 주 번호. 읽지 못하면 None 이다."""
    engines = _read_object(Path(root) / "web" / "package.json").get("engines")
    if not _is_object(engines):
        return None
    wanted = engines.get("node")
    found = re.match(r"\s*>=\s*(\d+)", wanted) if isinstance(wanted, str) else None
    return None if found is None else int(found.group(1))


def node_label(major: int) -> str:
    return f"Node {major} 를 PATH 앞에 두기"


def _path_line(folder: Path) -> str:
    return f'export PATH={shlex.quote(str(folder))}:"$PATH"'


def node_command(major: int) -> str:
    """사람이나 모델이 커밋·검증 명령과 한 호출에서 쳐 그 판의 Node 를 쓰는 줄."""
    return _path_line(NODE_HOMES / f"node{major}" / "bin") + SAME_CALL


def ensure_node(
    command: list[str], major: int, homes: Path, env_file: str | None, timeout: float
) -> str | None:
    """`command`(지금의 `node`)의 주 번호가 `major` 가 아니면 `homes` 의 그 판을 `PATH` 앞에 둔다.
    성공하면 None, 아니면 까닭이다."""
    reason, output = _output([*command, "--version"], timeout)
    if reason is not None:
        return reason
    version = output.strip()
    if version.startswith(f"v{major}."):
        return None
    folder = homes / f"node{major}" / "bin"
    if not (folder / "node").is_file():
        return f"지금 판은 {version} 이고 {folder} 에 node 가 없다"
    reason = _persist(env_file, _path_line(folder))
    if reason is not None:
        return reason
    os.environ["PATH"] = f"{folder}{os.pathsep}{os.environ.get('PATH', '')}"
    return None


def docker_command(log: Path) -> str:
    """사람이나 모델이 손으로 데몬을 띄우는 명령."""
    return f"dockerd --registry-mirror={DOCKER_MIRROR} > {shlex.quote(str(log))} 2>&1 &"


def ensure_docker(docker: list[str], dockerd: list[str], log: Path, timeout: float) -> str | None:
    """데몬이 답하지 않으면 `dockerd` 를 제 세션으로 띄우고 답할 때까지 기다린다. 출력은 `log` 에
    덧붙인다. 성공하면 None, 아니면 까닭이다."""
    info = [*docker, "info"]
    limit = min(timeout, DOCKER_WAIT_SECONDS)
    deadline = time.monotonic() + limit
    if _run(info, min(max(timeout, MIN_STEP_SECONDS), DOCKER_INFO_SECONDS)) is None:
        return None
    try:
        with log.open("ab") as output:
            daemon = subprocess.Popen(
                [*dockerd, f"--registry-mirror={DOCKER_MIRROR}"],
                stdin=subprocess.DEVNULL,
                stdout=output,
                stderr=subprocess.STDOUT,
                start_new_session=True,  # 훅이 끝나도 남는다
            )
    except OSError as error:
        return f"{dockerd[0]} 를 띄우지 못했다: {error}"
    while True:
        code = daemon.poll()  # 답을 묻기 전에 본다. 답했으면 끝난 것과 상관없이 성공이다
        left = max(deadline - time.monotonic(), MIN_STEP_SECONDS)
        if _run(info, min(left, DOCKER_INFO_SECONDS)) is None:
            return None
        if code is not None:
            return f"dockerd 가 종료 코드 {code} 로 끝났다\n{_log_tail(log)}"
        if time.monotonic() >= deadline:
            return f"dockerd 가 {limit:g}초 안에 답하지 않았다\n{_log_tail(log)}"
        time.sleep(DOCKER_POLL_SECONDS)


def _log_tail(log: Path) -> str:
    try:
        return _tail(log.read_text(encoding="utf-8", errors="replace"))
    except OSError:
        return ""


def origin_head_command(root: Path) -> str:
    """사람이나 모델이 어디서 쳐도 같은 클론에 기준 브랜치를 받고 `origin/HEAD` 를 세우는 명령."""
    git = ["git", "-C", str(root)]
    fetch = shlex.join([*git, "fetch", "--no-tags", "origin", _BASE_REFSPEC])
    set_head = shlex.join([*git, "remote", "set-head", "origin", BASE_BRANCH])
    return f"{fetch} && {set_head}"


def ensure_origin_head(git: list[str], root: Path, timeout: float) -> str | None:
    """`root` 의 클론에서 `origin/HEAD` 가 커밋을 가리키지 않으면 기준 브랜치로 세운다. 그 추적
    ref 가 없으면 먼저 받는다. 원격 `origin` 이 없으면 할 일이 없다. 성공하면 None, 아니면 까닭."""
    deadline = time.monotonic() + timeout

    def ran(*args: str) -> tuple[str | None, str]:
        left = max(deadline - time.monotonic(), MIN_STEP_SECONDS)
        quiet = {"GIT_TERMINAL_PROMPT": "0"}  # 인증을 묻느라 멈추지 않는다
        return _output([*git, "-C", str(root), *args], left, quiet)

    if ran("rev-parse", "--verify", "--quiet", _ORIGIN_HEAD)[0] is None:
        return None
    reason, remotes = ran("remote")
    if reason is not None or "origin" not in remotes.split():
        return reason
    if ran("rev-parse", "--verify", "--quiet", _BASE_REF)[0] is not None:
        # 출력을 붙잡아도 시간 제한이 듣는다. 손자(git-remote-https)가 쥔 파이프까지 읽는
        # 것은 윈도의 subprocess.run 이고(CPython 3.12 의 `run` 을 읽었다) 이 훅은 클라우드의
        # 리눅스에서만 돈다(`.claude/rules/tools.md`).
        reason, _ = ran("fetch", "--no-tags", "origin", _BASE_REFSPEC)
        if reason is not None:
            return f"{BASE_BRANCH} 를 받지 못했다: {reason}"
    return ran("remote", "set-head", "origin", BASE_BRANCH)[0]


def browser_entry(web: Path) -> tuple[str, str] | None:
    """설치된 playwright 가 기대하는 헤드리스 셸의 판 번호(폴더 이름)와 Chrome 판. pnpm 은
    `playwright` 링크가 가리키는 자리의 옆에 `playwright-core` 를 둔다."""
    core = (web / "node_modules" / "playwright").resolve().parent / "playwright-core"
    browsers = _read_object(core / "browsers.json").get("browsers")
    if not _is_array(browsers):
        return None
    for item in browsers:
        if not _is_object(item) or item.get("name") != _SHELL_NAME:
            continue
        revision, version = item.get("revision"), item.get("browserVersion")
        if isinstance(revision, str) and isinstance(version, str):
            return revision, version
    return None


def shell_path(browsers: Path, revision: str) -> Path:
    """`browsers` 아래에서 Playwright 가 헤드리스 셸을 찾는 자리."""
    folder = browsers / f"{_SHELL_PREFIX}-{revision}"
    return folder / "chrome-headless-shell-linux64" / "chrome-headless-shell"


def shell_version(shell: Path, extra: dict[str, str], timeout: float) -> str | None:
    """셸이 `extra` 환경에서 스스로 말하는 판의 글. 없거나 묻지 못하면 None 이다."""
    if not shell.is_file():
        return None
    reason, output = _output([str(shell), "--version"], timeout, extra)
    return None if reason is not None else output


def ensure_browser(
    web: Path,
    image: Path,
    env_file: str | None,
    timeout: float,
    version_of: Callable[[Path, dict[str, str], float], str | None],
) -> str | None:
    """`image` 의 헤드리스 셸이 기대하는 판이 아니면 감싸개의 스위치를 켜 그 판이 되는지 보고, 되면
    뒤의 명령에도 켠다. 성공하면 None, 아니면 까닭이다."""
    entry = browser_entry(web)
    if entry is None:
        return "설치된 playwright 의 browsers.json 을 읽지 못했다(web 의존성이 깔려야 읽는다)"
    revision, version = entry
    shell = shell_path(image, revision)
    deadline = time.monotonic() + timeout

    def said(extra: dict[str, str]) -> str:
        left = max(deadline - time.monotonic(), MIN_STEP_SECONDS)
        return (version_of(shell, extra, left) or "").strip()

    now = said({})
    if version in now.split():
        return None
    if version not in said({SHELL_SWITCH: SHELL_AS_DOWNLOADED}).split():
        return (
            f"{shell} 에 Chrome {version} 이 없다(지금: {now or '없음'}, 스위치를 켜도 같다)."
            " 브라우저를 쓰는 web 시험이 실패할 수 있다"
        )
    reason = _persist(env_file, SHELL_LINE)
    if reason is not None:
        return f"{reason}. 손으로는 `{SHELL_LINE}{SAME_CALL}` 로 친다"
    os.environ[SHELL_SWITCH] = SHELL_AS_DOWNLOADED
    return None


def _needs_browser(web: Path) -> bool:
    manifest = _read_object(web / "package.json")
    for field in ("dependencies", "devDependencies"):
        packages = manifest.get(field)
        if _is_object(packages) and "playwright" in packages:
            return True
    return False


def _hooks_step(root: Path) -> Step:
    def run(program: str, timeout: float) -> str | None:
        return install_pre_commit([program], root, timeout)

    return Step(GIT_HOOKS_LABEL, "uv", UV_MISSING, run, pre_commit_command(root))


def _origin_head_step(root: Path) -> Step:
    def run(program: str, timeout: float) -> str | None:
        return ensure_origin_head([program], root, timeout)

    return Step(ORIGIN_HEAD_LABEL, "git", GIT_MISSING, run, origin_head_command(root))


def _node_step(major: int) -> Step:
    def run(program: str, timeout: float) -> str | None:
        env_file = os.environ.get("CLAUDE_ENV_FILE")
        return ensure_node([program], major, NODE_HOMES, env_file, timeout)

    return Step(node_label(major), "node", NODE_MISSING, run, node_command(major))


def _docker_step() -> Step:
    log = Path(tempfile.gettempdir()) / DOCKERD_LOG

    def run(program: str, timeout: float) -> str | None:
        return ensure_docker([program], ["dockerd"], log, timeout)

    return Step(DOCKER_LABEL, "docker", DOCKER_MISSING, run, docker_command(log))


def _web_step(web: Path) -> Step:
    def run(program: str, timeout: float) -> str | None:
        return install([program], web, timeout)

    return Step(WEB_DEPS_LABEL, "pnpm", PNPM_MISSING, run, manual_command(web))


def _browser_step(web: Path) -> Step:
    def run(program: str, timeout: float) -> str | None:
        image = Path(os.environ.get("PLAYWRIGHT_BROWSERS_PATH") or IMAGE_BROWSERS)
        env_file = os.environ.get("CLAUDE_ENV_FILE")
        return ensure_browser(web, image, env_file, timeout, shell_version)

    return Step(BROWSER_LABEL, None, "", run, "")


def plan(root: str) -> list[Step]:
    """`root` 에서 할 준비를 차례대로. git 훅이 먼저다."""
    steps: list[Step] = []
    hooks = pre_commit_root(root)
    if hooks is not None:
        steps.append(_hooks_step(hooks))
    major = required_node_major(root)
    if major is not None:
        steps.append(_node_step(major))
    if (Path(root) / COMPOSE_FILE).is_file():
        steps.append(_docker_step())
    web = web_dir(root)
    if web is not None:
        steps.append(_web_step(web))
        if _needs_browser(web):
            steps.append(_browser_step(web))
    if (Path(root) / ".git").exists():
        steps.append(_origin_head_step(Path(root)))
    return steps


def run_steps(
    steps: list[Step],
    which: Callable[[str], str | None],
    clock: Callable[[], float],
) -> list[Failure]:
    """설치를 차례로 띄우고 실패를 모은다. 모두가 `TIMEOUT_SECONDS` 하나를 나눠 쓴다."""
    deadline = clock() + TIMEOUT_SECONDS
    failures: list[Failure] = []
    for step in steps:
        program = "" if step.program is None else which(step.program)
        if program is None:
            reason: str | None = step.missing
        else:
            reason = step.run(program, step_timeout(deadline, clock()))
        if reason is not None:
            failures.append(Failure(step.what, reason, step.command))
    return failures


def _failure_item(failure: Failure) -> str:
    action = f"`{failure.command}` 를 직접 친다. " if failure.command else ""
    return f"- {failure.what}: {action}까닭:\n{failure.reason}"


def failure_output(failures: list[Failure]) -> HookOutput:
    """설치하지 못했을 때 세션에 낼 JSON. 모델에게는 설치마다 까닭과 손으로 칠 명령을, 사용자에게는
    한 줄을 준다."""
    items = [_failure_item(f) for f in failures]
    head = "클라우드 세션의 준비가 덜 됐다. 커밋과 검증 명령 전에 아래를 본다."
    commands = "; ".join(f"`{f.command}`" for f in failures if f.command)
    said = f"{commands} 를 직접 친다." if commands else "까닭은 세션에 실렸다."
    return {
        "hookSpecificOutput": {
            "hookEventName": "SessionStart",
            "additionalContext": "\n".join([head, *items]),
        },
        "systemMessage": f"세션 준비가 덜 됐다. {said}",
    }


def main() -> int:
    payload: HookPayload = json.load(sys.stdin.buffer)
    if not should_install(os.environ.get("CLAUDE_CODE_REMOTE"), payload.get("source")):
        return 0
    root = project_root(os.environ.get("CLAUDE_PROJECT_DIR"), payload.get("cwd"))
    failures = run_steps(plan(root), shutil.which, time.monotonic)
    if failures:
        print(json.dumps(failure_output(failures)))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
