"""통합 배포 안내의 명령을 깨끗한 리눅스에서 글자 그대로 쳐 본다(deploy-package 티켓 12).

티켓 11의 명령(`tools/release.py reference-bundle`)으로 묶음을 짓고, **묶음에 실린 README.md** 의
셸 블록을 꺼내 의사 터미널의 bash 한 개에 차례로 친다. `<계정 이름>` 같은 자리만 값으로 바꾼다.
안내에 없는 글을 치면 `Guide.line` 이 멈춘다. 브라우저 단계(4-5, 4-6, 4-9, 4-10)는 `browser.mjs`
가 안내가 적은 칸과 단추의 글자로 누른다.

차례는 여섯이다.

1. 짓기: 판 둘(올리기에 쓸 둘째 판은 번호만 다르다)의 묶음을 짓는다.
2. 1시간의 길(4절): 풀기, 처음 채우기, 켜기, 두 첫 계정, 검색 토큰, 문서 넣기, 사이트 등록, 질문.
3. 포트(5절): 세 화면의 포트를 닫고, API 포트를 열고, 설정 파일을 되돌린다.
4. 다른 절: 상태, 모아 보기, 백업, cron 줄, 토큰 바꾸기, 반입 모으기, 판 올리기, 내리기.
5. 막힌 곳(9절): 바깥으로 나가는 길이 없는 두 번째 Docker 데몬에서 대조, 올리기, 채우기, 켜기.
6. 치지 않은 블록을 찍는다.

**표지.** 명령의 회차는 종료 코드를 보고, 안내가 화면에 뜬다고 적은 글이 있으면 그 글까지 본다.
`manage.sh backup` 의 회차는 결과 표의 세 곳이 모두 "만들었습니다"인지 본다.
결과를 따로 보는 회차(뜬 컨테이너, 모델 서버가 받은 검색 결과, cron 로그, 옮긴 파일, 닿는 포트,
컨테이너의 이미지)는 그 결과를 읽는다. 8절 6번의 새 묶음 경로, 5절이 적으라는 줄, 8절이 고치라는
키 이름은 묶음의 README.md 에서 읽는다.

**설정 파일.** 5절과 8절 6번은 임시 설치의 두 `.env` 를 고친다(사용자가 2027-01-01 에 허락했다).
비밀 값(키, 비밀번호)은 출력에 찍지 않는다. `setup` 이 묻는 칸의 지금 값(서버 이름, 모델
주소 등)은 화면과 `session.log` 에 실린다.

**안내와 다르게 한 것.** 이미지는 릴리스가 아니라 작업 트리에서 지은 것(`up_real.build_images`)이라
`--build` 로 먼저 짓는다. 모델 서버는 가짜(`tests/adapters/fake_model_server.py`)다. 인증서는
openssl 로 지은 자체 서명이고 서버 이름은 DNS 에 없어 브라우저가 바깥 주소로 푼다. 계정은 root 가
아니라 `docker` 그룹에만 든 uid 12345 다(막힌 곳의 회차만 root). 프록시가 있는 기계라
`--ca-bundle` 이면 임베딩 서버가 프록시의 인증 기관을 믿게 하는 `compose.override.yaml` 을 켜기
앞에 둔다. 반입 모으기에는 `docker` 끼움 스크립트를 `PATH` 앞에 둔다. 여기서 지은 이미지는
레지스트리에 없어 `pull` 에 `--policy missing` 을 붙이고, 프록시의 인증 기관도 같은 길로 믿게 한다.
8절의 새 판 이미지는 릴리스 대신 같은 이미지에 새 판 이름표를 붙인 것이다.

**못 보는 것.** Agent OS 안내의 폴더 사본(`sudo cp -a`. 이 계정에는 `sudo` 가 없다).
SSH 터널 명령(5절)과 vLLM
명령(6절, GPU 없음), DNS 의 A 기록과 방화벽, cron 이 그 줄을 그 시각에 도는 것(앞의 시각 칸을 뗀
명령만 친다), 안내가 가리키는 두 단독 배포 안내의 절 가운데 판 올리기의 파일 바꾸기 밖의 것, 진짜 새
판으로의 올리기(둘째 판은 번호만 다르고 문서 검색 서버의 판은 같다), 막힌 곳에서의 질문(모델
서버가 그 네트워크에 없다), 다른 컴퓨터에서의 거절(이 기계의 서버 주소로 대신한다).

**필요한 것.** 리눅스, root, Docker Engine 28.3.3 이상과 Compose 2.20.2 이상, `setpriv`, `unshare`,
`nsenter`, openssl, web 작업공간의 의존성과 브라우저, 인터넷, 디스크 40GB 남짓, 메모리 12GB 남짓.

**다시 돌리기.** 저장소 루트에서 `uv run python .scratch/deploy-package/probes/guide_real/probe.py
--work <빈 폴더의 절대 경로> --build --ca-bundle <프록시의 인증 기관 파일>`. `--keep` 이면 끝에
볼륨과 작업 폴더를 남긴다(컨테이너는 11절의 `down` 을 치므로 남지 않는다). 다시 돌리기 전에 남은
볼륨을 지워야 한다. 친 줄과 화면은 `<작업 폴더>/session.log` 에 쌓인다.
"""

from __future__ import annotations

import argparse
import codecs
import hashlib
import importlib.util
import json
import os
import pty
import re
import secrets
import select
import shutil
import subprocess
import sys
import tarfile
import textwrap
import time
from collections.abc import Sequence
from pathlib import Path
from socket import create_connection
from types import ModuleType

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT))

from tools.probe_kit import LineReader, Rounds  # noqa: E402

