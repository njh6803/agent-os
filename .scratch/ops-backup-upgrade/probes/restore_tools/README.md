# ops-backup-upgrade restore_tools 프로브

## 무엇을 왜 재나

명세(`.scratch/ops-backup-upgrade/spec.md`)의 "복원 명령"과 "이미지"가 기대려는 사실 다섯을 Docker로 본다. 앞선 프로브 `pg_tools_and_major`가 이미 잰 것(두 도구를 옮기는 방법 B의 파일 12개, `DROP SCHEMA public CASCADE` 뒤 복원과 되돌리는 세 문장 C2·C3)은 다시 재지 않고 그 위에 더하는 것만 잰다. 여기서는 결정하지 않고 본 것만 적는다.

1. 도구 옮기기에 `psql`을 더하면 몇 파일이 옮겨지고 이미지가 얼마나 커지는가. uid 10001, 읽기 전용 루트, `--cap-drop ALL`에서 세 도구가 돌고 실제로 붙는가.
2. 비우기와 채우기를 한 트랜잭션으로 묶을 수 있는가. `pg_restore -f -`가 푼 SQL 앞에 `DROP SCHEMA public CASCADE; CREATE SCHEMA public;`과 스키마의 주인·권한·설명을 되돌리는 세 문장(앞선 프로브의 C3)을 붙여 `psql --single-transaction -v ON_ERROR_STOP=1`에 넣는다. (가) 성공 갈래, (나) 실패 갈래, (다) 트랜잭션 둘로 나눈 대조군.
3. 복원 전에 읽기만 하는 확인. 멀쩡한 덤프와 자른 덤프에 `pg_restore --list`와 `pg_restore -f /dev/null`이 무엇을 내는가.
4. 비밀번호를 `PGPASSWORD` 환경으로 넘길 때 명령줄에 실리는가, 틀린 비밀번호의 오류 글에 비밀번호가 실리는가.
5. 판을 낼 때의 점검(Syft, Grype)이 옮긴 파일을 보는가. 그리고 판 내기와 같은 문턱 실행(`--only-fixed --fail-on critical`)이 옮긴 이미지와 PostgreSQL 이미지에서 걸리는가(5-3, 넷째 실행에서 더했다).

데이터베이스의 표는 지어낸 것이 아니라 이 저장소의 마이그레이션이 만든 것이다. 호스트 포트에 띄운 PostgreSQL에 호스트에서 `uv run agent-os migrate`와 `uv run agent-os operator system-admin obuadmin`(비밀번호는 표준 입력)을 친다. 그러면 표 일곱(`alembic_version`과 `operator_*` 여섯)과 계정 한 줄, 로그인 기록 한 줄이 생긴다.

파일은 `probe.sh` 하나다. 단계마다 재려는 상황이 실제로 났다는 표지를 보고 `[측정]`이나 `[측정 아님]`을 찍는다. 결과(종료 코드, 같다·다르다, 항목 수)는 본 대로 찍을 뿐 기대와 맞추지 않는다. 그래서 복원이 실패한 회차도 측정이다. 표지는 단계마다 이렇다.

- 1-2: 컨테이너 안에서 uid·gid 10001, `/`에 파일 만들기가 `Read-only file system`으로 실패, `CapEff`·`CapBnd` 0, `NoNewPrivs: 1`, 그리고 세 도구가 판 줄이나 도구의 진단 줄을 찍었다.
- 2의 갈래: 복원 전 데이터베이스의 평문 덤프가 틀(아래)과 글자 그대로 같았고, 재려는 상황의 문구가 표준 오류에 있었다. 성공 갈래는 앞머리의 DROP이 덤프에 없는 표까지 지웠다는 알림(`drop cascades to table obu_extra_fk`), 자른 덤프 갈래는 `pg_restore: error: `, 틀린 문장 갈래는 끼운 문장에 닿았다는 `obu_no_such_function() does not exist`다.
- 3: 두 명령이 돌았다(0으로 끝나며 `--list`는 목차 머리를 찍었다, 또는 도구의 진단 줄).
- 4-1: 두 `psql`이 도는 동안 명령줄을 읽었고, 같은 방법이 주소에 넣은 비밀번호를 찾았다(양성 대조). 4-2: 네 길 모두 서버가 거절했다는 줄(`password authentication failed for user "agent_os"`)이 있었다.
- 5: Syft가 세 이미지를 훑었고 양성 대조(postgres 18 이미지의 `libpq5` 패키지)가 잡혔다. Grype는 DB를 받고 세 이미지의 JSON을 냈다.
- 5-3: 이미지마다 문턱 실행의 종료 코드가, 5-2의 거르지 않은 JSON에서 따로 센 고칠 수 있는(`fix.state`가 `fixed`) Critical 수와 맞았다(0개면 0, 1개 이상이면 `release.yml`이 걸림으로 읽는 2). 그리고 고칠 수 있는 Low 이상이 가장 많은 이미지에 `--fail-on low`를 돌린 양성 대조가 2로 걸렸다. 대조가 없으면 "0으로 끝났다"가 문턱이 늘 0을 내는 경우와 가려지지 않는다.

