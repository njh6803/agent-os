# ops-backup-upgrade backup_roundtrip 프로브

## 무엇을 왜 재나

단독 배포(`deploy/standalone/compose.yaml`)의 백업과 복원을 설계하며 고르려는 것 하나를 본다. "새 이미지를 받지 않고, 이미 배포에 든 이미지 둘(PostgreSQL 이미지와 serve 이미지)만으로 백업과 복원이 되는가"다. 인터넷이 막힌 서버도 지원 대상이어서다. 여기서는 결정하지 않고 본 것만 적는다.

- A. PostgreSQL. compose의 `postgres` 서비스와 같은 설정(uid 999, 읽기 전용 루트, 권한 모두 빼기, `no-new-privileges`, `/var/run/postgresql` tmpfs, `/var/lib/postgresql`에 이름 있는 볼륨)으로 띄운 컨테이너에서 `pg_dump`를 표준 출력으로 받고, 새 볼륨과 다른 비밀번호로 띄운 둘째 컨테이너에 `pg_restore`를 표준 입력으로 넣는다. 같은 이름의 표가 이미 있을 때의 끝도 본다.
- B. 파일 볼륨. serve 이미지 안의 `tar`로 `/app/plugins`와 `/data/traces` 볼륨을 표준 출력으로 묶고, 새 볼륨에 세 가지 길로 풀어 소유와 쓰기 권한을 본다.
- C. Docker, Compose, 두 이미지의 판.

파일은 `probe.sh` 하나다. 단계마다 재려는 상황이 실제로 났다는 표지(읽기 전용 루트가 걸려 있었다, 덤프에 표 둘이 들었다, 복원 전의 표가 덤프와 달랐다, 비밀번호 확인이 복원 전에 두 값을 갈랐다 등)를 보고 `[측정]`이나 `[측정 아님]`을 찍는다. 결과(종료 코드, 오류 줄, 소유)는 본 대로 찍을 뿐 기대와 맞추지 않는다. 그래서 도구가 실패로 끝난 회차도 측정이다. 다만 0이 아닌 종료 코드만으로는 세지 않고, 그 도구가 스스로 찍은 진단 줄(`pg_dump: `, `pg_restore: `, `tar: `로 시작하는 줄)이 있을 때만 센다. `docker`가 명령을 띄우지 못한 실패는 그 줄을 남기지 않는다(아래 "결과를 본 뒤 바꾼 것"). 공유 라이브러리를 읽지 못해 도구가 시작하지 못했을 때 동적 링커가 찍는 줄(`pg_dump: error while loading shared libraries: …`)은 머리가 같아도 세지 않는다(그 절의 마지막 문단). `[측정 아님]`이 하나라도 있거나, 끝에 `obu-probe-` 자원이 남거나, 남은 자원을 묻는 `docker` 조회가 실패하면 종료 코드가 1이다.

## 다시 돌리는 법

저장소 루트에서 친다. 한 바퀴에 56~165초가 걸렸다(스크립트가 끝에 찍는 걸린 시간, 다섯 번. 앞의 세 번은 153~165초였고 넷째가 80초, 다섯째가 56초였다. 다른 까닭은 가르지 않았다).

```bash
bash .scratch/ops-backup-upgrade/probes/backup_roundtrip/probe.sh
```

아래 실행 기록의 앞 세 번은 이 스크립트를 절대 경로로 부르고 `TMPDIR`을 세션 임시 폴더로 준 것이다. 넷째와 다섯째는 저장소 루트(워크트리)에서 위의 상대 경로 꼴로 불렀다. 넷째는 `TMPDIR`만 세션 임시 폴더로 주었고, 다섯째는 따로 주지 않아 셸의 값인 사용자 임시 폴더였다(스크립트는 자기 자리에서 저장소 루트를 찾는다).

필요한 것과 지키는 것:

