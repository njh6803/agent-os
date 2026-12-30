"""서버가 보낸 글 조각(SSE delta)이 `astream` 의 조각과 하나씩 맞는지, 라이브러리가 붙잡아 두는지
잰다.

사례는 `<제공사>.<보내는 꼴>` 이다.
- `spaced`: 글 조각 20개를 0.05초 간격으로 보낸다. 조각마다 서버가 보낸 때부터 부른 쪽이 받은
  때까지의 시간(`lag_ms`)을 낸다.
- `gzip_flushed`: `spaced` 와 같은데 본문을 gzip 으로 줄이고 이벤트마다 비운다(Z_SYNC_FLUSH).
- `gzip_unflushed`: 줄이되 비우지 않는다. 압축기가 붙잡은 것이 끝에 한꺼번에 나간다. 서버나 중간의
  프록시가 붙잡을 때 부른 쪽에 어떻게 보이는지의 대조다.
- `burst`: 모든 이벤트를 한 번의 쓰기로 보낸다.
- `bytewise`: 바이트 하나씩 보낸다(한글 한 글자가 여러 쓰기로 갈린다).
- `with_call`: 글 둘 뒤에 도구 호출 하나. 조각마다의 `text` 와 도구 조각의 유무를 늘어놓아 빈 글
  조각이 어디서 나오는지 본다.

줄마다 첫 글 조각부터 마지막 글 조각까지의 시간(`spread_ms`)과 요청의 `Accept-Encoding` 도 찍는다.

표지: 서버가 `stream` 이 참인 요청을 받았고 조각의 글을 이은 것이 보낸 글과 같다. `spaced` 와
`gzip_flushed` 는 그에 더해 서버가 마지막 조각을 보내기 전에 부른 쪽이 첫 조각을 받았다(다 모은 뒤
한꺼번에 준 것이 아니다). `gzip_unflushed` 는 거꾸로 서버가 마지막 조각을 넣은 뒤에야 첫 조각을
받았다.
"""

from __future__ import annotations

import asyncio
import statistics
import sys
import time
import zlib

import support
from fake_sse import (
    Answer,
    Call,
    FakeSse,
    Pause,
    Seen,
    Send,
    Step,
    Text,
    always,
    anthropic_events,
    openai_events,
    stream,
)
from langchain_core.messages import HumanMessage
from tools.probe_kit import Rounds

WORDS = tuple(f"낱말{number:02d} " for number in range(20))
SPACED = ("spaced", "gzip_flushed", "gzip_unflushed")
SHAPES = (*SPACED, "burst", "bytewise", "with_call")
type Got = list[tuple[float, str, bool]]


def events(provider: str, blocks) -> list[bytes]:
    return anthropic_events(blocks) if provider == "anthropic" else openai_events(blocks)


def squeezed(sent: list[bytes], *, flush: bool) -> list[bytes]:
    """이벤트마다 gzip 압축기에 넣고 나온 바이트. 비우지 않으면 끝에 몰려 나온다."""
    packer = zlib.compressobj(wbits=31)
    out = []
    for event in sent:
        data = packer.compress(event)
        out.append(data + (packer.flush(zlib.Z_SYNC_FLUSH) if flush else b""))
    out[-1] += packer.flush(zlib.Z_FINISH)
    return out


def answer(provider: str, shape: str) -> tuple[Answer, tuple[str, ...]]:
    if shape == "with_call":
        pieces = ("찾아 ", "볼게요")
        blocks = (Text(pieces), Call("call_1", "search", ('{"query": ', '"환불"}')))
        return stream(events(provider, blocks)), pieces
    sent = events(provider, (Text(WORDS),))
    if shape == "burst":
        return Answer((Send(b"".join(sent)),)), WORDS
    if shape == "bytewise":
        whole = b"".join(sent)
        return Answer(tuple(Send(whole[i : i + 1]) for i in range(len(whole)))), WORDS
    headers: tuple[tuple[str, str], ...] = ()
    if shape.startswith("gzip"):
        sent = squeezed(sent, flush=shape == "gzip_flushed")
        headers = (("Content-Encoding", "gzip"),)
    steps: list[Step] = []
    for event in sent:
        # 빈 조각은 chunked 의 끝 표시라 보내지 않는다. 보낸 시각의 자리를 맞추려고 쉬기만 한다.
        steps.extend((Send(event), Pause(0.05)) if event else (Pause(0.05),))
    return Answer(tuple(steps), headers=headers), WORDS


def first_word(provider: str) -> int:
    """첫 글 조각을 실은 이벤트의 자리."""
    sent = events(provider, (Text(WORDS),))
    return next(i for i, event in enumerate(sent) if WORDS[0].encode() in event)


def timing(provider: str, shape: str, seen: Seen, texts: list[float]) -> dict[str, object]:
    if shape == "gzip_unflushed":
        return {"first_text_after_last_send_ms": round((texts[0] - seen.sent_at[-1]) * 1000, 1)}
    start = first_word(provider)
    sent = seen.sent_at[start : start + len(WORDS)]
    lags = [(at - from_) * 1000 for at, from_ in zip(texts, sent, strict=True)]
    return {
        "lag_ms": {"median": round(statistics.median(lags), 2), "max": round(max(lags), 2)},
        "first_before_last_send": texts[0] < sent[-1],
    }


async def measure(provider: str, shape: str, rounds: Rounds) -> None:
    label = f"{provider}.{shape}"
    planned, pieces = answer(provider, shape)
    with rounds.round(label) as current, FakeSse(always(planned)) as server:
        model = (
            support.claude(server.root_url)
            if provider == "anthropic"
            else support.server_model(server.v1_url)
        )
        bound = support.bound(model, tools=shape == "with_call")
        got: Got = []
        async for piece in bound.astream([HumanMessage("세어 봐")]):
            called = bool(getattr(piece, "tool_call_chunks", []))
            got.append((time.monotonic(), str(piece.text), called))
        texts = [at for at, text, _ in got if text]
        words = tuple(text for _, text, _ in got if text)
        seen = server.seen[0]
        found: dict[str, object] = {
            "one_to_one": words == pieces,
            "chunks": len(got),
            "with_text": len(words),
            "empty_text": len(got) - len(words),
            "spread_ms": round((texts[-1] - texts[0]) * 1000),
            "accept_encoding": seen.header("accept-encoding"),
        }
        if shape in SPACED:
            found |= timing(provider, shape, seen, texts)
        if shape == "with_call":
            found["order"] = [[text, "도구 조각" if called else ""] for _, text, called in got]
        support.show(label, **found)
        live = found.get("first_before_last_send", True) is True
        late = found.get("first_text_after_last_send_ms", 0.0)
        assert isinstance(late, float)
        current.mark(
            measured=seen.streams and "".join(words) == "".join(pieces) and live and late > -50,
            result=f"{label}: " + ("하나씩 맞는다" if words == pieces else "맞지 않는다"),
        )


async def main() -> int:
    rounds = Rounds()
    for provider in ("anthropic", "openai"):
        for shape in SHAPES:
            await measure(provider, shape, rounds)
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
