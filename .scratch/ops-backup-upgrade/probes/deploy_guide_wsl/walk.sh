#!/usr/bin/env bash
# 배포 안내(deploy/standalone/README.md)의 백업·복원·판 올림·판 되돌리기·새 서버로 옮기기·예시 플러그인 받기·
# 위젯 쪽 정기 백업(cron) 절의 명령을 이 PC의 WSL Ubuntu에서 처음부터 따라 쳐 보는 프로브(ops-backup-upgrade 15).
#
# 쓰는 법(WSL 안에서 root 로):
#   walk.sh <작업 폴더(절대 경로, WSL 파일시스템)> <묶음 폴더(리눅스 경로: agent-os-<판>.tar.gz 둘)> <기록을 둘 폴더>
#
# 운영자 계정은 uid 1000 으로 흉내 낸다. 이 WSL 에는 uid 1000 사용자가 없어 `setpriv` 로 uid·gid 1000 에 docker 그룹(gid 1000)
# 을 더해 명령을 친다(passwd 항목은 만들지 않는다). 안내에서 `sudo` 가 붙은 줄은 root 로 친다.
#
# 모든 측정은 `expect` 로 기록한다. 표지(출력의 문구)가 없는 회차는 측정이 아니라 UNMARKED 로 세고, 하나라도 있거나 어긋난
# 회차가 있으면 종료 코드가 1 이다. 비밀번호와 쿠키 값은 기록에 싣지 않는다(.env 는 읽어 찍지 않는다).
set -u

WORK=${1:?작업 폴더}
DIST=${2:?묶음 폴더}
OUTDIR=${3:?기록 폴더}
V1=0.1.0-rc.1
V2=0.1.0-rc.2
PROJ_A=agent-os-guide-a
PROJ_B=agent-os-guide-b
ADMIN=https://127.0.0.1:8443
MARKER=.deploy_guide_wsl_probe
OPERATOR_NAME=guideop

