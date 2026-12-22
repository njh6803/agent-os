"""pre-commit 한 바퀴와 web verify 단계마다 걸린 시간을 같은 때의 부하와 함께 잰다
(harness 티켓 precommit-slow-run-breakdown, 대기열 docs-only-commit-precommit-slow-again).

왜. 문서만 바꾼 커밋의 한 바퀴가 600~1500초까지 걸린다는 회차가 서른여섯 번 쌓였는데, 그 회차
대부분은 같은 때 다른 세션이 PC 를 얼마나 쓰는지 재지 않았고 web verify 안쪽의 단계별 시간도 없었다.
이 프로브는 시간과 부하를 한 파일에 나란히 남긴다. 시간이 부하 때문인지, 검사가 늘어서인지는 같은
파일의 회차를 맞대어 가른다(해석의 갈래는 README).

모드(윈도 전용. 부하는 `GetSystemTimes`·`GlobalMemoryStatusEx`·`tasklist` 로 읽는다).
- `idle --seconds N`: 일을 하지 않고 부하만 N 초 남긴다. 다른 세션이 PC 를 얼마나 쓰는지의 바닥이다.
- `bench-control`: 부하 지표(고정 계산이 걸린 시간)가 실제 부하에서 오르는지 보는 양성 대조다.
  CPU 를 쉬지 않고 쓰는 파이썬 프로세스를 0, 4, 8, 16 개 띄우고 같은 지표를 잰다.
- `web`: web verify 의 일곱 단계를 `pnpm -C web run <단계>` 로 따로 돈다. `test` 단계는 같은
  명령에 리포터 둘(`default`, `json`)만 더해 파일마다 걸린 시간을 남긴다. 단계 하나가 실패해도
  다음 단계를 잰다.
- `parallel-ab`: 고른 Vitest 프로젝트를 직렬(`--no-file-parallelism`)과 병렬(설정 그대로)로 번갈아
  돈다. 2026-12-14 의 결과 파일은 파일 병렬을 열기 전(설정이 직렬, 병렬 쪽이 스위치)의 판이다.
- `max-workers`: 파일 병렬을 연 뒤(티켓 vitest-file-parallelism)의 `web/vitest.config.ts` 전체를
  `--maxWorkers` 값(기본 2,4,8,15)을 바꿔 값마다 `--rounds` 번 돈다. 표지는 파일 211개와 시험
  3985개, 실패 0, 직렬 묶음이 다른 파일과 겹치지 않음이다.
- `full`: `uv run python tools/run_checks.py` 한 바퀴. 러너가 찍는 `이름....Passed (N.Ns)` 줄을
  읽는다. `SKIP` 환경 변수를 그대로 넘긴다.

부하 표본. 5 초마다 CPU 사용률(시스템 전체)과 남은 메모리를, 15 초마다 고정 계산(`bench`)이 걸린
시간을, 30 초마다 python·node·claude 프로세스 수를 남긴다. `bench` 는 한 코어를 0.1~0.3 초 쓴다.

못 보는 것. 부하의 주인(어느 세션이 CPU 를 쓰는지). 표본이 5 초 간격이라 그보다 짧은 쏠림. 디스크
입출력 대기. `bench` 는 한 코어의 몫이라 코어를 여럿 쓰는 xdist 의 경합은 그대로 보이지 않는다.
느림 배율은 그 모드에서 본 가장 빠른 `bench` 에 대한 비율이라 PC 가 정말 쉬는 때의 값이 아닐 수
있다.
"""

from __future__ import annotations

import argparse
import ctypes
import json
import os
import re
import shutil
import statistics
import subprocess
import sys
import threading
import time
from collections.abc import Mapping
from ctypes import wintypes
from datetime import UTC, datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
sys.path.insert(0, str(ROOT))

from tools.probe_kit import LineReader, Rounds  # noqa: E402
from tools.run_checks import CHECKS  # noqa: E402

