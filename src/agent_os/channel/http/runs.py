"""실행을 앱의 수명에 묶는다. 요청은 그 실행의 이벤트를 받아 흘릴 뿐이다(ADR 0014).

**실행은 연결에 묶이지 않는다.** 라우트가 `run()` 을 그대로 흘리면 끊김에서 제너레이터가
취소되고, `CancelledError` 가 core 의 `except Exception` 을 지나쳐 `run_failed` 도 없이 도구를 반쯤
부른 실행이 남는다. 그래서 실행은 요청의 태스크가 아니라 앱의 수명이 연 태스크 그룹에서 돈다.
끊김이 취소하는 것은 그 요청의 태스크뿐이다.

**도는 실행은 실행 중 목록에 이름표가 달린다**(ADR 0023). 트레이스만으로는 도는 실행과 결말 없음을
가를 수 없어서, 앱이 지금 도는 실행을 `run_id` 로 안다. 실행 하나에 실시간 전달 하나 — 지금 받는
쪽들(시작·결정·이어 가기 응답의 연결, 구독 연결)의 줄 목록이다. 실행의 태스크가 이벤트를 받으면
그 트레이스 인덱스를 붙여 모든 줄에 넣고, 실행이 끝나면 줄을 끝내고 실행 중 목록에서 뺀다. core 가
쓰는 글의 조각(`Writing`)도 같은 줄로 간다(ADR 0075). 실행이 스스로 실행 중 목록을 떠나는 자리는
그 하나다. 그 밖에 이름표가 바뀌는 때는 하나 — 멈춘 실행이 도구 연결을 닫는 사이에 그 실행의
재개가 와 같은 식별자로 새 실시간 전달을 다는 때다(`Runs._drive`). 포트가 아니다 — 프로세스
메모리이고 앱을 다시 시작하면 비어 있다(ADR 0012).

**인덱스는 그 이벤트가 트레이스에 쓰인 줄의 자리다.** `run()` 이 낸 첫 이벤트(`run_started`)가 0
이고, `resume()` 이 낸 첫 이벤트(결정)는 `pause_index + 1` 이다 — core 가 `pause_index` 를 마지막
이벤트의 자리로 확인했다(ADR 0014 의 2026-09-28 이력). 그 뒤로 하나씩 는다. core 는 이벤트를
트레이스에 쓴 뒤 내고, 이 모듈은 받은 이벤트를 await 없이 줄에 넣는다. 그래서 실행의 태스크가
멈춰 있는 동안에는 그 태스크가 트레이스에 쓴 이벤트가 전부 이미 실시간 전달에 들어가 있다(재개한
실행의 실시간 전달은 결정부터이고 그 앞은 트레이스에만 있다). 구독이 트레이스 읽기와
실행 중 목록 보기를 await 없이 한 걸음에 하면 빠짐도 중복도 없는 것이 이것 하나에 기댄다.

**실행은 받는 쪽을 기다리지 않는다.** 실행과 받는 쪽 사이는 연결마다 이벤트 1,000 개까지 쌓이는
줄이고(`Backlog`, `BACKLOG_FRAMES`, ADR 0023) 실행은 기다리지 않고 넣는다. 조각은 세지 않고, 아직
못 보낸 조각이 줄 맨 끝에 있으면 새 조각과 합친다(ADR 0075). 받는 쪽이 떠났거나 그만큼
뒤처졌으면 그 줄만 끝내고 버린다. 받는 쪽은 쌓인 것을 다 받은 뒤 결말 없이 끝난 스트림을 보고,
최종 사용자와 운영자는 구독으로 다시 붙을 수 있다(운영자 화면은 트레이스로 이어 보기도 한다).
버려도 잃는 것이 없다 — 줄에 넣는 이벤트는 core 가 이미 트레이스에 쓴 것이고 조각은 다시 붙은
쪽이 손잡이의 글로 받는다. 크기가 제한된 줄에 기다리며 넣으면 느린 수신자 하나가 실행을
세운다. 바이트는 세지 않는다 — 최종 사용자 항목은 프롬프트와 도구 결과를 싣지 않아 작고,
운영자 채널의 큰 프레임(첫 턴의 프롬프트)은 실행마다 하나라 1,000 개가 쌓이는 자리가 아니다
(end-user-channel 명세 "백로그"). 운영자 채널(`/runs`)도 같은 값이다.

**최종 사용자 경로의 실행은 동시 실행의 칸 하나를 차지한다**(`limits` 모듈). 칸의 입장과 반환은 이
실행 중 목록 한 곳이 소유한다. 입장은 실행을 수명에 넘기는 자리(`Runs.start`)에서 상한을 보고 칸을
차지하는 것이고 await 없이 한 걸음이다 — 동시 요청 둘이 마지막 칸을 함께 차지하지 못한다. 반환은
실행의 태스크가 끝나는 한 자리에서 꼭 한 번이다. 첫 이벤트 전의 실행 전 실패(404·409·500 으로 답하는
것 전부), 결말(끝남·실패·일시정지), 타임아웃, 앱 종료의 취소가 모두 그 자리를 지난다. 시작·결정·이어
가기 응답의 연결이 끊긴 것은 반환이 아니다 — 실행은 계속 돈다. 칸을 돌려주는 것과 실행이 끝나 줄을
끝내는 것 사이에 await 가 없으므로, 그렇게 닫힌 스트림의 끝을 본 받는 쪽이 곧바로 보낸 다음 요청은
그 칸을 쓸 수 있다. 백로그로 잘린 줄은 실행이 아직 돌고 있어 칸을 쥔 채 끝난다.

**앱이 멈추면 남은 실행이 스스로 끝나기를 기다리지 않고 곧바로 취소한다.** 그 실행은 결말 없음이다.
수명의 태스크 그룹은 취소된 실행의 태스크가 끝나기를 기다린다. stdio 서버의 닫기는 상류의
클라이언트가, http 서버의 종료 요청은 어댑터가 취소에서 보호하므로 그 끝에는 MCP 서버마다의 닫기가
든다(ADR 0034. 닫는 시간은 `agent_os.adapters.mcp` 의 모듈 독스트링). core 의 트레이스 쓰기가 동기라
취소가 반쪽 줄을 남기지 않는다. 에이전트와 그 호출은 core 의 몸통이 연 자식 태스크에서 돌지만(ADR
0039) 도구 연결은 몸통이 실행의 태스크 안에서 열고 닫으므로, MCP 어댑터의 anyio 취소 범위가 진입과
종료를 같은 태스크에서 본다.
"""

