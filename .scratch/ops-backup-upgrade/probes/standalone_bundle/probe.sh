#!/usr/bin/env bash
# standalone_bundle/probe.sh
#
# 무엇을 재는가
#   지금 저장소의 배포 파일 묶음(tools/release.py bundle 이 짓는 것)을 풀어 compose 로 띄우고, 백업 명령과
#   무관하게 지금 잴 수 있는 compose 의 동작과 운반을 본다. 서비스는 serve 와 그 의존(postgres, migrate)만
#   띄운다. 프록시와 관리 화면은 띄우지 않으므로 호스트 포트를 발행하지 않는다.
#   A. serve 이미지의 진입점, `docker compose run --rm --no-deps serve <하위 명령>` 이 도는지, 판 기록 표
#      alembic_version 을 모르는 번호로 바꿔 migrate 가 실패하는 상태에서 `up -d serve` 가 뜨지 않고
#      `run --no-deps` 는 도는지, run 컨테이너의 볼륨과 AGENT_OS_DATABASE_URL 이 serve 컨테이너와 같은지,
#      postgres 만 띄운 채 run --no-deps 가 데이터베이스에 닿는지(그리고 postgres 를 멈추면 닿지 않는지).
#   B. 덧씌움 compose 파일로 serve 에 새 이름 있는 볼륨을 /data/backups 로 붙이고, 이미지에 그 폴더를 10001
#      소유로 만들어 둔 파생 이미지로 띄웠을 때 처음 붙은 볼륨의 소유. 대조군은 이미지에 없는 자리
#      (/data/backups-plain)에 붙인 둘째 새 볼륨이다.
#   C. 운반. 도는 serve 와 멈춘 serve 에서 `docker compose cp` 로 꺼내기와 넣기, 넣은 파일의 소유와 권한,
#      uid 10001 이 읽고 지울 수 있는지, 대안 둘(`docker cp <컨테이너>`, `run --no-deps -v <호스트 폴더>`),
#      그리고 새 서버처럼 postgres 만 띄워 serve 컨테이너가 아직 없는 프로젝트에서 넣는 길.
#   D. 예시 플러그인 받기. 파생 이미지가 예시 플러그인을 /usr/share/agent-os/plugins 에도 두고, 플러그인
#      볼륨에서 calc 를 지운 뒤 `run --no-deps --entrypoint ls` 로 목록을 보고 `--entrypoint cp` 로 하나를
#      /app/plugins 에 복사했을 때 소유와, 도는 serve 의 GET /plugins 가 그것을 내는지.
#
# 어떻게 읽는가
#   단계마다 재려는 상황이 실제로 났다는 표지(출력에 판 번호가 찍혔다, migrate 로그에 바꾼 번호가 찍혔다,
#   데이터베이스에서만 얻는 값이 나왔다 등)를 보고 "[측정]"이나 "[측정 아님]"을 찍는다. 결과(종료 코드, 오류
#   줄, 소유)는 본 대로 찍고 기대와 맞추지 않는다. "[측정 아님]"이 하나라도 있거나 끝에 obu-probe-bn- 자원이
#   남으면 종료 코드가 1이다.
#
# 다시 돌 때 필요한 것
#   Docker 데몬과 Compose, uv(저장소의 파이썬), openssl, 이 PC에 이미 있는 이미지 둘(serve 이미지
#   agent-os-e2e/agent-os-runtime:0.1.0-rc.1 과 compose 가 digest 로 고정한 postgres:18). 다른 serve
#   이미지로 재려면 OBU_NAMESPACE 와 OBU_VERSION(묶음에 넣을 이름공간과 판). 이미지를 받지 않는다
#   (--pull never, 파생 이미지 짓기도 --pull=false). 만드는 자원의 이름은 모두 obu-probe-bn- 로 시작하고,
#   시작할 때와 끝날 때 이 스크립트의 두 compose 프로젝트와 파생 이미지만 지운다. 임시 폴더는 mktemp -d 로
#   만들고 표지 파일이 있을 때만 지운다.
#
# 쓰는 법: bash .scratch/ops-backup-upgrade/probes/standalone_bundle/probe.sh

export MSYS_NO_PATHCONV=1
set -u

NAMESPACE="${OBU_NAMESPACE:-agent-os-e2e}"
VERSION="${OBU_VERSION:-0.1.0-rc.1}"
SERVE_IMAGE="$NAMESPACE/agent-os-runtime:$VERSION"
DERIVED=obu-probe-bn-serve:local
P1=obu-probe-bn-cur
P2=obu-probe-bn-new
RUNX=obu-probe-bn-runx
ADMIN=obuadmin

HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../../../.." && pwd)"
CLIENT="$HERE/serve_client.py"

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

DIR=""
OVERLAY=""
# dc1 은 묶음의 compose.yaml 만, dc1o 는 덧씌움까지, dc2 는 새 서버 흉내(덧씌움까지)다.
dc1() { docker compose -p "$P1" --project-directory "$(win "$DIR")" -f "$(win "$DIR/compose.yaml")" "$@"; }
dc1o() { docker compose -p "$P1" --project-directory "$(win "$DIR")" -f "$(win "$DIR/compose.yaml")" -f "$(win "$OVERLAY")" "$@"; }
dc2() { docker compose -p "$P2" --project-directory "$(win "$DIR")" -f "$(win "$DIR/compose.yaml")" -f "$(win "$OVERLAY")" "$@"; }
# cid <서비스>: P1 의 그 서비스 컨테이너(run 이 만든 것은 빼고) 식별자. compose ps -a 는 run 컨테이너까지 낸다.
cid() {
  docker ps -aq --filter "label=com.docker.compose.project=$P1" --filter "label=com.docker.compose.service=$1" \
    --filter "label=com.docker.compose.oneoff=False" | tr -d '\r' | head -n 1
}

