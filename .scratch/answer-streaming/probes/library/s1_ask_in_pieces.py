"""명세가 정한 "모델의 답을 조금씩 받는 길"의 후보(`spec_candidate.py`)가 두 제공사의 가짜 서버에서
규칙대로 도는지 잰다.

사례의 머리는 아홉이다. `<제공사>` 는 `anthropic` 과 `openai`(모델 서버) 둘이다.
- `same.<제공사>.<모양>`: 다 온 응답을 한꺼번에 받은 것과 견준다(글, 도구 호출, 토큰 수, 모델 이름).
  화면에 보낸 조각을 이은 글이 응답의 글과 같은지도 본다.
- `args.openai.<모양>`: `q2_broken_args.py` 의 인자 모양마다 받아들임이 한꺼번에 받을 때와 같은가.
  `cut_` 로 시작하는 것은 길이 상한에 걸린 응답이라 후보는 모두 거절해야 한다.
  `args.<제공사>.length_whole` 은 인자가 온전한데 끝난 이유가 길이 상한인 응답이다.
- `odd.<꼴>`: OpenAI 와 다르게 보내는 서버. `no_finish`(끝난 이유 없음), `no_index`(호출의 번호
  없음), `same_index`(두 호출의 번호가 같음), `ignores_stream`(한꺼번에 답함),
  `split_emoji`(그림글자를 반쪽씩), `blank_answer`(글도 호출도 없음). 한꺼번에 받으면 나아질
  셋(`no_finish`, `ignores_stream`, `blank_answer`)의 문구에만 모델 파일의 칸을 알리는 말이
  있어야 하고, 끝난 이유가 없는 것만 다시 불러야 한다.
- `before.<제공사>.<상태>`: 응답이 시작되기 전의 실패. 라이브러리만 세 번 시도해야 한다.
- `cut.<제공사>.<꼴>.<누가>`: 응답이 시작된 뒤의 끊김. `shown` 은 글을 화면에 보내는 호출이고
  `hidden` 은 보내지 않는 호출이다. `once` 는 첫 응답만 끊기고 둘째는 온전한 것이다(보내지 않는
  호출).
- `silence.<제공사>.<누가>`: 글 둘을 보낸 뒤 말이 없다. `first` 는 머리만 보내고 말이 없다.
- `deadline.<제공사>`: 처음부터 말이 없는 서버를, 조각 사이의 제한을 실행 제한 시간의 절반으로
  두고 부른다. 둘째 기다림이 끝나기 전에 실행 제한 시간이 끊어 두 번 부르고 끝나야 한다.
- `stop.<제공사>`: 답을 받는 도중의 아무 때나 취소하고, 서버가 끊김을 볼 때까지를 잰다.
- `blank.<제공사>.<꼴>`: 글의 첫머리가 공백뿐일 때 화면에 무엇을 보내는가.

줄마다 규칙대로였는지(`holds`)와 서버가 받은 요청 수(`attempts`)와 결말을 찍고, 실패한 회차는
예외에서 키가 보인 자리(`key_at`)도 찍는다.

표지: 서버가 요청을 받았고 그 요청이 `stream` 이 참이었다. `cut.*.shown` 은 거기에 더해 글이 화면
쪽에 닿았고, `stop` 은 취소하기 전에 글이 하나 이상 닿았고 서버가 끝까지 보내지 않았다. 기대와 다른
결과는 측정이지만 끝에 "어긋남"으로 세고 종료 코드를 1로 둔다.
"""

from __future__ import annotations

import asyncio
import os
import random
import sys
import time
from collections.abc import Sequence
from typing import NamedTuple

