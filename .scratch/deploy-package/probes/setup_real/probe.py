"""통합 배포의 처음 채우기 돕기를 진짜 Docker 로 본다(deploy-package 티켓 04).

**가짜 docker 시험이 못 보는 것**을 본다. root 가 아니고 `docker` 그룹에만 든 계정으로
`bash manage.sh setup` 을 `sudo` 없이 쳐, 컨테이너 안에서 놓은 키의 주인과 권한, root 만 읽는
원본(권한 700 폴더 안, 심볼릭 링크, 빈칸과 쉼표가 든 경로)에서도 되는 것을 본다. 이어서 위젯 테스트
페이지의 키와 설정 파일 둘을 `up_real` 프로브의 차례대로 손으로 채우고 `bash manage.sh up` 으로 두
묶음을 띄워, 443·80·8443·8444·8445 가 서버 밖에서 열리고 9443 은 서버 자신에서만 열리는 것을 본다.
끝으로 인증서를 바꿔 `setup` 을 다시 치고, `up` 으로는 새 인증서가 들어가지 않는 것과 `setup` 이
알린 명령을 글자 그대로 치면 들어가는 것을 본다. 그 앞에, 인증서와 키를 바꿔 주거나 짝이 아닌
둘, DER 이나 PKCS#12 인증서, 개인 키를 이어 붙인 인증서를 주면 1 로 끝나고 놓인 파일이 그대로인
것을 본다.

**"서버 밖"**은 기본 브리지 네트워크의 컨테이너에서 서버의 바깥 주소로 잇는 것으로 가늠한다. 다른
기계에서 보지는 않았다.

**표지.** 거절을 기대하는 회차는 거절의 까닭(Permission denied, 이어지지 않음)을 보고, 같은 회차에
닿아야 하는 대조를 함께 둔다. 비밀 값은 출력에 싣지 않고 길이와 일치 여부만 적는다.

**못 보는 것.** rootless Docker 와 `userns-remap`(보증하지 않는다), Compose 2.20.2(`join_shape` 가
본다), 운영자의 진짜 인증서, 화면에서 묻는 길(가짜 터미널 시험이 본다), 검색 토큰과 답(08, 13).

**필요한 것.** 리눅스, Docker Engine 28.3.3 이상과 Compose 2.20.2 이상, openssl, setpriv, root,
비어 있는 80·443·3000·8443·8444·8445·9443 포트, 인터넷(GitHub Release, Docker Hub, ghcr.io,
huggingface.co). 프록시가 https 를 가로채는 기계는 `--ca-bundle` 을 준다(`up_real` 과 같다).

**다시 돌리기.** 저장소 루트에서
`uv run python .scratch/deploy-package/probes/setup_real/probe.py`. `--keep` 을 주면 끝에 컨테이너와
작업 폴더를 남긴다.
"""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import os
import shutil
import socket
import ssl
import stat
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT))

from tools.probe_kit import Rounds  # noqa: E402

_spec = importlib.util.spec_from_file_location(
    "up_real_probe", ROOT / ".scratch" / "deploy-package" / "probes" / "up_real" / "probe.py"
)
assert _spec is not None and _spec.loader is not None
up_real = importlib.util.module_from_spec(_spec)
sys.modules["up_real_probe"] = up_real
_spec.loader.exec_module(up_real)

SERVER_NAME = up_real.SERVER_NAME
OPERATOR_UID = 12345
SECRET_NAMES = {
    "agent-os": ("AGENT_OS_DATABASE_PASSWORD", "WIDGET_ADMIN_DATABASE_PASSWORD"),
    "rag-engine": ("POSTGRES_PASSWORD", "QDRANT_API_KEY"),
}
OPEN_PORTS = (443, 80, 8443, 8444, 8445)


def operator(args: list[str], home: Path) -> list[str]:
    """`docker` 그룹에만 든 root 아닌 계정으로 돌리는 명령."""
    group = str(os.stat("/var/run/docker.sock").st_gid)
    return ["setpriv", "--reuid", str(OPERATOR_UID), "--regid", str(OPERATOR_UID)] + [
        "--groups",
        group,
        "env",
        f"HOME={home}",
        *args,
    ]


