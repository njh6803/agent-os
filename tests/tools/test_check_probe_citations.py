"""tools/check_probe_citations.py — 명세의 `(쟀다 …)` 인용이 프로브 파일과 회차 이름을 드는가."""

import os
import subprocess
import sys
from pathlib import Path

import pytest
from tools.check_probe_citations import Report, check, default_files

ROOT = Path(__file__).resolve().parents[2]

NO_PROBE = "프로브 파일을 가리키지 않는다"
NO_NAME = "회차 이름이 없다"
NOT_IN_PROBE = "글자 그대로 없다"


def _write(path: Path, text: str) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    return path


def _tree(root: Path, spec: str) -> Path:
    """기능 `feat` 의 명세 하나와, `feat`·`other` 두 기능의 프로브."""
    probes = root / ".scratch" / "feat" / "probes"
    _write(
        probes / "login" / "run.py",
        'rounds.round("direct_call")\nrounds.round("s290")\n# 사례 `401` 두 바퀴\n',
    )
    _write(probes / "login" / "README.md", "| `login/` | 초안 6: 사례 `s29x` 두 바퀴 |\n")
    _write(probes / "shape.mjs", 'case("from_file")\nconst Origin = 401\n')
    _write(probes / "web" / "node_modules" / "dep.js", "only_in_dependency\n")
    _write(probes / "built.py", 'for name in ["alpha"]:\n    rounds.round(f"case_{name}")\n')
    _write(root / ".scratch" / "other" / "probes" / "far.py", 'round("cross_feature")\n')
    _write(root / "tools" / "outside.py", "direct_call\n")
    return _write(root / ".scratch" / "feat" / "spec.md", spec)


def _check(root: Path, spec: str) -> Report:
    return check([_tree(root, spec)], root)


def _commit_all(root: Path) -> None:
    def git(*args: str) -> None:
        subprocess.run(["git", "-C", str(root), *args], check=True, timeout=60)

    git("init", "-q")
    git("add", "-A")
    git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "init")


@pytest.mark.parametrize(
    "citation",
    [
        "(쟀다)",
        "(쟀다, 같은 항목)",
        "(실측, 결과 5)",
        "(쟀다, `direct_call`)",
        "(쟀다, `tools/outside.py`의 `direct_call`)",
        "(쟀다, `missing.py`의 `direct_call`)",
        # `probes/` 폴더 자체는 어느 프로브도 가리키지 않는다.
        "(쟀다, `probes/`의 `direct_call`)",
        "(쟀다, `.scratch/feat/probes`의 `direct_call`)",
        # 못 보는 것: 백틱 밖의 경로, 거슬러 올라가는 경로, `#L1` 꼴 줄 번호.
        "(쟀다, .scratch/feat/probes/shape.mjs 의 from_file)",
        "(쟀다, `../feat/probes/shape.mjs`의 `from_file`)",
        "(쟀다, `shape.mjs#L1`의 `from_file`)",
    ],
)
def test_프로브를_가리키지_않는_인용을_잡는다(tmp_path: Path, citation: str) -> None:
    report = _check(tmp_path, f"서버는 거절한다{citation}.\n")

    assert len(report.warnings) == 1
    assert NO_PROBE in report.warnings[0]
    assert report.warnings[0].startswith(".scratch/feat/spec.md:1: ")
    assert report.citations_checked == 1


@pytest.mark.parametrize(
    "citation",
    [
        "(쟀다, `shape.mjs`)",
        "(쟀다, `.scratch/feat/probes/login/run.py`)",
        # 셋보다 짧은 글과 글자가 없는 글은 회차 이름으로 세지 않는다.
        "(쟀다, `shape.mjs`의 `fr`)",
        "(쟀다, `shape.mjs`의 `401`)",
        # 못 보는 것: `login` 은 폴더 이름이라 경로로만 읽는다.
        "(쟀다, `shape.mjs`의 `login`)",
    ],
)
def test_회차_이름이_없는_인용을_잡는다(tmp_path: Path, citation: str) -> None:
    report = _check(tmp_path, f"서버는 거절한다{citation}.\n")

    assert len(report.warnings) == 1
    assert NO_NAME in report.warnings[0]


