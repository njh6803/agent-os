# 2026-12-28 portal-login 02: 로그아웃 주소를 부르면 이 브라우저의 로그인이 끝난다

이 세션의 지금 제목: `feature/02-logout-ends-the-browser-login` (인계 때 `(인계함)`을 붙인다). 구현 세션이 셀프 리뷰 직전에 컨텍스트 문턱을 넘어 인계한다.

## 사용자 프롬프트(원문)

> 사용자:
> ```
> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/portal-login/issues/02-logout-ends-the-browser-login.md
>
> 다음 작업: .scratch/portal-login/issues/02-logout-ends-the-browser-login.md. 로그아웃 주소를 부르면 이 브라우저의 로그인이 끝난다
> 다음 단계: 구현
> 어디서: 새 세션. 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌고(그 스킬이 사람에게 넘기는 것은 보고만 하고 답을 기다리지 않는다) 그 뒤 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 브랜치의 마지막 토막)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 시작 프롬프트: /implement .scratch/portal-login/issues/02-logout-ends-the-browser-login.md
> 브랜치: feature/02-logout-ends-the-browser-login
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-27-2118-login-cookies-and-token-answers.md의 "다음"
> 이어받을 상태: 무거운 실행(커밋(pre-commit, 문서만 든 것도), run_checks, pytest, vitest(파일 하나와 --collect-only 포함), web verify, 변이, e2e, 이미지 빌드, DB 컨테이너 확인. 서브에이전트가 돌리는 것도 같다)은 "커밋 실패 중재 처리" 세션(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 SendMessage로 "슬롯 요청"을 보내 "[커밋 시작]"이나 "[선택 시험 시작]"을 받고 돌린 뒤 "슬롯 반납"(성공 여부, 커밋 해시, 걸린 시간, 실패한 검사)을 보낸다. 정적 검사(prettier, lint, typecheck, mutate.py --check·--staged)와 편집은 자유다. 공용 agent-os-test-postgres는 내리지 않는다. 훅은 건너뛰지 않고 커밋 제목은 72자 이하다. 병합 뒤에 내는 지시문에도 이 차례를 적는다
> 확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
> 이번 요청 범위: PR과 병합까지
> ```

## 한 일

- 시작: `tidy-checkouts`로 주 체크아웃을 `edd2de47`에서 `189ce2b0`으로 당겼다. 병합된 브랜치 `worktree-13-delete-evaluation-and-backup-skips-missing-traces`를 지웠다. `.claude/worktrees/elegant-dijkstra-aaddb9`는 커밋하지 않은 `grep.exe.stackdump`가 있는 남은 폴더라 그대로 두었다. 화면 코드를 고친다는 계기에 따라 `sync-design-system` 확인을 돌렸고 결과는 clean(`continue`)이었다.
- 구현: POST/GET `/portal/logout/<항목>`과 `/done`, 새 창 페이지 틀 `windowPageHtml`, 창 닫기 스크립트, 이름 꼴 검사 `loginServerNameIn`, 쿠키 모듈의 `signedStateMark`. 티켓 02를 `in-progress`로 바꾸고 티켓 04에 "02가 지어 둔 것" 절을 적었다.
- 시험: vitest(`handler.test.ts`, `login-cookies.test.ts`, `assets.test.ts`)와 브라우저 e2e `web/apps/portal/e2e/logout.e2e.ts`를 썼다. e2e는 아직 돌리지 않았다.

## 검사

- 빨강(구현 파일 다섯을 잠깐 되돌림, 14:02): 28 failed, 148 passed(176). 구현을 넣은 판은 176 passed(14:03). 이름 꼴의 404 시험("이름 자리의 글 …")은 구현 전에도 통과해 변이로 본다.
- 정적: `prettier`, portal `tsc`, `pnpm -C web lint` 통과(lint는 arrow 4곳을 블록 본문으로 고친 뒤).
- 변이 표 `.scratch/portal-login/probes/logout_mutations.toml`(변이 6)은 `--check`만 통과했고 아직 돌리지 않았다. 옛 portal 변이 표 넷도 `--check` 통과.
- 돌리지 않은 것: 변이 실행, portal e2e, widget-admin UI e2e, `-m llm_portal`, pre-commit.

## 결정

- 새 창 페이지 틀에는 단추 자리를 만들지 않았다. "다시 시도"는 티켓 04가 더한다(04에 적었다).
- 서명이 맞으면 끝난 로그인이나 다른 운영자 계정의 로그인도 지운다. 지문이 다르면 방식보다 먼저 "설정이 바뀌었다"를 보인다.

빨강과 초록은 `( cd web && pnpm exec vitest run apps/portal/server/handler.test.ts apps/portal/server/login-cookies.test.ts apps/portal/server/assets.test.ts )`를 손으로 돌려 본 것이다.

open-session을 부른다 2026-12-28T05:04:34Z

## 인계 지시문(셀프 리뷰 직전)