PROBES = ROOT / ".scratch/deploy-package/probes"
NEW_VERSION = "0.1.0-rc.2"
ACCOUNT = "sysadmin"
MODEL_ID = "fake-model"
MODEL_KEY = "sk-probe-guide"
MARKER = ".guide-real-probe"
PROMPT = re.compile(r"@@P:(\d+):@@ ")
SIDES = ("agent-os", "rag-engine")
SCREEN_PORTS = [8443, 8444, 8445]
API_PORT = 9443
TOKEN = "표지문서일곱"
ANSWER = (
    "육아휴직은 자녀 1명당 최대 1년까지 쓸 수 있습니다. [1]\n\n출처\n"
    "1. rules, 전문 (갱신일 2027-01-01)"
)
BACKUP_LINE = "bash manage.sh backup"
# 그 줄이 끝에 찍는 결과 표. 종료 코드만 보면 표를 찍기 전에 0 으로 끝나는 회귀를 놓친다. 표의
# "만들었습니다"는 Compose 의 종료 코드를 옮긴 글이라, 백업 파일이 생겼는지는 보지 않는다.
BACKUP_SIGN = (
    "== 결과 ==\n"
    "  Agent OS (agent-os/)  만들었습니다(종료 0)\n"
    "  위젯 관리 서버 (agent-os/)  만들었습니다(종료 0)\n"
    "  문서 검색 서버 (rag-engine/)  만들었습니다(종료 0)\n"
)


def load(name: str, path: Path) -> ModuleType:
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


UP = load("up_real_probe", PROBES / "up_real/probe.py")
SETUP = load("setup_real_probe", PROBES / "setup_real/probe.py")
OFFLINE = load("offline_real_probe", PROBES / "offline_real/probe.py")
JOINT = load("joint_runner_probe", PROBES / "joint_runner/probe.py")

# `offline_real` 의 끼움(임베딩 서버가 프록시의 인증 기관을 믿게 한다)에, 여기서 지은 이미지는
# 레지스트리에 없어 이미 있는 이미지는 받지 않게 하는 갈래를 더한다.
SHIM = OFFLINE.SHIM.replace("if [[ ", "if [[ -n $PROBE_CA && ").replace(
    'exec "$REAL_DOCKER" "$@"\n',
    'if [[ " $* " == *" compose "* && " $* " == *" pull "* ]]; then\n'
    '  exec "$REAL_DOCKER" "$@" --policy missing\n'
    "fi\n"
    'exec "$REAL_DOCKER" "$@"\n',
)
if SHIM.count("-n $PROBE_CA") != 1 or "--policy missing" not in SHIM:
    raise SystemExit("offline_real 의 끼움 스크립트가 달라져 고쳐 쓰지 못했다")


class Shell:
    """의사 터미널의 bash. 줄을 치고 다음 프롬프트까지 읽는다."""

    def __init__(self, argv: list[str], env: dict[str, str], cwd: Path, log: Path) -> None:
        pid, fd = pty.fork()
        if pid == 0:
            os.chdir(cwd)
            os.execvpe(argv[0], argv, env)
        self.pid, self.fd = pid, fd
        self.log = log.open("a", encoding="utf-8")
        self.decoder = codecs.getincrementaldecoder("utf-8")("replace")
        self.buffer = ""
        self.send("stty -echo cols 500; PS1='@@P:$?:@@ '; PS2=''")
        self.wait(PROMPT, 30)

    def send(self, line: str) -> None:
        os.write(self.fd, f"{line}\n".encode())

    def wait(self, pattern: re.Pattern[str], timeout: float) -> tuple[str, re.Match[str]]:
        deadline = time.monotonic() + timeout
        while True:
            found = pattern.search(self.buffer)
            if found is not None:
                before = self.buffer[: found.start()]
                self.buffer = self.buffer[found.end() :]
                return before, found
            left = deadline - time.monotonic()
            if left <= 0 or not select.select([self.fd], [], [], left)[0]:
                raise TimeoutError(
                    f"{pattern.pattern!r} 를 기다리다 멈췄다:\n{self.buffer[-3000:]}"
                )
            chunk = os.read(self.fd, 65536)
            if not chunk:
                raise RuntimeError(f"셸이 끝났다:\n{self.buffer[-3000:]}")
            text = self.decoder.decode(chunk).replace("\r", "")
            self.log.write(text)
            self.log.flush()
            self.buffer += text

    def type(
        self, line: str, answers: Sequence[tuple[str, str]] = (), timeout: float = 1800
    ) -> tuple[int, str]:
        """줄 하나를 치고 `answers` 의 묻는 글마다 답한다. (종료 코드, 화면)을 돌려준다."""
        self.log.write(f"\n$ {line}\n")
        self.send(line)
        screen = ""
        for prompt, reply in answers:
            either = re.compile(f"({re.escape(prompt)}[^\\n]*?: )|{PROMPT.pattern}")
            before, found = self.wait(either, timeout)
            screen += before + found.group(0)
            if found.group(1) is None:
                raise RuntimeError(f"{line!r} 가 {prompt!r} 를 묻지 않고 끝났다:\n{screen[-3000:]}")
            self.send(reply)
        before, found = self.wait(PROMPT, timeout)
        return int(found.group(1)), screen + before

    def close(self) -> None:
        self.send("exit")
        os.waitpid(self.pid, 0)
        os.close(self.fd)
        self.log.close()


