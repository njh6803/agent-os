# 2026-12-15 (21:38) 위젯 관리 화면의 틀과 "로그인이 필요하다" 화면 (portal-admin 티켓 04)

브랜치 `feature/04-widget-admin-ui-frame-and-login-required-screen`, 워크트리 `.claude/worktrees/04-widget-admin-ui-frame-and-login-required-screen`. 모델 Sonnet 5.5 / high. 한 세션이 컨텍스트 압축을 한 번 거치며 구현부터 셀프 리뷰 반영까지 했다.

## 사용자 프롬프트

지시문으로 연 세션이다. 사용자가 붙여 넣은 지시문의 요지는 아래와 같다.

> 사용자: /implement .scratch/portal-admin/issues/04-widget-admin-ui-frame-and-login-required-screen.md

범위는 "PR과 병합까지"다. 병합은 워크트리 사본의 `next-session` `merge.md`의 "워크트리에서 병합할 때"를 Read로 열어 따른다. 읽을 것으로 앞 티켓 일지(`2026-12-15-1538-widget-admin-ui-app-and-operator-relay.md`)의 "다음"을 지정받았다. 응답 머리의 `frame-ancestors`와 `X-Frame-Options`는 변경 화면을 더하는 티켓이 정한다고 했다. 티켓 13과 14가 나란히 돈다. 사용자의 정정이나 방향 전환은 없었다. 커밋을 다섯 번 시도한 뒤 pytest가 연속으로 빨개 `pre-commit`을 건너뛸지 물었고(아래 "확인한 것"의 커밋 시도), 사용자는 다음을 골랐다.

> 사용자: 한 번 더 같은 방식으로 커밋 (Recommended) — pre-commit을 건너뛰지 않고 다시 칩니다. 검사를 느슨하게 하지 않는 길이고, 한 바퀴에 15~20분이 더 듭니다. 부하가 가라앉으면 지나가지만 보장하지는 못합니다.

## 한 일

- **요청 층(`api/operator/session.ts`).** 위젯 관리 서버로 가는 요청이 401을 받으면 "갱신"을 한 번 부른다. 같은 탭의 갱신은 하나이고(도는 갱신을 `Promise`로 함께 기다린다), 갱신이 2xx일 때만 같은 요청을 한 번 다시 보낸다. 다시 보낸 요청의 401과 갱신의 401은 로그인하지 않은 것으로, 그 밖의 답과 닿지 못함은 확인하지 못한 것으로 다룬다. 끝내 그 결말이 나면 `onSessionVerdict`로 알려, 문이 묻지 않은 다른 화면의 요청 결말도 같은 곳에 닿게 했다. 생성 클라이언트 패키지는 바꾸지 않았다.
- **로그인 훅(`hooks/queries/operator`).** `useOperatorLogin`이 `checking`·`signed-in`·`signed-out`(이 탭에서 로그인이 한 번 확인된 뒤면 `expired`)·`unverified`·`insecure`를 낸다. 다시 묻는 때는 탭이 다시 보일 때와 "다시 확인" 단추 둘뿐이고 SWR의 자동 재검증은 모두 껐다. 보안 맥락이 아니면 요청을 보내지 않는다.
- **화면 부품.** 분자 `NavItem`·`NewTabMark`, 조직체 `WidgetAdminNav`·`AccountMenu`·`LoginRequired`, 틀 `WidgetAdminFrame`·`EntryFrame`, 문 `pages/OperatorScreen`. 주소는 `/`(→`/sites`), `/sites`, `/sites/<이름>`, `/new`이고 본문 셋은 제목만 둔 자리다(06·07·09가 채운다). 옛 `HomePage`는 지웠다.
- **스토리와 사진 비교.** 위젯 관리 화면 앱에 Storybook(`.storybook/`, 넓은 폭·좁은 폭 프로젝트 둘)과 `visual/`(사진 36장, 기본 테마 라이트·다크 × 1280·320)을 세웠다. `pnpm -C web visual:widget-admin`(`:update`)을 더하고 CI `visual` 잡에 넣었다.
- **문서.** `CLAUDE.md`·`README.md`·`docs/constitution/operations.md`(사진 비교 명령과 잡 설명), `.claude/rules/web-design.md`(새 앱의 Storybook·사진 명령 문단과 밀도 두 문장), 헌법 판 3.1.21 → 3.1.22.