`[측정 아님]`이 하나라도 있거나, 끝에 이 프로브의 자원이 남거나, 남은 자원을 묻는 `docker` 조회가 실패하면 종료 코드가 1이다. 재기 전에 멈추면(Docker, 이미지가 없다) 2다.

## 다시 돌리는 법

저장소 루트에서 친다. 한 바퀴 648~692초가 걸렸고 그 가운데 Grype DB 받기가 167~171초다(스크립트가 찍는 값).

```bash
bash .scratch/ops-backup-upgrade/probes/restore_tools/probe.sh
```

먼저 있어야 하는 이미지는 넷이고, 없으면 받지 않고 종료 코드 2로 멈춘다(모든 `docker run`에 `--pull never`). compose가 고정한 digest의 PostgreSQL 18과 `serve.Dockerfile`의 `PYTHON_IMAGE`는 이 PC에 이미 있었다. Syft와 Grype는 2026-12-03에 `release.yml`의 `SYFT_IMAGE`, `GRYPE_IMAGE` 값으로 받았다.

```bash
docker pull ghcr.io/anchore/syft@sha256:03215d0e98b661d0ecbc8575dbc14d65be1743b5de5df6410aecb7e80f95b060
docker pull ghcr.io/anchore/grype@sha256:13113eeceab017260370cf540e1d25442c59665fd07d1b09b66d63bb0c282887
```

필요한 것과 지키는 것:

- Docker 데몬(BuildKit), bash(Git Bash나 리눅스), 저장소의 uv 가상 환경. Grype는 돌 때마다 취약점 DB를 `grype.anchore.io`에서 새로 받는다(네트워크).
- 호스트의 `127.0.0.1:25491`에 PostgreSQL을 연다(`OBU_DB_PORT`로 바꾼다). `uv run agent-os migrate`가 호스트에서 붙어야 해서다.
- 이미지 이름은 저장소의 파일에서 읽는다. PostgreSQL은 `deploy/standalone/compose.yaml`이 고정한 digest, 바탕은 `serve.Dockerfile`의 `ARG PYTHON_IMAGE=`, 점검 도구는 `release.yml`의 `env`다.
- 만드는 컨테이너, 볼륨, 네트워크, 지은 이미지의 이름은 모두 `obu-probe-db-`로 시작하고, 시작할 때와 끝날 때 이 스크립트가 쓰는 그 이름들만 지운다. 옆 폴더의 `backup_roundtrip`은 끝에 `obu-probe-`로 시작하는 자원을 모두 남은 것으로 세므로 함께 돌리지 않는다(함께 돌려 보지는 않았다).
- 덤프와 로그는 `mktemp -d`의 임시 폴더에 두었다가 지운다. 비밀번호 셋(데이터베이스, 관리자, 틀린 것)은 돌 때마다 새로 만든 임의의 값이고 출력에 찍지 않는다. 받아 둔 Syft·Grype 이미지와 BuildKit 캐시는 지우지 않는다. Grype DB는 이 프로브의 볼륨에 받았다가 끝에 지운다.
- 머리의 `MSYS_NO_PATHCONV=1`이 Git Bash의 경로 변환을 끄므로, 윈도 프로그램(`git`, uv가 띄우는 파이썬)에 넘기는 경로는 `cygpath -m`으로 바꾼다.

## 판

스크립트의 "판 기록" 단계와 1-2 단계로 쟀다(`probes/restore_tools/probe.sh`). 2026-12-03, 윈도의 Docker Desktop.

| 무엇 | 값 |
|---|---|
| Docker 서버, buildx | 29.9.2, v0.38.1 |
| PostgreSQL 18 이미지 | `postgres@sha256:b9f6b8ff03b62f3cfd9d9ba3fe56226a9991c79d3fb46fd46536263bf02be553`(이미지 ID `sha256:3cccc725…5d`). 서버와 세 도구 모두 18.7 (Debian 18.7-1.pgdg13+2) |
| 바탕 이미지 | `python@sha256:5e2bdb1b0d542d5039cffb8181c65930093949194a65c365dfb1b0fe13a4fa5b`(이미지 ID `sha256:78976a69…db`) |
| Syft, Grype | 1.57.1, 0.121.3(`release.yml`이 고정한 digest). Grype DB 스키마 v6.1.10, 2026-12-03T06:27:31Z에 지은 것 |
| 저장소 | 커밋 `a8018e79a`, `agent-os` 0.0.0, 마이그레이션은 `0002`까지, uv 0.10.8 |

## 결과

