"""통합 배포의 검색 토큰 잇기와 상태 보기의 검색 토큰 칸을 진짜 Docker 로 본다(티켓 08).

두 묶음은 `up_real` 프로브(티켓 03)가 적은 차례로 채우고 그 프로브의 함수를 그대로 부른다. 위젯
테스트 페이지의 키와 설정 파일 둘도 그 차례로 손으로 채운다.

보는 것:

1. 켠 뒤 `status` 는 "잇지 않았습니다"이고 0 이다.
2. `link-search` 가 0 이고 `.env` 에 `Bearer <토큰>` 줄이 생기며 `serve` 와 `worker` 가 다시
   만들어져 그 값을 받는다. `status` 는 "이어져 있습니다"이고, `worker` 컨테이너에서 보낸 같은
   확인도 200 이다.
3. 다시 치면 토큰이 그대로이고 "이미 이어져 있습니다"다.
4. 문서 검색 서버에서 토큰을 바꿔 옛 것을 회수하면 `status` 는 "거부됐습니다"와 1, `link-search` 는
   1 이며 `--replace` 를 붙이면 풀린다.
5. `.env` 의 토큰 줄이 없는데 서버에 같은 이름의 토큰이 있으면 1 이고 `--replace` 를 알리며, 붙이면
   풀린다.
6. `.env` 에 `HTTP_PROXY` 만 더하면 `link-search --replace` 는 아무것도 바꾸지 않고 1 이고,
   `NO_PROXY` 에 `rag-engine` 을 더하면 `link-search` 가 0 이다. 아직 다시 만들지 않은 `serve` 가
   아니라 지금 `.env` 를 보는 것이다. `NO_PROXY` 에 `rag-engine` 만 있으면 `serve` 의 상태 확인
   (`127.0.0.1:8000/health`)이 프록시로 가 실패하고, `127.0.0.1` 도 더한 대조에서는 건강하다.
7. 문서 검색 서버를 멈추면 `link-search` 는 `up` 을 알리고 1, `status` 는 "확인하지 못했습니다"다.
8. 잇는 네트워크에서 `server` 를 떼면 `status` 는 "닿지 못했습니다"와 1 이고, `up` 이 다시 잇는다.
9. `manage.sh` 가 낸 모든 화면에 토큰이 없고, 그 명령이 도는 동안 훑은 프로세스 목록
   (`/proc/*/cmdline`)에도 없다.
10. 보증하는 최소 판(Compose 2.20.2)에서도 `link-search --replace` 와 `status` 가 0 이다
    (`--compose-old`).

**표지.** 종료 코드와 함께 화면의 그 줄, `.env` 의 값의 바뀜, 컨테이너 ID 의 바뀜을 본다. 채비와
다시 맞추는 회차, 그리고 6 에서 `NO_PROXY` 를 더해 0 을 기대하는 두 회차는 종료 코드만 본다. 상태
확인이 프록시로 간 것은 건강 기록의 이름 풀기 실패(`Errno -2`, `-3`)로 본다. `127.0.0.1` 은 이름을
풀지 않으므로, 그 실패는 없는 이름(`proxy.invalid`)으로 간 것이다. 9 의 프로세스 목록은 `manage.sh`
를 부르는 동안에만 훑고(프로브 자신이 치는 명령은 보지 않는다), `create-reader-token` 과 확인
프로그램의 명령줄을 실제로 봤을 때에만 측정이다.

**못 보는 것.** 421, 500, 답 없이 끊김(시험이 본다), Docker Engine 28.3.3, root 가 아닌
계정, 진짜 검색(티켓 13), `/proc` 를 훑는 틈 사이에 뜨고 진 프로세스.

**필요한 것.** `up_real` 과 같다. `--compose-old` 에 Compose 2.20.2 의 실행 파일이 든
`DOCKER_CONFIG` 폴더(`cli-plugins/docker-compose`)를 준다. 없으면 10 은 측정 아님이다.

**다시 돌리기.** 저장소 루트에서
`uv run python .scratch/deploy-package/probes/link_search_real/probe.py --compose-old <폴더>`.
바깥 통신을 가로채는 프록시가 있으면 `--ca-bundle <파일>`. `--skip-build` 는 `up_real` 이 지은
이미지를 그대로 쓴다. 비밀 값은 출력에 싣지 않는다.
"""

