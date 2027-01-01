"""중지한 실행의 기록을 고르는 순수 함수(answer-streaming 명세 "실행 중지의 기록").

실행이 멈추는 길은 `test_run.py` 의 "실행 중지" 절이 본다.
"""

from collections.abc import Sequence
from datetime import UTC, datetime

import pytest

from agent_os.core.stop import run_stop
from agent_os.sdk import (
    AppliedRule,
    ApprovalDenied,
    Event,
    Principal,
    RunId,
    RunStop,
    ToolCalled,
)

AT = datetime(2026, 9, 21, 12, 0, tzinfo=UTC)
RUN = RunId("run-1")


def _called(tool: str, *, ok: bool = True, rule: AppliedRule | None = "allow") -> ToolCalled:
    return ToolCalled(run_id=RUN, ts=AT, tool=tool, ok=ok, rule=rule)


def _denied() -> ApprovalDenied:
    return ApprovalDenied(run_id=RUN, ts=AT, approver=Principal("alice"), reason="안 된다")


def _chosen(
    events: Sequence[Event], cut: Sequence[str] = (), read_only: frozenset[str] = frozenset()
) -> RunStop:
    return run_stop(events, cut=cut, read_only=read_only, account="admin")


@pytest.mark.parametrize(
    "refused",
    [
        _called("x", ok=False, rule="deny"),
        _called("x", ok=False, rule="require_login"),
        _called("x", ok=False, rule=None),
    ],
    ids=["운영자의 거부", "로그인 요구", "연결에 없는 이름이나 끝 넘음"],
)
def test_부르지_않고_거부로_적은_호출은_부른_도구가_아니다(refused: ToolCalled) -> None:
    assert _chosen([refused, _called("y")]).called_tools == ("y",)


def test_승인자가_거부한_바로_뒤의_호출은_빼고_그_뒤의_것은_든다() -> None:
    events: list[Event] = [
        _denied(),
        _called("send", ok=False, rule="requires_approval"),
        _called("send"),
    ]

    assert _chosen(events).called_tools == ("send",)
    assert _chosen(events[:2]).called_tools == ()


def test_에이전트가_지어낸_거부_뒤의_성공한_호출은_든다() -> None:
    # 거부 이벤트는 에이전트도 낼 수 있다. 승인자가 거부한 호출은 늘 실패라 성공한 호출은
    # 빼지 않는다.
    assert _chosen([_denied(), _called("send")]).maybe_done_tools == ("send",)


def test_실패한_호출과_규칙이_빈_옛_기록의_성공은_든다() -> None:
    events = [_called("failed", ok=False), _called("old", rule=None)]

    assert _chosen(events).called_tools == ("failed", "old")


def test_끊은_호출은_부른_차례_뒤에_잇고_같은_이름은_하나다() -> None:
    record = _chosen([_called("b"), _called("a"), _called("b")], cut=("c", "a", "c"))

    assert record.called_tools == ("b", "a", "c")
    assert record.cut_tools == ("c", "a")


def test_읽기만_하는_도구는_처리됐을_수_있는_도구에서_뺀다() -> None:
    record = _chosen(
        [_called("look"), _called("send")], cut=("look",), read_only=frozenset({"look"})
    )

    assert record.called_tools == ("look", "send")
    assert record.maybe_done_tools == ("send",)
    assert record.account == "admin"
