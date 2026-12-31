"""평가 둘을 견주고 그 보고서를 받는 길을 바깥 행동만 본다(answer-eval 15).

첫째 시험 자리(`tests/evaluation_support.py`)다. 평가를 하나씩 시작해 worker 한 바퀴를 돌린 뒤
`GET /evaluation-comparison`으로 견준다.
"""

from __future__ import annotations

import json
import re
from collections.abc import AsyncIterator, Generator
from pathlib import Path
from typing import TypedDict

import pytest
import pytest_asyncio
from httpx import AsyncClient
from langchain_core.messages import AIMessage
from tests.evaluation_support import (
    AUTHORIZATION,
    CHOSEN_MODEL,
    DEFAULT_MODEL,
    JUDGE_MODEL,
    READING,
    Rig,
    item,
    judge,
    model,
    rig_and_client,
    says,
    scripted_search,
    search,
    verdict,
)
from tests.fake_doc_search import DocSearchFixture, serving
from tests.fake_models import FakeModels
from tests.report_pages import markdown_rows, outside_fences, page_of, unescaped
from tests.test_evaluation_judging_http import answering, create_set, judged_item, start
from tools.database_for_tests import ScopedDatabase

from agent_os.admin.evaluations import EVALUATION_ABSENT_MESSAGE

ANSWER = "자녀 1명당 최대 1년까지 쓸 수 있습니다."
PARENTAL = ("parental-leave.docx", "육아휴직은 자녀 1명당 최대 1년까지")


class _Ratio(TypedDict):
    numerator: int
    denominator: int


class _Accuracy(TypedDict):
    numerator: int
    denominator: int
    judged_by_model: int
    judged_by_human: int
    unjudged: int
    no_answer: int
    not_judged: int
    tool_failure_judged: int


class _ComparedAccuracy(TypedDict):
    base: _Accuracy | None
    other: _Accuracy | None
    difference: float | None


class _ComparedRatio(TypedDict):
    base: _Ratio
    other: _Ratio
    difference: float | None


class _ComparedCount(TypedDict):
    base: int
    other: int
    difference: int


class _Numbers(TypedDict):
    accuracy: _ComparedAccuracy
    search_hit: _ComparedRatio
    source_hit: _ComparedRatio
    ungrounded: _ComparedRatio
    failed: _ComparedCount
    duration_ms: _ComparedCount
    tokens: _ComparedCount


class _Outcome(TypedDict):
    good: int
    measured: int
    failed: int


class _Item(TypedDict):
    item_id: str
    type: str | None
    request: str
    base: _Outcome | None
    other: _Outcome | None
    change: str


class _Type(TypedDict):
    type: str | None
    base: _Ratio | None
    other: _Ratio | None


class _Counts(TypedDict):
    all: int
    worse: int
    better: int
    same: int
    incomparable: int


class _Notices(TypedDict):
    version_differs: bool
    judge_differs: bool
    human_verdicts_differ: bool
    tool_failures: bool
    settings_changed: bool


class _RowAccuracy(TypedDict):
    correct: int
    counted: int
    unjudged: int


class _Row(TypedDict):
    id: str
    version: int
    accuracy: _RowAccuracy | None


class _Comparison(TypedDict):
    base: _Row
    other: _Row
    notices: _Notices
    numbers: _Numbers
    types: list[_Type]
    counts: _Counts
    items: list[_Item]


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


async def _run(
    rig: Rig,
    client: AsyncClient,
    set_id: str,
    turns: list[AIMessage],
    *judgments: AIMessage,
    **body: object,
) -> str:
    """시작해 worker 한 바퀴를 돌린 끝난 평가."""
    evaluation = await start(client, set_id, **body)
    worker, _ = rig.worker(model(*turns), judging=judge(*judgments))
    assert await worker.run_next() is True
    return evaluation


async def _compare(client: AsyncClient, base: str, other: str) -> _Comparison:
    response = await client.get("/evaluation-comparison", params={"base": base, "other": other})
    assert response.status_code == 200, response.text
    return response.json()


def _two_judged_items() -> list[dict[str, object]]:
    return [judged_item("leave-01"), judged_item("leave-02")]