import anyio
import support
from fake_sse import (
    OPENAI_USAGE,
    Answer,
    Block,
    Call,
    FakeSse,
    Pause,
    Reset,
    Responder,
    Send,
    Text,
    Thought,
    always,
    anthropic_body,
    anthropic_events,
    body,
    by_mode,
    openai_body,
    openai_chunk,
    openai_events,
    stream,
)
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, HumanMessage
from q2_broken_args import RAW
from q4_failures import mid, refused
from spec_candidate import (
    WHOLE_HINT,
    ResponseCut,
    StreamingClaude,
    StreamingServerChat,
    ask_in_pieces,
    ask_whole,
    noting_client,
)
from tools.probe_kit import Rounds

from agent_os.core.model import ModelReply, reply_from

QUESTION = [HumanMessage("세어 봐")]
PROVIDERS = ("anthropic", "openai")
THREE = (Text(("하나 ", "둘 ", "셋")),)
FAST = (0.01, 0.01)
MISSED: list[str] = []


def build(provider: str, server: FakeSse, **more: object) -> BaseChatModel:
    if provider == "anthropic":
        os.environ["ANTHROPIC_API_URL"] = server.root_url
        os.environ["ANTHROPIC_API_KEY"] = support.KEY
        return StreamingClaude(
            model_name=support.MODEL_ID, max_tokens_to_sample=16000, timeout=None, stop=None
        )
    return StreamingServerChat(
        model=support.MODEL_ID,
        base_url=server.v1_url,
        api_key=support.KeySource("PROBE_KEY", {"PROBE_KEY": support.KEY}),
        http_async_client=noting_client(),
        max_completion_tokens=None,
        temperature=None,
        use_responses_api=False,
        openai_proxy=None,
        output_version=None,
        stream_usage=True,
        stream_chunk_timeout=None,
        **more,
    )


def events(provider: str, blocks: Sequence[Block], reason: str | None = None) -> list[bytes]:
    called = any(isinstance(block, Call) for block in blocks)
    if provider == "anthropic":
        return anthropic_events(
            blocks, stop_reason=reason or ("tool_use" if called else "end_turn")
        )
    return openai_events(
        blocks, finish_reason=reason or ("tool_calls" if called else "stop"), usage=OPENAI_USAGE
    )


def whole_body(provider: str, blocks: Sequence[Block], reason: str | None = None) -> Answer:
    called = any(isinstance(block, Call) for block in blocks)
    if provider == "anthropic":
        why = reason or ("tool_use" if called else "end_turn")
        return body(anthropic_body(blocks, stop_reason=why))
    return body(openai_body(blocks, finish_reason=reason or ("tool_calls" if called else "stop")))


def both(provider: str, blocks: Sequence[Block], reason: str | None = None) -> Responder:
    return by_mode(stream(events(provider, blocks, reason)), whole_body(provider, blocks, reason))


class Asked:
    """후보를 한 번 부른 결과."""

    def __init__(self) -> None:
        self.said: list[str] = []
        self.reply: AIMessage | None = None
        self.error: Exception | None = None

    @property
    def ending(self) -> str:
        if self.error is None:
            return "답을 받음"
        return "끊김" if isinstance(self.error, ResponseCut) else type(self.error).__name__

    @property
    def key_at(self) -> list[str]:
        """예외에서 키가 보인 자리."""
        return [] if self.error is None else support.leaks(self.error)


async def ask(
    model: BaseChatModel, *, shown: bool = True, tools: bool = False, silence: float = 5.0
) -> Asked:
    asked = Asked()
    try:
        asked.reply = await ask_in_pieces(
            support.bound(model, tools=tools),
            QUESTION,
            asked.said.append if shown else None,
            silence=silence,
            delays=FAST,
        )
    except Exception as error:
        asked.error = error
    return asked


def streamed(server: FakeSse) -> bool:
    return len(server.seen) > 0 and all(seen.streams for seen in server.seen)


def kept_secret(provider: str, asked: Asked) -> bool:
    """모델 서버의 예외에는 어디에도 키가 없다. Anthropic 의 예외는 지금도 요청을 쥐고 있어, 글에만
    없으면 된다(실패 사유와 로그에 실리는 것이 글이다)."""
    if provider == "openai":
        return not asked.key_at
    return not any(place.endswith(("text", "str")) for place in asked.key_at)


