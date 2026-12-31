"""사람이 판정을 고치고 되돌리는 길을 바깥 행동만 본다(answer-eval 11).

도우미는 `tests/evaluation_support.py`다.
"""

from __future__ import annotations

import asyncio
import shutil
from collections.abc import AsyncIterator, Generator
from pathlib import Path
from typing import TypedDict
from uuid import UUID

import pytest
import pytest_asyncio
from httpx import AsyncClient, Response
from langchain_core.messages import AIMessage
from sqlalchemy import text
from tests.evaluation_support import (
    AUTHORIZATION,
    CHOSEN_MODEL,
    JUDGE_MODEL,
    OPERATOR,
    READING,
    Rig,
    Watched,
    item,
    judge,
    live_worker,
    login_cookie,
    model,
    rig_and_client,
    says,
    scripted_search,
    search,
    verdict,
)
from tests.fake_doc_search import DocSearchFixture, serving
from tests.postgres_support import plain, strings
from tools.database_for_tests import ScopedDatabase

from agent_os.adapters.evaluation_traces import JsonlEvaluationTraces
from agent_os.adapters.postgres.evaluations import PostgresEvaluationWork
from agent_os.evaluation.store import StoredVerdict

PARENTAL = ("parental-leave.docx", "육아휴직은 자녀 1명당 최대 1년까지")
PARENTAL_QUERY = "육아휴직 휴직 기간 자녀 1명당 최대"
GIST = "자녀 1명당 최대 1년까지 쓸 수 있다."
QUESTION = "육아휴직은 얼마나 쓸 수 있나요?"
CANNOT_YET = "판정은 평가가 끝난 뒤에 고칠 수 있다"
NOT_AN_ANSWER = "이 평가에 판정할 그런 답이 없다"


class _Human(TypedDict):
    correct: bool
    ungrounded: bool | None
    reason: str
    account: str
    decided_at: str


class _Numbers(TypedDict):
    accuracy: dict[str, int] | None
    ungrounded: dict[str, int] | None
    verdicts: dict[str, int]
    human_agreement: dict[str, int] | None
    consistency: dict[str, dict[str, int] | None] | None


class _Detail(TypedDict):
    state: str
    accuracy: dict[str, int] | None
    retry_verdicts: int
    numbers: _Numbers


class _ListRow(TypedDict):
    accuracy: dict[str, int] | None


class _Listing(TypedDict):
    evaluations: list[_ListRow]


class _Attempt(TypedDict):
    run_id: str


class _Round(TypedDict):
    verdict: dict[str, object] | None
    human_verdict: _Human | None


class _ItemRow(TypedDict):
    item_id: str
    attempts: list[_Attempt]
    rounds: list[_Round]


class _Items(TypedDict):
    counts: dict[str, int]
    items: list[_ItemRow]


class _Run(TypedDict):
    human_verdict: _Human | None


class _Row(TypedDict):
    run_id: str
    item_id: str
    round: int
    request: str
    verdict: dict[str, object] | None
    human_verdict: _Human | None


class _Page(TypedDict):
    counts: dict[str, int]
    answers: list[_Row]
    next_cursor: str | None


class _Piece(TypedDict):
    search: int
    document: str
    title: str
    updated_at: str
    text: str


class _Other(TypedDict):
    tool: str
    content: str


class _Record(TypedDict):
    answer: str
    pieces: list[_Piece]
    other_results: list[_Other]


class _Answer(TypedDict):
    run_id: str
    item_id: str
    round: int
    type: str | None
    request: str
    criterion: str
    expected_documents: list[str]
    model: str
    duration_ms: int | None
    record: _Record | None
    verdict: dict[str, object] | None
    unjudged_reason: str | None
    human_verdict: _Human | None


