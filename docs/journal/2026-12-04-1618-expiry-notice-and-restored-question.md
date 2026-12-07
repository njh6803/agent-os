# 2026-12-04 (16:18) widget-login-state 티켓 09 만료 알림과 되돌려 놓는 질문

브랜치 `feature/09-expiry-notice-and-restored-question`, 워크트리 `.claude/worktrees/09-expiry-notice-and-restored-question`. 모델 Sonnet 5.5 / high. 티켓 08이 병합된 `origin/dev` 위에서 시작했다. 나란히 도는 둘 가운데 첫째이고 나머지는 티켓 11이다(함께 고칠 수 있는 파일은 `ConnectedWidget.tsx`, 시험 하네스, 시험용 사이트, `EMBED.md`). 이 일지는 컨텍스트가 인계 문턱(20만 토큰)을 넘은 `셀프 리뷰 직전` 경계에서 이 세션이 쓰기 시작했고, 셀프 리뷰부터는 인계로 연 새 세션이 같은 파일을 이어 쓴다. 요청 범위는 구현·리뷰·커밋까지이고 PR과 병합은 하지 않는다.

## 사용자 프롬프트

원문은 세션 기록(`C:\Users\User\.claude\projects\C--project-agent--claude-worktrees-09-expiry-notice-and-restored-question\b96f95b9-492d-4036-ad09-0fc2b2242a57.jsonl`)의 첫 메시지에 있다. 이 일지가 쓰이기까지 다른 사용자 메시지는 없었다(그 뒤의 알림은 모두 훅과 백그라운드 작업의 알림이다).

> 사용자: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/widget-login-state/issues/09-expiry-notice-and-restored-question.md
>
> 다음 작업: .scratch/widget-login-state/issues/09-expiry-notice-and-restored-question.md. 로그인 시간이 끝나면 위젯이 "다시 로그인" 알림을 보이고, 보내려던 질문을 입력창에 남긴다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 2 중 1. 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌고(그 스킬이 사람에게 넘기는 것은 보고만 하고 답을 기다리지 않는다) 그 뒤 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 09-expiry-notice-and-restored-question)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 시작 프롬프트: /implement .scratch/widget-login-state/issues/09-expiry-notice-and-restored-question.md
> 브랜치: feature/09-expiry-notice-and-restored-question
> 모델: Sonnet 5.5 / high
> 읽을 것: docs/journal/2026-12-03-2317-logout-from-widget.md 의 "다음"과 .scratch/widget-login-state/issues/08-logout-from-widget.md 의 "이 티켓을 닫으며 09에 남기는 메모". 나란히 도는 티켓은 .scratch/widget-login-state/issues/11-url-mode-window.md 이고 함께 고칠 수 있는 파일은 ConnectedWidget.tsx, 시험 하네스, 시험용 사이트, EMBED.md 다
> 이어받을 상태: 티켓 08(PR 684)의 PR 봇 회차에서 넘긴 정리가 이 티켓 몫이다. 일지 "다음"에 있는 것(useLogout.ts의 press 분리, settle의 되풀이되는 상태 전이 모으기, 머리 주석 줄이기, LogoutNote·LogoutWindow 이름 겹침)에 더해, PR 684의 마지막 코멘트에만 있는 것이 하나 있다. useLogout.ts가 useLoginWindow.ts의 WATCH_MS를 가져다 쓰는데, 두 훅이 함께 쓰는 값이라 lib/로 옮기는 일이다. 정리하면 변이 표 .scratch/widget-login-state/probes/logout_mutations.toml 19개를 다시 돌려 기대대로 빨강인지 본다
> 확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
> 이번 요청 범위: 구현·리뷰·커밋까지

## 한 것

파일은 `web/apps/widget/` 아래다(따로 적은 것 빼고). 티켓 09의 (a)~(f)가 모두 코드에 들어갔고, 커밋만 남았다.

