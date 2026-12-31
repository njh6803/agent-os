"""통합 배포의 끄기와 상태 보기를 진짜 Docker 로 본다(deploy-package 티켓 07).

두 묶음은 `up_real` 프로브(티켓 03)가 적은 차례로 채우고, 그 프로브의 함수를 그대로 부른다.

보는 것:

1. 켠 뒤 `bash manage.sh status` 가 0 이고, 두 폴더의 서비스마다 한 줄이 찍힌다.
2. 상태 보기가 `docker inspect` 로 받는 줄과 서비스 이름, 잇는 네트워크의 컨테이너 이름이
   `tests/tools/test_manage.py` 의 가짜 docker 가 돌려주는 값과 같다. 그 시험의 값은 이 프로브가
   찍은 것을 옮긴 것이다.
3. 상태 확인이 없는 컨테이너(`agent-os-worker-1`, `rag-engine-worker-1`)를 멈추면 1 이고 그 줄만
   문제다. 다시 띄우면 0 이다.
4. 상태 보기의 화면에 두 `.env` 의 비밀 값이 없다.
5. 리랭커를 켠 채(`COMPOSE_PROFILES=reranker`)로 상태 보기가 리랭커를 세고, 끄기가 리랭커까지
   지운다.
6. 끄기 뒤에 컨테이너가 없고 볼륨과 잇는 네트워크가 남는다. 네트워크가 없어도 끄기가 된다.
7. 보증하는 최소 판(Compose 2.20.2)에서도 상태 보기가 0 이고 끄기가 된다.

**표지.** 회차마다 종료 코드만 보지 않고, 화면의 그 줄과 `docker ps`·`docker volume ls`·
`docker network inspect` 로 본 모습을 함께 본다.

**못 보는 것.** 검색 토큰의 상태(티켓 08), Docker Engine 28.3.3, root 가 아닌 계정, 선택 서비스를
켰다가 `COMPOSE_PROFILES` 줄을 지운 뒤의 끄기.

**필요한 것.** `up_real` 과 같고, 메모리는 임베딩 서버와 리랭커를 함께 띄울 만큼(이 회차의 값은
README), 모델 약 4.5GiB 의 내려받기가 든다. `--compose-old` 에 Compose 2.20.2 의 실행 파일이 든
`DOCKER_CONFIG` 폴더(`cli-plugins/docker-compose`)를 준다.

**다시 돌리기.** 저장소 루트에서
`uv run python .scratch/deploy-package/probes/stop_status_real/probe.py --compose-old <폴더>`.
`--skip-build` 는 `up_real` 이 지은 이미지를 그대로 쓴다. `--keep` 을 주면 끝에 컨테이너와 작업
폴더를 남긴다. 비밀 값은 출력에 싣지 않는다.
"""

from __future__ import annotations

import argparse
import importlib.util
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from types import ModuleType

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT))

from tools.probe_kit import Rounds  # noqa: E402


def load(name: str, path: Path) -> ModuleType:
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"{path} 를 읽지 못한다")
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


up_real = load("up_real_probe", ROOT / ".scratch/deploy-package/probes/up_real/probe.py")
tests = load("manage_tests", ROOT / "tests/tools/test_manage.py")

SIDES = ("rag-engine", "agent-os")
HEADINGS = {"rag-engine": "문서 검색 서버 (rag-engine/)", "agent-os": "Agent OS (agent-os/)"}


def manage(
    bundle: Path, command: str, *, docker_config: Path | None = None, timeout: float = 2700
) -> subprocess.CompletedProcess[str]:
    env = {key: value for key, value in os.environ.items() if not key.startswith("COMPOSE_")}
    if docker_config is not None:
        env["DOCKER_CONFIG"] = str(docker_config)
    return subprocess.run(
        ["bash", "manage.sh", command],
        cwd=bundle,
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
        check=False,
    )


def section(out: str, title: str) -> str:
    return out.split(f"== {title} ==\n")[1].split("\n== ")[0]


def listed(out: str, side: str) -> dict[str, str]:
    lines = section(out, "컨테이너").split(HEADINGS[side] + "\n")[1].splitlines()
    found: dict[str, str] = {}
    for line in lines:
        if not line.startswith("    "):
            break
        name, _, words = line.strip().partition(" ")
        found[name] = words.strip()
    return found


