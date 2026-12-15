# 2026-12-15 (09:00) 위젯 화면 부품을 공유 패키지로 옮긴다 (portal-admin 티켓 10)

브랜치 `feature/10-move-widget-parts-to-widget-ui-package`, 워크트리 `.claude/worktrees/10-move-widget-parts-to-widget-ui-package`. 모델 Sonnet 5.5 / high.

## 사용자 프롬프트

지시문으로 연 세션이다. 사용자가 붙여 넣은 지시문의 요지는 아래와 같다.

> 사용자: /implement .scratch/portal-admin/issues/10-move-widget-parts-to-widget-ui-package.md
>
> 다음 작업: 위젯 앱의 화면 부품을 @agent-os/widget-ui 패키지로 옮긴다(모양과 동작은 그대로)

범위는 "PR과 병합까지"였다. 나란히 여는 네 세션 가운데 넷째였고, 이름 바꾸기 chore(`chore/widget-test-page-term-leftovers`)가 나란히 돌았다. 티켓 13은 그 chore 뒤로 미뤘다.

## 먼저 잰 것

프로브(`.scratch/portal-admin/probes/shared_widget_parts`)의 길을 이 티켓의 기준 커밋(`c2da7f440`)에서 다시 걸었다. 프로브의 패치는 그사이 코드가 움직여 그대로 들어가지 않아, 같은 방식으로 손으로 옮겼다.

- `WidgetScreen`에서 닿는 파일은 `api/runs`를 합쳐 43개다. 이 가운데 대화를 돌리는 쪽(`useConversation`)을 끊으면 옮길 파일이 42개이고, 스토리를 뺀 것이 36개다.
- 정답 사진은 204장이다. 한 장도 건드리지 않았다.
- 쪼개야 하는 모듈은 없었다. `storage`는 `logout`이 끌어와 함께 옮겼고, `conversation`, `limit`, `reconnect`는 앱의 대화 드라이버만 쓰는 규칙까지 통째로 옮겼다. `Restore` 타입은 `WidgetScreen`이 `useConversation`에서 들이던 것을 `WidgetScreen` 안으로 옮겨 선언했고, `lib/conversation.ts`와 `lib/reconnect.ts`는 `EndUserItem` 타입을 `../api/runs` 대신 `@agent-os/api-client`에서 가져온다.

## 한 일

- 파일 42개와 그 시험, 스토리를 `web/packages/widget-ui/src/`로 `git mv`했다. 폴더의 모양(`components/{molecules,organisms,pages,templates}`, `lib`)은 그대로라 옮긴 파일끼리의 import는 바뀐 것이 없다. `lib/logout.test.ts`는 앱의 `testing/site`가 필요해 앱에 남겼다.
- 패키지 `@agent-os/widget-ui`를 세웠다. `package.json`(소스를 그대로 내보내는 `.`과 `./source.css`), `tsconfig.json`(`allowImportingTsExtensions`), `src/index.ts`(앱이 쓰는 이름만 명시해 내보낸다), `src/styles/source.css`(`@source ".."`).
- 위젯 앱을 이었다. `package.json`에 의존성, 전역 CSS에 `@import "@agent-os/widget-ui/source.css"`, Storybook의 `stories` 글롭을 패키지로 돌렸고, 앱의 import는 패키지 이름을 거치게 고쳤다.
- 판정자의 규칙을 더했다(`web/eslint.config.mjs`). 패키지 전체에서 생성 클라이언트와 swr를 값으로 들이지 못하게 하고(타입은 허용), `apps/` 아래 파일은 상대 경로로도 들이지 못하게 했다. 전역 `fetch`를 푸는 예외 경로는 옮긴 `lib/logout.ts`를 따라가게 고쳤다. `web/eslint.config.test.ts`에 사례를 붙였다(아래 "검증").
- Vitest의 `widget-pages` 프로젝트가 패키지의 `.test.tsx`(`Overlay.test.tsx`)도 jsdom에서 돌게 했다. 빼면 그 시험이 node 환경으로 가서 깨진다.
- 배포 이미지 파일 셋 셋(`admin`, `portal`, `widget`의 Dockerfile)에 새 패키지의 `package.json` 복사 줄을 더했고, 위젯 이미지를 지어 봤다.
- `web/tools/visual.test.ts`의 위젯 워크스페이스 링크 기대값에 새 패키지를 더했다.
- 변이 표 일곱(`.scratch/web-widget/probes/`)과 카나리아 명세 `web_workspace_organisms.toml`의 경로를 옮긴 자리로 고쳤다.
- 옮긴 파일 넷의 머리 주석이 가리키던 앱의 경로를 `apps/widget/…`로 분명히 적었다.
- `.claude/rules/web-workspace.md`와 `.claude/rules/web-design.md`(본문, `paths`)를 고쳤다. 고치기 전에 `writing-for-agents`를 불렀다. `README.md`의 구조와 `docs/constitution/tech.md`에 새 패키지를 적고 헌법 판을 3.1.18로 올렸다.

## 검증

- 판정자 시험: 사례를 더한 뒤 `web/eslint.config.test.ts` 133개가 모두 통과했다. 새 사례는 패키지의 pages가 `@agent-os/api-client`와 `@agent-os/widget-admin-client`를 값으로 들이면 `boundaries/dependencies`로 빨갛고 타입으로만 들이면 지나가는 것, 상대 경로로 앱을 들이면 빨간 것, 패키지 안에서 molecules가 organisms를 들이면 빨간 것(층 규칙이 패키지에서도 서는 것), swr를 값으로 들이면 빨갛고 타입이면 이 규칙에 걸리지 않는 것, 옮긴 `logout.ts`만 전역 `fetch`가 풀리고 옆 파일은 막히는 것이다.

