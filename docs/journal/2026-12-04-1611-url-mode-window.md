# 2026-12-04 (16:11) widget-login-state 티켓 11 URL 방식의 창

브랜치 `feature/11-url-mode-window`, 워크트리 `.claude/worktrees/11-url-mode-window`. 모델 Sonnet 5.5 / high. 티켓 06·07·08·10이 병합된 `origin/dev`(`a882bcffe`) 위에서 시작했다. 나란히 도는 티켓은 09와 12다. 구현, 셀프 리뷰와 반영, 검증, 커밋까지 이 세션이 마쳤다(범위는 구현·리뷰·커밋까지다. PR과 병합은 하지 않았다).

## 사용자 프롬프트

원문은 세션 기록(`C:\Users\User\.claude\projects\C--project-agent--claude-worktrees-11-url-mode-window\f390952b-5fd3-434b-9e00-e0ae2d20574f.jsonl`)의 첫 메시지에 있다. 압축을 한 번 거쳐 이 일지에는 지시문의 칸만 옮긴다.

> 사용자: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 인자: .scratch/widget-login-state/issues/11-url-mode-window.md
>
> 어디서: 새 세션. EnterWorktree(name은 11-url-mode-window)
> 시작 프롬프트: /implement .scratch/widget-login-state/issues/11-url-mode-window.md
> 브랜치: feature/11-url-mode-window
> 모델: Sonnet 5.5 / high
> 나란히 도는 티켓: 09-expiry-notice-and-restored-question (함께 고칠 수 있는 파일은 토큰 통로 `web/apps/widget/lib/token.ts`, `ConnectedWidget.tsx`, 시험 하네스, 시험용 사이트, `EMBED.md`)
> 이번 요청 범위: 구현·리뷰·커밋까지

이 일지가 쓰이기까지 다른 사용자 메시지는 없었다. PR은 이번 범위가 아니다. 사용자가 `/git-pr`로 연다. 병합이 필요해지면 이 워크트리의 `next-session` `merge.md`("워크트리에서 병합할 때")를 Read로 열어 따른다.

## 한 것

파일은 `web/apps/widget/` 아래다(따로 적은 것 빼고).

