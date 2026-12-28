"""ADR 0072 가 명세에 넘긴 측정 둘을 잰다. 두 묶음을 잇는 모양이 Compose 2.20.2 에서 서는지와,
`compose.override.yaml` 이 파일을 손으로 고르면 저절로 실리지 않는지다.

재는 모양. Compose 프로젝트 둘이 따로 돈다. 하나는 `serve` 와 `postgres`, 다른 하나는 `server` 와
`postgres` 다(진짜 두 구성 파일처럼 서비스마다의 `networks:` 줄이 없고 `default` 네트워크 하나만
쓴다). 바깥에서 만든 Docker 네트워크 하나에 `serve` 와 `server` 만 붙이는 작은 파일("잇는 파일")을
구성 파일 위에 얹는다. `server` 는 그 네트워크에서 별칭 `rag-engine` 으로 보인다. 컨테이너는
busybox 이고 8000 번에서 자기 이름을 답한다.

회차와 표지. Compose 실행 파일마다 돈다.
- join(-f): 잇는 파일을 `-f` 로 고른다. 표지는 `serve` 가 자기 `default` 와 잇는 네트워크 둘 다에
  붙었고 잇는 네트워크에 붙은 컨테이너가 꼭 둘인 것이다. 그 뒤 여섯을 본다. `serve` 가
  `rag-engine` 으로 `server` 에 닿는다. `serve` 가 자기 `postgres` 에 그대로 닿는다. `server` 가
  자기 `postgres` 에 그대로 닿는다. 이쪽 `postgres` 는 `rag-engine` 을 찾지 못하고(같은 컨테이너에서
  `serve` 는 찾는다. wget 이 도는 것의 대조다), 저쪽 `postgres` 는 `serve` 를 찾지 못한다(같은
  컨테이너에서 `server` 는 찾는다). 한쪽을 `down` 해도 네트워크와 저쪽 컨테이너가 남고, 다시 `up`
  하면 다시 닿는다.
- join(COMPOSE_FILE): 같은 것을 `-f` 없이, 그 폴더에서 `COMPOSE_FILE` 환경 변수로 고른다. 파일
  사이 구분자는 리눅스의 `:` 다.
- default 빼기(대조): 잇는 파일이 `serve` 의 네트워크에 `default` 를 적지 않으면 `serve` 가 자기
  `postgres` 를 잃는다. 표지는 그 상태에서도 `serve` 가 `rag-engine` 에는 닿는 것이다(잇는 파일이
  실렸다는 뜻이다).
- override: 폴더에 `compose.override.yaml` 을 두고 `config` 로 본다. 아무것도 고르지 않으면 실린다
  (대조). `-f` 나 `COMPOSE_FILE` 로 다른 파일만 고르면 실리지 않는다. 함께 적으면 실린다.
- 진짜 파일: 이 저장소의 `deploy/standalone/compose.yaml`(`--agent-os-rev` 의 커밋)과 문서 검색
  서버의 구성 파일(`--rag-compose` 의 경로)을 읽어, 위 모양이 깔고 가는 전제를 본다. 서비스
  `serve`/`server` 가 있고, 어느 서비스에도 `networks:` 줄이 없고, 최상위 네트워크가 `default`
  하나다. 대조는 잇는 파일을 같은 읽기로 읽으면 `networks:` 줄이 잡히는 것이다.
- 최소 판: 넘겨받은 Compose 실행 파일 가운데 판이 꼭 2.20.2 인 것이 하나도 없으면 측정이 아니다.

못 보는 것. `.env` 파일에 `COMPOSE_FILE` 을 적는 길(환경 변수로만 본다. `.env` 로는 손으로 봤고
README 에 적었다). Docker Engine 의 판은 고르지 않는다(돈 기계의 데몬 판을 찍기만 한다. 최소 판
28.3.3 은 그 판의 데몬을 띄운 기계에서 돌려 README 에 적었다). 진짜 두 묶음을 띄운 것이 아니라
busybox 다. 윈도의 구분자 `;`.

다시 돌리기: 저장소 루트에서
`uv run python .scratch/deploy-package/probes/join_shape/probe.py --compose <2.20.2 실행 파일>
--compose "docker compose" --agent-os-rev <이 저장소의 커밋> --rag-compose <문서 검색 서버의
compose.yaml>`. 이 저장소의 구성 파일은 작업 트리가 아니라 그 커밋에서 꺼낸다. Docker 가 떠 있어야
하고 `busybox:1.36` 을 받는다. 만든 것은 `dpp-probe-` 로 시작하는 컨테이너와 네트워크, 임시 폴더
하나이고 끝에 지운다. 컨테이너나 네트워크나 임시 폴더가 남으면 종료 코드 1 이다.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import secrets
import shlex
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

import yaml

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT))

from tools.probe_kit import Rounds  # noqa: E402

IMAGE = "busybox:1.36"
MINIMUM = "2.20.2"
PREFIX = "dpp-probe-"

STUB = """name: {project}
services:
  {front}:
    image: {image}
    command: sh -c "mkdir /w; echo {project}-{front} > /w/index.html; httpd -f -p 8000 -h /w"
    stop_grace_period: 1s
  postgres:
    image: {image}
    command: sh -c "mkdir /w; echo {project}-postgres > /w/index.html; httpd -f -p 8000 -h /w"
    stop_grace_period: 1s
