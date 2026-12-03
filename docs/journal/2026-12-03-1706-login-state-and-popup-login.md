# 2026-12-03 (17:06) widget-login-state 티켓 07 로그인 상태 줄과 새 창 로그인

브랜치 `feature/07-login-state-and-popup-login`, 워크트리 `.claude/worktrees/07-login-state-and-popup-login`. 모델 Sonnet 5.5 / high. 티켓 04(PR 679)가 병합된 `origin/dev` 위에서 시작했다. 나란히 도는 두 세션 가운데 둘째이고, 첫째는 티켓 06이다(`tidy-checkouts`는 첫째 세션이 돈다). 이 일지는 구현과 아래 검증을 마치고 셀프 리뷰에 들어가기 전, 인계하며 쓴다. 커밋하지 않았고 `## 다음`은 쓰지 않았다. 새 세션이 같은 파일을 이어 쓰고 커밋한다.

## 사용자 프롬프트

원문은 세션 기록(`C:\Users\User\.claude\projects\C--project-agent--claude-worktrees-07-login-state-and-popup-login\aa540eb4-03ff-4608-92f8-9d0c7789b1e4.jsonl`)의 첫 메시지에 있다. 압축을 한 번 거쳐 이 일지에는 지시문의 칸만 옮긴다.

> 사용자: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 인자: .scratch/widget-login-state/issues/07-login-state-and-popup-login.md
>
> 다음 작업: 위젯이 로그인 상태 줄을 그리고 새 창으로 로그인한다
> 다음 단계: 구현
> 브랜치: feature/07-login-state-and-popup-login
> 모델: Sonnet 5.5 / high
> 읽을 것: docs/journal/2026-12-02-2240-overlay-menu-and-dark-mode-switch.md 의 "다음", 나란히 도는 티켓 06
> 이번 요청 범위: PR과 병합까지

이 일지가 쓰이기까지 다른 사용자 메시지는 없었다. 병합은 이 워크트리의 `next-session` `merge.md`("워크트리에서 병합할 때")를 따른다.

## 한 것

파일은 모두 `web/apps/widget/` 아래다.

- **줄과 화면 고르기.** `lib/login.ts`(`screenOf`, `isSignedInAnswer`, `asksAgainOnTouch`, 문구 상수). 화면은 마지막 토큰 답 하나로 정한다(열림 / 로그인함 / 잠김). `lib/keeper.ts`는 `createKeeper(channel, observe?)`로 답마다 관찰자를 부르고, `lib/connection.ts`의 `connect`가 그것을 넘긴다. `lib/resolve.ts`에 `loginUrl`, `loginLabel`, `loginPromptStyle`을 더하고 `modeSwitchOf`를 내보냈다(티켓 04 일지의 정리 후보를 함께 했다).
- **훅.** `useTokenWatch`가 `check`를 돌려주고, `useConversation`은 `receive`·`check`를 낸다. `signed-out`을 받으면 대화와 쓰던 글을 비운다. `useLoginWindow`는 누른 그 처리 안에서 `window.open`을 부르고(크기 없음), 든 토큰을 버려 한 번 묻고, 1초마다 `closed`를 본다.
- **화면.** `organisms/Login.tsx`(`LoginLine`, `LoginCard`, `LoginBar`, `LoginIntro`, 안내 글 `LoginNote`), `WidgetFrame`의 `onTouch`, `WidgetScreen`의 `login` 칸(`LoginGate`, 거절 알림, 로그인 주소 없음 알림), `ConnectedWidget`의 `last`·`denial` 상태.
- **시험.** `lib/login.test.ts`, `keeper.test.ts`(셋 더함), `resolve.test.ts`, `pages/WidgetLogin.test.tsx`(29), 하네스 `testing/loginWindow.ts`(가짜 `window.open`), 스토리 열둘과 `organisms/Login.stories.tsx`(판정 스토리 `DotInEightSets`), 사진 정답 스물한 장.
- **e2e.** `e2e/login-site.ts`(시험용 로그인 사이트: `/login`이 2초 뒤 `/login-done`으로 쿠키를 달고 창을 닫음, `/session`, `/login-answer.js`, `/login-site`, `/login-element`, `/popup-control`), `e2e/login.e2e.ts`(여덟), `e2e/site.ts`에 연결. 옛 동작을 재던 `element.e2e.ts`의 상태 답 사례를 로그인 전 화면 기준으로 고쳤다.
- **문서.** `EMBED.md`에 "로그인 상태" 절(+ "잰 것과 재지 못한 것")을 더하고 목차를 다시 매겼다. 01의 대조 목록에서 07이 맡은 자리(토큰 답의 꼴 표와 글, "새로 더할 절", 속성 문단의 로그인 값)를 모두 고쳤다.

