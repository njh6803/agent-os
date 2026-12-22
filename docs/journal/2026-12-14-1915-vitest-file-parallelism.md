# 2026-12-14 (19:15) Vitest가 파일을 겹쳐 돌게 한 일과 한 바퀴 전체 재기 (harness vitest-file-parallelism)

브랜치 `chore/vitest-file-parallelism`, 워크트리 `.claude/worktrees/05-widget-restore-command-45c2a5`. 모델 Sonnet 5.5.

## 사용자 프롬프트

지시문으로 연 세션이다. 사용자가 붙여 넣은 지시문의 요지는 아래와 같다.

> 사용자: 대기열 docs-only-commit-precommit-slow-again을 티켓 .scratch/harness/issues/vitest-file-parallelism.md로 쓰고 한다

할 일은 Vitest 파일 병렬을 실제로 여는 것이었고 범위는 "PR과 병합까지"였다. 지킬 조건은 다섯이었다. `web/`를 건드리는 시험 셋은 직렬로 남기고, 서버를 띄우는 시험이 부딪히지 않는지 전체를 여러 번 돌려 보고, `maxWorkers`로 상한을 두고, 검사를 건너뛰거나 좁히지 않고(닫힌 0309), 끝난 뒤 한 바퀴 전체와 `pytest` 몫을 재는 것이다.

## 한 일

수치는 프로브 `.scratch/harness/probes/precommit_run_breakdown/run_breakdown.py`가 `results/`에 남긴 출력에서 옮겼다. 근거의 종류와 못 가른 것은 그 폴더 `README.md`의 "파일 병렬을 연 뒤" 절이 원천이다.

1. `tidy-checkouts`를 첫 턴에 불렀다. 이 세션은 워크트리라 주 체크아웃을 건드리지 않고 "주 체크아웃 세션에서 `/tidy-checkouts`" 한 줄만 보고했다. 워크트리는 이미 `origin/dev`(`d9aec831d`)와 같았다.
2. 시험 파일에서 `web/`를 건드리는 것을 가렸다. `eslint.config.test.ts`는 `web/` 아래에 판정자의 임시 트리(`judge-*`)를 만들고 시작할 때 남의 `judge-*`도 지운다. `tools/check-tsconfig.test.ts`는 `web/`를 훑는다. `tools/judge-trees.test.ts`도 같은 길을 시험한다. 나머지는 `tmpdir()` 아래 `mkdtemp`에 쓴다. 서버를 띄우는 시험의 포트는 admin·portal이 `freePort()`(`listen(0)`으로 번호를 얻고 닫은 뒤 넘기는 길이라 틈은 남는다)를, 위젯의 시작 시험은 서버를 열지 않는다(코드 읽기, 시험 파일 마흔여 개를 `grep`으로 가려 읽었다).
3. 설정을 고쳤다. `fileParallelism: false`를 없애고 `maxWorkers`를 두었으며, 위 셋은 `serial` 프로젝트(`fileParallelism: false`, `sequence.groupOrder: 1`)로 모아 다른 시험이 끝난 뒤 한 파일씩 돌게 했다. 한 번의 `vitest run`이 그대로 돌아 `web/package.json`의 `test`와 CI, pre-commit은 고치지 않았다. 프로젝트마다 `fileParallelism`을 달리 줄 수 있고 `groupOrder`가 순서를 지킨다는 것은 Vitest 소스를 읽어 확인했고(코드 읽기, 두 리뷰 축도 같은 곳을 읽었다) JSON 리포트의 시각은 보조 근거다.
4. 프로브에 `max-workers` 모드를 더했다. 값(2, 4, 8, 15)마다 두 번씩, 두 번째는 차례를 뒤집어 전체 Vitest를 돌린다. 표지는 파일 211개와 시험 3985개와 실패 0과 직렬 묶음 겹침 0이다. 여덟 회차 모두 표지를 채웠다(겹침 표지는 약한 `serial_overlaps`였고, 강화한 `serial_ran_last`는 뒤의 한 회차에서 처음 썼다).
5. 8로 골랐다(114~115초. 15는 121~125초에 남은 메모리 최소 0.79GB. 2는 281~310초, 4는 168~173초).
6. 프로브 `full` 모드(`.scratch/harness/probes/precommit_run_breakdown/results/full_20261214-093720.jsonl`와 `full_20261214-095123.jsonl`)로 한 바퀴 전체를 두 번 돌렸다. 첫 번째는 내가 편집한 `vitest.config.ts`의 서식 오류로 `prettier --check`가 `web-verify`를 148초에 끝내 측정이 아니었다(`pytest`는 808.6초에 통과). 서식을 고친 두 번째는 753.7초에 모두 통과했고 `pytest` 751.9초, `web-verify` 442.8초다.
7. 티켓 `.scratch/harness/issues/vitest-file-parallelism.md`에 결과를 쓰고, 대기열 항목 `docs-only-commit-precommit-slow-again`의 `어디로`를 바닥이 된 `pytest`로 바꾸고 반영한 몫 둘째를 더했다. 회차는 더하지 않았다.

