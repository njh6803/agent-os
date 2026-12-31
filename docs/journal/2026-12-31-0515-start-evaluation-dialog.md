# 2026-12-31 (05:15 UTC) 평가를 네 단계로 골라 시작하는 창을 만든다 (answer-eval 19)

브랜치 `feature/19-start-evaluation-dialog`(기준 `origin/dev` `19023059`), 클라우드 세션이라 새 클론에서 시작했고 워크트리는 만들지 않았다. next-session 지시문이 연 새 세션이다.

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 부모 세션이 만든 것이고 앱은 "사용자 입력이 아니다"라고 표시했다. 이 세션에서 사용자가 직접 친 말은 없다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/19-start-evaluation-dialog.md
>
> 다음 작업: .scratch/answer-eval/issues/19-start-evaluation-dialog.md. 평가를 네 단계로 골라 시작하는 창을 만든다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 3 중 3.
> 시작 프롬프트: /implement .scratch/answer-eval/issues/19-start-evaluation-dialog.md
> 브랜치: feature/19-start-evaluation-dialog
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-31-0122-evals-menu-and-home-screen.md의 "다음" 절. 나란히 도는 티켓 .scratch/answer-eval/issues/20-result-summary-and-conditions-tabs.md, .scratch/answer-eval/issues/17-upload-and-read-evaluation-set-screen.md
> 이어받을 상태: 나란히 도는 17·20과 answer-eval 15(평가 견주기, 다른 세션)가 같은 파일을 고칠 수 있어, 나중에 병합하는 쪽이 dev를 합친다. 끝나거나 막히면 session_01HXNnb4JxVWNTa2QYcPeaBz에 짧은 메시지 하나를 보낸다. "클라우드 세션 중재" 세션이 보낸 안내: 아래 둘은 사용자의 PC 세션이 하고 있으니 다음 작업을 고를 때 열지 않는다. (1) 티켓 .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md(브랜치 feature/01-gemma4-new-file-on-24gb-gpu, tools/llm_local.py). (2) 대기열 항목 run-checks-out-of-memory-with-parallel-sessions(티켓 .scratch/harness/issues/run-checks-share-memory.md, 브랜치 chore/run-checks-share-memory, tools/run_checks.py. "어디로" 줄의 대상이 이 파일인 다른 대기열 항목도 함께 뺀다). 두 PR이 dev에 병합되면 이 안내는 끝난다. 다른 세션에 넘기거나 새 세션을 열면 이 안내를 지시문에 함께 적는다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

## 한 일

- 첫 화면의 머리에 '평가 시작' 단추를 달고, 네 단계 시작 창(`StartEvaluationDialog`, `StartConfirm`, `StartToolsField`)을 만들었다. 서버와 `openapi.json`은 고치지 않았다. 창이 읽는 것은 모두 있던 경로다.
- 관리 화면 e2e에 worker를 끈 채 화면에서 시작해 켠 뒤 끝난 것을 보는 흐름을 더했다. 테스트는 다른 프로세스라 준비(`e2e/stack.ts`)가 worker를 끄고 켜는 루프백 HTTP를 연다.
- 페이지 시험 `EvalsPage.start.test.tsx`, 스토리 8개와 그 사진, 평가 첫 화면의 사진(머리에 단추가 늘었다), 변이 표 `start_dialog_mutations.toml`.

## 디자인 시스템 확인

`/sync-design-system 확인`: `clean`, 결정은 `continue`. 아티팩트가 지금 계정의 조직 밖이라 `read_file`이 거절했고 `read_shared_artifact`로 읽었다. 받은 파일 19개는 이 세션의 기록에서 뽑아 저장해 서버가 알려 준 크기와 맞댔다.

## 셀프 리뷰

기준 `19023059`, 커밋 0개, 파일은 고친 것과 새것(사진 제외). 표준 축(sonnet·high)과 명세 축을 나란히 돌렸다. 둘 다 Critical·Major는 없었다.