## 결정과 고친 것

- **마지막 답 하나로 화면을 정한다.** 관찰자를 `keeper`에 두어 누가 물었든(마운트, 돌아온 신호, 단추, 질문) 같은 길로 마지막 답을 안다. 거절 알림(`denial`)은 마지막 답과 따로 든다. 새 `denied`가 와야 바뀌고 돌아온 신호의 답으로는 사라지지 않는다.
- **첫 답 전에는 줄을 세우지 않는다.** 로그인한 사람에게 "로그인하지 않음"이 잠깐 비치던 것을 시험이 집었다.
- **단추 안의 누름은 `onTouch`가 무시한다**(`data-login-press`). 안 그러면 단추 한 번에 물음이 둘(누름의 다시 묻기, 단추의 묻기)이 나갔다.
- **콘솔 기록.** `signed-out`·`denied`의 받은 답 꼴 기록은 그대로 남긴다(`answer.test.ts`가 본다). 거절 문장은 기록하지 않는다.
- **의도해서 바꾼 옛 시험.** `resolve.test.ts`, `WidgetToken.test.tsx`, `WidgetTokenReuse.test.tsx`는 티켓이 01의 "로그인 정보를 받지 못했습니다."를 새 화면으로 바꾸므로 기대를 고쳤다.
- **e2e에서 고친 것.** (1) 거절 알림을 `getByRole("alert")`로 찾으면 Next의 경로 안내 `alert`와 겹쳐 둘이 잡힌다. 문장으로 좁혔다(`denial()`). (2) `/login`이 열리자마자 쿠키를 달면 위젯의 첫 물음이 이미 로그인한 답을 받아 "새 창에서 …" 안내가 바로 걷힌다. 사람이 로그인을 마치는 시간을 흉내 내도록 2초 뒤에 쿠키를 달고 닫게 했다. (3) 로그인 주소가 없는 `signed-out`의 안내는 `alert`가 아니라 `status` 역할로 서서 문구로 찾는다.
- **사진 비교.** 새 사진만 스물한 장이고 기존 사진은 바뀌지 않았다. 눈으로 본 것은 `denied-anonymous-light`, `locked-card-dark`, `signed-in-long-name-light`이다. 거절 알림과 안내 래퍼는 `px-4 pt-4`로 맞췄다.

## 새로 잰 것(근거의 종류와 함께)

- **새 창이 팝업 차단에 막히지 않는다.** 커밋한 위젯 e2e(`web/apps/widget/e2e/login.e2e.ts`)가 Chromium에서 단언하고 통과했다. Playwright의 `--disable-popup-blocking`을 `ignoreDefaultArgs`로 뺀 브라우저에서 대조 사례(눌러 놓고 6초 뒤 `window.open`)가 데스크톱과 Pixel 7 에뮬레이션 모두 `null`을 받았고(JSON 보고의 annotations가 비었다. "재지 못함"이 없다), 같은 브라우저에서 위젯의 로그인 단추가 창을 열었다. 대조의 6초는 크롬의 일시 활성 5초(알려진 값, 재지 않았다)보다 길게 잡았다.
- **창이 닫히면 이름이 선다.** 같은 e2e가 두 임베드 방식 모두에서 Chromium으로 단언하고 통과했다.
- **재지 않은 것.** `visibilitychange`·`focus`·`pageshow`가 실제 브라우저에서 오는지(페이지 시험의 직접 낸 사건으로만 본다), 사람이 창을 닫는 경우, 실제 휴대폰 브라우저. `EMBED.md`에 적었다.

## 검증(아래는 이 세션이 그 명령을 돌려 출력에서 읽은 것)

