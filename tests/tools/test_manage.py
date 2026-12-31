"""통합 배포의 관리 명령(`deploy/reference/manage.sh`)의 켜기, 끄기, 상태 보기, 처음 채우기
돕기를 가짜 docker 로 본다.

임시 폴더에 두 묶음의 폴더를 차리고(Agent OS 쪽은 `deploy/standalone/` 의 진짜 파일) 스크립트를
불러, 쓰인 파일과 가짜 docker 의 기록과 화면의 글과 종료 코드를 본다. 가짜 docker 는 `PATH` 앞에
놓인 bash 스크립트다. 윈도의 Git Bash 에서도 진짜 `docker.exe` 대신 불렸다(2026-12-31, 티켓 03
일지의 윈도 확인, 손으로 봤다). 검색 토큰 잇기의 시험(`test_manage_search.py`)도 이 가짜를 쓰며,
그 호출(`compose run`·`exec`, `ps --status running`)의 답은 지은 글이다. 진짜 Docker 로 본 것은
`.scratch/deploy-package/probes/link_search_real/` 이다.

가짜가 돌려주는 답 가운데 진짜 Docker 의 출력을 옮긴 것은 이렇다(2026-12-31, Docker Engine
29.10.2, Compose 5.8.1, 리눅스). 아래 넷은 손으로 받았다. `docker version --format
'{{.Server.Version}}'` 와 `docker compose version --short` 의 판 번호 한 줄, 없는 네트워크의
`network inspect`(표준 출력 `[]`, 오류 글 `Error response from daemon: network … not found`,
종료 1), 만든 네트워크의 ID 한 줄, 데몬에 닿지 못할 때의 `failed to connect to the docker API …`
와 종료 1 이다. 컨테이너의 `inspect` 줄과 서비스 이름, 잇는 네트워크의 컨테이너 이름도 진짜
두 묶음에서 받은 것이다(아래 `AGENT_OS_ROWS` 의 주석). 나머지(있는 네트워크의 이름 없는
`inspect`, 실패하는 `network create`·`compose up`·`compose down`·`compose config`, Compose
플러그인이 없을 때, `compose ps -q` 의 컨테이너 ID, 이름을 묻는 `network inspect` 가 네트워크가
없을 때, `run` 의 답)은 지은 글이다. 스크립트는 지은 글의 내용으로 판정하지 않는다. `openssl
rand -hex 32` 의 답은 진짜처럼 16진수 64자 한 줄이되 `c0ffee` 로 시작해 시험이 그 값을 화면과
인자에서 찾는다. 위젯 테스트 페이지의 키를 만드는 호출은 키 파일이 없으면 지어낸 개인 키를 쓰고
`created` 한 줄을 낸 뒤 공개 키를 낸다. 스크립트가 컨테이너 안에서 하는 복사와 주인 맞추기는 가짜가
하지 않는다. 인증서를 놓는 글과 키를 만드는 글은 임시 폴더에서 따로 돌려 본다(주인 바꾸기는 가린다).

모델 파일을 읽고 쓰는 컨테이너의 호출만은 흉내 내지 않는다. 가짜 docker 가 스크립트의 파이썬 글을
시험의 파이썬으로 돌리고, 플러그인 볼륨 자리에 임시 폴더(`Bundle.plugins`)를 준다. 그래서 서버가
모델 파일을 읽는 코드가 실제로 판정하고, 시험은 쓰인 파일을 그 코드로 다시 읽는다. 컨테이너의
사용자(10001)와 읽기 전용 루트는 진짜 Docker 의 확인이 본다(`probes/setup_model_real/`).

못 보는 것: 진짜 Compose 가 `.env` 의 `COMPOSE_FILE` 을 읽어 잇는 파일을 싣는 것, 두 서버가 서로
닿는 것, 컨테이너 안에서 놓인 파일의 주인과 serve 이미지의 openssl. 진짜 Docker 로 본 것은
`.scratch/deploy-package/probes/` 의 `up_real/`, `stop_status_real/`, `setup_real/` 이고, 끝까지는
통합 배포 시험이 본다. 서버에서 부르는 다른 프로그램(`cp`, `mv`, `chmod`, `readlink` 같은)의
인자에 비밀이 실리는지는 가짜 docker 가 보지 못해 리뷰가 본다.
"""

from __future__ import annotations

import datetime
import os
import re
import shutil
import signal
import stat
import subprocess
import sys
import time
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

import pytest
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID
from tests.adapters.fake_model_server import FakeModelServer

from agent_os.adapters.filesystem import FilesystemPlugins
from agent_os.sdk import PluginKind, PluginManifest, PluginName

ROOT = Path(__file__).resolve().parents[2]
REFERENCE = ROOT / "deploy" / "reference"
STANDALONE = ROOT / "deploy" / "standalone"
NETWORK = "agent-os-doc-search"


def _public_key() -> str:
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048).public_key()
    pem = key.public_bytes(
        serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
    )
    return pem.decode("ascii")


# 가짜 docker 가 위젯 테스트 페이지의 키를 만들며 내는 공개 키(컨테이너의 `openssl pkey -pubout`).
PUBLIC_KEY = _public_key()
# 가짜가 개인 키 파일에 쓰는 글. 화면과 docker 의 인자와 사이트 파일에 나오면 안 된다.
PRIVATE_KEY = "-----BEGIN PRIVATE KEY-----\nportal-private-secret-9e1b\n-----END PRIVATE KEY-----"

# 시험이 지어낸 비밀 값. 화면의 글과 docker 의 인자 어디에도 나오면 안 된다.
SECRETS = ("aos-db-secret-1f9c", "widget-db-secret-77ab", "sk-model-key-42", "rag-db-secret-0d3e")

AGENT_OS_ENV = f"""# Agent OS 의 설정. 주석과 빈 줄은 그대로 남아야 한다.
AGENT_OS_VERSION=0.1.0
AGENT_OS_NAMESPACE=njh6803
AGENT_OS_MODEL=model-server

AGENT_OS_DATABASE_PASSWORD={SECRETS[0]}
WIDGET_ADMIN_DATABASE_PASSWORD={SECRETS[1]}
ANTHROPIC_API_KEY={SECRETS[2]}
# COMPOSE_FILE=주석은 맡은 줄이 아니다
"""

SEARCH_ENV = f"""RAG_ALLOWED_HOSTS=server.example.com,rag-engine
POSTGRES_PASSWORD={SECRETS[3]}
"""

# 문서 검색 서버 0.1.0-rc.7 의 `.env.example` 에서 관리 명령이 만지는 줄과 그 이웃만 옮긴 것이다.
# 포트 줄은 진짜 양식도 주석이다.
SEARCH_ENV_EXAMPLE = """# 단독 compose 의 설정.
RAG_ENGINE_NAMESPACE=njh6803
RAG_ENGINE_VERSION=0.1.0-rc.7

RAG_ALLOWED_HOSTS=
POSTGRES_PASSWORD=
QDRANT_API_KEY=

# RAG_ENGINE_API_PORT=443
# RAG_ENGINE_API_BIND=0.0.0.0
# RAG_ENGINE_ADMIN_PORT=8443
"""

IMAGE = "example-ns/agent-os-runtime:0.1.0"

# 모델 서버의 주소와 모델 이름. `bundle` 에는 이 값의 모델 파일이 이미 있다(앞선 setup 이 둔 것).
MODEL_URL = "http://10.0.0.5:8000/v1"
MODEL_ID = "local/gemma-4"
MODEL_FILE = f"""schema_version = "1"
kind = "model"
name = "model-server"
version = "0.1.0"
provider = "openai-compatible"
model_id = "{MODEL_ID}"
base_url = "{MODEL_URL}"
"""

# 상태 보기가 컨테이너마다 읽는 칸. 차례는 서비스, `compose run` 으로 띄운 것인지, 상태, 종료 코드,
# 재시작 정책, 상태 확인의 결과(상태 확인이 없으면 빈 칸)다.
INSPECT_FORMAT = (
    '{{index .Config.Labels "com.docker.compose.service"}}|'
    '{{index .Config.Labels "com.docker.compose.oneoff"}}|'
    "{{.State.Status}}|{{.State.ExitCode}}|{{.HostConfig.RestartPolicy.Name}}|"
    "{{with .State.Health}}{{.Status}}{{end}}"
)

# 진짜 두 묶음을 띄웠을 때 위 형식으로 받은 줄이다(2026-12-31, Docker Engine 29.10.2, Compose
# 5.8.1, `.scratch/deploy-package/probes/stop_status_real/` 이 같은지 본다).
AGENT_OS_ROWS = (
    "admin|False|running|0|unless-stopped|healthy",
    "migrate|False|exited|0|no|",
    "portal|False|running|0|unless-stopped|healthy",
    "postgres|False|running|0|unless-stopped|healthy",
    "proxy|False|running|0|unless-stopped|",
    "serve|False|running|0|unless-stopped|healthy",
    "widget|False|running|0|unless-stopped|healthy",
    "widget-admin|False|running|0|unless-stopped|healthy",
    "widget-admin-migrate|False|exited|0|no|",
    "widget-admin-postgres|False|running|0|unless-stopped|healthy",
    "widget-admin-ui|False|running|0|unless-stopped|healthy",
    "worker|False|running|0|unless-stopped|",
)
SEARCH_ROWS = (
    "admin|False|running|0|unless-stopped|healthy",
    "embedding|False|running|0|unless-stopped|healthy",
    "migrate|False|exited|0|no|",
    "postgres|False|running|0|unless-stopped|healthy",
    "proxy|False|running|0|unless-stopped|healthy",
    "qdrant|False|running|0|unless-stopped|healthy",
    "server|False|running|0|unless-stopped|healthy",
    "worker|False|running|0|unless-stopped|",
)
NETWORK_NAMES = "agent-os-worker-1 agent-os-serve-1 rag-engine-server-1 "

# 문서 검색 서버가 만드는 진단 묶음의 이름(그 안내 17절의 예시 꼴).
DIAG_NAME = "rag-engine-diag-20261231T000000Z-command.json"
# 컨테이너 로그처럼 보이는 글. 가짜 docker 가 표준 오류로 내고, 진단 폴더에는 없어야 한다.
LOG_LINE = '{"level":"info","question":"방문자의 질문 log-7c1d","client":"203.0.113.7"}'

