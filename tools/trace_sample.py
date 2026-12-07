"""옛 트레이스 견본을 뽑고 저장소에 더하는 도구(ADR 0068 결정 "옛 트레이스의 견본").

견본은 `tests/adapters/trace_samples/<판 번호>.jsonl` 이고, `tests/adapters/test_trace_samples.py`
가 커밋마다 지금 코드로 그 모두를 읽는다. 판을 올린 운영자의 옛 실행이 새 판의 관리 화면에서 그대로
열리는 것을 이 견본이 지킨다. 옛 견본은 지우지 않고, 이미 있는 이름은 덮어쓰지 않는다.

쓰는 법(저장소 루트에서):

    uv run python tools/trace_sample.py image <이미지 참조>
    uv run python tools/trace_sample.py current <판 번호>

- `image` 는 낸 판의 이미지에서 뽑는다. 참조의 태그가 판 번호이고 그 이름으로 견본을 더한다
  (예: `njh6803/agent-os-runtime:0.1.0-rc.6` 은 `0.1.0-rc.6.jsonl`). 이미지가 없으면 docker 가
  받는다. 이미지 안에서 이미지의 플러그인 폴더를 임시 폴더로 복사하고 echo 에이전트를 더한 뒤
  `agent-os run --plugins-root <임시> --traces <임시> echo <글>` 을 친다. echo 는 모델을 부르지 않아
  API 키 없이 끝난다. 모델 플러그인은 이름으로만 고르므로 `AGENT_OS_MODEL` 은 이미지의 플러그인
  이름이면 된다.
- `current` 는 지금 저장소의 코드로 같은 실행을 하고 받은 판 번호를 이름으로 견본을 더한다.
  트레이스의 꼴을 바꾸는 변경이 이 시험의 "새 견본을 더하라" 는 실패를 만나면 이 명령을 친다. 이름은
  가장 새 견본보다 새 판이다.

못 보는 것: 견본은 `run_started` 와 `run_finished` 둘뿐이다. 도구 호출, 실패, 승인, 이어 가기의 옛
모양은 이 길로 얻지 못한다(모델이나 MCP 서버가 든다). 그 모양은 `tests/adapters/test_jsonl.py` 의 옛
형식 시험이 지킨다. 견본은 `serve` 가 아니라 `agent-os run` 이 쓴 것이다(명세
`.scratch/ops-backup-upgrade/spec.md`).
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
import tempfile
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from pathlib import Path

from pydantic import TypeAdapter, ValidationError

REPO = Path(__file__).resolve().parent.parent
SAMPLES_DIR = REPO / "tests" / "adapters" / "trace_samples"

# 모델을 부르지 않으므로 이름만 있으면 된다. 낸 판 여섯의 이미지에도 지금 저장소에도 이 플러그인이
# 있다.
MODEL = "claude-opus-5"
REQUEST = "trace-sample"
# 트레이스의 `principal` 은 실행한 사용자 이름(`getpass.getuser()`)이다. 낸 판의 이미지에서 뽑은
# 견본은 컨테이너의 사용자 `agentos` 이므로, 지금 코드의 견본도 이 PC의 사용자 이름이 저장소에
# 커밋되지 않게 같은 이름으로 맞춘다.
PRINCIPAL = "agentos"
# e2e 의 writeEchoAgent(`web/packages/e2e-stack/src/plugins.ts`)와 같은 글이다.
ECHO_MANIFEST = """schema_version = "1"
kind = "agent"
name = "echo"
version = "0.1.0"
entrypoint = "agent:Agent"
"""
ECHO_AGENT = """from collections.abc import AsyncIterator

from agent_os.sdk import AgentContext, Event, RunFinished


class Agent:
    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output=f"chars:{len(request)}")
