"""HTTP 채널의 라우터. 운영자 채널(`/runs`)과 최종 사용자 면(다른 접두사)이 한 수명을 나눠 쓴다.

운영자 채널에는 실행 하나의 이벤트 스트림을 돌려주는 라우트가 넷 있다. `POST /runs` 는 실행 하나를
일으키고, `POST /runs/{run_id}/approval` 은 멈춘 실행에 결정 하나를 내 재개한다. 재개 스트림의 첫
이벤트는 그 결정이고 재생된 사실은 다시 나가지 않는다(ADR 0009, 0014).
`POST /runs/{run_id}/continuation` 은 끝난 실행을 이어 가는 새 실행을 일으킨다. 본문은 `POST /runs`
와 같고 스트림도 같다(ADR 0022). 앞 실행은 경로에만 있다 — 본문에 두면 기본값을 둘 수 없어 지금의
모든 호출이 `null` 을 보내야 하고, 본문 둘의 유니온은 형식 오류의 경로가 두 멤버의 이름으로 함께
실린다. 접미사가 있는 이유는 `verbatim` 이 슬래시까지 잡기 때문이다. 접미사 없는
`/{run_id:verbatim}` 을 결정 경로 앞에 두면 `{id}/approval` 을 통째로 잡는다.
`GET /runs/{run_id}/subscription` 은 끊긴 쪽이 다시 붙는 자리다(ADR 0075). 스트림이 아닌 라우트는
`POST /runs/{run_id}/stop` 하나이고 도는 실행을 멈춘다(`stopping` 모듈). 최종 사용자 면의 경로와 그
항목 스트림은 `end_user` 모듈이다.

**응답은 첫 이벤트를 받은 뒤에 시작한다**(ADR 0014). 스트리밍 응답은 첫 바이트 전에 상태
코드를 확정하므로, 실행 전 실패(`PluginError` 계열)는 첫 이벤트 전에 갈라야 상태 코드와 봉투로
답할 수 있다. FastAPI 는 의존성을 전부 푼 뒤에 SSE 제너레이터를 부르고 응답을 시작한다. 그래서
의존성이 실행을 일으키고 첫 이벤트를 기다리며, 그 전의 예외는 의존성에서 던져져 기존 예외 핸들러를
지나 봉투가 된다. 제너레이터 안에서 첫 yield 전에 던지면 이미 200 이 나간 뒤이고, 그 예외는 태스크
그룹의 예외 그룹으로 감싸져 표의 마지막 갈래(고정 문구의 500)로 간다. 응답을 직접 만들어 돌려주는
길로 가면 FastAPI 가 제너레이터 라우트에만 붙이는 keepalive 를 잃는다. 실행을 일으키는 경로 셋이
같다 —
`run()`(이어 가기도)에서는 `run_started` 앞이, `resume()` 에서는 결정 이벤트 앞이 실행 전이다.

**스트림은 이벤트와 쓰고 있는 글의 조각(`writing`)의 합(`OperatorMessage`)이다**(ADR 0075). 이벤트의
프레임은 `data:` 한 줄과 `id:` 한 줄이고 `id` 는 그 이벤트가 트레이스에서 서는 자리(0부터)다.
조각의 프레임은 트레이스에 근거가 없어 `data:` 한 줄뿐이다. 그래서 `Last-Event-ID` 는 이벤트의 것만
센다. `event:` 와 `retry:` 는 싣지 않고, 종류는 JSON 의 `type` 한 곳에 있다(ADR 0014). 계약의 항목
스키마는 FastAPI 의 정형이라 `event`·`id`·`retry` 를 선택 필드로 광고하지만 그대로 둔다(ADR 0014 의
2026-09-24 이력). 이벤트의 `data` 는 지금 판이 쓰는 트레이스 줄과 같은 글자다. 옛 판이 쓴 줄을
구독이 읽어 보내면 그 뒤에 생긴 칸이 기본값(`null` 이나 빈 글·목록·객체)으로 붙는다.
조각은 보여도 되는 글로 표시한 모델 호출(`audience="user"`)의 것만 나가고, 실행을 일으키는
라우트 셋이 `run()`·`resume()` 에 실행 손잡이를 넘겨 받는다(`runs.Live`). `data` 에 싣는 합과
`id` 를 함께 내는 방법은 `end_user` 모듈과 같다(`ServerSentEvent` 와 `SkipJsonSchema`).

**다시 연결한 쪽은 놓친 이벤트, `so_far` 하나, 그 뒤에 오는 것을 받는다.** 첫 걸음(자기 실행 읽기 →
`Last-Event-ID` 의 범위 → 실행 중 목록 보기)은 await 없이 한 걸음이고 이유는 `end_user` 모듈과 같다.
끝났거나 일시정지한 실행이면 남은 이벤트를 보내고 닫는다(`so_far` 없음). 결말이 없는데 이 서버가
맡아 돌리는 실행이 아니면 스트림을 열지 않고 409 다 — 화면은 트레이스를 다시 읽는 길로 돌아간다.
최종 사용자 면의 끝내지 못함 항목에 해당하는 것은 없다. 운영자 채널에는 구독 수의 상한도 없다.

운영자 채널의 주체와 결정의 승인자는 조립이 넘긴 주체 하나이고 본문에서 받지 않는다(ADR 0015).
모델도 시작 때 조립이 정한 것이다. 같은 실행에 동시에 온 둘째 결정이 409 인 것은 이 모듈이 아니라
core `resume()` 이 지킨다. 이유는 그 독스트링에 있다.
"""