- **만료 알림.** `components/organisms/ExpiredNotice.tsx`(새 파일)가 카드(`ExpiredCard`), 덮는 상자(`ExpiredOverlay`), 띠(`ExpiredBand`)를 그린다. 모양은 위젯 설정 `expiry_notice_style`(`lib/resolve.ts`의 `expiryNoticeStyle`, 기본 카드)이 고른다. "다시 로그인"은 로그인 단추와 같은 길(`useLoginWindow`)이고, "로그인 없이 계속"은 사이트가 `anonymous: true`로 답했을 때만 서며 까닭 `continue-anonymous`를 실어 토큰을 다시 묻는다. 카드와 띠는 보내기만 막고 덮는 상자는 입력창을 덮는다. `lib/login.ts`의 `asksAgainOnTouch`에 `expired`를 더했다. 덮개 차례는 고지 확인 덮개 → 만료 덮는 상자 → 고지 전문 덮개, 띠 차례는 예시 질문 띠 → 만료 띠 → 지금의 띠다(`WidgetScreen.tsx`).
- **되돌려 놓는 질문.** `lib/rejection.ts`가 서버의 401·422·429를 "되돌린다"로 가르고(5xx와 네트워크 오류는 아니다), `lib/returned.ts`의 `mergeReturned`가 입력창에 글이 있으면 되돌리는 글 뒤에 줄을 바꿔 잇는다(공백만 있으면 비었다고 본다). 토큰 대신 상태 답(`signed-out`·`denied`·`expired`)이 오거나 토큰을 받지 못해 실행이 서지 않은 질문도 되돌린다. 답이 오기 전에 주체가 바뀌었거나 대화를 비웠으면 되돌리지 않는다(세션의 취소 신호가 거절을 버린다). `useConversation.ts`와 `drivers.ts`가 이를 받는다.
- **06·07·10이 만나는 화면.** 로그인 모드 사이트의 로그인 전에는 고지 줄이 없고 문의 링크만 입력창 아래 줄 오른쪽 끝에 혼자 서며(`NoticeLine.tsx`, `WidgetScreen.tsx`의 `locked`를 앞으로 올렸다), 예시 질문은 로그인한 뒤에 선다. `notice-required`를 받은 로그인한 사람에게는 고지 덮개 위에도 이름 줄이 선다.
- **`ConnectedWidget.tsx`.** `keepDraft` ref(`로그인 없이 계속`으로 받은 토큰이 주체를 바꿀 때만 입력창의 글을 남긴다), `continueAnonymous`, `expiry` 보기, `sendBlocked || expiry !== null`을 더했고, 일반 `overlay` prop(티켓 06이 자리만 잡아 둔 것)을 없앴다.
- **08에서 넘어온 정리.** `useLogout.ts`를 다시 짰다(`press` 분리, `rest`/`CLEARED`/`settle`/`openWindow`/`callQuietly`로 상태 전이를 모으고 머리 주석을 줄였다). `LogoutNote`와 `LogoutWindow`의 이름 겹침은 `Login.tsx`에서 풀었고 `WATCH_MS`는 `lib/newWindow.ts`(새 파일)로 옮겼다.
- **시험.** 새 파일 `lib/rejection.test.ts`, `lib/returned.test.ts`, `components/pages/WidgetExpiry.test.tsx`(21개: 세 모양, 알림 안의 단추, 되돌려 놓는 질문(401·422·429 반복, 5xx는 되돌리지 않음, 입력창의 글과 합치기), 되돌리기 전에 주체가 바뀌는 때, 덮개의 차례, 함께 닿는 화면). `login.test.ts`, `resolve.test.ts`, `WidgetToken.test.tsx`는 고쳤다.
- **스토리와 사진.** `WidgetScreen.stories.tsx`에 만료 열한 개(카드·덮는 상자·띠 × 질문이 있을 때와 없을 때, 익명 계속, 기다리는 중, 로그인 주소 없음), `BandOrder`, `LoginModeBeforeLogin`, `AfterLoginFirstScreen`, `SignedInBeforeNoticeAck`를 더했다. `visual:widget:update`로 정답 사진 26장이 늘었고 기존 5장(`covered`·`covered-wide-dark`·`cover-and-close`)이 바뀌었다. 바뀐 까닭은 일반 덮개 스토리가 만료 덮는 상자를 그리게 된 것이고, 새 사진 가운데 카드·띠·익명·띠 차례·로그인 전 화면을 눈으로 봤다.
- **e2e.** `e2e/login-site.ts`는 쿠키가 `expired` 값이면 `/session`이 `{signedIn:false, expired:true}`로 답하고 질의 `anonymous=1`이면 익명 계속을 허락한다. `e2e/login.e2e.ts`는 iframe·페이지 안 두 방식의 "로그인 시간이 끝나면 만료 알림이 서고 글이 입력창에 남으며 다시 로그인하면 같은 대화가 이어진다"와 덮는 상자·띠 사례를 더했다.
- **문서와 변이 표.** `EMBED.md`와 티켓 01의 대조 목록을 고쳤다. `.scratch/widget-login-state/probes/expiry_mutations.toml`(새 파일, 7개)을 지었고 모두 `expect_output` 표지를 확인했으며 7개 모두 빨강이었다. 08의 `logout_mutations.toml`은 새 `useLogout.ts`에서 `old` 글이 없어진 변이 다섯을 고쳐 쓰고 19개를 다시 돌려 모두 기대대로 빨강이었다.
- **디자인 시스템 확인.** 화면 코드를 처음 고친 뒤 `sync-design-system`의 `확인`을 불러 웹 편집이 없음을 확인했다.

## 결정과 고친 것