- Docker 데몬과, 이 PC에 이미 있는 이미지 둘(`postgres:18`, `agent-os-e2e/agent-os-runtime:0.1.0-rc.1`). 모든 `docker run`에 `--pull never`를 주어 없으면 받지 않고 멈춘다. 다른 태그로 보려면 환경 변수 `OBU_PG_IMAGE`, `OBU_RT_IMAGE`.
- bash(Git Bash나 리눅스). 스크립트 머리의 `MSYS_NO_PATHCONV=1`이 Git Bash가 `/app/plugins` 같은 인자를 윈도 경로로 바꾸는 것을 막는다.
- 호스트 포트를 발행하지 않는다. 만드는 컨테이너, 볼륨, 네트워크의 이름은 모두 `obu-probe-`로 시작하고, 시작할 때와 끝날 때 이 스크립트가 쓰는 그 이름들만 지운다. 그래서 이 프로브 둘을 같은 Docker에서 한꺼번에 돌리면 서로의 자원을 지운다.
- 덤프와 tar는 `mktemp -d`로 만든 임시 폴더에 두었다가 지운다. 비밀번호 둘은 돌 때마다 새로 만든 임의의 값이고 출력에 찍지 않는다.

## 판

스크립트(`probes/backup_roundtrip/probe.sh`의 C, A4, B1 단계)로 쟀다. 2026-12-01, 윈도의 Docker Desktop.

| 무엇 | 값 |
|---|---|
| Docker 서버 | 29.9.2 |
| Docker Compose | v5.6.1 |
| `postgres:18` 이미지 ID | `sha256:3cccc725163a95947178f4da5e9bf16add75cb286170ac5a2cd2f6513534955d` |
| `postgres:18`의 RepoDigests | `postgres@sha256:b9f6b8ff03b62f3cfd9d9ba3fe56226a9991c79d3fb46fd46536263bf02be553`. compose 파일이 두 PostgreSQL 서비스에 고정한 digest(값 하나)와 같다 |
| `agent-os-e2e/agent-os-runtime:0.1.0-rc.1` 이미지 ID | `sha256:95ea20a480e231f638084141542c61c4182f5b2bda34eaa68b878f1c1c0230f1` |
| `postgres:18` 안의 도구 | `pg_dump`, `pg_restore`, `psql` 모두 `/usr/bin`에 있고 18.7 (Debian 18.7-1.pgdg13+2). `tar`는 GNU tar 1.35, `gzip`은 1.13 |
| serve 이미지 안의 도구 | `tar`는 GNU tar 1.35(`/usr/bin/tar`), `gzip`은 1.13(`/usr/bin/gzip`) |
| 호스트(Git Bash)의 tar | GNU tar 1.34. 목록을 보는 데만 썼다(손으로 봤다, `tar --version`) |

## 결과

근거 칸의 "스크립트"는 모두 `probes/backup_roundtrip/probe.sh`이고 괄호는 그 단계다. 값은 2026-12-01의 셋째 실행에서 옮겼고, 앞의 두 실행도 아래에 따로 적은 바이트 수 말고는 같았다. 측정으로 세는 조건을 좁힌 판의 넷째 실행은 그 출력을 읽어 아래 표의 값(종료 코드, 오류 줄, 줄 수, 소유, 항목 수, 바이트 수)과 하나씩 대 봤고 같았다(손으로 봤다). 지금 판의 다섯째 실행은 넷째의 출력과 `diff`로 견주었다(손으로 봤다). 252줄 가운데 다른 줄은 열다섯이다. 컨테이너의 IP(세 줄), tar의 바이트 수(두 줄), tar 목록에 찍힌 시각(아홉 줄), 걸린 시간(한 줄)이다.

### A. PostgreSQL

두 컨테이너 모두 `docker inspect`가 `user=999:999 read_only=true cap_drop=["ALL"] security_opt=["no-new-privileges:true"] tmpfs={"/var/run/postgresql":""} init=true ports={}`를 냈고, 컨테이너 안에서 `/`와 `/tmp`에 파일을 만들면 `Read-only file system`으로 실패했으며, 안의 프로세스는 uid 999, `CapPrm`·`CapEff`·`CapBnd`가 모두 0, `NoNewPrivs: 1`이었다. 이 표지가 있는 실행만 A의 측정으로 셌다.