class Guide:
    """묶음에 실린 안내의 셸 블록. 여기 있는 글만 친다."""

    def __init__(self, text: str) -> None:
        found = re.findall(r"^([ \t]*)```bash\n(.*?)^[ \t]*```", text, re.MULTILINE | re.DOTALL)
        self.blocks = [textwrap.dedent(body).strip() for _, body in found]
        self.typed: set[str] = set()
        section = text.split("### 4-3.")[1].split("### 4-4.")[0]
        self.setup_prompts = re.findall(r"^\| `([^`]+)` \|", section, re.MULTILINE)

    def line(self, block: str, **values: str) -> str:
        if block not in self.blocks:
            raise RuntimeError(f"안내에 없는 명령이다: {block!r}")
        self.typed.add(block)
        for name, value in (
            ("<계정 이름>", "account"),
            ("<문서 폴더>", "documents"),
            ("<새 판>", "new"),
            ("<받은 위치>", "received"),
            ("<모은 쪽에서 찍힌 값>", "bundle_hash"),
            ("<목록 파일의 해시>", "list_hash"),
        ):
            if name in block:
                block = block.replace(name, values[value])
        return block


def prompt_head(prompt: str) -> str:
    """안내의 표가 적은 묻는 글에서 괄호 앞까지. 다시 칠 때는 괄호 안이 다를 수 있다."""
    return prompt.split("(")[0]


def containers() -> dict[str, str]:
    """도는 것과 멈춘 것을 함께 센 컨테이너의 (이름, 식별자)."""
    shown = UP.run(["docker", "ps", "-a", "--format", "{{.Names}} {{.ID}}"])
    return dict(line.split(" ", 1) for line in shown.splitlines() if line)


def reaches(host: str, port: int) -> bool:
    try:
        with create_connection((host, port), timeout=5):
            return True
    except OSError:
        return False


def reached(host: str, ports: Sequence[int]) -> list[int]:
    return [port for port in ports if reaches(host, port)]


def lines_of(path: Path, key: str) -> int:
    """`key=` 로 시작하는 줄의 수. 파일의 글은 찍지 않는다."""
    return len(re.findall(rf"^{re.escape(key)}=", path.read_text("utf-8"), re.MULTILINE))


def set_line(path: Path, key: str, value: str) -> None:
    """`key=` 로 시작하는 줄의 값을 바꾼다. 파일의 글은 찍지 않는다."""
    changed = re.sub(
        rf"^{re.escape(key)}=.*$", f"{key}={value}", path.read_text("utf-8"), flags=re.MULTILINE
    )
    path.write_text(changed, "utf-8")


def our_images() -> list[str]:
    names = UP.run(["docker", "image", "ls", "--format", "{{.Repository}}:{{.Tag}}"]).split()
    return [name for name in names if name.startswith(f"{UP.NAMESPACE}/")]


def build(work: Path, ca: Path | None, rounds: Rounds, *, make_images: bool) -> dict[str, Path]:
    if make_images:
        UP.build_images(ca)
    tarballs: dict[str, Path] = {}
    for version in (UP.VERSION, NEW_VERSION):
        out = work / f"dist-{version}"
        with rounds.round(
            f"티켓 11의 명령으로 묶음 {version} 이 빠진 파일 없이 만들어진다"
        ) as slot:
            UP.run(
                [sys.executable, "tools/release.py", "reference-bundle", "--number", version]
                + ["--namespace", UP.NAMESPACE, "--out", str(out)],
                timeout=900,
            )
            (tarball,) = out.glob("*.tar.gz")
            tarballs[version] = tarball
            with tarfile.open(tarball) as archive:
                names = archive.getnames()
                head = f"agent-os-reference-{version}"
                reader = archive.extractfile(f"{head}/README.md")
                assert reader is not None
                readme = reader.read().decode("utf-8")
            wanted = ["README.md", "manage.sh", "rag-engine.lock", "join/agent-os.yaml"]
            wanted += ["join/rag-engine.yaml", "agent-os/compose.yaml", "rag-engine/compose.yaml"]
            missing = [name for name in wanted if f"{head}/{name}" not in names]
            left = "@AGENT_OS_" in readme
            slot.mark(
                measured=tarball.name == f"{head}.tar.gz" and not missing and not left,
                result=f"파일 {len(names)}개, 빠진 것 {missing}, 남은 표지 {left}",
            )
    return tarballs


def fake_model(work: Path) -> tuple[subprocess.Popen[bytes], int]:
    search = {"name": "search", "arguments": json.dumps({"query": "육아휴직 기간"})}
    replies = [{"tool_calls": [search]}, {"content": ANSWER}] * 3
    script = work / "script.json"
    script.write_text(json.dumps({"models": [MODEL_ID], "replies": replies}), "utf-8")
    server = subprocess.Popen(
        [sys.executable, str(ROOT / "tests/adapters/fake_model_server.py")]
        + ["--host", "0.0.0.0", "--script", str(script)],
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
    )
    assert server.stdout is not None
    line = LineReader(server.stdout).readline(60)
    if line is None or not line.startswith("listening "):
        server.terminate()
        raise RuntimeError(f"가짜 모델 서버가 뜨지 않았다: {line!r}")
    return server, int(line.split()[1])


def tool_results(port: int) -> list[str]:
    """가짜 모델 서버가 받은 대화 요청 안의 도구 결과 글."""
    address = f"http://127.0.0.1:{port}/_fake/requests"
    rows = json.loads(UP.run(["curl", "-sS", "--noproxy", "*", address]))
    found: list[str] = []
    for row in rows:
        if row["target"].endswith("/chat/completions"):
            messages = json.loads(row["body"])["messages"]
            found += [str(message["content"]) for message in messages if message["role"] == "tool"]
    return found


