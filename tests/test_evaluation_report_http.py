"""평가 보고서를 세 형식으로 받는 길을 바깥 행동만 본다(answer-eval 14).

도우미는 `tests/evaluation_support.py`다.
"""

from __future__ import annotations

import asyncio
import json
import re
from collections.abc import AsyncIterator, Generator
from html.parser import HTMLParser
from pathlib import Path
from typing import TypedDict
from uuid import UUID

import pytest
import pytest_asyncio
from httpx import AsyncClient, Response
from langchain_core.messages import AIMessage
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
    model,
    rig_and_client,
    says,
    scripted_search,
    search,
    verdict,
)
from tests.fake_doc_search import DocSearchFixture, serving
from tools.database_for_tests import ScopedDatabase

from agent_os.adapters.evaluation_traces import JsonlEvaluationTraces
from agent_os.admin.evaluations import EVALUATION_ABSENT_MESSAGE

PARENTAL = ("parental-leave.docx", "육아휴직은 자녀 1명당 최대 1년까지")
PARENTAL_QUERY = "육아휴직 휴직 기간 자녀 1명당 최대"
GIST = "자녀 1명당 최대 1년까지 쓸 수 있다."
QUESTION = "육아휴직은 얼마나 쓸 수 있나요?"
ANSWER = "자녀 1명당 최대 1년까지 쓸 수 있습니다."
REASON = "요지의 기간을 담았다"
FORMATS = ("html", "markdown", "json")


class _File(TypedDict):
    file_name: str
    media_type: str
    text: str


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


def _judged_item(item_id: str, request: str = QUESTION) -> dict[str, object]:
    return {**item(item_id, request, PARENTAL), "criterion": GIST}


def _answering(*answers: str) -> list[AIMessage]:
    """항목마다 검색 한 번과 답 하나를 하는 에이전트 모델의 턴."""
    return [turn for answer in answers for turn in (search(PARENTAL_QUERY), says(answer))]


async def _new_set(
    client: AsyncClient, items: list[dict[str, object]], *, name: str = "휴가 규정"
) -> str:
    created = await client.post(
        "/evaluation-sets",
        json={"name": name, "settings": {"reading": READING}, "items": items},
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
    name: str = "휴가 규정",
    **body: object,
) -> str:
    """시작해 worker 한 바퀴를 돌린 끝난 평가."""
    evaluation = await _start(client, await _new_set(client, items, name=name), **body)
    worker, _ = rig.worker(model(*turns), judging=judge(*judgments))
    assert await worker.run_next() is True
    return evaluation


async def _report(
    client: AsyncClient, evaluation: str, report_format: str, *, texts: bool = False
) -> _File:
    response = await client.get(
        f"/evaluations/{evaluation}/report",
        params={"format": report_format, "texts": "true" if texts else "false"},
    )
    assert response.status_code == 200, response.text
    return response.json()


async def _two_judged(rig: Rig, client: AsyncClient) -> str:
    """맞음 하나와 틀림 하나가 나오는 끝난 평가."""
    return await _finished(
        rig,
        client,
        [_judged_item("leave-01"), _judged_item("leave-02")],
        _answering(ANSWER, "모르겠습니다."),
        verdict(correct=True, reason=REASON),
        verdict(correct=False, reason="기간이 없다"),
    )


async def test_JSON_보고서의_숫자가_평가_읽기의_숫자와_같다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    evaluation = await _two_judged(rig, client)
    detail = (await client.get(f"/evaluations/{evaluation}")).json()

    file = await _report(client, evaluation, "json")

    assert file["media_type"] == "application/json"
    short = evaluation.replace("-", "")[:8]
    assert re.fullmatch(rf"evaluation-\d{{8}}-\d{{4}}-{short}\.json", file["file_name"])
    body = json.loads(file["text"])
    assert body["format_version"] == 1
    assert body["numbers"] == detail["numbers"]
    assert body["numbers"]["accuracy"] == {"numerator": 1, "denominator": 2}
    assert body["conditions"]["judge_model"] == JUDGE_MODEL
    assert body["texts_included"] is False


async def test_없는_평가는_404이고_끝나지_않은_평가는_409다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    _, client = opened
    absent = await client.get(
        "/evaluations/00000000-0000-0000-0000-000000000000/report", params={"format": "json"}
    )
    assert absent.status_code == 404, absent.text
    assert absent.json()["message"] == EVALUATION_ABSENT_MESSAGE

    waiting = await _start(client, await _new_set(client, [_judged_item("leave-01")]))
    running = await client.get(f"/evaluations/{waiting}/report", params={"format": "json"})

    assert running.status_code == 409, running.text
    assert running.json()["message"] == (
        "기다리는 중이거나 도는 중이거나 중지하는 중인 평가는 내려받지 못한다"
    )