from __future__ import annotations

from collections import deque
from collections.abc import AsyncGenerator, AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from enum import Enum
from typing import TextIO

import anyio
from anyio.abc import TaskGroup

from agent_os.channel.http.limits import RunQuota, Seat
from agent_os.core.handle import RunHandle, Writing
from agent_os.core.ports import Clock
from agent_os.http.sites import EndUser
from agent_os.sdk import Event, RunId

# 받는 쪽 하나의 줄에 쌓일 수 있는 이벤트의 수(모듈 독스트링). 넘으면 그 줄만 끝낸다. 값은
# 어림이다 — 실행 하나가 내는 이벤트는 루프 상한(10턴)에 턴마다 도구 호출 수를 곱한 정도라 보통
# 수십이고, 받는 쪽이 이만큼 뒤처진 것은 떠난 것과 같다. 다시 볼 조건은 메모리가 실제로 문제가 될
# 때다(end-user-channel 명세 "백로그").
BACKLOG_FRAMES = 1_000


@dataclass(frozen=True)
class Indexed:
    """트레이스 인덱스를 단 이벤트 하나. 인덱스는 그 이벤트가 트레이스에 쓰인 줄의 자리다."""

    index: int
    event: Event


# 두 태스크가 함께 도는 사이라 반환값으로 건넬 수 없어 칸 하나를 둔다. 실행의 태스크가 한 번 적고
# 요청의 태스크가 한 번 읽는 통로이고, 줄을 끝내기 전에 적으므로 요청 쪽이 줄의 끝을 본 때에는
# 언제나 적혀 있다. 줄에 싣지 않는 이유는 줄의 항목이 인덱스를 단 이벤트와 조각 둘로 남아야 받는
# 쪽이 갈래를 늘리지 않고 읽기 때문이다. anyio 의 `TaskGroup.start` 가 같은 일을 하지만 넘긴 값이
# `Any` 로 돌아와 첫 이벤트가 타입 없이 흐른다(원칙 III).
@dataclass
class _PreRunFailure:
    """실행이 첫 이벤트를 내기 전에 끝났다면 그 이유."""

    error: Exception | None = None

    def raised(self) -> Exception:
        """요청 쪽이 다시 던질 것(질의). 이유 없이 끝났으면 앱이 멈추며 그 실행을 취소한 것이다."""
        if self.error is not None:
            return self.error
        return RuntimeError("실행이 첫 이벤트를 내기 전에 끝났다")


