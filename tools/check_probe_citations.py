"""명세의 `(쟀다 …)` 인용이 프로브 파일과 회차 이름을 드는지 본다. 경고만 하고 막지 않는다.

왜. 명세가 프로브의 결과를 잰 상황보다 넓혀 적은 것을 리뷰가 되풀이해 잡았다(대기열 565). 글을 직접
넘겨 잰 것을 파일에서 읽는 길의 사실로 적는 식이다. 지침(`.claude/rules/probes.md`)과 계기 훅
(`tools/hook_probe_citing_doc.py`)이 있는데도 났다. 인용마다 회차 이름을 적게 하면 쓰는 쪽이 그
회차를 열어 보고, 읽는 쪽이 무엇을 어떤 길로 쟀는지 바로 대 본다. 문장이 그 회차를 넘었는지는
판정하지 않는다. 인용의 꼴은 `docs/agents/issue-tracker.md` 의 "프로브와 근거" 절이 원천이다.

대상은 명세(`.scratch/<기능>/spec.md`)이고, 그 밖의 마크다운은 넘겨받아도 읽지 않는다. 인용은
`(쟀다` 나 `(실측` 으로 시작하는 괄호다. 펜스와 코드 스팬 안의 것은 빼고, 괄호의 짝은 문단 안에서
짓는다.

판정은 차례로 셋이다. 걸리는 첫 까닭 하나를 낸다.
1. 괄호 안의 코드 스팬 가운데 하나가 프로브를 가리키는가. 프로브는 `.scratch/**/probes/` 아래의
   파일이나 폴더다(`probes/` 폴더 자체는 치지 않는다). 저장소 루트나 명세 폴더에서 시작하는 경로,
   또는 뒷부분(파일 이름)으로 적는다. 명세의 기능에 맞는 것이 있으면 그것만 본다. `:12` 꼴의 줄
   번호는 뗀다.
2. 회차 이름이 있는가. 나머지 코드 스팬과 큰따옴표 안의 글 가운데 글자가 든 `MIN_NAME` 자 이상이다.
3. 그 이름 가운데 하나가 가리킨 프로브의 글에 있는가. 앞뒤가 영문·숫자·밑줄이면 다른 낱말로 본다.
   백틱과 강조 별표는 양쪽에서 벗긴다.

pre-commit 이 스테이지한 명세를 넘긴다. 기본은 작업 트리가 HEAD 에 더한 줄에 걸친 인용만 보고
(`tools/check_quotes.py` 의 `added_lines`. HEAD 와 다르지 않은 파일과 git 이 읽지 못한 파일은 전체를
본다), `--all-lines` 는 늘 전체를 본다. 인자에 파일이 없으면 모든 명세다. 경고가 없어도 본 인용 수를
찍는다.

못 보는 것:
- 문장이 그 회차가 잰 범위를 넘었는지. 이름이 맞으면 지난다. 리뷰가 본다.
- 회차 이름이 아닌 글. 그 프로브에 있는 아무 낱말이나 코드 스팬으로 적어도 지난다. 이름 하나만
  맞으면 지나므로, 틀린 회차 이름 옆에 맞는 낱말이 있어도 지난다. 폴더를 가리키면 그 안의 README
  까지 보므로 더 쉽게 지난다.
- `쟀다`·`실측` 으로 시작하지 않는 괄호("(이 PC 에서 쟀다)"), 바로 뒤에 한글이 붙은 괄호
  ("(실측으로", "(쟀다면"), 괄호 밖의 근거 문장.
- 백틱 밖에 적은 경로, `..` 로 거슬러 올라가는 경로, `#L12` 꼴 줄 번호가 붙은 경로. 가리키지 않은
  것으로 경고한다(거짓 양성).
- 프로브의 파일이나 폴더 이름과 같은 회차 이름. 경로로만 읽어 회차 이름이 없다고 경고한다(거짓
  양성).
- `MIN_NAME` 자보다 짧은 회차 이름. 이름으로 세지 않는다(거짓 양성).
- 괄호 안의 `1)` 같은 짝 없는 닫는 괄호. 거기서 인용이 끝난 것으로 읽어 뒤의 프로브를 놓친다(거짓
  양성).
- 닫히지 않은 괄호는 빈 줄까지 읽는다. 빈 줄 없이 이어진 다음 목록 항목의 프로브와 이름으로 지난다.
- 줄을 넘는 코드 스팬. 한 줄 안에서만 짓는다. 그 안의 `(쟀다` 는 인용으로 센다(거짓 양성).
- 인용문(`>`) 안의 펜스. 코드로 보지 않아 그 안의 `(쟀다` 를 인용으로 센다(거짓 양성).
- 실행 중에 지어지는 회차 이름(f-string). 프로브의 글에 없어 경고한다. 이름의 재료가 되는 목록의
  값을 적는다.
- ADR, 코드 주석, 일지의 인용. 명세만 본다.
- 고치지 않은 옛 인용. 다만 명세는 문단이 한 줄이라, 그 줄의 다른 자리를 고치면 옛 인용도 경고한다
  (거짓 양성).
"""

