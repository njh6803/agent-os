"""위젯 테스트 페이지의 실제 모델 e2e(pilot-portal 티켓 09, 명세 "실제 모델 e2e 하나").

마커 `llm_portal` 의 시험 하나가 위젯 테스트 페이지 e2e 의 Playwright 프로젝트 `llm` 을 자식
프로세스로 돌린다. 그 프로젝트는 실제 serve·위젯 관리 서버·위젯 Next·위젯 테스트 페이지와 같은
출처의 중계 위에서(준비가 사이트마다 위젯 설정을 데이터베이스에 넣고 가짜 로그인 서버를 띄운다)
사례 셋을 돈다. 하나는 `?site=` 없이 연 첫 사이트(익명)에서 위젯이 그린 고지 덮개의 "확인하고
질문하기"를 누르고 요청 하나를 보내 출력이 서는 것과 실행 주체의 `anon-` 접두까지 본다. 둘째는
로그인 모드 사이트에서 로그인하기 전에 입력창이 없는 것, 회사 로그인을 거쳐 고지를 확인한 뒤의
요청에 출력이 서는 것, 실행 주체가 `<사이트의 발급자>|<식별자>` 인 것을 본다(portal-login 티켓 09).
두 사이트는 에이전트 `calc` 를 연다. 셋째는 "둘 다" 사이트가 `calc` 의 사본(`calc-login`, 도구
`get-sum` 을 로그인한 사람만 부른다)을 열어, 익명으로 도구를 부르게 하는 질문에 안내가 서고 안내의
단추로 로그인해 돌아오면 같은 대화에 답이 서는 것을 본다(step-up-login 티켓 10, ADR 0060 의 수락
조건). 모델이 도구를 부르지 않으면 셋째 사례는 실패한다. 앞의 두 사례에서는 모델이 도구를 부를지
단언하지 않는다. 주체와 앞 실행과 넘겨받은 주체는 Playwright 사례가 읽는다. 명령은
`uv run --env-file .env pytest -m llm_portal` 이고 원칙 I 의 판정(`-m llm`)과 위젯의
것(`-m llm_widget`)과 따로다. 기본 실행과 `-m llm` 은 이것을 돌리지 않는다. 파이썬 시험이 감싸므로
키가 없으면 실패하는 규칙과 실행 끝의 토큰 합계 줄(`tests/conftest.py`)이 다른 LLM 시험과 같다.

위젯의 래퍼(`tests/test_widget_llm.py`)와 같은 모양이다. 뼈대(pnpm 경로, 트리째 끝내기, 기준)는 그
파일이 원천이다. 여기는 같은 코드를 따로 두었다(그 파일의 변이 표가 그 파일의 글자를 겨눠 옮기지
않았다). 제한 시간에 끊기와 pnpm 부재의 시험은 위젯 쪽 사본만 잰다. 이 사본이 위젯 쪽과 갈라져도 그
시험은 잡지 못한다.

- 프로젝트 `llm` 은 이 시험이 자식의 환경에 준 `AGENT_OS_PORTAL_LLM=1` 이 있을 때만 서고
  (`web/apps/portal/playwright.config.ts`), serve 는 `AGENT_OS_PORTAL_TRACES` 가 준 `tmp_path`
  아래에 트레이스를 남긴다(`e2e/stack.ts`). 두 이름은 `e2e/env.ts` 와 같은 글자다. 키는 이
  프로세스의 환경이 pnpm → Playwright → serve 로 물려 간다.
- 기준 셋. Playwright 의 종료 코드 0 과 JSON 리포터의 통과 셋, 건너뜀 0(종료 코드 0 만 보면 모두
  건너뛴 실행이 초록이다). 요청마다 그 끝난 실행의 트레이스에 `llm_called`(키가 serve 에 닿지 않으면
  모델 호출이 없다). 요청마다 화면에 선 출력이 그 실행의 `run_finished` 의 `output` 에서 온
  글이다. 요청 문장으로 짝짓는다(화면은 마크다운 부품이 그린 글이라 글자 그대로가 아니라
  기호를 뗀 글이 원문의 부분열인지 본다. 규칙은 위젯 래퍼와 함께 부르는 `tests/screen_text.py`).
  도구 질문은 로그인 요구로 끝난 실행과 로그인한 뒤 다시 보낸 실행의 둘이고 화면의 출력은 뒤의
  것이다. 기준마다 멈추지 않고 어긋난 것을 모두 모아 알린다. 이 짝짓기는 모델 없이 도는 아래 시험이
  본다.
- pnpm 은 이름이 아니라 `shutil.which` 가 준 경로로 띄운다(윈도우의 `pnpm.CMD` 는 cmd.exe 가 명령
  줄을 다시 읽으므로 넘기는 인자는 고정 글자다. 이유는 위젯 래퍼의 독스트링).

못 보는 것은 위젯 래퍼의 독스트링과 같다: 제한 시간에 끊으면 준비의 정리가 돌지 않아 그 임시 폴더
(`agent-os-portal-e2e-*`)가 남고, POSIX 에서 Ctrl-C 로 끊으면 자식이 남을 수 있다. 위젯 래퍼의
독스트링처럼 코드를 읽은 것이고 이 사본에서 재지 않았다.
"""

