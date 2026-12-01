#!/usr/bin/env bash
# pg_tools_and_major/probe.sh
#
# 무엇을 재는가
#   기능 ops-backup-upgrade(데이터의 백업, 복원, 판 올림)의 설계가 전제로 삼는 사실 넷과 덤 하나.
#   A. 주 판 올림: compose 가 고정한 PostgreSQL 18 에서 pg_dump -Fc 로 만든 덤프를 postgres:19 의
#      pg_restore 가 복원하는지(줄 수, 내용, 표의 모양, 시퀀스의 다음 값). 반대 방향 둘: 19 의
#      pg_dump 가 18 서버를 덤프하는지, 18 의 pg_dump 가 19 서버에 무엇을 내는지.
#   B. 덤프 도구를 서버 이미지에 넣기: 런타임 이미지의 바탕 위에 PostgreSQL 18 의 pg_dump 와
#      pg_restore 를 넣는 방법 둘((가) PostgreSQL 공식 apt 저장소의 postgresql-client-18, (나)
#      postgres:18 이미지에서 COPY --from)을 지어, 읽기 전용 루트·uid 10001·권한 모두 빼기 아래에서
#      TCP 와 비밀번호로 덤프를 볼륨에 쓰고 다른 데이터베이스에 복원하는지. 홈 폴더가 없을 때.
#   C. 복원 전에 비우기: 덤프에 없는 표가 있는 데이터베이스에 pg_restore --clean --if-exists
#      --single-transaction 을 돌리면 그 표가 남는지, DROP SCHEMA public CASCADE 뒤에 복원하면 덤프와
#      같아지는지, 그 뒤 스키마의 소유와 권한, POSTGRES_USER 가 만드는 계정의 권한.
#   D. 새 볼륨의 소유: 이미지에 /data/backups 를 10001 소유로 만들어 두면 새 이름 있는 볼륨이 처음
#      붙을 때 10001 소유가 되는지. 다른 볼륨은 이미 있고 이 볼륨만 새로 생기는 올림(compose).
#      대조군은 폴더가 없는 이미지, 폴더가 root 소유인 이미지, root 가 먼저 파일을 쓴 볼륨.
#   E. (덤) 18 이 쓰던 볼륨에 19 이미지를 그대로 붙이면 무엇이 뜨는지.
#
# 어떻게 읽는가
#   단계마다 재려는 상황이 실제로 났다는 표지(서버와 도구의 판, 읽기 전용 루트와 권한 빼기가 걸려
#   있었다, 틀린 비밀번호가 거절됐다, 복원 전의 표가 덤프와 달랐다, 덤프에 없는 표가 있었다 등)를
#   보고 "[측정]"이나 "[측정 아님]"을 찍는다. 결과(종료 코드, 오류 줄, 소유, 크기)는 본 대로 찍을 뿐
#   기대와 맞추지 않는다. "[측정 아님]"이 하나라도 있거나 끝에 이 프로브의 자원이 남으면 종료 코드가 1이다.
#
# 다시 돌 때 필요한 것
#   Docker 데몬(BuildKit), Compose, Git Bash 나 리눅스의 bash. 이 PC에 이미 있어야 하는 이미지 셋:
#   compose 가 고정한 digest 의 postgres 18, postgres:19, serve.Dockerfile 의 PYTHON_IMAGE(바탕).
#   없으면 받지 않고 멈춘다(모든 docker run 에 --pull never). 다른 이미지로 재려면 환경 변수
#   OBU_PG18_IMAGE, OBU_PG19_IMAGE, OBU_BASE_IMAGE. B 의 (가)는 짓는 동안 postgresql.org 와
#   apt.postgresql.org, deb.debian.org 에 닿는 네트워크가 필요하다. 호스트 포트를 발행하지 않는다.
#   만드는 자원(컨테이너, 볼륨, 네트워크, 지은 이미지)의 이름은 모두 obu-probe-pm- 으로 시작하고,
#   시작할 때와 끝날 때 이 스크립트가 쓰는 그 이름들만 지운다. BuildKit 의 빌드 캐시는 지우지 않는다.
#   이름이 실행마다 같아, 같은 Docker 에서 이 프로브를 겹쳐 돌리면 뒤에 뜬 실행이 앞 실행의 자원을 지운다.
#   한 번에 하나만 돌린다.
#   덤프와 로그는 mktemp -d 의 임시 폴더에 두었다가 지운다. Dockerfile 과 compose 파일은 표준
#   입력으로 넘겨 호스트 경로를 docker 에 주지 않는다.
#
# 쓰는 법: bash .scratch/ops-backup-upgrade/probes/pg_tools_and_major/probe.sh

export MSYS_NO_PATHCONV=1
set -u

HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../../../.." && pwd)"
COMPOSE="$REPO/deploy/standalone/compose.yaml"
SERVE_DOCKERFILE="$REPO/deploy/images/serve.Dockerfile"

P=obu-probe-pm
NET=$P-net
PG18C=$P-pg18
PG19C=$P-pg19
PGCC=$P-pgc
PGEC=$P-pge
RUNNER=$P-run
V_DB18=$P-db18
V_DB19=$P-db19
V_DBC=$P-dbc
V_BK_APT=$P-bk-apt
V_BK_COPY=$P-bk-copy
V_D1=$P-d1
V_D3=$P-d3
V_D4=$P-d4
V_D5=$P-d5
D_PROJECT=$P-d
D_CONTAINER=$D_PROJECT-serve-1
IMG_BASE=$P-base:1
IMG_NODIR=$P-nodir:1
IMG_ROOTDIR=$P-rootdir:1
IMG_APT=$P-apt:1
IMG_COPY=$P-copy:1
ALL_CONTAINERS="$PG18C $PG19C $PGCC $PGEC $RUNNER $D_CONTAINER"
ALL_VOLUMES="$V_DB18 $V_DB19 $V_DBC $V_BK_APT $V_BK_COPY $V_D1 $V_D3 $V_D4 $V_D5 ${D_PROJECT}_traces ${D_PROJECT}_backups"
ALL_NETWORKS="$NET ${D_PROJECT}_default"
ALL_IMAGES="$IMG_APT $IMG_COPY $IMG_NODIR $IMG_ROOTDIR $IMG_BASE"

PG_MAJOR=18
PG_BIN=/usr/lib/postgresql/$PG_MAJOR/bin
KO='한글 문자열 가나다'
BYTEA_HEX='00ff10804e554c00'
# 씨앗 데이터가 정해져 있어 원본 시퀀스의 다음 값도 정해져 있다(처음 값은 차례로 100, 1, 1, 1000, 500).
EXPECT_NEXT='next|obu_accounts_id_seq|300
next|obu_events_id_seq|301
next|obu_log_seq_seq|2001
next|obu_ticket_seq|1021
next|obu_untouched_seq|500'
TABLES="items log events accounts"
HARD_FLAGS="--read-only --user 10001:10001 --cap-drop ALL --security-opt no-new-privileges:true"

TMP=""
MEASURED=0
UNMEASURED=0
BUILD_SECONDS=0
C_PRE=""
C_BASE_RC=1
C_MUT_RC=1
C_EXTRA_RC=1

say() { printf '%s\n' "$*"; }
step() { printf '\n== %s ==\n' "$*"; }
out() { printf '  %s\n' "$*"; }
measured() {
  MEASURED=$((MEASURED + 1))
  printf '  [측정] %s\n' "$*"
}
unmeasured() {
  UNMEASURED=$((UNMEASURED + 1))
  printf '  [측정 아님] %s\n' "$*"
}
# show <파일> <줄 수>: 파일의 앞 몇 줄을 들여 찍는다.
show() {
  if [ -s "$1" ]; then sed -n "1,${2}p" "$1" | sed 's/^/    | /'; fi
}
# val <파일> <키>: "키=값" 줄의 값.
val() { grep -m 1 "^$2=" "$1" | cut -d= -f2-; }
# lines <파일>: 비지 않은 줄 수.
lines() { grep -c . "$1"; }
mb() { awk -v b="$1" 'BEGIN { printf "%.1f", b / 1048576 }'; }
# tool_diag <도구 이름> <표준 오류 파일>: 그 도구가 스스로 찍은 진단 줄("pg_dump: …")이 있으면 0. docker 가 명령을
# 띄우지 못한 실패(컨테이너가 없다, 실행 파일이 없다)는 이 줄을 남기지 않는다. 그래서 0 이 아닌 종료 코드만으로는
# 도구가 돌았다고 세지 않고 이 줄을 함께 본다. 공유 라이브러리를 읽지 못해 도구가 시작하지 못하면 동적 링커가 도구의
# 이름을 머리에 달아 "pg_dump: error while loading shared libraries: …"를 찍는다. 그 줄이 있는 파일은 세지 않는다.
tool_diag() { grep -q "^$1: " "$2" && ! grep -q "^$1: error while loading shared libraries: " "$2"; }
# reached_server <도구 이름> <표준 오류 파일>: 진단 줄이 있고 그 가운데 서버에 붙기 전에 난 실패의 줄이 없으면 0(TCP 로
# 붙는 갈래). 붙기 전의 실패(서버 이름을 찾지 못했다, 연결이 거부됐다, 비밀번호가 틀렸다)를 붙은 뒤의 실패와 가른다.
# 붙기 전의 실패로 아는 줄 머리는 둘이다("connection to server", "could not translate host name"). 실패의 까닭이
# 무엇인지는 묻지 않는다.
reached_server() { tool_diag "$1" "$2" && ! grep -Eq "^$1: error: (connection to server|could not translate host name)" "$2"; }

remove_resources() {
  local x
  for x in $ALL_CONTAINERS; do docker rm -f -v "$x" >/dev/null 2>&1; done
  for x in $ALL_VOLUMES; do docker volume rm -f "$x" >/dev/null 2>&1; done
  for x in $ALL_NETWORKS; do docker network rm "$x" >/dev/null 2>&1; done
  for x in $ALL_IMAGES; do docker image rm -f "$x" >/dev/null 2>&1; done
}
cleanup() {
  remove_resources
  if [ -n "$TMP" ] && [ -f "$TMP/.obu-probe-tmp" ]; then rm -rf "$TMP"; fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM

randhex() { head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n'; }

# qf <컨테이너> <데이터베이스> <SQL 파일>: 값만 받는다(유닉스 소켓, 비밀번호 없음). 첫 오류에서 멈춘다.
qf() {
  docker exec -i "$1" psql -U agent_os -d "$2" -X -At -q -v ON_ERROR_STOP=1 -f - <"$3"
}
# qfl: qf 와 같되 오류가 나도 다음 문장을 잇는다(없는 표가 있을 수 있는 상태를 읽을 때).
qfl() {
  docker exec -i "$1" psql -U agent_os -d "$2" -X -At -q -f - <"$3"
}
# q <컨테이너> <데이터베이스> <SQL>
q() {
  printf '%s\n' "$3" >"$TMP/q.sql"
  qf "$1" "$2" "$TMP/q.sql"
}
digest() { qfl "$1" "$2" "$TMP/digest.sql" 2>/dev/null; }

# start_pg <컨테이너> <볼륨> <비밀번호> <이미지>: compose 의 postgres 서비스와 같은 설정. 포트는 발행하지 않는다.
start_pg() {
  docker volume create "$2" >/dev/null
  POSTGRES_PASSWORD="$3" docker run -d --pull never --name "$1" --network "$NET" \
    --user 999:999 --init --read-only --cap-drop ALL --security-opt no-new-privileges:true \
    --tmpfs /var/run/postgresql \
    -e POSTGRES_USER=agent_os -e POSTGRES_DB=agent_os -e POSTGRES_PASSWORD \
    -v "$2":/var/lib/postgresql "$4" >/dev/null
}

# wait_ready <컨테이너>: compose 의 healthcheck 와 같은 물음(TCP 127.0.0.1). 0 준비, 1 시간 초과, 2 컨테이너가 죽음.
wait_ready() {
  local i=0 st
  while [ $i -lt 60 ]; do
    if docker exec "$1" pg_isready -h 127.0.0.1 -U agent_os -d agent_os >/dev/null 2>&1; then return 0; fi
    st="$(docker inspect --format '{{.State.Status}}' "$1" 2>/dev/null | tr -d '\r')"
    if [ "$st" != "running" ]; then return 2; fi
    sleep 2
    i=$((i + 1))
  done
  return 1
}

# up_pg <컨테이너> <볼륨> <비밀번호> <이미지>: 띄우고 기다린다. 준비되지 않으면 로그를 찍는다.
up_pg() {
  local rc
  start_pg "$1" "$2" "$3" "$4"
  wait_ready "$1"
  rc=$?
  out "$1 준비: 종료 코드 $rc (0 준비됨, 1 시간 초과, 2 컨테이너가 죽음)"
  if [ $rc -ne 0 ]; then
    docker logs "$1" >"$TMP/pg.log" 2>&1
    show "$TMP/pg.log" 25
  fi
  return $rc
}

# check_hardening <컨테이너>: PostgreSQL 컨테이너에 읽기 전용 루트와 권한 빼기가 실제로 걸려 있다는 표지. 모두 있으면 0.
check_hardening() {
  local insp ok=0
  insp="$(docker inspect --format 'user={{.Config.User}} read_only={{.HostConfig.ReadonlyRootfs}} cap_drop={{json .HostConfig.CapDrop}} security_opt={{json .HostConfig.SecurityOpt}} tmpfs={{json .HostConfig.Tmpfs}} init={{.HostConfig.Init}} ports={{json .HostConfig.PortBindings}}' "$1" | tr -d '\r')"
  out "$1 설정: $insp"
  docker exec "$1" touch /obu-probe-rootfs-check >"$TMP/ro.out" 2>"$TMP/ro.err"
  docker exec "$1" sh -c 'echo "uid=$(id -u) gid=$(id -g)"; grep -E "^(CapPrm|CapEff|CapBnd|NoNewPrivs):" /proc/self/status' >"$TMP/caps.out" 2>&1
  out "$1 루트(/)에 파일 쓰기: $(tail -n 1 "$TMP/ro.err"). 안의 프로세스: $(tr '\t\n' '  ' <"$TMP/caps.out")"
  case "$insp" in
    *'user=999:999 read_only=true cap_drop=["ALL"]'*) ;;
    *) ok=1 ;;
  esac
  grep -q 'Read-only file system' "$TMP/ro.err" || ok=1
  grep -q '^uid=999 gid=999' "$TMP/caps.out" || ok=1
  grep -Eq '^CapBnd:[[:space:]]*0000000000000000' "$TMP/caps.out" || ok=1
  grep -Eq '^NoNewPrivs:[[:space:]]*1' "$TMP/caps.out" || ok=1
  return $ok
}

# client <이미지> <비밀번호> <표준 출력 파일> <표준 오류 파일> <명령...>: 같은 네트워크의 한 번 도는 컨테이너(TCP 로 붙는 쪽).
client() {
  local image="$1" pw="$2" o="$3" e="$4"
  shift 4
  PGPASSWORD="$pw" docker run --rm -i --pull never --name "$RUNNER" --network "$NET" \
    -e PGPASSWORD -e PGCONNECT_TIMEOUT=15 "$image" "$@" >"$o" 2>"$e"
}

