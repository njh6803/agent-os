"""조각을 받을 때마다 더하는 것과, 모았다가 한 번에 더하는 것의 CPU 시간을 견준다.

조각은 가짜 서버를 거치지 않고 `AIMessageChunk` 로 바로 짓는다. 사례는 `<내용>.<조각 수>.<더하는
꼴>` 이다.
- 내용: `text`(글 조각, 한 조각 4글자), `args`(도구 인자 조각, 한 조각 8글자. 문자열 하나가 길게
  이어진다).
- 더하는 꼴: `each`(`total = total + chunk` 를 조각마다), `once`(`first + rest` 로 한 번).

표지: 두 꼴이 같은 글(또는 같은 인자의 날 글자)을 냈다.
"""

from __future__ import annotations

import sys
import time

import support
from langchain_core.messages import AIMessageChunk
from langchain_core.messages.tool import tool_call_chunk
from tools.probe_kit import Rounds


def chunks(content: str, count: int) -> list[AIMessageChunk]:
    if content == "text":
        return [AIMessageChunk(content="가나다라") for _ in range(count)]
    out = [
        AIMessageChunk(
            content="",
            tool_call_chunks=[tool_call_chunk(name="f", args='{"q": "', id="c", index=0)],
        )
    ]
    out.extend(
        AIMessageChunk(
            content="",
            tool_call_chunks=[tool_call_chunk(name=None, args="abcdefgh", id=None, index=0)],
        )
        for _ in range(count - 1)
    )
    return out


def read(total: AIMessageChunk) -> str:
    return str(total.text) + "".join(chunk["args"] or "" for chunk in total.tool_call_chunks)


def main() -> int:
    rounds = Rounds()
    for content, count in (("text", 1000), ("text", 4000), ("args", 1000), ("args", 4000)):
        with rounds.round(f"{content}.{count}") as current:
            pieces = chunks(content, count)
            started = time.perf_counter()
            total = pieces[0]
            for piece in pieces[1:]:
                total = total + piece
            each = time.perf_counter() - started
            started = time.perf_counter()
            once_total = pieces[0] + pieces[1:]
            once = time.perf_counter() - started
            support.show(
                current.label, each_ms=round(each * 1000, 1), once_ms=round(once * 1000, 1)
            )
            current.mark(
                measured=read(total) == read(once_total),
                result=f"{current.label}: each {each * 1000:.0f}ms, once {once * 1000:.0f}ms",
            )
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    sys.exit(main())