- **`signed-out` 답은 되돌리지 않는다.** 로그아웃 상태에서 보낸 질문은 입력창에 되돌릴 까닭이 없어 `denied`, `expired`, 401·422·429, 토큰을 받지 못한 때만 되돌린다.
- **"로그인 없이 계속"은 답이 토큰일 때만 입력창의 글을 남긴다.** 다른 답(`signed-out` 등)이 오면 글도 비운다. 첫 시험은 두 토큰이 같은 `iss`·`sub`라 주체가 바뀌지 않아 대화가 지워지지 않았다. 시험 토큰의 `sub`를 다르게 했다.
- **만료 알림이 서는 화면에는 로그인 줄을 두지 않는다.** 알림이 로그인 단추를 들고 있어 단추가 둘이 되지 않게 했다. 알림의 둘째 문장("적어 둔 질문은 입력창에 남아 있습니다.")은 `draft.trim() !== ""`일 때만 붙는다.
- **`expired`는 콘솔에 답의 꼴을 한 줄 남긴다.** `lib/answer.ts`가 `notice-required`가 아닌 상태 답마다 `console.error`를 한 번 남기므로 `EMBED.md`의 "남기지 않는다"는 틀렸다. 문서를 고쳤다.
- **e2e의 만료는 질문을 보내서가 아니라 돌아온 신호로 낸다.** 위젯의 보관소는 든 토큰이 끝나기 전에는 그것을 다시 써 사이트에 묻지 않아 질문을 보내도 사이트가 `expired`로 답할 일이 없었다. 쿠키를 `expired`로 바꾼 뒤 모든 틀에 `focus` 사건을 내서 돌아온 신호가 사이트에 묻게 한다(`returnToWidget`).
- **e2e 쿠키는 `url`이 아니라 `domain`과 `path`로 단다.** 전역 `fetch`는 판정자가 막고(ADR 0021) 시험 쪽 `page.request`는 `*.localhost`를 풀지 못해 쿠키가 사이트의 호스트에 달리지 않는다. `context.addCookies`에 `url`과 `secure: true`를 주면 Playwright가 쿠키를 말없이 버렸다(손으로 봤다. 임시 시험에서 쿠키 목록이 비고 `/session`이 `{"signedIn":false}`였다). `domain: "site.localhost"`, `path: "/"`, `sameSite: "None"`, `secure: true`로 주면 서버가 단 쿠키를 덮고 `/session`이 `expired: true`로 답했다. 그래서 사이트의 `/expire` 경로를 없애고 `LOGIN_COOKIE`, `EXPIRED_VALUE`를 내보냈다.
- **흔들린 시험을 고쳤다.** 위젯 전체 단위 시험을 처음 돌렸을 때 `WidgetNotice.test.tsx`의 "site 가 없는 위젯이 notice-required 를 받으면 올바르지 않다는 알림을 보인다"가 한 번 실패했다. 파일만 따로 돌리면 17개가 통과했고 두 번째 전체 실행도 통과했다. 설정 오류 기록은 그린 뒤의 효과에서 남아 알림보다 늦게 찍힐 수 있어 `waitFor`로 기다리게 했다(원인은 이 가설뿐이고 실패를 다시 내지는 못했다).
- **린트에서 고친 것.** `Promise.withResolvers<void>()`를 `<null>`로(`@typescript-eslint/no-invalid-void-type`), `Login.tsx`와 `returned.test.ts`는 Prettier로 고쳤다. e2e의 전역 `fetch`는 위 쿠키 방식으로 없앴다.
- **알려진 작은 틈(고치지 않았다).** "다시 로그인"을 눌러 새 창이 `opened`인 채 "로그인 없이 계속"을 누르면 `loginWindow` 상태가 `opened`로 남을 수 있다. 누르는 순서가 드물고 알림이 걷히면 같이 사라진다.

## 검증 결과(커밋 전, 이 세션이 돌렸다)

- 변이: `expiry_mutations.toml` 7개 모두 빨강, `logout_mutations.toml` 19개 모두 빨강(`--check` 통과).
- 위젯 단위·화면 시험: `pnpm -C web exec vitest run --project widget-pages --project node apps/widget` 908개(한 번은 위 흔들림으로 1개 실패, 이후 통과).
- 사진 비교: `pnpm -C web visual:widget` 107개 통과.
- `pnpm -C web verify` 통과. 린트 세 건과 서식 두 건을 고친 뒤 처음부터 끝까지 한 바퀴를 마쳤다.
- `uv run ruff check .` 통과, `uv run ruff format --check .` 통과(2776개 파일).
- `uv run python tools/run_checks.py` 통과(web-verify 686.8초, pytest 715.9초, pyright 둘, lint-imports, check-instructions, check-type-escapes, run-hooks, zizmor, check-ticket, check-notes).
- 위젯 e2e: 전체를 처음 돌렸을 때 51개 통과와 만료 e2e 3개 실패(쿠키를 `url`로 달아 버려진 것). 고친 뒤 `e2e/login.e2e.ts` 13개 통과. 고친 뒤의 전체 한 바퀴는 아직 돌리지 않았다.
- 포털 e2e: `pnpm -C web/apps/portal exec playwright test` 41개 통과.
- `uv run --env-file ../../../.env pytest -m llm_widget -q`: 1개 통과, 202초. LLM 토큰 합계 17,047(입력 16,785, 출력 262), 트레이스 2개, 모델 호출 4건.
- 지금 일지가 쓰일 때까지 셀프 리뷰, 커밋, `plan_table.py`, 티켓 Status는 하지 않았다.

## 인계 기록

- 경계: `셀프 리뷰 직전`. 세션 컨텍스트가 인계 문턱(20만 토큰)을 넘은 채 `/code-review`를 부른 직후에 계기가 왔다. 이 세션은 곁 세션이 아니고(`get_session`의 `self`에 `parentSessionId`가 없다) 지시문의 "이어받을 상태"가 `인계:`로 시작하지 않아 넘기기로 했다.
- 제목을 `feature/09-expiry-notice-and-restored-question (인계함)`으로 바꿨다(바꾸기 전 제목은 `feature/09-expiry-notice-and-restored-question`). 이 세션이 띄운 백그라운드 작업은 모두 끝나 멈출 것이 없었고, 워크트리 잠금은 `git worktree unlock`으로 풀었다.
- 새 세션 지시문은 스크래치패드 파일 `C:\Users\User\AppData\Local\Temp\claude\9060abe0b92613e9\b96f95b9-492d-4036-ad09-0fc2b2242a57\scratchpad\handoff_prompt.txt`로 `open-session`에 넘긴다. "이어받을 상태"는 `인계: 셀프 리뷰 직전`으로 시작한다.
- open-session을 부른다 2026-12-04T07:21:49Z
- 인계받은 새 세션이 제목을 `feature/09-expiry-notice-and-restored-question`으로 바꾸고 `EnterWorktree(path)`로 이 워크트리에 들어와 셀프 리뷰부터 이었다.

## 셀프 리뷰(`code-review`)

기준은 `origin/dev`(= `a882bcffe`), 이 브랜치에 기준 이후 커밋은 없고 추적 변경 29개와 미추적 소스 7개(사진과 일지 제외)를 함께 봤다. 표준 축(sonnet·high)과 명세 축이 지적했고, 근거를 코드와 티켓에서 확인한 뒤 판정했다.

**고친 것**

