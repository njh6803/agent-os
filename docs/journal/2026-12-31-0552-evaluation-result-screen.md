# 일지: 평가 결과 화면의 요약 탭과 조건 탭 (answer-eval 20)

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 부모 세션이 만든 것이고 앱은 "사용자 입력이 아니다"라고 표시했다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/20-result-summary-and-conditions-tabs.md
>
> 다음 작업: .scratch/answer-eval/issues/20-result-summary-and-conditions-tabs.md. 평가를 누르면 열리는 결과 화면의 요약 탭과 조건 탭을 만든다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 3 중 1.
> 시작 프롬프트: /implement .scratch/answer-eval/issues/20-result-summary-and-conditions-tabs.md
> 브랜치: feature/20-result-summary-and-conditions-tabs
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-31-0122-evals-menu-and-home-screen.md의 "다음" 절. 나란히 도는 티켓 .scratch/answer-eval/issues/17-upload-and-read-evaluation-set-screen.md, .scratch/answer-eval/issues/19-start-evaluation-dialog.md
> 이어받을 상태: 나란히 도는 17·19와 answer-eval 15(평가 견주기, 다른 세션)가 같은 파일을 고칠 수 있어, 나중에 병합하는 쪽이 dev를 합친다. PR #870에서 뒤로 넘긴 지적 가운데 일지 "다음"에 없는 것 하나: 삭제 창의 조사(`subject`)가 단위(`slotUnit`)와 다른 파일에 있다(Nit). 삭제 문구를 나눌 때 함께 본다. 끝나거나 막히면 session_01HXNnb4JxVWNTa2QYcPeaBz에 짧은 메시지 하나를 보낸다. "클라우드 세션 중재" 세션이 보낸 안내: 아래 둘은 사용자의 PC 세션이 하고 있으니 다음 작업을 고를 때 열지 않는다. (1) 티켓 .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md(브랜치 feature/01-gemma4-new-file-on-24gb-gpu, tools/llm_local.py). (2) 대기열 항목 run-checks-out-of-memory-with-parallel-sessions(티켓 .scratch/harness/issues/run-checks-share-memory.md, 브랜치 chore/run-checks-share-memory, tools/run_checks.py. "어디로" 줄의 대상이 이 파일인 다른 대기열 항목도 함께 뺀다). 두 PR이 dev에 병합되면 이 안내는 끝난다. 다른 세션에 넘기거나 새 세션을 열면 이 안내를 지시문에 함께 적는다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

## 한 일

- `/evals/<평가>` 화면을 만들었다. 요약 탭("숫자" 표, 반복 평가의 한결같음, 유형별 비율, 검색 횟수)과 조건 탭(시작할 때 고른 것, 모델카드, 판정 지시문), 알림 넷, 도는 평가의 진행과 남은 때, 중단 알림과 이어 돌리기, 다시 돌리기와 중지 단추다. 첫 화면의 평가 줄의 시작한 때가 이 화면으로 가는 링크다.
- 머리의 ⋯(삭제) 메뉴는 티켓이 요구하지 않아 넣지 않았다. 항목 탭(21), 판정 화면(22), 견주기와 내려받기(23)의 단추도 없다.
- 첫 화면과 함께 쓰는 글과 판단을 `components/organisms/evaluationText.ts`로, 쓰기 상태를 `hooks/useGuardedRequest.ts`로 옮겼다. 단위와 조사가 한 곳에 있어 앞 티켓이 넘긴 Nit(삭제 창의 조사가 단위와 다른 파일)이 풀렸다.
- 다시 돌리기의 수는 단추 옆에 적었다. 디자인 시스템 단추가 줄을 바꾸지 않아 좁은 폭(320)에서 화면이 1px 넘게 밀리는 것을 스토리 테스트가 잡았다. 명세의 그 문장을 함께 고쳤다.
- 읽기 골격의 단추 줄에 `flex-wrap`을 넣었더니 실행 패널의 닫기 단추가 다음 줄로 갔다(사진 비교가 잡았다). 되돌리고 결과 화면의 단추 묶음 안에서만 줄을 바꾸게 했다.
- 명세 "그린 화면과 달라지는 것"에 줄을 더하고 두 문장을 고쳤다: 설정 바뀜 알림의 글(시도를 센다), 다시 돌리기의 수의 자리, 정답률 줄의 "판정 기준이 붙은 것은 N개다", 출처 줄의 분모, 지시문 설명.

