"""두 묶음(Agent OS 와 문서 검색 서버)이 GitHub 의 검사 기계 한 대에 함께 오르는지 잰다
(deploy-package 티켓 01, ADR 0072 결정 "자동 시험"). 뒤의 통합 배포 시험이 같은 기계에서 할 일을
차례로 하면서 메모리, 디스크, 시간을 적는다.

**"오른다"의 기준(돌리기 전에 적었다).** 아래 셋이 모두 참이어야 오른다.
1. 메모리가 모자라 죽은 것이 없다. 두 묶음의 컨테이너마다 `OOMKilled` 가 거짓이고, 측정하는 동안
   커널의 `oom_kill` 수(`/proc/vmstat`)가 늘지 않는다. 그 수는 메모리 한도를 넘겨 죽은 컨테이너도
   센다(클라우드 세션의 컨테이너에서 32MiB 한도로 손으로 봤다).
2. 모두 건강해진다. 문서를 넣고 검색한 뒤에도 `EXPECTED` 의 컨테이너가 모두 그 상태이고(상태 확인이
   있으면 healthy, 없으면 running, 한 번 돌고 끝나는 것은 종료 0) 다시 뜬 적이 없다(`RestartCount`
   가 0). 다시 뜬 것만으로는 메모리가 모자란 것으로 치지 않는다.
3. 디스크가 넉넉히 남는다. Docker 의 데이터 폴더가 든 파일 시스템의 남은 자리를 표본마다 보고 그
   가장 작은 값이 `MIN_FREE_GIB` 이상이다. 문턱은 어림이다. 뒤의 통합 배포 시험이 더 쓸 것을 담는
   여유다. 가장 큰 것은 임베딩 모델을 검사 캐시에 저장할 때의 임시 파일로, 모델 폴더(명세의 값
   4.3GiB)보다 크지 않다고 본다. 나머지(백업 셋, 진단 묶음, Playwright 의 기록)는 작다고 본다.

**하는 일(단계).** 브라우저 설치(web 의존성과 Chromium 헤드리스 셸), Agent OS 이미지 여섯 짓기
(`web/packages/e2e-standalone/e2e/stack.ts` 의 `imagesToRun` 과 같은 Dockerfile 과 인자 이름), Agent
OS 묶음 풀고 채우기, 문서 검색 서버 묶음 받기(해시를 대 본다)와 채우기, 바깥 이미지 받기, 문서 검색
서버 띄우기(`proxy` 만 빼고, 임베딩 모델을 진짜로 받는다. 프로필로 꺼져 있는 `reranker` 는 뜨지
않는다), Agent OS 띄우기, 문서 하나(문단 100개) 넣기, 검색 한 번, 큰 문서(문단 400개)
넣기. 두 쪽은 구성 파일에 적힌 프로젝트 이름 대신
`dpp-joint-aos` 와 `dpp-joint-rag` 로 띄운다. 그래서 끝의 `down --volumes` 가 같은 기계의 진짜
설치를 건드리지 않는다.

**표지.** 단계마다 재려던 상황이 난 것을 본다. 브라우저는 헤드리스 셸 폴더, 이미지는 여섯의
`docker image inspect`, 묶음은 채워 넣은 파일(Agent OS 는 환경 변수 파일, 인증서, 개인 키, 사이트
파일의 공개 키이고 문서 검색 서버는 환경 변수 파일과 모델 폴더의 소유자), 받기는 구성 파일이 적은
이미지, 띄우기는 그 묶음의 컨테이너가 모두 기대한 상태인 것, 문서 넣기는 종료 0 과 임베딩 서버
로그의 `Success` 줄과 색인 작업의 시도 횟수, 검색은 답에 그 문서에만 있는 글귀가 든 것, 큰 문서
넣기는 문서가 등록되고 색인 작업을 한 번이라도 시도했고 명령이 끝난 것(종료 0, 1, 2)이다. 큰
문서의 색인이 끝나는지는 관찰이고 "오른다"의 기준이 아니다. 표지가 없으면 그 단계는 측정이
아니고 뒤의 단계를 하지 않으며 종료 코드가 1 이다.

**못 보는 것.** 문서 검색 서버의 `proxy`(Agent OS 의 프록시와 443 을 두고 부딪친다)와 프로필로
꺼져 있는 `reranker`, 구성 파일에 아직 없는 Agent OS 의 `worker`(answer-eval 04 가 더한다), 두 쪽을
잇는 네트워크, 떠 있는 브라우저, 가짜 모델 서버, 에이전트의 실행, 모델을 검사 캐시에 저장하기,
백업과 진단 모으기다. 메모리는 표본이라(표본 사이에 1초를 쉬고 `docker stats` 가 걸리는 시간이
더해진다) 그 사이의 뾰족한 값은 놓칠 수 있다(컨테이너마다의 cgroup `memory.peak` 를 함께 적는다.
그 값은 파일 캐시를 담는다). 짓는 동안의 빌드는 컨테이너 목록에 없어 기계 전체의 사용량으로만
보인다.

**필요한 것.** 리눅스, Docker Engine 28.3.3 이상과 Compose 2.20.2 이상, Node 24, pnpm, openssl,
python 3.12 이상, `sudo`(root 가 아니면), 비어 있는 80·443·3000·8443·8444 포트, 인터넷(GitHub
Release, Docker Hub, ghcr.io, huggingface.co).

**다시 돌리기.** 저장소 루트에서
`uv run python .scratch/deploy-package/probes/joint_runner/probe.py`(표준 라이브러리만 써서 uv 가
없는 기계에서는 python 3.12 이상으로 바로 돌려도 된다). 결과는 표준 출력이고 `--out <파일>` 에 그
값들과 결론을 JSON 으로도 쓴다. 비밀 값(비밀번호, 토큰, 개인 키)은 출력에 싣지 않는다.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import tarfile
import tempfile
import threading
import time
import urllib.request
import zipfile
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import asdict, dataclass, field
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT))

from tools.probe_kit import Rounds  # noqa: E402

# 판정 기준의 문턱(위 독스트링의 3).
MIN_FREE_GIB = 5.0

RAG_VERSION = "0.1.0-rc.6"
RAG_URL = (
    "https://github.com/njh6803/rag-engine/releases/download/"
    f"v{RAG_VERSION}/rag-engine-{RAG_VERSION}.tar.gz"
)
# 프로브 `README.md`(`.scratch/deploy-package/probes/README.md`)의 "손으로 본 것"에 적힌 값이다.
RAG_SHA256 = "18d953e7f6578a322948a2616f1466d2ae2020cc0c43db6214889e4657116ed4"

NAMESPACE = "agent-os-e2e"
VERSION = "0.1.0-rc.1"
AOS_PROJECT = "dpp-joint-aos"
RAG_PROJECT = "dpp-joint-rag"

# 띄운 뒤 있어야 하는 컨테이너와 그 상태. "exited" 는 종료 0 이다.
EXPECTED: dict[str, dict[str, str]] = {
    RAG_PROJECT: {
        "postgres": "healthy",
        "embedding": "healthy",
        "migrate": "exited",
        "server": "healthy",
        "admin": "healthy",
        "worker": "running",
    },
    AOS_PROJECT: {
        "proxy": "running",
        "postgres": "healthy",
        "migrate": "exited",
        "serve": "healthy",
        "widget-admin-postgres": "healthy",
        "widget-admin-migrate": "exited",
        "widget-admin": "healthy",
        "admin": "healthy",
        "widget-admin-ui": "healthy",
        "widget": "healthy",
        "portal": "healthy",
    },
}

# 검색 답에서 찾는 글귀. 넣는 문서의 한 문단에만 있다.
MARKER = "청록색 여우"
MARKER_PARAGRAPH = (
    f"자두나무 창고의 열쇠는 {MARKER}가 지킨다. "
    "창고를 열려면 여우에게 보름달이 뜬 날짜를 말해야 한다."
)
QUERY = "자두나무 창고의 열쇠는 누가 지키는가"
# 검색까지 보는 문서와, 그 뒤에 색인이 끝나는지만 보는 큰 문서의 문단 수. 검사 기계의 첫 실행에서
# 문단 400개짜리 색인이 1800초 안에 끝나지 않아 둘로 갈랐다.
SMALL_PARAGRAPHS = 100
LARGE_PARAGRAPHS = 400
SMALL_WAIT_SECONDS = 600
LARGE_WAIT_SECONDS = 900
# 색인 작업의 상태, 시도 횟수, 마지막 오류. 작업자가 색인을 시도했는지를 여기서 본다.
JOBS_QUERY = (
    "select status, attempts, coalesce(last_error_code, '-') from jobs "
    "where kind = 'index_document' and created_at >= to_timestamp({since})"
)

# 서버 컨테이너 안에서 도는 검색 요청. 토큰은 표준 입력으로 받는다(명령 인자에 싣지 않는다).
SEARCH_SCRIPT = """
import json, sys, urllib.request
token = sys.stdin.read().strip()
body = {"jsonrpc": "2.0", "id": 1, "method": "tools/call",
        "params": {"name": "search", "arguments": {"query": sys.argv[1]}}}
