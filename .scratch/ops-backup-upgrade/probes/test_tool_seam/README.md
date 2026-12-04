# ops-backup-upgrade test_tool_seam 프로브

## 무엇을 왜 재나

윈도 개발 PC에는 PostgreSQL 도구(`pg_dump`, `pg_restore`, `psql`)가 없다. 명세의 Testing Decisions "도구를 띄우는 이음매"는 시험에서 그 도구를 테스트 데이터베이스 컨테이너(`compose.test.yaml`의 `agent-os-test-postgres`) 안에서 `docker exec -i`로 부르기로 했다. 셀프 리뷰의 명세 축이 이 길이 새 이음매인데 재지 않았다고 짚어(일지 2026-12-04-0450 "셀프 리뷰"), 로컬에서 서는지를 잰다.

회차는 넷이고 셈은 `tools/probe_kit.py`의 `Rounds`다.

- dump: 파이썬 `subprocess`가 `docker exec -i <컨테이너> pg_dump -Fc`의 표준 출력을 바이트로 받는다. 표지는 받은 바이트가 `PGDMP`로 시작하고, 같은 바이트를 표준 입력으로 넣은 `pg_restore -f /dev/null`이 0으로 끝나는 것이다. 윈도의 파이프가 바이너리를 바꾸면 이 표지가 서지 않는다.
- truncated(대조): 끝 40바이트를 뗀 덤프를 같은 길로 넣은 `pg_restore -f /dev/null`이 0이 아니고 오류 글에 `end of file`이 실린다. 표준 입력이 실제로 도구에 닿는다는 표지다. 입력을 버리고 0으로 끝나는 해석과, 컨테이너에 닿지 못해 다른 까닭으로 실패하는 해석을 이 회차가 가른다.
- restore: `pg_restore -f -`가 낸 SQL 앞에 `DROP SCHEMA public CASCADE; CREATE SCHEMA public;`을 붙여, 덤프에 없는 표 하나를 둔 다른 데이터베이스에 `psql --single-transaction -v ON_ERROR_STOP=1`로 넣는다. 표지는 `psql`이 0이고, 0x00~0xff를 한 바이트씩 든 행 256개와 그 256바이트를 이어 붙인 행 하나의 md5가 md5 꼴(16진 32자)로 읽혀 원본과 같으며, 덤프에 없던 표가 0개인 것이다. md5 조회가 실패하면 빈 값끼리 같다고 읽지 않고 측정 아님이다.

준비(데이터베이스 둘, 원본 표, 대상의 덤프에 없는 표, 원본의 md5)가 하나라도 실패하면 회차를 돌지 않고 종료 코드 2다. 끝에 만든 데이터베이스를 지우지 못하면 회차의 결과와 상관없이 종료 코드 1이다.
- port: 도구가 컨테이너 안에서 돌므로 TCP로 붙을 때는 호스트의 포트(25432)가 아니라 컨테이너 안의 포트(5432)다. 표지는 `PGPASSWORD`와 `-h localhost -p 5432`가 0이고 `PGDMP`를 내며, `-p 25432`는 0이 아니고 오류 글에 25432가 실리는 것이다. 이 회차는 포트만 가른다. 컨테이너 안의 `localhost` 접속은 인증 규칙이 `trust`라 비밀번호를 묻지 않으므로(아래 "재지 못한 것"), `PGPASSWORD`가 쓰였다는 표지는 없다.

데이터베이스는 돌 때마다 임의의 이름(`seamprobe_<16진 8자>_a`, `_b`)으로 테스트 컨테이너 안에 만들고 끝에 지운다. 비밀번호는 `compose.test.yaml`의 시험 전용 값이다.

## 다시 돌리는 법

저장소 루트에서 친다. 테스트 컨테이너가 떠 있어야 한다.

```bash
docker compose -f compose.test.yaml up -d --wait
uv run python .scratch/ops-backup-upgrade/probes/test_tool_seam/probe.py
```

## 잰 판

| 것 | 판 |
|---|---|
| 저장소 | `a8018e79a`(이 브랜치의 기준 커밋. 프로브는 커밋하지 않은 작업 트리에서 돌았다) |
| Docker Desktop 데몬 | 29.9.2 |
| 테스트 컨테이너의 도구 | `pg_dump (PostgreSQL) 18.7 (Debian 18.7-1.pgdg13+2)`, 이미지는 `compose.test.yaml`의 digest |
| 파이썬 | 3.12.10(윈도, `uv run`) |

