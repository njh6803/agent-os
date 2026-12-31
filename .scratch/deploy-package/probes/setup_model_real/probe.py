"""처음 채우기 돕기가 모델 서버를 잇는 것을 진짜 Docker 로 본다(deploy-package 티켓 06).

호스트에 가짜 모델 서버(`tests/adapters/fake_model_server.py` 의 실행 진입점)를 띄우고, 컨테이너에서
닿는 호스트의 주소를 `bash manage.sh setup` 에 준다. 키에는 Compose 가 바꿔 읽는 글자를 넣는다.

본 것:
- Compose 2.20.2 와 5 계열의 `setup` 이 0 으로 끝나고, 모델 서버에 접속하지 않으며, 화면에 키가
  없다.
- 두 판의 `docker compose run serve` 가 받은 `MODEL_SERVER_API_KEY` 가 준 글자와 같다.
- 플러그인 볼륨의 모델 파일의 주인이 `10001:10001` 이고, 서버가 거부하는 주소를 주면 1 로 끝나며 그
  파일이 그대로다. 다시 친 `setup` 은 파일을 다시 쓰지 않는다.
- `up` 뒤 위젯 테스트 페이지에서 한 질문에 가짜 모델 서버의 답이 오고, 그 서버가 받은 요청의 모델
  이름과 `Authorization` 머리가 준 값이다. 기본 에이전트는 검색 토큰이 없으면 답하지 못하므로 사이트
  파일과 등록하는 사이트의 에이전트를 계산 에이전트 `calc` 로 바꿔 본다.
- 새 키로 다시 친 `setup` 이 `up` 을 알리고, `up` 뒤의 질문은 새 키로 간다.

**표지.** 거절을 기대하는 회차는 거절의 까닭을 보고, 값이 같다는 회차는 컨테이너나 서버가 실제로
값을 낸 것(16진수 글, 받은 요청)을 본다. 비밀 값은 지어낸 시험 값이고 출력에는 일치 여부만 적는다.
`.env` 의 내용은 읽지 않는다.

**못 보는 것.** root 가 아닌 계정(`setup_real` 이 봤다), 화면에서 키를 치는 길(가짜 터미널 시험이
본다), 진짜 모델 서버, 키 앞뒤의 빈칸이 HTTP 머리에 남는지(HTTP 가 머리 끝의 빈칸을 버린다.
컨테이너가 받는 값은 `model_key_env` 프로브가 본다), 문서 검색과 기본 에이전트의 답(12, 13).

**필요한 것.** `setup_real` 과 같다. 더해 Compose 2.20.2 가 `cli-plugins/docker-compose` 에 든
`DOCKER_CONFIG` 폴더.

**다시 돌리기.** 저장소 루트에서
`uv run python .scratch/deploy-package/probes/setup_model_real/probe.py --old-config <폴더>`.
`--ca-bundle`, `--skip-build`, `--keep` 은 `up_real` 과 같다.
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import os
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT))

from tools.probe_kit import LineReader, Rounds  # noqa: E402

_spec = importlib.util.spec_from_file_location(
    "up_real_probe", ROOT / ".scratch" / "deploy-package" / "probes" / "up_real" / "probe.py"
)
assert _spec is not None and _spec.loader is not None
up_real = importlib.util.module_from_spec(_spec)
sys.modules["up_real_probe"] = up_real
_spec.loader.exec_module(up_real)

SERVER_NAME = up_real.SERVER_NAME
FIXTURE = ROOT / "tests" / "adapters" / "fake_model_server.py"
ACCOUNT = "probe-operator"
MODEL_ID = "probe/gemma-4"
ANSWER = "가짜 모델 서버의 답 0x7a"
# 시험에서 지은 키다. Compose 가 `.env` 에서 바꿔 읽는 글자를 넣었다.
FIRST_KEY = """sk-probe $HOME ${x} #a 'b' "c" \\d\\n $"""
SECOND_KEY = "sk-probe-second$#'\"\\"
PRINT_KEY = "import os; print(os.environ.get('MODEL_SERVER_API_KEY', '').encode().hex())"
MODEL_PATH = "/app/plugins/models/model-server/plugin.toml"


