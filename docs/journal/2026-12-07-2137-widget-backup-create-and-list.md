# 2026-12-07 (21:37) 위젯 쪽 백업 만들기와 목록 명령 (ops-backup-upgrade 02)

브랜치 `feature/02-widget-backup-create-and-list-commands`, 워크트리 `.claude/worktrees/admiring-bouman-42d61e`. 모델 Sonnet 5.5 / high. 티켓은 `.scratch/ops-backup-upgrade/issues/02-widget-backup-create-and-list-commands.md`다. 고정점은 `origin/dev`의 merge-base `4e45ee8e8`(01의 병합 커밋)이다.

## 사용자 프롬프트

이 세션은 다른 세션이 연 것이라 첫 메시지가 그 세션의 위임문이다. 사용자가 직접 친 말은 없고, 결정을 사용자에게 묻지 않았다. 원문은 이렇다.

> 사용자(위임한 세션): Background (from the session that started this one):
> Agent OS의 백업 기능(`.scratch/ops-backup-upgrade/`)은 티켓 열다섯 장으로 나뉘어 있다. 티켓 01(`agent-os backup create`와 `backup list` 명령, PR 690)이 방금 `dev`에 squash로 병합돼 티켓 02의 막힘이 풀렸다(02는 01만 기다렸다). 실행 중인 형제 세션은 티켓 12와 13의 워크트리뿐이라 02와 파일이 겹치지 않는다. 모델 Sonnet 5.5, 노력 high를 쓴다. 명세는 `.scratch/ops-backup-upgrade/spec.md`, 결정은 ADR 0068이다.
>
> Task:
> /implement .scratch/ops-backup-upgrade/issues/02-widget-backup-create-and-list-commands.md
>
> 범위는 티켓 02 하나이고 "티켓까지"(셀프 리뷰, 검증, 일지, 커밋)다. 시작 전에 이렇게 한다.
> - `git fetch origin` 뒤 `origin/dev` 위에서 브랜치를 딴다. 티켓 01(PR 690)이 `origin/dev`에 병합됐고 로컬 `dev`는 낡았을 수 있다.
> - 이 PC의 주 체크아웃(`C:\project\agent`)은 병합 직후 `dev`가 원격보다 뒤처져 있다(`주 체크아웃 미갱신: 루트는 dev`). 워크트리에 들어가기 전에 Skill 도구로 `tidy-checkouts`를 돈다.
> - 티켓 01의 시험 이음매(`tests/backup_tools.py`의 `tooling_for`, `replace_tooling`)를 쓴다. 01의 일지 `docs/journal/2026-12-05-0551-agent-os-backup-create-and-list.md`의 "다음"을 읽는다.
> - 병합은 이 세션이 규약대로 반영과 병합까지 한다.

## 만든 것

- `widget-admin/src/widget_admin/backups.py`(새): 이름, 머리 정보와 실패의 기록, 실패의 글, 목록의 행, 지울 것 고르기(`prunable`), 백업 폴더(`LocalBackups`), 만들다 만 것 치우기, 백업 하나 만들기. 위젯 쪽에는 바깥을 모르게 지킬 core가 없어 01처럼 `http`와 `adapters`로 나누지 않고 한 모듈에 둔다(`widget_admin.database`도 같은 까닭으로 나누지 않았다).
- `widget-admin/src/widget_admin/backup_command.py`(새): `create_command`, `list_command`, `write_tool_error`(도구 오류 글의 마지막 20줄을 표준 에러에. 티켓 05의 복원 명령도 이 한 자리를 쓰게 한다).
- `widget-admin/src/widget_admin/exit_codes.py`(새): 종료 코드 상수. `backup_command`와 `main`이 서로 가져오지 않게 따로 뒀다.
- `widget-admin/src/widget_admin/main.py`, `database.py`: `backup create`와 `backup list` 인자, 조립 함수 `_backup_tooling`(시험이 갈아 끼운다), `DatabaseUrl.parts()`.
- `tests/backup_tools.py`: 위젯 쪽 짝(`widget_tooling_for`, `use_widget_tooling`, `replace_widget_tooling`, `use_widget_clock`, `hold_widget_lock`). 01의 이음매는 `agent_os.main`을 갈아 끼우므로 그대로 쓸 수 없었다.
- `tests/widget_admin/test_backup_command.py`, `test_backup_rules.py`(새): 시험 69개(PR 직전 리뷰 반영으로 둘을 더했다).
- `.claude/rules/widget-admin.md`: 백업 항목 둘을 더하고 "서버의 실패 하나는 한 줄"의 범위를 서버로 좁혔다(`writing-for-agents`를 먼저 불렀다).
- `README.md`: 위젯 관리 서버의 명령 수와 모듈 목록을 고쳤다.
- `.scratch/ops-backup-upgrade/probes/widget_backup_create_mutations.toml`(변이 여덟), `.../probes/canary/widget_admin_rule_backup_tool_error.toml`(카나리아).

