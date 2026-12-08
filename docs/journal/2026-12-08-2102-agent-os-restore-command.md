# 2026-12-08 (21:02) Agent OS 쪽 복원 명령 (ops-backup-upgrade 04)

브랜치 `feature/04-agent-os-restore-command`, 워크트리 `.claude/worktrees/elegant-dijkstra-aaddb9`. 모델 Sonnet 5.5. 티켓은 `.scratch/ops-backup-upgrade/issues/04-agent-os-restore-command.md`다. 고정점은 `origin/dev`의 merge-base `16bc9dce9`(03의 병합 커밋)이다.

## 사용자 프롬프트

이 세션은 다른 세션이 연 것이라 첫 메시지가 그 세션의 위임문이다. 사용자가 직접 친 말은 없다. 위임문의 원문은 컨텍스트 압축으로 잃어 요지만 남았다(글자 그대로의 인용이 아니다).

> 사용자(위임한 세션, 요지): 티켓 04(`agent-os backup restore <이름> --plugins-root --traces --backups [--yes]`)를 처음부터 끝까지 구현해 PR까지 보낸다. 최신 `origin/dev`에서 시작하고 티켓을 `in-progress`로 바꾸고 브랜치를 `feature/04-agent-os-restore-command`로 맞춘다. 테스트를 먼저 쓴다. 병렬 세션이 맡은 06(백업 목록·지금 만들기·삭제 경로)과 12(릴리스 노트 문서)의 파일은 건드리지 않는다. `src/agent_os/adapters/`와 `channel/`과 `main.py`를 고치므로 `-m llm`과 로컬 모델 시험도 친다(`--yes` 없이 쳐 비용을 사용자에게 보인 뒤에만 `--yes`). 병합은 규약대로 이어서 한다.

## 만든 것

- `http/backups.py`: 복원의 규칙. `restore_problem`(받는 백업 확인 1~5), `compare_product`와 `ProductOrder`(제품 판 견주기), `OwnBuild`(이 빌드의 표의 판 사슬·트레이스 형식·제품 판), `restore_summary`, `restore_failure_text`, 포트 `BackupVolume`에 복원 메서드와 `Inspection`·`StepResult` 포트.
- `adapters/backups.py`: `try_restore_locks`(두 잠금을 한 번에), `inspect`(헤더만 훑기), `verify_dump`·`verify_bundle`(지우기 전 읽기), `restore_database`(비우는 문장 + `pg_restore -f -` → `psql --single-transaction`, 실패하는 문장 가드), `restore_folder`(비운 뒤 `filter="data"`로 풀기). 폴더 묶음은 gzip을 직접 열어 tar가 끝난 뒤에도 꼬리까지 읽는다(`_bundle`).
- `adapters/postgres/database.py`의 `known_revisions`(마이그레이션 파일만 읽어 사슬을 얻는다), `adapters/jsonl.py`의 `READABLE_TRACE_FORMATS`.
- `channel/cli/backup.py`: `restore_command`와 `write_tool_error`의 데이터 줄 거름(`CONTEXT:`·`DETAIL:`·`QUERY:`·`LINE n:`과 이어진 줄). `channel/cli/main.py`: `restore` 하위 명령. `main.py`: `_backup_restore` 조립.
- 시험: `tests/test_backup_restore_command.py`(새, 38개), `tests/test_backup_rules.py`에 규칙 단위 시험, `tests/backup_tools.py`에 `failing_psql_prefix`.
- 문서: `.claude/rules/adapters.md`에 복원 항목, 카나리아 명세 `adapters_rule_backup_restore.toml`.

## 티켓이 정하지 않아 이 세션이 고른 것

- `yes`(대소문자 무시)도 `y`처럼 확인으로 받는다. 명세는 `y`만 적었다.
- 제품 판이 `X.Y.Z`나 `X.Y.Z-rc.N` 꼴이 아니면 "읽지 못했다"로 거절한다(`0.0.0`은 견주지 않고 지나간다).
- 지우기 전 확인의 오류 글은 도구가 낸 글의 마지막 한 줄(데이터 줄을 거른 뒤)만 까닭 뒤에 붙인다.

## 시험과 구현에서 드러난 것