- 단위·스토리: 위젯 단위 750, 스토리 64, `tsc`, `eslint`, `prettier --check`가 초록이었다(구현 도중 돌렸다).
- `uv run ruff check .`: 통과. `uv run ruff format --check .`: 2767개 이미 서식이 맞다.
- `uv run python tools/run_checks.py`: 종료 코드 0. `check-ticket`·`check-notes`·`lint-imports`·`zizmor`·`check-instructions`·`check-type-escapes`·`pyright`·`pyright-linux`·`run-hooks`·`pytest`(601.3초)·`web-verify`(633.2초)가 `Passed`였다. 이 한 바퀴는 아래 `element.e2e.ts` 수정과 EMBED.md의 표 한 줄 수정보다 앞선 작업 트리로 돌았다. 수정은 e2e 파일과 문서뿐이다.
- 위젯 e2e 전체: 40개 가운데 39개 통과·1개 실패(`element.e2e.ts`의 옛 상태 답 사례)였고, 사례를 고친 뒤 그 사례를 다시 돌려 통과했다. 로그인 e2e 여덟은 마지막 판에서 모두 통과했다.
- 위젯 테스트 페이지 e2e(`pnpm -C web/apps/portal exec playwright test`): 통과(`element.e2e.ts` 사례와 이어 돌린 명령의 종료 코드 0).
- `pnpm -C web visual:widget`: 정답을 다시 만든 뒤 64개 통과(2.5분).
- `sync-design-system` `확인`: 구현 도중 돌려 이어 갔다(새 세션은 첫 화면 코드 편집이면 훅이 다시 알린다).

## LLM 테스트

- `uv run --env-file ../../../.env pytest -m llm_widget -q`: 1개 통과, 237.33초. 출력의 합계는 LLM 토큰 17,047(입력 16,785, 출력 262), 트레이스 2개, 모델 호출 4건이다.
- `-m llm_portal`은 돌리지 않았다. 위젯 테스트 페이지의 앱 코드와 서버의 최종 사용자 경로는 건드리지 않았다. 로컬 모델 시험(`tools/llm_local.py`)도 병합 조건의 범위(서버·플러그인)에 닿지 않아 돌리지 않았다.

## 티켓·계획

- 티켓 07의 수용 기준을 모두 체크하고 `Status: done`으로 바꿨다. `uv run python tools/plan_table.py`는 출력 없이 끝났고 추적 파일을 바꾸지 않았다. 06, 08~12가 열려 있어 `**끝:**` 줄과 기능 단락은 아직 쓰지 않는다.

## 인계 (셀프 리뷰 직전)

컨텍스트가 인계 문턱(236,715 토큰)을 넘은 채 `셀프 리뷰 직전` 경계에 와서 `handoff.md`대로 넘긴다. 커밋하지 않은 변경이 워크트리에 있다(수정·미추적 전부). 새 세션은 셀프 리뷰(`/code-review`, 기준 `origin/dev`)부터 하고, 지적을 반영한 뒤 커밋·푸시·PR·병합까지 한다. 병합 전에 `origin/dev`의 티켓 06이 `ConnectedWidget.tsx`를 건드렸는지 `git diff --name-only HEAD...origin/dev`로 본다. 이 세션의 제목은 `feature/07-login-state-and-popup-login`이었고, 넘긴 뒤 `feature/07-login-state-and-popup-login (인계함)`이 된다. 지시문은 스크래치패드의 `handoff-07.txt`로 `open-session`에 넘겼다(내용은 위 "이어받을 상태"와 같다). 워크트리 잠금은 풀었다.

open-session을 부른다 2026-12-03T08:07:35Z

## 셀프 리뷰 (이어받은 세션, 2026-12-03 17:20쯤)

이어받은 세션의 첫 사용자 메시지는 `/implement`의 인자와 인계 지시문뿐이고 다른 사용자 메시지는 없었다. 범위: base `fd92a7db1`(= `origin/dev` 끝, 그 뒤 새 커밋 없음), 수정 18개, 새 소스 9개와 사진 21장, 커밋 0개. 표준 축은 sonnet·high, 명세 축은 세션 모델로 서브에이전트 둘을 병렬로 돌렸다.

**고친 것**