from __future__ import annotations

import argparse
import importlib.util
import os
import shutil
import subprocess
import sys
import tempfile
import threading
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

LINKED = "이어져 있습니다."


class Watch:
    """`with` 안에 있는 동안 `/proc/*/cmdline` 을 거듭 읽어 본 명령줄을 `seen` 에 모은다."""

    def __init__(self, seen: set[str]) -> None:
        self.seen = seen
        self._stop = threading.Event()
        self._thread = threading.Thread(target=self._watch, daemon=True)

    def _watch(self) -> None:
        while not self._stop.is_set():
            for entry in os.scandir("/proc"):
                if not entry.name.isdigit():
                    continue
                try:
                    raw = Path(entry.path, "cmdline").read_bytes()
                except OSError:
                    continue
                self.seen.add(raw.decode("utf-8", "replace"))
            time.sleep(0.005)

    def __enter__(self) -> Watch:
        self._thread.start()
        return self

    def __exit__(self, *_: object) -> None:
        self._stop.set()
        self._thread.join(timeout=10)


class World:
    """띄운 묶음. 본 토큰과 화면의 글을 모아 끝에 새지 않았는지 본다."""

    def __init__(self, bundle: Path) -> None:
        self.bundle = bundle
        self.tokens: set[str] = set()
        self.screens: list[str] = []
        self.commands: set[str] = set()

    def manage(
        self, *args: str, docker_config: Path | None = None
    ) -> subprocess.CompletedProcess[str]:
        env = {key: value for key, value in os.environ.items() if not key.startswith("COMPOSE_")}
        if docker_config is not None:
            env["DOCKER_CONFIG"] = str(docker_config)
        with Watch(self.commands):
            done = subprocess.run(
                ["bash", "manage.sh", *args],
                cwd=self.bundle,
                env=env,
                stdin=subprocess.DEVNULL,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=1800,
                check=False,
            )
        self.screens.append(done.stdout + done.stderr)
        token = self.token()
        if token:
            self.tokens.add(token)
        return done

    def env_path(self) -> Path:
        return self.bundle / "agent-os" / ".env"

    def token(self) -> str:
        prefix = "DOC_SEARCH_AUTHORIZATION=Bearer "
        lines = self.env_path().read_text(encoding="utf-8").splitlines()
        found = [line.removeprefix(prefix) for line in lines if line.startswith(prefix)]
        return found[0] if found else ""

    def add_lines(self, *lines: str) -> None:
        with self.env_path().open("a", encoding="utf-8") as env:
            env.write("".join(f"{line}\n" for line in lines))

    def drop_lines(self, *names: str) -> None:
        kept = [
            line
            for line in self.env_path().read_text(encoding="utf-8").splitlines()
            if line.split("=", 1)[0] not in names
        ]
        self.env_path().write_text("\n".join(kept) + "\n", encoding="utf-8")

    def revoke(self) -> None:
        """문서 검색 서버에서 직접 토큰을 바꿔 옛 것을 회수한다. 새 토큰은 버린다."""
        out = up_real.run(
            ["docker", "compose", "exec", "-T", "server", "rag-engine", "create-reader-token"]
            + ["agent-os", "--replace"],
            cwd=self.bundle / "rag-engine",
        )
        self.tokens.add(out.strip())


def section(out: str) -> str:
    return out.split("== 검색 토큰 ==\n")[-1].split("\n== ")[0].strip()


def tail(done: subprocess.CompletedProcess[str]) -> str:
    lines = (done.stdout + done.stderr).strip().splitlines()
    return f"종료 {done.returncode}: {lines[-1] if lines else ''}"[:300]


def problems(out: str) -> str:
    """상태 보기의 컨테이너 줄 가운데 문제인 것."""
    return ", ".join(" ".join(line.split()) for line in out.splitlines() if "문제:" in line)