원본 데이터는 표 둘이다. `obu_items`(기본 키가 있다, 5000줄, 한글 문자열과 bytea 칸)와 `obu_log`(기본 키가 없다, 자동 번호 칸과 `obu_items`를 가리키는 외래 키, 2000줄, bytea 칸의 절반은 NULL). 내용은 줄 수와 모든 칸을 이어 붙인 md5로 견준다.

| 항목 | 결과 | 근거 |
|---|---|---|
| A1 비밀번호 없이 `pg_dump` | `docker exec <컨테이너> pg_dump -U agent_os -d agent_os -Fc`가 종료 코드 0, 표준 오류 0줄. 호스트에 받은 파일은 415,330바이트이고 첫 5바이트가 `PGDMP`이며, 그 파일의 목차(`pg_restore -l`)에 표 둘의 정의와 데이터가 있었다 | 스크립트(`probes/backup_roundtrip/probe.sh`의 A1 단계)로 쟀다 |
| A1 비밀번호가 쓰이지 않았다는 표지 | `docker exec`의 환경에 `PGPASSWORD`·`PGPASSFILE`·`PGHOST`가 없었고, 같은 방법의 `psql` 연결은 유닉스 소켓이었으며(`inet_server_addr()`가 null), `pg_hba.conf`의 첫 규칙이 `local all all trust`였다. TCP는 127.0.0.1과 ::1만 `trust`이고 나머지는 `scram-sha-256`이다(다른 컨테이너에서 TCP로 틀린 값을 주면 거절된 것은 A2). 그래서 유닉스 소켓의 `trust` 규칙으로 붙었다고 본다 | 표지 셋과 규칙은 스크립트(`probes/backup_roundtrip/probe.sh`의 A1 단계)로 쟀다. 마지막 문장은 그 셋에서 미룬 것이다 |
| A1 임시 파일이 필요해 실패하나 | 실패하지 않았다. `/`와 `/tmp`가 읽기 전용인 채로 위의 덤프가 0으로 끝났고 오류 줄이 없었다. 본 것은 7000줄, 415KB 덤프, `-Fc`를 표준 출력으로 내는 길 하나다 | 스크립트(`probes/backup_roundtrip/probe.sh`의 A 준비와 A1 단계)로 쟀다 |
| A2 표준 입력으로 `pg_restore` | 새 볼륨의 둘째 컨테이너(복원 전 `obu_` 표 0개)에 `docker exec -i <둘째> pg_restore -U agent_os -d agent_os`가 종료 코드 0, 표준 오류 0줄 | 스크립트(`probes/backup_roundtrip/probe.sh`의 A2 단계)로 쟀다 |
| A2 줄 수와 내용 | 같다. 원본과 복원본이 둘 다 `obu_items` 5000줄, `obu_log` 2000줄이고 md5가 같았다. 한글 문자열의 UTF-8 바이트(`ed959ceab880…eb8ba4`, 호스트에서 낸 값과도 같다)와 bytea(`00ff10804e554c00`)도 같았다. 서버 인코딩은 UTF8 | 스크립트(`probes/backup_roundtrip/probe.sh`의 A 준비와 A2 단계)로 쟀다 |
| A2 복원 뒤 둘째 컨테이너의 비밀번호 | 값 2 그대로다. 같은 네트워크의 다른 컨테이너에서 TCP로 값 2는 붙었고(종료 코드 0, `inet_server_addr()`가 null이 아니다) 값 1은 `FATAL:  password authentication failed for user "agent_os"`로 거절됐다(종료 코드 2). 저장된 비밀번호 검증 값(`pg_authid.rolpassword`)도 복원 전후로 같았다. 복원 전 대조에서 같은 확인이 두 값을 갈랐다(첫째에 값 1은 붙고 값 2는 거절, 둘째에 값 2는 붙고 값 1은 거절) | 스크립트(`probes/backup_roundtrip/probe.sh`의 A2 단계)로 쟀다 |
| A3-1 표가 이미 있는데 옵션 없이 | 종료 코드 1. 오류 줄 여섯(`relation "obu_items" already exists`, `relation "obu_log" already exists`, `relation "obu_log_seq_seq" already exists`, `COPY failed for table "obu_items": ERROR:  duplicate key value violates unique constraint "obu_items_pkey"`, `multiple primary keys for table "obu_items" are not allowed`, `constraint "obu_log_item_id_fkey" for relation "obu_log" already exists`). 마지막 줄은 `pg_restore: warning: errors ignored on restore: 6`. 복원 뒤 `obu_items`는 복원 전 상태 그대로(5001줄)이고, 기본 키가 없는 `obu_log`는 덤프의 줄이 덧붙어 4001줄이 됐다(복원 전 2001줄에 2000줄) | 스크립트(`probes/backup_roundtrip/probe.sh`의 A3-1 단계)로 쟀다 |
| A3-2 `--clean --if-exists` | 종료 코드 0, 오류 줄 0. 두 표 모두 덤프와 같아졌다(5000줄, 2000줄) | 스크립트(`probes/backup_roundtrip/probe.sh`의 A3-2 단계)로 쟀다 |
| A3-3 `--single-transaction`만 | 종료 코드 1. 오류 줄 하나(`pg_restore: error: could not execute query: ERROR:  relation "obu_items" already exists`)에서 멈췄고, 표준 오류의 마지막 줄은 그 오류가 되찍은 명령(`Command was: CREATE TABLE …`)의 끝인 `);`이다. 두 표 모두 복원 전 상태 그대로다(5001줄, 2001줄) | 스크립트(`probes/backup_roundtrip/probe.sh`의 A3-3 단계)로 쟀다 |
| A3-4 `--clean --if-exists --single-transaction` | 종료 코드 0, 오류 줄 0. 두 표 모두 덤프와 같아졌다 | 스크립트(`probes/backup_roundtrip/probe.sh`의 A3-4 단계)로 쟀다 |
| A4 이미지 안의 도구 | 위 "판" 표의 `postgres:18` 줄 | 스크립트(`probes/backup_roundtrip/probe.sh`의 A4 단계)로 쟀다 |

