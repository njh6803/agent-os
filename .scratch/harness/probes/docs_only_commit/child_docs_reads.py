"""전체 시험을 한 번 돌려, 감시 장치가 못 보는 두 길로 이 저장소의 문서에 기대는 시험을 잰다(harness
티켓 docs-only-commit-light-checks). 자식 파이썬이 연 문서와, 있는지만 물은 문서다.

`tests/repo_docs_watch.py` 는 pytest 프로세스가 연 문서만 본다. 두 길의 시험은 코드를 읽어 마커를
붙여야 하는데, 그 고름의 근거를 여기서 잰다. `child_docs/sitecustomize.py` 를 `PYTHONPATH` 로
자식까지 물려 감사 훅을 달고, 있는지 묻는 함수를 감싼다. 시험마다 마커가 있는지도 함께 적는다.
그 파일은 임시 폴더에 베껴 물린다. 저장소의 자리(`.scratch/` 아래)를 그대로 물리면 파이썬이 모듈을
찾으며 그 폴더의 목록을 봐서, 문서와 무관한 시험까지 문서 폴더를 본 것으로 세어진다.
`-- -p no:repo-docs-watch` 를 주면 감시 장치를 끈 전체 시험의 시간을 같은 조건에서 잰다.

사용: uv run python .scratch/harness/probes/docs_only_commit/child_docs_reads.py [--out 결과.json]
      [-- pytest 인자]

회차는 실행 하나다. 양성 대조 둘(자식이 저장소의 글 전체를 읽는 시험과 티켓 파일이 있는지만 묻는
시험. 둘 다 코드로 안다, `CONTROLS`)이 제 길로 잡히고 pytest 의 집계 줄에 실패가 없을 때만 측정으로
센다. 마커가 빠진 시험의 teardown 오류는 이 측정을 돌리는 까닭이라 실패로 세지 않고 집계 줄에
남긴다. 집계 줄의 오류 수가 그 오류의 수와 다르거나(준비, 수집, 다른 픽스처의 정리) pytest 의
종료 코드가 0 도 1 도 아니면 측정이 아니다.

못 보는 것: 파이썬이 아닌 자식(git, pwsh, node)이 연 문서, 환경을 비우거나 `PYTHONPATH` 를 바꿔
띄운 자식(`python -I`, `tests/test_conftest.py` 의 subprocess 시험), 감싼 함수를 거치지 않고 물은 것
(`os.lstat`, `os.access`). teardown 하나에 마커 오류와 다른 정리 오류가 함께 나면 마커 오류로 센다.
"""

from __future__ import annotations

import argparse
import ast
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
CHILD, ASK = "자식이 연 문서", "있는지만 물은 문서"
CONTROLS = {
    CHILD: "tests/tools/test_check_quotes.py::test_CLI_진입점이_알려진_빨강을_출력한다",
    ASK: "tests/tools/test_hook_web_edit_check.py::test_티켓_폴더는_이_기능의_것이다",
}
TIMEOUT = 3600
# `tests/repo_docs_watch.py` 의 `unmarked_message` 머리
MARKER_MESSAGE = "이 시험은 저장소의 문서를 읽는다("


def marked(test: str) -> bool:
    """시험 함수나 그 파일에 `repo_docs` 마커가 있는가. 파일의 글로 본다."""
    file, _, name = test.partition("::")
    function = name.partition("[")[0].rpartition("::")[2]
    tree = ast.parse((ROOT / file).read_text(encoding="utf-8"))
    wanted = "pytest.mark.repo_docs"
    for node in ast.walk(tree):
        if isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef) and node.name == function:
            if wanted in map(ast.unparse, node.decorator_list):
                return True
    return any(
        isinstance(node, ast.Assign)
        and ast.unparse(node.targets[0]) == "pytestmark"
        and wanted in ast.unparse(node.value)
        for node in tree.body
    )


