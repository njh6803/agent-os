"""최종 사용자 면. 사이트가 서명한 토큰으로 자기 실행을 시작·결정·구독하고 이어 간다(ADR 0023).

경로는 접두사 `/end-user` 아래 다섯이다. 시작(`POST /end-user/runs`, 본문은 `StartRun`), 결정
(`POST /end-user/runs/{run_id}/approval`, 본문은 `Decision`), 구독
(`GET /end-user/runs/{run_id}/subscription`, 선택 헤더 `Last-Event-ID`), 이어 가기
(`POST /end-user/runs/{run_id}/continuation`, 본문은 `StartRun`, ADR 0022 의 첫째 2026-10-15
이력), 멈추기(`POST /end-user/runs/{run_id}/stop`, 본문 없음, ADR 0075). 접두사를 `/runs` 와 가른
이유는 nginx 가 바깥에 넘기는 경로를 그 접두사 하나로 만들기 위해서다(ADR 0024) — 운영자의 로그인
쿠키와 원문 스트림이 원격에 닿지 않는다. 인증 미들웨어가 이 접두사 아래를 서명 토큰으로만 열고,
지난 요청의 신원(`http/sites.py` 의 `EndUser`)을 요청에 심는다. 주체도 승인자도 본문에서 받지
않는다(ADR 0015).

**판정은 core 가 한다.** 라우트는 core 에 그 사이트의 열 에이전트 목록을 넘길 뿐 에이전트가 목록
안인지, 실행이 누구의 것인지, 상태가 어떤지 먼저 보지 않는다(`.claude/rules/channel.md`). 결정과
구독에서 실행의 에이전트와 주체는, 이어 가기에서 앞 실행의 주체와 상태는 트레이스 안에 있어, 채널이
먼저 보면 트레이스를 먼저 읽어 판정 순서가 core 밖으로 샌다. 이어 가기가 열 에이전트 목록으로 보는
것은 본문이 요청한 에이전트다. 상태 코드는 표가 이 면의 것으로 옮긴다 — 남의 실행, 그 주체와 견주기
전에 읽다 손상을 만난 실행, 없는 실행, 열 에이전트 밖의 실행은 모두 같은 404 고정 문구이고, 주체를
확인한 뒤의 구성이나 기록의 고장은 어느 경로에서나 500 고정 문구다(`agent_os.http.errors`, ADR 0023
의 2026-10-16 이력).

**항목의 프레임은 `data:` 한 줄과 `id:` 한 줄이다.** `data` 는 최종 사용자 항목 하나(`items`)이고
`id` 는 그 항목의 근거인 트레이스 인덱스의 십진 글자다. 결정 본문의 `pause_index` 는 일시정지 항목의
`id` 이고, 끊긴 쪽은 마지막으로 받은 `id` 를 `Last-Event-ID` 로 보내 그다음부터 받는다. `event:` 와
`retry:` 는 싣지 않는다. FastAPI 는 `ServerSentEvent(data=항목, id=…)` 를 yield 하면 두 줄을 쓰고,
반환 주해에 메시지 합(`EndUserMessage`, 항목 유니온과 조각)과 `SkipJsonSchema[ServerSentEvent]` 를
함께 두면 계약의 스트림 항목 스키마가 그 합을 바로 가리킨다(이름 있는 유니온을 바로 가리키는 것은
`.scratch/end-user-channel/probes/sse_id_frames.py` 모양 E, 타입 우회 없이 `check_types.py` 가
쟀고, 조각을 함께 싣는 합은 `.scratch/answer-streaming/probes/wire/writing_frames.py` 가 쟀다). 그
대가로 FastAPI 의 정의 수집이 `ServerSentEvent` 를 어디서도 가리키지 않는 컴포넌트로 계약에 남긴다.
후처리로 지우지 않는다(ADR 0014 의 2026-09-24 이력이 같은 종류의 후처리를 거부했다).

**쓰고 있는 글의 조각(`writing`)은 `data:` 한 줄뿐이다**(ADR 0075). 항목이 아니고 트레이스에 근거가
없어 `id` 가 없다. 그래서 `Last-Event-ID` 는 항목의 것만 센다. 보여도 되는 글로 표시한 모델
호출(`audience="user"`)의 글만 나가고, 라우트가 `run()`·`resume()` 에 실행 손잡이를 넘겨
받는다(`runs.Live`).

**시작·결정·이어 가기의 응답은 실행 중 목록의 받는 쪽 하나다.** 처음부터(결정은 결정 항목부터) 받는
구독과 같은 프레임이고, 응답은 첫 이벤트를 받은 뒤에 시작한다(`router` 모듈 독스트링). 이어 가기의
첫 항목은 새 실행의 시작 항목이다.

**상한은 이 면에만 걸린다**(`limits` 모듈, ADR 0023). 멈추기에는 걸지 않는다 — 상한에 걸려 멈추지
못하면 상한을 쓴 실행을 끝낼 길이 없다. 검사의 자리는 인증과 본문 검증 뒤, core 앞이다. 시작과 이어
가기는 요청 글자 수(422) → 동시 실행과 시간당 실행(429) 순이고, 결정은 동시 실행과 시간당 실행(429),
구독은 구독 수(429)다. 시작·결정·이어 가기의 칸은 실행 중 목록이 차지하고 돌려준다(`Runs.start`).
구독 수는 구독의 의존성이 들어올 때 세고, 응답이 끝난 뒤 FastAPI 가 요청 단위로 그 의존성을 닫을 때
줄인다. 응답의 제너레이터에 맡기지 않는 이유는 `subscription` 의 독스트링이다.

**구독의 첫 걸음은 한 걸음이다.** core 의 자기 실행 읽기(`read_own_run`) → `Last-Event-ID` 의 범위 →
실행 중 목록 보기(도는 실행이면 실시간 전달에 붙으며 지금 쓰고 있는 글을 함께 읽는다) 사이에
await 가 없다. 그 사이에 실행이 이벤트나 조각을 내 빠지거나 두 번 나가지 않는다. 그 뒤 트레이스에서
`Last-Event-ID` 다음 인덱스부터 투영해 보내고 네 갈래로 간다. 마지막 이벤트가 끝남·실패면 닫는다.
일시정지면 그 항목까지 보내고 닫는다. 실행 중 목록에 있으면 놓친 항목 뒤에 `so_far` 조각 하나(쓰고
있는 글이 없으면 빈 글)를 보내고 실시간 전달에서 오는 것을 결말까지 보낸다. 실행 중 목록에 없고
결말도 없으면(서버가 다시 떠 사라진 실행) 끝내지 못함 항목으로 닫고 그 `id` 는 마지막 이벤트의
인덱스 + 1 이다. **트레이스의 결말이 실행 중 목록 보기보다 우선한다** — 마지막 이벤트를 쓴 실행이
도구 연결을 닫는 동안 실행 중 목록에 남는 창이 있다. 결정의 자리가 오래됐는지는 보지 않는다. 구독은
읽기다.
"""