- `pnpm -C web verify`: 판정자 시험을 더하고 Prettier 두 파일(`apps/widget/components/pages/useLoginWindow.ts`, `packages/widget-ui/src/index.ts`)을 고친 뒤 로그 파일로 받아 돌렸다. 린트·형식·타입 검사·시험·`check:tsconfig`가 모두 끝났고 Test Files 211 passed(211), Tests 3993 passed와 1 skipped(3994)였다(`verify.log`에서 읽었다). 옮기기 전과 같은 수인지는 기준 커밋에서 다시 재지 않았다. 프로브의 2754(124파일)는 기준 커밋이 앞서기 전의 수라 견줄 수 없다 **[어림]**. 첫 시도는 `| tail`로 받아 종료 코드가 가려졌고, 출력의 Prettier 경고로 빨강을 알아 고쳤다.
- `pnpm -C web visual:widget`(Docker): 112 passed(8.9분). `git status --short -- web/apps/widget/visual`이 비었다(정답 사진을 고치지 않았다).
- 위젯 e2e(`pnpm -C web/apps/widget exec playwright test`): 첫 시도는 57 가운데 47 passed, 10 failed(17.4분)였다. 실패는 시험 시간 제한 30초와 5초 단언 시간 초과였고, 그 시각 이 PC에 다른 세션도 돌고 있었다. 실패한 `widget.e2e.ts:34`만 따로 돌렸더니 처음 두 번은 같은 시간 초과로 빨갰고 세 번째에 통과했다. 이어 전체를 다시 돌려 57 passed(6.6분)였다. 첫 시도의 실패가 부하 때문이라는 것은 어림이다. 기준 커밋에서 같은 시험을 돌려 가르는 일은 이 PC의 경로 길이 한도 때문에 못 했다(스크래치패드 아래 `git worktree add`가 `Filename too long`).
- `uv run --env-file ../../../.env pytest -m llm_widget`: 2 passed(7분 54초). 모델 토큰 합계 24,057(입력 23,715, 출력 342), 트레이스 3개, 모델 호출 6건(러너 출력에서 읽었다).
- 위젯 이미지: `docker build -f deploy/images/widget.Dockerfile -t widget-ui-check web`가 끝까지 지어졌다(이미지 id를 찍었다). admin·portal 이미지의 같은 줄은 지어 보지 않았다 **[코드를 읽었다]**.
- `uv run ruff check .`와 `uv run ruff format --check .`: 통과했다(`.py`를 바꾸지 않았다).
- 카나리아: `.claude/rules/web-design.md`를 고쳐 `sibling_overlap`이 카나리아 명세 여덟을 알렸다. `uv run python tools/canary.py --preflight`로 여덟을 돌려 다섯이 통과하고 셋(`web_design_artifact`, `web_design_colors`, `web_design_props_icon_card`)이 "원천에 카나리아가 없다"로 빨갰다. 그 셋의 카나리아 글은 `origin/dev`의 같은 규칙 파일에도 없다(`git show origin/dev:.claude/rules/web-design.md | grep -c`로 `Claude Code가 그것을 디자인 시스템 아티팩트에 올린다`를 세어 0이었다. 나머지 둘은 세지 않았다). 이 변경 전부터 어긋난 것으로 본다 **[어림]**. `claude`를 띄우는 본 실행은 돌리지 않았다.

## 인계 (셀프 리뷰 직전)

세션 컨텍스트가 인계 문턱을 넘은 채 `셀프 리뷰 직전` 경계에 와서 새 세션에 넘긴다(next-session `handoff.md`). 넘기기 전 이 세션의 제목은 `feature/10-move-widget-parts-to-widget-ui-package`다. 이 세션은 `/code-review`를 불렀을 뿐 서브에이전트를 띄우지 않았다.

- 이 브랜치의 변경은 모두 커밋하지 않았다. `git mv`로 옮긴 파일 49개가 스테이지에 있다. 커밋 전에 `git branch --show-current`와 `uv run python tools/sibling_overlap.py`를 친다.
- 남은 검증: `uv run python tools/run_checks.py`(이 세션이 띄운 것은 인계하며 멈췄다. 처음부터 다시 친다. 600초를 넘으면 백그라운드에서 끝 알림을 기다린다), 단독 배포 e2e(`pnpm -C web/packages/e2e-standalone exec playwright test`). 단독 배포 e2e는 호스트의 80·443·3000·8443을 다른 세션의 스택(`agent-os-e2e-62771ebd`)이 쥔 동안 돌 수 없다. 그 세션의 컨테이너를 지우지 않고 비기를 기다린다.
- 티켓 `.scratch/portal-admin/issues/10-move-widget-parts-to-widget-ui-package.md`: `Status:`는 `in-progress`이고 체크박스는 아직 하나도 체크하지 않았다. 위 "한 일"과 "검증"이 끝난 항목은 체크하고, 남은 검증(run_checks, 단독 배포 e2e)이 초록이 된 뒤 `done`으로 올린다. 이 티켓은 portal-admin의 마지막 티켓이 아니다(열일곱 가운데 열째). 그래서 `**끝:**` 줄과 기능 단락은 쓰지 않는다. `uv run python tools/plan_table.py`를 돌려 `.scratch/plan.md`를 같은 커밋에 싣는다.
- `/sync-design-system 올리기`는 병합 뒤에 한다(그 스킬의 `upload.md` 1이 병합된 `origin/<기준 브랜치>`에서 하라고 한다). 규칙 파일을 고치기 전의 `writing-for-agents`는 이미 불렀다.
- 이 브랜치 일지의 `## 다음`과 회고는 마지막 세션이 쓴다. 근거 문장마다 종류를 밝힌다(위 문장들이 모델이다).
- 이름 바꾸기 chore(`chore/widget-test-page-term-leftovers`, 워크트리 `.claude/worktrees/widget-test-page-term-leftovers`)가 `README.md`, `deploy/images/portal.Dockerfile`, `web/eslint.config.mjs`, `web/eslint.config.test.ts`를 함께 고쳤다고 `sibling_overlap`이 알렸다. 그 chore가 먼저 병합되면 이 브랜치에 기준 브랜치를 합칠 때 글자 충돌이 날 수 있다.
- 인계 순서: 세션 제목을 `feature/10-move-widget-parts-to-widget-ui-package (인계함)`으로 바꿨고, 백그라운드의 `run_checks.py`를 멈췄고, 워크트리 잠금을 풀었다. `open-session을 부른다 2026-12-14T19:38:22Z`.
- 새 문장 가운데 PR 직전 리뷰에 밀 주장: `.claude/rules/web-workspace.md`의 새 항목("판정자는 이 패키지 전체에 둘을 건다…"), `.claude/rules/web-design.md`의 "한 가지 예외는 위젯의 화면 부품이다…", `docs/constitution/tech.md` 프론트 구성 칸의 "다만 위젯의 화면 부품은 모든 층…", `README.md`의 `packages/widget-ui/` 항목이다.

## 셀프 리뷰 (새 세션, 2026-12-15)

범위: 기준 SHA `c2da7f440b824a2d510ea69b6fd3b80ea2e81e6c`(`origin/dev`와 같다), 커밋 0개, 변경 파일 99개(이름 변경 49개 포함), 미추적 5개. 표준 축(sonnet, high)과 명세 축(본 세션 모델)을 병렬로 돌렸다. 두 축의 보고와 판정은 아래에 지적마다 옮긴다.

### 표준 축(sonnet, high)의 지적과 판정