- 명세 축 Minor: (1) 320 폭 사진에는 worker 알림이 잘린다(주석이 거짓). (2) 판을 고르지 않은 채라 창이 열린 동안 새 판이 저장되면 판이 말없이 바뀌고, 그사이 에이전트나 모델이 꺼지면 4단계 단추가 까닭 없이 꺼진다. (3) 읽기에 실패하면 고르는 칸까지 사라진다. (4) 시작 요청 중에도 '수정'이 눌려 창을 닫을 수 있다. (5) 두 연결의 같은 이름 도구가 확인에 "search, search"가 된다. (6) Nit: 고른 에이전트가 목록에서 사라지면 `<select>`가 다른 값을 보일 수 있다(추정).
- 명세 축 사실 주장: (7) 가짜 값 파일 머리의 "시험과 스토리"는 거짓이다. (8) 변이 표 머리의 "묶음 > 이름"은 두 표지에 맞지 않는다. (9) 'Esc'로 닫는 길을 시험이 밟지 않고, 시험 머리의 "HTTP 만 MSW"와 달리 권한 함수도 바꾼다.
- 표준 축 Minor: `destinationOf`의 불리언 칸 `external`, 창의 다시 읽기 실패 시험 없음, 시험 제목 조각인 변이 표지, 위의 (7)(1), Enter 두 번에 대한 주석을 밟는 시험 없음. Nit: `channel.ts` 머리, `SelectField`의 "`TextField`와 같은 상태의 색"(라벨은 다르다), `toolKey` 중복.

### 고친 것과 남긴 것

- 고친 것. 먼저 시험 5개(판 고정, 확인 단계의 단추, 목록에서 사라진 에이전트, 같은 이름 도구, 보내는 중의 '수정')를 더해 `EvalsPage.start.test.tsx`에서 5개 실패를 본 뒤 고쳤다.
  - 명세 (2): 처음 읽은 판을 `EvalsPage`가 잡아 둔다. 확인 단계의 '평가 시작'은 그사이 꺼진 것이 있어도 살아 있고 서버의 글을 보인다.
  - 명세 (4)(5)(6): 보내는 동안 '수정'을 죽인다. 같은 이름의 도구가 둘이면 `이름(연결)`로 적는다. 고른 에이전트가 사라지면 빈 자리를 보인다.
  - 명세 (1)과 표준: `WorkerAbsent` 스토리 주석을 320 폭에서 참이게 고쳤다. 명세 (7)(8)(9)와 표준: 가짜 값 파일 머리, 변이 표의 표지(그 시험의 FAIL 줄 머리로 바꿨다)와 머리, 시험 머리, `channel.ts` 머리, `SelectField` 주석.
  - 표준: `destinationOf`의 불리언 칸을 `"external" | "server"`와 표로 바꿨다. 다시 읽다 실패하는 사례, Enter 두 번, Esc의 시험을 더했다(이 셋은 구현이 먼저라 빨강을 보지 않았다). `ToolNames`의 key는 `toolKey`를 쓴다. "Enter를 두 번" 주석은 key가 하는 일로 고쳐 적었다.
  - 변이 표에 새 네 곳을 더해 12개를 돌렸고 모두 빨강이었다.
- 남긴 것. 명세 (3)(읽기에 실패하면 고르는 칸까지 사라진다)은 `.claude/rules/web-admin.md`의 "실패만 보인다"를 따른 것이라 그대로 두었다. 창을 닫고 다시 열면 다시 읽는다. 스토리와 시험의 매니페스트 모양이 되풀이되는 것(표준)은 다른 스토리들이 자기 값을 두는 모양과 같아 두었다.
- 다시 돌린 것: `typecheck`, `lint`, `format`, 평가 화면의 스토리, 평가 e2e(2개 통과), 평가 화면의 사진 비교가 모두 0으로 끝났다. 페이지 시험은 89개 통과(고친 직후).

## 검사

- `pnpm -C web visual:admin`(전체 한 번, 고치기 전): 새 스토리의 정답 없음과 평가 첫 화면의 머리 단추 때문에 27개 실패, 263개 통과. 평가 두 묶음만 `visual:admin:update`로 다시 만들고 사진을 골라 열어 봤다. 고친 뒤 그 두 묶음만 다시 비교했다.
- 첫 커밋 `d445db45` 의 pre-commit 은 돈 검사가 모두 통과했다(커밋 기록의 `pytest`, `web-verify`, `pyright` 등이 Passed. ruff 둘은 `.py` 가 없어 Skipped).

