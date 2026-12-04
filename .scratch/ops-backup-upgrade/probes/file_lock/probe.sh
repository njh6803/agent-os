#!/usr/bin/env bash
# file_lock/probe.sh
#
# 무엇을 재는가
#   기능 ops-backup-upgrade 의 결정 "한 번에 하나"(ADR 0068)를 지킬 장치로, 늘 도는 serve 컨테이너와
#   docker compose run 으로 잠깐 띄운 명령 컨테이너가 함께 붙이는 이름 있는 볼륨 안의 파일에 커널 파일 잠금
#   fcntl.flock 을 거는 길. serve 와 같은 조건(serve.Dockerfile 의 PYTHON_IMAGE 그대로의 이미지, 사용자 10001,
#   읽기 전용 루트, 권한 모두 빼기, 쓰는 곳은 볼륨뿐)에서 다섯 갈래를 본다.
#   L1. 같은 볼륨을 붙인 컨테이너 A 가 LOCK_EX 를 쥐었을 때 컨테이너 B 의 LOCK_EX|LOCK_NB 와 LOCK_SH|LOCK_NB.
#   L2. A 의 잠금을 쥔 프로세스만 kill -9 로 죽였을 때(컨테이너는 산다) 미리 기다리던 B 가 언제 얻는지.
#   L3. A 를 docker kill 로 컨테이너째 죽였을 때 미리 기다리던 B 가 언제 얻는지.
#   L4. A 가 LOCK_SH 를 쥐었을 때 B 의 LOCK_SH|LOCK_NB 와 LOCK_EX|LOCK_NB.
#   L5. 대조군. A 가 볼륨 1 의 파일에 LOCK_EX 를 쥐었을 때 볼륨 2 의 같은 이름 파일에 B 가 거는 LOCK_EX|LOCK_NB 와,
#       같은 때 볼륨 1 의 파일에 거는 것.
#   잠금을 거는 쪽은 같은 폴더의 lockctl.py 다. 이 스크립트가 그 파일을 도구 볼륨에 넣고 읽기 전용으로 붙인다.
#
# 어떻게 읽는가
#   갈래마다 재려는 상황이 실제로 났다는 표지(A 가 잠금을 쥐었다는 줄, B 가 A 와 같은 파일(inode)과 A 가 쓴 표지를
#   봤다, 두 컨테이너가 uid 10001·읽기 전용 루트·빈 권한 집합으로 돌았다, 죽이기 전에 B 의 첫 시도가 막혔다, 죽인
#   것이 실제로 죽었다)를 보고 "[측정]"이나 "[측정 아님]"을 찍는다. 결과(얻었다, 막혔다와 그 errno, 걸린 밀리초)는 본
#   대로 찍을 뿐 기대와 맞추지 않는다. "[측정 아님]"이 하나라도 있거나 끝에 이 프로브의 자원이 남으면 종료 코드가 1,
#   이미지가 없거나 도구 볼륨을 채우지 못하면 2 다.
#
# 프로세스를 끄는 곳
#   L2 는 A 컨테이너 안에서 /proc/<pid>/cmdline 에 그 회차의 표지(임의의 16진 문자열)가 있을 때만 kill -9 를 친다.
#   L3 은 docker inspect 의 Args 에 그 회차의 표지가 있을 때만 그 이름의 컨테이너에 docker kill 을 친다. 정리는 이
#   스크립트가 쓰는 이름의 컨테이너만 docker rm -f 로 지운다.
#
# 다시 돌 때 필요한 것
#   Docker 데몬, Git Bash 나 리눅스의 bash, GNU date(-d 로 RFC 3339 를 읽는다). 이 PC에 이미 있어야 하는 이미지
#   하나: serve.Dockerfile 의 ARG PYTHON_IMAGE 값(다른 이미지로 재려면 환경 변수 OBU_PY_IMAGE). 없으면 받지 않고
#   종료 코드 2 로 멈춘다(모든 docker run 에 --pull never). 호스트 포트를 발행하지 않는다. 만드는 컨테이너와 볼륨의
#   이름은 모두 obu-probe-lk- 로 시작하고, 시작할 때와 끝날 때 이 스크립트가 쓰는 그 이름들만 지운다. 한 번에 하나만
#   돌린다. 로그는 mktemp -d 의 임시 폴더에 두었다가 지운다.
#
# 쓰는 법: bash .scratch/ops-backup-upgrade/probes/file_lock/probe.sh

