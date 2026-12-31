"""`tools/llm_local.py`의 시험(이름, 예상 비용, 걸음 1~5, 한 바퀴). 클라우드 없이 돈다. 가짜 세계는
`tests/tools/llm_local_world.py`."""

from __future__ import annotations

import signal
from collections.abc import Generator, Mapping, Sequence
from pathlib import Path

import pytest
from tests.tools.llm_local_world import (
    ACCOUNT_KEY,
    KEY_ENV,
    URL_1,
    URL_2,
    World,
    launch_calls,
    leave_live_lock,
    leave_resources,
    printed,
    run_main,
    terraform_calls,
)
from tools.llm_local import Outcome

from tools import llm_local


@pytest.fixture
def world(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> World:
    return World(tmp_path, monkeypatch)


# --- 이름과 표 ---


def test_환경_변수_이름_여섯은_한_자리의_상수다() -> None:
    assert llm_local.ENV_NAMES == (
        "AGENT_OS_LLM_LOCAL_1_BASE_URL",
        "AGENT_OS_LLM_LOCAL_1_MODEL_ID",
        "AGENT_OS_LLM_LOCAL_1_API_KEY",
        "AGENT_OS_LLM_LOCAL_2_BASE_URL",
        "AGENT_OS_LLM_LOCAL_2_MODEL_ID",
        "AGENT_OS_LLM_LOCAL_2_API_KEY",
    )
    assert llm_local.env_names(2) == llm_local.ENV_NAMES[3:]


def test_상태_폴더_이름에는_구분자가_없고_다른_브랜치는_다른_이름이다() -> None:
    name = llm_local.folder_name("feature/03-llm-local")
    assert "/" not in name and "\\" not in name and ":" not in name
    assert llm_local.folder_name("a/b") != llm_local.folder_name("a_b")
    assert llm_local.folder_name("a/b") != llm_local.folder_name("a%2Fb")
    # `.`가 남으면 `<이름>.lock`과 겹치고 sweep이 그 폴더를 잠금 파일로 읽어 건너뛴다
    assert "." not in llm_local.folder_name("fix/v1.2.lock")


def test_예상_비용은_후보마다_단가_파드_수_삼십분과_구십분의_값을_찍는다() -> None:
    table = llm_local.cost_table()
    assert "RTX A5000" in table and "RTX 3090" in table and "A40" in table
    assert llm_local.PRICE_TABLE_DATE in table
    # A5000 파드 둘: 시간당 0.54 → 30분 0.27, 90분 0.81
    assert "0.54" in table and "0.27" in table and "0.81" in table
    first = llm_local.candidates()[0]
    assert (first.layout, first.gpu.label, first.pods) == ("pods", "RTX A5000", 2)
    assert llm_local.expected_cost(first, 30) == pytest.approx(0.27)
    assert llm_local.expected_cost(first, 90) == pytest.approx(0.81)


# --- 걸음 1~5: 아무것도 띄우지 않고 끝나는 길 ---


def test_모자란_환경은_이름으로_들고_4로_끝난다(
    world: World, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.delenv(KEY_ENV)
    world.terraform_version = "Terraform v1.5.5\n"
    world.branch = ""
    assert run_main("run", "--yes") == 4
    out = printed(capsys)
    assert KEY_ENV in out and "1.6" in out and "브랜치" in out
    assert terraform_calls(world, "apply") == []


def test_테라폼이_없으면_이름으로_들고_4로_끝난다(
    world: World, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    def missing(
        argv: Sequence[str], *, env: Mapping[str, str], cwd: Path, timeout: float | None
    ) -> Outcome:
        if Path(argv[0]).name.removesuffix(".exe") == "terraform":
            return Outcome(127, "", "찾지 못했다")
        return world.execute(argv, env=env, cwd=cwd, timeout=timeout)

    monkeypatch.setattr(llm_local, "execute", missing)
    assert run_main("run", "--yes") == 4
    assert "terraform" in printed(capsys).lower()


def test_yes_없는_run은_apply를_부르지_않고_예상_비용만_찍고_4로_끝난다(
    world: World, capsys: pytest.CaptureFixture[str]
) -> None:
    assert run_main("run") == 4
    out = printed(capsys)
    assert llm_local.cost_table().splitlines()[0] in out
    assert terraform_calls(world, "apply") == []
    assert terraform_calls(world, "init") == []
    assert world.child_envs == []


def test_산_잠금을_만나면_아무것도_건드리지_않고_4로_끝난다(
    world: World, capsys: pytest.CaptureFixture[str]
) -> None:
    leave_resources(world)
    leave_live_lock(world)
    assert run_main("run", "--yes") == 4
    assert "쓰고 있다" in printed(capsys)
    assert terraform_calls(world, "destroy") == [] and terraform_calls(world, "apply") == []
    assert (world.folder / "terraform.tfstate").exists()


@pytest.mark.parametrize(
    "case",
    [
        "죽은 번호",
        "다른 프로세스가 받은 번호",
        "이 스크립트의 다른 하위 명령",
        "명령 줄을 읽지 못함",
    ],
)
def test_죽은_잠금은_번호와_명령_줄로_가른다(world: World, case: str) -> None:
    if case == "죽은 번호":
        leave_live_lock(world)
        world.cmdlines.clear()
    elif case == "다른 프로세스가 받은 번호":
        leave_live_lock(world, cmdline=("vim", "notes.txt"))
    elif case == "이 스크립트의 다른 하위 명령":
        leave_live_lock(world, cmdline=("python", "tools/llm_local.py", "--help"))
    else:
        leave_live_lock(world)
        world.cmdlines.clear()
    lock = llm_local.acquire(world.root, llm_local.folder_name(world.branch))
    assert lock is not None
    lock.release()


def test_run과_sweep의_명령_줄은_산_잠금으로_읽는다(world: World) -> None:
    for sub in ("run", "sweep"):
        leave_live_lock(world, cmdline=("python", "tools/llm_local.py", sub))
        assert llm_local.acquire(world.root, llm_local.folder_name(world.branch)) is None


def test_죽은_잠금_아래_자원은_띄우기_전에_destroy하고_yes가_없으면_4로_끝난다(
    world: World, capsys: pytest.CaptureFixture[str]
) -> None:
    leave_resources(world)
    leave_live_lock(world, pid=99)
    world.cmdlines.clear()
    assert run_main("run") == 4
    assert len(terraform_calls(world, "destroy")) == 1
    assert launch_calls(world) == []
    assert "지웠다" in printed(capsys)


def test_죽은_잠금_아래_자원을_지우지_못하면_3이고_새로_띄우지_않는다(world: World) -> None:
    leave_resources(world)
    world.destroy_results = [False, False]
    assert run_main("run", "--yes") == 3
    assert launch_calls(world) == []
    assert (world.folder / "terraform.tfstate").exists()


def test_띄우기_전에_Ctrl_C로_끊기면_4다(world: World) -> None:
    world.interrupt_on_git = True
    assert run_main("run", "--yes") == 4
    assert terraform_calls(world, "apply") == []


# --- 한 바퀴 ---


def test_통과한_회차는_서버를_띄워_시험하고_지운_뒤_0으로_끝난다(
    world: World, capsys: pytest.CaptureFixture[str]
) -> None:
    assert run_main("run", "--yes") == 0
    assert len(terraform_calls(world, "apply")) == 1
    assert len(terraform_calls(world, "destroy")) == 1
    assert world.child_envs, "시험 자식이 돌지 않았다"
    out = printed(capsys)
    assert "통과 2" in out
    assert not world.timeouts_missing, f"시간 제한 없는 호출: {world.timeouts_missing}"


def test_자식에게_환경_변수_여섯과_서버_키를_넘기고_계정_키는_뺀다(world: World) -> None:
    assert run_main("run", "--yes") == 0
    env = world.child_envs[0]
    for name in llm_local.ENV_NAMES:
        assert env.get(name), name
    assert env["AGENT_OS_LLM_LOCAL_1_BASE_URL"] == URL_1
    assert env["AGENT_OS_LLM_LOCAL_2_BASE_URL"] == URL_2
    assert env["AGENT_OS_LLM_LOCAL_1_MODEL_ID"] == llm_local.MODELS[0].model_id
    assert env["AGENT_OS_LLM_LOCAL_2_MODEL_ID"] == llm_local.MODELS[1].model_id
    assert env["AGENT_OS_LLM_LOCAL_1_API_KEY"] == env["AGENT_OS_LLM_LOCAL_2_API_KEY"]
    assert KEY_ENV not in env, f"자식 환경에 남은 계정 키 변수: {[n for n in env if n == KEY_ENV]}"
    assert "--junitxml=" in env["PYTEST_ADDOPTS"] and "--basetemp=" in env["PYTEST_ADDOPTS"]


def test_자식에게_원래_PYTEST_ADDOPTS를_앞에_두고_그_뒤에_더한다(
    world: World, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("PYTEST_ADDOPTS", "-q")
    assert run_main("run", "--yes") == 0
    assert world.child_envs[0]["PYTEST_ADDOPTS"].startswith("-q --junitxml=")


def apply_envs(world: World) -> list[Mapping[str, str]]:
    return [e for argv, e in world.terraform_envs if "apply" in argv]


# --- --gpu: 24GB GPU 한 종류를 고정한다 ---


def test_gpu를_고정하면_그_GPU로_모델마다_한_장씩만_시도한다(
    world: World, capsys: pytest.CaptureFixture[str]
) -> None:
    assert run_main("run", "--yes", "--gpu", "RTX 3090") == 0
    launched = [(e["TF_VAR_layout"], e["TF_VAR_gpu_type_id"]) for e in apply_envs(world)]
    assert launched == [("pods", "NVIDIA GeForce RTX 3090")]
    out = printed(capsys)
    assert "RTX A5000" not in out and "A40" not in out


def test_고정한_GPU를_띄우지_못하면_다른_GPU를_시도하지_않고_2로_끝난다(
    world: World, capsys: pytest.CaptureFixture[str]
) -> None:
    world.apply_results = [False, True]
    assert run_main("run", "--yes", "--gpu", "RTX A5000") == 2
    assert len(launch_calls(world)) == 1
    assert world.child_envs == []
    assert "다른 GPU" in printed(capsys)


@pytest.mark.parametrize(
    ("args", "reason"),
    [
        (("--gpu", "A40"), "48GB"),
        (("--gpu", "RTX 4090"), "RTX 3090"),
        (("--minutes", "1441"), "1440"),
        (("--minutes", "89"), "90"),
        (("--minutes", "두 시간"), "--minutes"),
        (("--gpu",), "--gpu"),
        (("--nope",), "--nope"),
    ],
)
def test_받지_않는_값은_까닭을_찍고_아무것도_빌리지_않은_채_4로_끝난다(
    world: World,
    capsys: pytest.CaptureFixture[str],
    args: tuple[str, ...],
    reason: str,
) -> None:
    assert run_main("run", "--yes", *args) == 4
    assert reason in printed(capsys)
    assert world.calls == []


# --- --minutes: 서버를 켜 두는 시간 ---


def test_시간을_주면_타이머와_자식의_제한과_예상_비용과_끊길_시각이_따른다(
    world: World, capsys: pytest.CaptureFixture[str]
) -> None:
    assert run_main("run", "--yes", "--minutes", "200") == 0
    assert apply_envs(world)[0]["TF_VAR_timer_minutes"] == "200"
    assert world.child_timeouts == [160 * 60]
    deadline = world.child_envs[0]["AGENT_OS_LLM_LOCAL_DEADLINE"]
    assert deadline == str(int(world.wall) + 160 * 60)
    out = printed(capsys)
    # A5000 파드 둘: 시간당 0.54 → 200분 1.80
    assert "최악 200분 $1.80" in out and "200분 뒤" in out
    assert "90분" not in out
    assert "/invocations" in out, "90분보다 오래 켤 때 열린 경로를 알리지 않는다"


@pytest.mark.parametrize("minutes", [90, 1440])
def test_시간의_하한과_상한은_받는다(world: World, minutes: int) -> None:
    assert run_main("run", "--yes", "--minutes", str(minutes)) == 0
    assert apply_envs(world)[0]["TF_VAR_timer_minutes"] == str(minutes)


def test_시간을_준_회차의_apply가_시간_제한에_걸리면_그_타이머의_분을_알린다(
    world: World, capsys: pytest.CaptureFixture[str]
) -> None:
    world.apply_times_out = True
    assert run_main("run", "--yes", "--minutes", "200") == 3
    out = printed(capsys)
    assert "타이머가 200분 뒤 지운다" in out and "90분" not in out


# 옵션을 주지 않은 예상 비용 표. 옵션을 더하기 전 판이 찍은 글을 그대로 옮겼다.
DEFAULT_COST_TABLE = (
    "예상 비용(Runpod 가격 페이지의 Secure Cloud 단가를 2026-11-13에 웹 요약에서 읽은 값. "
    "원문과 대조하지 않았다):\n"
    "  pods | RTX A5000 | 파드 2 | 시간당 $0.54 | 어림 30분 $0.27 | 최악 90분 $0.81\n"
    "  pods | RTX 3090 | 파드 2 | 시간당 $1.00 | 어림 30분 $0.50 | 최악 90분 $1.50\n"
    "  pods | A40 | 파드 2 | 시간당 $1.18 | 어림 30분 $0.59 | 최악 90분 $1.77\n"
    "  shared | A40 | 파드 1 | 시간당 $0.59 | 어림 30분 $0.29 | 최악 90분 $0.88\n"
    "  띄우지 못하면(재고 없음 등) 위 차례로 다음 후보를 시도한다. 타이머가 90분 뒤 파드를 지운다."
)


def test_옵션을_주지_않으면_후보_차례와_시간과_화면의_글이_그대로다(world: World) -> None:
    assert llm_local.cost_table() == DEFAULT_COST_TABLE
    world.apply_results = [False, False, False, True]
    assert run_main("run", "--yes") == 0
    launched = [(e["TF_VAR_layout"], e["TF_VAR_gpu_type_id"]) for e in apply_envs(world)]
    assert launched == [
        ("pods", "NVIDIA RTX A5000"),
        ("pods", "NVIDIA GeForce RTX 3090"),
        ("pods", "NVIDIA A40"),
        ("shared", "NVIDIA A40"),
    ]
    assert apply_envs(world)[0]["TF_VAR_timer_minutes"] == "90"
    assert world.child_timeouts == [50 * 60]


# --- 끝내라는 신호(SIGTERM) ---


@pytest.fixture
def outer_sigterm() -> Generator[list[int]]:
    """시험 프로세스의 SIGTERM을 받아 적는 처리기를 깔아 둔다. 도구가 처리기를 달지 않았거나
    돌려놓지 않으면 pytest가 죽지 않고 여기에 적힌다."""
    received: list[int] = []

    def record(signum: int, frame: object) -> None:
        received.append(signum)

    previous = signal.signal(signal.SIGTERM, record)
    try:
        yield received
    finally:
        signal.signal(signal.SIGTERM, previous)


def test_끝내라는_신호를_받으면_Ctrl_C처럼_서버를_지우고_2로_끝난다(
    world: World, outer_sigterm: list[int]
) -> None:
    world.terminate_in_child = True
    assert run_main("run", "--yes") == 2
    assert len(terraform_calls(world, "destroy")) == 1
    assert outer_sigterm == []
    signal.raise_signal(signal.SIGTERM)
    assert outer_sigterm == [signal.SIGTERM], "도구가 앞선 처리기를 돌려놓지 않았다"


def test_지우는_동안_온_끝내라는_신호는_지우기를_끊지_않는다(
    world: World, outer_sigterm: list[int]
) -> None:
    world.terminate_in_destroy = True
    assert run_main("run", "--yes") == 0
    assert outer_sigterm == []
    assert not (world.folder / "terraform.tfstate").exists()


def test_terraform에는_서버_키와_상태_자리를_변수로_넘기고_계정_키는_변수로_넘기지_않는다(
    world: World,
) -> None:
    assert run_main("run", "--yes") == 0
    env = next(e for argv, e in world.terraform_envs if "apply" in argv)
    assert env["TF_VAR_server_key"] == world.child_envs[0]["AGENT_OS_LLM_LOCAL_1_API_KEY"]
    assert Path(env["TF_DATA_DIR"]).is_relative_to(world.folder)
    assert not any(k.startswith("TF_VAR_") and ACCOUNT_KEY in v for k, v in env.items())
    apply = terraform_calls(world, "apply")[0]
    assert any(a == f"-state={world.folder / 'terraform.tfstate'}" for a in apply)