값은 2026-12-03의 둘째 실행에서 옮겼고 셋째 실행과 `diff`로 견주었다(손으로 봤다). 다른 줄은 서버 로그의 시각, Grype DB를 받은 초, 걸린 시간, 그리고 셋째 판이 더한 5의 차이 줄뿐이다. 첫째 실행도 1~4는 같은 값을 냈다(아래 실행 기록).

### 먼저 볼 것

- 파이프를 그대로 쓰면 한 트랜잭션이어도 복원 전으로 돌아가지 않는다. 자른 덤프에서 `pg_restore`는 종료 코드 1로 끝나지만 `psql`은 입력의 끝을 정상 끝으로 받아 커밋하고 종료 코드 0으로 끝난다. 앞 절반만 남긴 덤프는 표가 하나도 없는 데이터베이스를, 끝 40바이트를 뗀 덤프는 색인 0개에 시퀀스가 어긋난 데이터베이스를 남겼다(2-3의 `obu_n_half_pipe`, `obu_n_40_pipe`).
- `pg_restore`가 실패하면 실패하는 글을 뒤에 붙이는 길(가드)과 틀린 문장이 든 SQL은 `psql`이 종료 코드 3으로 끝나고 데이터베이스가 복원 전과 평문 덤프로 글자 그대로 같았다. 덤프에 없던 표 둘도 남았다. 앞머리의 DROP이 실제로 돌았다는 알림이 같은 실행에 있어, 돌지 않은 것이 아니라 되돌린 것이다.
- 같은 실패 입력을 트랜잭션 둘로 나누면 반쯤 바뀐 상태가 남는다(2-4).
- `pg_restore --list`는 데이터 쪽이 잘린 덤프(끝 40바이트, 끝 1바이트)를 놓쳤다(종료 코드 0, 목차 30줄). `pg_restore -f /dev/null`은 셋 다 잡았다(종료 코드 1).
- 옮긴 PostgreSQL 파일은 Syft의 패키지 목록에 없고 Grype도 보지 않는다. 대신 함께 옮긴 `libkrb5.so.3.3`을 Syft가 파일에서 `krb5 1.21.3`으로 알아보고, Grype가 그것에 취약점 6건을 붙였다.

### 1. 도구 옮기기에 psql 을 더할 때

| 항목 | 결과 | 근거 |
|---|---|---|
| 옮긴 파일 | 13개, 4,230,056바이트. 실행 파일 셋(`/usr/lib/postgresql/18/bin`의 `pg_dump` 504,656, `pg_restore` 258,064, `psql` 986,656바이트, 패키지 `postgresql-client-18`)을 `/usr/local/bin`에, 바탕에 없는 공유 라이브러리 열(`libpq.so.5.18`, `libldap.so.2.0.200`, `liblber.so.2.0.200`, `libsasl2.so.2.0.25`, `libgssapi_krb5.so.2.2`, `libkrb5.so.3.3`, `libk5crypto.so.3.1`, `libkrb5support.so.0.1`, `libcom_err.so.2.1`, `libkeyutils.so.1.10`)을 `/usr/lib/x86_64-linux-gnu`에 두고 `ldconfig` | 스크립트(`probes/restore_tools/probe.sh`의 1-1 단계)로 쟀다 |
| psql 이 더한 라이브러리 | 0개. 세 도구가 기대는 라이브러리 21개 가운데 `psql`만 기대는 것은 `libreadline.so.8`, `libtinfo.so.6` 둘이고 둘 다 바탕에 있다. 두 도구만 옮길 때도 바탕에 없는 것은 같은 열이다(파일 12개, 앞선 프로브의 B와 같은 수) | 스크립트(1-1 단계)로 쟀다 |
| 커지는 크기 | `docker image inspect`의 Size로, 옮기지 않은 이미지(바탕 + 사용자 10001 + `/data/backups`) 119,497,099바이트에 두 도구는 +3,254,148(3.10 MiB), 세 도구는 +4,240,804(4.04 MiB). `psql`이 더한 몫은 986,656바이트로 `psql` 파일 크기와 같다. 루트 파일 크기 합(`du -sxb /`)으로는 +4,231,479. 두 도구의 증가는 앞선 프로브 B의 (나)와 같은 값이다 | 스크립트(1-1 단계)로 쟀다 |
| 패키지 목록 | dpkg 목록이 옮기지 않은 이미지와 같은 87개다(새로 든 것 0) | 스크립트(1-1 단계)로 쟀다 |
| 굳힌 조건의 `--version` | 세 도구 모두 `(PostgreSQL) 18.7 (Debian 18.7-1.pgdg13+2)`, `ldd`의 `not found` 0개. `/data/backups`는 `10001:10001` 755 | 스크립트(1-2 단계)로 쟀다 |
| 굳힌 조건의 실제 접속 | TCP와 `PGPASSWORD`로 `psql`이 `agent_os\|180007\|1`(계정 수 1)을 읽었고, `pg_dump -Fc -f /data/backups/db.dump`가 12,071바이트(첫째 실행은 12,073바이트. 관리자 비밀번호의 해시가 돌 때마다 달라 압축된 크기가 바뀐다고 보지만 어림이다. `10001:10001`, 644, 첫 5바이트 `PGDMP`)를 썼고, `pg_restore -d obu_direct`가 그 덤프를 새 데이터베이스에 넣어 원본과 평문 덤프가 글자 그대로 같았다. 셋 다 종료 코드 0, 표준 오류 0줄 | 스크립트(1-3 단계)로 쟀다 |

