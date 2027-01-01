"""모델의 답을 받는다. 조금씩 받은 조각을 더해 응답 하나로 만들고, 두 방식이 함께 지나는 판정을
건다(ADR 0075, answer-streaming 명세 "모델의 답을 조금씩 받는다").

조금씩 받는 것이 기본이고 모델 매니페스트의 `receive = "whole"` 만 한꺼번에 받는다. 받은 조각은
기다림 없이 더하므로 받는 도중의 취소는 늘 다음 조각을 기다리는 자리에 온다. 그 자리의 취소에서 두
제공사 어댑터는 모델 서버와의 연결을 닫는다. 다시 부르기 전의 쉼에 온 취소는 닫을 연결이 없다.

응답이 시작된 뒤에 끊긴 것(`ResponseCut`)만 다시 부른다. 쉼과 다시 부른 횟수는 모델 호출 하나의
안이라 트레이스에 남지 않는다. 거절(깨진 인자, 길이 상한의 도구 호출, 빈 답)은 같은 요청을 다시
보내도 같을 수 있어 다시 부르지 않는다.
"""

from __future__ import annotations

from collections.abc import AsyncGenerator, AsyncIterator, Callable, Sequence
from contextlib import asynccontextmanager
from dataclasses import dataclass

import anyio
from langchain_core.language_models import LanguageModelInput
from langchain_core.messages import AIMessage, AIMessageChunk, BaseMessage
from langchain_core.runnables import Runnable

from agent_os.core.handle import Draft, RunHandle
from agent_os.core.model import (
    added_chunks,
    finish_reason,
    joined_reply,
    mended_reply,
    read_reply,
)
from agent_os.core.ports import ResponseCut
from agent_os.sdk import ModelReceive

# 끊긴 응답을 다시 부르기 전에 쉬는 시간(초). 수가 곧 다시 부르는 횟수다. 횟수와 첫 간격은 두
# 제공사의 라이브러리가 응답이 시작되기 전의 실패에 쓰는 값과 같다(두 번 더, 처음 0.5초).
RETRY_PAUSES: tuple[float, ...] = (0.5, 1.0)

_WHOLE_HINT = '모델 파일에 receive = "whole" 을 적으면 답을 한꺼번에 받는다'

# 조각 하나 없이 닫힌 응답에 langchain-core 의 `astream` 이 던지는 글. 어댑터의 `_astream` 밖에서
# 던져져 어댑터는 보지 못한다. 라이브러리가 글을 바꾸면 `tests/core/test_run.py` 의 "조각 하나
# 없이" 시험이 빨개진다.
_NO_CHUNKS = "No generation chunks were returned"


@dataclass(frozen=True)
class Receiving:
    """이 실행의 모델 호출이 답을 받는 방식. `silence` 는 다음 조각을 기다리는 시간의 끝(초)이고
    한꺼번에 받을 때는 쓰지 않는다. `stopped` 는 사람이 실행을 멈췄는가이고, 멈춘 뒤에 끊긴
    응답은 다시 부르지 않는다."""

    mode: ModelReceive
    silence: float
    stopped: Callable[[], bool] = lambda: False


async def receive(
    model: Runnable[LanguageModelInput, AIMessage],
    messages: Sequence[BaseMessage],
    receiving: Receiving,
    handle: RunHandle | None = None,
) -> AIMessage:
    """모델을 한 번 부른다. 돌려주는 것은 온전한 응답 하나다.

    `handle` 은 이 호출의 글을 화면에 보일 때만 준다. 글이 나간 뒤에 끊긴 응답은 다시 부르지 않고
    실패다 — 다시 부르면 화면의 글과 다른 글이 온다.
    """
    if receiving.mode is ModelReceive.WHOLE:
        reply = mended_reply(read_reply(await model.ainvoke(list(messages))))
        draft = _new_draft(handle)
        if draft is not None:
            draft.add(reply.text)
            _finish(draft, reply)
        return reply
    for pause in RETRY_PAUSES:
        draft = _new_draft(handle)
        try:
            return await _in_pieces(model, messages, receiving.silence, draft)
        except ResponseCut:
            if draft is not None and draft.shown:
                raise
            await anyio.sleep(pause)
            # 쉼 앞이 아니라 뒤에서 본다. 취소를 막아 둔 코드는 쉼이 끝날 때까지 돌고, 그 사이에
            # 중지를 받아들였을 수 있다.
            if receiving.stopped():
                raise
    return await _in_pieces(model, messages, receiving.silence, _new_draft(handle))


def _new_draft(handle: RunHandle | None) -> Draft | None:
    return None if handle is None else handle.draft()


def _finish(draft: Draft, reply: AIMessage) -> None:
    """답을 낸 호출의 글을 닫는다. 도구를 요청한 답의 글은 중간 글이라 든 글에서 뺀다."""
    draft.flush()
    if reply.tool_calls:
        draft.set_aside()


@asynccontextmanager
async def closing[T](stream: AsyncIterator[T]) -> AsyncGenerator[AsyncIterator[T]]:
    """나갈 때 스트림을 그 자리에서 닫는다. langchain 은 `AsyncIterator` 를 돌려준다고만 적는다."""
    try:
        yield stream
    finally:
        if isinstance(stream, AsyncGenerator):
            await stream.aclose()


async def _in_pieces(
    model: Runnable[LanguageModelInput, AIMessage],
    messages: Sequence[BaseMessage],
    silence: float,
    draft: Draft | None,
) -> AIMessage:
    """조각을 한 번 받는다. 받는 도중이나 읽다가 실패하면(취소 포함) 보인 글을 버린다."""
    try:
        reply = await _collect(model, messages, silence, draft)
    except BaseException:
        if draft is not None:
            draft.discard()
        raise
    if draft is not None:
        _finish(draft, reply)
    return reply


async def _collect(
    model: Runnable[LanguageModelInput, AIMessage],
    messages: Sequence[BaseMessage],
    silence: float,
    draft: Draft | None,
) -> AIMessage:
    """조각을 끝까지 받아 한 번에 더한다. 끝난 이유가 왔는지를 글이 비었는지보다 먼저 본다."""
    received: list[AIMessageChunk] = []
    async with closing(model.astream(list(messages))) as pieces:
        while True:
            piece: AIMessage | None = None
            try:
                with anyio.move_on_after(silence) as gap:
                    piece = await anext(pieces, None)
            except ValueError as error:
                if not received and str(error) == _NO_CHUNKS:
                    message = f"모델이 조각 하나 보내지 않고 응답을 끝냈다. {_WHOLE_HINT}"
                    raise ValueError(message) from None
                raise
            if gap.cancelled_caught:
                raise ResponseCut(f"모델이 {silence:g}초 동안 아무것도 보내지 않았다")
            if piece is None:
                break
            if not isinstance(piece, AIMessageChunk):
                raise TypeError(f"모델이 조각이 아닌 것을 보냈다: {type(piece).__name__}")
            received.append(piece)
            if draft is not None:
                draft.add(piece.text)
    whole = added_chunks(received) if received else None
    if whole is None or finish_reason(whole) is None:
        raise ResponseCut(
            "모델의 응답이 끝난 이유 없이 끝났다. 모델 서버가 끝난 이유(finish_reason)를 보내지 "
            f"않으면 {_WHOLE_HINT}"
        )
    return read_reply(joined_reply(whole), advice=_WHOLE_HINT)