## 티켓이 정하지 않아 이 세션이 고른 것

- 머리 정보의 `trigger`는 01과 같이 `command`, `now`, `schedule` 셋을 읽는다. 위젯 쪽 명령은 `command`만 만들지만, "서버 명령이 만든 것만 센다"는 구분이 뜻을 가지려면 다른 트리거를 읽을 수 있어야 한다.
- `--keep`은 1 이상 정수만 받는다(0이면 방금 만든 것까지 지운다). 지우기는 만들기가 성공했을 때만, 잠금을 쥔 채 한다.
- 지우기가 실패하면 백업은 이미 만들어졌으므로 표준 출력에 "백업을 만들었다"를 찍고 종료 코드는 1이다. 명세에 이 경우가 없어 이 세션이 정했고, 시험이 밟는다(아래 셀프 리뷰).
- 지운 이름은 표준 에러에 `오래된 백업을 지웠다: <이름>`으로 찍는다.

## 시험과 구현에서 드러난 것

- 시험을 먼저 썼다. 구현 전에는 `widget_admin.backups`를 가져오지 못해 빨갰다.
- 변이 표의 `expect_output` 표지 셋이 시험 원문에 글자 그대로 있어 도구(`tools/mutate.py`)가 거부했다(대기열 417). 단언 메시지에 값이 채워진 글(`지워진 파일: <이름>.tar, 남은 파일: [...]` 같은 것)을 달고 그 글을 표지로 바꿨다. 첫 실행에서 어긋난 둘 중 하나는 표지에 `.tar`를 빼먹은 내 오류였고, 하나는 값이 빈 리스트(`[]`)라 `['`로 시작하지 않은 것이었다.
- 시험의 `File`을 `StoredFile`의 복사본 dataclass로 두었다가 pyright가 일곱 곳에서 거부했다. 이름 있는 형식이라 구조가 같아도 맞지 않는다. 진짜 `StoredFile`을 가져다 쓰게 고쳤다.
- 한글은 폭 2로 세어 줄이 100을 넘었다. `tools/rewrap_comments.py`로 감았다.

## 셀프 리뷰(표준 축 + 명세 축)

고정점 `4e45ee8e8`, 고친 파일 5, 미추적 7, 커밋 0. 두 축을 서브에이전트로 돌렸고 Critical·Major는 없었다.

**고친 것**