# `from __future__ import annotations` 를 두지 않는다. 이유는 `router` 모듈의 같은 주석이다.

from collections.abc import AsyncIterable, AsyncIterator
from dataclasses import dataclass
from typing import Annotated

from fastapi import APIRouter, Body, Depends, Header, Path, Request, Response
from fastapi.sse import ServerSentEvent
from pydantic.json_schema import SkipJsonSchema

from agent_os.channel.http.bodies import Decision, StartRun
from agent_os.channel.http.items import EndUserMessage, UnfinishedItem, Writing, project
from agent_os.channel.http.limits import (
    DEFAULT_REQUEST_CHARS,
    SubscriptionQuota,
    check_request_chars,
)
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
from agent_os.core.run import EndUserLogin, read_own_run, resume, run
from agent_os.http.auth import end_user_of
from agent_os.http.errors import request_id_of
from agent_os.http.routes import EventSourceWithJsonErrors, documented_errors
from agent_os.http.sites import EndUser
from agent_os.sdk import RUN_ID_PATTERN, Event, PluginName, RunId

# 서명 토큰이 여는 접두사이자 이 면의 라우트의 접두사(ADR 0023). 한 값이라 이 면의 라우트가 서명
# 토큰의 면 밖에 설 길이 없다. `/runs` 를 품지도 그것에 품기지도 않는다. 인증 표와 예외 표의 면을
# 넘기는 조립 층이 이것을 읽는다.
END_USER_PREFIX = "/end-user"
_RUNS = "/runs"

# 시작 경로와 이어 가기 경로의 422 설명. 요청 글자 수의 상한은 사이트 파일의 상한 표에서 오는
# 사이트마다 다른 값이라 계약에는 단위와 기본값만 글자로 적는다 — 본문이 `StartRun` 그대로라
# `maxLength` 를 둘 자리가 없다(명세의 2026-10-05 to-tickets 주석). 기본값은 서버가 재는 그 상수에서
# 읽는다.
_START_INVALID = (
    "요청의 형식이 올바르지 않거나 request 가 그 사이트의 글자 수 상한을 넘었다. 글자는 코드 "
    f"포인트(파이썬 len)로 세고 상한의 기본값은 {DEFAULT_REQUEST_CHARS:,}자다"
)


