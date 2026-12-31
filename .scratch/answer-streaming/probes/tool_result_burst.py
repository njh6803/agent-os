"""새 Claude 모델이 도구 결과를 읽은 뒤의 글을 모아 보내는지, 그 까닭이 라이브러리인지 API 인지
가른다(answer-streaming 설계의 근거).

    ANTHROPIC_API_KEY="$AGENT_OS_ANTHROPIC_KEY" uv run python \\
        .scratch/answer-streaming/probes/tool_result_burst.py

갈래는 다섯이고 모델마다 한 번씩 동시에 돌린다.

- `원시, 결과 없음`·`원시, 결과 있음`: 라이브러리 없이 SSE 를 바로 읽는다. 둘 다 도구 목록을 싣고,
  뒤의 것만 대화에 도구 호출과 그 결과가 있다.
- `라이브러리, 결과 없음`·`라이브러리, 결과 있음`: 제품이 만드는 모델(`chat_anthropic`)의
  `astream` 으로 같은 일을 한다.
- `원시, 결과 있음, 긴 답`: 2,000자쯤 되는 답을 시킨다. 모아 보내는 것이 끝까지인지 어느
  크기까지인지 본다.

내는 값은 글의 길이, 글이 든 조각의 수, 첫 조각과 마지막 조각 사이의 시간(폭), 첫 묶음의 글자 수다.
첫 묶음은 첫 조각부터, 앞 조각과의 사이가 0.05초를 넘기 전까지 이어 온 것이다. 첫 조각에서 잰 시간이
아니므로, 빠르게 이어 보내는 모델에서는 모아 보내지 않아도 크다. 조각이 여럿인데 폭이 0 에 가까우면
모아 보낸 것이다.

표지는 글이 든 조각이 열 개 이상 왔고 응답이 제대로 끝났다는 것이다. 도구를 다시 부르느라 글을 내지
않은 회차, 도중에 오류가 온 회차, 끝난 까닭 없이 끝난 회차는 측정이 아니다.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path

import httpx
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, ToolMessage

REPO = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO))

from tools.probe_kit import Rounds  # noqa: E402

from agent_os.adapters.anthropic import chat_anthropic  # noqa: E402

MODELS = (
    "claude-haiku-5-5",
    "claude-sonnet-5-6",
    "claude-opus-5",
    "claude-opus-5-5",
    "claude-opus-5-6",
)
TOOL = {
    "name": "search",
    "description": "문서를 검색한다",
    "input_schema": {
        "type": "object",
        "properties": {"query": {"type": "string"}},
        "required": ["query"],
    },
}
FOUND = (
    "육아휴직은 자녀 1명당 최대 1년까지 쓸 수 있다. 만 8세 이하 또는 초등학교 2학년 이하의 자녀가 "
    "대상이다. 부모가 각각 쓸 수 있고 두 번까지 나눠 쓸 수 있다. 시작 30일 전까지 신청한다."
)
SHORT = "세 문장, 200자쯤의 글로 풀어 써 줘. 더 검색하지 말고 바로 답해."
LONG = "제목 없이 문단으로만 2000자쯤의 긴 글로 풀어 써 줘. 더 검색하지 말고 바로 답해."
ARGS = {"query": "육아휴직 기간"}
MAX_TOKENS = 4000
SAME_BURST = 0.05
KEY_VARIABLE = "ANTHROPIC_API_KEY"
# 요청 헤더에 실을 수 있는 글자. 제품의 키 판정(`adapters/openai_compatible.py`)과 같다. 끝에
# 줄바꿈이 붙은 키를 헤더에 실으면 예외 글에 키 전체가 들고, 회차의 요약이 그 글을 찍는다.
HEADER_SAFE = re.compile(r"[\x21-\x7e](?:[\x20-\x7e]*[\x21-\x7e])?")


@dataclass
class Seen:
    started: float = field(default_factory=time.monotonic)
    pieces: list[tuple[float, int]] = field(default_factory=list[tuple[float, int]])

    def add(self, text: str) -> None:
        if text:
            self.pieces.append((time.monotonic() - self.started, len(text)))

    @property
    def chars(self) -> int:
        return sum(size for _, size in self.pieces)

    @property
    def width(self) -> float:
        return self.pieces[-1][0] - self.pieces[0][0]

    @property
    def first_burst(self) -> int:
        total, last = 0, self.pieces[0][0]
        for at, size in self.pieces:
            if at - last > SAME_BURST:
                break
            total, last = total + size, at
        return total


def ask(length: str, *, result: bool) -> str:
    if result:
        return f"육아휴직을 얼마나 쓸 수 있는지 검색해서, 찾은 내용을 {length}"
    return f"다음 내용을 {length}\n\n{FOUND}"


async def raw(model: str, length: str, *, result: bool) -> Seen:
    messages: list[dict[str, object]] = [{"role": "user", "content": ask(length, result=result)}]
    if result:
        call = {"type": "tool_use", "id": "toolu_1", "name": "search", "input": ARGS}
        found = {"type": "tool_result", "tool_use_id": "toolu_1", "content": FOUND}
        messages += [
            {"role": "assistant", "content": [call]},
            {"role": "user", "content": [found]},
        ]
    seen = Seen()
    stopped = False
    async with (
        httpx.AsyncClient(timeout=120) as client,
        client.stream(
            "POST",
            "https://api.anthropic.com/v1/messages",
            json={
                "model": model,
                "max_tokens": MAX_TOKENS,
                "stream": True,
                "tools": [TOOL],
                "messages": messages,
            },
            headers={
                "x-api-key": os.environ[KEY_VARIABLE],
                "anthropic-version": "2023-06-01",
                "accept-encoding": "identity",
            },
        ) as response,
    ):
        response.raise_for_status()
        async for line in response.aiter_lines():
            if line.startswith("data: "):
                event = json.loads(line[6:])
                if event["type"] == "error":
                    raise RuntimeError(f"스트림에 오류가 왔다: {event['error']['type']}")
                if event["type"] == "content_block_delta":
                    seen.add(event["delta"].get("text", ""))
                stopped = stopped or event["type"] == "message_stop"
    if not stopped:
        raise RuntimeError("끝 표시 없이 스트림이 끝났다")
    return seen


async def library(model: str, length: str, *, result: bool) -> Seen:
    messages: list[BaseMessage] = [HumanMessage(ask(length, result=result))]
    if result:
        messages += [
            AIMessage(
                content="", tool_calls=[{"name": "search", "args": dict(ARGS), "id": "toolu_1"}]
            ),
            ToolMessage(content=FOUND, tool_call_id="toolu_1"),
        ]
    seen = Seen()
    stopped = False
    async for chunk in chat_anthropic(model, MAX_TOKENS, None).bind_tools([TOOL]).astream(messages):
        seen.add(chunk.text)
        stopped = stopped or bool(chunk.response_metadata.get("stop_reason"))
    if not stopped:
        raise RuntimeError("끝난 까닭 없이 스트림이 끝났다")
    return seen


CASES = (
    ("원시, 결과 없음", raw, SHORT, False),
    ("원시, 결과 있음", raw, SHORT, True),
    ("라이브러리, 결과 없음", library, SHORT, False),
    ("라이브러리, 결과 있음", library, SHORT, True),
    ("원시, 결과 있음, 긴 답", raw, LONG, True),
)


async def main_async(models: list[str]) -> int:
    rounds = Rounds()
    lines: dict[tuple[str, str], str] = {}

    async def one(model: str, label: str, index: int) -> None:
        _, call, length, result = CASES[index]
        with rounds.round(f"{model} {label}") as slot:
            seen = await call(model, length, result=result)
            enough = len(seen.pieces) >= 10
            if enough:
                lines[model, label] = (
                    f"글 {seen.chars}자, 조각 {len(seen.pieces)}개, 폭 {seen.width:.2f}초, "
                    f"첫 묶음 {seen.first_burst}자"
                )
            slot.mark(
                measured=enough,
                result="잰 회차" if enough else f"글이 든 조각이 {len(seen.pieces)}개뿐이다",
            )

    await asyncio.gather(
        *(one(model, case[0], index) for model in models for index, case in enumerate(CASES))
    )
    for model in models:
        for label, *_ in CASES:
            print(f"{model} | {label} | {lines.get((model, label), '측정 아님')}")
    print(rounds.summary())
    return rounds.exit_code()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--models", default=",".join(MODELS))
    models = parser.parse_args().models.split(",")
    if HEADER_SAFE.fullmatch(os.environ.get(KEY_VARIABLE, "")) is None:
        print(f"{KEY_VARIABLE} 가 없거나 헤더에 실을 수 없는 글자가 들어 있다", file=sys.stderr)
        return 2
    return asyncio.run(main_async(models))


if __name__ == "__main__":
    sys.exit(main())
