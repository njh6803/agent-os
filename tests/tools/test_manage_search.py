"""통합 배포의 검색 토큰 잇기(`manage.sh link-search`)와 상태 보기의 검색 토큰 칸을 본다.

자리와 방법은 `test_manage.py` 와 같고 그 파일의 묶음과 가짜 docker 를 쓴다. 가짜 docker 는 문서
검색 서버의 살아 있는 읽기 토큰과 `serve` 가 받은 값을 따로 들고, `up` 때에만 `.env` 의 값을
`serve` 로 옮긴다. 그래서 토큰을 바꾼 뒤 컨테이너를 다시 만들기 전 같은 끊긴 자리를 흉내 낸다.

컨테이너 안에서 도는 확인 프로그램은 가짜 docker 가 돌리지 않는다. 가짜가 받은 인자에서 그 글을
꺼내 이 저장소의 파이썬으로 따로 돌린다. 서버의 답은 작은 HTTP 서버가 내고, 프록시 판정은 `serve`
가 쓰는 `httpx2.AsyncClient` 가 실제로 요청을 프록시에 보내는지와 견준다.

못 보는 것: 진짜 `create-reader-token` 과 문서 검색 서버의 판정, `compose run`·`exec` 가 `serve` 의
환경을 넘기는 것, 서버의 프로세스 목록. 진짜 Docker 로 본 것은
`.scratch/deploy-package/probes/link_search_real/` 이다.
"""

from __future__ import annotations

import io
import os
import socket
import struct
import subprocess
import sys
import threading
from collections.abc import Callable, Generator
from contextlib import contextmanager
from dataclasses import dataclass, field
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest
from pydantic import BaseModel
from tests.tools.test_manage import (
    NETWORK,
    SECRETS,
    Bundle,
    Call,
    Done,
    bundle,
)
from tools.check_type_escapes import escapes_in

__all__ = ["bundle"]

SEARCH_URL = "http://rag-engine:8000/mcp"
OLD_TOKEN = "rag_token-old-7f3a"


def _state(bundle: Bundle, name: str, value: str) -> None:
    (bundle.state / name).write_text(value, encoding="utf-8", newline="\n")


def _token_line(bundle: Bundle) -> list[str]:
    return [
        line
        for line in bundle.agent_os_env.read_text(encoding="utf-8").splitlines()
        if line.startswith("DOC_SEARCH_AUTHORIZATION")
    ]


def _fill(bundle: Bundle, token: str) -> None:
    """`.env` 에 `token` 이 적혀 있게 한다."""
    text = bundle.agent_os_env.read_text(encoding="utf-8")
    bundle.agent_os_env.write_text(
        text + f"DOC_SEARCH_AUTHORIZATION=Bearer {token}\n", encoding="utf-8", newline="\n"
    )


def _linked(bundle: Bundle, token: str = OLD_TOKEN) -> None:
    """이어 둔 묶음. 문서 검색 서버, `.env`, `serve` 가 같은 토큰을 든다."""
    _fill(bundle, token)
    _state(bundle, "server-token", token + "\n")
    _state(bundle, "serve-env", f"Bearer {token}")


def _made(done: Done) -> list[Call]:
    return [call for call in done.calls if "create-reader-token" in call.args]


def _judged(done: Done) -> list[Call]:
    return [call for call in done.calls if "judge" in call.args]


def _checked(done: Done) -> list[Call]:
    return [call for call in done.calls if "check" in call.args]


def _everything(done: Done) -> str:
    """화면의 글과 docker 의 인자. 토큰이 여기에 나오면 안 된다."""
    return done.out + done.err + "\n".join(" ".join(call.args) for call in done.calls)


def _assert_untouched(bundle: Bundle, done: Done, before: bytes) -> None:
    assert done.code == 1, done.out + done.err
    assert bundle.agent_os_env.read_bytes() == before
    assert done.ups == []


# --- 토큰을 잇는 일 -------------------------------------------------------------------------


