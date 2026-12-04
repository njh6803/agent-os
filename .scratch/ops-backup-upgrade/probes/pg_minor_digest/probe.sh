#!/usr/bin/env bash
# pg_minor_digest/probe.sh
#
# 무엇을 재는가
#   단독 배포는 postgres:18 을 digest 로 고정한다(deploy/standalone/compose.yaml 의 postgres 서비스). 같은 주 판 18
#   안에서 더 옛 부 판의 이미지가 만든 데이터베이스 볼륨에 지금 고정한 digest 의 이미지를 그대로 붙여 띄우면 데이터가
#   그대로 읽히는지(ADR 0068 결정 "PostgreSQL의 주 판"이 어림으로 둔 것). 갈래 다섯이고 모두 같은 일을 한다. 이미지 X 로
#   새 볼륨에 서버를 띄워 표와 줄, 시퀀스, 색인을 만들고 멈춘 뒤, 같은 볼륨에 이미지 Y 를 같은 설정으로 띄운다.
#   M0. 양성 대조: 옛 부 판(postgres:18.0) → 같은 이미지.
#   M1. 양성 대조: 고정 digest → 같은 이미지.
#   M2. postgres:18.0 → 고정 digest.
#   M3. postgres:18.1 → 고정 digest.
#   M4. 반대 방향: 고정 digest → postgres:18.0.
#   Y 로 띄운 뒤 보는 것: 뜨는지, 표 둘의 줄 수와 내용(줄마다 글로 바꾼 것의 md5), 시퀀스의 last_value 와 다음 값,
#   색인 아홉의 정의, amcheck 의 bt_index_check(heapallindexed)와 gin_index_check, 색인을 타는 한글 조회, 데이터베이스의
#   정렬 규칙 판(datcollversion 과 실제 판), 서버 기록과 psql 이 받은 WARNING·ERROR·FATAL·PANIC 줄. 끝에 한 줄을 바꿔
#   다이제스트가 달라지는지 본다(견주기가 차이를 잡는다는 민감도 대조).
#
# 어떻게 읽는가
#   갈래마다 재려는 상황이 실제로 났다는 표지(X 서버의 판이 X 이미지의 부 판이다, compose 와 같은 설정이 걸렸다, 씨앗의
#   줄 수와 색인 수가 맞다, X 가 끝 코드 0 으로 멈췄다, 같은 볼륨에 Y 이미지의 컨테이너가 떴고 떴으면 그 서버의 판이 Y
#   이미지의 부 판이다)를 보고 "[측정]"이나 "[측정 아님]"을 찍는다. 결과(같다, 다르다, 경고 줄)는 본 대로 찍을 뿐 기대와
#   맞추지 않는다. "[측정 아님]"이 하나라도 있거나 끝에 이 프로브의 자원이 남으면 종료 코드가 1, 이미지가 없으면 2 다.
#
# 다시 돌 때 필요한 것
#   Docker 데몬, Git Bash 나 리눅스의 bash. 이 PC에 이미 있어야 하는 이미지 셋: compose 가 고정한 digest 의
#   postgres 18, postgres:18.0, postgres:18.1. 없으면 받지 않고 멈춘다(모든 docker run 에 --pull never). 받는 명령은
#   README. 다른 이미지로 재려면 환경 변수 OBU_PIN_IMAGE, OBU_OLD_IMAGE, OBU_OLD2_IMAGE. 호스트 포트를 발행하지 않는다.
#   만드는 컨테이너, 볼륨, 네트워크의 이름은 모두 obu-probe-mn- 으로 시작하고, 시작할 때와 끝날 때 이 스크립트가 쓰는 그
#   이름들만 지운다. 한 번에 하나만 돌린다. SQL 과 로그는 mktemp -d 의 임시 폴더에 두었다가 지운다.
#
# 쓰는 법: bash .scratch/ops-backup-upgrade/probes/pg_minor_digest/probe.sh

export MSYS_NO_PATHCONV=1
set -u

HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../../../.." && pwd)"
COMPOSE="$REPO/deploy/standalone/compose.yaml"

