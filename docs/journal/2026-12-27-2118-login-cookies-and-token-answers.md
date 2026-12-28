# portal-login 01: 서버가 쿠키로 로그인 상태를 읽어 답한다

티켓 `.scratch/portal-login/issues/01-login-cookies-and-token-answers.md`, 브랜치 `feature/01-login-cookies-and-token-answers`, 워크트리 `.claude/worktrees/01-login-cookies-and-token-answers`. 이 세션의 제목은 `feature/01-login-cookies-and-token-answers`였다(세션이 스스로 바꿨다).

## 사용자 프롬프트

붙여 넣은 next-session 지시문 하나뿐이다. 원문:

> 사용자: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/portal-login/issues/01-login-cookies-and-token-answers.md
>
> 다음 작업: .scratch/portal-login/issues/01-login-cookies-and-token-answers.md. 위젯 테스트 페이지의 서버가 쿠키로 로그인 상태를 읽어 로그인 전, 로그인됨, 끝남, 거절됨을 구별해 답한다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 2 중 1. 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌고(그 스킬이 사람에게 넘기는 것은 보고만 하고 답을 기다리지 않는다) 그 뒤 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 브랜치의 마지막 토막)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 시작 프롬프트: /implement .scratch/portal-login/issues/01-login-cookies-and-token-answers.md
> 브랜치: feature/01-login-cookies-and-token-answers
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-27-1640-portal-login-ticket-split.md의 "다음", 나란히 도는 .scratch/portal-login/issues/03-proxy-log-drops-login-query.md
> 이어받을 상태: 무거운 실행(커밋, pytest, e2e. 문서만 든 커밋과 --collect-only와 서브에이전트가 돌리는 것도 든다)은 "커밋 실패 중재 처리" 세션(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 SendMessage로 "슬롯 요청"을 보내 "[커밋 시작]" 신호를 받고 돌린 뒤 "슬롯 반납"(성공 여부, 커밋 해시, 걸린 시간, 실패한 검사)을 보낸다. 훅은 건너뛰지 않고 커밋 제목은 72자 이하다. 병합 뒤에 내는 지시문에도 이 차례를 적는다
> 확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
> 이번 요청 범위: PR과 병합까지

## 한 것

- 주 체크아웃 정리(tidy-checkouts): `dev`를 `d2f6cab2`에서 `5633fc89`로 당기고, 병합된 워크트리 `portal-login-ticket-split`과 브랜치 `docs/portal-login-ticket-split`, 임시 브랜치 `worktree-portal-login-ticket-split`·`worktree-wait-ci-reads-rate-limit-and-superseded-runs`를 지웠다.
- 티켓 `**Status:**`를 `in-progress`로 바꿨다(첫 커밋에 싣는다).
- 구현(TDD, 시험 먼저 빨강을 봤다): 새 파일 `web/apps/portal/server/login-cookies.ts`와 시험 `login-cookies.test.ts`(쿠키 셋, HKDF 서명 열쇠 둘). `handler.ts`의 토큰 끝점이 표 열한 줄과 거절(`denied`)을 답하고, 로그인 사이트를 403으로 막던 갈래를 없앴다. `token.ts`에 만료 상한(`notAfterSeconds`), `context.ts`에 `loginCookies`. 익명 쿠키도 `setCookies`로 옮겼다. `secret-seal.ts` 주석 한 줄.
- 시험: `handler.test.ts`의 "쿠키 없음" 단언 13자리를 `cookieLinesOf`(머리와 `setCookies`를 함께 본다)로 바꾸고, `respond`가 가짜 쿠키를 `setCookies`로 내게 잠깐 바꿔 13자리가 모두 빨개지는 것을 손으로 확인한 뒤 되돌렸다. `serve.test.ts`에 처리기를 거친 `Set-Cookie` 두 줄 시험을 더했다.
- 검사(2026-12-27, 손으로 쳤다): `pnpm -C web exec vitest run apps/portal/server` 391개 초록, `pnpm -C web lint`·`typecheck` 초록, `format`은 두 파일을 `prettier --write`로 고친 뒤 다시 돌리지 않았다. pytest·e2e·커밋은 아직 없다.
- ADR 0050 결정 "경로"의 "보증 모드가 로그인인 사이트에서는 늘 거절한다"에는 이미 ADR 0059와 0065로 바뀐 표시가 있어 고치지 않았다. e2e `sites.e2e.ts`와 `page.ts`의 "로그인은 아직 제공하지 않습니다"는 화면 글이라 06의 몫이다.

## 결정

- 로그인한 사람의 토큰을 낼 때도 익명 식별자 쿠키의 만료를 다시 적는다. 첫 구현은 다시 내지 않았으나 셀프 리뷰 명세 축이 ADR 0050의 "토큰을 낼 때마다"를 들어 뒤집었다. 명세의 해당 줄에도 한 문장을 더했다.
- 로그인 사이트의 항목이 받아 온 목록에 없으면 처리기가 던져 500이다. `judgeSite`가 그런 사이트를 닫으므로 도달하지 않는 불변식이다.

## 인계

셀프 리뷰 직전에 인계 계기(세션 컨텍스트 314,035 토큰, 훅 알림)가 와서 새 세션에 넘긴다. 지시문:

```
다음 작업: .scratch/portal-login/issues/01-login-cookies-and-token-answers.md. 위젯 테스트 페이지의 서버가 쿠키로 로그인 상태를 읽어 로그인 전, 로그인됨, 끝남, 거절됨을 구별해 답한다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/portal-login/issues/01-login-cookies-and-token-answers.md
브랜치: feature/01-login-cookies-and-token-answers
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-27-2118-login-cookies-and-token-answers.md
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다. 일지는 docs/journal/2026-12-27-2118-login-cookies-and-token-answers.md. 무거운 실행(커밋, pytest, e2e. 문서만 든 커밋과 --collect-only와 서브에이전트가 돌리는 것도 든다)은 "커밋 실패 중재 처리" 세션(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 SendMessage로 "슬롯 요청"을 보내 "[커밋 시작]" 신호를 받고 돌린 뒤 "슬롯 반납"(성공 여부, 커밋 해시, 걸린 시간, 실패한 검사)을 보낸다. 훅은 건너뛰지 않고 커밋 제목은 72자 이하다. 병합 뒤에 내는 지시문에도 이 차례를 적는다. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-27T12:19:46Z

## 셀프 리뷰 (인계받은 세션, 2026-12-27)

범위는 base `5633fc89`부터 작업 트리까지(고친 파일 7, 미추적 3, 커밋 0). 표준 축은 Sonnet/high, 명세 축은 본 세션 모델이 봤다. 둘 다 vitest와 pytest를 돌리지 않았다(무거운 실행의 차례 때문에 도중에 금지했다).

- 표준 축: Critical 0, Major 0. 사실과 다른 주석과 시험 이름 Minor 5, Nit 5, 냄새 Minor 3, Nit 2.
- 명세 축: Critical 0, Major 1(익명 식별자 쿠키 만료를 로그인한 토큰에서 다시 적지 않음), Minor 2, Nit 4.

고친 것:

- 로그인한 사람의 토큰 답에 익명 식별자 쿠키를 다시 낸다(Major). 표 시험의 해당 두 줄에 `renewsAnon`.
- 표에서 확인을 "보지 않는다"고 적은 세 줄(signed-out, expired 둘)의 확인하지 않은 경우를 시험에 더했다.
- `claimsOf`가 토큰 서명을 검증한다(시험 이름의 "서명이 맞는다"가 사실이 되게).
- 주석 다섯: `signedInAnswer`의 "다시 내면 늘어난다", `login-cookies.ts`의 앞으로의 부르는 쪽 문장, `serverMarkOf`가 어느 쿠키를 없애는지, `Shape`의 "같은 것"(SameSite는 쿠키를 가르지 않는다), 거절 표시의 "한 번 보일 뿐"(더 긴 경로나 상위 도메인에 심은 것은 지우지 못한다). 명세의 같은 문장에도 그 한계를 덧붙였다(재지 않았다).
- `serve.test.ts`가 쿠키 이름을 적지 않고 모듈에서 얻는다(티켓의 "다른 파일은 쿠키의 이름을 적지 않는다").
- 작은 것: `anonymousFlag`로 모음, `LoginLookup` 주석, 처리기 머리 주석의 긴 줄, 시험의 `sent`가 `parseCookieHeader`를 쓴다, 시험 머리의 "안쪽 꼴은 보지 않고", 이 일지의 ADR 0050 인용.

남긴 것:

- 쓰임마다 다른 서명 키를 재는 시험은 없다. 서명이 쿠키 이름까지 묶어 키가 같아도 바깥에서 갈리지 않는다. 상수 셋(`STATE_PURPOSE`, `TRANSACTION_PURPOSE`, `secret-seal.ts`의 `PURPOSE`)은 코드를 읽어 다른 것을 확인했다.
- `login-cookies.ts`와 `anonymous-cookie.ts`의 `Set-Cookie` 조립, `secret-seal.ts`와의 HKDF 두 줄은 겹친 채로 둔다. 두 줄씩이고 합치면 pilot-portal의 변이 파일까지 고쳐야 한다.
- `token()` 안의 거절 처리 분리(Nit).

## 커밋 전 검사

- `tools/mutate.py --check`가 `.scratch/pilot-portal/probes/endpoints_mutations.toml`에서 원문 없는 변이 다섯을 냈다(`handler.ts`를 고친 탓). 셋은 원문을 새 코드에 맞췄고, 둘은 지웠다. 없어진 동작(로그인 사이트 403)의 시험을 가리키거나, HEAD에도 없던 시험("토큰 끝점은 Origin 을 보지 않는다", `git show HEAD:...`를 grep해 확인)을 가리켰다. `--check`와 `--staged`는 문제 0이다.
- 무거운 실행은 "커밋 실패 중재 처리" 세션이 차례를 준다. 첫 차례(21:55)에 `pnpm -C web exec vitest run apps/portal/server`가 394개 통과했다(명령 출력). lint, typecheck, format은 정적 검사라 차례 없이 돌려 통과했다(명령 출력).
- 둘째 차례(21:59)에 변이 여섯을 돌려 모두 빨갰다(`tools/mutate.py`의 출력 "변이 3 모두 기대대로" 두 번). 셋은 리뷰 뒤에 고친 시험(로그인 토큰의 익명 쿠키, 확인하지 않은 끝남, 토큰 서명 검증)이 대상이고 표는 세션 스크래치패드에 두었다. 셋은 이번에 원문을 고친 pilot-portal 변이(`--since origin/dev`)다.
## 커밋과 둘째 인계 (2026-12-27 23:08)

- 인계받은 세션(제목 `feature/01-login-cookies-and-token-answers`)의 입력은 위 인계 지시문 하나다.
- 커밋 `c928a116`(22:54~23:07, 13분)이 pre-commit을 모두 지났다(출력의 `Passed`, ruff 둘은 대상 파일이 없어 `Skipped`).
- 이 세션은 컨텍스트가 32만 토큰이라 `커밋 뒤` 경계에서 새 세션에 넘긴다(`handoff.md`). 받은 슬롯은 반납했고 e2e 둘과 `-m llm_portal`은 아직 돌리지 않았다.
- 조율 세션은 무거운 실행의 범위를 커밋, run_checks, pytest, vitest(파일 하나와 `--collect-only` 포함), web verify, 변이, e2e, 이미지 빌드, DB 컨테이너 확인과 서브에이전트가 돌리는 것까지로 알렸다. 정적 검사(prettier, lint, typecheck, `mutate.py --check`·`--staged`)와 편집은 자유다(그 세션의 메시지).
- 조율 세션은 "제 신호는 llm_portal의 모델 호출 비용 승인이 아니다"라고 했다. 이 세션은 그 시험이 티켓과 `CLAUDE.md`가 요구하는 것이라 돌리기로 적어 두었다.

둘째 인계 지시문:

```
다음 작업: .scratch/portal-login/issues/01-login-cookies-and-token-answers.md. 위젯 테스트 페이지의 서버가 쿠키로 로그인 상태를 읽어 로그인 전, 로그인됨, 끝남, 거절됨을 구별해 답한다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/portal-login/issues/01-login-cookies-and-token-answers.md
브랜치: feature/01-login-cookies-and-token-answers
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-27-2118-login-cookies-and-token-answers.md
이어받을 상태: 인계: 커밋 뒤. 커밋 c928a116(셀프 리뷰 반영 포함)까지 했고 푸시와 PR은 없다. 남은 것은 위젯 테스트 페이지 e2e, 위젯 관리 화면 e2e, pytest -m llm_portal, 티켓 검증 칸과 done과 plan_table, PR 직전 리뷰, PR(dev), CI와 봇 리뷰, 병합, 회고, 다음 지시문이다. 일지는 docs/journal/2026-12-27-2118-login-cookies-and-token-answers.md. 무거운 실행(커밋(pre-commit), run_checks, pytest, vitest(파일 하나와 --collect-only 포함), web verify, 변이, e2e, 이미지 빌드, DB 컨테이너 확인. 서브에이전트가 돌리는 것도 같다)은 "커밋 실패 중재 처리" 세션(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 SendMessage로 "슬롯 요청"을 보내 "[커밋 시작]"이나 "[선택 시험 시작]"을 받고 돌린 뒤 "슬롯 반납"(성공 여부, 커밋 해시, 걸린 시간, 실패한 검사)을 보낸다. 정적 검사(prettier, lint, typecheck, mutate.py --check·--staged)와 편집은 자유다. 공용 agent-os-test-postgres는 내리지 않는다. 훅은 건너뛰지 않고 커밋 제목은 72자 이하다. 병합 뒤에 내는 지시문에도 이 차례를 적는다. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

## 남은 것

- `/code-review` 셀프 리뷰(한 번 불렀으나 인계 계기가 와서 서브에이전트를 띄우지 않았다).
- 커밋(슬롯 요청 뒤, pre-commit이 전체를 돈다), 위젯 테스트 페이지 e2e(`pnpm -C web/apps/portal exec playwright test`), 위젯 관리 화면 e2e(`pnpm -C web/apps/widget-admin-ui exec playwright test`), `-m llm_portal`, 병합 조건 범위면 로컬 모델 시험(`docs/constitution/operations.md` LLM 테스트를 본다).
- 티켓 검증 칸 표시와 `done`, `uv run python tools/plan_table.py`, `uv run python tools/sibling_overlap.py`, PR(dev 대상), CI, 봇 리뷰 반영, 병합, 회고, 다음 지시문.

open-session을 부른다 2026-12-27T14:08:36Z

## 셋째 세션: e2e와 PR (2026-12-27 밤)

입력은 위 둘째 인계 지시문 하나다(`implement` 스킬의 인자로 왔다). 워크트리에 들어가 `origin/dev`가 `5633fc89` 그대로이고 새 커밋이 없는 것을 `git log HEAD..origin/dev`로 봤다. 순서를 PR 직전 리뷰 먼저, e2e와 `-m llm_portal`은 마지막 코드로 한 번으로 잡았다. 로컬 모델 시험(`-m llm_local`)은 바뀐 경로가 그 범위(`src/agent_os/adapters/`, `core/`, `channel/`, `main.py` 등)에 들지 않아 돌리지 않는다.

PR 직전 CodeRabbit CLI(`coderabbit-review` 서브에이전트, CLI 0.7.5, `--base origin/dev`)는 `review_completed`로 끝났고 지적 1건이다(서브에이전트의 보고. `Seat: not assigned`, `Plan: Free`). CLI 표기 major "`stateCookie`에 식별자와 이름의 길이 제한이 없다"는 오탐으로 가렸다. 제한은 "돌아온 요청"의 몫이고 티켓 05의 체크 항목(255자 초과 거절, 이름 64자 자르기)에 있다(그 파일을 grep해 확인). 지금 `stateCookie`를 부르는 것은 시험뿐이다. 유효·보류 0이라 코드를 고치지 않았다.

### 검사 (2026-12-28, 조율 세션의 "선택 시험 시작" 뒤)

코드는 커밋 `c928a116`이고 그 위의 미커밋 변경은 이 일지뿐이다(`git status --short`). `origin/dev`는 `5633fc89` 그대로였다(`git log HEAD..origin/dev` 출력 없음).

- 위젯 테스트 페이지 e2e `pnpm -C web/apps/portal exec playwright test`: 54 passed (2.0m)(명령 출력). e2e 파일은 이 브랜치가 고치지 않았다.
- 위젯 관리 화면 e2e `pnpm -C web/apps/widget-admin-ui exec playwright test`: 13 passed (1.4m)(명령 출력).
- `uv run --env-file ../../../.env pytest -m llm_portal`: 1 passed (155.73s). `LLM 토큰 합계 6,997(입력 6,925, 출력 72). 트레이스 1개, 모델 호출 2건.`(출력 줄).
- `uv run ruff check .`, `uv run ruff format --check .`: 통과(명령 출력). 코드 커밋에서 `.py`가 없어 pre-commit의 ruff가 `Skipped`였던 몫이다.
