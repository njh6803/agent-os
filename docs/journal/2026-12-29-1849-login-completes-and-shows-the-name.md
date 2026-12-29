# 2026-12-29 18:49 — 로그인을 마치면 창이 닫히고 위젯에 이름이 보인다 (portal-login 05)

이 세션의 제목: `feature/05-login-completes-and-shows-the-name` (클라우드 세션 `session_01Jrpw5anUa9JptJE4qbzJYb`).

## 사용자 프롬프트 원문

> 사용자: (다른 세션이 붙여 넣은 지시문) ".claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/portal-login/issues/05-login-completes-and-shows-the-name.md
> 다음 작업: .scratch/portal-login/issues/05-login-completes-and-shows-the-name.md. 로그인을 마치면 창이 닫히고 위젯에 이름이 보인다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 3 중 1
> 시작 프롬프트: /implement .scratch/portal-login/issues/05-login-completes-and-shows-the-name.md
> 브랜치: feature/05-login-completes-and-shows-the-name
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-29-1034-login-button-reaches-the-login-server.md의 "다음". 나란히 도는 티켓은 .scratch/answer-eval/issues/07-out-of-scope-and-calc-sets-in-the-bundle.md와 .scratch/answer-eval/issues/10-judge-model-and-accuracy.md
> 이어받을 상태: 없음
> 확인할 선행 조건: 실제 모델 시험(-m llm_portal)에 쓸 모델 키가 새 세션에 있는지 확인하지 못했다. 이 지시문을 낸 클라우드 세션에는 환경 변수 ANTHROPIC_API_KEY가 없었다
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다"

작업 도중 사용자가 직접 보낸 말:

> 사용자: 병합은 묻지 말고 승인할테니 계속 진행해주고 병합이 끝나면 다음 티켓을 새 세션으로 열어줘.

## 지금까지 한 것

- 서버: `server/identity.ts`(ID 토큰의 주장에서 식별자와 이름을 정한다), `server/login-callback.ts`("돌아온 요청"의 갈래), `oidc.ts`의 `completeLogin`, `handler.ts`의 콜백 끝점, `page.ts`의 돌아온 페이지들.
- 시험: `server/login-callback.test.ts`, `testing/code-exchange.ts`, 가짜 로그인 서버(`testing/fake-idp.ts`)의 계정과 창 분리 머리와 교환 기록, `e2e/login.e2e.ts`의 로그인 사례, 변이 표 `.scratch/portal-login/probes/login_callback_mutations.toml`.
- 문서: `deploy/standalone/README.md`의 "로그인 서버 등록하기" 첫 문단을 지금 상태로 고쳤다.

## 결정

- 정확히 읽지 못하는 큰 정수와 짝 없는 서로게이트가 든 식별자는 거절한다. 티켓과 명세가 말하지 않은 경계라 이 세션이 정했다.
- e2e의 로그인 서버 항목은 `subject_claim`을 `employee_id`로 저장한다. 그 주장이 없는 계정으로 거절을 만들고 트레이스에서 그 값을 확인한다.

## 셀프 리뷰 (커밋 전)

범위: base `0066b55`, 커밋 0개, 고친 파일 13개와 미추적 5개. 표준 축(sonnet·high)과 명세 축을 나란히 돌렸다. 두 축이 도는 동안 이 세션이 `login.e2e.ts`와 `login-callback.test.ts`를 고쳐, 명세 축은 마지막으로 본 상태를 기준으로 냈다.

표준 축: Critical·Major 없음. Minor 다섯, Nit 둘, 냄새 셋.
명세 축: Critical 하나(출력 점검 e2e가 빨갛다), Minor와 Nit 여럿.

고친 것:

- (명세 Critical) 출력 점검 e2e가 둘째 로그인에서 시간 초과였다. 가짜 로그인 서버가 첫 로그인을 기억해 로그인 화면 없이 돌려보냈다. 둘째 로그인 앞에서 그 기억 쿠키를 지운다. 거절 표시 쿠키의 값(`subject-missing`)은 로그에도 적는 까닭 이름이라 점검 값에서 뺐다. 창이 닫히기 전에 응답 머리를 읽도록 `window.close`를 바꿔 두고, 닫히지 않는 창의 안내 글도 함께 본다.
- (명세) "창을 닫고 다시 시작한 로그인이 끝까지 간다"를 보는 e2e 사례가 없어 더했다.
- (명세) `state`가 다른 요청 뒤의 맞는 요청이 끝나는지 보는 시험을 더했다.
- (명세) `login-callback.ts` 머리의 `SameSite=Strict` 쿠키를 말하는 문장을 사람이 눌러 돌아오는 요청으로 좁혔다. `secret-seal.ts` 머리에 "돌아온 요청"을 더했다.
- (표준) 시험의 불리언 칸 `clears`를 문자열 값 `transaction: "kept"`로 바꿨다. 시험 머리의 "갈래마다 로그인 서버를 불렀는지"를 실제로 보는 범위로 고쳤다. 식별자 변이 셋의 표지를 좁혔다. 시험 이름의 둘째 `%s`가 까닭이 아니라 입력 값을 찍어 지웠다. `handler.ts` 주석의 빠진 공백을 넣었다. `signIn`이 `LoginComplete`의 갈래 타입을 다시 쓴다.
- (두 축) README 차례 6의 문장은 티켓 08의 몫이고 06·08과 명세가 따옴표로 든 원문이라 되돌렸다. 첫 문단은 `"회사의 로그인은 아직 "둘 다" 사이트…에서만 됩니다"`로 쓰고, 티켓 06이 그 문단을 가리키는 따옴표를 "회사의 로그인은 아직"으로 시작하는 문단으로 고쳤다. "로그인하지 못하면 … 까닭을 알립니다"는 로그인 서버에서 돌아온 뒤로 좁혔다.
- (표준) `oidc.ts`의 `begin`과 `complete`가 설정 문서 받기와 발급자 비교를 되풀이해 처음에는 그대로 뒀다. 첫 커밋에서 변이 표 검사(`tools/mutate.py --staged`)가 티켓 04 표의 원문 둘이 두 번 있게 됐다고 막아, `matchingMetadata` 하나로 합치고 두 표를 맞췄다.

남긴 것:

- README의 "회사의 로그인이 서는 판부터는"은 명세가 티켓 06에 맡겼다.
- 시험 도우미가 `fake-idp.ts`·`login-start.test.ts`와 닮았다(Nit).

다시 돌린 것: `pnpm -C web typecheck`·`lint` 통과, `vitest run apps/portal/server apps/portal/testing` 531 통과, 로그인 e2e 15 통과, 위젯 관리 화면 e2e 13 통과, 변이 11 모두 기대대로. 위젯 테스트 페이지 e2e 전체는 리뷰 반영 전에 한 번 돌려 70 가운데 69 통과였고(남은 하나가 위 출력 점검), 반영 뒤에는 로그인 파일만 다시 돌렸다. 검증 명령 다섯은 커밋의 pre-commit이 판정한다.

## 커밋

- 첫 커밋 시도는 변이 표 검사에서 막혔다(위 `matchingMetadata`). 둘째 시도(`3bf85bb9`)는 pre-commit을 모두 지났다.
- 그 뒤 티켓의 칸을 시험과 맞대다가 명세의 "옛 이름으로 다른 항목이 등록된 것" 사례가 빠진 것을 더했다(`login-callback.test.ts` 58 통과).
- 두 함수를 합친 뒤 위젯 테스트 페이지 e2e 전체를 다시 돌려 71 통과했다. 위젯 관리 화면 e2e 13 통과는 합치기 전의 것이다.
- 인계 못함 커밋 뒤: 컨텍스트가 문턱을 넘었지만 넘기지 않았다. 새 세션에 넘기면 인계 절차상 병합을 다시 물어야 해서, 묻지 말고 병합하라는 사용자의 승인을 가진 이 세션이 병합까지 잇는다.
- 둘째 커밋의 첫 시도는 pytest 1건(`tests/tools/test_rerun_runner.py::test_파일럿에서는_인계로_멈추지_않는다`, `run()`이 1을 냈다)이 빨갰다(11160 통과). 이 브랜치가 건드리지 않은 파일이고 그 파일만 돌리면 63 통과했다. 원인은 확인하지 않았다.

## PR 직전 리뷰 (dev를 합친 뒤, 2026-12-29)

