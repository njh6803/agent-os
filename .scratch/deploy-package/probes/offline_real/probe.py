"""통합 배포의 폐쇄망 반입 돕기를 진짜 Docker 로 끝까지 본다(deploy-package 티켓 10).

차례는 넷이다.

1. **손으로 친 결과.** 두 단독 배포 안내의 반입 절차(Agent OS 안내 9절, 문서 검색 서버 안내 12절)의
   셸 블록을 안내에서 꺼내 그대로 친다. 붙이는 이름과 `compose.override.yaml` 의 내용이 견줄
   기준이다. 모델 폴더를 묶는 단계는 치지 않는다(안내는 묶음 전체를 띄운 뒤 묶게 한다. 여기서는
   이름과 내용만 견준다).
2. **모으기.** 새로 푼 묶음(`.env` 없음)에서 `bash manage.sh offline save` 를 친다. 임베딩 서버가
   모델을 받는다(약 2.2GiB).
3. **올리기.** 따로 띄운 두 번째 Docker 데몬에서 친다. 그 데몬은 이미지가 하나도 없고, 새 네트워크
   이름공간(`unshare -n`)에 있어 바깥으로 나가는 길이 없으며, 저장 방식을 overlay2 로 두어 첫 데몬
   (containerd)과 다르다. 새로 푼 묶음에 모은 폴더를 옮겨 `offline load` 를 친다.
4. **켜기.** 두 폴더를 `up_real` 프로브의 손 차례로 채우고 그 데몬에서 `bash manage.sh up` 을 친 뒤,
   임베딩 서버가 글을 벡터로 바꾸는지와 두 서버가 닿는지 본다.

**표지.** 회차마다 재려던 상황이 난 것을 본다. 막힌 것은 `docker pull` 과 바깥 주소 접속의 실패,
대조 실패는 이미지 수 0, 견주기는 안내가 만든 이름의 집합과 YAML 의 내용이다.

**못 보는 것.** 실제 다른 기계로 옮기는 것(파일 복사 대신 같은 디스크), Engine 28.3.3 과 Compose
2.20.2, root 가 아닌 계정, 윈도의 Git Bash, 검색 토큰과 질문, 리랭커를 켠 설치, 운영자의 인증서.

**필요한 것.** 리눅스, root, Docker Engine 28.3.3 이상과 Compose 2.20.2 이상, `unshare`, `nsenter`,
`curl`, openssl,
인터넷(GitHub Release, Docker Hub, ghcr.io, huggingface.co), 디스크 40GB 남짓, 메모리 12GB 남짓.

**프록시가 있는 기계.** `--ca-bundle` 을 주면, 모으기가 임베딩 서비스를 띄울 때만 `docker` 앞에 둔
끼움 스크립트가 그 임시 폴더에 인증 기관을 믿게 하는 `compose.override.yaml` 을 둔다. 제품의
명령은 고치지 않는다. 그 끼움은 다른 `docker` 호출을 그대로 넘긴다.

**다시 돌리기.** 저장소 루트에서 `uv run python .scratch/deploy-package/probes/offline_real/probe.py
--work <빈 폴더의 절대 경로>`. `--release` 로 Agent OS 의 판(기본 `v0.1.0-rc.11`)을 바꾼다.
`--keep` 을 주면 끝에 작업 폴더와 두 번째 데몬의 저장소를 남긴다.
"""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import os
import re
import shutil
import subprocess
import sys
import tarfile
import time
import urllib.request
from pathlib import Path
from types import ModuleType

import yaml

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT))

from tools.probe_kit import Rounds  # noqa: E402

MARKER = ".offline-real-probe"
SIDES = ("agent-os", "rag-engine")

# 새 네트워크 이름공간의 lo 는 꺼져 있다. `ip` 가 없는 기계에서도 켜지게 ioctl 로 켠다.
LOOPBACK_UP = """\
import fcntl, socket, struct
with socket.socket() as sock:
    name = struct.pack("16sh", b"lo", 0)
    flags = struct.unpack("16sh", fcntl.ioctl(sock, 0x8913, name))[1]
    fcntl.ioctl(sock, 0x8914, struct.pack("16sh", b"lo", flags | 1))
"""


