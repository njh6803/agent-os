# 2026-12-18 (22:39) 위젯 테스트 페이지가 사이트를 위젯 관리 서버에서 받는다 (portal-admin 티켓 15)

브랜치 `feature/15-test-page-fetches-sites-from-widget-admin`, 워크트리 `.claude/worktrees/15-test-page-fetches-sites-from-widget-admin`. 모델 Sonnet 5.5. 이 일지는 인계 직전까지의 몫이고, 커밋하지 않았다. 새 세션이 같은 파일을 이어 쓰고 커밋한다.

## 사용자 프롬프트

지시문으로 연 세션이다. 사용자가 붙여 넣은 지시문의 요지는 아래와 같다.

> 사용자: `.claude/skills/implement/SKILL.md` 를 읽어 그대로 따른다. … 인자: .scratch/portal-admin/issues/15-test-page-fetches-sites-from-widget-admin.md

범위는 "PR과 병합까지"다. 지시문이 정한 것은 둘이다. 티켓 09의 미룬 리뷰 지적(`SiteEditor`의 갈래 판정, 제목의 조사)은 이 티켓의 수용 기준이 아니다. 무거운 실행은 중재 세션(`local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0`)의 슬롯 규약을 따른다. 사용자의 정정이나 방향 전환은 없었다.

## 한 일 (커밋하지 않은 채 워크트리에 있다)

- **위젯 관리 서버 쪽.** `GET /internal/portal-settings`(`widget-admin/src/widget_admin/portal_settings.py`), 요청 출처 검사의 안쪽 길 규칙(`origin.py`의 `from_browser=False`), `server.py` 연결, 계약(`widget-admin/openapi.json`)과 생성 클라이언트(`@agent-os/widget-admin-client`의 `/internal` 서브패스), 규칙 문서(`.claude/rules/widget-admin.md`), 시험(`tests/widget_admin/test_internal_portal_settings.py`). 서브에이전트가 지었고 이 세션이 코드를 읽어 검토했다. 대상 시험과 계약 시험 35건이 통과했다.
- **위젯 테스트 페이지 서버(`web/apps/portal/server/`).** 설정 판 "4"(`[[sites]]` 없음, `portal.widget_admin_url` 필수, 판 "1"~"3"과 남은 `[[sites]]`는 안내와 함께 거절), 위젯 관리 서버 클라이언트(`widget-admin.ts`, 제한 2초, 캐시 없음), 사이트마다의 판정(`site-check.ts`의 `judgeSite`, 까닭 셋), 요청마다 받아 판정하고 상태가 바뀔 때만 로그에 남기는 `site-gate.ts`, 처리기와 `me`·사이트 끝점의 새 순서(출처, 로그인, 위젯 관리 서버, 사이트 판정), 받아 오지 못했을 때의 답(`/portal/me`는 200과 `settings-unavailable`, 토큰과 고지 확인은 502).
- **페이지(`browser/portal.ts`, `server/page.ts`).** 셀렉트 항목이 "위젯의 이름 (사이트 이름)"이고 위젯의 이름이 비면 사이트 이름만 쓴다. 열 사이트가 없으면 안내, 받아 오지 못했으면 경고와 "다시 확인" 단추(계정 이름은 그대로, 갱신은 부르지 않음).
- **e2e 준비와 단독 배포.** `web/packages/e2e-stack/src/widget-admin.ts`에 `saveSite`·`siteSaveBody`·`cookieHeaderOf`와 서버를 여럿 띄우는 이름 인자를 더했다. `web/apps/portal/e2e/`는 사이트를 저장 경로로 넣고 위젯 관리 서버를 셋(전부, 하나만, 비움) 띄운다. 단독 배포 e2e(`web/packages/e2e-standalone/e2e/files.ts`, `stack.ts`)는 SQL 대신 위젯 관리 서버 컨테이너 안에서 저장 경로를 부르는 파이썬 스크립트로 사이트를 넣는다. `deploy/standalone/portal/portal.toml`은 판 "4"다.
- **문서.** `deploy/standalone/README.md`에서 psql 절("위젯 설정 넣기")을 "첫 사이트 등록하기"로 바꿨다(위젯 관리 화면의 양식 칸, 고지를 고쳐도 다시 확인받지 않는다는 것, 닫힌 까닭 셋과 로그, 받아 오지 못했을 때). `deploy/standalone/site/sites.toml` 주석도 고쳤다. 업그레이드 원고 `docs/release-notes/upgrade/portal-fetches-sites-from-widget-admin.md`는 명세 "판을 올릴 때"의 순서(화면에 먼저 넣고 파일을 나중에 고침)를 따른다. 제목에 느낌표가 필요하다.
- **변이 표.** `.scratch/portal-admin/probes/portal_fetch_mutations.toml` 변이 8개. 모두 기대한 단언에서 빨개졌다(`expect_output`의 표지로 확인했다). 로그 되풀이, 허용 출처 무시, 키 견주기 무시, 공개 키 표지 무시, 위젯 관리 서버의 오류 답 수용, 로그인 전 위젯 관리 서버 호출, 502를 404로, 받아 오지 못했을 때의 200을 401로 바꾼 변이다.