# 가짜 docker. 부른 자리(폴더 이름), 셸에 남은 COMPOSE_FILE, 그때 `.env` 의 COMPOSE_FILE 줄,
# 표준 입력과 인자를 NUL 로 나눠 적는다. 답은 FAKE_* 환경 변수가 정한다.
FAKE_DOCKER = r"""#!/usr/bin/env bash
seen=""
if [[ -f .env ]]; then
  while IFS= read -r line || [[ -n $line ]]; do
    [[ $line == COMPOSE_FILE=* ]] && seen=$line
  done <.env
fi
input=""
[[ -t 0 ]] || IFS= read -r -d '' input || true
printf '%s\0' "${PWD##*/}" "${COMPOSE_FILE-unset}" "$seen" "$input" "$#" "$@" >>"$FAKE_DOCKER_LOG"
folder=${PWD##*/}

case "$1" in
  version)
    if [[ -n ${FAKE_DAEMON_DOWN-} ]]; then
      echo "failed to connect to the docker API at unix:///var/run/docker.sock" >&2
      exit 1
    fi
    echo "${FAKE_ENGINE_VERSION-29.10.2}"
    ;;
  inspect)
    # 컨테이너의 inspect 는 진짜 Docker 에서 받아 본 형식 하나만 안다. 다른 형식이면 모른다.
    if [[ $2 != --format || $3 != "$FAKE_INSPECT_FORMAT" ]]; then
      echo "가짜 docker 가 모르는 inspect 형식: $*" >&2
      exit 64
    fi
    shift 3
    for id in "$@"; do
      mapfile -t rows <"$FAKE_STATE/rows-${id%.*}"
      echo "${rows[${id##*.}]}"
    done
    ;;
  network)
    case "$2" in
      inspect)
        if [[ $3 == --format ]]; then
          if [[ -f $FAKE_STATE/network ]]; then
            echo "$(<"$FAKE_STATE/network")"
          else
            echo
            echo "Error response from daemon: network $5 not found" >&2
            exit 1
          fi
        elif [[ -n ${FAKE_NETWORK_EXISTS-} ]]; then
          echo '[{}]'
        else
          echo '[]'
          echo "Error response from daemon: network $3 not found" >&2
          exit 1
        fi
        ;;
      create)
        if [[ -n ${FAKE_CREATE_FAILS-} ]]; then
          echo "Error response from daemon: 지어낸 실패" >&2
          exit 1
        fi
        echo fab8a17c4c117714f1681282bf89cf734b5bbc827ddc37ebcb58ff5d4cb833f3
        ;;
      *) echo "가짜 docker 가 모르는 호출: $*" >&2; exit 64 ;;
    esac
    ;;
  run)
    if [[ " $* " == *",target=/keys "* ]]; then
      if [[ -n ${FAKE_KEY_FAILS-} ]]; then
        echo "docker: Error response from daemon: 지어낸 실패" >&2
        exit 125
      fi
      for arg in "$@"; do
        [[ $arg == *,target=/keys ]] || continue
        source=${arg#*source=}
        source=${source%\",target=/keys}
        [[ -f $source/portal.pem ]] && continue
        printf '%s\n' "$FAKE_PRIVATE_KEY" >"$source/portal.pem"
        echo created
      done
      printf '%s' "$FAKE_PUBLIC_KEY"
    elif [[ " $* " == *" rand -hex 32 "* ]]; then
      if [[ -n ${FAKE_OPENSSL_FAILS-} ]]; then
        echo "docker: Error response from daemon: 지어낸 실패" >&2
        exit 125
      fi
      n=0
      [[ ! -f $FAKE_DOCKER_LOG.count ]] || read -r n <"$FAKE_DOCKER_LOG.count"
      echo $((n + 1)) >"$FAKE_DOCKER_LOG.count"
      if [[ $((n + 1)) == "${FAKE_OPENSSL_FAILS_AT-}" ]]; then
        echo "docker: Error response from daemon: 지어낸 실패" >&2
        exit 125
      fi
      printf 'c0ffee%058x\n' $((n + 1))
    elif [[ -n ${FAKE_PLACE_FAILS-} ]]; then
      echo "docker: Error response from daemon: 지어낸 bind 실패" >&2
      exit 125
    fi
    ;;
  compose)
    if [[ $2 == --profile ]]; then
      [[ $3 == '*' ]] || { echo "모르는 프로필: $*" >&2; exit 64; }
      set -- compose "${@:4}"
    fi
    case "$2" in
      version)
        if [[ -n ${FAKE_NO_COMPOSE-} ]]; then
          echo "docker: 'compose' is not a docker command." >&2
          exit 1
        fi
        echo "${FAKE_COMPOSE_VERSION-5.8.1}"
        ;;
      exec)
        # 문서 검색 서버의 살아 있는 읽기 토큰은 server-token 파일이고, serve 가 받은 값은
        # serve-env 파일이다(`up` 이 그때의 `.env` 에서 옮긴다).
        if [[ "$3 $4 $5 $6 $7" == "-T server rag-engine create-reader-token agent-os" ]]; then
          if [[ -n ${FAKE_TOKEN_EXIT-} ]]; then
            echo "지어낸 토큰 명령의 거절" >&2
            exit "$FAKE_TOKEN_EXIT"
          fi
          if [[ -f $FAKE_STATE/server-token && ${8-} != --replace ]]; then
            echo "이름 agent-os 의 읽기 토큰이 이미 있어 아무것도 바꾸지 않았습니다" >&2
            exit 1
          fi
          echo "지어낸 토큰 명령의 안내" >&2
          n=0
          [[ ! -f $FAKE_STATE/token-count ]] || read -r n <"$FAKE_STATE/token-count"
          echo $((n + 1)) >"$FAKE_STATE/token-count"
          token=${FAKE_TOKEN_OUTPUT-rag_token-made-$((n + 1))}
          echo "$token" >"$FAKE_STATE/server-token"
          echo "$token"
        elif [[ "$3 $4 $5 $6" == "-T serve python -c" && $8 == check ]]; then
          value=""
          [[ ! -f $FAKE_STATE/serve-env ]] || value=$(<"$FAKE_STATE/serve-env")
          if [[ -n ${FAKE_CHECK_FAILS-} ]]; then
            echo "Traceback: Illegal header value $value" >&2
            exit 1
          fi
          live=""
          [[ ! -f $FAKE_STATE/server-token ]] || live="Bearer $(<"$FAKE_STATE/server-token")"
          if [[ -n ${FAKE_ANSWER-} ]]; then
            echo "$FAKE_ANSWER"
          elif [[ -n $live && $value == "$live" ]]; then
            echo 200
          else
            echo 401
          fi
        else
          echo "모르는 호출: $*" >&2
          exit 64
        fi
        ;;
      up)
        if [[ $folder == agent-os && -f .env ]]; then
          while IFS= read -r line || [[ -n $line ]]; do
            [[ $line != DOC_SEARCH_AUTHORIZATION=* ]] ||
              printf '%s' "${line#*=}" >"$FAKE_STATE/serve-env"
          done <.env
        fi
        # 진짜 Compose 처럼 Ctrl-C 를 받아 스스로 130 으로 끝난다. 신호는 그룹 전체에 간다.
        if [[ -n ${FAKE_INTERRUPT-} ]]; then
          trap '' INT
          kill -INT 0
          exit 130
        fi
        if [[ " ${FAKE_UP_FAILS-} " == *" ${PWD##*/} "* ]]; then
          echo "지어낸 up 실패" >&2
          exit 1
        fi
        [[ $3 != --no-start ]] || echo "$FAKE_LOG_LINE" >&2
        ;;
      run)
        # serve 의 파이썬을 바꿔 부르는 것은 모델 서버 잇기와 검색 토큰 잇기의 일회용 컨테이너다.
        # 나머지 `run` 은 백업과 진단이다.
        if [[ $6 == --entrypoint ]]; then
          head="$3 $4 $5 $6 $7 $8 $9"
          if [[ $head != "--rm --no-deps -T --entrypoint python serve -c" ]]; then
            echo "모르는 호출: $*" >&2
            exit 64
          fi
          # 검색 토큰 잇기가 `.env` 를 고치기 전에 serve 의 설정으로 프록시를 보는 일회용 컨테이너.
          if [[ ${11} == judge ]]; then
            if [[ -n ${FAKE_JUDGE_FAILS-} ]]; then
              echo "지어낸 run 실패: ${FAKE_JUDGE_FAILS}" >&2
              exit 1
            fi
            echo "${FAKE_JUDGE-direct}"
            exit 0
          fi
          if [[ $# != 14 ]]; then
            echo "모르는 호출: $*" >&2
            exit 64
          fi
          if [[ " ${FAKE_MODEL_FAILS-} " == *" ${11} "* ]]; then
            echo "docker: Error response from daemon: 지어낸 실패" >&2
            exit 125
          fi
          # 볼륨 자리(/app/plugins)만 임시 폴더로 바꾼다. 컨테이너의 파이썬처럼 UTF-8 로 읽고 쓴다.
          [[ ${12} == /app/plugins ]] || { echo "모르는 자리: $*" >&2; exit 64; }
          # 윈도의 파이썬은 줄 끝에 \r 을 붙인다. 컨테이너(리눅스)의 답처럼 지운다.
          printf '%s' "$input" |
            "$FAKE_PYTHON" -I -X utf8 -c "${10}" "${11}" "$FAKE_STATE/plugins" "${13}" "${14}" |
            tr -d '\r'
          exit "${PIPESTATUS[1]}"
        fi
        # 진짜 진단 명령은 점검 결과 사이에 서버의 로그 줄을 섞어 표준 오류로 낸다.
        echo "$FAKE_LOG_LINE" >&2
        [[ "$3 $4 $5" == "--rm --no-deps -T" ]] || { echo "모르는 호출: $*" >&2; exit 64; }
        if [[ " ${FAKE_RUN_FAILS-} " == *" $6 "* ]]; then
          echo "지어낸 $6 실패" >&2
          exit 1
        fi
        serve="serve agent-os backup create --plugins-root /app/plugins"
        serve+=" --traces /data/traces --backups /data/backups"
        widget="widget-admin widget-admin backup create --backups /data/backups"
        case "${*:6}" in
          "$serve") echo "백업을 만들었다: agent-os-20261231" ;;
          "$widget") echo "백업을 만들었다: widget-admin-20261231" ;;
          "server rag-engine backup create") echo rag-engine-20261231T000000Z-command.backup ;;
          "server rag-engine diag create") echo "$FAKE_DIAG_NAME" ;;
          *) echo "모르는 호출: $*" >&2; exit 64 ;;
        esac
        ;;
      cp)
        if [[ $# != 4 || $3 != "server:/diag/$FAKE_DIAG_NAME" ]]; then
          echo "모르는 호출: $*" >&2
          exit 64
        fi
        echo "$FAKE_LOG_LINE" >&2
        if [[ -n ${FAKE_CP_FAILS-} ]]; then
          printf '%s' '{"반쯤' >"$4"
          echo "지어낸 cp 실패" >&2
          exit 1
        fi
        printf '%s' '{"checks":[]}' >"$4"
        chmod 600 "$4"
        ;;
      down)
        if [[ " ${FAKE_DOWN_FAILS-} " == *" $folder "* ]]; then
          echo "지어낸 down 실패" >&2
          exit 1
        fi
        ;;
      config)
        if [[ "$*" != "compose config --services" && "$*" != "compose config -q" ]]; then
          echo "모르는 호출: $*" >&2
          exit 64
        fi
        if [[ " ${FAKE_CONFIG_FAILS-} " == *" $folder "* ]]; then
          # 진짜 Compose 의 `.env` 오류 글은 그 줄의 내용을 실을 수 있다(어림).
          echo "failed to read .env: ${FAKE_CONFIG_ERROR-}" >&2
          exit 1
        fi
        [[ $3 == -q ]] || echo "$(<"$FAKE_STATE/services-$folder")"
        ;;
      ps)
        # 설정을 읽지 못하는 Compose 는 ps 도 실패한다.
        if [[ " ${FAKE_CONFIG_FAILS-} " == *" $folder "* ]]; then
          echo "failed to read .env: ${FAKE_CONFIG_ERROR-}" >&2
          exit 1
        fi
        # `ps -q <서비스>` 는 떠 있는 것의 ID 다. FAKE_STOPPED 에 `폴더/서비스` 가 있으면 비어 있다.
        if [[ $# == 4 && $3 == -q ]]; then
          [[ " ${FAKE_STOPPED-} " == *" $folder/$4 "* ]] || echo "$folder.$4"
          exit 0
        fi
        mapfile -t rows <"$FAKE_STATE/rows-$folder"
        if [[ "$3 $4 $5" == "-q --status running" ]]; then
          for index in "${!rows[@]}"; do
            IFS='|' read -r name _ state _ <<<"${rows[index]}"
            [[ $name != "$6" || $state != running ]] || echo "$folder.$index"
          done
          exit 0
        fi
        [[ "$*" == "compose ps -a -q" ]] || { echo "모르는 호출: $*" >&2; exit 64; }
        for index in "${!rows[@]}"; do
          echo "$folder.$index"
        done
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

    folder: str
    exported_compose_file: str
    env_line: str
    stdin: str
    args: tuple[str, ...]


@dataclass(frozen=True)
class Done:
    code: int
    out: str
    err: str
    calls: tuple[Call, ...]

    @property
    def ups(self) -> list[Call]:
        return [call for call in self.calls if call.args[:2] == ("compose", "up")]

    @property
    def runs(self) -> list[Call]:
        return [call for call in self.calls if call.args[0] == "run"]


def _bash() -> str:
    """윈도에서는 Git 의 bash 를, 리눅스에서는 PATH 의 bash 를 쓴다."""
    for candidate in (r"C:\Program Files\Git\bin\bash.exe", shutil.which("bash")):
        if candidate and Path(candidate).exists():
            return candidate
    raise AssertionError("bash 를 찾지 못했다")


def _shell_path(path: Path) -> str:
    """bash 가 그 폴더를 부르는 이름. 윈도의 Git Bash 는 임시 폴더를 `/tmp/…` 로 부른다."""
    done = subprocess.run(
        [_bash(), "-c", 'cd -- "$1" && pwd', "_", path.as_posix()],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=120,
        check=True,
    )
    return done.stdout.rstrip("\n")


def _write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8", newline="\n")


@dataclass(frozen=True)
class Bundle:
    """임시 폴더에 차린 통합 배포의 묶음."""

    root: Path

    @property
    def agent_os_env(self) -> Path:
        return self.root / "agent-os" / ".env"

    @property
    def search_env(self) -> Path:
        return self.root / "rag-engine" / ".env"

    @property
    def state(self) -> Path:
        """가짜 docker 가 `status` 에 돌려줄 서비스, 컨테이너, 네트워크의 모습."""
        return self.root.parent / "docker-state"

    @property
    def plugins(self) -> Path:
        """가짜 docker 가 Agent OS 의 플러그인 볼륨 자리로 쓰는 폴더."""
        return self.state / "plugins"

    @property
    def model_file(self) -> Path:
        return self.plugins / "models" / "model-server" / "plugin.toml"

    def services(self, side: str, *names: str) -> None:
        """폴더 `side` 의 지금 설정으로 Compose 가 띄우는 서비스."""
        _write(self.state / f"services-{side}", "".join(f"{name}\n" for name in names))

    def containers(self, side: str, *rows: str) -> None:
        _write(self.state / f"rows-{side}", "".join(f"{row}\n" for row in rows))

    def change(self, side: str, service: str, row: str) -> None:
        """서비스 하나의 컨테이너 줄을 바꾼다. 빈 글이면 그 컨테이너가 없다."""
        rows = (self.state / f"rows-{side}").read_text(encoding="utf-8").splitlines()
        kept = [line for line in rows if line.split("|")[0] != service]
        assert len(kept) == len(rows) - 1, f"{service} 의 줄이 하나가 아니다"
        self.containers(side, *kept, *([row] if row else []))

    def run(
        self,
        *args: str,
        cwd: Path | None = None,
        new_group: bool = False,
        terminal: int | None = None,
        **fake: str,
    ) -> Done:
        """`manage.sh` 를 다른 폴더에서 상대 경로로 부른다. `fake` 는 가짜 docker 의 답을 정한다.
        `terminal` 은 표준 입력으로 줄 가짜 터미널의 파일 번호다."""
        workdir = cwd if cwd is not None else self.root.parent / "elsewhere"
        workdir.mkdir(exist_ok=True)
        script = os.path.relpath(self.root / "manage.sh", workdir).replace(os.sep, "/")
        bin_dir = self.root.parent / "fake-bin"
        log = self.root.parent / "docker-calls"
        log.unlink(missing_ok=True)
        env = dict(os.environ)
        env["PATH"] = str(bin_dir) + os.pathsep + env["PATH"]
        env["FAKE_DOCKER_LOG"] = log.as_posix()
        env["FAKE_STATE"] = self.state.as_posix()
        env["FAKE_INSPECT_FORMAT"] = INSPECT_FORMAT
        env["FAKE_PUBLIC_KEY"] = PUBLIC_KEY
        env["FAKE_PRIVATE_KEY"] = PRIVATE_KEY
        env["FAKE_DIAG_NAME"] = DIAG_NAME
        env["FAKE_LOG_LINE"] = LOG_LINE
        env["FAKE_PYTHON"] = Path(sys.executable).as_posix()
        # 시험을 돌리는 셸에 남은 값이 키로 읽히지 않게 한다.
        env.pop("MODEL_SERVER_API_KEY", None)
        env.update(fake)
        process = subprocess.run(
            [_bash(), script, *args],
            cwd=workdir,
            env=env,
            stdin=subprocess.DEVNULL if terminal is None else terminal,
            capture_output=True,
            text=True,
            encoding="utf-8",
            # 윈도의 Git Bash 에서 coreutils 의 오류 글에는 UTF-8 이 아닌 바이트가 섞였다. 단언하는
            # 글은 스크립트가 낸 UTF-8 이라 나머지는 대체 문자로 읽는다.
            errors="replace",
            timeout=120,
            check=False,
            start_new_session=new_group,
        )
        return Done(process.returncode, process.stdout, process.stderr, _read_calls(log))


def _read_calls(log: Path) -> tuple[Call, ...]:
    if not log.exists():
        return ()
    fields = log.read_text(encoding="utf-8").split("\0")[:-1]
    calls: list[Call] = []
    while fields:
        folder, exported, env_line, stdin, count = fields[:5]
        end = 5 + int(count)
        calls.append(Call(folder, exported, env_line, stdin, tuple(fields[5:end])))
        fields = fields[end:]
    return tuple(calls)


@pytest.fixture
def bundle(tmp_path: Path) -> Bundle:
    # 폴더 이름의 빈칸과 한글은 스크립트의 따옴표 빠짐을 드러낸다.
    root = tmp_path / "통합 배포 묶음"
    shutil.copytree(STANDALONE, root / "agent-os")
    shutil.copytree(REFERENCE / "join", root / "join")
    shutil.copy(REFERENCE / "manage.sh", root / "manage.sh")
    # 판을 낼 때처럼 양식의 판 번호와 이름공간을 채운다.
    example = root / "agent-os" / ".env.example"
    filled = example.read_text(encoding="utf-8")
    filled = filled.replace("@AGENT_OS_VERSION@", "0.1.0")
    _write(example, filled.replace("@AGENT_OS_NAMESPACE@", "example-ns"))
    _write(root / "agent-os" / ".env", AGENT_OS_ENV)
    _write(root / "rag-engine" / "compose.yaml", "name: rag-engine\n")
    _write(root / "rag-engine" / ".env.example", SEARCH_ENV_EXAMPLE)
    _write(root / "rag-engine" / ".env", SEARCH_ENV)
    (root / "rag-engine" / "tls").mkdir()
    (root / "rag-engine" / "models").mkdir()
    shutil.copy(REFERENCE / "rag-engine.lock", root / "rag-engine.lock")
    fake = tmp_path / "fake-bin" / "docker"
    _write(fake, FAKE_DOCKER)
    fake.chmod(0o755)
    bundle = Bundle(root)
    for side, rows in (("agent-os", AGENT_OS_ROWS), ("rag-engine", SEARCH_ROWS)):
        # `config --services` 의 차례는 정해져 있지 않아, 거꾸로 돌려준다.
        bundle.services(side, *reversed(_names(rows)))
        bundle.containers(side, *rows)
    _write(bundle.state / "network", NETWORK_NAMES + "\n")
    _write(bundle.model_file, MODEL_FILE)
    return bundle


def _compose_file_lines(env: Path) -> list[str]:
    return [
        line
        for line in env.read_text(encoding="utf-8").splitlines()
        if line.startswith("COMPOSE_FILE=")
    ]


# --- 부르는 법 ------------------------------------------------------------------------------


@pytest.mark.parametrize("args", [(), ("help",)])
def test_하위_명령이_없거나_help_면_쓰임새를_찍고_docker_를_부르지_않는다(
    bundle: Bundle, args: tuple[str, ...]
) -> None:
    done = bundle.run(*args)

    assert done.code == 0, done.err
    assert "bash manage.sh <하위 명령>" in done.out
    assert "up" in done.out
    assert done.calls == ()


def test_쓰임새에는_지금_되는_하위_명령만_있다(bundle: Bundle) -> None:
    listed = {
        line.split()[0]
        for line in bundle.run("help").out.splitlines()
        if line.startswith("  ") and not line.startswith("   ")
    }

    served = {"setup", "up", "down", "status", "link-search", "backup", "diag", "offline", "help"}
    assert listed == served


@pytest.mark.parametrize(
    "args",
    [
        ("start",),
        ("up", "지금"),
        ("down", "-v"),
        ("status", "agent-os"),
        ("help", "up"),
        ("backup", "지금"),
        ("diag", "-v"),
        ("diag", "a", "b"),
        ("diag", ""),
        ("link-search", "agent-os"),
        ("link-search", "--replace", "--replace"),
    ],
)
def test_모르는_하위_명령과_남는_인자는_2_로_끝난다(bundle: Bundle, args: tuple[str, ...]) -> None:
    done = bundle.run(*args)

    assert done.code == 2
    assert "bash manage.sh help" in done.err
    assert done.calls == ()


# --- 켜기의 차례 ----------------------------------------------------------------------------


def test_켜기는_네트워크를_만든_뒤_문서_검색_서버와_Agent_OS_를_차례로_띄운다(
    bundle: Bundle,
) -> None:
    done = bundle.run("up")

    assert done.code == 0, done.out + done.err
    create = ("network", "create", "--ipv6=false", NETWORK)
    commands = [call.args for call in done.calls]
    assert commands.count(create) == 1, "잇는 네트워크를 만드는 호출이 하나가 아니다"
    assert [(call.folder, call.args) for call in done.ups] == [
        ("rag-engine", ("compose", "up", "-d", "--wait", "--wait-timeout", "1800")),
        ("agent-os", ("compose", "up", "-d", "--wait", "--wait-timeout", "600")),
    ]
    assert commands.index(create) < commands.index(done.ups[0].args)


def test_네트워크가_있으면_다시_만들지_않는다(bundle: Bundle) -> None:
    done = bundle.run("up", FAKE_NETWORK_EXISTS="1")

    assert done.code == 0, done.out + done.err
    assert ("network", "inspect", NETWORK) in [call.args for call in done.calls]
    assert not [call for call in done.calls if call.args[:2] == ("network", "create")]


def test_띄우는_때에는_두_폴더의_COMPOSE_FILE_줄이_이미_맞춰져_있다(bundle: Bundle) -> None:
    done = bundle.run("up")

    assert [call.env_line for call in done.ups] == [
        "COMPOSE_FILE=compose.yaml:../join/rag-engine.yaml",
        "COMPOSE_FILE=compose.yaml:../join/agent-os.yaml",
    ]


def test_override_파일이_있는_폴더만_그_파일을_함께_적는다(bundle: Bundle) -> None:
    _write(bundle.root / "agent-os" / "compose.override.yaml", "services: {}\n")

    done = bundle.run("up")

    assert done.code == 0, done.out + done.err
    assert _compose_file_lines(bundle.agent_os_env) == [
        "COMPOSE_FILE=compose.yaml:compose.override.yaml:../join/agent-os.yaml"
    ]
    assert _compose_file_lines(bundle.search_env) == [
        "COMPOSE_FILE=compose.yaml:../join/rag-engine.yaml"
    ]


def test_override_파일을_지운_뒤의_켜기는_옛_줄을_고친다(bundle: Bundle) -> None:
    override = bundle.root / "rag-engine" / "compose.override.yaml"
    _write(override, "services: {}\n")
    bundle.run("up")
    override.unlink()

    bundle.run("up")

    assert _compose_file_lines(bundle.search_env) == [
        "COMPOSE_FILE=compose.yaml:../join/rag-engine.yaml"
    ]


def test_셸에_내보낸_COMPOSE_FILE_은_Compose_에_넘기지_않는다(bundle: Bundle) -> None:
    done = bundle.run("up", COMPOSE_FILE="다른-파일.yaml")

    assert [call.exported_compose_file for call in done.ups] == ["unset", "unset"]


@pytest.mark.parametrize("relative", ["elsewhere", "통합 배포 묶음", "통합 배포 묶음/agent-os"])
def test_어느_폴더에서_불러도_자기_옆의_두_폴더를_띄운다(bundle: Bundle, relative: str) -> None:
    done = bundle.run("up", cwd=bundle.root.parent / relative)

    assert done.code == 0, done.out + done.err
    assert [call.folder for call in done.ups] == ["rag-engine", "agent-os"]


# --- .env 를 고치는 법 ----------------------------------------------------------------------


def test_env_는_맡은_줄만_바꾸고_다른_줄과_주석을_그대로_둔다(bundle: Bundle) -> None:
    bundle.run("up")

    assert bundle.agent_os_env.read_bytes() == (
        AGENT_OS_ENV + "COMPOSE_FILE=compose.yaml:../join/agent-os.yaml\n"
    ).encode("utf-8")


def test_이미_있는_COMPOSE_FILE_줄은_제자리에서_하나로_바뀐다(bundle: Bundle) -> None:
    _write(
        bundle.search_env,
        "A=1\nCOMPOSE_FILE=compose.yaml\nB=2\nexport COMPOSE_FILE = old.yaml\nC=3",
    )

    bundle.run("up")

    assert bundle.search_env.read_text(encoding="utf-8") == (
        "A=1\nCOMPOSE_FILE=compose.yaml:../join/rag-engine.yaml\nB=2\nC=3\n"
    )


def test_줄이_이미_맞으면_env_를_다시_쓰지_않는다(bundle: Bundle) -> None:
    bundle.run("up")
    before = bundle.agent_os_env.stat()

    bundle.run("up")

    after = bundle.agent_os_env.stat()
    assert (after.st_ino, after.st_mtime_ns) == (before.st_ino, before.st_mtime_ns)


def test_env_를_바꿔_끼운_뒤에도_권한이_같고_새_파일이_남지_않는다(bundle: Bundle) -> None:
    bundle.agent_os_env.chmod(0o640)
    mode = bundle.agent_os_env.stat().st_mode

    done = bundle.run("up")

    assert done.code == 0, done.out + done.err
    assert bundle.agent_os_env.stat().st_mode == mode
    assert sorted(path.name for path in bundle.agent_os_env.parent.glob(".env*")) == [
        ".env",
        ".env.example",
    ]


def test_비밀_값은_화면과_docker_의_인자에_싣지_않는다(bundle: Bundle) -> None:
    done = bundle.run("up", FAKE_UP_FAILS="rag-engine agent-os")

    seen = done.out + done.err + "\n".join(" ".join(call.args) for call in done.calls)
    assert done.ups
    for secret in SECRETS:
        assert secret not in seen


# --- 실패 -----------------------------------------------------------------------------------


@pytest.mark.parametrize("missing", ["agent-os", "rag-engine"])
def test_env_가_없으면_setup_을_알리고_아무것도_하지_않는다(bundle: Bundle, missing: str) -> None:
    (bundle.root / missing / ".env").unlink()

    done = bundle.run("up")

    assert done.code == 1
    assert f"{missing}/.env" in done.err
    assert "bash manage.sh setup" in done.err
    assert not [call for call in done.calls if call.args[0] == "network"]
    assert done.ups == []
    assert not (bundle.root / missing / ".env").exists()


@pytest.mark.parametrize(
    ("failing", "row"), [("rag-engine", "문서 검색 서버"), ("agent-os", "Agent OS")]
)
def test_한쪽이_실패해도_다른_쪽을_띄우고_표와_1_로_끝난다(
    bundle: Bundle, failing: str, row: str
) -> None:
    done = bundle.run("up", FAKE_UP_FAILS=failing)

    assert done.code == 1
    assert [call.folder for call in done.ups] == ["rag-engine", "agent-os"]
    table = done.out.split("== 결과 ==")[1].splitlines()
    rows = {line.split("(")[0].strip(): line for line in table if "(" in line}
    assert "실패" in rows[row]
    assert [name for name, line in rows.items() if "실패" in line] == [row]
    assert len(rows) == 2
    assert f"{failing}/README.md" in done.err
    assert "bash manage.sh up" in done.err
    # 폴더 경로에 빈칸이 있어도 붙여 넣을 수 있게 따옴표로 감싼다.
    assert f'{failing}" && docker compose logs' in done.err


def test_둘_다_되면_표의_두_줄이_떴다고_적는다(bundle: Bundle) -> None:
    done = bundle.run("up")

    table = done.out.split("== 결과 ==")[1]
    assert table.count("떴습니다") == 2
    assert "실패" not in table


def test_한쪽의_env_를_고치지_못하면_그쪽은_띄우지_않고_다른_쪽을_띄운다(
    bundle: Bundle,
) -> None:
    # 새 파일을 쓸 자리에 폴더가 있으면 사본을 만들지 못한다. 권한으로 막는 길은 root 에게
    # 통하지 않는다.
    (bundle.root / "rag-engine" / ".env.manage-new").mkdir()
    (bundle.root / "rag-engine" / ".env.manage-new" / ".env").mkdir()

    done = bundle.run("up")

    assert done.code == 1
    assert [call.folder for call in done.ups] == ["agent-os"]
    assert bundle.search_env.read_text(encoding="utf-8") == SEARCH_ENV
    assert "rag-engine/.env 의 COMPOSE_FILE 줄을 고치지 못했습니다" in done.err
    # 볼 것은 점으로 시작하는 .env 와 폴더의 주인이라 -a 가 없으면 보이지 않는다.
    assert f"'ls -la \"{_shell_path(bundle.root)}/rag-engine\"'" in done.err.replace("\\", "/")
    # 띄우지 않은 쪽에는 볼 로그가 없다.
    assert "docker compose logs" not in done.err


def test_네트워크를_만들지_못하면_띄우지_않는다(bundle: Bundle) -> None:
    done = bundle.run("up", FAKE_CREATE_FAILS="1")

    assert done.code == 1
    assert done.ups == []
    assert NETWORK in done.err


# 링크를 만드는 권한과 프로세스 그룹의 신호가 윈도의 Git Bash 에서는 달라 리눅스에서만 둔다.
if os.name == "posix":

    def test_env_가_링크면_가리키는_파일을_고치고_링크는_남긴다(bundle: Bundle) -> None:
        kept = bundle.root.parent / "kept-elsewhere.env"
        bundle.search_env.rename(kept)
        bundle.search_env.symlink_to(kept)

        done = bundle.run("up")

        assert done.code == 0, done.out + done.err
        assert bundle.search_env.is_symlink(), "링크가 보통 파일이 됐다"
        assert _compose_file_lines(kept) == ["COMPOSE_FILE=compose.yaml:../join/rag-engine.yaml"]

    def test_띄우는_도중_Ctrl_C_면_다른_쪽을_이어_띄우지_않는다(bundle: Bundle) -> None:
        # 비대화형 셸이 뒤에서 띄운 pytest 는 SIGINT 를 무시한 채 시작하고, bash 는 그렇게 물려받은
        # 신호에 trap 을 걸지 못한다. 부모가 처리기를 둔 신호는 자식에서 기본 동작으로 돌아간다.
        previous = signal.signal(signal.SIGINT, signal.default_int_handler)
        try:
            done = bundle.run("up", new_group=True, FAKE_INTERRUPT="1")
        finally:
            signal.signal(signal.SIGINT, previous)

        assert done.code == 130, done.out + done.err
        assert [call.folder for call in done.ups] == ["rag-engine"]


# --- Docker 의 판 ---------------------------------------------------------------------------


def _assert_refused(bundle: Bundle, done: Done) -> None:
    """아무것도 하지 않은 채 1 로 끝났다."""
    assert done.code == 1, done.out
    assert not [call for call in done.calls if call.args[0] == "network"]
    assert done.ups == []
    assert bundle.agent_os_env.read_text(encoding="utf-8") == AGENT_OS_ENV
    assert bundle.search_env.read_text(encoding="utf-8") == SEARCH_ENV


@pytest.mark.parametrize("version", ["28.3.2", "28.2.9", "27.5.1", "9.9.9"])
def test_낮은_Docker_Engine_이면_아무것도_하지_않는다(bundle: Bundle, version: str) -> None:
    done = bundle.run("up", FAKE_ENGINE_VERSION=version)

    _assert_refused(bundle, done)
    assert f"Docker Engine {version}" in done.err
    assert "28.3.3" in done.err


@pytest.mark.parametrize("version", ["2.20.1", "2.3.3", "v2.19.9", "1.29.2"])
def test_낮은_Compose_이면_아무것도_하지_않는다(bundle: Bundle, version: str) -> None:
    done = bundle.run("up", FAKE_COMPOSE_VERSION=version)

    _assert_refused(bundle, done)
    assert f"Compose {version}" in done.err
    assert "2.20.2" in done.err


@pytest.mark.parametrize(
    ("engine", "compose"),
    [("28.3.3", "2.20.2"), ("28.10.0", "v2.20.2"), ("29.0.0-rc.1", "2.20.2-desktop.1")],
)
def test_최소_판과_그보다_높은_판은_띄운다(bundle: Bundle, engine: str, compose: str) -> None:
    done = bundle.run("up", FAKE_ENGINE_VERSION=engine, FAKE_COMPOSE_VERSION=compose)

    assert done.code == 0, done.err


@pytest.mark.parametrize(("daemon_down", "no_compose"), [("1", ""), ("", "1")])
def test_Docker_나_Compose_에_닿지_못하면_아무것도_하지_않는다(
    bundle: Bundle, daemon_down: str, no_compose: str
) -> None:
    done = bundle.run("up", FAKE_DAEMON_DOWN=daemon_down, FAKE_NO_COMPOSE=no_compose)

    _assert_refused(bundle, done)
    cause = "Docker 에 닿지 못했습니다" if daemon_down else "Compose 플러그인에 닿지 못했습니다"
    assert cause in done.err


# --- 끄기 -----------------------------------------------------------------------------------


def _downs(done: Done) -> list[Call]:
    return [call for call in done.calls if call.args[0] == "compose" and "down" in call.args]


def _section(done: Done, title: str) -> str:
    """`== 제목 ==` 아래에서 다음 제목 앞까지의 글."""
    return done.out.split(f"== {title} ==\n")[1].split("\n== ")[0]


def _table(done: Done) -> dict[str, str]:
    """ "== 결과 ==" 아래의 표를 쪽 이름에서 그 줄로 읽는다."""
    lines = _section(done, "결과").splitlines()
    return {line.split("(")[0].strip(): line for line in lines if "/)" in line}


def test_끄기는_Agent_OS_를_내린_뒤_문서_검색_서버를_내린다(bundle: Bundle) -> None:
    done = bundle.run("down")

    assert done.code == 0, done.out + done.err
    # 인자가 없어야 볼륨(`-v`, `--volumes`)이 남는다.
    # 모든 프로필과 --remove-orphans 를 주어야 켰다가 설정에서 뺀 서비스까지 내린다.
    args = ("compose", "--profile", "*", "down", "--remove-orphans")
    assert [(call.folder, call.args) for call in _downs(done)] == [
        ("agent-os", args),
        ("rag-engine", args),
    ]
    assert set(_table(done)) == {"Agent OS", "문서 검색 서버"}
    assert all("내렸습니다" in line for line in _table(done).values())


def test_끄기는_네트워크를_지우지도_만들지도_않는다(bundle: Bundle) -> None:
    (bundle.state / "network").unlink()

    done = bundle.run("down")

    assert done.code == 0, done.out + done.err
    assert not [call for call in done.calls if call.args[0] == "network"]
    assert len(_downs(done)) == 2


@pytest.mark.parametrize(
    ("failing", "row"), [("agent-os", "Agent OS"), ("rag-engine", "문서 검색 서버")]
)
def test_한쪽을_내리지_못해도_다른_쪽을_내리고_표와_1_로_끝난다(
    bundle: Bundle, failing: str, row: str
) -> None:
    done = bundle.run("down", FAKE_DOWN_FAILS=failing)

    assert done.code == 1
    assert [call.folder for call in _downs(done)] == ["agent-os", "rag-engine"]
    assert [name for name, line in _table(done).items() if "실패" in line] == [row]
    compose_file = f"COMPOSE_FILE=compose.yaml:../join/{failing}.yaml"
    assert f'{failing}" && {compose_file} docker compose ps -a' in done.err
    assert "bash manage.sh down" in done.err


@pytest.mark.parametrize(
    ("failing", "other"), [("agent-os", "rag-engine"), ("rag-engine", "agent-os")]
)
def test_설정을_읽지_못하는_쪽의_Compose_글은_옮기지_않고_다른_쪽을_내린다(
    bundle: Bundle, failing: str, other: str
) -> None:
    done = bundle.run("down", FAKE_CONFIG_FAILS=failing, FAKE_CONFIG_ERROR=SECRETS[0])

    assert done.code == 1
    assert [call.folder for call in _downs(done)] == [other]
    assert SECRETS[0] not in done.out + done.err, "Compose 의 오류 글이 끄기의 화면에 실렸다"
    compose_file = f"COMPOSE_FILE=compose.yaml:../join/{failing}.yaml"
    assert f'{failing}" && {compose_file} docker compose config -q' in done.err


def test_끄기는_env_의_COMPOSE_FILE_줄이_아니라_폴더의_모습으로_내린다(bundle: Bundle) -> None:
    # 지운 override 파일을 가리키는 옛 줄이 남으면 그 줄로 부른 Compose 는 파일이 없다며 끝난다.
    old = "COMPOSE_FILE=compose.yaml:compose.override.yaml:../join/rag-engine.yaml\n"
    _write(bundle.search_env, SEARCH_ENV + old)

    done = bundle.run("down")

    assert [call.exported_compose_file for call in _downs(done)] == [
        "compose.yaml:../join/agent-os.yaml",
        "compose.yaml:../join/rag-engine.yaml",
    ]
    assert bundle.search_env.read_text(encoding="utf-8") == SEARCH_ENV + old


# --- 상태 보기 ------------------------------------------------------------------------------

_HEADINGS = {"agent-os": "Agent OS (agent-os/)", "rag-engine": "문서 검색 서버 (rag-engine/)"}


def _listed(done: Done, side: str) -> dict[str, str]:
    """ "== 컨테이너 ==" 절에서 그 쪽의 서비스 이름에서 적힌 말로 읽는다."""
    lines = _section(done, "컨테이너").split(_HEADINGS[side] + "\n")[1].splitlines()
    listed: dict[str, str] = {}
    for line in lines:
        if not line.startswith("    "):
            break
        name, _, words = line.strip().partition(" ")
        listed[name] = words.strip()
    return listed


def _problems(done: Done) -> list[str]:
    return [
        f"{side}/{name}"
        for side in ("rag-engine", "agent-os")
        for name, words in _listed(done, side).items()
        if words.startswith("문제")
    ]


def _names(rows: tuple[str, ...]) -> list[str]:
    return [row.split("|")[0] for row in rows]


def test_모두_건강하면_0_이고_서비스마다_한_줄이_찍힌다(bundle: Bundle) -> None:
    done = bundle.run("status")

    assert done.code == 0, done.out + done.err
    assert list(_listed(done, "agent-os")) == _names(AGENT_OS_ROWS)
    assert list(_listed(done, "rag-engine")) == _names(SEARCH_ROWS)
    assert _problems(done) == []
    # 상태 확인이 없는 것은 돌고 있으면, 한 번 돌고 끝나는 것은 0 으로 끝났으면 된다.
    assert _listed(done, "agent-os")["proxy"] == "돌고 있습니다"
    assert _listed(done, "rag-engine")["worker"] == "돌고 있습니다"
    assert _listed(done, "agent-os")["migrate"] == "끝났습니다(종료 0)"
    assert _listed(done, "agent-os")["serve"] == "건강합니다"
    assert all("건강합니다" in line for line in _table(done).values())


@pytest.mark.parametrize(
    ("side", "service", "row", "words"),
    [
        ("agent-os", "worker", "worker|False|exited|0|unless-stopped|", "멈췄습니다"),
        ("agent-os", "proxy", "proxy|False|restarting|1|unless-stopped|", "restarting"),
        ("rag-engine", "worker", "worker|False|exited|137|unless-stopped|", "137"),
        ("agent-os", "serve", "serve|False|running|0|unless-stopped|unhealthy", "unhealthy"),
        ("rag-engine", "server", "server|False|running|0|unless-stopped|starting", "starting"),
        # 멈춘 컨테이너는 상태 확인의 결과가 healthy 여도 문제다.
        ("rag-engine", "qdrant", "qdrant|False|exited|0|unless-stopped|healthy", "멈췄습니다"),
        ("agent-os", "migrate", "migrate|False|exited|1|no|", "실패했습니다(종료 1)"),
        ("rag-engine", "migrate", "migrate|False|running|0|no|", "아직 도는 중"),
        ("agent-os", "portal", "", "컨테이너가 없습니다"),
    ],
)
def test_건강하지_않은_컨테이너가_있으면_어느_것인지_보이고_1_이다(
    bundle: Bundle, side: str, service: str, row: str, words: str
) -> None:
    bundle.change(side, service, row)

    done = bundle.run("status")

    assert done.code == 1, done.out + done.err
    assert _problems(done) == [f"{side}/{service}"]
    assert words in _listed(done, side)[service]
    other = "Agent OS" if side == "rag-engine" else "문서 검색 서버"
    assert "건강합니다" in _table(done)[other]
    # 다음에 칠 명령은 문제가 난 쪽만 적는다.
    compose_file = f"COMPOSE_FILE=compose.yaml:../join/{side}.yaml"
    hint = f'{side}" && {compose_file} docker compose logs'
    assert hint in done.out, "문제가 난 쪽에 다음에 칠 명령이 없다"
    assert done.out.count("docker compose logs") == 1
    assert "bash manage.sh up" in _section(done, "결과")


def test_한쪽_묶음만_떠_있으면_1_이다(bundle: Bundle) -> None:
    bundle.containers("rag-engine")

    done = bundle.run("status")

    assert done.code == 1
    assert list(_listed(done, "rag-engine")) == _names(SEARCH_ROWS)
    assert set(_listed(done, "rag-engine").values()) == {"문제: 컨테이너가 없습니다"}
    assert "건강합니다" in _table(done)["Agent OS"]
    assert "문제" in _table(done)["문서 검색 서버"]


def test_켜지_않은_선택_서비스는_세지_않는다(bundle: Bundle) -> None:
    done = bundle.run("status")

    assert done.code == 0, done.out + done.err
    assert "reranker" not in done.out


def test_켠_선택_서비스는_센다(bundle: Bundle) -> None:
    bundle.services("rag-engine", *_names(SEARCH_ROWS), "reranker")

    done = bundle.run("status")

    assert done.code == 1
    assert _problems(done) == ["rag-engine/reranker"]


def test_지금_설정에_없는_컨테이너는_보이되_세지_않는다(bundle: Bundle) -> None:
    left = "reranker|False|exited|1|unless-stopped|unhealthy"
    bundle.containers("rag-engine", *SEARCH_ROWS, left)

    done = bundle.run("status")

    assert done.code == 0, done.out + done.err
    assert "세지 않습니다" in _listed(done, "rag-engine")["reranker"]


def test_compose_run_으로_남은_컨테이너는_보지_않는다(bundle: Bundle) -> None:
    bundle.containers("agent-os", *AGENT_OS_ROWS, "serve|True|exited|1|no|")

    done = bundle.run("status")

    assert done.code == 0, done.out + done.err
    assert done.out.count("    serve ") == 1


@pytest.mark.parametrize(
    ("failing", "other"), [("agent-os", "rag-engine"), ("rag-engine", "agent-os")]
)
def test_한쪽의_설정을_Compose_가_읽지_못해도_다른_쪽을_보이고_1_이다(
    bundle: Bundle, failing: str, other: str
) -> None:
    done = bundle.run("status", FAKE_CONFIG_FAILS=failing, FAKE_CONFIG_ERROR=SECRETS[0])

    assert done.code == 1
    compose_file = f"COMPOSE_FILE=compose.yaml:../join/{failing}.yaml"
    assert f'{failing}" && {compose_file} docker compose config -q' in done.out
    assert "문제" in _table(done)[_HEADINGS[failing].split(" (")[0]]
    assert "건강합니다" in _table(done)[_HEADINGS[other].split(" (")[0]]
    assert _listed(done, other)["postgres"] == "건강합니다"
    # 상태 보기의 글은 진단 모으기가 밖으로 보낼 폴더에 담는다. Compose 의 오류 글은 옮기지 않는다.
    assert SECRETS[0] not in done.out + done.err, "Compose 의 오류 글이 화면에 실렸다"


def test_두_env_의_판_줄과_잠금_파일의_번호를_찍는다(bundle: Bundle) -> None:
    _write(bundle.search_env, SEARCH_ENV + 'RAG_ENGINE_VERSION="9.8.7-rc.2"  # 올리는 중\r\n')
    lock = (REFERENCE / "rag-engine.lock").read_text(encoding="utf-8")
    pinned = next(
        line.split("=", 1)[1]
        for line in lock.splitlines()
        if line.startswith("RAG_ENGINE_VERSION=")
    )

    done = bundle.run("status")

    assert done.code == 0, done.out + done.err
    lines = _section(done, "판").splitlines()
    assert {line.split()[0]: line.split()[-1] for line in lines if line.strip()} == {
        "agent-os/.env": "0.1.0",
        "rag-engine/.env": "9.8.7-rc.2",
        "rag-engine.lock": pinned,
    }


@pytest.mark.parametrize(
    "value", [f"{SECRETS[2]} 와 다른 글", SECRETS[2], "0123456789abcdef", "hunter2", "1.2"]
)
def test_판_줄이_없거나_판_번호의_꼴이_아니면_값을_찍지_않는다(bundle: Bundle, value: str) -> None:
    _write(bundle.agent_os_env, f"AGENT_OS_VERSION={value}\n")

    done = bundle.run("status")

    assert _section(done, "판").count("읽지 못했습니다") == 2
    assert value not in done.out + done.err


def test_잇는_네트워크에_붙은_컨테이너를_찍는다(bundle: Bundle) -> None:
    done = bundle.run("status")

    section = _section(done, f"잇는 네트워크 ({NETWORK})")
    names = [word.strip(",") for word in section.split() if "-1" in word]
    assert names == sorted(NETWORK_NAMES.split())


def test_네트워크가_없으면_알리고_만들지_않으며_종료_코드는_그대로다(bundle: Bundle) -> None:
    (bundle.state / "network").unlink()

    done = bundle.run("status")

    assert done.code == 0, done.out + done.err
    section = _section(done, f"잇는 네트워크 ({NETWORK})")
    assert "네트워크가 없습니다" in section
    assert "bash manage.sh setup" in section and "bash manage.sh up" in section
    assert not [call for call in done.calls if call.args[:2] == ("network", "create")]


@pytest.mark.parametrize(
    "line",
    [
        "",
        "COMPOSE_FILE=compose.yaml\n",
        "COMPOSE_FILE=compose.yaml:../join/agent-os.yaml\nCOMPOSE_FILE=compose.yaml\n",
    ],
)
def test_COMPOSE_FILE_이_어긋나면_알리기만_하고_종료_코드는_그대로다(
    bundle: Bundle, line: str
) -> None:
    _write(bundle.agent_os_env, AGENT_OS_ENV + line)
    _write(bundle.search_env, SEARCH_ENV + "COMPOSE_FILE=compose.yaml:../join/rag-engine.yaml\n")
    before = bundle.agent_os_env.read_bytes()

    done = bundle.run("status")

    assert done.code == 0, done.out + done.err
    lines = _section(done, "COMPOSE_FILE 줄").splitlines()
    rows = {row.split()[0]: row for row in lines if row.strip()}
    assert "어긋납니다" in rows["agent-os/.env"]
    assert "bash manage.sh up" in rows["agent-os/.env"]
    assert "맞습니다" in rows["rag-engine/.env"]
    assert bundle.agent_os_env.read_bytes() == before


def test_상태_보기는_아무것도_바꾸지_않고_폴더의_모습으로_Compose_를_부른다(
    bundle: Bundle,
) -> None:
    _write(bundle.root / "rag-engine" / "compose.override.yaml", "services: {}\n")

    done = bundle.run("status")

    composes = [call for call in done.calls if call.args[0] == "compose"]
    assert {call.args[1] for call in composes} == {"version", "config", "ps"}
    assert {
        (call.folder, call.exported_compose_file) for call in composes if call.args[1] != "version"
    } == {
        ("agent-os", "compose.yaml:../join/agent-os.yaml"),
        ("rag-engine", "compose.yaml:compose.override.yaml:../join/rag-engine.yaml"),
    }
    assert not [call for call in done.calls if call.args[:2] == ("network", "create")]


def test_상태_보기의_화면과_인자에_비밀_값이_없다(bundle: Bundle) -> None:
    done = bundle.run("status")

    assert done.code == 0, done.out + done.err
    seen = done.out + done.err + "\n".join(" ".join(call.args) for call in done.calls)
    for secret in SECRETS:
        assert secret not in seen


@pytest.mark.parametrize("command", ["down", "status", "backup", "diag"])
def test_낮은_판이면_다른_하위_명령도_아무것도_하지_않는다(bundle: Bundle, command: str) -> None:
    done = bundle.run(command, FAKE_ENGINE_VERSION="28.3.2")

    assert done.code == 1
    assert "28.3.3" in done.err
    assert [call.args[:2] for call in done.calls] == [
        ("version", "--format"),
        ("compose", "version"),
    ]


# --- 처음 채우기 돕기 -----------------------------------------------------------------------

SERVER = "ref.example.com"


def _secret(index: int) -> str:
    """가짜 docker 가 `index` 번째 openssl 호출에 내는 값."""
    return f"c0ffee{index:058x}"


@pytest.fixture
def fresh(bundle: Bundle) -> Bundle:
    """막 푼 묶음. 두 `.env` 가 없고 인증서 원본은 묶음 밖에 있다."""
    bundle.agent_os_env.unlink()
    bundle.search_env.unlink()
    shutil.rmtree(bundle.plugins / "models")
    _write(bundle.root.parent / "certs" / "fullchain.pem", "지어낸 인증서\n")
    _write(bundle.root.parent / "certs" / "privkey.pem", "지어낸 키\n")
    return bundle


def _setup_args(bundle: Bundle, server: str = SERVER) -> tuple[str, ...]:
    certs = (bundle.root.parent / "certs").as_posix()
    return (
        "setup",
        "--server-name",
        server,
        "--tls-cert",
        f"{certs}/fullchain.pem",
        "--tls-key",
        f"{certs}/privkey.pem",
        "--model-url",
        MODEL_URL,
        "--model-name",
        MODEL_ID,
    )


def _place_certificates(bundle: Bundle) -> None:
    """앞선 setup 이 컨테이너 안에서 놓은 인증서를 흉내 낸다."""
    for folder in ("agent-os", "rag-engine"):
        _write(bundle.root / folder / "tls" / "fullchain.pem", "놓인 인증서\n")
        _write(bundle.root / folder / "tls" / "privkey.pem", "놓인 키\n")


def _set_up(bundle: Bundle) -> None:
    """한 번 채운 묶음으로 만든다."""
    done = bundle.run(*_setup_args(bundle))
    assert done.code == 0, done.out + done.err
    _place_certificates(bundle)


def _mounts(call: Call) -> list[str]:
    # 윈도의 경로가 섞여도 같은 글로 견준다.
    return [
        call.args[i + 1].replace("\\", "/") for i, arg in enumerate(call.args) if arg == "--mount"
    ]


def _placing(done: Done) -> list[Call]:
    """인증서를 놓는 컨테이너의 호출."""
    return [call for call in done.runs if any("target=/in/key" in m for m in _mounts(call))]


def test_setup_은_두_env_를_양식에서_만들고_칸을_채운다(fresh: Bundle) -> None:
    done = fresh.run(*_setup_args(fresh))

    assert done.code == 0, done.out + done.err
    agent_os = (fresh.root / "agent-os" / ".env.example").read_text(encoding="utf-8")
    assert "\nAGENT_OS_MODEL=claude-opus-5\n" in agent_os
    agent_os = agent_os.replace("=claude-opus-5\n", "=model-server\n")
    agent_os = agent_os.replace(
        "\nAGENT_OS_DATABASE_PASSWORD=\n", f"\nAGENT_OS_DATABASE_PASSWORD={_secret(1)}\n"
    ).replace(
        "\nWIDGET_ADMIN_DATABASE_PASSWORD=\n", f"\nWIDGET_ADMIN_DATABASE_PASSWORD={_secret(2)}\n"
    )
    assert fresh.agent_os_env.read_text(encoding="utf-8") == (
        agent_os + "COMPOSE_FILE=compose.yaml:../join/agent-os.yaml\n"
    )
    search = (
        SEARCH_ENV_EXAMPLE.replace(
            "RAG_ALLOWED_HOSTS=\n", f"RAG_ALLOWED_HOSTS={SERVER},rag-engine\n"
        )
        .replace("POSTGRES_PASSWORD=\n", f"POSTGRES_PASSWORD={_secret(3)}\n")
        .replace("QDRANT_API_KEY=\n", f"QDRANT_API_KEY={_secret(4)}\n")
    )
    assert fresh.search_env.read_text(encoding="utf-8") == search + (
        "RAG_ENGINE_ADMIN_PORT=8445\n"
        "RAG_ENGINE_API_BIND=127.0.0.1\n"
        "RAG_ENGINE_API_PORT=9443\n"
        "COMPOSE_FILE=compose.yaml:../join/rag-engine.yaml\n"
    )
    assert "bash manage.sh up" in done.out


def test_setup_의_비밀_값은_serve_이미지의_openssl_이_로그_없이_만든다(fresh: Bundle) -> None:
    done = fresh.run(*_setup_args(fresh))

    openssl = [call.args for call in done.runs if "rand" in call.args]
    command = ("run", "--rm", "--log-driver", "none", "--network", "none")
    command += ("--entrypoint", "openssl", IMAGE, "rand", "-hex", "32")
    assert openssl == [command] * 4


def test_setup_의_비밀_값은_화면과_docker_의_인자에_없다(fresh: Bundle) -> None:
    done = fresh.run(*_setup_args(fresh))

    seen = done.out + done.err + "\n".join(" ".join(call.args) for call in done.calls)
    assert done.code == 0, done.err
    assert _secret(1) in fresh.agent_os_env.read_text(encoding="utf-8")
    assert "c0ffee" not in seen


def test_빈_서버에서_setup_은_네트워크를_만든_뒤에_컨테이너를_띄운다(fresh: Bundle) -> None:
    done = fresh.run(*_setup_args(fresh))

    commands = [call.args for call in done.calls]
    create = commands.index(("network", "create", "--ipv6=false", NETWORK))
    assert done.runs
    assert create < commands.index(done.runs[0].args)
    assert done.ups == []


def test_setup_은_원본을_파일_하나씩_붙여_두_폴더의_tls_에_놓는다(fresh: Bundle) -> None:
    done = fresh.run(*_setup_args(fresh))

    (place,) = _placing(done)
    certs = (fresh.root.parent / "certs").as_posix()
    root = fresh.root.as_posix()
    assert _mounts(place) == [
        f'type=bind,"source={certs}/fullchain.pem",target=/in/cert,readonly',
        f'type=bind,"source={certs}/privkey.pem",target=/in/key,readonly',
        f'type=bind,"source={root}/agent-os/tls",target=/out/agent-os',
        f'type=bind,"source={root}/rag-engine/tls",target=/out/rag-engine',
    ]
    assert place.args[:6] == ("run", "--rm", "--network", "none", "--user", "0:0")
    assert IMAGE in place.args
    script = place.args[place.args.index("-c") + 1]
    assert "chown 0:101" in script
    assert "chmod 640" in script


def test_setup_에_준_상대_경로는_부른_자리에서_푼다(fresh: Bundle) -> None:
    done = fresh.run(
        "setup",
        "--server-name",
        SERVER,
        "--tls-cert",
        "certs/fullchain.pem",
        "--tls-key",
        "certs/privkey.pem",
        "--model-url",
        MODEL_URL,
        "--model-name",
        MODEL_ID,
        cwd=fresh.root.parent,
    )

    assert done.code == 0, done.out + done.err
    (place,) = _placing(done)
    source = _mounts(place)[0]
    assert "/certs/fullchain.pem" in source
    assert '"source=certs' not in source


def test_setup_은_임베딩_모델_폴더를_만들어_uid_10001_에게_준다(fresh: Bundle) -> None:
    done = fresh.run(*_setup_args(fresh))

    (models,) = [call for call in done.runs if any("target=/models" in m for m in _mounts(call))]
    root = fresh.root.as_posix()
    assert _mounts(models) == [f'type=bind,"source={root}/rag-engine/models",target=/models']
    script = models.args[models.args.index("-c") + 1]
    assert "mkdir -p /models/embedding" in script
    assert "chown -R 10001:10001 /models" in script


def test_인증서를_놓지_못하면_1_로_끝난다(fresh: Bundle) -> None:
    done = fresh.run(*_setup_args(fresh), FAKE_PLACE_FAILS="1")

    assert done.code == 1
    assert "인증서" in done.err
    assert f"bash manage.sh setup --server-name {SERVER}" in done.err
    assert "--tls-cert" in done.err


def test_이름을_바꾸다_모델_폴더에서_실패하면_다시_칠_명령에_새_이름이_있다(
    fresh: Bundle,
) -> None:
    _set_up(fresh)

    done = fresh.run("setup", "--server-name", NEW_SERVER, FAKE_PLACE_FAILS="1")

    assert done.code == 1
    assert "models/embedding" in done.err
    assert f"bash manage.sh setup --server-name {NEW_SERVER}" in done.err


def test_openssl_이_실패하면_비밀번호를_적지_않고_1_로_끝난다(fresh: Bundle) -> None:
    done = fresh.run(*_setup_args(fresh), FAKE_OPENSSL_FAILS="1")

    assert done.code == 1
    assert "AGENT_OS_DATABASE_PASSWORD=" in fresh.agent_os_env.read_text("utf-8").split("\n")
    assert "bash manage.sh setup" in done.err


# --- 다시 쳤을 때 ---------------------------------------------------------------------------


def _snapshot(bundle: Bundle) -> list[tuple[bytes, int]]:
    envs = (bundle.agent_os_env, bundle.search_env)
    return [(env.read_bytes(), env.stat().st_ino) for env in envs]


def test_다시_치면_비밀과_운영자가_고친_줄을_그대로_두고_env_를_다시_쓰지_않는다(
    fresh: Bundle,
) -> None:
    _set_up(fresh)
    edited = fresh.search_env.read_text(encoding="utf-8").replace(
        "RAG_ENGINE_API_BIND=127.0.0.1", "RAG_ENGINE_API_BIND=0.0.0.0"
    )
    _write(fresh.search_env, edited + "# 운영자의 주석\nRAG_MAX_UPLOAD_MB=200\n")
    before = _snapshot(fresh)

    done = fresh.run("setup")

    assert done.code == 0, done.out + done.err
    assert _snapshot(fresh) == before
    assert not [call for call in done.runs if "rand" in call.args]
    assert _placing(done) == []
    assert "인증서는 그대로" in done.out


def test_다시_치며_서버_이름을_바꾸면_거기서_나온_칸만_고친다(fresh: Bundle) -> None:
    _set_up(fresh)
    edited = fresh.search_env.read_text(encoding="utf-8").replace(
        f"RAG_ALLOWED_HOSTS={SERVER},rag-engine",
        f"RAG_ALLOWED_HOSTS={SERVER},rag-engine,other.example.com",
    )
    _write(fresh.search_env, edited)
    agent_os = fresh.agent_os_env.read_bytes()

    done = fresh.run("setup", "--server-name", "new.example.com")

    assert done.code == 0, done.out + done.err
    assert fresh.search_env.read_text(encoding="utf-8") == edited.replace(
        f"RAG_ALLOWED_HOSTS={SERVER},", "RAG_ALLOWED_HOSTS=new.example.com,"
    )
    assert fresh.agent_os_env.read_bytes() == agent_os
    assert "bash manage.sh up" in done.out


def test_다시_치며_인증서를_새로_주면_프록시가_다시_읽게_하는_명령을_알린다(
    fresh: Bundle,
) -> None:
    first = fresh.run(*_setup_args(fresh))
    _place_certificates(fresh)

    second = fresh.run(*_setup_args(fresh))

    assert "nginx" not in first.out
    assert second.code == 0, second.out + second.err
    for line in (
        "docker compose exec proxy nginx -c /etc/agent-os/proxy/nginx.conf -t",
        "docker compose exec proxy nginx -c /etc/agent-os/proxy/nginx.conf -s reload",
        "docker compose exec proxy nginx -t -c /etc/rag-engine/proxy/nginx.conf",
        "docker compose exec proxy nginx -s reload -c /etc/rag-engine/proxy/nginx.conf",
    ):
        assert line in second.out


def test_한쪽_폴더에만_인증서가_있으면_원본의_위치를_다시_받는다(fresh: Bundle) -> None:
    _set_up(fresh)
    (fresh.root / "rag-engine" / "tls" / "privkey.pem").unlink()

    done = fresh.run("setup")

    assert done.code == 2
    assert "--tls-cert" in done.err


def test_setup_은_이미_있는_env_의_빈_칸만_채운다(bundle: Bundle) -> None:
    _place_certificates(bundle)
    agent_os = bundle.agent_os_env.read_text(encoding="utf-8")

    done = bundle.run("setup")

    assert done.code == 0, done.out + done.err
    assert bundle.agent_os_env.read_text(encoding="utf-8") == (
        agent_os + "COMPOSE_FILE=compose.yaml:../join/agent-os.yaml\n"
    )
    search = bundle.search_env.read_text(encoding="utf-8")
    assert f"POSTGRES_PASSWORD={SECRETS[3]}\n" in search
    assert f"QDRANT_API_KEY={_secret(1)}\n" in search
    assert "RAG_ALLOWED_HOSTS=server.example.com,rag-engine\n" in search


@pytest.mark.parametrize("empty", ['""', "''", "  # 비어 있다", "   "])
def test_따옴표나_주석만_든_칸은_빈_칸으로_본다(bundle: Bundle, empty: str) -> None:
    _place_certificates(bundle)
    _write(bundle.search_env, SEARCH_ENV + f"QDRANT_API_KEY={empty}\n")

    done = bundle.run("setup")

    assert done.code == 0, done.out + done.err
    assert f"QDRANT_API_KEY={_secret(1)}\n" in bundle.search_env.read_text(encoding="utf-8")


def test_이미_적힌_다른_포트_값은_두고_알린다(bundle: Bundle) -> None:
    _place_certificates(bundle)
    _write(bundle.search_env, SEARCH_ENV + "RAG_ENGINE_ADMIN_PORT=8443\n")

    done = bundle.run("setup")

    assert done.code == 0, done.out + done.err
    search = bundle.search_env.read_text(encoding="utf-8")
    assert "RAG_ENGINE_ADMIN_PORT=8443\n" in search
    assert "RAG_ENGINE_ADMIN_PORT 값 8443 은 그대로 두었습니다(통합 배포의 값 8445)" in done.out


def test_서버_이름_꼴이_아닌_적힌_값은_서버_이름으로_보지_않는다(bundle: Bundle) -> None:
    _place_certificates(bundle)
    _write(bundle.search_env, "RAG_ALLOWED_HOSTS=https://x.example.com:443,rag-engine\n")

    done = bundle.run("setup")

    assert done.code == 2, done.out + done.err
    assert "--server-name" in done.err


@pytest.mark.parametrize(
    "written",
    [
        "POSTGRES_PASSWORD: kept-value\n",
        "POSTGRES_PASSWORD:kept-value\n",
        "\ufeffPOSTGRES_PASSWORD=kept-value\n",
    ],
)
def test_Compose_가_읽는_다른_꼴로_적힌_비밀은_다시_만들지_않는다(
    bundle: Bundle, written: str
) -> None:
    _place_certificates(bundle)
    _write(bundle.search_env, written + "RAG_ALLOWED_HOSTS=server.example.com,rag-engine\n")

    done = bundle.run("setup")

    assert done.code == 0, done.out + done.err
    search = bundle.search_env.read_text(encoding="utf-8")
    assert search.startswith(written)
    assert search.count("POSTGRES_PASSWORD") == 1


def test_목록에_이미_있는_서버_이름을_주면_다른_이름을_바꾸지_않는다(bundle: Bundle) -> None:
    _place_certificates(bundle)
    hosts = "RAG_ALLOWED_HOSTS=internal.corp,server.example.com,rag-engine\n"
    _write(bundle.search_env, hosts)

    done = bundle.run("setup", "--server-name", "server.example.com")

    assert done.code == 0, done.out + done.err
    assert bundle.search_env.read_text(encoding="utf-8").startswith(hosts)


def test_setup_이_쓴_COMPOSE_FILE_줄을_상태_보기가_맞다고_읽는다(fresh: Bundle) -> None:
    _set_up(fresh)

    done = fresh.run("status")

    section = done.out.split("== COMPOSE_FILE 줄 ==")[1].split("== 결과 ==")[0]
    assert section.count("맞습니다") == 2, done.out + done.err
    assert "어긋" not in section


def test_서버_이름은_소문자로_적는다(fresh: Bundle) -> None:
    done = fresh.run(*_setup_args(fresh, "Ref.Example.COM"))

    assert done.code == 0, done.out + done.err
    hosts = f"RAG_ALLOWED_HOSTS={SERVER},rag-engine"
    assert hosts in fresh.search_env.read_text(encoding="utf-8").split("\n")


# --- 묻지 않고 도는 자리와 틀린 부르기 -------------------------------------------------------


_REQUIRED_OPTIONS = ("--server-name", "--tls-cert", "--tls-key", "--model-url", "--model-name")
_MODEL_OPTIONS = ("--model-url", MODEL_URL, "--model-name", MODEL_ID)


@pytest.mark.parametrize(
    ("args", "named"),
    [
        ((), _REQUIRED_OPTIONS),
        (("--server-name", SERVER, *_MODEL_OPTIONS), ("--tls-cert", "--tls-key")),
        (("--server-name", SERVER, "--tls-cert", "a.pem", *_MODEL_OPTIONS), ("--tls-key",)),
        (("--tls-cert", "a.pem", "--tls-key", "b.pem", *_MODEL_OPTIONS), ("--server-name",)),
        (
            ("--server-name", SERVER, "--tls-cert", "a.pem", "--tls-key", "b.pem"),
            ("--model-url", "--model-name"),
        ),
    ],
)
def test_화면이_아닌_데서_값이_빠지면_빠진_것을_찍고_2_로_끝난다(
    fresh: Bundle, args: tuple[str, ...], named: tuple[str, ...]
) -> None:
    done = fresh.run("setup", *args)

    assert done.code == 2, done.out + done.err
    first_line = done.err.split("\n")[0]
    for option in _REQUIRED_OPTIONS:
        assert (option in first_line) == (option in named), done.err
    assert not fresh.agent_os_env.exists()
    assert not fresh.search_env.exists()
    assert done.runs == []
    assert not [call for call in done.calls if call.args[0] == "network"]


@pytest.mark.parametrize(
    "args",
    [
        ("--server-name",),
        ("--server-name", ""),
        ("--server-name", "a b"),
        ("--server-name", "https://ref.example.com"),
        ("--server-name", "ref.example.com:443"),
        ("--server-name", "rag-engine"),
        ("--unknown", "x"),
        ("지금",),
        ("--model-url",),
        ("--model-url", ""),
        ("--model-url", "http://a\nb/v1"),
        ("--model-name",),
        ("--model-name", ""),
        ("--model-name", "a\rb"),
    ],
)
def test_setup_의_틀린_옵션은_2_로_끝나고_아무것도_하지_않는다(
    fresh: Bundle, args: tuple[str, ...]
) -> None:
    done = fresh.run("setup", *args)

    assert done.code == 2, done.out + done.err
    assert "bash manage.sh help" in done.err
    assert done.calls == ()
    assert not fresh.agent_os_env.exists()


def test_setup_도_낮은_Docker_면_아무것도_하지_않는다(fresh: Bundle) -> None:
    done = fresh.run(*_setup_args(fresh), FAKE_ENGINE_VERSION="27.5.1")

    assert done.code == 1
    assert done.runs == []
    assert not fresh.agent_os_env.exists()


def test_쓰임새는_setup_의_옵션_이름을_적는다(bundle: Bundle) -> None:
    out = bundle.run("help").out

    for option in _REQUIRED_OPTIONS:
        assert option in out
    assert "MODEL_SERVER_API_KEY" in out


# 파일의 권한과 가짜 터미널은 윈도의 Git Bash 에 없어 리눅스에서만 둔다.
if os.name == "posix":
    import pty
    import select
    import termios
    from concurrent.futures import ThreadPoolExecutor

    def test_새로_만든_env_는_주인만_읽는다(fresh: Bundle) -> None:
        done = fresh.run(*_setup_args(fresh))

        assert done.code == 0, done.out + done.err
        for env in (fresh.agent_os_env, fresh.search_env):
            assert env.stat().st_mode & 0o777 == 0o600

    def test_비밀을_더한_env_는_주인만_읽게_남는다(bundle: Bundle) -> None:
        _place_certificates(bundle)
        bundle.search_env.chmod(0o644)

        done = bundle.run("setup")

        assert done.code == 0, done.out + done.err
        assert bundle.search_env.stat().st_mode & 0o777 == 0o600

    def _on_terminal(bundle: Bundle, typed: str, *args: str) -> Done:
        """가짜 터미널을 표준 입력으로 주고 `typed` 를 미리 쳐 둔다. 끝의 Ctrl-D 는 물음이 더
        있을 때 시험이 멈춰 있지 않게 한다."""
        primary, secondary = pty.openpty()
        try:
            os.write(primary, (typed + "\x04").encode())
            return bundle.run(*args, cwd=bundle.root.parent, terminal=secondary)
        finally:
            os.close(primary)
            os.close(secondary)

    def _type_key(bundle: Bundle, typed: str, secret: str) -> tuple[Done, str]:
        """`typed` 를 미리 쳐 두고, 화면이 글자를 되비치지 않게 된 뒤(키를 받는 자리)에 키를
        친다. 30초가 지나도 되비침이 꺼지지 않으면 그대로 친다. 그러면 친 키가 되비친 글에 남아
        단언이 잡는다. 돌려주는 글은 그 가짜 터미널이 화면에 되비친 것 가운데 키를 친 뒤의
        것이다."""
        primary, secondary = pty.openpty()
        echoed = b""
        try:
            os.write(primary, typed.encode())

            def type_when_hidden() -> None:
                nonlocal echoed
                end = time.monotonic() + 30
                while termios.tcgetattr(secondary)[3] & termios.ECHO and time.monotonic() < end:
                    time.sleep(0.01)
                while select.select([primary], [], [], 0)[0]:
                    os.read(primary, 4096)
                os.write(primary, f"{secret}\n\x04".encode())
                if select.select([primary], [], [], 2)[0]:
                    echoed = os.read(primary, 4096)

            with ThreadPoolExecutor(max_workers=1) as pool:
                watcher = pool.submit(type_when_hidden)
                done = bundle.run("setup", cwd=bundle.root.parent, terminal=secondary)
                watcher.result()
        finally:
            os.close(primary)
            os.close(secondary)
        return done, echoed.decode("utf-8", "replace")

    def test_터미널에서는_빠진_값을_묻는다(fresh: Bundle) -> None:
        typed = f"{SERVER}\ncerts/fullchain.pem\ncerts/privkey.pem\n{MODEL_URL}\n{MODEL_ID}\n\n"

        done = _on_terminal(fresh, typed, "setup")

        assert done.code == 0, done.out + done.err
        assert "서버 이름" in done.err
        assert "인증서 파일" in done.err
        assert "키 파일" in done.err
        assert f"RAG_ALLOWED_HOSTS={SERVER},rag-engine" in fresh.search_env.read_text("utf-8")

    def test_터미널에서_다시_치면_지금_값을_보이고_빈_답은_그대로_둔다(fresh: Bundle) -> None:
        _set_up(fresh)
        before = fresh.search_env.read_bytes()

        done = _on_terminal(fresh, "\n\n\n\n\n", "setup")

        assert done.code == 0, done.out + done.err
        assert f"[{SERVER}]" in done.err
        assert "키 파일" not in done.err
        assert fresh.search_env.read_bytes() == before
        assert "인증서는 그대로" in done.out
        assert f"[{MODEL_URL}]" in done.err
        assert f"[{MODEL_ID}]" in done.err

    def test_터미널에서_키는_글자를_보이지_않게_받는다(fresh: Bundle) -> None:
        secret = "sk-typed-$#-99"
        typed = f"{SERVER}\ncerts/fullchain.pem\ncerts/privkey.pem\n{MODEL_URL}\n{MODEL_ID}\n"

        done, echoed = _type_key(fresh, typed, secret)

        assert done.code == 0, done.out + done.err
        assert _env_value(fresh.agent_os_env, KEY_ENV) == [_quoted(secret)]
        assert "API 키" in done.err
        assert secret not in echoed
        assert secret not in _everything_but_files(done)

    def test_터미널에서_다시_치면_키가_적혀_있는지만_알리고_빈_답은_그대로_둔다(
        fresh: Bundle,
    ) -> None:
        _set_up_with_key(fresh, "sk-kept-55")
        before = (_snapshot(fresh), _model_state(fresh))

        done = _on_terminal(fresh, "\n\n\n\n\n", "setup")

        assert done.code == 0, done.out + done.err
        assert "이미 적혀 있습니다" in done.err
        assert "sk-kept-55" not in _everything_but_files(done)
        assert (_snapshot(fresh), _model_state(fresh)) == before

    def test_터미널에서_틀린_서버_이름과_빈_답은_다시_묻는다(fresh: Bundle) -> None:
        typed = f"\nhttps://x\n{SERVER}\n\ncerts/fullchain.pem\n\ncerts/privkey.pem\n"
        typed += f"\n{MODEL_URL}\n\n{MODEL_ID}\n\n"

        done = _on_terminal(fresh, typed, "setup")

        assert done.code == 0, done.out + done.err
        assert f"RAG_ALLOWED_HOSTS={SERVER},rag-engine" in fresh.search_env.read_text("utf-8")

    def test_묻는_도중에_입력이_끝나면_2_로_끝난다(fresh: Bundle) -> None:
        done = _on_terminal(fresh, "", "setup")

        assert done.code == 2, done.out + done.err
        assert not fresh.agent_os_env.exists()
        assert done.runs == []


# --- 위젯 테스트 페이지의 키와 설정 파일 둘 ------------------------------------------------------

ORIGIN = f"https://{SERVER}"
NEW_SERVER = "new.example.com"
NEW_ORIGIN = f"https://{NEW_SERVER}"


def _sites(bundle: Bundle) -> Path:
    return bundle.root / "agent-os" / "site" / "sites.toml"


def _portal(bundle: Bundle) -> Path:
    return bundle.root / "agent-os" / "portal" / "portal.toml"


def _template(name: str) -> str:
    return (STANDALONE / name).read_text(encoding="utf-8")


def _filled_sites(origin: str = ORIGIN) -> str:
    template = _template("site/sites.toml")
    placeholder = "-----BEGIN PUBLIC KEY-----\n(공개 키로 바꾼다)\n-----END PUBLIC KEY-----\n"
    for old, new in (
        ('issuer = "https://www.example.com"', f'issuer = "{ORIGIN}"'),
        ('allowed_origins = ["https://agent.example.com"]', f'allowed_origins = ["{origin}"]'),
        ('agents = ["calc"]', 'agents = ["assistant"]'),
        (placeholder, PUBLIC_KEY),
    ):
        assert template.count(old) == 1, old
        template = template.replace(old, new)
    return template


def _filled_portal(origin: str = ORIGIN) -> str:
    template = _template("portal/portal.toml")
    old = 'public_origin = "https://agent.example.com"'
    assert template.count(old) == 1
    return template.replace(old, f'public_origin = "{origin}"')


def _lines(path: Path, start: str) -> list[str]:
    """`start` 로 시작하는 줄. 파일 전체를 견주면 실패 출력이 잘려 어디가 다른지 보이지 않는다."""
    return [ln for ln in path.read_text(encoding="utf-8").splitlines() if ln.startswith(start)]


def _edit(path: Path, old: str, new: str) -> None:
    text = path.read_text(encoding="utf-8")
    assert text.count(old) == 1, old
    _write(path, text.replace(old, new))


def _site_bytes(bundle: Bundle) -> list[tuple[bytes, int]]:
    return [(path.read_bytes(), path.stat().st_ino) for path in (_sites(bundle), _portal(bundle))]


def _key_calls(done: Done) -> list[Call]:
    return [call for call in done.runs if any(m.endswith(",target=/keys") for m in _mounts(call))]


def test_setup_은_사이트_파일과_위젯_테스트_페이지_설정을_틀에서_채운다(fresh: Bundle) -> None:
    done = fresh.run(*_setup_args(fresh))

    assert done.code == 0, done.out + done.err
    assert _sites(fresh).read_text(encoding="utf-8") == _filled_sites()
    assert _portal(fresh).read_text(encoding="utf-8") == _filled_portal()
    assert "docker compose restart" not in done.out


# 서버가 `serve --site-file` 에 쓰는 읽기다. 그 함수는 비공개라 자식 프로세스에서 부른다.
_READ_SITES = """
import sys
from pathlib import Path