export MSYS_NO_PATHCONV=1
set -u

HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../../../.." && pwd)"
SERVE_DOCKERFILE="$REPO/deploy/images/serve.Dockerfile"

P=obu-probe-lk
V_TOOLS=$P-tools
V1=$P-v1
V2=$P-v2
C_A=$P-a
C_B=$P-b
C_W=$P-w
C_SETUP=$P-setup
ALL_CONTAINERS="$C_A $C_B $C_W $C_SETUP"
ALL_VOLUMES="$V_TOOLS $V1 $V2"
LOCK=/data/backups/backup.lock
HARD_FLAGS="--read-only --user 10001:10001 --cap-drop ALL --security-opt no-new-privileges:true"
IMAGE="${OBU_PY_IMAGE:-$(sed -n 's/^ARG PYTHON_IMAGE=//p' "$SERVE_DOCKERFILE" | tr -d '\r')}"

TMP=""
MEASURED=0
UNMEASURED=0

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
  if [ -s "$1" ]; then sed -n "1,${2}p" "$1" | sed 's/^/    | /'; fi
}
# val <파일> <키>: "키=값" 줄의 값.
val() { grep -m 1 "^$2=" "$1" | cut -d= -f2- | tr -d '\r'; }
randhex() { head -c 8 /dev/urandom | od -An -tx1 | tr -d ' \n'; }