case $WORK in /*) ;; *) echo "작업 폴더는 절대 경로여야 한다: $WORK" >&2; exit 2 ;; esac
case $OUTDIR in /*) ;; *) echo "기록 폴더는 절대 경로여야 한다: $OUTDIR" >&2; exit 2 ;; esac
case $DIST in /*) ;; *) echo "묶음 폴더는 절대 경로여야 한다: $DIST" >&2; exit 2 ;; esac
[ "$(id -u)" = 0 ] || { echo "root 로 친다" >&2; exit 2; }

RESULTS=$OUTDIR/results.tsv
TRANSCRIPT=$OUTDIR/transcript.txt
TMP=$OUTDIR/.tmp
mkdir -p "$OUTDIR" "$TMP" || exit 2
: > "$RESULTS"
: > "$TRANSCRIPT"

BAD=0
PASS=0
INFO=0
RC=0
OUT=""
STDOUT=""
STDERR=""

CRON_STARTED=0
CRON_TOUCHED=0

report() { # 이름 상태 자세히
  printf '%s\t%s\t%s\n' "$2" "$1" "$3" >> "$RESULTS"
  echo "[$2] $1 :: $3"
  case $2 in
    PASS) PASS=$((PASS + 1)) ;;
    INFO) INFO=$((INFO + 1)) ;;
    *) BAD=$((BAD + 1)) ;;
  esac
}

marker_found() { printf '%s\n' "$OUT" | grep -qE -- "$1"; }

# 이름 기대종료코드 표지(정규식) 자세히. 표지가 없으면 측정이 아니다.
expect() {
  if ! marker_found "$3"; then
    report "$1" UNMARKED "표지 '$3' 가 출력에 없다(rc=$RC)"
    return 1
  fi
  if [ "$RC" -ne "$2" ]; then
    report "$1" FAIL "종료 코드 $RC, 기대 $2"
    return 1
  fi
  report "$1" PASS "$4"
}

# 기록만 하는 관찰(판정하지 않는다). 표지가 있을 때만 적는다.
observe() { # 이름 표지 자세히
  if marker_found "$2"; then
    report "$1" INFO "$3"
  else
    report "$1" UNMARKED "표지 '$2' 가 출력에 없다(rc=$RC)"
  fi
}

# 운영자(uid 1000)로 폴더 안에서 sh -c 로 명령 한 줄을 친다. 리다이렉트는 그 sh 가 열므로 파일 권한이 uid 1000 으로 걸린다.
op() { # 폴더 프로젝트 명령
  local dir=$1 proj=$2 cmd=$3
  printf '\n$ [%s] %s\n' "$proj" "$cmd" >> "$TRANSCRIPT"
  ( cd "$dir" && setpriv --reuid=1000 --regid=1000 --groups 1000 \
      env HOME="$WORK/home" DOCKER_CONFIG="$WORK/home/.docker" COMPOSE_PROJECT_NAME="$proj" \
          PW="${PW:-}" OPNAME="$OPERATOR_NAME" \
      sh -c "$cmd" ) > "$TMP/out" 2> "$TMP/err" < /dev/null
  RC=$?
  STDOUT=$(cat "$TMP/out")
  STDERR=$(cat "$TMP/err")
  OUT="$STDOUT"$'\n'"$STDERR"
  { printf '%s\n' "$OUT" | head -c 3000; echo "[종료 코드 $RC]"; } >> "$TRANSCRIPT"
}

# 터미널이 있는 것처럼 친다(script 가 pty 를 만든다). 표준 입력으로 답을 넘긴다.
op_tty() { # 폴더 프로젝트 명령 입력
  local dir=$1 proj=$2 cmd=$3 input=$4
  printf '\n$ [%s][pty, 입력 %s] %s\n' "$proj" "$(printf '%s' "$input" | tr '\n' ' ')" "$cmd" >> "$TRANSCRIPT"
  ( cd "$dir" && printf '%s' "$input" | setpriv --reuid=1000 --regid=1000 --groups 1000 \
      env HOME="$WORK/home" DOCKER_CONFIG="$WORK/home/.docker" COMPOSE_PROJECT_NAME="$proj" \
          PW="${PW:-}" TERM=dumb \
      script -qefc "$cmd" /dev/null ) > "$TMP/out" 2> "$TMP/err"
  RC=$?
  STDOUT=$(tr -d '\r' < "$TMP/out")
  STDERR=$(cat "$TMP/err")
  OUT="$STDOUT"$'\n'"$STDERR"
  { printf '%s\n' "$OUT" | head -c 3000; echo "[종료 코드 $RC]"; } >> "$TRANSCRIPT"
}

as_root() { # 명령 (root 로, 안내의 sudo 줄)
  printf '\n$ [root] %s\n' "$1" >> "$TRANSCRIPT"
  sh -c "$1" > "$TMP/out" 2> "$TMP/err" < /dev/null
  RC=$?
  STDOUT=$(cat "$TMP/out")
  STDERR=$(cat "$TMP/err")
  OUT="$STDOUT"$'\n'"$STDERR"
  { printf '%s\n' "$OUT" | head -c 1500; echo "[종료 코드 $RC]"; } >> "$TRANSCRIPT"
}

abort() {
  echo "중단: $*" >&2
  report "중단" FAIL "$*"
  finish 1
}

# ---------------------------------------------------------------------------------------------------------------------
# 정리. 작업 폴더를 지우기 전에 표지 파일을 본다(프로브 규칙: 인자 폴더를 지우는 프로브).
cleanup() {
  [ "${KEEP:-0}" = 1 ] && { echo "KEEP=1 이라 정리하지 않는다"; return; }
  if [ "$CRON_TOUCHED" = 1 ]; then
    if [ -f "$WORK/crontab.orig" ]; then crontab "$WORK/crontab.orig"; else crontab -r 2> /dev/null; fi
  fi
  [ "$CRON_STARTED" = 1 ] && service cron stop > /dev/null 2>&1
  for proj in "$PROJ_A" "$PROJ_B"; do
    for d in "$WORK"/a/agent-os-* "$WORK"/b/agent-os-*; do
      [ -f "$d/compose.yaml" ] || continue
      op "$d" "$proj" "docker compose down --volumes --remove-orphans --timeout 10" > /dev/null 2>&1
    done
  done
  if [ -d "$WORK" ] && [ -e "$WORK/$MARKER" ]; then
    rm -rf "$WORK" || echo "작업 폴더를 지우지 못했다: $WORK" >&2
  fi
}

finish() {
  cleanup
  # 기록에 임시 비밀번호가 값 그대로 남지 않게 지운다(프로브 규칙: 비밀은 기록에 싣지 않는다).
  for secret in "${DBPW:-}" "${WPW:-}" "${PW:-}"; do
    [ -n "$secret" ] && sed -i "s/$(printf '%s' "$secret" | sed 's/[][\/.*^$!]/\\&/g')/<비밀>/g" "$TRANSCRIPT" "$RESULTS"
  done
  echo "{\"pass\": $PASS, \"info\": $INFO, \"bad\": $BAD}" | tee "$OUTDIR/summary.json"
  [ "$BAD" -eq 0 ] && exit 0
  exit "${1:-1}"
}

# 이전 판이 남긴 작업 폴더. 표지가 있으면 컨테이너부터 내리고 지운다. 표지 없는 비지 않은 폴더는 건드리지 않는다.
if [ -e "$WORK" ]; then
  if [ -n "$(ls -A "$WORK" 2> /dev/null)" ] && [ ! -e "$WORK/$MARKER" ]; then
    echo "표지 없는 비지 않은 폴더라 지우지 않는다: $WORK" >&2
    exit 2
  fi
  if [ -e "$WORK/$MARKER" ]; then
    for proj in "$PROJ_A" "$PROJ_B"; do
      for d in "$WORK"/a/agent-os-* "$WORK"/b/agent-os-*; do
        [ -f "$d/compose.yaml" ] || continue
        ( cd "$d" && setpriv --reuid=1000 --regid=1000 --groups 1000 env HOME="$WORK/home" DOCKER_CONFIG="$WORK/home/.docker" COMPOSE_PROJECT_NAME="$proj" docker compose down --volumes --remove-orphans --timeout 10 ) > /dev/null 2>&1
      done
    done
    rm -rf "$WORK" || { echo "지우지 못했다: $WORK" >&2; exit 2; }
  fi
fi
mkdir -p "$WORK" || exit 2
touch "$WORK/$MARKER" || exit 2
mkdir -p "$WORK/home/.docker" "$WORK/a" "$WORK/b" "$WORK/out" "$WORK/out2" "$WORK/new" "$WORK/snap" || exit 2
chown -R 1000:1000 "$WORK/home" "$WORK/a" "$WORK/b" "$WORK/out" "$WORK/out2" "$WORK/new" "$WORK/snap" || exit 2
chmod 755 "$WORK"

PW="Aa1!$(openssl rand -hex 12)"
export PW

DIR_A=$WORK/a/agent-os-$V1
DIR_B=$WORK/b/agent-os-$V1

# ---------------------------------------------------------------------------------------------------------------------
# 0. 환경 사실
{
  echo "== 환경 =="
  uname -srm
  id
  readlink -f /usr/bin/docker
  docker info --format 'docker info 이름={{.Name}} 운영체제={{.OperatingSystem}} 서버={{.ServerVersion}}'
  docker compose version --short
} > "$TMP/env.txt" 2>&1
cat "$TMP/env.txt" >> "$TRANSCRIPT"
OUT=$(cat "$TMP/env.txt"); RC=0
observe "환경: 이 WSL 의 docker 는 Docker Desktop 데몬이다" "이름=docker-desktop" "$(grep '^docker info' "$TMP/env.txt")"

op "$WORK" "$PROJ_A" "docker compose version"
expect "환경: uid 1000 운영자(docker 그룹 gid 1000)가 docker compose 를 친다" 0 "Docker Compose version" "$STDOUT"

# 호스트의 발행 포트가 비어 있어야 한다(단독 배포는 443, 80, 8443, 3000 에 발행한다).
if docker ps --format '{{.Ports}}' | grep -qE '(:|^)(443|80|8443|3000)->'; then
  abort "호스트의 443·80·8443·3000 을 다른 컨테이너가 쥐고 있다. 비운 뒤 다시 친다"
fi

# ---------------------------------------------------------------------------------------------------------------------
# 1. 묶음 풀기(안내 2절)와 운영자가 채울 것(안내 3절)
op "$WORK/a" "$PROJ_A" "tar xzf '$DIST/agent-os-$V1.tar.gz'"
[ -f "$DIR_A/compose.yaml" ] || abort "묶음이 풀리지 않았다"
OUT="풀었다"; RC=0
report "묶음 풀기" PASS "$(ls "$DIR_A" | tr '\n' ' ')"

op "$DIR_A" "$PROJ_A" "cp .env.example .env && chmod 600 .env"
DBPW=$(openssl rand -hex 32)
WPW=$(openssl rand -hex 32)
op "$DIR_A" "$PROJ_A" "sed -i 's/^AGENT_OS_DATABASE_PASSWORD=.*/AGENT_OS_DATABASE_PASSWORD=$DBPW/; s/^WIDGET_ADMIN_DATABASE_PASSWORD=.*/WIDGET_ADMIN_DATABASE_PASSWORD=$WPW/' .env"
op "$DIR_A" "$PROJ_A" "stat -c '%a %U' .env | sed 's/^/.env 권한 소유: /'"
expect ".env 를 만들고 600 으로 닫았다" 0 "\.env 권한 소유: 600 " "$STDOUT"

