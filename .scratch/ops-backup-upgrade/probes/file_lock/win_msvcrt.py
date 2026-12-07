"""file_lock/win_msvcrt.py: 윈도 호스트에서 `msvcrt.locking` 으로 두 파이썬 프로세스가 서로
막히는지와, 잠금을 쥔 프로세스를 강제로 끝내면 풀리는지. `probe.sh` 의 L1·L2·L5 를 윈도의 바이트
범위 잠금으로 옮긴 덤이다(시험이 윈도에서 돌기 때문). `fcntl.flock` 은 윈도에 없다.

갈래 셋. 자식 프로세스 A(이 파일을 `hold` 로 다시 띄운 것)가 임시 폴더 1 의 `backup.lock` 첫
바이트를 `LK_NBLCK` 로 쥐고 잔다. 이 프로세스(B)가 그동안 잰다.
- W1. 같은 파일의 첫 바이트를 `LK_NBLCK` 로 걸어 본다.
- W2. 대조군. 임시 폴더 2 의 같은 이름 파일에 걸어 보고, 곧이어 폴더 1 의 파일에 다시 걸어 본다.
- W3. A 를 `taskkill /F`(TerminateProcess)로 끝낸 뒤 폴더 1 의 파일에 걸릴 때까지 5밀리초마다 다시
  건다.

표지. A 가 `held=yes` 줄에 그 회차의 표지와 자기 pid 를 찍었고 그때 살아 있었다(W1·W2), 끄기 전의
시도가 막혔고 `taskkill` 이 0 으로 끝났으며 A 가 실제로 끝났다(W3). 결과(얻었다, 막혔다와 errno)는
본 대로 적는다. 셈은 `tools/probe_kit.py` 의 `Rounds` 이고, 측정이 아닌 회차가 있으면 종료 코드가 1
이다.

끄기. A 를 끄기 직전에 그 pid 의 명령줄을 PowerShell 의 `Get-CimInstance Win32_Process` 로 읽어 그
회차의 표지가 있을 때만 `taskkill /F /PID` 를 친다. `uv run python` 의 `sys.executable` 은 가상
환경의 `python.exe` 라, `Popen.pid`(띄운 프로세스)와 A 가 찍은 pid(잠금을 쥔 인터프리터)가 다를 수
있다. 끄는 것은 잠금을 쥔 쪽이고, 두 pid 를 함께 찍는다. 정리에서는 `Popen.kill`(pid 가 아니라
프로세스 핸들로 끈다)만 쓴다.

쓰는 법: `uv run python .scratch/ops-backup-upgrade/probes/file_lock/win_msvcrt.py`(윈도에서만
돈다). 임시 폴더는 `tempfile.mkdtemp` 로 만들고 끝에 지운다.
"""

from __future__ import annotations

import msvcrt
import os
import secrets
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT))

from tools.probe_kit import LineReader, Rounds  # noqa: E402

LOCK_NAME = "backup.lock"


def open_lock(path: Path) -> int:
    return os.open(path, os.O_RDWR | os.O_CREAT | os.O_BINARY)


def try_lock(path: Path) -> str:
    fd = open_lock(path)
    try:
        try:
            msvcrt.locking(fd, msvcrt.LK_NBLCK, 1)
        except OSError as error:
            return f"blocked errno={error.errno} winerror={getattr(error, 'winerror', None)}"
        os.lseek(fd, 0, os.SEEK_SET)
        msvcrt.locking(fd, msvcrt.LK_UNLCK, 1)
        return "acquired"
    finally:
        os.close(fd)


def hold(path: str, token: str, seconds: float) -> int:
    fd = open_lock(Path(path))
    try:
        msvcrt.locking(fd, msvcrt.LK_NBLCK, 1)
    except OSError as error:
        print(f"held=no errno={error.errno}", flush=True)
        return 3
    print(f"held=yes pid={os.getpid()} token={token}", flush=True)
    time.sleep(seconds)
    return 0


def run_quiet(command: list[str]) -> tuple[int, str]:
    """명령을 돌려 종료 코드와 표준 출력을 받는다. 콘솔 코드 페이지(cp949)의 출력이 섞여도 깨지지
    않게 바이트로 받아 바꿀 수 없는 글자는 바꿔 읽는다(첫 실행에서 표준 오류를 UTF-8 로 읽다 예외가
    났다)."""
    done = subprocess.run(command, capture_output=True, timeout=60, check=False)
    return done.returncode, done.stdout.decode("utf-8", errors="replace").strip()


def powershell(script: str) -> tuple[int, str]:
    return run_quiet(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script])


