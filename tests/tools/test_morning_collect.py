"""tools/morning_collect.py 와 그 바깥 명령 층 tools/morning_sources.py 의 순수 함수 검증. 장부
호출과 기록 줄은 시험마다 작게 지어 넣는다.

gh·git·tasklist 를 부르는 길은 넘기는 인자(PR 목록의 한도)만 시험하고, 출력을 받는 길은 `collect` 를
실제로 돌려 확인했다(`.claude/rules/tests.md`, 일지 2026-10-20-22 의 검사. 바깥 명령 층을 나눈 뒤는
일지 2026-10-20-33 의 검사).
"""

from __future__ import annotations

import json
import os
import subprocess
from datetime import UTC, date, datetime, timedelta, timezone
from pathlib import Path

import pytest
from tools.hook_report import (
    AMBIGUOUS,
    BLOCK,
    NOTICE,
    PROMPT_EVENT,
    UNKNOWN,
    Firing,
    main_checkout_folder,
)
from tools.morning_collect import (
    TICKET_BRANCH,
    Collected,
    HookRow,
    HookScan,
    Sources,
    TicketRow,
    Timing,
    Work,
    active_minutes,
    agent_rows,
    ago_text,
    branch_rows,
    bucket_of,
    command_rows,
    concurrency_buckets,
    cost_by_concurrency,
    cost_rows,
    day_period,
    day_rows,
    duty_of,
    gather_hooks,
    gather_limit,
    gather_tickets,
    gather_works,
    handoff_tickets,
    hook_legend,
    hook_rows,
    hook_section,
    kept,
    kind_rows,
    label_of,
    ledger_time,
    load_line,
    merged_got,
    merged_unknown,
    money_unit,
    over_cap,
    queue_part,
    queue_section,
    queue_whats,
    review_rounds,
    session_rows,
    sheet_lines,
    sheet_path,
    shown_path,
    size_groups,
    span_period,
    start_rows,
    summary_piece,
    ticket_cells,
    ticket_start,
    timing,
    tool_timings,
    without_merged,
    work_of,
    worktree_pr,
    write_outputs,
)
from tools.morning_collect import main as collect_main
from tools.morning_limit import Record
from tools.morning_report import (
    UNCOLLECTED,
    Data,
    Limit,
    Metric,
    QueueRow,
    Section,
    Table,
    Value,
    pr_kind,
)
from tools.morning_sources import (
    PR_LIMIT,
    GhPr,
    OpenPr,
    ci_state,
    journal_next,
    latest_journal,
    main_queue,
    merged_prs,
    open_prs,
    open_state,
    tasklist_load,
    worktree_entries,
)
from tools.token_report import Call, Compaction, Json, Period, Start, StartParts

KST = timezone(timedelta(hours=9))


def 호출(
    at: str,
    session: str = "s1",
    *,
    agent: str | None = None,
    branch: str | None = "chore/x",
    model: str = "claude-opus-5-5",
    effort: str | None = "xhigh",
    output: int = 1_000,
) -> Call:
    return Call(
        f"{session}-{at}",
        at,
        session,
        agent,
        None,
        "C--project-agent",
        branch,
        model,
        effort,
        0,
        0,
        0,
        0,
        output,
        0,
        None,
    )


def test_세션의_호출_사이가_5분_이하이면_그_사이의_분을_모두_돈_분으로_센다() -> None:
    active = active_minutes({"a": [0, 3, 20], "b": [2]})
    assert sorted(active) == [0, 1, 2, 3, 20]
    assert active[2] == {"a", "b"}
    assert active[20] == {"a"}


def test_동시_세션_구간은_정해_둔_다섯_무리다() -> None:
    assert [bucket_of(n) for n in (1, 3, 4, 9, 14, 15, 40)] == [
        "1~3",
        "1~3",
        "4~6",
        "7~9",
        "10~14",
        "15+",
        "15+",
    ]


def test_날마다_비용과_병합_PR과_평균_동시_세션을_센다() -> None:
    calls = [호출("2026-10-19T01:00:00Z"), 호출("2026-10-19T01:02:00Z", "s2")]
    merged = [datetime(2026, 10, 19, 2, tzinfo=UTC)]
    rows = day_rows(calls, merged, [date(2026, 10, 18), date(2026, 10, 19)], KST, {})
    assert rows[0].cost is None
    assert rows[0].prs == 0
    one = rows[1]
    cost = calls[0].cost()
    assert cost is not None
    assert one.prs == 1
    assert one.cost == cost * 2
    assert one.hours == 2 / 60
    assert one.avg == 1.0


def test_날마다_사람이_연_세션과_그_밖의_메인_세션과_최대_동시_세션을_센다() -> None:
    # 헤드리스 세션까지 한 칸에 합치자 10-19의 세션이 옛 보고의 82에서 271로 보였다
    calls = [
        호출("2026-10-19T01:00:00Z", "s1"),
        호출("2026-10-19T01:03:00Z", "s1"),
        호출("2026-10-19T01:02:00Z", "s2"),
        호출("2026-10-19T01:02:00Z", "s1", agent="a1"),
    ]
    [row] = day_rows(calls, [], [date(2026, 10, 19)], KST, {"s1": True, "s2": False})
    assert (row.humans, row.others, row.peak) == (1, 1, 2)


