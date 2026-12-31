"""답을 글로 받을 때와 구조화된 출력으로 받을 때를 실제 모델로 견준다(answer-streaming 설계의 근거).

    ANTHROPIC_API_KEY="$AGENT_OS_ANTHROPIC_KEY" uv run python \\
        .scratch/answer-streaming/probes/answer_shape_live.py --out <폴더>

`answer_pieces_live.py` 와 같은 질문 여섯, 같은 가짜 검색 서버, 같은 core 의 `run()` 이다. 다른 것은
답의 모양 셋이다.

- `text`: 지금 제품. 스킬 `cite-sources` 그대로이고 모델이 글로 답한다.
- `tool`: 답을 도구 `answer` 의 인자로 받는다. 칸은 `text`(본문)와 `sources`(출처의 목록)다. 도구에
  `eager_input_streaming` 을 켜 인자가 쓰는 대로 오게 한다.
- `json`: 답을 JSON 스키마로 고정한 글로 받는다(`output_config.format`). 칸은 `tool` 과 같다.

뒤의 둘은 스킬의 "답의 모양"과 "근거가 없을 때" 두 절만 그 모양에 맞게 바꾼 사본을 쓴다. 받은 칸은
지금 제품의 답과 같은 글(본문, "출처" 줄, 번호 목록)로 엮어 돌려주므로 실행의 출력으로 견줄 수 있다.

내는 값. 질문을 보낸 때부터 본문의 첫 글자가 보일 때까지와 답이 끝날 때까지의 시간, 시킨 모양을 지킨
회차의 수, 맞는 답에 있어야 할 낱말이 든 회차의 수, 출처 제목이 검색 결과의 제목과 글자까지
같은지다. 본문의 첫 글자는 화면에 보일 수 있게 된 때다. 두 구조화 모양에서는 덜 온 JSON 을 풀어
`text` 칸에 글이 처음 들어온 때로 센다.

표지는 셋이다. 실행이 `run_finished` 로 끝났다. 검색이 한 번이라도 성공했다. 마지막 턴에서 본문의
글이 왔다. 본문은 왔는데 도구를 두 번 부르거나 다른 글을 붙인 회차는 측정이고, 시킨 모양을 지키지
않은 것으로 센다.

못 보는 것. 칸이 빠졌거나 `answer` 를 부르지 않고 글로 답한 회차는 모양을 어긴 것이 아니라 측정이
아닌 것으로 빠진다. 그래서 모양을 지킨 수는 측정 아님이 없는 실행에서만 그대로 읽는다. 정한 것보다
칸이 더 있는지는 보지 않는다. 로컬 모델은 재지 않는다. 맞는 낱말이 들었는지는 답이 맞는지의
어림이다. 문서 조각이 구절 하나라 실제보다 짧다. 모델마다 질문 하나를 한 번씩만 돌린다.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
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
from langchain_core.utils.json import parse_partial_json

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from answer_pieces_live import (  # noqa: E402
    ASKED,
    AUTHORIZATION,
    DOCS_PROBES,
    MODELS,
    TWO_PARTS,
    VARIABLE,
    plugins_for,
)
from public_docs_server import QUESTIONS, Question  # noqa: E402
from tests.mcp_http import HttpFixture  # noqa: E402
from tools.probe_kit import Rounds  # noqa: E402

from agent_os.adapters.clock import SystemClock  # noqa: E402
from agent_os.adapters.filesystem import FilesystemPlugins  # noqa: E402
from agent_os.adapters.jsonl import JsonlTrace  # noqa: E402
from agent_os.adapters.mcp import McpTools  # noqa: E402
from agent_os.adapters.models import ManifestModels  # noqa: E402
from agent_os.core import run as run_module  # noqa: E402
from agent_os.core.loop import ModelCaller, _anthropic_style  # noqa: E402
from agent_os.core.ports import ChatModel, ToolSpec  # noqa: E402
from agent_os.core.run import NoLoginCheck, run  # noqa: E402
from agent_os.sdk import (  # noqa: E402
    AgentName,
    Event,
    LlmCalled,
    PluginName,
    Principal,
    RunFinished,
    ToolCalled,
)

SHAPES = ("text", "tool", "json")
AT_ONCE = 10
NOT_FOUND = "등록된 문서에서 관련 내용을 찾지 못했으니"
# 출처 한 줄에서 제목 뒤에 오는 것. 위치는 없을 수 있다(스킬 `cite-sources` 의 "답의 모양").
AFTER_TITLE = re.compile(r"(?:, .+)? \(갱신일 [^)]*\)")

SCHEMA = {
    "type": "object",
    "properties": {
        "text": {"type": "string", "description": "답의 본문. 마크다운을 써도 된다."},
        "sources": {
            "type": "array",
            "description": "본문의 번호마다 하나씩 적는 출처. 근거가 없으면 빈 배열이다.",
            "items": {
                "type": "object",
                "properties": {
                    "number": {"type": "integer"},
                    "title": {"type": "string"},
                    "location": {"type": "string"},
                    "updated_at": {"type": "string"},
                },
                "required": ["number", "title", "location", "updated_at"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["text", "sources"],
    "additionalProperties": False,
}
HOW = {
    "tool": (
        "- 답은 글로 쓰지 않고 `answer` 도구를 한 번 불러서 낸다. 인사에 답할 때도, 근거가 "
        "없을 때도 같다. `answer`를 부르기 전이나 뒤에 다른 글을 쓰지 않는다. `answer`는 도구 "
        "호출의 횟수에 들지 않는다."
    ),
    "json": "- 답은 `text`와 `sources` 두 칸을 가진 JSON 하나로 낸다. 다른 글을 붙이지 않는다.",
}
STRUCTURED = """\
## 답의 모양

