"""이벤트는 디스크에 남는 형식이다. JSON 왕복과 판별을 확인한다."""

from datetime import UTC, datetime

import pytest
from pydantic import TypeAdapter, ValidationError

from agent_os.sdk import (
    AgentName,
    AppliedRule,
    ApprovalDenied,
    ApprovalGranted,
    ConversationSummarized,
    Event,
    Json,
    LlmCalled,
    Principal,
    RunFailed,
    RunId,
    RunPaused,
    RunResumed,
    RunStarted,
    ToolCall,
    ToolCalled,
)

TS = datetime(2026, 9, 21, 12, 0, tzinfo=UTC)


def _round_trip(event: Event) -> Event:
    adapter = TypeAdapter[Event](Event)
    return adapter.validate_json(adapter.dump_json(event))


def _started() -> RunStarted:
    return RunStarted(
        run_id=RunId("r1"),
        ts=datetime.now(UTC),
        agent=AgentName("echo"),
        request="hi",
        principal=Principal("alice"),
    )


def test_event_round_trips_through_json() -> None:
    event = _started()
    adapter = TypeAdapter[Event](Event)
    restored = adapter.validate_json(adapter.dump_json(event))
    assert restored == event


def test_unknown_type_is_rejected() -> None:
    with pytest.raises(ValidationError):
        TypeAdapter[Event](Event).validate_python(
            {"type": "nope", "run_id": "r1", "ts": "2026-09-19T00:00:00Z"}
        )


def test_naive_timestamp_is_rejected() -> None:
    with pytest.raises(ValidationError):
        RunStarted(
            run_id=RunId("r1"),
            ts=datetime(2026, 9, 19),  # noqa: DTZ001
            agent=AgentName("echo"),
            request="hi",
            principal=Principal("alice"),
        )


def test_주체_없는_시작_이벤트는_거부한다() -> None:
    with pytest.raises(ValidationError):
        TypeAdapter[Event](Event).validate_python(
            {
                "type": "run_started",
                "run_id": "r1",
                "ts": "2026-09-19T00:00:00Z",
                "agent": "echo",
                "request": "hi",
            }
        )


def test_식별자는_JSON에서_문자열_그대로다() -> None:
    dumped = _started().model_dump(mode="json")
    assert dumped["run_id"] == "r1"
    assert dumped["agent"] == "echo"
    assert dumped["principal"] == "alice"


def test_일시정지_이벤트는_부르려던_도구와_인자를_담는다() -> None:
    event = RunPaused(
        run_id=RunId("r1"),
        ts=TS,
        tool="send_email",
        args={"to": "bob@example.com", "retries": 2},
    )

    assert _round_trip(event) == event


def _as_event(**fields: Json) -> Event:
    return TypeAdapter[Event](Event).validate_python({"ts": "2026-09-21T12:00:00Z", **fields})


def test_승인과_거부는_별도_종류이고_둘_다_승인자를_담는다() -> None:
    granted = ApprovalGranted(run_id=RunId("r1"), ts=TS, approver=Principal("alice"))
    denied = ApprovalDenied(
        run_id=RunId("r1"), ts=TS, approver=Principal("alice"), reason="보낼 내용이 아니다"
    )

    assert _round_trip(granted) == granted
    assert _round_trip(denied) == denied
    assert granted.type != denied.type


def test_승인자_없는_승인과_거부는_거부한다() -> None:
    with pytest.raises(ValidationError):
        _as_event(type="approval_granted", run_id="r1")
    with pytest.raises(ValidationError):
        _as_event(type="approval_denied", run_id="r1", reason="안 된다")


def test_사유는_거부에만_있다() -> None:
    with pytest.raises(ValidationError):
        _as_event(type="approval_granted", run_id="r1", approver="alice", reason="자리가 없다")
    with pytest.raises(ValidationError):
        _as_event(type="approval_denied", run_id="r1", approver="alice")