## 셀프 리뷰(`/code-review`)와 고친 것

범위는 base `d0267061`(`origin/dev`) 기준 변경 파일 19, 커밋 0, 미추적 16묶음이다. 표준 축(sonnet, high)과 명세 축을 서브에이전트로 나란히 돌렸다. 두 보고의 말은 아래에서 직접 확인한 뒤 고쳤다.

- **고쳤다, 명세 축의 (c): 완성 화면과 다르게 지은 글과 배치.** 티켓이 "`mk-login-states.dc.html` 그대로 짓는다"고 했는데, 이 세션이 줄여 지은 글이 설계 원본(`mk-login.dc.html`, `mk-login-states.dc.html`, `mk-account-menu.dc.html`)과 달랐다. 원본을 읽어 대 보고 고쳤다. 위쪽 라벨은 "Agent OS"가 아니라 "위젯 관리 화면"(틀 둘 모두), 설명 문장과 알림 셋의 본문, 알림 위치(제목 위), 단추를 Card 안 오른쪽 정렬에 "다시 확인"을 앞으로, 계정 메뉴의 안내 문장을 맨 위로. 명세 "문구"는 `화면의 글은 완성 화면과 시작 프롬프트의 것을 쓴다`고 하고 "화면과 다르게 짓는 것" 절에도 이 화면은 없어, 구현이 어긴 것이었다. 사진 36장을 Docker로 다시 만들었고 만료 화면과 메뉴 연 틀을 열어 설계와 맞는 것을 눈으로 봤다. 화면 시험 32건은 글을 단언하지 않는 쪽이라 그대로 통과했다.
- **고쳤다, 표준 축의 Minor 셋.** 자리 표시 `NewSitePage` 머리 주석이 "티켓 08"이라 적었으나 `/new`는 09(`09-site-register-and-delete.md`)가 만든다. `web/tools/visual.ts` 머리 주석의 패키지 목록과 워크스페이스 패키지 설명에 새 앱이 없었다. `.claude/rules/web-design.md` 밀도 두 문장의 앱 열거에 위젯 관리 화면이 없었다.
- **고쳤다, 명세 축의 낡은 문서.** `web/tools/visual.test.ts`에 새 앱을 더했다(Playwright 판 일치 목록, 컨테이너로 잇는 워크스페이스 패키지 사례). `tools/hook_bash_gate_pipe.py` 독스트링의 사진 비교 명령 열거에 `visual:widget-admin`을 더했다(훅의 정규식은 `visual\b`라 이미 맞는다). `usePopupMenu.ts` 주석은 "같은 동작"이 아니라 관리 화면 앱의 부분집합임을 정확히 적었다. `session.ts`의 "명세가 잰 것"은 명세가 서버가 갱신하는 꼴에서 잰 것이고 화면 꼴은 어림으로 적는다는 범위로 좁혔다.
- **고쳤다, Nit.** `app/sites/[name]/page.tsx`의 `decodeURIComponent`가 깨진 `%` 열에서 던지던 것을 원문 그대로 쓰게 했다.
- **고치다 만 것(되돌렸다).** 밀도 문장을 `관리 화면과 위젯 관리 화면은 달지 않고 위젯은`으로 고쳤더니 카나리아 `web_design_density.toml`의 기대 문구 "관리 화면은 달지 않고 위젯은"이 깨졌다. 원문 앞부분은 그대로 두고 뒤에 "위젯 관리 화면도 달지 않는다."를 덧붙이는 쪽으로 바꿨다.
- **남겼다, 이유는 한 줄.** 틀의 `NavItem`의 `current=false` 갈래와 `usePopupMenu`·`.storybook/*`의 복사(Speculative Generality와 Duplicated Code의 판단 항목)는 앱 사이 import를 층 경계가 막는 의도된 복제이고 쓸 자리가 곧 온다(06·07).
- **남겼다, 밀 주장.** 반영으로 새로 쓴 사실 문장(PR 직전 리뷰에 밀 주장): "위젯 관리 화면은 달지 않는다", "위젯 관리 화면도 같다"(밀도), `/new`의 본문은 티켓 09가 채운다, `session.ts`의 `명세가 서버가 갱신하는 꼴에서 잰 것이고 화면이 부르는 꼴은 명세도 어림으로 적는다`.

