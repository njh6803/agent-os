"""tools/repo_docs.py — 문서의 범위와, 시험이 연 문서를 적는 감사 훅(ADR 0035 이력 2026-12-24).

마커 없이 문서를 연 시험이 빨개지는지는 `tests/test_conftest.py` 가 pytest 를 실제로 돌려 본다.
"""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

import pytest
from tools.repo_docs import document_read, is_document, watch_documents

ROOT = Path(__file__).resolve().parents[2]


@pytest.mark.parametrize(
    "path",
    [
        "docs/journal/2026-12-24-1829-docs-only-commit-light-checks.md",
        "docs/PRD.md",
        ".scratch/plan.md",
        ".scratch/harness/issues/docs-only-commit-light-checks.md",
        "CLAUDE.md",
        "README.md",
    ],
)
def test_docs_와_scratch_아래와_루트의_md_는_문서다(path: str) -> None:
    assert is_document(path)


@pytest.mark.parametrize(
    "path",
    [
        ".scratch/harness/probes/docs_only_commit/result.json",
        "docs/adr/figure.png",
        ".claude/rules/tests.md",
        ".claude/skills/retro/SKILL.md",
        ".github/PULL_REQUEST_TEMPLATE.md",
        "web/README.md",
        "plugins/skills/calc/SKILL.md",
        "pyproject.toml",
        "docs",
        "docs.md/tool.py",
        "",
    ],
)
def test_그_밖의_파일은_문서가_아니다(path: str) -> None:
    assert not is_document(path)


@pytest.mark.parametrize(
    ("event", "raw", "found"),
    [
        ("open", "docs/PRD.md", "docs/PRD.md"),
        ("open", os.fsencode("CLAUDE.md"), "CLAUDE.md"),
        ("open", "docs/adr/../PRD.md", "docs/PRD.md"),
        ("_winapi.CopyFile2", "docs/PRD.md", "docs/PRD.md"),
        ("open", "tools/repo_docs.py", None),
        ("open", ".scratch/harness/probes/docs_only_commit/result.json", None),
        ("open", 3, None),
        ("os.listdir", "docs/journal", "docs/journal"),
        ("os.scandir", ".scratch", ".scratch"),
        ("os.scandir", "tests", None),
        ("os.listdir", ".", None),
        ("os.listdir", None, None),
        ("import", "docs/PRD.md", None),
    ],
)
def test_연_문서와_본_문서_폴더만_저장소_기준_경로로_읽는다(
    event: str, raw: object, found: str | None, monkeypatch: pytest.MonkeyPatch
) -> None:
    """루트의 목록은 세지 않는다. 파이썬이 모듈을 가져오기만 해도 루트의 목록을 본다."""
    monkeypatch.chdir(ROOT)

    seen = document_read(ROOT, event, (raw,))

    assert seen == found


def test_문서_폴더에서_인자_없이_본_목록도_센다(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.chdir(ROOT / "docs")

    assert document_read(ROOT, "os.listdir", (None,)) == "docs"


def test_저장소_밖의_같은_이름은_문서가_아니다(tmp_path: Path) -> None:
    assert document_read(ROOT, "open", (str(tmp_path / "docs" / "PRD.md"),)) is None
    assert document_read(ROOT, "open", (f"{ROOT}-other{os.sep}CLAUDE.md",)) is None


@pytest.fixture
def docs_root(tmp_path: Path) -> Path:
    """문서 셋이 든 임시 뿌리. 저장소의 문서를 열면 이 시험들이 도는 pytest 의 장치에도 걸린다."""
    (tmp_path / "docs").mkdir()
    for path in ("docs/a.md", "b.md", "c.md"):
        (tmp_path / path).write_text("x", encoding="utf-8")
    return tmp_path


def _watch_in_child(root: Path, body: str) -> str:
    """자식 프로세스에서 진짜 훅을 `root` 에 달고 `body` 를 돌려, 찍은 것을 낸다. 훅은 뗄 수 없고
    뿌리가 프로세스마다 하나라 이 프로세스에서는 임시 뿌리에 달 수 없다."""
    head = (
        "import os, shutil, subprocess, sys\n"
        "from pathlib import Path\n"
        "from tools.repo_docs import watch_documents, watching\n"
        "root = Path(sys.argv[1])\n"
        "watch_documents(root)\n"
    )
    process = subprocess.run(
        [sys.executable, "-c", head + body, str(root)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        cwd=ROOT,
        check=False,
        timeout=60,
    )
    assert process.returncode == 0, process.stderr
    return process.stdout.strip()


def test_지켜보는_동안_연_문서만_안팎의_기록에_모두_적는다(docs_root: Path) -> None:
    """안에서 도는 pytest 가 바깥 시험의 기록을 가로채면 바깥 시험의 빠진 마커를 놓친다."""
    body = (
        "watch_documents(root)\n"
        "(root / 'c.md').read_text()\n"
        "with watching() as outer:\n"
        "    with watching():\n"
        "        pass\n"  # 빈 기록 둘은 값이 같다. 값으로 찾아 지우면 바깥 것이 지워진다
        "    (root / 'b.md').read_text()\n"
        "    with watching() as inner:\n"
        "        list((root / 'docs').iterdir())\n"
        "        (root / 'docs' / 'a.md').read_text()\n"
        "(root / 'c.md').read_text()\n"
        "print(sorted(outer), sorted(inner))\n"
    )

    seen = _watch_in_child(docs_root, body)

    assert seen == "['b.md', 'docs', 'docs/a.md'] ['docs', 'docs/a.md']"


def test_copy2_로_베낀_문서도_적는다(docs_root: Path) -> None:
    body = (
        "with watching() as seen:\n"
        "    shutil.copy2(root / 'b.md', root / 'copied.txt')\n"
        "print(sorted(seen))\n"
    )

    assert _watch_in_child(docs_root, body) == "['b.md']"


def test_다른_뿌리로는_다시_달지_않는다(tmp_path: Path) -> None:
    """감사 훅은 뗄 수 없어 뿌리가 프로세스마다 하나다. 조용히 옛 뿌리를 보면 잡는 것이 없다."""
    watch_documents(ROOT)

    with pytest.raises(RuntimeError, match="이미"):
        watch_documents(tmp_path)


def _link(target: Path, link: Path) -> None:
    if sys.platform == "win32":
        import _winapi

        _winapi.CreateJunction(str(target), str(link))
    else:
        link.symlink_to(target, target_is_directory=True)


@pytest.mark.parametrize(
    "read",
    [
        "(root / 'docs' / 'a.md').exists()",
        "subprocess.check_output([sys.executable, '-c', READ, root / 'b.md'])",
        "(root / 'link' / 'a.md').read_text()",
        "[path.name for path in root.iterdir()]",
    ],
    ids=["있는지만 묻는다", "자식 프로세스가 연다", "링크로 연다", "루트의 목록만 본다"],
)
def test_독스트링이_못_본다고_적은_것은_정말_못_본다(read: str, docs_root: Path) -> None:
    _link(docs_root / "docs", docs_root / "link")
    body = (
        "READ = 'import sys; print(open(sys.argv[1]).read())'\n"
        f"with watching() as seen:\n    done = {read}\nprint(sorted(seen), bool(done))\n"
    )

    # True 는 읽기가 실제로 났다는 표지다. 없으면 아무것도 열지 않은 것과 가르지 못한다
    assert _watch_in_child(docs_root, body) == "[] True"


def test_윈도의_긴_경로_접두로_연_문서는_못_본다() -> None:
    assert document_read(ROOT, "open", (f"\\\\?\\{ROOT / 'CLAUDE.md'}",)) is None
