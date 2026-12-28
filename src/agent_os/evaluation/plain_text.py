"""답의 글을 견주기 전에 맞추는 규칙(명세 answer-eval "검색 결과와 출처 줄 읽기").

출처 줄 판독과 글귀 검사가 같이 쓴다. 둘의 맞춤이 다르면 같은 답의 같은 글이 한쪽에서는 맞고
다른 쪽에서는 틀린 것이 된다.
"""

from __future__ import annotations

import re
import unicodedata

_IGNORED = re.compile(r"[\s*_`]+")


def plain(text: str) -> str:
    """NFC로 맞추고 공백과 마크다운의 강조 글자를 지운다. 대소문자와 문장 부호는 남긴다."""
    return _IGNORED.sub("", unicodedata.normalize("NFC", text))