class StopOutcome(Enum):
    """중지를 건넨 결과."""

    ACCEPTED = "accepted"
    REFUSED = "refused"  # core 가 거절했다. 결말이 이미 정해진 실행이다.
    NOT_DRIVEN = "not_driven"  # 이 서버의 실행 중 목록에 없다.


class Backlog:
    """받는 쪽 하나의 아직 받지 않은 것의 줄. 이벤트는 `BACKLOG_FRAMES` 까지이고 조각은 세지
    않는다."""

    # 라이브러리의 메모리 흐름은 줄 끝의 것을 고칠 수 없고 조각까지 상한에 세어, 받는 쪽마다의 줄을
    # 스스로 든다(answer-streaming 명세 "느린 받는 쪽"). 넣는 쪽은 기다리지 않고, 받는 쪽은 빈
    # 줄에서 `_arrived` 를 기다린다. 빈 것을 본 걸음에서 새 신호를 만들고 그 신호를 넣는 쪽이
    # 켜므로, 둘 사이에 await 가 없어 신호를 잃지 않는다. 받는 태스크는 하나다.

    def __init__(self) -> None:
        self._waiting: deque[Indexed | Writing] = deque()
        self._events = 0
        self._ended = False
        self._left = False
        self._arrived = anyio.Event()

    def __aiter__(self) -> Backlog:
        return self

    async def __anext__(self) -> Indexed | Writing:
        while not self._waiting:
            if self._ended or self._left:
                raise StopAsyncIteration
            self._arrived = anyio.Event()
            await self._arrived.wait()
        item = self._waiting.popleft()
        if isinstance(item, Indexed):
            self._events -= 1
        return item

    def __enter__(self) -> Backlog:
        return self

    def __exit__(self, *_: object) -> None:
        self.close()

    def accepts(self, item: Indexed | Writing) -> bool:
        """넣을 수 있는가(질의). 떠난 쪽이거나, 이벤트인데 상한까지 찬 쪽이면 거짓이다."""
        if self._left:
            return False
        return isinstance(item, Writing) or self._events < BACKLOG_FRAMES

    def put(self, item: Indexed | Writing) -> None:
        """줄에 넣는다(명령). 받을 수 있는 것(`accepts`)을 넣는다."""
        if isinstance(item, Writing):
            self._add_writing(item)
        else:
            self._waiting.append(item)
            self._events += 1
        self._arrived.set()

    def _add_writing(self, piece: Writing) -> None:
        """조각을 줄에 넣는다. 아직 못 보낸 조각이 줄 맨 끝에 있으면 하나로 합친다 — 이벤트를 넘어서
        합치지 않으므로 순서는 바뀌지 않고, 이벤트 사이에 쌓이는 조각은 많아야 하나다. `more` 는 앞
        조각의 뒤에 붙고 앞의 `part` 가 남는다. `start` 와 `so_far` 는 앞 조각을 버리고 바꾼다."""
        tail = self._waiting[-1] if self._waiting else None
        if not isinstance(tail, Writing):
            self._waiting.append(piece)
        elif piece.part == "more":
            self._waiting[-1] = Writing(part=tail.part, text=tail.text + piece.text)
        else:
            self._waiting[-1] = piece

    def end(self) -> None:
        """더 넣지 않는다. 받는 쪽은 남은 것을 다 받고 끝을 본다."""
        self._ended = True
        self._arrived.set()

    def close(self) -> None:
        """받는 쪽이 떠났다. 남은 것을 버리고 더 받지 않는다. 두 번 불러도 같다."""
        self._left = True
        self._waiting.clear()
        self._arrived.set()


