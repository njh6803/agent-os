"""가짜 모델 서버 픽스처(`tests/adapters/fake_model_server.py`) 자신의 시험.

보통의 HTTP 클라이언트(표준 라이브러리의 `http.client`)로 민다. 모델 서버의 어댑터 시험(05)이
이 픽스처에 붙기 전에, 픽스처가 받은 요청과 연결의 셈을 믿을 수 있는지를 여기서 본다.
"""

from __future__ import annotations

import http.client
import json
import socket
import subprocess
import sys
import threading
import time
from collections.abc import Callable
from pathlib import Path

import pytest
from tests.adapters.fake_model_server import (
    CHAT_PATH,
    RECEIVED_PATH,
    Cut,
    FakeModelServer,
    Pause,
    Received,
    Reply,
    completion,
    error_reply,
    models_list_reply,
    script_replies,
    tool_call,
)
from tools.probe_kit import LineReader

# 몇 초 안에 닿는다는 단언의 상한. 홀로 돌면 0.1초 안쪽이고, 다른 시험과 겹친 부하를 넉넉히 덮는다
# (`.claude/rules/tests.md`의 시간 단언).
PATIENCE_SECONDS = 20.0
FIXTURE = Path(__file__).with_name("fake_model_server.py")
# 답을 늦추는 사례가 서버에 시키는 기다림. 클라이언트가 이보다 짧은 시간에 끊는다.
SLOW_SECONDS = 2.0


def _post(
    connection: http.client.HTTPConnection, path: str, payload: object, **headers: str
) -> tuple[int, bytes]:
    connection.request(
        "POST",
        path,
        body=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json", **headers},
    )
    response = connection.getresponse()
    return response.status, response.read()


def _until(condition: Callable[[], bool]) -> bool:
    """기한까지 거듭 견준다. 한 번만 견주면 부하에서 지나가는 순간을 놓친다."""
    end = time.monotonic() + PATIENCE_SECONDS
    while time.monotonic() < end:
        if condition():
            return True
        time.sleep(0.02)
    return condition()


def test_받은_요청의_메서드_경로_헤더_본문이_받은_차례로_적힌다() -> None:
    with FakeModelServer(Reply.text(200, "a"), Reply.text(200, "b")) as server:
        connection = http.client.HTTPConnection("127.0.0.1", server.port)
        _post(connection, CHAT_PATH, {"n": 1}, Authorization="Bearer first-key")
        connection.request("GET", "/v1/models?limit=1", headers={"X-Probe": "second"})
        connection.getresponse().read()
        connection.close()

        first, second = server.requests
    assert (first.method, first.path) == ("POST", CHAT_PATH)
    assert first.header("authorization") == ["Bearer first-key"]
    assert first.header("Content-Type") == ["application/json"]
    assert first.json() == {"n": 1}
    assert (second.method, second.path, second.target) == (
        "GET",
        "/v1/models",
        "/v1/models?limit=1",
    )
    assert second.header("x-probe") == ["second"]
    assert second.body == b""
    assert second.json() is None


def test_정한_응답이_차례대로_오고_정한_상태_코드와_본문이_그대로_온다() -> None:
    with FakeModelServer(
        completion(content="첫째"), error_reply(401, "bad key"), Reply.json(429, {"slow": "down"})
    ) as server:
        connection = http.client.HTTPConnection("127.0.0.1", server.port)
        answers = [_post(connection, CHAT_PATH, {}) for _ in range(3)]
        connection.close()

    assert [status for status, _ in answers] == [200, 401, 429]
    first = json.loads(answers[0][1])
    assert first["choices"][0]["message"]["content"] == "첫째"
    assert json.loads(answers[1][1])["error"]["message"] == "bad key"
    assert json.loads(answers[2][1]) == {"slow": "down"}


def test_정한_응답이_바닥나면_정한_응답이_없다고_답하고_그_요청도_적는다() -> None:
    with FakeModelServer() as server:
        connection = http.client.HTTPConnection("127.0.0.1", server.port)
        status, body = _post(connection, CHAT_PATH, {})
        connection.close()
        assert len(server.requests) == 1
    assert status == 404
    assert "정한 응답이 없다" in json.loads(body)["error"]["message"]