def browser(
    stage: str, address: str, issuer: str, passwords: tuple[str, str], rounds: Rounds, label: str
) -> list[str]:
    seen: list[str] = []
    with rounds.round(label) as slot:
        done = subprocess.run(
            ["node", str(Path(__file__).with_name("browser.mjs")), stage, UP.SERVER_NAME]
            + [address, ACCOUNT, issuer],
            input="\n".join(passwords) + "\n",
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=600,
            check=False,
        )
        seen = done.stdout.split()
        slot.mark(
            measured=done.returncode == 0 and bool(seen),
            result=f"종료 {done.returncode}, 지난 단계 {seen}",
        )
        if done.returncode != 0:
            error = done.stderr
            for password in passwords:
                error = error.replace(password, "<비밀번호>")
            print(error[-4000:], flush=True)
    return seen


def step(
    shell: Shell,
    rounds: Rounds,
    label: str,
    line: str,
    *,
    sign: str = "",
    answers: Sequence[tuple[str, str]] = (),
    timeout: float = 1800,
) -> str:
    """친 줄 하나의 회차. 종료 0 이고 `sign` 이 화면에 있어야 측정이다."""
    screen = ""
    with rounds.round(label) as slot:
        began = time.monotonic()
        code, screen = shell.type(line, answers, timeout)
        took = time.monotonic() - began
        slot.mark(
            measured=code == 0 and sign in screen,
            result=f"종료 {code}, {took:.0f}초" + (f", 표지 {sign!r}" if sign else ""),
        )
        if code != 0 or sign not in screen:
            print(screen[-3000:], flush=True)
    return screen


def answers_from_guide(guide: Guide, values: Sequence[str]) -> list[tuple[str, str]]:
    if len(guide.setup_prompts) != len(values):
        raise RuntimeError(f"안내의 묻는 글이 {len(values)}개가 아니다: {guide.setup_prompts}")
    return list(zip(guide.setup_prompts, values, strict=True))


