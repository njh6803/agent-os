# ops-backup-upgrade pg_tools_and_major 프로브

## 무엇을 왜 재나

단독 배포(`deploy/standalone/compose.yaml`)의 백업, 복원, 판 올림을 설계하며 깔고 가려는 사실 넷을 Docker로 본다. 여기서는 결정하지 않고 본 것만 적는다.

- A. 주 판 올림. compose가 고정한 PostgreSQL 18에서 `pg_dump -Fc`로 뜬 덤프를 `postgres:19` 컨테이너의 `pg_restore`가 복원하는가. 반대 방향 둘도 본다. 19의 `pg_dump`가 18 서버를 뜨는가, 18의 `pg_dump`가 19 서버에 무엇을 내는가.
- B. 덤프 도구를 서버 이미지에 넣기. serve 이미지의 바탕(`deploy/images/serve.Dockerfile`의 `PYTHON_IMAGE`) 위에 PostgreSQL 18의 `pg_dump`와 `pg_restore`를 넣는 방법 둘을 짓고, serve가 도는 조건(읽기 전용 루트, uid 10001, 권한 모두 빼기)에서 덤프와 복원이 되는지 본다.
  - (가) PostgreSQL 공식 apt 저장소를 더해 `postgresql-client-18`을 설치한다.
  - (나) `postgres:18` 이미지에서 바이너리 둘과 바탕에 없는 공유 라이브러리를 `COPY --from`으로 옮긴다.
- C. 복원 전에 비우기. 판을 되돌리려고 옛 백업을 복원할 때 데이터베이스에는 더 새 판이 만든 표가 있다. 그런 "덤프에 없는 표"가 있는 데이터베이스에 `pg_restore --clean --if-exists --single-transaction`을 돌리면 그 표가 남는가. `DROP SCHEMA public CASCADE; CREATE SCHEMA public;` 뒤에 복원하면 덤프와 같아지는가, 그 뒤 스키마의 주인과 권한은 어떤가. compose의 `POSTGRES_USER`가 만드는 계정의 권한도 본다.
- D. 새 볼륨의 소유. 이미지에 `/data/backups`를 uid 10001 소유로 만들어 두면 새 이름 있는 볼륨이 처음 붙을 때 10001 소유가 되어 쓸 수 있는가(`/data/traces`가 이 방식이다). 다른 볼륨은 이미 있고 이 볼륨만 새로 생기는 올림도 같은가. 대조군은 셋이다(폴더가 없는 이미지, 폴더가 root 소유인 이미지, root가 먼저 파일을 쓴 볼륨).
- 덤 둘. C3은 스키마를 지우고 다시 만든 뒤 주인·권한·설명을 처음 값으로 되돌리는 세 문장이다. E는 18이 쓰던 볼륨에 19 이미지를 그대로 붙이면 무엇이 뜨는지다.

파일은 `probe.sh` 하나다. 단계마다 재려는 상황이 실제로 났다는 표지(서버와 도구의 판, 읽기 전용 루트와 권한 빼기가 걸려 있었다, 같은 길에서 틀린 비밀번호가 거절됐다, 복원 전의 표가 덤프와 달랐다, 덤프에 없는 표가 있었다, 표의 모양을 오류 없이 읽었다 등)를 보고 `[측정]`이나 `[측정 아님]`을 찍는다. 결과(종료 코드, 오류 줄, 소유, 크기)는 본 대로 찍을 뿐 기대와 맞추지 않는다. 그래서 도구가 실패로 끝난 회차도 측정이다. 다만 0이 아닌 종료 코드만으로는 세지 않고, 그 도구가 스스로 찍은 진단 줄(`pg_dump: `, `pg_restore: `로 시작하는 줄)이 있을 때만 센다. `docker`가 명령을 띄우지 못한 실패는 그 줄을 남기지 않는다(아래 "결과를 본 뒤 바꾼 것"). 공유 라이브러리를 읽지 못해 도구가 시작하지 못했을 때 동적 링커가 찍는 줄(`pg_dump: error while loading shared libraries: …`)은 머리가 같아도 세지 않는다(그 절의 마지막 항목). `[측정 아님]`이 하나라도 있거나, 끝에 이 프로브의 자원이 남거나, 남은 자원을 묻는 `docker` 조회가 실패하면 종료 코드가 1이다.

## 다시 돌리는 법

저장소 루트에서 친다. 모든 단계가 측정으로 끝난 여섯 번은 133~324초가 걸렸다(스크립트가 끝에 찍는 걸린 시간. 일곱째가 324초였고 여덟째는 148초였다. 일곱째를 돌리기 전에 친 `docker ps`에 이 프로브의 것이 아닌 컨테이너 여럿이 떠 있었고, 여덟째를 돌리기 몇 분 전의 `docker ps`에도 그런 컨테이너 둘이 떠 있었다(손으로 봤다). 일곱째가 느렸던 까닭은 가르지 않았다).

```bash
bash .scratch/ops-backup-upgrade/probes/pg_tools_and_major/probe.sh
```

아래 실행 기록의 여섯째부터 여덟째까지가 이 상대 경로 꼴이고(여섯째와 일곱째는 `TMPDIR`만 세션 임시 폴더로 주었고, 여덟째는 따로 주지 않아 셸의 값인 사용자 임시 폴더였다) 앞의 다섯은 절대 경로로 불렀다. 스크립트는 자기 자리에서 저장소 루트를 찾는다.

먼저 있어야 하는 이미지는 셋이고, 없으면 받지 않고 종료 코드 2로 멈춘다(모든 `docker run`에 `--pull never`). `postgres:19`는 2026-12-01에 아래 명령으로 받았다. 나머지 둘(compose가 고정한 digest의 PostgreSQL 18, `serve.Dockerfile`의 `PYTHON_IMAGE`)은 이 PC에 이미 있어 받는 명령을 쳐 보지 않았다.

```bash
docker pull postgres:19
```

필요한 것과 지키는 것:

- Docker 데몬(BuildKit), Docker Compose, bash(Git Bash나 리눅스). 스크립트 머리의 `MSYS_NO_PATHCONV=1`이 Git Bash가 `/data/backups` 같은 인자를 윈도 경로로 바꾸는 것을 막는다. Dockerfile과 compose 파일은 표준 입력으로 넘겨 호스트 경로를 docker에 주지 않는다.
- 이미지 이름은 저장소의 파일에서 읽는다. PostgreSQL 18은 compose 파일이 고정한 digest, 바탕은 `serve.Dockerfile`의 `ARG PYTHON_IMAGE=` 값이다. 다른 이미지로 보려면 환경 변수 `OBU_PG18_IMAGE`, `OBU_PG19_IMAGE`, `OBU_BASE_IMAGE`.
- B의 (가)는 짓는 동안 `www.postgresql.org`(저장소 키), `apt.postgresql.org`, `deb.debian.org`에 닿는 네트워크가 필요하다. 닿지 못하면 그 단계들이 `[측정 아님]`이 되고 종료 코드가 1이다(셋째 실행이 그랬다).
- 호스트 포트를 발행하지 않는다. 만드는 컨테이너, 볼륨, 네트워크, 지은 이미지의 이름은 모두 `obu-probe-pm-`으로 시작하고, 시작할 때와 끝날 때 이 스크립트가 쓰는 그 이름들만 지운다. 그래서 이 프로브를 같은 Docker에서 둘 한꺼번에 돌리면 서로의 자원을 지운다. 옆 폴더의 `backup_roundtrip` 프로브와는 이름이 겹치지 않지만(`obu-probe-pg1` 등), 그 프로브는 끝에 `obu-probe-`로 시작하는 자원을 모두 남은 것으로 세므로(`backup_roundtrip/probe.sh`의 "끝. 정리와 남은 자원" 단계가 `--filter name=obu-probe-`로 묻는 조회 셋을 읽었다) 둘을 함께 돌리지 않는다. 함께 돌려 보지는 않았다.
- BuildKit의 빌드 캐시와 받아 둔 `postgres:19` 이미지는 지우지 않는다.
- 덤프와 로그는 `mktemp -d`로 만든 임시 폴더에 두었다가 지운다. 비밀번호 넷은 돌 때마다 새로 만든 임의의 값이고, 환경 변수로만 넘기며 출력에 찍지 않는다. 저장소의 `.env`는 읽지 않는다(compose는 임시 폴더에서 띄운다).

