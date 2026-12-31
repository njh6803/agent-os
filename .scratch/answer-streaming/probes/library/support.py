"""답 스트리밍 프로브들이 나눠 쓰는 것(측정이 아니다).

- 모델은 저장소의 어댑터가 만드는 그대로 만든다. Anthropic 은 `chat_anthropic` 을 부르고, 모델 서버
  모델은 어댑터의 `_ModelServerChat` 을 `chat_openai_compatible` 과 같은 인자로 부르되
  `disable_streaming` 과 `stream_usage` 만 사례가 정한다(기본은 "`disable_streaming=True` 를 뺀
  어댑터").
- 도구는 `core/loop.py` 의 `_bind` 로 붙인다.
- 예외는 원인 사슬을 따라 닿는 것까지 펴고, 키가 어느 자리에 있는지 찾는다.

저장소 루트에서 `uv run python <이 폴더>/<프로브>.py` 로 돈다. 지어낸 키와 루프백 서버만 쓴다.
시작할 때 모델 라이브러리가 읽는 환경 변수와 프록시 변수를 지운다.
"""

from __future__ import annotations

import json
import os
import sys
import traceback
from collections.abc import Mapping, Sequence
from pathlib import Path

PREFIXES = ("OPENAI_", "ANTHROPIC_", "LANGSMITH_", "LANGCHAIN_", "LC_", "AGENT_OS_")
PROXIES = {"http_proxy", "https_proxy", "all_proxy", "no_proxy"}


def scrub_environment() -> list[str]:
    names = [n for n in os.environ if n.startswith(PREFIXES) or n.lower() in PROXIES]
    for name in names:
        del os.environ[name]
    return sorted(names)


SCRUBBED = scrub_environment()
ROOT = Path.cwd()
if not (ROOT / "tools" / "probe_kit.py").is_file():
    raise SystemExit("저장소 루트에서 돈다")
sys.path.insert(0, str(ROOT))

from langchain_anthropic import ChatAnthropic  # noqa: E402
from langchain_core.language_models import BaseChatModel  # noqa: E402
from langchain_core.messages import AIMessage, AIMessageChunk, BaseMessage  # noqa: E402
from langchain_core.messages.utils import message_chunk_to_message  # noqa: E402

from agent_os.adapters.anthropic import chat_anthropic  # noqa: E402
from agent_os.adapters.openai_compatible import (  # noqa: E402
    KeySource,
    _ModelServerChat,
    own_client,
)
from agent_os.core.loop import _bind  # noqa: E402
from agent_os.core.ports import ToolSpec  # noqa: E402
from agent_os.sdk import PluginName  # noqa: E402

KEY = "probe-key-0123456789"
MODEL_ID = "requested-model-id"
SPECS = (
    ToolSpec(
        name="search",
        server=PluginName("kb"),
        description="문서를 찾는다",
        input_schema={
            "type": "object",
            "properties": {"query": {"type": "string"}, "limit": {"type": "integer"}},
        },
    ),
)


def claude(root_url: str, max_tokens: int | None = None) -> ChatAnthropic:
    """저장소의 어댑터가 만드는 Anthropic 모델. 주소와 키는 환경으로 넘긴다."""
    os.environ["ANTHROPIC_API_URL"] = root_url
    os.environ["ANTHROPIC_API_KEY"] = KEY
    return chat_anthropic(MODEL_ID, max_tokens, None)


def server_model(
    v1_url: str,
    *,
    disable_streaming: object = False,
    kind: type[_ModelServerChat] = _ModelServerChat,
    **more: object,
) -> _ModelServerChat:
    """`chat_openai_compatible` 과 같은 인자. `disable_streaming` 과 덧붙인 인자만 다르다."""
    return kind(
        model=MODEL_ID,
        base_url=v1_url,
        api_key=KeySource("PROBE_KEY", {"PROBE_KEY": KEY}),
        http_async_client=own_client(),
        max_completion_tokens=None,
        temperature=None,
        use_responses_api=False,
        disable_streaming=disable_streaming,
        openai_proxy=None,
        output_version=None,
        **more,
    )


