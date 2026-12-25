"""마커 없이 이 저장소의 문서를 연 시험을 실패시키는 pytest 플러그인(ADR 0035 이력 2026-12-24).

문서만 바꾼 커밋과 dev 로 가는 문서만의 PR 은 `repo_docs` 마커의 시험만 돈다
(`tools/run_checks.py`, `tools/ci_scope.py`). 문서를 읽는 시험이 마커를 빠뜨리면 문서 변경이 그
시험을 깨뜨려도 병합 뒤 dev 의 CI 에서야 드러날 수 있다. 그래서 시험마다 연 문서를
`tools/repo_docs.py` 의 감사 훅으로 모아, 마커가 없으면 그 시험을 teardown 오류로 실패시키고 붙일
마커를 말한다. `tests/conftest.py` 가 등록한다.

시험 하나의 몫은 셋이다. 그 시험이 도는 동안(픽스처의 준비와 정리 포함) 연 것, 그 시험 파일을 모을
때(모듈 맨 위, 매개변수 만들기) 연 것, 그 시험 클래스를 모을 때 연 것. 파일을 모을 때 연 것은 그
파일의 시험 모두에 걸린다.

못 보는 것: `tools/repo_docs.py` 의 것에 더해, 시험 파일이 가져온 다른 모듈이 맨 위에서 연 문서는 그
모듈을 처음 가져온 시험 파일에만 걸리고, `conftest.py` 가 맨 위에서 연 문서는 어디에도 걸리지
않는다.
"""

from __future__ import annotations

from collections.abc import Generator
from pathlib import Path

import pytest
from tools.repo_docs import MARKER, watch_documents, watching

_READ = pytest.StashKey[set[str]]()
_SHOWN = 3


def unmarked_message(read: set[str]) -> str:
    """실패 글. 경로가 많으면 앞의 몇 개만 든다."""
    shown = ", ".join(sorted(read)[:_SHOWN])
    more = f" 외 {len(read) - _SHOWN}개" if len(read) > _SHOWN else ""
    return (
        f"이 시험은 저장소의 문서를 읽는다({shown}{more}). 문서만 바꾼 커밋에서도 돌도록"
        f" @pytest.mark.{MARKER} 를 붙인다(시험 파일의 맨 위에서 읽으면"
        f" pytestmark = pytest.mark.{MARKER}). 까닭은 ADR 0035 이력 2026-12-24"
    )


class RepoDocsWatch:
    """`root` 의 문서를 연 시험을 찾는다. `-p no:repo-docs-watch` 로 끄면 감사 훅도 달지 않는다."""

    def __init__(self, root: Path) -> None:
        self._root = root

    def pytest_configure(self) -> None:
        watch_documents(self._root)

    @pytest.hookimpl(wrapper=True)
    def pytest_make_collect_report(
        self, collector: pytest.Collector
    ) -> Generator[None, pytest.CollectReport, pytest.CollectReport]:
        with watching() as read:
            report = yield
        if isinstance(collector, pytest.Module | pytest.Class):
            collector.stash[_READ] = read
        return report

    @pytest.hookimpl(wrapper=True)
    def pytest_runtest_protocol(self, item: pytest.Item) -> Generator[None, object, object]:
        with watching() as read:
            item.stash[_READ] = read
            return (yield)

    @pytest.hookimpl(wrapper=True, tryfirst=True)
    def pytest_runtest_teardown(self, item: pytest.Item) -> Generator[None, object, object]:
        result = yield
        read: set[str] = set()
        for node in item.listchain():
            read |= node.stash.get(_READ, None) or set()
        if read and item.get_closest_marker(MARKER) is None:
            pytest.fail(unmarked_message(read), pytrace=False)
        return result
