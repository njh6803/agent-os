#!/usr/bin/env bash
# backup_roundtrip/probe.sh
#
# 무엇을 재는가
#   단독 배포(deploy/standalone/compose.yaml)에 이미 든 이미지 둘만으로 데이터베이스와 파일 볼륨의
#   백업과 복원이 되는지. 새 이미지를 받지 않는다(모든 docker run 에 --pull never).
#   A. PostgreSQL: compose 의 postgres 서비스와 같은 설정(uid 999, 읽기 전용 루트, 권한 모두 빼기,
#      no-new-privileges, /var/run/postgresql tmpfs, 이름 있는 볼륨)으로 띄운 컨테이너에서
#      pg_dump(표준 출력)와 pg_restore(표준 입력)가 도는지, 복원이 계정 비밀번호를 바꾸는지,
#      같은 이름의 표가 이미 있을 때 pg_restore 가 어떻게 끝나는지.
#   B. 파일 볼륨: serve 이미지의 tar 로 /app/plugins 와 /data/traces 볼륨을 표준 출력으로 묶고,
#      새 볼륨에 세 가지 길로 풀었을 때 소유와 쓰기 권한이 어떻게 되는지.
#   C. Docker, Compose, 두 이미지의 판.
#
# 어떻게 읽는가
#   단계마다 재려는 상황이 실제로 났다는 표지(읽기 전용 루트가 걸려 있었다, 덤프에 표 둘이 들었다,
#   복원 전의 표가 덤프와 달랐다 등)를 보고 "[측정]"이나 "[측정 아님]"을 찍는다. 결과(종료 코드,
#   오류 줄, 소유)는 본 대로 찍을 뿐 기대와 맞추지 않는다. "[측정 아님]"이 하나라도 있거나 끝에
#   obu-probe- 자원이 남으면 종료 코드가 1이다.
#
# 다시 돌 때 필요한 것
#   Docker 데몬, 이 PC에 이미 있는 이미지 둘(postgres:18, agent-os-e2e/agent-os-runtime:0.1.0-rc.1.
#   다른 태그로 재려면 환경 변수 OBU_PG_IMAGE, OBU_RT_IMAGE). Git Bash 나 리눅스의 bash.
#   호스트 포트를 발행하지 않는다. 만드는 자원의 이름은 모두 obu-probe- 로 시작하고, 시작할 때와
#   끝날 때 이 스크립트가 쓰는 그 이름들만 지운다. 그래서 이 프로브 둘을 같은 Docker 에서 한꺼번에
#   돌리면 서로의 자원을 지운다. 덤프와 tar 는 mktemp -d 의 임시 폴더에 두었다가 지운다.
#
# 쓰는 법: bash .scratch/ops-backup-upgrade/probes/backup_roundtrip/probe.sh

export MSYS_NO_PATHCONV=1
set -u

PG_IMAGE="${OBU_PG_IMAGE:-postgres:18}"
RT_IMAGE="${OBU_RT_IMAGE:-agent-os-e2e/agent-os-runtime:0.1.0-rc.1}"

HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../../../.." && pwd)"
COMPOSE="$REPO/deploy/standalone/compose.yaml"

NET=obu-probe-net
PG1=obu-probe-pg1
PG2=obu-probe-pg2
RUNNER=obu-probe-run
V_DB1=obu-probe-db1
V_DB2=obu-probe-db2
V_PSRC=obu-probe-plugins-src
V_PA=obu-probe-plugins-a
V_PB=obu-probe-plugins-b
V_PC=obu-probe-plugins-c
V_TSRC=obu-probe-traces-src
V_TA=obu-probe-traces-a
ALL_CONTAINERS="$PG1 $PG2 $RUNNER"
ALL_VOLUMES="$V_DB1 $V_DB2 $V_PSRC $V_PA $V_PB $V_PC $V_TSRC $V_TA"

KO='한글 문자열 가나다'
BYTEA_HEX='00ff10804e554c00'

TMP=""
MEASURED=0
UNMEASURED=0
TCP_VERDICT=""
A3_PRE=""
AFTER_READ=no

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
# tool_diag <도구 이름> <표준 오류 파일>: 그 도구가 스스로 찍은 진단 줄("pg_dump: …", "tar: …")이 있으면 0. docker 가
# 명령을 띄우지 못한 실패(컨테이너가 없다, 실행 파일이 없다)는 이 줄을 남기지 않는다. 그래서 0 이 아닌 종료 코드만으로는
# 도구가 돌았다고 세지 않고 이 줄을 함께 본다. 공유 라이브러리를 읽지 못해 도구가 시작하지 못하면 동적 링커가 도구의
# 이름을 머리에 달아 "pg_dump: error while loading shared libraries: …"를 찍는다. 그 줄이 있는 파일은 세지 않는다.
tool_diag() { grep -q "^$1: " "$2" && ! grep -q "^$1: error while loading shared libraries: " "$2"; }