def test_잇기는_프록시를_보고_토큰을_만들어_적은_뒤_Agent_OS_를_맞추고_확인한다(
    bundle: Bundle,
) -> None:
    done = bundle.run("link-search")

    assert done.code == 0, done.out + done.err
    assert _token_line(bundle) == ["DOC_SEARCH_AUTHORIZATION=Bearer rag_token-made-1"]
    (made,) = _made(done)
    assert (made.folder, made.args, made.stdin) == (
        "rag-engine",
        ("compose", "exec", "-T", "server", "rag-engine", "create-reader-token", "agent-os"),
        "",
    )
    (up,) = done.ups
    assert (up.folder, up.args) == ("agent-os", ("compose", "up", "-d"))
    assert up.env_line == "COMPOSE_FILE=compose.yaml:../join/agent-os.yaml"
    (judged,) = _judged(done)
    (checked,) = _checked(done)
    assert judged.folder == checked.folder == "agent-os"
    assert judged.args[-2:] == ("judge", SEARCH_URL)
    assert checked.args[:4] == ("compose", "exec", "-T", "serve")
    assert checked.args[-2:] == ("check", SEARCH_URL)
    order = [done.calls.index(call) for call in (judged, made, up, checked)]
    assert order == sorted(order), "판정, 토큰 만들기, 띄우기, 확인의 차례가 아니다"
    assert "이었습니다" in done.out
    assert "502" in done.out
    # 토큰을 만드는 명령의 표준 오류는 그대로 보인다.
    assert "지어낸 토큰 명령의 안내" in done.err


def test_토큰은_화면과_docker_의_인자에_없고_셸이_펼쳐_넘기지_않는다(bundle: Bundle) -> None:
    done = bundle.run("link-search")

    assert done.code == 0, done.out + done.err
    assert "rag_token-made-1" not in _everything(done)
    for call in done.calls:
        assert "sh" not in call.args, "컨테이너 안의 셸을 거쳤다"
        assert not any("$DOC_SEARCH" in arg or "${DOC_SEARCH" in arg for arg in call.args), (
            "셸이 펼칠 꼴로 변수를 넘겼다"
        )
    for secret in SECRETS:
        assert secret not in _everything(done)


def test_env_의_다른_줄과_주석은_그대로_둔다(bundle: Bundle) -> None:
    before = bundle.agent_os_env.read_text(encoding="utf-8")

    bundle.run("link-search")

    assert bundle.agent_os_env.read_text(encoding="utf-8") == before + (
        "DOC_SEARCH_AUTHORIZATION=Bearer rag_token-made-1\n"
        "COMPOSE_FILE=compose.yaml:../join/agent-os.yaml\n"
    )


def test_빈_서버에서는_컨테이너를_만들기_전에_잇는_네트워크를_만든다(bundle: Bundle) -> None:
    done = bundle.run("link-search")

    commands = [call.args for call in done.calls]
    create = commands.index(("network", "create", "--ipv6=false", NETWORK))
    assert create < commands.index(_judged(done)[0].args)


@pytest.mark.parametrize("state", ["exited", ""])
def test_문서_검색_서버가_떠_있지_않으면_up_을_알리고_아무것도_하지_않는다(
    bundle: Bundle, state: str
) -> None:
    row = f"server|False|{state}|0|unless-stopped|healthy" if state else ""
    bundle.change("rag-engine", "server", row)
    before = bundle.agent_os_env.read_bytes()

    done = bundle.run("link-search")

    _assert_untouched(bundle, done, before)
    assert "bash manage.sh up" in done.err
    assert _judged(done) == _made(done) == []


def test_문서_검색_서버의_설정을_읽지_못하면_Compose_의_글_없이_알린다(bundle: Bundle) -> None:
    before = bundle.agent_os_env.read_bytes()

    done = bundle.run("link-search", FAKE_CONFIG_FAILS="rag-engine", FAKE_CONFIG_ERROR=SECRETS[3])

    _assert_untouched(bundle, done, before)
    assert "docker compose config -q" in done.err
    assert SECRETS[3] not in done.out + done.err
    assert _made(done) == []