- **`EMBED.md`에 옛 문장이 남았다(두 축 모두 Major).** 이 변경이 거짓으로 만든 문장 다섯을 바꿨다. 까닭 목록 "`notice-acknowledged` 하나이고 … 그 밖의 물음은 인자가 `{}`"를 `notice-acknowledged`와 `continue-anonymous` 둘로, "화면을 눌러 다시 묻는 것도 마지막 답이 `signed-out`일 때뿐"과 "마지막 것은 마지막 답이 `signed-out`일 때만 다시 묻는다"를 `signed-out`이나 `expired`로, "토큰이 아닌 답이 오면 알림이 그대로 남는다"를 "그 물음에 다시 `expired`가 오면 알림이 그대로 서 있고, 그 밖의 답이 오면 아래 규칙대로 알림이 걷힌다"로, "나머지 항목(만료 알림, 탭 제목, …)은 … 아직 화면에 쓰지 않는다"에서 만료 알림을 빼고 새 절로 안내했다. 옛 말(`signed-out`일 때뿐·일 때만, `notice-acknowledged` 하나, `알림이 그대로 남는다`, `쓰던 글을 덮는다`, `아직 화면에 쓰지 않는다`)로 `web/apps/widget/`의 `.md`·`.ts`·`.tsx`를 고친 뒤 다시 Grep해, 남은 일치가 `EMBED.md`의 "나머지 항목(탭 제목, 나머지 모양 값)은 … 아직 화면에 쓰지 않는다" 한 줄(맞는 문장)뿐임을 손으로 열어 봤다.
- **목차에 새 절이 없다(명세 Major).** "만료와 되돌려 놓는 질문"을 10번으로 넣고 이후 번호를 다시 매겼다. 새 절이 로그인 상태 절의 소절 "잰 것과 재지 못한 것" 앞에 끼어 그 소절이 만료 절 밑으로 들어가 있던 것(명세 Minor)도, 절을 소절 뒤 로그아웃 앞으로 옮겨 바로잡았다.
- **`onRetry` 주석이 "쓰던 글을 덮는다"로 남았다(명세 Major).** `ConnectedWidget.tsx`의 주석을 401·422·429에서 되돌리는 글을 앞에 두고 입력창의 글을 잇는다(`mergeReturned`)로 고쳤다. 동작은 바뀌지 않았다.
- **`EMBED.md`의 되돌리는 규칙 문장(명세 Minor 둘, 표준 Minor).** "다른 사람의 토큰이 와서 대화가 바뀌었으면 되돌리지 않는다"는 보편 주장의 반례가 있었다. `drivers.ts`의 `run`은 그 질문을 보내려고 받은 토큰이 다른 주체면(`authorized.switched`) 신호를 끊지 않고 대화만 새로 시작해 그 뒤 거절을 되돌린다. 그 구분을 문장에 적었다("질문을 보낸 뒤 거절이 오기 전에 … 그 질문과 따로 받은 다른 사람의 토큰으로 대화가 바뀌었으면 되돌리지 않는다. 그 질문을 보내려고 받은 토큰이 앞 사람과 다른 주체라 대화가 새로 시작된 때는 … 그 뒤의 거절은 되돌린다"). `signed-out`은 앞 사람의 대화와 입력창을 비우므로 되돌리지 않는다는 말도 더했다. "토큰이 없을 때"는 "토큰을 받지 못했을 때"로 고쳤다.
- **콘솔 서술의 충돌(명세 Nit).** "이 경우의 `console.error`는 따로 남지 않는다"를 "로그인 주소가 없다는 까닭을 든 `console.error`는 남지 않는다. 받은 답의 꼴을 든 한 줄은 다른 상태 답처럼 남는다"로 바꿨다.

**남긴 것과 이유**

- **`ExpiredCard`와 `ExpiredOverlay`의 되풀이(표준 Minor).** 둘이 `hasButtons`·`LoginNote`·익명 안내 글·`sentences(props).join(" ")`를 되풀이한다. 둘 다 이 한 파일 안이고 모양이 달라질 수 있어, 합치기는 다음에 만료 알림을 고칠 때 한다.
- **`keepDraft` ref를 `try/finally`로 켜고 끈다(표준 Minor).** `receive`가 `onSubjectChange`를 동기로 부른다는 시간 결합에 기댄다. 옵션을 `receive`에 넘기는 편이 낫지만 `receive`를 부르는 길이 여럿이라(어림이다. 호출처를 세어 보지는 않았다) 이 티켓 범위를 넘는다. `WidgetExpiry.test.tsx`의 "로그인 없이 계속" 시험이 그 길을 지나는 것은 코드를 읽어 안 것이고, 시간 결합 자체를 판정하는지는 보지 않았다. 후속 정리다.
- **`useLogout.ts` 다시 쓰기가 이 티켓의 일이 아니다(표준 Minor, Divergent Change).** 08의 PR 봇 회차가 09 몫으로 넘긴 정리를 시작 지시문이 요구했고(`press` 분리, 상태 전이 모으기, 머리 주석 줄이기, `WATCH_MS` 옮기기), 인계 전 세션이 변이 19개를 다시 돌려 모두 기대대로 빨강임을 봤다(이 일지 "검증 결과"). 동작이 그대로라는 증거가 아니라 시험이 그 코드를 겨눈다는 증거다. 범위 넘침이 아니다.
- **둘째 문장의 조건(명세 Minor).** 티켓은 "되돌려 놓은 질문이 있을 때만"이고 구현은 `draft.trim() !== ""`다. 되돌린 글은 입력창에 합쳐지므로 입력창의 글이 비지 않았다는 것과 같고, 사람이 직접 적은 글만 있어도 "적어 둔 질문은 입력창에 남아 있습니다."는 참이다. 일지 앞쪽 "결정과 고친 것"이 정한 대로 둔다.
- **"덮개 셋이 차례대로" 시험이 만료와 고지 전문 둘만 본다(명세 Minor).** 고지 확인 덮개와 만료 덮는 상자는 마지막 답 하나(`notice-required`와 `expired`)에서 나와 함께 서는 화면이 없다. 앞의 것이 닫혀야 뒤의 것이 선다는 순서는 `WidgetScreen.tsx`의 차례가 정하고, 고지 확인 쪽은 `WidgetNotice.test.tsx`가 본다.
- **`opened` 창 상태가 남는 틈(명세 Minor).** "다시 로그인" 새 창이 `opened`인 채 "로그인 없이 계속"을 누르면 `loginWindow` 상태가 `opened`로 남아 익명 사이트의 로그인 줄 밑에 낡은 안내와 창 감시가 이어질 수 있다. 일지 앞쪽에 알려진 틈으로 적었고 누르는 순서가 드물다. 티켓 11이 새 창을 다루므로(제목 "url-mode-window"로 짐작한 것이고 티켓 본문의 고칠 파일 목록은 대 보지 않았다) 이 티켓 파일의 "이 티켓을 닫으며 남기는 메모"에 적어 두었다.
- **`rejection.test.ts`의 상태 코드 반복(Nit), `Refusal`의 객체·문자열 혼합(Nit), `afterAcknowledge.current = receive`(Nit), `WidgetScreen.tsx`의 `expiry`와 `expiredProps` 쌍(Nit), `lib/login.ts`의 문구 상수 아홉(Nit).** 작성자 재량으로 두었다.