RESULTS = HERE / "results"
SAMPLE_SECONDS = 5.0
BENCH_SECONDS = 15.0
PROCESS_SECONDS = 30.0
STEP_TIMEOUT = 3600.0
WEB_STEPS = (
    "clean:judge-trees",
    "check:api-client",
    "lint",
    "format",
    "typecheck",
    "test",
    "check:tsconfig",
)
# 단계 이름 -> 출력에서 그 단계가 돌았다는 표지. 조용한 단계는 pnpm 이 찍는 명령 줄이다.
MARKERS = {
    "clean:judge-trees": r"\$ node tools/judge-trees\.ts",
    "check:api-client": r"\$ node tools/generate-api-client\.ts --check",
    "lint": r"\$ eslint --max-warnings 0",
    "format": r"All matched files use Prettier code style!",
    "typecheck": r"\$ tsc --noEmit && pnpm -r exec tsc --noEmit",
    "test": r"Tests\s+\d+ passed",
    "check:tsconfig": r"\$ node tools/check-tsconfig\.ts",
}
RUNNER_LINE = re.compile(
    r"^(?P<id>[\w:-]+)\.{2,}(?P<status>Passed|Failed|Skipped)(?: \((?P<s>[\d.]+)s\))?"
)
VITEST_DURATION = re.compile(r"Duration\s+(?P<total>[\d.]+m?s)\s*\((?P<parts>[^)]*)\)")


class FileTime(ctypes.Structure):
    _fields_ = [("low", wintypes.DWORD), ("high", wintypes.DWORD)]


class MemoryStatus(ctypes.Structure):
    _fields_ = [
        ("length", wintypes.DWORD),
        ("load", wintypes.DWORD),
        ("total_phys", ctypes.c_ulonglong),
        ("avail_phys", ctypes.c_ulonglong),
        ("total_page", ctypes.c_ulonglong),
        ("avail_page", ctypes.c_ulonglong),
        ("total_virtual", ctypes.c_ulonglong),
        ("avail_virtual", ctypes.c_ulonglong),
        ("avail_extended", ctypes.c_ulonglong),
    ]


def _ticks(value: FileTime) -> int:
    return (value.high << 32) | value.low


def cpu_ticks() -> tuple[int, int]:
    """(쉰 시간, 전체 시간). 커널 시간이 쉰 시간을 품으므로 전체는 커널과 사용자의 합이다."""
    idle, kernel, user = FileTime(), FileTime(), FileTime()
    kernel32 = ctypes.windll.kernel32
    kernel32.GetSystemTimes(ctypes.byref(idle), ctypes.byref(kernel), ctypes.byref(user))
    return _ticks(idle), _ticks(kernel) + _ticks(user)


def free_memory_gb() -> float:
    status = MemoryStatus()
    status.length = ctypes.sizeof(MemoryStatus)
    ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(status))
    return status.avail_phys / 2**30


def bench() -> float:
    """고정 계산 하나가 걸린 초. 한 코어를 쓴다. 부하가 높으면 늘어난다."""
    start = time.perf_counter()
    total = 0
    for index in range(2_000_000):
        total += index * index % 7
    if total < 0:
        raise AssertionError("도달하지 않는다")
    return time.perf_counter() - start


def process_counts() -> dict[str, int]:
    try:
        completed = subprocess.run(
            ["tasklist", "/FO", "CSV", "/NH"],
            capture_output=True,
            text=True,
            encoding="cp949",
            errors="replace",
            check=False,
            timeout=30,
        )
    except (OSError, subprocess.TimeoutExpired):
        return {}
    counts = {"python": 0, "node": 0, "claude": 0}
    for line in completed.stdout.splitlines():
        name = line.split('","')[0].strip('"').lower()
        for key in counts:
            if name == f"{key}.exe":
                counts[key] += 1
    return counts