A3의 네 갈래는 둘째 컨테이너 안에 갈래마다 새 데이터베이스(`obu_a3_1`~`obu_a3_4`)를 만들어 돌렸다. 먼저 덤프를 옵션 없이 복원해 같은 이름의 표를 만들고(종료 코드 0), 한 줄을 바꾸고 표마다 한 줄을 더해 덤프와 다르게 만든 뒤 갈래의 `pg_restore`를 돌렸다. 복원 전의 두 표가 덤프와 달랐던 실행만 측정으로 셌다.

### B. 파일 볼륨

백업할 `/app/plugins` 볼륨은 새 이름 있는 볼륨을 붙여 한 번 띄운 뒤(이미지의 26항목이 복사됐다) 파일 셋(하나는 한글 이름, 하나는 모드 600), 폴더 둘, 링크 하나를 더하고 `README.md`를 지운 것이다(31항목). 이미지의 내용과 다르게 만들어, 복원이 이미지의 내용이 아니라 백업의 내용을 냈는지 가른다. 내용은 파일의 sha256과 항목마다의 종류·모드·경로·링크 대상을 이어 붙인 값으로 견준다.

| 항목 | 결과 | 근거 |
|---|---|---|
| B1 기본 사용자 | 이미지 설정(`Config.User`)이 `10001:10001`이고 컨테이너 안의 `id`가 uid 10001, gid 10001, 이름 `agentos` | 스크립트(`probes/backup_roundtrip/probe.sh`의 B1 단계)로 쟀다 |
| B1 `tar`와 `gzip` | 둘 다 있다(위 "판" 표) | 스크립트(`probes/backup_roundtrip/probe.sh`의 B1 단계)로 쟀다 |
| B1 두 폴더의 소유 | `/app/plugins`와 `/data/traces` 모두 `10001:10001`, 모드 755. `/app/plugins` 아래 26항목도 모두 `10001:10001`이고 `/data/traces`는 비어 있다 | 스크립트(`probes/backup_roundtrip/probe.sh`의 B1, B2, B4 단계)로 쟀다 |
| B2 tar로 묶어 표준 출력으로 받기 | `docker run --rm --read-only -v <볼륨>:/app/plugins:ro <이미지> tar -C /app/plugins -czf - .`가 종료 코드 0, 표준 오류 없음. 받은 파일은 5.7KB이고 호스트의 `gzip -t`가 0 | 스크립트(`probes/backup_roundtrip/probe.sh`의 B2 단계)로 쟀다 |
| B2 tar 안의 소유 | 호스트의 `tar --numeric-owner -tvzf`로 본 32항목(맨 위 `./` 포함)이 모두 `10001/10001`. `--numeric-owner` 없이 보면 `agentos/agentos`로, 이름도 함께 적혀 있다 | 스크립트(`probes/backup_roundtrip/probe.sh`의 B2 단계)로 쟀다 |
| B3-a 새 빈 볼륨을 `/app/plugins`에 붙이고 기본 사용자로 지운 뒤 풀기 | 성공. 풀기 전에 볼륨에 이미지의 26항목이 먼저 복사돼 있었고, `find … -delete`가 0, `tar -C /app/plugins -xzf -`가 0. 복원된 볼륨은 맨 위 폴더와 31항목이 모두 `10001:10001`이고 내용이 백업한 볼륨과 같다(지운 `README.md`가 돌아오지 않았다). 그 뒤 `/app/plugins`에 붙여 기본 사용자로 파일 쓰기도 0 | 스크립트(`probes/backup_roundtrip/probe.sh`의 B3-a 단계)로 쟀다 |
| B3-b 새 빈 볼륨을 `/restore`에 붙이고 기본 사용자로 풀기 | 실패. tar가 종료 코드 2, 표준 오류 56줄(첫 줄 `tar: ./models: Cannot mkdir: Permission denied`, 마지막 줄 `tar: Exiting with failure status due to previous errors`). `/restore`는 `0:0`, 모드 755였고 볼륨은 빈 채로 남았다 | 스크립트(`probes/backup_roundtrip/probe.sh`의 B3-b 단계)로 쟀다 |
| B3-b 그 볼륨을 `/app/plugins`에 붙이면 | 빈 채로 남은 그 볼륨에 이미지의 내용이 복사됐다(26항목, 이미지의 것과 같은 값, 모두 `10001:10001`). 백업의 내용은 없다. 기본 사용자로 파일 쓰기는 0 | 스크립트(`probes/backup_roundtrip/probe.sh`의 B3-b 단계)로 쟀다 |
| B3-c 새 빈 볼륨을 `/restore`에 붙이고 `--user 0`으로 풀기 | 성공. 컨테이너의 `id`가 uid 0이었고 tar가 종료 코드 0, 표준 오류 없음. 복원된 볼륨은 맨 위 폴더(`/restore`로 붙인 볼륨의 뿌리)와 31항목이 모두 `10001:10001`이고 내용이 백업한 볼륨과 같다. 그 뒤 `/app/plugins`에 붙여 본 내용과 소유도 같고(이미지의 내용이 섞이지 않았다) 기본 사용자로 파일 쓰기도 0 | 스크립트(`probes/backup_roundtrip/probe.sh`의 B3-c 단계)로 쟀다 |
| B4 `/data/traces`의 B2 | 같다. 새 볼륨을 붙이면 뿌리가 `10001:10001`, 모드 755였고(이미지의 폴더가 비어 복사될 것은 없다), 파일 둘과 폴더 하나를 쓴 뒤 `tar -C /data/traces -czf - .`가 0, 네 항목이 모두 `10001/10001` | 스크립트(`probes/backup_roundtrip/probe.sh`의 B4 단계)로 쟀다 |
| B4 `/data/traces`의 B3-a | 같다. 새 빈 볼륨을 `/data/traces`에 붙여 지우기 0(지울 것이 없었다), 풀기 0. 내용이 백업한 볼륨과 같고 모두 `10001:10001`이며 기본 사용자로 파일 쓰기도 0 | 스크립트(`probes/backup_roundtrip/probe.sh`의 B4 단계)로 쟀다 |

