#!/usr/bin/env bash
# upgrade_note/probe.sh
#
# 무엇을 재는가
#   업그레이드 노트(docs/release-notes/upgrade/backup-volumes.md)의 명령을 이 변경의 이미지와 배포 파일 묶음으로
#   그대로 쳐 본다. rc.6 의 배포 파일 묶음을 풀어 계정, 위젯 설정, 플러그인·트레이스 볼륨의 표지 파일을 만든 뒤
#     A. 노트 2번: 서버를 멈추고 rc.5 이후 판의 손 백업(덤프 둘, tar 둘)
#     B. 노트 3~4번: 새 묶음의 compose.yaml 로 바꾸고 판 번호를 바꿔 띄운다(표 판이 0003 으로 오른다)
#     C. 노트의 새 판 백업 명령 둘과 꺼내기 둘
#     D. 노트 첫 문단의 주장: 표 판이 올라간 데이터베이스를 옛 판의 migrate 가 거부한다
#     E. 노트 되돌리기 1~7: 옛 묶음 폴더로 돌아가 down -v, 데이터베이스 둘만 띄워 손 복원 넷, 띄운다
#     F. 노트 3번의 주의: command 를 바꿔 쓰는 운영자가 --backups 를 빼면 서버가 종료 코드 2 로 끝난다
#   명령은 노트에 글자 그대로 있는지(grep -F)를 먼저 보고 친다. 노트의 명령과 이 스크립트의 명령이 갈라지면
#   "[측정 아님]"이다.
#
# 노트와 다르게 치는 곳(까닭 포함)
#   - COMPOSE_PROJECT_NAME 으로 프로젝트 이름을 바꾼다(운영자의 compose.yaml 은 name: agent-os 이고 다른 배치와
#     겹치지 않게 하려는 것뿐이다).
#   - docker compose run/exec 에 -T 를 더한다(스크립트에는 터미널이 없다. 운영자의 터미널에서는 필요 없다).
#   - up 에 서비스 이름(serve widget-admin)을 붙인다. 프록시, 관리 화면, 위젯, 위젯 테스트 페이지는 운영자가 채울
#     파일(인증서 등)과 그 이미지가 따로 들어서 이 시험에서는 띄우지 않는다.
#   - 새 판의 이미지는 e2e-standalone 이 지어 둔 agent-os-e2e/*:0.1.0-rc.1 이다(로컬에서 지은 것이고 낸 판이 아니다).
#
# 다시 돌 때 필요한 것
#   Docker 데몬과 Compose, uv, openssl, git(태그 v0.1.0-rc.6), 로컬의 이미지 셋(njh6803/agent-os-runtime:0.1.0-rc.6,
#   njh6803/agent-os-widget-admin:0.1.0-rc.6, agent-os-e2e/agent-os-runtime:0.1.0-rc.1 과 agent-os-widget-admin).
#   새 판 이미지가 없으면 `pnpm -C web/packages/e2e-standalone exec playwright test` 를 한 번 쳐 짓는다.
#   호스트 포트를 발행하지 않는다. 자원 이름은 obu-probe-un- 으로 시작한다.
#
# 쓰는 법: bash .scratch/ops-backup-upgrade/probes/upgrade_note/probe.sh

export MSYS_NO_PATHCONV=1
set -u

OLDV=0.1.0-rc.6
OLDNS=njh6803
NEWV=0.1.0-rc.1
NEWNS=agent-os-e2e
P=obu-probe-un-note
ADMIN=obuadmin

HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../../../.." && pwd)"
NOTE="$REPO/docs/release-notes/upgrade/backup-volumes.md"

TMP=""
MEASURED=0
UNMEASURED=0