def bound(model: BaseChatModel, *, tools: bool):
    return _bind(model, SPECS if tools else ())


def summed(chunks: Sequence[BaseMessage]) -> AIMessageChunk:
    """조각을 앞에서부터 더한다."""
    total: AIMessageChunk | None = None
    for chunk in chunks:
        if not isinstance(chunk, AIMessageChunk):
            raise TypeError(f"조각이 아니다: {type(chunk).__name__}")
        total = chunk if total is None else total + chunk
    if total is None:
        raise ValueError("조각이 없다")
    return total


def as_message(chunk: AIMessageChunk) -> AIMessage:
    message = message_chunk_to_message(chunk)
    assert type(message) is AIMessage
    return message


def facts(message: AIMessage) -> dict[str, object]:
    return {
        "text": str(message.text),
        "tool_calls": [
            {"id": c["id"], "name": c["name"], "args": c["args"]} for c in message.tool_calls
        ],
        "invalid_tool_calls": [
            {"id": c["id"], "name": c["name"], "args": c["args"]}
            for c in message.invalid_tool_calls
        ],
        "usage_metadata": message.usage_metadata,
        "response_metadata": message.response_metadata,
        "content": message.content,
        "additional_kwargs": message.additional_kwargs,
        "id": message.id,
    }


def differences(left: Mapping[str, object], right: Mapping[str, object]) -> dict[str, object]:
    """값이 다른 칸마다 `[ainvoke 쪽, astream 쪽]`. 한쪽에만 있는 칸은 다른 쪽이 없음이다."""
    keys = [*left, *(key for key in right if key not in left)]
    return {key: [left.get(key), right.get(key)] for key in keys if left.get(key) != right.get(key)}


def chain(error: BaseException) -> list[BaseException]:
    """`__cause__` 와 `__context__` 를 따라 닿는 예외 전부. 맨 위가 처음이다."""
    found: list[BaseException] = []
    queue = [error]
    while queue:
        current = queue.pop(0)
        if any(current is known for known in found):
            continue
        found.append(current)
        queue.extend(e for e in (current.__cause__, current.__context__) if e is not None)
    return found


def name_of(error: BaseException) -> str:
    return f"{type(error).__module__.split('.')[0]}.{type(error).__name__}"


def request_of(owner: object) -> object:
    """예외나 응답이 쥔 요청. httpx 는 요청이 붙지 않은 예외의 `request` 에서 예외를 낸다."""
    try:
        return getattr(owner, "request", None)
    except RuntimeError:
        return None


def leaks(error: BaseException, secret: str = KEY) -> list[str]:
    """키가 실린 자리. 글(`str`, 트레이스백)과, 예외가 쥔 요청의 헤더와 본문."""
    places: list[str] = []
    if secret in "".join(traceback.format_exception(error)):
        places.append("traceback text")
    for position, item in enumerate(chain(error)):
        label = "top" if position == 0 else f"chain[{position}]"
        if secret in str(item):
            places.append(f"{label}.str")
        for holder, owner in (
            ("request", item),
            ("response.request", getattr(item, "response", None)),
        ):
            headers = getattr(request_of(owner), "headers", None)
            if headers is not None and any(secret in value for value in headers.values()):
                places.append(f"{label}.{holder}.headers")
        if secret in repr(getattr(item, "body", None)):
            places.append(f"{label}.body")
    return places


def described(error: BaseException) -> dict[str, object]:
    return {
        "raised": name_of(error),
        "bases": [
            f"{b.__module__.split('.')[0]}.{b.__name__}"
            for b in type(error).__mro__[1:6]
            if b not in (Exception, BaseException, object)
        ],
        "status": getattr(error, "status_code", None),
        "text": str(error)[:300],
        "chain": [name_of(item) for item in chain(error)[1:]],
        "key_at": leaks(error),
    }


def show(case: str, **values: object) -> None:
    print(json.dumps({"case": case, **values}, ensure_ascii=False, default=str), flush=True)