## 변이 확인

`.scratch/portal-admin/probes/operator_screen_mutations.toml`(변이 여섯)을 더했다. 대상은 `api/operator/session.ts`의 갱신 하나로 모으기(`renewing ??=`), 갱신 401일 때 다시 보내지 않기, 갱신 거절 결말 알리기, `hooks/queries/operator`의 로그인이 확인된 적 기억하기, 탭이 보일 때만 묻기, 보안 맥락 판정이다. 처음에는 표지를 시험 이름 조각으로 골라 `tools/mutate.py`가 원문에 글자 그대로 있다며 거절했다. 표지 없는 사본을 스크래치에서 돌려 실패 출력을 읽고, 고른 단언의 `파일:줄:열`(예: `OperatorScreen.refresh.test.tsx:83:28`)을 표지로 적었다. 여섯 모두 기대대로 빨강이다. `--check`는 이 표와 앞 티켓의 `widget_admin_ui_mutations.toml`(아홉) 모두 통과했다.

## 카나리아

`.claude/rules/web-design.md`를 고쳐 `sibling_overlap`가 카나리아 명세 여덟을 다시 재라고 알렸다. 앱 Storybook 명세(`web_design_app_storybook.toml`)를 `tools/canary.py`로 돌렸으나 자식 `claude -p`가 네 회차 모두 `Failed to authenticate: this login reached its time limit and cannot be renewed`로 답을 내지 못했다. 계정 한도가 아니라 로그인 만료지만 회차가 측정이 아닌 점은 같아, `operations.md`의 "계정 한도로 막힌 회차는 측정이 아니다" 항목대로 사전 확인(`--preflight`)만 돌렸다. 여덟 가운데 다섯(밀도, 앱 Storybook, 쇼케이스, 사용자 이벤트와 덮어쓰기, 올리기 경로)이 통과했다. 실패 셋(`web_design_artifact`, `web_design_colors`, `web_design_props_icon_card`)은 "원천에 카나리아 문구가 없다"였는데, 기준 커밋(`HEAD`)의 `web-design.md`에도 같은 세 문구가 없어서 이 PR이 만든 것이 아니라 앞서 있던 어긋남이다. 어느 명세의 `# 최신 결과:` 줄도 고치지 않았다.

## 확인한 것

아래는 이 PC에서 손으로 친 명령의 결과다. 마지막 고침(설계에 맞춘 글과 배치, 표준·명세 축 지적 반영) 뒤에 친 것만 적는다.