class Sampler:
    """부하 표본을 모으는 스레드. `window` 로 시각 구간의 요약을 낸다."""

    def __init__(self) -> None:
        self.samples: list[dict[str, float]] = []
        self.benches: list[tuple[float, float]] = []
        self.procs: list[tuple[float, dict[str, int]]] = []
        self._stop = threading.Event()
        self._thread = threading.Thread(target=self._run, daemon=True)
        self.start_time = time.monotonic()

    def start(self) -> None:
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        self._thread.join(timeout=60)

    def _run(self) -> None:
        last_idle, last_total = cpu_ticks()
        next_bench = 0.0
        next_proc = 0.0
        while not self._stop.is_set():
            elapsed = time.monotonic() - self.start_time
            if elapsed >= next_bench:
                self.benches.append((elapsed, bench()))
                next_bench = elapsed + BENCH_SECONDS
            if elapsed >= next_proc:
                self.procs.append((elapsed, process_counts()))
                next_proc = elapsed + PROCESS_SECONDS
            self._stop.wait(SAMPLE_SECONDS)
            idle, total = cpu_ticks()
            span = total - last_total
            busy = 100.0 * (1 - (idle - last_idle) / span) if span > 0 else 0.0
            last_idle, last_total = idle, total
            self.samples.append(
                {
                    "t": time.monotonic() - self.start_time,
                    "cpu": busy,
                    "free_gb": free_memory_gb(),
                }
            )

    def window(self, begin: float, end: float) -> dict[str, float | int | None]:
        """상대 시각 [begin, end] 구간의 요약. 표본이 없으면 값이 None 이다."""
        picked = [s for s in self.samples if begin <= s["t"] <= end]
        benches = [b for t, b in self.benches if begin <= t <= end]
        procs = [p for t, p in self.procs if begin <= t <= end]
        cpu = sorted(s["cpu"] for s in picked)
        floor = min((b for _, b in self.benches), default=None)
        median_bench = statistics.median(benches) if benches else None
        return {
            "samples": len(picked),
            "cpu_mean": round(statistics.fmean(cpu), 1) if cpu else None,
            "cpu_p90": round(cpu[int(0.9 * (len(cpu) - 1))], 1) if cpu else None,
            "free_gb_min": round(min(s["free_gb"] for s in picked), 2) if picked else None,
            "bench_median_s": round(median_bench, 3) if median_bench is not None else None,
            "bench_runs": len(benches),
            "slow_factor": round(median_bench / floor, 2) if median_bench and floor else None,
            "procs_python_max": max((p.get("python", 0) for p in procs), default=None),
            "procs_node_max": max((p.get("node", 0) for p in procs), default=None),
            "procs_claude_max": max((p.get("claude", 0) for p in procs), default=None),
        }


def kill_tree(process: subprocess.Popen[str]) -> None:
    subprocess.run(
        ["taskkill", "/F", "/T", "/PID", str(process.pid)],
        capture_output=True,
        check=False,
        timeout=60,
    )
    process.kill()


def run_command(
    command: list[str], env: dict[str, str] | None = None, cwd: Path = ROOT
) -> tuple[int | None, str, float]:
    """명령 하나를 돌려 (종료 코드, 출력, 걸린 초) 를 낸다. 제한 시간을 넘기면 종료 코드가 None
    이다."""
    start = time.monotonic()
    process = subprocess.Popen(
        command,
        cwd=cwd,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
    )
    assert process.stdout is not None
    reader = LineReader(process.stdout)
    lines: list[str] = []
    deadline = start + STEP_TIMEOUT
    code: int | None = None
    while True:
        line = reader.readline(1.0)
        if line is not None:
            lines.append(line)
        elif reader.ended:
            code = process.wait(timeout=120)
            break
        if time.monotonic() > deadline:
            kill_tree(process)
            break
    lines.extend(reader.drain(10.0))
    return code, "".join(lines), time.monotonic() - start


def stamp() -> str:
    return datetime.now(UTC).strftime("%Y%m%d-%H%M%S")


def write_json(path: Path, row: Mapping[str, object]) -> None:
    with path.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(row, ensure_ascii=False) + "\n")