say() { printf '%s\n' "$*"; }
step() { printf '\n== %s ==\n' "$*"; }
out() { printf '  %s\n' "$*"; }
measured() { MEASURED=$((MEASURED + 1)); printf '  [측정] %s\n' "$*"; }
unmeasured() { UNMEASURED=$((UNMEASURED + 1)); printf '  [측정 아님] %s\n' "$*"; }
randhex() { head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n'; }
win() { cygpath -w "$1" 2>/dev/null || printf '%s' "$1"; }
squash() { tr -d '\r' | tr '\n' ' '; }

remove_project() {
  local p="$1" ids
  ids="$(docker ps -aq --filter "label=com.docker.compose.project=$p" | tr -d '\r')"
  [ -n "$ids" ] && docker rm -f -v $ids >/dev/null 2>&1
  ids="$(docker volume ls -q --filter "label=com.docker.compose.project=$p" | tr -d '\r')"
  [ -n "$ids" ] && docker volume rm -f $ids >/dev/null 2>&1
  ids="$(docker network ls -q --filter "label=com.docker.compose.project=$p" | tr -d '\r')"
  [ -n "$ids" ] && docker network rm $ids >/dev/null 2>&1
}
cleanup() {
  remove_project "$P"
  if [ -n "$TMP" ] && [ -f "$TMP/.obu-probe-un-tmp" ]; then rm -rf "$TMP"; fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM

# n <노트에 적힌 명령> [실제로 칠 명령]: 노트에 글자 그대로 있는지 보고, 친 명령을 `$ ` 머리로 남긴다.
n() {
  local noted="$1" actual="${2:-$1}"
  if ! grep -qF -- "$noted" "$NOTE"; then
    unmeasured "노트에 이 명령이 없다: $noted"
  fi
  printf '    $ %s\n' "$actual"
  bash -c "$actual"
}

# 값이 기대와 같을 때만 측정이다.
expect_eq() {
  local label="$1" want="$2" got="$3"
  if [ "$got" = "$want" ]; then measured "$label: $got"; else unmeasured "$label: 기대 '$want', 실제 '$got'"; fi
}
expect_has() {
  local label="$1" needle="$2" got="$3"
  case "$got" in
    *"$needle"*) measured "$label: '$needle' 가 있다" ;;
    *) unmeasured "$label: '$needle' 가 없다. 실제: $got" ;;
  esac
}

dbq() { docker compose exec -T "$1" psql -U "$2" -d "$2" -XAt -c "$3" 2>&1 | tr -d '\r' | tail -n 1; }
accounts() { dbq postgres agent_os "SELECT count(*) FROM operator_accounts"; }
sites() { dbq widget-admin-postgres widget_admin "SELECT count(*) FROM sites WHERE name = 'obu-site'"; }
revision() { dbq postgres agent_os "SELECT version_num FROM alembic_version"; }
inserve() { docker compose exec -T serve sh -c "$1" 2>&1 | tr -d '\r'; }

say "upgrade_note 프로브"
exec 3>&1
TMP="$(mktemp -d)"
touch "$TMP/.obu-probe-un-tmp"
remove_project "$P"
export COMPOSE_PROJECT_NAME="$P"
out "docker: $(docker version --format '{{.Server.Version}}' | tr -d '\r'), $(docker compose version | tr -d '\r')"
out "저장소 커밋: $(cd "$REPO" && git rev-parse HEAD)"

for image in "$OLDNS/agent-os-runtime:$OLDV" "$OLDNS/agent-os-widget-admin:$OLDV" "$NEWNS/agent-os-runtime:$NEWV" "$NEWNS/agent-os-widget-admin:$NEWV"; do
  if ! docker image inspect "$image" >/dev/null 2>&1; then
    unmeasured "로컬에 이미지가 없다: $image"
    say "측정 $MEASURED, 측정 아님 $UNMEASURED"
    exit 1
  fi
done
newtool="$(docker run --rm --pull never "$NEWNS/agent-os-runtime:$NEWV" pg_dump --version 2>&1 | tr -d '\r')"
expect_has "새 판 serve 이미지가 이 변경으로 지어졌다(백업 도구가 있다)" "PostgreSQL" "$newtool"