### 2. 한 트랜잭션 복원

틀(복원 전 상태)은 원본 데이터베이스를 템플릿으로 뜬 뒤 바꾼 것이다. 덤프에 없는 표 둘(`obu_extra_plain` 3줄, `operator_accounts`를 외래 키로 가리키는 `obu_extra_fk` 2줄), 계정 하나와 로그인 기록 넷을 더 넣고, 관리자 줄 하나를 고치고, `alembic_version`을 `0003_obu_future`로 바꿨다. 원본과 평문 덤프가 80줄 다르다. 갈래마다 틀에서 새 데이터베이스를 뜨고, 굳힌 조건의 도구 이미지 안에서 bash 스크립트로 돌렸다. "같다"는 `pg_dump`의 평문 출력에서 `\restrict`·`\unrestrict` 줄(덤프마다 바뀌는 열쇠가 든다)만 빼고 `cmp`로 견준 것이다. 원본(덤프한 때)의 요약은 표 일곱의 줄 수 `1 1 1 0 0 0 0`, `alembic_version` `0002`, 시퀀스 `operator_login_records_seq_seq`의 다음 값 2, `public` 스키마의 주인 `pg_database_owner`와 처음 권한·설명이다. 틀은 다음 값 6, 표 아홉이다.

아래 "psql"과 "pg_restore"의 종료 코드는 안쪽 스크립트가 찍은 `obu_pipestatus`, `obu_pg_restore_rc` 줄이다(파이프 갈래에서는 `pg_restore`를 `{ }`로 묶어, 묶음의 종료 코드가 아니라 `pg_restore`의 것을 따로 찍었다).

| 갈래 | 입력과 길 | pg_restore | psql | 뒤 상태 | 근거 |
|---|---|---|---|---|---|
| (가) `obu_ok_pipe` | 멀쩡한 덤프, 파이프 그대로 | 0 | 0 | 원본과 글자 그대로 같다. 덤프에 없던 표 둘이 사라졌고(`drop cascades to 9 other objects`) 시퀀스 다음 값 2, `alembic_version` `0002`, 스키마의 주인·권한·설명이 처음 값이다. 색인 11, 제약 35 | 스크립트(2-2 단계)로 쟀다 |
| (가) `obu_ok_guard` | 멀쩡한 덤프, 가드 | 0 | 0 | 같다(원본과 글자 그대로) | 스크립트(2-2 단계)로 쟀다 |
| (나) `obu_n_half_pipe` | 앞 절반(6,035바이트)만 남긴 덤프, 파이프 그대로 | 1(`could not read from input file: end of file`) | 0 | 커밋됐다. 표 0개, 색인 0, 제약 0. `pg_restore`가 SQL을 한 줄도 내지 못해 앞머리만 돌았다 | 스크립트(2-3 단계)로 쟀다 |
| (나) `obu_n_40_pipe` | 끝 40바이트를 뗀 덤프, 파이프 그대로 | 1(같은 줄) | 0 | 커밋됐다. 표 일곱과 줄은 원본과 같으나 색인 0, 제약 25(원본 35), 시퀀스 다음 값 1(원본 2). 원본과 110줄, 틀과 188줄 다르다 | 스크립트(2-3 단계)로 쟀다 |
| (나) `obu_n_half_guard` | 앞 절반, 가드 | 1 | 3(`psql:<stdin>:3: error: invalid command \.`) | 복원 전과 글자 그대로 같다. 덤프에 없던 표 둘이 남았다 | 스크립트(2-3 단계)로 쟀다 |
| (나) `obu_n_40_guard` | 끝 40바이트, 가드 | 1 | 3(`ERROR:  missing data for column "login_id"`, `CONTEXT:  COPY operator_refresh_tokens, line 1: ""`) | 복원 전과 글자 그대로 같다 | 스크립트(2-3 단계)로 쟀다 |
| (나) `obu_n_bad` | 멀쩡한 SQL(324줄)의 54째 줄 뒤에 `SELECT public.obu_no_such_function();`을 끼운 것 | (쓰지 않음) | 3(`psql:<stdin>:55: ERROR:  function public.obu_no_such_function() does not exist`) | 복원 전과 글자 그대로 같다 | 스크립트(2-3 단계)로 쟀다 |
| (다) `obu_c_bad` | 틀린 문장의 SQL. 비우기 트랜잭션 따로(종료 코드 0, 커밋), 복원 트랜잭션 따로 | (쓰지 않음) | 3 | 표 0개. 비우기만 남았다 | 스크립트(2-4 단계)로 쟀다 |
| (다) `obu_c_40` | 끝 40바이트를 뗀 덤프. 비우기 따로, `pg_restore -f - \| psql -1` 따로 | 1 | 0 | `obu_n_40_pipe`와 같은 꼴(색인 0, 제약 25, 다음 값 1)로 커밋됐다 | 스크립트(2-4 단계)로 쟀다 |