## 겪은 일

- 처음에 `cd`로 `web/`에 들어가려다 워크트리 가드의 훅에 막혔다. 40줄이 넘는 heredoc도 훅이 막아 Edit 도구로 고쳤다. `-C`와 `--directory`로 경로를 주어 해결했다. `CLAUDE.md` 환경 함정에 이미 있는 내용이다.
- 프로브 편집 뒤 ruff의 줄 길이(한글 폭 2)가 둘 걸려 `ruff format`과 독스트링 감기로 고쳤다.
- 첫 커밋 시도의 pre-commit에서 `pytest`가 1250.9초에 하나 빨갰다(9651개 통과, 1개 실패). `tests/tools/test_rerun_runner.py::test_동시에_둘까지_돌고_셋째는_자리가_빌_때_연다`가 `assert 1 == 2`로 실패했다(자리 둘이 겹쳐 돈 순간을 못 잡았다). 이 시험은 가짜 판의 `hang=1.5`초에 기대는 시간 시험이다. 혼자 다시 돌리니 7.19초에 통과했다. 같은 때 `web-verify`는 885.2초, `run-hooks`는 388.0초로 앞의 측정(442.8초, 173.6초)의 두 배였고 형제 워크트리가 함께 돌았으나 부하는 재지 않았다. 대기열 항목 `docs-only-commit-precommit-slow-again`이 이미 같은 시험 파일의 부하 실패(다른 시험)를 적고 있어(닫힌 306·332와 같은 종류) 새 항목은 쓰지 않고 이 일지에만 적는다. 이 PR의 변경(Vitest 설정)이 파이썬 시험을 직접 건드리지는 않지만, 파일 병렬이 `web-verify`와 `pytest`가 겹치는 구간의 CPU를 더 쓰게 했을 가능성은 가르지 못했다.

## 못 쟀거나 못 가른 것

- 다른 세션이 없는 PC의 시간(이번에도 그런 때가 없었다).
- 한 바퀴 전체의 흔들림 폭. 통과한 한 바퀴는 한 점이다.
- 시간에 기댄 `pytest` 시험의 흔들림(앞 일지의 "둘째 커밋" 절)이 줄었는지. 이번 한 바퀴 둘에서는 안 났지만 부하의 몫이 달라 가르지 못한다.
- `maxWorkers` 6과 12, 8과 15의 차이가 흔들림 밖인지.
- 한 바퀴 전체 2의 남은 메모리 최소 0.36GB를 프로세스별로 가르는 것.

## 회고

후보 셋, 판정은 승인 1, 넘김 0, 기각 2다. 근거는 `.claude/skills/retro/SKILL.md` 4단계의 조건이다.