class Install:
    """첫 데몬의 통합 설치 하나. 안내의 차례로 친다."""

    def __init__(
        self, work: Path, tarballs: dict[str, Path], ca: Path | None, rounds: Rounds
    ) -> None:
        self.work, self.ca, self.rounds = work, ca, rounds
        self.home = work / "home"
        self.home.mkdir()
        self.received = self.home / "received"
        self.received.mkdir()
        shutil.copy(tarballs[UP.VERSION], self.home)
        shutil.copy(tarballs[NEW_VERSION], self.received)
        self.documents = self.home / "documents"
        self.documents.mkdir()
        JOINT.write_docx(
            self.documents / "rules.docx",
            [f"{TOKEN}: 육아휴직은 자녀 한 명마다 최대 일 년까지 쓸 수 있다."],
        )
        self.certs = self.home / "certs"
        self.certs.mkdir()
        UP.certificate(self.certs)
        UP.run(["chown", "-R", f"{SETUP.OPERATOR_UID}:{SETUP.OPERATOR_UID}", str(self.home)])
        self.bundle = self.home / f"agent-os-reference-{UP.VERSION}"
        self.password = f"Aa1!{secrets.token_hex(12)}"
        self.search_password = f"Aa1!{secrets.token_hex(12)}"
        with tarfile.open(tarballs[UP.VERSION]) as archive:
            reader = archive.extractfile(f"{self.bundle.name}/README.md")
            assert reader is not None
            self.guide = Guide(reader.read().decode("utf-8"))
        env = {"PATH": os.environ["PATH"], "TERM": "dumb", "LANG": "C.UTF-8"}
        env |= {key: value for key, value in os.environ.items() if "proxy" in key.lower()}
        argv = SETUP.operator(["bash", "--norc", "--noediting", "-i"], self.home)
        self.shell = Shell(argv, env, self.home, work / "session.log")
        self.issuer = f"https://{UP.SERVER_NAME}"
        self.bundle_hash = ""
        self.list_hash = ""

    def type(self, label: str, block: str, *, sign: str = "", **values: str) -> str:
        return step(self.shell, self.rounds, label, self.guide.line(block, **values), sign=sign)

    def one_hour(self, address: str, port: int) -> None:
        guide, shell, rounds = self.guide, self.shell, self.rounds
        tarball = self.bundle.with_name(f"{self.bundle.name}.tar.gz")
        screen = self.type(
            "9절: 모으는 쪽의 sha256sum", f"sha256sum {tarball.name}", sign=tarball.name
        )
        found = re.search(r"\b[0-9a-f]{64}\b", screen)
        self.bundle_hash = found.group(0) if found else ""
        self.type("4-1: tar xzf", f"tar xzf {tarball.name}")
        self.type("4-1: cd", f"cd {self.bundle.name}")
        if self.ca is not None:
            UP.trust_proxy_in_embedding(self.bundle / "rag-engine", self.ca)
        url = f"http://{address}:{port}/v1"
        values = [UP.SERVER_NAME, str(self.certs / "fullchain.pem")]
        values += [str(self.certs / "privkey.pem"), url, MODEL_ID, MODEL_KEY]
        screen = step(
            shell,
            rounds,
            "4-3: setup 이 안내의 표의 글을 그 차례로 묻고 키를 화면에 내지 않는다",
            guide.line("bash manage.sh setup"),
            sign="== 채웠습니다 ==",
            answers=answers_from_guide(guide, values),
        )
        with rounds.round("4-3: 마지막에 발급자 값이 찍힌다") as slot:
            told = self.issuer in screen and "발급자" in screen
            slot.mark(measured=told and MODEL_KEY not in screen, result=f"발급자 {told}")
        self.type("4-4: up", "bash manage.sh up", sign="떴습니다")
        with rounds.round("4-4: 두 서버가 모두 떴다") as slot:
            running = UP.run(["docker", "ps", "--format", "{{.Names}} {{.Status}}"])
            sides = {side: running.count(f"{side}-") for side in SIDES}
            slot.mark(measured=all(sides.values()), result=f"컨테이너 {sides}")
        twice = [("비밀번호: ", self.password), ("비밀번호를 한 번 더: ", self.password)]
        self.type("4-5: cd agent-os", "cd agent-os")
        step(
            shell,
            rounds,
            "4-5: 첫 계정",
            guide.line(
                "docker compose exec serve agent-os operator system-admin <계정 이름>",
                account=ACCOUNT,
            ),
            answers=[(head.removesuffix(": "), reply) for head, reply in twice],
        )
        self.type("4-5: cd ..", "cd ..")
        self.type("4-6: cd rag-engine", "cd rag-engine")
        self.search_account()
        self.type("4-6: cd ..", "cd ..")
        passwords = (self.password, self.search_password)
        browser("login", address, self.issuer, passwords, rounds, "4-5·4-6: 브라우저 로그인")
        self.type(
            "4-7: link-search",
            "bash manage.sh link-search",
            sign="검색 토큰을 이었습니다. 문서 검색 서버가 받아들입니다.",
        )
        browser("plugins", address, self.issuer, passwords, rounds, "4-7 뒤: 두 행이 붙음")
        self.type("4-8: cd rag-engine", "cd rag-engine")
        self.type(
            "4-8: 문서 넣기",
            "docker compose run --rm -v <문서 폴더>:/import:ro worker "
            "rag-engine ingest /import --wait",
            documents=str(self.documents),
        )
        self.type("4-8: cd ..", "cd ..")
        seen = browser("ask", address, self.issuer, passwords, rounds, "4-9·4-10: 등록과 질문")
        with rounds.round("4-10: 모델 서버가 받은 검색 결과에 넣은 문서의 글이 있다") as slot:
            results = tool_results(port)
            # 도구 결과가 JSON 글이면 한글이 `\u` 꼴일 수 있다.
            forms = (TOKEN, json.dumps(TOKEN)[1:-1])
            carried = any(form in result for result in results for form in forms)
            slot.mark(
                measured="answered-with-sources" in seen and carried,
                result=f"도구 결과 {len(results)}개, 표지 글 {carried}",
            )

    def search_account(self) -> None:
        """문서 검색 서버의 계정 명령. 묻는 글을 모르므로 `비밀번호` 가 든 물음 둘에 답한다."""
        line = self.guide.line(
            "docker compose exec server rag-engine create-system-admin <계정 이름>",
            account=ACCOUNT,
        )
        with self.rounds.round("4-6: 첫 계정") as slot:
            self.shell.send(line)
            asked = re.compile(rf"(비밀번호|[Pp]assword)[^\n]*?: |{PROMPT.pattern}")
            for _ in range(2):
                _, found = self.shell.wait(asked, 300)
                if found.group(1) is None:
                    break
                self.shell.send(self.search_password)
            _, found = self.shell.wait(PROMPT, 300)
            slot.mark(measured=found.group(1) == "0", result=f"종료 {found.group(1)}")

    def env_file(self, side: str) -> Path:
        return self.bundle / side / ".env"

    def env_digests(self) -> list[str]:
        return [hashlib.sha256(self.env_file(side).read_bytes()).hexdigest() for side in SIDES]

    def ports(self, address: str) -> None:
        """5절. 안내가 적으라는 줄을 임시 설치의 `.env` 에 적고, 뒤에 되돌린다."""
        rounds = self.rounds
        originals = {side: self.env_file(side).read_bytes() for side in SIDES}
        closing = self.readme().split("### 포트 닫기")[1].split("### API 포트")[0]
        lines = re.findall(
            r"^- `(agent-os|rag-engine)/\.env`에 `([A-Z_]+=[\d.]+)`", closing, re.MULTILINE
        )
        with rounds.round("5절: 닫기 전에는 서버 주소의 세 포트에 닿는다") as slot:
            opened = reached(address, SCREEN_PORTS)
            slot.mark(
                measured=opened == SCREEN_PORTS and len(lines) == 3,
                result=f"닿는 포트 {opened}, 안내의 줄 {len(lines)}개",
            )
        for side, line in lines:
            with self.env_file(side).open("a", encoding="utf-8") as file:
                file.write(f"\n{line}\n")
        self.type("5절: 포트를 닫는 줄을 적고 up", "bash manage.sh up", sign="떴습니다")
        with rounds.round("5절: 닫은 뒤 세 포트는 127.0.0.1 에서만 닿는다") as slot:
            outside = reached(address, SCREEN_PORTS)
            inside = reached("127.0.0.1", SCREEN_PORTS)
            slot.mark(
                measured=not outside and inside == SCREEN_PORTS,
                result=f"서버 주소 {outside}, 127.0.0.1 {inside}",
            )
        opening = self.readme().split("### API 포트")[1].split("## 6.")[0]
        found = re.search(
            r"`rag-engine/\.env`의 `([A-Z_]+)=([\d.]+)` 줄의 값을 `([\d.]+)`", opening
        )
        assert found is not None
        key, before, after = found.groups()
        with rounds.round(
            "5절: 열기 전에는 서버 주소의 9443 에 닿지 않고 안내의 줄이 하나 있다"
        ) as slot:
            text = self.env_file("rag-engine").read_text("utf-8")
            count = text.splitlines().count(f"{key}={before}")
            closed = not reaches(address, API_PORT)
            slot.mark(measured=closed and count == 1, result=f"닫힘 {closed}, 줄 {count}개")
        set_line(self.env_file("rag-engine"), key, after)
        self.type("5절: API 포트의 값을 바꾸고 up", "bash manage.sh up", sign="떴습니다")
        with rounds.round("5절: 연 뒤 서버 주소의 9443 /health 가 토큰 없이 200") as slot:
            url = f"https://{address}:{API_PORT}/health"
            argv = ["curl", "-k", "-sS", "--noproxy", "*", "-o", "/dev/null", "-w", "%{http_code}"]
            code = UP.run([*argv, url]).strip()
            slot.mark(measured=code == "200", result=f"HTTP {code}")
        for side, content in originals.items():
            self.env_file(side).write_bytes(content)
        self.type("5절 뒤: 설정 파일을 되돌리고 up", "bash manage.sh up", sign="떴습니다")
        with rounds.round("5절 뒤: 되돌린 뒤 화면 포트는 열리고 9443 은 닫혔다") as slot:
            opened = reached(address, SCREEN_PORTS)
            closed = not reaches(address, API_PORT)
            slot.mark(
                measured=opened == SCREEN_PORTS and closed, result=f"{opened}, 9443 닫힘 {closed}"
            )

    def version_lines(self) -> None:
        """8절 6번의 판 번호 두 줄. 키 이름은 안내의 문장에서, 문서 검색 서버의 번호는 새 잠금
        파일에서 읽는다."""
        found = re.search(
            r"`agent-os/\.env`의 `([A-Z_]+)`과 `rag-engine/\.env`의 `([A-Z_]+)`", self.readme()
        )
        assert found is not None
        agent_key, rag_key = found.groups()
        lock = (self.bundle / "rag-engine.lock").read_text("utf-8")
        pinned = re.search(rf"^{rag_key}=(\S+)$", lock, re.MULTILINE)
        assert pinned is not None
        with self.rounds.round("8절 6번: 안내가 적은 판 번호 두 줄을 고친다") as slot:
            wanted = [
                ("agent-os", agent_key, NEW_VERSION),
                ("rag-engine", rag_key, pinned.group(1)),
            ]
            counts = [lines_of(self.env_file(side), key) for side, key, _ in wanted]
            for side, key, value in wanted:
                set_line(self.env_file(side), key, value)
            slot.mark(measured=counts == [1, 1], result=f"맞은 줄 {counts}")

    def other_sections(self) -> None:
        shell, rounds = self.shell, self.rounds
        self.type("11절: status", "bash manage.sh status", sign="== 컨테이너 ==")
        self.type("11절: diag", "bash manage.sh diag", sign="진단 폴더:")
        self.type("7절: backup", BACKUP_LINE, sign=BACKUP_SIGN)
        cron = re.search(r"^0 3 \* \* \* (.+)$", self.readme(), re.MULTILINE)
        assert cron is not None
        log = self.home / "backup.log"
        line = cron.group(1).replace("<묶음 폴더의 절대 경로>", str(self.bundle))
        line = line.replace("<로그 파일의 절대 경로>", str(log))
        step(shell, rounds, "7절: cron 줄의 명령", line)
        with rounds.round("7절: cron 명령의 로그에 백업이 남았다") as slot:
            text = log.read_text("utf-8") if log.is_file() else ""
            slot.mark(
                measured="백업을 만들었다" in text,
                result=text.strip().splitlines()[-1:][0] if text.strip() else "",
            )
        step(shell, rounds, "7절 뒤: 묶음 폴더로 돌아간다", f"cd {self.bundle}")
        self.type(
            "7절: link-search --replace",
            "bash manage.sh link-search --replace",
            sign="검색 토큰을 이었습니다",
        )
        self.key_from_environment()
        self.offline_save()
        self.upgrade()

    def key_from_environment(self) -> None:
        """4-3 의 환경 변수 길. 키를 묻지 않고 끝나야 변수를 읽은 것이다(묻으면 여기서 멈춘다)."""
        shell = self.shell
        shell.send(self.guide.line("read -rs MODEL_SERVER_API_KEY"))
        shell.send(MODEL_KEY)
        shell.wait(PROMPT, 30)
        self.type("4-3: export", "export MODEL_SERVER_API_KEY")
        answers = [pair for pair in self.defaults() if "API 키" not in pair[0]]
        screen = step(
            shell,
            self.rounds,
            "4-3: 환경 변수로 키를 주면 묻지 않고 채운다",
            self.guide.line("bash manage.sh setup"),
            sign="== 채웠습니다 ==",
            answers=answers,
        )
        with self.rounds.round("4-3: 환경 변수의 키가 화면에 나오지 않는다") as slot:
            slot.mark(measured=bool(screen) and MODEL_KEY not in screen, result="")
        self.type("4-3: unset", "unset MODEL_SERVER_API_KEY")

    def readme(self) -> str:
        return (self.bundle / "README.md").read_text("utf-8")

    def offline_save(self) -> None:
        shim = self.work / "shim"
        shim.mkdir()
        (shim / "docker").write_text(SHIM, "utf-8")
        (shim / "docker").chmod(0o755)
        real = shutil.which("docker") or "docker"
        ca = self.home / "proxy-ca.crt"
        if self.ca is not None:
            shutil.copy(self.ca, ca)
            ca.chmod(0o644)
        marked = str(ca) if self.ca is not None else ""
        self.shell.type(
            f"export SAVED_PATH=$PATH PATH={shim}:$PATH PROBE_CA={marked} REAL_DOCKER={real}"
        )
        screen = self.type(
            "9절: offline save", "bash manage.sh offline save", sign="목록 파일의 해시"
        )
        self.shell.type("export PATH=$SAVED_PATH")
        found = re.search(r"목록 파일의 해시: ([0-9a-f]{64})", screen)
        self.list_hash = found.group(1) if found else ""

    def upgrade(self) -> None:
        """8절. 둘째 묶음은 번호만 다르다. 새 판의 이미지는 같은 이미지에 새 판 이름표를 붙인
        것이고, 문서 검색 서버의 판은 두 묶음이 같다."""
        rounds, shell = self.rounds, self.shell
        values = {"new": NEW_VERSION, "received": str(self.received)}
        for name in our_images():
            if name.endswith(f":{UP.VERSION}"):
                UP.run(["docker", "tag", name, f"{name.rsplit(':', 1)[0]}:{NEW_VERSION}"])
        before = containers()
        for block in (
            "cd agent-os",
            "docker compose stop serve worker widget-admin",
            "cd ../rag-engine",
            "docker compose stop server worker admin",
            "cd ..",
            BACKUP_LINE,
            "tar xzf <받은 위치>/agent-os-reference-<새 판>.tar.gz -C ..",
            "rm -rf old-integrated",
            "mkdir old-integrated",
            "cp -r manage.sh README.md rag-engine.lock join old-integrated/",
            "cp ../agent-os-reference-<새 판>/manage.sh ../agent-os-reference-<새 판>/README.md "
            "../agent-os-reference-<새 판>/rag-engine.lock .",
            "cp ../agent-os-reference-<새 판>/join/agent-os.yaml "
            "../agent-os-reference-<새 판>/join/rag-engine.yaml join/",
        ):
            sign = BACKUP_SIGN if block == BACKUP_LINE else ""
            self.type(f"8절: {block[:40]}", block, sign=sign, **values)
        # 6번은 두 단독 배포 안내의 차례다. 그 안내의 명령이라 `Guide` 를 거치지 않는다. 새 묶음의
        # 경로는 안내의 표에 적힌 글자를 그대로 쓴다(틀리면 `cp` 가 실패한다).
        found = re.findall(
            r"`((?:\.\./)+agent-os-reference-<새 판>/(agent-os|rag-engine)/)`", self.readme()
        )
        paths = {side: path.replace("<새 판>", NEW_VERSION) for path, side in found}
        for line in (
            "cd agent-os",
            f"cp {paths['agent-os']}compose.yaml compose.yaml",
            "cd ../rag-engine",
            "cp compose.yaml compose.yaml.old",
            "rm -rf proxy.old",
            "cp -r proxy proxy.old",
            f"cp {paths['rag-engine']}compose.yaml compose.yaml",
            "find proxy -mindepth 1 -delete",
            f"cp -r {paths['rag-engine']}proxy/. proxy/",
            "cd ..",
        ):
            step(shell, rounds, f"8절 6번: {line[:40]}", line)
        with rounds.round("8절 6번: 옮긴 proxy 폴더가 비지 않고 새 묶음의 것과 같다") as slot:
            source = self.bundle.parent / f"agent-os-reference-{NEW_VERSION}" / "rag-engine/proxy"
            expected = {item.name: item.read_bytes() for item in source.iterdir()}
            moved = self.bundle / "rag-engine/proxy"
            actual = {item.name: item.read_bytes() for item in moved.iterdir()}
            slot.mark(
                measured=bool(expected) and actual == expected, result=f"파일 {len(actual)}개"
            )
        self.version_lines()
        digests = self.env_digests()
        step(
            shell,
            rounds,
            "8절: setup 을 다시 치고 Enter 만 누른다",
            self.guide.line("bash manage.sh setup"),
            sign="== 채웠습니다 ==",
            answers=self.defaults(),
        )
        with rounds.round("8절: Enter 만 누른 setup 이 두 .env 를 바꾸지 않는다") as slot:
            slot.mark(measured=self.env_digests() == digests, result="해시 비교")
        self.type("8절: up", "bash manage.sh up", sign="떴습니다")
        with rounds.round(
            "8절: up 뒤에 Agent OS 의 이미지는 새 판이고 문서 검색 서버의 컨테이너는 그대로다"
        ) as slot:
            after = containers()
            shown = UP.run(["docker", "ps", "--format", "{{.Names}} {{.Image}}"]).splitlines()
            ours = [line.split() for line in shown if f" {UP.NAMESPACE}/" in line]
            old = sorted(name for name, image in ours if not image.endswith(f":{NEW_VERSION}"))
            remade = sorted(
                name
                for name, made in before.items()
                if name.startswith("rag-engine-") and after.get(name) != made
            )
            slot.mark(
                measured=bool(ours) and not old and not remade and before.keys() <= after.keys(),
                result=f"Agent OS {len(ours)}개, 옛 판 {old}, 새로 만든 검색 쪽 {remade}",
            )

    def defaults(self) -> list[tuple[str, str]]:
        """다시 칠 때 묻는 칸. 값이 있는 칸은 Enter 만 누른다. 키 파일은 묻지 않는다."""
        heads = [prompt_head(prompt) for prompt in self.guide.setup_prompts]
        return [(head, "") for head in heads if head != "키 파일의 위치"]

    def finish(self) -> None:
        self.type("11절: down", "bash manage.sh down")
        with self.rounds.round("11절: down 뒤 컨테이너가 없고 볼륨은 남는다") as slot:
            names = UP.run(["docker", "ps", "-a", "--format", "{{.Names}}"]).split()
            volumes = UP.run(["docker", "volume", "ls", "--format", "{{.Name}}"]).split()
            slot.mark(
                measured=not names and bool(volumes),
                result=f"컨테이너 {len(names)}, 볼륨 {len(volumes)}",
            )