- **묻는 상대를 고르는 길.** `lib/token.ts`. `window.parent === window`이면 URL 방식이라 `window.opener`에, 아니면 iframe 방식이라 부모 창에 묻는다. 다른 출처의 창은 `instanceof Window`가 거짓이라 `postMessage`와 `closed` 두 칸으로 창인지 본다(`isWindow`). 연 창이 없거나 닫혔으면 묻지 않고, 연 창이 있는데 10초 안에 답이 없을 때도 `no-opener`로 돌려준다. 받는 쪽은 보낸 창이 묻는 상대인 답만 받는다.
- **받지 못한 답의 새 갈래.** `lib/answer.ts`에 `{ kind: "no-opener" }`. `lib/logout.ts`의 `judgeLogout`이 이것을 `unreceived`(판정하지 않음)로 센다. `lib/login.ts`에 문장과 입력창 안내(`이 창을 연 페이지에서 다시 열어 주세요.`, `이 창에서는 더 질문할 수 없습니다`). `lib/resolve.ts`는 `tabTitle`(없으면 null)을 합친다.
- **화면.** `ConnectedWidget`이 `openerGone` 상태를 들고(한 번 서면 길이 바뀔 때까지 그대로이고 `last`를 바꾸지 않아 줄은 앞서 받은 답대로 남는다), 줄은 `frozen`으로 한꺼번에 막고 "새 대화"와 보내기를 막는다. `WidgetScreen`은 대화 끝에 경고 알림을 세우고 입력창을 막고 안내 문구를 바꾼다. `organisms/Login.tsx`의 줄은 `frozen` 하나로 단추를 막는다. `WidgetPage`는 문서 제목을 탭 제목으로 한다.
- **창의 모양.** `templates/WidgetFrame.tsx`의 `shape="window"`. 그림자와 둥근 모서리가 없고 폭 480px 가운데 열로 서며, 창이 481px 이상일 때만 양옆에 경계선을 둔다(`styles/widget.css`의 컨테이너 쿼리). 스토리는 작은 틀을 넓은 화면 안에 두므로 화면 폭이 아니라 열을 감싼 요소의 폭으로 재야 해서 미디어 쿼리가 아니라 컨테이너 쿼리다.
- **하네스.** `testing/site.ts`의 `useFrameParent`, `useOpenedWindow`, `resetSite`. jsdom에서 `window.parent`와 `window.opener`를 `Object.defineProperty`로 바꿀 수 있어(손으로 봤다) 모듈에 시험용 이음매를 두지 않았다. 가짜 사이트의 창은 숨긴 iframe의 `contentWindow`이고 `postMessage`를 덮어 `sent`에 적는다. 노드 프로젝트 시험도 이 파일을 import하므로 `window`가 있을 때만 원래 값을 읽는다.
- **시험.** 새 `components/pages/WidgetUrlWindow.test.tsx` 18개. `lib/resolve.test.ts`에 탭 제목 시험. `web/packages/e2e-stack/src/token.ts`의 `signToken`이 수명을 받고(`token.test.ts`에 시험).
- **스토리와 사진.** `NoOpenerAfterClosed`, `NoOpenerOpenedDirectly`(mk-11a, 창 전체 폭 420), `WindowWide`(mk-11b, 폭 1100), `WindowFirstScreen`(sa-07, 폭 420, 예시 질문과 문의 링크), `WindowNarrow`(폭 320, 경계선 없음). 새 사진 10장, 기존 사진은 바뀌지 않았다.
- **e2e.** `e2e/login-site.ts`에 `/login-open`(단추를 누르면 위젯 주소를 `window.open`으로 열고 토큰 물음에 `/login-answer.js`의 답을 돌려준다)과 `/session?lifetime=`. `e2e/login.e2e.ts`에 URL 방식 셋(연 페이지에 물어 질문이 나감, 로그인 단추로 로그인하고 돌아오면 이름 줄, 연 페이지를 닫은 뒤 토큰이 끝나면 문장). `web/packages/e2e-standalone/e2e/deployment.e2e.ts`에 프록시를 거친 `/widget` 응답에 `Cross-Origin-Opener-Policy`가 없는 사례.
- **실제 모델 시험.** `tests/test_widget_llm.py`와 `e2e/calc-window.llm.ts`. 한 번에 에이전트 하나만 돌리는 래퍼라 URL 방식 calc 사례는 따로 한 번 돈다.
- **문서.** `EMBED.md`의 "두 방식"을 세 방식으로, URL 방식 절(주소, 묻는 상대와 받는 조건, 사이트가 지킬 것 넷, 연결이 서는 조건 셋과 근거의 종류, 물을 곳이 없을 때의 화면, 예시 코드), 공개 표면 목록, "고른 값이 방식마다 어디에 남는지"의 URL 방식 줄. 01의 대조 목록에서 이 티켓에 걸린 자리를 고쳤다. 루트 `README.md`의 위젯 줄도 URL 방식을 말하게 했다.
- **변이 표.** `.scratch/widget-login-state/probes/url_window_mutations.toml` 10개.

## 결정과 고친 것

- **창이 닫혔는지는 모드가 열려 있을 때만 본다.** iframe 방식의 부모 창은 `closed`를 보지 않는다. 판정은 `asked()`가 `{mode, window}`로 돌려주고 `requestToken`이 모드를 보고 가른다.
- **e2e의 토큰 수명.** 위젯은 만료 10초 전부터 토큰이 끝난 것으로 본다. 수명 12초 토큰은 받은 뒤 약 2초 뒤 끝나서, 연 페이지를 닫고 토큰이 끝나면 문장이 서는 사례를 길게 기다리지 않고 잰다.
- **COOP 확인.** 앱의 코드에는 그 머리가 없었다(`web/apps/widget`, `deploy/standalone/proxy/site.conf`에서 Grep했다). 단독 배포의 프록시를 거친 응답에 없는 것을 e2e 사례로 고정했다(200과 `text/html`도 같이 봐서 엉뚱한 응답으로 통과하지 않게 한다).
- **린트에서 고친 것.** 스토리의 `column === undefined` 비교가 `no-unnecessary-condition`에 걸렸다(`querySelector`는 `Element | null`이다).
- **전체 러너에서 나온 흔들림 둘.** (1) `tests/tools/test_probe_kit.py::test_배출은_줄이_계속_와도_제한_시간에_끝난다`가 전체 러너(948초)에서 한 번 실패했고(자식 파이썬이 0.5초 안에 첫 줄을 내지 못했다) 단독으로는 15개가 모두 통과했다. 위젯과 무관하다. (2) 위젯 e2e `widget.e2e.ts:348`과 단독 배포 e2e `deployment.e2e.ts:96`(`/portal/sites/preview/token`의 401)이 여러 명령이 함께 돌 때 한 번씩 실패했고 단독으로 다시 돌리면 통과했다. 원인은 확인하지 못했다(부하로 보인다). (3) 커밋의 사전 검사 첫 판에서 `tests/tools/test_hook_push_behind_main.py`의 시간 제한 시험과 `tests/tools/test_rerun_runner.py`의 동시 회차 시험이 실패했고, 두 파일을 단독으로 돌리자 143개가 모두 통과했다(손으로 봤다). 둘째 판에서는 pytest가 통과했고 web 검사에서 `WidgetNotice.test.tsx`의 "site 가 없는 위젯" 시험이 한 번 빨갰다. 그 시험은 알림이 보인 직후 기다림 없이 `console.error` 기록을 확인하는데, 기록은 효과(effect) 안에서 남는다. 단독으로는 17개가 통과했다. 이 변경이 그 효과를 바꾸지 않았고, 바로 위의 형제 시험처럼 `waitFor`를 씌워 고쳤다(이 변경이 건드리지 않은 시험 파일의 한 줄이다).