- 질문·결정·따라가기·다시 잇기·저장 되돌리기 길에서 받은 `signed-out`이 대화를 비우지 않고 "로그인 정보를 받지 못했습니다."를 교환에 남겼다(티켓 24·25째 줄 어긋남, `EMBED.md`의 `signed-out` 답이 오면 지운다는 문장이 그 길에서 거짓). `drivers.ts`의 `Authorized.no-token`에 `because: "unreadable" | "signed-out" | "denied"`를 두고(전엔 `stated: boolean`. 갈래를 고르는 불리언 칸이라 표준에도 걸렸다), `Session.signedOut()`을 더해 `useConversation`의 `signedOut`(대화·입력창·든 주체·저장을 비운다. `receive`와 같은 길)으로 잇는다. 질문을 보내다 `denied`를 받으면 `withdrawn` 행동으로 보낸 질문을 대화에서 빼고 `refuse("denied")`로 입력창에 돌려준다. 결정·따라가기의 `denied`는 옛 동작(알림)을 둔다.
- 시험 다섯을 더했다(`WidgetLogin.test.tsx`): 질문 중 `signed-out`, 저장한 대화가 있는 채 `signed-out`로 뜸, 질문 중 `denied`, 든 토큰이 있어도 단추가 버리고 다시 묻는다, 답을 기다리는 물음이 있을 때 여러 번 눌러도 새로 묻지 않는다. 변이로 빨강을 봤다: `because`를 모두 `unreadable`로 만들면 앞의 셋이 빨갛고, `renew`를 `use`로 바꾸면 넷째가, `check`가 늘 새 물음을 만들게 하면 다섯째가 빨갛다(다섯째는 처음에 변이에서도 초록이라 답을 풀어 준 뒤의 요청 수 단언을 더했다). 변이는 모두 되돌렸다.
- 낡은 주석: `lib/answer.ts`(상태 답을 그릴 화면이 없다는 서술 둘), `WidgetFrame.tsx`(로그인 상태 줄이 "더해지면"이라는 미래형), `login-site.ts`의 인용("새 창이 막히는지" → "잰 것과 재지 못한 것"), `login.e2e.ts`의 "크롬은 5초다"를 `EMBED.md`와 같은 어림(알려진 값, 재지 않음)으로, 거절 알림의 자리를 잘못 쓴 시험·스토리·e2e 제목 셋.
- 티켓이 08의 몫이라 한 `/logout` 끝점을 `login-site.ts`에서 뺐다(07의 시험은 쓰지 않았다).
- 첫 커밋 시도가 변이 표 검사에서 막혔다. 이번 커밋이 `WidgetScreen.tsx`(입력창의 `disabled` 줄)와 `ConnectedWidget.tsx`(`useChosenMode` 호출)와 `drivers.ts`(`no-token` 갈래)의 원문을 바꿔, 그 줄을 되돌리던 변이 넷이 원문을 찾지 못했다(`conversation_mutations.toml`, `widget_app_mutations.toml`, `mode_mutations.toml`, `token_answer_mutations.toml`). 원문과 바꿀 글을 현재 코드에 맞게 고쳤고, 토큰 답 변이는 시험이 `signed-out` 몫을 `WidgetLogin.test.tsx`로 옮겨 가 `expired 로 답하면` 시험으로 고른다. 네 변이를 번호로 돌려 모두 기대한 빨강을 냈고 `--check`로 원문이 한 번씩인 것을 봤다(`tools/mutate.py`).
- `EMBED.md`: 거절 알림은 줄 아래 대화 자리에 선다, 안내는 로그인한 토큰이 올 때까지 남는다, 팝업 차단 문장을 누른 뒤 6초 지나 연 창만 막힌다는 것을 본 것으로 좁혔다(커밋한 `web/apps/widget/e2e/login.e2e.ts`의 대조 사례가 단언하는 범위), 창 닫힘은 같은 e2e가 단언하고 다른 신호는 어림, "네 모양"은 셋, 로그인 주소 없는 `signed-out`은 줄이 없고 기록이 두 줄이다, `notice-required`가 이름을 들면 이름 줄이 선다, "사이트는 거절을 한 번 답한 뒤 다음 물음에는 거절 아닌 답을 낸다"(티켓 문서 항목), 이름 줄이 선 것이 `closed` 폴링의 일인지 돌아온 신호의 일인지는 e2e로 못 가른다.

**남긴 것(이유)**