def report(label: str, *, holds: bool, **values: object) -> str:
    """결과 한 줄. 규칙과 어긋나면 적어 두고 끝에서 센다."""
    support.show(label, holds=holds, **values)
    if not holds:
        MISSED.append(label)
    return "규칙대로" if holds else "어긋남"


SAME: dict[str, tuple[Block, ...]] = {
    "text": THREE,
    "text_then_calls": (
        Text(("규정을 ", "찾아보겠습니다.")),
        Call("c1", "search", ('{"query": ', '"환불"}')),
        Call("c2", "search", ('{"query": "배송", ', '"limit": 3}')),
    ),
    "call_only": (Call("c1", "search", ('{"query": "환불"}',)),),
    "thought_then_text": (Thought(("생각 ", "중")), Text(("답", "입니다"))),
}


async def same(provider: str, shape: str, rounds: Rounds) -> None:
    label = f"same.{provider}.{shape}"
    with rounds.round(label) as current, FakeSse(both(provider, SAME[shape])) as server:
        model = build(provider, server)
        asked = await ask(model, tools=True)
        whole = reply_from(await support.bound(model, tools=True).ainvoke(QUESTION))
        got: ModelReply | None = None if asked.reply is None else reply_from(asked.reply)
        holds = got == whole and "".join(asked.said) == whole.text
        modes = [seen.streams for seen in server.seen]
        result = report(label, holds=holds, whole=whole, got=got, error=asked.error)
        current.mark(measured=modes == [True, False], result=f"same: {result}")


async def args(shape: str, rounds: Rounds) -> None:
    pieces, parsed = RAW[shape]
    cut = shape.startswith("cut_")
    blocks = (Call("c1", "search", pieces, parsed),)
    label = f"args.openai.{shape}"
    with (
        rounds.round(label) as current,
        FakeSse(both("openai", blocks, "length" if cut else None)) as server,
    ):
        model = build("openai", server)
        asked = await ask(model, tools=True)
        try:
            reply_from(await support.bound(model, tools=True).ainvoke(QUESTION))
            taken = True
        except (ValueError, RuntimeError):  # 뒤의 것은 어댑터가 읽지 못한 응답이다
            taken = False
        accepted = asked.error is None
        refusal = isinstance(asked.error, ValueError) and any(
            words in str(asked.error) for words in ("올바른 JSON", "길이 상한")
        )
        holds = (refusal if cut else accepted == taken) and (accepted or refusal)
        result = report(
            label, holds=holds, attempts=len(server.seen) - 1, whole_taken=taken, taken=accepted
        )
        modes = [seen.streams for seen in server.seen]
        current.mark(measured=modes == [True, False], result=f"args: {result}")


async def length_whole(provider: str, rounds: Rounds) -> None:
    """인자는 온전한데 길이 상한에 걸린 응답. 두 방식 모두 거절해야 한다."""
    label = f"args.{provider}.length_whole"
    reason = "max_tokens" if provider == "anthropic" else "length"
    blocks = (Call("c1", "search", ('{"query": "환불"}',)),)
    with rounds.round(label) as current, FakeSse(both(provider, blocks, reason)) as server:
        model = build(provider, server)
        asked = await ask(model, tools=True)
        whole = "답을 받음"
        try:
            await ask_whole(support.bound(model, tools=True), QUESTION, None)
        except ValueError as error:
            whole = str(error)
        holds = isinstance(asked.error, ValueError) and "길이 상한" in whole
        result = report(label, holds=holds, pieces=str(asked.error), whole=whole)
        modes = [seen.streams for seen in server.seen]
        current.mark(measured=modes == [True, False], result=f"length: {result}")


class Odd(NamedTuple):
    """이상한 서버가 보낼 응답과 기대하는 결말."""

    answer: Answer
    # 실패 문구에 있어야 할 글. 답을 받아야 하면 빈 글이다.
    words: str
    # 문구가 모델 파일의 칸을 알려야 하는가.
    advised: bool
    attempts: int