- tar만 읽으면 gzip의 꼬리(검사 합과 크기)가 잘린 묶음이 지나간다. `tarfile`의 `r|gz`는 tar 끝 표시에서 멈춘다. 끝 8바이트를 뗀 묶음 시험이 빨개져 알았고, gzip을 직접 열어 끝까지 읽게 고쳤다.
- 첫 커밋의 pre-commit이 두 곳에서 빨갰다. 하나는 변이 표 검사(`tools/mutate.py --staged`)로, `database.py`의 `_alembic_config`를 모듈 함수로 뽑으며 들여쓰기가 8칸에서 4칸이 되어 `.scratch/postgres-foundation/probes/database_tests_mutations.toml`의 원문이 0번 맞았다. 그 표의 `old`·`new` 두 줄을 4칸으로 고쳐 `--check`가 변이 23개 모두 원문이 한 번씩 있다고 답했다. 다른 하나는 내 시험 결함이다. `test_다른_프로세스가_잠금을_쥐고_있으면_…[server]`가 잠금을 쥔 프로세스를 죽인 뒤 `.backup.lock`만 풀렸는지 기다려, `.server.lock`이 풀리기 전에 복원을 쳐 1이 났다. 기다림 조건을 쥐었던 잠금에 맞추는 `_is_free`로 고쳤고 홀로 돌려 통과했다. 같은 실행에서 `test_interrupt`와 `test_serve_server_lock`, `test_rerun_runner` 둘은 부하에서만 빨갰고 홀로 돌리면 통과했다(셋 다 이 변경과 무관하며 대기열 306의 종류다).
- 지침 검사(`tools/check_instructions.py`)가 `bool | None` 반환을 막아 `is_newer_product`를 열거형을 돌려주는 `compare_product`로 바꿨다.

## 셀프 리뷰(표준 축 + 명세 축)

범위: base `16bc9dce9`, 변경 파일 11개와 미추적 1개, 커밋 0개. 표준 축은 sonnet·high, 명세 축은 세션 모델이다. Critical·Major는 없었다.

고친 것:
- 명세 축 Minor(주장): `_feed`가 `pg_restore` 출력을 읽다 실패하거나 중단 신호를 받으면 가드 없이 `psql` 입력을 닫아, `psql`이 잘린 SQL을 정상 끝으로 받아 커밋할 수 있었다. 입력을 닫기 전에 `psql`을 끊게 고치고 실제 프로세스로 재는 시험을 더했다(`test_흘리다_끊기면_psql을_끊어_잘린_입력이_커밋되지_않는다`).
- 표준 축 Minor: `_read_bundle`의 불리언 인자를 `_check_bundle`과 `_extract_bundle`로 쪼갰다. `_MEMBERS["database"]`가 쓰이지 않던 것과 암묵 분기를 호출 가능체 목록으로 바꿨다. 지우기 전 확인이 세 검사를 모두 돌던 것을 어긋나면 멈추게 했다.
- 표준 축 Minor: 실패를 기대하는 시험 셋이 까닭을 보지 않던 것을 까닭까지 단언하게 했다.
- 독스트링 셋(`restore_command`의 "아무것도 바꾸지 않고"가 `.partial` 치우기를 빼먹음, `_check_before_erasing`, `compare_product`)을 고쳤다.
- 명세 축 Nit: 데이터 줄 거름이 `CONTEXT:`·`DETAIL:`뿐이던 것에 `QUERY:`와 `LINE n:`을 더하고 CLI 시험에 이어진 줄과 `psql:<stdin>:N:` 접두사를 넣었다.

남긴 것과 이유(Minor·Nit, 병합을 막지 않는다):
- `verify_dump`·`restore_database`와 `verify_bundle`·`restore_folder`의 같은 `except` 두 갈래 되풀이(Duplicated Code, Minor). 갈래가 달라질 수 있어 합치지 않았다.
- `restore_command`의 인자 열 개가 `_restore_under_locks`로 그대로 복제되는 것(Data Clumps, Minor). 묶는 타입은 위젯 쪽 05와 함께 정하는 편이 낫다.
- `restore_problem`이 `Manifest | str`을 돌려주는 것(Primitive Obsession, Nit).
- "떠 있는 서버 아래" 시험이 진짜 서버가 아니라 `.server.lock`을 쥔 별도 프로세스를 쓴다. 서버가 그 잠금을 쥐는지는 03이 본다. 둘을 이은 시험은 티켓 14(단독 배포 왕복)가 맡는다.
- `version_key`가 `0.01.0`·`rc.0`을 받는다(Nit). 이미지 빌드가 그 꼴을 거른다.
- 오류 글을 64KiB로 자를 때 라벨 줄이 잘리면 이어진 줄이 새는 이론상 틈(Nit).
- `verify_bundle`이 지우기 전 폴더에 이미 있는 바깥을 가리키는 링크 위에서 거름을 부른다(Minor, 반대 방향의 위험은 없다).
- `sweep_interrupted`가 `OSError`로 실패해도 한 줄만 찍고 이어 가는 것은 `list_command`와 같은 모양이라 그대로 뒀다.

## 검증 결과

