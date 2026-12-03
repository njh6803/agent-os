# 2026-12-03 (23:17) widget-login-state 티켓 08 이름 줄의 로그아웃

브랜치 `feature/08-logout-from-widget`, 워크트리 `.claude/worktrees/08-logout-from-widget`. 모델 Sonnet 5.5 / high. 티켓 06·07이 병합된 `origin/dev` 위에서 시작했다. 나란히 도는 셋 가운데 둘째이고, 나머지 둘은 티켓 10과 12다(`tidy-checkouts`는 묶음의 첫 세션이 돈다). 구현, 셀프 리뷰와 반영, 검증, 커밋까지 이 세션이 마쳤다(범위는 구현·리뷰·커밋까지다. PR과 병합은 하지 않았다). 인계는 분류기가 막아 하지 못해 이 세션이 이어 했다(아래 "인계 기록").

## 사용자 프롬프트

원문은 세션 기록(`C:\Users\User\.claude\projects\C--project-agent--claude-worktrees-08-logout-from-widget\5ee5af73-b1c4-47a0-879b-880ae6162112.jsonl`)의 첫 메시지에 있다. 압축을 한 번 거쳐 이 일지에는 지시문의 칸만 옮긴다.

> 사용자: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 인자: .scratch/widget-login-state/issues/08-logout-from-widget.md
>
> 다음 작업: 이름 줄의 "로그아웃"으로 로그아웃하고, 되지 않았으면 그렇다고 알린다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 3 중 2. 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 08-logout-from-widget)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 브랜치: feature/08-logout-from-widget
> 모델: Sonnet 5.5 / high
> 읽을 것: docs/journal/2026-12-03-1706-login-state-and-popup-login.md 의 "다음"
> 나란히 도는 티켓: 10-example-questions-and-contact-link, 12-portal-follows-widget-settings (10과 함께 고칠 수 있는 파일은 ConnectedWidget.tsx, WidgetScreen.tsx, EMBED.md)
> 이번 요청 범위: 구현·리뷰·커밋까지

이 일지가 쓰이기까지 다른 사용자 메시지는 없었다. PR은 이번 범위가 아니다. 사용자가 `/git-pr`로 연다. 병합이 필요해지면 이 워크트리의 `next-session` `merge.md`("워크트리에서 병합할 때")를 Read로 열어 따른다.

## 한 것

파일은 `web/apps/widget/` 아래다(따로 적은 것 빼고).

