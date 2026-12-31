"""통합 배포의 폐쇄망 반입 돕기(`manage.sh offline save`·`load`)를 가짜 docker 로 본다.

자리와 방법은 `test_manage.py` 와 같다. 다른 것은 가짜 docker 의 답이고, 반입에 필요한 호출
(`compose config`·`pull`, `tag`, `save`, `load`, `image inspect`, `run`)을 흉내 낸다.

`compose config` 의 답은 진짜 Compose 5.8.1 의 출력에서 `name`, `services` 의 서비스 이름과
`image` 줄, 나머지를 대표하는 줄만 남기고 덜어낸 것이다(2026-12-31, 리눅스에서 손으로 받았다.
2.20.2 도 들여쓰기가 같았다). `.env.example` 의 판 번호와 이름공간을 넣지 않은 저장소의 틀은 이
이름을 `'@AGENT_OS_…@'` 로 따옴표에 싸 낸다. 여기 쓰는 값은 묶음에 실리는 판 번호의 모양이다.

못 보는 것: 진짜 Docker 의 `save`·`load` 와 `tar`·`chown`, 컨테이너 안에서 도는 override 프로그램
(프로그램만 아래에서 따로 부른다), 임베딩 서버가 모델을 받는 것. 진짜 Docker 로 본 것은
`.scratch/deploy-package/probes/offline_real/` 이다.
"""

from __future__ import annotations

import hashlib
import os
import re
import shutil
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

import pytest
import yaml
from tools.check_type_escapes import escapes_in

ROOT = Path(__file__).resolve().parents[2]
REFERENCE = ROOT / "deploy" / "reference"
STANDALONE = ROOT / "deploy" / "standalone"

NGINX = "nginx@sha256:583b7f2fce1cdb8da5ad5c39ebd3c33b98b87d493190e548bdee1fa8c619c311"
POSTGRES = "postgres@sha256:b9f6b8ff03b62f3cfd9d9ba3fe56226a9991c79d3fb46fd46536263bf02be553"
PGVECTOR = (
    "pgvector/pgvector:0.8.7-pg18-trixie"
    "@sha256:5895949dfcdf308eb0cd31c950c93c14895c77f33fbedfecf1fa511ab1d4bcd2"
)
QDRANT = (
    "qdrant/qdrant:v1.20.0-unprivileged"
    "@sha256:8c215051dc7bc15221b5f89c100a84a4b04d0dd8497fb73e6fa86fc948d1a41d"
)
TEI = (
    "ghcr.io/huggingface/text-embeddings-inference:cpu-1.9.4"
    "@sha256:2538ea1c9640d3763b15af668039d24172d063b42337b0c27796fc2be180c78d"
)
RUNTIME = "njh6803/agent-os-runtime:0.1.0"
ADMIN_WIDGET = "njh6803/agent-os-widget-admin:0.1.0"

# 표의 줄: (폴더, 서비스, 구성 파일의 이미지, 옮길 때의 이름). 이름은 두 단독 배포 안내의 것이다.
ROWS = (
    ("rag-engine", "admin", "njh6803/rag-engine-admin:0.1.0", "njh6803/rag-engine-admin:0.1.0"),
    ("rag-engine", "embedding", TEI, "rag-engine-offline/tei:2538ea1c9640"),
    ("rag-engine", "postgres", PGVECTOR, "rag-engine-offline/pgvector:5895949dfcdf"),
    ("rag-engine", "proxy", NGINX, "rag-engine-offline/nginx:583b7f2fce1c"),
    ("rag-engine", "qdrant", QDRANT, "rag-engine-offline/qdrant:8c215051dc7b"),
    ("rag-engine", "reranker", TEI, "rag-engine-offline/tei:2538ea1c9640"),
    ("rag-engine", "server", "njh6803/rag-engine-server:0.1.0", "njh6803/rag-engine-server:0.1.0"),
    ("agent-os", "admin", "njh6803/agent-os-admin:0.1.0", "njh6803/agent-os-admin:0.1.0"),
    ("agent-os", "migrate", RUNTIME, RUNTIME),
    ("agent-os", "postgres", POSTGRES, "agent-os-postgres:local"),
    ("agent-os", "proxy", NGINX, "agent-os-proxy:local"),
    ("agent-os", "serve", RUNTIME, RUNTIME),
    ("agent-os", "widget-admin", ADMIN_WIDGET, ADMIN_WIDGET),
    ("agent-os", "widget-admin-postgres", POSTGRES, "agent-os-postgres:local"),
    ("agent-os", "worker", RUNTIME, RUNTIME),
)

OVERRIDES = {
    "agent-os": {
        "postgres": "agent-os-postgres:local",
        "proxy": "agent-os-proxy:local",
        "widget-admin-postgres": "agent-os-postgres:local",
    },
    "rag-engine": {
        "embedding": "rag-engine-offline/tei:2538ea1c9640",
        "postgres": "rag-engine-offline/pgvector:5895949dfcdf",
        "proxy": "rag-engine-offline/nginx:583b7f2fce1c",
        "qdrant": "rag-engine-offline/qdrant:8c215051dc7b",
        "reranker": "rag-engine-offline/tei:2538ea1c9640",
    },
}


