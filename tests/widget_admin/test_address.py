"""운영자가 등록하는 주소의 검사를 사례 표 하나로 본다(명세 portal-admin "주소의 검사", Testing
Decisions "주소의 사례 표").

같은 규칙을 위젯 관리 서버와 위젯 관리 화면과 위젯이 따로 들고 있어서, 세 자리가 같은 표를 읽어
같은 판정을 내는지로 잠근다. 이 파일은 서버의 자리이고 판정과 까닭을 함께 견준다. 표를 읽지 않는
자리를 잡는 시험도 이 파일에 있다.
"""

from __future__ import annotations

import json
from collections.abc import Mapping
from pathlib import Path
from typing import NamedTuple

import pytest

from widget_admin.address import URL_MAX_LENGTH, url_problem

ROOT = Path(__file__).resolve().parents[2]
CASES_PATH = ROOT / "tests" / "fixtures" / "url_cases" / "cases.json"
# 사례 표를 읽어야 하는 자리(값은 그 시험 파일의 경로다).
READERS: Mapping[str, Path] = {
    "위젯 관리 서버": Path(__file__),
    "위젯 관리 화면": ROOT
    / "web"
    / "apps"
    / "widget-admin-ui"
    / "lib"
    / "site-form"
    / "address.test.ts",
    "위젯": ROOT / "web" / "packages" / "widget-ui" / "src" / "lib" / "address.test.ts",
}
# 표의 파일 이름. 읽는 시험은 이 이름을 자기 소스의 코드에 든다(이 줄과 주석은 세지 않는다).
CASES_MARK = "cases.json"


class Case(NamedTuple):
    url: str
    accepted: bool
    reason: str | None


def _cases() -> tuple[int, list[Case]]:
    table = json.loads(CASES_PATH.read_text(encoding="utf-8"))
    cases: list[Case] = []
    for entry in table["cases"]:
        url: str = entry["url"]
        if "pad_to" in entry:
            url = url.ljust(entry["pad_to"], "a")
        cases.append(Case(url, entry["accepted"], entry["reason"]))
    return table["max_length"], cases


def _label(case: Case) -> str:
    return case.url if len(case.url) < 80 else f"{case.url[:40]}…({len(case.url)}자)"


def test_표의_글자_수_상한은_서버의_상한과_같다() -> None:
    limit, _ = _cases()

    assert limit == URL_MAX_LENGTH == 2000


@pytest.mark.parametrize("case", _cases()[1], ids=_label)
def test_주소마다_표의_판정과_까닭이_같다(case: Case) -> None:
    problem = url_problem(case.url)

    assert (problem is None) is case.accepted
    assert (None if problem is None else problem.value) == case.reason


def test_표는_받는_주소와_받지_않는_까닭_셋을_모두_든다() -> None:
    _, cases = _cases()

    assert any(case.accepted for case in cases)
    assert {case.reason for case in cases if not case.accepted} == {
        "not_url",
        "url_userinfo",
        "too_long",
    }


def _reads_cases(path: Path) -> bool:
    """소스의 코드 줄에 표의 파일 이름이 있는가. 이 이름을 정의하는 줄과 주석(`#`, `//`)은 뺀다."""
    if not path.is_file():
        return False
    lines = path.read_text(encoding="utf-8").splitlines()
    code = [
        line
        for line in lines
        if not line.lstrip().startswith(("#", "//")) and not line.startswith("CASES_MARK")
    ]
    return any(CASES_MARK in line for line in code)


def _non_readers(readers: Mapping[str, Path]) -> list[str]:
    """사례 표를 읽지 않는 자리의 이름."""
    return [place for place, path in readers.items() if not _reads_cases(path)]


def test_표를_읽어야_할_자리는_모두_표를_읽는다() -> None:
    assert READERS
    assert _non_readers(READERS) == []


def test_표를_읽지_않는_자리를_잡는다(tmp_path: Path) -> None:
    reads = tmp_path / "reads.test.ts"
    reads.write_text(f'import cases from "{CASES_MARK}";\n', encoding="utf-8")
    ignores = tmp_path / "ignores.test.ts"
    ignores.write_text('import cases from "elsewhere.json";\n', encoding="utf-8")
    missing = tmp_path / "missing.test.ts"
    only_names_it = tmp_path / "names.test.ts"
    only_names_it.write_text(f"// {CASES_MARK}\nCASES_MARK = '{CASES_MARK}'\n", encoding="utf-8")

    places = {
        "읽는 자리": reads,
        "안 읽는 자리": ignores,
        "없는 자리": missing,
        "이름만 적은 자리": only_names_it,
    }

    assert _non_readers(places) == ["안 읽는 자리", "없는 자리", "이름만 적은 자리"]