- **창 없이 로그아웃하는 길.** `lib/logout.ts`(새 파일). `requestLogout(url)`은 전역 `fetch` POST를 본문과 덧붙인 머리 없이 `credentials: "include"`, `redirect: "manual"`로 보내고, 응답을 읽지 않고 거절을 삼키며, 10초 뒤 기다리기를 그만둔다(`LOGOUT_TIMEOUT_MS`). `judgeLogout(answer, held)`가 새 답을 `unreceived`, `still-signed-in`, `other-subject`, `signed-out` 넷으로 가른다. 알림 문구 `LOGOUT_FAILED`, `LOGOUT_UNRECEIVED`도 여기 있다.
- **훅.** `components/pages/useLogout.ts`(새 파일). `{busy, window, note, press, watch}`를 낸다. 창 없이 부르면 요청 → 든 토큰 버리고 새로 묻기 → 판정("settled")이다. 새 창이면 누른 처리 안에서 곧바로 `window.open`을 부르고, 새로 물어 판정("just-opened")하고, 1초마다 `closed`를 본다. `useConversation`은 `held()`와 `loggedOut()`을 더 낸다. `ConnectedWidget`은 `answerWatch` ref로 보관소 `observe`의 답을 `useLogout.watch`에 넘긴다.
- **화면.** `organisms/Login.tsx`에 `LogoutButton`과 `LogoutNote`("새 창에서 로그아웃한 뒤 이 창으로 돌아와 주세요." / "새 창을 열지 못했습니다." + 링크 "로그아웃 페이지 열기")를 더했고, 안내 글 공통 부품 `WindowNote`로 로그인 안내와 묶었다. `WidgetScreen`은 대화 끝에 로그아웃 알림(`failed`는 danger, `unreceived`는 warning)을 그린다. `lib/resolve.ts`는 `logoutUrl`, `logoutMethod`를 합친다.
- **eslint.** `web/eslint.config.mjs`의 전역 `fetch` 금지 예외에 `lib/logout.ts`를 더했고 `web/eslint.config.test.ts`에 사례를 더했다.
- **시험.** `lib/logout.test.ts`, `components/pages/WidgetLogout.test.tsx`(26, 단추·창 없이 부르기·판정·답을 받지 못한 때·새 창으로 열기), `resolve.test.ts`, 하네스 `testing/widget.tsx`의 `onLogout`(전역 `fetch` 엿보기의 호출 인자에서 `credentials`/`redirect`를 읽는다. MSW `Request`는 `same-origin`/`follow`로 보여 쓰지 못했다). 스토리는 `SignedIn`, `SignedInLongName`에 단추를 달고 `LogoutInProgress`, `LogoutFailed`, `LogoutUnreceived`, `LogoutWindowOpened`, `LogoutWindowBlocked`를 더했다.
- **e2e.** `e2e/login-site.ts`에 `/logout`(POST만 받고 쿠키를 `Max-Age=0`으로 지워 204, 아니면 405)을 더했다. `e2e/login.e2e.ts`에 iframe·페이지 안 두 방식에서 로그아웃 뒤 대화가 비워지고 "로그인하지 않음"이 서는 사례, `e2e/element.e2e.ts`에 `connect-src`가 통하면 로그아웃되고 막으면 "로그아웃하지 못했습니다."가 서는 사례 둘.
- **문서.** `EMBED.md`에 "로그아웃" 절(방법, 요청 모양, 통하는 조건, 판정, 새 창으로 열기, 잰 것과 재지 못한 것)을 더하고 목차를 15개로 다시 매겼다. 속성 안내, 로그인 상태 표, "사이트의 CSP", 공개 표면 목록도 고쳤다. 01 티켓의 대조 목록 세 자리를 고쳤다.
- **변이 표.** `.scratch/widget-login-state/probes/logout_mutations.toml`(새 파일). 19개이고 모두 `expect_output` 표지가 있다(처음 13개에 셀프 리뷰 반영의 넷과 PR 직전 리뷰 반영의 둘을 더했다).
- **셀프 리뷰 반영으로 바뀐 것.** `useLogout`은 `signal`(돌아온 신호가 받은 답)을 더 낸다. `useConversation`은 다섯째 인자 `onSignalAnswer`를, `ConnectedWidget`은 `signalWatch` ref를 더했다. 판정 기다림에 `signalsOnly`가 생겼다(PR 뒤 claude-review의 Minor로 불리언 칸을 `listen: "signals" | "all"` 열거로 바꿨다. 새 창을 연 직후의 같은 사람의 답은 돌아온 신호가 받은 것으로만 판정). `WidgetScreen`은 알림 색조와 문구를 `LOGOUT_ALERTS` 표 하나로 모았다. `WidgetLogout.test.tsx`는 31개다.

## 결정과 고친 것