"""

# 이미지를 받는 시간까지 든다.
IMAGE_TIMEOUT = 900.0
# 첫 실행은 파이썬이 캐시를 만드느라 140초쯤 걸렸다. 멈춘 실행만 끊는 상한이라 넉넉히 둔다.
CURRENT_TIMEOUT = 600.0

# `\d` 가 유니코드 숫자를 받지 않게 ASCII 로 좁힌다.
_VERSION = re.compile(r"(\d+)\.(\d+)\.(\d+)(?:-rc\.(\d+))?", re.ASCII)
_LINE = TypeAdapter(dict[str, object])

Runner = Callable[[list[str], float], "subprocess.CompletedProcess[bytes]"]


class SampleError(Exception):
    """견본을 뽑거나 더할 수 없다. 문구는 사람에게 그대로 보인다."""


def version_key(version: str) -> tuple[int, int, int, int, int]:
    """판 번호의 순서. 같은 번호에서 후보 판(`-rc.N`)이 정식 판보다 앞선다."""
    found = _VERSION.fullmatch(version)
    if found is None:
        raise SampleError(f"판 번호의 꼴이 아니다: {version!r} (예: 0.1.0-rc.6, 0.1.0)")
    major, minor, patch, candidate = found.groups()
    if candidate is None:
        return (int(major), int(minor), int(patch), 1, 0)
    return (int(major), int(minor), int(patch), 0, int(candidate))


def version_of_image(image: str) -> str:
    """이미지 참조의 태그. 태그가 판 번호가 아니면 거부한다."""
    name, separator, tag = image.rpartition(":")
    # 레지스트리의 포트(`host:5000/name`)는 태그가 아니다.
    if name == "" or separator == "" or "/" in tag or "@" in image:
        raise SampleError(f"이미지 참조에 판 번호 태그가 없다: {image!r}")
    version_key(tag)
    return tag


@dataclass(frozen=True)
class TraceShape:
    """트레이스의 꼴. 머리의 형식 번호와 이벤트 종류마다의 키 집합이다."""

    schema_version: str
    kinds: tuple[tuple[str, tuple[str, ...]], ...]


def _object(line: bytes) -> dict[str, object]:
    try:
        return _LINE.validate_json(line)
    except ValidationError as error:
        raise SampleError(f"JSON 객체가 아닌 줄이 있다: {error.error_count()}건") from None


def shape_of(trace: bytes) -> TraceShape:
    lines = [line for line in trace.split(b"\n") if line.strip()]
    if not lines:
        raise SampleError("트레이스가 비었다")
    header = _object(lines[0])
    schema = header.get("schema_version")
    if not isinstance(schema, str):
        raise SampleError("머리에 형식 번호(schema_version)가 없다")
    keys: dict[str, set[str]] = {}
    for line in lines[1:]:
        fields = _object(line)
        kind = fields.get("type")
        if not isinstance(kind, str):
            raise SampleError("이벤트 줄에 종류(type)가 없다")
        keys.setdefault(kind, set()).update(fields)
    return TraceShape(schema, tuple((kind, tuple(sorted(found))) for kind, found in keys.items()))


def shape_difference(old: TraceShape, new: TraceShape) -> list[str]:
    """`old` 에서 `new` 로 무엇이 달라졌는지 한 줄씩. 같으면 빈 목록이다."""
    problems: list[str] = []
    if old.schema_version != new.schema_version:
        problems.append(
            f"형식 번호가 {old.schema_version!r} 에서 {new.schema_version!r} 로 달라졌다"
        )
    before, after = dict(old.kinds), dict(new.kinds)
    for kind in sorted(before.keys() | after.keys()):
        if kind not in after:
            problems.append(f"이벤트 종류 {kind} 가 없어졌다")
        elif kind not in before:
            problems.append(f"이벤트 종류 {kind} 가 새로 생겼다")
        else:
            added = sorted(set(after[kind]) - set(before[kind]))
            removed = sorted(set(before[kind]) - set(after[kind]))
            if added:
                problems.append(f"{kind} 에 키가 더해졌다: {', '.join(added)}")
            if removed:
                problems.append(f"{kind} 에서 키가 빠졌다: {', '.join(removed)}")
    return problems


def sample_names(directory: Path) -> list[str]:
    """견본의 판 번호를 옛 판부터. 판 번호의 꼴이 아닌 이름의 파일은 거부한다."""
    if not directory.is_dir():
        return []
    names = [path.stem for path in directory.glob("*.jsonl")]
    return sorted(names, key=version_key)


def newest_sample(directory: Path) -> Path | None:
    names = sample_names(directory)
    return directory / f"{names[-1]}.jsonl" if names else None


def require_free(directory: Path, name: str) -> Path:
    """견본 `name` 의 파일 경로. 이미 있는 이름이면 거부한다(옛 견본은 지우지 않는다)."""
    version_key(name)
    path = directory / f"{name}.jsonl"
    if path.exists():
        raise SampleError(f"이미 있는 견본이다. 덮어쓰지 않는다: {path}")
    return path


def add_sample(directory: Path, name: str, trace: bytes) -> Path:
    """견본 하나를 더한다. 이미 있는 이름은 덮어쓰지 않고 이벤트가 없는 트레이스는 거부한다."""
    path = require_free(directory, name)
    if not shape_of(trace).kinds:
        raise SampleError("이벤트가 없는 트레이스는 견본이 아니다")
    directory.mkdir(parents=True, exist_ok=True)
    path.write_bytes(trace)
    return path


def run_process(command: list[str], timeout: float) -> subprocess.CompletedProcess[bytes]:
    try:
        return subprocess.run(command, capture_output=True, timeout=timeout, check=False)
    except FileNotFoundError:
        raise SampleError(f"{command[0]} 를 찾지 못했다") from None
    except subprocess.TimeoutExpired:
        raise SampleError(
            f"{timeout:.0f}초 안에 끝나지 않았다: {command[0]} {command[1]}"
        ) from None


def _failure(what: str, result: subprocess.CompletedProcess[bytes]) -> SampleError:
    tail = result.stderr.decode("utf-8", errors="replace").strip()[-1500:]
    return SampleError(f"{what} (종료 코드 {result.returncode})\n{tail}")


_IN_IMAGE = (
    "set -e; mkdir -p /tmp/t /tmp/p/agents/echo; cp -r /app/plugins/. /tmp/p/; "
    'printf %s "$ECHO_MANIFEST" > /tmp/p/agents/echo/plugin.toml; '
    'printf %s "$ECHO_AGENT" > /tmp/p/agents/echo/agent.py; '
    'agent-os run --plugins-root /tmp/p --traces /tmp/t echo "$REQUEST" >/dev/null; '
    "cat /tmp/t/*.jsonl"
)


def extract_from_image(image: str, runner: Runner = run_process) -> bytes:
    command = [
        "docker",
        "run",
        "--rm",
        "-e",
        f"AGENT_OS_MODEL={MODEL}",
        "-e",
        f"ECHO_MANIFEST={ECHO_MANIFEST}",
        "-e",
        f"ECHO_AGENT={ECHO_AGENT}",
        "-e",
        f"REQUEST={REQUEST}",
        "--entrypoint",
        "sh",
        image,
        "-c",
        _IN_IMAGE,
    ]
    result = runner(command, IMAGE_TIMEOUT)
    if result.returncode != 0:
        raise _failure(f"{image} 에서 트레이스를 뽑지 못했다", result)
    if not result.stdout.strip():
        raise SampleError(f"{image} 가 트레이스를 내지 않았다")
    return result.stdout


def extract_current(runner: Runner = run_process) -> bytes:
    """지금 저장소의 코드로 echo 실행 하나를 하고 그 트레이스 파일의 바이트를 돌려준다."""
    with tempfile.TemporaryDirectory(prefix="trace-sample-") as work:
        plugins, traces = Path(work) / "plugins", Path(work) / "traces"
        shutil.copytree(REPO / "plugins", plugins, ignore=shutil.ignore_patterns("__pycache__"))
        (plugins / "agents" / "echo").mkdir(parents=True)
        (plugins / "agents" / "echo" / "plugin.toml").write_text(ECHO_MANIFEST, encoding="utf-8")
        (plugins / "agents" / "echo" / "agent.py").write_text(ECHO_AGENT, encoding="utf-8")
        command = [
            sys.executable,
            "-c",
            "import os, sys; "
            f"os.environ['LOGNAME'] = {PRINCIPAL!r}; "
            "from agent_os.main import main; raise SystemExit(main(sys.argv[1:]))",
            "run",
            "--plugins-root",
            str(plugins),
            "--traces",
            str(traces),
            "--model",
            MODEL,
            "echo",
            REQUEST,
        ]
        result = runner(command, CURRENT_TIMEOUT)
        if result.returncode != 0:
            raise _failure("지금 코드의 echo 실행이 실패했다", result)
        files = sorted(traces.glob("*.jsonl"))
        if len(files) != 1:
            raise SampleError(f"트레이스 파일이 하나여야 한다: {len(files)}개")
        return files[0].read_bytes()


USAGE = (
    "쓰는 법: uv run python tools/trace_sample.py image <이미지 참조>\n"
    "         uv run python tools/trace_sample.py current <판 번호>"
)


def _name_of(command: str, target: str, samples: Path) -> str:
    """견본의 이름. 뽑기 전에 가려 이미지를 받는 시간과 실행을 헛되이 쓰지 않는다."""
    if command == "image":
        name = version_of_image(target)
    else:
        name = target
        version_key(name)
        newest = newest_sample(samples)
        if newest is not None and version_key(name) <= version_key(newest.stem):
            raise SampleError(
                f"지금 코드의 견본은 가장 새 견본({newest.stem})보다 새 판의 이름이어야 한다: "
                f"{name}"
            )
    require_free(samples, name)
    return name


def main(
    argv: Sequence[str],
    *,
    samples: Path = SAMPLES_DIR,
    runner: Runner = run_process,
) -> int:
    args = list(argv)
    if len(args) != 2 or args[0] not in ("image", "current"):
        sys.stderr.write(USAGE + "\n")
        return 2
    command, target = args
    try:
        name = _name_of(command, target, samples)
        trace = (
            extract_from_image(target, runner) if command == "image" else extract_current(runner)
        )
        path = add_sample(samples, name, trace)
    except SampleError as error:
        sys.stderr.write(f"{error}\n")
        return 1
    sys.stdout.write(f"견본을 더했다: {path}\n")
    return 0


if __name__ == "__main__":
    # 윈도 콘솔의 cp949 가 한글을 깨지 않게 한다.
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if callable(reconfigure):
            reconfigure(encoding="utf-8")
    os.environ.setdefault("PYTHONUTF8", "1")
    raise SystemExit(main(sys.argv[1:]))