import json
import os
import shutil
import subprocess
from collections.abc import Iterator, Mapping, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

import pytest
from tests.screen_text import screen_matches_output
from tools.run_checks import kill_tree

from agent_os.adapters.jsonl import JsonlTrace
from agent_os.core.ports import Trace, UnknownEvent
from agent_os.sdk import (
    AgentName,
    Event,
    Json,
    LlmCalled,
    Principal,
    RunFailed,
    RunFinished,
    RunId,
    RunStarted,
)

REPO_ROOT = Path(__file__).resolve().parents[1]
PORTAL = REPO_ROOT / "web" / "apps" / "portal"
LLM_ENV = "AGENT_OS_PORTAL_LLM"
TRACES_ENV = "AGENT_OS_PORTAL_TRACES"
REPORT_ENV = "PLAYWRIGHT_JSON_OUTPUT_FILE"
# Playwright 의 llm 사례가 화면에 선 출력을 싣는 주석의 이름(`e2e/calc.llm.ts`).
SHOWN_ANNOTATION = "화면의 출력"
# 고정 글자만 둔다(위 독스트링의 cmd.exe).
PLAYWRIGHT = ("exec", "playwright", "test", "--project", "llm", "--reporter", "json")
TIMEOUT = 600
# 사례가 보내는 요청 문장. `e2e/calc.llm.ts` 의 것과 같은 글자다. 사례가 모두 계산 에이전트나 그
# 사본을 열어 요청 문장으로 가른다(익명 사이트의 것, 로그인 모드 사이트의 것, 로그인 안내 사례의
# 둘).
ANONYMOUS_REQUEST = "2 더하기 3은?"
LOGIN_REQUEST = "4 더하기 5는?"
GATE_FIRST_REQUEST = "도구는 쓰지 말고, 덧셈을 부탁해도 되는지 한 문장으로 답해 줘"
GATE_TOOL_REQUEST = "get-sum 도구로 17 더하기 25를 계산해 줘"
REQUESTS = (ANONYMOUS_REQUEST, LOGIN_REQUEST, GATE_FIRST_REQUEST, GATE_TOOL_REQUEST)
# Playwright 사례는 셋이다. 셋째(로그인 요구 안내)가 요청 둘을 보낸다.
PLAYWRIGHT_TESTS = 3
PASSED_ALL = {"expected": PLAYWRIGHT_TESTS, "skipped": 0, "unexpected": 0, "flaky": 0}


def _pnpm() -> str:
    found = shutil.which("pnpm")
    if found is None:
        pytest.fail(
            "pnpm 을 찾지 못했다(shutil.which). pnpm 을 깔고 PATH 에 둔 뒤 다시 돌린다."
            " 판은 web/package.json 의 packageManager 다"
        )
    return found


