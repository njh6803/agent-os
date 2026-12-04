# ops-backup-upgrade pg_minor_digest 프로브

## 무엇을 왜 재나

단독 배포는 공식 PostgreSQL 이미지 `postgres:18`을 digest로 고정한다(`deploy/standalone/compose.yaml`의 `postgres`와 `widget-admin-postgres` 서비스, `compose.test.yaml`). ADR 0068의 결정 "PostgreSQL의 주 판"은 같은 18 안에서 digest만 바꾸는 올림이 데이터베이스 볼륨을 그대로 쓴다고 적었지만, 그것은 PostgreSQL 문서의 문장과 어림이었고 실제로 띄워 보지 않았다. 이 프로브는 더 옛 부 판의 이미지가 만든 데이터베이스 볼륨에 지금 고정한 digest의 이미지를 그대로 붙여 띄우면 데이터가 그대로 읽히는지 본다. 여기서는 결정하지 않고 본 것만 적는다.

갈래 다섯이 모두 같은 일을 한다. 이미지 X로 새 볼륨에 서버를 띄워 표와 줄, 시퀀스, 색인을 만들고 멈춘 뒤, 같은 볼륨에 이미지 Y를 같은 설정으로 띄운다.

| 갈래 | X | Y | 뜻 |
|---|---|---|---|
| m0 | `postgres:18.0` | `postgres:18.0` | 양성 대조. 같은 판끼리 다시 띄울 때 나오는 것(견주기가 "같다"를 내는지, 서버 기록에 무엇이 늘 찍히는지) |
| m1 | 고정 digest(18.7) | 고정 digest | 양성 대조. 위와 같다 |
| m2 | `postgres:18.0` | 고정 digest | 옛 부 판의 볼륨을 지금 고정한 이미지로 올리기 |
| m3 | `postgres:18.1` | 고정 digest | 둘째 옛 부 판 |
| m4 | 고정 digest | `postgres:18.0` | 반대 방향(부 판 내리기) |

두 컨테이너 모두 compose의 `postgres` 서비스와 같은 설정이다. 사용자 `999:999`, `init`, 읽기 전용 루트, 권한 모두 빼기, `no-new-privileges`, `/var/run/postgresql`의 tmpfs, `POSTGRES_USER`와 `POSTGRES_DB`가 `agent_os`, 볼륨은 `/var/lib/postgresql`에 붙인다. 호스트 포트는 발행하지 않는다. Y의 비밀번호는 X와 다른 임의의 값이다(compose 파일의 주석이 "비밀번호는 데이터 폴더를 처음 만들 때만 쓰인다"고 적는다. 읽었다. 이 프로브는 Y에 유닉스 소켓으로만 붙어 비밀번호를 쓰지 않는다).

씨앗은 이 프로브가 지은 표 둘과 시퀀스 넷, 색인 아홉이다. 실제 마이그레이션의 표가 아니다.

- `obu_items`: 자동 번호 기본 키(`GENERATED ALWAYS AS IDENTITY`), UNIQUE `code`, 한글 `name`, `jsonb`, 셋 중 하나가 NULL인 `bytea`, `timestamptz`(마이크로초, `infinity`, `-infinity`), CHECK가 붙은 `numeric`. 5000줄, 그 가운데 500줄을 고쳤다(죽은 줄이 남는다). 색인은 기본 키, `code`, 한글 `name`(정렬 규칙 `en_US.utf8`을 타는 글 색인), 식 `(payload ->> 'tag')`, `jsonb_path_ops` GIN.
- `obu_events`: `bigserial` 기본 키, 지우면 따라 지워지는 외래 키, `uuid`, 절반이 `Open`인 `kind`, 넷 중 하나가 NULL인 한글 `note`. 294줄을 넣고 다섯 줄을 지웠다(289줄). 색인은 기본 키, `uuid` 유일 색인, 식 `lower(kind)`, 조건이 붙은 유일 색인(`WHERE kind = 'Open'`).
- 표에 딸리지 않은 시퀀스 둘: `obu_ticket_seq`(1000부터 7씩, 세 번 불렀다), `obu_untouched_seq`(500부터, 부르지 않았다).

파일은 `probe.sh` 하나다. Y로 띄운 뒤 보는 것은 아래와 같다.

