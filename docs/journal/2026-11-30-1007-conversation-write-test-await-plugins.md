# 2026-11-30 꺼진 플러그인 알림 시험이 목록 도착을 기다리게 한다 (harness conversation-write-test-await-plugins)

브랜치 `chore/conversation-write-test-await-plugins`, 티켓 `.scratch/harness/issues/conversation-write-test-await-plugins.md`(쓸 때 `in-progress`, 커밋에서 `done`으로 바꾼다). 이 세션의 제목은 인계 전 `feature/04-standalone-compose-adds-widget-admin`이었다. 앞의 일(티켓 04 병합, 출시 PR 664, 되돌려 합치기 PR 665, 판 v0.1.0-rc.5)은 `2026-11-26-1557-standalone-compose-adds-widget-admin.md`가 원천이다.

## 사용자 프롬프트

> 사용자: 파 봐

> 사용자: 만들어

(앞의 "다시 돌려"는 출시 PR 664의 푸시 CI에서 실패한 잡만 다시 돌린 것이고, 그 잡이 흔들린 관리 화면 시험이었다. "파 봐"는 그 흔들림의 원인을 찾으라는 말, "만들어"는 그 원인을 고치는 PR을 만들라는 말이다.)

## 원인

대화 화면은 실행 기록(`/traces`)과 플러그인 목록(`/plugins`)을 따로 읽는다. 승인 묻기 영역은 기록만 오면 서고, "꺼진 플러그인이 있어 재개할 수 없다" 알림은 목록이 와야 뜬다(`ApprovalAsk`의 `disabledFor(agent, undefined)`는 빈 결과). `ConversationPage.write.test.tsx`의 `openAsk()`는 영역만 기다린 뒤 `getByText`로 알림을 곧바로 찾아서, 목록이 늦으면 알림이 없는 순간을 본다. `/plugins` 응답에 150ms 지연을 임시로 넣으면 "꺼진 플러그인" 묶음의 두 시험이 항상 실패해 원인을 확정했다. 제품 코드는 맞다.

## 한 것

- 두 시험("에이전트가 꺼졌으면…", "에이전트가 쓰는 MCP 가 꺼졌으면…")이 알림을 `await screen.findByText(...)`로 기다린 뒤 버튼이 막혔는지 본다.
- "켜진 것만 있으면 알림이 없고 버튼이 열려 있다" 시험은 목록이 도착하기 전에도 통과해 아무것도 확인하지 못했다. 처음에는 `servePlugins`의 `reads`(요청 기록)로 요청이 간 것을 기다린 뒤 100ms를 줬는데, 셀프 리뷰 두 축이 둘 다 Major로 짚었다. `reads`는 응답 전에 찍혀 지연이 100ms를 넘으면 도착 전의 빈 화면에서 그대로 통과한다. 그래서 `pluginsAnswered`(MSW `response:mocked` 이벤트로 `/plugins` 응답이 나간 것을 기다리는 도우미)로 바꾸고, 응답이 나간 뒤 이 파일이 이미 쓰는 100ms 기다림으로 화면이 받아들일 시간을 준다.
- 확인(손으로 봤다, 프로브는 커밋하지 않았다): 임시 복사본(`ConversationPage.write.tmp.test.tsx`)의 `GET /plugins` 핸들러에 `await delay(150)`을 넣고 `pnpm -C web exec vitest run --project pages <복사본> -t "꺼진 플러그인"`을 쳐 고치기 전에는 두 시험이 항상 실패했고 고친 뒤 네 시험이 통과했다. 지연을 400ms로 늘려도 네 시험이 통과했다. 같은 복사본에서 셋째 시험의 행을 꺼진 플러그인으로 바꾸면 400ms 지연에서도 "알림이 없다" 단언이 실패했다(`reads`를 쓰던 첫 판은 100ms를 넘는 지연에서 이 변이를 놓친다). 복사본은 지웠고 작업 트리에는 시험 파일 하나와 티켓과 일지만 남았다. 지연 없는 실제 파일은 52개 시험이 모두 통과했다.
- `sync-design-system 확인`을 돌렸다(화면 코드 편집 계기). 웹 편집 없음(`clean`), 결정 `continue`.

## 셀프 리뷰 (`/code-review origin/dev`)

범위: base `9a80339e7`, 파일 하나(+미추적 둘: 티켓, 일지), 커밋 0.