def end_user_router(
    runs: Runs,
    *,
    plugins: PluginSource,
    default_model: PluginName,
    models: ModelSource,
    tools: ToolSource,
    trace: TraceStore,
    clock: Clock,
    run_timeout_seconds: float | None,
) -> APIRouter:
    """최종 사용자 면의 라우터. 운영자 채널과 같은 `Runs` 를 받아 실행 중 목록 하나를 나눠 쓴다.

    구독 수의 셈은 이 라우터가 든다 — 앱 하나에 하나다.
    """
    router = APIRouter(prefix=END_USER_PREFIX, responses=documented_errors(500))
    subscriptions = SubscriptionQuota()

    async def started(body: StartRun, request: Request, previous_run: RunId | None) -> RunStream:
        """서명한 주체로 새 실행을 일으키고 첫 이벤트를 받는다. 시작과 이어 가기가 앞 실행 하나만
        다르게 준다.

        에이전트가 그 사이트의 열 에이전트 목록 안인지도, 앞 실행이 있는지·누구의 것인지·끝났는지도
        먼저 보지 않는다. core 의 `run()` 이 판정하고(이어 가기는 앞 실행 → 고리 → 준비) 표가 옮긴다
        — 목록 밖이면 core 가 없는 에이전트와 같은 `Absent` 를 던지고 매니페스트를 읽지 않는다.
        상한은 그보다 먼저다 — 요청 글자 수를 여기서 보고, 동시 실행과 시간당 실행은 실행 중 목록이
        실행을 받으며 본다. 그래서 남의 앞 실행에 보낸 이어 가기도 404 보다 429 가 먼저다.
        """
        user = _signed_in(request)
        check_request_chars(body.request, user.site)
        live = Live()
        events = run(
            body.agent,
            body.request,
            user.principal,
            handle=live.handle,
            previous_run=previous_run,
            login=_login_of(user),
            visible_agents=user.site.agents,
            timeout_seconds=run_timeout_seconds,
            plugins=plugins,
            default_model=default_model,
            models=models,
            tools=tools,
            trace=trace,
            clock=clock,
        )
        return await runs.start(
            events, request_id=request_id_of(request), first_index=0, end_user=user, live=live
        )

    async def start_stream(body: StartRun, request: Request) -> RunStream:
        """실행을 일으키고 첫 이벤트를 받는다. 응답은 이것이 돌아온 뒤에 시작한다.

        `started` 를 바로 의존성으로 걸지 않는 이유는 FastAPI 가 그 시그니처의 `previous_run` 을
        질의 파라미터로 읽기 때문이다. 경로마다 앞 실행을 고정한 래퍼 하나가 의존성이다.
        """
        return await started(body, request, None)

    # 404 는 목록 밖이거나 없는 에이전트이고 메시지가 같다. 409 는 운영자가 꺼 둔 것을 부른 것이고
    # 종류와 이름 없는 고정 문구다. 422 는 본문의 형식이거나 요청 글자 수의 상한이다. 429 는
    # 요청하는 쪽의 동시 실행이나 시간당 실행의 상한이고 404·409 보다 먼저다. 500 은 그 밖의 구성
    # 오류이고 고정 문구다 — 원문은 서버 기록에만 있다.
    @router.post(
        _RUNS,
        operation_id="start_end_user_run",
        summary="서명한 최종 사용자로 실행 하나를 일으켜 그 항목을 생기는 대로 흘린다",
        response_class=EventSourceWithJsonErrors,
        responses=documented_errors(401, 404, 409, 422, 429, descriptions={422: _START_INVALID}),
    )
    async def start_end_user_run(
        stream: Annotated[RunStream, Depends(start_stream)],
    ) -> AsyncIterator[EndUserMessage | SkipJsonSchema[ServerSentEvent]]:
        async for frame in _framed(stream.items()):
            yield frame

    async def decide_stream(
        run_id: Annotated[str, Path(pattern=RUN_ID_PATTERN)],
        decision: Annotated[Decision, Body()],
        request: Request,
    ) -> RunStream:
        """서명한 주체의 결정을 내고 결정 항목부터 받는다. 응답은 이것이 돌아온 뒤에 선다.

        실행의 주체도 에이전트도 상태도 결정의 자리도 먼저 보지 않는다. 판정 순서는 core 의
        `resume()` 이다(자기 실행 읽기 → 형식 1 → 일시정지 아님 → 자리 → 고리 → 준비). 결정도
        동시 실행과 시간당 실행에 들고 그 검사는 core 보다 먼저다 — 남의 실행에 낸 결정도 404 보다
        429 가 먼저이고, 드러나는 것은 요청하는 쪽 자신의 셈뿐이다.
        """
        user = _signed_in(request)
        live = Live()
        events = resume(
            RunId(run_id),
            decision.pause_index,
            decision.to_core(),
            user.principal,
            handle=live.handle,
            login=_login_of(user),
            visible_agents=user.site.agents,
            timeout_seconds=run_timeout_seconds,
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
            end_user=user,
            live=live,
        )

    # 404 는 남의 실행, 없는 실행, 열 에이전트 밖의 실행, 손상된 실행이고 메시지가 모두 같은 고정
    # 문구다 — 손상된 트레이스의 주체는 믿을 수 없어 남의 것일 수 있다. 500 은 주체를 확인한 뒤의
    # 고장(깨진 고리, 기록이 가리키는 에이전트의 부재, mcp 와 모델과 스킬과 진입점의 구성 오류)이고
    # 고정 문구다 — 숨길 남이 없고 원인은 서버 기록에 있다(ADR 0023 의 2026-10-16 이력). 409 는 자기
    # 실행이 결정을 받을 수 없는 상태(형식 1, 일시정지 아님, 지나간 자리)이고 메시지가 가르며,
    # 꺼짐은 고정 문구다. 받지 않은 결정은 쓰이지 않는다.
    @router.post(
        f"{_RUNS}/{{run_id:verbatim}}/approval",
        operation_id="decide_end_user_approval",
        summary="서명한 최종 사용자의 멈춘 실행에 결정 하나를 내고 결정 항목부터 흘린다",
        response_class=EventSourceWithJsonErrors,
        responses=documented_errors(401, 404, 409, 422, 429),
    )
    async def decide_end_user_approval(
        stream: Annotated[RunStream, Depends(decide_stream)],
    ) -> AsyncIterator[EndUserMessage | SkipJsonSchema[ServerSentEvent]]:
        async for frame in _framed(stream.items()):
            yield frame

    def first_step(user: EndUser, run_id: RunId, last_event_id: str | None) -> _Subscription:
        """구독의 첫 걸음. 자기 실행 읽기와 범위 확인과 실행 중 목록 보기가 await 없이 한
        걸음이다."""
        own = read_own_run(trace, run_id, user.principal, user.site.agents)
        events = own.events
        start = first_unsent_index(last_event_id, len(events) - 1)
        joined = None if run_status(events[-1]) != "unfinished" else runs.join(run_id)
        backlog, writing = (None, "") if joined is None else joined
        return _Subscription(events=events, start=start, backlog=backlog, writing=writing)

    async def subscription(
        run_id: Annotated[str, Path(pattern=RUN_ID_PATTERN)],
        request: Request,
        last_event_id: Annotated[str | None, Header(pattern=LAST_EVENT_ID_PATTERN)] = None,
    ) -> AsyncIterator[_Subscription]:
        """구독 수를 세고 첫 걸음을 딛는다. 응답이 끝나면 붙은 실시간 전달을 닫고 구독 수를 줄인다.

        동기 함수로 두지 않는다 — FastAPI 가 동기 의존성을 워커 스레드에서 돌려 첫 걸음이 이벤트
        루프 밖으로 나가고, 그 사이에 실행이 이벤트를 내면 빠지거나 두 번 나간다.

        yield 하는 의존성인 이유는 닫는 자리다. FastAPI 는 응답이 끝난 뒤 요청 단위로 이것을
        닫는다(설치된 FastAPI 0.141.1 의 `routing.py` 를 읽었다). 응답의 제너레이터의 `finally` 에
        두면, 받는 쪽이 막힌 채 떠나 제너레이터가 yield 에 멈춘 채 버려졌을 때 다음 구독이 서기 전에
        구독 수가 줄지 않는다 — `test_응답이_막힌_채_떠난_구독도_구독_수를_돌려준다` 가 그 모양에서
        빨갛다. 제너레이터가 시작되기 전에 요청이 끝나는 경우도 같은 자리가 닫지만 그것은 코드를
        읽은 것이고 재지 않았다.
        """
        user = _signed_in(request)
        seat = subscriptions.take(user)
        try:
            subscribed = first_step(user, RunId(run_id), last_event_id)
            try:
                yield subscribed
            finally:
                subscribed.close()
        finally:
            subscriptions.give_back(seat)

    # 404 는 결정과 같다. 409 는 `Last-Event-ID` 가 트레이스의 마지막 인덱스보다 큰 것이다 —
    # 클라이언트가 서버의 기록보다 앞선 것을 봤다는 주장이라 상태가 맞지 않는다(끝내지 못함 항목의
    # `id` 를 되돌려 보낸 것이 여기 든다). 그 판정은 자기 실행 읽기의 네 판정 뒤라 남의 실행의
    # 길이가 드러나지 않는다. 429 는 주체의 구독 수이고 404·409 보다 먼저다 — 걸린 구독은 트레이스를
    # 읽지 않는다.
    @router.get(
        f"{_RUNS}/{{run_id:verbatim}}/subscription",
        operation_id="subscribe_end_user_run",
        summary="서명한 최종 사용자의 실행에 다시 붙어 놓친 항목부터 결말까지 흘린다",
        response_class=EventSourceWithJsonErrors,
        responses=documented_errors(401, 404, 409, 422, 429),
    )
    async def subscribe_end_user_run(
        subscribed: Annotated[_Subscription, Depends(subscription)],
    ) -> AsyncIterator[EndUserMessage | SkipJsonSchema[ServerSentEvent]]:
        async for frame in subscribed.frames():
            yield frame

    async def continue_stream(
        run_id: Annotated[str, Path(pattern=RUN_ID_PATTERN)], body: StartRun, request: Request
    ) -> RunStream:
        """서명한 주체의 앞 실행을 이어 가는 새 실행을 일으키고 첫 이벤트를 받는다. 응답은 이것이
        돌아온 뒤에 선다. 판정과 상한의 자리는 `started` 이다."""
        return await started(body, request, RunId(run_id))

    # 시작과 앞 실행 하나만 다르다(ADR 0022 의 첫째 2026-10-15 이력). 본문은 `StartRun` 그대로이고
    # 앞 실행은 경로에만 있다. 이유는 운영자 채널의 이어 가기와 같다(`router` 모듈 독스트링). 404 는
    # 앞 실행이 없거나 남의 것이거나(넘겨받을 수 있는 익명 실행은 남의 것이 아니다, ADR 0060)
    # 그 주체와 견주기 전에 읽다 손상을 만난 것, 요청한 에이전트가
    # 없거나 그 사이트의 열 에이전트 밖인 것이고 메시지가 모두 같은 고정 문구다. 500 은 주체를
    # 확인한 뒤의 고장(앞 실행 자신의 기록 규칙, 깨진 고리, 요청한 에이전트와 그것이 쓰는 mcp 와
    # 모델과 스킬과 진입점의 구성 오류)이고 결정과 같은 고정 문구다 — 404 로 덮으면 위젯이 저장한
    # 대화를 지운다(ADR 0023 의 2026-10-16 이력). 409 는 이어 갈 수 있는
    # 앞 실행이 끝나지 않은 것(메시지가
    # 실패·일시정지·결말 없음을 든다)과 꺼짐(고정 문구)이다. 422 와 429 는 시작과 같고 422 설명도
    # 시작의 것을 나눠 쓴다 — 본문이 같은 `StartRun` 이고 같은 상한을 지난다. 경로
    # 파라미터의 형식 오류는 그 설명의 "요청의 형식이 올바르지 않거나"가 덮는다. 전부 실행 식별자를
    # 만들기 전이라 거절된 이어 가기는 트레이스를 남기지 않는다.
    @router.post(
        f"{_RUNS}/{{run_id:verbatim}}/continuation",
        operation_id="continue_end_user_run",
        summary="서명한 최종 사용자의 끝난 실행을 이어 가는 새 실행을 일으켜 그 항목을 흘린다",
        response_class=EventSourceWithJsonErrors,
        responses=documented_errors(401, 404, 409, 422, 429, descriptions={422: _START_INVALID}),
    )
    async def continue_end_user_run(
        stream: Annotated[RunStream, Depends(continue_stream)],
    ) -> AsyncIterator[EndUserMessage | SkipJsonSchema[ServerSentEvent]]:
        async for frame in _framed(stream.items()):
            yield frame

    # 결말은 이 요청의 응답이 아니라 이미 열린 스트림으로 간다(ADR 0075). 그래서 202 이고 본문이
    # 없다. 404 는 결정과 같다. 409 는 자기 실행을 멈출 수 없는 까닭이고 메시지가 가른다 — 승인을
    # 기다림, 이미 끝남, 이 서버가 맡아 돌리지 않음(`stopping`). 429 는 없다. 계정이 없는 중지라
    # 끝남 이벤트의 계정 칸이 빈다. `async def` 인 까닭은 `stop_own_run` 의 독스트링에 있다.
    @router.post(
        f"{_RUNS}/{{run_id:verbatim}}/stop",
        operation_id="stop_end_user_run",
        summary="서명한 최종 사용자의 도는 실행을 멈춘다. 결말은 열린 스트림으로 온다",
        status_code=202,
        response_class=Response,
        responses=documented_errors(401, 404, 409, 422),
    )
    async def stop_end_user_run(
        run_id: Annotated[str, Path(pattern=RUN_ID_PATTERN)], request: Request
    ) -> Response:
        user = _signed_in(request)
        stop_own_run(runs, trace, RunId(run_id), user.principal, user.site.agents, account=None)
        return Response(status_code=202)

    return router