| 지적 | 판정 | 처리 |
|---|---|---|
| 규칙 파일이 아직 없는 복원 명령을 현재형으로 적었다("복원 명령도 이 한 자리를 쓴다") | 유효. 규칙은 다음 실행에 바로 영향을 준다 | "티켓 05의 복원 명령도 이 한 자리를 쓰게 한다"로 고쳤다. 카나리아 기대 구절은 건드리지 않았고 `--preflight`가 통과했다 |
| `README.md`의 "명령은 둘이다"와 `main(명령 serve·migrate…)`, 모듈 목록에 `backup`이 없다 | 유효. 이 변경이 거짓으로 만든 문장이다 | 고쳤다 |
| `_read_database_url`의 독스트링이 `serve`와 `migrate`만 말한다 | 유효 | `backup create`를 더했다 |
| `backups.py` 머리 독스트링의 위쪽·아래쪽 설명이 실제 모듈 순서와 다르다 | 유효 | 규칙, `LocalBackups`, 둘을 잇는 일 순으로 고쳤다 |
| `BACKUP_NAME_PATTERN` 주석의 "경로 파라미터"는 위젯 쪽에 없는 경로를 가리킨다 | 유효 | "백업 이름 전체의 꼴(시험이 쓴다)"로 고쳤다 |
| 지우기가 실패하는 분기(`prune_failed`)를 밟는 시험이 없다 | 유효 | 시험을 더했다(`remove_backup`이 `PermissionError`). 종료 코드 1, 표준 출력의 "백업을 만들었다", 표준 에러의 "오래된 백업을 지우지 못했다(PermissionError)." 세 가지를 본다 |
| `pruned = keep is None or result.reason is not None or _prune(...)`처럼 부수 효과를 단락 평가에 얹었다 | 유효(읽기 어렵다) | `if keep is not None and result.reason is None:`으로 풀었다. 변이 표 2번의 원문도 같이 고쳐 다시 돌렸다 |
| 만들기가 실패하면 지우지 않는 시험이 실패의 까닭을 보지 않아 다른 원인의 1에도 초록일 수 있다 | 유효 | "백업을 만들지 못했다"가 표준 에러에 있는지 본다 |
| 변이 3의 표지 `At index 0 diff`는 pytest의 일반 문구다 | 유효 | 단언에 `지울 것: {names}`를 달고 값이 든 글로 바꿨다 |

**남긴 것과 이유**

- **`DatabaseParts`와 `ToolConnection`이 같은 다섯 칸이다(Duplicated Code, Data Clumps).** 01도 같은 꼴(`DatabaseUrl.parts()`와 `ToolConnection`)이고, 합치면 시험 이음매(`ToolConnection`을 낱 인자로 짓는 `widget_tooling_for`와 `hold_widget_lock`)의 모양이 바뀐다. 이 티켓 범위 밖의 구조 손질이다.
- **`NO_DATABASE_URL_DIAGNOSTIC`의 글이 "serve 와 migrate 는"만 말한다.** `backup create`를 변수 없이 치면 이 글이 찍힌다. 글을 고치면 `tests/widget_admin/test_commands.py`가 글자 그대로 맞대고, 배포 안내의 시험(`tests/tools/test_deploy_guide.py`)이 안내의 표와 맞대므로 안내까지 함께 바뀐다. Agent OS 쪽도 같은 글이라(01) 두 쪽을 같이 고쳐야 해 다음 후보로 둔다.
- **`ScheduleTrigger`와 `NowTrigger`를 위젯 쪽이 만들지 않는다(Speculative Generality).** 명세가 목록과 다른 트리거 읽기를 요구하고 시험이 `now`를 쓴다.
- **환경 변수 이름이 `backups.py`와 `main.py` 두 곳에 있다.** 순환을 피하려는 것이고 주석이 까닭을 밝히며 변이 4가 지킨다.
- **`_manifest`와 `_record` 도우미가 시험 두 파일에 각각 있다.** 한 파일 안에서 쓰는 짧은 도우미라 두었다.
- **`try_lock`이 `_held`를 바꾸면서 잠금을 돌려준다(명령과 질의의 섞임).** 01의 PR 봇 리뷰가 같은 지적을 보류했고(티켓 06) 같은 꼴을 따랐다.

## 검증 결과

아래 명령은 모두 이 세션이 쳐서 출력을 직접 본 것이다(손으로 쳤다). 위 "셀프 리뷰"의 지적은 서브에이전트의 보고이고, 이 세션이 코드나 grep으로 다시 본 것(README 두 곳, 진단 글을 맞대는 시험 둘, 독스트링의 순서)만 근거로 삼았다. 두 서브에이전트는 이 세션이 쳐 보지 않은 것(경계 입력으로 함수를 직접 부른 결과)도 보고했는데, 그것은 판정에 쓰지 않았다.