가드는 `pg_restore`가 0이 아닌 코드로 끝나면 같은 흐름의 끝에 `\n\\.\nDO $$ BEGIN RAISE EXCEPTION 'obu: pg_restore failed'; END $$;`를 붙인다. 두 실패 갈래 모두 `RAISE`까지 가지 않았다. 앞 절반 갈래는 `\.`을 모르는 명령으로, 끝 40바이트 갈래는 `COPY` 데이터가 열린 채 붙은 빈 줄을 칸이 모자란 줄로 받아 실패했고, 둘 다 `ON_ERROR_STOP`이 트랜잭션을 되돌렸다.

### 3. 복원 전에 읽기만 하는 확인

덤프는 1-3의 `pg_dump -Fc -f`가 볼륨의 파일에 쓴 것(위치 정보가 든 꼴)이고, 자른 덤프는 컨테이너 안의 `head -c`로 만들었다.

| 덤프 | `pg_restore --list` | `pg_restore -f /dev/null` | 근거 |
|---|---|---|---|
| 멀쩡한 것 12,071바이트 | 0, 목차 30줄 | 0 | 스크립트(3 단계)로 쟀다 |
| 앞 절반 6,035바이트 | 1, `pg_restore: error: could not read from input file: end of file` | 1, 같은 줄 | 스크립트(3 단계)로 쟀다 |
| 끝 40바이트를 뗀 12,031바이트 | 0, 목차 30줄(놓쳤다) | 1, 같은 줄 | 스크립트(3 단계)로 쟀다 |
| 끝 1바이트를 뗀 12,070바이트 | 0, 목차 30줄(놓쳤다) | 1, 같은 줄 | 스크립트(3 단계)로 쟀다 |

### 4. 비밀번호

| 항목 | 결과 | 근거 |
|---|---|---|
| 명령줄 | 같은 컨테이너에서 두 `psql`이 `pg_sleep(3)`을 도는 동안 모든 `/proc/*/cmdline`을 읽었다. `PGPASSWORD`로 넘긴 쪽은 명령줄에 비밀번호가 없었고(`env_cmdline_has_password=0`), 주소(`postgresql://agent_os:<비밀번호>@…`)에 넣은 쪽은 있었다(`url_cmdline_has_password=1`, 양성 대조). 비교는 bash 문자열 비교로 해 비밀번호를 다른 명령의 인자로 넘기지 않았다 | 스크립트(4 단계의 4-1)로 쟀다 |
| 틀린 비밀번호의 오류 글 | `pg_dump`, `pg_restore -d`, `psql`(셋 다 `PGPASSWORD`)과 주소에 넣은 `psql` 넷 모두 `<도구>: error: connection to server at "obu-probe-db-pg" (172.20.0.2), port 5432 failed: FATAL:  password authentication failed for user "agent_os"`이고, 틀린 비밀번호가 든 횟수는 넷 다 0이다. 글에 서버 이름과 IP가 실린다(IP는 실행마다 바뀌었다) | 스크립트(4-2)로 쟀다 |
| 서버 로그 | `docker logs`에 인증 실패 줄 넷(`FATAL:  password authentication failed for user "agent_os"`, `DETAIL:  Connection matched file "/var/lib/postgresql/18/docker/pg_hba.conf" line 128: "host all all all scram-sha-256"`), 틀린 비밀번호와 맞는 비밀번호가 든 줄 0 | 스크립트(4-2)로 쟀다 |
| 이 실행의 모든 표준 오류 | 83개 파일에 맞는 비밀번호가 든 줄 0 | 스크립트(4-2)로 쟀다 |

### 5. 판 내기의 점검

`release.yml`의 점검 단계를 읽었다(이 브랜치의 작업 트리, 커밋 `a8018e79a`). 러너에 실은 이미지를 `docker save`로 받은 파일을 `docker-archive:`로 넘겨 Grype 0.121.3을 두 번(`-o json` 하나, `--only-fixed --fail-on critical` 문턱 하나), Syft 1.57.1을 한 번(`-o spdx-json`) 돌린다. 둘 다 `env`가 digest로 고정한 공식 컨테이너이고 `docs/constitution/tech.md`도 같은 판을 적는다. 프로브는 같은 이미지, 같은 입력 꼴(`docker save` 파일, `docker-archive:`)과 같은 출력 꼴로 돌렸다. 다른 점은 파일을 호스트 폴더 대신 Docker 볼륨에 둔 것이다. 셋째 실행까지는 문턱 실행을 하지 않았고, 셀프 리뷰의 명세 축이 그것을 짚어(일지 2026-12-04-0450 "셀프 리뷰") 넷째 실행에서 5-3으로 더했다. 문턱 실행은 `release.yml`의 `-o table` 대신 `-o json`으로 돌렸다. 판정에 쓰는 것은 종료 코드다.