def load_up_real() -> ModuleType:
    """앞 티켓의 프로브에서 두 폴더를 손으로 채우는 함수를 빌린다."""
    path = ROOT / ".scratch/deploy-package/probes/up_real/probe.py"
    spec = importlib.util.spec_from_file_location("up_real_probe", path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"읽지 못했다: {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


UP = load_up_real()


def shell(
    script: str, *, cwd: Path, env: dict[str, str] | None = None, timeout: float = 3600
) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["bash", "-euo", "pipefail", "-c", script],
        cwd=cwd,
        env={**os.environ, **(env or {})},
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
        check=False,
    )


def manage(
    bundle: Path, *args: str, env: dict[str, str] | None = None
) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["bash", "manage.sh", *args],
        cwd=bundle,
        env={**os.environ, **(env or {})},
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=3600,
        check=False,
    )


def tail(done: subprocess.CompletedProcess[str], size: int = 1500) -> str:
    return (done.stdout + done.stderr)[-size:]


# --- 채비 -----------------------------------------------------------------------------------


def download(url: str, to: Path) -> Path:
    with urllib.request.urlopen(url, timeout=600) as response, to.open("wb") as file:
        shutil.copyfileobj(response, file)
    return to


def extract(tarball: Path, into: Path) -> Path:
    into.mkdir(parents=True)
    with tarfile.open(tarball) as archive:
        archive.extractall(into, filter="data")
    (folder,) = into.iterdir()
    return folder


def releases(work: Path, release: str) -> tuple[Path, Path]:
    number = release.removeprefix("v")
    agent_os = download(
        f"https://github.com/njh6803/agent-os/releases/download/{release}/agent-os-{number}.tar.gz",
        work / "agent-os.tar.gz",
    )
    lock = dict(
        line.split("=", 1)
        for line in UP.LOCK.read_text(encoding="utf-8").splitlines()
        if line and not line.startswith("#")
    )
    rag = download(lock["RAG_ENGINE_BUNDLE_URL"], work / "rag-engine.tar.gz")
    if hashlib.sha256(rag.read_bytes()).hexdigest() != lock["RAG_ENGINE_BUNDLE_SHA256"]:
        raise RuntimeError("문서 검색 서버 묶음의 해시가 잠금 파일과 다르다")
    return agent_os, rag


def lay_out(at: Path, agent_os: Path, rag: Path) -> Path:
    """새로 푼 통합 배포의 묶음. 두 폴더에 `.env` 가 없다."""
    bundle = at / "reference"
    bundle.mkdir(parents=True)
    extract(agent_os, at / "aos").rename(bundle / "agent-os")
    extract(rag, at / "rag").rename(bundle / "rag-engine")
    shutil.copytree(ROOT / "deploy" / "reference" / "join", bundle / "join")
    shutil.copy(ROOT / "deploy" / "reference" / "manage.sh", bundle / "manage.sh")
    return bundle


# --- 1. 손으로 친 결과 -----------------------------------------------------------------------


def section(readme: Path, start: str, end: str) -> str:
    text = readme.read_text(encoding="utf-8")
    return text[text.index(start) : text.index(end)]


def blocks(part: str, language: str) -> list[str]:
    return re.findall(rf"```{language}\n(.*?)```", part, flags=re.DOTALL)


def by_hand(bundle: Path, rounds: Rounds) -> tuple[set[str], dict[str, object]]:
    """두 안내의 받는 쪽 셸 블록을 그대로 친다. 이름의 집합과 override 의 내용을 준다."""
    aos_part = section(bundle / "agent-os/README.md", "## 9. ", "## 10. ")
    rag_part = section(bundle / "rag-engine/README.md", "## 12. ", "## 13. ")
    names: set[str] = set()
    overrides: dict[str, object] = {}

    with rounds.round("손: Agent OS 안내 9절의 받는 쪽") as slot:
        done = shell(blocks(aos_part, "bash")[0], cwd=bundle / "agent-os")
        saved = (bundle / "agent-os/save.txt").read_text(encoding="utf-8").split()
        names |= set(saved)
        slot.mark(measured=done.returncode == 0 and bool(saved), result=f"{len(saved)}개")
        if done.returncode != 0:
            print(tail(done))
    overrides["agent-os"] = yaml.safe_load(blocks(aos_part, "yaml")[0])["services"]

    UP.fill_rag_engine(bundle / "rag-engine")
    with rounds.round("손: 문서 검색 서버 안내 12절의 받는 쪽") as slot:
        pull_and_tag, save = blocks(rag_part, "bash")[:2]
        script = pull_and_tag + save + 'printf "%s\\n" $IMAGES > names.txt\n'
        done = shell(script, cwd=bundle / "rag-engine")
        saved = (bundle / "rag-engine/names.txt").read_text(encoding="utf-8").split()
        names |= set(saved)
        slot.mark(measured=done.returncode == 0 and len(saved) == 7, result=f"{len(saved)}개")
        if done.returncode != 0:
            print(tail(done))
    overrides["rag-engine"] = yaml.safe_load(blocks(rag_part, "yaml")[0])["services"]
    for folder in ("agent-os", "rag-engine"):
        for file in (bundle / folder).glob("*.tar"):
            file.unlink()
    return names, overrides