- **판정은 새 토큰 답으로 한다.** 응답이 아니라 새로 받은 답의 `iss`/`sub`를 누른 순간의 `held()`와 견준다. 다르면 알림 없이 새 사람대로 그리고, 같을 때만 "로그아웃하지 못했습니다."를 띄운다. 로그인한 사람의 것이 아닌 답이면 스트림을 끊고 대화와 입력창을 비운다. 답을 못 받으면 판정하지 않고 알림만 띄운 채 `armed`로 다음 답을 기다린다.
- **누른 직후의 답은 `.then`에서 직접 판정하고 이후의 답만 `observe`→`watch`가 `armed`일 때 판정한다.** 눌리기 전에 줄 서 있던 낡은 답이 거짓 알림을 만들지 않게 한다. `renew` 약속의 `.then`이 `observe`보다 늦게 풀리기 때문이다.
- **e2e 쿠키는 `SameSite=None; Secure`다.** 위젯(`widget.localhost`)과 사이트(`site.localhost`)는 등록 도메인이 달라 iframe 방식의 로그아웃이 cross-site 요청이다. `Lax`로 둔 첫 실행에서 iframe 방식의 로그아웃 e2e가 실패했고 `None; Secure`로 바꾸자 통과했다(손으로 봤다, `pnpm -C web/apps/widget exec playwright test -g "로그아웃"`, Playwright의 Chromium 153.0.8010.12). 커밋한 프로브가 다시 내는 값이 아니라 e2e 사례 자체가 지금의 근거다. `EMBED.md`의 통하는 조건에 같은 종류의 근거로 적었다.
- **변이 표에서 고친 것.** (1) 첫 두 변이의 `old`가 `lib/logout.ts`에서 주석과 코드에 두 번 나와 거부됐다. 코드 한 줄 전체로 바꿨다. (2) 거절 시험의 `-t "거절(denied)이 와도"`는 정규식이라 시험을 하나도 고르지 못했다(종료 코드 0으로 보였다). `거절.denied.이 와도`로 고쳤다. (3) "새 창을 토큰 물음보다 늦게 열면" 변이는 물음을 한 번 더 하거나 순서를 바꿔도 시험이 초록이었다(토큰 물음이 원래 비동기라 로그 순서가 같다). 시험이 실제로 보는 "누른 처리 안에서 곧바로 열기"를 겨누도록 열기를 `setTimeout`으로 미루는 변이로 바꿨다. (4) 감싸개의 `shrink-0`만 빼는 변이는 빨갛지 않았다. 이름 쪽 `flex-1`(기준 크기 0)이 이미 단추를 지키는 중복 보호다. 단추를 지키는 실제 몫인 이름 쪽 `min-w-0`을 빼는 변이로 바꿨다(스토리가 `expected 785.984375 to be less than or equal to 319`로 빨갛다).
- **린트에서 고친 것.** 스토리 도우미 `logoutButton`의 불리언 매개변수(`busy`)를 옵션 객체 `{window?, busy?}`로 바꿨다(`no-restricted-syntax`).
- **`expect_output` 표지.** 변이마다 변이를 손으로 넣어 실패 출력을 보고 정했다. 값까지 든 `Received:` 줄(`+     "credentials": "same-origin",`, `+     "redirect": "follow",`), 시험 원문에 없는 `Unable to find an element with the text: …` 문구, 단언 머리 `AssertionError: expected <p class="text-body font-semibold"></p> to be null` 등이다.

## 셀프 리뷰(`code-review`)

기준은 `origin/dev`(= `8f24b93b1`), 미커밋 작업 트리와 미추적 파일을 함께 봤다. 두 축(표준, 명세)이 지적했고 근거를 코드와 티켓에서 확인한 뒤 판정했다.

**고친 것**

- **알림이 낡은 채 남는다(명세 Major).** "로그아웃하지 못했습니다."가 선 뒤 기다림을 끊었더니, 그 뒤 로그아웃되거나 다른 사람이 로그인해도 알림이 남았다. 알림이 선 뒤에도 `armed`를 유지하고, 이후 로그인한 사람의 것이 아니거나 다른 사람의 답이 오면 알림을 걷는다. 시험 둘, 변이 14.
- **질문이 일으킨 물음의 답이 알림을 띄운다(명세 Major, 티켓 "돌아온 신호의 물음이 받은 답으로만").** 새 창을 연 채 사람이 질문을 보내면 같은 사람의 답이 알림을 띄웠다. 돌아온 신호가 받은 답(`signal`)을 `observe` 경로와 갈라 `signalsOnly`(뒤에 `listen: "signals"`)로 막았다. 시험 하나, 변이 15, 변이 17.
- **새 창이 둘 열린다(표준 Minor).** 창을 지켜보는 중 "로그아웃"을 다시 누르면 창이 하나 더 열렸다. `press`의 막음에 `timer.current !== null`을 더했다. 시험 하나, 변이 16.
- **문서(표준 Major).** `EMBED.md`: "이름이 없는 `notice-required`"를 "`signedIn`이 참이 아닌 `notice-required`"로, `SameSite=Lax` 실패의 근거 낱말을 "쟀다"에서 "손으로 봤다"(명령 포함, 커밋한 시험은 `None` 쪽만 다시 낸다는 말 포함)로, 든 사람이 없을 때는 로그인한 토큰을 모두 같은 사람으로 본다는 문장과 알림이 선 뒤에도 기다린다는 문장을 더했다. `login-site.ts`의 참조 이름과 "손으로 봤다".
- **중복(표준 Minor).** `WidgetScreen.tsx`의 `failed`/`unreceived` 삼항 세 줄을 `LOGOUT_ALERTS` 표 하나로 모았다.
- **변이 8이 초록이 됐다.** 셀프 리뷰 반영으로 시험이 모두 돌아온 신호로 판정을 일으키게 되어, `observe` 경로를 끊어도 시험이 통과했다. 질문의 답으로 판정하는 시험 "다음 물음이 돌아온 신호가 아니라 질문이어도 그 답으로 판정한다"를 더하고 변이 8을 그 시험에 겨눴다(표지 `Unable to find an element with the text: 로그아웃하지 못했습니다..`). 변이 8을 손으로 넣어 시험이 빨간 것을 보고 되돌렸다.