def 분(at: str) -> int:
    return int(datetime.fromisoformat(at).timestamp() // 60)


def test_비용을_호출이_난_분의_동시_세션_수_구간으로_나눈다() -> None:
    # 한 분에 세션 넷이 돌면 그 분의 호출 비용은 4~6 구간에 든다. 돈 세션이 없는 분은 1로 센다
    busy = "2026-10-19T01:00:00Z"
    calls = [
        호출(busy, "s1"),
        호출("2026-10-19T05:00:00Z", "s2"),
        호출("2026-10-12T01:00:00Z", "s3"),
    ]
    active = {분(busy): {"s1", "x", "y", "z"}}
    cost = calls[0].cost()
    assert cost is not None
    shares = cost_by_concurrency(calls, active, date(2026, 10, 13), date(2026, 10, 19), KST)
    assert shares == {"4~6": cost, "1~3": cost}


def test_병합_PR은_메인_세션_호출이_난_분의_평균_동시_세션_구간에_든다() -> None:
    # 메인 세션 호출이 동시 세션 4와 6인 분에 났으면 평균 5라 4~6에 든다. 돈 세션이 없는 분은 1로
    # 세고, 메인 세션 호출이 없는 PR(서브에이전트 호출만 있다)은 뺀다. 비용은 서브에이전트까지 센
    # 브랜치 전체다
    t1, t2, quiet = "2026-10-19T01:00:00Z", "2026-10-19T01:10:00Z", "2026-10-19T02:00:00Z"
    by_branch = {
        "chore/x": [호출(t1), 호출(t2), 호출(t2, agent="a1")],
        "chore/y": [호출(t1, "s9", agent="a2", branch="chore/y")],
        "chore/z": [호출(quiet, "s5", branch="chore/z")],
    }
    stamps = {분(t1): {"s1", "b", "c", "d"}, 분(t2): {"s1", "b", "c", "d", "e", "f"}}
    created = datetime(2026, 10, 19, 0, tzinfo=UTC)
    merged = datetime(2026, 10, 19, 3, tzinfo=UTC)
    prs = [PR(b, created, merged) for b in ("chore/x", "chore/y", "chore/z")]

    def cost_of(branch: str) -> float:
        return sum(c.cost() or 0.0 for c in by_branch[branch])

    assert concurrency_buckets(prs, by_branch, stamps) == {
        "4~6": [(cost_of("chore/x"), 3.0)],
        "1~3": [(cost_of("chore/z"), 3.0)],
    }


def test_부하_줄은_프로세스를_읽지_못해도_워크트리_수를_적고_읽은_값만_남긴다() -> None:
    text, got = load_line((3, 2048), 5)
    assert text == "claude 프로세스 3개 · 메모리 2,048 MB · 워크트리 5개(주 체크아웃을 빼고)"
    assert list(got.values) == ["load:processes", "load:memory_mb", "load:worktrees"]
    text, got = load_line(None, 0)
    assert text == f"프로세스 {UNCOLLECTED} · 워크트리 0개(주 체크아웃을 빼고)"
    assert list(got.values) == ["load:worktrees"]


def test_명령의_이름표는_알아볼_수_있는_꼴만_남긴다() -> None:
    assert label_of("git -C C:/a commit -F msg.txt") == "git commit"
    assert label_of("gh pr view 301 --json title") == "gh pr view"
    assert label_of("uv run python tools/run_checks.py") == "uv run_checks.py"
    assert label_of("uv run pytest -q") == "uv pytest"
    assert label_of("TOKEN=abc curl https://x") == "curl"


def test_이름표는_따옴표_낱말과_heredoc_본문을_남기지_않는다() -> None:
    assert label_of("git 'sk-비밀' x") == "git"
    assert label_of("uv run python - <<'EOF'\nimport secret_token.py\nEOF") == "uv"
    assert label_of("X=$(cat .env) curl y") == "(알 수 없음)"


def test_PR_제목의_앞머리가_작업_종류다() -> None:
    assert pr_kind("fix(test): Ctrl-C 판정") == "fix"
    assert pr_kind("chore!: 큰 변경") == "chore"
    assert pr_kind("제목만") == "(없음)"


def test_열린_PR의_CI_상태는_실패가_먼저고_다음이_도는_중이다() -> None:
    failed: list[Json] = [{"conclusion": "SUCCESS"}, {"conclusion": "FAILURE"}]
    running: list[Json] = [{"conclusion": "SUCCESS"}, {"status": "IN_PROGRESS", "conclusion": ""}]
    passed: list[Json] = [{"conclusion": "SUCCESS"}, {"conclusion": "SKIPPED"}]
    assert ci_state(failed) == "CI 실패"
    assert ci_state(running) == "CI 도는 중"
    assert ci_state(passed) == "CI 통과"
    assert ci_state([]) == "CI 없음"


def test_열린_PR의_상태는_초안과_리뷰_결정과_CI를_잇는다() -> None:
    passed: list[Json] = [{"conclusion": "SUCCESS"}]
    draft: Json = {"isDraft": True, "reviewDecision": None, "statusCheckRollup": passed}
    changes: Json = {
        "isDraft": False,
        "reviewDecision": "CHANGES_REQUESTED",
        "statusCheckRollup": passed,
    }
    approved: Json = {"isDraft": False, "reviewDecision": "APPROVED", "statusCheckRollup": []}
    waiting: Json = {
        "isDraft": False,
        "reviewDecision": "REVIEW_REQUIRED",
        "statusCheckRollup": passed,
    }
    assert open_state(draft) == "초안 · CI 통과"
    assert open_state(changes) == "리뷰 변경 요청 · CI 통과"
    assert open_state(approved) == "리뷰 승인 · CI 없음"
    assert open_state(waiting) == "리뷰 대기 · CI 통과"


def test_리뷰_왕복은_PR을_연_뒤_올린_커밋_수이고_main을_합친_커밋은_세지_않는다() -> None:
    # #301 의 11 가운데 7 이 `Merge remote-tracking branch 'origin/main'` 이었다
    opened = datetime(2026, 10, 19, 5, tzinfo=UTC)
    commits = [
        (opened - timedelta(hours=1), "feat: 처음"),
        (opened + timedelta(minutes=5), "fix: 리뷰 반영"),
        (opened + timedelta(hours=1), "Merge remote-tracking branch 'origin/main' into chore/x"),
        (opened + timedelta(hours=2), "docs: 일지"),
    ]
    assert review_rounds(opened, commits) == 2


def test_tasklist_의_CSV_에서_프로세스_수와_메모리_합을_MB로_읽는다() -> None:
    text = (
        '"claude.exe","10","Console","1","102,400 K"\n"claude.exe","11","Console","1","2,048 K"\n'
    )
    assert tasklist_load(text) == (2, 102)
    assert tasklist_load("정보: 지정된 조건에 일치하는 작업이 없습니다.\n") == (0, 0)


def 항목(ident: str, head: str, where: str, approval: str, status: str = "열림") -> tuple[str, str]:
    """대기열 항목 파일 하나(파일 이름, 내용). 꼴은 `.scratch/retro-queue/README.md`다."""
    labels = f"**상태:** {status}\n**어디로:** {where}\n**승인:** {approval}"
    return f"{ident}.md", f"# {ident}: {head}\n\n{labels}\n\n본문\n"


def 폴더(*items: tuple[str, str]) -> dict[str, str]:
    return dict(items)


SLUG = "coderabbit-inline-size"


def test_대기열_항목의_머리_줄을_식별자로_꺼낸다() -> None:
    files = 폴더(
        항목("0238", "남은 워크트리 | 여섯", "사람 몫: 정리", "2026-10-19 11회차"),
        항목(SLUG, "인라인 크기", "`a.md`", "2026-11-07 5회차"),
    )
    files["README.md"] = "# 대기열 규칙\n"
    assert queue_whats(files) == {"238": "남은 워크트리 | 여섯", SLUG: "인라인 크기"}


def test_첫_줄이_항목_꼴이_아닌_파일은_머리_줄을_꺼내지_않는다() -> None:
    assert queue_whats({"0001.md": "첫 줄이 다르다\n", "0002.md": "# 0003: 이름이 다르다\n"}) == {}


def test_훅_표는_최근_14일과_앞_14일을_견주고_조용한_훅을_가른다() -> None:
    last = date(2026, 10, 19)
    firings = [
        Firing("hook_a.py", NOTICE, last, ""),
        Firing("hook_a.py", NOTICE, last - timedelta(days=20), ""),
        Firing("hook_a.py", NOTICE, last - timedelta(days=21), ""),
        Firing("hook_b.py", BLOCK, last - timedelta(days=1), "이유"),
    ]
    hooks = ["hook_a.py", "hook_b.py", "hook_old.py", "hook_new.py"]
    introduced = {"hook_old.py": date(2026, 9, 1), "hook_new.py": date(2026, 10, 10)}
    rows = hook_rows(firings, hooks, introduced, last, earliest=date(2026, 9, 1))
    assert HookRow("알림", "hook_a.py", 1, 2, "유지", 3, last) in rows
    assert HookRow("막음", "hook_b.py", 1, 0, "유지", 1, last - timedelta(days=1)) in rows
    assert HookRow("조용함", "hook_old.py", 0, 0, "검토", 0, None) in rows
    assert HookRow("조용함", "hook_new.py", 0, 0, "아직 이르다", 0, None) in rows


def test_훅_표는_발동한_훅을_셋으로_자르지_않고_모두_적는다() -> None:
    # 첫 판은 알림·막음마다 셋만 적어 훅 보고의 나머지 훅이 빠졌다(일지 2026-10-20-28)
    last = date(2026, 10, 19)
    firings = [Firing(f"hook_{i}.py", NOTICE, last, "") for i in range(5)]
    hooks = [f"hook_{i}.py" for i in range(5)]
    rows = hook_rows(firings, hooks, {}, last, earliest=date(2026, 9, 1))
    assert [r.hook for r in rows] == hooks


def test_등록되지_않은_훅의_발동은_유지가_아니라_등록_안_됨으로_판정한다() -> None:
    # 프로브가 기록에 남긴 훅이 settings에도 tools/에도 없는데 "유지"로 보였다
    last = date(2026, 10, 19)
    firings = [Firing("hook_absent.py", BLOCK, last - timedelta(days=15), "")]
    [row] = hook_rows(firings, [], {}, last, earliest=date(2026, 9, 1))
    assert (row.recent, row.previous, row.verdict) == (0, 1, "등록 안 됨")


def test_기록이_창의_첫날보다_늦으면_조용한_훅을_검토로_내지_않는다() -> None:
    last = date(2026, 10, 19)
    rows = hook_rows(
        [], ["hook_old.py"], {"hook_old.py": date(2026, 9, 1)}, last, date(2026, 10, 1)
    )
    assert rows == [HookRow("조용함", "hook_old.py", 0, 0, "아직 이르다", 0, None)]


def test_아직_이르다_판정이_있는_날에만_그_까닭을_한_줄로_푼다() -> None:
    # 옛 낱말 "판단 이름"은 처음 보는 사람이 "이름(name)"으로 읽었다(설계의 문제 2)
    early = [HookRow("조용함", "hook_new.py", 0, 0, "아직 이르다", 0, None)]
    kept_rows = [HookRow("알림", "hook_a.py", 1, 2, "유지", 1, date(2026, 10, 19))]
    [line] = hook_legend(early)
    assert line.startswith("- 판정 `아직 이르다`는 그 훅을 창(28일) 안에서 들였거나")
    assert hook_legend(kept_rows) == []


def 티켓(n: int, criteria: int, handoffs: int = 0) -> TicketRow:
    return TicketRow(
        n,
        f"0{n}-t",
        found=True,
        criteria=criteria,
        chars=criteria * 100,
        cost=float(n),
        active_h=1.0,
        sessions=1,
        handoffs=handoffs,
    )


@pytest.mark.parametrize(
    ("branch", "harness"),
    [("chore/x", "x"), ("hotfix/x", "x"), ("hotfix/12-a.b", "12-a.b"), ("fix/x", None)],
)
def test_티켓_PR_의_브랜치는_chore_와_hotfix_를_harness_티켓으로_읽는다(
    branch: str, harness: str | None
) -> None:
    """PR 봇 첫 회차의 Minor. 핫픽스 티켓도 `.scratch/harness/issues/` 에 있어 집계에서 빠지면 안
    된다."""
    m = TICKET_BRANCH.match(branch)
    assert (m.group("harness") if m else None) == harness


def test_티켓은_수락_조건_수로_세_무리로_나눈다() -> None:
    rows = [티켓(n, c) for n, c in enumerate([3, 9, 5, 12, 7, 20], start=1)]
    groups = size_groups(rows)
    assert [(name, [r.criteria for r in g]) for name, g in groups] == [
        ("작음", [3, 5]),
        ("중간", [7, 9]),
        ("큼", [12, 20]),
    ]


def test_티켓_파일을_찾지_못한_PR은_무리에_넣지_않는다() -> None:
    rows = [
        티켓(1, 3),
        TicketRow(
            2,
            "02-x",
            found=False,
            criteria=0,
            chars=0,
            cost=0.0,
            active_h=0.0,
            sessions=0,
            handoffs=0,
        ),
    ]
    assert [len(g) for _, g in size_groups(rows)] == [1]


def test_티켓_창은_인계_훅이_들어온_날부터이고_28일을_넘지_않는다() -> None:
    # 인계가 일어날 수 없던 날의 티켓이 분모에 들면 인계 몫이 낮게 보인다
    day = date(2026, 10, 19)
    assert ticket_start(day, date(2026, 10, 16)) == date(2026, 10, 16)
    assert ticket_start(day, date(2026, 9, 1)) == date(2026, 9, 22)
    assert ticket_start(day, None) == date(2026, 9, 22)


def test_인계가_난_티켓을_인계가_많은_차례로_꺼낸다() -> None:
    rows = [티켓(1, 3), 티켓(2, 9, handoffs=1), 티켓(3, 12, handoffs=2), 티켓(4, 5, handoffs=1)]
    assert [r.number for r in handoff_tickets(rows)] == [3, 2, 4]


def test_티켓마다_수락_조건과_비용과_인계를_수락_조건_차례로_한_행에_적는다() -> None:
    # 수락 조건 수와 인계가 한 표에 있어야 더 쪼갤 문턱을 읽을 수 있다
    lost = TicketRow(
        3,
        "03-x",
        found=False,
        criteria=0,
        chars=0,
        cost=0.0,
        active_h=0.0,
        sessions=0,
        handoffs=0,
    )
    rows = [티켓(2, 9, handoffs=1), 티켓(1, 3), lost]
    assert ticket_cells(rows) == [
        ("#1", "{{name:1}}", "3", "300", "1", "1.0h", "1", "0"),
        ("#2", "{{name:2}}", "9", "900", "2", "1.0h", "1", "1"),
    ]


def 작업(n: int, kind: str, cost: float, after: float = 0.5) -> Work:
    return Work(n, kind, cost, active_h=1.0, lead_h=2.0, sessions=n, handoffs=0, after=after)


def test_작업_종류마다_비용_활동_병합까지_세션_PR_뒤_몫의_중앙값을_적는다() -> None:
    works = [작업(1, "chore", 10.0), 작업(2, "chore", 30.0, after=0.1), 작업(3, "feat", 50.0)]
    assert kind_rows(works) == [
        ("chore", "2", "20", "1.0h", "2.0h", "1.5", "30%"),
        ("feat", "1", "50", "1.0h", "2.0h", "3", "50%"),
    ]


def test_서브에이전트_유형마다_횟수_비용_실행_합계와_1회_비용과_시간을_비용_차례로_적는다() -> None:
    by_type = {
        "bug-perf-review": [(60.0, 1.0), (180.0, 3.0)],
        "general-purpose": [(600.0, 10.0)],
    }
    assert agent_rows(by_type) == [
        ("general-purpose", "1", "10", "10", "10", "10.0분"),
        ("bug-perf-review", "2", "4", "2", "4", "2.0분"),
    ]


def test_비용_구성은_누가_썼나_모델_노력마다_비용이_큰_차례이고_주간_한도의_몫을_적는다() -> None:
    p = Period([date(2026, 10, 19)])
    calls = [
        호출("2026-10-19T01:00:00Z", effort="medium"),
        호출("2026-10-19T01:01:00Z", effort="xhigh", output=3_000),
        호출("2026-10-19T01:02:00Z", agent="a1", effort="xhigh"),
    ]
    for c in calls:
        p.add(c, {}, {})
    assert [r[:4] for r in cost_rows(p, None)] == [
        ("세션", "opus-5-5", "xhigh", "1"),
        ("세션", "opus-5-5", "medium", "1"),
        ("서브에이전트", "opus-5-5", "xhigh", "1"),
    ]
    assert cost_rows(p, None)[0][5:] == (UNCOLLECTED, "60.0%")
    top = p.models[("메인 세션", "opus-5-5", "xhigh")].cost
    assert cost_rows(p, top / 2)[0][5] == "2.0"


def test_비용_구성은_다섯_조합_밖을_한_행으로_합친다() -> None:
    p = Period([date(2026, 10, 19)])
    for i, effort in enumerate(("low", "medium", "high", "xhigh", "max", "none", "x")):
        p.add(호출(f"2026-10-19T01:0{i}:00Z", effort=effort, output=1_000 * (i + 1)), {}, {})
    rows = cost_rows(p, None)
    assert len(rows) == 6
    assert rows[-1][:4] == ("그 밖의 2개 조합", "", "", "2")


def test_시작_컨텍스트는_구성을_아는_세션의_중앙값이고_실린_세션은_값이_0보다_큰_세션이다() -> None:
    # 중앙값은 토큰 일간 보고서 9절처럼 없는 출처를 0으로 세고, 실린 세션 칸은 0인 세션을 세지
    # 않는다
    def 시작(sid: str, context: int, parts: StartParts, *, human: bool = True) -> Start:
        return Start(sid, context, parts, human=human)

    starts = [
        시작("a", 90_000, StartParts({"프로젝트·내장": 9_000, "slack": 3_000}, 100, 200, 10)),
        시작("b", 100_000, StartParts({"프로젝트·내장": 11_000}, 0, 200, 0)),
        시작("c", 1, StartParts({"x": 1}, 1, 1, 1), human=False),
        Start("d", 5, None, human=True),
    ]
    assert start_rows(starts) == [
        ("첫 호출 컨텍스트", "95,000토큰", "2/2"),
        ("스킬 목록 합", "11,500자", "2/2"),
        ("스킬 목록 · 프로젝트·내장", "10,000자", "2/2"),
        ("스킬 목록 · slack", "1,500자", "1/2"),
        ("지침 파일", "200자", "2/2"),
        ("지연 도구 목록", "50자", "1/2"),
        ("그 밖의 첨부", "5자", "1/2"),
    ]


def 하루_기간() -> Period:
    p = Period([date(2026, 11, 2)])
    p.add(호출("2026-11-02T01:00:00Z"), {}, {})
    return p


def 압축_줄과_헤드리스_줄(p: Period) -> tuple[str, str]:
    lines = summary_piece(p).lines
    compactions = next(line for line in lines if "대화 압축" in line)
    headless = next(line for line in lines if "사람이 열지 않은 세션" in line)
    return compactions, headless


def test_요약은_자동_압축도_사람이_열지_않은_세션도_없는_날에_중앙값_없이_나온다() -> None:
    # 2026-11-02 수집이 빈 목록의 중앙값에서 멈췄다(harness 티켓 039)
    p = 하루_기간()
    assert not p.compactions
    assert not p.starts
    compactions, headless = 압축_줄과_헤드리스_줄(p)
    assert compactions.endswith("대화 압축 자동 0회 · 수동 0회.")
    assert headless.startswith("- 사람이 열지 않은 세션 0개. 2만 자를 넘는 도구 결과")


def test_요약은_직전_컨텍스트를_모르는_자동_압축만_있으면_압축_중앙값만_뺀다() -> None:
    # 압축 쪽 목록만 빈다(대기열 553이 10-31에 본 갈래)
    p = 하루_기간()
    p.compactions.append(Compaction("c1", "2026-11-02T01:00:00Z", "auto", None))
    p.starts.append(Start("h1", 50_000, None, human=False))
    compactions, headless = 압축_줄과_헤드리스_줄(p)
    assert compactions.endswith("대화 압축 자동 1회 · 수동 0회.")
    assert "사람이 열지 않은 세션 1개 · 첫 호출의 중앙값 50K 토큰." in headless


def test_요약은_사람이_열지_않은_세션이_없으면_첫_호출_중앙값만_뺀다() -> None:
    p = 하루_기간()
    p.compactions.append(Compaction("c1", "2026-11-02T01:00:00Z", "auto", None))
    p.compactions.append(Compaction("c2", "2026-11-02T02:00:00Z", "auto", 300_000))
    compactions, headless = 압축_줄과_헤드리스_줄(p)
    assert compactions.endswith("자동 2회 · 수동 0회 (압축 직전 대화의 중앙값 300K 토큰).")
    assert headless.startswith("- 사람이 열지 않은 세션 0개. 2만 자를 넘는 도구 결과")


def test_상위_세션은_서브에이전트를_합친_비용이_큰_차례다() -> None:
    p = Period([date(2026, 10, 19)])
    calls = [
        호출("2026-10-19T01:00:00Z", "session-a1"),
        호출("2026-10-19T01:01:00Z", "session-a1", agent="a1"),
        호출("2026-10-19T01:02:00Z", "s2", output=3_000),
    ]
    for c in calls:
        p.add(c, {}, {})
    big = calls[2].cost()
    assert big is not None
    first, second = session_rows(p, None)
    # 세션 번호와 기록 폴더는 사람이 알아볼 수 없어 작업 이름의 자리 표시자로 적는다
    assert first == ("{{work:chore/x}}", f"{big:,.0f}", UNCOLLECTED, "0K", "1")
    assert (second[0], second[4]) == ("{{work:chore/x}}", "2")


def test_브랜치별_비용은_세션_인계_PR을_열기_전에_쓴_몫을_함께_적는다() -> None:
    opened = datetime(2026, 10, 19, 2, tzinfo=UTC)
    pr_at = {"chore/a": opened}
    p = Period([date(2026, 10, 19)])
    calls = [
        호출("2026-10-19T01:00:00Z", "s1", branch="chore/a"),
        호출("2026-10-19T03:00:00Z", "s2", branch="chore/a"),
        호출("2026-10-19T03:00:00Z", "s3", branch=None),
    ]
    for c in calls:
        p.add(c, {}, pr_at)
    cost = calls[0].cost()
    assert cost is not None
    first, second = branch_rows(p, {"s2": True}, pr_at, None)
    assert first == (
        "{{work:chore/a}}",
        f"{cost * 2:,.0f}",
        UNCOLLECTED,
        "66.7%",
        "2",
        "1",
        "50.0%",
    )
    assert (second[0], second[6]) == ("(모름)", "PR 연 시각 모름")


def test_읽은_파일의_보이는_경로는_대소문자를_살린다() -> None:
    # 세션을 건너 가르는 열쇠는 소문자라 `SKILL.md`가 `skill.md`로 보였다
    path = "C:\\project\\agent\\.claude\\worktrees\\x\\.claude\\skills\\next-session\\SKILL.md"
    key = ".claude/skills/next-session/skill.md"
    assert shown_path(path, key) == ".claude/skills/next-session/SKILL.md"
    assert shown_path("C:/다른/곳.md", "엉뚱한/열쇠.md") == "엉뚱한/열쇠.md"


def PR(branch: str, created: datetime, merged: datetime) -> GhPr:
    return GhPr(1, "제목", branch, created, merged)


def test_워크트리의_PR은_열림_병합_없음이고_PR을_읽지_못했으면_모름이다() -> None:
    merged = {"chore/a"}
    opened = {"chore/b": 296}
    assert worktree_pr("chore/b", merged, opened) == ("열림", 296)
    assert worktree_pr("chore/a", merged, opened) == ("병합", None)
    assert worktree_pr("chore/c", merged, opened) == ("없음", None)
    assert worktree_pr("chore/c", None, opened) == ("모름", None)
    assert worktree_pr("chore/c", merged, None) == ("모름", None)
    assert worktree_pr("chore/a", merged, None) == ("병합", None)
    assert worktree_pr(None, None, None) == ("없음", None)


def test_병합_PR을_읽지_못하면_그것에_기대는_지표_셋을_빈_열로_바꾼다() -> None:
    full = (1.0,) * 8
    keys = ("cost", "per_pr", "avg", "per_hour", "prs")
    metrics = tuple(Metric(k, k, "int", full, None) for k in keys)
    assert [m.series for m in without_merged(metrics)] == [full, (), full, (), ()]


def test_값을_남길_이름표는_상위_몫과_지난_제안이_고른_열쇠의_이름표다() -> None:
    # 값이 줄어 순위에서 빠져도 제안의 확인할 수치는 남아야 효과 확인됨에 닿는다
    ranked = ["Bash: git commit", "Bash: uv run pytest", "Read", "Bash: gh"]
    wanted = frozenset({"cmd:Bash: gh:median_s", "read:Read:chars"})
    assert kept(ranked, 2, wanted, "cmd") == ["Bash: git commit", "Bash: uv run pytest", "Bash: gh"]


def test_절마다_모은_것을_하나로_합친다() -> None:
    a = Collected()
    a.value("x", "엑스", 1.0, "회")
    a.value("없음", "값 없음", None, "회")
    a.refs.add(1)
    b = Collected()
    b.branches["chore/x"] = "제목"
    b.refs.add(2)
    got = merged_got([a, b])
    assert got.values == {"x": Value("엑스", 1.0, "회")}
    assert (got.refs, got.branches) == ({1, 2}, {"chore/x": "제목"})
    # 새것에 합치고 넘겨받은 것은 바꾸지 않는다
    assert (a.refs, b.refs, a.branches) == ({1}, {2}, {})


def test_조각이_모은_것을_더하면_자기만_채우고_더한_조각은_그대로다() -> None:
    mine = Collected()
    mine.value("x", "엑스", 1.0, "회")
    piece = Collected()
    piece.value("y", "와이", 2.0, "개")
    piece.refs.add(7)
    row = QueueRow("3", 2, human=False, what="무엇")
    piece.queue["3"] = row
    mine.add(piece)
    assert list(mine.values) == ["x", "y"]
    assert (mine.refs, mine.queue) == ({7}, {"3": row})
    assert (list(piece.values), piece.refs) == (["y"], {7})


def test_걸린_시간은_10분_30초를_넘은_것을_합계에서_빼고_따로_센다() -> None:
    t = timing([1.0, 2.0, 3.0, 700.0])
    # 상위 10% 경계는 자료 안에서 잇는 분위수(inclusive)라 가장 큰 값을 넘지 않는다
    assert t == Timing(count=3, total_s=6.0, median_s=2.0, p90_s=2.8, over=1)
    assert timing([900.0]) is None


def test_명령_표의_행은_합계에서_뺀_호출_수를_칸으로_적고_셸_명령_전체_행이_먼저다() -> None:
    # 옛 task_stats는 셸 명령 전체의 횟수·실행 시간 줄과 이름표마다 넘은 수의 칸을 적었다
    shells = {"Bash: git status": [1.0, 3.0], "Bash: uv pytest": [100.0, 700.0]}
    rows, _ = command_rows(shells, {}, frozenset())
    assert rows[0] == ("셸 명령 전체", "3", "2", "3.0", "81", "1")
    assert rows[1] == ("Bash: uv pytest", "1", "2", "100.0", "100", "1")
    assert rows[2] == ("Bash: git status", "2", "0", "2.0", "3", "0")


def test_한계를_넘은_호출은_호출이_모두_넘은_이름표까지_센다() -> None:
    # `timing`이 None인 이름표(호출이 모두 한계를 넘었다)도 빠지지 않는다
    assert over_cap([[1.0, 700.0], [900.0, 800.0], []]) == 3


def test_대기열_5회차_이상_항목과_같은_대상_파일_묶음은_목록이_아니라_표로_적는다() -> None:
    # 숫자는 문장으로 나열하지 않고 표에 넣는다(작성 규칙 1). 항목 수가 늘어도 목록은 한 줄이다.
    # 243(4회차)은 문턱이 다섯이라 표에서 빠진다(ADR 0036 이력 2026-11-06)
    files = 폴더(
        항목("0238", "남은 워크트리", "사람 몫: 정리", "2026-10-19 11회차"),
        항목("0240", "규칙 넷", "`CLAUDE.md`", "2026-10-19 5회차"),
        항목("0241", "규칙 다섯", "`CLAUDE.md`", "2026-10-19 6회차"),
        항목("0242", "규칙 하나", "`CLAUDE.md`", "2026-10-19 2회차"),
        항목("0243", "규칙 여섯", "`x.md`", "2026-10-19 4회차"),
        항목(SLUG, "인라인 크기", "`CLAUDE.md`", "2026-10-19 6회차"),
    )
    part = queue_part(date(2026, 10, 19), files, "원본", "10-20 09:00 기준")
    summary = "- 열린 항목 6개 · 기한 지난 항목 0개 · 사람 몫 1개(직접 하실 일 참고)"
    assert part.section.lines == (summary,)
    ripe, shared = part.section.tables
    assert (ripe.key, ripe.report, ripe.period) == (
        "environment.queue",
        "environment",
        "10-20 09:00 기준",
    )
    # 회차가 같으면 숫자 항목이 먼저, 그다음 슬러그다
    assert ripe.rows == (
        ("대기열 241", "6회차", "{{qname:241}}", "{{qcontent:241}}"),
        (f"대기열 {SLUG}", "6회차", f"{{{{qname:{SLUG}}}}}", f"{{{{qcontent:{SLUG}}}}}"),
        ("대기열 240", "5회차", "{{qname:240}}", "{{qcontent:240}}"),
    )
    assert shared.key == "environment.queue_files"
    assert shared.head[1] == "대상인 항목(개)"
    assert shared.rows == (("CLAUDE.md", "4", f"240, 241, 242, {SLUG}", "0", "-"),)
    assert sorted(part.got.queue) == ["238", "240", "241", SLUG]
    assert part.got.queue[SLUG] == QueueRow(SLUG, 6, human=False, what="인라인 크기")
    assert part.got.queue["238"] == QueueRow("238", 11, human=True, what="남은 워크트리")
    assert part.got.values["queue:open"] == Value("대기열 열린 항목", 6, "개")
    assert part.got.values["queue:ripe"] == Value("대기열 5회 이상 항목", 3, "개")
    assert part.got.values["queue:expired"] == Value("대기열 기한 지난 항목", 0, "개")


def test_대기열은_닫힌_항목과_README를_세지_않고_기한_지난_항목을_센다() -> None:
    files = 폴더(
        항목("0001", "닫힌 일", "`a.md`", "2026-10-01 9회차", "닫힘 (반영)"),
        항목("0002", "만료한 일", "`a.md`", "2026-10-01 1회차", "만료 2026-10-20 (ADR 0036)"),
        항목("0003", "오래된 열린 일", "`a.md`", "자체 승인 2026-10-01, 1회차"),
        항목("0004", "최근 열린 일", "`a.md`", "자체 승인 2026-10-30, 1회차"),
    )
    files["README.md"] = "# 규칙\n"
    part = queue_part(date(2026, 11, 7), files, "원본", "11-08 09:00 기준")
    assert part.section.lines == (
        "- 열린 항목 2개 · 기한 지난 항목 1개 · 사람 몫 0개(직접 하실 일 참고)",
    )


def test_못_보는_것_읽지_못한_항목_파일과_회차_파일은_세지도_알리지도_않는다() -> None:
    files = 폴더(항목("0001", "온전한 일", "`a.md`", "2026-11-06 1회차"))
    files["0002.md"] = "# 0002: 라벨 줄이 없다\n\n본문\n"
    files["0001.2026-11-06-0900-loose.md"] = "- 하나\n- 둘\n- 셋\n- 넷\n덧붙인 말\n"
    part = queue_part(date(2026, 11, 7), files, "원본", "스냅샷")
    assert part.got.values["queue:ripe"].value == 0
    assert part.section.lines == (
        "- 열린 항목 1개 · 기한 지난 항목 0개 · 사람 몫 0개(직접 하실 일 참고)",
    )


def test_대기열_기한은_보고하는_날의_다음_날에서_14일_앞이다() -> None:
    # 보고하는 날 11-07이면 경계는 10-25이고, 그 날 승인한 항목은 아직 기한 안이다
    files = 폴더(
        항목("0001", "경계 앞날", "`a.md`", "자체 승인 2026-10-24, 1회차"),
        항목("0002", "경계날", "`a.md`", "자체 승인 2026-10-25, 1회차"),
    )
    part = queue_part(date(2026, 11, 7), files, "원본", "스냅샷")
    assert part.got.values["queue:expired"].value == 1


def test_대상_파일_표는_괄호_안의_인용을_대상과_더해_항목_셋이면_넣는다() -> None:
    # `queue_open_rows`는 인용 경로를 늘 찍고 "대상이면 위의 수에 더한다"고 적는데, 첫 판은 인용을
    # 버렸다
    files = 폴더(
        항목("0001", "가", "`a.md`", "2026-10-19 1회차"),
        항목("0002", "나", "`a.md`", "2026-10-19 1회차"),
        항목("0003", "다", "`b.md`(근거 `a.md`)", "2026-10-19 1회차"),
        항목("0004", "라", "`c.md`(근거 `r.md`)", "2026-10-19 1회차"),
        항목("0005", "마", "`c.md`(근거 `r.md`)", "2026-10-19 1회차"),
        항목("0006", "바", "`d.md`(근거 `r.md`)", "2026-10-19 1회차"),
    )
    [table] = queue_part(date(2026, 10, 19), files, "원본", "10-20 09:00 기준").section.tables
    assert table.rows == (
        ("a.md", "2", "1, 2", "1", "3"),
        ("r.md", "0", "-", "3", "4, 5, 6"),
    )


def test_대상_파일_표는_항목_둘이_든_파일과_디렉터리_대상을_넣지_않는다() -> None:
    # `queue_open_rows`의 묶음 보고처럼 파일 하나에 열린 항목이 셋 이상일 때만 묶음이다
    files = 폴더(
        항목("0001", "가", "`a.md` · `.claude/rules/`", "2026-10-19 1회차"),
        항목("0002", "나", "`a.md` · `.claude/rules/`", "2026-10-19 1회차"),
        항목("0003", "다", "`.claude/rules/`", "2026-10-19 1회차"),
    )
    part = queue_part(date(2026, 10, 19), files, "원본", "10-20 09:00 기준")
    assert part.section.tables == ()


def _git(cwd: Path, *args: str) -> None:
    subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, timeout=30)