HOSTILE_QUESTION = (
    "![그림](http://evil.test/a.png) [링크](http://evil.test) <script>alert(1)</script>"
)
HOSTILE_ANSWER = "<script>alert(2)</script> | 세로줄 |\n```\n안의 백틱 ```` 넷\n```"
HOSTILE_REASON = '<img src="http://evil.test/b.png"> ![x](http://evil.test/c.png)'
HOSTILE_NAME = '휴가 <img src="http://evil.test/d.png"> | 규정'


async def _hostile(rig: Rig, client: AsyncClient) -> str:
    return await _finished(
        rig,
        client,
        [_judged_item("leave-01", HOSTILE_QUESTION)],
        _answering(HOSTILE_ANSWER),
        verdict(correct=True, reason=HOSTILE_REASON),
        name=HOSTILE_NAME,
    )


class _Page(HTMLParser):
    """HTML의 태그 이름과 속성 이름, 글, 표의 줄(칸의 글)을 모은다."""

    def __init__(self) -> None:
        super().__init__()
        self.tags: set[str] = set()
        self.attributes: set[str] = set()
        self.rows: list[list[str]] = []
        self.text = ""
        self._cell: list[str] | None = None

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.tags.add(tag)
        self.attributes.update(name for name, _ in attrs)
        if tag == "tr":
            self.rows.append([])
        if tag in ("td", "th"):
            self._cell = []

    def handle_endtag(self, tag: str) -> None:
        if tag in ("td", "th") and self._cell is not None:
            self.rows[-1].append("".join(self._cell))
            self._cell = None

    def handle_data(self, data: str) -> None:
        self.text += data
        if self._cell is not None:
            self._cell.append(data)


def _page(text: str) -> _Page:
    page = _Page()
    page.feed(text)
    page.close()
    return page


def _unescaped(markdown: str) -> str:
    return re.sub(r"\\([!-/:-@\[-`{-~])", r"\1", markdown)


def _markdown_rows(markdown: str) -> list[list[str]]:
    """표의 줄마다 칸의 글. 이스케이프한 세로줄에서는 나누지 않고 구분 줄은 뺀다."""
    rows = [
        [_unescaped(cell.strip()) for cell in re.split(r"(?<!\\)\|", line)[1:-1]]
        for line in markdown.splitlines()
        if line.startswith("| ")
    ]
    return [row for row in rows if set(row) != {"---"}]


def _outside_fences(markdown: str) -> str:
    """답을 넣은 울타리 밖의 글."""
    kept: list[str] = []
    fence = ""
    for line in markdown.split("\n"):
        if fence:
            if line == fence:
                fence = ""
        elif re.fullmatch(r"`{3,}", line):
            fence = line
        else:
            kept.append(line)
    assert not fence, "닫히지 않은 울타리"
    return "\n".join(kept)


async def test_세_형식의_숫자가_같다(opened: tuple[Rig, AsyncClient]) -> None:
    rig, client = opened
    evaluation = await _two_judged(rig, client)

    body = json.loads((await _report(client, evaluation, "json"))["text"])
    html_file = await _report(client, evaluation, "html")
    markdown_file = await _report(client, evaluation, "markdown")

    assert html_file["media_type"] == "text/html"
    assert html_file["file_name"].endswith(".html")
    assert markdown_file["media_type"] == "text/markdown"
    assert markdown_file["file_name"].endswith(".md")
    rows = _page(html_file["text"]).rows
    assert rows == _markdown_rows(markdown_file["text"])
    values = {row[0]: row[1] for row in rows if len(row) == 3}
    numbers = body["numbers"]
    assert numbers["accuracy"] == {"numerator": 1, "denominator": 2}
    assert values["정답률"] == "1 / 2 (50%)"
    hit = numbers["search_hit"]
    assert values["검색 적중"].startswith(f"{hit['first'] + hit['later']} / {hit['denominator']}")
    assert values["토큰"] == f"{numbers['input_tokens'] + numbers['output_tokens']:,}"
    seen = _page(html_file["text"]).text
    assert f"판정 모델 {JUDGE_MODEL}의 판정이다" in seen
    assert "모델이 판정 2개, 사람이 본 것 0개, 판정 없음 0개" in seen
    assert "모델 서버와 도구 서버에 붙는 시간이 들어 있다" in seen
    assert "에이전트의 코드와 문서 검색 서버의 문서가 바뀐 것은" in seen


@pytest.mark.parametrize("report_format", FORMATS)
async def test_글을_빼면_질문과_답과_검색어가_어디에도_없다(
    opened: tuple[Rig, AsyncClient], report_format: str
) -> None:
    rig, client = opened
    evaluation = await _two_judged(rig, client)

    text = _unescaped((await _report(client, evaluation, report_format))["text"])

    assert "leave-01" in text
    for hidden in (QUESTION, ANSWER, GIST, REASON, PARENTAL_QUERY, PARENTAL[0], "모르겠습니다"):
        assert hidden not in text