{how}
- `text`에 답의 본문을 적는다. 근거를 쓴 문장의 끝에 `[1]`처럼 번호를 단다. 같은 문서의 같은 \
위치는 같은 번호를 쓴다. 굵게와 목록 같은 마크다운을 써도 된다. "출처" 목록은 `text`에 적지 않는다.
- `sources`에 번호마다 하나씩 출처를 적는다. `title`은 검색 결과의 `title`, `updated_at`은 \
`updated_at`의 날짜 부분(YYYY-MM-DD)을 그대로 옮긴다. `location`은 결과의 `location`에 `page`가 \
있으면 `N쪽`이고, `page`가 null이고 `section`이 비지 않았으면 그 배열의 마지막(가장 안쪽) 제목만 \
적는다. 둘 다 없으면 빈 글로 둔다.

## 근거가 없을 때

검색했는데 질문에 답하는 조각이 없으면 `text`에 아래 한 문장만 그대로 적고 `sources`는 비운다.

    등록된 문서에서 관련 내용을 찾지 못했으니, 다른 표현이나 다른 질문으로 다시 물어봐 주세요.

질문이 둘 이상을 묻는데 일부에만 근거가 있으면 근거가 있는 부분은 출처를 달아 답하고, 나머지는 \
등록된 문서에서 찾지 못했다고 밝힌다. 질문이 묻지 않은 내용은 문서에 있어도 덧붙이지 않는다.
"""


@dataclass
class Watch:
    """실행 하나를 보는 자리. 시각은 질문을 보낸 때부터 잰 초다."""

    shape: str
    started: float = 0.0
    shown: list[tuple[float, int]] = field(default_factory=list[tuple[float, int]])
    ended: float = 0.0
    followed: bool = False
    titles: list[str] = field(default_factory=list[str])


@dataclass
class Outcome:
    question: str
    model: str
    shape: str
    watch: Watch
    output: str
    ending: str
    searches: int
    right: bool
    wrong_titles: int
    output_tokens: int


WATCH: ContextVar[Watch] = ContextVar("watch")


def body_in(raw: str) -> str:
    """덜 온 JSON 의 `text` 칸에 지금까지 들어온 글. 아직 없으면 빈 글."""
    if not raw.strip():
        return ""
    try:
        value = parse_partial_json(raw)
    except ValueError:
        return ""
    text = value.get("text") if isinstance(value, dict) else None
    return text if isinstance(text, str) else ""


def written(fields: object, watch: Watch) -> str:
    """받은 칸을 지금 제품의 답과 같은 글로 엮는다."""
    assert isinstance(fields, dict)
    lines = [str(fields["text"]).strip()]
    sources = fields["sources"]
    assert isinstance(sources, list)
    if sources:
        lines += ["", "출처"]
    for source in sources:
        assert isinstance(source, dict)
        watch.titles.append(str(source["title"]))
        place = f", {source['location']}" if source["location"] else ""
        lines.append(
            f"{source['number']}. {source['title']}{place} (갱신일 {source['updated_at']})"
        )
    return "\n".join(lines)


def shaped_caller(model: ChatModel, specs: Sequence[ToolSpec]) -> ModelCaller:
    """`core/loop.py` 의 `model_caller` 와 같은 자리. 모양에 맞게 도구나 스키마를 붙여 흘려
    받는다."""
    watch = WATCH.get()
    tools = [_anthropic_style(spec) for spec in specs]
    if watch.shape == "tool":
        tools.append(
            {
                "name": "answer",
                "description": "최종 답을 낸다. 답은 이 도구로만 낸다.",
                "input_schema": SCHEMA,
                "eager_input_streaming": True,
            }
        )
    bound = model.bind_tools(tools)
    if watch.shape == "json":
        bound = bound.bind(output_config={"format": {"type": "json_schema", "schema": SCHEMA}})

    async def invoke(messages: Sequence[BaseMessage]) -> AIMessage:
        watch.shown.clear()
        total: AIMessageChunk | None = None
        raw, seen, index = "", 0, None
        async for chunk in bound.astream(messages):
            assert isinstance(chunk, AIMessageChunk)
            now = round(time.monotonic() - watch.started, 3)
            total = chunk if total is None else total + chunk
            if watch.shape == "text":
                if chunk.text:
                    watch.shown.append((now, len(chunk.text)))
                continue
            if watch.shape == "json":
                raw += chunk.text
            for piece in chunk.tool_call_chunks if watch.shape == "tool" else ():
                if piece["name"] == "answer":
                    index = piece["index"]
                if index is not None and piece["index"] == index:
                    raw += piece["args"] or ""
            grown = len(body_in(raw))
            if grown > seen:
                watch.shown.append((now, grown - seen))
                seen = grown
        watch.ended = round(time.monotonic() - watch.started, 3)
        assert total is not None
        message = message_chunk_to_message(total)
        assert isinstance(message, AIMessage)
        answers = [call for call in message.tool_calls if call["name"] == "answer"]
        if watch.shape == "text":
            watch.followed = not message.tool_calls
        elif watch.shape == "tool" and answers:
            watch.followed = len(message.tool_calls) == 1 and not message.text.strip()
            return AIMessage(
                content=written(answers[0]["args"], watch),
                response_metadata=message.response_metadata,
                usage_metadata=message.usage_metadata,
            )
        elif watch.shape == "json" and not message.tool_calls:
            watch.followed = True
            return AIMessage(
                content=written(json.loads(message.text), watch),
                response_metadata=message.response_metadata,
                usage_metadata=message.usage_metadata,
            )
        return message

    return invoke


def title_in(line: str, found: set[str]) -> str:
    """글로 받은 출처 한 줄(번호를 뗀 것)의 제목. 검색 결과의 제목 뒤에 위치와 갱신일만 있을 때만 그
    제목이다. 제목에 말을 덧붙였으면 줄을 그대로 돌려주어 틀린 제목으로 센다."""
    named = [
        title
        for title in found
        if line.startswith(title) and AFTER_TITLE.fullmatch(line, len(title))
    ]
    return max(named, key=len) if named else line


def right_words(question: Question, output: str) -> bool:
    """맞는 답이면 들어 있어야 할 낱말이 들었는지. 두 가지를 물은 질문은 둘 다 본다."""
    if question.id == TWO_PARTS.id:
        return all(word in output for word in question.needs)
    return any(word in output for word in question.needs)


async def ask(question: Question, model: str, shape: str, root: Path, traces: Path) -> Outcome:
    watch = Watch(shape, started=time.monotonic())
    WATCH.set(watch)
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
    output = last.output if isinstance(last, RunFinished) else ""
    found = {
        str(row["title"])
        for event in events
        if isinstance(event, ToolCalled) and event.tool == "search" and event.ok
        for row in json.loads(event.content)["results"]
    }
    if shape == "text" and "\n출처" in output:
        for line in output.rpartition("\n출처")[2].splitlines():
            if matched := re.match(r"\s*\d+\.\s*(.+)", line):
                watch.titles.append(title_in(matched[1].rstrip(), found))
    return Outcome(
        question=question.id,
        model=model,
        shape=shape,
        watch=watch,
        output=output,
        ending=last.type,
        searches=sum(isinstance(e, ToolCalled) and e.tool == "search" and e.ok for e in events),
        right=right_words(question, output),
        wrong_titles=sum(title not in found for title in watch.titles),
        output_tokens=sum(event.output_tokens for event in events if isinstance(event, LlmCalled)),
    )


def shaped_plugins(url: str, folder: Path) -> dict[str, Path]:
    """모양마다 플러그인 폴더 하나. 구조화 모양은 스킬의 끝 두 절만 바꾼다."""
    text = plugins_for(url, folder)
    roots = {"text": text}
    for shape, how in HOW.items():
        root = folder / f"plugins-{shape}"
        shutil.copytree(text, root)
        skill = root / "skills" / "cite-sources" / "SKILL.md"
        head, marker, _ = skill.read_text(encoding="utf-8").partition("## 답의 모양")
        assert marker
        skill.write_text(head + STRUCTURED.format(how=how), encoding="utf-8")
        roots[shape] = root
    return roots


def missing_mark(outcome: Outcome) -> str:
    """측정이 아닌 까닭. 빈 글이면 측정이다."""
    if outcome.ending != "run_finished":
        return f"끝이 {outcome.ending}"
    if outcome.searches == 0:
        return "검색이 성공한 적이 없다"
    if not outcome.watch.shown:
        return "본문의 글이 오지 않았다"
    return ""


def report(outcomes: Sequence[Outcome], models: Sequence[str]) -> None:
    middle = statistics.median
    print(
        "모델 | 모양 | 실행 | 모양 지킴 | 맞는 낱말 | 틀린 출처 제목 | 첫 글자 | 끝 | 본문의 폭 "
        "| 토큰"
    )
    for model in models:
        for shape in SHAPES:
            mine = [row for row in outcomes if (row.model, row.shape) == (model, shape)]
            if not mine:
                continue
            firsts = [row.watch.shown[0][0] for row in mine]
            widths = [row.watch.shown[-1][0] - row.watch.shown[0][0] for row in mine]
            print(
                f"{model} | {shape} | {len(mine)} | {sum(row.watch.followed for row in mine)} | "
                f"{sum(row.right for row in mine)} | {sum(row.wrong_titles for row in mine)}/"
                f"{sum(len(row.watch.titles) for row in mine)} | {middle(firsts):.1f}초 | "
                f"{middle(row.watch.ended for row in mine):.1f}초 | {middle(widths):.2f}초 | "
                f"{middle(row.output_tokens for row in mine):.0f}"
            )


async def main_async(out: Path, models: Sequence[str], shapes: Sequence[str]) -> int:
    out.mkdir(parents=True, exist_ok=True)
    rounds = Rounds()
    os.environ[VARIABLE] = AUTHORIZATION
    vars(run_module)["model_caller"] = shaped_caller
    by_id = {question.id: question for question in QUESTIONS}
    questions = [*(by_id[name] for name in ASKED), TWO_PARTS]
    gate = asyncio.Semaphore(AT_ONCE)
    kept: list[Outcome] = []
    measured: list[Outcome] = []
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
            roots = shaped_plugins(server.url, folder)

            async def one(question: Question, model: str, shape: str) -> None:
                async with gate:
                    with rounds.round(f"{model} {shape} {question.id}") as slot:
                        outcome = await ask(question, model, shape, roots[shape], folder / "traces")
                        kept.append(outcome)
                        reason = missing_mark(outcome)
                        slot.mark(measured=not reason, result=reason or "답을 받았다")
                        if not reason:
                            measured.append(outcome)

            await asyncio.gather(
                *(
                    asyncio.create_task(one(question, model, shape))
                    for question in questions
                    for model in models
                    for shape in shapes
                )
            )
        finally:
            server.stop()
            (out / "shapes.json").write_text(
                json.dumps([asdict(row) for row in kept], ensure_ascii=False, indent=1),
                encoding="utf-8",
            )
    if measured:
        report(measured, models)
    print(rounds.summary())
    return rounds.exit_code()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--models", default=",".join(MODELS))
    parser.add_argument("--shapes", default=",".join(SHAPES))
    given = parser.parse_args()
    return asyncio.run(main_async(given.out, given.models.split(","), given.shapes.split(",")))


if __name__ == "__main__":
    sys.exit(main())
