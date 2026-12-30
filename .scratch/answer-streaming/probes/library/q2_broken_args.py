"""도구 호출의 인자가 깨지거나 잘린 응답을 두 길(`ainvoke`, `astream` 의 조각 합)이 어떻게 읽는지
잰다.

사례는 `<제공사>.<모양>` 이다. 모양마다 인자의 날 글자가 다르다(`RAW`). `cut_` 로 시작하는 것은
토큰 상한에 걸려 잘린 응답(`stop_reason: max_tokens`, `finish_reason: length`)이고, 나머지는
잘리지 않았지만 글자가 JSON 객체가 아닌 것이다.

사례마다 찍는 것.
- `ainvoke`, `astream`: 그 길의 `tool_calls`, `invalid_tool_calls`, `core/model.py` 의
  `reply_from` 이 받아 들였는지. 예외로 끝났으면 그 종류와 글.
- `raw`: 조각을 더한 `AIMessageChunk.tool_call_chunks[*]["args"]`. 날 글자를 되찾는 자리다.
- `strict`: 그 날 글자를 `json.loads(raw, strict=False)` 로 다시 본 판정(비어 있으면 `{}`).
  `strict_matches_ainvoke` 는 그 판정이 비스트리밍의 받아들임과 같은가.
- `raw_kept_after_convert`: `message_chunk_to_message` 로 바꾼 뒤에도 날 글자가 남는가.

Anthropic 의 비스트리밍 응답은 `input` 이 이미 객체라 깨진 글자를 실을 자리가 없다. 잘린 응답에서
실제 서버가 `input` 에 무엇을 넣는지는 이 프로브가 모른다(가짜 서버는 앞의 온전한 짝만 남긴 객체를
넣는다). 그래서 Anthropic 의 `strict_matches_ainvoke` 는 읽지 않는다.

표지: 서버가 받은 두 요청이 차례로 `stream` 이 없는 것과 참인 것이고, 되찾은 날 글자가 서버가 보낸
글자와 같다.
"""

from __future__ import annotations

import asyncio
import json
import sys

import support
from fake_sse import (
    OPENAI_USAGE,
    Call,
    FakeSse,
    Responder,
    Text,
    anthropic_body,
    anthropic_events,
    body,
    by_mode,
    openai_body,
    openai_events,
    stream,
)
from langchain_core.messages import AIMessage, HumanMessage
from tools.probe_kit import Rounds

from agent_os.core.model import reply_from

# 이름: (인자의 날 글자 조각, 비스트리밍 Anthropic 의 `input` 자리에 넣을 값)
RAW: dict[str, tuple[tuple[str, ...], dict[str, object]]] = {
    "cut_in_string": (('{"query": ', '"abc'), {"query": "abc"}),
    "cut_in_number": (('{"query": "a", ', '"limit": 12'), {"query": "a"}),
    "cut_in_key": (('{"query": "abc", ', '"lim'), {"query": "abc"}),
    "cut_after_colon": (('{"query"', ":"), {}),
    "cut_before_any": ((), {}),
    "trailing_text": (('{"query": "abc"}', " 그리고"), {}),
    "mismatched_bracket": (('{"query": "abc"', "]"), {}),
    "single_quotes": (("{'query': ", "'abc'}"), {}),
    "raw_newline_in_string": (('{"query": "a', '\nb"}'), {"query": "a\nb"}),
    "array_not_object": (('["abc"', "]"), {}),
}


def responder(provider: str, shape: str) -> Responder:
    pieces, parsed = RAW[shape]
    blocks = (Text(("찾는다",)), Call("call_1", "search", pieces, parsed))
    cut = shape.startswith("cut_")
    if provider == "anthropic":
        stop = "max_tokens" if cut else "tool_use"
        return by_mode(
            stream(anthropic_events(blocks, stop_reason=stop)),
            body(anthropic_body(blocks, stop_reason=stop)),
        )
    stop = "length" if cut else "tool_calls"
    return by_mode(
        stream(openai_events(blocks, finish_reason=stop, usage=OPENAI_USAGE)),
        body(openai_body(blocks, finish_reason=stop)),
    )


def read(message: AIMessage) -> dict[str, object]:
    known = support.facts(message)
    try:
        reply_from(message)
        accepted: object = True
    except ValueError as error:
        accepted = f"거절: {error}"
    stop = message.response_metadata.get("stop_reason") or message.response_metadata.get(
        "finish_reason"
    )
    return {
        "tool_calls": known["tool_calls"],
        "invalid_tool_calls": known["invalid_tool_calls"],
        "reply_from_accepts": accepted,
        "stop": stop,
    }


def strict(raw: str) -> str:
    """비스트리밍 OpenAI 길과 같은 엄한 판정. 빈 글자는 인자 없는 호출이다."""
    if not raw:
        return "ok"
    try:
        value = json.loads(raw, strict=False)
    except json.JSONDecodeError as error:
        return f"JSONDecodeError: {error}"
    return "ok" if isinstance(value, dict) else f"객체가 아니다: {type(value).__name__}"


async def measure(provider: str, shape: str, rounds: Rounds) -> None:
    pieces, _ = RAW[shape]
    with (
        rounds.round(f"{provider}.{shape}") as current,
        FakeSse(responder(provider, shape)) as server,
    ):
        model = (
            support.claude(server.root_url)
            if provider == "anthropic"
            else support.server_model(server.v1_url, stream_usage=True)
        )
        bound = support.bound(model, tools=True)
        question = [HumanMessage("찾아 줘")]
        try:
            whole: dict[str, object] = read(await bound.ainvoke(question))
        except Exception as error:
            whole = {"raised": support.name_of(error), "text": str(error)[:200]}
        total = support.summed([piece async for piece in bound.astream(question)])
        message = support.as_message(total)
        streamed = read(message)
        raws = [chunk["args"] or "" for chunk in total.tool_call_chunks]
        verdict = [strict(raw) for raw in raws]
        accepted = [whole.get("reply_from_accepts") is True, verdict == ["ok"]]
        support.show(
            current.label,
            sent="".join(pieces),
            ainvoke=whole,
            astream=streamed,
            raw=raws,
            strict=verdict,
            strict_matches_ainvoke=accepted[0] == accepted[1],
            raw_kept_after_convert=hasattr(message, "tool_call_chunks"),
        )
        repaired = streamed["reply_from_accepts"] is True and verdict != ["ok"]
        current.mark(
            measured=[seen.streams for seen in server.seen] == [False, True]
            and raws == ["".join(pieces)],
            result="깨진 글자를 조용히 받아들였다" if repaired else "받아들임이 엄한 판정과 같다",
        )


async def main() -> int:
    rounds = Rounds()
    for provider in ("openai", "anthropic"):
        for shape in RAW:
            await measure(provider, shape, rounds)
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
