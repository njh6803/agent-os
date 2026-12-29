"""tools/wait_ci.py의 순수 함수와 대기 루프 검증. gh와 git을 부르는 부분은 실제 실행으로 확인한다.

검사 조각은 REST의 실제 모양을 따른다(PR #801·#812·#814·#817, 2026-12-29에 `gh api`로 손으로 봤다).
체크 런은 `commits/<헤드>/check-runs`의 항목이고 `status`와 `conclusion`이 소문자다. 상태는
`commits/<헤드>/status`의 `statuses` 항목이고 `context`, 소문자 `state`, `description`이 있다(PR
#220에서 봤다). 워크플로 이름은 체크 런에 없고 `actions/runs`의 실행이 `check_suite_id`로 잇는다.
설명 문구는 PR #196~#220의 CodeRabbit 상태 이력에 나온 그대로다
(`.scratch/harness/probes/ci_wait/check_timing.py`).
"""

from __future__ import annotations

import json
import subprocess
from collections.abc import Callable, Sequence

import pytest
from tools.wait_ci import (
    CALL_TIMEOUT,
    EXIT_CANNOT_WAIT,
    EXIT_FAILED,
    EXIT_PASSED,
    EXIT_TIMED_OUT,
    EXIT_USAGE,
    LOG_PREFIX,
    Asked,
    FetchError,
    Json,
    Options,
    coderabbit_request,
    fetch_comments,
    fetch_pr,
    job_limit,
    judge,
    limit_message,
    main,
    parse_snapshot,
    wait,
)

from tools import gh_run_summary

HEAD = "1c98d6400000000000000000000000000000000a"
OLD_HEAD = "88038b8000000000000000000000000000000000"
NEW_HEAD = "b067ed7000000000000000000000000000000000"
EXPECTED = ("verify", "claude-review", "CodeRabbit")
SKIPPED = "Review skipped: manual review required for this OSS repository"
COMPLETED = "Review completed"
RATE_LIMITED = "Review rate limited"


PUSHED = "2026-12-25T15:50:57Z"
STARTED = "2026-10-13T04:41:24Z"
LATER = "2026-10-13T04:42:10Z"


WORKFLOWS = ("ci", "pr-title")
SUITES = 10**12


def run(
    name: str,
    status: str = "COMPLETED",
    conclusion: str = "SUCCESS",
    job: str = "117440173217",
    workflow: str = "ci",
    started: str = STARTED,
    title: str | None = None,
) -> dict[str, Json]:
    """체크 런 하나. 인자는 도구가 찍는 대문자로 받고 REST 의 소문자로 낸다.

    같은 워크플로라도 실행이 다르면 check suite 가 다르다. 그 번호에 워크플로와 잡을 함께 담아,
    `payload` 가 실행 목록을 지을 때 되찾는다.
    """
    finished = status == "COMPLETED"
    return {
        "id": int(job),
        "name": name,
        "status": status.lower(),
        "conclusion": conclusion.lower() if finished else None,
        "started_at": started,
        "completed_at": "2026-10-13T04:44:17Z" if finished else None,
        "details_url": f"https://github.com/njh6803/agent-os/actions/runs/39047880157/job/{job}",
        "output": {"title": title},
        "check_suite": {"id": WORKFLOWS.index(workflow) * SUITES + int(job)},
    }


def context(name: str, state: str, description: str = "") -> Json:
    return {
        "context": name,
        "state": state.lower(),
        "description": description,
        "created_at": PUSHED,
    }


def coderabbit(state: str = "SUCCESS", description: str = COMPLETED) -> Json:
    return context("CodeRabbit", state, description)


def coderabbit_run(
    conclusion: str = "NEUTRAL", title: str = RATE_LIMITED, status: str = "COMPLETED"
) -> Json:
    """CodeRabbit 의 체크 런. 결과를 상태의 설명이 아니라 체크 런의 `output.title` 로 낸다(PR
    #401·#405·#489, 2026-11-08 손으로 봤다)."""
    return run("CodeRabbit", status=status, conclusion=conclusion, started=PUSHED, title=title)


