#!/usr/bin/env bash
# restore_tools/probe.sh
#
# 무엇을 재는가
#   기능 ops-backup-upgrade 의 명세가 "복원 명령"과 "이미지"에서 기대려는 사실 다섯. 앞선 프로브
#   pg_tools_and_major 가 잰 것(pg_dump·pg_restore 두 도구 옮기기, DROP SCHEMA 뒤 복원과 세 문장)과 겹치지 않게,
#   그 위에 더하는 것만 잰다. 표는 지어낸 것이 아니라 이 저장소의 마이그레이션(`uv run agent-os migrate`)이 만든 것이다.
#   1. 도구 옮기기에 psql 을 더했을 때: postgres 18(compose 가 고정한 digest)에서 pg_dump·pg_restore·psql 과 바탕에 없는
#      공유 라이브러리를 serve.Dockerfile 의 PYTHON_IMAGE 위로 옮긴 이미지. 옮긴 파일 목록과 수, 커진 크기(옮기지 않은
#      이미지, 두 도구만 옮긴 이미지와 견줌), uid 10001·읽기 전용 루트·--cap-drop ALL 에서 세 도구의 --version 과 실제 접속.
#   2. 한 트랜잭션 복원: pg_restore -f - 의 SQL 을, 앞머리에 DROP SCHEMA public CASCADE; CREATE SCHEMA public; 과 스키마의
#      주인·권한·설명을 되돌리는 세 문장을 붙여 psql --single-transaction -v ON_ERROR_STOP=1 에 넣는 길.
#      (가) 성공: 덤프에 없는 표(외래 키로 덤프의 표를 가리키는 표 포함)가 있던 데이터베이스가 덤프와 같아지는가.
#      (나) 실패: 자른 덤프, 틀린 문장을 끼운 SQL 에서 0 이 아닌 종료 코드와 함께 복원 전과 글자 그대로 같은가.
#          파이프를 그대로 쓴 길과, pg_restore 가 실패하면 실패하는 문장을 뒤에 붙이는 길(가드)을 함께 본다.
#      (다) 대조군: 같은 실패 입력을 DROP 따로, 복원 따로(트랜잭션 둘)로 돌리면 반쯤 바뀐 상태가 남는가.
#   3. 복원 전에 읽기만 하는 확인: 멀쩡한 덤프와 자른 덤프 셋에 pg_restore --list 와 pg_restore -f /dev/null.
#   4. 비밀번호: PGPASSWORD 환경으로 넘길 때 명령줄(/proc/*/cmdline)에 비밀번호가 없는가(주소에 넣은 길이 양성 대조),
#      틀린 비밀번호의 오류 글(세 도구와 서버 로그)에 비밀번호가 실리는가.
#   5. 판 내기의 점검: release.yml 과 같은 꼴(docker save 파일에 Syft 1.57.1·Grype 0.121.3 의 고정 digest 컨테이너)로
#      옮기지 않은 이미지, 옮긴 이미지, postgres 18 이미지(양성 대조)를 훑어 PostgreSQL 관련 항목을 센다.
#
# 어떻게 읽는가
#   단계마다 재려는 상황이 실제로 났다는 표지를 보고 "[측정]"이나 "[측정 아님]"을 찍는다. 결과(종료 코드, 같다·다르다,
#   항목 수)는 본 대로 찍을 뿐 기대와 맞추지 않는다. "[측정 아님]"이 하나라도 있거나, 끝에 이 프로브의 자원이 남거나,
#   남은 자원을 묻는 docker 조회가 실패하면 종료 코드가 1이다. 재기 전에 멈추면(이미지·Docker·포트가 없다) 2이다.
#
# 다시 돌 때 필요한 것
#   Docker 데몬(BuildKit), Git Bash 나 리눅스의 bash, uv(저장소의 가상 환경). 이 PC 에 이미 있어야 하는 이미지 넷:
#   compose 가 고정한 digest 의 postgres 18, serve.Dockerfile 의 PYTHON_IMAGE, release.yml 의 SYFT_IMAGE 와 GRYPE_IMAGE.
#   없으면 받지 않고 멈춘다(모든 docker run 에 --pull never). Grype 는 돌 때마다 취약점 DB 를 새로 받는다(네트워크).
#   호스트의 127.0.0.1:25491(환경 변수 OBU_DB_PORT 로 바꾼다)에 PostgreSQL 을 연다. `uv run agent-os migrate` 가 호스트에서
#   붙어야 하기 때문이다. 만드는 자원의 이름은 모두 obu-probe-db- 로 시작하고, 시작할 때와 끝날 때 이 스크립트가 쓰는
#   그 이름들만 지운다. 옆 폴더의 backup_roundtrip 은 끝에 obu-probe- 로 시작하는 자원을 모두 남은 것으로 세므로 함께
#   돌리지 않는다. 덤프와 로그는 mktemp -d 의 임시 폴더에 두었다가 지운다. 비밀번호 셋은 돌 때마다 새로 만들고 찍지 않는다.
#
# 쓰는 법: bash .scratch/ops-backup-upgrade/probes/restore_tools/probe.sh

export MSYS_NO_PATHCONV=1
set -u

HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../../../.." && pwd)"
cd "$REPO" || exit 2
COMPOSE="$REPO/deploy/standalone/compose.yaml"
SERVE_DOCKERFILE="$REPO/deploy/images/serve.Dockerfile"
RELEASE_YML="$REPO/.github/workflows/release.yml"

P=obu-probe-db
NET=$P-net
PGC=$P-pg
RUNNER=$P-run
V_PG=$P-pgdata
V_BK=$P-bk
V_SCAN=$P-scan
V_GRYPE=$P-grype
IMG_BASE=$P-base:1
IMG_TWO=$P-two:1
IMG_TOOLS=$P-tools:1
ALL_CONTAINERS="$PGC $RUNNER"
ALL_VOLUMES="$V_PG $V_BK $V_SCAN $V_GRYPE"
ALL_NETWORKS="$NET"
ALL_IMAGES="$IMG_TOOLS $IMG_TWO $IMG_BASE"
PORT="${OBU_DB_PORT:-25491}"
PG_BIN=/usr/lib/postgresql/18/bin
HARD_FLAGS="--read-only --user 10001:10001 --cap-drop ALL --security-opt no-new-privileges:true"
ADMIN=obuadmin
PRE="DROP SCHEMA public CASCADE; CREATE SCHEMA public; ALTER SCHEMA public OWNER TO pg_database_owner; GRANT USAGE ON SCHEMA public TO PUBLIC; COMMENT ON SCHEMA public IS 'standard public schema';"

