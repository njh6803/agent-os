# 2026-12-01 (16:30) widget-login-state 티켓 01 토큰 답의 여섯 꼴과 까닭을 싣는 길

브랜치 `feature/01-token-answer-shapes-and-reason`, 워크트리 `.claude/worktrees/01-token-answer-shapes-and-reason`. 모델 Sonnet 5.5 / high. 기준은 `origin/dev` `d65e8ff67`이다. 이 일지는 구현과 검증을 마치고 셀프 리뷰 직전에 컨텍스트가 문턱을 넘어 인계하며 처음 쓴다. 새 세션이 이어 쓰고 커밋한다.

세션 제목(인계 전): `feature/01-token-answer-shapes-and-reason`.

## 사용자 프롬프트

> 사용자: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/widget-login-state/issues/01-token-answer-shapes-and-reason.md
>
> 다음 작업: 토큰 답의 여섯 꼴을 위젯 안의 모형으로 옮기고, 까닭을 싣는 길을 짓는다
> 다음 단계: 구현
> 어디서: 새 세션(주 체크아웃 미갱신이라 tidy-checkouts를 먼저 돌고, EnterWorktree로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다)
> 브랜치: feature/01-token-answer-shapes-and-reason
> 모델: Sonnet 5.5 / high
> 읽을 것: docs/journal/2026-12-01-1218-widget-login-state-tickets.md의 "다음"
> 이번 요청 범위: PR과 병합까지

## 한 것

- 티켓을 `in-progress`로 바꾸고 구현했다. 새 모듈 `web/apps/widget/lib/answer.ts`가 답을 여섯 꼴과 `none`(토큰을 받지 못함, 기록 없음), `unreadable`(읽지 못한 답, 기록 있음)로 읽는다. 기록(`console.error`)은 받은 답의 꼴만 싣고 토큰 글자와 이름과 거절 문장은 싣지 않는다. 메시지 방식은 `Object.fromEntries`로 칸을 옮겨 `__proto__` 칸이 프로토타입을 바꾸지 못하게 했다.
- 두 통로(`element/token.ts`, `lib/token.ts`)가 `TokenAnswer`를 돌려주고, 까닭(`TokenReason`)을 싣는 길을 냈다. 페이지 안 방식은 인자 객체(없으면 `{}`), 메시지 방식은 까닭이 있을 때만 `reason` 칸이다. 이 판의 위젯은 까닭을 싣지 않는다. `lib/connection.ts`, `WidgetElement.tsx`, `WidgetPage.tsx`, `drivers.ts`는 모형을 받도록 맞췄다.
- 시험: `lib/answer.test.ts`(단위), `element/token.test.ts`, `components/pages/WidgetToken.test.tsx`(jsdom, 위젯 전체), 위젯 e2e의 새 사례 둘(`answer=object`, `answer=signed-out`)과 `e2e/element-site.ts`의 `answer` 질의.
- `EMBED.md`에 "토큰 답의 꼴" 절을 더하고 `tokenProvider`·iframe·"지킬 것" 줄을 이 판의 동작에 맞췄다. 티켓 끝의 "대조 목록"을 채웠다.
- 변이 표 `.scratch/widget-login-state/probes/token_answer_mutations.toml`(17건)을 짜서 모두 기대대로 빨개지는 것을 봤다. 표지는 처음 몇 건이 어긋나 고쳤다. 빨강을 본 적이 없던 시험의 빈틈 둘을 변이가 드러내, `element/token.test.ts`를 고쳤다. 하나는 "빈 객체"가 `{ reason: undefined }`도 통과시키던 것(`toStrictEqual`로 바꿨다), 다른 하나는 늦게 온 답이 읽는 길에 들어가는지 못 보던 것(늦은 답을 기록이 남는 상태 답으로 바꾸고 `console.error`가 불리지 않는지 본다)이다. 까닭을 통로에 넘기는 `connection.ts`와 `WidgetElement.tsx`의 줄은 닿는 시험이 없어 변이를 넣지 못했다(이 판의 위젯이 까닭을 싣지 않는다). 그 줄을 지나는 시험은 까닭을 싣는 단추를 짓는 06과 09가 더한다(변이 표 머리에도 적었다).
- 티켓을 `done`으로 바꾸고 체크박스를 채웠으며 `tools/plan_table.py`를 돌려 `.scratch/plan.md`를 갱신했다. 아직 커밋하지 않았다.