## 확인한 것

- 위젯 테스트 페이지 e2e(`pnpm -C web/apps/portal exec playwright test`): 54건 통과(2.0분). 첫 실행은 7건이 실패했다. 사이트 목록이 이름 오름차순이 되어 기본 선택이 달라졌기 때문이다. 시험 사이트 이름 `either`를 `mixed`로 바꾸고 셀렉트 차례를 `SITES_BY_NAME`으로 맞춰 고쳤다.
- 위젯 관리 서버의 안쪽 길과 계약 시험: 35건 통과.
- `uv run ruff check .`와 `uv run ruff format --check .`: 통과. `tools/check_notes.py`, `tools/check_md_tables.py`: 출력 없이 통과.
- 변이 표: 위 8개 모두 기대대로(두 번 돌렸다. 둘째 판은 표지 포함).
- 하지 않은 것: 단독 배포 e2e, `-m llm_portal`, Docker로 "들어온 사람" 응답 시간 재기(티켓 55줄), `pnpm -C web verify`, 전체 pytest. `tools/run_checks.py`를 슬롯 신호 없이 돌려 중재 세션이 전체 pytest를 끊었다(그 결과는 이 변경의 실패로 치지 않는다). 중재 세션에 슬롯을 청했다(커밋용 pre-commit과 Docker e2e, 둘 다 순서 대기).
- 셀프 리뷰는 아직 하지 않았다.

## 남은 일 (인계 지시문에 같다)

1. 셀프 리뷰(`/code-review`). 두 서브에이전트에게 전체 시험과 전체 검사를 돌리지 말라고 적는다.
2. 티켓 `.scratch/portal-admin/issues/15-test-page-fetches-sites-from-widget-admin.md`의 체크박스와 `Status`를 닫는다. 위 "하지 않은 것"의 e2e와 재기는 슬롯을 받아 돌린 뒤에 체크한다. 닫고 나면 `uv run python tools/plan_table.py`를 돌려 같은 커밋에 싣는다.
3. 슬롯을 받아 단독 배포 e2e, `-m llm_portal`, Docker 응답 시간 재기를 돌리고 이 일지에 적는다. 응답 시간은 위젯 관리 서버 컨테이너가 떠 있을 때와 멈췄을 때를 재고, 멈췄을 때 2초 안에 "받아 오지 못했다"가 오는지 본다(위젯 관리 서버의 드라이버가 프로브의 대역과 다른 몫이 값에 든다).
4. 다른 e2e의 SQL(`backup-restore.e2e.ts:189`, `deployment.e2e.ts:487`의 `INSERT INTO sites`)은 위젯 설정 줄만 필요해 의도적으로 남겼다. 그 까닭을 이 일지에 적는다.
5. 커밋 직전에 `git branch --show-current`와 `uv run python tools/sibling_overlap.py`. 커밋용 pre-commit은 중재 세션의 슬롯을 받은 뒤에 한다. PR 제목은 `feat!:` 꼴이다(업그레이드 원고가 있다). 병합은 `merge.md`의 "워크트리에서 병합할 때"를 따른다.
6. ADR 0064에는 이력을 더하지 않기로 했다. 이 티켓이 정한 결정을 바꾼 것이 없고, 판을 받은 운영자가 화면에서 다시 넣는다는 이력은 2026-12-14에 이미 있다.

PR 본문에 정직하게 적을 것: 위 "하지 않은 것"의 결과(돌린 뒤), 변이 표는 만들었고 8개 모두 빨강을 봤다는 것, 첫 e2e의 7건 실패와 까닭.

## 슬롯에서 돌린 것(2026-12-19, 중재 세션의 "[e2e 시작]" 뒤)

위 "남은 일" 3과 4를 여기서 닫았다. 슬롯 안에서 이 순서로 돌렸다. 새 세션(`local_de302d8c`)이 같은 시각에 돌지 않는 것은 `get_session`의 `isRunning: false`로 봤다.