def manage(
    bundle: Path, args: list[str], *, key: str | None = None, config: str | None = None
) -> subprocess.CompletedProcess[str]:
    env = {name: value for name, value in os.environ.items() if not name.startswith("COMPOSE_")}
    env.pop("MODEL_SERVER_API_KEY", None)
    if key is not None:
        env["MODEL_SERVER_API_KEY"] = key
    if config is not None:
        env["DOCKER_CONFIG"] = config
    return subprocess.run(
        ["bash", "manage.sh", *args],
        cwd=bundle,
        env=env,
        stdin=subprocess.DEVNULL,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=2700,
        check=False,
    )


def in_serve(bundle: Path, command: list[str], *, config: str | None = None) -> str:
    """Agent OS 폴더의 설정으로 serve 컨테이너를 한 번 띄워 `command` 의 표준 출력을 받는다."""
    env = {name: value for name, value in os.environ.items() if not name.startswith("COMPOSE_")}
    env.pop("MODEL_SERVER_API_KEY", None)
    if config is not None:
        env["DOCKER_CONFIG"] = config
    done = subprocess.run(
        ["docker", "compose", "run", "--rm", "--no-deps", "-T", "--entrypoint", command[0]]
        + ["serve", *command[1:]],
        cwd=bundle / "agent-os",
        env=env,
        stdin=subprocess.DEVNULL,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=600,
        check=True,
    )
    return done.stdout.strip()


def model_file_state(bundle: Path) -> str:
    """모델 파일의 주인, 수정 시각(나노초), 해시."""
    script = f"stat -c '%u:%g %y' {MODEL_PATH}; sha256sum {MODEL_PATH}"
    return in_serve(bundle, ["sh", "-c", script])


def received(port: int) -> list[dict[str, object]]:
    # 셸의 프록시 변수를 따르지 않고 이 기계의 서버에 바로 붙는다.
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with opener.open(f"http://127.0.0.1:{port}/_fake/requests", timeout=30) as response:
        loaded: object = json.loads(response.read())
    assert isinstance(loaded, list)
    return [row for row in loaded if isinstance(row, dict)]


def chats(port: int) -> list[dict[str, object]]:
    return [row for row in received(port) if str(row.get("target", "")).endswith("/completions")]


def chat_facts(row: dict[str, object]) -> tuple[str, str]:
    """받은 대화 요청의 모델 이름과 Authorization 머리."""
    body: object = json.loads(str(row["body"]))
    assert isinstance(body, dict)
    headers = row["headers"]
    assert isinstance(headers, list)
    sent = [
        str(pair[1])
        for pair in headers
        if isinstance(pair, list) and str(pair[0]).lower() == "authorization"
    ]
    return str(body.get("model")), sent[0] if sent else ""


def ask(address: str, password: str, *, register: bool) -> subprocess.CompletedProcess[str]:
    script = Path(__file__).with_name("ask.mjs")
    args = ["node", str(script), SERVER_NAME, address, ACCOUNT, ANSWER]
    args += ["register"] if register else []
    return subprocess.run(
        args,
        input=f"{password}\n",
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=600,
        check=False,
    )