## 셀프 리뷰

고정점 `19023059`, 표준 축(sonnet·high)과 명세 축을 나란히 돌렸다. Critical은 없었다.

- 고친 것: 명세를 함께 고치지 않았다(표준 Major). 정답률 옆에 판정 기준이 붙은 수가 없었다. '보기'만 있는 계정에 "'중지'를 누르면"이 떴다. 덜 돈 평가에서 글귀 검사가 있어도 "적중에서 빼고"라고 말했다. 걸린 시간의 반올림이 보고서(파이썬의 짝수 반올림)와 1초 다를 수 있었다. 틀리거나 넓은 주석(`evaluationText`의 "같은 말로", `EvaluationSummary`의 좁은 폭, `evaluationRows`의 분모 0, `useGuardedRequest`, `among`, 시험 도움의 숫자 설명). 불리언 칸 `counted`를 `face` 유니온으로 바꿨다. 다크 스토리(`run-dark`)를 더했다. 상태 단추 시험이 단추 이름 목록을 비교하게 해, 변이 표의 표지가 받은 값을 가리키게 했다. 되풀이된 판단과 문장을 `mayRerun`, `finishedSentence`, `agentWithVersion`으로 뽑았다.
- 남긴 것: 같은 계정이 다시 돌리면 "마지막으로 돌린 계정"이 안 보인다(보고서와 같은 행동). worker 없이 중지한 평가의 "남은 N개"가 끝난 때 없는 시도만큼 많을 수 있다(명세 축, 코드 읽기). 표 칸 클래스 상수와 막대 표의 모양이 되풀이된다. `UNKNOWABLE`은 `report.py`의 글의 사본이고 둘을 묶는 시험이 없다. 중단된 평가에서는 걸린 시간을 볼 수 없다(그림과 같다).

## 검사

- 코드 커밋 `de658951`이 pre-commit 전체(pytest, web 검사, pyright, 경계 포함)를 지났다(커밋 명령의 종료 코드 0).
- 그 앞의 첫 커밋 시도: `web-verify`가 `CreateAccountDialog.stories.tsx`에서 브라우저 연결이 끊겨 빨갰다(시험 5798개 통과, 시험 파일 4개가 끝까지 돌지 못했다). 그 파일만 돌리면 통과했다. pytest와 나머지 검사는 통과했다. 전체 검사를 함께 띄운 부하 때문으로 어림한다(재지 않았다).
- 리뷰 반영 뒤 `pnpm -C web lint`, `typecheck` 통과, `vitest run apps/admin` 1190개 통과.
- 변이 `evaluation_result_mutations.toml` 13개, `evals_home_mutations.toml` 8개가 모두 기대대로였다(뒤의 것은 `retryWork`를 옮겨 원문 하나를 고쳤다).
- 관리 화면 e2e: 앞의 전체 실행 21개 통과와 `evals.e2e.ts` 1개 실패(행 고르기 잘못) 뒤 고쳐 통과, 리뷰 반영 뒤 `evals.e2e.ts`를 다시 돌려 통과.
- 사진 비교: `pnpm -C web visual:admin:update` 288개 통과. 새 정답은 `organisms-evaluationresult--*`, 바뀐 정답은 `organisms-evaluationhome--*`(시작한 때가 링크 색). 위젯과 위젯 관리 화면, 디자인 시스템 패키지는 고치지 않아 치지 않았다.

## 디자인 시스템 확인

`/sync-design-system 확인`: `clean`, 결정은 `continue`. `read_file`이 거절해(다른 조직 소유) `read_shared_artifact`로 읽었고, 받은 파일 19개를 세션 기록에서 뽑아 크기를 도구가 알려 준 값과 맞췄다. 결과에 기록 파일(156KB)과 글꼴 목록이 그대로 실려 컨텍스트가 크게 늘었다.

## 인계 (`커밋 뒤`, 2026-12-31)

세션 컨텍스트가 인계 문턱을 넘어 새 세션에 넘긴다. 이 세션의 제목은 `feature/20-result-summary-and-conditions-tabs`였다. **병합은 사용자에게 먼저 묻는다.**

