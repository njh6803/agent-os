"""ChatModel(모델 소스가 만든 모델)이 돌려준 것을 우리 타입으로 바꾸는 경계.

langchain의 AIMessage는 루프 밖으로 나가지 않는다(CODING_STANDARDS "서드파티는 경계에서 감싼다").
조금씩 받은 조각을 한꺼번에 받은 것과 같은 메시지로 바꾸는 것(`joined_reply`)과, 두 방식의 응답이
함께 지나는 거절(`read_reply`)도 여기 있다.
"""

from __future__ import annotations

import json
from collections.abc import Mapping, Sequence
from dataclasses import dataclass

from langchain_core.messages import AIMessage, AIMessageChunk
from langchain_core.messages.ai import UsageMetadata, add_ai_message_chunks
from langchain_core.messages.tool import ToolCall as LangchainToolCall
from pydantic import TypeAdapter

from agent_os.sdk import LlmCalled, ToolCall

# 답의 길이 상한에 걸려 끝났다는 뜻의 이유. 앞의 하나가 OpenAI 호환이고 뒤의 둘이 Anthropic 이다.
_LENGTH_REASONS = frozenset({"length", "max_tokens", "model_context_window_exceeded"})

_OBJECT = TypeAdapter(dict[str, object])


@dataclass(frozen=True)
class ModelReply:
    model: str
    text: str
    input_tokens: int
    output_tokens: int
    tool_calls: tuple[ToolCall, ...]


def reply_from(message: AIMessage) -> ModelReply:
    """모델의 응답을 우리 타입으로 바꾼다. 바꾸지 못하는 응답은 여기서 거절한다.

    인자가 올바른 JSON이 아닌 도구 호출은 라이브러리가 비스트리밍 응답에서 예외 없이 `tool_calls`
    에서 빼 `invalid_tool_calls` 에 넣는다. 그대로 읽으면 루프가 그 응답을 빈 최종 답으로 받으므로,
    멀쩡한 호출이 섞여 있어도 응답 전체를 거절한다. 문구는 도구 이름만 든다. 깨진 인자의 글과
    라이브러리의 `error` 글은 서버가 보낸 글을 되울릴 수 있어 싣지 않는다. 도구 이름도 서버가 정한
    값이지만 어느 도구였는지가 실패 내용의 쓸모라 싣는다. 이름에 키를 실어 보내는 서버는 가리지
    않는다(`.scratch/local-model/spec.md`).
    """
    if message.invalid_tool_calls:
        raise _broken_calls([call["name"] for call in message.invalid_tool_calls])
    usage = message.usage_metadata
    return ModelReply(
        model=_model_name(message),
        text=message.text,
        input_tokens=usage["input_tokens"] if usage is not None else 0,
        output_tokens=usage["output_tokens"] if usage is not None else 0,
        tool_calls=tuple(
            ToolCall(id=call["id"] or "", name=call["name"], args=call["args"])
            for call in message.tool_calls
        ),
    )


def read_reply(message: AIMessage, *, advice: str = "") -> AIMessage:
    """에이전트의 모델 호출이 받은 온전한 응답의 판정. 두 방식이 함께 지난다.

    거절한 것은 다시 부르지 않는다. `advice` 는 빈 답의 문구 끝에 붙일 안내이고 조금씩 받을 때만
    준다. 빈 답은 글이 없거나 공백뿐이고 도구 호출도 없이 끝난 응답이다 — 답 없이 끝나는 것보다
    실패 안내가 낫다. 대화 요약은 이 판정을 지나지 않는다(빈 요약의 실패는 `continuation.py`).
    """
    if message.invalid_tool_calls:
        raise _broken_calls([call["name"] for call in message.invalid_tool_calls])
    if message.tool_calls and finish_reason(message) in _LENGTH_REASONS:
        names = ", ".join(call["name"] for call in message.tool_calls)
        raise ValueError(f"답의 길이 상한에 걸려 도구 호출이 잘렸을 수 있다: {names}")
    if not message.tool_calls and not message.text.strip():
        why = f"모델이 빈 글로 답했다(끝난 이유: {finish_reason(message)})"
        raise ValueError(f"{why}. {advice}" if advice else why)
    return message


def finish_reason(message: AIMessage) -> str | None:
    """응답이 끝난 이유. 칸의 이름은 제공사마다 다르다(`stop_reason`, `finish_reason`)."""
    for key in ("stop_reason", "finish_reason"):
        reason = message.response_metadata.get(key)
        if isinstance(reason, str) and reason:
            return reason
    return None


def added_chunks(pieces: Sequence[AIMessageChunk]) -> AIMessageChunk:
    """받은 조각을 한 번에 더한다. 조각마다 더하면 라이브러리가 그때까지의 도구 인자를 매번 다시
    읽어 시간이 길이의 제곱으로 늘고 그동안 이벤트 루프가 멈춘다. 응답의 머리 정보에서 글자인
    값(끝난 이유, 모델 이름)은 두 조각에 실려도 이어 붙이지 않고 마지막 값을 쓴다."""
    whole = add_ai_message_chunks(pieces[0], *pieces[1:])
    last: dict[object, str] = {}
    for piece in pieces:
        for key, value in piece.response_metadata.items():
            if isinstance(value, str) and value:
                last[key] = value
    return whole.model_copy(update={"response_metadata": {**whole.response_metadata, **last}})