networks:
  default:
    enable_ipv6: false
"""

JOIN = """services:
  {front}:
    networks:
{default}      doc-search:{alias}
networks:
  doc-search:
    name: {network}
    external: true
"""

OVERRIDE = """services:
  serve:
    labels:
      dpp.probe.override: "yes"
"""

# 잇는 파일이 `serve`/`server` 의 네트워크 목록에 적는 `default` 줄. 대조 회차는 이 줄을 뺀다.
DEFAULT_LINE = "      default: {}\n"
NO_DEFAULT_LINE = ""


@dataclass(frozen=True)
class Layout:
    """회차 하나가 쓰는 폴더와 이름. 폴더 둘이 나란히 있고 잇는 파일은 그 옆 폴더에 있다."""

    base: Path
    aos: str
    rag: str
    network: str

    @property
    def a(self) -> Path:
        return self.base / "a"

    @property
    def b(self) -> Path:
        return self.base / "b"


def run(
    args: list[str], cwd: Path | None = None, env: dict[str, str] | None = None
) -> subprocess.CompletedProcess[str]:
    merged = None if env is None else {**os.environ, **env}
    return subprocess.run(
        args, cwd=cwd, env=merged, capture_output=True, text=True, timeout=180, check=False
    )


def must(result: subprocess.CompletedProcess[str]) -> str:
    if result.returncode != 0:
        raise RuntimeError(
            f"{result.args!r} 가 {result.returncode} 로 끝났다: {result.stderr[-400:]}"
        )
    return result.stdout


class Call(Protocol):
    """잇는 파일을 고른 채 그 폴더에서 Compose 를 부르는 길 하나."""

    def __call__(
        self, compose: list[str], folder: Path, *rest: str
    ) -> subprocess.CompletedProcess[str]: ...


class Config(Protocol):
    """파일 목록을 고른 채 그 폴더에서 `config --format json` 을 부르는 길 하나."""

    def __call__(
        self, compose: list[str], folder: Path, files: list[str]
    ) -> subprocess.CompletedProcess[str]: ...


def call_with_f(compose: list[str], folder: Path, *rest: str) -> subprocess.CompletedProcess[str]:
    """구성 파일과 잇는 파일을 `-f` 둘로 고른다."""
    join = f"../join/{folder.name}.yaml"
    return run([*compose, "-f", "compose.yaml", "-f", join, *rest], cwd=folder)


def call_with_env(compose: list[str], folder: Path, *rest: str) -> subprocess.CompletedProcess[str]:
    """`-f` 없이 `COMPOSE_FILE` 환경 변수로 고른다. 구분자는 리눅스의 `:` 다."""
    env = {"COMPOSE_FILE": f"compose.yaml:../join/{folder.name}.yaml"}
    return run([*compose, *rest], cwd=folder, env=env)


def lay_out(base: Path, default_line: str) -> Layout:
    token = secrets.token_hex(3)
    layout = Layout(base, f"{PREFIX}aos-{token}", f"{PREFIX}rag-{token}", f"{PREFIX}join-{token}")
    (base / "join").mkdir(parents=True)
    for folder, project, front, alias in (
        (layout.a, layout.aos, "serve", " {}"),
        (layout.b, layout.rag, "server", "\n        aliases: [rag-engine]"),
    ):
        folder.mkdir()
        (folder / "compose.yaml").write_text(
            STUB.format(project=project, front=front, image=IMAGE), encoding="utf-8"
        )
        (base / "join" / f"{folder.name}.yaml").write_text(
            JOIN.format(front=front, default=default_line, alias=alias, network=layout.network),
            encoding="utf-8",
        )
    return layout


def fetch(container: str, host: str) -> tuple[int, str]:
    """컨테이너 안에서 `host:8000` 을 받는다. 종료 코드와, 표준 출력과 오류 글을 합친 글."""
    result = run(
        ["docker", "exec", container, "wget", "-q", "-T", "3", "-O", "-", f"http://{host}:8000/"]
    )
    return result.returncode, (result.stdout + result.stderr).strip()


def attached(network: str) -> list[str]:
    out = must(run(["docker", "network", "inspect", network, "--format", "{{json .Containers}}"]))
    loaded: object = json.loads(out)
    if not isinstance(loaded, dict):
        raise RuntimeError(f"네트워크 {network} 의 컨테이너 목록을 읽지 못했다: {out[:200]}")
    names: list[str] = []
    for value in loaded.values():
        if isinstance(value, dict) and isinstance(name := value.get("Name"), str):
            names.append(name)
    return sorted(names)


def networks_of(container: str) -> list[str]:
    out = must(
        run(["docker", "inspect", container, "--format", "{{json .NetworkSettings.Networks}}"])
    )
    loaded: object = json.loads(out)
    return sorted(str(key) for key in loaded) if isinstance(loaded, dict) else []


def check_join(layout: Layout, compose: list[str], call: Call) -> str:
    """두 프로젝트를 띄우고 표지와 여섯을 본다. 어긋난 것을 모아 돌려준다. 없으면 빈 글이다."""
    must(run(["docker", "network", "create", "--driver", "bridge", layout.network]))
    must(call(compose, layout.a, "up", "-d"))
    must(call(compose, layout.b, "up", "-d"))
    serve, server = f"{layout.aos}-serve-1", f"{layout.rag}-server-1"
    aos_pg, rag_pg = f"{layout.aos}-postgres-1", f"{layout.rag}-postgres-1"

    # 표지. 재려는 상황(serve 가 두 네트워크에, 잇는 네트워크에는 꼭 둘)이 났는가.
    if networks_of(serve) != sorted([f"{layout.aos}_default", layout.network]):
        raise RuntimeError(f"표지 없음: serve 의 네트워크가 {networks_of(serve)}")
    if attached(layout.network) != sorted([serve, server]):
        raise RuntimeError(f"표지 없음: 잇는 네트워크에 붙은 것이 {attached(layout.network)}")

    wrong: list[str] = []

    def expect(label: str, got: tuple[int, str], code: int, text: str) -> None:
        if got[0] != code or text not in got[1]:
            wrong.append(f"{label}: 종료 {got[0]}, {got[1][:120]!r}")

    expect("serve→rag-engine", fetch(serve, "rag-engine"), 0, f"{layout.rag}-server")
    expect("serve→자기 postgres", fetch(serve, "postgres"), 0, f"{layout.aos}-postgres")
    expect("server→자기 postgres", fetch(server, "postgres"), 0, f"{layout.rag}-postgres")
    expect("이쪽 postgres→serve(대조)", fetch(aos_pg, "serve"), 0, f"{layout.aos}-serve")
    expect("이쪽 postgres→rag-engine", fetch(aos_pg, "rag-engine"), 1, "bad address")
    expect("저쪽 postgres→server(대조)", fetch(rag_pg, "server"), 0, f"{layout.rag}-server")
    expect("저쪽 postgres→serve", fetch(rag_pg, "serve"), 1, "bad address")

    must(call(compose, layout.a, "down"))
    if attached(layout.network) != [server]:
        wrong.append(f"한쪽 down 뒤 잇는 네트워크에 붙은 것이 {attached(layout.network)}")
    must(call(compose, layout.a, "up", "-d"))
    expect("다시 up 뒤 serve→rag-engine", fetch(serve, "rag-engine"), 0, f"{layout.rag}-server")
    return "; ".join(wrong)


def check_default_omitted(layout: Layout, compose: list[str]) -> str:
    for folder in (layout.a, layout.b):
        must(call_with_f(compose, folder, "up", "-d"))
    serve = f"{layout.aos}-serve-1"
    reached = fetch(serve, "rag-engine")
    if reached[0] != 0 or f"{layout.rag}-server" not in reached[1]:
        raise RuntimeError(f"표지 없음: 잇는 파일이 실리지 않았다. {reached}")
    own = fetch(serve, "postgres")
    if own[0] == 1 and "bad address" in own[1]:
        return ""
    return f"default 를 뺐는데 serve→자기 postgres 가 종료 {own[0]}, {own[1][:120]!r}"


def config_with_f(
    compose: list[str], folder: Path, files: list[str]
) -> subprocess.CompletedProcess[str]:
    chosen = [part for name in files for part in ("-f", name)]
    return run([*compose, *chosen, "config", "--format", "json"], cwd=folder)


def config_with_env(
    compose: list[str], folder: Path, files: list[str]
) -> subprocess.CompletedProcess[str]:
    env = {"COMPOSE_FILE": ":".join(files)}
    return run([*compose, "config", "--format", "json"], cwd=folder, env=env)


def override_loaded(result: subprocess.CompletedProcess[str]) -> bool:
    """`config --format json` 이 낸 serve 의 라벨에 override 가 단 라벨이 있는가."""
    loaded: object = json.loads(must(result))
    services = loaded.get("services") if isinstance(loaded, dict) else None
    serve = services.get("serve") if isinstance(services, dict) else None
    labels = serve.get("labels") if isinstance(serve, dict) else None
    return isinstance(labels, dict) and labels.get("dpp.probe.override") == "yes"


def check_override(layout: Layout, compose: list[str]) -> str:
    (layout.a / "compose.override.yaml").write_text(OVERRIDE, encoding="utf-8")
    nothing_chosen = run([*compose, "config", "--format", "json"], cwd=layout.a)
    if not override_loaded(nothing_chosen):
        raise RuntimeError("표지 없음: 아무것도 고르지 않았는데 override 가 실리지 않았다")
    without = ["compose.yaml", "../join/a.yaml"]
    full = ["compose.yaml", "compose.override.yaml", "../join/a.yaml"]
    ways: tuple[tuple[str, Config], ...] = (
        ("-f", config_with_f),
        ("COMPOSE_FILE", config_with_env),
    )
    wrong: list[str] = []
    for way, config in ways:
        if override_loaded(config(compose, layout.a, without)):
            wrong.append(f"{way} 로 다른 파일만 골랐는데 override 가 실렸다")
        if not override_loaded(config(compose, layout.a, full)):
            wrong.append(f"{way} 에 함께 적었는데 override 가 실리지 않았다")
    return "; ".join(wrong)


def service_networks(text: str) -> tuple[list[str], list[str], list[str]]:
    """구성 파일 글에서 서비스 이름, `networks:` 줄이 있는 서비스, 최상위 네트워크 이름."""
    loaded: object = yaml.safe_load(text)
    if not isinstance(loaded, dict):
        raise RuntimeError("구성 파일이 매핑이 아니다")
    services = loaded.get("services")
    networks = loaded.get("networks")
    if not isinstance(services, dict):
        raise RuntimeError("구성 파일에 services 가 없다")
    names = sorted(str(name) for name in services)
    with_networks = sorted(
        str(name)
        for name, body in services.items()
        if isinstance(body, dict) and "networks" in body
    )
    top = sorted(str(name) for name in networks) if isinstance(networks, dict) else []
    return names, with_networks, top


def check_real_files(rev: str, rag_compose: Path) -> str:
    commit = must(run(["git", "rev-parse", rev], cwd=ROOT)).strip()
    ours = must(run(["git", "show", f"{commit}:deploy/standalone/compose.yaml"], cwd=ROOT))
    theirs = rag_compose.read_text(encoding="utf-8")
    digest = hashlib.sha256(theirs.encode("utf-8")).hexdigest()
    print(f"진짜 파일: agent-os {commit}, 문서 검색 서버 sha256 {digest}")
    control = JOIN.format(front="serve", default=DEFAULT_LINE, alias=" {}", network="x")
    if service_networks(control)[1] != ["serve"]:
        raise RuntimeError("표지 없음: 대조(잇는 파일)에서 networks 줄을 잡지 못했다")
    wrong: list[str] = []
    for label, text, front in (("agent-os", ours, "serve"), ("문서 검색 서버", theirs, "server")):
        names, with_networks, top = service_networks(text)
        if front not in names:
            wrong.append(f"{label}: 서비스 {front} 가 없다")
        if with_networks:
            wrong.append(f"{label}: networks 줄이 있는 서비스 {with_networks}")
        if top != ["default"]:
            wrong.append(f"{label}: 최상위 네트워크가 {top}")
    return "; ".join(wrong)


def clean() -> list[str]:
    """`dpp-probe-` 로 시작하는 컨테이너와 네트워크를 지우고, 남은 것의 이름을 돌려준다."""
    listed = run(["docker", "ps", "-aq", "--filter", f"name={PREFIX}"]).stdout.split()
    if listed:
        run(["docker", "rm", "-f", *listed])
    nets = run(["docker", "network", "ls", "-q", "--filter", f"name={PREFIX}"]).stdout.split()
    if nets:
        run(["docker", "network", "rm", *nets])
    left = run(["docker", "ps", "-a", "--filter", f"name={PREFIX}", "--format", "{{.Names}}"])
    left_nets = run(
        ["docker", "network", "ls", "--filter", f"name={PREFIX}", "--format", "{{.Name}}"]
    )
    return (left.stdout + left_nets.stdout).split()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--compose", action="append", required=True, help="Compose 를 부르는 명령")
    parser.add_argument("--rag-compose", type=Path, required=True)
    parser.add_argument("--agent-os-rev", required=True, help="구성 파일을 꺼낼 이 저장소의 커밋")
    args = parser.parse_args()
    composes: list[str] = args.compose
    rag_compose: Path = args.rag_compose
    rev: str = args.agent_os_rev

    engine = must(run(["docker", "version", "--format", "{{.Server.Version}}"])).strip()
    must(run(["docker", "pull", "-q", IMAGE]))
    print(f"Docker Engine {engine}")
    rounds = Rounds()
    versions: list[str] = []
    base = Path(tempfile.mkdtemp(prefix="dpp-probe-"))
    try:
        for index, command in enumerate(composes):
            compose = shlex.split(command)
            version = must(run([*compose, "version", "--short"])).strip().removeprefix("v")
            versions.append(version)
            print(f"Compose {version}: {command}")
            calls: tuple[tuple[str, Call], ...] = (
                ("join(-f)", call_with_f),
                ("join(COMPOSE_FILE)", call_with_env),
            )
            for label, call in calls:
                with rounds.round(f"{version} {label}") as current:
                    layout = lay_out(base / f"{index}-{label}", DEFAULT_LINE)
                    wrong = check_join(layout, compose, call)
                    current.mark(measured=True, result=wrong or "기대대로")
                clean()
            with rounds.round(f"{version} default 빼기") as current:
                layout = lay_out(base / f"{index}-nodefault", NO_DEFAULT_LINE)
                must(run(["docker", "network", "create", layout.network]))
                wrong = check_default_omitted(layout, compose)
                current.mark(measured=True, result=wrong or "기대대로")
            clean()
            with rounds.round(f"{version} override") as current:
                layout = lay_out(base / f"{index}-override", DEFAULT_LINE)
                wrong = check_override(layout, compose)
                current.mark(measured=True, result=wrong or "기대대로")
        with rounds.round("진짜 파일") as current:
            current.mark(measured=True, result=check_real_files(rev, rag_compose) or "기대대로")
        rounds.record(
            f"최소 판 {MINIMUM}",
            measured=MINIMUM in versions,
            result="기대대로" if MINIMUM in versions else f"돈 판은 {versions}",
        )
    finally:
        left = clean()
        shutil.rmtree(base, ignore_errors=True)
    print(rounds.summary())
    for entry in rounds.measured:
        print(f"  {entry.label}: {entry.result}")
    if left or base.exists():
        print(f"지우지 못한 것: {left} {base if base.exists() else ''}")
        return 1
    if any(entry.result != "기대대로" for entry in rounds.measured):
        return 1
    return rounds.exit_code()


if __name__ == "__main__":
    raise SystemExit(main())