@pytest.mark.parametrize("report_format", FORMATS)
async def test_글을_실으면_질문과_답과_요지와_까닭이_실린다(
    opened: tuple[Rig, AsyncClient], report_format: str
) -> None:
    rig, client = opened
    evaluation = await _two_judged(rig, client)

    text = _unescaped((await _report(client, evaluation, report_format, texts=True))["text"])

    for shown in (QUESTION, ANSWER, GIST, REASON, PARENTAL[0]):
        assert shown in text
    # 검색어는 JSON에만 있고 조각의 본문은 어디에도 없다
    assert (PARENTAL_QUERY in text) == (report_format == "json")
    assert "사용할 수 있다." not in text


async def test_글을_실은_JSON에는_검색_인자와_검색이_준_문서가_있다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    evaluation = await _two_judged(rig, client)

    body = json.loads((await _report(client, evaluation, "json", texts=True))["text"])

    (search_call,) = body["items"][0]["rounds"][0]["texts"]["searches"]
    assert search_call["args"]["query"] == PARENTAL_QUERY
    assert PARENTAL[0] in search_call["documents"]


async def test_HTML에는_바깥에서_온_태그가_글자로만_남는다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    evaluation = await _hostile(rig, client)
    allowed = set(
        "html head meta title style body h1 h2 h3 h4 p br table thead tbody tr th td pre".split()
    )

    for texts in (False, True):
        text = (await _report(client, evaluation, "html", texts=texts))["text"]
        page = _page(text)
        assert page.tags <= allowed
        assert page.attributes <= {"lang", "charset", "http-equiv", "content", "name"}
        assert HOSTILE_NAME in page.text
        assert "@import" not in text and "url(" not in text
    assert HOSTILE_QUESTION in page.text
    assert HOSTILE_REASON in page.text
    assert HOSTILE_ANSWER in page.text


async def test_마크다운에서_그림과_링크와_태그가_글자로_남는다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    evaluation = await _hostile(rig, client)

    text = (await _report(client, evaluation, "markdown", texts=True))["text"]

    outside = _outside_fences(text)
    assert r"\!\[그림\]\(http\:\/\/evil\.test\/a\.png\)" in outside
    assert r"\<img src\=\"http\:\/\/evil\.test\/b\.png\"\>" in outside
    for alive in ("![", "](", "http://"):
        assert alive not in outside
    # 역슬래시 없는 `<`는 제품이 줄바꿈 자리에 넣은 `<br>`뿐이다
    assert set(re.findall(r"(?<!\\)<[a-z/]*>?", outside)) <= {"<br>"}
    assert r"휴가 \<img" in outside and r"\| 규정" in outside
    # 답은 그 안의 백틱보다 긴 울타리에 그대로 들어간다
    assert f"`````\n{HOSTILE_ANSWER}\n`````" in text


async def test_중단된_평가는_비율_없이_멈춘_자리를_맨_위에_적는다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    items = [_judged_item(f"leave-0{number}") for number in (1, 2, 3)]
    evaluation = await _start(client, await _new_set(client, items))

    async def stop() -> None:
        stopped = await client.post(f"/evaluations/{evaluation}/stop")
        assert stopped.status_code == 202, stopped.text

    worker, _ = rig.worker(
        model(*_answering(ANSWER, ANSWER)),
        judging=judge(verdict(correct=True), Watched(stop, verdict(correct=True))),
    )
    with live_worker(rig):
        assert await worker.run_next() is True

    body = json.loads((await _report(client, evaluation, "json", texts=True))["text"])
    markdown = (await _report(client, evaluation, "markdown"))["text"]

    assert body["state"] == "interrupted"
    assert body["stopped_at"] == {"finished": 2, "total": 3}
    assert body["numbers"]["accuracy"] is None
    assert body["numbers"]["search_hit"] is None
    assert body["items"][2]["rounds"][0]["status"] == "not_run"
    assert body["items"][2]["texts"]["request"] == QUESTION
    head = markdown.split("## ")[0]
    assert "3개 가운데 2개에서 멈췄다" in _unescaped(head)
    assert "운영자가 중지했다" in head
    # 돌지 않은 자리까지 더해 판정 없음의 내역이 합과 맞는다
    assert "판정 없음 1개(답 없음 0개, 판정하지 못함 0개, 아직 판정을 받지 않음 1개)" in _unescaped(
        markdown
    )
    assert "%" not in markdown


