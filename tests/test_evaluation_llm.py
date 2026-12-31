"""실제 모델로 평가 한 번을 돈다(answer-eval 10). 마커는 `llm`이고 손으로 친다.

    uv run --env-file <.env 경로> pytest -m llm tests/test_evaluation_llm.py

worker의 한 바퀴를 시험 안에서 돌린다. 저장소의 기본 에이전트가 가짜 문서 검색 서버의 문서로 질문
셋에 답하고, 같은 모델이 판정한다. 검색과 출처가 적중하는지와 판정 모델의 응답이 읽히는지를 본다.
답이 맞았는지는 단언하지 않는다. 한 번에 0.5달러 안팎이다(어림). 환경에 모델 키가 없으면
skip이 아니라
실패한다(원칙 II).
"""

from __future__ import annotations

import os
import shutil
from collections.abc import AsyncIterator, Generator
from pathlib import Path
from typing import TypedDict

import pytest
import pytest_asyncio
from httpx import AsyncClient
from tests.evaluation_support import AUTHORIZATION, READING, WORKER_USER, Rig, item, rig_and_client
from tests.fake_doc_search import DocSearchFixture, serving
from tools.database_for_tests import ScopedDatabase

from agent_os.adapters.clock import SystemClock
from agent_os.adapters.evaluation_traces import JsonlEvaluationTraces
from agent_os.adapters.filesystem import FilesystemPlugins
from agent_os.adapters.mcp import McpTools
from agent_os.adapters.models import ManifestModels
from agent_os.http.permissions import approval_check
from agent_os.sdk import Principal
from agent_os.worker.runner import Worker

pytestmark = pytest.mark.llm

REPO_ROOT = Path(__file__).resolve().parents[1]
MODEL = "claude-opus-5"
KEY = "ANTHROPIC_API_KEY"
# 질문, 가짜 검색 서버의 문서, 그 문서의 근거 구절, 기대하는 답의 요지
QUESTIONS = (
    (
        "parental",
        "육아휴직은 자녀 1명당 최대 몇 년까지 쓸 수 있어?",
        ("parental-leave.docx", "자녀 1명당 최대 1년까지"),
        "자녀 1명당 최대 1년까지 쓸 수 있다.",
    ),
    (
        "annual",
        "1년간 80퍼센트 이상 출근한 직원은 연차휴가가 며칠 생겨?",
        ("annual-leave.pdf", "15일의 연차휴가를 부여한다"),
        "15일의 연차휴가가 생긴다.",
    ),
    (
        "travel",
        "국내 출장 숙박비 상한은 얼마야?",
        ("travel-expense.pdf", "1박당 8만원을 상한으로"),
        "1박당 8만원까지 실비를 지급한다.",
    ),
)


class _Verdict(TypedDict):
    correct: bool
    ungrounded: bool | None
    reason: str


class _Evidence(TypedDict):
    search: int | None
    found: int


class _Round(TypedDict):
    answered: bool | None
    evidence: _Evidence | None
    source: str | None
    verdict: _Verdict | None
    unjudged_reason: str | None


class _Item(TypedDict):
    item_id: str
    rounds: list[_Round]


@pytest.fixture(autouse=True)
def model_key() -> None:
    # assert로 쓰면 실패 출력에 os.environ 전체가 실린다(대기열 463)
    if not os.environ.get(KEY):
        pytest.fail(f"{KEY} 가 없다. .env 를 확인한다", pytrace=False)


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
        shutil.copytree(
            REPO_ROOT / "plugins" / "models" / MODEL, pair[0].plugins / "models" / MODEL
        )
        yield pair


async def test_실제_모델로_검색과_출처가_적중하고_판정_모델의_응답이_읽힌다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    items = [
        {**item(item_id, question, evidence), "criterion": criterion}
        for item_id, question, evidence, criterion in QUESTIONS
    ]
    created = await client.post(
        "/evaluation-sets",
        json={"name": "실제 모델", "settings": {"reading": READING}, "items": items},
    )
    assert created.status_code == 201, created.text
    body = {
        "set_id": created.json()["id"],
        "version": 1,
        "agent": "assistant",
        "model": MODEL,
        "judge_model": MODEL,
    }
    started = await client.post("/evaluations", json=body)
    assert started.status_code == 202, started.text
    worker = Worker(
        principal=Principal(WORKER_USER),
        plugins=FilesystemPlugins(rig.plugins),
        models=ManifestModels(),
        tools=McpTools(),
        clock=SystemClock(),
        evaluations=rig.evaluations,
        traces=JsonlEvaluationTraces(rig.traces),
        run_timeout_seconds=None,
        may_decide=approval_check(rig.accounts),
        log=rig.log.append,
    )

    assert await worker.run_next() is True

    evaluation = started.json()["id"]
    detail = (await client.get(f"/evaluations/{evaluation}")).json()
    assert detail["state"] == "finished", rig.log
    page: list[_Item] = (await client.get(f"/evaluations/{evaluation}/items")).json()["items"]
    assert [one["item_id"] for one in page] == [item_id for item_id, *_ in QUESTIONS]
    for one in page:
        (round_,) = one["rounds"]
        assert round_["answered"] is True, (one["item_id"], rig.log)
        evidence = round_["evidence"]
        assert evidence is not None and evidence["found"] == 1, one
        assert round_["source"] == "hit", one
        assert round_["unjudged_reason"] is None, one
        assert round_["verdict"] is not None and round_["verdict"]["reason"], one
    assert detail["numbers"]["accuracy"]["denominator"] == len(QUESTIONS)