TMP=""
MEASURED=0
UNMEASURED=0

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
show() {
  if [ -s "$1" ]; then sed -n "1,${2}p" "$1" | tr -d '\r' | sed 's/^/    | /'; fi
}
lines() { grep -c . "$1"; }
mb() { awk -v b="$1" 'BEGIN { printf "%.2f", b / 1048576 }'; }
# tool_diag <도구 이름> <파일>: 그 도구가 스스로 찍은 진단 줄("pg_restore: …", "psql: …", "psql:<stdin>:3: …")이 있으면 0.
# docker 가 명령을 띄우지 못한 실패와 동적 링커의 줄("… error while loading shared libraries")은 세지 않는다.
tool_diag() { grep -Eq "^$1(:<stdin>:[0-9]+)?: " "$2" && ! grep -q "^$1: error while loading shared libraries: " "$2"; }
randhex() { head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n'; }
# native <경로>: 윈도의 프로그램(git, uv 가 띄우는 파이썬)에 넘길 경로. 머리의 MSYS_NO_PATHCONV=1 이 Git Bash 의 자동 변환을
# 끄므로 cygpath 로 바꾼다(첫 실행에서 /tmp/… 를 파이썬이 찾지 못했다). cygpath 가 없는 리눅스에서는 그대로 둔다.
native() { if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else printf '%s' "$1"; fi; }

remove_resources() {
  local x
  for x in $ALL_CONTAINERS; do docker rm -f -v "$x" >/dev/null 2>&1; done
  for x in $ALL_VOLUMES; do docker volume rm -f "$x" >/dev/null 2>&1; done
  for x in $ALL_NETWORKS; do docker network rm "$x" >/dev/null 2>&1; done
  for x in $ALL_IMAGES; do docker image rm -f "$x" >/dev/null 2>&1; done
}
cleanup() {
  remove_resources
  if [ -n "$TMP" ] && [ -f "$TMP/.obu-probe-db-tmp" ]; then rm -rf "$TMP"; fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM

# X <데이터베이스> <SQL>: 관찰하는 쪽. PostgreSQL 컨테이너 안의 psql 로 유닉스 소켓에 붙는다(재는 길이 아니다).
X() { docker exec -i "$PGC" psql -U agent_os -d "$1" -X -At -q -v ON_ERROR_STOP=1 -c "$2" </dev/null; }
# XF <데이터베이스> <SQL 파일>
XF() { docker exec -i "$PGC" psql -U agent_os -d "$1" -X -At -q -v ON_ERROR_STOP=1 -f - <"$2"; }

# snapshot <데이터베이스> <접두>: 데이터베이스 전체를 평문 덤프(\restrict 줄은 돌 때마다 바뀌어 뺀다)와 요약으로 받는다.
# 표지: 덤프가 끝 줄("PostgreSQL database dump complete")까지 왔고 요약이 오류 없이 스키마 줄까지 읽혔으면 0.
snapshot() {
  docker exec "$PGC" pg_dump -U agent_os -d "$1" </dev/null 2>"$2.dump.err" | tr -d '\r' | grep -Ev '^\\(un)?restrict ' >"$2.sql"
  XF "$1" "$TMP/summary.sql" 2>"$2.sum.err" | tr -d '\r' >"$2.sum"
  grep -q 'PostgreSQL database dump complete' "$2.sql" && grep -q '^schema|' "$2.sum" && [ ! -s "$2.sum.err" ]
}
# same <접두1> <접두2>: 평문 덤프가 글자 그대로 같으면 0.
same() { cmp -s "$1.sql" "$2.sql"; }
# diffcount <접두1> <접두2>: 평문 덤프에서 한쪽에만 있는 줄의 수.
diffcount() { diff "$1.sql" "$2.sql" | grep -c '^[<>]'; }
# brief <접두>: 요약을 한 줄로.
brief() {
  local t a s sc
  t="$(grep '^table|' "$1.sum" | cut -d'|' -f2,3 | tr '\n' ' ')"
  a="$(grep '^alembic|' "$1.sum" | cut -d'|' -f2)"
  s="$(grep '^seq|' "$1.sum" | cut -d'|' -f2,3 | tr '\n' ' ')"
  sc="$(grep '^schema|' "$1.sum" | cut -d'|' -f2-)"
  printf '표(이름|줄 수) [%s] alembic_version [%s] 시퀀스 다음 값 [%s] public 스키마(주인|권한|설명) [%s]' "$t" "$a" "$s" "$sc"
}

# tools <표준 출력> <표준 오류> <명령...>: 옮긴 도구의 이미지를 굳힌 조건으로 한 번 띄운다. 비밀번호는 PGPASSWORD 환경으로만.
tools() {
  local o="$1" e="$2"
  shift 2
  # shellcheck disable=SC2086
  PGPASSWORD="${OBU_PW_USE:-$DB_PW}" OBU_PRE="$PRE" docker run --rm --pull never --name "$RUNNER" --network "$NET" $HARD_FLAGS \
    -e PGPASSWORD -e OBU_PRE -e PGHOST="$PGC" -e PGUSER=agent_os -e PGCONNECT_TIMEOUT=15 \
    -v "$V_BK":/data/backups "$IMG_TOOLS" "$@" </dev/null >"$o" 2>"$e"
}
# upload <로컬 파일> <볼륨 안 이름>: 볼륨에 파일을 둔다(uid 10001).
upload() {
  # shellcheck disable=SC2086
  docker run --rm -i --pull never --name "$RUNNER" $HARD_FLAGS -v "$V_BK":/data/backups "$IMG_TOOLS" \
    sh -c 'cat > "/data/backups/$0"' "$2" <"$1"
}

# ---------------------------------------------------------------------------------------------
step "0. 준비"
T0=$SECONDS
if ! docker version --format '{{.Server.Version}}' >/dev/null 2>&1; then
  say "Docker 데몬에 닿지 못했다. 재지 않고 멈춘다."
  exit 2
fi
PIN="$(grep -o 'postgres@sha256:[0-9a-f]\{64\}' "$COMPOSE" | sort -u)"
if [ "$(printf '%s\n' "$PIN" | grep -c sha256)" != "1" ]; then
  say "compose 파일이 고정한 postgres digest 가 하나가 아니다."
  exit 2
fi
BASE_IMAGE="$(grep -m 1 '^ARG PYTHON_IMAGE=' "$SERVE_DOCKERFILE" | cut -d= -f2-)"
SYFT_IMAGE="$(grep -m 1 'SYFT_IMAGE: ' "$RELEASE_YML" | sed 's/.*SYFT_IMAGE: *//' | tr -d '\r ')"
GRYPE_IMAGE="$(grep -m 1 'GRYPE_IMAGE: ' "$RELEASE_YML" | sed 's/.*GRYPE_IMAGE: *//' | tr -d '\r ')"
PG18_IMAGE="$PIN"
for img in "$PG18_IMAGE" "$BASE_IMAGE" "$SYFT_IMAGE" "$GRYPE_IMAGE"; do
  if ! docker image inspect "$img" >/dev/null 2>&1; then
    say "이미지가 이 PC 에 없다: $img (받지 않고 멈춘다)"
    exit 2
  fi
done
TMP="$(mktemp -d)" || exit 2
touch "$TMP/.obu-probe-db-tmp"
remove_resources
DB_PW="$(randhex)"
ADMIN_PW="Obu-$(randhex)-9"
WRONG_PW="obuwrong$(randhex)"
out "이미지: postgres 18 $PG18_IMAGE, 바탕 $BASE_IMAGE"
out "점검 도구: $SYFT_IMAGE, $GRYPE_IMAGE"
out "호스트 포트 127.0.0.1:$PORT, 임시 폴더를 만들었다"

cat >"$TMP/summary.sql" <<'EOF'
SELECT 'table|' || c.relname || '|'
  || coalesce((xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM public.%I', c.relname), false, true, '')))[1]::text, '?')
  || '|'
  || coalesce((xpath('/row/m/text()', query_to_xml(format('SELECT md5(coalesce(string_agg(t::text, %L ORDER BY t::text), %L)) AS m FROM public.%I t', '|', '', c.relname), false, true, '')))[1]::text, '?')
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') ORDER BY c.relname;
SELECT 'seq|' || sequencename || '|' || coalesce((last_value + increment_by)::text, start_value::text)
FROM pg_sequences WHERE schemaname = 'public' ORDER BY sequencename;
SELECT 'alembic|' || CASE WHEN to_regclass('public.alembic_version') IS NULL THEN '(표 없음)'
  ELSE coalesce((xpath('/row/v/text()', query_to_xml('SELECT string_agg(version_num, '','') AS v FROM public.alembic_version', false, true, '')))[1]::text, '(빈 표)') END;
SELECT 'objects|' || count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public';
SELECT 'schema|' || pg_get_userbyid(nspowner) || '|' || coalesce(nspacl::text, '') || '|' || coalesce(obj_description(oid, 'pg_namespace'), '')
FROM pg_namespace WHERE nspname = 'public';
EOF

# 컨테이너 안에서 도는 스크립트. 볼륨에 올려 bash 로 부른다(표준 입력은 psql 이 쓴다).
cat >"$TMP/restore_pipe.sh" <<'EOF'
# restore_pipe.sh <데이터베이스> <덤프> <pipe|guard>
# 앞머리(OBU_PRE)와 pg_restore -f - 의 SQL 을 한 흐름으로 이어 psql 한 트랜잭션에 넣는다.
{
  printf '%s\n' "$OBU_PRE"
  pg_restore -f - "$2"
  rc=$?
  echo "obu_pg_restore_rc=$rc" >&2
  if [ "$3" = guard ] && [ $rc -ne 0 ]; then
    printf '\n\\.\nDO $$ BEGIN RAISE EXCEPTION %s; END $$;\n' "'obu: pg_restore failed'"
  fi
} | psql -d "$1" -X -q -v ON_ERROR_STOP=1 --single-transaction -f -
echo "obu_pipestatus=${PIPESTATUS[*]}" >&2
EOF
cat >"$TMP/restore_sql.sh" <<'EOF'
# restore_sql.sh <데이터베이스> <SQL 파일>: 앞머리와 SQL 파일을 이어 psql 한 트랜잭션에 넣는다.
{
  printf '%s\n' "$OBU_PRE"
  cat "$2"
} | psql -d "$1" -X -q -v ON_ERROR_STOP=1 --single-transaction -f -
echo "obu_pipestatus=${PIPESTATUS[*]}" >&2
EOF
cat >"$TMP/two_tx.sh" <<'EOF'
# two_tx.sh <데이터베이스> <입력> <dump|sql>: 대조군. 비우기를 한 트랜잭션으로 끝내고(커밋), 복원을 다른 트랜잭션으로 한다.
psql -d "$1" -X -q -v ON_ERROR_STOP=1 --single-transaction -c "$OBU_PRE"
echo "obu_step1_rc=$?" >&2
if [ "$3" = dump ]; then
  pg_restore -f - "$2" | psql -d "$1" -X -q -v ON_ERROR_STOP=1 --single-transaction -f -
  echo "obu_step2_pipestatus=${PIPESTATUS[*]}" >&2
else
  psql -d "$1" -X -q -v ON_ERROR_STOP=1 --single-transaction -f "$2"
  echo "obu_step2_rc=$?" >&2
fi
EOF
cat >"$TMP/argv_scan.sh" <<'EOF'
# argv_scan.sh: psql 하나를 PGPASSWORD 로, 하나를 주소에 비밀번호를 넣어 띄우고, 둘이 도는 동안 모든 프로세스의
# 명령줄(/proc/*/cmdline)에서 비밀번호와 표지 문자열을 찾는다. 비밀번호를 외부 명령의 인자로 넘기지 않으려고 bash 의
# 문자열 비교만 쓴다.
pw="$PGPASSWORD"
psql "dbname=agent_os application_name=obu_mark_env" -X -At -c 'SELECT pg_sleep(3)' >/dev/null 2>/dev/null &
psql "postgresql://agent_os:${pw}@${PGHOST}/agent_os?application_name=obu_mark_url" -X -At -c 'SELECT pg_sleep(3)' >/dev/null 2>/dev/null &
sleep 1
env_seen=0
url_seen=0
pw_env=0
pw_url=0
for f in /proc/[0-9]*/cmdline; do
  c="$(tr '\0' ' ' <"$f" 2>/dev/null)"
  case "$c" in *obu_mark_env*) env_seen=1; case "$c" in *"$pw"*) pw_env=1 ;; esac ;; esac
  case "$c" in *obu_mark_url*) url_seen=1; case "$c" in *"$pw"*) pw_url=1 ;; esac ;; esac