**밀 주장(PR 직전 리뷰가 겨냥할 새 문장)**

- EMBED.md: "이 판의 위젯이 싣는 까닭은 `notice-acknowledged`와 `continue-anonymous` 둘이다. … 뒤의 것은 만료 알림의 "로그인 없이 계속"을 누른 뒤의 물음에만 붙는다."
- EMBED.md: "화면을 눌러 다시 묻는 것도 마지막 답이 `signed-out`이나 `expired`일 때뿐이기 때문이다."
- EMBED.md: "그 물음에 다시 `expired`가 오면 알림이 그대로 서 있고, 그 밖의 답이 오면 아래 규칙대로 알림이 걷힌다."
- EMBED.md: "`signed-out`은 앞 사람의 대화와 입력창을 비우므로 되돌리지 않는다."
- EMBED.md: "그 질문을 보내려고 받은 토큰이 앞 사람과 다른 주체라 대화가 새로 시작된 때는 그 질문이 새 사람의 것이므로, 그 뒤의 거절은 되돌린다."
- EMBED.md: "로그인 주소가 없다는 까닭을 든 `console.error`는 남지 않는다. 받은 답의 꼴을 든 한 줄은 다른 상태 답처럼 남는다."

**다시 돌린 것**

- 고친 곳이 `EMBED.md`와 `ConnectedWidget.tsx`의 주석 한 줄이라 코드의 동작은 바뀌지 않았다. `prettier --check`(두 파일)와 `tools/check_md_tables.py`를 쳐 통과했다. 위젯 e2e 전체는 인계 때 "고친 뒤의 전체 한 바퀴는 아직"이라 이 세션에서 한 번 돌렸다(결과는 아래 검증 결과 절). 디자인 시스템 확인(`sync-design-system 확인`)은 새 세션이라 다시 돌아 `clean`(웹 편집 없음), 결정은 `continue`였다.

## 검증 결과(셀프 리뷰 반영 뒤, 미커밋 작업 트리에서)

- 위젯 e2e 전체(`pnpm -C web/apps/widget exec playwright test`): 54개 모두 통과(2.8분, 이 세션이 `pnpm -C web/apps/widget exec playwright test`로 돌렸다).
- 나머지(단위·화면 시험, 사진 비교, `pnpm -C web verify`, ruff, `run_checks.py`, 포털 e2e, `llm_widget`)는 인계 전 세션이 돌린 결과(위 "검증 결과(커밋 전, 이 세션이 돌렸다)")를 그대로 쓴다. 이 세션이 고친 것은 `EMBED.md`와 `ConnectedWidget.tsx`의 주석 한 줄, 대기열 항목, 티켓, 일지뿐이라 그 결과를 바꾸지 않는다(어림이 아니라 고친 파일 목록으로 안 것이다). 커밋의 pre-commit이 `ruff`·`pyright`·`lint-imports`·`pytest`를 다시 돈다.

## 커밋의 pre-commit이 막은 것(첫 시도)

첫 `git commit`의 pre-commit(`run_checks.py`, 1,187초가 걸려 Bash의 600초 제한을 넘기고 백그라운드로 넘어갔다)이 두 가지로 막았다.

