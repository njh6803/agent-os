"""시험이 나눠 쓰는 가짜 모델 `tests/fake_chat_model.py` 의 시험.

가짜 모델이 한꺼번에 받을 때(`ainvoke`)와 조금씩 받을 때(`astream`) 다르게 움직이면, 모델을 조금씩
받게 바꾼 뒤의 시험은 제품이 틀려도 초록일 수 있다(answer-streaming 티켓 01). 그래서 가짜가 정한
것과 이은 가짜가 하는 일을 두 방식 모두에서 본다.
"""

from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable, Iterator

import pytest
from langchain_core.messages import AIMessage, AIMessageChunk
from langchain_core.messages.tool import invalid_tool_call, tool_call
from tests.fake_chat_model import (
    Ending,
    Failure,
    FakeChatModel,
    Gate,
    GatedModel,
    HookedModel,
    Reply,
    SleepyModel,
)

QUESTION = "질문"
# 시간을 재지 않는 자리의 상한. 문이 열리지 않거나 멈춤이 풀리지 않으면 시험이 멈추지 않고 빨갛다.
NEVER = 5.0

type Receive = Callable[[FakeChatModel], Awaitable[AIMessage]]


async def _whole(model: FakeChatModel) -> AIMessage:
    return await model.ainvoke(QUESTION)


async def _chunks(model: FakeChatModel) -> list[AIMessageChunk]:
    return [chunk async for chunk in model.astream(QUESTION)]


async def _in_pieces(model: FakeChatModel) -> AIMessage:
    """조금씩 받은 조각을 차례로 이은 것."""
    first, *rest = await _chunks(model)
    for chunk in rest:
        first += chunk
    return first


both_ways = pytest.mark.parametrize("receive", [_whole, _in_pieces], ids=["한꺼번에", "조금씩"])


def _model(*replies: object) -> FakeChatModel:
    return FakeChatModel(messages=iter(replies))


def _texts(chunks: list[AIMessageChunk]) -> list[str]:
    """글이 든 조각의 글만. 끝을 알리는 빈 조각은 뺀다."""
    return [chunk.text for chunk in chunks if chunk.text]


FULL = AIMessage(
    content="두 수를 더합니다.\n잠시만요.",
    tool_calls=[
        tool_call(name="add", args={"a": 2, "b": "셋"}, id="c1"),
        tool_call(name="mul", args={}, id="c2"),
    ],
    usage_metadata={"input_tokens": 7, "output_tokens": 3, "total_tokens": 10},
    response_metadata={"model_name": "fake-model"},
)


@pytest.mark.parametrize(
    "message",
    [
        FULL,
        AIMessage(content="답"),
        AIMessage(content=""),
        AIMessage(content="", tool_calls=[tool_call(name="add", args={"a": 1}, id="c1")]),
    ],
    ids=["모두", "글만", "빈_글", "도구만"],
)
async def test_조금씩_받아_이은_것이_한꺼번에_받은_것과_같다(message: AIMessage) -> None:
    whole = await _whole(_model(message))
    joined = await _in_pieces(_model(message))

    assert joined.text == whole.text == message.content
    assert joined.tool_calls == whole.tool_calls == message.tool_calls
    assert joined.invalid_tool_calls == whole.invalid_tool_calls == []
    assert joined.usage_metadata == whole.usage_metadata == message.usage_metadata
    assert joined.response_metadata == whole.response_metadata


async def test_정한_모델_이름과_토큰_수와_끝난_이유가_두_방식에_실린다() -> None:
    reply = AIMessage(
        content="답",
        usage_metadata={"input_tokens": 5, "output_tokens": 2, "total_tokens": 7},
        response_metadata={"model_name": "m-1", "stop_reason": "max_tokens"},
    )

    for receive in (_whole, _in_pieces):
        received = await receive(_model(reply))
        assert received.response_metadata == {"model_name": "m-1", "stop_reason": "max_tokens"}
        assert received.usage_metadata == reply.usage_metadata