remove_resources() {
  docker rm -f -v "$RUNX" >/dev/null 2>&1
  if [ -n "$DIR" ] && [ -f "$DIR/compose.yaml" ] && [ -f "$OVERLAY" ]; then
    dc1o down -v --remove-orphans >/dev/null 2>&1
    dc2 down -v --remove-orphans >/dev/null 2>&1
  fi
  # compose 파일 없이도 지우도록 이름표로 한 번 더 찾는다.
  local p ids
  for p in "$P1" "$P2"; do
    ids="$(docker ps -aq --filter "label=com.docker.compose.project=$p" | tr -d '\r')"
    [ -n "$ids" ] && docker rm -f -v $ids >/dev/null 2>&1
    ids="$(docker volume ls -q --filter "label=com.docker.compose.project=$p" | tr -d '\r')"
    [ -n "$ids" ] && docker volume rm -f $ids >/dev/null 2>&1
    ids="$(docker network ls -q --filter "label=com.docker.compose.project=$p" | tr -d '\r')"
    [ -n "$ids" ] && docker network rm $ids >/dev/null 2>&1
  done
  docker image rm -f "$DERIVED" >/dev/null 2>&1
}
cleanup() {
  remove_resources
  if [ -n "$TMP" ] && [ -f "$TMP/.obu-probe-bn-tmp" ]; then rm -rf "$TMP"; fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM

randhex() { head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n'; }
sha() { sha256sum "$1" | cut -d' ' -f1; }

# client <프로젝트 함수> <동작> [인자…]: 도는 serve 안에서 serve_client.py 를 돌린다.
client() {
  local f="$1"
  shift
  export OBU_NAME="$ADMIN" OBU_PASSWORD="$PASSWORD"
  "$f" exec -T -e OBU_NAME -e OBU_PASSWORD serve python - "$@" <"$CLIENT"
}

say "standalone_bundle 프로브. serve 이미지 $SERVE_IMAGE"
TMP="$(mktemp -d)"
touch "$TMP/.obu-probe-bn-tmp"
remove_resources

step "0. 판과 묶음"
out "docker: $(docker version --format '{{.Server.Version}}' | tr -d '\r'), $(docker compose version | tr -d '\r')"
if ! docker image inspect "$SERVE_IMAGE" >/dev/null 2>&1; then
  unmeasured "serve 이미지 $SERVE_IMAGE 가 없다. 아무것도 재지 않고 끝낸다"
  exit 1
fi
out "serve 이미지: $(docker image inspect "$SERVE_IMAGE" --format '{{.Id}} revision={{index .Config.Labels "org.opencontainers.image.revision"}} version={{index .Config.Labels "org.opencontainers.image.version"}}' | tr -d '\r')"
out "저장소 커밋: $(cd "$REPO" && git rev-parse HEAD)"
tarball="$( (cd "$REPO" && uv run python tools/release.py bundle --number "$VERSION" --namespace "$NAMESPACE" --out "$(win "$TMP/dist")") | tr -d '\r' | tail -n 1)"
(cd "$REPO" && uv run python -I -c "import sys, tarfile; tarfile.open(sys.argv[1]).extractall(sys.argv[2], filter='data')" "$tarball" "$(win "$TMP/unpacked")")
DIR="$TMP/unpacked/agent-os-$VERSION"
if [ ! -f "$DIR/compose.yaml" ]; then
  unmeasured "묶음을 풀지 못했다($tarball). 끝낸다"
  exit 1
fi
out "묶음: $(basename "$tarball"), 파일 $(find "$DIR" -type f | wc -l)개"

# 운영자가 채우는 자리. 비밀번호는 무작위이고 찍지 않는다.
DBPW="$(randhex)$(randhex)"
WDBPW="$(randhex)$(randhex)"
sed -e "s/^AGENT_OS_DATABASE_PASSWORD=.*/AGENT_OS_DATABASE_PASSWORD=$DBPW/" \
  -e "s/^WIDGET_ADMIN_DATABASE_PASSWORD=.*/WIDGET_ADMIN_DATABASE_PASSWORD=$WDBPW/" \
  "$DIR/.env.example" >"$DIR/.env"
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$(win "$TMP/site.key")" 2>/dev/null
openssl pkey -in "$(win "$TMP/site.key")" -pubout -out "$(win "$TMP/site.pub")" 2>/dev/null
{
  printf 'schema_version = "1"\n\n[[sites]]\nissuer = "https://portal.example.test"\naudience = "agent-os"\n'
  printf 'allowed_origins = ["https://portal.example.test"]\nagents = ["calc"]\n\n[[sites.public_keys]]\nkid = "probe-1"\npem = """\n'
  tr -d '\r' <"$TMP/site.pub"
  printf '"""\n'
} >"$DIR/site/sites.toml"
if ! grep -q 'BEGIN PUBLIC KEY' "$DIR/site/sites.toml"; then
  unmeasured "사이트 파일에 공개 키를 넣지 못했다(openssl). 끝낸다"
  exit 1
fi

# 덧씌움: serve 를 파생 이미지로 바꾸고 새 볼륨 둘을 붙인다.
OVERLAY="$DIR/compose.obu-probe.yaml"
cat >"$OVERLAY" <<EOF
services:
  serve:
    image: $DERIVED
    volumes:
      - backups:/data/backups
      - backups-plain:/data/backups-plain
volumes:
  backups: {}
  backups-plain: {}
EOF
mkdir -p "$TMP/build"
cat >"$TMP/build/Dockerfile" <<EOF
FROM $SERVE_IMAGE
USER root
RUN mkdir -p /data/backups /usr/share/agent-os \\
 && chown 10001:10001 /data/backups \\
 && cp -r /app/plugins /usr/share/agent-os/plugins \\
 && chown -R root:root /usr/share/agent-os/plugins
USER 10001:10001
EOF
if docker build --pull=false -q -t "$DERIVED" "$(win "$TMP/build")" >"$TMP/build.out" 2>&1; then
  out "파생 이미지 $DERIVED 를 지었다($(tr -d '\r' <"$TMP/build.out" | tail -n 1))"
else
  show "$TMP/build.out" 20
  unmeasured "파생 이미지를 짓지 못했다. 끝낸다"
  exit 1
fi

step "A0. serve 이미지의 진입점"
ep="$(docker image inspect "$SERVE_IMAGE" --format 'ENTRYPOINT={{json .Config.Entrypoint}} CMD={{json .Config.Cmd}} USER={{.Config.User}} WORKDIR={{.Config.WorkingDir}}' | tr -d '\r')"
out "$ep"
case "$ep" in
  ENTRYPOINT=*tini*) measured "진입점은 tini 이고 compose 의 command 와 run 의 명령이 CMD 자리를 바꾼다" ;;
  *) unmeasured "진입점을 읽지 못했다" ;;