done
wait
echo "env_process_seen=$env_seen env_cmdline_has_password=$pw_env"
echo "url_process_seen=$url_seen url_cmdline_has_password=$pw_url"
EOF

# ---------------------------------------------------------------------------------------------
step "판 기록"
out "Docker 서버: $(docker version --format '{{.Server.Version}}' | tr -d '\r'), buildx $(docker buildx version | tr -d '\r' | cut -d ' ' -f 2)"
out "postgres 18 이미지 ID: $(docker image inspect --format '{{.Id}}' "$PG18_IMAGE" | tr -d '\r')"
out "바탕 이미지 ID: $(docker image inspect --format '{{.Id}}' "$BASE_IMAGE" | tr -d '\r')"
out "Syft: $(docker run --rm --pull never -e SYFT_CHECK_FOR_APP_UPDATE=false "$SYFT_IMAGE" version 2>&1 | tr -d '\r' | grep -m 1 '^Version' | tr -s ' ')"
out "Grype: $(docker run --rm --pull never -e GRYPE_CHECK_FOR_APP_UPDATE=false "$GRYPE_IMAGE" version 2>&1 | tr -d '\r' | grep -m 1 '^Version' | tr -s ' ')"
out "저장소 커밋: $(git -C "$(native "$REPO")" rev-parse --short HEAD 2>&1), agent-os: $(uv run agent-os --version 2>&1 | tr -d '\r' | tail -n 1)"
out "uv: $(uv --version 2>&1 | tr -d '\r')"

# ---------------------------------------------------------------------------------------------
step "1-1. 옮기지 않은 이미지와 옮긴 이미지 둘을 짓는다"
cat >"$TMP/base.Dockerfile" <<'EOF'
ARG BASE
FROM ${BASE}
RUN groupadd --gid 10001 agentos \
 && useradd --uid 10001 --gid 10001 --create-home --shell /usr/sbin/nologin agentos \
 && mkdir -p /data/traces /data/backups \
 && chown 10001:10001 /data/traces /data/backups
USER 10001:10001
EOF
docker build --no-cache --progress=plain -t "$IMG_BASE" --build-arg BASE="$BASE_IMAGE" - <"$TMP/base.Dockerfile" >"$TMP/build.base.log" 2>&1
BASE_RC=$?
out "옮기지 않은 이미지(바탕 + 사용자 10001 + /data/backups) 짓기 종료 코드: $BASE_RC"
img_size() { docker image inspect --format '{{.Size}}' "$1" 2>/dev/null | tr -d '\r'; }
img_du() { docker run --rm --pull never --name "$RUNNER" --user 0 "$1" du -sxb / 2>/dev/null </dev/null | cut -f 1 | tr -d '\r'; }
# 세 도구가 기대는 라이브러리와 바탕에 있는 라이브러리.
docker run --rm --pull never --name "$RUNNER" "$PG18_IMAGE" sh -c 'for b in pg_dump pg_restore psql; do ldd '"$PG_BIN"'/$b | sed "s/^/$b /"; done' </dev/null >"$TMP/ldd.pg" 2>"$TMP/ldd.pg.err"
awk '$3 == "=>" && $4 ~ /^\// {print $2 " " $4}' "$TMP/ldd.pg" | tr -d '\r' | sort -u >"$TMP/need3.txt"
awk '($1 == "pg_dump" || $1 == "pg_restore") && $3 == "=>" && $4 ~ /^\// {print $2 " " $4}' "$TMP/ldd.pg" | tr -d '\r' | sort -u >"$TMP/need2.txt"
docker run --rm --pull never --name "$RUNNER" "$IMG_BASE" ldconfig -p </dev/null 2>/dev/null | tr -d '\r' | awk '$2 ~ /^\(/ {print $1}' | sort -u >"$TMP/have.txt"
missing() {
  : >"$2"
  while read -r so path; do
    if ! grep -qxF "$so" "$TMP/have.txt"; then printf '%s %s\n' "$so" "$path" >>"$2"; fi
  done <"$1"
}
missing "$TMP/need3.txt" "$TMP/missing3.txt"
missing "$TMP/need2.txt" "$TMP/missing2.txt"
docker run --rm -i --pull never --name "$RUNNER" "$PG18_IMAGE" sh -c 'while read -r so p; do r=$(readlink -f "$p"); echo "$so $r $(stat -c %s "$r") $(dpkg -S "$r" 2>/dev/null | cut -d: -f1)"; done' <"$TMP/missing3.txt" >"$TMP/missing3.real" 2>"$TMP/missing3.err"
tr -d '\r' <"$TMP/missing3.real" >"$TMP/m3" && mv "$TMP/m3" "$TMP/missing3.real"
docker run --rm --pull never --name "$RUNNER" "$PG18_IMAGE" sh -c 'for b in pg_dump pg_restore psql; do echo "'"$PG_BIN"'/$b $(stat -c %s '"$PG_BIN"'/$b) $(dpkg -S '"$PG_BIN"'/$b 2>/dev/null | cut -d: -f1)"; done' </dev/null 2>&1 | tr -d '\r' >"$TMP/bins.real"
out "세 도구가 기대는 공유 라이브러리 $(lines "$TMP/need3.txt") 개(두 도구는 $(lines "$TMP/need2.txt") 개), 그 가운데 바탕에 없는 것 $(lines "$TMP/missing3.txt") 개(두 도구만이면 $(lines "$TMP/missing2.txt") 개)"
out "psql 만 기대는 라이브러리: $(comm -13 <(cut -d' ' -f1 "$TMP/need2.txt") <(cut -d' ' -f1 "$TMP/need3.txt") | tr '\n' ' ')"
make_copy_dockerfile() { # <바이너리 목록> <라이브러리 목록 파일> <출력>
  {
    echo 'ARG FROM_IMAGE'
    echo 'ARG PG_IMAGE'
    echo 'FROM ${PG_IMAGE} AS pg'
    echo 'FROM ${FROM_IMAGE}'
    echo 'USER 0'
    printf 'COPY --from=pg'
    for b in $1; do printf ' %s/%s' "$PG_BIN" "$b"; done
    printf ' /usr/local/bin/\n'
    printf 'COPY --from=pg'
    while read -r so real rest; do printf ' %s' "$real"; done <"$2"
    printf ' /usr/lib/x86_64-linux-gnu/\n'
    echo 'RUN ldconfig'
    echo 'USER 10001:10001'
  } >"$3"
}
grep -E "^($(cut -d' ' -f1 "$TMP/missing2.txt" | sed 's/\./\\./g' | paste -sd '|'))( |$)" "$TMP/missing3.real" >"$TMP/missing2.real"
make_copy_dockerfile "pg_dump pg_restore psql" "$TMP/missing3.real" "$TMP/tools.Dockerfile"
make_copy_dockerfile "pg_dump pg_restore" "$TMP/missing2.real" "$TMP/two.Dockerfile"
TOOLS_RC=1
TWO_RC=1
if [ $BASE_RC -eq 0 ]; then
  docker build --no-cache --progress=plain -t "$IMG_TOOLS" --build-arg FROM_IMAGE="$IMG_BASE" --build-arg PG_IMAGE="$PG18_IMAGE" - <"$TMP/tools.Dockerfile" >"$TMP/build.tools.log" 2>&1
  TOOLS_RC=$?
  docker build --no-cache --progress=plain -t "$IMG_TWO" --build-arg FROM_IMAGE="$IMG_BASE" --build-arg PG_IMAGE="$PG18_IMAGE" - <"$TMP/two.Dockerfile" >"$TMP/build.two.log" 2>&1
  TWO_RC=$?