async def _better_and_worse(rig: Rig, client: AsyncClient) -> tuple[str, str]:
    """기준은 둘 다 맞고, 견줄 평가는 둘째가 틀린다."""
    set_id = await create_set(client, _two_judged_items())
    base = await _run(
        rig,
        client,
        set_id,
        answering(ANSWER, ANSWER),
        verdict(correct=True),
        verdict(correct=True),
    )
    other = await _run(
        rig,
        client,
        set_id,
        answering(ANSWER, "모르겠습니다."),
        verdict(correct=True),
        verdict(correct=False, ungrounded=True),
    )
    return base, other


async def test_같은_세트의_평가_둘을_숫자와_항목으로_견준다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    base, other = await _better_and_worse(rig, client)

    body = await _compare(client, base, other)

    assert (body["base"]["id"], body["other"]["id"]) == (base, other)
    assert [body[side]["accuracy"] for side in ("base", "other")] == [
        {"correct": 2, "counted": 2, "unjudged": 0},
        {"correct": 1, "counted": 2, "unjudged": 0},
    ]
    numbers = body["numbers"]
    accuracy = numbers["accuracy"]
    assert accuracy["base"] is not None and accuracy["other"] is not None
    assert accuracy["base"] == {
        "numerator": 2,
        "denominator": 2,
        "judged_by_model": 2,
        "judged_by_human": 0,
        "unjudged": 0,
        "no_answer": 0,
        "not_judged": 0,
        "tool_failure_judged": 0,
    }
    assert (accuracy["other"]["numerator"], accuracy["other"]["denominator"]) == (1, 2)
    assert accuracy["difference"] == -0.5
    ungrounded = numbers["ungrounded"]
    assert ungrounded["other"] == {"numerator": 1, "denominator": 2}
    assert ungrounded["difference"] == 0.5
    assert numbers["search_hit"]["base"] == {"numerator": 2, "denominator": 2}
    assert numbers["search_hit"]["difference"] == 0.0
    assert numbers["source_hit"]["base"]["denominator"] == 2
    assert numbers["failed"] == {"base": 0, "other": 0, "difference": 0}
    assert numbers["duration_ms"]["difference"] == (
        numbers["duration_ms"]["other"] - numbers["duration_ms"]["base"]
    )
    assert numbers["tokens"]["difference"] == (
        numbers["tokens"]["other"] - numbers["tokens"]["base"]
    )
    assert [(one["item_id"], one["change"]) for one in body["items"]] == [
        ("leave-02", "worse"),
        ("leave-01", "same"),
    ]
    assert body["items"][0]["base"] == {"good": 1, "measured": 1, "failed": 0}
    assert body["items"][0]["other"] == {"good": 0, "measured": 1, "failed": 0}
    assert body["counts"] == {"all": 2, "worse": 1, "better": 0, "same": 1, "incomparable": 0}
    assert body["notices"] == {
        "version_differs": False,
        "judge_differs": False,
        "human_verdicts_differ": False,
        "tool_failures": False,
        "settings_changed": False,
    }
    assert [one["type"] for one in body["types"]] == ["휴가"]


async def test_기준을_바꾸면_차이의_부호가_뒤집힌다(opened: tuple[Rig, AsyncClient]) -> None:
    rig, client = opened
    base, other = await _better_and_worse(rig, client)

    swapped = await _compare(client, other, base)

    numbers = swapped["numbers"]
    assert (numbers["accuracy"]["difference"], numbers["ungrounded"]["difference"]) == (0.5, -0.5)
    assert [(one["item_id"], one["change"]) for one in swapped["items"]] == [
        ("leave-02", "better"),
        ("leave-01", "same"),
    ]
    assert swapped["counts"]["better"] == 1


async def _set_named(client: AsyncClient, name: str) -> str:
    created = await client.post(
        "/evaluation-sets",
        json={"name": name, "settings": {"reading": READING}, "items": _two_judged_items()},
    )
    assert created.status_code == 201, created.text
    return created.json()["id"]