# 새 이벤트 넷의, run_id 와 ts 를 뺀 나머지 필수 필드.
_REST: dict[str, dict[str, Json]] = {
    "run_paused": {"tool": "send_email", "args": {"to": "bob"}},
    "approval_granted": {"approver": "alice"},
    "approval_denied": {"approver": "alice", "reason": "보낼 내용이 아니다"},
    "run_resumed": {},
}


def test_재개_이벤트는_재생_구간의_끝을_표시한다() -> None:
    event = RunResumed(run_id=RunId("r1"), ts=TS)

    assert _round_trip(event) == event


@pytest.mark.parametrize("kind", list(_REST))
def test_새_이벤트_넷에도_실행_식별자와_시각이_필수다(kind: str) -> None:
    complete: dict[str, Json] = {
        "type": kind,
        "run_id": "r1",
        "ts": "2026-09-21T12:00:00Z",
        **_REST[kind],
    }
    assert TypeAdapter[Event](Event).validate_python(complete).type == kind

    for required in ("run_id", "ts"):
        with pytest.raises(ValidationError):
            TypeAdapter[Event](Event).validate_python(
                {key: value for key, value in complete.items() if key != required}
            )


def test_모델_호출_이벤트는_모델이_낸_텍스트와_도구_호출을_담는다() -> None:
    event = LlmCalled(
        run_id=RunId("r1"),
        ts=TS,
        model="fake-model",
        input_tokens=7,
        output_tokens=3,
        text="보내겠습니다",
        tool_calls=(ToolCall(id="c1", name="send_email", args={"to": "bob"}),),
    )

    assert _round_trip(event) == event


def test_도구_호출_이벤트는_인자와_결과_내용을_담는다() -> None:
    event = ToolCalled(
        run_id=RunId("r1"),
        ts=TS,
        tool="send_email",
        ok=False,
        args={"to": "bob"},
        content="SMTP timeout",
    )

    assert _round_trip(event) == event


def test_모델_호출_이벤트는_그_호출을_일으킨_프롬프트를_담는다() -> None:
    """재개의 대조가 쓰는 유일한 입력이다(ADR 0009 의 2026-09-22 이력)."""
    event = LlmCalled(
        run_id=RunId("r1"),
        ts=TS,
        model="fake-model",
        input_tokens=7,
        output_tokens=3,
        prompt="2 더하기 2는?",
    )

    assert _round_trip(event) == event


def test_프롬프트가_없는_모델_호출_이벤트도_읽힌다() -> None:
    """루프의 둘째 턴부터와 이 결정 이전에 쓰인 트레이스가 그렇다."""
    event = _as_event(type="llm_called", run_id="r1", model="m", input_tokens=1, output_tokens=1)

    assert isinstance(event, LlmCalled)
    assert event.prompt == ""


# --- 대화(ADR 0022, 형식 3) ----------------------------------------------------


def test_시작_이벤트의_앞_실행은_선택이고_기본이_없음이라_옛_줄이_그대로_읽힌다() -> None:
    """형식 1·2 의 줄에는 이 키가 없다. 기본값이 있어야 그 줄이 손상이 아니다(ADR 0022)."""
    old = _as_event(
        type="run_started",
        run_id="r1",
        ts="2026-09-21T12:00:00Z",
        agent="echo",
        request="hi",
        principal="alice",
    )
    continued = _as_event(
        type="run_started",
        run_id="r2",
        ts="2026-09-21T12:00:00Z",
        agent="echo",
        request="그럼?",
        principal="alice",
        previous_run="r1",
    )

    assert isinstance(old, RunStarted)
    assert old.previous_run is None
    assert isinstance(continued, RunStarted)
    assert continued.previous_run == "r1"
    assert _round_trip(continued) == continued