- 팝업 차단 e2e가 대조가 막히지 않으면 annotation만 남기고 끝나는 것(표준 축 Major로 냈다): 티켓 52째 줄이 "대조 사례의 창이 막히지 않으면 그 사례는 재지 못한 것이고 그렇게 적는다"고 정했고, `.claude/rules/tests.md`의 `paths`는 `tests/**`(파이썬)라 web e2e에 걸리지 않는다. 이번 실행에서는 annotation이 비었다.
- `ConnectedWidget`이 로그인 화면 모델(줄·카드·알림) 약 50줄을 짓는 것과 `locked` 판정이 `ConnectedWidget`·`WidgetScreen`에 나뉜 것(Divergent Change·Duplicated Code, Minor), `LoginWindow` 이름과 `window` 매개변수가 전역을 가리는 것(Mysterious Name, Minor), `data-login-press` 문자열이 `Login.tsx` 넷과 `WidgetScreen`에 퍼진 것(Nit), `Login.stories.tsx`의 점 색 값(Nit, 같은 값을 판정 스토리 SignedInDot이 맞댄다), `WidgetFrame`이 처리기(`onTouch`)를 받는 것(Minor): 모두 티켓 09가 `expired`를 같은 규칙에 더할 때 그 자리가 다시 열리므로 그때 합치는 것이 값싸다. 회고 후보로 둔다. 이 세션은 대기열 항목을 만들지 않았다.
- `asksAgainOnTouch`가 `signed-out`만 다시 묻는 것(명세 축 c8): 의도다. 거절은 사이트가 한 번만 답한다고 `lib/login.ts`의 독스트링과 티켓 39째 줄이 정했다.
- 첫 답 전에 줄을 세우지 않는 것(명세 축 범위 넘침): 로그인한 사람에게 "로그인하지 않음"이 비치는 것을 시험이 집었고 `EMBED.md`에 적혀 있다. 유지한다.
- e2e의 로그인 페이지가 "누르면 쿠키를 심고 닫는" 대신 2초 타이머이고 `signed-out` 스위치가 없는 것(a5): 위 "e2e에서 고친 것"의 결정이다. 쿠키 없는 사람이 곧 `signed-out`이라 스위치 없이 세 모양의 사례가 선다.

**PR 직전 리뷰에 밀 주장(이 세션이 새로 쓴 사실 문장, 원문)**

- `EMBED.md`: "`signed-out` 답이 오면 그 자리의 대화와 쓰던 글과 저장한 대화를 지운다. 뜰 때와 돌아온 신호의 물음이든, 질문·결정을 보내려고 물은 때든 같다."
- `EMBED.md`: "질문을 보내려고 물은 때 거절을 받으면 그 질문은 대화에서 빠져 입력창으로 돌아온다."
- `EMBED.md`: "누른 뒤 6초를 기다려 연 창이 막히는 것만 쟀고, 그보다 짧은 비동기 뒤에는 막히지 않을 수도 있다."
- `EMBED.md`: "창을 연 뒤 로그인한 사람의 토큰이 올 때까지 … 안내가 서고(창이 닫힌 뒤에도 남는다)".
- `EMBED.md`: "`notice-required`에 `signedIn`이나 `name`이 들어 있으면 위의 알림과 함께 위쪽 띠 아래 줄에 이름이 선다."

**다시 돌린 명령**

- 위젯 페이지·단위 시험 전체(`vitest --project widget-pages --project node apps/widget`): 35개 파일 767개 통과. `eslint --max-warnings 0 apps/widget`, `tsc --noEmit`(위젯): 출력 없이 통과. `prettier --write apps/widget`로 `drivers.ts`와 `EMBED.md`를 정리했다.
- 위젯 e2e 전체(`pnpm -C web/apps/widget exec playwright test`): 40개 통과(1.6분, 종료 코드 0). 로그인 e2e 여덟은 따로도 통과했다.
- 사진 비교와 `-m llm_widget`은 다시 돌리지 않았다. 고친 것은 화면 코드가 아니라 `signed-out`·`denied`를 질문 중에 받는 길과 주석·문서·시험 이름뿐이라 그려지는 화면(스토리)이 바뀌지 않았다. 스토리 파일은 주석 한 줄만 고쳤다.
- `sync-design-system 확인`(이 세션): 결과 `clean`, 결정 `continue`.

## PR 직전 리뷰 (CodeRabbit CLI)

CLI는 `Seat: not assigned`(Plan: Free)에서도 `review_completed`까지 돌았다. `--dir web/apps/widget`으로 좁혔고 지적은 6건(유효 4, 오탐 2)이다. `web/packages/*`와 루트 직속 파일은 보지 못했다. 코드를 읽어 판정한 것이고 지적마다 근거를 코드에서 다시 열었다.

**고친 것**