- `uv run python tools/run_checks.py` 한 바퀴: 종료 코드 0. 단계별로 `check-notes`, `check-ticket`, `lint-imports`, `zizmor`, `check-instructions`, `check-type-escapes`, `pyright`, `pyright-linux`, `run-hooks`, `web-verify`(665초), `pytest`(717초)가 모두 `Passed`였다. 이 한 바퀴는 셀프 리뷰 반영을 마치기 전(21:29)에 띄워 그 뒤에 고친 파일(`README.md`, `backup_command.py`, 시험 둘, 독스트링과 주석, 변이 표, 규칙 파일, 이 일지)을 보지 못했다. 그 뒤의 고침은 아래 명령을 따로 쳐 보았고, 커밋의 pre-commit이 한 번 더 본다.
- 고친 뒤에 다시 친 것: `uv run ruff check .`, `uv run ruff format --check .`, `uv run pyright`, `uv run pyright --pythonplatform Linux`(둘 다 0 errors), `uv run lint-imports`(9 kept, 0 broken), `uv run python tools/check_instructions.py`가 모두 종료 코드 0이다.
- 위젯 쪽 시험 `tests/widget_admin/test_backup_rules.py`와 `test_backup_command.py`: 69개 통과(PR 직전 리뷰 반영 뒤. 반영 전에는 67개였다).
- 변이 여덟이 모두 기대한 빨강과 표지를 냈다(`PYTHONUTF8=1 uv run python tools/mutate.py .scratch/ops-backup-upgrade/probes/widget_backup_create_mutations.toml`). 셀프 리뷰 반영으로 고친 2번과 3번은 다시 돌려 통과를 봤다.
- 새 `claude -p` 세션에서 `widget-admin.md`의 백업 항목이 실리는지 카나리아 명세 `.scratch/ops-backup-upgrade/probes/canary/widget_admin_rule_backup_tool_error.toml`로 쟀다. 통과 4, 실패 0, "없음" 섞임 0이었다. 실험군 셋이 두 구절(`write_tool_error`가 마지막 20줄까지 찍는다, 주소 환경 변수를 도구의 환경에서 뺀다)을 글자 그대로 옮겼고 대조군은 "없음"이었다. 이 뒤 괄호 한 곳(복원 명령의 시제)만 고쳐 `--preflight`로 갈음했다.
- `-m llm`과 `-m llm_local`은 돌리지 않았다. 손으로 돌리는 계기는 그 시험이 지나는 코드(`core/run.py`·`core/loop.py`, 어댑터, `channel/`, `main.py`)를 건드렸을 때인데(`docs/constitution/operations.md` LLM 테스트), 이 변경은 `src/agent_os/`를 하나도 건드리지 않았다. dev로 가는 티켓 PR의 CI도 그 잡을 돌리지 않는다.

## PR 직전 리뷰

기준 브랜치 `origin/dev`(`c25de3c`) 위에서 커밋 `f1d040018`을 대상으로 돌렸다. 근거의 종류는 서브에이전트의 보고이고, 이 세션이 코드로 다시 본 것(`_write`의 `os.replace` 위치, 명세 143행, 지우는 시험의 빨강)만 판정에 썼다.

- **CodeRabbit CLI는 끝까지 돌았다.** 서브에이전트가 `coderabbit review --agent --include-untracked --base origin/dev`를 쳤고 `review_completed`와 종료 코드 0, CLI 0.7.5, 파일 15개, 지적 5건이었다(좌석 줄은 `Seat: not assigned`, 플랜 Free. 서브에이전트 보고). 그래서 대체 둘(`bug-perf-review`, `/security-review`)은 돌리지 않았다. 01은 같은 CLI가 인증 오류로 돌지 못해 대체를 돌렸다.