remove_resources() {
  local x
  for x in $ALL_CONTAINERS; do docker rm -f -v "$x" >/dev/null 2>&1; done
  for x in $ALL_VOLUMES; do docker volume rm -f "$x" >/dev/null 2>&1; done
  docker network rm "$NET" >/dev/null 2>&1
}
cleanup() {
  remove_resources
  if [ -n "$TMP" ] && [ -f "$TMP/.obu-probe-tmp" ]; then rm -rf "$TMP"; fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM

randhex() { head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n'; }

# q <컨테이너> <데이터베이스> <SQL>: SQL 을 표준 입력으로 넘겨 값만 받는다(유닉스 소켓, 비밀번호 없음).
q() {
  printf '%s\n' "$3" >"$TMP/q.sql"
  docker exec -i "$1" psql -U agent_os -d "$2" -X -At -v ON_ERROR_STOP=1 -f - <"$TMP/q.sql"
}
# qf <컨테이너> <데이터베이스> <SQL 파일>
qf() {
  docker exec -i "$1" psql -U agent_os -d "$2" -X -At -v ON_ERROR_STOP=1 -f - <"$3"
}

# start_pg <컨테이너> <볼륨> <비밀번호>: compose 의 postgres 서비스와 같은 설정. 포트는 발행하지 않는다.
start_pg() {
  docker volume create "$2" >/dev/null
  POSTGRES_PASSWORD="$3" docker run -d --pull never --name "$1" --network "$NET" \
    --user 999:999 --init --read-only --cap-drop ALL --security-opt no-new-privileges:true \
    --tmpfs /var/run/postgresql \
    -e POSTGRES_USER=agent_os -e POSTGRES_DB=agent_os -e POSTGRES_PASSWORD \
    -v "$2":/var/lib/postgresql "$PG_IMAGE" >/dev/null
}

# wait_ready <컨테이너>: compose 의 healthcheck 와 같은 물음(TCP 127.0.0.1)이 0을 낼 때까지. 0 준비, 1 시간 초과, 2 컨테이너가 죽음.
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

# check_hardening <컨테이너>: 읽기 전용 루트와 권한 빼기가 실제로 걸려 있다는 표지. 모두 있으면 0.
check_hardening() {
  local insp rc ok=0
  insp="$(docker inspect --format 'user={{.Config.User}} read_only={{.HostConfig.ReadonlyRootfs}} cap_drop={{json .HostConfig.CapDrop}} security_opt={{json .HostConfig.SecurityOpt}} tmpfs={{json .HostConfig.Tmpfs}} init={{.HostConfig.Init}} ports={{json .HostConfig.PortBindings}}' "$1" | tr -d '\r')"
  out "$1 설정: $insp"
  docker exec "$1" touch /obu-probe-rootfs-check >"$TMP/ro.out" 2>"$TMP/ro.err"
  rc=$?
  out "$1 루트(/)에 파일 쓰기: 종료 코드 $rc, $(tail -n 1 "$TMP/ro.err")"
  docker exec "$1" touch /tmp/obu-probe-tmp-check >"$TMP/ro.out" 2>"$TMP/rotmp.err"
  rc=$?
  out "$1 /tmp 에 파일 쓰기: 종료 코드 $rc, $(tail -n 1 "$TMP/rotmp.err")"
  docker exec "$1" sh -c 'echo "uid=$(id -u) gid=$(id -g)"; grep -E "^(CapPrm|CapEff|CapBnd|NoNewPrivs):" /proc/self/status' >"$TMP/caps.out" 2>&1
  out "$1 안의 프로세스: $(tr '\t\n' '  ' <"$TMP/caps.out")"
  case "$insp" in
    *'user=999:999 read_only=true cap_drop=["ALL"]'*) ;;
    *) ok=1 ;;
  esac
  grep -q 'Read-only file system' "$TMP/ro.err" || ok=1
  grep -q 'Read-only file system' "$TMP/rotmp.err" || ok=1
  grep -q '^uid=999 gid=999' "$TMP/caps.out" || ok=1
  grep -Eq '^CapBnd:[[:space:]]*0000000000000000' "$TMP/caps.out" || ok=1
  grep -Eq '^NoNewPrivs:[[:space:]]*1' "$TMP/caps.out" || ok=1
  return $ok
}

# tcp_report <이름표> <호스트> <비밀번호>: 같은 네트워크의 다른 컨테이너에서 TCP 로 붙어 본다. 결과는 TCP_VERDICT.
tcp_report() {
  local rc
  PGPASSWORD="$3" docker run --rm -i --pull never --name "$RUNNER" --network "$NET" \
    -e PGPASSWORD -e PGCONNECT_TIMEOUT=15 "$PG_IMAGE" \
    psql -h "$2" -U agent_os -d agent_os -X -At -v ON_ERROR_STOP=1 -f - <"$TMP/tcp.sql" >"$TMP/tcp.out" 2>"$TMP/tcp.err"
  rc=$?
  if [ $rc -eq 0 ] && grep -q '^tcp-ok|agent_os|t$' "$TMP/tcp.out"; then
    TCP_VERDICT="붙었다"
  elif grep -q 'password authentication failed for user "agent_os"' "$TMP/tcp.err"; then
    TCP_VERDICT="거절됐다"
  else
    TCP_VERDICT="알 수 없음"
  fi
  out "$1: 종료 코드 $rc, $TCP_VERDICT $(tail -n 1 "$TMP/tcp.err")"
}

# table_state <items|log> <복원 뒤 다이제스트>: 덤프와 같은지, 복원 전 상태 그대로인지.
table_state() {
  local s p t c
  s="$(printf '%s\n' "$SRC_DIGEST" | grep "^$1=")"
  p="$(printf '%s\n' "$A3_PRE" | grep "^$1=")"
  t="$(printf '%s\n' "$2" | grep "^$1=")"
  c="${t#*=}"
  c="${c%%:*}"
  if [ -z "$t" ]; then
    printf '읽지 못했다'
  elif [ "$t" = "$s" ]; then
    printf '덤프와 같다(%s줄)' "$c"
  elif [ "$t" = "$p" ]; then
    printf '복원 전 상태 그대로다(%s줄)' "$c"
  else
    printf '덤프와도 복원 전과도 다르다(%s줄)' "$c"
  fi
}

# a3_case <번호> <이름표> [pg_restore 옵션...]
a3_case() {
  local n="$1" label="$2" db rc base_rc mut_rc post errs
  shift 2
  db="obu_a3_$n"
  step "A3-$n. 같은 이름의 표가 이미 있는 데이터베이스에 pg_restore ($label)"
  docker exec "$PG2" createdb -U agent_os "$db" >"$TMP/a3.create.out" 2>&1
  docker exec -i "$PG2" pg_restore -U agent_os -d "$db" <"$TMP/db.dump" >"$TMP/a3.base.out" 2>"$TMP/a3.base.err"
  base_rc=$?
  qf "$PG2" "$db" "$TMP/mutate.sql" >"$TMP/a3.mut.out" 2>"$TMP/a3.mut.err"
  mut_rc=$?
  A3_PRE="$(qf "$PG2" "$db" "$TMP/digest.sql" 2>/dev/null)"
  out "복원 전: 표 둘을 덤프로 먼저 만들고(종료 코드 $base_rc) 줄을 바꾸고 더했다(종료 코드 $mut_rc)"
  docker exec -i "$PG2" pg_restore -U agent_os -d "$db" "$@" <"$TMP/db.dump" >"$TMP/a3.out" 2>"$TMP/a3.err"
  rc=$?
  post="$(qf "$PG2" "$db" "$TMP/digest.sql" 2>/dev/null)"
  errs="$(grep -c 'pg_restore: error:' "$TMP/a3.err")"
  out "pg_restore 종료 코드: $rc"
  out "오류 줄(pg_restore: error:) 수: $errs"
  out "오류 줄 전부(여덟까지):"
  grep 'pg_restore: error:' "$TMP/a3.err" >"$TMP/a3.errlines"
  show "$TMP/a3.errlines" 8
  out "표준 오류의 마지막 줄(빈 줄은 건너뛴다): $(grep -v '^[[:space:]]*$' "$TMP/a3.err" | tail -n 1)"
  out "복원 뒤 obu_items: $(table_state items "$post")"
  out "복원 뒤 obu_log: $(table_state log "$post")"
  if [ $base_rc -eq 0 ] && [ $mut_rc -eq 0 ] \
    && [ -n "$(printf '%s\n' "$A3_PRE" | grep '^items=')" ] \
    && [ "$(printf '%s\n' "$A3_PRE" | grep '^items=')" != "$(printf '%s\n' "$SRC_DIGEST" | grep '^items=')" ] \
    && [ "$(printf '%s\n' "$A3_PRE" | grep '^log=')" != "$(printf '%s\n' "$SRC_DIGEST" | grep '^log=')" ] \
    && { [ $rc -eq 0 ] || tool_diag pg_restore "$TMP/a3.err"; }; then
    measured "A3-$n: 복원 전에 같은 이름의 표 둘이 있었고 둘 다 덤프와 달랐다"
  else
    unmeasured "A3-$n: 복원 전 상태를 만들지 못했거나 pg_restore 가 돌았다는 표지(0 으로 끝남, 또는 진단 줄)가 없다"
    show "$TMP/a3.base.err" 5
    show "$TMP/a3.mut.err" 5
  fi
}