fi
out "세 도구 이미지 짓기 종료 코드 $TOOLS_RC, 두 도구 이미지 짓기 종료 코드 $TWO_RC. 세 도구 이미지의 Dockerfile:"
show "$TMP/tools.Dockerfile" 12
if [ $TOOLS_RC -ne 0 ]; then tail -n 20 "$TMP/build.tools.log" | sed 's/^/    | /'; fi
if [ $BASE_RC -eq 0 ] && [ $TOOLS_RC -eq 0 ] && [ $TWO_RC -eq 0 ] && [ -s "$TMP/need3.txt" ] && [ -s "$TMP/have.txt" ]; then
  out "옮긴 파일(경로, 바이트, postgres 18 이미지에서 그 파일을 가진 패키지):"
  show "$TMP/bins.real" 5
  awk '{print $2, $3, $4}' "$TMP/missing3.real" | sed 's/^/    | /'
  N_FILES=$(($(lines "$TMP/bins.real") + $(lines "$TMP/missing3.real")))
  N_FILES2=$((2 + $(lines "$TMP/missing2.real")))
  BYTES=$(awk '{s += $2} END {print s}' "$TMP/bins.real")
  BYTES=$((BYTES + $(awk '{s += $3} END {print s + 0}' "$TMP/missing3.real")))
  out "옮긴 파일 수: 세 도구 $N_FILES 개(바이트 합 $BYTES), 두 도구 $N_FILES2 개"
  SZ_BASE="$(img_size "$IMG_BASE")"
  SZ_TWO="$(img_size "$IMG_TWO")"
  SZ_TOOLS="$(img_size "$IMG_TOOLS")"
  DU_BASE="$(img_du "$IMG_BASE")"
  DU_TWO="$(img_du "$IMG_TWO")"
  DU_TOOLS="$(img_du "$IMG_TOOLS")"
  out "Size: 옮기지 않은 것 $SZ_BASE, 두 도구 $SZ_TWO(+$((SZ_TWO - SZ_BASE)), $(mb $((SZ_TWO - SZ_BASE))) MiB), 세 도구 $SZ_TOOLS(+$((SZ_TOOLS - SZ_BASE)), $(mb $((SZ_TOOLS - SZ_BASE))) MiB). psql 이 더한 몫 $((SZ_TOOLS - SZ_TWO)) 바이트"
  out "루트 파일 크기 합(du -sxb /): 옮기지 않은 것 $DU_BASE, 두 도구 $DU_TWO(+$((DU_TWO - DU_BASE))), 세 도구 $DU_TOOLS(+$((DU_TOOLS - DU_BASE)), $(mb $((DU_TOOLS - DU_BASE))) MiB)"
  docker run --rm --pull never --name "$RUNNER" "$IMG_BASE" dpkg-query -W -f '${Package}\n' </dev/null 2>/dev/null | tr -d '\r' | sort >"$TMP/dpkg.base"
  docker run --rm --pull never --name "$RUNNER" "$IMG_TOOLS" dpkg-query -W -f '${Package}\n' </dev/null 2>/dev/null | tr -d '\r' | sort >"$TMP/dpkg.tools"
  out "dpkg 목록: 옮기지 않은 것 $(lines "$TMP/dpkg.base") 개, 세 도구 $(lines "$TMP/dpkg.tools") 개, 새로 든 것 $(comm -13 "$TMP/dpkg.base" "$TMP/dpkg.tools" | grep -c .) 개"
  measured "1-1: 세 도구와 바탕에 없는 라이브러리를 옮긴 이미지와 견줄 이미지 둘을 지었고 크기를 읽었다"
else
  unmeasured "1-1: 이미지를 짓지 못했거나 ldd·ldconfig 목록을 읽지 못했다"
fi

# ---------------------------------------------------------------------------------------------
step "1-2. 굳힌 조건(uid 10001, 읽기 전용 루트, --cap-drop ALL, no-new-privileges)에서 세 도구의 --version"
if [ $TOOLS_RC -eq 0 ]; then
  docker volume create "$V_BK" >/dev/null
  # shellcheck disable=SC2086
  docker run --rm --pull never --name "$RUNNER" $HARD_FLAGS -v "$V_BK":/data/backups "$IMG_TOOLS" sh -c '
    echo "uid=$(id -u) gid=$(id -g)"
    touch /obu-root 2>&1 | sed "s/^/root_touch: /"
    grep -E "^(CapPrm|CapEff|CapBnd|NoNewPrivs):" /proc/self/status
    echo "backups=$(stat -c "%u:%g %a" /data/backups)"
    for t in pg_dump pg_restore psql; do echo "which $t=$(command -v $t)"; $t --version 2>&1 | sed "s/^/version $t: /"; echo "ldd_not_found $t=$(ldd /usr/local/bin/$t | grep -c "not found")"; done
  ' </dev/null >"$TMP/hard.out" 2>&1
  show "$TMP/hard.out" 20
  HARD_OK=no
  if grep -q '^uid=10001 gid=10001$' "$TMP/hard.out" && grep -q '^root_touch: .*Read-only file system' "$TMP/hard.out" \
    && grep -Eq '^CapEff:[[:space:]]*0000000000000000' "$TMP/hard.out" && grep -Eq '^CapBnd:[[:space:]]*0000000000000000' "$TMP/hard.out" \
    && grep -Eq '^NoNewPrivs:[[:space:]]*1' "$TMP/hard.out"; then HARD_OK=yes; fi
  ran=0
  for t in pg_dump pg_restore psql; do grep -Eq "^version $t: ($t \(PostgreSQL\)|$t: )" "$TMP/hard.out" && ran=$((ran + 1)); done
  if [ $HARD_OK = yes ] && [ $ran -eq 3 ]; then
    measured "1-2: 굳힌 조건의 표지(uid 10001, 루트 쓰기 거부, 권한 0, NoNewPrivs 1)가 있고 세 도구가 모두 돌았다(판 줄이나 도구의 진단 줄)"
  else
    unmeasured "1-2: 굳힌 조건의 표지가 없거나(HARD_OK=$HARD_OK) 돈 도구가 셋이 아니다($ran)"
  fi
else
  HARD_OK=no
  unmeasured "1-2: 이미지가 없다"
fi

# ---------------------------------------------------------------------------------------------
step "2-0. 데이터베이스: PostgreSQL 18 컨테이너, 호스트에서 uv run agent-os migrate 와 operator system-admin"
docker network create "$NET" >/dev/null
docker volume create "$V_PG" >/dev/null
POSTGRES_PASSWORD="$DB_PW" docker run -d --pull never --name "$PGC" --network "$NET" \
  --user 999:999 --init --read-only --cap-drop ALL --security-opt no-new-privileges:true \
  --tmpfs /var/run/postgresql -p "127.0.0.1:$PORT:5432" \
  -e POSTGRES_USER=agent_os -e POSTGRES_DB=agent_os -e POSTGRES_PASSWORD \
  -v "$V_PG":/var/lib/postgresql "$PG18_IMAGE" </dev/null >/dev/null 2>"$TMP/pg.run.err"
PG_RUN_RC=$?
READY=1
if [ $PG_RUN_RC -eq 0 ]; then
  i=0
  while [ $i -lt 60 ]; do
    if docker exec "$PGC" pg_isready -h 127.0.0.1 -U agent_os -d agent_os </dev/null >/dev/null 2>&1; then READY=0; break; fi
    sleep 2
    i=$((i + 1))
  done
else
  show "$TMP/pg.run.err" 5
fi
out "PostgreSQL 띄우기 종료 코드 $PG_RUN_RC, 준비 $([ $READY -eq 0 ] && echo 됨 || echo 안 됨), 서버 판 $(X agent_os 'SHOW server_version' 2>&1 | tr -d '\r')"
URL="postgresql://agent_os:$DB_PW@127.0.0.1:$PORT/agent_os"
# 이 프로브의 컨테이너가 떠서 준비된 때만 호스트 포트로 붙는다. 다른 서버가 그 포트를 쓰고 있으면 그 서버의 데이터베이스를 바꿀 수 있다.
if [ $PG_RUN_RC -eq 0 ] && [ $READY -eq 0 ]; then
  AGENT_OS_DATABASE_URL="$URL" uv run agent-os migrate </dev/null >"$TMP/migrate.out" 2>&1
  MIGRATE_RC=$?
  printf '%s\n' "$ADMIN_PW" | AGENT_OS_DATABASE_URL="$URL" uv run agent-os operator system-admin "$ADMIN" >"$TMP/admin.out" 2>&1
  ADMIN_RC=$?
else
  MIGRATE_RC=99
  ADMIN_RC=99
  : >"$TMP/migrate.out"
  : >"$TMP/admin.out"
  out "PostgreSQL 이 준비되지 않아 migrate 와 operator system-admin 을 돌리지 않았다"
fi
out "migrate 종료 코드 $MIGRATE_RC: $(tr -d '\r' <"$TMP/migrate.out" | tail -n 1)"
out "operator system-admin 종료 코드 $ADMIN_RC: $(tr -d '\r' <"$TMP/admin.out" | tail -n 1)"
X agent_os "SELECT 'acct|' || name || '|' || tier FROM operator_accounts ORDER BY name" >"$TMP/accts" 2>&1
TABLES="$(X agent_os "SELECT string_agg(tablename, ' ' ORDER BY tablename) FROM pg_tables WHERE schemaname = 'public'" 2>&1 | tr -d '\r')"
out "마이그레이션이 만든 public 의 표: $TABLES"
out "계정: $(tr -d '\r' <"$TMP/accts" | tr '\n' ' ')"
DB_OK=no
if [ $READY -eq 0 ] && [ $MIGRATE_RC -eq 0 ] && [ $ADMIN_RC -eq 0 ] && grep -q "^acct|$ADMIN|system_admin" "$TMP/accts" \
  && printf '%s' "$TABLES" | grep -q 'alembic_version' && printf '%s' "$TABLES" | grep -q 'operator_accounts'; then
  DB_OK=yes
  measured "2-0: 저장소의 마이그레이션이 표를 만들었고 명령이 시스템 관리자 계정을 넣었다"