## 판

스크립트(`probes/pg_tools_and_major/probe.sh`의 "판 기록" 단계)로 쟀다. 2026-12-01, 윈도의 Docker Desktop.

| 무엇 | 값 |
|---|---|
| Docker 서버 | 29.9.2 |
| Docker Compose | v5.6.1 |
| buildx | v0.38.1 |
| PostgreSQL 18 이미지 | `postgres@sha256:b9f6b8ff03b62f3cfd9d9ba3fe56226a9991c79d3fb46fd46536263bf02be553`(compose 파일이 고정한 값 하나와 같다). 이미지 ID `sha256:3cccc725163a95947178f4da5e9bf16add75cb286170ac5a2cd2f6513534955d`. 안의 `pg_dump`와 `pg_restore`는 18.7 (Debian 18.7-1.pgdg13+2), 서버 판 번호 180007, Debian trixie |
| PostgreSQL 19 이미지 | `postgres:19`. 이미지 ID `sha256:d4bc84774caeb69f85d1453368c340824392d6ca9bca20ba8594b7f47ffa39e2`, RepoDigests `postgres@sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e`. 안의 `pg_dump`와 `pg_restore`는 19.0 (Debian 19.0-2.pgdg13+1), 서버 판 번호 190000, Debian trixie |
| 바탕 이미지 | `python@sha256:5e2bdb1b0d542d5039cffb8181c65930093949194a65c365dfb1b0fe13a4fa5b`(`serve.Dockerfile`의 `PYTHON_IMAGE`와 같다). 이미지 ID `sha256:78976a69c067520ef8be34cde307ef9f6fea6dcefa50edb57039773d241ca0db`. Debian trixie, Python 3.12.16 |
| (가)가 받은 PostgreSQL 패키지 | `postgresql-client-18` 18.7-1.pgdg13+5, `postgresql-client-common` 297.pgdg13+1, `libpq5` 19.0-2.pgdg13+1 |

## 결과

근거 칸의 "스크립트"는 모두 `probes/pg_tools_and_major/probe.sh`이고 괄호는 그 단계다. 값은 2026-12-01의 넷째 실행에서 옮겼다. 다섯째와 여섯째 실행은 넷째와 걸린 초, 덤프를 뜬 시각, 컨테이너 IP 말고는 출력 556줄이 모두 같았다. 측정으로 세는 조건을 좁힌 판의 일곱째 실행은 앞 실행의 출력과 줄마다 견주지 않았고, 그 출력에서 아래 값을 찾아 표와 대 봤다(손으로 봤다). 표 넷의 줄 수와 md5(원본, 19에 복원한 것, A3의 둘, B의 두 방법, 기준 데이터베이스), A1과 A3의 덤프 바이트 수, A4의 종료 코드와 문구 두 줄, 두 방법이 키운 이미지 크기, C1의 세 갈래와 C2의 종료 코드·오류 줄·줄 수·남은 표, C2의 `pg_dump -s` 줄 수(184 대 171, 다른 줄 23)와 C3의 0줄, D1~D5의 소유와 쓰기 결과, E의 끝 코드와 로그의 `Error: in 18+` 줄이다. 모두 표와 같았다. 다른 것은 빌드에 걸린 초((가) 48초, (나) 4초)뿐이었다. 패키지와 라이브러리의 목록, 컨테이너 안의 표지 줄처럼 여기 적지 않은 값은 일곱째 실행에서 대 보지 않았다. 지금 판의 여덟째 실행은 일곱째의 출력과 `diff`로 견주었다(손으로 봤다). 556줄 가운데 다른 줄은 여덟이다. 덤프를 뜬 시각(한 줄), 빌드에 걸린 초(세 줄. B0의 견줄 이미지 1초, (가) 15초, (나) 1초), 컨테이너의 IP(두 줄), 걸린 시간(한 줄), 그리고 여덟째의 판이 고친 E의 로그 머리 줄(`docker logs 종료 코드 0`이 더해졌다) 하나다.

### 먼저 볼 것

설계가 깔고 가려던 것과 다르게 나왔거나 설계가 따로 다뤄야 하는 것만 추린다. 자세한 값은 아래 표에 있다.

- 18의 `pg_dump`는 19 서버를 뜨지 못했다(종료 코드 1, `aborting because of server version mismatch`). 서버 이미지에 18의 도구를 넣으면, 데이터베이스를 19로 올린 뒤에는 그 도구로 백업을 뜰 수 없다(A4). 반대로 19의 `pg_dump`는 18 서버를 떴고 그 덤프를 18의 `pg_restore`도 복원했다(A3).
- `--clean --if-exists --single-transaction`은 덤프에 없는 표를 지우지 않는다. 그 표가 홀로 서 있으면 복원은 성공하고 표가 남는다(C1-1). 그 표가 덤프의 표를 외래 키로 가리키면 복원이 종료 코드 1로 실패하고 아무것도 바뀌지 않는다(C1-2).
- `DROP SCHEMA public CASCADE; CREATE SCHEMA public;` 뒤에 복원하면 표는 덤프와 같아지지만 `public` 스키마의 주인, 권한, 설명이 처음과 달라진다(C2). 세 문장으로 되돌릴 수 있었다(C3).
- (가)는 PostgreSQL 저장소의 패키지 셋만으로 끝나지 않는다. 데비안 저장소에서 펄을 포함한 패키지 열넷을 더 받았고 이미지가 58.4 MiB 커졌다. (나)는 3.1 MiB였다. (가)가 깐 `libpq5`는 19판이다. (가)의 빌드는 여덟 번 가운데 한 번, 저장소 키를 받다 TLS 연결 시간 초과로 실패했다(B. ADR 0068이 적은 "여섯 번 가운데 한 번"은 일곱째 실행 전의 셈이다).
- 18이 쓰던 볼륨에 19 이미지를 붙이면 컨테이너가 뜨지 않고 끝 코드 1로 끝난다. 데이터는 그대로였다(E).

### A. 주 판 올림

18과 19 컨테이너 모두 compose의 `postgres` 서비스와 같은 설정으로 띄웠다. `docker inspect`가 `user=999:999 read_only=true cap_drop=["ALL"] security_opt=["no-new-privileges:true"] tmpfs={"/var/run/postgresql":""} init=true ports={}`를 냈고, 컨테이너 안에서 `/`에 파일을 만들면 `Read-only file system`으로 실패했으며, 안의 프로세스는 uid 999, `CapPrm`·`CapEff`·`CapBnd`가 모두 0, `NoNewPrivs: 1`이었다. 이 표지가 있는 실행만 A의 측정으로 셌다.

원본 데이터는 이 프로브가 지은 표 넷과 시퀀스 다섯이다.

- `obu_items`: 기본 키가 있다. 5000줄. 한글 문자열, `bytea`, `timestamptz`(마이크로초, `infinity`, `-infinity` 포함), CHECK 제약.
- `obu_log`: 기본 키가 없다. 2000줄. 자동 번호 칸(`GENERATED ALWAYS AS IDENTITY`), `obu_items`를 가리키는 외래 키, 절반이 NULL인 `bytea`, 셋 중 하나가 NULL인 `timestamptz`, 두 칸 색인.
- `obu_events`: `bigserial` 기본 키. 300줄. `uuid`, `jsonb`, `timestamptz`, 지우면 따라 지워지는 외래 키(`ON DELETE CASCADE`), 유일 색인, 조건이 붙은 유일 색인, 식(`lower(kind)`) 색인.
- `obu_accounts`: 100부터 5씩 오르는 자동 번호(`GENERATED BY DEFAULT AS IDENTITY`) 기본 키. 40줄. UNIQUE 제약, `bytea`.
- 표에 딸리지 않은 시퀀스 둘: `obu_ticket_seq`(1000부터 7씩, 세 번 불렀다), `obu_untouched_seq`(500부터, 한 번도 부르지 않았다).

