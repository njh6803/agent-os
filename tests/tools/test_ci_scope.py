"""`tools/ci_scope.py` 의 판정과, 그 답을 읽는 `ci.yml` 의 모양(ADR 0035 이력 2026-12-25).

파이썬 시험을 두 잡이 나눠 도는 모양도 본다(ADR 0035 이력 2026-12-29). 한 잡은 폴더를 이름으로 받고
다른 잡은 같은 폴더를 `--ignore` 로 빼야 어느 시험도 빠지거나 겹치지 않는다. 명령의 글자만 견주므로,
pytest 가 실제로 모은 시험이 전체와 같은지는 보지 않는다. `PYTEST_ADDOPTS` 처럼 환경으로 시험을
고르는 길도 보지 않는다.
"""

from __future__ import annotations

import os
import shlex
import subprocess
import sys
from pathlib import Path

import pytest
import yaml
from pydantic import BaseModel, ConfigDict, Field
from tools.ci_scope import judge, main
from tools.repo_docs import DOCUMENT_TESTS

ROOT = Path(__file__).resolve().parents[2]
NARROWED_JOBS = ("web", "e2e", "e2e-widget", "e2e-portal", "e2e-widget-admin", "visual")
PYTHON_JOBS = ("python", "python-tools-widget-admin")
SKIP_CONDITION = "needs.scope.outputs.narrow != 'true'"
NOTICE_CONDITION = "needs.scope.outputs.narrow == 'true'"


def _git(repo: Path, *args: str) -> str:
    identity = ("-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false")
    done = subprocess.run(
        ["git", *identity, *args],
        cwd=repo,
        check=True,
        capture_output=True,
        encoding="utf-8",
        timeout=60,
    )
    return done.stdout.strip()


def _commit(repo: Path, files: dict[str, str]) -> str:
    for path, text in files.items():
        (repo / path).parent.mkdir(parents=True, exist_ok=True)
        (repo / path).write_text(text, encoding="utf-8")
    _git(repo, "add", "-A")
    _git(repo, "commit", "-q", "-m", "c")
    return _git(repo, "rev-parse", "HEAD")


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    """문서 하나와 코드 하나가 커밋된 dev 에서 딴 브랜치에 선 저장소."""
    _git(tmp_path, "init", "-q", "-b", "dev")
    _commit(tmp_path, {"docs/일지.md": "처음\n" * 5, "src/a.py": "a = 1\n" * 5})
    _git(tmp_path, "switch", "-q", "-c", "feature")
    return tmp_path


def _env(repo: Path, head: str, **over: str) -> dict[str, str]:
    env = {
        "GITHUB_EVENT_NAME": "pull_request",
        "PR_BASE_REF": "dev",
        "PR_BASE_SHA": _git(repo, "rev-parse", "dev"),
        "PR_HEAD_SHA": head,
    }
    return env | over


def test_dev_로_가는_문서만의_PR_은_좁힌다(repo: Path) -> None:
    head = _commit(repo, {"docs/일지.md": "고침\n", ".scratch/t/a.md": "새\n", "README.md": "r\n"})

    assert judge(_env(repo, head), repo).narrow


@pytest.mark.parametrize(
    "files",
    [
        {"src/a.py": "a = 2\n"},
        {"docs/일지.md": "고침\n", "src/a.py": "a = 2\n"},
        {".claude/rules/r.md": "r\n"},
        {"web/README.md": "w\n"},
        {"docs/그림.png": "p\n"},
    ],
)
def test_문서가_아닌_파일이_하나라도_있으면_전부_돈다(repo: Path, files: dict[str, str]) -> None:
    head = _commit(repo, files)

    assert not judge(_env(repo, head), repo).narrow


def test_마지막_커밋이_문서만이어도_앞_커밋이_코드를_바꿨으면_전부_돈다(repo: Path) -> None:
    _commit(repo, {"src/a.py": "a = 2\n"})
    head = _commit(repo, {"docs/일지.md": "고침\n"})

    assert not judge(_env(repo, head), repo).narrow