def issue_certificate(folder: Path, number: int) -> tuple[Path, Path]:
    """letsencrypt 처럼 `archive/` 의 파일을 `live/` 의 링크가 가리키는 원본. root 만 읽는다."""
    archive = folder / "archive"
    live = folder / "live"
    for part in (folder, archive, live):
        part.mkdir(exist_ok=True)
        part.chmod(0o700)
    up_real.run(
        ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2"]
        + ["-subj", f"/CN={SERVER_NAME}", "-addext", f"subjectAltName=DNS:{SERVER_NAME}"]
        + ["-keyout", str(archive / f"privkey{number}.pem")]
        + ["-out", str(archive / f"fullchain{number}.pem")]
    )
    links: list[Path] = []
    for name in ("fullchain", "privkey"):
        (archive / f"{name}{number}.pem").chmod(0o600)
        link = live / f"{name}.pem"
        link.unlink(missing_ok=True)
        link.symlink_to(f"../archive/{name}{number}.pem")
        links.append(link)
    return links[0], links[1]


def env_values(path: Path) -> dict[str, str]:
    pairs = (line.split("=", 1) for line in path.read_text(encoding="utf-8").splitlines())
    return {pair[0]: pair[1] for pair in pairs if len(pair) == 2 and not pair[0].startswith("#")}