# 인증서(안내 3-2)
op "$DIR_A" "$PROJ_A" "openssl req -x509 -newkey rsa:2048 -nodes -keyout tls/privkey.pem -out tls/fullchain.pem -days 30 -subj '/CN=agent.example.com' -addext 'subjectAltName=DNS:agent.example.com' && echo 인증서를_만들었다"
expect "스스로 서명한 인증서를 운영자가 만든다" 0 "인증서를_만들었다" ""
as_root "chown root:101 '$DIR_A/tls/privkey.pem' && chmod 640 '$DIR_A/tls/privkey.pem' && stat -c '%U:%g %a' '$DIR_A/tls/privkey.pem'"
expect "키 파일의 소유를 root:101 로 맞춘다(안내의 sudo 줄)" 0 "root:101 640" "$STDOUT"

# 위젯 테스트 페이지의 개인 키(안내 3-3)와 공개 키
op "$DIR_A" "$PROJ_A" "openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out portal/keys/portal.pem && echo 개인키를_만들었다"
expect "위젯 테스트 페이지의 개인 키를 만든다" 0 "개인키를_만들었다" ""
as_root "chown root:10001 '$DIR_A/portal/keys/portal.pem' && chmod 640 '$DIR_A/portal/keys/portal.pem' && openssl pkey -in '$DIR_A/portal/keys/portal.pem' -pubout > '$WORK/portal.pub' && chown 1000:1000 '$WORK/portal.pub' && head -1 '$WORK/portal.pub'"
expect "개인 키를 root:10001 640 으로 두고 공개 키를 뽑는다(sudo)" 0 "BEGIN PUBLIC KEY" ""

# 사이트 파일(안내 3-4): 틀의 issuer·allowed_origins·agents·kid 는 그대로 두고 공개 키만 붙여 넣는다.
op "$DIR_A" "$PROJ_A" "awk -v pub=$WORK/portal.pub 'BEGIN{skip=0} /^-----BEGIN PUBLIC KEY-----/{while((getline l < pub)>0) print l; skip=1; next} skip&&/^-----END PUBLIC KEY-----/{skip=0; next} !skip{print}' site/sites.toml > site/sites.toml.new && mv site/sites.toml.new site/sites.toml && grep -c 'BEGIN PUBLIC KEY' site/sites.toml"
expect "사이트 파일에 공개 키를 붙여 넣는다" 0 "^1" ""

# ---------------------------------------------------------------------------------------------------------------------
# 2. 띄우기(안내 4절)와 첫 계정
op "$DIR_A" "$PROJ_A" "docker compose up -d --wait --wait-timeout 600"
if [ "$RC" -ne 0 ]; then
  op "$DIR_A" "$PROJ_A" "docker compose ps --all; docker compose logs --no-color --tail 40"
  abort "docker compose up 이 종료 $RC"
fi
op "$DIR_A" "$PROJ_A" "docker compose ps"
expect "원본 배치가 모두 뜬다" 0 "serve .*healthy" ""

op "$DIR_A" "$PROJ_A" 'printf "%s\n" "$PW" | docker compose exec -T serve agent-os operator system-admin "$OPNAME"'
expect "첫 계정을 서버 명령으로 만든다" 0 "." "$(printf '%s' "$STDOUT" | head -c 120)"

# 에코 에이전트를 플러그인 볼륨에 넣는다(운영자가 플러그인을 설치하는 길. 복원이 플러그인 폴더도 되돌리는지 보려는 표지다).
ECHO_DIR=$WORK/echo-plugin
mkdir -p "$ECHO_DIR/agents/echo"
cat > "$ECHO_DIR/agents/echo/plugin.toml" << 'TOML'
schema_version = "1"
kind = "agent"
name = "echo"
version = "0.1.0"
entrypoint = "agent:Agent"
TOML
cat > "$ECHO_DIR/agents/echo/agent.py" << 'PY'
from collections.abc import AsyncIterator

from agent_os.sdk import AgentContext, Event, RunFinished


class Agent:
    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output=f"chars:{len(request)}")
PY
chown -R 1000:1000 "$ECHO_DIR"
op "$DIR_A" "$PROJ_A" "tar -C '$ECHO_DIR' -cf - . | docker compose run --rm --no-deps -T --entrypoint tar serve -C /app/plugins -xf - && docker compose exec -T serve ls /app/plugins/agents"
expect "에코 에이전트를 플러그인 볼륨에 넣는다" 0 "(^|\s)echo(\s|$)" "$(printf '%s' "$STDOUT" | tr '\n' ' ')"

# 위젯 설정 한 줄(안내 4절 "위젯 설정 넣기"와 같은 길)
cat > "$WORK/a/widget-settings.sql" << 'SQL'
INSERT INTO sites (name, agent, heading, theme, notice_full)
VALUES ('main', 'echo', '백업 확인 제목', 'jacho', $notice$고지 전문입니다.$notice$);
SQL
chown 1000:1000 "$WORK/a/widget-settings.sql"
op "$DIR_A" "$PROJ_A" "docker compose exec -T widget-admin-postgres psql -U widget_admin -d widget_admin -v ON_ERROR_STOP=1 < ../widget-settings.sql"
expect "위젯 설정을 넣는다" 0 "INSERT 0 1" ""