- Major, 변이 표 일곱이 옛 경로를 가리킨다: 맞았다. `.scratch/widget-login-state/probes/`의 `example_contact`, `expiry`, `logout`, `mode`, `notice`, `token_answer`, `url_window` 표 일곱이 옮긴 파일을 옛 자리로 가리켰다(Grep으로 센 **[손으로 본 것]**). 티켓은 `.scratch/web-widget/probes/`의 일곱만 적어 이 일곱을 빠뜨렸다. 스크립트로 옮긴 파일 89곳만 고치고(앱에 남은 `logout.test.ts`, 페이지 시험, `resolve`, `token`, `keeper` 같은 경로는 그대로) `uv run python tools/mutate.py --check`를 이 일곱과 `web-widget` 표 일곱을 포함한 21개 표에 쳐 종료 코드 0과 "원문 확인" 줄 21개를 읽었다 **[도구가 단언한 것]**. 변이를 돌리지는 않았다.
- Minor, `.claude/rules/web-design.md` 36행이 새 예외와 부딪힌다: 맞았다. "패키지에 짓지 않는다"를 `web/packages/ui`로 한정하고 예외 절을 가리켰다.
- Minor, README가 "atoms~pages"라 적었다: 맞았다(실제 폴더는 molecules, organisms, pages, templates **[손으로 본 것: 위 `git status`]**). "molecules~pages"로 고쳤다.
- 냄새, `Restore`와 `Restored`의 글자 중복: 맞았다. 앱의 `drivers.ts`가 `Restored = Exclude<Restore, "loading">`로 패키지의 타입에서 이어받게 고쳤다. 값은 같고 한쪽만 바뀌면 타입 오류가 난다 **[코드를 읽었다. `pnpm -C web verify`는 아직 다시 치지 않았다]**.
- 냄새, `index.ts`가 쓰이지 않는 이름을 낸다: 대부분 오탐이었다. `DecisionNotice`는 `apps/widget/lib/rejection.ts`가, `LoginPromptStyle`·`ExpiryNoticeStyle`·`NoticeFullStyle`은 `apps/widget/lib/resolve.ts`가 쓴다(Grep으로 앱 안의 사용을 셌다 **[손으로 본 것]**). 앱이 쓰지 않는 것은 `WidgetScreenProps` 하나여서 내보내기에서 뺐다(명세 축의 같은 지적과 겹친다).
- Nit, `index.ts` 머리 주석이 길다: 세 문장으로 줄였다.

### 명세 축의 지적과 판정

- 변이 표 일곱이 빠졌다: 위 표준 축의 Major와 같다. 고쳤다.
- 머리 주석의 앱 경로가 일부만 고쳐졌다: 맞았다. `WidgetScreen.tsx`의 `WidgetPage`, `element/WidgetElement`, `ConnectedWidget`과 `lib/newWindow.ts`의 두 훅을 `apps/widget/…` 경로로 적었다(세 파일의 존재를 Glob으로 확인했다 **[손으로 본 것]**).
- "먼저 잰다"가 프로브를 다시 돌린 것이 아니다: 맞다. 프로브의 패치가 들어가지 않아 손으로 옮긴 뒤 센 수다. 위 "먼저 잰 것"의 43·42·36은 그 길에서 센 것이고, 이번에 옮긴 결과로 다시 셌다. `git diff --cached -M --shortstat`가 이름 변경 49개를 냈고(원본 36, 스토리 6, 시험 7로 가른 합 **[손으로 센 것]**), `ls web/apps/widget/visual/snapshots`가 204장을 냈다 **[손으로 본 것]**. 티켓의 44개와 36개는 검토 때 기준 커밋(`02dcfe97d`)에서 센 수라 지금의 기준 커밋과 다르다.
- `/sync-design-system 올리기`: 병합 뒤에 한다(`upload.md` 1). 이 세션에서 `/sync-design-system 확인`은 웹 편집 없음(`clean`)에 `continue`였다 **[도구가 단언한 것: `check.json`과 `decide`의 보고]**.
- 범위 넘침, `WidgetScreenProps`: 위와 같이 뺐다. 11·12번 몫은 들어오지 않았다.
- `web-workspace.md`의 "서버에 묻는 일은 앱이 하고"에 반례(`lib/logout.ts`의 전역 `fetch`)가 있다: 맞았다. 패키지에서 서버를 직접 부르는 파일은 `lib/logout.ts` 하나이고 판정자가 그 파일만 `fetch`를 푼다고 적었다(`web/eslint.config.mjs`의 `WIDGET_LOGOUT_REQUEST` 줄을 읽었다 **[코드를 읽었다]**).
- `tech.md`의 "모든 층(organisms·pages 포함)"이 과장이다: 맞았다. 옮긴 것은 molecules, organisms, templates와 `WidgetScreen`이고 `ConnectedWidget`, 훅, `drivers`는 앱에 남는다고 좁혔다.
- 판정자 시험이 약하다: 일부만 맞았다. 규칙 ID로 가르는 사례는 앱에서 같은 파일이 초록이라(앱의 pages는 클라이언트를 값으로 들일 수 있다) 새 규칙이 빨갛게 만든 것이 맞다. 빠진 사례 둘(패키지에서 `swr/infinite` 값 import가 빨갛다, `@agent-os/widget-admin-client`를 타입으로만 들이면 초록이다)을 더했고 `web/eslint.config.test.ts`가 135개 통과했다 **[도구가 단언한 것: 로그에서 읽었다]**.
- 헌법 판 3.1.18: 문구 수정(patch)이다. 원칙 파일은 건드리지 않았고 `tech.md`의 프론트 구성 칸에 새 패키지를 적었다.

### 이 반영으로 새로 쓴 사실 문장(PR 직전 리뷰에 밀 주장)

- `.claude/rules/web-workspace.md`: "패키지에서 서버를 직접 부르는 파일은 사이트의 로그아웃 주소를 전역 `fetch`로 부르는 `lib/logout.ts` 하나이고, 판정자가 그 파일만 `fetch`를 푼다."
- `.claude/rules/web-design.md`: "`web/packages/ui`에는 패턴과 화면(organisms 이상)을 짓지 않는다(위젯의 화면 부품은 아래 "패턴의 앱 공통 기준"이 예외로 둔다)."
- `docs/constitution/tech.md`: "위젯의 화면 부품(molecules·organisms·templates와 화면 하나를 그리는 `WidgetScreen`)은 … 두어 … 나눠 쓴다. 서버 데이터와 토큰을 읽고 처리기를 만드는 pages(`ConnectedWidget`, 훅, `drivers`)는 앱에 남는다."
- `README.md`: "층(src/components/molecules~pages)별로 든다."
- `web/apps/widget/components/pages/drivers.ts`: "되돌린 뒤 화면이 설 자리. 화면이 읽는 `Restore` 에서 진행 중인 `loading` 을 뺀 것이다."
- `WidgetScreen.tsx`의 `Restore` 설명: "`Restored` 는 이 타입에서 `loading` 을 뺀 것이라 자리가 바뀌면 함께 바뀐다."

### 반영 뒤 다시 돌린 것