def mode_idle(seconds: float) -> int:
    rounds = Rounds()
    out = RESULTS / f"idle_{stamp()}.jsonl"
    with rounds.round("idle") as current:
        sampler = Sampler()
        sampler.start()
        time.sleep(seconds)
        sampler.stop()
        summary = sampler.window(0, seconds + 1)
        write_json(out, {"mode": "idle", "seconds": seconds, **summary})
        print(json.dumps(summary, ensure_ascii=False))
        # 5초 간격이면 seconds/5 개가 기대치다. 그 절반에 못 미치면 표본기가 굶은 것이라 측정으로
        # 세지 않는다.
        current.mark(
            measured=(summary["samples"] or 0) >= seconds / SAMPLE_SECONDS / 2, result="표본"
        )
    print(rounds.summary())
    return rounds.exit_code()


def mode_wait_quiet(max_minutes: float) -> int:
    """PC 가 조용해질 때까지(최근 30초의 CPU 평균이 40% 아래이고 남은 메모리가 8GB 위) 기다린다.
    조용한지는 관찰이라 어느 쪽이든 결과다. 표본이 있는 구간을 하나라도 봤으면 0 으로, 표본이 하나도
    없었으면 측정 아님으로 세어 1 로 끝난다. 기다린 동안의 구간과 마지막 판정 줄(`quiet`)이 파일로
    남는다."""
    rounds = Rounds()
    out = RESULTS / f"wait_quiet_{stamp()}.jsonl"
    with rounds.round("wait-quiet") as current:
        sampler = Sampler()
        sampler.start()
        deadline = time.monotonic() + max_minutes * 60
        quiet = False
        windows_with_samples = 0
        while time.monotonic() < deadline:
            time.sleep(SAMPLE_SECONDS * 6)
            now = time.monotonic() - sampler.start_time
            recent = sampler.window(now - 30, now)
            write_json(out, {"mode": "wait-quiet", "at_s": round(now), **recent})
            cpu, free = recent["cpu_mean"], recent["free_gb_min"]
            if cpu is not None:
                windows_with_samples += 1
            if cpu is not None and free is not None and cpu < 40 and free > 8:
                quiet = True
                break
        sampler.stop()
        write_json(
            out,
            {"mode": "wait-quiet", "quiet": quiet, "windows_with_samples": windows_with_samples},
        )
        print("조용하다" if quiet else "시간 안에 조용해지지 않았다")
        current.mark(
            measured=windows_with_samples > 0, result="조용하다" if quiet else "조용하지 않다"
        )
    print(rounds.summary())
    return rounds.exit_code()


def mode_bench_control() -> int:
    """고정 계산이 CPU 를 쉬지 않고 쓰는 프로세스 수에 따라 느려지는지(양성 대조)."""
    rounds = Rounds()
    out = RESULTS / f"bench_control_{stamp()}.jsonl"
    burner = "while True: pass"
    for count in (0, 4, 8, 16):
        with rounds.round(f"burners={count}") as current:
            procs = [subprocess.Popen([sys.executable, "-c", burner]) for _ in range(count)]
            try:
                time.sleep(2)
                values = [bench() for _ in range(5)]
                # 표지: 계산하는 동안 부하 프로세스가 모두 살아 있었다(하나라도 죽었으면 그 부하는
                # 걸리지 않았다).
                alive = all(proc.poll() is None for proc in procs)
            finally:
                for proc in procs:
                    proc.kill()
                    proc.wait(timeout=30)
            row = {
                "mode": "bench-control",
                "burners": count,
                "bench_median_s": round(statistics.median(values), 3),
                "bench_all_s": [round(v, 3) for v in values],
            }
            write_json(out, row)
            print(json.dumps(row, ensure_ascii=False), flush=True)
            current.mark(measured=alive and len(values) == 5, result=f"burners={count}")
    print(rounds.summary())
    return rounds.exit_code()