def blocked(work: Path, install: Install, socket: str, pid: int, rounds: Rounds) -> None:
    """9절. 바깥으로 나가는 길이 없는 두 번째 데몬에서 친다."""
    guide = install.guide
    server = work / "blocked"
    server.mkdir()
    tarball = f"agent-os-reference-{UP.VERSION}.tar.gz"
    shutil.copy(install.home / tarball, server)
    env = {"PATH": os.environ["PATH"], "TERM": "dumb", "LANG": "C.UTF-8", "HOME": str(server)}
    env["DOCKER_HOST"] = socket
    argv = ["nsenter", "-t", str(pid), "-n", "bash", "--norc", "--noediting", "-i"]
    shell = Shell(argv, env, server, work / "session.log")

    def type_(label: str, block: str, sign: str = "", **values: str) -> str:
        return step(shell, rounds, label, guide.line(block, **values), sign=sign)

    with rounds.round("막힌 곳: 바깥 주소에 닿지 않고 이미지가 하나도 없다") as slot:
        code, _ = shell.type("curl -sS --max-time 10 https://ghcr.io/v2/ >/dev/null")
        _, images = shell.type("docker image ls -q")
        slot.mark(measured=code != 0 and not images.strip(), result=f"curl 종료 {code}")
    type_(
        "9절: 반입 파일의 해시 대조",
        f'echo "<모은 쪽에서 찍힌 값>  {tarball}" | sha256sum -c',
        sign="OK",
        bundle_hash=install.bundle_hash,
    )
    type_("막힌 곳: tar xzf", f"tar xzf {tarball}")
    type_("막힌 곳: cd", f"cd agent-os-reference-{UP.VERSION}")
    folder = server / f"agent-os-reference-{UP.VERSION}"
    shutil.move(install.bundle / "offline", folder / "offline")
    type_(
        "9절: offline load",
        "bash manage.sh offline load offline --sha256 <목록 파일의 해시>",
        list_hash=install.list_hash,
    )
    values = [UP.SERVER_NAME, str(install.certs / "fullchain.pem")]
    values += [str(install.certs / "privkey.pem"), "http://10.255.255.1:8000/v1", MODEL_ID, ""]
    step(
        shell,
        rounds,
        "막힌 곳: setup",
        guide.line("bash manage.sh setup"),
        sign="== 채웠습니다 ==",
        answers=answers_from_guide(guide, values),
    )
    type_("막힌 곳: up", "bash manage.sh up", sign="떴습니다")
    with rounds.round("막힌 곳: 두 서버가 모두 떴다") as slot:
        _, running = shell.type("docker ps --format '{{.Names}}'")
        sides = {side: running.count(f"{side}-") for side in SIDES}
        slot.mark(measured=all(sides.values()), result=f"컨테이너 {sides}")
    type_("막힌 곳: down", "bash manage.sh down")
    shell.close()