# `from __future__ import annotations` 를 두지 않는다. 라우트가 라우터 안에서 만든 의존성을 주해의
# `Depends(...)` 로 가리키는데, FastAPI 는 문자열 주해를 모듈 전역에서만 풀어 지역의 클로저를 찾지
# 못하고 앱의 스키마를 만들다 실패한다.

from collections.abc import AsyncIterable, AsyncIterator
from dataclasses import dataclass
from typing import Annotated, TextIO

from fastapi import APIRouter, Body, Depends, Header, HTTPException, Path, Request, Response
from fastapi.sse import ServerSentEvent
from pydantic.json_schema import SkipJsonSchema

from agent_os import sdk
from agent_os.channel.http.bodies import Decision, StartRun
from agent_os.channel.http.end_user import end_user_router
from agent_os.channel.http.items import Writing
from agent_os.channel.http.resubscribe import LAST_EVENT_ID_PATTERN, first_unsent_index
from agent_os.channel.http.runs import Backlog, Indexed, Live, Runs, RunStream
from agent_os.channel.http.stopping import stop_own_run
from agent_os.core.handle import Writing as Piece
from agent_os.core.ports import (
    Clock,
    ModelSource,
    PluginSource,
    ToolSource,
    TraceStore,
    run_status,
)
from agent_os.core.run import NoLoginCheck, read_own_run, resume, run
from agent_os.http.auth import operator_of
from agent_os.http.errors import request_id_of
from agent_os.http.permissions import REQUIRE_PERMISSION
from agent_os.http.routes import EventSourceWithJsonErrors, documented_errors
from agent_os.sdk import RUN_ID_PATTERN, PluginName, Principal, RunId

# 운영자 채널 라우트의 접두사(ADR 0015). 한 값이라 라우트가 이 접두사 밖에 설 길이 없다.
CHANNEL_PREFIX = "/runs"

# 스트림의 항목. sdk 의 판별 유니온에 이름을 준 별칭이라 계약에 `Event` 라는 이름 있는 타입이
# 생기고, 트레이스 상세의 `TraceEvent` 와 같은 멤버 컴포넌트를 가리킨다. 트레이스 상세가 아닌
# 이유는 스트림이 이 런타임이 방금 낸 이벤트라 모르는 종류의 표지가 들 자리가 없기 때문이다(ADR
# 0010 의 2026-09-24 이력). 별칭이 없으면 항목이 `Streamitem …` 이라는 제목의 익명 유니온으로
# 계약에 인라인된다. sdk 는 바뀌지 않는다.
type Event = sdk.Event
# 스트림 하나에 실리는 것. 이벤트와 쓰고 있는 글의 조각이다(ADR 0075). `Event` 는 컴포넌트로 남아
# 화면 코드가 이름으로 쓴다(프로브 `.scratch/answer-streaming/probes/wire/writing_frames.py`).
type OperatorMessage = Event | Writing


