"""평가가 도는 동안 바뀐 설정의 알림(answer-eval 명세 "도는 동안 바뀐 설정").

첫째 시험 자리(`tests/evaluation_support.py`)다. 도는 도중의 편집은 고른 모델이 불리는 순간에
넣는다(`HookedModel`). 첫 호출 앞에 고치면 첫 시도의 지문은 옛 것이고 둘째 시도의 지문은 새 것이다.
"""

from __future__ import annotations

from collections.abc import AsyncIterator, Callable
from dataclasses import replace
from pathlib import Path
from typing import TypedDict
from uuid import UUID

import pytest
import pytest_asyncio
from httpx import AsyncClient
from tests.evaluation_support import (
    AUTHORIZATION,
    CHOSEN_MODEL,
    JUDGE_MODEL,
    Rig,
    Watched,
    item,
    judge,
    model,
    rig_and_client,
    says,
    verdict,
)
from tests.fake_doc_search import serving
from tests.test_evaluation_controls_http import HookedModel
from tests.test_evaluation_judging_http import (
    create_set,
    judged_item,
    retried,
    start,
    unreadable,
)
from tools.database_for_tests import ScopedDatabase

PARENTAL = ("parental-leave.docx", "육아휴직은 자녀 1명당 최대 1년까지")


class _Changed(TypedDict):
    changed: int
    total: int


class _Detail(TypedDict):
    state: str
    failed_count: int
    settings_changed: _Changed | None
    judge_changed: _Changed | None


@pytest_asyncio.fixture
async def opened(
    tmp_path: Path, database: ScopedDatabase, monkeypatch: pytest.MonkeyPatch
) -> AsyncIterator[tuple[Rig, AsyncClient]]:
    monkeypatch.setenv("DOC_SEARCH_AUTHORIZATION", AUTHORIZATION)
    folder = tmp_path / "doc-search"
    folder.mkdir()
    with serving(folder, "--expect-authorization", AUTHORIZATION) as server:
        async with rig_and_client(tmp_path, database, server.url) as pair:
            yield pair


def _append(path: str, text: str) -> Callable[[Path], None]:
    def edit(root: Path) -> None:
        file = root / path
        file.write_text(file.read_text(encoding="utf-8") + text, encoding="utf-8")

    return edit


def _replace(path: str, old: str, new: str) -> Callable[[Path], None]:
    def edit(root: Path) -> None:
        file = root / path
        text = file.read_text(encoding="utf-8")
        assert text.count(old) == 1, text
        file.write_text(text.replace(old, new), encoding="utf-8")

    return edit


async def _start_plain(client: AsyncClient, count: int) -> str:
    """판정 기준이 없는 항목 `count`개의 세트로 평가를 시작한다."""
    items = [item(f"i{number}", f"{number}번 질문", PARENTAL) for number in range(count)]
    set_id = await create_set(client, items)
    started = await client.post(
        "/evaluations",
        json={"set_id": set_id, "version": 1, "agent": "assistant", "model": CHOSEN_MODEL},
    )
    assert started.status_code == 202, started.text
    return started.json()["id"]


async def _detail(client: AsyncClient, evaluation: str) -> _Detail:
    response = await client.get(f"/evaluations/{evaluation}")
    assert response.status_code == 200, response.text
    return response.json()


async def _run_editing_after_first(rig: Rig, edit: Callable[[Path], None], count: int) -> None:
    """첫 항목을 도는 동안 `edit`한다."""

    async def change() -> None:
        edit(rig.plugins)

    chosen = HookedModel(
        messages=iter([says("답") for _ in range(count)]),
        hooks={0: change},
    )
    worker, _ = rig.worker(chosen)
    assert await worker.run_next() is True


@pytest.mark.parametrize(
    "edit",
    [
        pytest.param(_append("skills/cite-sources/SKILL.md", "\n한 줄 더.\n"), id="스킬의 글"),
        pytest.param(
            _replace("skills/cite-sources/plugin.toml", 'version = "0.1.0"', 'version = "0.2.0"'),
            id="스킬의 매니페스트",
        ),
        pytest.param(
            _replace("rules.toml", 'ask = ["doc-search:get_document"]', "ask = []"),
            id="에이전트의 규칙",
        ),
        pytest.param(_append("rules.toml", '\n[common]\ndeny = ["send_mail"]\n'), id="공통 규칙"),
        pytest.param(
            _replace("agents/assistant/plugin.toml", "max_turns = 6", "max_turns = 5"),
            id="에이전트의 매니페스트",
        ),
        pytest.param(
            _replace("mcp/doc-search/plugin.toml", 'version = "0.1.0"', 'version = "0.2.0"'),
            id="연결의 매니페스트",
        ),
        pytest.param(
            _replace(f"models/{CHOSEN_MODEL}/plugin.toml", "0.2.0", "0.3.0"),
            id="모델의 매니페스트",
        ),
    ],
)
async def test_도는_동안_설정을_고치면_고친_뒤의_시도_수를_알린다(
    opened: tuple[Rig, AsyncClient], edit: Callable[[Path], None]
) -> None:
    rig, client = opened
    evaluation = await _start_plain(client, 2)
    await _run_editing_after_first(rig, edit, 2)

    after = await _detail(client, evaluation)

    assert after["state"] == "finished"
    assert after["failed_count"] == 0
    assert after["settings_changed"] == {"changed": 1, "total": 2}
    assert after["judge_changed"] is None


