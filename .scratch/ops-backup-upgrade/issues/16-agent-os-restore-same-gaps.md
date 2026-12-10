# 16: Agent OS 쪽 복원 명령에도 위젯 쪽에서 고친 틈을 막는다

**What to build:** 위젯 쪽 복원 명령(05, PR #703)을 만드는 동안 셀프 리뷰와 CodeRabbit이 위젯 쪽 코드의 틈 여섯을 짚어 위젯 쪽에서 고쳤다. 위젯 쪽 복원은 Agent OS 쪽 복원(04)의 사본이라, 같은 틈이 Agent OS 쪽 `src/agent_os/adapters/backups.py`와 `src/agent_os/http/backups.py`에도 있다고 코드를 읽어 판단했다(아래 표). 이 티켓은 같은 틈을 Agent OS 쪽에서 막는다. 운영자가 `agent-os backup restore`를 쳤을 때 보이는 것은 지금보다 나빠지지 않고, 아래 입력에서 트레이스백이나 값 노출이 사라지고 글 한 줄이 찍힌다.

| # | 틈 | 지금 Agent OS 쪽에서 일어난다고 읽은 일 | 읽은 자리 |
|---|---|---|---|
| 1 | 도구 오류 글을 자르고 나서 데이터 줄을 거른다 | 도구가 64KiB를 넘는 `CONTEXT:` 줄을 찍으면, 꼬리 64KiB를 자르는 자리에서 그 줄의 앞머리(`CONTEXT:`)가 잘려 나가고 뒷부분(표의 값)이 남는다. 그 뒤에 거르는 `tool_error_tail`은 줄 머리의 표지로 가르므로 남은 조각을 거르지 못해 표준 에러에 값이 찍힌다(원칙 V) | `adapters/backups.py`의 `_tail`, `http/backups.py`의 `without_data_lines`·`tool_error_tail` |
| 2 | 제품 판의 숫자 길이에 상한이 없다 | `0.1.0` 대신 `1`을 5000번 쓴 숫자 같은 판이 머리 정보에 있으면 `int()`가 숫자 길이 상한(`ValueError`)에 걸려 트레이스백이 난다. 예외 없이 견줘져야 한다 | `http/backups.py`의 `_PRODUCT_VERSION`, `version_key` |
| 3 | 덤프 멤버가 일반 파일이 아닌 백업이 트레이스백을 낸다 | `database.pgdump`가 디렉터리 같은 멤버이면 `_copy_member`가 `_MissingMember`를 올리는데, `verify_dump`와 `restore_database`는 그 예외를 잡지 않는다(`verify_bundle`과 `restore_folder`는 잡는다) | `adapters/backups.py`의 `verify_dump`·`restore_database`·`_copy_member` |
| 4 | 접속 대상을 바꾸는 PG 환경 변수가 도구에 간다 | 도구 환경에서 `AGENT_OS_DATABASE_URL`만 빼서, `PGHOSTADDR`가 `-h`보다 앞서 주소를 정해 복원이 URL이 가리키지 않은 서버를 비울 수 있다 | `adapters/backups.py`의 `_tool_environment` |
| 5 | 백업 파일의 상태를 읽다 난 예외가 트레이스백이다 | `inspect`가 `path.is_file()`을 감싸지 않아, `ENAMETOOLONG` 같은 `OSError`가 나면 읽지 못한 백업이 아니라 트레이스백이다 | `adapters/backups.py`의 `inspect` |
| 6 | 두 도구의 오류 글이 한 줄로 붙는다 | `_tail_of(restore_errors) + _tail_of(psql_errors)`가 줄바꿈 없이 이어 두 도구의 글이 한 줄이 된다 | `adapters/backups.py`의 `_pipe_restore` |

여섯 모두 위젯 쪽에서는 고쳤다(PR #703의 `widget-admin/src/widget_admin/backups.py`). 다만 틈 2의 위젯 쪽 고침은 숫자 길이를 9자리로 막는 것이라 판 내기 도구가 낼 수 있는 긴 판을 막는다. 이 티켓이 Agent OS 쪽과 함께 위젯 쪽도 다시 고친다. 근거 문장의 종류: 위 표는 **코드를 읽은 것**이고 Agent OS 쪽에서 재현해 보지는 않았다. 위젯 쪽 고침과 시험은 PR #703의 일지(`docs/journal/2026-12-09-2129-widget-restore-command.md`)에 있고, 고치기 전 판에서 빨간 것을 본 시험은 일부뿐이다(그 일지의 회고). 그래서 이 티켓을 하는 세션은 고치기 전에 실패하는 시험부터 쓰고 표의 읽기가 맞는지 먼저 재 본다(원칙 II). 읽기가 틀린 항목이 있으면 그 항목은 고치지 않고 티켓에 이유를 적는다.

덧붙여 시험 정리 단계의 같은 모양 하나도 같이 고친다. `tests/test_backup_restore_command.py`의 `kill -9` 시험(리눅스 갈래)의 `finally`가 이미 `SIGKILL`로 죽인 sleeper의 PID에 `SIGTERM`을 다시 보낸다. PID가 다른 프로세스에 다시 배정되면 그 프로세스에 신호가 갈 수 있다. 위젯 쪽은 `SIGKILL`을 보냈으면 다시 보내지 않게 고쳤다.

**고치는 자리의 제약.** 틈 1은 거르는 규칙의 자리를 정해야 한다. 거르는 규칙(`without_data_lines`)은 `http/backups.py`에 있고 어댑터는 `agent_os.http`를 import하지 못한다(원칙 IV, `.claude/rules/adapters.md`). 위젯 쪽은 한 모듈이라 `_tail` 안에서 거른 뒤 자른다. Agent OS 쪽은 자리를 구현 세션이 고르되, 거르는 규칙이 두 곳에 갈라져 사본이 생기지 않게 한다. 포트(`BackupVolume`)의 모양이 바뀌면 `.claude/rules/adapters.md`와 `http.md`의 해당 문장도 같이 고친다.

근거는 05의 PR 본문과 일지, 명세 `.scratch/ops-backup-upgrade/spec.md`의 "복원 명령", "받는 백업과 판 견주기", "실패의 기록"의 "데이터 줄은 서버 기록에도 싣지 않는다"다. 결정은 ADR 0068 결정 "복원"이다.

**Blocked by:** 04, 05

**Status:** ready-for-agent

### 고침(위 표의 1~6과 시험 정리)

- [ ] 틈 1: 도구 오류 글에서 데이터 줄(`CONTEXT:`·`DETAIL:`·`QUERY:`·`LINE n:`와 이어진 줄)을 거른 뒤 마지막 줄들을 센다. 거르는 규칙은 한 곳에만 둔다
- [ ] 틈 2: 제품 판의 숫자가 아무리 길어도 `int()`의 길이 상한(`ValueError`)으로 터지지 않고, 판 내기 도구가 낼 수 있는 판은 읽힌다. 판 내기 도구의 판 꼴(`tools/release.py`의 `_VERSION`, 앞자리 0이 없는 숫자)은 숫자 길이에 상한이 없다(코드를 읽었다). 그래서 상한을 두어 긴 숫자를 읽지 못한 판으로 거절하면, 이 빌드의 판이 그 상한을 넘을 때 `compare_product`가 `NOT_NEWER`를 돌려 더 새 백업의 복원 거절이 풀린다(PR #704의 CodeRabbit 지적). 길이에 상한을 두지 않는 방법은 숫자를 `int()`로 바꾸지 않고 글자로 견주는 것이다. 앞의 0을 뗀 뒤 글자 수가 많은 쪽이 크고 글자 수가 같으면 글자 순서로 견준다. 상한을 두는 방법을 고르면 그 값이 판 내기 도구가 낼 수 있는 판을 막지 않는 까닭을 티켓에 적는다
- [ ] 틈 2의 위젯 쪽 복사본: 05가 `widget_admin/backups.py`의 `_PRODUCT_VERSION`에 둔 9자리 상한(`{1,9}`)도 같은 결함이다. 같은 방법으로 고친다. 위젯 쪽도 이 빌드의 판을 읽지 못하면 `NOT_NEWER`로 본다
- [ ] 틈 3: `verify_dump`와 `restore_database`가 일반 파일이 아닌 덤프 멤버를 "데이터베이스 덤프를 찾지 못했다" 같은 글 한 줄의 실패로 돌려준다. 위젯 쪽은 `getmember(member).isfile()`로 가르고 `_MissingMember`를 잡는다
- [ ] 틈 4: 도구 환경에서 `AGENT_OS_DATABASE_URL`과 함께 `PGHOSTADDR`·`PGHOST`·`PGPORT`·`PGUSER`·`PGDATABASE`·`PGSERVICE`·`PGSERVICEFILE`를 뺀다. 비밀번호는 `PGPASSWORD`로만 넘기는 규칙은 그대로다
- [ ] 틈 5: `inspect`가 파일 상태를 읽다 난 `OSError`를 읽지 못한 백업(`readable=False`)으로 돌려준다
- [ ] 틈 6: 두 도구의 오류 글을 비지 않은 것만 줄바꿈으로 잇는다
- [ ] 시험 정리: `kill -9` 시험의 정리 단계가 이미 `SIGKILL`을 보낸 sleeper에 `SIGTERM`을 다시 보내지 않는다

### 시험(틈마다 고치기 전에 빨간 것을 먼저 본다)

- [ ] 틈 1: 가짜 `pg_restore`(또는 `psql`)가 표지 글을 든 64KiB 넘는 `CONTEXT:` 줄을 찍고 실패하면, 표준 에러에 `ERROR:` 줄은 남되 표지 글이 없다. 선례는 위젯 쪽 `test_64KiB를_넘는_데이터_줄은_잘리기_전에_거른다`
- [ ] 틈 2: `tests/test_backup_rules.py`의 제품 판 견주기 표에 긴 숫자 줄을 더한다. 숫자 길이가 `int()` 상한(4300자리)을 넘는 두 판(`"1"*5000 + ".0.0"`과 `0.1.0-rc.` 뒤에 `"1"*5000`)이 예외 없이 견줘지고 크기 순서가 맞는다. 이 빌드의 판이 10자리 숫자(`1.1234567890.0`)이고 백업이 `2.0.0`이면 `NEWER`다. 위젯 쪽 `tests/widget_admin/test_backup_rules.py`의 같은 두 줄(지금은 `UNREADABLE`을 기대한다)은 새 기대에 맞춰 고친다
- [ ] 틈 3: 덤프 멤버가 디렉터리(그리고 링크)인 백업은 복원이 1로 끝나고 표준 에러에 글 한 줄이며 데이터베이스와 폴더가 그대로다. 선례는 `test_덤프_멤버가_일반_파일이_아닌_묶음은_글_한_줄로_실패한다`
- [ ] 틈 4: 가짜 `pg_restore`가 자기 환경에 접속 대상 변수가 있는지 적게 해, 부모에 그 변수를 심고 복원하면 `PGPASSWORD`만 남는다. 선례는 `test_도구_환경에서_접속_대상을_바꾸는_변수를_뺀다`
- [ ] 틈 5: `Path.is_file`이 `OSError`를 내게 바꾸면 복원이 읽지 못한 백업으로 거절하고 1이다. 선례는 `test_파일_상태를_읽지_못하면_읽지_못한_백업으로_거절한다`
- [ ] 틈 6: 두 도구가 모두 오류를 내면 표준 에러의 두 글이 서로 다른 줄이다. 선례는 `test_두_도구가_모두_오류를_내면_줄을_바꿔_잇는다`
- [ ] 만들기 명령(01)도 같은 오류 글 찍기 자리(`write_tool_error`)를 쓰므로, 틈 1의 시험을 만들기 쪽에서도 한 번 돈다

### 범위 밖

- 두 사본을 함께 바꿔야 하는 정리: `_spawn`이 `arguments[0] == "pg_restore"`라는 문자열 비교로 표준 출력을 가르는 것과 `_skim`이 인자 리스트에 멤버를 쌓는 출력 인자(둘 다 위젯 쪽과 Agent OS 쪽에 같은 모양이 있다). PR #703의 둘째 회차에서 Nit·Minor로 보류했고, 한쪽만 바꾸면 사본이 갈라진다
- 배포 이미지의 `pg_restore`와 `psql` 판이 덤프에 심은 `psql` 메타 명령을 막는 `\restrict` 줄을 내는지 보는 것. 두 쪽 모두에 걸리고 배포 이미지를 띄워야 알 수 있어 이 티켓의 코드 고침과 따로다(PR #703 일지 "다음")

### 검증

- [ ] `CLAUDE.md`의 검증 명령이 모두 초록이다. `src/agent_os/adapters/`를 고치므로 `-m llm`과 로컬 모델 시험(`--yes` 없이 쳐 비용을 사용자에게 보인 뒤)도 친다
