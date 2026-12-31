"""보고서 파일(HTML, 마크다운)에서 표의 줄과 글을 뽑는 시험 도우미."""

from __future__ import annotations

import re
from html.parser import HTMLParser


class Page(HTMLParser):
    """HTML의 태그 이름과 속성 이름, 글, 표의 줄(칸의 글)을 모은다."""

    def __init__(self) -> None:
        super().__init__()
        self.tags: set[str] = set()
        self.attributes: set[str] = set()
        self.rows: list[list[str]] = []
        self.text = ""
        self._cell: list[str] | None = None

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.tags.add(tag)
        self.attributes.update(name for name, _ in attrs)
        if tag == "tr":
            self.rows.append([])
        if tag in ("td", "th"):
            self._cell = []

    def handle_endtag(self, tag: str) -> None:
        if tag in ("td", "th") and self._cell is not None:
            self.rows[-1].append("".join(self._cell))
            self._cell = None

    def handle_data(self, data: str) -> None:
        self.text += data
        if self._cell is not None:
            self._cell.append(data)


def page_of(text: str) -> Page:
    page = Page()
    page.feed(text)
    page.close()
    return page


def unescaped(markdown: str) -> str:
    return re.sub(r"\\([!-/:-@\[-`{-~])", r"\1", markdown)


def markdown_rows(markdown: str) -> list[list[str]]:
    """표의 줄마다 칸의 글. 이스케이프한 세로줄에서는 나누지 않고 구분 줄은 뺀다."""
    rows = [
        [unescaped(cell.strip()) for cell in re.split(r"(?<!\\)\|", line)[1:-1]]
        for line in markdown.splitlines()
        if line.startswith("| ")
    ]
    return [row for row in rows if set(row) != {"---"}]


def outside_fences(markdown: str) -> str:
    """답을 넣은 울타리 밖의 글."""
    kept: list[str] = []
    fence = ""
    for line in markdown.split("\n"):
        if fence:
            if line == fence:
                fence = ""
        elif re.fullmatch(r"`{3,}", line):
            fence = line
        else:
            kept.append(line)
    assert not fence, "닫히지 않은 울타리"
    return "\n".join(kept)
