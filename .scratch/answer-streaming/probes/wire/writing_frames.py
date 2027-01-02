"""이벤트나 항목을 싣는 스트림에 글 조각 메시지를 함께 실으면 프레임과 계약이 어떤 모양이 되는지.

명세가 정한 조각 메시지(`writing`)의 후보를 저장소의 진짜 `Event`, `EndUserItem` 과 함께 라우트의
반환 주해에 놓는다. 라우트의 응답 클래스도 저장소의 것(`EventSourceWithJsonErrors`)이다. 이벤트와
항목은 `id` 를 단 `ServerSentEvent` 로, 조각은 맨 값으로 낸다. 주해의 모양마다 앱 하나를 두고, 그
모양의 스트림을 실제 라우트 수대로 넷(시작, 결정, 이어 가기, 구독) 둔다.

- `sdk 의 이벤트`: `type FromSdk = sdk.Event | Writing`. sdk 의 `Event` 는 보통 대입
  (`Event = Annotated[…]`)이다.
- `라우터의 이벤트`: `type OperatorMessage = router.Event | Writing`. 운영자 채널의 라우터가 지금
  스트림의 항목에 이름을 주려고 둔 별칭(`type Event = sdk.Event`)이다.
- `항목`: `type EndUserMessage = EndUserItem | Writing`. `EndUserItem` 은 이미 별칭(`type …`)이다.

셋을 본다.
1. 프레임. 이벤트와 항목은 `data:` 와 `id:` 두 줄, 조각은 `data:` 한 줄이어야 한다. 한글이 `\\u` 로
   늘어나지 않는지도 본다.
2. 계약. 스트림이 합의 이름 하나를 가리키는지, 화면 코드가 이름으로 쓰는 이벤트나 항목의 합이
   컴포넌트로 남는지.
3. 생성 타입. 그 계약에서 `openapi-typescript`(`web/node_modules`)가 `Writing` 을 어떤 타입으로
   만드는지.

표지: 프레임은 응답이 200 이고 낸 수만큼 왔다. 계약은 그 모양의 라우트 넷이 문서에 있다. 생성
타입은 생성기의 종료 코드가 0 이고 `Writing:` 줄이 있다(`web/node_modules` 가 없으면 측정이 아니다).

이 파일의 라우트가 pyright strict 를 지나는지는 `tests/` 아래에 잠깐 베껴 따로 본다(점으로 시작하는
폴더는 pyright 가 보지 않는다).

    uv run python .scratch/answer-streaming/probes/wire/writing_frames.py
"""

import asyncio
import json
import shutil
import subprocess
import sys
import tempfile
from collections.abc import AsyncIterator
from datetime import UTC, datetime
from pathlib import Path
from typing import Literal

import httpx2
from fastapi import FastAPI
from fastapi.sse import ServerSentEvent
from pydantic import BaseModel, ConfigDict, JsonValue, TypeAdapter
from pydantic.json_schema import SkipJsonSchema

ROOT = Path.cwd()
sys.path.insert(0, str(ROOT))

from tools.probe_kit import Rounds  # noqa: E402

from agent_os import sdk  # noqa: E402
from agent_os.channel.http import router  # noqa: E402
from agent_os.channel.http.items import EndUserItem, FinishedItem, StartedItem  # noqa: E402
from agent_os.http.routes import EventSourceWithJsonErrors as Sse  # noqa: E402
from agent_os.sdk import AgentName, Principal, RunFinished, RunId, RunStarted  # noqa: E402

RUN = RunId("0" * 32)
NOW = datetime(2026, 12, 31, tzinfo=UTC)
STREAMS = ("start", "approval", "continuation", "subscription")
DOCUMENT = TypeAdapter(dict[str, JsonValue])


class Writing(BaseModel):
    """모델이 쓰고 있는 글의 조각. 항목이 아니라 id 가 없다."""

    model_config = ConfigDict(
        extra="forbid", frozen=True, json_schema_serialization_defaults_required=True
    )

    type: Literal["writing"] = "writing"
    part: Literal["start", "more", "so_far"]
    text: str


type FromSdk = sdk.Event | Writing
type OperatorMessage = router.Event | Writing
type EndUserMessage = EndUserItem | Writing

STARTED = RunStarted(
    run_id=RUN, ts=NOW, agent=AgentName("a"), request="질문", principal=Principal("p")
)
FINISHED = RunFinished(run_id=RUN, ts=NOW, output="규정에 따르면 가능합니다")
PIECES = (Writing(part="start", text="규정에 "), Writing(part="more", text="따르면\n"))


def sdk_app() -> FastAPI:
    app = FastAPI()
    for name in STREAMS:

        @app.get(f"/{name}", operation_id=name, response_class=Sse)
        async def operator() -> AsyncIterator[FromSdk | SkipJsonSchema[ServerSentEvent]]:
            yield ServerSentEvent(data=STARTED, id="0")
            for piece in PIECES:
                yield piece
            yield ServerSentEvent(data=FINISHED, id="1")

    return app