def problems(out: str) -> list[str]:
    return [
        f"{side}/{name} {words}"
        for side in SIDES
        for name, words in listed(out, side).items()
        if words.startswith("문제")
    ]


def lines_of(args: list[str], cwd: Path = ROOT) -> list[str]:
    return [line for line in up_real.run(args, cwd=cwd).splitlines() if line]


def state_rows(bundle: Path, side: str) -> list[str]:
    ids = lines_of(["docker", "compose", "ps", "-a", "-q"], bundle / side)
    return lines_of(["docker", "inspect", "--format", tests.INSPECT_FORMAT, *ids])


def services(bundle: Path, side: str) -> list[str]:
    return lines_of(["docker", "compose", "config", "--services"], bundle / side)


def containers() -> list[str]:
    names: list[str] = []
    for project in SIDES:
        label = f"label=com.docker.compose.project={project}"
        names += lines_of(["docker", "ps", "-a", "--filter", label, "--format", "{{.Names}}"])
    return sorted(names)


def volumes() -> list[str]:
    names: list[str] = []
    for project in SIDES:
        label = f"label=com.docker.compose.project={project}"
        names += lines_of(["docker", "volume", "ls", "-q", "--filter", label])
    return sorted(names)


def network_exists() -> bool:
    return up_real.attempt(["docker", "network", "inspect", up_real.NETWORK]).returncode == 0


def secrets_of(bundle: Path) -> list[str]:
    found: list[str] = []
    for side in SIDES:
        for line in (bundle / side / ".env").read_text(encoding="utf-8").splitlines():
            name, _, value = line.partition("=")
            if value and ("PASSWORD" in name or name.endswith("_KEY")) and not line.startswith("#"):
                found.append(value)
    return found


def status_until_ok(bundle: Path, seconds: float = 180) -> subprocess.CompletedProcess[str]:
    """상태 확인이 다시 도는 동안을 기다린다. 기한까지 0 이 아니면 마지막 답을 준다."""
    deadline = time.monotonic() + seconds
    while True:
        done = manage(bundle, "status")
        if done.returncode == 0 or time.monotonic() > deadline:
            return done
        time.sleep(5)


def check_up_and_status(bundle: Path, rounds: Rounds) -> bool:
    with rounds.round("bash manage.sh up") as slot:
        done = manage(bundle, "up")
        ok = done.returncode == 0
        slot.mark(measured=ok, result=f"종료 {done.returncode}")
    if not ok:
        print((done.stdout + done.stderr)[-4000:])
        return False

    done = status_until_ok(bundle)
    print(done.stdout)
    with rounds.round("켠 뒤 status 가 0 이고 서비스마다 한 줄이 있다") as slot:
        shown = {side: sorted(listed(done.stdout, side)) for side in SIDES}
        wanted = {side: sorted(services(bundle, side)) for side in SIDES}
        slot.mark(
            measured=done.returncode == 0 and shown == wanted and not problems(done.stdout),
            result=f"종료 {done.returncode}, "
            + ", ".join(f"{side} {len(shown[side])}줄" for side in SIDES),
        )
    with rounds.round("화면에 두 .env 의 비밀 값이 없다") as slot:
        values = secrets_of(bundle)
        leaked = sum(value in done.stdout + done.stderr for value in values)
        slot.mark(
            measured=len(values) >= 4 and leaked == 0, result=f"{len(values)}개 가운데 {leaked}"
        )

    for side, rows in (("agent-os", tests.AGENT_OS_ROWS), ("rag-engine", tests.SEARCH_ROWS)):
        seen = state_rows(bundle, side)
        print(f"-- {side} 의 inspect 줄\n" + "\n".join(seen))
        print(f"-- {side} 의 config --services: {' '.join(services(bundle, side))}")
        with rounds.round(f"{side}: inspect 줄이 시험의 값과 같다") as slot:
            slot.mark(measured=sorted(seen) == sorted(rows), result=f"{len(seen)}줄")
    with rounds.round("네트워크의 컨테이너 이름이 시험의 값과 같다") as slot:
        out = up_real.run(
            ["docker", "network", "inspect", "--format"]
            + ["{{range .Containers}}{{.Name}} {{end}}", up_real.NETWORK]
        )
        print("-- 네트워크:", out.strip())
        same = sorted(out.split()) == sorted(tests.NETWORK_NAMES.split())
        slot.mark(measured=same, result=out.strip())
    return True