**남긴 것과 이유**

- **연결이 바뀔 때 `pressing`과 `busy`가 남는다(표준 Minor 3).** 늦은 응답이 `.finally`에서 최대 10초(`LOGOUT_TIMEOUT_MS`) 안에 둘을 풀어 단추가 계속 막히지 않는다. 고치는 비용이 더 커서 두었다.
- **`LogoutNote` 이름이 두 곳에 있다, `LogoutWindow`와 `LoginWindow`가 같은 꼴이다(표준 Nit).** 이름 하나를 바꾸면 티켓 09와 겹치는 파일을 건드려, 09가 같은 자리를 열 때 함께 정리하도록 티켓 08의 메모에 남겼다.

**밀 주장(PR 직전 리뷰가 겨냥할 새 문장)**

- EMBED.md: "누른 순간 든 사람이 없었으면 로그인한 사람의 토큰은 모두 같은 사람으로 본다."
- EMBED.md: "알림이 선 뒤에도 위젯은 다음 답을 기다린다. 그 뒤 온 답이 로그인한 사람의 것이 아니거나 다른 사람의 것이면 알림이 걷히고 그 답대로 그린다."
- EMBED.md: "연 창이 닫힘 포함 돌아온 신호가 받은 답으로만 띄운다. 그사이 사람이 질문을 보내 일어난 물음의 같은 사람의 답에도 알림을 띄우지 않는다."
- EMBED.md: "`SameSite=Lax` 실패는 손으로 봤다. 커밋한 시험은 `None` 쪽만 다시 낸다."

## PR 직전 리뷰(`coderabbit-review`)

CodeRabbit CLI 0.7.5가 `--include-untracked`로 끝까지 돌았다(`Seat: not assigned`인데도 `review_completed`, 종료 코드 0). 36개 파일에서 지적 둘이고 둘 다 Minor로 판정해 고쳤다(`useLogout.ts`).

- **첫 토큰 물음이 오는 중에 연 창이 닫히면 알림이 서지 않는다.** 닫힘 신호의 물음이 첫 물음에 합쳐져(`keeper.check`의 `latest ?? start`) `useTokenWatch`가 그 답을 버린다(`claimed`). 그 뒤 첫 물음의 `.then`이 신호만 기다리는 상태로 들어가 신호가 오지 않는다. 판정 직후 창이 이미 닫혔고 타이머가 멈췄고 신호만 기다리는 상태면 한 번 더 `recheck()`한다. 시험 "첫 토큰 물음이 오는 중에 연 창이 닫혀도 같은 사람이면 알림을 띄운다", 변이 18.
- **연 직후의 답을 받지 못하면 신호만 기다리기가 풀린다.** `unreceived` 갈래가 `asked`를 보지 않아, 새 창을 열어 둔 채 보낸 질문의 같은 사람의 답이 거짓 알림을 띄우고 창 감시를 끊었다. `asked === "just-opened"`이거나 이미 신호만 기다리던 중이면 이어 간다. 시험 "연 직후의 답을 받지 못했어도 …", 변이 19.
- 변이 7의 `old` 원문이 바뀌어(`unreceived` 갈래) 표를 고쳤다. 표는 19개이고 전부 돌려 기대대로 빨강이다.
- 메모로만 남긴 것: `window.open(url, "_blank")`에 `noopener`를 주지 않는다. 닫힘 감시(`handle.closed`)에 필요하고 07의 로그인 창과 같은 규칙이다. 주소는 운영자가 설정한 값이다.
- 반영 뒤 다시 돌린 것: `pnpm -C web verify` 통과, 위젯 e2e 전체 통과(`pnpm -C web/apps/widget exec playwright test`).

## PR 봇 첫 회차(PR 684)

검사는 모두 통과했다. CodeRabbit은 무료 한도에 걸려 리뷰가 없었고(`Review rate limited`) claude-review가 지적 둘을 냈다.

