"""가짜 모델 서버. 실제 모델 서버 없이 Chat Completions를 흉내 내는 시험 픽스처다.

`with FakeModelServer(응답, 응답, ...) as server:`로 쓴다. 서버는 시험 프로세스 안의 스레드로
루프백(127.0.0.1)의 빈 포트에 뜨고(`host`, `port` 로 고를 수 있다), 띄운 쪽이 쥔 핸들(`stop()`이나
`with`를 나가는 것)로 끈다. 혼자 띄운 서버(아래)는 띄운 쪽이 프로세스를 끝내 끈다.
끄면 듣는 소켓만 닫혀 새 연결은 거부되지만, 클라이언트가 쥐고 있는 쉬는 연결은 그 클라이언트가
닫을 때까지 계속 답한다. 그래서 연결을 쥔 클라이언트가 있는 채로 서버가 죽는 사례는 이 픽스처로
재현되지 않는다. 같은 프로세스의 시험도, 시험이 자식 프로세스로 띄운 CLI도 `server.base_url`로
붙는다. 한 시험에서 서버 둘 이상을 함께 띄울 수 있고, 받은 요청과 연결의 셈은 서버마다 따로다.

- 받은 요청은 메서드, 경로, 헤더, 본문을 받은 차례로 `requests`에 적는다. 요청은 응답을 짓기 전에
  적히므로, 응답 함수가 돌 때 `requests`에는 그 요청이 이미 들어 있다.
- 응답은 시험이 차례로 정한다. 엔트리는 `Reply`(상태 코드와 본문. 본문은 JSON이거나 JSON이 아닌 날
  글자)이거나 받은 요청을 보고 `Reply`를 짓는 함수다. 함수는 요청을 받은 그 자리에서 돈다(서버
  스레드). `Reply.delay_seconds`는 답하기 전에 기다릴 시간이다. 정한 응답이 바닥난 뒤의 요청에는
  404와 오류 본문으로 답하고 그 요청도 적는다.
- 서버는 HTTP/1.1로 답하고 연결을 닫을지는 클라이언트가 정한다. 서버가 응답마다 연결을 닫으면 연결의
  셈이 어느 클라이언트에서나 "모두 닫혔다"가 되어 수명 사례가 퇴행을 가르지 못한다. 그래서 서버는
  쉬는 연결을 스스로 닫지 않는다.
- `opened_connections`는 서버가 받은 연결이고 `closed_connections`는 처리를 마친 연결이다. 뒤의 것은
  클라이언트가 연결을 닫아 서버가 다음 요청 줄을 읽다 끝(EOF)을 만나면 하나 는다. 답하기 전에 기다릴
  시간을 준 응답의 연결은 클라이언트가 그 전에 끊어도 그 시간이 끝난 뒤에야 처리를 마친 것으로
  세어진다. 서버가 그 시간 동안 그 요청을 처리하고 있기 때문이다. 그래서 기한에 끊기는 사례는 연결의
  셈을 단언하기 전에 그 시간보다 더 기다려야 한다. 셈은 `connections_settled(within)`로 기한까지
  거듭 견준다.

흉내 내는 것은 Chat Completions, Anthropic의 Messages, 접속 확인이 묻는 모델 조회 둘이다. SSE
응답(`Reply.sse`)은 걸음의 열이다. 바이트는 `chunked` 조각 하나로 보내고, `Pause`는
쉬며(클라이언트가 먼저 끊으면 그 자리에서 끝낸다), `Gate`는 그 파일이 생길 때까지 기다리고,
`Cut`은 끝 표시 없이 연결을 닫는다.
`Reply.dropped()`는 응답의 머리도 보내지 않고 연결을 닫는다. SSE 이벤트는 `completion_chunks`와
`anthropic_events`가 짓는다. 모델 조회 둘은 Anthropic의 그 모델 하나를 묻는 요청
`GET /v1/models/<id>`(`anthropic_model_reply`, `anthropic_error_reply`)와 모델 서버의 목록을 묻는
요청 `GET <base_url>/models` (`models_list_reply`)다. 시험 안에서 띄운 서버는 경로로 가르지
않고 시험이 정한 응답을 차례로 돌려주므로 어느 요청에 무엇을 돌려줄지는 시험이 고른다.
로깅 모듈을 쓰지 않아 어댑터 시험이 모으는 로그 레코드에 서버의 줄이 섞이지 않는다.

**혼자 뜨는 실행 진입점.** 파이썬이 아닌 시험(통합 배포 시험)과 사람이 컨테이너에서 닿는 서버를
띄울 때 쓴다.

    uv run python tests/adapters/fake_model_server.py --host 0.0.0.0 --port 18099 --script <파일>

`<파일>` 은 JSON `{"models": ["이름"], "replies": [답, ...]}` 이다. 답 하나는 `{"content": "글"}`,
`{"tool_calls": [{"name": "...", "arguments": "JSON 글"}]}`, `{"status": 500, "message": "..."}`
`{"pieces": ["글", "글"], "gate": "<파일 경로>"}` 가운데 하나다. 대본의 답은 요청이 조각을 달라고
하면(`"stream": true`) 조각으로, 아니면 한꺼번에 보낸다. `pieces` 의 답은 첫 글까지 보낸 뒤 `gate`
의 파일이 생길 때까지 기다린다. 브라우저 시험이 답이 반쯤 온 화면을 붙잡아 보는 길이다.
뜨면 표준 출력에 `listening <포트>` 한 줄을 낸다. 이 길에서만 둘이 다르다.
- 모델 목록을 묻는 요청(`GET …/models`)은 대본을 쓰지 않고 `models` 로 답한다. 관리 화면이 접속을
  확인하며 언제 보낼지 모르는 요청이다(ADR 0067). 그 요청도 받은 요청에는 적힌다.
- `GET /_fake/requests` 는 지금까지 받은 요청을 `[{"method", "target", "headers", "body"}]` 로 낸다.
  이 조회는 받은 요청에 적지 않는다. 키가 든 머리까지 그대로 내므로 시험의 값만 넣는다.
"""

