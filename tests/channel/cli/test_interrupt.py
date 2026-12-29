"""CLI 의 Ctrl+C 처리기. 처리기가 프로세스를 끝내므로 자식 프로세스에서 잰다.

MCP 사례의 자식은 처리기 아래에서 진짜 MCP 어댑터로 입력이 닫혀도 끝나지 않는 서버
(`tests/adapters/mcp_lingering.py` 의 `stay`)를 열고 스스로 SIGINT 를 올린다. 그 서버를 닫는 데
상류의 유예 2초가 든다. 사례마다 재려는 상황이 났다는 표지를 먼저 본다. 도구 호출 도중의 누름은
서버가 호출을 받았다는 표지(`slow`) 뒤에 오고, 그 뒤의 둘째는 첫째가 호출을 취소했다는
표지(`cancelled`) 뒤에 온다. 둘째를 시간(첫째의 0.5초 뒤)으로 가르면 부하 아래에서 자식이 굶을 때
둘째가 취소보다 먼저 오거나, POSIX 에서 두 신호가 처리기 한 번으로 합쳐질 수 있다(PR 직전 리뷰).
닫는 도중의 누름은 자식이 연결을 나서기 직전에 쓴 표지(`closing`) 0.5초 뒤에 온다. 가짜 포트로
상류의 닫기를 흉내 내지 않는다. 처리기가 바꾸는 모양이 진짜 상류의 닫기에서만 나서, 흉내로는
처리기를 빠뜨린 구현도 초록이 된다(명세의 Testing Decisions).

신호를 올리는 법은 OS 마다 다르다. POSIX 에서 보조 스레드가 `raise_signal` 로 올리면 그 스레드가
신호를 받아 주 스레드의 대기가 깨지지 않는다. 그래서 그 스레드는 SIGINT 를 막고 프로세스에 보낸다.
윈도우는 C 처리기가 올린 스레드에서 돌고 이벤트 루프를 깨우므로 그대로 올린다. 시각은 모두
벽시계이고 자식이 파일에 남긴다. 다만 앞뒤는 시각으로 가르지 않는다. MCP 사례의 자식은 표지를
쓸 때마다 `order.txt` 에 이름을 덧붙이고, 시험은 그 줄의 순서로 가른다. 윈도우에서 `time.time()` 을
연달아 부르면 같은 값이 나오는 때가 많아(이 PC 에서 20000쌍 중 19999쌍, `uv run python -c` 로
손으로 봤다), 누른 시각과 취소 시각의 `<` 가 거짓이 됐다(대기열 531). 시각은 끝나기까지의
길이를 재는 데만 쓴다.

루프가 잠들기 직전에 온 신호는 때를 정해 올린다(`_BEFORE_SLEEP_CHILD`). 그 틈은 아주 짧아, 때를
정하지 않고 자식을 2,159번 띄웠을 때는 한 번도 나지 않았다(리눅스에서 손으로 봤다, 일지
2026-12-29-1237-upload-sends-token-copies.md). `os.kill` 과 `signal.raise_signal` 로는 그때를 만들지
못한다. 돌아오기 전에 파이썬 처리기를 돌려 버린다. 그래서 `select.select` 가 시간 제한 인자를 정수로
바꾸는 동안(`__index__`) C 의 `raise` 를 부르게 한다. 거기서 기다림까지는 파이썬 코드가 없어, C
처리기만 돌고 파이썬 처리기는 기다림이 끝나야 돈다. 자식은 이것이 지금의 파이썬에서도 그런지 먼저
스스로 보고, 아니면 시험을 실패시킨다. 윈도우에는 이 틈이 없어(Proactor 루프가 처음부터 깨움
서술자를 단다) 보조 스레드가 루프가 잠든 뒤에 올린다.
"""

import signal
import subprocess
import sys
import time
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path

import pytest

from agent_os.channel.cli.interrupt import FORCED, INTERRUPTED

