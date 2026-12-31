"""스트리밍에서 토큰 수가 어디서 오고 언제 틀리는지 잰다.

`openai.*` 는 `disable_streaming=True` 를 뺀 지금의 어댑터다. 서버는 진짜 쓴 양이 입력 11, 출력 7
인 답을 보낸다. 사례 이름은 `<모델 인자>.<서버의 꼴>` 이다.
- 모델 인자: `default`(`stream_usage` 를 주지 않음), `asked`(`stream_usage=True`).
- 서버의 꼴: `honours`(요청에 `include_usage` 가 있을 때만 빈 `choices` 조각에 싣는다),
  `ignores`(물어도 싣지 않는다), `rejects`(모르는 칸이라며 400), `on_finish`(묻지 않아도 멈춤
  이유가 든 조각에 싣는다), `twice`(멈춤 이유 조각과 빈 `choices` 조각 둘에 싣는다),
  `running`(조각마다 그때까지의 합을 싣는다).

`anthropic.*` 는 `message_delta` 의 `usage` 에 입력 토큰이 있을 때(`full`)와 출력 토큰만 있을
때(`output_only`, 공개 문서의 기본 예의 꼴), `message_delta` 가 둘이고 사용량이 그때까지의 합일
때(`two_deltas`. 문서는 이 이벤트가 하나 이상이고 사용량이 누적이라고 적는다)다.

`attribute.*` 는 부르지 않고 만든 모델의 `stream_usage` 값만 본다.

표지: 서버가 받은 요청의 `stream` 이 참이고, 요청에 실린 `stream_options` 가 사례의 모델 인자와
맞는다.
"""

from __future__ import annotations

import asyncio
import sys

import support
from fake_sse import (
    CLAUDE_USAGE,
    DONE,
    OPENAI_USAGE,
    Answer,
    FakeSse,
    Seen,
    Text,
    always,
    anthropic_events,
    body,
    named,
    openai_chunk,
    openai_error,
    openai_events,
    stream,
)
from langchain_core.messages import AIMessage, HumanMessage
from langchain_openai import ChatOpenAI
from tools.probe_kit import Rounds

from agent_os.core.model import reply_from

BLOCKS = (Text(("하나 ", "둘 ", "셋")),)


def running() -> list[bytes]:
    """조각마다 그때까지의 합을 싣는 서버. 마지막 값이 진짜 쓴 양이다."""
    seven = [
        {"prompt_tokens": 11, "completion_tokens": done, "total_tokens": 11 + done}
        for done in (2, 5, 7)
    ]
    out = [
        openai_chunk({"role": "assistant", "content": piece}, usage=usage)
        for piece, usage in zip(BLOCKS[0].pieces, seven, strict=True)
    ]
    return [*out, openai_chunk({}, finish="stop", usage=seven[-1]), DONE]


def answer(shape: str, seen: Seen) -> Answer:
    options = seen.body.get("stream_options")
    asked = isinstance(options, dict) and options.get("include_usage") is True
    if shape == "honours":
        return stream(openai_events(BLOCKS, usage=OPENAI_USAGE if asked else None))
    if shape == "ignores":
        return stream(openai_events(BLOCKS))
    if shape == "rejects":
        if options is not None:
            return body(openai_error("invalid_request", "unknown field: stream_options"), 400)
        return stream(openai_events(BLOCKS))
    if shape == "running":
        return stream(running())
    events = openai_events(BLOCKS)[:-2]
    events.append(openai_chunk({}, finish="stop", usage=OPENAI_USAGE))
    if shape == "twice":
        events.append(openai_chunk(None, usage=OPENAI_USAGE))
    return stream([*events, DONE])


async def answered(model) -> AIMessage:
    pieces = [piece async for piece in model.astream([HumanMessage("세어 봐")])]
    return support.as_message(support.summed(pieces))


async def openai_case(owner: str, shape: str, rounds: Rounds) -> None:
    label = f"openai.{owner}.{shape}"
    asked = owner == "asked"
    more = {"stream_usage": True} if asked else {}
    with (
        rounds.round(label) as current,
        FakeSse(lambda seen, _index: answer(shape, seen)) as server,
    ):
        model = support.server_model(server.v1_url, **more)
        try:
            message = await answered(model)
            reply = reply_from(message)
        except Exception as error:
            found = {"raised": support.name_of(error), "text": str(error)[:160]}
            result = "부름이 실패함"
        else:
            tokens = [reply.input_tokens, reply.output_tokens]
            found = {"usage": message.usage_metadata, "reply_tokens": tokens}
            result = "맞음" if tokens == [11, 7] else "틀림"
            if message.usage_metadata is None:
                result = "없음(0 으로 읽힘)"
        options = server.seen[0].body.get("stream_options")
        support.show(label, attempts=len(server.seen), sent_stream_options=options, **found)
        current.mark(
            measured=server.seen[0].streams
            and options == ({"include_usage": True} if asked else None),
            result=f"{label}: {result}",
        )


def twice_told() -> list[bytes]:
    """`message_delta` 가 둘인 스트림. 사용량은 문서대로 그때까지의 합이고 마지막 값이 진짜다."""
    events = anthropic_events(BLOCKS)
    early = named(
        "message_delta",
        {
            "type": "message_delta",
            "delta": {"stop_reason": None, "stop_sequence": None},
            "usage": {**CLAUDE_USAGE, "output_tokens": 5},
        },
    )
    return [*events[:-2], early, *events[-2:]]


async def anthropic_case(shape: str, rounds: Rounds) -> None:
    label = f"anthropic.{shape}"
    usage = {"output_tokens": 7} if shape == "output_only" else None
    events = twice_told() if shape == "two_deltas" else anthropic_events(BLOCKS, delta_usage=usage)
    with rounds.round(label) as current, FakeSse(always(stream(events))) as server:
        model = support.claude(server.root_url)
        message = await answered(model)
        reply = reply_from(message)
        support.show(
            label,
            usage=message.usage_metadata,
            reply_tokens=[reply.input_tokens, reply.output_tokens],
            stream_usage=model.stream_usage,
        )
        current.mark(
            measured=server.seen[0].streams and str(message.text) == "하나 둘 셋",
            result=f"{label}: 입력 {reply.input_tokens}, 출력 {reply.output_tokens}",
        )


def attribute_cases(rounds: Rounds) -> None:
    built = {
        "attribute.no_base_url": ChatOpenAI(model="m", api_key="k"),
        "attribute.custom_base_url": ChatOpenAI(model="m", api_key="k", base_url="http://x/v1"),
        "attribute.adapter": support.server_model("http://x/v1"),
    }
    for label, model in built.items():
        with rounds.round(label) as current:
            support.show(label, stream_usage=model.stream_usage)
            known = "stream_usage" in type(model).model_fields
            current.mark(measured=known, result=f"{label}={model.stream_usage}")


async def main() -> int:
    rounds = Rounds()
    for owner in ("default", "asked"):
        for shape in ("honours", "ignores", "rejects", "on_finish", "twice", "running"):
            await openai_case(owner, shape, rounds)
    for shape in ("full", "output_only", "two_deltas"):
        await anthropic_case(shape, rounds)
    attribute_cases(rounds)
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