from __future__ import annotations

import argparse
import json
import select
import socket
import threading
import time
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, replace
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from types import TracebackType
from typing import Self, TypeGuard

CHAT_PATH = "/v1/chat/completions"
# 문이 열리기를 기다리는 가장 긴 시간. 문을 여는 시험이 죽어도 연결이 남지 않는다.
GATE_SECONDS = 120.0
# 혼자 뜨는 서버가 받은 요청을 내주는 경로.
RECEIVED_PATH = "/_fake/requests"


def _is_object(value: object) -> TypeGuard[dict[str, object]]:
    return isinstance(value, dict)


def _is_list(value: object) -> TypeGuard[list[object]]:
    return isinstance(value, list)


@dataclass(frozen=True)
class Received:
    """서버가 받은 요청 하나. `target`은 요청 줄의 글자 그대로이고 `path`는 쿼리를 뺀 것이다."""

    method: str
    target: str
    headers: tuple[tuple[str, str], ...]
    body: bytes

    @property
    def path(self) -> str:
        return self.target.split("?", 1)[0]

    def header(self, name: str) -> list[str]:
        """그 이름(대소문자 무시)으로 받은 헤더 값 전부."""
        return [value for key, value in self.headers if key.lower() == name.lower()]

    def json(self) -> dict[str, object] | None:
        """본문이 JSON 객체이면 그것, 아니면 None."""
        try:
            parsed: object = json.loads(self.body)
        except ValueError:
            return None
        return parsed if _is_object(parsed) else None


@dataclass(frozen=True)
class Pause:
    """SSE 응답 도중의 기다림."""

    seconds: float


@dataclass(frozen=True)
class Cut:
    """SSE 응답을 끝 표시 없이 닫는다."""


@dataclass(frozen=True)
class Gate:
    """SSE 응답 도중에 `path` 파일이 생기기를 기다린다."""

    path: Path


type Step = bytes | Pause | Gate | Cut