def collect(folder: Path) -> dict[str, dict[str, dict[str, object]]]:
    """장치가 못 보는 두 길마다, 그 길로 문서에 기댄 시험과 마커의 유무, 문서의 수, 첫 경로 셋, 그
    자식의 명령. pytest 프로세스에서 문서를 연 시험은 장치가 보므로 물은 것에서 뺀다."""
    paths: dict[tuple[str, str], set[str]] = defaultdict(set)
    commands: dict[str, set[str]] = defaultdict(set)
    opened: set[str] = set()
    for file in folder.glob("*.jsonl"):
        for line in file.read_text(encoding="utf-8").splitlines():
            row = json.loads(line)
            if row["kind"] == "ask":
                paths[ASK, row["test"]].add(row["path"])
            elif row["child"]:
                paths[CHILD, row["test"]].add(row["path"])
                commands[row["test"]].add(row["argv"])
            else:
                opened.add(row["test"])
    result: dict[str, dict[str, dict[str, object]]] = {CHILD: {}, ASK: {}}
    for (way, test), found in sorted(paths.items()):
        if way == ASK and test in opened:
            continue
        result[way][test] = {
            "마커": marked(test),
            "문서 수": len(found),
            "첫 경로": sorted(found)[:3],
        }
        if way == CHILD:
            result[way][test]["자식"] = sorted(commands[test])[:3]
    return result


def only_marker_errors(output: str, tail: str) -> bool:
    """집계 줄의 오류가 모두 마커가 빠진 시험의 teardown 오류인가. 수가 다르면 섞였다."""
    counted = re.search(r"(\d+) errors?\b", tail)
    # 긴 시험 이름의 머리는 밑줄이 하나뿐일 수 있다. 트레이스백의 `_ _ _` 줄에서는 가르지 않는다
    sections = re.split(r"^(?:_+|=+) (?![_ ])", output, flags=re.MULTILINE)
    marked = sum(
        section.startswith("ERROR at teardown of ") and MARKER_MESSAGE in section
        for section in sections
    )
    return (int(counted.group(1)) if counted else 0) == marked


def main() -> int:
    sys.path.insert(0, str(ROOT))
    from tools.probe_kit import Rounds
    from tools.run_checks import pytest_workers

    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path)
    parser.add_argument("pytest_args", nargs="*")
    options = parser.parse_args()
    rounds = Rounds()
    with tempfile.TemporaryDirectory() as folder, rounds.round("전체 시험") as slot:
        env = {
            **os.environ,
            "CHILD_DOCS_OUT": folder,
            "CHILD_DOCS_ROOT": str(ROOT),
            "PYTHONPATH": folder,
        }
        shutil.copy(Path(__file__).parent / "child_docs" / "sitecustomize.py", folder)
        workers = str(pytest_workers(os.cpu_count()))
        start = time.monotonic()
        done = subprocess.run(
            [sys.executable, "-m", "pytest", "-q", "-n", workers, *options.pytest_args],
            cwd=ROOT,
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            timeout=TIMEOUT,
            check=False,
        )
        output = done.stdout.decode("utf-8", errors="replace")
        tail = output.strip().splitlines()[-1]
        found = collect(Path(folder))
        clean = " passed" in tail and "failed" not in tail
        clean = clean and done.returncode in (0, 1) and only_marker_errors(output, tail)
        controlled = all(test in found[way] for way, test in CONTROLS.items())
        slot.mark(measured=controlled and clean, result=tail)
        print(output[-12000:])
        print(f"{time.monotonic() - start:.0f}초")
        for way, tests in found.items():
            unmarked = {t: r for t, r in tests.items() if not r["마커"]}
            print(f"{way}: 시험 {len(tests)}개, 그 가운데 마커 없는 것 {len(unmarked)}개")
            for test, record in unmarked.items():
                print("  ", test, json.dumps(record, ensure_ascii=False))
        if options.out:
            record = {"집계 줄": tail, **found}
            text = json.dumps(record, ensure_ascii=False, indent=1, sort_keys=True) + "\n"
            options.out.write_text(text, encoding="utf-8", newline="\n")
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(main())