- **고친 것(Major, 두 축 모두):** 셋째 시험이 `reads` 길이 1과 고정 100ms만 기다려, 응답이 100ms보다 늦으면 도착 전의 빈 화면에서 통과한다(표준 축은 주장 검증에서, 명세 축은 수용 기준 2 미달로 같은 곳을 짚었다). `pluginsAnswered`로 바꿔 고쳤다. 같은 지적의 `toHaveLength(1)` 취약성(Minor)도 `reads`를 걷어 함께 없어졌다.
- **고친 것(Minor):** 티켓에 근거를 "손으로 봤다"로 적고 쓴 명령을 더했다(`docs/agents/issue-tracker.md`의 근거 규약).
- **남긴 것(Minor):** 시험 파일에 `await new Promise((resolve) => setTimeout(resolve, 100))`가 여러 번 있고 이번 변경이 하나를 더했다(Duplicated Code, 맨 숫자). 이 파일의 이미 있는 관례이고 이 PR의 범위가 흔들림 하나를 고치는 것이라 도우미로 묶는 일은 하지 않았다.
- **다시 돌린 명령:** `pnpm -C web exec vitest run --project pages apps/admin/components/pages/ConversationPage.write.test.tsx` 52개 통과. 전체 검증은 커밋의 pre-commit으로 갈음한다.

### 고친 뒤 다시 본 리뷰 (이 세션)

앞 세션이 `pluginsAnswered`로 고친 코드를 이 세션이 서브에이전트 둘(표준 축, 명세 축)로 한 번 더 봤다. Critical·Major 없음. 표준 축은 맨 숫자 100ms 되풀이(Minor, 위에서 이미 남김)와 `pluginsAnswered`의 리스너가 `/plugins` 응답이 안 나가면 남는 점(Nit, 그 경우 시험이 시간 초과로 실패하므로 거짓 통과가 아니다)을 냈다. 명세 축은 수용 기준 넷이 충족됐다고 보았고, 100ms가 CI 부하에서 모자라면 거짓 실패가 아니라 거짓 통과 쪽이라고 짚었다. 지연 변이(150·400ms) 결과는 두 서브에이전트가 재현하지 못했고 티켓과 일지의 손으로 본 값 그대로다. 52개 통과는 명세 축이 `pnpm -C web exec vitest run --project pages apps/admin/components/pages/ConversationPage.write.test.tsx`를 쳐서 낸 보고이고 이 세션이 직접 치지 않았다. 위 판정은 모두 서브에이전트가 코드를 읽고 낸 것이다.

### PR 직전 리뷰 (`coderabbit-review` 서브에이전트)

CodeRabbit CLI(0.7.5)가 `coderabbit review --agent --include-untracked --base origin/dev`로 끝까지 돌아 `review_completed`, `findings: 0`을 냈다(서브에이전트의 보고이고 이 세션이 직접 치지 않았다). `auth status`는 `Seat: not assigned`, `Plan: Free`였는데도 돌았다(대기열 578과 같다). 트리아지는 유효 0, 오탐 0, 보류 0이다. 서브에이전트가 따로 읽고 낸 참고 둘은 앞의 셀프 리뷰가 이미 남긴 Nit(`pluginsAnswered`의 리스너가 `/plugins` 응답이 안 나가는 시험에서 남는 점, 시간 기반 기다림)과 같아 고치지 않는다.

## 회고

후보 둘, 둘 다 승인(회차로 세는 것)이고 넘김과 기각은 없다. 이 세션에서 반영한 것은 없다.

1. **승인: 알림을 `getByText`로 곧바로 찾아 느린 서버 응답에서 가끔 실패한 시험**(대기열 `test-helper-getby-after-heading-race`의 2회차). 사건: 출시 PR 664의 `web`·`verify`가 한 번 빨갰다(위 `## 원인`, `/plugins` 응답에 150ms 지연을 넣어 손으로 재현했다). 사건의 모양이 1회차(`AccountsPage.test.tsx`의 `open()`이 제목 뒤 표를 `getByRole`로 바로 찾음)와 같다. 영역이 먼저 서고 그 안의 요소는 서버 응답으로 뜬다. 이 항목의 처방은 `CODING_STANDARDS.md`(다섯 번째 반복에서 더한다)이므로 회차만 더한다.
2. **승인: 인계 열기 스크립트가 보내기 확인에서 멈췄는데 세션은 약 2분 뒤 생겼다**(대기열 `open-session-page-timeout-late-screen`의 2회차). 사건: `open-session` 스크립트가 "제출된 뒤 비워진 입력창을 찾지 못했다"로 멈춰 사람에게 `인계 못함`을 보였고, 그 세션은 01:10:21Z에 이미 만들어져 두 세션이 같은 워크트리에서 겹쳐 일했다(위 `## 인계`의 정정). 이 항목의 처방(멈출 때 "새 세션 화면이 뒤늦게 뜰 수 있다"는 한 줄)은 5회차에 반영한다. 1회차는 `page=`가 안 나온 멈춤이고 이번은 `page=` 뒤의 보내기 확인에서 멈춘 것이라 멈춘 자리는 다르나, 멈춘 뒤 세션이 뒤늦게 생기는 같은 결과다.