@dataclass(frozen=True)
class Reply:
    """서버가 돌려줄 응답 하나. `delay_seconds`는 답하기 전에 기다릴 시간이다. `drip_seconds`는
    머리를 보낸 뒤 본문을 잘게 나눠 그 시간에 걸쳐 흘리는 것이다. 읽기 한 번의 간격은 짧아
    라이브러리의 단계별 시간 제한에 걸리지 않고 총 시간만 길어진다."""

    status: int
    body: bytes
    content_type: str = "application/json"
    delay_seconds: float = 0.0
    drip_seconds: float = 0.0
    steps: tuple[Step, ...] | None = None
    head: bool = True
    # 조각을 달라는 요청에 대신 보낼 응답. 없으면 요청을 보지 않고 이 응답을 보낸다.
    streamed: Reply | None = None

    @classmethod
    def sse(cls, *steps: Step) -> Reply:
        """200 `text/event-stream` 응답. `Cut` 이 없으면 끝까지 보내고 닫는다."""
        return cls(200, b"", content_type="text/event-stream; charset=utf-8", steps=steps)

    @classmethod
    def dropped(cls) -> Reply:
        """응답의 머리도 보내지 않고 연결을 닫는다."""
        return cls(0, b"", head=False)

    @classmethod
    def json(cls, status: int, payload: object, *, delay_seconds: float = 0.0) -> Reply:
        return cls(status, json.dumps(payload).encode(), delay_seconds=delay_seconds)

    @classmethod
    def text(
        cls,
        status: int,
        text: str,
        *,
        content_type: str = "text/plain; charset=utf-8",
        delay_seconds: float = 0.0,
    ) -> Reply:
        """JSON이 아닌 날 글자 본문."""
        return cls(status, text.encode(), content_type=content_type, delay_seconds=delay_seconds)


type Responder = Callable[[Received], Reply]


def completion(
    *,
    content: str | None = "pong",
    tool_calls: Sequence[Mapping[str, object]] | None = None,
    model: str | None = "served-model-name",
    usage: Mapping[str, object] | None = None,
    finish_reason: str = "stop",
    delay_seconds: float = 0.0,
) -> Reply:
    """Chat Completions의 정상 응답. `model`이나 `usage`를 None으로 두면 그 칸이 응답에서 빠진다."""
    message: dict[str, object] = {"role": "assistant", "content": content}
    if tool_calls is not None:
        message["tool_calls"] = list(tool_calls)
    payload: dict[str, object] = {
        "id": "chatcmpl-fake",
        "object": "chat.completion",
        "created": 1,
        "choices": [{"index": 0, "message": message, "finish_reason": finish_reason}],
    }
    if model is not None:
        payload["model"] = model
    if usage is not None:
        payload["usage"] = dict(usage)
    return Reply.json(200, payload, delay_seconds=delay_seconds)


def tool_call(name: str, arguments: str, call_id: str = "call_1") -> dict[str, object]:
    """`completion(tool_calls=[...])`에 넣는 도구 호출. `arguments`는 JSON 글자 그대로이고 깨진
    글자도 된다."""
    return {"id": call_id, "type": "function", "function": {"name": name, "arguments": arguments}}


def error_reply(status: int, message: str, *, delay_seconds: float = 0.0) -> Reply:
    """OpenAI 꼴의 오류 본문(`{"error": {"message": ...}}`)."""
    body = {"error": {"message": message, "type": "fake_error", "param": None, "code": None}}
    return Reply.json(status, body, delay_seconds=delay_seconds)


def anthropic_model_reply(model_id: str, *, delay_seconds: float = 0.0) -> Reply:
    """Anthropic의 모델 하나를 묻는 요청(`GET /v1/models/<id>`)의 200 응답. 돌려주는 id는 시험이
    정한다. 물은 id와 달라도 된다(날짜를 뗀 이름을 물으면 날짜 붙은 id가 돌아온다)."""
    payload = {
        "id": model_id,
        "type": "model",
        "display_name": "가짜 모델",
        "created_at": "2025-01-01T00:00:00Z",
    }
    return Reply.json(200, payload, delay_seconds=delay_seconds)


def anthropic_error_reply(
    status: int, message: str, *, kind: str = "api_error", delay_seconds: float = 0.0
) -> Reply:
    """Anthropic 꼴의 오류 본문(`{"type": "error", "error": {"type": ..., "message": ...}}`)."""
    body = {"type": "error", "error": {"type": kind, "message": message}}
    return Reply.json(status, body, delay_seconds=delay_seconds)


def models_list_reply(
    ids: Sequence[str], *, has_more: bool = False, delay_seconds: float = 0.0
) -> Reply:
    """모델 서버의 목록(`GET <base_url>/models`)의 200 응답. `has_more`는 다음 쪽이 있다는 표시."""
    payload: dict[str, object] = {
        "object": "list",
        "data": [
            {"id": model_id, "object": "model", "created": 1, "owned_by": "fake"}
            for model_id in ids
        ],
        "has_more": has_more,
    }
    return Reply.json(200, payload, delay_seconds=delay_seconds)