def _run_tree(
    command: Sequence[str],
    *,
    cwd: Path,
    env: Mapping[str, str],
    log: Path,
    timeout: float,
) -> int | None:
    """`command` 를 띄워 끝나기를 기다리고 종료 코드를 돌려준다. 출력은 `log` 에 쓴다. `timeout`
    초를 넘기면 그 아래 프로세스까지 트리째 끝내고 None 이다. 출력을 파이프가 아니라 파일로 받아,
    남은 손자가 파이프를 쥐어 기다림이 멈추는 일이 없다."""
    with log.open("wb") as out:
        process = subprocess.Popen(
            list(command),
            cwd=cwd,
            env=dict(env),
            stdin=subprocess.DEVNULL,
            stdout=out,
            stderr=subprocess.STDOUT,
            start_new_session=True,  # POSIX 에서 자식이 제 프로세스 그룹을 이끈다
        )
        try:
            return process.wait(timeout=timeout)
        except subprocess.TimeoutExpired:
            kill_tree(process)
            process.wait()  # kill_tree 가 자식까지 끝내 곧 돌아온다
            return None


@dataclass(frozen=True)
class _Report:
    """Playwright 의 JSON 리포트에서 판정에 쓰는 것."""

    stats: Mapping[str, Json]
    errors: list[str]
    # 요청 문장 → 그 사례가 화면에 선 출력들.
    shown: Mapping[str, list[str]]


def _read_report(path: Path) -> _Report | None:
    if not path.is_file():
        return None
    value: Json = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(value, dict):
        return None
    stats = value.get("stats")
    objects = list(_objects(value))
    return _Report(
        stats=stats if isinstance(stats, dict) else {},
        errors=list(_error_messages(objects)),
        shown=_by_request(set(_annotations(objects))),
    )


def _by_request(shown: set[tuple[str, str]]) -> dict[str, list[str]]:
    grouped: dict[str, list[str]] = {}
    for request, text in sorted(shown):
        grouped.setdefault(request, []).append(text)
    return grouped


def _objects(value: Json) -> Iterator[dict[str, Json]]:
    """리포트 안의 객체를 깊이와 상관없이 모두."""
    if isinstance(value, dict):
        yield value
        children = list(value.values())
    elif isinstance(value, list):
        children = value
    else:
        return
    for child in children:
        yield from _objects(child)


def _annotations(objects: Sequence[dict[str, Json]]) -> Iterator[tuple[str, str]]:
    """`SHOWN_ANNOTATION` 주석의 설명이 든 (요청 문장, 화면의 출력). 시험과 그 결과 양쪽에 실릴 수
    있어 같은 쌍이 거듭 나온다."""
    for item in objects:
        description = item.get("description")
        if item.get("type") != SHOWN_ANNOTATION or not isinstance(description, str):
            continue
        try:
            shown: Json = json.loads(description)
        except json.JSONDecodeError:
            # 읽지 못한 주석은 뺀다. 그 사례는 화면에 선 출력이 없는 것으로 보여 `_failures` 가
            # 알린다.
            continue
        if not isinstance(shown, dict):
            continue
        request, text = shown.get("request"), shown.get("text")
        if isinstance(request, str) and isinstance(text, str):
            yield request, text


def _error_messages(objects: Sequence[dict[str, Json]]) -> Iterator[str]:
    """준비의 실패(최상위 `errors`)와 시험의 실패(결과의 `errors`)에 적힌 문구."""
    for item in objects:
        errors = item.get("errors")
        if not isinstance(errors, list):
            continue
        for error in errors:
            message = error.get("message") if isinstance(error, dict) else None
            if isinstance(message, str):
                yield message