else
  unmeasured "2-0: 데이터베이스를 준비하지 못했다"
  show "$TMP/migrate.out" 10
  show "$TMP/admin.out" 10
fi

# ---------------------------------------------------------------------------------------------
step "1-3. 굳힌 조건의 세 도구가 실제로 붙는다(psql 읽기, pg_dump 를 볼륨에, pg_restore 를 새 데이터베이스에)"
CONN_OK=no
if [ $DB_OK = yes ] && [ $TOOLS_RC -eq 0 ]; then
  tools "$TMP/c.psql.out" "$TMP/c.psql.err" psql -d agent_os -X -At -c "SELECT current_user || '|' || current_setting('server_version_num') || '|' || (SELECT count(*) FROM operator_accounts)"
  PSQL_RC=$?
  tools "$TMP/c.dump.out" "$TMP/c.dump.err" pg_dump -d agent_os -Fc -f /data/backups/db.dump
  DUMP_RC=$?
  tools "$TMP/c.stat.out" "$TMP/c.stat.err" sh -c 'stat -c "%s %u:%g %a" /data/backups/db.dump; head -c 5 /data/backups/db.dump; echo'
  snapshot agent_os "$TMP/src"
  SRC_OK=$?
  X agent_os "CREATE DATABASE obu_direct" >/dev/null 2>&1
  tools "$TMP/c.rest.out" "$TMP/c.rest.err" pg_restore -d obu_direct /data/backups/db.dump
  REST_RC=$?
  snapshot obu_direct "$TMP/direct"
  DIRECT_OK=$?
  out "psql 종료 코드 $PSQL_RC, 출력 $(tr -d '\r' <"$TMP/c.psql.out"), 오류 $(lines "$TMP/c.psql.err") 줄"
  out "pg_dump -Fc -f /data/backups/db.dump 종료 코드 $DUMP_RC, 오류 $(lines "$TMP/c.dump.err") 줄. 파일(바이트, 소유, 모드)과 첫 5바이트: $(tr -d '\r' <"$TMP/c.stat.out" | tr '\n' ' ')"
  out "pg_restore -d obu_direct 종료 코드 $REST_RC, 오류 $(lines "$TMP/c.rest.err") 줄. 원본과 평문 덤프가 $(same "$TMP/src" "$TMP/direct" && echo '글자 그대로 같다' || echo "다르다(다른 줄 $(diffcount "$TMP/src" "$TMP/direct"))")"
  out "원본 요약: $(brief "$TMP/src")"
  show "$TMP/c.psql.err" 3
  show "$TMP/c.dump.err" 3
  show "$TMP/c.rest.err" 3
  if [ "$HARD_OK" = yes ] && { [ $PSQL_RC -eq 0 ] || tool_diag psql "$TMP/c.psql.err"; } \
    && { [ $DUMP_RC -eq 0 ] || tool_diag pg_dump "$TMP/c.dump.err"; } && { [ $REST_RC -eq 0 ] || tool_diag pg_restore "$TMP/c.rest.err"; } \
    && [ $SRC_OK -eq 0 ] && [ $DIRECT_OK -eq 0 ]; then
    measured "1-3: 세 도구가 모두 돌았고(0 으로 끝남, 또는 도구의 진단 줄) 원본과 복원본의 평문 덤프를 읽었다"
  else
    unmeasured "1-3: 도구가 돌았다는 표지가 없거나 평문 덤프를 읽지 못했다"
  fi
  if [ $DUMP_RC -eq 0 ] && grep -q 'PGDMP' "$TMP/c.stat.out" && [ $SRC_OK -eq 0 ]; then CONN_OK=yes; fi
else
  unmeasured "1-3: 데이터베이스나 이미지가 없다"
fi

# ---------------------------------------------------------------------------------------------
step "2-1. 복원 전 상태와 입력을 만든다"
INPUT_OK=no
if [ $CONN_OK = yes ]; then
  for f in restore_pipe.sh restore_sql.sh two_tx.sh argv_scan.sh; do upload "$TMP/$f" "$f"; done
  # 자른 덤프 셋: 앞 절반, 끝 40바이트를 뗀 것, 끝 1바이트를 뗀 것.
  tools "$TMP/cut.out" "$TMP/cut.err" sh -c 's=$(stat -c %s /data/backups/db.dump); head -c $((s / 2)) /data/backups/db.dump >/data/backups/cut_half.dump; head -c $((s - 40)) /data/backups/db.dump >/data/backups/cut_40.dump; head -c $((s - 1)) /data/backups/db.dump >/data/backups/cut_1.dump; stat -c "%n %s" /data/backups/db.dump /data/backups/cut_half.dump /data/backups/cut_40.dump /data/backups/cut_1.dump'
  out "덤프와 자른 덤프(이름, 바이트):"
  show "$TMP/cut.out" 4
  # 틀린 문장을 끼운 SQL: pg_restore 가 푼 SQL 의 가운데(operator_accounts 의 주인 줄 바로 뒤)에 없는 함수를 부르는 줄 하나.
  tools "$TMP/sql.out" "$TMP/sql.err" sh -c 'pg_restore -f /data/backups/full.sql /data/backups/db.dump && sed "/^ALTER TABLE public.operator_accounts OWNER TO /a SELECT public.obu_no_such_function();" /data/backups/full.sql >/data/backups/bad.sql && echo "full_lines=$(wc -l </data/backups/full.sql) bad_lines=$(wc -l </data/backups/bad.sql) injected=$(grep -c obu_no_such_function /data/backups/bad.sql) at_line=$(grep -n obu_no_such_function /data/backups/bad.sql | cut -d: -f1)"'
  out "틀린 문장을 끼운 SQL: $(tr -d '\r' <"$TMP/sql.out")"
  # 복원 전 상태의 틀: 원본에 덤프에 없는 표 둘(하나는 외래 키로 operator_accounts 를 가리킨다), 더 든 계정과 기록 줄,
  # 바뀐 줄, 더 새 판인 척하는 alembic_version.
  cat >"$TMP/mutate.sql" <<'EOF'
CREATE TABLE public.obu_extra_plain (id integer PRIMARY KEY, note text NOT NULL);
INSERT INTO public.obu_extra_plain VALUES (1, 'a'), (2, 'b'), (3, 'c');
CREATE TABLE public.obu_extra_fk (id integer PRIMARY KEY, account text NOT NULL REFERENCES public.operator_accounts (name));
INSERT INTO public.operator_accounts (name, tier, password_hash, failures, created_at) VALUES ('obulater', 'admin', NULL, 0, now());
INSERT INTO public.obu_extra_fk VALUES (1, 'obuadmin'), (2, 'obulater');
INSERT INTO public.operator_login_records (occurred_at, kind, account) SELECT now(), 'obu_probe', 'obulater' FROM generate_series(1, 4);
UPDATE public.operator_accounts SET failures = 2 WHERE name = 'obuadmin';
UPDATE public.alembic_version SET version_num = '0003_obu_future';
EOF
  X agent_os "CREATE DATABASE obu_tpl TEMPLATE agent_os" >/dev/null 2>"$TMP/tpl.err"
  XF obu_tpl "$TMP/mutate.sql" >/dev/null 2>>"$TMP/tpl.err"
  snapshot obu_tpl "$TMP/tpl"
  TPL_OK=$?
  out "복원 전 상태(틀) 요약: $(brief "$TMP/tpl")"
  out "틀과 원본의 평문 덤프: $(same "$TMP/src" "$TMP/tpl" && echo '같다' || echo "다르다(다른 줄 $(diffcount "$TMP/src" "$TMP/tpl"))")"
  show "$TMP/tpl.err" 5
  if [ $TPL_OK -eq 0 ] && [ ! -s "$TMP/tpl.err" ] && ! same "$TMP/src" "$TMP/tpl" && grep -q '^table|obu_extra_fk|2|' "$TMP/tpl.sum" \
    && grep -q '^table|obu_extra_plain|3|' "$TMP/tpl.sum" && grep -q '^alembic|0003_obu_future' "$TMP/tpl.sum" \
    && grep -q 'injected=1 ' "$TMP/sql.out" && [ "$(grep -c '^/data/backups/cut_' "$TMP/cut.out")" = 3 ]; then
    INPUT_OK=yes
    measured "2-1: 틀이 원본과 다르고 덤프에 없는 표 둘이 있으며, 자른 덤프 셋과 틀린 문장 하나를 끼운 SQL 을 만들었다"
  else
    unmeasured "2-1: 복원 전 상태나 입력을 만들지 못했다"
  fi