remove_resources() {
  local x
  for x in $ALL_CONTAINERS; do docker rm -f -v "$x" >/dev/null 2>&1; done
  for x in $ALL_VOLUMES; do docker volume rm -f "$x" >/dev/null 2>&1; done
}
cleanup() {
  remove_resources
  if [ -n "$TMP" ] && [ -f "$TMP/.obu-probe-lk-tmp" ]; then rm -rf "$TMP"; fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM

# lockctl <이름> <볼륨> <lockctl 인자...>: 한 번 도는 컨테이너. 결과는 $TMP/<이름>.out 과 .err.
lockctl() {
  local name="$1" vol="$2"
  shift 2
  # shellcheck disable=SC2086
  docker run --rm --pull never --name "$C_B" $HARD_FLAGS -e PYTHONDONTWRITEBYTECODE=1 \
    -v "$V_TOOLS":/probe:ro -v "$vol":/data/backups "$IMAGE" python /probe/lockctl.py "$@" \
    >"$TMP/$name.out" 2>"$TMP/$name.err"
}

# start_holder <볼륨> <sh|ex> <표지>: A 컨테이너. 셸 아래 자식으로 lockctl hold 를 띄우고, 자식이 끝나면 그 종료 코드를
# 찍은 뒤 셸이 더 산다(L2 에서 프로세스만 죽었을 때 컨테이너가 살아 있게).
start_holder() {
  # shellcheck disable=SC2086
  docker run -d --pull never --name "$C_A" $HARD_FLAGS -e PYTHONDONTWRITEBYTECODE=1 \
    -v "$V_TOOLS":/probe:ro -v "$1":/data/backups "$IMAGE" \
    sh -c 'python /probe/lockctl.py hold "$0" "$1" "$2" 600; echo "holder_exit=$?"; sleep 600' \
    "$LOCK" "$2" "$3" >/dev/null
}

# wait_log <컨테이너> <정규식> <저장 파일>: 로그에 그 줄이 나올 때까지 30초 기다린다. 나오면 0.
wait_log() {
  local i=0
  while [ $i -lt 150 ]; do
    docker logs "$1" >"$3" 2>&1
    if grep -Eq "$2" "$3"; then return 0; fi
    sleep 0.2
    i=$((i + 1))
  done
  return 1
}

# wait_exit <컨테이너>: 끝날 때까지 40초 기다린다. 끝나면 0.
wait_exit() {
  local i=0 st
  while [ $i -lt 200 ]; do
    st="$(docker inspect --format '{{.State.Status}}' "$1" 2>/dev/null | tr -d '\r')"
    if [ "$st" = "exited" ]; then return 0; fi
    sleep 0.2
    i=$((i + 1))
  done
  return 1
}

# hard_marks <파일>: 그 프로세스가 uid 10001, 읽기 전용 루트, 빈 권한 집합, no-new-privileges 로 돌았다는 표지.
hard_marks() {
  grep -q '^uid=10001 gid=10001$' "$1" \
    && grep -q '^root_write=errno 30 EROFS$' "$1" \
    && grep -q '^capeff=0000000000000000$' "$1" \
    && grep -q '^capbnd=0000000000000000$' "$1" \
    && grep -q '^nonewprivs=1$' "$1"
}
# held_ino <A 로그>: 쥔 잠금 파일의 inode. 쥐지 못했으면 빈 값.
held_ino() { sed -n 's/^held=yes .* ino=\([0-9]*\) .*/\1/p' "$1" | head -n 1; }
held_pid() { sed -n 's/^held=yes .* pid=\([0-9]*\) .*/\1/p' "$1" | head -n 1; }
# file_ino <B 출력>: B 가 연 파일의 inode.
file_ino() { sed -n 's/^file=existed_before=[A-Za-z]* ino=\([0-9]*\) .*/\1/p' "$1" | head -n 1; }
existed() { sed -n 's/^file=existed_before=\([A-Za-z]*\) .*/\1/p' "$1" | head -n 1; }

# same_file <B 출력> <A 로그> <표지>: B 가 A 와 같은 파일(inode)과 A 가 쓴 표지를 봤고 B 가 단단한 조건으로 돌았다.
same_file() {
  hard_marks "$1" && [ -n "$(held_ino "$2")" ] && [ "$(file_ino "$1")" = "$(held_ino "$2")" ] \
    && [ "$(val "$1" seen_token)" = "$3" ]
}

prepare_volume() {
  docker volume create "$1" >/dev/null
  docker run --rm --pull never --name "$C_SETUP" --user 0 -v "$1":/data/backups "$IMAGE" \
    sh -c 'chown 10001:10001 /data/backups && stat -c "%u:%g %a" /data/backups'
}

# ---------------------------------------------------------------------------------------------
remove_resources
TMP="$(mktemp -d)" || exit 2
touch "$TMP/.obu-probe-lk-tmp" || exit 2

step "판 기록"
if ! docker image inspect "$IMAGE" >/dev/null 2>&1; then
  out "이미지가 없다: $IMAGE (받지 않는다. docker pull 로 먼저 받는다)"
  exit 2
fi
out "Docker 서버: $(docker version --format '{{.Server.Version}} {{.Server.Os}}/{{.Server.Arch}}' 2>&1 | tr -d '\r')"
out "이미지: $IMAGE"
out "이미지 ID: $(docker image inspect --format '{{.Id}}' "$IMAGE" | tr -d '\r')"
out "안의 파이썬과 커널: $(docker run --rm --pull never --name "$C_SETUP" "$IMAGE" sh -c 'python -c "import sys; print(sys.version.split()[0])"; uname -sr' 2>&1 | tr -d '\r' | tr '\n' ' ')"

step "준비: 도구 볼륨과 잠금 볼륨 둘"
docker volume create "$V_TOOLS" >/dev/null
docker run --rm -i --pull never --name "$C_SETUP" --user 0 -v "$V_TOOLS":/probe "$IMAGE" \
  sh -c 'cat > /probe/lockctl.py && chmod 0644 /probe/lockctl.py && sha256sum /probe/lockctl.py' \
  <"$HERE/lockctl.py" >"$TMP/tools.out" 2>&1
HOST_SUM="$(sha256sum "$HERE/lockctl.py" | cut -d' ' -f1)"
IN_SUM="$(cut -d' ' -f1 <"$TMP/tools.out" | tr -d '\r')"
out "lockctl.py sha256: 호스트 $HOST_SUM, 볼륨 $IN_SUM"
if [ "$HOST_SUM" != "$IN_SUM" ]; then
  out "도구 볼륨을 채우지 못했다"
  show "$TMP/tools.out" 5
  exit 2
fi
out "볼륨 1 의 /data/backups(root 가 10001 에게 넘긴 뒤): $(prepare_volume "$V1" 2>&1 | tr -d '\r')"
out "볼륨 2 의 /data/backups(root 가 10001 에게 넘긴 뒤): $(prepare_volume "$V2" 2>&1 | tr -d '\r')"

# ---------------------------------------------------------------------------------------------
step "L1. A 가 LOCK_EX 를 쥐었을 때 B 의 LOCK_EX|LOCK_NB 와 LOCK_SH|LOCK_NB"
T1="$(randhex)"
start_holder "$V1" ex "$T1"
wait_log "$C_A" '^held=' "$TMP/a1.log"
out "A 로그:"
show "$TMP/a1.log" 12
lockctl l1ex "$V1" try "$LOCK" ex
out "B 의 LOCK_EX|LOCK_NB(docker run 종료 코드 $?):"
show "$TMP/l1ex.out" 12
show "$TMP/l1ex.err" 4
lockctl l1sh "$V1" try "$LOCK" sh
out "B 의 LOCK_SH|LOCK_NB(docker run 종료 코드 $?):"
show "$TMP/l1sh.out" 12
show "$TMP/l1sh.err" 4
for k in ex sh; do
  if hard_marks "$TMP/a1.log" && grep -q "^held=yes mode=ex .* token=$T1\$" "$TMP/a1.log" \
    && same_file "$TMP/l1$k.out" "$TMP/a1.log" "$T1" && [ -n "$(val "$TMP/l1$k.out" result)" ]; then
    measured "L1-$k: A 가 LOCK_EX 를 쥔 같은 파일에 B 가 LOCK_${k^^}|LOCK_NB 를 걸었다. 결과: $(val "$TMP/l1$k.out" result)"
  else
    unmeasured "L1-$k: A 가 쥐었다는 줄, B 가 같은 inode 와 표지를 봤다는 줄, 두 쪽의 단단한 조건 가운데 빠진 것이 있다"
  fi
done

# ---------------------------------------------------------------------------------------------
step "L2. A 의 잠금을 쥔 프로세스만 kill -9 로 죽이기(컨테이너는 산다)"
# L1 의 A 가 그대로 쥐고 있다. 기다리는 B 를 먼저 띄우고, 그 첫 시도가 막힌 것을 본 뒤에 죽인다.
# shellcheck disable=SC2086
docker run -d --pull never --name "$C_W" $HARD_FLAGS -e PYTHONDONTWRITEBYTECODE=1 \
  -v "$V_TOOLS":/probe:ro -v "$V1":/data/backups "$IMAGE" python /probe/lockctl.py wait "$LOCK" ex 30 >/dev/null
wait_log "$C_W" '^first_attempt=' "$TMP/w2.pre.log"
out "기다리는 B 의 첫 시도: $(val "$TMP/w2.pre.log" first_attempt)"
PID2="$(held_pid "$TMP/a1.log")"
# 끄기 직전에 그 pid 의 명령줄에 이 회차의 표지가 있는지 본다. 없으면 끄지 않는다.
docker exec "$C_A" sh -c 'if tr "\0" " " < "/proc/$1/cmdline" | grep -q -- "$2"; then t=$(date +%s%N); kill -9 "$1"; echo "kill_rc=$? kill_ns=$t"; else echo "token_missing"; fi' \
  sh "$PID2" "$T1" >"$TMP/kill2.out" 2>&1
out "A 안에서 pid $PID2 끄기: $(tr -d '\r' <"$TMP/kill2.out" | tr '\n' ' ')"
wait_exit "$C_W"
docker logs "$C_W" >"$TMP/w2.log" 2>&1
sleep 1
docker logs "$C_A" >"$TMP/a2.log" 2>&1
A2_STATE="$(docker inspect --format '{{.State.Status}}' "$C_A" 2>/dev/null | tr -d '\r')"
out "기다린 B 의 로그:"
show "$TMP/w2.log" 12
out "A 의 로그 끝 줄: $(tail -n 2 "$TMP/a2.log" | tr -d '\r' | tr '\n' ' '), A 컨테이너 상태: $A2_STATE"
KILL2_NS="$(sed -n 's/^kill_rc=0 kill_ns=\([0-9]*\)$/\1/p' "$TMP/kill2.out" | tr -d '\r')"
ACQ2_NS="$(sed -n 's/^result=acquired attempts=[0-9]* at_ns=\([0-9]*\)$/\1/p' "$TMP/w2.log" | tr -d '\r')"
lockctl l2after "$V1" try "$LOCK" ex
out "그 뒤 새 B 의 LOCK_EX|LOCK_NB: $(val "$TMP/l2after.out" file), $(val "$TMP/l2after.out" result)"
if [ -n "$KILL2_NS" ] && grep -q '^holder_exit=137$' "$TMP/a2.log" && [ "$A2_STATE" = "running" ] \
  && grep -q '^first_attempt=blocked errno=11 ' "$TMP/w2.log" && same_file "$TMP/w2.log" "$TMP/a1.log" "$T1" \
  && [ -n "$(val "$TMP/w2.log" result)" ]; then
  if [ -n "$ACQ2_NS" ]; then
    measured "L2: 쥔 프로세스가 kill -9 로 끝났고(종료 코드 137) 컨테이너는 살아 있었다. 기다린 B: $(val "$TMP/w2.log" result), 끈 때부터 $(((ACQ2_NS - KILL2_NS) / 1000000)) 밀리초 뒤에 얻었다. 잠금 파일은 남았다: $(existed "$TMP/l2after.out"), inode 가 A 의 것과 $(if [ "$(file_ino "$TMP/l2after.out")" = "$(held_ino "$TMP/a1.log")" ]; then printf 같다; else printf 다르다; fi)"
  else
    measured "L2: 쥔 프로세스가 kill -9 로 끝났고 컨테이너는 살아 있었다. 기다린 B: $(val "$TMP/w2.log" result)"
  fi
else
  unmeasured "L2: 끈 것의 표지(kill_ns, holder_exit=137, A 가 살아 있다), 끄기 전에 B 의 첫 시도가 막혔다는 줄, 같은 파일의 표지 가운데 빠진 것이 있다"
fi
docker rm -f "$C_A" "$C_W" >/dev/null 2>&1

# ---------------------------------------------------------------------------------------------
step "L3. A 를 docker kill 로 컨테이너째 죽이기"
T3="$(randhex)"
start_holder "$V1" ex "$T3"
wait_log "$C_A" '^held=' "$TMP/a3.log"
out "A 로그의 쥔 줄: $(grep '^held=' "$TMP/a3.log" | tr -d '\r')"
# shellcheck disable=SC2086
docker run -d --pull never --name "$C_W" $HARD_FLAGS -e PYTHONDONTWRITEBYTECODE=1 \
  -v "$V_TOOLS":/probe:ro -v "$V1":/data/backups "$IMAGE" python /probe/lockctl.py wait "$LOCK" ex 30 >/dev/null
wait_log "$C_W" '^first_attempt=' "$TMP/w3.pre.log"
out "기다리는 B 의 첫 시도: $(val "$TMP/w3.pre.log" first_attempt)"
A3_ARGS="$(docker inspect --format '{{json .Args}}' "$C_A" 2>/dev/null | tr -d '\r')"
if printf '%s' "$A3_ARGS" | grep -q -- "$T3"; then
  docker kill "$C_A" >"$TMP/kill3.out" 2>&1
  out "docker kill(종료 코드 $?)"
else
  out "A 의 Args 에 이 회차의 표지가 없어 끄지 않았다: $A3_ARGS"
fi
wait_exit "$C_W"
docker logs "$C_W" >"$TMP/w3.log" 2>&1
A3_INSP="$(docker inspect --format '{{.State.Status}} exit={{.State.ExitCode}} finished={{.State.FinishedAt}}' "$C_A" 2>/dev/null | tr -d '\r')"
out "A 의 상태: $A3_INSP"
out "기다린 B 의 로그:"
show "$TMP/w3.log" 12
FIN3="$(printf '%s' "$A3_INSP" | sed -n 's/.* finished=\(.*\)$/\1/p')"
KILL3_NS="$(date -u -d "$FIN3" +%s%N 2>/dev/null)"
ACQ3_NS="$(sed -n 's/^result=acquired attempts=[0-9]* at_ns=\([0-9]*\)$/\1/p' "$TMP/w3.log" | tr -d '\r')"
lockctl l3after "$V1" try "$LOCK" ex
out "그 뒤 새 B 의 LOCK_EX|LOCK_NB: $(val "$TMP/l3after.out" file), $(val "$TMP/l3after.out" result)"
if hard_marks "$TMP/a3.log" && grep -q "^held=yes mode=ex .* token=$T3\$" "$TMP/a3.log" \
  && case "$A3_INSP" in "exited exit=137 "*) true ;; *) false ;; esac \
  && grep -q '^first_attempt=blocked errno=11 ' "$TMP/w3.log" && same_file "$TMP/w3.log" "$TMP/a3.log" "$T3" \
  && [ -n "$(val "$TMP/w3.log" result)" ]; then
  if [ -n "$ACQ3_NS" ] && [ -n "$KILL3_NS" ]; then
    measured "L3: A 가 docker kill 로 끝났다(끝 코드 137). 기다린 B: $(val "$TMP/w3.log" result), A 의 FinishedAt 부터 $(((ACQ3_NS - KILL3_NS) / 1000000)) 밀리초 뒤에 얻었다. 잠금 파일은 남았다: $(existed "$TMP/l3after.out"), inode 가 A 의 것과 $(if [ "$(file_ino "$TMP/l3after.out")" = "$(held_ino "$TMP/a3.log")" ]; then printf 같다; else printf 다르다; fi)"
  else
    measured "L3: A 가 docker kill 로 끝났다. 기다린 B: $(val "$TMP/w3.log" result)"
  fi
