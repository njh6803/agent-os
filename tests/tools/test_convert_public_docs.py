"""공개 문서 평가 세트를 짓는 변환 도구(`tools/convert_public_docs.py`).

가짜 문서 검색 저장소 폴더로 돌리고, 이 저장소에 커밋한 `public-docs.jsonl` 과 안내가 제품의 규칙을
지키는지도 본다.
"""

from __future__ import annotations

import json
from collections.abc import Mapping, Sequence
from pathlib import Path

import pytest
from pydantic import JsonValue, TypeAdapter
from tools.convert_public_docs import ConvertError, convert, main

from agent_os.evaluation.set_file import read_set_file

REPO = Path(__file__).resolve().parents[2]
COMMITTED = REPO / "deploy" / "standalone" / "evaluation-sets"

READING = {
    "tool": "search",
    "document": "key",
    "text": "text",
    "title": "title",
    "updated_at": "updated_at",
    "source_line": "{번호}. {제목}, {위치} (갱신일 {갱신일})",
}

DOCUMENTS: tuple[Mapping[str, object], ...] = (
    {
        "key": "laws/개인정보보호법.pdf",
        "title": "개인정보 보호법 (법률, 2026-01-01 시행)",
        "publisher": "법제처",
        "source_url": "https://example.test/a?x=1&y=2",
        "license": "법령 등(저작권법 제7조)",
        "sha256": "쓰지 않는 칸",
    },
    {
        "key": "reports/연구.hwpx",
        "title": "연구 | 보고서",
        "publisher": "연구원",
        "source_url": "https://example.test/b",
        "license": "공공누리 제1유형",
    },
)

EVIDENCE: tuple[Mapping[str, object], ...] = (
    {
        "id": "priv-01",
        "evidence": [
            {"kind": "passage", "document": "laws/개인정보보호법.pdf", "passage": "동의를 받아야"},
            {"kind": "passage", "document": "reports/연구.hwpx", "passage": "확인하여야"},
        ],
        "tags": ["table"],
    },
    {
        "id": "labr-01",
        "evidence": [{"kind": "passage", "document": "reports/연구.hwpx", "passage": "10일"}],
        "tags": [],
    },
)

QUERIES: tuple[Mapping[str, object], ...] = (
    # 근거와 다른 차례이고, 거르기 조건은 버린다
    {"evidence_id": "labr-01", "query": "며칠인가요?"},
    {"evidence_id": "priv-01", "query": "누구에게 동의를 받나요?", "filter": {"a": "b"}},
)


def _jsonl(path: Path, records: Sequence[Mapping[str, object]]) -> None:
    lines = (json.dumps(record, ensure_ascii=False) + "\n" for record in records)
    path.write_text("".join(lines), encoding="utf-8", newline="\n")


def _engine(
    tmp_path: Path,
    *,
    evidence: Sequence[Mapping[str, object]] = EVIDENCE,
    queries: Sequence[Mapping[str, object]] = QUERIES,
    documents: Sequence[Mapping[str, object]] = DOCUMENTS,
) -> Path:
    engine = tmp_path / "rag-engine"
    folder = engine / "evals" / "public-docs"
    folder.mkdir(parents=True, exist_ok=True)
    _jsonl(folder / "evidence.jsonl", evidence)
    _jsonl(folder / "queries-human.jsonl", queries)
    text = json.dumps(list(documents), ensure_ascii=False)
    (folder / "documents.json").write_text(text, encoding="utf-8")
    return engine


_LINE: TypeAdapter[dict[str, JsonValue]] = TypeAdapter(dict[str, JsonValue])


def _lines(out: Path) -> list[dict[str, JsonValue]]:
    text = (out / "public-docs.jsonl").read_text(encoding="utf-8")
    return [_LINE.validate_json(line) for line in text.splitlines()]


def test_첫_줄은_읽는_법이고_항목은_근거의_차례로_짓는다(tmp_path: Path) -> None:
    out = tmp_path / "out"
    convert(_engine(tmp_path), out)
    assert _lines(out) == [
        {"settings": {"reading": READING}},
        {
            "id": "priv-01",
            "type": "개인정보",
            "request": "누구에게 동의를 받나요?",
            "evidence": [
                {"document": "laws/개인정보보호법.pdf", "passage": "동의를 받아야"},
                {"document": "reports/연구.hwpx", "passage": "확인하여야"},
            ],
        },
        {
            "id": "labr-01",
            "type": "근로·주거",
            "request": "며칠인가요?",
            "evidence": [{"document": "reports/연구.hwpx", "passage": "10일"}],
        },
    ]


def test_짓는_파일은_줄_끝이_LF_뿐이다(tmp_path: Path) -> None:
    out = tmp_path / "out"
    convert(_engine(tmp_path), out)
    assert b"\r" not in (out / "public-docs.jsonl").read_bytes()
    assert b"\r" not in (out / "README.md").read_bytes()