def _config(side: str, extra: dict[str, str] | None = None) -> str:
    """`compose config` 의 답. 서비스마다 다른 줄 둘을 끼워 `image` 만 고르는지 본다."""
    services = {service: image for folder, service, image, _ in ROWS if folder == side}
    services |= extra or {}
    lines = [f"name: {side}", "services:"]
    for service, image in services.items():
        lines += [f"  {service}:", "    environment:", "      image: 서비스의 값이 아닌 줄"]
        lines += [f"    image: {image}", "    networks:", "      default: null"]
    lines += ["networks:", "  default:", "    enable_ipv6: false", "x-health:", "  image: x"]
    return "\n".join(lines) + "\n"


# 가짜 docker. 부른 폴더의 전체 경로, 그 폴더에 `.env` 가 있는지, `.env` 를 읽을 때 쓰는 값 하나
# (`POSTGRES_PASSWORD`), 표준 입력, 인자를 NUL 로 나눠 적는다. 답은 FAKE_* 가 정한다.
FAKE_DOCKER = r"""#!/usr/bin/env bash
has_env=""
[[ -f .env ]] && has_env=1
input=""
# 받는 표준 입력이 있는 호출만 읽는다. 읽으면 파이프의 다음 줄을 가져간다.
case " $* " in
  *" -i "*) IFS= read -r -d '' input || true ;;
esac
printf '%s\0' "$PWD" "$has_env" "${POSTGRES_PASSWORD-unset}" "$input" "$#" "$@" >>"$FAKE_DOCKER_LOG"

fail() { echo "지어낸 실패: $1" >&2; exit 1; }

case "$1" in
  version)
    case "$*" in
      *Server.Arch*) echo "${FAKE_ARCH-amd64}" ;;
      *) echo 29.10.2 ;;
    esac
    ;;
  compose)
    shift
    profiles=()
    while :; do
      case $1 in
        -p) shift 2 ;;
        --profile) profiles+=("$2"); shift 2 ;;
        *) break ;;
      esac
    done
    side=${PWD##*/}
    case "$1" in
      version) echo 5.8.1 ;;
      config)
        case "${2-}" in
          --profiles) [[ $side == rag-engine ]] && echo reranker; exit 0 ;;
          --services)
            while IFS= read -r line; do
              [[ $line =~ ^\ \ ([a-z-]+):$ ]] && echo "${BASH_REMATCH[1]}"
              [[ $line == networks: ]] && break
            done <"$FAKE_CONFIG_DIR/$side.yaml"
            ;;
          *) cat "$FAKE_CONFIG_DIR/$side.yaml" ;;
        esac
        ;;
      pull) [[ -z ${FAKE_PULL_FAILS-} ]] || fail pull ;;
      up) [[ -z ${FAKE_UP_FAILS-} ]] || fail up ;;
      down) [[ -z ${FAKE_DOWN_FAILS-} ]] || fail down ;;
      *) echo "가짜 docker 가 모르는 호출: compose $*" >&2; exit 64 ;;
    esac
    ;;
  tag) ;;
  image)
    name=${!#}
    [[ " ${FAKE_MISSING_IMAGES-} " != *" $name "* ]] || fail "No such image: $name"
    sum=$(printf '%s' "$name" | sha256sum)
    echo "sha256:${sum%% *}"
    ;;
  save)
    printf 'IMAGES %s\n' "${*:4}" >"$3"
    # 모으는 동안 누가 대상 폴더를 만든 상황. 만들던 폴더의 이름은 `<대상>.<뒷글자>` 다.
    [[ -z ${FAKE_DEST_APPEARS-} ]] || { work=${3%/*}; mkdir "${work%.*}"; }
    ;;
  load) [[ -z ${FAKE_LOAD_FAILS-} ]] || fail load ;;
  run)
    case " $* " in
      *" --entrypoint chown "* | *" --entrypoint rm "*) ;;
      *" --entrypoint tar "*)
        case " $* " in
          *" -cf - "*) echo MODEL-TAR ;;
        esac
        ;;
      *" --entrypoint python "*)
        for marker in ${FAKE_OVERRIDE_FAILS-}; do
          [[ " $* " == *" $marker="* ]] && fail "YAML 문법이 틀렸습니다(1번째 줄)."
        done
        printf '%s' "${FAKE_OVERRIDE_OUT-}"
        ;;
      *) echo "가짜 docker 가 모르는 호출: $*" >&2; exit 64 ;;
    esac
    ;;
  *) echo "가짜 docker 가 모르는 호출: $*" >&2; exit 64 ;;
esac
"""


@dataclass(frozen=True)
class Call:
    """가짜 docker 가 받은 호출 하나."""

    cwd: str
    has_env: str
    password: str
    stdin: str
    args: tuple[str, ...]

    @property
    def verb(self) -> str:
        """`compose` 는 옵션을 건너뛴 하위 명령까지, 그 밖은 첫 낱말."""
        if self.args[0] != "compose":
            return self.args[0]
        rest = list(self.args[1:])
        while rest and rest[0] in ("-p", "--profile"):
            rest = rest[2:]
        return f"compose {rest[0]}"


@dataclass(frozen=True)
class Done:
    code: int
    out: str
    err: str
    calls: tuple[Call, ...]

    def of(self, verb: str) -> list[Call]:
        return [call for call in self.calls if call.verb == verb]


def _bash() -> str:
    """윈도에서는 Git 의 bash 를, 리눅스에서는 PATH 의 bash 를 쓴다."""
    for candidate in (r"C:\Program Files\Git\bin\bash.exe", shutil.which("bash")):
        if candidate and Path(candidate).exists():
            return candidate
    raise AssertionError("bash 를 찾지 못했다")


