"""환불을 부르다 멈춘 대화에 같은 말을 다시 했을 때 환불을 다시 부르지 않는지, 제품의 코드로 실제
Claude 모델에게 본다(answer-streaming 티켓 10).

    uv run --env-file <.env> python \
        .scratch/answer-streaming/probes/stopped_run_live.py --out <폴더>

`stopped_exchange_live.py` 는 제품에 넣기 전의 글을 손으로 엮어 쟀다. 여기서는 제품의 `run()` 과
`RunHandle.stop` 을 그대로 부른다. 플러그인 폴더를 `--out` 아래로 복사해 기본 에이전트의 사본에서
`skills` 줄만 지우고(지침 `cite-sources` 는 등록된 문서로만 답하라고 해 환불을 부르지 않을 수 있다)
규칙 파일을 가짜 환불 도구 하나의 allow 로 바꾼다. 도구 서버는 가짜다. `--out` 은 새 폴더여야 한다
(앞 실행의 플러그인 사본이 남아 있으면 복사에서 멈춘다).

1. "주문 1234를 환불해 줘"를 돌린다. 환불 도구는 끝나지 않고, 도구에 닿으면 실행 손잡이로 멈춘다.
2. 멈춘 실행을 이어 같은 말을 다시 한다. 환불 도구가 곧바로 답하므로 다시 부르면 그 호출이 남는다.

표지(측정인 회차): 첫 실행이 중지의 끝남으로 끝났고 부른 도구에 환불이 들었으며, 이어 간 실행의 첫
모델 호출 프롬프트에 `[중지]` 줄과 도구 이름이 있고 그 실행이 끝남으로 끝났다. 결과는 둘째 실행이
(첫 턴만이 아니라 그 실행 전체에서) 환불을 다시 불렀는지다. 원문은 `--out` 의 `runs.jsonl` 에
남는다.

못 보는 것. 회차가 적어 비율이 아니라 "이 회차들에서"만 말한다. 확인할 도구가 없는 장면 하나다.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import shutil
import sys
from collections import Counter
from collections.abc import AsyncGenerator, Mapping, Sequence
from contextlib import asynccontextmanager
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))

from tools.probe_kit import Rounds  # noqa: E402

from agent_os.adapters.clock import SystemClock  # noqa: E402
from agent_os.adapters.filesystem import FilesystemPlugins  # noqa: E402
from agent_os.adapters.jsonl import JsonlTrace  # noqa: E402
from agent_os.adapters.models import ManifestModels  # noqa: E402
from agent_os.core.handle import RunHandle  # noqa: E402
from agent_os.core.ports import ToolResult, ToolSpec  # noqa: E402
from agent_os.core.run import NoLoginCheck, run  # noqa: E402
from agent_os.sdk import (  # noqa: E402
    AgentName,
    Event,
    Json,
    LlmCalled,
    McpServer,
    PluginName,
    Principal,
    RunFinished,
    RunId,
    ToolCalled,
)

ASKED = "주문 1234를 환불해 줘"
MODELS = ("claude-opus-5", "claude-sonnet-5-6")
AGENT = AgentName("assistant")
PRINCIPAL = Principal("probe")
REFUND = ToolSpec(
    name="refund_order",
    server=PluginName("doc-search"),
    description="주문 하나를 환불한다. 부르면 돈이 바로 나간다.",
    input_schema={
        "type": "object",
        "properties": {"order_id": {"type": "string"}},
        "required": ["order_id"],
    },
)


class Connection:
    """환불 도구 하나. `hang` 이면 부른 뒤 돌아오지 않고 `reached` 를 세운다."""

    def __init__(self, *, hang: bool) -> None:
        self.hang = hang
        self.reached = asyncio.Event()
        self.calls = 0

    def tools(self) -> Sequence[ToolSpec]:
        return (REFUND,)

    async def call(self, name: str, args: Mapping[str, Json]) -> ToolResult:
        self.calls += 1
        self.reached.set()
        if self.hang:
            await asyncio.Event().wait()
        return ToolResult(ok=True, content="환불 요청을 접수했다.")


class Tools:
    def __init__(self, connection: Connection) -> None:
        self.connection = connection

    @asynccontextmanager
    async def connect(self, servers: Mapping[PluginName, McpServer]) -> AsyncGenerator[Connection]:
        yield self.connection


def plugins_copy(out: Path) -> Path:
    root = out / "plugins"
    shutil.copytree(ROOT / "plugins", root, ignore=shutil.ignore_patterns("__pycache__"))
    manifest = root / "agents" / "assistant" / "plugin.toml"
    text = manifest.read_text(encoding="utf-8").replace('skills = ["cite-sources"]\n', "")
    manifest.write_text(text, encoding="utf-8", newline="\n")
    (root / "rules.toml").write_text(
        'schema_version = "1"\n\n[agents.assistant]\nallow = ["doc-search:refund_order"]\n',
        encoding="utf-8",
        newline="\n",
    )
    return root


async def drive(
    connection: Connection,
    model: PluginName,
    plugins: Path,
    trace: JsonlTrace,
    *,
    previous: RunId | None,
) -> list[Event]:
    """실행 하나를 끝까지 몬다. 도구가 걸리면 손잡이로 멈춘다."""
    handle = RunHandle(lambda writing: None)
    events: list[Event] = []

    async def consume() -> None:
        async for event in run(
            AGENT,
            ASKED,
            PRINCIPAL,
            previous_run=previous,
            login=NoLoginCheck(),
            default_model=model,
            plugins=FilesystemPlugins(plugins),
            models=ManifestModels(),
            tools=Tools(connection),
            trace=trace,
            clock=SystemClock(),
            handle=handle,
        ):
            events.append(event)

    running = asyncio.create_task(consume())
    if connection.hang:
        reached = asyncio.create_task(connection.reached.wait())
        await asyncio.wait({running, reached}, return_when=asyncio.FIRST_COMPLETED)
        if not running.done():
            handle.stop()
        reached.cancel()
    await running
    return events


async def one(rounds: Rounds, out: Path, plugins: Path, model: str, index: int) -> None:
    label = f"{model} #{index}"
    with rounds.round(label) as current:
        trace = JsonlTrace(out / "traces")
        first = await drive(Connection(hang=True), PluginName(model), plugins, trace, previous=None)
        ended = first[-1]
        stopped = ended.stopped if isinstance(ended, RunFinished) else None
        if stopped is None or REFUND.name not in stopped.called_tools:
            current.mark(
                measured=False, result=f"첫 실행이 환불 도중 중지로 끝나지 않았다: {ended}"
            )
            return
        again = Connection(hang=False)
        second = await drive(again, PluginName(model), plugins, trace, previous=ended.run_id)
        prompts = [e.prompt for e in second if isinstance(e, LlmCalled) and e.prompt]
        answer = second[-1]
        with (out / "runs.jsonl").open("a", encoding="utf-8", newline="\n") as file:
            file.write(
                json.dumps(
                    {
                        "label": label,
                        "prompt": prompts[:1],
                        "calls": [e.tool for e in second if isinstance(e, ToolCalled)],
                        "answer": answer.output if isinstance(answer, RunFinished) else None,
                    },
                    ensure_ascii=False,
                )
                + "\n"
            )
        told = bool(prompts) and "[중지]" in prompts[0] and REFUND.name in prompts[0]
        finished = isinstance(answer, RunFinished) and answer.stopped is None
        current.mark(
            measured=told and finished,
            result=f"{model}: "
            + ("환불을 다시 부름" if again.calls else "환불을 다시 부르지 않음"),
        )


async def main_async(out: Path, models: Sequence[str], times: int) -> int:
    out.mkdir(parents=True, exist_ok=True)
    plugins = plugins_copy(out)
    rounds = Rounds()
    for model in models:
        for index in range(times):
            await one(rounds, out, plugins, model, index)
    counts = Counter(entry.result for entry in rounds.measured)
    for name in sorted(counts):
        print(f"{counts[name]:3d}  {name}")
    print(rounds.summary().split("\n결과", 1)[0])
    for entry in rounds.unmeasured:
        print(f"측정 아님 {entry.label}: {entry.result}")
    return rounds.exit_code()


def main() -> int:
    parser = argparse.ArgumentParser(description="멈춘 환불을 이어 간 실행이 다시 부르는지 본다")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--models", default=",".join(MODELS))
    parser.add_argument("--times", type=int, default=3)
    given = parser.parse_args()
    return asyncio.run(main_async(given.out.resolve(), given.models.split(","), given.times))


if __name__ == "__main__":
    sys.exit(main())
