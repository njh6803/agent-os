"""이 저장소의 문서가 무엇인지와, 시험이 어느 문서를 열었는지(ADR 0035 이력 2026-12-24).

세 자리가 같은 범위를 쓴다. CI(`tools/ci_scope.py`)는 dev 로 가는 PR 에 문서만 들었는지를, 러너
(`tools/run_checks.py`)는 커밋에 문서만 들었는지를 `is_document` 로 가려 `repo_docs` 마커의 시험만
돌리고, pytest 플러그인(`tests/repo_docs_watch.py`)은
마커 없이 문서를 연 시험을 실패시킨다. 범위가 둘로 갈리면 그 차이만큼의 시험이 문서 커밋에서 조용히
빠지므로 여기 하나에 둔다.

문서는 셋이다. `docs/` 아래의 `.md`, `.scratch/` 아래의 `.md`, 저장소 루트의 `.md`.

`watch_documents` 가 파이썬의 감사 훅(`sys.addaudithook`)을 달고, `watching` 안에서 연 것을 적는다.
적는 것은 문서를 연 것과 `docs/`·`.scratch/` 폴더(그 아래 포함)의 목록을 본 것이다. 윈도의
`shutil.copy2` 는 파이썬이 파일을 열지 않고 운영체제가 베껴 이벤트가 따로 있어, 그것도 센다. 안 세면
같은 시험이 이 PC 에서는 지나가고 리눅스의 CI 에서만 걸린다. 저장소 루트의
목록은 적지 않는다. 파이썬이 모듈을 가져오기만 해도 루트의 목록을 봐서, 적으면 문서와 무관한 시험이
걸린다. 감사 훅은 한 번 달면 뗄 수 없어 프로세스마다 한 번만 단다. `watching` 이 겹치면 안팎에 모두
적는다. pytest 를 같은 프로세스에서 또 돌리는 시험이 있어서다.

못 보는 것: 자식 프로세스가 연 문서, 문서가 있는지만 물은 것(`Path.exists`), 저장소의 경로와 글자가
다른 길(링크, 짧은 이름, 윈도의 긴 경로 접두)로 연 문서, 루트의 목록만 보고 고른 문서 이름. 여럿이
함께 쓰는 픽스처나 캐시가 연 문서는 그때 돌던 시험에만 적힌다. 그런 시험은 코드를 읽어 마커를
붙인다(`.claude/rules/tests.md`).
"""

from __future__ import annotations

import os
import sys
from collections.abc import Generator
from contextlib import contextmanager
from pathlib import Path
from typing import Protocol, runtime_checkable

MARKER = "repo_docs"
# 문서만 바꾼 커밋의 러너(`tools/run_checks.py`)와 CI(`tools/ci_scope.py`)가 pytest 의 `-m` 에
# 넘긴다. 명령줄의 `-m` 은 `pyproject.toml` 의 `addopts` 에 있는 `-m` 을 덮어써서 LLM 마커를 빼는
# 조건을 함께 적는다. 두 식이 갈리면 `tests/tools/test_run_checks.py` 가 빨개진다
DOCUMENT_TESTS = f"{MARKER} and not llm and not llm_widget and not llm_portal and not llm_local"
_FOLDERS = ("docs", ".scratch")
_SUFFIX = ".md"
_LISTINGS = ("os.listdir", "os.scandir")
_OPENS = ("open", "_winapi.CopyFile2")

_root: Path | None = None
_records: list[set[str]] = []


@runtime_checkable
class _HasPath(Protocol):
    """경로 객체. `Path.iterdir` 는 감사 이벤트에 문자열이 아니라 자기 자신을 넘긴다."""

    def __fspath__(self) -> str | bytes: ...


def is_document(path: str) -> bool:
    """저장소 기준 경로(`/` 로 나눈 것)가 문서인가. 대소문자를 가린다. 모르는 꼴은 문서가 아니라고
    보아 러너가 전부 돌리게 한다."""
    folders = path.split("/")[:-1]
    return path.endswith(_SUFFIX) and (not folders or folders[0] in _FOLDERS)


def document_read(root: Path, event: str, args: tuple[object, ...]) -> str | None:
    """감사 이벤트가 `root` 의 문서를 열었거나 문서 폴더의 목록을 봤으면 저장소 기준 경로."""
    listing = event in _LISTINGS
    if not (listing or event in _OPENS) or not args:
        return None
    raw = "." if listing and args[0] is None else args[0]  # 인자 없이 본 지금 폴더의 목록
    if not isinstance(raw, str | bytes) and isinstance(raw, _HasPath):
        raw = raw.__fspath__()
    if not isinstance(raw, str | bytes):
        return None  # 파일 번호로 연 것
    text = os.fsdecode(raw)
    if not listing and not text.lower().endswith(_SUFFIX):
        return None  # 파일을 여는 이벤트는 많아 경로를 풀기 전에 거른다
    full = os.path.abspath(text)
    prefix = os.path.normcase(f"{root}{os.sep}")
    if not os.path.normcase(full).startswith(prefix):
        return None
    relative = full[len(prefix) :].replace(os.sep, "/")
    judged = os.path.normcase(relative).replace(os.sep, "/")
    if listing:
        return relative if judged.split("/")[0] in _FOLDERS else None
    return relative if is_document(judged) else None


def _hook(event: str, args: tuple[object, ...]) -> None:
    if not _records or _root is None:
        return
    found = document_read(_root, event, args)
    if found is not None:
        for record in _records:
            record.add(found)


def watch_documents(root: Path) -> None:
    """`root` 의 문서를 지켜보는 감사 훅을 이 프로세스에 한 번 단다. 같은 뿌리로 다시 부르면
    아무것도 하지 않는다."""
    global _root
    if _root is None:
        _root = root
        sys.addaudithook(_hook)
    elif _root != root:
        raise RuntimeError(f"이미 {_root} 의 문서를 지켜보고 있다. {root} 로 바꿀 수 없다")


@contextmanager
def watching() -> Generator[set[str]]:
    """이 안에서 연 문서와 목록을 본 문서 폴더의 저장소 기준 경로를 모은다."""
    record: set[str] = set()
    _records.append(record)
    try:
        yield record
    finally:
        # 값이 같은 바깥 기록을 지우지 않게 자리로 찾는다(빈 집합끼리는 같다)
        del _records[next(i for i, other in enumerate(_records) if other is record)]