근거의 종류: 아래 수치는 이 세션에서 명령을 쳐서 출력을 직접 본 것이고, 코드를 읽어 맞다고 한 것이 아니다. 예외는 `llm_local`의 예상 비용으로, 명령이 찍은 값을 옮겼을 뿐 실제로 돌려 본 것이 아니다.

- `uv run python tools/run_checks.py`: 린트·pyright·import-linter·지침 검사·타입 우회 검사·훅 러너·web은 통과했다. pytest는 9238개 가운데 `tests/tools/test_rerun_runner.py`의 시간 단언 하나만 실패했고(한 바퀴 28분, 다른 세션과 겹쳐 느렸다) 그 시험만 홀로 돌리면 통과했다. 이 변경과 무관하다.
- 복원 시험 38개, 규칙 시험, 만들기 시험, 기존 `test_main.py`·`test_backup_command.py`는 통과했다(셀프 리뷰 반영 뒤 124개를 다시 돌렸다).
- `-m llm` 24개 통과(토큰 257,013, 입력 251,881, 출력 5,132. 트레이스 30개, 모델 호출 61건. 트레이스를 남기지 않은 LLM 테스트 2개는 세지 못했다).
- 카나리아: `adapters_rule_backup_restore.toml` 통과 4(claude 2.1.325, 실험군 셋이 두 구절을 글자 그대로 옮겼고 대조군은 "없음", "없음" 섞임 0). 같은 파일의 다른 일곱 명세(백업 잠금 포함)는 본문을 건드리지 않아 사전 확인(`--preflight`)만 돌려 통과했다.
- `-m llm_local`: 예상 비용만 찍었다(Runpod 후보 넷, 최악 $0.81~$1.77). 사용자 확인 없이 `--yes`를 붙이지 않았다. 병합 전에 확인을 받아 돌린다.

## PR 직전 리뷰

돌리지 않았다. PR을 연 뒤 PR의 CodeRabbit(아래)이 같은 몫을 했다. 앞의 셀프 리뷰(`/code-review`)는 위 "셀프 리뷰" 절이다.

## CI와 봇 리뷰