def odd_answers() -> dict[str, Odd]:
    call = Call("c1", "search", ('{"query": ', '"환불"}'))
    twice = [
        {"index": 0, "id": "c1", "type": "function"},
        {"index": 0, "id": "c2", "type": "function"},
    ]
    joined = [openai_chunk({"role": "assistant", "content": ""})]
    for head, words in zip(twice, ('{"query": "환불"}', '{"query": "배송"}'), strict=True):
        joined.append(
            openai_chunk(
                {"tool_calls": [{**head, "function": {"name": "search", "arguments": ""}}]}
            )
        )
        joined.append(
            openai_chunk({"tool_calls": [{"index": 0, "function": {"arguments": words}}]})
        )
    joined.append(openai_chunk({}, finish="tool_calls"))
    late = [openai_chunk({"role": "assistant", "content": ""})]
    for head in twice:
        late.append(
            openai_chunk(
                {"tool_calls": [{**head, "function": {"name": "search", "arguments": ""}}]}
            )
        )
    late.append(
        openai_chunk({"tool_calls": [{"index": 0, "function": {"arguments": '{"query": "x"}'}}]})
    )
    late.append(openai_chunk({}, finish="tool_calls"))
    lone = [
        openai_chunk({"role": "assistant", "content": ""}),
        openai_chunk({"content": "답"}),
        b'data: {"choices":[{"index":0,"delta":{"content":"\\ud83d"},"finish_reason":null}]}\n\n',
        openai_chunk({}, finish="stop"),
    ]
    emoji = [
        openai_chunk({"role": "assistant", "content": ""}),
        b'data: {"choices":[{"index":0,"delta":{"content":"\\ud83d"},"finish_reason":null}]}\n\n',
        b'data: {"choices":[{"index":0,"delta":{"content":"\\ude00!"},"finish_reason":null}]}\n\n',
        openai_chunk({}, finish="stop"),
    ]
    return {
        "no_finish": Odd(
            stream(openai_events(THREE)[:-2]), "끝난 이유 없이", advised=True, attempts=3
        ),
        "no_index": Odd(
            stream(openai_events((call,), with_index=False)), "이름 없음", advised=False, attempts=1
        ),
        "same_index": Odd(stream(joined), "올바른 JSON", advised=False, attempts=1),
        "ignores_stream": Odd(
            body(openai_body(THREE)), "조각을 보내지 않았다", advised=True, attempts=1
        ),
        "split_emoji": Odd(stream(emoji), "", advised=False, attempts=1),
        "same_index_late": Odd(stream(late), "올바른 JSON", advised=False, attempts=1),
        "lone_half": Odd(stream(lone), "", advised=False, attempts=1),
        "blank_answer": Odd(
            stream(openai_events((), usage=OPENAI_USAGE)), "빈 글", advised=True, attempts=1
        ),
    }


async def odd(shape: str, case: Odd, rounds: Rounds) -> None:
    label = f"odd.{shape}"
    with rounds.round(label) as current, FakeSse(always(case.answer)) as server:
        screen = shape in ("split_emoji", "lone_half")
        asked = await ask(build("openai", server), tools=True, shown=screen)
        if case.words:
            told = str(asked.error)
            holds = case.words in told and (WHOLE_HINT in told) is case.advised
        else:
            text = "" if asked.reply is None else str(asked.reply.text)
            expected = "답\ufffd" if shape == "lone_half" else "😀!"
            holds = text == expected and "".join(asked.said) == expected
        result = report(
            label,
            holds=holds and len(server.seen) == case.attempts,
            attempts=len(server.seen),
            ending=asked.ending,
            error=None if asked.error is None else str(asked.error)[:160],
            said=asked.said,
        )
        current.mark(measured=streamed(server), result=f"odd: {result}")