- **[Minor] `Armed.signalsOnly`가 판정 갈래를 고르는 불리언 칸이다(`CODING_STANDARDS.md` 불리언 플래그 항목, "갈래를 고르는 인터페이스의 불리언 칸은 열거로 둔다").** 원문 범위에 들어 맞는 지적이라 고쳤다. `Armed.listen: "signals" | "all"`로 바꾸고 변이 표의 원문을 맞췄다. 변이 19개 전체를 다시 돌려 기대대로 빨강이고, `pnpm -C web verify`가 통과했다.
- **[Nit] `LogoutNote`·`LogoutWindow` 이름 겹침.** PR 본문과 티켓 08 메모가 이미 밝힌 대로 티켓 09에서 정리한다. 그 일은 티켓 파일 "이 티켓을 닫으며 09에 남기는 메모"의 "정리할 이름"에 있다.

## dev 합치기와 `WidgetLogin` 테스트 진단

푸시 훅이 이 브랜치가 `origin/dev`보다 1커밋 뒤처졌다고 막아 dev를 합쳤다. 그 사이 티켓 10(예시 질문과 문의 링크)이 들어와 앞서 예상한 자리에서 충돌이 났다. `resolve.ts`와 `WidgetScreen.tsx`의 import·정의는 양쪽을 모두 살렸고, `WidgetScreen.tsx`의 `locked`는 dev가 위로 올려 둔 정의를 쓰고 08 쪽의 중복 정의를 버렸다. `EMBED.md` 목차는 "예시 질문과 문의 링크"를 7번에 끼우고 "로그아웃"을 10번(로그인 상태 뒤)에 두어 뒤 번호를 하나씩 밀었다. 티켓 01 문서의 "새로 더할 절" 줄은 두 티켓의 사실을 합쳤다. 합친 뒤 위젯 타입체크와 위젯 테스트 877개, 변이 표 `--check`(19개 원문이 한 번씩)가 통과했다.

- **같은 테스트가 병합 커밋의 pre-commit에서 두 번째로 실패했다.** `WidgetLogin.test.tsx`의 "뜰 때 저장한 대화가 있어도 denied 는 그 저장을 지우지도 빈 대화로 덮지도 않는다"가 전체 `vitest run`에서 두 번(앞 커밋 한 번, 병합 커밋 한 번) 같은 모양으로 실패해, 같은 테스트가 두 번 실패하면 추측 수정을 멈춘다는 규약대로 diagnosing-bugs를 따랐다. 앞 커밋은 같은 명령을 다시 쳐서 통과했다.
- **원인(결정적으로 재현했다).** 실패 출력의 기대값은 `outcome: null, reattach: run_1`(진행 중)이고 받은 값은 `outcome: finished, continueFrom: run_1`(끝남)이었다. 대화가 아니라 시험이 견줄 값(`saved`)을 끝난 상태가 저장되기 전에 찍은 것이다. 저장은 화면을 그린 뒤의 효과(`useConversation.ts`의 `useEffect`)가 하므로 끝난 출력이 화면에 보이는 순간과 저장되는 순간이 같지 않다. `cleanup()`이 효과를 밀어내며 저장이 끝난 상태로 바뀌어 불일치한다. 시험용으로 그 저장을 20ms 늦추자(임시 변경, 되돌렸다) 같은 단언 실패가 같은 출력으로 났고, 시험이 저장이 끝난 상태가 될 때까지 기다리게 고친 뒤에는 같은 지연에서도 통과했다.
- **재현하지 못한 것.** 이 시험 하나, 또는 파일 전체를 CPU 소모 프로세스 8개를 돌리며 각 10번 반복해도 실패하지 않았다(0/10, 0/10). 전체 실행에서만 나는 틈의 원인(크로미엄을 띄우는 스토리 프로젝트와 함께 도는 부하로 보이나 확인하지 않았다)은 모른다. 고친 뒤에도 같은 반복에서 0/10이었으나 고치기 전에도 0/10이었으므로 이 반복은 고쳤다는 증거가 아니다. 증거는 위 20ms 지연 시험의 빨강에서 초록뿐이다.
- **고친 것.** `saved`를 찍기 전에 `waitFor`로 저장 안에 `finished`가 들 때까지 기다린다. 제품 코드는 바꾸지 않았다. 같은 모양(`Object.entries(sessionStorage)`를 찍어 두고 나중에 견주는 시험)은 위젯에 이 하나뿐이다.

