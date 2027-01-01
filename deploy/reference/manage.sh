#!/usr/bin/env bash
# 통합 배포의 관리 명령이다. 자기 옆의 두 묶음 폴더(agent-os/, rag-engine/)를 함께 다룬다.
# 서버의 bash 와 docker 를 쓴다. 자기 자리 찾기와 파일의 사본, 이름 바꾸기, 지우기, 링크 풀기,
# 반입과 진단의 폴더, 반입의 해시에만 coreutils(dirname, cp, mv, rm, readlink, mkdir, mktemp, chmod,
# sha256sum)를 부른다. 윈도의 Git Bash 에서는 경로를 바꾸는 cygpath 도 부른다. 그 밖의 도구(tar,
# chown, openssl, YAML 을 읽는 프로그램)는 컨테이너 안에서 돈다.
# 비밀 값은 화면과 명령의 인자에 싣지 않는다. 그래서 .env 는 셸이 직접 읽고 쓰며, 친 명령을 되찍는
# 추적 기능(set -x)을 켜지 않는다. 실패를 알릴 때는 무엇이 실패했는지와 다음에 할 일을 함께 적는다.
set -euo pipefail

# 운영자의 셸에 남아 있으면 폴더의 .env 대신 읽히거나(Compose 의 설정 넷) cd 가 엉뚱한 곳으로
# 가는(CDPATH) 이름을 지운다. 구성 파일이 끼워 쓰는 값(AGENT_OS_VERSION 같은)은 지우지 않는다.
unset CDPATH COMPOSE_FILE COMPOSE_ENV_FILES COMPOSE_PATH_SEPARATOR COMPOSE_PROJECT_NAME
# 윈도의 Git Bash 는 '/' 로 시작하는 인자를 윈도 경로로 바꿔 docker.exe 에 넘겨, 컨테이너 안의 경로까지
# 바뀐다. 그 바꾸기를 끄고, 이 기계의 경로는 host_path 로 직접 바꿔 넘긴다. 리눅스에는 영향이 없다.
export MSYS_NO_PATHCONV=1
# 모델 서버의 키를 환경 변수로 받으면 여기서 옮겨 두고 지운다. 그 뒤에 부르는 docker 가 물려받지 않는다.
MODEL_KEY=${MODEL_SERVER_API_KEY-}
unset MODEL_SERVER_API_KEY

HERE=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
readonly HERE
readonly JOIN_NETWORK=agent-os-doc-search
readonly MIN_ENGINE=28.3.3
readonly MIN_COMPOSE=2.20.2
# 띄우는 차례이자 다루는 두 폴더다.
readonly SIDES=(rag-engine agent-os)
readonly COMPOSE_FILE_LINE='^[[:space:]]*(export[[:space:]]+)?COMPOSE_FILE[[:space:]]*='
# 상태 보기가 컨테이너마다 읽는 칸이다. inspect 의 출력에는 환경 변수의 값이 들어 있어, 이 칸만
# 골라 받고 받은 것도 그대로 화면에 내지 않는다.
readonly STATE_FORMAT='{{index .Config.Labels "com.docker.compose.service"}}|{{index .Config.Labels "com.docker.compose.oneoff"}}|{{.State.Status}}|{{.State.ExitCode}}|{{.HostConfig.RestartPolicy.Name}}|{{with .State.Health}}{{.Status}}{{end}}'
# 잇는 네트워크 안에서 문서 검색 서버를 부르는 이름이다(join/rag-engine.yaml).
readonly SEARCH_ALIAS=rag-engine
# 검색 토큰 잇기가 문서 검색 서버에 만드는 읽기 토큰의 이름, 그 토큰을 담는 Agent OS 의 .env 칸,
# serve 가 문서 검색 서버를 부르는 주소(plugins/mcp/doc-search 와 같다).
readonly TOKEN_NAME=agent-os
readonly TOKEN_VARIABLE=DOC_SEARCH_AUTHORIZATION
readonly SEARCH_URL=http://$SEARCH_ALIAS:8000/mcp
# HTTP_PROXY 가 있는데 127.0.0.1 이 빠지면 serve 의 상태 확인(자기 /health)까지 프록시로 가 serve 가
# 건강해지지 않는다.
readonly NO_PROXY_ADVICE="NO_PROXY 에 $SEARCH_ALIAS 과 127.0.0.1 을 더하십시오(no_proxy 를 쓰면 거기에도)."
# .env 의 한 줄이 `이름=` 으로 시작하는지 보는 패턴의 앞부분이다. Compose 는 `이름: 값` 꼴과 첫 줄의
# BOM 도 읽으므로, 그렇게 적힌 비밀을 없는 것으로 보고 다시 만들지 않는다.
readonly ENV_LINE_START='^[[:space:]]*(export[[:space:]]+)?'
readonly BOM=$'\xef\xbb\xbf'
readonly SERVER_NAME_PATTERN='^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$'
readonly SERVER_NAME_RULE="서버 이름은 https:// 와 포트 없이 영문자, 숫자, '.', '-' 로 적습니다(예: agent.example.com)"
# 통합 배포가 문서 검색 서버의 포트를 Agent OS 와 겹치지 않게 옮기는 줄이다.
readonly SEARCH_PORTS=(
  RAG_ENGINE_ADMIN_PORT=8445
  RAG_ENGINE_API_BIND=127.0.0.1
  RAG_ENGINE_API_PORT=9443
)
# 처음 채우기 돕기가 채우는 설정 파일 둘. 묶음에 든 틀 파일이 그대로 운영자의 파일이 된다.
readonly SITE_FILE=agent-os/site/sites.toml
readonly PORTAL_CONFIG=agent-os/portal/portal.toml
# 처음 채우기 돕기가 두는 모델 플러그인의 이름과, 그 키를 읽을 환경 변수의 이름.
readonly MODEL_PLUGIN=model-server
readonly MODEL_KEY_ENV=MODEL_SERVER_API_KEY
# 사이트 파일의 [[sites]] 머리 줄. [[sites.public_keys]] 는 다음 사이트가 아니다.
readonly SITE_HEADER='^[[:space:]]*\[\[[[:space:]]*sites[[:space:]]*\]\][[:space:]]*(#.*)?$'
# 위젯 테스트 페이지의 개인 키를 만드는 컨테이너 안에서 도는 글이다. 키가 있으면 다시 만들지 않는다. 다시
# 만들면 저장해 둔 로그인 서버의 비밀 값을 풀 수 없게 된다. 표준 출력으로 내는 것은 새로 만들었다는
# 표지(created) 한 줄과 공개 키뿐이다.
# shellcheck disable=SC2016 # 컨테이너 안의 셸이 펼칠 글이다.
readonly PORTAL_KEY='
set -eu
key=/keys/portal.pem
trap "rm -f /keys/portal.pem.manage-new" EXIT
if [ ! -e "$key" ]; then
  umask 077
  log=$(openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$key.manage-new" 2>&1) || {
    printf "%s\n" "$log" >&2
    exit 1
  }
  mv "$key.manage-new" "$key"
  echo created
fi
chown 0:10001 "$key"
chmod 640 "$key"
openssl pkey -in "$key" -passin pass: -pubout
'
# 인증서를 놓는 컨테이너 안에서 도는 글이다. 원본이 있는지 보는 일부터 덮어쓰기까지 안에서 한다.
# root 만 읽는 원본을 서버의 계정은 읽지 못하기 때문이다. 인증서 파일은 누구나 읽게 놓이므로 개인
# 키가 섞였거나 키와 짝이 아니면 아무것도 놓지 않는다. 넷을 다 쓴 뒤에 이름을 바꿔 끼워, 그 전에
# 실패하면 놓인 인증서가 그대로 남는다. 키는 프록시(그룹 101)만 읽는다.
# shellcheck disable=SC2016 # 컨테이너 안의 셸이 펼칠 글이다.
readonly PLACE_CERTIFICATES='
set -eu
for name in cert key; do
  [ -f "/in/$name" ] && [ -s "/in/$name" ] || {
    echo "$name 파일이 비었거나 보통 파일이 아닙니다" >&2
    exit 1
  }
done
fail() {
  echo "$1" >&2
  exit 1
}
if grep -q "PRIVATE KEY" /in/cert; then
  fail "인증서 파일에 개인 키가 들어 있습니다. 인증서와 키의 위치를 바꿔 주지 않았는지 보십시오"
fi
grep -q -e "-----BEGIN [A-Z0-9 ]*CERTIFICATE-----" /in/cert ||
  fail "인증서 파일이 PEM 형식이 아닙니다. -----BEGIN CERTIFICATE----- 로 시작하는 파일이어야 합니다"
# 아래의 openssl x509 는 첫 인증서만 읽는다. 뒤의 중간 인증서가 깨졌으면 프록시가 뜨지 못한다.
openssl crl2pkcs7 -nocrl -certfile /in/cert -out /dev/null 2>/dev/null ||
  fail "인증서 파일에 읽지 못하는 인증서가 있습니다. 이어 붙인 중간 인증서까지 온전한지 보십시오"
grep -q -e "-----BEGIN [A-Z ]*PRIVATE KEY-----" /in/key ||
  fail "키 파일이 PEM 형식이 아닙니다. -----BEGIN PRIVATE KEY----- 같은 줄이 있는 파일이어야 합니다"
cert_public=$(openssl x509 -in /in/cert -noout -pubkey) ||
  fail "인증서 파일을 읽지 못했습니다. PEM 형식의 인증서여야 합니다"
key_public=$(openssl pkey -in /in/key -passin pass: -pubout) ||
  fail "키 파일을 읽지 못했습니다. 암호를 걸지 않은 PEM 형식의 개인 키여야 합니다"
[ "$cert_public" = "$key_public" ] || fail "인증서와 키가 서로 짝이 아닙니다"
trap "rm -f /out/*/*.manage-new" EXIT
umask 077
for dir in /out/agent-os /out/rag-engine; do
  rm -f "$dir/fullchain.pem.manage-new" "$dir/privkey.pem.manage-new"
  cp /in/cert "$dir/fullchain.pem.manage-new"
  chown 0:0 "$dir/fullchain.pem.manage-new"
  chmod 644 "$dir/fullchain.pem.manage-new"
  cp /in/key "$dir/privkey.pem.manage-new"
  chown 0:101 "$dir/privkey.pem.manage-new"
  chmod 640 "$dir/privkey.pem.manage-new"
done
for dir in /out/agent-os /out/rag-engine; do
  mv -f "$dir/fullchain.pem.manage-new" "$dir/fullchain.pem"
  mv -f "$dir/privkey.pem.manage-new" "$dir/privkey.pem"
done
'

# Agent OS 의 플러그인 볼륨에서 모델 파일(models/model-server/plugin.toml)을 읽고 쓰는, serve 이미지
# 컨테이너 안의 파이썬 글이다. 판정은 서버가 모델 파일을 읽는 코드가 한다. 주소의 규칙을 여기에 다시
# 짓지 않는다. 그 코드가 주소를 거부하는 문구는 적은 값을 되울리지 않는다.
# 인자는 `read` 나 `write`, 플러그인 루트, 모델 플러그인의 이름, 키를 읽을 환경 변수의 이름이다.
# - `read`: 파일이 없으면 아무것도 찍지 않는다. 읽으면 `ok`, 주소, 모델 이름, 키 칸(없으면 빈 줄)을
#   줄마다, 읽지 못하거나 OpenAI 호환 모델이 아니면 `broken` 과 까닭을 찍는다.
# - `write`: 표준 입력의 네 줄(주소, 모델 이름, 이번에 키를 받았는가, .env 에 키가 있는가)로 새 파일을
#   만들거나 지금 파일의 세 칸만 고친다. 운영자가 고친 다른 줄은 둔다. 임시 자리에 먼저 써서 서버의
#   코드로 읽어 보고, 거부되면 까닭을 내고 1 로 끝나며 파일을 두지 않는다. 결과로 `same`, `created`,
#   `changed` 가운데 하나와 쓴 뒤의 키 칸을 줄마다 찍는다. 임시 자리를 루트 안에 두는 까닭은 serve
#   컨테이너의 루트 파일시스템이 읽기 전용이고, 같은 볼륨이어야 이름을 바꿔 끼울 수 있어서다.
# shellcheck disable=SC2016 # 컨테이너 안의 파이썬이 읽을 글이다.
readonly MODEL_FILE_SCRIPT='
import json
import re
import shutil
import sys
import tempfile
from pathlib import Path

from agent_os.adapters.filesystem import FilesystemPlugins
from agent_os.core.ports import PluginError
from agent_os.sdk import PluginKind, PluginName

mode = sys.argv[1]
root = Path(sys.argv[2])
NAME = PluginName(sys.argv[3])
KEY_ENV = sys.argv[4]


def load(root):
    return FilesystemPlugins(root).read_manifest(PluginKind.MODEL, NAME)


def reason(error):
    text = str(error)
    return text.partition("\n")[2] or text


target = root / "models" / NAME / "plugin.toml"
broken = ""
try:
    current = load(root)
except PluginError as error:
    current, broken = None, reason(error)
if current is not None and current.provider != "openai-compatible":
    current, broken = None, "provider 가 openai-compatible 이 아니다"

if mode == "read":
    if broken:
        print("broken", broken, sep="\n")
    elif current is not None:
        print("ok", current.base_url, current.model_id, current.api_key_env or "", sep="\n")
    sys.exit(0)

url, model, given, stored = sys.stdin.read().split("\n")[:4]
current_key = None if current is None else current.api_key_env
if given == "1":
    key = KEY_ENV
elif current_key not in (None, KEY_ENV):
    key = current_key
else:
    key = KEY_ENV if stored == "1" else None
wanted = (url, model, key)
if current is not None and (current.base_url, current.model_id, current_key) == wanted:
    print("same", key or "", sep="\n")
    sys.exit(0)


def cell(name, value):
    return name + " = " + json.dumps(value, ensure_ascii=False)


cells = {"model_id": model, "base_url": url, "api_key_env": key}
if current is None:
    lines = [
        cell("schema_version", "1"),
        cell("kind", "model"),
        cell("name", NAME),
        cell("version", "0.1.0"),
        cell("provider", "openai-compatible"),
    ]
    lines += [cell(name, value) for name, value in cells.items() if value is not None]
    lines.append("")
else:
    lines = []
    seen = set()
    for line in target.read_bytes().decode("utf-8").split("\n"):
        # 칸 이름을 따옴표로 적은 줄도 같은 칸이다.
        match = re.match(r"\s*([\x22\x27]?)(model_id|base_url|api_key_env)\1\s*=", line)
        if match is None:
            lines.append(line)
            continue
        seen.add(match[2])
        if cells[match[2]] is not None:
            lines.append(cell(match[2], cells[match[2]]))
    if lines and lines[-1] == "":
        lines.pop()
    lines += [cell(name, value) for name, value in cells.items() if name not in seen and value is not None]
    lines.append("")
content = "\n".join(lines).encode("utf-8")

check = Path(tempfile.mkdtemp(prefix=".model-check-", dir=root))
try:
    candidate = check / "models" / NAME / "plugin.toml"
    candidate.parent.mkdir(parents=True)
    candidate.write_bytes(content)
    try:
        loaded = load(check)
    except PluginError as error:
        sys.exit(reason(error))
    if (loaded.base_url, loaded.model_id, loaded.api_key_env) != wanted:
        sys.exit("지금 모델 파일의 꼴 때문에 칸을 고치지 못했다. 파일을 지우면 새로 만든다")
    target.parent.mkdir(parents=True, exist_ok=True)
    candidate.replace(target)
finally:
    shutil.rmtree(check, ignore_errors=True)
print("created" if current is None else "changed", key or "", sep="\n")
'

# 바꿔 끼우기 전의 새 파일. 도중에 끊기면 비밀 값이 든 사본이 남지 않게 지운다.
PENDING=""
# serve 컨테이너에서 보낸 토큰 확인의 답(check_search_token).
SEARCH_ANSWER=""
# 지금 치는 하위 명령. 다시 칠 명령을 알릴 때 쓴다.
COMMAND=""
# setup 이 받은 값과 채운 것.
SERVER_NAME=""
CERT=""
KEY=""
ANSWER=""
SECRET=""
# 모델 서버의 주소와 모델 이름. 지금 모델 파일의 값은 CURRENT_ 에 담는다. 바꾼 것을 알릴 표지도 둔다.
MODEL_URL=""
MODEL_ID=""
CURRENT_URL=""
CURRENT_ID=""
# 지금 모델 파일의 키 칸과, 쓴 뒤의 키 칸(환경 변수의 이름, 없으면 빈 글).
CURRENT_KEY_CELL=""
KEY_CELL=""
MODEL_FILE_CHANGED=""
MODEL_RESTART=""
# 운영자가 골랐던 기본 모델을 model-server 로 바꿨을 때의 옛 값.
MODEL_REPLACED=""
REPLACED_CERTIFICATES=""
# setup 을 치기 전에 Agent OS 의 .env 가 있었는가. 없었으면 서버가 떠 있을 수 없다.
SERVER_MAY_RUN=""
# 설정 파일 둘의 줄, 고친 것, 손으로 고쳐야 할 것, 끝에 알릴 값.
SITE_LINES=()
PORTAL_LINES=()
SITE_START=""
SITE_END=""
FOUND_LINE=""
PORTAL_LINE=""
EDITED=""
VALUE=""
KEY_MADE=""
PEM_FILLED=""
SITE_CHANGED=""
PORTAL_CHANGED=""
RESTART_NEEDED=""
SITE_NOTES=()
ORIGIN_LINES=()
PUBLIC_KEY=""
OLD_ORIGIN=""
PUBLIC_ORIGIN=""
ISSUER=""
PAIRS=()
MADE=()
KEPT_SETTINGS=()
# 모으기(offline save)가 만드는 중인 폴더와, 띄워 둔 임시 Compose 프로젝트의 이름. 도중에 끝나면
# 프로젝트를 내리고 폴더를 지운다.
OFFLINE_WORK=""
OFFLINE_PROJECT=""
# 일회용 도구(tar, chown, rm, python, openssl)를 부르는 이미지. 묶음의 serve 이미지다.
TOOL_IMAGE=""

