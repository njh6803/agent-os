"""잠금을 쥔 프로세스가 `kill -9`로 죽었을 때 그 자식이 살아 있으면 잠금이 어떻게 되는지 잰다.

`probe.sh`가 재지 않은 것(`README.md` "재지 않은 것과 어림")의 한 갈래다. PR 685의 CodeRabbit이
"복원 명령이 강제로 죽어도 `pg_restore`와 `psql`이 끝날 때까지 잠금이 이어져야 한다"고 짚어,
명세가 정할 길을 고르려고 쟀다. 두 갈래를 번갈아 두 번씩 돈다.

- pass: 잠금을 쥔 프로세스가 열린 핸들을 자식에게 넘겨(`pass_fds`) 띄운다.
- nopass: 같은 프로세스가 핸들을 넘기지 않고(`subprocess`의 기본값) 띄운다. 대조군이다.

컨테이너 안에서 파이썬이 표준 입력으로 읽어 돈다. 호스트(윈도)에는 `fcntl`이 없고
`tools/probe_kit.py`는 컨테이너에 없어 `Rounds`를 쓰지 않고 같은 셈을 스스로 한다. 표지를 못 본
회차는 `[측정 아님]`이고, 하나라도 있으면 종료 코드 1이다.

    docker run --rm -i --init --pull never --network none --read-only --tmpfs /tmp \
        --cap-drop ALL --security-opt no-new-privileges --user 10001:10001 \
        --entrypoint python njh6803/agent-os-runtime:0.1.0-rc.6 -I - < child_lock.py
"""

import errno
import fcntl
import os
import subprocess
import sys
import time

LOCK = "/tmp/obu-child.lock"

HOLDER = r"""
import fcntl, os, subprocess, sys, time
path, mode, token = sys.argv[1], sys.argv[2], sys.argv[3]
fd = os.open(path, os.O_RDWR | os.O_CREAT, 0o644)
fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
kw = {"pass_fds": (fd,)} if mode == "pass" else {}
child = subprocess.Popen(
    [sys.executable, "-c", "import time; time.sleep(120)", token], **kw
)
print(os.getpid(), child.pid, flush=True)
time.sleep(120)
"""

counts = {"measured": 0, "not_measured": 0}


def say(label: str, detail: str, *, ok: bool) -> None:
    counts["measured" if ok else "not_measured"] += 1
    mark = "[측정]" if ok else "[측정 아님]"
    print(f"{mark} {label}: {detail}", flush=True)


def try_lock() -> str:
    """다른 파일 기술자로 잠금을 걸어 보고 결과를 글로 돌려준다. 얻으면 바로 푼다."""
    fd = os.open(LOCK, os.O_RDWR)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError as error:
        if error.errno in (errno.EAGAIN, errno.EACCES):
            return f"blocked errno={error.errno}"
        return f"error {error!r}"
    finally:
        os.close(fd)
    return "acquired"


def alive_with_token(pid: int, token: str) -> bool:
    """그 pid가 살아 있고 명령줄에 이 회차의 표지가 있는지."""
    try:
        with open(f"/proc/{pid}/cmdline", "rb") as f:
            return token.encode() in f.read()
    except OSError:
        return False


def wait_until_acquired(limit_s: float) -> tuple[bool, float]:
    start = time.monotonic()
    while time.monotonic() - start < limit_s:
        if try_lock() == "acquired":
            return True, (time.monotonic() - start) * 1000
        time.sleep(0.005)
    return False, limit_s * 1000


def one_round(mode: str, n: int) -> None:
    label = f"{mode}#{n}"
    token = f"obutok{mode}{n}x{os.getpid()}"
    if os.path.exists(LOCK):
        os.remove(LOCK)
    holder = subprocess.Popen(
        [sys.executable, "-c", HOLDER, LOCK, mode, token],
        stdout=subprocess.PIPE,
        text=True,
    )
    child_pid = -1
    try:
        line = holder.stdout.readline() if holder.stdout else ""
        parts = line.split()
        if len(parts) != 2:
            say(label, f"보유자가 두 pid를 찍지 않았다: {line!r}", ok=False)
            return
        child_pid = int(parts[1])
        before = try_lock()
        child_alive_before = alive_with_token(child_pid, token)
        holder.kill()
        rc = holder.wait()
        after = try_lock()
        child_alive_after = alive_with_token(child_pid, token)
        detail = (
            f"죽이기 전 {before}, 자식 살아 있음 {child_alive_before}, "
            f"보유자 끝 코드 {rc}, 죽인 뒤 {after}, 그때 자식 살아 있음 {child_alive_after}"
        )
        ready = (
            before == f"blocked errno={errno.EAGAIN}"
            and child_alive_before
            and rc == -9
            and child_alive_after
        )
        if mode == "pass":
            say(label, detail, ok=ready and after == f"blocked errno={errno.EAGAIN}")
            if alive_with_token(child_pid, token):
                os.kill(child_pid, 9)
            got, ms = wait_until_acquired(2.0)
            say(f"{label} 자식 끝낸 뒤", f"얻었다 {got}, {ms:.0f}ms", ok=got)
        else:
            say(label, detail, ok=ready and after == "acquired")
    finally:
        if holder.poll() is None:
            holder.kill()
            holder.wait()
        if child_pid > 0 and alive_with_token(child_pid, token):
            os.kill(child_pid, 9)


def main() -> int:
    for n in (1, 2):
        for mode in ("pass", "nopass"):
            one_round(mode, n)
    print(f"측정 {counts['measured']}, 측정 아님 {counts['not_measured']}", flush=True)
    return 1 if counts["not_measured"] else 0


sys.exit(main())