## PR 봇 둘째 회차(PR 684, 헤드 0685be3)

CI는 CodeRabbit의 건너뜀(`Review skipped: manual review required`)을 뺀 전부 SUCCESS였고(`wait_ci`는 종료 4, "CodeRabbit 리뷰가 요청되지 않았다"), CodeRabbit은 앞서 `@coderabbitai review`로 요청했으나 무료 한도에 걸려 리뷰가 없었다. claude-review는 Critical·Major 없이 Minor 셋과 Nit 하나를 냈다. 둘째 회차라 아무것도 고치지 않고 보류 이유를 PR 코멘트에 남겼다.

- **[Minor] `press`의 추상화 수준 섞임, [Minor] `settle`의 상태 전이 되풀이.** 동작 결함이 아니다. 새 창 갈래와 창 없이 부르는 갈래를 함수로 가르면 변이 표 19개를 다시 돌려야 하는 크기라 티켓 09로 넘긴다(아래 "다음").
- **[Minor] `LogoutWindow`·`LogoutNote` 이름 겹침.** 이미 09로 넘겼다(티켓 08 파일 메모의 "정리할 이름").
- **[Nit] `useLogout.ts` 머리 주석 길이.** 위 정리와 같은 때 줄인다.

## 검증 결과(셀프 리뷰 반영 뒤, 미커밋 작업 트리에서)

- 변이 표 `logout_mutations.toml`: 17개를 전부 돌려 16개가 기대대로 빨강이었고 변이 8만 초록이어서(위 "고친 것") 시험을 더한 뒤 변이 8만 다시 돌려 빨강을 봤다. 모든 변이를 되돌린 뒤 소스에 변이 잔재가 없음을 grep으로 확인했다. 이 소스를 겨누는 기존 변이 표 아홉(`approval`, `conversation`, `failures`, `storage`, `widget_app`, `login_screen`, `mode`, `notice`, `token_reuse`)은 `--check`만 쳐서 모두 0이었다. 표 전체를 돌리지는 않았다(`old` 원문이 깨지지 않았음만 봤다).
- `pnpm -C web verify`: 통과(반영 뒤). `uv run ruff check .`, `uv run ruff format --check .`: 통과.
- 위젯 e2e 전체: 48개 통과. 위젯 테스트 페이지 e2e: 41개 통과. `-m llm_widget`: 1개 통과(`uv run --env-file ../../../.env pytest -m llm_widget -q`). `pnpm -C web visual:widget`: 통과(스토리와 사진은 반영으로 바뀌지 않았다).
- 커밋 직전의 pytest, pyright 둘, lint-imports 같은 손으로 치는 다섯은 커밋이 부르는 pre-commit이 갈음한다.

## 처음 구현을 마쳤을 때의 검증(셀프 리뷰 전)

- 린트 `uv run ruff check .`, `uv run ruff format --check .`: 통과.
- `uv run python tools/run_checks.py`(1회차): pytest, pyright 둘, lint-imports, zizmor, check-instructions, check-type-escapes, check-notes, check-ticket, run-hooks 통과. `web-verify`가 스토리의 불리언 매개변수 린트 하나로 실패했다. 고친 뒤 `pnpm -C web verify`를 따로 쳐 통과했다(run_checks 전체를 다시 치지는 않았다. 새 세션의 커밋이 부르는 pre-commit이 갈음한다).
- 변이 표 `logout_mutations.toml`: 13개 모두 기대대로 빨강(기준선 초록, 소스에 변이 잔재 없음을 `git diff`와 grep으로 확인).
- 위젯 e2e 전체(`pnpm -C web/apps/widget exec playwright test`): 48개 통과.
- 위젯 테스트 페이지 e2e(`pnpm -C web/apps/portal exec playwright test`): 통과.
- `-m llm_widget`(`uv run --env-file ../../../.env pytest -m llm_widget -q`): 1개 통과, 5분 20초. LLM 토큰 합계 17,047(입력 16,785, 출력 262). 트레이스 2개, 모델 호출 4건.
- 사진 비교 `pnpm -C web visual:widget`: 처음에 7개가 정답이 없거나 달라 빨갰다(`signed-in`, `signed-in-long-name`은 단추가 생겨 바뀌었고 새 스토리 다섯은 정답 없음). `pnpm -C web visual:widget:update`로 정답을 다시 만들었다. 바뀐 파일은 기존 넷(`signed-in`·`signed-in-long-name`의 light·dark)과 새 열(`logout-failed`, `logout-in-progress`, `logout-unreceived`, `logout-window-blocked`, `logout-window-opened`의 light·dark)이다. 눈으로 본 것은 `signed-in-long-name-light`(이름이 말줄임으로 줄고 "로그아웃"은 그대로), `logout-failed-light`(danger 알림이 대화 끝에 선다), `logout-window-blocked-dark`(이름 줄 아래에 안내 줄과 링크)이다. 갱신 뒤 사진 비교를 다시 치지는 않았다.

