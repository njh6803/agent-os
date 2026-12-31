"""셸 문법 검사(ShellCheck)가 `deploy/` 의 셸 스크립트를 실제로 잡는지 본다(ADR 0072 이력).

게이트는 pre-commit 의 `shellcheck` 훅이고 CI 는 여기의 저장소 상태 시험으로 같은 것을 돈다. 실행
파일은 개발 의존성 `shellcheck-py` 가 `.venv` 에 둔다.

못 보는 것: 확장자가 `.sh` 가 아니고 첫 줄로만 셸인 파일은 훅의 `types: [shell]` 은 보지만 여기
저장소 상태 시험은 보지 않는다(지금 `deploy/` 에 그런 파일이 없다). `deploy/` 밖의 셸 스크립트.
"""

from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def _shellcheck(cwd: Path, *files: str) -> tuple[int, str]:
    executable = shutil.which("shellcheck")
    assert executable is not None, "shellcheck 가 PATH 에 없다. uv sync 로 dev 의존성을 깐다"
    done = subprocess.run(
        [executable, *files],
        cwd=cwd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=120,
        check=False,
    )
    return done.returncode, done.stdout + done.stderr


def _deploy_scripts() -> list[str]:
    done = subprocess.run(
        ["git", "ls-files", "-z", "--", "deploy"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=60,
        check=True,
    )
    return [path for path in done.stdout.split("\0") if path.endswith(".sh")]


def _hook() -> list[str]:
    """`.pre-commit-config.yaml` 의 `shellcheck` 항목의 줄."""
    lines = (ROOT / ".pre-commit-config.yaml").read_text(encoding="utf-8").splitlines()
    start = lines.index("      - id: shellcheck")
    block = [lines[start]]
    for line in lines[start + 1 :]:
        if line.lstrip().startswith(("- id:", "- repo:")):
            break
        block.append(line)
    return [line.strip() for line in block]


def test_pre_commit_훅은_deploy_의_셸_스크립트를_본다() -> None:
    hook = _hook()

    assert "entry: uv run shellcheck" in hook
    assert "files: ^deploy/" in hook
    assert "types: [shell]" in hook


def test_이_저장소의_deploy_셸_스크립트는_문법_검사를_지난다() -> None:
    scripts = _deploy_scripts()

    assert "deploy/reference/manage.sh" in scripts
    code, output = _shellcheck(ROOT, *scripts)
    assert code == 0, output


def test_따옴표를_뺀_스크립트를_잡는다(tmp_path: Path) -> None:
    (tmp_path / "broken.sh").write_text(
        "#!/usr/bin/env bash\ndir=$1\necho 폴더를 지웁니다\nrm -r $dir\n",
        encoding="utf-8",
        newline="\n",
    )

    code, output = _shellcheck(tmp_path, "broken.sh")

    assert code == 1, output
    assert "SC2086" in output
    assert "line 4" in output