def _failures(report: _Report | None, traces: Path, code: int) -> list[str]:
    """기준 셋(종료 0·통과 셋·건너뜀 0, 요청마다의 `llm_called`, 요청마다의 화면과 트레이스의
    출력)에서 어긋난 것을 모두. 시험이 통과해도 정리(globalSetup 이 돌려준 함수)가 던지면 종료
    코드만 0 이 아니다. 요청마다 끝난 실행이 하나이고, 도구 질문에만 로그인 요구로 끝난 실행이
    하나 더 있다(모델이 도구를 부르지 않으면 그 실행이 없어 어긋남이다)."""
    failures: list[str] = []
    if code != 0:
        failures.append(f"Playwright 가 종료 코드 {code} 로 끝났다")
    if report is None:
        failures.append("Playwright 의 JSON 리포트가 없다")
    else:
        played = {key: report.stats.get(key) for key in PASSED_ALL}
        if played != PASSED_ALL:
            failures.append(
                f"프로젝트 llm 이 통과 {PLAYWRIGHT_TESTS}, 건너뜀 0 이 아니다: {played}"
            )
        if failures:
            failures.extend(f"  {message}" for message in report.errors)
    runs = _runs(traces)
    for request in REQUESTS:
        mine = [events for asked, events in runs if asked == request]
        finished = [events for events in mine if not _needs_login(events)]
        blocked = len(mine) - len(finished)
        expected_blocked = 1 if request == GATE_TOOL_REQUEST else 0
        if len(finished) != 1 or blocked != expected_blocked:
            failures.append(
                f"{request}: 이 요청으로 시작한 실행이 {len(mine)}개다(로그인 요구로 끝난 것"
                f" {blocked}개, 트레이스 {len(runs)}개). 끝난 실행 하나와 로그인 요구로 끝난 실행"
                f" {expected_blocked}개여야 한다"
            )
            continue
        shown = [] if report is None else report.shown.get(request, [])
        failures.extend(_case_failures(request, finished[0], shown))
    return failures


def _needs_login(events: Sequence[Event | UnknownEvent]) -> bool:
    """로그인 요구로 끝난 실행인가."""
    return any(isinstance(event, RunFailed) and event.cause == "login_required" for event in events)


def _runs(traces: Path) -> list[tuple[str, Sequence[Event | UnknownEvent]]]:
    """폴더의 트레이스마다 (시작한 요청 문장, 이벤트). 시작 이벤트가 없는 트레이스는 뺀다."""
    files = sorted(traces.glob("*.jsonl")) if traces.is_dir() else []
    runs: list[tuple[str, Sequence[Event | UnknownEvent]]] = []
    for file in files:
        events = _read_trace(file).events
        started = next((event for event in events if isinstance(event, RunStarted)), None)
        if started is not None:
            runs.append((started.request, events))
    return runs


def _case_failures(
    request: str, events: Sequence[Event | UnknownEvent], shown: list[str]
) -> list[str]:
    """사례 하나의 실행(`events`)과 그 사례가 화면에 선 출력(`shown`)에서 어긋난 것."""
    failures: list[str] = []
    if not any(isinstance(event, LlmCalled) for event in events):
        failures.append(f"{request}: 실행에 llm_called 가 없다. 키가 serve 에 닿지 않았을 수 있다")
    outputs = [event.output for event in events if isinstance(event, RunFinished)]
    if len(outputs) != 1 or len(shown) != 1 or not screen_matches_output(shown[0], outputs[0]):
        failures.append(
            f"{request}: 화면에 선 출력 {shown!r} 이 트레이스의 run_finished 출력 {outputs!r} 에서"
            " 온 글로 보이지 않는다(기호를 뗀 글이 원문의 부분열이 아니거나 화면 글이 비었다)"
        )
    return failures


def _read_trace(trace_file: Path) -> Trace:
    """serve 가 남긴 파일을 같은 어댑터로 읽는다. 파일이 있는데 None 이면 어댑터의 결함이다."""
    trace = JsonlTrace(trace_file.parent).read(RunId(trace_file.stem))
    assert trace is not None
    return trace