| 지적 | 판정 | 처리 |
|---|---|---|
| Major: `psql`로 읽은 `alembic_version`과 `pg_dump`가 서로 다른 순간이라, 그 사이에 `migrate`가 끝나면 머리 정보의 판이 덤프 안의 판과 달라진다 | 보류 | 명세가 정한 설계다. 명세 143행이 `schema_revision`을 내보내기 직전에 읽은 판으로 적는다(코드를 읽었다). 같은 설계가 Agent OS 쪽(01)에도 있고, 바꾸려면 명세와 두 쪽을 함께 정해야 한다. 아래 "다음"에 적었다 |
| Minor: `_write`의 `os.replace`가 `try` 밖이라 `OSError`가 `create_command`의 마지막 `except`로 올라가 `.partial`이 남고 실패의 기록이 없다 | 유효 | 고쳤다. 시험을 먼저 써서 `.tar.partial`이 남는 것을 빨간 것으로 봤다(손으로 쳤다). `os.replace`를 `try` 안에 넣었다 |
| Minor: `list_command` 끝의 `volume.files()`가 낸 `OSError`를 잡지 않는다 | 유효 | 고쳤다. 시험을 먼저 써서 `PermissionError`가 그대로 올라오는 것을 빨간 것으로 봤다. 진단 한 줄과 종료 코드 1로 끝나게 했다 |
| Minor: 데이터베이스 이름에 `=`나 `postgresql://`이 있으면 `pg_dump`의 `-d`가 접속 문자열로 읽힌다 | 보류 | 주소는 운영자가 정하는 값이고 권한 경계를 넘지 않는다(보고도 그렇게 적었다). Agent OS 쪽 `ToolConnection`도 같은 꼴이라 두 쪽을 함께 정한다 |
| Minor(보류로 낸 것): 변이 4의 표지 `assert 'postgresql://`가 pytest 풀이 접두사에 기댄다 | 확인함 | 표를 번호 없이 처음 돌렸을 때 `tools/mutate.py`가 시험 원문에 든 표지로 거부한 것은 세 변이(1, 2, 5)였고 변이 4는 없었다. 이어 고친 표로 돌린 실행에서 변이 4가 기대한 빨강과 표지를 냈다(둘 다 손으로 쳤다) |

서브에이전트가 직접 본 것(권한 `0644`, 도구 호출의 시간 제한, 덤프를 임시 파일에 받아 한 번 더 복사하는 비용, 영어 문구 `_NO_SPACE`)은 모두 Minor이고 01과 같은 꼴이다. 01의 보안 리뷰도 권한 `0644`를 같은 까닭(배포 이미지는 uid 한 사용자의 볼륨이고, 모드를 바꾸면 명세의 읽기 흐름과 부딪힌다)으로 두었다. 이번에도 두고 아래 "다음"에 한 줄로 묶었다.

## CI와 봇 리뷰

PR 694(헤드 `70170a6`). 검사는 `llm`(건너뜀)만 빼고 모두 `SUCCESS`였고(`tools/wait_ci.py` 출력), CodeRabbit은 `Finished`였다. 두 봇 모두 이 PR의 첫 회차이고 지적은 Minor와 Nit뿐이었다(Critical·Major 없음). 지적마다 판단해 이번에는 코드를 고치지 않고 보류했다. 보류한 것은 아래 "다음"에 적었다.