@dataclass(frozen=True)
class _Subscription:
    """구독 하나가 보낼 것. 읽은 트레이스의 이벤트, 보낼 첫 인덱스, 도는 실행이면 붙은 실시간
    전달과 붙을 때 쓰고 있던 글."""

    events: tuple[Event, ...]
    start: int
    backlog: Backlog | None
    writing: str

    async def frames(self) -> AsyncIterator[ServerSentEvent | Writing]:
        """네 갈래(모듈 독스트링). 붙은 줄을 닫는 것은 구독의 의존성이다(`close`)."""
        for index in range(self.start, len(self.events)):
            frame = _frame(index, self.events[index])
            if frame is not None:
                yield frame
        if run_status(self.events[-1]) != "unfinished":
            return
        if self.backlog is None:
            yield ServerSentEvent(data=UnfinishedItem(), id=str(len(self.events)))
            return
        # 든 글이 비었어도 보낸다. 끊긴 사이에 버려진 글은 항목으로도 이벤트로도 남지 않아, 빈
        # `so_far` 가 없으면 화면이 끊기기 전에 모은 글을 계속 보인다.
        yield Writing(part="so_far", text=self.writing)
        async for frame in _framed(self.backlog):
            yield frame

    def close(self) -> None:
        """붙은 줄을 닫는다(명령). 실행이 그 줄에 더 넣지 않는다. 두 번 불러도 같다."""
        if self.backlog is not None:
            self.backlog.close()