async def test_없는_평가는_404이고_다른_세트의_평가는_422다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    base, _ = await _better_and_worse(rig, client)
    elsewhere = await _run(
        rig,
        client,
        await _set_named(client, "다른 규정"),
        answering(ANSWER, ANSWER),
        verdict(correct=True),
        verdict(correct=True),
    )

    absent = await client.get(
        "/evaluation-comparison",
        params={"base": base, "other": "00000000-0000-0000-0000-000000000000"},
    )
    different = await client.get(
        "/evaluation-comparison", params={"base": base, "other": elsewhere}
    )

    assert absent.status_code == 404, absent.text
    assert absent.json()["message"] == EVALUATION_ABSENT_MESSAGE
    assert different.status_code == 422, different.text
    assert different.json()["violations"] == [
        {"field": "query.other", "message": "같은 평가 세트로 돌린 평가만 견준다"}
    ]


async def test_돌고_있거나_돌지_않은_자리가_있으면_409다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    base, _ = await _better_and_worse(rig, client)
    waiting = await start(client, (await client.get(f"/evaluations/{base}")).json()["set_id"])

    queued = await client.get("/evaluation-comparison", params={"base": base, "other": waiting})
    stopped = await client.post(f"/evaluations/{waiting}/stop")
    never_ran = await client.get("/evaluation-comparison", params={"base": waiting, "other": base})

    assert queued.status_code == 409, queued.text
    assert queued.json()["message"] == (
        "기다리는 중이거나 도는 중이거나 중지하는 중인 평가는 견주지 못한다"
    )
    assert stopped.status_code == 202, stopped.text
    assert never_ran.status_code == 409, never_ran.text
    assert never_ran.json()["message"] == "한 번도 돌지 않은 자리가 있는 평가는 견주지 못한다"


async def _save_version_2(
    client: AsyncClient, set_id: str, items: list[dict[str, object]], **settings: object
) -> None:
    current = (await client.get(f"/evaluation-sets/{set_id}")).json()
    saved = await client.put(
        f"/evaluation-sets/{set_id}",
        json={
            "base_version": 1,
            "base_name": current["name"],
            "name": current["name"],
            "settings": {**current["settings"], **settings},
            "items": items,
        },
    )
    assert saved.status_code == 200, saved.text


async def test_판이_달라도_견주고_바뀌었거나_한쪽에만_있는_항목은_견줄_수_없다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    set_id = await create_set(
        client,
        [judged_item("leave-01"), judged_item("leave-02"), judged_item("gone-01")],
    )
    three = [verdict(correct=True) for _ in range(3)]
    base = await _run(rig, client, set_id, answering(ANSWER, ANSWER, ANSWER), *three)
    await _save_version_2(
        client,
        set_id,
        [
            judged_item("leave-01"),
            {**judged_item("leave-02"), "criterion": "다른 요지"},
            judged_item("new-01"),
        ],
    )
    other = await _run(
        rig,
        client,
        set_id,
        answering(ANSWER, ANSWER, ANSWER),
        *[verdict(correct=True) for _ in range(3)],
        version=2,
    )

    body = await _compare(client, base, other)

    assert (body["base"]["version"], body["other"]["version"]) == (1, 2)
    assert body["notices"]["version_differs"] is True
    assert [(one["item_id"], one["change"]) for one in body["items"]] == [
        ("leave-01", "same"),
        ("leave-02", "incomparable"),
        ("gone-01", "incomparable"),
        ("new-01", "incomparable"),
    ]
    by_id = {one["item_id"]: one for one in body["items"]}
    assert by_id["gone-01"]["other"] is None
    assert by_id["new-01"]["base"] is None
    assert body["counts"] == {"all": 4, "worse": 0, "better": 0, "same": 1, "incomparable": 3}


async def test_반복_횟수가_다르면_좋은_회차의_비율로_가른다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    set_id = await create_set(client, _two_judged_items())
    base = await _run(
        rig,
        client,
        set_id,
        answering(ANSWER, ANSWER),
        verdict(correct=True),
        verdict(correct=False),
    )
    # 1회차의 두 항목을 모두 돌고 다음 회차로 간다. leave-01은 셋 가운데 둘, leave-02도 둘이 맞다
    judged = (True, False, True, True, False, True)
    other = await _run(
        rig,
        client,
        set_id,
        answering(*[ANSWER] * 6),
        *[verdict(correct=one) for one in judged],
        rounds=3,
    )

    body = await _compare(client, base, other)

    by_id = {one["item_id"]: one for one in body["items"]}
    assert by_id["leave-01"]["other"] == {"good": 2, "measured": 3, "failed": 0}
    assert by_id["leave-01"]["change"] == "worse"
    assert by_id["leave-02"]["other"] == {"good": 2, "measured": 3, "failed": 0}
    assert by_id["leave-02"]["change"] == "better"