def check_stopped(bundle: Path, rounds: Rounds) -> None:
    for side in ("agent-os", "rag-engine"):
        name = f"{side}-worker-1"
        up_real.run(["docker", "stop", name])
        done = manage(bundle, "status")
        with rounds.round(f"{name} 를 멈추면 1 이고 그 줄만 문제다") as slot:
            bad = problems(done.stdout)
            table = section(done.stdout, "결과").replace("\n", " / ")
            expected = len(bad) == 1 and bad[0].startswith(f"{side}/worker 문제: 멈췄습니다")
            slot.mark(
                measured=done.returncode == 1 and expected,
                result=f"종료 {done.returncode}, {bad}, {table}",
            )
        up_real.run(["docker", "start", name])
        with rounds.round(f"{name} 를 다시 띄우면 0 이다") as slot:
            done = status_until_ok(bundle)
            slot.mark(measured=done.returncode == 0, result=f"종료 {done.returncode}")


def check_reranker(bundle: Path, rounds: Rounds, ca: Path | None) -> None:
    folder = bundle / "rag-engine"
    models = folder / "models"
    (models / "reranker").mkdir(parents=True, exist_ok=True)
    up_real.run(["chown", "-R", "10001:10001", str(models)])
    env = folder / ".env"
    env.write_text(
        env.read_text(encoding="utf-8") + "COMPOSE_PROFILES=reranker\n", encoding="utf-8"
    )
    if ca is not None:
        override = folder / "compose.override.yaml"
        override.write_text(
            override.read_text(encoding="utf-8") + "  reranker:\n"
            "    environment:\n"
            "      SSL_CERT_FILE: /proxy-ca.crt\n"
            "    volumes:\n"
            "      - ./proxy-ca.crt:/proxy-ca.crt:ro\n",
            encoding="utf-8",
        )
    with rounds.round("리랭커를 켠 채 bash manage.sh up") as slot:
        began = time.monotonic()
        done = manage(bundle, "up")
        running = "rag-engine-reranker-1" in containers()
        slot.mark(
            measured=running,
            result=f"종료 {done.returncode}, {time.monotonic() - began:.0f}초",
        )
    done = manage(bundle, "status")
    with rounds.round("status 가 리랭커를 센다") as slot:
        words = listed(done.stdout, "rag-engine").get("reranker", "")
        counted = bool(words) and "세지 않습니다" not in words
        slot.mark(measured=counted, result=f"종료 {done.returncode}, reranker {words}")


def check_down(bundle: Path, rounds: Rounds, *, label: str, docker_config: Path | None) -> None:
    before_containers, before_volumes = containers(), volumes()
    done = manage(bundle, "down", docker_config=docker_config)
    with rounds.round(f"{label}: down 뒤에 컨테이너가 없고 볼륨과 네트워크가 남는다") as slot:
        after = containers()
        kept = volumes() == before_volumes and len(before_volumes) > 0
        slot.mark(
            measured=done.returncode == 0
            and len(before_containers) > 0
            and not after
            and kept
            and network_exists(),
            result=f"종료 {done.returncode}, 컨테이너 {len(before_containers)}→{len(after)}, "
            f"볼륨 {len(before_volumes)}→{len(volumes())}, 네트워크 {network_exists()}",
        )
    if done.returncode != 0:
        print((done.stdout + done.stderr)[-4000:])


def check_left_over(bundle: Path, rounds: Rounds) -> None:
    """리랭커를 켠 채 `.env` 의 프로필 줄을 지우고, 컨테이너를 멈추고 네트워크까지 지운 뒤 끈다."""
    done = manage(bundle, "up")
    env = bundle / "rag-engine" / ".env"
    text = env.read_text(encoding="utf-8")
    env.write_text(text.replace("COMPOSE_PROFILES=reranker\n", ""), encoding="utf-8")
    ids = lines_of(["docker", "ps", "-q", "--filter", "label=com.docker.compose.project"])
    up_real.run(["docker", "stop", *ids], timeout=600)
    up_real.run(["docker", "network", "rm", up_real.NETWORK])
    before = containers()
    down = manage(bundle, "down")
    label = "프로필 줄을 지우고 컨테이너를 멈춘 채 네트워크가 없어도 down 이 모두 지운다"
    with rounds.round(label) as slot:
        after = containers()
        had = "rag-engine-reranker-1" in before
        slot.mark(
            measured=done.returncode == 0
            and had
            and down.returncode == 0
            and not after
            and not network_exists(),
            result=f"종료 {down.returncode}, 컨테이너 {len(before)}→{len(after)} {after}",
        )
    env.write_text(text, encoding="utf-8")