def _write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8", newline="\n")


def _read_calls(log: Path) -> tuple[Call, ...]:
    if not log.exists():
        return ()
    fields = log.read_text(encoding="utf-8").split("\0")[:-1]
    calls: list[Call] = []
    while fields:
        cwd, has_env, password, stdin, count = fields[:5]
        end = 5 + int(count)
        calls.append(Call(cwd, has_env, password, stdin, tuple(fields[5:end])))
        fields = fields[end:]
    return tuple(calls)


@dataclass(frozen=True)
class Bundle:
    """임시 폴더에 차린 통합 배포의 묶음. 새로 푼 것이라 두 폴더에 `.env` 가 없다."""

    root: Path

    @property
    def collected(self) -> Path:
        """폴더를 주지 않았을 때 모으고 올리는 자리."""
        return self.root / "offline"

    @property
    def fake_config(self) -> Path:
        return self.root.parent / "fake-config"

    def run(self, *args: str, cwd: Path | None = None, answer: str = "", **fake: str) -> Done:
        workdir = cwd if cwd is not None else self.root.parent / "elsewhere"
        workdir.mkdir(exist_ok=True)
        script = os.path.relpath(self.root / "manage.sh", workdir).replace(os.sep, "/")
        log = self.root.parent / "docker-calls"
        log.unlink(missing_ok=True)
        env = dict(os.environ)
        env.pop("POSTGRES_PASSWORD", None)
        env["PATH"] = str(self.root.parent / "fake-bin") + os.pathsep + env["PATH"]
        env["FAKE_DOCKER_LOG"] = log.as_posix()
        env["FAKE_CONFIG_DIR"] = self.fake_config.as_posix()
        env.update(fake)
        process = subprocess.run(
            [_bash(), script, *args],
            cwd=workdir,
            env=env,
            input=answer,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=120,
            check=False,
        )
        return Done(process.returncode, process.stdout, process.stderr, _read_calls(log))


@pytest.fixture
def bundle(tmp_path: Path) -> Bundle:
    root = tmp_path / "통합 배포 묶음"
    shutil.copytree(STANDALONE, root / "agent-os")
    shutil.copytree(REFERENCE / "join", root / "join")
    shutil.copy(REFERENCE / "manage.sh", root / "manage.sh")
    _write(root / "rag-engine" / "compose.yaml", "name: rag-engine\n")
    _write(
        root / "rag-engine" / ".env.example",
        "RAG_ENGINE_VERSION=0.1.0\nRAG_ALLOWED_HOSTS=\nPOSTGRES_PASSWORD=\nQDRANT_API_KEY=\n",
    )
    _write(root / "rag-engine" / "models" / "README.txt", "모델 폴더\n")
    fake = tmp_path / "fake-bin" / "docker"
    _write(fake, FAKE_DOCKER)
    fake.chmod(0o755)
    made = Bundle(root)
    _write(made.fake_config / "agent-os.yaml", _config("agent-os"))
    _write(made.fake_config / "rag-engine.yaml", _config("rag-engine"))
    return made


def _files(folder: Path) -> list[str]:
    return sorted(path.name for path in folder.iterdir())


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _no_env_left(bundle: Bundle) -> None:
    for side in ("agent-os", "rag-engine"):
        assert not (bundle.root / side / ".env").exists(), side


def _leftovers(folder: Path) -> list[str]:
    return [path.name for path in folder.parent.glob(f"{folder.name}.*")]


# --- 부르는 법 ------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "args",
    [
        ("offline",),
        ("offline", "copy"),
        ("offline", "save", "a", "b"),
        ("offline", "save", "--sha256", "0" * 64),
        ("offline", "load", "--sha256"),
        ("offline", "load", "--sha256", "abc"),
        ("offline", "load", "--force"),
    ],
)
def test_offline_의_잘못_부른_모양은_2_로_끝난다(bundle: Bundle, args: tuple[str, ...]) -> None:
    done = bundle.run(*args)

    assert done.code == 2, done.out + done.err
    assert "bash manage.sh help" in done.err
    assert done.calls == ()


# --- 모으기 ----------------------------------------------------------------------------------


def test_모으기는_폴더_하나에_이미지와_모델과_표와_해시_목록을_모은다(bundle: Bundle) -> None:
    done = bundle.run("offline", "save")

    assert done.code == 0, done.out + done.err
    assert _files(bundle.collected) == ["SHA256SUMS", "images.tar", "images.tsv", "models.tar"]
    listed = (bundle.collected / "SHA256SUMS").read_text(encoding="utf-8").split("\n")
    assert sorted(line[66:] for line in listed if line) == [
        "images.tar",
        "images.tsv",
        "models.tar",
    ]
    for line in listed:
        if line:
            assert line[:64] == _sha256(bundle.collected / line[66:])
    assert (bundle.collected / "models.tar").read_bytes() == b"MODEL-TAR\n"
    assert _sha256(bundle.collected / "SHA256SUMS") in done.out
    assert _leftovers(bundle.collected) == []


def test_표는_구성_파일의_이미지마다_옮길_이름과_ID_를_적는다(bundle: Bundle) -> None:
    done = bundle.run("offline", "save")

    assert done.code == 0, done.out + done.err
    table = (bundle.collected / "images.tsv").read_text(encoding="utf-8").splitlines()
    rows = [tuple(line.split("\t")) for line in table]
    assert sorted(row[:4] for row in rows) == sorted(ROWS)
    for row in rows:
        assert row[4] == "sha256:" + hashlib.sha256(row[3].encode()).hexdigest()