## 인계 (`커밋 뒤`, 2026-12-31)

세션 컨텍스트가 인계 문턱을 넘어 남은 일을 새 클라우드 세션에 넘긴다. 이 세션의 제목은 `feature/19-start-evaluation-dialog` 였다. **병합은 사용자에게 먼저 묻는다.**

- 이 세션에서 사용자가 직접 친 말은 없고, 답을 기다리는 질문도 없다. 사용자의 PC에 붙어 있지 않았고, 새 세션이 이어 쓸 스크래치패드 파일은 없다.
- 남은 일(차례대로):
  1. 관리 화면 e2e 전체(`pnpm -C web/apps/admin exec playwright test`). 평가 둘(`evals`)만 돌렸는데 준비(`e2e/stack.ts`)를 고쳤다. 테스트 데이터베이스 컨테이너가 있어야 한다.
  2. 티켓 19의 체크박스를 채우고 `Status: done` 으로 바꾼 뒤 `tools/plan_table.py` 를 돌려 커밋한다(기능의 마지막 티켓이 아니다).
  3. `origin/dev` 를 합친다(#871, #872 가 더 들어왔다). 열린 PR #878 이 `.scratch/answer-eval/probes/README.md` 를 함께 고쳐 글자 충돌이 날 수 있다(`tools/sibling_overlap.py` 의 출력).
  4. PR 직전 리뷰, dev 로 PR, 봇 회차, 병합은 사용자에게 묻는다.
- PR 본문에 적을 것: 바뀐 사진(시작 창의 새 정답과 평가 첫 화면의 머리 단추), e2e 준비가 worker 를 끄고 켜는 길, 셀프 리뷰에서 남긴 것.
- 일이 끝나거나 막히면 `session_01HXNnb4JxVWNTa2QYcPeaBz` 에 짧은 메시지 하나를 보낸다.

## 인계를 이은 세션 (2026-12-31 05:41 UTC 부터)

클라우드 새 세션이고 `session_01HXNnb63FFFKyCS4oKPRQPT` 다. 세션을 연 첫 메시지는 앞 세션이 만든 next-session 지시문이고 사용자가 직접 친 말은 없다.

> 다음 작업: .scratch/answer-eval/issues/19-start-evaluation-dialog.md. 평가를 네 단계로 골라 시작하는 창의 남은 일(관리 화면 e2e 전체, 티켓 닫기, PR, 병합)
> 읽을 것: docs/journal/2026-12-31-0515-start-evaluation-dialog.md의 "인계" 절
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

- 남은 일 1과 3의 차례를 바꿔 `origin/dev`(`ec7b0470`)를 먼저 합치고(`748653f5`, 충돌 없음) 합친 코드에서 관리 화면 e2e 전체를 돌렸다. 23개 통과, 종료 코드 0(`pnpm -C web/apps/admin exec playwright test --trace off` 의 출력을 봤다).
- PR 직전 리뷰: CodeRabbit CLI 가 이 컨테이너에 없어 내장 `/security-review` 와 `bug-perf-review` 를 나란히 돌렸다.
- `/security-review` 보고(기준 `origin/dev...HEAD`): HIGH 와 MEDIUM 발견 없음(서브에이전트가 코드를 읽은 결과이고 공격을 돌려 보지는 않았다). 본 것은 e2e 준비의 worker 제어 서버(`127.0.0.1` 의 임시 포트, 인증 없음, 시험 전용이고 정리 때 닫힌다. 요청의 값이 명령이나 경로에 들어가지 않는다), 화면의 XSS 와 코드 실행(`dangerouslySetInnerHTML`, `eval` 없음), 미리 승인 권한(서버의 `POST /evaluations` 가 다시 확인한다), 고른 도구의 섞임, 확인 단계의 호스트 표기, 새 API 호출의 경로 값이다. 지적이 없어 거르는 서브태스크는 돌리지 않았다.
- `bug-perf-review` 보고(기준 `ec7b0470...HEAD`, 서브에이전트가 코드를 읽은 것이고 시험은 돌리지 않았다): 유효 3, 보류 1, 오탐 3.
  - [Major] 고침. 창을 닫았다 다시 열면 지난번에 읽은 옛 판이 처음 읽은 판으로 잡힌다. 창을 열 때마다 읽기 번호를 올려 최신 판을 그 번호의 열쇠로 새로 읽는다. 시험 "닫았다 다시 열면 그사이 저장된 새 판으로 시작한다"가 고치기 전에 실패하는 것을 봤다.
  - [Minor] 고침. 브라우저가 읽지 못하는 `base_url` 이면 확인 화면이 `Invalid URL` 로 죽는다. 적은 그대로 보인다. 시험을 먼저 써서 실패를 봤다.
  - [보류 판정, 고침] 새 e2e 는 기본 제한 30초 안에 worker 를 껐다 켜야 해 `test.slow()` 를 걸었다.
  - [Minor] 남김. 세트를 고를 때마다 같은 판을 두 번 받는다(`?version` 없이 한 번, 판을 잡은 뒤 한 번). 없애려면 첫 답을 다른 캐시 열쇠에 미리 넣거나 열쇠를 조건부로 바꿔야 해, 판을 잡는 흐름이 복잡해진다.
  - 오탐 3: 렌더 중 `setTarget` 두 번이 에이전트를 덮는 것, 다시 읽기 실패가 시작 실패로 보이는 것, e2e 준비의 worker 재기동.
- 디자인 시스템 확인(`/sync-design-system 확인`): `clean`, 결정은 `continue`(스크립트의 출력). 아티팩트가 계정의 조직 밖이라 `read_file` 이 거절했고 `read_shared_artifact` 로 읽어, 세션 기록에서 뽑아 저장했다.
- 위 고침의 셀프 리뷰(`/code-review`, 고정점 `748653f5`, 커밋 전 작업 트리). 두 축 모두 Critical 은 없었다. 처음 고침은 창마다 새 SWR 캐시를 두는 모양이었다.
  - 명세 축과 표준 축이 함께: 창을 연 채 세트를 A, B, A 로 바꾸면 처음 읽은 옛 판이 다시 잡힌다(코드를 읽은 지적). 고침. 시험 "창을 연 채 세트를 바꿨다 돌아오면 그사이 저장된 새 판으로 시작한다"가 판 3 으로 실패하는 것을 본 뒤, 새 캐시를 걷고 세트를 고를 때도 읽기 번호를 올리게 했다.
  - 명세 축(작음): 읽지 못하는 주소는 호스트가 아니라 주소 전체를 적는다. 남김. 호스트를 가를 수 없는 주소이고, 서버가 `@` 를 막는다(서브에이전트가 코드를 읽은 것).
  - 표준 축(Nit): `destinationOf` 의 `host` 가 그때는 주소 전체를 담는다. 남김. 바로 위 주석이 적는다.
  - 두 축이 도는 동안에는 `pnpm -C web visual:admin` 도 돌렸다(결과는 아래 검사 절).

### 검사 (2026-12-31, 이은 세션)

- `pnpm -C web visual:admin`: 290개 통과(명령 출력). 읽기 번호 고침 앞의 코드로 돌렸고, 그 뒤에 바뀐 `EvalsPage.tsx` 와 훅은 스토리가 그리지 않는다(코드를 읽은 것).
- 마지막 고침 뒤: 평가 화면 시험 108개, 평가 e2e 2개, `pnpm -C web lint`·`format`·`typecheck`, 변이 표 원문 확인(12개)이 통과했다(명령 출력). 관리 화면 e2e 전체 23개는 이 고침들 앞의 실행이다.
- PR #885(base `dev`)를 열었다. `origin/dev`(`33fb64d0`)를 합친 코드에서 `tools/run_checks.py` 와 ruff, 관리 화면 e2e 23개가 통과했다(명령 출력).

## 인계 (`PR 연 뒤`, 2026-12-31)

세션 컨텍스트가 인계 문턱을 넘어 봇 회차와 병합을 새 클라우드 세션에 넘긴다. 이 세션의 제목은 `feature/19-start-evaluation-dialog` 였다. **병합은 사용자에게 먼저 묻는다.**

- 이 세션에서 사용자가 직접 친 말은 없고, 답을 기다리는 질문도 없다. 사용자의 PC에 붙어 있지 않았다. 새 세션이 이어 쓸 스크래치패드 파일은 없다.
- 새 세션이 알아야 할 것: 첫 `@coderabbitai review` 코멘트는 아직 남기지 않았다. 코드를 담은 커밋의 pre-commit 은 20분 안팎이라 백그라운드 명령의 `timeout` 을 7200000 으로 준다(600000 으로 띄운 커밋이 중간에 끊겼다). 열린 PR #881 이 평가 화면의 같은 파일들을 고친다(`tools/sibling_overlap.py` 의 출력).

## 봇 회차를 이은 세션 (2026-12-31 07:26 UTC 부터)

클라우드 새 세션이고 `session_01HXNnb677AxxejMALLXmvat` 다. 세션을 연 첫 메시지는 앞 세션이 만든 next-session 지시문이고, 앱은 "사용자 입력이 아니다"라고 표시했다. 여기까지 사용자가 직접 친 말은 없다.

> 다음 작업: .scratch/answer-eval/issues/19-start-evaluation-dialog.md. 평가 시작 창 PR #885의 봇 리뷰 반영과 병합
> 다음 단계: PR 반영·병합
> 읽을 것: docs/journal/2026-12-31-0515-start-evaluation-dialog.md의 "인계 (`PR 연 뒤`, 2026-12-31)" 절
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

### 봇 회차 (헤드 `e9600bc8`)

- CI 검사는 모두 통과했다(`tools/wait_ci.py` 의 출력). CodeRabbit 은 `Review rate limited` 였다.
- claude-review 첫 회차(`37b4b057`): Minor 둘. 창 파일이 621줄이고 바뀌는 이유가 여럿이라는 것은 고쳤다. `SetAndAgent` 를 `StartSetAndAgent.tsx` 로, `ModelStep` 을 `StartModelStep.tsx` 로 옮겼다. 같은 판을 두 번 받는다는 것은 새 지적이 아니라고 봇이 적었다.
- claude-review 둘째 회차(`e9600bc8`): 같은 Minor 와, PR 본문의 체크박스 둘이 비었다는 Nit. 코드가 아닌 사실 표시라 본문에서 표시했다.
- 셀프 리뷰(`/code-review`, 고정점 `e9600bc8`, 커밋 전 작업 트리, 고친 파일 2와 미추적 2): 표준 축과 명세 축 모두 Critical·Major·Minor 가 없었다.
  - 고친 것: `StartModelStep.tsx` 머리 주석에 티켓과 그림(`start-steps`)을 더했다.
  - 남긴 것: 이름 `StartSetAndAgent` 는 단계 이름 "세트와 에이전트"를 따라 그대로 둔다(Nit). 에이전트와 모델 선택지의 `(꺼짐)` 모양이 닮은 것은 옮기기 전부터 있었다(Nit).
- 옮긴 뒤 `pnpm -C web typecheck`·`lint`·`format`, 평가 화면 시험과 창 스토리 108개, 변이 표 원문 확인(12개)이 통과했다(명령 출력). `pytest` 를 비롯한 나머지는 이 커밋의 pre-commit 이 돈다.
- 위 커밋의 첫 시도는 `web-verify` 에서 9개가 실패했다(대부분 60초 시간 초과, `pytest` 를 함께 돌리던 때). 실패한 시험 파일 8개만 따로 돌리자 290개가 모두 통과해, 코드를 고치지 않고 다시 커밋했다. 대기열 306이 받아들여 닫은 종류라 일지에만 적는다.

### 병합 승인과 `dev` 의 충돌

봇 회차를 마치고 병합을 묻자 사용자가 답했다.

> 사용자: 응

병합을 시도하기 직전에 PR #881(answer-eval 17)이 `dev` 에 들어가 GitHub 가 405 로 거절했다. `origin/dev` 를 합치며 10개 파일의 충돌을 풀었다.

- 두 티켓의 기능을 모두 살렸다. `SelectField` 의 쓸 수 없음 색은 `TextField` 와 같은 `bg-bg-disabled`·`text-text-disabled` 를 남겼다. #881 쪽의 `bg-disabled`·`text-disabled` 는 디자인 토큰에 없어 아무것도 칠하지 않는다.
- git 이 충돌로 잡지 않은 중복 둘은 타입체크가 잡았다. `readEvaluationSet` 은 17의 `api/evaluations/sets.ts` 것을 쓰고, 두 번 선언된 `disabled?` 는 하나를 지웠다.
- 평가 세트 탭의 사진 4장을 다시 찍었다. 그 전의 사진 비교 전체에서 다른 것은 그 두 시험(사진 4장)뿐이었고 298개가 같았다.
- 셀프 리뷰(충돌을 푼 것, 표준 축과 명세 축)가 함께 Major 하나를 냈다. 병합이 만든 것이 아니라 이 티켓의 것이다. 시작 창의 읽기 번호가 화면마다 0부터 서는데 SWR 캐시는 남아, 다른 화면에 다녀와 창을 열면 옛 판이 잡힌다. 17의 올리기 화면과 세트 링크로 밟기 쉬워졌다. 시험 "다른 화면에 다녀와 창을 다시 열면 그사이 저장된 새 판으로 시작한다"가 판 3 으로 실패하는 것을 본 뒤, 번호를 화면 밖에서 세게 고쳤다.
- 남긴 것(Minor): 평가 세트를 읽는 훅이 둘(`useEvaluationSet`, `useEvaluationSetVersion`)이고 열쇠 모양이 다르다. 시험용 값 파일 둘에 같은 이름의 `setVersion` 이 있다.
- 확인: `pnpm -C web typecheck`·`lint`·`format`, 평가 화면의 시험과 스토리 170개, 관리 화면 e2e 의 평가 시험 3개가 통과했다(명령 출력).
- 이어 #887 이 `dev` 에 들어가 `sync-skill-lacks-cloud-artifact-tools` 의 승인 줄이 다시 충돌했다. 그 항목과 `skills-call-gh-pr-blocked-in-cloud` 는 여러 세션이 같은 줄을 고치고 이미 5회차를 넘어, 이 브랜치의 회차 덧붙임을 걷고 `dev` 의 것으로 두었다. 아래 회고의 두 줄은 회차 수 없이 남긴다.

## 회고

후보 8. 승인 4(모두 회차만 센다), 기각 4, 넘김 0. 이 세션에서 반영한 것은 없다.

- 승인(회차): 앞 세션의 커밋이 백그라운드 `timeout` 600000 에 끊겼다(인계 절). `commit-cut-by-shorter-background-timeout` 4회차.
- 승인(회차): 클라우드 세션에서 스킬의 `gh pr` 명령을 `gh api` 로 새로 지었다. `skills-call-gh-pr-blocked-in-cloud`.
- 승인(회차): 디자인 확인에서 `read_file` 이 아티팩트를 거절했다. `sync-skill-lacks-cloud-artifact-tools`.
- 기각: 창 파일이 컸던 것(claude-review 의 Minor). 리뷰 관점 셋째를 든 리뷰가 제 몫을 했고, 판단이라 검사로 옮기지 않는다.
- 기각: 다시 연 창이 옛 판을 고르던 것(PR 직전 리뷰의 Major). 리뷰가 제 몫을 했고 시험이 더해졌다.
- 기각: 이 세션의 `cd`, 긴 heredoc, 파이프, `$?` 는 있는 훅이 막거나 알렸고, 옮긴 뒤 남은 import 는 린트가 잡았다.
- 승인(회차): #881 의 토큰에 없는 클래스가 검사를 지나 `dev` 에 들어갔다. 새 항목 `class-without-token-in-unrendered-state` 1회차.
- 기각: 다녀온 화면의 옛 판(이번 셀프 리뷰의 Major). 리뷰가 제 몫을 했고 시험이 더해졌다.

## 다음

PR #885 는 검사와 봇 회차를 본 뒤 사용자에게 병합을 묻는다. 병합 뒤의 작업은 next-session 결정표로 고른다. 17은 병합됐다(#881). 20은 이 티켓과 나란히 연 몫이고, 18은 17이 병합돼 막힌 것이 없는지 그때 다시 본다. 21, 22, 23은 20을, 25는 그 밖의 티켓과 출시를 기다린다(각 티켓의 `Blocked by` 줄). 중재 세션의 안내(PC 세션이 하는 둘은 열지 않는다)는 첫 지시문 그대로 다음 지시문에 옮긴다.