else
  unmeasured "2-1: 덤프가 없다"
fi

# branch <이름> <설명> <표지 문구(정규식)> <표지를 찾을 곳: err> <명령...>: 틀에서 데이터베이스 하나를 떠서 명령을 돌리고 앞뒤를 견준다.
# 표지는 재려는 상황(예: pg_restore 가 자른 덤프에서 실패했다, 끼운 문장에 닿았다)이 그 회차에 실제로 났다는 문구다.
branch() {
  local name="$1" desc="$2" mark="$3"
  shift 3
  X agent_os "DROP DATABASE IF EXISTS $name" >/dev/null 2>&1
  X agent_os "CREATE DATABASE $name TEMPLATE obu_tpl" >/dev/null 2>"$TMP/$name.mk.err"
  snapshot "$name" "$TMP/$name.before"
  local before_ok=$?
  tools "$TMP/$name.out" "$TMP/$name.err" "$@"
  local rc=$?
  snapshot "$name" "$TMP/$name.after"
  local after_ok=$?
  out "--- $name: $desc"
  out "명령 종료 코드 $rc, 표준 오류에서 고른 줄:"
  grep -E '^(obu_|pg_restore: |psql:|ERROR:|DETAIL:|CONTEXT:)' "$TMP/$name.err" | grep -v '^DETAIL:  drop cascades' | head -n 8 | tr -d '\r' | sed 's/^/    | /'
  out "뒤 상태: $(brief "$TMP/$name.after")"
  out "복원 전과 평문 덤프: $(same "$TMP/$name.before" "$TMP/$name.after" && echo '글자 그대로 같다' || echo "다르다(다른 줄 $(diffcount "$TMP/$name.before" "$TMP/$name.after"))")"
  out "덤프(원본)와 평문 덤프: $(same "$TMP/src" "$TMP/$name.after" && echo '글자 그대로 같다' || echo "다르다(다른 줄 $(diffcount "$TMP/src" "$TMP/$name.after"))")"
  out "색인 수 $(X "$name" "SELECT count(*) FROM pg_indexes WHERE schemaname = 'public'" 2>&1 | tr -d '\r'), 제약 수 $(X "$name" "SELECT count(*) FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace WHERE n.nspname = 'public'" 2>&1 | tr -d '\r')"
  # 두 트랜잭션 갈래(obu_c_*)는 첫 `psql`(비우기)이 0으로 끝나 커밋된 뒤에 복원이 실패한 회차만 측정이다.
  step1_ok=0
  case "$name" in
    obu_c_*) grep -q '^obu_step1_rc=0' "$TMP/$name.err" || step1_ok=1 ;;
  esac
  if [ $before_ok -eq 0 ] && [ $after_ok -eq 0 ] && [ $step1_ok -eq 0 ] && same "$TMP/tpl" "$TMP/$name.before" && grep -Eq "$mark" "$TMP/$name.err"; then
    measured "$name: 복원 전이 틀과 같았고, 재려는 상황의 표지(/$mark/)가 있었고, 앞뒤를 읽었다"
  else
    unmeasured "$name: 복원 전이 틀과 다르거나 표지(/$mark/)가 없거나 앞뒤를 읽지 못했다(두 트랜잭션 갈래는 비우기의 종료 코드 0 표지도 본다)"
    show "$TMP/$name.err" 10
  fi
}

# ---------------------------------------------------------------------------------------------
step "2-2. (가) 성공 갈래: 멀쩡한 덤프를 한 트랜잭션으로"
if [ $INPUT_OK = yes ]; then
  # 표지: psql 이 앞머리의 DROP 을 실제로 돌렸다(덤프에 없는 표까지 지운다는 알림)와 파이프의 두 종료 코드 줄.
  branch obu_ok_pipe "파이프 그대로" 'drop cascades to table public.obu_extra_fk|drop cascades to table obu_extra_fk' bash /data/backups/restore_pipe.sh obu_ok_pipe /data/backups/db.dump pipe
  branch obu_ok_guard "가드를 붙인 파이프" 'drop cascades to table public.obu_extra_fk|drop cascades to table obu_extra_fk' bash /data/backups/restore_pipe.sh obu_ok_guard /data/backups/db.dump guard
else
  unmeasured "2-2: 입력이 없다"
fi

step "2-3. (나) 실패 갈래: 한 트랜잭션"
if [ $INPUT_OK = yes ]; then
  branch obu_n_half_pipe "앞 절반만 남긴 덤프, 파이프 그대로" '^pg_restore: error: ' bash /data/backups/restore_pipe.sh obu_n_half_pipe /data/backups/cut_half.dump pipe
  branch obu_n_40_pipe "끝 40바이트를 뗀 덤프, 파이프 그대로" '^pg_restore: error: ' bash /data/backups/restore_pipe.sh obu_n_40_pipe /data/backups/cut_40.dump pipe
  branch obu_n_half_guard "앞 절반만 남긴 덤프, 가드" '^pg_restore: error: ' bash /data/backups/restore_pipe.sh obu_n_half_guard /data/backups/cut_half.dump guard
  branch obu_n_40_guard "끝 40바이트를 뗀 덤프, 가드" '^pg_restore: error: ' bash /data/backups/restore_pipe.sh obu_n_40_guard /data/backups/cut_40.dump guard
  branch obu_n_bad "틀린 문장 하나를 끼운 SQL" 'obu_no_such_function\(\) does not exist' bash /data/backups/restore_sql.sh obu_n_bad /data/backups/bad.sql
else
  unmeasured "2-3: 입력이 없다"
fi

step "2-4. (다) 대조군: 비우기 따로, 복원 따로(트랜잭션 둘)"
if [ $INPUT_OK = yes ]; then
  branch obu_c_bad "틀린 문장 하나를 끼운 SQL" 'obu_no_such_function\(\) does not exist' bash /data/backups/two_tx.sh obu_c_bad /data/backups/bad.sql sql
  branch obu_c_40 "끝 40바이트를 뗀 덤프" '^pg_restore: error: ' bash /data/backups/two_tx.sh obu_c_40 /data/backups/cut_40.dump dump
else
  unmeasured "2-4: 입력이 없다"
fi

# ---------------------------------------------------------------------------------------------
step "3. 복원 전에 읽기만 하는 확인: pg_restore --list 와 pg_restore -f /dev/null"
if [ $INPUT_OK = yes ]; then
  for f in db cut_half cut_40 cut_1; do
    tools "$TMP/l.$f.out" "$TMP/l.$f.err" pg_restore --list "/data/backups/$f.dump"
    lrc=$?
    tools "$TMP/r.$f.out" "$TMP/r.$f.err" pg_restore -f /dev/null "/data/backups/$f.dump"
    rrc=$?
    out "$f: --list 종료 코드 $lrc(목차 줄 $(grep -c '^[0-9]' "$TMP/l.$f.out"), 오류 [$(tr -d '\r' <"$TMP/l.$f.err" | tr '\n' ' ')]), -f /dev/null 종료 코드 $rrc(오류 [$(tr -d '\r' <"$TMP/r.$f.err" | tr '\n' ' ')])"
    # 표지: 두 명령 모두 돌았다(0 으로 끝나며 --list 는 목차 머리를 찍었다, 또는 도구의 진단 줄).
    if { { [ $lrc -eq 0 ] && grep -q '^; Archive created at' "$TMP/l.$f.out"; } || tool_diag pg_restore "$TMP/l.$f.err"; } \
      && { [ $rrc -eq 0 ] || tool_diag pg_restore "$TMP/r.$f.err"; }; then
      measured "3-$f: 두 명령이 돌았다"
    else
      unmeasured "3-$f: 명령이 돌았다는 표지가 없다"
    fi
  done
else
  unmeasured "3: 입력이 없다"
fi