from agent_os.main import _read_sites

sites = _read_sites(Path(sys.argv[1]))
if isinstance(sites, list):
    sys.exit("\\n".join(sites))
for site in sites.entries:
    print(site.issuer, ",".join(site.allowed_origins), ",".join(sorted(site.agents)))
    print(",".join(str(key.kid) for key in site.keys))
"""


def test_setup_이_쓴_사이트_파일을_서버가_받아들인다(fresh: Bundle) -> None:
    fresh.run(*_setup_args(fresh))

    done = subprocess.run(
        [sys.executable, "-c", _READ_SITES, str(_sites(fresh))],
        capture_output=True,
        text=True,
        encoding="utf-8",
        env={**os.environ, "PYTHONUTF8": "1"},
        timeout=60,
        check=False,
    )

    assert done.returncode == 0, done.stderr
    assert done.stdout == f"{ORIGIN} {ORIGIN} assistant\nportal-1\n"


def test_setup_은_개인_키를_serve_이미지의_컨테이너에서_만들어_그룹_10001_에게_준다(
    fresh: Bundle,
) -> None:
    done = fresh.run(*_setup_args(fresh))

    (call,) = _key_calls(done)
    root = fresh.root.as_posix()
    assert _mounts(call) == [f'type=bind,"source={root}/agent-os/portal/keys",target=/keys']
    assert call.args[:6] == ("run", "--rm", "--network", "none", "--user", "0:0")
    assert IMAGE in call.args
    script = call.args[call.args.index("-c") + 1]
    assert "chown 0:10001" in script
    assert "chmod 640" in script


def test_개인_키의_글은_화면과_docker_의_인자와_사이트_파일에_없다(fresh: Bundle) -> None:
    done = fresh.run(*_setup_args(fresh))

    seen = done.out + done.err + "\n".join(" ".join(call.args) for call in done.calls)
    assert done.code == 0, done.err
    assert (fresh.root / "agent-os" / "portal" / "keys" / "portal.pem").exists()
    assert "portal-private-secret" not in seen + _sites(fresh).read_text(encoding="utf-8")


def test_키를_만들지_못하면_두_파일을_쓰지_않고_1_로_끝난다(fresh: Bundle) -> None:
    done = fresh.run(*_setup_args(fresh), FAKE_KEY_FAILS="1")

    assert done.code == 1
    assert "portal.pem" in done.err
    assert f"bash manage.sh setup --server-name {SERVER}" in done.err
    assert _sites(fresh).read_text(encoding="utf-8") == _template("site/sites.toml")
    assert _portal(fresh).read_text(encoding="utf-8") == _template("portal/portal.toml")


@pytest.mark.parametrize(
    ("file", "old", "new", "cell"),
    [
        (_sites, 'issuer = "https://www.example.com"\n', "", "issuer"),
        (_sites, 'allowed_origins = ["https://agent.example.com"]\n', "", "allowed_origins"),
        (_sites, 'agents = ["calc"]\n', "", "agents"),
        (_sites, 'pem = """\n', 'other = """\n', "pem"),
        (_sites, "[[sites]]\n", "[sites]\n", "[[sites]]"),
        (_portal, 'public_origin = "https://agent.example.com"\n', "", "public_origin"),
    ],
)
def test_틀에서_채울_칸을_찾지_못하면_두_파일_모두_쓰지_않고_1_로_끝난다(
    fresh: Bundle,
    file: Callable[[Bundle], Path],
    old: str,
    new: str,
    cell: str,
) -> None:
    _edit(file(fresh), old, new)
    before = _site_bytes(fresh)

    done = fresh.run(*_setup_args(fresh))

    assert done.code == 1, done.out + done.err
    assert "칸을 찾지 못했습니다" in done.err
    assert cell in done.err
    assert _site_bytes(fresh) == before
    assert _key_calls(done) == []


@pytest.mark.parametrize(
    ("name", "other"),
    [("site/sites.toml", "portal/portal.toml"), ("portal/portal.toml", "site/sites.toml")],
)
def test_설정_파일이_하나_없으면_다른_설정_파일을_고치지_않고_1_로_끝난다(
    fresh: Bundle, name: str, other: str
) -> None:
    (fresh.root / "agent-os" / name).unlink()

    done = fresh.run(*_setup_args(fresh))

    assert done.code == 1
    assert name in done.err
    assert (fresh.root / "agent-os" / other).read_text(encoding="utf-8") == _template(other)


def test_처음_치기_전에_운영자가_고친_칸은_그대로_두고_나머지만_채운다(fresh: Bundle) -> None:
    _edit(_sites(fresh), 'agents = ["calc"]', 'agents = ["mine"]  # 내 에이전트')
    _edit(
        _sites(fresh),
        'issuer = "https://www.example.com"',
        'issuer = "https://shop.example.org" # 발급자',
    )

    done = fresh.run(*_setup_args(fresh))

    assert done.code == 0, done.err
    expected = _filled_sites()
    expected = expected.replace('agents = ["assistant"]', 'agents = ["mine"]  # 내 에이전트')
    expected = expected.replace(
        f'issuer = "{ORIGIN}"', 'issuer = "https://shop.example.org" # 발급자'
    )
    assert _lines(_sites(fresh), "issuer =") == ['issuer = "https://shop.example.org" # 발급자']
    assert _sites(fresh).read_text(encoding="utf-8") == expected


SECOND_SITE = f'''
[[sites]]
issuer = "https://second.example.org"
audience = "agent-os"
allowed_origins = [
  "https://shop.example.org",  # 쇼핑몰
  "{ORIGIN}",
]
agents = ["calc"]

[[sites.public_keys]]
pem = """
-----BEGIN PUBLIC KEY-----
(운영자의 다른 키)
-----END PUBLIC KEY-----
"""
'''


def test_다시_치면_운영자가_더한_사이트와_바꾼_칸은_그대로이고_파일을_다시_쓰지_않는다(
    fresh: Bundle,
) -> None:
    _set_up(fresh)
    edited = _sites(fresh).read_text(encoding="utf-8").replace('["assistant"]', '["mine"]')
    _write(_sites(fresh), edited + SECOND_SITE)
    before = _site_bytes(fresh)

    done = fresh.run("setup")

    assert done.code == 0, done.err
    assert _site_bytes(fresh) == before
    assert "docker compose restart" not in done.out
    assert "public_origin" not in done.out
    assert "allowed_origins" not in done.out


def test_새_이름이_목록_앞에_미리_있으면_두_파일을_두고_주소가_다르다고_알린다(
    fresh: Bundle,
) -> None:
    _set_up(fresh)
    hosts = f"RAG_ALLOWED_HOSTS={NEW_SERVER},{SERVER},"
    _edit(fresh.search_env, f"RAG_ALLOWED_HOSTS={SERVER},", hosts)
    before = _site_bytes(fresh)

    done = fresh.run("setup", "--server-name", NEW_SERVER)

    assert done.code == 0, done.err
    assert _site_bytes(fresh) == before
    assert "public_origin" in done.out
    assert ORIGIN in done.out
    assert f'"{NEW_ORIGIN}"' in done.out


def test_공개_주소가_어느_출처_목록에도_없으면_더하라고_알린다(fresh: Bundle) -> None:
    listed = '["https://agent.example.com", "https://shop.example.org"]'
    _edit(_sites(fresh), '["https://agent.example.com"]', listed)

    done = fresh.run(*_setup_args(fresh))

    assert done.code == 0, done.err
    assert listed in _sites(fresh).read_text(encoding="utf-8")
    assert "allowed_origins" in done.out
    assert f'"{ORIGIN}"' in done.out


def test_손으로_정한_주소가_출처_목록에_없으면_그_주소를_더하라고_하고_다시_띄우는_법을_알린다(
    fresh: Bundle,
) -> None:
    _set_up(fresh)
    front = "https://front.example.org"
    _edit(_portal(fresh), f'"{ORIGIN}"', f'"{front}"')

    done = fresh.run("setup")

    assert done.code == 0, done.err
    assert f"allowed_origins 어디에도 {front}" in done.out
    assert "docker compose restart serve widget portal" in done.out


def test_서버_이름을_바꾸면_공개_주소와_출처_목록의_옛_주소만_고치고_다시_띄우라고_알린다(
    fresh: Bundle,
) -> None:
    _set_up(fresh)
    _write(_sites(fresh), _sites(fresh).read_text(encoding="utf-8") + SECOND_SITE)
    sites = _sites(fresh).read_text(encoding="utf-8")

    done = fresh.run("setup", "--server-name", NEW_SERVER)

    assert done.code == 0, done.err
    assert _portal(fresh).read_text(encoding="utf-8") == _filled_portal(NEW_ORIGIN)
    expected = sites.replace(f'["{ORIGIN}"]', f'["{NEW_ORIGIN}"]')
    expected = expected.replace(f'  "{ORIGIN}",\n', f'  "{NEW_ORIGIN}",\n')
    assert expected.count(NEW_ORIGIN) == 2
    assert f'issuer = "{ORIGIN}"' in expected
    listed = ['  "https://shop.example.org",  # 쇼핑몰', f'  "{NEW_ORIGIN}",']
    assert _lines(_sites(fresh), '  "https') == listed
    assert _sites(fresh).read_text(encoding="utf-8") == expected
    # 윈도의 Git Bash 는 임시 폴더를 다른 이름으로 불러, 폴더의 끝만 본다.
    lines = done.out.splitlines()
    assert any(ln.startswith('  cd "') and ln.endswith('/agent-os"') for ln in lines)
    assert "docker compose restart serve widget portal" in done.out


def test_옛_주소가_출처_목록에_없으면_사이트_파일을_두고_더할_칸을_알린다(fresh: Bundle) -> None:
    _set_up(fresh)
    _edit(_sites(fresh), f'["{ORIGIN}"]', '["https://other.example.org"]')
    before = _sites(fresh).read_bytes()

    done = fresh.run("setup", "--server-name", NEW_SERVER)

    assert done.code == 0, done.err
    assert _portal(fresh).read_text(encoding="utf-8") == _filled_portal(NEW_ORIGIN)
    assert _sites(fresh).read_bytes() == before
    assert "agent-os/site/sites.toml" in done.out
    assert "allowed_origins" in done.out
    assert NEW_ORIGIN in done.out


def test_새_주소를_이미_적은_출처_목록은_더하라고_하지_않는다(fresh: Bundle) -> None:
    _set_up(fresh)
    _edit(_sites(fresh), f'["{ORIGIN}"]', f'["{NEW_ORIGIN}"]')

    done = fresh.run("setup", "--server-name", NEW_SERVER)

    assert done.code == 0, done.err
    assert "allowed_origins" not in done.out


def test_서버_이름이_그대로면_손으로_고친_공개_주소를_두고_대문자로_줘도_같은_이름이다(
    fresh: Bundle,
) -> None:
    _set_up(fresh)
    _edit(_portal(fresh), f'"{ORIGIN}"', '"https://front.example.org"')
    before = _site_bytes(fresh)

    done = fresh.run("setup", "--server-name", SERVER.upper())

    assert done.code == 0, done.err
    assert _site_bytes(fresh) == before


def test_CRLF_로_저장한_설정_파일은_줄_끝을_그대로_두고_채운다(fresh: Bundle) -> None:
    for path in (_sites(fresh), _portal(fresh)):
        path.write_bytes(path.read_bytes().replace(b"\n", b"\r\n"))

    done = fresh.run(*_setup_args(fresh))

    assert done.code == 0, done.err
    assert _sites(fresh).read_bytes() == _filled_sites().replace("\n", "\r\n").encode("utf-8")
    assert _portal(fresh).read_bytes() == _filled_portal().replace("\n", "\r\n").encode("utf-8")


def test_끝에_화면과_위젯_테스트_페이지의_주소와_사이트_파일의_발급자를_찍는다(
    fresh: Bundle,
) -> None:
    _edit(
        _sites(fresh),
        'issuer = "https://www.example.com"',
        'issuer = "https://shop.example.org"',
    )

    done = fresh.run(*_setup_args(fresh))

    assert done.code == 0, done.err
    lines = [" ".join(line.split()) for line in done.out.splitlines()]
    assert f"관리 화면(Agent OS) https://{SERVER}:8443/" in lines
    assert f"위젯 관리 화면 https://{SERVER}:8444/" in lines
    assert f"문서 검색 서버 관리자 https://{SERVER}:8445/" in lines
    assert f"위젯 테스트 페이지 {ORIGIN}/" in lines
    assert "https://shop.example.org" in done.out
    assert "다음: bash manage.sh up" in done.out
    assert "3-3" not in done.out


def test_바꾼_포트는_바꾼_번호로_알린다(bundle: Bundle) -> None:
    _write(
        bundle.agent_os_env,
        AGENT_OS_ENV + "AGENT_OS_ADMIN_PORT=18443\nAGENT_OS_WIDGET_ADMIN_PORT=18444\n",
    )
    _write(bundle.search_env, SEARCH_ENV + "RAG_ENGINE_ADMIN_PORT=18445\n")
    _place_certificates(bundle)

    done = bundle.run("setup")

    assert done.code == 0, done.err
    for port in (18443, 18444, 18445):
        assert f":{port}/" in done.out


def test_인증서를_바꾼_뒤의_일이_실패해도_프록시를_다시_읽히는_명령을_알린다(fresh: Bundle) -> None:
    _set_up(fresh)

    done = fresh.run(*_setup_args(fresh), FAKE_KEY_FAILS="1")

    assert done.code == 1
    assert "nginx -c /etc/agent-os/proxy/nginx.conf -s reload" in done.out + done.err


def test_목록에_대문자로_적힌_같은_이름이_있으면_다른_이름을_지우지_않는다(bundle: Bundle) -> None:
    hosts = f"other.example.com,{SERVER.upper()},rag-engine"
    _write(bundle.search_env, SEARCH_ENV.replace("server.example.com,rag-engine", hosts))
    _place_certificates(bundle)

    done = bundle.run("setup", "--server-name", SERVER)

    assert done.code == 0, done.err
    assert f"RAG_ALLOWED_HOSTS={hosts}" in bundle.search_env.read_text(encoding="utf-8")


def test_목록_앞에_다른_이름이_있어도_같은_옵션으로_다시_치면_손으로_정한_주소를_둔다(
    fresh: Bundle,
) -> None:
    _set_up(fresh)
    _edit(
        fresh.search_env, f"RAG_ALLOWED_HOSTS={SERVER},", f"RAG_ALLOWED_HOSTS=a.example,{SERVER},"
    )
    _edit(_portal(fresh), f'"{ORIGIN}"', '"https://front.example.org"')
    before = _site_bytes(fresh)

    done = fresh.run("setup", "--server-name", SERVER)

    assert done.code == 0, done.err
    assert _site_bytes(fresh) == before


def test_목록에_미리_더해_둔_새_이름으로_바꾸면_주소가_옛_이름을_따를_때_고친다(
    fresh: Bundle,
) -> None:
    _set_up(fresh)
    hosts = f"RAG_ALLOWED_HOSTS={SERVER},{NEW_SERVER},"
    _edit(fresh.search_env, f"RAG_ALLOWED_HOSTS={SERVER},", hosts)

    done = fresh.run("setup", "--server-name", NEW_SERVER)

    assert done.code == 0, done.err
    assert _portal(fresh).read_text(encoding="utf-8") == _filled_portal(NEW_ORIGIN)
    assert f'allowed_origins = ["{NEW_ORIGIN}"]' in _sites(fresh).read_text(encoding="utf-8")


def test_공개_주소를_손으로_먼저_고친_뒤_이름을_바꾸면_더할_출처를_알린다(fresh: Bundle) -> None:
    _set_up(fresh)
    _edit(_portal(fresh), f'"{ORIGIN}"', f'"{NEW_ORIGIN}"')

    done = fresh.run("setup", "--server-name", NEW_SERVER)

    assert done.code == 0, done.err
    assert "allowed_origins" in done.out
    assert NEW_ORIGIN in done.out


def test_문서_검색_서버의_비밀을_만들지_못하면_설정_파일_둘을_쓰기_전에_끝난다(
    fresh: Bundle,
) -> None:
    done = fresh.run(*_setup_args(fresh), FAKE_OPENSSL_FAILS_AT="3")

    assert done.code == 1
    assert _lines(_sites(fresh), "issuer =") == ['issuer = "https://www.example.com"']
    assert _sites(fresh).read_text(encoding="utf-8") == _template("site/sites.toml")
    assert _portal(fresh).read_text(encoding="utf-8") == _template("portal/portal.toml")


def test_개인_키를_새로_만들면_알리고_이미_채운_공개_키_칸은_바꿀_값을_알린다(
    fresh: Bundle,
) -> None:
    first = fresh.run(*_setup_args(fresh))
    _place_certificates(fresh)
    (fresh.root / "agent-os" / "portal" / "keys" / "portal.pem").unlink()
    before = _site_bytes(fresh)

    done = fresh.run("setup")

    assert "위젯 테스트 페이지의 개인 키" in first.out
    assert done.code == 0, done.err
    assert "위젯 테스트 페이지의 개인 키" in done.out
    assert PUBLIC_KEY.strip() in done.out
    assert "docker compose restart serve widget portal" in done.out
    assert _site_bytes(fresh) == before


def test_띄어_쓴_머리의_뒤_사이트는_첫_블록이_아니다(fresh: Bundle) -> None:
    second = SECOND_SITE.replace("[[sites]]", "[[ sites ]]")
    _write(_sites(fresh), _sites(fresh).read_text(encoding="utf-8") + second)

    done = fresh.run(*_setup_args(fresh))

    assert done.code == 0, done.err
    assert _lines(_sites(fresh), "agents =") == ['agents = ["assistant"]', 'agents = ["calc"]']
    assert _sites(fresh).read_text(encoding="utf-8") == _filled_sites() + second


# --- 모델 서버를 잇는 일 --------------------------------------------------------------------

KEY_ENV = "MODEL_SERVER_API_KEY"
# Compose 가 `.env` 에서 바꿔 읽는 글자(`$`, `#`, 따옴표, 빈칸, `\`)를 담은 키다. `_quoted` 의 꼴을
# 컨테이너가 어떻게 받는지는 `.scratch/deploy-package/probes/model_key_env/` 의 값들이 쟀다.
SPECIAL_KEY = """ sk-9f $HOME ${x} #a 'b' "c" \\d\\n $"""