## 재지 않은 것과 어림

아래는 위 표에서 끌어내고 싶어지지만 이 프로브가 가르지 않은 것이다. 근거로 들 때는 어림이라고 적는다.

- A3은 `agent_os` 데이터베이스가 아니라 같은 서버의 다른 이름 데이터베이스에서 돌렸다. `-C` 없는 `pg_restore`는 덤프에 적힌 데이터베이스 이름을 쓰지 않으니 `agent_os`에서도 같다고 보지만 어림이다(그 데이터베이스에서 돌려 보지 않았다).
- 표는 이 프로브가 지은 둘이고 agent-os의 실제 표(마이그레이션이 만든 것)가 아니다. 실제 표에서 `--clean`이 걸리는 것이 있는지는 보지 않았다.
- `--clean`은 덤프에 든 것만 지우고 다시 만든다. 복원할 데이터베이스에 덤프에 없는 표(더 새 판의 마이그레이션이 만든 표)가 있을 때 그 표가 남는지는 보지 않았다. 남는다고 보지만 어림이다.
- `pg_dump`가 임시 파일 없이 끝난 것은 7000줄, 415KB에서 본 것이다. 훨씬 큰 데이터베이스, 큰 객체(large object), 나란히 뜨는 덤프(`-j`, 폴더 형식이 필요하다)는 보지 않았다.
- B3-c에서 root의 tar가 소유를 10001로 낸 것이 tar에 적힌 숫자 때문인지 이름(`agentos`) 때문인지는 가르지 않았다. 이 이미지에서는 이름 `agentos`가 uid 10001이라 두 길의 답이 같다. 그 이름이 없거나 다른 uid인 이미지로 풀 때의 결과와, 풀 때 `--numeric-owner`를 주면 숫자로 고정되는지는 보지 않았다.
- B3-b에서 빈 볼륨은 이미지에 없는 경로에 먼저 붙었어도 나중에 `/app/plugins`에 붙이자 이미지의 내용과 소유를 받았다. 기능 계획(`.scratch/ops-backup-upgrade/plan.md`)이 적은 "root 컨테이너가 먼저 붙여 파일을 쓴 볼륨이 root 소유로 남았다"의 두 갈래 가운데 "먼저 붙은 이미지에 경로가 없었다"만으로는 그렇게 되지 않는다는 한 번의 관찰이다. root 소유의 파일이 든 볼륨을 붙이는 갈래는 여기서 돌리지 않았으므로, "볼륨에 파일이 있었던 것이 갈랐다"는 아직 어림이다.
- 모두 윈도의 Docker Desktop 한 곳에서 본 것이다. 리눅스 서버의 Docker Engine에서 이름 있는 볼륨의 첫 복사와 소유가 같은지는 보지 않았다. 표준 출력의 이진 데이터를 파일로 받는 것도 Git Bash의 `>`로만 보았다.
- B의 세 길은 serve 이미지를 `docker run`으로 한 번 띄우는 것이다. 돌고 있는 `serve` 컨테이너에 `docker exec`로 tar를 돌리는 길과, serve가 쓰는 중인 볼륨을 묶을 때의 일관성은 보지 않았다.