# cmp_tables <이름표> <견줄 다이제스트>: 표 넷의 줄 수와 내용이 원본(SRC_DIGEST)과 같은지 한 줄씩. 모두 같으면 0.
cmp_tables() {
  local t s d all=0
  for t in $TABLES; do
    s="$(printf '%s\n' "$SRC_DIGEST" | grep "^$t=")"
    d="$(printf '%s\n' "$2" | grep "^$t=")"
    if [ -n "$d" ] && [ "$d" = "$s" ]; then
      out "$1 obu_$t: 원본과 같다 (${d#*=})"
    else
      out "$1 obu_$t: 원본과 다르다 (원본 ${s#*=}, 여기 ${d#*=})"
      all=1
    fi
  done
  return $all
}

# table_states <복원 전 다이제스트> <복원 뒤 다이제스트>: 표마다 덤프와 같은지, 복원 전 그대로인지.
table_states() {
  local t s p d c
  for t in $TABLES; do
    s="$(printf '%s\n' "$SRC_DIGEST" | grep "^$t=")"
    p="$(printf '%s\n' "$1" | grep "^$t=")"
    d="$(printf '%s\n' "$2" | grep "^$t=")"
    c="${d#*=}"
    c="${c%%:*}"
    if [ -z "$d" ]; then
      out "복원 뒤 obu_$t: 읽지 못했다(표가 없다)"
    elif [ "$d" = "$s" ]; then
      out "복원 뒤 obu_$t: 덤프와 같다(${c}줄)"
    elif [ "$d" = "$p" ]; then
      out "복원 뒤 obu_$t: 복원 전 상태 그대로다(${c}줄)"
    else
      out "복원 뒤 obu_$t: 덤프와도 복원 전과도 다르다(${c}줄)"
    fi
  done
}

# schema_read <schema.sql 의 출력>: 표·칸·제약·색인·시퀀스의 줄을 실제로 읽었다는 표지. 씨앗이 만든 표 넷(칸은
# 4+5+6+4 로 열아홉), 색인 여덟, 시퀀스 다섯, 제약 일곱 이상이 있고 그 밖의 줄(오류 문구)이 없으면 0. 이 표지 없이
# 두 출력을 견주면 같은 오류 문구끼리 "같다"가 나온다(첫 실행에서 그랬다).
schema_read() {
  [ "$(grep -c '^rel|obu_[a-z]*|r$' "$1")" = "4" ] && [ "$(grep -c '^col|' "$1")" = "19" ] \
    && [ "$(grep -c '^idx|' "$1")" = "8" ] && [ "$(grep -c '^seq|' "$1")" = "5" ] \
    && [ "$(grep -c '^con|' "$1")" -ge 7 ] && [ "$(grep -vcE '^(rel|col|con|idx|seq)\|' "$1")" = "0" ]
}

# schema_clean <schema.sql 의 출력>: 줄이 있고 오류 문구가 섞이지 않았으면 0(무엇이 들었는지는 묻지 않는다).
schema_clean() {
  [ -s "$1" ] && [ "$(grep -vcE '^(rel|col|con|idx|seq)\|' "$1")" = "0" ]
}

# pre_differs <복원 전 다이제스트>: 표 넷이 모두 읽혔고 모두 덤프와 다르면 0.
pre_differs() {
  local t s p
  for t in $TABLES; do
    s="$(printf '%s\n' "$SRC_DIGEST" | grep "^$t=")"
    p="$(printf '%s\n' "$1" | grep "^$t=")"
    if [ -z "$p" ] || [ "$p" = "$s" ]; then return 1; fi
  done
  return 0
}

# build <태그> <Dockerfile> <로그> [docker build 옵션...]: Dockerfile 을 표준 입력으로 넘긴다(빌드 컨텍스트 없음).
build() {
  local tag="$1" file="$2" log="$3" t0=$SECONDS rc
  shift 3
  docker build --no-cache --progress=plain -t "$tag" "$@" - <"$file" >"$log" 2>&1
  rc=$?
  BUILD_SECONDS=$((SECONDS - t0))
  return $rc
}

img_size() { docker image inspect --format '{{.Size}}' "$1" 2>/dev/null | tr -d '\r'; }
img_du() { docker run --rm --pull never --name "$RUNNER" --user 0 "$1" du -sxb / 2>/dev/null | cut -f 1 | tr -d '\r'; }

# tool_run <결과 파일 접두> <이미지> <안쪽 스크립트> [docker run 옵션...]: 읽기 전용 루트·uid 10001·권한 모두 빼기로
# 한 번 돈다. 안쪽 스크립트는 표준 입력으로 넘기고, 그 머리가 같은 컨테이너 안에서 표지(uid, 쓰기 거부, 권한)를 찍는다.
tool_run() {
  local prefix="$1" image="$2" script="$3"
  shift 3
  # shellcheck disable=SC2086
  PGPASSWORD="$PW18" docker run --rm -i --pull never --name "$RUNNER" --network "$NET" \
    $HARD_FLAGS -e PGPASSWORD -e PGCONNECT_TIMEOUT=15 "$@" "$image" sh -s <"$script" >"$prefix.out" 2>"$prefix.err"
}

# hard_marks <결과 파일> <uid>: 그 컨테이너가 그 uid 로, 읽기 전용 루트와 빈 권한 집합으로 돌았다는 표지. 모두 있으면 0.
hard_marks() {
  grep -q "^uid=$2 gid=$2\$" "$1" \
    && grep -q '^root_touch=rc 1 .*Read-only file system' "$1" \
    && grep -q '^tmp_touch=rc 1 .*Read-only file system' "$1" \
    && grep -Eq '^caps=.*CapEff: *0000000000000000' "$1" \
    && grep -Eq '^caps=.*CapBnd: *0000000000000000' "$1" \
    && grep -Eq '^caps=.*NoNewPrivs: *1' "$1"
}

# dump_ran <dump.sh 의 출력>: 그 회차의 pg_dump 가 0 으로 끝나 덤프를 냈거나(첫 5바이트 PGDMP) 스스로 진단을 찍었으면 0.
# "pg_dump_rc=" 줄은 셸이 pg_dump 를 찾지 못해도(127) 찍히므로, 그 줄이 있다는 것만으로는 도구가 돌았다고 세지 않는다.
# 동적 링커가 찍는 줄("pg_dump: error while loading shared libraries: …", 127)은 도구가 시작하지 못한 것이라 진단으로
# 세지 않는다(tool_diag 와 같다).
dump_ran() {
  { grep -q '^pg_dump_rc=0$' "$1" && grep -q '^magic=PGDMP$' "$1"; } \
    || { grep -q '^pg_dump_msg: pg_dump: ' "$1" \
      && ! grep -q '^pg_dump_msg: pg_dump: error while loading shared libraries: ' "$1"; }
}
# restore_ran <restore.sh 의 출력>: 그 회차의 pg_restore 가 0 으로 끝났거나 스스로 진단을 찍었으면 0. 동적 링커가 찍는 줄은
# dump_ran 과 같이 세지 않는다.
restore_ran() {
  grep -q '^pg_restore_rc=0$' "$1" \
    || { grep -q '^pg_restore_msg: pg_restore: ' "$1" \
      && ! grep -q '^pg_restore_msg: pg_restore: error while loading shared libraries: ' "$1"; }
}

# b_method <이름표> <이미지> <볼륨> <복원할 데이터베이스>: B 의 방법 하나를 굳힌 컨테이너로 돌린다.
b_method() {
  local tag="$1" image="$2" vol="$3" db="$4" rc pre post
  step "B-$tag-2. 읽기 전용 루트·uid 10001·권한 모두 빼기로 띄워 TCP 와 PGPASSWORD 로 pg_dump -Fc 를 볼륨에 쓰기"
  docker volume create "$vol" >/dev/null
  tool_run "$TMP/b.$tag.dump" "$image" "$TMP/dump.sh" -v "$vol":/data/backups -e OBU_HOST="$PG18C" -e OBU_DB=agent_os
  rc=$?
  out "docker run 종료 코드: $rc. 컨테이너 안에서 찍은 줄:"
  show "$TMP/b.$tag.dump.out" 30
  show "$TMP/b.$tag.dump.err" 6
  if hard_marks "$TMP/b.$tag.dump.out" 10001 \
    && grep -q '^wrong_password=rc 1 .*password authentication failed for user "agent_os"' "$TMP/b.$tag.dump.out" \
    && dump_ran "$TMP/b.$tag.dump.out" \
    && [ "$SEED_OK" = yes ]; then
    measured "B-$tag-2: uid 10001·읽기 전용 루트·빈 권한 집합의 컨테이너에서 pg_dump 가 돌았고, 같은 길에서 틀린 비밀번호는 거절됐다"
  else
    unmeasured "B-$tag-2: 굳힌 컨테이너의 표지나 틀린 비밀번호의 거절이나 pg_dump 가 돌았다는 표지(덤프나 진단 줄)가 없다"
  fi

  step "B-$tag-3. 같은 조건의 새 컨테이너에서 볼륨의 덤프를 다른 데이터베이스($db)에 pg_restore"
  docker exec "$PG18C" createdb -U agent_os "$db" >"$TMP/b.createdb.out" 2>&1
  pre="$(q "$PG18C" "$db" "select count(*) from pg_class where relnamespace = 'public'::regnamespace" 2>/dev/null)"
  out "복원 전 $db 의 public 스키마에 든 것: $pre 개"
  tool_run "$TMP/b.$tag.restore" "$image" "$TMP/restore.sh" -v "$vol":/data/backups -e OBU_HOST="$PG18C" -e OBU_RESTORE_DB="$db"
  rc=$?
  out "docker run 종료 코드: $rc. 컨테이너 안에서 찍은 줄:"
  show "$TMP/b.$tag.restore.out" 30
  show "$TMP/b.$tag.restore.err" 6
  post="$(digest "$PG18C" "$db")"
  cmp_tables "복원한 $db 의" "$post"
  if hard_marks "$TMP/b.$tag.restore.out" 10001 && [ "$pre" = "0" ] \
    && grep -q '^file=10001:10001 ' "$TMP/b.$tag.restore.out" \
    && restore_ran "$TMP/b.$tag.restore.out"; then
    measured "B-$tag-3: 앞 컨테이너가 볼륨에 쓴 덤프를 새 컨테이너가 읽어 빈 데이터베이스에 pg_restore 를 돌렸다"
  else
    unmeasured "B-$tag-3: 굳힌 컨테이너의 표지나 볼륨의 덤프나 빈 데이터베이스나 pg_restore 가 돌았다는 표지가 없다"
  fi

  step "B-$tag-4. 홈 폴더가 없을 때"
  out "(위 B-$tag-2 가 첫 갈래다: passwd 의 홈 $(val "$TMP/b.$tag.dump.out" passwd_entry | cut -d: -f6) 은 있으나 쓰지 못한다 — $(val "$TMP/b.$tag.dump.out" home_touch). 그때 pg_dump 의 알림 줄 $(val "$TMP/b.$tag.dump.out" pg_dump_msg_lines)개)"
  tool_run "$TMP/b.$tag.nohome" "$image" "$TMP/dump.sh" -v "$vol":/data/backups -e OBU_HOST="$PG18C" -e OBU_DB=agent_os \
    -e HOME=/nonexistent/obu-probe-home -e OBU_OUT=/data/backups/db-nohome.dump
  out "HOME 을 없는 경로로 준 갈래(docker run 종료 코드 $?):"
  grep -E '^(home_env|home_touch|pg_dump_rc|pg_dump_msg_lines|pg_dump_msg: |file|magic)' "$TMP/b.$tag.nohome.out" >"$TMP/b.pick"
  show "$TMP/b.pick" 14
  show "$TMP/b.$tag.nohome.err" 6
  tool_run "$TMP/b.$tag.nopasswd" "$image" "$TMP/dump.sh" -e OBU_HOST="$PG18C" -e OBU_DB=agent_os \
    --user 23456:23456 --tmpfs /obu-scratch:uid=23456,gid=23456,mode=0700 -e OBU_OUT=/obu-scratch/db.dump
  out "passwd 에 없는 uid 23456 으로 띄운 갈래(쓸 곳은 tmpfs /obu-scratch 하나, docker run 종료 코드 $?):"
  grep -E '^(uid|user_name|passwd_entry|home_env|home_touch|pg_dump_rc|pg_dump_msg_lines|pg_dump_msg: |file|magic)' "$TMP/b.$tag.nopasswd.out" >"$TMP/b.pick"
  show "$TMP/b.pick" 16
  show "$TMP/b.$tag.nopasswd.err" 6
  if hard_marks "$TMP/b.$tag.nohome.out" 10001 && grep -q '^home_env=/nonexistent/obu-probe-home$' "$TMP/b.$tag.nohome.out" \
    && grep -q '^home_touch=rc 1 .*No such file or directory' "$TMP/b.$tag.nohome.out" \
    && dump_ran "$TMP/b.$tag.nohome.out" \
    && hard_marks "$TMP/b.$tag.nopasswd.out" 23456 && grep -q '^passwd_entry=none$' "$TMP/b.$tag.nopasswd.out" \
    && dump_ran "$TMP/b.$tag.nopasswd.out"; then
    measured "B-$tag-4: 홈이 없는 경로인 갈래와 passwd 에 없는 uid 인 갈래에서 pg_dump 가 돌았다"
  else
    unmeasured "B-$tag-4: 두 갈래 가운데 홈이 없다는 표지나 pg_dump 가 돌았다는 표지(덤프나 진단 줄)가 없는 것이 있다"
  fi
}

# c_prepare <데이터베이스> <plain|fk|both>: 덤프로 표를 먼저 만들고, 줄을 바꾸고, 덤프에 없는 표를 더한다.
c_prepare() {
  local db="$1" kind="$2"
  docker exec -i "$PGCC" pg_restore -U agent_os -d "$db" <"$TMP/db18.dump" >"$TMP/c.base.out" 2>"$TMP/c.base.err"
  C_BASE_RC=$?
  qf "$PGCC" "$db" "$TMP/mutate.sql" >"$TMP/c.mut.out" 2>"$TMP/c.mut.err"
  C_MUT_RC=$?
  C_EXTRA_RC=0
  case "$kind" in
    plain | both) qf "$PGCC" "$db" "$TMP/extra_plain.sql" >"$TMP/c.extra.out" 2>"$TMP/c.extra.err" || C_EXTRA_RC=1 ;;
  esac
  case "$kind" in
    fk | both) qf "$PGCC" "$db" "$TMP/extra_fk.sql" >"$TMP/c.extra.out" 2>>"$TMP/c.extra.err" || C_EXTRA_RC=1 ;;
  esac
  C_PRE="$(digest "$PGCC" "$db")"
  qfl "$PGCC" "$db" "$TMP/extra_state.sql" >"$TMP/c.pre.extra" 2>/dev/null
  out "복원 전: 덤프로 표를 먼저 만들고(종료 코드 $C_BASE_RC) 줄을 바꾸고 더한 뒤(종료 코드 $C_MUT_RC) 덤프에 없는 표를 더했다(종료 코드 $C_EXTRA_RC): $(tr '\n' ' ' <"$TMP/c.pre.extra")"
}

