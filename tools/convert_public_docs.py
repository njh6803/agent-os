"""문서 검색 서버의 공개 문서 평가 자료를 평가 세트 파일과 안내의 문서 표로 바꾼다.

    uv run python tools/convert_public_docs.py <rag-engine 폴더> [--out <폴더>]

원천은 `.scratch/answer-eval/spec.md` 의 "기본 평가 세트와 변환 도구"다. 문서 검색 서버 저장소의
`evals/public-docs/` 에서 근거(`evidence.jsonl`), 사람이 쓴 요청(`queries-human.jsonl`), 문서
목록(`documents.json`)을 읽는다. 그 폴더는 읽기만 한다. `--out` 의 기본은 배포 파일 묶음의
`deploy/standalone/evaluation-sets/` 다.

- 파일의 첫 줄은 기본 에이전트(출처 줄 모양은 `plugins/skills/cite-sources`)와 문서 검색 서버의 결과
  칸에 맞는 읽는 법이고, 나머지 줄은 근거 파일의 차례로 지은 평가 항목이다. 유형은 항목 번호의
  머리로 짓고, 검색 거르기 조건은 버린다(에이전트는 요청만 받는다).
- 이미 있는 파일의 판정 기준(`criterion`)은 항목 번호로 찾아 지킨다. 판정 기준이 붙은 항목 번호가
  입력에서 사라지거나, 항목 번호가 겹치거나, 번호 없는 줄에 판정 기준이 있으면 요지를 조용히
  잃으므로 멈춘다.
- 안내(`README.md`)는 두 표지 사이의 문서 표만 다시 짓는다. 표 밖의 글(다른 세트의 설명)은 남는다.
  안내가 없으면 틀째 짓고, 있는데 표지가 없으면 멈춘다.
- 입력을 읽지 못하면 아무것도 쓰지 않는다. 근거나 요청의 항목 번호가 겹쳐도 그렇다.

못 보는 것: 근거의 구절이 문서에 실제로 있는지, 받는 주소가 살아 있는지는 보지 않는다. 이미 있는
파일에서 지키는 것은 판정 기준뿐이고, 손으로 고친 다른 칸과 첫 줄 설정은 새로 지은 값으로 덮는다.
지은 파일이 제품의 파일 검사를 지나는지는 `tests/tools/test_convert_public_docs.py` 가 커밋한
파일에서 본다.
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, JsonValue, TypeAdapter, ValidationError

REPO = Path(__file__).resolve().parents[1]
DEFAULT_OUT = REPO / "deploy" / "standalone" / "evaluation-sets"
SOURCE = Path("evals") / "public-docs"
SET_NAME = "public-docs.jsonl"
README_NAME = "README.md"

# 유형은 항목 번호의 머리다(`priv-01` 이면 개인정보)
TYPES = {
    "priv": "개인정보",
    "open": "공공데이터",
    "labr": "근로·주거",
    "cons": "소비자",
    "cult": "문화",
    "radi": "전파",
}
# 기본 에이전트의 출처 줄 모양과 문서 검색 서버의 결과 칸 이름
SETTINGS: Mapping[str, JsonValue] = {
    "reading": {
        "tool": "search",
        "document": "key",
        "text": "text",
        "title": "title",
        "updated_at": "updated_at",
        "source_line": "{번호}. {제목}, {위치} (갱신일 {갱신일})",
    }
}

TABLE_START = "<!-- public-docs 문서 표: 시작. 이 표지와 끝 표지 사이는 변환 도구가 짓는다 -->"
TABLE_END = "<!-- public-docs 문서 표: 끝 -->"

README_TEMPLATE = f"""# 평가 세트

이 폴더의 파일은 에이전트 평가에 올려 쓰는 평가 세트입니다. 한 줄에 JSON 하나를 적은 글
파일이고 첫 줄은 설정입니다. 제품이 스스로 올리지는 않으므로 운영자가 평가 세트로 올립니다.
문서 파일 자체는 싣지 않습니다.

## public-docs.jsonl

기본 에이전트(`assistant`)가 공개 문서를 검색해 기대한 근거를 찾고 그 문서를 출처로 적는지 보는
세트입니다. 질문마다 기대하는 문서와 그 문서의 구절을 적었습니다.