LINGERING = Path(__file__).parents[2] / "adapters" / "mcp_lingering.py"
# 처리하지 않은 KeyboardInterrupt 로 끝나는 파이썬과 같은 꼴. `Popen` 이 보는 값이고 윈도우는
# STATUS_CONTROL_C_EXIT 다. 구현의 상수를 가져다 견주지 않는다. 그 상수가 틀려도 초록이 되고,
# 리눅스의 pyright 는 윈도우 갈래를 닿지 않는 코드로 보아 그 가져오기를 쓰지 않는 것으로
# 잡았다(PR #337 의 첫 CI).
DIED_INTERRUPTED = 0xC000013A if sys.platform == "win32" else -signal.SIGINT
# 자식이 끝나기를 기다리는 상한. 넘으면 끝나지 않은 것으로 보고 `Popen` 핸들로 끈다.
ENDED_WITHIN_SECONDS = 30
# 둘째가 닫기를 끊으면 둘째 뒤 끝나기까지가 명세의 프로브(`close_paths.py --cli-handler scope`)에서
# 0.006~0.133초라 문턱은 그 7배가 넘는다(`.claude/rules/tests.md` 의 시간 단언). 이 구현은
# 윈도우에서 홀로 0.015~0.017초였다(둘째를 첫째의 0.5초 뒤에 누르던 판의 `_누른다` 를 사례마다 세
# 번 불러 손으로 봤다, 일지 2026-10-21-06). 끊지 못하면 자식은 첫째의 닫기(상류의 유예 2초)를
# 마치고서야 끝나 둘째 뒤 약 2초다.
FORCED_WITHIN_SECONDS = 1.0
# 닫는 도중의 첫째 뒤 끝나기까지. 범위로 전하는 처리기의 시제품은 누른 뒤 1.48~1.56초였고, 네이티브
# 취소로 전하면 10초 안에 끝나지 않았다(`close_paths.py` 의 `cli_ctrl_c_closing`, 두 OS). 이 구현은
# 윈도우에서 홀로 1.47~1.53초였다(위와 같이 손으로 봤다).
CLOSED_WITHIN_SECONDS = 8.0

_MCP_CHILD = """
import asyncio
import os
import signal
import sys
import threading
import time
from pathlib import Path

from agent_os.adapters.mcp import McpTools
from agent_os.channel.cli.interrupt import run_interruptibly
from agent_os.sdk import StdioServer, PluginName

lingering, folder, moment, presses = sys.argv[1], Path(sys.argv[2]), sys.argv[3], int(sys.argv[4])
server = StdioServer(command=sys.executable, args=(lingering, "stay", str(folder)))
marker = folder / ("closing" if moment == "closing" else "slow")


def record(name: str) -> None:
    with (folder / "order.txt").open("a", encoding="utf-8") as order:
        order.write(name + "\\n")
    (folder / name).write_text(str(time.time()), encoding="utf-8")


def appeared(path: Path) -> bool:
    end = time.monotonic() + 30
    while not path.exists():
        if time.monotonic() > end:
            return False
        time.sleep(0.05)
    return True


def press() -> None:
    if os.name == "posix":
        signal.pthread_sigmask(signal.SIG_BLOCK, {signal.SIGINT})
    for count in range(presses):
        if not appeared(marker if count == 0 else folder / "cancelled"):
            return
        if count == 0 and moment == "closing":
            time.sleep(0.5)
        record(f"pressed-{count}")
        if os.name == "posix":
            os.kill(os.getpid(), signal.SIGINT)
        else:
            signal.raise_signal(signal.SIGINT)


async def main() -> None:
    async with McpTools().connect({PluginName("lingering"): server}) as connection:
        threading.Thread(target=press, daemon=True).start()
        if moment == "closing":
            await connection.call("slow", {"seconds": 0.1})
            record("closing")
        else:
            try:
                await connection.call("slow", {"seconds": 30})
            except asyncio.CancelledError:
                record("cancelled")
                raise
    record("closed")


run_interruptibly(main)
"""