def channel_router(
    *,
    plugins: PluginSource,
    default_model: PluginName,
    models: ModelSource,
    tools: ToolSource,
    trace: TraceStore,
    clock: Clock,
    principal: Principal,
    run_timeout_seconds: float | None,
    end_user_concurrent_runs: int | None,
    stderr: TextIO,
) -> APIRouter:
    """채널 라우터. 실행을 소유하는 수명을 들고 있어 앱에 붙으면 그 수명이 앱의 수명에 합쳐진다.

    라우터 하나에 접두사 둘이다 — 운영자 채널과 최종 사용자 면이 같은 `Runs`(앱의 수명과 실행 중
    목록)를 나눠 쓴다. 실행 중 목록이 하나라야 어느 면에서 일으킨 실행이든 도는 동안 이름표가
    하나이고, 수명이 닫힐 때 남은 실행이 모두 취소된다. 접두사마다 무엇이 여는지는 조립 층이 인증
    표로 정한다.

    포트는 조립 층이 만들어 넘기고 라우터는 받은 것만 쓴다(ADR 0010). 트레이스 포트는 관리 라우터와
    같은 것이라 채널에서 일으킨 실행이 같은 앱의 관리 API 에 바로 보인다. 운영자 채널의 주체는
    조립이 넘긴 것이고, 최종 사용자 면의 주체는 요청마다 서명 토큰이 정한다.

    전역 동시 실행 상한은 최종 사용자 경로의 칸을 세는 실행 중 목록이 받는다. 없음은 채널의
    기본값이다(`limits`). 운영자 채널의 실행은 칸을 차지하지 않는다(ADR 0023).
    """
    runs = Runs(stderr=stderr, clock=clock, end_user_concurrent_runs=end_user_concurrent_runs)
    router = APIRouter(lifespan=runs.lifespan)
    router.include_router(
        _operator_router(
            runs,
            plugins=plugins,
            default_model=default_model,
            models=models,
            tools=tools,
            trace=trace,
            clock=clock,
            principal=principal,
            run_timeout_seconds=run_timeout_seconds,
        )
    )
    router.include_router(
        end_user_router(
            runs,
            plugins=plugins,
            default_model=default_model,
            models=models,
            tools=tools,
            trace=trace,
            clock=clock,
            run_timeout_seconds=run_timeout_seconds,
        )
    )
    return router


async def _framed(
    items: AsyncIterable[Indexed | Piece],
) -> AsyncIterator[ServerSentEvent | Writing]:
    """실행 중 목록의 받는 쪽이 받은 것의 프레임들. 이벤트는 `id` 를 단 원문이고 조각은 `id` 없는
    `writing` 이다. 실행을 일으킨 응답과 구독의 실시간 전달이 쓴다."""
    async for item in items:
        if isinstance(item, Piece):
            yield Writing(part=item.part, text=item.text)
        else:
            yield ServerSentEvent(data=item.event, id=str(item.index))


@dataclass(frozen=True)
class _Subscription:
    """구독 하나가 보낼 것. 읽은 트레이스의 이벤트, 보낼 첫 자리, 도는 실행이면 붙은 실시간 전달과
    붙을 때 쓰고 있던 글."""

    events: tuple[sdk.Event, ...]
    start: int
    joined: tuple[Backlog, str] | None

    async def messages(self) -> AsyncIterator[ServerSentEvent | Writing]:
        """놓친 이벤트, 도는 실행이면 그 뒤에 `so_far` 하나와 실시간 전달. 붙은 줄을 닫는 것은
        구독의 의존성이다(`close`)."""
        for index in range(self.start, len(self.events)):
            yield ServerSentEvent(data=self.events[index], id=str(index))
        if self.joined is None:
            return
        backlog, writing = self.joined
        # 든 글이 비었어도 보낸다. 끊긴 사이에 버려진 글은 이벤트로도 남지 않아, 빈 `so_far` 가
        # 없으면 화면이 끊기기 전에 모은 글을 계속 보인다.
        yield Writing(part="so_far", text=writing)
        async for message in _framed(backlog):
            yield message

    def close(self) -> None:
        """붙은 줄을 닫는다(명령). 실행이 그 줄에 더 넣지 않는다. 두 번 불러도 같다."""
        if self.joined is not None:
            backlog, _ = self.joined
            backlog.close()


def _account_of(request: Request) -> str | None:
    """요청을 보낸 운영자 계정의 이름(질의). 로그인 쿠키의 짧은 JWT 에 든 `sub` 이다. 이름 규칙에
    맞는 값만 온다 — 서명을 검증한 JWT 의 값이고 계정을 만들 때 이름 규칙을 지났다(명세 admin-login
    "이벤트의 두 칸").

    운영자 채널에서 없음은 조립의 결함이다. 갈래가 있는 이유는 `operator_of` 의 독스트링에 있다.
    """
    claims = operator_of(request)
    return None if claims is None else claims.name


