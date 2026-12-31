"""실행의 이벤트에서 시도에 적을 값을 센다(명세 answer-eval "셈"의 토큰과 호출 수, 검색 횟수)."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

from agent_os.evaluation.content import ReadingRule
from agent_os.sdk import Event, LlmCalled, RunFinished, ToolCalled


@dataclass(frozen=True)
class Measures:
    """실행 하나의 호출 수와 토큰. `search_count`는 읽는 법의 검색 도구를 부른 횟수다."""

    search_count: int
    tool_call_count: int
    model_call_count: int
    input_tokens: int
    output_tokens: int


def tool_calls(events: Sequence[Event]) -> list[ToolCalled]:
    return [event for event in events if isinstance(event, ToolCalled)]


def answer_of(events: Sequence[Event]) -> str | None:
    """실행의 답. 기록이 답으로 끝나지 않았으면 없다."""
    last = events[-1] if events else None
    return last.output if isinstance(last, RunFinished) else None


def measure(events: Sequence[Event], reading: ReadingRule) -> Measures:
    calls = tool_calls(events)
    models = [event for event in events if isinstance(event, LlmCalled)]
    return Measures(
        search_count=sum(1 for call in calls if call.tool == reading.tool),
        tool_call_count=len(calls),
        model_call_count=len(models),
        input_tokens=sum(event.input_tokens for event in models),
        output_tokens=sum(event.output_tokens for event in models),
    )
