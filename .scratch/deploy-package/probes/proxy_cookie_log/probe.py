"""ADR 0072 가 명세에 넘긴 확인. 양쪽 프록시의 기록에 `Cookie` 머리의 값이 남는가.

통합 배포는 세 화면을 같은 서버 이름에서 포트만 달리 연다. 그래서 한쪽의 로그인 쿠키가 다른 쪽의
프록시로도 간다(ADR 0072 Consequences "한쪽의 로그인 쿠키가 다른 쪽의 포트로도 간다"). 그 값이 그
프록시의 기록(접속 기록과 오류 기록)에 남으면, 한쪽의 기록을 읽을 수 있는 사람이 다른 쪽의 로그인
쿠키를 얻는다.

재는 모양. 프록시마다 진짜 설정 폴더(`nginx.conf`, `site.conf`)를 그대로 얹고 그 구성 파일이 고정한
nginx 이미지를, 그 구성 파일과 같은 사용자(101)와 읽기 전용 루트로 띄운다. 인증서는 그 자리에서 만든
자체 서명이다. 뒷단은 띄우지 않으므로 넘기는 요청은 502 나 404 로 끝난다(오류 기록에도 줄이 남는다).
컨테이너 안에서 `curl` 로 리스너마다 요청 하나를 보낸다. 요청은 경로와 쿼리 문자열과 `Cookie` 머리에
표지를 싣고, 표지 셋은 회차마다 리스너마다 새로 만든 서로 다른 값이다. 그래서 어느 리스너의 기록에
무엇이 남았는지를 리스너마다 따로 가른다.

회차와 표지. 프록시마다 둘이다.
- 그대로: 표지는 리스너마다 경로 표지가 든 줄이 기록에 있는 것이다(요청이 닿아 기록됐다). 그 뒤
  리스너마다 쿠키 표지가 기록 전체(표준 출력과 오류)에 없는지 본다. 쿼리 표지가 남은 리스너는
  결과로 적는다.
- 대조: 같은 설정의 사본에서 접속 기록의 형식만 요청 줄(`$request`)과 `$http_cookie` 를 찍게
  바꾼다. 리스너마다 쿠키 표지와 쿼리 표지가 둘 다 기록에 있어야 한다. 쿠키 머리와 쿼리 문자열이
  그 리스너까지 갔고, 남았다면 이 프로브가 잡는다는 뜻이다. 하나라도 없으면 측정이 아니다.

못 보는 것. 뒷단(화면 서버, API 서버)의 기록. 오류 기록의 수준을 `debug` 로 낮춘 프록시(nginx 의
debug 기록은 요청 머리를 찍는다. 두 설정은 `notice` 다). 운영자가 `site.conf` 를 고친 뒤.

다시 돌리기: 저장소 루트에서
`uv run python .scratch/deploy-package/probes/proxy_cookie_log/probe.py --agent-os-rev <이 저장소의
커밋> --rag-standalone <문서 검색 서버의 deploy/standalone 폴더>`. 이 저장소의 프록시 설정은 작업
트리가 아니라 그 커밋에서 꺼낸다. Docker 가 떠 있어야 한다. 만든 것은 `dpp-cookie-` 로 시작하는
컨테이너와 네트워크, 임시 폴더 하나이고 끝에 지운다. 지우지 못하면 종료 코드 1 이다.
"""

from __future__ import annotations

import argparse
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT))

from tools.probe_kit import Rounds  # noqa: E402

PREFIX = "dpp-cookie-"
LISTEN = re.compile(r"^\s*listen\s+(\d+)(\s+ssl)?\s*;", re.MULTILINE)
ACCESS = re.compile(r"access_log\s+/dev/stdout[^;]*;")


