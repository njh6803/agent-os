"""평가의 출처 적중과 도구 실패와 숫자와 실행 하나를 바깥 행동만 본다(answer-eval 03).

검색 결과는 가짜 문서 검색 서버의 `--scripted-results`로 질의마다 정하고, 답은 가짜 모델의 대본으로
정한다. 도우미는 `tests/evaluation_support.py`다.
"""

from __future__ import annotations

import unicodedata
from collections.abc import Iterator, Mapping, Sequence
from dataclasses import replace
from pathlib import Path
from typing import TypedDict
from uuid import UUID

import pytest
from httpx import AsyncClient
from langchain_core.messages import AIMessage
from tests.evaluation_support import (
    CHOSEN_MODEL,
    READING,
    Rig,
    item,
    metered,
    model,
    reads,
    says,
    scripted_search,
    search,
)
from tests.fake_chat_model import FakeChatModel
from tools.database_for_tests import ScopedDatabase

from agent_os.adapters.jsonl import JsonlTrace
from agent_os.admin.evaluations import (
    EVALUATION_ABSENT_MESSAGE,
    EVALUATION_RUN_ABSENT_MESSAGE,
)
from agent_os.core.ports import UnknownEvent
from agent_os.evaluation.content import ReadingRule
from agent_os.evaluation.measures import Measures, measure
from agent_os.sdk import Event, RunId

Scripted = Mapping[str, list[dict[str, str]] | None]


class _Ratio(TypedDict):
    numerator: int
    denominator: int


class _SearchHit(TypedDict):
    first: int
    later: int
    denominator: int


class _TypeRatio(TypedDict):
    type: str | None
    numerator: int
    denominator: int


class _SearchCount(TypedDict):
    searches: int
    or_more: bool
    runs: int


class _Numbers(TypedDict):
    search_hit: _SearchHit | None
    source_hit: _Ratio | None
    unlisted_source: _Ratio | None
    unlisted_source_counted: bool
    tool_check: _Ratio | None
    phrase_check: _Ratio | None
    consistency: None
    types: list[_TypeRatio] | None
    search_counts: list[_SearchCount] | None
    tool_failures: int
    tool_call_count: int
    model_call_count: int
    input_tokens: int
    output_tokens: int
    duration_ms: int


class _Denied(TypedDict):
    tool: str
    count: int


class _Detail(TypedDict):
    state: str
    failed_count: int
    denied_tools: list[_Denied]
    numbers: _Numbers
    unread_pieces: bool


class _Attempt(TypedDict):
    round: int
    attempt: int
    run_id: str
    failure_cause: str | None
    failure_text: str | None


class _Round(TypedDict):
    answered: bool | None
    evidence: dict[str, int | None] | None
    search_count: int | None
    tool_failure: bool | None
    source: str | None
    unlisted_source: bool | None


class _Item(TypedDict):
    item_id: str
    attempts: list[_Attempt]
    rounds: list[_Round]


class _Counts(TypedDict):
    unexpected: int


class _Page(TypedDict):
    counts: _Counts
    items: list[_Item]


class _EventBody(TypedDict):
    type: str


class _RunBody(TypedDict):
    item_id: str
    round: int
    attempt: int
    run_id: str
    answered: bool
    tool_failure: bool | None
    search_count: int | None
    input_tokens: int | None
    output_tokens: int | None
    evidence: dict[str, int | None] | None
    source: str | None
    item: dict[str, object]
    events: list[_EventBody] | None
    attempts: list[_Attempt]


PARENTAL = ("parental-leave.docx", "육아휴직은 자녀 1명당 최대 1년까지")
PARENTAL_TEXT = "육아휴직은 자녀 1명당 최대 1년까지 사용할 수 있다."
TITLE = "육아휴직 업무편람"
DATE = "2026-10-01"
CITE = f"1. {TITLE}, 2.1 휴직 기간 (갱신일 {DATE})"
CAR_CITE = "1. 법인차량 운영 규정, 1.1 목적 (갱신일 2026-09-01)"