from __future__ import annotations

import io
import os
import re
import sys
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path

if __package__ in (None, ""):  # 스크립트로 부르면 저장소 루트가 import 경로에 없다
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools.check_quotes import LineFilter, added_lines, blank_fences, normalize  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
MIN_NAME = 3
_SKIPPED_DIRS = frozenset({"node_modules", "__pycache__", ".venv"})
_OPENING = re.compile(r"\((?:쟀다|실측)(?![가-힣])")
# 여는 백틱과 같은 수의 백틱으로 닫힌 것이 코드 스팬이다. 안의 다른 길이 백틱은 글이다.
_CODE_SPAN = re.compile(r"(?<!`)(?P<fence>`+)(?!`)(?P<body>[^\n]+?)(?<!`)(?P=fence)(?!`)")
_QUOTED = re.compile(r"[\"“]([^\"”\n]+)[\"”]")
_PARAGRAPH_END = re.compile(r"\n[ \t]*\n")
_LINE_NUMBER = re.compile(r":\d+(?:-\d+)?$")
_LETTER = re.compile(r"[^\W\d_]")

NO_PROBE = (
    "프로브 파일을 가리키지 않는다. `probes/` 아래의 파일이나 폴더를 백틱으로 적는다."
    ' 프로브로 잰 것이 아니면 "손으로 봤다"처럼 근거의 종류를 바꿔 적는다'
)
NO_NAME = "회차 이름이 없다. 그 프로브에 글자 그대로 있는 회차 이름을 백틱이나 큰따옴표로 적는다"
NOT_IN_PROBE = "{names}: 가리킨 프로브에 글자 그대로 없다. 프로브를 열어 잰 회차의 이름을 옮긴다"


@dataclass(frozen=True)
class Citation:
    first_line: int
    last_line: int
    text: str  # 괄호까지 든 원문


@dataclass(frozen=True)
class Report:
    warnings: list[str]
    files_read: int
    files_whole: int
    citations_checked: int


def _closing(masked: str, start: int) -> int:
    """`start` 의 여는 괄호에 맞는 닫는 괄호 다음 자리. 문단 안에 없으면 문단의 끝."""
    boundary = _PARAGRAPH_END.search(masked, start)
    end = boundary.start() if boundary else len(masked)
    depth = 0
    for index in range(start, end):
        if masked[index] == "(":
            depth += 1
        elif masked[index] == ")":
            depth -= 1
            if depth == 0:
                return index + 1
    return end


def _mask_code(text: str) -> str:
    """코드 스팬 안의 글을 같은 길이의 밑줄로 가린다. 글자의 자리는 원문과 같다."""

    def hidden(match: re.Match[str]) -> str:
        fence = match.group("fence")
        return fence + "_" * len(match.group("body")) + fence

    return _CODE_SPAN.sub(hidden, text)


def citations_in(markdown: str) -> list[Citation]:
    """`(쟀다`·`(실측` 으로 시작하는 괄호. 코드 안의 괄호는 짝에 넣지 않는다."""
    text = blank_fences(markdown)
    masked = _mask_code(text)
    citations: list[Citation] = []
    for match in _OPENING.finditer(masked):
        end = _closing(masked, match.start())
        first = masked.count("\n", 0, match.start()) + 1
        last = first + masked.count("\n", match.start(), end)
        citations.append(Citation(first, last, text[match.start() : end]))
    return citations


def probe_paths(root: Path) -> list[tuple[str, Path]]:
    """`.scratch/**/probes/` 아래의 파일과 폴더. (루트에서의 posix 경로, 경로)."""
    found: list[tuple[str, Path]] = []
    for folder, directories, files in os.walk(root / ".scratch"):
        directories[:] = [name for name in directories if name not in _SKIPPED_DIRS]
        relative = Path(folder).relative_to(root)
        if "probes" not in relative.parts:
            continue
        if relative.name != "probes":  # `probes/` 자체는 어느 프로브도 가리키지 않는다
            found.append((relative.as_posix(), Path(folder)))
        found.extend(((relative / name).as_posix(), Path(folder) / name) for name in files)
    return found


def _referred(token: str, feature: str, paths: Sequence[tuple[str, Path]]) -> list[Path]:
    """코드 스팬 하나가 가리키는 프로브. 가리키지 않으면 빈 목록.

    이미 훑은 `probes/` 목록과 글로만 맞대므로 그 밖의 파일은 열지 않는다.
    """
    wanted = _LINE_NUMBER.sub("", token.strip()).replace("\\", "/").removeprefix("./").rstrip("/")
    if not wanted:
        return []
    matched = [
        (relative, path)
        for relative, path in paths
        if relative == wanted or relative.endswith("/" + wanted)
    ]
    own = [path for relative, path in matched if relative.startswith(f".scratch/{feature}/")]
    return own or [path for _, path in matched]