def test_앞_실행과_요약에_든_마지막_실행에는_sdk_의_패턴을_걸지_않는다() -> None:
    """패턴 위반은 거슬러 읽기가 기록의 손상으로 판정한다. 모델에 걸면 그 판정이 단건 읽기의
    손상으로 옮고 손편집 사례를 타입 있는 가짜로 만들 수 없다(명세 검토)."""
    started = _as_event(
        type="run_started",
        run_id="r2",
        ts="2026-09-21T12:00:00Z",
        agent="echo",
        request="그럼?",
        principal="alice",
        previous_run="../etc",
    )
    summarized = _as_event(
        type="conversation_summarized",
        run_id="r2",
        ts="2026-09-21T12:00:00Z",
        summary="요약",
        last_covered_run="a/b",
        model="m",
        input_tokens=1,
        output_tokens=1,
    )

    assert isinstance(started, RunStarted)
    assert started.previous_run == "../etc"
    assert isinstance(summarized, ConversationSummarized)
    assert summarized.last_covered_run == "a/b"


def test_대화_요약_이벤트는_글과_요약에_든_마지막_실행과_모델과_토큰_수를_담고_왕복한다() -> None:
    event = ConversationSummarized(
        run_id=RunId("r2"),
        ts=TS,
        summary="요청한 쪽이 2+2 를 물었고 에이전트가 4 라고 답했다",
        last_covered_run=RunId("r1"),
        model="fake-model",
        input_tokens=70,
        output_tokens=30,
    )

    assert _round_trip(event) == event
    assert event.type == "conversation_summarized"


@pytest.mark.parametrize(
    "missing", ["summary", "last_covered_run", "model", "input_tokens", "output_tokens"]
)
def test_대화_요약_이벤트의_필드는_전부_필수다(missing: str) -> None:
    complete: dict[str, Json] = {
        "type": "conversation_summarized",
        "run_id": "r2",
        "ts": "2026-09-21T12:00:00Z",
        "summary": "요약",
        "last_covered_run": "r1",
        "model": "m",
        "input_tokens": 1,
        "output_tokens": 1,
    }

    with pytest.raises(ValidationError):
        TypeAdapter[Event](Event).validate_python(
            {key: value for key, value in complete.items() if key != missing}
        )


def test_직렬화_스키마에서_새_필드와_새_이벤트의_필드가_required_다() -> None:
    """서버는 필드를 언제나 전부 싣는다. 기본값 있는 `previous_run` 이 required 에서 빠지면 생성
    클라이언트가 그것을 선택 필드로 받는다(ADR 0022)."""
    # 직렬화 쪽 JSON 스키마. 관리 API 와 openapi.json 이 보는 그것이다.
    defs = TypeAdapter[Event](Event).json_schema(mode="serialization")["$defs"]

    for name in ("RunStarted", "ConversationSummarized"):
        assert set(defs[name]["required"]) == set(defs[name]["properties"]), name
    previous = defs["RunStarted"]["properties"]["previous_run"]
    assert previous["anyOf"] == [{"type": "string"}, {"type": "null"}]
    assert previous["default"] is None


# 적용 규칙과 서버 칸(ADR 0044). tool_called.rule, run_paused.rule·server 는 선택이고 기본값이
# 없음이다.

APPLIED_RULES: tuple[AppliedRule, ...] = (
    "deny",
    "require_login",
    "requires_approval",
    "ask",
    "allow",
    "default",
)


@pytest.mark.parametrize("rule", APPLIED_RULES)
def test_도구_호출과_일시정지의_적용_규칙은_JSON_왕복한다(rule: AppliedRule) -> None:
    called = ToolCalled(run_id=RunId("r1"), ts=TS, tool="add", ok=True, rule=rule)
    paused = RunPaused(
        run_id=RunId("r1"), ts=TS, tool="add", args={"a": 1}, rule=rule, server="everything"
    )

    assert _round_trip(called) == called
    assert _round_trip(paused) == paused
    assert isinstance(_round_trip(paused), RunPaused)


def test_세_칸은_옛_줄에_키가_없어도_읽히고_없음이다() -> None:
    """선택이고 기본값이 없음이라 옛 줄이 손상이 아니다. 서버 칸은 도구 호출에 없다."""
    adapter = TypeAdapter[Event](Event)
    called = adapter.validate_python(
        {"type": "tool_called", "run_id": "r1", "ts": TS, "tool": "add", "ok": True}
    )
    paused = adapter.validate_python(
        {"type": "run_paused", "run_id": "r1", "ts": TS, "tool": "add", "args": {}}
    )

    assert isinstance(called, ToolCalled)
    assert called.rule is None
    assert isinstance(paused, RunPaused)
    assert paused.rule is None
    assert paused.server is None
    assert "server" not in ToolCalled.model_fields