# --- 2. 모으기 -------------------------------------------------------------------------------

SHIM = """#!/usr/bin/env bash
if [[ " $* " == *" up "* && " $* " == *" embedding "* ]]; then
  cp "$PROBE_CA" proxy-ca.crt && chmod 644 proxy-ca.crt
  printf '%s\\n' services: '  embedding:' '    environment:' \\
    '      SSL_CERT_FILE: /proxy-ca.crt' '    volumes:' \\
    '      - ./proxy-ca.crt:/proxy-ca.crt:ro' >compose.override.yaml
fi
exec "$REAL_DOCKER" "$@"
"""


def collect(work: Path, bundle: Path, ca: Path | None, rounds: Rounds) -> Path:
    env: dict[str, str] = {}
    if ca is not None:
        shim = work / "shim" / "docker"
        shim.parent.mkdir()
        shim.write_text(SHIM, encoding="utf-8")
        shim.chmod(0o755)
        env = {
            "PATH": f"{shim.parent}{os.pathsep}{os.environ['PATH']}",
            "PROBE_CA": str(ca),
            "REAL_DOCKER": shutil.which("docker") or "docker",
        }
    collected = work / "collected"
    with rounds.round("bash manage.sh offline save") as slot:
        began = time.monotonic()
        done = manage(bundle, "offline", "save", str(collected), env=env)
        took = time.monotonic() - began
        found = re.findall(r"목록 파일의 해시: ([0-9a-f]{64})", done.stdout)
        slot.mark(
            measured=done.returncode == 0 and len(found) == 1,
            result=f"종료 {done.returncode}, {took:.0f}초",
        )
    if done.returncode != 0:
        print(tail(done, 4000))
        raise RuntimeError("모으기가 실패했다")
    with rounds.round("모은 폴더의 파일과 크기") as slot:
        sizes = {path.name: path.stat().st_size for path in sorted(collected.iterdir())}
        total = sum(sizes.values())
        shown = ", ".join(f"{name} {size / 1024**3:.2f}GiB" for name, size in sizes.items())
        slot.mark(
            measured=list(sizes) == ["SHA256SUMS", "images.tar", "images.tsv", "models.tar"],
            result=f"합 {total / 1024**3:.2f}GiB({total} 바이트): {shown}",
        )
    with rounds.round("모으기 뒤: 두 폴더에 .env 도, 임시 프로젝트의 컨테이너도 없다") as slot:
        envs = [side for side in SIDES if (bundle / side / ".env").exists()]
        left = UP.run(["docker", "ps", "-a", "--format", "{{.Names}}"])
        networks = UP.run(["docker", "network", "ls", "--format", "{{.Name}}"])
        temp = [n for n in (left + networks).split() if n.startswith("agent-os-offline-")]
        partial = [p.name for p in work.glob("collected.*")]
        slot.mark(
            measured=not envs and not temp and not partial,
            result=f".env {envs}, 남은 것 {temp + partial}",
        )
    return collected


# --- 3. 올리기와 4. 켜기 ---------------------------------------------------------------------