async def before(provider: str, status: str, rounds: Rounds) -> None:
    label = f"before.{provider}.{status}"
    if status == "no_head":
        answer = Answer((Reset(),), head=False)
    else:
        answer = refused(provider, int(status), "no")
    expected = 1 if status in ("400", "404") else 3
    with rounds.round(label) as current, FakeSse(always(answer)) as server:
        asked = await ask(build(provider, server))
        attempts = len(server.seen)
        holds = attempts == expected and asked.error is not None and asked.ending != "끊김"
        result = report(
            label,
            holds=holds and kept_secret(provider, asked),
            attempts=attempts,
            ending=asked.ending,
            key_at=asked.key_at,
        )
        current.mark(
            measured=streamed(server) and asked.error is not None, result=f"before: {result}"
        )


CUTS = ("error_event", "error_first", "cut", "reset", "quiet_end", "quiet_chunked", "head_only")
BEFORE_TEXT = ("error_first", "head_only")


def broken(provider: str, kind: str) -> Answer:
    if kind == "head_only":
        return Answer((Reset(),))
    return mid(provider, kind)


async def cut(provider: str, kind: str, who: str, rounds: Rounds) -> None:
    label = f"cut.{provider}.{kind}.{who}"
    good = stream(events(provider, THREE))
    bad = broken(provider, kind)

    def respond(_seen: object, index: int) -> Answer:
        return good if who == "once" and index > 0 else bad

    with rounds.round(label) as current, FakeSse(respond) as server:
        asked = await ask(build(provider, server), shown=who == "shown")
        attempts = len(server.seen)
        if who == "once":
            text = "" if asked.reply is None else str(asked.reply.text)
            holds = attempts == 2 and text == "하나 둘 셋"
        else:
            tries = 1 if who == "shown" and kind not in BEFORE_TEXT else 3
            holds = attempts == tries and asked.ending == "끊김"
        result = report(
            label,
            holds=holds and kept_secret(provider, asked),
            attempts=attempts,
            ending=asked.ending,
            said="".join(asked.said),
            key_at=asked.key_at,
        )
        reached = who != "shown" or kind in BEFORE_TEXT or "".join(asked.said) == "하나 둘 "
        current.mark(measured=streamed(server) and reached, result=f"cut: {result}")


async def silent(provider: str, who: str, rounds: Rounds) -> None:
    label = f"silence.{provider}.{who}"
    head = events(provider, THREE)[: 5 if provider == "anthropic" else 3]
    steps = () if who == "first" else tuple(Send(event) for event in head)
    with rounds.round(label) as current, FakeSse(always(Answer((*steps, Pause(5.0))))) as server:
        started = time.monotonic()
        asked = await ask(build(provider, server), shown=who != "hidden", silence=0.4)
        took = time.monotonic() - started
        attempts = len(server.seen)
        holds = attempts == (1 if who == "shown" else 3) and asked.ending == "끊김"
        await asyncio.sleep(0.05)
        gone = [seen.client_gone_at is not None for seen in server.seen]
        result = report(
            label, holds=holds and all(gone), attempts=attempts, seconds=round(took, 2), closed=gone
        )
        current.mark(measured=streamed(server), result=f"silence: {result}")


async def against_deadline(provider: str, rounds: Rounds) -> None:
    label = f"deadline.{provider}"
    limit = 2.0
    with rounds.round(label) as current, FakeSse(always(Answer((Pause(5.0),)))) as server:
        model = build(provider, server)
        ending = "답을 받음"
        with anyio.move_on_after(limit) as run_limit:
            try:
                await ask_in_pieces(model, QUESTION, None, silence=limit / 2)
            except ResponseCut:
                ending = "끊김"
        if run_limit.cancelled_caught:
            ending = "실행 제한 시간"
        attempts = len(server.seen)
        holds = attempts == 2 and ending == "실행 제한 시간"
        result = report(label, holds=holds, attempts=attempts, ending=ending)
        current.mark(measured=streamed(server), result=f"deadline: {result}")