- **단독 배포 e2e**(`pnpm -C web/packages/e2e-standalone exec playwright test`): 첫 실행은 37건 통과 1건 실패(14.9분)였다. 실패한 시험은 "고지를 확인한 최종 사용자의 질문에 모델 없는 에이전트가 프록시, 위젯, serve 를 지나 답한다"(`deployment.e2e.ts:170`)다. 페이지의 스냅샷에 사이트 고르는 칸이 `calc`(계산 에이전트)와 `preview` 둘이고 `calc`가 선택되어 "에이전트가 모델을 부르지 못했습니다"가 떴다. 사이트 목록이 위젯 관리 서버의 이름 오름차순(`COLLATE "C"`)이 되어 기본 선택이 `calc`로 바뀐 것이고, 포털 e2e의 첫 실행 7건 실패와 같은 종류다. 시험이 `/portal/?site=preview`로 열도록 고치고(`PREVIEW_SITE`) 그 시험만 다시 돌려 통과했다. 시험의 기대는 바꾸지 않았고 열기만 바꿨다.
- **`-m llm_portal`**(`uv run --env-file ../../../.env pytest -m llm_portal -q`): 1건 통과, 210.52초. `LLM 토큰 합계 6,997(입력 6,925, 출력 72). 트레이스 1개, 모델 호출 2건`.
- **응답 시간 재기**(티켓 "재는 것"). 재는 법: 단독 배포 e2e의 준비가 띄운 실제 스택에서, 임시 시험 파일 하나(`latency-probe.e2e.ts`, 커밋하지 않고 지웠다)가 운영자로 로그인해 프록시를 거쳐 `GET /portal/me`를 셋의 상태에서 7번씩 불렀다. 첫 호출 하나는 연결 비용을 빼려고 버렸다. 값은 시험 출력에서 그대로 옮긴다.

  | 위젯 관리 서버 컨테이너의 상태 | 최소 | 중앙 | 최대 | 답 |
  |---|---|---|---|---|
  | 떠 있다 | 14ms | 17ms | 21ms | 200 |
  | 일시정지(`docker compose pause`, 답이 없다) | 2007ms | 2008ms | 2156ms | 200 `settings-unavailable` |
  | 멈췄다(`docker compose stop`) | 2006ms | 2007ms | 2014ms | 200 `settings-unavailable` |

  멈췄을 때 즉시 연결이 거절되어 빨리 올 것이라 어림했는데, 실제로는 일시정지와 같이 제한 시간 2초까지 기다린 뒤 답이 왔다. 멈춘 컨테이너의 서비스 이름이 도커 네트워크에서 풀리지 않는 채로 연결이 매달려 있다가 제한 시간에 닿는 것으로 보이지만, 그 까닭은 재지 않았다(어림). 어느 쪽이든 모두 계정 이름이 든 200과 `settings-unavailable`이 2초대에 왔고 가장 느린 값이 3초를 넘지 않는다는 티켓의 기준은 지켰다. 이 값에는 위젯 관리 서버의 데이터베이스 드라이버(asyncpg)가 프로브의 대역(psycopg 3)과 다른 몫이 함께 든다(명세 Further Notes).
- **의도적으로 남긴 SQL.** `backup-restore.e2e.ts:189`와 `deployment.e2e.ts:488`의 `INSERT INTO sites`는 위젯 설정 읽기(`GET /widget-settings/<이름>`)와 백업·복원 시험에 쓰는 줄 하나를 넣는다. 두 시험이 필요한 것은 위젯 설정의 칸(에이전트, 제목, 테마)뿐이고 위젯 테스트 페이지에 담는 사이트가 아니라서, 담는 길(저장 경로로 넣기)로 바꾸지 않았다. 위젯 설정 줄만 있는 줄을 저장 경로로도 넣을 수 있는지는 확인하지 않았다(어림이 아니라 확인 안 함). 판 "4"와 저장 경로로 바꾼 곳은 사이트를 위젯 테스트 페이지에 담아야 하는 자리(`files.ts`, `stack.ts`)다.

## 셀프 리뷰 (`/code-review`, 기준점 `467545f1`, 수정 42개와 미추적 11개, 커밋 0)

표준 축은 문서화된 표준의 하드 위반을 내지 않았고 타입 우회도 없었다. 명세 축은 티켓의 체크박스마다 대응하는 코드와 시험을 찾았다(대응 못 찾은 항목 없음). 두 축 모두 Critical·Major가 없고, 아래는 근거를 코드로 열어 확인한 뒤의 판정이다.

**고친 것(모두 Minor 이하, 글과 주석)**

- `web/apps/portal/server/config.ts`의 `MOVE_SITES_HINT`가 "보증과 신고 링크"라고 적었다. 화면의 칸 이름은 "신원 확인 방식"과 "보고서 링크"라서 고쳤다. 두 축이 함께 짚었다.
- `widget-admin/src/widget_admin/server.py` 주석이 "출처 검사는 운영자용 접두사 아래에만 서고"라고 했다. 이 변경이 안쪽 접두사에도 검사를 건다. 주석을 고쳤다.
- `web/apps/portal/e2e/sites.ts` 머리 주석이 판 "3"의 설정을 말했다. 판 "4"의 사실로 고쳤다. 두 축이 함께 짚었다.
- `web/apps/portal/server/site-check.ts` 머리 주석의 "이름은 위젯 관리 서버의 계약과 같은 글자다"는 거짓이었다. `widget-admin/`에서 까닭 이름을 grep하면 0건이다. 로그에 남는 이름이고 티켓 16이 안쪽 길에 더할 때 같은 글자를 쓴다는 문장으로 바꿨다.
- `deploy/standalone/README.md`와 업그레이드 원고가 "사이트가 셀렉트에 보인다"고 적었다. `portal.ts`는 열린 사이트가 둘 이상일 때만 셀렉트를 보인다(`group.hidden = sites.length < 2`). 둘 다 "그 사이트의 위젯이 뜬다, 고르는 칸은 둘 이상일 때만 보인다"로 고쳤다. 명세 축이 짚었다.
- 업그레이드 원고 첫 단락의 "아래 1단계는 운영자가 직접 합니다"는 2단계가 맞다(1단계는 포트 열기). "판이 2나 3인 파일"도 "4보다 낮은 파일"로 고쳤다.
- `portal_settings.py` 독스트링과 `.claude/rules/widget-admin.md`가 `sites_portal_check`가 비어 있지 않음을 보장한다고 썼다. 그 제약은 NULL 아님만 보장한다. 빈 글자는 `sites_issuer_check`가, 신원 확인 방식의 세 값은 `sites_assurance_check`가 막는다. 셋을 나누어 적었다.