- 서식을 보지 않고 한 바퀴 전체(프로브 `full`)를 돌렸다가 `prettier --check`가 `web-verify` 148.4초에 빨갰는데 `pytest` 808.6초를 기다린 일: 승인(회차로 센다). 열린 항목 `precommit-cheap-checks-after-slow`가 이미 같은 꼴(3회차, 늦게 고친 web 파일의 서식이 `pytest`가 끝난 뒤에야 걸린다)을 처방한다(`prettier --check`를 값싼 훅으로 `parallel-checks` 앞에 두는 길). 대기열 `precommit-cheap-checks-after-slow`의 승인 줄에 5회차를 더했고 5회차라 chore가 반영한다. 이 세션에서는 반영하지 않았다. 사건: 위 "한 일" 6.
- 워크트리 가드의 훅이 하위 폴더로의 `cd`와 40줄 넘는 heredoc을 막은 일: 기각. 이미 있는 훅이 그 자리에서 막았고 `CLAUDE.md` 환경 함정에 있는 내용이다.
- 프로브 편집 뒤 ruff 줄 길이(E501) 알림: 기각. 이미 있는 편집 후 알림 훅이 그 자리에서 알렸고 `ruff check`가 잡았다.

대기열 만료(`tools/queue_open_rows.py`)는 만료할 항목이 없었다.

## 셀프 리뷰

범위는 base `d9aec831d`, 변경 파일 6개(추적), 새 파일 7개(미추적), 커밋 0개다. 표준 축(sonnet, high)과 명세 축을 서브에이전트 둘로 돌렸다. 하드 위반과 Critical은 없었고 Major 둘, Minor 여럿이 나왔다.

**고친 것**

- Major: 프로브의 직렬 표지 `serial_overlaps`가 직렬 파일이 리포트에 없거나 맨 앞에서 돌아도 0이었다(표준 축이 합성 리포트로 불러 재현했다). `serial_ran_last`로 바꿨다. 직렬 셋이 리포트에 있고, 다른 모든 파일이 끝난 뒤, 서로 겹치지 않고 돌았는지 본다. 합성 리포트 다섯(맨 뒤 참, 맨 앞·리포트에 없음·직렬끼리 겹침·다른 파일과 겹침 거짓)으로 대 보았고(손: 세션 스크래치의 스크립트, 커밋하지 않았다), 실제 한 회차(`max_workers_20261214-101420.jsonl`, 136.4초)가 참이었다. 앞 여덟 회차는 옛 표지로 본 것이라고 README에 밝혔다. 직렬 보장 자체는 Vitest 소스를 읽어 선다고 적었다.
- Major: `parallel-ab`가 설정 변경으로 낡았다(직렬 쪽도 병렬로 돈다). 직렬에 `--no-file-parallelism`을 주게 바꾸고 독스트링과 README에 알렸다. 새 판을 `pages`로 한 쌍 돌려 직렬 141.6초(동시 파일 1개), 병렬 31.5초(8개)로 둘 다 측정이었다.
- 명세 축 (c)1: "포트를 0번으로 받는다"가 부정확했다. admin·portal의 `freePort()`는 `listen(0)`으로 번호를 얻고 닫은 뒤 넘기는 길이라 틈이 남고, 위젯의 시작 시험은 서버를 열지 않는다. 티켓·README·일지에서 고쳤다.
- 명세 축 (c)3·4: `judge-trees.test.ts`가 `web/`에 쓰지 않는다는 점(지시문대로 안전 쪽으로 직렬 묶음에 둠)을 설정 주석과 티켓에 밝혔다. CI 러너(`ubuntu-latest`, `timeout-minutes: 15`는 `ci.yml`을 읽은 값)에서 `maxWorkers` 8을 돌려 보지 않은 것을 티켓의 한계 목록에 더했다.
- 낡은 문장: 설정 주석의 "`test` 단계가 가장 길어"를 앞 측정을 가리키는 과거형으로, README·티켓의 "CPU 96% 부근"을 "CPU가 포화였던 때"로, 대기열 항목의 "그것이 위 `어디로`의 고른 길이다"와, 고른 길의 구현이 남았다고 적은 닫지 않는 이유 줄을 당시 기준이라고 밝혀 고쳤다. 178.15초 회차가 커밋하지 않은 스크래치 리포트라는 것을 README의 그 행에 그때의 설정(`maxWorkers` 4)으로 분명히 했다.
- 앞 티켓이 "파일 병렬 뒤에 다시 본다"고 남긴 것(`lint`·`format`·`typecheck` 겹쳐 돌리기, 느린 파일)을 티켓의 못 잰 것, 대기열 `어디로`, 이 일지의 "다음"에 옮겼다.

