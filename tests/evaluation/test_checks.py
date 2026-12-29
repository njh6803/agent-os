"""도구 호출 검사와 답의 글귀 검사의 규칙(명세 answer-eval "검색 결과와 출처 줄 읽기").

도구 호출 검사는 트레이스에 그 이름의 호출이 있으면 부른 것으로 세고, 글귀 검사는 답과 글귀를 출처
줄과 똑같이 맞춘 뒤 들어 있는지 본다.
"""

from __future__ import annotations

import unicodedata
from datetime import UTC, datetime

import pytest

from agent_os.evaluation.checks import (
    PhraseCheckResult,
    ToolCheckResult,
    check_phrases,
    check_tools,
)
from agent_os.evaluation.content import ExpectedPhrases, ExpectedTools
from agent_os.sdk import AppliedRule, RunId, ToolCalled

NOW = datetime(2026, 12, 28, 9, 0, tzinfo=UTC)
REFUSAL = "등록된 문서에서 관련 내용을 찾지 못했으니 담당 부서에 확인해 주세요."


def _call(tool: str, *, ok: bool = True, rule: AppliedRule | None = "allow") -> ToolCalled:
    return ToolCalled(run_id=RunId("r1"), ts=NOW, tool=tool, ok=ok, rule=rule)


def test_검사가_없으면_결과가_없다() -> None:
    assert check_tools([_call("search")], ExpectedTools()) is None
    assert check_phrases("답", ExpectedPhrases()) is None


@pytest.mark.parametrize(
    ("required", "forbidden", "called", "passed", "missing", "forbidden_called"),
    [
        (("search",), (), ("search",), True, (), ()),
        (("search",), (), (), False, ("search",), ()),
        (("search", "add"), (), ("add",), False, ("search",), ()),
        ((), ("search",), (), True, (), ()),
        ((), ("search",), ("search",), False, (), ("search",)),
        # 이름은 글자 그대로 견준다
        (("search",), (), ("Search",), False, ("search",), ()),
        (("search",), ("get_document",), ("search", "add"), True, (), ()),
    ],
    ids=[
        "불렀다",
        "안-불렀다",
        "하나만-불렀다",
        "안-불러-맞음",
        "부르면-안-되는",
        "대소문자",
        "함께",
    ],
)
def test_도구_호출_검사는_부른_도구의_이름을_견준다(
    required: tuple[str, ...],
    forbidden: tuple[str, ...],
    called: tuple[str, ...],
    *,
    passed: bool,
    missing: tuple[str, ...],
    forbidden_called: tuple[str, ...],
) -> None:
    result = check_tools(
        [_call(name) for name in called],
        ExpectedTools(required=required, forbidden=forbidden),
    )
    assert result == ToolCheckResult(
        passed=passed, missing=missing, forbidden_called=forbidden_called
    )


@pytest.mark.parametrize(
    "rule",
    [None, "deny", "ask"],
    ids=["상한이나-없는-이름", "운영자-deny", "승인-거부"],
)
def test_막히거나_실패한_호출도_부른_것이고_실패한_도구를_따로_적는다(
    rule: AppliedRule | None,
) -> None:
    result = check_tools(
        [_call("search", ok=False, rule=rule), _call("add", ok=False, rule=rule), _call("add")],
        ExpectedTools(required=("search",), forbidden=("add",)),
    )
    assert result == ToolCheckResult(passed=False, forbidden_called=("add",), failed=("search",))


@pytest.mark.parametrize(
    ("answer", "required", "forbidden", "passed", "missing", "forbidden_found"),
    [
        (REFUSAL, (REFUSAL,), (), True, (), ()),
        # 거절하는 문장의 앞뒤에 다른 문장이 붙어도 들어 있으면 맞은 것이다
        (f"안녕하세요. {REFUSAL} 감사합니다.", (REFUSAL,), (), True, (), ()),
        ("1년입니다.", (REFUSAL,), (), False, (REFUSAL,), ()),
        (REFUSAL, (), (REFUSAL,), False, (), (REFUSAL,)),
        ("1년입니다.", (), (REFUSAL,), True, (), ()),
        # 공백과 별표와 밑줄과 백틱은 답과 글귀 양쪽에서 지운다
        ("**최대** 1 년", ("최대1년",), (), True, (), ()),
        ("`search`_도구", ("search 도구",), (), True, (), ()),
        (unicodedata.normalize("NFD", "육아휴직"), ("육아휴직",), (), True, (), ()),
        # 대소문자와 문장 부호는 가른다
        ("VPN 을 쓴다", ("vpn",), (), False, ("vpn",), ()),
        ("1년입니다", ("1년입니다.",), (), False, ("1년입니다.",), ()),
    ],
    ids=[
        "있다",
        "앞뒤에-문장",
        "없다",
        "있으면-안-되는",
        "안-들어-맞음",
        "강조와-공백",
        "백틱",
        "NFD",
        "대소문자",
        "문장-부호",
    ],
)
def test_글귀_검사는_출처_줄과_똑같이_맞춘_답에_글귀가_들었는지_본다(
    answer: str,
    required: tuple[str, ...],
    forbidden: tuple[str, ...],
    *,
    passed: bool,
    missing: tuple[str, ...],
    forbidden_found: tuple[str, ...],
) -> None:
    result = check_phrases(answer, ExpectedPhrases(required=required, forbidden=forbidden))
    assert result == PhraseCheckResult(
        passed=passed, missing=missing, forbidden_found=forbidden_found
    )