request = urllib.request.Request(
    "http://127.0.0.1:8000/mcp", data=json.dumps(body).encode(),
    headers={"Authorization": "Bearer " + token, "Host": "rag-engine",
             "Content-Type": "application/json",
             "Accept": "application/json, text/event-stream"})
with urllib.request.urlopen(request, timeout=300) as response:
    text = response.read().decode()
    status = response.status
lines = [line[5:] for line in text.splitlines() if line.startswith("data:")]
payload = json.loads(lines[-1] if lines else text)
print(status)
print(json.dumps(payload, ensure_ascii=False))
"""

_UNITS = {
    "B": 1,
    "kB": 1000,
    "KiB": 1024,
    "MB": 1000**2,
    "MiB": 1024**2,
    "GB": 1000**3,
    "GiB": 1024**3,
    "TiB": 1024**4,
}
GIB = 1024**3
MIB = 1024**2


def attempt(
    args: list[str],
    *,
    cwd: Path | None = None,
    timeout: float = 600,
    stdin: str | None = None,
) -> subprocess.CompletedProcess[str]:
    """명령을 치고 종료 코드를 보지 않는다."""
    return subprocess.run(
        args,
        cwd=cwd,
        input=stdin,
        capture_output=True,
        text=True,
        errors="replace",
        timeout=timeout,
        check=False,
    )


def run(
    args: list[str],
    *,
    cwd: Path | None = None,
    timeout: float = 600,
    stdin: str | None = None,
) -> subprocess.CompletedProcess[str]:
    """명령을 치고 0 이 아니면 출력의 끝을 담아 던진다."""
    done = attempt(args, cwd=cwd, timeout=timeout, stdin=stdin)
    if done.returncode != 0:
        tail = (done.stdout + done.stderr)[-3000:]
        raise RuntimeError(f"{' '.join(args[:6])} … 가 {done.returncode} 로 끝났다:\n{tail}")
    return done


def privileged(args: list[str]) -> list[str]:
    return args if os.geteuid() == 0 else ["sudo", "-n", *args]


def meminfo() -> dict[str, int]:
    """`/proc/meminfo` 의 값(바이트)."""
    values: dict[str, int] = {}
    for line in Path("/proc/meminfo").read_text().splitlines():
        name, _, rest = line.partition(":")
        values[name] = int(rest.split()[0]) * 1024
    return values


def oom_kills() -> int:
    """커널이 부팅 뒤로 메모리가 모자라 죽인 프로세스의 수."""
    for line in Path("/proc/vmstat").read_text().splitlines():
        name, _, value = line.partition(" ")
        if name == "oom_kill":
            return int(value)
    raise RuntimeError("/proc/vmstat 에 oom_kill 이 없다")


def parse_size(text: str) -> int:
    found = re.match(r"\s*([\d.]+)\s*([A-Za-z]+)", text)
    if found is None:
        return 0
    return int(float(found[1]) * _UNITS[found[2]])


@dataclass
class Sample:
    stage: str
    containers: dict[str, int]
    host_used: int
    swap_used: int
    disk_free: int


class Sampler(threading.Thread):
    """컨테이너마다의 메모리(`docker stats`), 기계 전체의 메모리와 스왑, 남은 디스크를 모은다."""

    def __init__(self, disk: Path) -> None:
        super().__init__(daemon=True)
        self.disk = disk
        self.stage = "start"
        self.samples: list[Sample] = []
        self.errors = 0
        self._halt = threading.Event()

    def container_memory(self) -> dict[str, int]:
        """`docker stats` 가 실패하면 빈 값이고, 그 표본의 디스크와 기계 메모리는 남는다."""
        try:
            done = run(
                ["docker", "stats", "--no-stream", "--format", "{{.Name}}\t{{.MemUsage}}"],
                timeout=60,
            )
        except (RuntimeError, subprocess.TimeoutExpired) as error:
            self.errors += 1
            print(f"컨테이너의 메모리를 읽지 못했다: {error!r}", file=sys.stderr)
            return {}
        containers: dict[str, int] = {}
        for line in done.stdout.splitlines():
            name, _, usage = line.partition("\t")
            containers[name] = parse_size(usage.split("/")[0])
        return containers

    def take(self) -> Sample:
        stage = self.stage
        containers = self.container_memory()
        memory = meminfo()
        return Sample(
            stage=stage,
            containers=containers,
            host_used=memory["MemTotal"] - memory["MemAvailable"],
            swap_used=memory["SwapTotal"] - memory["SwapFree"],
            disk_free=shutil.disk_usage(self.disk).free,
        )

    def run(self) -> None:
        while not self._halt.is_set():
            self.samples.append(self.take())
            self._halt.wait(1.0)

    def stop(self) -> None:
        self._halt.set()
        self.join(timeout=90)


@dataclass
class Stage:
    name: str
    seconds: float
    free_before: int
    free_after: int
    note: str = ""


@dataclass
class Container:
    name: str
    status: str
    health: str | None
    exit_code: int
    oom_killed: bool
    restarts: int
    memory_peak: int | None


@dataclass
class Context:
    work: Path
    notes: dict[str, object] = field(default_factory=dict[str, object])

    @property
    def aos(self) -> Path:
        return self.work / "aos" / f"agent-os-{VERSION}"

    @property
    def rag(self) -> Path:
        return self.work / "rag" / f"rag-engine-{RAG_VERSION}"


def directory(context: Context, project: str) -> Path:
    return context.aos if project == AOS_PROJECT else context.rag


def compose(project: str, args: list[str]) -> list[str]:
    """compose 명령. 프로젝트 이름은 구성 파일의 것 대신 `project` 다."""
    return ["docker", "compose", "-p", project, *args]


def in_project(
    context: Context,
    project: str,
    args: list[str],
    *,
    timeout: float = 600,
    stdin: str | None = None,
) -> subprocess.CompletedProcess[str]:
    """그 묶음의 폴더에서 compose 명령을 친다."""
    folder = directory(context, project)
    return run(compose(project, args), cwd=folder, timeout=timeout, stdin=stdin)


def memory_peak(container_id: str) -> int | None:
    """cgroup v2 의 `memory.peak`. 경로는 Docker 의 cgroup 드라이버(systemd, cgroupfs)마다
    다르다."""
    for folder in (f"system.slice/docker-{container_id}.scope", f"docker/{container_id}"):
        path = Path("/sys/fs/cgroup") / folder / "memory.peak"
        if path.is_file():
            return int(path.read_text())
    return None


def containers(project: str) -> dict[str, Container]:
    """그 프로젝트의 컨테이너를 서비스 이름으로. `compose run` 이 띄운 일회용은 뺀다."""
    ids = run(
        [
            "docker",
            "ps",
            "--all",
            "--quiet",
            "--no-trunc",
            "--filter",
            f"label=com.docker.compose.project={project}",
            "--filter",
            "label=com.docker.compose.oneoff=False",
        ]
    ).stdout.split()
    if not ids:
        return {}
    found: dict[str, Container] = {}
    for item in json.loads(run(["docker", "inspect", *ids]).stdout):
        state = item["State"]
        health = state.get("Health")
        found[item["Config"]["Labels"]["com.docker.compose.service"]] = Container(
            name=item["Name"].lstrip("/"),
            status=state["Status"],
            health=None if health is None else health["Status"],
            exit_code=state["ExitCode"],
            oom_killed=state["OOMKilled"],
            restarts=item["RestartCount"],
            memory_peak=memory_peak(item["Id"]),
        )
    return found


def wrong_states(project: str) -> dict[str, str]:
    """`EXPECTED` 와 어긋난 서비스와 그 모습. 비면 모두 기대한 상태다."""
    found = containers(project)
    wrong: dict[str, str] = {}
    for service, expected in EXPECTED[project].items():
        state = found.get(service)
        if state is None:
            wrong[service] = "컨테이너가 없다"
            continue
        ok = {
            "healthy": state.status == "running" and state.health == "healthy",
            "running": state.status == "running",
            "exited": state.status == "exited" and state.exit_code == 0,
        }[expected]
        if not ok:
            wrong[service] = (
                f"{state.status}/{state.health}/exit {state.exit_code} (기대 {expected})"
            )
    return wrong


def described(wrong: dict[str, str]) -> str:
    return "; ".join(f"{service}: {how}" for service, how in wrong.items())


# --- 단계. 각 함수는 (표지를 봤는가, 적을 말) 을 낸다. ---


def stage_browser(context: Context) -> tuple[bool, str]:
    web = ROOT / "web"
    package = web / "packages" / "e2e-standalone"
    began = time.monotonic()
    run(["pnpm", "-C", str(web), "install", "--frozen-lockfile"], timeout=900)
    installed = time.monotonic()
    run(
        [
            "pnpm",
            "-C",
            str(package),
            "exec",
            "playwright",
            "install",
            "--with-deps",
            "--only-shell",
            "chromium",
        ],
        timeout=900,
    )
    browsers = Path(os.environ.get("PLAYWRIGHT_BROWSERS_PATH", "~/.cache/ms-playwright"))
    shells = list(browsers.expanduser().glob("chromium_headless_shell-*"))
    note = f"pnpm install {installed - began:.0f}초, chromium {time.monotonic() - installed:.0f}초"
    return bool(shells), note


def image_builds() -> dict[str, list[str]]:
    """이미지 여섯의 `docker build` 명령. `stack.ts` 의 `imagesToRun` 과 같은 꼴이다."""
    revision = run(["git", "rev-parse", "HEAD"], cwd=ROOT).stdout.strip()
    commands: dict[str, list[str]] = {}
    for target in ("serve", "admin", "widget", "portal", "widget-admin", "widget-admin-ui"):
        repository = run(
            [sys.executable, "tools/release_ci.py", "repository", target], cwd=ROOT
        ).stdout.strip()
        tag = f"{NAMESPACE}/{repository}:{VERSION}"
        python_image = target in ("serve", "widget-admin")
        names = (
            ("APP_VERSION", "REVISION", "SOURCE")
            if python_image
            else ("IMAGE_VERSION", "IMAGE_REVISION", "IMAGE_SOURCE")
        )
        arguments: list[str] = []
        for name, value in zip(names, (VERSION, revision, "joint-runner-probe"), strict=True):
            arguments += ["--build-arg", f"{name}={value}"]
        # 화면 이미지는 라이선스 글을 저장소 맨 위에서 가져온다(stack.ts 와 같은 둘째 맥락).
        repo_context = [] if python_image else ["--build-context", "repo=."]
        commands[tag] = [
            "docker",
            "build",
            "--file",
            f"deploy/images/{target}.Dockerfile",
            *repo_context,
            *arguments,
            "--tag",
            tag,
            "." if python_image else "web",
        ]
    return commands


def stage_images(context: Context) -> tuple[bool, str]:
    commands = image_builds()
    with ThreadPoolExecutor(max_workers=len(commands)) as pool:
        builds = [
            pool.submit(run, command, cwd=ROOT, timeout=1800) for command in commands.values()
        ]
        for build in builds:
            build.result()
    present = [attempt(["docker", "image", "inspect", tag]) for tag in commands]
    return all(done.returncode == 0 for done in present), f"이미지 {len(commands)}개"


def extract(tarball: Path, into: Path) -> None:
    into.mkdir(parents=True, exist_ok=True)
    with tarfile.open(tarball) as archive:
        archive.extractall(into, filter="data")


def fill_env(folder: Path, values: dict[str, str]) -> None:
    """양식의 줄을 값으로 바꿔 환경 변수 파일을 쓴다. 양식에 없는 이름이면 던진다."""
    lines = (folder / ".env.example").read_text(encoding="utf-8").split("\n")
    for name, value in values.items():
        places = [i for i, line in enumerate(lines) if line.startswith(f"{name}=")]
        if len(places) != 1:
            raise RuntimeError(f"양식에 {name}= 줄이 하나가 아니다: {len(places)}")
        lines[places[0]] = f"{name}={value}"
    target = folder / ".env"
    target.write_text("\n".join(lines), encoding="utf-8")
    target.chmod(0o600)


def stage_agent_os_files(context: Context) -> tuple[bool, str]:
    dist = context.work / "dist"
    tarball = run(
        [
            sys.executable,
            "tools/release.py",
            "bundle",
            "--number",
            VERSION,
            "--namespace",
            NAMESPACE,
            "--out",
            str(dist),
        ],
        cwd=ROOT,
    ).stdout.strip()
    extract(ROOT / tarball, context.work / "aos")
    folder = context.aos
    fill_env(
        folder,
        {
            "AGENT_OS_DATABASE_PASSWORD": secrets.token_hex(32),
            "WIDGET_ADMIN_DATABASE_PASSWORD": secrets.token_hex(32),
        },
    )
    self_signed(folder / "tls")
    private = folder / "portal" / "keys" / "portal.pem"
    run(
        [
            "openssl",
            "genpkey",
            "-algorithm",
            "RSA",
            "-pkeyopt",
            "rsa_keygen_bits:2048",
            "-out",
            str(private),
        ]
    )
    public = run(["openssl", "pkey", "-in", str(private), "-pubout"]).stdout.strip()
    private.chmod(0o644)  # 시험 값이라 소유를 바꾸지 않고 연다
    sites = folder / "site" / "sites.toml"
    text = sites.read_text(encoding="utf-8")
    placeholder = "-----BEGIN PUBLIC KEY-----\n(공개 키로 바꾼다)\n-----END PUBLIC KEY-----"
    if placeholder not in text:
        raise RuntimeError("사이트 파일 틀에서 공개 키 자리를 찾지 못했다")
    sites.write_text(text.replace(placeholder, public), encoding="utf-8")
    written = [folder / ".env", folder / "tls" / "fullchain.pem", private]
    filled = all(path.is_file() for path in written) and public in sites.read_text("utf-8")
    return filled, "묶음을 짓고 풀어 채움"


def self_signed(folder: Path) -> None:
    run(
        [
            "openssl",
            "req",
            "-x509",
            "-newkey",
            "rsa:2048",
            "-nodes",
            "-days",
            "2",
            "-subj",
            "/CN=localhost",
            "-addext",
            "subjectAltName=DNS:localhost,IP:127.0.0.1",
            "-keyout",
            str(folder / "privkey.pem"),
            "-out",
            str(folder / "fullchain.pem"),
        ]
    )
    (folder / "privkey.pem").chmod(0o644)  # 시험 값이라 소유를 바꾸지 않고 연다


def stage_rag_files(context: Context) -> tuple[bool, str]:
    tarball = context.work / f"rag-engine-{RAG_VERSION}.tar.gz"
    with urllib.request.urlopen(RAG_URL, timeout=120) as response:
        tarball.write_bytes(response.read())
    digest = hashlib.sha256(tarball.read_bytes()).hexdigest()
    if digest != RAG_SHA256:
        raise RuntimeError(f"문서 검색 서버 묶음의 해시가 다르다: {digest}")
    extract(tarball, context.work / "rag")
    folder = context.rag
    fill_env(
        folder,
        {
            "RAG_ALLOWED_HOSTS": "rag.example.test,rag-engine",
            "POSTGRES_PASSWORD": secrets.token_hex(24),
        },
    )
    models = folder / "models"
    (models / "embedding").mkdir(parents=True, exist_ok=True)
    run(privileged(["chown", "-R", "10001:10001", str(models)]))
    filled = (folder / ".env").is_file() and (models / "embedding").stat().st_uid == 10001
    return filled, f"해시 {digest[:12]}… 일치, {tarball.stat().st_size}바이트"


def stage_pull(context: Context) -> tuple[bool, str]:
    in_project(context, RAG_PROJECT, ["pull", "postgres", "embedding"], timeout=1200)
    rag = ["server", "admin", "worker"]
    in_project(context, RAG_PROJECT, ["pull", *rag], timeout=1200)
    aos = ["proxy", "postgres", "widget-admin-postgres"]
    in_project(context, AOS_PROJECT, ["pull", *aos], timeout=1200)
    missing: list[str] = []
    for project in EXPECTED:
        for image in in_project(context, project, ["config", "--images"]).stdout.split():
            if attempt(["docker", "image", "inspect", image]).returncode != 0:
                missing.append(image)
    return not missing, f"없는 이미지 {missing}" if missing else "이미지가 모두 있다"


def stage_up_rag(context: Context) -> tuple[bool, str]:
    in_project(
        context,
        RAG_PROJECT,
        ["up", "--detach", "--wait", "--wait-timeout", "1800", "server", "admin", "worker"],
        timeout=1900,
    )
    wrong = wrong_states(RAG_PROJECT)
    size = run(privileged(["du", "-sb", str(context.rag / "models")])).stdout.split()[0]
    context.notes["model_folder_bytes"] = int(size)
    return not wrong, f"모델 폴더 {int(size) / GIB:.2f}GiB {described(wrong)}"


def stage_up_agent_os(context: Context) -> tuple[bool, str]:
    in_project(
        context,
        AOS_PROJECT,
        ["up", "--detach", "--wait", "--wait-timeout", "600"],
        timeout=700,
    )
    wrong = wrong_states(AOS_PROJECT)
    return not wrong, described(wrong)


def write_docx(path: Path, paragraphs: list[str]) -> None:
    """문단만 든 DOCX. 문서 검색 서버의 파서(python-docx)가 읽는 작은 꼴이다."""
    main = "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"
    types = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" '
        'ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        f'<Override PartName="/word/document.xml" ContentType="{main}"/></Types>'
    )
    relation = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument"
    rels = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        f'<Relationship Id="rId1" Type="{relation}" Target="word/document.xml"/></Relationships>'
    )
    body = "".join(f"<w:p><w:r><w:t>{escape(text)}</w:t></w:r></w:p>" for text in paragraphs)
    document = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        f"<w:body>{body}</w:body></w:document>"
    )
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", types)
        archive.writestr("_rels/.rels", rels)
        archive.writestr("word/document.xml", document)


def paragraphs(count: int) -> list[str]:
    """번호를 단 규정 문단 `count` 개를 짓고 글귀 문단을 가운데에 끼운다."""
    filler = [
        f"{number}번 규정: 부서 {number % 7 + 1}의 담당자는 매월 {number % 28 + 1}일까지 업무 "
        f"보고서를 제출하고, 보고서에는 진행한 일과 남은 일과 필요한 지원을 적는다. 예외는 팀장이 "
        f"정하며 그 사유를 {number % 5 + 1}년 동안 보관한다."
        for number in range(1, count + 1)
    ]
    return [*filler[: count // 2], MARKER_PARAGRAPH, *filler[count // 2 :]]


@dataclass
class Ingested:
    exit_code: int
    registered: bool
    embedding_successes: int
    attempts: int


def ingest(context: Context, name: str, count: int, wait_seconds: int) -> Ingested:
    """문서 하나를 넣고 색인을 `wait_seconds` 초까지 기다린다. 색인 작업의 줄과 작업자와 임베딩
    서버의 로그 끝을 함께 찍어, 끝나지 않았을 때 까닭을 볼 수 있게 한다."""
    folder = context.work / f"import-{name}"
    folder.mkdir(exist_ok=True)
    folder.chmod(0o755)
    document = folder / f"{name}.docx"
    write_docx(document, paragraphs(count))
    document.chmod(0o644)
    since = str(int(time.time()))
    command = ["run", "--rm", "-v", f"{folder}:/import:ro", "worker"]
    command += ["rag-engine", "ingest", "/import", "--wait", "--timeout", str(wait_seconds)]
    done = attempt(
        compose(RAG_PROJECT, command),
        cwd=directory(context, RAG_PROJECT),
        timeout=wait_seconds + 300,
    )
    print((done.stdout + done.stderr)[-1500:])
    successes = 0
    for service in ("worker", "embedding"):
        log_command = ["logs", "--no-color", "--since", since, service]
        lines = in_project(context, RAG_PROJECT, log_command).stdout.splitlines()
        if service == "embedding":
            successes = sum("Success" in line for line in lines)
        print(f"-- {service} 로그 {len(lines)}줄의 끝")
        print("\n".join(line[:400] for line in lines[-20:]))
    query = ["exec", "-T", "postgres", "psql", "-U", "rag", "-d", "rag", "-At", "-c"]
    query.append(JOBS_QUERY.format(since=since))
    jobs = in_project(context, RAG_PROJECT, query).stdout.split()
    print(f"-- 색인 작업(상태|시도|마지막 오류): {jobs}")
    attempts = max((int(row.split("|")[1]) for row in jobs), default=0)
    registered = f"{name}.docx" in done.stdout
    return Ingested(done.returncode, registered, successes, attempts)


def stage_ingest(context: Context) -> tuple[bool, str]:
    done = ingest(context, "rules", SMALL_PARAGRAPHS, SMALL_WAIT_SECONDS)
    seen = done.exit_code == 0 and done.embedding_successes > 0 and done.attempts > 0
    return seen, (
        f"문단 {SMALL_PARAGRAPHS}개, 종료 {done.exit_code}, "
        f"임베딩 서버의 Success 줄 {done.embedding_successes}개"
    )


def stage_ingest_large(context: Context) -> tuple[bool, str]:
    """큰 문서는 관찰이다. 색인이 실패해도(종료 1) 제한 시간 안에 끝나지 않아도(종료 2) 그것이
    결과다."""
    done = ingest(context, "large", LARGE_PARAGRAPHS, LARGE_WAIT_SECONDS)
    outcomes = {
        0: "끝났다",
        1: "실패했다",
        2: f"{LARGE_WAIT_SECONDS}초 안에 끝나지 않았다",
    }
    context.notes["large_document"] = asdict(done)
    seen = done.registered and done.attempts > 0 and done.exit_code in outcomes
    return seen, (
        f"문단 {LARGE_PARAGRAPHS}개 색인이 {outcomes.get(done.exit_code, '?')}"
        f"(종료 {done.exit_code}, 시도 {done.attempts}번), "
        f"임베딩 서버의 Success 줄 {done.embedding_successes}개"
    )


def stage_search(context: Context) -> tuple[bool, str]:
    token = in_project(
        context, RAG_PROJECT, ["exec", "-T", "server", "rag-engine", "bootstrap-token"]
    ).stdout.strip()
    if not token or "\n" in token:
        raise RuntimeError("토큰 명령의 표준 출력이 한 줄이 아니다")
    answer = in_project(
        context,
        RAG_PROJECT,
        ["exec", "-T", "server", "python", "-c", SEARCH_SCRIPT, QUERY],
        stdin=token,
        timeout=400,
    ).stdout
    status, _, body = answer.partition("\n")
    return MARKER in body, f"답의 상태 코드 {status}, 글귀 {'있음' if MARKER in body else '없음'}"


STAGES: list[tuple[str, Callable[[Context], tuple[bool, str]]]] = [
    ("browser", stage_browser),
    ("images", stage_images),
    ("agent-os-files", stage_agent_os_files),
    ("rag-files", stage_rag_files),
    ("pull", stage_pull),
    ("up-rag", stage_up_rag),
    ("up-agent-os", stage_up_agent_os),
    ("ingest", stage_ingest),
    ("search", stage_search),
    ("ingest-large", stage_ingest_large),
]


def measure(context: Context, sampler: Sampler, rounds: Rounds) -> list[Stage]:
    """단계를 차례로 한다. 표지를 보지 못한 단계가 나오면 멈춘다. 뒤의 단계가 앞 단계에 기댄다."""
    stages: list[Stage] = []
    for name, step in STAGES:
        sampler.stage = name
        before = shutil.disk_usage(sampler.disk).free
        began = time.monotonic()
        note = "끝내지 못했다"
        with rounds.round(name) as current:
            try:
                seen, note = step(context)
            except Exception as error:
                print(f"\n[{name}] {error}", flush=True)
                raise
            current.mark(measured=seen, result="됨" if seen else f"표지 없음: {note}")
        after = shutil.disk_usage(sampler.disk).free
        stages.append(Stage(name, time.monotonic() - began, before, after, note))
        print(f"[{name}] {stages[-1].seconds:.0f}초 {note}", flush=True)
        if rounds.unmeasured:
            break
    return stages


def judge(states: dict[str, dict[str, Container]], killed: int, samples: list[Sample]) -> list[str]:
    """ "오른다"에 어긋난 것들. 머리가 "메모리:"나 "디스크:"이면 자원이 모자란 것이다."""
    failures: list[str] = []
    for project, found in states.items():
        for service, state in found.items():
            if state.oom_killed:
                failures.append(f"메모리: {project}/{service} 가 OOMKilled")
            if state.restarts:
                failures.append(f"상태: {project}/{service}: 다시 뜬 횟수 {state.restarts}")
        failures += [
            f"상태: {project}/{service}: {how}" for service, how in wrong_states(project).items()
        ]
    if killed:
        failures.append(f"메모리: 커널이 메모리 부족으로 프로세스 {killed}개를 죽였다")
    lowest = min((sample.disk_free for sample in samples), default=None)
    if lowest is None:
        failures.append("표본이 없다")
    elif lowest < MIN_FREE_GIB * GIB:
        failures.append(f"디스크: 가장 적게 남은 값 {lowest / GIB:.1f}GiB < {MIN_FREE_GIB}GiB")
    return failures


def verdict(failures: list[str], *, measured: int) -> str:
    """메모리나 디스크가 모자란 것을 봤으면 도중에 멈췄어도 결론이 난다. 상태만 어긋난 채 멈춘 것은
    프로브나 설정의 잘못일 수 있어 결론을 내지 않는다."""
    if any(failure.startswith(("메모리:", "디스크:")) for failure in failures):
        return "오르지 않는다(메모리나 디스크가 모자랐다)"
    if measured < len(STAGES):
        return "결론 없음(끝까지 재지 못했다)"
    return "오르지 않는다" if failures else "오른다"


def machine() -> dict[str, str]:
    memory = meminfo()
    return {
        "cpu": str(os.cpu_count()),
        "memory_gib": f"{memory['MemTotal'] / GIB:.2f}",
        "swap_gib": f"{memory['SwapTotal'] / GIB:.2f}",
        "kernel": run(["uname", "-r"]).stdout.strip(),
        "engine": run(["docker", "version", "--format", "{{.Server.Version}}"]).stdout.strip(),
        "compose": run(["docker", "compose", "version", "--short"]).stdout.strip(),
    }


def peaks_by_stage(samples: list[Sample]) -> dict[str, dict[str, int]]:
    """단계마다의 컨테이너별 최고 표본."""
    by_stage: dict[str, dict[str, int]] = {}
    for sample in samples:
        inside = by_stage.setdefault(sample.stage, {})
        for name, value in sample.containers.items():
            inside[name] = max(inside.get(name, 0), value)
    return by_stage


def totals(samples: list[Sample]) -> dict[str, object]:
    together = max(samples, key=lambda sample: sum(sample.containers.values()))
    host = max(samples, key=lambda sample: sample.host_used)
    return {
        "containers_sum_peak_mib": round(sum(together.containers.values()) / MIB),
        "containers_sum_peak_stage": together.stage,
        "host_used_peak_gib": round(host.host_used / GIB, 2),
        "host_used_peak_stage": host.stage,
        "swap_used_peak_mib": round(max(sample.swap_used for sample in samples) / MIB),
        "lowest_free_disk_gib": round(min(sample.disk_free for sample in samples) / GIB, 1),
        "samples": len(samples),
    }


def show_stages(stages: list[Stage], samples: list[Sample]) -> None:
    print("\n== 단계마다의 시간, 남은 디스크(GiB), 메모리(GiB) ==")
    for stage in stages:
        inside = [sample for sample in samples if sample.stage == stage.name]
        line = f"{stage.name:16} {stage.seconds:7.0f}초  앞 {stage.free_before / GIB:6.1f}"
        line += f"  뒤 {stage.free_after / GIB:6.1f}"
        if inside:
            line += f"  가장 적게 {min(sample.disk_free for sample in inside) / GIB:6.1f}"
            line += f"  기계 최고 {max(sample.host_used for sample in inside) / GIB:5.2f}"
            together = max(sum(sample.containers.values()) for sample in inside)
            line += f"  컨테이너 합 최고 {together / GIB:5.2f}"
        print(f"{line}  {stage.note}")


def show_containers(
    states: dict[str, dict[str, Container]],
    by_stage: dict[str, dict[str, int]],
    final: dict[str, int],
) -> None:
    columns = ("up-rag", "up-agent-os", "ingest", "search", "ingest-large", "end")
    print("\n== 컨테이너마다의 메모리(MiB): 단계마다의 표본 최고, 끝 표본, cgroup memory.peak ==")
    heading = " ".join(f"{column:>11}" for column in (*columns, "끝", "peak"))
    print(f"{'':36} {heading}")
    for project, found in states.items():
        for service, state in found.items():
            values = [by_stage.get(column, {}).get(state.name) for column in columns]
            values += [final.get(state.name), state.memory_peak]
            cells = " ".join(
                f"{'-' if value is None else format(value / MIB, '.0f'):>11}" for value in values
            )
            print(f"{project + '/' + service:36} {cells}")


def report(
    context: Context, sampler: Sampler, stages: list[Stage], rounds: Rounds, oom_before: int
) -> dict[str, object]:
    """결과와 판정을 찍고 같은 값을 담은 묶음을 낸다."""
    states = {project: containers(project) for project in EXPECTED}
    samples = sampler.samples
    failures = judge(states, oom_kills() - oom_before, samples)
    final = sampler.take().containers
    by_stage = peaks_by_stage(samples)
    summary: dict[str, object] = {
        "verdict": verdict(failures, measured=len(stages) - len(rounds.unmeasured)),
        "failures": failures,
        "machine": machine(),
        "stages": [asdict(stage) for stage in stages],
        "containers": {
            project: {service: asdict(state) for service, state in found.items()}
            for project, found in states.items()
        },
        "peaks_by_stage_bytes": by_stage,
        "end_bytes": final,
        "containers_sum_end_mib": round(sum(final.values()) / MIB),
        "sample_errors": sampler.errors,
        "docker_system_df": run(["docker", "system", "df"]).stdout,
        "docker_images": run(
            ["docker", "images", "--format", "{{.Repository}}:{{.Tag}}\t{{.Size}}"]
        ).stdout,
        **context.notes,
    }
    if samples:
        summary |= totals(samples)
    print("\n== 기계 ==")
    print(summary["machine"])
    show_stages(stages, samples)
    show_containers(states, by_stage, final)
    print("\n== 합계 ==")
    for name in ("containers_sum_end_mib", "sample_errors", *(totals(samples) if samples else ())):
        print(f"{name} {summary[name]}")
    print("\n== 디스크를 쓰는 것 ==")
    print(summary["docker_system_df"])
    print(summary["docker_images"])
    print("\n== 판정 ==")
    print(rounds.summary())
    for failure in failures:
        print(f"어긋남 {failure}")
    print(f"결론: {summary['verdict']}")
    return summary


def diagnose(context: Context) -> None:
    """어긋났거나 다시 뜬 컨테이너의 상태와 마지막 로그를 찍는다."""
    for project in EXPECTED:
        folder = directory(context, project)
        if not (folder / "compose.yaml").is_file():
            continue
        print(attempt(compose(project, ["ps", "--all"]), cwd=folder).stdout)
        restarted = [name for name, state in containers(project).items() if state.restarts]
        for service in sorted({*wrong_states(project), *restarted}):
            command = compose(project, ["logs", "--no-color", "--tail", "40", service])
            done = attempt(command, cwd=folder)
            print(f"--- {project}/{service} ---\n{done.stdout[-4000:]}{done.stderr[-500:]}")


def clean_up(context: Context) -> None:
    """이 실행이 만든 것만 지운다. 두 프로젝트의 컨테이너와 볼륨, `mkdtemp` 로 만든 폴더다."""
    for project in (AOS_PROJECT, RAG_PROJECT):
        folder = directory(context, project)
        if (folder / "compose.yaml").is_file():
            command = compose(project, ["down", "--volumes", "--remove-orphans", "--timeout", "10"])
            done = attempt(command, cwd=folder)
            if done.returncode != 0:
                print(f"{project} 를 내리지 못했다: {done.stderr[-500:]}", file=sys.stderr)
    # 모델 폴더는 uid 10001 의 것이라 권한이 든다.
    attempt(privileged(["rm", "-rf", str(context.work)]))


def measure_and_report(
    context: Context, sampler: Sampler, rounds: Rounds, out: Path | None
) -> object:
    """재고, 찍고, 적는다. 결론을 낸다."""
    oom_before = oom_kills()
    stages = measure(context, sampler, rounds)
    sampler.stage = "end"
    time.sleep(30)  # 마지막 단계 뒤의 메모리를 몇 번 더 본다
    sampler.stop()
    summary = report(context, sampler, stages, rounds, oom_before)
    if out is not None:
        out.write_text(json.dumps(summary, ensure_ascii=False, indent=2), "utf-8")
    if summary["verdict"] != "오른다":
        diagnose(context)
    return summary["verdict"]


def main() -> int:
    parser = argparse.ArgumentParser(description=(__doc__ or "").split("\n\n")[0])
    parser.add_argument("--out", type=Path, help="결과를 JSON 으로도 쓸 파일")
    options = parser.parse_args()

    for project in EXPECTED:
        if containers(project):
            print(f"{project} 의 컨테이너가 이미 있다. 지운 뒤 다시 돌린다", file=sys.stderr)
            return 1
    docker_root = Path(run(["docker", "info", "--format", "{{.DockerRootDir}}"]).stdout.strip())
    if not docker_root.exists():
        docker_root = Path("/")
    context = Context(work=Path(tempfile.mkdtemp(prefix="dpp-joint-")))
    context.work.chmod(0o755)
    sampler = Sampler(docker_root)
    sampler.start()
    rounds = Rounds()
    try:
        outcome = measure_and_report(context, sampler, rounds, options.out)
    finally:
        sampler.stop()
        clean_up(context)
    return 0 if outcome == "오른다" and not rounds.exit_code() else 1


if __name__ == "__main__":
    raise SystemExit(main())