def test_digest_이미지는_이름을_붙여_담고_나머지는_이름_그대로_담는다(bundle: Bundle) -> None:
    done = bundle.run("offline", "save")

    tagged = {(call.args[1], call.args[2]) for call in done.of("tag")}
    assert tagged == {(image, name) for _, _, image, name in ROWS if image != name}
    (save,) = done.of("save")
    assert sorted(save.args[3:]) == sorted({name for *_, name in ROWS})


def test_구성_파일은_임시_폴더에서_읽고_꺼_둔_서비스까지_받는다(bundle: Bundle) -> None:
    done = bundle.run("offline", "save")

    configs = done.of("compose config")
    assert configs
    for call in configs:
        assert Path(call.cwd) != bundle.root / Path(call.cwd).name
        assert call.has_env == "1"
    rag = [call for call in configs if Path(call.cwd).name == "rag-engine"]
    assert rag[-1].password != "unset", "양식이 비워 둔 값에 지어낸 값을 주지 않았다"
    pulls = {Path(call.cwd).name: call.args for call in done.of("compose pull")}
    assert pulls["rag-engine"] == ("compose", "--profile", "reranker", "pull")
    assert pulls["agent-os"] == ("compose", "pull")
    _no_env_left(bundle)


def test_이미_env_가_있어도_읽지_않고_그대로_둔다(bundle: Bundle) -> None:
    _write(bundle.root / "rag-engine" / ".env", "POSTGRES_PASSWORD=운영자의-값\n")

    done = bundle.run("offline", "save")

    assert done.code == 0, done.out + done.err
    for call in done.of("compose config"):
        assert call.password != "운영자의-값"
    assert (bundle.root / "rag-engine" / ".env").read_text(encoding="utf-8") == (
        "POSTGRES_PASSWORD=운영자의-값\n"
    )


def test_임베딩_서비스는_주인을_맞춘_뒤_임시_프로젝트_이름으로_띄우고_내린다(
    bundle: Bundle,
) -> None:
    done = bundle.run("offline", "save")

    calls = list(done.calls)
    chown = next(call for call in calls if "chown" in call.args)
    (up,) = done.of("compose up")
    (down,) = done.of("compose down")
    tar = next(call for call in calls if "-cf" in call.args)
    assert "10001:10001" in chown.args
    assert calls.index(chown) < calls.index(up) < calls.index(down) < calls.index(tar)
    assert up.args[1] == "-p"
    project = up.args[2]
    assert project.startswith("agent-os-offline-")
    assert up.args[3:] == ("up", "-d", "--wait", "--wait-timeout", "1800", "embedding")
    assert down.args[1:3] == ("-p", project)
    assert Path(up.cwd) != bundle.root / "rag-engine"
    assert "--numeric-owner" in tar.args
    assert "embedding" in tar.args


def test_모으기의_도구_컨테이너는_도커_로그와_네트워크를_쓰지_않는다(bundle: Bundle) -> None:
    done = bundle.run("offline", "save")

    runs = done.of("run")
    assert runs
    for call in runs:
        assert call.args[1:8] == (
            "--rm",
            "--log-driver",
            "none",
            "--network",
            "none",
            "--pull",
            "never",
        )


def test_이름표에_없는_digest_이미지는_이름을_찍고_아무것도_모으지_않는다(
    bundle: Bundle,
) -> None:
    unknown = "redis@sha256:" + "0" * 64
    _write(bundle.fake_config / "rag-engine.yaml", _config("rag-engine", {"cache": unknown}))

    done = bundle.run("offline", "save")

    assert done.code == 1, f"{done.code} 로 끝났고 부른 것은 {sorted({c.verb for c in done.calls})}"
    assert unknown in done.err
    assert "rag-engine" in done.err
    assert done.of("compose pull") == []
    assert done.of("save") == []
    assert not bundle.collected.exists()
    assert _leftovers(bundle.collected) == []
    _no_env_left(bundle)


def test_모을_폴더가_이미_있으면_건드리지_않는다(bundle: Bundle) -> None:
    _write(bundle.collected / "operator.txt", "있던 것\n")

    done = bundle.run("offline", "save")

    assert done.code == 1
    assert "offline" in done.err
    assert _files(bundle.collected) == ["operator.txt"]
    assert done.of("compose pull") == []


@pytest.mark.parametrize("failing", ["FAKE_PULL_FAILS", "FAKE_UP_FAILS"])
def test_모으다_실패하면_반쯤_찬_폴더를_남기지_않는다(bundle: Bundle, failing: str) -> None:
    pull = "1" if failing == "FAKE_PULL_FAILS" else ""
    up = "1" if failing == "FAKE_UP_FAILS" else ""

    done = bundle.run("offline", "save", FAKE_PULL_FAILS=pull, FAKE_UP_FAILS=up)

    assert done.code == 1
    cause = "이미지를 받지 못했습니다" if failing == "FAKE_PULL_FAILS" else "임베딩 서버가 뜨지"
    assert cause in done.err
    assert not bundle.collected.exists()
    assert _leftovers(bundle.collected) == []
    if failing == "FAKE_UP_FAILS":
        assert done.of("compose down"), "띄우다 만 임베딩 서비스를 내리지 않았다"