## 결정과 고친 것

- 대조 목록에서 맡을 티켓이 없던 자리가 하나 나왔다. `EMBED.md` "속성" 표 아래에서 속성을 바꾸는 규칙(`agent`만 위젯을 새로 띄운다)을 적은 문장에 `site`를 더하는 일이다. 03의 코드 항목에는 `site`를 바꾸면 위젯을 새로 띄우는 것이 있었으나 문서 항목에 없어서, `03-widget-reads-site-settings.md`의 문서 항목에 그 문장을 더했다(이 변경은 이 PR에 든다).
- 변이 표는 pytest가 아니라 vitest와 Playwright 러너를 쓴다. e2e 변이 16은 `provider()`가 타입 오류로 빌드부터 막혀 `provider(undefined as never)`로 바꿨다.

## 검사

근거의 종류: 아래 통과·빨강은 모두 이 세션이 친 명령의 출력에서 봤다(탐침이나 변이 도구가 찍은 판정을 읽었다). `connection.ts`와 `WidgetElement.tsx`의 줄에 닿는 시험이 없다는 말은 코드를 읽은 것이고 변이로 재지는 않았다.

- 위젯 e2e 24건 통과(새 사례 둘 포함). 위젯 테스트 페이지 e2e 41건 통과. `-m llm_widget` 1건 통과(토큰 17,050, 입력 16,785, 출력 265, 트레이스 2개, 모델 호출 4건). `-m llm_portal` 1건 통과(토큰 6,997, 입력 6,925, 출력 72, 트레이스 1개, 모델 호출 2건).
- `uv run ruff check . && uv run ruff format --check .` 통과. `uv run python tools/run_checks.py` 전부 통과(pytest 681초, web-verify 714초).
- 그 뒤 `element/token.test.ts`를 고쳤고(변이로 드러난 빈틈 둘), prettier, ESLint, 단위 시험(66건)을 다시 돌려 통과했다. `run_checks`는 이 고침 뒤에 다시 돌리지 않았다. 커밋 때 pre-commit이 돌린다.
- 변이 표 `--check`로 17건의 원문이 한 번씩 맞는 것을 봤고, 17건 모두 기대대로 빨개졌다(번호 1~15는 vitest, 16·17은 e2e).

## 인계

컨텍스트가 문턱(20만 토큰)을 넘은 채 `셀프 리뷰 직전` 경계에 와서 인계한다. 제목을 `feature/01-token-answer-shapes-and-reason (인계함)`으로 바꿨고 워크트리 잠금을 풀었다(`git worktree unlock`). 멈출 백그라운드 작업은 없었다.

open-session을 부른다 2026-12-01T07:31:23Z

## 남은 일(새 세션이 한다)

- 셀프 리뷰(`/code-review`)를 `origin/dev` 기준으로. 범위: 수정 14개, 미추적 4개(`WidgetToken.test.tsx`, `answer.test.ts`, `answer.ts`, 변이 표). 명세는 티켓과 `.scratch/widget-login-state/spec.md`다. Critical·Major를 고친다.
- 리뷰 반영 뒤 커밋 직전: `git branch --show-current`, `uv run python tools/sibling_overlap.py`(1이면 출력대로), 커밋 메시지는 `git commit -F`로 Co-Authored-By 줄을 단다.
- PR을 열고 `get_status`로 확인해 `bind_pr`, CI를 읽어 Auto-fix를 권한다. 병합은 `merge.md` "워크트리에서 병합할 때"를 Read로 열어 따른다. PR 본문 끝에 `🤖 Generated with [Claude Code](https://claude.com/claude-code)`를 단다.
- 대조 목록에서 03의 문서 항목을 고친 것을 PR 본문에 적는다.
- 병합 뒤 일지를 마무리하고(`## 다음`), 다음 일 지시문을 `next-session`으로 낸다.

