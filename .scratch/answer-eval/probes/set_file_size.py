"""공개 문서 질문 155개를 평가 세트 파일(한 줄에 항목 하나인 JSONL)로 바꾸면 몇 바이트이고, 그것을
관리 API 의 JSON 본문에 실으면 몇 바이트인지 잰다(answer-eval 명세의 파일 크기 상한의 근거).

    uv run python .scratch/answer-eval/probes/set_file_size.py <rag-engine 의 evals/public-docs
    폴더>

문서 검색 저장소의 폴더는 읽기만 한다. 단독 배포의 앞단 nginx 는 본문을 1MiB 까지 받고
(`deploy/standalone/proxy/site.conf` 의 `client_max_body_size 1m`), 넘으면 이 제품의 봉투가 아닌 413
을 낸다. 그래서 파일의 상한은 본문이 그 안에 드는 값이어야 한다.

재는 것은 셋이다. 바꾼 파일의 크기, 그 파일의 글을 JSON 글 하나로 실은 본문의 크기, 항목을 풀어 실은
본문의 크기. 요지 50개는 아직 없어 그 자리에 같은 글 하나(120자)를 넣는다. 표지는 항목이 155개이고
바꾼 파일을 다시 읽으면 넣은 것과 같다는 것이다. 끝으로 글자 하나만 되풀이한 글을 JSON 글로 옮기면
몇 배가 되는지를 글자마다 센다. 표지는 옮긴 글을 다시 읽으면 넣은 글과 같다는 것이다. 글 파일에 흔한
글자 가운데 가장 많이 느는 것의 배수로 상한을 정하면 앞단을 지난다. 제어 문자는 그보다 많이 늘어,
그것만 가득한 깨진 파일은 앞단이 막을 수 있다.
"""

from __future__ import annotations

import io
import json
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO))

from tools.probe_kit import Rounds  # noqa: E402

PROXY_LIMIT = 1024 * 1024
GIST = "기대하는 답의 요지가 들어갈 자리다. " * 6
WITH_GIST = 50
SETTINGS = {
    "settings": {
        "reading": {
            "tool": "search",
            "document": "key",
            "text": "text",
            "title": "title",
            "updated_at": "updated_at",
            "source_line": "{번호}. {제목}, {위치} (갱신일 {갱신일})",
        }
    }
}


def rows(path: Path) -> list[dict[str, object]]:
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line]


def compact(value: object) -> str:
    """브라우저의 `JSON.stringify` 처럼 빈칸 없이, 한글을 그대로 둔 JSON."""
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def size(text: str) -> int:
    return len(text.encode("utf-8"))


def converted(folder: Path) -> list[dict[str, object]]:
    queries = {row["evidence_id"]: row["query"] for row in rows(folder / "queries-human.jsonl")}
    items: list[dict[str, object]] = []
    for index, row in enumerate(rows(folder / "evidence.jsonl")):
        evidence = row["evidence"]
        assert isinstance(evidence, list)
        item: dict[str, object] = {
            "id": row["id"],
            "request": queries[row["id"]],
            "evidence": [
                {"document": one["document"], "passage": one["passage"]} for one in evidence
            ],
        }
        if index < WITH_GIST:
            item["criterion"] = GIST[:120]
        items.append(item)
    return items


def main() -> int:
    if isinstance(sys.stdout, io.TextIOWrapper):
        sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    rounds = Rounds()
    items = converted(Path(sys.argv[1]))
    text = "".join(f"{json.dumps(row, ensure_ascii=False)}\n" for row in (SETTINGS, *items))
    with rounds.round("공개 문서 155개") as slot:
        again = [json.loads(line) for line in text.splitlines()]
        as_text = size(compact({"content": text}))
        as_items = size(compact({**SETTINGS, "items": items}))
        print(f"항목 {len(items)}개, 파일 {size(text)}바이트")
        print(f"파일의 글을 실은 본문 {as_text}바이트, 항목을 풀어 실은 본문 {as_items}바이트")
        print(f"앞단의 상한 {PROXY_LIMIT}바이트의 {as_text / PROXY_LIMIT:.1%}")
        slot.mark(
            measured=len(items) == 155 and again == [SETTINGS, *items],
            result="앞단을 지난다" if as_text < PROXY_LIMIT else "앞단이 막는다",
        )
    letters = (
        ("큰따옴표", '"'),
        ("줄바꿈", "\n"),
        ("역슬래시", "\\"),
        ("한글", "가"),
        ("제어 문자", "\x01"),
    )
    for name, letter in letters:
        with rounds.round(f"JSON 글로 옮긴 배수 {name}") as slot:
            repeated = letter * 1000
            moved = json.dumps(repeated, ensure_ascii=False)
            times = (size(moved) - 2) / size(repeated)
            slot.mark(measured=json.loads(moved) == repeated, result=f"{name} {times:.0f}배")
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    raise SystemExit(main())