def test_받는_PC_가_amd64_가_아니면_아무것도_받지_않는다(bundle: Bundle) -> None:
    done = bundle.run("offline", "save", FAKE_ARCH="arm64")

    assert done.code == 1
    assert "arm64" in done.err
    assert done.of("compose pull") == []
    assert not bundle.collected.exists()


def test_모으는_동안_대상_폴더가_생기면_그_안에_넣지_않고_모은_것을_남긴다(
    bundle: Bundle,
) -> None:
    done = bundle.run("offline", "save", FAKE_DEST_APPEARS="1")

    assert done.code == 1, done.out
    assert _files(bundle.collected) == []
    (kept,) = bundle.collected.parent.glob("offline.*")
    assert _files(kept) == ["SHA256SUMS", "images.tar", "images.tsv", "models.tar"]
    assert kept.name in done.err


def test_임베딩_서비스를_내리지_못하면_남은_프로젝트를_알린다(bundle: Bundle) -> None:
    done = bundle.run("offline", "save", FAKE_UP_FAILS="1", FAKE_DOWN_FAILS="1")

    assert done.code == 1
    (down,) = done.of("compose down")
    assert f"docker compose -p {down.args[2]} down" in done.err


def test_모을_폴더를_부른_자리_기준의_상대_경로로_준다(bundle: Bundle) -> None:
    workdir = bundle.root.parent / "work here"

    done = bundle.run("offline", "save", "옮길 것/", cwd=workdir)

    assert done.code == 0, done.out + done.err
    assert _files(workdir / "옮길 것") == ["SHA256SUMS", "images.tar", "images.tsv", "models.tar"]


# --- 올리기 ----------------------------------------------------------------------------------


def _collect_by_hand(folder: Path) -> str:
    """모으기가 만드는 모양의 폴더를 손으로 차리고 목록 파일의 해시를 준다."""
    _write(folder / "images.tar", "IMAGES\n")
    _write(folder / "models.tar", "MODEL-TAR\n")
    table = "".join(
        "\t".join((*row, "sha256:" + hashlib.sha256(row[3].encode()).hexdigest())) + "\n"
        for row in ROWS
    )
    _write(folder / "images.tsv", table)
    listed = ("images.tar", "images.tsv", "models.tar")
    _write(folder / "SHA256SUMS", "".join(f"{_sha256(folder / n)}  {n}\n" for n in listed))
    return _sha256(folder / "SHA256SUMS")


def _assert_nothing_loaded(bundle: Bundle, done: Done) -> None:
    """이미지를 올리지도 컨테이너를 띄우지도 않고 1 로 끝났다."""
    assert done.code == 1, f"{done.code} 로 끝났고 부른 것은 {sorted({c.verb for c in done.calls})}"
    assert done.of("load") == []
    assert done.of("run") == []
    for side in ("agent-os", "rag-engine"):
        assert not (bundle.root / side / "compose.override.yaml").exists()


def test_올리기는_이미지를_올리고_모델을_놓아_주인을_맞춘다(bundle: Bundle) -> None:
    value = _collect_by_hand(bundle.collected)

    done = bundle.run("offline", "load", "--sha256", value, FAKE_OVERRIDE_OUT="services: {}")

    assert done.code == 0, done.out + done.err
    (load,) = done.of("load")
    assert load.args[1] == "-i"
    assert load.args[2].endswith("/offline/images.tar")
    runs = done.of("run")
    tar = next(call for call in runs if "-xf" in call.args)
    chown = next(call for call in runs if "chown" in call.args)
    assert tar.stdin == "MODEL-TAR\n"
    assert any(arg.endswith("/rag-engine/models:/models") for arg in tar.args)
    assert "--numeric-owner" in tar.args
    assert chown.args[-3:] == ("-R", "10001:10001", "/models")
    calls = list(done.calls)
    assert calls.index(load) < calls.index(tar) < calls.index(chown)
    assert RUNTIME in tar.args, "도구로 부르는 이미지는 표의 serve 줄에서 온다"


def test_올리기는_구성_파일을_읽지_않고_env_를_남기지_않는다(bundle: Bundle) -> None:
    value = _collect_by_hand(bundle.collected)

    done = bundle.run("offline", "load", "--sha256", value)

    assert done.code == 0, done.out + done.err
    assert [call.args for call in done.calls if call.args[0] == "compose"] == [
        ("compose", "version", "--short")
    ]
    _no_env_left(bundle)


def test_올리기는_폴더마다_digest_이미지의_이름만_override_프로그램에_넘긴다(
    bundle: Bundle,
) -> None:
    value = _collect_by_hand(bundle.collected)

    done = bundle.run("offline", "load", "--sha256", value)

    programs = [call for call in done.of("run") if "python" in call.args]
    wanted = [
        dict(a.split("=", 1) for a in call.args[call.args.index("-c") + 2 :]) for call in programs
    ]
    assert sorted(wanted, key=sorted) == sorted(OVERRIDES.values(), key=sorted)
    for call in programs:
        assert "-i" in call.args


def test_override_파일이_없으면_프로그램의_글로_만든다(bundle: Bundle) -> None:
    value = _collect_by_hand(bundle.collected)

    done = bundle.run("offline", "load", "--sha256", value, FAKE_OVERRIDE_OUT="services: {new: 1}")

    assert done.code == 0, done.out + done.err
    for side in ("agent-os", "rag-engine"):
        folder = bundle.root / side
        assert (folder / "compose.override.yaml").read_text(encoding="utf-8") == (
            "services: {new: 1}\n"
        )
        assert [p.name for p in folder.glob("compose.override.yaml.*")] == []