- 뜨는지(compose의 healthcheck와 같은 `pg_isready -h 127.0.0.1`).
- 다이제스트. 표 둘의 줄 수와 내용(기본 키 차례로 줄마다 글로 바꾼 것을 이은 md5), 시퀀스 넷의 `last_value`, 색인 아홉의 정의(md5). X에서 멈추기 전에 뜬 것과 글자 그대로 견준다.
- 시퀀스 넷의 다음 값(`nextval`). 씨앗이 정한 값(295, 5001, 1021, 500)과 견준다.
- `amcheck`의 `bt_index_check(색인, heapallindexed => true)`(B-tree 여덟)와 `gin_index_check`(GIN 하나). 색인이 표와 맞고 지금 서버의 정렬 규칙으로 차례가 맞는지 본다.
- `enable_seqscan = off`로 한글 이름 색인을 타는 조회 하나와 그 계획.
- 데이터베이스의 정렬 규칙 판(`datcollversion`과 `pg_database_collation_actual_version`). glibc가 바뀌면 둘이 갈린다.
- 서버 기록(`docker logs`, Y를 멈춘 뒤까지)과 psql이 받은 표준 오류의 `WARNING`·`ERROR`·`FATAL`·`PANIC` 줄.
- 민감도 대조. 끝에 한 줄의 이름을 바꾸고 다이제스트를 다시 떠, 견주기가 차이를 잡는지 본다.

갈래마다 재려는 상황이 실제로 났다는 표지를 보고 `[측정]`이나 `[측정 아님]`을 찍는다. 표지는 X가 준비됐고 X 서버의 `version()`이 X 이미지의 부 판(이미지의 `PG_VERSION` 환경 변수)이다, X 컨테이너에 compose와 같은 설정이 걸렸다(`docker inspect`), 씨앗의 줄 수(5000, 289)와 시퀀스 넷, 색인 아홉을 오류 줄 없이 읽었다, X가 끝 코드 0으로 멈췄다, 같은 볼륨에 띄운 Y 컨테이너의 이미지가 Y 이미지다, 그리고 Y가 떴으면 Y 서버의 `version()`이 Y의 부 판이고 뜨지 못했으면 기록이 비지 않았다는 것이다. 결과(같다, 다르다, 경고 줄)는 본 대로 찍을 뿐 기대와 맞추지 않는다. `[측정 아님]`이 하나라도 있거나 끝에 이 프로브의 자원이 남으면 종료 코드 1, 이미지가 없으면 2다.

## 다시 돌리는 법

저장소 루트에서 친다.

```bash
bash .scratch/ops-backup-upgrade/probes/pg_minor_digest/probe.sh
```

이미지 셋이 이 PC에 있어야 하고, 없으면 받지 않고 종료 코드 2로 멈춘다(모든 `docker run`에 `--pull never`). 고정 digest는 compose 파일의 첫 `image: postgres@sha256:` 줄에서 읽는다(이 PC에 이미 있었다). 옛 부 판 둘은 2026-12-04에 아래 명령으로 받았다. 태그는 다시 지어질 수 있어 받는 digest가 아래 "판"과 다를 수 있다. 같은 것으로 재려면 digest로 받는다. 다른 이미지로 재려면 환경 변수 `OBU_PIN_IMAGE`, `OBU_OLD_IMAGE`, `OBU_OLD2_IMAGE`.

```bash
docker pull postgres:18.0
docker pull postgres:18.1
```

도는 Docker 데몬과 bash(Git Bash나 리눅스)가 있으면 된다. 만드는 컨테이너, 볼륨, 네트워크의 이름은 모두 `obu-probe-mn-`으로 시작하고, 시작할 때와 끝날 때 그 이름들만 지운다. 한 번에 하나만 돌린다. SQL과 로그는 `mktemp -d`의 임시 폴더에 두었다가 지운다. 비밀번호는 돌 때마다 새로 만든 임의의 값이고 환경 변수로만 넘긴다. 한 바퀴 200초 안팎이다(아래 실행 기록).

## 판

스크립트의 "판 기록" 단계와 각 갈래의 `select version()`이 찍었다. 2026-12-04, Windows 10의 Docker Desktop, 엔진 29.9.2.

| 이미지 | 이미지 ID | RepoDigests | 만든 때 | `select version()` |
|---|---|---|---|---|
| 고정 digest `postgres@sha256:b9f6b8ff03b62f3cfd9d9ba3fe56226a9991c79d3fb46fd46536263bf02be553` | `sha256:3cccc725163a95947178f4da5e9bf16add75cb286170ac5a2cd2f6513534955d` | 같은 digest | 2026-11-12 | PostgreSQL 18.7 (Debian 18.7-1.pgdg13+2) on x86_64-pc-linux-gnu, compiled by gcc (Debian 14.2.0-19) 14.2.0, 64-bit |
| `postgres:18.0` | `sha256:6cb75ec20a1d7a81c2c92b9a0ab681ffa4d540a5ec404a977def81ffd0138eca` | `postgres@sha256:41fc5342eefba6cc2ccda736aaf034bbbb7c3df0fdb81516eba1ba33f360162c` | 2025-11-04 | PostgreSQL 18.0 (Debian 18.0-1.pgdg13+3) on x86_64-pc-linux-gnu, compiled by gcc (Debian 14.2.0-19) 14.2.0, 64-bit |
| `postgres:18.1` | `sha256:ae1a6a12d1a7a082e4140f9e567a9765229b88bf686b974781233f03076edf89` | `postgres@sha256:1090bc3a8ccfb0b55f78a494d76f8d603434f7e4553543d6e807bc7bd6bbd17f` | 2026-02-03 | PostgreSQL 18.1 (Debian 18.1-1.pgdg13+2) on x86_64-pc-linux-gnu, compiled by gcc (Debian 14.2.0-19) 14.2.0, 64-bit |