def status_until_up(
    world: World, *, docker_config: Path | None = None
) -> tuple[subprocess.CompletedProcess[str], str]:
    """`link-search` 는 `up -d` 만 치고 건강을 기다리지 않는다. 방금 다시 만든 컨테이너가
    `starting` 인 동안의 상태 보기는 다시 친다. 처음에 본 문제 줄을 함께 돌려준다."""
    done = world.manage("status", docker_config=docker_config)
    first = problems(done.stdout)
    deadline = time.monotonic() + 180
    while "(starting)" in done.stdout and time.monotonic() < deadline:
        time.sleep(3)
        done = world.manage("status", docker_config=docker_config)
    return done, first


def status_is(world: World, rounds: Rounds, label: str, code: int, words: str) -> None:
    with rounds.round(label) as slot:
        done, first = status_until_up(world)
        seen = section(done.stdout)
        note = f", 처음의 문제 줄: {first}" if first else ""
        slot.mark(
            measured=done.returncode == code and words in seen,
            result=f"종료 {done.returncode}, {seen[:200]}{note}",
        )


def env_of(container: str) -> str:
    """컨테이너가 받은 토큰 칸의 값. 화면에 내지 않고 견주기만 한다."""
    out = up_real.run(
        ["docker", "inspect", container, "--format", "{{range .Config.Env}}{{println .}}{{end}}"]
    )
    prefix = "DOC_SEARCH_AUTHORIZATION="
    return next(
        (line.removeprefix(prefix) for line in out.splitlines() if line.startswith(prefix)), ""
    )


def check_program() -> str:
    text = (ROOT / "deploy" / "reference" / "manage.sh").read_text(encoding="utf-8")
    body = text.split("SEARCH_CHECK_PROGRAM <<'PY' || true\n", 1)[1]
    return body.split("\nPY\n", 1)[0]


def check_link(world: World, rounds: Rounds) -> None:
    status_is(world, rounds, "잇기 전의 status", 0, "잇지 않았습니다")

    before = {name: up_real.container_id(f"agent-os-{name}-1") for name in ("serve", "worker")}
    with rounds.round("link-search 가 토큰을 만들어 잇는다") as slot:
        done = world.manage("link-search")
        token = world.token()
        slot.mark(
            measured=done.returncode == 0 and "이었습니다" in done.stdout and bool(token),
            result=f"{tail(done)}, 토큰 길이 {len(token)}",
        )
    with rounds.round("serve 와 worker 가 다시 만들어지고 .env 의 값을 받았다") as slot:
        after = {name: up_real.container_id(f"agent-os-{name}-1") for name in before}
        got = [env_of(f"agent-os-{name}-1") == f"Bearer {world.token()}" for name in before]
        slot.mark(
            measured=all(before[name] != after[name] for name in before) and all(got),
            result=f"바뀜 {[before[n] != after[n] for n in before]}, 값 {got}",
        )
    status_is(world, rounds, "이은 뒤의 status", 0, LINKED)

    with rounds.round("worker 컨테이너에서 보낸 같은 확인") as slot:
        out = up_real.run(
            ["docker", "compose", "exec", "-T", "worker", "python", "-c", check_program()]
            + ["check", "http://rag-engine:8000/mcp"],
            cwd=world.bundle / "agent-os",
        )
        slot.mark(measured=out.strip() == "200", result=out.strip())

    with rounds.round("다시 치면 토큰이 그대로다") as slot:
        kept = world.token()
        done = world.manage("link-search")
        slot.mark(
            measured=done.returncode == 0
            and "이미 이어져 있습니다" in done.stdout
            and world.token() == kept,
            result=tail(done),
        )


def check_revoked(world: World, rounds: Rounds) -> None:
    world.revoke()
    status_is(world, rounds, "회수한 뒤의 status", 1, "거부됐습니다")
    with rounds.round("회수한 뒤 그냥 치면 401 이고 --replace 를 알린다") as slot:
        done = world.manage("link-search")
        slot.mark(
            measured=done.returncode == 1 and "(401)" in done.stderr and "--replace" in done.stderr,
            result=tail(done),
        )
    with rounds.round("--replace 로 풀린다") as slot:
        old = world.token()
        done = world.manage("link-search", "--replace")
        slot.mark(measured=done.returncode == 0 and world.token() != old, result=tail(done))
    status_is(world, rounds, "--replace 뒤의 status", 0, LINKED)

    world.drop_lines("DOC_SEARCH_AUTHORIZATION")
    with rounds.round(".env 가 비었는데 서버에 토큰이 있으면 1 이고 --replace 를 알린다") as slot:
        done = world.manage("link-search")
        slot.mark(
            measured=done.returncode == 1
            and "link-search --replace" in done.stderr
            and world.token() == "",
            result=" / ".join(done.stderr.strip().splitlines())[:300],
        )
    with rounds.round("그때 --replace 로 풀린다") as slot:
        done = world.manage("link-search", "--replace")
        slot.mark(measured=done.returncode == 0 and bool(world.token()), result=tail(done))


