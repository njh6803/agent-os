"""백업 볼륨 어댑터(`LocalBackups`)의 파일 몫 가운데 관리 경로가 더한 것(ops-backup-upgrade 06).

도구(`pg_dump`)를 부르지 않으므로 데이터베이스 컨테이너 없이 임시 폴더로 잰다. 끝 멤버 읽기, 지우기,
남은 자리, 그리고 한 어댑터를 서버의 여러 요청이 함께 쓸 때 잠금 핸들이 흐트러지지 않는 것이다.
도구를 띄우는 만들기와 잠금의 프로세스 사이 동작은 `tests/test_backup_command.py` 가 잰다.
"""

from __future__ import annotations

import io
import json
import shutil
import tarfile
from pathlib import Path
from typing import NamedTuple

import pytest

from agent_os.adapters.backups import LocalBackups

NAME = "agent-os-backup-20261201T030000Z"


def _member(archive: tarfile.TarFile, name: str, content: bytes) -> None:
    info = tarfile.TarInfo(name)
    info.size = len(content)
    archive.addfile(info, io.BytesIO(content))


def _write_tar(path: Path, *, finished: bytes | None, filler: int = 0) -> None:
    with tarfile.open(path, mode="w") as archive:
        _member(archive, "manifest.json", b'{"format": 1}')
        _member(archive, "database.pgdump", b"x" * filler)
        if finished is not None:
            _member(archive, "finished.json", finished)


def test_tar의_끝_멤버_finished_json의_글을_목록의_줄에_싣는다(tmp_path: Path) -> None:
    body = json.dumps({"finished_at": "2026-12-01T03:04:05Z"}).encode()
    _write_tar(tmp_path / f"{NAME}.tar", finished=body, filler=100_000)

    (found,) = LocalBackups(tmp_path).files()

    assert found.filename == f"{NAME}.tar"
    assert found.head == '{"format": 1}'
    assert found.finished == body.decode()


def test_끝_멤버가_finished_json이_아니면_끝난_글이_없다(tmp_path: Path) -> None:
    _write_tar(tmp_path / f"{NAME}.tar", finished=None)
    (tmp_path / "agent-os-backup-20261202T030000Z.tar").write_bytes(b"not a tar")

    found = {file.filename: file for file in LocalBackups(tmp_path).files()}

    assert found[f"{NAME}.tar"].finished is None
    assert found["agent-os-backup-20261202T030000Z.tar"].finished is None
    assert found["agent-os-backup-20261202T030000Z.tar"].head is None


def test_백업_중인_파일과_실패의_기록에는_끝난_글이_없다(tmp_path: Path) -> None:
    _write_tar(tmp_path / f"{NAME}.tar.partial", finished=b'{"finished_at": "x"}')
    (tmp_path / "agent-os-backup-20261202T030000Z.failed.json").write_text("{}", encoding="utf-8")

    found = LocalBackups(tmp_path).files()

    assert len(found) == 2
    assert all(file.finished is None for file in found)


def test_지우기는_받은_파일_이름_하나만_지운다(tmp_path: Path) -> None:
    _write_tar(tmp_path / f"{NAME}.tar", finished=b"{}")
    (tmp_path / f"{NAME}-2.failed.json").write_text("{}", encoding="utf-8")
    (tmp_path / "keep.txt").write_text("남긴다", encoding="utf-8")

    LocalBackups(tmp_path).remove(f"{NAME}-2.failed.json")

    assert sorted(path.name for path in tmp_path.iterdir()) == [f"{NAME}.tar", "keep.txt"]
    LocalBackups(tmp_path).remove(f"{NAME}-2.failed.json")  # 이미 없어도 오류가 아니다


@pytest.mark.parametrize(
    "filename",
    [
        "../outside.tar",
        "a/b.tar",
        "a\\b.tar",
        ".",
        "",
        "x/../y",
        # 윈도에서 `폴더 / "D:outside.tar"`는 폴더를 벗어나고, `x.tar:s.tar`는 대체 데이터
        # 스트림이다
        "D:outside.tar",
        "x.tar:s.tar",
        # 세 끝이 아닌 이름은 백업 폴더 안이어도 지우지 않는다
        "keep.txt",
    ],
)
def test_지우기는_폴더_밖을_가리키는_이름을_거절한다(tmp_path: Path, filename: str) -> None:
    outside = tmp_path.parent / "outside.tar"
    outside.write_bytes("남겨야 한다".encode())
    folder = tmp_path / "backups"
    folder.mkdir()

    with pytest.raises(ValueError):
        LocalBackups(folder).remove(filename)

    assert outside.read_bytes() == "남겨야 한다".encode()


class _DiskUsage(NamedTuple):
    """`shutil.disk_usage`가 돌려주는 값과 같은 칸의 대역."""

    total: int
    used: int
    free: int


def _disk_usage_asked(monkeypatch: pytest.MonkeyPatch, free: int) -> list[Path]:
    """`shutil.disk_usage`를 고정한 값으로 바꾸고 어느 경로에 물었는지 모은다. 실제 디스크 값을 두
    번 읽어 견주면 같은 디스크에 쓰는 다른 프로세스(나뉘어 도는 pytest, 다른 세션)가 그 사이에 값을
    바꿔 빨개진다."""
    asked: list[Path] = []

    def fixed(path: Path) -> _DiskUsage:
        asked.append(Path(path))
        return _DiskUsage(total=free * 2, used=free, free=free)

    monkeypatch.setattr(shutil, "disk_usage", fixed)
    return asked


def test_남은_자리는_백업_폴더가_든_디스크에_물은_값이다(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    asked = _disk_usage_asked(monkeypatch, 12345)

    assert LocalBackups(tmp_path).free_bytes() == 12345
    assert asked == [tmp_path]


def test_없는_백업_폴더의_남은_자리는_있는_위쪽_폴더에_묻는다(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    missing = tmp_path / "not" / "yet"
    asked = _disk_usage_asked(monkeypatch, 777)

    assert LocalBackups(missing).free_bytes() == 777
    assert asked == [tmp_path]
    assert not missing.exists()


def test_잠금을_쥐지_못한_시도가_이미_쥔_잠금의_핸들을_잃게_하지_않는다(tmp_path: Path) -> None:
    """한 어댑터를 서버의 요청들이 함께 쓴다. 백업이 도는 동안 목록이 거는 시도는 실패하는데, 그
    실패가 백업이 도구에 넘길 잠금 핸들을 지우면 안 된다."""
    volume = LocalBackups(tmp_path)
    holder = volume.try_lock()
    assert holder is not None

    assert volume.try_lock() is None
    assert volume.held is holder

    holder.release()
    again = volume.try_lock()
    assert again is not None
    again.release()
