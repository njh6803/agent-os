"""단독 배포의 프록시(nginx)가 로그인 주소의 `?` 뒤를 접속 기록과 오류 기록에 남기는지 잰다.

갈래 셋이다. `before` 는 커밋 `BEFORE_COMMIT` 의 `deploy/standalone/proxy/` 파일이고 `after` 는 작업
트리의 파일이다. `uri-only` 는 `after` 에서 `$uri` 가 빈 요청을 요청 줄의 머리로 가르는 갈래를 빼고
`$uri` 값을 함께 적은 것이다. 그 갈래가 왜 있는지를 재고, `tls-login` 이 지워지는 것이 그 설정도
돈다는 대조다. 셋 다 compose 가 고정한 이미지를 그 설정 폴더만 얹어 띄우고 같은
요청을 날 소켓으로 보낸다(요청 줄을 브라우저나 클라이언트가 다듬지 않는다). 뒷단 컨테이너가 없으므로
넘기는 요청은 502 로 끝나며, 그때 nginx 가 오류 기록에 요청 줄을 적는지도 함께 본다.

회차가 측정인 조건: 사례가 기대한 상태 코드를 받았고 그 회차만 쓰는 표지가 접속 기록에 있다.
`uri-only` 는 바꾼 꼴이 실렸다는 `uri=[` 도 있어야 한다. 결과는 접속 기록과 오류 기록의 그 회차 줄에
비밀 표지가 남았는지다.

못 보는 것: 브라우저가 실제 로그인 서버에서 돌아올 때 보내는 머리, HTTP/2(이 설정은 HTTP/1.1 만
듣는다), TLS 종료를 앞에 둔 다른 프록시.

돌리는 법: 저장소 루트에서 `uv run python .scratch/portal-login/probes/proxy_access_log/probe.py`.
Docker 와 `openssl` 이 있어야 한다. compose 의 nginx 이미지가 없으면 받는다.
"""

from __future__ import annotations

import re
import secrets
import socket
import ssl
import subprocess
import sys
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT))

from tools.probe_kit import Rounds  # noqa: E402

BEFORE_COMMIT = "5633fc89"
PROXY = "deploy/standalone/proxy"
TIMEOUT = 60
LONG_QUERY = 10_000
# `uri-only` 갈래가 바꾸는 자리와 바꾼 글(접속 기록 꼴에 `$uri` 를 더하고, `$uri` 가 빈 요청의
# 갈래를 뺀다), 그리고 그 갈래가 보내는 사례.
URI_ONLY_SWAPS = (
    ('"$logged_request_line" ', 'uri=[$uri] "$logged_request_line" '),
    ('"" $request_line_by_head;', '"" $request;'),
)
URI_ONLY_CASES = ("tls-login", "too-long")


@dataclass(frozen=True)
class Case:
    label: str
    listener: str
    target: str
    # 이 사례가 재려는 상황의 상태 코드. 다른 코드가 오면 그 회차는 측정이 아니다.
    status: int
    referer: bool = False


LONG_TAIL = "?code={secret}" + "x" * LONG_QUERY
LOGIN = "/portal/login/{mark}/callback"
QUERY = "?code={secret}&state={secret}"

# `{mark}` 는 회차의 표지, `{secret}` 은 남으면 안 되는 값이다. 로그인 주소가 아닌 사례(plain,
# referer, dot-segments)는 대조라 값이 남아야 한다. `dot-segments` 는 받은 줄이 로그인 주소로
# 시작하지만 정규화하면 /portal/health 다. `too-long-` 셋은 414 가 되는 긴 주소를 글자 그대로가 아닌
# 꼴로 적은 것이다.
CASES = (
    Case("tls-login", "tls", LOGIN + QUERY, 502),
    Case("http-login", "http", LOGIN + QUERY, 308),
    Case("double-slash", "tls", "//portal//login/{mark}/callback?code={secret}", 502),
    Case("percent-encoded", "tls", "/portal/%6Cogin/{mark}/callback?code={secret}", 502),
    Case("absolute-form", "tls", "https://localhost" + LOGIN + "?code={secret}", 502),
    Case("too-long", "tls", LOGIN + LONG_TAIL, 414),
    Case("too-long-double-slash", "tls", "//portal//login/{mark}/callback" + LONG_TAIL, 414),
    Case("too-long-percent", "tls", "/portal/%6Cogin/{mark}/callback" + LONG_TAIL, 414),
    Case("too-long-absolute", "tls", "https://localhost" + LOGIN + LONG_TAIL, 414),
    Case("plain", "tls", "/portal/health?probe={mark}&code={secret}", 502),
    Case("referer", "tls", "/portal/health?probe={mark}", 502, referer=True),
    Case("dot-segments", "tls", "/portal/login/{mark}/../../health?code={secret}", 502),
)


def run(args: list[str], cwd: Path = ROOT) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        args, cwd=cwd, capture_output=True, text=True, encoding="utf-8", timeout=TIMEOUT, check=True
    )


def image() -> str:
    compose = (ROOT / "deploy/standalone/compose.yaml").read_text(encoding="utf-8")
    found = re.search(r"image: (nginx@sha256:[0-9a-f]{64})", compose)
    if found is None:
        raise SystemExit("compose.yaml 에서 nginx 이미지를 찾지 못했다")
    return found.group(1)