esac

step "A1. 아무것도 띄우지 않은 채 run --rm --no-deps serve agent-os --version"
dc1 run --rm --no-deps -T serve agent-os --version >"$TMP/a1.out" 2>"$TMP/a1.err"
rc=$?
out "종료 코드 $rc, 표준 출력: $(tr -d '\r' <"$TMP/a1.out" | tail -n 1)"
show "$TMP/a1.err" 5
others="$(dc1 ps -a --format '{{.Service}}' | tr -d '\r' | sort -u | tr '\n' ' ')"
out "그 뒤 프로젝트의 컨테이너: [${others}]"
if [ $rc -eq 0 ] && grep -qx "$VERSION" <(tr -d '\r' <"$TMP/a1.out"); then
  measured "run --no-deps 가 의존 없이 하위 명령을 돌렸다(판 $VERSION 이 찍혔다)"
else
  unmeasured "run 의 출력에 판 번호가 없다"
fi

step "A2. 묶음 그대로 up -d --wait serve (양성 대조)"
dc1 up -d --wait --wait-timeout 180 serve >"$TMP/a2.out" 2>&1
rc=$?
out "종료 코드 $rc"
show "$TMP/a2.out" 8
st="$(docker inspect --format '{{.State.Health.Status}}' "$(cid serve)" 2>/dev/null | tr -d '\r')"
out "serve 의 healthcheck: $st"
if [ $rc -eq 0 ] && [ "$st" = healthy ]; then
  measured "새 볼륨으로 묶음 그대로 띄우면 serve 가 healthy 다"
else
  unmeasured "묶음 그대로도 serve 가 뜨지 않았다. 아래 단계의 해석이 서지 않는다"
fi

step "B. 덧씌움으로 /data/backups 볼륨을 붙여 다시 띄운다"
dc1o up -d --wait --wait-timeout 180 serve >"$TMP/b.out" 2>&1
rc=$?
out "종료 코드 $rc"
show "$TMP/b.out" 10
img="$(docker inspect --format '{{.Config.Image}}' "$(cid serve)" 2>/dev/null | tr -d '\r')"
out "serve 컨테이너의 이미지: $img"
dc1o exec -T serve sh -c 'id; stat -c "%n %u:%g %a" /data/backups /data/backups-plain /data/traces /app/plugins; touch /data/backups/obu-w && echo backups-writable; touch /data/backups-plain/obu-w 2>&1 || true' >"$TMP/b.stat" 2>&1
show "$TMP/b.stat" 10
docker volume inspect "${P1}_backups" --format 'volume {{.Name}} created={{.CreatedAt}}' >"$TMP/b.vol" 2>&1
show "$TMP/b.vol" 2
if [ "$img" = "$DERIVED" ] && grep -q '^/data/backups 10001:10001 ' "$TMP/b.stat" && grep -q '^/data/backups-plain ' "$TMP/b.stat" && grep -q "^volume ${P1}_backups " "$TMP/b.vol"; then
  measured "파생 이미지로 처음 붙은 새 볼륨의 소유: $(grep '^/data/backups ' "$TMP/b.stat" | tr -d '\r'). 대조군: $(grep '^/data/backups-plain ' "$TMP/b.stat" | tr -d '\r')"
else
  unmeasured "덧씌움이 걸린 serve 에서 두 자리의 소유를 읽지 못했다"
fi

# 계정 하나(D 의 GET /plugins 에 쓴다). 비밀번호는 규칙을 채우는 머리와 무작위 꼬리다.
PASSWORD="Aa1!$(randhex)"
printf '%s\n' "$PASSWORD" | dc1o exec -T serve agent-os operator system-admin "$ADMIN" >"$TMP/admin.out" 2>&1
out "system-admin: 종료 코드 $?, $(tr -d '\r' <"$TMP/admin.out" | tail -n 1)"