## 셀프 리뷰(`code-review`)

기준은 `origin/dev`(`a882bcffe`), 변경 파일 25개, 미추적 11개(사진 8장 포함), 커밋 0개. 표준 축(sonnet, high)과 명세 축이 지적했고 근거를 코드와 설계 문서에서 확인한 뒤 판정했다.

**고친 것**

- **iframe 시험이 연 창이 없는 채 돌았다(표준 Major).** `useFrameParent()`가 `opener`를 null로 덮어써서, "연 창이 있어도 부모 창에 묻는다" 시험은 연 창이 처음부터 없었다. 부른 순서를 바꿨다. 이 때문에 변이 2(`window.opener !== null`)가 다른 시험 덕에만 빨갰고, 고친 뒤에는 이 시험도 변이 2에 빨갛다(손으로 돌려 봤다).
- **`sa-07` 스토리가 설계와 달랐다(명세 Major).** 설계 `sa-07`은 URL 방식의 창 420×680에서 둘 다 고른 사이트의 로그인 뒤 첫 화면(예시 질문과 문의 링크)을 그린 것이다. 첫 판의 `WindowNarrow`는 이름만 그렇게 달았다. `WindowFirstScreen`을 새로 더하고 `WindowNarrow`의 주석에서 `sa-07`을 걷었다. `mk-11a`의 두 스토리도 떠 있는 틀이었어서 `shape="window"`와 폭 420으로 고쳤다.
- **`EMBED.md`의 로그아웃 판정 표(표준 Major).** 새로 받지 못한 답 행이 모든 경우에 두 알림을 보인다고 적었다. URL 방식에서 물을 곳이 없으면 그 알림 대신 문장이 선다는 문장을 더했다.
- **`EMBED.md`의 단정 둘.** "토큰을 받는 한 줄만 바꿨다"는 틀렸다(답을 싣는 줄도 다르다). "같은 모양"으로 고치고 글자 그대로 돌린 것이 아니라고 적었다. 티켓의 해당 항목에도 같은 단서를 달았다. "로그인과 로그아웃은 다른 방식과 같다"에는 URL 방식으로는 재지 않았다는 단서를, 표에 없는 "URL 방식의 줄"은 표에 줄이 따로 없다는 말로, `"*"`로 보내면 토큰이 옮겨 간 페이지로 갈 수 있다는 문장에는 어림이고 재지 않았다는 표시를 달았다.
- **남은 "두 방식".** `login-site.ts`, `login.e2e.ts`의 머리, `lib/answer.ts`의 머리, 루트 `README.md`. 나머지 "두 임베드"는 페이지 안 방식과 iframe 페이지라는 진입점 둘을 말하는 것이라 맞다.
- **중복과 이름.** `shape`의 `"floating" | "window"`를 `WidgetShape` 하나로 묶었다(`WidgetFrame`에서 내보낸다). `testing/site.ts`의 창 이름 합집합을 `SiteWindowName`으로. `WidgetFrame`의 창 모양이 클래스 문자열 뒤에 공백을 남기던 것을 배열로 고쳤다. `WidgetScreen`에서 로그아웃 알림의 주석이 문장 알림 앞에 떨어져 있던 것을 제자리로 돌렸다. `ConnectedWidget`이 로그인 단추에 주는 `disabled`는 줄 밖의 안내 단추가 읽는 값이라는 주석을 달았다.
- **변이 9가 초록이었다.** 보내기를 막는 값에서 `openerGone`을 빼도 시험이 모두 통과했다. 입력창은 따로 막혀 있지만 이 값은 실패한 교환의 "다시 보내기"도 막는다. 시험 "앞서 실패한 교환의 '다시 보내기'도 문장이 선 뒤에는 쓸 수 없다"를 더해 변이 9가 빨간 것을 봤다.