def _only(**raised: bool) -> dict[str, bool]:
    quiet = {
        "version_differs": False,
        "judge_differs": False,
        "human_verdicts_differ": False,
        "tool_failures": False,
        "settings_changed": False,
    }
    return {**quiet, **raised}


async def test_판정_모델이_다르면_알린다(opened: tuple[Rig, AsyncClient]) -> None:
    rig, client = opened
    set_id = await create_set(client, _two_judged_items())
    judgments = [verdict(correct=True), verdict(correct=True)]
    base = await _run(rig, client, set_id, answering(ANSWER, ANSWER), *judgments)
    other = await start(client, set_id, judge_model=DEFAULT_MODEL)
    chosen = model(*answering(ANSWER, ANSWER))
    models = FakeModels(
        model(),
        by_name={CHOSEN_MODEL: chosen, DEFAULT_MODEL: judge(*[verdict(correct=True)] * 2)},
    )
    worker, _ = rig.worker(model(), models=models)
    assert await worker.run_next() is True

    body = await _compare(client, base, other)

    assert body["notices"] == _only(judge_differs=True)


async def test_판정_지시문이_다르면_알린다(opened: tuple[Rig, AsyncClient]) -> None:
    rig, client = opened
    items = _two_judged_items()
    set_id = await create_set(client, items)
    judgments = [verdict(correct=True), verdict(correct=True)]
    base = await _run(rig, client, set_id, answering(ANSWER, ANSWER), *judgments)
    await _save_version_2(client, set_id, items, judging_instructions="날짜까지 본다")
    other = await _run(rig, client, set_id, answering(ANSWER, ANSWER), *judgments, version=2)

    body = await _compare(client, base, other)

    assert body["notices"] == _only(version_differs=True, judge_differs=True)


async def test_사람이_본_답의_수가_다르면_알린다(opened: tuple[Rig, AsyncClient]) -> None:
    rig, client = opened
    base, other = await _better_and_worse(rig, client)
    answers = (await client.get(f"/evaluations/{other}/answers")).json()["answers"]
    written = await client.put(
        f"/evaluations/{other}/answers/{answers[1]['run_id']}/verdict", json={"correct": True}
    )
    assert written.status_code == 204, written.text

    body = await _compare(client, base, other)

    assert body["notices"] == _only(human_verdicts_differ=True)
    accuracy = body["numbers"]["accuracy"]["other"]
    assert accuracy is not None
    assert (accuracy["judged_by_model"], accuracy["judged_by_human"]) == (1, 1)
    assert body["other"]["accuracy"] == {"correct": 2, "counted": 2, "unjudged": 0}
    # 사람의 판정으로 센 뒤의 값으로 항목의 바뀜을 가른다
    assert [one["change"] for one in body["items"]] == ["same", "same"]


async def test_도는_동안_설정이_바뀐_평가가_있으면_알린다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    set_id = await create_set(client, _two_judged_items())
    judgments = [verdict(correct=True), verdict(correct=True)]
    base = await _run(rig, client, set_id, answering(ANSWER, ANSWER), *judgments)
    other = await start(client, set_id)
    skill = rig.plugins / "skills" / "cite-sources" / "SKILL.md"
    skill.write_text(skill.read_text(encoding="utf-8") + "\n덧붙인 말\n", encoding="utf-8")
    worker, _ = rig.worker(model(*answering(ANSWER, ANSWER)), judging=judge(*judgments))
    assert await worker.run_next() is True

    body = await _compare(client, base, other)

    assert body["notices"] == _only(settings_changed=True)