def test_지은_파일은_제품의_파일_검사를_지난다(tmp_path: Path) -> None:
    out = tmp_path / "out"
    convert(_engine(tmp_path), out)
    check = read_set_file((out / "public-docs.jsonl").read_text(encoding="utf-8"), None)
    assert check.problems == ()
    assert len(check.items) == 2
    assert check.settings_from == "file"


def test_다시_돌려도_항목_번호로_찾아_판정_기준을_지킨다(tmp_path: Path) -> None:
    out = tmp_path / "out"
    engine = _engine(tmp_path)
    convert(engine, out)
    path = out / "public-docs.jsonl"
    lines = path.read_text(encoding="utf-8").splitlines()
    second = {**_LINE.validate_json(lines[2]), "criterion": "10일이라고 답한다."}
    lines[2] = json.dumps(second, ensure_ascii=False)
    path.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
    # 근거의 차례가 바뀌어도 번호를 따라간다
    _engine(tmp_path, evidence=tuple(reversed(EVIDENCE)))
    convert(engine, out)
    by_id = {line["id"]: line for line in _lines(out)[1:]}
    assert by_id["labr-01"]["criterion"] == "10일이라고 답한다."
    assert "criterion" not in by_id["priv-01"]


def test_판정_기준이_붙은_항목이_사라지면_멈춘다(tmp_path: Path) -> None:
    out = tmp_path / "out"
    engine = _engine(tmp_path)
    convert(engine, out)
    path = out / "public-docs.jsonl"
    before = path.read_text(encoding="utf-8").replace(
        '"request": "며칠인가요?"', '"request": "며칠인가요?", "criterion": "요지"'
    )
    path.write_text(before, encoding="utf-8", newline="\n")
    _engine(tmp_path, evidence=EVIDENCE[:1], queries=QUERIES[1:])
    with pytest.raises(ConvertError, match="labr-01"):
        convert(engine, out)
    assert path.read_text(encoding="utf-8") == before


UNKNOWN_PREFIX: tuple[Mapping[str, object], ...] = ({"id": "zzzz-01", "evidence": ()},)
UNKNOWN_DOCUMENT: tuple[Mapping[str, object], ...] = (
    {"id": "priv-01", "evidence": ({"kind": "passage", "document": "a.pdf", "passage": "b"},)},
)
NOT_A_PASSAGE: tuple[Mapping[str, object], ...] = (
    {"id": "priv-01", "evidence": ({"kind": "page", "document": "a", "passage": "b"},)},
)


@pytest.mark.parametrize(
    ("evidence", "queries", "expected"),
    [
        pytest.param(EVIDENCE, QUERIES[1:], "labr-01", id="요청이_없다"),
        pytest.param((*EVIDENCE, EVIDENCE[0]), QUERIES, "겹친다: priv-01", id="근거_번호가_겹친다"),
        pytest.param(EVIDENCE, (*QUERIES, QUERIES[0]), "겹친다: labr-01", id="요청_번호가_겹친다"),
        pytest.param(UNKNOWN_DOCUMENT, QUERIES, "documents.json 에 없다", id="목록에_없는_문서"),
        pytest.param(
            UNKNOWN_PREFIX,
            ({"evidence_id": "zzzz-01", "query": "?"},),
            "zzzz",
            id="모르는_머리",
        ),
        pytest.param(NOT_A_PASSAGE, QUERIES, "kind", id="구절이_아닌_근거"),
    ],
)
def test_읽지_못할_입력이면_멈추고_아무것도_쓰지_않는다(
    tmp_path: Path,
    evidence: Sequence[Mapping[str, object]],
    queries: Sequence[Mapping[str, object]],
    expected: str,
) -> None:
    out = tmp_path / "out"
    with pytest.raises(ConvertError, match=expected):
        convert(_engine(tmp_path, evidence=evidence, queries=queries), out)
    assert not out.exists()


def test_항목_번호의_머리마다_유형을_짓는다(tmp_path: Path) -> None:
    heads = ("priv", "open", "labr", "cons", "cult", "radi")
    evidence = [{**EVIDENCE[1], "id": f"{head}-01"} for head in heads]
    queries = [{"evidence_id": f"{head}-01", "query": "?"} for head in heads]
    out = tmp_path / "out"
    convert(_engine(tmp_path, evidence=evidence, queries=queries), out)
    assert [line["type"] for line in _lines(out)[1:]] == [
        "개인정보",
        "공공데이터",
        "근로·주거",
        "소비자",
        "문화",
        "전파",
    ]


def test_문서_목록을_읽지_못하면_멈춘다(tmp_path: Path) -> None:
    engine = _engine(tmp_path, documents=[{"key": "a.pdf"}])
    with pytest.raises(ConvertError, match="documents.json"):
        convert(engine, tmp_path / "out")