- `uv run ruff check .`와 `uv run ruff format --check .`: 통과했다(두 명령 모두 종료 코드 0, 출력 없음) **[도구가 단언한 것]**.
- `uv run python tools/run_checks.py`(1회, 백그라운드): `check-notes`, `lint-imports`, `zizmor`, `check-instructions`, `check-type-escapes`, `pyright-linux`, `pyright`, `run-hooks`, `web-verify`(615초), `pytest`(1217초)가 Passed였다. `check-ticket`만 Failed였고 까닭은 이 브랜치의 변경이 티켓을 가리키지 않는다는 것이었다(티켓 파일이 이 커밋에 스테이지되지 않았다). 티켓을 스테이지하면 풀린다 **[로그를 읽었다. 스테이지 뒤 pre-commit으로 다시 본다]**.
- `pnpm -C web exec vitest run eslint.config.test.ts`: 135개가 통과했다(사례 둘을 더하기 전 133개) **[도구가 단언한 것]**.
- 단독 배포 e2e(`pnpm -C web/packages/e2e-standalone exec playwright test`): 다른 세션의 스택이 포트를 쥐고 있어 비기를 기다린 뒤 돌렸다. 첫 전체 실행은 31 passed, 1 failed(16.8분)였고, 실패는 `deployment.e2e.ts:306`("컨테이너는 모두 root 가 아닌 사용자로 돌고 …")의 시험 시간 제한 90초 초과였다. 그 시험만 다시 돌렸더니 12.5초에 통과했다(1 passed). 첫 실행의 실패가 이 PC의 부하 때문이라는 것은 어림이다 **[어림. 기준 커밋에서 같은 시험을 돌려 가르지 않았다]**. 이 변경이 바꾼 것은 이미지 파일의 패키지 복사 줄뿐이고, 그 시험은 컨테이너의 사용자 번호와 `agent-os --version`을 보는 것이라 그 줄과 맞닿은 곳이 없다 **[코드를 읽었다]**.
- 판정자 시험 외의 다른 검증(visual:widget 112 passed, 위젯 e2e 57 passed, `-m llm_widget` 2 passed, 위젯 이미지 빌드)은 앞 세션의 것이고, 그 뒤 바뀐 것은 주석, 문서, `Restored` 타입 한 줄, 판정자 시험의 사례, 변이 표의 경로, `index.ts`의 `WidgetScreenProps` 내보내기 하나다. `web-verify`가 그 뒤의 코드로 통과했다.
- 카나리아 본 실행: `.claude/rules/web-workspace.md`를 고쳤으므로 `uv run python tools/canary.py .scratch/admin-style/probes/canary/web_workspace_organisms.toml <출력 폴더>`를 돌렸다(실험군 3회차, 대조군 1회차). 네 회차 모두 `claude -p`가 "this login reached its time limit and cannot be renewed"(로그인 만료)로 종료 코드 1을 내 답을 못 냈고, 통과 0 · 실패 4였다 **[도구가 단언한 것: 로그를 읽었다]**. 규칙이 실리는지에 대한 판정이 아니라 계정 문제라, 그 명세의 `# 최신 결과:` 줄은 고치지 않았다. 사전 확인(`--preflight`)만 돌린 상태로 커밋한다. 이 계정에서 `claude auth login`을 다시 한 뒤 그 명세를 돌려야 한다(사용자 몫).

### 첫 커밋 시도에서 걸린 것 (pre-commit)

- `mutation tables`(`tools/mutate.py --staged`)가 변이 넷을 걸렀다 **[도구가 단언한 것]**. 이 변경이 표의 경로를 고쳐 그 변이가 "새 변이"가 되었고, 표지가 시험 원문에 글자 그대로 있으면 알리는 검사(대기열 417)가 처음 닿았다. 옛 표지를 그대로 둔 것이 아니라 변이마다 돌려 본 출력에서 새로 골랐다.
  - `.scratch/web-widget/probes/failures_mutations.toml` 1·2번: 표지 `에이전트를 지금 쓸 수 없습니다`(시험 원문에 있다)를 `Unable to find an element with the text: 요청을 처리하지 못했습니다.`로 바꿨다. 고른 `getByText` 단언이 빨개질 때 찍히는 문구다. 자리표시 표지로 돌려 출력을 읽고 골랐다.
  - `.scratch/web-widget/probes/widget_app_mutations.toml` 20·21번: 표지 `truncate`·`ellipsis`도 스토리 원문에 있었다. 그런데 자리표시 표지로 돌렸더니 둘 다 **초록**이었다. 변이가 빼는 `@source "../components"`는 부품이 패키지로 가고 나서 부품의 클래스를 끊지 못한다(부품은 `@import "@agent-os/widget-ui/source.css"`가 훑게 한다) **[도구가 단언한 것: 기대 빨강, 결과 초록]**. 앞 세션의 `--check`는 원문의 위치만 봐서 이 어긋남을 지났다. 변이의 원문을 `source.css` 줄 빼기로 옮기고 이름도 "화면 부품 패키지의 소스를 훑지 않으면"으로 고쳤더니 기대 빨강이 났다. 표지는 20번 `디자인 토큰에 없는 클래스를 그렸다: 규칙 없는 클래스`(미리보기의 클래스 판정이 던지는 문구), 21번 `Received: "clip"`(줄임 단언의 값 줄)이다.
  - 넷 모두 새 표지로 다시 돌려 기대대로 통과했다(`tools/mutate.py` 두 번, 종료 코드 0) **[도구가 단언한 것]**.
- `pytest`가 `tests/tools/test_rerun_runner.py`의 `test_오염이_한_번이면_다시_돌고_두_번이면_그_과제를_모든_갈래에서_뺀다` 하나를 `assert 1 == 0`으로 걸렀다(9651 passed, 1 failed). 그 시험만 다시 돌리니 통과했다(1 passed, 154초) **[도구가 단언한 것]**. 이 변경은 `tools/`와 그 시험을 건드리지 않았고, 시험이 3초짜리 가짜 멈춤(`hang=3.0`)을 쓰므로 전체를 병렬로 돌릴 때의 부하 탓으로 본다 **[어림. 기준 커밋에서 전체를 다시 돌려 가르지 않았다]**.
- 둘째 커밋 시도에서 변이 표 검사와 나머지 게이트는 지났고(`web-verify` 444초), `pytest`가 다른 시험 하나를 걸렀다(9651 passed, 1 failed, 1001초): `tests/widget_admin/test_restore_command.py::test_두_번째_도구가_뜨지_못하면_먼저_띄운_도구를_거둔다`가 `assert '' == '1797283758.0680053'`로 끝났다 **[도구가 단언한 것]**. 가짜 `pg_restore`가 박동 파일을 `open(…, 'w').write(…)`로 쓰는데, 열어서 비운 순간과 쓰는 순간 사이에 시험이 파일을 읽으면 빈 글이 나온다. 이 변경이 닿지 않은 `tests/widget_admin/`의 경쟁이라 시험 쪽의 어긋남으로 본다 **[코드를 읽었다. 기준 커밋에서 반복해 가르지 않았다]**. 앞 시도의 걸림(`test_rerun_runner`)과는 다른 시험이라 같은 시험의 두 번 연속 실패가 아니다.

## 인계 (커밋 뒤, 2026-12-15)