| 항목 | 옮기지 않은 이미지 | 세 도구를 옮긴 이미지 | postgres 18 이미지(양성 대조) | 근거 |
|---|---|---|---|---|
| Syft(spdx-json) 항목 수 | 96 | 97 | 153 | 스크립트(5 단계의 5-1)로 쟀다 |
| 그 가운데 이름이나 출처에 `postgres`·`libpq`·`pg_dump`·`pg_restore`·`psql`이 든 것 | 0 | 0 | 6(`libpq5`, `postgresql-18`, `postgresql-18-jit`, `postgresql-client-18`, `postgresql-client-common`, `postgresql-common`, 모두 dpkg 목록에서) | 스크립트(5-1)로 쟀다 |
| 옮긴 이미지에만 있는 항목 | | `krb5` 1.21.3(`acquired package info from the following paths: /usr/lib/x86_64-linux-gnu/libkrb5.so.3.3`)과 문서 이름 줄 하나 | | 스크립트(5-1)로 쟀다 |
| Syft(syft-json)의 파일 목록 | | 2,751개 가운데 `/usr/local/bin/pg_dump`, `pg_restore`, `psql`, `/usr/lib/x86_64-linux-gnu/libpq.so.5.18` 넷이 있으나 이 이름의 패키지 항목은 0 | | 스크립트(5-1)로 쟀다 |
| Grype 매치 수 | 270 | 276 | 508 | 스크립트(5-2)로 쟀다 |
| 그 가운데 PostgreSQL 관련 패키지 | 0 | 0 | 0 | 스크립트(5-2)로 쟀다 |
| 옮긴 이미지에만 있는 매치 | | 6, 모두 `krb5` 1.21.3(종류 `binary`, 위치 `libkrb5.so.3.3`): CVE-2007-3149, CVE-2025-24528, CVE-2026-107708, CVE-2026-107778, CVE-2026-40355, CVE-2026-40356 | | 스크립트(5-2)로 쟀다 |
| `krb5` 매치의 심각도와 고친 판(넷째 실행) | | High 다섯(CVE-2007-3149, CVE-2025-24528, CVE-2026-107778, CVE-2026-40355, CVE-2026-40356), Medium 하나(CVE-2026-107708). 고칠 수 있는 것은 CVE-2025-24528 하나이고 고친 판은 1.22다 | | 스크립트(5-3)로 쟀다 |
| 고칠 수 있는 매치(넷째 실행, 심각도별) | 53개: Critical 0, High 5, Medium 36, Low 10, Negligible 2 | 54개: Critical 0, High 6, Medium 36, Low 10, Negligible 2 | 135개: Critical 0, High 33, Medium 64, Low 14, Negligible 0(표시한 등급의 합은 111이고 나머지 24는 이 다섯 등급에 없는 심각도다. 스크립트의 `sevfix`가 총계는 `fixed=`로 찍고 다섯 등급만 따로 찍으며 다른 심각도는 총계에만 센다. 코드를 읽었다. 그 24가 `Unknown`인지는 원본 JSON을 다시 열지 않아 가르지 않았다. 어림) | 스크립트(5-3)로 쟀다 |
| 문턱 실행 `--only-fixed --fail-on critical`의 종료 코드(넷째 실행) | 0 | 0 | 0 | 스크립트(5-3)로 쟀다 |
| 양성 대조 `--only-fixed --fail-on low`(넷째 실행) | | | 2(고칠 수 있는 Low 이상 111건) | 스크립트(5-3)로 쟀다 |

## 해석의 갈래와 양성 대조