| 봇 | 지적 | 판정 | 까닭 |
|---|---|---|---|
| CodeRabbit | Minor: 데이터베이스 이름에 `=`가 들면 `pg_dump -d`가 접속 문자열로 읽어 서버와 다른 데이터베이스를 덤프할 수 있다 | 보류 | PR 직전 리뷰가 이미 낸 것과 같은 지적이다(위 표). 두 쪽을 함께 정할 일로 "다음"에 있다 |
| CodeRabbit | Minor: `sweep_interrupted`가 `.partial`을 지운 뒤 실패의 기록을 쓰니, 그 사이에 쓰기가 실패하면 둘 다 없어진다. 기록을 먼저 쓰라 | 보류 | 순서를 바꾸면 이름이 달라진다. `write_failure`는 `.tar.partial`이 있는 이름을 건너뛰어(코드를 읽었다, `backups.py`의 `write_failure`) 그 `.partial`의 이름에는 기록을 못 쓰고 `-2`가 붙은 이름에 쓴다. 그 위험은 디스크가 차는 드문 경우뿐이라 바로 고치지 않고 "다음"에 적었다 |
| CodeRabbit | Minor: 폴더를 읽지 못하는 시험이 `endswith`라 진단이 두 번 찍혀도 통과한다. 정확히 한 줄인지 단언하라 | 보류 | `endswith`는 일부러 느슨하게 한 것이다. 치우기 단계와 목록 단계가 같은 `files()`를 불러 줄이 둘이 되므로, 한 줄로 단언하려면 두 단계의 중복 출력부터 고쳐야 한다. "다음"에 적었다 |
| claude | Minor: `try_lock`이 `_held`를 바꾸고 `_run`이 그것을 읽어 `create`가 호출 순서에 기댄다 | 보류 | 동작은 맞고 이 순서는 `make_backup`의 독스트링이 "부르는 쪽이 잠금을 쥔 채여야 한다"로 적는다. 잠금을 인자로 넘기는 정리는 Agent OS 쪽에도 같은 꼴이 있는지 보고 함께 정한다 |
| claude | Minor: `DatabaseParts`와 `ToolConnection`의 다섯 칸이 같다 | 보류 | PR 본문과 "다음"에 이미 있는 정리 후보다 |
| claude | Minor: `HeldLock.fileno`가 `property`라 이름이 호출 꼴로 읽힌다 | 보류 | 동작은 맞다. 이름만의 문제라 "다음"에 묶었다 |
| claude | Nit: `list_command`의 `try` 둘이 같은 진단과 `EXIT_FAILED`를 되풀이한다 | 보류 | 위 `endswith` 시험의 중복 출력과 같은 곳이다. 함께 정리한다 |

## 회고

후보 넷을 냈고 승인 1, 기각 3, 넘김 0이다. 만료할 항목은 없었다(`tools/queue_open_rows.py`의 "만료할 항목"이 없음이었다. 손으로 쳤다).

| 후보 | 판정 | 근거 |
|---|---|---|
| `backup` 명령을 더하고도 `README.md`의 "명령은 둘이다"와 모듈 목록, `_read_database_url` 독스트링이 낡은 채 남아 셀프 리뷰 명세 축이 잡았다 | 승인(회차로 센다) | 사건이 있다(위 "셀프 리뷰"의 처음 두 줄). `CLAUDE.md` 작업 규약 4(결정이 바뀌면 옛 표현을 grep해 살아 있는 문서의 잔존이 0인지 본다)를 어겼고, 이 항목이 이미 같은 일을 센다 |
| 표 전체에 건 `mutate.py --check`가 시험 원문에 든 표지를 알리지 않아, 첫 실제 실행에서야 변이 파일 오류로 거부됐다 | 기각 | 이미 있는 도구가 그 자리에서 막았다. 실제 실행은 아무 파일도 쓰지 않고 거부했고 손상이 없다. `--check`가 번호를 고른 변이에서만 이 표지를 본다는 것은 `.claude/rules/probes.md`가 "고른 변이의 `--check`"라고 적은 그대로다(스크래치 표 사본으로 번호 없이 치면 "원문이 한 번씩 있다", 번호 `1`을 주면 같은 표지를 알리는 것을 손으로 쳐서 봤다) |
| 에디터의 pyright 진단이 새 모듈을 못 찾는다는 낡은 오류를 열 번 넘게 보고해, 그때마다 정식 `uv run pyright`로 가려야 했다 | 기각 | 에디터의 도구는 저장소 밖이고, 판정자는 `uv run pyright`로 정해져 있다(원칙 III의 파이썬 판정자). 에디터가 어떤 환경을 읽는지는 보지 않아 처방의 층을 세우지 못한다(어림) |
| 규칙 파일이 아직 없는 복원 명령을 현재형("복원 명령도 이 한 자리를 쓴다")으로 적었다 | 기각 | 셀프 리뷰 표준 축이 주장 검증으로 잡았다. 리뷰가 잡도록 둔 기준을 어겨 리뷰가 잡은 사건은 리뷰가 제 몫을 한 것이라 회차로 세지 않는다. 검사로 옮길 수 있는 꼴도 아니고 표준에 더할 새 판단 기준으로 서기에는 첫 사건이다 |