## 셀프 리뷰(이어받은 세션)

범위: 기준 `d65e8ff67`(`origin/dev`), 커밋 0개, 수정 14개, 미추적 5개(변이 표, 일지, `WidgetToken.test.tsx`, `answer.test.ts`, `answer.ts`). 표준 축(sonnet·high)과 명세 축을 서브에이전트로 돌렸다. 시작 때 `sync-design-system 확인`을 돌아 웹 편집이 없음(`clean`)을 봤다.

고친 것:

- **Major(두 축이 같은 것을 짚었다).** 사이트가 칸을 읽을 때 던지는 getter나 폐기된 Proxy로 풀리면 `element/token.ts`의 `settle`이 시계를 걷은 뒤 `read()`에서 던져 Promise가 영영 풀리지 않았다(위젯이 알림 없이 멈춘다). `lib/answer.ts`의 `receiveTokenAnswer`가 읽기(`readOrUnreadable`)와 꼴 적기(`shapeOrUnknown`)를 try로 감싸 던진 답을 읽지 못한 답으로 돌리고 기록을 한 줄 남긴다. 시험은 `answer.test.ts`와 `element/token.test.ts`에 하나씩 더했고, 변이 18번(감싼 try를 다시 던지게 바꾸면 `Error: 사이트의 getter`로 빨갛다)으로 빨강을 봤다. 기준선은 초록이었다.
- **`EMBED.md`.** (1) `status`가 있으면 그 답은 상태 답이라고 적은 줄은 모르는 `status`와 `status: null`이 읽지 못한 답이 되는 것과 맞지 않아, "`status` 칸이 있으면(값이 `null`이어도) 그 답은 상태 답이거나 읽지 못한 답이다…"로 고쳤다. (2) 표의 "그 밖의 값" 행에 `null`·`undefined`로 풀린 답과 칸을 읽을 때 던지는 객체를 더했다(페이지 안 방식에서 `null`로 풀린 답이 이제 기록을 남기는 것은 명세 "객체가 아닌 값"대로다). (3) 토큰 꼴의 답도 `iss`나 `sub`를 읽지 못하면 받지 못한 것으로 친다는 줄을 더했다(근거: `drivers.ts` `authorize` 머리의 "풀지 못한 토큰은 받지 못한 토큰과 같다").
- **시험 이름.** `token.test.ts`와 `answer.test.ts`의 낱말뿐이던 잎 이름을 행동을 말하는 문장으로 고쳤다(`.claude/rules/web-workspace.md`).
- **변이 표.** 머리의 "못 겨눈 것"에 `components/pages/WidgetPage.tsx`의 `(origins, reason) => requestToken(origins, reason)` 줄이 빠져 있어 더했다. 17번의 원문을 `shapeOrUnknown`으로 맞췄고 18번을 더했다. `--check`로 18건의 원문이 한 번씩 맞는 것을 봤다.
- **옛 변이 표 둘.** 첫 커밋 시도가 pre-commit의 `mutate.py --staged`에 막혔다. 이 커밋이 고친 `element/token.ts`와 `lib/token.ts`를 겨누던 `.scratch/web-widget/probes/`의 `element_mutations.toml` 셋(1·3·4번)과 `conversation_mutations.toml` 둘(5·20번)의 원문이 새 코드와 어긋났다. 겨누는 동작은 그대로 두고 원문을 새 줄에 맞췄고, 다섯 건을 실행해 모두 기대대로 빨개지는 것을 봤다(도구 출력). 1번만 표지가 `expected 42 to be null`에서 `"token": 42`로 바뀌었다(새 모형이 숫자 답을 `unreadable`로 읽어 그 시험이 모형 비교로 빨개진다).

남긴 것(이유):