step "준비. rc.6 의 배포 파일 묶음으로 띄우고 데이터를 만든다"
mkdir -p "$TMP/x"
(cd "$REPO" && git archive --format=tar "v$OLDV" deploy/standalone) | tar -xf - -C "$TMP/x"
mv "$TMP/x/deploy/standalone" "$TMP/agent-os"
D="$TMP/agent-os"
sed -e "s/@AGENT_OS_VERSION@/$OLDV/" -e "s/@AGENT_OS_NAMESPACE@/$OLDNS/" \
  -e "s/^AGENT_OS_DATABASE_PASSWORD=.*/AGENT_OS_DATABASE_PASSWORD=$(randhex)$(randhex)/" \
  -e "s/^WIDGET_ADMIN_DATABASE_PASSWORD=.*/WIDGET_ADMIN_DATABASE_PASSWORD=$(randhex)$(randhex)/" \
  "$D/.env.example" >"$D/.env"
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$(win "$TMP/site.key")" 2>/dev/null
openssl pkey -in "$(win "$TMP/site.key")" -pubout -out "$(win "$TMP/site.pub")" 2>/dev/null
grep -q 'BEGIN PUBLIC KEY' "$TMP/site.pub" || unmeasured "사이트 파일에 넣을 공개 키를 만들지 못했다(openssl). serve 가 뜨지 못한다"
{
  printf 'schema_version = "1"\n\n[[sites]]\nissuer = "https://portal.example.test"\naudience = "agent-os"\n'
  printf 'allowed_origins = ["https://portal.example.test"]\nagents = ["calc"]\n\n[[sites.public_keys]]\nkid = "probe-1"\npem = """\n'
  tr -d '\r' <"$TMP/site.pub"
  printf '"""\n'
} >"$D/site/sites.toml"
cd "$D" || exit 1
docker compose up -d --wait --wait-timeout 240 serve widget-admin >"$TMP/up0.out" 2>&1
rc=$?
out "rc.6 up: 종료 코드 $rc"
if [ $rc -eq 0 ]; then measured "rc.6 의 serve 와 widget-admin 이 건강하게 떴다"; else unmeasured "rc.6 이 뜨지 못했다"; sed -n '1,10p' "$TMP/up0.out" | sed 's/^/    | /'; fi
projects="$(docker ps --filter "label=com.docker.compose.project=$P" -q | wc -l | tr -d ' ')"
if [ "$projects" -ge 4 ]; then measured "COMPOSE_PROJECT_NAME 이 compose.yaml 의 name: 을 이겼다(프로젝트 $P 의 컨테이너 $projects 개)"; else unmeasured "프로젝트 이름이 먹지 않았다(컨테이너 $projects 개)"; fi
printf '%s\n' "Aa1!$(randhex)" | docker compose exec -T serve agent-os operator system-admin "$ADMIN" >"$TMP/admin.out" 2>&1
dbq widget-admin-postgres widget_admin "INSERT INTO sites (name, agent) VALUES ('obu-site', 'calc')" >/dev/null
inserve 'echo obu > /data/traces/obu-marker.txt && echo obu > /app/plugins/obu-marker.txt && rm -rf /app/plugins/agents/assistant' >/dev/null
acc0="$(accounts)"; site0="$(sites)"
expect_eq "rc.6 의 서버가 rc.6 이다" "$OLDV" "$(inserve 'agent-os --version' | tail -n 1)"
expect_eq "백업 전 계정 수" "1" "$acc0"
expect_eq "백업 전 위젯 설정 줄 수" "1" "$site0"
expect_eq "백업 전 표 판" "0002" "$(revision)"
expect_eq "백업 전 예시 플러그인 assistant 가 없다" "calc" "$(inserve 'ls /app/plugins/agents' | tr '\n' ' ' | sed 's/ *$//')"

step "1. 노트 1번: 묶음 폴더 사본과 백업 폴더"
n "mkdir hand-backup new-backup" "mkdir ../hand-backup ../new-backup"
cp -r "$D" "$TMP/agent-os-old"
out "agent-os-old 사본을 만들었다(노트 1번의 cp -r agent-os agent-os-old 와 같다)"
grep -qF 'cp -r agent-os agent-os-old' "$NOTE" && measured "노트에 cp -r agent-os agent-os-old 가 있다" || unmeasured "노트에 사본 명령이 없다"

step "A. 노트 2번: rc.5 이후 판의 손 백업"
n 'docker compose stop serve widget-admin' >"$TMP/a1.out" 2>&1
n 'docker compose exec -T postgres pg_dump -U agent_os -d agent_os -Fc > ../hand-backup/agent-os.dump'
n 'docker compose exec -T widget-admin-postgres pg_dump -U widget_admin -d widget_admin -Fc > ../hand-backup/widget-admin.dump'
n 'docker compose run --rm --no-deps -T --entrypoint tar serve -C /app/plugins -cf - . > ../hand-backup/plugins.tar'
n 'docker compose run --rm --no-deps -T --entrypoint tar serve -C /data/traces -cf - . > ../hand-backup/traces.tar'
for f in agent-os.dump widget-admin.dump plugins.tar traces.tar; do
  size="$(wc -c <"$TMP/hand-backup/$f" | tr -d ' ')"
  if [ "$size" -gt 0 ]; then measured "백업 파일 $f 가 비지 않았다($size B)"; else unmeasured "백업 파일 $f 가 비었다"; fi