견주는 것은 넷이다. 표마다 줄 수와 모든 칸을 이어 붙인 md5, 뽑아 본 값(한글의 UTF-8 바이트, `bytea`, 마이크로초 시각, 끝없는 시각, `jsonb`), 표의 모양(데이터베이스가 적어 둔 표·칸·제약·색인·시퀀스의 목록에서 읽은 71줄. 칸 19, 제약 22, 색인 8, 시퀀스 5), 시퀀스가 다음에 내는 값.

| 항목 | 결과 | 근거 |
|---|---|---|
| A1 18에서 `pg_dump -Fc` | `docker exec <18> pg_dump -U agent_os -d agent_os -Fc`가 종료 코드 0, 표준 오류 0줄. 받은 파일은 487,884바이트이고 첫 5바이트가 `PGDMP`다. 목차의 머리가 `Dumped from database version: 18.7 (Debian 18.7-1.pgdg13+2)`, `Dumped by pg_dump version: 18.7 (Debian 18.7-1.pgdg13+2)`이고 표 넷의 데이터 줄 넷과 시퀀스 값 줄 다섯이 들었다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 A1 단계)로 쟀다 |
| A2 `postgres:19`가 같은 compose 설정으로 뜨는가 | 뜬다. 새 볼륨에서 준비 상태가 됐고 서버 판 번호가 190000, 데이터 폴더가 `/var/lib/postgresql/19/docker`다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 A2 단계)로 쟀다 |
| A2 19의 `pg_restore`가 18의 덤프를 복원 | `docker exec -i <19> pg_restore -U agent_os -d agent_os`(표준 입력)가 종료 코드 0, 표준 오류 0줄. 도구는 `pg_restore (PostgreSQL) 19.0 (Debian 19.0-2.pgdg13+1)`이고 복원 전 `public` 스키마에 든 것은 0개였다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 A2 단계)로 쟀다 |
| A2 줄 수와 내용 | 표 넷 모두 원본과 같다. `obu_items` 5000줄 `c7c55b292f6c5f5913f48482b6a168d7`, `obu_log` 2000줄 `9d530d6693c90c10c4faf238a120a429`, `obu_events` 300줄 `f6b2724adde05d6d0af56b990d0e87d8`, `obu_accounts` 40줄 `6b0496712fa8876daa72620f25ba1209` | 스크립트(`probes/pg_tools_and_major/probe.sh`의 A 준비와 A2 단계)로 쟀다 |
| A2 뽑아 본 값 | 원본과 같다. 한글 문자열의 UTF-8 바이트 `ed959ceab880…eb8ba4`, `bytea` `00ff10804e554c00`, 시각 `2026-03-03 20:06:07.891234`(UTC), `infinity`와 `-infinity`, `jsonb` `{"n": 7, "text": "한글 7", "nested": [7, "7"]}` | 스크립트(`probes/pg_tools_and_major/probe.sh`의 A 준비와 A2 단계)로 쟀다 |
| A2 표의 모양 | 원본과 같다. 표·칸·제약·색인·시퀀스의 71줄이 글자까지 같았다. 제약은 검사 1, 외래 키 2, NOT NULL 15, 기본 키 3, 유일 1이고 색인 여덟에 조건이 붙은 색인과 식 색인이 든다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 A 준비와 A2 단계)로 쟀다 |
| A2 시퀀스의 다음 값 | 이어진다. 복원본에서 `nextval`을 실제로 부른 값이 `obu_accounts_id_seq` 300, `obu_events_id_seq` 301, `obu_log_seq_seq` 2001, `obu_ticket_seq` 1021, `obu_untouched_seq` 500으로, 원본이 다음에 낼 값(원본에서는 부르지 않고 읽기만 했다)과 같다. 한 번도 부르지 않은 시퀀스는 처음 값 500을 냈다. 그 뒤 자동 번호로 줄 넣기도 종료 코드 0이고 받은 번호는 2002, 302, 305다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 A 준비와 A2 단계)로 쟀다 |
| A3 19의 `pg_dump`가 18 서버를 덤프 | 된다. 19 이미지의 컨테이너에서 TCP와 `PGPASSWORD`로 `pg_dump -h <18> -U agent_os -d agent_os -Fc`가 종료 코드 0, 알림 줄 없음, 487,319바이트. 머리가 `Dumped from database version: 18.7 (Debian 18.7-1.pgdg13+2)`, `Dumped by pg_dump version: 19.0 (Debian 19.0-2.pgdg13+1)`이다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 A3 단계)로 쟀다 |
| A3 그 덤프를 19에 복원 | 19 서버의 새 데이터베이스에 19의 `pg_restore`가 종료 코드 0, 표준 오류 0줄. 표 넷이 원본과 같다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 A3 단계)로 쟀다 |
| A3 그 덤프를 18의 도구가 읽는가 | 읽는다. 18의 `pg_restore -l`이 종료 코드 0이고, 18 서버의 새 데이터베이스에 18의 `pg_restore`가 종료 코드 0, 표준 오류 0줄, 표 넷이 원본과 같다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 A3 단계)로 쟀다 |
| A4 18의 `pg_dump`가 19 서버를 덤프 | 안 된다. 18 이미지의 컨테이너에서 같은 꼴의 명령이 종료 코드 1, 받은 파일 0바이트. 문구는 두 줄이다. `pg_dump: error: aborting because of server version mismatch`, `pg_dump: detail: server version: 19.0 (Debian 19.0-2.pgdg13+1); pg_dump version: 18.7 (Debian 18.7-1.pgdg13+2)` | 스크립트(`probes/pg_tools_and_major/probe.sh`의 A4 단계)로 쟀다 |
| A4 연결이나 비밀번호 탓이 아니라는 대조 | 같은 이미지, 네트워크, 비밀번호로 18의 `psql`은 19 서버에 TCP로 붙어 서버 판 번호 190000을 읽었다(종료 코드 0). 같은 꼴의 `pg_dump` 명령은 18 서버를 덤프했다(종료 코드 0, 첫 5바이트 `PGDMP`) | 스크립트(`probes/pg_tools_and_major/probe.sh`의 A4 단계)로 쟀다 |

### B. 덤프 도구를 서버 이미지에 넣기

견줄 이미지는 바탕 이미지에 `serve.Dockerfile`과 같은 줄로 사용자 `agentos`(uid·gid 10001, 홈 `/home/agentos`)와 `/data/traces`, `/data/backups`(둘 다 `10001:10001`, 모드 755)를 더한 것이다. 실제 serve 이미지가 아니다(파이썬 의존성과 앱이 없다). `docker image inspect`의 Size가 119,497,099바이트(바탕은 119,488,169바이트), 컨테이너 안에서 잰 루트 파일 크기 합(`du -sxb /`)이 115,915,477바이트이고 `pg_dump`가 없다. 방법 둘은 이 이미지 위에 짓고 크기도 이 이미지와 견준다.

