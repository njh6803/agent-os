# 티켓 12: 로그인 서버를 고르지 않은 사이트를 닫는다

첫 세션의 제목은 `feature/12-close-sites-without-a-login-server`다. 셀프 리뷰 직전에 컨텍스트가 20만 토큰을 넘어 새 세션에 넘겼다.

## 사용자 프롬프트

첫 메시지 하나뿐이고 next-session 지시문을 붙여 넣은 것이다.

> 사용자: `.claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 C:\project\agent이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/portal-login-admin/issues/12-close-sites-without-a-login-server.md`
> `다음 작업: .scratch/portal-login-admin/issues/12-close-sites-without-a-login-server.md. 로그인 서버를 고르지 않은 사이트를 닫는다`
> `다음 단계: 구현`
> `어디서: 새 세션. 나란히 여는 2 중 2. 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 브랜치의 마지막 토막)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다`
> `시작 프롬프트: /implement .scratch/portal-login-admin/issues/12-close-sites-without-a-login-server.md`
> `브랜치: feature/12-close-sites-without-a-login-server`
> `모델: Sonnet 5.6 / high`
> `읽을 것: docs/journal/2026-12-25-1455-site-picks-a-login-server.md의 "다음". 나란히 도는 티켓은 .scratch/portal-login-admin/issues/11-fill-login-addresses-from-the-login-server.md`
> `이어받을 상태: 무거운 실행(pytest, vitest, 커밋, 변이, e2e, 사진 비교. 서브에이전트 것도 포함)은 "커밋 실패 중재 처리" 세션(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 "슬롯 요청"(예상 시간 함께)을 보내 "[커밋 시작]"이나 "[선택 시험 시작]"을 받은 뒤 돌리고 "슬롯 반납"(성공 여부, 해시, 걸린 시간)을 보낸다. 공용 agent-os-test-postgres 컨테이너는 내리지 않는다. 티켓 08은 다른 세션(feature/08-login-server-edit-screen)이 진행 중이고 같은 위젯 관리 화면을 고친다`
> `확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. tidy-checkouts는 묶음의 첫 세션이 돈다. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다`
> `이번 요청 범위: PR과 병합까지`

## 한 일 (커밋 전)

- 워크트리 `.claude/worktrees/12-close-sites-without-a-login-server`에서 `origin/dev` 기준으로 브랜치를 땄다. `uv sync`와 `pnpm -C web install --frozen-lockfile`을 마쳤다.
- 디자인 시스템 웹 편집 확인(`sync-design-system 확인`)은 `continue`였다.
- 티켓 상태를 `in-progress`로 바꿨다(첫 커밋에 싣는다).
- 시험을 먼저 쓰고 빨강을 본 뒤 구현했다. 위젯 테스트 페이지 서버(`site-check.ts`, `site-openness.ts`, `context.ts`), 위젯 관리 서버(`portal_check.py`, `site_routes.py`, `site_store.py`), 계약(`widget-admin/openapi.json`, `generate:api-client`), 관리 화면(`ClosedReasons.tsx`), e2e 도우미(`e2e-stack`의 `saveLoginServer`, `SiteSave.portal.loginServer`), e2e 준비(`apps/portal/e2e/stack.ts`: 위젯 테스트 페이지를 먼저 띄우고 위젯 관리 서버에 그 주소를 준 뒤 로그인 서버를 등록한다).
- 스토리 `SitePage.stories.tsx`의 `LoginServerMissing`, 올림 원고 `docs/release-notes/upgrade/login-server-required.md`, 배포 안내의 닫힌 까닭 넷, `.claude/rules/widget-admin.md`(고치기 전에 `writing-for-agents`를 불렀다), 변이 표 `.scratch/portal-login-admin/probes/login_server_closed_mutations.toml`과 그 README 줄.

## 결정과 고친 것