# rt ...: serve 이미지로 한 번 돌고 지워지는 컨테이너.
rt() { docker run --rm --pull never --name "$RUNNER" "$@"; }

# manifest <볼륨> <붙일 경로> <결과 파일> [docker run 옵션...]: 붙인 폴더의 소유, 항목 수, 내용 다이제스트.
manifest() {
  local vol="$1" path="$2" file="$3"
  shift 3
  rt -i --read-only "$@" -v "$vol":"$path" "$RT_IMAGE" sh -s -- "$path" <"$TMP/manifest.sh" >"$file" 2>"$file.err"
}

# write_check <볼륨> <붙일 경로>: 기본 사용자로 파일 하나를 쓴다. 종료 코드를 돌려준다.
write_check() {
  rt --read-only -v "$1":"$2" "$RT_IMAGE" sh -c 'touch "$0/obu-probe-write-check"; rc=$?; echo "touch_rc=$rc"; exit $rc' "$2" >"$TMP/w.out" 2>"$TMP/w.err"
}

# after_restore <이름표> <볼륨> <붙일 경로> <원본 매니페스트 파일>: 복원 뒤의 소유, 내용이 원본과 같은지, 쓰기.
# 두 다이제스트 가운데 읽지 못한 것이 있으면 "다르다"가 아니라 "읽지 못했다"로 찍고 AFTER_READ 를 no 로 둔다.
# 부르는 쪽은 AFTER_READ 가 yes 인 회차만 측정으로 센다.
after_restore() {
  local rc same got want
  manifest "$2" "$3" "$TMP/after.out"
  rc=$?
  out "$1 뒤 $3 에 붙여 본 볼륨(기본 사용자, 종료 코드 $rc):"
  show "$TMP/after.out" 6
  show "$TMP/after.out.err" 4
  got="$(val "$TMP/after.out" digest)"
  want="$(val "$4" digest)"
  if [ -z "$got" ] || [ -z "$want" ]; then
    AFTER_READ=no
    same="읽지 못했다"
  elif [ "$got" = "$want" ]; then
    AFTER_READ=yes
    same="같다"
  else
    AFTER_READ=yes
    same="다르다"
  fi
  out "$1 뒤 내용(파일 내용, 종류, 모드, 링크)이 백업한 볼륨과: $same"
  write_check "$2" "$3"
  rc=$?
  out "$1 뒤 $3 에 붙여 기본 사용자로 파일 쓰기: 종료 코드 $rc $(tail -n 1 "$TMP/w.err")"
}

# ---------------------------------------------------------------------------------------------
step "0. 준비"
docker version --format '{{.Server.Version}}' >/dev/null 2>&1
if [ $? -ne 0 ]; then
  say "Docker 데몬에 닿지 못했다. 재지 않고 멈춘다."
  exit 2
fi
for img in "$PG_IMAGE" "$RT_IMAGE"; do
  docker image inspect "$img" >/dev/null 2>&1
  if [ $? -ne 0 ]; then
    say "이미지 $img 가 이 PC에 없다. 받지 않고 멈춘다."
    exit 2
  fi
done
if [ ! -f "$COMPOSE" ]; then
  say "compose 파일이 없다: $COMPOSE"
  exit 2
fi
remove_resources
TMP="$(mktemp -d "${TMPDIR:-/tmp}/obu-probe.XXXXXXXX")"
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
PW1="$(randhex)"
PW2="$(randhex)"
if [ ${#PW1} -ne 32 ] || [ ${#PW2} -ne 32 ] || [ "$PW1" = "$PW2" ]; then
  say "임의의 비밀번호 둘을 만들지 못했다."
  exit 2
fi
out "임시 폴더와 네트워크를 만들었다. 비밀번호 값 1과 값 2는 서로 다른 임의의 32글자다(찍지 않는다)."

cat >"$TMP/seed.sql" <<EOF
CREATE TABLE obu_items (
  id integer PRIMARY KEY,
  name text NOT NULL,
  payload bytea NOT NULL
);
CREATE TABLE obu_log (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  item_id integer REFERENCES obu_items (id),
  note text NOT NULL,
  raw bytea
);
INSERT INTO obu_items VALUES (1, '$KO', decode('$BYTEA_HEX', 'hex'));
INSERT INTO obu_items SELECT i, '줄 ' || i || ' ' || md5(i::text), sha256(convert_to(i::text, 'UTF8')) FROM generate_series(2, 5000) AS i;
INSERT INTO obu_log (item_id, note, raw) SELECT i, '기록 ' || i, CASE WHEN i % 2 = 0 THEN sha512(convert_to(i::text, 'UTF8')) END FROM generate_series(1, 2000) AS i;
EOF

cat >"$TMP/digest.sql" <<'EOF'
SELECT 'items=' || count(*) || ':' || coalesce(md5(string_agg(id::text || '|' || name || '|' || encode(payload, 'hex'), E'\n' ORDER BY id)), 'empty') FROM obu_items;
SELECT 'log=' || count(*) || ':' || coalesce(md5(string_agg(seq::text || '|' || coalesce(item_id::text, '') || '|' || note || '|' || coalesce(encode(raw, 'hex'), 'NULL'), E'\n' ORDER BY seq, note, raw)), 'empty') FROM obu_log;
EOF

cat >"$TMP/mutate.sql" <<'EOF'
UPDATE obu_items SET name = '복원 전에 바뀐 값' WHERE id = 1;
INSERT INTO obu_items VALUES (900001, '복원 전에만 있는 줄', decode('dead', 'hex'));
INSERT INTO obu_log (item_id, note) VALUES (900001, '복원 전에만 있는 줄');
EOF

printf '%s\n' "select 'tcp-ok', current_user, inet_server_addr() is not null;" >"$TMP/tcp.sql"

cat >"$TMP/manifest.sh" <<'EOF'
cd "$1" || exit 90
echo "root=$(stat -c '%u:%g %a' .)"
echo "entries=$(find . -mindepth 1 ! -name obu-probe-write-check | wc -l)"
echo "owners=$(find . ! -name obu-probe-write-check -printf '%U:%G\n' | LC_ALL=C sort | uniq -c | tr -s ' ' | tr '\n' ';')"
echo "digest=$({
  find . -type f ! -name obu-probe-write-check -print0 | LC_ALL=C sort -z | xargs -0 -r sha256sum
  find . -mindepth 1 ! -name obu-probe-write-check -printf '%y %m %p %l\n' | LC_ALL=C sort
} | sha256sum | cut -d ' ' -f 1)"
EOF