def test_응답_함수가_받은_요청으로_응답을_짓는다() -> None:
    def echo_key(request: Received) -> Reply:
        key = request.header("authorization")[0].removeprefix("Bearer ")
        return error_reply(401, f"Incorrect API key provided: {key}")

    with FakeModelServer(echo_key) as server:
        connection = http.client.HTTPConnection("127.0.0.1", server.port)
        status, body = _post(connection, CHAT_PATH, {}, Authorization="Bearer echoed-key-1234")
        connection.close()
    assert status == 401
    assert "echoed-key-1234" in json.loads(body)["error"]["message"]


def test_응답_함수는_요청을_받은_뒤_그_자리에서_돈다() -> None:
    """요청을 받은 뒤 환경을 바꾸는 사례(05의 키 교체)가 기대는 순서: 적고, 함수를 돌리고,
    답한다."""
    seen_before_responding: list[int] = []
    ran_on_test_thread: list[bool] = []

    def inspect(request: Received) -> Reply:
        seen_before_responding.append(len(server.requests))
        ran_on_test_thread.append(threading.current_thread() is test_thread)
        return Reply.text(200, "ok")

    test_thread = threading.current_thread()
    with FakeModelServer(inspect) as server:
        connection = http.client.HTTPConnection("127.0.0.1", server.port)
        _post(connection, CHAT_PATH, {})
        connection.close()
    assert seen_before_responding == [1], f"응답 함수가 본 요청 수 {seen_before_responding}"
    assert ran_on_test_thread == [False], "응답 함수는 서버 스레드에서 돈다"


def test_답하기_전에_기다릴_시간을_준_응답은_늦게_온다() -> None:
    with FakeModelServer(Reply.text(200, "늦은 답", delay_seconds=0.4)) as server:
        connection = http.client.HTTPConnection("127.0.0.1", server.port)
        started = time.monotonic()
        status, body = _post(connection, CHAT_PATH, {})
        elapsed = time.monotonic() - started
        connection.close()
    assert (status, body) == (200, "늦은 답".encode())
    assert elapsed >= 0.35, f"기다린 시간 {elapsed:.2f}초"


def test_JSON이_아닌_날_글자_본문이_그대로_온다() -> None:
    with FakeModelServer(Reply.text(200, "<html>not json</html>", content_type="text/html")) as s:
        connection = http.client.HTTPConnection("127.0.0.1", s.port)
        connection.request("POST", CHAT_PATH, body=b"{}")
        response = connection.getresponse()
        body = response.read()
        content_type = response.getheader("Content-Type")
        connection.close()
    assert (response.status, body) == (200, b"<html>not json</html>")
    assert content_type == "text/html"


def test_Chat_Completions_응답_도우미는_글_도구_호출_usage_model을_짓는다() -> None:
    reply = completion(
        content=None,
        tool_calls=[tool_call("add", '{"a": 1, "b": 2}', call_id="call_9")],
        model="served-name",
        usage={"prompt_tokens": 3, "completion_tokens": 4, "total_tokens": 7},
        finish_reason="tool_calls",
    )
    assert reply.status == 200
    payload = json.loads(reply.body)
    choice = payload["choices"][0]
    assert payload["model"] == "served-name"
    assert payload["usage"]["total_tokens"] == 7
    assert choice["finish_reason"] == "tool_calls"
    assert choice["message"]["tool_calls"] == [
        {
            "id": "call_9",
            "type": "function",
            "function": {"name": "add", "arguments": '{"a": 1, "b": 2}'},
        }
    ]
    assert "model" not in json.loads(completion(model=None).body)
    assert "usage" not in json.loads(completion().body)


def test_연결을_쥔_채_두_번_부르면_연결_하나로_보내고_닫기_전에는_처리를_마친_연결이_없다() -> None:
    with FakeModelServer(Reply.text(200, "a"), Reply.text(200, "b")) as server:
        connection = http.client.HTTPConnection("127.0.0.1", server.port)
        _post(connection, CHAT_PATH, {})
        _post(connection, CHAT_PATH, {})
        assert (server.opened_connections, server.closed_connections) == (1, 0)
        assert len(server.requests) == 2
        connection.close()
        assert server.connections_settled(PATIENCE_SECONDS)
        assert (server.opened_connections, server.closed_connections) == (1, 1)