def check_proxy(world: World, rounds: Rounds) -> None:
    world.add_lines("HTTP_PROXY=http://user:secret-pw@proxy.invalid:3128")
    before = world.env_path().read_bytes()
    with rounds.round("HTTP_PROXY 만 있으면 아무것도 바꾸지 않는다") as slot:
        serve = up_real.container_id("agent-os-serve-1")
        done = world.manage("link-search", "--replace")
        slot.mark(
            measured=done.returncode == 1
            and "바깥 프록시" in done.stderr
            and "secret-pw" not in done.stdout + done.stderr
            and world.env_path().read_bytes() == before
            and up_real.container_id("agent-os-serve-1") == serve,
            result=tail(done),
        )
    status_is(world, rounds, "다시 만들지 않은 serve 의 확인은 그대로다", 0, LINKED)
    world.add_lines("NO_PROXY=rag-engine")
    with rounds.round("NO_PROXY 에 rag-engine 을 더하면 0 이다") as slot:
        done = world.manage("link-search")
        slot.mark(measured=done.returncode == 0, result=tail(done))
    with rounds.round("그때 serve 의 상태 확인(127.0.0.1)은 프록시로 가서 실패한다") as slot:
        time.sleep(20)
        log = up_real.run(
            ["docker", "inspect", "agent-os-serve-1", "--format", "{{json .State.Health}}"]
        )
        status = world.manage("status")
        # 기록의 글에는 프록시 주소가 실릴 수 있어 표지만 본다. 127.0.0.1 을 부르는 상태 확인이
        # 없는 이름(proxy.invalid)을 찾다 실패한 것이면 프록시로 간 것이다.
        went = ("Errno -2" in log or "Errno -3" in log) and '"Status":"healthy"' not in log
        seen = f"status 종료 {status.returncode}, {problems(status.stdout)}"
        slot.mark(
            measured=went and status.returncode == 1 and LINKED in section(status.stdout),
            result=f"상태 확인 실패 {went}, {seen}",
        )
    world.drop_lines("NO_PROXY")
    world.add_lines("NO_PROXY=rag-engine,127.0.0.1")
    with rounds.round("대조: NO_PROXY 에 127.0.0.1 도 있으면 serve 가 건강하다") as slot:
        done = world.manage("link-search")
        status, _ = status_until_up(world)
        slot.mark(
            measured=done.returncode == 0 and status.returncode == 0,
            result=f"link-search 종료 {done.returncode}, status 종료 {status.returncode}",
        )
    world.drop_lines("HTTP_PROXY", "NO_PROXY")
    with rounds.round("프록시 줄을 지우고 다시 맞춘다") as slot:
        done = world.manage("link-search")
        slot.mark(measured=done.returncode == 0, result=tail(done))


def check_stopped(world: World, rounds: Rounds) -> None:
    up_real.run(["docker", "stop", "rag-engine-server-1"])
    try:
        with rounds.round("문서 검색 서버를 멈추면 link-search 는 up 을 알린다") as slot:
            done = world.manage("link-search")
            slot.mark(
                measured=done.returncode == 1 and "bash manage.sh up" in done.stderr,
                result=tail(done),
            )
        status_is(world, rounds, "멈춘 동안의 status", 1, "server 가 떠 있지 않습니다")
    finally:
        up_real.run(["docker", "start", "rag-engine-server-1"])
    with rounds.round("다시 띄운 뒤의 up") as slot:
        done = world.manage("up")
        slot.mark(measured=done.returncode == 0, result=tail(done))