done
l1="$(docker compose exec -T postgres pg_restore -l <"$TMP/hand-backup/agent-os.dump" 2>&1 | grep -c ' TABLE public operator_accounts ')"
expect_eq "덤프가 pg_restore -l 로 읽히고 계정 표가 있다" "1" "$l1"
expect_has "트레이스 tar 에 표지 파일이 있다" "obu-marker.txt" "$(tar -tf "$TMP/hand-backup/traces.tar" | squash)"

step "B. 노트 3~4번: 새 묶음의 compose.yaml 로 바꾸고 새 판으로 띄운다"
(cd "$REPO" && uv run python tools/release.py bundle --number "$NEWV" --namespace "$NEWNS" --out "$(cygpath -w "$TMP/dist" 2>/dev/null || echo "$TMP/dist")") >"$TMP/bundle.out" 2>&1
tarball="$(tail -n 1 "$TMP/bundle.out" | tr -d '\r')"
mkdir -p "$TMP/new"
(cd "$REPO" && uv run python -I -c "import sys, tarfile; tarfile.open(sys.argv[1]).extractall(sys.argv[2], filter='data')" "$tarball" "$(cygpath -w "$TMP/new" 2>/dev/null || echo "$TMP/new")") >"$TMP/untar.err" 2>&1
newdir="$TMP/new/agent-os-$NEWV"
if [ -f "$newdir/compose.yaml" ]; then
  cp "$newdir/compose.yaml" "$D/compose.yaml"
  measured "새 묶음의 compose.yaml 로 바꿨다($(grep -c 'backups' "$D/compose.yaml") 줄에 backups)"
else
  unmeasured "새 묶음을 풀지 못했다: $(cat "$TMP/bundle.out" | tail -n 3 | squash)"
fi
sed -i -e "s/^AGENT_OS_VERSION=.*/AGENT_OS_VERSION=$NEWV/" -e "s/^AGENT_OS_NAMESPACE=.*/AGENT_OS_NAMESPACE=$NEWNS/" "$D/.env"
docker compose up -d --wait --wait-timeout 600 serve widget-admin >"$TMP/up1.out" 2>&1
rc=$?
out "새 판 up: 종료 코드 $rc"
if [ $rc -eq 0 ]; then measured "새 판의 serve 와 widget-admin 이 건강하게 떴다"; else unmeasured "새 판이 뜨지 못했다"; sed -n '1,12p' "$TMP/up1.out" | sed 's/^/    | /'; fi
expect_eq "새 판의 서버" "$NEWV" "$(inserve 'agent-os --version' | tail -n 1)"
expect_eq "표 판이 0003 으로 올랐다" "0003" "$(revision)"
expect_eq "올린 뒤 계정 수는 그대로" "$acc0" "$(accounts)"
expect_eq "올린 뒤 위젯 설정 줄 수는 그대로" "$site0" "$(sites)"
expect_eq "백업 예약 표가 생겼다" "backup_schedules" "$(dbq postgres agent_os "SELECT tablename FROM pg_tables WHERE tablename = 'backup_schedules'")"
expect_has "볼륨의 표지 파일이 남았다" "obu" "$(inserve 'cat /app/plugins/obu-marker.txt /data/traces/obu-marker.txt')"
expect_eq "백업 볼륨이 10001 소유다(serve)" "10001:10001" "$(inserve 'stat -c %u:%g /data/backups')"
expect_has "서버가 서버 잠금을 쥐었다(serve)" ".server.lock" "$(inserve 'ls -a /data/backups')"
expect_has "서버가 서버 잠금을 쥐었다(widget-admin)" ".server.lock" "$(docker compose exec -T widget-admin ls -a /data/backups | tr -d '\r' | squash)"

step "C. 노트의 새 판 백업 명령"
n 'docker compose stop serve widget-admin' >"$TMP/c0.out" 2>&1
n 'docker compose run --rm --no-deps serve agent-os backup create --plugins-root /app/plugins --traces /data/traces --backups /data/backups' \
  'docker compose run --rm --no-deps -T serve agent-os backup create --plugins-root /app/plugins --traces /data/traces --backups /data/backups' >"$TMP/c1.out" 2>&1