async def stopped(provider: str, count: int, rounds: Rounds) -> None:
    """첫 글이 닿은 뒤 0~0.6초 사이의 아무 때나 취소한다. 서버는 조각을 10밀리초마다 보낸다."""
    choose = random.Random(20261231)
    body_events = events(provider, (Text(tuple(f"{n} " for n in range(200))),))
    steps = [part for event in body_events for part in (Send(event), Pause(0.01))]
    closed: list[float] = []

    async def one(turn: int, wait: float) -> None:
        label = f"stop.{provider}.{turn}"
        with rounds.round(label) as current, FakeSse(always(Answer(tuple(steps)))) as server:
            said: list[str] = []
            begun = asyncio.Event()

            def say(piece: str) -> None:
                said.append(piece)
                begun.set()

            model = build(provider, server)
            async with anyio.create_task_group() as group:
                group.start_soon(ask_in_pieces, model, QUESTION, say)
                await asyncio.wait_for(begun.wait(), 10)
                await asyncio.sleep(wait)
                asked_at = time.monotonic()
                group.cancel_scope.cancel()
            await asyncio.sleep(0.1)
            seen = server.seen[0]
            gone = seen.client_gone_at
            if gone is not None:
                closed.append((gone - asked_at) * 1000)
            if gone is None:
                how = "닫히지 않음"
            else:
                how = "0.1초 안에 닫힘" if gone - asked_at <= 0.1 else "늦게 닫힘"
            current.mark(measured=len(said) > 0 and not seen.finished, result=f"stop: {how}")

    waits = [choose.random() * 0.6 for _ in range(count)]
    for first in range(0, count, 10):
        turns = range(first, min(first + 10, count))
        await asyncio.gather(*(one(turn, waits[turn]) for turn in turns))
    longest = round(max(closed), 1) if closed else None
    in_time = len(closed) == count and max(closed) <= 100
    report(f"stop.{provider}", holds=in_time, closed=len(closed), longest_ms=longest)


async def blank(provider: str, shape: str, rounds: Rounds) -> None:
    label = f"blank.{provider}.{shape}"
    blocks: tuple[Block, ...] = (Text(("\n", "\n", "답", "입니다")),)
    expected = ["\n\n답", "입니다"]
    if shape == "then_call":
        blocks = (Text(("\n\n",)), Call("c1", "search", ('{"query": "환불"}',)))
        expected = []
    with rounds.round(label) as current, FakeSse(both(provider, blocks)) as server:
        asked = await ask(build(provider, server), tools=True)
        result = report(label, holds=asked.said == expected, said=asked.said, error=asked.error)
        current.mark(measured=streamed(server) and asked.error is None, result=f"blank: {result}")


async def main() -> int:
    rounds = Rounds()
    for provider in PROVIDERS:
        for shape in SAME:
            await same(provider, shape, rounds)
        await length_whole(provider, rounds)
        for shape in ("then_text", "then_call"):
            await blank(provider, shape, rounds)
    for shape in RAW:
        await args(shape, rounds)
    for shape, case in odd_answers().items():
        await odd(shape, case, rounds)
    # 라이브러리의 다시 시도가 0.5초부터 쉬므로 함께 돈다. Anthropic 의 주소는 환경으로 넘기지만
    # 모델은 첫 await 전에 만들어져 섞이지 않는다.
    await asyncio.gather(
        *(
            before(provider, status, rounds)
            for provider in PROVIDERS
            for status in ("400", "404", "429", "500", "529", "no_head")
        )
    )
    for provider in PROVIDERS:
        for kind in CUTS:
            for who in ("shown", "hidden", "once"):
                await cut(provider, kind, who, rounds)
        for who in ("shown", "hidden", "first"):
            await silent(provider, who, rounds)
        await against_deadline(provider, rounds)
        await stopped(provider, 40, rounds)
    print(rounds.summary())
    print(f"어긋남 {len(MISSED)}: {MISSED}")
    return rounds.exit_code() or (1 if MISSED else 0)


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