## 실행 기록

모두 2026-12-01, 같은 PC.

| 실행 | 결과 | 비고 |
|---|---|---|
| 첫째 | 측정 14, 측정 아님 0, 종료 코드 0, 164초 | 덤프 415,330바이트, 플러그인 tar 5,706바이트, 트레이스 tar 284바이트 |
| 둘째 | 측정 14, 측정 아님 0, 종료 코드 0, 165초 | 첫째 뒤에 찍는 줄만 고친 판. 덤프 415,330바이트, 플러그인 tar 5,715바이트, 트레이스 tar 283바이트 |
| 셋째 | 측정 14, 측정 아님 0, 종료 코드 0, 153초 | 둘째 뒤에 B2의 안내 글 한 줄("파일 넷"을 "파일 셋, 폴더 둘"로)만 고친 판. 덤프 415,330바이트, 플러그인 tar 5,715바이트, 트레이스 tar 284바이트 |
| 넷째 | 측정 14, 측정 아님 0, 종료 코드 0, 80초 | 셋째 뒤에 측정으로 세는 조건을 좁힌 판(아래). 덤프 415,330바이트, 플러그인 tar 5,715바이트, 트레이스 tar 283바이트 |
| 다섯째 | 측정 14, 측정 아님 0, 종료 코드 0, 56초 | 넷째 뒤에 `tar`를 보는 조건을 같은 기준으로 맞춘 판(아래). 지금의 `probe.sh`다. 덤프 415,330바이트, 플러그인 tar 5,711바이트, 트레이스 tar 285바이트 |

