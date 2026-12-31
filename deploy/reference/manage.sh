#!/usr/bin/env bash
# 통합 배포의 관리 명령이다. 자기 옆의 두 묶음 폴더(agent-os/, rag-engine/)를 함께 다룬다.
# 서버의 bash 와 docker 를 쓴다. 자기 자리 찾기와 파일의 사본, 이름 바꾸기, 지우기, 링크 풀기,
# 권한 좁히기에만 coreutils(dirname, cp, mv, rm, readlink, chmod)를 부른다. 그 밖의 일(비밀 값
# 만들기, 파일의 주인 맞추기)은 묶음에 든 serve 이미지의 컨테이너 안에서 한다.
# 비밀 값은 화면과 명령의 인자에 싣지 않는다. 그래서 .env 는 셸이 직접 읽고 쓰며, 친 명령을 되찍는
# 추적 기능(set -x)을 켜지 않는다. 실패를 알릴 때는 무엇이 실패했는지와 다음에 할 일을 함께 적는다.
set -euo pipefail

# 운영자의 셸에 남아 있으면 폴더의 .env 대신 읽히거나(Compose 의 설정 넷) cd 가 엉뚱한 곳으로
# 가는(CDPATH) 이름을 지운다. 구성 파일이 끼워 쓰는 값(AGENT_OS_VERSION 같은)은 지우지 않는다.
unset CDPATH COMPOSE_FILE COMPOSE_ENV_FILES COMPOSE_PATH_SEPARATOR COMPOSE_PROJECT_NAME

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

# 바꿔 끼우기 전의 새 파일. 도중에 끊기면 비밀 값이 든 사본이 남지 않게 지운다.
PENDING=""
# 지금 치는 하위 명령. 다시 칠 명령을 알릴 때 쓴다.
COMMAND=""
# setup 이 받은 값과 채운 것.
SERVER_NAME=""
CERT=""
KEY=""
ANSWER=""
IMAGE=""
SECRET=""
REPLACED_CERTIFICATES=""
PAIRS=()
MADE=()
KEPT_SETTINGS=()
trap '[[ -z $PENDING ]] || rm -f -- "$PENDING"' EXIT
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
    "  setup  두 폴더의 .env 와 인증서를 채웁니다" \
    "  up     문서 검색 서버와 Agent OS를 차례로 띄우고 둘을 잇습니다" \
    "  down   Agent OS와 문서 검색 서버를 차례로 내립니다. 데이터는 남습니다" \
    "  status 두 묶음의 컨테이너와 판, 둘을 잇는 네트워크를 보입니다" \
    "  help   이 글을 보입니다" \
    "" \
    "setup 의 옵션(주지 않은 값은 화면에서 묻습니다):" \
    "    --server-name <이름>  방문자와 운영자가 브라우저에 치는 서버 이름" \
    "    --tls-cert <파일>     인증서 파일(중간 인증서를 이어 붙인 것)" \
    "    --tls-key <파일>      키 파일"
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
  # 링크면 가리키는 파일을 고친다. 이름을 바꿔 끼우면 링크가 보통 파일이 되기 때문이다.
  if [[ -L $env ]]; then env=$(readlink -f -- "$env") || return 1; fi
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

  # 권한과 주인을 원본대로 둔 사본을 만든 뒤 내용만 새로 쓰고, 이름을 바꿔 끼운다.
  PENDING=$env.manage-new
  if cp -p -- "$env" "$PENDING" &&
    { [[ $access != private ]] || chmod go= -- "$PENDING"; } &&
    printf '%s\n' "${out[@]}" >"$PENDING" &&
    mv -f -- "$PENDING" "$env"; then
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