class RunStream:
    """실행 하나를 받는 쪽 하나. 만들어졌을 때 첫 이벤트는 이미 받았다."""

    def __init__(self, first: Indexed | Writing, rest: Backlog) -> None:
        self._first = first
        self._rest = rest

    @classmethod
    async def opened(cls, rest: Backlog, failure: _PreRunFailure) -> RunStream:
        """첫 이벤트를 기다린다. 그 전에 실행이 끝났으면 그 이유를 요청의 태스크에서 다시 던진다.

        기다리다 요청이 취소되면 줄을 닫아 실행이 더 넣지 않게 한다. 조각은 에이전트가 돌아야 나오고
        에이전트는 첫 이벤트를 흘린 뒤에 돌아, 줄의 첫 것은 첫 이벤트다.
        """
        try:
            first = await anext(rest, None)
        except BaseException:
            rest.close()
            raise
        if first is None:
            rest.close()
            raise failure.raised()
        return cls(first, rest)

    async def items(self) -> AsyncIterator[Indexed | Writing]:
        """첫 이벤트부터 결말까지, 그 사이의 조각까지. 받는 쪽이 떠나 이 제너레이터가 닫히면 줄도
        닫힌다."""
        with self._rest:
            yield self._first
            async for item in self._rest:
                yield item


class Live:
    """도는 실행 하나의 실시간 전달. 지금 받는 쪽들의 줄과 그 실행의 손잡이를 든다."""

    # 손잡이는 조각이 나올 때마다 곧바로 `offer` 를 부른다. 두 면 모두 손잡이를 `run()` 과
    # `resume()` 에 넘기고, 넘기지 않은 실행의 손잡이는 아무것도 받지 않는다.

    def __init__(self) -> None:
        self._receivers: list[Backlog] = []
        self.handle = RunHandle(self.offer)

    def join(self) -> Backlog:
        """받는 쪽 하나를 더하고 그 줄을 돌려준다. 그 뒤에 넣는 것부터 받는다."""
        backlog = Backlog()
        self._receivers.append(backlog)
        return backlog

    def offer(self, item: Indexed | Writing) -> None:
        """기다리지 않고 모든 받는 쪽에 넣는다. 떠난 쪽과 백로그가 찬 쪽은 그 줄을 끝내고 버린다 —
        그 이벤트는 트레이스에 있다. 남은 받는 쪽은 그대로 받는다."""
        for backlog in tuple(self._receivers):
            if backlog.accepts(item):
                backlog.put(item)
            else:
                self._receivers.remove(backlog)
                backlog.end()

    def close(self) -> None:
        """받는 쪽 전부에 끝을 알린다. 그들이 줄의 끝을 본다."""
        for backlog in self._receivers:
            backlog.end()
        self._receivers.clear()


