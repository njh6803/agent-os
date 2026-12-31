"""tools/hook_session_web_deps.py — 클라우드 세션이 시작될 때 커밋 전 검사가 돌 준비를 한다.

web 의존성은 대기열 138, git 훅(pre-commit)은 일지 2026-10-07-10의 회고, Node·Docker·브라우저는
harness cloud-session-runs-precommit 이다. 설치 명령은 인자로 받아 가짜(파이썬 한 줄)로
성공·실패·시간 초과·실행 실패를 만든다. 진짜 pnpm, uv, dockerd 는 띄우지 않는다. CLI 는 실제로
부른다. 로컬 세션이면 아무것도 하지 않고, 클라우드 세션인데 명령을 찾지 못하면 세션에 알린다.
모두 저장소 밖의 임시 루트를 가리켜 이 저장소를 건드리지 않는다.
"""

from __future__ import annotations

import json
import os
import shlex
import subprocess
import sys
from pathlib import Path

import pytest
from tools.hook_session_web_deps import (
    BROWSER_LABEL,
    DOCKER_LABEL,
    DOCKER_MIRROR,
    DOCKER_MISSING,
    GIT_HOOKS_LABEL,
    GIT_MISSING,
    ORIGIN_HEAD_LABEL,
    PNPM_MISSING,
    SHELL_AS_DOWNLOADED,
    SHELL_SWITCH,
    TIMEOUT_SECONDS,
    UV_MISSING,
    WEB_DEPS_LABEL,
    Failure,
    Step,
    browser_entry,
    ensure_browser,
    ensure_docker,
    ensure_node,
    ensure_origin_head,
    failure_output,
    install,
    install_pre_commit,
    manual_command,
    node_command,
    node_label,
    origin_head_command,
    plan,
    pre_commit_command,
    pre_commit_root,
    project_root,
    required_node_major,
    run_steps,
    shell_path,
    shell_version,
    should_install,
    step_timeout,
    web_dir,
)
from tools.run_hooks import registered_hooks

from tools import hook_session_web_deps as hook_module

ROOT = Path(__file__).resolve().parents[2]
HOOK = ROOT / "tools" / "hook_session_web_deps.py"


def _web(tmp_path: Path) -> Path:
    web = tmp_path / "web"
    web.mkdir()
    (web / "pnpm-lock.yaml").write_text("lockfileVersion: '9.0'\n", encoding="utf-8")
    return web


def _python(code: str) -> list[str]:
    return [sys.executable, "-c", code]


def test_클라우드에서_시작하거나_이어질_때만_깐다() -> None:
    assert should_install("true", "startup")
    assert should_install("true", "resume")
    assert not should_install("true", "compact")
    assert [s for s in ("clear", "fork") if not should_install("true", s)] == []
    assert not should_install("true", "compact")
    assert not should_install(None, "startup")
    assert not should_install("", "startup")
    assert not should_install("false", "startup")
    assert not should_install("true", None)