def _manifest(bundle: Bundle) -> PluginManifest:
    """쓰인 모델 파일을 서버가 읽는 코드로 읽는다."""
    reader = FilesystemPlugins(bundle.plugins)
    manifest = reader.read_manifest(PluginKind.MODEL, PluginName("model-server"))
    assert manifest is not None
    return manifest


def _env_value(env: Path, name: str) -> list[str]:
    prefix = f"{name}="
    lines = env.read_text(encoding="utf-8").split("\n")
    return [line.removeprefix(prefix) for line in lines if line.startswith(prefix)]


def _quoted(value: str) -> str:
    """`.env` 에 적혀야 하는 꼴(프로브의 `double`)."""
    escaped = value.replace("\\", "\\\\").replace('"', '\\"').replace("$", "\\$")
    return f'"{escaped}"'


def _model_calls(done: Done) -> list[Call]:
    return [call for call in done.calls if call.args[:2] == ("compose", "run")]


def _everything_but_files(done: Done) -> str:
    """화면의 글과 docker 가 받은 인자와 표준 입력."""
    calls = "\n".join(" ".join(call.args) + "\n" + call.stdin for call in done.calls)
    return done.out + done.err + calls


def test_setup_은_모델_파일을_플러그인_볼륨에_두고_기본_모델로_삼는다(fresh: Bundle) -> None:
    done = fresh.run(*_setup_args(fresh))

    assert done.code == 0, done.out + done.err
    assert fresh.model_file.read_text(encoding="utf-8") == MODEL_FILE
    manifest = _manifest(fresh)
    assert (manifest.base_url, manifest.model_id) == (MODEL_URL, MODEL_ID)
    assert manifest.api_key_env is None
    assert _env_value(fresh.agent_os_env, "AGENT_OS_MODEL") == ["model-server"]
    assert _env_value(fresh.agent_os_env, KEY_ENV) == []
    assert MODEL_URL in done.out
    assert MODEL_ID in done.out
    # 볼륨에 쓰는 것은 그 폴더의 Compose 로 띄운 serve 이미지의 컨테이너다(이미지의 사용자 10001).
    (write,) = _model_calls(done)
    assert write.folder == "agent-os"
    assert write.args[:9] == (
        "compose", "run", "--rm", "--no-deps", "-T", "--entrypoint", "python", "serve", "-c",
    )  # fmt: skip
    assert write.args[10:] == ("write", "/app/plugins", "model-server", KEY_ENV)
    assert not any(MODEL_URL in argument for argument in write.args)
    assert list(fresh.plugins.glob(".model-check-*")) == []