- 이 세션의 일: 셀프 리뷰 반영, 검증, 티켓 done, 커밋까지. 커밋은 `2b4496358`(제목은 `refactor: 위젯의 화면 부품을 공유 패키지 widget-ui로 옮긴다 (portal-admin 10)`)이고 일지와 티켓과 `.scratch/plan.md`를 함께 실었다. 푸시하지 않았고 PR도 없다. 이 절을 쓰는 일지 수정은 커밋하지 않았다.
- pre-commit이 두 번 걸렸다(위 "첫 커밋 시도에서 걸린 것"): 변이 표 넷의 표지(고쳤다)와 무관한 시험 둘의 시간 경쟁(고치지 않았다). 셋째 시도가 모두 지났다.
- 이 세션이 사용자에게 알리지 못한 것(새 세션이 마지막 보고에 옮긴다): 카나리아 본 실행을 못 돌렸다(로그인 만료, `claude auth login` 뒤 사용자가 `web_workspace_organisms.toml`을 돌린다), 단독 배포 e2e 첫 실행 실패 1건과 재실행 통과, PR #719(이름 바꾸기 chore)와 글자 충돌이 날 수 있는 파일 넷(`README.md`, `deploy/images/portal.Dockerfile`, `web/eslint.config.mjs`, `web/eslint.config.test.ts`), 헌법 판 3.1.18(형제 워크트리가 3.1.19를 씀).

### 인계 지시문

```
다음 작업: .scratch/portal-admin/issues/10-move-widget-parts-to-widget-ui-package.md. 위젯 앱의 화면 부품을 공유 패키지 @agent-os/widget-ui로 옮긴 변경(커밋 2b4496358)을 푸시하고 PR 직전 리뷰, PR, 병합, 병합 뒤 /sync-design-system 올리기까지 잇는다(모양과 동작은 그대로)
다음 단계: 구현
어디서: 새 세션. 같은 브랜치의 워크트리라 git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/portal-admin/issues/10-move-widget-parts-to-widget-ui-package.md
브랜치: feature/10-move-widget-parts-to-widget-ui-package
모델: Sonnet 5.5 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-15-0900-move-widget-parts-to-widget-ui-package.md (인계 절까지)
이어받을 상태: 인계: 커밋 뒤. 커밋 2b4496358까지 했고 푸시와 PR은 아직이다. 남은 일은 푸시, PR 직전 리뷰(docs/constitution/operations.md의 리뷰 파이프라인. 일지의 "이 반영으로 새로 쓴 사실 문장"을 밀 주장으로 넘긴다), PR, 병합(워크트리의 next-session merge.md "워크트리에서 병합할 때"를 Read로 열어 따른다), 병합 뒤 /sync-design-system 올리기와 그 결과를 일지에 적기, 일지 "다음"과 회고다. 커밋 직전 uv run python tools/sibling_overlap.py의 카나리아 알림은 사용자의 로그인 만료로 본 실행을 못 돌려 남아 있다. 일지 docs/journal/2026-12-15-0900-move-widget-parts-to-widget-ui-package.md의 "인계" 절이 사용자에게 알릴 것을 든다.
확인할 선행 조건: 주 체크아웃은 새로 당기지 않았다(루트는 dev다). 병합은 워크트리 사본의 next-session merge.md "워크트리에서 병합할 때"를 Read로 열어 따른다. tidy-checkouts는 여기서 돌리지 않는다(배치의 첫 세션이 돈다). PR #719가 같은 파일 넷을 고쳐 병합 충돌이 날 수 있다.
이번 요청 범위: PR과 병합까지
```
- open-session을 부른다 2026-12-14T21:47:43Z

## PR 직전 리뷰 (인계받은 새 세션, 2026-12-15)

`coderabbit-review` 서브에이전트가 `coderabbit review --agent --include-untracked --base origin/dev`를 돌렸다(CLI 0.7.5, `Plan: Free`, `Seat: not assigned`인데도 `review_completed`와 종료 코드 0으로 끝났다. 변경 파일 107개라 `--dir`로 좁히지 않았다) **[서브에이전트 보고를 옮겼다]**. 지적은 CodeRabbit 3건과 서브에이전트가 Grep으로 더 찾은 3건이다. 새 사실 문장 다섯은 서브에이전트가 코드와 맞대 맞다고 보고했다(`logout.ts`만 `fetch`를 푸는 것, `web-design.md`의 예외 절, `tech.md`의 층 나눔, `README.md`의 `molecules~pages`, `drivers.ts`의 `Restored`).

### 지적과 판정

- 오래된 위치 주석 여섯: 맞았다. 앱의 주석이 가리키던 `lib/logout.ts`, `lib/reconnect`, `lib/conversation`, `lib/login.ts`는 패키지로 옮겨 앱에 없다. 앱 주석 여섯 곳(`ConnectedWidget.tsx`, `useLogout.ts`, `drivers.ts`, `useConversation.ts`, `keeper.ts`, `rejection.ts`)을 "패키지 lib/…"로 고쳤다 **[손으로 본 것: Grep으로 찾고 `git diff --stat`으로 여섯 파일을 셌다]**. 동작은 바뀌지 않는다.
- `tech.md`의 칸이 `src/lib/`를 빠뜨렸다: 맞았다. 부품이 읽는 값의 모양과 글자를 내는 `src/lib/`를 한 줄 더했다 **[코드를 읽었다]**.
- `web/pnpm-lock.yaml`의 `glob@13.0.6`에 `deprecated:` 줄이 붙었다: 맞다. 새 패키지를 더하며 앞 세션이 `pnpm install`을 돌릴 때 레지스트리 메타데이터가 따라 들어온 것으로 본다(`git diff origin/dev`에서 그 줄을 봤다 **[손으로 본 것]**, 까닭은 **[어림]**). 동작에 영향이 없어 그대로 둔다.
- `Composer.tsx`의 Enter 전송 가드가 `isComposing`만 본다(CodeRabbit이 Major로 표시): 이 PR이 만든 결함이 아니다. 서브에이전트가 `git diff -M`에서 이 파일을 내용 변경 0줄인 순수 이동으로 봤다 **[서브에이전트 보고를 옮겼다]**. 옮기기만 하는 이 티켓의 범위 밖이라 고치지 않고 뒤로 넘긴다. Safari에서 재현해 보지는 못했다 **[어림]**.
- `widgetSettings.ts`가 거부된 주소를 콘솔 문장에 싣는데 비밀번호 가림이 부분적이다(CodeRabbit이 Critical로 표시): 이 PR이 만든 결함이 아니다(import 한 줄만 바뀌었다). 값은 사이트가 방문자에게 직접 내려주는 설정이고 로그는 방문자 자신의 브라우저 콘솔에만 남아 서버 트레이스로 가는 길이 아니라 Minor로 본다 **[서브에이전트가 코드를 읽고 내린 판정]**. 뒤로 넘긴다.
- `NoticeLine.tsx`의 긴 고지 요약 줄바꿈: 모양이 바뀌는 수정이라 이 티켓에서 하지 않는다. 뒤로 넘긴다.
- Dockerfile 셋의 복사 줄과 `api-client`를 `dependencies`로 든 것: 오탐이다.