@pytest.mark.parametrize(
    ("added", "expected"),
    [
        pytest.param("{깨진 줄", "읽지 못했다", id="깨진_줄"),
        pytest.param('{"id": "priv-01", "request": "?"}', "겹친다: priv-01", id="번호가_겹친다"),
        pytest.param('{"request": "?", "criterion": "요지"}', "항목 번호가 없다", id="번호가_없다"),
    ],
)
def test_이미_있는_세트_파일이_요지를_잃게_하면_멈추고_그대로_둔다(
    tmp_path: Path, added: str, expected: str
) -> None:
    out = tmp_path / "out"
    engine = _engine(tmp_path)
    convert(engine, out)
    path = out / "public-docs.jsonl"
    before = path.read_text(encoding="utf-8") + added + "\n"
    path.write_text(before, encoding="utf-8", newline="\n")
    with pytest.raises(ConvertError, match=expected):
        convert(engine, out)
    assert path.read_text(encoding="utf-8") == before


def test_이미_있는_파일에서_판정_기준_말고는_새로_지은_값으로_덮는다(tmp_path: Path) -> None:
    # 모듈 독스트링의 '못 보는 것'
    out = tmp_path / "out"
    engine = _engine(tmp_path)
    convert(engine, out)
    path = out / "public-docs.jsonl"
    edited = path.read_text(encoding="utf-8").replace("며칠인가요?", "손으로 고친 요청")
    path.write_text(edited, encoding="utf-8", newline="\n")
    convert(engine, out)
    assert "손으로 고친 요청" not in path.read_text(encoding="utf-8")


def test_안내의_표는_문서마다_한_줄이고_이용_조건을_센다(tmp_path: Path) -> None:
    out = tmp_path / "out"
    convert(_engine(tmp_path), out)
    readme = (out / "README.md").read_text(encoding="utf-8")
    assert (
        "| `laws/개인정보보호법.pdf` | 개인정보 보호법 (법률, 2026-01-01 시행) | 법제처 "
        "| <https://example.test/a?x=1&y=2> | 법령 등(저작권법 제7조) |"
    ) in readme
    # 세로줄은 칸을 가르지 않게 막는다
    assert "| 연구 \\| 보고서 |" in readme
    assert "질문 2개" in readme
    assert "문서 2개" in readme
    assert "공공누리 제1유형 1개" in readme
    assert "법령 등(저작권법 제7조) 1개" in readme


def test_다시_돌려도_안내의_표_밖_글은_남는다(tmp_path: Path) -> None:
    out = tmp_path / "out"
    engine = _engine(tmp_path)
    convert(engine, out)
    readme = out / "README.md"
    readme.write_text(
        readme.read_text(encoding="utf-8") + "\n## 다른 세트\n\n손으로 쓴 글.\n",
        encoding="utf-8",
        newline="\n",
    )
    changed = [{**DOCUMENTS[0], "title": "새 제목"}, DOCUMENTS[1]]
    _engine(tmp_path, documents=changed)
    convert(engine, out)
    text = readme.read_text(encoding="utf-8")
    assert "새 제목" in text
    assert "개인정보 보호법 (법률" not in text
    assert text.endswith("## 다른 세트\n\n손으로 쓴 글.\n")


def test_안내에_표의_자리_표지가_없으면_멈춘다(tmp_path: Path) -> None:
    out = tmp_path / "out"
    out.mkdir()
    (out / "README.md").write_text("# 평가 세트\n", encoding="utf-8")
    with pytest.raises(ConvertError, match="표지"):
        convert(_engine(tmp_path), out)
    assert not (out / "public-docs.jsonl").exists()


def test_명령은_저장소_폴더를_받고_없으면_1로_끝난다(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    out = tmp_path / "out"
    assert main([str(_engine(tmp_path)), "--out", str(out)]) == 0
    assert (out / "public-docs.jsonl").is_file()
    assert main([str(tmp_path / "없다"), "--out", str(out)]) == 1
    assert "evidence.jsonl" in capsys.readouterr().err


def test_이_저장소의_공개_문서_세트는_제품의_파일_검사를_지난다() -> None:
    check = read_set_file((COMMITTED / "public-docs.jsonl").read_text(encoding="utf-8"), None)
    assert check.problems == ()
    assert check.problem_count == 0
    assert check.settings_from == "file"
    assert check.settings.reading.model_dump() == READING
    assert len(check.items) == 155
    assert all(item.evidence for item in check.items)


def test_이_저장소의_안내는_세트의_근거_문서를_모두_표에_적는다() -> None:
    check = read_set_file((COMMITTED / "public-docs.jsonl").read_text(encoding="utf-8"), None)
    readme = (COMMITTED / "README.md").read_text(encoding="utf-8")
    documents = {evidence.document for item in check.items for evidence in item.evidence}
    assert documents != set()
    assert [name for name in sorted(documents) if f"| `{name}` |" not in readme] == []