- "글자 그대로 같다"가 차이를 잡는가. 틀과 원본은 80줄 다르다고 나왔고, 성공 갈래와 `obu_direct`는 원본과 같다고 나왔다. 같은 비교가 다름과 같음을 모두 냈다.
- (나)의 "복원 전과 같다"가 되돌림인가, 아무것도 돌지 않은 것인가. 가드 두 갈래와 틀린 문장 갈래의 표준 오류에 앞머리의 DROP이 돌았다는 알림(`drop cascades to 9 other objects`)이 있다. 그러니 DROP이 돌고 되돌려진 것이다. 끼운 문장 갈래는 그 문장에 닿았다는 오류 줄도 있다.
- 파이프 갈래의 커밋이 `ON_ERROR_STOP`이 꺼진 탓인가. 같은 `psql` 인자가 가드 갈래와 틀린 문장 갈래에서는 되돌렸다. 갈린 것은 `psql`이 오류를 받았는지다. 자른 덤프를 파이프로만 넣으면 `psql`에는 오류가 없고 입력이 일찍 끝날 뿐이다.
- `--list`가 놓친 까닭이 자른 자리인가. 목차가 잘린 앞 절반은 `--list`가 잡았고, 데이터 쪽을 자른 둘은 놓쳤다. 같은 덤프에 `-f /dev/null`은 셋 다 잡았다. 자른 자리가 갈랐다는 해석에는 이 대조가 있다. `--list`가 목차만 읽는다는 풀이는 이 결과에서 끌어낸 것이고 도구의 코드는 읽지 않았다(어림).
- 명령줄을 읽는 방법이 비밀번호를 찾을 수 있는가. 주소에 넣은 쪽에서 찾았다(양성 대조).
- Syft가 PostgreSQL 파일을 보지 못한 것이 이 입력에서 Syft가 PostgreSQL을 전혀 보지 못한 탓인가. 같은 방법이 postgres 18 이미지에서 dpkg 목록의 PostgreSQL 패키지 여섯을 잡았다. 옮긴 이미지에서도 Syft는 옮긴 파일 넷을 파일 목록에 올렸고, 함께 옮긴 `libkrb5.so.3.3`은 파일에서 `krb5`로 알아봤다. 그러니 옮긴 파일을 훑지 않은 것이 아니라, 훑고도 `pg_dump`·`libpq` 파일을 패키지로 알아보지 않은 것이다. Syft 1.57.1에 이 파일들을 알아보는 규칙이 없다는 풀이는 결과에서 끌어낸 것이고 Syft의 코드는 읽지 않았다(어림).
- Grype의 양성 대조는 반만 있다. Grype가 옮긴 파일의 취약점을 붙인다는 것은 `krb5` 매치 6건이 보였다. PostgreSQL 쪽은 postgres 18 이미지에서도 PostgreSQL 관련 매치가 0이라, 그날의 DB에 18.7을 건드리는 항목이 없었던 것인지 다른 까닭인지 이 프로브가 가르지 못한다. 옮긴 PostgreSQL 파일의 취약점을 Grype가 놓친다는 결론은 Syft가 패키지로 알아보지 않았다는 측정에 기댄다(Grype는 Syft가 알아본 패키지에 취약점을 붙인다. 이것은 도구의 일반 동작을 아는 것으로 적었고 이 프로브가 잰 것은 아니다).

- 문턱 실행의 0이 "걸릴 것이 없다"인가, 문턱이 늘 0을 내는 것인가. 같은 DB와 같은 이미지에 `--fail-on low`를 돌리자 2로 걸렸다(양성 대조). 그리고 0이 나온 세 이미지는 모두 거르지 않은 JSON에서 고칠 수 있는 Critical이 0개였다. 종료 코드와 따로 센 수가 맞았다.

## 재지 못한 것과 어림

- 데이터베이스는 작다. 덤프 약 12KB, 표 일곱에 줄 셋이다. 큰 데이터베이스, 큰 객체, 오래 걸리는 한 트랜잭션 복원의 잠금과 메모리는 보지 않았다. 위젯 관리 서버의 데이터베이스(`widget_admin`)도 보지 않았다.
- 서버가 붙어 있는 동안의 복원은 보지 않았다. DROP이 다른 연결의 잠금을 기다리는지는 모른다.
- 덤프를 자르는 자리는 셋이다(앞 절반, 끝 40바이트, 끝 1바이트). 가운데 바이트가 바뀐 덤프, 다른 자리에서 자른 덤프, 표준 출력으로 받은 덤프(위치 정보가 없는 꼴)에서 `--list`와 `-f /dev/null`이 무엇을 내는지는 보지 않았다.
- 가드는 두 자른 자리에서 되돌렸지만 두 번 다 붙인 `RAISE`가 아니라 흐름이 깨진 자리에서 실패했다. 다른 자리에서 잘려 붙인 글이 `COPY` 데이터의 올바른 줄로 읽히면 되돌리지 못할 수 있다(어림, 재지 않았다). `pg_restore`의 SQL을 먼저 파일로 끝까지 받고 종료 코드가 0일 때만 `psql`에 넣는 길은 재지 않았다.
- 끼운 틀린 문장은 하나, 자리 하나(표 만들기 사이)다. `COPY` 데이터 안의 오류나 제약 위반은 보지 않았다.
- 도구는 `docker run`으로 띄운 컨테이너 안의 bash로 돌렸다. serve 프로세스가 파이썬에서 하위 프로세스로 띄우는 길은 보지 않았다.
- `PGPASSWORD`는 같은 uid가 `/proc/<pid>/environ`에서 읽을 수 있다고 보지만 재지 않았다(어림). 이 프로브는 비밀번호를 `docker run -e`로 넘겼으므로 그 컨테이너의 `docker inspect`에 보였을 것이다(어림, 보지 않았다).
- 서버 로그는 이미지의 기본 로그 설정에서 본 것이다. `log_statement` 같은 설정을 켠 서버는 보지 않았다.
- 5의 `krb5` 매치 6건이 Debian이 고친 판에도 실제로 해당하는지는 보지 않았다. Grype는 파일에서 알아본 판(1.21.3)만 보고, Debian이 그 판에 고침을 덧댔는지는 모른다(어림). 심각도와 고친 판, 문턱 실행의 결과는 넷째 실행에서 봤다(위 표). 그 결과는 그날(2026-12-03에 지은 Grype DB)의 것이고, DB가 바뀌면 같은 이미지도 문턱에 걸릴 수 있다. 판 내기의 점검이 호스트 폴더에서 읽는 것과 이 프로브가 볼륨에서 읽은 것이 같은 결과를 낸다고 보지만 어림이다.
- 모두 윈도의 Docker Desktop 한 곳에서 본 것이다.

