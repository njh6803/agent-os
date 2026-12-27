"""어느 시험이 이 저장소의 문서를 여는지 추적한다(harness 티켓 docs-only-commit-light-checks).

문서만 바꾼 커밋에서 남길 시험을 고르는 근거다. 고른 시험 파일을 묶음마다 pytest 한 프로세스로
돌리며, 파이썬의 감사 훅(`sys.addaudithook`)으로 시험마다 연 문서 경로와 띄운 자식 프로세스를
적는다. 문서는 `docs/`, `.scratch/`, 루트의 `*.md` 다.

사용: uv run python .scratch/harness/probes/docs_only_commit/trace_docs_reads.py [--out 결과.json]

회차는 묶음 하나다. 묶음마다 양성 대조(문서를 여는 것을 코드로 아는 시험, `CONTROL`)를 함께 돌리고,
그 시험이 일지 폴더를 연 것으로 잡히고 pytest 의 집계 줄에 실패가 없을 때만 측정으로 센다. 측정이
아닌 묶음의 기록은 결과에 넣지 않는다.

못 보는 것: 자식 프로세스가 여는 파일은 이 훅에 오지 않는다. 그래서 작업 폴더가 이 저장소인 자식을
띄운 시험을 `child` 로 따로 센다. 그 시험이 문서를 읽었는지는 가르지 못한다. 돌리지 않은 시험은
보지 못해, 센 수는 하한이다. `GROUPS` 밖의 시험 파일과, "긴 파일" 묶음의 여섯 파일에서 이름에
`이_저장소` 가 없는 시험이 그렇다. 여럿이 함께 쓰는 픽스처나 캐시가 연 문서는 먼저 돈 시험에만
달리고, 시험 파일을 모을 때 연 문서는 화면에만 찍고 결과 파일에는 남기지 않는다.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
import time
from collections import defaultdict
from collections.abc import Generator
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[4]
OUT_ENV = "TRACE_DOCS_OUT"
CONTROL = "tests/test_journal_names.py::test_이_저장소의_일지_이름은_규칙을_지킨다"
TIMEOUT = 1800
GROUPS: dict[str, tuple[str, ...]] = {
    "루트": (
        *("tests/test_harness_ticket_names.py", "tests/test_journal_names.py"),
        *("tests/test_plan_status.py", "tests/test_retro_queue_names.py"),
        *("tests/test_repo_version.py", "tests/test_screen_text.py", "tests/test_permissions.py"),
        *("tests/test_plugins_boundary.py", "tests/test_widget_admin_workspace.py"),
        *("tests/test_postgres_image_pin.py", "tests/test_postgres_migration_shape.py"),
    ),
    "검사": ("tests/tools/test_base_rule.py", "tests/tools/test_check_*.py"),
    "도구": (
        *("tests/tools/test_deploy_guide.py", "tests/tools/test_plan_table.py"),
        *("tests/tools/test_queue_open_rows.py", "tests/tools/test_release*.py"),
        *("tests/tools/test_rewrap_comments.py", "tests/tools/test_run_checks.py"),
        *("tests/tools/test_rerun_checks.py", "tests/tools/test_rerun_cost.py"),
        *("tests/tools/test_rerun_files.py", "tests/tools/test_rerun_judge.py"),
        *("tests/tools/test_rerun_prereg.py", "tests/tools/test_rerun_select.py"),
    ),
    # 오래 도는 파일이라 이름으로 저장소를 본다고 밝힌 시험만 고른다. 대조의 이름에도 그 글자가 있다
    "긴 파일": (
        *("-k", "이_저장소"),
        *("tests/tools/test_mutate.py", "tests/tools/test_canary.py"),
        *("tests/tools/test_open_session.py", "tests/tools/test_run_hooks.py"),
        *("tests/tools/test_hook_report.py", "tests/tools/test_launch_hook.py"),
    ),
}

_current = ""
_docs: dict[str, set[str]] = defaultdict(set)
_child: dict[str, set[str]] = defaultdict(set)
_seconds: dict[str, float] = {}


def doc_path(raw: object) -> str | None:
    """이 저장소의 문서면 저장소 기준 경로, 아니면 None."""
    if not isinstance(raw, str | bytes | os.PathLike):
        return None
    text = os.path.normpath(os.path.join(os.getcwd(), os.fsdecode(raw)))
    if not text.lower().startswith(str(ROOT).lower() + os.sep):
        return None
    relative = text[len(str(ROOT)) + 1 :].replace(os.sep, "/")
    is_doc = relative.split("/")[0] in ("docs", ".scratch")
    return relative if is_doc or re.fullmatch(r"[^/]+\.md", relative) else None


def _audit(event: str, args: tuple[object, ...]) -> None:
    if event in ("open", "os.listdir", "os.scandir") and args:
        found = doc_path(args[0])
        if found is not None:
            _docs[_current].add(found)
    elif event == "subprocess.Popen":
        cwd = args[2] or os.getcwd()
        if isinstance(cwd, str | os.PathLike) and Path(cwd).resolve() == ROOT:
            _child[_current].add(str(args[1])[:120])


def pytest_configure() -> None:
    if OUT_ENV in os.environ:
        sys.addaudithook(_audit)


def pytest_collectstart(collector: pytest.Collector) -> None:
    global _current
    _current = f"수집 {collector.nodeid}"


@pytest.hookimpl(wrapper=True)
def pytest_runtest_protocol(item: pytest.Item) -> Generator[None, object, object]:
    global _current
    _current, started = item.nodeid, time.perf_counter()
    result = yield
    _seconds[item.nodeid] = time.perf_counter() - started
    _current = ""
    return result


def pytest_unconfigure() -> None:
    if OUT_ENV not in os.environ:
        return
    record = {
        "docs": {name: sorted(paths) for name, paths in _docs.items()},
        "child": {name: sorted(paths) for name, paths in _child.items()},
        "seconds": _seconds,
    }
    Path(os.environ[OUT_ENV]).write_text(json.dumps(record, ensure_ascii=False), encoding="utf-8")


def run_group(name: str, args: tuple[str, ...], folder: Path) -> tuple[str, dict[str, object]]:
    """묶음 하나를 돌려 pytest 의 마지막 줄과 기록을 돌려준다."""
    out = folder / f"{name}.json"
    expanded: list[str] = []
    for arg in args:
        found = sorted(ROOT.glob(arg)) if "*" in arg else []
        expanded += [path.relative_to(ROOT).as_posix() for path in found] or [arg]
    env = {**os.environ, OUT_ENV: str(out), "PYTHONPATH": str(Path(__file__).parent)}
    command = [sys.executable, "-m", "pytest", "-q", "-p", "trace_docs_reads"]
    done = subprocess.run(
        [*command, *expanded, CONTROL],
        cwd=ROOT,
        env=env,
        capture_output=True,
        timeout=TIMEOUT,
        check=False,
    )
    lines = done.stdout.decode("utf-8", errors="replace").strip().splitlines()
    return (lines[-1] if lines else ""), json.loads(out.read_text(encoding="utf-8"))


def compact(merged: dict[str, dict[str, object]]) -> str:
    """시험마다 연 문서의 수와 첫 경로, 걸린 초만 남긴 JSON. 경로를 모두 적으면 1MB 를 넘는다."""
    readers: dict[str, object] = {}
    for name, paths in merged["docs"].items():
        if name and not name.startswith("수집") and isinstance(paths, list):
            seconds = merged["seconds"].get(name, 0.0)
            is_md = any(path.endswith(".md") or (ROOT / path).is_dir() for path in paths)
            readers[name] = {
                "문서 수": len(paths),
                "첫 경로": paths[0],
                "md 나 폴더를 열었다": is_md,
                "초": round(seconds, 1) if isinstance(seconds, float) else 0.0,
            }
    children = sorted(name for name in merged["child"] if name and name not in readers)
    record = {"문서를 연 시험": readers, "저장소에서 자식만 띄운 시험": children}
    return json.dumps(record, ensure_ascii=False, indent=1, sort_keys=True) + "\n"


def main() -> int:
    sys.path.insert(0, str(ROOT))
    from tools.probe_kit import Rounds

    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path)
    options = parser.parse_args()
    rounds = Rounds()
    merged: dict[str, dict[str, object]] = {"docs": {}, "child": {}, "seconds": {}}
    with tempfile.TemporaryDirectory() as folder, ThreadPoolExecutor(len(GROUPS)) as pool:
        jobs = {
            name: pool.submit(run_group, name, args, Path(folder)) for name, args in GROUPS.items()
        }
        for name, job in jobs.items():
            with rounds.round(name) as slot:
                tail, record = job.result()
                docs = record["docs"]
                seen = isinstance(docs, dict) and "docs/journal" in docs.get(CONTROL, [])
                clean = " passed" in tail and "failed" not in tail and "error" not in tail
                slot.mark(measured=seen and clean, result="잡힘" if seen and clean else tail)
                print(f"{name}: {tail}")
                if not (seen and clean):
                    continue
                for key, part in record.items():
                    if isinstance(part, dict):
                        merged[key].update(part)
    readers = {name for name in merged["docs"] if name and not name.startswith("수집")}
    children = {name for name in merged["child"] if name and not name.startswith("수집")} - readers
    seconds = merged["seconds"]
    total = sum(value for name, value in seconds.items() if name in readers)
    print(rounds.summary())
    print(f"돌린 시험 {len(seconds)}개, 문서를 연 시험 {len(readers)}개, 합 {total:.1f}초")
    print(f"문서를 연 시험 파일 {len({name.split('::')[0] for name in readers})}개")
    print(f"문서를 연 것은 안 보이고 저장소에서 자식을 띄운 시험 {len(children)}개")
    collected = sorted(name for name in merged["docs"] if name.startswith("수집"))
    print(f"수집 때 문서를 연 자리: {collected}")
    if options.out:
        options.out.write_text(compact(merged), encoding="utf-8", newline="\n")
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(main())