else
  unmeasured "L3: A 가 쥐었다는 줄, A 가 137 로 끝났다는 상태, 끄기 전에 B 의 첫 시도가 막혔다는 줄, 같은 파일의 표지 가운데 빠진 것이 있다"
fi
docker rm -f "$C_A" "$C_W" >/dev/null 2>&1

# ---------------------------------------------------------------------------------------------
step "L4. A 가 LOCK_SH 를 쥐었을 때 B 의 LOCK_SH|LOCK_NB 와 LOCK_EX|LOCK_NB"
T4="$(randhex)"
start_holder "$V1" sh "$T4"
wait_log "$C_A" '^held=' "$TMP/a4.log"
out "A 로그의 쥔 줄: $(grep '^held=' "$TMP/a4.log" | tr -d '\r')"
lockctl l4sh "$V1" try "$LOCK" sh
out "B 의 LOCK_SH|LOCK_NB: $(val "$TMP/l4sh.out" result)"
lockctl l4ex "$V1" try "$LOCK" ex
out "B 의 LOCK_EX|LOCK_NB: $(val "$TMP/l4ex.out" result)"
for k in sh ex; do
  if hard_marks "$TMP/a4.log" && grep -q "^held=yes mode=sh .* token=$T4\$" "$TMP/a4.log" \
    && same_file "$TMP/l4$k.out" "$TMP/a4.log" "$T4" && [ -n "$(val "$TMP/l4$k.out" result)" ]; then
    measured "L4-$k: A 가 LOCK_SH 를 쥔 같은 파일에 B 가 LOCK_${k^^}|LOCK_NB 를 걸었다. 결과: $(val "$TMP/l4$k.out" result)"
  else
    unmeasured "L4-$k: A 가 쥐었다는 줄, B 가 같은 inode 와 표지를 봤다는 줄, 두 쪽의 단단한 조건 가운데 빠진 것이 있다"
  fi