def test_override_파일을_고치면_옛_파일의_사본을_시각이_든_이름으로_남긴다(bundle: Bundle) -> None:
    value = _collect_by_hand(bundle.collected)
    override = bundle.root / "agent-os" / "compose.override.yaml"
    _write(override, "# 운영자의 주석\nservices: {}\n")

    done = bundle.run("offline", "load", "--sha256", value, FAKE_OVERRIDE_OUT="new: 1")

    assert done.code == 0, done.out + done.err
    assert override.read_text(encoding="utf-8") == "new: 1\n"
    (backup,) = override.parent.glob("compose.override.yaml.*")
    assert re.fullmatch(r"compose\.override\.yaml\.\d{8}-\d{6}", backup.name)
    assert backup.read_text(encoding="utf-8") == "# 운영자의 주석\nservices: {}\n"
    # 고친 프로그램에는 운영자의 파일이 표준 입력으로 간다.
    given = [call.stdin for call in done.of("run") if "python" in call.args]
    assert "# 운영자의 주석\nservices: {}\n" in given


def test_override_파일이_이미_맞으면_쓰지_않고_사본도_남기지_않는다(bundle: Bundle) -> None:
    value = _collect_by_hand(bundle.collected)
    override = bundle.root / "rag-engine" / "compose.override.yaml"
    _write(override, "services: {}\n")
    before = override.stat()

    done = bundle.run("offline", "load", "--sha256", value)

    assert done.code == 0, done.out + done.err
    after = override.stat()
    assert (after.st_ino, after.st_mtime_ns) == (before.st_ino, before.st_mtime_ns)
    assert list(override.parent.glob("compose.override.yaml.*")) == []


def test_읽지_못하는_override_파일은_그대로_두고_넣을_줄을_보인_뒤_1_로_끝난다(
    bundle: Bundle,
) -> None:
    value = _collect_by_hand(bundle.collected)
    override = bundle.root / "rag-engine" / "compose.override.yaml"
    _write(override, "services: [\n")

    done = bundle.run(
        "offline",
        "load",
        "--sha256",
        value,
        FAKE_OVERRIDE_FAILS="qdrant",
        FAKE_OVERRIDE_OUT="services: {}",
    )

    assert done.code == 1
    assert override.read_text(encoding="utf-8") == "services: [\n"
    assert list(override.parent.glob("compose.override.yaml.*")) == []
    for service, image in OVERRIDES["rag-engine"].items():
        assert f"  {service}:\n    image: {image}" in done.err
    # 다른 폴더는 마저 맞춘다.
    assert (bundle.root / "agent-os" / "compose.override.yaml").exists()


def test_override_를_쓰지_못하면_넣을_줄을_보이고_임시_파일을_남기지_않는다(
    bundle: Bundle,
) -> None:
    value = _collect_by_hand(bundle.collected)
    # rag-engine 의 override 로 이름을 바꿔 끼우는 일만 실패하게 한다. PATH 의 가짜 mv 가 아니라
    # BASH_ENV 의 셸 함수로 넣는다. 윈도의 Git bin/bash.exe 는 /usr/bin 을 PATH 앞에 끼워 넣어
    # 가짜 실행 파일이 가려졌다.
    fake_mv = bundle.root.parent / "fake-mv.sh"
    _write(
        fake_mv,
        'mv() { [[ "${!#}" == */rag-engine/compose.override.yaml ]] && return 1;'
        ' command mv "$@"; }\n',
    )

    done = bundle.run(
        "offline",
        "load",
        "--sha256",
        value,
        FAKE_OVERRIDE_OUT="services: {}",
        BASH_ENV=fake_mv.as_posix(),
    )

    assert done.code == 1
    for service, image in OVERRIDES["rag-engine"].items():
        assert f"  {service}:\n    image: {image}" in done.err
    assert list((bundle.root / "rag-engine").glob("compose.override.yaml*")) == []
    # 다른 폴더는 마저 맞춘다.
    assert (bundle.root / "agent-os" / "compose.override.yaml").exists()


# --- 올리기 앞의 대조 -------------------------------------------------------------------------


def test_모으기가_끝에_찍은_해시와_올리기가_대조_전에_찍은_값이_같다(bundle: Bundle) -> None:
    saved = bundle.run("offline", "save")
    (printed,) = re.findall(r"목록 파일의 해시: ([0-9a-f]{64})", saved.out)

    done = bundle.run("offline", "load", "--sha256", printed.upper())

    assert done.code == 0, done.out + done.err
    assert f"목록 파일의 해시: {printed}" in done.out


@pytest.mark.parametrize("answer", ["y\n", "예\n", "yes\n"])
def test_같다고_답하면_이어_간다(bundle: Bundle, answer: str) -> None:
    value = _collect_by_hand(bundle.collected)

    done = bundle.run("offline", "load", answer=answer)

    assert done.code == 0, done.out + done.err
    assert done.out.index(value) < done.out.index("같습니까")
    assert done.of("load")


@pytest.mark.parametrize("answer", ["", "\n", "n\n", "아니요\n", "yess\n"])
def test_답이_없거나_다르면_올리지도_실행하지도_않는다(bundle: Bundle, answer: str) -> None:
    _collect_by_hand(bundle.collected)

    done = bundle.run("offline", "load", answer=answer)

    _assert_nothing_loaded(bundle, done)
    assert "같다는 답이 없어" in done.err


