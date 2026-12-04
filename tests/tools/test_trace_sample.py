"""tools/trace_sample.py 의 시험. 옛 트레이스 견본을 뽑고 더하는 도구다.

이미지에서 뽑는 길은 `docker` 를 부르는 러너를 가짜로 바꿔 명령의 꼴과 실패를 본다. 실제 이미지로
뽑는 것은 이 티켓이 한 번 손으로 했고 일지에 적었다. 지금 코드에서 뽑는 길은 실제 `agent-os run` 을
자식 프로세스로 띄운다.
"""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

import pytest
from tools.trace_sample import (
    SampleError,
    TraceShape,
    add_sample,
    extract_current,
    extract_from_image,
    main,
    newest_sample,
    shape_difference,
    shape_of,
    version_key,
    version_of_image,
)

HEADER = '{"schema_version":"3","run_id":"11111111111111111111111111111111"}'
STARTED = (
    '{"type":"run_started","run_id":"11111111111111111111111111111111","ts":"2026-12-05T00:00:00Z",'
    '"agent":"echo","request":"x","principal":"u"}'
)
FINISHED = (
    '{"type":"run_finished","run_id":"11111111111111111111111111111111",'
    '"ts":"2026-12-05T00:00:01Z","output":"chars:1"}'
)
TRACE = "\n".join([HEADER, STARTED, FINISHED, ""]).encode()


def test_판_번호는_후보_판이_정식_판보다_앞서고_숫자로_견준다() -> None:
    ordered = ["0.1.0-rc.2", "0.1.0-rc.10", "0.1.0", "0.1.1-rc.1", "0.2.0"]
    keys = [version_key(version) for version in ordered]
    assert keys == sorted(keys)
    assert version_key("0.1.0-rc.9") < version_key("0.1.0-rc.10")


@pytest.mark.parametrize(
    "name",
    ["rc.6", "0.1.0-rc", "v0.1.0-rc.6", "0.1.0-beta.1", "", "0.1.0.1", "٠.١.٠"],
)
def test_판_번호의_꼴이_아니면_거부한다(name: str) -> None:
    with pytest.raises(SampleError, match="판 번호의 꼴이 아니다"):
        version_key(name)


def test_이미지_참조의_태그가_판_번호다() -> None:
    assert version_of_image("njh6803/agent-os-runtime:0.1.0-rc.6") == "0.1.0-rc.6"
    assert version_of_image("registry.example:5000/agent-os-runtime:0.1.0") == "0.1.0"


@pytest.mark.parametrize(
    "image",
    [
        "njh6803/agent-os-runtime",
        "registry.example:5000/agent-os-runtime",
        "x@sha256:" + "a" * 64,
        ":0.1.0",
    ],
)
def test_판_번호_태그가_없는_이미지_참조는_거부한다(image: str) -> None:
    with pytest.raises(SampleError, match="판 번호 태그가 없다"):
        version_of_image(image)


def test_태그가_판_번호의_꼴이_아닌_이미지_참조는_거부한다() -> None:
    with pytest.raises(SampleError, match="판 번호의 꼴이 아니다"):
        version_of_image("x:latest")


def test_모양은_형식_번호와_이벤트_종류마다의_키_집합이다() -> None:
    shape = shape_of(TRACE)
    assert shape.schema_version == "3"
    assert dict(shape.kinds) == {
        "run_started": ("agent", "principal", "request", "run_id", "ts", "type"),
        "run_finished": ("output", "run_id", "ts", "type"),
    }


def test_같은_종류가_여러_줄이면_키의_합집합이다() -> None:
    longer = TRACE + b'{"type":"run_finished","run_id":"x","ts":"t","output":"o","extra":1}\n'
    assert dict(shape_of(longer).kinds)["run_finished"] == (
        "extra",
        "output",
        "run_id",
        "ts",
        "type",
    )


def test_머리가_JSON_객체가_아니면_거부한다() -> None:
    with pytest.raises(SampleError, match="JSON 객체가 아닌 줄"):
        shape_of(b"not json\n")


def test_모양이_같으면_차이가_없다() -> None:
    assert shape_difference(shape_of(TRACE), shape_of(TRACE)) == []