class Runs:
    """앱의 수명이 소유하는 실행들과 그 실행 중 목록. 수명이 열려 있는 동안만 실행을 받는다.

    실행 하나의 실패가 수명 전체로 번지지 않게 실행의 태스크가 예외를 스스로 받는다. 태스크 그룹은
    자식 하나의 예외에 형제 전부를 취소하므로, 그대로 두면 디스크 오류 하나가 다른 실행들과 앱의
    수명을 함께 끝낸다. 첫 이벤트 전의 예외는 요청이 상태 코드로 말하고, 그 뒤의 것은 결말 없이
    닫힌 스트림과 서버 기록 한 줄로 남는다.
    """

    def __init__(
        self, *, stderr: TextIO, clock: Clock, end_user_concurrent_runs: int | None
    ) -> None:
        self._stderr = stderr
        self._group: TaskGroup | None = None
        self._live: dict[RunId, Live] = {}
        self._quota = RunQuota(clock=clock, concurrent_runs=end_user_concurrent_runs)

    @asynccontextmanager
    async def lifespan(self, app: object) -> AsyncGenerator[None]:
        """앱의 수명. 닫힐 때 남은 실행을 곧바로 취소하고, 취소된 실행의 태스크가 MCP 서버를 닫고
        끝나기를 기다린다."""
        async with anyio.create_task_group() as group:
            self._group = group
            try:
                yield
            finally:
                self._group = None
                group.cancel_scope.cancel()

    async def start(
        self,
        events: AsyncIterator[Event],
        *,
        request_id: str,
        first_index: int,
        end_user: EndUser | None,
        live: Live,
    ) -> RunStream:
        """실행 하나를 수명에 넘기고 첫 이벤트를 기다린다. 첫 이벤트 전의 예외는 여기서 다시 던진다.

        `first_index` 는 그 실행이 낼 첫 이벤트의 트레이스 인덱스다(모듈 독스트링). 수명이
        열리지 않았으면 실행을 받지 않는다. 받으면 그 실행을 소유할 것이 없어 요청의 태스크에
        묶이고, 그것이 이 모듈이 막으려는 모양이다. 추적 식별자는 실행이 도중에 멈췄을 때 그 기록을
        클라이언트가 받은 `X-Request-Id` 와 잇는다. 응답의 연결은 실시간 전달의 첫 받는 쪽이다.

        `end_user` 는 최종 사용자 경로의 실행이면 그 신원이고 운영자 채널은 없음이다. 있으면 실행을
        넘기기 전에 상한을 보고 칸을 차지한다 — 걸리면 `LimitExceeded` 이고 실행은 시작되지 않아
        core 에 닿지 않는다. 검사와 차지와 넘김 사이에 await 가 없다.

        `live` 는 그 실행의 실시간 전달이다. 조각을 내는 실행은 `events` 를 만들 때 `live.handle` 을
        core 에 넘긴 것이다.
        """
        group = self._group
        if group is None:
            raise RuntimeError("앱의 수명이 열리지 않아 실행을 받을 수 없다")
        seat = None if end_user is None else self._quota.take(end_user)
        receive = live.join()
        failure = _PreRunFailure()
        group.start_soon(self._drive, events, live, failure, request_id, first_index, seat)
        return await RunStream.opened(receive, failure)

    def join(self, run_id: RunId) -> tuple[Backlog, str] | None:
        """도는 실행이면 그 실시간 전달에 받는 쪽 하나를 붙여 그 줄과 지금 쓰고 있는 글을 돌려주고,
        아니면 없음이다.

        await 가 없다. 구독이 트레이스를 읽고 이것을 부르는 사이에 await 가 없어야, 그 사이에 실행이
        이벤트를 내 빠지거나 두 번 나가지 않는다(ADR 0023). 붙은 받는 쪽은 그 뒤에 쓰이는 이벤트부터
        받고 실행이 끝나면 줄의 끝을 본다. 붙이기와 글 읽기도 한 걸음이라, 그 뒤에 오는 조각은 읽은
        글에 이어지는 것이다(answer-streaming 명세 "다시 연결한 쪽이 받는 것").
        """
        live = self._live.get(run_id)
        return None if live is None else (live.join(), live.handle.writing)

    def stop(self, run_id: RunId, account: str | None) -> StopOutcome:
        """도는 실행에 중지를 건넨다(명령). 실행 중 목록에 있으면 core 가 받아들였는지를
        (`RunHandle.stop`), 없으면 맡아 돌리지 않는다고 돌려준다. `join` 과 같이 await 가 없다.

        중지는 실행의 태스크를 취소하지 않는다. core 가 손잡이로 받아 결말까지 몰고, 그 이벤트는
        다른 이벤트처럼 받는 쪽 전부에 간다.
        """
        live = self._live.get(run_id)
        if live is None:
            return StopOutcome.NOT_DRIVEN
        return StopOutcome.ACCEPTED if live.handle.stop(account) else StopOutcome.REFUSED

    async def _drive(
        self,
        events: AsyncIterator[Event],
        live: Live,
        failure: _PreRunFailure,
        request_id: str,
        first_index: int,
        seat: Seat | None,
    ) -> None:
        """실행을 결말까지 몬다. 받는 쪽이 떠나도 멈추지 않는다.

        **이벤트와 이벤트 사이에 await 하지 않는다.** core 는 도구 연결과 실행 타임아웃의
        anyio 취소 범위 안에서 yield 한다. 그 사이의 await 에서 앱이 멈추며 취소를 받으면
        제너레이터가 취소 범위 안에 멈춘 채 남고, 나중에 다른 태스크가 그것을 닫아 태스크 그룹이
        깨진다(스크래치 프로브로 쟀다). await 없이 넣으면 취소는 제너레이터가 스스로 기다리는
        자리에만 닿아 범위를 따라 풀린다.
        같은 이유로 첫 이벤트를 받은 자리와 실행 중 목록에 다는 자리 사이에도 await 가 없다.

        실행 중 목록에는 첫 이벤트로 실행 식별자를 안 뒤에 단다. 같은 식별자의 이름표가 이미
        있으면(멈춘 실행이 도구 연결을 닫는 사이에 그 실행의 재개가 온 것이다) 새 실시간 전달로
        바꾸고, 뗄 때는 자기 실시간 전달일 때만 뗀다. 앞 실시간 전달에 붙어 있던 받는 쪽은 그 실행의
        끝을 이미 트레이스에 둔 것이다.

        첫 이벤트 뒤의 예외는 core 가 이벤트를 트레이스에 쓰지 못한 것뿐이다. 나머지는 core 가
        `run_failed` 로 바꾼다. 그 실행은 결말 없음이고 받는 쪽은 결말 없이 닫힌 스트림을 본다.

        최종 사용자 경로의 칸은 바깥 `finally` 에서 돌려준다. 실행 전 실패도 결말도 앱 종료의
        취소도 이 태스크가 끝나는 자리라 꼭 한 번이다. 줄을 끝내는 것과 await 없이 한 걸음이다
        (모듈 독스트링). 취소된 태스크의 `finally` 라 여기서 await 하면 그 자리에서 다시 취소된다.
        """
        try:
            first = await _take_first(events)
            if isinstance(first, Exception):
                failure.error = first
                return
            self._live[first.run_id] = live
            try:
                await _offer_all(first, events, live, first_index)
            except Exception as error:
                self._stderr.write(_interruption(request_id, first, error))
            finally:
                if self._live.get(first.run_id) is live:
                    del self._live[first.run_id]
        finally:
            if seat is not None:
                self._quota.give_back(seat)
            live.close()


async def _take_first(events: AsyncIterator[Event]) -> Event | Exception:
    """첫 이벤트, 또는 그 전에 난 예외. 실행 전 실패는 core 가 첫 yield 앞에서 던진다."""
    try:
        first = await anext(events, None)
    except Exception as error:
        return error
    return first if first is not None else RuntimeError("실행이 이벤트 없이 끝났다")


async def _offer_all(
    first: Event, events: AsyncIterator[Event], live: Live, first_index: int
) -> None:
    """첫 이벤트부터 결말까지 인덱스를 붙여 넣는다. 이벤트 사이에 await 가 없다 — `Runs._drive`."""
    index = first_index
    live.offer(Indexed(index, first))
    async for event in events:
        index += 1
        live.offer(Indexed(index, event))


def _interruption(request_id: str, first: Event, error: Exception) -> str:
    """실행이 도중에 멈췄다는 서버 기록 한 줄(질의). 요청 실패의 줄과 같이 추적 식별자를 든다."""
    name = type(error).__name__
    return f"실행 중단: request_id={request_id} run_id={first.run_id} {name}: {error}\n"
