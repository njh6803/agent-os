"""출처 줄을 알아보는 규칙 가운데 경계의 값(answer-eval 03). 답과 결과의 사례표는 관리 API로
`tests/test_evaluation_results_http.py`가 본다."""

from __future__ import annotations

import time

import pytest

from agent_os.evaluation.retrieval import Piece
from agent_os.evaluation.source_lines import MAX_LINE_LENGTH, cited, recognizable

SHAPE = "{번호}. {제목}, {위치} (갱신일 {갱신일})"
PIECE = Piece(document="a.docx", text="본문", title="제목", updated_at="2026-10-01")


@pytest.mark.parametrize(
    ("shape", "expected"),
    [
        (SHAPE, True),
        ("{제목} ({갱신일})", True),
        ("[{번호}] {제목}", True),
        ("출처: {제목}", True),
        ("{번호}. {제목}", False),
        ("{번호}) {제목}", False),
        ("{제목}", False),
        ("- {제목}, {위치}", False),
    ],
)
def test_갱신일이_없고_글자도_대괄호도_없는_모양은_알아볼_수_없다(
    shape: str, *, expected: bool
) -> None:
    assert recognizable(shape) is expected


@pytest.mark.parametrize("marker", ["1. ", "12) ", "- ", "> ", "- 1. "])
def test_모양에_번호가_없어도_번호_목록_기호를_붙인_출처_줄을_알아본다(marker: str) -> None:
    read = cited(f"{marker}제목 (갱신일 2026-10-01)", [PIECE], "{제목} (갱신일 {갱신일})")
    assert (read.documents, read.has_source_line, read.unlisted) == ({"a.docx"}, True, False)


def test_번호와_점으로_시작하는_제목은_목록_기호로_먹히지_않는다() -> None:
    piece = Piece(document="b.docx", text="본문", title="1.5배 수당", updated_at="2026-10-01")
    read = cited("1.5배 수당 (갱신일 2026-10-01)", [piece], "{제목} (갱신일 {갱신일})")
    assert (read.documents, read.unlisted) == ({"b.docx"}, False)


def test_자리를_가르는_글자가_없는_모양에_긴_숫자_줄이_와도_곧바로_읽는다() -> None:
    shape = "{번호} {제목} {위치} (갱신일 {갱신일})"
    began = time.perf_counter()
    read = cited("1" * MAX_LINE_LENGTH, [PIECE], shape)
    took = time.perf_counter() - began
    assert (read.has_source_line, read.unlisted) == (False, False)
    # 홀로 돌면 0.01초가 안 되고, 정규식으로 대 보면 이 줄 하나에 수십 초가 걸린다
    assert took < 5


def test_2000자까지의_줄은_출처_줄이고_넘으면_아니다() -> None:
    head, tail = "1. 제목, ", " (갱신일 2026-10-01)"
    exact = head + "가" * (MAX_LINE_LENGTH - len(head) - len(tail)) + tail
    assert len(exact) == MAX_LINE_LENGTH == 2000
    assert cited(exact, [PIECE], SHAPE).documents == {"a.docx"}
    longer = cited(exact.replace("가", "가가", 1), [PIECE], SHAPE)
    assert (longer.documents, longer.has_source_line, longer.unlisted) == (set(), False, False)