- `uv run ruff check .`, `uv run ruff format --check .`: 종료 0(`tools/hook_bash_gate_pipe.py`의 독스트링을 고친 뒤).
- `pnpm -C web exec vitest run --project widget-admin-pages`: 4 파일, 32건 통과(글을 고친 `LoginRequired`·`AccountMenu`를 그린 뒤).
- `pnpm -C web verify`: 첫 두 번은 빨갰다. 카나리아와 사진 정답 만들기와 같이 돌아 메모리가 모자랐다(`Allocation failed - JavaScript heap out of memory`, 워커 종료 코드 134, 브라우저 연결 끊김, `assemble.test.ts`가 띄운 vite 빌드 자식이 죽어 `result.stderr`가 비었다). 다른 작업을 모두 멈춘 채 혼자 다시 치니 종료 0이었다. 원인은 로그의 메모리 오류 줄로 읽은 것이고, 같은 조건을 일부러 되풀이해 다시 재지는 않았다.
- `pnpm -C web/apps/widget-admin-ui exec playwright test`: 7건 통과(1.3분).
- `pnpm -C web visual:widget-admin`(정답을 다시 쓰지 않는 비교): 22건 통과. 정답 36장은 글과 배치를 고친 뒤 `:update`로 다시 만들었다.
- 변이 표 여섯: 모두 기대대로 빨강(위 "변이 확인").
- `uv run python tools/run_checks.py`: 이 세션의 첫 한 바퀴가 린트·타입·경계·훅 러너·`web-verify`를 통과했고 `check-ticket`만 실패했다. 아무것도 스테이지하지 않아 티켓 파일이 커밋에 들지 않는다는 알림이었고, 커밋하면서 다시 판정된다. 그 한 바퀴는 셀프 리뷰 반영 앞이라, 반영 뒤에는 `web verify`와 ruff만 따로 다시 쳤다. 나머지(pytest, pyright, lint-imports, check-instructions, 훅 러너)는 이 커밋의 pre-commit이 갈음한다.
- 커밋 시도: 첫 시도는 다른 기능의 변이 표 `.scratch/admin-style/probes/admin_storybook_mutations.toml`이 막았다. 이 변경이 `web/vitest.config.ts`에 위젯 관리 화면 Storybook 프로젝트를 더하면서 그 표의 원문(`initialGlobals: …` 한 줄)이 파일에 두 번 있게 됐다. 표의 `old`에 앞 줄(`configDir: ADMIN_STORYBOOK,`)을 더해 한 번만 맞게 고쳤고 `tools/mutate.py --staged`가 문제 0을 냈다. 둘째 시도는 pytest의 시간 시험 `tests/tools/test_rerun_runner.py::test_파일럿에서는_인계로_멈추지_않는다` 하나가 빨갰다(`1 failed, 9935 passed`, 18분). 이 변경과 닿지 않는 하네스 도구 시험이고, 그 파일만 혼자 다시 치니 63건 통과(5.5분)였다. 부하에서만 빨간 시간 시험은 대기열 0306이 받아들인 종류라 일지에만 적고 회차로 세지 않는다. 셋째 시도(둘째 pytest 실패)에서도 같은 파일의 다른 시험 둘(`test_동시에_둘까지_돌고_셋째는_자리가_빌_때_연다`의 `assert 1 == 2`, `test_오염이_한_번이면_다시_돌고_두_번이면_그_과제를_모든_갈래에서_뺀다`)이 빨갰다(`2 failed, 9934 passed`, 21분, 같은 시각 형제 세션 둘이 돌았다). 실패 출력에서 시험이 `hang=1.5`·`hang=3.0`초 같은 실제 시간 길이에 기대는 것을 보았고, 그 파일 전체는 혼자 다시 쳐 통과했다. 부하가 원인이라는 것은 두 번의 실패가 모두 18분 넘게 걸린 한 바퀴에서만 났고 혼자 치면 지난다는 관찰로 읽은 것이다. 넷째 시도는 테스트 데이터베이스(`127.0.0.1:25432`)에 닿지 못해 DB를 쓰는 시험이 `TimeoutError`로 한꺼번에 죽었다. 같은 컨테이너를 쓰는 다른 세션이 그 사이 내렸거나 다시 띄운 것으로 보이나 이유는 확인하지 못했다. `docker compose -f compose.test.yaml up -d --wait`가 `Healthy`를 알린 것을 확인하고 다섯째 시도를 했다.
- 첫 봇 회차의 고침 뒤(위 "PR과 봇 첫 회차", 이 세션이 손으로 쳤다): `pnpm -C web verify` 종료 0(`Test Files 230 passed`, `Tests 4310 passed | 1 skipped`, 첫 시도는 새 시험의 `async`에 `await`이 없어 `@typescript-eslint/require-await`로 빨개 동기 `act`로 고쳤다), `uv run ruff check .`와 `ruff format --check .` 종료 0, `tools/mutate.py` 변이 4·5·6·7 기대대로 빨강(동기 `act`로 바꾼 뒤 6·7을 다시 쳤다), `--check` 변이 일곱 모두 원문 한 번씩.
- 치지 않은 것: 관리 화면·위젯·위젯 테스트 페이지 e2e(이 변경은 `web/packages/`와 그 앱들의 코드를 건드리지 않았다. `tools/visual.ts`는 머리 주석만 고쳤다), 단독 배포 e2e(CI만 돈다), 다른 앱의 사진 비교(`packages/ui`를 건드리지 않았다), 카나리아 라이브 실행(위 "카나리아").