cat >"$TMP/mk_plugins.sh" <<'EOF'
set -e
cd /app/plugins
if [ -f README.md ]; then
  rm README.md
  echo "removed=README.md"
else
  echo "removed=none"
fi
printf 'obu-probe extra\n' >obu-probe-extra.txt
mkdir -p obu-probe-dir/sub
printf 'mode 600\n' >obu-probe-dir/sub/mode600.txt
chmod 600 obu-probe-dir/sub/mode600.txt
ln -s ../obu-probe-extra.txt obu-probe-dir/link
printf '한글 이름 파일\n' >'운영자 파일.txt'
echo "made=ok"
EOF

cat >"$TMP/mk_traces.sh" <<'EOF'
set -e
cd /data/traces
mkdir -p obu-probe-runs
printf '{"run_id":"obu-probe-1","type":"run_started"}\n{"run_id":"obu-probe-1","type":"run_finished"}\n' >obu-probe-runs/obu-probe-1.jsonl
printf '{"run_id":"obu-probe-2","text":"한글 내용"}\n' >obu-probe-2.jsonl
echo "made=ok"
EOF

# ---------------------------------------------------------------------------------------------
step "C. 판 기록"
DOCKER_VER="$(docker version --format '{{.Server.Version}}' | tr -d '\r')"
COMPOSE_VER="$(docker compose version | tr -d '\r')"
PG_ID="$(docker image inspect --format '{{.Id}}' "$PG_IMAGE" | tr -d '\r')"
RT_ID="$(docker image inspect --format '{{.Id}}' "$RT_IMAGE" | tr -d '\r')"
out "Docker 서버: $DOCKER_VER"
out "Docker Compose: $COMPOSE_VER"
out "$PG_IMAGE 이미지 ID: $PG_ID"
out "$RT_IMAGE 이미지 ID: $RT_ID"
PIN="$(grep -o 'postgres@sha256:[0-9a-f]\{64\}' "$COMPOSE" | sort -u)"
PIN_COUNT="$(printf '%s\n' "$PIN" | grep -c 'sha256')"
REPO_DIGESTS="$(docker image inspect --format '{{join .RepoDigests " "}}' "$PG_IMAGE" | tr -d '\r')"
out "compose 파일이 고정한 digest(서로 다른 값 $PIN_COUNT 개): $PIN"
out "$PG_IMAGE 의 RepoDigests: $REPO_DIGESTS"
if [ "$PIN_COUNT" = "1" ]; then
  case " $REPO_DIGESTS " in
    *" $PIN "*) out "compose 가 고정한 이미지와 $PG_IMAGE 가: 같다" ;;
    *) out "compose 가 고정한 이미지와 $PG_IMAGE 가: 다르다" ;;
  esac
fi
case "$PG_ID$RT_ID" in
  sha256:*sha256:*)
    if [ -n "$DOCKER_VER" ] && [ "$PIN_COUNT" = "1" ]; then
      measured "C: Docker 판과 이미지 ID 둘을 읽었고 compose 의 digest 가 하나였다"
    else
      unmeasured "C: Docker 판이나 compose 의 digest 를 읽지 못했다"
    fi
    ;;
  *) unmeasured "C: 이미지 ID 를 읽지 못했다" ;;
esac

# ---------------------------------------------------------------------------------------------
step "A 준비. 첫째 PostgreSQL 컨테이너(비밀번호 값 1)와 표 둘"
start_pg "$PG1" "$V_DB1" "$PW1"
wait_ready "$PG1"
ready1=$?
out "첫째 컨테이너 준비: 종료 코드 $ready1 (0 준비됨, 1 시간 초과, 2 컨테이너가 죽음)"
if [ $ready1 -ne 0 ]; then
  docker logs "$PG1" >"$TMP/pg1.log" 2>&1
  show "$TMP/pg1.log" 20
fi
if check_hardening "$PG1"; then PG1_HARD=yes; else PG1_HARD=no; fi
out "첫째 컨테이너에 읽기 전용 루트와 권한 빼기가 걸렸다는 표지: $PG1_HARD"
qf "$PG1" agent_os "$TMP/seed.sql" >"$TMP/seed.out" 2>"$TMP/seed.err"
seed_rc=$?
out "표 둘 만들고 줄 넣기: 종료 코드 $seed_rc"
show "$TMP/seed.err" 5
SRC_DIGEST="$(qf "$PG1" agent_os "$TMP/digest.sql" 2>"$TMP/digest.err")"
out "원본 줄 수와 내용 다이제스트: $(printf '%s' "$SRC_DIGEST" | tr '\n' ' ')"
KO_HEX_HOST="$(printf '%s' "$KO" | od -An -tx1 | tr -d ' \n')"
KO_HEX_PG1="$(q "$PG1" agent_os "select encode(convert_to(name, 'UTF8'), 'hex') from obu_items where id = 1" 2>/dev/null)"
BYTEA_PG1="$(q "$PG1" agent_os "select encode(payload, 'hex') from obu_items where id = 1" 2>/dev/null)"
ENC1="$(q "$PG1" agent_os "show server_encoding" 2>/dev/null)"
out "한글 문자열의 UTF-8 바이트(호스트): $KO_HEX_HOST"
out "한글 문자열의 UTF-8 바이트(첫째 컨테이너): $KO_HEX_PG1, bytea: $BYTEA_PG1, 서버 인코딩: $ENC1"
SEED_OK=no
if [ $seed_rc -eq 0 ] && [ "$KO_HEX_PG1" = "$KO_HEX_HOST" ] && [ "$BYTEA_PG1" = "$BYTEA_HEX" ] \
  && [ -n "$(printf '%s\n' "$SRC_DIGEST" | grep '^items=5000:')" ] \
  && [ -n "$(printf '%s\n' "$SRC_DIGEST" | grep '^log=2000:')" ]; then
  SEED_OK=yes