def test_프로젝트_루트는_CLAUDE_PROJECT_DIR_이_먼저다(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """`cwd` 는 Claude 가 `cd` 하면 따라 움직이고, `CLAUDE_PROJECT_DIR` 은 세션이 시작된 루트에
    머문다(공식 hooks 문서)."""
    monkeypatch.chdir(tmp_path)

    assert project_root("/repo", "/repo/src") == "/repo"
    assert project_root(None, "/repo/src") == "/repo/src"
    assert project_root("", "/repo/src") == "/repo/src"
    assert project_root(None, None) == os.getcwd()


def test_web_잠금_파일이_있는_자리만_web_으로_본다(tmp_path: Path) -> None:
    assert web_dir(str(tmp_path)) is None
    web = _web(tmp_path)

    assert web_dir(str(tmp_path)) == web


def test_잠금_파일을_고정하고_web_에서_깐다(tmp_path: Path) -> None:
    web = _web(tmp_path)
    expected = ["-C", str(web), "install", "--frozen-lockfile"]
    code = f"import sys; sys.exit(0 if sys.argv[1:] == {expected!r} else 1)"

    assert install(_python(code), web, timeout=30) is None


def test_손으로_칠_명령은_web_의_절대_경로를_든다(tmp_path: Path) -> None:
    web = _web(tmp_path) / "공백 있는 곳"

    assert shlex.split(manual_command(web)) == [
        "pnpm",
        "-C",
        str(web),
        "install",
        "--frozen-lockfile",
    ]


def test_설치가_성공하면_까닭이_없다(tmp_path: Path) -> None:
    assert install(_python("import sys; sys.exit(0)"), _web(tmp_path), timeout=30) is None


def test_설치가_실패하면_출력의_끝을_까닭으로_준다(tmp_path: Path) -> None:
    code = "import sys; print('ERR_PNPM_OUTDATED_LOCKFILE'); sys.exit(1)"

    reason = install(_python(code), _web(tmp_path), timeout=30)

    assert reason is not None
    assert "ERR_PNPM_OUTDATED_LOCKFILE" in reason


def test_시간_안에_끝나지_않으면_까닭이다(tmp_path: Path) -> None:
    reason = install(_python("import time; time.sleep(5)"), _web(tmp_path), timeout=0.5)

    assert reason is not None
    assert "0.5" in reason


def test_띄우지_못한_명령도_까닭이다(tmp_path: Path) -> None:
    reason = install([str(tmp_path / "no-such-pnpm")], _web(tmp_path), timeout=30)

    assert reason is not None
    assert "no-such-pnpm" in reason


def _루트(tmp_path: Path) -> Path:
    (tmp_path / ".pre-commit-config.yaml").write_text("repos: []\n", encoding="utf-8")
    return tmp_path


def test_pre_commit_설정이_있는_루트만_git_훅을_깐다(tmp_path: Path) -> None:
    assert pre_commit_root(str(tmp_path)) is None

    assert pre_commit_root(str(_루트(tmp_path))) == tmp_path


def test_git_훅은_uv_가_루트로_옮겨_pre_commit_install_로_깐다(tmp_path: Path) -> None:
    root = _루트(tmp_path)
    expected = ["run", "--directory", str(root), "pre-commit", "install"]
    code = f"import sys; sys.exit(0 if sys.argv[1:] == {expected!r} else 1)"

    assert install_pre_commit(_python(code), root, timeout=30) is None


def test_git_훅이_실패하면_출력의_끝을_까닭으로_준다(tmp_path: Path) -> None:
    code = "import sys; print('An error has occurred: FatalError'); sys.exit(1)"

    reason = install_pre_commit(_python(code), _루트(tmp_path), timeout=30)

    assert reason is not None
    assert "FatalError" in reason


def test_git_훅을_손으로_칠_명령은_어디서_쳐도_루트에_깐다(tmp_path: Path) -> None:
    root = tmp_path / "공백 있는 곳"

    assert shlex.split(pre_commit_command(root)) == [
        "uv",
        "run",
        "--directory",
        str(root),
        "pre-commit",
        "install",
    ]


def test_두_설치는_훅의_시간_제한_하나를_나눠_쓴다() -> None:
    """먼저 끝난 설치가 쓴 만큼 뒤의 설치가 덜 받는다.

    다 썼어도 뒤의 설치는 1초를 받는다.
    """
    assert step_timeout(deadline=240.0, now=0.0) == 240.0
    assert step_timeout(deadline=240.0, now=200.0) == 40.0
    assert step_timeout(deadline=240.0, now=250.0) == 1.0


def test_계획은_git_훅을_먼저_web_의존성을_다음에_둔다(tmp_path: Path) -> None:
    """git 훅이 빠진 커밋은 조용하고, web 의존성이 빠진 검사는 시끄럽게 빨갛다."""
    assert plan(str(tmp_path)) == []
    _web(tmp_path)
    assert [step.what for step in plan(str(tmp_path))] == [WEB_DEPS_LABEL]

    _루트(tmp_path)
    steps = plan(str(tmp_path))

    assert [(step.what, step.program, step.missing) for step in steps] == [
        (GIT_HOOKS_LABEL, "uv", UV_MISSING),
        (WEB_DEPS_LABEL, "pnpm", PNPM_MISSING),
    ]
    assert [step.command for step in steps] == [
        pre_commit_command(tmp_path),
        manual_command(tmp_path / "web"),
    ]


def _가짜_단계(what: str, reason: str | None, seen: list[tuple[str, str, float]]) -> Step:
    def run(program: str, timeout: float) -> str | None:
        seen.append((what, program, timeout))
        return reason

    return Step(what, what + "-명령", what + " 없음", run, what + " 손으로")


def test_단계마다_남은_시간을_받고_실패를_모은다() -> None:
    seen: list[tuple[str, str, float]] = []
    steps = [_가짜_단계("앞", None, seen), _가짜_단계("뒤", "까닭", seen)]
    clock = iter([0.0, 0.0, 200.0])

    failures = run_steps(steps, lambda name: f"/bin/{name}", lambda: next(clock))

    assert seen == [("앞", "/bin/앞-명령", 240.0), ("뒤", "/bin/뒤-명령", 40.0)]
    assert failures == [("뒤", "까닭", "뒤 손으로")]


def test_프로그램을_찾지_못한_단계는_띄우지_않고_까닭을_남긴_뒤_다음_단계로_간다() -> None:
    seen: list[tuple[str, str, float]] = []
    steps = [_가짜_단계("앞", None, seen), _가짜_단계("뒤", None, seen)]

    def which(name: str) -> str | None:
        return None if name == "앞-명령" else f"/bin/{name}"

    failures = run_steps(steps, which, lambda: 0.0)

    assert [what for what, _, _ in seen] == ["뒤"]
    assert failures == [("앞", "앞 없음", "앞 손으로")]


def test_실패는_모델과_사용자에게_손으로_칠_명령과_함께_알린다(tmp_path: Path) -> None:
    web = _web(tmp_path)
    root = _루트(tmp_path)
    failures = [
        Failure(GIT_HOOKS_LABEL, "An error has occurred", pre_commit_command(root)),
        Failure(WEB_DEPS_LABEL, "ERR_PNPM_OUTDATED_LOCKFILE", manual_command(web)),
    ]

    output = failure_output(failures)

    specific = output["hookSpecificOutput"]
    assert specific["hookEventName"] == "SessionStart"
    for what, reason, command in failures:
        assert what in specific["additionalContext"]
        assert reason in specific["additionalContext"]
        assert command in specific["additionalContext"]
        assert command in output["systemMessage"]


def test_등록의_시간_제한이_훅_안의_것보다_길다() -> None:
    """훅 안의 시간 제한이 먼저 와야 훅이 스스로 알리고 끝난다. 등록의 것이 먼저 오면 Claude
    Code 가 훅을 끊어 아무것도 알리지 못한다."""
    registration = registered_hooks()["hook_session_web_deps.py"]

    assert registration.event == "SessionStart"
    assert registration.timeout > TIMEOUT_SECONDS


def _cli(tmp_path: Path, remote: str | None) -> subprocess.CompletedProcess[str]:
    """훅을 실제로 부른다. PATH 에는 없는 디렉터리만 두어 진짜 pnpm 과 uv 를 찾지 못하게 한다.

    페이로드의 `cwd` 는 루트 아래의 디렉터리다. Claude 가 `cd` 한 뒤의 세션처럼, 훅이
    `CLAUDE_PROJECT_DIR` 로 루트를 찾아야 web/ 을 본다.
    """
    env = {key: value for key, value in os.environ.items() if key != "CLAUDE_CODE_REMOTE"}
    system: list[str] = (
        [os.path.join(os.environ["SYSTEMROOT"], "System32")] if os.name == "nt" else []
    )
    env["PATH"] = os.pathsep.join([str(tmp_path / "bin"), *system])
    env["CLAUDE_PROJECT_DIR"] = str(tmp_path)
    if remote is not None:
        env["CLAUDE_CODE_REMOTE"] = remote
    web = _web(tmp_path)
    payload = {"hook_event_name": "SessionStart", "source": "startup", "cwd": str(web)}
    return subprocess.run(
        [sys.executable, str(HOOK)],
        input=json.dumps(payload),
        capture_output=True,
        text=True,
        encoding="utf-8",
        env=env,
        check=False,
    )


def test_CLI_는_로컬_세션에서_아무것도_하지_않는다(tmp_path: Path) -> None:
    _루트(tmp_path)

    process = _cli(tmp_path, remote=None)

    assert process.returncode == 0, process.stderr
    assert process.stdout == ""


def test_CLI_는_pnpm_을_찾지_못하면_세션에_알리고_0으로_끝난다(tmp_path: Path) -> None:
    process = _cli(tmp_path, remote="true")

    assert process.returncode == 0, process.stderr
    context = json.loads(process.stdout)["hookSpecificOutput"]["additionalContext"]
    assert "pnpm 을 PATH 에서 찾지 못했다" in context
    assert manual_command(tmp_path / "web") in context
    assert GIT_HOOKS_LABEL not in context  # pre-commit 설정이 없는 루트다


def test_CLI_는_pre_commit_설정이_있으면_git_훅도_깔고_uv_가_없으면_알린다(tmp_path: Path) -> None:
    root = _루트(tmp_path)

    process = _cli(tmp_path, remote="true")

    assert process.returncode == 0, process.stderr
    output = json.loads(process.stdout)
    context = output["hookSpecificOutput"]["additionalContext"]
    assert "uv 를 PATH 에서 찾지 못했다" in context
    assert pre_commit_command(root) in context
    assert pre_commit_command(root) in output["systemMessage"]
    assert "pnpm 을 PATH 에서 찾지 못했다" in context


# --- Node 판 ---------------------------------------------------------------------------------


def _package_json(web: Path, text: str) -> None:
    (web / "package.json").write_text(text, encoding="utf-8")


def test_필요한_Node_판은_web_package_json_의_engines_에서_읽는다(tmp_path: Path) -> None:
    assert required_node_major(str(tmp_path)) is None
    web = _web(tmp_path)
    assert required_node_major(str(tmp_path)) is None
    _package_json(web, '{"engines": {"node": ">=24 <25"}}')

    assert required_node_major(str(tmp_path)) == 24


@pytest.mark.parametrize("text", ["{", "[]", '{"engines": {"node": "*"}}', '{"engines": 3}'])
def test_engines_를_읽지_못하면_Node_단계가_없다(tmp_path: Path, text: str) -> None:
    _package_json(_web(tmp_path), text)

    assert required_node_major(str(tmp_path)) is None


def _node(version: str) -> list[str]:
    return _python(f"print('v{version}')")


def _node_home(tmp_path: Path, major: int) -> Path:
    home = tmp_path / "opt"
    (home / f"node{major}" / "bin").mkdir(parents=True)
    (home / f"node{major}" / "bin" / "node").write_text("", encoding="utf-8")
    return home


def test_판이_맞는_node_면_아무것도_적지_않는다(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("PATH", "/before")
    env_file = tmp_path / "env"

    reason = ensure_node(_node("24.1.0"), 24, tmp_path / "opt", str(env_file), timeout=30)

    assert reason is None
    assert not env_file.exists()
    assert os.environ["PATH"] == "/before"


def test_판이_다르면_맞는_node_를_PATH_앞에_두고_세션_env_파일에_적는다(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("PATH", "/before")
    home = _node_home(tmp_path, 24)
    env_file = tmp_path / "env"
    env_file.write_text("export A=1\n", encoding="utf-8")
    folder = home / "node24" / "bin"

    reason = ensure_node(_node("22.24.0"), 24, home, str(env_file), timeout=30)

    assert reason is None
    lines = env_file.read_text(encoding="utf-8").splitlines()
    assert lines[0] == "export A=1"
    assert shlex.split(lines[1]) == ["export", f"PATH={folder}:$PATH"]
    assert os.environ["PATH"] == f"{folder}{os.pathsep}/before"


@pytest.mark.parametrize(
    ("home_major", "env_file", "expected"),
    [(None, "env", "node24"), (24, None, "CLAUDE_ENV_FILE")],
)
def test_맞는_node_나_env_파일이_없으면_까닭이다(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    home_major: int | None,
    env_file: str | None,
    expected: str,
) -> None:
    monkeypatch.setenv("PATH", "/before")
    home = tmp_path / "opt" if home_major is None else _node_home(tmp_path, home_major)
    target = None if env_file is None else str(tmp_path / env_file)

    reason = ensure_node(_node("22.24.0"), 24, home, target, timeout=30)

    assert reason is not None
    assert expected in reason
    assert os.environ["PATH"] == "/before"


def test_node_의_판을_묻지_못하면_까닭이다(tmp_path: Path) -> None:
    reason = ensure_node(_python("import sys; sys.exit(3)"), 24, tmp_path, None, timeout=30)

    assert reason is not None
    assert "3" in reason


# --- Docker 데몬 -----------------------------------------------------------------------------


def _docker(flag: Path) -> list[str]:
    """`flag` 파일이 있으면 답하는 가짜 `docker`."""
    return _python(f"import os, sys; sys.exit(0 if os.path.exists({str(flag)!r}) else 1)")


def test_데몬이_답하면_dockerd_를_띄우지_않는다(tmp_path: Path) -> None:
    flag = tmp_path / "up"
    flag.write_text("", encoding="utf-8")
    log = tmp_path / "dockerd.log"

    reason = ensure_docker(_docker(flag), [str(tmp_path / "no-dockerd")], log, timeout=30)

    assert reason is None
    assert not log.exists()


def test_데몬이_답하지_않으면_우회_저장소를_걸어_dockerd_를_띄우고_답을_기다린다(
    tmp_path: Path,
) -> None:
    flag = tmp_path / "up"
    log = tmp_path / "dockerd.log"
    code = (
        "import sys; "
        f"sys.argv[1:] == ['--registry-mirror={DOCKER_MIRROR}'] "
        f"and open({str(flag)!r}, 'w').close()"
    )

    reason = ensure_docker(_docker(flag), _python(code), log, timeout=30)

    assert reason is None
    assert flag.exists()


def test_dockerd_가_바로_끝나면_로그_끝을_까닭으로_준다(tmp_path: Path) -> None:
    log = tmp_path / "dockerd.log"
    code = "import sys; print('failed to start daemon: pid file found'); sys.exit(1)"

    reason = ensure_docker(_docker(tmp_path / "up"), _python(code), log, timeout=30)

    assert reason is not None
    assert "종료 코드 1" in reason  # 제한 시간까지 기다리지 않고 끝난 것을 알아본다
    assert "pid file found" in reason


def test_dockerd_가_제한_안에_답하지_않으면_까닭이다(tmp_path: Path) -> None:
    log = tmp_path / "dockerd.log"
    dockerd = _python("import time; time.sleep(3)")

    reason = ensure_docker(_docker(tmp_path / "up"), dockerd, log, timeout=0.5)

    assert reason is not None
    assert "0.5" in reason


def test_dockerd_를_띄우지_못하면_까닭이다(tmp_path: Path) -> None:
    log = tmp_path / "dockerd.log"

    reason = ensure_docker(_docker(tmp_path / "up"), [str(tmp_path / "no-dockerd")], log, 30)

    assert reason is not None
    assert "no-dockerd" in reason


# --- web 시험의 브라우저 ----------------------------------------------------------------------

_REVISION = "1243"
_VERSION = "153.0.8010.12"
_NEWER = "159.0.8154.112"


def _playwright(web: Path) -> None:
    core = web / "node_modules" / "playwright-core"
    core.mkdir(parents=True)
    (web / "node_modules" / "playwright").mkdir()
    entries = [
        {"name": "chromium", "revision": "1", "browserVersion": "1.0"},
        {"name": "chromium-headless-shell", "revision": _REVISION, "browserVersion": _VERSION},
    ]
    (core / "browsers.json").write_text(json.dumps({"browsers": entries}), encoding="utf-8")


class _Shell:
    """이미지의 감싸개를 흉내 낸 가짜. 스위치를 켠 환경이면 원래 판을 말한다."""

    def __init__(self, plain: str, switched: str) -> None:
        self.plain = plain
        self.switched = switched
        self.asked: list[tuple[Path, dict[str, str]]] = []

    def __call__(self, shell: Path, extra: dict[str, str], timeout: float) -> str | None:
        self.asked.append((shell, extra))
        on = extra.get(SHELL_SWITCH) == SHELL_AS_DOWNLOADED
        return f"Google Chrome for Testing {self.switched if on else self.plain}\n"


def test_브라우저의_판은_설치된_playwright_에서_읽는다(tmp_path: Path) -> None:
    web = _web(tmp_path)
    assert browser_entry(web) is None
    _playwright(web)

    assert browser_entry(web) == (_REVISION, _VERSION)


def _browser_dirs(tmp_path: Path) -> tuple[Path, Path]:
    web = _web(tmp_path)
    _playwright(web)
    return web, tmp_path / "image"


def test_이미지의_브라우저_판이_맞으면_스위치를_적지_않는다(tmp_path: Path) -> None:
    web, image = _browser_dirs(tmp_path)
    env_file = tmp_path / "env"
    shell = _Shell(plain=_VERSION, switched=_VERSION)

    reason = ensure_browser(web, image, str(env_file), 30, shell)

    assert reason is None
    assert shell.asked == [(shell_path(image, _REVISION), {})]
    assert not env_file.exists()


def test_이미지의_판이_다르면_스위치를_켜_원래_판을_쓴다(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv(SHELL_SWITCH, "")
    web, image = _browser_dirs(tmp_path)
    env_file = tmp_path / "env"
    shell = _Shell(plain=_NEWER, switched=_VERSION)

    reason = ensure_browser(web, image, str(env_file), 30, shell)

    assert reason is None
    assert shlex.split(env_file.read_text(encoding="utf-8")) == [
        "export",
        f"{SHELL_SWITCH}={SHELL_AS_DOWNLOADED}",
    ]
    assert os.environ[SHELL_SWITCH] == SHELL_AS_DOWNLOADED


def test_스위치를_켜도_기대하는_판이_없으면_까닭을_주고_적지_않는다(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Playwright 를 올려 이미지의 판이 뒤처진 때가 그렇다."""
    monkeypatch.setenv(SHELL_SWITCH, "")
    web, image = _browser_dirs(tmp_path)
    env_file = tmp_path / "env"
    shell = _Shell(plain=_NEWER, switched=_NEWER)

    reason = ensure_browser(web, image, str(env_file), 30, shell)

    assert _VERSION in (reason or "통과했다")
    assert _NEWER in (reason or "")
    assert not env_file.exists()
    assert os.environ[SHELL_SWITCH] == ""


def test_env_파일이_없거나_playwright_가_없으면_까닭이다(tmp_path: Path) -> None:
    web, image = _browser_dirs(tmp_path)
    shell = _Shell(plain=_NEWER, switched=_VERSION)

    reason = ensure_browser(web, image, None, 30, shell)

    assert reason is not None
    assert "CLAUDE_ENV_FILE" in reason

    empty = tmp_path / "empty"
    empty.mkdir()
    reason = ensure_browser(empty, image, None, 30, shell)

    assert reason is not None
    assert "browsers.json" in reason


def test_셸의_판을_물을_때_덧씌운_환경을_넘긴다(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    shell = tmp_path / "chrome-headless-shell"
    assert shell_version(shell, {}, 30) is None
    shell.write_text("", encoding="utf-8")
    seen: list[str] = []

    def run(
        argv: list[str], *, env: dict[str, str], **_: object
    ) -> subprocess.CompletedProcess[bytes]:
        seen.append(env.get(SHELL_SWITCH, ""))
        return subprocess.CompletedProcess(argv, 0, b"Google Chrome for Testing 1.0\n")

    monkeypatch.setattr(subprocess, "run", run)

    assert shell_version(shell, {SHELL_SWITCH: "playwright"}, 30) is not None
    assert seen == ["playwright"]


def test_찾을_프로그램이_없는_준비는_which_를_부르지_않는다() -> None:
    called: list[str] = []
    step = Step("무엇", None, "", lambda program, timeout: f"[{program}]", "명령")

    failures = run_steps([step], lambda name: called.append(name), lambda: 0.0)

    assert called == []
    assert failures == [Failure("무엇", "[]", "명령")]


def test_손으로_칠_줄은_커밋과_한_호출에서_치게_준다() -> None:
    """셸의 환경 변수는 Bash 호출 사이에 남지 않는다."""
    assert node_command(24).split(" && ")[1:] == ["<커밋이나 검증 명령>"]


def test_손으로_칠_명령이_없는_준비는_까닭만_알린다() -> None:
    output = failure_output([Failure("브라우저", "이미지에 그 판이 없다", "")])

    context = output["hookSpecificOutput"]["additionalContext"]
    assert "- 브라우저: 까닭:\n이미지에 그 판이 없다" in context
    assert "``" not in context
    assert "``" not in output["systemMessage"]
    assert "직접 친다" not in output["systemMessage"]


# --- 단계의 차례 ------------------------------------------------------------------------------


def test_계획은_git_훅_Node_Docker_web_의존성_브라우저_차례다(tmp_path: Path) -> None:
    """Node 는 pnpm 앞에, 브라우저는 playwright 가 깔린 뒤에 온다."""
    web = _web(tmp_path)
    _루트(tmp_path)
    _package_json(
        web, '{"engines": {"node": ">=24 <25"}, "devDependencies": {"playwright": "^1.63.0"}}'
    )
    (tmp_path / "compose.test.yaml").write_text("services: {}\n", encoding="utf-8")

    steps = plan(str(tmp_path))

    assert [(step.what, step.program) for step in steps] == [
        (GIT_HOOKS_LABEL, "uv"),
        (node_label(24), "node"),
        (DOCKER_LABEL, "docker"),
        (WEB_DEPS_LABEL, "pnpm"),
        (BROWSER_LABEL, None),
    ]


def test_계획의_브라우저_단계는_PLAYWRIGHT_BROWSERS_PATH_의_자리를_본다(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    web = _web(tmp_path)
    _playwright(web)
    _package_json(web, '{"devDependencies": {"playwright": "^1.63.0"}}')
    image = tmp_path / "image"
    monkeypatch.setenv("PLAYWRIGHT_BROWSERS_PATH", str(image))
    asked: list[Path] = []

    def version_of(shell: Path, extra: dict[str, str], timeout: float) -> str | None:
        asked.append(shell)
        return f"Google Chrome for Testing {_VERSION}"

    monkeypatch.setattr(hook_module, "shell_version", version_of)
    step = plan(str(tmp_path))[-1]

    reason = step.run("", 30)

    assert [str(shell) for shell in asked] == [str(shell_path(image, _REVISION))]
    assert reason is None
    assert step.command == ""


def test_CLI_는_compose_파일이_있으면_docker_를_찾고_없으면_알린다(tmp_path: Path) -> None:
    (tmp_path / "compose.test.yaml").write_text("services: {}\n", encoding="utf-8")

    process = _cli(tmp_path, remote="true")

    assert process.returncode == 0, process.stderr
    context = json.loads(process.stdout)["hookSpecificOutput"]["additionalContext"]
    assert DOCKER_MISSING in context


# --- origin/HEAD ------------------------------------------------------------------------------

_DEV_REF = "refs/remotes/origin/dev"
_HEAD_REF = "refs/remotes/origin/HEAD"


def _git(cwd: Path, *args: str) -> subprocess.CompletedProcess[str]:
    """`cwd` 의 git. 사람의 커밋 설정(서명)과 이름에 기대지 않는다."""
    isolated = ["-c", "user.name=t", "-c", "user.email=t@example.invalid"]
    command = ["git", *isolated, "-c", "commit.gpgsign=false", *args]
    return subprocess.run(command, cwd=cwd, capture_output=True, text=True, check=False, timeout=30)


def _ok(cwd: Path, *args: str) -> str:
    process = _git(cwd, *args)
    assert process.returncode == 0, process.stderr
    return process.stdout.strip()


def _클론(tmp_path: Path, *, remote_has_dev: bool = True) -> Path:
    """클라우드 세션의 클론처럼 작업 브랜치 하나만 받고 `origin/HEAD` 가 없는 클론."""
    upstream = tmp_path / "upstream"
    upstream.mkdir()
    _ok(upstream, "init", "-q", "-b", "main")
    _ok(upstream, "commit", "-q", "--allow-empty", "-m", "a")
    for branch in ("dev", "work") if remote_has_dev else ("work",):
        _ok(upstream, "branch", branch)
    clone = tmp_path / "clone"
    _ok(tmp_path, "clone", "-q", "--single-branch", "-b", "work", str(upstream), str(clone))
    _ok(clone, "config", "remote.origin.fetch", "+refs/heads/*:refs/remotes/origin/*")
    # 새 git 은 refspec 없는 fetch 가 없는 origin/HEAD 를 스스로 만든다(2.56.1 은 만들었고 2.43.0 은
    # 만들지 않았다. 손으로 봤다). 시험이 준비하며 치는 fetch 가 만들지 않게 끈다. 옛 git 은 이
    # 설정을 모르고 지나간다.
    _ok(clone, "config", "remote.origin.followRemoteHEAD", "never")
    _git(clone, "symbolic-ref", "--delete", _HEAD_REF)
    return clone


def _head_target(clone: Path) -> str | None:
    process = _git(clone, "symbolic-ref", "--quiet", _HEAD_REF)
    return process.stdout.strip() if process.returncode == 0 else None


def test_origin_HEAD_가_없으면_dev_를_받아_dev_로_세운다(tmp_path: Path) -> None:
    clone = _클론(tmp_path)
    assert _head_target(clone) is None
    assert _git(clone, "rev-parse", "--verify", "--quiet", _DEV_REF).returncode != 0

    assert ensure_origin_head(["git"], clone, 30) is None

    assert _head_target(clone) == _DEV_REF
    assert _ok(clone, "diff", "--stat", "origin/HEAD...") == ""


def test_dev_를_이미_받은_클론은_원격에_닿지_않고_세운다(tmp_path: Path) -> None:
    clone = _클론(tmp_path)
    _ok(clone, "fetch", "-q", "origin", f"+refs/heads/dev:{_DEV_REF}")
    _ok(clone, "remote", "set-url", "origin", str(tmp_path / "gone"))

    assert ensure_origin_head(["git"], clone, 30) is None

    assert _head_target(clone) == _DEV_REF


def test_커밋을_가리키는_origin_HEAD_는_그대로_둔다(tmp_path: Path) -> None:
    clone = _클론(tmp_path)
    _ok(clone, "fetch", "-q", "origin")
    _ok(clone, "remote", "set-head", "origin", "main")

    assert ensure_origin_head(["git"], clone, 30) is None

    assert _head_target(clone) == "refs/remotes/origin/main"


def test_없는_브랜치를_가리키는_origin_HEAD_는_dev_로_다시_세운다(tmp_path: Path) -> None:
    clone = _클론(tmp_path)
    _ok(clone, "symbolic-ref", _HEAD_REF, "refs/remotes/origin/gone")

    assert ensure_origin_head(["git"], clone, 30) is None

    assert _head_target(clone) == _DEV_REF


def test_원격_origin_이_없는_저장소는_건드리지_않는다(tmp_path: Path) -> None:
    _ok(tmp_path, "init", "-q")

    assert ensure_origin_head(["git"], tmp_path, 30) is None

    assert _head_target(tmp_path) is None


def test_dev_를_받지_못하면_main_으로_대신_세우지_않고_까닭을_준다(tmp_path: Path) -> None:
    clone = _클론(tmp_path, remote_has_dev=False)
    _ok(clone, "fetch", "-q", "origin")

    reason = ensure_origin_head(["git"], clone, 30)

    assert reason is not None
    assert "dev 를 받지 못했다" in reason
    assert _head_target(clone) is None


def test_손으로_칠_명령은_dev_를_받고_origin_HEAD_를_세운다(tmp_path: Path) -> None:
    clone = _클론(tmp_path)

    for command in origin_head_command(clone).split(" && "):
        argv = shlex.split(command)
        assert argv[0] == "git"
        _ok(tmp_path, *argv[1:])

    assert _head_target(clone) == _DEV_REF


def test_계획의_origin_HEAD_단계는_git_저장소에만_있고_맨_뒤다(tmp_path: Path) -> None:
    _루트(tmp_path)
    _web(tmp_path)
    assert ORIGIN_HEAD_LABEL not in [step.what for step in plan(str(tmp_path))]
    (tmp_path / ".git").mkdir()

    steps = plan(str(tmp_path))

    assert [(step.what, step.program) for step in steps] == [
        (GIT_HOOKS_LABEL, "uv"),
        (WEB_DEPS_LABEL, "pnpm"),
        (ORIGIN_HEAD_LABEL, "git"),
    ]
    assert steps[-1].missing == GIT_MISSING
    assert steps[-1].command == origin_head_command(tmp_path)


def test_계획의_origin_HEAD_단계가_클론에_세운다(tmp_path: Path) -> None:
    clone = _클론(tmp_path)

    failures = run_steps(plan(str(clone)), lambda name: name, lambda: 0.0)

    assert failures == []
    assert _head_target(clone) == _DEV_REF


def test_hotfix_브랜치에서도_dev_를_가리킨다(tmp_path: Path) -> None:
    """`origin/HEAD` 는 클론에 하나뿐인 ref 라 지금 브랜치의 기준을 따르지 않는다."""
    clone = _클론(tmp_path)
    _ok(clone, "switch", "-q", "-c", "hotfix/x")

    assert ensure_origin_head(["git"], clone, 30) is None

    assert _head_target(clone) == _DEV_REF


def test_merge_base_가_없는_얕은_클론은_세우고도_diff_가_실패한다(tmp_path: Path) -> None:
    """못 보는 것: 훅은 merge-base 를 보지 않는다."""
    upstream = tmp_path / "upstream"
    upstream.mkdir()
    _ok(upstream, "init", "-q", "-b", "dev")
    _ok(upstream, "commit", "-q", "--allow-empty", "-m", "a")
    _ok(upstream, "switch", "-q", "-c", "work")
    _ok(upstream, "commit", "-q", "--allow-empty", "-m", "w")
    _ok(upstream, "switch", "-q", "dev")
    _ok(upstream, "commit", "-q", "--allow-empty", "-m", "d")
    clone = tmp_path / "clone"
    source = upstream.as_uri()  # 경로로 클론하면 git 이 --depth 를 무시한다
    _ok(tmp_path, "clone", "-q", "--depth", "1", "-b", "work", source, str(clone))

    assert ensure_origin_head(["git"], clone, 30) is None

    assert _head_target(clone) == _DEV_REF
    assert "no merge base" in _git(clone, "diff", "origin/HEAD...").stderr


def test_읽지_못하는_저장소는_원격_없음으로_넘기지_않고_까닭을_준다(tmp_path: Path) -> None:
    (tmp_path / ".git").mkdir()  # 빈 `.git` 은 저장소가 아니다

    reason = ensure_origin_head(["git"], tmp_path, 30)

    assert reason is not None
    assert "not a git repository" in reason