def joined_reply(whole: AIMessageChunk) -> AIMessage:
    """더한 조각을 한꺼번에 받은 것과 같은 메시지로 바꾼다.

    도구 호출은 라이브러리가 읽은 것을 쓰지 않고 이어 붙인 원래 글에서 다시 읽는다. 라이브러리는
    잘린 글(`{"query": "abc`)을 고쳐 멀쩡한 호출로 만든다. 반쪽씩 온 그림글자는 여기서 합친다.
    """
    return AIMessage(
        content=_mended_content(whole),
        additional_kwargs=dict(whole.additional_kwargs),
        response_metadata=dict(whole.response_metadata),
        usage_metadata=whole.usage_metadata,
        tool_calls=_strict_calls(whole),
        id=whole.id,
    )


def mended_reply(message: AIMessage) -> AIMessage:
    """한꺼번에 받은 응답의 글에도 조각으로 받을 때(`joined_reply`)와 같이 반쪽 문자를 합친다."""
    return message.model_copy(update={"content": _mended_content(message)})


def _broken_calls(names: list[str | None]) -> ValueError:
    listed = ", ".join(name or "(이름 없음)" for name in names)
    return ValueError(f"모델이 낸 도구 호출의 인자가 올바른 JSON 이 아니다: {listed}")


def _strict_calls(whole: AIMessageChunk) -> list[LangchainToolCall]:
    """하나라도 읽지 못하면 응답 전체를 거절한다. 이름이 아예 없는 호출, 인자가 올바른 JSON 객체가
    아닌 호출, 앞의 호출과 번호가 같은 호출이다. 이름이 빈 글인 호출은 한꺼번에 받을 때처럼 호출이고
    루프가 없는 도구로 답한다."""
    calls: list[LangchainToolCall] = []
    broken: list[str | None] = []
    taken: set[int | str] = set()
    for chunk in whole.tool_call_chunks:
        name = chunk["name"]
        args = tool_arguments(chunk["args"])
        # 더하고도 번호가 같은 줄이 둘이면 id 가 다른 두 호출이다. 번호 없이 온 인자가 어느 쪽의
        # 것인지 알 수 없어 한쪽이 남의 인자를 받는다.
        index = chunk["index"]
        shared = index is not None and index in taken
        if index is not None:
            taken.add(index)
        if name is None or args is None or shared:
            broken.append(name)
            continue
        calls.append(LangchainToolCall(name=name, args=dict(args), id=chunk["id"]))
    if broken:
        raise _broken_calls(broken)
    return calls


def tool_arguments(raw: str | None) -> Mapping[str, object] | None:
    """도구 인자의 원래 글을 고치지 않고 읽는다. 객체가 아니거나 깨졌으면 없음이다. 글 안에 그대로
    든 줄바꿈은 받고(`strict=False`) 빈 글은 인자 없는 호출이다. 두 방식이 이 기준을 쓴다. 한꺼번에
    받을 때는 모델 서버 어댑터가 부른다(라이브러리가 `null` 이나 `[]` 를 빈 객체로 읽는다)."""
    if not raw:
        return {}
    try:
        return _OBJECT.validate_python(json.loads(mended(raw), strict=False))
    except ValueError:
        return None


def mended(text: str) -> str:
    """반쪽씩 온 그림글자를 하나로 합친다. 짝이 없는 반쪽은 U+FFFD 다. 그대로 두면 이벤트를 JSON
    으로 바꿀 때 직렬화가 실패한다."""
    if not any("\ud800" <= char <= "\udfff" for char in text):
        return text
    return text.encode("utf-16-le", "surrogatepass").decode("utf-16-le", "replace")


def _mended_content(message: AIMessage) -> str | list[str | dict[str, object]]:
    """글과 글 블록의 반쪽 문자를 합친 내용. 그 밖의 블록(생각, 도구 호출)은 그대로다."""
    if isinstance(message.content, str):
        return mended(message.content)
    blocks: list[str | dict[str, object]] = []
    for block in message.content:
        if isinstance(block, str):
            blocks.append(mended(block))
            continue
        copied = {str(key): value for key, value in block.items()}
        written = copied.get("text")
        if isinstance(written, str):
            copied["text"] = mended(written)
        blocks.append(copied)
    return blocks


def _model_name(message: AIMessage) -> str:
    """langchain 프로바이더들이 response_metadata["model_name"]에 실제 모델 이름을 넣는다."""
    name = message.response_metadata.get("model_name")
    return name if isinstance(name, str) else "unknown"


def message_from(event: LlmCalled) -> AIMessage:
    """기록된 모델 응답을 루프가 다시 읽을 수 있는 메시지로 되살린다. 재생의 안쪽이다.

    reply_from 의 반대 방향이고 같은 이유로 여기 있다. langchain 의 AIMessage 를 만드는 것은
    경계의 일이지 재생기의 일이 아니다(CODING_STANDARDS "서드파티는 경계에서 감싼다").
    """
    return AIMessage(
        content=event.text,
        tool_calls=[
            LangchainToolCall(name=call.name, args=dict(call.args), id=call.id)
            for call in event.tool_calls
        ],
        response_metadata={"model_name": event.model},
        usage_metadata=UsageMetadata(
            input_tokens=event.input_tokens,
            output_tokens=event.output_tokens,
            total_tokens=event.input_tokens + event.output_tokens,
        ),
    )