@pytest.mark.llm_portal
def test_위젯_테스트_페이지에서_익명으로도_로그인해서도_보낸_요청에_계산_에이전트가_답한다(
    tmp_path: Path,
) -> None:
    """바깥 이음매. 실제 브라우저, 실제 serve 와 위젯 Next 와 위젯 테스트 페이지, 같은 출처의
    중계, 사이트 파일과 위젯 테스트 페이지가 서명한 토큰, 실제 모델이 한 길에 든다. 끝까지 돈
    실행이면 준비가 띄운 프로세스의 출력이 `web/apps/portal/test-results/` 에 남는다(제한 시간에
    끊긴 실행은 머리 독스트링의 못 보는 것)."""
    if "ANTHROPIC_API_KEY" not in os.environ:
        # assert 로 두면 pytest 가 실패 출력에 os.environ 의 repr 을 싣는다(대기열 463).
        pytest.fail("ANTHROPIC_API_KEY 가 없다. .env 를 확인한다")
    pnpm = _pnpm()
    traces = tmp_path / "traces"
    report = tmp_path / "report.json"
    log = tmp_path / "playwright.log"
    env = {**os.environ, LLM_ENV: "1", TRACES_ENV: str(traces), REPORT_ENV: str(report)}

    code = _run_tree([pnpm, *PLAYWRIGHT], cwd=PORTAL, env=env, log=log, timeout=TIMEOUT)

    output = log.read_text(encoding="utf-8", errors="replace")
    assert code is not None, f"{TIMEOUT}초 안에 끝나지 않아 프로세스 트리를 끝냈다:\n{output}"
    failures = _failures(_read_report(report), traces, code)
    assert not failures, "\n".join([*failures, f"Playwright 종료 {code}, 출력:", output])


# --- 사례별 짝짓기(`_failures`). 모델 없이 가짜 트레이스와 가짜 리포트로 본다
# ---------------------------

NOW = datetime(2026, 12, 30, 12, 0, tzinfo=UTC)
ANONYMOUS_OUTPUT = "2 더하기 3은 5입니다."
LOGIN_OUTPUT = "4 더하기 5는 9입니다."
GATE_FIRST_OUTPUT = "네, 덧셈을 부탁하셔도 됩니다."
GATE_TOOL_OUTPUT = "17 더하기 25는 42입니다."
OUTPUTS = {
    ANONYMOUS_REQUEST: ANONYMOUS_OUTPUT,
    LOGIN_REQUEST: LOGIN_OUTPUT,
    GATE_FIRST_REQUEST: GATE_FIRST_OUTPUT,
    GATE_TOOL_REQUEST: GATE_TOOL_OUTPUT,
}


def _write_run(
    traces: Path,
    run_id: str,
    request: str,
    output: str | None,
    *,
    llm_calls: int = 1,
) -> None:
    """`request` 로 시작해 모델을 `llm_calls` 번 부르고 `output` 으로 끝난 실행의 트레이스 하나를
    `traces` 에 쓴다. `output` 이 None 이면 로그인 요구로 끝난 실행이다."""
    trace = JsonlTrace(traces)
    rid = RunId(run_id)
    events: list[Event] = [
        RunStarted(
            run_id=rid, ts=NOW, agent=AgentName("calc"), request=request, principal=Principal("p")
        )
    ]
    events.extend(
        LlmCalled(run_id=rid, ts=NOW, model="m", input_tokens=1, output_tokens=1)
        for _ in range(llm_calls)
    )
    if output is None:
        events.append(RunFailed(run_id=rid, ts=NOW, error="e", cause="login_required"))
    else:
        events.append(RunFinished(run_id=rid, ts=NOW, output=output))
    for event in events:
        trace.write(event)


def _write_finished(
    traces: Path,
    *,
    without: str | None = None,
    login_llm_calls: int = 1,
) -> None:
    """사례의 요청마다 끝난 실행 하나를 쓴다. `without` 요청의 실행은 쓰지 않는다."""
    for index, (request, output) in enumerate(OUTPUTS.items()):
        if request == without:
            continue
        llm_calls = login_llm_calls if request == LOGIN_REQUEST else 1
        _write_run(traces, f"r-{index}", request, output, llm_calls=llm_calls)


def _write_all(
    traces: Path,
    *,
    without: str | None = None,
    login_llm_calls: int = 1,
) -> None:
    """`_write_finished` 의 실행에, 도구 질문의 로그인 요구로 끝난 실행을 더해 쓴다."""
    _write_finished(traces, without=without, login_llm_calls=login_llm_calls)
    if without != GATE_TOOL_REQUEST:
        _write_run(traces, "r-blocked", GATE_TOOL_REQUEST, None)


def _report(anonymous: str = ANONYMOUS_OUTPUT, login: str = LOGIN_OUTPUT) -> _Report:
    screen = {**OUTPUTS, ANONYMOUS_REQUEST: anonymous, LOGIN_REQUEST: login}
    shown = {request: [text] for request, text in screen.items()}
    return _Report(stats=PASSED_ALL, errors=[], shown=shown)