**남긴 것과 이유**

- 명세 축 (a-3) "handler의 제한 시간 시험이 2초 기본값을 쓴다"는 틀렸다. `handler.test.ts:40`의 `TIMEOUT_MS = 300`이 위젯 관리 서버와 Agent OS 클라이언트에 모두 들어간다. 고치지 않았다.
- 명세 축 (a-2) 페이지의 "받아 오지 못했다" 경고와 "다시 확인" 단추의 브라우저 동작에는 단위 시험이 없다. 티켓의 시험 항목에 없고 위젯 테스트 페이지 e2e가 이 화면을 본다. 필수 누락이 아니라서 남긴다.
- 표준 축의 "경고가 2초 안에 답하지 않을 때만 뜬다고 쓰지만 연결 실패와 오류 답에도 뜬다"는 Nit이다. 문장이 좁게 쓰였을 뿐 틀리지 않았다.
- 표준 축의 `widget-admin.ts`의 `siteOf`/`sitesOf`가 생성 타입이 이미 보장하는 꼴을 `unknown`으로 다시 검사한다는 지적은 Nit이다. 다른 서버의 답을 믿지 않는 방어라 두었다.
- 명세 축의 경고 알림 제목 "위젯 관리 서버에 닿지 못했다"는 명세가 본문만 정했다는 범위 넘침이다. 알림의 짜임에 필요한 정도라 두었다.

**PR 직전 리뷰에 밀 주장(이번에 새로 쓴 사실 문장)**

- "사이트 고르는 칸은 열린 사이트가 둘 이상일 때만 보인다"(README "첫 사이트 등록하기" 4단계, 업그레이드 원고 5단계). 근거는 `portal.ts`의 `group.hidden = sites.length < 2`다.
- "`sites_portal_check`는 NULL 아님을, `sites_issuer_check`는 빈 글자 아님을, `sites_assurance_check`는 세 값 중 하나임을 보장한다"(`portal_settings.py`, `.claude/rules/widget-admin.md`). 근거는 마이그레이션 0002다.
- "출처 검사는 운영자용 접두사와 안쪽 접두사 아래에 서고, 운영자용 쪽은 로그인 확인보다 앞이다"(`server.py`).
- 판 "4"의 설정에는 사이트가 없고 사이트의 값은 모두 위젯 관리 서버의 데이터베이스가 든다(`e2e/sites.ts`).

**다시 돌린 것**: 바꾼 두 파이썬 파일에 `ruff check`(통과)와 `pyright`(오류 0). 나머지는 커밋의 pre-commit으로 갈음한다. 바꾼 TS 파일은 주석과 글(`config.ts`의 진단 글 한 줄 포함)뿐이고 시험이 그 글자를 쥐고 있지 않은 것을 grep으로 확인했다. 단위 시험과 web verify는 슬롯을 받은 뒤 pre-commit이 돈다.

**카나리아.** `.claude/rules/widget-admin.md`를 고쳐 `tools/sibling_overlap.py`가 규칙을 원천으로 든 명세 일곱을 다시 재라고 알렸다(종료 코드 1). 그 가운데 이 티켓이 더한 문장(안쪽 길)을 겨냥한 새 명세 `.scratch/portal-admin/probes/canary/widget_admin_rule_internal_route.toml`을 썼다. `--preflight`와 `--shape`는 통과했다. 실제 회차는 네 개 모두 자식 `claude -p`가 "this login reached its time limit and cannot be renewed"로 답을 내지 못해 측정이 아니다(2026-12-15 티켓 05 세션과 같은 증상이다). 명세의 `# 최신 결과:` 줄에 그대로 적었고, 로그인을 새로 한 뒤 돌리는 몫은 남는다. 나머지 여섯 명세는 이 티켓이 건드린 문장이 아니라서 다시 재지 않았다(이 티켓이 바꾼 것은 "출처 검사" 항목에 안쪽 접두사를 더한 한 문장, 안쪽 길 항목, 앱을 짓는 곳 항목의 미들웨어 설명 한 줄이다). 알림은 남은 채 커밋한다.

## 두 세션이 같은 티켓을 맡은 일

인계 열기가 폴더 오류로 멈춘 뒤 새 세션 화면에 남은 지시문이 보내져, 새 세션(`local_de302d8c`, 13:56 UTC 생성)이 같은 브랜치를 맡았다. 중재 세션이 두 세션이 같은 슬롯을 요청한 것을 알렸고(둘 다 무거운 실행은 하지 않은 상태였다), 사용자에게 어느 쪽이 이어 갈지 물었다.