def write_config(arm: str, into: Path) -> None:
    into.mkdir()
    for name in ("nginx.conf", "site.conf"):
        if arm == "before":
            text = run(["git", "show", f"{BEFORE_COMMIT}:{PROXY}/{name}"]).stdout
        else:
            text = (ROOT / PROXY / name).read_text(encoding="utf-8")
        if arm == "uri-only" and name == "site.conf":
            for slot, swapped in URI_ONLY_SWAPS:
                if text.count(slot) != 1:
                    raise SystemExit(f"site.conf 에서 바꿀 자리를 찾지 못했다: {slot}")
                text = text.replace(slot, swapped)
        (into / name).write_text(text, encoding="utf-8", newline="\n")


def certificate(into: Path) -> None:
    into.mkdir()
    run(
        [
            "openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2",
            "-keyout", str(into / "privkey.pem"), "-out", str(into / "fullchain.pem"),
            "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost",
        ]
    )  # fmt: skip


def send(port: int, case: Case, ca: Path, mark: str, secret: str) -> str:
    """요청 줄을 글자 그대로 보내고 상태 줄을 돌려준다."""
    target = case.target.format(mark=mark, secret=secret)
    lines = [f"GET {target} HTTP/1.1", "Host: localhost", "Connection: close"]
    if case.referer:
        lines.append(f"Referer: https://localhost/portal/login/{mark}/callback?code={secret}")
    raw = ("\r\n".join(lines) + "\r\n\r\n").encode("ascii")
    with socket.create_connection(("127.0.0.1", port), timeout=TIMEOUT) as plain:
        if case.listener == "http":
            plain.sendall(raw)
            return plain.recv(4096).decode("latin-1").split("\r\n", 1)[0]
        context = ssl.create_default_context(cafile=str(ca))
        with context.wrap_socket(plain, server_hostname="localhost") as wrapped:
            wrapped.sendall(raw)
            return wrapped.recv(4096).decode("latin-1").split("\r\n", 1)[0]


def published(name: str, port: int) -> int:
    return int(run(["docker", "port", name, str(port)]).stdout.splitlines()[0].rsplit(":", 1)[1])


def logs(name: str) -> tuple[str, str]:
    done = run(["docker", "logs", name])
    return done.stdout, done.stderr


def wait_until_listening(name: str) -> None:
    deadline = time.monotonic() + TIMEOUT
    while time.monotonic() < deadline:
        if "start worker process" in logs(name)[1]:
            return
        time.sleep(0.2)
    raise SystemExit(f"nginx 가 뜨지 않았다:\n{logs(name)[1]}")


def arm_rounds(arm: str, work: Path, rounds: Rounds) -> None:
    config = work / f"proxy-{arm}"
    write_config(arm, config)
    name = f"probe-proxy-log-{arm}-{secrets.token_hex(4)}"
    run(
        [
            "docker", "run", "--detach", "--name", name, "--user", "101:101",
            "--publish", "127.0.0.1::8443", "--publish", "127.0.0.1::8080",
            "--volume", f"{config.as_posix()}:/etc/agent-os/proxy:ro",
            "--volume", f"{(work / 'tls').as_posix()}:/etc/nginx/tls:ro",
            image(), "nginx", "-c", "/etc/agent-os/proxy/nginx.conf", "-g", "daemon off;",
        ]
    )  # fmt: skip
    try:
        wait_until_listening(name)
        ports = {"tls": published(name, 8443), "http": published(name, 8080)}
        for case in CASES:
            if arm == "uri-only" and case.label not in URI_ONLY_CASES:
                continue
            with rounds.round(f"{arm}/{case.label}") as current:
                mark = f"{case.label}-{secrets.token_hex(4)}"
                secret = f"SECRET{secrets.token_hex(4)}"
                status = send(ports[case.listener], case, work / "tls/fullchain.pem", mark, secret)
                time.sleep(1)
                access, errors = logs(name)
                accessed = [line for line in access.splitlines() if mark in line]
                failed = [line for line in errors.splitlines() if mark in line]
                for line in (*accessed, *failed):
                    print(f"[{arm}/{case.label}] {line[:420]}")
                left_access = any(secret in line for line in accessed)
                left_error = any(secret in line for line in failed)
                # `uri-only` 는 바꾼 꼴이 실렸다는 `uri=[` 까지 있어야 측정이다.
                shaped = arm != "uri-only" or all("uri=[" in line for line in accessed)
                current.mark(
                    measured=(
                        status.split(" ")[1:2] == [str(case.status)]
                        and len(accessed) == 1
                        and shaped
                    ),
                    result=(
                        f"{case.label}: {status.split(' ', 1)[-1]}, "
                        f"접속 {'남음' if left_access else '없음'}, "
                        f"오류 {'남음' if left_error else '없음'}"
                    ),
                )
    finally:
        run(["docker", "rm", "--force", name])


def main() -> int:
    rounds = Rounds()
    with tempfile.TemporaryDirectory() as temporary:
        work = Path(temporary)
        certificate(work / "tls")
        for arm in ("before", "after", "uri-only"):
            arm_rounds(arm, work, rounds)
    print(f"이미지 {image()}")
    print(rounds.summary())
    for entry in rounds.entries:
        print(f"{entry.label}: {entry.result}")
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(main())
