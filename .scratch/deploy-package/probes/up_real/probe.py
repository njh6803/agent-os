"""통합 배포의 켜기를 진짜 Docker 로 끝까지 본다(deploy-package 티켓 03).

손으로 채운 두 묶음을 `bash manage.sh up` 으로 띄워, `serve` 와 `worker` 가 `rag-engine` 에 닿고
잇는 네트워크에 붙은 컨테이너가 셋뿐인지 본다. 그 뒤 Agent OS 폴더에서 `docker compose up -d
--force-recreate serve` 를 직접 쳐도 통로가 남는지, 켜기를 다시 쳐도 컨테이너가 그대로인지 본다.

**손으로 채우는 차례**(두 단독 배포 안내의 3절. 포트, 여는 주소, 받는 서버 이름은 명세 "처음
채우기 돕기"의 표가 적은 통합 배포의 값). 티켓 04부터 10까지의 진짜 Docker 확인이, 아직 명령이
서지 않은 칸을 같은 차례로 채운다. 코드는 `fill_agent_os` 와 `fill_rag_engine` 이다.

Agent OS 폴더(안내 3-1~3-4):

1. `.env.example` 을 `.env` 로 복사해 권한 600, 데이터베이스 비밀번호 둘을 16진수로 채운다.
2. `tls/` 에 인증서와 키를 둔다(시험이라 자기 서명). 키는 `root:101`, 640.
3. `portal/keys/portal.pem` 을 만들어 `root:10001`, 640.
4. `site/sites.toml` 의 `issuer` 와 `allowed_origins` 를 `https://<서버 이름>` 으로, `agents` 를
   `assistant` 로, 공개 키 자리를 3의 공개 키로. `portal/portal.toml` 의 `public_origin` 도 같은
   주소.

문서 검색 서버 폴더(안내 3-1~3-3):

1. `.env.example` 을 `.env` 로 복사해 권한 600. `RAG_ALLOWED_HOSTS=<서버 이름>,rag-engine`,
   `POSTGRES_PASSWORD`(16진수), `QDRANT_API_KEY`(16진수).
2. 같은 파일에 `RAG_ENGINE_ADMIN_PORT=8445`, `RAG_ENGINE_API_BIND=127.0.0.1`,
   `RAG_ENGINE_API_PORT=9443` 을 더한다. 더하지 않으면 443 과 8443 이 Agent OS 와 부딪친다.
3. `tls/` 에 인증서와 키. 키는 `root:101`, 640.
4. `models/embedding` 을 만들고 `models` 를 `10001:10001` 로.

**표지.** 회차마다 재려던 상황이 난 것을 본다. 닿는 확인은 `/health` 200 과 토큰 없는 `/mcp` 401
(받는 서버 이름에 `rag-engine` 이 없으면 421), 닿지 않는 대조는 이름을 찾지 못한 종료 코드, 붙은
컨테이너는 이름의 집합, 다시 만든 것은 컨테이너 ID 가 바뀐 것이다.

**못 보는 것.** 검색 토큰(티켓 08), 문서를 넣고 답을 받는 것(티켓 13), Compose 2.20.2(`join_shape`
프로브가 본다), root 가 아닌 계정, 운영자의 인증서.

**필요한 것.** 리눅스, Docker Engine 28.3.3 이상과 Compose 2.20.2 이상, openssl, root, 비어 있는
80·443·3000·8443·8444·8445·9443 포트, 인터넷(GitHub Release, Docker Hub, ghcr.io,
huggingface.co). 임베딩 모델 약 2.2GiB 를 받는다.

**프록시가 있는 기계.** 컨테이너의 https 를 가로채 다시 맺는 프록시가 있으면 `--ca-bundle` 에 그
인증 기관 묶음을 준다. 빌드의 Dockerfile 사본마다 그것을 믿게 하고, 문서 검색 서버 폴더에
`compose.override.yaml` 을 두어 임베딩 서버가 모델을 받게 한다. 그 파일은 켜기가 잇는 파일과
함께 싣는 것의 확인도 겸한다.

**다시 돌리기.** 저장소 루트에서 `uv run python .scratch/deploy-package/probes/up_real/probe.py`.
`--keep` 을 주면 끝에 컨테이너와 작업 폴더를 남긴다. 비밀 값은 출력에 싣지 않는다.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import secrets
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT))

from tools.probe_kit import Rounds  # noqa: E402

LOCK = ROOT / "deploy" / "reference" / "rag-engine.lock"
NAMESPACE = "agent-os-e2e"
VERSION = "0.1.0-rc.1"
SERVER_NAME = "ref.example.test"
NETWORK = "agent-os-doc-search"
TARGETS = ("serve", "admin", "widget", "portal", "widget-admin", "widget-admin-ui")


def run(args: list[str], *, cwd: Path = ROOT, timeout: float = 300) -> str:
    """명령을 돌려 표준 출력을 준다. 0 이 아니면 오류 글의 끝과 함께 던진다."""
    done = attempt(args, cwd=cwd, timeout=timeout)
    if done.returncode != 0:
        tail = (done.stdout + done.stderr)[-3000:]
        raise RuntimeError(f"{' '.join(args[:4])} … 종료 {done.returncode}\n{tail}")
    return done.stdout


def attempt(
    args: list[str], *, cwd: Path = ROOT, timeout: float = 300
) -> subprocess.CompletedProcess[str]:
    env = {key: value for key, value in os.environ.items() if not key.startswith("COMPOSE_")}
    return subprocess.run(
        args,
        cwd=cwd,
        env=env,
        # 터미널에서 돌려도 관리 명령이 화면에서 묻지 않게 한다.
        stdin=subprocess.DEVNULL,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
        check=False,
    )


# --- 채비 -----------------------------------------------------------------------------------


def with_proxy_ca(dockerfile: Path, work: Path) -> Path:
    """빌드 단계마다 프록시의 인증 기관을 믿게 한 사본. 제품의 Dockerfile 은 고치지 않는다."""
    trust = "/ccr-ca.crt"
    names = ("SSL_CERT_FILE", "NODE_EXTRA_CA_CERTS", "npm_config_cafile", "PIP_CERT")
    lines: list[str] = []
    for line in dockerfile.read_text(encoding="utf-8").split("\n"):
        lines.append(line)
        if line.startswith("FROM "):
            lines.append(f"COPY --from=proxy-ca --chmod=0644 ca.crt {trust}")
            lines.append("ENV " + " ".join(f"{name}={trust}" for name in names))
            lines.append("ENV UV_SYSTEM_CERTS=true UV_NATIVE_TLS=true")
    copy = work / dockerfile.name
    copy.write_text("\n".join(lines), encoding="utf-8")
    ignore = dockerfile.with_name(dockerfile.name + ".dockerignore")
    shutil.copy(ignore, work / ignore.name)
    return copy


def build_images(ca: Path | None) -> None:
    """이미지 여섯. `web/packages/e2e-standalone/e2e/stack.ts` 의 `imagesToRun` 과 같은 꼴이다."""
    work = Path(tempfile.mkdtemp(prefix="up-real-build-"))
    if ca is not None:
        shutil.copy(ca, work / "ca.crt")
    revision = run(["git", "rev-parse", "HEAD"]).strip()
    commands: list[list[str]] = []
    for target in TARGETS:
        repository = run([sys.executable, "tools/release_ci.py", "repository", target]).strip()
        python_image = target in ("serve", "widget-admin")
        names = (
            ("APP_VERSION", "REVISION", "SOURCE")
            if python_image
            else ("IMAGE_VERSION", "IMAGE_REVISION", "IMAGE_SOURCE")
        )
        arguments: list[str] = []
        for name, value in zip(names, (VERSION, revision, "up-real-probe"), strict=True):
            arguments += ["--build-arg", f"{name}={value}"]
        dockerfile = ROOT / "deploy" / "images" / f"{target}.Dockerfile"
        trusted: list[str] = []
        if ca is not None:
            dockerfile = with_proxy_ca(dockerfile, work)
            trusted = ["--build-context", f"proxy-ca={work}"]
        # 화면 이미지 넷은 web/ 만 받아 짓고 라이선스 글을 둘째 맥락(repo)에서 가져온다
        # (`deploy/images/docker-bake.hcl`, pilot-release 03).
        licenses = [] if python_image else ["--build-context", f"repo={ROOT}"]
        commands.append(
            [
                "docker",
                "build",
                *trusted,
                *licenses,
                "--file",
                str(dockerfile),
                *arguments,
                "--tag",
                f"{NAMESPACE}/{repository}:{VERSION}",
                "." if python_image else "web",
            ]
        )
    with ThreadPoolExecutor(max_workers=3) as pool:
        for build in [pool.submit(run, command, timeout=3600) for command in commands]:
            build.result()
    shutil.rmtree(work)


def extract(tarball: Path, into: Path) -> Path:
    into.mkdir(parents=True, exist_ok=True)
    with tarfile.open(tarball) as archive:
        archive.extractall(into, filter="data")
    (folder,) = into.iterdir()
    return folder


def lay_out(work: Path) -> Path:
    """통합 배포의 묶음과 같은 배치를 만든다(명세 "묶음의 배치")."""
    bundle = work / "reference"
    bundle.mkdir()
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
            str(work / "dist"),
        ]
    ).strip()
    extract(ROOT / tarball, work / "aos").rename(bundle / "agent-os")

    lock = dict(
        line.split("=", 1)
        for line in LOCK.read_text(encoding="utf-8").splitlines()
        if line and not line.startswith("#")
    )
    downloaded = work / "rag-engine.tar.gz"
    with urllib.request.urlopen(lock["RAG_ENGINE_BUNDLE_URL"], timeout=120) as response:
        downloaded.write_bytes(response.read())
    digest = hashlib.sha256(downloaded.read_bytes()).hexdigest()
    if digest != lock["RAG_ENGINE_BUNDLE_SHA256"]:
        raise RuntimeError(f"문서 검색 서버 묶음의 해시가 다르다: {digest}")
    extract(downloaded, work / "rag").rename(bundle / "rag-engine")

    shutil.copytree(ROOT / "deploy" / "reference" / "join", bundle / "join")
    shutil.copy(ROOT / "deploy" / "reference" / "manage.sh", bundle / "manage.sh")
    return bundle


def write_env(folder: Path, values: dict[str, str]) -> None:
    """양식의 줄을 값으로 바꿔 `.env` 를 쓴다. 양식에 없는 이름은 끝에 더한다."""
    lines = (folder / ".env.example").read_text(encoding="utf-8").rstrip("\n").split("\n")
    for name, value in values.items():
        places = [i for i, line in enumerate(lines) if line.startswith(f"{name}=")]
        if places:
            lines[places[0]] = f"{name}={value}"
        else:
            lines.append(f"{name}={value}")
    target = folder / ".env"
    target.write_text("\n".join(lines) + "\n", encoding="utf-8")
    target.chmod(0o600)


def certificate(folder: Path) -> None:
    run(
        ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2"]
        + ["-subj", f"/CN={SERVER_NAME}", "-addext", f"subjectAltName=DNS:{SERVER_NAME}"]
        + ["-keyout", str(folder / "privkey.pem"), "-out", str(folder / "fullchain.pem")]
    )
    os.chown(folder / "privkey.pem", 0, 101)
    (folder / "privkey.pem").chmod(0o640)


def replace_once(path: Path, old: str, new: str) -> None:
    text = path.read_text(encoding="utf-8")
    if text.count(old) != 1:
        raise RuntimeError(f"{path.name} 에 바꿀 자리가 하나가 아니다: {old!r}")
    path.write_text(text.replace(old, new), encoding="utf-8")


def fill_agent_os(folder: Path) -> None:
    write_env(
        folder,
        {
            "AGENT_OS_DATABASE_PASSWORD": secrets.token_hex(32),
            "WIDGET_ADMIN_DATABASE_PASSWORD": secrets.token_hex(32),
        },
    )
    certificate(folder / "tls")
    private = folder / "portal" / "keys" / "portal.pem"
    run(
        ["openssl", "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:2048"]
        + ["-out", str(private)]
    )
    os.chown(private, 0, 10001)
    private.chmod(0o640)
    public = run(["openssl", "pkey", "-in", str(private), "-pubout"]).strip()
    origin = f"https://{SERVER_NAME}"
    sites = folder / "site" / "sites.toml"
    replace_once(sites, 'issuer = "https://www.example.com"', f'issuer = "{origin}"')
    replace_once(sites, '["https://agent.example.com"]', f'["{origin}"]')
    replace_once(sites, 'agents = ["calc"]', 'agents = ["assistant"]')
    placeholder = "-----BEGIN PUBLIC KEY-----\n(공개 키로 바꾼다)\n-----END PUBLIC KEY-----"
    replace_once(sites, placeholder, public)
    origin_line = 'public_origin = "https://agent.example.com"'
    replace_once(folder / "portal" / "portal.toml", origin_line, f'public_origin = "{origin}"')


def trust_proxy_in_embedding(folder: Path, ca: Path) -> None:
    """임베딩 서버가 모델을 받을 때 프록시의 인증 기관을 믿게 하는 `compose.override.yaml`.
    운영자가 폴더에 두는 파일과 같은 자리라, 켜기는 잇는 파일과 함께 이 파일도 싣는다."""
    shutil.copy(ca, folder / "proxy-ca.crt")
    (folder / "proxy-ca.crt").chmod(0o644)
    (folder / "compose.override.yaml").write_text(
        "services:\n"
        "  embedding:\n"
        "    environment:\n"
        "      SSL_CERT_FILE: /proxy-ca.crt\n"
        "    volumes:\n"
        "      - ./proxy-ca.crt:/proxy-ca.crt:ro\n",
        encoding="utf-8",
    )


def fill_rag_engine(folder: Path) -> None:
    write_env(
        folder,
        {
            "RAG_ALLOWED_HOSTS": f"{SERVER_NAME},rag-engine",
            "POSTGRES_PASSWORD": secrets.token_hex(24),
            "QDRANT_API_KEY": secrets.token_hex(32),
            "RAG_ENGINE_ADMIN_PORT": "8445",
            "RAG_ENGINE_API_BIND": "127.0.0.1",
            "RAG_ENGINE_API_PORT": "9443",
        },
    )
    certificate(folder / "tls")
    models = folder / "models"
    (models / "embedding").mkdir(parents=True, exist_ok=True)
    run(["chown", "-R", "10001:10001", str(models)])


# --- 관찰 -----------------------------------------------------------------------------------

REACH = (
    "import urllib.error, urllib.request\n"
    "for path in ('/health', '/mcp'):\n"
    "    try:\n"
    "        status = urllib.request.urlopen('http://rag-engine:8000' + path, timeout=10).status\n"
    "    except urllib.error.HTTPError as error:\n"
    "        status = error.code\n"
    "    print(path, status)\n"
)


def reach(container: str) -> str:
    done = attempt(["docker", "exec", container, "python", "-c", REACH], timeout=60)
    return " ".join((done.stdout + done.stderr).split())[-200:]


def attached() -> list[str]:
    out = run(["docker", "network", "inspect", NETWORK, "--format", "{{json .Containers}}"])
    loaded: object = json.loads(out)
    if not isinstance(loaded, dict):
        raise RuntimeError(f"붙은 컨테이너를 읽지 못했다: {out}")
    names: list[str] = []
    for entry in loaded.values():
        name: object = entry.get("Name") if isinstance(entry, dict) else None
        names.append(str(name))
    return sorted(names)


def container_id(name: str) -> str:
    return run(["docker", "inspect", name, "--format", "{{.Id}}"]).strip()[:12]


THREE = ["agent-os-serve-1", "agent-os-worker-1", "rag-engine-server-1"]
# 잇는 네트워크에서 /health 는 200, 토큰 없는 /mcp 는 401 이다. 받는 서버 이름에 없으면 421 이다.
REACHED = "/health 200 /mcp 401"


def check_bridge(rounds: Rounds, when: str) -> None:
    for service in ("serve", "worker"):
        with rounds.round(f"{when}: {service} → rag-engine") as slot:
            seen = reach(f"agent-os-{service}-1")
            slot.mark(measured=seen == REACHED, result=seen)
    with rounds.round(f"{when}: 잇는 네트워크에 붙은 컨테이너") as slot:
        names = attached()
        slot.mark(measured=names == THREE, result=", ".join(names))
    with rounds.round(f"{when}: 대조, 붙지 않은 postgres 는 rag-engine 을 모른다") as slot:
        done = attempt(["docker", "exec", "agent-os-postgres-1", "getent", "hosts", "rag-engine"])
        itself = attempt(["docker", "exec", "agent-os-postgres-1", "getent", "hosts", "postgres"])
        slot.mark(
            measured=done.returncode == 2 and itself.returncode == 0,
            result=f"rag-engine 종료 {done.returncode}, postgres 종료 {itself.returncode}",
        )


def measure(bundle: Path, rounds: Rounds, *, override: bool) -> None:
    for folder in ("agent-os", "rag-engine"):
        with rounds.round(f"채비: {folder} 에 COMPOSE_FILE 줄이 아직 없다") as slot:
            text = (bundle / folder / ".env").read_text(encoding="utf-8")
            slot.mark(measured="COMPOSE_FILE=" not in text)

    with rounds.round("bash manage.sh up") as slot:
        began = time.monotonic()
        done = attempt(["bash", "manage.sh", "up"], cwd=bundle, timeout=2700)
        took = time.monotonic() - began
        table = done.stdout.split("== 결과 ==")[-1].strip().replace("\n", " / ")
        ok = done.returncode == 0 and table.count("떴습니다") == 2
        slot.mark(measured=ok, result=f"종료 {done.returncode}, {took:.0f}초, {table}")
    if not ok:
        print((done.stdout + done.stderr)[-4000:])
        return

    with rounds.round("COMPOSE_FILE 줄") as slot:
        lines = [
            line
            for folder in ("agent-os", "rag-engine")
            for line in (bundle / folder / ".env").read_text(encoding="utf-8").splitlines()
            if line.startswith("COMPOSE_FILE=")
        ]
        expected = [
            "COMPOSE_FILE=compose.yaml:../join/agent-os.yaml",
            "COMPOSE_FILE=compose.yaml:"
            + ("compose.override.yaml:" if override else "")
            + "../join/rag-engine.yaml",
        ]
        slot.mark(measured=lines == expected, result=" | ".join(lines))
    with rounds.round("잇는 네트워크의 IPv6") as slot:
        value = run(["docker", "network", "inspect", NETWORK, "--format", "{{.EnableIPv6}}"])
        slot.mark(measured=value.strip() == "false", result=value.strip())

    check_bridge(rounds, "켜기 뒤")

    before = container_id("agent-os-serve-1")
    with rounds.round("agent-os 폴더에서 docker compose up -d --force-recreate serve") as slot:
        run(
            ["docker", "compose", "up", "-d", "--force-recreate", "--wait", "serve"],
            cwd=bundle / "agent-os",
            timeout=700,
        )
        after = container_id("agent-os-serve-1")
        slot.mark(measured=before != after, result=f"serve {before} → {after}")
    check_bridge(rounds, "serve 를 다시 만든 뒤")

    with rounds.round("켜기를 다시 쳐도 컨테이너가 그대로다") as slot:
        kept = [container_id(name) for name in THREE]
        done = attempt(["bash", "manage.sh", "up"], cwd=bundle, timeout=2700)
        now = [container_id(name) for name in THREE]
        slot.mark(measured=done.returncode == 0 and kept == now, result=f"종료 {done.returncode}")


def clean_up(bundle: Path) -> None:
    for folder in ("agent-os", "rag-engine"):
        if (bundle / folder / ".env").is_file():
            attempt(["docker", "compose", "down", "--volumes"], cwd=bundle / folder, timeout=600)
    attempt(["docker", "network", "rm", NETWORK])


def preflight() -> None:
    """같은 이름의 배치가 있으면 멈춘다. 끝의 `down --volumes` 가 그 데이터를 지운다."""
    if attempt(["docker", "network", "inspect", NETWORK]).returncode == 0:
        raise RuntimeError(f"{NETWORK} 네트워크가 이미 있다. 이 프로브는 멈춘다")
    for project in ("agent-os", "rag-engine"):
        label = f"label=com.docker.compose.project={project}"
        if run(["docker", "ps", "-aq", "--filter", label]).strip():
            raise RuntimeError(f"{project} 프로젝트의 컨테이너가 이미 있다. 이 프로브는 멈춘다")
        if run(["docker", "volume", "ls", "-q", "--filter", label]).strip():
            raise RuntimeError(f"{project} 프로젝트의 볼륨이 이미 있다. 이 프로브는 멈춘다")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--keep", action="store_true")
    parser.add_argument("--skip-build", action="store_true", help="지은 이미지를 그대로 쓴다")
    parser.add_argument(
        "--ca-bundle",
        type=Path,
        help="바깥 통신을 가로채는 프록시가 있는 기계에서 빌드와 모델 받기가 믿을 인증 기관 묶음",
    )
    args = parser.parse_args()

    preflight()
    print("engine", run(["docker", "version", "--format", "{{.Server.Version}}"]).strip())
    print("compose", run(["docker", "compose", "version", "--short"]).strip())
    print("agent-os", run(["git", "rev-parse", "--short", "HEAD"]).strip())
    if not args.skip_build:
        build_images(args.ca_bundle)
        print("이미지 여섯을 지었다")

    rounds = Rounds()
    work = Path(tempfile.mkdtemp(prefix="up-real-"))
    bundle = work / "reference"
    try:
        lay_out(work)
        fill_agent_os(bundle / "agent-os")
        fill_rag_engine(bundle / "rag-engine")
        if args.ca_bundle is not None:
            trust_proxy_in_embedding(bundle / "rag-engine", args.ca_bundle)
        print("두 폴더를 손의 차례대로 채웠다", flush=True)
        measure(bundle, rounds, override=args.ca_bundle is not None)
    finally:
        if args.keep:
            print("남긴 작업 폴더:", work)
        else:
            clean_up(bundle)
            shutil.rmtree(work)
    for entry in rounds.entries:
        mark = "측정" if entry.measured else "측정 아님"
        print(f"[{mark}] {entry.label}: {entry.result}")
    print(rounds.summary().split("\n")[0])
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(main())
