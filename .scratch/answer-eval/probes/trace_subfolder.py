"""평가 실행의 트레이스를 트레이스 폴더의 하위 폴더에 두는 결정(ADR 0069 "실행")의 두 판단과, 백업이
묶는 도중에 평가를 지우면 어떻게 되는지를 잰다(answer-eval 명세의 근거).

    uv run python .scratch/answer-eval/probes/trace_subfolder.py

하는 일. 데이터베이스도 모델도 쓰지 않는다. 저장소의 `JsonlTrace` 와 `LocalBackups` 를 그대로
부른다.

- 목록: 뿌리에 실행 하나, `evaluations/<평가>/` 에 실행 셋을 `JsonlTrace` 로 쓴 뒤, 뿌리를 준
  `JsonlTrace` 의 실행 목록과 대화 목록에 무엇이 나오는지 본다. 표지는 둘이다. 하위 폴더를 뿌리로 준
  `JsonlTrace` 의 목록에는 그 셋이 모두 나온다(읽을 수 있는 파일이고 이름도 맞다는 양성 대조).
  뿌리의 실행 하나는 뿌리의 목록에 나온다(목록이 돌았다).
- 묶기와 복원: 운영의 묶는 함수(`_pack`)로 묶은 것을 백업 묶음 하나에 넣고 `restore_folder` 로 빈
  폴더에 푼다. 상대 경로마다 바이트가 같은지 본다. 표지는 하위 폴더의 파일이 묶기 전에 있었다는
  것이다.
- 묶는 도중 사라진 파일: 묶음을 받는 파일의 첫 압축 데이터 쓰기에서 아직 묶지 않은 파일 하나를
  지운다. 그때는 하위 폴더의 이름 목록을 이미 읽은 뒤라, 지운 파일이 목록에는 있고 디스크에는 없다.
  표지는 지우기가 묶는 도중에 실제로 일어났다는 것(지우기 전에 있었고, 부른 횟수가 1)이다. 대조로
  지우지 않는 같은 묶기가 성공하는지 본다.

리눅스에서도 같은지는 이미 있는 서버 이미지로 같은 파일을 돌려 본다(저장소의 `src` 를 앞에 둔다).
치는 명령은 이 폴더의 `README.md` 에서 표 바로 아래에 있다.

못 보는 것. 다른 프로세스가 같은 때에 지우는 경합은 만들지 않고, 묶기 안의 정해진 자리에서 지운다.
백업 명령 전체(데이터베이스 내보내기까지)는 `restore_marks_interrupted.py` 가 지난다.
"""

from __future__ import annotations

import io
import sys
import tarfile
import tempfile
from collections.abc import Buffer, Callable
from datetime import UTC, datetime, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
sys.path.insert(0, str(REPO))

from tools.probe_kit import Rounds, Slot  # noqa: E402  저장소 루트를 경로에 넣은 뒤 가져온다

from agent_os.adapters import backups  # noqa: E402
from agent_os.adapters.backups import LocalBackups  # noqa: E402
from agent_os.adapters.jsonl import JsonlTrace  # noqa: E402
from agent_os.core.ports import RunSummary  # noqa: E402
from agent_os.sdk import AgentName, Principal, RunFinished, RunId, RunStarted  # noqa: E402

T0 = datetime(2026, 12, 23, 5, 0, tzinfo=UTC)
SUBFOLDER = Path("evaluations") / "0f3b9c52-6f0e-4a3c-8a57-2f3f5b0f7d11"
IN_ROOT = "run-root"
IN_SUB = ("run-eval-1", "run-eval-2", "run-eval-3")


def write_run(store: JsonlTrace, run_id: str, minute: int, output: str = "끝") -> None:
    at = T0 + timedelta(minutes=minute)
    store.write(
        RunStarted(
            run_id=RunId(run_id),
            ts=at,
            agent=AgentName("assistant"),
            request="질문",
            principal=Principal("worker"),
        )
    )
    store.write(RunFinished(run_id=RunId(run_id), ts=at, output=output))