@pytest.mark.parametrize(
    ("url", "model"),
    [
        ("HTTPS://LLM.Example.com/v1/", "gemma-4"),
        ("http://[::1]:8000/v1#조각", 'org/모델 "v2" \\ $HOME'),
    ],
)
def test_주소와_모델_이름은_운영자가_준_글자_그대로_적는다(
    fresh: Bundle, url: str, model: str
) -> None:
    done = fresh.run(*_setup_args(fresh)[:-3], url, "--model-name", model)

    assert done.code == 0, done.out + done.err
    manifest = _manifest(fresh)
    assert (manifest.base_url, manifest.model_id) == (url, model)


@pytest.mark.parametrize(
    ("url", "reason"),
    [
        ("10.0.0.5:8000/v1", "http 나 https"),
        ("ftp://10.0.0.5/v1", "http 나 https"),
        ("http://10.0.0.5:8000/v1?key=pw-secret-31", "쿼리 문자열"),
        ("http://user:pw-secret-31@10.0.0.5:8000/v1", "사용자 정보"),
        ("http:///v1", "호스트"),
    ],
)
def test_서버가_거부하는_주소면_까닭을_보이고_모델_파일을_두지_않고_1_이다(
    fresh: Bundle, url: str, reason: str
) -> None:
    done = fresh.run(*_setup_args(fresh)[:-3], url, "--model-name", MODEL_ID)

    assert done.code == 1, done.out + done.err
    assert reason in done.err
    assert "pw-secret-31" not in done.out + done.err
    assert "--model-url" in done.err
    assert not fresh.model_file.exists()
    assert list(fresh.plugins.glob(".model-check-*")) == []
    assert _env_value(fresh.agent_os_env, "AGENT_OS_MODEL") == ["claude-opus-5"]
    # 그 자리에서 끝난다. 뒤의 일(인증서 놓기)은 하지 않는다.
    assert _placing(done) == []