cleanup() {
  # 인증서나 설정 파일을 바꾼 뒤의 일이 실패해도 칠 명령을 잃지 않는다. 다시 치면 이미 바뀌어 있다.
  print_followups >&2
  [[ -z $PENDING ]] || rm -f -- "$PENDING"
  [[ -z $OFFLINE_WORK ]] || discard_offline_work
}
trap cleanup EXIT
# Compose 는 Ctrl-C 를 받아 스스로 끝낸다. 트랩이 없으면 셸은 그대로 다음 일을 이어 간다.
trap 'exit 130' INT

die() {
  printf '%s\n' "$@" >&2
  exit 1
}

usage() {
  printf '%s\n' \
    "쓰는 법: bash manage.sh <하위 명령>" \
    "" \
    "  setup  두 폴더의 .env 와 인증서, 위젯 테스트 페이지의 키와 설정 파일을 채웁니다" \
    "  up     문서 검색 서버와 Agent OS를 차례로 띄우고 둘을 잇습니다" \
    "  down   Agent OS와 문서 검색 서버를 차례로 내립니다. 데이터는 남습니다" \
    "  status 두 묶음의 컨테이너와 판, 둘을 잇는 네트워크, 검색 토큰을 보입니다" \
    "  link-search [--replace]           검색 토큰을 만들어 Agent OS가 문서를 찾게 잇습니다" \
    "  backup 세 곳(Agent OS, 위젯 관리 서버, 문서 검색 서버)의 백업을 만듭니다" \
    "  diag [자리]                       보낼 진단을 모읍니다. 자리를 주면 그 아래에 폴더를 만듭니다" \
    "  offline save [폴더]               인터넷이 되는 PC에서 이미지와 임베딩 모델을 모읍니다" \
    "  offline load [폴더] [--sha256 값]  모은 것을 이 서버에 올립니다. 값은 모은 쪽에서 찍힌 것" \
    "  help   이 글을 보입니다" \
    "" \
    "setup 의 옵션(주지 않은 값은 화면에서 묻습니다):" \
    "    --server-name <이름>  방문자와 운영자가 브라우저에 치는 서버 이름" \
    "    --tls-cert <파일>     인증서 파일(중간 인증서를 이어 붙인 것)" \
    "    --tls-key <파일>      키 파일" \
    "    --model-url <주소>    모델 서버의 API 뿌리까지 적은 주소(vLLM 이면 /v1 까지)" \
    "    --model-name <이름>   모델 서버가 받는 모델 이름" \
    "    모델 서버의 키는 옵션으로 받지 않습니다. 화면에서 넣거나(글자가 보이지 않습니다) 환경 변수" \
    "    ${MODEL_KEY_ENV} 로 줍니다."
}

usage_error() {
  printf '%s\n' "$1" "쓰는 법은 'bash manage.sh help' 가 보여 줍니다." >&2
  exit 2
}

side_name() {
  case $1 in
    rag-engine) printf '%s' "문서 검색 서버" ;;
    agent-os) printf '%s' "Agent OS" ;;
  esac
}

# 건강해질 때까지 기다리는 한도(초). 각 단독 배포 안내 4절의 값이다.
side_wait() {
  case $1 in
    rag-engine) printf '%s' 1800 ;;
    agent-os) printf '%s' 600 ;;
  esac
}