- `NONE` 리터럴이 `element/token.ts`·`lib/token.ts`·`answer.ts`에 흩어진 중복, `receiveTokenAnswer`가 읽으면서 기록도 쓰는 이름, `answer.ts` 한 파일의 세 일(Nit·판단 항목). 변이 표가 줄 원문에 걸려 있어 이 티켓에서 옮기지 않는다.
- `WidgetPage.tsx`의 `(origins, reason) => requestToken(origins, reason)`(Middle Man, Nit). 까닭을 넘기는 줄이라 06·09가 시험을 더할 때 손댄다.
- 상속받은 `status`(`Object.create`)는 읽히지만 기록은 "칸 없음"이라 적고, 빈 글자 토큰 `""`는 `bundleOf`가 거르는 알림은 서도 기록이 없다. 사이트가 일부러 만들어야 나는 경계라 둔다.
- 페이지 안 e2e `answer=signed-out`이 기록에 토큰과 이름이 없는지는 보지 않는다. 그 단언은 단위 시험과 jsdom 위젯 시험이 맡고, e2e의 사이트가 상태 답에 토큰을 싣지 않는다.
- 티켓의 "검증 명령이 모두 초록이다" 체크는 `run_checks`를 `token.test.ts` 고침 앞에 돈 근거라 약하다. 커밋의 pre-commit이 그 뒤의 것을 갈음한다.

근거의 종류: 시험 통과 수, 변이의 기준선 초록과 빨강, `--check`의 18건은 이 세션이 친 명령의 출력에서 봤다(도구가 찍은 판정). 던지는 getter가 `settle`에서 Promise를 영영 풀지 못한다는 것은 두 리뷰 축의 보고를 `element/token.ts`의 코드로 읽어 확인했고, 위젯을 실제 브라우저에서 멈춰 보지는 않았다(시험은 `providerToken`의 Promise와 시계 수를 본다). `iss`·`sub` 줄의 근거는 `drivers.ts` 머리 주석을 읽은 것이다.

다시 돌린 명령: `pnpm -C web exec vitest run --project node --project widget-pages apps/widget` 22파일 526건 통과, `eslint`(고친 세 파일) 통과, 변이 표 `--check`와 18번 실행. 위젯 e2e는 이 반영 뒤 다시 돌리지 않았다(고친 것은 try 하나와 문서). 나머지는 커밋의 pre-commit과 CI가 본다.

이 PR 직전 리뷰에 밀 주장(이 반영이 새로 쓴 문장 원문): "`status` 칸이 있으면(값이 `null`이어도) 그 답은 상태 답이거나 읽지 못한 답이다. 네 상태 가운데 하나면 상태 답이고, 그 밖의 값이면 읽지 못한 답이다. 어느 쪽이든 `token`이 함께 있어도 토큰으로 읽지 않는다." / "토큰 꼴의 답도 토큰의 `iss`나 `sub`를 읽지 못하면 받지 못한 것으로 친다. 위젯은 요청을 보내지 않고 같은 알림을 보인다. 토큰 글자만 답하던 때와 같다." / "`null`과 `undefined`로 풀린 답, 칸을 읽을 때 던지는 객체도 여기 든다."

## 인계(커밋 뒤)

이 세션(셀프 리뷰를 이어받아 고치고 커밋까지)이 컨텍스트 문턱(20만 토큰)을 넘은 채 `커밋 뒤` 경계에 와서 다시 인계한다. 세션 제목(인계 전): `feature/01-token-answer-shapes-and-reason`.

한 것: 위 "셀프 리뷰" 절대로 고쳤다. 첫 커밋 시도는 pre-commit의 `mutate.py --staged`에 막혔고(옛 변이 표 다섯 건의 원문 어긋남), 고쳐 다시 커밋해 통과했다. 커밋 `28371e547`(`feat: 위젯이 토큰 답의 여섯 꼴을 읽고 까닭을 실을 길을 낸다 (widget-login-state 01)`)까지 이 브랜치에 있다. 이 인계 절이 쓰인 일지 변경은 커밋하지 않았다. 푸시하지 않았고 PR도 열지 않았다.