아래 표의 문서를 문서 검색 서버에 **"문서 이름" 칸의 이름 그대로** 넣어야 세트의 근거가 맞습니다.
이름이 다르면 검색이 맞는 문서를 찾아도 못 찾은 것으로 셉니다. 문서 검색 서버의 올리기 API
(`POST /api/v1/ingest/documents`)에 `key`로 그 이름을 주세요. 관리 화면에서 올리면 파일 이름이
문서 이름이 되어 `laws/`, `reports/` 머리가 빠집니다.

문서 파일은 "받는 주소"에서 받습니다. 법령과 고시의 주소는 파일이 아니라 지금 시행하는 본문
페이지라 그 페이지에서 저장해 받습니다. 그 사이에 개정됐으면 "제목" 칸에 적은 시행일의 판을 골라
받아야 근거 구절이 맞습니다.

공공누리 제1유형 문서를 쓰거나 옮길 때는 출처를 적어야 합니다. 법령 등은 저작권법 제7조에 따라
저작권 보호를 받지 않습니다.

{TABLE_START}
{TABLE_END}
"""


class ConvertError(Exception):
    """입력을 읽지 못하거나 바꾸면 잃는 것이 있다. 까닭을 사람이 읽는 글로 담는다."""


class _Passage(BaseModel):
    kind: Literal["passage"]
    document: str
    passage: str


class _Evidence(BaseModel):
    id: str
    evidence: tuple[_Passage, ...]


class _Query(BaseModel):
    evidence_id: str
    query: str


class _Document(BaseModel):
    key: str
    title: str
    publisher: str
    source_url: str
    license: str


_OBJECT: TypeAdapter[dict[str, JsonValue]] = TypeAdapter(dict[str, JsonValue])


def _read(path: Path) -> str:
    try:
        return path.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError) as error:
        raise ConvertError(f"{path} 를 읽지 못했다: {error}") from error


def _lines[Record: BaseModel](path: Path, model: type[Record]) -> list[Record]:
    found: list[Record] = []
    for number, line in enumerate(_read(path).split("\n"), start=1):
        if not line.strip():
            continue
        try:
            found.append(model.model_validate_json(line))
        except ValidationError as error:
            raise ConvertError(f"{path} 의 {number}번 줄: {error}") from error
    if not found:
        raise ConvertError(f"{path} 가 비었다")
    return found


def _documents(path: Path) -> list[_Document]:
    try:
        return TypeAdapter(list[_Document]).validate_json(_read(path))
    except ValidationError as error:
        raise ConvertError(f"{path}: {error}") from error


def _unique(path: Path, ids: Sequence[str]) -> None:
    repeated = sorted(one for one, count in Counter(ids).items() if count > 1)
    if repeated:
        raise ConvertError(f"{path} 에 항목 번호가 겹친다: {', '.join(repeated)}")


def _criteria(path: Path) -> dict[str, JsonValue]:
    """이미 있는 세트 파일의 항목 번호마다의 판정 기준."""
    if not path.exists():
        return {}
    found: dict[str, JsonValue] = {}
    ids: list[str] = []
    for number, line in enumerate(_read(path).split("\n"), start=1):
        if not line.strip():
            continue
        try:
            value = _OBJECT.validate_json(line)
        except ValidationError as error:
            raise ConvertError(f"{path} 의 {number}번 줄을 읽지 못했다: {error}") from error
        item_id = value.get("id")
        if isinstance(item_id, str):
            ids.append(item_id)
            if "criterion" in value:
                found[item_id] = value["criterion"]
        elif "criterion" in value:
            raise ConvertError(f"{path} 의 {number}번 줄은 판정 기준이 있는데 항목 번호가 없다")
    _unique(path, ids)
    return found


def _items(
    evidence: Sequence[_Evidence],
    queries: Sequence[_Query],
    documents: Sequence[_Document],
    criteria: Mapping[str, JsonValue],
) -> list[dict[str, JsonValue]]:
    requests = {query.evidence_id: query.query for query in queries}
    known = {document.key for document in documents}
    items: list[dict[str, JsonValue]] = []
    for record in evidence:
        prefix = record.id.partition("-")[0]
        if prefix not in TYPES:
            raise ConvertError(f"항목 번호 {record.id} 의 머리 {prefix} 는 모르는 유형이다")
        if record.id not in requests:
            raise ConvertError(f"항목 {record.id} 의 요청이 queries-human.jsonl 에 없다")
        unknown = sorted({one.document for one in record.evidence} - known)
        if unknown:
            raise ConvertError(f"항목 {record.id} 의 근거 문서가 documents.json 에 없다: {unknown}")
        item: dict[str, JsonValue] = {
            "id": record.id,
            "type": TYPES[prefix],
            "request": requests[record.id],
            "evidence": [
                {"document": one.document, "passage": one.passage} for one in record.evidence
            ],
        }
        if record.id in criteria:
            item["criterion"] = criteria[record.id]
        items.append(item)
    lost = sorted(set(criteria) - {record.id for record in evidence})
    if lost:
        raise ConvertError(f"판정 기준이 붙은 항목이 입력에 없어 요지를 잃는다: {', '.join(lost)}")
    return items


def _cell(text: str) -> str:
    return " ".join(text.split()).replace("|", "\\|")


def _name(key: str) -> str:
    # 문서 이름은 검색 서버에 그대로 넣어야 하는 값이라 공백을 다듬지 않는다
    return key.replace("|", "\\|")


def _table(documents: Sequence[_Document], item_count: int) -> str:
    licenses = Counter(document.license for document in documents)
    counted = ", ".join(f"{name} {count}개" for name, count in licenses.most_common())
    rows = [
        f"| `{_name(document.key)}` | {_cell(document.title)} | {_cell(document.publisher)} "
        f"| <{document.source_url.replace('|', '%7C')}> | {_cell(document.license)} |"
        for document in documents
    ]
    return "\n".join(
        [
            f"질문 {item_count}개이고 문서 {len(documents)}개입니다. 이용 조건은 {counted}입니다.",
            "",
            "| 문서 이름 | 제목 | 펴낸 곳 | 받는 주소 | 이용 조건 |",
            "|---|---|---|---|---|",
            *rows,
        ]
    )


def _readme(path: Path, table: str) -> str:
    text = _read(path) if path.exists() else README_TEMPLATE
    head, start, rest = text.partition(TABLE_START)
    _, end, tail = rest.partition(TABLE_END)
    if not start or not end:
        raise ConvertError(f"{path} 에 문서 표의 시작 표지와 끝 표지가 없다")
    # 표와 끝 표지 사이에 빈 줄이 없으면 마크다운 표 검사(`tools/check_md_tables.py`)가 막는다
    return f"{head}{start}\n\n{table}\n\n{end}{tail}"


def convert(engine: Path, out: Path) -> None:
    """`engine`(문서 검색 서버 저장소)의 질문 묶음으로 `out` 의 세트 파일과 안내를 짓는다."""
    source = engine / SOURCE
    evidence = _lines(source / "evidence.jsonl", _Evidence)
    queries = _lines(source / "queries-human.jsonl", _Query)
    _unique(source / "evidence.jsonl", [record.id for record in evidence])
    _unique(source / "queries-human.jsonl", [query.evidence_id for query in queries])
    documents = _documents(source / "documents.json")
    target = out / SET_NAME
    items = _items(evidence, queries, documents, _criteria(target))
    readme = _readme(out / README_NAME, _table(documents, len(items)))
    lines = [{"settings": dict(SETTINGS)}, *items]
    text = "".join(json.dumps(line, ensure_ascii=False) + "\n" for line in lines)
    out.mkdir(parents=True, exist_ok=True)
    target.write_text(text, encoding="utf-8", newline="\n")
    (out / README_NAME).write_text(readme, encoding="utf-8", newline="\n")


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="공개 문서 평가 자료를 평가 세트로 바꾼다")
    parser.add_argument("engine", type=Path, help="문서 검색 서버 저장소(rag-engine)의 폴더")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = parser.parse_args(argv)
    try:
        convert(args.engine, args.out)
    except ConvertError as error:
        print(error, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