def check_disconnected(world: World, rounds: Rounds) -> None:
    up_real.run(["docker", "network", "disconnect", up_real.NETWORK, "rag-engine-server-1"])
    status_is(world, rounds, "네트워크에서 뗀 동안의 status", 1, "닿지 못했습니다")
    with rounds.round("up 이 다시 잇는다") as slot:
        done = world.manage("up")
        status, _ = status_until_up(world)
        slot.mark(
            measured=done.returncode == 0 and LINKED in section(status.stdout),
            result=f"up 종료 {done.returncode}, {section(status.stdout)[:100]}",
        )


def check_old_compose(world: World, rounds: Rounds, old: Path | None) -> None:
    with rounds.round("Compose 2.20.2 의 link-search --replace 와 status") as slot:
        if old is None:
            return
        env = {**os.environ, "DOCKER_CONFIG": str(old)}
        version = subprocess.run(
            ["docker", "compose", "version", "--short"],
            env=env,
            capture_output=True,
            text=True,
            timeout=60,
            check=False,
        ).stdout.strip()
        linked = world.manage("link-search", "--replace", docker_config=old)
        status, _ = status_until_up(world, docker_config=old)
        slot.mark(
            measured=version.lstrip("v") == "2.20.2"
            and linked.returncode == 0
            and status.returncode == 0
            and LINKED in section(status.stdout),
            result=f"{version}, {tail(linked)}, status 종료 {status.returncode}",
        )


def check_leaks(world: World, rounds: Rounds) -> None:
    tokens = {token for token in world.tokens if token}
    with rounds.round("화면에 토큰이 없다") as slot:
        leaked = sum(1 for token in tokens for screen in world.screens if token in screen)
        slot.mark(
            measured=len(tokens) >= 3 and leaked == 0,
            result=f"토큰 {len(tokens)}개, 화면 {len(world.screens)}개, 나온 것 {leaked}",
        )
    with rounds.round("프로세스 목록에 토큰이 없다") as slot:
        commands = list(world.commands)
        made = sum(1 for line in commands if "create-reader-token\0agent-os" in line)
        checks = sum(1 for line in commands if "\0check\0http://rag-engine:8000/mcp" in line)
        leaked = sum(1 for token in tokens for line in commands if token in line)
        seen = f"명령줄 {len(commands)}개(토큰 만들기 {made}, 확인 {checks})"
        slot.mark(
            measured=made > 0 and checks > 0 and leaked == 0,
            result=f"{seen}, 토큰이 든 것 {leaked}",
        )


def measure(bundle: Path, rounds: Rounds, old: Path | None) -> None:
    world = World(bundle)
    with rounds.round("bash manage.sh up") as slot:
        done = world.manage("up")
        slot.mark(measured=done.returncode == 0, result=tail(done))
    if done.returncode != 0:
        print((done.stdout + done.stderr)[-4000:])
        return
    check_link(world, rounds)
    check_revoked(world, rounds)
    check_proxy(world, rounds)
    check_stopped(world, rounds)
    check_disconnected(world, rounds)
    check_old_compose(world, rounds, old)
    check_leaks(world, rounds)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--keep", action="store_true")
    parser.add_argument("--skip-build", action="store_true")
    parser.add_argument("--ca-bundle", type=Path)
    parser.add_argument("--compose-old", type=Path)
    args = parser.parse_args()

    up_real.preflight()
    print("engine", up_real.run(["docker", "version", "--format", "{{.Server.Version}}"]).strip())
    print("compose", up_real.run(["docker", "compose", "version", "--short"]).strip())
    print("agent-os", up_real.run(["git", "rev-parse", "--short", "HEAD"]).strip(), flush=True)
    if not args.skip_build:
        up_real.build_images(args.ca_bundle)
        print("이미지 여섯을 지었다", flush=True)

    rounds = Rounds()
    work = Path(tempfile.mkdtemp(prefix="link-search-real-"))
    bundle = work / "reference"
    try:
        up_real.lay_out(work)
        shutil.copy(up_real.LOCK, bundle / "rag-engine.lock")
        up_real.fill_agent_os(bundle / "agent-os")
        up_real.fill_rag_engine(bundle / "rag-engine")
        if args.ca_bundle is not None:
            up_real.trust_proxy_in_embedding(bundle / "rag-engine", args.ca_bundle)
        print("두 폴더를 손의 차례대로 채웠다", flush=True)
        measure(bundle, rounds, args.compose_old)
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