pre-commit 결과(근거: 그 커밋의 pre-commit 출력, 종료 코드 0): 타입체크·린트·경계·pytest·web verify를 포함한 전체 검사가 통과했다. 위젯 e2e, 위젯 테스트 페이지 e2e, `-m llm_widget`, `-m llm_portal`은 pre-commit이 돌지 않는 것이라 앞 세션이 셀프 리뷰 반영 전에 돌린 결과(위 "검사")뿐이다. 이번 반영은 try 하나와 문서와 시험이라 e2e를 다시 돌리지 않았다. CI의 e2e 잡이 본다.

남은 일(새 세션이 한다): `uv run python tools/sibling_overlap.py`는 커밋 직전에 돌려 번호 겹침 없음을 봤으나 PR 직전에 한 번 더 친다. 푸시하고 PR을 연다(`git-pr` 스킬이 아니라 `merge.md`의 순서를 따른다, 이번 요청 범위가 병합까지다). PR 본문에 03의 문서 항목에 `site` 문장을 더한 것과 위 "셀프 리뷰"의 밀 주장 세 문장을 적고 끝에 `🤖 Generated with [Claude Code](https://claude.com/claude-code)`를 단다. `get_status`로 PR을 확인해 `bind_pr`하고, CI와 봇을 읽어 반영하고, `merge.md`의 "워크트리에서 병합할 때"를 Read로 열어 병합한다. 병합 뒤 일지를 마무리(`## 다음`)하고 다음 일 지시문을 `next-session`으로 낸다. 다음 티켓은 `.scratch/widget-login-state/plan.md`의 순서에서 02다.

인계 지시문(열기가 막혔을 때 이 글을 새 세션에 붙여 넣는다):