@pytest.mark.parametrize("kind", ["tool_called", "run_paused"])
def test_적용_규칙_밖의_값은_거부한다(kind: str) -> None:
    raw: dict[str, Json] = {
        "type": kind,
        "run_id": "r1",
        "ts": TS.isoformat(),
        "tool": "add",
        "ok": True,
        "args": {},
        "rule": "operator_deny",
    }
    if kind == "run_paused":
        del raw["ok"]

    with pytest.raises(ValidationError) as caught:
        TypeAdapter[Event](Event).validate_python(raw)

    assert [error["type"] for error in caught.value.errors()] == ["literal_error"]


def test_서버_칸에는_sdk_의_패턴을_걸지_않는다() -> None:
    """이벤트의 다른 식별자 필드와 같다. 패턴 위반이 단건 읽기의 손상이 되지 않게 한다."""
    paused = RunPaused(run_id=RunId("r1"), ts=TS, tool="add", args={}, server="Not A Plugin!")

    assert _round_trip(paused) == paused


def test_직렬화_스키마에서_세_칸은_required_이고_적용_규칙은_닫힌_목록이다() -> None:
    """서버는 칸을 언제나 전부 싣는다. 기본값 있는 칸이 required 에서 빠지면 생성 클라이언트가 선택
    칸으로 받는다(`shortcuts`·`cause` 의 선례)."""
    schema = TypeAdapter[Event](Event).json_schema(mode="serialization")
    defs = schema["$defs"]

    assert set(defs["AppliedRule"]["enum"]) == set(APPLIED_RULES)
    for name, fields in (("ToolCalled", ["rule"]), ("RunPaused", ["rule", "server"])):
        assert set(defs[name]["required"]) == set(defs[name]["properties"]), name
        for field in fields:
            prop = defs[name]["properties"][field]
            assert {"type": "null"} in prop["anyOf"], (name, field)
            assert prop["default"] is None, (name, field)
    applied_rule = {"$ref": "#/$defs/AppliedRule"}
    assert applied_rule in defs["ToolCalled"]["properties"]["rule"]["anyOf"]
    assert applied_rule in defs["RunPaused"]["properties"]["rule"]["anyOf"]
    assert {"type": "string"} in defs["RunPaused"]["properties"]["server"]["anyOf"]


# --- 요청한 계정과 결정한 계정(admin-login 01, ADR 0063) ---------------------------------


def test_계정_두_칸은_기본이_없음이고_옛_줄이_그대로_읽힌다() -> None:
    """시작 이벤트의 `requesting_account` 와 승인·거부 이벤트의 `deciding_account` 는 선택이고
    기본값이 없음이다. 형식은 3 그대로라 옛 줄에 이 키가 없어도 손상이 아니다."""
    adapter = TypeAdapter[Event](Event)
    started = adapter.validate_python(
        {
            "type": "run_started",
            "run_id": "r1",
            "ts": TS,
            "agent": "echo",
            "request": "hi",
            "principal": "alice",
        }
    )
    granted = adapter.validate_python(
        {"type": "approval_granted", "run_id": "r1", "ts": TS, "approver": "alice"}
    )
    denied = adapter.validate_python(
        {"type": "approval_denied", "run_id": "r1", "ts": TS, "approver": "alice", "reason": "no"}
    )

    assert isinstance(started, RunStarted)
    assert started.requesting_account is None
    assert isinstance(granted, ApprovalGranted)
    assert granted.deciding_account is None
    assert isinstance(denied, ApprovalDenied)
    assert denied.deciding_account is None