## 회고

후보 다섯을 냈다. 승인 1, 기각 3, 사람 몫 1(사용자가 로그인해야 하는 일이라 일지와 최종 보고에만 남긴다).

- **승인, 회차로 센다: 사전 확인이 낡은 카나리아 명세 셋을 또 막았다(`stale-web-design-canaries`).** 사건: 규칙 문서 `web-design.md`를 고친 이 PR의 `tools/canary.py --preflight`가 `web_design_artifact`·`web_design_colors`·`web_design_props_icon_card`를 "원천에 카나리아가 없다"로 막았고, 기준 커밋의 원천에도 그 문구가 없었다. 열린 항목이 이미 처방한 사건이라 4단계의 "회차로 센다"에 든다. 그 항목의 승인 줄에 5회차와 이 일지를 더했다(4회차 → 5회차). 회차 5 이상이 되어 `next-session` 결정표의 chore 배치 조건에 닿는다. 처방(명세 셋의 기대를 지금 원천 글로 고치고 다시 돌리기)은 라이브 실행이 필요한 일이라 이 PR에서 하지 않았다.
- **기각: 메모리 부족으로 `web verify`가 두 번 빨갰다.** 열린 `run-checks-out-of-memory-with-parallel-sessions`는 여러 세션의 검증이 겹친 사건을 센다. 이번에는 이 세션 스스로 카나리아·사진 정답 만들기·`web verify`를 한꺼번에 돌렸고, 혼자 다시 치니 지났다. 러너의 사전 메모리 확인이 막을 사건이 아니라 이 세션의 실행 순서 문제라 그 항목의 회차로 세지 않는다. 같은 판정이 이 PR의 일지 "확인한 것"에 적혀 있다.
- **기각: 셀프 리뷰의 명세 축이 설계 원본과 다른 글을 잡았다.** `/code-review`가 `CODING_STANDARDS.md`와 명세 축으로 잡도록 둔 일이고 제 몫을 했다(4단계의 "리뷰가 제 몫을 한 것"). 새 검사로 옮길 수 있는 판정도 아니다(글의 옳음은 설계 원본과의 대조다).
- **기각: `tools/mutate.py`가 시험 이름 조각 표지를 거절했다.** 도구가 원문에 글자 그대로 있는 표지를 막아 사건이 그 자리에서 알려졌고, 실패 출력을 읽어 `파일:줄:열`로 고쳤다. 이미 있는 검사가 막은 것이다.
- **사람 몫: 자식 `claude -p`의 로그인 만료.** 라이브 카나리아가 `Failed to authenticate`로 네 회차 모두 답을 내지 못했다. 로그인은 사용자만 할 수 있어(`claude auth login`) 대기열 항목을 만들지 않고 아래 "다음"과 최종 보고에 적었다. 만료된 0473은 사전 확인으로 갈음했을 때 명세의 `# 최신 결과:` 줄에 날짜와 일지를 덧붙이라고 했는데, 이 세션은 덧붙이지 않았다. 사전 확인은 라이브 결과가 아니라서 그 줄에 통과로 적으면 거짓이 되기 때문이고, 라이브 실행이 가능해진 뒤에 적도록 "다음"에 남겼다. 0473은 만료된 항목이라 회차로 잇지 않는다.

만료 확인: `uv run python tools/queue_open_rows.py`의 "만료할 항목"은 없음이었다. `git fetch origin` 뒤 `--ref origin/dev` 판은 병합 단계에서 한 번 더 돌린다.

## 인계