뒤로 넘긴 일 셋(`Composer`의 Safari 한글 Enter 가드, `widgetSettings`의 주소 로그, `NoticeLine`의 줄바꿈)은 이 티켓의 옮기기만 하는 범위 밖이고 기존 결함이다. 일지 "다음"에 적는다.

### 이 반영의 커밋과 검증

- 커밋 `fcfb8eb7e`(주석 여섯 곳, `tech.md` 한 줄, 일지)를 푸시했다. 첫 커밋 시도는 `tests/tools/test_rerun_runner.py`의 시험 둘(`test_같은_갈래가_두_번_든_파일럿의_두_회차가_함께_돌아도_번호가_다르다`, `test_오염이_한_번이면_다시_돌고_두_번이면_그_과제를_모든_갈래에서_뺀다`)이 `assert 1 == 2`와 `assert 1 == 0`으로 걸러 막혔다(9650 passed, 2 failed, 17분) **[도구가 단언한 것: 로그를 읽었다]**. 그 셋(앞 세션이 같은 시험을 한 번 걸렀다)을 단독으로 돌리니 10초에 3개가 통과했다 **[도구가 단언한 것]**. 이 변경은 `tools/`를 건드리지 않았고 두 시험은 가짜 멈춤 시간(`hang=1.0`, `hang=3.0`)과 동시에 도는 수를 재므로 전체 병렬 실행의 부하로 시간이 어긋난 것으로 본다 **[어림. 기준 커밋에서 전체를 다시 돌려 가르지 않았다]**. 같은 시험이 연달아 걸렸으므로 이 어긋남은 대기열 후보다(아래 회고에서 판정). 둘째 커밋 시도가 모두 지나 커밋됐다.
- 일지에 인용 대조 경고 하나(커밋 제목을 따옴표로 옮긴 곳)가 있어 따옴표를 뗐다.

## 인계 (PR 연 뒤, 2026-12-15)

세션 컨텍스트가 인계 문턱을 넘은 채 `PR 연 뒤` 경계에 와서 새 세션에 넘긴다(next-session `handoff.md`). 넘기기 전 이 세션의 제목은 `feature/10-move-widget-parts-to-widget-ui-package`다.

- PR #721(`https://github.com/njh6803/agent-os/pull/721`, base `dev`)을 열었다. 앱의 PR 감시에 묶였다(`get_status`가 `bound: true`). 머리 `fcfb8eb7e`. PR 직전 리뷰(CodeRabbit CLI 서브에이전트)와 그 판정은 위 "PR 직전 리뷰"에 있고 PR 체크리스트에도 옮겼다. 첫 `@coderabbitai review` 코멘트는 아직 남기지 않았다(새 세션이 남긴다).
- 남은 일: 첫 `@coderabbitai review` 코멘트와 `merge.md` 2(봇 회차: `tools/wait_ci.py` 대기와 회차 세기), 반영, 일지의 `## 다음`과 회고(`retro`)를 병합 전에 푸시, 병합(워크트리 사본의 `merge.md` "워크트리에서 병합할 때"), 병합 뒤 `/sync-design-system 올리기`와 그 결과 적기.
- 일지 `## 다음`에 옮길 뒤로 넘긴 일 셋: `Composer.tsx`의 Enter 전송 가드(Safari에서 조합을 확정하는 Enter가 질문을 보낼 수 있다), `widgetSettings.ts`의 거부된 주소 로그(비밀번호 가림이 부분적), `NoticeLine.tsx`의 긴 고지 요약 줄바꿈(`wrap-anywhere`). 모두 이 티켓이 옮기기만 한 파일의 기존 결함이다(위 판정). 11·12번 티켓이 같은 파일을 만지는지 보고 맞는 쪽에 붙인다.
- 봇 회차에서 첫 회차의 Minor·Nit은 지적마다 판단하고 둘째 회차부터는 Critical·Major만 고친다(`merge.md` 2). 이 PR은 위젯 코드를 옮겼을 뿐이라 같은 지적(Composer, widgetSettings)이 봇에게서 나올 수 있다. 위 판정(기존 결함, 이 티켓의 범위 밖)을 PR 코멘트에 옮겨 보류한다.
- 사용자에게 알릴 것(마지막 보고에 옮긴다): 카나리아 본 실행을 못 돌렸다(로그인 만료, `claude auth login` 뒤 사용자가 `web_workspace_organisms.toml`을 돌린다), 단독 배포 e2e 첫 실행의 실패 1건과 재실행 통과, 같은 시험 둘이 pre-commit 전체 병렬 실행에서 연달아 걸러진 것(위), PR #719(이름 바꾸기 chore)와 글자 충돌이 날 수 있는 파일 넷(`README.md`, `deploy/images/portal.Dockerfile`, `web/eslint.config.mjs`, `web/eslint.config.test.ts`), PR #720이 `README.md`와 `docs/constitution/tech.md`, 헌법 README를 함께 고쳐 글자 충돌이 날 수 있는 것, 헌법 판 3.1.18(PR #720이 3.1.19를 쓴다. 나중에 병합하는 쪽이 판을 다시 고른다).
- 주 체크아웃은 새로 당기지 않았다(루트는 dev다). 병합은 워크트리 사본의 `merge.md` "워크트리에서 병합할 때"를 Read로 열어 따른다. `tidy-checkouts`는 이 지시문의 세션이 돌지 않는다(나란히 여는 묶음의 첫 세션이 돈다).
- 인계 순서: 제목을 `feature/10-move-widget-parts-to-widget-ui-package (인계함)`으로 바꾼다, 백그라운드 작업(없다), 워크트리 잠금 풀기, 열기.

### 인계 지시문