def check_after_down(bundle: Path, rounds: Rounds) -> None:
    done = manage(bundle, "status")
    with rounds.round("내린 뒤의 status 는 1 이고 모두 '컨테이너가 없습니다'") as slot:
        words = {word for side in SIDES for word in listed(done.stdout, side).values()}
        slot.mark(
            measured=done.returncode == 1 and words == {"문제: 컨테이너가 없습니다"},
            result=f"종료 {done.returncode}, {words}",
        )
    up_real.run(["docker", "network", "rm", up_real.NETWORK])
    down = manage(bundle, "down")
    with rounds.round("네트워크가 없어도 down 이 된다") as slot:
        slot.mark(
            measured=down.returncode == 0 and not network_exists(),
            result=f"종료 {down.returncode}, 네트워크 {network_exists()}",
        )
    done = manage(bundle, "status")
    with rounds.round("네트워크가 없으면 status 가 알리고 만들지 않는다") as slot:
        text = section(done.stdout, f"잇는 네트워크 ({up_real.NETWORK})")
        slot.mark(
            measured="네트워크가 없습니다" in text and not network_exists(),
            result=text.strip(),
        )


def check_old_compose(bundle: Path, rounds: Rounds, old: Path) -> None:
    done = manage(bundle, "up")
    if done.returncode != 0:
        print((done.stdout + done.stderr)[-4000:])
    version = subprocess.run(
        ["docker", "compose", "version", "--short"],
        env={**os.environ, "DOCKER_CONFIG": str(old)},
        capture_output=True,
        text=True,
        check=False,
    ).stdout.strip()
    done = manage(bundle, "status", docker_config=old)
    with rounds.round(f"Compose {version} 의 status") as slot:
        slot.mark(
            measured=version == "2.20.2" and done.returncode == 0 and not problems(done.stdout),
            result=f"종료 {done.returncode}, 문제 {problems(done.stdout)}",
        )
    check_down(bundle, rounds, label=f"Compose {version}", docker_config=old)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--keep", action="store_true")
    parser.add_argument("--skip-build", action="store_true")
    parser.add_argument("--ca-bundle", type=Path)
    parser.add_argument("--compose-old", type=Path, required=True)
    args = parser.parse_args()

    up_real.preflight()
    print("engine", up_real.run(["docker", "version", "--format", "{{.Server.Version}}"]).strip())
    print("compose", up_real.run(["docker", "compose", "version", "--short"]).strip())
    print("agent-os", up_real.run(["git", "rev-parse", "--short", "HEAD"]).strip())
    if not args.skip_build:
        up_real.build_images(args.ca_bundle)

    rounds = Rounds()
    work = Path(tempfile.mkdtemp(prefix="stop-status-real-"))
    bundle = work / "reference"
    try:
        up_real.lay_out(work)
        shutil.copy(up_real.LOCK, bundle / "rag-engine.lock")
        up_real.fill_agent_os(bundle / "agent-os")
        up_real.fill_rag_engine(bundle / "rag-engine")
        if args.ca_bundle is not None:
            up_real.trust_proxy_in_embedding(bundle / "rag-engine", args.ca_bundle)
        print("두 폴더를 채웠다", flush=True)
        if check_up_and_status(bundle, rounds):
            check_stopped(bundle, rounds)
            check_reranker(bundle, rounds, args.ca_bundle)
            check_down(bundle, rounds, label="리랭커를 켠 채", docker_config=None)
            check_after_down(bundle, rounds)
            check_left_over(bundle, rounds)
            check_old_compose(bundle, rounds, args.compose_old)
    finally:
        if args.keep:
            print("남긴 작업 폴더:", work)
        else:
            up_real.clean_up(bundle)
            shutil.rmtree(work)
    for entry in rounds.entries:
        mark = "측정" if entry.measured else "측정 아님"
        print(f"[{mark}] {entry.label}: {entry.result}")
    print(rounds.summary().split("\n")[0])
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(main())