def _login_of(user: EndUser) -> EndUserLogin:
    """그 요청의 토큰이 말한 로그인 상태를 core 가 받는 값으로(질의). 시작·이어 가기·결정 셋이 이
    한 자리를 쓴다. 이어 가기는 이 값으로 로그인하기 전의 대화를 넘겨받는 것도 판정한다. 실행을
    일으키지 않는 구독은 넘기지 않는다."""
    return EndUserLogin(
        login_verified=user.login_verified, anonymous_principal=user.anonymous_principal
    )


def _signed_in(request: Request) -> EndUser:
    """서명 토큰을 지난 요청의 신원. 미들웨어가 이 접두사 아래를 언제나 검증하므로 없음은 조립의
    결함이고, 예기치 않은 실패의 500 고정 문구로 끝난다."""
    found = end_user_of(request)
    if found is None:
        raise RuntimeError("서명 토큰을 지나지 않은 요청이 최종 사용자 경로에 닿았다")
    return found


def _frame(index: int, event: Event) -> ServerSentEvent | None:
    """이벤트 하나의 프레임. 항목이 없는 종류는 프레임이 없고 인덱스만 지난다."""
    item = project(event)
    return None if item is None else ServerSentEvent(data=item, id=str(index))


async def _framed(
    items: AsyncIterable[Indexed | Piece],
) -> AsyncIterator[ServerSentEvent | Writing]:
    """실행 중 목록의 받는 쪽이 받은 것의 프레임들. 이벤트는 투영한 항목이고 조각은 `id` 없는
    `writing` 이다. 실행을 일으킨 응답과 구독의 실시간 전달이 쓴다."""
    async for item in items:
        if isinstance(item, Piece):
            yield Writing(part=item.part, text=item.text)
            continue
        frame = _frame(item.index, item.event)
        if frame is not None:
            yield frame