def command_line(pid: int) -> str:
    return powershell(f"(Get-CimInstance Win32_Process -Filter 'ProcessId={pid}').CommandLine")[1]


def process_count(pid: int) -> str:
    """그 pid 의 프로세스 수. 조회가 실패하면 빈 값이라 "0" 과 가른다."""
    code, text = powershell(f"@(Get-CimInstance Win32_Process -Filter 'ProcessId={pid}').Count")
    return text if code == 0 else ""


def parse_held(line: str | None) -> tuple[int, str] | None:
    if not line or not line.startswith("held=yes "):
        return None
    fields = dict(part.split("=", 1) for part in line.split()[1:])
    return int(fields["pid"]), fields["token"]


def main() -> int:
    rounds = Rounds()
    tmp = Path(tempfile.mkdtemp(prefix="obu-probe-lk-win-"))
    dir1, dir2 = tmp / "one", tmp / "two"
    dir1.mkdir()
    dir2.mkdir()
    path1, path2 = dir1 / LOCK_NAME, dir2 / LOCK_NAME
    path2.touch()
    token = secrets.token_hex(8)
    print(f"파이썬 {sys.version.split()[0]}, 실행 파일 {sys.executable}")
    holder = subprocess.Popen(
        [sys.executable, __file__, "hold", str(path1), token, "120"],
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
    )
    held_pid = 0
    try:
        assert holder.stdout is not None
        reader = LineReader(holder.stdout)
        line = reader.readline(30)
        print(f"A 의 줄: {line!r}, 띄운 프로세스 pid {holder.pid}")
        held = parse_held(line)
        held_ok = held is not None and held[1] == token
        if held is not None:
            held_pid = held[0]

        with rounds.round("W1 같은 파일") as current:
            result = try_lock(path1)
            alive = holder.poll() is None
            print(f"W1: 같은 파일의 첫 바이트에 LK_NBLCK: {result} (A 가 살아 있다: {alive})")
            current.mark(measured=held_ok and alive, result=result)

        with rounds.round("W2 대조군") as current:
            other = try_lock(path2)
            same = try_lock(path1)
            alive = holder.poll() is None
            print(f"W2: 다른 폴더의 같은 이름 파일: {other}.")
            print(f"W2: 곧이어 폴더 1 의 파일: {same} (A 가 살아 있다: {alive})")
            current.mark(
                measured=held_ok and alive and path2.exists(),
                result=f"다른 폴더 {other.split()[0]}, 같은 파일 {same.split()[0]}",
            )

        with rounds.round("W3 강제로 끝낸 뒤") as current:
            before = try_lock(path1)
            line_text = command_line(held_pid) if held_pid else ""
            print(f"W3: 끄기 전 시도 {before}.")
            print(f"W3: pid {held_pid} 의 명령줄에 표지가 있다: {token in line_text}")
            if not (held_ok and token in line_text):
                current.mark(measured=False, result="끌 프로세스의 명령줄에서 표지를 보지 못했다")
            else:
                kill_code, _ = run_quiet(["taskkill", "/F", "/PID", str(held_pid)])
                start = time.monotonic()
                attempts = 0
                result = ""
                while time.monotonic() - start < 10:
                    result = try_lock(path1)
                    attempts += 1
                    if result == "acquired":
                        break
                    time.sleep(0.005)
                elapsed_ms = (time.monotonic() - start) * 1000
                exit_code = holder.wait(timeout=15)
                count = process_count(held_pid)
                gone = count == "0"
                print(f"W3: taskkill 종료 코드 {kill_code}, 띄운 프로세스의 끝 코드 {exit_code}.")
                print(f"W3: pid {held_pid} 의 프로세스 수 {count!r}(사라졌다: {gone}).")
                print(
                    f"W3: 그 뒤 {result} (시도 {attempts}, "
                    f"taskkill 이 돌아온 뒤 {elapsed_ms:.0f}밀리초). "
                    f"파일이 남았다: {path1.exists()}"
                )
                current.mark(
                    measured=before.startswith("blocked") and kill_code == 0 and gone,
                    result=f"{result.split()[0]} 시도 {attempts}",
                )
    finally:
        if holder.poll() is None:
            holder.kill()
            holder.wait(timeout=15)
        shutil.rmtree(tmp, ignore_errors=True)
    print(rounds.summary())
    print(f"임시 폴더가 지워졌다: {not tmp.exists()}")
    return rounds.exit_code()


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "hold":
        sys.exit(hold(sys.argv[2], sys.argv[3], float(sys.argv[4])))
    sys.exit(main())