fi
out "원본 데이터가 기대한 대로 들어갔다(5000줄과 2000줄, 한글과 bytea 가 바이트까지 같다): $SEED_OK"

# ---------------------------------------------------------------------------------------------
step "A1. 컨테이너 안에서 비밀번호 없이 pg_dump"
docker exec "$PG1" sh -c 'echo "PGPASSWORD=${PGPASSWORD-unset} PGPASSFILE=${PGPASSFILE-unset} PGHOST=${PGHOST-unset}"' >"$TMP/a1.env" 2>&1
out "docker exec 가 받는 환경: $(tail -n 1 "$TMP/a1.env")"
out "같은 방법의 psql 연결이 유닉스 소켓인가(inet_server_addr() 가 null): $(q "$PG1" agent_os "select inet_server_addr() is null" 2>/dev/null)"
q "$PG1" agent_os "select type || ' ' || array_to_string(database, ',') || ' ' || array_to_string(user_name, ',') || ' ' || coalesce(address, '-') || ' ' || auth_method from pg_hba_file_rules order by rule_number" >"$TMP/a1.hba" 2>&1
out "pg_hba.conf 의 규칙:"
show "$TMP/a1.hba" 12
docker exec "$PG1" pg_dump -U agent_os -d agent_os -Fc >"$TMP/db.dump" 2>"$TMP/a1.err"
a1_rc=$?
a1_size="$(wc -c <"$TMP/db.dump" | tr -d ' ')"
a1_magic="$(head -c 5 "$TMP/db.dump" | tr -d '\0')"
out "pg_dump -U agent_os -d agent_os -Fc 종료 코드: $a1_rc"
out "호스트에 받은 파일 크기: $a1_size 바이트, 첫 5바이트: $a1_magic"
out "표준 오류 줄 수: $(wc -l <"$TMP/a1.err" | tr -d ' ')"
show "$TMP/a1.err" 8
docker exec -i "$PG1" pg_restore -l <"$TMP/db.dump" >"$TMP/a1.toc" 2>"$TMP/a1.toc.err"
a1_toc_rc=$?
out "덤프의 목차(pg_restore -l, 종료 코드 $a1_toc_rc) 가운데 표의 줄:"
grep -E 'TABLE( DATA)? public obu_' "$TMP/a1.toc" >"$TMP/a1.toc.tables"
show "$TMP/a1.toc.tables" 6
DUMP_OK=no
if [ $a1_rc -eq 0 ] && [ "$a1_magic" = "PGDMP" ] \
  && grep -q 'TABLE DATA public obu_items' "$TMP/a1.toc" \
  && grep -q 'TABLE DATA public obu_log' "$TMP/a1.toc"; then
  DUMP_OK=yes
fi
if [ "$PG1_HARD" = yes ] && [ "$SEED_OK" = yes ] \
  && { [ "$DUMP_OK" = yes ] || { [ $a1_rc -ne 0 ] && tool_diag pg_dump "$TMP/a1.err"; }; }; then
  measured "A1: 읽기 전용 루트·권한 빼기 아래의 컨테이너에서 pg_dump 가 돌았다(쓸 만한 덤프: $DUMP_OK)"
else
  unmeasured "A1: 컨테이너 설정의 표지나 원본 데이터나 덤프의 목차가 맞지 않거나, 실패했는데 pg_dump 의 진단 줄이 없다"
fi

# ---------------------------------------------------------------------------------------------
step "A2. 새 볼륨과 다른 비밀번호(값 2)의 둘째 컨테이너에 표준 입력으로 pg_restore"
start_pg "$PG2" "$V_DB2" "$PW2"
wait_ready "$PG2"
ready2=$?
out "둘째 컨테이너 준비: 종료 코드 $ready2"
if [ $ready2 -ne 0 ]; then
  docker logs "$PG2" >"$TMP/pg2.log" 2>&1
  show "$TMP/pg2.log" 20
fi
if check_hardening "$PG2"; then PG2_HARD=yes; else PG2_HARD=no; fi
out "둘째 컨테이너에 읽기 전용 루트와 권한 빼기가 걸렸다는 표지: $PG2_HARD"
out "복원 전 대조(이 확인이 비밀번호 값을 가르는지):"
tcp_report "  첫째 컨테이너에 값 1" "$PG1" "$PW1"
c1="$TCP_VERDICT"
tcp_report "  첫째 컨테이너에 값 2" "$PG1" "$PW2"
c2="$TCP_VERDICT"
tcp_report "  둘째 컨테이너에 값 2" "$PG2" "$PW2"
c3="$TCP_VERDICT"
tcp_report "  둘째 컨테이너에 값 1" "$PG2" "$PW1"
c4="$TCP_VERDICT"
VER_BEFORE="$(q "$PG2" agent_os "select md5(rolpassword) from pg_authid where rolname = 'agent_os'" 2>/dev/null)"
PRE2="$(q "$PG2" agent_os "select count(*) from pg_class where relname in ('obu_items', 'obu_log')" 2>/dev/null)"
out "복원 전 둘째 컨테이너의 obu_ 표 수: $PRE2"