```
다음 작업: .scratch/widget-login-state/issues/01-token-answer-shapes-and-reason.md. 구현과 셀프 리뷰와 커밋을 마친 토큰 답의 여섯 꼴과 까닭을 싣는 길을 푸시하고 PR을 열어 병합까지 마친다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/widget-login-state/issues/01-token-answer-shapes-and-reason.md
브랜치: feature/01-token-answer-shapes-and-reason
모델: Sonnet 5.5 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-01-1630-widget-token-answer-shapes.md의 "인계(커밋 뒤)"
이어받을 상태: 인계: 커밋 뒤. 커밋 28371e547까지 했고 푸시와 PR은 아직이다. 일지 docs/journal/2026-12-01-1630-widget-token-answer-shapes.md. 커밋하지 않은 변경은 이 일지뿐이다
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

제목을 `feature/01-token-answer-shapes-and-reason (인계함)`으로 바꿨다. 잠금은 이미 풀려 있었다(`git worktree unlock`이 `is not locked`). 멈출 백그라운드 작업은 없었다.

open-session을 부른다 2026-12-01T08:15:35Z

## PR과 병합(이어받은 세션)

이 절은 인계(커밋 뒤)를 이어받은 세션이 쓴다. 세션 제목은 `feature/01-token-answer-shapes-and-reason`으로 바꾸었다.

> 사용자: 다음 작업: .scratch/widget-login-state/issues/01-token-answer-shapes-and-reason.md. 구현과 셀프 리뷰와 커밋을 마친 토큰 답의 여섯 꼴과 까닭을 싣는 길을 푸시하고 PR을 열어 병합까지 마친다

한 것:

- 워크트리에 들어가 브랜치와 `sibling_overlap`(번호 겹침 없음)을 본 뒤 푸시하고 PR을 열었다(`njh6803/agent-os` 673번). PR 직전 리뷰는 `coderabbit-review` 서브에이전트가 맡았다. CodeRabbit CLI 0.7.5가 `review_completed`로 끝까지 돌았고(`Seat: not assigned`, `Plan: Free`) 지적은 0건이었다. 참고 하나로, 상태 답과 읽지 못한 답은 토큰을 물을 때마다 `console.error`를 한 줄 남겨 로그인하지 않은 사이트는 요청 수만큼 줄이 쌓일 수 있다(이 PR의 범위가 아니라 지적으로 올리지 않았다).
- 첫 푸시(`28371e547`)의 검사는 모두 통과했다(`llm`만 건너뜀). CodeRabbit 리뷰는 첫 회차였고 Minor 하나를 냈다: `status: undefined`와 유효한 토큰이 함께 오면 토큰으로 읽혀 `EMBED.md`의 "`status` 칸이 있으면 …"과 어긋난다. claude-review는 Nit 둘(`receiveTokenAnswer`의 읽기와 기록 섞임, `NONE` 중복)을 냈고 둘 다 PR 본문의 "남긴 위험"과 같다.
- **고친 것.** 첫 회차 Minor라 지적마다 판단했다. 코드를 칸의 존재 검사로 바꾸지 않고 `EMBED.md`를 코드에 맞췄다. `status: cond ? "expired" : undefined`처럼 칸을 조건부로 채우는 사이트가 토큰만 줄 때 상태 답으로 읽혀 로그인이 막히는 쪽이 더 나쁜 실패이고, JSON 메시지에는 `undefined`가 실리지도 않는다. `EMBED.md` 131번 줄 끝에 "값이 `undefined`인 `status`는 칸이 없는 것과 같다"를 더했고, `lib/answer.test.ts`에 그 사례 시험 하나를 더했다. 변이(`status !== undefined`를 `"status" in raw`로 바꿈)로 새 시험이 빨개지는 것을 봤다(44건 중 1건 실패, 복원 뒤 44건 통과).
- 이 세션이 화면 코드가 아닌 `web/apps/widget`의 문서와 시험만 고쳤으나 계기 훅이 불러 `sync-design-system 확인`을 돌렸다. 결과는 `clean`(웹 편집 없음)이고 `decide`가 `continue`였다.

보류한 것: claude-review의 Nit 둘(위 "남긴 것"의 `NONE` 중복과 읽기·기록 섞임). 이유는 변이 표가 줄 원문에 걸려 있고 06·09가 상태 답을 화면으로 그릴 때 기록 자리를 옮기기 때문이다. 아래 "다음"에 적었다.

근거의 종류: 시험 통과 수와 변이 빨강은 이 세션이 친 명령의 출력에서 봤다. 검사 통과는 `tools/wait_ci.py 673`의 출력(`모두 통과`)이다. 푸시 뒤의 검사는 병합 직전에 `headRefOid`를 대조해 다시 본다.

## 다음

기능 `widget-login-state`의 티켓 01이 병합되면 02(토큰 재사용), 03(위젯 설정 읽기), 05(로그인 점 토큰)가 서로 막지 않아 나란히 돈다(각 티켓의 "Blocked by"가 서로 나란히 돌 수 있다고 적었다). 04는 03을, 06은 02·03·04를 기다린다. 다음 지시문은 셋을 티켓마다 하나씩 낸다. 함께 고칠 수 있는 파일은 02와 03이 `ConnectedWidget.tsx`와 시험 하네스와 `EMBED.md`이고 절이 다르다.

06과 09가 상태 답을 화면으로 그릴 때 손댈 것(이 PR이 뒤로 넘긴 일): `answer.ts`의 `receiveTokenAnswer`가 읽기와 기록을 함께 하는 것을 가르고(기록 자리를 `readTokenAnswer` 바깥으로), `NONE` 리터럴을 `answer.ts` 하나로 모으고, 까닭을 넘기는 줄(`WidgetPage.tsx`의 `(origins, reason) => requestToken(origins, reason)`, `connection.ts`, `WidgetElement.tsx`)에 닿는 시험을 더한다. `NONE`을 옮기면 변이 표 `.scratch/widget-login-state/probes/token_answer_mutations.toml`과 `.scratch/web-widget/probes/`의 두 표(`element_mutations.toml`, `conversation_mutations.toml`)의 원문을 `--check`로 맞춘다. 근거의 종류: 위 목록은 claude-review의 Nit과 앞 세션의 "남긴 것"을 옮긴 것이다(코드를 읽은 것).