- 뜰 때 거절(`denied`)을 받으면 저장한 대화가 지워진다(Major, 이 PR이 만든 퇴행): `restore`가 저장한 묶음을 먼저 들어 두고 `denied`를 `ready`로 풀자, 저장 효과가 든 묶음과 빈 대화로 저장을 덮어(빈 대화를 저장하면 키가 지워졌다) 같은 사람의 저장이 사라졌다. 거절은 누구인지 말하지 않으므로 저장을 지우지 않는다. `Session.hold`가 `null`을 받게 하고 `denied`면 묶음을 놓아 저장 효과가 그냥 지나가게 했다. 시험은 고치기 전 코드에서 빨간 것(저장이 `[]`가 됨)을 먼저 봤다. `EMBED.md`에 뜰 때 거절을 받아도 저장한 대화는 그대로라고 적었다.
- 실패한 교환의 "다시 보내기"가 거절 알림을 걷지 않는다(Minor): `onRetry={send}`가 `setDenial(null)`을 건너뛰어 `EMBED.md`의 질문을 보낼 때 걷힌다는 문장과 어긋났다. 한 줄로 고쳤고 시험이 고침을 되돌리면 알림이 남아 빨갛다.
- 두 고침의 변이는 `.scratch/widget-login-state/probes/login_screen_mutations.toml`에 있고 `tools/mutate.py`로 둘 다 기대한 빨강을 봤다.

**남긴 것과 이유**

- 연결이 바뀐 뒤 앞 연결의 늦은 답이 새 연결의 화면을 덮을 수 있다(`ConnectedWidget`의 `observe`가 연결 사이에 공유됨, `useLoginWindow`의 `renew()` 답이 바뀐 연결의 `receive`로 감)(Minor 둘, 뿌리가 같다): 값 파일을 다시 받아 길이 바뀌는 드문 길에서만 나고, 고치려면 연결마다 닫히는 관찰자와 현재 연결 견줌을 연결 생애 주기에 넣어야 해 값이 작지 않다. 티켓 09가 `expired`를 같은 규칙에 더하며 이 자리를 다시 열므로 그때 합친다. 일지 "다음"에 적는다.
- `EMBED.md` 178행의 반례 후보(보류): 질문이 물음을 같이 쓰다(`claimed`) "새 대화"로 일이 끊기면 `signedOut()`이 중단 가드에 막혀 쓰던 글과 든 묶음이 남는다. 코드로 경로는 확인했고 시험으로 재현하지는 않았다. 해는 쓰던 글이 남는 것이라 작아 고치지 않고 `EMBED.md`의 그 문장을 좁혀 "코드를 읽어 본 것이고 시험으로 재지 않았다"고 적었다.
- `window.open(url, "_blank")`가 `closed` 폴링 때문에 noopener를 줄 수 없고, 로그인 페이지가 COOP를 걸면 `closed`가 일찍 참이 될 수 있다(보류): 로그인 페이지가 COOP를 걸었을 때를 재 보지 않았다. 주소는 `isAcceptedAddress`가 https와 localhost만 받아 `javascript:`는 막히고 링크는 `rel="noopener"`다. 재지 못한 것으로 `EMBED.md`의 "잰 것과 재지 못한 것"에 한 문장을 더했다(그 정책이 걸리면 `closed`가 일찍 참이 된다는 것은 알려진 동작을 따른 어림이라고 적었다).
- 지난 답이 `signed-out`이면 창 포커스만으로 쓰던 글이 지워지는 것(보류): 명세대로의 동작이다.
- 오탐 둘: `WidgetScreen.tsx:237`이 `denied`가 `restore`를 `unauthorized`로 남긴다고 한 것은 코드(`drivers.ts`)가 `denied`를 `ready`로 풀어 근거가 없다(위 저장 덮어쓰기와는 별개로 유효했다). `keeper.ts`의 `observe`가 던져 `tail`이 막힌다는 지적은 지금 관찰자가 `setLast`와 `setDenial`뿐이라 던지지 않는다.
- 보안: 타이머 중복·누수 없음, `token`·`name`·거절 문장은 `console.error`나 이벤트에 실리지 않음, 로그인 주소는 https·localhost만 받음.

**다시 돌린 명령**

- 위젯 단위·페이지 시험 전체(`vitest --project widget-pages --project node apps/widget`): 35개 파일 769개 통과(시험 둘을 더했다). `eslint --max-warnings 0`(고친 파일), `tsc --noEmit`(위젯), `prettier --check`: 출력 없이 통과.
- 위젯 e2e와 사진 비교는 다시 돌리지 않았다. 고친 것은 되돌리기와 "다시 보내기" 처리기의 상태 한 줄씩이라 그려지는 화면(스토리)이 바뀌지 않았다. 커밋의 pre-commit이 린트·타입·변이 표 검사를 돌린다.

## 회고

후보 일곱을 냈다. 승인 둘(대기열 항목 셋에 회차를 더함), 기각 다섯, 넘김 없음. 둘 다 5회차에 못 미쳐 이 세션에서 반영하지 않는다. 사용자에게 묻지 않았다.

**승인(회차로 센다)**