def test_차이는_형식_번호와_더해진_키와_빠진_키와_새_종류를_말한다() -> None:
    old = shape_of(TRACE)
    new = TraceShape(
        schema_version="4",
        kinds=(
            ("run_started", ("agent", "principal", "request", "run_id", "ts", "type", "wider")),
            ("run_finished", ("run_id", "ts", "type")),
            ("run_paused", ("run_id", "type")),
        ),
    )
    text = "\n".join(shape_difference(old, new))
    assert "형식 번호" in text
    assert "wider" in text
    assert "output" in text
    assert "run_paused" in text


def test_가장_새_견본은_판_번호로_고르고_파일이_이름_순서대로가_아니어도_된다(
    tmp_path: Path,
) -> None:
    for name in ["0.1.0-rc.10", "0.1.0-rc.2", "0.1.0-rc.9"]:
        (tmp_path / f"{name}.jsonl").write_bytes(TRACE)
    newest = newest_sample(tmp_path)
    assert newest is not None
    assert newest.name == "0.1.0-rc.10.jsonl"


def test_견본이_없으면_가장_새_견본도_없다(tmp_path: Path) -> None:
    assert newest_sample(tmp_path) is None
    assert newest_sample(tmp_path / "없다") is None


def test_견본을_더하면_판_번호_이름의_파일이_생긴다(tmp_path: Path) -> None:
    path = add_sample(tmp_path / "samples", "0.1.0-rc.1", TRACE)
    assert path == tmp_path / "samples" / "0.1.0-rc.1.jsonl"
    assert path.read_bytes() == TRACE


def test_이미_있는_이름은_덮어쓰지_않는다(tmp_path: Path) -> None:
    (tmp_path / "0.1.0-rc.1.jsonl").write_bytes(b"old\n")
    with pytest.raises(SampleError, match="이미"):
        add_sample(tmp_path, "0.1.0-rc.1", TRACE)
    assert (tmp_path / "0.1.0-rc.1.jsonl").read_bytes() == b"old\n"


def test_견본이_알아볼_수_없는_트레이스면_더하지_않는다(tmp_path: Path) -> None:
    with pytest.raises(SampleError, match="트레이스가 비었다"):
        add_sample(tmp_path, "0.1.0-rc.1", b"")
    assert list(tmp_path.iterdir()) == []


def test_머리뿐이고_이벤트가_없는_트레이스는_견본으로_더하지_않는다(tmp_path: Path) -> None:
    with pytest.raises(SampleError, match="이벤트가 없는 트레이스"):
        add_sample(tmp_path, "0.1.0-rc.1", b'{"schema_version":"3"}\n')
    assert list(tmp_path.iterdir()) == []


class Runner:
    """docker 호출을 기록하고 정해 둔 결과를 돌려준다."""

    def __init__(self, result: subprocess.CompletedProcess[bytes]) -> None:
        self.result = result
        self.commands: list[list[str]] = []

    def __call__(self, command: list[str], timeout: float) -> subprocess.CompletedProcess[bytes]:
        self.commands.append(command)
        assert timeout > 0
        return self.result


def _done(stdout: bytes, code: int = 0, stderr: bytes = b"") -> subprocess.CompletedProcess[bytes]:
    return subprocess.CompletedProcess(args=[], returncode=code, stdout=stdout, stderr=stderr)


def test_이미지에서_뽑을_때_모델_키_없이_이미지_안에서_echo_를_돌리는_명령을_친다() -> None:
    runner = Runner(_done(TRACE))
    trace = extract_from_image("njh6803/agent-os-runtime:0.1.0-rc.6", runner)
    assert trace == TRACE
    (command,) = runner.commands
    assert command[:3] == ["docker", "run", "--rm"]
    assert "njh6803/agent-os-runtime:0.1.0-rc.6" in command
    text = " ".join(command)
    assert "AGENT_OS_MODEL=" in text
    assert "agent-os run" in text
    assert "--plugins-root /tmp/p" in text
    assert "ANTHROPIC" not in text