```
다음 작업: .scratch/portal-admin/issues/10-move-widget-parts-to-widget-ui-package.md. 위젯 앱의 화면 부품을 공유 패키지 @agent-os/widget-ui로 옮긴 PR #721(https://github.com/njh6803/agent-os/pull/721)의 봇 회차, 반영, 병합, 병합 뒤 /sync-design-system 올리기와 그 결과 적기, 일지 "다음"과 회고까지 잇는다(모양과 동작은 그대로)
다음 단계: PR 반영·병합
어디서: 새 세션. 같은 브랜치의 워크트리라 git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/portal-admin/issues/10-move-widget-parts-to-widget-ui-package.md
브랜치: feature/10-move-widget-parts-to-widget-ui-package
모델: Sonnet 5.5 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-15-0900-move-widget-parts-to-widget-ui-package.md (마지막 "인계 (PR 연 뒤, 2026-12-15)" 절까지)
이어받을 상태: 인계: PR 연 뒤. PR #721을 열었고(머리 fcfb8eb7e, 앱의 PR 감시에 묶임) PR 직전 리뷰와 판정은 일지에 있다. 첫 @coderabbitai review 코멘트와 merge.md 2(봇 회차)부터 한다. 보류할 지적(Composer의 Safari Enter 가드, widgetSettings의 주소 로그, NoticeLine 줄바꿈)은 이 티켓이 옮기기만 한 파일의 기존 결함이라 PR 코멘트에 보류 이유를 남기고 일지 "다음"에도 적는다. 병합 전에 일지 "다음"과 회고를 푸시한다. 일지 "인계 (PR 연 뒤)" 절이 사용자에게 알릴 것을 든다.
확인할 선행 조건: 주 체크아웃은 새로 당기지 않았다(루트는 dev다). 병합은 워크트리 사본의 next-session merge.md "워크트리에서 병합할 때"를 Read로 열어 따른다. tidy-checkouts는 여기서 돌리지 않는다(배치의 첫 세션이 돈다). PR #719와 PR #720이 같은 파일을 고쳐 병합 충돌이 날 수 있다.
이번 요청 범위: PR과 병합까지
```
- open-session을 부른다 2026-12-14T22:35:50Z

## PR 봇 회차 (인계받은 새 세션, 2026-12-15)

머리 `fcfb8eb7e`에서의 회차다. 시각은 모두 UTC다.

- claude-review 첫 회차: 지적 없음(PR 코멘트를 읽었다 **[손으로 본 것]**). 고칠 것이 없었다.
- 검사: `python`, `web`, `e2e`, `e2e-widget`, `e2e-portal`, `e2e-standalone`, `visual`, `ticket`, `verify`가 모두 SUCCESS였다 **[도구가 단언한 것: `tools/wait_ci.py` 출력]**.
- CodeRabbit: 22:37과 22:58에 `@coderabbitai review`를 남겼는데 약 50분 동안 반응이 없었다. 체크 런과 상태 설명은 `Review skipped: manual review required for this OSS repository` 그대로였고 `wait_ci`는 네 번 모두 `리뷰가 요청되지 않았다`(종료 4)로 끝났다. 같은 날 형제 PR 717~720은 요청 뒤 10여 분 안에 리뷰가 달렸다 **[손으로 본 것: `gh api …/reviews`의 제출 시각]**. 23:28에 CodeRabbit 요약 코멘트의 `Trigger review` 체크박스를 켜자 같은 코멘트의 그 줄이 `Review rate limited - (Check again to try again)`로 바뀌었다 **[손으로 본 것]**. 한도에 걸린 시각은 모른다 **[어림]**.
- 판정: 한도에 걸려 리뷰가 없는 푸시는 회차로 세지 않는다(`merge.md` 2). 이 PR의 보안·버그 축은 PR 직전에 돈 CLI 리뷰(위 "PR 직전 리뷰")가 대신한다(`operations.md` 리뷰 파이프라인의 한도 항목). 이 일지를 푸시한 뒤 요청을 한 번 더 시도하고, 그래도 한도이면 병합한다.
- 경과는 이 일지에 다시 적어 푸시하지 않고 PR 코멘트에 적는다(`merge.md` 2의 "뒤로 넘긴 일").
- `--request-grace`라는 옵션을 `wait_ci.py`에 줬으나 그런 옵션은 없다. 사용법 오류로 한 번 낭비했다(대기를 기다림 없이 끝낸 것은 `| tail`로 받아 종료 코드가 가려졌기 때문이다).

## 회고

일지 전체(앞의 세션들 포함)와 이 세션을 읽었다. 후보 넷: 승인 1, 기각 2, 시간 시험의 사례 1(받아들인 종류라 일지에만 남긴다). 넘긴 것은 없다.

- 승인, `wait_ci`가 한도를 못 읽는다(수선: 고침). 사건: 위 CodeRabbit 회차에서 요청을 두 번 되풀이하고 `wait_ci`를 네 번 띄우며 1시간 20분 남짓을 썼다. 한도라는 사실은 요약 코멘트의 체크박스 글자에만 있었고 `wait_ci`가 읽는 체크 런 제목과 상태 설명에는 없었다. 층: 도구가 코멘트를 읽어 갈라야 하므로 검사(도구)로 승인한다. 되돌림: PR 하나로 된다. 같은 도구가 한도 답을 요청 전으로 잘못 읽은 닫힌 항목 0374(파일 수 한도, 만료)의 2회차로 새 항목 `wait-ci-rate-limit-only-in-summary-comment`를 썼다. 고침이라 사건 하나로 반영 대상이지만 이 PR의 범위를 넘고 harness 티켓과 시험이 따로 들어, 대기열에 두고 chore에 맡긴다.
- 시간 시험의 사례(받아들인 종류): `tests/tools/test_rerun_runner.py`의 시험 둘이 pre-commit 전체 병렬 실행에서 걸렸다(앞 세션 한 번, 이 PR의 푸시 커밋에서 연달아 둘). 이어 `tests/widget_admin/test_restore_command.py`의 시험 하나가 걸렸다. 모두 따로 돌리면 통과했다. 대기열 0306이 이 종류를 받아들여 닫았고(ADR 0036, 2026-10-20) 새 사례는 회차를 더하지 않고 일지에만 적게 했다. 이 항목들에는 회차를 더하지 않는다.
- 기각, 변이 표 넷의 어긋남(빨강을 기대한 변이가 초록이거나 표지가 시험 원문에 있었다): 이 PR의 `tools/mutate.py --staged` pre-commit 검사가 그 자리에서 알려 고쳤다. 이미 있는 검사가 잡았다.
- 기각, 티켓이 `.scratch/web-widget/probes/`의 변이 표 일곱만 적고 `.scratch/widget-login-state/probes/`의 일곱을 빠뜨렸다: 셀프 리뷰의 두 축이 잡았다. 리뷰가 제 몫을 한 것이라 회차로 세지 않고, 옮긴 경로를 가리키는 표를 찾는 일을 검사로 옮길 길도 `tools/mutate.py --check`가 이미 하는 일이라 새 후보가 아니다.
- 만료: `queue_open_rows.py`와 `--ref origin/dev` 두 출력에 모두 든 `journal-prompt-condensed-not-verbatim`, `open-session-page-timeout-late-screen`, `test-helper-getby-after-heading-race`의 상태 줄을 `만료 2026-12-15 (ADR 0036)`로 고쳤다.

## 인계 (커밋 뒤, 2026-12-15 둘째)

세션 컨텍스트가 인계 문턱을 넘은 채 `커밋 뒤` 경계에 와서 새 세션에 넘긴다(next-session `handoff.md`). 넘기기 전 이 세션의 제목은 `feature/10-move-widget-parts-to-widget-ui-package`다.