@pytest.mark.parametrize(
    "citation",
    [
        "(쟀다, `shape.mjs`의 `direct_call`)",
        # 낱말 경계를 본다. `run.py` 의 `s290` 은 `s29` 가 아니다.
        "(쟀다, `run.py`의 `s29`)",
        '(쟀다, `shape.mjs`의 "초안 6: 사례")',
        "(쟀다, `web`의 `only_in_dependency`)",
        # 못 보는 것: 실행 중에 지어지는 이름은 프로브의 글에 없다.
        "(쟀다, `built.py`의 `case_alpha`)",
        # 코드 스팬 안의 큰따옴표는 회차 이름으로 따로 읽지 않는다.
        '(쟀다, `shape.mjs`의 `x("from_file")`)',
    ],
)
def test_그_프로브에_없는_회차_이름을_잡는다(tmp_path: Path, citation: str) -> None:
    report = _check(tmp_path, f"서버는 거절한다{citation}.\n")

    assert len(report.warnings) == 1
    assert NOT_IN_PROBE in report.warnings[0]


@pytest.mark.parametrize(
    "citation",
    [
        "(쟀다, `.scratch/feat/probes/login/run.py`의 `direct_call`)",
        "(쟀다, `probes/shape.mjs`의 `from_file`)",
        "(쟀다, `login/run.py:12`의 `direct_call`)",
        "(쟀다, `run.py`의 `direct_call`)",
        "(쟀다, `login/`의 `direct_call`)",
        "(실측: `far.py`의 `cross_feature`)",
        '(쟀다, `login/README.md`의 "초안 6: 사례")',
        # 큰따옴표 안의 코드 스팬은 지우지 않고 견준다. `401` 만으로는 회차 이름이 아니다.
        '(쟀다, `run.py`의 "사례 `401` 두 바퀴")',
        # 괄호 안의 괄호와 코드 스팬 안의 괄호는 인용을 끊지 않는다.
        "(쟀다. 둘째 회차(`f(a)`)는 `shape.mjs`의 `from_file`이다)",
        # 회차 이름이 아닌 코드 스팬이 함께 있어도 하나만 맞으면 지난다.
        "(쟀다, `shape.mjs`의 `from_file`. `Sequence` 는 보지 않았다)",
        "(쟀다, `./probes/shape.mjs`의 `from_file`)",
        # 못 보는 것: 회차 이름이 아닌 글도 그 프로브에 있으면 지난다. 틀린 이름 옆에 있어도, 폴더의
        # README 에만 있어도 지난다.
        "(쟀다, `shape.mjs`의 `Origin`)",
        "(쟀다, `shape.mjs`의 `no_such_round`. `Origin` 을 본다)",
        "(쟀다, `login/`의 `s29x`)",
    ],
)
def test_프로브와_회차_이름을_든_인용은_지난다(tmp_path: Path, citation: str) -> None:
    report = _check(tmp_path, f"서버는 모든 길에서 거절한다{citation}.\n")

    assert report.warnings == []
    assert report.citations_checked == 1


def test_같은_이름의_프로브는_명세의_기능_것을_먼저_본다(tmp_path: Path) -> None:
    """다른 기능의 같은 이름 파일에만 있는 회차 이름으로는 지나가지 않는다."""
    spec = _tree(tmp_path, "거절한다(쟀다, `shape.mjs`의 `only_elsewhere`).\n")
    _write(tmp_path / ".scratch" / "other" / "probes" / "shape.mjs", 'case("only_elsewhere")\n')

    report = check([spec], tmp_path)

    assert len(report.warnings) == 1
    assert NOT_IN_PROBE in report.warnings[0]


def test_줄을_넘는_인용은_문단_끝까지_읽는다(tmp_path: Path) -> None:
    report = _check(tmp_path, "서버는 거절한다(쟀다,\n`shape.mjs`의\n`from_file`).\n")

    assert report.warnings == []
    assert report.citations_checked == 1


def test_닫히지_않은_괄호는_다음_문단을_끌어오지_않는다(tmp_path: Path) -> None:
    report = _check(tmp_path, "거절한다(쟀다, 끝\n\n`shape.mjs`의 `from_file`.\n")

    assert len(report.warnings) == 1
    assert NO_PROBE in report.warnings[0]