@both_ways
@pytest.mark.parametrize(
    ("message", "finish_reason"),
    [
        (AIMessage(content="답"), "stop"),
        (AIMessage(content="", tool_calls=[tool_call(name="add", args={}, id="c")]), "tool_calls"),
    ],
    ids=["글", "도구"],
)
async def test_끝난_이유를_정하지_않으면_가짜가_붙인다(
    receive: Receive, message: AIMessage, finish_reason: str
) -> None:
    """시험이 정하지 않았으면 온전한 응답이어야 한다. 끝난 이유 없는 응답은 조금씩 받게 되면
    끊긴 응답이 된다. 모델 이름과 토큰 수는 붙이지 않는다."""
    received = await receive(_model(message))

    assert received.response_metadata == {"finish_reason": finish_reason}
    assert received.usage_metadata is None


@both_ways
async def test_끝난_이유가_없는_답을_낼_수_있다(receive: Receive) -> None:
    message = AIMessage(content="답", response_metadata={"model_name": "m"})

    received = await receive(_model(Reply(message, ending=Ending.UNFINISHED)))

    assert received.text == "답"
    assert received.response_metadata == {"model_name": "m"}


async def test_글이_비고_끝난_이유가_없어도_조각은_하나_온다() -> None:
    """조각 하나 없이 닫힌 응답과 갈린다. 명세는 앞의 것을 다시 부르고 뒤의 것을 한 번만
    부른다."""
    chunks = await _chunks(_model(Reply(AIMessage(content=""), ending=Ending.UNFINISHED)))

    assert chunks
    assert all(not chunk.text and not chunk.response_metadata for chunk in chunks)


async def test_조각이_하나도_없는_답은_조금씩_받으면_라이브러리의_예외다() -> None:
    with pytest.raises(ValueError, match="No generation chunks"):
        await _chunks(_model(Reply(AIMessage(content=""), ending=Ending.NO_CHUNKS)))


async def test_조각이_하나도_없는_답은_한꺼번에_받으면_끝난_이유_없는_빈_답이다() -> None:
    received = await _whole(_model(Reply(AIMessage(content=""), ending=Ending.NO_CHUNKS)))

    assert (received.text, received.response_metadata, received.tool_calls) == ("", {}, [])


@pytest.mark.parametrize(
    "message",
    [
        AIMessage(content="답"),
        AIMessage(content="", tool_calls=[tool_call(name="add", args={}, id="c1")]),
        AIMessage(content="", invalid_tool_calls=[invalid_tool_call(name="add", args="x")]),
    ],
    ids=["글", "도구", "깨진_도구"],
)
def test_조각이_없다면서_낼_것을_적으면_거절한다(message: AIMessage) -> None:
    with pytest.raises(ValueError, match="조각이 없는 답"):
        Reply(message, ending=Ending.NO_CHUNKS)


def test_블록_목록인_글은_거절한다() -> None:
    """조각으로 내면 글 블록만 남아 두 방식이 달라진다."""
    with pytest.raises(ValueError, match="문자열"):
        Reply(AIMessage(content=[{"type": "text", "text": "답"}]))


async def test_덜_온_인자는_이어_붙이면_라이브러리가_고쳐_읽는다() -> None:
    """가짜가 두 방식을 같게 하지 못하는 자리다. 서버가 보낸 조각을 잇는 실제 모델도 같다."""
    broken = AIMessage(
        content="", invalid_tool_calls=[invalid_tool_call(name="add", args='{"a": 1', id="c1")]
    )

    whole = await _whole(_model(broken))
    joined = await _in_pieces(_model(broken))

    assert (whole.tool_calls, len(whole.invalid_tool_calls)) == ([], 1)
    assert [call["args"] for call in joined.tool_calls] == [{"a": 1}]


async def test_나눌_자리를_정하지_않으면_공백_뒤에서_나누고_공백과_줄바꿈이_남는다() -> None:
    chunks = await _chunks(_model(AIMessage(content="  첫 줄\n\n둘째  줄 ")))

    assert _texts(chunks) == ["  ", "첫 ", "줄\n\n", "둘째  ", "줄 "]


