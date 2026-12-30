"""스트림까지 감싼 두 모델의 후보(측정이 아니다). `q4_failures.py`·`q8_timeouts.py`·`q9_cancel.py`
가 쓴다.

- `WrappedStreamChat`: 저장소의 `_ModelServerChat` 은 `_generate` 와 `_agenerate` 만 감싼다. 이
  하위 클래스는 같은 바꾸기(`_failure`)를 비동기 스트림에도 건다. 예외는 `except` 밖에서 던져
  `__cause__` 도 `__context__` 도 남지 않는다.
- `ClosingClaude`: `ChatAnthropic` 의 스트림은 yield 에 멈춘 채 닫히면(`aclose`) HTTP 응답을 닫지
  않고 순환 참조 수거에 맡긴다. 이 하위 클래스는 나갈 때 이미 취소된 범위 안에서 안쪽 스트림을 한
  번 더 돌려, 취소가 SDK 의 읽기 안에서 나게 한다. 그러면 SDK 의 `finally` 가 응답을 닫는다.
"""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import aclosing
from typing import override

import anyio
from langchain_anthropic import ChatAnthropic
from langchain_core.callbacks import AsyncCallbackManagerForLLMRun
from langchain_core.messages import BaseMessage
from langchain_core.outputs import ChatGenerationChunk

from agent_os.adapters.openai_compatible import _failure, _ModelServerChat


class WrappedStreamChat(_ModelServerChat):
    @override
    async def _astream(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: AsyncCallbackManagerForLLMRun | None = None,
        **kwargs: object,
    ) -> AsyncIterator[ChatGenerationChunk]:
        key = self._key_source()
        started_with = key()
        failure: Exception
        try:
            async with aclosing(super()._astream(messages, stop, run_manager, **kwargs)) as chunks:
                async for chunk in chunks:
                    yield chunk
            return
        except Exception as error:
            failure = _failure(error, key, started_with, self.openai_api_base)
        raise failure


async def drain(chunks: AsyncIterator[object]) -> None:
    """이미 취소된 범위 안에서 남은 조각을 버리며 돈다. 다음 바이트를 기다리는 자리에서 취소가
    난다."""
    with anyio.CancelScope(shield=True) as scope:
        scope.cancel()
        async for _ in chunks:
            pass


class ClosingClaude(ChatAnthropic):
    @override
    async def _astream(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: AsyncCallbackManagerForLLMRun | None = None,
        **kwargs: object,
    ) -> AsyncIterator[ChatGenerationChunk]:
        chunks = super()._astream(messages, stop, run_manager, **kwargs)
        try:
            async for chunk in chunks:
                yield chunk
        finally:
            await drain(chunks)