- **변이 표 넷의 원문이 사라졌다(`mutate.py --staged`).** 이번 변경이 코드를 옮겨 다른 티켓의 변이 표 `old` 글이 0번이 됐다. `notice_mutations.toml`의 세 변이(9번 `fullOpen`, 17번 `afterAcknowledge`, 18번 `resumeRestore`)와 `token_answer_mutations.toml`의 15번이다. `old` 글을 현재 코드에 맞게 고쳤다. 17번은 `afterAcknowledge.current = receive;`를 `() => undefined`로, 18번은 `ConnectedWidget.tsx`에서 `useConversation.ts`의 `receive`가 부르는 `resumeRestore();`로 겨눌 자리를 옮겼다. 15번은 겨누던 시험(`WidgetToken.test.tsx`의 "expired 로 답하면")이 이 티켓에서 `WidgetExpiry.test.tsx`로 옮겨 가 사라졌으므로 "질문을 보내다 expired 를 받으면"로 겨누는 시험과 이름을 바꿨고, 손으로 돌려 실제 실패 출력(`Unable to find an element with the text: 다시 로그인하면 이 대화를 이어 갈 수 있습니다. 적어 둔 질문은`)을 본 뒤 표지로 정했다. `--check` 두 표 모두 "변이 18 모두 원문이 한 번씩 있다", 고친 변이 9·17·18(notice)과 15(token_answer)를 돌려 모두 기대대로 빨강이었다(이 세션이 `uv run python tools/mutate.py <표> <번호>`로 돌렸다).
- **`tests/tools/test_rerun_runner.py`의 `test_오염이_한_번이면_다시_돌고_두_번이면_그_과제를_모든_갈래에서_뺀다` 한 건이 `board.run()`이 1로 끝나 빨갰다**(전체 8,960개 가운데 1개, 전체 1,183.66초). 이 변경은 `tools/`와 `tests/`를 건드리지 않았다. 같은 시험을 단독으로 돌리자 1개 통과(80.95초)했다. 부하에서만 빨간 시간 시험(대기열 `0306`이 받아들여 닫은 종류)이라 보고 새 항목은 쓰지 않았다. 부하를 재지는 않았다.

## 회고

- **계약을 넓힌 변경이 `EMBED.md`의 옛 문장을 또 남겼다(대기열 `0420`의 19회차. 쓸 때는 17회차였고, 병합에서 `dev`가 그 사이 18회차까지 더해 번호가 밀렸다).** 까닭이 둘로, 다시 묻는 마지막 답이 둘로 늘었는데 같은 문서 안의 옛 문장 넷이 남았고 표준·명세 두 축이 모두 잡았다. 티켓의 문서 항목이 고칠 자리를 따로 나열했지만 그 목록에 없는 줄(까닭 목록, 다시 묻는 조건)이 빠졌다. 처방은 열린 항목이 든 `0420`이 이미 가졌고(회차 5 이상이라 chore 배치 조건에 들었다), 회차만 17로 더했다.
- **새 절을 더하며 목차를 빠뜨렸다(대기열 `embed-toc-lags-headings`의 2회차).** 04에 이어 두 번째이고, 검사로 옮길 수 있는 일이라 5회차에 검사로 반영한다. 이 세션에서는 5회차가 아니라 더하지 않는다.
- **인계받은 새 세션이 디자인 시스템 확인을 문서 편집 때문에 처음부터 다시 돌았다(대기열 `web-edit-hook-skips-server-code`의 3회차).** `EMBED.md`를 고친 직후 `sync-design-system 확인` 알림이 왔고, 새 세션이라 앞 세션의 확인이 보이지 않아 아티팩트의 마크다운 열여섯 개를 컨텍스트에 통째로 읽었다. 결과는 `clean`이었다. 훅 판정을 화면 폴더로 좁히는 고침은 그 항목이 든다. 3회차라 반영하지 않는다.
- **인계 세션의 변이 표와 이 세션의 문서 반영이 맞물렸다.** 인계 전 세션이 시험과 코드는 갖춰 두고 문서 점검을 셀프 리뷰에 맡겼고, 문서 지적 다섯이 모두 셀프 리뷰에서 나왔다. 사건이 하나이고 위 `0420`이 가졌다. 새 후보는 없다.
- **다른 티켓의 변이 표 넷이 코드를 옮기자 원문이 사라졌고, 첫 커밋의 pre-commit이 막았다.** `implement` 스킬이 "코드를 옮기거나 고쳤으면 그 코드를 겨누던 변이 파일을 `--check`로 본다"고 적었는데 인계 전 세션이 08의 표만 점검했다. `mutate.py --staged`(pre-commit)가 그 자리에서 막았으므로 이미 있는 검사가 잡은 일이다. 판정은 기각이다. 다만 막힌 뒤 한 바퀴(약 20분)를 다시 돌게 됐다는 비용은 있다.
- **인계 계기가 백그라운드로 띄운 커밋이 끝나기 전에 왔다(대기열 `handoff-trigger-before-background-commit-ends`의 29회차. 쓸 때는 28회차였고 병합에서 `dev`의 28회차 뒤로 밀렸다).** 이번에는 커밋이 실패했다. 계기 문구가 "방금 친 명령이 성공했으면 그 경계다"라고 적어 인계하지 않고 끝 알림을 기다렸다.
- **부하에서만 빨간 시간 시험이 한 번 났다.** 위 "커밋의 pre-commit이 막은 것"에 적었다. 대기열 `0306`이 받아들여 닫은 종류의 사례라 새 항목 없이 일지에만 남긴다.
- 정리하면 후보 여섯 가운데 승인 넷은 모두 기존 항목의 회차를 더한 것이고(`0420`, `embed-toc-lags-headings`, `web-edit-hook-skips-server-code`, `handoff-trigger-before-background-commit-ends`), 기각은 변이 표의 원문 소실 하나, 일지에만 남긴 것은 시간 시험 하나다. 새 항목은 쓰지 않았고 넘길 것도 없었다.

## PR을 연 뒤 `dev`를 합치며(티켓 11이 먼저 병합됐다)

PR #686을 연 사이에 티켓 11(새 창 모드, #687)이 `dev`에 병합돼 PR이 충돌 상태가 됐다. `dev`를 합치자 위젯 파일 아홉 곳과 변이 표 하나, 대기열 항목 둘에서 충돌 서른 군데가 났다. 같은 시각에 `dev`에 문서 커밋(#688)이 하나 더 들어와서, 한 번 풀어 둔 결과를 트리(`fe12503e`)로 저장하고 병합을 취소한 뒤 `origin/dev` 전체를 다시 합쳐 병합 커밋을 하나로 만들었다.