결과를 본 뒤 바꾼 것: 첫째 실행 뒤에 찍는 줄 셋을 고쳤다. A3의 "표준 오류의 마지막 줄"이 A3-3에서 빈 줄로 나와(오류가 되찍은 명령 뒤에 빈 줄이 붙는다) 빈 줄을 건너뛰게 했고, A3의 첫 오류 줄 대신 오류 줄 전부(여덟까지)를 찍게 했으며, B2에 `--numeric-owner` 없이 본 첫 줄(소유 이름)을 더했다. 셋째 실행까지는 측정으로 세는 표지와 견주는 기준을 바꾸지 않았다. tar의 바이트 수는 실행마다 몇 바이트씩 달랐다(묶인 폴더의 시각이 실행마다 다르다고 보지만 어림이다).

셋째 실행 뒤, PR 직전 리뷰(CodeRabbit CLI)의 지적을 받아 측정으로 세는 조건 넷을 좁혔다. 견주는 값의 기준은 바꾸지 않았다.

- A1과 B2의 실패 갈래. 앞 판은 `pg_dump`나 `tar`가 0이 아닌 코드로 끝나면 그것만으로 측정으로 셌다. `docker`가 명령을 띄우지 못해도 0이 아닌 코드가 나므로, 그 도구가 찍은 진단 줄(`pg_dump: `, `tar: `로 시작)이 있을 때만 세게 했다.
- A3의 네 갈래. 앞 판은 복원 전 상태를 만들었다는 것만 보고 셌다. 재려는 `pg_restore`가 0으로 끝났거나 `pg_restore: `로 시작하는 진단 줄을 남겼을 때만 세게 했다.
- B3-a, B3-b, B3-c, B4의 복원 뒤 읽기. 앞 판은 복원 뒤 볼륨의 다이제스트를 읽지 못해도 "다르다"로 찍었다. "읽지 못했다"로 따로 찍고 그 회차를 측정 아님으로 세게 했다.
- 끝 단계. 남은 자원을 묻는 `docker` 조회가 실패하면 결과가 비어 "남은 것 없음"으로 읽혔다. 조회마다 종료 코드를 받아 하나라도 실패하면 종료 코드 1로 끝나게 했다.
- 찍는 줄도 그에 맞춰 고쳤다. B2의 `[측정]` 줄이 "볼륨을 묶었다" 대신 "볼륨에 tar 를 돌렸다"를 쓰고(실패 갈래에서도 맞는 말이 되게), A1, A3의 네 갈래, B2, B3-a, B3-b, B3-c, B4의 `[측정 아님]` 줄에 새 조건을 더해 적었으며, 끝 단계에 조회의 결과 한 줄을 더했다.

넷째 실행 뒤, 커밋 전 셀프 리뷰의 지적을 받아 B3-a, B3-b, B3-c, B4가 `tar`를 보는 조건을 위의 A1·B2와 같은 기준으로 맞췄다. 넷째 실행의 판에서 B3-b와 B3-c는 표준 오류의 줄 어디에든 `tar:`가 있으면 셌고(`sh: 1: tar: not found`에도 맞는다), B3-a와 B4는 안쪽 스크립트가 찍는 `tar_rc=` 줄이 있는지만 봤다(그 줄은 셸이 `tar`를 찾지 못한 127에도 찍힌다). 네 단계 모두 `tar`가 0으로 끝났거나 `tar: `로 시작하는 줄이 있을 때만 세게 했다. 찍는 줄은 바꾸지 않았다.