async def test_정한_자리에서_글을_나눈다() -> None:
    pieces = ["첫", " 줄\n", "\n", "둘째"]

    chunks = await _chunks(_model(Reply(AIMessage(content="첫 줄\n\n둘째"), pieces=pieces)))

    assert _texts(chunks) == pieces


async def test_그림글자를_반쪽씩_나눠_보낼_수_있다() -> None:
    """모델 서버가 반쪽을 따로 보내는 모양이다. 한꺼번에 받으면 하나로 온다."""
    reply = Reply(AIMessage(content="웃음 😀"), pieces=["웃음 ", "\ud83d", "\ude00"])

    chunks = await _chunks(_model(reply))
    whole = await _whole(_model(reply))

    assert _texts(chunks) == ["웃음 ", "\ud83d", "\ude00"]
    assert whole.text == "웃음 😀"


def test_나눈_조각을_이은_것이_글과_다르면_거절한다() -> None:
    with pytest.raises(ValueError, match="조각을 이은 글"):
        Reply(AIMessage(content="답이다"), pieces=["답"])


@pytest.mark.parametrize("where", [-1, 4], ids=["앞", "뒤"])
def test_문이나_예외의_자리가_조각_밖이면_거절한다(where: int) -> None:
    """닿지 않는 자리의 문과 예외는 아무 일도 하지 않아 시험이 재지 않고 초록이 된다. 글 조각 둘과
    끝을 알리는 조각 하나라 자리는 0부터 3(끝난 뒤)까지다."""
    message = AIMessage(content="하나 둘")

    with pytest.raises(ValueError, match="자리"):
        Reply(message, gates={where: Gate()})
    with pytest.raises(ValueError, match="자리"):
        Reply(message, failure=Failure(RuntimeError(), after=where))
    Reply(message, gates={3: Gate()}, failure=Failure(RuntimeError(), after=0))


async def test_도구_호출의_인자는_원래_글이_조각에_남는다() -> None:
    """깨진 인자를 라이브러리가 고쳐 읽더라도 서버가 보낸 글은 조각에 그대로 있다."""
    broken = AIMessage(
        content="",
        invalid_tool_calls=[invalid_tool_call(name="add", args='{"a": ', id="c1", error="깨짐")],
    )

    chunks = await _chunks(_model(broken))

    raw = [part["args"] or "" for chunk in chunks for part in chunk.tool_call_chunks]
    assert "".join(raw) == '{"a": '


@both_ways
async def test_고칠_수_없는_인자는_두_방식_모두_깨진_호출로_온다(receive: Receive) -> None:
    broken = AIMessage(
        content="", invalid_tool_calls=[invalid_tool_call(name="add", args="nope", id="c1")]
    )

    received = await receive(_model(broken))

    assert received.tool_calls == []
    assert [(c["name"], c["args"]) for c in received.invalid_tool_calls] == [("add", "nope")]


async def _opened_later(
    receive: Receive, model: FakeChatModel, gate: Gate
) -> tuple[bool, AIMessage]:
    """문 앞까지 간 것을 본 뒤에 연다. 앞의 값은 문을 열기 전에 이미 끝났는지다."""
    async with asyncio.timeout(NEVER):
        task = asyncio.ensure_future(receive(model))
        await gate.reached.wait()
        done_before = task.done()
        gate.open()
        return done_before, await task


@both_ways
@pytest.mark.parametrize("before", [0, 1], ids=["첫_조각_앞", "둘째_조각_앞"])
async def test_정한_조각_앞의_문에서_기다린다(receive: Receive, before: int) -> None:
    gate = Gate()
    reply = Reply(AIMessage(content="하나 둘"), gates={before: gate})

    done_before, received = await _opened_later(receive, _model(reply), gate)

    assert not done_before
    assert received.text == "하나 둘"