def sse_event(payload: Mapping[str, object], *, event: str | None = None) -> bytes:
    """SSE 이벤트 하나. `event` 는 Anthropic 처럼 이름을 붙이는 꼴이다."""
    head = "" if event is None else f"event: {event}\n"
    return f"{head}data: {json.dumps(payload, ensure_ascii=False)}\n\n".encode()


SSE_DONE = b"data: [DONE]\n\n"


def chat_chunk(
    delta: Mapping[str, object] | None,
    *,
    finish_reason: str | None = None,
    usage: Mapping[str, object] | None = None,
) -> bytes:
    """Chat Completions 의 조각 하나. `delta` 가 None 이면 `choices` 가 빈 사용량 조각이다."""
    choice = {"index": 0, "delta": dict(delta or {}), "finish_reason": finish_reason}
    payload: dict[str, object] = {
        "id": "chatcmpl-fake",
        "object": "chat.completion.chunk",
        "created": 1,
        "model": "served-model-name",
        "choices": [] if delta is None else [choice],
    }
    if usage is not None:
        payload["usage"] = dict(usage)
    return sse_event(payload)


def completion_chunks(
    *,
    content: Sequence[str] = ("po", "ng"),
    tool_calls: Sequence[tuple[str, str]] = (),
    usage: Mapping[str, object] | None = None,
    finish_reason: str = "stop",
) -> list[bytes]:
    """`completion()` 과 같은 답을 조각으로 나눈 것. 도구 호출은 (이름, 인자의 날 글자)이고 인자는
    둘로 나눈다. `usage` 는 끝에 `choices` 가 빈 조각 하나로 싣는다."""
    events = [chat_chunk({"role": "assistant", "content": ""})]
    events.extend(chat_chunk({"content": piece}) for piece in content)
    for index, (name, arguments) in enumerate(tool_calls):
        opening = {
            "index": index,
            "id": f"call_{index + 1}",
            "type": "function",
            "function": {"name": name, "arguments": ""},
        }
        events.append(chat_chunk({"tool_calls": [opening]}))
        half = len(arguments) // 2
        events.extend(
            chat_chunk({"tool_calls": [{"index": index, "function": {"arguments": piece}}]})
            for piece in (arguments[:half], arguments[half:])
        )
    events.append(chat_chunk({}, finish_reason=finish_reason))
    if usage is not None:
        events.append(chat_chunk(None, usage=usage))
    events.append(SSE_DONE)
    return events


def anthropic_message(
    *,
    text: str,
    tool_use: tuple[str, Mapping[str, object]] | None = None,
    stop_reason: str = "end_turn",
) -> Reply:
    """Anthropic Messages 의 200 응답. 도구 호출은 (이름, 인자)이다."""
    content: list[dict[str, object]] = [{"type": "text", "text": text}]
    if tool_use is not None:
        name, args = tool_use
        content.append({"type": "tool_use", "id": "toolu_1", "name": name, "input": dict(args)})
    payload = {
        "id": "msg_fake",
        "type": "message",
        "role": "assistant",
        "model": "served-claude-name",
        "content": content,
        "stop_reason": stop_reason,
        "stop_sequence": None,
        "usage": {"input_tokens": 11, "output_tokens": 7},
    }
    return Reply.json(200, payload)


def _anthropic_block(
    index: int, opening: Mapping[str, object], deltas: Sequence[Mapping[str, object]]
) -> list[bytes]:
    start = {"type": "content_block_start", "index": index, "content_block": dict(opening)}
    events = [sse_event(start, event="content_block_start")]
    events.extend(
        sse_event(
            {"type": "content_block_delta", "index": index, "delta": dict(delta)},
            event="content_block_delta",
        )
        for delta in deltas
    )
    stop = {"type": "content_block_stop", "index": index}
    events.append(sse_event(stop, event="content_block_stop"))
    return events