> 사용자: 같은 티켓(portal-admin 15)을 맡은 세션이 둘입니다. … 어느 쪽이 이어 갈까요? → "앞 세션이 계속 (Recommended)" (선택지 설명: 셀프 리뷰 반영과 티켓 정리를 이미 마쳐 컨텍스트가 있는 이 세션이 커밋, PR, 병합까지 잇고 새 세션은 멈춘다)

그래서 앞 세션(`local_c5f76f8f`)이 계속 맡고 새 세션은 멈춘다. 새 세션이 그사이 이 워크트리를 건드렸는지는 아래 커밋 직전의 `git status`로 본다.

## 커밋

커밋 `8b729483`(`feat!: 위젯 테스트 페이지가 사이트를 위젯 관리 서버에서 받는다 (portal-admin 15)`, 58개 파일). 첫 시도는 pre-commit에서 둘이 막혔다. 전체 pytest(876초), pyright, run-hooks는 통과했고, web-verify의 prettier 서식(11개 파일)과 변이 표 검사가 실패했다. 변이 표는 두 가지였다. `.scratch/pilot-portal/probes/endpoints_mutations.toml`의 변이 하나(audience를 발급자로 찾는 줄)가 이 변경으로 `context.ts`에서 `site-check.ts`의 `judgeSite`로 옮겨 가 원문이 0번이 되었고, 내 변이 표의 한 줄은 prettier가 여러 줄로 바꾼 코드와 맞지 않았다. 둘 다 원문을 새 자리와 모양으로 고쳤다. 옮긴 변이(번호 19)는 vitest 한 파일로 기대한 단언에서 빨강인 것을 다시 봤다. 둘째 시도는 `pnpm -C web verify`를 먼저 돌려 통과한 뒤 같은 슬롯에서 전체 pre-commit을 돌려 모두 통과했다(약 25분). 인용 대조 경고 7건은 이 일지의 셀프 리뷰 절에서 고친 문장의 옛 글을 따옴표로 옮긴 것이고 막지 않는다.

## PR 직전 리뷰 (CodeRabbit CLI 0.7.5, `--base dev`, 좌석 `not assigned`인데 끝까지 돌았다)

CLI는 `review_completed`, 종료 코드 0으로 끝났다. 지적 둘은 둘 다 오탐이고 코드를 열어 확인했다.

- Major로 낸 "`/portal/me`가 `widget_name`을 그대로 넘겨 브라우저가 `widgetName`을 못 읽는다"는 오탐이다. `web/apps/portal/server/handler.ts:297`이 `widgetName: site.widgetName`으로 바꿔 싣고, `web/apps/portal/browser/portal.ts:106`이 같은 `widgetName` 키를 읽는다. `widget_name`은 위젯 관리 서버와 `widget-admin.ts`(`siteOf`가 `widgetName`으로 바꾼다) 사이에서만 쓰인다.
- Major로 낸 "공유 사이트 게이트가 사이트 목록을 재사용한다"는 오탐이다. `site-gate.ts`의 `open()`은 부를 때마다 위젯 관리 서버를 새로 부르고 기억하는 것은 로그 중복을 막는 맵뿐이다. `site-gate.test.ts`의 "값을 고친 사이트를 다시 받아 오면…"과 "신원 확인 방식을 고친 값은 바로 다음 요청의 답에 실린다"가 이를 보고, 변이 표의 첫 변이가 되풀이 로그를 빨갛게 한다.

직접 읽어서 낸 것은 Minor 하나와 Nit 둘이고 모두 남긴다.

- Minor(성능): 사이트 끝점과 `/me`가 로그인 확인 뒤에 위젯 관리 서버를 이어서 부른다. 병렬로 부르자는 뜻이지만 티켓이 "로그인을 먼저 확인하고 들어온 것이 확인된 요청에서만 받아 온다"를 요구하고, 변이 표의 여섯째 변이가 그 순서를 지킨다. 받지 않는다.
- Nit(보안): `/internal/portal-settings`는 로그인이 없고 브라우저 머리 검사와 도커 네트워크 격리가 막는다. 싣는 칸은 다섯이고 비밀이 없으며 규칙 문서와 README가 그 전제를 적었다. 조치 없음.
- Nit: `site-gate.ts`의 `logged` 맵은 동시 요청에서 로그 줄이 한 번 더 남거나 빠질 수 있다. 오동작이 아니다.

이번에 새로 쓴 사실 문장 다섯 묶음(셀프 리뷰 절의 "밀 주장")을 리뷰어가 코드와 대조해 모두 맞다고 보고했다(`portal.ts:502`의 `sites.length < 2`, 마이그레이션 0002의 세 제약, `server.py`의 두 `CheckOrigin`, `config.ts`의 판 거절, 443의 `site.conf`가 `/internal/`을 404로 끊는 것).

## 봇 회차 (PR #739, 첫 회차)

푸시 `f766b2ca`에 CodeRabbit과 claude-review가 한 번씩 리뷰했고 검사는 모두 초록이었다(`llm`만 건너뜀). 지적 셋은 모두 Minor이고 첫 회차라 셋 모두 고쳤다. 보류한 것은 없다.