## 인계 기록

- 제목을 `feature/08-logout-from-widget (인계함)`으로 바꿨다(바꾸기 전 제목은 `feature/08-logout-from-widget`).
- 백그라운드 작업은 모두 끝나 멈출 것이 없었다.
- 잠금 풀기: `git worktree unlock C:/project/agent/.claude/worktrees/08-logout-from-widget`을 쳤으나 자동 모드 분류기가 `Destructive or Unwanted Actions`로 거부했다. 다른 호출 모양으로 돌아가지 않았다. 새 세션의 `EnterWorktree(path)`가 `belongs to another running Claude Code session`으로 거부될 수 있다. 그러면 사람이 이 세션을 닫거나 위 명령을 직접 치면 된다.
- open-session을 부른다 2026-12-03T14:19:52Z
- 인계하지 못했다. 셀프 리뷰 직전에 `tools/open_session.ps1 -Action send` 호출을 분류기가 거부했고(Unsanctioned Communication), 새 세션은 생기지 않았다. 같은 호출을 다시 치지 않았고 다른 호출 모양으로 돌아가지도 않았다. 제목은 `feature/08-logout-from-widget`으로 되돌렸고, 이 세션이 셀프 리뷰부터 커밋까지 이었다.

## 회고

- **리뷰 반영이 변이 표의 한 줄을 조용히 비웠다.** 반영으로 시험이 모두 돌아온 신호로 판정을 일으키게 되자, 보관소 경로(`observe`)를 끊는 변이 8이 초록이 됐다. 시험을 고친 뒤에는 변이 표를 전부 다시 돌려야 한다(`--check`는 `old` 원문만 보고 빨강인지는 보지 않는다). 이번에는 17개 전부를 다시 돌려 잡았다. 같은 실수의 첫 회차라 대기열에 올리지 않는다.
- **인계가 두 번 막혔다.** `git worktree unlock`과 `open_session.ps1 -Action send`를 분류기가 거부했다. 거부를 우회하지 않고 이 세션이 이어 하는 쪽이 범위 안에서 가장 값싼 길이었다. 인계 계기(`hook_handoff`)가 컨텍스트 압축을 앞당기지 못해, 압축을 거치며 일지를 쓰는 순서가 뒤섞였다.

## 다음

- **다음 작업:** 티켓 09(이 일지의 티켓 파일 "이 티켓을 닫으며 09에 남기는 메모"를 먼저 읽는다). 이 티켓(08)의 PR 684는 이 일지와 함께 병합한다. 티켓 10은 이미 병합됐고(PR 683) 12는 나란히 돈다. 11은 08을 기다리다 이제 풀렸다.
- **09가 함께 할 정리(PR 봇 둘째 회차에서 넘긴 일):** `useLogout.ts`의 `press`를 새 창 갈래와 창 없이 부르는 갈래의 함수로 가르고, `settle`이 갈래마다 되풀이하는 상태 전이(`armed = null; stop(); setOpened("idle"); setNote(null)`)를 작은 함수 하나로 모으며, 머리 주석을 줄인다. 변이 표 `logout_mutations.toml` 19개를 다시 돌려 기대대로 빨강인지 본다. 이름 겹침(`LogoutWindow`·`LogoutNote`)은 티켓 파일 메모에 있다.
- **알아 둘 것:** 위젯 e2e·테스트 페이지 e2e·`llm_widget`·사진 비교는 반영 뒤에 모두 돌려 초록이다. `-m llm_local`은 이 변경이 `docs/constitution/operations.md` LLM 테스트의 범위(`src/agent_os/adapters/` 등 파이썬 경로)에 경로가 하나도 없어 돌리지 않았다. 변경은 `web/apps/widget`, `web/eslint*`, `.scratch`, `docs`에만 있다.