@pytest.mark.parametrize("missing", ["agent-os", "rag-engine"])
def test_env_가_없으면_setup_을_알린다(bundle: Bundle, missing: str) -> None:
    (bundle.root / missing / ".env").unlink()

    done = bundle.run("link-search")

    assert done.code == 1
    assert "bash manage.sh setup" in done.err
    assert _made(done) == []


def test_낮은_Docker_면_아무것도_하지_않는다(bundle: Bundle) -> None:
    before = bundle.agent_os_env.read_bytes()

    done = bundle.run("link-search", FAKE_ENGINE_VERSION="28.3.2")

    _assert_untouched(bundle, done, before)
    assert "28.3.3" in done.err
    assert _made(done) == []


# --- 프록시 ---------------------------------------------------------------------------------


@pytest.mark.parametrize("state", ["empty", "linked"])
def test_serve_의_요청이_프록시로_가면_토큰을_만들지도_env_를_고치지도_않는다(
    bundle: Bundle, state: str
) -> None:
    if state == "linked":
        _linked(bundle)
    before = bundle.agent_os_env.read_bytes()

    done = bundle.run("link-search", FAKE_JUDGE="proxy")

    _assert_untouched(bundle, done, before)
    assert "NO_PROXY" in done.err and "rag-engine" in done.err
    # 127.0.0.1 이 빠지면 serve 의 상태 확인이 프록시로 간다.
    assert "127.0.0.1" in done.err
    assert _made(done) == _checked(done) == []


@pytest.mark.parametrize(("fails", "judged"), [("http://user:pw@proxy.corp", ""), ("", "엉뚱한")])
def test_프록시를_판정하지_못하면_아무것도_바꾸지_않는다(
    bundle: Bundle, fails: str, judged: str
) -> None:
    before = bundle.agent_os_env.read_bytes()

    done = bundle.run("link-search", FAKE_JUDGE_FAILS=fails, FAKE_JUDGE=judged)

    _assert_untouched(bundle, done, before)
    assert "프록시 설정을 보지 못해" in done.err
    assert "proxy.corp" not in done.out + done.err, "프록시 설정의 값이 화면에 실렸다"
    assert _made(done) == []


# --- 확인의 답 ------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("answer", "code", "words"),
    [
        ("200", 0, "이었습니다"),
        ("202", 0, "이었습니다"),
        ("401", 1, "--replace"),
        ("421", 1, "RAG_ALLOWED_HOSTS"),
        ("unreachable", 1, "bash manage.sh up"),
        ("broken", 1, "logs server"),
        ("500", 1, "확인하지 못했습니다"),
        ("403", 1, "403"),
        ("proxy", 1, "NO_PROXY"),
        ("Traceback", 1, "확인하지 못했습니다"),
    ],
)
def test_확인의_답마다_알리고_200번대만_0_이다(
    bundle: Bundle, answer: str, code: int, words: str
) -> None:
    done = bundle.run("link-search", FAKE_ANSWER=answer)

    assert done.code == code, done.out + done.err
    assert words in done.out + done.err
    if code:
        assert "이었습니다" not in done.out


def test_확인이_돌지_못하면_컨테이너의_글을_옮기지_않는다(bundle: Bundle) -> None:
    done = bundle.run("link-search", FAKE_CHECK_FAILS="1")

    assert done.code == 1
    assert "확인하지 못했습니다" in done.err
    assert "docker compose ps -a serve" in done.err
    assert "docker compose logs serve" in done.err
    assert "rag_token-made-1" not in _everything(done)


# --- 다시 쳤을 때 ---------------------------------------------------------------------------


def test_이미_이어져_있으면_토큰을_만들지_않고_맞춘_뒤_확인만_한다(bundle: Bundle) -> None:
    _linked(bundle)

    done = bundle.run("link-search")

    assert done.code == 0, done.out + done.err
    assert _made(done) == []
    assert [call.folder for call in done.ups] == ["agent-os"]
    assert len(_checked(done)) == 1
    assert _token_line(bundle) == [f"DOC_SEARCH_AUTHORIZATION=Bearer {OLD_TOKEN}"]
    assert "이미 이어져 있습니다" in done.out