def server_address() -> str:
    """기본 경로로 나가는 주소. 패킷은 보내지 않는다."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
        probe.connect(("192.0.2.1", 9))
        return str(probe.getsockname()[0])


def start_fake(work: Path) -> tuple[subprocess.Popen[str], int]:
    script = work / "script.json"
    replies = [{"content": ANSWER}] * 6
    script.write_text(json.dumps({"models": [MODEL_ID], "replies": replies}), encoding="utf-8")
    process = subprocess.Popen(
        [sys.executable, "-I", "-X", "utf8", str(FIXTURE), "--host", "0.0.0.0", "--port", "0"]
        + ["--script", str(script)],
        stdout=subprocess.PIPE,
        encoding="utf-8",
    )
    assert process.stdout is not None
    line = LineReader(process.stdout).readline(60)
    if line is None:
        process.kill()
        raise RuntimeError("가짜 모델 서버가 뜨지 않았다")
    word, port = line.split()
    assert word == "listening"
    return process, int(port)


def measure(bundle: Path, work: Path, rounds: Rounds, old: str, ca: Path | None) -> None:
    fake, port = start_fake(work)
    try:
        converse(bundle, work, rounds, old, ca, port)
    finally:
        fake.terminate()
        fake.wait(timeout=30)


def converse(
    bundle: Path, work: Path, rounds: Rounds, old: str, ca: Path | None, port: int
) -> None:
    address = server_address()
    url = f"http://{address}:{port}/v1"
    certs = work / "certs"
    certs.mkdir()
    up_real.certificate(certs)

    setup = ["setup", "--server-name", SERVER_NAME]
    setup += ["--tls-cert", str(certs / "fullchain.pem"), "--tls-key", str(certs / "privkey.pem")]
    setup += ["--model-url", url, "--model-name", MODEL_ID]
    composes = {"2.20.2": old, "5": None}
    for label, config in composes.items():
        with rounds.round(f"Compose {label}: setup 이 0 이고 화면에 키가 없다") as slot:
            args = setup if label == "2.20.2" else ["setup"]
            done = manage(bundle, args, key=FIRST_KEY, config=config)
            shown = done.stdout + done.stderr
            slot.mark(
                measured=done.returncode == 0 and "sk-probe" not in shown,
                result=f"종료 {done.returncode}",
            )
        if done.returncode != 0:
            print((done.stdout + done.stderr)[-4000:])
            return
        with rounds.round(f"Compose {label}: serve 가 받은 키가 준 글자와 같다") as slot:
            got = in_serve(bundle, ["python", "-c", PRINT_KEY], config=config)
            same = got == FIRST_KEY.encode().hex()
            slot.mark(measured=bool(got) and same, result=f"바이트 {len(got) // 2}, 같음 {same}")
    with rounds.round("setup 은 모델 서버에 접속하지 않는다") as slot:
        seen = received(port)
        slot.mark(measured=seen == [], result=f"받은 요청 {len(seen)}")

    with rounds.round("모델 파일의 주인은 10001:10001 이다") as slot:
        state = model_file_state(bundle)
        slot.mark(measured=state.startswith("10001:10001 "), result=state.split("\n")[0])
    with rounds.round("거부되는 주소는 1 이고 까닭을 보이며 모델 파일이 그대로다") as slot:
        done = manage(bundle, ["setup", "--model-url", f"ftp://{address}/v1"])
        after = model_file_state(bundle)
        reason = "http 나 https" in done.stderr
        slot.mark(
            measured=done.returncode == 1 and reason and after == state,
            result=f"종료 {done.returncode}, 까닭 {reason}, 같음 {after == state}",
        )
    with rounds.round("옵션 없이 다시 친 setup 은 모델 파일을 다시 쓰지 않는다") as slot:
        done = manage(bundle, ["setup"])
        after = model_file_state(bundle)
        slot.mark(
            measured=done.returncode == 0 and after == state,
            result=f"종료 {done.returncode}, 같음 {after == state}",
        )

    # 검색 토큰이 없으면 기본 에이전트는 답하지 못하므로 계산 에이전트로 본다(12, 13 이 기본
    # 에이전트).
    up_real.replace_once(
        bundle / "agent-os" / "site" / "sites.toml", 'agents = ["assistant"]', 'agents = ["calc"]'
    )
    if ca is not None:
        up_real.trust_proxy_in_embedding(bundle / "rag-engine", ca)
    with rounds.round("bash manage.sh up") as slot:
        began = time.monotonic()
        done = manage(bundle, ["up"])
        table = done.stdout.split("== 결과 ==")[-1].strip().replace("\n", " / ")
        ok = done.returncode == 0 and table.count("떴습니다") == 2
        took = time.monotonic() - began
        slot.mark(measured=ok, result=f"종료 {done.returncode}, {took:.0f}초, {table}")
    if not ok:
        print((done.stdout + done.stderr)[-4000:])
        return

    password = f"Aa1!{secrets.token_hex(12)}"
    with rounds.round("계정 만들기") as slot:
        done = subprocess.run(
            ["docker", "compose", "exec", "-T", "serve", "agent-os", "operator"]
            + ["system-admin", ACCOUNT],
            cwd=bundle / "agent-os",
            input=f"{password}\n",
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=300,
            check=False,
        )
        slot.mark(measured=done.returncode == 0, result=f"종료 {done.returncode}")

    def question(label: str, key: str, *, register: bool) -> None:
        before = len(chats(port))
        with rounds.round(f"{label}: 질문에 가짜 모델 서버의 답이 온다") as slot:
            done = ask(address, password, register=register)
            lines = done.stdout.split()
            slot.mark(
                measured=done.returncode == 0 and lines[-1:] == ["answered"],
                result=f"종료 {done.returncode}, 지난 단계 {lines}",
            )
            if done.returncode != 0:
                print(done.stderr.replace(password, "<비밀번호>")[-3000:])
        with rounds.round(f"{label}: 서버가 받은 모델 이름과 키가 준 값이다") as slot:
            new = chats(port)[before:]
            facts = [chat_facts(row) for row in new]
            wanted = (MODEL_ID, f"Bearer {key}")
            slot.mark(
                measured=bool(facts) and all(fact == wanted for fact in facts),
                result=f"대화 요청 {len(new)}, 모델 {sorted({fact[0] for fact in facts})}, "
                f"키 같음 {[fact[1] == wanted[1] for fact in facts]}",
            )

    question("첫 설치", FIRST_KEY, register=True)

    with rounds.round("새 키로 다시 친 setup 이 up 을 알린다") as slot:
        done = manage(bundle, ["setup"], key=SECOND_KEY)
        told = "serve 와 worker" in done.stdout
        slot.mark(
            measured=done.returncode == 0 and told and SECOND_KEY not in done.stdout + done.stderr,
            result=f"종료 {done.returncode}, 알림 {told}",
        )
    # 첫 블록의 열 에이전트가 틀의 값(calc)이면 다시 친 setup 이 assistant 로 채운다(티켓 05). 다시
    # 바꾼다.
    up_real.replace_once(
        bundle / "agent-os" / "site" / "sites.toml", 'agents = ["assistant"]', 'agents = ["calc"]'
    )
    with rounds.round("그 up 이 0 이다") as slot:
        done = manage(bundle, ["up"])
        slot.mark(measured=done.returncode == 0, result=f"종료 {done.returncode}")
    question("키를 바꾼 뒤", SECOND_KEY, register=False)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--old-config", required=True, help="Compose 2.20.2 가 든 DOCKER_CONFIG")
    parser.add_argument("--keep", action="store_true")
    parser.add_argument("--skip-build", action="store_true", help="지은 이미지를 그대로 쓴다")
    parser.add_argument("--ca-bundle", type=Path)
    args = parser.parse_args()
    old = str(Path(args.old_config).resolve())

    up_real.preflight()
    print("engine", up_real.run(["docker", "version", "--format", "{{.Server.Version}}"]).strip())
    print("compose", up_real.run(["docker", "compose", "version", "--short"]).strip())
    env = dict(os.environ, DOCKER_CONFIG=old)
    version = subprocess.run(
        ["docker", "compose", "version", "--short"],
        env=env,
        capture_output=True,
        text=True,
        timeout=60,
        check=True,
    ).stdout.strip()
    print("old compose", version)
    if version.lstrip("v") != "2.20.2":
        print("Compose 2.20.2 가 아니다")
        return 2
    print("agent-os", up_real.run(["git", "rev-parse", "--short", "HEAD"]).strip())
    if not args.skip_build:
        up_real.build_images(args.ca_bundle)
        print("이미지 여섯을 지었다", flush=True)

    rounds = Rounds()
    work = Path(tempfile.mkdtemp(prefix="setup-model-real-"))
    bundle = work / "reference"
    try:
        up_real.lay_out(work)
        measure(bundle, work, rounds, old, args.ca_bundle)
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