def _commit_as_origin_main(repo: Path, files: dict[str, str], where: str) -> None:
    """임시 저장소의 `where` 폴더에 파일을 커밋하고 그 커밋을 `origin/main` ref로 둔다."""
    _git(repo, "init", "-q")
    folder = repo / where
    folder.mkdir(parents=True)
    for name, text in files.items():
        (folder / name).write_text(text, encoding="utf-8", newline="\n")
    _git(repo, "add", "-A")
    _git(repo, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "q")
    _git(repo, "update-ref", "refs/remotes/origin/main", "HEAD")


def test_main_queue는_작업_폴더가_아니라_root의_origin_main_폴더를_읽는다(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    repo = tmp_path / "repo"
    repo.mkdir()
    other = tmp_path / "other"
    other.mkdir()
    files = 폴더(
        항목("0238", "남은 워크트리", "사람 몫: 정리", "2026-10-19 11회차"),
        항목(SLUG, "인라인 크기", "`CLAUDE.md`", "2026-11-07 5회차"),
    )
    files["README.md"] = "# 규칙\n"
    _commit_as_origin_main(repo, files, ".scratch/retro-queue")
    # 커밋하지 않은 항목은 origin/main에 없으므로 읽지 않는다
    (repo / ".scratch" / "retro-queue" / "0999.md").write_text("# 0999: 미커밋\n", encoding="utf-8")
    monkeypatch.chdir(other)  # 저장소가 아닌 자리에서도 `--root`의 저장소를 읽는다
    got = main_queue(repo)
    assert got is not None
    assert sorted(got) == ["0238.md", f"{SLUG}.md"]
    assert Path.cwd().resolve() == other.resolve()  # 읽고 나면 작업 폴더를 되돌린다
    part = queue_section(date(2026, 11, 7), got, "스냅샷")
    assert part.got.queue["238"].human
    assert part.got.queue[SLUG].rounds == 5


def test_main_queue는_origin_main이_없거나_폴더가_없으면_None이고_옛_파일로_돌아가지_않는다(
    tmp_path: Path,
) -> None:
    empty = tmp_path / "empty"
    empty.mkdir()
    _git(empty, "init", "-q")
    assert main_queue(empty) is None  # origin/main이 없다
    old = tmp_path / "old"
    old.mkdir()
    table = "| # | 무엇 | 어디로 | 승인 |\n|---|---|---|---|\n| 1 | 일 | `a.md` | 1회차 |\n"
    _commit_as_origin_main(old, {"retro-queue.md": table}, ".scratch")
    assert main_queue(old) is None  # 이행 전 커밋은 폴더가 없다


def _journal_repo(tmp_path: Path, files: dict[str, str]) -> Path:
    """일지 `files`를 커밋 하나로 `origin/main`에 둔 임시 저장소."""
    repo = tmp_path / "repo"
    repo.mkdir()
    _commit_as_origin_main(repo, files, "docs/journal")
    return repo


def _commit_journals(repo: Path, files: dict[str, str]) -> None:
    """임시 저장소에 일지를 커밋 하나로 더하고 그 커밋을 `origin/main` ref로 둔다. 저장소는 이미
    있고, 앞선 커밋 위에 쌓는다."""
    for name, text in files.items():
        (repo / "docs" / "journal" / name).write_text(text, encoding="utf-8", newline="\n")
    _git(repo, "add", "-A")
    _git(repo, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "j")
    _git(repo, "update-ref", "refs/remotes/origin/main", "HEAD")


def test_latest_journal은_늦게_더한_일지_가운데_다음을_든_첫_일지를_쓴다(tmp_path: Path) -> None:
    repo = _journal_repo(tmp_path, {"2026-11-06-1000-early.md": "# a\n\n## 다음\n- 먼저\n"})
    _commit_journals(repo, {"2026-11-06-1100-late.md": "# b\n\n## 다음\n- 나중\n"})
    path, section = latest_journal(repo)
    assert path == "docs/journal/2026-11-06-1100-late.md"
    assert section == "- 나중"
    # 가장 늦게 더한 일지에 `## 다음`이 없으면 그 앞의 일지다
    _commit_journals(repo, {"2026-11-06-1200-none.md": "# c\n\n## 한 일\n- 없다\n"})
    path, section = latest_journal(repo)
    assert path == "docs/journal/2026-11-06-1100-late.md"
    assert section == "- 나중"


def test_latest_journal은_이름순이_아니라_더한_차례로_골라_전환일의_옛_이름보다_늦은_새_이름을_쓴다(
    tmp_path: Path,
) -> None:
    """`-12-`는 이름순에서 `-0930-`보다 뒤다. 늦게 더한 커밋의 새 이름 일지가 걸려야 한다."""
    repo = _journal_repo(tmp_path, {"2026-11-06-12-old.md": "# a\n\n## 다음\n- 옛 이름\n"})
    _commit_journals(repo, {"2026-11-06-0930-new.md": "# b\n\n## 다음\n- 새 이름\n"})
    path, section = latest_journal(repo)
    assert path == "docs/journal/2026-11-06-0930-new.md"
    assert section == "- 새 이름"


def test_latest_journal은_한_커밋이_여럿을_더했으면_이름이_늦은_것부터_본다(tmp_path: Path) -> None:
    repo = _journal_repo(
        tmp_path,
        {
            "2026-11-06-1000-a.md": "# a\n\n## 다음\n- a\n",
            "2026-11-06-1300-b.md": "# b\n\n## 다음\n- b\n",
            "2026-11-06-1100-c.md": "# c\n\n## 다음\n- c\n",
        },
    )
    assert latest_journal(repo)[0] == "docs/journal/2026-11-06-1300-b.md"


def test_latest_journal은_다음을_든_일지가_없으면_빈_글_둘이다(tmp_path: Path) -> None:
    repo = _journal_repo(tmp_path, {"2026-11-06-1000-a.md": "# a\n\n## 한 일\n- x\n"})
    assert latest_journal(repo) == ("", "")


def test_대기열을_읽지_못하면_절은_수집_안_됨_한_줄이다() -> None:
    part = queue_section(date(2026, 11, 7), None, "스냅샷")
    assert part.section.tables == ()
    assert part.section.lines == (f"- 대기열 {UNCOLLECTED}(git 실패)",)
    assert part.got.queue == {}


def 기록(at: str, *content: dict[str, Json]) -> dict[str, Json]:
    items: list[Json] = list(content)
    return {"timestamp": at, "message": {"content": items}}


def test_도구_호출과_그_결과의_시각_차가_걸린_시간이고_백그라운드는_세지_않는다() -> None:
    records = [
        기록(
            "2026-10-19T01:00:00Z",
            {"type": "tool_use", "id": "a", "name": "Bash", "input": {"command": "git status"}},
            {
                "type": "tool_use",
                "id": "b",
                "name": "Bash",
                "input": {"command": "uv run pytest", "run_in_background": True},
            },
        ),
        기록("2026-10-19T01:00:04Z", {"type": "tool_result", "tool_use_id": "a"}),
        기록("2026-10-19T01:00:05Z", {"type": "tool_result", "tool_use_id": "b"}),
        기록("2026-10-19T01:01:00Z", {"type": "tool_use", "id": "c", "name": "Edit", "input": {}}),
        기록("2026-10-19T01:01:09Z", {"type": "tool_result", "tool_use_id": "c"}),
    ]
    found = tool_timings(records, lambda at: True)
    assert found == [("Bash: git status", 4.0), ("Edit", 9.0)]


def test_작업의_비용과_활동과_PR_뒤_몫을_브랜치_호출로_센다() -> None:
    calls = [
        호출("2026-10-19T01:00:00Z", "s1"),
        호출("2026-10-19T01:03:00Z", "s1"),
        호출("2026-10-19T03:00:00Z", "s2"),
    ]
    opened = datetime(2026, 10, 19, 2, tzinfo=UTC)
    merged = datetime(2026, 10, 19, 4, tzinfo=UTC)
    w = work_of(301, "fix: 제목", calls, opened, merged, {"s2": True})
    assert (w.number, w.kind, w.sessions, w.handoffs) == (301, "fix", 2, 1)
    assert w.active_h == 5 / 60
    assert w.lead_h == 3.0
    assert w.after == pytest.approx(1 / 3)


def test_워크트리_목록에서_주_체크아웃을_빼고_경로와_브랜치를_읽는다() -> None:
    text = (
        "worktree C:/project/agent\nHEAD 1\nbranch refs/heads/main\n\n"
        "worktree C:/project/agent/.claude/worktrees/a\nHEAD 2\nbranch refs/heads/chore/a\n\n"
        "worktree C:/project/agent/.claude/worktrees/b\nHEAD 3\ndetached\n\n"
    )
    assert worktree_entries(text) == [
        ("C:/project/agent/.claude/worktrees/a", "chore/a"),
        ("C:/project/agent/.claude/worktrees/b", None),
    ]


def test_훅이_하는_일은_독스트링_첫_문단에서_계기를_뗀_첫_문장이다() -> None:
    src = (
        '"""PreToolUse 훅(Bash). 큰 heredoc 을 막고\nWrite 도구로 안내한다. 둘째 문장.\n\n더."""\n'
    )
    assert duty_of(src) == "큰 heredoc 을 막고 Write 도구로 안내한다."
    assert duty_of('"""SessionStart 훅. 짧다."""\n') == "짧다."
    assert duty_of("x = (\n") == "(수집 안 됨)"


def test_마지막_기록은_한_시간_안이면_분으로_적고_음수는_0으로_적는다() -> None:
    assert ago_text(30 * 60) == "30분 전"
    assert ago_text(-5) == "0분 전"
    assert ago_text(5 * 3600 + 10) == "5시간 전"


def test_일지의_다음_절만_꺼낸다() -> None:
    text = "# 일지\n\n## 한 일\n- a\n\n## 다음\n- 재개를 기다린다\n- tidy\n"
    assert journal_next(text) == "- 재개를 기다린다\n- tidy"
    assert journal_next("# 다음이 없다\n") == ""


def test_병합_PR을_읽지_못하면_그것에_기대는_표와_줄을_걷고_수집_안_됨을_적는다() -> None:
    table = Table("work.days", "work", "질문?", "기간", "개", ("병합 PR",), "r", (("0",),))
    s = Section(3, "병렬 세션", "environment", (table,), ("- 병합 PR 0개",), "출처")
    got = merged_unknown(s, kept=("- 지금의 부하: 워크트리 3개",))
    lines = (f"- 병합 PR {UNCOLLECTED}(gh 실패)", "- 지금의 부하: 워크트리 3개")
    assert got == Section(3, "병렬 세션", "environment", (), lines, "출처")


def test_PR_목록의_두_호출은_같은_한도를_준다(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # gh pr list 의 기본 한도(30)로 잘리면 열린 PR 이 있는 워크트리가 "PR 없음"으로 적힌다
    seen: list[list[str]] = []

    def 빈_목록(args: list[str], **kwargs: object) -> subprocess.CompletedProcess[str]:
        seen.append(args)
        return subprocess.CompletedProcess(args, 0, "[]", "")

    monkeypatch.setattr(subprocess, "run", 빈_목록)
    open_prs(tmp_path)
    merged_prs(date(2026, 10, 19), tmp_path)
    limits = [a[a.index("--limit") + 1] if "--limit" in a else None for a in seen]
    assert limits == [str(PR_LIMIT), str(PR_LIMIT)]


def test_기간_없는_병합_PR_목록은_창보다_오래전에_병합한_PR도_받는다(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # 티켓 창(28일)으로만 받으면 그보다 오래전에 병합한 PR의 워크트리가 남은 수에서 빠진다
    # (PR #440 봇)
    seen: list[list[str]] = []
    old = (
        '[{"number": 1, "title": "t", "headRefName": "chore/old",'
        ' "createdAt": "2026-08-01T00:00:00Z", "mergedAt": "2026-08-02T00:00:00Z"}]'
    )

    def 오래된_PR(args: list[str], **kwargs: object) -> subprocess.CompletedProcess[str]:
        seen.append(args)
        return subprocess.CompletedProcess(args, 0, old, "")

    monkeypatch.setattr(subprocess, "run", 오래된_PR)
    got = merged_prs(None, tmp_path)
    merged_prs(date(2026, 10, 19), tmp_path)
    assert [p.branch for p in got or []] == ["chore/old"]
    assert "--search" not in seen[0]
    assert seen[1][seen[1].index("--search") + 1] == "merged:>=2026-10-18"


def test_표_부제의_기간은_하루와_여러_날을_날_수로_가른다() -> None:
    assert day_period(date(2026, 10, 19)) == "10-19 하루"
    assert span_period(date(2026, 10, 13), date(2026, 10, 19)) == "10-13 ~ 10-19(7일)"


def test_훅_표는_판정이_유지인_훅을_빼고_그_수를_줄로_적는다() -> None:
    # 설계의 문제 3: 표의 대부분이 손볼 것 없는 `유지` 행이라 손볼 행이 묻혔다
    last = date(2026, 10, 19)
    rows = (
        HookRow("알림", "hook_a.py", 3, 2, "유지", 3, last),
        HookRow("조용함", "hook_old.py", 0, 0, "검토", 0, None),
    )
    scan = HookScan(rows, {"hook_a.py": "a", "hook_old.py": "b"}, {}, ())
    section = hook_section(scan, last, None, Sources("장부", "기록")).section
    [table] = section.tables
    assert (table.key, table.report) == ("environment.hooks", "environment")
    assert [r[1] for r in table.rows] == ["hook_old.py"]
    assert any("등록된 훅 1개는 판정이 `유지`" in line for line in section.lines)


def test_훅_절은_가르지_못한_막음과_알림을_따로_센다() -> None:
    # harness 005: 짝 없는 계기 첨부를 세면서 가르지 못한 알림(앱이 넣은 글)이 생겼는데, 이 줄은
    # 종류를 보지 않고 모두 막음이라 적었다
    last = date(2026, 10, 19)
    firings = (
        Firing(UNKNOWN, BLOCK, last, "플러그인이 막았다"),
        Firing(UNKNOWN, NOTICE, last, "Also still to do in this turn:"),
        Firing(AMBIGUOUS, NOTICE, last, "같은 문장"),
        Firing(UNKNOWN, BLOCK, date(2026, 9, 21), "창 밖"),
    )
    scan = HookScan((), {}, {}, firings)
    section = hook_section(scan, last, None, Sources("장부", "기록")).section
    expected = "가르지 못한 막음이 2026-09-22 ~ 2026-10-19에 1건, 알림이 2건 있다."
    assert any(line.endswith(expected) for line in section.lines)


def test_훅을_모을_때_UserPromptSubmit_훅의_첨부를_그_훅의_알림으로_센다(tmp_path: Path) -> None:
    # harness 005 PR 직전 버그 축: 이 함수가 UserPromptSubmit 의 훅을 hook_report.scan 에 넘기는
    # 배선을 지키는 시험이 없었다. 넘기지 않으면 그 훅이 알림 0건으로 다시 뺄 후보가 된다
    root = tmp_path / "repo"
    notice = "지시문으로 연 새 세션이다. 제목을 브랜치 이름으로 바꾼다"
    (root / "tools").mkdir(parents=True)
    (root / "tools" / "hook_prompt.py").write_text(f'CONTEXT = "{notice}"\n', encoding="utf-8")
    command = 'uv run python "${CLAUDE_PROJECT_DIR}/tools/launch_hook.py" hook_prompt.py'
    entry = {"type": "command", "command": command}
    settings = {"hooks": {PROMPT_EVENT: [{"hooks": [entry]}]}}
    (root / ".claude").mkdir()
    (root / ".claude" / "settings.json").write_text(json.dumps(settings), encoding="utf-8")
    for args in (["init", "-q"], ["add", "-A"], ["commit", "-q", "-m", "훅"]):
        identity = ["-c", "user.name=t", "-c", "user.email=t@t"]
        subprocess.run(["git", *identity, *args], cwd=root, check=True, capture_output=True)
    attachment = {
        "type": "hook_additional_context",
        "content": [notice],
        "hookName": PROMPT_EVENT,
        "toolUseID": "hook-1",
        "hookEvent": PROMPT_EVENT,
    }
    record = {
        "type": "attachment",
        "uuid": "u1",
        "timestamp": "2026-10-18T04:00:00.000Z",
        "sessionId": "s1",
        "attachment": attachment,
    }
    log = tmp_path / "projects" / main_checkout_folder(root) / "s.jsonl"
    log.parent.mkdir(parents=True)
    log.write_text(json.dumps(record, ensure_ascii=False) + "\n", encoding="utf-8")
    got = gather_hooks(root, tmp_path / "projects", date(2026, 10, 19))
    assert not isinstance(got, str), got
    assert got.firings == (Firing("hook_prompt.py", NOTICE, date(2026, 10, 18), notice),)
    assert [(r.hook, r.recent) for r in got.rows] == [("hook_prompt.py", 1)]


def test_작업_칸의_브랜치는_PR_번호를_모으고_PR이_없으면_커밋_제목을_모은다(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    at = datetime(2026, 10, 19, tzinfo=UTC)
    merged = [GhPr(7, "가", "chore/a", at, at), GhPr(9, "가 다시", "chore/a", at, at)]
    opened = [OpenPr(GhPr(11, "나", "feat/b", at, None), "검토 중")]
    subjects = {"chore/c": "다를 고친다\n"}

    def subject(_root: Path, branch: str) -> str | None:
        return subjects.get(branch)

    monkeypatch.setattr("tools.morning_collect.branch_subject", subject)
    works = {"chore/a", "feat/b", "chore/c", "chore/d", "main"}
    refs, got = gather_works(works, merged, opened, Path("."))
    assert refs == {9, 11}
    assert got == {"chore/c": "다를 고친다"}


def test_티켓_PR은_기능_브랜치와_하네스_브랜치를_티켓_파일_이름으로_맞춘다(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # `chore/` 뒤의 글자가 그대로 하네스 티켓의 stem이라 번호 없는 `chore/<slug>`도 맞춘다. 기능
    # 폴더 티켓의 stem과 같은 `chore/01-a`는 하네스 폴더의 파일이 아니라 티켓 파일을 찾지 못한
    # 행(기준 0)이 되고, 기능 브랜치는 두 자리 번호만 맞춘다
    at = datetime(2026, 10, 19, tzinfo=UTC)
    paths = {
        "01-a": ".scratch/f/issues/01-a.md",
        "001-b": ".scratch/harness/issues/001-b.md",
        "c": ".scratch/harness/issues/c.md",
        "0001-d": ".scratch/harness/issues/0001-d.md",
        "001-": ".scratch/harness/issues/001-.md",
        "001-e": ".scratch/f/issues/001-e.md",
    }

    def ticket_paths(_root: Path) -> dict[str, str]:
        return paths

    def main_text(_root: Path, _path: str) -> str:
        return "- [ ] 가\n- [ ] 나\n"

    monkeypatch.setattr("tools.morning_collect.ticket_paths", ticket_paths)
    monkeypatch.setattr("tools.morning_collect.main_text", main_text)
    merged = [
        GhPr(1, "가", "feature/01-a", at, at),
        GhPr(2, "나", "chore/001-b", at, at),
        GhPr(3, "다", "chore/c", at, at),
        GhPr(4, "라", "chore/01-a", at, at),
        GhPr(5, "마", "chore/0001-d", at, at),
        GhPr(6, "바", "chore/001-", at, at),
        GhPr(7, "사", "feature/001-e", at, at),
    ]
    day = date(2026, 10, 19)
    rows = gather_tickets(Path("."), merged, {}, {}, day, day, UTC)
    assert [(r.number, r.ticket, r.criteria) for r in rows] == [
        (1, "01-a", 2),
        (2, "001-b", 2),
        (3, "c", 2),
        (4, "01-a", 0),
        (5, "0001-d", 2),
        (6, "001-", 2),
    ]


def test_한도_기록이_없으면_주간_한도는_그_까닭이다(tmp_path: Path) -> None:
    got = gather_limit([], [], tmp_path, date(2026, 10, 19), KST)
    assert isinstance(got, str)
    assert "한도 기록이 없다" in got


def test_장부를_채운_시각은_월별_장부_파일의_가장_늦은_수정_시각이다(tmp_path: Path) -> None:

    assert ledger_time(tmp_path) == datetime.min.replace(tzinfo=UTC)
    for name, at in (("2026-09.jsonl", 1_000_000), ("2026-10.jsonl", 2_000_000), ("x.jsonl", 9e9)):
        (tmp_path / name).write_text("", encoding="utf-8")
        os.utime(tmp_path / name, (at, at))
    # 계정 기록처럼 달 이름이 아닌 파일은 장부 호출이 아니라 보지 않는다
    assert ledger_time(tmp_path) == datetime.fromtimestamp(2_000_000, UTC)


def test_비용_표의_단위는_비율이_있을_때만_주간_한도를_적는다() -> None:
    # 비율이 없으면 `주간 한도(%p)` 칸이 그려지지 않는데 부제에는 그 단위가 남았다
    assert money_unit(None) == "달러"
    assert money_unit(13.0) == "달러와 주간 한도 %p"


def test_수집은_시트와_수집_JSON을_임시_파일_없이_쓰고_JSON은_시트_뒤에_온다(
    tmp_path: Path,
) -> None:
    # 수집 JSON이 있으면 시트도 있다. 건너뛴 보고가 시트(확인할 수치 열쇠, 평소와 다른 지표)를
    # 파일로 읽고, 반쯤 쓴 JSON이 남지 않는다
    data = Data(date(2026, 10, 19), "", (), {}, (), {}, {}, {}, "", "한도 없음")
    out = write_outputs(tmp_path, data)
    assert out == tmp_path / "2026-10-19.data.json"
    assert sheet_path(tmp_path, data.day).read_text(encoding="utf-8") == "\n".join(
        sheet_lines(data)
    )
    assert sorted(p.name for p in tmp_path.iterdir()) == [
        "2026-10-19.data.json",
        "2026-10-19.sheet.txt",
    ]
    # 다시 쓰면 덮어쓰고 임시 파일을 남기지 않는다
    write_outputs(tmp_path, data)
    assert len(list(tmp_path.iterdir())) == 2


def test_수집_파일을_쓰지_못하면_트레이스백_없이_종료_2로_까닭을_적는다(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    # 윈도에서 다른 프로세스가 연 파일로 os.replace가 PermissionError를 내면 종료 1로 끝났고,
    # 지시문은 종료 2만 다룬다(PR 직전 리뷰)
    root = tmp_path / "root"
    (root / ".claude").mkdir(parents=True)
    (root / ".claude" / "settings.json").write_text("{}", encoding="utf-8")
    data = Data(date(2026, 10, 19), "", (), {}, (), {}, {}, {}, "", "한도 없음")

    def 모음(*_: object) -> Data:
        return data

    def 막힘(*_: object) -> Path:
        raise PermissionError("다른 프로세스가 쓰고 있다")

    monkeypatch.setattr("tools.morning_collect.collect", 모음)
    monkeypatch.setattr("tools.morning_collect.write_outputs", 막힘)
    args = ["--reports", str(tmp_path / "r"), "--root", str(root), "--day", "2026-10-19"]
    assert collect_main(args) == 2
    assert "수집 파일을 쓰지 못했다" in capsys.readouterr().err


def test_시트는_행이_있는_표의_열쇠만_메모를_쓸_표로_싣는다() -> None:
    def 표(key: str, *rows: tuple[str, ...]) -> Table:
        return Table(key, "work", "무엇이 있나?", "어제", "개", ("이름",), "l", rows)

    section = Section(5, "어제", "work", (표("work.empty"), 표("work.full", ("a",))), (), "gh")
    data = Data(date(2026, 10, 19), "", (), {}, (section,), {}, {}, {}, "", "한도 없음")
    sheet = "\n".join(sheet_lines(data))
    assert "work · work.full:" in sheet
    assert "work.empty" not in sheet


def test_한도의_비용은_가장_늦은_기록의_계정_세션_호출만_센다(tmp_path: Path) -> None:
    accounts = [
        {"session_id": "s1", "account_uuid": "u1", "email": "a@x"},
        {"session_id": "s2", "account_uuid": "u2", "email": "b@x"},
    ]
    (tmp_path / "accounts.jsonl").write_text(
        "\n".join(json.dumps(a) for a in accounts), encoding="utf-8"
    )
    month = tmp_path / "2026-10.jsonl"
    month.write_text("", encoding="utf-8")
    filled = datetime(2026, 10, 20, tzinfo=UTC).timestamp()
    os.utime(month, (filled, filled))
    mine, other = 호출("2026-10-18T03:00:00Z", "s1"), 호출("2026-10-18T03:00:00Z", "s2")
    record = Record(
        datetime(2026, 10, 19, tzinfo=UTC), "a@x", 50, datetime(2026, 10, 25, tzinfo=UTC)
    )
    got = gather_limit([record], [mine, other], tmp_path, date(2026, 10, 19), KST)
    assert isinstance(got, Limit)
    assert got.account == "a@x"
    assert got.spent == mine.cost() != 0