- 판정 입력의 변환(`login_server: null`에서 `loginServer: undefined`로)은 `site-openness.ts`의 `askedSiteOf` 한 곳에 두고 `context.judge`는 `JudgedSite`를 받는다.
- 아직 판에 실리지 않은 `docs/release-notes/upgrade/login-servers.md`가 "위젯 테스트 페이지의 동작은 바뀌지 않습니다"라고 적어 이번 변경과 어긋나 함께 고쳤다. rc.9에 실린 `portal-fetches-sites-from-widget-admin.md`의 까닭 셋은 기록이라 고치지 않았다.
- `context.test.ts`의 `judge` 시험이 발급자만 넘겨 구현 뒤 빨개졌다. 시험 입력에 `assurance`와 `loginServer`를 채웠다.
- 첫 빨강 확인의 범위에 `e2e-stack` 시험을 넣지 않아, 그 시험의 빨강은 둘째 슬롯에서 도우미를 쓰기 전에 봤다.

## 확인 (2026-12-25 21:30 슬롯, 약 6분)

아래는 이 세션이 친 명령의 출력으로 본 것이다(`pnpm -C web exec vitest run …`, `uv run pytest -q …`, `tools/mutate.py`, `uv run pyright`, `ruff`, `lint-imports`, `pnpm -C web typecheck·lint·format`).

- vitest 선택 파일(portal 서버 4, widget-admin-ui 2, e2e-stack 1)과 pytest 2개 파일 통과. 앞서 구현 전에는 vitest 9건, pytest 3건, e2e-stack 2건이 빨갰다.
- 변이 2개 모두 기대대로 빨강. pyright, ruff check, ruff format, lint-imports, web typecheck, lint, format 통과(prettier와 ruff format으로 3개 파일을 다시 감았고 그 뒤 해당 시험을 다시 돌렸다).

## 잇는 세션: 셀프 리뷰

범위는 base `3f1c6d15`, 파일 27개, 커밋 0개, 미추적 3개다. 두 축 모두 Critical과 Major가 없었다.

- **고친 것.**
  - 명세 축 Minor: 사이트 하나의 답을 짓는 물음(`site_routes._to_check`)이 로그인 서버 이름을 싣는지 보는 시험이 없었다. 시험을 더하고 변이 하나를 더했다.
  - 두 축 Minor: `handler.ts`의 `siteOpenness` 주석이 "받은 발급자로"라고 적고 있었다. "받은 값을"로 고쳤다.
  - Nit: `.claude/rules/widget-admin.md`의 주어와 서술어가 맞지 않던 문장을 셋으로 나눴다. `ClosedReasons.tsx` 머리에 넷째 문장의 출처를 적었다. 올림 원고의 "다음 요청부터 열립니다"에 "다른 까닭이 없으면"을 붙였다. 배포 안내의 닫힘 설명 첫 문단에 넷째 까닭을 적었다.
- **남긴 것.**
  - Nit: "두 자리가 같은 사이트를 다르게 판정할 수 없다"의 반례(여는 길만 목록에 없는 이름을 지운다). 외래 키가 없는 이름을 막고 안쪽 길의 답은 두 표를 REPEATABLE READ 한 트랜잭션에서 읽어 실제로는 닿지 않는다.
  - Nit: `SiteToCheck`를 `site_routes`와 `site_store` 두 곳에서 짓는 중복. 이번 변경 전부터 있었다.
- **다시 돌린 것(2026-12-25 22:09~22:14 슬롯).** `pytest` 두 파일 40개 통과, 변이 3개 기대대로 빨강, `pyright`·`ruff`·`lint-imports` 통과, 카나리아 `widget_admin_rule_closed_login_server.toml` 통과 4(기존 widget-admin 명세 열둘은 고친 문장을 묻지 않아 돌리지 않았다). 전체 pytest와 web 검증은 커밋의 pre-commit에 맡긴다.

## 잇는 세션: dev 합치기와 커밋 전 시험