## 결과(2026-12-04, 두 번 돌렸다)

처음 실행은 측정 4회차, 측정 아님 0회차, 종료 코드 0이었다(스크립트가 찍은 값). 아직 커밋하지 않은 이 스크립트로 돌렸으므로 근거의 종류는 손으로 본 것이다(명령은 위 "다시 돌리는 법"). 위 "잰 판" 표의 판은 `docker version --format '{{.Server.Version}}'`, `docker exec agent-os-test-postgres pg_dump --version`, `uv run python --version`으로 손으로 봤다.

둘째 실행은 PR 직전 리뷰(CodeRabbit CLI)가 짚은 넷을 고친 판이다. md5 조회의 실패를 빈 값으로 받던 것, 대상의 덤프에 없는 표를 만들었는지 보지 않던 것, truncated 회차가 오류 글의 내용을 보지 않던 것, 끝에 데이터베이스를 지우지 못해도 0으로 끝나던 것이다(일지 2026-12-04-0450 "PR 직전 리뷰"). 표지를 좁힌 것은 결과를 본 뒤이지만, 좁힌 표지가 첫 실행의 찍은 값(오류 글의 `end of file`, 32자 md5)에서도 섰으므로 첫 실행의 판정이 바뀌지 않는다. 커밋 `be27403d0` 위의 아직 커밋하지 않은 고친 작업 트리로 돌렸으므로 근거의 종류는 처음 실행과 같이 손으로 본 것이고, 측정 4회차, 측정 아님 0회차, 종료 코드 0이었다(스크립트가 찍은 값). 찍은 값은 아래 표와 같았다(원본 md5 `7673c0a250072170991666da6dc5cfde`, 덤프의 sha256 앞 16자 `2815924ac527e940`). 끝난 뒤 `docker exec agent-os-test-postgres psql -U agent_os -d agent_os -At -c "select count(*) from pg_database where datname like 'seamprobe_%'"`가 0이었다(손으로 봤다).

| 회차 | 찍은 값 |
|---|---|
| dump | `pg_dump` 0, 2,892바이트, 머리 `PGDMP`, 끝까지 풀기 0 |
| truncated | 끝까지 풀기 1, `pg_restore: error: could not read from input file: end of file` |
| restore | `pg_restore -f -` 0, `psql` 0, 대상의 md5가 원본(`7673c0a2…`)과 같았고 덤프에 없던 표 0개 |
| port | 컨테이너 안 5432는 0(2,892바이트), 호스트 포트 25432는 1(`connection to server at "localhost" (::1), port 25432 failed: Connection refused`) |

그래서 명세의 이음매는 둘을 받는다. 도구를 띄우는 명령의 앞머리(`docker exec -i <컨테이너>`)와, 도구가 볼 접속 정보(컨테이너 안의 호스트와 포트)다. 시험이 서버에 넘기는 데이터베이스 주소(호스트의 25432)를 그대로 도구에 넘기면 port 회차처럼 붙지 못한다.

## 재지 못한 것

- CI. GitHub Actions의 `python` 잡은 테스트 데이터베이스를 서비스 컨테이너로 붙이고 그 이름은 정해지지 않는다. 그 컨테이너를 `docker exec`로 부를 수 있는지는 재지 않았다. 명세는 이 길이 서지 않으면 CI에서 앞머리를 비우고 러너에 같은 주 판의 도구를 까는 길로 바꾼다고 적었다(어림).
- 리눅스 셸과 리눅스 파이썬에서 도는지. 이 PC의 윈도 파이썬에서만 돌았다.
- 비밀번호를 환경으로 넘기는 길. 테스트 컨테이너의 인증 규칙(`pg_hba_file_rules`)은 `local`과 `127.0.0.1`, `::1`이 `trust`이고 그 밖의 주소만 `scram-sha-256`이다(2026-12-04에 `docker exec agent-os-test-postgres psql … -c "select … from pg_hba_file_rules"`로 손으로 봤다). 그래서 port 회차의 0은 비밀번호가 맞았다는 뜻이 아니다. 운영처럼 다른 컨테이너에서 서비스 이름으로 붙는 길은 단독 배포 e2e가 본다(명세 Testing Decisions).
- 덤프가 큰 경우(수백 MB). 이 회차의 덤프는 2,892바이트다. `subprocess.run`의 `capture_output`은 덤프를 메모리에 모두 받는다.