class Offline:
    """바깥으로 나가는 길이 없고 이미지가 하나도 없는 두 번째 Docker 데몬."""

    def __init__(self, work: Path) -> None:
        self.home = work / "daemon"
        self.socket = f"unix://{self.home}/docker.sock"
        self.pid = 0

    def start(self) -> None:
        self.home.mkdir()
        raise_lo = self.home / "lo.py"
        raise_lo.write_text(LOOPBACK_UP, encoding="utf-8")
        command = (
            f"{sys.executable} {raise_lo} && exec dockerd"
            f" --data-root {self.home}/data --exec-root {self.home}/exec"
            f" --pidfile {self.home}/pid -H {self.socket}"
            " --feature containerd-snapshotter=false --storage-driver overlay2"
        )
        # 데몬이 셸의 프록시를 물려받으면 막힌 까닭이 프록시 접속 거부로 보인다.
        proxies = {"HTTP_PROXY", "HTTPS_PROXY", "NO_PROXY", "ALL_PROXY"}
        clean = {key: value for key, value in os.environ.items() if key.upper() not in proxies}
        with (self.home / "log").open("wb") as log:
            subprocess.Popen(
                ["unshare", "-n", "bash", "-c", command],
                env=clean,
                stdout=log,
                stderr=log,
                start_new_session=True,
            )
        for _ in range(60):
            time.sleep(1)
            if (self.home / "pid").exists():
                done = UP.attempt(["docker", "-H", self.socket, "info"], timeout=30)
                if done.returncode == 0:
                    self.pid = int((self.home / "pid").read_text())
                    return
        tail_of_log = (self.home / "log").read_text("utf-8", errors="replace")[-2000:]
        raise RuntimeError(f"두 번째 데몬이 뜨지 않았다:\n{tail_of_log}")

    def inside(self, args: list[str]) -> subprocess.CompletedProcess[str]:
        """그 데몬의 네트워크 이름공간에서 명령을 친다. 프록시 변수는 벗긴다."""
        clean = ["env", "-u", "HTTPS_PROXY", "-u", "HTTP_PROXY", "-u", "https_proxy"]
        return UP.attempt(["nsenter", "-t", str(self.pid), "-n", *clean, *args], timeout=60)

    def stop(self) -> None:
        if not self.pid:
            return
        line = Path(f"/proc/{self.pid}/cmdline").read_bytes().decode(errors="replace")
        if f"{self.home}/data" not in line:
            return
        os.kill(self.pid, 15)
        for _ in range(60):
            time.sleep(1)
            if not Path(f"/proc/{self.pid}").exists():
                return


def docker_lines(args: list[str]) -> list[str]:
    return UP.run(["docker", *args], timeout=600).split()


def model_hashes(folder: Path) -> dict[str, str]:
    found: dict[str, str] = {}
    for path in sorted(folder.rglob("*")):
        if path.is_file() and not path.is_symlink():
            with path.open("rb") as file:
                found[str(path.relative_to(folder))] = hashlib.file_digest(
                    file, "sha256"
                ).hexdigest()
    return found


def tar_hashes(tarball: Path) -> dict[str, str]:
    found: dict[str, str] = {}
    with tarfile.open(tarball) as archive:
        for member in archive:
            if member.isfile():
                file = archive.extractfile(member)
                if file is None:
                    raise RuntimeError(f"읽지 못했다: {member.name}")
                name = member.name.removeprefix("./")
                found[name] = hashlib.file_digest(file, "sha256").hexdigest()
    return found


def store_of(socket: str | None = None) -> str:
    host = ["-H", socket] if socket else []
    shown = "{{.Driver}} {{json .DriverStatus}}"
    return UP.run(["docker", *host, "info", "--format", shown]).strip()


