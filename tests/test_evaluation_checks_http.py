"""도구 호출 검사와 글귀 검사와 반복 횟수를 바깥 행동만 본다(answer-eval 06).

검색 결과는 가짜 문서 검색 서버의 대본으로 정하고 답과 도구 호출은 가짜 모델의 대본으로 정한다.
대본의 차례가 곧 실행의 차례라, 반복의 차례가 틀리면 다른 자리의 결과가 섞여 단언이 어긋난다.
도우미는 `tests/evaluation_support.py`다.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import TypedDict

import pytest
from httpx import AsyncClient
from langchain_core.messages import AIMessage
from langchain_core.messages.tool import tool_call
from tests.evaluation_support import (
    CHOSEN_MODEL,
    READING,
    Rig,
    item,
    model,
    reads,
    says,
    scripted_search,
    search,
)
from tools.database_for_tests import ScopedDatabase

PARENTAL = ("parental-leave.docx", "육아휴직은 자녀 1명당 최대 1년까지")
PARENTAL_PIECE = {
    "key": "parental-leave.docx",
    "title": "육아휴직 업무편람",
    "text": "육아휴직은 자녀 1명당 최대 1년까지 사용할 수 있다.",
    "updated_at": "2026-10-01T02:30:00Z",
}
CAR_PIECE = {
    "key": "company-car.hwpx",
    "title": "법인차량 운영 규정",
    "text": "법인차량은 최대 4일까지 빌릴 수 있다.",
    "updated_at": "2026-09-01T00:00:00Z",
}
CITE = "1. 육아휴직 업무편람, 2.1 휴직 기간 (갱신일 2026-10-01)"
REFUSAL = "등록된 문서에서 관련 내용을 찾지 못했으니 담당 부서에 확인해 주세요."
SCRIPT: Mapping[str, list[dict[str, str]] | None] = {
    "q-hit": [PARENTAL_PIECE],
    "q-miss": [CAR_PIECE],
    "q-down": None,
}


class _Ratio(TypedDict):
    numerator: int
    denominator: int


class _SearchHit(TypedDict):
    first: int
    later: int
    denominator: int


class _Consistency(TypedDict):
    search_hit: _Ratio
    source_hit: _Ratio
    tool_check: _Ratio
    phrase_check: _Ratio


class _TypeRatio(TypedDict):
    type: str | None
    numerator: int
    denominator: int


class _Numbers(TypedDict):
    search_hit: _SearchHit | None
    source_hit: _Ratio | None
    tool_check: _Ratio | None
    phrase_check: _Ratio | None
    consistency: _Consistency | None
    types: list[_TypeRatio] | None
    tool_failures: int


class _Detail(TypedDict):
    rounds: int
    state: str
    slot_count: int
    finished_count: int
    numbers: _Numbers


class _ToolResult(TypedDict):
    passed: bool
    missing: list[str]
    forbidden_called: list[str]
    failed: list[str]


class _PhraseResult(TypedDict):
    passed: bool
    missing: list[str]
    forbidden_found: list[str]


class _Round(TypedDict):
    round: int
    attempt: int | None
    answered: bool | None
    tool_failure: bool | None
    tools: _ToolResult | None
    phrases: _PhraseResult | None


class _Attempt(TypedDict):
    run_id: str


class _Item(TypedDict):
    item_id: str
    attempts: list[_Attempt]
    rounds: list[_Round]


class _RunDetail(TypedDict):
    tools: _ToolResult | None
    phrases: _PhraseResult | None


class _Counts(TypedDict):
    all: int
    unexpected: int
    varied: int


class _Page(TypedDict):
    counts: _Counts
    items: list[_Item]


def _checked(
    item_id: str,
    *evidence: tuple[str, str],
    tools: Mapping[str, list[str]] | None = None,
    phrases: Mapping[str, list[str]] | None = None,
) -> dict[str, object]:
    body = item(item_id, f"{item_id}의 질문", *evidence)
    if tools is not None:
        body["tools"] = dict(tools)
    if phrases is not None:
        body["phrases"] = dict(phrases)
    return body


def _calls(name: str) -> AIMessage:
    """저장소의 기본 규칙이 막는 도구(`list_knowledge_bases`) 같은 인자 없는 호출."""
    return AIMessage(content="", tool_calls=[tool_call(name=name, args={}, id="k1")])


async def _start(
    client: AsyncClient,
    items: Sequence[dict[str, object]],
    *,
    reading: bool = True,
    rounds: int = 1,
) -> str:
    created = await client.post(
        "/evaluation-sets",
        json={
            "name": "검사 세트",
            "settings": {"reading": READING} if reading else {},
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
            "rounds": rounds,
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


async def _first_run(client: AsyncClient, evaluation_id: str, shown: _Item) -> _RunDetail:
    """항목의 첫 시도의 실행 하나 읽기."""
    run_id = shown["attempts"][0]["run_id"]
    response = await client.get(f"/evaluations/{evaluation_id}/runs/{run_id}")
    assert response.status_code == 200, response.text
    return response.json()


def _tool_passes(shown: Mapping[str, _Item]) -> dict[str, list[bool | None]]:
    return {
        name: [None if each["tools"] is None else each["tools"]["passed"] for each in one["rounds"]]
        for name, one in shown.items()
    }


def _phrase_passes(shown: Mapping[str, _Item]) -> dict[str, list[bool | None]]:
    return {
        name: [
            None if each["phrases"] is None else each["phrases"]["passed"] for each in one["rounds"]
        ]
        for name, one in shown.items()
    }


async def test_도구_호출_검사는_막혔거나_실패한_호출도_부른_것으로_센다(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> None:
    items = [
        _checked("called", tools={"required": ["search"]}),
        _checked("not-called", tools={"required": ["search"]}),
        _checked("forbidden", tools={"forbidden": ["search"]}),
        _checked(
            "blocked",
            tools={"required": ["list_knowledge_bases"], "forbidden": ["get_document"]},
        ),
    ]
    async with scripted_search(tmp_path, database, monkeypatch, SCRIPT) as (rig, client):
        evaluation_id = await _start(client, items, reading=False)
        await _run(
            rig,
            [
                search("q-hit"),
                says("답"),
                says("검색하지 않고 답"),
                search("q-hit"),
                says("답"),
                # 운영자 규칙이 막은 호출과 승인을 거부한 호출
                _calls("list_knowledge_bases"),
                reads(),
                says("답"),
            ],
        )
        detail = await _detail(client, evaluation_id)
        counts, shown = await _items(client, evaluation_id)
        _, unexpected = await _items(client, evaluation_id, "unexpected")
        forbidden_run = await _first_run(client, evaluation_id, shown["forbidden"])

    results = {name: one["rounds"][0]["tools"] for name, one in shown.items()}
    assert forbidden_run["tools"] == results["forbidden"]
    assert forbidden_run["phrases"] is None
    assert results == {
        "called": {"passed": True, "missing": [], "forbidden_called": [], "failed": []},
        "not-called": {
            "passed": False,
            "missing": ["search"],
            "forbidden_called": [],
            "failed": [],
        },
        "forbidden": {
            "passed": False,
            "missing": [],
            "forbidden_called": ["search"],
            "failed": [],
        },
        "blocked": {
            "passed": False,
            "missing": [],
            "forbidden_called": ["get_document"],
            "failed": ["list_knowledge_bases", "get_document"],
        },
    }
    numbers = detail["numbers"]
    assert numbers["tool_check"] == {"numerator": 1, "denominator": 4}
    assert numbers["phrase_check"] == {"numerator": 0, "denominator": 0}
    assert numbers["tool_failures"] == 0
    assert numbers["types"] == [{"type": "휴가", "numerator": 1, "denominator": 4}]
    assert numbers["consistency"] is None
    assert counts == {
        "all": 4,
        "finished": 4,
        "remaining": 0,
        "failed": 0,
        "incorrect": 0,
        "unexpected": 3,
        "varied": 0,
    }
    assert list(unexpected) == ["not-called", "forbidden", "blocked"]


async def test_글귀_검사는_검색이_실패한_자리를_분모에서_뺀다(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> None:
    items = [
        _checked("refusal", phrases={"required": [REFUSAL]}),
        _checked("missing", phrases={"required": [REFUSAL]}),
        _checked("banned", phrases={"forbidden": ["최대 1년"]}),
        _checked("down", phrases={"required": [REFUSAL]}, tools={"required": ["search"]}),
    ]
    async with scripted_search(tmp_path, database, monkeypatch, SCRIPT) as (rig, client):
        # 문서 근거 검사가 없는 세트도 읽는 법이 있으면 도구 실패를 가른다
        evaluation_id = await _start(client, items)
        await _run(
            rig,
            [
                says(f"안녕하세요. {REFUSAL} 감사합니다."),
                says("1년입니다."),
                says("**최대** 1년입니다."),
                search("q-down"),
                says("검색이 안 됩니다."),
            ],
        )
        detail = await _detail(client, evaluation_id)
        _, shown = await _items(client, evaluation_id)
        _, unexpected = await _items(client, evaluation_id, "unexpected")
        banned_run = await _first_run(client, evaluation_id, shown["banned"])

    results = {name: one["rounds"][0]["phrases"] for name, one in shown.items()}
    assert banned_run["phrases"] == results["banned"]
    assert results == {
        "refusal": {"passed": True, "missing": [], "forbidden_found": []},
        "missing": {"passed": False, "missing": [REFUSAL], "forbidden_found": []},
        "banned": {"passed": False, "missing": [], "forbidden_found": ["최대 1년"]},
        "down": {"passed": False, "missing": [REFUSAL], "forbidden_found": []},
    }
    numbers = detail["numbers"]
    assert numbers["phrase_check"] == {"numerator": 1, "denominator": 3}
    # 도구 호출 검사는 도구 실패인 자리도 센다
    assert numbers["tool_check"] == {"numerator": 1, "denominator": 1}
    assert numbers["tool_failures"] == 1
    assert numbers["types"] == [{"type": "휴가", "numerator": 1, "denominator": 3}]
    assert shown["down"]["rounds"][0]["tool_failure"] is True
    assert list(unexpected) == ["missing", "banned"]


async def test_코드가_하는_검사에_모두_맞아야_기대대로_답한_것이다(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> None:
    every: Mapping[str, list[str]] = {"required": ["search"]}
    items = [
        _checked("all", PARENTAL, tools=every, phrases={"required": ["휴직 기간"]}),
        _checked("phrase-fails", PARENTAL, phrases={"forbidden": ["휴직 기간"]}),
        _checked("evidence-fails", PARENTAL, phrases={"required": ["휴직 기간"]}),
    ]
    async with scripted_search(tmp_path, database, monkeypatch, SCRIPT) as (rig, client):
        evaluation_id = await _start(client, items)
        await _run(
            rig,
            [
                search("q-hit"),
                says(CITE),
                search("q-hit"),
                says(CITE),
                search("q-miss", top_k=1),
                says(CITE),
            ],
        )
        detail = await _detail(client, evaluation_id)
        _, unexpected = await _items(client, evaluation_id, "unexpected")

    numbers = detail["numbers"]
    assert numbers["types"] == [{"type": "휴가", "numerator": 1, "denominator": 3}]
    assert numbers["search_hit"] == {"first": 2, "later": 0, "denominator": 3}
    assert numbers["phrase_check"] == {"numerator": 2, "denominator": 3}
    assert list(unexpected) == ["phrase-fails", "evidence-fails"]


def _round_turns(*, evidence_query: str, banned_answer: str, down_query: str) -> list[AIMessage]:
    """항목 넷의 한 회차. 차례는 `same`, `flips`, `evidence`, `down`이다."""
    return [
        search("q-hit"),
        says("확인했습니다."),
        says(banned_answer),
        search(evidence_query, top_k=1),
        says(CITE),
        search(down_query),
        says("확인했습니다."),
    ]


async def test_세_번_돌리면_합쳐_세고_모든_회차가_같은_항목의_비율을_낸다(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> None:
    items = [
        _checked("same", tools={"required": ["search"]}, phrases={"required": ["확인"]}),
        _checked("flips", tools={"forbidden": ["search"]}, phrases={"required": ["확인"]}),
        _checked("evidence", PARENTAL),
        _checked("down", tools={"required": ["search"]}, phrases={"required": ["확인"]}),
    ]
    turns = [
        *_round_turns(evidence_query="q-hit", banned_answer="확인", down_query="q-hit"),
        *_round_turns(evidence_query="q-miss", banned_answer="모름", down_query="q-down"),
        *_round_turns(evidence_query="q-hit", banned_answer="확인", down_query="q-hit"),
    ]
    async with scripted_search(tmp_path, database, monkeypatch, SCRIPT) as (rig, client):
        evaluation_id = await _start(client, items, rounds=3)
        await _run(rig, turns)
        detail = await _detail(client, evaluation_id)
        counts, shown = await _items(client, evaluation_id)
        _, varied = await _items(client, evaluation_id, "varied")
        _, unexpected = await _items(client, evaluation_id, "unexpected")

    assert (detail["rounds"], detail["state"]) == (3, "finished")
    assert (detail["slot_count"], detail["finished_count"]) == (12, 12)
    assert [each["round"] for each in shown["same"]["rounds"]] == [1, 2, 3]
    assert _tool_passes(shown) == {
        "same": [True, True, True],
        "flips": [True, True, True],
        "evidence": [None, None, None],
        "down": [True, True, True],
    }
    assert _phrase_passes(shown) == {
        "same": [True, True, True],
        "flips": [True, False, True],
        "evidence": [None, None, None],
        "down": [True, True, True],
    }
    numbers = detail["numbers"]
    assert numbers["search_hit"] == {"first": 2, "later": 0, "denominator": 3}
    assert numbers["source_hit"] == {"numerator": 2, "denominator": 3}
    assert numbers["tool_check"] == {"numerator": 9, "denominator": 9}
    assert numbers["phrase_check"] == {"numerator": 7, "denominator": 8}
    assert numbers["types"] == [{"type": "휴가", "numerator": 9, "denominator": 11}]
    # `down`은 2회차가 도구 실패라 글귀 검사의 한결같음에서 빠진다
    assert numbers["consistency"] == {
        "search_hit": {"numerator": 0, "denominator": 1},
        "source_hit": {"numerator": 0, "denominator": 1},
        "tool_check": {"numerator": 3, "denominator": 3},
        "phrase_check": {"numerator": 1, "denominator": 2},
        "verdict": {"numerator": 0, "denominator": 0},
    }
    # 거르기의 수는 항목의 수이고 한 회차라도 해당하면 든다
    assert (counts["all"], counts["unexpected"], counts["varied"]) == (4, 2, 2)
    assert list(varied) == ["flips", "evidence"]
    assert list(unexpected) == ["flips", "evidence"]


async def test_답이_없는_회차가_있는_항목은_한결같음에서_빠지고_아직_안_돈_회차는_비어_있다(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> None:
    items = [_checked("a", phrases={"required": ["확인"]})]
    async with scripted_search(tmp_path, database, monkeypatch, SCRIPT) as (rig, client):
        evaluation_id = await _start(client, items, rounds=2)
        _, queued = await _items(client, evaluation_id)
        # 2회차의 대본이 없어 그 실행은 실패한다
        await _run(rig, [says("확인")])
        detail = await _detail(client, evaluation_id)
        counts, shown = await _items(client, evaluation_id)

    assert [(each["round"], each["attempt"]) for each in queued["a"]["rounds"]] == [
        (1, None),
        (2, None),
    ]
    assert [each["answered"] for each in shown["a"]["rounds"]] == [True, False]
    assert _phrase_passes(shown) == {"a": [True, None]}
    numbers = detail["numbers"]
    assert numbers["phrase_check"] == {"numerator": 1, "denominator": 1}
    consistency = numbers["consistency"]
    assert consistency is not None
    assert consistency["phrase_check"] == {"numerator": 0, "denominator": 0}
    assert counts["varied"] == 0