세 이미지 모두 데이터 폴더가 `/var/lib/postgresql/18/docker`(`PGDATA`), `LANG=en_US.utf8`이다(`docker image inspect`의 환경 변수를 손으로 봤다). 세 서버 모두 정렬 규칙 판이 `2.41`(glibc 2.41)이었고, Y 이미지의 `pg_controldata`가 읽은 볼륨은 모든 갈래에서 `pg_control version number` 1800, `Catalog version number` 202506291, `Database cluster state: shut down`이었다(스크립트).

## 결과

근거는 모두 스크립트(`probes/pg_minor_digest/probe.sh`)이고 괄호는 그 갈래다. 값은 아래 실행 기록의 두 바퀴가 같았다(시각과 걸린 초, 경고 줄의 수 말고. 경고 줄은 아래).

### 먼저 볼 것

- 18.0과 18.1이 만든 볼륨에 지금 고정한 18.7을 그대로 붙여 띄우자 떴고, 표 둘의 줄 수와 내용, 시퀀스 넷의 `last_value`와 다음 값, 색인 아홉의 정의가 멈추기 전과 같았으며, `amcheck`가 색인 아홉 모두에서 오류 없이 끝났다(m2, m3).
- 반대 방향(18.7이 만든 볼륨에 18.0)도 똑같이 떴고 같았다(m4).
- 서버 기록에서 같은 판끼리의 양성 대조에 없던 줄은 없었다. 찍힌 것은 `FATAL:  the database system is starting up` 하나뿐이고 같은 판끼리 다시 띄운 m0에도 찍혔다. 경고(`WARNING`)는 어느 갈래에도 없었다.

### 갈래마다

| 갈래 | Y가 떴나 | 다이제스트 | 다음 값(295, 5001, 1021, 500) | amcheck | 한글 이름 색인 조회 | 정렬 규칙 판 | 경고류 줄 |
|---|---|---|---|---|---|---|---|
| m0 18.0 → 18.0 | 떴다 | 같다 | 같다 | B-tree 8, GIN 1, 오류 0 | `look\|777\|c777`, `Bitmap Index Scan on obu_items_name_idx` | 2.41 / 2.41 | Y 기록 1(아래), psql 0 |
| m1 18.7 → 18.7 | 떴다 | 같다 | 같다 | 같다 | 같다 | 같다 | Y 기록 0(둘째 바퀴 1), psql 0 |
| m2 18.0 → 18.7 | 떴다 | 같다 | 같다 | 같다 | 같다 | 같다 | Y 기록 1(아래), psql 0 |
| m3 18.1 → 18.7 | 떴다 | 같다 | 같다 | 같다 | 같다 | 같다 | Y 기록 1(아래), psql 0. 첫째 바퀴는 X 기록에도 1 |
| m4 18.7 → 18.0 | 떴다 | 같다 | 같다 | 같다 | 같다 | 같다 | Y 기록 1(아래), psql 0 |

다섯 갈래 모두 X의 다이제스트가 `items=5000:cd62348e91f140b32430a6f065757e99`, `events=289:f43ba45a6880ed4bee59102f8c4cf012`로 같았다. 같은 씨앗이 세 판에서 같은 내용을 냈다는 뜻이다. 민감도 대조(한 줄의 이름을 바꾼 뒤 다이제스트)는 다섯 갈래 모두 "달라졌다"였다.

경고류 줄은 모두 `FATAL:  the database system is starting up` 한 가지였다. 서버가 뜨는 중에 준비를 묻는 `pg_isready`가 붙어 받은 거절로 읽는다(어림. 그 연결이 `pg_isready`의 것인지 가르는 표지는 보지 않았다). 같은 판끼리의 m0에는 두 바퀴 모두, m1에는 둘째 바퀴에 찍혔고, X 기록(새 볼륨에 처음 띄운 서버)에도 찍힌 회차가 있어, 판이 바뀐 것과 무관하게 뜨는 시간과 묻는 때가 맞물린 회차에 찍힌다고 본다. 바퀴마다의 수는 실행 기록에 적는다.