def load_and_up(
    first_store: str,
    daemon: Offline,
    bundle: Path,
    collected: Path,
    names: set[str],
    overrides: dict[str, object],
    rounds: Rounds,
) -> None:
    value = hashlib.sha256((collected / "SHA256SUMS").read_bytes()).hexdigest()
    rows = [
        line.split("\t")
        for line in (collected / "images.tsv").read_text(encoding="utf-8").splitlines()
    ]
    with rounds.round("모은 이름 = 손으로 친 이름") as slot:
        ours = {row[3] for row in rows}
        slot.mark(measured=ours == names, result=f"{len(ours)}개, 다른 것 {sorted(ours ^ names)}")

    with rounds.round("두 번째 데몬: 이미지가 없고 바깥으로 나가지 못한다") as slot:
        images = docker_lines(["images", "-q"])
        # 프록시만 벗긴 curl 은 프록시로만 나가는 기계에서는 이름공간이 아니어도 실패한다. 그래서
        # 이름공간에 바깥 연결이 없는 것(기본 경로가 없고 lo 와 docker0 만 있다)을 함께 본다.
        routes = daemon.inside(["cat", "/proc/net/route"]).stdout.splitlines()[1:]
        route = [line for line in routes if line.split()[1] == "00000000"]
        links = daemon.inside(["cat", "/proc/net/dev"]).stdout.splitlines()[2:]
        linked = sorted(line.split(":")[0].strip() for line in links)
        pull = UP.attempt(["docker", "pull", "alpine:3"], timeout=120)
        direct = daemon.inside(["curl", "-sS", "--max-time", "10", "https://1.1.1.1"])
        slot.mark(
            measured=not images
            and not route
            and set(linked) <= {"lo", "docker0"}
            and "unreachable" in pull.stderr.lower()
            and direct.returncode != 0,
            result=f"이미지 {len(images)}, 기본 경로 {route!r}, 연결 {linked},"
            f" pull {pull.returncode} ({pull.stderr.strip()[-90:]}), curl {direct.returncode}",
        )

    with rounds.round("다른 해시 값을 주면 올리지 않는다") as slot:
        done = manage(bundle, "offline", "load", str(collected), "--sha256", "0" * 64)
        images = docker_lines(["images", "-q"])
        slot.mark(
            measured=done.returncode == 1 and not images and "다릅니다" in done.stderr,
            result=f"종료 {done.returncode}, 이미지 {len(images)}",
        )

    # 운영자가 앞서 다른 일로 만든 override. 고친 뒤에도 남아야 한다.
    operator = "# 운영자의 주석\nservices:\n  serve:\n    environment:\n      NOTE: on\n"
    target = bundle / "agent-os/compose.override.yaml"
    target.write_text(operator, encoding="utf-8")

    with rounds.round("bash manage.sh offline load") as slot:
        began = time.monotonic()
        done = manage(bundle, "offline", "load", str(collected), "--sha256", value)
        took = time.monotonic() - began
        slot.mark(measured=done.returncode == 0, result=f"종료 {done.returncode}, {took:.0f}초")
    if done.returncode != 0:
        print(tail(done, 4000))
        raise RuntimeError("올리기가 실패했다")

    with rounds.round("올린 이미지의 이름") as slot:
        present = set(docker_lines(["images", "--format", "{{.Repository}}:{{.Tag}}"]))
        slot.mark(measured=names <= present, result=f"없는 것 {sorted(names - present)}")
    with rounds.round(
        "저장 방식이 다르면 이미지 ID 가 다르다(올리기가 ID 를 견주지 않는 까닭)"
    ) as slot:
        differ = [
            row[3]
            for row in rows
            if UP.run(["docker", "image", "inspect", "--format", "{{.Id}}", row[3]]).strip()
            != row[4]
        ]
        stores = (first_store, store_of(daemon.socket))
        slot.mark(
            measured=bool(differ) and "containerd" in stores[0] and "containerd" not in stores[1],
            result=f"모은 쪽 {stores[0]}, 올린 쪽 {stores[1]}, 다른 ID {len(set(differ))}개",
        )
    with rounds.round("두 compose.override.yaml = 손으로 친 내용") as slot:
        rag = yaml.safe_load((bundle / "rag-engine/compose.override.yaml").read_text("utf-8"))
        aos = yaml.safe_load(target.read_text("utf-8"))["services"]
        added = {name: value for name, value in aos.items() if name != "serve"}
        slot.mark(
            measured=rag["services"] == overrides["rag-engine"] and added == overrides["agent-os"],
            result=f"agent-os {sorted(added)}, rag-engine {sorted(rag['services'])}",
        )
    with rounds.round("운영자의 항목이 남고 옛 파일의 사본이 있다") as slot:
        text = target.read_text("utf-8")
        backups = list(target.parent.glob("compose.override.yaml.*"))
        kept = len(backups) == 1 and backups[0].read_text("utf-8") == operator
        slot.mark(
            measured="NOTE: on" in text and kept,
            result=f"사본 {[b.name for b in backups]}, NOTE 줄 {'NOTE: on' in text}",
        )
    with rounds.round("모델 폴더: 모은 파일과 같고 주인이 10001 이다") as slot:
        models = bundle / "rag-engine/models"
        inside = tar_hashes(collected / "models.tar")
        here = model_hashes(models)
        here.pop("README.txt", None)
        owners = {path.lstat().st_uid for path in (models / "embedding").rglob("*")}
        slot.mark(
            measured=bool(inside) and here == inside and owners == {10001},
            result=f"파일 {len(inside)}개, 주인 {sorted(owners)}",
        )
    with rounds.round("올리기 뒤: .env 가 없다") as slot:
        envs = [side for side in SIDES if (bundle / side / ".env").exists()]
        slot.mark(measured=not envs, result=str(envs))
    with rounds.round("올리기를 다시 쳐도 사본이 늘지 않는다") as slot:
        done = manage(bundle, "offline", "load", str(collected), "--sha256", value)
        backups = list(target.parent.glob("compose.override.yaml.*"))
        slot.mark(
            measured=done.returncode == 0 and len(backups) == 1 and "이미 맞습니다" in done.stdout,
            result=f"종료 {done.returncode}, 사본 {len(backups)}",
        )

    UP.fill_agent_os(bundle / "agent-os")
    UP.fill_rag_engine(bundle / "rag-engine")
    with rounds.round("막힌 곳에서 bash manage.sh up") as slot:
        began = time.monotonic()
        done = manage(bundle, "up")
        took = time.monotonic() - began
        table = done.stdout.split("== 결과 ==")[-1].strip().replace("\n", " / ")
        up = done.returncode == 0 and table.count("떴습니다") == 2
        slot.mark(measured=up, result=f"종료 {done.returncode}, {took:.0f}초, {table}")
    if not up:
        print(tail(done, 6000))
        print(tail(UP.attempt(["docker", "logs", "--tail", "40", "rag-engine-embedding-1"]), 4000))
        return
    with rounds.round("임베딩 서버가 글을 벡터로 바꾼다") as slot:
        ask = (
            "import json, urllib.request\n"
            "body = json.dumps({'inputs': '반입한 모델'}).encode()\n"
            "request = urllib.request.Request('http://embedding:80/embed', body,"
            " {'Content-Type': 'application/json'})\n"
            "print(len(json.load(urllib.request.urlopen(request, timeout=60))[0]))\n"
        )
        done = UP.attempt(["docker", "exec", "rag-engine-server-1", "python", "-c", ask])
        slot.mark(measured=done.stdout.strip() == "1024", result=f"벡터 길이 {done.stdout.strip()}")
    UP.check_bridge(rounds, "막힌 곳에서 켠 뒤")
    with rounds.round("밖에서 보이는 관리 화면(그 네트워크 안)") as slot:
        done = daemon.inside(
            ["curl", "-ksS", "-o", "/dev/null", "-w", "%{http_code}", "https://127.0.0.1:8443/"]
        )
        slot.mark(measured=done.stdout.strip() == "200", result=done.stdout.strip())