def test_replace_는_옵션을_넘겨_새_토큰을_넣는다(bundle: Bundle) -> None:
    _linked(bundle)

    done = bundle.run("link-search", "--replace")

    assert done.code == 0, done.out + done.err
    (made,) = _made(done)
    assert made.args[-2:] == ("agent-os", "--replace")
    assert _token_line(bundle) == ["DOC_SEARCH_AUTHORIZATION=Bearer rag_token-made-1"]
    assert OLD_TOKEN not in _everything(done) and "rag_token-made-1" not in _everything(done)


@pytest.mark.parametrize("replace", [(), ("--replace",)])
def test_토큰_명령이_1_이면_env_를_그대로_두고_replace_없이_친_때에만_알린다(
    bundle: Bundle, replace: tuple[str, ...]
) -> None:
    before = bundle.agent_os_env.read_bytes()

    done = bundle.run("link-search", *replace, FAKE_TOKEN_EXIT="1")

    _assert_untouched(bundle, done, before)
    assert "지어낸 토큰 명령의 거절" in done.err
    assert ("link-search --replace" in done.err) == (not replace)
    assert _checked(done) == []


def test_토큰_명령이_1_이_아닌_코드로_끝나면_replace_를_권하지_않는다(bundle: Bundle) -> None:
    before = bundle.agent_os_env.read_bytes()

    done = bundle.run("link-search", FAKE_TOKEN_EXIT="2")

    _assert_untouched(bundle, done, before)
    assert "지어낸 토큰 명령의 거절" in done.err
    assert "같은 명령을 다시" in done.err
    assert "--replace" not in done.err


@pytest.mark.parametrize("output", ["", "qq_one\nzz_two", "qq_one zz_two", "qq_$zz"])
def test_토큰_한_줄이_아닌_출력은_적지_않고_화면에도_내지_않는다(
    bundle: Bundle, output: str
) -> None:
    before = bundle.agent_os_env.read_bytes()

    done = bundle.run("link-search", FAKE_TOKEN_OUTPUT=output)

    _assert_untouched(bundle, done, before)
    assert "--replace" in done.err
    for word in output.split():
        assert word not in done.out + done.err


def test_env_를_고치지_못하면_띄우지_않고_replace_를_알린다(bundle: Bundle) -> None:
    (bundle.root / "agent-os" / ".env.manage-new").mkdir()
    (bundle.root / "agent-os" / ".env.manage-new" / ".env").mkdir()

    done = bundle.run("link-search")

    assert done.code == 1
    assert done.ups == []
    assert "link-search --replace" in done.err
    assert "rag_token-made-1" not in _everything(done)


def test_띄우지_못하면_확인하지_않고_다시_치라고_알린다(bundle: Bundle) -> None:
    done = bundle.run("link-search", FAKE_UP_FAILS="agent-os")

    assert done.code == 1
    assert _checked(done) == []
    assert "bash manage.sh link-search" in done.err
    assert _token_line(bundle) == ["DOC_SEARCH_AUTHORIZATION=Bearer rag_token-made-1"]


def test_끊긴_자리_토큰을_만든_뒤_적기_전이면_replace_로_풀린다(bundle: Bundle) -> None:
    _state(bundle, "server-token", OLD_TOKEN + "\n")

    first = bundle.run("link-search")
    second = bundle.run("link-search", "--replace")

    assert first.code == 1
    assert "link-search --replace" in first.err
    assert second.code == 0, second.out + second.err


def test_끊긴_자리_토큰을_바꾼_뒤_적기_전이면_401_이고_replace_로_풀린다(
    bundle: Bundle,
) -> None:
    _linked(bundle)
    _state(bundle, "server-token", "rag_token-newer\n")

    first = bundle.run("link-search")
    second = bundle.run("link-search", "--replace")

    assert first.code == 1
    assert "--replace" in first.err
    assert second.code == 0, second.out + second.err


def test_끊긴_자리_적은_뒤_다시_만들기_전이면_그냥_다시_치면_풀린다(bundle: Bundle) -> None:
    _fill(bundle, OLD_TOKEN)
    _state(bundle, "server-token", OLD_TOKEN + "\n")
    _state(bundle, "serve-env", "Bearer rag_token-before")

    done = bundle.run("link-search")

    assert done.code == 0, done.out + done.err
    assert _made(done) == []


