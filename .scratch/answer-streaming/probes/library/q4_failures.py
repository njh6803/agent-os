"""스트림이 시작되기 전과 도중의 실패가 어떻게 올라오는지, 몇 번 다시 보내는지 잰다.

사례는 넷으로 갈린다.
- `before.<제공사>.<상태>.<길>`: 서버가 늘 그 상태로 답한다. `no_head` 는 머리도 보내지 않고 끊는
  것이고, `head_only` 는 200 의 머리만 보내고 끊는 것이다.
- `mid.<제공사>.<꼴>.<길>`: 글 조각 둘을 보낸 뒤의 실패다. `error_event`(스트림 안의 오류 이벤트),
  `error_first`(200 뒤 첫 이벤트가 오류), `cut`(끝 표시 없이 FIN), `reset`(RST), `quiet_end`(끝을
  연결 닫기로 알리는 서버가 멈춤 이유 없이 닫음), `quiet_chunked`(본문은 바르게 끝났는데 멈춤
  이유가 없음), `one_retry_ok`(첫 응답은 `cut`, 둘째 응답은 온전함).
- `whole.<제공사>.cut`: 비스트리밍 응답의 본문이 첫 번째만 도중에 끊긴다. 스트리밍의
  `one_retry_ok` 와 견주는 값이다.
- `key.<모델>.<꼴>.<길>`: 키가 예외의 어디에 실리는지. `bare` 는 `disable_streaming=True` 를 뺀
  지금의 어댑터, `wrapped` 는 `candidate.py` 다. `echo_401` 과 `echo_mid` 는 서버가 키를 되울린다.

길은 `astream`, `ainvoke`(비스트리밍), `callback`(`streaming=True` 와 콜백을 준 `ainvoke`)이다.

줄마다 서버가 받은 요청 수(`attempts`), 예외 전에 받은 글(`got`), 올라온 예외와 원인 사슬, 키가
실린 자리(`key_at`), 콜백의 `on_llm_error` 가 받은 부분 글(`error_partial`)을 찍는다.

표지: 서버가 요청을 한 건 이상 받았고, `mid` 는 예외든 조용한 끝이든 그 전에 보낸 글
둘(`error_first` 는 없음)이 부른 쪽이나 콜백에 닿았다. `before` 는 예외로 끝났다. `one_retry_ok` 와
`whole` 은 다시 보냈거나 예외로 끝났다. `key` 는 요청의 헤더에 키가 있었고 예외로 끝났다.
"""

from __future__ import annotations

import asyncio
import sys
import time

import support
from candidate import WrappedStreamChat
from fake_sse import (
    Answer,
    Cut,
    FakeSse,
    Reset,
    Send,
    Text,
    always,
    anthropic_body,
    anthropic_error,
    anthropic_events,
    body,
    by_mode,
    named,
    openai_body,
    openai_error,
    openai_events,
    plain,
    stream,
)
from langchain_core.callbacks import AsyncCallbackHandler
from langchain_core.messages import AIMessage, HumanMessage
from tools.probe_kit import Rounds

BLOCKS = (Text(("하나 ", "둘 ", "셋")),)
FIRST_TWO = "하나 둘 "
KINDS = ("error_event", "error_first", "cut", "reset", "quiet_end", "quiet_chunked")
QUESTION = [HumanMessage("세어 봐")]


class Collect(AsyncCallbackHandler):
    def __init__(self) -> None:
        self.text = ""
        self.partial: list[str] = []

    async def on_llm_new_token(self, token, *, chunk=None, **kwargs) -> None:
        self.text += str(chunk.message.text) if chunk is not None else ""

    async def on_llm_error(self, error, *, response=None, **kwargs) -> None:
        for row in getattr(response, "generations", []):
            self.partial.extend(str(generation.message.text) for generation in row)


def prefix(provider: str) -> list[bytes]:
    """머리와 글 조각 둘까지의 이벤트."""
    if provider == "anthropic":
        return anthropic_events(BLOCKS)[:5]
    return openai_events(BLOCKS)[:3]


