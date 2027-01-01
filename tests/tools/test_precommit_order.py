"""`.pre-commit-config.yaml` 의 훅 차례. 파일을 고치지 않는 값싼 막는 검사는 병렬 검사
(`parallel-checks`, 약 11분) 앞에 있고, 빨개지면 거기서 멈춘다(`fail_fast`). pre-commit 은 훅이
실패해도 다음 훅을 이어 돌리므로 차례만 앞이어서는 일찍 멈추지 않는다(대기열
precommit-cheap-checks-after-slow). 파일을 고치는 ruff 둘은 멈추는 검사보다 앞이다.

못 보는 것: 병렬 검사 앞의 검사가 실제로 값싼지는 보지 않는다. 훅의 `fail_fast` 만 보고 설정
최상위의 `fail_fast` 는 보지 않아, 그것만 켠 설정도 잘못 막는다.
"""

import os
import shlex
import subprocess
import sys
from pathlib import Path

import pytest
import yaml
from pydantic import BaseModel, ConfigDict

ROOT = Path(__file__).resolve().parents[2]
SLOW = "parallel-checks"
MUTATIONS = "check-mutations"
# 파일을 고치는 훅은 멈추지 않는다. 러너가 고친 뒤의 파일을 보고 다른 빨강도 같은 시도에 알린다.
FIXERS = frozenset({"ruff-check", "ruff-format"})
# 병렬 검사 뒤에 남아도 되는 훅. 경고만 내거나 커밋 메시지 단계에서 돈다.
AFTER_SLOW = frozenset({"check-quotes", "check-probe-citations", "commit-msg"})


class _Hook(BaseModel):
    model_config = ConfigDict(extra="allow")

    id: str
    fail_fast: bool = False


class _Repo(BaseModel):
    model_config = ConfigDict(extra="allow")

    hooks: list[_Hook]


class _Config(BaseModel):
    model_config = ConfigDict(extra="allow")

    repos: list[_Repo]


def _parse(config: str) -> _Config:
    return _Config.model_validate(yaml.safe_load(config))


def _violations(config: str) -> list[str]:
    hooks = [hook for repo in _parse(config).repos for hook in repo.hooks]
    ids = [hook.id for hook in hooks]
    if SLOW not in ids or MUTATIONS not in ids:
        return [f"{SLOW} 와 {MUTATIONS} 가 모두 있어야 한다: {ids}"]
    at = ids.index(SLOW)
    early = [
        f"{hook.id}: 병렬 검사 앞인데 fail_fast 가 없어 빨개져도 병렬 검사가 돈다"
        for hook in hooks[:at]
        if hook.id not in FIXERS and not hook.fail_fast
    ]
    late = [
        f"{hook.id}: 병렬 검사 뒤라 빨개질 커밋도 병렬 검사를 다 돈다"
        for hook in hooks[at + 1 :]
        if hook.id not in AFTER_SLOW
    ]
    blocked = [
        f"{hook.id}: 멈추는 검사 뒤라 그 검사가 빨가면 파일을 고치지 못한다"
        for index, hook in enumerate(hooks)
        if hook.id in FIXERS and any(before.fail_fast for before in hooks[:index])
    ]
    return early + late + blocked


def _config() -> str:
    return (ROOT / ".pre-commit-config.yaml").read_text(encoding="utf-8")


def _config_of(*hooks: str) -> str:
    """훅마다 `id` 와 판정이 보는 키만 적은 설정."""
    return "repos:\n- repo: local\n  hooks:\n" + "".join(f"  - {{{hook}}}\n" for hook in hooks)


RUFF = "id: ruff-check"
CHEAP = f"id: {MUTATIONS}, fail_fast: true"
RUNNER = f"id: {SLOW}"


def test_이_저장소의_pre_commit_은_값싼_막는_검사를_병렬_검사_앞에서_멈춘다() -> None:
    assert _violations(_config()) == []


@pytest.mark.parametrize(
    ("hooks", "found"),
    [
        ((RUFF, RUNNER, CHEAP), f"{MUTATIONS}: 병렬 검사 뒤"),
        ((RUFF, f"id: {MUTATIONS}", RUNNER), f"{MUTATIONS}: 병렬 검사 앞"),
        ((CHEAP, RUFF, RUNNER), "ruff-check: 멈추는 검사 뒤"),
        ((RUFF, RUNNER), "모두 있어야 한다"),
    ],
)
def test_차례가_어긋난_설정을_잡는다(hooks: tuple[str, ...], found: str) -> None:
    assert any(found in violation for violation in _violations(_config_of(*hooks)))