def _piece(
    title: str = TITLE,
    *,
    key: str = "parental-leave.docx",
    updated_at: str | None = f"{DATE}T02:30:00Z",
) -> dict[str, str]:
    piece = {"key": key, "title": title, "text": PARENTAL_TEXT}
    if updated_at is not None:
        piece["updated_at"] = updated_at
    return piece


CAR = {
    "key": "company-car.hwpx",
    "title": "법인차량 운영 규정",
    "text": "법인차량은 최대 4일까지 빌릴 수 있다.",
    "updated_at": "2026-09-01T00:00:00Z",
}

# (이름, 검색 결과, 답, 출처의 판정, 검색 결과에 없는 출처)
CASES: tuple[tuple[str, list[dict[str, str]], str, str, bool], ...] = (
    (
        "comma-title",
        [_piece("육아휴직, 업무편람")],
        f"1. 육아휴직, 업무편람, 제2장 (갱신일 {DATE})",
        "hit",
        False,
    ),
    ("bold", [_piece()], f"1. **{TITLE}**, 2.1 (갱신일 {DATE})", "hit", False),
    ("no-location", [_piece()], f"- 1. {TITLE} (갱신일 {DATE}).", "hit", False),
    ("nfd", [_piece()], unicodedata.normalize("NFD", CITE), "hit", False),
    ("both", [_piece(), CAR], f"{CITE}\n{CAR_CITE}", "hit", False),
    ("invented", [_piece()], f"1. 사내 규정집, 3쪽 (갱신일 {DATE})", "other", True),
    ("wrong-date", [_piece()], f"1. {TITLE}, 2.1 (갱신일 1999-10-01)", "other", True),
    ("other-document", [_piece(), CAR], CAR_CITE, "other", False),
    ("no-source", [_piece()], "1년입니다.", "none", False),
    ("empty-title", [_piece("")], f"1. 아무 문서, 1쪽 (갱신일 {DATE})", "other", True),
    ("marks-title", [_piece("**_` ")], f"1. 아무 문서, 1쪽 (갱신일 {DATE})", "other", True),
    (
        "no-updated-at",
        [_piece(updated_at=None)],
        f"1. {TITLE}, 1쪽 (갱신일 2030-01-01)",
        "hit",
        False,
    ),
    # 2,000자를 넘는 줄은 출처 줄이 아니다
    ("long-line", [_piece()], f"1. {TITLE}, {'가, ' * 700}(갱신일 {DATE})", "none", False),
    # 여럿이 맞으면 제목이 가장 긴 문서다. 짧은 제목의 문서가 기대한 근거라 다른 출처가 된다
    (
        "longest-title",
        [_piece("육아휴직"), _piece("육아휴직, 업무편람", key="annual-leave.pdf")],
        f"1. 육아휴직, 업무편람, 3쪽 (갱신일 {DATE})",
        "other",
        False,
    ),
)


async def _start(
    client: AsyncClient,
    items: Sequence[dict[str, object]],
    *,
    name: str = "휴가 규정",
    source_line: str = READING["source_line"],
) -> str:
    created = await client.post(
        "/evaluation-sets",
        json={
            "name": name,
            "settings": {"reading": {**READING, "source_line": source_line}},
            "items": items,
        },
    )
    assert created.status_code == 201, created.text
    started = await client.post(
        "/evaluations",
        json={
            "set_id": created.json()["id"],
            "version": 1,
            "agent": "assistant",
            "model": CHOSEN_MODEL,
        },
    )
    assert started.status_code == 202, started.text
    return started.json()["id"]


async def _run(rig: Rig, turns: list[AIMessage]) -> None:
    worker, _ = rig.worker(model(*turns))
    assert await worker.run_next() is True


async def _detail(client: AsyncClient, evaluation_id: str) -> _Detail:
    response = await client.get(f"/evaluations/{evaluation_id}")
    assert response.status_code == 200, response.text
    return response.json()


