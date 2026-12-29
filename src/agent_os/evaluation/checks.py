"""도구 호출 검사와 답의 글귀 검사(명세 answer-eval "검색 결과와 출처 줄 읽기").

문서 근거 검사는 `reading.py`가 `retrieval.py`(검색 적중)와 `source_lines.py`(출처 적중)로
한다. 두 검사의 결과는 worker가 시도의 `tools_result`와 `phrases_result` 칸에 적고, 셈은
`summary.py`가 적힌 결과에서 한다.
"""

from __future__ import annotations

from collections.abc import Sequence

from pydantic import BaseModel, ConfigDict

from agent_os.evaluation.content import ExpectedPhrases, ExpectedTools
from agent_os.evaluation.plain_text import plain
from agent_os.sdk import Event, ToolCalled


# `failed`는 검사에 적힌 도구 가운데 불렀지만 성공한 호출이 하나도 없는 것이다. 명세는 실행
# 패널이 "불렀지만 실패했다"고 따로 적게 한다
class ToolCheckResult(BaseModel):
    """도구 호출 검사의 결과."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    passed: bool
    missing: tuple[str, ...] = ()
    forbidden_called: tuple[str, ...] = ()
    failed: tuple[str, ...] = ()


class PhraseCheckResult(BaseModel):
    """답의 글귀 검사의 결과."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    passed: bool
    missing: tuple[str, ...] = ()
    forbidden_found: tuple[str, ...] = ()


def check_tools(events: Sequence[Event], expected: ExpectedTools) -> ToolCheckResult | None:
    """트레이스에 그 이름의 호출이 있으면 부른 것이다. 규칙이 막았거나 실패한 호출도 같다.
    에이전트가 그 도구를 고른 것이 검사가 보려는 것이기 때문이다. 검사가 없으면 `None`이다."""
    if not (expected.required or expected.forbidden):
        return None
    calls = [event for event in events if isinstance(event, ToolCalled)]
    called = {call.tool for call in calls}
    succeeded = {call.tool for call in calls if call.ok}
    missing = tuple(name for name in expected.required if name not in called)
    forbidden = tuple(name for name in expected.forbidden if name in called)
    return ToolCheckResult(
        passed=not (missing or forbidden),
        missing=missing,
        forbidden_called=forbidden,
        failed=tuple(
            name
            for name in (*expected.required, *expected.forbidden)
            if name in called and name not in succeeded
        ),
    )


def check_phrases(answer: str, expected: ExpectedPhrases) -> PhraseCheckResult | None:
    """답과 글귀를 같은 꼴(`plain`)로 맞춘 뒤 들어 있는지 본다. 검사가 없으면 `None`이다."""
    if not (expected.required or expected.forbidden):
        return None
    read = plain(answer)
    missing = tuple(text for text in expected.required if plain(text) not in read)
    found = tuple(text for text in expected.forbidden if plain(text) in read)
    return PhraseCheckResult(passed=not (missing or found), missing=missing, forbidden_found=found)