step "C1. 도는 serve 에서 compose cp 로 꺼내기"
dc1o exec -T serve sh -c 'head -c 1048576 /dev/urandom > /data/backups/obu-a.bin && sha256sum /data/backups/obu-a.bin' >"$TMP/c1.sha" 2>&1
in_sha="$(cut -d' ' -f1 <"$TMP/c1.sha" | tr -d '\r')"
# 오류 글의 첫 낱말을 해시로 쓰지 않는다. 64자리 16진수일 때만 파일을 만든 것으로 본다.
printf '%s' "$in_sha" | grep -Eq '^[0-9a-f]{64}$' || in_sha=""
mkdir -p "$TMP/out-running"
dc1o cp serve:/data/backups/obu-a.bin "$(win "$TMP/out-running")" >"$TMP/c1.out" 2>&1
rc=$?
out "종료 코드 $rc"
show "$TMP/c1.out" 3
if [ -f "$TMP/out-running/obu-a.bin" ] && [ "$(sha "$TMP/out-running/obu-a.bin")" = "$in_sha" ] && [ -n "$in_sha" ]; then
  measured "도는 serve 에서 compose cp 가 꺼냈다(sha256 이 컨테이너 안과 같다)"
elif [ -z "$in_sha" ]; then
  # 컨테이너 안에 꺼낼 파일을 만들지 못했으면 compose cp 의 실패는 그 까닭으로도 난다.
  unmeasured "도는 serve 안에 꺼낼 파일을 만들지 못했다"
else
  measured "도는 serve 에서 compose cp 가 꺼내지 못했다(종료 코드 $rc)"
fi

step "C2. 도는 serve 에 compose cp 로 넣기(보통과 -a)"
head -c 524288 /dev/urandom >"$TMP/obu-b.bin"
head -c 524288 /dev/urandom >"$TMP/obu-b2.bin"
b_sha="$(sha "$TMP/obu-b.bin")"
dc1o cp "$(win "$TMP/obu-b.bin")" serve:/data/backups/ >"$TMP/c2.out" 2>&1
rc1=$?
dc1o cp -a "$(win "$TMP/obu-b2.bin")" serve:/data/backups/ >>"$TMP/c2.out" 2>&1
rc2=$?
out "종료 코드: 보통 $rc1, -a $rc2"
show "$TMP/c2.out" 4
dc1o exec -T serve sh -c 'id -u; for f in obu-b.bin obu-b2.bin; do p=/data/backups/$f; stat -c "%n %u:%g %a" $p; sha256sum $p; cat $p >/dev/null && echo "read-ok $f"; rm $p && echo "rm-ok $f"; done' >"$TMP/c2.stat" 2>&1
show "$TMP/c2.stat" 12
if grep -q "^$b_sha " <(tr -d '\r' <"$TMP/c2.stat") && grep -q '^10001$' <(tr -d '\r' <"$TMP/c2.stat"); then
  measured "넣은 파일(보통): $(grep '^/data/backups/obu-b.bin ' "$TMP/c2.stat" | tr -d '\r'), $(grep -c -E '^(read|rm)-ok obu-b.bin' "$TMP/c2.stat")/2 동작이 uid 10001 로 됐다. -a: $(grep '^/data/backups/obu-b2.bin ' "$TMP/c2.stat" | tr -d '\r'), $(grep -c -E '^(read|rm)-ok obu-b2.bin' "$TMP/c2.stat")/2"
else
  unmeasured "넣은 파일을 uid 10001 로 보지 못했다"
fi

step "C3. 멈춘 serve 에서 compose cp 와 docker cp"
dc1o stop serve >/dev/null 2>&1
scid="$(cid serve)"
st="$(docker inspect --format '{{.State.Status}}' "$scid" 2>/dev/null | tr -d '\r')"
out "serve 컨테이너 $scid 의 상태: $st"
mkdir -p "$TMP/out-stopped" "$TMP/out-dockercp"
dc1o cp serve:/data/backups/obu-a.bin "$(win "$TMP/out-stopped")" >"$TMP/c3a.out" 2>&1
rca=$?
out "compose cp 꺼내기: 종료 코드 $rca"
show "$TMP/c3a.out" 3
docker cp "$scid:/data/backups/obu-a.bin" "$(win "$TMP/out-dockercp")" >"$TMP/c3b.out" 2>&1
rcb=$?
out "docker cp 꺼내기: 종료 코드 $rcb"
show "$TMP/c3b.out" 3
head -c 4096 /dev/urandom >"$TMP/obu-s1.bin"
head -c 4096 /dev/urandom >"$TMP/obu-s2.bin"
dc1o cp "$(win "$TMP/obu-s1.bin")" serve:/data/backups/ >"$TMP/c3c.out" 2>&1
rcc=$?
out "compose cp 넣기: 종료 코드 $rcc"
show "$TMP/c3c.out" 3
docker cp "$(win "$TMP/obu-s2.bin")" "$scid:/data/backups/" >"$TMP/c3d.out" 2>&1
rcd=$?
out "docker cp 넣기: 종료 코드 $rcd"
show "$TMP/c3d.out" 3
dc1o run --rm --no-deps -T --entrypoint sh serve -c 'for f in obu-s1.bin obu-s2.bin; do stat -c "%n %u:%g %a" /data/backups/$f 2>&1; done' >"$TMP/c3.stat" 2>&1
show "$TMP/c3.stat" 4
st2="$(docker inspect --format '{{.State.Status}}' "$scid" 2>/dev/null | tr -d '\r')"
if [ "$st" = exited ] && [ "$st2" = exited ]; then
  okA=no; okB=no
  [ -f "$TMP/out-stopped/obu-a.bin" ] && [ "$(sha "$TMP/out-stopped/obu-a.bin")" = "$in_sha" ] && okA=yes
  [ -f "$TMP/out-dockercp/obu-a.bin" ] && [ "$(sha "$TMP/out-dockercp/obu-a.bin")" = "$in_sha" ] && okB=yes
  measured "멈춘 serve: compose cp 꺼내기 $okA(종료 $rca), docker cp 꺼내기 $okB(종료 $rcb), compose cp 넣기 종료 $rcc, docker cp 넣기 종료 $rcd. 넣은 파일: $(grep '^/' "$TMP/c3.stat" | tr -d '\r' | tr '\n' ' ')"