| 항목 | (가) 공식 apt 저장소의 `postgresql-client-18` | (나) `postgres:18`에서 `COPY --from` | 근거 |
|---|---|---|---|
| 지어지는가 | 여덟 번 가운데 일곱 번 지어졌다(캐시 없이 11~20초, 일곱째만 48초). 셋째 실행은 첫 줄에서 저장소 키를 받다 `urlopen error _ssl.c:994: The handshake operation timed out`으로 62초 만에 종료 코드 1 | 여덟 번 모두 지어졌다(캐시 없이 1~4초). 지은 Dockerfile에 네트워크에서 받는 줄이 없다(`COPY` 둘과 `RUN ldconfig`) | 스크립트(`probes/pg_tools_and_major/probe.sh`의 B-가-1, B-나-1 단계)로 쟀다 |
| 넣는 것 | 패키지 17개. `apt.postgresql.org`에서 3개(`postgresql-client-18`, `postgresql-client-common`, `libpq5`), 데비안 저장소에서 14개(`perl`, `perl-modules-5.40`, `libperl5.40`, `libgdbm-compat4t64`, `sensible-utils`, `libldap2`, `libsasl2-2`, `libsasl2-modules-db`, `libcom-err2`, `libkeyutils1`, `libgssapi-krb5-2`, `libk5crypto3`, `libkrb5-3`, `libkrb5support0`). 저장소 키는 `https://www.postgresql.org/media/keys/ACCC4CF8.asc`를 바탕 이미지의 파이썬으로 받았고(sha256 `0144068502a1eddd2a0280ede10ef607d1ec592ce819940991203941564e8e76`) curl이나 gnupg는 깔지 않았다 | 파일 12개. `/usr/lib/postgresql/18/bin`의 `pg_dump`와 `pg_restore`, 그리고 그 둘이 기대는 공유 라이브러리 19개 가운데 바탕에 없는 10개(`libpq.so.5.18`, `libldap.so.2.0.200`, `liblber.so.2.0.200`, `libsasl2.so.2.0.25`, `libgssapi_krb5.so.2.2`, `libkrb5.so.3.3`, `libk5crypto.so.3.1`, `libkrb5support.so.0.1`, `libcom_err.so.2.1`, `libkeyutils.so.1.10`). 바이너리는 `/usr/local/bin`에, 라이브러리는 `/usr/lib/x86_64-linux-gnu`에 두고 `ldconfig`를 한 번 돌렸다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 B-가-1, B-나-1 단계)로 쟀다 |
| 견줄 이미지보다 커지는 크기 | Size로 61,244,753바이트(58.4 MiB), 루트 파일 크기 합으로 59,835,762바이트(57.1 MiB) | Size로 3,254,148바이트(3.1 MiB), 루트 파일 크기 합으로 3,244,823바이트(3.1 MiB) | 스크립트(`probes/pg_tools_and_major/probe.sh`의 B0, B-가-1, B-나-1 단계)로 쟀다 |
| `pg_dump --version` | `pg_dump (PostgreSQL) 18.7 (Debian 18.7-1.pgdg13+5)`. `/usr/bin/pg_dump`는 펄 스크립트 `/usr/share/postgresql-common/pg_wrapper`로 가는 링크이고, 바이너리는 `/usr/lib/postgresql/18/bin/pg_dump`다 | `pg_dump (PostgreSQL) 18.7 (Debian 18.7-1.pgdg13+2)`. `/usr/local/bin/pg_dump`가 바이너리 그대로다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 B-가-1, B-나-1 단계)로 쟀다 |
| 함께 들어오는 것 | `psql`을 포함한 도구 19개와 펄 5.40.1. `libpq`는 19판이다(`libpq.so.5.19`, 패키지 `libpq5` 19.0-2.pgdg13+1) | `psql`은 없다. `libpq`는 18판이다(`libpq.so.5.18`) | 스크립트(`probes/pg_tools_and_major/probe.sh`의 B-가-1, B-나-1 단계)로 쟀다 |
| 패키지 목록(dpkg)에 잡히는가 | 새로 든 패키지 17개가 잡힌다 | 0개. 옮긴 파일은 패키지 목록에 없다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 B-가-1, B-나-1 단계)로 쟀다 |
| 찾지 못하는 공유 라이브러리(`ldd`의 `not found`) | 0개 | 0개(`pg_dump`, `pg_restore` 둘 다) | 스크립트(`probes/pg_tools_and_major/probe.sh`의 B-가-1, B-나-1 단계)로 쟀다 |
| 읽기 전용 루트·uid 10001에서 `pg_dump -Fc`를 볼륨에 쓰기 | 된다. `pg_dump -h <18> -U agent_os -d agent_os -Fc -f /data/backups/db.dump`가 종료 코드 0, 알림 0줄. 파일은 `10001:10001`, 모드 644, 487,884바이트, 첫 5바이트 `PGDMP`, 목차에 표 넷의 데이터 줄이 있다 | 같다(종료 코드 0, 알림 0줄, `10001:10001`, 644, 487,884바이트) | 스크립트(`probes/pg_tools_and_major/probe.sh`의 B-가-2, B-나-2 단계)로 쟀다 |
| 같은 길에서 틀린 비밀번호 | 거절됐다. 종료 코드 1, `FATAL:  password authentication failed for user "agent_os"` | 같다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 B-가-2, B-나-2 단계)로 쟀다 |
| 같은 조건의 새 컨테이너에서 `pg_restore` | 된다. 볼륨의 덤프를 18 서버의 새 빈 데이터베이스(`obu_b_apt`)에 `pg_restore -h <18> -U agent_os -d obu_b_apt /data/backups/db.dump`가 종료 코드 0, 알림 0줄. 표 넷이 원본과 같다 | 같다(데이터베이스 `obu_b_copy`) | 스크립트(`probes/pg_tools_and_major/probe.sh`의 B-가-3, B-나-3 단계)로 쟀다 |
| 홈 폴더가 있으나 쓸 수 없을 때 | 경고도 실패도 없다. 위 두 줄이 이 갈래다(`/home/agentos`에 쓰기가 `Read-only file system`으로 실패하는 상태에서 알림 0줄) | 같다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 B-가-2, B-나-2 단계)로 쟀다 |
| `HOME`이 없는 경로일 때 | 경고도 실패도 없다. `HOME=/nonexistent/obu-probe-home`에서 `pg_dump`가 종료 코드 0, 알림 0줄 | 같다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 B-가-4, B-나-4 단계)로 쟀다 |
| passwd에 없는 uid일 때 | 경고도 실패도 없다. `--user 23456:23456`(passwd에 줄이 없고 `HOME`이 `/`)에서 `pg_dump`가 종료 코드 0, 알림 0줄. 이 갈래만 덤프를 tmpfs에 썼다(`/data/backups`는 10001 소유라 이 uid가 쓰지 못한다) | 같다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 B-가-4, B-나-4 단계)로 쟀다 |

띄운 조건은 `--read-only --user 10001:10001 --cap-drop ALL --security-opt no-new-privileges:true`에 `/data/backups` 볼륨 하나이고 tmpfs는 주지 않았다. 컨테이너 안에서 본 표지는 이렇다. uid와 gid가 10001, `/`와 `/tmp`와 `/home/agentos`에 파일 만들기가 모두 `Read-only file system`으로 실패, `CapPrm`·`CapEff`·`CapBnd`가 0, `NoNewPrivs: 1`, `/proc/mounts`에서 쓰기 가능(`rw`)으로 붙은 자리는 `/proc`과 `/sys` 아래를 빼면 `/dev` 쪽 넷(`/dev`, `/dev/pts`, `/dev/mqueue`, `/dev/shm`)과 `/data/backups`뿐이다. 그 가운데 `/dev/shm`에는 uid 10001이 파일을 쓸 수 있었다(Docker가 컨테이너마다 주는 tmpfs다). 읽기 전용 루트여도 쓸 곳이 볼륨 하나만은 아니라는 뜻이다. 비밀번호는 `PGPASSWORD` 환경 변수로만 넘겼다. 이 표지와 틀린 비밀번호의 거절이 모두 있는 실행만 측정으로 셌다.

### C. 복원 전에 비우기

새 볼륨에 18 컨테이너를 하나 더 띄워(같은 compose 설정, 같은 표지) 그 안에서 갈래마다 데이터베이스를 따로 썼다. 갈래마다 먼저 덤프를 옵션 없이 복원해 같은 이름의 표를 만들고, 표마다 한 줄을 더하고 한 줄을 바꿔 덤프와 다르게 만든 뒤, 덤프에 없는 표를 더했다. 복원 전의 표 넷이 모두 덤프와 달랐고 덤프에 없는 표가 있었던 실행만 측정으로 셌다. "기준 데이터베이스"는 빈 데이터베이스에 같은 덤프를 옵션 없이 복원한 것이다.

