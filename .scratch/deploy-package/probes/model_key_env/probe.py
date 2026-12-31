"""모델 서버의 키를 설정 파일에 어떤 꼴로 적어야 컨테이너가 같은 글자를 받는지 잰다(티켓 06).

`manage.sh setup` 은 키를 Agent OS 폴더의 `.env` 에 적고, `serve` 와 `worker` 는 그 파일을
`env_file` 로 받는다. Compose 는 그 파일을 끼워 쓰는 값(프로젝트의 `.env`)으로도 읽는다. 키에
`$`, `#`, 따옴표, 빈칸, `\\` 가 들 때 Compose 가 글자를 바꾸면 모델 서버가 다른 키를 받는다.

길은 셋이다. 작은따옴표로 감싸고 값의 `'` 앞에 `\\` 를 붙이는 꼴(`single`), 큰따옴표로 감싸고
`\\`, `"`, `$` 를 `\\` 로 막는 꼴(`double`), 따옴표 없이 적는 대조(`bare`)다. 회차마다 그 꼴의
파일 하나를 쓰고 busybox 서비스 하나에 `env_file` 과 `--env-file` 로 함께 주어, 컨테이너가 받은
값의 바이트를 16진수로 받아 견준다.

파일 이름을 `.env` 로 두지 않는다. 읽는 것은 같은 Compose 의 같은 읽기이고, 이 세션의 권한
설정이 그 이름의 파일을 막기 때문이다.

표지: 컨테이너가 끝 표지(`END`)를 찍었거나, Compose 가 그 파일을 읽지 못한다는 글을 내고
끝났을 때만 측정으로 센다. 그 밖(데몬 오류, 이미지 없음)은 측정이 아니다.

못 보는 것: 줄바꿈이 든 값(설정 파일의 한 줄에 담을 수 없어 관리 명령이 거절한다), 윈도의
Docker, 여기 넣지 않은 글자.

다시 돌리기(저장소 루트):
`uv run python .scratch/deploy-package/probes/model_key_env/probe.py --old-config <폴더>`.
`<폴더>` 는 `cli-plugins/docker-compose` 에 Compose 2.20.2 실행 파일을 둔 `DOCKER_CONFIG` 폴더다.
"""

from __future__ import annotations

import argparse
import os
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT))

from tools.probe_kit import Rounds  # noqa: E402

IMAGE = "busybox:latest"
PROJECT = "model-key-env-probe"
FORMS = ("single", "double", "bare")

VALUES: dict[str, str] = {
    "plain": "sk-abc123_XYZ-./+=",
    "dollar": "a$b",
    "dollar-brace": "a${HOME}b",
    "dollar-double": "a$$b",
    "dollar-end": "ab$",
    "hash": "a#b",
    "space-hash": "a #b",
    "hash-first": "#ab",
    "single-quote": "a'b",
    "single-quoted": "'ab'",
    "double-quote": 'a"b',
    "double-quoted": '"ab"',
    "space": "a b",
    "space-first": " ab",
    "space-last": "ab ",
    "backslash": "a\\b",
    "backslash-end": "ab\\",
    "backslash-double": "a\\\\b",
    "backslash-quote": "a\\'b",
    "backslash-dquote": 'a\\"b',
    "backslash-dollar": "a\\$b",
    "backslash-n": "a\\nb",
    "quote-backslash-end": "a'b\\",
    "tab": "a\tb",
    "hangul": "키값",
    "all": "p$w #'d\"x\\y",
    "escape": "a\x1bb",
    "form-feed": "a\x0cb",
    "vertical-tab": "a\x0bb",
    "delete": "a\x7fb",
    "carriage-return": "a\rb",
    "carriage-return-last": "ab\r",
}


def write_form(form: str, value: str) -> str:
    """설정 파일의 한 줄."""
    if form == "single":
        escaped = value.replace("'", "\\'")
        return f"PROBE_KEY='{escaped}'\n"
    if form == "double":
        escaped = value.replace("\\", "\\\\").replace('"', '\\"').replace("$", "\\$")
        return f'PROBE_KEY="{escaped}"\n'
    return f"PROBE_KEY={value}\n"


COMPOSE = f"""services:
  s:
    image: {IMAGE}
    network_mode: none
    env_file: probe.vars
    command: ["sh", "-c", "printf %s \\"$$PROBE_KEY\\" | od -An -v -tx1; echo END"]
"""


def run(config: str | None, work: Path, args: list[str]) -> subprocess.CompletedProcess[str]:
    env = {key: value for key, value in os.environ.items() if not key.startswith("COMPOSE_")}
    env.pop("PROBE_KEY", None)
    if config is not None:
        env["DOCKER_CONFIG"] = config
    return subprocess.run(
        ["docker", "compose", *args],
        cwd=work,
        env=env,
        stdin=subprocess.DEVNULL,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=120,
        check=False,
    )


def measure(config: str | None, work: Path, form: str, value: str) -> tuple[bool, str]:
    """(측정인지, 갈래). 갈래는 same, changed(받은 글자), unreadable 셋이다."""
    (work / "probe.vars").write_text(write_form(form, value), encoding="utf-8", newline="\n")
    done = run(config, work, ["--env-file", "probe.vars", "-p", PROJECT, "run", "--rm", "-T", "s"])
    lines = done.stdout.split("\n")
    if done.returncode == 0 and "END" in lines:
        got = bytes.fromhex("".join(lines[: lines.index("END")]).replace(" ", ""))
        if got == value.encode("utf-8"):
            return True, "same"
        return True, f"changed {got.decode('utf-8', 'replace')!r}"
    if "failed to read" in done.stderr and "probe.vars" in done.stderr:
        return True, "unreadable"
    return False, done.stderr.strip()[-200:]


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--old-config", required=True, help="Compose 2.20.2 가 든 DOCKER_CONFIG")
    options = parser.parse_args()
    composes = {"old": str(Path(options.old_config).resolve()), "new": None}

    rounds = Rounds()
    failed: dict[tuple[str, str], list[str]] = {}
    with tempfile.TemporaryDirectory(prefix="model-key-env-") as folder:
        work = Path(folder)
        (work / "compose.yaml").write_text(COMPOSE, encoding="utf-8", newline="\n")
        for label, config in composes.items():
            version = run(config, work, ["version", "--short"]).stdout.strip()
            print(f"{label}: Compose {version}")
            if label == "old" and version.lstrip("v") != "2.20.2":
                rounds.record("old-version", measured=False, result=f"2.20.2 가 아니다: {version}")
                continue
            for form in FORMS:
                for name, value in VALUES.items():
                    with rounds.round(f"{version} {form} {name}") as current:
                        measured, result = measure(config, work, form, value)
                        current.mark(measured=measured, result=result)
                        if measured and result != "same":
                            failed.setdefault((version, form), []).append(f"{name}: {result}")

    for (version, form), items in sorted(failed.items()):
        print(f"\nCompose {version}, {form}: 값이 달라진 {len(items)}")
        for item in items:
            print(f"  {item}")
    for entry in rounds.entries:
        if not entry.measured:
            print(f"측정 아님: {entry.label}: {entry.result}")
    print()
    print(rounds.summary())
    return rounds.exit_code()


if __name__ == "__main__":
    raise SystemExit(main())
