"""백업 볼륨 포트(`agent_os.http.backups.BackupVolume`)의 가짜.

관리 경로를 미는 시험이 `create_app` 에 넘긴다. 포트를 상속하지 않고 시그니처로 만족하며, 시험이
`backups: BackupVolume = FakeBackups()` 처럼 포트 타입으로 annotate 해 적합성을 검증한다
(`.claude/rules/tests.md`). 규칙(행 짓기, 정렬, 쪽 나누기, 지울 파일 고르기, 치우기)은 진짜 규칙이
돌고 이 가짜는 파일과 잠금만 흉내 낸다. 그래서 가짜가 규칙을 대신 판정하지 않는다.

잠금은 실제처럼 한 번에 하나다. `try_lock` 이 쥐면 `release` 하기 전까지 다음 `try_lock` 은 `None`
이다. 만들기는 `hold_create` 로 붙잡아 "백업 중" 장면을 만들 수 있고, 끝나면 `.tar` 파일 하나가
볼륨에 생긴다.
"""

from __future__ import annotations

import threading
from collections.abc import Callable, Iterable, Sequence
from dataclasses import dataclass, field
from pathlib import Path

from agent_os.http.backups import BackupInputs, FailedStep

_UNUSED = "이 시험은 백업 볼륨을 쓰지 않는다"

BACKUP_INPUTS = BackupInputs(
    product_version="0.0.0",
    trace_format="3",
    plugins_root=Path("plugins"),
    traces=Path("traces"),
)


@dataclass
class FakeFile:
    """백업 폴더의 파일 하나. 포트가 읽어 돌려주는 줄이다."""

    filename: str
    size: int = 1024
    head: str | None = None
    finished: str | None = None


@dataclass(frozen=True)
class FakeOutcome:
    step: FailedStep | None
    exit_code: int | None = None
    tool_error: str = ""


class FakeLock:
    def __init__(self, volume: FakeBackups) -> None:
        self._volume = volume
        self._open = True

    def release(self) -> None:
        if not self._open:
            return
        self._open = False
        self._volume.locked = False
        self._volume.released += 1


@dataclass
class FakeBackups:
    """볼륨 하나. 시험이 `files` 를 채워 두고 불린 것을 `calls` 와 `removed` 에서 읽는다."""

    files_in_volume: list[FakeFile] = field(default_factory=lambda: list[FakeFile]())
    free: int = 10_000_000
    locked: bool = False
    hold_create: threading.Event | None = None
    create_step: FailedStep | None = None
    create_exit_code: int | None = None
    create_tool_error: str = ""
    calls: list[str] = field(default_factory=lambda: list[str]())
    created: list[str] = field(default_factory=lambda: list[str]())
    manifests: list[bytes] = field(default_factory=lambda: list[bytes]())
    removed: list[str] = field(default_factory=lambda: list[str]())
    released: int = 0
    create_inputs: list[tuple[Path, Path]] = field(
        default_factory=lambda: list[tuple[Path, Path]]()
    )

    def prepare(self) -> None:
        self.calls.append("prepare")

    def try_lock(self) -> FakeLock | None:
        self.calls.append("try_lock")
        if self.locked:
            return None
        self.locked = True
        return FakeLock(self)

    def try_server_lock(self) -> FakeLock | None:
        raise AssertionError(_UNUSED)

    def files(self) -> Sequence[FakeFile]:
        self.calls.append("files")
        return list(self.files_in_volume)

    def free_bytes(self) -> int:
        self.calls.append("free_bytes")
        return self.free

    def create(
        self,
        name: str,
        *,
        make_manifest: Callable[[str], bytes],
        make_finished: Callable[[], bytes],
        plugins_root: Path,
        traces: Path,
    ) -> FakeOutcome:
        self.calls.append("create")
        self.created.append(name)
        self.create_inputs.append((plugins_root, traces))
        self.manifests.append(make_manifest("0003"))
        if self.hold_create is not None:
            self.hold_create.wait(timeout=10)
        if self.create_step is not None:
            return FakeOutcome(self.create_step, self.create_exit_code, self.create_tool_error)
        self.files_in_volume.append(
            FakeFile(
                f"{name}.tar",
                size=4096,
                head=self.manifests[-1].decode("utf-8"),
                finished=make_finished().decode("utf-8"),
            )
        )
        return FakeOutcome(None)

    def remove_partial(self, name: str) -> None:
        self.calls.append("remove_partial")
        self.files_in_volume = [
            file for file in self.files_in_volume if file.filename != f"{name}.tar.partial"
        ]

    def write_failure(self, stems: Iterable[str], content: bytes) -> str:
        self.calls.append("write_failure")
        taken = {file.filename for file in self.files_in_volume}
        for stem in stems:
            if any(f"{stem}{end}" in taken for end in (".tar", ".tar.partial", ".failed.json")):
                continue
            self.files_in_volume.append(
                FakeFile(f"{stem}.failed.json", size=len(content), head=content.decode("utf-8"))
            )
            return stem
        raise ValueError("후보가 없다")

    def remove(self, filename: str) -> None:
        self.calls.append("remove")
        self.removed.append(filename)
        self.files_in_volume = [file for file in self.files_in_volume if file.filename != filename]


class UnusedBackups:
    """백업을 쓰지 않는 시험이 `create_app` 에 넘기는 대역. 어느 메서드든 불리면 터진다."""

    def prepare(self) -> None:
        raise AssertionError(_UNUSED)

    def try_lock(self) -> FakeLock | None:
        raise AssertionError(_UNUSED)

    def try_server_lock(self) -> FakeLock | None:
        raise AssertionError(_UNUSED)

    def files(self) -> Sequence[FakeFile]:
        raise AssertionError(_UNUSED)

    def free_bytes(self) -> int:
        raise AssertionError(_UNUSED)

    def create(
        self,
        name: str,
        *,
        make_manifest: Callable[[str], bytes],
        make_finished: Callable[[], bytes],
        plugins_root: Path,
        traces: Path,
    ) -> FakeOutcome:
        raise AssertionError(_UNUSED)

    def remove_partial(self, name: str) -> None:
        raise AssertionError(_UNUSED)

    def write_failure(self, stems: Iterable[str], content: bytes) -> str:
        raise AssertionError(_UNUSED)

    def remove(self, filename: str) -> None:
        raise AssertionError(_UNUSED)