docker exec -i "$PG2" pg_restore -U agent_os -d agent_os <"$TMP/db.dump" >"$TMP/a2.out" 2>"$TMP/a2.err"
a2_rc=$?
out "pg_restore -U agent_os -d agent_os (표준 입력) 종료 코드: $a2_rc"
out "표준 오류 줄 수: $(wc -l <"$TMP/a2.err" | tr -d ' ')"
show "$TMP/a2.err" 8
DST_DIGEST="$(qf "$PG2" agent_os "$TMP/digest.sql" 2>"$TMP/digest2.err")"
out "원본 줄 수와 다이제스트: $(printf '%s' "$SRC_DIGEST" | tr '\n' ' ')"
out "복원본 줄 수와 다이제스트: $(printf '%s' "$DST_DIGEST" | tr '\n' ' ')"
if [ -n "$DST_DIGEST" ] && [ "$DST_DIGEST" = "$SRC_DIGEST" ]; then
  out "줄 수와 내용이 원본과: 같다"
else
  out "줄 수와 내용이 원본과: 다르다"
fi
KO_HEX_PG2="$(q "$PG2" agent_os "select encode(convert_to(name, 'UTF8'), 'hex') from obu_items where id = 1" 2>/dev/null)"
BYTEA_PG2="$(q "$PG2" agent_os "select encode(payload, 'hex') from obu_items where id = 1" 2>/dev/null)"
out "복원본의 한글 문자열 바이트: $KO_HEX_PG2 (원본 $KO_HEX_HOST), bytea: $BYTEA_PG2 (원본 $BYTEA_HEX)"
out "복원 뒤 비밀번호:"
tcp_report "  둘째 컨테이너에 값 2" "$PG2" "$PW2"
p1="$TCP_VERDICT"
tcp_report "  둘째 컨테이너에 값 1" "$PG2" "$PW1"
p2="$TCP_VERDICT"
VER_AFTER="$(q "$PG2" agent_os "select md5(rolpassword) from pg_authid where rolname = 'agent_os'" 2>/dev/null)"
if [ -n "$VER_BEFORE" ] && [ "$VER_BEFORE" = "$VER_AFTER" ]; then
  out "둘째 컨테이너에 저장된 비밀번호 검증 값(pg_authid.rolpassword)이 복원 전후로: 같다"
else
  out "둘째 컨테이너에 저장된 비밀번호 검증 값(pg_authid.rolpassword)이 복원 전후로: 다르다"
fi
if [ "$PG2_HARD" = yes ] && [ "$DUMP_OK" = yes ] && [ "$PRE2" = "0" ] \
  && [ "$c1" = "붙었다" ] && [ "$c2" = "거절됐다" ] && [ "$c3" = "붙었다" ] && [ "$c4" = "거절됐다" ] \
  && [ "$p1" != "알 수 없음" ] && [ "$p2" != "알 수 없음" ] && [ -n "$DST_DIGEST" ]; then
  measured "A2: 빈 데이터베이스에 표준 입력으로 복원했고, 비밀번호 확인이 복원 전에 두 값을 갈랐다"
else
  unmeasured "A2: 둘째 컨테이너의 표지, 덤프, 복원 전 대조 가운데 맞지 않는 것이 있다"
fi

# ---------------------------------------------------------------------------------------------
if [ "$DUMP_OK" = yes ] && [ $ready2 -eq 0 ]; then
  a3_case 1 "옵션 없이"
  a3_case 2 "--clean --if-exists" --clean --if-exists
  a3_case 3 "--single-transaction" --single-transaction
  a3_case 4 "--clean --if-exists --single-transaction" --clean --if-exists --single-transaction
else
  step "A3. 같은 이름의 표가 이미 있는 데이터베이스에 pg_restore"
  unmeasured "A3: 덤프나 둘째 컨테이너가 없어 재지 못했다"
fi

# ---------------------------------------------------------------------------------------------
step "A4. postgres 이미지 안의 도구와 판"
docker exec "$PG1" sh -c 'for t in pg_dump pg_restore psql tar gzip; do p=$(command -v $t || echo none); v=$($t --version 2>&1 | head -n 1); echo "$t | $p | $v"; done' >"$TMP/a4.out" 2>"$TMP/a4.err"
show "$TMP/a4.out" 8
show "$TMP/a4.err" 4
if [ "$(wc -l <"$TMP/a4.out" | tr -d ' ')" = "5" ]; then
  measured "A4: 도구 다섯의 자리와 판을 읽었다"
else
  unmeasured "A4: 도구 다섯의 줄을 다 받지 못했다"
fi

# ---------------------------------------------------------------------------------------------
step "B1. serve 이미지의 기본 사용자, tar 와 gzip, 두 폴더의 소유"
out "이미지 설정의 사용자(Config.User): $(docker image inspect --format '{{.Config.User}}' "$RT_IMAGE" | tr -d '\r')"
rt --read-only "$RT_IMAGE" sh -c 'echo "uid=$(id -u) gid=$(id -g) name=$(id -un)"; for t in tar gzip; do echo "$t | $(command -v $t || echo none) | $($t --version 2>&1 | head -n 1)"; done; stat -c "%n owner=%u:%g mode=%a" /app/plugins /data/traces' >"$TMP/b1.out" 2>"$TMP/b1.err"
b1_rc=$?
show "$TMP/b1.out" 8
show "$TMP/b1.err" 4
if [ $b1_rc -eq 0 ] && grep -q '^uid=' "$TMP/b1.out" && grep -q '^/app/plugins owner=' "$TMP/b1.out" && grep -q '^/data/traces owner=' "$TMP/b1.out"; then
  measured "B1: 기본 사용자와 도구와 두 폴더의 소유를 읽었다"
else
  unmeasured "B1: 이미지 안을 읽지 못했다(종료 코드 $b1_rc)"
fi