## 해석의 갈래와 양성 대조

- "데이터가 그대로 읽힌 것은 Y가 실제로 다른 부 판이었는데도 그렇다"와 "Y가 X와 같은 판으로 떴다(이미지를 잘못 붙였다)"를 Y 서버의 `version()`(18.7 또는 18.0)과 Y 컨테이너의 이미지 ID로 가른다.
- "같다"가 견주기의 둔감함 때문일 수 있다는 해석은 민감도 대조(한 줄을 바꾸면 "달라졌다")와 다이제스트가 씨앗의 줄 수와 시퀀스·색인 수를 오류 없이 읽었다는 표지로 버린다.
- "부 판을 바꾼 뒤 찍힌 줄"과 "늘 찍히는 줄"을 같은 판끼리 다시 띄운 m0·m1이 가른다. m2~m4에만 찍힌 줄은 없었다.
- 색인이 겉보기만 같고 속이 어긋났을 수 있다는 해석은 `amcheck`(표의 모든 줄이 색인에 있는지까지 보는 `heapallindexed`)와 색인을 타는 조회로 본다.

## 재지 않은 것과 어림

- 부 판은 18.0, 18.1에서 18.7로, 18.7에서 18.0으로다. 18.2~18.6과 18.8 이후는 보지 않았다. 셋 모두 Debian trixie에 glibc 2.41이라 정렬 규칙 판이 같았다. 앞으로 고정할 digest가 Debian의 다른 판(glibc가 다른 것)으로 지어지면 글 색인의 차례가 달라질 수 있고(PostgreSQL이 정렬 규칙 판이 다르다는 `WARNING`을 낸다고 알고 있다, 어림), 이 프로브는 그 경우를 보지 않았다.
- 부 판의 릴리스 노트가 "올린 뒤 이 색인을 다시 지어라"라고 적는 경우가 있다고 알고 있지만(어림), 18.1~18.7의 릴리스 노트는 읽지 않았다. 이 프로브의 씨앗에서는 `amcheck`가 문제를 찾지 않았을 뿐이다.
- 깨끗하게 멈춘(`docker stop`, 끝 코드 0) 볼륨만 봤다. X가 `docker kill`처럼 깨끗하지 않게 끝난 볼륨(WAL을 되돌려 읽어야 하는 것)에 다른 부 판을 붙이는 길은 보지 않았다.
- 표는 이 프로브가 지은 둘이다. agent-os와 위젯 쪽의 실제 마이그레이션 표, 확장(extension), 큰 객체는 보지 않았다. `amcheck` 확장을 Y에서 만들었으므로, 그 뒤 X로 되돌리는 길은 보지 않았다.
- 크기는 5000줄 남짓이다. 큰 데이터베이스에서 뜨는 데 걸리는 시간은 보지 않았다.
- 모두 윈도의 Docker Desktop 한 곳이다. 리눅스 서버의 Docker Engine에서도 같다고 보지만 재지 않았다.
- compose로 띄운 것이 아니라 compose의 설정을 옮긴 `docker run`이다. healthcheck의 간격과 `restart`는 옮기지 않았다.

## 실행 기록

모두 2026-12-04, 같은 PC.

| 실행 | 결과 | 비고 |
|---|---|---|
| 첫째 | 측정 5, 측정 아님 0, 종료 코드 0, 204초. 남은 컨테이너·볼륨·네트워크 0 | 첫 판. 지금의 `probe.sh`다. `FATAL:  the database system is starting up`이 Y 기록에 m0·m2·m3·m4에서 하나씩, X 기록에 m3에서 하나 |
| 둘째 | 측정 5, 측정 아님 0, 종료 코드 0, 295초. 남은 컨테이너·볼륨·네트워크 0 | 같은 판. `FATAL:  the database system is starting up`이 Y 기록에 다섯 갈래 모두 하나씩, X 기록에 m2에서 하나. 그 줄과 경고류 수의 줄, 걸린 초를 뺀 출력을 첫째와 `diff`로 견주어 다른 줄이 없었다(손으로 봤다) |

PR 685의 CodeRabbit 첫 회차(2026-12-04) 뒤 `probe.sh`의 측정 조건에 `docker logs`의 종료 코드 0을 더했다. 고친 판은 다시 돌리지 않았다(`bash -n`만 지났다). 같은 회차가 짚은 민감도 대조(293~295행, 이름 UPDATE의 성공과 시퀀스 상태를 비교에서 빼기)는 다시 돌려야 결과를 적을 수 있어 고치지 않았다.