def test_빈_줄_없는_다음_목록_항목은_닫히지_않은_괄호에_들어온다(tmp_path: Path) -> None:
    """못 보는 것: 앞 항목의 인용이 뒤 항목의 프로브와 이름으로 지난다."""
    report = _check(tmp_path, "- 거절한다(쟀다, 끝\n- `shape.mjs`의 `from_file`.\n")

    assert report.citations_checked == 1
    assert report.warnings == []


def test_번호_괄호는_인용을_일찍_닫는다(tmp_path: Path) -> None:
    """못 보는 것: `1)` 의 닫는 괄호를 인용의 끝으로 읽어 뒤의 프로브를 보지 못한다."""
    report = _check(tmp_path, "거절한다(쟀다. 1) `shape.mjs`의 `from_file`).\n")

    assert len(report.warnings) == 1
    assert NO_PROBE in report.warnings[0]


def test_줄을_넘는_코드_스팬_안의_괄호는_인용으로_센다(tmp_path: Path) -> None:
    """못 보는 것: 코드 스팬은 한 줄 안에서만 짓는다."""
    report = _check(tmp_path, "`앞 줄\n(쟀다) 뒷 줄`.\n")

    assert len(report.warnings) == 1
    assert NO_PROBE in report.warnings[0]


@pytest.mark.parametrize(
    "spec",
    [
        "`(쟀다)` 라고 적는 꼴.\n",
        # 백틱 둘 이상으로 감싼 코드 스팬은 안에 백틱이 있어도 통째로 코드다.
        "``(쟀다)`` 라고 적는 꼴.\n",
        "`` `(쟀다)` `` 라고 적는 꼴.\n",
        "``예 `(쟀다)` 꼴`` 이다.\n",
        "```\n(쟀다)\n```\n",
        "값이다(실측값이 아니다).\n",
        "어느 쪽이든(쟀다면 적는다).\n",
        # 못 보는 것: `쟀다`·`실측` 으로 시작하지 않는 괄호, 괄호 밖의 근거 문장.
        "거절한다(이 PC 에서 쟀다).\n",
        "서버는 거절한다. 프로브로 쟀다.\n",
    ],
)
def test_인용이_아닌_글은_보지_않는다(tmp_path: Path, spec: str) -> None:
    report = _check(tmp_path, spec)

    assert report.citations_checked == 0
    assert report.warnings == []


@pytest.mark.parametrize(
    "before",
    [
        "```(쟀다)``` 라고 적는 꼴.\n",
        "1. ```python\n   (쟀다)\n   ```\n",
    ],
)
def test_펜스로_잘못_읽던_글_뒤의_인용도_본다(tmp_path: Path, before: str) -> None:
    """같은 줄에서 닫힌 코드 스팬과 번호 목록의 펜스가 뒤의 인용을 조용히 버렸다."""
    spec = before + "\n거절한다(쟀다).\n"

    report = _check(tmp_path, spec)

    # 건수만 보면 펜스 안의 것을 대신 세어도 1 이다. 경고가 난 줄까지 본다.
    assert report.citations_checked == 1
    assert len(report.warnings) == 1
    assert report.warnings[0].startswith(f".scratch/feat/spec.md:{spec.count(chr(10))}: ")
    assert NO_PROBE in report.warnings[0]


def test_인용문_안의_펜스는_빼지_못한다(tmp_path: Path) -> None:
    """못 보는 것: `>` 로 시작하는 펜스는 코드로 보지 않아 예시 속의 인용을 경고한다."""
    report = _check(tmp_path, "> ```\n> (쟀다)\n> ```\n")

    assert report.citations_checked == 1
    assert NO_PROBE in report.warnings[0]


def test_더한_줄에_걸친_인용만_본다(tmp_path: Path) -> None:
    spec = _tree(tmp_path, "옛 문장(쟀다).\n\n새 문장(쟀다,\n같은 항목).\n")

    report = check([spec], tmp_path, lambda path: {4})

    assert len(report.warnings) == 1
    assert report.warnings[0].startswith(".scratch/feat/spec.md:3: ")
    assert report.citations_checked == 1