PR은 [#697](https://github.com/njh6803/agent-os/pull/697)이다. 머리 `d2732ea95`에서 검사 열둘이 모두 통과했다(`llm`만 건너뜀. `gh pr checks`가 아니라 `tools/wait_ci.py`의 출력으로 봤다). claude-review는 지적을 남기지 않았고 CodeRabbit이 인라인 지적 넷(Major 2, Minor 2)을 남겼다. 이것이 CodeRabbit의 첫 회차다. 넷 모두 코드와 대 보니 맞았고 고쳤다.

- 세 폴더가 겹치면 복원이 백업 파일을 지우거나 뒤의 복원이 앞의 결과를 덮는다(Major). `folders_overlap`을 포트와 어댑터에 더해 지우기 전에 거절한다. 같은 이름의 앞부분만 같은 폴더(`plugins`와 `plugins-extra`)는 거절하지 않는 시험도 더했다.
- `psql`이 못 뜨면 이미 띄운 `pg_restore`가 남는다(Minor). 띄운 도구를 모두 모아 `finally`에서 거둔다. 박동 파일을 쓰는 가짜 `pg_restore`로 거둔 뒤 박동이 멈췄는지 본다.
- `kill -9`로 복원 명령이 죽으면 커널이 파이프를 닫아 `psql`이 입력의 끝만 받고 잘린 덤프를 커밋한다(Major). 맞는 지적이다. 앞서 고친 `_feed`의 `psql.kill()`은 파이썬 안에서 잡히는 끊김만 막았고 `finally`가 못 도는 죽음은 못 막았다. 고치는 길은 ADR 0068의 `--single-transaction` 결정을 바꾸지 않는 쪽으로 골랐다. 입력 전체를 `\if true`로 열고 `pg_restore`가 0으로 끝난 뒤에만 `\endif`로 닫는다. 실제 `psql`로 손으로 봤다(스크래치 스크립트로 돌려 출력을 읽었고 저장소에 두지 않았다. 갈래 넷에 표지를 단언했고 표지 없는 회차 0. 시험 `test_정상_끝_표지_없이_입력만_닫히면_진짜_psql은_커밋하지_않고_되돌린다`가 갈래 B를 다시 낸다): EOF만 받으면 종료 0에 표가 남고(양성 대조), `\endif` 없이 EOF면 종료 3에 표가 없고 `reached EOF without finding closing \endif(s)`가 찍히며, `\endif`까지 받으면 종료 0에 표가 남고, 문장 중간에서 EOF면 종료 3에 표가 없다. 시험은 `_COMPLETE_SQL`을 빈 값으로 바꿔 닫기가 끝내 오지 않는 흐름을 진짜 `psql`로 지나, 되돌려져 `obu_extra`가 남는지 본다.
- 가짜 `psql`이 표지를 `sys.argv[-1]`에 쓰는데 그 인자는 `-`라 표지 경로가 아니었다(Minor, 시험의 결함). 표지 경로를 가짜 도구 코드에 넣고, 닫지 않은 입력을 끝까지 읽으면 표지가 실제로 생기는 대조군 시험을 더했다.

고치며 새로 쓴 사실 문장(근거 포함):
- "`\endif`가 오지 않으면 `psql`이 스스로 비정상 종료해 되돌린다": 위 갈래 B(실제 `psql` 18, 테스트 컨테이너, 종료 3, `reached EOF without finding closing \endif(s)`). 다른 판의 `psql`은 재지 않았다.
- "명령이 `kill -9`로 죽으면 커널이 파이프를 닫아 `psql`이 EOF를 받는다": CodeRabbit의 설명을 옮겼다. 이 세션이 `kill -9`로 복원 명령을 죽여 보지는 않았고, EOF만 닫힌 입력을 시험으로 대신했다.

ADR 0068의 "데이터베이스 복원은 한 트랜잭션이다" 문구는 그대로이고 `--single-transaction`도 그대로다. 이 방식은 그 위에 더한 구현의 세부라 ADR 이력은 더하지 않았다. 사용자가 원하면 이력 한 줄을 더한다.

고친 뒤 확인: 복원 시험 109개 통과(새 시험은 고치기 전에 빨간 것을 먼저 봤다. 여섯 개 빨강, 둘은 대조군이라 초록), 린트·pyright·import-linter 통과, 카나리아 `adapters_rule_backup_restore.toml` 통과 4(HEAD `d2732ea95` 위의 커밋하지 않은 작업 트리).

## 회고

후보 셋을 냈고 판정은 승인 1, 기각 2, 넘김 0이다. 일지에만 남긴 것이 하나 더 있다(넷째). 근거로 읽은 것은 이 일지와 이 세션의 기록이다.

1. **`adapters.md`를 `writing-for-agents`보다 먼저 고쳤다.** 승인(회차로 센다). 사건: 이 세션이 `.claude/rules/adapters.md`에 복원 항목을 쓴 뒤에야 스킬을 불렀다. 층: 처방은 0488이 낸 계기 훅이고, 승인 줄은 0488이 만료한 항목(만료 2026-11-11, 1회차)을 잇는 새 항목 `agent-docs-skill-before-edit`의 2회차다(대기열 찾기에서 0488이 걸렸고 `0488의` 검색에는 이어 적은 항목이 없었다). 되돌림: 항목 파일 하나다. 다섯 번째가 아니고 손상도 없어 훅은 지금 더하지 않는다.
2. **`# type: ignore`를 테스트 보조 함수에 잠깐 썼다.** 기각. `tools/check_type_escapes.py`가 그 자리에서 잡았고 커밋까지 가지 않았다.
3. **맨 `python` 호출.** 기각. Bash 훅이 그 호출을 막았고 `uv run python`으로 바꿨다.
4. **`tests/tools/test_rerun_runner.py`의 시간 단언이 부하에서 빨갰다.** 일지에만 남긴다. 대기열 306이 받아들여 닫은 "부하에서만 빨간 시간 시험" 종류의 새 사례라 새 항목도 회차도 더하지 않는다(그 항목의 닫는 규칙). 홀로 돌리면 통과했다.

5. **코드를 옮기며 변이 표의 원문이 깨졌고, 첫 커밋이 그 검사에 막혔다.** 기각. pre-commit의 `check-mutations`가 그 자리에서 막았고 어느 표의 어느 변이인지까지 알렸다. 또 `[server]` 시험의 기다림 조건이 쥔 잠금을 보지 않은 것은 새 결함이지만 이 시험 하나의 고침이라 일지에만 둔다.

## 다음

- 병합 전: `@coderabbitai review` 회차를 거치고, `llm_local` 비용을 사용자에게 보여 확인을 받아 돌린다(`merge.md` 3).
- 05(위젯 쪽 복원 명령)가 같은 시험 이음매 `failing_psql_prefix`와 `_bundle` 방식(gzip 꼬리까지 읽기)을 쓰게 한다. 위젯 쪽은 `widget_admin`이 `agent_os`를 import하지 못해 사본으로 둔다.
- 같은 파일을 고치는 형제 워크트리(`confident-wright-2d3ebf`, 06)와 `src/agent_os/adapters/backups.py`·`channel/cli/backup.py`·`http/backups.py`·`main.py`·`tests/test_backup_rules.py`가 겹친다. 나중에 병합하는 쪽에서 글자 충돌이 날 수 있다.