# ---------------------------------------------------------------------------------------------------------------------
# 도우미: 로그인해 쿠키를 받고, 실행을 만들고, 지금 상태를 한 파일로 찍는다(비밀 값은 기록에 싣지 않는다).
login_cookie() { # 출력 파일
  local hdr="$TMP/hdr" code
  code=$(curl -sk -D "$hdr" -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' \
    -d "{\"name\":\"$OPERATOR_NAME\",\"password\":\"$PW\"}" "$ADMIN/api/auth/login")
  grep -i '^set-cookie:' "$hdr" | sed 's/^[Ss]et-[Cc]ookie: *//; s/;.*//' | paste -sd ';' | sed 's/;/; /g' > "$1"
  printf '%s' "$code"
}

snapshot() { # 이름
  local out="$WORK/snap/$1" cookie ids id
  login_cookie "$WORK/snap/cookie.$1" > "$TMP/code"
  cookie=$(cat "$WORK/snap/cookie.$1")
  {
    echo "== 로그인 $(cat "$TMP/code")"
    echo "== 실행 목록"
    curl -sk -H "Cookie: $cookie" "$ADMIN/api/traces"
    echo
    ids=$(curl -sk -H "Cookie: $cookie" "$ADMIN/api/traces" | grep -oE '"run_id": ?"[^"]+"' | sed -E 's/.*"([^"]+)"$/\1/' | sort)
    for id in $ids; do
      echo "== 실행 $id"
      curl -sk -H "Cookie: $cookie" "$ADMIN/api/traces/$id"
      echo
    done
    echo "== 계정 이름이 보인다"
    curl -sk -H "Cookie: $cookie" "$ADMIN/api/accounts" | grep -c "\"$OPERATOR_NAME\""
    echo "== 위젯 설정"
    curl -sk "https://127.0.0.1/widget-settings/main"
    echo
  } > "$out" 2>&1
}

trace_files() { # 폴더 프로젝트 -> 트레이스 파일의 이름과 해시
  op "$1" "$2" "docker compose exec -T serve sh -c 'cd /data/traces && find . -type f -exec sha256sum {} + | sort -k2'"
  printf '%s\n' "$STDOUT"
}

# ---------------------------------------------------------------------------------------------------------------------
# 3. 원본에 실행 하나를 만들어 둔다
login_cookie "$WORK/snap/cookie.A" > "$TMP/code"
CODE=$(cat "$TMP/code")
OUT="로그인 $CODE"; RC=0
if [ "$CODE" = 204 ] || [ "$CODE" = 200 ]; then report "원본 배치에 로그인한다" PASS "상태 $CODE"; else report "원본 배치에 로그인한다" FAIL "상태 $CODE"; fi
COOKIE_A=$(cat "$WORK/snap/cookie.A")
REQ_TEXT="walk-$(openssl rand -hex 4)"
RUN_BODY=$(curl -sk -H "Cookie: $COOKIE_A" -H 'Content-Type: application/json' -d "{\"agent\":\"echo\",\"request\":\"$REQ_TEXT\"}" "$ADMIN/api/runs")
OUT=$RUN_BODY; RC=0
expect "에코 에이전트로 실행을 하나 만든다" 0 '"type":"run_finished"' "요청 글 $REQ_TEXT"

snapshot A0
OUT=$(cat "$WORK/snap/A0"); RC=0
expect "원본의 지금 상태를 찍는다(실행 1, 위젯 설정, 계정)" 0 "백업 확인 제목" ""
TRACES_A0=$(trace_files "$DIR_A" "$PROJ_A")
printf '%s\n' "$TRACES_A0" > "$WORK/snap/traces.A0"

# ---------------------------------------------------------------------------------------------------------------------
# 4. 백업(안내의 새 절): 서버를 띄운 채 한 번
SERVE_FOLDERS="--plugins-root /app/plugins --traces /data/traces --backups /data/backups"
op "$DIR_A" "$PROJ_A" "docker compose run --rm --no-deps -T serve agent-os backup create $SERVE_FOLDERS"
expect "Agent OS 쪽 백업을 서버가 뜬 채 만든다(-T)" 0 "^백업을 만들었다: " "$(printf '%s' "$STDOUT" | tail -1)"
LIVE_SERVE=$(printf '%s\n' "$STDOUT" | sed -n 's/^백업을 만들었다: //p' | head -1)

# -T 없이 터미널(pty)에서 친 위젯 쪽 백업. 위젯 관리 서버 이미지로 안내의 명령 꼴을 리눅스 셸에서 따라 친다.
op_tty "$DIR_A" "$PROJ_A" "docker compose run --rm --no-deps widget-admin widget-admin backup create --backups /data/backups" ""
expect "위젯 쪽 백업을 -T 없이 터미널에서 친다" 0 "백업을 만들었다: " "$(printf '%s' "$STDOUT" | tail -1)"

# -T 없이 터미널이 아닌 곳(파이프)에서 친 때의 행동. 이 안내가 -T 를 붙이는 까닭을 기록한다.
op "$DIR_A" "$PROJ_A" "docker compose run --rm --no-deps widget-admin widget-admin backup list --backups /data/backups"
observe "-T 없이 터미널이 아닌 곳에서 친 위젯 쪽 backup list" "." "종료 코드 $RC: $(printf '%s' "$OUT" | head -c 200 | tr '\n' ' ')"

op "$DIR_A" "$PROJ_A" "docker compose run --rm --no-deps -T serve agent-os backup list --backups /data/backups"
expect "백업 목록에 만든 백업이 보인다" 0 "$LIVE_SERVE" "$(printf '%s' "$STDOUT" | tail -2 | tr '\n' '|')"

# ---------------------------------------------------------------------------------------------------------------------
# 5. 판 올림 전의 백업(서버를 멈추고 두 쪽을 만든다)과 서버 밖으로 꺼내기
op "$DIR_A" "$PROJ_A" "docker compose stop serve widget-admin"
expect "서버 둘을 멈춘다" 0 "Stopped|stopped" ""
op "$DIR_A" "$PROJ_A" "docker compose run --rm --no-deps -T serve agent-os backup create $SERVE_FOLDERS"
expect "멈춘 뒤 Agent OS 쪽 백업" 0 "^백업을 만들었다: " ""
NAME_S=$(printf '%s\n' "$STDOUT" | sed -n 's/^백업을 만들었다: //p' | head -1)
op "$DIR_A" "$PROJ_A" "docker compose run --rm --no-deps -T widget-admin widget-admin backup create --backups /data/backups"
expect "멈춘 뒤 위젯 쪽 백업" 0 "^백업을 만들었다: " ""
NAME_W=$(printf '%s\n' "$STDOUT" | sed -n 's/^백업을 만들었다: //p' | head -1)

op "$DIR_A" "$PROJ_A" "docker compose cp serve:/data/backups/$NAME_S.tar ../../out/ && docker compose cp widget-admin:/data/backups/$NAME_W.tar ../../out/ && stat -c '%u:%g %a %n' ../../out/$NAME_S.tar ../../out/$NAME_W.tar"
expect "docker compose cp 로 두 백업을 꺼낸다" 0 "$NAME_W.tar" "$(printf '%s' "$STDOUT" | tr '\n' '|')"
observe "꺼낸 파일의 소유와 권한(cp 가 정한 값)" "$NAME_S" "$(printf '%s' "$STDOUT" | tr '\n' '|')"
op "$DIR_A" "$PROJ_A" "chmod 600 ../../out/$NAME_S.tar ../../out/$NAME_W.tar && sha256sum ../../out/$NAME_S.tar ../../out/$NAME_W.tar"
expect "꺼낸 파일을 600 으로 닫는다" 0 "$NAME_S.tar" "$(printf '%s' "$STDOUT" | awk '{print substr($1,1,12)}' | tr '\n' ' ')"
HASH_S=$(printf '%s\n' "$STDOUT" | awk -v n="$NAME_S.tar" '$2 ~ n {print $1}')
HASH_W=$(printf '%s\n' "$STDOUT" | awk -v n="$NAME_W.tar" '$2 ~ n {print $1}')

# ---------------------------------------------------------------------------------------------------------------------
# 6. 새 서버로 옮기기: 옛 서버를 멈추고, 배포 폴더를 통째로 옮기고, 볼륨이 없는 새 배치에 넣어 복원한다.
op "$DIR_A" "$PROJ_A" "docker compose stop"
expect "옛 서버의 컨테이너를 모두 멈춘다" 0 "." ""
# 안내가 적는 옮기기: root 로 tar -cp 해서 옮기고 root 로 tar -xp 로 푼다(소유와 권한이 남는다).
as_root "tar -C '$WORK/a' -cpf '$WORK/out/folder.tar' agent-os-$V1 && tar -C '$WORK/b' -xpf '$WORK/out/folder.tar' && stat -c '%U:%g %a' '$DIR_B/tls/privkey.pem' '$DIR_B/portal/keys/portal.pem' '$DIR_B/.env' && ls '$WORK/b'"
expect "배포 폴더를 새 서버로 옮긴다(root 의 tar -cpf 와 tar -xpf: 키 파일의 소유가 남는다)" 0 "root:101 640" ""
OUT=$(printf '%s\n%s\n' "$STDOUT" "$STDERR"); RC=0
expect "옮긴 portal.pem 은 root:10001 640 이다" 0 "root:10001 640" "$(printf '%s' "$STDOUT" | tr '\n' '|')"
rm -f "$WORK/out/folder.tar"
op "$DIR_B" "$PROJ_B" "docker volume ls --quiet --filter label=com.docker.compose.project=$PROJ_B | wc -l"
expect "새 배치에는 볼륨이 하나도 없다" 0 "^0" "$STDOUT"

op "$DIR_B" "$PROJ_B" "docker compose up -d --wait --wait-timeout 600 postgres widget-admin-postgres"
expect "새 서버에서 데이터베이스 둘만 띄운다" 0 "." ""

# 넣기(표준 입력 꼴). 운영자 계정(uid 1000) 소유의 600 파일이다.
PUT_S="docker compose run --rm --no-deps -T --entrypoint sh serve -c 'set -C; cat > /data/backups/$NAME_S.tar' < ../../out/$NAME_S.tar"
PUT_W="docker compose run --rm --no-deps -T --entrypoint sh widget-admin -c 'set -C; cat > /data/backups/$NAME_W.tar' < ../../out/$NAME_W.tar"
op "$DIR_B" "$PROJ_B" "$PUT_S"
expect "600 파일을 표준 입력 꼴로 Agent OS 쪽 백업 볼륨에 넣는다" 0 "." ""
op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T --entrypoint stat serve -c '%u:%g %a %s' /data/backups/$NAME_S.tar"
expect "넣은 파일이 uid 10001 소유다(Agent OS 쪽)" 0 "^10001:10001 " "$STDOUT"
op "$DIR_B" "$PROJ_B" "$PUT_W"
expect "600 파일을 위젯 쪽 백업 볼륨에 넣는다" 0 "." ""
op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T --entrypoint stat widget-admin -c '%u:%g %a %s' /data/backups/$NAME_W.tar"
expect "넣은 파일이 uid 10001 소유다(위젯 쪽)" 0 "^10001:10001 " "$STDOUT"
op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T --entrypoint sha256sum serve /data/backups/$NAME_S.tar"
expect "넣은 파일의 sha256 이 꺼낸 파일과 같다" 0 "^$HASH_S" ""

op "$DIR_B" "$PROJ_B" "$PUT_S"
expect "같은 이름을 한 번 더 넣으면 File exists 로 막힌다" 2 "File exists" "$(printf '%s' "$STDERR" | head -c 160)"
op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T --entrypoint sha256sum serve /data/backups/$NAME_S.tar"
expect "막힌 뒤에도 먼저 넣은 백업은 그대로다" 0 "^$HASH_S" ""

# 전송이 끊겨 반쯤 남은 파일: 같은 명령은 막히고, 복원 명령은 거절하며, 지우는 명령으로 치운 뒤 다시 넣을 수 있다.
PARTIAL=walk-partial
op "$DIR_B" "$PROJ_B" "head -c 4096 ../../out/$NAME_S.tar > ../../out/$PARTIAL.tar && docker compose run --rm --no-deps -T --entrypoint sh serve -c 'set -C; cat > /data/backups/$PARTIAL.tar' < ../../out/$PARTIAL.tar"
expect "반쯤 남은 백업을 일부러 만든다" 0 "." ""
op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T serve agent-os backup restore $PARTIAL --yes $SERVE_FOLDERS"
observe "반쯤 남은 백업은 복원 명령이 거절한다(종료 코드와 글)" "." "종료 코드 $RC: $(printf '%s' "$STDERR" | head -c 220 | tr '\n' ' ')"
[ "$RC" -ne 0 ] && report "반쯤 남은 백업의 복원은 0 이 아닌 코드로 끝난다" PASS "종료 코드 $RC" || report "반쯤 남은 백업의 복원은 0 이 아닌 코드로 끝난다" FAIL "종료 코드 0"
op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T --entrypoint sh serve -c 'set -C; cat > /data/backups/$PARTIAL.tar' < ../../out/$PARTIAL.tar"
expect "반쯤 남은 이름에 같은 명령을 다시 치면 막힌다" 2 "File exists" ""
op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T --entrypoint rm serve /data/backups/$PARTIAL.tar"
expect "지우는 명령으로 반쯤 남은 파일을 치운다" 0 "." ""
op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T --entrypoint sh serve -c 'set -C; cat > /data/backups/$PARTIAL.tar' < ../../out/$PARTIAL.tar && docker compose run --rm --no-deps -T --entrypoint rm serve /data/backups/$PARTIAL.tar"
expect "지운 뒤에는 같은 이름으로 다시 넣을 수 있다(그리고 치운다)" 0 "." ""
# 위젯 쪽도 같은 넣기·지우기가 선다.
op "$DIR_B" "$PROJ_B" "head -c 2048 ../../out/$NAME_W.tar > ../../out/walk-wpartial.tar && docker compose run --rm --no-deps -T --entrypoint sh widget-admin -c 'set -C; cat > /data/backups/walk-wpartial.tar' < ../../out/walk-wpartial.tar"
expect "위젯 쪽 반쯤 남은 백업을 일부러 만든다" 0 "." ""
op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T --entrypoint sh widget-admin -c 'set -C; cat > /data/backups/walk-wpartial.tar' < ../../out/walk-wpartial.tar"
expect "위젯 쪽 반쯤 남은 이름에 같은 명령을 다시 치면 File exists 로 막힌다" 2 "File exists" ""
op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T --entrypoint rm widget-admin /data/backups/walk-wpartial.tar"
expect "위젯 쪽 반쯤 남은 파일을 지우는 명령이 선다" 0 "." ""
op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T --entrypoint sh widget-admin -c 'set -C; cat > /data/backups/walk-wpartial.tar' < ../../out/walk-wpartial.tar && docker compose run --rm --no-deps -T --entrypoint rm widget-admin /data/backups/walk-wpartial.tar"
expect "위젯 쪽도 지운 뒤에는 같은 이름으로 다시 넣을 수 있다(그리고 치운다)" 0 "." ""

# 복원: 확인을 묻는 길과 묻지 않는 길
op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T serve agent-os backup restore $NAME_S $SERVE_FOLDERS"
expect "-T 만 주고 --yes 가 없으면 묻지 않고 거절한다" 1 "터미널이 아니다" "$(printf '%s' "$STDERR" | head -c 160)"

op_tty "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps serve agent-os backup restore $NAME_S $SERVE_FOLDERS" $'y\n'
expect "터미널에서 -T 없이 치면 묻는 글이 보이고 y 가 들어간다" 0 "계속하려면 y를 친다" ""
marker_found "^복원했다" && report "터미널 복원이 복원했다를 찍는다" PASS "$(printf '%s' "$OUT" | grep '복원했다' | head -1)" || report "터미널 복원이 복원했다를 찍는다" UNMARKED "복원했다 줄이 없다"
observe "복원 명령이 보인 확인 글(앞부분)" "." "$(printf '%s' "$OUT" | head -8 | tr '\n' '|' | head -c 500)"

op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T widget-admin widget-admin backup restore $NAME_W --yes --backups /data/backups"
expect "위젯 쪽을 -T --yes 로 복원한다(스크립트)" 0 "복원했다" ""
op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T widget-admin widget-admin backup restore $NAME_W --backups /data/backups"
expect "위젯 쪽도 -T 만 주고 --yes 가 없으면 거절한다" 1 "터미널이 아니다" ""

op "$DIR_B" "$PROJ_B" "docker compose up -d --wait --wait-timeout 600"
expect "복원한 서버를 띄운다" 0 "." ""
op "$DIR_B" "$PROJ_B" "docker compose logs migrate"
expect "복원한 서버의 migrate 는 올릴 것이 없다" 0 "표가 이미 마지막 판" "$(printf '%s' "$STDOUT" | tail -1 | head -c 160)"

snapshot B1
if cmp -s "$WORK/snap/A0" "$WORK/snap/B1"; then
  OUT="같다"; RC=0; expect "복원한 서버의 실행 목록, 트레이스 상세, 위젯 설정, 계정이 원본과 글자 그대로 같다" 0 "같다" "실행 $(grep -c '^== 실행 ' "$WORK/snap/B1")개"
else
  OUT="다르다"; RC=1; diff "$WORK/snap/A0" "$WORK/snap/B1" | head -20 >> "$TRANSCRIPT"; expect "복원한 서버의 상태가 원본과 같다" 0 "같다" ""
fi
TRACES_B1=$(trace_files "$DIR_B" "$PROJ_B")
if [ "$TRACES_B1" = "$TRACES_A0" ] && [ -n "$TRACES_A0" ]; then OUT="같다"; RC=0; expect "복원한 트레이스 파일의 이름과 해시가 원본과 같다" 0 "같다" "$(printf '%s\n' "$TRACES_B1" | wc -l)개 파일"; else OUT="다르다"; RC=1; expect "복원한 트레이스 파일이 원본과 같다" 0 "같다" ""; fi
op "$DIR_B" "$PROJ_B" "docker compose exec -T serve ls /app/plugins/agents"
expect "복원한 서버의 플러그인 폴더에 에코 에이전트가 있다" 0 "(^|\s)echo(\s|$)" ""

# 복원한 서버의 로그인: 백업 전에 받은 쿠키가 기한 안이면 통하고, rotate-key 뒤에는 끊긴다.
CODE=$(curl -sk -o /dev/null -w '%{http_code}' -H "Cookie: $COOKIE_A" "$ADMIN/api/accounts")
OUT="상태 $CODE"; RC=0
[ "$CODE" = 200 ] && report "옛 서버의 로그인 쿠키가 복원한 서버에서 통한다" PASS "GET /api/accounts $CODE" || report "옛 서버의 로그인 쿠키가 복원한 서버에서 통한다" FAIL "GET /api/accounts $CODE"
op "$DIR_B" "$PROJ_B" "docker compose exec -T serve agent-os operator rotate-key"
observe "rotate-key 를 친다" "." "종료 코드 $RC: $(printf '%s' "$OUT" | head -c 160 | tr '\n' ' ')"
# rotate-key 의 글: 도는 serve 는 10초 안에 새 키를 쓰고, 그 뒤에는 옛 키로 서명한 짧은 쿠키(접근 쿠키)를 받지 않는다.
# 갱신 쿠키가 함께 오면 갱신으로 로그인이 이어진다고 글이 적는다. 둘을 따로 본다.
sleep 15
ACCESS_ONLY=$(printf '%s' "$COOKIE_A" | tr ';' '\n' | sed 's/^ *//' | grep '^__Host-aos_at=' | head -1)
CODE=$(curl -sk -o /dev/null -w '%{http_code}' -H "Cookie: $ACCESS_ONLY" "$ADMIN/api/accounts")
OUT="상태 $CODE"; RC=0
[ "$CODE" = 401 ] && report "rotate-key 15초 뒤에는 옛 키로 서명한 접근 쿠키가 끊긴다" PASS "GET /api/accounts $CODE" || report "rotate-key 15초 뒤에는 옛 키로 서명한 접근 쿠키가 끊긴다" FAIL "GET /api/accounts $CODE"
CODE_FULL=$(curl -sk -o /dev/null -w '%{http_code}' -H "Cookie: $COOKIE_A" "$ADMIN/api/accounts")
report "rotate-key 15초 뒤 접근·갱신 쿠키를 함께 보내면" INFO "GET /api/accounts $CODE_FULL"

# ---------------------------------------------------------------------------------------------------------------------
# 7. 판 올림과 판 되돌리기(새 서버 B 를 지금 서버로 본다). rc.1 → rc.2 는 같은 이미지에 태그만 다르다.
#    표의 판이 바뀌는 올림은 이미 낸 판에서 올릴 때(03)의 원고가 맡고, 여기서는 안내의 차례를 따라 친다.
op "$DIR_B" "$PROJ_B" "docker compose stop serve widget-admin"
expect "올리기 전에 서버를 멈춘다" 0 "." ""
op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T serve agent-os backup create $SERVE_FOLDERS"
expect "올리기 전 백업(Agent OS 쪽)" 0 "^백업을 만들었다: " ""
PRE_S=$(printf '%s\n' "$STDOUT" | sed -n 's/^백업을 만들었다: //p' | head -1)
op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T widget-admin widget-admin backup create --backups /data/backups"
expect "올리기 전 백업(위젯 쪽)" 0 "^백업을 만들었다: " ""
PRE_W=$(printf '%s\n' "$STDOUT" | sed -n 's/^백업을 만들었다: //p' | head -1)
op "$DIR_B" "$PROJ_B" "docker compose cp serve:/data/backups/$PRE_S.tar ../../out2/ && docker compose cp widget-admin:/data/backups/$PRE_W.tar ../../out2/ && ls ../../out2"
expect "올리기 전 백업을 서버 밖으로 꺼낸다" 0 "$PRE_W.tar" ""

# 배포 폴더의 사본. 일반 사용자의 cp -a 는 root 소유(키 파일)를 남기지 못한다. 그 차이를 기록한다.
op "$WORK/b" "$PROJ_B" "cp -a agent-os-$V1 agent-os-$V1.before"
observe "운영자 계정의 cp -a 로 배포 폴더를 복사한 결과" "." "종료 코드 $RC: $(printf '%s' "$STDERR" | head -c 200 | tr '\n' ' ')"
as_root "rm -rf '$WORK/b/agent-os-$V1.before' && cp -a '$DIR_B' '$WORK/b/agent-os-$V1.before' && stat -c '%U:%g %a' '$WORK/b/agent-os-$V1.before/tls/privkey.pem'"
expect "배포 폴더의 사본을 sudo cp -a 로 남긴다(키 파일의 소유가 같다)" 0 "root:101 640" ""

# 새 판의 묶음을 풀고, 노트가 바꾸라고 한 파일(compose.yaml)을 새 묶음의 것으로 바꾸고, 판 번호를 바꾼다.
op "$WORK/new" "$PROJ_B" "tar xzf '$DIST/agent-os-$V2.tar.gz' && ls"
op "$DIR_B" "$PROJ_B" "cp ../../new/agent-os-$V2/compose.yaml compose.yaml && sed -i 's/^AGENT_OS_VERSION=.*/AGENT_OS_VERSION=$V2/' .env && grep '^AGENT_OS_VERSION=' .env"
expect "compose.yaml 을 새 묶음의 것으로 바꾸고 판 번호를 올린다" 0 "AGENT_OS_VERSION=$V2" ""
op "$DIR_B" "$PROJ_B" "docker compose up -d --wait --wait-timeout 600"
expect "새 판으로 띄운다" 0 "." ""
op "$DIR_B" "$PROJ_B" "docker compose ps serve --format '{{.Image}}'"
expect "떠 있는 serve 의 이미지 태그가 새 판이다" 0 ":$V2\$" "$STDOUT"
snapshot U1
OUT=$(cat "$WORK/snap/U1"); RC=0
expect "올린 뒤에도 실행과 위젯 설정이 그대로 보인다" 0 "백업 확인 제목" ""

# 올린 뒤 데이터를 하나 더 쌓는다(되돌리면 사라져야 한다).
login_cookie "$WORK/snap/cookie.U" > "$TMP/code"
COOKIE_U=$(cat "$WORK/snap/cookie.U")
curl -sk -H "Cookie: $COOKIE_U" -H 'Content-Type: application/json' -d '{"agent":"echo","request":"after-upgrade"}' "$ADMIN/api/runs" > "$TMP/run2"
OUT=$(cat "$TMP/run2"); RC=0
expect "올린 뒤 실행을 하나 더 만든다" 0 '"type":"run_finished"' ""
RUNS_AFTER=$(curl -sk -H "Cookie: $COOKIE_U" "$ADMIN/api/traces" | grep -oE '"run_id": ?"[^"]+"' | wc -l)

# 되돌리기: 서버를 멈추고 (지금 데이터를 남기려면 백업), 사본의 compose.yaml 과 판 번호로 되돌리고, 올리기 전 백업 둘을 복원한다.
op "$DIR_B" "$PROJ_B" "docker compose stop serve widget-admin"
expect "되돌리기 전에 서버를 멈춘다" 0 "." ""
op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T serve agent-os backup create $SERVE_FOLDERS"
expect "되돌리기 전에 지금 데이터를 백업해 둔다(Agent OS 쪽)" 0 "^백업을 만들었다: " ""
op "$DIR_B" "$PROJ_B" "cp ../agent-os-$V1.before/compose.yaml compose.yaml && cp ../agent-os-$V1.before/.env .env && grep '^AGENT_OS_VERSION=' .env"
expect "사본에서 compose.yaml 과 .env 를 되돌려 판 번호가 옛 판이다" 0 "AGENT_OS_VERSION=$V1" ""
op "$DIR_B" "$PROJ_B" "docker compose up -d --wait --wait-timeout 600 postgres widget-admin-postgres"
expect "되돌리기: 옛 compose.yaml 로 데이터베이스 둘을 띄운다(이미 떠 있어도 된다)" 0 "." ""
op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T serve agent-os backup restore $PRE_S --yes $SERVE_FOLDERS"
expect "옛 판의 이미지로 올리기 전 백업을 복원한다(Agent OS 쪽)" 0 "복원했다" ""
op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T widget-admin widget-admin backup restore $PRE_W --yes --backups /data/backups"
expect "옛 판의 이미지로 올리기 전 백업을 복원한다(위젯 쪽)" 0 "복원했다" ""
op "$DIR_B" "$PROJ_B" "docker compose up -d --wait --wait-timeout 600"
expect "옛 판으로 띄운다" 0 "." ""
op "$DIR_B" "$PROJ_B" "docker compose ps serve --format '{{.Image}}'"
expect "떠 있는 serve 의 이미지 태그가 옛 판이다" 0 ":$V1\$" "$STDOUT"
login_cookie "$WORK/snap/cookie.R" > "$TMP/code"
COOKIE_R=$(cat "$WORK/snap/cookie.R")
RUNS_BACK=$(curl -sk -H "Cookie: $COOKIE_R" "$ADMIN/api/traces" | grep -oE '"run_id": ?"[^"]+"' | wc -l)
OUT="올린 뒤 $RUNS_AFTER 되돌린 뒤 $RUNS_BACK"; RC=0
if [ "$RUNS_AFTER" -gt "$RUNS_BACK" ] && [ "$RUNS_BACK" -ge 1 ]; then report "되돌리면 올린 뒤 쌓은 실행이 사라진다" PASS "$OUT"; else report "되돌리면 올린 뒤 쌓은 실행이 사라진다" FAIL "$OUT"; fi

# ---------------------------------------------------------------------------------------------------------------------
# 8. 예시 플러그인 목록과 받기
for kind in agents mcp skills models; do
  op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T --entrypoint ls serve /usr/share/agent-os/plugins/$kind"
  observe "예시 플러그인 목록: $kind" "." "종료 코드 $RC: $(printf '%s' "$STDOUT" | tr '\n' ' ')"
done
# 같은 이름이 이미 있는 폴더에 받으면 어떻게 되는지(명세가 재지 않았다고 적은 것). 운영자가 고친 파일을 만든다.
op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T --entrypoint sh serve -c 'echo operator-edit >> /app/plugins/agents/calc/plugin.toml && echo operator-note > /app/plugins/agents/calc/extra.txt && ls /app/plugins/agents/calc'"
observe "받기 전: 운영자가 고친 calc" "extra.txt" "$(printf '%s' "$STDOUT" | tr '\n' ' ')"
# 안내가 시키는 '먼저 옮겨 두기': 호스트 폴더로 꺼낸다(docker compose cp 는 폴더도 꺼낸다).
op "$DIR_B" "$PROJ_B" "docker compose cp serve:/app/plugins/agents/calc ../../out/calc.before && ls ../../out/calc.before && tail -n 1 ../../out/calc.before/plugin.toml && stat -c '%u:%g' ../../out/calc.before"
expect "운영자가 고친 플러그인 폴더를 docker compose cp 로 호스트에 꺼내 둔다(고친 줄이 따라온다)" 0 "operator-edit" ""
op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T --entrypoint cp serve -r /usr/share/agent-os/plugins/agents/calc /app/plugins/agents/ && docker compose run --rm --no-deps -T --entrypoint sh serve -c 'ls /app/plugins/agents/calc; tail -c 60 /app/plugins/agents/calc/plugin.toml; ls -ld /app/plugins/agents/calc/calc 2>&1'"
observe "이미 있는 이름에 cp -r 로 받은 결과(겹쳐 쓰는지, 안쪽에 폴더를 만드는지)" "." "$(printf '%s' "$OUT" | tr '\n' '|' | head -c 400)"
# 없는 이름: 폴더를 지운 뒤 받으면 새 판의 것이 그대로 들어오고 소유가 10001 이다.
op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T --entrypoint rm serve -rf /app/plugins/agents/calc && docker compose run --rm --no-deps -T --entrypoint cp serve -r /usr/share/agent-os/plugins/agents/calc /app/plugins/agents/ && docker compose run --rm --no-deps -T --entrypoint stat serve -c '%u:%g %n' /app/plugins/agents/calc /app/plugins/agents/calc/plugin.toml"
expect "없는 이름은 받으면 새 판의 파일이 uid 10001 소유로 들어온다" 0 "^10001:10001 /app/plugins/agents/calc/plugin.toml" ""

# ---------------------------------------------------------------------------------------------------------------------
# 9. 위젯 쪽 정기 백업을 cron 에 건다. cron 은 셸의 환경 변수와 작업 폴더를 물려주지 않는다.
if ! service cron status > /dev/null 2>&1; then
  service cron start > /dev/null 2>&1 && CRON_STARTED=1
fi
crontab -l > "$WORK/crontab.orig" 2> /dev/null || rm -f "$WORK/crontab.orig"
CRON_TOUCHED=1
LOG_GOOD=$WORK/cron-good.log
LOG_NOTTY=$WORK/cron-notty.log
LOG_NOCD=$WORK/cron-nocd.log
KEEP_N=2
{
  echo "* * * * * cd $DIR_B && docker compose run --rm --no-deps -T widget-admin widget-admin backup create --backups /data/backups --keep $KEEP_N >> $LOG_GOOD 2>&1"
  echo "* * * * * cd $DIR_B && docker compose run --rm --no-deps widget-admin widget-admin backup list --backups /data/backups >> $LOG_NOTTY 2>&1"
  echo "* * * * * docker compose run --rm --no-deps -T widget-admin widget-admin backup list --backups /data/backups >> $LOG_NOCD 2>&1"
} > "$WORK/crontab.added"
{
  [ -f "$WORK/crontab.orig" ] && cat "$WORK/crontab.orig"
  echo "COMPOSE_PROJECT_NAME=$PROJ_B"
  cat "$WORK/crontab.added"
} > "$WORK/crontab.new"
crontab "$WORK/crontab.new"
# 기록에는 탐침이 더한 줄만 싣는다. 원래 crontab 에 든 비밀이 기록으로 새지 않게 합친 것은 찍지 않는다.
printf '\n$ crontab (root, 탐침이 더한 줄 셋)\n%s\n' "$(cat "$WORK/crontab.added")" >> "$TRANSCRIPT"
# 로그에 첫 줄(컨테이너 만드는 중)만 찍힌 때를 끝난 것으로 읽지 않도록, 끝 표지가 찍힐 때까지 기다린다.
for _ in $(seq 1 60); do
  grep -q '백업을 만들었다: ' "$LOG_GOOD" 2> /dev/null \
    && grep -qE 'widget-backup-|TTY' "$LOG_NOTTY" 2> /dev/null \
    && grep -q 'no configuration file provided' "$LOG_NOCD" 2> /dev/null && break
  sleep 5
done
OUT=$(cat "$LOG_GOOD" 2> /dev/null); RC=0
expect "cron 줄이 위젯 쪽 백업을 만든다(cd 와 -T 를 붙인 줄)" 0 "백업을 만들었다: " "$(printf '%s' "$OUT" | tail -1)"
OUT=$(cat "$LOG_NOTTY" 2> /dev/null); RC=0
observe "cron 에서 -T 를 빼면(터미널이 없다)" "." "$(printf '%s' "$OUT" | head -c 220 | tr '\n' ' ')"
OUT=$(cat "$LOG_NOCD" 2> /dev/null); RC=0
observe "cron 에서 cd 를 빼면(작업 폴더가 홈이다)" "." "$(printf '%s' "$OUT" | head -c 220 | tr '\n' ' ')"
# 지운다
crontab "$WORK/crontab.orig" 2> /dev/null || crontab -r 2> /dev/null
CRON_TOUCHED=0
# --keep 으로 오래된 것을 지운다. 위의 줄이 만든 것 말고 서버 명령으로 더 만들어 개수를 본다.
for _ in 1 2 3; do
  op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T widget-admin widget-admin backup create --backups /data/backups --keep $KEEP_N"
done
op "$DIR_B" "$PROJ_B" "docker compose run --rm --no-deps -T widget-admin widget-admin backup list --backups /data/backups"
observe "--keep $KEEP_N 으로 만든 뒤의 위젯 쪽 백업 목록" "." "$(printf '%s' "$STDOUT" | tr '\n' '|' | head -c 600)"

report "끝" INFO "정리하고 마친다"
finish 1