# ---------------------------------------------------------------------------------------------
step "4. 비밀번호: 명령줄과 오류 글"
if [ $CONN_OK = yes ]; then
  tools "$TMP/argv.out" "$TMP/argv.err" bash /data/backups/argv_scan.sh
  out "명령줄 훑기: $(tr -d '\r' <"$TMP/argv.out" | tr '\n' ' ')"
  if grep -q 'env_process_seen=1' "$TMP/argv.out" && grep -q 'url_process_seen=1 url_cmdline_has_password=1' "$TMP/argv.out"; then
    measured "4-1: 두 psql 이 도는 동안 명령줄을 읽었고, 주소에 넣은 비밀번호를 같은 방법이 찾았다(양성 대조)"
  else
    unmeasured "4-1: 도는 psql 을 보지 못했거나 양성 대조(주소의 비밀번호)를 찾지 못했다"
  fi
  # 틀린 비밀번호: 세 도구를 PGPASSWORD 로, psql 하나를 주소에 넣어.
  X agent_os "CREATE DATABASE obu_wrong" >/dev/null 2>&1
  OBU_PW_USE="$WRONG_PW" tools "$TMP/w.dump.out" "$TMP/w.dump.err" pg_dump -d agent_os -Fc -f /data/backups/w.dump
  OBU_PW_USE="$WRONG_PW" tools "$TMP/w.rest.out" "$TMP/w.rest.err" pg_restore -d obu_wrong /data/backups/db.dump
  OBU_PW_USE="$WRONG_PW" tools "$TMP/w.psql.out" "$TMP/w.psql.err" psql -d agent_os -X -At -c 'SELECT 1'
  OBU_PW_USE="$WRONG_PW" tools "$TMP/w.url.out" "$TMP/w.url.err" sh -c 'psql "postgresql://agent_os:${PGPASSWORD}@${PGHOST}/agent_os" -X -At -c "SELECT 1"'
  docker logs "$PGC" >"$TMP/pg.log" 2>&1
  LOGS_RC=$?
  W_OK=yes
  for w in dump rest psql url; do
    out "틀린 비밀번호 $w: 오류 [$(tr -d '\r' <"$TMP/w.$w.err" | head -n 2 | tr '\n' ' ')], 그 글에 틀린 비밀번호가 든 횟수 $(grep -cF "$WRONG_PW" "$TMP/w.$w.err")"
    grep -q 'password authentication failed for user "agent_os"' "$TMP/w.$w.err" || W_OK=no
  done
  out "서버 로그(docker logs 종료 코드 $LOGS_RC): 인증 실패 줄 $(grep -c 'password authentication failed' "$TMP/pg.log"), 틀린 비밀번호가 든 줄 $(grep -cF "$WRONG_PW" "$TMP/pg.log"), 맞는 비밀번호가 든 줄 $(grep -cF "$DB_PW" "$TMP/pg.log")"
  out "서버 로그의 인증 실패 줄 둘: $(grep -A1 -m 1 'password authentication failed' "$TMP/pg.log" | tr -d '\r' | tr '\n' ' ')"
  ALL_ERR_HITS=$(cat "$TMP"/*.err | grep -cF "$DB_PW")
  out "이 실행이 받은 모든 표준 오류 파일($(ls "$TMP"/*.err | wc -l) 개)에 맞는 비밀번호가 든 줄: $ALL_ERR_HITS"
  if [ $W_OK = yes ] && [ $LOGS_RC -eq 0 ] && grep -q 'password authentication failed' "$TMP/pg.log"; then
    measured "4-2: 네 길 모두 서버가 비밀번호를 거절했다는 줄이 있었다"
  else
    unmeasured "4-2: 거절됐다는 줄이 없는 길이 있다"
  fi
else
  unmeasured "4: 연결을 만들지 못했다"
fi

# ---------------------------------------------------------------------------------------------
step "5. 판 내기의 점검(Syft, Grype)"
cat >"$TMP/parse.py" <<'EOF'
import json
import re
import sys

pat = re.compile(r"postgres|libpq|pg_dump|pg_restore|psql", re.I)
kind, path = sys.argv[1], sys.argv[2]
with open(path, encoding="utf-8") as f:
    d = json.load(f)
if kind == "spdx":
    pk = d.get("packages", [])
    hits = [p for p in pk if pat.search(p.get("name", "")) or pat.search(str(p.get("sourceInfo", "")))]
    print(f"packages={len(pk)} pg={len(hits)}")
    for p in hits:
        print(f"pg|{p.get('name')}|{p.get('versionInfo')}|{str(p.get('sourceInfo', ''))[:140]}")
elif kind == "syft":
    arts = d.get("artifacts", [])
    hits = [a for a in arts if pat.search(a.get("name", "")) or any(pat.search(x.get("path", "")) for x in a.get("locations", []))]
    files = d.get("files") or []
    fhits = [x.get("location", {}).get("path", "") for x in files if pat.search(x.get("location", {}).get("path", ""))]
    print(f"artifacts={len(arts)} pg={len(hits)} files={len(files)} pg_files={len(fhits)}")
    for a in hits:
        print(f"pg|{a.get('name')}|{a.get('version')}|{a.get('type')}|{','.join(x.get('path', '') for x in a.get('locations', []))[:160]}")
    for p in fhits[:10]:
        print(f"pgfile|{p}")
elif kind == "grype":
    m = d.get("matches", [])
    hits = [x for x in m if pat.search(x.get("artifact", {}).get("name", ""))]
    print(f"matches={len(m)} pg={len(hits)}")
    for x in hits:
        a = x.get("artifact", {})
        v = x.get("vulnerability", {})
        print(f"pg|{a.get('name')}|{a.get('version')}|{v.get('id')}|{v.get('severity')}")
    db = d.get("descriptor", {}).get("db", {})
    print("db=" + json.dumps(db, ensure_ascii=False)[:300])
elif kind == "spdxnames":
    for p in d.get("packages", []):
        print(f"{p.get('name')}|{p.get('versionInfo')}|{str(p.get('sourceInfo', ''))[:160]}")
elif kind == "grypeids":
    for x in d.get("matches", []):
        a = x.get("artifact", {})
        locs = ",".join(loc.get("path", "") for loc in a.get("locations", []))
        print(f"{a.get('name')}|{a.get('version')}|{a.get('type')}|{x.get('vulnerability', {}).get('id')}|{locs[:120]}")
elif kind == "sevfix":
    # 5-3 의 표지. 거르지 않은 JSON 에서 고칠 수 있는(fix.state == "fixed") 매치를 심각도별로 센다.
    # 문턱 실행(--only-fixed --fail-on critical)의 종료 코드를 이 수와 따로 맞대기 위한 것이다.
    order = ["Negligible", "Low", "Medium", "High", "Critical"]
    m = d.get("matches", [])
    fixed = [x for x in m if x.get("vulnerability", {}).get("fix", {}).get("state") == "fixed"]
    by = {s: 0 for s in order}
    for x in fixed:
        s = x.get("vulnerability", {}).get("severity", "")
        by[s] = by.get(s, 0) + 1
    ge_low = sum(by.get(s, 0) for s in ["Low", "Medium", "High", "Critical"])
    print(f"fixed={len(fixed)} fixed_critical={by.get('Critical', 0)} fixed_ge_low={ge_low} " + " ".join(f"{s}={by.get(s, 0)}" for s in order))
    for x in m:
        a = x.get("artifact", {})
        v = x.get("vulnerability", {})
        f = v.get("fix", {})
        if v.get("severity") == "Critical" and f.get("state") == "fixed":
            print(f"fc|{a.get('name')}|{a.get('version')}|{v.get('id')}|{','.join(f.get('versions', []))}")
        if a.get("name") == "krb5":
            print(f"krb5|{a.get('version')}|{v.get('id')}|{v.get('severity')}|{f.get('state')}|{','.join(f.get('versions', []))}")
EOF
SCAN_OK=no
if [ $TOOLS_RC -eq 0 ]; then
  docker volume create "$V_SCAN" >/dev/null
  for pair in "base:$IMG_BASE" "tools:$IMG_TOOLS" "pg18:$PG18_IMAGE"; do
    n="${pair%%:*}"
    img="${pair#*:}"
    docker save "$img" | docker run --rm -i --pull never --name "$RUNNER" --user 0 -v "$V_SCAN":/in "$IMG_BASE" sh -c 'cat > "/in/$0.tar"; stat -c %s "/in/$0.tar"' "$n" >"$TMP/save.$n" 2>&1
    out "docker save $n: $(tr -d '\r' <"$TMP/save.$n") 바이트"
  done
  syft_ok=0
  for n in base tools pg18; do
    docker run --rm --pull never --name "$RUNNER" -e SYFT_CHECK_FOR_APP_UPDATE=false -v "$V_SCAN":/in:ro "$SYFT_IMAGE" \
      "docker-archive:/in/$n.tar" -o spdx-json </dev/null >"$TMP/sbom.$n.json" 2>"$TMP/sbom.$n.err"
    src=$?
    uv run python "$(native "$TMP/parse.py")" spdx "$(native "$TMP/sbom.$n.json")" >"$TMP/sbom.$n.txt" 2>&1
    prc=$?
    out "Syft(spdx-json) $n: 종료 코드 $src, $(head -n 1 "$TMP/sbom.$n.txt" | tr -d '\r')"
    sed -n '2,12p' "$TMP/sbom.$n.txt" | tr -d '\r' | sed 's/^/    | /'
    if [ $src -eq 0 ] && [ $prc -eq 0 ] && grep -Eq '^packages=[1-9]' "$TMP/sbom.$n.txt"; then syft_ok=$((syft_ok + 1)); fi
  done
  # 옮긴 이미지에만 있는 SBOM 항목(이름|판|출처). 이름 패턴에 걸리지 않는 항목도 보려고 통째로 견준다.
  for n in base tools; do
    uv run python "$(native "$TMP/parse.py")" spdxnames "$(native "$TMP/sbom.$n.json")" 2>&1 | tr -d '\r' | sort >"$TMP/names.$n"
  done
  out "SPDX 항목 가운데 옮긴 이미지에만 있는 것 $(comm -13 "$TMP/names.base" "$TMP/names.tools" | grep -c .) 개, 옮기지 않은 이미지에만 있는 것 $(comm -23 "$TMP/names.base" "$TMP/names.tools" | grep -c .) 개(문서 이름 줄 포함):"
  comm -13 "$TMP/names.base" "$TMP/names.tools" | head -n 8 | sed 's/^/    | +/'
  comm -23 "$TMP/names.base" "$TMP/names.tools" | head -n 8 | sed 's/^/    | -/'
  docker run --rm --pull never --name "$RUNNER" -e SYFT_CHECK_FOR_APP_UPDATE=false -v "$V_SCAN":/in:ro "$SYFT_IMAGE" \
    docker-archive:/in/tools.tar -o syft-json </dev/null >"$TMP/syft.tools.json" 2>"$TMP/syft.tools.err"
  sjrc=$?
  uv run python "$(native "$TMP/parse.py")" syft "$(native "$TMP/syft.tools.json")" >"$TMP/syft.tools.txt" 2>&1
  out "Syft(syft-json, 파일 위치까지) tools: 종료 코드 $sjrc, $(head -n 1 "$TMP/syft.tools.txt" | tr -d '\r')"
  sed -n '2,12p' "$TMP/syft.tools.txt" | tr -d '\r' | sed 's/^/    | /'
  # 양성 대조: postgres 18 이미지에서 Syft 가 PostgreSQL 패키지를 찾는다.
  if [ $syft_ok -eq 3 ] && grep -Eq '^pg\|libpq5\|' "$TMP/sbom.pg18.txt" && grep -Eq '^artifacts=[1-9]' "$TMP/syft.tools.txt"; then
    SCAN_OK=yes
    measured "5-1: Syft 가 세 이미지를 훑었고 양성 대조(postgres 18 이미지의 libpq5 패키지)가 잡혔다"
  else
    unmeasured "5-1: Syft 가 끝나지 않았거나 양성 대조가 잡히지 않았다"
    show "$TMP/sbom.base.err" 5
  fi
  docker volume create "$V_GRYPE" >/dev/null
  grype() {
    docker run --rm --pull never --name "$RUNNER" -v "$V_GRYPE":/cache -e GRYPE_DB_CACHE_DIR=/cache \
      -e GRYPE_CHECK_FOR_APP_UPDATE=false -e GRYPE_DB_AUTO_UPDATE=false -v "$V_SCAN":/in:ro "$GRYPE_IMAGE" "$@" </dev/null
  }
  g0=$SECONDS
  grype db update >"$TMP/grype.db.out" 2>&1
  gdb=$?
  grype db status >>"$TMP/grype.db.out" 2>&1
  out "Grype DB 받기 종료 코드 $gdb, $((SECONDS - g0))초. 상태:"
  grep -Ei 'built|schema|status|from' "$TMP/grype.db.out" | head -n 6 | tr -d '\r' | sed 's/^/    | /'
  grype_ok=0
  for n in base tools pg18; do
    grype "docker-archive:/in/$n.tar" -o json >"$TMP/grype.$n.json" 2>"$TMP/grype.$n.err"
    grc=$?
    uv run python "$(native "$TMP/parse.py")" grype "$(native "$TMP/grype.$n.json")" >"$TMP/grype.$n.txt" 2>&1
    prc=$?
    out "Grype $n: 종료 코드 $grc, $(head -n 1 "$TMP/grype.$n.txt" | tr -d '\r')"
    grep '^pg|' "$TMP/grype.$n.txt" | cut -d'|' -f2-5 | sort | uniq -c | sort -rn | head -n 8 | tr -d '\r' | sed 's/^/    | /'
    if [ $grc -eq 0 ] && [ $prc -eq 0 ] && grep -q '^matches=' "$TMP/grype.$n.txt"; then grype_ok=$((grype_ok + 1)); fi
  done
  out "Grype 매치의 PostgreSQL 관련 패키지 이름: pg18 [$(grep '^pg|' "$TMP/grype.pg18.txt" | cut -d'|' -f2 | sort -u | tr '\n' ' ')]"
  for n in base tools; do
    uv run python "$(native "$TMP/parse.py")" grypeids "$(native "$TMP/grype.$n.json")" 2>&1 | tr -d '\r' | sort >"$TMP/gids.$n"
  done
  out "Grype 매치(패키지|판|종류|취약점|위치) 가운데 옮긴 이미지에만 있는 것 $(comm -13 "$TMP/gids.base" "$TMP/gids.tools" | grep -c .) 개, 옮기지 않은 이미지에만 있는 것 $(comm -23 "$TMP/gids.base" "$TMP/gids.tools" | grep -c .) 개:"
  comm -13 "$TMP/gids.base" "$TMP/gids.tools" | head -n 12 | sed 's/^/    | +/'
  comm -23 "$TMP/gids.base" "$TMP/gids.tools" | head -n 12 | sed 's/^/    | -/'
  if [ $gdb -eq 0 ] && [ $grype_ok -eq 3 ]; then
    measured "5-2: Grype 가 DB 를 받고 세 이미지를 훑어 JSON 을 냈다"
  else
    unmeasured "5-2: Grype 가 DB 를 받지 못했거나 훑기가 끝나지 않았다"
    show "$TMP/grype.db.out" 5
  fi
  # 5-3: 판 내기의 문턱 실행(release.yml 과 같은 --only-fixed --fail-on critical)이 세 이미지에서 걸리는가.
  # 종료 코드는 release.yml 의 case 대로 0(걸리지 않음), 2(걸림), 그 밖(점검 실패)이다.
  # 표지: 종료 코드가 5-2 의 거르지 않은 JSON 에서 따로 센 '고칠 수 있는 Critical' 수와 맞는다(0 이면 0, 1 이상이면 2).
  # 양성 대조: 고칠 수 있는 Low 이상이 가장 많은 이미지에 --fail-on low 를 돌려 2 가 나는지 본다(문턱이 실제로 걸리는 길).
  if [ $gdb -eq 0 ] && [ $grype_ok -eq 3 ]; then
    th_ok=0
    best=""
    best_n=0
    for n in base tools pg18; do
      uv run python "$(native "$TMP/parse.py")" sevfix "$(native "$TMP/grype.$n.json")" >"$TMP/sevfix.$n.txt" 2>&1
      fc="$(head -n 1 "$TMP/sevfix.$n.txt" | tr -d '\r' | sed -n 's/.*fixed_critical=\([0-9]*\).*/\1/p')"
      gl="$(head -n 1 "$TMP/sevfix.$n.txt" | tr -d '\r' | sed -n 's/.*fixed_ge_low=\([0-9]*\).*/\1/p')"
      grype "docker-archive:/in/$n.tar" --only-fixed --fail-on critical -o json >"$TMP/th.$n.json" 2>"$TMP/th.$n.err"
      tc=$?
      out "문턱 실행 $n: 종료 코드 $tc, 거르지 않은 JSON 의 $(head -n 1 "$TMP/sevfix.$n.txt" | tr -d '\r')"
      grep '^fc|' "$TMP/sevfix.$n.txt" | head -n 12 | tr -d '\r' | sed 's/^/    | /'
      if [ "$n" = tools ]; then grep '^krb5|' "$TMP/sevfix.$n.txt" | tr -d '\r' | sed 's/^/    | /'; fi
      if [ -n "$fc" ] && { { [ "$fc" -eq 0 ] && [ $tc -eq 0 ]; } || { [ "$fc" -gt 0 ] && [ $tc -eq 2 ]; }; }; then
        th_ok=$((th_ok + 1))
      else
        out "  표지가 맞지 않는다(고칠 수 있는 Critical $fc, 종료 코드 $tc)"
        show "$TMP/th.$n.err" 5
      fi
      if [ -n "$gl" ] && [ "$gl" -gt "$best_n" ]; then best="$n"; best_n="$gl"; fi
    done
    pc=none
    if [ -n "$best" ]; then
      grype "docker-archive:/in/$best.tar" --only-fixed --fail-on low -o table >"$TMP/th.low.out" 2>"$TMP/th.low.err"
      pc=$?
      out "양성 대조 --fail-on low($best, 고칠 수 있는 Low 이상 $best_n 건): 종료 코드 $pc"
    fi
    if [ $th_ok -eq 3 ] && [ "$pc" = 2 ]; then
      measured "5-3: 세 이미지의 문턱 실행 종료 코드가 따로 센 고칠 수 있는 Critical 수와 맞았고, 양성 대조(--fail-on low)가 2 로 걸렸다"
    else
      unmeasured "5-3: 표지가 맞지 않는 이미지가 있거나 양성 대조가 걸리지 않았다(맞은 이미지 $th_ok, 대조 $pc)"
    fi
  else
    unmeasured "5-3: 5-2 가 끝나지 않아 문턱 실행을 하지 않았다"
  fi
else
  unmeasured "5: 이미지가 없다"
fi

# ---------------------------------------------------------------------------------------------
step "끝. 정리와 남은 자원"
cleanup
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
out "측정인 단계 $MEASURED 개, 측정이 아닌 단계 $UNMEASURED 개, 걸린 시간 $((SECONDS - T0))초"
if [ $UNMEASURED -ne 0 ] || [ $LEFT_RC -ne 0 ] || [ -n "$LEFT_C$LEFT_V$LEFT_N$LEFT_I" ]; then
  exit 1
fi
exit 0