- 낡은 변이 표 원문이 병렬 검사 612.5초가 모두 `Passed`인 뒤에야 `check-mutations`에 걸렸다. 위젯 소스 몇 줄(입력창의 `disabled` 줄, `useChosenMode` 호출, `drivers.ts`의 `no-token` 갈래)을 바꾸고도 그 줄을 되돌리던 다른 기능의 변이 표 넷을 미리 `mutate.py --check`로 보지 않았다. 값싼 검사가 늦게 도는 순서와 표를 미리 보지 않는 것이 한 사건이라 두 항목에 한 회차씩 더했다. `precommit-cheap-checks-after-slow` 4회차, `mutation-table-checked-late` 3회차. 처방은 앞의 것이 훅 순서 바꾸기이고 뒤의 것이 표를 부르기 전의 `--check` 지침 한 줄이다(뒤의 것은 더하는 것이라 5회차에 반영한다). 항목 찾기는 `--search mutate.*--staged`, `변이.*표.*원문`, `check-mutations`로 했고 열린 둘과 닫힌 항목들이 걸렸으며 같은 처방을 든 열린 항목에 더했다.
- `커밋 뒤` 인계 계기가 커밋이 백그라운드로 pre-commit을 도는 중에 와서, 결과를 보기 전에 `handoff.md`를 열었다. `handoff-trigger-before-background-commit-ends` 26회차.

**기각**

- 셀프 리뷰가 낸 Major(`signed-out`·`denied`가 질문·결정·다시 잇기·저장 되돌리기 길에서 로그인 화면으로 가지 않았다): 리뷰가 잡도록 둔 기준이고 리뷰가 제 몫을 했다.
- PR 직전 CLI가 낸 Major(뜰 때 거절을 받으면 저장한 대화가 지워진다)와 Minor: 리뷰의 몫이다. 이 세션이 만든 퇴행이지만 리뷰가 PR을 열기 전에 잡았다.
- 일지에 쓴 "이미 `EMBED.md`에 있다"가 거짓이었던 것(COOP 문장이 없었다): 같은 세션이 근거를 grep해 고쳤고 `code-review` 6단계 1이 이미 근거를 끝까지 열고 쓰라고 한다. 새 사건이 아니라 그 지침의 어김을 스스로 잡은 것이다.
- `merge.md` 전체(약 2.3만 자)를 읽어 큰 결과 알림이 온 것: 알림 훅이 그 자리에서 알렸다.
- 일지의 따옴표 인용 둘이 `check-quotes` 경고에 걸린 것: 그 검사가 알렸고 따옴표를 떼어 고쳤다.

**만료**: `uv run python tools/queue_open_rows.py`와 `--ref origin/dev` 두 출력 모두 만료할 항목이 없다.

## 다음

- 티켓 06(`06-notice-gate-and-line.md`)은 나란히 도는 다른 세션이 맡는다. 같은 파일(`ConnectedWidget.tsx`, `WidgetScreen.tsx`, `drivers.ts`, `keeper.ts`, `answer.ts`, `EMBED.md`, 변이 표 `mode_mutations.toml` 등)을 고치므로, 이 PR이 먼저 병합되면 06 세션이 기준 브랜치를 합치며 글자 충돌을 푼다. 변이 표(`token_answer_mutations.toml`, `mode_mutations.toml`, `conversation_mutations.toml`, `widget_app_mutations.toml`)의 원문이 이 PR로 한 번씩 바뀌었으므로, 합친 뒤 `uv run python tools/mutate.py --check <표>`로 원문이 한 번씩인지 먼저 본다(`mutation-table-checked-late`).
- 이 PR이 병합되면 티켓 08(`08-logout-from-widget.md`, 07을 기다린다)이 풀린다. 10은 06을, 09는 06·07·10을, 11은 04·07·08을, 12는 06을 기다린다(각 티켓의 Blocked by). 08은 이 PR이 둔 이름 줄과 시험용 사이트(`e2e/login-site.ts`에서 `/logout` 끝점을 08의 몫으로 뺐다)를 쓴다.
- 티켓 09가 `expired`를 같은 규칙에 더하며 이 PR이 남긴 자리를 다시 연다. 그때 함께 본다: (1) 연결이 바뀐 뒤 앞 연결의 늦은 답이 새 연결의 화면을 덮는 길(`ConnectedWidget`의 `observe`가 연결 사이에 공유되고 `useLoginWindow`의 `renew()` 답이 바뀐 연결의 `receive`로 간다. PR 직전 CLI의 Minor 둘, 일지 "PR 직전 리뷰"), (2) `ConnectedWidget`이 로그인 화면 모델 약 50줄을 짓는 것과 `locked` 판정이 `ConnectedWidget`·`WidgetScreen`에 나뉜 것, (3) `LoginWindow` 이름과 `window` 매개변수의 겹침, `data-login-press` 문자열이 퍼진 것(셀프 리뷰의 Minor·Nit).
- 열린 문제(재지 않았다): 질문이 물음의 답을 기다리다 "새 대화"로 끊기면 `signed-out`의 지우기가 일어나지 않아 쓰던 글과 든 묶음이 남는다(`EMBED.md` 178행 근처에 읽어서 본 것으로 적었다). 로그인 페이지가 `Cross-Origin-Opener-Policy`를 걸었을 때 `closed`가 일찍 참이 되는지도 재지 않았다(`EMBED.md` "잰 것과 재지 못한 것").
- 대기열: `precommit-cheap-checks-after-slow` 4회차, `mutation-table-checked-late` 3회차, `handoff-trigger-before-background-commit-ends` 26회차를 더했다. 5회차에 닿은 것은 없다.

