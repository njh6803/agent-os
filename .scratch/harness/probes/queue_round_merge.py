"""대기열 항목의 회차를 적는 다섯 가지 꼴을 임시 git 저장소에서 두 갈래 병합으로 잰다.

갈래마다 `base`에서 두 브랜치를 따고, 각 브랜치가 회차 하나를 그 꼴대로 적어 커밋한 뒤 하나를
다른 하나에 `git merge`로 합친다. 결과는 병합의 종료 코드와 합친 파일의 모양이다. 측정인 회차의
표지는 두 브랜치가 `base`와 다른 커밋을 만들었고, 병합이 0(깨끗)이나 1(충돌)로 끝났다는 것이다.
`one-line`은 실제로 난 충돌(승인 줄 한 줄에 둘 다 덧붙임)의 양성 대조다.

git의 병합 결과만 본다. GitHub 의 병합 화면이 `.gitattributes`의 `merge=union`을 따르는지는 재지
않는다. 쓰임: `uv run python .scratch/harness/probes/queue_round_merge.py`
"""

from __future__ import annotations

import io
import os
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))

from tools.probe_kit import Rounds

ITEM = "# item: 머리\n\n**상태:** 열림\n**어디로:** `a.md`\n**승인:** 1회차\n\n본문 한 줄\n"
TIMEOUT = 30


def git(root: Path, *args: str) -> subprocess.CompletedProcess[str]:
    env = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}
    env["GIT_CONFIG_NOSYSTEM"] = "1"
    env["GIT_CONFIG_GLOBAL"] = os.devnull
    identity = ["-c", "user.name=p", "-c", "user.email=p@example.invalid"]
    return subprocess.run(
        ["git", *identity, "-c", "core.autocrlf=false", *args],
        cwd=root,
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=TIMEOUT,
        check=False,
    )


def write(root: Path, name: str, text: str) -> None:
    path = root / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(text.encode("utf-8"))


def must(root: Path, *args: str) -> None:
    """실패하면 예외를 올려 그 회차가 측정 아님으로 남게 한다."""
    done = git(root, *args)
    if done.returncode != 0:
        raise RuntimeError(done.stderr or done.stdout)


def commit(root: Path, message: str) -> str:
    must(root, "add", "-A")
    must(root, "commit", "-m", message)
    return git(root, "rev-parse", "HEAD").stdout.strip()


def change(shape: str, root: Path, who: str) -> None:
    """브랜치 `who` 가 회차 하나를 `shape` 꼴로 적는다."""
    item = root / "item.md"
    text = item.read_text(encoding="utf-8")
    if shape in ("one-line", "one-line-union"):
        write(root, "item.md", text.replace("1회차\n", f"1회차 2회차 {who}.\n"))
    elif shape == "line-per-round":
        write(root, "item.md", text + f"- {who}의 회차\n")
    elif shape == "line-per-round-union":
        write(root, "item.md", text + f"- {who}의 회차\n")
    else:
        write(root, f"item.rounds/{who}.md", f"- {who}의 회차\n")


def merge_two(shape: str, root: Path) -> tuple[bool, str]:
    """(측정인가, 결과). 결과는 병합이 깨끗한지와 합친 항목 파일의 승인 줄 수다."""
    git(root, "init", "-b", "base")
    write(root, "item.md", ITEM)
    if shape.endswith("-union"):
        write(root, ".gitattributes", "item.md merge=union\n")
    base = commit(root, "base")
    heads: list[str] = []
    for who in ("left", "right"):
        must(root, "switch", "-c", who, "base")
        change(shape, root, who)
        heads.append(commit(root, who))
    merged = git(root, "merge", "--no-edit", "left")
    measured = len({base, *heads}) == 3 and merged.returncode in (0, 1)
    text = (root / "item.md").read_text(encoding="utf-8")
    approvals = sum(line.startswith("**승인:**") for line in text.splitlines())
    rounds = len(list((root / "item.rounds").glob("*.md")))
    outcome = "충돌" if merged.returncode == 1 else "깨끗"
    return measured, f"{outcome}, 승인 줄 {approvals}개, 회차 파일 {rounds}개"


def main() -> int:
    rounds = Rounds()
    shapes = (
        "one-line",
        "one-line-union",
        "line-per-round",
        "line-per-round-union",
        "file-per-round",
    )
    for shape in shapes:
        with rounds.round(shape) as current, tempfile.TemporaryDirectory() as folder:
            measured, result = merge_two(shape, Path(folder))
            current.mark(measured=measured, result=result)
    for entry in rounds.entries:
        print(f"{entry.label}: {entry.result} (측정: {entry.measured})")
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    stream = sys.stdout
    if isinstance(stream, io.TextIOWrapper):
        stream.reconfigure(encoding="utf-8")
    raise SystemExit(main())