def test_이미지의_실행이_실패하면_표준_오류를_담아_알린다() -> None:
    runner = Runner(_done(b"", code=3, stderr="이미지를 받지 못했다".encode()))
    with pytest.raises(SampleError, match="이미지를 받지 못했다"):
        extract_from_image("x:0.1.0-rc.1", runner)


def test_이미지가_트레이스를_내지_않으면_거부한다() -> None:
    with pytest.raises(SampleError, match="트레이스를 내지 않았다"):
        extract_from_image("x:0.1.0-rc.1", Runner(_done(b"")))


def test_지금_코드로_echo_실행을_하면_머리와_두_이벤트의_트레이스가_나온다() -> None:
    trace = extract_current()
    lines = trace.decode("utf-8").splitlines()
    assert len(lines) == 3
    assert json.loads(lines[0])["schema_version"] == "3"
    shape = shape_of(trace)
    assert [kind for kind, _ in shape.kinds] == ["run_started", "run_finished"]


def test_지금_코드의_견본에는_이_PC의_사용자_이름이_아니라_컨테이너의_사용자_이름이_든다() -> None:
    started = json.loads(extract_current().decode("utf-8").splitlines()[1])
    assert started["principal"] == "agentos"


def test_지금_코드에서_뽑는_하위_명령은_이름을_받아_견본을_더한다(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    (tmp_path / "0.1.0-rc.1.jsonl").write_bytes(TRACE)
    commands: list[list[str]] = []

    def run_echo(command: list[str], timeout: float) -> subprocess.CompletedProcess[bytes]:
        # 실제 실행은 위 시험이 한 번 본다. 여기서는 `--traces` 폴더에 파일 하나를 쓴 것으로 친다.
        commands.append(command)
        traces = Path(command[command.index("--traces") + 1])
        traces.mkdir(parents=True)
        (traces / "11111111111111111111111111111111.jsonl").write_bytes(TRACE)
        return _done(b"")

    assert main(["current", "0.1.0-rc.2"], samples=tmp_path, runner=run_echo) == 0
    assert (tmp_path / "0.1.0-rc.2.jsonl").read_bytes() == TRACE
    assert "0.1.0-rc.2.jsonl" in capsys.readouterr().out
    (command,) = commands
    assert command[command.index("--model") + 1] == "claude-opus-5"


def test_가장_새_견본보다_앞서거나_같은_이름으로는_지금_코드의_견본을_더하지_않는다(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    (tmp_path / "0.1.0-rc.6.jsonl").write_bytes(TRACE)
    refuse = Runner(_done(b""))
    assert main(["current", "0.1.0-rc.5"], samples=tmp_path, runner=refuse) == 1
    assert main(["current", "0.1.0-rc.6"], samples=tmp_path, runner=refuse) == 1
    assert refuse.commands == []
    assert sorted(path.name for path in tmp_path.iterdir()) == ["0.1.0-rc.6.jsonl"]
    assert "가장 새" in capsys.readouterr().err


def test_이미지_하위_명령은_러너가_낸_트레이스를_이미지_태그_이름으로_더한다(
    tmp_path: Path,
) -> None:
    runner = Runner(_done(TRACE))
    code = main(["image", "njh6803/agent-os-runtime:0.1.0-rc.1"], samples=tmp_path, runner=runner)
    assert code == 0
    assert (tmp_path / "0.1.0-rc.1.jsonl").read_bytes() == TRACE


def test_이미_있는_이름의_이미지는_받기_전에_거부한다(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    (tmp_path / "0.1.0-rc.1.jsonl").write_bytes(b"old\n")
    runner = Runner(_done(TRACE))
    assert main(["image", "x/y:0.1.0-rc.1"], samples=tmp_path, runner=runner) == 1
    assert runner.commands == []
    assert "이미 있는 견본이다" in capsys.readouterr().err
    assert (tmp_path / "0.1.0-rc.1.jsonl").read_bytes() == b"old\n"


def test_알아볼_수_없는_인자는_사용법을_내고_종료_코드_2다(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    for args in ([], ["image"], ["current"], ["nope", "x"]):
        assert main(args, samples=tmp_path) == 2
        assert "쓰는 법" in capsys.readouterr().err