def _text_of(paths: Sequence[tuple[str, Path]], targets: Sequence[Path]) -> str:
    """가리킨 프로브(폴더면 그 아래 전부)의 글."""
    texts: list[str] = []
    for _, path in paths:
        if path.is_file() and any(path == target or target in path.parents for target in targets):
            try:
                texts.append(normalize(path.read_text(encoding="utf-8")))
            except (OSError, UnicodeDecodeError):
                continue
    return "\n".join(texts)


def judge(citation: Citation, feature: str, paths: Sequence[tuple[str, Path]]) -> str | None:
    """인용 하나가 어긋난 까닭. 맞으면 None."""
    targets: list[Path] = []
    names: list[str] = []
    for span in _CODE_SPAN.finditer(citation.text):
        token = span.group("body")
        referred = _referred(token, feature, paths)
        targets.extend(referred)
        if not referred:
            names.append(token)
    # 따옴표의 짝은 코드를 가린 글에서 짓고, 이름은 원문에서 자른다.
    names.extend(
        citation.text[quoted.start(1) : quoted.end(1)]
        for quoted in _QUOTED.finditer(_mask_code(citation.text))
    )
    names = [normalize(name).strip() for name in names]
    names = [name for name in names if len(name) >= MIN_NAME and _LETTER.search(name)]
    if not targets:
        return NO_PROBE
    if not names:
        return NO_NAME
    probe_text = _text_of(paths, targets)
    for name in names:
        if re.search(rf"(?<![A-Za-z0-9_]){re.escape(name)}(?![A-Za-z0-9_])", probe_text):
            return None
    return NOT_IN_PROBE.format(names=", ".join(f"`{name}`" for name in names))


def _feature_of(path: Path, root: Path) -> str | None:
    """명세 `.scratch/<기능>/spec.md` 의 기능 이름. 명세가 아니면 None."""
    try:
        parts = path.resolve().relative_to(root.resolve()).parts
    except ValueError:
        return None
    if len(parts) == 3 and parts[0] == ".scratch" and parts[2] == "spec.md":
        return parts[1]
    return None


def default_files(root: Path = ROOT) -> list[Path]:
    return sorted((root / ".scratch").glob("*/spec.md"))


def check(
    files: Sequence[Path], root: Path = ROOT, line_filter: LineFilter | None = None
) -> Report:
    """명세들의 인용 가운데 어긋난 것(파일:줄: 인용 — 까닭)과 본 범위."""
    paths = probe_paths(root)
    warnings: list[str] = []
    files_read = files_whole = citations_checked = 0
    for path in files:
        feature = _feature_of(path, root)
        if feature is None:
            continue
        try:
            markdown = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        allowed = line_filter(path) if line_filter is not None else None
        files_read += 1
        if allowed is None:
            files_whole += 1
        for citation in citations_in(markdown):
            lines = range(citation.first_line, citation.last_line + 1)
            if allowed is not None and allowed.isdisjoint(lines):
                continue
            citations_checked += 1
            reason = judge(citation, feature, paths)
            if reason is not None:
                shown = " ".join(citation.text.split())
                shown = shown if len(shown) <= 60 else shown[:57] + "…"
                relative = path.resolve().relative_to(root.resolve()).as_posix()
                warnings.append(f"{relative}:{citation.first_line}: {shown} — {reason}")
    return Report(warnings, files_read, files_whole, citations_checked)


def main(argv: list[str]) -> int:
    stream = sys.stdout
    if isinstance(stream, io.TextIOWrapper):
        stream.reconfigure(encoding="utf-8")
    root = ROOT
    all_lines = False
    names: list[str] = []
    arguments = iter(argv)
    for argument in arguments:
        if argument == "--root":
            root = Path(next(arguments)).resolve()
        elif argument == "--all-lines":
            all_lines = True
        else:
            names.append(argument)
    files = [Path(name) for name in names] or default_files(root)

    def changed(path: Path) -> set[int] | None:
        return added_lines(path, root)

    report = check(files, root, None if all_lines else changed)
    for warning in report.warnings:
        print(warning)
    scope = (
        f"파일 {report.files_read}개(그중 전체를 본 것 {report.files_whole}개)에서 "
        f"인용 {report.citations_checked}건"
    )
    if report.warnings:
        print(
            f"프로브 인용 경고 {len(report.warnings)}건({scope} 중). 막지 않는다. 꼴은 "
            "docs/agents/issue-tracker.md 의 프로브와 근거 절."
        )
    else:
        print(f"프로브 인용: {scope}을 봤다. 경고 없음.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