def anthropic_events(
    *,
    text: Sequence[str],
    tool_use: tuple[str, Mapping[str, object]] | None = None,
    stop_reason: str = "end_turn",
) -> list[bytes]:
    """`anthropic_message` 와 같은 답의 SSE 이벤트."""
    start: dict[str, object] = {
        "id": "msg_fake",
        "type": "message",
        "role": "assistant",
        "model": "served-claude-name",
        "content": [],
        "stop_reason": None,
        "stop_sequence": None,
        "usage": {"input_tokens": 11, "output_tokens": 1},
    }
    events = [sse_event({"type": "message_start", "message": start}, event="message_start")]
    events += _anthropic_block(
        0, {"type": "text", "text": ""}, [{"type": "text_delta", "text": p} for p in text]
    )
    if tool_use is not None:
        name, args = tool_use
        raw = json.dumps(dict(args))
        half = len(raw) // 2
        events += _anthropic_block(
            1,
            {"type": "tool_use", "id": "toolu_1", "name": name, "input": {}},
            [{"type": "input_json_delta", "partial_json": p} for p in (raw[:half], raw[half:])],
        )
    delta = {
        "type": "message_delta",
        "delta": {"stop_reason": stop_reason, "stop_sequence": None},
        # 입력 토큰은 라이브러리가 여기서만 읽는다. 실제 API 도 싣는다(실제 호출 시험이 조금씩
        # 받고도 입력 토큰이 0 보다 크다).
        "usage": {"input_tokens": 11, "output_tokens": 7},
    }
    events.append(sse_event(delta, event="message_delta"))
    events.append(sse_event({"type": "message_stop"}, event="message_stop"))
    return events


def anthropic_error_event(message: str) -> bytes:
    """스트림 도중에 오는 오류 이벤트."""
    error = {"type": "overloaded_error", "message": message}
    return sse_event({"type": "error", "error": error}, event="error")


def _client_left(connection: socket.socket, seconds: float) -> bool:
    """`seconds` 동안 기다리며 클라이언트가 연결을 닫았는지 본다. 닫았으면 그 자리에서 참."""
    readable, _, _ = select.select([connection], [], [], seconds)
    if not readable:
        return False
    try:
        return connection.recv(1, socket.MSG_PEEK) == b""
    except OSError:
        return True


def _wait_for_gate(connection: socket.socket, gate: Path) -> bool:
    """`gate` 파일이 생기기를 기다린다. 그 전에 클라이언트가 끊었거나 너무 오래 닫혀 있으면 거짓."""
    end = time.monotonic() + GATE_SECONDS
    while not gate.exists():
        if time.monotonic() >= end or _client_left(connection, 0.05):
            return False
    return True


def _gated(pieces: Sequence[str], gate: Path) -> Reply:
    """첫 조각까지 보낸 뒤 문에서 기다리는 답. 조각을 달라지 않는 요청에는 이은 글을 보낸다."""
    events = completion_chunks(content=pieces)
    # 머리의 역할 조각 하나와 첫 글 조각 뒤에 문을 둔다.
    streamed = Reply.sse(*events[:2], Gate(gate), *events[2:])
    return replace(completion(content="".join(pieces)), streamed=streamed)


def _is_texts(value: object) -> TypeGuard[list[str]]:
    return _is_list(value) and all(isinstance(item, str) for item in value)


def script_replies(entries: Sequence[Mapping[str, object]]) -> list[Reply]:
    """대본 파일의 `replies` 를 응답으로 짓는다. 모르는 칸은 오타라 띄우기 전에 거절한다."""
    replies: list[Reply] = []
    for entry in entries:
        content = entry.get("content")
        calls = entry.get("tool_calls")
        status = entry.get("status")
        pieces, gate = entry.get("pieces"), entry.get("gate")
        if set(entry) == {"content"} and isinstance(content, str):
            pieces = Reply.sse(*completion_chunks(content=[content]))
            replies.append(replace(completion(content=content), streamed=pieces))
        elif set(entry) == {"pieces", "gate"} and _is_texts(pieces) and isinstance(gate, str):
            replies.append(_gated(pieces, Path(gate)))
        elif set(entry) == {"tool_calls"} and _is_list(calls):
            named = [_script_call(call) for call in calls]
            whole = completion(
                content=None,
                tool_calls=[
                    tool_call(name, arguments, call_id=f"call_{index + 1}")
                    for index, (name, arguments) in enumerate(named)
                ],
                finish_reason="tool_calls",
            )
            pieces = Reply.sse(
                *completion_chunks(content=(), tool_calls=named, finish_reason="tool_calls")
            )
            replies.append(replace(whole, streamed=pieces))
        elif set(entry) == {"status", "message"} and isinstance(status, int):
            replies.append(error_reply(status, str(entry["message"])))
        else:
            raise ValueError(f"모르는 대본 칸이다: {sorted(entry)}")
    return replies