# c_case <번호> <이름표> <plain|fk> [pg_restore 옵션...]
c_case() {
  local n="$1" label="$2" kind="$3" db="obu_c1_$1" rc post errs
  shift 3
  step "C1-$n. $label"
  docker exec "$PGCC" createdb -U agent_os "$db" >"$TMP/c.create.out" 2>&1
  c_prepare "$db" "$kind"
  docker exec -i "$PGCC" pg_restore -U agent_os -d "$db" "$@" <"$TMP/db18.dump" >"$TMP/c.out" 2>"$TMP/c.err"
  rc=$?
  post="$(digest "$PGCC" "$db")"
  qfl "$PGCC" "$db" "$TMP/extra_state.sql" >"$TMP/c.post.extra" 2>/dev/null
  errs="$(grep -c 'pg_restore: error:' "$TMP/c.err")"
  out "pg_restore $* 종료 코드: $rc, 오류 줄(pg_restore: error:) $errs 개. 오류 줄과 그 까닭(열까지):"
  grep -E 'pg_restore: error:|DETAIL:|HINT:' "$TMP/c.err" >"$TMP/c.errlines"
  show "$TMP/c.errlines" 10
  out "표준 오류의 마지막 줄(빈 줄은 건너뛴다): $(grep -v '^[[:space:]]*$' "$TMP/c.err" | tail -n 1)"
  table_states "$C_PRE" "$post"
  out "복원 뒤 덤프에 없는 표: $(tr '\n' ' ' <"$TMP/c.post.extra")"
  if [ $C_BASE_RC -eq 0 ] && [ $C_MUT_RC -eq 0 ] && [ $C_EXTRA_RC -eq 0 ] && pre_differs "$C_PRE" \
    && grep -q "^extra_$kind=있다" "$TMP/c.pre.extra" \
    && { [ $rc -eq 0 ] || tool_diag pg_restore "$TMP/c.err"; }; then
    measured "C1-$n: 복원 전에 표 넷이 모두 덤프와 달랐고 덤프에 없는 표(obu_extra_$kind)가 있었다"
  else
    unmeasured "C1-$n: 복원 전 상태를 만들지 못했거나 pg_restore 가 돌았다는 표지(0 으로 끝남, 또는 진단 줄)가 없다"
    show "$TMP/c.base.err" 5
    show "$TMP/c.mut.err" 5
    show "$TMP/c.extra.err" 5
  fi
}

# d_check <결과 파일> <이미지> <볼륨> [붙일 경로]: 굳힌 컨테이너에 볼륨을 붙여 소유와 쓰기를 본다.
d_check() {
  # shellcheck disable=SC2086
  docker run --rm -i --pull never --name "$RUNNER" $HARD_FLAGS -v "$3":"${4:-/data/backups}" "$2" sh -s <"$TMP/d_check.sh" >"$1" 2>"$1.err"
}
d_marks() {
  grep -q '^uid=10001 gid=10001$' "$1" && grep -q '^root_touch=rc 1 .*Read-only file system' "$1" && grep -q '^write=rc ' "$1"
}
# image_dir <이미지> <경로>: 볼륨 없이 본 이미지의 폴더.
image_dir() {
  docker run --rm --pull never --name "$RUNNER" "$1" sh -c 'stat -c "%u:%g %a" "$0" 2>&1' "$2" 2>&1 | tr -d '\r'
}

# ---------------------------------------------------------------------------------------------
step "0. 준비"
docker version --format '{{.Server.Version}}' >/dev/null 2>&1
if [ $? -ne 0 ]; then
  say "Docker 데몬에 닿지 못했다. 재지 않고 멈춘다."
  exit 2
fi
if [ ! -f "$COMPOSE" ] || [ ! -f "$SERVE_DOCKERFILE" ]; then
  say "compose 파일이나 serve.Dockerfile 이 없다: $COMPOSE, $SERVE_DOCKERFILE"
  exit 2
fi
PIN="$(grep -o 'postgres@sha256:[0-9a-f]\{64\}' "$COMPOSE" | sort -u)"
PIN_COUNT="$(printf '%s\n' "$PIN" | grep -c 'sha256')"
if [ "$PIN_COUNT" != "1" ]; then
  say "compose 파일이 고정한 postgres digest 가 하나가 아니다($PIN_COUNT 개)."
  exit 2
fi
BASE_PIN="$(grep -m 1 '^ARG PYTHON_IMAGE=' "$SERVE_DOCKERFILE" | cut -d= -f2-)"
PG18_IMAGE="${OBU_PG18_IMAGE:-$PIN}"
PG19_IMAGE="${OBU_PG19_IMAGE:-postgres:19}"
BASE_IMAGE="${OBU_BASE_IMAGE:-$BASE_PIN}"
for img in "$PG18_IMAGE" "$PG19_IMAGE" "$BASE_IMAGE"; do
  docker image inspect "$img" >/dev/null 2>&1
  if [ $? -ne 0 ]; then
    say "이미지 $img 가 이 PC에 없다. 받지 않고 멈춘다(README 의 docker pull 을 먼저 친다)."
    exit 2
  fi
done
remove_resources
TMP="$(mktemp -d "${TMPDIR:-/tmp}/obu-probe-pm.XXXXXXXX")"
if [ $? -ne 0 ] || [ ! -d "$TMP" ]; then
  say "임시 폴더를 만들지 못했다."
  exit 2
fi
: >"$TMP/.obu-probe-tmp"
docker network create "$NET" >/dev/null
if [ $? -ne 0 ]; then
  say "네트워크 $NET 을 만들지 못했다."
  exit 2