# --- 상태 보기 ------------------------------------------------------------------------------


def _section(done: Done) -> str:
    return done.out.split("== 검색 토큰 ==\n")[1].split("\n== ")[0]


def test_상태_보기는_잇지_않았으면_확인하지_않고_종료_코드를_바꾸지_않는다(
    bundle: Bundle,
) -> None:
    done = bundle.run("status")

    assert done.code == 0, done.out + done.err
    assert "잇지 않았습니다" in _section(done)
    assert "bash manage.sh link-search" in _section(done)
    assert _checked(done) == []


def test_상태_보기는_이어진_토큰을_serve_안에서_확인한다(bundle: Bundle) -> None:
    _linked(bundle)

    done = bundle.run("status")

    assert done.code == 0, done.out + done.err
    assert "이어져 있습니다" in _section(done)
    (checked,) = _checked(done)
    assert checked.exported_compose_file == "compose.yaml:../join/agent-os.yaml"
    assert done.ups == []
    assert OLD_TOKEN not in _everything(done)


def test_상태_보기는_거부된_토큰에_1_이고_다시_치라고_먼저_알린다(bundle: Bundle) -> None:
    _linked(bundle)
    _state(bundle, "server-token", "rag_token-newer\n")

    done = bundle.run("status")

    assert done.code == 1
    assert "거부됐습니다" in _section(done)
    assert "'bash manage.sh link-search' 를 다시 치" in _section(done)
    assert "--replace" in _section(done)


@pytest.mark.parametrize(
    ("answer", "fails", "why"),
    [
        ("unreachable", "", "닿지 못했습니다"),
        ("421", "", "RAG_ALLOWED_HOSTS"),
        ("500", "", "500"),
        ("proxy", "", "NO_PROXY"),
        ("", "1", "serve"),
    ],
)
def test_상태_보기는_확인하지_못하면_까닭과_함께_1_이다(
    bundle: Bundle, answer: str, fails: str, why: str
) -> None:
    _linked(bundle)

    done = bundle.run("status", FAKE_ANSWER=answer, FAKE_CHECK_FAILS=fails)

    assert done.code == 1, done.out + done.err
    section = _section(done)
    assert "확인하지 못했습니다" in section
    assert why in section
    assert OLD_TOKEN not in _everything(done)


@pytest.mark.parametrize(("side", "service"), [("agent-os", "serve"), ("rag-engine", "server")])
def test_상태_보기는_두_서버가_떠_있지_않으면_확인을_보내지_않는다(
    bundle: Bundle, side: str, service: str
) -> None:
    _linked(bundle)
    bundle.change(side, service, f"{service}|False|exited|1|unless-stopped|")

    done = bundle.run("status")

    assert done.code == 1
    assert "확인하지 못했습니다" in _section(done)
    assert "떠 있지 않" in _section(done)
    assert _checked(done) == []


def test_상태_보기는_컨테이너를_읽지_못한_것을_떠_있지_않다고_하지_않는다(
    bundle: Bundle,
) -> None:
    _linked(bundle)

    done = bundle.run("status", FAKE_CONFIG_FAILS="rag-engine", FAKE_CONFIG_ERROR=SECRETS[3])

    assert done.code == 1
    assert "컨테이너를 읽지 못했습니다" in _section(done)
    assert "떠 있지 않" not in _section(done)
    assert _checked(done) == []
    assert SECRETS[3] not in done.out + done.err


def test_상태_보기는_env_를_읽지_못하면_잇지_않았다고_하지_않는다(bundle: Bundle) -> None:
    # 권한으로 막는 길은 root 에게 통하지 않아 파일 자리에 폴더를 둔다.
    bundle.agent_os_env.unlink()
    bundle.agent_os_env.mkdir()

    done = bundle.run("status")

    assert "잇지 않았습니다" not in _section(done)
    assert "확인하지 못했습니다" in _section(done)
    assert done.code == 1