def test_연결을_닫고_다시_부르면_받은_연결과_처리를_마친_연결이_함께_는다() -> None:
    with FakeModelServer(Reply.text(200, "a"), Reply.text(200, "b"), Reply.text(200, "c")) as s:
        for _ in range(3):
            connection = http.client.HTTPConnection("127.0.0.1", s.port)
            _post(connection, CHAT_PATH, {})
            connection.close()
        settled = s.connections_settled(PATIENCE_SECONDS)
        assert settled, f"셈이 끝나지 않았다: {s.opened_connections}/{s.closed_connections}"
        assert (s.opened_connections, s.closed_connections) == (3, 3)


def test_서버는_응답마다_연결을_닫지_않고_HTTP_1_1로_답한다() -> None:
    with FakeModelServer(Reply.text(200, "a")) as server:
        connection = http.client.HTTPConnection("127.0.0.1", server.port)
        connection.request("POST", CHAT_PATH, body=b"{}")
        response = connection.getresponse()
        response.read()
        version, closing = response.version, response.will_close
        connection.close()
    assert (version, closing) == (11, False), f"연결 유지: 버전 {version}, 닫음 {closing}"


def test_기다릴_시간을_준_응답을_먼저_끊으면_처리를_마친_연결은_그_시간이_끝난_뒤에_는다() -> None:
    with FakeModelServer(Reply.text(200, "너무 늦다", delay_seconds=SLOW_SECONDS)) as server:
        connection = http.client.HTTPConnection("127.0.0.1", server.port, timeout=0.2)
        started = time.monotonic()
        with pytest.raises(TimeoutError):
            _post(connection, CHAT_PATH, {})
        connection.close()
        # 클라이언트는 끊었지만 서버는 아직 그 요청을 처리하는 중이다. 부하로 이 줄이 기다릴 시간이
        # 끝난 뒤에 돌 수 있으니, 아직 그 시간 안일 때만 처리를 마친 연결이 0임을 단언한다. 받은
        # 연결은 서버 스레드가 굶으면 아직 0일 수 있어 보지 않는다.
        counts_at_cut = (server.opened_connections, server.closed_connections)
        still_waiting = time.monotonic() - started < SLOW_SECONDS - 0.5
        assert counts_at_cut[1] == 0 or not still_waiting, f"끊은 직후 셈 {counts_at_cut}"
        assert server.connections_settled(PATIENCE_SECONDS)
        settled_after = time.monotonic() - started
        assert (server.opened_connections, server.closed_connections) == (1, 1)
        # 처리를 마친 것으로 세어진 시각은 기다릴 시간이 끝난 뒤다(시계의 오차를 0.1초 덮는다)
        assert settled_after >= SLOW_SECONDS - 0.1, f"셈이 끝난 시각 {settled_after:.2f}초"


def test_서버_둘은_받은_요청과_연결의_셈이_따로다() -> None:
    with (
        FakeModelServer(Reply.text(200, "a")) as used,
        FakeModelServer(Reply.text(200, "b")) as decoy,
    ):
        assert used.port != decoy.port
        connection = http.client.HTTPConnection("127.0.0.1", used.port)
        _post(connection, CHAT_PATH, {})
        connection.close()
        assert used.connections_settled(PATIENCE_SECONDS)
        assert len(used.requests) == 1
        assert decoy.requests == []
        assert (decoy.opened_connections, decoy.closed_connections) == (0, 0)


def test_핸들로_끈_뒤에는_그_포트에_붙으면_연결이_거부된다() -> None:
    server = FakeModelServer(Reply.text(200, "a"))
    server.start()
    port = server.port
    with socket.create_connection(("127.0.0.1", port), timeout=PATIENCE_SECONDS):
        pass
    server.stop()
    with pytest.raises(ConnectionRefusedError):
        socket.create_connection(("127.0.0.1", port), timeout=PATIENCE_SECONDS)


