"""통합 배포의 백업과 진단 모으기를 진짜 Docker 로 본다(deploy-package 티켓 09).

두 묶음은 `up_real` 프로브(티켓 03)가 적은 차례로 채우고 그 프로브의 함수를 부른다. 그 뒤
`bash manage.sh backup` 은 서버가 떠 있을 때, 서버를 멈췄을 때, 데이터베이스를 하나씩 멈췄을 때,
`down` 뒤, 안내대로 `up` 을 다시 친 뒤에 친다. `diag` 는 서버가 떠 있을 때, 문서 검색 서버를 멈췄을
때, 그 데이터베이스까지 멈췄을 때, `down` 뒤, 잇는 네트워크가 없을 때에 친다. 가짜 docker 가
지어낸 것(`compose run`, `compose ps -q <서비스>`, `compose up --no-start --no-deps
--no-recreate`, `compose cp`)의 진짜 동작을 여기서 본다.

**쓰는 이름.** 같은 Docker 를 다른 일이 함께 쓸 수 있어, 복사한 두 `compose.yaml` 의 `name:` 을
`agent-os-p09` 와 `rag-engine-p09` 로, 이미지 이름공간을 `agent-os-p09` 로 바꾼다. 끝의
`down --volumes` 는 이 두 프로젝트만 지운다. 잇는 네트워크 `agent-os-doc-search` 는 이름을 바꾸지
못해, 이미 있으면 멈춘다. 시작 전의 컨테이너와 볼륨이 끝에 그대로인지도 한 회차로 본다.

**표지.** 백업은 볼륨 안의 파일 이름이 늘어난 것과 표의 줄, 진단은 폴더의 파일 이름과 묶음이
JSON 으로 읽히는 것, 멈춘 상태는 컨테이너의 상태와 ID, 비밀은 두 `.env` 에서 읽은 값을 담긴
파일과 화면에서 찾은 결과다.

**못 보는 것.** Compose 2.20.2(이 회차의 판은 출력의 첫머리에 찍는다), root 가 아닌 계정,
운영자의 인증서, 백업의 복원(각 단독 배포 안내의 몫), 문서를 넣은 뒤의 백업.

**필요한 것.** `up_real` 과 같다(리눅스, root, openssl, 비어 있는 80·443·3000·8443·8444·8445·9443,
인터넷. 임베딩 모델 약 2.2GiB 를 받는다). 리눅스에 `uv` 가 있으면 저장소 루트에서
`uv run python .scratch/deploy-package/probes/backup_diag_real/probe.py`.

**리눅스에 `uv` 가 없을 때**(WSL 의 Python 3.10 에는 `tools/release.py` 의 `tomllib` 이 없다).
Docker 를 함께 쓰는 쪽에서 `--prepare <폴더>` 로 이미지와 Agent OS 묶음을 만들고, 리눅스에서 그
폴더를 `--prepared <폴더>` 로 준다. 그때 저장소는 git 없이 파일로만 읽는다.
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import shutil
import stat
import subprocess
import sys
import tempfile
from pathlib import Path
from types import ModuleType

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT))

from tools.probe_kit import Rounds  # noqa: E402


def load(name: str, path: Path) -> ModuleType:
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"읽지 못했다: {path}")
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


up_real = load("up_real_probe", ROOT / ".scratch/deploy-package/probes/up_real/probe.py")
up_real.__dict__["NAMESPACE"] = "agent-os-p09"
# 볼륨의 파일 이름을 세는 일회용 컨테이너의 이미지. 이번에 지은 `serve` 의 것이다.
TOOL_IMAGE = f"agent-os-p09/agent-os-runtime:{up_real.VERSION}"

PROJECTS = {"agent-os": "agent-os-p09", "rag-engine": "rag-engine-p09"}
SIDE_ROWS = (
    "Agent OS (agent-os/)",
    "위젯 관리 서버 (agent-os/)",
    "문서 검색 서버 (rag-engine/)",
)
# 백업이 쌓이는 볼륨. (표의 이름, 볼륨)
BACKUP_VOLUMES = (
    (SIDE_ROWS[0], "agent-os-p09_backups"),
    (SIDE_ROWS[1], "agent-os-p09_widget-backups"),
    (SIDE_ROWS[2], "rag-engine-p09_backups"),
)
MADE = "만들었습니다(종료 0)"
NEEDS_UP = "데이터베이스가 떠 있지 않습니다. 'bash manage.sh up' 을 먼저"


def manage(bundle: Path, *args: str) -> subprocess.CompletedProcess[str]:
    return up_real.attempt(["bash", "manage.sh", *args], cwd=bundle, timeout=2700)


def compose(bundle: Path, side: str, *args: str) -> str:
    return up_real.run(["docker", "compose", *args], cwd=bundle / side, timeout=700)


def table(out: str) -> dict[str, str]:
    """`== 결과 ==` 아래의 `이름  결과` 줄."""
    rows: dict[str, str] = {}
    for line in out.split("== 결과 ==")[-1].splitlines():
        if "  " in line.strip():
            name, result = line.strip().split("  ", 1)
            rows[name] = result
    return rows


def backup_files() -> dict[str, set[str]]:
    """세 백업 볼륨의 파일 이름. 서버나 잇는 네트워크가 없어도 셀 수 있게 볼륨만 붙여 읽는다."""
    found: dict[str, set[str]] = {}
    for name, volume in BACKUP_VOLUMES:
        # 없는 볼륨 이름을 -v 에 주면 docker 가 새로 만든다. 있는 것만 연다.
        up_real.run(["docker", "volume", "inspect", volume])
        command = ["docker", "run", "--rm", "--network", "none", "--user", "0:0"]
        command += ["-v", f"{volume}:/b:ro", "--entrypoint", "ls", TOOL_IMAGE, "-A", "/b"]
        found[name] = set(up_real.run(command).split())
    return found


def state_of(bundle: Path, side: str, service: str) -> str:
    """서비스 컨테이너의 `ID앞자리 상태`. 컨테이너가 없으면 `없음`."""
    ids = compose(bundle, side, "ps", "-a", "-q", service).split()
    if not ids:
        return "없음"
    fmt = "{{.State.Status}}"
    return f"{ids[0][:12]} {up_real.run(['docker', 'inspect', '--format', fmt, ids[0]]).strip()}"


def states(bundle: Path, services: tuple[tuple[str, str], ...]) -> list[str]:
    return [state_of(bundle, side, service) for side, service in services]


def stayed_stopped(before: list[str], after: list[str]) -> bool:
    """멈춘 채를 재려는 회차의 표지. 같은 컨테이너가 앞뒤로 `exited` 여야 한다."""
    return after == before and all(state.endswith(" exited") for state in before)


def secrets_of(bundle: Path) -> list[str]:
    values: list[str] = []
    for side in PROJECTS:
        for line in (bundle / side / ".env").read_text(encoding="utf-8").splitlines():
            name, sign, value = line.partition("=")
            if (
                sign
                and value
                and not line.startswith("#")
                and ("PASSWORD" in name or "KEY" in name)
            ):
                values.append(value)
    return values


def check_backup(
    bundle: Path,
    rounds: Rounds,
    label: str,
    *,
    failed: tuple[str, ...],
    stopped: tuple[tuple[str, str], ...] = (),
) -> None:
    """`backup` 을 치고, `failed` 의 곳만 종료 1 로 실패하고 나머지는 백업 파일이 하나씩 느는지,
    실패한 곳마다 `up` 을 먼저 치라고 알리는지 본다. Agent OS 와 위젯 관리 서버의 명령은 실패하면
    백업 폴더에 `*.failed.json` 을 남겨, 그것은 백업 파일로 세지 않는다."""
    with rounds.round(label) as slot:
        down = states(bundle, stopped)
        before = backup_files()
        done = manage(bundle, "backup")
        after = backup_files()
        rows = table(done.stdout)
        grown = {
            name: sum(not file.endswith(".failed.json") for file in after[name] - before[name])
            for name in SIDE_ROWS
        }
        expected = tuple(name for name in SIDE_ROWS if name not in failed)
        ok = (
            done.returncode == (1 if failed else 0)
            and grown == {name: 0 if name in failed else 1 for name in SIDE_ROWS}
            and all(rows.get(name) == MADE for name in expected)
            and all(rows.get(name) == "실패했습니다(종료 1)" for name in failed)
            and done.stderr.count(NEEDS_UP) == len(failed)
            and stayed_stopped(down, states(bundle, stopped))
        )
        new = sorted(name for files in SIDE_ROWS for name in after[files] - before[files])
        said = " / ".join(f"{name}: {rows.get(name)}" for name in SIDE_ROWS)
        said = f"{said}, 멈춘 것 {down}"
        slot.mark(measured=ok, result=f"종료 {done.returncode}, {said}, 새 파일 {new}")
        if not ok:
            print((done.stdout + done.stderr)[-3000:])


def check_diag(
    bundle: Path,
    rounds: Rounds,
    label: str,
    into: Path,
    *,
    stopped: tuple[tuple[str, str], ...] = (),
) -> None:
    """`diag` 를 `into` 아래에 치고, 폴더의 파일 셋과 묶음의 권한, 비밀이 없는 것을 본다."""
    into.mkdir()
    with rounds.round(label) as slot:
        secrets = secrets_of(bundle)
        down = states(bundle, stopped)
        status = manage(bundle, "status")
        done = manage(bundle, "diag", str(into))
        folders = sorted(into.glob("diag-*"))
        files = sorted(folders[0].iterdir()) if len(folders) == 1 else []
        names = [path.name for path in files]
        bundles = [path for path in files if path.name.startswith("rag-engine-diag-")]
        if len(bundles) != 1 or names != sorted([bundles[0].name, "status.txt", "versions.txt"]):
            slot.mark(measured=False, result=f"종료 {done.returncode}, 파일 {names}")
            print((done.stdout + done.stderr)[-3000:])
            return
        loaded: object = json.loads(bundles[0].read_text(encoding="utf-8"))
        info = bundles[0].stat()
        mode = stat.S_IMODE(info.st_mode)
        screen = done.stdout + done.stderr
        texts = [path.read_text(encoding="utf-8", errors="replace") for path in files]
        leaked = sum(secret in text for secret in secrets for text in [*texts, screen])
        logs = [line for line in done.stderr.splitlines() if line.startswith("{")]
        copied = sum(line in text for line in logs for text in (texts[-2], texts[-1]))
        same_status = (folders[0] / "status.txt").read_text(encoding="utf-8") == (
            status.stdout + status.stderr
        )
        slot.mark(
            measured=done.returncode == 0
            and isinstance(loaded, dict)
            and mode == 0o600
            and len(secrets) >= 4
            and leaked == 0
            and len(logs) > 0
            and copied == 0
            and stayed_stopped(down, states(bundle, stopped)),
            result=(
                f"종료 {done.returncode}, 파일 {names}, 묶음 {info.st_size}바이트 권한 {mode:o} "
                f"주인 {info.st_uid}, 비밀 {len(secrets)}개 가운데 나온 것 {leaked}, 진단 명령의 "
                f"표준 오류 {len(done.stderr.splitlines())}줄(로그 꼴 {len(logs)}줄, 담긴 것 "
                f"{copied}), 상태 글이 status 와 같음 {same_status}, 멈춘 것 {down}"
            ),
        )
    with rounds.round(f"{label}: 판 번호") as slot:
        text = (folders[0] / "versions.txt").read_text(encoding="utf-8")
        slot.mark(
            measured=text.count("\n") == 5 and "읽지 못했습니다" not in text,
            result=" | ".join(text.splitlines()),
        )


def measure(bundle: Path, rounds: Rounds, work: Path) -> None:
    ok = False
    with rounds.round("bash manage.sh up") as slot:
        done = manage(bundle, "up")
        ok = done.returncode == 0 and done.stdout.split("== 결과 ==")[-1].count("떴습니다") == 2
        slot.mark(measured=ok, result=f"종료 {done.returncode}")
        if not ok:
            print((done.stdout + done.stderr)[-4000:])
    if not ok:
        return
    print("켜기를 마쳤다", flush=True)

    check_backup(bundle, rounds, "백업: 모두 떠 있을 때", failed=())

    compose(bundle, "agent-os", "stop", "serve", "worker", "widget-admin")
    compose(bundle, "rag-engine", "stop", "server", "worker")
    servers = (
        ("agent-os", "serve"),
        ("agent-os", "worker"),
        ("agent-os", "widget-admin"),
        ("rag-engine", "server"),
        ("rag-engine", "worker"),
    )
    check_backup(bundle, rounds, "백업: 서버들을 멈췄을 때", failed=(), stopped=servers)
    compose(bundle, "agent-os", "start", "serve", "worker", "widget-admin")
    compose(bundle, "rag-engine", "start", "server", "worker")

    for name, side, database in (
        (SIDE_ROWS[0], "agent-os", "postgres"),
        (SIDE_ROWS[1], "agent-os", "widget-admin-postgres"),
        (SIDE_ROWS[2], "rag-engine", "postgres"),
    ):
        compose(bundle, side, "stop", database)
        label = f"백업: {side} 의 {database} 만 멈췄을 때"
        check_backup(bundle, rounds, label, failed=(name,))
        compose(bundle, side, "up", "-d", "--no-deps", "--wait", database)

    check_diag(bundle, rounds, "진단: 모두 떠 있을 때", work / "d1")

    compose(bundle, "rag-engine", "stop", "server")
    before = state_of(bundle, "rag-engine", "server")
    check_diag(bundle, rounds, "진단: 문서 검색 서버를 멈췄을 때", work / "d2")
    with rounds.round("진단 뒤에도 서버 컨테이너가 그대로 멈춰 있다") as slot:
        after = state_of(bundle, "rag-engine", "server")
        slot.mark(
            measured=before.endswith(" exited") and after == before, result=f"{before} → {after}"
        )

    compose(bundle, "rag-engine", "stop", "postgres")
    halted = (("rag-engine", "server"), ("rag-engine", "postgres"))
    label = "진단: 서버와 데이터베이스를 멈췄을 때"
    check_diag(bundle, rounds, label, work / "d3", stopped=halted)

    with rounds.round("bash manage.sh down") as slot:
        done = manage(bundle, "down")
        left = state_of(bundle, "rag-engine", "server")
        slot.mark(measured=done.returncode == 0 and left == "없음", result=f"server {left}")
    check_diag(bundle, rounds, "진단: down 뒤", work / "d4")
    with rounds.round("진단은 서버 컨테이너를 만들기만 한다") as slot:
        made = state_of(bundle, "rag-engine", "server")
        slot.mark(measured=made.endswith(" created"), result=made)

    with rounds.round("진단이 컨테이너를 만든 뒤에도 켜진다") as slot:
        done = manage(bundle, "up")
        slot.mark(measured=done.returncode == 0, result=f"종료 {done.returncode}")

    with rounds.round("채비: down 뒤에 잇는 네트워크를 지운다") as slot:
        done = manage(bundle, "down")
        removed = up_real.attempt(["docker", "network", "rm", up_real.NETWORK])
        slot.mark(
            measured=done.returncode == 0 and removed.returncode == 0,
            result=f"down 종료 {done.returncode}, network rm 종료 {removed.returncode}",
        )
    check_backup(bundle, rounds, "백업: down 뒤(네트워크도 없다)", failed=SIDE_ROWS)
    with rounds.round("백업이 잇는 네트워크를 만들었다") as slot:
        found = up_real.attempt(["docker", "network", "inspect", up_real.NETWORK])
        slot.mark(measured=found.returncode == 0, result=f"inspect 종료 {found.returncode}")

    with rounds.round("채비: 잇는 네트워크를 다시 지운다") as slot:
        removed = up_real.attempt(["docker", "network", "rm", up_real.NETWORK])
        slot.mark(measured=removed.returncode == 0, result=f"network rm 종료 {removed.returncode}")
    check_diag(bundle, rounds, "진단: 네트워크가 없을 때", work / "d5")
    with rounds.round("네트워크가 없던 것이 상태 글에 남고 진단이 네트워크를 만든다") as slot:
        (folder,) = (work / "d5").glob("diag-*")
        said = "네트워크가 없습니다" in (folder / "status.txt").read_text(encoding="utf-8")
        found = up_real.attempt(["docker", "network", "inspect", up_real.NETWORK])
        slot.mark(
            measured=said and found.returncode == 0,
            result=f"상태 글에 있음 {said}, inspect 종료 {found.returncode}",
        )

    with rounds.round("안내대로 up 을 먼저 친다") as slot:
        done = manage(bundle, "up")
        slot.mark(measured=done.returncode == 0, result=f"종료 {done.returncode}")
    check_backup(bundle, rounds, "백업: 안내대로 up 을 친 뒤", failed=())


def engine_snapshot() -> tuple[list[str], list[str]]:
    containers = up_real.run(["docker", "ps", "-a", "-q", "--no-trunc"]).split()
    volumes = up_real.run(["docker", "volume", "ls", "-q"]).split()
    return sorted(containers), sorted(volumes)


def preflight() -> None:
    """끝의 `down --volumes` 와 네트워크 지우기가 남의 것에 닿지 않게, 이름이 겹치면 멈춘다."""
    if up_real.attempt(["docker", "network", "inspect", up_real.NETWORK]).returncode == 0:
        raise RuntimeError(f"{up_real.NETWORK} 네트워크가 이미 있다. 이 프로브는 멈춘다")
    for project in PROJECTS.values():
        label = f"label=com.docker.compose.project={project}"
        for listing in (["docker", "ps", "-aq"], ["docker", "volume", "ls", "-q"]):
            if up_real.run([*listing, "--filter", label]).strip():
                raise RuntimeError(f"{project} 프로젝트의 것이 이미 있다. 이 프로브는 멈춘다")


def prepare(out: Path) -> None:
    """이미지 여섯과 Agent OS 묶음을 만든다(`tools/release.py` 가 도는 쪽에서)."""
    out.mkdir(parents=True, exist_ok=True)
    up_real.build_images(None)
    args = ["--number", up_real.VERSION, "--namespace", up_real.NAMESPACE]
    tarball = up_real.run(
        [sys.executable, "tools/release.py", "bundle", *args, "--out", str(out / "dist")]
    ).strip()
    shutil.copy(ROOT / tarball, out / "agent-os.tar.gz")
    print("준비했다:", out)


def lay_out(work: Path, prepared: Path | None) -> Path:
    """`up_real` 의 배치에 잠금 파일을 더하고 프로젝트 이름을 바꾼다."""
    if prepared is not None:
        original = up_real.run

        def run(args: list[str], *, cwd: Path = ROOT, timeout: float = 300) -> str:
            # `up_real.lay_out` 이 묶음을 짓는 명령만 미리 만든 파일로 바꾼다.
            if args[1:3] == ["tools/release.py", "bundle"]:
                return str(prepared / "agent-os.tar.gz")
            return original(args, cwd=cwd, timeout=timeout)

        up_real.__dict__["run"] = run
    bundle = work / "reference"
    up_real.lay_out(work)
    shutil.copy(up_real.LOCK, bundle / "rag-engine.lock")
    for side, project in PROJECTS.items():
        up_real.replace_once(
            bundle / side / "compose.yaml", f"\nname: {side}\n", f"\nname: {project}\n"
        )
    return bundle


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--keep", action="store_true", help="끝에 컨테이너와 작업 폴더를 남긴다")
    parser.add_argument("--skip-build", action="store_true", help="지은 이미지를 그대로 쓴다")
    parser.add_argument("--prepare", type=Path, help="이미지와 Agent OS 묶음만 만든다")
    parser.add_argument("--prepared", type=Path, help="--prepare 로 만든 폴더")
    args = parser.parse_args()
    if args.prepare is not None:
        prepare(args.prepare.resolve())
        return 0

    preflight()
    earlier = engine_snapshot()
    print("engine", up_real.run(["docker", "version", "--format", "{{.Server.Version}}"]).strip())
    print("compose", up_real.run(["docker", "compose", "version", "--short"]).strip())
    print(f"시작 전의 컨테이너 {len(earlier[0])}개, 볼륨 {len(earlier[1])}개", flush=True)
    if args.prepared is None and not args.skip_build:
        up_real.build_images(None)
        print("이미지 여섯을 지었다")

    rounds = Rounds()
    work = Path(tempfile.mkdtemp(prefix="backup-diag-real-"))
    bundle = work / "reference"
    try:
        lay_out(work, args.prepared)
        up_real.fill_agent_os(bundle / "agent-os")
        up_real.fill_rag_engine(bundle / "rag-engine")
        print("두 폴더를 손의 차례대로 채웠다", flush=True)
        measure(bundle, rounds, work)
    finally:
        if args.keep:
            print("남긴 작업 폴더:", work)
        else:
            up_real.clean_up(bundle)
            shutil.rmtree(work)
            with rounds.round("시작 전의 컨테이너와 볼륨이 그대로다") as slot:
                containers, volumes = engine_snapshot()
                missing = [set(earlier[0]) - set(containers), set(earlier[1]) - set(volumes)]
                ours = [
                    name
                    for name in volumes
                    if name.startswith(tuple(f"{p}_" for p in PROJECTS.values()))
                ]
                slot.mark(
                    measured=not any(missing) and not ours,
                    result=f"없어진 것 {[len(item) for item in missing]}, 남은 프로브 볼륨 {ours}",
                )
    for entry in rounds.entries:
        mark = "측정" if entry.measured else "측정 아님"
        print(f"[{mark}] {entry.label}: {entry.result}")
    print(rounds.summary().split("\n")[0])
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(main())