**남긴 것(이유)**

- `mode_max_workers`가 `mode_parallel_ab`와 같은 뼈대를 복제하고 하나만 큰 JSON을 지우는 것, 시험 파일·시험 수 상수와 직렬 목록이 설정과 프로브에 따로 있는 것: 판단 항목이고 일회성 측정 스크립트다. 설정 주석과 프로브 독스트링에 서로를 맞추라고 적었다.
- 178.15초 회차의 재현 불가: 문서에 손으로 본 값이라고 밝혔다.

**다시 돌린 명령**: `uv run ruff check`·`ruff format --check .`(통과), 프로브의 `max-workers`(값 8)와 `parallel-ab`(`pages`)를 고친 판으로. 나머지 게이트는 커밋의 pre-commit으로 갈음한다.

## PR 직전 리뷰

`coderabbit-review` 서브에이전트가 CodeRabbit CLI 0.7.5(`Seat: not assigned`, `Plan: Free`)로 `--base origin/dev`를 돌렸고 `review_completed`에 지적 0건이었다. 서브에이전트가 직접 읽어 낸 Minor가 다섯이고 Critical·Major는 없다. 이 세션이 각각 대 보고 판정했다.

- 유효, 고침: README와 티켓이 "`ci.yml`의 `verify` 잡이 `pnpm -C web verify`를 15분 제한으로 돈다"고 적었다. `.github/workflows/ci.yml`을 읽으니 그 단계와 `timeout-minutes: 15`는 `web` 잡(134~161행)이고 `verify` 잡(624~628행)은 결과를 모으는 잡이며 제한이 5분이다. 둘 다 `web` 잡으로 고쳤다.
- 유효, 고침: "전체 Vitest를 아홉 번"이 실제보다 적었다. 커밋하지 않은 첫 실행 한 번, 값 비교 여덟 번, 강화한 표지로 다시 돌린 한 회차, 한 바퀴 전체(`full_20261214-095123`) 안의 한 번을 합쳐 열한 번으로 고쳤다.
- 유효, 고침: 앞 여덟 회차의 겹침 표지가 약한 `serial_overlaps`였다는 것을 티켓 결과, 프로브 README, 프로브 목록 README, 이 일지의 한 일 4번에 한 줄씩 붙였다.
- 유효, 고침: JSON 리포트의 시각에는 `beforeAll`·`afterAll`이 빠져, `eslint.config.test.ts`가 `beforeAll`에서 `web/`에 임시 트리를 만드는 겹침은 `serial_ran_last`가 보지 못한다. 프로브 README에 한 줄 적었다(Vitest의 JSON 리포터 소스를 서브에이전트가 읽은 것이고 이 세션이 다시 읽지는 않았다).
- 남김: 직렬 파일의 시험이 모두 skip이거나 0개면 `serial_ran_last`가 거짓이 되는 길. 안전한 쪽으로 틀리고(측정 아님으로 센다) 현재 시험은 그렇지 않다.
- 남김: `EXPECTED_FILES`·`EXPECTED_TESTS`가 시험 하나만 늘어도 모든 회차를 측정 아님으로 세는 것. 독스트링이 밝혔고 의도한 동작이다.