## 인계 (커밋 뒤)

컨텍스트가 인계 문턱(361,863 토큰)을 넘은 채 `커밋 뒤` 경계에 와서 `handoff.md`대로 넘긴다. 커밋은 둘이고(`4047dd505` 티켓 07 구현, `3575819dc` PR 직전 리뷰 반영) 둘 다 pre-commit을 지났다. 앞의 것은 푸시했고 뒤의 것은 아직 푸시하지 않았다. PR은 아직 열지 않았다. PR 직전 CodeRabbit CLI 리뷰는 이 세션이 돌렸다(위 "PR 직전 리뷰"): PR 체크리스트의 그 줄에 `CLI 돌았음, Seat: not assigned(Plan: Free), review_completed, --dir web/apps/widget, 지적 6건(유효 4·오탐 2), 고친 것과 남긴 것은 일지`를 옮긴다. 회고와 "다음"은 위에 썼다.

남은 일: 푸시, PR 열기(제목 접두 `feat:`, 올릴 때 운영자가 손댈 것 없음이라 느낌표 없음, 본문은 PR 서식을 채운다), 앱의 PR 감시 붙이기(`get_status`, 없으면 `bind_pr`), `merge.md` 2의 봇 회차(첫 `@coderabbitai review` 코멘트는 새 세션이 남긴다), 병합 전 `git diff --name-only HEAD...origin/dev`(티켓 06이 같은 파일을 먼저 병합했는지), 병합은 `merge.md`의 "워크트리에서 병합할 때". 병합 뒤 티켓 07은 이미 `done`이고 `**끝:**` 줄과 기능 단락은 쓰지 않는다(06, 08~12가 열려 있다).

이 세션의 제목은 `feature/07-login-state-and-popup-login`이었고, 넘긴 뒤 `feature/07-login-state-and-popup-login (인계함)`이 된다. 지시문은 스크래치패드의 `handoff-07b.txt`로 `open-session`에 넘긴다(내용은 위 "이어받을 상태"와 같다). 워크트리 잠금은 풀었다.

open-session을 부른다 2026-12-03T09:36:02Z

## PR 열기와 첫 봇 회차 (세 번째 세션, 2026-12-03 18:50쯤)

세 번째 세션이 이어받았다. 사용자 메시지는 인계 지시문뿐이다. 푸시하고 PR 680을 열었다(제목 `feat:`, 느낌표 없음). 앱의 PR 감시를 붙이고 `@coderabbitai review`를 남겼다.

- claude-review 첫 회차(Minor 셋, Nit 하나)에서 둘을 고쳤다. 기존 길 주석이 `connection`의 `useMemo`에서 떨어진 것을 `useMemo` 바로 위로 되돌렸고, `drivers.ts`의 `"unreadable" | "signed-out" | "denied"`가 두 곳에 되풀이되던 것을 이름 붙인 타입 `NoTokenBecause` 하나로 모았다.
- 보류한 것: 로그인 화면 모델을 `ConnectedWidget`에서 훅이나 `lib/login.ts`로 빼는 일은 위 "다음"의 (2)와 같고 티켓 09가 같은 자리를 열 때 합친다. `useLatest` 훅은 같은 패턴이 둘뿐이라(Nit) 세 번째가 생길 때 묶는다.
- `sync-design-system 확인`(이 세션): 결과 `clean`, 결정 `continue`.