def test_옵션의_값이_다르면_묻지_않고_올리지_않는다(bundle: Bundle) -> None:
    value = _collect_by_hand(bundle.collected)

    done = bundle.run("offline", "load", "--sha256", "0" * 64, answer="y\n")

    _assert_nothing_loaded(bundle, done)
    assert "모은 쪽의 값과 다릅니다" in done.err
    assert value in done.out
    assert "같습니까" not in done.out


@pytest.mark.parametrize("broken", ["images.tar", "images.tsv", "models.tar"])
def test_망가진_파일이_있으면_아무것도_올리지_않는다(bundle: Bundle, broken: str) -> None:
    value = _collect_by_hand(bundle.collected)
    with (bundle.collected / broken).open("ab") as file:
        file.write(b"x")

    done = bundle.run("offline", "load", "--sha256", value)

    _assert_nothing_loaded(bundle, done)
    assert f"파일이 목록과 다릅니다: {broken}" in done.err


@pytest.mark.parametrize("extra", ["notes.txt", ".hidden", "sub"])
def test_목록에_없는_것이_있으면_아무것도_올리지_않는다(bundle: Bundle, extra: str) -> None:
    value = _collect_by_hand(bundle.collected)
    if extra == "sub":
        (bundle.collected / extra).mkdir()
    else:
        _write(bundle.collected / extra, "x")

    done = bundle.run("offline", "load", "--sha256", value)

    _assert_nothing_loaded(bundle, done)
    assert f"목록에 없는 것이 폴더에 있습니다: {extra}" in done.err


def test_목록의_파일이_없으면_아무것도_올리지_않는다(bundle: Bundle) -> None:
    value = _collect_by_hand(bundle.collected)
    (bundle.collected / "models.tar").unlink()

    done = bundle.run("offline", "load", "--sha256", value)

    _assert_nothing_loaded(bundle, done)
    assert "목록에 있는 파일이 없습니다: models.tar" in done.err


@pytest.mark.parametrize(
    "line",
    [
        "0" * 64 + "  ../outside",
        "지어낸 줄",
        "",
    ],
)
def test_목록이_폴더_밖을_가리키거나_모양이_다르면_올리지_않는다(bundle: Bundle, line: str) -> None:
    _collect_by_hand(bundle.collected)
    listing = bundle.collected / "SHA256SUMS"
    listing.write_text(listing.read_text(encoding="utf-8") + line + "\n", encoding="utf-8")

    done = bundle.run("offline", "load", "--sha256", _sha256(listing))

    _assert_nothing_loaded(bundle, done)
    assert "줄을 읽지 못했습니다" in done.err


def test_목록에서_세_파일_가운데_하나가_빠지면_올리지_않는다(bundle: Bundle) -> None:
    _collect_by_hand(bundle.collected)
    listing = bundle.collected / "SHA256SUMS"
    lines = listing.read_text(encoding="utf-8").splitlines()
    _write(listing, "".join(f"{line}\n" for line in lines if "images.tsv" not in line))
    (bundle.collected / "images.tsv").unlink()

    done = bundle.run("offline", "load", "--sha256", _sha256(listing))

    _assert_nothing_loaded(bundle, done)
    assert "목록 파일에 images.tsv" in done.err


def test_표의_줄이_모양에_맞지_않으면_올리지_않는다(bundle: Bundle) -> None:
    _collect_by_hand(bundle.collected)
    table = bundle.collected / "images.tsv"
    bad = "\t".join(("agent-os", "serve", "x", "--privileged", "sha256:" + "0" * 64))
    _write(table, table.read_text(encoding="utf-8") + bad + "\n")
    listed = ("images.tar", "images.tsv", "models.tar")
    listing = bundle.collected / "SHA256SUMS"
    _write(listing, "".join(f"{_sha256(bundle.collected / n)}  {n}\n" for n in listed))

    done = bundle.run("offline", "load", "--sha256", _sha256(listing))

    _assert_nothing_loaded(bundle, done)
    assert "표(images.tsv)의 줄" in done.err


def test_모은_폴더가_없으면_1_로_끝난다(bundle: Bundle) -> None:
    done = bundle.run("offline", "load", answer="y\n")

    _assert_nothing_loaded(bundle, done)
    assert "offline" in done.err


def test_올렸는데_이름이_없는_이미지가_있으면_모델을_놓지_않는다(bundle: Bundle) -> None:
    value = _collect_by_hand(bundle.collected)

    done = bundle.run(
        "offline", "load", "--sha256", value, FAKE_MISSING_IMAGES="agent-os-proxy:local"
    )

    assert done.code == 1
    assert "agent-os-proxy:local" in done.err
    assert done.of("run") == []


def test_이미지를_올리지_못하면_1_로_끝난다(bundle: Bundle) -> None:
    value = _collect_by_hand(bundle.collected)

    done = bundle.run("offline", "load", "--sha256", value, FAKE_LOAD_FAILS="1")

    assert done.code == 1
    assert "이미지를 올리지 못했습니다" in done.err
    assert done.of("run") == []


# --- compose.override.yaml 을 고치는 프로그램 -------------------------------------------------