def summarize_vitest(path: Path) -> dict[str, object]:
    """vitest json 리포터의 파일마다 걸린 시간을 모은다."""
    data = json.loads(path.read_text(encoding="utf-8"))
    files: list[tuple[float, str, int]] = []
    for result in data.get("testResults", []):
        seconds = (result["endTime"] - result["startTime"]) / 1000
        name = result["name"].replace("\\", "/")
        files.append((seconds, name.split("/web/", 1)[-1], len(result.get("assertionResults", []))))
    files.sort(reverse=True)
    groups: dict[str, float] = {}
    for seconds, name, _ in files:
        key = "/".join(name.split("/")[:2])
        groups[key] = groups.get(key, 0.0) + seconds
    return {
        "files": len(files),
        "tests": data.get("numTotalTests"),
        "files_seconds_sum": round(sum(f[0] for f in files), 1),
        "top_files": [[round(s, 1), n, t] for s, n, t in files[:15]],
        "by_dir": {k: round(v, 1) for k, v in sorted(groups.items(), key=lambda i: -i[1])},
    }


def mode_web(root: Path, steps: tuple[str, ...], label: str) -> int:
    """`root` 의 web verify 단계를 `steps` 만큼 돈다. `label` 은 결과 파일 이름과 행에 남아, 옛
    커밋을 꺼낸 폴더에서 돈 회차와 지금 저장소의 회차를 가른다."""
    pnpm = shutil.which("pnpm")
    rounds = Rounds()
    stem = f"web_{label}_{stamp()}"
    out = RESULTS / f"{stem}.jsonl"
    raw = RESULTS / f"{stem}_output.txt"
    json_report = RESULTS / f"{stem}_vitest.json"
    sampler = Sampler()
    sampler.start()
    total = 0.0
    for step in steps:
        with rounds.round(step) as current:
            if pnpm is None:
                raise RuntimeError("pnpm 을 찾지 못했다")
            command = [pnpm, "-C", "web", "run", step]
            if step == "test":
                command += [
                    "--reporter=default",
                    "--reporter=json",
                    f"--outputFile.json={json_report}",
                ]
            begin = time.monotonic() - sampler.start_time
            code, output, seconds = run_command(command, cwd=root)
            end = time.monotonic() - sampler.start_time
            total += seconds
            marked = re.search(MARKERS[step], output) is not None
            load = sampler.window(begin, end)
            row: dict[str, object] = {
                "mode": "web",
                "label": label,
                "root": str(root),
                "step": step,
                "seconds": round(seconds, 1),
                "returncode": code,
                "marked": marked,
                "load": load,
            }
            duration = VITEST_DURATION.search(output)
            if step == "test" and duration:
                row["vitest_duration"] = duration.group(0)
            if step == "test" and json_report.exists():
                row["vitest"] = summarize_vitest(json_report)
            write_json(out, row)
            with raw.open("a", encoding="utf-8") as handle:
                handle.write(f"===== {step} =====\n{output}\n")
            print(
                json.dumps({k: row[k] for k in ("step", "seconds", "returncode", "marked")}),
                flush=True,
            )
            # 첫 판은 표본 둘 이상만 측정으로 셌고, 10초 안팎의 단계 셋(청소, 클라이언트 확인,
            # tsconfig 검사)이 표본이 없어 측정 아님으로 나왔다. 단계 시간은 그 단계가 돌았다는
            # 표지와 종료 코드만으로 서므로, 15초 아래의 단계는 표본 없이도 측정으로 센다. 그
            # 단계의 부하는 한 바퀴 전체의 요약(합계 행)으로 읽는다.
            enough = (load["samples"] or 0) >= 2 or seconds < 15
            current.mark(
                measured=code == 0 and marked and enough,
                result="단계 시간과 부하",
            )
    sampler.stop()
    write_json(
        out,
        {"mode": "web", "step": "합계", "seconds": round(total, 1), "load": sampler.window(0, 1e9)},
    )
    print(f"합계 {total:.1f}초")
    print(rounds.summary())
    return rounds.exit_code()