async def test_기록이_없거나_깨진_실행은_글의_자리에_그렇게_적는다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    evaluation = await _two_judged(rig, client)
    answers = (await client.get(f"/evaluations/{evaluation}/answers")).json()["answers"]
    folder = rig.traces / "evaluations" / evaluation
    (folder / f"{answers[0]['run_id']}.jsonl").unlink()
    (folder / f"{answers[1]['run_id']}.jsonl").write_bytes(b"not json\n")

    body = json.loads((await _report(client, evaluation, "json", texts=True))["text"])

    first, second = (one["rounds"][0]["texts"] for one in body["items"])
    assert first["record_note"] == "이 실행의 기록이 없다"
    assert second["record_note"] == "이 실행의 기록을 읽을 수 없다"
    assert first["answer"] is None and second["answer"] is None
    assert body["numbers"]["accuracy"] == {"numerator": 1, "denominator": 2}


async def test_사람의_판정은_계정과_까닭과_함께_실린다(opened: tuple[Rig, AsyncClient]) -> None:
    rig, client = opened
    evaluation = await _two_judged(rig, client)
    answers = (await client.get(f"/evaluations/{evaluation}/answers")).json()["answers"]
    saved = await client.put(
        f"/evaluations/{evaluation}/answers/{answers[1]['run_id']}/verdict",
        json={"correct": True, "reason": "사람이 보니 맞다"},
    )
    assert saved.status_code == 204, saved.text

    body = json.loads((await _report(client, evaluation, "json", texts=True))["text"])

    found = body["items"][1]["rounds"][0]
    assert (found["verdict"]["correct"], found["verdict"]["by"]) == (True, "human")
    assert found["verdict"]["name"] == OPERATOR
    assert found["texts"]["human_reason"] == "사람이 보니 맞다"
    assert body["numbers"]["accuracy"] == {"numerator": 2, "denominator": 2}


async def test_도구_실패인_자리는_세지_않는다고_적고_여러_회차는_번으로_센다(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> None:
    scripted = {PARENTAL_QUERY: None}
    async with scripted_search(tmp_path, database, monkeypatch, scripted) as (rig, client):
        item_with_phrase = {**_judged_item("leave-01"), "phrases": {"required": ["1년"]}}
        evaluation = await _finished(
            rig,
            client,
            [item_with_phrase],
            _answering("확인하지 못했습니다.", "확인하지 못했습니다."),
            verdict(correct=False),
            verdict(correct=False),
            rounds=2,
        )

        text = (await _report(client, evaluation, "html"))["text"]

    page = _page(text)
    (result,) = {row[3] for row in page.rows if len(row) == 6 and row[0] == "leave-01"}
    assert result == "답 있음, 도구 실패, 적중과 글귀 검사는 세지 않음"
    assert "검색 도구가 실패한 실행 2번은 적중과 글귀 검사에서 빼고 센다." in page.text
    assert "이 가운데 2번은 검색 도구가 실패한 채로 낸 답이다." in page.text
    for wrong in ("번가", "번는", "개이 ", "개은 "):
        assert wrong not in page.text


async def test_도구_실패만_다시_돌린_평가는_실패한_자리가_0개였다고_세지_않는다(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> None:
    down = "지금 실패하는 검색"
    async with scripted_search(tmp_path, database, monkeypatch, {down: None}) as (rig, client):
        evaluation = await _finished(
            rig,
            client,
            [_judged_item("leave-01")],
            [search(down), says("확인하지 못했습니다.")],
            verdict(correct=False),
        )
        retried = await client.post(f"/evaluations/{evaluation}/retry")
        assert retried.status_code == 202, retried.text
        worker, _ = rig.worker(model(*_answering(ANSWER)), judging=judge(verdict(correct=True)))
        assert await worker.run_next() is True

        text = (await _report(client, evaluation, "html"))["text"]

    page = _page(text)
    assert "처음에 실패한 것은 없고 1번 다시 돌렸다." in page.text
    assert "처음에 0개" not in page.text


async def test_보고서를_짓는_도중에_평가가_지워지면_404다(
    opened: tuple[Rig, AsyncClient], monkeypatch: pytest.MonkeyPatch
) -> None:
    rig, client = opened
    evaluation = await _two_judged(rig, client)
    pending: list[asyncio.Task[Response]] = []
    remove = JsonlEvaluationTraces.remove

    async def remove_then_report(traces: JsonlEvaluationTraces, evaluation_id: UUID) -> None:
        await remove(traces, evaluation_id)
        # 기록은 지워졌고 지우기는 아직 커밋하지 않았다
        request = client.get(
            f"/evaluations/{evaluation}/report", params={"format": "json", "texts": "true"}
        )
        pending.append(asyncio.create_task(request))
        await asyncio.wait(pending, timeout=1)

    monkeypatch.setattr(JsonlEvaluationTraces, "remove", remove_then_report)

    deleted = await client.delete(f"/evaluations/{evaluation}")
    report = await pending[0]

    assert deleted.status_code == 204, deleted.text
    assert report.status_code == 404, report.text
    assert report.json()["message"] == EVALUATION_ABSENT_MESSAGE