n 'docker compose run --rm --no-deps widget-admin widget-admin backup create --backups /data/backups' \
  'docker compose run --rm --no-deps -T widget-admin widget-admin backup create --backups /data/backups' >"$TMP/c2.out" 2>&1
a_name="$(sed -n 's/^백업을 만들었다: //p' "$TMP/c1.out" | tr -d '\r')"
w_name="$(sed -n 's/^백업을 만들었다: //p' "$TMP/c2.out" | tr -d '\r')"
out "Agent OS 쪽 이름: ${a_name:-읽지 못함}, 위젯 쪽 이름: ${w_name:-읽지 못함}"
if [ -n "$a_name" ] && [ -n "$w_name" ]; then measured "두 쪽의 backup create 가 이름을 찍었다"; else unmeasured "backup create 출력: $(squash <"$TMP/c1.out") / $(squash <"$TMP/c2.out")"; fi
n 'docker compose cp serve:/data/backups/<이름>.tar ../new-backup/' "docker compose cp serve:/data/backups/$a_name.tar ../new-backup/" >"$TMP/c3.out" 2>&1
out "cp(노트 1번이 만든 폴더로): 종료 코드 $?, $(squash <"$TMP/c3.out")"
n 'docker compose cp widget-admin:/data/backups/<이름>.tar ../new-backup/' "docker compose cp widget-admin:/data/backups/$w_name.tar ../new-backup/" >"$TMP/c4.out" 2>&1
out "cp(위젯): 종료 코드 $?, $(squash <"$TMP/c4.out")"
ls -l "$TMP/new-backup" 2>&1 | sed 's/^/    | /'
if [ -f "$TMP/new-backup/$a_name.tar" ] && [ -f "$TMP/new-backup/$w_name.tar" ]; then
  measured "꺼낸 파일 둘이 호스트에 있다"
else
  unmeasured "꺼낸 파일이 없다. new-backup 폴더를 만들라고 노트에 적어야 한다"
fi

step "D. 노트 첫 문단: 표 판이 올라간 데이터베이스를 옛 판의 migrate 가 거부한다"
(
  cd "$TMP/agent-os-old" && docker compose run --rm --no-deps -T migrate >"$TMP/d1.out" 2>&1
  echo "exit $?" >>"$TMP/d1.out"
)
out "옛 판 migrate: $(tail -n 3 "$TMP/d1.out" | squash)"
if grep -q '이 판보다 새롭습니다' "$TMP/d1.out" && ! grep -q '^exit 0' "$TMP/d1.out"; then
  measured "옛 판 migrate 가 '데이터베이스가 이 판보다 새롭습니다.'로 거부했다"
else
  unmeasured "옛 판 migrate 의 출력에 거부 글이 없다"
fi

step "E. 노트 되돌리기 1~7"
cd "$TMP/agent-os-old" || exit 1
n 'docker compose stop serve widget-admin' >"$TMP/e1.out" 2>&1
n 'docker compose down -v' >"$TMP/e3.out" 2>&1
left="$(docker volume ls -q --filter "label=com.docker.compose.project=$P" | tr -d '\r' | sed "s/^${P}_//" | tr '\n' ' ')"
out "down -v 뒤 남은 볼륨: $left"
case "$left" in
  *backups*widget-backups* | *widget-backups*backups*) measured "옛 compose 의 down -v 는 새 백업 볼륨 둘을 남겼다" ;;
  *) unmeasured "백업 볼륨 둘이 남지 않았다: $left" ;;
esac
case "$left" in
  *database* | *plugins* | *traces*) unmeasured "옛 compose 가 아는 볼륨이 남았다: $left" ;;
  *) measured "옛 compose 가 아는 볼륨(database, plugins, traces, widget-database)은 모두 지워졌다" ;;