두 번째 커밋 시도의 pre-commit은 모두 통과했다(`web-verify` 352.8초, `pytest` 669.0초, `run-hooks` 78.9초). 첫 시도(`pytest` 1250.9초에 시간 시험 하나 빨강, `web-verify` 885.2초)와 부하가 크게 달랐다. 이 두 번째 결과는 부하를 재지 않은 한 점이다.

## PR 봇 회차

PR 717(<https://github.com/njh6803/agent-os/pull/717>). 검사 모두 통과(`verify`, `web`, `python`, 세 e2e, `visual`, `ticket`, `title`). claude-review는 지적 없음. CodeRabbit이 첫 회차로 인라인 Minor 셋을 냈다(첫 회차의 Minor는 지적마다 판단한다).

- 유효, 고침(웹 코드): `eslint.config.test.ts`를 `node` 프로젝트에서 빼고 `serial`에 두었으므로, 그 파일을 `--project node`로 부르던 실행이 대상 시험을 찾지 못한다. `git grep`으로 세 곳을 확인했고 넷째(`.scratch/design-system/probes/storybook/build.mjs`)를 더 찾았다. 변이 표 둘(`logout_mutations.toml`, `page_and_static_mutations.toml`)에는 `[runner.serial]`을 더하고 ESLint 사례의 러너만 바꿔(`node` 러너는 다른 시험도 돌리므로 그대로 둔다) 그 변이를 실제로 돌렸다(손으로: `tools/mutate.py <표> 12`는 기준선 초록에 변이 빨강, `tools/mutate.py <표> 22`도 같다). `eslint_program_timeout.py`는 `--project serial`로 바꿨고 같은 명령을 직접 쳐 시험 1개가 통과하는 것을 봤다. `build.mjs`는 같은 글자를 바꾸기만 했고 돌려 보지 않았다(디자인 시스템 프로브라 별도 설치가 필요하다).
- 유효, 고침(프로브 표지): `numTotalTests`가 건너뛴 시험도 세므로 "같은 시험을 같은 수만큼 실행했다"를 못 가렸다. `max-workers`의 표지에 `numPassedTests == 3984`를 더하고 한 회차를 돌려 150.3초에 통과 3984개, 실패 0, 측정 1회차를 확인했다(`max_workers_20261214-114304.jsonl`). 링크 권한이 없는 PC에서 시험 일곱이 더 건너뛰어진다는 CodeRabbit의 서술은 이 세션이 세어 보지 않았다.
- 보류(근거 있음): `kill_tree`가 pid만 보고 끈다는 지적(`.claude/rules/probes.md`의 프로세스를 끄는 탐침). 규칙이 겨눈 위험은 이미 끝난 프로세스의 pid를 다른 프로세스가 받아 쓰는 것인데, `run_command`는 방금 띄운 `Popen`의 pid를 그 프로세스가 제한 시간까지 살아 있는 채로 끌 때만 부른다. 이 함수는 앞 티켓(PR 716)이 들였고 이 PR이 고치지 않았다. PR 코멘트에 이유를 남긴다. 뒤의 작업으로 넘기는 일은 없다.

## 다음

한 바퀴의 바닥이 `pytest`(약 750~810초)가 되었다. 대기열 항목 `docs-only-commit-precommit-slow-again`의 `어디로`가 가리킨다: `pytest` 몫을 어디에 쓰는지 잰다(`--durations`나 프로브 `web` 같은 단계별 재기), 줄일 길을 고르되 검사를 건너뛰거나 범위를 좁히지 않는다(닫힌 0309). 다른 세션이 돌지 않을 때의 한 바퀴 전체도 함께 본다. 남은 `web-verify`(442.8초)에서 앞 티켓이 남긴 것(`lint`·`format`·`typecheck`를 `test`와 겹쳐 돌리기, 느린 파일이 병렬 뒤에 숨는지)과 CI 러너의 `maxWorkers`도 그 항목의 `어디로`에 있다. 새 harness 티켓으로 쓴다.