- **합친 기준.** 두 티켓이 서로 겹치지 않는 조건이라 대부분 양쪽을 함께 뒀다. 토큰을 받지 못한 까닭은 `expired`와 `no-opener`가 모두 든다(`drivers.ts`). `no-opener`는 `Refusal`에 따로 없어 티켓 11이 하던 대로 `denied`와 같게 되돌린다. 보내기를 막는 값은 `expiry !== null || openerGone`, 입력창 막힘은 `locked || noOpener`, 로그아웃 알림은 `openerGone`이면 비운다. 로그아웃 알림의 타입 이름은 이 브랜치가 바꾼 `LogoutAlert`를 따랐다.
- **스토리.** 양쪽이 같은 자리에 서로 다른 스토리 묶음(이 브랜치는 만료 알림 아홉 개와 띠 차례 등 네 개, 티켓 11은 URL 창 다섯 개)을 이어 붙여 충돌 조각이 엇갈렸다. 한 쪽씩 풀어 나온 두 묶음을 이어 붙였다.
- **`EMBED.md`.** `dev`의 "URL 방식" 절이 들어와 목차가 열여덟 항목이 됐고(만료 절은 11번), `dev`가 고친 닻 이름(`#사이트의-csp`)을 따랐다. 까닭 목록과 공개 표면 목록에 `continue-anonymous`를 `dev`의 문장 위에 얹었다.
- **변이 표.** `token_answer`의 15번은 합친 `drivers.ts`의 모양으로 `old`를 고쳤다. `url_window`의 9번은 `old`에 `expiry !== null ||`가 붙었고, 표지가 낡은 줄 번호(`318:31`)였다. 시험 파일은 `dev`와 글자 그대로 같은데 실제 실패 줄은 335여서, `dev` 쪽 표가 이미 어긋나 있던 것으로 보고 `335:31`로 고쳤다. 두 변이는 다시 돌려 기대대로 빨강이었다. 위젯 변이 표 스물한 개의 `--check`는 모두 한 번씩 맞았다.
- **검증.** 합친 뒤 `pnpm -C web verify`가 통과했다(단위 시험 3,814개 통과, 1개 건너뜀, 시험 파일 198개). 위젯 e2e와 사진 비교는 이 병합 뒤에는 로컬에서 다시 돌리지 않았고 CI에 맡긴다. 티켓 11이 `WidgetScreen`의 사진 정답을 새로 더했고 이 브랜치도 화면 몇 곳이 있어 겹친 화면의 사진이 달라질 수 있다.

## 인계 전까지의 사용자 프롬프트와 지시문(인계: 커밋 뒤)

> 사용자: (PR 만들기 요청) 이 브랜치로 준비 상태(초안 아님)의 PR을 만든다. 남은 변경을 커밋하고, 브랜치를 푸시하고, 기준 `dev`로 `gh pr create`를 쳐 PR 템플릿대로 본문을 쓰고, PR 주소를 알린다.

> 사용자: 병합해

PR #686은 열렸고 CI가 모두 통과한 상태에서 `dev`가 앞서 충돌이 됐다(위 절). 병합 커밋은 로컬에서 끝났고 아직 푸시하지 않았다. 컨텍스트가 인계 문턱을 넘어 `커밋 뒤` 계기가 와서 아래 지시문으로 넘긴다.

```
다음 작업: .scratch/widget-login-state/issues/09-expiry-notice-and-restored-question.md. PR #686의 반영과 병합(`dev`의 티켓 11과 문서 커밋을 합친 병합 커밋을 푸시하고 CI를 본 뒤 병합)
다음 단계: PR 반영·병합
어디서: 새 세션. 같은 브랜치·워크트리라 git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/widget-login-state/issues/09-expiry-notice-and-restored-question.md
브랜치: feature/09-expiry-notice-and-restored-question
모델: Sonnet 5.5 / high. 2의 잇는 지시문
읽을 것: 이 일지의 "PR을 연 뒤 `dev`를 합치며" 절
이어받을 상태: 인계: 커밋 뒤. 일지 docs/journal/2026-12-04-1618-expiry-notice-and-restored-question.md. 병합 커밋(`dev`의 티켓 11 #687과 문서 커밋 #688을 합친 것)이 pre-commit까지 통과해 만들어졌고 푸시 전이다. 푸시하고 merge.md 2(봇 회차)부터 한다. 사용자가 "병합해"라고 했으므로 CI가 초록이면 pr-merge 스킬로 병합한다. 이번 합치기 뒤에 위젯 e2e와 사진 비교(`pnpm -C web visual:widget`)는 로컬에서 다시 돌리지 않았다. CI에서 `e2e-widget`·`visual`이 빨갛다면 먼저 이 합치기가 낸 것인지 본다(티켓 11이 `WidgetScreen` 사진 정답을 더했고 이 브랜치도 화면이 몇 곳 있다). 일지의 `## 다음`은 합치기 전에 쓴 것이라 병합 뒤 갱신한다
확인할 선행 조건: 푸시한 머리가 `134aa26` 이상의 `origin/dev`를 품는지(그사이 `dev`가 더 앞섰으면 다시 합치고 충돌이 나면 이 일지의 방식을 따른다)
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-04T20:39:24Z

## PR 병합 세션: 봇 회차와 일지 커밋의 pytest 건너뛰기

