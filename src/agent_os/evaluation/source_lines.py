"""답의 출처 줄을 알아보고 어느 문서의 줄인지 고른다(명세 answer-eval "검색 결과와 출처 줄 읽기").

줄과 모양과 제목을 똑같이 NFC로 맞추고 공백과 마크다운의 강조 글자를 지운 뒤, 검색한 조각들의 제목과
갱신일을 모양의 자리에 넣어 맞는 것을 고른다. 줄을 쉼표에서 잘라 제목을 읽지 않는다. 실제 모델의
답으로 잰 규칙은 `.scratch/answer-eval/probes/answer_and_judge.py`의 `answers`다. 여기는 명세를 따라
그 프로브와 다르게 읽는 자리가 있다. 줄 끝은 마침표만 견디고(프로브는 `[.,;]*`), 번호 목록 기호를
견디고, 긴 줄과 빈 제목을 거르며, 모양만으로 알아볼 수 없는 출처 줄을 따로 다룬다.
"""

from __future__ import annotations

import re
import unicodedata
from collections.abc import Sequence
from dataclasses import dataclass

from agent_os.evaluation.retrieval import Piece

# 모양을 대 보는 시간이 줄 길이보다 훨씬 빠르게 늘어 줄의 길이를 묶는다
MAX_LINE_LENGTH = 2000

_PLACES = re.compile(r"(\{(?:번호|제목|위치|갱신일)\})")
_IGNORED = re.compile(r"[\s*_`]+")
_DATE = r"\d{4}-\d{2}-\d{2}"
_UPDATED_AT_PLACE = "{갱신일}"
_PLACE_OF_LOCATION = "{위치}"


@dataclass(frozen=True)
class Citations:
    """답에서 알아본 출처. `unlisted`는 검색 결과에 없는 출처가 있는지이고, 모양만으로 출처 줄을
    알아볼 수 없으면 세지 않아 `None`이다."""

    documents: frozenset[str]
    has_source_line: bool
    unlisted: bool | None


def recognizable(source_line: str) -> bool:
    """출처 줄이 본문의 번호 목록이나 보통 문장과 갈리는 모양인가. 갱신일이 있거나, 자리들을 뺀
    나머지에 글자나 대괄호가 있으면 그렇다."""
    if _UPDATED_AT_PLACE in source_line:
        return True
    rest = _PLACES.sub("", _plain(source_line))
    return any(one.isalpha() or one in "[]" for one in rest)


def cited(answer: str, pieces: Sequence[Piece], source_line: str) -> Citations:
    """답의 줄마다 출처 줄 모양에 맞는지 보고, 검색한 조각 가운데 제목과 갱신일이 맞는 문서를
    고른다. 여럿이 맞으면 제목이 가장 긴 것이다. 모양으로 알아볼 수 없는 출처 줄이면 검색한 문서와
    맞은 줄만 출처 줄로 본다."""
    countable = recognizable(source_line)
    shape = _pattern(source_line)
    # 지우고 나면 빈 제목은 어느 줄에나 맞아 넣지 않는다
    usable = {
        (piece.document, _plain(piece.title), piece.updated_at)
        for piece in pieces
        if _plain(piece.title)
    }
    documents: set[str] = set()
    has_source_line = False
    unlisted = False
    for written in answer.splitlines():
        if len(written) > MAX_LINE_LENGTH:
            continue
        line = _plain(written)
        if shape.fullmatch(line) is None:
            continue
        hits = [
            (document, title)
            for document, title, updated_at in usable
            if _pattern(source_line, title, updated_at).fullmatch(line)
        ]
        if not hits:
            if countable:
                has_source_line = True
                unlisted = True
            continue
        has_source_line = True
        longest = max(len(title) for _, title in hits)
        documents.update(document for document, title in hits if len(title) == longest)
    return Citations(frozenset(documents), has_source_line, unlisted if countable else None)


def _plain(text: str) -> str:
    """NFC로 맞추고 공백과 마크다운의 강조 글자를 지운 글. 제목과 줄과 모양에 똑같이 건다."""
    return _IGNORED.sub("", unicodedata.normalize("NFC", text))


def _pattern(source_line: str, title: str = "", updated_at: str = "") -> re.Pattern[str]:
    """출처 줄 모양을 줄 하나에 대 볼 식으로 바꾼다. 제목과 갱신일을 주면 그 문서의 줄만 맞고, 주지
    않으면 제목 자리는 무엇이 와도, 갱신일 자리는 날짜 꼴이면 맞는다. 위치는 바로 앞의 구분 글자와
    함께 없어도 된다. 줄 앞의 목록 기호(번호 목록의 `1.`·`1)`도)와 줄 끝의 마침표는 견딘다."""
    fills = {
        "{번호}": r"\d+",
        "{제목}": re.escape(title) if title else ".+?",
        _UPDATED_AT_PLACE: re.escape(updated_at) if updated_at else _DATE,
        "": "",
    }
    parts = [*_PLACES.split(_plain(source_line)), ""]
    built = ""
    for literal, place in zip(parts[::2], parts[1::2], strict=True):
        if place == _PLACE_OF_LOCATION:
            built += f"(?:{re.escape(literal)}.+?)?"
        else:
            built += re.escape(literal) + fills[place]
    return re.compile(rf"[-+>•]*(?:\d+[.)])?{built}\.*")
