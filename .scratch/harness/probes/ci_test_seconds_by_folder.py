"""CI 의 파이썬 시험이 폴더마다 몇 초 걸렸는지 잡의 로그에서 어림한다. 파이썬 시험을 두 잡으로
나눈 자리(ADR 0035 이력 2026-12-29)의 근거이고, 시험이 늘어 다시 나눌 때 돌린다.

`pytest -q` 는 시험 72개마다 점 한 줄을 찍고 GitHub 은 로그의 줄마다 시각을 붙인다. 그 줄 사이의
시간을 그 줄에 든 시험들에 고르게 나눠 폴더로 더한다. 어느 시험이 몇째로 도는지는 같은 인자의
`--collect-only` 가 준다. 그래서 한 줄 안의 시간은 어림이고, 폴더가 여러 줄에 걸칠 때만 믿을 만하다.

표지: 로그의 점이 센 시험 수와 지금 체크아웃이 모은 시험 수가 같아야 측정으로 센다. 다르면 그 잡이
돈 커밋과 체크아웃이 다르거나 인자가 다른 것이다. 그런 회차가 있으면 1로 끝난다. 수가 우연히 같은
다른 커밋은 가르지 못하니, 잡이 돈 커밋을 체크아웃하고 돌린다(머리에 두 커밋을 찍는다. PR 의 잡은
`head_sha` 가 PR 의 머리이고 CI 가 돌린 것은 base 와 합친 커밋이라 둘이 다를 수 있다).

돌리는 법: 저장소 루트에서
`uv run python .scratch/harness/probes/ci_test_seconds_by_folder.py <잡 id> [그 잡의 pytest 인자…]`.
잡 id 는 검사 화면의 주소 `/actions/runs/<실행>/job/<잡 id>` 의 끝이다. `gh` 인증이 든다.
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))

from tools.probe_kit import Rounds  # noqa: E402

DOTS = re.compile(r"^(\S+)Z ([.sxXEF]+)(?:\s+\[ *\d+%\])?$")
STAMP = re.compile(r"^(\S+)Z ")
LONGEST_FILES = 10


def output(*command: str) -> str:
    done = subprocess.run(
        command, cwd=ROOT, check=True, capture_output=True, encoding="utf-8", timeout=300
    )
    return done.stdout


def instant(stamp: str) -> datetime:
    return datetime.fromisoformat(stamp[:26])


def dot_lines(log: str) -> list[tuple[int, float]]:
    """점 줄마다 (시험 수, 앞 줄부터 걸린 초)."""
    found: list[tuple[int, float]] = []
    before: datetime | None = None
    for line in log.splitlines():
        stamp = STAMP.match(line.lstrip("\ufeff"))
        if stamp is None:
            continue
        dots = DOTS.match(line)
        if dots is not None and before is not None:
            now = instant(dots.group(1))
            found.append((len(dots.group(2)), (now - before).total_seconds()))
            before = now
        elif not found:
            before = instant(stamp.group(1))
    return found


def folder(path: str) -> str:
    parts = path.split("/")
    return "/".join(parts[:2]) if len(parts) > 2 else "tests 바로 아래"


def report(title: str, seconds: dict[str, float], counts: Counter[str], limit: int) -> None:
    print(title)
    for name, spent in sorted(seconds.items(), key=lambda item: -item[1])[:limit]:
        print(f"  {spent:6.0f}초 {counts[name]:6}개 {name}")


def main() -> int:
    job, *arguments = sys.argv[1:]
    rounds = Rounds()
    with rounds.round(job) as current:
        about = json.loads(output("gh", "api", f"repos/{{owner}}/{{repo}}/actions/jobs/{job}"))
        here = output("git", "rev-parse", "HEAD").strip()
        print(f"잡 {about['name']}, 실행 {about['run_id']}, 커밋 {about['head_sha']}, 여기 {here}")
        log = output("gh", "api", f"repos/{{owner}}/{{repo}}/actions/jobs/{job}/logs")
        lines = dot_lines(log)
        collected = output(
            sys.executable,
            "-m",
            "pytest",
            "--collect-only",
            "-q",
            "-p",
            "no:cacheprovider",
            *arguments,
        )
        tests = [line.split("::", 1)[0] for line in collected.splitlines() if "::" in line]
        ran = sum(number for number, _ in lines)
        if ran == 0 or ran != len(tests):
            current.mark(measured=False, result=f"로그의 시험 {ran}개, 모은 시험 {len(tests)}개")
        else:
            by_file: dict[str, float] = defaultdict(float)
            by_folder: dict[str, float] = defaultdict(float)
            at = 0
            for number, spent in lines:
                for path in tests[at : at + number]:
                    by_file[path] += spent / number
                    by_folder[folder(path)] += spent / number
                at += number
            report("폴더", by_folder, Counter(folder(path) for path in tests), len(by_folder))
            report("긴 파일", by_file, Counter(tests), LONGEST_FILES)
            total = sum(spent for _, spent in lines)
            current.mark(measured=True, result=f"시험 {ran}개 {total:.0f}초")
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(main())
