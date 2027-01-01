"""Anthropic 모델. 어댑터는 langchain-anthropic 패키지 자체이고 여기는 조립 재료만 둔다.

`chat_anthropic` 이 모델 매니페스트의 칸(`model_id`, `max_tokens`, `temperature`)으로
`ChatAnthropic` 하나를 만든다. 제공사로 가르는 것은 모델 소스(`adapters/models.py`)의 몫이고,
만들기는 키도 네트워크도 요구하지 않는다(ADR 0040).

조금씩 받는 길(`_astream`)만 감싼다(ADR 0075). 응답이 시작된 뒤의 실패, 곧 스트림 안의 오류
이벤트(상태 코드 200 의 `APIStatusError`)와 전송 오류(`httpx2.TransportError`)를 `ResponseCut` 으로
바꿔 core 가 다시 부르게 한다. 시작되기 전의 실패(상태 오류, 연결 실패)는 라이브러리가 이미 다시
시도한 것이라 그대로 올린다. SDK 는 시작 전의 전송 오류를 자기 예외(`APIConnectionError`)로 감싸므로
여기의 전송 오류는 시작 뒤의 것이다(실제 판의 동작은 어댑터 시험이 고정한다). 예외 하나는 오류
상태의 본문을 읽다 끊긴 것이다. SDK 가 감싸지 않아 `ResponseCut` 이 되어 다시 부른다(SDK 코드를
읽었고 재현하지 않았다. 드물고 잃는 것은 요청 몇 번이라 막지 않는다).

API 키는 ChatAnthropic이 환경에서 스스로 읽는다. 이 모듈은 키 값을 읽지도 보관하지도 않는다(원칙
V). 키가 없는 것은 만들 때가 아니라 첫 호출에서 드러난다. 접속 확인(`adapters/model_check.py`)은
같은 인자로 만든 모델 객체가 든 키를 확인하는 클라이언트에 넘긴다. 확인이 환경 변수를 따로 읽어
주소와 키의 규칙을 다시 짓지 않게 하려는 것이고, 그 값을 이벤트나 로그나 글에 싣지는 않는다.
"""

from __future__ import annotations

from collections.abc import AsyncIterator
from typing import override

import anthropic
import httpx2
from langchain_anthropic import ChatAnthropic
from langchain_core.callbacks import AsyncCallbackManagerForLLMRun
from langchain_core.messages import BaseMessage
from langchain_core.outputs import ChatGenerationChunk

from agent_os.core.ports import ResponseCut
from agent_os.core.receiving import closing

MAX_TOKENS = 16000


class _Claude(ChatAnthropic):
    """응답이 시작된 뒤의 실패를 `ResponseCut` 으로 바꾸는 `ChatAnthropic`."""

    @override
    async def _astream(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: AsyncCallbackManagerForLLMRun | None = None,
        **kwargs: object,
    ) -> AsyncIterator[ChatGenerationChunk]:
        # 상위 메서드가 이 칸을 따로 받아, kwargs 째 넘기면 타입이 맞지 않는다.
        usage = kwargs.pop("stream_usage", None)
        usage = usage if isinstance(usage, bool) else None
        inner = super()._astream(messages, stop, run_manager, stream_usage=usage, **kwargs)
        failure: Exception
        try:
            async with closing(inner) as chunks:
                async for chunk in chunks:
                    yield chunk
            return
        except anthropic.APIStatusError as error:
            if error.status_code != 200:
                raise
            failure = ResponseCut(f"모델의 응답 도중에 오류가 왔다: {error}")
        except httpx2.TransportError as error:
            failure = ResponseCut(f"모델의 응답이 도중에 끊겼다: {type(error).__name__}")
        raise failure


def chat_anthropic(
    model_id: str, max_tokens: int | None, temperature: float | None
) -> ChatAnthropic:
    """`max_tokens` 가 없으면 `MAX_TOKENS` 를, `temperature` 가 없으면 제공사 기본값을 쓴다."""
    # pyright strict는 pydantic 별칭 필드를 별칭 이름으로만 받고, Field(None, alias=...)의
    # 위치 기본값을 기본값으로 보지 않는다. 그래서 별칭으로 부르고 timeout·stop을 명시한다.
    tokens = MAX_TOKENS if max_tokens is None else max_tokens
    if temperature is None:
        return _Claude(model_name=model_id, max_tokens_to_sample=tokens, timeout=None, stop=None)
    return _Claude(
        model_name=model_id,
        max_tokens_to_sample=tokens,
        temperature=temperature,
        timeout=None,
        stop=None,
    )