def max_concurrency(path: Path) -> int:
    """vitest json 리포트에서 파일이 동시에 도는 가장 많은 수. 파일 시작과 끝 시각을 훑어 센다."""
    data = json.loads(path.read_text(encoding="utf-8"))
    events: list[tuple[float, int]] = []
    for result in data.get("testResults", []):
        events.append((result["startTime"], 1))
        events.append((result["endTime"], -1))
    events.sort()
    running = 0
    peak = 0
    for _, delta in events:
        running += delta
        peak = max(peak, running)
    return peak


def mode_parallel_ab(projects: tuple[str, ...], pairs: int) -> int:
    """고른 vitest 프로젝트를 직렬(`--no-file-parallelism`)과 병렬(설정 그대로)로 번갈아 `pairs` 번
    돈다.

    파일 병렬을 열기 전(`web/vitest.config.ts` 가 `fileParallelism: false` 였을 때)에는 직렬이 설정
    그대로였고 병렬이 `--file-parallelism` 스위치였다. 2026-12-14 의 결과 파일(`parallel_ab_*`)은 그
    판의 것이다. 설정이 바뀐 뒤로 그 판을 그대로 돌리면 직렬 쪽도 병렬로 돌아 표지가 빨개지므로
    직렬에 스위치를 준다.

    표지: 종료 코드 0, 실패한 시험 0, 직렬은 동시에 도는 파일이 1개, 병렬은 2개 이상이다."""
    pnpm = shutil.which("pnpm")
    rounds = Rounds()
    stem = f"parallel_ab_{stamp()}"
    out = RESULTS / f"{stem}.jsonl"
    sampler = Sampler()
    sampler.start()
    for index in range(pairs):
        for variant in ("serial", "parallel"):
            with rounds.round(f"{variant}-{index}") as current:
                if pnpm is None:
                    raise RuntimeError("pnpm 을 찾지 못했다")
                report = RESULTS / f"{stem}_{variant}{index}.json"
                command = [pnpm, "-C", "web", "exec", "vitest", "run"]
                command += [f"--project={name}" for name in projects]
                command += ["--reporter=json", f"--outputFile={report}"]
                if variant == "serial":
                    command.append("--no-file-parallelism")
                begin = time.monotonic() - sampler.start_time
                code, _, seconds = run_command(command)
                end = time.monotonic() - sampler.start_time
                data = json.loads(report.read_text(encoding="utf-8")) if report.exists() else {}
                peak = max_concurrency(report) if report.exists() else 0
                row = {
                    "mode": "parallel-ab",
                    "variant": variant,
                    "index": index,
                    "projects": list(projects),
                    "seconds": round(seconds, 1),
                    "returncode": code,
                    "tests": data.get("numTotalTests"),
                    "failed": data.get("numFailedTests"),
                    "max_concurrent_files": peak,
                    "load": sampler.window(begin, end),
                }
                write_json(out, row)
                print(
                    json.dumps({k: row[k] for k in ("variant", "seconds", "max_concurrent_files")})
                )
                expected_peak = peak >= 2 if variant == "parallel" else peak == 1
                current.mark(
                    measured=code == 0 and data.get("numFailedTests") == 0 and expected_peak,
                    result=variant,
                )
    sampler.stop()
    print(rounds.summary())
    return rounds.exit_code()


SERIAL_FILES = (
    "eslint.config.test.ts",
    "tools/judge-trees.test.ts",
    "tools/check-tsconfig.test.ts",
)
EXPECTED_FILES = 211
EXPECTED_TESTS = 3985
# 3985 개 가운데 건너뛴 시험이 하나다(Windows 에서 POSIX 만 도는 시험). `numTotalTests` 는 건너뛴
# 시험도 센다. 이 수만 보면 링크 만들기 권한이 없는 PC 에서 시험 일곱이 더 건너뛰어져도 표지가 선다.
EXPECTED_PASSED = 3984