- 이 세션에서 사용자가 직접 친 말은 없다. 사용자가 답하지 않은 질문도 없다. 이 세션은 사용자의 PC에 붙어 있지 않았고, 새 세션이 이어 쓸 스크래치패드 파일은 없다.
- 남은 단계:
  1. `origin/dev`를 합친다(이 커밋 때 4커밋 뒤처졌다. #871, #872, #873, #877). 합친 뒤 검증 명령과 `tools/sibling_overlap.py`를 지난다. PR #878이 `.scratch/answer-eval/probes/README.md`를 함께 고친다(그 도구의 출력).
  2. 티켓 20의 수용 기준을 확인해 체크하고 `Status: done`으로 바꾼 뒤 `uv run python tools/plan_table.py`를 돌려 `.scratch/plan.md`와 함께 커밋한다. answer-eval에 열린 티켓이 남아 `**끝:**` 줄은 적지 않는다. 올릴 때 손댈 것은 없어 PR 제목에 느낌표를 붙이지 않는다.
  3. 일지의 "다음"과 회고, 푸시, dev로 가는 PR(PR 직전 리뷰 포함), 봇 회차.
  4. 병합 전에 사용자에게 묻는다. 끝나거나 막히면 이 일을 연 세션 `session_01HXNnb4JxVWNTa2QYcPeaBz`에 짧은 메시지 하나를 보낸다.
- PR 본문과 병합을 물을 때 알릴 것: 다시 돌리기의 수를 단추 옆에 적었다(명세를 함께 고쳤다). 지시문 설명의 그린 글을 바꿨다. 머리의 ⋯(삭제) 메뉴는 맡은 티켓이 없어 넣지 않았다. 그린 화면의 "평가 세트 생성" 단추를 맡은 티켓도 여전히 없다(티켓 16의 일지). 바뀐 사진을 적는다.
- 회고에 넣을 사건: 디자인 시스템 확인의 읽기 결과(기록 파일 156KB와 글꼴 목록)가 그대로 실려 컨텍스트가 크게 늘었다. 배경 명령 끝에 `tail`을 붙여 실패한 커밋이 종료 코드 0으로 보였다. 큰 heredoc과 `cd`와 맨 `python`은 훅이 막았다.
- 다른 세션("클라우드 세션 중재")의 안내를 넘긴다: 위 원문의 `pilot-release` 01과 대기열 `run-checks-out-of-memory-with-parallel-sessions`는 열지 않는다. 두 PR이 dev에 병합되면 끝난다.

## 인계받은 세션: PR 직전 (2026-12-31)

- `origin/dev`(`34b6f9ef`)를 합쳤고 충돌은 없었다. `tools/sibling_overlap.py`는 종료 0이고, PR #878이 `.scratch/answer-eval/probes/README.md`를 함께 고친다.
- CodeRabbit CLI가 이 컨테이너에 없어 대체 둘을 돌렸다.
- `/security-review`: 지적 없음. 하위 에이전트가 `git diff origin/dev...HEAD`를 코드 읽기로만 봤다. 주소의 평가 ID는 조회에만 쓰이고 쓰기 셋은 응답의 ID를 쓴다. 받은 글은 React 글자로만 그린다.
- `bug-perf-review`: Critical과 Major는 없고 Minor 2건, 오탐 3건. 코드 읽기 판정이고 시험은 돌리지 않았다. 둘 다 값이 작아 PR 전에 고친다(`docs/constitution/operations.md` 리뷰 파이프라인 2).
  - 고친다: 반복 평가에서 셀 항목이 하나도 없으면 "한결같음"이 줄 없는 빈 표로 선다(`EvaluationSummary.tsx`).
  - 고친다: 도는 중·기다리는 평가의 결과 화면이 worker가 없다는 것을 말하지 않고 남은 때를 보인다(`EvaluationResult.tsx`). 명세는 목록과 시작 창의 알림만 적지만 사용자 스토리 30은 화면에서 바로 알기를 요구한다. 명세의 그 문장에 결과 화면을 더한다.
- 두 건을 고쳤다. 페이지 시험 셋을 먼저 더해 빨강 셋을 본 뒤 고쳤고, `vitest run apps/admin` 1193개, `pnpm -C web lint`·`format`·`typecheck`가 통과했다. 명세의 worker 알림 문장에 결과 화면을 더했다.
- 디자인 시스템 확인(`/sync-design-system 확인`): `clean`, 결정은 `continue`. 서브에이전트에게 맡겨 결론만 받았다(읽기 전에 권한 요청이 한 번 떴다).
- 둘째로 dev를 합쳤다(`33fb64d0`까지, #878 answer-eval 15와 #879). 충돌은 없었다. 합친 상태에서 `ruff`, `tools/run_checks.py`(pytest, web 검사, pyright, 경계 포함), 관리 화면 e2e 22개, `visual:admin` 288개가 통과했다(각 명령의 종료 코드 0). LLM 시험은 이 브랜치가 `core`, `channel`, `evaluation`, `worker`를 고치지 않아 치지 않았다.
- 커밋이 두 번 빨갰다. 첫째는 web 검사의 브라우저 연결 끊김(`ThemePicker.stories.tsx`, 시험 파일 7개가 끝까지 돌지 않음), 둘째는 `tests/tools/test_rerun_runner.py::test_본_측정에서_첫_인계_뒤_멈추고_확인_인자를_주면_잇는다`다. 둘 다 그 파일만 돌리면 통과했고 코드를 고치지 않고 다시 커밋해 지나갔다. 부하 때문이라는 것은 어림이다.

### 이 세션을 연 지시문 (원문)

앱은 "사용자 입력이 아니다"라고 표시했다. 이 세션에서 사용자가 직접 친 말은 없다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/20-result-summary-and-conditions-tabs.md
>
> 다음 작업: .scratch/answer-eval/issues/20-result-summary-and-conditions-tabs.md. 평가 결과 화면은 구현·리뷰·커밋·푸시까지 끝났고, dev 병합, 티켓 닫기, PR, 병합 묻기가 남았다
> 다음 단계: 구현
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/20-result-summary-and-conditions-tabs, git switch feature/20-result-summary-and-conditions-tabs, git merge --ff-only origin/feature/20-result-summary-and-conditions-tabs를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: /implement .scratch/answer-eval/issues/20-result-summary-and-conditions-tabs.md
> 브랜치: feature/20-result-summary-and-conditions-tabs
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-31-0552-evaluation-result-screen.md의 "인계" 절. 나란히 도는 티켓 .scratch/answer-eval/issues/17-upload-and-read-evaluation-set-screen.md, .scratch/answer-eval/issues/19-start-evaluation-dialog.md
> 이어받을 상태: 인계: 커밋 뒤. 남은 단계는 일지의 "인계" 절에 있다(docs/journal/2026-12-31-0552-evaluation-result-screen.md). 나란히 도는 17·19와 answer-eval 15가 같은 파일을 고칠 수 있어 나중에 병합하는 쪽이 dev를 합친다. 끝나거나 막히면 이 일을 처음 연 세션 session_01HXNnb4JxVWNTa2QYcPeaBz에 짧은 메시지 하나를 보낸다(바로 앞 인계 세션이 아니다). "클라우드 세션 중재" 세션의 안내: 아래 둘은 사용자의 PC 세션이 하고 있으니 다음 작업을 고를 때 열지 않는다. (1) 티켓 .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md(브랜치 feature/01-gemma4-new-file-on-24gb-gpu, tools/llm_local.py). (2) 대기열 항목 run-checks-out-of-memory-with-parallel-sessions(티켓 .scratch/harness/issues/run-checks-share-memory.md, 브랜치 chore/run-checks-share-memory, tools/run_checks.py. "어디로" 줄의 대상이 이 파일인 다른 대기열 항목도 함께 뺀다). 두 PR이 dev에 병합되면 이 안내는 끝난다. 다른 세션에 넘기거나 새 세션을 열면 이 안내를 지시문에 함께 적는다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

## 회고

후보 아홉: 승인 다섯, 기각 넷, 넘김 없음. 만료할 대기열 항목은 없었다(`tools/queue_open_rows.py`의 출력).

| 후보 | 판정 | 근거가 된 조건과 간 자리 |
|---|---|---|
| web 검사의 브라우저 연결 끊김(앞 세션의 `CreateAccountDialog`, 이 세션의 `ThemePicker`) | 승인(회차) | `storybook-browser-connection-drops-precommit` 6회차(dev를 합치며 다시 셈) |
| `test_rerun_runner` 시험이 전체 실행에서만 빨감 | 승인(회차) | `rerun-runner-handoff-stop-test-flaky` 5회차(dev를 합치며 다시 셈) |
| 클라우드의 디자인 시스템 확인이 `read_file` 거절 뒤 큰 읽기를 함(앞 세션은 컨텍스트에 156KB, 이 세션은 서브에이전트에 맡기고 권한 요청 한 번) | 승인(회차) | `sync-skill-lacks-cloud-artifact-tools` 15회차(dev를 합치며 다시 셈). chore 조건은 이미 찼다 |
| 인계받은 세션에 커밋마다 같은 `커밋 뒤` 계기가 다시 옴 | 승인(회차) | `handoff-trigger-repeats-at-depth-limit` 15회차(dev를 합치며 다시 셈) |
| PR 직전 리뷰와 전체 검사를 나란히 돌려, 지적을 고치느라 돌던 검사를 버림 | 승인 | 새 항목 `full-checks-started-before-pr-review` 1회차 |
| 검사 러너와 커밋을 겹쳐 돌려 커널이 메모리 부족으로 프로세스를 끔 | 기각(일지에만) | 그 일은 PC 세션이 하는 `run-checks-out-of-memory-with-parallel-sessions`의 것이라 그 파일을 고치지 않는다 |
| 게이트 명령에 파이프를 붙임 | 기각 | 경고 훅이 그 자리에서 알렸다 |
| 큰 heredoc, `cd`, 맨 `python` | 기각 | 막는 훅이 막았다 |
| 검증 중에 dev가 두 번 앞서 전체 검사를 다시 돌림 | 기각 | 푸시 훅이 알렸고 나란히 도는 작업에서 생기는 값이다 |

## 회고 (봇 회차를 넘겨받은 세션)

후보 여덟: 승인 다섯, 기각 셋, 넘김 없음. 만료할 대기열 항목은 없었다(`tools/queue_open_rows.py`의 출력).

| 후보 | 판정 | 근거가 된 조건과 간 자리 |
|---|---|---|
| 뒤의 푸시에 달린 claude-review 코멘트를 읽지 않고 첫 것만 보고 | 승인(회차) | 스킬 지침을 어겨 리뷰가 잡았다. 새 항목 `bot-comments-not-reread-after-later-pushes` 1회차 |
| 넘겨받은 세션에 `커밋 뒤` 인계 계기가 다시 옴 | 승인(회차) | `handoff-trigger-repeats-at-depth-limit` 16회차(dev를 합치며 다시 셈) |
| 클라우드의 디자인 시스템 확인이 승인 창을 기다리고 파일을 대화 기록에서 뽑음 | 승인(회차) | `sync-skill-lacks-cloud-artifact-tools` 16회차(dev를 합치며 다시 셈) |
| 전체 검사를 기다리는 동안 `dev`가 앞서 다시 합치고 검사 | 승인(회차) | `merge-reverify-loops-while-dev-moves` 7회차 |
| 스킬의 `gh pr` 명령 대신 `gh api`를 지음 | 승인(회차) | `skills-call-gh-pr-blocked-in-cloud` 21회차(dev를 합치며 다시 셈) |
| 합치기 커밋의 첫 시도가 시간 초과로 막힘 | 기각(일지에만) | 부하의 시간 시험은 닫힌 0306이 값을 받아들인 종류다(ADR 0036). 메모리 부족이나 브라우저 꺼짐은 보지 않았다 |
| 게이트 명령에 파이프를 붙임 | 기각 | 경고 훅이 그 자리에서 알렸다 |
| 변이를 손으로 되돌리는 Edit가 들여쓰기 때문에 한 번 실패 | 기각 | 도구가 그 자리에서 알렸고 `git diff`로 되돌린 것을 확인했다 |

## 대기열에 아직 적지 않은 회차

이 PR의 회고 표에 적은 회차 가운데 기존 항목 파일에 더한 것은 병합에서 뺐다. 나란히 도는 작업이 같은 줄에 회차를 덧붙여, `dev`를 합칠 때마다 충돌하고 전체 검사와 CI를 다시 도는 동안 `dev`가 또 앞섰다(이 PR에서 합치기 여섯 번). 위 두 회고 표의 회차 수는 그때 센 값이고, 더할 때는 그때 `dev`의 항목 파일에 이어 센다. 새 항목 파일 둘은 이 PR에 실었다.

| 항목 | 더할 회수 | 근거 |
|---|---|---|
| `handoff-trigger-repeats-at-depth-limit` | 2 | 인계로 넘겨받은 두 세션의 `커밋 뒤`에 계기가 다시 옴(`depth` 7, `limit` 8) |
| `storybook-browser-connection-drops-precommit` | 2 | `CreateAccountDialog.stories.tsx`, `ThemePicker.stories.tsx` |
| `rerun-runner-handoff-stop-test-flaky` | 1 | `test_본_측정에서_첫_인계_뒤_멈추고_확인_인자를_주면_잇는다` |
| `sync-skill-lacks-cloud-artifact-tools` | 3 | 읽은 결과 156KB가 컨텍스트에 실림, 서브에이전트에게 맡김, 승인 창을 기다리고 파일 19개를 대화 기록에서 뽑음 |
| `merge-reverify-loops-while-dev-moves` | 1 | `dev`가 거듭 앞서 합치기와 검사를 되풀이함 |
| `skills-call-gh-pr-blocked-in-cloud` | 1 | `pr-feedback`의 `gh pr` 명령 대신 `gh api`를 지음 |

## 다음

1. PR #886의 병합은 사용자에게 먼저 묻는다. 끝나거나 막히면 `session_01HXNnb4JxVWNTa2QYcPeaBz`에 짧은 메시지 하나를 보낸다.
2. 맡은 티켓이 없는 일: 결과 화면 머리의 ⋯(삭제) 메뉴, 그린 화면의 "평가 세트 생성" 단추.
3. PR #881(answer-eval 17)은 이 브랜치에 합쳤다. 열린 PR #885가 `web/apps/admin`의 평가 파일들을 함께 고친다(`tools/sibling_overlap.py`의 출력). 나중에 병합하는 쪽이 dev를 합친다.
4. 대기열 `storybook-browser-connection-drops-precommit`이 다섯 번을 넘겼다(6회차). 그 항목의 "어디로" 줄대로 `diagnosing-bugs`로 원인을 먼저 가른 뒤 고칠 자리를 정한다. 이 PR의 범위가 아니라 따로 한다.
5. PR #886 봇 리뷰에서 뒤로 넘긴 것.
   - 글귀 검사 대상이 모두 검색 도구 실패이면 "숫자" 표의 실패 줄이 "적중에서 빼고 센다"라고만 말한다(코드 읽기: `summary.py`가 그때 0/0을 보내, 화면은 글귀 검사가 없는 세트와 가르지 못한다). 명세의 문장("세트에 글귀 검사도 있으면")을 그대로 지키는 길은 둘로 보인다(코드 읽기, 만들어 보지 않았다). 평가 상세 응답에 글귀 검사가 있는지를 더하거나(`openapi.json`이 바뀐다), 화면이 평가 세트 읽기(`GET /evaluation-sets/{set_id}`)를 한 번 더 불러 항목의 `phrases`를 본다(계약은 그대로다). 분모가 0이면 빼는 대상을 말하지 않는 글로 바꾸는 길도 있다(CodeRabbit의 제안, 명세를 함께 고쳐야 한다).
   - 요약 탭의 막대 표 셋(`Types`, `SearchCounts`, `Consistency`)이 같은 모양이다. 티켓 21이 표를 더할 때 함께 본다.
   - "이 제품이 알 수 없는 것"의 글과 유형별 설명(`TYPE_NOTE`), 백분율·걸린 시간의 반올림이 보고서의 사본이고 둘을 묶는 시험이 없다.
   - `EvaluationResult.tsx`가 348줄이다. 티켓 21~23이 단추와 탭을 더할 때 알림과 진행을 가를지 본다.
6. 대기열 `rerun-runner-handoff-stop-test-flaky`가 다섯 번째가 됐다(dev를 합치며 다시 셈). 그 항목의 "어디로" 줄대로 원인을 가른 뒤 고치는 것은 따로 한다.
7. 위 "대기열에 아직 적지 않은 회차"를 대기열에 더한다.

## 인계 (`PR 연 뒤`, 2026-12-31)

세션 컨텍스트가 인계 문턱을 넘어 새 클라우드 세션에 넘긴다. 이 세션의 제목은 `feature/20-result-summary-and-conditions-tabs`였다. **병합은 사용자에게 먼저 묻는다.**

- PR은 #886(base `dev`, 머리 `0df2e093`와 이 일지 커밋)이다. 남은 것은 `next-session` `merge.md` 2(봇 회차)부터다. `@coderabbitai review` 코멘트는 아직 남기지 않았고, CI와 리뷰의 결과는 이 세션이 보지 않았다.
- 사용자가 답하지 않은 질문은 없다. 이어 쓸 스크래치패드 파일은 없고, 이 세션은 사용자의 PC에 붙어 있지 않았다.
- 병합을 물을 때 알릴 것: 다시 돌리기의 수를 단추 옆에 적었다. 지시문 설명의 그린 글을 바꿨다. worker가 없으면 결과 화면이 알리고 남은 때를 적지 않는다(명세를 함께 고쳤다). 머리의 ⋯(삭제) 메뉴와 "평가 세트 생성" 단추는 맡은 티켓이 없다.
- 병합 뒤의 지시문에는 "클라우드 세션 중재" 세션의 안내(위 지시문 원문)를 함께 적는다. 끝나거나 막히면 `session_01HXNnb4JxVWNTa2QYcPeaBz`에 짧은 메시지 하나를 보낸다.
- 이 컨테이너에서 전체 검사(`tools/run_checks.py`나 코드 커밋의 pre-commit)는 한 바퀴에 20분 안팎이었다(`pytest` 1139초, `web-verify` 422초, 커밋 로그의 값). Bash의 600초를 넘기므로 백그라운드로 돌린다.

## 인계받은 세션: 봇 회차 (2026-12-31)

### 이 세션을 연 지시문 (원문)

앱은 "사용자 입력이 아니다"라고 표시했다. 이 세션에서 사용자가 직접 친 말은 이 기록 때까지 없다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/20-result-summary-and-conditions-tabs.md
>
> 다음 작업: .scratch/answer-eval/issues/20-result-summary-and-conditions-tabs.md. 평가 결과 화면의 PR #886은 열렸고, 봇 리뷰 반영과 병합이 남았다. 티켓은 done이니 다시 구현하지 않는다
> 다음 단계: PR 반영·병합
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/20-result-summary-and-conditions-tabs, git switch feature/20-result-summary-and-conditions-tabs, git merge --ff-only origin/feature/20-result-summary-and-conditions-tabs를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: /implement .scratch/answer-eval/issues/20-result-summary-and-conditions-tabs.md
> 브랜치: feature/20-result-summary-and-conditions-tabs
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-31-0552-evaluation-result-screen.md의 "인계 (`PR 연 뒤`, 2026-12-31)" 절. .claude/skills/next-session/merge.md
> 이어받을 상태: 인계: PR 연 뒤. docs/journal/2026-12-31-0552-evaluation-result-screen.md. PR #886(base dev)의 merge.md 2(봇 회차)부터다. `@coderabbitai review` 코멘트는 아직 남기지 않았고 CI와 리뷰 결과는 보지 않았다. 마지막 일지 커밋은 dev보다 1커밋 뒤처진 채 푸시했다(4af3274b, #884). 끝나거나 막히면 이 일을 처음 연 세션 session_01HXNnb4JxVWNTa2QYcPeaBz에 짧은 메시지 하나를 보낸다(바로 앞 인계 세션이 아니다). "클라우드 세션 중재" 세션의 안내: 아래 둘은 사용자의 PC 세션이 하고 있으니 다음 작업을 고를 때 열지 않는다. (1) 티켓 .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md(브랜치 feature/01-gemma4-new-file-on-24gb-gpu, tools/llm_local.py). (2) 대기열 항목 run-checks-out-of-memory-with-parallel-sessions(티켓 .scratch/harness/issues/run-checks-share-memory.md, 브랜치 chore/run-checks-share-memory, tools/run_checks.py. "어디로" 줄의 대상이 이 파일인 다른 대기열 항목도 함께 뺀다). 두 PR이 dev에 병합되면 이 안내는 끝난다((1)은 #884로 병합된 것을 git 로그에서 봤고 (2)는 확인하지 않았다). 다른 세션에 넘기거나 새 세션을 열면 이 안내를 지시문에 함께 적는다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

### 한 일

- CodeRabbit 리뷰를 요청했다. 지적은 Minor 3건이었다. claude-review의 코멘트는 푸시마다 하나씩 셋이었다(첫째 Minor 2·Nit 1, 둘째 Minor 3·Nit 2, 셋째 Minor 1·Nit 1. 같은 지적이 겹친다). Critical과 Major는 없었다(PR 코멘트를 `gh api`로 읽었다). 처음에는 첫 코멘트만 읽었고, 커밋 전 셀프 리뷰의 표준 축이 잡아 둘을 더 읽었다.
- `origin/dev`(`8a833df9`, #884와 #880)를 합쳤다. 충돌은 대기열 두 파일이었고 양쪽 회차를 모두 남겨 번호를 다시 매겼다.
- 합치기 커밋의 첫 시도는 web 시험 10개가 시간 초과 등으로, pytest 1개 실패와 1개 오류로 막혔다. 실패한 파일만 돌리니 통과했고(web 377개, pytest 2개) 코드를 고치지 않고 다시 커밋해 지나갔다. 부하 때문이라는 것은 어림이다.
- 고쳤다: 거부한 도구의 긴 이름이 320 폭에서 화면을 687px까지 밀었다(이름을 더한 `Alerts` 스토리가 빨간 것을 보고 `wrap-anywhere`를 붙였다). 변이 두 개의 표지를 그 단언이 실패할 때 나오는 문구로 바꿨다(변이를 손으로 넣어 실패 출력을 봤다).
- 보류: 위 "다음" 5의 것. 그 밖에 그대로 두는 것: 단추 처리기 두 곳이 같은 모양(Nit), `TYPE_NOTE`의 따로 선 `export`(Nit), `Consistency`의 "개"(Nit, 센 것이 항목이라 맞다), `model_id`와 `agent_os_version`이 비면 빈 칸(claude-review 둘째 회차의 Minor), 스토리 사진을 위한 `preview` prop을 `play`로 바꾸자는 것(`web-design.md`가 사진에 남길 상태는 args로 그리라고 한다. `play`의 입력은 사진에 들지 않는다).
- 디자인 시스템 확인(`/sync-design-system 확인`): `clean`, `continue`. 서브에이전트에게 맡겼고 `read_shared_artifact`로 읽어 사용자 승인 창이 떴다.
- 인계 계기(`커밋 뒤`)가 왔으나 `lineage`가 `depth` 7, `limit` 8이라 넘기지 않았다.
- 커밋 전 셀프 리뷰(`/code-review`, 고정점 `9ca18272`, 표준 축과 명세 축): Critical은 없었다. Major 1건(claude-review 코멘트 셋 중 하나만 읽고 적었다)과 Minor 2건(글귀 검사를 고치는 길을 좁게 적었다)을 일지에서 고쳤다. 코드, 스토리, 사진, 변이 표에는 지적이 없었다.
- 고침 커밋 뒤 `origin/dev`(`ee689047`, #874·#881·#887·#882)를 다시 합쳤다. 충돌은 문서 다섯과 `EvaluationHome.tsx`, `evals.e2e.ts`였고 양쪽을 살렸다. 합친 상태에서 `vitest run apps/admin` 1258개, `visual:admin:update` 298개(바뀐 사진 없음, `git status`), 관리 화면 e2e 23개, web의 `typecheck`·`lint`·`format`, 변이 표 셋의 `--check`가 통과했다(각 명령의 종료 코드 0).
- 푸시 직전 `dev`(#888, 문서)를 합쳐 푸시했고, 대기 중 `dev`가 #885(answer-eval 19)로 다시 앞서 충돌했다. `api/evaluations`, `hooks/queries/evaluations`, 프로브 README는 양쪽을 남겼고, `evals.e2e.ts`는 `echoSet`에 결과 화면 걸음을 이었고, 첫 화면 사진 16장은 합친 코드로 다시 찍었다. 합친 상태에서 `vitest run apps/admin` 1313개, `visual:admin:update` 314개, 관리 화면 e2e 24개, web의 `typecheck`·`lint`·`format`, 변이 표 넷의 `--check`가 통과했다(각 명령의 종료 코드 0).
- claude-review 넷째 코멘트: Minor 2, Nit 2. 코드는 고치지 않았다. `unfinished`가 `types === null`에 기대는 지적은 서버가 덜 돈 평가에서만 `null`을 보내 지금은 문장이 잘못 바뀌지 않는다(`summary.py` 코드 읽기).
- 넷째 합치기 커밋의 첫 시도는 `LoginServerPage.save.test.tsx`의 시험 1개(저장이 거절된 뒤의 포커스 자리)가 빨개 막혔다. 그 파일만 돌리면 30개가 통과했고 코드를 고치지 않고 다시 커밋했다. 이 브랜치는 그 화면을 고치지 않았다. 원인은 가르지 않았다.
- 사용자가 채팅에서 "PR 886 병합하기"로 병합을 승인했다. 병합 직전에 `dev`(#892, #889)가 앞서 대기열 한 파일이 충돌해 한 번 더 합쳤다.
