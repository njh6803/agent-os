"""file_lock/lockctl.py: 컨테이너 안에서 도는 잠금 손잡이. `probe.sh` 가 이 파일을 이름 있는 볼륨에
넣고 읽기 전용으로 붙여 `python /probe/lockctl.py <명령> ...` 로 부른다. 표준 라이브러리만 쓴다.

명령 셋. 줄마다 `키=값` 꼴로 찍고, 찍을 때마다 비운다(flush). 머리에는 그 프로세스가 읽기 전용
루트, 사용자 10001, 빈 권한 집합으로 돌았다는 표지를 찍는다(`probe.sh` 의 `hard_marks` 가 본다).

- `hold <경로> <sh|ex> <표지> <초>`: 파일을 열고(없으면 만든다) `LOCK_NB` 로 잠금을 건다. 걸리면
  `held=` 줄(pid, inode, 장치 번호)을 찍고, 같은 폴더의 `holder-token` 에 표지를 쓴 뒤 그 초만큼
  잔다. 표지는 이 프로세스의 명령줄에도 들어, `probe.sh` 가 끄기 전에 `/proc/<pid>/cmdline` 으로
  본다.
- `try <경로> <sh|ex>`: 한 번 `LOCK_NB` 로 걸어 보고 `result=acquired` 나
  `result=blocked errno=<번호> name=<이름>` 이나 `result=error ...` 를 찍는다. 걸리면 바로 푼다.
  열기 전에 파일이 있었는지와 inode, 같은 폴더의 `holder-token` 내용을 찍는다(같은 볼륨을 봤다는
  표지).
- `wait <경로> <sh|ex> <초>`: 걸릴 때까지 5밀리초마다 `LOCK_NB` 로 다시 건다. 첫 시도의 결과,
  시도 수, 걸린 시각(`time.time_ns()`, 같은 커널의 벽시계)을 찍는다. 그 초 안에 걸리지 않으면
  `result=timeout` 이다.
"""

from __future__ import annotations

import errno
import fcntl
import os
import sys
import time


def emit(key: str, value: object) -> None:
    print(f"{key}={value}", flush=True)


def hardening_marks() -> None:
    emit("uid", f"{os.getuid()} gid={os.getgid()}")
    try:
        with open("/obu-probe-rootfs-check", "w"):
            pass
        emit("root_write", "ok")
    except OSError as error:
        emit("root_write", f"errno {error.errno} {errno.errorcode.get(error.errno or 0, '?')}")
    with open("/proc/self/status") as status:
        for line in status:
            if line.startswith(("CapEff:", "CapBnd:", "NoNewPrivs:")):
                key, value = line.split(":", 1)
                emit(key.lower(), value.strip())


def lock_op(mode: str) -> int:
    if mode == "sh":
        return fcntl.LOCK_SH
    if mode == "ex":
        return fcntl.LOCK_EX
    raise SystemExit(f"모르는 잠금 종류: {mode}")


def token_in(directory: str) -> str:
    try:
        with open(os.path.join(directory, "holder-token")) as handle:
            return handle.read().strip()
    except OSError as error:
        return f"(없음 errno {error.errno})"


def open_lock(path: str) -> int:
    existed = os.path.exists(path)
    fd = os.open(path, os.O_RDWR | os.O_CREAT, 0o600)
    info = os.fstat(fd)
    emit("file", f"existed_before={existed} ino={info.st_ino} dev={info.st_dev}")
    emit("seen_token", token_in(os.path.dirname(path)))
    return fd


def hold(path: str, mode: str, token: str, seconds: float) -> int:
    fd = open_lock(path)
    try:
        fcntl.flock(fd, lock_op(mode) | fcntl.LOCK_NB)
    except BlockingIOError as error:
        emit("held", f"no errno={error.errno}")
        return 3
    with open(os.path.join(os.path.dirname(path), "holder-token"), "w") as handle:
        handle.write(token + "\n")
    info = os.fstat(fd)
    emit(
        "held",
        f"yes mode={mode} pid={os.getpid()} ino={info.st_ino} dev={info.st_dev} token={token}",
    )
    time.sleep(seconds)
    emit("released", "sleep-ended")
    return 0


def attempt(fd: int, mode: str) -> tuple[str, int]:
    try:
        fcntl.flock(fd, lock_op(mode) | fcntl.LOCK_NB)
    except BlockingIOError as error:
        number = error.errno or 0
        return f"blocked errno={number} name={errno.errorcode.get(number, '?')}", number
    except OSError as error:
        number = error.errno or 0
        return f"error errno={number} name={errno.errorcode.get(number, '?')}", number
    fcntl.flock(fd, fcntl.LOCK_UN)
    return "acquired", 0


def try_once(path: str, mode: str) -> int:
    fd = open_lock(path)
    result, _ = attempt(fd, mode)
    emit("result", result)
    os.close(fd)
    return 0


def wait(path: str, mode: str, seconds: float) -> int:
    fd = open_lock(path)
    deadline = time.monotonic() + seconds
    attempts = 0
    first = ""
    emit("wait_started_ns", time.time_ns())
    while True:
        result, _ = attempt(fd, mode)
        attempts += 1
        if not first:
            first = result
            emit("first_attempt", first)
        if result == "acquired":
            emit("result", f"acquired attempts={attempts} at_ns={time.time_ns()}")
            break
        if not result.startswith("blocked"):
            emit("result", result)
            break
        if time.monotonic() > deadline:
            emit("result", f"timeout attempts={attempts}")
            break
        time.sleep(0.005)
    os.close(fd)
    return 0


def main(argv: list[str]) -> int:
    hardening_marks()
    command = argv[1]
    if command == "hold":
        return hold(argv[2], argv[3], argv[4], float(argv[5]))
    if command == "try":
        return try_once(argv[2], argv[3])
    if command == "wait":
        return wait(argv[2], argv[3], float(argv[4]))
    raise SystemExit(f"모르는 명령: {command}")


if __name__ == "__main__":
    sys.exit(main(sys.argv))
