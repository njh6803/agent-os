"""라이선스 파일의 저장소 상태 시험.

원본은 저장소 맨 위의 `LICENSE`이고, 배포 파일 묶음의 틀에는 같은 파일의 사본을 둔다. 묶음을 짓는
도구는 틀 폴더의 파일만 담으므로 사본이 있어야 운영자가 받는 묶음에 글이 든다. 사본이 원본과 갈리면
운영자가 다른 조건을 읽으므로 한 바이트도 다르지 않은지 본다.
"""

from __future__ import annotations

from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[2]
ORIGINAL = "LICENSE"
COPIES: tuple[str, ...] = ("deploy/standalone/LICENSE",)


def 원본과_갈린_파일(root: Path) -> list[str]:
    """없거나 원본과 바이트가 다른 라이선스 파일의 이름."""
    original = root / ORIGINAL
    if not original.is_file():
        return [ORIGINAL]
    expected = original.read_bytes()
    return [
        name
        for name in COPIES
        if not (root / name).is_file() or (root / name).read_bytes() != expected
    ]


def _사본_트리(tmp_path: Path) -> Path:
    for name in (ORIGINAL, *COPIES):
        target = tmp_path / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes((REPO / name).read_bytes())
    return tmp_path


def test_이_저장소의_라이선스_파일은_모두_있고_원본과_같다() -> None:
    assert 원본과_갈린_파일(REPO) == []


@pytest.mark.parametrize("name", COPIES)
def test_한_바이트를_더한_사본을_잡는다(tmp_path: Path, name: str) -> None:
    root = _사본_트리(tmp_path)
    (root / name).write_bytes((root / name).read_bytes() + b"\n")
    assert 원본과_갈린_파일(root) == [name]


@pytest.mark.parametrize("name", (ORIGINAL, *COPIES))
def test_빠진_라이선스_파일을_잡는다(tmp_path: Path, name: str) -> None:
    root = _사본_트리(tmp_path)
    (root / name).unlink()
    assert 원본과_갈린_파일(root) == [name]