def test_사례마다_각자의_실행과_짝이_맞으면_어긋남이_없다(tmp_path: Path) -> None:
    _write_all(tmp_path)

    assert _failures(_report(), tmp_path, 0) == []


def test_화면의_글을_다른_사례의_출력과_바꿔_놓으면_두_사례를_모두_알린다(
    tmp_path: Path,
) -> None:
    _write_all(tmp_path)

    failures = _failures(_report(LOGIN_OUTPUT, ANONYMOUS_OUTPUT), tmp_path, 0)

    assert len(failures) == 2
    assert failures[0].startswith(ANONYMOUS_REQUEST)
    assert failures[1].startswith(LOGIN_REQUEST)


def test_사례의_실행에_llm_called_가_없으면_그_요청을_짚어_알린다(tmp_path: Path) -> None:
    _write_all(tmp_path, login_llm_calls=0)

    failures = _failures(_report(), tmp_path, 0)

    assert failures == [
        f"{LOGIN_REQUEST}: 실행에 llm_called 가 없다. 키가 serve 에 닿지 않았을 수 있다"
    ]


def test_사례의_요청으로_시작한_실행이_하나가_아니면_알린다(tmp_path: Path) -> None:
    _write_all(tmp_path, without=LOGIN_REQUEST)

    failures = _failures(_report(), tmp_path, 0)

    assert len(failures) == 1
    assert failures[0].startswith(f"{LOGIN_REQUEST}: 이 요청으로 시작한 실행이 0개다")


def test_도구_질문이_로그인_요구로_막힌_적이_없으면_알린다(tmp_path: Path) -> None:
    """모델이 로그인이 필요한 도구를 부르지 않으면 막힌 실행이 없이 답만 선다."""
    _write_finished(tmp_path)

    failures = _failures(_report(), tmp_path, 0)

    assert len(failures) == 1
    assert failures[0].startswith(
        f"{GATE_TOOL_REQUEST}: 이 요청으로 시작한 실행이 1개다(로그인 요구로 끝난 것 0개"
    )


def test_도구를_부르지_않는_질문이_로그인_요구로_끝나면_알린다(tmp_path: Path) -> None:
    _write_all(tmp_path)
    _write_run(tmp_path, "r-extra", GATE_FIRST_REQUEST, None)

    failures = _failures(_report(), tmp_path, 0)

    assert len(failures) == 1
    assert failures[0].startswith(
        f"{GATE_FIRST_REQUEST}: 이 요청으로 시작한 실행이 2개다(로그인 요구로 끝난 것 1개"
    )


def test_통과한_사례가_셋이_아니면_알린다(tmp_path: Path) -> None:
    _write_all(tmp_path)
    report = _Report(
        stats={"expected": 2, "skipped": 0, "unexpected": 0, "flaky": 0},
        errors=[],
        shown=_report().shown,
    )

    failures = _failures(report, tmp_path, 0)

    assert failures == [
        "프로젝트 llm 이 통과 3, 건너뜀 0 이 아니다: "
        "{'expected': 2, 'skipped': 0, 'unexpected': 0, 'flaky': 0}"
    ]


def test_JSON_이_아닌_화면_주석은_뺀_채_그_사례를_화면이_빈_것으로_알린다(tmp_path: Path) -> None:
    _write_all(tmp_path)
    notes: list[dict[str, Json]] = [{"type": SHOWN_ANNOTATION, "description": "JSON 이 아닌 글"}]
    notes.extend(
        {
            "type": SHOWN_ANNOTATION,
            "description": json.dumps({"request": request, "text": output}),
        }
        for request, output in OUTPUTS.items()
        if request != LOGIN_REQUEST
    )
    shown = _by_request(set(_annotations(notes)))

    failures = _failures(_Report(stats=PASSED_ALL, errors=[], shown=shown), tmp_path, 0)

    assert len(failures) == 1
    assert failures[0].startswith(f"{LOGIN_REQUEST}: 화면에 선 출력 []")