def test_뜨기_전이나_끈_뒤에_주소를_읽거나_이미_뜬_서버를_또_띄우면_알아듣게_실패한다() -> None:
    server = FakeModelServer()
    with pytest.raises(RuntimeError, match="아직 뜨지 않았다"):
        _ = server.base_url
    server.start()
    with pytest.raises(RuntimeError, match="이미 떠 있다"):
        server.start()
    server.stop()
    with pytest.raises(RuntimeError, match="아직 뜨지 않았다"):
        _ = server.port


def test_이미_끈_서버를_다시_꺼도_실패하지_않는다() -> None:
    server = FakeModelServer().start()
    server.stop()
    server.stop()


def test_주소는_모델_파일의_base_url로_쓰는_v1_경로까지다() -> None:
    with FakeModelServer() as server:
        assert server.base_url == f"http://127.0.0.1:{server.port}/v1"


def test_듣는_주소를_고르면_그_주소에서만_받는다() -> None:
    # 리눅스와 윈도는 127.0.0.0/8 전체가 루프백이라 둘째 주소를 따로 만들지 않고 가른다.
    with FakeModelServer(Reply.text(200, "a"), host="127.0.0.2") as server:
        assert server.base_url == f"http://127.0.0.2:{server.port}/v1"
        with pytest.raises(ConnectionRefusedError):
            socket.create_connection(("127.0.0.1", server.port), timeout=PATIENCE_SECONDS)
        connection = http.client.HTTPConnection("127.0.0.2", server.port)
        assert _post(connection, CHAT_PATH, {}) == (200, b"a")
        connection.close()


def test_모든_주소에서_듣는_서버의_base_url_은_루프백이다() -> None:
    with FakeModelServer(host="0.0.0.0") as server:
        assert server.base_url == f"http://127.0.0.1:{server.port}/v1"


def test_시험_안에서_띄운_서버는_목록_요청과_받은_요청_조회에도_대본을_쓴다() -> None:
    """`test_model_check.py` 가 목록 요청의 답(401, 500, 늦은 답)을 대본으로 주는 길이다."""
    with FakeModelServer(Reply.text(401, "첫째"), Reply.text(500, "둘째")) as server:
        connection = http.client.HTTPConnection("127.0.0.1", server.port)
        connection.request("GET", "/v1/models")
        first = connection.getresponse()
        first_body = first.read()
        connection.request("GET", RECEIVED_PATH)
        second = connection.getresponse()
        second_body = second.read()
        connection.close()
    assert (first.status, first_body.decode()) == (401, "첫째")
    assert (second.status, second_body.decode()) == (500, "둘째")


def _get(connection: http.client.HTTPConnection, path: str) -> tuple[int, bytes]:
    connection.request("GET", path)
    response = connection.getresponse()
    return response.status, response.read()


def test_혼자_띄운_서버는_대본대로_답하고_목록_요청은_따로_답하며_받은_요청을_내준다(
    tmp_path: Path,
) -> None:
    script = tmp_path / "script.json"
    script.write_text(
        json.dumps(
            {
                "models": ["local/gemma-4"],
                "replies": [
                    {"tool_calls": [{"name": "add", "arguments": '{"a": 1}'}]},
                    {"content": "가짜 모델의 답"},
                ],
            }
        ),
        encoding="utf-8",
    )
    command = [sys.executable, "-I", "-X", "utf8", str(FIXTURE), "--host", "127.0.0.2"]
    command += ["--port", "0", "--script", str(script)]
    process = subprocess.Popen(command, stdout=subprocess.PIPE, encoding="utf-8")
    try:
        assert process.stdout is not None
        line = LineReader(process.stdout).readline(PATIENCE_SECONDS * 3)
        assert line is not None, "서버가 뜨지 않았다"
        word, port = line.split()
        assert word == "listening"
        connection = http.client.HTTPConnection("127.0.0.2", int(port), timeout=PATIENCE_SECONDS)

        listed = _get(connection, "/v1/models")
        assert listed == (200, models_list_reply(["local/gemma-4"]).body)
        first = json.loads(_post(connection, CHAT_PATH, {"n": 1}, Authorization="Bearer k")[1])
        _get(connection, "/v1/models")
        second = json.loads(_post(connection, CHAT_PATH, {"n": 2})[1])
        status, received = _get(connection, RECEIVED_PATH)
        connection.close()
    finally:
        process.kill()
        process.wait(timeout=PATIENCE_SECONDS)

    call = first["choices"][0]["message"]["tool_calls"][0]["function"]
    assert call == {"name": "add", "arguments": '{"a": 1}'}
    assert first["choices"][0]["finish_reason"] == "tool_calls"
    assert second["choices"][0]["message"]["content"] == "가짜 모델의 답"
    assert status == 200
    rows = json.loads(received)
    assert [(row["method"], row["target"]) for row in rows] == [
        ("GET", "/v1/models"),
        ("POST", CHAT_PATH),
        ("GET", "/v1/models"),
        ("POST", CHAT_PATH),
    ]
    assert ["Authorization", "Bearer k"] in rows[1]["headers"]
    assert json.loads(rows[1]["body"]) == {"n": 1}