좁힌 조건이 실제로 지난 길은 이렇다(넷째와 다섯째 실행이 같다). A3-1과 A3-3은 `pg_restore`가 종료 코드 1로 끝났고 `pg_restore: error:` 줄이 있어 진단 줄 쪽으로 측정이 됐다. B3-b는 `tar`가 종료 코드 2로 끝났고 `tar: `로 시작하는 줄이 있었다. 다만 넷째 실행의 판은 B3-b의 그 조건을 아직 줄 머리로 고정하지 않은 판이었고, 줄 머리로 고정한 조건을 지난 것은 다섯째 실행이다. A1, B2, B3-a, B3-c, B4는 성공 갈래였다.

좁힌 조건이 걸러 내야 하는 회차(`docker`가 도구를 띄우지 못했다, 셸이 도구를 찾지 못했다, 복원 뒤 볼륨을 읽지 못했다, 조회가 실패했다)는 두 실행에서 나지 않았고 Docker로 일부러 일으켜 보지도 않았다. 대신 판정 함수 `tool_diag`를 이 `probe.sh`에서 글자 그대로 꺼내 가짜 표준 오류 파일 일곱 가지로 불러 봤다(손으로 봤다, 2026-12-01, Git Bash. 세션 스크래치패드의 스크립트이고 저장소에 두지 않았다). 센 것은 `tar: ./agents: Cannot mkdir: Permission denied`, `pg_dump: error: …`, `pg_restore: error: …` 줄이고, 세지 않은 것은 `sh: 1: tar: not found`, 줄 가운데에 `tar:`가 든 줄, `Error response from daemon: …`, 빈 파일이다. 이 확인은 함수의 판정만 본 것이다. 단계의 조건식 전체, 복원 뒤 볼륨을 읽지 못한 회차, 조회가 실패한 회차는 이 확인에 들지 않았다.

`docker`의 실패가 도구의 진단 줄을 남기지 않는다는 전제는 손으로 봤다(2026-12-01, 같은 PC의 Git Bash). `docker exec obuhand-none pg_dump --version`은 `Error response from daemon: No such container: obuhand-none`(종료 코드 1)을, 떠 있는 컨테이너에 없는 실행 파일을 보낸 `docker exec <컨테이너> obuhand-nosuchtool --version`은 `OCI runtime exec failed: …executable file not found in $PATH`(종료 코드 127)를, 도구가 없는 이미지의 `docker run --rm --pull never --name obuhand-sh python:3.12-slim-trixie sh -c "pg_dump --version"`은 `sh: 1: pg_dump: not found`(종료 코드 127)를 냈다. 셋 다 도구 이름으로 시작하지 않는다.

다섯째 실행 뒤, PR의 CodeRabbit 리뷰가 옆 프로브(`pg_tools_and_major`)에 낸 지적을 받아 `tool_diag`가 동적 링커의 줄을 세지 않게 맞췄다. 공유 라이브러리를 읽지 못해 도구가 시작하지 못하면 동적 링커가 도구를 부른 이름을 머리에 달아 `pg_dump: error while loading shared libraries: …`(종료 코드 127)를 찍고, 그 줄은 도구의 진단 줄과 머리가 같다. 그 줄의 꼴과 그것을 본 명령은 옆 폴더의 `pg_tools_and_major/README.md` "결과를 본 뒤 바꾼 것"의 마지막 항목에 적었다. 이 프로브의 넷째와 다섯째 실행의 저장한 출력에는 그 문구가 없어(grep으로 봤다. 그 출력은 실행한 세션의 임시 폴더에 있어 저장소에는 없다) 지난 판정은 그대로이고, 고친 것은 두 프로브의 기준을 같게 두려는 것이다. 이 판으로 프로브를 다시 돌리지는 않았다. `tool_diag`를 다시 꺼내 가짜 표준 오류 파일 아홉 가지로 불러 봤다(손으로 봤다, 2026-12-01, Git Bash. 위와 같은 스크래치패드의 스크립트다). 앞의 일곱은 위와 같았고, 더한 둘(`tar: error while loading shared libraries: …`, `pg_dump: error while loading shared libraries: …`)은 세지 않았다. `tar`의 줄은 옆 프로브에서 본 `pg_dump`의 줄에서 도구 이름만 바꾼 것이다.