- 승인한 것: `0420`의 19회차(`.scratch/retro-queue/0420.md`). 항목 찾기는 `tools/queue_open_rows.py --search README --search 낡 --search 잔존`으로 했고 열린 항목 아홉이 맞았다. 그 가운데 같은 일을 다룬 것은 0420뿐이다(머리가 결정이나 측정이 바뀐 뒤 옛 표현이 살아 있는 문서에 남아 셀프 리뷰가 잡았다는 일이다). 회차는 18에서 19가 됐다. 이미 5회차 이상이라 chore 배치 조건에 든 항목이다.
- 일지에만 남기는 것: 위 기각 셋. 사용자가 판정을 뒤집은 것은 없다.

## 다음

- **티켓 05(복원 명령)가 `widget_admin.backup_command.write_tool_error`를 쓴다.** `CONTEXT:`·`DETAIL:` 줄 거르기를 그 자리에 더한다. 시험은 `tests/backup_tools.py`의 `widget_*` 짝(`use_widget_tooling`, `hold_widget_lock`)을 쓴다.
- **`backup create`를 변수 없이 치면 "serve 와 migrate 는 …" 글이 찍힌다.** 두 쪽(`widget_admin.main`과 `agent_os.main`)의 같은 글을 함께 고치고 `test_commands.py`와 `test_deploy_guide.py`가 맞대는 곳을 같이 바꾼다. 작은 후보다.
- **`DatabaseParts`와 `ToolConnection`의 같은 다섯 칸 정리.** 시험 이음매가 낱 인자로 짓는 자리와 함께 보고 정한다.
- **Agent OS 쪽과 위젯 쪽이 함께 정할 일 셋(PR 직전 리뷰가 낸 보류).** 하나, `schema_revision`을 덤프 직전에 읽는 설계의 틈(그 사이에 `migrate`가 끝나면 머리 정보의 판과 덤프의 판이 다르다. 덤프 직후 판을 다시 읽어 다르면 실패로 하거나, 배포 안내에 "`migrate` 중에는 백업하지 않는다"를 적는 길이 있다). 둘, 백업 파일과 실패의 기록의 권한(`0600`과 폴더 `0700`). 셋, 데이터베이스 이름에 `=`나 `://`가 든 주소를 거부할지. 셋 다 `src/agent_os/adapters/backups.py`와 `widget_admin/backups.py`를 함께 고친다.
- **봇 리뷰가 낸 보류 넷(위 "CI와 봇 리뷰").** 하나, `sweep_interrupted`가 `.partial`을 지운 뒤 실패의 기록을 쓰는 순서(기록을 먼저 쓰려면 `write_failure`가 그 `.partial`의 이름을 건너뛰지 않게 해야 한다). 둘, `list_command`의 치우기 단계와 목록 단계가 같은 진단을 두 번 찍는 것을 한 번으로 줄이고, 시험을 `endswith`에서 정확한 한 줄 비교로 바꾼다. 셋, `LocalBackups.try_lock`이 `_held`를 숨은 상태로 바꾸는 것(잠금을 인자로 넘기거나 `HeldLock`이 도구 호출을 맡게 한다). 넷, `HeldLock.fileno`의 이름. 위 `DatabaseParts` 정리와 함께 한 번에 고치고, 셋째와 넷째는 Agent OS 쪽에 같은 꼴이 있는지 먼저 본다.