def test_둘째_repo_의_name_으로_시작하는_훅도_잡는다() -> None:
    later = "- repo: local\n  hooks:\n  - name: new check\n    id: check-new\n"

    violations = _violations(_config_of(RUFF, CHEAP, RUNNER) + later)

    assert any(violation.startswith("check-new: 병렬 검사 뒤") for violation in violations)


def test_병렬_검사_앞의_검사가_느려도_지나간다() -> None:
    slow_looking = "id: slow-check, entry: sleep 600, fail_fast: true"

    assert _violations(_config_of(RUFF, slow_looking, CHEAP, RUNNER)) == []


def test_설정_최상위의_fail_fast_만_켠_설정은_막는다() -> None:
    config = "fail_fast: true\n" + _config_of(RUFF, f"id: {MUTATIONS}", RUNNER)

    assert any(violation.startswith(f"{MUTATIONS}: ") for violation in _violations(config))


def _stub(hook_id: str, mutations_exit: int) -> str:
    code = f"raise SystemExit({mutations_exit if hook_id == MUTATIONS else 0})"
    if hook_id == SLOW:
        code = "open('ran', 'w').close()"
    return shlex.join([Path(sys.executable).as_posix(), "-c", code])


def _stubbed(config: str, mutations_exit: int) -> str:
    """이 저장소의 설정에서 명령만 바꾼 것. 차례와 `fail_fast` 와 거르기는 그대로다. 병렬 검사는
    돌면 `ran` 파일을 남기고, 변이 표 검사는 `mutations_exit` 로 끝난다."""
    parsed = _parse(config)
    for repo in parsed.repos:
        repo.hooks = [
            hook.model_copy(update={"entry": _stub(hook.id, mutations_exit)}) for hook in repo.hooks
        ]
    return yaml.safe_dump(parsed.model_dump(), allow_unicode=True, sort_keys=False)


def _child_env(home: Path) -> dict[str, str]:
    """안쪽 pre-commit 의 환경. pre-commit 은 `SKIP` 에 적힌 훅을 건너뛰므로 벗긴다. 바깥의
    `SKIP=check-mutations git commit` 이 러너를 거쳐 여기까지 오면 판정할 훅이 돌지 않아 그 커밋이
    이 시험에서 막힌다. `PRE_COMMIT_HOME` 은 임시 설정이 사용자의 pre-commit 저장소에 남지 않게
    한다."""
    env = {name: value for name, value in os.environ.items() if name != "SKIP"}
    return {**env, "PRE_COMMIT_HOME": str(home), "PYTHONUTF8": "1"}


@pytest.mark.parametrize(("mutations_exit", "slow_ran"), [(1, False), (0, True)])
def test_변이_표_검사가_빨가면_pre_commit_이_병렬_검사를_시작하지_않는다(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, mutations_exit: int, *, slow_ran: bool
) -> None:
    monkeypatch.setenv("SKIP", MUTATIONS)
    work = tmp_path / "work"
    work.mkdir()
    subprocess.run(["git", "init", "-q"], cwd=work, check=True, timeout=60)
    (work / "a.txt").write_text("a\n", encoding="utf-8")
    subprocess.run(["git", "add", "a.txt"], cwd=work, check=True, timeout=60)
    config = tmp_path / "hooks.yaml"
    config.write_text(_stubbed(_config(), mutations_exit), encoding="utf-8")

    done = subprocess.run(
        [sys.executable, "-m", "pre_commit", "run", "--config", str(config)],
        cwd=work,
        capture_output=True,
        env=_child_env(tmp_path / "pre-commit-home"),
        check=False,
        timeout=120,
    )
    output = done.stdout.decode("utf-8") + done.stderr.decode("utf-8")

    assert (done.returncode != 0) == bool(mutations_exit), output
    assert (f"- hook id: {MUTATIONS}" in output) == bool(mutations_exit), output
    assert (work / "ran").exists() == slow_ran, output