_SLEEPING_CHILD = """
import asyncio
import os
import signal
import sys
import threading
import time
from pathlib import Path

from agent_os.channel.cli.interrupt import run_interruptibly

folder = Path(sys.argv[1])


def press() -> None:
    if os.name == "posix":
        signal.pthread_sigmask(signal.SIG_BLOCK, {signal.SIGINT})
    end = time.monotonic() + 30
    while not (folder / "pipe-closed").exists():
        if time.monotonic() > end:
            return
        time.sleep(0.05)
    (folder / "pressed-0").write_text(str(time.time()), encoding="utf-8")
    if os.name == "posix":
        os.kill(os.getpid(), signal.SIGINT)
    else:
        signal.raise_signal(signal.SIGINT)


async def main() -> None:
    threading.Thread(target=press, daemon=True).start()
    await asyncio.sleep(60)


run_interruptibly(main)
"""

_RAISING_CHILD = """
import asyncio
import signal
import sys
from pathlib import Path

from agent_os.channel.cli.interrupt import run_interruptibly

folder = Path(sys.argv[1])


async def main() -> None:
    signal.raise_signal(signal.SIGINT)
    try:
        await asyncio.sleep(60)
    finally:
        (folder / "raised").touch()
        raise RuntimeError("정리가 터졌다")


run_interruptibly(main)
"""

_IGNORING_CHILD = """
import asyncio
import signal

from agent_os.channel.cli.interrupt import run_interruptibly

signal.signal(signal.SIGINT, signal.SIG_IGN)


async def main() -> str:
    signal.raise_signal(signal.SIGINT)
    await asyncio.sleep(0.2)
    return "done"


print(run_interruptibly(main), signal.getsignal(signal.SIGINT) is signal.SIG_IGN)
"""

_BEFORE_SLEEP_CHILD = """
import asyncio
import ctypes
import functools
import os
import select
import selectors
import signal
import sys
import threading
import time
from pathlib import Path

import anyio

from agent_os.channel.cli import interrupt

run, one = getattr(interrupt, sys.argv[1]), signal.Signals[sys.argv[2]]
moment, folder = sys.argv[3], Path(sys.argv[4])
armed = False
waits = 0


def signal_first(number: int, seconds: int) -> object:
    raise_in_c = ctypes.CDLL(None)["raise"]
    raise_in_c.restype = seconds.__add__  # raise 가 돌려준 0 을 seconds 로 바꾼다
    call = staticmethod(functools.partial(raise_in_c, int(number)))
    return type("SignalFirst", (), {"__index__": call})()


class Selector(selectors.DefaultSelector):
    def select(self, timeout: float | None = None) -> list[tuple[selectors.SelectorKey, int]]:
        global armed, waits
        waits += 1
        if not armed or (timeout is not None and timeout < 10):
            return super().select(timeout)
        armed = False
        (folder / "pressed").touch()
        seconds = 60 if timeout is None else int(timeout)
        select.select([self.fileno()], [], [], signal_first(one, seconds))
        return super().select(0)


def check_signal_first() -> None:
    ran = []
    signal.signal(signal.SIGUSR1, lambda *_: ran.append(time.monotonic()))
    start = time.monotonic()
    select.select([], [], [], signal_first(signal.SIGUSR1, 1))
    if len(ran) != 1 or ran[0] - start < 1:
        sys.exit("잠들기 직전에 올린 신호가 기다림을 깨웠다. 이 자식은 그때를 만들지 못한다")


def press_asleep() -> None:
    time.sleep(0.5)
    (folder / "pressed").touch()
    signal.raise_signal(one)


def arm() -> None:
    global armed
    if os.name == "posix":
        armed = True
    else:
        threading.Thread(target=press_asleep, daemon=True).start()


async def running() -> None:
    arm()
    try:
        await asyncio.sleep(60)
    finally:
        with anyio.CancelScope(shield=True):
            before = waits
            await asyncio.sleep(0.5)
            (folder / "waits").write_text(str(waits - before), encoding="utf-8")


async def closing() -> None:
    signal.raise_signal(one)
    try:
        await asyncio.sleep(60)
    finally:
        with anyio.CancelScope(shield=True):
            arm()
            await asyncio.sleep(60)


async def runner_closing() -> None:
    asyncio.get_running_loop().run_in_executor(None, time.sleep, 60)
    signal.raise_signal(one)
    try:
        await asyncio.sleep(60)
    finally:
        arm()


if os.name == "posix":
    check_signal_first()
    selectors.DefaultSelector = Selector
run({"running": running, "closing": closing, "runner_closing": runner_closing}[moment])
"""