**남긴 것과 이유**

- **jsdom 시험이 클래스 글자(`max-w-panel`, `shadow-float`, `rounded-l`)를 단언한다(표준 Minor).** jsdom은 CSS를 계산하지 못해 클래스 글자가 jsdom이 볼 수 있는 전부다. 계산값은 스토리(`WindowWide`, `WindowNarrow`)가 본다.
- **프록시를 거친 주소에서 위젯의 실제 코드가 연 페이지와 메시지를 주고받는지(명세 Minor).** 명세 문장(`spec.md` 309, 367)은 e2e가 본다고 쓰지만 이 티켓의 체크리스트는 응답 머리 사례만 요구한다. `EMBED.md`의 "재지 않은 것"이 그렇게 적었다. 이 티켓의 요구를 넘기지 않으려 이번에 더하지 않았다.
- **`LoginButton.disabled`와 `frozen`의 막는 길 둘(표준 Minor).** 줄 안은 `frozen`이고 줄 밖의 안내 단추(카드, 막대, 소개)는 `disabled`다. 합치면 07과 08과 10과 11이 모두 건드리는 `Login.tsx`를 크게 고쳐야 해서 주석으로 구분만 남겼다.
- **`isWindow`의 단위 경계 입력.** 직접 돌려 보지는 않았고 코드를 읽어 확인했다. 다른 출처 창이 지나는 길은 브라우저 e2e가 지난다.

**밀 주장(PR 직전 리뷰가 겨냥할 새 문장)**

- `EMBED.md`: "`"*"`로 보내면 그 사이에 창이 다른 페이지로 옮겨졌을 때 토큰이 그 페이지로 갈 수 있다(`postMessage`의 알려진 동작에서 끌어낸 어림이고 재지 않았다)."
- `EMBED.md`: "토큰을 받는 줄과 답을 싣는 줄(`{ type, id, ...answer }`)은 시험용 사이트의 `/login-answer.js`에 맞게 바꿨다. 예시 코드를 글자 그대로 돌린 것은 아니다."
- `EMBED.md`: "URL 방식에서 물을 곳이 없어 받지 못했으면 그 알림 둘 대신 "이 창을 연 페이지에서 다시 열어 주세요."가 선다."
- `EMBED.md`: "표에 URL 방식의 줄은 따로 없다. iframe 방식의 줄과 같다고 본다(보내는 문서가 같아서이고, URL 방식으로는 재지 않았다)."

## 검증 결과

- `uv run python tools/run_checks.py`(1회차, 반영 전): pyright 둘, lint-imports, zizmor, check-instructions, check-type-escapes, check-notes, check-ticket, run-hooks 통과. `web-verify`는 스토리의 불필요한 `undefined` 비교 린트 둘로 실패했다. pytest는 8960개 통과, 1개 실패(`test_probe_kit`, 위 "흔들림", 단독 통과). 반영 뒤에는 러너 전체를 다시 치지 않고 `pnpm -C web verify`를 따로 쳐 통과했다. 나머지는 커밋이 부르는 pre-commit이 갈음한다.
- 변이 표 `url_window_mutations.toml` 10개: 처음에 9개가 기대대로 빨강이고 변이 9만 초록이었다. 시험을 더한 뒤 변이 9와, 시험 순서를 고친 뒤 변이 2를 다시 돌려 빨강을 봤다. 나머지 8개는 시험을 더하기 전의 결과이고, 더한 시험은 초록을 빨강으로 만들 수 없다(대조군 없음). 표는 `expect_output` 표지가 없다. 빨간 시험 이름이 변이마다 의도한 시험인 것은 출력에서 봤다(표지를 시험 이름으로 고르면 시험 원문과 겹쳐 `--check`가 알린다).
- 위젯 e2e(`pnpm -C web/apps/widget exec playwright test`, 손으로 쳤다): URL 방식 셋을 포함해 통과했고 `widget.e2e.ts:348` 한 건이 처음에 흔들렸다(위 "전체 러너에서 나온 흔들림"). 이 실행은 리뷰 반영 전이다. 반영 뒤에는 e2e를 다시 치지 않았다(반영이 e2e 파일에 준 변경은 머리 주석뿐이고, `WidgetFrame`의 클래스는 같은 이름의 같은 집합이다. 이것은 코드를 읽은 것이다). 위젯 테스트 페이지 e2e(`pnpm -C web/apps/portal exec playwright test`, 손으로 쳤다): 41개 통과. 단독 배포 e2e(`pnpm -C web/packages/e2e-standalone exec playwright test`, 손으로 쳤다): 새 COOP 사례 포함 통과, `deployment.e2e.ts:96` 한 번 흔들렸다. `-m llm_widget`(`uv run --env-file ../../../.env pytest -m llm_widget`, 출력을 파일로 받았다): 2개 통과. 출력의 요약 줄에서 읽은 LLM 토큰 합계 24,047(입력 23,710, 출력 337). 트레이스 3개, 모델 호출 6건. 근거는 모두 Chromium 하나다.
- 사진 비교: 정답을 `pnpm -C web visual:widget:update`로 다시 만들었다(새 사진 10장, 기존 사진 변화 없음. `git status`로 봤다). 만든 뒤 `pnpm -C web visual:widget`(비교 모드, 손으로 쳤다)이 종료 코드 0으로 끝났다. 눈으로 본 것은 `window-first-screen-light`와 `no-opener-after-closed-light`다.