def test_코드를_문서_자리로_옮긴_이름_바꾸기는_옛_경로를_본다(repo: Path) -> None:
    (repo / "docs").mkdir(exist_ok=True)
    _git(repo, "mv", "src/a.py", "docs/a.md")
    _git(repo, "commit", "-q", "-m", "mv")

    assert not judge(_env(repo, _git(repo, "rev-parse", "HEAD")), repo).narrow


def test_dev_가_앞서_나가며_코드를_바꿔도_PR_의_변경만_본다(repo: Path) -> None:
    head = _commit(repo, {"docs/일지.md": "고침\n"})
    _git(repo, "switch", "-q", "dev")
    _commit(repo, {"src/a.py": "a = 3\n"})

    assert judge(_env(repo, head), repo).narrow


def test_바뀐_파일이_없으면_전부_돈다(repo: Path) -> None:
    assert not judge(_env(repo, _git(repo, "rev-parse", "HEAD")), repo).narrow


@pytest.mark.parametrize(
    "over",
    [
        {"PR_BASE_REF": "main"},
        {"PR_BASE_REF": ""},
        {"GITHUB_EVENT_NAME": "push"},
        {"PR_BASE_SHA": ""},
        {"PR_HEAD_SHA": ""},
        {"PR_HEAD_SHA": "0" * 40},
    ],
)
def test_dev_로_가는_PR_이_아니거나_바뀐_파일을_읽지_못하면_전부_돈다(
    repo: Path, over: dict[str, str]
) -> None:
    head = _commit(repo, {"docs/일지.md": "고침\n"})

    assert not judge(_env(repo, head) | over, repo).narrow


@pytest.mark.parametrize(("base_ref", "narrow"), [("dev", "true"), ("main", "false")])
def test_답을_단계_출력에_적는다(
    repo: Path, tmp_path_factory: pytest.TempPathFactory, base_ref: str, narrow: str
) -> None:
    head = _commit(repo, {"docs/일지.md": "고침\n"})
    output = tmp_path_factory.mktemp("o") / "output"
    env = _env(repo, head, PR_BASE_REF=base_ref, GITHUB_OUTPUT=str(output))

    assert main(env, repo) == 0

    marker = DOCUMENT_TESTS if narrow == "true" else ""
    assert output.read_text(encoding="utf-8") == f"narrow={narrow}\nmarker={marker}\n"


class _Step(BaseModel):
    model_config = ConfigDict(extra="ignore")

    condition: str = Field(default="", alias="if")
    env: dict[str, str] = Field(default_factory=dict[str, str])
    run: str = ""
    passes_failure: bool | str = Field(default=False, alias="continue-on-error")


class _Job(BaseModel):
    model_config = ConfigDict(extra="ignore")

    needs: list[str] | str = Field(default_factory=list[str])
    outputs: dict[str, str] = Field(default_factory=dict[str, str])
    passes_failure: bool | str = Field(default=False, alias="continue-on-error")
    steps: list[_Step]

    def waits_for(self, job: str) -> bool:
        return job in ([self.needs] if isinstance(self.needs, str) else self.needs)


class _Jobs(BaseModel):
    model_config = ConfigDict(extra="ignore")

    jobs: dict[str, _Job]