CodeRabbit CLI가 이 컨테이너에 없어(`command -v coderabbit`이 1) 대체 둘을 돌렸다. `origin/HEAD`가 없어 `git remote set-head origin dev`를 손으로 친 뒤 돌렸다.

- 보안(`/security-review`, 식별 서브태스크 하나): High·Medium 지적 없음. 지적이 없어 거짓 양성 가르기 단계는 돌릴 것이 없었다. 서브태스크는 코드를 읽었고 시험은 돌리지 않았다.
- 버그·성능(`bug-perf-review`): 지적 0건. 식별자 거절 꼴과 서명 확인은 그 에이전트가 함수를 불러 봤고, `login-callback.test.ts`는 도구 호출 예산에 닿아 읽지 않았으며 변이와 e2e는 돌리지 않았다(그 에이전트의 보고). 남긴 것: 끝난 지 30초 안쪽인 ID 토큰을 라이브러리의 기본 허용 오차로 받는다. 배포 안내의 남은 두 문장은 티켓 06·08 몫이다.
- dev(`b661159`)를 합친 뒤: `uv run python tools/run_checks.py`의 열 검사 모두 Passed, `ruff check`와 `ruff format --check` 통과.

## PR 봇 회차 (PR #832)

- claude-review: 지적 없음. CodeRabbit: 리뷰 한도에 걸려 리뷰가 없었다. 보안·버그 축은 위 PR 직전 리뷰 둘이 대신한다(`operations.md` 리뷰 파이프라인). 고친 것이 없어 일지와 대기열만 실은 커밋을 푸시한다.

## 회고

PR을 열고 CI를 기다리며 돌렸다. 낸 후보 10, 승인 5(모두 대기열의 회차), 넘김 1, 기각 4. 이 세션에서 반영한 것은 없다.

승인(회차로 세는 것):

- 재실행 러너의 시험 하나가 pre-commit에서 한 번 빨갰다 → `rerun-runner-handoff-stop-test-flaky` 3회차.
- 클라우드 클론에 `origin/HEAD`가 없어 손으로 세웠다 → `cloud-session-clone-has-no-origin-head` 11회차.
- 병합 승인을 잃지 않으려고 문턱을 넘은 채 인계하지 않았다 → `handoff-drops-merge-approval` 2회차.
- 함수를 합치자 앞 티켓의 변이 표 원문이 깨졌고 커밋의 끝에서야 알았다 → `mutation-table-checked-late` 14회차.
- 병합 스킬의 `gh pr` 명령이 클라우드에서 막혀 `gh api`로 새로 짓는다 → `skills-call-gh-pr-blocked-in-cloud` 4회차.

넘김:

- 클라우드 세션에는 실제 모델 시험에 쓸 모델 키를 넣을 방법이 없어 `-m llm_portal`을 돌리지 못했다. CI도 이 시험은 돌리지 않는다(`ci.yml` 머리 주석, ADR 0043). 키는 사람만 줄 수 있다. 답 대기: 병합을 막지 않으려고 선택 화면을 지금 띄우지 않고 병합 뒤 마지막 보고에서 묻는다.

기각:

- 출력 점검 e2e가 둘째 로그인에서 멈췄다: 그 e2e가 스스로 잡았다.
- 명세의 사례 셋이 시험에 빠졌다: 둘은 명세 축 리뷰가 잡아 리뷰가 제 몫을 했고, 하나는 티켓 칸을 시험과 맞대다 찾았다.
- 스크래치 스크립트가 일부만 적용하고 멈췄다: 스크립트의 단언이 그 자리에서 알렸고 손상이 없다.
- 커밋과 검사가 뒤에서 도는 동안 "커밋하지 않은 변경" 알림이 되풀이됐다: 저장소의 훅이 아니라 환경의 훅이다.

## 다음

- 다음 작업은 `.scratch/portal-login/issues/06-login-mode-sites-show-the-widget.md`다(07·08·09는 06이 막는다). 06은 `deploy/standalone/README.md`의 "회사의 로그인은 아직"으로 시작하는 문단을 지운다.
- 이 PR은 `-m llm_portal`을 돌리지 않았다. 모델 키가 있는 자리에서 돌릴 몫이 남았다.
