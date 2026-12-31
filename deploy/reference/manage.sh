#!/usr/bin/env bash
# 통합 배포의 관리 명령이다. 자기 옆의 두 묶음 폴더(agent-os/, rag-engine/)를 함께 다룬다.
# 서버의 bash 와 docker 를 쓴다. 자기 자리 찾기와 파일의 사본, 이름 바꾸기, 지우기, 링크 풀기에만
# coreutils(dirname, cp, mv, rm, readlink)를 부른다.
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

# 바꿔 끼우기 전의 새 파일. 도중에 끊기면 비밀 값이 든 사본이 남지 않게 지운다.
PENDING=""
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
    "  up     문서 검색 서버와 Agent OS를 차례로 띄우고 둘을 잇습니다" \
    "  help   이 글을 보입니다"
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
    "위의 Docker 글을 보고 고친 뒤 'bash manage.sh up' 을 다시 치십시오."
}

# 폴더 $1 의 COMPOSE_FILE 값. 그 폴더에서 -f 없이 친 docker compose 가 함께 읽을 파일이다.
# 이 값을 셈하는 자리는 여기 하나다.
compose_file_value() {
  local value=compose.yaml
  [[ ! -f $HERE/$1/compose.override.yaml ]] || value+=:compose.override.yaml
  printf '%s' "${value}:../join/$1.yaml"
}

# 폴더 $1 의 .env 에서 COMPOSE_FILE 줄만 지금 폴더의 모습에 맞춘다. 맞으면 쓰지 않는다.
sync_compose_file() {
  local env=$HERE/$1/.env wanted line current="" matches=0
  local lines=() out=()
  wanted="COMPOSE_FILE=$(compose_file_value "$1")"
  # 링크면 가리키는 파일을 고친다. 이름을 바꿔 끼우면 링크가 보통 파일이 되기 때문이다.
  if [[ -L $env ]]; then env=$(readlink -f -- "$env") || return 1; fi
  mapfile -t lines <"$env" || return 1
  for line in "${lines[@]}"; do
    if [[ $line =~ $COMPOSE_FILE_LINE ]]; then
      current=$line
      matches=$((matches + 1))
      ((matches > 1)) || out+=("$wanted")
    else
      out+=("$line")
    fi
  done
  [[ $matches -eq 1 && $current == "$wanted" ]] && return 0
  ((matches > 0)) || out+=("$wanted")

  # 권한과 주인을 원본대로 둔 사본을 만든 뒤 내용만 새로 쓰고, 이름을 바꿔 끼운다.
  PENDING=$env.manage-new
  if cp -p -- "$env" "$PENDING" && printf '%s\n' "${out[@]}" >"$PENDING" && mv -f -- "$PENDING" "$env"; then
    PENDING=""
    return 0
  fi
  rm -f -- "$PENDING" 2>/dev/null || true
  PENDING=""
  return 1
}

# 폴더 $1 에서 docker compose 를 부른다. 읽을 구성 파일은 그 폴더의 .env 가 정한다.
compose_in() {
  local side=$1
  shift
  (cd -- "$HERE/$side" && docker compose "$@")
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

main() {
  case ${1-} in
    "" | help)
      (($# <= 1)) || usage_error "help 는 인자를 받지 않습니다."
      usage
      ;;
    up)
      (($# == 1)) || usage_error "up 은 인자를 받지 않습니다."
      cmd_up
      ;;
    *)
      usage_error "모르는 하위 명령입니다: $1"
      ;;
  esac
}

main "$@"