컨텍스트가 인계 문턱(20만 토큰)을 넘은 채 커밋(`46dfd08b`)이 끝나 `커밋 뒤` 경계에서 새 세션에 넘긴다(`handoff.md`). 푸시와 PR과 병합이 남았다. 지시문은 스크래치패드에 두었고 내용은 "이어받을 상태"가 이 일지를 가리킨다. 이 세션의 제목은 `<브랜치> (인계함)`으로 바꿨다.

open-session을 부른다 2026-12-15T15:49:27Z

## PR과 봇 첫 회차

인계받은 세션이 이어 했다. PR은 [#726](https://github.com/njh6803/agent-os/pull/726)(dev 기준, 제목에 느낌표 없음)이다. 디자인 시스템 아티팩트 확인(`sync-design-system 확인`)은 웹 편집 없음(`clean`)이었다.

- **PR 직전 CodeRabbit CLI.** `coderabbit-review` 서브에이전트의 보고에 따르면 CLI 0.7.5(`Seat: not assigned`, `Plan: Free`)가 끝까지 돌아 지적 1건이었다(서브에이전트의 보고이고 이 세션이 CLI를 직접 치지 않았다). 지적은 "첫 요청이 503이거나 닿지 못해도 `announce("unverified")`가 불리지 않는다"인데, `api/operator/index.ts`의 `readWhoAmI`가 모든 실패를 `unverified`로 돌려주는 것은 코드를 읽어 확인했고(`try/catch` 전체), 06~09 화면의 저장 실패를 각 화면이 알림으로 다루는 것이 명세(`spec.md`의 "저장하지 않은 바뀜은 화면이 지킨다")의 뜻이라는 것은 서브에이전트가 명세에서 읽은 것을 옮겼다. 그래서 오탐으로 두었다.
- **봇 첫 회차(CodeRabbit과 claude-review)의 지적과 판정.** 둘 다 이 PR의 첫 리뷰다. 검사는 모두 초록이었다.
  - 고쳤다, CodeRabbit Minor "보안 맥락을 확인하기 전에는 SWR 키를 활성화하지 마세요". 서버가 미리 그린 화면을 이어받는 첫 그림이 보안 여부를 "안전하다"로 두어, 안전하지 않은 주소에서도 `/operator/me`가 한 번 나갔다. 티켓의 "요청을 보내지 않고"를 어긴 것이었다. 실패하는 시험(`서버가 미리 그려 둔 화면을 이어받는 때에도 요청을 보내지 않는다`)을 먼저 썼고, `pnpm -C web exec vitest run --project widget-admin-pages …/OperatorScreen.test.tsx`를 손으로 쳐 `expected 1 to be +0`으로 빨간 것을 봤다(요청이 실제로 한 번 나갔다). 이어받는 첫 그림의 값을 `unknown`으로 두는 세 갈래(`unknown`, `secure`, `insecure`)로 고친 뒤 같은 명령이 위젯 관리 화면 화면 시험 33건을 통과시켰다(손으로 쳤다). 변이를 일곱째로 더했고, `tools/mutate.py … 4 5 6 7`을 손으로 쳐 넷 모두 기대대로 빨간 것을 봤다. 일곱째(표의 `return "unknown"`을 `"secure"`로 바꾼다)는 이 시험 하나만 빨갛다. 보안 맥락 변이의 원문과 줄 번호를 새 코드에 맞췄고 `--check`는 변이 일곱 모두 원문이 한 번씩 있다고 알렸다(손으로 쳤다).
  - 고쳤다, CodeRabbit Minor "최초 요청과 재전송의 연결 실패도 세션 판정으로 알리세요"의 머리 주석 몫. `session.ts` 머리말이 "확인하지 못한 것으로 끝난 요청의 결말을 모두 알린다"고 넓게 적었는데, 알리는 것은 401을 받아 갱신까지 해 본 결말이다. 코드는 두고 머리말을 맞췄다. 코드를 두는 까닭은 위 CLI 지적과 같다.
  - 고쳤다, claude-review Minor "모듈 전역 상태의 격리 설명". `listeners`와 `renewing`이 시험 사이에 새지 않는 까닭을 주석으로 적었다.
  - 두었다, claude-review Minor "`readWhoAmI`의 빈 `catch`가 `RequestFailure`가 아닌 오류까지 삼킨다". 다시 던지면 SWR의 `data`가 비어 `loginOf`가 `checking`을 돌려주므로(`hooks/queries/operator/index.ts`를 읽은 것이고 돌려 보지는 않았다) 화면이 "확인 중"에 머물 것으로 본다. 티켓은 그 밖의 실패를 모두 확인하지 못한 것으로 읽게 한다.
  - 두었다, claude-review Nit 둘. `usePopupMenu` 머리 주석의 길이(읽기 편의의 문제이고 복사 출처 설명이라 둔다)와 쓰는 곳이 아직 없는 갈래(`NavItem`의 `current=false`, `initiallyOpen`)는 06·07이 쓸 자리이고, 쓰지 않으면 정리하는 일은 아래 "다음"에 적었다.
  - 넘겼다, CodeRabbit Minor "이전 요청의 판정이 최신 로그인 확인을 덮지 않게 하세요"(요청 세대). 갱신 중이던 요청 A의 늦은 503이 그 사이 다른 탭에서 로그인하고 돌아와 얻은 `/me` 200을 덮는 경로다. 일어나려면 갱신이 오래 걸리고 탭 전환이 겹쳐야 하고, 다시 확인 단추 한 번으로 풀릴 것으로 본다(`session.ts`와 훅을 읽고 한 어림이고 이 경로를 시험으로 재현하지 않았다). 판정에 세대를 실어 나르는 구조 변경이라 이 티켓의 범위 밖으로 보고 "다음"에 적었다.

## 다음

- 카나리아: 사용자가 `claude auth login`으로 로그인한 뒤 첫 세션이 `web_design_app_storybook.toml`과 `web_design_density.toml`을 `uv run python tools/canary.py <명세> <출력 디렉터리>`로 돌려 통과하는지 보고 각 `# 최신 결과:` 줄을 고친다. 나머지 여섯 명세도 같은 길로 돌린다. 사전 확인에서 실패한 셋은 이 PR 이전부터 `web-design.md`에 카나리아 문구가 없으니, 그 명세의 문구를 지금 규칙에 맞춰 고치거나 접는 일이 따로 필요하다.
- 디자인 시스템 아티팩트: `.claude/rules/web-design.md`의 새 문단(위젯 관리 화면 앱의 Storybook·사진 명령)과 밀도 두 문장을 올리는 일은 하지 않았다. `sync-design-system 올리기`로 올린다.
- 자리 표시 화면 셋(`SitesPage`, `SitePage`, `NewSitePage`)의 본문은 06, 07, 09가 채운다. 응답 머리의 `frame-ancestors`와 `X-Frame-Options`는 변경 화면을 더하는 티켓이 정한다.
- 이 앱이 쓰는 갱신은 `session.ts`의 요청 층 하나다. 06부터 09까지의 화면은 `sendOperator`를 거쳐 요청을 보내야 이 규칙을 받는다. 그 화면들은 `sendOperator`가 던지는 `RequestFailure`(401이 아닌 실패, 닿지 못함)를 자기 알림으로 다룬다. 전체 화면을 "로그인을 확인하지 못했다"로 바꾸는 것은 문의 일이고 이 실패의 일이 아니다.
- 봇이 넘긴 일(PR #726, CodeRabbit): 갱신 중이던 요청의 늦은 `unverified`가 그 사이 얻은 새 로그인 확인을 덮을 수 있다(`onSessionVerdict`에 요청 세대가 없다). 일어나기 어렵고 "다시 확인"으로 풀린다. 08이 저장하지 않은 바뀜 규칙을 이 층 위에 얹을 때 판정에 세대를 실을지 함께 정한다.
- 06·07이 `NavItem`의 `current=false`와 `usePopupMenu`의 `initiallyOpen`을 쓰지 않으면 지운다(claude-review Nit).
- 형제 티켓 13과 14가 `docs/constitution/operations.md`·`README.md`·`.github/workflows/ci.yml`을 함께 고쳤다(`sibling_overlap` 출력). 나중에 병합하는 쪽이 글자 충돌을 푼다.