@pytest.fixture
def doc_search(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Generator[DocSearchFixture]:
    monkeypatch.setenv("DOC_SEARCH_AUTHORIZATION", AUTHORIZATION)
    folder = tmp_path / "doc-search"
    folder.mkdir()
    with serving(folder, "--expect-authorization", AUTHORIZATION) as server:
        yield server


@pytest_asyncio.fixture
async def opened(
    tmp_path: Path, database: ScopedDatabase, doc_search: DocSearchFixture
) -> AsyncIterator[tuple[Rig, AsyncClient]]:
    async with rig_and_client(tmp_path, database, doc_search.url) as pair:
        yield pair


def _judged_item(item_id: str) -> dict[str, object]:
    return {**item(item_id, QUESTION, PARENTAL), "criterion": GIST}


def _answering(*answers: str) -> list[AIMessage]:
    """항목마다 검색 한 번과 답 하나를 하는 에이전트 모델의 턴."""
    return [turn for answer in answers for turn in (search(PARENTAL_QUERY), says(answer))]


async def _new_set(client: AsyncClient, items: list[dict[str, object]], **settings: object) -> str:
    created = await client.post(
        "/evaluation-sets",
        json={"name": "휴가 규정", "settings": {"reading": READING, **settings}, "items": items},
    )
    assert created.status_code == 201, created.text
    return created.json()["id"]


async def _start(client: AsyncClient, set_id: str, **body: object) -> str:
    started = await client.post(
        "/evaluations",
        json={
            "set_id": set_id,
            "version": 1,
            "agent": "assistant",
            "model": CHOSEN_MODEL,
            "judge_model": JUDGE_MODEL,
            **body,
        },
    )
    assert started.status_code == 202, started.text
    return started.json()["id"]


async def _finished(
    rig: Rig,
    client: AsyncClient,
    items: list[dict[str, object]],
    turns: list[AIMessage],
    *judgments: AIMessage | BaseException,
    **body: object,
) -> str:
    """시작해 worker 한 바퀴를 돌린 끝난 평가."""
    evaluation = await _start(client, await _new_set(client, items), **body)
    worker, _ = rig.worker(model(*turns), judging=judge(*judgments))
    assert await worker.run_next() is True
    return evaluation


async def _get(client: AsyncClient, path: str) -> Response:
    response = await client.get(path)
    assert response.status_code == 200, response.text
    return response


async def _detail(client: AsyncClient, evaluation: str) -> _Detail:
    return (await _get(client, f"/evaluations/{evaluation}")).json()


async def _listing(client: AsyncClient) -> _Listing:
    return (await _get(client, "/evaluations")).json()


async def _items(client: AsyncClient, evaluation: str, query: str = "") -> _Items:
    return (await _get(client, f"/evaluations/{evaluation}/items{query}")).json()


async def _run(client: AsyncClient, evaluation: str, run_id: str) -> _Run:
    return (await _get(client, f"/evaluations/{evaluation}/runs/{run_id}")).json()


async def _answers(client: AsyncClient, evaluation: str, query: str = "") -> _Page:
    return (await _get(client, f"/evaluations/{evaluation}/answers{query}")).json()


async def _answer(client: AsyncClient, evaluation: str, run_id: str) -> _Answer:
    return (await _get(client, f"/evaluations/{evaluation}/answers/{run_id}")).json()


async def _run_ids(client: AsyncClient, evaluation: str) -> list[str]:
    """판정할 답의 실행 식별자를 목록의 차례대로."""
    return [row["run_id"] for row in (await _answers(client, evaluation))["answers"]]


def _verdict_path(evaluation: str, run_id: str) -> str:
    return f"/evaluations/{evaluation}/answers/{run_id}/verdict"


async def _write(client: AsyncClient, evaluation: str, run_id: str, **body: object) -> None:
    saved = await client.put(_verdict_path(evaluation, run_id), json=body)
    assert saved.status_code == 204, saved.text
    assert saved.content == b""


async def _revert(client: AsyncClient, evaluation: str, run_id: str) -> None:
    reverted = await client.delete(_verdict_path(evaluation, run_id))
    assert reverted.status_code == 204, reverted.text


def _fields(response: Response) -> list[str]:
    assert response.status_code == 422, response.text
    return [each["field"] for each in response.json()["violations"]]


def _message(response: Response, status: int) -> str:
    assert response.status_code == status, response.text
    return response.json()["message"]


async def test_적은_판정으로_세고_되돌리면_모델의_판정으로_센다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    evaluation = await _finished(
        rig,
        client,
        [_judged_item("a"), _judged_item("b")],
        _answering("1년입니다.", "3년입니다."),
        verdict(correct=True, ungrounded=False, reason="모델의 까닭"),
        verdict(correct=True, ungrounded=False),
    )
    before = await _detail(client, evaluation)
    assert before["numbers"]["accuracy"] == {"numerator": 2, "denominator": 2}
    assert before["numbers"]["human_agreement"] is None
    first, _ = await _run_ids(client, evaluation)

    await _write(client, evaluation, first, correct=False, ungrounded=True, reason="사람의 까닭")

    after = await _detail(client, evaluation)
    numbers = after["numbers"]
    assert numbers["accuracy"] == {"numerator": 1, "denominator": 2}
    assert numbers["ungrounded"] == {"numerator": 1, "denominator": 2}
    assert numbers["verdicts"] == {
        "criterion_slots": 2,
        "judged_by_model": 1,
        "judged_by_human": 1,
        "no_answer": 0,
        "not_judged": 0,
        "tool_failure_judged": 0,
    }
    assert numbers["human_agreement"] == {"numerator": 0, "denominator": 1}
    assert after["accuracy"] == {"correct": 1, "counted": 2, "unjudged": 0}
    (row,) = (await _listing(client))["evaluations"]
    assert row["accuracy"] == {"correct": 1, "counted": 2, "unjudged": 0}
    wrong = await _items(client, evaluation, "?show=incorrect")
    assert wrong["counts"]["incorrect"] == 1
    (shown,) = wrong["items"]
    (round_,) = shown["rounds"]
    # 모델의 판정은 지워지지 않고 옆에 남는다
    assert round_["verdict"] == {"correct": True, "ungrounded": False, "reason": "모델의 까닭"}
    human = round_["human_verdict"]
    assert human is not None
    assert (human["correct"], human["ungrounded"], human["reason"]) == (False, True, "사람의 까닭")
    assert human["account"] == OPERATOR
    assert human["decided_at"]
    run = await _run(client, evaluation, first)
    assert run["human_verdict"] == human

    await _revert(client, evaluation, first)

    back = await _detail(client, evaluation)
    assert back["numbers"]["accuracy"] == {"numerator": 2, "denominator": 2}
    assert back["numbers"]["ungrounded"] == {"numerator": 0, "denominator": 2}
    assert back["numbers"]["verdicts"]["judged_by_human"] == 0
    assert back["numbers"]["human_agreement"] is None
    assert back["accuracy"] == {"correct": 2, "counted": 2, "unjudged": 0}
    assert (await _items(client, evaluation, "?show=incorrect"))["items"] == []
    # 사람의 판정이 없는 답에서 지우는 것도 204다
    await _revert(client, evaluation, first)


async def test_섞였나를_비우면_그_칸만_모델의_것을_세고_모델과_같게_적어도_본_것으로_센다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    evaluation = await _finished(
        rig,
        client,
        [_judged_item("a")],
        _answering("1년입니다."),
        verdict(correct=True, ungrounded=True),
    )
    (only,) = await _run_ids(client, evaluation)

    await _write(client, evaluation, only, correct=True)

    numbers = (await _detail(client, evaluation))["numbers"]
    assert numbers["ungrounded"] == {"numerator": 1, "denominator": 1}
    assert numbers["verdicts"]["judged_by_human"] == 1
    assert numbers["human_agreement"] == {"numerator": 1, "denominator": 1}
    human = (await _answer(client, evaluation, only))["human_verdict"]
    assert human is not None
    assert (human["ungrounded"], human["reason"]) == (None, "")


async def test_둘이_같은_답을_고치면_나중에_저장한_것과_그_계정이_남는다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    evaluation = await _finished(
        rig, client, [_judged_item("a")], _answering("1년"), verdict(correct=True)
    )
    (only,) = await _run_ids(client, evaluation)
    await _write(client, evaluation, only, correct=False, reason="처음")
    cookie = await login_cookie(client, rig.accounts, "editor.two")

    saved = await client.put(
        _verdict_path(evaluation, only), json={"correct": True}, headers={"Cookie": cookie}
    )

    assert saved.status_code == 204, saved.text
    human = (await _answer(client, evaluation, only))["human_verdict"]
    assert human is not None
    assert (human["correct"], human["reason"], human["account"]) == (True, "", "editor.two")


@pytest.mark.parametrize(
    ("body", "field"),
    [
        ({}, "body.correct"),
        ({"correct": "true"}, "body.correct"),
        ({"correct": True, "ungrounded": 1}, "body.ungrounded"),
        ({"correct": True, "reason": "가" * 2001}, "body.reason"),
        ({"correct": True, "reason": "a\u0000b"}, "body"),
        ({"correct": True, "note": "모르는 칸"}, "body.note"),
    ],
    ids=["맞나_없음", "글자", "숫자", "긴_까닭", "받지_못하는_글자", "모르는_칸"],
)
async def test_본문이_틀리면_422다(
    opened: tuple[Rig, AsyncClient], body: dict[str, object], field: str
) -> None:
    rig, client = opened
    evaluation = await _finished(
        rig, client, [_judged_item("a")], _answering("1년"), verdict(correct=True)
    )
    (only,) = await _run_ids(client, evaluation)

    refused = await client.put(_verdict_path(evaluation, only), json=body)

    assert _fields(refused) == [field]
    assert (await _detail(client, evaluation))["numbers"]["verdicts"]["judged_by_human"] == 0


async def test_까닭은_2000자까지다(opened: tuple[Rig, AsyncClient]) -> None:
    rig, client = opened
    evaluation = await _finished(
        rig, client, [_judged_item("a")], _answering("1년"), verdict(correct=True)
    )
    (only,) = await _run_ids(client, evaluation)

    await _write(client, evaluation, only, correct=True, reason="가" * 2000)


async def test_판정_모델이_판정하지_못한_답도_적고_다시_돌리기가_다시_받지_않는다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    unreadable = says("모르겠습니다")
    evaluation = await _finished(
        rig,
        client,
        [_judged_item("a"), _judged_item("b")],
        _answering("1년", "2년"),
        unreadable,
        unreadable,
        unreadable,
        unreadable,
    )
    first, _ = await _run_ids(client, evaluation)
    assert (await _detail(client, evaluation))["retry_verdicts"] == 2

    await _write(client, evaluation, first, correct=True)

    detail = await _detail(client, evaluation)
    assert detail["retry_verdicts"] == 1
    assert detail["numbers"]["verdicts"]["judged_by_human"] == 1
    assert detail["numbers"]["verdicts"]["not_judged"] == 1
    assert detail["accuracy"] == {"correct": 1, "counted": 1, "unjudged": 1}
    assert detail["numbers"]["human_agreement"] == {"numerator": 0, "denominator": 0}
    retried = await client.post(f"/evaluations/{evaluation}/retry")
    assert retried.status_code == 202, retried.text
    second = judge(verdict(correct=False))
    worker, _ = rig.worker(model(), judging=second)
    assert await worker.run_next() is True
    # 사람이 적은 답은 다시 부르지 않는다
    assert len(second.asked) == 1
    assert "<답>\n2년\n</답>" in second.asked[0][1].text()
    assert (await _detail(client, evaluation))["accuracy"] == {
        "correct": 1,
        "counted": 2,
        "unjudged": 0,
    }


async def test_사람이_모두_적으면_다시_받을_판정이_없다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    unreadable = says("모르겠습니다")
    evaluation = await _finished(
        rig, client, [_judged_item("a")], _answering("1년"), unreadable, unreadable
    )
    (only,) = await _run_ids(client, evaluation)
    await _write(client, evaluation, only, correct=False)

    retried = await client.post(f"/evaluations/{evaluation}/retry")

    assert _message(retried, 409) == "다시 돌릴 실패한 항목이나 다시 받을 판정이 없다"


@pytest.mark.parametrize(
    ("judge_pass", "reason"),
    [
        # worker가 답을 적고 판정을 부르기 전에 죽었다
        (None, "판정을 부르기 전에 사람이 적은 답이라 판정 모델을 부르지 않았다"),
        # 판정을 부른 바퀴를 적고 부르다 죽었다. 모델은 불렸을 수 있다
        (1, "판정을 받는 도중 worker가 멈췄다"),
    ],
)
async def test_판정_없이_끊긴_답은_되돌린_뒤_까닭이_남고_다시_돌리기가_판정을_받는다(
    opened: tuple[Rig, AsyncClient],
    database: ScopedDatabase,
    judge_pass: int | None,
    reason: str,
) -> None:
    rig, client = opened
    evaluation = await _finished(
        rig, client, [_judged_item("a")], _answering("1년"), verdict(correct=True)
    )
    (only,) = await _run_ids(client, evaluation)
    # 죽은 worker가 남긴 시도의 모양이다. 판정도 까닭도 없고, 판정을 부른 바퀴만 갈린다
    cut_off = text(
        "UPDATE evaluation_attempts SET judge_pass = :judge_pass, unjudged_reason = NULL, "
        "model_correct = NULL, model_ungrounded = NULL, model_reason = NULL "
        "WHERE run_id = :run_id"
    )
    async with plain(database, autocommit=True) as connection:
        await connection.execute(cut_off, {"run_id": only, "judge_pass": judge_pass})
    await _write(client, evaluation, only, correct=False)
    assert (await _detail(client, evaluation))["retry_verdicts"] == 0

    await _revert(client, evaluation, only)

    assert (await _detail(client, evaluation))["retry_verdicts"] == 1
    assert (await _answer(client, evaluation, only))["unjudged_reason"] == reason
    assert (await _listing(client))["evaluations"][0]["accuracy"] == {
        "correct": 0,
        "counted": 0,
        "unjudged": 1,
    }
    retried = await client.post(f"/evaluations/{evaluation}/retry")
    assert retried.status_code == 202, retried.text
    again = judge(verdict(correct=True))
    worker, _ = rig.worker(model(), judging=again)
    assert await worker.run_next() is True
    assert len(again.asked) == 1
    assert (await _detail(client, evaluation))["accuracy"] == {
        "correct": 1,
        "counted": 1,
        "unjudged": 0,
    }


async def test_경로의_실행_식별자가_틀리면_422다(opened: tuple[Rig, AsyncClient]) -> None:
    rig, client = opened
    evaluation = await _finished(
        rig, client, [_judged_item("a")], _answering("1년"), verdict(correct=True)
    )
    base = f"/evaluations/{evaluation}/answers/a%2Fb"

    refused = [
        await client.get(base),
        await client.put(f"{base}/verdict", json={"correct": True}),
        await client.delete(f"{base}/verdict"),
    ]

    assert [_fields(each) for each in refused] == [["path.run_id"]] * 3


async def test_다시_실행한_자리의_사람_판정은_앞_시도에_남고_새_답은_모델의_판정부터_센다(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> None:
    scripted = {"q-down": None}
    turns = [search("q-down"), says("검색이 안 됩니다.")]
    async with scripted_search(tmp_path, database, monkeypatch, scripted) as (rig, client):
        evaluation = await _finished(
            rig, client, [_judged_item("a")], turns, verdict(correct=False)
        )
        (first,) = await _run_ids(client, evaluation)
        await _write(client, evaluation, first, correct=True)
        assert (await client.post(f"/evaluations/{evaluation}/retry")).status_code == 202
        worker, _ = rig.worker(model(says("1년")), judging=judge(verdict(correct=False)))
        assert await worker.run_next() is True

        (second,) = await _run_ids(client, evaluation)
        detail = await _detail(client, evaluation)
        earlier = await _answer(client, evaluation, first)

    assert second != first
    assert detail["numbers"]["accuracy"] == {"numerator": 0, "denominator": 1}
    assert detail["numbers"]["verdicts"]["judged_by_human"] == 0
    assert earlier["human_verdict"] is not None
    assert earlier["human_verdict"]["correct"] is True


async def test_평가가_끝나거나_중단되기_전에는_409다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    evaluation = await _start(client, await _new_set(client, [_judged_item("a")]))
    path = _verdict_path(evaluation, "any-run")

    queued = [await client.put(path, json={"correct": True}), await client.delete(path)]

    assert [_message(each, 409) for each in queued] == [CANNOT_YET, CANNOT_YET]
    running: list[Response] = []

    async def while_judging() -> None:
        (row,) = (await _answers(client, evaluation))["answers"]
        answer = _verdict_path(evaluation, row["run_id"])
        running.append(await client.put(answer, json={"correct": True}))
        running.append(await client.delete(answer))
        await client.post(f"/evaluations/{evaluation}/stop")
        running.append(await client.put(answer, json={"correct": True}))

    judging = judge(Watched(while_judging, verdict(correct=True)))
    worker, _ = rig.worker(model(*_answering("1년")), judging=judging)
    # worker가 잠금을 쥐고 있어야 중지가 '중지하는 중'이 된다
    with live_worker(rig):
        assert await worker.run_next() is True

    assert [_message(each, 409) for each in running] == [CANNOT_YET] * 3


async def test_중단된_평가의_답에도_적는다(opened: tuple[Rig, AsyncClient]) -> None:
    rig, client = opened
    evaluation = await _start(
        client, await _new_set(client, [_judged_item("a"), _judged_item("b")])
    )

    async def stop() -> None:
        assert (await client.post(f"/evaluations/{evaluation}/stop")).status_code == 202

    judging = judge(Watched(stop, verdict(correct=True)))
    worker, _ = rig.worker(model(*_answering("1년")), judging=judging)
    assert await worker.run_next() is True
    assert (await _detail(client, evaluation))["state"] == "interrupted"
    (only,) = await _run_ids(client, evaluation)

    await _write(client, evaluation, only, correct=False)

    assert (await _answers(client, evaluation, "?show=incorrect"))["counts"]["incorrect"] == 1


async def test_판정_기준이_없거나_답이_없는_실행과_없는_실행은_404다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    items = [_judged_item("a"), item("plain", QUESTION, PARENTAL), _judged_item("c")]
    evaluation = await _start(client, await _new_set(client, items))
    turns = _answering("1년", "2년")
    worker, _ = rig.worker(model(*turns), judging=judge(verdict(correct=True)))
    assert await worker.run_next() is True
    rows = (await _items(client, evaluation))["items"]
    ran = {row["item_id"]: row["attempts"][0]["run_id"] for row in rows}
    assert [row["item_id"] for row in (await _answers(client, evaluation))["answers"]] == ["a"]

    for run_id in (ran["plain"], ran["c"], "no-such-run"):
        path = _verdict_path(evaluation, run_id)
        refused = [
            await client.get(f"/evaluations/{evaluation}/answers/{run_id}"),
            await client.put(path, json={"correct": True}),
            await client.delete(path),
        ]
        assert [_message(each, 404) for each in refused] == [NOT_AN_ANSWER] * 3, run_id

    absent = f"/evaluations/{UUID(int=1)}"
    refused = [
        await client.get(f"{absent}/answers"),
        await client.get(f"{absent}/answers/{ran['a']}"),
        await client.put(f"{absent}/answers/{ran['a']}/verdict", json={"correct": True}),
        await client.delete(f"{absent}/answers/{ran['a']}/verdict"),
    ]
    assert [_message(each, 404) for each in refused] == ["그런 평가가 없다"] * 4


async def test_판정할_답을_거르기_넷으로_거르고_수를_준다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    unreadable = says("모르겠습니다")
    evaluation = await _finished(
        rig,
        client,
        [_judged_item(name) for name in ("a", "b", "c", "d")],
        _answering("1년", "2년", "3년", "4년"),
        verdict(correct=True, ungrounded=False, reason="맞다"),
        verdict(correct=False, ungrounded=True, reason="틀리다"),
        unreadable,
        unreadable,
        verdict(correct=False),
    )
    everything = await _answers(client, evaluation)
    ids = {row["item_id"]: row["run_id"] for row in everything["answers"]}
    await _write(client, evaluation, ids["d"], correct=True)
    await _write(client, evaluation, ids["a"], correct=False)

    shown: dict[str, list[str]] = {}
    for show in ("all", "unseen", "incorrect", "unjudged"):
        page = await _answers(client, evaluation, f"?show={show}")
        assert page["counts"] == {"all": 4, "unseen": 2, "incorrect": 2, "unjudged": 1}
        assert page["next_cursor"] is None
        shown[show] = [row["item_id"] for row in page["answers"]]

    assert shown == {
        "all": ["a", "b", "c", "d"],
        "unseen": ["b", "c"],
        "incorrect": ["a", "b"],
        "unjudged": ["c"],
    }
    wrong = (await _answers(client, evaluation, "?show=incorrect"))["answers"][1]
    assert wrong == {
        "run_id": ids["b"],
        "item_id": "b",
        "round": 1,
        "request": QUESTION,
        "verdict": {"correct": False, "ungrounded": True, "reason": "틀리다"},
        "human_verdict": None,
    }


async def test_판정할_답은_커서로_쪽을_나누고_회차마다_적는다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    evaluation = await _finished(
        rig,
        client,
        [_judged_item("a"), _judged_item("b")],
        _answering("1년", "1년", "1년", "1년", "1년", "1년"),
        *[verdict(correct=True) for _ in range(6)],
        rounds=3,
    )
    rows: list[tuple[str, int]] = []
    query = "?limit=4"
    first = await _answers(client, evaluation, query)
    rows += [(row["item_id"], row["round"]) for row in first["answers"]]
    second = await _answers(client, evaluation, f"{query}&after={first['next_cursor']}")
    rows += [(row["item_id"], row["round"]) for row in second["answers"]]
    assert second["next_cursor"] is None
    assert second["counts"]["all"] == 6
    assert rows == [("a", 1), ("b", 1), ("a", 2), ("b", 2), ("a", 3), ("b", 3)]

    a_second = first["answers"][2]["run_id"]
    await _write(client, evaluation, a_second, correct=False)

    numbers = (await _detail(client, evaluation))["numbers"]
    assert numbers["accuracy"] == {"numerator": 5, "denominator": 6}
    assert numbers["verdicts"]["judged_by_human"] == 1
    # 한결같음은 모델의 판정만 본다
    assert numbers["consistency"] is not None
    assert numbers["consistency"]["verdict"] == {"numerator": 2, "denominator": 2}
    assert (await _items(client, evaluation, "?show=varied"))["items"] == []
    for bad, field in (("after=abc", "after"), ("limit=0", "limit"), ("show=none", "show")):
        refused = await client.get(f"/evaluations/{evaluation}/answers?{bad}")
        assert _fields(refused) == [f"query.{field}"], bad


async def test_답_하나는_질문과_요지와_답과_검색마다의_조각을_준다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    turns = [
        search("무관한 질의", "s1", top_k=1),
        search(PARENTAL_QUERY, "s2"),
        says("1년입니다."),
    ]
    evaluation = await _finished(
        rig,
        client,
        [_judged_item("a")],
        turns,
        verdict(correct=True, ungrounded=False, reason="맞다"),
    )
    (only,) = await _run_ids(client, evaluation)

    shown = await _answer(client, evaluation, only)

    assert shown["run_id"] == only
    assert (shown["item_id"], shown["round"], shown["type"]) == ("a", 1, "휴가")
    assert (shown["request"], shown["criterion"]) == (QUESTION, GIST)
    assert shown["expected_documents"] == [PARENTAL[0]]
    assert shown["model"] == CHOSEN_MODEL
    assert isinstance(shown["duration_ms"], int)
    assert shown["verdict"] == {"correct": True, "ungrounded": False, "reason": "맞다"}
    assert shown["unjudged_reason"] is None
    assert shown["human_verdict"] is None
    record = shown["record"]
    assert record is not None
    assert record["answer"] == "1년입니다."
    assert record["other_results"] == []
    searches = [piece["search"] for piece in record["pieces"]]
    assert searches[0] == 1
    assert set(searches) == {1, 2}
    wanted = [piece for piece in record["pieces"] if piece["document"] == PARENTAL[0]]
    assert any(PARENTAL[1] in piece["text"] for piece in wanted)
    assert all(piece["title"] for piece in record["pieces"])


async def test_읽는_법이_없는_세트의_답_하나는_도구_결과를_그대로_준다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    only: dict[str, object] = {"id": "only", "request": QUESTION, "criterion": GIST}
    evaluation = await _start(
        client, await _new_set(client, [only], reading=dict.fromkeys(READING, ""))
    )
    judging = judge(AIMessage(content='{"correct": true, "reason": ""}'))
    worker, _ = rig.worker(model(*_answering("1년")), judging=judging)
    assert await worker.run_next() is True
    (run_id,) = await _run_ids(client, evaluation)

    shown = await _answer(client, evaluation, run_id)

    record = shown["record"]
    assert record is not None
    assert record["pieces"] == []
    (other,) = record["other_results"]
    assert other["tool"] == "search"
    assert PARENTAL[1] in other["content"]


async def test_실행_기록이_없는_답은_없다는_표지를_주고_판정은_적는다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    evaluation = await _finished(
        rig, client, [_judged_item("a")], _answering("1년"), verdict(correct=True)
    )
    (only,) = await _run_ids(client, evaluation)
    shutil.rmtree(rig.traces)

    shown = await _answer(client, evaluation, only)

    assert shown["record"] is None
    assert shown["request"] == QUESTION
    await _write(client, evaluation, only, correct=False)


async def _until_waiting_or_done(database: ScopedDatabase, sent: asyncio.Task[object]) -> None:
    """보낸 요청이 데이터베이스의 잠금을 기다리거나 끝날 때까지 기다린다."""
    waiting = (
        "SELECT count(*) FROM pg_stat_activity "
        f"WHERE datname = '{database.name}' AND wait_event_type = 'Lock'"
    )
    async with asyncio.timeout(10):
        while not sent.done() and await strings(database, waiting) == ["0"]:
            await asyncio.sleep(0.05)


async def _finished_with_one(rig: Rig, client: AsyncClient) -> tuple[str, str]:
    evaluation = await _finished(
        rig, client, [_judged_item("a")], _answering("1년"), verdict(correct=True)
    )
    (only,) = await _run_ids(client, evaluation)
    return evaluation, only


async def test_지우는_사이에_온_판정은_404다(
    opened: tuple[Rig, AsyncClient],
    database: ScopedDatabase,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    rig, client = opened
    evaluation, only = await _finished_with_one(rig, client)
    remove = JsonlEvaluationTraces.remove
    requests: list[asyncio.Task[Response]] = []

    async def written_while_removing(traces: JsonlEvaluationTraces, removed: UUID) -> None:
        # 지우기가 평가의 줄을 잠근 지금 판정을 보낸다
        requests.append(
            asyncio.create_task(
                client.put(_verdict_path(evaluation, only), json={"correct": False})
            )
        )
        await _until_waiting_or_done(database, requests[0])
        await remove(traces, removed)

    monkeypatch.setattr(JsonlEvaluationTraces, "remove", written_while_removing)

    deleted = await client.delete(f"/evaluations/{evaluation}")

    assert deleted.status_code == 204, deleted.text
    assert _message(await requests[0], 404) == "그런 평가가 없다"


async def test_판정을_적는_사이에_온_지우기는_적은_뒤에_지운다(
    opened: tuple[Rig, AsyncClient],
    database: ScopedDatabase,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    rig, client = opened
    evaluation, only = await _finished_with_one(rig, client)
    save = PostgresEvaluationWork.save_verdict
    requests: list[asyncio.Task[Response]] = []

    async def deleted_while_writing(work: PostgresEvaluationWork, written: StoredVerdict) -> None:
        requests.append(asyncio.create_task(client.delete(f"/evaluations/{evaluation}")))
        await _until_waiting_or_done(database, requests[0])
        await save(work, written)

    monkeypatch.setattr(PostgresEvaluationWork, "save_verdict", deleted_while_writing)

    await _write(client, evaluation, only, correct=False)

    assert (await requests[0]).status_code == 204
    assert await strings(database, "SELECT run_id FROM evaluation_verdicts") == []