_RESTORING_CHILD = """
import asyncio
import signal
import socket
import sys

from agent_os.channel.cli.interrupt import run_stoppable

theirs, ours = socket.socketpair()
ours.setblocking(False)


def wakeup_fd() -> int:
    current = signal.set_wakeup_fd(-1)
    signal.set_wakeup_fd(current)
    return current


class WakesItself(asyncio.SelectorEventLoop):
    def __init__(self) -> None:
        super().__init__()
        self.receiver, self.sender = socket.socketpair()
        self.sender.setblocking(False)
        signal.set_wakeup_fd(self.sender.fileno())

    def add_reader(self, fd, callback, *args):
        raise NotImplementedError

    def close(self) -> None:
        signal.set_wakeup_fd(-1)
        self.receiver.close()
        self.sender.close()
        super().close()


class Policy(asyncio.DefaultEventLoopPolicy):
    def new_event_loop(self) -> asyncio.AbstractEventLoop:
        return WakesItself()


async def main() -> bool:
    loop = asyncio.get_running_loop()
    return not isinstance(loop, WakesItself) or wakeup_fd() == loop.sender.fileno()


if sys.argv[1] == "wakes-itself":
    asyncio.set_event_loop_policy(Policy())
handlers = [signal.getsignal(one) for one in (signal.SIGINT, signal.SIGTERM)]
signal.set_wakeup_fd(ours.fileno())
print(
    run_stoppable(main),
    wakeup_fd() == ours.fileno(),
    [signal.getsignal(one) for one in (signal.SIGINT, signal.SIGTERM)] == handlers,
)
"""


@pytest.fixture
def folder(tmp_path: Path) -> Iterator[Path]:
    """가짜 서버의 하트비트와 자식의 표지가 놓이는 폴더. 끝날 때 멈춤 파일로 남은 서버를 끝낸다."""
    yield tmp_path
    (tmp_path / "stop").touch()


def _멈췄다(path: Path) -> None:
    """15초 안에 하트비트가 1초 동안 자라지 않으면 지난다. 기한까지 거듭 견준다
    (`tests/tools/test_run_checks.py` 의 `_stops_growing`)."""
    끝 = time.monotonic() + 15
    while time.monotonic() < 끝:
        크기 = path.stat().st_size
        time.sleep(1)
        if path.stat().st_size == 크기:
            return
    pytest.fail(f"중단한 뒤에도 15초 동안 {path.name} 하트비트가 자란다")


def _기다린다(child: subprocess.Popen[bytes]) -> bool:
    """자식이 상한 안에 끝났는가. 넘으면 `Popen` 핸들로 끄고 거둔다. 실패는 부른 쪽이 예외 처리
    밖에서 낸다. 안에서 내면 시간 초과의 추적이 실패에 이어 붙는다."""
    try:
        child.wait(timeout=ENDED_WITHIN_SECONDS)
    except subprocess.TimeoutExpired:
        child.kill()
        child.wait()
        return False
    return True