def test_컨테이너가_건강하지_않으면_이어져_있어도_1_이다(bundle: Bundle) -> None:
    _linked(bundle)
    bundle.change("agent-os", "proxy", "proxy|False|exited|1|unless-stopped|")

    done = bundle.run("status")

    assert done.code == 1
    assert "이어져 있습니다" in _section(done)


# --- 컨테이너 안에서 도는 확인 프로그램 -------------------------------------------------------


@pytest.fixture
def program(bundle: Bundle) -> str:
    """잇기가 컨테이너의 python 에 넘기는 글. 가짜 docker 가 받은 인자에서 꺼낸다."""
    done = bundle.run("link-search")
    (checked,) = _checked(done)
    (judged,) = _judged(done)
    text = checked.args[checked.args.index("-c") + 1]
    assert judged.args[judged.args.index("-c") + 1] == text
    return text


class _Rpc(BaseModel):
    method: str


@dataclass
class Received:
    method: str
    path: str
    headers: dict[str, str]
    body: bytes = field(repr=False)


Answer = Callable[[BaseHTTPRequestHandler, threading.Event], None]


def _status(status: int) -> Answer:
    def answer(handler: BaseHTTPRequestHandler, release: threading.Event) -> None:
        handler.send_response(status)
        handler.send_header("content-length", "0")
        handler.end_headers()

    return answer


def _endless(handler: BaseHTTPRequestHandler, release: threading.Event) -> None:
    """SSE 처럼 본문이 끝나지 않는 200."""
    handler.send_response(200)
    handler.send_header("content-type", "text/event-stream")
    handler.end_headers()
    handler.wfile.flush()
    release.wait(60)


def _hang_up(handler: BaseHTTPRequestHandler, release: threading.Event) -> None:
    """답 없이 연결을 닫는다."""
    handler.close_connection = True


def _reset(handler: BaseHTTPRequestHandler, release: threading.Event) -> None:
    """답 없이 연결을 리셋(RST)한다."""
    linger = struct.pack("hh" if os.name == "nt" else "ii", 1, 0)
    handler.connection.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, linger)
    handler.rfile.close()
    handler.wfile.close()
    handler.connection.close()  # 파일 둘을 먼저 닫아야 소켓이 여기서 닫힌다.
    handler.wfile = io.BytesIO()  # 서버가 요청을 마치며 비우는 자리다.
    handler.close_connection = True


@contextmanager
def _server(answer: Answer) -> Generator[tuple[str, list[Received]]]:
    """요청마다 `answer` 로 답하는 작은 HTTP 서버. 프록시 자리에도 쓴다."""
    received: list[Received] = []
    release = threading.Event()

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self) -> None:  # noqa: N802
            length = int(self.headers.get("content-length", "0"))
            headers = {name.lower(): value for name, value in self.headers.items()}
            received.append(Received("POST", self.path, headers, self.rfile.read(length)))
            answer(self, release)

        def log_message(self, format: str, *args: object) -> None:
            return

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    server.daemon_threads = True
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_port}", received
    finally:
        release.set()
        server.shutdown()
        server.server_close()


def _clean_env(**extra: str) -> dict[str, str]:
    """이 기계의 프록시 설정을 뺀 환경."""
    env = {name: value for name, value in os.environ.items() if not name.lower().endswith("_proxy")}
    env.update(PYTHONUTF8="1", **extra)
    return env


def _python(program: str, env: dict[str, str], *args: str) -> str:
    done = subprocess.run(
        [sys.executable, "-c", program, *args],
        capture_output=True,
        text=True,
        encoding="utf-8",
        env=env,
        timeout=60,
        check=False,
    )
    assert done.returncode == 0, done.stderr
    return done.stdout.strip()


@pytest.mark.parametrize("status", [200, 401, 421, 500])
def test_프로그램은_환경_변수를_읽어_initialize_를_POST_하고_상태_코드만_낸다(
    program: str, status: int
) -> None:
    with _server(_status(status)) as (url, received):
        env = _clean_env(DOC_SEARCH_AUTHORIZATION=f"Bearer {OLD_TOKEN}")

        out = _python(program, env, "check", f"{url}/mcp")

    assert out == str(status)
    (request,) = received
    assert (request.method, request.path) == ("POST", "/mcp")
    assert request.headers["authorization"] == f"Bearer {OLD_TOKEN}"
    accept = request.headers["accept"]
    assert "application/json" in accept and "text/event-stream" in accept
    assert _Rpc.model_validate_json(request.body).method == "initialize"


