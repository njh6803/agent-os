#!/usr/bin/env bash
# released_versions/probe.sh
#
# 무엇을 재는가
#   이미 낸 판 v0.1.0-rc.1 ~ rc.6 에 대해 세 가지.
#   1. 판마다의 serve 이미지(njh6803/agent-os-runtime:<판>)가 Docker Hub 에 있는지(digest), 이 PC에
#      받아 `agent-os --version` 이 그 판을 찍는지, 이미지의 revision 라벨이 그 태그의 커밋과 같은지.
#   2. 옛 트레이스의 견본: 판마다의 이미지 안에서 echo 에이전트(LLM 을 부르지 않는다)를 플러그인 폴더에
#      더해 `agent-os run` 으로 실행 하나를 끝내 트레이스 파일 하나를 얻고, 헤더의 형식 번호와 이벤트
#      종류, 그리고 지금 저장소의 JSONL 어댑터(read_traces.py)가 그 파일을 읽는지. 양성 대조로 헤더의
#      형식 번호를 99 로 바꾼 사본이 읽히지 않는지도 본다.
#   3. rc.6 의 배포 파일 묶음(그 태그의 deploy/standalone 을 git archive 로 꺼내 자리 표지를 바꾼 것)으로
#      serve 와 widget-admin 까지 띄워 계정 하나, 실행 하나(serve 의 POST /runs), 위젯 쪽 사이트 줄 하나를
#      만들고, 백업 명령 없이 손으로 백업(pg_dump -Fc 둘, 플러그인·트레이스 볼륨의 tar)한 뒤 볼륨을 모두
#      지우고, 같은 판에 손으로 복원(pg_restore, tar 풀기)해 계정·실행 목록·위젯 설정·플러그인이 돌아오는지.
#      옛 로그인 쿠키가 복원한 서버에서 통하는지와, 복원하지 않은 새 서버에서는 통하지 않는지(갈래)도 본다.
#      3의 docker compose 명령은 묶음 폴더 안에서 `docker compose -p <프로젝트>` 꼴로 쳐서 운영자가 칠
#      명령과 `-p` 하나만 다르게 하고, 친 명령을 `$ ` 머리로 로그에 남긴다.
#
# 어떻게 읽는가
#   단계마다 재려는 상황이 실제로 났다는 표지를 보고 "[측정]"이나 "[측정 아님]"을 찍는다. 결과는 본 대로
#   찍는다. "[측정 아님]"이 하나라도 있거나 끝에 obu-probe-bn- 자원이 남으면 종료 코드가 1이다.
#
# 다시 돌 때 필요한 것
#   Docker 데몬과 Compose, uv, openssl, git(태그 v0.1.0-rc.1 ~ rc.6), Docker Hub 에 닿는 네트워크.
#   이미지가 이 PC에 없으면 받는다(serve 이미지 여섯과 rc.6 의 widget-admin 이미지, 묶음이 digest 로 고정한
#   postgres:18). 호스트 포트를 발행하지 않는다(proxy, admin, widget, portal 은 띄우지 않는다). 만드는 자원의
#   이름은 모두 obu-probe-bn- 로 시작하고, 시작할 때와 끝날 때 이 스크립트의 compose 프로젝트 둘만 지운다.
#   받은 이미지는 지우지 않는다. 임시 폴더는 mktemp -d 로 만들고 표지 파일이 있을 때만 지운다.
#
# 쓰는 법: bash .scratch/ops-backup-upgrade/probes/released_versions/probe.sh

export MSYS_NO_PATHCONV=1
set -u

HUB=njh6803
TAGS="1 2 3 4 5 6"
P=obu-probe-bn-rc6
PF=obu-probe-bn-rc6fresh
ADMIN=obuadmin

HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../../../.." && pwd)"
CLIENT="$HERE/../standalone_bundle/serve_client.py"
READER="$HERE/read_traces.py"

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
win() { cygpath -w "$1" 2>/dev/null || printf '%s' "$1"; }
randhex() { head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n'; }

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
  remove_project "$PF"
  if [ -n "$TMP" ] && [ -f "$TMP/.obu-probe-bn-tmp" ]; then rm -rf "$TMP"; fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM

# run_cmd <명령…>: 친 명령을 `$ ` 머리로 남기고 돌린다. 비밀번호가 든 인자는 넘기지 않는다. 빈칸이나 따옴표가 든
# 인자는 큰따옴표로 감싸 찍는다. 부르는 쪽이 REDIR 에 리다이렉트를 글로 주면(`REDIR='> x' run_cmd …`) 줄 끝에 붙여 찍는다
# (리다이렉트 자체는 부르는 줄이 한다).
run_cmd() {
  local shown="" a first=yes
  for a in "$@"; do
    if [ $first = yes ] && [ "$a" = dcp ]; then
      a="docker compose -p $P"
    elif [[ "$a" == *[[:space:]\'\"]* ]]; then
      a="\"$a\""
    fi
    first=no
    shown="${shown:+$shown }$a"
  done
  # 친 명령은 파일 3(스크립트의 표준 출력)으로 찍는다. 명령의 표준 출력은 덤프나 tar 로 돌린다.
  printf '    $ %s%s\n' "$shown" "${REDIR:+ $REDIR}" >&3
  "$@"
}

say "released_versions 프로브"
exec 3>&1
TMP="$(mktemp -d)"
touch "$TMP/.obu-probe-bn-tmp"
remove_project "$P"
remove_project "$PF"
out "docker: $(docker version --format '{{.Server.Version}}' | tr -d '\r'), $(docker compose version | tr -d '\r')"
out "저장소 커밋: $(cd "$REPO" && git rev-parse HEAD)"

step "1. Docker Hub 의 판과 이미지 안의 판"
for t in $TAGS; do
  ver="0.1.0-rc.$t"
  img="$HUB/agent-os-runtime:$ver"
  digest="$(docker buildx imagetools inspect "$img" --format '{{.Manifest.Digest}}' 2>"$TMP/hub.err" | tr -d '\r')"
  if ! docker image inspect "$img" >/dev/null 2>&1; then docker pull -q "$img" >/dev/null 2>"$TMP/pull.err"; fi
  got="$(docker run --rm --pull never "$img" agent-os --version 2>&1 | tr -d '\r' | tail -n 1)"
  rev="$(docker image inspect "$img" --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' 2>/dev/null | tr -d '\r')"
  tagc="$(cd "$REPO" && git rev-parse "v$ver^{commit}" 2>/dev/null)"
  out "rc.$t: 레지스트리 digest ${digest:-없음}, --version '$got', revision 라벨 $rev, 태그 커밋 $tagc"
  case "$digest" in
    sha256:*)
      if [ "$got" = "$ver" ]; then
        measured "rc.$t 이미지가 Docker Hub 에 있고 받은 이미지가 $ver 를 찍는다(라벨과 태그 커밋 $([ "$rev" = "$tagc" ] && echo 같음 || echo 다름))"
      else
        unmeasured "rc.$t: 레지스트리에는 있으나 --version 을 읽지 못했다"
      fi
      ;;
    *)
      show "$TMP/hub.err" 3
      # 없는 판의 조회는 "ERROR: docker.io/<이미지>:<판>: not found" 로 끝난다(rc.99 로 손으로 봤다).
      # 네트워크나 인증의 실패는 그 글이 없으므로 "찾지 못했다"로 세지 않는다.
      if grep -q ": not found" "$TMP/hub.err"; then
        measured "rc.$t 이미지를 레지스트리에서 찾지 못했다"
      else
        unmeasured "rc.$t: 레지스트리의 digest 를 읽지 못했다(위 오류 글)"
      fi
      ;;
  esac
done

step "2. 판마다 echo 에이전트로 트레이스 견본 하나"
mkdir -p "$TMP/fx/agents/echo"
cat >"$TMP/fx/agents/echo/plugin.toml" <<'EOF'
schema_version = "1"
kind = "agent"
name = "echo"
version = "0.1.0"
entrypoint = "agent:Agent"
EOF
cat >"$TMP/fx/agents/echo/agent.py" <<'EOF'
from collections.abc import AsyncIterator

from agent_os.sdk import AgentContext, Event, RunFinished


class Agent:
    async def run(self, request: str, ctx: AgentContext) -> AsyncIterator[Event]:
        yield RunFinished(run_id=ctx.run_id, ts=ctx.now(), output=f"chars:{len(request)}")
EOF
for t in $TAGS; do
  ver="0.1.0-rc.$t"
  img="$HUB/agent-os-runtime:$ver"
  req="obu-sample-rc$t"
  dir="$TMP/samples/rc$t"
  mkdir -p "$dir"
  # 트레이스 폴더를 컨테이너 안 /tmp 에 두고 끝난 뒤 파일 하나를 표준 출력으로 꺼낸다.
  docker run --rm --pull never -e AGENT_OS_MODEL=claude-opus-5 -v "$(win "$TMP/fx"):/fx:ro" --entrypoint sh "$img" -c \
    "cp -r /app/plugins /tmp/p && cp -r /fx/agents/echo /tmp/p/agents/ && agent-os run --plugins-root /tmp/p --traces /tmp/t echo $req >/tmp/out.txt 2>/tmp/err.txt; echo \"exit \$?\" >&2; cat /tmp/out.txt >&2; cat /tmp/t/*.jsonl" \
    >"$dir/sample.jsonl" 2>"$dir/run.err"
  rid="$(head -n 1 "$dir/sample.jsonl" | sed -n 's/.*"run_id":"\([^"]*\)".*/\1/p')"
  [ -n "$rid" ] && mv "$dir/sample.jsonl" "$dir/$rid.jsonl"
  head1="$(head -n 1 "$dir/$rid.jsonl" 2>/dev/null)"
  out "rc.$t: $(tr -d '\r' <"$dir/run.err" | tr '\n' ' '), 머리 $head1, 줄 $(wc -l <"$dir/$rid.jsonl" 2>/dev/null)"
  (cd "$REPO" && uv run python "$(win "$READER")" "$(win "$dir")") >"$dir/read.out" 2>&1
  rdr=$?
  show "$dir/read.out" 6
  # 측정이려면 이 회차의 트레이스가 만들어졌고(요청과 출력), 읽기 도우미가 0으로 끝났고, 지금 어댑터가
  # 그 실행을 읽었고(read 줄, read-error 없음), 목록이 읽을 수 있는 행(RunSummary)으로 냈어야 한다.
  if [ -n "$rid" ] && [ "$rdr" -eq 0 ] && grep -q "\"request\":\"$req\"" "$dir/$rid.jsonl" && grep -q "\"output\":\"chars:${#req}\"" "$dir/$rid.jsonl" \
    && grep -q "^read $rid " "$dir/read.out" && ! grep -q "^read-error $rid " "$dir/read.out" && grep -q "^list $rid RunSummary " "$dir/read.out"; then
    schema="$(printf '%s' "$head1" | sed -n 's/.*"schema_version":"\([^"]*\)".*/\1/p')"
    measured "rc.$t 의 run 이 쓴 트레이스(형식 $schema): 지금 코드의 단건 읽기 [$(grep "^read " "$dir/read.out" | tr -d '\r' | cut -d' ' -f3-)], 목록 [$(grep "^list " "$dir/read.out" | tr -d '\r' | cut -d' ' -f3-)], 읽기 오류 $(grep -c '^read-error' "$dir/read.out"), run_started 의 키 [$(grep " run_started " "$dir/read.out" | tr -d '\r' | cut -d' ' -f5)]"
  else
    unmeasured "rc.$t: 이 회차의 요청($req)과 출력이 든 트레이스를 얻지 못했다"
  fi
done
# 양성 대조: 헤더의 형식 번호를 지금 코드가 모르는 99 로 바꾼 사본은 읽히지 않아야 한다.
mkdir -p "$TMP/samples/broken"
first="$(ls "$TMP/samples/rc6/"*.jsonl 2>/dev/null | head -n 1)"
if [ -n "$first" ]; then
  sed '1s/"schema_version":"[^"]*"/"schema_version":"99"/' "$first" >"$TMP/samples/broken/$(basename "$first")"
  (cd "$REPO" && uv run python "$(win "$READER")" "$(win "$TMP/samples/broken")") >"$TMP/broken.out" 2>&1
  brc=$?
  show "$TMP/broken.out" 3
  # 도우미가 0으로 끝나고, 단건 읽기가 던졌고(read-error), 목록이 그 파일을 읽지 못한 행(UnreadableTrace)으로
  # 냈고 요약(RunSummary)을 내지 않았을 때만 양성 대조가 실패를 낸 것으로 센다.
  if [ "$brc" -eq 0 ] && grep -q '^read-error ' "$TMP/broken.out" && grep -q '^list .* UnreadableTrace ' "$TMP/broken.out" && ! grep -q 'RunSummary' "$TMP/broken.out"; then
    measured "양성 대조: 형식 99 의 사본은 단건 읽기가 던지고 목록이 읽지 못한 행으로 낸다(읽기 도우미가 실패를 가른다)"
  else
    unmeasured "양성 대조가 실패를 내지 않았다"
  fi
else
  unmeasured "양성 대조에 쓸 rc.6 견본이 없다"
fi

step "3. rc.6 의 배포 파일 묶음으로 손 백업과 손 복원"
VER=0.1.0-rc.6
mkdir -p "$TMP/rc6" "$TMP/backup"
(cd "$REPO" && git archive --format=tar v$VER deploy/standalone) | tar -xf - -C "$TMP/rc6"
D="$TMP/rc6/deploy/standalone"
if [ ! -f "$D/compose.yaml" ]; then
  unmeasured "rc.6 의 묶음 파일을 꺼내지 못했다. 3을 건너뛴다"
else
  # 자리 표지 둘을 tools/release.py bundle 처럼 바꾼다(.env 만 쓴다). 비밀번호는 무작위이고 찍지 않는다.
  sed -e "s/@AGENT_OS_VERSION@/$VER/" -e "s/@AGENT_OS_NAMESPACE@/$HUB/" \
    -e "s/^AGENT_OS_DATABASE_PASSWORD=.*/AGENT_OS_DATABASE_PASSWORD=$(randhex)$(randhex)/" \
    -e "s/^WIDGET_ADMIN_DATABASE_PASSWORD=.*/WIDGET_ADMIN_DATABASE_PASSWORD=$(randhex)$(randhex)/" \
    "$D/.env.example" >"$D/.env"
  openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$(win "$TMP/site.key")" 2>/dev/null
  openssl pkey -in "$(win "$TMP/site.key")" -pubout -out "$(win "$TMP/site.pub")" 2>/dev/null
  {
    printf 'schema_version = "1"\n\n[[sites]]\nissuer = "https://portal.example.test"\naudience = "agent-os"\n'
    printf 'allowed_origins = ["https://portal.example.test"]\nagents = ["calc"]\n\n[[sites.public_keys]]\nkid = "probe-1"\npem = """\n'
    tr -d '\r' <"$TMP/site.pub"
    printf '"""\n'
  } >"$D/site/sites.toml"
  grep -q 'BEGIN PUBLIC KEY' "$D/site/sites.toml" || unmeasured "사이트 파일에 공개 키를 넣지 못했다(openssl). serve 가 뜨지 못한다"
  mkdir -p "$D/fixtures"
  cp -r "$TMP/fx/agents" "$D/fixtures/"
  out "묶음 폴더: $D(.env 의 판 $(grep '^AGENT_OS_VERSION=' "$D/.env"), 이름공간 $(grep '^AGENT_OS_NAMESPACE=' "$D/.env"))"
  PASSWORD="Aa1!$(randhex)"
  export OBU_NAME="$ADMIN" OBU_PASSWORD="$PASSWORD"
  cd "$D" || exit 1
  # 묶음 폴더 안에서 친다. 운영자의 명령과 다른 것은 -p 하나다.
  dcp() { docker compose -p "$P" "$@"; }
  dcf() { docker compose -p "$PF" "$@"; }
  client() { "$1" exec -T -e OBU_NAME -e OBU_PASSWORD -e OBU_COOKIE serve python - "${@:2}" <"$CLIENT"; }
  old_cookie_client() { export OBU_COOKIE="$OLD_COOKIE"; client "$@"; local r=$?; unset OBU_COOKIE; return $r; }
  widget_get() {
    "$1" exec -T widget-admin python -c "import urllib.request, urllib.error
try:
    r = urllib.request.urlopen('http://127.0.0.1:8100/widget-settings/obu-site', timeout=10); print('widget', r.status, r.read().decode()[:80])
except urllib.error.HTTPError as e:
    print('widget', e.code)"
  }

  say ""
  say "-- 3a. 띄우고 데이터를 만든다"
  # 예시 플러그인 위에 echo 를 얹는다(e2e 의 compose.fixtures.yaml 과 같은 길: 볼륨의 첫 채움은 이미지가, 그 위에 같은 사용자의 파일).
  run_cmd dcp run --rm --no-deps -T -v "$(win "$D/fixtures"):/fixtures:ro" --entrypoint cp serve -r /fixtures/. /app/plugins/ >"$TMP/fx.out" 2>&1
  out "픽스처 복사: 종료 코드 $?"
  run_cmd dcp up -d --wait --wait-timeout 240 serve widget-admin >"$TMP/up1.out" 2>&1
  rc=$?
  out "up: 종료 코드 $rc"
  [ $rc -ne 0 ] && show "$TMP/up1.out" 12
  printf '%s\n' "$PASSWORD" | dcp exec -T serve agent-os operator system-admin "$ADMIN" >"$TMP/admin.out" 2>&1
  out "  \$ printf '<비밀번호>\\n' | docker compose -p $P exec -T serve agent-os operator system-admin $ADMIN → 종료 코드 $?"
  client dcp run echo obu-before-backup >"$TMP/run1.out" 2>&1
  out "POST /runs: $(tr -d '\r' <"$TMP/run1.out" | tr '\n' ' ')"
  R1="$(sed -n 's/^run_id //p' "$TMP/run1.out" | tr -d '\r')"
  client dcp cookie >"$TMP/cookie.out" 2>&1
  OLD_COOKIE="$(sed -n 's/^cookie //p' "$TMP/cookie.out" | tr -d '\r')"
  out "로그인 쿠키를 받았다: $([ -n "$OLD_COOKIE" ] && echo 예 || echo 아니오)(값은 찍지 않는다)"
  run_cmd dcp exec -T widget-admin-postgres psql -U widget_admin -d widget_admin -XAt -c "INSERT INTO sites (name, agent) VALUES ('obu-site', 'calc')" >"$TMP/wins.out" 2>&1
  out "사이트 줄 넣기: $(tr -d '\r' <"$TMP/wins.out" | tail -n 1)"
  widget_get dcp >"$TMP/w0.out" 2>&1
  out "위젯 설정(백업 전): $(tr -d '\r' <"$TMP/w0.out" | tail -n 1)"
  # 백업 뒤 복원에서 이미지의 예시 플러그인이 되살아나는지 보려고 하나를 지운다.
  run_cmd dcp exec -T serve rm -rf /app/plugins/agents/assistant >/dev/null 2>&1
  client dcp plugins >"$TMP/p0.out" 2>&1
  out "GET /plugins(백업 전): $(grep '^agent ' "$TMP/p0.out" | tr -d '\r' | tr '\n' ' ')"
  old_cookie_client dcp accounts >"$TMP/c0.out" 2>&1
  out "옛 쿠키로 GET /accounts(백업 전, 양성 대조): $(tr -d '\r' <"$TMP/c0.out" | tr '\n' ' ')"

  say ""
  say "-- 3b. 손 백업(서버를 멈추고)"
  run_cmd dcp stop serve widget-admin >"$TMP/stop.out" 2>&1
  out "멈춤: 종료 코드 $?"
  REDIR='> ../../../backup/agent-os.dump' run_cmd dcp exec -T postgres pg_dump -U agent_os -d agent_os -Fc >../../../backup/agent-os.dump 2>"$TMP/d1.err"
  rd1=$?
  REDIR='> ../../../backup/widget-admin.dump' run_cmd dcp exec -T widget-admin-postgres pg_dump -U widget_admin -d widget_admin -Fc >../../../backup/widget-admin.dump 2>"$TMP/d2.err"
  rd2=$?
  REDIR='> ../../../backup/plugins.tar' run_cmd dcp run --rm --no-deps -T --entrypoint tar serve -C /app/plugins -cf - . >../../../backup/plugins.tar 2>"$TMP/t1.err"
  rt1=$?
  REDIR='> ../../../backup/traces.tar' run_cmd dcp run --rm --no-deps -T --entrypoint tar serve -C /data/traces -cf - . >../../../backup/traces.tar 2>"$TMP/t2.err"
  rt2=$?
  out "종료 코드: 덤프 $rd1, $rd2, tar $rt1, $rt2. 크기: $(cd "$TMP/backup" && ls -l | awk 'NR>1{print $9"="$5}' | tr '\n' ' ')"
  show "$TMP/d1.err" 3
  show "$TMP/t1.err" 3
  dcp exec -T postgres pg_restore -l <"$TMP/backup/agent-os.dump" >"$TMP/l1.out" 2>&1
  dcp exec -T widget-admin-postgres pg_restore -l <"$TMP/backup/widget-admin.dump" >"$TMP/l2.out" 2>&1
  tar -tf "$TMP/backup/plugins.tar" >"$TMP/tp.out" 2>&1
  tar -tf "$TMP/backup/traces.tar" >"$TMP/tt.out" 2>&1
  out "덤프의 표: Agent OS $(grep -c ' TABLE public ' "$TMP/l1.out")개, 위젯 쪽 $(grep -c ' TABLE public ' "$TMP/l2.out")개($(grep ' TABLE public ' "$TMP/l2.out" | awk '{print $(NF-1)}' | tr '\n' ' ')). 플러그인 tar 의 echo $(grep -c 'agents/echo/plugin.toml' "$TMP/tp.out"), assistant $(grep -c 'agents/assistant/' "$TMP/tp.out"). 트레이스 tar 의 R1 $(grep -c "$R1" "$TMP/tt.out")"
  if [ -n "$R1" ] && grep -q "$R1.jsonl" "$TMP/tt.out" && grep -q ' TABLE public ' "$TMP/l1.out" && grep -q ' TABLE public sites ' "$TMP/l2.out"; then
    measured "rc.6 에서 손 백업 넷이 만들어졌다(덤프가 pg_restore -l 로 읽히고 tar 에 실행 $R1 의 트레이스가 들었다)"
  else
    unmeasured "손 백업의 산출에서 표지(덤프의 표, 트레이스 파일)를 보지 못했다"
  fi
  # 백업한 트레이스를 지금 저장소의 코드로 읽는다(serve 가 쓴 rc.6 트레이스).
  mkdir -p "$TMP/served"
  tar -xf "$TMP/backup/traces.tar" -C "$TMP/served" 2>/dev/null
  (cd "$REPO" && uv run python "$(win "$READER")" "$(win "$TMP/served")") >"$TMP/served.out" 2>&1
  head -n 1 "$TMP/served/$R1.jsonl" 2>/dev/null | sed 's/^/    머리 /'
  show "$TMP/served.out" 4
  if grep -q "^read $R1 " "$TMP/served.out"; then
    measured "rc.6 의 serve 가 쓴 트레이스를 지금 코드가 읽었다: $(grep "^read $R1 " "$TMP/served.out" | cut -d' ' -f3- | tr -d '\r')"
  else
    unmeasured "serve 가 쓴 트레이스를 읽은 줄이 없다"
  fi

  say ""
  say "-- 3c. 볼륨을 모두 지운다"
  run_cmd dcp down -v >"$TMP/down.out" 2>&1
  rdown=$?
  left_after_down="$(docker volume ls -q --filter "label=com.docker.compose.project=$P" | tr -d '\r' | wc -l | tr -d ' ')"
  out "down -v: 종료 코드 $rdown, 남은 이 프로젝트의 볼륨 $left_after_down"
  # 원래 데이터를 지웠다는 표지: down -v 가 0 으로 끝났고 이 프로젝트의 볼륨이 0 개다. 아니면 복원 판정이 서지 않는다.
  wiped=no
  [ "$rdown" -eq 0 ] && [ "$left_after_down" = 0 ] && wiped=yes

  say ""
  say "-- 3d. 갈래: 복원하지 않은 새 서버에서는 옛 계정과 쿠키가 통하지 않는다"
  dcf up -d --wait --wait-timeout 240 serve >"$TMP/upf.out" 2>&1
  out "새 프로젝트 up: 종료 코드 $?"
  client dcf accounts >"$TMP/f1.out" 2>&1
  old_cookie_client dcf accounts >"$TMP/f2.out" 2>&1
  out "비밀번호 로그인: $(tr -d '\r' <"$TMP/f1.out" | tr '\n' ' '), 옛 쿠키: $(tr -d '\r' <"$TMP/f2.out" | tr '\n' ' ')"
  fresh_ok=no
  grep -q '^login 401' "$TMP/f1.out" && grep -q -E '^status 40[13]' "$TMP/f2.out" && fresh_ok=yes
  dcf down -v >/dev/null 2>&1

  say ""
  say "-- 3e. 손 복원(데이터베이스만 띄우고)"
  run_cmd dcp up -d --wait --wait-timeout 120 postgres widget-admin-postgres >"$TMP/upd.out" 2>&1
  out "데이터베이스만 up: 종료 코드 $?, 컨테이너 [$(dcp ps -a --format '{{.Service}}' | tr -d '\r' | sort | tr '\n' ' ')]"
  pre1="$(dcp exec -T postgres psql -U agent_os -d agent_os -XAt -c "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'" 2>/dev/null | tr -d '\r')"
  pre2="$(dcp exec -T widget-admin-postgres psql -U widget_admin -d widget_admin -XAt -c "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'" 2>/dev/null | tr -d '\r')"
  out "복원 전 데이터베이스의 표 수: Agent OS ${pre1:-읽지 못함}, 위젯 쪽 ${pre2:-읽지 못함}"
  REDIR='< ../../../backup/agent-os.dump' run_cmd dcp exec -T postgres pg_restore -U agent_os -d agent_os <../../../backup/agent-os.dump >"$TMP/r1.out" 2>&1
  rr1=$?
  REDIR='< ../../../backup/widget-admin.dump' run_cmd dcp exec -T widget-admin-postgres pg_restore -U widget_admin -d widget_admin <../../../backup/widget-admin.dump >"$TMP/r2.out" 2>&1
  rr2=$?
  REDIR='< ../../../backup/plugins.tar' run_cmd dcp run --rm --no-deps -T --entrypoint tar serve -C /app/plugins -xf - <../../../backup/plugins.tar >"$TMP/r3.out" 2>&1
  rr3=$?
  REDIR='< ../../../backup/traces.tar' run_cmd dcp run --rm --no-deps -T --entrypoint tar serve -C /data/traces -xf - <../../../backup/traces.tar >"$TMP/r4.out" 2>&1
  rr4=$?
  out "종료 코드: pg_restore $rr1, $rr2, tar 풀기 $rr3, $rr4"
  for f in r1 r2 r3 r4; do show "$TMP/$f.out" 3; done
  dcp run --rm --no-deps -T --entrypoint sh serve -c 'stat -c "%n %u:%g %a" /app/plugins /app/plugins/agents/echo /app/plugins/agents/echo/agent.py /data/traces /data/traces/*.jsonl; ls /app/plugins/agents' >"$TMP/rs.out" 2>&1
  show "$TMP/rs.out" 10
  run_cmd dcp up -d --wait --wait-timeout 240 serve widget-admin >"$TMP/up2.out" 2>&1
  rc=$?
  out "up: 종료 코드 $rc, migrate 로그 끝: $(docker logs "$(dcp ps -aq migrate | tr -d '\r')" 2>&1 | tr -d '\r' | tail -n 1)"
  [ $rc -ne 0 ] && show "$TMP/up2.out" 12

  say ""
  say "-- 3f. 돌아왔는가"
  client dcp accounts >"$TMP/a.out" 2>&1
  client dcp traces >"$TMP/tr.out" 2>&1
  client dcp plugins >"$TMP/pl.out" 2>&1
  widget_get dcp >"$TMP/w1.out" 2>&1
  old_cookie_client dcp accounts >"$TMP/c1.out" 2>&1
  out "비밀번호 로그인과 계정: $(tr -d '\r' <"$TMP/a.out" | tr '\n' ' ')"
  out "실행 목록: $(tr -d '\r' <"$TMP/tr.out" | tr '\n' ' ')"
  out "플러그인: $(grep '^agent ' "$TMP/pl.out" | tr -d '\r' | tr '\n' ' ')"
  out "위젯 설정: $(tr -d '\r' <"$TMP/w1.out" | tail -n 1)"
  out "옛 쿠키로 GET /accounts: $(tr -d '\r' <"$TMP/c1.out" | tr '\n' ' ')"
  # 복원 판정의 전제: 원래 데이터를 지웠고(wiped), 복원 전 두 데이터베이스가 비었고(표 0), 복원 넷이 0으로 끝났고,
  # 옛 쿠키가 백업 전과 복원 뒤에 모두 200 이다(새 서버의 거부는 fresh_ok 가 본다).
  if [ "$fresh_ok" = yes ] && [ "$wiped" = yes ] && [ "$pre1" = 0 ] && [ "$pre2" = 0 ] \
    && [ "$rr1" -eq 0 ] && [ "$rr2" -eq 0 ] && [ "$rr3" -eq 0 ] && [ "$rr4" -eq 0 ] \
    && grep -q '^status 200' "$TMP/c0.out" && grep -q '^status 200' "$TMP/c1.out" \
    && grep -q "^account $ADMIN" "$TMP/a.out" && grep -q "^trace $R1" "$TMP/tr.out" && grep -q '^widget 200' "$TMP/w1.out" && grep -q '^agent echo' "$TMP/pl.out"; then
    measured "rc.6 의 손 복원으로 계정, 실행 목록, 위젯 설정, 얹은 플러그인이 돌아왔다. 지운 예시 플러그인 assistant 는 $(grep -c '^agent assistant' "$TMP/pl.out")(1이면 되살아남). 옛 쿠키: 복원한 서버 $(grep -m1 '^status' "$TMP/c1.out" | tr -d '\r'), 새 서버 $(grep -m1 '^status' "$TMP/f2.out" | tr -d '\r')"
  else
    unmeasured "복원 뒤 표지(계정, 실행 $R1, 위젯 200, echo, 옛 쿠키 200 둘)나 전제(지움 $wiped, 복원 전 표 $pre1·$pre2, 복원 종료 코드 $rr1 $rr2 $rr3 $rr4)나 새 서버 갈래(로그인 401)를 다 보지 못했다(fresh_ok=$fresh_ok)"
  fi
  cd "$REPO" || exit 1
fi

step "끝. 정리와 남은 자원"
remove_project "$P"
remove_project "$PF"
left_c="$(docker ps -a --filter name=obu-probe-bn- -q | wc -l)"
left_v="$(docker volume ls -q | grep -c '^obu-probe-bn-')"
left_n="$(docker network ls --format '{{.Name}}' | grep -c '^obu-probe-bn-')"
out "남은 obu-probe-bn- 자원: 컨테이너 $left_c, 볼륨 $left_v, 네트워크 $left_n"
say ""
say "측정 $MEASURED, 측정 아님 $UNMEASURED, 걸린 시간 ${SECONDS}초"
if [ "$UNMEASURED" -gt 0 ] || [ $((left_c + left_v + left_n)) -gt 0 ]; then exit 1; fi
exit 0