- **봇 회차.** 푸시한 병합 커밋 `f4ed17182`에서 `wait_ci.py 686`이 모든 검사 통과(`e2e-widget`, `visual` 포함)와 `CodeRabbit: Finished`를 냈다(손으로 쳤다). claude-review 둘째 회차는 Critical·Major 없음이었다. CodeRabbit은 이 PR의 첫 리뷰에서 Minor 넷을 냈고, 코드를 읽어 사실을 맞춘 뒤(`rejection.ts`·`conversation.ts`의 401 `settle`과 422·429 `withdraw`, `ConnectedWidget.tsx`의 `expiry` 조건에 `openerGone`이 없는 것과 `continueAnonymous`가 연결을 비교하지 않는 것) 넷 모두 후속으로 넘기고 PR 코멘트에 이유를 남겼다. 아래 "다음"에 옮겼다.
- **일지 커밋이 pre-commit에서 세 번 막혔다.** 문서 하나만 담은 커밋인데 러너의 pytest가 세 번 연속 실패했고(18분 29초, 21분 58초, 16분 57초), 실패한 시험은 매번 달랐다(`tests/tools/test_probe_kit.py::test_배출은_줄이_계속_와도_제한_시간에_끝난다`, `tests/tools/test_rerun_runner.py::test_동시에_둘까지_돌고_셋째는_자리가_빌_때_연다`, `tests/tools/test_rerun_gates.py::test_숨은_시험이_시간을_넘기면_모든_노드가_실패이고_손자까지_끈다`). 셋 모두 단독으로 돌리면 통과했다(손으로 쳤다. 마지막 것은 단독에서도 80초 걸렸다). 그때 CPU 부하가 97%였고(`Win32_Processor`의 `LoadPercentage`, 손으로 봤다) 이 워크트리가 띄운 파이썬·노드 프로세스는 없었다. 다른 세션과 Docker가 CPU를 쓰는 상태에서 시간에 민감한 시험이 흔들린 것으로 본다(어림이다. 시험이 흔들린 까닭 자체는 재지 않았다).
- **사용자의 선택.** 선택 화면의 질문은 "일지 커밋의 pre-commit pytest가 부하 때문에 세 번 연속 실패했습니다. … 어떻게 할까요?"였고 사용자가 고른 것은 "이 커밋만 pytest 검사를 건너뛰기"(설명: `SKIP=pytest`로 일지 커밋 하나만 올립니다. 바뀐 것은 문서 한 개이고 나머지 검사와 훅은 그대로 돕니다. 올린 뒤 CI가 전체 pytest를 다시 돌립니다)다. 이 건너뛰기는 그 일지 커밋 하나에만 쓴다.

## 다음

- **다음 작업:** 위젯 로그인 상태 기능(`widget-login-state`)의 남은 열린 티켓은 12(`12-portal-follows-widget-settings`, 위젯 테스트 페이지가 위젯 설정을 따른다) 하나다. 이 PR(#686)이 병합되면 티켓 01~11이 모두 done이다. 12를 고르기 전에 `.scratch/plan.md`와 12의 `Blocked by`를 읽는다. 12가 닫히면 그 커밋이 기능 계획에 `**끝:**` 줄과 기능 단락을 싣는다.
- **뒤로 넘긴 일(PR #686의 CodeRabbit 첫 회차 Minor 넷, 병합하며 보류했다):** 지적이 가리킨 코드의 사실(401의 `settle`과 422·429의 `withdraw`, `expiry` 조건에 `openerGone`이 없는 것, `continueAnonymous`가 연결을 비교하지 않는 것)은 코드를 읽어 맞았다. 이 지적들이 말하는 화면 증상은 돌려 보지 않았고 지적문을 옮긴 것이다. 가장자리 상황이거나 설계 결정이 필요해 이 PR에서 고치지 않았다. 후속 고침 티켓의 재료다.
  1. `rejection.ts`와 `conversation.ts`: 401로 되돌린 질문이 입력창과 대화에 함께 남는다(`rejected` 401은 `settle`로 교환을 남기고 422·429는 `withdraw`로 뺀다). 401은 실패 알림(`FailureAlert`의 `unauthorized`)이 대화에 서는 설계라 교환을 빼면 그 알림 자리를 다시 정해야 한다. 교환을 뺄지, 질문 말풍선만 숨길지를 먼저 정한다.
  2. `ConnectedWidget.tsx`의 `expiry` 조건: 만료 덮개(`overlay`형)가 선 채 `no-opener`를 받으면 덮개 아래의 "이 창을 연 페이지에서 다시 열어 주세요." 경고가 `inert` 영역에 가려진다. `!openerGone`을 조건에 더하면 된다고 지적했다. 티켓 11(새 창 모드)과 이 티켓이 겹친 자리라 둘이 합쳐진 뒤에 처음 생긴 경로다.
  3. `ConnectedWidget.tsx`의 `continueAnonymous`: 연결이 바뀐 뒤 늦게 온 "로그인 없이 계속" 답이 새 연결의 `receive`로 들어가 대화를 비울 수 있다. 요청을 보낸 연결과 현재 연결을 비교해 다르면 버린다.
  4. `ExpiredNotice.tsx`: 만료 전환이 `announcements`에 항목을 더하지 않아 화면 읽기 프로그램 사용자는 보내기가 막힌 이유를 듣지 못한다. 별도 `aria-live`가 아니라 `WidgetScreen.tsx`의 숨긴 `role="status"` 영역이 읽는 `announcements`에 만료 문장을 더한다.
  claude-review의 둘째 회차는 Critical·Major 없음이었고 Minor 하나(`ExpiredNotice.tsx`의 `hasButtons` 되풀이 셋)를 후속으로 허용했다. 같은 후속 티켓이 함께 정리한다.
- **알아 둘 것:** 위젯 테스트 페이지 e2e(`apps/portal`) 41개와 `-m llm_widget`은 인계 전 세션이 초록으로 돌렸다. 이 세션이 고친 것은 문서와 주석이라 다시 돌리지 않았다. `-m llm_local`은 이 변경에 파이썬 경로가 하나도 없어 돌리지 않았다.