esac
n 'docker compose up -d --wait --wait-timeout 120 postgres' 'docker compose up -d --wait --wait-timeout 120 postgres widget-admin-postgres' >"$TMP/e4.out" 2>&1
out "데이터베이스만 up: 종료 코드 $?, 컨테이너 [$(docker compose ps -a --format '{{.Service}}' | tr -d '\r' | sort | tr '\n' ' ')]"
n 'docker compose exec -T postgres pg_restore -U agent_os -d agent_os < ../hand-backup/agent-os.dump'
n 'docker compose exec -T widget-admin-postgres pg_restore -U widget_admin -d widget_admin < ../hand-backup/widget-admin.dump'
n 'docker compose run --rm --no-deps -T --entrypoint tar serve -C /app/plugins -xf - < ../hand-backup/plugins.tar'
n 'docker compose run --rm --no-deps -T --entrypoint tar serve -C /data/traces -xf - < ../hand-backup/traces.tar'
grep -qF 'docker compose up -d --wait --wait-timeout 600' "$NOTE" || unmeasured "노트에 6번의 up 명령이 없다"
docker compose up -d --wait --wait-timeout 600 serve widget-admin >"$TMP/e6.out" 2>&1
rc=$?
out "옛 판 up: 종료 코드 $rc"
if [ $rc -eq 0 ]; then measured "되돌린 rc.6 의 serve 와 widget-admin 이 건강하게 떴다"; else unmeasured "되돌린 판이 뜨지 못했다"; sed -n '1,10p' "$TMP/e6.out" | sed 's/^/    | /'; fi
expect_eq "되돌린 서버가 rc.6 이다" "$OLDV" "$(inserve 'agent-os --version' | tail -n 1)"
expect_eq "되돌린 뒤 계정 수" "$acc0" "$(accounts)"
expect_eq "되돌린 뒤 위젯 설정 줄 수" "$site0" "$(sites)"
expect_eq "되돌린 뒤 표 판" "0002" "$(revision)"
expect_has "되돌린 뒤 볼륨의 표지 파일" "obu" "$(inserve 'cat /app/plugins/obu-marker.txt /data/traces/obu-marker.txt')"
expect_has "지웠던 예시 플러그인이 되살아났다" "assistant" "$(inserve 'ls /app/plugins/agents')"
n 'docker compose exec serve rm -rf /app/plugins/agents/<이름>' 'docker compose exec -T serve rm -rf /app/plugins/agents/assistant' >/dev/null 2>&1
case "$(inserve 'ls /app/plugins/agents')" in
  *assistant*) unmeasured "노트 7번의 rm 으로 assistant 가 지워지지 않았다" ;;
  *) measured "노트 7번의 rm 으로 되살아난 예시 플러그인을 지웠다" ;;
esac
n 'docker compose exec serve agent-os operator rotate-key' 'docker compose exec -T serve agent-os operator rotate-key' >"$TMP/e8.out" 2>&1
rk=$?
out "되돌린 판의 rotate-key: 종료 코드 $rk, $(squash <"$TMP/e8.out" | cut -c1-160)"
expect_eq "되돌린 rc.6 에도 operator rotate-key 가 있고 0 으로 끝난다" "0" "$rk"

step "F. 노트 3번의 주의: --backups 를 빼면 서버가 종료 코드 2 로 끝난다"
docker run --rm --pull never "$NEWNS/agent-os-runtime:$NEWV" agent-os serve --plugins-root /app/plugins --traces /data/traces >"$TMP/f1.out" 2>&1
f1=$?
expect_eq "serve 는 --backups 없이 종료 코드 2" "2" "$f1"
expect_has "serve 의 오류가 --backups 를 말한다" "--backups" "$(squash <"$TMP/f1.out")"
docker run --rm --pull never "$NEWNS/agent-os-widget-admin:$NEWV" widget-admin serve >"$TMP/f2.out" 2>&1
f2=$?
expect_eq "widget-admin serve 는 --backups 없이 종료 코드 2" "2" "$f2"

step "끝. 정리와 남은 자원"
cd "$REPO" || exit 1
remove_project "$P"
left_c="$(docker ps -a --filter name=obu-probe-un- -q | wc -l | tr -d ' ')"
left_v="$(docker volume ls -q --filter "label=com.docker.compose.project=$P" | wc -l | tr -d ' ')"
out "남은 컨테이너 $left_c, 볼륨 $left_v"
say ""
say "측정 $MEASURED, 측정 아님 $UNMEASURED, 걸린 시간 ${SECONDS}초"
if [ "$UNMEASURED" -gt 0 ] || [ $((left_c + left_v)) -gt 0 ]; then exit 1; fi
exit 0