def serial_ran_last(path: Path) -> bool:
    """vitest json 리포트에서 직렬 묶음 파일(`web/vitest.config.ts` 의 `SERIAL`) 셋이 모두 리포트에
    있고, 그 시작이 다른 모든 파일의 끝보다 늦고, 셋이 서로 겹치지 않았는지.

    리포트의 시각은 시험 본문이 시작해 끝난 시각이다. 파일 모듈을 불러오고 시험을 모으는 시간은
    들지 않아, 이 표지는 시험 본문이 겹치지 않았다는 보조 근거다. 직렬 보장 자체는 Vitest
    소스(프로젝트의 `fileParallelism: false` 는 그 프로젝트의 `maxWorkers` 를 1 로 하고 `groupOrder`
    는 묶음을 차례로 기다린다)를 읽어 선다(코드 읽기). 첫 판의 `serial_overlaps` 는 "직렬 파일이
    리포트에 없다"와 "직렬 파일이 맨 앞에서 돌았다"에도 0 이어서 이 판으로 바꿨다."""
    data = json.loads(path.read_text(encoding="utf-8"))
    spans = [
        (result["name"].replace("\\", "/"), result["startTime"], result["endTime"])
        for result in data.get("testResults", [])
    ]
    serial = sorted((begin, end) for name, begin, end in spans if name.endswith(SERIAL_FILES))
    others = [end for name, _, end in spans if not name.endswith(SERIAL_FILES)]
    if len(serial) != len(SERIAL_FILES) or not others:
        return False
    after_others = serial[0][0] >= max(others)
    apart = all(serial[i][1] <= serial[i + 1][0] for i in range(len(serial) - 1))
    return after_others and apart


def mode_max_workers(values: tuple[int, ...], rounds_count: int) -> int:
    """`web/vitest.config.ts` 그대로(전체 211개 파일) `--maxWorkers` 값만 바꿔 번갈아 돈다. 회차마다
    값의 차례를 뒤집어 부하의 흐름이 한 값에 몰리지 않게 한다.

    표지: 종료 코드 0, 실패한 시험 0, 파일 211개와 시험 3985개 가운데 통과 3984개(건너뛴 것이
    하나를 넘지 않았다),
    직렬 묶음 셋이 리포트에 있고 다른 모든 파일이 끝난 뒤 서로 겹치지 않고
    돌았다(`serial_ran_last`). 211과 3985는 2026-12-14의 값이다. 시험이 늘면 상수(`EXPECTED_*`)와
    `SERIAL_FILES`를 `web/vitest.config.ts` 의 `SERIAL` 과 같이 맞춘다. 아니면 모든 회차가 측정
    아님으로 센다."""
    pnpm = shutil.which("pnpm")
    rounds = Rounds()
    stem = f"max_workers_{stamp()}"
    out = RESULTS / f"{stem}.jsonl"
    sampler = Sampler()
    sampler.start()
    for index in range(rounds_count):
        order = values if index % 2 == 0 else tuple(reversed(values))
        for value in order:
            with rounds.round(f"workers={value}-{index}") as current:
                if pnpm is None:
                    raise RuntimeError("pnpm 을 찾지 못했다")
                report = RESULTS / f"{stem}_w{value}_{index}.json"
                command = [pnpm, "-C", "web", "exec", "vitest", "run", f"--maxWorkers={value}"]
                command += ["--reporter=json", f"--outputFile={report}"]
                begin = time.monotonic() - sampler.start_time
                code, _, seconds = run_command(command)
                end = time.monotonic() - sampler.start_time
                data = json.loads(report.read_text(encoding="utf-8")) if report.exists() else {}
                serial_last = serial_ran_last(report) if report.exists() else False
                files = len(data.get("testResults", []))
                row = {
                    "mode": "max-workers",
                    "max_workers": value,
                    "index": index,
                    "seconds": round(seconds, 1),
                    "returncode": code,
                    "files": files,
                    "tests": data.get("numTotalTests"),
                    "failed": data.get("numFailedTests"),
                    "passed": data.get("numPassedTests"),
                    "serial_ran_last": serial_last,
                    "load": sampler.window(begin, end),
                }
                write_json(out, row)
                print(
                    json.dumps(
                        {k: row[k] for k in ("max_workers", "seconds", "failed", "serial_ran_last")}
                    ),
                    flush=True,
                )
                report.unlink(missing_ok=True)
                current.mark(
                    measured=code == 0
                    and data.get("numFailedTests") == 0
                    and files == EXPECTED_FILES
                    and data.get("numTotalTests") == EXPECTED_TESTS
                    and data.get("numPassedTests") == EXPECTED_PASSED
                    and serial_last,
                    result=f"workers={value}",
                )
    sampler.stop()
    print(rounds.summary())
    return rounds.exit_code()