def workflow_runs(check_runs: Sequence[Json]) -> list[Json]:
    """체크 런의 check suite 마다 워크플로 실행 하나."""
    suites: dict[int, str] = {}
    for check in check_runs:
        suite = check.get("check_suite") if isinstance(check, dict) else None
        number = suite.get("id") if isinstance(suite, dict) else None
        if isinstance(number, int):
            suites[number] = WORKFLOWS[number // SUITES]
    return [{"check_suite_id": number, "name": name} for number, name in suites.items()]


def payload(*checks: Json, head: str = HEAD, conflicting: bool = False) -> dict[str, Json]:
    dicts = [c for c in checks if isinstance(c, dict)]
    check_runs: list[Json] = [c for c in dicts if "context" not in c]
    statuses: list[Json] = [c for c in dicts if "context" in c]
    # 실제 체크 런은 번호가 저마다 다르다. 같으면 도구가 한 회차로 보고 하나를 버린다.
    numbers = [f"{c['name']} {c['id']}" for c in dicts if "context" not in c]
    assert len(numbers) == len(set(numbers)), numbers
    return {
        "head": {"sha": head},
        "mergeable": not conflicting,
        "statuses": statuses,
        "check_runs": check_runs,
        "workflow_runs": workflow_runs(check_runs),
    }


def green(head: str = HEAD, description: str = COMPLETED) -> Json:
    return payload(
        run("python"),
        run("verify"),
        run("claude-review"),
        coderabbit(description=description),
        head=head,
    )


def test_기대한_이름이_모두_끝나고_실패가_없으면_통과다() -> None:
    verdict = judge(parse_snapshot(green()), EXPECTED)
    assert verdict.done
    assert verdict.failed == ()


def test_기대한_이름이_빠졌으면_나머지가_끝나도_끝나지_않았다() -> None:
    # 나타난 것만 보면 푸시 직후의 빈 목록이나 아직 붙지 않은 검사 앞에서 끝났다고 한다.
    snapshot = parse_snapshot(payload(run("python"), run("verify"), run("claude-review")))
    verdict = judge(snapshot, EXPECTED)
    assert not verdict.done
    assert verdict.missing == ("CodeRabbit",)


def test_진행_중인_체크_런은_끝나지_않았다() -> None:
    snapshot = parse_snapshot(payload(run("python", status="IN_PROGRESS")))
    assert snapshot.checks == {"python": None}


def test_상태의_PENDING은_끝나지_않았고_SUCCESS는_끝났다() -> None:
    pending = parse_snapshot(payload(context("CodeRabbit", "PENDING")))
    done = parse_snapshot(payload(context("CodeRabbit", "SUCCESS")))
    assert pending.checks == {"CodeRabbit": None}
    assert done.checks == {"CodeRabbit": "SUCCESS"}


def test_리뷰를_요청하기_전의_건너뜀_상태는_SUCCESS여도_끝나지_않았다() -> None:
    # CodeRabbit 은 푸시마다 리뷰 없이 SUCCESS "Review skipped" 를 먼저 단다(PR #196~#220 모두).
    snapshot = parse_snapshot(
        payload(run("verify"), run("claude-review"), coderabbit(description=SKIPPED))
    )
    verdict = judge(snapshot, EXPECTED)
    assert not verdict.done
    assert verdict.unrequested == ("CodeRabbit",)
    assert verdict.pending == ()


def test_체크_런_모양의_CodeRabbit_건너뜀_제목도_요청하기_전으로_센다() -> None:
    # CodeRabbit 은 결과를 체크 런의 제목으로 내게 바뀌어 combined status 가 비었다. 결과만
    # 보면 SKIPPED 라 통과로 끝나 리뷰를 기다리지 않았다(PR #489, 대기열 499).
    snapshot = parse_snapshot(
        payload(run("verify"), run("claude-review"), coderabbit_run("SKIPPED", SKIPPED))
    )
    verdict = judge(snapshot, EXPECTED)
    assert snapshot.notes == {"CodeRabbit": SKIPPED}
    assert verdict.unrequested == ("CodeRabbit",)
    assert not verdict.done


@pytest.mark.parametrize("title", ["Review in progress", ""])
def test_진행_중인_체크_런은_제목이_있든_없든_끝나지_않았다(title: str) -> None:
    # 리뷰가 진행 중일 때의 제목은 보지 못했다. 무엇이 오든 status 로 판정한다.
    snapshot = parse_snapshot(
        payload(
            run("verify"), run("claude-review"), coderabbit_run("", title, status="IN_PROGRESS")
        )
    )
    assert snapshot.checks["CodeRabbit"] is None
    assert not judge(snapshot, EXPECTED).done


@pytest.mark.parametrize("output", [None, {"title": None}, {"title": "  "}])
def test_제목이_없는_체크_런은_설명으로_읽지_않는다(output: Json) -> None:
    # GitHub Actions 의 체크 런은 `output.title` 이 null 이다. 통과 줄에 이름만 늘면 안 된다.
    untitled = run("verify")
    assert isinstance(untitled, dict)
    untitled["output"] = output
    snapshot = parse_snapshot(payload(untitled, coderabbit_run()))
    assert snapshot.notes == {"CodeRabbit": RATE_LIMITED}
    assert snapshot.checks["verify"] == "SUCCESS"


@pytest.mark.parametrize("conclusion", ["SKIPPED", "NEUTRAL"])
def test_건너뛴_검사와_중립은_통과로_센다(conclusion: str) -> None:
    # 초안 PR의 claude-review는 잡의 if로 건너뛰어 SKIPPED로 남는다.
    snapshot = parse_snapshot(
        payload(run("verify"), run("claude-review", conclusion=conclusion), coderabbit())
    )
    assert judge(snapshot, EXPECTED).failed == ()


@pytest.mark.parametrize(
    "check",
    [
        run("python", conclusion="FAILURE"),
        run("python", conclusion="CANCELLED"),
        run("python", conclusion="TIMED_OUT"),
        context("python", "ERROR"),
    ],
)
def test_실패와_취소와_시간_초과는_실패로_센다(check: Json) -> None:
    snapshot = parse_snapshot(payload(check, run("verify"), run("claude-review"), coderabbit()))
    verdict = judge(snapshot, EXPECTED)
    assert verdict.done
    assert verdict.failed == ("python",)


def test_같은_이름이_둘이면_끝나지_않은_쪽과_실패한_쪽을_든다() -> None:
    # 회차가 아니라 다른 실행이다. 출시 PR 의 push 실행과 pull_request 실행이 이렇게 남는다.
    other = "117440173218"
    pending = parse_snapshot(payload(run("python", job=other), run("python", status="QUEUED")))
    failed = parse_snapshot(payload(run("python", conclusion="FAILURE"), run("python", job=other)))
    assert pending.checks == {"python": None}
    assert failed.checks == {"python": "FAILURE"}


class Script:
    """조회마다 정해 둔 응답을 차례로 내고(마지막 것은 되풀이한다), 잠든 시간만큼 시계를 민다."""

    def __init__(
        self,
        *responses: Json | FetchError,
        limits: Sequence[str | FetchError | None] = (None,),
        comments: Sequence[Json | FetchError] = ([],),
    ) -> None:
        self.responses = list(responses)
        self.limits = list(limits)
        self.pages = list(comments)
        self.commented: list[str] = []
        self.now = 0.0
        self.sleeps: list[float] = []
        self.fetched: list[str] = []
        self.classified: list[str] = []

    def classify(self, job: str) -> str | None:
        """claude-review 잡의 한도 문구. 정해 둔 것을 차례로 낸다(마지막 것은 되풀이한다)."""
        self.classified.append(job)
        limit = self.limits.pop(0) if len(self.limits) > 1 else self.limits[0]
        if isinstance(limit, FetchError):
            raise limit
        return limit

    def comments(self, number: str) -> Json:
        """PR 의 코멘트 목록. 정해 둔 것을 차례로 낸다(마지막 것은 되풀이한다)."""
        self.commented.append(number)
        page = self.pages.pop(0) if len(self.pages) > 1 else self.pages[0]
        if isinstance(page, FetchError):
            raise page
        return page

    def fetch(self, number: str) -> Json:
        self.fetched.append(number)
        response = self.responses.pop(0) if len(self.responses) > 1 else self.responses[0]
        if isinstance(response, FetchError):
            raise response
        return response

    def sleep(self, seconds: float) -> None:
        self.sleeps.append(seconds)
        self.now += seconds

    def clock(self) -> float:
        return self.now


def options(**overrides: float) -> Options:
    return Options(
        expected=EXPECTED,
        timeout=overrides.get("timeout", 600.0),
        interval=overrides.get("interval", 30.0),
        head_grace=overrides.get("head_grace", 120.0),
        request_grace=overrides.get("request_grace", 60.0),
        max_fetch_errors=3,
    )


def waited(script: Script, opts: Options | None = None) -> tuple[int, str]:
    """기다린 결과를 낸다. 어느 길로 끝나든 마지막 줄이 `끝:` 인지 함께 본다.

    깨어난 세션은 그 줄을 결과와 다음 할 일로 읽는다(next-session merge.md 2).
    """
    fetch: Callable[[str], Json] = script.fetch
    code, lines = wait(
        "221",
        HEAD,
        opts or options(),
        fetch,
        script.sleep,
        script.clock,
        script.classify,
        script.comments,
    )
    assert lines[-1].startswith("끝:"), lines[-1]
    return code, "\n".join(lines)


def test_끝나지_않았으면_간격만큼_자고_다시_본다() -> None:
    script = Script(payload(run("python", status="IN_PROGRESS")), green())
    code, out = waited(script)
    assert code == EXIT_PASSED
    assert script.sleeps == [30.0]
    assert script.fetched == ["221", "221"]
    assert out.endswith(f"끝: 모두 통과. CodeRabbit: {COMPLETED}")


def test_한도에_걸린_리뷰는_통과로_끝나되_끝_줄에_적는다() -> None:
    # PR #196~#219의 마지막 헤드에서 요청 스물둘 가운데 스물하나가 몇 초 만에 이 상태였다.
    script = Script(green(description=RATE_LIMITED))
    code, out = waited(script)
    assert code == EXIT_PASSED
    assert out.endswith(f"CodeRabbit: {RATE_LIMITED}"), out.splitlines()[-1]


@pytest.mark.parametrize(
    ("conclusion", "title"), [("NEUTRAL", RATE_LIMITED), ("SUCCESS", "Finished")]
)
def test_체크_런_모양의_CodeRabbit이_끝나면_통과_줄에_제목을_적는다(
    conclusion: str, title: str
) -> None:
    # 한도에 걸린 것(neutral)과 리뷰한 것(success)이 같은 통과 줄이면 사람이 코멘트를 열어 봐야
    # 갈린다. PR #489 의 대기가 리뷰 여부 없이 끝났다(대기열 499).
    script = Script(
        payload(run("verify"), run("claude-review"), coderabbit_run(conclusion, title), head=HEAD)
    )
    code, out = waited(script)
    assert code == EXIT_PASSED
    assert out.endswith(f"끝: 모두 통과. CodeRabbit: {title}")


def test_체크_런_모양의_CodeRabbit이_건너뜀이면_요청_유예_뒤에_기다릴_수_없다() -> None:
    script = Script(
        payload(run("verify"), run("claude-review"), coderabbit_run("SKIPPED", SKIPPED))
    )
    code, out = waited(script)
    assert code == EXIT_CANNOT_WAIT
    assert "@coderabbitai review" in out.splitlines()[-1]
    assert script.sleeps == [30.0, 30.0]


def test_체크_런_모양의_CodeRabbit이_건너뜀에서_진행을_거쳐_끝날_때까지_기다린다() -> None:
    script = Script(
        payload(run("verify"), run("claude-review"), coderabbit_run("SKIPPED", SKIPPED)),
        payload(
            run("verify"),
            run("claude-review"),
            coderabbit_run("", "Review in progress", status="IN_PROGRESS"),
        ),
        payload(run("verify"), run("claude-review"), coderabbit_run("SUCCESS", "Finished")),
    )
    code, out = waited(script)
    assert code == EXIT_PASSED
    assert script.sleeps == [30.0, 30.0]
    assert out.endswith("CodeRabbit: Finished")


def test_리뷰가_요청되면_건너뜀에서_진행을_거쳐_끝날_때까지_기다린다() -> None:
    script = Script(
        payload(
            run("verify", status="IN_PROGRESS"),
            run("claude-review"),
            coderabbit(description=SKIPPED),
        ),
        payload(
            run("verify"),
            run("claude-review"),
            coderabbit(state="PENDING", description="Review in progress"),
        ),
        green(),
    )
    code, _ = waited(script)
    assert code == EXIT_PASSED
    assert script.sleeps == [30.0, 30.0]


def test_나머지가_끝났는데_리뷰가_요청되지_않았으면_요청_유예_뒤에_기다릴_수_없다() -> None:
    # PR #208·#214의 마지막 헤드는 요청이 없어 건너뜀 상태에 머물렀다.
    script = Script(green(description=SKIPPED))
    code, out = waited(script)
    assert code == EXIT_CANNOT_WAIT
    assert "@coderabbitai review" in out.splitlines()[-1]
    assert script.sleeps == [30.0, 30.0]


def test_요청_직후에_다시_띄우면_건너뜀이_진행으로_바뀌기를_유예_안에서_기다린다() -> None:
    # 건너뜀에서 Review in progress 까지 7~40초였다. 요청하고 곧바로 띄운 대기의 첫 조회는
    # 아직 건너뜀을 볼 수 있다(PR 직전 버그 리뷰).
    script = Script(
        green(description=SKIPPED),
        payload(
            run("verify"),
            run("claude-review"),
            coderabbit(state="PENDING", description="Review in progress"),
        ),
        green(),
    )
    code, _ = waited(script)
    assert code == EXIT_PASSED
    assert script.sleeps == [30.0, 30.0]


def test_실패가_있으면_리뷰가_요청되지_않았어도_실패로_곧바로_끝난다() -> None:
    # 고쳐서 다시 푸시할 헤드에 리뷰를 요청하면 한도만 쓴다.
    script = Script(
        payload(
            run("verify", conclusion="FAILURE"),
            run("claude-review"),
            coderabbit(description=SKIPPED),
        )
    )
    code, out = waited(script)
    assert code == EXIT_FAILED
    assert out.splitlines()[-1].startswith("끝: 실패 verify")
    assert script.sleeps == []


def test_실패가_있으면_1이고_실패한_이름을_찍는다() -> None:
    script = Script(
        payload(
            run("python", conclusion="FAILURE"),
            run("verify", conclusion="FAILURE"),
            run("claude-review"),
            coderabbit(),
        )
    )
    code, out = waited(script)
    assert code == EXIT_FAILED
    assert "python FAILURE" in out
    assert out.endswith("끝: 실패 python, verify")


LIMIT = "You've hit your weekly limit · resets Oct 18, 9pm (UTC)"


def job_log(*body: str) -> list[str]:
    """`gh run view --job <잡> --log` 의 줄 모양. 실행 39047880157(PR #292)의 claude-review 잡에서
    결과 블록의 판정에 쓰는 키만 남겼다."""
    prefix = "claude-review\tRun Claude Code Review\t2026-10-17T16:05:46.9839275Z "
    return [f"{prefix}{line}" for line in body]


def result_block(*, is_error: str, result: str, reason: str = "api_error") -> list[str]:
    return job_log(
        "{",
        '  "permission_denials": [],',
        f'  "terminal_reason": "{reason}",',
        f'  "is_error": {is_error},',
        '  "num_turns": 1,',
        '  "subtype": "success",',
        '  "api_error_status": 429,',
        f'  "result": {result},',
        '  "type": "result"',
        "}",
    )


def test_결과_블록이_오류이고_주간_한도_문구면_그_문구를_낸다() -> None:
    lines = [
        *job_log("##[group]Run anthropics/claude-code-action@v1"),
        *result_block(is_error="true", result=f'"{LIMIT}"'),
        *job_log(
            "##[error]Action failed with error: Claude execution failed: result is_error:true"
        ),
    ]
    assert limit_message(lines) == LIMIT


@pytest.mark.parametrize(
    "lines",
    [
        # 리뷰를 마친 뒤 다른 단계에서 빨갰다. 결과 블록은 오류가 아니다.
        result_block(is_error="false", result=f'"{LIMIT}"'),
        # 오류이고 한도 문구지만 API 오류로 끝나지 않았다(본 한도 실행 셋은 모두 api_error 였다).
        result_block(is_error="true", result=f'"{LIMIT}"', reason="completed"),
        # 한도가 아닌 API 오류.
        result_block(is_error="true", result='"API Error: 500 Internal server error"'),
        # 주간 한도 밖의 한도 문구는 진짜 실패로 센다(독스트링의 못 보는 것). 지어낸 문구다.
        result_block(is_error="true", result='"You\'ve hit your session limit · resets 3pm"'),
        # 결과가 문자열이 아니다.
        result_block(is_error="true", result="null"),
        # Claude 단계 전에 끝났다(체크아웃 실패 등).
        job_log("##[error]Process completed with exit code 128."),
        # 한도 문구가 결과 블록 밖(Read 로 읽은 파일 원문 등)에만 있다.
        job_log(f"  {LIMIT}"),
    ],
)
def test_한도가_아닌_빨강은_문구를_내지_않는다(lines: list[str]) -> None:
    assert limit_message(lines) is None


def test_잡_로그의_접두는_gh_run_summary와_같은_모양으로_뗀다() -> None:
    # 이 도구는 스크립트로 돌아 tools.gh_run_summary 를 import 하지 못해 같은 패턴을 다시 짰다.
    assert LOG_PREFIX.pattern == gh_run_summary.PREFIX.pattern


def test_빨간_체크_런의_details_url에서_잡_번호를_읽는다() -> None:
    snapshot = parse_snapshot(
        payload(
            run("claude-review", conclusion="FAILURE", job="111"),
            run("claude-review", conclusion="FAILURE", job="222"),
            run("verify"),
            coderabbit(),
        )
    )
    # 같은 이름의 빨간 실행은 모두 담고, 통과한 검사는 담지 않는다.
    assert snapshot.failed_jobs == {"claude-review": ("111", "222")}


def test_claude_review가_한도로_빨가면_실패로_세지_않고_CodeRabbit을_마저_기다린다() -> None:
    # PR #292 에서 리뷰를 요청한 직후 띄운 대기가 `끝: 실패 claude-review` 로 끝났다(대기열 327).
    limited = run("claude-review", conclusion="FAILURE")
    script = Script(
        payload(run("verify"), limited, coderabbit(description=SKIPPED)),
        payload(
            run("verify"), limited, coderabbit(state="PENDING", description="Review in progress")
        ),
        payload(run("verify"), limited, coderabbit()),
        limits=[LIMIT],
    )
    code, out = waited(script)
    assert code == EXIT_PASSED
    assert script.sleeps == [30.0, 30.0]
    last = out.splitlines()[-1]
    assert "claude-review" in last
    assert "리뷰 없음" in last
    assert LIMIT in last
    assert f"CodeRabbit: {COMPLETED}" in last
    # 같은 잡의 로그는 한 번만 읽는다.
    assert script.classified == ["117440173217"]


def test_claude_review의_진짜_빨강은_곧바로_실패로_끝난다() -> None:
    script = Script(
        payload(
            run("verify"),
            run("claude-review", conclusion="FAILURE"),
            coderabbit(description=SKIPPED),
        ),
        limits=[None],
    )
    code, out = waited(script)
    assert code == EXIT_FAILED
    assert out.splitlines()[-1] == "끝: 실패 claude-review"
    assert script.sleeps == []


def test_한도인지_가르지_못하면_실패로_세고_이유를_적는다() -> None:
    script = Script(
        payload(
            run("verify"),
            run("claude-review", conclusion="FAILURE"),
            coderabbit(description=SKIPPED),
        ),
        limits=[FetchError("gh 가 60초 안에 돌아오지 않았다")],
    )
    code, out = waited(script)
    assert code == EXIT_FAILED
    assert out.splitlines()[-1] == "끝: 실패 claude-review"
    assert "가르지 못했다: 잡 117440173217 로그를 3번 읽지 못했다" in out
    assert "gh 가 60초 안에 돌아오지 않았다" in out
    # PR 조회처럼 max_fetch_errors(3) 번까지 읽어 본다.
    assert script.classified == ["117440173217"] * 3
    assert script.sleeps == [30.0, 30.0]


def test_가르지_못한_잡은_다른_검사를_기다리는_동안_다시_읽지_않는다() -> None:
    # 다른 검사가 아직 돌면 가르지 못한 뒤에도 대기가 이어진다. 그동안 조회마다 다시 읽으면
    # 실패마다 CALL_TIMEOUT 을 쓰고, 나중에 읽히면 낸 판정이 뒤집힌다(PR 직전 bug-perf-review).
    red = run("claude-review", conclusion="FAILURE")
    running = payload(run("verify", status="IN_PROGRESS"), red, coderabbit())
    script = Script(
        running,
        running,
        running,
        running,
        running,
        payload(run("verify"), red, coderabbit()),
        limits=[FetchError("gh 가 60초 안에 돌아오지 않았다")] * 3 + [LIMIT],
    )
    code, out = waited(script)
    assert code == EXIT_FAILED
    assert out.splitlines()[-1] == "끝: 실패 claude-review"
    assert "가르지 못했다: 잡 117440173217 로그를 3번 읽지 못했다" in out
    assert script.classified == ["117440173217"] * 3


def test_잡_로그_읽기가_한_번_실패해도_다음_조회에서_다시_읽어_한도를_가른다() -> None:
    # 나머지 검사가 모두 끝나 있어도 한 번의 gh 실패로 곧바로 실패로 끝나지 않는다.
    script = Script(
        payload(run("verify"), run("claude-review", conclusion="FAILURE"), coderabbit()),
        limits=[FetchError("gh 가 60초 안에 돌아오지 않았다"), LIMIT],
    )
    code, out = waited(script)
    assert code == EXIT_PASSED, out
    assert f"claude-review: 계정 한도로 리뷰 없음({LIMIT})" in out.splitlines()[-1]
    assert script.sleeps == [30.0]


def test_잡_주소가_없으면_가르지_못한_것으로_실패로_센다() -> None:
    no_url = run("claude-review", conclusion="FAILURE")
    assert isinstance(no_url, dict)
    del no_url["details_url"]
    script = Script(payload(run("verify"), no_url, coderabbit()), limits=[LIMIT])
    code, out = waited(script)
    assert code == EXIT_FAILED, out
    assert out.splitlines()[-1] == "끝: 실패 claude-review"
    assert "가르지 못했다: 체크 런에 잡 주소(details_url)가 없다" in out
    assert script.classified == []


@pytest.mark.parametrize("limits", [[None, LIMIT], [LIMIT, None]])
def test_같은_이름의_빨간_잡이_둘이면_모두_한도일_때만_뺀다(
    limits: list[str | None],
) -> None:
    # 진짜 실패와 한도로 빨간 재실행이 함께 남으면, 목록의 순서와 상관없이 실패다.
    script = Script(
        payload(
            run("verify"),
            run("claude-review", conclusion="FAILURE", job="111"),
            run("claude-review", conclusion="FAILURE", job="222"),
            coderabbit(),
        ),
        limits=limits,
    )
    code, out = waited(script)
    assert code == EXIT_FAILED
    assert out.splitlines()[-1] == "끝: 실패 claude-review"
    assert "리뷰 없음" not in out


def test_같은_이름의_빨간_잡이_모두_한도면_뺀다() -> None:
    script = Script(
        payload(
            run("verify"),
            run("claude-review", conclusion="FAILURE", job="111"),
            run("claude-review", conclusion="FAILURE", job="222"),
            coderabbit(),
        ),
        limits=[LIMIT],
    )
    code, _ = waited(script)
    assert code == EXIT_PASSED
    assert script.classified == ["111", "222"]


def test_claude_review가_한도여도_다른_실패가_있으면_그것만_실패로_든다() -> None:
    script = Script(
        payload(
            run("verify", conclusion="FAILURE"),
            run("claude-review", conclusion="FAILURE"),
            coderabbit(),
        ),
        limits=[LIMIT],
    )
    code, out = waited(script)
    assert code == EXIT_FAILED
    assert out.splitlines()[-1] == "끝: 실패 verify"
    assert LIMIT in out


def test_다른_검사가_빨가면_한도를_가르지_않는다() -> None:
    # 로그를 읽는 것은 claude-review 뿐이다. 다른 검사의 빨강은 한도 문구가 있어도 실패다.
    script = Script(
        payload(run("verify", conclusion="FAILURE"), run("claude-review"), coderabbit(), head=HEAD),
        limits=[LIMIT],
    )
    code, out = waited(script)
    assert code == EXIT_FAILED
    assert out.splitlines()[-1] == "끝: 실패 verify"
    assert script.classified == []


def test_잡_로그는_시간_제한을_두고_읽고_실패하면_조회_실패로_센다(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    seen: list[object] = []

    def stuck(args: list[str], **kwargs: object) -> subprocess.CompletedProcess[str]:
        seen.append(kwargs.get("timeout"))
        raise subprocess.TimeoutExpired(args, CALL_TIMEOUT)

    monkeypatch.setattr(subprocess, "run", stuck)
    with pytest.raises(FetchError):
        job_limit("117440173217")
    assert seen == [CALL_TIMEOUT]


def test_PR_헤드가_로컬_HEAD로_바뀌기를_기다린다() -> None:
    # 푸시 직후 PR이 아직 옛 헤드를 가리키면 옛 헤드의 초록을 보고 끝나면 안 된다.
    script = Script(green(head=OLD_HEAD), green())
    code, _ = waited(script)
    assert code == EXIT_PASSED
    assert script.sleeps == [30.0]


def test_헤드가_유예를_넘겨도_다르면_기다릴_수_없다() -> None:
    script = Script(green(head=OLD_HEAD))
    code, out = waited(script, options(head_grace=60.0))
    assert code == EXIT_CANNOT_WAIT
    assert script.sleeps == [30.0, 30.0]
    assert OLD_HEAD[:7] in out
    assert HEAD[:7] in out


def test_기다리던_헤드가_바뀌면_곧바로_끝난다() -> None:
    # 새 푸시가 있으면 앞 대기는 유예를 기다리지 않고 바뀐 헤드를 알리며 끝난다.
    script = Script(payload(run("verify", status="IN_PROGRESS")), green(head=NEW_HEAD))
    code, out = waited(script)
    assert code == EXIT_CANNOT_WAIT
    assert script.sleeps == [30.0]
    assert NEW_HEAD[:7] in out.splitlines()[-1]


def test_시간_제한을_넘기면_남은_이름을_찍는다() -> None:
    script = Script(payload(run("python", status="IN_PROGRESS"), run("verify")))
    code, out = waited(script, options(timeout=90.0))
    assert code == EXIT_TIMED_OUT
    assert script.sleeps == [30.0, 30.0, 30.0]
    last = out.splitlines()[-1]
    assert "python" in last
    assert "claude-review" in last
    assert "CodeRabbit" in last


def test_충돌이면_검사를_기다리지_않는다() -> None:
    # 충돌한 PR에는 pull_request 워크플로가 돌지 않아, 기다리면 시간 제한까지 간다
    # (일지 2026-10-12-34).
    script = Script(payload(conflicting=True))
    code, out = waited(script)
    assert code == EXIT_FAILED
    assert "충돌" in out.splitlines()[-1]
    assert script.sleeps == []


def test_충돌이면_검사가_다_끝났어도_1이다() -> None:
    script = Script(
        payload(
            run("python"),
            run("verify"),
            run("claude-review"),
            coderabbit(),
            conflicting=True,
        )
    )
    code, out = waited(script)
    assert code == EXIT_FAILED
    assert "충돌" in out.splitlines()[-1]


def test_gh가_한_번_실패하면_다시_본다() -> None:
    script = Script(FetchError("HTTP 502"), green())
    code, _ = waited(script)
    assert code == EXIT_PASSED


def test_gh_실패는_사이에_성공이_끼면_처음부터_센다() -> None:
    pending = payload(run("verify", status="IN_PROGRESS"))
    script = Script(
        FetchError("HTTP 502"),
        FetchError("HTTP 502"),
        pending,
        FetchError("HTTP 502"),
        FetchError("HTTP 502"),
        green(),
    )
    code, _ = waited(script)
    assert code == EXIT_PASSED
    assert len(script.fetched) == 6


def test_gh가_연달아_실패하면_기다릴_수_없다() -> None:
    script = Script(FetchError("HTTP 502"))
    code, out = waited(script)
    assert code == EXIT_CANNOT_WAIT
    assert "HTTP 502" in out
    assert len(script.fetched) == 3


def test_gh_호출이_멈추면_시간_제한으로_끊고_조회_실패로_센다(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # 멈춘 gh 는 subprocess.run 에서 돌아오지 않아 대기의 시간 제한에도 걸리지 않는다
    # (PR 직전 버그 리뷰). 호출 하나에 시간 제한을 두고, 넘기면 연속 실패로 센다.
    seen: list[object] = []

    def stuck(args: list[str], **kwargs: object) -> subprocess.CompletedProcess[str]:
        seen.append(kwargs.get("timeout"))
        raise subprocess.TimeoutExpired(args, CALL_TIMEOUT)

    monkeypatch.setattr(subprocess, "run", stuck)
    with pytest.raises(FetchError):
        fetch_pr("221")
    assert seen == [CALL_TIMEOUT]


class FakeGh:
    """경로마다 정해 둔 응답을 내는 `gh api`. 정하지 않은 명령이면 KeyError 로 끝난다."""

    def __init__(self, answers: dict[str, Json]) -> None:
        self.answers = answers
        self.calls: list[list[str]] = []
        self.timeouts: list[object] = []

    def __call__(self, args: list[str], **kwargs: object) -> subprocess.CompletedProcess[str]:
        self.calls.append(args)
        self.timeouts.append(kwargs.get("timeout"))
        body = json.dumps(self.answers[" ".join(args)])
        return subprocess.CompletedProcess(args, 0, stdout=body, stderr="")


PULL = "gh api repos/{owner}/{repo}/pulls/221"
STATUS = f"gh api repos/{{owner}}/{{repo}}/commits/{HEAD}/status?per_page=100"
CHECK_RUNS = f"gh api repos/{{owner}}/{{repo}}/commits/{HEAD}/check-runs?filter=all&per_page=100"
RUNS = f"gh api repos/{{owner}}/{{repo}}/actions/runs?head_sha={HEAD}&per_page=100"


def test_fetch_pr은_REST로만_PR과_헤드의_검사를_읽는다(monkeypatch: pytest.MonkeyPatch) -> None:
    # 클라우드 세션은 GraphQL 을 쓰는 `gh pr view` 를 HTTP 403 으로 거절한다.
    listed = coderabbit_run("SKIPPED", SKIPPED)
    gh = FakeGh(
        {
            PULL: {"head": {"sha": HEAD}, "mergeable": True},
            STATUS: {"statuses": []},
            CHECK_RUNS: {"check_runs": [listed]},
        }
    )
    monkeypatch.setattr(subprocess, "run", gh)
    snapshot = parse_snapshot(fetch_pr("221"))
    assert snapshot.head == HEAD
    assert snapshot.notes == {"CodeRabbit": SKIPPED}
    assert len(gh.calls) == 3
    assert gh.timeouts == [CALL_TIMEOUT] * 3


def test_취소된_검사가_있으면_체크_런_뒤에_워크플로_실행을_읽는다(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # 체크 런에는 워크플로 이름이 없다. 실행 목록을 먼저 읽으면 그 사이에 선 새 실행이 빠진다.
    checks: list[Json] = [cancelled(), run("title", workflow="pr-title", started=LATER)]
    gh = FakeGh(
        {
            PULL: {"head": {"sha": HEAD}, "mergeable": True},
            STATUS: {"statuses": []},
            CHECK_RUNS: {"check_runs": checks},
            RUNS: {"workflow_runs": workflow_runs(checks)},
        }
    )
    monkeypatch.setattr(subprocess, "run", gh)
    assert parse_snapshot(fetch_pr("221")).checks == {"title": "SUCCESS"}
    called = [" ".join(call) for call in gh.calls]
    assert called.index(RUNS) > called.index(CHECK_RUNS)


def test_GitHub이_아직_셈하지_않은_mergeable은_충돌이_아니다() -> None:
    # 충돌로 읽으면 멀쩡한 PR 의 대기가 곧바로 끝난다.
    assert parse_snapshot(payload() | {"mergeable": None}).conflicting is False
    assert parse_snapshot(payload(conflicting=True)).conflicting is True


@pytest.mark.parametrize("path", [STATUS, CHECK_RUNS, RUNS])
def test_한_쪽에_다_오지_않은_목록은_조회_실패로_센다(
    path: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    # 읽지 못한 검사가 빨가면 통과로 끝난다.
    answers: dict[str, Json] = {
        PULL: {"head": {"sha": HEAD}, "mergeable": True},
        STATUS: {"total_count": 0, "statuses": []},
        CHECK_RUNS: {"total_count": 1, "check_runs": [run("title", conclusion="CANCELLED")]},
        RUNS: {"total_count": 0, "workflow_runs": []},
    }
    listed = answers[path]
    assert isinstance(listed, dict)
    listed["total_count"] = 101
    monkeypatch.setattr(subprocess, "run", FakeGh(answers))
    with pytest.raises(FetchError, match="101개 가운데"):
        fetch_pr("221")


@pytest.mark.parametrize("pull", [{}, {"head": None}, {"head": {"sha": ""}}, []])
def test_헤드를_모르는_PR_응답은_조회_실패로_센다(
    pull: Json, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(subprocess, "run", FakeGh({PULL: pull}))
    with pytest.raises(FetchError, match="헤드 커밋"):
        fetch_pr("221")


def test_check_runs_조회가_실패하면_조회_실패로_센다(monkeypatch: pytest.MonkeyPatch) -> None:
    def gh(args: list[str], **kwargs: object) -> subprocess.CompletedProcess[str]:
        if "check-runs" in args[2]:
            return subprocess.CompletedProcess(args, 1, stdout="", stderr="HTTP 502")
        body: Json = {"head": {"sha": HEAD}, "statuses": []}
        return subprocess.CompletedProcess(args, 0, stdout=json.dumps(body), stderr="")

    monkeypatch.setattr(subprocess, "run", gh)
    with pytest.raises(FetchError, match="HTTP 502"):
        fetch_pr("221")


def test_gh를_띄우지_못하면_조회_실패로_센다(monkeypatch: pytest.MonkeyPatch) -> None:
    def denied(args: list[str], **kwargs: object) -> subprocess.CompletedProcess[str]:
        raise PermissionError(args[0])

    monkeypatch.setattr(subprocess, "run", denied)
    with pytest.raises(FetchError):
        fetch_pr("221")


def test_로컬_HEAD를_읽는_git이_멈추면_끝_줄을_찍고_기다릴_수_없다(
    capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    # claude-review 가 짚었다. gh 에만 시간 제한을 두면 git 이 멈출 때 대기가 시작도 못 한다.
    seen: list[object] = []

    def stuck(args: list[str], **kwargs: object) -> subprocess.CompletedProcess[str]:
        seen.append(kwargs.get("timeout"))
        raise subprocess.TimeoutExpired(args, CALL_TIMEOUT)

    monkeypatch.setattr(subprocess, "run", stuck)
    code = main(["221"])
    assert code == EXIT_CANNOT_WAIT
    assert seen == [CALL_TIMEOUT]
    assert capsys.readouterr().out.splitlines()[-1].startswith("끝:")


@pytest.mark.parametrize(
    "argv",
    [
        ["abc"],
        ["²"],  # isdigit 은 참이지만 gh 가 받지 못한다
        ["221", "--interval", "0"],
        ["221", "--head", "abc1234"],  # 짧은 SHA 는 PR 헤드와 끝내 같지 않다
    ],
)
def test_인자가_잘못되면_gh를_부르기_전에_끝_줄을_찍고_2로_끝난다(
    argv: list[str], capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    def forbidden(args: list[str], **kwargs: object) -> subprocess.CompletedProcess[str]:
        raise AssertionError(f"부르지 않아야 한다: {args}")

    monkeypatch.setattr(subprocess, "run", forbidden)
    code = main(argv)
    assert code == EXIT_USAGE
    assert capsys.readouterr().out.splitlines()[-1].startswith("끝:")


def comment(
    body: str,
    login: str = "njh6803",
    kind: str = "User",
    created: str = "2026-12-25T15:51:03Z",
    updated: str = "2026-12-25T15:51:03Z",
) -> Json:
    """`gh api repos/{owner}/{repo}/issues/<N>/comments` 의 항목 가운데 판정이 읽는 칸."""
    return {
        "body": body,
        "user": {"login": login, "type": kind},
        "created_at": created,
        "updated_at": updated,
    }


def request(created: str = "2026-12-25T15:51:03Z", body: str = "@coderabbitai review") -> Json:
    return comment(body, created=created, updated=created)


def summary(*lines: str, updated: str = "2026-12-25T16:16:43Z") -> Json:
    mark = "<!-- This is an auto-generated comment: summarize by coderabbit.ai -->"
    return comment(
        "\n".join([mark, *lines]),
        login="coderabbitai[bot]",
        kind="Bot",
        created="2026-12-25T15:17:33Z",
        updated=updated,
    )


def limit_block(end: str = HEAD) -> list[str]:
    """PR #787 의 요약 코멘트에서 판정이 읽는 줄만 남겼다."""
    base = "6876c3080619cc03abd71b42140084fae1a04faf"
    return [
        "<!-- This is an auto-generated comment: rate limited by coderabbit.ai -->",
        "> [!WARNING]",
        "> ## Review limit reached",
        "> **Next included review available in 59 seconds.**",
        f"Reviewing files that changed from the base of the PR and between {base} and {end}.",
        "<!-- end of auto-generated comment: rate limited by coderabbit.ai -->",
    ]


CHECKBOX_LIMITED = (
    '> - [x] <!-- {"checkboxId":"e9bb8d72-00e8-4f67-9cb2-caf3b22574fe"} --> '
    "Review rate limited - (Check again to try again)"
)


def skipped() -> Json:
    return payload(run("verify"), run("claude-review"), coderabbit_run("SKIPPED", SKIPPED))


def test_요청한_헤드를_요약_코멘트가_한도로_적었으면_리뷰_없음으로_통과한다() -> None:
    # CodeRabbit 은 한도에 걸려도 체크 런 제목을 건너뜀으로 둬, 요청을 되풀이해도 종료 4였다.
    script = Script(skipped(), comments=[[summary(*limit_block()), request()]])
    code, out = waited(script)
    assert code == EXIT_PASSED, out
    last = out.splitlines()[-1]
    assert last.startswith("끝: 모두 통과. CodeRabbit: Review rate limited")
    assert "Next included review available in 59 seconds" in last
    assert SKIPPED not in last
    # 요청 유예가 지난 뒤에 한 번만 읽는다.
    assert script.commented == ["221"]
    assert script.sleeps == [30.0, 30.0]


def test_combined_status_모양의_건너뜀도_요청한_한도면_통과한다() -> None:
    script = Script(
        payload(run("verify"), run("claude-review"), coderabbit(description=SKIPPED)),
        comments=[[summary(*limit_block()), request()]],
    )
    code, _ = waited(script)
    assert code == EXIT_PASSED


@pytest.mark.parametrize(
    "comments",
    [
        # 요청이 없다. 출시 PR 의 기다림은 이 끝에 기댄다(next-session release.md).
        [summary(*limit_block())],
        # 앞 헤드에 한 요청이다. 이 헤드의 건너뜀 체크 런보다 이르다.
        [summary(*limit_block()), request(created="2026-12-25T15:17:35Z")],
        # 봇의 글이나 인용은 요청이 아니다.
        [summary(*limit_block()), comment("@coderabbitai review", login="claude[bot]", kind="Bot")],
        [summary(*limit_block()), request(body="`@coderabbitai review` 를 남겼다")],
    ],
)
def test_이_헤드의_요청이_없으면_한도_표지가_있어도_요청되지_않은_것이다(
    comments: list[Json],
) -> None:
    script = Script(skipped(), comments=[comments])
    code, out = waited(script)
    assert code == EXIT_CANNOT_WAIT, out
    assert out.splitlines()[-1].startswith("끝: CodeRabbit 리뷰가 요청되지 않았다")


@pytest.mark.parametrize(
    "comments",
    [
        # 한도 구간이 앞 헤드를 적었다. 코멘트는 한 개를 고쳐 써서 남을 수 있다.
        [summary(*limit_block(end=OLD_HEAD)), request()],
        # 한도 구간 밖의 범위만 헤드다.
        [summary(*limit_block(end=OLD_HEAD), f"between {OLD_HEAD} and {HEAD}."), request()],
        # 한도 표지가 줄 전체가 아니라 글 속의 인용이다(이 도구를 고치는 PR 의 요약).
        [
            summary(
                "- `<!-- This is an auto-generated comment: rate limited by coderabbit.ai -->`",
                f"between {OLD_HEAD} and {HEAD}. Review rate limited",
                "<!-- end of auto-generated comment: rate limited by coderabbit.ai -->",
            ),
            request(),
        ],
        # 요약 코멘트가 CodeRabbit 의 것이 아니다. 고친 때를 요청 뒤로 둬 작성자만 가른다.
        [comment("\n".join(limit_block()), updated="2026-12-25T16:16:43Z"), request()],
        # 요약 코멘트에 한도가 없다.
        [summary("## Walkthrough"), request()],
    ],
)
def test_요청했는데_이_헤드의_한도_표지가_없으면_통과하지_않는다(comments: list[Json]) -> None:
    script = Script(skipped(), comments=[comments])
    code, out = waited(script)
    assert code == EXIT_CANNOT_WAIT, out
    last = out.splitlines()[-1]
    assert last.startswith("끝: CodeRabbit 리뷰를 요청했는데 시작되지 않았다"), last
    assert "요약 코멘트" in last


def test_다시_요청하면_앞_한도_구간은_이번_요청의_답이_아니다() -> None:
    # #766 은 다시 요청한 뒤 11분 동안 앞 구간이 남았다. 답이 오기 전에 통과하면 리뷰 없이 병합한다.
    block = summary(*limit_block(), updated="2026-12-25T15:51:11Z")
    again = request(created="2026-12-25T16:20:00Z")
    script = Script(skipped(), comments=[[block, request(), again]])
    code, out = waited(script)
    assert code == EXIT_CANNOT_WAIT, out


def test_요청과_같은_초에_고친_코멘트는_그_요청의_답으로_읽지_않는다() -> None:
    # 답은 요청 뒤 7초 이상에 쓰였다. 같은 초의 편집은 앞 구간을 남긴 채의 편집이다.
    block = summary(*limit_block(), updated="2026-12-25T15:51:03Z")
    script = Script(skipped(), comments=[[block, request()]])
    code, out = waited(script)
    assert code == EXIT_CANNOT_WAIT, out


def test_다른_헤드의_한도_구간은_체크박스_글자가_있어도_통과하지_않는다() -> None:
    body = summary(*limit_block(end=OLD_HEAD), CHECKBOX_LIMITED)
    script = Script(skipped(), comments=[[body, request()]])
    code, out = waited(script)
    assert code == EXIT_CANNOT_WAIT, out


@pytest.mark.parametrize("body", ["@coderabbitai review\r\n", "@coderabbitai full review"])
def test_요청은_웹에서_쓴_줄바꿈과_전체_리뷰도_센다(body: str) -> None:
    script = Script(skipped(), comments=[[summary(*limit_block()), request(body=body)]])
    code, _ = waited(script)
    assert code == EXIT_PASSED


@pytest.mark.parametrize(
    ("updated", "expected"),
    [("2026-12-25T16:16:43Z", EXIT_PASSED), ("2026-12-25T15:50:00Z", EXIT_CANNOT_WAIT)],
)
def test_체크박스의_한도_글자는_요청_뒤에_고친_코멘트일_때만_읽는다(
    updated: str, expected: int
) -> None:
    # PR #721 은 한도를 요약 코멘트의 체크박스 글자로만 알렸다. 커밋 범위가 없어 시각으로 묶는다.
    script = Script(skipped(), comments=[[summary(CHECKBOX_LIMITED, updated=updated), request()]])
    code, out = waited(script)
    assert code == expected, out


def test_코멘트_읽기가_한_번_실패하면_다음_조회에서_다시_읽는다() -> None:
    script = Script(
        skipped(), comments=[FetchError("HTTP 502"), [summary(*limit_block()), request()]]
    )
    code, out = waited(script)
    assert code == EXIT_PASSED, out
    assert script.commented == ["221", "221"]


def test_코멘트를_연달아_읽지_못하면_통과하지_않고_이유를_적는다() -> None:
    script = Script(skipped(), comments=[FetchError("HTTP 502")])
    code, out = waited(script)
    assert code == EXIT_CANNOT_WAIT, out
    assert "한도인지 읽지 못했다" in out.splitlines()[-1]
    assert "HTTP 502" in out
    assert len(script.commented) == 3


def test_리뷰가_건너뜀이_아니면_코멘트를_읽지_않는다() -> None:
    script = Script(green())
    waited(script)
    assert script.commented == []


def test_PR_코멘트는_시간_제한을_두고_REST_로_읽는다(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[list[str]] = []
    timeouts: list[object] = []

    def gh(args: list[str], **kwargs: object) -> subprocess.CompletedProcess[str]:
        calls.append(args)
        timeouts.append(kwargs.get("timeout"))
        return subprocess.CompletedProcess(args, 0, stdout="[]", stderr="")

    monkeypatch.setattr(subprocess, "run", gh)
    assert fetch_comments("221") == []
    path = "repos/{owner}/{repo}/issues/221/comments?per_page=100"
    assert calls == [["gh", "api", "--paginate", path]]
    assert timeouts == [CALL_TIMEOUT]


def test_둘째_쪽의_새_요청도_읽어_앞_요청의_한도로_통과하지_않는다(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # 첫 쪽만 읽으면 둘째 쪽에 간 새 요청 대신 앞 요청의 한도를 읽어 리뷰 없이 통과한다.
    block = summary(*limit_block(), updated="2026-12-25T15:51:11Z")
    chatter = [comment("ok") for _ in range(98)]
    thread: list[Json] = [block, request(), *chatter, request(created="2026-12-25T16:20:00Z")]

    def gh(args: list[str], **_: object) -> subprocess.CompletedProcess[str]:
        page = thread if "--paginate" in args else thread[:100]
        return subprocess.CompletedProcess(args, 0, stdout=json.dumps(page), stderr="")

    monkeypatch.setattr(subprocess, "run", gh)
    read = coderabbit_request(fetch_comments("221"), HEAD, PUSHED)
    assert read.asked is Asked.NOT_STARTED, f"읽은 것 {read.asked.name}"


def test_gh_가_쪽을_합치지_않으면_코멘트를_읽지_못한_것으로_센다(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # 못 보는 것이다. 배열이 쪽마다 따로 붙어 나오면 JSON 이 아니라서 통과 쪽으로 가지 않는다.
    def gh(args: list[str], **_: object) -> subprocess.CompletedProcess[str]:
        return subprocess.CompletedProcess(args, 0, stdout="[][]", stderr="")

    monkeypatch.setattr(subprocess, "run", gh)
    with pytest.raises(FetchError):
        fetch_comments("221")


# 밀려 취소된 검사. PR #789 는 본문을 고쳐 pr-title 실행 둘이 섰고 앞의 것이 cancelled 였다.
def cancelled(name: str = "title", workflow: str = "pr-title", started: str = STARTED) -> Json:
    return run(name, conclusion="CANCELLED", workflow=workflow, started=started, job="111")


def test_새_실행에_밀려_취소된_검사는_실패로_세지_않는다() -> None:
    newer = run("title", workflow="pr-title", started=LATER)
    for checks in ([cancelled(), newer], [newer, cancelled()]):
        snapshot = parse_snapshot(payload(*checks))
        assert snapshot.checks == {"title": "SUCCESS"}
        assert snapshot.failed_jobs == {}


def test_새_실행이_아직_돌면_취소를_빼고_그_실행을_기다린다() -> None:
    newer = run("title", status="IN_PROGRESS", workflow="pr-title", started=LATER)
    assert parse_snapshot(payload(cancelled(), newer)).checks == {"title": None}


@pytest.mark.parametrize(
    "checks",
    [
        # 뒤에 다시 시작한 실행이 없는 취소(사람이 취소했다).
        [cancelled()],
        [cancelled(started=LATER), run("title", workflow="pr-title", started=STARTED)],
        # 다른 워크플로의 같은 이름.
        [cancelled(), run("title", workflow="ci", started=LATER)],
        # 취소가 아닌 실패는 뒤의 성공이 있어도 남는다. 출시 PR 은 push 와 pull_request 의 ci 가
        # 같은 이름으로 함께 남는다.
        [
            run("title", conclusion="FAILURE", workflow="pr-title", job="111"),
            run("title", workflow="pr-title", started=LATER),
        ],
    ],
)
def test_밀린_취소가_아닌_빨강은_그대로_실패다(checks: list[Json]) -> None:
    snapshot = parse_snapshot(payload(*checks))
    verdict = judge(snapshot, ())
    assert verdict.failed == ("title",), f"{snapshot.checks}"


def rerun(first: dict[str, Json], name: str, status: str = "COMPLETED") -> dict[str, Json]:
    """`first` 와 같은 check suite 의 다음 회차. 번호가 더 크다."""
    return run(name, status=status, job="117440173218") | {"check_suite": first["check_suite"]}


def test_다시_돌린_잡은_마지막_회차만_센다() -> None:
    # 목록은 순서를 약속하지 않는다. 한 실행 안의 이름이 같은 다른 잡도 이 모양이라, 그 앞의 실패는
    # 놓친다(독스트링의 못 보는 것).
    first = run("verify", conclusion="FAILURE")
    second = rerun(first, "verify")
    for checks in ([first, second], [second, first]):
        snapshot = parse_snapshot(payload(*checks))
        assert snapshot.checks == {"verify": "SUCCESS"}
        assert snapshot.failed_jobs == {}


def test_다시_돌린_잡이_도는_동안은_앞_회차가_초록이어도_끝나지_않았다() -> None:
    first = run("verify")
    second = rerun(first, "verify", status="IN_PROGRESS")
    assert parse_snapshot(payload(first, second)).checks == {"verify": None}


def test_회차를_가를_번호가_없는_체크_런은_빼지_않는다() -> None:
    # 모르면 실패 쪽이다.
    first = run("verify", conclusion="FAILURE")
    second = rerun(first, "verify")
    for blank in ({"id": None}, {"check_suite": None}):
        assert parse_snapshot(payload(first | blank, second)).checks == {"verify": "FAILURE"}


def test_워크플로를_모르는_취소는_실패로_센다() -> None:
    # 실행 목록에 그 check suite 가 없으면 같은 워크플로인지 알 수 없다. 모르면 실패 쪽이다.
    newer = run("title", workflow="pr-title", started=LATER)
    unknown = payload(cancelled(), newer) | {"workflow_runs": []}
    assert judge(parse_snapshot(unknown), ()).failed == ("title",)