# ---------------------------------------------------------------------------------------------
step "B2. /app/plugins 볼륨을 tar 로 묶어 표준 출력으로 받기"
rt -i --read-only "$RT_IMAGE" sh -s -- /app/plugins <"$TMP/manifest.sh" >"$TMP/img.plugins.man" 2>"$TMP/img.plugins.man.err"
out "볼륨 없이 본 이미지의 /app/plugins:"
show "$TMP/img.plugins.man" 6
docker volume create "$V_PSRC" >/dev/null
rt -i --read-only -v "$V_PSRC":/app/plugins "$RT_IMAGE" sh -s <"$TMP/mk_plugins.sh" >"$TMP/b2.mk.out" 2>"$TMP/b2.mk.err"
b2_mk_rc=$?
out "새 볼륨을 붙여 한 번 띄우고 파일 더하기(파일 셋, 폴더 둘, 링크 하나를 더하고 README.md 를 지웠다): 종료 코드 $b2_mk_rc, $(tr '\n' ' ' <"$TMP/b2.mk.out")"
show "$TMP/b2.mk.err" 4
manifest "$V_PSRC" /app/plugins "$TMP/src.plugins.man"
out "백업할 볼륨:"
show "$TMP/src.plugins.man" 6
rt --read-only -v "$V_PSRC":/app/plugins:ro "$RT_IMAGE" tar -C /app/plugins -czf - . >"$TMP/plugins.tgz" 2>"$TMP/b2.err"
b2_rc=$?
out "tar -C /app/plugins -czf - . (읽기 전용 루트, 볼륨도 :ro) 종료 코드: $b2_rc"
out "호스트에 받은 파일 크기: $(wc -c <"$TMP/plugins.tgz" | tr -d ' ') 바이트"
show "$TMP/b2.err" 6
gzip -t "$TMP/plugins.tgz" >/dev/null 2>"$TMP/b2.gz.err"
out "호스트의 gzip -t 종료 코드: $?"
tar --numeric-owner -tvzf "$TMP/plugins.tgz" >"$TMP/b2.list" 2>"$TMP/b2.list.err"
b2_list_rc=$?
out "호스트의 tar --numeric-owner -tvzf 종료 코드: $b2_list_rc, 항목 $(wc -l <"$TMP/b2.list" | tr -d ' ') 개. 소유(uid/gid)별 항목 수:"
awk '{print $2}' "$TMP/b2.list" | sort | uniq -c >"$TMP/b2.owners"
show "$TMP/b2.owners" 6
out "목록의 앞 여섯 줄:"
show "$TMP/b2.list" 6
tar -tvzf "$TMP/plugins.tgz" >"$TMP/b2.names" 2>/dev/null
out "tar 에 함께 적힌 소유 이름(--numeric-owner 없이 본 첫 줄): $(sed -n '1p' "$TMP/b2.names")"
PLUGINS_TAR_OK=no
if [ $b2_rc -eq 0 ] && [ $b2_list_rc -eq 0 ] && grep -q 'obu-probe-extra.txt' "$TMP/b2.list"; then PLUGINS_TAR_OK=yes; fi
if [ $b2_mk_rc -eq 0 ] && [ -n "$(val "$TMP/src.plugins.man" digest)" ] \
  && [ "$(val "$TMP/src.plugins.man" digest)" != "$(val "$TMP/img.plugins.man" digest)" ] \
  && { [ "$PLUGINS_TAR_OK" = yes ] || { [ $b2_rc -ne 0 ] && tool_diag tar "$TMP/b2.err"; }; }; then
  measured "B2: 이미지와 내용이 다른 볼륨에 tar 를 돌렸다(쓸 만한 tar: $PLUGINS_TAR_OK)"
else
  unmeasured "B2: 백업할 볼륨을 만들지 못했거나, tar 목록에 더한 파일이 없거나, 실패했는데 tar 의 진단 줄이 없다"
fi

# ---------------------------------------------------------------------------------------------
RESTORE_IN_PLACE='echo "before_entries=$(find "$0" -mindepth 1 | wc -l)" >&2; find "$0" -mindepth 1 -delete; echo "find_rc=$?" >&2; tar -C "$0" -xzf -; rc=$?; echo "tar_rc=$rc" >&2; exit $rc'

step "B3-a. 새 빈 볼륨을 /app/plugins 에 붙이고 기본 사용자로 지운 뒤 풀기"
docker volume create "$V_PA" >/dev/null
rt -i --read-only -v "$V_PA":/app/plugins "$RT_IMAGE" sh -c "$RESTORE_IN_PLACE" /app/plugins <"$TMP/plugins.tgz" >"$TMP/b3a.out" 2>"$TMP/b3a.err"
b3a_rc=$?
out "지우고 풀기 종료 코드: $b3a_rc"
show "$TMP/b3a.err" 8
after_restore "B3-a" "$V_PA" /app/plugins "$TMP/src.plugins.man"
if [ "$PLUGINS_TAR_OK" = yes ] && grep -Eq '^before_entries=[1-9]' "$TMP/b3a.err" && grep -q '^find_rc=' "$TMP/b3a.err" \
  && { [ "$(val "$TMP/b3a.err" tar_rc | tr -d '\r')" = 0 ] || tool_diag tar "$TMP/b3a.err"; } \
  && [ "$AFTER_READ" = yes ]; then
  measured "B3-a: 이미지의 내용이 먼저 복사된 볼륨에서 지우기와 풀기가 돌았다"
else
  unmeasured "B3-a: tar 가 없거나 볼륨에 이미지의 내용이 먼저 복사되지 않았거나 명령이 돌지 않았거나 복원 뒤의 볼륨을 읽지 못했다"
fi

step "B3-b. 새 빈 볼륨을 이미지에 없는 경로(/restore)에 붙이고 기본 사용자로 풀기"
docker volume create "$V_PB" >/dev/null
rt -i --read-only -v "$V_PB":/restore "$RT_IMAGE" tar -C /restore -xzf - <"$TMP/plugins.tgz" >"$TMP/b3b.out" 2>"$TMP/b3b.err"
b3b_rc=$?
out "풀기 종료 코드: $b3b_rc, 표준 오류 $(wc -l <"$TMP/b3b.err" | tr -d ' ') 줄. 앞 세 줄과 마지막 줄:"
show "$TMP/b3b.err" 3
out "  마지막 줄: $(tail -n 1 "$TMP/b3b.err")"
manifest "$V_PB" /restore "$TMP/b3b.restore.man"
out "풀기 뒤 /restore 에 붙여 본 볼륨:"
show "$TMP/b3b.restore.man" 6
after_restore "B3-b" "$V_PB" /app/plugins "$TMP/src.plugins.man"
if [ "$PLUGINS_TAR_OK" = yes ] && [ -n "$(val "$TMP/b3b.restore.man" root)" ] && { [ $b3b_rc -eq 0 ] || tool_diag tar "$TMP/b3b.err"; } \
  && [ "$AFTER_READ" = yes ]; then
  measured "B3-b: 이미지에 없는 경로에 붙은 볼륨에서 tar 가 돌았다"
else
  unmeasured "B3-b: tar 가 없거나 /restore 의 소유를 읽지 못했거나 tar 가 돌지 않았거나 그 뒤의 볼륨을 읽지 못했다"
fi

