"""스트리밍(SSE)까지 흉내 내는 가짜 모델 서버(프로브용, 측정이 아니다).

`with FakeSse(응답을 고르는 함수) as server:` 로 쓴다. 서버는 자기 스레드의 이벤트 루프에서
루프백의 빈 포트에 뜬다. 클라이언트의 루프와 따로 돌아, 클라이언트가 멈추거나 취소돼도 서버가 본
시각이 밀리지 않는다.

- 응답(`Answer`)은 보낼 걸음의 열이다. `Send`(바이트를 한 번에 보내고 비운다), `Pause`(쉰다. 쉬는
  동안 클라이언트가 끊었는지 함께 본다), `Cut`(끝 표시 없이 FIN), `Reset`(RST).
- `head=False` 면 상태 줄과 헤더를 보내지 않고 걸음부터 밟는다(머리도 없이 끊는 서버).
- 본문의 끝을 알리는 방식(`framing`)은 셋이다. `chunked`(끝에 `0` 조각), `length`(Content-Length),
  `close`(길이를 알리지 않고 연결을 닫아 끝을 알린다. HTTP/1.0 식 서버가 이렇다).
- 받은 요청마다 `Seen` 하나를 적는다. 본문, `Send` 마다 보낸 시각, 끝까지 보냈는지, 클라이언트가
  먼저 끊은 시각. 시각은 모두 `time.monotonic()` 이라 같은 프로세스의 클라이언트 쪽 시각과 바로
  견준다.

SSE 의 모양은 Anthropic Messages 와 OpenAI Chat Completions 의 공개 문서를 따라 지었다. 실제
서버의 기록을 옮긴 것이 아니다.
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import socket
import struct
import threading
import time
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Literal, Self

type Json = Mapping[str, object]


@dataclass(frozen=True)
class Send:
    data: bytes


@dataclass(frozen=True)
class Pause:
    seconds: float


@dataclass(frozen=True)
class Cut:
    """끝 표시 없이 연결을 닫는다(FIN)."""


@dataclass(frozen=True)
class Reset:
    """연결을 끊는다(RST)."""


type Step = Send | Pause | Cut | Reset


@dataclass(frozen=True)
class Answer:
    steps: tuple[Step, ...]
    status: int = 200
    content_type: str = "text/event-stream; charset=utf-8"
    framing: Literal["chunked", "length", "close"] = "chunked"
    headers: tuple[tuple[str, str], ...] = ()
    head_delay: float = 0.0
    head: bool = True


@dataclass
class Seen:
    method: str
    path: str
    headers: tuple[tuple[str, str], ...]
    raw: bytes
    arrived_at: float
    sent_at: list[float] = field(default_factory=list[float])
    finished: bool = False
    client_gone_at: float | None = None

    @property
    def body(self) -> dict[str, object]:
        parsed = json.loads(self.raw) if self.raw else {}
        assert isinstance(parsed, dict)
        return parsed

    @property
    def streams(self) -> bool:
        return self.body.get("stream") is True

    def header(self, name: str) -> str | None:
        for key, value in self.headers:
            if key.lower() == name.lower():
                return value
        return None


type Responder = Callable[[Seen, int], Answer]


class FakeSse:
    def __init__(self, respond: Responder) -> None:
        self._respond = respond
        self.seen: list[Seen] = []
        self.connections = 0
        self._ready = threading.Event()
        self._loop: asyncio.AbstractEventLoop | None = None
        self._stop: asyncio.Event | None = None
        self._thread: threading.Thread | None = None
        self.port = 0

    @property
    def root_url(self) -> str:
        return f"http://127.0.0.1:{self.port}"

    @property
    def v1_url(self) -> str:
        return f"{self.root_url}/v1"

    def __enter__(self) -> Self:
        self._thread = threading.Thread(target=lambda: asyncio.run(self._serve()), daemon=True)
        self._thread.start()
        if not self._ready.wait(5):
            raise RuntimeError("가짜 서버가 뜨지 않았다")
        return self

    def __exit__(self, *_: object) -> None:
        if self._loop is not None and self._stop is not None:
            self._loop.call_soon_threadsafe(self._stop.set)
        if self._thread is not None:
            self._thread.join(5)

    async def _serve(self) -> None:
        self._loop = asyncio.get_running_loop()
        self._stop = asyncio.Event()
        tasks: set[asyncio.Task[None]] = set()

        def accept(reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
            task = asyncio.create_task(self._connection(reader, writer))
            tasks.add(task)
            task.add_done_callback(tasks.discard)

        server = await asyncio.start_server(accept, "127.0.0.1", 0)
        self.port = server.sockets[0].getsockname()[1]
        self._ready.set()
        await self._stop.wait()
        server.close()
        for task in list(tasks):
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)

    async def _connection(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        self.connections += 1
        prefix: bytes | None = b""
        try:
            while prefix is not None:
                prefix = await self._exchange(reader, writer, prefix)
        except (ConnectionError, asyncio.IncompleteReadError):
            return
        finally:
            writer.close()
            with contextlib.suppress(Exception):
                await writer.wait_closed()

    async def _exchange(
        self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter, prefix: bytes
    ) -> bytes | None:
        """요청 하나를 받아 답한다. 연결을 이어 쓰면 먼저 읽힌 다음 요청의 바이트를, 닫으면 없음을
        돌려준다."""
        seen = await self._read(reader, prefix)
        if seen is None:
            return None
        self.seen.append(seen)
        answer = self._respond(seen, len(self.seen) - 1)
        watch = asyncio.create_task(self._watch(reader, seen))
        try:
            keep = await self._answer(answer, seen, writer, watch)
        finally:
            if not watch.done():
                watch.cancel()
            await asyncio.gather(watch, return_exceptions=True)
        if not keep or seen.client_gone_at is not None:
            return None
        return b"" if watch.cancelled() else watch.result()

    async def _read(self, reader: asyncio.StreamReader, prefix: bytes) -> Seen | None:
        try:
            head = prefix + await reader.readuntil(b"\r\n\r\n")
        except (asyncio.IncompleteReadError, ConnectionError):
            return None
        lines = head.decode("latin-1").split("\r\n")
        method, path, _ = lines[0].split(" ", 2)
        headers = tuple(
            (name.strip(), value.strip())
            for name, _, value in (line.partition(":") for line in lines[1:] if line)
        )
        length = next((int(v) for k, v in headers if k.lower() == "content-length"), 0)
        raw = await reader.readexactly(length) if length else b""
        return Seen(method, path, headers, raw, time.monotonic())

    async def _watch(self, reader: asyncio.StreamReader, seen: Seen) -> bytes:
        """클라이언트가 먼저 끊으면 그 시각을 적는다. 다음 요청의 첫 바이트면 돌려준다."""
        try:
            data = await reader.read(1)
        except ConnectionError:
            data = b""
        if data == b"" and not seen.finished:
            seen.client_gone_at = time.monotonic()
        return data

    async def _answer(
        self,
        answer: Answer,
        seen: Seen,
        writer: asyncio.StreamWriter,
        watch: asyncio.Task[bytes],
    ) -> bool:
        if answer.head_delay:
            await asyncio.wait({watch}, timeout=answer.head_delay)
            if watch.done():
                return False
        head = [f"HTTP/1.1 {answer.status} X", f"Content-Type: {answer.content_type}"]
        head += [f"{name}: {value}" for name, value in answer.headers]
        if answer.framing == "chunked":
            head.append("Transfer-Encoding: chunked")
        elif answer.framing == "length":
            total = sum(len(step.data) for step in answer.steps if isinstance(step, Send))
            head.append(f"Content-Length: {total}")
        else:
            head.append("Connection: close")
        if answer.head:
            writer.write(("\r\n".join(head) + "\r\n\r\n").encode("latin-1"))
            await writer.drain()
        for step in answer.steps:
            if seen.client_gone_at is not None:
                return False
            if isinstance(step, Send):
                data = step.data
                if answer.framing == "chunked":
                    data = f"{len(data):x}\r\n".encode() + data + b"\r\n"
                writer.write(data)
                await writer.drain()
                seen.sent_at.append(time.monotonic())
            elif isinstance(step, Pause):
                await asyncio.wait({watch}, timeout=step.seconds)
                if watch.done():
                    return False
            elif isinstance(step, Cut):
                writer.close()
                return False
            else:
                sock = writer.get_extra_info("socket")
                sock.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, struct.pack("ii", 1, 0))
                writer.transport.abort()
                return False
        seen.finished = True
        if answer.framing == "chunked":
            writer.write(b"0\r\n\r\n")
            await writer.drain()
        return answer.framing != "close"


# ---- 답의 내용 ----


@dataclass(frozen=True)
class Text:
    pieces: tuple[str, ...]


@dataclass(frozen=True)
class Call:
    """도구 호출. `pieces` 를 이은 것이 인자의 날 글자다. `parsed` 는 비스트리밍 Anthropic 응답의
    `input` 자리에 넣을 값이고, 없으면 날 글자를 JSON 으로 푼 것이다."""

    id: str
    name: str
    pieces: tuple[str, ...]
    parsed: Mapping[str, object] | None = None

    @property
    def raw(self) -> str:
        return "".join(self.pieces)


@dataclass(frozen=True)
class Thought:
    pieces: tuple[str, ...]
    signature: str = "sig-0123"


type Block = Text | Call | Thought

SERVED_CLAUDE = "served-claude-name"
SERVED_OPENAI = "served-model-name"
# 캐시로 읽은 몫까지 든 사용량. 라이브러리가 입력 토큰에 캐시 몫을 더하는지 함께 본다.
CLAUDE_USAGE: dict[str, object] = {
    "input_tokens": 11,
    "cache_creation_input_tokens": 0,
    "cache_read_input_tokens": 4,
    "output_tokens": 7,
}
OPENAI_USAGE: dict[str, object] = {
    "prompt_tokens": 11,
    "completion_tokens": 7,
    "total_tokens": 18,
}


def named(name: str, payload: Json) -> bytes:
    return f"event: {name}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n".encode()


def plain(payload: Json) -> bytes:
    return f"data: {json.dumps(payload, ensure_ascii=False)}\n\n".encode()


DONE = b"data: [DONE]\n\n"


def anthropic_events(
    blocks: Sequence[Block],
    *,
    stop_reason: str = "end_turn",
    usage: Mapping[str, object] = CLAUDE_USAGE,
    delta_usage: Mapping[str, object] | None = None,
) -> list[bytes]:
    """Messages 스트림의 이벤트. `delta_usage` 를 주면 `message_delta` 의 사용량만 바꾼다."""
    start = {
        "id": "msg_fake",
        "type": "message",
        "role": "assistant",
        "model": SERVED_CLAUDE,
        "content": [],
        "stop_reason": None,
        "stop_sequence": None,
        "usage": {**usage, "output_tokens": 1},
    }
    out = [named("message_start", {"type": "message_start", "message": start})]
    out.append(named("ping", {"type": "ping"}))
    for index, block in enumerate(blocks):
        deltas: list[dict[str, object]]
        if isinstance(block, Text):
            opening: dict[str, object] = {"type": "text", "text": ""}
            deltas = [{"type": "text_delta", "text": piece} for piece in block.pieces]
        elif isinstance(block, Thought):
            opening = {"type": "thinking", "thinking": "", "signature": ""}
            deltas = [{"type": "thinking_delta", "thinking": piece} for piece in block.pieces]
            deltas.append({"type": "signature_delta", "signature": block.signature})
        else:
            opening = {"type": "tool_use", "id": block.id, "name": block.name, "input": {}}
            deltas = [{"type": "input_json_delta", "partial_json": piece} for piece in block.pieces]
        out.append(
            named(
                "content_block_start",
                {"type": "content_block_start", "index": index, "content_block": opening},
            )
        )
        out.extend(
            named(
                "content_block_delta",
                {"type": "content_block_delta", "index": index, "delta": delta},
            )
            for delta in deltas
        )
        out.append(named("content_block_stop", {"type": "content_block_stop", "index": index}))
    out.append(
        named(
            "message_delta",
            {
                "type": "message_delta",
                "delta": {"stop_reason": stop_reason, "stop_sequence": None},
                "usage": dict(usage if delta_usage is None else delta_usage),
            },
        )
    )
    out.append(named("message_stop", {"type": "message_stop"}))
    return out


def anthropic_body(
    blocks: Sequence[Block],
    *,
    stop_reason: str = "end_turn",
    usage: Mapping[str, object] = CLAUDE_USAGE,
) -> dict[str, object]:
    content: list[dict[str, object]] = []
    for block in blocks:
        if isinstance(block, Text):
            content.append({"type": "text", "text": "".join(block.pieces)})
        elif isinstance(block, Thought):
            thinking = "".join(block.pieces)
            content.append({"type": "thinking", "thinking": thinking, "signature": block.signature})
        else:
            parsed = json.loads(block.raw or "{}") if block.parsed is None else block.parsed
            content.append(
                {"type": "tool_use", "id": block.id, "name": block.name, "input": parsed}
            )
    return {
        "id": "msg_fake",
        "type": "message",
        "role": "assistant",
        "model": SERVED_CLAUDE,
        "content": content,
        "stop_reason": stop_reason,
        "stop_sequence": None,
        "usage": dict(usage),
    }


def openai_chunk(
    delta: Mapping[str, object] | None,
    *,
    finish: str | None = None,
    usage: Mapping[str, object] | None = None,
    model: str | None = SERVED_OPENAI,
) -> bytes:
    """Chat Completions 의 조각 하나. `delta` 가 None 이면 `choices` 가 빈 사용량 조각이다."""
    choices = [] if delta is None else [{"index": 0, "delta": dict(delta), "finish_reason": finish}]
    payload: dict[str, object] = {
        "id": "chatcmpl-fake",
        "object": "chat.completion.chunk",
        "created": 1,
        "choices": choices,
    }
    if model is not None:
        payload["model"] = model
    if usage is not None:
        payload["usage"] = dict(usage)
    return plain(payload)


def openai_events(
    blocks: Sequence[Block],
    *,
    finish_reason: str = "stop",
    usage: Mapping[str, object] | None = None,
    thought_key: str = "reasoning_content",
    model: str | None = SERVED_OPENAI,
    with_index: bool = True,
) -> list[bytes]:
    """`usage` 를 주면 OpenAI 처럼 `choices` 가 빈 조각 하나로 끝에 싣는다."""
    out = [openai_chunk({"role": "assistant", "content": ""}, model=model)]
    calls = 0
    for block in blocks:
        if isinstance(block, Text):
            out.extend(openai_chunk({"content": piece}, model=model) for piece in block.pieces)
        elif isinstance(block, Thought):
            out.extend(openai_chunk({thought_key: piece}, model=model) for piece in block.pieces)
        else:
            position: dict[str, object] = {"index": calls} if with_index else {}
            opening = {
                **position,
                "id": block.id,
                "type": "function",
                "function": {"name": block.name, "arguments": ""},
            }
            out.append(openai_chunk({"tool_calls": [opening]}, model=model))
            out.extend(
                openai_chunk(
                    {"tool_calls": [{**position, "function": {"arguments": piece}}]}, model=model
                )
                for piece in block.pieces
            )
            calls += 1
    out.append(openai_chunk({}, finish=finish_reason, model=model))
    if usage is not None:
        out.append(openai_chunk(None, usage=usage, model=model))
    out.append(DONE)
    return out


def openai_body(
    blocks: Sequence[Block],
    *,
    finish_reason: str = "stop",
    usage: Mapping[str, object] | None = OPENAI_USAGE,
    thought_key: str = "reasoning_content",
    model: str | None = SERVED_OPENAI,
) -> dict[str, object]:
    text = "".join("".join(b.pieces) for b in blocks if isinstance(b, Text))
    message: dict[str, object] = {"role": "assistant", "content": text or None}
    calls = [
        {"id": b.id, "type": "function", "function": {"name": b.name, "arguments": b.raw}}
        for b in blocks
        if isinstance(b, Call)
    ]
    if calls:
        message["tool_calls"] = calls
    thought = "".join("".join(b.pieces) for b in blocks if isinstance(b, Thought))
    if thought:
        message[thought_key] = thought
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
    return payload


def stream(events: Sequence[bytes], **how: object) -> Answer:
    return Answer(tuple(Send(event) for event in events), **how)  # type: ignore[arg-type]


def body(payload: Json, status: int = 200, headers: tuple[tuple[str, str], ...] = ()) -> Answer:
    data = json.dumps(payload, ensure_ascii=False).encode()
    return Answer((Send(data),), status, "application/json", "length", headers)


def always(answer: Answer) -> Responder:
    return lambda _seen, _index: answer


def by_mode(streamed: Answer, whole: Answer) -> Responder:
    """요청 본문의 `stream` 이 참이면 앞의 것, 아니면 뒤의 것으로 답한다."""
    return lambda seen, _index: streamed if seen.streams else whole


def anthropic_error(kind: str, message: str) -> dict[str, object]:
    return {"type": "error", "error": {"type": kind, "message": message}}


def openai_error(kind: str, message: str) -> dict[str, object]:
    return {"error": {"message": message, "type": kind, "param": None, "code": None}}