def _시각(path: Path) -> float | None:
    return float(path.read_text(encoding="utf-8")) if path.exists() else None


@dataclass(frozen=True)
class _끝:
    code: int
    stderr: str
    called: bool
    pressed: list[float]
    cancelled: float | None
    closing: float | None
    ended: float
    order: list[str]

    def 앞선다(self, first: str, second: str) -> bool:
        """둘 다 순서 파일에 있고 `first`가 `second`보다 앞이다. 시계 값으로 견주지 않는다. 시계의
        한 눈금보다 짧은 간격이면 두 값이 같아 앞뒤를 가르지 못한다(대기열 531)."""
        return (
            first in self.order
            and second in self.order
            and (self.order.index(first) < self.order.index(second))
        )


def _누른다(folder: Path, moment: str, presses: int) -> _끝:
    """MCP 사례의 자식이 `moment`(도구 호출 도중 `calling`, 닫는 도중 `closing`)에 SIGINT 를
    `presses` 번 올린다."""
    command = [sys.executable, "-c", _MCP_CHILD, str(LINGERING), str(folder), moment, str(presses)]
    with (folder / "stderr.txt").open("w", encoding="utf-8") as stderr:
        child = subprocess.Popen(command, stdout=subprocess.DEVNULL, stderr=stderr)
        ended_in_time = _기다린다(child)
    if not ended_in_time:
        pytest.fail(f"Ctrl+C 를 누른 자식이 {ENDED_WITHIN_SECONDS}초 안에 끝나지 않았다")
    ended = time.time()
    pressed = [_시각(folder / f"pressed-{count}") for count in range(presses)]
    order_file = folder / "order.txt"
    order = order_file.read_text(encoding="utf-8").split() if order_file.exists() else []
    return _끝(
        code=child.returncode,
        stderr=(folder / "stderr.txt").read_text(encoding="utf-8", errors="replace"),
        called=(folder / "slow").exists(),
        pressed=[at for at in pressed if at is not None],
        cancelled=_시각(folder / "cancelled"),
        closing=_시각(folder / "closing"),
        ended=ended,
        order=order,
    )


def test_도구_호출_도중에_한_번_누르면_서버를_닫고_중단으로_끝난다(folder: Path) -> None:
    끝 = _누른다(folder, "calling", presses=1)

    assert 끝.called, "서버가 도구 호출을 받지 않았다"
    assert len(끝.pressed) == 1
    assert 끝.cancelled is not None, "첫째가 도구 호출을 취소하지 않았다"
    assert 끝.앞선다("pressed-0", "cancelled"), 끝.order
    assert 끝.code == DIED_INTERRUPTED
    # 둘째의 한 줄이 첫째의 한 줄로 시작하므로 둘째의 것이 아님도 본다.
    assert INTERRUPTED in 끝.stderr
    assert FORCED not in 끝.stderr
    assert "Traceback" not in 끝.stderr
    _멈췄다(folder / "stay.hb")


def test_닫는_도중에_한_번_더_누르면_닫기를_기다리지_않고_끝난다(folder: Path) -> None:
    끝 = _누른다(folder, "calling", presses=2)

    assert 끝.called, "서버가 도구 호출을 받지 않았다"
    assert len(끝.pressed) == 2
    assert 끝.cancelled is not None, "첫째가 도구 호출을 취소하지 않았다"
    assert 끝.앞선다("cancelled", "pressed-1"), f"둘째가 닫는 도중에 오지 않았다: {끝.order}"
    assert 끝.code == DIED_INTERRUPTED
    assert FORCED in 끝.stderr
    assert 끝.ended - 끝.pressed[1] < FORCED_WITHIN_SECONDS