P=obu-probe-mn
NET=$P-net
CA=$P-x
CB=$P-y
BRANCHES="m0 m1 m2 m3 m4"
ALL_CONTAINERS="$CA $CB $P-ctl"
ALL_VOLUMES=""
for b in $BRANCHES; do ALL_VOLUMES="$ALL_VOLUMES $P-$b"; done
ALL_NETWORKS="$NET"

PIN_IMAGE="${OBU_PIN_IMAGE:-$(sed -n 's/^[[:space:]]*image:[[:space:]]*\(postgres@sha256:[0-9a-f]*\).*/\1/p' "$COMPOSE" | head -n 1 | tr -d '\r')}"
OLD_IMAGE="${OBU_OLD_IMAGE:-postgres:18.0}"
OLD2_IMAGE="${OBU_OLD2_IMAGE:-postgres:18.1}"
PGDATA_DIR=/var/lib/postgresql/18/docker

EXPECT_NEXT='next|obu_events_id_seq|295
next|obu_items_id_seq|5001
next|obu_ticket_seq|1021
next|obu_untouched_seq|500'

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
randhex() { head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n'; }

remove_resources() {
  local x
  for x in $ALL_CONTAINERS; do docker rm -f -v "$x" >/dev/null 2>&1; done
  for x in $ALL_VOLUMES; do docker volume rm -f "$x" >/dev/null 2>&1; done
  for x in $ALL_NETWORKS; do docker network rm "$x" >/dev/null 2>&1; done
}
cleanup() {
  remove_resources
  if [ -n "$TMP" ] && [ -f "$TMP/.obu-probe-mn-tmp" ]; then rm -rf "$TMP"; fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM

# qf <컨테이너> <SQL 파일> <표준 오류 파일>: 값만 받는다(유닉스 소켓). 오류가 나도 다음 문장을 잇는다.
qf() {
  docker exec -i "$1" psql -U agent_os -d agent_os -X -At -q -f - <"$2" 2>"$3" | tr -d '\r'
}

# start_pg <컨테이너> <볼륨> <비밀번호> <이미지>: compose 의 postgres 서비스와 같은 설정. 포트는 발행하지 않는다.
start_pg() {
  POSTGRES_PASSWORD="$3" docker run -d --pull never --name "$1" --network "$NET" \
    --user 999:999 --init --read-only --cap-drop ALL --security-opt no-new-privileges:true \
    --tmpfs /var/run/postgresql \
    -e POSTGRES_USER=agent_os -e POSTGRES_DB=agent_os -e POSTGRES_PASSWORD \
    -v "$2":/var/lib/postgresql "$4" >/dev/null
}

# wait_ready <컨테이너>: compose 의 healthcheck 와 같은 물음. 0 준비, 1 시간 초과, 2 컨테이너가 죽음.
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

# hardened <컨테이너>: compose 와 같은 설정(사용자, 읽기 전용 루트, 권한 빼기)이 걸렸다는 표지.
hardened() {
  local insp
  insp="$(docker inspect --format 'user={{.Config.User}} read_only={{.HostConfig.ReadonlyRootfs}} cap_drop={{json .HostConfig.CapDrop}} security_opt={{json .HostConfig.SecurityOpt}} init={{.HostConfig.Init}}' "$1" | tr -d '\r')"
  [ "$insp" = 'user=999:999 read_only=true cap_drop=["ALL"] security_opt=["no-new-privileges:true"] init=true' ]
}

# minor_of <이미지>: 이미지의 PG_VERSION 환경 변수에서 부 판(18.0 등).
minor_of() {
  docker image inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$1" | tr -d '\r' \
    | sed -n 's/^PG_VERSION=\([0-9]*\.[0-9]*\)-.*/\1/p'
}

# warn_lines <로그 파일> <저장 파일>: WARNING·ERROR·FATAL·PANIC 줄만 모은다. 줄 수를 찍는다.
warn_lines() {
  grep -E '(WARNING|ERROR|FATAL|PANIC):' "$1" >"$2"
  grep -c . "$2"
}

write_sql() {
  cat >"$TMP/seed.sql" <<'SQL'
\set ON_ERROR_STOP on
create table obu_items (
  id bigint generated always as identity primary key,
  code text not null unique,
  name text not null,
  payload jsonb not null,
  blob bytea,
  at timestamptz,
  amount numeric(12, 2) check (amount >= 0)
);
insert into obu_items (code, name, payload, blob, at, amount)
select 'c' || g,
  '한글 이름 ' || g || ' 가나다',
  jsonb_build_object('n', g, 'tag', 'k' || (g % 7), 'arr', jsonb_build_array(g, g * 2)),
  case when g % 3 = 0 then null else decode(md5(g::text), 'hex') end,
  case when g = 1 then 'infinity'::timestamptz when g = 2 then '-infinity'::timestamptz
    else timestamptz '2026-01-01 00:00:00.123456+00' + g * interval '61.5 seconds' end,
  g * 1.25
from generate_series(1, 5000) g;
create index obu_items_name_idx on obu_items (name);
create index obu_items_tag_idx on obu_items ((payload ->> 'tag'));
create index obu_items_payload_gin on obu_items using gin (payload jsonb_path_ops);
create table obu_events (
  id bigserial primary key,
  item_id bigint not null references obu_items (id) on delete cascade,
  kind text not null,
  uid uuid not null,
  note text
);
insert into obu_events (item_id, kind, uid, note)
select (g % 5000) + 1, case when g % 2 = 0 then 'Open' else 'Close' end, md5('u' || g)::uuid,
  case when g % 4 = 0 then null else '메모 ' || g end
from generate_series(1, 294) g;
create unique index obu_events_uid_uq on obu_events (uid);
create index obu_events_kind_lower_idx on obu_events (lower(kind));
create unique index obu_events_open_uq on obu_events (item_id) where kind = 'Open';
delete from obu_events where id % 50 = 0;
update obu_items set amount = amount + 1 where id % 10 = 0;
create sequence obu_ticket_seq start 1000 increment 7;
select nextval('obu_ticket_seq') from generate_series(1, 3);
create sequence obu_untouched_seq start 500;
SQL
  cat >"$TMP/digest.sql" <<'SQL'
select 'items=' || count(*) || ':' || md5(string_agg(t::text, '|' order by id)) from obu_items t;
select 'events=' || count(*) || ':' || md5(string_agg(t::text, '|' order by id)) from obu_events t;
select 'seq|' || sequencename || '|' || coalesce(last_value::text, 'null') from pg_sequences
  where schemaname = 'public' order by sequencename collate "C";
select 'idx|' || c.relname || '|' || md5(pg_get_indexdef(i.indexrelid)) from pg_index i
  join pg_class c on c.oid = i.indexrelid
  where i.indrelid in ('obu_items'::regclass, 'obu_events'::regclass) order by c.relname collate "C";
SQL
  cat >"$TMP/facts.sql" <<'SQL'
select 'version|' || version();
select 'coll|' || coalesce(datcollversion, 'null') || '|' || coalesce(pg_database_collation_actual_version(oid), 'null')
  from pg_database where datname = current_database();
SQL
  cat >"$TMP/check.sql" <<'SQL'
create extension if not exists amcheck;
select 'btree|' || count(*) from (select bt_index_check(c.oid, true) from pg_index i
  join pg_class c on c.oid = i.indexrelid join pg_am a on a.oid = c.relam
  where a.amname = 'btree' and c.relnamespace = 'public'::regnamespace) s;
select 'gin|' || count(*) from (select gin_index_check(c.oid) from pg_index i
  join pg_class c on c.oid = i.indexrelid join pg_am a on a.oid = c.relam
  where a.amname = 'gin' and c.relnamespace = 'public'::regnamespace) s;
set enable_seqscan = off;
select 'look|' || id || '|' || code from obu_items where name = '한글 이름 777 가나다';
SQL
  cat >"$TMP/plan.sql" <<'SQL'
set enable_seqscan = off;
explain (costs off) select id from obu_items where name = '한글 이름 777 가나다';
SQL
  cat >"$TMP/next.sql" <<'SQL'
select 'next|' || s || '|' || nextval(s) from unnest(array['obu_events_id_seq', 'obu_items_id_seq',
  'obu_ticket_seq', 'obu_untouched_seq']) s order by s collate "C";
SQL
  cat >"$TMP/mutate.sql" <<'SQL'
update obu_items set name = name || ' 바뀜' where id = 4321;
SQL
}

# seed_ok <다이제스트>: 씨앗의 줄 수와 시퀀스 넷, 색인 아홉을 읽었다는 표지.
seed_ok() {
  printf '%s\n' "$1" | grep -q '^items=5000:[0-9a-f]\{32\}$' \
    && printf '%s\n' "$1" | grep -q '^events=289:[0-9a-f]\{32\}$' \
    && [ "$(printf '%s\n' "$1" | grep -c '^seq|')" = "4" ] \
    && [ "$(printf '%s\n' "$1" | grep -c '^idx|')" = "9" ] \
    && [ "$(printf '%s\n' "$1" | grep -vcE '^(items=|events=|seq\||idx\|)')" = "0" ]
}

# branch <이름> <X 이미지> <Y 이미지> <설명>
branch() {
  local id="$1" ix="$2" iy="$3" vol="$P-$1" pw mx my ready_x ready_y stop_rc x_ver y_ver digest_x digest_y
  local y_state y_img want_img nx ny wx wy psql_w next_y check_y plan_y mut_y
  mx="$(minor_of "$ix")"
  my="$(minor_of "$iy")"
  step "$id. $4 (X $mx, Y $my)"
  pw="$(randhex)"
  docker volume create "$vol" >/dev/null
  start_pg "$CA" "$vol" "$pw" "$ix"
  wait_ready "$CA"
  ready_x=$?
  out "X 준비: 종료 코드 $ready_x (0 준비됨, 1 시간 초과, 2 컨테이너가 죽음)"
  qf "$CA" "$TMP/seed.sql" "$TMP/$id.seed.err" >/dev/null
  out "씨앗(오류 줄 $(grep -c . "$TMP/$id.seed.err"))"
  show "$TMP/$id.seed.err" 5
  x_ver="$(qf "$CA" "$TMP/facts.sql" "$TMP/$id.fx.err")"
  digest_x="$(qf "$CA" "$TMP/digest.sql" "$TMP/$id.dx.err")"
  out "X 서버: $(printf '%s\n' "$x_ver" | tr '\n' ' ')"
  out "X 다이제스트: $(printf '%s\n' "$digest_x" | grep -E '^(items|events)=' | tr '\n' ' ')"
  local hard_x=1
  hardened "$CA" && hard_x=0
  docker stop -t 60 "$CA" >/dev/null 2>&1
  stop_rc="$(docker inspect --format '{{.State.ExitCode}}' "$CA" 2>/dev/null | tr -d '\r')"
  docker logs "$CA" >"$TMP/$id.x.log" 2>&1
  wx="$(warn_lines "$TMP/$id.x.log" "$TMP/$id.x.warn")"
  out "X 멈춤: 끝 코드 $stop_rc. X 서버 기록의 WARNING·ERROR·FATAL·PANIC 줄 $wx 개"
  show "$TMP/$id.x.warn" 6
  docker rm -f "$CA" >/dev/null 2>&1
  docker run --rm --pull never --name "$P-ctl" --user 999:999 -v "$vol":/var/lib/postgresql "$iy" \
    pg_controldata "$PGDATA_DIR" 2>&1 | tr -d '\r' \
    | grep -E '^(pg_control version number|Catalog version number|Database cluster state):' >"$TMP/$id.ctl"
  out "Y 이미지의 pg_controldata 가 본 볼륨: $(tr '\n' ';' <"$TMP/$id.ctl")"

  start_pg "$CB" "$vol" "$(randhex)" "$iy"
  wait_ready "$CB"
  ready_y=$?
  y_state="$(docker inspect --format '{{.State.Status}} exit={{.State.ExitCode}}' "$CB" 2>/dev/null | tr -d '\r')"
  y_img="$(docker inspect --format '{{.Image}}' "$CB" 2>/dev/null | tr -d '\r')"
  want_img="$(docker image inspect --format '{{.Id}}' "$iy" | tr -d '\r')"
  out "같은 볼륨에 Y 를 같은 설정으로 띄우기: 준비 종료 코드 $ready_y, 상태 $y_state"
  y_ver=""
  if [ $ready_y -eq 0 ]; then
    y_ver="$(qf "$CB" "$TMP/facts.sql" "$TMP/$id.fy.err")"
    digest_y="$(qf "$CB" "$TMP/digest.sql" "$TMP/$id.dy.err")"
    out "Y 서버: $(printf '%s\n' "$y_ver" | tr '\n' ' ')"
    if [ "$digest_y" = "$digest_x" ]; then
      out "표 둘의 줄 수와 내용, 시퀀스의 last_value, 색인 정의: X 에서 멈추기 전과 같다"
    else
      out "표 둘의 줄 수와 내용, 시퀀스의 last_value, 색인 정의: X 에서 멈추기 전과 다르다"
      diff <(printf '%s\n' "$digest_x") <(printf '%s\n' "$digest_y") | sed 's/^/    | /'
    fi
    next_y="$(qf "$CB" "$TMP/next.sql" "$TMP/$id.ny.err")"
    if [ "$next_y" = "$EXPECT_NEXT" ]; then
      out "시퀀스의 다음 값: 씨앗이 정한 값과 같다 ($(printf '%s\n' "$next_y" | cut -d'|' -f3 | tr '\n' ' '))"
    else
      out "시퀀스의 다음 값: 씨앗이 정한 값과 다르다 ($(printf '%s\n' "$next_y" | tr '\n' ' '))"
    fi
    check_y="$(qf "$CB" "$TMP/check.sql" "$TMP/$id.cy.err")"
    out "amcheck 와 색인 조회: $(printf '%s\n' "$check_y" | tr '\n' ' ')(오류 줄 $(grep -c . "$TMP/$id.cy.err"))"
    show "$TMP/$id.cy.err" 5
    plan_y="$(qf "$CB" "$TMP/plan.sql" "$TMP/$id.py.err")"
    out "그 조회의 계획: $(printf '%s\n' "$plan_y" | tr '\n' ' ')"
    qf "$CB" "$TMP/mutate.sql" "$TMP/$id.my.err" >/dev/null
    mut_y="$(qf "$CB" "$TMP/digest.sql" "$TMP/$id.dm.err")"
    out "민감도 대조(한 줄의 이름을 바꾼 뒤 다이제스트): $(if [ "$mut_y" != "$digest_y" ] && seed_ok "$mut_y"; then printf '달라졌다'; else printf '그대로이거나 읽지 못했다'; fi)"
  fi
  psql_w="$(cat "$TMP/$id".*y.err "$TMP/$id.dm.err" 2>/dev/null | grep -cE '(WARNING|ERROR|FATAL|PANIC):')"
  docker stop -t 60 "$CB" >/dev/null 2>&1
  docker logs "$CB" >"$TMP/$id.y.log" 2>&1
  logs_rc=$?
  ny="$(grep -c . "$TMP/$id.y.log")"
  wy="$(warn_lines "$TMP/$id.y.log" "$TMP/$id.y.warn")"
  out "Y 서버 기록(멈춘 뒤까지 $ny 줄)의 WARNING·ERROR·FATAL·PANIC 줄 $wy 개, psql 이 받은 그런 줄 $psql_w 개"
  show "$TMP/$id.y.warn" 10
  if [ $ready_y -ne 0 ]; then
    out "Y 서버 기록의 끝 스무 줄:"
    tail -n 20 "$TMP/$id.y.log" | sed 's/^/    | /'
  fi
  docker rm -f "$CB" >/dev/null 2>&1
  docker volume rm -f "$vol" >/dev/null 2>&1

  if [ $ready_x -eq 0 ] && [ $hard_x -eq 0 ] && printf '%s\n' "$x_ver" | grep -q "^version|PostgreSQL $mx " \
    && seed_ok "$digest_x" && [ "$stop_rc" = "0" ] && [ "$logs_rc" -eq 0 ] && [ -n "$y_img" ] && [ "$y_img" = "$want_img" ] \
    && { { [ $ready_y -eq 0 ] && printf '%s\n' "$y_ver" | grep -q "^version|PostgreSQL $my "; } \
      || { [ $ready_y -ne 0 ] && [ "$ny" -gt 0 ]; }; }; then
    if [ $ready_y -eq 0 ]; then
      measured "$id: $mx 이 만든 볼륨에 $my 가 떴다. 다이제스트 $(if [ "$digest_y" = "$digest_x" ]; then printf 같다; else printf 다르다; fi), 다음 값 $(if [ "$next_y" = "$EXPECT_NEXT" ]; then printf 같다; else printf 다르다; fi), amcheck $(printf '%s\n' "$check_y" | grep -E '^(btree|gin)\|' | tr '\n' ' ')/ 오류 줄 $(grep -c . "$TMP/$id.cy.err"), Y 기록의 경고류 $wy 줄(X 기록 $wx 줄), psql 경고류 $psql_w 줄"
    else
      measured "$id: $mx 이 만든 볼륨에 $my 가 뜨지 못했다(상태 $y_state)"
    fi
  else
    unmeasured "$id: X 의 판·설정·씨앗·깨끗한 멈춤, Y 서버 기록을 읽은 것(docker logs 종료 코드 $logs_rc), 또는 Y 컨테이너가 Y 이미지로 떴다는 표지 가운데 빠진 것이 있다"
  fi
}

# ---------------------------------------------------------------------------------------------
remove_resources
TMP="$(mktemp -d)" || exit 2
touch "$TMP/.obu-probe-mn-tmp" || exit 2
write_sql

step "판 기록"
for img in "$PIN_IMAGE" "$OLD_IMAGE" "$OLD2_IMAGE"; do
  if ! docker image inspect "$img" >/dev/null 2>&1; then
    out "이미지가 없다: $img (받지 않는다. README 의 docker pull 로 먼저 받는다)"
    exit 2
  fi
  out "$img: ID $(docker image inspect --format '{{.Id}}' "$img" | tr -d '\r'), RepoDigests $(docker image inspect --format '{{json .RepoDigests}}' "$img" | tr -d '\r'), 만든 때 $(docker image inspect --format '{{.Created}}' "$img" | tr -d '\r'), PG_VERSION 의 부 판 $(minor_of "$img")"
done
out "Docker 서버: $(docker version --format '{{.Server.Version}}' 2>&1 | tr -d '\r')"
docker network create "$NET" >/dev/null

branch m0 "$OLD_IMAGE" "$OLD_IMAGE" "양성 대조: 옛 부 판끼리 다시 띄우기"
branch m1 "$PIN_IMAGE" "$PIN_IMAGE" "양성 대조: 고정 digest 끼리 다시 띄우기"
branch m2 "$OLD_IMAGE" "$PIN_IMAGE" "옛 부 판 볼륨에 고정 digest"
branch m3 "$OLD2_IMAGE" "$PIN_IMAGE" "둘째 옛 부 판 볼륨에 고정 digest"
branch m4 "$PIN_IMAGE" "$OLD_IMAGE" "반대 방향: 고정 digest 볼륨에 옛 부 판"

# ---------------------------------------------------------------------------------------------
step "끝. 정리와 남은 자원"
cleanup
LEFT_RC=0
LEFT_C="$(docker ps -a --filter "name=$P-" --format '{{.Names}}')" || LEFT_RC=1
LEFT_V="$(docker volume ls --filter "name=$P-" --format '{{.Name}}')" || LEFT_RC=1
LEFT_N="$(docker network ls --filter "name=$P-" --format '{{.Name}}')" || LEFT_RC=1
LEFT_C="$(printf '%s' "$LEFT_C" | tr -d '\r' | tr '\n' ' ')"
LEFT_V="$(printf '%s' "$LEFT_V" | tr -d '\r' | tr '\n' ' ')"
LEFT_N="$(printf '%s' "$LEFT_N" | tr -d '\r' | tr '\n' ' ')"
out "남은 컨테이너: [$LEFT_C]"
out "남은 볼륨: [$LEFT_V]"
out "남은 네트워크: [$LEFT_N]"
out "남은 자원을 묻는 docker 조회 셋: $(if [ $LEFT_RC -eq 0 ]; then printf '모두 0 으로 끝났다'; else printf '실패한 것이 있다'; fi)"
out "측정인 갈래 $MEASURED 개, 측정이 아닌 갈래 $UNMEASURED 개, 걸린 시간 ${SECONDS}초"
if [ $UNMEASURED -ne 0 ] || [ $LEFT_RC -ne 0 ] || [ -n "$LEFT_C$LEFT_V$LEFT_N" ]; then
  exit 1
fi
exit 0