def failed_event(provider: str, message: str) -> bytes:
    if provider == "anthropic":
        return named("error", anthropic_error("overloaded_error", message))
    return plain(openai_error("server_error", message))


def mid(provider: str, kind: str, message: str = "Overloaded") -> Answer:
    sent = tuple(Send(event) for event in prefix(provider))
    broken = Send(failed_event(provider, message))
    if kind == "error_event":
        return Answer((*sent, broken))
    if kind == "error_first":
        return Answer((broken,))
    if kind == "cut":
        return Answer((*sent, Cut()))
    if kind == "reset":
        return Answer((*sent, Reset()))
    if kind == "quiet_end":
        return Answer(sent, framing="close")
    return Answer(sent)


def refused(provider: str, status: int, message: str) -> Answer:
    make = anthropic_error if provider == "anthropic" else openai_error
    return body(make("fake_error", message), status)


def build(provider: str, server: FakeSse, route: str, kind=support._ModelServerChat):
    if provider == "anthropic":
        model = support.claude(server.root_url)
    else:
        model = support.server_model(server.v1_url, stream_usage=True, kind=kind)
    if route == "callback":
        model.streaming = True
    return model


async def called(model, route: str, handler: Collect, pieces: list) -> AIMessage:
    config = {"callbacks": [handler]}
    if route != "astream":
        return await model.ainvoke(QUESTION, config=config)
    async for piece in model.astream(QUESTION, config=config):
        pieces.append(piece)
    return support.as_message(support.summed(pieces))


def returned(message: AIMessage, pieces: list) -> dict[str, object]:
    meta = message.response_metadata
    return {
        "returned": str(message.text),
        "stop": meta.get("stop_reason") or meta.get("finish_reason"),
        "usage": message.usage_metadata,
        "model_name": meta.get("model_name"),
        "last_chunk_position": pieces[-1].chunk_position if pieces else None,
    }


async def outcome(model, route: str) -> dict[str, object]:
    """부른 결과. 예외면 그 모양을, 아니면 돌려받은 글과 멈춤 이유를 담는다."""
    handler = Collect()
    pieces: list = []
    started = time.monotonic()
    whole = ""
    failed = False
    try:
        message = await called(model, route, handler, pieces)
        ended = returned(message, pieces)
        whole = str(message.text)
    except Exception as error:
        failed = True
        ended = support.described(error)
    got = {
        "astream": "".join(str(piece.text) for piece in pieces),
        "callback": handler.text,
        "ainvoke": whole,
    }[route]
    return {
        "got": got,
        "error": failed,
        "error_partial": handler.partial,
        "seconds": round(time.monotonic() - started, 2),
        **ended,
    }


async def before(provider: str, status: str, route: str, rounds: Rounds) -> None:
    label = f"before.{provider}.{status}.{route}"
    if status in ("no_head", "head_only"):
        answer = Answer((Reset(),), head=status == "head_only")
    else:
        answer = refused(provider, int(status), "no")
    with rounds.round(label) as current, FakeSse(always(answer)) as server:
        result = await outcome(build(provider, server, route), route)
        at = [seen.arrived_at for seen in server.seen]
        support.show(
            label,
            attempts=len(at),
            gaps=[round(after - first, 2) for first, after in zip(at, at[1:], strict=False)],
            raised=result.get("raised"),
            chain=result.get("chain"),
        )
        current.mark(
            measured=len(at) > 0 and result["error"] is True,
            result=f"{provider} {status} {route}: {len(at)}번",
        )


async def during(provider: str, kind: str, route: str, rounds: Rounds) -> None:
    label = f"mid.{provider}.{kind}.{route}"
    with rounds.round(label) as current, FakeSse(always(mid(provider, kind))) as server:
        result = await outcome(build(provider, server, route), route)
        attempts = len(server.seen)
        support.show(label, attempts=attempts, **result)
        ending = result.get("raised") or f"예외 없음(stop={result.get('stop')})"
        expected = "" if kind == "error_first" else FIRST_TWO
        current.mark(
            measured=attempts > 0 and result["got"] == expected,
            result=f"{provider} {kind} {route}: {attempts}번, {ending}",
        )