def owner_and_mode(path: Path) -> str:
    seen = path.stat()
    return f"{seen.st_uid}:{seen.st_gid} {stat.S_IMODE(seen.st_mode):o}"


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def server_address() -> str:
    """기본 경로로 나가는 주소. 패킷은 보내지 않는다."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
        probe.connect(("192.0.2.1", 9))
        return str(probe.getsockname()[0])


def outside_reaches(address: str, port: int) -> bool:
    done = up_real.attempt(
        ["docker", "run", "--rm", "busybox:1.36", "nc", "-z", "-w", "3", address, str(port)],
        timeout=120,
    )
    return done.returncode == 0


def served_certificate(port: int) -> str:
    context = ssl.create_default_context()
    context.check_hostname = False
    context.verify_mode = ssl.CERT_NONE
    with socket.create_connection(("127.0.0.1", port), timeout=10) as raw:
        with context.wrap_socket(raw, server_hostname=SERVER_NAME) as secured:
            der = secured.getpeercert(binary_form=True)
    assert der is not None
    return hashlib.sha256(der).hexdigest()


def certificate_digest(path: Path) -> str:
    return hashlib.sha256(ssl.PEM_cert_to_DER_cert(path.read_text(encoding="ascii"))).hexdigest()


def check_filled(bundle: Path, rounds: Rounds, cert: Path, key: Path) -> None:
    with rounds.round("두 .env 의 주인과 권한") as slot:
        seen = [owner_and_mode(bundle / folder / ".env") for folder in SECRET_NAMES]
        want = f"{OPERATOR_UID}:{OPERATOR_UID} 600"
        slot.mark(measured=seen == [want, want], result=", ".join(seen))
    with rounds.round("비밀 값 넷은 16진수 64자이고 서로 다르다") as slot:
        values = [
            env_values(bundle / folder / ".env").get(name, "")
            for folder, names in SECRET_NAMES.items()
            for name in names
        ]
        ok = all(len(value) == 64 and set(value) <= set("0123456789abcdef") for value in values)
        slot.mark(
            measured=ok and len(set(values)) == 4,
            result=f"길이 {[len(value) for value in values]}, 다른 값 {len(set(values))}",
        )
    for folder in ("agent-os", "rag-engine"):
        with rounds.round(f"{folder}/tls: 키의 주인과 권한, 원본과 같은 내용") as slot:
            tls = bundle / folder / "tls"
            seen = (
                owner_and_mode(tls / "privkey.pem"),
                owner_and_mode(tls / "fullchain.pem"),
                digest(tls / "privkey.pem") == digest(key),
                digest(tls / "fullchain.pem") == digest(cert),
                sorted(path.name for path in tls.glob("*.manage-new")),
            )
            slot.mark(measured=seen == ("0:101 640", "0:0 644", True, True, []), result=str(seen))
    with rounds.round("rag-engine/models/embedding 의 주인") as slot:
        seen_owner = owner_and_mode(bundle / "rag-engine" / "models" / "embedding").split()[0]
        slot.mark(measured=seen_owner == "10001:10001", result=seen_owner)


def measure(bundle: Path, work: Path, rounds: Rounds, ca: Path | None) -> None:
    home = work / "home"
    originals = work / "certs, 원본"
    cert, key = issue_certificate(originals, 1)

    with rounds.round("대조: 운영자의 셸은 원본 키를 읽지 못한다") as slot:
        done = up_real.attempt(operator(["cat", str(key)], home))
        slot.mark(
            measured=done.returncode != 0 and "Permission denied" in done.stderr,
            result=f"cat 종료 {done.returncode}",
        )

    setup = ["bash", "manage.sh", "setup", "--server-name", SERVER_NAME]
    setup += ["--tls-cert", str(cert), "--tls-key", str(key)]
    with rounds.round("root 아닌 계정의 bash manage.sh setup") as slot:
        done = up_real.attempt(operator(setup, home), cwd=bundle, timeout=900)
        secrets_seen = [
            name
            for folder, names in SECRET_NAMES.items()
            for name in names
            if (value := env_values(bundle / folder / ".env").get(name, ""))
            and value in done.stdout + done.stderr
        ]
        slot.mark(
            measured=done.returncode == 0 and not secrets_seen,
            result=f"종료 {done.returncode}, 출력에 보인 비밀 {secrets_seen}",
        )
    print((done.stdout + done.stderr)[-3000:])
    if done.returncode != 0:
        return
    check_filled(bundle, rounds, cert, key)

    with rounds.round("COMPOSE_FILE 과 포트 줄") as slot:
        search = env_values(bundle / "rag-engine" / ".env")
        seen_lines = [
            env_values(bundle / "agent-os" / ".env").get("COMPOSE_FILE"),
            search.get("COMPOSE_FILE"),
            search.get("RAG_ALLOWED_HOSTS"),
            search.get("RAG_ENGINE_ADMIN_PORT"),
            search.get("RAG_ENGINE_API_BIND"),
            search.get("RAG_ENGINE_API_PORT"),
        ]
        want_lines = [
            "compose.yaml:../join/agent-os.yaml",
            "compose.yaml:../join/rag-engine.yaml",
            f"{SERVER_NAME},rag-engine",
            "8445",
            "127.0.0.1",
            "9443",
        ]
        slot.mark(measured=seen_lines == want_lines, result=str(seen_lines))

    with rounds.round("다시 친 setup(옵션 없이)은 두 .env 와 키를 바꾸지 않는다") as slot:
        watched = [bundle / folder / ".env" for folder in SECRET_NAMES]
        watched += [bundle / folder / "tls" / "privkey.pem" for folder in SECRET_NAMES]
        before = [(digest(path), path.stat().st_mtime_ns) for path in watched]
        done = up_real.attempt(operator(["bash", "manage.sh", "setup"], home), cwd=bundle)
        after = [(digest(path), path.stat().st_mtime_ns) for path in watched]
        slot.mark(
            measured=done.returncode == 0 and before == after,
            result=f"종료 {done.returncode}, 같음 {before == after}",
        )

    # 05 가 맡을 키와 설정 파일 둘은 손으로 채운다.
    fill_portal(bundle / "agent-os")
    if ca is not None:
        up_real.trust_proxy_in_embedding(bundle / "rag-engine", ca)

    with rounds.round("root 아닌 계정의 bash manage.sh up") as slot:
        began = time.monotonic()
        done = up_real.attempt(
            operator(["bash", "manage.sh", "up"], home), cwd=bundle, timeout=2700
        )
        took = time.monotonic() - began
        table = done.stdout.split("== 결과 ==")[-1].strip().replace("\n", " / ")
        ok = done.returncode == 0 and table.count("떴습니다") == 2
        slot.mark(measured=ok, result=f"종료 {done.returncode}, {took:.0f}초, {table}")
    if not ok:
        print((done.stdout + done.stderr)[-4000:])
        return

    address = server_address()
    for port in OPEN_PORTS:
        with rounds.round(f"서버 밖에서 {port} 이 열린다") as slot:
            reached = outside_reaches(address, port)
            slot.mark(measured=reached, result=f"이어짐 {reached}")
    with rounds.round("9443 은 서버 자신에서만 열린다") as slot:
        with socket.create_connection(("127.0.0.1", 9443), timeout=10):
            local = True
        reached = outside_reaches(address, 9443)
        # 같은 길의 443 이 이어져야 거절이 길의 고장이 아니다.
        control = outside_reaches(address, 443)
        slot.mark(
            measured=local and control and not reached,
            result=f"127.0.0.1 {local}, 밖 {reached}, 대조 443 {control}",
        )

    refuse_wrong_pairs(bundle, originals, home, rounds)
    replace_certificate(bundle, originals, home, rounds)


def fill_portal(folder: Path) -> None:
    private = folder / "portal" / "keys" / "portal.pem"
    up_real.run(
        ["openssl", "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:2048"]
        + ["-out", str(private)]
    )
    os.chown(private, 0, 10001)
    private.chmod(0o640)
    public = up_real.run(["openssl", "pkey", "-in", str(private), "-pubout"]).strip()
    origin = f"https://{SERVER_NAME}"
    sites = folder / "site" / "sites.toml"
    up_real.replace_once(sites, 'issuer = "https://www.example.com"', f'issuer = "{origin}"')
    up_real.replace_once(sites, '["https://agent.example.com"]', f'["{origin}"]')
    up_real.replace_once(sites, 'agents = ["calc"]', 'agents = ["assistant"]')
    placeholder = "-----BEGIN PUBLIC KEY-----\n(공개 키로 바꾼다)\n-----END PUBLIC KEY-----"
    up_real.replace_once(sites, placeholder, public)
    origin_line = 'public_origin = "https://agent.example.com"'
    up_real.replace_once(
        folder / "portal" / "portal.toml", origin_line, f'public_origin = "{origin}"'
    )


def refuse_wrong_pairs(bundle: Path, originals: Path, home: Path, rounds: Rounds) -> None:
    placed = [
        bundle / folder / "tls" / name
        for folder in SECRET_NAMES
        for name in ("fullchain.pem", "privkey.pem")
    ]
    before = [digest(path) for path in placed]
    cert, key = originals / "live" / "fullchain.pem", originals / "live" / "privkey.pem"
    first_key = originals / "archive" / "privkey1.pem"
    second_cert, _ = issue_certificate(originals, 2)
    archive = originals / "archive"
    der, p12 = archive / "cert.der", archive / "cert.p12"
    up_real.run(["openssl", "x509", "-in", str(cert), "-outform", "DER", "-out", str(der)])
    up_real.run(
        ["openssl", "pkcs12", "-export", "-in", str(cert), "-inkey", str(key)]
        + ["-passout", "pass:", "-out", str(p12)]
    )
    both = archive / "with-key.pem"
    both.write_text(cert.read_text("ascii") + key.read_text("ascii"), encoding="ascii")
    for label, given, reason in (
        ("인증서와 키를 바꿔 주면", (key, cert), "개인 키가 들어 있습니다"),
        ("짝이 아닌 인증서와 키를 주면", (second_cert, first_key), "서로 짝이 아닙니다"),
        ("DER 형식의 인증서를 주면", (der, key), "PEM 형식이 아닙니다"),
        ("PKCS#12 파일을 인증서로 주면", (p12, key), "PEM 형식이 아닙니다"),
        ("개인 키를 이어 붙인 인증서를 주면", (both, key), "개인 키가 들어 있습니다"),
    ):
        setup = ["bash", "manage.sh", "setup", "--tls-cert", str(given[0])]
        setup += ["--tls-key", str(given[1])]
        with rounds.round(f"{label} 1 로 끝나고 놓인 파일이 그대로다") as slot:
            done = up_real.attempt(operator(setup, home), cwd=bundle, timeout=900)
            same = [digest(path) for path in placed] == before
            left = [path.name for path in bundle.glob("*/tls/*.manage-new")]
            slot.mark(
                measured=done.returncode == 1 and reason in done.stderr and same and not left,
                result=f"종료 {done.returncode}, 같음 {same}, 남은 새 파일 {left}",
            )


def replace_certificate(bundle: Path, originals: Path, home: Path, rounds: Rounds) -> None:
    ports = (443, 8445)
    old = [served_certificate(port) for port in ports]
    cert, key = issue_certificate(originals, 3)
    new = certificate_digest(cert)
    setup = ["bash", "manage.sh", "setup", "--tls-cert", str(cert), "--tls-key", str(key)]
    with rounds.round("새 인증서로 다시 친 setup 이 프록시를 다시 읽히는 명령을 알린다") as slot:
        done = up_real.attempt(operator(setup, home), cwd=bundle, timeout=900)
        commands = [
            line.strip()
            for line in done.stdout.splitlines()
            if line.startswith(("  cd ", "  docker compose exec "))
        ]
        slot.mark(
            measured=done.returncode == 0 and len(commands) == 6,
            result=f"종료 {done.returncode}, 명령 {len(commands)}줄",
        )
    with rounds.round("대조: up 만으로는 옛 인증서가 남는다") as slot:
        done = up_real.attempt(
            operator(["bash", "manage.sh", "up"], home), cwd=bundle, timeout=2700
        )
        seen = [served_certificate(port) for port in ports]
        slot.mark(
            measured=done.returncode == 0 and seen == old and new not in old,
            result=f"up 종료 {done.returncode}, 옛 것 {seen == old}",
        )
    with rounds.round("알린 명령을 글자 그대로 치면 443 과 8445 가 새 인증서를 낸다") as slot:
        script = home / "reload.sh"
        script.write_text("set -e\n" + "\n".join(commands) + "\n", encoding="utf-8")
        script.chmod(0o755)
        done = up_real.attempt(operator(["bash", str(script)], home), timeout=300)
        time.sleep(2)
        seen = [served_certificate(port) for port in ports]
        slot.mark(
            measured=done.returncode == 0 and seen == [new, new],
            result=f"종료 {done.returncode}, 새 것 {[value == new for value in seen]}",
        )


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--keep", action="store_true")
    parser.add_argument("--skip-build", action="store_true", help="지은 이미지를 그대로 쓴다")
    parser.add_argument("--ca-bundle", type=Path)
    args = parser.parse_args()

    up_real.preflight()
    print("engine", up_real.run(["docker", "version", "--format", "{{.Server.Version}}"]).strip())
    print("compose", up_real.run(["docker", "compose", "version", "--short"]).strip())
    print("agent-os", up_real.run(["git", "rev-parse", "--short", "HEAD"]).strip())
    if not args.skip_build:
        up_real.build_images(args.ca_bundle)
        print("이미지 여섯을 지었다", flush=True)

    rounds = Rounds()
    work = Path(tempfile.mkdtemp(prefix="setup-real-"))
    work.chmod(0o755)
    bundle = work / "reference"
    try:
        up_real.lay_out(work)
        (work / "home").mkdir()
        # 운영자가 자기 계정으로 묶음을 푼 것처럼 묶음의 주인을 운영자로 한다.
        up_real.run(["chown", "-R", f"{OPERATOR_UID}:{OPERATOR_UID}", str(bundle)])
        up_real.run(["chown", f"{OPERATOR_UID}:{OPERATOR_UID}", str(work / "home")])
        measure(bundle, work, rounds, args.ca_bundle)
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