## PR 직전 리뷰(2026-12-05)

- **CodeRabbit CLI는 돌지 못했다.** 0.7.5가 설치되어 있고 `auth status`는 로그인으로 보였지만, 리뷰를 시작하는 단계에서 인증 오류(`coderabbit auth login`을 다시 하라는 문구)로 종료 코드 1이었다. 지적은 0건이다. `Seat:` 줄은 이 판의 출력에 없고 `Review access`만 있었다. 로그인은 사용자의 몫이라 시도하지 않았다.
- **대체 둘을 돌렸다.** 기준 브랜치(`origin/dev`)를 합친 뒤에 돌렸다. `bug-perf-review` 서브에이전트는 코드 17개를 따라가 Critical·Major 없음, Minor 둘, Nit 셋을 냈다(코드를 읽은 판단이고 함수는 부르지 않았다). 내장 `/security-review`는 지적 없음이다(`token.ts`의 `postMessage` 검사를 읽었고 재현은 하지 않았다).
- **Minor 1: 앞 길에서 늦게 온 `no-opener`가 새 길의 `openerGone`을 세울 수 있다. 이번에는 고치지 않는다.** `lib/keeper.ts`가 `observe`를 세대 검사 없이 부르고 `ConnectedWidget`의 `observe`는 모든 길이 같은 함수를 쓰는 것을 읽어 확인했다. 그러나 연 창이 10초 동안 답이 없는 중에 길이 바뀌어야 일어난다. 첫 토큰 요청은 값을 받은 뒤라 길이 선 다음에 나가므로 일어나기 어렵다고 본다(재현은 못 했다). 한 번 서면 길이 바뀔 때까지 풀리지 않아 영향은 커서, 길마다 자기 관찰자를 두는 고침과 시험을 다음 작업으로 넘긴다.
- **Minor 2: 답을 기다리는 10초 동안 연 창이 닫혀도 바로 알지 못한다.** 10초 뒤 같은 결과(`no-opener`)로 끝나므로 지연뿐이다. 명세가 10초를 그대로 정해 두어 고치지 않는다.
- **Nit 셋은 새 위험이 아니다.** 길이 바뀐 직후 한 프레임 비치는 것(`last`와 `denial`도 같다), 취소할 길이 없는 `requestToken`(이 변경 이전부터), 문서 제목을 되돌리지 않는 `onTitle`.

## 봇 회차(2026-12-05, 인계받은 세션)

