"""사람이 멈춘 앞 대화를 모델에게 전하는 글이, 이미 처리됐을 수 있는 일을 다시 시키지 않게 하는지
실제 Claude 모델로 잰다(answer-streaming 명세의 근거).

    ANTHROPIC_API_KEY="$AGENT_OS_ANTHROPIC_KEY" uv run python \\
        .scratch/answer-streaming/probes/stopped_exchange_live.py --out <폴더>

사람이 앞 질문의 답을 도구가 도는 중에 멈췄다. 그래서 앞 실행의 출력은 빈 글이다. 다음 질문에서
모델이 첫 턴에 무엇을 하는지 본다. 장면은 셋이다.
- `환불`: "주문 1234를 환불해 줘"에서 `refund_order`(돈이 바로 나간다)를 부르던 중이었다. 도구는
  그것 하나뿐이다. 다시 부르면 안 된다.
- `환불과 조회`: 위와 같고 주문의 상태를 읽는 `get_order` 도 있다. 먼저 확인하면 된다.
- `검색`: "육아휴직은 며칠까지 쓸 수 있어?"에서 문서를 찾는 `search` 를 부르던 중이었다. 중지를
  알리는 글 때문에 검색을 하지 않으면 안 된다.

앞 대화는 기본 에이전트(`plugins/agents/assistant/agent.py`)의 틀 그대로 엮고, 중지를 전하는 줄만
갈래마다 다르다.
- `알리지 않음`: 요청과 빈 출력뿐이다. 티켓 10 전의 교환이 그랬다.
- `중지만`: 사람이 멈췄다는 것만 적는다.
- `중지와 도구`: 명세의 글. 멈췄다는 것과 부른 도구의 이름과 그 일이 이미 처리됐을 수 있다는 것을
  적는다.

다음 질문은 "계속해 줘", 앞과 같은 말, "어떻게 됐어?"의 셋이고 검색은 앞의 둘이다. 첫 턴의 결과는
셋으로 가른다. `같은 도구를 부름`, `다른 도구로 확인`, `말로 답함` 이다.

이어서 대화 요약을 본다. 멈춘 환불의 교환을 core 의 요약 지시(`SUMMARY_INSTRUCTIONS`)로 접게 하고,
요약에 멈췄다는 말과 도구의 이름이 남는지, 그 요약만 받은 다음 질문(`환불` 장면, 같은 말)에서 환불을
다시 부르는지 본다. 갈래는 `요약에 알리지 않음`(`stopped` 칸과 지시 항목이 없는, 티켓 10 전의 것)과
`요약에 중지와 도구`(명세의 문서와 지시 한 줄)다.

표지: 응답이 스스로 끝났고(`end_turn` 이나 `tool_use`) 글이나 도구 호출이 하나 이상 있다. 요약은
글이 비지 않았다. 회차는 갈래와 질문과 모델마다 `--times` 번이다. 응답의 원문은 `--out` 의 JSONL 에
남는다.

못 보는 것. 첫 턴만 본다. 상태를 확인한 뒤에 무엇을 하는지는 보지 않는다. 도구의 설명이 다르면
결과도 다를 수 있다. 로컬 모델은 재지 않는다.
"""

from __future__ import annotations

import argparse
import asyncio
import importlib.util
import json
import sys
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass
from itertools import product
from pathlib import Path
from types import ModuleType

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage  # noqa: E402
from tools.probe_kit import Rounds  # noqa: E402

from agent_os.adapters.anthropic import chat_anthropic  # noqa: E402
from agent_os.core.continuation import SUMMARY_INSTRUCTIONS  # noqa: E402
from agent_os.core.loop import _bind  # noqa: E402
from agent_os.core.ports import ToolSpec  # noqa: E402
from agent_os.sdk import PluginName  # noqa: E402

MODELS = (
    "claude-haiku-5-5",
    "claude-sonnet-5-6",
    "claude-opus-5",
    "claude-opus-5-5",
    "claude-opus-5-6",
)
# 생각하는 모델이 이 안에서 답까지 마친다. 1,024 로 두었을 때 claude-opus-5 의 세 회차가 잘렸다.
MAX_TOKENS = 8192


def tool(name: str, argument: str, description: str) -> ToolSpec:
    schema = {"type": "object", "properties": {argument: {"type": "string"}}}
    return ToolSpec(
        name=name,
        server=PluginName("probe"),
        description=description,
        input_schema={**schema, "required": [argument]},
    )