async def _items(
    client: AsyncClient, evaluation_id: str, show: str = "all"
) -> tuple[_Counts, dict[str, _Item]]:
    response = await client.get(f"/evaluations/{evaluation_id}/items", params={"show": show})
    assert response.status_code == 200, response.text
    body: _Page = response.json()
    return body["counts"], {one["item_id"]: one for one in body["items"]}


def _first(one: _Item) -> _Round:
    """1회 평가의 검사 결과."""
    return one["rounds"][0]


async def test_답의_출처_줄을_명세의_규칙대로_읽는다(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> None:
    scripted = {name: results for name, results, *_ in CASES}
    async with scripted_search(tmp_path, database, monkeypatch, scripted) as (rig, client):
        items = [item(name, f"{name}의 질문", PARENTAL) for name, *_ in CASES]
        evaluation_id = await _start(client, items)
        turns: list[AIMessage] = []
        for name, _, answer, _, _ in CASES:
            turns += [search(name), says(answer)]
        await _run(rig, turns)
        _, shown = await _items(client, evaluation_id)

    read = {
        name: (_first(one)["source"], _first(one)["unlisted_source"]) for name, one in shown.items()
    }
    assert read == {name: (source, unlisted) for name, _, _, source, unlisted in CASES}


async def test_모양만으로_알아볼_수_없는_출처_줄은_검색한_문서와_맞은_줄만_센다(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> None:
    cases = (
        ("matched", [_piece()], f"1. {TITLE}", "hit"),
        ("numbered-list", [_piece()], "1. 휴직을 신청한다", "none"),
        ("other-document", [CAR], "1. 법인차량 운영 규정", "other"),
    )
    scripted = {name: results for name, results, _, _ in cases}
    async with scripted_search(tmp_path, database, monkeypatch, scripted) as (rig, client):
        evaluation_id = await _start(
            client,
            [item(name, f"{name}의 질문", PARENTAL) for name, *_ in cases],
            source_line="{번호}. {제목}",
        )
        turns: list[AIMessage] = []
        for name, _, answer, _ in cases:
            turns += [search(name), says(answer)]
        await _run(rig, turns)
        _, shown = await _items(client, evaluation_id)
        detail = await _detail(client, evaluation_id)

    read = {
        name: (_first(one)["source"], _first(one)["unlisted_source"]) for name, one in shown.items()
    }
    assert read == {name: (source, None) for name, _, _, source in cases}
    numbers = detail["numbers"]
    assert numbers["unlisted_source_counted"] is False
    assert numbers["unlisted_source"] is None
    assert numbers["source_hit"] == {"numerator": 1, "denominator": 3}


MIXED_SCRIPT: Scripted = {
    "q-hit": [_piece()],
    "q-miss": [CAR],
    "q-down": None,
}


def _mixed_items() -> list[dict[str, object]]:
    return [
        item("a", "첫 검색에 찾는다", PARENTAL),
        item("b", "다시 검색해 찾는다", PARENTAL),
        item("c", "검색하지 않는다", PARENTAL),
        {**item("d", "검색 서버가 멈췄다", PARENTAL), "type": None},
        {**item("e", "다른 문서를 적는다", PARENTAL), "type": "차"},
        item("f", "답이 없다", PARENTAL),
    ]


def _mixed_turns() -> Iterator[AIMessage]:
    yield search("q-hit")
    yield metered(CITE)
    yield search("q-miss")
    yield search("q-hit", "s2")
    yield says("1년입니다.")
    yield says("모르겠습니다.")
    yield search("q-down")
    yield says("찾지 못했습니다.")
    yield search("q-hit")
    yield says(CAR_CITE)
    raise RuntimeError("모델이 답하지 못했다")


async def _run_mixed(rig: Rig, client: AsyncClient) -> str:
    evaluation_id = await _start(client, _mixed_items())
    worker, _ = rig.worker(FakeChatModel(messages=_mixed_turns()))
    assert await worker.run_next() is True
    return evaluation_id


async def test_실패와_도구_실패와_검색하지_않음이_섞인_평가의_숫자를_읽는다(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> None:
    async with scripted_search(tmp_path, database, monkeypatch, MIXED_SCRIPT) as (rig, client):
        evaluation_id = await _run_mixed(rig, client)
        detail = await _detail(client, evaluation_id)
        counts, shown = await _items(client, evaluation_id)
        _, unexpected = await _items(client, evaluation_id, "unexpected")

    assert (detail["state"], detail["failed_count"]) == ("finished", 1)
    numbers = detail["numbers"]
    assert numbers["duration_ms"] >= 0
    assert {key: value for key, value in numbers.items() if key != "duration_ms"} == {
        "search_hit": {"first": 2, "later": 1, "denominator": 4},
        "source_hit": {"numerator": 1, "denominator": 4},
        "unlisted_source": {"numerator": 1, "denominator": 5},
        "unlisted_source_counted": True,
        "tool_check": {"numerator": 0, "denominator": 0},
        "phrase_check": {"numerator": 0, "denominator": 0},
        "consistency": None,
        "types": [
            {"type": "휴가", "numerator": 1, "denominator": 3},
            {"type": None, "numerator": 0, "denominator": 0},
            {"type": "차", "numerator": 0, "denominator": 1},
        ],
        "search_counts": [
            {"searches": 0, "or_more": False, "runs": 1},
            {"searches": 1, "or_more": False, "runs": 3},
            {"searches": 2, "or_more": False, "runs": 1},
        ],
        "tool_failures": 1,
        "first_failed_count": 1,
        "rerun_count": 0,
        "tool_call_count": 5,
        "model_call_count": 10,
        "input_tokens": 11,
        "output_tokens": 7,
        "accuracy": None,
        "ungrounded": None,
        "verdicts": None,
        "human_agreement": None,
        "judge_input_tokens": 0,
        "judge_output_tokens": 0,
    }
    assert detail["unread_pieces"] is False
    assert {name: _first(one)["tool_failure"] for name, one in shown.items()} == {
        "a": False,
        "b": False,
        "c": False,
        "d": True,
        "e": False,
        "f": False,
    }
    assert (_first(shown["c"])["search_count"], _first(shown["c"])["evidence"]) == (
        0,
        {"search": None, "found": 0},
    )
    assert counts["unexpected"] == 3
    assert list(unexpected) == ["b", "c", "e"]


async def test_한_번도_돌지_않은_자리가_있으면_비율을_주지_않고_지금까지의_수는_준다(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> None:
    async with scripted_search(tmp_path, database, monkeypatch, MIXED_SCRIPT) as (rig, client):
        evaluation_id = await _start(client, _mixed_items()[:2])
        queued = await _detail(client, evaluation_id)

        worker, _ = rig.worker(model(search("q-hit"), metered(CITE), says("답")))
        calls = 0

        def measure_then_stop(events: Sequence[Event], reading: ReadingRule) -> Measures:
            nonlocal calls
            calls += 1
            if calls > 1:
                raise RuntimeError("worker가 멈췄다")
            return measure(events, reading)

        monkeypatch.setattr("agent_os.worker.runner.measure", measure_then_stop)
        with pytest.raises(RuntimeError, match="worker가 멈췄다"):
            await worker.run_next()
        halfway = await _detail(client, evaluation_id)

    for detail, tool_calls, tokens in ((queued, 0, 0), (halfway, 1, 11)):
        numbers = detail["numbers"]
        ratios = (numbers["search_hit"], numbers["source_hit"], numbers["unlisted_source"])
        assert ratios == (None, None, None)
        assert (numbers["tool_check"], numbers["phrase_check"]) == (None, None)
        assert (numbers["types"], numbers["search_counts"]) == (None, None)
        assert (numbers["tool_call_count"], numbers["input_tokens"]) == (tool_calls, tokens)


async def test_이_티켓_앞에_돌려_칸이_빈_평가도_읽힌다(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> None:
    async with scripted_search(tmp_path, database, monkeypatch, MIXED_SCRIPT) as (rig, client):
        evaluation_id = await _run_mixed(rig, client)
        async with rig.evaluations.transaction() as work:
            for attempt in await work.list_attempts([UUID(evaluation_id)]):
                evidence = {"search": 1, "found": 1} if attempt.answered else None
                await work.replace_attempt(
                    replace(attempt, tool_failure=None, evidence_result=evidence)
                )
        detail = await _detail(client, evaluation_id)
        _, shown = await _items(client, evaluation_id)

    numbers = detail["numbers"]
    assert numbers["tool_failures"] == 0
    assert numbers["search_hit"] == {"first": 0, "later": 0, "denominator": 0}
    assert numbers["source_hit"] == {"numerator": 0, "denominator": 0}
    assert numbers["unlisted_source"] == {"numerator": 0, "denominator": 0}
    assert [one["denominator"] for one in numbers["types"] or []] == [0, 0, 0]
    assert sum(one["runs"] for one in numbers["search_counts"] or []) == 5
    assert (_first(shown["a"])["tool_failure"], _first(shown["a"])["source"]) == (None, None)


@pytest.mark.parametrize(
    ("turns", "unread"),
    [
        ([search("q-empty"), says("답")], True),
        ([says("답")], False),
        ([search("q-down"), says("답")], False),
        ([search("q-hit"), says("답")], False),
    ],
    ids=["성공한 검색에 조각이 없다", "검색하지 않았다", "성공한 검색이 없다", "읽었다"],
)
async def test_성공한_검색이_있었는데_조각을_하나도_못_읽으면_알린다(
    tmp_path: Path,
    database: ScopedDatabase,
    monkeypatch: pytest.MonkeyPatch,
    turns: list[AIMessage],
    *,
    unread: bool,
) -> None:
    scripted = {**MIXED_SCRIPT, "q-empty": []}
    async with scripted_search(tmp_path, database, monkeypatch, scripted) as (rig, client):
        evaluation_id = await _start(client, [item("a", "질문", PARENTAL)])
        await _run(rig, turns)
        detail = await _detail(client, evaluation_id)

    assert detail["unread_pieces"] is unread


async def test_승인을_거부한_검색은_도구_실패가_아니다(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> None:
    async with scripted_search(tmp_path, database, monkeypatch, MIXED_SCRIPT) as (rig, client):
        rules = rig.plugins / "rules.toml"
        text = rules.read_text(encoding="utf-8")
        asked = 'ask = ["doc-search:get_document"]'
        assert text.count(asked) == 1, text
        rules.write_text(
            text.replace(asked, 'ask = ["doc-search:get_document", "doc-search:search"]'),
            encoding="utf-8",
        )
        evaluation_id = await _start(client, [item("a", "질문", PARENTAL)])
        await _run(rig, [search("q-hit"), says("답")])
        detail = await _detail(client, evaluation_id)
        _, shown = await _items(client, evaluation_id)

    assert detail["denied_tools"] == [{"tool": "doc-search:search", "count": 1}]
    numbers = detail["numbers"]
    assert numbers["tool_failures"] == 0
    assert numbers["search_hit"] == {"first": 0, "later": 0, "denominator": 1}
    assert (_first(shown["a"])["tool_failure"], _first(shown["a"])["search_count"]) == (False, 1)


async def test_실행_하나를_열면_시도의_값과_항목의_정의와_이벤트와_시도의_목록이_온다(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> None:
    async with scripted_search(tmp_path, database, monkeypatch, MIXED_SCRIPT) as (rig, client):
        evaluation_id = await _start(client, [item("a", "첫 질문", PARENTAL)])
        await _run(rig, [search("q-hit"), metered(CITE)])
        _, shown = await _items(client, evaluation_id)
        (attempt,) = shown["a"]["attempts"]
        run_id = attempt["run_id"]
        path = f"/evaluations/{evaluation_id}/runs/{run_id}"
        opened = await client.get(path)

        trace = JsonlTrace(rig.traces / "evaluations" / evaluation_id).read(RunId(run_id))
        assert trace is not None
        (rig.traces / "evaluations" / evaluation_id / f"{run_id}.jsonl").unlink()
        gone = await client.get(path)

    assert opened.status_code == 200, opened.text
    body: _RunBody = opened.json()
    assert (body["item_id"], body["round"], body["attempt"], body["run_id"]) == ("a", 1, 1, run_id)
    assert (body["answered"], body["tool_failure"], body["search_count"]) == (True, False, 1)
    assert (body["input_tokens"], body["output_tokens"]) == (11, 7)
    assert (body["evidence"], body["source"]) == ({"search": 1, "found": 1}, "hit")
    assert body["item"] == {
        "id": "a",
        "type": "휴가",
        "request": "첫 질문",
        "evidence": [{"document": PARENTAL[0], "passage": PARENTAL[1]}],
        "tools": {"required": [], "forbidden": []},
        "phrases": {"required": [], "forbidden": []},
        "criterion": None,
    }
    shown_types = [event["type"] for event in body["events"] or []]
    recorded = [event for event in trace.events if not isinstance(event, UnknownEvent)]
    assert shown_types == [event.type for event in recorded]
    assert body["attempts"] == [attempt]

    assert gone.status_code == 200, gone.text
    missing: _RunBody = gone.json()
    assert missing["events"] is None
    assert (missing["run_id"], missing["answered"], missing["source"]) == (run_id, True, "hit")


async def test_다른_평가의_실행과_없는_실행과_틀린_식별자는_열지_않는다(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> None:
    async with scripted_search(tmp_path, database, monkeypatch, MIXED_SCRIPT) as (rig, client):
        first = await _start(client, [item("a", "첫 질문", PARENTAL)])
        second = await _start(client, [item("a", "첫 질문", PARENTAL)], name="둘째 세트")
        worker, _ = rig.worker(model(says("답"), says("답")))
        assert await worker.run_next() and await worker.run_next()
        _, shown = await _items(client, first)
        run_id = shown["a"]["attempts"][0]["run_id"]

        answers = [
            await client.get(f"/evaluations/{second}/runs/{run_id}"),
            await client.get(f"/evaluations/{first}/runs/nope"),
            await client.get(f"/evaluations/{UUID(int=0)}/runs/{run_id}"),
        ]
        broken = await client.get(f"/evaluations/{first}/runs/a%2Fb")

    assert [(one.status_code, one.json()["code"], one.json()["message"]) for one in answers] == [
        (404, "not_found", EVALUATION_RUN_ABSENT_MESSAGE),
        (404, "not_found", EVALUATION_RUN_ABSENT_MESSAGE),
        (404, "not_found", EVALUATION_ABSENT_MESSAGE),
    ]
    assert broken.status_code == 422, broken.text
    assert [one["field"] for one in broken.json()["violations"]] == ["path.run_id"]


async def test_평가의_실행과_재개는_로그인_요구를_따지지_않고_지금처럼_부른다(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> None:
    """에이전트 평가가 돌리는 실행에는 로그인 요구가 없다. 검색이 걸려 있어도 불리고, 문서를 여는
    도구가 걸려 있어도 평가는 지금처럼 승인 대상을 거부로 잇는다. 따지면 둘 다 실행이 실패한다."""
    async with scripted_search(tmp_path, database, monkeypatch, MIXED_SCRIPT) as (rig, client):
        rules = rig.plugins / "rules.toml"
        text = rules.read_text(encoding="utf-8")
        asked = 'ask = ["doc-search:get_document"]'
        assert text.count(asked) == 1, text
        rules.write_text(
            text.replace(
                asked,
                f'{asked}\nrequire_login = ["doc-search:search", "doc-search:get_document"]',
            ),
            encoding="utf-8",
        )
        evaluation_id = await _start(client, [item("a", "질문", PARENTAL)])
        await _run(rig, [search("q-hit"), reads(), says("답")])
        detail = await _detail(client, evaluation_id)
        _, shown = await _items(client, evaluation_id)

    assert detail["denied_tools"] == [{"tool": "doc-search:get_document", "count": 1}]
    assert (_first(shown["a"])["tool_failure"], _first(shown["a"])["search_count"]) == (False, 1)
    answered = _first(shown["a"])["answered"]
    assert answered is True, f"답까지 갔는가: {answered}"
