"""백업 예약의 다음 실행 시각을 낼 cron 라이브러리 후보(cronsim, croniter)를 잰다.

명세 `.scratch/ops-backup-upgrade/spec.md` 의 "예약과 cron" 이 근거로 든다. 저장소의
`pyproject.toml` 과 `uv.lock` 은 건드리지 않는다. 후보마다 임시 폴더에 `uv venv` 로 가상환경을
만들어 고정한 판을 설치한다.

잰다(회차마다 표지를 보고 `tools/probe_kit.py` 의 `Rounds` 로 센다).
1. PyPI JSON(`https://pypi.org/pypi/<이름>/json`)의 원문을 받아 최신 판, 의존성, 라이선스, 최신 판을
   올린 시각, 분류자의 개발 상태와 `Typing :: Typed`. 표지: 받은 JSON 의 `info.name` 이 요청한
   이름이고 최신 판의 파일이 `releases` 에 있다.
2. GitHub REST(`https://api.github.com/repos/<주인>/<이름>`)의 원문에서 보관(`archived`)과
   이관(요청한 이름과 돌아온 `full_name` 이 다르다). 표지: 돌아온 JSON 에 `full_name` 이 있다.
3. 설치한 배포판이 `py.typed` 를 싣는지. 표지: 설치된 판이 고정한 판이고 그 배포판의 파일 목록에
   `__init__.py` 가 있다(목록을 읽지 못해 `py.typed` 가 없다고 읽는 것을 가른다).
4. 소비 지점(`consumer_<이름>.py`)이 저장소의 pyright(strict, `uv run pyright`)를 우회 없이
   지나는지. pyright 는 점 폴더(`.scratch`) 아래 파일을 분석하지 않고 "0 errors" 를
   내므로(`docs/constitution/operations.md` 환경 규약 상세) 점 없는 임시 폴더로 옮겨 그 파일만 주고,
   임시 가상환경은 `--venvpath` 로 넘긴다.
   표지: 같은 환경에서 대조 파일이 strict 의 규칙(`reportMissingParameterType`)과, 라이브러리의 형식
   이름이 든 대입 오류를 함께 낸다(라이브러리를 찾지 못해 형식이 Unknown 이라 조용한 것을 가른다).
   그리고 소비 지점의 `summary.filesAnalyzed` 가 1 이다. 이어 `reveal_type` 으로 소비 지점이 부르는
   메서드의 형식을 찍어 그 형식이 스텁(Overload)에서 오는지 본다. 표지: `Type of` 정보 줄. croniter
   는 `types-croniter` 를 더 깐 뒤 셋을 한 번 더 잰다.
5. 동작. `run_cases.py` 가 소비 지점으로 사례를 돌린다. 표지: 그 사례의 줄이 받은 표현식과 시작
   시각의 UTC 차이를 되돌린다(시간대를 실제로 붙여 그 입력으로 돌았다). 서머타임 사례는 시작 시각과
   마지막 결과의 UTC 차이가 달라야(창 안에서 전환이 났다) 측정이다.
6. 시간대 자료. tzdata 를 깔지 않은 빈 가상환경과 serve 이미지의
   바탕(`deploy/images/serve.Dockerfile` 의 `PYTHON_IMAGE`, 네트워크 없이)에서
   `ZoneInfo("Asia/Seoul")` 이 읽히는지. 표지: 그 파이썬이 찍은 `zone:`·`error:` 줄.

다시 돌기: 저장소 루트에서 `uv run python .scratch/ops-backup-upgrade/probes/cron_library/probe.py`.
네트워크 (pypi.org, files.pythonhosted.org, api.github.com)와 uv, Docker 데몬과 로컬의 serve 바탕
이미지가 있어야 한다. `--keep` 이면 임시 폴더(받은 원문 JSON 이 `raw/` 에 있다)를 지우지 않고 경로를
찍는다.

못 보는 것.
- GitHub 의 옛 주소(`OLD_HOMES`)는 기억으로 적은 것이다. 이 프로브는 그 주소가 지금 어디로 가는지만
  본다.
- 비인증 GitHub REST 는 시간당 60번이라, 넘으면 그 회차가 측정 아님이 된다.
- 사례 밖의 문법(`L`, `#`, 이름 요일, 해시 `H`)과 성능은 재지 않는다.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
from dataclasses import dataclass
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))

from tools.probe_kit import Rounds  # noqa: E402

# serve 이미지의 바탕. `deploy/images/serve.Dockerfile` 의 `PYTHON_IMAGE` 와 같은 digest 다.
SERVE_BASE = "python@sha256:5e2bdb1b0d542d5039cffb8181c65930093949194a65c365dfb1b0fe13a4fa5b"
TZDATA = "tzdata==2026.6"
TIMEOUT = 300


@dataclass(frozen=True)
class Candidate:
    name: str
    version: str
    type_name: str
    method: str
    stubs: str | None = None


CANDIDATES = (
    Candidate("cronsim", "2.9", "CronSim", "__next__"),
    Candidate("croniter", "7.0.0", "croniter", "get_next", stubs="types-croniter==6.2.4.20261122"),
)
# 이관 전의 집으로 기억하는 주소. 이 프로브는 그 주소가 지금 어디로 가는지를 본다.
OLD_HOMES = {"croniter": "kiorky/croniter"}

CONTROL = """from datetime import datetime