```
다음 작업: .scratch/portal-login/issues/02-logout-ends-the-browser-login.md. 로그아웃 주소를 부르면 이 브라우저의 로그인이 끝난다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/portal-login/issues/02-logout-ends-the-browser-login.md
브랜치: feature/02-logout-ends-the-browser-login
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-28-1403-logout-ends-the-browser-login.md (사용자 프롬프트 원문, 한 일, 검사)
이어받을 상태: 인계: 셀프 리뷰 직전. 구현과 시험은 끝났고 커밋하지 않은 채 워크트리에 있다. 셀프 리뷰(/code-review, 고정점 origin/dev)부터 한다. 리뷰 서브에이전트에는 무거운 실행을 하지 말라고 적는다. 남은 단계는 리뷰 반영, 슬롯을 받아 커밋(티켓 done 커밋과 plan_table 포함), 변이 표 .scratch/portal-login/probes/logout_mutations.toml 실행(실행 뒤 README 행의 "아직 돌리지 않았다"를 고친다), portal e2e와 widget-admin UI e2e와 -m llm_portal(슬롯), PR(base dev)과 CI·봇 리뷰 반영, 병합(워크트리이므로 next-session merge.md의 "워크트리에서 병합할 때"를 Read로 열어 따른다), 일지·retro·다음 지시문이다. 무거운 실행(커밋(pre-commit, 문서만 든 것도), run_checks, pytest, vitest(파일 하나와 --collect-only 포함), web verify, 변이, e2e, 이미지 빌드, DB 컨테이너 확인. 서브에이전트가 돌리는 것도 같다)은 "커밋 실패 중재 처리" 세션(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 SendMessage로 "슬롯 요청"을 보내 "[커밋 시작]"이나 "[선택 시험 시작]"을 받고 돌린 뒤 "슬롯 반납"(성공 여부, 커밋 해시, 걸린 시간, 실패한 검사)을 보낸다. 정적 검사(prettier, lint, typecheck, mutate.py --check·--staged)와 편집은 자유다. 공용 agent-os-test-postgres는 내리지 않는다. 훅은 건너뛰지 않고 커밋 제목은 72자 이하다. 병합 뒤에 내는 지시문에도 이 차례를 적는다. 일지 docs/journal/2026-12-28-1403-logout-ends-the-browser-login.md
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

## 셀프 리뷰(2026-12-28, 인계받은 세션)

이 세션은 위 "인계 지시문"을 첫 메시지로 시작했다. `/code-review`를 고정점 `origin/dev`(base `189ce2b0`)로 돌렸다. 본 범위는 고친 파일 14, 커밋 0, 미추적 4다. 표준 축 9건, 명세 축 7건이고 두 축 모두 Critical·Major는 0이다. `handler.ts`·`page.ts`를 고치기 전에 화면 코드 계기 훅이 알려 `sync-design-system` 확인을 돌렸고 결과는 `clean`이었다.

고친 것:

- `probes/README.md`의 `logout_mutations.toml` 행이 빈 줄 뒤에 있어 표 밖이었다(두 축).
- `close-window.ts`의 주석 "스크립트가 연 창이 아니면 브라우저가 거절하고"가 거짓이었다. `probes/browser_flow/README.md`에 `rel="noopener"` 링크로 연 창도 닫혔다고 적혀 있다. `logout.e2e.ts`의 주석 둘도 같은 결로 고쳤다(두 축).
- `WindowPageText.closes: boolean`을 `after: "close" | "stay"`로 바꿨다(`CODING_STANDARDS.md`의 불리언 칸 규칙).
- 주석: `portal.css`의 `.pp-door`, `page.ts` 머리("이 페이지는" → "`pageHtml` 의 페이지는", "위젯이 연 새 창에 뜨는" → "위젯이 새 창으로 여는 주소의")와 `doorHtml`(아직 없는 로그인 창을 현재형으로 적었다), `handler.ts` 머리의 캐시 문장(새 창의 페이지는 `no-store`다)과 `sameOriginAsAgentOs`의 끝점 목록.
- 04 티켓 "02가 지어 둔 것"에 "시작" 스크립트를 싣는 자리도 없다는 것을 적었다.
- 시험: CSP 시험에 위젯 관리 서버의 답에 따라 갈리는 세 갈래를 더했다. 명세 Testing Decisions (다)의 "쿠키 없이 다시 부르면" 시험을 더하고, 그 시험만 돌리는 변이를 변이 표에 더해 변이 일곱이 됐다.
- "옛 portal 변이 표 넷"(위 "검사")은 어느 넷인지 적지 않았다. 14:1x에 `apps/portal`을 겨누는 변이 표 아홉(옛 여덟과 새 하나)을 `--check`로 보니 모두 원문이 한 번씩 있었다.

남긴 것:

- `stripPageScript` 이름(Nit): 새 창을 닫는 스크립트도 페이지가 싣는 스크립트라 거짓은 아니다.
- 단추 자리(명세 (a), Minor): 02의 페이지에는 단추가 없고 04가 더한다(04에 적었다).
- 403 페이지의 제목이 숨긴 `h1`과 같아 화면 읽기 프로그램이 두 번 읽을 수 있다(Nit, 화면 읽기 프로그램으로는 보지 않았다): 문구 표는 본문만 정하고 알림 부품은 제목을 받는다.

PR 직전 리뷰에 밀 주장(반영으로 새로 쓴 사실 문장):

- `close-window.ts`: "거절을 본 것은 페이지가 열지 않은 탭이고, `window.open` 이나 `rel="noopener"` 링크로 연 창은 닫혔다"
- `logout.e2e.ts`: "페이지가 열지 않은 탭이라 브라우저가 닫기를 거절한다"
- `handler.ts` 머리: "새 창의 페이지는 `no-store` 다"
- 04 티켓: "싣는 스크립트도 창을 닫는 것(`after: \"close\"`)뿐이라"

정적 검사: `prettier --check apps/portal`, portal `tsc --noEmit`, `pnpm -C web lint`, `mutate.py --check` 통과(14:18).