else
  unmeasured "serve 가 멈춘 상태가 아니었다($st, $st2)"
fi

step "C4. run --no-deps -v 로 호스트 폴더를 붙여 꺼내고 넣기"
mkdir -p "$TMP/out-runv" "$TMP/in-runv"
head -c 4096 /dev/urandom >"$TMP/in-runv/obu-c.bin"
c_sha="$(sha "$TMP/in-runv/obu-c.bin")"
dc1o run --rm --no-deps -T -v "$(win "$TMP/out-runv"):/out" --entrypoint cp serve /data/backups/obu-a.bin /out/ >"$TMP/c4a.out" 2>&1
rca=$?
dc1o run --rm --no-deps -T -v "$(win "$TMP/in-runv"):/in:ro" --entrypoint cp serve /in/obu-c.bin /data/backups/ >"$TMP/c4b.out" 2>&1
rcb=$?
show "$TMP/c4a.out" 3
show "$TMP/c4b.out" 3
dc1o run --rm --no-deps -T --entrypoint sh serve -c 'stat -c "%n %u:%g %a" /data/backups/obu-c.bin; sha256sum /data/backups/obu-c.bin; rm /data/backups/obu-c.bin && echo rm-ok' >"$TMP/c4.stat" 2>&1
show "$TMP/c4.stat" 4
okA=no
[ -f "$TMP/out-runv/obu-a.bin" ] && [ "$(sha "$TMP/out-runv/obu-a.bin")" = "$in_sha" ] && okA=yes
# 두 길 모두 끝까지 돌았다는 표지(꺼낸 파일의 sha 가 같고, 넣은 파일의 sha 가 컨테이너 안에서 같다)가
# 있어야 측정이다. 한 길만 돌았으면 다른 길의 결과를 읽을 수 없다.
if [ "$okA" = yes ] && grep -q "^$c_sha " <(tr -d '\r' <"$TMP/c4.stat"); then
  measured "run -v 꺼내기 $okA(종료 $rca), 넣기 종료 $rcb, 넣은 파일: $(grep '^/data/backups/obu-c.bin ' "$TMP/c4.stat" | tr -d '\r'), sha 같음 $(grep -c "^$c_sha " <(tr -d '\r' <"$TMP/c4.stat")), $(grep -c '^rm-ok' "$TMP/c4.stat" | tr -d '\r') 지움"
else
  unmeasured "run -v 의 두 길 가운데 끝까지 돌지 않은 것이 있다(꺼내기 $okA, 종료 $rca, $rcb)"
fi

step "C5. 새 서버 흉내: postgres 만 띄운 프로젝트에서 넣기"
dc2 up -d --wait --wait-timeout 120 postgres >"$TMP/c5.up" 2>&1
out "postgres 만 up: 종료 코드 $?, 컨테이너 [$(dc2 ps -a --format '{{.Service}}' | tr -d '\r' | sort | tr '\n' ' ')]"
dc2 cp "$(win "$TMP/obu-b.bin")" serve:/data/backups/ >"$TMP/c5a.out" 2>&1
rca=$?
out "serve 컨테이너가 없을 때 compose cp 넣기: 종료 코드 $rca"
show "$TMP/c5a.out" 3
dc2 run --rm --no-deps -T -v "$(win "$TMP"):/in:ro" --entrypoint cp serve /in/obu-b.bin /data/backups/ >"$TMP/c5b.out" 2>&1
rcb=$?
out "run --no-deps -v 넣기: 종료 코드 $rcb"
show "$TMP/c5b.out" 3
dc2 run --rm --no-deps -T --entrypoint sh serve -c 'stat -c "%n %u:%g %a" /data/backups /data/backups/obu-b.bin; sha256sum /data/backups/obu-b.bin; cat /data/backups/obu-b.bin >/dev/null && echo read-ok' >"$TMP/c5.stat" 2>&1
show "$TMP/c5.stat" 5
after="$(dc2 ps -a --format '{{.Service}}' | tr -d '\r' | sort -u | tr '\n' ' ')"
out "그 뒤 컨테이너: [$after]"
# compose create 는 serve 컨테이너를 띄우지 않고 만든다. 그 뒤의 compose cp 를 본다.
dc2 create serve >"$TMP/c5c.out" 2>&1
rcc=$?
out "compose create serve: 종료 코드 $rcc, 컨테이너 [$(dc2 ps -a --format '{{.Service}}:{{.State}}' | tr -d '\r' | sort | tr '\n' ' ')]"
show "$TMP/c5c.out" 6
dc2 cp "$(win "$TMP/obu-b2.bin")" serve:/data/backups/ >"$TMP/c5d.out" 2>&1
rcd=$?
out "만들기만 한 serve 에 compose cp 넣기: 종료 코드 $rcd"
show "$TMP/c5d.out" 3
dc2 run --rm --no-deps -T --entrypoint sh serve -c 'stat -c "%n %u:%g %a" /data/backups/obu-b2.bin' >"$TMP/c5e.stat" 2>&1
show "$TMP/c5e.stat" 2
if grep -q '^postgres$' <(dc2 ps -a --format '{{.Service}}' | tr -d '\r') && grep -q "^$b_sha " <(tr -d '\r' <"$TMP/c5.stat"); then
  measured "새 서버 흉내: serve 없이 compose cp 종료 $rca, run -v 넣기 $(grep '^/data/backups/obu-b.bin ' "$TMP/c5.stat" | tr -d '\r') (볼륨 $(grep '^/data/backups ' "$TMP/c5.stat" | tr -d '\r')), create 뒤 compose cp 종료 $rcd: $(grep '^/' "$TMP/c5e.stat" | tr -d '\r')"