@pytest.mark.parametrize(
    "edit",
    [
        pytest.param(
            _replace("rules.toml", 'allow = ["everything:*"]', 'allow = ["everything:add"]'),
            id="다른 에이전트의 표",
        ),
        pytest.param(
            _append("rules.toml", '\n[common]\nallow = ["everything:*"]\n'),
            id="연결에 없는 서버의 공통 줄",
        ),
    ],
)
async def test_그_에이전트에_걸리지_않는_규칙을_고치면_알리지_않는다(
    opened: tuple[Rig, AsyncClient], edit: Callable[[Path], None]
) -> None:
    rig, client = opened
    evaluation = await _start_plain(client, 2)
    await _run_editing_after_first(rig, edit, 2)

    after = await _detail(client, evaluation)

    assert (after["settings_changed"], after["judge_changed"]) == (None, None)


async def test_도는_동안_매니페스트가_깨지면_남은_시도가_바뀐_것으로_든다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    evaluation = await _start_plain(client, 3)
    edit = _append("agents/assistant/plugin.toml", "이건 TOML이 아니다\n")
    await _run_editing_after_first(rig, edit, 1)

    after = await _detail(client, evaluation)

    assert (after["state"], after["failed_count"]) == ("finished", 2)
    assert after["settings_changed"] == {"changed": 2, "total": 3}


async def test_시작한_뒤_돌기_전에_고치면_모든_시도가_바뀐_것이다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    evaluation = await _start_plain(client, 2)
    _append("skills/cite-sources/SKILL.md", "\n한 줄 더.\n")(rig.plugins)
    worker, _ = rig.worker(model(says("답"), says("답")))
    assert await worker.run_next() is True

    assert (await _detail(client, evaluation))["settings_changed"] == {"changed": 2, "total": 2}


async def test_판정_모델의_설정을_고친_뒤_판정만_다시_받으면_그_판정을_알린다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    set_id = await create_set(client, [judged_item("a"), judged_item("b")])
    evaluation = await start(client, set_id)
    first = judge(verdict(correct=True), unreadable(), unreadable())
    worker, _ = rig.worker(model(says("1년"), says("2년")), judging=first)
    assert await worker.run_next() is True
    assert (await _detail(client, evaluation))["judge_changed"] is None

    _replace(f"models/{JUDGE_MODEL}/plugin.toml", "0.2.0", "0.3.0")(rig.plugins)
    await retried(client, evaluation)
    worker, _ = rig.worker(model(), judging=judge(verdict(correct=False)))
    assert await worker.run_next() is True

    after = await _detail(client, evaluation)
    assert after["judge_changed"] == {"changed": 1, "total": 2}
    # 다시 돌린 것은 판정뿐이라 시도는 늘지 않고 설정은 바뀌지 않았다
    assert after["settings_changed"] is None


async def test_판정하지_못한_답은_판정_모델의_설정이_바뀌어도_세지_않는다(
    opened: tuple[Rig, AsyncClient],
) -> None:
    rig, client = opened
    set_id = await create_set(client, [judged_item("a"), judged_item("b")])
    evaluation = await start(client, set_id)

    async def change() -> None:
        _replace(f"models/{JUDGE_MODEL}/plugin.toml", "0.2.0", "0.3.0")(rig.plugins)

    # 첫 판정을 부르는 동안 고쳐, 판정을 받지 못한 둘째 답만 바뀐 지문을 든다
    judging = judge(Watched(change, verdict(correct=True)), unreadable(), unreadable())
    worker, _ = rig.worker(model(says("1년"), says("2년")), judging=judging)
    assert await worker.run_next() is True

    assert (await _detail(client, evaluation))["judge_changed"] is None


async def test_지문이_빈_옛_평가는_알리지_않는다(opened: tuple[Rig, AsyncClient]) -> None:
    rig, client = opened
    set_id = await create_set(client, [judged_item("a")])
    evaluation = await start(client, set_id)
    async with rig.evaluations.transaction() as work:
        record = await work.find_evaluation(UUID(evaluation))
        assert record is not None
        old = replace(record, settings_fingerprint=None, judge_fingerprint=None)
        assert await work.replace_evaluation(old, expected=record.state)
    _append("skills/cite-sources/SKILL.md", "\n한 줄 더.\n")(rig.plugins)
    _replace(f"models/{JUDGE_MODEL}/plugin.toml", "0.2.0", "0.3.0")(rig.plugins)
    worker, _ = rig.worker(model(says("1년")), judging=judge(verdict(correct=True)))
    assert await worker.run_next() is True

    after = await _detail(client, evaluation)

    assert after["state"] == "finished"
    assert (after["settings_changed"], after["judge_changed"]) == (None, None)