def test_계정_두_칸이_든_이벤트는_JSON_왕복한다() -> None:
    started = RunStarted(
        run_id=RunId("r1"),
        ts=TS,
        agent=AgentName("echo"),
        request="hi",
        principal=Principal("alice"),
        requesting_account="kim.ops",
    )
    granted = ApprovalGranted(
        run_id=RunId("r1"), ts=TS, approver=Principal("alice"), deciding_account="lee.ops"
    )
    denied = ApprovalDenied(
        run_id=RunId("r1"),
        ts=TS,
        approver=Principal("alice"),
        reason="no",
        deciding_account="lee.ops",
    )

    for event in (started, granted, denied):
        assert _round_trip(event) == event


def test_계정_두_칸에는_sdk_의_패턴을_걸지_않는다() -> None:
    """이벤트의 다른 식별자 칸과 같은 규칙이다. 패턴을 어긴 줄 하나가 그 트레이스 전체를 읽지 못하게
    만들지 않게 한다. 이름 규칙에 맞는 값만 오는 것은 채널이 지킨다."""
    started = RunStarted(
        run_id=RunId("r1"),
        ts=TS,
        agent=AgentName("echo"),
        request="hi",
        principal=Principal("alice"),
        requesting_account="Not A Name!",
    )
    granted = ApprovalGranted(
        run_id=RunId("r1"), ts=TS, approver=Principal("alice"), deciding_account=""
    )

    assert _round_trip(started) == started
    assert _round_trip(granted) == granted


def test_직렬화_스키마에서_계정_두_칸은_required_이고_없음을_허락한다() -> None:
    schema = TypeAdapter[Event](Event).json_schema(mode="serialization")
    defs = schema["$defs"]

    for name, field in (
        ("RunStarted", "requesting_account"),
        ("ApprovalGranted", "deciding_account"),
        ("ApprovalDenied", "deciding_account"),
    ):
        assert set(defs[name]["required"]) == set(defs[name]["properties"]), name
        prop = defs[name]["properties"][field]
        assert {"type": "null"} in prop["anyOf"], (name, field)
        assert {"type": "string"} in prop["anyOf"], (name, field)
        assert prop["default"] is None, (name, field)


# --- 로그인 요구와 넘겨받은 대화(step-up-login 01, ADR 0060) ------------------------------


def test_로그인_요구로_끝난_실행의_실패_원인은_login_required_다() -> None:
    failed = RunFailed(run_id=RunId("r1"), ts=TS, error="로그인이 필요하다", cause="login_required")

    assert _round_trip(failed) == failed


def test_넘겨받은_주체_칸은_기본이_없음이고_옛_줄이_그대로_읽힌다() -> None:
    """선택 칸이고 기본값이 없음이라 형식은 3 그대로다."""
    started = TypeAdapter[Event](Event).validate_python(
        {
            "type": "run_started",
            "run_id": "r1",
            "ts": TS,
            "agent": "echo",
            "request": "hi",
            "principal": "alice",
        }
    )

    assert isinstance(started, RunStarted)
    assert started.taken_over_principal is None


def test_넘겨받은_주체가_든_시작_이벤트는_JSON_왕복한다() -> None:
    """sdk 의 패턴을 걸지 않는 것은 이벤트의 다른 식별자 칸과 같은 규칙이다."""
    started = RunStarted(
        run_id=RunId("r1"),
        ts=TS,
        agent=AgentName("echo"),
        request="hi",
        principal=Principal("https://a.example|alice"),
        taken_over_principal=Principal("https://a.example|anon-1"),
    )

    assert _round_trip(started) == started


def test_직렬화_스키마에서_넘겨받은_주체_칸은_required_이고_없음을_허락한다() -> None:
    defs = TypeAdapter[Event](Event).json_schema(mode="serialization")["$defs"]

    assert set(defs["RunStarted"]["required"]) == set(defs["RunStarted"]["properties"])
    prop = defs["RunStarted"]["properties"]["taken_over_principal"]
    assert {"type": "null"} in prop["anyOf"]
    assert {"type": "string"} in prop["anyOf"]
    assert prop["default"] is None