| 항목 | 결과 | 근거 |
|---|---|---|
| C0 compose의 줄 | `deploy/standalone/compose.yaml`의 65~66째 줄이 `POSTGRES_USER: agent_os`, `POSTGRES_DB: agent_os`다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 C0 단계)가 그 줄을 찍는다 |
| C0 이미지가 그 값으로 하는 일 | 18 이미지의 `/usr/local/bin/docker-entrypoint.sh` 92째 줄이 `initdb --username="$POSTGRES_USER" --pwfile=…`이고 226째 줄이 `CREATE DATABASE :"db"`다. 곧 `POSTGRES_USER`는 데이터 폴더를 처음 만들 때 생기는 첫 계정의 이름이다 | 두 줄은 스크립트(`probes/pg_tools_and_major/probe.sh`의 C0 단계)가 이미지에서 꺼내 찍는다. "첫 계정의 이름이다"는 그 줄을 읽은 것이고, 아래 줄이 그 계정의 권한을 쟀다 |
| C0 계정의 권한 | `pg_`로 시작하지 않는 계정은 `agent_os` 하나다. superuser, createdb, createrole, replication, bypassrls, login이 모두 true이고, 데이터베이스 넷(`agent_os`, `postgres`, `template0`, `template1`)의 주인이 모두 `agent_os`다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 C0 단계)로 쟀다 |
| C0 처음의 `public` 스키마 | 주인이 `pg_database_owner`, 권한이 `{pg_database_owner=UC/pg_database_owner,=U/pg_database_owner}`(주인은 쓰기와 만들기, 모든 계정은 쓰기), 설명이 `standard public schema`다. 권한을 주지 않은 보통 계정 `obu_plain`은 그 스키마를 쓸 수 있고(usage true) 표를 만들 수는 없다(create false). `createdb`로 만든 데이터베이스도 같다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 C0 단계)로 쟀다 |
| C1-1 덤프에 없는 표가 홀로 서 있을 때 `--clean --if-exists --single-transaction` | 종료 코드 0, 오류 줄 0. 표 넷이 덤프와 같아졌다(5000, 2000, 300, 40줄). 덤프에 없는 표 `obu_extra_plain`은 3줄 그대로 남았다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 C1-1 단계)로 쟀다 |
| C1-2 덤프에 없는 표가 덤프의 표를 외래 키로 가리킬 때 같은 옵션 | 종료 코드 1. 오류 줄 하나(`ERROR:  cannot drop constraint obu_items_pkey on table public.obu_items because other objects depend on it`, `DETAIL:  constraint obu_extra_fk_item_id_fkey on table public.obu_extra_fk depends on index public.obu_items_pkey`). 표 넷이 모두 복원 전 상태 그대로이고(5001, 2001, 301, 41줄) `obu_extra_fk`도 2줄 그대로다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 C1-2 단계)로 쟀다 |
| C1-3 같은 상태에 `--single-transaction` 없이 `--clean --if-exists` | 종료 코드 1. 오류 줄 다섯, 마지막 줄 `pg_restore: warning: errors ignored on restore: 5`. `obu_items`만 복원 전 상태로 남고(5001줄) 나머지 셋은 덤프와 같아져(2000, 300, 40줄) 섞인 상태가 됐다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 C1-3 단계)로 쟀다 |
| C2 스키마를 지우고 다시 만들기 | 표 넷이 덤프와 다르고 덤프에 없는 표 둘(홀로 선 것, 외래 키로 가리키는 것)이 있는 `agent_os` 데이터베이스에서, 계정 `agent_os`로 `DROP SCHEMA public CASCADE; CREATE SCHEMA public;`이 종료 코드 0(`NOTICE:  drop cascades to 8 other objects`). 직후 `public`에 든 것은 0개다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 C2 단계)로 쟀다 |
| C2 그 뒤 복원 | `pg_restore -U agent_os -d agent_os --single-transaction`이 종료 코드 0, 표준 오류 0줄. 표 넷이 덤프와 같고 덤프에 없던 표 둘은 없다. 표의 모양 71줄이 기준 데이터베이스와 같다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 C2 단계)로 쟀다 |
| C2 스키마의 주인과 권한 | 처음과 다르다. 주인이 `agent_os`(처음은 `pg_database_owner`), 권한이 비어 있고(처음은 위 C0), 설명이 없다. 보통 계정 `obu_plain`이 그 스키마를 쓸 수 없게 됐다(usage false). `pg_dump -s`가 기준 데이터베이스보다 문장 셋을 더 낸다. `ALTER SCHEMA public OWNER TO agent_os;`, `COMMENT ON SCHEMA public IS '';`, `REVOKE USAGE ON SCHEMA public FROM PUBLIC;`(184줄 대 171줄, 다른 줄 23개이고 나머지는 주석과 빈 줄이다) | 스크립트(`probes/pg_tools_and_major/probe.sh`의 C2 단계)로 쟀다 |
| C2 그 뒤 계정 `agent_os`가 읽고 쓰는가 | 된다. 다른 컨테이너에서 TCP와 비밀번호로 붙어 읽기(5000줄), 줄 넣기, 고치기, 자동 번호 받기(2001), 지우기, 표 만들기가 종료 코드 0으로 끝났다. 다만 `agent_os`는 superuser라(C0) 스키마의 주인과 권한이 어떻든 된다. 이 줄은 superuser가 아닌 계정이 읽고 쓰는지를 말해 주지 않는다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 C2 단계)로 쟀다 |
| C3 (덤) 처음 값으로 되돌리는 세 문장 | `ALTER SCHEMA public OWNER TO pg_database_owner; GRANT USAGE ON SCHEMA public TO PUBLIC; COMMENT ON SCHEMA public IS 'standard public schema';`가 종료 코드 0. 스키마의 주인·권한·설명과 두 계정의 권한이 처음과 같아졌고 `pg_dump -s`가 기준 데이터베이스와 다른 줄이 0개다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 C3 단계)로 쟀다 |

### D. 새 볼륨의 소유

이미지 셋을 썼다. `/data/backups`를 10001 소유로 만든 이미지(B의 견줄 이미지), 그 폴더가 없는 이미지, 그 폴더를 root 소유로 만든 이미지다. 볼륨 없이 띄워 본 `/data/backups`는 차례로 `10001:10001` 755, 없음, `0:0` 755였다. 컨테이너는 모두 B와 같은 조건(읽기 전용 루트, uid 10001, 권한 모두 빼기)으로 띄웠다.

| 항목 | 결과 | 근거 |
|---|---|---|
| D1 폴더가 10001 소유인 이미지에 새 볼륨을 처음 붙이기 | 볼륨의 뿌리가 `10001:10001`, 모드 755가 됐고 파일 쓰기가 종료 코드 0이다. 같은 볼륨을 다시 붙여도 소유와 쓴 파일이 그대로다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 D0, D1 단계)로 쟀다 |
| D2 이미 쓰던 배포를 올릴 때(compose) | 같다. 옛 판(폴더가 없는 이미지, 볼륨은 `traces` 하나)을 `docker compose up`으로 띄워 트레이스 볼륨에 파일을 쓰고, compose 파일에서 이미지를 바꾸고 볼륨 `backups`를 더해 다시 `up` 했다. `Volume obu-probe-pm-d_backups Created`와 컨테이너 `Recreated`가 찍혔고, 새 컨테이너에서 `/data/backups`가 `10001:10001` 755, 파일 쓰기 종료 코드 0, 트레이스 볼륨의 옛 파일은 그대로(`10001:10001`, 27바이트)다. 올리기 전에 `backups` 볼륨은 없었다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 D2 단계)로 쟀다 |
| D3 대조군: 이미지에 폴더가 없을 때 | 볼륨의 뿌리가 `0:0`, 모드 755이고 파일 쓰기가 `Permission denied`다. 빈 채로 남은 그 볼륨을 폴더가 10001 소유인 이미지에 다시 붙이면 `10001:10001`이 되고 쓰기가 종료 코드 0이다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 D3 단계)로 쟀다 |
| D4 대조군: 이미지의 폴더가 root 소유일 때 | 볼륨의 뿌리가 `0:0`, 모드 755이고 파일 쓰기가 `Permission denied`다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 D4 단계)로 쟀다 |
| D5 대조군: root가 먼저 파일 하나를 쓴 볼륨을 폴더가 10001 소유인 이미지에 붙이기 | 볼륨의 뿌리가 `0:0`, 모드 755 그대로이고 파일 쓰기가 `Permission denied`다. 먼저 쓴 파일은 남아 있다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 D5 단계)로 쟀다 |

D3과 D5를 함께 읽으면, 볼륨이 이미지의 소유를 받는지를 가른 것은 볼륨이 비어 있었느냐였다. 이미지에 없는 경로에 먼저 붙었던 볼륨도 비어 있으면 나중에 소유를 받았고(D3), 파일이 하나 든 볼륨은 받지 못했다(D5). 기능 계획(`.scratch/ops-backup-upgrade/plan.md`)이 가르지 않았다고 적은 두 갈래 가운데 "볼륨에 파일이 있었던 것" 쪽이다. 본 것은 이 두 갈래, 윈도의 Docker Desktop 한 곳이다.