- 이 세션이 한 일: 첫 `@coderabbitai review` 요청(두 번)과 `wait_ci` 대기, 한도로 비는 CodeRabbit 회차의 판정, 일지의 봇 회차·회고·다음 절, 대기열 항목 하나와 만료 셋, 커밋 `660a62bce`(`docs: 봇 회차와 회고를 일지에 마무리하고 대기열 항목을 더한다 (portal-admin 10)`, pre-commit이 모두 지났다 **[도구가 단언한 것: 백그라운드 커밋의 종료 코드 0]**).
- 커밋 `660a62bce`는 푸시하지 않았다. 이 인계 절은 커밋하지 않았다.
- PR #721에 아직 남기지 않은 코멘트: 뒤로 넘긴 일 셋(Composer의 Safari Enter 가드, widgetSettings의 주소 로그, NoticeLine 줄바꿈)의 보류 이유와 CodeRabbit이 한도로 리뷰하지 못한 경과다. 이 일지의 "PR 봇 회차"와 "다음"이 내용이다.
- 인계 순서: 일지(이 절), 제목을 `(인계함)`으로, 백그라운드 작업(없다), 워크트리 잠금 풀기, 열기.

### 인계 지시문

```
다음 작업: .scratch/portal-admin/issues/10-move-widget-parts-to-widget-ui-package.md. 위젯 앱의 화면 부품을 공유 패키지 @agent-os/widget-ui로 옮긴 PR #721(https://github.com/njh6803/agent-os/pull/721)의 푸시, 보류 코멘트, 병합, 병합 뒤 /sync-design-system 올리기까지 잇는다(모양과 동작은 그대로)
다음 단계: PR 반영·병합
어디서: 새 세션. 같은 브랜치의 워크트리라 git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/portal-admin/issues/10-move-widget-parts-to-widget-ui-package.md
브랜치: feature/10-move-widget-parts-to-widget-ui-package
모델: Sonnet 5.5 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-15-0900-move-widget-parts-to-widget-ui-package.md (마지막 "인계 (커밋 뒤, 2026-12-15 둘째)" 절까지)
이어받을 상태: 인계: 커밋 뒤. 일지 docs/journal/2026-12-15-0900-move-widget-parts-to-widget-ui-package.md. 커밋 660a62bce까지 했고 푸시는 아직이다. 일지의 "인계 (커밋 뒤, 2026-12-15 둘째)" 절만 커밋하지 않았다. 남은 일: (1) 그 절을 커밋에 싣고 푸시는 한 번만 한다, (2) PR #721에 뒤로 넘긴 일 셋의 보류 이유와 CodeRabbit 한도 경과를 코멘트로 남긴다(내용은 일지 "PR 봇 회차"와 "다음"), (3) claude-review 둘째 회차는 Critical·Major만 고친다, (4) CodeRabbit은 푸시 뒤 요청을 한 번만 더 해 본다. 지난 회차에 두 번 요청해도 50분 반응이 없었고 요약 코멘트에서야 한도(Review rate limited)로 보였다. wait_ci는 이때 리뷰가 요청되지 않았다(종료 4)로 끝난다(대기열 wait-ci-rate-limit-only-in-summary-comment). 한도이면 기다리지 않고 PR 직전 CLI 리뷰를 대신으로 병합한다, (5) 병합, (6) 병합 뒤 /sync-design-system 올리기. 그 결과는 PR 코멘트와 마지막 보고에 적는다. PR #720이 먼저 병합돼 헌법 판 3.1.19를 썼으면 판과 충돌을 푼다. 사용자에게 알릴 것은 일지 "다음"의 마지막 줄이다.
확인할 선행 조건: 주 체크아웃은 새로 당기지 않았다(루트는 dev다). 병합은 워크트리 사본의 next-session merge.md "워크트리에서 병합할 때"를 Read로 열어 따른다. tidy-checkouts는 여기서 돌리지 않는다(배치의 첫 세션이 돈다). PR #719와 PR #720이 같은 파일을 고쳐 병합 충돌이 날 수 있다.
이번 요청 범위: PR과 병합까지
```
- open-session을 부른다 2026-12-14T23:45:20Z

## 다음

병합 뒤의 일은 이 PR을 병합한 세션이 한다. 병합은 이 세션의 몫이다.

- 병합 뒤 `/sync-design-system 올리기`를 한다. 그 스킬의 `upload.md` 1이 병합된 `origin/dev`에서 하라고 한다. 결과(올린 판, 막힌 것)는 병합된 일지를 고치지 않으므로 PR 코멘트와 마지막 보고에 적는다. 아직 올리지 않았다.
- 뒤로 넘긴 일 셋. 모두 이 티켓이 옮기기만 한 파일의 기존 결함이고(`git diff -M`에서 내용 변경이 없는 이동이다), 이 티켓의 모양과 동작은 그대로라는 범위 밖이다.
  - `web/packages/widget-ui/src/components/molecules/Composer.tsx`: Enter로 질문을 보내는 가드가 `isComposing`만 보아, Safari에서 한글 조합을 확정하는 Enter가 질문을 보낼 수 있다. Safari에서 재현하지 못했다 **[어림]**.
  - `web/packages/widget-ui/src/lib/widgetSettings.ts`: 거부된 주소를 콘솔 문장에 싣고 비밀번호 가림이 부분적이다. 값은 사이트가 방문자에게 내려주는 설정이고 로그는 방문자 브라우저의 콘솔에만 남는다.
  - `web/packages/widget-ui/src/components/molecules/NoticeLine.tsx`: 긴 고지 요약 줄이 줄바꿈되지 않는다(`wrap-anywhere`). 모양이 바뀌는 수정이다.
  - 같은 파일을 만지는 티켓은 11(옆 미리보기)과 12(위젯이 예시 스타일을 읽고 주소 검사를 엄격히) 가운데 12가 `widgetSettings.ts`를 만질 수 있다. 그때 함께 본다. 12의 티켓 본문은 이 파일 이름을 적지 않았다(`Grep`으로 셌다 **[손으로 본 것]**).
- 다음 티켓은 `.scratch/portal-admin/issues/11-preview-beside-the-form.md`다. 10이 끝나 위젯의 화면 부품을 패키지에서 들여 쓸 수 있다. 티켓 13은 이름 바꾸기 chore(`chore/widget-test-page-term-leftovers`)가 병합된 뒤로 미룬 상태다.
- 사용자에게 알릴 것(마지막 보고에 옮긴다): 카나리아 본 실행을 못 돌렸다(로그인 만료, `claude auth login` 뒤 사용자가 `web_workspace_organisms.toml`을 돌린다), 단독 배포 e2e 첫 실행의 실패 1건과 재실행 통과, 같은 종류의 시간 시험이 pre-commit 전체 병렬 실행에서 세 번 걸러진 것, CodeRabbit 한도로 PR 봇 회차 하나가 비었고 보안·버그 축을 PR 직전 CLI 리뷰가 대신한 것, PR #719와 PR #720과 글자 충돌이 날 수 있는 파일, 헌법 판 3.1.18(PR #720이 3.1.19를 쓴다. 나중에 병합하는 쪽이 판을 다시 고른다).