def _jobs() -> dict[str, _Job]:
    text = (ROOT / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
    return _Jobs.model_validate({"jobs": yaml.safe_load(text)["jobs"]}).jobs


@pytest.mark.parametrize("name", NARROWED_JOBS)
def test_좁히는_잡은_판정을_기다리고_모든_단계가_그_답을_읽는다(name: str) -> None:
    job = _jobs()[name]

    notices = [step for step in job.steps if NOTICE_CONDITION in step.condition]
    others = [step for step in job.steps if step not in notices]

    assert job.waits_for("scope")
    assert len(notices) == 1
    assert [step for step in others if SKIP_CONDITION not in step.condition] == []


def _pytest_arguments(job: _Job) -> list[list[str]]:
    """잡이 `pytest` 를 부르는 줄마다 그 뒤의 인자들. 앞에 무엇이 붙었는지는 가리지 않는다."""
    lines = [line for step in job.steps for line in step.run.splitlines()]
    return [shlex.split(line.partition("pytest")[2]) for line in lines if "pytest" in line]


@pytest.mark.parametrize("name", PYTHON_JOBS)
def test_파이썬_시험_잡은_시험_단계만_판정의_마커로_좁힌다(name: str) -> None:
    job = _jobs()[name]
    narrowed = [step for step in job.steps if "PYTEST_MARKER" in step.env]
    marked, whole = _pytest_arguments(job)

    assert job.waits_for("scope"), f"{name} 이 기다리는 잡: {job.needs}"
    assert [step.env["PYTEST_MARKER"] for step in narrowed] == ["${{ needs.scope.outputs.marker }}"]
    assert [step.condition for step in narrowed] == [""]
    assert whole[0] == "-q"
    difference = f"{name} 의 좁힌 명령과 전체 명령이 고르는 폴더: {marked[3:]} 와 {whole[1:]}"
    assert marked == ["-q", "-m", "$PYTEST_MARKER", *whole[1:]], difference
    assert [step for step in job.steps if "needs.scope" in step.condition] == []


def test_파이썬_시험_두_잡은_서로의_나머지를_돈다() -> None:
    jobs = _jobs()
    rest, folders = (_pytest_arguments(jobs[name])[-1][1:] for name in PYTHON_JOBS)

    assert folders != []
    assert [folder for folder in folders if not (ROOT / folder).is_dir()] == []
    difference = f"빼는 폴더 {rest} 와 도는 폴더 {folders}"
    assert rest == [f"--ignore={folder}" for folder in folders], difference


def test_파이썬_시험을_도는_잡은_그_둘과_LLM_잡뿐이다() -> None:
    running = {name for name, job in _jobs().items() if _pytest_arguments(job)}

    assert running == {*PYTHON_JOBS, "llm"}, f"pytest 를 도는 잡: {sorted(running)}"


def test_어느_잡도_실패를_성공으로_넘기지_않는다() -> None:
    """`continue-on-error` 를 단 잡은 시험이 빨개도 `verify` 가 success 로 읽는다."""
    passing = [
        name
        for name, job in _jobs().items()
        if job.passes_failure or any(step.passes_failure for step in job.steps)
    ]

    assert passing == [], f"실패를 넘기는 잡: {passing}"


def test_판정_잡은_답을_내고_verify_가_그_잡을_기다린다() -> None:
    jobs = _jobs()

    # 값까지 견준다. 판정을 글자로 고정한 채(`narrow: "true"`) 병합하면 코드를 바꾼 PR 도
    # 좁아지는데, 키만 보면 초록이다.
    assert jobs["scope"].outputs == {
        "narrow": "${{ steps.judge.outputs.narrow }}",
        "marker": "${{ steps.judge.outputs.marker }}",
    }
    assert jobs["verify"].waits_for("scope")


def test_문서의_내용은_읽지_않는다(repo: Path) -> None:
    head = _commit(repo, {"docs/adr/색인.md": "| 표가 깨진 줄\n"})

    assert judge(_env(repo, head), repo).narrow


def test_PR_의_base_를_바꾸는_것만으로는_CI_가_다시_돌지_않는다() -> None:
    text = (ROOT / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
    triggers = text.split("\non:\n")[1].split("\npermissions:")[0]

    assert "pull_request" in triggers
    assert "types" not in triggers


def test_판정_단계는_도구가_읽는_이름으로_PR_의_값을_넘긴다() -> None:
    step = _jobs()["scope"].steps[-1]

    assert step.run == "python3 tools/ci_scope.py"
    assert step.env == {
        "PR_BASE_REF": "${{ github.base_ref }}",
        "PR_BASE_SHA": "${{ github.event.pull_request.base.sha }}",
        "PR_HEAD_SHA": "${{ github.event.pull_request.head.sha }}",
    }


def test_스크립트로_부르면_저장소_밖_설정_없이_답을_적는다(tmp_path: Path) -> None:
    output = tmp_path / "output"
    env = dict(os.environ) | {
        "GITHUB_EVENT_NAME": "push",
        "GITHUB_OUTPUT": str(output),
        "PYTHONUTF8": "1",
    }

    subprocess.run(
        [sys.executable, "tools/ci_scope.py"],
        cwd=ROOT,
        env=env,
        check=True,
        capture_output=True,
        timeout=60,
    )

    assert output.read_text(encoding="utf-8") == "narrow=false\nmarker=\n"