def listing(slot: Slot, folder: Path) -> None:
    root, sub = JsonlTrace(folder), JsonlTrace(folder / SUBFOLDER)
    write_run(root, IN_ROOT, 0)
    for index, run_id in enumerate(IN_SUB, start=1):
        write_run(sub, run_id, index)

    def ids(store: JsonlTrace) -> list[str]:
        return sorted(str(row.run_id) for row in store.list())

    def conversations(store: JsonlTrace) -> int:
        return len(store.list_conversations())

    readable = all(isinstance(row, RunSummary) for row in sub.list())
    seen_from_sub, seen_from_root = ids(sub), ids(root)
    print(f"  하위 폴더를 뿌리로 준 목록: {seen_from_sub} (대화 {conversations(sub)})")
    print(f"  트레이스 폴더의 목록:       {seen_from_root} (대화 {conversations(root)})")
    marked = readable and seen_from_sub == sorted(IN_SUB) and IN_ROOT in seen_from_root
    clean = seen_from_root == [IN_ROOT] and conversations(root) == 1
    slot.mark(measured=marked, result="섞이지 않는다" if clean else "섞인다")


def contents(folder: Path) -> dict[str, bytes]:
    return {
        path.relative_to(folder).as_posix(): path.read_bytes()
        for path in sorted(folder.rglob("*"))
        if path.is_file()
    }


def roundtrip(slot: Slot, folder: Path) -> None:
    traces, volume, restored = folder / "traces", folder / "backups", folder / "restored"
    write_run(JsonlTrace(traces), IN_ROOT, 0)
    for index, run_id in enumerate(IN_SUB, start=1):
        write_run(JsonlTrace(traces / SUBFOLDER), run_id, index)
    volume.mkdir()
    restored.mkdir()
    before = contents(traces)
    with tempfile.TemporaryFile(dir=volume) as packed:
        backups._pack(traces, packed, "traces")
        packed.seek(0)
        content = packed.read()
    with tarfile.open(volume / "probe.tar", mode="w") as archive:
        info = tarfile.TarInfo("traces.tar.gz")
        info.size = len(content)
        archive.addfile(info, io.BytesIO(content))
    outcome = LocalBackups(volume).restore_folder("probe", "traces.tar.gz", restored)
    after = contents(restored)
    in_sub = [name for name in before if name.startswith(SUBFOLDER.as_posix())]
    print(f"  묶기 전 파일 {len(before)}개(하위 폴더 {len(in_sub)}개), 푼 뒤 {len(after)}개")
    same = outcome.ok and after == before
    slot.mark(measured=len(in_sub) == len(IN_SUB), result="같다" if same else "다르다")


class Tripwire(io.BytesIO):
    """첫 압축 데이터를 받을 때 `trip` 을 한 번 부르는 묶음 파일. gzip 머리(10바이트)는 세지
    않는다."""

    def __init__(self, trip: Callable[[], None]) -> None:
        super().__init__()
        self._trip = trip
        self.tripped = 0

    def write(self, data: Buffer, /) -> int:
        size = super().write(data)
        if self.tell() > 64 and self.tripped == 0:
            self.tripped = 1
            self._trip()
        return size


def vanished(slot: Slot, folder: Path, *, delete: bool) -> None:
    traces = folder / "traces"
    noise = "".join(f"{value * 2654435761 % 4294967296:08x}" for value in range(60_000))
    for index in range(4):
        write_run(JsonlTrace(traces / SUBFOLDER), f"run-eval-{index}", index, output=noise)
    victim = traces / SUBFOLDER / "run-eval-3.jsonl"
    existed = victim.exists()
    target = Tripwire(victim.unlink if delete else lambda: None)
    try:
        backups._pack(traces, target, "traces")
        result = "성공"
    except Exception as error:  # 어댑터 안에서만 오가는 예외라 이름으로 적는다
        step, cause = getattr(error, "step", None), type(error.__context__).__name__
        result = f"{type(error).__name__}({step}), 까닭 {cause}"
    gone = not victim.exists()
    print(f"  지우기 {'함' if delete else '안 함'}: {result}")
    slot.mark(measured=existed and target.tripped == 1 and gone == delete, result=result)


def main() -> int:
    if isinstance(sys.stdout, io.TextIOWrapper):
        sys.stdout.reconfigure(encoding="utf-8")
    print(f"파이썬 {sys.version.split()[0]}, {sys.platform}, 어댑터 {backups.__file__}")
    rounds = Rounds()
    cases: list[tuple[str, Callable[[Slot, Path], None]]] = [
        ("목록이 하위 폴더를 훑는가", listing),
        ("묶기와 복원이 하위 폴더를 담는가", roundtrip),
        ("묶는 도중 파일이 사라지지 않음(대조)", lambda s, f: vanished(s, f, delete=False)),
        ("묶는 도중 파일이 사라짐", lambda s, f: vanished(s, f, delete=True)),
    ]
    for label, run in cases:
        print(label)
        with tempfile.TemporaryDirectory() as name, rounds.round(label) as slot:
            run(slot, Path(name))
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    raise SystemExit(main())