async def test_문_앞의_조각까지는_이미_받았다() -> None:
    gate = Gate()
    model = _model(Reply(AIMessage(content="하나 둘"), gates={1: gate}))

    async with asyncio.timeout(NEVER):
        stream = model.astream(QUESTION)
        first = await anext(stream)
        second = asyncio.ensure_future(anext(stream))
        await gate.reached.wait()
        waiting = not second.done()
        gate.open()
        rest = await second

    assert (first.text, waiting, rest.text) == ("하나 ", True, "둘")


@both_ways
@pytest.mark.parametrize("after", [0, 1], ids=["첫_조각_전", "한_조각_뒤"])
async def test_정한_자리에서_정한_예외를_낸다(receive: Receive, after: int) -> None:
    error = ConnectionResetError("끊겼다")
    reply = Reply(AIMessage(content="하나 둘"), failure=Failure(error, after=after))

    with pytest.raises(ConnectionResetError) as raised:
        await receive(_model(reply))

    assert raised.value is error


async def test_예외_앞의_조각은_받는다() -> None:
    model = _model(Reply(AIMessage(content="하나 둘"), failure=Failure(RuntimeError(), after=1)))
    received: list[str] = []

    with pytest.raises(RuntimeError):
        async for chunk in model.astream(QUESTION):
            received.append(chunk.text)

    assert received == ["하나 "]


def _failing() -> Iterator[object]:
    raise RuntimeError("API down")
    yield


@both_ways
async def test_대본이_던진_예외는_그대로_나온다(receive: Receive) -> None:
    with pytest.raises(RuntimeError, match="API down"):
        await receive(FakeChatModel(messages=_failing()))


@both_ways
async def test_대본이_바닥나면_그렇다고_말한다(receive: Receive) -> None:
    with pytest.raises(RuntimeError, match="대본이 끝났다"):
        await receive(_model())


@both_ways
async def test_대본의_답을_차례로_낸다(receive: Receive) -> None:
    model = _model("첫째", AIMessage(content="둘째"))

    assert [(await receive(model)).text, (await receive(model)).text] == ["첫째", "둘째"]


@both_ways
async def test_받은_요청의_메시지와_붙은_도구를_남긴다(receive: Receive) -> None:
    model = _model("답")
    bound = model.bind_tools([{"name": "add"}, {"name": "mul"}])

    await receive(model)

    assert bound is model
    assert (model.binds, model.bound) == (1, [["add", "mul"]])
    assert model.calls == 1
    assert [[m.content for m in sent] for sent in model.received] == [[QUESTION]]


@both_ways
async def test_문을_둔_모델은_문이_열릴_때까지_답하지_않는다(receive: Receive) -> None:
    model = GatedModel(messages=iter(["답"]))

    async with asyncio.timeout(NEVER):
        task = asyncio.ensure_future(receive(model))
        await model.waiting.wait()
        done_before = task.done()
        model.gate.set()
        received = await task

    assert (done_before, received.text) == (False, "답")


@both_ways
async def test_잠자는_모델은_답하기_전에_잔다(receive: Receive) -> None:
    """시간을 재지 않는다. 자는 시간보다 짧은 기한이 끊는 것을 본다."""
    model = SleepyModel(messages=iter(["답"]), delay=NEVER * 2)

    with pytest.raises(TimeoutError):
        async with asyncio.timeout(0.5):
            await receive(model)

    assert model.calls == 1


@both_ways
async def test_훅을_둔_모델은_정한_차례의_호출_앞에서_훅을_부른다(receive: Receive) -> None:
    seen: list[int] = []

    async def note() -> None:
        seen.append(model.calls)

    model = HookedModel(messages=iter(["첫째", "둘째", "셋째"]), hooks={1: note})

    for _ in range(3):
        await receive(model)

    assert seen == [2]


@both_ways
async def test_훅이_던진_예외는_호출의_실패이고_대본을_쓰지_않는다(receive: Receive) -> None:
    async def fail() -> None:
        raise RuntimeError("모델이 답하지 못했다")

    model = HookedModel(messages=iter(["답"]), hooks={0: fail})

    with pytest.raises(RuntimeError, match="답하지 못했다"):
        await receive(model)

    assert (await receive(model)).text == "답"