else
  unmeasured "새 서버 흉내에서 넣은 파일을 보지 못했다"
fi
dc2 down -v --remove-orphans >/dev/null 2>&1

step "D. 예시 플러그인 받기"
dc1o up -d --wait --wait-timeout 180 serve >"$TMP/d.up" 2>&1
out "serve 다시 up: 종료 코드 $?"
dc1o exec -T serve sh -c 'rm -rf /app/plugins/agents/calc; ls /app/plugins/agents' >"$TMP/d0.out" 2>&1
out "플러그인 볼륨에서 calc 를 지운 뒤 agents: $(tr -d '\r' <"$TMP/d0.out" | tr '\n' ' ')"
client dc1o plugins >"$TMP/d0.api" 2>&1
out "GET /plugins(지운 뒤): $(tr -d '\r' <"$TMP/d0.api" | tr '\n' ' ')"
dc1o run --rm --no-deps -T --entrypoint ls serve -la /usr/share/agent-os/plugins/agents >"$TMP/d1.out" 2>&1
rc1=$?
out "run --entrypoint ls: 종료 코드 $rc1"
show "$TMP/d1.out" 8
dc1o run --rm --no-deps -T --entrypoint cp serve -r /usr/share/agent-os/plugins/agents/calc /app/plugins/agents/ >"$TMP/d2.out" 2>&1
rc2=$?
out "run --entrypoint cp -r: 종료 코드 $rc2"
show "$TMP/d2.out" 3
dc1o exec -T serve sh -c 'id -u; find /app/plugins/agents/calc -exec stat -c "%n %u:%g %a" {} +; cat /app/plugins/agents/calc/plugin.toml >/dev/null && echo read-ok' >"$TMP/d2.stat" 2>&1
show "$TMP/d2.stat" 10
client dc1o plugins >"$TMP/d3.api" 2>&1
out "GET /plugins(복사한 뒤, 다시 띄우지 않음): $(tr -d '\r' <"$TMP/d3.api" | tr '\n' ' ')"
owners="$(grep '^/app/plugins/agents/calc' "$TMP/d2.stat" | awk '{print $2}' | sort -u | tr '\n' ' ')"
# 복사한 뒤의 GET /plugins 도 목록을 냈다는 표지(assistant 가 있다)가 있어야 그 calc 의 수를 읽는다.
# 복사가 실제로 돌았다는 표지: 복사 명령이 0으로 끝났고, 복사한 파일을 읽었고(read-ok), 소유를 읽었다.
if [ "$rc2" -eq 0 ] && grep -q '^read-ok' "$TMP/d2.stat" && [ -n "$owners" ] \
  && grep -q '^calc$' <(tr -d '\r' <"$TMP/d1.out" | awk '{print $NF}') && ! grep -q '^agent calc$' <(tr -d '\r' <"$TMP/d0.api") && grep -q '^agent assistant$' <(tr -d '\r' <"$TMP/d0.api") && grep -q '^agent assistant$' <(tr -d '\r' <"$TMP/d3.api"); then
  measured "ls 목록에 calc 가 있다. 복사한 파일의 소유 [$owners], 읽기 $(grep -c '^read-ok' "$TMP/d2.stat"), 복사 뒤 GET /plugins 의 calc $(grep -c '^agent calc$' <(tr -d '\r' <"$TMP/d3.api"))"
else
  unmeasured "지운 뒤 목록(대조)이나 둘째 자리의 목록을 보지 못했다"
fi

step "A3. 판 기록 표를 모르는 번호로 바꾸고 up -d serve"
dc1o stop serve >/dev/null 2>&1
v0="$(dc1o exec -T postgres psql -U agent_os -d agent_os -XAt -c 'SELECT version_num FROM alembic_version' | tr -d '\r')"
out "지금 판 기록: $v0"
dc1o exec -T postgres psql -U agent_os -d agent_os -XAt -c "UPDATE alembic_version SET version_num = 'obu9999'" >/dev/null
dc1o up -d --wait --wait-timeout 120 serve >"$TMP/a3.out" 2>&1
rc=$?
out "up -d --wait serve: 종료 코드 $rc"
show "$TMP/a3.out" 8
mid="$(cid migrate)"
mexit="$(docker inspect --format '{{.State.ExitCode}}' "$mid" 2>/dev/null | tr -d '\r')"
docker logs "$mid" >"$TMP/a3.mlog" 2>&1
out "migrate 의 종료 코드 $mexit, 로그 끝:"
tail -n 4 "$TMP/a3.mlog" | tr -d '\r' | sed 's/^/    | /'
sst="$(docker inspect --format '{{.State.Status}}' "$(cid serve)" 2>/dev/null | tr -d '\r')"
out "serve 의 상태: $sst"
if grep -q obu9999 "$TMP/a3.mlog" && [ "$mexit" != 0 ]; then
  measured "migrate 가 바꾼 번호(obu9999)를 들고 실패했고 up 은 종료 $rc, serve 는 $sst"