- CodeRabbit(변이 표, 범위 밖 지적): `.scratch/pilot-portal/probes/endpoints_mutations.toml`의 변이 17번이 `handler.ts`에서 `site`를 선언 앞에서 읽는다. 이 변경이 사이트 찾기를 로그인 뒤로 옮겨 `site` 선언이 `handler.ts:364`로 갔으므로 사실이었다. 변이를 "출처 검사를 로그인과 사이트 조회 뒤로 미룬다"로 다시 지었다(앞의 POST 검사를 지우고 사이트 찾기 앞에 넣는다). 표지는 처음에 `gate`로 적었는데 변이를 돌려 보니 첫 실패가 `demo` 사이트라 `demo`로 고쳤다. 슬롯에서 돌려 기대 빨강을 봤다.
- CodeRabbit(`web/packages/e2e-stack/src/widget-admin.ts`): `saveSite`의 응답에 오류 처리기가 없어 본문이 끊기면 약속이 끝나지 않는다. `response.once("error", reject)`를 더했다.
- claude-review(`widget-admin/src/widget_admin/origin.py`): `CheckOrigin`의 `from_browser: bool` 인자가 CODING_STANDARDS.md의 "불리언 플래그 인자를 만들지 않는다"에 걸린다. `caller: Literal["browser", "server"]`로 바꿨다(`server.py`의 안쪽 길 인스턴스는 `caller="server"`). 이 이름을 적은 `portal_settings.py` 독스트링과 `.claude/rules/widget-admin.md`도 같이 고쳤다. 위 일지의 옛 절("한 일")에 남은 `from_browser=False`는 그날의 기록이라 두었다.
- 다시 돌린 것: 변이 17번(기대 빨강), `pnpm -C web verify` 통과(196.7초), `tests/widget_admin` 선택 35건 통과(8.2초), pyright 0 오류, ruff 통과. 이 규칙 문서(`.claude/rules/widget-admin.md`)를 또 고쳤으므로 카나리아 재측정 알림은 그대로 남는다(로그인 만료로 측정하지 못한 채다).

## 인계

컨텍스트가 인계 문턱(20만 토큰)을 넘은 채 `셀프 리뷰 직전` 경계에 와서 새 세션으로 넘긴다. 이 세션의 제목은 `feature/15-test-page-fetches-sites-from-widget-admin`이었다. 받은 요청 범위는 "PR과 병합까지"다. 변경은 모두 커밋하지 않은 채 워크트리에 있다. 이 세션이 중재 세션에 보낸 슬롯 요청(커밋용 pre-commit과 Docker e2e)은 새 세션이 이어받는다. 중재 세션의 "[커밋 시작]"이 이 세션 앞으로 올 수 있으니, 새 세션은 첫 메시지로 중재 세션에 15를 이어받은 새 세션이라는 것을 알린다.

### 인계 지시문