def test_읽어_보는_컨테이너가_실패하면_모델_파일을_두지_않고_1_이다(fresh: Bundle) -> None:
    done = fresh.run(*_setup_args(fresh), FAKE_MODEL_FAILS="write")

    assert done.code == 1, done.out + done.err
    assert "model-server" in done.err
    assert not fresh.model_file.exists()
    assert _env_value(fresh.agent_os_env, "AGENT_OS_MODEL") == ["claude-opus-5"]


def test_지금_모델_파일을_읽는_컨테이너가_실패하면_아무것도_고치지_않고_1_이다(
    fresh: Bundle,
) -> None:
    _set_up(fresh)
    before = _snapshot(fresh)

    done = fresh.run("setup", FAKE_MODEL_FAILS="read")

    assert done.code == 1, done.out + done.err
    assert "모델 파일" in done.err
    assert _snapshot(fresh) == before


def test_setup_은_모델_서버에_접속하지_않는다(fresh: Bundle) -> None:
    with FakeModelServer() as server:
        done = fresh.run(*_setup_args(fresh)[:-3], server.base_url, "--model-name", MODEL_ID)

        assert done.code == 0, done.out + done.err
        assert server.opened_connections == 0


@pytest.mark.parametrize("key", ["sk-plain_0123", SPECIAL_KEY])
def test_키는_env_에만_두고_모델_파일에는_변수_이름만_적는다(fresh: Bundle, key: str) -> None:
    done = fresh.run(*_setup_args(fresh), MODEL_SERVER_API_KEY=key)

    assert done.code == 0, done.out + done.err
    assert _env_value(fresh.agent_os_env, KEY_ENV) == [_quoted(key)]
    assert _manifest(fresh).api_key_env == KEY_ENV
    assert key not in fresh.model_file.read_text(encoding="utf-8")
    assert key not in _everything_but_files(done)
    assert "sk-" not in _everything_but_files(done)