def clean_up(install: Install) -> None:
    for side in SIDES:
        folder = install.bundle / side
        if (folder / ".env").is_file():
            files = ["-f", "compose.yaml", "-f", f"../join/{side}.yaml"]
            UP.attempt(
                ["docker", "compose", *files, "down", "--volumes", "--remove-orphans"],
                cwd=folder,
                timeout=600,
            )
    UP.attempt(["docker", "network", "rm", "agent-os-doc-search"], timeout=60)
    for name in our_images():
        if name.endswith(f":{NEW_VERSION}"):
            UP.attempt(["docker", "image", "rm", name], timeout=60)


def prepare(work: Path) -> None:
    if not work.is_absolute():
        raise SystemExit("--work 는 절대 경로여야 한다")
    if work.exists() and any(work.iterdir()) and not (work / MARKER).exists():
        raise SystemExit(f"비어 있지 않고 이 프로브가 만든 것도 아니다: {work}")
    if work.exists():
        shutil.rmtree(work)
    work.mkdir(parents=True)
    (work / MARKER).touch()
    work.chmod(0o755)


def main() -> int:
    parser = argparse.ArgumentParser(description=(__doc__ or "").split("\n")[0])
    parser.add_argument("--work", type=Path, required=True)
    parser.add_argument("--ca-bundle", type=Path)
    parser.add_argument("--build", action="store_true")
    parser.add_argument("--keep", action="store_true")
    args = parser.parse_args()

    if UP.run(["docker", "volume", "ls", "-q"]).strip():
        raise SystemExit("볼륨이 남아 있다. 깨끗한 데몬에서만 돈다")
    if containers():
        raise SystemExit(f"컨테이너가 남아 있다. 깨끗한 데몬에서만 돈다: {sorted(containers())}")
    prepare(args.work)
    address = SETUP.server_address()
    print("engine", UP.run(["docker", "version", "--format", "{{.Server.Version}}"]).strip())
    print("compose", UP.run(["docker", "compose", "version", "--short"]).strip())
    print("commit", UP.run(["git", "rev-parse", "--short", "HEAD"]).strip())

    rounds = Rounds()
    daemon = OFFLINE.Offline(args.work)
    install: Install | None = None
    model: subprocess.Popen[bytes] | None = None
    try:
        tarballs = build(args.work, args.ca_bundle, rounds, make_images=args.build)
        model, port = fake_model(args.work)
        install = Install(args.work, tarballs, args.ca_bundle, rounds)
        install.one_hour(address, port)
        install.ports(address)
        install.other_sections()
        install.finish()
        print("== 두 번째 데몬 ==", flush=True)
        daemon.start()
        blocked(args.work, install, daemon.socket, daemon.pid, rounds)
        left = [block for block in install.guide.blocks if block not in install.guide.typed]
        print("치지 않은 블록:", *[block[:60] for block in left], sep="\n  ")
    finally:
        for entry in rounds.entries:
            mark = "측정" if entry.measured else "측정 아님"
            print(f"[{mark}] {entry.label}: {entry.result}")
        print(rounds.summary().split("\n")[0], flush=True)
        if model is not None:
            model.terminate()
        if install is not None and not args.keep:
            clean_up(install)
        if daemon.pid and not args.keep:
            daemon.stop()
        if not args.keep:
            shutil.rmtree(args.work)
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(main())
