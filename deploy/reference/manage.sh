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
# 상태 보기가 컨테이너마다 읽는 칸이다. inspect 의 출력에는 환경 변수의 값이 들어 있어, 이 칸만
# 골라 받고 받은 것도 그대로 화면에 내지 않는다.
readonly STATE_FORMAT='{{index .Config.Labels "com.docker.compose.service"}}|{{index .Config.Labels "com.docker.compose.oneoff"}}|{{.State.Status}}|{{.State.ExitCode}}|{{.HostConfig.RestartPolicy.Name}}|{{with .State.Health}}{{.Status}}{{end}}'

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
    "  down   Agent OS와 문서 검색 서버를 차례로 내립니다. 데이터는 남습니다" \
    "  status 두 묶음의 컨테이너와 판, 둘을 잇는 네트워크를 보입니다" \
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

# 폴더 $1 의 .env 에서 COMPOSE_FILE 줄만 지금 폴더의 모습에 맞춘다. 맞으면 쓰지 않는다.
sync_compose_file() {
  local env=$HERE/$1/.env wanted line matches=0
  local lines=() out=()
  wanted="COMPOSE_FILE=$(compose_file_value "$1")"
  # 링크면 가리키는 파일을 고친다. 이름을 바꿔 끼우면 링크가 보통 파일이 되기 때문이다.
  if [[ -L $env ]]; then env=$(readlink -f -- "$env") || return 1; fi
  compose_file_line_is "$env" "$wanted" && return 0
  mapfile -t lines <"$env" || return 1
  for line in "${lines[@]}"; do
    if [[ $line =~ $COMPOSE_FILE_LINE ]]; then
      matches=$((matches + 1))
      ((matches > 1)) || out+=("$wanted")
    else
      out+=("$line")
    fi
  done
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
  case ${1-} in
    "" | help)
      (($# <= 1)) || usage_error "help 는 인자를 받지 않습니다."
      usage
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