**일지에만 적는 것(회차를 더하지 않는다).** 둘째 커밋(이 회고)의 pre-commit에서 `pytest`가 `tests/tools/test_rerun_runner.py`의 시험 둘(`test_동시에_둘까지_돌고_셋째는_자리가_빌_때_연다`, `test_같은_갈래가_두_번_든_파일럿의_두_회차가_함께_돌아도_번호가_다르다`)에서 `assert 1 == 2`로 빨갰다(`pytest` 한 줄에 22분, 출력 `commit-out2.txt`의 `2 failed, 8932 passed`를 읽었다). 둘 다 `hang=1.5`·`hang=1.0`초짜리 가짜 실행이 겹쳐 도는지를 보는 시간 시험이고, 이 브랜치의 변경(시험 한 파일과 마크다운)은 그 코드에 닿지 않는다. 그 둘만 따로 `uv run pytest tests/tools/test_rerun_runner.py -k "동시에_둘까지 or 두_회차가_함께"`로 쳐 종료 0으로 지났다(손으로 쳤다). 다른 세션이 함께 돌아 부하가 큰 때였다(추정이고 재지 않았다). 대기열 0306(부하에서 시간 시험이 빨개지면 그 커밋을 다시 치는 값을 받아들이고 사례를 더 고치지 않는다, 2026-10-20에 닫음)의 같은 종류라 회차를 더하지 않고 여기에만 적고, 같은 커밋을 다시 쳤다.

**만료.** `uv run python tools/queue_open_rows.py --ref origin/dev`가 낸 "만료할 항목" 여덟(`0568`, `adr-section-citation-check`, `design-line-leaves-interview-questions`, `probe-delete-arg-guard-again`, `probe-pid-kill-guard-again`, `sibling-same-feature-folder-edit`, `spec-body-count-claim-again`, `ui-design-confirm-omits-artifact-only`)를 `만료 2026-11-30 (ADR 0036)`로 닫았다. 이 워크트리는 `origin/dev`(`9a80339e7`)와 같은 커밋에서 땄고 대기열을 건드린 다른 커밋이 없어, 다른 PR이 그 항목에 회차를 더한 경우는 따로 가르지 않았다. 닫은 뒤 `--ref` 없이 다시 치니 "만료할 항목"이 없고 열린 항목이 97개에서 89개로 줄었다. 날짜를 찾지 못한 항목은 없었다.

## 다음

PR을 열고 병합까지 이 세션이 한다(`merge.md`).

## 인계

인계: 셀프 리뷰 직전. 지시문은 스크래치패드의 handoff-prompt.txt로 냈다. 제목은 `chore/conversation-write-test-await-plugins (인계함)`으로 바꿨다. 워크트리 잠금은 이미 풀려 있었다(`is not locked`). open-session을 부른다 2026-11-30T01:08:03Z

(정정) 위 "인계 못함"은 틀린 판정이었다. open-session의 스크립트가 모델을 고른 뒤 "10초 안에 제출된 뒤 비워진 입력창을 찾지 못했다"로 멈췄고 `sent=`가 나오지 않았으며 8초 뒤 목록에도 새 세션이 없었다. 그런데 새 세션 `chore/conversation-write-test-await-plugins`(local_7666c376)가 01:10:21Z에 만들어졌다(스크립트의 `fired=` 10:08:24 KST 이후 약 2분). 스크립트는 보내기에 성공하고도 입력창이 비워지는 것을 읽지 못해 멈춘 것이다. 그래서 이 세션은 제목을 되돌린 뒤 셀프 리뷰와 시험 고침을 이었고, 그 사이 새 세션도 같은 워크트리에서 일을 시작했다. 두 세션이 같은 파일을 만졌을 수 있다. 셀프 리뷰, 시험 보강, 티켓 `done`, 이 일지의 `## 셀프 리뷰`는 이 세션이 마쳤다. 새 세션은 이 일지와 `git diff`로 상태를 읽고 PR 열기부터 이어 간다. 경로 docs/journal/2026-11-30-1007-conversation-write-test-await-plugins.md

## 회고 후보 (앞 세션이 낸 것. 판정은 위 `## 회고`)

- `.scratch/retro-queue/open-session-page-timeout-late-screen.md`(열림 1회차)와 같은 꼴이다. 스크립트가 보내기 확인에서 멈춰 사람에게 "인계 못함"을 보였는데 세션은 약 2분 뒤 생겼다. 이번은 `page=`가 나온 뒤 "제출된 뒤 비워진 입력창"을 10초 안에 읽지 못한 쪽이다. 결과로 두 세션이 같은 워크트리에서 겹쳐 일했다. 2회차로 이을 후보다.
- `.scratch/retro-queue/test-helper-getby-after-heading-race.md`(열림 1회차)와 같은 종류다. 영역이 먼저 서고 서버 응답으로 뜨는 알림을 `getByText`로 곧바로 찾아 가끔 실패했고, 이 PR이 고친 사건이다. 2회차로 이을 후보다.