def run(args: list[str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run(args, capture_output=True, text=True, timeout=180, check=False)


def must(result: subprocess.CompletedProcess[str]) -> str:
    if result.returncode != 0:
        tail = result.stderr[-400:]
        raise RuntimeError(f"{result.args!r} 가 {result.returncode} 로 끝났다: {tail}")
    return result.stdout


def images(compose_text: str) -> tuple[str, str]:
    """구성 파일이 고정한 nginx 이미지와, 인증서를 만들 openssl 이 든 postgres 계열 이미지."""
    loaded: object = yaml.safe_load(compose_text)
    services = loaded.get("services") if isinstance(loaded, dict) else None
    if not isinstance(services, dict):
        raise RuntimeError("구성 파일에 services 가 없다")
    found: dict[str, str] = {}
    for name in ("proxy", "postgres"):
        body = services.get(name)
        image = body.get("image") if isinstance(body, dict) else None
        if not isinstance(image, str):
            raise RuntimeError(f"서비스 {name} 의 image 를 읽지 못했다")
        found[name] = image
    return found["proxy"], found["postgres"]


@dataclass(frozen=True)
class Sent:
    """프록시 하나에 보낸 요청의 표지(리스너의 포트마다 하나씩)와, 그 뒤에 읽은 기록 전체."""

    label: str
    log: str
    paths: dict[int, str]
    cookies: dict[int, str]
    queries: dict[int, str]


def listeners_of(label: str, folder: Path) -> list[tuple[int, bool]]:
    """`site.conf` 의 `listen` 줄에서 포트와, TLS 리스너인지를 읽는다."""
    site = (folder / "site.conf").read_text(encoding="utf-8")
    found = [(int(port), bool(ssl)) for port, ssl in LISTEN.findall(site)]
    if not found:
        raise RuntimeError(f"{label}: site.conf 에서 listen 줄을 찾지 못했다")
    return found


def log_request_and_cookie(label: str, folder: Path) -> None:
    """대조용 사본을 만든다. 접속 기록의 형식만 요청 줄과 `Cookie` 머리를 찍게 바꾼다."""
    site = (folder / "site.conf").read_text(encoding="utf-8")
    changed, count = ACCESS.subn("access_log /dev/stdout dppcookie;", site)
    listeners = listeners_of(label, folder)
    if count != len(listeners):
        raise RuntimeError(f"{label}: access_log 줄 {count}개, 리스너 {len(listeners)}개")
    form = "log_format dppcookie '$request \"$http_cookie\"';\n"
    (folder / "site.conf").write_text(form + changed, encoding="utf-8")


def send(label: str, folder: Path, mount: str, nginx: str, tls: Path) -> Sent:
    """프록시 하나를 띄워 리스너마다 요청을 보내고 기록을 읽는다. 요청이 기록에 닿았는지도 본다."""
    listeners = listeners_of(label, folder)
    token = secrets.token_hex(3)
    name, network = f"{PREFIX}{token}", f"{PREFIX}net-{token}"
    paths = {port: f"pt{secrets.token_hex(8)}" for port, _ in listeners}
    cookies = {port: f"ck{secrets.token_hex(8)}" for port, _ in listeners}
    queries = {port: f"qs{secrets.token_hex(8)}" for port, _ in listeners}
    must(run(["docker", "network", "create", network]))
    must(
        run(
            ["docker", "run", "-d", "--name", name, "--network", network, "--user", "101:101"]
            + ["--read-only", "--tmpfs", "/tmp", "--cap-drop", "ALL"]
            + ["-v", f"{folder}:{mount}:ro", "-v", f"{tls}:/etc/nginx/tls:ro", nginx]
            + ["nginx", "-c", f"{mount}/nginx.conf", "-g", "daemon off;"]
        )
    )
    time.sleep(2)
    for port, ssl in listeners:
        scheme = "https" if ssl else "http"
        url = f"{scheme}://127.0.0.1:{port}/{paths[port]}?probe={queries[port]}"
        header = f"Cookie: __Host-probe_at={cookies[port]}"
        done = run(["docker", "exec", name, "curl", "-sk", "-o", "/dev/null", "-H", header, url])
        if done.returncode != 0:
            raise RuntimeError(f"{label}: {port} 에 요청을 보내지 못했다(curl {done.returncode})")
    time.sleep(1)
    logs = run(["docker", "logs", name])
    text = logs.stdout + logs.stderr
    missing = [port for port, mark in paths.items() if mark not in text]
    if missing:
        raise RuntimeError(f"표지 없음: {label} 의 리스너 {missing} 의 요청이 기록에 없다")
    return Sent(label, text, paths, cookies, queries)


def ports_with(marks: dict[int, str], log: str) -> list[int]:
    """표지가 기록에 든 리스너의 포트."""
    return sorted(port for port, mark in marks.items() if mark in log)


def read_as_is(sent: Sent) -> str:
    """고치지 않은 설정의 기록에서, 리스너마다 쿠키 표지와 쿼리 표지가 남았는지 적는다."""
    kept = ports_with(sent.cookies, sent.log)
    with_query = ports_with(sent.queries, sent.log)
    lines = sum(
        1 for line in sent.log.splitlines() if any(mark in line for mark in sent.paths.values())
    )
    cookie = f"남는다{kept}" if kept else "남지 않는다"
    query = f"남는다{with_query}" if with_query else "남지 않는다"
    return f"쿠키 값 {cookie}, 쿼리 문자열 {query}(리스너 {sorted(sent.paths)}, 표지 줄 {lines})"


def read_control(sent: Sent) -> str:
    """쿠키와 요청 줄을 찍게 바꾼 설정의 기록에, 리스너마다 두 표지가 다 있는지 본다."""
    every = sorted(sent.paths)
    if ports_with(sent.cookies, sent.log) != every or ports_with(sent.queries, sent.log) != every:
        raise RuntimeError(f"표지 없음: {sent.label} 대조에서 표지가 빠진 리스너가 있다")
    return f"대조: 쿠키와 요청 줄을 찍는 형식이면 리스너 {every} 모두에서 둘 다 잡힌다"


def clean() -> list[str]:
    """`dpp-cookie-` 로 시작하는 컨테이너와 네트워크를 지우고, 남은 것의 이름을 돌려준다."""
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
    parser.add_argument("--rag-standalone", type=Path, required=True)
    parser.add_argument("--agent-os-rev", required=True, help="프록시 설정을 꺼낼 이 저장소의 커밋")
    args = parser.parse_args()
    rag: Path = args.rag_standalone.resolve()
    rev: str = args.agent_os_rev

    commit = must(run(["git", "-C", str(ROOT), "rev-parse", rev])).strip()
    base = Path(tempfile.mkdtemp(prefix="dpp-cookie-"))
    rounds = Rounds()
    try:
        ours = base / "agent-os"
        ours.mkdir()
        show = ["git", "-C", str(ROOT), "show"]
        for name in ("nginx.conf", "site.conf"):
            text = must(run([*show, f"{commit}:deploy/standalone/proxy/{name}"]))
            (ours / name).write_text(text, encoding="utf-8")
        ours_compose = must(run([*show, f"{commit}:deploy/standalone/compose.yaml"]))
        rag_compose = (rag / "compose.yaml").read_text(encoding="utf-8")
        nginx, tool = images(ours_compose)
        rag_nginx, _ = images(rag_compose)
        print(f"agent-os {commit}, nginx {nginx[-12:]}, 문서 검색 서버 nginx {rag_nginx[-12:]}")

        tls = base / "tls"
        tls.mkdir()
        must(
            run(
                ["docker", "run", "--rm", "--user", "0:0", "-v", f"{tls}:/work"]
                + ["--entrypoint", "openssl", tool, "req", "-x509", "-newkey", "rsa:2048"]
                + ["-nodes", "-keyout", "/work/privkey.pem", "-out", "/work/fullchain.pem"]
                + ["-subj", "/CN=localhost", "-days", "1"]
            )
        )
        must(
            run(
                ["docker", "run", "--rm", "--user", "0:0", "-v", f"{tls}:/work"]
                + ["--entrypoint", "chmod", tool, "644", "/work/privkey.pem", "/work/fullchain.pem"]
            )
        )
        sides = (
            ("agent-os", ours, "/etc/agent-os/proxy", nginx),
            ("문서 검색 서버", rag / "proxy", "/etc/rag-engine/proxy", rag_nginx),
        )
        for index, (label, source, mount, image) in enumerate(sides):
            as_is, control = base / f"{index}-as-is", base / f"{index}-control"
            shutil.copytree(source, as_is)
            with rounds.round(f"{label} 그대로") as current:
                sent = send(label, as_is, mount, image, tls)
                current.mark(measured=True, result=read_as_is(sent))
            clean()
            shutil.copytree(source, control)
            with rounds.round(f"{label} 대조") as current:
                log_request_and_cookie(label, control)
                sent = send(label, control, mount, image, tls)
                current.mark(measured=True, result=read_control(sent))
            clean()
    finally:
        left = clean()
        cleared = run(
            ["docker", "run", "--rm", "--user", "0:0", "-v", f"{base}:/work", "busybox:1.36"]
            + ["sh", "-c", "rm -rf /work/tls"]
        )
        shutil.rmtree(base, ignore_errors=True)
    print(rounds.summary())
    for entry in rounds.measured:
        print(f"  {entry.label}: {entry.result}")
    if left or cleared.returncode != 0 or base.exists():
        print(f"지우지 못한 것: {left} {base if base.exists() else ''}")
        return 1
    if any("쿠키 값 남는다" in entry.result for entry in rounds.measured):
        return 1
    return rounds.exit_code()


if __name__ == "__main__":
    raise SystemExit(main())