def router_app() -> FastAPI:
    app = FastAPI()
    for name in STREAMS:

        @app.get(f"/{name}", operation_id=name, response_class=Sse)
        async def operator() -> AsyncIterator[OperatorMessage | SkipJsonSchema[ServerSentEvent]]:
            yield ServerSentEvent(data=STARTED, id="0")
            for piece in PIECES:
                yield piece
            yield ServerSentEvent(data=FINISHED, id="1")

    return app


def items_app() -> FastAPI:
    app = FastAPI()
    for name in STREAMS:

        @app.get(f"/{name}", operation_id=name, response_class=Sse)
        async def end_user() -> AsyncIterator[EndUserMessage | SkipJsonSchema[ServerSentEvent]]:
            yield ServerSentEvent(data=StartedItem(run_id=RUN), id="0")
            for piece in PIECES:
                yield piece
            yield ServerSentEvent(data=FinishedItem(output=FINISHED.output, stopped=None), id="1")

    return app


def shown(label: str, **values: object) -> None:
    print(json.dumps({"case": label, **values}, ensure_ascii=False), flush=True)


def at(value: JsonValue, *path: str) -> JsonValue:
    """문서 안의 자리. 없으면 KeyError 나 TypeError 이고 그 회차는 측정이 아니다."""
    for key in path:
        if not isinstance(value, dict):
            raise TypeError(f"{key} 를 담을 객체가 아니다")
        value = value[key]
    return value


def names_in(value: JsonValue, *path: str) -> set[str]:
    found = at(value, *path)
    return set(found) if isinstance(found, dict) else set()


async def frames(shape: str, app: FastAPI, rounds: Rounds) -> None:
    transport = httpx2.ASGITransport(app=app)
    with rounds.round(f"{shape} 프레임") as current:
        async with httpx2.AsyncClient(transport=transport, base_url="http://probe") as client:
            answer = await client.get("/subscription")
        blocks = [block.split("\n") for block in answer.text.strip("\n").split("\n\n")]
        names = [sorted(line.partition(":")[0] for line in block) for block in blocks]
        shown(f"{shape} 프레임", pieces=blocks[1:-1], last=blocks[-1])
        holds = names == [["data", "id"], ["data"], ["data"], ["data", "id"]]
        plain = "규정에" in answer.text and "\\u" not in answer.text
        current.mark(
            measured=answer.status_code == 200 and len(blocks) == 4,
            result="프레임: " + ("항목만 id, 조각은 data 한 줄" if holds and plain else "어긋남"),
        )


def contract(shape: str, document: JsonValue, union: str, kept: str, rounds: Rounds) -> None:
    with rounds.round(f"{shape} 계약") as current:
        schemas = names_in(document, "components", "schemas")
        stream = at(document, "paths", "/start", "get", "responses", "200", "content")
        item = at(stream, "text/event-stream", "itemSchema", "properties", "data", "contentSchema")
        shown(f"{shape} 계약", item=item, union=union in schemas, **{kept: kept in schemas})
        points = item == {"$ref": f"#/components/schemas/{union}"}
        current.mark(
            measured=len(names_in(document, "paths")) == len(STREAMS),
            result=f"{shape}: 합의 이름을 "
            + ("가리킴" if points else "가리키지 않음")
            + f", {kept} 이 "
            + ("남음" if kept in schemas else "사라짐"),
        )


def generated(shape: str, document: JsonValue, rounds: Rounds) -> None:
    label = f"{shape} 생성 타입"
    with rounds.round(label) as current, tempfile.TemporaryDirectory() as folder:
        source, target = Path(folder, "openapi.json"), Path(folder, "openapi.ts")
        source.write_text(json.dumps(document, ensure_ascii=False), encoding="utf-8")
        node = shutil.which("node")
        tool = ROOT / "web/node_modules/openapi-typescript/bin/cli.js"
        if node is None or not tool.is_file():
            current.mark(measured=False, result="web/node_modules 의 생성기가 없다")
            return
        command = [node, str(tool), str(source), "-o", str(target)]
        done = subprocess.run(command, capture_output=True, text=True, check=False)  # noqa: S603
        lines = target.read_text(encoding="utf-8").splitlines() if target.is_file() else []
        stripped = [line.strip() for line in lines]
        shown(label, unions=[line for line in stripped if line.endswith('["Writing"];')])
        holds = 'part: "start" | "more" | "so_far";' in stripped
        current.mark(
            measured=done.returncode == 0 and "Writing: {" in stripped,
            result="생성 타입: " + ("part 가 값 셋의 합" if holds else "어긋남"),
        )


async def main() -> int:
    rounds = Rounds()
    shapes = (
        ("sdk 의 이벤트", sdk_app(), "FromSdk", "Event"),
        ("라우터의 이벤트", router_app(), "OperatorMessage", "Event"),
        ("항목", items_app(), "EndUserMessage", "EndUserItem"),
    )
    for shape, app, union, kept in shapes:
        await frames(shape, app, rounds)
        document: JsonValue = DOCUMENT.validate_python(app.openapi())
        contract(shape, document, union, kept, rounds)
        generated(shape, document, rounds)
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