def test_서버를_닫기_시작한_뒤에_한_번_누르면_닫기를_마치고_중단으로_끝난다(folder: Path) -> None:
    """답을 받은 뒤 core 가 도구 연결을 닫는 동안이나 실행 타임아웃 뒤의 닫기에서 누른 것과 같다.
    누름이 닫기 끝보다 늦으면 재려는 상황이 아니다. 닫기 끝이 없으면(취소가 닫기 끝의 기록 앞에서
    빠져나갔다) 앞으로 센다."""
    끝 = _누른다(folder, "closing", presses=1)

    assert 끝.closing is not None, "자식이 연결을 나서지 않았다"
    assert len(끝.pressed) == 1
    assert 끝.앞선다("closing", "pressed-0"), 끝.order
    assert "closed" not in 끝.order or 끝.앞선다("pressed-0", "closed"), (
        f"누르기 전에 닫기가 끝났다: {끝.order}"
    )
    assert 끝.code == DIED_INTERRUPTED
    assert INTERRUPTED in 끝.stderr
    assert FORCED not in 끝.stderr
    assert 끝.ended - 끝.pressed[0] < CLOSED_WITHIN_SECONDS
    _멈췄다(folder / "stay.hb")


def test_표준_에러를_읽는_쪽이_떠나도_중단의_꼴로_끝난다(folder: Path) -> None:
    """`agent-os run … 2>&1 | head` 처럼 읽는 쪽이 먼저 떠나 한 줄을 쓰지 못한 경우다."""
    command = [sys.executable, "-c", _SLEEPING_CHILD, str(folder)]
    child = subprocess.Popen(command, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    if child.stderr is not None:
        child.stderr.close()
    (folder / "pipe-closed").touch()
    if not _기다린다(child):
        pytest.fail(f"자식이 {ENDED_WITHIN_SECONDS}초 안에 끝나지 않았다")

    assert (folder / "pressed-0").exists(), "파이프를 닫은 뒤에 누르지 않았다"
    assert child.returncode == DIED_INTERRUPTED


def test_누른_뒤_실행이_취소가_아닌_예외로_끝나도_중단의_꼴로_끝난다(folder: Path) -> None:
    """첫째의 취소를 받은 정리가 다른 예외를 내 범위가 그 취소를 삼키지 못한 경우다. 누른 사람이
    바란 것은 중단이라 그 예외의 추적 대신 첫째의 한 줄로 끝난다."""
    command = [sys.executable, "-c", _RAISING_CHILD, str(folder)]
    with (folder / "stderr.txt").open("w", encoding="utf-8") as stderr:
        child = subprocess.Popen(command, stdout=subprocess.DEVNULL, stderr=stderr)
        ended_in_time = _기다린다(child)
    if not ended_in_time:
        pytest.fail(f"자식이 {ENDED_WITHIN_SECONDS}초 안에 끝나지 않았다")
    written = (folder / "stderr.txt").read_text(encoding="utf-8", errors="replace")

    assert (folder / "raised").exists(), "취소를 받은 정리가 예외를 내지 않았다"
    assert child.returncode == DIED_INTERRUPTED
    assert INTERRUPTED in written
    assert FORCED not in written
    assert "Traceback" not in written


def test_SIGINT를_무시한_채_시작하면_그_무시를_지킨다() -> None:
    """셸이 작업 제어 없이 띄운 백그라운드 작업(`agent-os run … &`)은 SIGINT 를 무시한 채 시작해,
    같은 터미널의 Ctrl+C 가 그 실행을 끊지 않는다. `asyncio.run` 의 러너처럼 그 무시를 덮어쓰지
    않는다."""
    command = [sys.executable, "-c", _IGNORING_CHILD]
    ended = subprocess.run(command, capture_output=True, timeout=ENDED_WITHIN_SECONDS, check=False)

    assert ended.returncode == 0, ended.stderr.decode(errors="replace")
    assert ended.stdout.split() == [b"done", b"True"]


def _잠들기_직전에_올린다(folder: Path, run: str, one: str, moment: str) -> str:
    """자식이 `moment`(실행 도중 `running`, 첫째 뒤의 정리 도중 `closing`, 주 코루틴이 끝난 뒤
    러너가 닫는 도중 `runner_closing`)에 루프가 잠들기 직전에 신호를 올린다. 자식이 중단의 꼴로
    끝났는지까지 보고 표준 에러를 돌려준다. 자식은 신호가 아니면 60초를 기다리므로, 상한 안에 끝난
    것이 그 신호로 끝난 것이다."""
    command = [sys.executable, "-c", _BEFORE_SLEEP_CHILD, run, one, moment, str(folder)]
    with (folder / "stderr.txt").open("w", encoding="utf-8") as stderr:
        child = subprocess.Popen(command, stdout=subprocess.DEVNULL, stderr=stderr)
        ended_in_time = _기다린다(child)
    written = (folder / "stderr.txt").read_text(encoding="utf-8", errors="replace")
    assert (folder / "pressed").exists(), f"잠들기 직전에 신호를 올리지 못했다: {written}"
    if not ended_in_time:
        pytest.fail(f"잠들기 직전에 신호를 받은 자식이 {ENDED_WITHIN_SECONDS}초 안에 끝나지 않았다")
    assert child.returncode == DIED_INTERRUPTED, written
    assert "Traceback" not in written
    return written


@pytest.mark.parametrize(
    ("run", "one"), [("run_interruptibly", "SIGINT"), ("run_stoppable", "SIGTERM")]
)
def test_루프가_잠들기_직전에_온_신호_하나로_정리를_마치고_끝난다(
    folder: Path, run: str, one: str
) -> None:
    """CLI 의 Ctrl+C 와 worker 를 멈추는 신호다. 정리하는 0.5초 동안 루프가 잠든 횟수도 본다. 깨움
    소켓에 온 바이트를 읽지 않으면 루프가 잠들지 못하고 그동안 내내 헛돈다. 윈도우의 루프는 세는
    선택자를 쓰지 않아 그 횟수가 늘 0이다."""
    written = _잠들기_직전에_올린다(folder, run, one, "running")

    assert INTERRUPTED in written
    assert FORCED not in written
    waits = int((folder / "waits").read_text(encoding="utf-8"))
    assert waits < 20, f"정리하는 동안 루프가 헛돌았다({waits}번)"


@pytest.mark.parametrize("moment", ["closing", "runner_closing"])
def test_루프가_잠들기_직전에_온_둘째는_닫기를_기다리지_않고_끝낸다(
    folder: Path, moment: str
) -> None:
    """실행의 정리가 기다리는 동안과, 주 코루틴이 끝난 뒤 러너가 기본 실행기의 스레드를 기다리는
    동안이다. 어느 쪽이든 닫기는 60초가 걸린다."""
    written = _잠들기_직전에_올린다(folder, "run_interruptibly", "SIGINT", moment)

    assert FORCED in written


@pytest.mark.parametrize("loop", ["default", "wakes-itself"])
def test_끝나면_이전_처리기와_깨움_서술자를_되돌리고_루프가_단_것은_바꾸지_않는다(
    loop: str,
) -> None:
    """`wakes-itself` 는 윈도우의 Proactor 처럼 만들 때 깨움 서술자를 달고 닫을 때 떼며
    `add_reader` 를 받지 않는 루프다."""
    command = [sys.executable, "-c", _RESTORING_CHILD, loop]
    ended = subprocess.run(command, capture_output=True, timeout=ENDED_WITHIN_SECONDS, check=False)

    assert ended.returncode == 0, ended.stderr.decode(errors="replace")
    kept, restored, handlers = ended.stdout.split()
    assert kept == b"True", "루프가 스스로 단 깨움 서술자를 실행 도중에 바꿨다"
    assert restored == b"True", "이전 깨움 서술자를 되돌리지 않았다"
    assert handlers == b"True", "이전 처리기를 되돌리지 않았다"
