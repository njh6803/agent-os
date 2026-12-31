"""기본 에이전트(`assistant`)의 모델 호출을 흘려 받으면 글이 언제, 어떤 덩어리로, 어느 턴에서 오는지
실제 모델로 잰다(answer-streaming 설계의 근거).

    ANTHROPIC_API_KEY="$AGENT_OS_ANTHROPIC_KEY" uv run python \\
        .scratch/answer-streaming/probes/answer_pieces_live.py --out <폴더>

공개 문서의 실제 제목을 실은 가짜 검색 서버(`.scratch/answer-eval/probes/public_docs_server.py`)를
띄우고, 저장소의 `plugins/` 를 임시 폴더에 복사해 `doc-search` 의 주소만 그 서버로 바꾼 뒤 core 의
`run()` 을 그대로 부른다. 제품과 다른 것은 하나다. `core/run.py` 가 부르는 `model_caller` 를 이
파일의 `streaming_caller` 로 바꿔, `ainvoke` 대신 `astream` 으로 받고 조각마다 받은 시각을 적는다.
모은 조각을 더한 메시지를 돌려주므로 루프와 기록과 에이전트는 제품의 코드 그대로다.

재는 것은 둘이다.

- 도구를 부른 턴의 글. 모델이 도구를 부르는 응답에 글을 함께 적는지, 적는다면 무엇을 적는지. 그 글은
  지금 최종 사용자에게 보이지 않는다. 답을 쓰는 대로 보이면 도구를 부를지 알기 전에 먼저 흐른다.
- 마지막 턴의 글. 모델을 부른 때부터 첫 글자까지와 끝까지의 시간, 조각의 수와 간격과 크기.

표지는 넷이다. 실행이 `run_finished` 로 끝났다. 검색이 한 번이라도 성공했다. 마지막 턴에서 글이 든
조각이 둘 이상 왔다(한 덩어리로 왔으면 흘려 받은 것이 아니다). 마지막 턴의 조각을 이은 글이 실행의
출력과 글자 그대로 같다. 하나라도 어긋난 회차는 측정이 아니다.

못 보는 것. 문서 조각이 구절 하나라 실제 서버의 것보다 짧다. 모델은 모두 Anthropic 의 것이라 로컬
모델이 도구를 부르며 글을 적는지는 재지 않는다. 시간에는 이 컨테이너에서 API 까지의 네트워크 시간이
든다.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import shutil
import statistics
import sys
import tempfile
import time
from collections.abc import Sequence
from contextvars import ContextVar
from dataclasses import asdict, dataclass, field
from pathlib import Path

from langchain_core.messages import AIMessage, AIMessageChunk, BaseMessage
from langchain_core.messages.utils import message_chunk_to_message

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
DOCS_PROBES = REPO / ".scratch" / "answer-eval" / "probes"
sys.path.insert(0, str(REPO))
sys.path.insert(0, str(DOCS_PROBES))

from public_docs_server import QUESTIONS, Question  # noqa: E402
from tests.mcp_http import HttpFixture  # noqa: E402
from tools.probe_kit import Rounds  # noqa: E402

from agent_os.adapters.clock import SystemClock  # noqa: E402
from agent_os.adapters.filesystem import FilesystemPlugins  # noqa: E402
from agent_os.adapters.jsonl import JsonlTrace  # noqa: E402
from agent_os.adapters.mcp import McpTools  # noqa: E402
from agent_os.adapters.models import ManifestModels  # noqa: E402
from agent_os.core import run as run_module  # noqa: E402
from agent_os.core.loop import ModelCaller, _bind  # noqa: E402
from agent_os.core.ports import ChatModel, ToolSpec  # noqa: E402
from agent_os.core.run import NoLoginCheck, run  # noqa: E402
from agent_os.sdk import (  # noqa: E402
    AgentName,
    Event,
    PluginName,
    Principal,
    RunFinished,
    ToolCalled,
)

MODELS = (
    "claude-haiku-5-5",
    "claude-sonnet-5-6",
    "claude-opus-5",
    "claude-opus-5-5",
    "claude-opus-5-6",
)
ASKED = ("labr-24", "priv-23", "radi-09", "none-01", "cons-04")
TWO_PARTS = Question(
    "two-01",
    "상가 세입자가 계약갱신을 요구할 수 있는 전체 기간의 상한과, 해마다 최저임금 결정을 마쳐야 "
    "하는 시한을 둘 다 알려 주세요.",
    "10년, 매년 8월 5일.",
    ("shop-lease-act.hwpx", "minimum-wage-act.hwpx"),
    (("10년", "5년"),),
    ("10년", "8월 5일"),
)
DOC_SEARCH_LINE = 'url = "http://rag-engine:8000/mcp"'
VARIABLE = "DOC_SEARCH_AUTHORIZATION"
AUTHORIZATION = "Bearer answer-streaming-probe-token"
AT_ONCE = 5


@dataclass
class Turn:
    """모델을 한 번 부른 것. 시각은 부른 때부터 잰 초다."""

    pieces: list[tuple[float, str]] = field(default_factory=list[tuple[float, str]])
    first_tool_piece: float | None = None
    tool_calls: int = 0
    seconds: float = 0.0

    @property
    def text(self) -> str:
        return "".join(text for _, text in self.pieces)


@dataclass
class Outcome:
    question: str
    model: str
    turns: list[Turn]
    output: str
    ending: str
    searches: int


TURNS: ContextVar[list[Turn]] = ContextVar("turns")


def streaming_caller(model: ChatModel, specs: Sequence[ToolSpec]) -> ModelCaller:
    """`core/loop.py` 의 `model_caller` 와 같은 자리. 흘려 받아 적고, 더한 메시지를 돌려준다."""
    bound = _bind(model, specs)

    async def invoke(messages: Sequence[BaseMessage]) -> AIMessage:
        turn = Turn()
        TURNS.get().append(turn)
        started = time.monotonic()
        total: AIMessageChunk | None = None
        async for chunk in bound.astream(messages):
            assert isinstance(chunk, AIMessageChunk)
            now = round(time.monotonic() - started, 3)
            if chunk.text:
                turn.pieces.append((now, chunk.text))
            if chunk.tool_call_chunks and turn.first_tool_piece is None:
                turn.first_tool_piece = now
            total = chunk if total is None else total + chunk
        turn.seconds = round(time.monotonic() - started, 3)
        assert total is not None
        message = message_chunk_to_message(total)
        assert isinstance(message, AIMessage)
        turn.tool_calls = len(message.tool_calls)
        return message

    return invoke


async def ask(question: Question, model: str, root: Path, traces: Path) -> Outcome:
    turns: list[Turn] = []
    TURNS.set(turns)
    events: list[Event] = []
    async for event in run(
        AgentName("assistant"),
        question.text,
        Principal("answer-streaming-probe"),
        login=NoLoginCheck(),
        default_model=PluginName(model),
        plugins=FilesystemPlugins(root),
        models=ManifestModels(),
        tools=McpTools(),
        trace=JsonlTrace(traces),
        clock=SystemClock(),
    ):
        events.append(event)
    last = events[-1]
    return Outcome(
        question=question.id,
        model=model,
        turns=turns,
        output=last.output if isinstance(last, RunFinished) else "",
        ending=last.type,
        searches=sum(isinstance(e, ToolCalled) and e.tool == "search" and e.ok for e in events),
    )


def plugins_for(url: str, folder: Path) -> Path:
    root = folder / "plugins"
    shutil.copytree(REPO / "plugins", root)
    manifest = root / "mcp" / "doc-search" / "plugin.toml"
    written = manifest.read_text(encoding="utf-8")
    assert written.count(DOC_SEARCH_LINE) == 1
    manifest.write_text(written.replace(DOC_SEARCH_LINE, f'url = "{url}"'), encoding="utf-8")
    return root


def missing_mark(outcome: Outcome) -> str:
    """측정이 아닌 까닭. 빈 글이면 측정이다."""
    if outcome.ending != "run_finished":
        return f"끝이 {outcome.ending}"
    if outcome.searches == 0:
        return "검색이 성공한 적이 없다"
    if len(outcome.turns[-1].pieces) < 2:
        return "마지막 턴의 글이 한 덩어리로 왔다"
    if outcome.turns[-1].text != outcome.output:
        return "이은 글이 출력과 다르다"
    return ""


def report(outcomes: Sequence[Outcome]) -> None:
    for model in dict.fromkeys(outcome.model for outcome in outcomes):
        mine = [outcome for outcome in outcomes if outcome.model == model]
        tool_turns = [turn for outcome in mine for turn in outcome.turns if turn.tool_calls]
        spoke = [turn for turn in tool_turns if turn.text.strip()]
        print(f"[{model}] 실행 {len(mine)}")
        print(f"  도구를 부른 턴 {len(tool_turns)}, 그 가운데 글이 든 턴 {len(spoke)}")
        for turn in spoke:
            print(f"    글 {len(turn.text)}자: {turn.text.strip()[:90]!r}")
        finals = [outcome.turns[-1] for outcome in mine]
        firsts = [turn.pieces[0][0] for turn in finals]
        spans = [turn.seconds - turn.pieces[0][0] for turn in finals]
        sizes = [len(text) for turn in finals for _, text in turn.pieces]
        gaps = [
            after[0] - before[0]
            for turn in finals
            for before, after in zip(turn.pieces, turn.pieces[1:], strict=False)
        ]
        print(
            f"  마지막 턴: 첫 글자까지 {statistics.median(firsts):.2f}초(가운데), 첫 글자부터 "
            f"끝까지 {statistics.median(spans):.2f}초(가운데) {max(spans):.2f}초(최대), 조각 "
            f"{statistics.median(len(turn.pieces) for turn in finals):.0f}개(가운데), 조각 하나 "
            f"{statistics.median(sizes):.0f}자(가운데) {max(sizes)}자(최대), 간격 "
            f"{statistics.median(gaps):.3f}초(가운데) {max(gaps):.2f}초(최대)"
        )


async def main_async(out: Path, models: Sequence[str]) -> int:
    out.mkdir(parents=True, exist_ok=True)
    rounds = Rounds()
    os.environ[VARIABLE] = AUTHORIZATION
    vars(run_module)["model_caller"] = streaming_caller
    by_id = {question.id: question for question in QUESTIONS}
    questions = [*(by_id[name] for name in ASKED), TWO_PARTS]
    gate = asyncio.Semaphore(AT_ONCE)
    measured: list[Outcome] = []
    kept: list[Outcome] = []
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as name:
        folder = Path(name)
        server = HttpFixture(
            folder,
            "--expect-authorization",
            AUTHORIZATION,
            server=DOCS_PROBES / "public_docs_server.py",
        )
        try:
            server.wait_ready()
            root = plugins_for(server.url, folder)

            async def one(question: Question, model: str) -> None:
                async with gate:
                    with rounds.round(f"{model} {question.id}") as slot:
                        outcome = await ask(question, model, root, folder / "traces")
                        kept.append(outcome)
                        reason = missing_mark(outcome)
                        slot.mark(measured=not reason, result=reason or "흘려 받았다")
                        if not reason:
                            measured.append(outcome)

            await asyncio.gather(
                *(
                    asyncio.create_task(one(question, model))
                    for model in models
                    for question in questions
                )
            )
        finally:
            server.stop()
            (out / "outcomes.json").write_text(
                json.dumps([asdict(row) for row in kept], ensure_ascii=False, indent=1),
                encoding="utf-8",
            )
    if measured:
        report(sorted(measured, key=lambda row: (models.index(row.model), row.question)))
    print(rounds.summary())
    return rounds.exit_code()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--models", default=",".join(MODELS))
    given = parser.parse_args()
    return asyncio.run(main_async(given.out, given.models.split(",")))


if __name__ == "__main__":
    sys.exit(main())