step "B3-c. 새 빈 볼륨을 /restore 에 붙이고 --user 0 으로 풀기"
docker volume create "$V_PC" >/dev/null
rt -i --user 0 --read-only -v "$V_PC":/restore "$RT_IMAGE" tar -C /restore -xzf - <"$TMP/plugins.tgz" >"$TMP/b3c.out" 2>"$TMP/b3c.err"
b3c_rc=$?
out "풀기 종료 코드: $b3c_rc, 표준 오류 $(wc -l <"$TMP/b3c.err" | tr -d ' ') 줄"
show "$TMP/b3c.err" 4
rt --user 0 --read-only "$RT_IMAGE" id >"$TMP/b3c.id" 2>&1
out "--user 0 으로 띄운 컨테이너의 id: $(tail -n 1 "$TMP/b3c.id")"
manifest "$V_PC" /restore "$TMP/b3c.restore.man"
out "풀기 뒤 /restore 에 붙여 본 볼륨(기본 사용자):"
show "$TMP/b3c.restore.man" 6
show "$TMP/b3c.restore.man.err" 4
after_restore "B3-c" "$V_PC" /app/plugins "$TMP/src.plugins.man"
if [ "$PLUGINS_TAR_OK" = yes ] && grep -q '^uid=0' "$TMP/b3c.id" && [ -n "$(val "$TMP/b3c.restore.man" root)" ] && { [ $b3c_rc -eq 0 ] || tool_diag tar "$TMP/b3c.err"; } \
  && [ "$AFTER_READ" = yes ]; then
  measured "B3-c: root 로 뜬 컨테이너에서 tar 가 돌았다"
else
  unmeasured "B3-c: tar 가 없거나 컨테이너가 root 로 뜨지 않았거나 tar 가 돌지 않았거나 복원 뒤의 볼륨을 읽지 못했다"
fi

# ---------------------------------------------------------------------------------------------
step "B4. /data/traces 볼륨에도 같은지(B2 와 B3-a)"
rt -i --read-only "$RT_IMAGE" sh -s -- /data/traces <"$TMP/manifest.sh" >"$TMP/img.traces.man" 2>"$TMP/img.traces.man.err"
out "볼륨 없이 본 이미지의 /data/traces:"
show "$TMP/img.traces.man" 6
docker volume create "$V_TSRC" >/dev/null
rt -i --read-only -v "$V_TSRC":/data/traces "$RT_IMAGE" sh -s <"$TMP/mk_traces.sh" >"$TMP/b4.mk.out" 2>"$TMP/b4.mk.err"
b4_mk_rc=$?
out "새 볼륨을 붙여 한 번 띄우고 파일 둘 쓰기: 종료 코드 $b4_mk_rc, $(tr '\n' ' ' <"$TMP/b4.mk.out")"
show "$TMP/b4.mk.err" 4
manifest "$V_TSRC" /data/traces "$TMP/src.traces.man"
out "백업할 볼륨:"
show "$TMP/src.traces.man" 6
rt --read-only -v "$V_TSRC":/data/traces:ro "$RT_IMAGE" tar -C /data/traces -czf - . >"$TMP/traces.tgz" 2>"$TMP/b4.err"
b4_rc=$?
out "tar -C /data/traces -czf - . 종료 코드: $b4_rc, 크기 $(wc -c <"$TMP/traces.tgz" | tr -d ' ') 바이트"
show "$TMP/b4.err" 6
tar --numeric-owner -tvzf "$TMP/traces.tgz" >"$TMP/b4.list" 2>"$TMP/b4.list.err"
b4_list_rc=$?
out "호스트의 tar --numeric-owner -tvzf 종료 코드: $b4_list_rc. 목록:"
show "$TMP/b4.list" 6
docker volume create "$V_TA" >/dev/null
rt -i --read-only -v "$V_TA":/data/traces "$RT_IMAGE" sh -c "$RESTORE_IN_PLACE" /data/traces <"$TMP/traces.tgz" >"$TMP/b4a.out" 2>"$TMP/b4a.err"
b4a_rc=$?
out "새 빈 볼륨을 /data/traces 에 붙이고 지운 뒤 풀기 종료 코드: $b4a_rc"
show "$TMP/b4a.err" 8
after_restore "B4" "$V_TA" /data/traces "$TMP/src.traces.man"
if [ $b4_mk_rc -eq 0 ] && [ $b4_list_rc -eq 0 ] && grep -q 'obu-probe-2.jsonl' "$TMP/b4.list" \
  && grep -q '^find_rc=' "$TMP/b4a.err" \
  && { [ "$(val "$TMP/b4a.err" tar_rc | tr -d '\r')" = 0 ] || tool_diag tar "$TMP/b4a.err"; } \
  && [ "$AFTER_READ" = yes ]; then
  measured "B4: 파일을 쓴 트레이스 볼륨을 묶었고 새 볼륨에서 지우기와 풀기가 돌았다"
else
  unmeasured "B4: 백업할 볼륨이나 tar 를 만들지 못했거나 풀기가 돌지 않았거나 복원 뒤의 볼륨을 읽지 못했다"
fi

# ---------------------------------------------------------------------------------------------
step "끝. 정리와 남은 자원"
cleanup
# 조회가 실패하면 결과가 비어 "남은 것 없음"으로 읽힌다. 그래서 조회마다 종료 코드를 따로 받는다.
LEFT_RC=0
LEFT_C="$(docker ps -a --filter name=obu-probe- --format '{{.Names}}')" || LEFT_RC=1
LEFT_V="$(docker volume ls --filter name=obu-probe- --format '{{.Name}}')" || LEFT_RC=1
LEFT_N="$(docker network ls --filter name=obu-probe- --format '{{.Name}}')" || LEFT_RC=1
LEFT_C="$(printf '%s' "$LEFT_C" | tr -d '\r')"
LEFT_V="$(printf '%s' "$LEFT_V" | tr -d '\r')"
LEFT_N="$(printf '%s' "$LEFT_N" | tr -d '\r')"
out "남은 컨테이너: [$LEFT_C]"
out "남은 볼륨: [$LEFT_V]"
out "남은 네트워크: [$LEFT_N]"
out "남은 자원을 묻는 docker 조회 셋: $(if [ $LEFT_RC -eq 0 ]; then printf '모두 0 으로 끝났다'; else printf '실패한 것이 있다'; fi)"
out "측정인 단계 $MEASURED 개, 측정이 아닌 단계 $UNMEASURED 개, 걸린 시간 ${SECONDS}초"
if [ $UNMEASURED -ne 0 ] || [ $LEFT_RC -ne 0 ] || [ -n "$LEFT_C$LEFT_V$LEFT_N" ]; then
  exit 1
fi
exit 0