fi
PW18="$(randhex)"
PW19="$(randhex)"
PWC="$(randhex)"
PWE="$(randhex)"
if [ ${#PW18} -ne 32 ] || [ ${#PW19} -ne 32 ] || [ ${#PWC} -ne 32 ] || [ ${#PWE} -ne 32 ] || [ "$PW18" = "$PW19" ]; then
  say "임의의 비밀번호를 만들지 못했다."
  exit 2
fi
out "임시 폴더와 네트워크를 만들었다. 비밀번호 넷은 임의의 32글자다(찍지 않는다)."

cat >"$TMP/seed.sql" <<EOF
CREATE TABLE obu_items (
  id integer PRIMARY KEY,
  name text NOT NULL,
  payload bytea NOT NULL,
  created_at timestamptz NOT NULL,
  CONSTRAINT obu_items_payload_len CHECK (octet_length(payload) > 0)
);
CREATE TABLE obu_log (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  item_id integer REFERENCES obu_items (id),
  note text NOT NULL,
  raw bytea,
  at timestamptz
);
CREATE INDEX obu_log_item_at_idx ON obu_log (item_id, at DESC);
CREATE TABLE obu_events (
  id bigserial PRIMARY KEY,
  ref uuid NOT NULL,
  kind text NOT NULL,
  body jsonb NOT NULL,
  happened_at timestamptz NOT NULL,
  item_id integer NOT NULL REFERENCES obu_items (id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX obu_events_ref_uq ON obu_events (ref);
CREATE UNIQUE INDEX obu_events_one_special_uq ON obu_events (kind) WHERE kind = 'special';
CREATE INDEX obu_events_lower_kind_idx ON obu_events (lower(kind));
CREATE TABLE obu_accounts (
  id integer GENERATED BY DEFAULT AS IDENTITY (START WITH 100 INCREMENT BY 5) PRIMARY KEY,
  login text NOT NULL UNIQUE,
  secret bytea,
  created_at timestamptz NOT NULL
);
CREATE SEQUENCE obu_ticket_seq START WITH 1000 INCREMENT BY 7;
CREATE SEQUENCE obu_untouched_seq START WITH 500;
INSERT INTO obu_items VALUES (1, '$KO', decode('$BYTEA_HEX', 'hex'), timestamptz '2026-03-04 05:06:07.891234+09');
INSERT INTO obu_items VALUES (2, '끝없는 시각', decode('01', 'hex'), 'infinity'), (3, '처음 시각', decode('02', 'hex'), '-infinity');
INSERT INTO obu_items SELECT i, '줄 ' || i || ' ' || md5(i::text), sha256(convert_to(i::text, 'UTF8')), timestamptz '2026-01-01 00:00:00+00' + i * interval '61.000001 seconds' FROM generate_series(4, 5000) AS i;
INSERT INTO obu_log (item_id, note, raw, at) SELECT i, '기록 ' || i, CASE WHEN i % 2 = 0 THEN sha512(convert_to(i::text, 'UTF8')) END, CASE WHEN i % 3 = 0 THEN NULL ELSE timestamptz '2025-12-31 23:59:59.999999+00' + i * interval '1 hour' END FROM generate_series(1, 2000) AS i;
INSERT INTO obu_events (ref, kind, body, happened_at, item_id) SELECT md5('obu' || i)::uuid, CASE WHEN i = 7 THEN 'special' ELSE 'Kind' || (i % 3) END, jsonb_build_object('n', i, 'text', '한글 ' || i, 'nested', jsonb_build_array(i, i::text)), timestamptz '2026-06-01 12:00:00+02' + i * interval '1 minute', i FROM generate_series(1, 300) AS i;
INSERT INTO obu_accounts (login, secret, created_at) SELECT '운영자' || i, CASE WHEN i % 4 = 0 THEN NULL ELSE sha256(convert_to('s' || i, 'UTF8')) END, timestamptz '2026-02-02 02:02:02+00' + i * interval '1 day' FROM generate_series(1, 40) AS i;
SELECT nextval('obu_ticket_seq'), nextval('obu_ticket_seq'), nextval('obu_ticket_seq');
EOF

cat >"$TMP/digest.sql" <<'EOF'
SELECT 'items=' || count(*) || ':' || coalesce(md5(string_agg(id::text || '|' || name || '|' || encode(payload, 'hex') || '|' || (created_at AT TIME ZONE 'UTC')::text, E'\n' ORDER BY id)), 'empty') FROM obu_items;
SELECT 'log=' || count(*) || ':' || coalesce(md5(string_agg(seq::text || '|' || coalesce(item_id::text, '') || '|' || note || '|' || coalesce(encode(raw, 'hex'), 'NULL') || '|' || coalesce((at AT TIME ZONE 'UTC')::text, 'NULL'), E'\n' ORDER BY seq, note)), 'empty') FROM obu_log;
SELECT 'events=' || count(*) || ':' || coalesce(md5(string_agg(id::text || '|' || ref::text || '|' || kind || '|' || body::text || '|' || (happened_at AT TIME ZONE 'UTC')::text || '|' || item_id::text, E'\n' ORDER BY id)), 'empty') FROM obu_events;
SELECT 'accounts=' || count(*) || ':' || coalesce(md5(string_agg(id::text || '|' || login || '|' || coalesce(encode(secret, 'hex'), 'NULL') || '|' || (created_at AT TIME ZONE 'UTC')::text, E'\n' ORDER BY id)), 'empty') FROM obu_accounts;
EOF

cat >"$TMP/spot.sql" <<'EOF'
SELECT 'ko=' || encode(convert_to(name, 'UTF8'), 'hex') || ' bytea=' || encode(payload, 'hex') || ' ts=' || (created_at AT TIME ZONE 'UTC')::text FROM obu_items WHERE id = 1;
SELECT 'inf=' || string_agg(created_at::text, ',' ORDER BY id) FROM obu_items WHERE id IN (2, 3);
SELECT 'jsonb=' || body::text FROM obu_events WHERE id = 7;
EOF

cat >"$TMP/schema.sql" <<'EOF'
SELECT 'rel|' || c.relname::text || '|' || c.relkind::text FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace ORDER BY c.relname;
SELECT 'col|' || table_name::text || '|' || ordinal_position::text || '|' || column_name::text || '|' || data_type::text || '|' || is_nullable::text || '|' || coalesce(column_default::text, '') || '|' || is_identity::text || '|' || coalesce(identity_generation::text, '') FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position;
SELECT 'con|' || conrelid::regclass::text || '|' || conname::text || '|' || contype::text || '|' || pg_get_constraintdef(oid) FROM pg_constraint WHERE connamespace = 'public'::regnamespace ORDER BY conrelid::regclass::text, conname;
SELECT 'idx|' || indexname::text || '|' || indexdef FROM pg_indexes WHERE schemaname = 'public' ORDER BY indexname;
SELECT 'seq|' || sequencename::text || '|' || start_value::text || '|' || increment_by::text || '|' || coalesce(last_value::text, 'null') FROM pg_sequences WHERE schemaname = 'public' ORDER BY sequencename;
EOF

printf '%s\n' "SELECT 'next|' || sequencename || '|' || coalesce(last_value + increment_by, start_value) FROM pg_sequences WHERE schemaname = 'public' ORDER BY sequencename;" >"$TMP/next_expect.sql"
printf '%s\n' "SELECT 'next|' || sequencename || '|' || nextval(format('%I.%I', schemaname, sequencename)::regclass) FROM pg_sequences WHERE schemaname = 'public' ORDER BY sequencename;" >"$TMP/next_actual.sql"

cat >"$TMP/insert_after.sql" <<'EOF'
INSERT INTO obu_log (item_id, note) VALUES (1, '복원 뒤에 넣은 줄') RETURNING 'ins|log|' || seq;
INSERT INTO obu_events (ref, kind, body, happened_at, item_id) VALUES (md5('obu-after')::uuid, 'after', '{}', now(), 1) RETURNING 'ins|events|' || id;
INSERT INTO obu_accounts (login, created_at) VALUES ('복원 뒤 계정', now()) RETURNING 'ins|accounts|' || id;
EOF

cat >"$TMP/mutate.sql" <<'EOF'
UPDATE obu_items SET name = '복원 전에 바뀐 값' WHERE id = 1;
INSERT INTO obu_items VALUES (900001, '복원 전에만 있는 줄', decode('dead', 'hex'), now());
INSERT INTO obu_log (item_id, note) VALUES (900001, '복원 전에만 있는 줄');
INSERT INTO obu_events (ref, kind, body, happened_at, item_id) VALUES (md5('obu-pre')::uuid, 'pre', '{}', now(), 900001);
INSERT INTO obu_accounts (login, created_at) VALUES ('복원 전에만 있는 계정', now());
EOF

cat >"$TMP/extra_plain.sql" <<'EOF'
CREATE TABLE obu_extra_plain (id integer PRIMARY KEY, note text NOT NULL);
INSERT INTO obu_extra_plain SELECT i, '덤프에 없는 표의 줄 ' || i FROM generate_series(1, 3) AS i;
EOF

cat >"$TMP/extra_fk.sql" <<'EOF'
CREATE TABLE obu_extra_fk (id integer PRIMARY KEY, item_id integer NOT NULL REFERENCES obu_items (id));
INSERT INTO obu_extra_fk VALUES (1, 1), (2, 900001);
EOF

cat >"$TMP/extra_state.sql" <<'EOF'
SELECT 'extra_plain=' || CASE WHEN to_regclass('public.obu_extra_plain') IS NULL THEN '없다' ELSE '있다' END;
SELECT 'extra_plain_rows=' || count(*) FROM obu_extra_plain;
SELECT 'extra_fk=' || CASE WHEN to_regclass('public.obu_extra_fk') IS NULL THEN '없다' ELSE '있다' END;
SELECT 'extra_fk_rows=' || count(*) FROM obu_extra_fk;
EOF

cat >"$TMP/roles.sql" <<'EOF'
SELECT 'role=' || rolname || ' super=' || rolsuper || ' createdb=' || rolcreatedb || ' createrole=' || rolcreaterole || ' replication=' || rolreplication || ' bypassrls=' || rolbypassrls || ' login=' || rolcanlogin FROM pg_roles WHERE rolname !~ '^pg_' ORDER BY rolname;
SELECT 'db=' || datname || ' owner=' || pg_get_userbyid(datdba) FROM pg_database ORDER BY datname;
EOF

cat >"$TMP/schema_attrs.sql" <<'EOF'
SELECT 'schema_public=owner ' || pg_get_userbyid(nspowner) || ', acl ' || coalesce(nspacl::text, 'null') || ', comment ' || coalesce(obj_description(oid, 'pg_namespace'), 'null') FROM pg_namespace WHERE nspname = 'public';
SELECT 'agent_os=usage ' || has_schema_privilege('agent_os', 'public', 'USAGE') || ', create ' || has_schema_privilege('agent_os', 'public', 'CREATE');
SELECT 'obu_plain=usage ' || has_schema_privilege('obu_plain', 'public', 'USAGE') || ', create ' || has_schema_privilege('obu_plain', 'public', 'CREATE');
EOF

cat >"$TMP/rw.sql" <<'EOF'
SELECT 'conn|' || current_user || '|' || (inet_server_addr() IS NOT NULL) || '|' || current_database();
SELECT 'read|' || count(*) FROM obu_items;
INSERT INTO obu_items VALUES (910001, '복원 뒤 쓰기', decode('01', 'hex'), now()) RETURNING 'insert|' || id;
UPDATE obu_items SET name = '복원 뒤 고침' WHERE id = 910001 RETURNING 'update|' || name;
INSERT INTO obu_log (item_id, note) VALUES (910001, '복원 뒤 쓰기') RETURNING 'identity|' || seq;
DELETE FROM obu_log WHERE item_id = 910001;
DELETE FROM obu_items WHERE id = 910001 RETURNING 'delete|' || id;
CREATE TABLE obu_after_restore (id integer PRIMARY KEY);
DROP TABLE obu_after_restore;
SELECT 'ddl|ok';
EOF

cat >"$TMP/fix_schema.sql" <<'EOF'
ALTER SCHEMA public OWNER TO pg_database_owner;
GRANT USAGE ON SCHEMA public TO PUBLIC;
COMMENT ON SCHEMA public IS 'standard public schema';
EOF

cat >"$TMP/marks.sh" <<'EOF'
echo "uid=$(id -u) gid=$(id -g)"
echo "user_name=$(id -un 2>/dev/null || echo none)"
echo "passwd_entry=$(getent passwd "$(id -u)" || echo none)"
echo "home_env=${HOME-unset}"
m="$(touch /obu-probe-rootfs-check 2>&1)"
echo "root_touch=rc $? $m"
m="$(touch /tmp/obu-probe-tmp-check 2>&1)"
echo "tmp_touch=rc $? $m"
m="$(touch "${HOME-/}/obu-probe-home-check" 2>&1)"
echo "home_touch=rc $? $m"
m="$(touch /dev/shm/obu-probe-shm-check 2>&1)"
echo "shm_touch=rc $? $m"
rm -f /dev/shm/obu-probe-shm-check
echo "caps=$(grep -E '^(CapPrm|CapEff|CapBnd|NoNewPrivs):' /proc/self/status | tr '\t\n' '  ')"
echo "rw_mounts=$(awk '$4 ~ /^rw/ && $2 !~ /^\/(proc|sys)/ {print $2 "(" $3 ")"}' /proc/mounts | tr '\n' ' ')"
echo "backups_dir=$(stat -c '%u:%g %a' /data/backups 2>&1)"
EOF

cat "$TMP/marks.sh" - >"$TMP/dump.sh" <<'EOF'
OUT="${OBU_OUT:-/data/backups/db.dump}"
echo "tool_path=$(command -v pg_dump) -> $(readlink -f "$(command -v pg_dump)")"
echo "pg_dump_version=$(pg_dump --version 2>&1 | tr '\n' ' ')"
echo "pg_restore_version=$(pg_restore --version 2>&1 | tr '\n' ' ')"
m="$(PGPASSWORD=obu-probe-wrong-value pg_dump -h "$OBU_HOST" -U agent_os -d "$OBU_DB" -s -f /dev/null 2>&1)"
echo "wrong_password=rc $? $(printf '%s\n' "$m" | tail -n 1)"
m="$(pg_dump -h "$OBU_HOST" -U agent_os -d "$OBU_DB" -Fc -f "$OUT" 2>&1)"
echo "pg_dump_rc=$?"
echo "pg_dump_msg_lines=$(printf '%s' "$m" | grep -c .)"
if [ -n "$m" ]; then printf '%s\n' "$m" | sed -n '1,8p' | sed 's/^/pg_dump_msg: /'; fi
echo "file=$(stat -c '%u:%g %a %s' "$OUT" 2>&1)"
echo "magic=$(head -c 5 "$OUT" 2>/dev/null)"
pg_restore -l "$OUT" 2>&1 | grep -E 'Dumped (from|by)|TABLE DATA public obu_' | sed 's/^; *//' | sed 's/^/toc: /'
EOF

cat "$TMP/marks.sh" - >"$TMP/restore.sh" <<'EOF'
IN="${OBU_OUT:-/data/backups/db.dump}"
echo "tool_path=$(command -v pg_restore) -> $(readlink -f "$(command -v pg_restore)")"
echo "pg_restore_version=$(pg_restore --version 2>&1 | tr '\n' ' ')"
echo "file=$(stat -c '%u:%g %a %s' "$IN" 2>&1)"
m="$(pg_restore -h "$OBU_HOST" -U agent_os -d "$OBU_RESTORE_DB" "$IN" 2>&1)"
echo "pg_restore_rc=$?"
echo "pg_restore_msg_lines=$(printf '%s' "$m" | grep -c .)"
if [ -n "$m" ]; then printf '%s\n' "$m" | sed -n '1,8p' | sed 's/^/pg_restore_msg: /'; fi
EOF

cat >"$TMP/d_check.sh" <<'EOF'
echo "uid=$(id -u) gid=$(id -g)"
m="$(touch /obu-probe-rootfs-check 2>&1)"
echo "root_touch=rc $? $m"
D="${OBU_DIR:-/data/backups}"
echo "dir=$(stat -c '%u:%g %a' "$D" 2>&1)"
echo "entries=$(ls -A "$D" 2>/dev/null | grep -v '^obu-probe-write-check$' | tr '\n' ' ')"
m="$(touch "$D/obu-probe-write-check" 2>&1)"
echo "write=rc $? $m"
if [ -d /data/traces ]; then
  echo "traces_dir=$(stat -c '%u:%g %a' /data/traces 2>&1)"
  echo "traces_entries=$(ls -A /data/traces 2>/dev/null | tr '\n' ' ')"
  echo "traces_old=$(stat -c '%u:%g %s' /data/traces/obu-probe-old.jsonl 2>&1)"
fi
EOF

USER_LINES='RUN groupadd --gid 10001 agentos \
 && useradd --uid 10001 --gid 10001 --create-home --shell /usr/sbin/nologin agentos'
cat >"$TMP/base.Dockerfile" <<EOF
ARG BASE
FROM \${BASE}
$USER_LINES \\
 && mkdir -p /data/traces /data/backups \\
 && chown 10001:10001 /data/traces /data/backups
USER 10001:10001
EOF
cat >"$TMP/nodir.Dockerfile" <<EOF
ARG BASE
FROM \${BASE}
$USER_LINES \\
 && mkdir -p /data/traces \\
 && chown 10001:10001 /data/traces
USER 10001:10001
EOF
cat >"$TMP/rootdir.Dockerfile" <<EOF
ARG BASE
FROM \${BASE}
$USER_LINES \\
 && mkdir -p /data/traces /data/backups \\
 && chown 10001:10001 /data/traces
USER 10001:10001
EOF
cat >"$TMP/apt.Dockerfile" <<'EOF'
ARG FROM_IMAGE
FROM ${FROM_IMAGE}
USER 0
RUN python -c "import urllib.request; d = urllib.request.urlopen('https://www.postgresql.org/media/keys/ACCC4CF8.asc', timeout=60).read(); open('/usr/share/keyrings/pgdg.asc', 'wb').write(d)" \
 && echo "obu-key-sha256 $(sha256sum /usr/share/keyrings/pgdg.asc | cut -d ' ' -f 1)" \
 && . /etc/os-release \
 && echo "deb [signed-by=/usr/share/keyrings/pgdg.asc] https://apt.postgresql.org/pub/repos/apt ${VERSION_CODENAME}-pgdg main" > /etc/apt/sources.list.d/pgdg.list \
 && cat /etc/apt/sources.list.d/pgdg.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends postgresql-client-18 \
 && rm -rf /var/lib/apt/lists/*
USER 10001:10001
EOF

# ---------------------------------------------------------------------------------------------
step "판 기록"
DOCKER_VER="$(docker version --format '{{.Server.Version}}' | tr -d '\r')"
out "Docker 서버: $DOCKER_VER, $(docker compose version | tr -d '\r'), buildx $(docker buildx version | tr -d '\r' | cut -d ' ' -f 2)"
PG18_ID="$(docker image inspect --format '{{.Id}}' "$PG18_IMAGE" | tr -d '\r')"
PG19_ID="$(docker image inspect --format '{{.Id}}' "$PG19_IMAGE" | tr -d '\r')"
BASE_ID="$(docker image inspect --format '{{.Id}}' "$BASE_IMAGE" | tr -d '\r')"
out "PostgreSQL 18 이미지: $PG18_IMAGE (이미지 ID $PG18_ID)"
out "compose 파일이 고정한 digest(값 하나): $PIN"
out "PostgreSQL 19 이미지: $PG19_IMAGE (이미지 ID $PG19_ID, RepoDigests $(docker image inspect --format '{{join .RepoDigests " "}}' "$PG19_IMAGE" | tr -d '\r'))"
out "바탕 이미지: $BASE_IMAGE (이미지 ID $BASE_ID)"
out "serve.Dockerfile 의 PYTHON_IMAGE: $BASE_PIN"
docker run --rm --pull never --name "$RUNNER" "$PG18_IMAGE" sh -c 'pg_dump --version; pg_restore --version; . /etc/os-release; echo "os=$VERSION_CODENAME"' >"$TMP/v18.out" 2>&1
docker run --rm --pull never --name "$RUNNER" "$PG19_IMAGE" sh -c 'pg_dump --version; pg_restore --version; . /etc/os-release; echo "os=$VERSION_CODENAME"' >"$TMP/v19.out" 2>&1
docker run --rm --pull never --name "$RUNNER" "$BASE_IMAGE" sh -c '. /etc/os-release; echo "os=$VERSION_CODENAME"; python --version' >"$TMP/vbase.out" 2>&1
out "18 이미지 안: $(tr '\n' ';' <"$TMP/v18.out")"
out "19 이미지 안: $(tr '\n' ';' <"$TMP/v19.out")"
out "바탕 이미지 안: $(tr '\n' ';' <"$TMP/vbase.out")"
CLIENT18_OK=no
CLIENT19_OK=no
grep -q '^pg_dump (PostgreSQL) 18\.' "$TMP/v18.out" && CLIENT18_OK=yes
grep -q '^pg_dump (PostgreSQL) 19\.' "$TMP/v19.out" && CLIENT19_OK=yes
case "$PG18_ID$PG19_ID$BASE_ID" in
  sha256:*sha256:*sha256:*)
    if [ "$CLIENT18_OK" = yes ] && [ "$CLIENT19_OK" = yes ] && [ "$PG18_IMAGE" = "$PIN" ] && [ "$BASE_IMAGE" = "$BASE_PIN" ]; then
      measured "판: 18 이미지는 compose 가 고정한 digest 그대로이고 바탕은 serve.Dockerfile 의 것이며, 두 이미지의 pg_dump 가 18 과 19 다"
    else
      unmeasured "판: 이미지가 compose·serve.Dockerfile 의 고정 값과 다르거나(환경 변수로 바꿨다) 도구의 판이 18·19 가 아니다"
    fi
    ;;
  *) unmeasured "판: 이미지 ID 를 읽지 못했다" ;;
esac

# ---------------------------------------------------------------------------------------------
step "A 준비. PostgreSQL 18 컨테이너(compose 와 같은 설정)와 표 넷, 시퀀스 다섯"
up_pg "$PG18C" "$V_DB18" "$PW18" "$PG18_IMAGE"
if check_hardening "$PG18C"; then PG18_HARD=yes; else PG18_HARD=no; fi
VER18="$(q "$PG18C" agent_os "show server_version_num" 2>/dev/null)"
out "서버 판 번호(server_version_num): $VER18, 읽기 전용 루트와 권한 빼기의 표지: $PG18_HARD"
qf "$PG18C" agent_os "$TMP/seed.sql" >"$TMP/seed.out" 2>"$TMP/seed.err"
seed_rc=$?
out "표와 시퀀스를 만들고 줄 넣기: 종료 코드 $seed_rc"
show "$TMP/seed.err" 5
SRC_DIGEST="$(digest "$PG18C" agent_os)"
out "원본 줄 수와 내용 다이제스트: $(printf '%s' "$SRC_DIGEST" | tr '\n' ' ')"
qf "$PG18C" agent_os "$TMP/spot.sql" >"$TMP/spot18.out" 2>&1
out "원본에서 뽑아 본 값:"
show "$TMP/spot18.out" 4
qf "$PG18C" agent_os "$TMP/schema.sql" >"$TMP/schema18.out" 2>&1
out "원본의 표·칸·제약·색인·시퀀스 줄 수: $(lines "$TMP/schema18.out") (칸 $(grep -c '^col|' "$TMP/schema18.out"), 제약 $(grep -c '^con|' "$TMP/schema18.out"), 색인 $(grep -c '^idx|' "$TMP/schema18.out"), 시퀀스 $(grep -c '^seq|' "$TMP/schema18.out")). 제약의 종류별 수(c 검사, f 외래 키, n NOT NULL, p 기본 키, u 유일): $(grep '^con|' "$TMP/schema18.out" | cut -d'|' -f4 | sort | uniq -c | tr -s ' ' | tr '\n' ';')"
grep -E '^(seq|idx)\|' "$TMP/schema18.out" >"$TMP/schema18.pick"
show "$TMP/schema18.pick" 14
if schema_read "$TMP/schema18.out"; then SCHEMA18_OK=yes; else SCHEMA18_OK=no; fi
out "표·칸·제약·색인·시퀀스의 줄을 오류 없이 읽었다는 표지: $SCHEMA18_OK"
if [ "$SCHEMA18_OK" = no ]; then show "$TMP/schema18.out" 6; fi
NEXT18="$(qf "$PG18C" agent_os "$TMP/next_expect.sql" 2>/dev/null)"
out "원본 시퀀스가 다음에 낼 값(읽기만 했다): $(printf '%s' "$NEXT18" | tr '\n' ' ')"
KO_HEX_HOST="$(printf '%s' "$KO" | od -An -tx1 | tr -d ' \n')"
SEED_OK=no
case "$VER18" in
  18*)
    if [ $seed_rc -eq 0 ] && [ "$NEXT18" = "$EXPECT_NEXT" ] \
      && grep -q "^ko=$KO_HEX_HOST bytea=$BYTEA_HEX ts=2026-03-03 20:06:07.891234\$" "$TMP/spot18.out" \
      && grep -q '^inf=infinity,-infinity$' "$TMP/spot18.out" \
      && [ -n "$(printf '%s\n' "$SRC_DIGEST" | grep '^items=5000:')" ] \
      && [ -n "$(printf '%s\n' "$SRC_DIGEST" | grep '^log=2000:')" ] \
      && [ -n "$(printf '%s\n' "$SRC_DIGEST" | grep '^events=300:')" ] \
      && [ -n "$(printf '%s\n' "$SRC_DIGEST" | grep '^accounts=40:')" ]; then
      SEED_OK=yes
    fi
    ;;
esac
out "원본이 기대한 대로다(서버 18, 줄 수 5000·2000·300·40, 한글·bytea·시각이 글자까지 같다, 시퀀스가 처음 값에서 나아가 있다): $SEED_OK"

# ---------------------------------------------------------------------------------------------
step "A1. 18 의 pg_dump -Fc 로 18 서버를 덤프"
docker exec "$PG18C" pg_dump -U agent_os -d agent_os -Fc >"$TMP/db18.dump" 2>"$TMP/a1.err"
a1_rc=$?
out "docker exec <18> pg_dump -U agent_os -d agent_os -Fc 종료 코드: $a1_rc, 크기 $(wc -c <"$TMP/db18.dump" | tr -d ' ') 바이트, 첫 5바이트 $(head -c 5 "$TMP/db18.dump" | tr -d '\0'), 표준 오류 $(lines "$TMP/a1.err") 줄"
show "$TMP/a1.err" 6
docker exec -i "$PG18C" pg_restore -l <"$TMP/db18.dump" >"$TMP/a1.toc" 2>"$TMP/a1.toc.err"
grep -E 'Dumped (from|by)|Archive created|Format:' "$TMP/a1.toc" >"$TMP/a1.head"
out "덤프의 머리(18 의 pg_restore -l)와 목차의 TABLE DATA·SEQUENCE SET 줄 수 $(grep -c 'TABLE DATA public obu_' "$TMP/a1.toc")·$(grep -c 'SEQUENCE SET public obu_' "$TMP/a1.toc"):"
show "$TMP/a1.head" 5
DUMP_OK=no
if [ $a1_rc -eq 0 ] && [ "$(head -c 5 "$TMP/db18.dump" | tr -d '\0')" = "PGDMP" ] \
  && [ "$(grep -c 'TABLE DATA public obu_' "$TMP/a1.toc")" = "4" ] \
  && grep -q 'Dumped from database version: 18\.' "$TMP/a1.toc" \
  && grep -q 'Dumped by pg_dump version: 18\.' "$TMP/a1.toc"; then
  DUMP_OK=yes
fi
if [ "$PG18_HARD" = yes ] && [ "$SEED_OK" = yes ] \
  && { [ "$DUMP_OK" = yes ] || { [ $a1_rc -ne 0 ] && tool_diag pg_dump "$TMP/a1.err"; }; }; then
  measured "A1: 18 서버에 18 의 pg_dump 를 돌렸다(머리가 서버 18·도구 18 이고 표 넷의 데이터가 든 덤프: $DUMP_OK)"
else
  unmeasured "A1: 서버의 표지나 원본 데이터나 덤프의 머리가 맞지 않거나, 실패했는데 pg_dump 의 진단 줄이 없다"
fi

# ---------------------------------------------------------------------------------------------
step "A2. postgres:19 컨테이너(같은 compose 설정, 새 볼륨)의 pg_restore 로 그 덤프를 복원"
up_pg "$PG19C" "$V_DB19" "$PW19" "$PG19_IMAGE"
if check_hardening "$PG19C"; then PG19_HARD=yes; else PG19_HARD=no; fi
VER19="$(q "$PG19C" agent_os "show server_version_num" 2>/dev/null)"
PRE19="$(q "$PG19C" agent_os "select count(*) from pg_class where relnamespace = 'public'::regnamespace" 2>/dev/null)"
out "서버 판 번호: $VER19, 표지: $PG19_HARD, 데이터 폴더: $(q "$PG19C" agent_os "show data_directory" 2>/dev/null), 복원 전 public 스키마에 든 것: $PRE19 개"
out "19 컨테이너 안의 pg_restore: $(docker exec "$PG19C" pg_restore --version 2>&1 | tr -d '\r')"
docker exec -i "$PG19C" pg_restore -U agent_os -d agent_os <"$TMP/db18.dump" >"$TMP/a2.out" 2>"$TMP/a2.err"
a2_rc=$?
out "docker exec -i <19> pg_restore -U agent_os -d agent_os (표준 입력) 종료 코드: $a2_rc, 표준 오류 $(lines "$TMP/a2.err") 줄"
show "$TMP/a2.err" 10
DST19="$(digest "$PG19C" agent_os)"
cmp_tables "19 에 복원한" "$DST19"
qf "$PG19C" agent_os "$TMP/spot.sql" >"$TMP/spot19.out" 2>&1
if cmp -s "$TMP/spot18.out" "$TMP/spot19.out"; then
  out "뽑아 본 값(한글 바이트, bytea, 마이크로초 시각, 끝없는 시각, jsonb)이 원본과: 같다"
else
  out "뽑아 본 값이 원본과: 다르다"
  show "$TMP/spot19.out" 4
fi
qf "$PG19C" agent_os "$TMP/schema.sql" >"$TMP/schema19.out" 2>&1
diff "$TMP/schema18.out" "$TMP/schema19.out" >"$TMP/schema.diff" 2>&1
out "표·칸·제약·색인·시퀀스의 줄($(lines "$TMP/schema19.out")줄)이 원본과: $(if [ -s "$TMP/schema.diff" ]; then printf '다르다'; else printf '같다'; fi)"
show "$TMP/schema.diff" 12
NEXT19_EXPECT="$(qf "$PG19C" agent_os "$TMP/next_expect.sql" 2>/dev/null)"
NEXT19_ACTUAL="$(qf "$PG19C" agent_os "$TMP/next_actual.sql" 2>"$TMP/a2.next.err")"
out "복원본에서 nextval 을 실제로 부른 값: $(printf '%s' "$NEXT19_ACTUAL" | tr '\n' ' ')"
if [ -n "$NEXT19_ACTUAL" ] && [ "$NEXT19_ACTUAL" = "$NEXT18" ]; then
  out "시퀀스 다섯의 다음 값이 원본이 낼 값과: 같다(이어진다)"
else
  out "시퀀스 다섯의 다음 값이 원본이 낼 값과: 다르다 (복원 직후 읽은 값 $(printf '%s' "$NEXT19_EXPECT" | tr '\n' ' '))"
  show "$TMP/a2.next.err" 4
fi
qf "$PG19C" agent_os "$TMP/insert_after.sql" >"$TMP/a2.ins.out" 2>"$TMP/a2.ins.err"
out "복원본에 자동 번호로 줄 넣기: 종료 코드 $?, 받은 번호 $(tr '\n' ' ' <"$TMP/a2.ins.out")"
show "$TMP/a2.ins.err" 4
case "$VER19" in
  19*)
    if [ "$PG19_HARD" = yes ] && [ "$DUMP_OK" = yes ] && [ "$PRE19" = "0" ] \
      && { { [ $a2_rc -ne 0 ] && tool_diag pg_restore "$TMP/a2.err"; } \
        || { [ $a2_rc -eq 0 ] && [ "$SCHEMA18_OK" = yes ] && schema_clean "$TMP/schema19.out"; }; } \
      && docker exec "$PG19C" pg_restore --version 2>/dev/null | grep -q '(PostgreSQL) 19\.'; then
      measured "A2: 18 이 뜬 덤프를 빈 19 서버에 19 의 pg_restore 로 돌렸다(종료 코드 $a2_rc)"
    else
      unmeasured "A2: 19 컨테이너의 표지, 덤프, 빈 데이터베이스, 표의 모양을 읽었다는 표지 가운데 맞지 않는 것이 있거나, 실패했는데 pg_restore 의 진단 줄이 없다"
    fi
    ;;
  *) unmeasured "A2: 복원한 서버가 19 가 아니다($VER19)" ;;
esac

# ---------------------------------------------------------------------------------------------
step "A3. 반대 방향 하나: 19 의 pg_dump 가 18 서버를 덤프(TCP, PGPASSWORD)"
client "$PG19_IMAGE" "$PW18" "$TMP/db18by19.dump" "$TMP/a3.err" sh -c 'pg_dump --version >&2; exec pg_dump -h "$0" -U agent_os -d agent_os -Fc' "$PG18C" </dev/null
a3_rc=$?
out "19 이미지의 컨테이너에서 pg_dump -h <18> -U agent_os -d agent_os -Fc 종료 코드: $a3_rc, 크기 $(wc -c <"$TMP/db18by19.dump" | tr -d ' ') 바이트. 표준 오류(첫 줄은 이 프로브가 찍게 한 도구의 판):"
show "$TMP/a3.err" 6
docker exec -i "$PG19C" pg_restore -l <"$TMP/db18by19.dump" >"$TMP/a3.toc" 2>"$TMP/a3.toc.err"
grep -E 'Dumped (from|by)|Format:' "$TMP/a3.toc" >"$TMP/a3.head"
out "그 덤프의 머리(19 의 pg_restore -l, 종료 코드 $?):"
show "$TMP/a3.head" 4
show "$TMP/a3.toc.err" 3
docker exec "$PG19C" createdb -U agent_os obu_a3 >"$TMP/a3.create.out" 2>&1
docker exec -i "$PG19C" pg_restore -U agent_os -d obu_a3 <"$TMP/db18by19.dump" >"$TMP/a3.r.out" 2>"$TMP/a3.r.err"
out "그 덤프를 19 서버의 새 데이터베이스에 19 의 pg_restore 로 복원: 종료 코드 $?, 표준 오류 $(lines "$TMP/a3.r.err") 줄"
show "$TMP/a3.r.err" 6
cmp_tables "19 가 뜬 덤프를 19 에 복원한" "$(digest "$PG19C" obu_a3)"
docker exec -i "$PG18C" pg_restore -l <"$TMP/db18by19.dump" >"$TMP/a3.toc18" 2>"$TMP/a3.toc18.err"
a3_l18=$?
out "같은 덤프를 18 의 pg_restore -l 로 읽기: 종료 코드 $a3_l18, 표준 오류: $(tr '\n' ' ' <"$TMP/a3.toc18.err")"
docker exec "$PG18C" createdb -U agent_os obu_a3_back >"$TMP/a3.create.out" 2>&1
docker exec -i "$PG18C" pg_restore -U agent_os -d obu_a3_back <"$TMP/db18by19.dump" >"$TMP/a3.b.out" 2>"$TMP/a3.b.err"
a3_b=$?
out "같은 덤프를 18 서버의 새 데이터베이스에 18 의 pg_restore 로 복원: 종료 코드 $a3_b, 표준 오류 $(lines "$TMP/a3.b.err") 줄"
show "$TMP/a3.b.err" 6
if [ $a3_b -eq 0 ]; then cmp_tables "19 가 뜬 덤프를 18 에 복원한" "$(digest "$PG18C" obu_a3_back)"; fi
A3_HEAD=no
if grep -q 'Dumped from database version: 18\.' "$TMP/a3.toc" && grep -q 'Dumped by pg_dump version: 19\.' "$TMP/a3.toc"; then A3_HEAD=yes; fi
if [ "$SEED_OK" = yes ] && grep -q '^pg_dump (PostgreSQL) 19\.' "$TMP/a3.err" \
  && { { [ $a3_rc -eq 0 ] && [ "$A3_HEAD" = yes ]; } || { [ $a3_rc -ne 0 ] && reached_server pg_dump "$TMP/a3.err"; }; }; then
  measured "A3: 판 19 의 pg_dump 가 18 서버에 TCP 로 붙어 돌았다(덤프의 머리가 서버 18·도구 19: $A3_HEAD)"
else
  unmeasured "A3: 도구의 판이 19 가 아니거나, 덤프의 머리가 서버 18·도구 19 가 아니거나, 실패했는데 서버에 붙은 뒤의 진단 줄이 없다"
fi

# ---------------------------------------------------------------------------------------------
step "A4. 반대 방향 둘: 18 의 pg_dump 가 19 서버를 덤프하려 하면"
client "$PG18_IMAGE" "$PW19" "$TMP/a4.conn.out" "$TMP/a4.conn.err" psql -h "$PG19C" -U agent_os -d agent_os -X -At -c "select 'tcp-ok|' || current_user || '|' || current_setting('server_version_num') || '|' || (inet_server_addr() is not null)" </dev/null
out "대조 1. 같은 이미지·네트워크·비밀번호로 18 의 psql 이 19 서버에 붙는가: 종료 코드 $?, $(tr '\n' ' ' <"$TMP/a4.conn.out") $(tr '\n' ' ' <"$TMP/a4.conn.err")"
client "$PG18_IMAGE" "$PW18" "$TMP/a4.ctl.dump" "$TMP/a4.ctl.err" sh -c 'pg_dump --version >&2; exec pg_dump -h "$0" -U agent_os -d agent_os -Fc' "$PG18C" </dev/null
a4_ctl=$?
out "대조 2. 같은 꼴의 명령으로 18 의 pg_dump 가 18 서버를 덤프: 종료 코드 $a4_ctl, 첫 5바이트 $(head -c 5 "$TMP/a4.ctl.dump" | tr -d '\0')"
client "$PG18_IMAGE" "$PW19" "$TMP/a4.dump" "$TMP/a4.err" sh -c 'pg_dump --version >&2; exec pg_dump -h "$0" -U agent_os -d agent_os -Fc' "$PG19C" </dev/null
a4_rc=$?
out "18 이미지의 컨테이너에서 pg_dump -h <19> -U agent_os -d agent_os -Fc 종료 코드: $a4_rc, 받은 크기 $(wc -c <"$TMP/a4.dump" | tr -d ' ') 바이트. 표준 오류 전부(첫 줄은 이 프로브가 찍게 한 도구의 판):"
show "$TMP/a4.err" 8
if grep -q '^pg_dump (PostgreSQL) 18\.' "$TMP/a4.err" && grep -Eq '^tcp-ok\|agent_os\|19[0-9]{4}\|true$' "$TMP/a4.conn.out" \
  && [ $a4_ctl -eq 0 ] && [ "$(head -c 5 "$TMP/a4.ctl.dump" | tr -d '\0')" = "PGDMP" ] \
  && { [ $a4_rc -eq 0 ] || reached_server pg_dump "$TMP/a4.err"; }; then
  measured "A4: 판 18 의 pg_dump 를 19 서버에 돌렸다(같은 길로 psql 은 붙었고, 같은 명령이 18 서버는 덤프했다)"
else
  unmeasured "A4: 도구의 판이 18 이 아니거나, 두 대조 가운데 맞지 않는 것이 있거나, pg_dump 가 19 서버에 닿았다는 표지(0 으로 끝남, 또는 연결 실패가 아닌 진단 줄)가 없다"
fi

# ---------------------------------------------------------------------------------------------
step "B0. 바탕 이미지와 견줄 이미지(바탕 + 사용자 agentos 10001 + /data/traces, /data/backups) 짓기"
build "$IMG_BASE" "$TMP/base.Dockerfile" "$TMP/build.base.log" --build-arg BASE="$BASE_IMAGE"
base_rc=$?
out "짓기 종료 코드: $base_rc, ${BUILD_SECONDS}초"
if [ $base_rc -ne 0 ]; then tail -n 15 "$TMP/build.base.log" | sed 's/^/    | /'; fi
SZ_BASE0="$(img_size "$BASE_IMAGE")"
SZ_BASE="$(img_size "$IMG_BASE")"
DU_BASE="$(img_du "$IMG_BASE")"
out "크기(docker image inspect 의 Size): 바탕 $SZ_BASE0 바이트, 견줄 이미지 $SZ_BASE 바이트. 견줄 이미지의 루트 파일 크기 합(du -sxb /): $DU_BASE 바이트"
docker run --rm --pull never --name "$RUNNER" "$IMG_BASE" sh -c 'id; getent passwd 10001; stat -c "%n %u:%g %a" /home/agentos /data/traces /data/backups; command -v pg_dump || echo "pg_dump 없음"' >"$TMP/b0.out" 2>&1
show "$TMP/b0.out" 8
if [ $base_rc -eq 0 ] && grep -q '^uid=10001(agentos) gid=10001(agentos)' "$TMP/b0.out" && grep -q '^pg_dump 없음$' "$TMP/b0.out" && [ -n "$SZ_BASE" ] && [ -n "$DU_BASE" ]; then
  measured "B0: 견줄 이미지를 지었고 그 안에 pg_dump 가 없다"
  BASE_OK=yes
else
  unmeasured "B0: 견줄 이미지를 짓지 못했다"
  BASE_OK=no
fi

# ---------------------------------------------------------------------------------------------
step "B-가-1. PostgreSQL 공식 apt 저장소를 더해 postgresql-client-$PG_MAJOR 설치"
APT_OK=no
if [ "$BASE_OK" = yes ]; then
  build "$IMG_APT" "$TMP/apt.Dockerfile" "$TMP/build.apt.log" --build-arg FROM_IMAGE="$IMG_BASE"
  apt_rc=$?
  out "짓기 종료 코드: $apt_rc, ${BUILD_SECONDS}초(캐시 없이, 네트워크에서 받는 시간 포함)"
  if [ $apt_rc -ne 0 ]; then tail -n 25 "$TMP/build.apt.log" | sed 's/^/    | /'; fi
  grep -oE 'obu-key-sha256 [0-9a-f]{64}' "$TMP/build.apt.log" | sort -u >"$TMP/apt.key"
  grep -o 'deb \[signed-by=[^]]*\] [^ ]* [^ ]* main' "$TMP/build.apt.log" | grep -v '\$' | sort -u >>"$TMP/apt.key"
  out "받은 저장소 키의 sha256 과 더한 저장소 줄:"
  show "$TMP/apt.key" 3
  grep -oE 'Get:[0-9]+ https?://[^ ]+ [^ ]+ (amd64|arm64|all) [^ ]+ (amd64|arm64|all) [^ ]+ \[[^]]*\]' "$TMP/build.apt.log" | sed -E 's/^Get:[0-9]+ //' | sort -u >"$TMP/apt.got"
  out "apt 가 받은 패키지 $(lines "$TMP/apt.got") 개(저장소 주소, 묶음, 패키지, 판, 크기). apt.postgresql.org 에서 $(grep -c 'apt\.postgresql\.org' "$TMP/apt.got") 개, 그 밖(데비안)에서 $(grep -vc 'apt\.postgresql\.org' "$TMP/apt.got") 개:"
  show "$TMP/apt.got" 40
  if [ $apt_rc -eq 0 ]; then
    SZ_APT="$(img_size "$IMG_APT")"
    DU_APT="$(img_du "$IMG_APT")"
    out "크기: Size $SZ_APT 바이트(견줄 이미지보다 $((SZ_APT - SZ_BASE)) 바이트, $(mb $((SZ_APT - SZ_BASE))) MiB 크다), 루트 파일 크기 합 $DU_APT 바이트(견줄 이미지보다 $((DU_APT - DU_BASE)) 바이트, $(mb $((DU_APT - DU_BASE))) MiB 크다)"
    docker run --rm --pull never --name "$RUNNER" "$IMG_BASE" dpkg-query -W -f '${Package} ${Version}\n' 2>/dev/null | tr -d '\r' | sort >"$TMP/dpkg.base"
    docker run --rm --pull never --name "$RUNNER" "$IMG_APT" dpkg-query -W -f '${Package} ${Version}\n' 2>/dev/null | tr -d '\r' | sort >"$TMP/dpkg.apt"
    comm -13 "$TMP/dpkg.base" "$TMP/dpkg.apt" >"$TMP/dpkg.new"
    out "dpkg 목록에 새로 든 패키지 $(lines "$TMP/dpkg.new") 개(바뀐 판 포함), 그 가운데 판에 pgdg 가 든 것 $(grep -c 'pgdg' "$TMP/dpkg.new") 개"
    docker run --rm --pull never --name "$RUNNER" "$IMG_APT" sh -c 'for t in pg_dump pg_restore psql; do p=$(command -v $t || echo none); echo "$t | $p -> $(readlink -f "$p") | $($t --version 2>&1 | head -n 1)"; done; echo "direct | '"$PG_BIN"'/pg_dump | $('"$PG_BIN"'/pg_dump --version 2>&1)"; echo "ls | $(ls '"$PG_BIN"' | tr "\n" " ")"; ldd '"$PG_BIN"'/pg_dump | grep -c "not found" | sed "s/^/ldd_not_found | /"; echo "libpq | $(readlink -f "$(ldd '"$PG_BIN"'/pg_dump | awk "/libpq/ {print \$3}")") | $(dpkg-query -W -f "\${Package} \${Version}" libpq5)"; echo "perl | $(dpkg-query -W -f "\${Package} \${Version} " perl perl-base 2>&1)"' >"$TMP/apt.tools" 2>&1
    out "이미지 안의 도구(기본 사용자 10001):"
    show "$TMP/apt.tools" 10
    if grep -q "^pg_dump | /usr/bin/pg_dump" "$TMP/apt.tools" && grep -q 'apt\.postgresql\.org' "$TMP/apt.got"; then APT_OK=yes; fi
  fi
  if [ "$APT_OK" = yes ]; then
    measured "B-가-1: 공식 apt 저장소에서 패키지를 받아 이미지를 지었고 그 안에 pg_dump 가 있다"
  else
    unmeasured "B-가-1: 이미지를 짓지 못했거나(위 로그) apt.postgresql.org 에서 받은 줄이 없다. 네트워크 탓인지 방법 탓인지는 로그로 가른다"
  fi
else
  unmeasured "B-가-1: 견줄 이미지가 없어 짓지 못했다"
fi
if [ "$APT_OK" = yes ]; then
  b_method "가" "$IMG_APT" "$V_BK_APT" obu_b_apt
else
  unmeasured "B-가-2~4: 이미지가 없어 재지 못했다"
fi

# ---------------------------------------------------------------------------------------------
step "B-나-1. postgres:$PG_MAJOR 이미지에서 pg_dump, pg_restore 와 바탕에 없는 공유 라이브러리를 COPY --from"
COPY_OK=no
if [ "$BASE_OK" = yes ]; then
  docker run --rm --pull never --name "$RUNNER" "$PG18_IMAGE" sh -c 'for b in pg_dump pg_restore; do ldd '"$PG_BIN"'/$b; done' >"$TMP/ldd.pg" 2>"$TMP/ldd.pg.err"
  awk '$2 == "=>" && $3 ~ /^\// {print $1 " " $3}' "$TMP/ldd.pg" | tr -d '\r' | sort -u >"$TMP/need.txt"
  docker run --rm --pull never --name "$RUNNER" "$IMG_BASE" ldconfig -p 2>/dev/null | tr -d '\r' | awk '$2 ~ /^\(/ {print $1}' | sort -u >"$TMP/have.txt"
  : >"$TMP/missing.txt"
  while read -r so path; do
    if ! grep -qxF "$so" "$TMP/have.txt"; then printf '%s %s\n' "$so" "$path" >>"$TMP/missing.txt"; fi
  done <"$TMP/need.txt"
  docker run --rm -i --pull never --name "$RUNNER" "$PG18_IMAGE" sh -c 'while read -r so p; do r=$(readlink -f "$p"); echo "$so $r $(stat -c %s "$r") $(dpkg -S "$r" 2>/dev/null | cut -d: -f1)"; done' <"$TMP/missing.txt" >"$TMP/missing.real" 2>"$TMP/missing.err"
  out "18 이미지의 pg_dump·pg_restore 가 기대는 공유 라이브러리 $(lines "$TMP/need.txt") 개 가운데 견줄 이미지(바탕)에 없는 것 $(lines "$TMP/missing.txt") 개(이름, 실제 파일, 바이트, 18 이미지에서 그 파일을 가진 패키지):"
  show "$TMP/missing.real" 20
  {
    echo 'ARG FROM_IMAGE'
    echo 'ARG PG_IMAGE'
    echo 'FROM ${PG_IMAGE} AS pg'
    echo 'FROM ${FROM_IMAGE}'
    echo 'USER 0'
    echo "COPY --from=pg $PG_BIN/pg_dump $PG_BIN/pg_restore /usr/local/bin/"
    if [ -s "$TMP/missing.real" ]; then
      printf 'COPY --from=pg'
      while read -r so real rest; do printf ' %s' "$real"; done <"$TMP/missing.real"
      printf ' /usr/lib/x86_64-linux-gnu/\n'
    fi
    echo 'RUN ldconfig'
    echo 'USER 10001:10001'
  } >"$TMP/copy.Dockerfile"
  out "지은 Dockerfile:"
  show "$TMP/copy.Dockerfile" 12
  build "$IMG_COPY" "$TMP/copy.Dockerfile" "$TMP/build.copy.log" --build-arg FROM_IMAGE="$IMG_BASE" --build-arg PG_IMAGE="$PG18_IMAGE"
  copy_rc=$?
  out "짓기 종료 코드: $copy_rc, ${BUILD_SECONDS}초(캐시 없이)"
  if [ $copy_rc -ne 0 ]; then tail -n 25 "$TMP/build.copy.log" | sed 's/^/    | /'; fi
  if [ $copy_rc -eq 0 ]; then
    SZ_COPY="$(img_size "$IMG_COPY")"
    DU_COPY="$(img_du "$IMG_COPY")"
    out "크기: Size $SZ_COPY 바이트(견줄 이미지보다 $((SZ_COPY - SZ_BASE)) 바이트, $(mb $((SZ_COPY - SZ_BASE))) MiB 크다), 루트 파일 크기 합 $DU_COPY 바이트(견줄 이미지보다 $((DU_COPY - DU_BASE)) 바이트, $(mb $((DU_COPY - DU_BASE))) MiB 크다)"
    docker run --rm --pull never --name "$RUNNER" "$IMG_BASE" dpkg-query -W -f '${Package} ${Version}\n' 2>/dev/null | tr -d '\r' | sort >"$TMP/dpkg.base"
    docker run --rm --pull never --name "$RUNNER" "$IMG_COPY" dpkg-query -W -f '${Package} ${Version}\n' 2>/dev/null | tr -d '\r' | sort >"$TMP/dpkg.copy"
    comm -13 "$TMP/dpkg.base" "$TMP/dpkg.copy" >"$TMP/dpkg.new"
    out "dpkg 목록에 새로 든 패키지: $(lines "$TMP/dpkg.new") 개(옮긴 파일은 패키지 목록에 잡히지 않는다)"
    docker run --rm --pull never --name "$RUNNER" "$IMG_COPY" sh -c 'for t in pg_dump pg_restore psql; do p=$(command -v $t || echo none); echo "$t | $p -> $(readlink -f "$p") | $($t --version 2>&1 | head -n 1)"; done; for t in pg_dump pg_restore; do ldd /usr/local/bin/$t | grep -c "not found" | sed "s/^/ldd_not_found $t | /"; done; echo "libpq | $(readlink -f "$(ldd /usr/local/bin/pg_dump | awk "/libpq/ {print \$3}")") | dpkg: $(dpkg-query -W -f "\${Package} \${Version}" libpq5 2>&1 | head -n 1)"' >"$TMP/copy.tools" 2>&1
    out "이미지 안의 도구(기본 사용자 10001):"
    show "$TMP/copy.tools" 8
    if grep -q "^pg_dump | /usr/local/bin/pg_dump" "$TMP/copy.tools" && [ -s "$TMP/need.txt" ]; then COPY_OK=yes; fi
  fi
  if [ "$COPY_OK" = yes ]; then
    measured "B-나-1: 18 이미지에서 바이너리 둘과 바탕에 없는 라이브러리를 옮겨 이미지를 지었고 그 안에 pg_dump 가 있다"
  else
    unmeasured "B-나-1: 이미지를 짓지 못했거나 ldd 의 목록을 읽지 못했다"
  fi
else
  unmeasured "B-나-1: 견줄 이미지가 없어 짓지 못했다"
fi
if [ "$COPY_OK" = yes ]; then
  b_method "나" "$IMG_COPY" "$V_BK_COPY" obu_b_copy
else
  unmeasured "B-나-2~4: 이미지가 없어 재지 못했다"
fi

# ---------------------------------------------------------------------------------------------
step "C0. compose 의 POSTGRES_USER 가 만드는 계정과 처음의 public 스키마(새 18 컨테이너)"
grep -n -E 'POSTGRES_(USER|DB): agent_os' "$COMPOSE" >"$TMP/c0.compose"
out "compose 파일의 줄:"
show "$TMP/c0.compose" 4
docker run --rm --pull never --name "$RUNNER" "$PG18_IMAGE" grep -n -E 'initdb --username|CREATE DATABASE' /usr/local/bin/docker-entrypoint.sh >"$TMP/c0.entry" 2>&1
out "18 이미지의 진입 스크립트(/usr/local/bin/docker-entrypoint.sh)에서 계정과 데이터베이스를 만드는 줄:"
show "$TMP/c0.entry" 4
up_pg "$PGCC" "$V_DBC" "$PWC" "$PG18_IMAGE"
if check_hardening "$PGCC"; then PGC_HARD=yes; else PGC_HARD=no; fi
qf "$PGCC" agent_os "$TMP/roles.sql" >"$TMP/c0.roles" 2>&1
out "pg_ 로 시작하지 않는 계정 전부와 데이터베이스의 주인:"
show "$TMP/c0.roles" 10
q "$PGCC" agent_os "CREATE ROLE obu_plain NOLOGIN" >"$TMP/c0.plain" 2>&1
out "견줄 보통 계정 obu_plain 만들기(권한 없음, 로그인 없음): 종료 코드 $?"
qf "$PGCC" agent_os "$TMP/schema_attrs.sql" >"$TMP/c0.attrs" 2>&1
out "agent_os 데이터베이스의 처음 public 스키마:"
show "$TMP/c0.attrs" 4
docker exec "$PGCC" createdb -U agent_os obu_c_ref >"$TMP/c0.create" 2>&1
qf "$PGCC" obu_c_ref "$TMP/schema_attrs.sql" >"$TMP/c0.attrs.ref" 2>&1
if cmp -s "$TMP/c0.attrs" "$TMP/c0.attrs.ref"; then
  out "createdb 로 만든 데이터베이스의 public 스키마가 agent_os 데이터베이스의 것과: 같다"
  CREATEDB_SAME=yes
else
  out "createdb 로 만든 데이터베이스의 public 스키마가 agent_os 데이터베이스의 것과: 다르다"
  show "$TMP/c0.attrs.ref" 4
  CREATEDB_SAME=no
fi
docker exec -i "$PGCC" pg_restore -U agent_os -d obu_c_ref <"$TMP/db18.dump" >"$TMP/c0.ref.out" 2>"$TMP/c0.ref.err"
ref_rc=$?
REF_DIGEST="$(digest "$PGCC" obu_c_ref)"
out "견줄 기준(빈 데이터베이스 obu_c_ref 에 덤프를 옵션 없이 복원): 종료 코드 $ref_rc"
cmp_tables "기준 데이터베이스의" "$REF_DIGEST"
ref_same=$?
docker exec "$PGCC" pg_dump -U agent_os -d obu_c_ref -s 2>"$TMP/c0.ref.s.err" | grep -v -E '^\\(un)?restrict ' >"$TMP/ref.schema.sql"
qf "$PGCC" obu_c_ref "$TMP/schema.sql" >"$TMP/ref.schema.out" 2>&1
if [ "$PGC_HARD" = yes ] && [ "$DUMP_OK" = yes ] && [ "$(lines "$TMP/c0.compose")" = "2" ] && grep -q '^role=agent_os ' "$TMP/c0.roles" \
  && grep -q '^schema_public=' "$TMP/c0.attrs" && [ $ref_rc -eq 0 ] && [ $ref_same -eq 0 ] && [ -s "$TMP/ref.schema.sql" ] \
  && schema_read "$TMP/ref.schema.out" && grep -q '^CREATE TABLE public.obu_items' "$TMP/ref.schema.sql"; then
  measured "C0: compose 와 같은 환경 변수로 띄운 새 서버에서 계정과 스키마를 읽었고, 견줄 기준 데이터베이스가 원본과 같다"
  C_OK=yes
else
  unmeasured "C0: 새 서버의 표지나 계정·스키마 읽기나 기준 데이터베이스가 맞지 않는다"
  C_OK=no
fi

if [ "$C_OK" = yes ]; then
  c_case 1 "덤프에 없는 표(홀로 선 표)가 있는 데이터베이스에 --clean --if-exists --single-transaction" plain --clean --if-exists --single-transaction
  c_case 2 "덤프에 없는 표가 덤프의 표를 외래 키로 가리킬 때 --clean --if-exists --single-transaction" fk --clean --if-exists --single-transaction
  c_case 3 "같은 상태에 --single-transaction 없이 --clean --if-exists" fk --clean --if-exists
else
  unmeasured "C1: 기준이 없어 재지 못했다"
fi

# ---------------------------------------------------------------------------------------------
step "C2. agent_os 데이터베이스에서 DROP SCHEMA public CASCADE; CREATE SCHEMA public; 뒤에 복원"
if [ "$C_OK" = yes ]; then
  c_prepare agent_os both
  printf '%s\n' 'DROP SCHEMA public CASCADE; CREATE SCHEMA public;' >"$TMP/c2.drop.sql"
  docker exec -i "$PGCC" psql -U agent_os -d agent_os -X -At -v ON_ERROR_STOP=1 -f - <"$TMP/c2.drop.sql" >"$TMP/c2.drop.out" 2>"$TMP/c2.drop.err"
  drop_rc=$?
  out "계정 agent_os 로 DROP SCHEMA public CASCADE; CREATE SCHEMA public; 종료 코드: $drop_rc. 출력:"
  show "$TMP/c2.drop.out" 3
  show "$TMP/c2.drop.err" 4
  out "그 직후 public 스키마에 든 것: $(q "$PGCC" agent_os "select count(*) from pg_class where relnamespace = 'public'::regnamespace" 2>&1) 개"
  qf "$PGCC" agent_os "$TMP/schema_attrs.sql" >"$TMP/c2.attrs.mid" 2>&1
  show "$TMP/c2.attrs.mid" 4
  docker exec -i "$PGCC" pg_restore -U agent_os -d agent_os --single-transaction <"$TMP/db18.dump" >"$TMP/c2.out" 2>"$TMP/c2.err"
  c2_rc=$?
  out "pg_restore -U agent_os -d agent_os --single-transaction 종료 코드: $c2_rc, 표준 오류 $(lines "$TMP/c2.err") 줄"
  show "$TMP/c2.err" 8
  C2_POST="$(digest "$PGCC" agent_os)"
  table_states "$C_PRE" "$C2_POST"
  qfl "$PGCC" agent_os "$TMP/extra_state.sql" >"$TMP/c2.post.extra" 2>/dev/null
  out "복원 뒤 덤프에 없는 표: $(tr '\n' ' ' <"$TMP/c2.post.extra")"
  qf "$PGCC" agent_os "$TMP/schema.sql" >"$TMP/c2.schema.out" 2>&1
  diff "$TMP/ref.schema.out" "$TMP/c2.schema.out" >"$TMP/c2.schema.diff" 2>&1
  out "표·칸·제약·색인·시퀀스의 줄($(lines "$TMP/c2.schema.out")줄, 기준 $(lines "$TMP/ref.schema.out")줄)이 기준 데이터베이스와: $(if [ -s "$TMP/c2.schema.diff" ]; then printf '다르다'; else printf '같다'; fi)"
  show "$TMP/c2.schema.diff" 8
  docker exec "$PGCC" pg_dump -U agent_os -d agent_os -s 2>"$TMP/c2.s.err" | grep -v -E '^\\(un)?restrict ' >"$TMP/c2.schema.sql"
  diff "$TMP/ref.schema.sql" "$TMP/c2.schema.sql" >"$TMP/c2.dump.diff" 2>&1
  out "pg_dump -s 의 출력($(lines "$TMP/c2.schema.sql")줄, 기준 $(lines "$TMP/ref.schema.sql")줄. \\restrict 줄은 뺐다)이 기준 데이터베이스와 다른 줄: $(grep -c '^[<>]' "$TMP/c2.dump.diff") 줄. 그 가운데 주석과 빈 줄이 아닌 것(< 는 기준에만, > 는 여기에만 있다):"
  grep -E '^[<>] [^-]' "$TMP/c2.dump.diff" >"$TMP/c2.dump.diff.stmts"
  show "$TMP/c2.dump.diff.stmts" 12
  qf "$PGCC" agent_os "$TMP/schema_attrs.sql" >"$TMP/c2.attrs" 2>&1
  out "복원 뒤 public 스키마(처음에는 $(val "$TMP/c0.attrs" schema_public)):"
  show "$TMP/c2.attrs" 4
  client "$PG18_IMAGE" "$PWC" "$TMP/c2.rw.out" "$TMP/c2.rw.err" psql -h "$PGCC" -U agent_os -d agent_os -X -At -q -v ON_ERROR_STOP=1 -f - <"$TMP/rw.sql"
  out "다른 컨테이너에서 TCP 와 비밀번호로 계정 agent_os 가 읽고 쓰기(종료 코드 $?): $(tr '\n' ' ' <"$TMP/c2.rw.out")"
  show "$TMP/c2.rw.err" 4
  if [ $C_BASE_RC -eq 0 ] && [ $C_MUT_RC -eq 0 ] && [ $C_EXTRA_RC -eq 0 ] && pre_differs "$C_PRE" \
    && grep -q '^extra_plain=있다' "$TMP/c.pre.extra" && grep -q '^extra_fk=있다' "$TMP/c.pre.extra" \
    && [ $drop_rc -eq 0 ] && grep -q '^schema_public=' "$TMP/c2.attrs.mid" && [ "$CREATEDB_SAME" = yes ] \
    && { { [ $c2_rc -ne 0 ] && tool_diag pg_restore "$TMP/c2.err"; } \
      || { [ $c2_rc -eq 0 ] && schema_clean "$TMP/c2.schema.out" && [ -s "$TMP/c2.schema.sql" ] && grep -q '^conn|agent_os|true|agent_os$' "$TMP/c2.rw.out"; }; }; then
    measured "C2: 표 넷이 덤프와 다르고 덤프에 없는 표 둘이 있던 agent_os 데이터베이스에서 스키마를 지우고 다시 만든 뒤 복원했다"
  else
    unmeasured "C2: 복원 전 상태를 만들지 못했거나, 스키마를 지우지 못했거나, 복원 뒤의 모양을 오류 없이 읽지 못했거나, TCP 로 붙지 못했다"
    show "$TMP/c.base.err" 5
    show "$TMP/c.mut.err" 5
    show "$TMP/c.extra.err" 5
  fi

  step "C3. (덤) 스키마의 주인·권한·설명을 처음 값으로 되돌리는 세 문장을 돌린 뒤"
  docker exec -i "$PGCC" psql -U agent_os -d agent_os -X -At -v ON_ERROR_STOP=1 -f - <"$TMP/fix_schema.sql" >"$TMP/c3.out" 2>"$TMP/c3.err"
  c3_rc=$?
  out "ALTER SCHEMA public OWNER TO pg_database_owner; GRANT USAGE ON SCHEMA public TO PUBLIC; COMMENT ON SCHEMA public IS 'standard public schema'; 종료 코드: $c3_rc"
  show "$TMP/c3.err" 4
  qf "$PGCC" agent_os "$TMP/schema_attrs.sql" >"$TMP/c3.attrs" 2>&1
  show "$TMP/c3.attrs" 4
  out "public 스키마의 주인·권한·설명과 두 계정의 권한이 처음과: $(if cmp -s "$TMP/c0.attrs" "$TMP/c3.attrs"; then printf '같다'; else printf '다르다'; fi)"
  docker exec "$PGCC" pg_dump -U agent_os -d agent_os -s 2>"$TMP/c3.s.err" | grep -v -E '^\\(un)?restrict ' >"$TMP/c3.schema.sql"
  diff "$TMP/ref.schema.sql" "$TMP/c3.schema.sql" >"$TMP/c3.dump.diff" 2>&1
  out "pg_dump -s 의 출력이 기준 데이터베이스와 다른 줄: $(grep -c '^[<>]' "$TMP/c3.dump.diff") 줄"
  show "$TMP/c3.dump.diff" 12
  if [ $c3_rc -eq 0 ] && [ -s "$TMP/c2.dump.diff" ] && ! cmp -s "$TMP/c0.attrs" "$TMP/c2.attrs"; then
    measured "C3: 세 문장을 돌리기 전에는 스키마가 처음과 달랐다(C2)"
  else
    unmeasured "C3: 세 문장이 실패했거나, 돌리기 전에 이미 처음과 같아 무엇을 되돌렸는지 가를 수 없다"
  fi
else
  unmeasured "C2: 기준이 없어 재지 못했다"
fi

# ---------------------------------------------------------------------------------------------
step "D0. 견줄 이미지 둘 더 짓기(폴더가 없는 이미지, 폴더가 root 소유인 이미지)"
build "$IMG_NODIR" "$TMP/nodir.Dockerfile" "$TMP/build.nodir.log" --build-arg BASE="$BASE_IMAGE"
nodir_rc=$?
build "$IMG_ROOTDIR" "$TMP/rootdir.Dockerfile" "$TMP/build.rootdir.log" --build-arg BASE="$BASE_IMAGE"
rootdir_rc=$?
DIR_OWN="$(image_dir "$IMG_BASE" /data/backups)"
DIR_NODIR="$(image_dir "$IMG_NODIR" /data/backups)"
DIR_ROOTDIR="$(image_dir "$IMG_ROOTDIR" /data/backups)"
out "볼륨 없이 본 /data/backups: 10001 소유로 만든 이미지 [$DIR_OWN], 폴더가 없는 이미지 [$DIR_NODIR], root 소유로 만든 이미지 [$DIR_ROOTDIR]"
out "볼륨 없이 본 /data/traces(지금의 런타임 이미지와 같은 줄로 만든 것): [$(image_dir "$IMG_NODIR" /data/traces)]"
D_OK=no
if [ "$BASE_OK" = yes ] && [ $nodir_rc -eq 0 ] && [ $rootdir_rc -eq 0 ] && [ "$DIR_OWN" = "10001:10001 755" ] && [ "$DIR_ROOTDIR" = "0:0 755" ] \
  && printf '%s' "$DIR_NODIR" | grep -q 'No such file or directory'; then
  D_OK=yes
  measured "D0: 세 이미지의 /data/backups 가 차례로 10001 소유, 없음, root 소유다"
else
  unmeasured "D0: 견줄 이미지를 짓지 못했거나 폴더의 상태가 뜻한 것과 다르다"
fi

if [ "$D_OK" = yes ]; then
  step "D1. 폴더를 10001 소유로 만든 이미지에 새 이름 있는 볼륨을 처음 붙이기"
  docker volume create "$V_D1" >/dev/null
  d_check "$TMP/d1.out" "$IMG_BASE" "$V_D1"
  out "docker run 종료 코드 $?:"
  show "$TMP/d1.out" 6
  show "$TMP/d1.out.err" 4
  d_check "$TMP/d1b.out" "$IMG_BASE" "$V_D1"
  out "같은 볼륨을 한 번 더 붙이면(앞에서 쓴 파일이 남았는지): dir=$(val "$TMP/d1b.out" dir), $(docker run --rm --pull never --name "$RUNNER" -v "$V_D1":/data/backups "$IMG_BASE" sh -c 'stat -c "%n %u:%g" /data/backups/obu-probe-write-check' 2>&1 | tr -d '\r')"
  if d_marks "$TMP/d1.out" && [ -z "$(val "$TMP/d1.out" entries)" ]; then
    measured "D1: 빈 새 볼륨을 uid 10001·읽기 전용 루트의 컨테이너에 붙여 소유를 읽고 쓰기를 해 봤다"
  else
    unmeasured "D1: 컨테이너의 표지가 없거나 볼륨이 비어 있지 않았다"
  fi

  step "D2. 이미 쓰던 배포를 올릴 때: 트레이스 볼륨은 이미 있고 /data/backups 볼륨만 새로 생긴다(compose)"
  mkdir -p "$TMP/d"
  cat >"$TMP/d/v1.yaml" <<EOF
name: $D_PROJECT
services:
  serve:
    image: $IMG_NODIR
    pull_policy: never
    init: true
    command: ["sleep", "900"]
    read_only: true
    cap_drop: [ALL]
    security_opt: ["no-new-privileges:true"]
    volumes:
      - traces:/data/traces
volumes:
  traces: {}
networks:
  default:
    enable_ipv6: false
EOF
  cat >"$TMP/d/v2.yaml" <<EOF
name: $D_PROJECT
services:
  serve:
    image: $IMG_BASE
    pull_policy: never
    init: true
    command: ["sleep", "900"]
    read_only: true
    cap_drop: [ALL]
    security_opt: ["no-new-privileges:true"]
    volumes:
      - traces:/data/traces
      - backups:/data/backups
volumes:
  traces: {}
  backups: {}
networks:
  default:
    enable_ipv6: false
EOF
  (cd "$TMP/d" && docker compose -f - up -d <"$TMP/d/v1.yaml") >"$TMP/d2.up1.out" 2>&1
  up1_rc=$?
  docker exec "$D_CONTAINER" sh -c 'printf "{\"run_id\":\"obu-probe-old\"}\n" > /data/traces/obu-probe-old.jsonl; echo "old_write=rc $?"; ls -d /data/backups 2>&1' >"$TMP/d2.old.out" 2>&1
  OLD_IMG="$(docker inspect --format '{{.Config.Image}}' "$D_CONTAINER" 2>/dev/null | tr -d '\r')"
  docker volume inspect "${D_PROJECT}_traces" >/dev/null 2>&1
  tr_exists=$?
  docker volume inspect "${D_PROJECT}_backups" >/dev/null 2>&1
  bk_exists=$?
  out "옛 판 띄우기(이미지 $OLD_IMG, /data/backups 가 없다): compose up 종료 코드 $up1_rc. 트레이스 볼륨에 파일 쓰기와 /data/backups: $(tr '\n' ' ' <"$TMP/d2.old.out")"
  out "올리기 전 볼륨: ${D_PROJECT}_traces 있음(종료 코드 $tr_exists), ${D_PROJECT}_backups 없음(종료 코드 $bk_exists)"
  if [ $up1_rc -ne 0 ]; then show "$TMP/d2.up1.out" 12; fi
  (cd "$TMP/d" && docker compose -f - up -d -t 2 <"$TMP/d/v2.yaml") >"$TMP/d2.up2.out" 2>&1
  up2_rc=$?
  NEW_IMG="$(docker inspect --format '{{.Config.Image}}' "$D_CONTAINER" 2>/dev/null | tr -d '\r')"
  out "새 판으로 올리기(compose 파일의 이미지를 바꾸고 볼륨 backups 를 더했다): compose up 종료 코드 $up2_rc, 컨테이너의 이미지 $NEW_IMG"
  grep -E 'Volume|Container' "$TMP/d2.up2.out" | tr -d '\r' | awk '!seen[$0]++' >"$TMP/d2.up2.pick"
  show "$TMP/d2.up2.pick" 8
  docker exec -i "$D_CONTAINER" sh -s <"$TMP/d_check.sh" >"$TMP/d2.out" 2>"$TMP/d2.out.err"
  out "올린 뒤 컨테이너 안(docker exec 종료 코드 $?):"
  show "$TMP/d2.out" 9
  show "$TMP/d2.out.err" 4
  out "컨테이너 설정: $(docker inspect --format 'user={{.Config.User}} read_only={{.HostConfig.ReadonlyRootfs}} cap_drop={{json .HostConfig.CapDrop}} mounts={{range .Mounts}}{{.Name}}:{{.Destination}} {{end}}' "$D_CONTAINER" 2>&1 | tr -d '\r')"
  if [ $up1_rc -eq 0 ] && [ $up2_rc -eq 0 ] && [ "$OLD_IMG" = "$IMG_NODIR" ] && [ "$NEW_IMG" = "$IMG_BASE" ] \
    && [ $tr_exists -eq 0 ] && [ $bk_exists -ne 0 ] && grep -q '^old_write=rc 0' "$TMP/d2.old.out" \
    && d_marks "$TMP/d2.out" && grep -q '^traces_old=10001:10001 ' "$TMP/d2.out"; then
    measured "D2: 트레이스 볼륨에 옛 판이 쓴 파일이 남은 채 새 판이 떴고, backups 볼륨은 올릴 때 처음 생겼다"
  else
    unmeasured "D2: 옛 판이나 새 판이 뜨지 않았거나 볼륨의 앞뒤 상태가 뜻한 것과 다르다"
    show "$TMP/d2.up2.out" 12
  fi
  (cd "$TMP/d" && docker compose -f - down -v -t 2 <"$TMP/d/v2.yaml") >"$TMP/d2.down.out" 2>&1

  step "D3. 대조군: 이미지에 폴더가 없을 때 새 볼륨을 붙이기"
  docker volume create "$V_D3" >/dev/null
  d_check "$TMP/d3.out" "$IMG_NODIR" "$V_D3"
  out "docker run 종료 코드 $?:"
  show "$TMP/d3.out" 6
  show "$TMP/d3.out.err" 4
  d_check "$TMP/d3b.out" "$IMG_BASE" "$V_D3"
  out "빈 채로 남은 그 볼륨을 폴더가 10001 소유인 이미지에 다시 붙이면(docker run 종료 코드 $?):"
  show "$TMP/d3b.out" 6
  if d_marks "$TMP/d3.out" && d_marks "$TMP/d3b.out" && [ -z "$(val "$TMP/d3.out" entries)" ] && [ -z "$(val "$TMP/d3b.out" entries)" ]; then
    measured "D3: 폴더가 없는 이미지에 빈 새 볼륨을 붙였고, 빈 채인 그 볼륨을 폴더가 있는 이미지에 다시 붙였다"
  else
    unmeasured "D3: 컨테이너의 표지가 없거나 볼륨이 비어 있지 않았다"
  fi

  step "D4. 대조군: 이미지의 폴더가 root 소유일 때 새 볼륨을 붙이기"
  docker volume create "$V_D4" >/dev/null
  d_check "$TMP/d4.out" "$IMG_ROOTDIR" "$V_D4"
  out "docker run 종료 코드 $?:"
  show "$TMP/d4.out" 6
  show "$TMP/d4.out.err" 4
  if d_marks "$TMP/d4.out" && [ -z "$(val "$TMP/d4.out" entries)" ]; then
    measured "D4: 폴더가 root 소유인 이미지에 빈 새 볼륨을 붙였다"
  else
    unmeasured "D4: 컨테이너의 표지가 없거나 볼륨이 비어 있지 않았다"
  fi

  step "D5. 대조군: root 가 먼저 파일을 쓴 볼륨을 폴더가 10001 소유인 이미지에 붙이기"
  docker volume create "$V_D5" >/dev/null
  docker run --rm --pull never --name "$RUNNER" --user 0 -v "$V_D5":/obu-prefill "$IMG_BASE" sh -c 'id -u; printf "root 가 쓴 파일\n" > /obu-prefill/obu-probe-root-file; stat -c "%n %u:%g" /obu-prefill /obu-prefill/obu-probe-root-file' >"$TMP/d5.pre.out" 2>&1
  out "미리 쓰기(이미지에 없는 경로 /obu-prefill 에 붙여 uid 0 으로): $(tr '\n' ' ' <"$TMP/d5.pre.out")"
  d_check "$TMP/d5.out" "$IMG_BASE" "$V_D5"
  out "docker run 종료 코드 $?:"
  show "$TMP/d5.out" 6
  show "$TMP/d5.out.err" 4
  if d_marks "$TMP/d5.out" && grep -q '^0$' "$TMP/d5.pre.out" && grep -q '^/obu-prefill/obu-probe-root-file 0:0$' "$TMP/d5.pre.out" \
    && [ "$(val "$TMP/d5.out" entries)" = "obu-probe-root-file " ]; then
    measured "D5: root 소유의 파일 하나가 든 볼륨을 폴더가 10001 소유인 이미지에 붙였다"
  else
    unmeasured "D5: 미리 쓴 파일이 없거나 컨테이너의 표지가 없다"
  fi
else
  unmeasured "D1~D5: 견줄 이미지가 없어 재지 못했다"
fi

# ---------------------------------------------------------------------------------------------
step "E. (덤) 18 이 쓰던 볼륨에 19 이미지를 그대로 붙이면"
docker exec "$PG18C" sh -c 'ls /var/lib/postgresql | tr "\n" " "; echo; cat /var/lib/postgresql/18/docker/PG_VERSION' >"$TMP/e.pre.out" 2>&1
out "멈추기 전 18 컨테이너의 /var/lib/postgresql 과 18/docker/PG_VERSION: $(tr '\n' ' ' <"$TMP/e.pre.out")"
E_SRC="$(digest "$PG18C" agent_os)"
docker stop -t 60 "$PG18C" >/dev/null 2>&1
out "18 컨테이너 멈춤: 종료 코드 $?, 컨테이너의 끝 코드 $(docker inspect --format '{{.State.ExitCode}}' "$PG18C" 2>/dev/null | tr -d '\r')"
docker rm -f "$PG18C" >/dev/null 2>&1
start_pg "$PGEC" "$V_DB18" "$PWE" "$PG19_IMAGE"
wait_ready "$PGEC"
e_ready=$?
E_STATE="$(docker inspect --format '{{.State.Status}} exit={{.State.ExitCode}}' "$PGEC" 2>/dev/null | tr -d '\r')"
E_IMAGE="$(docker inspect --format '{{.Config.Image}}' "$PGEC" 2>/dev/null | tr -d '\r')"
out "같은 볼륨에 19 이미지를 같은 설정으로 띄우기: 준비 종료 코드 $e_ready (0 준비됨, 1 시간 초과, 2 컨테이너가 죽음), 컨테이너 상태 $E_STATE"
# docker logs 가 실패하면(컨테이너가 없다) 그 오류 줄이 로그처럼 남는다. 그래서 종료 코드를 따로 받는다.
docker logs "$PGEC" >"$TMP/e.log.raw" 2>&1
e_logs_rc=$?
tr -d '\r' <"$TMP/e.log.raw" | grep -v '^[[:space:]]*$' >"$TMP/e.log"
out "컨테이너 로그(docker logs 종료 코드 $e_logs_rc, 빈 줄을 뺀 $(lines "$TMP/e.log") 줄 가운데 스물까지):"
show "$TMP/e.log" 20
if [ $e_ready -eq 0 ]; then
  docker exec "$PGEC" sh -c 'ls /var/lib/postgresql | tr "\n" " "; echo; for d in /var/lib/postgresql/*/docker; do echo "$d PG_VERSION=$(cat "$d/PG_VERSION")"; done' >"$TMP/e.post.out" 2>&1
  out "띄운 뒤 볼륨: $(tr '\n' ' ' <"$TMP/e.post.out")"
  out "19 서버의 판 번호 $(q "$PGEC" agent_os "show server_version_num" 2>&1), 데이터 폴더 $(q "$PGEC" agent_os "show data_directory" 2>&1), public 스키마에 든 것 $(q "$PGEC" agent_os "select count(*) from pg_class where relnamespace = 'public'::regnamespace" 2>&1) 개, obu_ 표 $(q "$PGEC" agent_os "select count(*) from pg_class where relname like 'obu\\_%' and relkind = 'r'" 2>&1) 개"
fi
docker stop -t 60 "$PGEC" >/dev/null 2>&1
docker rm -f "$PGEC" >/dev/null 2>&1
start_pg "$PG18C" "$V_DB18" "$PW18" "$PG18_IMAGE"
wait_ready "$PG18C"
e_back=$?
E_BACK="$(digest "$PG18C" agent_os)"
out "그 뒤 같은 볼륨에 18 이미지를 다시 띄우기: 준비 종료 코드 $e_back, 판 번호 $(q "$PG18C" agent_os "show server_version_num" 2>&1)"
if [ -n "$E_BACK" ] && [ "$E_BACK" = "$E_SRC" ]; then
  out "18 의 표 넷이 19 를 붙이기 전과: 같다"
else
  out "18 의 표 넷이 19 를 붙이기 전과: 다르다"
fi
if [ "$(tr -d ' \n' <"$TMP/e.pre.out")" = "1818" ] && [ -n "$E_SRC" ] && [ "$E_SRC" = "$SRC_DIGEST" ] && [ -n "$E_STATE" ] \
  && [ "$E_IMAGE" = "$PG19_IMAGE" ] && { [ $e_ready -eq 0 ] || { [ $e_logs_rc -eq 0 ] && [ -s "$TMP/e.log" ]; }; }; then
  measured "E: 18 의 데이터 폴더만 있던 볼륨에 19 이미지의 컨테이너를 붙였다"
else
  unmeasured "E: 붙이기 전 볼륨의 상태를 읽지 못했거나, 19 폴더가 이미 있었거나, 19 이미지의 컨테이너가 떴다는 표지(준비됨, 또는 docker logs 가 0 으로 끝나며 낸 비지 않은 로그)가 없다"
fi

# ---------------------------------------------------------------------------------------------
step "끝. 정리와 남은 자원"
cleanup
# 조회가 실패하면 결과가 비어 "남은 것 없음"으로 읽힌다. 그래서 조회마다 종료 코드를 따로 받는다.
LEFT_RC=0
LEFT_C="$(docker ps -a --filter "name=$P-" --format '{{.Names}}')" || LEFT_RC=1
LEFT_V="$(docker volume ls --filter "name=$P-" --format '{{.Name}}')" || LEFT_RC=1
LEFT_N="$(docker network ls --filter "name=$P-" --format '{{.Name}}')" || LEFT_RC=1
LEFT_I="$(docker images --filter "reference=$P-*" --format '{{.Repository}}:{{.Tag}}')" || LEFT_RC=1
LEFT_C="$(printf '%s' "$LEFT_C" | tr -d '\r' | tr '\n' ' ')"
LEFT_V="$(printf '%s' "$LEFT_V" | tr -d '\r' | tr '\n' ' ')"
LEFT_N="$(printf '%s' "$LEFT_N" | tr -d '\r' | tr '\n' ' ')"
LEFT_I="$(printf '%s' "$LEFT_I" | tr -d '\r' | tr '\n' ' ')"
out "남은 컨테이너: [$LEFT_C]"
out "남은 볼륨: [$LEFT_V]"
out "남은 네트워크: [$LEFT_N]"
out "남은 이미지: [$LEFT_I]"
out "남은 자원을 묻는 docker 조회 넷: $(if [ $LEFT_RC -eq 0 ]; then printf '모두 0 으로 끝났다'; else printf '실패한 것이 있다'; fi)"
out "측정인 단계 $MEASURED 개, 측정이 아닌 단계 $UNMEASURED 개, 걸린 시간 ${SECONDS}초"
if [ $UNMEASURED -ne 0 ] || [ $LEFT_RC -ne 0 ] || [ -n "$LEFT_C$LEFT_V$LEFT_N$LEFT_I" ]; then
  exit 1
fi
exit 0