# --- 실행 -----------------------------------------------------------------------------------


def prepare(work: Path) -> None:
    if not work.is_absolute():
        raise SystemExit("--work 는 절대 경로여야 한다")
    if work.exists() and any(work.iterdir()) and not (work / MARKER).exists():
        raise SystemExit(f"비어 있지 않고 이 프로브가 만든 것도 아니다: {work}")
    if work.exists():
        shutil.rmtree(work)
    work.mkdir(parents=True)
    (work / MARKER).touch()


def main() -> int:
    parser = argparse.ArgumentParser(description=(__doc__ or "").split("\n")[0])
    parser.add_argument("--work", type=Path, required=True)
    parser.add_argument("--release", default="v0.1.0-rc.11")
    parser.add_argument("--ca-bundle", type=Path)
    parser.add_argument("--keep", action="store_true")
    args = parser.parse_args()

    prepare(args.work)
    print("engine", UP.run(["docker", "version", "--format", "{{.Server.Version}}"]).strip())
    print("compose", UP.run(["docker", "compose", "version", "--short"]).strip())
    print("agent-os", UP.run(["git", "rev-parse", "--short", "HEAD"]).strip(), args.release)

    rounds = Rounds()
    daemon = Offline(args.work)
    try:
        agent_os, rag = releases(args.work, args.release)
        names, overrides = by_hand(lay_out(args.work / "hand", agent_os, rag), rounds)
        source = lay_out(args.work / "source", agent_os, rag)
        collected = collect(args.work, source, args.ca_bundle, rounds)
        first_store = store_of()
        print("== 두 번째 데몬 ==", flush=True)
        daemon.start()
        server = lay_out(args.work / "server", agent_os, rag)
        shutil.move(collected, server / "offline")
        os.environ["DOCKER_HOST"] = daemon.socket
        load_and_up(first_store, daemon, server, server / "offline", names, overrides, rounds)
    finally:
        for entry in rounds.entries:
            mark = "측정" if entry.measured else "측정 아님"
            print(f"[{mark}] {entry.label}: {entry.result}")
        print(rounds.summary().split("\n")[0], flush=True)
        if daemon.pid:
            os.environ["DOCKER_HOST"] = daemon.socket
            for side in SIDES:
                folder = args.work / "server/reference" / side
                if (folder / ".env").is_file():
                    UP.attempt(["docker", "compose", "down", "--volumes"], cwd=folder, timeout=600)
            os.environ.pop("DOCKER_HOST")
            if not args.keep:
                daemon.stop()
        if not args.keep:
            shutil.rmtree(args.work)
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(main())