# setup 의 옵션을 SERVER_NAME, CERT, KEY 에 담는다. 05 와 06 이 옵션을 여기에 더한다.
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
      *) usage_error "setup 이 모르는 인자입니다: $1" ;;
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
    if [[ -n $old && $host == "$old" ]]; then host=$new; fi
    [[ -z $host || ",$list," == *",$host,"* ]] || list+=${list:+,}$host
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
    ((${#missing[@]} == 0)) || usage_error "값이 빠졌습니다: ${missing[*]}"
    SERVER_NAME=${SERVER_NAME:-$current}
    return 0
  fi

  [[ -n $SERVER_NAME ]] || ask_server_name "$current"
  ask_certificates "$placed"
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
  SECRET=$(docker run --rm --log-driver none --network none --entrypoint openssl "$IMAGE" \
    rand -hex 32 </dev/null) || die \
    "비밀 값을 만들지 못했습니다." \
    "위의 Docker 글을 보고 고친 뒤 'bash manage.sh setup' 을 다시 치십시오."
  # 값은 오류 글에도 싣지 않는다.
  [[ $SECRET =~ ^[0-9a-f]{64}$ ]] || die \
    "비밀 값을 만드는 컨테이너가 16진수 64자가 아닌 글을 냈습니다." \
    "'docker version' 으로 Docker 를 확인한 뒤 'bash manage.sh setup' 을 다시 치십시오."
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

# PAIRS 와 COMPOSE_FILE 줄을 폴더 $1 의 .env 에 쓴다.
write_env() {
  env_set private "$HERE/$1/.env" "${PAIRS[@]}" COMPOSE_FILE "$(compose_file_value "$1")" || die \
    "${1}/.env 를 고치지 못했습니다. 'ls -la \"${HERE}/${1}\"' 로 .env 와 폴더의 주인과 권한을 고친 뒤" \
    "'bash manage.sh setup' 을 다시 치십시오."
}

fill_agent_os_env() {
  PAIRS=()
  add_missing_secrets "$HERE/agent-os/.env" \
    AGENT_OS_DATABASE_PASSWORD WIDGET_ADMIN_DATABASE_PASSWORD
  write_env agent-os
}

fill_search_env() {
  local env=$HERE/rag-engine/.env old hosts pair name value
  PAIRS=()
  add_missing_secrets "$env" POSTGRES_PASSWORD QDRANT_API_KEY

  old=$(current_server_name)
  hosts=$(env_get "$env" RAG_ALLOWED_HOSTS)
  hosts=${hosts//[[:space:]]/}
  # 목록에 이미 있는 이름을 주면 다른 이름을 그 이름으로 바꾸지 않는다.
  [[ ",$hosts," != *",$SERVER_NAME,"* ]] || old=$SERVER_NAME
  if [[ $SERVER_NAME != "$old" || ",$hosts," != *",$SEARCH_ALIAS,"* ]]; then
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
  write_env rag-engine
}

# docker 는 --mount 의 값을 CSV 로 읽는다. 원본 경로에 쉼표나 따옴표가 있어도 한 칸이 되게 감싼다.
# -v 와 달리 원본이 없으면 빈 폴더를 만들지 않고 거절한다.
bind_mount() {
  local source=${1//\"/\"\"}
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
    --entrypoint sh "$IMAGE" -c "$script" </dev/null
}

absolute_path() {
  case $1 in
    \~/*) printf '%s' "$HOME/${1#??}" ;;
    /* | [A-Za-z]:/*) printf '%s' "$1" ;;
    *) printf '%s' "$PWD/$1" ;;
  esac
}

place_certificates() {
  local cert key
  [[ -n $CERT ]] || return 0
  if [[ -e $HERE/agent-os/tls/fullchain.pem || -e $HERE/rag-engine/tls/fullchain.pem ]]; then
    REPLACED_CERTIFICATES=1
  fi
  cert=$(absolute_path "$CERT")
  key=$(absolute_path "$KEY")
  run_as_root "$PLACE_CERTIFICATES" \
    "$(bind_mount "$cert" /in/cert readonly)" \
    "$(bind_mount "$key" /in/key readonly)" \
    "$(bind_mount "$HERE/agent-os/tls" /out/agent-os)" \
    "$(bind_mount "$HERE/rag-engine/tls" /out/rag-engine)" || die \
    "인증서를 놓지 못했습니다." \
    "위의 글을 보고 인증서(${cert})와 키(${key})의 위치를 확인한 뒤 'bash manage.sh setup' 을 다시 치십시오."
}

# 임베딩 서버는 uid 10001 로 돈다. 폴더를 먼저 만들지 않으면 Docker 가 root 의 폴더로 만든다.
prepare_model_folder() {
  run_as_root 'mkdir -p /models/embedding && chown -R 10001:10001 /models' \
    "$(bind_mount "$HERE/rag-engine/models" /models)" || die \
    "임베딩 모델 폴더(rag-engine/models/embedding)를 만들지 못했습니다." \
    "위의 글을 보고 고친 뒤 'bash manage.sh setup' 을 다시 치십시오."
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
  if ((${#KEPT_SETTINGS[@]} > 0)); then
    printf '  %s\n' "${KEPT_SETTINGS[@]}"
  fi

  if [[ -n $REPLACED_CERTIFICATES ]]; then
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

  printf '\n'
  if [[ -f $HERE/agent-os/portal/keys/portal.pem ]]; then
    printf '%s\n' "다음: bash manage.sh up"
  else
    printf '%s\n' \
      "다음: agent-os/README.md 3-3, 3-4 절대로 위젯 테스트 페이지의 키와 설정 파일 둘을 채운 뒤" \
      "      'bash manage.sh up' 을 치십시오."
  fi
}

# 이 판의 serve 이미지 이름을 Agent OS 폴더의 .env 에서 읽어 IMAGE 에 담는다.
resolve_image() {
  local env=$HERE/agent-os/.env namespace version
  namespace=$(env_get "$env" AGENT_OS_NAMESPACE)
  version=$(env_get "$env" AGENT_OS_VERSION)
  [[ -n $namespace && -n $version ]] || die \
    "agent-os/.env 에 AGENT_OS_NAMESPACE 나 AGENT_OS_VERSION 이 없습니다." \
    "agent-os/.env.example 의 두 줄을 옮겨 적은 뒤 'bash manage.sh setup' 을 다시 치십시오."
  IMAGE=$namespace/agent-os-runtime:$version
}

cmd_setup() {
  parse_setup_options "$@"
  check_docker
  require_env_access
  gather_inputs
  # 컨테이너를 만들기 전에 잇는 네트워크가 있어야 한다.
  ensure_join_network

  local side
  for side in "${SIDES[@]}"; do
    create_env_file "$side" || die \
      "${side}/.env 를 만들지 못했습니다. 'ls -la \"${HERE}/${side}\"' 로 폴더의 주인과 권한을 보십시오."
  done
  resolve_image

  fill_agent_os_env
  fill_search_env
  place_certificates
  prepare_model_folder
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

cmd_status() {
  local side env names failed=()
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
    if [[ ! -r $env ]]; then
      printf '  %-18s %s\n' "${side}/.env" "읽지 못했습니다"
    elif compose_file_line_is "$env" "COMPOSE_FILE=$(compose_file_value "$side")"; then
      printf '  %-18s %s\n' "${side}/.env" "맞습니다"
    else
      printf '  %-18s %s\n' "${side}/.env" \
        "폴더의 모습과 어긋납니다. 'bash manage.sh up' 을 치면 맞춰집니다."
    fi
  done

  printf '%s\n' "== 결과 =="
  for side in "${SIDES[@]}"; do
    if [[ -n ${healthy[$side]-} ]]; then
      printf '%s\n' "  $(side_name "$side") (${side}/)  건강합니다"
    else
      printf '%s\n' "  $(side_name "$side") (${side}/)  문제가 있습니다"
      failed+=("$side")
    fi
  done
  ((${#failed[@]} == 0)) && return 0

  for side in "${failed[@]}"; do
    printf '%s\n' \
      "$(side_name "$side")에 문제가 있습니다. '$(compose_hint "$side" logs --tail 50)' 로 까닭을 보고(${side}/README.md 4절) 고친 뒤 'bash manage.sh up' 을 다시 치십시오."
  done
  return 1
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
    *)
      usage_error "모르는 하위 명령입니다: $1"
      ;;
  esac
}

main "$@"
