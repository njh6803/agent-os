"""실행 중지(ADR 0075, answer-streaming 명세 "실행 중지를 받아들이는 때와 결말"·"실행 중지의 기록").

받아들이는 판정과 결말 쓰기는 몸통(`run.py` 의 `_Body`)이 한다. 여기에는 그것이 드는 값 둘과, 중지
기록의 도구 목록을 고르는 순수 함수가 있다.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

from agent_os.core.ports import UnknownEvent
from agent_os.sdk import AppliedRule, ApprovalDenied, Event, RunStop, ToolCalled

# 부르지 않고 거부로 적은 호출의 적용 규칙. 규칙 없이 실패한 호출(연결에 없는 이름, 도구 호출의 끝
# 넘음)과 승인자가 거부한 호출은 아래 함수가 따로 가른다.
_REFUSED: frozenset[AppliedRule] = frozenset({"deny", "require_login"})


@dataclass(frozen=True)
class Accepted:
    """받아들인 중지 요청. output 은 받아들인 순간에 손잡이가 든 글이다."""

    account: str | None
    output: str


@dataclass(eq=False)
class SentCall:
    """도구 서버로 나간 호출 하나. record 는 그 호출의 기록으로 만든 이벤트다."""

    name: str
    record: Event | None = None


class Outgoing:
    """도구 서버로 나간 호출 가운데 트레이스에 기록이 아직 없는 것. 결말 때 남은 것이 끊은 호출이다.

    이름은 기록을 **트레이스에 쓸 때** 지운다. 줄에 세울 때 지우면, 연결을 닫으며 깨어난 호출처럼
    기록을 만들었지만 아무도 쓰지 않는 호출이 끊은 호출에서 빠진다.
    """

    def __init__(self) -> None:
        self._calls: list[SentCall] = []

    def sent(self, name: str) -> SentCall:
        call = SentCall(name)
        self._calls.append(call)
        return call

    def written(self, event: Event) -> None:
        self._calls = [call for call in self._calls if call.record is not event]

    def names(self) -> list[str]:
        """나간 차례의 도구 이름."""
        return [call.name for call in self._calls]


def run_stop(
    events: Sequence[Event | UnknownEvent],
    *,
    cut: Sequence[str],
    read_only: frozenset[str],
    account: str | None,
) -> RunStop:
    """중지한 실행의 기록. events 는 그 실행의 트레이스 전체(재개하기 전의 것도)이고, cut 은 끊은
    호출의 이름, read_only 는 읽기만 한다고 밝힌 도구의 이름이다.

    부른 도구는 tool_called 에서 부르지 않고 거부로 적은 것을 빼고 끊은 호출을 더한 것이다. 승인자의
    거부는 그 결정 바로 뒤의 tool_called 다 — 재개에서 결정은 멈췄던 그 호출에만 적용된다.
    """
    called: list[str] = []
    denied = False
    for event in events:
        if isinstance(event, ApprovalDenied):
            denied = True
        elif isinstance(event, ToolCalled):
            # 거부 이벤트는 에이전트도 낼 수 있어 성공한 호출까지 빼게 두지 않는다. 승인자가 거부한
            # 호출은 런타임이 늘 실패로 적는다.
            refused = (
                (denied and not event.ok)
                or event.rule in _REFUSED
                or (event.rule is None and not event.ok)
            )
            denied = False
            if not refused:
                called.append(event.tool)
    called_tools = _unique([*called, *cut])
    return RunStop(
        account=account,
        called_tools=called_tools,
        cut_tools=_unique(cut),
        maybe_done_tools=tuple(name for name in called_tools if name not in read_only),
    )


def _unique(names: Sequence[str]) -> tuple[str, ...]:
    return tuple(dict.fromkeys(names))