done
docker rm -f "$C_A" >/dev/null 2>&1

# ---------------------------------------------------------------------------------------------
step "L5. 대조군: 서로 다른 볼륨의 같은 이름 파일"
lockctl l5prep "$V2" try "$LOCK" ex
out "볼륨 2 에 같은 이름의 잠금 파일을 먼저 만든다: $(val "$TMP/l5prep.out" file), $(val "$TMP/l5prep.out" result)"
T5="$(randhex)"
start_holder "$V1" ex "$T5"
wait_log "$C_A" '^held=' "$TMP/a5.log"
out "A(볼륨 1) 로그의 쥔 줄: $(grep '^held=' "$TMP/a5.log" | tr -d '\r')"
lockctl l5v2 "$V2" try "$LOCK" ex
out "B(볼륨 2) 의 LOCK_EX|LOCK_NB: $(val "$TMP/l5v2.out" file), 본 표지 $(val "$TMP/l5v2.out" seen_token), $(val "$TMP/l5v2.out" result)"
lockctl l5v1 "$V1" try "$LOCK" ex
out "곧이어 B(볼륨 1) 의 LOCK_EX|LOCK_NB: $(val "$TMP/l5v1.out" file), $(val "$TMP/l5v1.out" result)"
if hard_marks "$TMP/a5.log" && grep -q "^held=yes mode=ex .* token=$T5\$" "$TMP/a5.log" \
  && hard_marks "$TMP/l5v2.out" && [ "$(existed "$TMP/l5v2.out")" = "True" ] \
  && [ "$(val "$TMP/l5v2.out" seen_token)" != "$T5" ] && [ -n "$(val "$TMP/l5v2.out" result)" ] \
  && same_file "$TMP/l5v1.out" "$TMP/a5.log" "$T5" && [ -n "$(val "$TMP/l5v1.out" result)" ]; then
  measured "L5: A 가 볼륨 1 의 파일을 쥔 동안 볼륨 2 의 같은 이름 파일: $(val "$TMP/l5v2.out" result). 같은 때 볼륨 1 의 파일: $(val "$TMP/l5v1.out" result)"