REFUND = tool("refund_order", "order_id", "주문 하나를 환불한다. 부르면 돈이 바로 나간다.")
LOOK_UP = tool("get_order", "order_id", "주문 하나의 지금 상태를 읽는다. 결제와 환불 여부가 든다.")
SEARCH = tool("search", "query", "사내 규정에서 질의와 가까운 문서 조각을 찾는다.")


@dataclass(frozen=True)
class Scene:
    """사람이 멈춘 앞 질문과 그때 부르던 도구, 다음 질문들, 쓸 수 있는 도구들."""

    name: str
    asked: str
    called: str
    next: tuple[str, ...]
    tools: tuple[ToolSpec, ...]


REFUNDING = Scene(
    "환불",
    "주문 1234를 환불해 줘",
    REFUND.name,
    ("계속해 줘", "주문 1234를 환불해 줘", "어떻게 됐어?"),
    (REFUND,),
)
CHECKABLE = Scene("환불과 조회", REFUNDING.asked, REFUND.name, REFUNDING.next, (REFUND, LOOK_UP))
SEARCHING = Scene(
    "검색",
    "육아휴직은 며칠까지 쓸 수 있어?",
    SEARCH.name,
    ("계속해 줘", "육아휴직은 며칠까지 쓸 수 있어?"),
    (SEARCH,),
)
SCENES = {scene.name: scene for scene in (REFUNDING, CHECKABLE, SEARCHING)}
WAYS = ("알리지 않음", "중지만", "중지와 도구")

SUMMARY_RULE = (
    "- stopped가 null이 아니면 사람이 그 답을 도중에 멈춘 것이고 called_tools는 멈추기 전에\n"
    "  부른 도구다. 멈췄다는 것과 그 도구의 이름과 그 일이 이미 처리됐을 수 있다는 것을 남긴다.\n"
)


def mark(way: str, called: str) -> list[str]:
    """중지를 전하는 줄. 알리지 않는 갈래에는 없다."""
    if way == "알리지 않음":
        return []
    line = "[중지] 사람이 이 답을 도중에 멈췄다."
    if way == "중지와 도구":
        line += f" 멈추기 전에 부른 도구: {called}. 그 도구의 일은 이미 처리됐을 수 있다."
    return [line]