@pytest.mark.parametrize("key", ["sk-first\nsecret-tail", "sk-first\rsecret-tail"])
def test_키에_줄바꿈이_있으면_그것을_알리고_아무것도_하지_않는다(fresh: Bundle, key: str) -> None:
    done = fresh.run(*_setup_args(fresh), MODEL_SERVER_API_KEY=key)

    assert done.code == 1, done.out + done.err
    assert "줄바꿈" in done.err
    assert "secret-tail" not in done.out + done.err
    assert not fresh.agent_os_env.exists()
    assert done.runs == []


@pytest.mark.parametrize(
    "args",
    [
        ("--model-key", "sk-option-77"),
        ("--model-api-key=sk-option-77",),
        ("--api-key", "sk-option-77"),
    ],
)
def test_키는_옵션으로_받지_않고_값을_되울리지_않는다(fresh: Bundle, args: tuple[str, ...]) -> None:
    done = fresh.run(*_setup_args(fresh), *args)

    assert done.code == 2, done.out + done.err
    assert KEY_ENV in done.err
    assert "sk-option-77" not in done.out + done.err
    assert done.calls == ()


def _set_up_with_key(bundle: Bundle, key: str) -> None:
    done = bundle.run(*_setup_args(bundle), MODEL_SERVER_API_KEY=key)
    assert done.code == 0, done.out + done.err
    _place_certificates(bundle)


def _model_state(bundle: Bundle) -> tuple[bytes, int]:
    return bundle.model_file.read_bytes(), bundle.model_file.stat().st_ino


def _add_operator_cells(bundle: Bundle) -> None:
    content = bundle.model_file.read_text(encoding="utf-8")
    _write(bundle.model_file, content + "# 운영자의 주석\nmax_tokens = 4000\n")


def test_다시_치면_모델_파일과_키를_그대로_두고_키를_찍지_않는다(fresh: Bundle) -> None:
    _set_up_with_key(fresh, "sk-kept-55")
    _add_operator_cells(fresh)
    before = (_model_state(fresh), _snapshot(fresh))

    done = fresh.run("setup")

    assert done.code == 0, done.out + done.err
    assert (_model_state(fresh), _snapshot(fresh)) == before
    assert "sk-kept-55" not in _everything_but_files(done)
    assert "serve 와 worker" not in done.out


@pytest.mark.parametrize(
    ("option", "value", "field"),
    [
        ("--model-url", "https://llm.example/v1", "base_url"),
        ("--model-name", "other-model", "model_id"),
    ],
)
def test_다시_치며_주소나_이름을_바꾸면_그_칸만_고치고_다음_실행부터라고_알린다(
    fresh: Bundle, option: str, value: str, field: str
) -> None:
    _set_up(fresh)
    _add_operator_cells(fresh)
    before = fresh.model_file.read_text(encoding="utf-8")
    env = fresh.agent_os_env.read_bytes()

    done = fresh.run("setup", option, value)

    assert done.code == 0, done.out + done.err
    old = MODEL_URL if field == "base_url" else MODEL_ID
    assert fresh.model_file.read_text(encoding="utf-8") == before.replace(
        f'{field} = "{old}"', f'{field} = "{value}"'
    )
    assert fresh.agent_os_env.read_bytes() == env
    assert "다음 실행부터" in done.out
    assert "serve 와 worker" not in done.out


def test_다시_치며_거부되는_주소를_주면_지금_모델_파일이_그대로다(fresh: Bundle) -> None:
    _set_up(fresh)
    before = _model_state(fresh)

    done = fresh.run("setup", "--model-url", "ftp://10.0.0.5/v1")

    assert done.code == 1, done.out + done.err
    assert "http 나 https" in done.err
    assert _model_state(fresh) == before


def test_주소가_거부되면_새_키를_env_에_적지_않는다(fresh: Bundle) -> None:
    """적으면 그 뒤의 `up` 이 새 모델 서버의 키를 옛 모델 서버에 보낸다."""
    _set_up_with_key(fresh, "sk-old-11")
    before = _snapshot(fresh)

    done = fresh.run("setup", "--model-url", "ftp://10.0.0.5/v1", MODEL_SERVER_API_KEY="sk-new-22")

    assert done.code == 1, done.out + done.err
    assert "http 나 https" in done.err
    assert "키는 적지 않았습니다" in done.err
    assert _snapshot(fresh) == before


def test_다시_치며_키를_새로_주면_env_를_바꾸고_serve_를_다시_만들라고_알린다(
    fresh: Bundle,
) -> None:
    _set_up_with_key(fresh, "sk-old-11")
    before = _model_state(fresh)

    done = fresh.run("setup", MODEL_SERVER_API_KEY="sk-new-22")

    assert done.code == 0, done.out + done.err
    assert _env_value(fresh.agent_os_env, KEY_ENV) == [_quoted("sk-new-22")]
    assert _model_state(fresh) == before
    assert "bash manage.sh up' 을 쳐 serve 와 worker" in done.out
    assert "치기 전에도" not in done.out
    assert "sk-new-22" not in _everything_but_files(done)


def test_주소와_키를_함께_바꾸면_up_전에도_새_주소를_쓴다고_알린다(fresh: Bundle) -> None:
    """도는 serve 와 worker 에는 옛 키가 남아 있어, `up` 전의 실행은 옛 키로 새 주소에 간다."""
    _set_up_with_key(fresh, "sk-old-11")

    done = fresh.run(
        "setup", "--model-url", "https://other.example/v1", MODEL_SERVER_API_KEY="sk-new-22"
    )

    assert done.code == 0, done.out + done.err
    assert "'bash manage.sh up' 을 치기 전에도" in done.out
    assert "sk-new-22" not in _everything_but_files(done)


def test_키_없이_채운_뒤_키를_주면_모델_파일에_변수_이름을_더한다(fresh: Bundle) -> None:
    _set_up(fresh)
    _add_operator_cells(fresh)

    done = fresh.run("setup", MODEL_SERVER_API_KEY="sk-late-33")

    assert done.code == 0, done.out + done.err
    assert _manifest(fresh).api_key_env == KEY_ENV
    assert _manifest(fresh).max_tokens == 4000
    assert "serve 와 worker" in done.out


def test_env_의_키_줄을_지우고_다시_치면_모델_파일의_칸도_지운다(fresh: Bundle) -> None:
    _set_up_with_key(fresh, "sk-gone-44")
    lines = fresh.agent_os_env.read_text(encoding="utf-8").split("\n")
    _write(fresh.agent_os_env, "\n".join(x for x in lines if not x.startswith(f"{KEY_ENV}=")))

    done = fresh.run("setup")

    assert done.code == 0, done.out + done.err
    assert _manifest(fresh).api_key_env is None
    assert KEY_ENV not in fresh.model_file.read_text(encoding="utf-8")


def test_주소를_바꾸며_키를_그대로_두면_키를_없애는_법을_알린다(fresh: Bundle) -> None:
    _set_up_with_key(fresh, "sk-kept-55")

    done = fresh.run("setup", "--model-url", "https://other.example/v1")

    assert done.code == 0, done.out + done.err
    assert f"{KEY_ENV} 줄을 지우고" in done.out
    assert "sk-kept-55" not in _everything_but_files(done)


def test_운영자가_바꾼_키_변수_이름은_둔다(fresh: Bundle) -> None:
    _set_up(fresh)
    content = fresh.model_file.read_text(encoding="utf-8")
    _write(fresh.model_file, content + 'api_key_env = "MY_OWN_KEY"\n')

    done = fresh.run("setup", "--model-name", "other-model")

    assert done.code == 0, done.out + done.err
    assert _manifest(fresh).api_key_env == "MY_OWN_KEY"
    assert _manifest(fresh).model_id == "other-model"


def test_첫_설치에서_거부되면_알린_대로_옵션을_모두_주어_다시_치면_된다(fresh: Bundle) -> None:
    first = fresh.run(*_setup_args(fresh)[:-3], "ftp://10.0.0.5/v1", "--model-name", MODEL_ID)

    assert first.code == 1, first.out + first.err
    for option in ("--tls-cert", "--tls-key", "--model-url", "--model-name"):
        assert option in first.err, option

    second = fresh.run(*_setup_args(fresh))

    assert second.code == 0, second.out + second.err


def test_키_변수_이름을_바꾼_운영자에게는_그_이름의_키가_남는다고_알린다(fresh: Bundle) -> None:
    _set_up(fresh)
    content = fresh.model_file.read_text(encoding="utf-8")
    _write(fresh.model_file, content + 'api_key_env = "MY_OWN_KEY"\n')

    done = fresh.run("setup", "--model-url", "https://other.example/v1")

    assert done.code == 0, done.out + done.err
    assert 'api_key_env = "MY_OWN_KEY"' in done.out
    assert f"{KEY_ENV} 줄을 지우고" not in done.out


def test_env_에_키를_손으로_넣고_다시_치면_serve_를_다시_만들라고_알린다(fresh: Bundle) -> None:
    _set_up(fresh)
    env = fresh.agent_os_env.read_text(encoding="utf-8")
    _write(fresh.agent_os_env, env + f"{KEY_ENV}=sk-by-hand-66\n")

    done = fresh.run("setup")

    assert done.code == 0, done.out + done.err
    assert _manifest(fresh).api_key_env == KEY_ENV
    assert "serve 와 worker" in done.out
    assert "다음 실행부터" not in done.out
    assert "sk-by-hand-66" not in _everything_but_files(done)


def test_따옴표로_적은_칸_이름도_제자리에서_고친다(fresh: Bundle) -> None:
    _set_up(fresh)
    content = fresh.model_file.read_text(encoding="utf-8")
    _write(fresh.model_file, content.replace("base_url =", '"base_url" ='))

    done = fresh.run("setup", "--model-url", "https://other.example/v1")

    assert done.code == 0, done.out + done.err
    assert _manifest(fresh).base_url == "https://other.example/v1"


def test_운영자가_바꾼_기본_모델은_모델_서버를_고치지_않는_한_두고_알린다(
    fresh: Bundle,
) -> None:
    _set_up(fresh)
    env = fresh.agent_os_env.read_text(encoding="utf-8")
    _write(fresh.agent_os_env, env.replace("=model-server\n", "=claude-opus-5-6\n"))

    kept = fresh.run("setup")

    assert kept.code == 0, kept.out + kept.err
    assert _env_value(fresh.agent_os_env, "AGENT_OS_MODEL") == ["claude-opus-5-6"]
    assert "AGENT_OS_MODEL 값 claude-opus-5-6 은 그대로" in kept.out

    changed = fresh.run("setup", "--model-name", "other-model")

    assert changed.code == 0, changed.out + changed.err
    assert _env_value(fresh.agent_os_env, "AGENT_OS_MODEL") == ["model-server"]
    assert "AGENT_OS_MODEL 값을 claude-opus-5-6 에서 model-server 로 바꿨습니다" in changed.out
    assert "serve 와 worker" in changed.out
    assert "다음 실행부터" not in changed.out


@pytest.mark.parametrize(
    "broken",
    [
        "schema_version = \n",
        MODEL_FILE.replace('"openai-compatible"', '"anthropic"').replace("base_url", "# base_url"),
    ],
)
def test_지금_모델_파일에서_지금_값을_읽지_못하면_알리고_새_값으로_새로_쓴다(
    fresh: Bundle, broken: str
) -> None:
    _set_up(fresh)
    _write(fresh.model_file, broken)

    missing = fresh.run("setup")

    assert missing.code == 2, missing.out + missing.err
    assert "--model-url" in missing.err
    assert "지금의 모델 파일" in missing.err
    assert fresh.model_file.read_text(encoding="utf-8") == broken

    done = fresh.run("setup", *_MODEL_OPTIONS)

    assert done.code == 0, done.out + done.err
    assert fresh.model_file.read_text(encoding="utf-8") == MODEL_FILE


# --- 컨테이너 안에서 도는 글 -----------------------------------------------------------------


def _run_script(tmp_path: Path, script: str) -> subprocess.CompletedProcess[str]:
    """컨테이너 안에서 돌 글을 임시 폴더에서 돌린다. 주인 바꾸기(chown)는 root 가 아니면 할 수 없어
    아무것도 안 하는 것으로 가린다."""
    stubs = tmp_path / "stubs"
    _write(stubs / "chown", "#!/usr/bin/env bash\nexit 0\n")
    (stubs / "chown").chmod(0o755)
    env = dict(os.environ)
    env["PATH"] = str(stubs) + os.pathsep + env["PATH"]
    return subprocess.run(
        [_bash(), "-c", script],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
        timeout=60,
        check=False,
    )


def test_개인_키는_없을_때만_만들고_있으면_같은_공개_키를_낸다(
    fresh: Bundle, tmp_path: Path
) -> None:
    done = fresh.run(*_setup_args(fresh))
    (call,) = _key_calls(done)
    script = call.args[call.args.index("-c") + 1]
    keys = tmp_path / "keys"
    keys.mkdir()
    local = script.replace("/keys/", f"{keys.as_posix()}/")
    assert local != script

    first = _run_script(tmp_path, local)
    made = (keys / "portal.pem").read_bytes()
    second = _run_script(tmp_path, local)

    assert first.returncode == 0, first.stderr
    assert second.returncode == 0, second.stderr
    heads = [ran.stdout.splitlines()[0] for ran in (first, second)]
    assert heads == ["created", "-----BEGIN PUBLIC KEY-----"]
    assert first.stdout == "created\n" + second.stdout
    assert second.stdout.startswith("-----BEGIN PUBLIC KEY-----\n")
    assert (keys / "portal.pem").read_bytes() == made
    assert sorted(path.name for path in keys.iterdir()) == ["portal.pem"]
    assert b"BEGIN PRIVATE KEY" in made
    assert "PRIVATE" not in first.stdout + first.stderr
    if os.name == "posix":
        assert stat.S_IMODE((keys / "portal.pem").stat().st_mode) == 0o640


