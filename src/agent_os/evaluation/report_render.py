"""보고서 모델을 파일의 글로 적는다(명세 answer-eval "보고서 파일").

HTML은 파일 하나로 끝나고 스크립트와 바깥에서 받아 오는 자원이 없다. 마크다운은 답을 그 안의
백틱보다 긴 울타리에 넣고, 그 밖의 바깥에서 온 글은 ASCII 문장 부호를 모두 역슬래시로
이스케이프한다. CommonMark는 모든 ASCII 문장 부호의 역슬래시를 받으므로 마크다운이나 HTML이 뜻을
두는 글자가 하나도 남지 않는다. 그림이나 링크가 되면 보고서를 여는 순간 바깥 주소를 부를 수 있다.
"""

from __future__ import annotations

import html
import json
import re
import string
from collections.abc import Sequence

from agent_os.evaluation.content import replace_unstorable
from agent_os.evaluation.report import ReportDocument
from agent_os.evaluation.report_layout import (
    AnswerText,
    Block,
    Foreign,
    Heading,
    Inline,
    Paragraph,
    Table,
    layout,
    title,
)

_NEWLINES = re.compile(r"\r\n|\r|\n")
_PUNCTUATION = re.compile(f"([{re.escape(string.punctuation)}])")
_BACKTICKS = re.compile(r"`+")
_MIN_FENCE = 3

# 바깥에서 아무것도 받아 오지 않게 막는다. 스타일은 이 파일 안의 것 하나다
_CSP = "default-src 'none'; style-src 'unsafe-inline'"
_STYLE = """
body { font-family: system-ui, sans-serif; margin: 2rem auto; max-width: 60rem; padding: 0 1rem; }
table { border-collapse: collapse; margin: 0.5rem 0 1rem; }
th, td { border: 1px solid #999; padding: 0.3rem 0.6rem; text-align: left; vertical-align: top; }
pre { white-space: pre-wrap; overflow-wrap: anywhere; border: 1px solid #999; padding: 0.6rem; }
"""


def render_json(document: ReportDocument) -> str:
    text = json.dumps(document.model_dump(mode="json"), ensure_ascii=False, indent=2)
    return replace_unstorable(text)


def render_html(document: ReportDocument) -> str:
    heading = _html_inline(title(document))
    # `<title>`은 태그를 읽지 않아 `<br>`이 글자로 보이므로 세트 이름의 줄바꿈을 빈칸으로 바꾼다
    tab = html.escape(
        " ".join(
            _NEWLINES.sub(" ", part.text) if isinstance(part, Foreign) else part
            for part in title(document)
        )
    )
    body = "\n".join(_html_block(block) for block in layout(document))
    return replace_unstorable(
        "<!doctype html>\n"
        '<html lang="ko">\n<head>\n<meta charset="utf-8">\n'
        f'<meta http-equiv="Content-Security-Policy" content="{_CSP}">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
        f"<title>{tab}</title>\n<style>{_STYLE}</style>\n</head>\n"
        f"<body>\n<h1>{heading}</h1>\n{body}\n</body>\n</html>\n"
    )


def render_markdown(document: ReportDocument) -> str:
    blocks = [f"# {_md_inline(title(document))}"]
    blocks += [_md_block(block) for block in layout(document)]
    return replace_unstorable("\n\n".join(blocks) + "\n")


def _html_inline(content: Inline) -> str:
    return "".join(
        "<br>".join(html.escape(line) for line in _NEWLINES.split(part.text))
        if isinstance(part, Foreign)
        else html.escape(part)
        for part in content
    )


def _html_block(block: Block) -> str:
    match block:
        case Heading(level=level, content=content):
            return f"<h{level}>{_html_inline(content)}</h{level}>"
        case Paragraph(content=content):
            return f"<p>{_html_inline(content)}</p>"
        case Table(headers=headers, rows=rows):
            head = "".join(f"<th>{html.escape(one)}</th>" for one in headers)
            body = "\n".join(
                "<tr>" + "".join(f"<td>{_html_inline(cell)}</td>" for cell in row) + "</tr>"
                for row in rows
            )
            return f"<table>\n<thead><tr>{head}</tr></thead>\n<tbody>\n{body}\n</tbody>\n</table>"
        case AnswerText(text=text):
            # `<pre>` 바로 뒤의 줄바꿈 하나는 HTML이 버리므로 하나를 더 둔다
            return f"<pre>\n{html.escape(text)}</pre>"


def _md_inline(content: Inline) -> str:
    return "".join(
        "<br>".join(_PUNCTUATION.sub(r"\\\1", line) for line in _NEWLINES.split(part.text))
        if isinstance(part, Foreign)
        else part
        for part in content
    )


def _md_block(block: Block) -> str:
    match block:
        case Heading(level=level, content=content):
            return f"{'#' * level} {_md_inline(content)}"
        case Paragraph(content=content):
            return _md_inline(content)
        case Table(headers=headers, rows=rows):
            lines = [_md_row(headers), _md_row(("---",) * len(headers))]
            lines += [_md_row(tuple(_md_inline(cell) for cell in row)) for row in rows]
            return "\n".join(lines)
        case AnswerText(text=text):
            longest = max((len(run) for run in _BACKTICKS.findall(text)), default=0)
            fence = "`" * max(_MIN_FENCE, longest + 1)
            return f"{fence}\n{text}\n{fence}"


def _md_row(cells: Sequence[str]) -> str:
    # 제품이 지은 칸에는 세로줄이 없고 바깥에서 온 글의 것은 `_md_inline`이 이스케이프했다
    return "| " + " | ".join(cells) + " |"