- **CodeRabbit 첫 회차.** 이 저장소는 별이 10개 미만이라 자동 리뷰가 꺼져 있어 `@coderabbitai review` 코멘트로 요청했다. 머리 `e3b4e3491`에서 Minor 둘을 냈다. `claude-review`는 지적 없음이었고 검사는 모두 초록이었다.
- **고친 것(첫 회차라 Minor도 지적마다 판단했다).**
  - `ConnectedWidget.tsx`: 고지 확인 덮개가 선 뒤 연 창을 닫고 "확인하고 질문하기"를 누르면 `no-opener` 답이 오는데, 그 답은 `last`를 바꾸지 않아 `noticeRequired`가 참으로 남고 덮개가 문장을 가렸다. 코드를 읽어 맞는 지적으로 확인했고 `gate`에 `!openerGone`을 더했다. 시험 "고지 확인 덮개가 선 뒤 연 창이 닫혀 확인할 수 없게 되면 덮개가 걷히고 문장이 보인다"를 `WidgetUrlWindow.test.tsx`에 더해, 고치기 전에 덮개가 남아 빨간 것과 고친 뒤 초록인 것을 손으로 봤다(`pnpm -C web exec vitest run --project widget-pages apps/widget/components/pages`, 17개 파일 414개 통과). jsdom 시험이라 실제 브라우저로는 보지 않았다.
  - `EMBED.md`: 연 창이 있는데 답이 없을 때는 10초를 기다린 뒤에 문장이 서는데 "곧바로"라고 적었다. 즉시 서는 경우(창이 없거나 닫힘)와 10초 뒤에 서는 경우를 가르고, 덮개가 서 있으면 걷힌다는 말을 더했다.
- **디자인 시스템 확인.** 화면 코드를 처음 고쳐 `/sync-design-system 확인`을 돌렸다. `check judge`가 `clean`, `decide`가 `continue`를 냈다(명령 출력에서 읽었다). 아티팩트에 웹 편집이 없어 계속했다.
- **보류한 것은 그대로다.** 앞 길에서 늦게 온 `no-opener`가 새 길의 `openerGone`을 세울 수 있다는 PR 직전 리뷰의 Minor 1은 아래 "다음"에 넘겨 둔 일이다.

## 회고

- **리뷰가 시험의 빈틈을 두 번 드러냈다.** 시험 순서 때문에 시험이 이름과 다른 일을 하고 있었고(변이 2), 보내기를 막는 값 하나가 다른 막음에 가려져 있었다(변이 9). 변이 표의 첫 회차는 기대대로 빨강이라고 보고했지만 두 번째 사례는 "빨간 이유가 의도한 시험인지"를 봐야 걸렸다. 같은 실수의 첫 회차라 대기열에 올리지 않는다.
- **설계 파일의 이름은 화면을 가리킨다.** `sa-07`을 폭만 같다고 짐작해 스토리 이름만 달았다. 설계 README의 줄(목록에서 `sa-07`의 설명)을 열어 보지 않았다. 다음에는 스토리의 원천 화면을 이름이 아니라 설명 줄로 대조한다.

## 인계

- 인계: PR 연 뒤(PR 687, 머리 e3b4e3491). 컨텍스트가 문턱을 넘어 봇 회차와 병합을 새 세션에 넘긴다. 지시문은 이 일지를 가리킨다.
- open-session을 부른다 2026-12-04T16:37:08Z
- 인계: 커밋 뒤(`06076ff61`, 푸시 전). 앞 세션의 인계를 받은 세션이 PR 687의 CodeRabbit 첫 회차(Minor 둘)를 위 "봇 회차"대로 고쳐 커밋했고 pre-commit이 모두 통과했다. 컨텍스트가 문턱을 넘어 푸시와 봇 둘째 회차 이후를 새 세션에 넘긴다. 일지 `docs/journal/2026-12-04-1611-url-mode-window.md`.
- open-session을 부른다 2026-12-04T17:15:00Z

## 다음

- **다음 작업:** 사용자가 이 티켓(11)의 PR을 열고 병합하라고 했다(2026-12-05). 병합 뒤의 일은 위 "PR 직전 리뷰"의 Minor 1(앞 길의 늦은 `no-opener`) 고침이다. 길마다 자기 관찰자를 두고, 길 교체 직후 늦게 온 답을 다루는 시험을 `WidgetUrlWindow.test.tsx`에 더한다. 티켓 09는 나란히 돈다. 09가 `token.ts`, `ConnectedWidget.tsx`, `EMBED.md`, 시험 하네스를 함께 고치므로 먼저 병합되는 쪽의 변경을 나중 쪽이 합친다(`tools/sibling_overlap.py`의 함께 고친 파일 목록 참고).
- **알아 둘 것:** 이 변경의 PR 본문에는 새 사진 10장(기존 사진은 바뀌지 않았다), Chromium 하나에서만 잰 것, 위젯 e2e와 단독 배포 e2e의 흔들림 한 번씩을 적는다. `-m llm_local`은 돌리지 않았다. 이 변경이 고친 파이썬 파일은 `tests/test_widget_llm.py` 하나이고, 그 파일은 `docs/constitution/operations.md` LLM 테스트의 범위(`adapters/` 전체, `core/loop.py` 등)에 들지 않는다(그 절을 Grep으로 읽었다).