### E. (덤) 18이 쓰던 볼륨에 19 이미지를 그대로 붙이면

| 항목 | 결과 | 근거 |
|---|---|---|
| 붙이기 전 | 18 컨테이너를 멈췄다(끝 코드 0). 볼륨의 `/var/lib/postgresql` 아래에는 `18` 폴더 하나뿐이고 `18/docker/PG_VERSION`이 18이다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 E 단계)로 쟀다 |
| 같은 볼륨에 19 이미지를 같은 설정으로 띄우기 | 뜨지 않는다. 컨테이너가 끝 코드 1로 끝났고 로그가 `Error: in 18+, these Docker images are configured to store database data in a`로 시작해 `/var/lib/postgresql/18/docker`에 PostgreSQL 데이터가 있다고 알리며 `pg_upgrade`를 가리킨다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 E 단계)로 쟀다 |
| 그 문구가 나오는 자리 | 19 이미지의 `/usr/local/bin/docker-entrypoint.sh`. 248~253째 줄이 자기 데이터 폴더가 비었을 때 `/var/lib/postgresql/*/docker`에서 `PG_VERSION`이 든 폴더를 찾아 모으고, 349째 줄이 데이터 폴더를 처음 만들기 전에 140째 줄의 함수 `docker_error_old_databases`를 부른다 | 손으로 봤다(Git Bash에서 `MSYS_NO_PATHCONV=1 docker run --rm --pull never --name obu-probe-pm-hand --entrypoint sed postgres:19 -n -e '138,142p' -e '236,266p' -e '340,352p' /usr/local/bin/docker-entrypoint.sh`, 2026-12-01) |
| 그 뒤 18 이미지를 다시 띄우기 | 준비 상태가 됐고 서버 판 번호 180007, 표 넷이 19를 붙이기 전과 같다 | 스크립트(`probes/pg_tools_and_major/probe.sh`의 E 단계)로 쟀다 |

## 재지 않은 것과 어림

아래는 위 표에서 끌어내고 싶어지지만 이 프로브가 가르지 않은 것이다. 근거로 들 때는 어림이라고 적는다.

- 표는 이 프로브가 지은 넷이고 agent-os의 실제 표(마이그레이션이 만든 것)가 아니다. 칸의 형과 제약은 마이그레이션 `0002`의 것(text·uuid 기본 키, `timestamptz`, 길이 검사가 붙은 `bytea`, 조건이 붙은 유일 색인, 외래 키, 자동 번호)을 흉내 냈지만 실제 표에서 18의 덤프가 19에 복원되는지는 보지 않았다. 위젯 쪽 데이터베이스(`widget_admin`)도 보지 않았다.
- 판은 18.7과 19.0 한 쌍이다. 다른 작은 판과 20 이후는 보지 않았다.
- 덤프는 7340줄, 488KB다. 훨씬 큰 데이터베이스, 큰 객체(large object), 나란히 뜨는 덤프(`-j`)는 보지 않았다.
- A3에서 18의 도구가 읽은 것은 "19의 `pg_dump`가 18 서버를 뜬 덤프"다. 19 서버를 뜬 덤프를 18에 복원하는 길(주 판을 내리는 길)은 보지 않았다.
- 주 판을 올리는 다른 길인 `pg_upgrade`는 보지 않았다.
- (가)의 빌드가 한 번 실패한 까닭은 가르지 않았다. 앞뒤 실행이 같은 줄을 지났으므로 그때만 `www.postgresql.org`와의 TLS 연결이 늦었다고 보지만 어림이다. 프록시 뒤나 인터넷이 막힌 빌드에서 (가)가 어떻게 되는지도 보지 않았다.
- (가)에서 18의 클라이언트가 19판 `libpq`와 짝이 된 채로 본 것은 비밀번호(scram-sha-256) 연결의 덤프와 복원 한 길이다. PostgreSQL 저장소가 `libpq5`를 언제나 가장 새 주 판으로 주는지는 확인하지 않았다(이번에 받은 판이 19였다).
- (나)가 옮긴 라이브러리 열은 `ldd`가 짚은 것이다. 실행 중에 따로 여는 라이브러리(GSSAPI, LDAP의 플러그인 등)와 TLS로 붙는 연결(`sslmode=require`)은 보지 않았다. 옮긴 파일이 패키지 목록에 없으므로 취약점 점검 도구(Trivy, Grype)가 이 파일들을 어떻게 세는지도 보지 않았다.
- (나)는 `postgres:18` 이미지와 바탕 이미지가 같은 Debian trixie라서 맞물린 것일 수 있다. 두 이미지의 Debian 판이 갈릴 때(glibc나 OpenSSL의 판이 다를 때) 옮긴 바이너리가 도는지는 보지 않았다.
- 크기는 견줄 이미지(바탕에 사용자와 폴더만 더한 것)와의 차이다. 실제 serve 이미지에 넣었을 때의 차이도 같다고 보지만 어림이다(serve 이미지에 이미 든 패키지와 겹치면 (가)의 몫이 줄 수 있다).
- 홈 폴더의 세 갈래는 `pg_dump`만 돌렸고 `pg_restore`는 첫 갈래(홈이 있으나 쓸 수 없다)만 돌렸다. `psql`은 어느 갈래에서도 돌리지 않았다.
- B의 덤프와 복원은 `docker run`으로 띄운 컨테이너에서 명령을 바로 친 것이다. serve 프로세스가 파이썬에서 `pg_dump`를 하위 프로세스로 띄우는 길, 서버가 요청을 받는 중에 뜨는 덤프는 보지 않았다.
- C1은 표 하나짜리 갈래 둘이다. 덤프에 없는 것이 표가 아니라 칸, 색인, 제약, 형, 함수일 때는 보지 않았다. 실제 마이그레이션이 더하는 것이 어느 갈래에 드는지도 보지 않았다.
- C2 뒤의 데이터베이스에서 다시 뜬 덤프가 다음 복원에 스키마의 주인과 권한 변화를 옮기는지는 보지 않았다. `pg_dump -s`가 그 세 문장을 낸다는 데까지만 봤다. 옮긴다고 보지만 어림이다.
- C2의 "읽고 쓴다"는 superuser인 `agent_os`로 본 것이다. 앱이 superuser가 아닌 계정으로 붙는 배치에서 스키마의 주인이 바뀐 것이 읽고 쓰기를 막는지는 보지 않았다.
- C2는 `public` 스키마 하나를 비웠다. 다른 스키마, 확장(extension), 데이터베이스를 통째로 지우고 다시 만드는 길(`DROP DATABASE`)은 보지 않았다.
- D는 이름 있는 볼륨만 봤다. 호스트 폴더를 붙이는 배치(bind mount)는 보지 않았다(serve 이미지 쪽은 `.scratch/release-image/probes/serve_image/`가 본 것이 있다).
- 모두 윈도의 Docker Desktop 한 곳에서 본 것이다. 리눅스 서버의 Docker Engine에서 볼륨의 첫 복사와 소유, 읽기 전용 루트에서 쓸 수 있는 자리가 같은지는 보지 않았다.
- E는 19 이미지의 진입 스크립트가 막는 것을 본 것이다. 그 스크립트를 거치지 않고 19의 서버를 18의 데이터 폴더에 바로 띄우는 길은 보지 않았다.

## 실행 기록

모두 2026-12-01, 같은 PC.

