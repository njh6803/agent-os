"""실행을 멈추는 두 면(운영자 채널, 최종 사용자 면)이 함께 쓰는 판정(ADR 0075).

누가 어느 실행을 멈출 수 있는지는 core 의 자기 실행 읽기(`read_own_run`)가 가른다. 남는 것은 그
실행을 지금 멈출 수 있느냐이고, 못 멈추는 까닭은 409 의 문구가 가른다.
"""

from typing import assert_never

from fastapi import HTTPException

from agent_os.channel.http.runs import Runs, StopOutcome
from agent_os.core.ports import RunStatus, TraceStore, run_status
from agent_os.core.run import read_own_run
from agent_os.sdk import AgentName, Principal, RunId

_ENDED = "이미 끝난 실행이다"
_PAUSED = "승인을 기다리며 멈춘 실행이다"
_NOT_DRIVEN = "이 서버가 맡아 돌리는 실행이 아니다"


def stop_own_run(
    runs: Runs,
    trace: TraceStore,
    run_id: RunId,
    principal: Principal,
    visible_agents: frozenset[AgentName] | None,
    *,
    account: str | None,
) -> None:
    """도는 자기 실행에 중지를 건넨다(명령). 돌아오면 받아들여진 것이고 결말은 열린 스트림으로 간다.
    결말을 쓰기 전에 거듭 불러도 같다. `account` 는 멈추는 운영자 계정이고 최종 사용자는 없음이다.

    자기 실행 읽기와 실행 중 목록 보기와 중지 요청 사이에 await 가 없다. 부르는 라우트는
    `async def` 여야 한다 — 동기 라우트는 FastAPI 가 워커 스레드에서 돌려 이 걸음이 이벤트 루프
    밖으로 나간다.

    **받아들일지는 실행 중 목록과 core 가 정하고 트레이스의 상태는 거절 문구만 고른다** — 에이전트가
    지어낸 `run_paused` 가 마지막 줄이어도 실행은 돌고 있어, 트레이스를 먼저 보고 거절하면 멈출 길이
    없다.
    """
    events = read_own_run(trace, run_id, principal, visible_agents).events
    outcome = runs.stop(run_id, account)
    match outcome:
        case StopOutcome.ACCEPTED:
            return
        case StopOutcome.REFUSED | StopOutcome.NOT_DRIVEN:
            raise _refused(_why(run_status(events[-1]), outcome))
        case _:
            assert_never(outcome)


def _why(status: RunStatus, outcome: StopOutcome) -> str:
    """받아들이지 않은 중지의 문구. 트레이스가 말하는 결말이 먼저다 — 마지막 이벤트를 쓴 실행이
    도구 연결을 닫는 동안 실행 중 목록에 남는다. 트레이스에 결말이 없는데 core 가 거절했으면 결말이
    정해졌지만 아직 쓰지 않은 실행이다.

    알려진 한계: 에이전트가 지어낸 `run_paused` 가 마지막 줄인 채 끝이 정해진 실행은 "승인을
    기다리며 멈춘 실행이다"로 나간다 — 트레이스만으로는 진짜 일시정지와 가르지 못한다."""
    if status == "paused":
        return _PAUSED
    if status == "unfinished" and outcome is StopOutcome.NOT_DRIVEN:
        return _NOT_DRIVEN
    return _ENDED


def _refused(reason: str) -> HTTPException:
    return HTTPException(status_code=409, detail=reason)