async def test_도구_실패가_있으면_알리고_판정_기준이_없는_항목의_그_회차는_뺀다(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> None:
    piece = {
        "key": PARENTAL[0],
        "text": PARENTAL[1],
        "title": "육아휴직",
        "updated_at": "2026-09-01T00:00:00Z",
    }
    script: dict[str, list[dict[str, str]] | None] = {"q-ok": [piece], "q-down": None}
    async with scripted_search(tmp_path, database, monkeypatch, script) as (rig, client):
        set_id = await create_set(client, [item("leave-01", "육아휴직은요?", PARENTAL)])
        base = await _run(rig, client, set_id, [search("q-ok"), says(ANSWER)], judge_model=None)
        other = await _run(rig, client, set_id, [search("q-down"), says(ANSWER)], judge_model=None)

        body = await _compare(client, base, other)

    assert body["notices"] == _only(tool_failures=True)
    assert body["items"][0]["other"] == {"good": 0, "measured": 0, "failed": 0}
    assert body["items"][0]["change"] == "incomparable"
    assert body["numbers"]["accuracy"] == {"base": None, "other": None, "difference": None}


async def test_답이_없는_회차는_좋지_않은_것으로_센다(opened: tuple[Rig, AsyncClient]) -> None:
    rig, client = opened
    set_id = await create_set(client, [judged_item("leave-01")])
    base = await _run(rig, client, set_id, answering(ANSWER), verdict(correct=True))
    # 대본이 비어 있어 모델 호출이 실패한다
    other = await _run(rig, client, set_id, [])

    body = await _compare(client, base, other)

    assert body["items"][0]["other"] == {"good": 0, "measured": 1, "failed": 1}
    assert body["items"][0]["change"] == "worse"
    assert body["numbers"]["failed"] == {"base": 0, "other": 1, "difference": 1}


FORMATS = ("html", "markdown", "json")
GIST = "자녀 1명당 최대 1년까지 쓸 수 있다."
QUESTION = "육아휴직은 얼마나 쓸 수 있나요?"
BASE_REASON = "기준의 까닭이다"
OTHER_REASON = "견줄 평가의 까닭이다"


class _File(TypedDict):
    file_name: str
    media_type: str
    text: str


async def _report(
    client: AsyncClient, base: str, other: str, report_format: str, *, texts: bool = False
) -> _File:
    response = await client.get(
        "/evaluation-comparison/report",
        params={
            "base": base,
            "other": other,
            "format": report_format,
            "texts": "true" if texts else "false",
        },
    )
    assert response.status_code == 200, response.text
    return response.json()


async def _reasoned(rig: Rig, client: AsyncClient) -> tuple[str, str]:
    set_id = await create_set(client, _two_judged_items())
    base = await _run(
        rig,
        client,
        set_id,
        answering(ANSWER, ANSWER),
        verdict(correct=True, reason=BASE_REASON),
        verdict(correct=True, reason=BASE_REASON),
    )
    other = await _run(
        rig,
        client,
        set_id,
        answering(ANSWER, "모르겠습니다."),
        verdict(correct=True, reason=OTHER_REASON),
        verdict(correct=False, reason=OTHER_REASON),
    )
    return base, other


async def test_견준_보고서는_세_형식의_숫자가_견주기의_숫자와_같다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    base, other = await _reasoned(rig, client)
    compared = await _compare(client, base, other)

    files = {one: await _report(client, base, other, one) for one in FORMATS}

    assert [files[one]["media_type"] for one in FORMATS] == [
        "text/html",
        "text/markdown",
        "application/json",
    ]
    short = f"{base.replace('-', '')[:8]}-{other.replace('-', '')[:8]}"
    for one, extension in zip(FORMATS, ("html", "md", "json"), strict=True):
        assert re.fullmatch(
            rf"comparison-\d{{8}}-\d{{4}}-{short}\.{extension}", files[one]["file_name"]
        )
    body = json.loads(files["json"]["text"])
    assert body["format_version"] == 1
    assert body["numbers"] == compared["numbers"]
    assert body["counts"] == compared["counts"]
    assert body["notices"] == compared["notices"]
    assert body["types"] == compared["types"]
    assert [one["change"] for one in body["items"]] == ["worse", "same"]
    assert body["texts_included"] is False
    rows = page_of(files["html"]["text"]).rows
    assert rows == markdown_rows(files["markdown"]["text"])
    cells = {row[0]: row[1:] for row in rows if row}
    accuracy = cells["정답률"]
    assert accuracy[0].startswith("1 / 2 (50%)")
    assert f"판정 모델 {JUDGE_MODEL}" in accuracy[0]
    assert "모델이 판정 2개, 사람이 본 것 0개, 판정 없음 0개" in accuracy[0]
    assert accuracy[1].startswith("2 / 2 (100%)")
    assert accuracy[2] == "50%p 낮다"
    assert cells["검색 적중"] == ["2 / 2 (100%)", "2 / 2 (100%)", "같다"]
    assert cells["실패"] == ["0개", "0개", "같다"]
    assert cells["leave-02"] == ["휴가", "맞음", "틀림", "나빠짐"]
    assert "나빠짐 1개" in page_of(files["html"]["text"]).text
    seen = page_of(files["html"]["text"]).text
    assert "답 없음 0개, 판정하지 못함 0개" in accuracy[0]
    assert "모델 서버와 도구 서버에 붙는 시간이 들어 있다" in seen


@pytest.mark.parametrize("report_format", FORMATS)
async def test_견준_보고서는_글을_빼면_질문과_답이_어디에도_없다(
    opened: tuple[Rig, AsyncClient], report_format: str
) -> None:
    rig, client = opened
    base, other = await _reasoned(rig, client)

    text = unescaped((await _report(client, base, other, report_format))["text"])

    assert "leave-02" in text
    for hidden in (
        QUESTION,
        ANSWER,
        GIST,
        BASE_REASON,
        OTHER_REASON,
        PARENTAL[0],
        "모르겠습니다",
    ):
        assert hidden not in text


@pytest.mark.parametrize("report_format", FORMATS)
async def test_견준_보고서에_글을_실으면_두_평가의_글이_실린다(
    opened: tuple[Rig, AsyncClient], report_format: str
) -> None:
    rig, client = opened
    base, other = await _reasoned(rig, client)

    text = unescaped((await _report(client, base, other, report_format, texts=True))["text"])

    for shown in (QUESTION, ANSWER, GIST, BASE_REASON, OTHER_REASON, PARENTAL[0], "모르겠습니다"):
        assert shown in text


async def test_견준_보고서의_바깥_글은_글자로만_남는다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    hostile = "![그림](http://evil.test/a.png) <script>alert(1)</script> | 세로줄"
    set_id = await create_set(client, [{**judged_item("leave-01"), "request": hostile}])
    reason = '<img src="http://evil.test/b.png">'
    base = await _run(rig, client, set_id, answering(ANSWER), verdict(correct=True, reason=reason))
    other = await _run(
        rig, client, set_id, answering("```\n<script>x</script>"), verdict(correct=True)
    )

    html_text = (await _report(client, base, other, "html", texts=True))["text"]
    markdown = (await _report(client, base, other, "markdown", texts=True))["text"]

    page = page_of(html_text)
    assert not {"script", "img", "a"} & page.tags
    assert hostile in page.text
    outside = outside_fences(markdown)
    assert "<script>" not in outside
    assert "![그림]" not in outside
    assert re.search(r"(?<!\\)<img", outside) is None


async def test_견준_보고서도_견주지_못하는_평가를_거절한다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    base, _ = await _better_and_worse(rig, client)
    elsewhere = await _run(
        rig,
        client,
        await _set_named(client, "다른 규정"),
        answering(ANSWER, ANSWER),
        verdict(correct=True),
        verdict(correct=True),
    )

    # worker는 먼저 줄에 선 것부터 집으므로, 다른 평가를 돌린 뒤에 줄에 세운다
    waiting = await start(client, (await client.get(f"/evaluations/{base}")).json()["set_id"])
    absent = "00000000-0000-0000-0000-000000000000"
    refused = [
        await client.get("/evaluation-comparison/report", params={"base": base, "other": other})
        for other in (absent, elsewhere, waiting)
    ]

    assert [each.status_code for each in refused] == [404, 422, 409]
    assert [each.json()["message"] for each in (refused[0], refused[2])] == [
        EVALUATION_ABSENT_MESSAGE,
        "기다리는 중이거나 도는 중이거나 중지하는 중인 평가는 견주지 못한다",
    ]
    assert refused[1].json()["violations"][0]["field"] == "query.other"