def test_프로그램은_끝나지_않는_본문을_읽지_않는다(program: str) -> None:
    with _server(_endless) as (url, _received):
        env = _clean_env(DOC_SEARCH_AUTHORIZATION="Bearer t")

        assert _python(program, env, "check", f"{url}/mcp") == "200"


@pytest.mark.parametrize("cut", [_hang_up, _reset], ids=["닫기", "리셋"])
def test_프로그램은_답_없이_끊긴_것을_broken_으로_낸다(program: str, cut: Answer) -> None:
    with _server(cut) as (url, _received):
        env = _clean_env(DOC_SEARCH_AUTHORIZATION="Bearer t")

        assert _python(program, env, "check", f"{url}/mcp") == "broken"


def test_프로그램은_닿지_못하면_unreachable_이다(program: str) -> None:
    with _server(_status(200)) as (url, _received):
        pass
    env = _clean_env(DOC_SEARCH_AUTHORIZATION="Bearer t")

    assert _python(program, env, "check", f"{url}/mcp") == "unreachable"


def test_프로그램은_프록시로_갈_요청을_보내지_않는다(program: str) -> None:
    with _server(_status(200)) as (proxy, received):
        env = _clean_env(DOC_SEARCH_AUTHORIZATION="Bearer t", HTTP_PROXY=proxy)

        out = _python(program, env, "check", SEARCH_URL)

    assert out == "proxy"
    assert received == [], "토큰이 프록시로 갔다"


# `serve` 의 MCP 어댑터(`adapters/mcp.py` 의 `_http_session`)와 같이 `trust_env` 기본값의
# `AsyncClient` 로 보낸다. 요청이 프록시에 닿는지가 기준이다.
_AS_SERVE_SENDS = """
import asyncio
import httpx2

async def main() -> None:
    async with httpx2.AsyncClient(timeout=10) as client:
        try:
            await client.post("http://rag-engine:8000/mcp")
        except httpx2.HTTPError:
            pass

asyncio.run(main())
"""


@pytest.mark.parametrize(
    "variables",
    [
        {},
        {"HTTP_PROXY": "{proxy}"},
        {"http_proxy": "{proxy}"},
        {"HTTPS_PROXY": "{proxy}"},
        {"ALL_PROXY": "{proxy}"},
        {"HTTP_PROXY": "{proxy}", "NO_PROXY": "rag-engine"},
        {"HTTP_PROXY": "{proxy}", "NO_PROXY": "localhost, rag-engine"},
        {"HTTP_PROXY": "{proxy}", "NO_PROXY": "*"},
        {"HTTP_PROXY": "{proxy}", "NO_PROXY": ".rag-engine"},
        {"HTTP_PROXY": "{proxy}", "NO_PROXY": "engine"},
        {"HTTP_PROXY": "{proxy}", "NO_PROXY": "rag-engine:8000"},
        {"HTTP_PROXY": "{proxy}", "NO_PROXY": "http://rag-engine"},
    ],
)
def test_프록시_판정은_serve_의_HTTP_클라이언트와_같다(
    program: str, variables: dict[str, str]
) -> None:
    with _server(_status(200)) as (proxy, received):
        env = _clean_env(**{name: value.format(proxy=proxy) for name, value in variables.items()})

        judged = _python(program, env, "judge", SEARCH_URL)
        assert received == [], "판정만 하는 모드가 요청을 보냈다"
        _python(_AS_SERVE_SENDS, env)

    assert judged == ("proxy" if received else "direct")


def test_확인_프로그램에_타입_우회가_없다(program: str) -> None:
    # 셸 안의 글은 `tools/check_type_escapes.py` 가 훑지 않는다. 같은 판정을 여기서 건다(원칙 III).
    assert escapes_in(program) == []
