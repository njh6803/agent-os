# 2027-01-01-0017 precommit-mutation-check-first: 값싼 막는 검사를 병렬 검사 앞으로 옮긴다

## 사용자 프롬프트

> 사용자: 대기열 precommit-cheap-checks-after-slow를 티켓 .scratch/harness/issues/precommit-mutation-check-first.md로 쓰고 한다

next-session 지시문을 붙여 넣어 연 세션이다(Sonnet 5.6 / high, 요청 범위는 PR과 병합까지). 그 뒤 사용자의 말은 없었다.

이 세션의 제목은 `chore/precommit-mutation-check-first`였고, 인계하며 `(인계함)`을 붙인다.

## 결정

- **차례만 옮기지 않고 `fail_fast`를 함께 단다.** pre-commit은 훅이 실패해도 다음 훅을 이어 돌린다(설치된 4.6.2 `commands/run.py`의 `_run_hooks`를 읽었다).
- **대상은 변이 표 검사만이 아니다.** 파일을 고치지 않는 값싼 막는 검사 전부(변이 표, ShellCheck, 마크다운 표, 줄 구분 문자, 카나리아 명세 모양, 헌법 판)를 옮겼다. 대기열 항목의 "같은 꼴의 값싼 검사" 몫이다.
- **`web-format` 훅을 새로 더했다.** 걸린 시간과 확인은 티켓의 "판정과 확인"에 있다.
- **ruff 둘에는 `fail_fast`를 달지 않았다.** 러너까지 이어 돌아야 서식 고침과 시험 실패를 한 시도에 본다.
- **ADR은 없다.** 차례와 멈춤을 바꿨고, `web-format`은 `web-verify`의 Prettier를 스테이지한 파일에 일부러 겹쳐 돌린다(티켓의 "판정과 확인").
- 시험은 새 파일 `tests/tools/test_precommit_order.py`에 뒀다. 나란히 도는 `chore/run-checks-share-memory`가 `test_run_checks.py`를 고칠 수 있다고 봤다(그 브랜치의 내용은 확인하지 않았다).

## 확인(손으로 봤다)

- 새 시험 다섯 가운데 셋이 설정을 고치기 전에 빨갰다(`uv run pytest -q tests/tools/test_precommit_order.py`). 고친 뒤에는 `uv run pytest -q`에 `tests/tools/`의 `test_precommit_order`, `test_run_checks`, `test_check_constitution_version`, `test_shellcheck_gate`, `test_check_ticket`, `test_hook_bash_commit_msg`, `test_hook_session_web_deps`를 준 실행이 0으로 끝났다.
- 낡은 변이 표를 스테이지한 `uv run pre-commit run`은 9초 만에 `check-mutations`에서 멈췄다.
- 되돌린 뒤의 `uv run pre-commit run`은 모든 검사가 지났고 `parallel-checks`가 1393.39초였다. 그때 스테이지된 것은 설정, 새 시험, 티켓(in-progress)이었다. 대기열 파일 둘의 고침과 티켓의 done은 그 뒤다.
- `tools/sibling_overlap.py`는 번호 겹침과 함께 고친 파일이 없다고 냈다. 그 뒤 `origin/dev`가 두 커밋 나아갔고(`acb6456a`, `38ecbde6`) 이 브랜치의 파일과 겹치지 않는다.

## 인계(셀프 리뷰 직전)

`code-review`를 부른 자리에서 인계 훅이 알려, 리뷰의 단계는 밟지 않았다. 이 워크트리에는 `uv sync`와 `pnpm -C web install --frozen-lockfile`을 마쳤다. 이 일지는 아직 스테이지하지 않았다. 새 세션이 이어 쓰고 커밋한다. 회고(`retro`)는 단계를 닫는 세션이 돈다.

지시문:

```
다음 작업: .scratch/harness/issues/precommit-mutation-check-first.md. 값싼 막는 검사를 병렬 검사 앞으로 옮긴 변경을 셀프 리뷰하고 PR과 병합까지 간다
다음 단계: 구현
어디서: 새 세션. 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌고(그 스킬이 사람에게 넘기는 것은 보고만 하고 답을 기다리지 않는다) 그 뒤 git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 대기열 precommit-cheap-checks-after-slow를 티켓 .scratch/harness/issues/precommit-mutation-check-first.md로 쓰고 한다
브랜치: chore/precommit-mutation-check-first
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2027-01-01-1135-precommit-mutation-check-first.md
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다. 일지: docs/journal/2027-01-01-1135-precommit-mutation-check-first.md
확인할 선행 조건: 주 체크아웃 미갱신: 루트는 feature/02-receive-model-answer-in-pieces. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2027-01-01T01:58:08Z

인계 못함 커밋 뒤: 새 세션 화면에서 스크립트가 폴더 경로를 읽지 못해 지시문을 보내지 않고 멈췄다(`fired=10:58:51`, "입력창 묶음에서 '환경:' 버튼을 찾지 못했다"). 제목을 되돌렸고 이 세션에서 잇는다. 새 세션 화면에 남은 지시문은 보내지 말라고 사용자에게 알린다.

## 인계 실패 뒤(이 세션)

- **회고 덧붙임.** 남은 화면을 보내게 하면 한 브랜치를 두 세션이 쥐어, `handoff.md`대로 잇고 남은 화면은 보내지 말라고 알렸다. 열린 `handoff-failed-open-asks-to-send-leftover`의 10회차로 센다. 열기가 멈춘 까닭(환경 버튼을 찾지 못함)은 `origin/dev`의 PR 904가 고친 것이라 따로 세지 않는다. 열기가 쓴 스크립트는 당겨지지 않은 루트의 옛 사본이었다.
- **합치기.** `origin/dev`를 합쳤고 충돌은 예상대로 `mutation-table-checked-late` 하나였다. 이 브랜치의 "어디로" 줄과 `origin/dev`의 "승인" 줄을 모두 남겼다.
- **병합 커밋 1회차(빨강).** 값싼 검사는 지났고 두 곳이 빨갰다. `pytest`는 1 failed, 12088 passed였고 실패는 `test_journal_names.py`다. 이 일지의 이름 앞부분 `2027-01-01-0017`이 `origin/dev`의 `open-session-env-menu-and-button` 일지와 겹쳐, `git mv`로 `2027-01-01-1135-...`로 옮기고 인용을 고쳤다. `web-verify`는 `lucide-react`의 `square` 아이콘을 다시 최적화하며 `optimized dependencies changed. reloading`을 찍고 테스트 파일 47개가 실패했다. 열린 `vite-reoptimizes-new-dependency-after-merge`에 회차를 더한다(아래 "회차 옮김"). 코드는 고치지 않고 다시 커밋한다.
- **병합 커밋 2회차(빨강).** `web-verify`는 지났고 `pytest`만 2 failed, 12087 passed였다(2023초). `test_rerun_runner.py`의 동시 실행 시험 둘이 `assert 1 == 2`였다(두 회차가 겹치지 않았다). 그 파일만 따로 돌리면 63 passed였고(116초), 그때 CPU는 69%, 다른 체크아웃의 시험은 `rag-engine` 하나였다(`Win32_Process`를 손으로 봤다). 앞의 "커밋 시도" 3회차와 같은 종류(닫힌 0306)라 회차는 더하지 않고, 시험을 고치지 않고 다시 커밋한다.
- **병합 커밋 3회차(git 오류).** 검사는 모두 지났고(`parallel-checks` 1134초) 커밋을 만들던 git 2.32가 `BUG: commit-reach.c:83: bad generation skip 9223372036854775807 > 914 at b59772851…`로 끝났다(종료 3). 공유하는 `.git/objects/info/commit-graph`가 검사 도중인 12:15에 다시 쓰여 있었고, `git commit-graph verify`는 지났고 `git merge-base --independent HEAD MERGE_HEAD`로는 재현되지 않았다. 다른 세션이 색인을 바꿔 난 것으로 어림한다. 4회차는 `git -c core.commitGraph=false commit`으로 그 색인을 읽지 않고 커밋한다. 검사는 건너뛰지 않는다.
- **병합 커밋 4회차(초록).** `f0209daec`가 만들어졌다.
- **차례 양보.** 4회차가 도는 동안 `rag-engine`의 `feature/07-backup-test-compares-every-table` 세션이 자기 커밋 동안 새 전체 실행을 미뤄 달라고 부탁해 받았다. 4회차가 끝난 것을 알렸고, 그 세션이 "반납"을 알리기 전에는 이 PC에서 전체 검사를 돌리지 않는다.
- **`origin/dev` 한 커밋 더 합침.** 푸시 전 훅이 한 커밋 뒤처졌다고 막아 PR 905(`77d9101d8`)를 충돌 없이 합쳤다(이 합치기에는 pre-commit이 돌지 않는다). 합친 뒤의 전체 검증은 위 양보 때문에 로컬에서 돌리지 않고 PR의 CI에 맡긴다. 로컬에서는 대기열·일지 이름·pre-commit 차례의 시험만 쳤다.
- **회차 옮김.** PR 905부터 항목을 쓴 뒤의 회차는 일지마다의 회차 파일에 적는다. 이 브랜치가 승인 줄에 더한 셋(`handoff-failed-open-asks-to-send-leftover`, `run-checks-out-of-memory-with-parallel-sessions`, `vite-reoptimizes-new-dependency-after-merge`)을 `origin/dev`의 판으로 되돌리고 회차 파일로 옮겼다. `tools/queue_open_rows.py`가 센 값은 차례로 10회차, 13회차, 10회차다(vite는 `origin/dev`가 그 사이 한 회차를 더했다).
open-session을 부른다 2026-12-31T15:18:10Z

## 셀프 리뷰(새 세션, 2027-01-01)

본 범위: base 46c6f9db, 파일 5개와 커밋 0개, 미추적 1개. 표준 축과 명세 축을 나란히 돌렸다. Critical은 없고 Major는 두 축이 같은 것 하나를 냈다. 나머지는 Minor와 Nit이다.

- **Major(두 축, 재현함): 바깥의 `SKIP=check-mutations`를 새 시험이 물려받아 빨개졌다.** 자식 환경에서 `SKIP`을 벗기고, 시험이 스스로 `SKIP`을 세운 채 돌게 했다.
- **고친 것.**
  - 설정을 글자로 읽던 파서를 YAML과 pydantic 모델로 바꿨다(`- name:`으로 시작하는 훅과 들여쓰기가 다른 `repo` 블록을 놓쳤다).
  - ruff 둘이 멈추는 검사보다 앞이라는 조건을 판정에 더했다(명세의 "ruff 둘 뒤").
  - 빨간 경우에 `check-mutations`의 실패 표지를 단언한다.
  - "못 보는 것" 두 항목을 시험으로 고정했다.
  - 안쪽 pre-commit에 `PRE_COMMIT_HOME`을 줬고 명령은 `shlex.join`으로 만든다.
  - 티켓의 상태를 in-progress로 돌렸고 마지막 칸은 커밋이 pre-commit을 지난 뒤에 표시한다(ADR 0035).
  - 티켓, 일지, 대기열의 문장("검사는 그대로", ADR 0005 인용, 날짜 기점)과 설정 주석("ruff 만 빨가면")을 고쳤다.
- **남긴 것.** ADR 0005 이력은 더하지 않는다. 겹침 시험이 무엇을 보는지 적은 문장은 글자 그대로 참이고, 대기열의 승인이 "ADR 불필요"다. 고칠 수 없는 ruff 오류가 병렬 검사를 다 도는 것은 티켓에 적고 범위 밖으로 둔다.
- **PR 직전 리뷰에 밀 주장.** "ruff 둘에는 fail_fast 가 없어 ruff 만 빨가면 러너까지 이어 돌고, 서식 고침과 시험 실패를 한 시도에 함께 본다." "ADR 0005 이력 2026-10-07의 겹침 시험은 `CHECKS`의 명령과 id를 보므로 이 훅을 막지 않는다."
- **다시 돌린 것.** 커밋의 pre-commit으로 갈음했고 5회차에 모두 지났다.

## 커밋 시도

- **1회차(빨강).** 값싼 검사는 모두 지난 뒤 `parallel-checks`가 돌았고 3434초가 걸렸다. `pytest`에서 `test_manage.py::test_setup_이_쓴_사이트_파일을_서버가_받아들인다`와 `test_worker_process.py::test_데이터베이스에_닿지_못하면_1로_끝난다`가 자식 프로세스의 60초 제한을 넘겼다(2 failed, 11911 passed). 두 시험만 따로 돌리면 지났고 32.7초와 46.8초였다. 실패 직후에 `python` 프로세스가 90개, 남은 메모리가 1.9GB였고 다른 워크트리와 주 체크아웃의 `run_checks`·`pytest` 프로세스가 돌고 있었다(`Get-CimInstance Win32_Process`를 손으로 쳐서 봤다). 첫 실행이 도는 동안의 부하는 보지 않았다. 다른 러너가 끝난 뒤 다시 커밋한다.
- **2회차.** 다른 러너가 모두 사라지기를 100분 기다렸지만 03:24에도 `run_checks` 프로세스가 4개(러너 둘) 남아 있었다. 그때 남은 메모리는 5.4GB, `python` 프로세스는 50개로 1회차 실패 직후보다 가벼워, 더 기다리지 않고 커밋했다.
- **2회차 결과(빨강).** 값싼 검사와 병렬 검사의 다른 항목은 모두 지났고 `pytest`만 1 failed, 11912 passed였다(3521초). `tests/widget_admin/test_login_servers.py::test_없는_이름과_꼴이_틀린_이름의_읽기는_404다[aaa…]`에서 로그인 서버 등록이 201 대신 503을 받았다. 그 파일을 따로 돌리면 106 passed였다. 어느 시간 제한이 503을 냈는지는 확인하지 않았다. 1회차와 다른 시험이고, 실패 확인 뒤(04:30) `run_checks` 러너가 다른 체크아웃에서 셋 돌고 `python` 프로세스가 75개였다. 다른 전체 러너가 하나 이하가 된 뒤 다시 커밋한다.
- **3회차(빨강).** 04:37에 다른 전체 러너가 하나일 때 시작했다. `pytest`만 2 failed, 11911 passed였다(2069초). `test_rerun_runner.py::test_같은_갈래가_두_번_든_파일럿의_두_회차가_함께_돌아도_번호가_다르다`(두 회차가 겹치지 않아 `assert 1 == 2`)와 1회차에도 넘긴 `test_데이터베이스에_닿지_못하면_1로_끝난다`다. 05:14에 두 시험만 돌리니 앞의 것은 22.8초에 지났고 뒤의 것은 60초 제한을 다시 넘겼다. 그때 CPU는 100%, `python -c "import agent_os.main"`이 22.8초였고, CPU를 많이 쓰던 프로세스는 `09-backup-and-diagnostics`, `rag-engine`의 `01-reject-unknown-request-names`, 주 체크아웃의 pytest 작업 프로세스였다(`Win32_Process`의 명령 줄을 손으로 봤다). 그래서 다른 체크아웃의 시험이 CPU를 다 써서 난 빨강으로 본다. 시험과 검사는 고치지 않았다. 다른 pytest 작업 프로세스가 없을 때 다시 커밋한다.
- **4회차 전 대기.** 05:20부터 180분을 기다린 08:23에도 다른 워크트리(`open-session-env-menu-and-button`)의 `run_checks` 러너 하나가 08:05부터 돌고 있었고 CPU는 61%였다. 그 러너가 끝나기를 최대 90분 더 기다린 뒤 커밋한다.
- **4회차.** 90분을 더 기다린 09:54에도 다른 체크아웃의 시험이 돌고 있었다(`queue-approval-line-per-round`의 러너가 09:33에 새로 시작, CPU 96%, 남은 메모리 8.3GB). 조용한 틈을 더 기다리는 것은 끝이 없어 이대로 커밋한다. 검사는 건너뛰지 않는다.
- **4회차 결과(빨강).** `pytest`만 1 failed, 11912 passed였다(961초). `test_check_md_tables.py::test_한_줄에_겹친_목록_표식이_선형이다`가 1초 제한에 1.21초였다. 이번 변경은 `tools/check_md_tables.py`와 그 시험을 고치지 않는다. 10:14에 그 파일만 돌리니 44 passed였다(131초). 그때 다른 체크아웃의 시험은 `rag-engine`의 `release-0-1-tickets` 하나였고 CPU는 82%였다. 앞의 회차와 다른 시험이라 그대로 다시 커밋한다.
- **5회차(초록).** `web-verify` 927초, `pytest` 2063초로 모두 지나 `b59772851`이 만들어졌다.
- **인계하지 않았다.** 컨텍스트가 20만 토큰을 넘었다는 인계 계기는 3회차 커밋을 띄운 때 왔고 그 커밋이 실패해, `handoff.md` 1의 첫 갈래(계기를 낸 명령이 실패했다)로 이 세션에서 이었다.

## PR 직전 리뷰

- **CodeRabbit CLI** (`coderabbit-review` 서브에이전트, 커밋 2회차가 도는 동안): `review_completed`, findings 0, 대상 파일 6개. `Seat: not assigned`(`Plan: Free`, CLI 0.7.5). 고친 것과 남긴 것 없음.

## 회고

후보 다섯: 승인 1, 기각 4, 넘김 0. 만료할 항목은 이 브랜치와 `origin/dev` 두 출력에 함께 든 것이 없어 닫지 않았다.

- **승인: 다른 세션의 시험이 끝나기를 손으로 기다렸다.** 2·4회차 앞에서 100분, 180분, 90분을 기다렸고 조용한 틈은 오지 않았다. 5회차는 다른 시험 하나가 돌고 CPU가 82%일 때 지났다. 열린 `run-checks-out-of-memory-with-parallel-sessions`의 처방(러너끼리 차례를 정하는 잠금)이 대신할 일이라 13회차로 센다. 이번에는 메모리가 아니라 CPU였다(4회차 앞에 남은 메모리 8.3GB, CPU 96%). 메모리를 재는 것만으로는 이 사건을 막지 못한다.
- **기각: 부하에서 시간 시험이 빨개졌다.** 1~4회차에 서로 다른 시험 다섯(`test_manage`, `test_worker_process`, `test_login_servers`, `test_rerun_runner`, `test_check_md_tables`)이 실패했다. 닫힌 0306(ADR 0036)이 받아들인 종류라 회차를 더하지 않고 여기에만 적는다. 다시 열지는 사용자가 정한다.
- **기각: 같은 대기열 파일의 이웃한 두 줄이 `origin/dev`와 충돌한다.** 이 브랜치는 `mutation-table-checked-late`의 "어디로" 줄을, `origin/dev`는 바로 다음 "승인" 줄을 고쳤다. 열린 PR 905(`queue-approval-line-per-round`)가 회차를 일지마다의 파일로 옮기는 중이고 이 충돌을 세는 `queue-approval-line-conflict-again` 파일도 고친다. 여기에 회차를 더하면 충돌이 하나 더 생겨 더하지 않는다.
- **기각: 셀프 리뷰가 잡은 Major(새 시험이 바깥의 `SKIP`을 물려받음).** 리뷰가 제 몫을 한 한 번의 사건이고 검사나 표준으로 옮길 근거가 아직 없다.
- **기각: 긴 heredoc, 커밋 제목 길이, ruff 줄 길이, `git show origin/dev:경로`의 MSYS 변환.** 이미 있는 훅과 검사가 그 자리에서 막거나 알렸다.

## 다음

- 이 티켓에 남은 일은 PR, CI와 봇 리뷰, 병합이다. 병합 조건의 로컬 모델 시험 범위에는 들지 않는다.
- 이 티켓이 뒤로 넘긴 일은 없다. 다음 작업은 병합 뒤 next-session의 결정표로 정한다.

## 인계(커밋 뒤)

이 세션의 제목은 `chore/precommit-mutation-check-first`였고, 인계하며 `(인계함)`을 붙인다. 지시문:

```
다음 작업: .scratch/harness/issues/precommit-mutation-check-first.md. 커밋까지 마친 브랜치를 푸시해 PR을 열고 CI와 봇 리뷰를 거쳐 병합한다
다음 단계: 구현
어디서: 새 세션. 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌고(그 스킬이 사람에게 넘기는 것은 보고만 하고 답을 기다리지 않는다) 그 뒤 git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 대기열 precommit-cheap-checks-after-slow를 티켓 .scratch/harness/issues/precommit-mutation-check-first.md로 쓰고 한다
브랜치: chore/precommit-mutation-check-first
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2027-01-01-1135-precommit-mutation-check-first.md
이어받을 상태: 인계: 커밋 뒤. 티켓 닫기와 회고까지 커밋했고 푸시하지 않았다. 남은 것은 origin/dev 합치기(대기열 파일 mutation-table-checked-late의 이웃한 두 줄이 충돌한다. 양쪽을 남긴다), 푸시, PR, CI와 PR 봇 리뷰, 병합이다. PR 직전 CLI 리뷰는 지적 0으로 마쳤다. 이 일지의 인계 절은 커밋하지 않았으니 합치는 커밋에 싣는다. pre-commit의 시간 시험은 다른 세션의 시험이 함께 돌 때 네 번 빨갰다(일지 "커밋 시도"). 일지: docs/journal/2027-01-01-1135-precommit-mutation-check-first.md
확인할 선행 조건: 주 체크아웃 미갱신: 루트는 feature/02-receive-model-answer-in-pieces. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
이번 요청 범위: PR과 병합까지
```