def _certificate() -> tuple[str, str]:
    """자체 서명 인증서와 그 키의 PEM."""
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, SERVER)])
    now = datetime.datetime.now(tz=datetime.UTC)
    certificate = (
        x509.CertificateBuilder()
        .subject_name(name)
        .issuer_name(name)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now)
        .not_valid_after(now + datetime.timedelta(days=1))
        .sign(key, hashes.SHA256())
    )
    pem = certificate.public_bytes(serialization.Encoding.PEM).decode("ascii")
    private = key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    ).decode("ascii")
    return pem, private


@pytest.mark.parametrize(
    "tail",
    [
        "-----BEGIN CERTIFICATE-----\nnot base64 !!!\n-----END CERTIFICATE-----\n",
        "-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n",
        "-----BEGIN CERTIFICATE-----\nMIIC\n",
    ],
    ids=["base64 아님", "DER 아님", "끝 줄 없음"],
)
def test_둘째_인증서_블록이_깨졌으면_아무것도_놓지_않는다(
    fresh: Bundle, tmp_path: Path, tail: str
) -> None:
    done = fresh.run(*_setup_args(fresh))
    (call,) = _placing(done)
    script = call.args[call.args.index("-c") + 1]
    certificate, private = _certificate()

    # 같은 인증서를 둘 이어 붙인 것(대조)은 놓이고, 둘째가 깨진 것은 놓이지 않는다.
    for number, chain in enumerate((certificate + certificate, certificate + tail)):
        work = tmp_path / str(number)
        _write(work / "in" / "cert", chain)
        _write(work / "in" / "key", private)
        for side in ("agent-os", "rag-engine"):
            (work / "out" / side).mkdir(parents=True)
        local = script.replace("/in/", f"{work.as_posix()}/in/")
        ran = _run_script(work, local.replace("/out/", f"{work.as_posix()}/out/"))

        placed = sorted(path.name for path in (work / "out" / "agent-os").iterdir())
        assert ran.returncode == number, f"종료 {ran.returncode}, 사슬 {number}\n{ran.stderr}"
        assert ("읽지 못하는 인증서가 있습니다" in ran.stderr) == bool(number), ran.stderr
        assert placed == ([] if number else ["fullchain.pem", "privkey.pem"]), ran.stderr


# --- 백업 -----------------------------------------------------------------------------------

_RUN = ("compose", "run", "--rm", "--no-deps", "-T")
_AGENT_OS_BACKUP = (
    *(*_RUN, "serve", "agent-os", "backup", "create"),
    *("--plugins-root", "/app/plugins", "--traces", "/data/traces", "--backups", "/data/backups"),
)
_WIDGET_BACKUP = (
    *(*_RUN, "widget-admin", "widget-admin", "backup", "create"),
    *("--backups", "/data/backups"),
)
_SEARCH_BACKUP = (*_RUN, "server", "rag-engine", "backup", "create")


def _compose(done: Done, verb: str) -> list[Call]:
    return [call for call in done.calls if call.args[:2] == ("compose", verb)]


def _rows(done: Done) -> dict[str, str]:
    """ "== 결과 ==" 아래의 `이름  결과` 줄."""
    lines = [line.strip() for line in _section(done, "결과").splitlines() if "  " in line.strip()]
    return dict(line.split("  ", 1) for line in lines)


def test_백업은_두_안내의_꼴로_세_곳을_차례로_부른다(bundle: Bundle) -> None:
    before = (bundle.agent_os_env.read_bytes(), bundle.search_env.read_bytes())

    done = bundle.run("backup")

    assert done.code == 0, done.out + done.err
    assert [(call.folder, call.args) for call in _compose(done, "run")] == [
        ("agent-os", _AGENT_OS_BACKUP),
        ("agent-os", _WIDGET_BACKUP),
        ("rag-engine", _SEARCH_BACKUP),
    ]
    assert [call.exported_compose_file for call in _compose(done, "run")] == [
        "compose.yaml:../join/agent-os.yaml",
        "compose.yaml:../join/agent-os.yaml",
        "compose.yaml:../join/rag-engine.yaml",
    ]
    assert _rows(done) == {
        "Agent OS (agent-os/)": "만들었습니다(종료 0)",
        "위젯 관리 서버 (agent-os/)": "만들었습니다(종료 0)",
        "문서 검색 서버 (rag-engine/)": "만들었습니다(종료 0)",
    }
    # 각 명령이 낸 글은 그대로 보인다.
    assert "백업을 만들었다: agent-os-20261231" in done.out
    assert "백업을 만들었다: widget-admin-20261231" in done.out
    assert "rag-engine-20261231T000000Z-command.backup" in done.out
    # 서버 밖으로 옮기지 않고, `.env` 를 고치지 않고, 컨테이너를 띄우지 않는다.
    assert _compose(done, "cp") == []
    assert done.ups == []
    assert (bundle.agent_os_env.read_bytes(), bundle.search_env.read_bytes()) == before


@pytest.mark.parametrize(
    ("service", "failed"),
    [
        ("serve", "Agent OS (agent-os/)"),
        ("widget-admin", "위젯 관리 서버 (agent-os/)"),
        ("server", "문서 검색 서버 (rag-engine/)"),
    ],
)
def test_백업_한_곳이_실패해도_나머지를_만들고_표와_1_로_끝난다(
    bundle: Bundle, service: str, failed: str
) -> None:
    done = bundle.run("backup", FAKE_RUN_FAILS=service)

    assert done.code == 1
    assert len(_compose(done, "run")) == 3
    rows = _rows(done)
    assert rows.pop(failed) == "실패했습니다(종료 1)"
    assert set(rows.values()) == {"만들었습니다(종료 0)"}
    assert f"지어낸 {service} 실패" in done.err
    assert "bash manage.sh backup" in done.err
    # 데이터베이스가 떠 있으면 켜기를 먼저 치라고 하지 않는다.
    assert "bash manage.sh up" not in done.err


@pytest.mark.parametrize(
    ("service", "database"),
    [
        ("serve", "agent-os/postgres"),
        ("widget-admin", "agent-os/widget-admin-postgres"),
        ("server", "rag-engine/postgres"),
    ],
)
def test_백업이_실패한_곳의_데이터베이스가_없으면_up_을_먼저_치라고_알린다(
    bundle: Bundle, service: str, database: str
) -> None:
    done = bundle.run("backup", FAKE_RUN_FAILS=service, FAKE_STOPPED=database)

    assert done.code == 1
    assert "데이터베이스가 떠 있지 않습니다. 'bash manage.sh up' 을 먼저" in done.err


def test_백업은_네트워크가_없으면_만든_뒤에_컨테이너를_띄운다(bundle: Bundle) -> None:
    done = bundle.run("backup")

    commands = [call.args for call in done.calls]
    create = commands.index(("network", "create", "--ipv6=false", NETWORK))
    assert create < commands.index(_AGENT_OS_BACKUP)


def test_백업은_설정을_읽지_못하는_쪽의_명령을_부르지_않고_Compose_글을_옮기지_않는다(
    bundle: Bundle,
) -> None:
    done = bundle.run("backup", FAKE_CONFIG_FAILS="rag-engine", FAKE_CONFIG_ERROR=SECRETS[3])

    assert done.code == 1
    assert [call.folder for call in _compose(done, "run")] == ["agent-os", "agent-os"]
    assert _rows(done)["문서 검색 서버 (rag-engine/)"] == "실패했습니다(설정을 읽지 못했습니다)"
    assert SECRETS[3] not in done.out + done.err
    assert "config -q" in done.err


def test_백업에서_env_가_없는_쪽은_setup_을_먼저_치라고_알린다(bundle: Bundle) -> None:
    bundle.search_env.unlink()

    done = bundle.run("backup", FAKE_CONFIG_FAILS="rag-engine")

    assert done.code == 1
    assert (
        ".env 가 없습니다. 'bash manage.sh setup' 을 먼저 치고 'bash manage.sh backup'" in done.err
    )
    assert "config -q" not in done.err


def test_백업의_화면과_인자에_비밀_값이_없다(bundle: Bundle) -> None:
    done = bundle.run("backup", FAKE_RUN_FAILS="serve server", FAKE_STOPPED="agent-os/postgres")

    seen = done.out + done.err + "\n".join(" ".join(call.args) for call in done.calls)
    for secret in SECRETS:
        assert secret not in seen


# --- 진단 모으기 ----------------------------------------------------------------------------


def _diag_folders(under: Path) -> list[Path]:
    return sorted(under.glob("diag-*"))


def _collected(under: Path) -> dict[str, str]:
    (folder,) = _diag_folders(under)
    return {path.name: path.read_text(encoding="utf-8") for path in folder.iterdir()}


def test_진단은_묶음_폴더_아래_시각이_든_폴더에_셋만_담는다(bundle: Bundle) -> None:
    done = bundle.run("diag")

    assert done.code == 0, done.out + done.err
    (folder,) = _diag_folders(bundle.root)
    assert re.fullmatch(r"diag-\d{8}-\d{6}", folder.name)
    assert set(_collected(bundle.root)) == {"status.txt", "versions.txt", DIAG_NAME}
    assert folder.name in done.out
    assert "계정 이름" in done.out
    assert "접속 주소" in done.out
    assert _rows(done) == {
        "상태 보기의 글": "담았습니다",
        "판 번호": "담았습니다",
        "문서 검색 서버의 진단 묶음": "담았습니다",
    }


def test_진단에는_상태_보기가_찍는_글을_그대로_담는다(bundle: Bundle) -> None:
    bundle.change("agent-os", "worker", "worker|False|exited|1|unless-stopped|")
    status = bundle.run("status")

    done = bundle.run("diag")

    # 상태 보기가 문제를 알려도 담는 일은 된 것이다.
    assert status.code == 1
    assert done.code == 0, done.out + done.err
    assert _collected(bundle.root)["status.txt"] == status.out + status.err


def test_진단은_상태_글을_끝까지_쓰지_못하면_담지_못했다고_알리고_1_로_끝난다(
    bundle: Bundle,
) -> None:
    # 디스크가 도중에 차면 파일에 앞부분만 남는다. 앞부분만 쓰고 실패하는 `cat` 을 `BASH_ENV` 의
    # 셸 함수로 넣는다.
    fake_cat = bundle.root.parent / "fake-cat.sh"
    fake_cat.write_text(
        "cat() {\n  command head -c 20\n  command cat >/dev/null\n  return 1\n}\n",
        encoding="utf-8",
        newline="\n",
    )

    done = bundle.run("diag", BASH_ENV=fake_cat.as_posix())

    assert done.code == 1
    assert _rows(done)["상태 보기의 글"] == "담지 못했습니다"
    assert _rows(done)["판 번호"] == "담았습니다"
    assert "상태 보기의 글을 담지 못했습니다" in done.err


def test_진단에는_판_번호_다섯을_담는다(bundle: Bundle) -> None:
    done = bundle.run("diag", FAKE_ENGINE_VERSION="28.3.3", FAKE_COMPOSE_VERSION="2.20.2")

    assert done.code == 0, done.out + done.err
    assert _collected(bundle.root)["versions.txt"].splitlines() == [
        "Agent OS (agent-os/.env): 0.1.0",
        "문서 검색 서버 (rag-engine/.env): 읽지 못했습니다(RAG_ENGINE_VERSION 줄을 보십시오)",
        "잠금 파일 (rag-engine.lock): 0.1.0-rc.7",
        "Docker Engine: 28.3.3",
        "Docker Compose: 2.20.2",
    ]


def test_진단_묶음은_안내의_명령으로_만들고_서버_컨테이너를_띄우지_않고_꺼낸다(
    bundle: Bundle,
) -> None:
    done = bundle.run("diag")

    steps = [
        call
        for call in done.calls
        if call.args[:2] in {("compose", "run"), ("compose", "up"), ("compose", "cp")}
    ]
    assert [call.folder for call in steps] == ["rag-engine"] * 3
    create, ensure, copy = (call.args for call in steps)
    command = ("compose", "run", "--rm", "--no-deps", "-T", "server")
    assert create == command + ("rag-engine", "diag", "create")
    # 컨테이너가 없으면 만들기만 하고, 있는 컨테이너는 건드리지 않는다.
    assert ensure == ("compose", "up", "--no-start", "--no-deps", "--no-recreate", "server")
    (folder,) = _diag_folders(bundle.root)
    assert copy[:3] == ("compose", "cp", f"server:/diag/{DIAG_NAME}")
    assert copy[3].replace("\\", "/").endswith(f"/{folder.name}/{DIAG_NAME}")


def test_문서_검색_서버가_멈춰_있어도_진단_묶음을_만든다(bundle: Bundle) -> None:
    bundle.containers("rag-engine")

    done = bundle.run("diag", FAKE_STOPPED="rag-engine/server rag-engine/postgres")

    assert done.code == 0, done.out + done.err
    assert [call.folder for call in _compose(done, "run")] == ["rag-engine"]
    assert DIAG_NAME in _collected(bundle.root)


def test_컨테이너를_만들지_못해도_꺼내지면_담는다(bundle: Bundle) -> None:
    done = bundle.run("diag", FAKE_UP_FAILS="rag-engine")

    assert done.code == 0, done.out + done.err
    assert DIAG_NAME in _collected(bundle.root)


@pytest.mark.parametrize(
    ("run_fails", "cp_fails", "name"),
    [
        ("server", "", DIAG_NAME),
        ("", "1", DIAG_NAME),
        ("", "", "../../agent-os/.env"),
        ("", "", ""),
    ],
)
def test_진단_묶음을_담지_못하면_나머지_둘을_담고_1_로_끝난다(
    bundle: Bundle, run_fails: str, cp_fails: str, name: str
) -> None:
    done = bundle.run("diag", FAKE_RUN_FAILS=run_fails, FAKE_CP_FAILS=cp_fails, FAKE_DIAG_NAME=name)

    assert done.code == 1
    assert set(_collected(bundle.root)) == {"status.txt", "versions.txt"}
    assert _rows(done)["문서 검색 서버의 진단 묶음"] == "담지 못했습니다"
    assert "진단 묶음을 담지 못했습니다" in done.err
    assert "계정 이름" not in done.out


def test_진단_묶음의_이름이_아닌_글로는_꺼내기를_부르지_않는다(bundle: Bundle) -> None:
    done = bundle.run("diag", FAKE_DIAG_NAME="../../agent-os/.env")

    assert _compose(done, "cp") == []
    # 안내가 "위의 글을 보고"라고 하므로 받은 글은 화면에 보인다.
    assert "../../agent-os/.env" in done.err


def test_진단_폴더와_화면에_비밀이_없고_폴더에_로그가_없다(bundle: Bundle) -> None:
    done = bundle.run("diag")

    collected = "\n".join(_collected(bundle.root).values())
    screen = done.out + done.err + "\n".join(" ".join(call.args) for call in done.calls)
    for secret in SECRETS:
        assert secret not in collected
        assert secret not in screen
    # 진단 명령이 낸 글은 운영자에게 보이기만 한다.
    assert "log-7c1d" in done.err
    assert "log-7c1d" not in collected
    assert not [call for call in done.calls if "logs" in call.args]


def test_진단은_설정을_읽지_못하는_문서_검색_서버의_Compose_글을_담지_않는다(
    bundle: Bundle,
) -> None:
    done = bundle.run("diag", FAKE_CONFIG_FAILS="rag-engine", FAKE_CONFIG_ERROR=SECRETS[3])

    assert done.code == 1
    assert _compose(done, "run") == []
    collected = _collected(bundle.root)
    assert set(collected) == {"status.txt", "versions.txt"}
    assert SECRETS[3] not in "\n".join(collected.values()) + done.out + done.err


def test_진단은_상태_글을_담은_뒤_네트워크를_만들고_컨테이너를_띄운다(bundle: Bundle) -> None:
    done = bundle.run("diag")

    commands = [call.args for call in done.calls]
    create = commands.index(("network", "create", "--ipv6=false", NETWORK))
    # 상태 보기의 네트워크 점검이 먼저라야 "네트워크가 없다"가 상태 글에 남는다.
    looked = [
        n for n, args in enumerate(commands) if args[:3] == ("network", "inspect", "--format")
    ]
    assert looked and looked[0] < create
    assert create < commands.index(_compose(done, "run")[0].args)


def test_진단은_네트워크를_만들지_못해도_끝까지_하고_결과를_보인다(bundle: Bundle) -> None:
    done = bundle.run("diag", FAKE_CREATE_FAILS="1")

    assert "지어낸 실패" in done.err
    assert {"status.txt", "versions.txt"} <= set(_collected(bundle.root))
    # 네트워크를 만드는 자리에서 멈추면 결과 표와 폴더 경로가 나오지 않는다.
    assert set(_rows(done)) == {"상태 보기의 글", "판 번호", "문서 검색 서버의 진단 묶음"}
    (folder,) = _diag_folders(bundle.root)
    assert folder.name in done.out


@pytest.mark.parametrize("form", ["상대", "절대", "홈"])
def test_진단에_다른_자리를_주면_그_아래에_만든다(bundle: Bundle, form: str) -> None:
    elsewhere = bundle.root.parent / "보낼 것"
    elsewhere.mkdir()
    places = {"상대": elsewhere.name, "절대": elsewhere.as_posix(), "홈": f"~/{elsewhere.name}"}

    done = bundle.run(
        "diag", places[form], cwd=bundle.root.parent, HOME=bundle.root.parent.as_posix()
    )

    assert done.code == 0, done.out + done.err
    assert set(_collected(elsewhere)) == {"status.txt", "versions.txt", DIAG_NAME}
    assert _diag_folders(bundle.root) == []


def test_진단에_없는_자리를_주면_만들지_않고_1_로_끝난다(bundle: Bundle) -> None:
    missing = bundle.root.parent / "없는 자리"

    done = bundle.run("diag", missing.as_posix())

    assert done.code == 1
    assert "없는 자리" in done.err
    assert not missing.exists()
    assert _compose(done, "run") == []


# 파일의 권한은 윈도의 Git Bash 에 없어 리눅스에서만 둔다.
if os.name == "posix":

    def test_꺼낸_진단_묶음의_권한을_그대로_둔다(bundle: Bundle) -> None:
        done = bundle.run("diag")

        assert done.code == 0, done.out + done.err
        (folder,) = _diag_folders(bundle.root)
        assert (folder / DIAG_NAME).stat().st_mode & 0o777 == 0o600