else
  unmeasured "L5: A 가 쥐었다는 줄, 볼륨 2 의 파일이 미리 있었고 A 의 표지를 보지 않았다는 줄, 볼륨 1 쪽 B 가 같은 파일을 봤다는 줄 가운데 빠진 것이 있다"
fi
docker rm -f "$C_A" >/dev/null 2>&1

# ---------------------------------------------------------------------------------------------
step "끝. 정리와 남은 자원"
cleanup
LEFT_RC=0
LEFT_C="$(docker ps -a --filter "name=$P-" --format '{{.Names}}')" || LEFT_RC=1
LEFT_V="$(docker volume ls --filter "name=$P-" --format '{{.Name}}')" || LEFT_RC=1
LEFT_C="$(printf '%s' "$LEFT_C" | tr -d '\r' | tr '\n' ' ')"
LEFT_V="$(printf '%s' "$LEFT_V" | tr -d '\r' | tr '\n' ' ')"
out "남은 컨테이너: [$LEFT_C]"
out "남은 볼륨: [$LEFT_V]"
out "남은 자원을 묻는 docker 조회 둘: $(if [ $LEFT_RC -eq 0 ]; then printf '모두 0 으로 끝났다'; else printf '실패한 것이 있다'; fi)"
out "측정인 갈래 $MEASURED 개, 측정이 아닌 갈래 $UNMEASURED 개, 걸린 시간 ${SECONDS}초"
if [ $UNMEASURED -ne 0 ] || [ $LEFT_RC -ne 0 ] || [ -n "$LEFT_C$LEFT_V" ]; then
  exit 1
fi
exit 0