@pytest.mark.parametrize(
    ("entry", "expected"),
    [
        ({"content": "가짜 모델의 답"}, "가짜 모델의 답"),
        ({"tool_calls": [{"name": "add", "arguments": "{}"}]}, '"name": "add"'),
    ],
    ids=["글", "도구_호출"],
)
def test_대본의_답은_조각을_달라는_요청에_조각으로_답한다(
    entry: dict[str, object], expected: str
) -> None:
    """에이전트의 모델 호출은 조각을 달라고 한다. 대화 요약과 판정 모델은 한꺼번에 받는다."""
    with FakeModelServer(*script_replies([entry, entry])) as server:
        connection = http.client.HTTPConnection("127.0.0.1", server.port, timeout=PATIENCE_SECONDS)
        pieces = _post(connection, CHAT_PATH, {"stream": True})[1].decode()
        whole = _post(connection, CHAT_PATH, {})[1].decode()
        connection.close()
    assert pieces.startswith("data: ") and pieces.endswith("data: [DONE]\n\n")
    assert "chat.completion.chunk" in pieces and expected in pieces
    assert json.loads(whole)["object"] == "chat.completion"


def test_대본의_조각_답은_문이_열릴_때까지_첫_조각까지만_보낸다(tmp_path: Path) -> None:
    """브라우저 시험이 답이 반쯤 온 화면을 붙잡아 본다. 문은 파일 하나다."""
    door = tmp_path / "open"
    (reply,) = script_replies([{"pieces": ["첫째 ", "둘째"], "gate": str(door)}])
    with FakeModelServer(reply) as server:
        connection = http.client.HTTPConnection("127.0.0.1", server.port, timeout=PATIENCE_SECONDS)
        connection.request("POST", CHAT_PATH, body=json.dumps({"stream": True}))
        response = connection.getresponse()
        seen = b""
        while "첫째".encode() not in seen:
            chunk = response.read1()
            assert chunk, "문을 열기 전에 응답이 끝났다"
            seen += chunk
        assert "둘째".encode() not in seen

        # 조각마다 `chunked` 덩어리가 따로라 `read1` 이 첫 글에서 멈춘 것만으로는 서버가
        # 기다리는지 모른다. 나머지 읽기가 문이 닫힌 동안 끝나지 않아야 한다.
        rest: list[bytes] = []
        reader = threading.Thread(target=lambda: rest.append(response.read()), daemon=True)
        reader.start()
        reader.join(timeout=1)
        assert reader.is_alive(), "문을 열기 전에 나머지가 왔다"

        door.touch()
        reader.join(timeout=PATIENCE_SECONDS)
        seen += b"".join(rest)
        connection.close()

    assert "둘째".encode() in seen and seen.endswith(b"data: [DONE]\n\n")


def test_대본의_조각_답은_한꺼번에_받는_요청에는_이은_글로_답한다(tmp_path: Path) -> None:
    (reply,) = script_replies([{"pieces": ["첫째 ", "둘째"], "gate": str(tmp_path / "open")}])
    with FakeModelServer(reply) as server:
        connection = http.client.HTTPConnection("127.0.0.1", server.port, timeout=PATIENCE_SECONDS)
        whole = json.loads(_post(connection, CHAT_PATH, {})[1])
        connection.close()

    assert whole["choices"][0]["message"]["content"] == "첫째 둘째"