def _script_call(call: object) -> tuple[str, str]:
    """대본의 도구 호출 하나를 (이름, 인자의 날 글자)로 읽는다."""
    if not _is_object(call) or set(call) != {"name", "arguments"}:
        raise ValueError("모르는 대본 칸이다: tool_calls 는 name 과 arguments 를 가진다")
    return str(call["name"]), str(call["arguments"])


def _as_row(request: Received) -> dict[str, object]:
    return {
        "method": request.method,
        "target": request.target,
        "headers": [list(header) for header in request.headers],
        "body": request.body.decode("utf-8", "replace"),
    }


class FakeModelServer:
    """뜬 가짜 모델 서버 하나. `with`로 쓰거나 `start()`와 `stop()`을 직접 부른다.

    `standalone_models` 를 주면 혼자 뜨는 서버의 동작(목록 요청과 받은 요청 조회를 대본 밖에서
    답하고, 목록은 그 이름들이다)이다.
    """

    def __init__(
        self,
        *script: Reply | Responder,
        host: str = "127.0.0.1",
        port: int = 0,
        standalone_models: Sequence[str] | None = None,
    ) -> None:
        self._script = list(script)
        self._host = host
        self._bind_port = port
        self._standalone_models = None if standalone_models is None else list(standalone_models)
        self._requests: list[Received] = []
        self._opened = 0
        self._closed = 0
        self._lock = threading.Lock()
        self._httpd: ThreadingHTTPServer | None = None

    @property
    def requests(self) -> list[Received]:
        """받은 요청을 받은 차례로(그 시점의 사본)."""
        with self._lock:
            return list(self._requests)

    @property
    def opened_connections(self) -> int:
        with self._lock:
            return self._opened

    @property
    def closed_connections(self) -> int:
        with self._lock:
            return self._closed

    def connections_settled(self, within: float) -> bool:
        """받은 연결이 하나 이상이고 모두 처리를 마칠 때까지 기한(초)까지 거듭 견준다. 마쳤으면
        True."""
        end = time.monotonic() + within
        while True:
            with self._lock:
                if self._opened > 0 and self._opened == self._closed:
                    return True
            if time.monotonic() >= end:
                return False
            time.sleep(0.02)

    @property
    def port(self) -> int:
        if self._httpd is None:
            raise RuntimeError("서버가 아직 뜨지 않았다")
        return self._httpd.server_address[1]

    @property
    def base_url(self) -> str:
        """모델 파일의 `base_url`로 쓰는 주소(경로 `/v1`까지)."""
        return f"{self.root_url}/v1"

    @property
    def root_url(self) -> str:
        """Anthropic 클라이언트의 주소 칸에 쓰는 뿌리(경로 없음). SDK가 `/v1/...`을 덧붙인다."""
        # 모든 주소에서 듣는 서버에는 이 기계의 루프백으로 붙는다.
        host = "127.0.0.1" if self._host == "0.0.0.0" else self._host
        return f"http://{host}:{self.port}"

    def _connection_opened(self) -> None:
        with self._lock:
            self._opened += 1

    def _connection_closed(self) -> None:
        with self._lock:
            self._closed += 1

    def _take(self, request: Received) -> Reply:
        listed = self._standalone_models if request.method == "GET" else None
        if listed is not None and request.path == RECEIVED_PATH:
            return Reply.json(200, [_as_row(received) for received in self.requests])
        with self._lock:
            self._requests.append(request)
            if listed is not None and request.path.endswith("/models"):
                return models_list_reply(listed)
            entry = self._script.pop(0) if self._script else None
        if entry is None:
            return error_reply(404, f"시험이 정한 응답이 없다: {request.method} {request.target}")
        # 함수는 잠금 밖에서 돈다. 함수가 requests를 읽어도 막히지 않는다.
        reply = entry if isinstance(entry, Reply) else entry(request)
        asked = request.json() if reply.streamed is not None else None
        if reply.streamed is not None and asked is not None and asked.get("stream") is True:
            return reply.streamed
        return reply

    def start(self) -> Self:
        if self._httpd is not None:
            raise RuntimeError("서버가 이미 떠 있다")
        owner = self

        class Handler(BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def _serve(self) -> None:
                length = int(self.headers.get("Content-Length") or 0)
                request = Received(
                    method=self.command,
                    target=self.path,
                    headers=tuple(self.headers.items()),
                    body=self.rfile.read(length) if length else b"",
                )
                reply = owner._take(request)
                if reply.delay_seconds > 0:
                    time.sleep(reply.delay_seconds)
                try:
                    self._send(reply)
                except OSError:  # 클라이언트가 답을 기다리지 않고 먼저 끊었다
                    self.close_connection = True

            def _stream(self, reply: Reply, steps: tuple[Step, ...]) -> None:
                self.send_response(reply.status)
                self.send_header("Content-Type", reply.content_type)
                self.send_header("Transfer-Encoding", "chunked")
                self.end_headers()
                self.wfile.flush()
                for step in steps:
                    left = isinstance(step, Pause) and _client_left(self.connection, step.seconds)
                    if isinstance(step, Gate):
                        left = not _wait_for_gate(self.connection, step.path)
                    if isinstance(step, Cut) or left:
                        self.close_connection = True
                        return
                    if isinstance(step, bytes):
                        self.wfile.write(f"{len(step):x}\r\n".encode() + step + b"\r\n")
                        self.wfile.flush()
                self.wfile.write(b"0\r\n\r\n")

            def _send(self, reply: Reply) -> None:
                if not reply.head:
                    self.close_connection = True
                    return
                if reply.steps is not None:
                    self._stream(reply, reply.steps)
                    return
                self.send_response(reply.status)
                self.send_header("Content-Type", reply.content_type)
                self.send_header("Content-Length", str(len(reply.body)))
                self.end_headers()
                if reply.drip_seconds <= 0:
                    self.wfile.write(reply.body)
                    return
                self.wfile.flush()
                chunks = [reply.body[i : i + 4] for i in range(0, len(reply.body), 4)]
                for chunk in chunks:
                    time.sleep(reply.drip_seconds / len(chunks))
                    self.wfile.write(chunk)
                    self.wfile.flush()

            do_GET = _serve
            do_POST = _serve

            def setup(self) -> None:
                super().setup()
                owner._connection_opened()

            def handle(self) -> None:
                try:
                    super().handle()
                except OSError:  # 클라이언트가 연결을 끊어 읽기가 실패했다. 처리를 마친 연결이다
                    pass

            def finish(self) -> None:
                try:
                    super().finish()
                except OSError:  # 끊긴 소켓에 남은 쓰기를 비우다 실패했다
                    pass
                finally:
                    owner._connection_closed()

            def log_message(self, format: str, *args: object) -> None:
                """서버의 접근 로그를 stderr에 찍지 않는다."""

        httpd = ThreadingHTTPServer((self._host, self._bind_port), Handler)
        httpd.daemon_threads = True
        # 끌 때 `shutdown()`이 폴링 간격만큼 기다리므로 기본 0.5초보다 짧게 둔다
        threading.Thread(
            target=httpd.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True
        ).start()
        self._httpd = httpd
        return self

    def stop(self) -> None:
        """듣는 소켓을 닫는다. 이미 껐으면 아무것도 하지 않는다. 끈 뒤에는 그 포트가 닫힌다."""
        httpd, self._httpd = self._httpd, None
        if httpd is not None:
            httpd.shutdown()
            httpd.server_close()

    def __enter__(self) -> Self:
        return self.start()

    def __exit__(
        self,
        kind: type[BaseException] | None,
        value: BaseException | None,
        traceback: TracebackType | None,
    ) -> None:
        self.stop()


def main(argv: Sequence[str] | None = None) -> None:
    """혼자 뜨는 실행 진입점. 끄는 것은 띄운 쪽이 프로세스를 끝내는 것이다."""
    parser = argparse.ArgumentParser(description="가짜 모델 서버를 혼자 띄운다")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=0)
    parser.add_argument("--script", type=Path, required=True)
    options = parser.parse_args(argv)
    parsed: object = json.loads(options.script.read_text(encoding="utf-8"))
    if not _is_object(parsed) or set(parsed) != {"models", "replies"}:
        parser.error('대본 파일은 {"models": [...], "replies": [...]} 꼴이다')
    models, entries = parsed["models"], parsed["replies"]
    if not _is_list(models) or not _is_list(entries):
        parser.error("models 와 replies 는 목록이다")
    replies = script_replies([entry for entry in entries if _is_object(entry)])
    if len(replies) != len(entries):
        parser.error("replies 의 항목은 객체다")
    server = FakeModelServer(
        *replies,
        host=options.host,
        port=options.port,
        standalone_models=[str(name) for name in models],
    )
    with server:
        print(f"listening {server.port}", flush=True)
        try:
            threading.Event().wait()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