async def cut_once(provider: str, route: str, rounds: Rounds) -> None:
    """첫 응답만 도중에 끊긴다. `astream` 은 글 조각 둘 뒤에, `ainvoke` 는 본문 40바이트 뒤에."""
    if route == "astream":
        label = f"mid.{provider}.one_retry_ok.astream"
        events = anthropic_events(BLOCKS) if provider == "anthropic" else openai_events(BLOCKS)
        good, broken = stream(events), mid(provider, "cut")
    else:
        label = f"whole.{provider}.cut"
        good = body(anthropic_body(BLOCKS) if provider == "anthropic" else openai_body(BLOCKS))
        half = next(step.data[:40] for step in good.steps if isinstance(step, Send))
        broken = Answer((Send(half), Cut()), content_type="application/json")

    def respond(_seen, index: int) -> Answer:
        return broken if index == 0 else good

    with rounds.round(label) as current, FakeSse(respond) as server:
        result = await outcome(build(provider, server, route), route)
        attempts = len(server.seen)
        support.show(label, attempts=attempts, **result)
        reached = attempts > 0 and (route != "astream" or str(result["got"]).startswith(FIRST_TWO))
        current.mark(
            measured=reached and (attempts > 1 or result["error"] is True),
            result=f"{label}: {attempts}번, " + ("실패" if result["error"] else "답을 받음"),
        )


async def key_places(owner: str, kind: str, route: str, rounds: Rounds) -> None:
    label = f"key.{owner}.{kind}.{route}"
    echo = f"bad key {support.KEY}"
    respond = {
        "echo_401": always(refused("openai", 401, echo)),
        "echo_mid": always(mid("openai", "error_event", echo)),
        "cut": always(mid("openai", "cut")),
        "ok": by_mode(stream(openai_events(BLOCKS)), body(openai_body(BLOCKS))),
    }[kind]
    model_kind = WrappedStreamChat if owner == "wrapped" else support._ModelServerChat
    with rounds.round(label) as current, FakeSse(respond) as server:
        result = await outcome(build("openai", server, route, model_kind), route)
        support.show(label, attempts=len(server.seen), **result)
        sent = server.seen[0].header("authorization") == f"Bearer {support.KEY}"
        if kind == "ok":
            current.mark(measured=sent and result["got"] == "하나 둘 셋", result=f"{label}: 온전함")
            return
        places = "있다" if result.get("key_at") else "없다"
        current.mark(
            measured=sent and result["error"] is True, result=f"{owner}.{route}: 키가 {places}"
        )


async def main() -> int:
    rounds = Rounds()
    # 다시 보내기의 간격(0.5초부터)을 기다리므로 `before` 는 함께 돈다. 주소를 환경으로 넘기는
    # Anthropic 모델은 첫 await 전에 만들어져 서로 섞이지 않는다.
    jobs = [
        before(provider, status, route, rounds)
        for provider in ("anthropic", "openai")
        for status in ("429", "500", "529", "no_head", "head_only")
        for route in ("ainvoke", "astream")
    ]
    await asyncio.gather(*jobs)
    for provider in ("anthropic", "openai"):
        for kind in KINDS:
            for route in ("astream", "callback"):
                await during(provider, kind, route, rounds)
        for route in ("astream", "ainvoke"):
            await cut_once(provider, route, rounds)
    for owner in ("bare", "wrapped"):
        for kind in ("echo_401", "echo_mid", "cut"):
            for route in ("astream", "callback"):
                await key_places(owner, kind, route, rounds)
    await key_places("bare", "echo_401", "ainvoke", rounds)
    await key_places("wrapped", "ok", "astream", rounds)
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