# 판 $1 이 $2 이상인가. 앞의 v 와 뒤의 꼬리표(-rc.1 같은 것)는 보지 않는다.
version_at_least() {
  local have want index left right
  IFS=. read -r -a have <<<"${1#v}"
  IFS=. read -r -a want <<<"$2"
  for index in 0 1 2; do
    left=${have[index]:-0}
    [[ $left =~ ^[0-9]+ ]] || return 1
    left=$((10#${BASH_REMATCH[0]}))
    right=$((10#${want[index]}))
    ((left > right)) && return 0
    ((left < right)) && return 1
  done
  return 0
}

check_docker() {
  local engine compose
  engine=$(docker version --format '{{.Server.Version}}') || die \
    "Docker 에 닿지 못했습니다." \
    "'docker version' 을 쳐 Docker 가 도는지, 이 계정이 docker 를 쓸 수 있는지(아니면 앞에 sudo 를 붙입니다) 보십시오."
  compose=$(docker compose version --short) || die \
    "Docker Compose 플러그인에 닿지 못했습니다." \
    "'docker compose version' 을 쳐 보고, agent-os/README.md 1절의 '보증하는 환경'대로 설치하십시오."
  version_at_least "$engine" "$MIN_ENGINE" || die \
    "Docker Engine ${engine} 은 낮습니다. ${MIN_ENGINE} 이상이어야 합니다." \
    "agent-os/README.md 1절의 '보증하는 환경'대로 올린 뒤 다시 치십시오."
  version_at_least "$compose" "$MIN_COMPOSE" || die \
    "Docker Compose ${compose} 는 낮습니다. ${MIN_COMPOSE} 이상이어야 합니다." \
    "agent-os/README.md 1절의 '보증하는 환경'대로 올린 뒤 다시 치십시오."
}

require_env_files() {
  local side missing=()
  for side in "${SIDES[@]}"; do
    [[ -f $HERE/$side/.env ]] || missing+=("$side/.env")
  done
  ((${#missing[@]} == 0)) || die \
    "설정 파일이 없습니다: ${missing[*]}" \
    "'bash manage.sh setup' 을 먼저 치십시오."
}

ensure_join_network() {
  docker network inspect "$JOIN_NETWORK" >/dev/null 2>&1 && return 0
  docker network create --ipv6=false "$JOIN_NETWORK" >/dev/null || die \
    "두 묶음을 잇는 네트워크(${JOIN_NETWORK})를 만들지 못했습니다." \
    "위의 Docker 글을 보고 고친 뒤 'bash manage.sh ${COMMAND}' 을 다시 치십시오."
}

# 폴더 $1 의 COMPOSE_FILE 값. 그 폴더에서 -f 없이 친 docker compose 가 함께 읽을 파일이다.
# 이 값을 셈하는 자리는 여기 하나다.
compose_file_value() {
  local value=compose.yaml
  [[ ! -f $HERE/$1/compose.override.yaml ]] || value+=:compose.override.yaml
  printf '%s' "${value}:../join/$1.yaml"
}

# 파일 $1 의 COMPOSE_FILE 줄이 $2 하나뿐인가.
compose_file_line_is() {
  local line current="" matches=0
  while IFS= read -r line || [[ -n $line ]]; do
    [[ $line =~ $COMPOSE_FILE_LINE ]] || continue
    current=$line
    matches=$((matches + 1))
  done <"$1"
  [[ $matches -eq 1 && $current == "$2" ]]
}

# 파일 $2 에서 이름과 값의 쌍($3 $4, …)의 줄만 맞춘다. 맞으면 쓰지 않는다. 다른 줄과 주석은 그대로
# 둔다. $1 이 private 이면 비밀 값을 담는 파일이라, 새 내용을 쓰기 전에 주인만 읽게 한다(keep 이면
# 원본의 권한을 둔다). 값은 셸이 직접 쓰고 다른 프로그램의 인자로 넘기지 않는다.
env_set() {
  local access=$1 env=$2 line key matched index changed=""
  local lines=() out=() keys=() values=()
  local -A written=()
  shift 2
  while (($# > 0)); do
    keys+=("$1")
    values+=("$2")
    shift 2
  done
  mapfile -t lines <"$env" || return 1
  for line in "${lines[@]}"; do
    matched=""
    for index in "${!keys[@]}"; do
      key=${keys[index]}
      [[ ${line#"$BOM"} =~ $ENV_LINE_START"$key"[[:space:]]*[=:] ]] || continue
      matched=1
      if [[ -n ${written[$key]-} ]]; then
        changed=1
      else
        written[$key]=1
        [[ $line == "$key=${values[index]}" ]] || changed=1
        out+=("$key=${values[index]}")
      fi
      break
    done
    [[ -n $matched ]] || out+=("$line")
  done
  for index in "${!keys[@]}"; do
    key=${keys[index]}
    [[ -n ${written[$key]-} ]] && continue
    out+=("$key=${values[index]}")
    changed=1
  done
  [[ -n $changed ]] || return 0
  replace_file "$access" "$env" "${out[@]}"
}

# 파일 $2 의 내용을 나머지 인자(줄)로 바꿔 끼운다. $1 은 env_set 의 access 와 같다. 권한과 주인을
# 원본대로 둔 사본을 만든 뒤 내용만 새로 쓰고, 이름을 바꿔 끼운다. 링크면 가리키는 파일을 고친다. 이름을
# 바꿔 끼우면 링크가 보통 파일이 되기 때문이다.
replace_file() {
  local access=$1 target=$2
  shift 2
  if [[ -L $target ]]; then target=$(readlink -f -- "$target") || return 1; fi
  PENDING=$target.manage-new
  if cp -p -- "$target" "$PENDING" &&
    { [[ $access != private ]] || chmod go= -- "$PENDING"; } &&
    printf '%s\n' "$@" >"$PENDING" &&
    mv -f -- "$PENDING" "$target"; then
    PENDING=""
    return 0
  fi
  rm -f -- "$PENDING" 2>/dev/null || true
  PENDING=""
  return 1
}

# 파일 $1 에서 이름 $2 의 값. Compose 처럼 마지막 줄이 이긴다. 따옴표를 벗기고 뒤의 주석을 뗀다.
# 줄이 없으면 빈 글이다.
env_get() {
  local line raw=""
  while IFS= read -r line || [[ -n $line ]]; do
    [[ ${line#"$BOM"} =~ $ENV_LINE_START"$2"[[:space:]]*[=:](.*)$ ]] || continue
    raw=${BASH_REMATCH[2]%$'\r'}
  done <"$1"
  if [[ $raw =~ ^[[:space:]]*\"([^\"]*)\" || $raw =~ ^[[:space:]]*\'([^\']*)\' ]]; then
    printf '%s' "${BASH_REMATCH[1]}"
    return
  fi
  [[ $raw =~ ^[[:space:]]+# ]] && return
  raw=${raw%%[[:space:]]#*}
  raw=${raw#"${raw%%[![:space:]]*}"}
  printf '%s' "${raw%"${raw##*[![:space:]]}"}"
}

# 폴더 $1 의 .env 에서 COMPOSE_FILE 줄만 지금 폴더의 모습에 맞춘다. 맞으면 쓰지 않는다.
sync_compose_file() {
  local env=$HERE/$1/.env wanted
  wanted=$(compose_file_value "$1")
  compose_file_line_is "$env" "COMPOSE_FILE=$wanted" && return 0
  env_set keep "$env" COMPOSE_FILE "$wanted"
}

# 폴더 $1 에서 docker compose 를 부른다. 읽을 구성 파일은 그 폴더의 .env 가 정한다.
compose_in() {
  local side=$1
  shift
  (cd -- "$HERE/$side" && docker compose "$@")
}

# 끄기와 상태 보기는 .env 를 고치지 않는다. 그래서 .env 의 COMPOSE_FILE 줄이 낡았어도 켜기가 띄울
# 모습 그대로 읽도록, 지금 폴더의 모습에서 셈한 값을 넘긴다(지운 override 파일을 가리키는 줄이
# 남으면 Compose 가 아무것도 하지 못한다).
compose_current() {
  local COMPOSE_FILE
  COMPOSE_FILE=$(compose_file_value "$1")
  export COMPOSE_FILE
  compose_in "$@"
}

# 운영자에게 칠 명령으로 보일 글이다. 폴더 $1 에서 나머지 인자를 docker compose 에 준다. 이
# 스크립트와 같은 구성 파일을 읽게 COMPOSE_FILE 을 붙인다(.env 의 줄이 낡았을 수 있다).
compose_hint() {
  local side=$1
  shift
  printf 'cd "%s" && COMPOSE_FILE=%s docker compose %s' \
    "$HERE/$side" "$(compose_file_value "$side")" "$*"
}

valid_server_name() {
  [[ $1 =~ $SERVER_NAME_PATTERN && $1 != "$SEARCH_ALIAS" ]]
}

require_value() {
  [[ -n ${2-} ]] || usage_error "$1 뒤에 값이 없습니다."
}

# 모델 서버의 값은 한 줄이다. 줄바꿈이 든 값은 설정 파일에 담을 수 없다.
require_one_line() {
  require_value "$@"
  [[ $2 != *[$'\n\r']* ]] || usage_error "$1 의 값에 줄바꿈 글자가 있습니다."
}

# setup 의 옵션을 SERVER_NAME, CERT, KEY, MODEL_URL, MODEL_ID 에 담는다.
parse_setup_options() {
  while (($# > 0)); do
    case $1 in
      --server-name)
        require_value "$@"
        SERVER_NAME=${2,,}
        valid_server_name "$SERVER_NAME" || usage_error "서버 이름이 아닙니다: $2 ($SERVER_NAME_RULE)"
        ;;
      --tls-cert)
        require_value "$@"
        CERT=$2
        ;;
      --tls-key)
        require_value "$@"
        KEY=$2
        ;;
      --model-url)
        require_one_line "$@"
        MODEL_URL=$2
        ;;
      --model-name)
        require_one_line "$@"
        MODEL_ID=$2
        ;;
      # 값을 되울리지 않으려고 따로 받는다.
      --api-key* | --model-key* | --model-api-key*)
        usage_error "모델 서버의 키는 옵션으로 받지 않습니다. 화면에서 넣거나 환경 변수 ${MODEL_KEY_ENV} 로 주십시오."
        ;;
      *) usage_error "setup 이 모르는 인자입니다: ${1%%=*}" ;;
    esac
    shift 2
  done
}

# 이미 있는 .env 를 이 계정이 읽고 고칠 수 있는지, 없으면 만들 양식이 있는지 본다.
require_env_access() {
  local side env
  for side in "${SIDES[@]}"; do
    env=$HERE/$side/.env
    if [[ -e $env ]]; then
      [[ -f $env && -r $env && -w $env ]] || die \
        "${side}/.env 를 읽거나 고칠 수 없습니다. 파일의 주인과 권한을 보십시오." \
        "sudo 로 만든 파일이면 'sudo bash manage.sh setup' 을 치십시오."
    else
      [[ -f $env.example ]] || die \
        "${side}/.env.example 이 없습니다. 묶음을 다시 풀어 그 파일을 가져오십시오."
    fi
  done
}

# 문서 검색 서버가 받는 서버 이름 가운데 처음 나오는 바깥 이름이다. 손으로 적은 주소(https://…)나
# 무늬(*.…)처럼 서버 이름의 꼴이 아닌 것은 건너뛴다. 없으면 빈 글이다.
current_server_name() {
  local env=$HERE/rag-engine/.env host
  local hosts=()
  [[ -f $env ]] || return 0
  IFS=, read -r -a hosts <<<"$(env_get "$env" RAG_ALLOWED_HOSTS)"
  for host in "${hosts[@]}"; do
    host=${host//[[:space:]]/}
    if valid_server_name "${host,,}"; then
      printf '%s' "$host"
      return 0
    fi
  done
}

# 지금 목록($3)의 옛 서버 이름($1)을 새 이름($2)으로 바꾸고 rag-engine 이 들게 한 목록.
# 운영자가 더한 다른 이름은 둔다.
allowed_hosts() {
  local old=$1 new=$2 host list=""
  local hosts=()
  IFS=, read -r -a hosts <<<"$3"
  [[ -n $old ]] || hosts=("$new" "${hosts[@]}")
  for host in "${hosts[@]}" "$SEARCH_ALIAS"; do
    host=${host//[[:space:]]/}
    if [[ -n $old && ${host,,} == "${old,,}" ]]; then host=$new; fi
    [[ -z $host || ",${list,,}," == *",${host,,},"* ]] || list+=${list:+,}$host
  done
  printf '%s' "$list"
}

certificates_placed() {
  local side
  for side in "${SIDES[@]}"; do
    [[ -f $HERE/$side/tls/fullchain.pem && -f $HERE/$side/tls/privkey.pem ]] || return 1
  done
}

# 화면에서 한 줄을 ANSWER 에 받는다.
ask() {
  read -r -p "$1" ANSWER || usage_error "입력이 끝나 값을 받지 못했습니다."
}

ask_required() {
  ANSWER=""
  while [[ -z $ANSWER ]]; do
    ask "$1"
  done
}

ask_server_name() {
  local current=$1 prompt="서버 이름(방문자와 운영자가 브라우저에 치는 이름)"
  [[ -z $current ]] || prompt+=" [$current]"
  while true; do
    ask "$prompt: "
    if [[ -z $ANSWER && -n $current ]]; then
      SERVER_NAME=$current
      return 0
    fi
    SERVER_NAME=${ANSWER,,}
    if valid_server_name "$SERVER_NAME"; then return 0; fi
    printf '%s\n' "$SERVER_NAME_RULE" >&2
  done
}

# $1 이 비어 있지 않으면 놓인 인증서가 있다. 그때 빈 답은 그대로 두라는 뜻이다.
ask_certificates() {
  if [[ -z $CERT ]]; then
    if [[ -n $1 && -z $KEY ]]; then
      ask "인증서 파일의 위치(비우면 지금 인증서를 그대로 둡니다): "
      CERT=$ANSWER
      [[ -n $CERT ]] || return 0
    else
      ask_required "인증서 파일의 위치(중간 인증서를 이어 붙인 것): "
      CERT=$ANSWER
    fi
  fi
  if [[ -z $KEY ]]; then
    ask_required "키 파일의 위치: "
    KEY=$ANSWER
  fi
}

# 값 하나를 묻는다. 지금 값($2)이 있으면 보이고 빈 답은 그 값이다. 없으면 답할 때까지 묻는다.
ask_value() {
  local prompt=$1
  [[ -z $2 ]] || prompt+=" [$2]"
  while true; do
    ask "$prompt: "
    [[ -z $ANSWER ]] || return 0
    if [[ -n $2 ]]; then
      ANSWER=$2
      return 0
    fi
  done
}

# Agent OS 의 .env 에 모델 서버의 키가 적혀 있는가. 값은 보지 않는다.
model_key_stored() {
  local env=$HERE/agent-os/.env
  [[ -f $env && -n $(env_get "$env" "$MODEL_KEY_ENV") ]]
}

# 키는 글자를 보이지 않게 받고, 앞뒤의 빈칸까지 친 대로 둔다. 비우면 지금 값(없으면 키 없음)이다.
ask_model_key() {
  local prompt="모델 서버의 API 키(요구하지 않으면 비웁니다. 화면에 보이지 않습니다): "
  if model_key_stored; then
    prompt="모델 서버의 API 키(이미 적혀 있습니다. 비우면 그대로 둡니다. 화면에 보이지 않습니다): "
  fi
  IFS= read -r -s -p "$prompt" MODEL_KEY || usage_error "입력이 끝나 값을 받지 못했습니다."
  printf '\n' >&2
}

# 옵션에 없는 값을 화면에서 묻는다. 입력이 화면이 아니면 묻지 않고, 지금 값이 없는 것을 알리고 끝난다.
gather_inputs() {
  local current placed=""
  local missing=()
  current=$(current_server_name)
  if certificates_placed; then placed=1; fi

  if [[ ! -t 0 ]]; then
    [[ -n $SERVER_NAME || -n $current ]] || missing+=(--server-name)
    if [[ -n $CERT$KEY || -z $placed ]]; then
      [[ -n $CERT ]] || missing+=(--tls-cert)
      [[ -n $KEY ]] || missing+=(--tls-key)
    fi
    [[ -n $MODEL_URL$CURRENT_URL ]] || missing+=(--model-url)
    [[ -n $MODEL_ID$CURRENT_ID ]] || missing+=(--model-name)
    ((${#missing[@]} == 0)) || usage_error "값이 빠졌습니다: ${missing[*]}"
    SERVER_NAME=${SERVER_NAME:-$current}
    MODEL_URL=${MODEL_URL:-$CURRENT_URL}
    MODEL_ID=${MODEL_ID:-$CURRENT_ID}
    return 0
  fi

  [[ -n $SERVER_NAME ]] || ask_server_name "$current"
  ask_certificates "$placed"
  if [[ -z $MODEL_URL ]]; then
    ask_value "모델 서버의 주소(API 뿌리까지. vLLM 이면 /v1 까지)" "$CURRENT_URL"
    MODEL_URL=$ANSWER
  fi
  if [[ -z $MODEL_ID ]]; then
    ask_value "모델 서버가 받는 모델 이름" "$CURRENT_ID"
    MODEL_ID=$ANSWER
  fi
  [[ -n $MODEL_KEY ]] || ask_model_key
}

# 폴더 $1 에 .env 가 없으면 양식에서 만든다. 만드는 순간부터 주인만 읽는다.
create_env_file() {
  local env=$HERE/$1/.env
  local lines=()
  [[ ! -e $env ]] || return 0
  mapfile -t lines <"$env.example" || return 1
  PENDING=$env.manage-new
  rm -f -- "$PENDING" || return 1
  (umask 077 && printf '%s\n' "${lines[@]}" >"$PENDING") || return 1
  mv -f -- "$PENDING" "$env" || return 1
  PENDING=""
}

# 비밀 값 하나를 SECRET 에 만든다. 서버의 openssl 이 아니라 serve 이미지의 것을 쓰고, 출력이
# 서버의 로그에 남지 않게 로그를 끈 컨테이너로 띄운다.
new_secret() {
  SECRET=$(docker run --rm --log-driver none --network none --entrypoint openssl "$TOOL_IMAGE" \
    rand -hex 32 </dev/null) || die \
    "비밀 값을 만들지 못했습니다." \
    "위의 Docker 글을 보고 고친 뒤 '$(retry_command)' 을 다시 치십시오."
  # 값은 오류 글에도 싣지 않는다.
  [[ $SECRET =~ ^[0-9a-f]{64}$ ]] || die \
    "비밀 값을 만드는 컨테이너가 16진수 64자가 아닌 글을 냈습니다." \
    "'docker version' 으로 Docker 를 확인한 뒤 '$(retry_command)' 을 다시 치십시오."
}

# 파일 $1 에서 비어 있는 비밀 칸($2 …)만 새로 만들어 PAIRS 에 더한다.
add_missing_secrets() {
  local env=$1 name
  shift
  for name in "$@"; do
    [[ -z $(env_get "$env" "$name") ]] || continue
    new_secret
    PAIRS+=("$name" "$SECRET")
    MADE+=("$name")
  done
}

# 도중에 실패했을 때 다시 칠 명령. 서버 이름을 함께 주어야, 설정 파일 둘만 새 이름으로 바뀐 채
# 멈췄어도 그 이름으로 마저 채운다.
retry_command() {
  printf '%s' "bash manage.sh setup --server-name ${SERVER_NAME}"
}

# PAIRS 와 COMPOSE_FILE 줄을 폴더 $1 의 .env 에 쓴다.
write_env() {
  env_set private "$HERE/$1/.env" "${PAIRS[@]}" COMPOSE_FILE "$(compose_file_value "$1")" || die \
    "${1}/.env 를 고치지 못했습니다. 'ls -la \"${HERE}/${1}\"' 로 .env 와 폴더의 주인과 권한을 고친 뒤" \
    "'$(retry_command)' 을 다시 치십시오."
}

# 값 $1 을 .env 에 적는 꼴. 큰따옴표로 감싸고 `\`, `"`, `$` 앞에 `\` 를 붙인다. `$`, `#`, 따옴표,
# 빈칸, `\` 가 든 값을 Compose 2.20.2 와 5.8.1 이 컨테이너에 그대로 준 꼴이다
# (`.scratch/deploy-package/probes/model_key_env/`). 작은따옴표 꼴은 `\` 로 끝나는 값을 읽지 못했다.
env_quote() {
  # shellcheck disable=SC1003 # `\` 한 글자다. 작은따옴표를 막으려는 것이 아니다.
  local value=$1 slash='\' quote='"' dollar='$'
  value=${value//"$slash"/"$slash$slash"}
  value=${value//"$quote"/"$slash$quote"}
  value=${value//"$dollar"/"$slash$dollar"}
  printf '"%s"' "$value"
}

# 파일 $1 에 줄 $2 가 글자 그대로 있는가.
file_has_line() {
  local line
  while IFS= read -r line || [[ -n $line ]]; do
    [[ $line != "$2" ]] || return 0
  done <"$1"
  return 1
}

fill_agent_os_env() {
  PAIRS=()
  add_missing_secrets "$HERE/agent-os/.env" \
    AGENT_OS_DATABASE_PASSWORD WIDGET_ADMIN_DATABASE_PASSWORD
  write_env agent-os
}

# 모델 파일을 다루는 글을 serve 컨테이너에서 돌린다. $1 은 read 나 write 다. 그 폴더의 Compose 로 띄워
# 플러그인 볼륨이 붙고, 이미지의 사용자(uid 10001)로 쓴다. 표준 입력은 부르는 쪽이 정한다.
model_tool() {
  compose_current agent-os run --rm --no-deps -T --entrypoint python serve \
    -c "$MODEL_FILE_SCRIPT" "$1" /app/plugins "$MODEL_PLUGIN" "$MODEL_KEY_ENV"
}

# 다시 칠 때 지금 모델 파일의 주소와 모델 이름을 CURRENT_URL, CURRENT_ID 에 담는다. 데이터베이스
# 비밀번호가 아직 없으면 컨테이너를 띄울 수 없고, 서버가 뜬 적도 없어 모델 파일이 없다.
read_current_model() {
  local env=$HERE/agent-os/.env out
  local lines=()
  [[ -f $env ]] || return 0
  [[ -n $(env_get "$env" AGENT_OS_DATABASE_PASSWORD) &&
    -n $(env_get "$env" WIDGET_ADMIN_DATABASE_PASSWORD) ]] || return 0
  resolve_image
  ensure_join_network
  out=$(model_tool read </dev/null) || die \
    "지금의 모델 파일을 읽지 못했습니다. 아무것도 고치지 않았습니다." \
    "위의 Docker 글을 보고 고친 뒤 'bash manage.sh setup' 을 다시 치십시오."
  mapfile -t lines <<<"$out"
  case ${lines[0]-} in
    ok)
      CURRENT_URL=${lines[1]-}
      CURRENT_ID=${lines[2]-}
      CURRENT_KEY_CELL=${lines[3]-}
      ;;
    broken)
      printf '%s\n' "지금의 모델 파일(models/${MODEL_PLUGIN}/plugin.toml)에서 지금 값을 읽지 못했습니다." \
        "${lines[@]:1}" "주소와 모델 이름을 주면 새로 씁니다." >&2
      ;;
  esac
}

# 모델 파일을 두고, 받은 키와 기본 모델의 이름을 .env 에 적는다. 거부되면 파일을 두지 않고 끝난다.
# .env 는 파일이 판정을 지난 뒤에 적는다. 먼저 적으면 거부된 뒤의 up 이 새 키를 옛 모델 서버에 보낸다.
# 운영자가 다른 기본 모델을 골랐으면 모델 파일이 바뀌지 않는 한 그 줄을 두고, 바꾸면 옛 값을 알린다.
write_model_file() {
  local env=$HERE/agent-os/.env given=0 stored=0 result current example quoted changed="" replaced=""
  local lines=() unsaved=""
  [[ -z $MODEL_KEY ]] || given=1
  if model_key_stored; then stored=1; fi
  [[ -z $MODEL_KEY ]] || unsaved=" 이번에 준 모델 서버의 키는 적지 않았습니다."
  result=$(printf '%s\n' "$MODEL_URL" "$MODEL_ID" "$given" "$stored" | model_tool write) || die \
    "모델 파일(models/${MODEL_PLUGIN}/plugin.toml)을 두지 않았습니다.${unsaved}" \
    "위의 글을 보고 고친 뒤 '$(retry_command)' 에 --model-url 과 --model-name 을 함께 주어" \
    "다시 치십시오. 인증서를 아직 놓지 않았으면 --tls-cert 와 --tls-key 도 함께 줍니다."
  mapfile -t lines <<<"$result"
  [[ ${lines[0]-} == same ]] || MODEL_FILE_CHANGED=1
  KEY_CELL=${lines[1]-}
  # 키 칸이 새로 섰거나 바뀌었으면, 떠 있는 serve 는 그 변수를 받지 않았을 수 있다.
  [[ -z $KEY_CELL || $KEY_CELL == "$CURRENT_KEY_CELL" ]] || changed=1

  PAIRS=()
  if [[ -n $MODEL_KEY ]]; then
    quoted=$(env_quote "$MODEL_KEY")
    file_has_line "$env" "$MODEL_KEY_ENV=$quoted" || changed=1
    PAIRS+=("$MODEL_KEY_ENV" "$quoted")
  fi
  current=$(env_get "$env" AGENT_OS_MODEL)
  if [[ $current != "$MODEL_PLUGIN" ]]; then
    example=$(env_get "$env.example" AGENT_OS_MODEL)
    if [[ -z $MODEL_FILE_CHANGED && -n $current && $current != "$example" ]]; then
      KEPT_SETTINGS+=("agent-os/.env 의 AGENT_OS_MODEL 값 ${current} 은 그대로 두었습니다(모델 서버를 쓰려면 ${MODEL_PLUGIN})")
    else
      [[ $current == "$example" ]] || replaced=$current
      PAIRS+=(AGENT_OS_MODEL "$MODEL_PLUGIN")
      changed=1
    fi
  fi
  if ((${#PAIRS[@]} > 0)); then
    env_set private "$env" "${PAIRS[@]}" || die \
      "agent-os/.env 를 고치지 못했습니다. 'ls -la \"${HERE}/agent-os\"' 로 .env 와 폴더의 주인과 권한을 고친 뒤" \
      "'$(retry_command)' 을 다시 치십시오."
  fi
  MODEL_REPLACED=$replaced
  [[ -z $changed || -z $SERVER_MAY_RUN ]] || MODEL_RESTART=1
}

# 주소를 바꾸면서 키를 그대로 두었으면 옛 키가 새 모델 서버로 간다. 없애는 법을 알린다.
note_kept_key() {
  [[ -n $CURRENT_URL && $CURRENT_URL != "$MODEL_URL" && -z $MODEL_KEY && -n $KEY_CELL ]] || return 0
  if [[ $KEY_CELL == "$MODEL_KEY_ENV" ]]; then
    model_key_stored || return 0
    printf '%s\n' "" \
      "모델 서버의 키는 그대로 두었습니다. 새 모델 서버가 키를 쓰지 않으면 agent-os/.env 의" \
      "${MODEL_KEY_ENV} 줄을 지우고 'bash manage.sh setup' 을 다시 치십시오."
  else
    printf '%s\n' "" \
      "모델 파일의 api_key_env = \"${KEY_CELL}\" 는 그대로 두었습니다. 새 모델 서버가 그 키를 쓰지" \
      "않으면 모델 파일의 그 칸을 지우십시오."
  fi
}

# .env 에 쓸 값을 PAIRS 에 담는다. 쓰는 것은 부르는 쪽이 한다.
prepare_search_env() {
  local env=$HERE/rag-engine/.env old hosts pair name value
  PAIRS=()
  add_missing_secrets "$env" POSTGRES_PASSWORD QDRANT_API_KEY

  old=$(current_server_name)
  hosts=$(env_get "$env" RAG_ALLOWED_HOSTS)
  hosts=${hosts//[[:space:]]/}
  # 목록에 이미 있는 이름을 주면 다른 이름을 그 이름으로 바꾸지 않는다. 호스트 이름은 대소문자를
  # 가리지 않는다.
  [[ ",${hosts,,}," != *",${SERVER_NAME,,},"* ]] || old=$SERVER_NAME
  if [[ ${SERVER_NAME,,} != "${old,,}" || ",${hosts,,}," != *",$SEARCH_ALIAS,"* ]]; then
    PAIRS+=(RAG_ALLOWED_HOSTS "$(allowed_hosts "$old" "$SERVER_NAME" "$hosts")")
  fi
  # 운영자가 바꾼 값(API 포트를 연 것 같은)은 되돌리지 않고 없거나 빈 칸만 채운다. 다른 값은 알린다.
  for pair in "${SEARCH_PORTS[@]}"; do
    name=${pair%%=*}
    value=$(env_get "$env" "$name")
    if [[ -z $value ]]; then
      PAIRS+=("$name" "${pair#*=}")
    elif [[ $value != "${pair#*=}" ]]; then
      KEPT_SETTINGS+=("rag-engine/.env 의 ${name} 값 ${value} 은 그대로 두었습니다(통합 배포의 값 ${pair#*=})")
    fi
  done
}

# docker 는 --mount 의 값을 CSV 로 읽는다. 원본 경로에 쉼표나 따옴표가 있어도 한 칸이 되게 감싼다.
# -v 와 달리 원본이 없으면 빈 폴더를 만들지 않고 거절한다.
bind_mount() {
  local source
  source=$(host_path "$1")
  source=${source//\"/\"\"}
  printf 'type=bind,"source=%s",target=%s%s' "$source" "$2" "${3:+,$3}"
}

# serve 이미지의 컨테이너에서 root 로 셸 글 $1 을 돌린다. 나머지 인자는 붙일 --mount 의 값이다.
run_as_root() {
  local script=$1 mount
  local mounts=()
  shift
  for mount in "$@"; do
    mounts+=(--mount "$mount")
  done
  docker run --rm --network none --user 0:0 "${mounts[@]}" \
    --entrypoint sh "$TOOL_IMAGE" -c "$script" </dev/null
}

absolute_path() {
  case $1 in
    \~/*) printf '%s' "$HOME/${1#??}" ;;
    /* | [A-Za-z]:/*) printf '%s' "$1" ;;
    *) printf '%s' "$PWD/$1" ;;
  esac
}

place_certificates() {
  local cert key replacing=""
  [[ -n $CERT ]] || return 0
  if [[ -e $HERE/agent-os/tls/fullchain.pem || -e $HERE/rag-engine/tls/fullchain.pem ]]; then
    replacing=1
  fi
  cert=$(absolute_path "$CERT")
  key=$(absolute_path "$KEY")
  run_as_root "$PLACE_CERTIFICATES" \
    "$(bind_mount "$cert" /in/cert readonly)" \
    "$(bind_mount "$key" /in/key readonly)" \
    "$(bind_mount "$HERE/agent-os/tls" /out/agent-os)" \
    "$(bind_mount "$HERE/rag-engine/tls" /out/rag-engine)" || die \
    "인증서를 놓지 못했습니다." \
    "위의 글을 보고 인증서(${cert})와 키(${key})의 위치를 확인한 뒤" \
    "'$(retry_command)' 에 --tls-cert 와 --tls-key 를 함께 주어 다시 치십시오."
  REPLACED_CERTIFICATES=$replacing
}

# 임베딩 서버는 uid 10001 로 돈다. 폴더를 먼저 만들지 않으면 Docker 가 root 의 폴더로 만든다.
prepare_model_folder() {
  run_as_root 'mkdir -p /models/embedding && chown -R 10001:10001 /models' \
    "$(bind_mount "$HERE/rag-engine/models" /models)" || die \
    "임베딩 모델 폴더(rag-engine/models/embedding)를 만들지 못했습니다." \
    "위의 글을 보고 고친 뒤 '$(retry_command)' 을 다시 치십시오."
}

# 위젯 테스트 페이지의 개인 키가 없으면 만들고 주인과 권한을 맞춘다. 공개 키를 PUBLIC_KEY 에 받고,
# 새로 만들었으면 KEY_MADE 를 세운다.
prepare_portal_key() {
  local out
  out=$(run_as_root "$PORTAL_KEY" "$(bind_mount "$HERE/agent-os/portal/keys" /keys)") || die \
    "위젯 테스트 페이지의 키(agent-os/portal/keys/portal.pem)를 만들거나 읽지 못했습니다." \
    "위의 글을 보고 고친 뒤 '$(retry_command)' 을 다시 치십시오."
  if [[ $out == "created"$'\n'* ]]; then
    KEY_MADE=1
    out=${out#*$'\n'}
    MADE+=("위젯 테스트 페이지의 개인 키")
  fi
  [[ $out == "-----BEGIN PUBLIC KEY-----"*"-----END PUBLIC KEY-----" ]] || die \
    "위젯 테스트 페이지의 키를 만드는 컨테이너가 공개 키가 아닌 글을 냈습니다." \
    "'docker version' 으로 Docker 를 확인한 뒤 '$(retry_command)' 을 다시 치십시오."
  PUBLIC_KEY=$out
}

# 사이트 파일의 첫 [[sites]] 블록의 범위를 SITE_START, SITE_END 에 담는다. 없으면 1. setup 이 채우는
# 것은 틀에서 온 이 블록이고, 운영자가 뒤에 더한 사이트는 두고 본다.
first_site_block() {
  local index
  SITE_START=""
  SITE_END=${#SITE_LINES[@]}
  for index in "${!SITE_LINES[@]}"; do
    [[ ${SITE_LINES[index]%$'\r'} =~ $SITE_HEADER ]] || continue
    if [[ -n $SITE_START ]]; then
      SITE_END=$index
      return 0
    fi
    SITE_START=$index
  done
  [[ -n $SITE_START ]]
}

# 첫 블록에서 `$1 =` 인 첫 줄의 번호를 FOUND_LINE 에 담는다. 없으면 1.
site_key_line() {
  local index
  for ((index = SITE_START; index < SITE_END; index++)); do
    [[ ${SITE_LINES[index]} =~ ^[[:space:]]*$1[[:space:]]*= ]] || continue
    FOUND_LINE=$index
    return 0
  done
  return 1
}

# 줄 $1 의 `=` 뒤 따옴표 값을 VALUE 에 담는다. 따옴표 값이 아니면 빈 글이다.
quoted_value() {
  VALUE=""
  if [[ $1 =~ =[[:space:]]*\"([^\"]*)\" || $1 =~ =[[:space:]]*\'([^\']*)\' ]]; then
    VALUE=${BASH_REMATCH[1]}
  fi
}

# 설정 파일 둘을 읽고 채울 칸이 모두 있는지 본다. 하나라도 없으면 두 파일을 고치지 않고 끝난다.
# 공개 주소의 줄 번호를 PORTAL_LINE 에, 지금 값을 OLD_ORIGIN 에 담는다.
read_site_files() {
  local file key index
  local missing=()
  for file in "$SITE_FILE" "$PORTAL_CONFIG"; do
    # 고친 파일은 옆의 새 파일을 이름 바꿔 끼우므로 폴더에도 쓸 수 있어야 한다.
    [[ -f $HERE/$file && -r $HERE/$file && -w $HERE/$file && -w $HERE/${file%/*} ]] || die \
      "${file} 이 없거나 읽고 고칠 수 없습니다. 두 설정 파일을 고치지 않았습니다." \
      "묶음에서 그 파일을 다시 가져오거나 파일과 폴더의 주인과 권한을 고친 뒤" \
      "'$(retry_command)' 을 다시 치십시오."
  done
  mapfile -t SITE_LINES <"$HERE/$SITE_FILE"
  mapfile -t PORTAL_LINES <"$HERE/$PORTAL_CONFIG"

  if first_site_block; then
    for key in issuer allowed_origins agents pem; do
      site_key_line "$key" || missing+=("${SITE_FILE} 의 ${key}")
    done
  else
    missing+=("${SITE_FILE} 의 [[sites]]")
  fi
  PORTAL_LINE=""
  OLD_ORIGIN=""
  for index in "${!PORTAL_LINES[@]}"; do
    [[ ${PORTAL_LINES[index]} =~ ^[[:space:]]*public_origin[[:space:]]*= ]] || continue
    PORTAL_LINE=$index
    quoted_value "${PORTAL_LINES[index]}"
    OLD_ORIGIN=$VALUE
    break
  done
  [[ -n $PORTAL_LINE ]] || missing+=("${PORTAL_CONFIG} 의 public_origin")

  ((${#missing[@]} == 0)) || die \
    "채울 칸을 찾지 못했습니다. 두 설정 파일을 고치지 않았습니다." \
    "${missing[@]/#/  }" \
    "묶음의 틀에 있는 꼴대로 그 줄을 다시 적은 뒤 '$(retry_command)' 을 다시 치십시오."
}

# 줄 $1 이 `$2 = 값` 꼴이고 값이 정규식 $3 이면, 값을 $4 로 바꾼 줄을 EDITED 에 담는다. 줄 뒤의
# 주석과 CR 은 둔다. 아니면 1. $3 에는 괄호 묶음을 쓰지 않는다.
replace_value() {
  local line=$1 cr="" pattern
  if [[ $line == *$'\r' ]]; then
    cr=$'\r'
    line=${line%$'\r'}
  fi
  pattern="^([[:space:]]*$2[[:space:]]*=[[:space:]]*)$3([[:space:]]*(#.*)?)\$"
  [[ $line =~ $pattern ]] || return 1
  EDITED=${BASH_REMATCH[1]}$4${BASH_REMATCH[2]}$cr
}

# 위젯 테스트 페이지 설정의 공개 주소를 고친다. 틀의 값이면 채우고, 서버 이름을 바꿨으면($2 가 비지
# 않았으면) 옛 주소를 새 주소($1)로 바꾼다. 끝에 알릴 주소를 PUBLIC_ORIGIN 에 담는다.
fill_public_origin() {
  local origin=$1 renamed=$2 line=${PORTAL_LINES[PORTAL_LINE]}
  local quoted="\"$1\""
  PUBLIC_ORIGIN=${OLD_ORIGIN:-$origin}
  if replace_value "$line" public_origin '"https://agent\.example\.com"' "$quoted" ||
    { [[ -n $renamed && $OLD_ORIGIN != "$origin" ]] &&
      { replace_value "$line" public_origin '"[^"]*"' "$quoted" ||
        replace_value "$line" public_origin "'[^']*'" "$quoted"; }; }; then
    [[ $EDITED == "$line" ]] || PORTAL_CHANGED=1
    PORTAL_LINES[PORTAL_LINE]=$EDITED
    PUBLIC_ORIGIN=$origin
  elif [[ -n $renamed && $OLD_ORIGIN != "$origin" ]]; then
    SITE_NOTES+=("${PORTAL_CONFIG} 의 public_origin 을 ${quoted} 으로 바꾸십시오.")
  fi
}

# $1 번째 줄이 틀의 공개 키 칸(`pem = 큰따옴표 셋` 뒤의 자리 표시 세 줄)인가.
placeholder_key_at() {
  local at=$1 offset=0 line wanted
  [[ ${SITE_LINES[at]%$'\r'} =~ ^[[:space:]]*pem[[:space:]]*=[[:space:]]*\"\"\"[[:space:]]*$ ]] || return 1
  for wanted in "-----BEGIN PUBLIC KEY-----" "(공개 키로 바꾼다)" "-----END PUBLIC KEY-----"; do
    offset=$((offset + 1))
    line=${SITE_LINES[at + offset]-}
    [[ ${line%$'\r'} == "$wanted" ]] || return 1
  done
}

# 첫 블록의 칸 가운데 틀의 값이 그대로인 것을 채운다.
fill_template_cells() {
  local origin=$1 index end line
  local key_lines=()
  mapfile -t key_lines <<<"$PUBLIC_KEY"
  for ((index = SITE_START; index < SITE_END; index++)); do
    line=${SITE_LINES[index]}
    if replace_value "$line" issuer '"https://www\.example\.com"' "\"$origin\"" ||
      replace_value "$line" allowed_origins \
        '\[[[:space:]]*"https://agent\.example\.com"[[:space:]]*,?[[:space:]]*\]' "[\"$origin\"]" ||
      replace_value "$line" agents '\[[[:space:]]*"calc"[[:space:]]*,?[[:space:]]*\]' '["assistant"]'; then
      SITE_LINES[index]=$EDITED
      SITE_CHANGED=1
    elif placeholder_key_at "$index"; then
      end=""
      [[ $line != *$'\r' ]] || end=$'\r'
      SITE_LINES=("${SITE_LINES[@]:0:index + 1}" "${key_lines[@]/%/$end}"
        "${SITE_LINES[@]:index + 4}")
      SITE_END=$((SITE_END + ${#key_lines[@]} - 3))
      SITE_CHANGED=1
      PEM_FILLED=1
    fi
  done
}

# 모든 사이트의 출처 목록(allowed_origins)에 든 줄의 번호를 ORIGIN_LINES 에 담는다. 목록이 여러
# 줄이어도 된다.
find_origin_lines() {
  local index rest inside=""
  ORIGIN_LINES=()
  for index in "${!SITE_LINES[@]}"; do
    [[ ${SITE_LINES[index]} =~ ^[[:space:]]*allowed_origins[[:space:]]*= ]] && inside=1
    [[ -n $inside ]] || continue
    ORIGIN_LINES+=("$index")
    # 글자 값 안의 ']'(IPv6 주소)는 목록의 끝이 아니다.
    rest=${SITE_LINES[index]%%#*}
    while [[ $rest =~ \"[^\"]*\"|\'[^\']*\' ]]; do
      rest=${rest/"${BASH_REMATCH[0]}"/}
    done
    [[ $rest != *"]"* ]] || inside=""
  done
}

# 주소 $1 이 어느 출처 목록에든 있는가.
origin_listed() {
  local index code
  find_origin_lines
  for index in "${ORIGIN_LINES[@]}"; do
    code=${SITE_LINES[index]%%#*}
    [[ $code != *"\"$1\""* && $code != *"'$1'"* ]] || return 0
  done
  return 1
}

# 모든 사이트의 출처 목록에서 옛 주소 $1 을 새 주소 $2 로 바꾼다. 옛 주소를 모르거나 새 주소와 같으면
# 바꿀 것은 없다.
replace_old_origin() {
  local old=$1 new=$2 index line code comment
  [[ -n $old && $old != "$new" ]] || return 0
  find_origin_lines
  for index in "${ORIGIN_LINES[@]}"; do
    line=${SITE_LINES[index]}
    code=${line%%#*}
    comment=${line#"$code"}
    [[ $code == *"\"$old\""* || $code == *"'$old'"* ]] || continue
    code=${code//"\"$old\""/"\"$new\""}
    code=${code//"'$old'"/"\"$new\""}
    SITE_LINES[index]=$code$comment
    SITE_CHANGED=1
  done
}

# 서버 이름을 바꾼 것으로 보지 않은 때에도, 공개 주소가 서버 이름의 주소($1)와 다르거나 어느 출처
# 목록에도 없으면 알린다. 손으로 정한 앞단의 주소일 수 있어 그 값은 고치지 않는다.
note_address_mismatch() {
  local origin=$1 before=${#SITE_NOTES[@]}
  if [[ ${PUBLIC_ORIGIN,,} != "${origin,,}" ]]; then
    SITE_NOTES+=(
      "${PORTAL_CONFIG} 의 public_origin(${PUBLIC_ORIGIN})이 서버 이름의 주소와 달라 그대로 두었습니다."
      "손으로 정한 앞단의 주소가 아니면 \"${origin}\" 으로 바꾸고, ${SITE_FILE} 의 allowed_origins 에 없으면 더하십시오.")
  fi
  if ! origin_listed "$PUBLIC_ORIGIN"; then
    SITE_NOTES+=(
      "${SITE_FILE} 의 allowed_origins 어디에도 ${PUBLIC_ORIGIN} 이 없습니다."
      "위젯 테스트 페이지에서 열 사이트의 allowed_origins 에 \"${PUBLIC_ORIGIN}\" 를 더하십시오.")
  fi
  if ((${#SITE_NOTES[@]} > before)); then
    SITE_NOTES+=("서버가 떠 있으면 두 파일을 고친 뒤 agent-os 폴더에서 'docker compose restart serve widget portal' 을 치십시오.")
  fi
}

# 서버 이름을 바꿨는가. 지금 이름($1)과 새 이름이 다를 때다. 새 이름이 받는 목록에 이미 있으면 공개
# 주소가 지금 이름을 따를 때에만 바꾼 것으로 본다. 운영자가 목록의 앞에 다른 이름을 두고 주소를 손으로
# 정했으면, 같은 옵션으로 다시 쳐도 그 주소를 지킨다.
server_renamed() {
  local old=$1 hosts
  [[ -n $old && ${old,,} != "${SERVER_NAME,,}" ]] || return 1
  hosts=$(env_get "$HERE/rag-engine/.env" RAG_ALLOWED_HOSTS)
  hosts=${hosts//[[:space:]]/}
  [[ ",${hosts,,}," != *",${SERVER_NAME,,},"* || ${OLD_ORIGIN,,} == "https://${old,,}" ]]
}

# 위젯 테스트 페이지의 키를 만들고 설정 파일 둘의 칸을 채운다. 칸마다 틀의 값이 그대로일 때만 채운다.
# 서버 이름을 바꿨으면 공개 주소와 출처 목록의 옛 주소도 고친다. 발급자는 바꾸지 않는다. 바뀐 이름은
# 문서 검색 서버의 .env 에서 읽으므로, 부르는 쪽은 그 파일을 쓰기 전에 부른다.
fill_site_files() {
  local renamed="" origin=https://${SERVER_NAME,,}

  read_site_files
  if server_renamed "$(current_server_name)"; then renamed=1; fi
  prepare_portal_key
  fill_public_origin "$origin" "$renamed"
  fill_template_cells "$origin"
  if [[ -z $renamed ]]; then
    note_address_mismatch "$origin"
  else
    replace_old_origin "$OLD_ORIGIN" "$origin"
    origin_listed "$origin" || SITE_NOTES+=(
      "${SITE_FILE} 의 allowed_origins 에서 바꿀 옛 주소를 찾지 못해 그 목록은 두었습니다."
      "위젯 테스트 페이지에서 열 사이트의 allowed_origins 에 \"${origin}\" 를 더하십시오.")
  fi
  if [[ -n $KEY_MADE && -z $PEM_FILLED ]]; then
    SITE_NOTES+=(
      "개인 키를 새로 만들었는데 ${SITE_FILE} 의 공개 키 칸은 틀의 값이 아니라 두었습니다."
      "그 칸을 아래 공개 키로 바꾸고, 저장해 둔 로그인 서버의 비밀 값은 위젯 관리 화면에서 다시 넣으십시오."
      "$PUBLIC_KEY")
  fi
  [[ -z $KEY_MADE || -z $SERVER_MAY_RUN ]] || RESTART_NEEDED=1

  ISSUER=""
  if first_site_block && site_key_line issuer; then
    quoted_value "${SITE_LINES[FOUND_LINE]}"
    ISSUER=$VALUE
  fi

  # 위젯 테스트 페이지 설정을 뒤에 쓴다. 그 앞에서 실패하면 옛 공개 주소가 남아, 다시 쳤을 때 출처
  # 목록의 옛 주소를 알아본다.
  if [[ -n $SITE_CHANGED ]]; then
    write_config_file "$SITE_FILE" "${SITE_LINES[@]}"
  fi
  if [[ -n $PORTAL_CHANGED ]]; then
    write_config_file "$PORTAL_CONFIG" "${PORTAL_LINES[@]}"
  fi
}

write_config_file() {
  local file=$1
  shift
  replace_file keep "$HERE/$file" "$@" || die \
    "${file} 을 고치지 못했습니다. 'ls -la \"${HERE}/${file%/*}\"' 로 파일과 폴더의 주인과 권한을 고친 뒤" \
    "'$(retry_command)' 을 다시 치십시오."
  [[ -z $SERVER_MAY_RUN ]] || RESTART_NEEDED=1
}

# 떠 있는 서버에 들어가지 않는 고침(인증서, 설정 파일 둘)과 손으로 고칠 것을 알린다. 한 번 알리면
# 다시 알리지 않는다.
print_followups() {
  if [[ -n $REPLACED_CERTIFICATES ]]; then
    REPLACED_CERTIFICATES=""
    printf '%s\n' \
      "" \
      "서버가 떠 있으면 프록시가 새 인증서를 읽게 하십시오. 'bash manage.sh up' 으로는 들어가지 않습니다." \
      "  cd \"${HERE}/agent-os\"" \
      "  docker compose exec proxy nginx -c /etc/agent-os/proxy/nginx.conf -t" \
      "  docker compose exec proxy nginx -c /etc/agent-os/proxy/nginx.conf -s reload" \
      "  cd \"${HERE}/rag-engine\"" \
      "  docker compose exec proxy nginx -t -c /etc/rag-engine/proxy/nginx.conf" \
      "  docker compose exec proxy nginx -s reload -c /etc/rag-engine/proxy/nginx.conf"
  fi
  if [[ -n $RESTART_NEEDED ]]; then
    RESTART_NEEDED=""
    printf '%s\n' \
      "" \
      "서버가 떠 있으면 고친 설정 파일을 읽게 다시 띄우십시오. 'bash manage.sh up' 으로는 들어가지 않습니다." \
      "  cd \"${HERE}/agent-os\"" \
      "  docker compose restart serve widget portal"
  fi
  if [[ -n $MODEL_RESTART ]]; then
    MODEL_RESTART=""
    printf '%s\n' \
      "" \
      "서버가 떠 있으면 'bash manage.sh up' 을 쳐 serve 와 worker 를 새 설정으로 다시 만드십시오."
    # 모델 파일은 실행마다 읽고 키는 도는 프로세스의 환경에서 읽는다.
    [[ -z $CURRENT_URL || $CURRENT_URL == "$MODEL_URL" ]] || printf '%s\n' \
      "모델 서버의 새 주소는 'bash manage.sh up' 을 치기 전에도 다음 실행부터 씁니다. 그 사이의 실행은" \
      "떠 있는 서버가 지금 가진 키로(키가 없으면 키 없이) 새 주소에 가니 바로 치십시오."
  fi
  if [[ -n $MODEL_REPLACED ]]; then
    printf '%s\n' \
      "" \
      "모델 파일을 바꿔 agent-os/.env 의 AGENT_OS_MODEL 값을 ${MODEL_REPLACED} 에서 ${MODEL_PLUGIN} 로 바꿨습니다." \
      "그 모델을 계속 쓰려면 그 줄을 되돌리고 'bash manage.sh up' 을 치십시오."
    MODEL_REPLACED=""
  fi
  if ((${#SITE_NOTES[@]} > 0)); then
    printf '\n'
    printf '%s\n' "${SITE_NOTES[@]}"
    SITE_NOTES=()
  fi
}

# 폴더 $1 의 .env 에서 포트 $2 의 번호를 찍는다. 없거나 번호가 아니면 $3 이다.
port_of() {
  local value
  value=$(env_get "$HERE/$1/.env" "$2")
  [[ $value =~ ^[0-9]+$ ]] || value=$3
  printf '%s' "$value"
}

setup_summary() {
  printf '%s\n' "== 채웠습니다 ==" "  서버 이름  ${SERVER_NAME}"
  if ((${#MADE[@]} > 0)); then
    printf '%s\n' "  새로 만든 비밀 값  ${MADE[*]}"
  else
    printf '%s\n' "  비밀 값은 이미 있어 그대로 두었습니다"
  fi
  if [[ -n $CERT ]]; then
    printf '%s\n' "  인증서를 두 폴더의 tls/ 에 복사했습니다"
  else
    printf '%s\n' "  인증서는 그대로 두었습니다(바꾸려면 --tls-cert 와 --tls-key 를 주십시오)"
  fi
  printf '%s\n' "  모델 서버  ${MODEL_URL} (모델 ${MODEL_ID})"
  if model_key_stored; then
    printf '%s\n' "  모델 서버의 키는 agent-os/.env 의 ${MODEL_KEY_ENV} 에 있습니다"
  fi
  if ((${#KEPT_SETTINGS[@]} > 0)); then
    printf '  %s\n' "${KEPT_SETTINGS[@]}"
  fi

  local restart=$MODEL_RESTART
  print_followups
  # 모델 파일만 바뀌었을 때다. up 을 치라고 알렸으면 이 말은 하지 않는다.
  if [[ -n $MODEL_FILE_CHANGED && -n $SERVER_MAY_RUN && -z $restart &&
    ($CURRENT_URL != "$MODEL_URL" || $CURRENT_ID != "$MODEL_ID") ]]; then
    printf '%s\n' "" "모델 서버의 주소와 모델 이름은 서버를 다시 띄우지 않아도 다음 실행부터 씁니다."
  fi
  note_kept_key

  local host=${SERVER_NAME,,}
  printf '%s\n' "" "다음: bash manage.sh up" "" "서버가 뜬 뒤에 여는 주소"
  printf '  %s\n' \
    "관리 화면(Agent OS)     https://${host}:$(port_of agent-os AGENT_OS_ADMIN_PORT 8443)/" \
    "위젯 관리 화면          https://${host}:$(port_of agent-os AGENT_OS_WIDGET_ADMIN_PORT 8444)/" \
    "문서 검색 서버 관리자   https://${host}:$(port_of rag-engine RAG_ENGINE_ADMIN_PORT 8445)/" \
    "위젯 테스트 페이지      ${PUBLIC_ORIGIN}/"
  printf '%s\n' "" \
    "위젯 관리 화면에서 첫 사이트를 등록할 때 \"발급자\" 칸에 적을 값:" \
    "  ${ISSUER:-${SITE_FILE} 의 issuer 값}"
}

# 이 판의 serve 이미지 이름을 Agent OS 폴더의 .env 에서 읽어 TOOL_IMAGE 에 담는다.
resolve_image() {
  local env=$HERE/agent-os/.env namespace version
  namespace=$(env_get "$env" AGENT_OS_NAMESPACE)
  version=$(env_get "$env" AGENT_OS_VERSION)
  [[ -n $namespace && -n $version ]] || die \
    "agent-os/.env 에 AGENT_OS_NAMESPACE 나 AGENT_OS_VERSION 이 없습니다." \
    "agent-os/.env.example 의 두 줄을 옮겨 적은 뒤 'bash manage.sh setup' 을 다시 치십시오."
  TOOL_IMAGE=$namespace/agent-os-runtime:$version
}

cmd_setup() {
  parse_setup_options "$@"
  check_docker
  require_env_access
  read_current_model
  gather_inputs
  [[ $MODEL_KEY != *[$'\n\r']* ]] || die \
    "모델 서버의 키에 줄바꿈 글자가 있어 설정 파일에 적을 수 없습니다. 아무것도 고치지 않았습니다." \
    "${MODEL_KEY_ENV} 에 줄바꿈이 섞이지 않았는지 보십시오."
  # 컨테이너를 만들기 전에 잇는 네트워크가 있어야 한다.
  ensure_join_network

  local side
  [[ ! -f $HERE/agent-os/.env ]] || SERVER_MAY_RUN=1
  for side in "${SIDES[@]}"; do
    create_env_file "$side" || die \
      "${side}/.env 를 만들지 못했습니다. 'ls -la \"${HERE}/${side}\"' 로 폴더의 주인과 권한을 보십시오."
  done
  resolve_image

  fill_agent_os_env
  # 주소가 거부되면 뒤의 일을 하기 전에 그 자리에서 까닭을 본다.
  write_model_file
  place_certificates
  prepare_model_folder
  # 문서 검색 서버의 값(비밀 값 만들기 포함)을 먼저 정해 두고, 설정 파일 둘을 쓴 바로 뒤에 .env 를 쓴다.
  prepare_search_env
  fill_site_files
  write_env rag-engine
  setup_summary
}

cmd_up() {
  local side next failed=()
  local -A synced=() up=()

  check_docker
  require_env_files
  ensure_join_network

  for side in "${SIDES[@]}"; do
    if sync_compose_file "$side"; then
      synced[$side]=1
    else
      printf '%s\n' "${side}/.env 의 COMPOSE_FILE 줄을 고치지 못했습니다. 파일의 주인과 권한을 보십시오." >&2
    fi
  done

  for side in "${SIDES[@]}"; do
    [[ -n ${synced[$side]-} ]] || continue
    printf '%s\n' "== $(side_name "$side") 띄우기 (${side}/) =="
    if compose_in "$side" up -d --wait --wait-timeout "$(side_wait "$side")"; then
      up[$side]=1
    fi
  done

  printf '%s\n' "== 결과 =="
  for side in "${SIDES[@]}"; do
    if [[ -n ${up[$side]-} ]]; then
      printf '%s\n' "  $(side_name "$side") (${side}/)  떴습니다"
    else
      printf '%s\n' "  $(side_name "$side") (${side}/)  실패했습니다"
      failed+=("$side")
    fi
  done
  ((${#failed[@]} == 0)) && return 0

  for side in "${failed[@]}"; do
    if [[ -n ${synced[$side]-} ]]; then
      next="위의 글과 'cd \"${HERE}/${side}\" && docker compose logs' 로 까닭을 보고(${side}/README.md 4절) 고친 뒤"
    else
      next="'ls -la \"${HERE}/${side}\"' 로 .env 와 폴더의 주인과 권한을 고친 뒤"
    fi
    printf '%s\n' \
      "$(side_name "$side")를 띄우지 못했습니다. ${next} 'bash manage.sh up' 을 다시 치십시오." >&2
  done
  return 1
}

# 끄기는 모든 프로필(--profile '*')과 --remove-orphans 를 준다. 선택 서비스를 켰다가
# COMPOSE_PROFILES 줄을 지웠거나 compose.override.yaml 로 더한 서비스를 지운 설치에서, 그
# 컨테이너가 남은 채 내렸다고 하지 않게 한다.
cmd_down() {
  local side next failed=()
  local -A down=() unreadable=()

  check_docker

  for side in agent-os rag-engine; do
    printf '%s\n' "== $(side_name "$side") 내리기 (${side}/) =="
    # .env 를 읽지 못한 Compose 의 오류 글에는 그 줄의 내용이 실릴 수 있어, 읽히는지 먼저
    # 조용히 본다.
    if ! compose_current "$side" --profile '*' config -q >/dev/null 2>&1; then
      unreadable[$side]=1
    elif compose_current "$side" --profile '*' down --remove-orphans; then
      down[$side]=1
    fi
  done

  printf '%s\n' "== 결과 =="
  for side in agent-os rag-engine; do
    if [[ -n ${down[$side]-} ]]; then
      printf '%s\n' "  $(side_name "$side") (${side}/)  내렸습니다"
    else
      printf '%s\n' "  $(side_name "$side") (${side}/)  실패했습니다"
      failed+=("$side")
    fi
  done
  printf '%s\n' "데이터가 든 볼륨과 두 서버를 잇는 네트워크(${JOIN_NETWORK})는 남습니다."
  ((${#failed[@]} == 0)) && return 0

  for side in "${failed[@]}"; do
    if [[ -n ${unreadable[$side]-} ]]; then
      next="설정을 읽지 못했습니다. '$(compose_hint "$side" config -q)' 로 까닭을 보고(그 글에는 .env 의 내용이 실릴 수 있으니 남에게 보내지 마십시오)"
    else
      next="위의 글과 '$(compose_hint "$side" ps -a)' 로 남은 것을 보고"
    fi
    printf '%s\n' \
      "$(side_name "$side")를 내리지 못했습니다. ${next} 고친 뒤 'bash manage.sh down' 을 다시 치십시오." >&2
  done
  return 1
}

# 컨테이너 하나를 센다. 말을 찍고, 건강하지 않으면 1 을 돌려준다. 인자는 상태, 종료 코드, 재시작
# 정책, 상태 확인의 결과다. 상태 확인이 없고 재시작 정책이 no 인 것은 한 번 돌고 끝나는 컨테이너로
# 센다(migrate). compose.override.yaml 로 더한 서비스에 restart 를 적지 않아도 이렇게 세어진다.
judge_container() {
  local state=$1 code=$2 restart=$3 health=$4

  if [[ -z $health && ($restart == no || -z $restart) ]]; then
    case $state in
      exited)
        if [[ $code == 0 ]]; then
          printf '%s' "끝났습니다(종료 0)"
          return 0
        fi
        printf '%s' "문제: 실패했습니다(종료 ${code})"
        ;;
      running) printf '%s' "문제: 아직 도는 중입니다" ;;
      *) printf '%s' "문제: 돌고 있지 않습니다(${state})" ;;
    esac
    return 1
  fi

  case $state in
    running) ;;
    exited)
      printf '%s' "문제: 멈췄습니다(종료 ${code})"
      return 1
      ;;
    *)
      printf '%s' "문제: 돌고 있지 않습니다(${state})"
      return 1
      ;;
  esac
  case $health in
    "") printf '%s' "돌고 있습니다" ;;
    healthy) printf '%s' "건강합니다" ;;
    *)
      printf '%s' "문제: 건강하지 않습니다(${health})"
      return 1
      ;;
  esac
}

# 인자를 글자순으로 한 줄씩 찍는다. config --services 의 서비스는 칠 때마다 차례가 다르고
# 네트워크의 컨테이너는 이름순이 아니라, 그대로 찍으면 화면을 견주기 어렵다.
print_sorted() {
  local word index
  local -a sorted=()
  for word in "$@"; do
    for ((index = ${#sorted[@]}; index > 0; index--)); do
      [[ ${sorted[index - 1]} > $word ]] || break
      sorted[index]=${sorted[index - 1]}
    done
    sorted[index]=$word
  done
  ((${#sorted[@]} == 0)) || printf '%s\n' "${sorted[@]}"
}

# 폴더 $1 의 컨테이너를 서비스마다 한 줄로 찍는다. 떠 있어야 할 것이 모두 건강할 때만 0 이다.
# 떠 있어야 할 것은 그 폴더의 설정으로 Compose 가 띄우는 서비스라, 켜지 않은 선택 서비스는 들지
# 않는다. Compose 의 오류 글은 옮기지 않는다. 이 글은 남에게 보낼 수 있고, .env 를 읽지 못한
# 오류 글에는 그 줄의 내용이 실릴 수 있다.
print_containers() {
  local side=$1 services ids rows row row_service service oneoff state code restart health words
  local bad=0 found
  local -a wanted=() containers=() lines=()

  if ! services=$(compose_current "$side" config --services 2>/dev/null) ||
    ! ids=$(compose_current "$side" ps -a -q 2>/dev/null); then
    printf '%s\n' \
      "    컨테이너를 읽지 못했습니다. '$(compose_hint "$side" config -q)' 로 까닭을 보십시오."
    [[ -f $HERE/$side/.env ]] ||
      printf '%s\n' "    .env 가 없습니다. 'bash manage.sh setup' 을 먼저 치십시오."
    return 1
  fi
  if [[ -n $services ]]; then
    mapfile -t wanted <<<"$services"
    mapfile -t wanted < <(print_sorted "${wanted[@]}")
  fi
  [[ -z $ids ]] || mapfile -t containers <<<"$ids"
  if ((${#containers[@]} > 0)); then
    if ! rows=$(docker inspect --format "$STATE_FORMAT" "${containers[@]}"); then
      printf '%s\n' "    컨테이너의 상태를 읽지 못했습니다. 'bash manage.sh status' 를 다시 치십시오."
      return 1
    fi
    mapfile -t lines <<<"$rows"
  fi
  # 서비스가 하나도 없으면 본 것이 없으므로 건강하다고 하지 않는다.
  ((${#wanted[@]} > 0)) || bad=1

  for service in "${wanted[@]}"; do
    found=""
    for row in "${lines[@]}"; do
      IFS='|' read -r row_service oneoff state code restart health <<<"$row"
      [[ $row_service == "$service" && $oneoff != True ]] || continue
      found=1
      words=$(judge_container "$state" "$code" "$restart" "$health") || bad=1
      printf '    %-22s %s\n' "$service" "$words"
    done
    if [[ -z $found ]]; then
      printf '    %-22s %s\n' "$service" "문제: 컨테이너가 없습니다"
      bad=1
    fi
  done
  for row in "${lines[@]}"; do
    IFS='|' read -r row_service oneoff state code restart health <<<"$row"
    [[ $oneoff != True && $'\n'"$services"$'\n' != *$'\n'"$row_service"$'\n'* ]] || continue
    printf '    %-22s %s\n' "$row_service" "지금 설정에 없는 서비스라 세지 않습니다(${state})"
  done
  return "$bad"
}

# 파일 $1 의 $2 줄에 적힌 판 번호를 찍는다. 숫자 셋으로 시작하는 판 번호의 꼴(0.1.0-rc.7)일
# 때만 찍어, 그 줄에 잘못 적은 다른 값(키 따위)이 화면에 나가지 않게 한다. 같은 이름이 여럿이면
# Compose 처럼 마지막 것을 읽는다.
print_version() {
  local line value="" pattern="^[[:space:]]*(export[[:space:]]+)?$2[[:space:]]*=[[:space:]]*(.*)$"
  if [[ ! -r $1 ]]; then
    printf '%s' "읽지 못했습니다(파일이 없거나 읽을 권한이 없습니다)"
    return
  fi
  while IFS= read -r line || [[ -n $line ]]; do
    [[ $line =~ $pattern ]] && value=${BASH_REMATCH[2]}
  done <"$1"
  value=${value%$'\r'}
  value=${value%%[[:space:]]#*}
  value=${value%"${value##*[![:space:]]}"}
  value=${value#[\"\']}
  value=${value%[\"\']}
  if [[ $value =~ ^[0-9]+\.[0-9]+\.[0-9]+([-+][A-Za-z0-9.+-]+)?$ ]]; then
    printf '%s' "$value"
  else
    printf '%s' "읽지 못했습니다($2 줄을 보십시오)"
  fi
}

# --- 검색 토큰 ------------------------------------------------------------------------------

# serve 컨테이너의 python 에서 도는 프로그램이다. 인자는 "judge 주소" 나 "check 주소" 다. 먼저 serve 의
# HTTP 클라이언트(httpx2)가 그 주소로 가는 요청을 프록시에 보내는지를 serve 와 같은 규칙으로 보고,
# 보내게 돼 있으면 proxy 만 내고 끝난다. judge 는 보내지 않으면 direct 를 낸다. check 는 환경 변수에서
# 토큰을 스스로 읽어 프록시 설정을 따르지 않고 MCP 의 initialize 를 한 번 보내, 상태 코드만 낸다.
# 본문은 읽지 않는다. 닿지 못하면 unreachable, 이어진 뒤에 답 없이 연결이 끊기면(닫기와 리셋)
# broken 이다. 그 밖의 실패는 0 이 아닌 코드로 끝난다.
read -r -d '' SEARCH_CHECK_PROGRAM <<'PY' || true
import os
import sys

import httpx2

mode, url = sys.argv[1], sys.argv[2]
with httpx2.Client() as client:
    if client._transport_for_url(httpx2.URL(url)) is not client._transport:
        print("proxy")
        raise SystemExit(0)
if mode == "judge":
    print("direct")
    raise SystemExit(0)
body = {
    "jsonrpc": "2.0",
    "id": 1,
    "method": "initialize",
    "params": {
        "protocolVersion": "2025-06-18",
        "capabilities": {},
        "clientInfo": {"name": "agent-os-manage", "version": "1"},
    },
}
headers = {
    "Authorization": os.environ.get("DOC_SEARCH_AUTHORIZATION", ""),
    "Accept": "application/json, text/event-stream",
}
try:
    with httpx2.Client(trust_env=False, timeout=10) as client:
        with client.stream("POST", url, json=body, headers=headers) as response:
            print(response.status_code)
except (httpx2.ReadError, httpx2.WriteError, httpx2.RemoteProtocolError):
    print("broken")
except (httpx2.TimeoutException, httpx2.NetworkError):
    print("unreachable")
PY
readonly SEARCH_CHECK_PROGRAM

# 폴더 $1 의 서비스 $2 가 돌고 있는가. 0 은 돈다, 1 은 돌지 않는다, 2 는 읽지 못했다.
service_running() {
  local ids
  ids=$(compose_current "$1" ps -q --status running "$2" 2>/dev/null) || return 2
  [[ -n $ids ]]
}

# 도는 serve 컨테이너에서 확인을 보내 답을 SEARCH_ANSWER 에 담는다. 컨테이너의 오류 글은 토큰이
# 실릴 수 있어 버린다.
check_search_token() {
  local out
  out=$(compose_current agent-os exec -T serve python -c "$SEARCH_CHECK_PROGRAM" \
    check "$SEARCH_URL" </dev/null 2>/dev/null) || out=failed
  SEARCH_ANSWER=${out%$'\r'}
}

# 받아들여지지 않은 답 SEARCH_ANSWER 의 까닭과 할 일이다. 401 은 부르는 쪽이 따로 알린다.
search_problem() {
  case $SEARCH_ANSWER in
    unreachable)
      printf '%s' "문서 검색 서버에 닿지 못했습니다. 잇는 네트워크가 끊긴 것이니 'bash manage.sh up' 을 다시 치십시오."
      ;;
    broken)
      printf '%s' "문서 검색 서버가 답하지 않고 연결을 끊었습니다. '$(compose_hint rag-engine logs server)' 로 까닭을 보십시오."
      ;;
    421)
      printf '%s' "문서 검색 서버가 ${SEARCH_ALIAS} 라는 서버 이름을 받지 않습니다(421). rag-engine/.env 의 RAG_ALLOWED_HOSTS 에 ${SEARCH_ALIAS} 이 있는지 보십시오."
      ;;
    proxy)
      printf '%s' "serve 가 ${SEARCH_ALIAS} 로 보내는 요청이 바깥 프록시로 가게 돼 있어 확인을 보내지 않았습니다. agent-os/.env 의 ${NO_PROXY_ADVICE}"
      ;;
    [1-5][0-9][0-9])
      printf '%s' "문서 검색 서버가 ${SEARCH_ANSWER} 로 답했습니다."
      ;;
    *)
      printf '%s' "serve 컨테이너에서 확인을 돌리지 못했습니다. '$(compose_hint agent-os ps -a serve)' 와 '$(compose_hint agent-os logs serve)' 로 serve 가 도는지 보십시오."
      ;;
  esac
}

# 상태 보기의 검색 토큰 칸을 찍는다. 거부됐거나 확인하지 못했으면 1 이다. 값은 찍지 않는다.
print_search_token() {
  local env=$HERE/agent-os/.env target side service running

  if [[ -e $env && ! (-f $env && -r $env) ]]; then
    printf '%s\n' "  확인하지 못했습니다: agent-os/.env 를 읽지 못했습니다."
    return 1
  fi
  if [[ ! -e $env || -z $(env_get "$env" "$TOKEN_VARIABLE") ]]; then
    printf '%s\n' "  잇지 않았습니다. 'bash manage.sh link-search' 가 잇습니다."
    return 0
  fi
  for target in agent-os/serve rag-engine/server; do
    side=${target%/*} service=${target#*/} running=0
    service_running "$side" "$service" || running=$?
    case $running in
      0) continue ;;
      1) printf '%s\n' "  확인하지 못했습니다: $(side_name "$side")의 ${service} 가 떠 있지 않습니다. 'bash manage.sh up' 을 치십시오." ;;
      *) printf '%s\n' "  확인하지 못했습니다: $(side_name "$side")의 컨테이너를 읽지 못했습니다. '$(compose_hint "$side" config -q)' 로 까닭을 보십시오." ;;
    esac
    return 1
  done
  check_search_token
  case $SEARCH_ANSWER in
    2[0-9][0-9])
      printf '%s\n' "  이어져 있습니다."
      ;;
    401)
      printf '%s\n' \
        "  거부됐습니다. 문서 검색 서버가 이 토큰을 받지 않습니다. 'bash manage.sh link-search' 를 다시 치고, 그래도 거부되면 '--replace' 를 붙이십시오."
      return 1
      ;;
    *)
      printf '%s\n' "  확인하지 못했습니다: $(search_problem)"
      return 1
      ;;
  esac
}

# 토큰을 만들기 전에, serve 의 지금 설정이 rag-engine 으로 가는 요청을 프록시에 보내는지 본다.
# 일회용 컨테이너라 .env 를 고친 뒤 아직 다시 만들지 않은 serve 가 있어도 뒤의 up 이 세울 모습을 본다.
require_direct_search() {
  local out
  out=$(compose_current agent-os run --rm --no-deps -T --entrypoint python serve \
    -c "$SEARCH_CHECK_PROGRAM" judge "$SEARCH_URL" </dev/null 2>/dev/null) || out=failed
  case ${out%$'\r'} in
    direct) ;;
    proxy)
      die "serve 가 문서 검색 서버(${SEARCH_ALIAS})로 보내는 요청이 바깥 프록시로 가게 돼 있습니다." \
        "토큰이 그 프록시에 남게 되어, 토큰을 만들지 않았고 agent-os/.env 도 그대로입니다." \
        "agent-os/.env 의 ${NO_PROXY_ADVICE}" \
        "그 뒤 'bash manage.sh link-search' 를 다시 치십시오."
      ;;
    *)
      die "serve 의 프록시 설정을 보지 못해, 토큰을 만들지 않았고 agent-os/.env 도 그대로입니다." \
        "'$(compose_hint agent-os config -q)' 로 설정을 보고(그 글에는 .env 의 내용이 실릴 수 있으니 남에게 보내지 마십시오)," \
        "agent-os/.env 의 프록시 설정(HTTP_PROXY, NO_PROXY 같은 줄)의 꼴도 본 뒤 'bash manage.sh link-search' 를 다시 치십시오."
      ;;
  esac
}

# 문서 검색 서버에 읽기 토큰을 만들어 Agent OS 의 .env 에 적는다. $1 이 --replace 면 그대로 넘긴다.
# 토큰은 변수에만 받아 셸이 파일에 쓰고, 화면과 명령의 인자에 싣지 않는다. 그 명령의 표준 오류의
# 글은 그대로 보인다.
write_search_token() {
  local replace=$1 token code=0 options=()
  [[ -z $replace ]] || options=("$replace")
  token=$(compose_current rag-engine exec -T server rag-engine create-reader-token "$TOKEN_NAME" \
    ${options[@]+"${options[@]}"} </dev/null) || code=$?
  if ((code != 0)); then
    printf '%s\n' "문서 검색 서버에서 토큰을 만들지 못했습니다. agent-os/.env 는 그대로입니다." >&2
    if ((code == 1)) && [[ -z $replace ]]; then
      printf '%s\n' \
        "같은 이름(${TOKEN_NAME})의 토큰이 이미 있어서라면 'bash manage.sh link-search --replace' 를 치십시오." >&2
    else
      printf '%s\n' "위의 글을 보고 고친 뒤 같은 명령을 다시 치십시오." >&2
    fi
    exit 1
  fi
  token=${token%$'\r'}
  [[ $token =~ ^[A-Za-z0-9._~+/=-]+$ ]] || die \
    "토큰을 만드는 명령이 토큰 한 줄이 아닌 글을 내어 agent-os/.env 에 적지 않았습니다." \
    "토큰이 이미 만들어졌을 수 있으니 'bash manage.sh link-search --replace' 를 다시 치십시오."
  env_set private "$HERE/agent-os/.env" "$TOKEN_VARIABLE" "Bearer $token" || die \
    "agent-os/.env 에 토큰을 적지 못했습니다. 'ls -la \"${HERE}/agent-os\"' 로 .env 와 폴더의 주인과 권한을 고친 뒤" \
    "'bash manage.sh link-search --replace' 를 치십시오."
}

cmd_link_search() {
  local replace=$1 running=0 made=""

  check_docker
  require_env_files
  ensure_join_network

  service_running rag-engine server || running=$?
  case $running in
    0) ;;
    1) die "문서 검색 서버가 떠 있지 않습니다. 'bash manage.sh up' 을 먼저 치십시오." ;;
    *)
      die "문서 검색 서버의 컨테이너를 읽지 못했습니다." \
        "'$(compose_hint rag-engine config -q)' 로 까닭을 보고 고친 뒤 다시 치십시오."
      ;;
  esac
  require_direct_search

  if [[ -n $replace || -z $(env_get "$HERE/agent-os/.env" "$TOKEN_VARIABLE") ]]; then
    write_search_token "$replace"
    made=1
  fi

  sync_compose_file agent-os || die \
    "agent-os/.env 의 COMPOSE_FILE 줄을 고치지 못했습니다. 파일의 주인과 권한을 고친 뒤 'bash manage.sh link-search' 를 다시 치십시오."
  printf '%s\n' "== Agent OS 를 .env 에 맞추기 (agent-os/) =="
  # serve 만 다시 만들면 worker 가 옛 토큰을 들고 남는다. .env 를 통째로 받는 둘을 함께 맞춘다.
  compose_in agent-os up -d || die \
    "Agent OS 를 띄우지 못했습니다. 위의 글을 보고 고친 뒤 'bash manage.sh link-search' 를 다시 치십시오."
  printf '%s\n' \
    "serve 를 다시 만들었으면 약 10초 동안은 프록시로 온 요청이 502 로 끝날 수 있습니다(agent-os/README.md 5절)."

  check_search_token
  case $SEARCH_ANSWER in
    2[0-9][0-9])
      if [[ -n $made ]]; then
        printf '%s\n' "검색 토큰을 이었습니다. 문서 검색 서버가 받아들입니다."
      else
        printf '%s\n' "이미 이어져 있습니다. 문서 검색 서버가 받아들입니다."
      fi
      ;;
    401)
      die "문서 검색 서버가 토큰을 거부했습니다(401)." \
        "'bash manage.sh link-search --replace' 를 치십시오."
      ;;
    *)
      die "토큰이 받아들여지는지 확인하지 못했습니다. $(search_problem)" \
        "고친 뒤 'bash manage.sh link-search' 를 다시 치십시오."
      ;;
  esac
}

# --- 상태 보기 ------------------------------------------------------------------------------

cmd_status() {
  local side env names failed=() token_problem=""
  local -a attached=()
  local -A healthy=()

  check_docker

  printf '%s\n' "== 컨테이너 =="
  for side in "${SIDES[@]}"; do
    printf '%s\n' "  $(side_name "$side") (${side}/)"
    if print_containers "$side"; then
      healthy[$side]=1
    fi
  done

  printf '%s\n' "== 판 =="
  printf '  %-18s %s\n' \
    agent-os/.env "$(print_version "$HERE/agent-os/.env" AGENT_OS_VERSION)" \
    rag-engine/.env "$(print_version "$HERE/rag-engine/.env" RAG_ENGINE_VERSION)" \
    rag-engine.lock "$(print_version "$HERE/rag-engine.lock" RAG_ENGINE_VERSION)"

  printf '%s\n' "== 잇는 네트워크 (${JOIN_NETWORK}) =="
  if names=$(docker network inspect --format '{{range .Containers}}{{.Name}} {{end}}' \
    "$JOIN_NETWORK" 2>/dev/null); then
    read -r -a attached <<<"$names"
    ((${#attached[@]} == 0)) || mapfile -t attached < <(print_sorted "${attached[@]}")
    if ((${#attached[@]} > 0)); then
      printf '  붙은 컨테이너: %s\n' "${attached[*]}"
    else
      printf '%s\n' "  붙은 컨테이너가 없습니다."
    fi
  else
    printf '%s\n' \
      "  네트워크가 없습니다. 'bash manage.sh setup' 이나 'bash manage.sh up' 이 만듭니다."
  fi

  printf '%s\n' "== COMPOSE_FILE 줄 =="
  for side in "${SIDES[@]}"; do
    env=$HERE/$side/.env
    if [[ ! (-f $env && -r $env) ]]; then
      printf '  %-18s %s\n' "${side}/.env" "읽지 못했습니다"
    elif compose_file_line_is "$env" "COMPOSE_FILE=$(compose_file_value "$side")"; then
      printf '  %-18s %s\n' "${side}/.env" "맞습니다"
    else
      printf '  %-18s %s\n' "${side}/.env" \
        "폴더의 모습과 어긋납니다. 'bash manage.sh up' 을 치면 맞춰집니다."
    fi
  done

  printf '%s\n' "== 검색 토큰 =="
  print_search_token || token_problem=1

  printf '%s\n' "== 결과 =="
  for side in "${SIDES[@]}"; do
    if [[ -n ${healthy[$side]-} ]]; then
      printf '%s\n' "  $(side_name "$side") (${side}/)  건강합니다"
    else
      printf '%s\n' "  $(side_name "$side") (${side}/)  문제가 있습니다"
      failed+=("$side")
    fi
  done
  ((${#failed[@]} == 0)) && [[ -z $token_problem ]] && return 0

  for side in ${failed[@]+"${failed[@]}"}; do
    printf '%s\n' \
      "$(side_name "$side")에 문제가 있습니다. '$(compose_hint "$side" logs --tail 50)' 로 까닭을 보고(${side}/README.md 4절) 고친 뒤 'bash manage.sh up' 을 다시 치십시오."
  done
  return 1
}

# --- 백업과 진단 모으기 -----------------------------------------------------------------------

# 문서 검색 서버의 진단 명령이 표준 출력에 한 줄로 내는 묶음 이름의 꼴.
readonly DIAG_NAME_PATTERN='^rag-engine-diag-[A-Za-z0-9._-]+\.json$'

# 폴더 $1 의 설정을 Compose 가 읽는가. 읽지 못한 오류 글에는 .env 의 내용이 실릴 수 있어 조용히 본다.
config_readable() {
  compose_current "$1" config -q >/dev/null 2>&1
}

# 설정을 읽지 못한 폴더 $1 에서 먼저 할 일. 부르는 쪽이 이어서 다시 칠 명령을 적는다.
config_hint() {
  if [[ ! -f $HERE/$1/.env ]]; then
    printf '%s' ".env 가 없습니다. 'bash manage.sh setup' 을 먼저 치고"
    return
  fi
  printf '%s' "'$(compose_hint "$1" config -q)' 로 까닭을 보고(그 글에는 .env 의 내용이 실릴 수 있으니 남에게 보내지 마십시오) 고친 뒤"
}

# 백업 한 곳. 인자는 이름, 폴더, 서비스, 데이터베이스 서비스, 안내의 절이고 그 뒤는 컨테이너 안에서
# 칠 명령이다. 명령의 글은 그대로 보인다. 표의 줄(rows)과 실패했을 때의 다음 할 일(advice)은 부르는
# 쪽의 배열에 담는다.
backup_one() {
  local name=$1 side=$2 service=$3 database=$4 section=$5 code=0 running
  shift 5
  printf '%s\n' "== ${name} 백업 (${side}/) =="
  if ! config_readable "$side"; then
    rows+=("  ${name} (${side}/)  실패했습니다(설정을 읽지 못했습니다)")
    advice+=("${name}의 설정을 읽지 못했습니다. $(config_hint "$side") 'bash manage.sh backup' 을 다시 치십시오.")
    return 0
  fi
  compose_current "$side" run --rm --no-deps -T "$service" "$@" </dev/null || code=$?
  if ((code == 0)); then
    rows+=("  ${name} (${side}/)  만들었습니다(종료 0)")
    return 0
  fi
  rows+=("  ${name} (${side}/)  실패했습니다(종료 ${code})")
  # 일회용 컨테이너는 데이터베이스를 띄우지 않는다(--no-deps). 내린 뒤라면 켜기가 먼저다.
  if running=$(compose_current "$side" ps -q "$database" 2>/dev/null) && [[ -z $running ]]; then
    advice+=("${name}의 백업을 만들지 못했습니다. 데이터베이스가 떠 있지 않습니다. 'bash manage.sh up' 을 먼저 치고 'bash manage.sh backup' 을 다시 치십시오.")
  else
    advice+=("${name}의 백업을 만들지 못했습니다. 위의 글을 보고(${section}) 고친 뒤 'bash manage.sh backup' 을 다시 치십시오.")
  fi
}

# 두 단독 배포 안내가 판을 올리기 전에 치라고 적은 백업 셋이다. 일회용 컨테이너라 서버가 떠 있든 멈춰
# 있든 된다. 한 곳이 실패해도 나머지를 만든다. 백업을 서버 밖으로 옮기지 않는다.
cmd_backup() {
  local -a rows=() advice=()

  check_docker
  ensure_join_network

  backup_one "Agent OS" agent-os serve postgres "agent-os/README.md 8절의 '백업과 복원'" \
    agent-os backup create --plugins-root /app/plugins --traces /data/traces --backups /data/backups
  backup_one "위젯 관리 서버" agent-os widget-admin widget-admin-postgres \
    "agent-os/README.md 8절의 '백업과 복원'" \
    widget-admin backup create --backups /data/backups
  backup_one "문서 검색 서버" rag-engine server postgres "rag-engine/README.md 16절" \
    rag-engine backup create

  printf '%s\n' "== 결과 ==" "${rows[@]}"
  ((${#advice[@]} == 0)) && return 0
  printf '%s\n' "${advice[@]}" >&2
  return 1
}

# 문서 검색 서버의 진단 묶음을 폴더 $1 에 담는다. 그 안내 17절의 '명령으로 만들기'와 '꺼내기'다.
# 진단 명령의 표준 오류에는 점검 결과와 로그 줄이 섞여 있어 화면에만 둔다. 표준 출력은 이름 한 줄이다.
# 꺼낸 파일의 권한(주인만 읽기)은 바꾸지 않는다.
collect_search_bundle() {
  local dir=$1 name
  config_readable rag-engine || return 1
  name=$(compose_current rag-engine run --rm --no-deps -T server rag-engine diag create </dev/null) ||
    return 1
  name=${name%$'\r'}
  if [[ ! $name =~ $DIAG_NAME_PATTERN ]]; then
    # 이름이 아닌 글이 오면 까닭을 가를 수 있게 화면에만 보인다.
    printf '%s\n' "$name" >&2
    return 1
  fi
  # down 뒤처럼 서버 컨테이너가 없으면 꺼낼 자리가 없어, 띄우지 않고 만들기만 한다. 있는 컨테이너는
  # 다시 만들지 않는다. 만들지 못해도 꺼내기는 해 본다.
  compose_current rag-engine up --no-start --no-deps --no-recreate server || true
  if ! compose_current rag-engine cp "server:/diag/${name}" "$(host_path "$dir/$name")"; then
    rm -f -- "$dir/$name"
    return 1
  fi
}

# 시각이 든 폴더를 $1 아래에 만들고 상태 보기의 글, 판 번호, 문서 검색 서버의 진단 묶음 셋만 담는다.
# 컨테이너의 로그와 설정 파일의 내용은 담지 않는다.
cmd_diag() {
  local base=$1 stamp dir engine compose bundled=0
  local -a rows=() advice=()

  check_docker
  [[ -d $base ]] ||
    die "진단 폴더를 만들 자리가 없습니다: ${base}" "그 폴더를 먼저 만들거나 다른 자리를 주십시오."
  printf -v stamp '%(%Y%m%d-%H%M%S)T' -1
  dir=$base/diag-$stamp
  [[ ! -e $dir ]] || dir=$dir-$$
  mkdir -- "$dir" || die "진단 폴더를 만들지 못했습니다: ${dir}" "그 자리의 권한을 보고 다시 치십시오."
  # 상태 보기가 문제를 알리면 0 이 아닌 코드로 끝난다. 담는 일의 실패가 아니라서 버리고, 파일에
  # 쓰는 cat 의 코드를 본다. 디스크가 도중에 차면 앞부분만 남아, 비었는지로는 가르지 못한다.
  if { "$BASH" "${BASH_SOURCE[0]}" status 2>&1 </dev/null || true; } | cat >"$dir/status.txt" &&
    [[ -s $dir/status.txt ]]; then
    rows+=("  상태 보기의 글  담았습니다")
  else
    rows+=("  상태 보기의 글  담지 못했습니다")
    advice+=("상태 보기의 글을 담지 못했습니다. 디스크의 남은 자리를 보고 'bash manage.sh diag' 를 다시 치십시오.")
  fi

  engine=$(docker version --format '{{.Server.Version}}') || engine="읽지 못했습니다"
  compose=$(docker compose version --short) || compose="읽지 못했습니다"
  if printf '%s: %s\n' \
    "Agent OS (agent-os/.env)" "$(print_version "$HERE/agent-os/.env" AGENT_OS_VERSION)" \
    "문서 검색 서버 (rag-engine/.env)" "$(print_version "$HERE/rag-engine/.env" RAG_ENGINE_VERSION)" \
    "잠금 파일 (rag-engine.lock)" "$(print_version "$HERE/rag-engine.lock" RAG_ENGINE_VERSION)" \
    "Docker Engine" "$engine" \
    "Docker Compose" "$compose" >"$dir/versions.txt"; then
    rows+=("  판 번호  담았습니다")
  else
    rows+=("  판 번호  담지 못했습니다")
    advice+=("판 번호를 담지 못했습니다. 디스크의 남은 자리를 보고 'bash manage.sh diag' 를 다시 치십시오.")
  fi

  # 상태 글을 담은 뒤에 만든다. 먼저 만들면 네트워크가 없던 것이 상태 글에 남지 않는다. 만들지
  # 못해도 앞의 둘은 이미 담았다(하위 셸이라 여기서 끝나지 않는다).
  (ensure_join_network) || true
  printf '%s\n' "== 문서 검색 서버의 진단 묶음 만들기 =="
  if collect_search_bundle "$dir"; then
    bundled=1
    rows+=("  문서 검색 서버의 진단 묶음  담았습니다")
  else
    rows+=("  문서 검색 서버의 진단 묶음  담지 못했습니다")
    if config_readable rag-engine; then
      advice+=("문서 검색 서버의 진단 묶음을 담지 못했습니다. 위의 글을 보고(rag-engine/README.md 17절) 고친 뒤 'bash manage.sh diag' 를 다시 치십시오.")
    else
      advice+=("문서 검색 서버의 진단 묶음을 담지 못했습니다. $(config_hint rag-engine) 'bash manage.sh diag' 를 다시 치십시오.")
    fi
  fi

  printf '%s\n' "== 결과 ==" "${rows[@]}" "진단 폴더: ${dir}"
  if ((bundled)); then
    printf '%s\n' \
      "이 폴더를 남에게 보내면 문서 검색 서버의 진단 묶음에 든 최근 30일 로그인 기록의 계정 이름과 접속 주소도 함께 나갑니다."
  fi
  ((${#advice[@]} == 0)) && return 0
  printf '%s\n' "${advice[@]}" >&2
  return 1
}

# --- 인터넷이 막힌 서버로 옮기기(offline) ----------------------------------------------------

readonly LIST_NAME=SHA256SUMS
readonly OFFLINE_FILES=(images.tar images.tsv models.tar)

# digest 로 고정한 이미지는 파일로 옮기면 이름을 잃어, 두 단독 배포 안내가 쓰는 이름을 붙인다.
# 폴더 $1 의 서비스 $2 가 쓰는 이미지 $3 을 옮길 때의 이름이다. 이 이름표에 없으면 1 이다.
offline_name() {
  local digest
  if [[ $3 != *@sha256:* ]]; then
    printf '%s' "$3"
    return 0
  fi
  digest=${3##*@sha256:}
  case $1/$2 in
    agent-os/proxy) printf '%s' agent-os-proxy:local ;;
    agent-os/postgres | agent-os/widget-admin-postgres) printf '%s' agent-os-postgres:local ;;
    rag-engine/proxy) printf '%s' "rag-engine-offline/nginx:${digest:0:12}" ;;
    rag-engine/postgres) printf '%s' "rag-engine-offline/pgvector:${digest:0:12}" ;;
    rag-engine/embedding | rag-engine/reranker)
      printf '%s' "rag-engine-offline/tei:${digest:0:12}"
      ;;
    rag-engine/qdrant) printf '%s' "rag-engine-offline/qdrant:${digest:0:12}" ;;
    *) return 1 ;;
  esac
}

# 일회용 도구 컨테이너. 네트워크가 필요 없고, 없는 이미지는 받지 않는다. 출력에 모델 파일이나
# 운영자의 설정이 실릴 수 있어 Docker 의 로그에 남기지 않는다.
tool_run() {
  docker run --rm --log-driver none --network none --pull never "$@"
}

# docker 에 넘기는 이 기계의 경로. 윈도의 Git Bash 에서는 'C:/…' 로 바꾼다.
host_path() {
  if command -v cygpath >/dev/null; then cygpath -m -- "$1"; else printf '%s' "$1"; fi
}

# 인자로 받은 폴더를 절대 경로로 바꾼다. 윈도의 'C:\…' 는 '\' 를 '/' 로 바꿔야 부모 폴더를 가를 수
# 있다.
folder_path() {
  local dir=$1
  [[ ! $dir =~ ^[A-Za-z]:\\ ]] || dir=${dir//\\//}
  dir=$(absolute_path "$dir")
  while [[ $dir == ?*/ ]]; do dir=${dir%/}; done
  printf '%s' "$dir"
}

# 모델 폴더 $1 의 주인을 임베딩 서버의 사용자(uid 10001)로 맞춘다. 다르면 모델을 쓰지 못하고 끝난다.
own_models() {
  tool_run --user 0:0 -v "$(host_path "$1"):/models" --entrypoint chown "$TOOL_IMAGE" \
    -R 10001:10001 /models
}

# 양식 $1 에서 비어 있는 값에 지어낸 값을 내보낸다. 구성 파일이 그 값 없이는 읽히지 않는다.
export_placeholders() {
  local line
  while IFS= read -r line || [[ -n $line ]]; do
    if [[ ${line%$'\r'} =~ ^([A-Za-z_][A-Za-z0-9_]*)=$ ]]; then
      export "${BASH_REMATCH[1]}=offline-placeholder"
    fi
  done <"$1"
}

# 모으기의 임시 폴더에 둔 폴더 $1 의 구성 파일로 docker compose 를 부른다.
work_compose() {
  local side=$1
  shift
  (cd -- "$OFFLINE_WORK/.work/$side" && export_placeholders .env && docker compose "$@")
}

# 띄운 임베딩 서비스를 내리고, 주인이 10001 인 모델 폴더까지 만들던 폴더를 지운다.
discard_offline_work() {
  if [[ -n $OFFLINE_PROJECT ]]; then
    work_compose rag-engine -p "$OFFLINE_PROJECT" down >/dev/null 2>&1 || printf '%s\n' \
      "임시 임베딩 컨테이너를 내리지 못했습니다. 'docker compose -p ${OFFLINE_PROJECT} down' 을 치십시오." >&2
    OFFLINE_PROJECT=""
  fi
  if [[ -d $OFFLINE_WORK/.work/rag-engine/models ]]; then
    tool_run --user 0:0 -v "$(host_path "$OFFLINE_WORK/.work/rag-engine"):/work" --entrypoint rm \
      "$TOOL_IMAGE" -rf /work/models >/dev/null 2>&1 || true
  fi
  rm -rf -- "$OFFLINE_WORK" || printf '%s\n' "만들던 폴더를 지우지 못했습니다: $OFFLINE_WORK" >&2
  OFFLINE_WORK=""
}

# `docker compose config` 의 정해진 모양에서 서비스마다의 이미지를 "서비스 이미지" 줄로 낸다.
config_images() {
  local line section="" service=""
  while IFS= read -r line; do
    line=${line%$'\r'}
    if [[ $line =~ ^[^[:space:]] ]]; then
      section=${line%%:*}
    elif [[ $section != services ]]; then
      continue
    elif [[ $line =~ ^\ \ ([^[:space:]:]+):$ ]]; then
      service=${BASH_REMATCH[1]}
    elif [[ $line =~ ^\ \ \ \ image:\ +(.+)$ ]]; then
      line=${BASH_REMATCH[1]}
      line=${line#[\'\"]}
      printf '%s %s\n' "$service" "${line%[\'\"]}"
    fi
  done
}

# 두 폴더의 구성 파일에서 (폴더, 서비스, 이미지, 옮길 이름)을 읽어 OFFLINE_ROWS 에 담는다. 꺼 둔
# 서비스까지 읽고, 폴더마다의 --profile 인자를 PROFILES_OF 에 둔다. 이름을 정하지 못한 이미지가
# 하나라도 있으면 모두 찍고 끝난다. 두 배열은 부르는 쪽이 선언한다.
read_offline_images() {
  local side profile profiles config services service image name unknown=()
  local -a args=()
  local -A found=() named=()
  for side in "${SIDES[@]}"; do
    profiles=$(work_compose "$side" config --profiles) || die "${side}/compose.yaml 을 읽지 못했습니다."
    args=()
    for profile in $profiles; do args+=(--profile "$profile"); done
    PROFILES_OF[$side]=${args[*]-}
    services=$(work_compose "$side" ${args[@]+"${args[@]}"} config --services) ||
      die "${side}/compose.yaml 을 읽지 못했습니다."
    config=$(work_compose "$side" ${args[@]+"${args[@]}"} config) ||
      die "${side}/compose.yaml 을 읽지 못했습니다."
    found=()
    while read -r service image; do found[$service]=$image; done < <(config_images <<<"$config")
    for service in $services; do
      image=${found[$service]-}
      [[ -n $image ]] || die "${side}/compose.yaml 에서 ${service} 의 이미지를 읽지 못했습니다."
      if ! name=$(offline_name "$side" "$service" "$image"); then
        unknown+=("  ${side} 의 ${service}: ${image}")
        continue
      fi
      [[ ${named[$name]-$image} == "$image" ]] ||
        die "같은 이름 ${name} 을 서로 다른 이미지에 붙이게 됩니다: ${named[$name]} 과 ${image}"
      named[$name]=$image
      OFFLINE_ROWS+=("$side $service $image $name")
    done
    [[ $side != agent-os ]] || TOOL_IMAGE=${found[serve]-}
  done
  ((${#unknown[@]} == 0)) || die \
    "옮길 때 붙일 이름을 모르는 이미지가 있어 아무것도 모으지 않았습니다." \
    "${unknown[@]}" \
    "이 관리 명령의 판과 두 폴더의 판이 맞는지 보십시오."
  [[ -n $TOOL_IMAGE ]] || die "agent-os/compose.yaml 에 serve 서비스가 없습니다."
}

# 파일 $1 의 SHA-256.
file_hash() {
  local sum
  sum=$(sha256sum <"$1") || return 1
  printf '%s' "${sum%% *}"
}

offline_save() {
  local dest=$1 arch parent side row service image name id list_hash
  local -a names=() OFFLINE_ROWS=() profile_args=()
  local -A PROFILES_OF=() listed=()

  check_docker
  # 서버는 x86-64 만 지원한다. 다른 CPU 의 PC 에서 받으면 서버에서 뜨지 못하는 이미지가 모인다.
  arch=$(docker version --format '{{.Server.Arch}}') || die "Docker 에 닿지 못했습니다."
  [[ $arch == amd64 ]] || die \
    "이 PC의 Docker 는 ${arch} 용 이미지를 받습니다. 서버는 x86-64(amd64)만 지원합니다." \
    "x86-64 PC에서 'bash manage.sh offline save' 를 치십시오."
  [[ ! -e $dest && ! -L $dest ]] || die \
    "이미 있습니다: ${dest}" "지우거나 다른 폴더를 주고 다시 치십시오."
  parent=${dest%/*}
  [[ -d ${parent:-/} ]] ||
    die "만들 자리의 폴더가 없습니다: ${parent}" "그 폴더를 먼저 만들거나 다른 자리를 주십시오."
  for side in "${SIDES[@]}"; do
    [[ -f $HERE/$side/compose.yaml && -f $HERE/$side/.env.example ]] || die \
      "${side}/compose.yaml 이나 ${side}/.env.example 이 없습니다." "묶음을 다시 푸십시오."
  done

  OFFLINE_WORK=$(mktemp -d "${dest}.XXXXXX") || die "폴더를 만들지 못했습니다: ${dest}"
  # 새로 푼 폴더에는 .env 가 없어 Compose 가 구성 파일을 읽지 못한다. 두 폴더에 .env 를 남기지 않게
  # 구성 파일과 양식을 임시 폴더에 복사해 거기서 읽는다.
  for side in "${SIDES[@]}"; do
    mkdir -p -- "$OFFLINE_WORK/.work/$side"
    cp -- "$HERE/$side/compose.yaml" "$OFFLINE_WORK/.work/$side/compose.yaml"
    cp -- "$HERE/$side/.env.example" "$OFFLINE_WORK/.work/$side/.env"
  done
  read_offline_images

  printf '%s\n' "== 이미지 받기 =="
  for side in "${SIDES[@]}"; do
    read -r -a profile_args <<<"${PROFILES_OF[$side]}"
    work_compose "$side" ${profile_args[@]+"${profile_args[@]}"} pull || die \
      "${side} 의 이미지를 받지 못했습니다." "위의 글을 보고 고친 뒤 다시 치십시오."
  done

  : >"$OFFLINE_WORK/images.tsv"
  for row in "${OFFLINE_ROWS[@]}"; do
    read -r side service image name <<<"$row"
    if [[ -z ${listed[$name]-} ]]; then
      listed[$name]=1
      names+=("$name")
      [[ $name == "$image" ]] || docker tag "$image" "$name" ||
        die "이름을 붙이지 못했습니다: ${image}" "위의 글을 보고 고친 뒤 다시 치십시오."
    fi
    id=$(docker image inspect --format '{{.Id}}' "$name") ||
      die "이미지를 찾지 못했습니다: ${name}" "위의 글을 보고 고친 뒤 다시 치십시오."
    printf '%s\t%s\t%s\t%s\t%s\n' "$side" "$service" "$image" "$name" "$id" >>"$OFFLINE_WORK/images.tsv"
  done

  printf '%s\n' "== 이미지를 파일로 모으기 =="
  docker save -o "$(host_path "$OFFLINE_WORK/images.tar")" "${names[@]}" || die \
    "이미지를 저장하지 못했습니다." "디스크의 남은 자리를 보십시오."

  printf '%s\n' "== 임베딩 모델 받기 (처음에는 30분까지 걸립니다) =="
  mkdir -p -- "$OFFLINE_WORK/.work/rag-engine/models/embedding"
  own_models "$OFFLINE_WORK/.work/rag-engine/models" ||
    die "모델 폴더의 주인을 맞추지 못했습니다." "위의 Docker 글을 보고 고친 뒤 다시 치십시오."
  # 같은 기계에서 도는 문서 검색 서버를 건드리지 않게 프로젝트 이름을 따로 준다.
  OFFLINE_PROJECT="agent-os-offline-$$"
  work_compose rag-engine -p "$OFFLINE_PROJECT" up -d --wait --wait-timeout 1800 embedding || die \
    "임베딩 서버가 뜨지 않았습니다." "인터넷(huggingface.co)에 닿는지 보고 다시 치십시오."
  work_compose rag-engine -p "$OFFLINE_PROJECT" down ||
    die "임베딩 서비스를 내리지 못했습니다." "위의 글을 보고 고친 뒤 다시 치십시오."
  OFFLINE_PROJECT=""
  tool_run --user 0:0 -v "$(host_path "$OFFLINE_WORK/.work/rag-engine/models"):/models:ro" --entrypoint tar \
    "$TOOL_IMAGE" -C /models -cf - --numeric-owner embedding >"$OFFLINE_WORK/models.tar" || die \
    "임베딩 모델을 저장하지 못했습니다." "디스크의 남은 자리를 보십시오."
  tool_run --user 0:0 -v "$(host_path "$OFFLINE_WORK/.work/rag-engine"):/work" --entrypoint rm \
    "$TOOL_IMAGE" -rf /work/models ||
    die "임시 모델 폴더를 지우지 못했습니다." "위의 Docker 글을 보고 고친 뒤 다시 치십시오."
  rm -rf -- "$OFFLINE_WORK/.work"

  (cd -- "$OFFLINE_WORK" && sha256sum "${OFFLINE_FILES[@]}" >"$LIST_NAME") ||
    die "해시를 적지 못했습니다." "디스크의 남은 자리를 보고 다시 치십시오."
  # docker save 와 mktemp 는 주인만 읽게 만든다. 비밀 값이 들지 않는 파일이라 옮기기 쉽게 연다.
  chmod 644 -- "$OFFLINE_WORK"/*
  chmod 755 -- "$OFFLINE_WORK"
  list_hash=$(file_hash "$OFFLINE_WORK/$LIST_NAME") || die "해시를 읽지 못했습니다." "다시 치십시오."
  # 모으는 동안 그 자리가 생기면 mv 가 그 안으로 넣는다. 오래 걸려 모은 것은 지우지 않는다.
  if [[ -e $dest || -L $dest ]]; then
    local kept=$OFFLINE_WORK
    OFFLINE_WORK=""
    die "모으는 동안 ${dest} 이(가) 생겨 옮기지 않았습니다." \
      "모은 것은 ${kept} 에 있습니다. ${dest} 을(를) 치우고 그 이름으로 바꾸십시오."
  fi
  mv -- "$OFFLINE_WORK" "$dest" ||
    die "폴더의 이름을 바꾸지 못했습니다: ${dest}" "그 자리의 권한을 보고 다시 치십시오."
  OFFLINE_WORK=""

  printf '%s\n' \
    "모았습니다: ${dest}" \
    "목록 파일의 해시: ${list_hash}" \
    "이 값을 적어 두십시오. 폴더를 서버로 옮긴 뒤 'bash manage.sh offline load' 가 묻는 값과 견줍니다."
}

# compose.override.yaml 에 서비스마다의 image 줄을 더하거나 고치는 프로그램이다. serve 이미지의
# python 으로 돈다. 인자는 "서비스=이미지", 표준 입력은 지금 파일(없으면 빈 글)이고, 바꿀 것이
# 있으면 새 파일의 글을, 없으면 아무것도 내지 않는다. 읽지 못하면 1 이다. YAML 은 객체를 만들지 않는
# 마디(node)까지만 읽는다. 그래야 `22:22` 같은 값이 다른 값으로 바뀌지 않고 그대로 다시 적힌다.
# 오류 글에는 줄 번호만 싣는다. 파일의 내용에 비밀이 들 수 있다.
read -r -d '' OVERRIDE_PROGRAM <<'PY' || true
import sys

import yaml


def fail(message):
    print(message, file=sys.stderr)
    raise SystemExit(1)


def text(value):
    return yaml.ScalarNode("tag:yaml.org,2002:str", value)


def empty(node):
    return node is None or (
        isinstance(node, yaml.ScalarNode) and node.tag == "tag:yaml.org,2002:null"
    )


def mapping(node, what):
    # 늘 새 마디를 준다. 별칭(*)으로 함께 쓰는 마디를 고치면 다른 서비스까지 바뀐다.
    if empty(node):
        return yaml.MappingNode("tag:yaml.org,2002:map", [], flow_style=False)
    if not isinstance(node, yaml.MappingNode):
        fail(what + " 이(가) 이름과 값의 묶음이 아닙니다.")
    return yaml.MappingNode(node.tag, list(node.value), flow_style=node.flow_style)


def get(node, key):
    for name, value in node.value:
        if isinstance(name, yaml.ScalarNode) and name.value == key:
            return value
    return None


def put(node, key, value):
    for index, (name, _) in enumerate(node.value):
        if isinstance(name, yaml.ScalarNode) and name.value == key:
            node.value[index] = (name, value)
            return
    node.value.append((text(key), value))


wanted = [argument.split("=", 1) for argument in sys.argv[1:]]
try:
    source = sys.stdin.buffer.read().decode("utf-8-sig")
    document = yaml.compose(source, Loader=yaml.SafeLoader)
except UnicodeDecodeError:
    fail("UTF-8 로 읽지 못했습니다.")
except yaml.MarkedYAMLError as error:
    mark = error.problem_mark or error.context_mark
    fail("YAML 문법이 틀렸습니다" + (f"({mark.line + 1}번째 줄)." if mark else "."))
except yaml.YAMLError:
    fail("YAML 을 읽지 못했습니다.")

root = mapping(document, "파일의 맨 위")
# `<<` 로 다른 묶음을 들여온 자리에 새 서비스를 쓰면 들여온 항목을 덮는다. 그때는 손대지 않는다.
if get(root, "services") is None and get(root, "<<") is not None:
    fail("services 를 `<<` 로 들여와 고치지 못합니다.")
services = mapping(get(root, "services"), "services")
changed = False
for service, image in wanted:
    if get(services, service) is None and get(services, "<<") is not None:
        fail("services." + service + " 를 `<<` 로 들여와 고치지 못합니다.")
    current = mapping(get(services, service), "services." + service)
    found = get(current, "image")
    if isinstance(found, yaml.ScalarNode) and found.value == image:
        continue
    put(current, "image", text(image))
    put(services, service, current)
    changed = True
if changed:
    put(root, "services", services)
    sys.stdout.write(yaml.serialize(root, Dumper=yaml.SafeDumper, allow_unicode=True))
PY
readonly OVERRIDE_PROGRAM

# 모은 폴더 $1 의 파일이 목록과 같고, 목록에 없는 것이 없는지 본다. 어긋나면 아무것도 올리지 않고
# 끝난다. 옮기다 망가진 파일을 가르는 것이지, 파일과 목록을 함께 바꾼 것은 가르지 못한다.
verify_offline_folder() {
  local src=$1 line name entry
  local -A listed=()
  while IFS= read -r line || [[ -n $line ]]; do
    line=${line%$'\r'}
    # 윈도의 sha256sum 은 이름 앞에 빈칸 대신 * 를 둔다.
    [[ $line =~ ^([0-9a-f]{64})\ [\ *]([A-Za-z0-9._-]+)$ ]] ||
      die "목록 파일(${LIST_NAME})의 줄을 읽지 못했습니다." "다시 옮기십시오."
    listed[${BASH_REMATCH[2]}]=${BASH_REMATCH[1]}
  done <"$src/$LIST_NAME"
  for name in "${OFFLINE_FILES[@]}"; do
    [[ -n ${listed[$name]-} ]] || die "목록 파일에 ${name} 이(가) 없습니다." "다시 옮기십시오."
  done

  shopt -s dotglob nullglob
  for entry in "$src"/*; do
    name=${entry##*/}
    [[ $name == "$LIST_NAME" || -n ${listed[$name]-} ]] ||
      die "목록에 없는 것이 폴더에 있습니다: ${name}" "그것을 폴더 밖으로 옮기고 다시 치십시오."
  done
  shopt -u dotglob nullglob

  for name in "${!listed[@]}"; do
    [[ -f $src/$name ]] || die "목록에 있는 파일이 없습니다: ${name}" "다시 옮기십시오."
    [[ $(file_hash "$src/$name") == "${listed[$name]}" ]] ||
      die "파일이 목록과 다릅니다: ${name}" "옮기다 망가졌을 수 있습니다. 다시 옮기십시오."
  done
}

# 모은 폴더의 표 $1 을 읽어 OFFLINE_ROWS 에 담는다. 줄마다의 값이 docker 의 인자로 가므로 모양을
# 본다. 배열은 부르는 쪽이 선언한다.
read_offline_table() {
  local side service image name id rest
  local word='[A-Za-z0-9][A-Za-z0-9._/:@-]*'
  while IFS=$'\t' read -r side service image name id rest || [[ -n $side ]]; do
    [[ ($side == agent-os || $side == rag-engine) && -z $rest && $service =~ ^${word}$ &&
      $image =~ ^${word}$ && $name =~ ^${word}$ && ${id%$'\r'} =~ ^sha256:[0-9a-f]{64}$ ]] ||
      die "표(images.tsv)의 줄을 읽지 못했습니다." "모은 쪽의 관리 명령과 같은 판인지 보십시오."
    OFFLINE_ROWS+=("$side $service $image $name")
    [[ $side/$service != agent-os/serve ]] || TOOL_IMAGE=$name
  done <"$1"
  [[ -n $TOOL_IMAGE ]] ||
    die "표(images.tsv)에 agent-os 의 serve 줄이 없습니다." "모은 쪽에서 다시 모으십시오."
}

# 폴더 $1 의 compose.override.yaml 을 고치지 못했을 때, 넣을 줄("서비스=이름" 인자)을 보이고 1 이다.
show_override_lines() {
  local side=$1 pair
  shift
  [[ -z $PENDING ]] || rm -f -- "$PENDING" 2>/dev/null || true
  PENDING=""
  {
    printf '%s\n' "${side}/compose.override.yaml 을 고치지 못해 그대로 두었습니다." \
      "아래 줄을 그 파일의 services: 아래에 손으로 넣으십시오." "" "services:"
    for pair in "$@"; do
      printf '  %s:\n    image: %s\n' "${pair%%=*}" "${pair#*=}"
    done
  } >&2
  return 1
}

# 폴더 $1 의 compose.override.yaml 을 "서비스=이름" 인자에 맞춘다. 고치면 옛 파일의 사본을 남긴다.
sync_override() {
  local side=$1 target=$HERE/$1/compose.override.yaml input=/dev/null out backup stamp
  shift
  if [[ -L $target ]]; then
    target=$(readlink -f -- "$target") || { show_override_lines "$side" "$@"; return 1; }
  fi
  [[ ! -e $target ]] || input=$target
  if ! out=$(tool_run -i --entrypoint python "$TOOL_IMAGE" -c "$OVERRIDE_PROGRAM" "$@" <"$input"); then
    show_override_lines "$side" "$@"
    return 1
  fi
  if [[ -z $out ]]; then
    printf '%s\n' "${side}/compose.override.yaml 은 이미 맞습니다."
    return 0
  fi
  PENDING=$target.manage-new
  if [[ -e $target ]]; then
    printf -v stamp '%(%Y%m%d-%H%M%S)T' -1
    backup=$target.$stamp
    [[ ! -e $backup ]] || backup=$backup-$$
    if ! cp -p -- "$target" "$backup" || ! cp -p -- "$target" "$PENDING"; then
      show_override_lines "$side" "$@"
      return 1
    fi
    printf '%s\n' "${side}/compose.override.yaml 의 옛 파일을 남겼습니다: ${backup##*/}"
  fi
  if ! printf '%s\n' "$out" >"$PENDING" || ! mv -f -- "$PENDING" "$target"; then
    show_override_lines "$side" "$@"
    return 1
  fi
  PENDING=""
  printf '%s\n' "${side}/compose.override.yaml 을 맞췄습니다."
}

offline_load() {
  local src=$1 expected=$2 list_hash answer="" row row_side side service image name broken=0
  local -a OFFLINE_ROWS=() wanted=()

  check_docker
  [[ -d $src && -f $src/$LIST_NAME ]] || die \
    "모은 폴더가 없습니다: ${src}" "'bash manage.sh offline save' 로 모은 폴더를 이 자리에 옮기십시오."
  for side in "${SIDES[@]}"; do
    [[ -d $HERE/$side ]] || die "${side}/ 폴더가 없습니다." "묶음을 다시 푸십시오."
  done

  # 뒤의 일이 방금 올린 이미지를 root 로 실행한다. 목록이 모은 쪽의 것인지부터 견준다.
  list_hash=$(file_hash "$src/$LIST_NAME") || die "목록 파일을 읽지 못했습니다."
  printf '%s\n' "목록 파일의 해시: ${list_hash}"
  if [[ -n $expected ]]; then
    [[ $expected == "$list_hash" ]] || die \
      "모은 쪽의 값과 다릅니다. 아무것도 올리지 않았습니다." "폴더를 다시 옮기십시오."
  else
    printf '%s' "모은 쪽에서 찍힌 값과 같습니까? (같으면 y) "
    read -r answer || true
    answer=${answer%$'\r'}
    printf '\n'
    [[ $answer == [yY] || $answer == yes || $answer == 예 ]] || die \
      "같다는 답이 없어 아무것도 올리지 않았습니다." \
      "모은 쪽의 값을 '--sha256 <값>' 으로 주면 스스로 견줍니다."
  fi
  printf '%s\n' "== 파일 대조 =="
  verify_offline_folder "$src"
  read_offline_table "$src/images.tsv"

  printf '%s\n' "== 이미지 올리기 =="
  docker load -i "$(host_path "$src/images.tar")" ||
    die "이미지를 올리지 못했습니다." "디스크의 남은 자리를 보고 다시 치십시오."
  # ID 는 견주지 않는다. 같은 이미지도 Docker 의 저장 방식(containerd, overlay2)에 따라 ID 가 다르다.
  # 파일이 모은 쪽과 같은 것은 위의 해시가 본다.
  for row in "${OFFLINE_ROWS[@]}"; do
    read -r side service image name <<<"$row"
    docker image inspect --format '{{.Id}}' "$name" >/dev/null ||
      die "올린 이미지에 ${name} 이 없습니다." "모은 쪽에서 다시 모으십시오."
  done

  printf '%s\n' "== 임베딩 모델 놓기 =="
  mkdir -p -- "$HERE/rag-engine/models"
  tool_run -i --user 0:0 -v "$(host_path "$HERE/rag-engine/models"):/models" --entrypoint tar \
    "$TOOL_IMAGE" -C /models -xf - --numeric-owner <"$src/models.tar" || die \
    "임베딩 모델을 놓지 못했습니다." "디스크의 남은 자리를 보고 다시 치십시오."
  own_models "$HERE/rag-engine/models" ||
    die "모델 폴더의 주인을 맞추지 못했습니다." "위의 Docker 글을 보고 고친 뒤 다시 치십시오."

  for side in "${SIDES[@]}"; do
    wanted=()
    for row in "${OFFLINE_ROWS[@]}"; do
      read -r row_side service image name <<<"$row"
      [[ $row_side != "$side" || $image != *@sha256:* ]] || wanted+=("$service=$name")
    done
    ((${#wanted[@]} == 0)) || sync_override "$side" "${wanted[@]}" || broken=1
  done
  ((broken == 0)) || die "이미지와 모델은 올렸지만 compose.override.yaml 을 다 맞추지 못했습니다." \
    "위에 보인 줄을 손으로 넣거나, 파일을 고친 뒤 'bash manage.sh offline load' 를 다시 치십시오."
  printf '%s\n' "올렸습니다. 처음이면 'bash manage.sh setup' 을, 아니면 'bash manage.sh up' 을 치십시오."
}

cmd_offline() {
  local action=${1-} dir="" expected=""
  [[ $action == save || $action == load ]] || usage_error "offline 은 save 나 load 를 받습니다."
  shift
  while (($# > 0)); do
    case $1 in
      --sha256)
        [[ $action == load ]] || usage_error "--sha256 은 offline load 의 옵션입니다."
        (($# >= 2)) || usage_error "--sha256 에 값이 없습니다."
        [[ ${2,,} =~ ^[0-9a-f]{64}$ ]] || usage_error "--sha256 의 값은 16진수 64자입니다."
        expected=${2,,}
        shift 2
        ;;
      -*) usage_error "모르는 옵션입니다: $1" ;;
      *)
        [[ -z $dir ]] || usage_error "폴더는 하나만 줍니다."
        dir=$1
        shift
        ;;
    esac
  done
  dir=$(folder_path "${dir:-$HERE/offline}")
  if [[ $action == save ]]; then
    offline_save "$dir"
  else
    offline_load "$dir" "$expected"
  fi
}

main() {
  COMMAND=${1-}
  case ${1-} in
    "" | help)
      (($# <= 1)) || usage_error "help 는 인자를 받지 않습니다."
      usage
      ;;
    setup)
      shift
      cmd_setup "$@"
      ;;
    up)
      (($# == 1)) || usage_error "up 은 인자를 받지 않습니다."
      cmd_up
      ;;
    down)
      (($# == 1)) || usage_error "down 은 인자를 받지 않습니다."
      cmd_down
      ;;
    status)
      (($# == 1)) || usage_error "status 는 인자를 받지 않습니다."
      cmd_status
      ;;
    backup)
      (($# == 1)) || usage_error "backup 은 인자를 받지 않습니다."
      cmd_backup
      ;;
    diag)
      (($# <= 2)) || usage_error "diag 는 폴더를 만들 자리 하나만 받습니다."
      if (($# == 2)); then
        [[ -n $2 && $2 != -* ]] || usage_error "diag 의 자리를 읽지 못했습니다: '$2'"
        cmd_diag "$(folder_path "$2")"
      else
        cmd_diag "$HERE"
      fi
      ;;
    link-search)
      (($# == 1)) || [[ $# == 2 && $2 == --replace ]] ||
        usage_error "link-search 는 --replace 만 받습니다."
      cmd_link_search "${2-}"
      ;;
    offline)
      shift
      cmd_offline "$@"
      ;;
    *)
      usage_error "모르는 하위 명령입니다: $1"
      ;;
  esac
}

main "$@"