def _operator_router(
    runs: Runs,
    *,
    plugins: PluginSource,
    default_model: PluginName,
    models: ModelSource,
    tools: ToolSource,
    trace: TraceStore,
    clock: Clock,
    principal: Principal,
    run_timeout_seconds: float | None,
) -> APIRouter:
    """운영자 채널의 라우터. 운영자 로그인이 열고 원문 이벤트와 원문 에러를 싣는다(ADR 0023).

    상한이 없다 — 실행은 실행 중 목록의 칸을 차지하지 않고 429 를 내지 않는다(ADR 0023). 연결마다의
    백로그(`runs`)만 최종 사용자 면과 같다.
    """
    router = APIRouter(
        prefix=CHANNEL_PREFIX,
        responses=documented_errors(500),
        dependencies=[REQUIRE_PERMISSION],
    )

    async def started(body: StartRun, request: Request, previous_run: RunId | None) -> RunStream:
        """새 실행을 일으키고 첫 이벤트를 받는다. 시작과 이어 가기가 앞 실행 하나만 다르게 준다.

        쿠키로 로그인한 운영자 계정의 이름을 요청한 계정으로 core 에 넘긴다(`_account_of`).
        """
        live = Live()
        events = run(
            body.agent,
            body.request,
            principal,
            previous_run=previous_run,
            requesting_account=_account_of(request),
            login=NoLoginCheck(),
            timeout_seconds=run_timeout_seconds,
            handle=live.handle,
            plugins=plugins,
            default_model=default_model,
            models=models,
            tools=tools,
            trace=trace,
            clock=clock,
        )
        return await runs.start(
            events, request_id=request_id_of(request), first_index=0, end_user=None, live=live
        )

    async def run_stream(body: StartRun, request: Request) -> RunStream:
        """실행을 일으키고 첫 이벤트를 받는다. 응답은 이것이 돌아온 뒤에 시작한다.

        `started` 를 바로 의존성으로 걸지 않는 이유는 FastAPI 가 그 시그니처의 `previous_run` 을
        질의 파라미터로 읽기 때문이다. 경로마다 앞 실행을 고정한 래퍼 하나가 의존성이다.
        """
        return await started(body, request, None)

    # 404 는 없는 에이전트, 409 는 꺼진 것을 부르면 core 가 던지는 `Disabled` 를 표가 옮긴 것(ADR
    # 0017, 요청한 에이전트이거나 그것이 쓰는 mcp 와 모델과 스킬이다), 500 은 그 밖의 구성
    # 오류다. 재개할 수 없는 상태를 만나는 것은 재개 라우트뿐이고, 이어 갈 수 없는 앞 실행을
    # 만나는 것은 이어 가기 라우트뿐이다.
    @router.post(
        "",
        operation_id="start_run",
        summary="실행 하나를 일으켜 그 이벤트를 생기는 대로 흘린다",
        response_class=EventSourceWithJsonErrors,
        responses=documented_errors(401, 403, 404, 409, 422),
    )
    async def start_run(
        stream: Annotated[RunStream, Depends(run_stream)],
    ) -> AsyncIterator[OperatorMessage | SkipJsonSchema[ServerSentEvent]]:
        async for message in _framed(stream.items()):
            yield message

    async def resume_stream(
        run_id: Annotated[str, Path(pattern=RUN_ID_PATTERN)],
        decision: Annotated[Decision, Body()],
        request: Request,
    ) -> RunStream:
        """결정을 내고 재개된 실행의 첫 이벤트(그 결정)를 받는다. 응답은 이것이 돌아온 뒤에 선다.

        실행의 상태도 주체도 결정의 자리도 플러그인의 켜짐도 먼저 확인하지 않는다. 부재와 다른
        주체와 재개 불가와 꺼짐은 core 의 `resume()` 이 던진 타입을 표가 옮긴다. 채널이 포트나
        `run_status()` 로 먼저 보면 판정 순서(자기 실행 읽기 → 형식 1 → 일시정지 아님 → 자리 →
        고리 → 준비)가 core 밖으로 샌다(ADR 0014 와 그 2026-09-28·2026-10-05 이력, ADR 0017).
        """
        live = Live()
        events = resume(
            RunId(run_id),
            decision.pause_index,
            decision.to_core(),
            principal,
            deciding_account=_account_of(request),
            login=NoLoginCheck(),
            timeout_seconds=run_timeout_seconds,
            handle=live.handle,
            plugins=plugins,
            default_model=default_model,
            models=models,
            tools=tools,
            trace=trace,
            clock=clock,
        )
        return await runs.start(
            events,
            request_id=request_id_of(request),
            first_index=decision.pause_index + 1,
            end_user=None,
            live=live,
        )

    # 404 는 없는 실행, 409 는 결정을 받을 수 없는 실행이다. 뜻이 다섯이고 메시지가 가른다 — 그
    # 실행이 다른 주체의 것(ADR 0009 의 2026-10-03 이력), 형식 1 트레이스(ADR 0014), 일시정지가 아닌
    # 실행, 지금의 일시정지가 아닌 자리를 든 결정(ADR 0014 의 2026-09-28 이력), 그 실행의 에이전트나
    # 그것이 쓰는 mcp 나 모델이나 스킬이 꺼짐(ADR 0017, ADR 0040, ADR 0041). 받지 않은 결정은 쓰이지
    # 않는다. 꺼짐이면 다시 켠 뒤 같은 결정을 보낼 수 있다. 자리 어긋남은 그 결정이 본 일시정지가
    # 이미 지나간 것이라 같은 결정은 다시 보내도 받아들여지지 않는다. 트레이스가 가리키는 에이전트가
    # 사라진 실행은 요청이 아니라 서버의 기록이 댄 이름이라 404 가 아니라 500 이다(ADR 0014 의
    # 2026-09-24 이력). `{run_id}` 는 `traces/{run_id}.jsonl` 로 조립되는 원격 입력이라 관리의
    # `/traces/{run_id}` 와 같이 `verbatim` 과 sdk 의 패턴을 지난다. 계약의 경로는 변환기 없이
    # 적힌다.
    @router.post(
        "/{run_id:verbatim}/approval",
        operation_id="decide_approval",
        summary="멈춘 실행에 결정 하나를 내고 재개된 실행의 이벤트를 생기는 대로 흘린다",
        response_class=EventSourceWithJsonErrors,
        responses=documented_errors(401, 403, 404, 409, 422),
    )
    async def decide_approval(
        stream: Annotated[RunStream, Depends(resume_stream)],
    ) -> AsyncIterator[OperatorMessage | SkipJsonSchema[ServerSentEvent]]:
        async for message in _framed(stream.items()):
            yield message

    async def continue_stream(
        run_id: Annotated[str, Path(pattern=RUN_ID_PATTERN)], body: StartRun, request: Request
    ) -> RunStream:
        """앞 실행을 가리켜 새 실행을 일으키고 첫 이벤트를 받는다. 응답은 이것이 돌아온 뒤에 선다.

        앞 실행의 존재도 상태도 주체도 먼저 확인하지 않는다. 부재, 다른 주체, 이어 갈 수 없음, 꺼짐,
        깨진 고리는 core 의 `run()` 이 던진 타입을 표가 옮긴다. 채널이 포트나 `run_status()` 로 먼저
        보면 판정 순서(앞 실행 → 고리 → 준비)가 core 밖으로 샌다(`.claude/rules/channel.md`).
        """
        return await started(body, request, RunId(run_id))

    # 404 는 없는 앞 실행이거나 없는 에이전트이고 메시지가 가른다. 409 는 뜻이 셋이고 메시지가
    # 가른다 — 앞 실행이 다른 주체의 것(`DifferentPrincipal`), 앞 실행이 `run_finished` 로 끝나지
    # 않음 (`NotContinuable`, 메시지가 실패·일시정지·결말 없음을 든다), 요청한 에이전트나 그것이
    # 쓰는 mcp 나 모델이나 스킬이 꺼짐(`Disabled`). 500 은 거슬러 읽는 고리가 깨진 것(없거나
    # 손상이거나 주체가 다르거나 끝나지 않았거나 순환하는 실행)과 그 밖의 구성 오류이고, 봉투의
    # `message` 가 그 `PluginError` 의 문구라 운영자가 어느 실행을 되살려야 하는지 안다. 전부 실행
    # 식별자를 만들기 전이라 트레이스가 생기지 않는다(ADR 0022). `{run_id}` 는 결정 경로와 같이
    # `verbatim` 과 sdk 의 패턴을 지난다.
    @router.post(
        "/{run_id:verbatim}/continuation",
        operation_id="continue_run",
        summary="끝난 실행을 이어 가는 새 실행을 일으켜 그 이벤트를 생기는 대로 흘린다",
        response_class=EventSourceWithJsonErrors,
        responses=documented_errors(401, 403, 404, 409, 422),
    )
    async def continue_run(
        stream: Annotated[RunStream, Depends(continue_stream)],
    ) -> AsyncIterator[OperatorMessage | SkipJsonSchema[ServerSentEvent]]:
        async for message in _framed(stream.items()):
            yield message

    def first_step(run_id: RunId, last_event_id: str | None) -> _Subscription:
        """구독의 첫 걸음. 자기 실행 읽기와 범위 확인과 실행 중 목록 보기가 await 없이 한 걸음이다.
        붙기와 글 읽기 사이에 조각이 지나가면 그 조각이 두 번 가거나 빠진다.

        트레이스의 결말이 실행 중 목록 보기보다 우선한다 — 마지막 이벤트를 쓴 실행이 도구 연결을
        닫는 동안 실행 중 목록에 남는 창이 있다. 실행이 있는데 결말이 없고 실행 중 목록에도 없으면
        (다른 프로세스가 돌리거나 서버가 다시 떠 사라진 실행) 409 다.
        """
        events = read_own_run(trace, run_id, principal, None).events
        start = first_unsent_index(last_event_id, len(events) - 1)
        if run_status(events[-1]) != "unfinished":
            return _Subscription(events=events, start=start, joined=None)
        joined = runs.join(run_id)
        if joined is None:
            raise HTTPException(
                status_code=409,
                detail=f"실행 {run_id} 은 이 서버가 맡아 돌리는 실행이 아니다",
            )
        return _Subscription(events=events, start=start, joined=joined)

    # 동기 함수로 두지 않는 까닭과 yield 하는 의존성인 까닭은 `end_user` 의 구독과 같다 — 첫 걸음이
    # 이벤트 루프 밖으로 나가면 안 되고, 붙은 줄은 응답이 끝난 뒤 FastAPI 가 닫아야 막힌 채 떠난
    # 받는 쪽의 줄도 닫힌다.
    async def subscription(
        run_id: Annotated[str, Path(pattern=RUN_ID_PATTERN)],
        last_event_id: Annotated[str | None, Header(pattern=LAST_EVENT_ID_PATTERN)] = None,
    ) -> AsyncIterator[_Subscription]:
        subscribed = first_step(RunId(run_id), last_event_id)
        try:
            yield subscribed
        finally:
            subscribed.close()

    # 404 는 없는 실행이다. 409 는 뜻이 셋이고 메시지가 가른다 — 그 실행이 다른 주체의 것(최종
    # 사용자의 실행), `Last-Event-ID` 가 트레이스의 마지막 자리보다 큼, 결말이 없는데 이 서버가 맡아
    # 돌리는 실행이 아님. 구독은 읽기라 권한은 `view` 이고(`http/permissions.py`) 상한이 없다.
    @router.get(
        "/{run_id:verbatim}/subscription",
        operation_id="subscribe_run",
        summary="실행에 다시 붙어 놓친 이벤트부터 결말까지 흘린다",
        response_class=EventSourceWithJsonErrors,
        responses=documented_errors(401, 403, 404, 409, 422),
    )
    async def subscribe_run(
        subscribed: Annotated[_Subscription, Depends(subscription)],
    ) -> AsyncIterator[OperatorMessage | SkipJsonSchema[ServerSentEvent]]:
        async for message in subscribed.messages():
            yield message

    # 결말은 이 요청의 응답이 아니라 이미 열린 스트림으로 간다(ADR 0075). 그래서 202 이고 본문이
    # 없다. 404 는 없는 실행이다. 409 는 뜻이 넷이고 메시지가 가른다 — 다른 주체의 것(최종
    # 사용자의 실행), 승인을 기다림, 이미 끝남, 이 서버가 맡아 돌리지 않음(`stopping`). 남이 시작한
    # 운영자의 실행도 멈추고, 멈춘 계정은 요청한 계정과 따로 기록된다. 권한은 `start_runs` 다.
    # `async def` 인 까닭은 `stop_own_run` 의 독스트링에 있다.
    @router.post(
        "/{run_id:verbatim}/stop",
        operation_id="stop_run",
        summary="도는 실행을 멈춘다. 결말은 열린 스트림으로 온다",
        status_code=202,
        response_class=Response,
        responses=documented_errors(401, 403, 404, 409, 422),
    )
    async def stop_run(
        run_id: Annotated[str, Path(pattern=RUN_ID_PATTERN)], request: Request
    ) -> Response:
        account = _account_of(request)
        stop_own_run(runs, trace, RunId(run_id), principal, None, account=account)
        return Response(status_code=202)

    return router