```
다음 작업: .scratch/portal-admin/issues/15-test-page-fetches-sites-from-widget-admin.md. 위젯 테스트 페이지가 사이트를 위젯 관리 서버에서 받는다. 변경이 커밋 전 워크트리에 끝나 있다. 셀프 리뷰, 티켓 마감, 커밋, PR, 병합까지 잇는다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/portal-admin/issues/15-test-page-fetches-sites-from-widget-admin.md
브랜치: feature/15-test-page-fetches-sites-from-widget-admin
모델: Sonnet 5.5 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-18-2239-test-page-fetches-sites-from-widget-admin.md 의 "한 일", "확인한 것", "남은 일"
이어받을 상태: 인계: 셀프 리뷰 직전. 일지는 docs/journal/2026-12-18-2239-test-page-fetches-sites-from-widget-admin.md 이고 이 일지와 변경 전부가 커밋되지 않았다(같은 브랜치에 커밋한다). 티켓은 아직 ready-for-agent이고 체크박스가 비어 있다. 중재 세션 local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0에 슬롯 요청을 보내 둔 상태이니 이어받았다고 알린다. 슬롯 신호 없이는 전체 pytest, 전체 pre-commit, web-verify, Docker e2e, 선택 파일 시험도 돌리지 않는다
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

## 봇 둘째 회차와 병합

푸시 `196e55d8`은 전체 pre-commit이 한 번에 통과했다(pytest 891초, web-verify 493초). 검사는 모두 초록이었고 `llm`만 건너뛰었다.

- claude-review가 Critical과 Major 없이 Minor 하나(`site-check.ts` 머리 주석이 닫히지 않은 티켓 16을 가리킨다)와 Nit 하나(`siteOf`의 인자 타입)를 냈다.
- CodeRabbit은 푸시 뒤 요청 코멘트를 남겼는데도 체크가 `SKIPPED`(`Review skipped: manual review required for this OSS repository`)로 남아 `wait_ci`가 세 번 종료 4로 끝났다. 첫 요청 코멘트(18:25Z)에서 약 30분 뒤 두 번째 요청을 남기자 약 4분 안에 리뷰가 제출됐다(19:00:21Z). 요약 코멘트의 한도 문구는 읽어 보지 않았고, 첫 요청이 무시된 까닭은 재지 않았다.
- 둘째 회차 리뷰는 Minor 하나(Low value 표시. `saveSite`의 요청 시간 제한)만 냈다. 셋 모두 둘째 회차라 고치지 않고 보류 이유를 PR 739에 코멘트로 남겼다. 뒤의 작업으로 넘기는 일은 없다.

병합: PR 739를 `--squash --match-head-commit 196e55d8`로 병합했다(병합 커밋 `4b92009b`, 19:04:28Z). `--delete-branch`는 붙이지 않았고, `git ls-remote --exit-code --heads`가 종료 2로 끝나 원격 브랜치가 없어진 것을 확인했다. 주 체크아웃은 당기지 않았다. 주 체크아웃 미갱신: 루트는 dev(`467545f1`). 중재 세션에는 슬롯 반납을 보냈다.

이 회고를 싣는 PR 740의 봇 첫 회차: claude-review는 지적이 없었다. CodeRabbit은 Minor 하나(`canary-relogin-remeasure`의 재측정 지시가 `widget_admin_rule_startup.toml` 머리의 `--control-commit HEAD`를 그대로 따르게 해, 병합된 HEAD의 규칙 사본에 카나리아 구절이 있으면 돌리기 전 확인이 멈춘다)를 냈다. `tools/canary.py`의 `source_problems`를 읽어 맞는 지적임을 확인했고(같은 체크아웃의 대조군이면 그 검사를 건너뛴다), 그 항목에 대조군이 `paths` 밖 파일인 명세는 `--control-commit`을 빼고 친다는 문장을 더해 고쳤다. 돌려 보지는 않았고 코드를 읽어 한 판단이다.

## 회고

일지 `docs/journal/2026-12-18-2239-test-page-fetches-sites-from-widget-admin.md`와 이 세션을 읽었다. 후보 6개를 냈고 승인 4, 기각 1, 넘김 1이다. 넘김은 사용자가 답했다. 이 세션에서 반영하는 것은 없다(병합 뒤라 반영은 새 harness 티켓이다).

승인:

1. **코드를 옮긴 PR이 그 코드를 가리키는 기존 변이를 돌려 보지 않아, 선언 앞에서 변수를 읽는 변이가 남았다.** 사건: 사이트 찾기를 로그인과 위젯 관리 서버 조회 뒤로 옮겨 `handler.ts`의 `site` 선언(364행)이 POST 검사(343행)보다 뒤가 되었다. `endpoints_mutations.toml`의 17번 변이가 그 앞에서 `site`를 읽는데, `mutate.py --check`와 pre-commit의 `--staged`는 원문이 한 번 있는지만 보아 지나갔고 CodeRabbit이 첫 회차에 짚었다. 층: 원문 검사로는 못 잡고 변이를 돌려야 알 수 있어 지침 후보다. 간 자리: 새 항목 `mutation-semantics-stale-after-code-move`(1회차). 옛 17번을 돌려 `ReferenceError`가 났는지는 재지 않았고 선언 순서를 읽어 판단했다.
2. **인계 열기가 폴더 경로를 읽지 못해 멈췄고, 새 세션 화면에 남은 지시문이 보내져 같은 티켓을 맡은 세션이 둘이 되었다.** 사건: 일지 "인계 못함" 줄과 "두 세션이 같은 티켓을 맡은 일" 절. 간 자리: `open-session-folder-path-not-read`(5회차). 고침 항목인데 5회차이고 chore가 반영한다. 남은 화면이 보내지는 것을 막는 길은 이 항목의 처방에 없어 본문에 적었다.
3. **인계에 실패해 `인계 못함`을 적은 뒤에도 인계 계기가 다시 왔다.** 사건: 커밋 뒤와 PR 연 뒤에 계기가 다시 왔고 그때마다 넘기지 않는다고 판정했다. 간 자리: `0518`(26회차).
4. **CodeRabbit이 요청 코멘트 뒤에도 건너뜀 상태로 남아 `wait_ci`가 종료 4로 끝났다.** 사건: 위 "봇 둘째 회차와 병합"의 둘째 항목. 같은 증상이라 회차로 세되 요약 코멘트의 한도 문구는 읽어 보지 않았다. 간 자리: `wait-ci-rate-limit-only-in-summary-comment`(3회차).

넘김과 사용자의 답:

- **카나리아 명세의 자식 `claude -p`가 로그인 시간 제한으로 답하지 못해 재측정하지 못했다.** 로그인은 에이전트가 할 수 없는 일이라(사람만 할 수 있는 것) 사용자에게 물었다. 사용자는 "대기열에 사람 몫 항목으로 남긴다 (Recommended)"를 골랐다.

> 사용자: 대기열에 사람 몫 항목으로 남긴다 (Recommended) — `.scratch/retro-queue/`에 "로그인을 새로 한 뒤 명세 일곱을 다시 잰다"를 사람 몫 항목으로 적습니다. 회차를 세지 않고 chore 계기에도 들지 않으며, 이 일지에 사용자가 정했다고 기록합니다.

  간 자리: 새 항목 `canary-relogin-remeasure`(사람 몫).

기각:

- 다시 쓴 변이 17번의 표지를 처음에 `gate`로 적었다가 돌려 보니 `demo`였다. 이미 있는 검사(`tools/mutate.py`가 "표지 없음"을 그 자리에서 알렸다)가 커밋 전에 잡았다.

만료: 같은 날짜 기준의 두 출력(`queue_open_rows.py`와 `--ref origin/dev`)에 모두 든 다섯(`coderabbit-review-findings-judged-unopened`, `embed-toc-lags-headings`, `spec-measurement-deferred-to-ticket-again`, `spec-names-new-implementation-paths`, `web-edit-hook-skips-server-code`. 모두 승인 2026-12-04)을 닫았다.

회차 5 이상인 열린 항목이 여럿이라(`open-session-folder-path-not-read` 5회차, `0518` 26회차 등) chore 배치의 조건은 차 있다. 그러나 이 PR은 portal-admin의 마지막 티켓이 아니므로 결정표의 chore 줄은 맞지 않는다.

이 chore 커밋의 첫 pre-commit(915초)은 pytest 한 건에서 막혔다(`tests/tools/test_rerun_runner.py::test_같은_갈래가_두_번_든_파일럿의_두_회차가_함께_돌아도_번호가_다르다`, `max(running)`이 2여야 하는데 1). 둘이 1초 안에 겹쳐 돌아야 하는 시간 시험이고, 같은 때 web-verify(590초)가 돌았다. 이 커밋은 마크다운만 바꿔 그 시험의 입력이 닿지 않는다. 부하에서만 빨개지는 시간 시험은 0306이 받아들인 종류라(`docs-only-commit-precommit-slow-again`이 그렇게 센다) 새 항목을 쓰지 않고 여기에만 적는다.

## 다음

결정표를 위에서부터 봤다. 운영에서 개발로 합치기 줄은 `origin/main`이 `origin/dev`의 조상이라(`git merge-base --is-ancestor`가 0) 맞지 않고, 출시 PR 줄은 `origin/main..origin/dev`에 기능 계획의 `**끝:**` 줄을 더한 커밋이 없어 맞지 않는다. portal-admin에 막힌 것이 없는 `ready-for-agent` 티켓은 16 하나다(06, 07, 15가 done이다). 17은 16에 막혀 있다. 15가 마지막 티켓이 아니라서 하네스 chore 배치 줄도 맞지 않는다. 티켓 16을 맡은 실행 중인 세션은 `list_sessions`에 없다. 그래서 다음은 티켓 16의 구현이다.

```
다음 작업: .scratch/portal-admin/issues/16-closed-site-notice.md. 닫힌 사이트를 위젯 관리 화면에 알린다
다음 단계: 구현
어디서: 새 세션. 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌고(그 스킬이 사람에게 넘기는 것은 보고만 하고 답을 기다리지 않는다) 그 뒤 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 16-closed-site-notice)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
시작 프롬프트: /implement .scratch/portal-admin/issues/16-closed-site-notice.md
브랜치: feature/16-closed-site-notice
모델: Sonnet 5.5 / high
읽을 것: docs/journal/2026-12-18-2239-test-page-fetches-sites-from-widget-admin.md 의 "회고"와 "다음" 절. 그 일지의 "한 일"과 "확인한 것"이 위젯 테스트 페이지 서버의 새 구조(`site-check.ts`의 `judgeSite`, `site-gate.ts`의 닫힘 까닭 셋, `widget-admin.ts`)를 적었다
이어받을 상태: 카나리아 재측정은 사람 몫(대기열 canary-relogin-remeasure)이라 이 티켓이 기다리지 않는다. 이 티켓이 `.claude/rules/widget-admin.md`를 또 고치면 같은 알림이 다시 나고, 로그인이 풀리지 않았으면 그 회차도 측정이 아니라고 적고 이어 간다. `judgeSite`의 닫힘 까닭 이름 셋(`issuer_not_in_site_file`, `origin_not_allowed`, `key_mismatch`)은 이 티켓의 안쪽 길이 위젯 관리 서버의 계약에 같은 글자로 더한다. 무거운 실행을 중재하는 세션 local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0이 돌고 있으면(list_sessions로 본다) 슬롯 규약(요청, 신호, 반납)을 따르고, 돌고 있지 않으면 규약 없이 돌린다. 15의 두 세션 사건 때문에 같은 브랜치의 세션이 이미 있는지 시작 전에 list_sessions로 본다
확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-18T13:41:06Z
인계 못함 셀프 리뷰 직전: `open_session.ps1`이 `fired=`와 `page=` 뒤 폴더 오류("새 세션 화면의 입력창 묶음에서 폴더 경로를 찾지 못했다. 보내지 않았다.")로 멈췄다(22:42 KST). 티켓 09 일지가 센 같은 오류이고 대기열 `open-session-folder-path-not-read`의 다섯째 회차다. 제목을 되돌리고 이 세션에서 잇는다. 같은 파일로 다시 돌리지 않았다. 지시문이 새 세션 화면에 남아 있을 수 있으니 사람이 보내지 말고 지워야 한다(보내면 같은 브랜치의 세션이 둘이 된다).