| 실행 | 결과 | 비고 |
|---|---|---|
| 첫째 | 측정 27, 측정 아님 0, 종료 코드 0, 159초 | 첫 판. 표의 모양을 읽는 질의가 오류(`Could not choose a best candidate operator`)로 끝났는데 그 오류 문구끼리 견주어 A2는 "다르다", C2는 "같다"를 찍었다. 이 실행의 표의 모양 줄은 측정이 아니다. 그 밖의 값은 뒤 실행과 같다 |
| 둘째 | 측정 20, 측정 아님 4, 종료 코드 1, 191초 | 질의를 고치고 표의 모양을 오류 없이 읽었다는 표지를 더한 판. 그 표지가 칸 수를 20으로 잘못 기대해(씨앗의 칸은 19) A2, C0, C1, C2를 측정 아님으로 셌다. 찍힌 값은 뒤 실행과 같다 |
| 셋째 | 측정 23, 측정 아님 2, 종료 코드 1, 272초 | 칸 수를 19로 고친 판. (가)의 빌드가 저장소 키를 받다 TLS 연결 시간 초과로 실패해 B-가의 단계들이 측정 아님. 나머지 출력은 넷째와 같다 |
| 넷째 | 측정 27, 측정 아님 0, 종료 코드 0, 133초 | 셋째와 같은 판의 `probe.sh` |
| 다섯째 | 측정 27, 측정 아님 0, 종료 코드 0, 135초 | 같은 판. 넷째와 걸린 초, 덤프를 뜬 시각, 컨테이너 IP를 지우고 견주면 556줄이 모두 같다 |
| 여섯째 | 측정 27, 측정 아님 0, 종료 코드 0, 238초 | 같은 판을 저장소 루트에서 상대 경로로 불렀다. 다섯째와 같은 방법으로 견주어 556줄이 모두 같다 |
| 일곱째 | 측정 27, 측정 아님 0, 종료 코드 0, 324초 | 여섯째 뒤에 측정으로 세는 조건을 좁힌 판(아래). 저장소 루트(워크트리)에서 상대 경로로 불렀다. 출력은 `wc -l`로 556줄이다. 끝 단계에 조회 결과 한 줄을 더했는데도 앞 실행에 적힌 556과 수가 같다. 앞 실행의 출력은 남아 있지 않아 줄마다 견주지 못했고, 어디서 한 줄이 줄었는지(또는 앞의 수를 다르게 셌는지)는 가르지 않았다 |
| 여덟째 | 측정 27, 측정 아님 0, 종료 코드 0, 148초 | 일곱째 뒤에 조건 둘을 더 좁힌 판(아래). 지금의 `probe.sh`다. 같은 꼴로 불렀다. 출력은 556줄이고 일곱째와 `diff`로 견주어 여덟 줄이 달랐다(위 "결과"의 머리 문단) |

결과를 본 뒤 바꾼 것:

- 측정으로 세는 기준을 하나 더했다. 첫째 실행 뒤, 표의 모양을 견주는 단계(A2, C0, C2)는 원본과 기준 데이터베이스에서 표 넷, 칸 19, 색인 8, 시퀀스 5, 제약 일곱 이상을 오류 줄 없이 읽었을 때만 측정으로 세게 했다. 첫째 실행이 오류 문구끼리 견주어 "같다"와 "다르다"를 낸 것을 보고 더했다. 둘째 실행 뒤 그 기준의 칸 수를 20에서 19로 바로잡았다(내가 씨앗의 칸을 잘못 셌다).
- E를 측정으로 세는 조건을 첫째 실행 뒤 고쳤다. 붙이기 전 볼륨에 `18` 폴더 하나만 있고 그 데이터가 원본과 같으며 띄운 컨테이너의 이미지가 19라는 것을 보게 했다. 첫 판은 이미지 이름과 이미지 ID를 견주어 뜻이 없는 조건이었다.
- 나머지는 찍는 줄만 고쳤다. (가)의 저장소 키 sha256과 저장소 줄을 빌드 로그에서 바로 뽑게 했고, 두 방법의 `libpq` 파일과 패키지, 펄의 판, `/dev/shm`에 쓰기, 쓸 수 있게 붙은 자리의 목록을 더했다. C2의 `pg_dump -s` 차이는 주석과 빈 줄을 빼고 문장만 찍게 했고, E는 컨테이너 로그 전체를 찍게 했으며, D2의 compose 진행 줄에서 겹친 줄을 뺐다. 견주는 값(줄 수와 md5, 종료 코드, 소유)의 기준은 바꾸지 않았다.
- 여섯째 실행 뒤, PR 직전 리뷰(CodeRabbit CLI)의 지적을 받아 측정으로 세는 조건을 좁혔다. 견주는 값의 기준은 바꾸지 않았다.
  - A1, A2, A3, C2의 실패 갈래. 앞 판은 도구가 0이 아닌 코드로 끝나면 그것만으로 측정으로 셌다. `docker`가 명령을 띄우지 못해도 0이 아닌 코드가 나므로, 그 도구가 찍은 진단 줄(`pg_dump: `, `pg_restore: `로 시작)이 있을 때만 세게 했다. TCP로 붙는 A3은 그 진단에 연결 실패 줄(`pg_dump: error: connection to server`)이 없을 때만 센다.
  - A4. 앞 판은 도구의 판 줄과 대조 둘만 봤다. 그러면 `pg_dump`가 19 서버에 붙지 못한 실행도 "18의 `pg_dump`가 19 서버를 뜨지 못한다"의 측정이 된다. `pg_dump`가 0으로 끝났거나 연결 실패가 아닌 진단 줄을 남겼을 때만 세게 했다. 리뷰는 판 불일치 문구가 있을 때만 세라고 했으나, 그 문구는 결과라서 조건에 넣지 않았다(결과는 본 대로 찍는다).
  - B-2, B-3, B-4. 앞 판은 안쪽 스크립트가 찍는 `pg_dump_rc=`, `pg_restore_rc=` 줄이 있는지만 봤다. 그 줄은 셸이 도구를 찾지 못해도(127) 찍힌다. 도구가 0으로 끝났거나(덤프는 첫 5바이트 `PGDMP`까지) 도구의 진단 줄이 있을 때만 세게 했다.
  - C1. 앞 판은 복원 전 상태를 만들었다는 것만 보고 셌다. 재려는 `pg_restore`가 0으로 끝났거나 진단 줄을 남겼을 때만 세게 했다.
  - E. 앞 판은 19 이미지의 컨테이너가 만들어졌는지만 봤다. 19 서버가 준비됐거나 컨테이너가 로그를 찍었을 때만 세게 했다.
  - 끝 단계. 남은 자원을 묻는 `docker` 조회가 실패하면 결과가 비어 "남은 것 없음"으로 읽혔다. 조회마다 종료 코드를 받아 하나라도 실패하면 종료 코드 1로 끝나게 했다.
  - 찍는 줄도 그에 맞춰 고쳤다. A1과 A2의 `[측정]` 줄이 "덤프했다", "복원했다" 대신 "돌렸다"를 쓰고(실패 갈래에서도 맞는 말이 되게), A3의 `[측정]` 줄이 덤프의 머리가 맞았는지를 `yes`·`no`로 찍는다. 조건을 좁힌 단계(A1, A2, A3, A4, B-2, B-3, B-4, C1, E)의 `[측정 아님]` 줄에는 새 조건을 더해 적었고, 끝 단계에 조회의 결과 한 줄을 더했다.