else
  unmeasured "migrate 로그에 바꾼 번호가 없다"
fi

step "A4. 같은 상태에서 run --rm --no-deps serve agent-os --version"
dc1o run --rm --no-deps -T serve agent-os --version >"$TMP/a4.out" 2>&1
rc=$?
dc1 run --rm --no-deps -T serve agent-os --version >"$TMP/a4p.out" 2>&1
rcp=$?
out "덧씌움까지: 종료 $rc, $(tr -d '\r' <"$TMP/a4.out" | tail -n 1). 묶음만: 종료 $rcp, $(tr -d '\r' <"$TMP/a4p.out" | tail -n 1)"
if grep -q obu9999 "$TMP/a3.mlog" && grep -qx "$VERSION" <(tr -d '\r' <"$TMP/a4.out"); then
  measured "migrate 가 실패하는 상태에서도 run --no-deps 가 하위 명령을 돌렸다"
else
  unmeasured "실패 상태의 run 에서 판 번호를 보지 못했다"
fi

step "A5. run 컨테이너와 serve 컨테이너의 볼륨과 연결 문자열"
dc1o run -d --no-deps --name "$RUNX" serve sleep 300 >/dev/null 2>"$TMP/a5.err"
show "$TMP/a5.err" 3
sid="$(cid serve)"
fmt='{{range .Mounts}}{{.Type}} {{.Name}}{{if not .Name}}{{.Source}}{{end}} -> {{.Destination}} rw={{.RW}}{{println}}{{end}}'
docker inspect --format "$fmt" "$RUNX" | tr -d '\r' | tr '\\' '/' | sed -e 's#^bind .*/site ->#bind <묶음>/site ->#' | grep -v '^$' | sort >"$TMP/a5.run.m"
docker inspect --format "$fmt" "$sid" | tr -d '\r' | tr '\\' '/' | sed -e 's#^bind .*/site ->#bind <묶음>/site ->#' | grep -v '^$' | sort >"$TMP/a5.serve.m"
envf='{{range .Config.Env}}{{println .}}{{end}}'
# 조회가 실패한 환경을 빈 파일로 비교하지 않으려고 종료 코드를 따로 받는다.
docker inspect --format "$envf" "$RUNX" >"$TMP/a5.run.raw" 2>/dev/null
env_rc1=$?
docker inspect --format "$envf" "$sid" >"$TMP/a5.serve.raw" 2>/dev/null
env_rc2=$?
tr -d '\r' <"$TMP/a5.run.raw" | grep -v '^$' | sort >"$TMP/a5.run.e"
tr -d '\r' <"$TMP/a5.serve.raw" | grep -v '^$' | sort >"$TMP/a5.serve.e"
hc='user={{.Config.User}} read_only={{.HostConfig.ReadonlyRootfs}} tmpfs={{json .HostConfig.Tmpfs}} networks={{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}'
out "run:   $(docker inspect --format "$hc" "$RUNX" | tr -d '\r')"
out "serve: $(docker inspect --format "$hc" "$sid" | tr -d '\r')"
out "run 의 마운트:"
sed 's/^/    | /' "$TMP/a5.run.m"
if diff "$TMP/a5.run.m" "$TMP/a5.serve.m" >"$TMP/a5.md"; then out "마운트 차이 없음"; else out "마운트 차이:"; show "$TMP/a5.md" 10; fi
# 값은 찍지 않고 이름과 같은지만 찍는다(비밀번호가 든다).
cut -d= -f1 "$TMP/a5.run.e" >"$TMP/a5.run.k"
cut -d= -f1 "$TMP/a5.serve.e" >"$TMP/a5.serve.k"
out "환경 변수 이름이 같은가: $(diff -q "$TMP/a5.run.k" "$TMP/a5.serve.k" >/dev/null && echo 같다 || echo 다르다), 값까지 같은가: $(diff -q "$TMP/a5.run.e" "$TMP/a5.serve.e" >/dev/null && echo 같다 || echo 다르다)"
out "run 에만 있는 이름: [$(comm -23 "$TMP/a5.run.k" "$TMP/a5.serve.k" | tr '\n' ' ')], serve 에만: [$(comm -13 "$TMP/a5.run.k" "$TMP/a5.serve.k" | tr '\n' ' ')]"
urlsame=다르다
[ "$(grep '^AGENT_OS_DATABASE_URL=' "$TMP/a5.run.e")" = "$(grep '^AGENT_OS_DATABASE_URL=' "$TMP/a5.serve.e")" ] && grep -q '^AGENT_OS_DATABASE_URL=' "$TMP/a5.run.e" && urlsame=같다
if [ -s "$TMP/a5.run.m" ] && [ -s "$TMP/a5.serve.m" ] && grep -q ' -> /data/backups ' "$TMP/a5.run.m" \
  && [ "$env_rc1" -eq 0 ] && [ "$env_rc2" -eq 0 ] && grep -q '^AGENT_OS_DATABASE_URL=' "$TMP/a5.run.e" && grep -q '^AGENT_OS_DATABASE_URL=' "$TMP/a5.serve.e"; then
  measured "AGENT_OS_DATABASE_URL 이 $urlsame. 마운트는 $(diff -q "$TMP/a5.run.m" "$TMP/a5.serve.m" >/dev/null && echo 같다 || echo 다르다)"
else
  unmeasured "두 컨테이너의 마운트를 읽지 못했다"