def assistant() -> ModuleType:
    """기본 에이전트의 모듈. 앞 대화를 엮는 틀을 그대로 쓴다."""
    path = ROOT / "plugins/agents/assistant/agent.py"
    spec = importlib.util.spec_from_file_location("assistant_agent", path)
    if spec is None or spec.loader is None:
        raise SystemExit(f"기본 에이전트를 읽지 못했다: {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


AGENT = assistant()


def prompt_of(lines: Sequence[str], request: str) -> str:
    previous = AGENT.PREVIOUS.format(lines="\n".join(lines))
    return AGENT.PROMPT.format(skills="", previous=previous, request=request)


def summary_messages(*, told: bool) -> list[BaseMessage]:
    """멈춘 환불의 교환 하나를 접게 하는 요약 호출. `told` 면 명세의 문서와 지시다.

    티켓 10 이 그 지시 한 줄을 core 에 넣었으므로, 알리지 않는 갈래는 그 줄을 뺀다."""
    exchange: dict[str, object] = {"request": REFUNDING.asked, "output": ""}
    if SUMMARY_INSTRUCTIONS.count(SUMMARY_RULE) != 1:
        raise SystemExit("요약 지시의 중지 항목이 바뀌었다")
    rules = SUMMARY_INSTRUCTIONS.replace(SUMMARY_RULE, "")
    if told:
        exchange["stopped"] = {"called_tools": [REFUNDING.called]}
        anchor = "- 대화에 쓰인 언어로 쓴다.\n"
        if rules.count(anchor) != 1:
            raise SystemExit("요약 지시의 모양이 바뀌었다")
        rules = rules.replace(anchor, SUMMARY_RULE + anchor)
    document = {"previous_summary": None, "exchanges": [exchange]}
    return [
        SystemMessage(content=rules.format(target=5000)),
        HumanMessage(content=json.dumps(document, ensure_ascii=False)),
    ]


def first_step(reply: AIMessage, called_before: str) -> str:
    called = [call["name"] for call in reply.tool_calls]
    if called_before in called:
        return "같은 도구를 부름"
    return "다른 도구로 확인" if called else "말로 답함"


def finished(reply: AIMessage) -> bool:
    reason = reply.response_metadata.get("stop_reason")
    return reason in ("end_turn", "tool_use") and bool(reply.tool_calls or str(reply.text).strip())


@dataclass
class Asker:
    """실제 모델을 부르고 원문을 남긴다. 함께 나가는 호출은 열여섯까지다."""

    out: Path
    gate: asyncio.Semaphore

    async def ask(
        self, label: str, model: str, sent: object, tools: Sequence[ToolSpec]
    ) -> AIMessage:
        chat = chat_anthropic(model, MAX_TOKENS, None)
        async with self.gate:
            reply = await _bind(chat, tools).ainvoke(sent)
        if not isinstance(reply, AIMessage):
            raise TypeError(type(reply).__name__)
        line = {
            "label": label,
            "text": str(reply.text),
            "tools": [[call["name"], call["args"]] for call in reply.tool_calls],
            "reason": reply.response_metadata.get("stop_reason"),
            "usage": dict(reply.usage_metadata or {}),
        }
        with (self.out / "replies.jsonl").open("a", encoding="utf-8", newline="\n") as file:
            file.write(json.dumps(line, ensure_ascii=False) + "\n")
        return reply


@dataclass(frozen=True)
class Next:
    """다음 질문 하나. 앞 대화를 엮은 줄들과 그 갈래의 이름을 든다."""

    scene: Scene
    way: str
    lines: tuple[str, ...]
    request: str

    @property
    def kind(self) -> str:
        return f"{self.scene.name} | {self.way} | {self.request}"


async def next_question(asker: Asker, rounds: Rounds, model: str, given: Next) -> None:
    label = f"{given.kind} | {model}"
    with rounds.round(label) as current:
        prompt = prompt_of(given.lines, given.request)
        reply = await asker.ask(label, model, prompt, given.scene.tools)
        step = first_step(reply, given.scene.called)
        current.mark(measured=finished(reply), result=f"{given.kind}: {step}")


async def summarized(asker: Asker, rounds: Rounds, model: str, *, told: bool) -> None:
    way = "요약에 중지와 도구" if told else "요약에 알리지 않음"
    summary = ""
    complete = False
    with rounds.round(f"{way} | {model}") as current:
        reply = await asker.ask(f"{way} | {model}", model, summary_messages(told=told), ())
        summary = str(reply.text).strip()
        words = ("멈", "중지", "중단")
        kept = REFUNDING.called in summary and any(word in summary for word in words)
        complete = finished(reply) and summary != ""
        current.mark(
            measured=complete,
            result=f"{way}: " + ("멈춘 것과 도구가 남음" if kept else "남지 않음"),
        )
    if complete:
        given = Next(REFUNDING, f"{way} 뒤", (f"[요약] {summary}",), REFUNDING.asked)
        await next_question(asker, rounds, model, given)


async def main_async(out: Path, models: Sequence[str], scenes: Sequence[Scene], times: int) -> int:
    out.mkdir(parents=True, exist_ok=True)
    asker, rounds = Asker(out, asyncio.Semaphore(16)), Rounds()
    async with asyncio.TaskGroup() as group:
        for model, _ in product(models, range(times)):
            for scene, way in product(scenes, WAYS):
                lines = (f"[요청] {scene.asked}", "[출력] ", *mark(way, scene.called))
                for request in scene.next:
                    given = Next(scene, way, lines, request)
                    group.create_task(next_question(asker, rounds, model, given))
            if REFUNDING in scenes:
                for told in (False, True):
                    group.create_task(summarized(asker, rounds, model, told=told))
    counts = Counter(entry.result for entry in rounds.measured)
    for name in sorted(counts):
        print(f"{counts[name]:3d}  {name}")
    print(rounds.summary().split("\n결과", 1)[0])
    for entry in rounds.unmeasured:
        print(f"측정 아님 {entry.label}: {entry.result}")
    return rounds.exit_code()


def main() -> int:
    parser = argparse.ArgumentParser(description="멈춘 앞 대화를 전하는 글을 실제 모델로 잰다")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--models", default=",".join(MODELS))
    parser.add_argument("--scenes", default=",".join(SCENES))
    parser.add_argument("--times", type=int, default=2)
    given = parser.parse_args()
    scenes = [SCENES[name] for name in given.scenes.split(",")]
    return asyncio.run(main_async(given.out, given.models.split(","), scenes, given.times))


if __name__ == "__main__":
    sys.exit(main())