@pytest.fixture
def program(bundle: Bundle) -> str:
    """올리기가 컨테이너의 python 에 넘기는 글. 가짜 docker 가 받은 인자에서 꺼낸다."""
    value = _collect_by_hand(bundle.collected)
    done = bundle.run("offline", "load", "--sha256", value)
    call = next(call for call in done.of("run") if "python" in call.args)
    return call.args[call.args.index("-c") + 1]


def _apply(program: str, source: str, *wanted: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-c", program, *(wanted or ("proxy=agent-os-proxy:local",))],
        input=source,
        capture_output=True,
        text=True,
        encoding="utf-8",
        env={**os.environ, "PYTHONUTF8": "1"},
        timeout=60,
        check=False,
    )


def test_프로그램에_타입_우회가_없다(program: str) -> None:
    # 셸 안의 글은 `tools/check_type_escapes.py` 가 훑지 않는다. 같은 판정을 여기서 건다(원칙 III).
    assert escapes_in(program) == []


def test_빈_입력이면_서비스마다_image_줄을_가진_파일을_낸다(program: str) -> None:
    done = _apply(program, "", "proxy=agent-os-proxy:local", "postgres=agent-os-postgres:local")

    assert done.returncode == 0, done.stderr
    assert done.stdout == (
        "services:\n"
        "  proxy:\n"
        "    image: agent-os-proxy:local\n"
        "  postgres:\n"
        "    image: agent-os-postgres:local\n"
    )


def test_운영자가_더한_항목과_값은_그대로_두고_image_만_더하거나_고친다(program: str) -> None:
    source = (
        "services:\n"
        "  serve:\n"
        "    volumes:\n"
        "      - /srv/plugins:/app/plugins\n"
        "  proxy:\n"
        "    image: agent-os-proxy:old\n"
        "    ports:\n"
        "      - 22:22\n"
        "    environment:\n"
        "      FLAG: on\n"
        "      QUOTED: 'yes'\n"
    )

    done = _apply(program, source, "proxy=agent-os-proxy:local", "postgres=agent-os-postgres:local")

    assert done.returncode == 0, done.stderr
    # YAML 1.1 로 값을 만들었다 다시 적으면 22:22 는 1342 가, on 은 true 가 된다.
    assert "- 22:22" in done.stdout
    assert "FLAG: on" in done.stdout
    assert "QUOTED: 'yes'" in done.stdout
    assert "/srv/plugins:/app/plugins" in done.stdout
    assert "agent-os-proxy:old" not in done.stdout
    services = yaml.load(done.stdout, Loader=yaml.BaseLoader)["services"]
    assert list(services) == ["serve", "proxy", "postgres"]
    assert services["proxy"]["image"] == "agent-os-proxy:local"
    assert services["postgres"] == {"image": "agent-os-postgres:local"}


def test_이미_맞으면_아무것도_내지_않는다(program: str) -> None:
    done = _apply(program, "# 주석\nservices:\n  proxy:\n    image: agent-os-proxy:local\n")

    assert (done.returncode, done.stdout) == (0, ""), done.stderr


@pytest.mark.parametrize("source", ["services:\n  proxy:\n", "services:\n", "# 주석뿐\n"])
def test_비어_있는_자리는_채운다(program: str, source: str) -> None:
    done = _apply(program, source)

    assert done.returncode == 0, done.stderr
    assert yaml.safe_load(done.stdout) == {"services": {"proxy": {"image": "agent-os-proxy:local"}}}


def test_별칭으로_함께_쓰는_묶음은_다른_서비스까지_바꾸지_않는다(program: str) -> None:
    source = "services:\n  proxy: &shared\n    read_only: true\n  other: *shared\n"

    done = _apply(program, source)

    assert done.returncode == 0, done.stderr
    assert yaml.safe_load(done.stdout)["services"] == {
        "proxy": {"read_only": True, "image": "agent-os-proxy:local"},
        "other": {"read_only": True},
    }


def test_Compose_의_태그가_든_파일도_그대로_둔_채_고친다(program: str) -> None:
    done = _apply(program, "services:\n  serve:\n    ports: !reset []\n")

    assert done.returncode == 0, done.stderr
    assert "ports: !reset []" in done.stdout


def test_병합_키로_들어온_서비스는_덮지_않고_읽지_못한_것으로_친다(program: str) -> None:
    # `<<` 로 들어온 proxy 위에 새 proxy 를 쓰면 그 안의 다른 항목이 사라진다.
    source = "x-base: &base\n  proxy:\n    read_only: true\nservices:\n  <<: *base\n"

    done = _apply(program, source)

    assert (done.returncode, done.stdout) == (1, ""), done.stderr


@pytest.mark.parametrize(
    "source",
    [
        "services: [\n",
        "- 목록\n",
        "services: 글자\n",
        "services:\n  proxy: 글자\n",
        "services: {}\n---\nservices: {}\n",
        "services:\n\tproxy: {}\n",
    ],
)
def test_읽지_못하는_파일은_1_로_끝나고_아무것도_내지_않는다(program: str, source: str) -> None:
    done = _apply(program, source)

    assert (done.returncode, done.stdout) == (1, ""), done.stderr
    assert done.stderr


def test_오류_글에_파일의_내용을_싣지_않는다(program: str) -> None:
    done = _apply(program, "services:\n  proxy:\n    environment: secret-7f3a: [\n")

    assert done.returncode == 1
    assert "secret-7f3a" not in done.stderr
    assert "번째 줄" in done.stderr
