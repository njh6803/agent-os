# 2026-12-09 (21:29) 위젯 쪽 복원 명령 (ops-backup-upgrade 05)

브랜치 `feature/05-widget-restore-command`, 워크트리 `.claude/worktrees/05-widget-restore-command-45c2a5`. 모델 Sonnet 5.5. 티켓은 `.scratch/ops-backup-upgrade/issues/05-widget-restore-command.md`다. 고정점은 `origin/dev`의 merge-base `04255f231`이다.

## 사용자 프롬프트

이 세션은 다른 세션이 연 것이라 첫 메시지가 그 세션의 위임문이다. 사용자가 직접 친 말은 없다. 위임문의 원문은 컨텍스트 압축으로 잃어 요지만 남았다(글자 그대로의 인용이 아니다).

> 사용자(위임한 세션, 요지): 기능 `ops-backup-upgrade`의 티켓 05(`widget-admin backup restore <이름> --backups <폴더> [--yes]`)를 구현해 PR을 열고 규약대로 병합까지 마친다. 티켓과 명세와 ADR을 먼저 읽고, 고칠 파일과 영향을 세 줄로 적은 뒤 시작한다. 막는 티켓 03(#695)과 04(#697)는 병합됐다. `agent-os backup restore`의 꼴과 `RestoreVolume` 포트, 02(#694)의 위젯 쪽 만들기 명령을 따른다. 형제 티켓 09가 나란히 돌아 어댑터와 포트와 서버 시험과 `openapi.json`에서 겹칠 수 있으니 푸시 전에 `origin/dev`를 합쳐 다시 확인한다. 로컬 모델 시험이 병합 조건 범위에 들면 `--yes` 없이 쳐 비용을 보인 뒤 사용자 확인으로만 `--yes`를 쓴다. 계약이 바뀌면 병합 전에 사용자 승인을 받는다.

## 만든 것

- `widget_admin/backups.py`: 복원의 규칙과 어댑터. `restore_problem`(받는 백업 확인), `compare_product`·`ProductOrder`·`OwnBuild`(제품 판 견주기), `restore_summary`, `without_data_lines`·`tool_error_tail`(데이터 줄 거르기), `HeldLocks`와 `LocalBackups.try_restore_locks`(두 잠금), `inspect`, `verify_dump`, `restore_database`(비우는 문장 + `pg_restore -f -` → `psql --single-transaction`, `\if true` … `\endif`와 가드 문장, 흘리다 끊기면 `psql`을 끊는 `_feed`·`_pump`). Agent OS 쪽 `adapters/backups.py`의 사본이고 폴더 묶음과 폴더 단계는 없다.
- `widget_admin/backup_command.py`: `restore_command`, `write_tool_error`가 만들기와 복원에서 같은 거름을 지난다.
- `widget_admin/database.py`: `known_revisions`(마이그레이션 파일만 읽어 사슬을 얻는다)와 이를 위해 뽑은 `_alembic_config`. `widget_admin/main.py`: `backup restore` 하위 명령과 조립.
- 시험: `tests/widget_admin/test_restore_command.py`(새, 43개), `tests/widget_admin/test_backup_rules.py`에 규칙 단위 시험.
- 문서: `.claude/rules/widget-admin.md`(복원 항목, 도구 오류 글 항목, 서버 잠금 항목), `README.md`의 명령 목록, 카나리아 명세 `widget_admin_rule_backup_restore.toml`(새)과 `widget_admin_rule_backup_tool_error.toml`(기대 구절 갱신).

## 티켓이 정하지 않아 이 세션이 고른 것

- 규칙 문서의 복원 항목은 "차례의 1~5와 7"을 명세 "복원 명령"의 번호로 적고 그 명세 이름을 문장에 붙였다.
- 제품 판의 숫자는 아홉 자리까지만 읽는다(`[0-9]{1,9}`). 더 긴 숫자는 `int`의 자리 수 제한으로 `ValueError`가 나므로 "읽지 못한 판"으로 거절한다. Agent OS 쪽 사본에는 없는 차이다.
- 위젯 쪽 `_tail`이 꼬리 64KiB를 자르기 전에 데이터 줄을 먼저 거른다. 자른 뒤에 거르면 64KiB를 넘는 `CONTEXT:` 줄의 라벨이 잘려 값이 그대로 남는다. 이것도 Agent OS 쪽 사본과 다르다(같은 틈이 거기에도 있다. 아래 "다음").
- 덤프 멤버가 디렉터리 같은 일반 파일이 아닌 묶음은 `_MissingMember`를 잡아 "database.pgdump를 찾지 못했다."로 거절한다. Agent OS 쪽 `verify_dump`와 `restore_database`는 이것을 잡지 않는다(묶음 쪽만 잡는다).

## 시험과 구현에서 드러난 것

- 새 시험은 구현과 함께 쓰여 처음부터 초록이었고, 시험이 빨개지는 것은 보지 못했다. 변이로 시험이 실제로 잡는지 재 보지 않았다.
- 셀프 리뷰에서 명세 축이 `database.pgdump`가 디렉터리인 묶음으로 `verify_dump`를 불러 트레이스백(`_MissingMember`)이 나는 것을 직접 재현했다. 일지 2026-12-08-2102가 05에서 다시 보기로 한 Minor였고 지금 고쳤다.

## 셀프 리뷰(표준 축 + 명세 축)

범위: base `04255f231`, 변경 파일 9개와 미추적 2개, 커밋 0개. 표준 축은 sonnet·high, 명세 축은 세션 모델이다. Critical·Major는 없었다.

고친 것:
- 표준 축 Minor(Duplicated Code): `known_revisions`가 `WidgetAdminDatabase._config`의 설정 네 줄을 복사했다. `_alembic_config(versions)`로 뽑아 둘이 함께 쓴다.
- 명세 축 (c)1: 위 "덤프 멤버가 일반 파일이 아닌 묶음". 시험 `test_덤프_멤버가_일반_파일이_아닌_묶음은_글_한_줄로_실패한다`(두 갈래).
- 명세 축 (c)2: 아홉 자리 제한과 표 시험 두 줄.
- 명세 축 (c)3: 64KiB를 넘는 데이터 줄. 시험 `test_64KiB를_넘는_데이터_줄은_잘리기_전에_거른다`. 고치기 전 판에서 빨간지는 손으로 보지 않았다.
- 명세 축 (a)1: 위젯 쪽 시험에 없던 롤백 시험 다섯(흘리다 끊기면 `psql`을 끊음 두 갈래, 대조군, 둘째 도구가 못 뜨면 첫째를 거둠, 진짜 `psql`이 `\endif` 없이 입력이 닫히면 되돌림)을 Agent OS 쪽 시험에서 옮겼다.
- 표준 축 Nit: `main.py` 독스트링 둘에 `backup restore`와 `pg_restore`를 더했다. 데이터 줄 거름이 `ERROR:`·`STATEMENT:` 줄이 값을 되울리는 길을 닫지 않는다는 한 줄을 주석에 더했다.
- 명세 축: `README.md`의 명령 목록에 `restore`를 더했다. 규칙 문서에 복원 전 읽기 확인이 `_one_line`으로 한 줄만 붙인다는 것과 번호 체계를 밝혔다. 카나리아 명세 머리의 "둘로"를 "둘에서 셋으로"로 고쳤다.

남긴 것과 이유(Minor·Nit, 병합을 막지 않는다):
- `_skim(path, members)`의 출력 인자(표준 축 Minor), `restore_command`와 `_restore_under_locks`의 같은 여덟 인자(Data Clumps), `yes: bool` 신호 인자: Agent OS 쪽 사본과 같은 꼴이라 둘을 함께 고칠 때로 미룬다.
- 데이터 줄 거름이 `STATEMENT:`와 들여쓴 `CONTEXT:` 줄을 거르지 않는 것: Agent OS 쪽과 같은 설계다. `ERROR:` 줄이 값을 되울리는 길은 `psql`이 하는 일이라 바꿀 수 없다. 규칙 문서는 거르는 라벨만 말하고 있다.
- 시험이 실제 `widget-admin serve`를 띄우지 않고 잠금만 쥔 보조 프로세스를 쓰는 것: Agent OS 쪽 시험과 같은 수준이다. 서버가 그 잠금을 쥐는지는 03이 본다.
- 복원 도중 Ctrl+C에서 트레이스백만 나오고 "다시 친다"는 글이 없는 것: 같은 백업으로 다시 치면 끝까지 간다. 일지 2026-12-08-2102도 보류한 항목이다.
- 02 티켓의 "05가 그 자리에 더한다" 문장: 닫힌 기록이라 고치지 않는다.
- 리눅스에서만 도는 `kill -9` 시험 갈래: 이 PC(윈도)에서는 돌지 못했다. CI의 리눅스 잡이 돌린다.

## PR 직전 리뷰

`coderabbit-review` 서브에이전트가 CodeRabbit CLI 0.7.5로 돌았다(`Plan: Free`, `Seat: not assigned`였지만 리뷰는 끝까지 돌았다). 지적 0건, 종료 코드 0, 12개 파일(출처: 서브에이전트 보고). 서브에이전트가 diff를 읽고 따로 낸 소견(실행으로 확인한 것이 아니다):

- `_copy_member`가 멤버의 종류를 보지 않아, 이름만 맞는 링크 순환 묶음이 `RecursionError`를 낼 수 있다는 소견. 순환 링크의 실제 동작은 재 보지 않았다. 일반 파일일 때만 열게 고쳤고 시험을 링크 갈래로 넓혔다(`getmember(...).isfile()`, 시험은 자기를 가리키는 링크로 거절을 확인).
- 보류(Minor): `ERROR:`·`STATEMENT:` 줄이 틀린 값을 되울릴 수 있다는 것(Agent OS 쪽 사본과 같게 열어 두었고 주석에 적었다), 덤프를 두 번 복사하고 두 번 푸는 비용(명세가 정한 순서), `psql`을 못 띄울 때 `pg_restore`의 `stdout` 파이프 객체가 닫히지 않는 것, `try_lock`이 못 쥐었을 때 이전 값을 남기는 것(이 명령은 인스턴스를 한 번만 쓴다), `verify_dump`의 `/dev/null`(운영은 리눅스 도구).

푸시 뒤 보안 검토 플러그인이 `backups.py`의 `pg_restore -f -` 출력을 `psql`에 흘리는 길을 MEDIUM으로 짚었다. 덤프에 심은 `psql` 메타 명령이 도구를 도는 쪽에서 실행될 수 있다는 지적이다. 이 맥락에서는 해당하지 않는다고 판단했다. 이유는 둘이다. 복원하는 파일은 운영자가 쥔 백업 폴더의 것이라 그 폴더에 쓸 수 있는 쪽은 이미 데이터베이스 접속 정보와 같은 신뢰를 가진다. 이 PC의 테스트 컨테이너 `pg_restore`는 18.7(`docker exec agent-os-test-postgres pg_restore --version`으로 봤다)이라 `\restrict` 보호가 든 판으로 알고 있으나(웹 요약이 아니라 공개된 보안 공지의 기억이고 재 보지 않았다), 운영 이미지의 클라이언트 판은 이번에 보지 않았다. 아래 "다음"에 둔다. Agent OS 쪽 04도 같은 길이다.

## CI와 봇 리뷰

PR은 [#703](https://github.com/njh6803/agent-os/pull/703)이다. dev에 티켓 09(#702)가 먼저 병합돼 `origin/dev`를 합쳤고 충돌은 없었다(병합 커밋 `03946d323`. 09는 `agent_os` 쪽만 건드려 이 변경과 겹치지 않았다). 머리 `03946d323`에서 검사가 `visual`을 뺀 전부 통과했다(`tools/wait_ci.py`의 출력으로 봤다). `visual`은 pnpm 설치 단계의 `npm error ECONNRESET`(네트워크)로 실패했고 이 변경과 무관한 것으로 읽어 실패한 잡만 다시 돌렸다(`gh run rerun <실행> --failed`). 집계 검사 `verify`는 `visual`이 빨개서 같이 빨갰다.

CodeRabbit 첫 회차(머리 `03946d323`)는 Major 1, Minor 3을 냈고 넷 모두 코드와 대 보니 맞아서 고쳤다.

- Major, `PGHOSTADDR`가 복원 대상을 바꾼다: `_tool_environment`가 환경을 그대로 물려줘, `PGHOSTADDR`가 있으면 `-h`로 준 주소 대신 그 주소에 접속한다. 접속 대상을 바꾸는 `PGHOSTADDR`·`PGHOST`·`PGPORT`·`PGUSER`·`PGDATABASE`·`PGSERVICE`·`PGSERVICEFILE`를 도구 환경에서 뺀다. 시험은 가짜 `pg_restore`가 자기 환경에 그 변수가 있는지 적게 해 `PGPASSWORD`만 남는 것을 본다. 고치기 전 판에서 빨간 것은 보지 못했다(시험을 고친 뒤에 썼다). 규칙 문서에 한 문장을 더했다. 카나리아는 기대 구절을 건드리지 않아 사전 확인만 돌려 통과했다. Agent OS 쪽 사본에도 같은 틈이 있다(아래 "다음").
- Minor, 두 도구의 오류 글이 한 줄로 붙는다: 비지 않은 글만 줄바꿈으로 잇는다. 시험 `test_두_도구가_모두_오류를_내면_줄을_바꿔_잇는다`.
- Minor, `path.is_file()`이 `ENAMETOOLONG` 등으로 예외를 내면 트레이스백이다: `OSError`를 읽지 못한 백업으로 거절한다. 시험은 `Path.is_file`을 예외를 내는 대역으로 바꿨다. 리눅스에서 진짜 긴 이름으로 재 보지는 않았다.
- Minor, 시험 정리 단계가 이미 죽은 sleeper의 PID에 SIGTERM을 다시 보낸다: 리눅스에서 SIGKILL을 보냈으면 다시 보내지 않는다.

반영 커밋 `4871c9ecc`를 푸시하고 `@coderabbitai review`를 남겼다. 머리 `4871c9ecc`에서 검사 열둘이 모두 통과했고 `llm`만 건너뛰었다(`tools/wait_ci.py`의 출력으로 봤다. `visual` 재실행 뒤의 결과도 이 머리에서 초록이다). CodeRabbit은 "Review finished"로 답했고 새 지적은 없었다(증분 리뷰라 이미 본 커밋은 다시 보지 않는다고 답에 적혀 있다). `claude-review`는 Nit 하나를 냈다.

- Nit, `_spawn`이 `arguments[0] == "pg_restore"`라는 문자열 비교로 표준 출력을 파이프로 둘지 정한다: 둘째 회차라 Critical과 Major만 고치는 규칙대로 보류한다. 부르는 곳이 둘뿐이고 Agent OS 쪽 `adapters/backups.py`에도 같은 비교가 있어(`grep`으로 두 줄을 봤다), 한쪽만 `capture_stdout` 인자로 바꾸면 두 사본이 갈라진다. 같은 고침을 두 쪽에 함께 할 때 처리한다.

## 검증 결과

근거의 종류: 아래 수치는 이 세션에서 명령을 쳐서 출력을 직접 본 것이다.

- `uv run python tools/run_checks.py`(리뷰 반영 전의 코드): pytest 9486개 가운데 둘이 빨갰다(`tests/adapters/test_filesystem.py`의 파일 교체 재시도와 `tests/tools/test_rerun_runner.py`의 오염 재실행). 둘 다 홀로 돌리면 통과했고 이 변경과 무관하다(부하에서만 빨간 시간 시험, 한 바퀴 20분, web-verify 26분). web-verify는 통과했다.
- 리뷰 반영 뒤: `uv run pytest tests/widget_admin -q` 376개 통과, `uv run ruff check .`과 `ruff format` 통과, `uv run pyright` 0, `uv run lint-imports`는 반영 전에 통과했고 이번 반영은 import를 바꾸지 않았다. 반영 커밋 `4871c9ecc`의 pre-commit이 pytest·pyright·web-verify·변이 표 검사까지 모두 통과했다. 이 반영 직전에 변이 4번만 홀로 돌려 빨간 것을 다시 봤다(기대대로 빨강, 소스 원본은 복구된 것을 확인했다).
- 카나리아: `widget_admin_rule_backup_restore.toml` 통과 4(claude 2.1.325, 실험군 셋이 두 구절을 글자 그대로 옮겼고 대조군은 "없음", 섞임 0). `widget_admin_rule_backup_tool_error.toml`은 기대 구절을 셋으로 바꿔 통과 4. 나머지 위젯 규칙 명세 셋(서버 잠금 등)은 본문을 건드리지 않아 사전 확인(`--preflight`)만 돌려 통과했다. 리뷰 반영에서 규칙 문서에 문장을 더한 뒤에는 세 명세 모두 사전 확인만 다시 돌렸다.
- `-m llm`·`-m llm_widget`·`-m llm_portal`·`-m llm_local`은 돌리지 않았다. 바뀐 경로가 `widget-admin/`과 `tests/`와 `.claude/rules/`와 `.scratch/`와 `README.md`뿐이라 `operations.md`가 정한 병합 조건의 범위(`adapters/` 전체, `channel/`, `main.py` 등)에 들지 않는다. 이 `main.py`는 `src/agent_os/main.py`가 아니라 `widget-admin/src/widget_admin/main.py`다.

## 회고

후보를 새로 올리지 않는다. 사건은 둘이고 둘 다 일지에만 남긴다.

1. 검증 러너가 부하에서 시간 단언 둘을 빨갛게 했다. 대기열 306이 받아들여 닫은 종류의 새 사례라 새 항목이 없다. 홀로 돌려 통과했다.
2. 새 시험을 구현과 함께 써서 빨간 것을 보지 못했다. 원칙 II의 "테스트 먼저"를 이 세션이 지키지 못한 사건이다. 대기열에서 같은 사건의 회차를 찾아 세어 보지는 않았다. 이 일지에 적어 두고 retro가 센다.

## 다음

- Agent OS 쪽 `adapters/backups.py`에도 같은 틈이 둘 있다. 꼬리 64KiB를 자른 뒤 데이터 줄을 거르는 것(큰 `CONTEXT:` 줄의 값이 남는다)과 제품 판의 긴 숫자(`ValueError`)다. 위젯 쪽은 이번에 고쳤다. Agent OS 쪽에도 같은 고침을 하는 작은 티켓을 둘지는 사용자가 정한다.
- Agent OS 쪽 `verify_dump`와 `restore_database`가 `database.pgdump`가 일반 파일이 아닌 묶음에서 `_MissingMember`를 잡지 않는 것도 같은 쪽에서 고친다.
- 복원이 `pg_restore -f -`의 출력을 `psql`에 흘리므로, 배포 이미지의 `pg_restore`와 `psql` 판이 덤프에 심은 `psql` 메타 명령을 막는 `\restrict` 줄을 내는지 본다(보안 검토 플러그인의 MEDIUM 지적). Agent OS 쪽과 위젯 쪽이 같은 길이다. 이 PR은 보지 않았다.
- Agent OS 쪽 `adapters/backups.py`의 도구 환경도 `PGHOSTADDR` 등 접속 대상 변수를 뺀다. 위젯 쪽은 이번에 CodeRabbit의 Major로 고쳤고 Agent OS 쪽 사본은 같은 틈이 있다고 코드를 읽고 판단했을 뿐 재 보지 않았다.
- 05가 닫혔으므로 `ops-backup-upgrade`에서 복원 쪽의 남은 티켓은 단독 배포 왕복(14)이다.