from {module} import {type_name}


def untyped(value):
    return value


wrong: int = {type_name}("* * * * *", datetime(2026, 1, 1))
"""

# 소비 지점이 부르는 메서드의 형식을 pyright 가 어디서 얻는지. croniter 는 py.typed 가 없고 그
# 메서드 소스에 주석이 없는데, pyright 가 Overload 를 보였다(손으로 봤다). Overload 면 스텁(pyright
# 에 든 typeshed 나 깐 types-croniter)에서 온 것이다.
REVEAL = """from datetime import datetime

from {module} import {type_name}

reveal_type({type_name}("* * * * *", datetime(2026, 1, 1)).{method})
"""

ZONE_CHECK = (
    "import datetime, zoneinfo\n"
    "try:\n"
    "    seoul = zoneinfo.ZoneInfo('Asia/Seoul')\n"
    "    print('zone:', datetime.datetime(2026, 12, 2, tzinfo=seoul).utcoffset())\n"
    "except Exception as error:\n"
    "    print('error:', type(error).__name__, error)\n"
)


def case(case_id: str, expression: str, zone: str, start: str, count: int = 3) -> dict[str, object]:
    return {"id": case_id, "expression": expression, "zone": zone, "start": start, "count": count}


SEOUL, NEW_YORK = "Asia/Seoul", "America/New_York"
CASES = [
    case("매주 일요일 04:30", "30 4 * * 0", SEOUL, "2026-12-02T00:00:00"),
    case("31일", "0 3 31 * *", SEOUL, "2026-01-01T00:00:00", 6),
    case("여섯 시간마다", "0 */6 * * *", SEOUL, "2026-12-02T00:00:00", 4),
    case("일과 요일", "0 3 1 * 1", SEOUL, "2026-12-02T00:00:00", 5),
    case("봄 02:30", "30 2 * * *", NEW_YORK, "2026-03-07T12:00:00"),
    case("가을 01:30", "30 1 * * *", NEW_YORK, "2026-10-31T12:00:00"),
    case("UTC 로 넣기", "30 4 * * 0", "UTC", "2026-12-01T15:00:00"),
    case("네 칸", "0 3 * *", SEOUL, "2026-12-02T00:00:00"),
    case("61분", "61 * * * *", SEOUL, "2026-12-02T00:00:00"),
    case("요일 8", "0 3 * * 8", SEOUL, "2026-12-02T00:00:00"),
    case("여섯 칸", "0 0 3 * * *", SEOUL, "2026-12-02T00:00:00"),
    case("@daily", "@daily", SEOUL, "2026-12-02T00:00:00"),
    case("덤: 요일 7", "0 3 * * 7", SEOUL, "2026-12-02T00:00:00"),
    case("덤: 2월 30일", "0 3 30 2 *", SEOUL, "2026-12-02T00:00:00"),
]
START_OFFSET = {SEOUL: 540, "UTC": 0}


def run(args: list[str], *, cwd: Path = ROOT, stdin: str | None = None) -> str:
    done = subprocess.run(
        args,
        cwd=cwd,
        input=stdin,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=TIMEOUT,
        check=False,
    )
    if done.returncode != 0 and not done.stdout:
        raise RuntimeError(f"{args[0]} 가 {done.returncode} 로 끝났다: {done.stderr[-500:]}")
    return done.stdout


def fetch(url: str, raw: Path) -> dict[str, object]:
    request = urllib.request.Request(url, headers={"User-Agent": "cron-library-probe"})
    with urllib.request.urlopen(request, timeout=30) as response:
        body = response.read()
    raw.write_bytes(body)
    data = json.loads(body)
    if not isinstance(data, dict):
        raise TypeError(f"{url} 의 JSON 이 객체가 아니다")
    return data


def python_of(env: Path) -> Path:
    windows = env / ".venv" / "Scripts" / "python.exe"
    return windows if windows.exists() else env / ".venv" / "bin" / "python"


def pypi_round(rounds: Rounds, name: str, pinned: str, work: Path) -> dict[str, object]:
    info: dict[str, object] = {}
    with rounds.round(f"PyPI {name}") as current:
        data = fetch(f"https://pypi.org/pypi/{name}/json", work / "raw" / f"pypi-{name}.json")
        found = data["info"]
        if not isinstance(found, dict):
            raise TypeError("PyPI JSON 의 info 가 객체가 아니다")
        info = found
        releases = data["releases"]
        latest = str(info["version"])
        files = releases.get(latest) if isinstance(releases, dict) else None
        if str(info["name"]).lower() != name or not files:
            current.mark(
                measured=False, result=f"이름 {info['name']} 이나 판 {latest} 의 파일이 없다"
            )
            return info
        classifiers = [str(c) for c in info.get("classifiers") or []]
        picked = [
            c for c in classifiers if c.startswith(("Development Status", "License", "Typing"))
        ]
        uploaded = min(str(f["upload_time_iso_8601"]) for f in files)
        current.mark(
            measured=True,
            result=(
                f"최신 {latest}(고정 {pinned}{'' if latest == pinned else ', 다르다'}), "
                f"올린 시각 {uploaded}, requires_dist {info.get('requires_dist')}, "
                f"requires_python {info.get('requires_python')}, "
                f"license_expression {info.get('license_expression')}, "
                f"license {str(info.get('license'))[:40]!r}, 분류자 {picked}, "
                f"project_urls {info.get('project_urls')}"
            ),
        )
    return info


def github_repo(info: dict[str, object]) -> str | None:
    urls = info.get("project_urls")
    if not isinstance(urls, dict):
        return None
    for url in urls.values():
        text = str(url)
        if "github.com/" in text:
            owner, repo = text.split("github.com/", 1)[1].split("/")[:2]
            return f"{owner}/{repo.removesuffix('.git')}"
    return None


def github_round(rounds: Rounds, repo: str, work: Path) -> None:
    with rounds.round(f"GitHub {repo}") as current:
        raw = work / "raw" / f"github-{repo.replace('/', '-')}.json"
        data = fetch(f"https://api.github.com/repos/{repo}", raw)
        if "full_name" not in data:
            current.mark(measured=False, result=f"full_name 이 없다: {str(data)[:200]}")
            return
        full_name = str(data["full_name"])
        moved = "같다" if full_name.lower() == repo.lower() else f"다르다(이관, 요청 {repo})"
        license_info = data.get("license")
        spdx = license_info.get("spdx_id") if isinstance(license_info, dict) else None
        current.mark(
            measured=True,
            result=(
                f"full_name {full_name}({moved}), archived {data.get('archived')}, "
                f"disabled {data.get('disabled')}, pushed_at {data.get('pushed_at')}, "
                f"license {spdx}"
            ),
        )


def install(env: Path, requirements: list[str]) -> None:
    if not (env / ".venv").exists():
        run(["uv", "venv", str(env / ".venv"), "--python", "3.12", "-q"])
    if requirements:
        run(["uv", "pip", "install", "-q", "--python", str(python_of(env)), *requirements])


DIST_FILES = (
    "import json, sys\n"
    "from importlib import metadata\n"
    "name = sys.argv[1]\n"
    "print(json.dumps({'version': metadata.version(name),"
    " 'files': [str(f) for f in metadata.files(name) or []]}))\n"
)


def typed_round(rounds: Rounds, candidate: Candidate, env: Path) -> None:
    with rounds.round(f"py.typed {candidate.name}") as current:
        out = json.loads(run([str(python_of(env)), "-I", "-c", DIST_FILES, candidate.name]))
        files = [str(f).replace("\\", "/") for f in out["files"]]
        package_init = f"{candidate.name}/__init__.py"
        if out["version"] != candidate.version or package_init not in files:
            current.mark(measured=False, result=f"판 {out['version']}, 파일 {len(files)}개")
            return
        typed = f"{candidate.name}/py.typed" in files
        current.mark(measured=True, result="py.typed 있다" if typed else "py.typed 없다")


def pyright(path: Path, env: Path) -> dict[str, object]:
    out = run(["uv", "run", "pyright", "--outputjson", "--venvpath", str(env), str(path)])
    data = json.loads(out)
    if not isinstance(data, dict):
        raise TypeError("pyright 의 JSON 이 객체가 아니다")
    return data


def diagnostics(report: dict[str, object]) -> list[dict[str, str]]:
    found = report.get("generalDiagnostics")
    return [d for d in found if isinstance(d, dict)] if isinstance(found, list) else []


def pyright_rounds(rounds: Rounds, candidate: Candidate, env: Path, label: str) -> None:
    control = env / f"control_{candidate.name}.py"
    control.write_text(
        CONTROL.format(module=candidate.name, type_name=candidate.type_name), encoding="utf-8"
    )
    consumer = env / f"consumer_{candidate.name}.py"
    shutil.copyfile(HERE / consumer.name, consumer)
    control_ok = False
    with rounds.round(f"pyright 대조 {label}") as current:
        report = pyright(control, env)
        rules = {str(d.get("rule")) for d in diagnostics(report)}
        # 형식 인자가 붙으면 `"croniter[float]"` 로 찍혀(types-croniter 를 깐 뒤 원본 출력에서 봤다)
        # 닫는 따옴표나 여는 대괄호까지 본다.
        typed_error = any(
            re.search(rf'"{candidate.type_name}["\[]', str(d.get("message")))
            and d.get("rule") == "reportAssignmentType"
            for d in diagnostics(report)
        )
        control_ok = "reportMissingParameterType" in rules and typed_error
        current.mark(
            measured=control_ok,
            result=(
                f"pyright {report.get('version')}, 대조 섰다, 규칙 {sorted(rules)}"
                if control_ok
                else f"대조가 서지 않았다: 규칙 {sorted(rules)}"
            ),
        )
    with rounds.round(f"pyright 소비 지점 {label}") as current:
        report = pyright(consumer, env)
        summary = report.get("summary")
        analyzed = isinstance(summary, dict) and summary.get("filesAnalyzed") == 1
        if not (control_ok and analyzed):
            current.mark(measured=False, result=f"대조 {control_ok}, 분석 {summary}")
            return
        errors = [
            f"{d.get('rule')}: {str(d.get('message')).splitlines()[0]}"
            for d in diagnostics(report)
            if d.get("severity") == "error"
        ]
        current.mark(measured=True, result=f"오류 {len(errors)}" + (f" {errors}" if errors else ""))
    reveal = env / f"reveal_{candidate.name}.py"
    reveal.write_text(
        REVEAL.format(
            module=candidate.name, type_name=candidate.type_name, method=candidate.method
        ),
        encoding="utf-8",
    )
    with rounds.round(f"pyright 형식 출처 {label}") as current:
        report = pyright(reveal, env)
        shown = [
            str(d.get("message"))
            for d in diagnostics(report)
            if d.get("severity") == "information" and "Type of" in str(d.get("message"))
        ]
        if not shown:
            current.mark(measured=False, result="reveal_type 의 줄이 없다")
            return
        source = "스텁(Overload)" if "Overload[" in shown[0] else "패키지 자체의 주석이나 추론"
        current.mark(measured=True, result=f"{source}: {shown[0].splitlines()[0][:300]}")


def day_of(entry: dict[str, object]) -> date:
    return datetime.fromisoformat(str(entry["iso"])).date()


def classify(case_id: str, record: dict[str, object]) -> str:
    """사례의 결과를 갈래로 적는다. 시각 목록은 결과 끝에 늘 붙인다."""
    if record["status"] != "ok":
        return f"{record['status']} {record['kind']}: {record['detail']}"
    found = record["times"]
    times = [t for t in found if isinstance(t, dict)] if isinstance(found, list) else []
    shown = ", ".join(f"{t['iso']}(fold {t['fold']})" for t in times)
    moments = [datetime.fromisoformat(str(t["iso"])) for t in times]
    verdict = "받아들였다"
    if case_id == "31일":
        skipped = all(m.day == 31 for m in moments)
        verdict = "31일이 없는 달을 건너뛴다" if skipped else "말일로 당기거나 다른 날에 돈다"
    elif case_id == "일과 요일":
        monday_not_first = any(m.isoweekday() == 1 and m.day != 1 for m in moments)
        first_not_monday = any(m.day == 1 and m.isoweekday() != 1 for m in moments)
        both = all(m.day == 1 and m.isoweekday() == 1 for m in moments)
        verdict = (
            "OR(둘 중 하나)"
            if monday_not_first and first_not_monday
            else "AND(둘 다)"
            if both
            else "가르지 못함"
        )
    elif case_id == "봄 02:30":
        on_day = [t["iso"] for t in times if day_of(t) == date(2026, 3, 8)]
        verdict = f"3월 8일(02:30 이 없는 날)의 실행 {len(on_day)}번 {on_day}"
    elif case_id == "가을 01:30":
        on_day = [f"{t['iso']}(fold {t['fold']})" for t in times if day_of(t) == date(2026, 11, 1)]
        verdict = f"11월 1일(01:30 이 두 번 오는 날)의 실행 {len(on_day)}번 {on_day}"
    elif case_id == "UTC 로 넣기":
        verdict = "UTC 04:30 으로 셌다" if all(m.hour == 4 for m in moments) else "다르게 셌다"
    elif case_id == "여섯 칸" and moments:
        gap = (moments[1] - moments[0]).total_seconds() if len(moments) > 1 else None
        verdict = (
            "초를 맨 앞 칸으로 읽었다(매일 03:00:00)"
            if moments[0].hour == 3 and gap == 86400
            else "초를 맨 끝 칸으로 읽었다(3일 00:00 의 매초)"
            if gap == 1
            else "다르게 읽었다"
        )
    return f"{verdict}: {shown}"


def case_rounds(rounds: Rounds, candidate: Candidate, env: Path) -> None:
    lines: list[dict[str, object]] = []
    with rounds.round(f"사례 실행기 {candidate.name}") as current:
        out = run(
            [str(python_of(env)), "-I", str(HERE / "run_cases.py"), str(env / "consumer.py")],
            stdin=json.dumps(CASES, ensure_ascii=False),
        )
        lines = [json.loads(line) for line in out.splitlines() if line.strip()]
        env_line = next((r["env"] for r in lines if "env" in r), None)
        current.mark(measured=env_line is not None, result=f"환경 {env_line}")
    records = {str(r["id"]): r for r in lines if "id" in r}
    for spec in CASES:
        case_id = str(spec["id"])
        with rounds.round(f"{candidate.name} {case_id}") as current:
            record = records.get(case_id)
            expected_offset = START_OFFSET.get(str(spec["zone"]))
            if record is None or record["expression"] != spec["expression"]:
                current.mark(measured=False, result="그 사례의 줄이 없다")
                continue
            measured = expected_offset is None or record["start_offset"] == expected_offset
            if spec["zone"] == NEW_YORK and record["status"] == "ok":
                last = record["times"][-1]["offset"]
                measured = record["start_offset"] != last
            current.mark(measured=measured, result=classify(case_id, record))


def zone_rounds(rounds: Rounds, work: Path) -> None:
    bare = work / "bare"
    with rounds.round("tzdata 없는 가상환경의 ZoneInfo") as current:
        install(bare, [])
        out = run([str(python_of(bare)), "-I", "-c", ZONE_CHECK])
        line = next((x for x in out.splitlines() if x.startswith(("zone:", "error:"))), None)
        current.mark(measured=line is not None, result=f"{sys.platform}: {line}")
    with rounds.round("serve 바탕 이미지의 ZoneInfo") as current:
        command = ["docker", "run", "--rm", "--network", "none", SERVE_BASE, "python", "-c"]
        out = run([*command, ZONE_CHECK])
        line = next((x for x in out.splitlines() if x.startswith(("zone:", "error:"))), None)
        current.mark(measured=line is not None, result=f"{line}")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--keep", action="store_true", help="임시 폴더를 지우지 않는다")
    keep = parser.parse_args().keep
    work = Path(tempfile.mkdtemp(prefix="cron_library_"))
    (work / "raw").mkdir()
    rounds = Rounds()
    try:
        for candidate in CANDIDATES:
            info = pypi_round(rounds, candidate.name, candidate.version, work)
            repo = github_repo(info)
            if repo:
                github_round(rounds, repo, work)
            if candidate.name in OLD_HOMES:
                github_round(rounds, OLD_HOMES[candidate.name], work)
            if candidate.stubs:
                pypi_round(
                    rounds, candidate.stubs.split("==")[0], candidate.stubs.split("==")[1], work
                )
            env = work / candidate.name
            with rounds.round(f"설치 {candidate.name}") as current:
                install(env, [f"{candidate.name}=={candidate.version}", TZDATA])
                current.mark(measured=python_of(env).exists(), result="설치했다")
            typed_round(rounds, candidate, env)
            pyright_rounds(rounds, candidate, env, candidate.name)
            shutil.copyfile(HERE / f"consumer_{candidate.name}.py", env / "consumer.py")
            case_rounds(rounds, candidate, env)
            if candidate.stubs:
                stub_installed = False
                with rounds.round(f"스텁 설치 {candidate.stubs}") as current:
                    install(env, [candidate.stubs])
                    stub_installed = True
                    current.mark(measured=True, result="설치했다")
                if stub_installed:
                    pyright_rounds(rounds, candidate, env, f"{candidate.name}+{candidate.stubs}")
        zone_rounds(rounds, work)
    finally:
        if keep:
            print(f"임시 폴더: {work}")
        else:
            shutil.rmtree(work, ignore_errors=True)
    for entry in rounds.entries:
        print(f"[{'측정' if entry.measured else '측정 아님'}] {entry.label}: {entry.result}")
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(main())