fi
docker rm -f -v "$RUNX" >/dev/null 2>&1

step "A6. postgres 만 뜬 채 run --no-deps 가 데이터베이스에 닿는가(그리고 멈추면)"
cat >"$TMP/dbq.py" <<'EOF'
import asyncio, os
import asyncpg
async def main():
    conn = await asyncpg.connect(os.environ["AGENT_OS_DATABASE_URL"], timeout=10)
    print("version_num", await conn.fetchval("SELECT version_num FROM alembic_version"))
    await conn.close()
asyncio.run(main())
EOF
out "postgres 상태: $(docker inspect --format '{{.State.Status}}' "$(cid postgres)" | tr -d '\r'), serve 상태: $(docker inspect --format '{{.State.Status}}' "$sid" | tr -d '\r')"
dc1o run --rm --no-deps -T serve python - <"$TMP/dbq.py" >"$TMP/a6.out" 2>&1
rc=$?
out "종료 코드 $rc, $(tr -d '\r' <"$TMP/a6.out" | tail -n 1)"
dc1o stop postgres >/dev/null 2>&1
dc1o run --rm --no-deps -T serve python - <"$TMP/dbq.py" >"$TMP/a6n.out" 2>&1
rcn=$?
pst="$(docker inspect --format '{{.State.Status}}' "$(cid postgres)" | tr -d '\r')"
out "postgres 를 멈춘 뒤: 종료 코드 $rcn, $(grep -m 1 -o -E 'gaierror.*|ConnectionRefused.*|could not translate.*|Name or service not known.*|Temporary failure.*' "$TMP/a6n.out" | tr -d '\r'), 그 뒤 postgres 상태 $pst"
if grep -q '^version_num obu9999' <(tr -d '\r' <"$TMP/a6.out") && [ $rcn -ne 0 ] && grep -q -E 'gaierror|Name or service not known|Temporary failure in name resolution|ConnectionRefused|could not translate' "$TMP/a6n.out"; then
  measured "postgres 만 뜬 채 run --no-deps 가 연결 문자열로 데이터베이스에 닿았다(바꾼 번호 obu9999 를 읽었다). 멈추면 닿지 않고 postgres 를 스스로 띄우지 않는다($pst)"
else
  unmeasured "데이터베이스에서만 얻는 값이나 멈춘 뒤의 연결 실패 표지를 보지 못했다"
fi
dc1o start postgres >/dev/null 2>&1

step "A7. 판 기록을 되돌리면 up 이 다시 뜨는가(원인 갈래)"
for i in $(seq 1 30); do dc1o exec -T postgres pg_isready -h 127.0.0.1 -U agent_os -d agent_os >/dev/null 2>&1 && break; sleep 2; done
dc1o exec -T postgres psql -U agent_os -d agent_os -XAt -c "UPDATE alembic_version SET version_num = '$v0'" >/dev/null
dc1o up -d --wait --wait-timeout 180 serve >"$TMP/a7.out" 2>&1
rc=$?
st="$(docker inspect --format '{{.State.Health.Status}}' "$(cid serve)" 2>/dev/null | tr -d '\r')"
out "종료 코드 $rc, serve healthcheck $st"
if [ $rc -eq 0 ] && [ "$st" = healthy ] && grep -q obu9999 "$TMP/a3.mlog"; then
  measured "판 기록만 되돌리자 같은 compose 로 serve 가 떴다. A3 의 실패는 바꾼 번호 때문이다"
else
  unmeasured "되돌린 뒤에도 뜨지 않았다(종료 $rc, $st)"
  show "$TMP/a7.out" 8
fi

step "끝. 정리와 남은 자원"
remove_resources
# 조회를 파이프로 세면 docker 의 실패가 "0 개"로 보인다. 조회마다 종료 코드를 따로 본다.
LEFT_RC=0
LEFT_C="$(docker ps -a --filter name=obu-probe-bn- --format '{{.Names}}')" || LEFT_RC=1
LEFT_V="$(docker volume ls --filter name=obu-probe-bn- --format '{{.Name}}')" || LEFT_RC=1
LEFT_N="$(docker network ls --filter name=obu-probe-bn- --format '{{.Name}}')" || LEFT_RC=1
LEFT_I="$(docker images --filter "reference=obu-probe-bn-*" --format '{{.Repository}}:{{.Tag}}')" || LEFT_RC=1
LEFT_C="$(printf '%s' "$LEFT_C" | tr -d '\r' | tr '\n' ' ')"
LEFT_V="$(printf '%s' "$LEFT_V" | tr -d '\r' | tr '\n' ' ')"
LEFT_N="$(printf '%s' "$LEFT_N" | tr -d '\r' | tr '\n' ' ')"
LEFT_I="$(printf '%s' "$LEFT_I" | tr -d '\r' | tr '\n' ' ')"
out "남은 obu-probe-bn- 자원: 컨테이너 [$LEFT_C], 볼륨 [$LEFT_V], 네트워크 [$LEFT_N], 이미지 [$LEFT_I]"
out "남은 자원을 묻는 docker 조회 넷: $(if [ $LEFT_RC -eq 0 ]; then printf '모두 0 으로 끝났다'; else printf '실패한 것이 있다'; fi)"
say ""
say "측정 $MEASURED, 측정 아님 $UNMEASURED, 걸린 시간 ${SECONDS}초"
if [ "$UNMEASURED" -gt 0 ] || [ $LEFT_RC -ne 0 ] || [ -n "$LEFT_C$LEFT_V$LEFT_N$LEFT_I" ]; then exit 1; fi
exit 0