def test_대본의_조각은_모두_글이어야_한다(tmp_path: Path) -> None:
    with pytest.raises(ValueError, match="모르는 대본 칸"):
        script_replies([{"pieces": ["첫째", 2], "gate": str(tmp_path / "open")}])


def test_대본에_모르는_칸이_있으면_띄우지_않는다() -> None:
    with pytest.raises(ValueError, match="모르는 대본 칸"):
        script_replies([{"contents": "오타"}])


def test_대본의_상태_칸은_오류_답이_된다() -> None:
    (reply,) = script_replies([{"status": 429, "message": "느리게"}])
    assert reply.status == 429
    assert json.loads(reply.body)["error"]["message"] == "느리게"


def test_자식_프로세스에서도_그_주소로_요청이_닿는다() -> None:
    child = (
        "import http.client, sys\n"
        "host, port = sys.argv[1].split(':')\n"
        "connection = http.client.HTTPConnection(host, int(port), timeout=30)\n"
        "connection.request('POST', sys.argv[2], body=b'{\"from\": \"child\"}',\n"
        "                   headers={'Authorization': 'Bearer child-key'})\n"
        "response = connection.getresponse()\n"
        "sys.stdout.buffer.write(f'{response.status} '.encode() + response.read())\n"
    )
    with FakeModelServer(Reply.text(200, "자식에게")) as server:
        done = subprocess.run(
            [sys.executable, "-I", "-c", child, f"127.0.0.1:{server.port}", CHAT_PATH],
            capture_output=True,
            timeout=PATIENCE_SECONDS * 3,
            check=False,
        )
        assert _until(lambda: len(server.requests) == 1)
        received = server.requests[0]
    assert done.returncode == 0, done.stderr.decode()
    assert done.stdout.decode("utf-8") == "200 자식에게"
    assert received.json() == {"from": "child"}
    assert received.header("authorization") == ["Bearer child-key"]


def test_SSE_응답은_이벤트를_차례로_chunked_로_보낸다() -> None:
    with FakeModelServer(Reply.sse(b"data: 1\n\n", Pause(0.05), b"data: 2\n\n")) as server:
        connection = http.client.HTTPConnection("127.0.0.1", server.port)
        connection.request("POST", CHAT_PATH, body=b"{}")
        response = connection.getresponse()
        body = response.read()
        connection.close()

    assert response.getheader("Content-Type") == "text/event-stream; charset=utf-8"
    assert body == b"data: 1\n\ndata: 2\n\n"


@pytest.mark.parametrize(
    "reply", [Reply.sse(b"data: 1\n\n", Cut()), Reply.dropped()], ids=["조각_뒤에", "머리도_없이"]
)
def test_끊는_응답은_끝_표시_없이_연결을_닫는다(reply: Reply) -> None:
    with FakeModelServer(reply) as server:
        connection = http.client.HTTPConnection("127.0.0.1", server.port)
        connection.request("POST", CHAT_PATH, body=b"{}")
        with pytest.raises((http.client.IncompleteRead, http.client.RemoteDisconnected)):
            connection.getresponse().read()
        connection.close()


def test_쉬는_SSE_응답은_클라이언트가_닫아야_처리를_마친_것으로_센다() -> None:
    """끊김을 잘못 알아채면 취소하면 연결을 닫는지 보는 시험이 늘 초록이 된다."""
    with FakeModelServer(Reply.sse(b"data: 1\n\n", Pause(PATIENCE_SECONDS * 2))) as server:
        connection = http.client.HTTPConnection("127.0.0.1", server.port)
        connection.request("POST", CHAT_PATH, body=b"{}")
        response = connection.getresponse()
        assert response.read(len(b"data: 1\n\n")) == b"data: 1\n\n"
        time.sleep(0.3)
        assert server.closed_connections == 0

        response.close()
        connection.close()

        assert server.connections_settled(PATIENCE_SECONDS)