- 일곱째 실행 뒤, 커밋 전 셀프 리뷰의 지적을 받아 조건 둘을 더 좁혔다. 견주는 값의 기준은 바꾸지 않았다.
  - A3과 A4가 쓰는 "서버에 붙은 뒤의 진단 줄". 앞 판은 `pg_dump: error: connection to server`로 시작하는 줄만 서버에 붙기 전의 실패로 걸렀다. 서버 이름을 찾지 못한 실패는 다른 머리로 시작한다. `docker run --rm -e PGCONNECT_TIMEOUT=5 postgres:18 pg_dump -h no-such-host.invalid -U agent_os -d agent_os -Fc`와 같은 명령의 `postgres:19`가 둘 다 `pg_dump: error: could not translate host name "no-such-host.invalid" to address: Name or service not known`을 냈다(종료 코드 1, 손으로 봤다, 2026-12-01). 그 머리(`pg_dump: error: could not translate host name`)도 거르게 했다. 걸러 내는 줄 머리는 이 둘이고, 서버에 붙기 전에 나는 실패가 이 둘 말고 다른 머리로 시작하는 꼴이 더 있는지는 보지 않았다. A4는 바로 앞의 대조 1(같은 이미지, 네트워크, 비밀번호로 `psql`이 19 서버에 붙는다)이 붙었다는 것을 따로 본다. A3의 실패 갈래에는 그런 대조가 없어 이 거르기에만 기댄다.
  - E. 앞 판은 `docker logs`의 표준 출력과 표준 오류를 한 파일에 받아 비지 않았는지만 봤다. 그러면 `docker logs`가 실패하며 낸 오류 줄도 컨테이너의 로그로 센다. `docker logs`의 종료 코드를 따로 받아 0일 때만 로그로 세게 했고, 로그의 머리 줄이 그 종료 코드를 찍는다.

  좁힌 조건이 실제로 지난 길은 이렇다(일곱째와 여덟째 실행이 같다). A4는 `pg_dump`가 종료 코드 1로 끝났고 `pg_dump: error: aborting because of server version mismatch` 줄이 있어, 서버에 붙기 전의 실패가 아닌 진단 줄 쪽으로 측정이 됐다. C1-2와 C1-3은 `pg_restore`가 종료 코드 1로 끝났고 `pg_restore: error:` 줄이 있었다. E는 19 서버가 준비되지 않았고(준비 종료 코드 2) 컨테이너 로그 17줄이 있어 로그 쪽으로 측정이 됐다(여덟째에서는 `docker logs` 종료 코드 0). A1, A2, A3, B의 여섯 단계, C1-1, C2는 성공 갈래였다.

  좁힌 조건이 걸러 내야 하는 회차(`docker`가 도구를 띄우지 못했다, 셸이 도구를 찾지 못했다, `pg_dump`가 서버에 붙지 못했다, `docker logs`가 실패했다, 조회가 실패했다)는 두 실행에서 나지 않았고 Docker로 일부러 일으켜 보지도 않았다. 대신 판정 함수 넷(`tool_diag`, `reached_server`, `dump_ran`, `restore_ran`)을 이 `probe.sh`에서 글자 그대로 꺼내 가짜 출력 파일로 불러 봤다(손으로 봤다, 2026-12-01, Git Bash. 세션 스크래치패드의 스크립트이고 저장소에 두지 않았다). 서른 가지 모두 아래와 같았다.

  - `tool_diag`가 센 것: 진단 줄 하나, 도구의 판 줄 뒤 둘째 줄의 진단, CRLF로 끝나는 진단 줄, `pg_restore: error: …` 줄. 세지 않은 것: 도구의 판 줄만 있는 파일, `sh: 1: pg_dump: not found`, `sh: 1: pg_restore: not found`, `Error response from daemon: No such container: …`, `OCI runtime exec failed: …`, 빈 파일, 없는 파일, 줄 머리에 공백이 있는 진단 줄, `pg_dump`의 줄을 `pg_restore`로 물은 것.
  - `reached_server`가 센 것: 판이 맞지 않는다는 진단, 연결 실패가 아닌 진단 줄 하나. 세지 않은 것: 비밀번호가 틀린 연결 실패, 거부된 연결, 서버 이름을 찾지 못한 실패, 연결 실패 줄과 다른 진단 줄이 함께 있는 파일, `sh: 1: pg_dump: not found`, 빈 파일.
  - `dump_ran`이 센 것: 0으로 끝나고 첫 5바이트가 `PGDMP`인 것, 실패했고 `pg_dump`의 진단 줄이 있는 것. 세지 않은 것: 0으로 끝났는데 `PGDMP`가 아닌 것, 셸이 `pg_dump`를 찾지 못한 것(127), 빈 파일.
  - `restore_ran`이 센 것: 0으로 끝난 것, 실패했고 `pg_restore`의 진단 줄이 있는 것. 세지 않은 것: 셸이 `pg_restore`를 찾지 못한 것(127), 빈 파일.

  이 확인은 함수의 판정만 본 것이다. 단계의 조건식 전체(함수와 다른 표지를 `&&`와 `||`로 묶은 것), E의 `docker logs` 종료 코드, 끝 단계의 조회 실패는 이 확인에 들지 않았다. `docker`와 셸의 실패가 도구 이름으로 시작하는 줄을 남기지 않는다는 전제는 손으로 봤고, 그 명령과 출력은 옆 폴더의 `backup_roundtrip/README.md` "결과를 본 뒤 바꾼 것"에 적었다. 연결 실패 줄의 꼴(`pg_dump: error: connection to server at … failed: …`)은 B-가-2와 B-나-2의 틀린 비밀번호 줄에서 봤다.

- 여덟째 실행 뒤, PR의 CodeRabbit 리뷰가 낸 지적을 받아 판정 함수 셋(`tool_diag`, `dump_ran`, `restore_ran`)이 동적 링커의 줄을 세지 않게 했다. 견주는 값의 기준은 바꾸지 않았고, 이 판으로 프로브를 다시 돌리지는 않았다.
  - 틈. 공유 라이브러리를 읽지 못해 도구가 시작하지 못하면, 동적 링커가 도구를 부른 이름을 머리에 달아 `pg_dump: error while loading shared libraries: …`를 찍는다. 도구의 진단 줄과 머리가 같아, 앞 판은 도구가 시작하지 못한 그 회차를 스스로 진단을 찍은 회차로 센다. B의 (나)가 이 꼴이 날 수 있는 자리다. 실행 파일을 `/usr/local/bin`에 복사해 이름으로 부르고, 바탕 이미지에 없는 라이브러리는 고정한 경로(`/usr/lib/x86_64-linux-gnu/`)로 복사한다.
  - 그 줄의 꼴은 손으로 봤다(2026-12-01, 같은 PC, `docker run --rm`으로 띄운 버리는 컨테이너). `postgres:19`에서 `pg_dump`와 `pg_restore`를 `/usr/local/bin`에 복사한 뒤 이름으로 부른 `pg_dump --version`이 `pg_dump (PostgreSQL) 19.0 (Debian 19.0-2.pgdg13+1)`을 찍었다. `/usr/lib/x86_64-linux-gnu/libpq.so.5`를 치운 뒤 두 도구를 같은 꼴(`--version`)로 부르니 둘 다 종료 코드 127로 끝났고 `pg_dump: error while loading shared libraries: libpq.so.5: cannot open shared object file: No such file or directory`와 `pg_restore`로 시작하는 같은 줄을 냈다. 절대 경로로 부르면 줄 머리가 그 경로(`/usr/local/bin/pg_dump: error while loading …`)라 앞 판도 세지 않는다.
  - 지난 실행의 판정은 그대로다. 일곱째와 여덟째 실행의 저장한 출력에 그 문구가 없다(grep으로 봤다. 그 출력은 실행한 세션의 임시 폴더에 있어 저장소에는 없다).
  - 판정 함수 넷을 다시 꺼내 가짜 출력 파일 서른일곱 가지로 불러 봤다(손으로 봤다, 2026-12-01, Git Bash. 위와 같은 스크래치패드의 스크립트다). 앞의 서른은 위와 같았다. 더한 일곱은 이렇다. `tool_diag`가 세지 않은 것은 `pg_dump`와 `pg_restore`의 동적 링커 줄(위에서 본 줄 그대로)과 절대 경로로 부른 동적 링커 줄이고, 센 것은 줄 가운데에 그 문구가 든 진단 줄이다. `reached_server`는 동적 링커 줄을 세지 않았다. `dump_ran`과 `restore_ran`은 127로 끝나고 동적 링커 줄만 있는 것을 세지 않았다.
  - 보지 않은 것. 그 줄이 있는 파일은 다른 진단 줄이 함께 있어도 세지 않는다(파일 단위로 거른다). 시작하지 못한 도구는 그 줄만 남기므로 함께 있는 꼴은 나지 않는다고 본다(어림). 다른 C 라이브러리를 쓰는 이미지(alpine)에서 동적 링커가 찍는 줄의 꼴은 보지 않았다. 같은 동적 링커가 도구 이름을 머리에 달고 찍을 수 있는 다른 꼴(라이브러리의 버전을 찾지 못했다는 `version 'GLIBC_…' not found`, 기호를 찾지 못했다는 `symbol lookup error`)도 보지 않았고(어림), 판정 함수는 이 줄들을 아직 거르지 않는다. 바탕 이미지와 복사한 실행 파일의 판이 맞지 않는 회차가 있으면 이 줄을 그 회차에서 먼저 본 뒤 거름을 넓힌다.