## 실행 기록

모두 2026-12-03, 같은 PC. 프로브를 짓기 전에 같은 이미지와 같은 데이터베이스로 `--list`, `-f /dev/null`, 파이프·가드 갈래를 세션 스크래치패드의 스크립트로 한 번 돌려 원본 출력을 봤고(손으로 봤다, 저장소에 두지 않았다), 표지와 갈래는 그 출력을 본 뒤 정했다.

| 실행 | 결과 | 비고 |
|---|---|---|
| 첫째 | 1~4는 측정 20, 측정 아님 0. 5는 측정 아님 2, 그 뒤 셸 문법 오류로 종료 코드 2 | 5에서 uv가 띄운 파이썬이 `/tmp/…` 경로를 찾지 못했다(Git Bash의 경로 변환을 끈 탓). 실행 중에 스크립트를 고쳐, 아직 읽지 않은 끝 부분을 bash가 고친 파일에서 읽어 문법 오류로 끝났다. 정리 트랩은 돌았고 남은 자원은 0이었다(손으로 `docker ps -a`, `volume ls`, `network ls`, `images`를 봤다). 1~4의 출력을 둘째와 `diff`로 견주니(손으로 봤다) 다른 것은 저장소 커밋 줄(경로 탓), 덤프와 자른 덤프의 바이트(2바이트씩 컸다), 컨테이너 IP, 서버 로그의 시각, 표준 오류 줄의 순서뿐이었다 |
| 둘째 | 측정 22, 측정 아님 0, 종료 코드 0, 648초 | 경로를 `cygpath -m`으로 바꾼 판 |
| 셋째 | 측정 22, 측정 아님 0, 종료 코드 0, 692초 | 둘째가 옮긴 이미지에서 SPDX 항목 하나와 Grype 매치 여섯을 더 센 것을 보고, 옮긴 이미지에만 있는 항목과 매치를 찍는 줄을 더한 판. 둘째와 `diff`로 견주어 시각과 더한 줄 말고는 같다(손으로 봤다) |
| 넷째(2026-12-04) | 측정 23, 측정 아님 0, 종료 코드 0, 680초 | 5-3(문턱 실행과 그 양성 대조)을 더한 판. 지금의 `probe.sh`다. Grype DB는 셋째와 같은 2026-12-03T06:27:31Z에 지은 것을 받았고, 5-2까지의 수(매치 270·276·508, `krb5` 여섯)는 셋째와 같았다(출력을 손으로 봤다) |

결과를 본 뒤 바꾼 것: 측정으로 세는 기준은 바꾸지 않았다. 첫째 뒤에 윈도 프로그램에 넘기는 경로를 바꿨고, 둘째 뒤에 찍는 줄(5의 차이)을 더했다. 넷째는 새 단계(5-3)를 더한 것이고, 그 표지는 결과를 보기 전에 정했다.

PR 685의 CodeRabbit 첫 회차(2026-12-04) 뒤 `probe.sh`를 고쳤다. 이 프로브의 PostgreSQL 컨테이너가 떠서 준비된 때만 호스트 포트로 `migrate`와 `operator system-admin`을 돌린다. 두 트랜잭션 갈래(`obu_c_*`)는 비우기의 종료 코드 0(`obu_step1_rc=0`)도 측정 조건으로 본다. Grype 래퍼에 `GRYPE_DB_AUTO_UPDATE=false`를 더해 스캔 사이에 DB가 바뀌지 않게 했다. 넷째 실행까지 기준 스캔과 문턱 스캔이 같은 DB를 읽었는지는 이 설정이 없던 판이라 가르지 않았다(어림). 고친 판은 다시 돌리지 않았다(`bash -n`만 지났다. 한 바퀴가 11분 넘는다).