@pytest.mark.parametrize(
    "relative",
    [
        "docs/adr/0001-a.md",
        "docs/journal/2026-12-29-0000-a.md",
        ".scratch/feat/issues/01-a.md",
        ".scratch/feat/probes/README.md",
        "spec.md",
        # 못 보는 것: 코드 주석의 인용.
        "tools/comment.py",
    ],
)
def test_명세가_아닌_마크다운은_보지_않는다(tmp_path: Path, relative: str) -> None:
    _tree(tmp_path, "")
    other = _write(tmp_path / relative, "거절한다(쟀다).\n")

    report = check([other], tmp_path)

    assert report.files_read == 0
    assert report.warnings == []


def test_인자가_없으면_모든_명세를_본다(tmp_path: Path) -> None:
    spec = _tree(tmp_path, "")
    _write(tmp_path / ".scratch" / "feat" / "plan.md", "")

    assert default_files(tmp_path) == [spec]


def _run_cli(*args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, str(ROOT / "tools" / "check_probe_citations.py"), *args],
        capture_output=True,
        text=True,
        encoding="utf-8",
        cwd=ROOT,
        env={**os.environ, "PYTHONUTF8": "1"},
        check=False,
        timeout=60,
    )


def test_CLI_진입점이_알려진_빨강을_출력하고_0으로_끝난다(tmp_path: Path) -> None:
    spec = _tree(tmp_path, "거절한다(쟀다).\n")

    process = _run_cli("--root", str(tmp_path), str(spec))

    assert process.returncode == 0, process.stderr
    assert NO_PROBE in process.stdout
    assert "프로브 인용 경고 1건" in process.stdout


def test_CLI_는_경고가_없어도_본_인용_수를_출력한다(tmp_path: Path) -> None:
    spec = _tree(tmp_path, "거절한다(쟀다, `shape.mjs`의 `from_file`).\n")

    process = _run_cli("--root", str(tmp_path), str(spec))

    assert process.returncode == 0, process.stderr
    assert "파일 1개(그중 전체를 본 것 1개)에서 인용 1건" in process.stdout
    assert "경고 없음" in process.stdout


def test_CLI_는_기본으로_HEAD_에_더한_줄만_본다(tmp_path: Path) -> None:
    spec = _tree(tmp_path, "옛 문장(쟀다).\n")
    _commit_all(tmp_path)
    spec.write_text("옛 문장(쟀다).\n\n새 문장(쟀다).\n", encoding="utf-8")

    changed = _run_cli("--root", str(tmp_path), str(spec))
    whole = _run_cli("--root", str(tmp_path), "--all-lines", str(spec))

    assert "프로브 인용 경고 1건" in changed.stdout
    assert ".scratch/feat/spec.md:3: " in changed.stdout
    assert "프로브 인용 경고 2건" in whole.stdout


def test_CLI_는_HEAD_와_같은_파일은_전체를_본다(tmp_path: Path) -> None:
    spec = _tree(tmp_path, "옛 문장(쟀다).\n")
    _commit_all(tmp_path)

    process = _run_cli("--root", str(tmp_path), str(spec))

    assert "프로브 인용 경고 1건(파일 1개(그중 전체를 본 것 1개)" in process.stdout


def test_CLI_는_같은_줄의_다른_자리를_고치면_옛_인용도_경고한다(tmp_path: Path) -> None:
    """못 보는 것: 더한 줄 단위라 고치지 않은 옛 인용이 함께 걸린다."""
    spec = _tree(tmp_path, "옛 문장(쟀다).\n")
    _commit_all(tmp_path)
    spec.write_text("옛 문장(쟀다). 새 문장.\n", encoding="utf-8")

    process = _run_cli("--root", str(tmp_path), str(spec))

    assert "프로브 인용 경고 1건(파일 1개(그중 전체를 본 것 0개)" in process.stdout


@pytest.mark.repo_docs
def test_이_저장소의_명세를_모두_읽고_끝난다() -> None:
    """경고 수는 고정하지 않는다 — 옛 명세는 이 꼴 전에 쓴 것이다. 다 읽었는지만 본다."""
    files = default_files(ROOT)

    report = check(files, ROOT)

    assert files
    assert report.files_read == len(files)
    assert report.citations_checked, "본 인용이 없다"