def mode_full() -> int:
    rounds = Rounds()
    stem = f"full_{stamp()}"
    out = RESULTS / f"{stem}.jsonl"
    raw = RESULTS / f"{stem}_output.txt"
    sampler = Sampler()
    sampler.start()
    with rounds.round("full") as current:
        begin = time.monotonic() - sampler.start_time
        code, output, seconds = run_command(
            ["uv", "run", "python", "tools/run_checks.py"], dict(os.environ)
        )
        end = time.monotonic() - sampler.start_time
        raw.write_text(output, encoding="utf-8")
        found: dict[str, dict[str, object]] = {}
        for line in output.splitlines():
            matched = RUNNER_LINE.match(line)
            if matched:
                found[matched["id"]] = {"status": matched["status"], "seconds": matched["s"]}
        expected = {check.id for check in CHECKS}
        row = {
            "mode": "full",
            "seconds": round(seconds, 1),
            "returncode": code,
            "checks": found,
            "missing": sorted(expected - set(found)),
            "load": sampler.window(begin, end),
        }
        write_json(out, row)
        print(json.dumps(row, ensure_ascii=False), flush=True)
        statuses = {str(value["status"]) for value in found.values()}
        current.mark(
            measured=code == 0 and not row["missing"] and statuses <= {"Passed", "Skipped"},
            result="한 바퀴",
        )
    sampler.stop()
    print(rounds.summary())
    return rounds.exit_code()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "mode",
        choices=(
            "idle",
            "wait-quiet",
            "bench-control",
            "web",
            "parallel-ab",
            "max-workers",
            "full",
        ),
    )
    parser.add_argument("--values", default="2,4,8,15", help="max-workers 의 값(쉼표)")
    parser.add_argument("--rounds", type=int, default=2, help="max-workers 의 값마다 도는 회차 수")
    parser.add_argument("--projects", default="pages", help="parallel-ab 의 vitest 프로젝트(쉼표)")
    parser.add_argument("--pairs", type=int, default=2, help="parallel-ab 의 직렬·병렬 쌍 수")
    parser.add_argument("--seconds", type=float, default=60.0)
    parser.add_argument("--max-minutes", type=float, default=30.0)
    parser.add_argument("--root", type=Path, default=ROOT, help="web 모드가 돌 저장소 폴더")
    parser.add_argument("--steps", default=",".join(WEB_STEPS), help="web 모드의 단계(쉼표)")
    parser.add_argument("--label", default="now", help="web 모드의 결과 이름표")
    args = parser.parse_args()
    RESULTS.mkdir(exist_ok=True)
    if args.mode == "idle":
        return mode_idle(args.seconds)
    if args.mode == "wait-quiet":
        return mode_wait_quiet(args.max_minutes)
    if args.mode == "bench-control":
        return mode_bench_control()
    if args.mode == "web":
        steps = tuple(part for part in args.steps.split(",") if part)
        return mode_web(args.root, steps, args.label)
    if args.mode == "parallel-ab":
        names = tuple(part for part in args.projects.split(",") if part)
        return mode_parallel_ab(names, args.pairs)
    if args.mode == "max-workers":
        numbers = tuple(int(part) for part in args.values.split(",") if part)
        return mode_max_workers(numbers, args.rounds)
    return mode_full()


if __name__ == "__main__":
    sys.exit(main())