- `origin/dev`의 `c6a4fc90`(티켓 08, PR 785)을 커밋 전에 빨리 감기로 받았다. 겹친 파일은 프로브 `README.md` 하나였고 내 줄을 패치로 떼었다가 `git apply --3way`로 다시 붙였다.
- **22:43~22:56 슬롯.** 아래는 이 세션이 친 명령의 출력이다.
  - `pnpm -C web visual:widget-admin:update`: 134 passed, 새 사진 네 장(`pages-sitepage--login-server-missing`)만 생겼고 나머지 정답은 바뀌지 않았다. 새 사진 가운데 1280 라이트와 320 다크를 눈으로 봤다. 알림 제목과 문장, "로그인 서버" 칸의 "고르지 않음"이 보인다. 갱신 뒤 비교만 따로 다시 돌리지는 않았다.
  - `pnpm -C web/apps/portal exec playwright test`: 53 passed, 1 failed(`sites.e2e.ts:427`, 다크 모드 스위치). 익명 사이트의 시험이고, 실패 화면에는 확인 안내 덮개가 떠 있었다. 대기열 `portal-e2e-dialog-overlay-closes-settings-menu`와 같은 모양이라 2회차로 적었다. 그 시험만 다시 돌리자 1 passed였다.
  - `uv run --env-file ../../../.env pytest -m llm_portal`: 1 passed, LLM 토큰 합계 6,997(입력 6,925, 출력 72).
  - `pnpm -C web/apps/widget-admin-ui exec playwright test`: 12 passed.

## 잇는 세션: 커밋

- 첫 커밋 시도는 pytest(729.9초)와 web-verify(481.7초)를 포함해 모두 지났고 `mutation tables` 검사 하나가 실패했다. `e2e-stack`의 `widget-admin.ts`를 고치며 티켓 10의 `login_server_site_screen_mutations.toml`이 겨누던 원문(`login_server: null,`)이 사라진 탓이다.
- 그 원문을 `login_server: site.portal?.loginServer ?? null,`로 고치고 그 변이 하나만 `tools/mutate.py`로 돌렸다. 기대대로 빨갰고 두 시험이 빨개졌다.

## 남은 일

1. 셀프 리뷰 `/code-review origin/dev`(서브에이전트에게 시험, 빌드, 변이, 커밋, e2e를 돌리지 말라고 알린다).
2. 커밋(슬롯, 백그라운드) 뒤 티켓을 `done`으로 바꾸고 칸을 표시해 `uv run python tools/plan_table.py`와 함께 커밋. `끝` 줄은 쓰지 않는다(11, 08, 09, 13이 열려 있다).
3. 위젯 테스트 페이지 e2e, `-m llm_portal`(`uv run --env-file ../../../.env pytest -m llm_portal`), 위젯 관리 화면 e2e, `visual:widget-admin`(새 스토리의 정답은 `visual:widget-admin:update`로 만들고 사진을 눈으로 본다). 모두 슬롯 대상이다. 스토리 테스트는 아직 한 번도 돌리지 않았다.
4. PR 직전 `coderabbit-review`, PR은 `feat!:` 접두와 base `dev`, `bind_pr`, 병합은 워크트리의 `merge.md` "워크트리에서 병합할 때", 회고와 다음 지시문.

## 이 PC의 실행 규칙 (중재 세션이 알려 온 것)

메모리 때문에 무거운 실행(커밋, `run_checks`, 파일 하나짜리를 포함한 pytest·vitest, web 검증, 변이, e2e)을 한 번에 한 세션만 돌린다. 돌리기 전에 "커밋 실패 중재 처리" 세션(`local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0`)에 "슬롯 요청"을 보내 신호를 받고, 끝나면 "슬롯 반납"을 보낸다. 서브에이전트에도 알린다. 훅은 건너뛰지 않고 커밋 제목은 72자 이하다. 지금 쥔 슬롯은 없다.

## 인계

제목을 `feature/12-close-sites-without-a-login-server (인계함)`으로 바꿨고 백그라운드 대기는 없다. 워크트리 잠금을 풀었다.

open-session을 부른다 2026-12-25T12:38:49Z
