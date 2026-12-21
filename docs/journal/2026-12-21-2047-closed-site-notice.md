# 2026-12-21 (20:47) 닫힌 사이트를 위젯 관리 화면에 알린다 (portal-admin 티켓 16)

브랜치 `feature/16-closed-site-notice`, 워크트리 `.claude/worktrees/05-widget-restore-command-45c2a5`. 모델 Sonnet 5.5 / high. 다른 세션이 연 곁 세션이다(티켓 15를 병합한 같은 세션이 이어서 16을 맡았다). 컨텍스트 압축을 한 번 거쳤다.

## 사용자 프롬프트

처음 지시문은 티켓 15(`15-test-page-fetches-sites-from-widget-admin`)를 `implement` 스킬로 PR과 병합까지 하라는 것이었고 이미 병합됐다(PR 739, 회고 740). 그 뒤 사용자가 이어서 티켓 16을 시켰다.

> 사용자: 16 이어서

범위는 티켓 15와 같다. PR과 병합까지이고, 병합은 `next-session` `merge.md`의 "워크트리에서 병합할 때"를 따른다. 무거운 실행(전체 pytest, 사진 비교, 변이 표 전체, Docker e2e, 커밋)은 중재 세션 `local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0`의 슬롯 신호를 받아서만 돌렸다. 사용자의 정정이나 방향 전환은 없었다.

## 한 일

- **위젯 테스트 페이지 서버.** 안쪽 길 `POST /internal/site-openness`(`handler.ts`, `site-openness.ts`)가 받은 사이트마다 `judgeSite`를 그대로 불러 열림과 까닭을 답한다. 브라우저 머리(`Sec-Fetch-Site`, `Origin`)가 하나라도 있으면 403이다. `serve.ts`가 본문을 1MiB까지 읽는다.
- **위젯 관리 서버.** `portal_check.py`가 운영자용 답을 지을 때마다 물어 `portal_openness`(`null`, `open`, `closed`와 까닭, `unknown`)를 싣는다. 실패는 모두 `unknown`이고 저장은 막히지 않는다. 시작 값은 `WIDGET_ADMIN_PORTAL_URL`이고 compose가 `http://portal:3000`을 준다. 계약 파일에는 요청과 답의 컴포넌트만 싣고 경로는 싣지 않는다.
- **계약 추가.** 목록 줄(`SiteSummary`)에 `issuer`를 더했다. 목록 알림이 "발급자 `<값>`이 사이트 파일에 없다"를 적으려면 줄에 발급자가 있어야 한다. 명세 표에도 한 줄 더했다(셀프 리뷰 반영).
- **화면.** 목록의 닫힌 줄(경고 아이콘과 "열리지 않음"), 표 위의 경고 알림, 확인하지 못함의 정보 알림, 사이트 화면의 경고 알림, 닫힌 사이트에서 "위젯 테스트 페이지에서 열기" 숨김. 저장하면 서버가 돌려준 사이트로 캐시를 바꾸므로 알림이 바로 바뀐다. 저장 요청 본문은 칸마다 지어 `portal_openness`를 싣지 않는다.
- **시험.** 위젯 관리 서버 시험(대역 `portal_stub.py`), 위젯 테스트 페이지 서버 시험, 화면 시험(목록 6, 사이트 화면 7), 스토리 셋(`WithClosedSite`, `OpennessUnknown`, `Broken`), 사진 열두 장, 단독 배포 e2e 둘.
- **변이 표.** `.scratch/portal-admin/probes/closed_site_notice_mutations.toml`의 변이 여덟이 모두 기대대로 빨강(표지 포함). 첫 판은 표지를 비워 돌려 실제 실패 출력을 보고 채웠다.

## 중간에 고친 것

- 시험 단언의 `as HTMLElement`가 원칙 III를 어겨 `throw`하는 도우미(`alertOf`)로 바꿨다.
- 발급자가 `null`일 때 "발급자 가"로 읽히던 문장을 "이 사이트의 발급자가"로 풀었다(`IssuerSubject`).
- 첫 변이 표는 `[runner.pytest]`를 선언해 `mutate.py --check`가 "내장 러너 이름"이라며 거절했다. 선언을 지웠다.
- 변이 표의 표지에 쓸 수 있는 문구를 첫 실행에서 `MUTATE-FILL`로 남기고, 실제 실패 출력에서 단언마다 나오는 문구를 골라 채웠다.

## 셀프 리뷰

범위: base `498d249a`, 변경 36개 파일, 미추적 8개(사진 열두 장 제외), 커밋 0. 이 세션은 곁 세션이라 인계하지 않고 이어 갔다. 표준 축과 명세 축 모두 Critical, Major는 없었다.

고친 것:
- 명세 표 "사이트 목록" 줄에 발급자를 더하고, 표의 "아래 발급자"는 사이트 화면에서만 그렇게 적는다는 문장을 한 줄 더했다(`.scratch/portal-admin/spec.md`).
- 프로브 색인(`.scratch/portal-admin/probes/README.md`)에 새 변이 표의 줄을 더했다.
- 배포 안내의 새 문단이 알림 자리와 원인 목록을 닫힌 것처럼 적던 것을 고쳤다. 알림은 목록 위의 정보 알림 하나이고 원인은 시간 초과, 닿지 못함, 알아볼 수 없는 답, 주소 없음이다. `compose.override.yaml`이 `widget-admin`의 `environment:`를 통째로 다시 정의한 경우도 적었다.
- 루트 `README.md`의 "확인하지 못함"을 화면이 실제로 알리는 말로 풀었다.
- `serve.ts`와 `handler.ts`의 주석이 "본문은 안쪽 길 하나만 읽는다", "브라우저로 닿은 요청은 무엇도 알지 못한다"로 적던 것을 사실대로 고쳤다. 본문은 모든 요청에서 읽고, 상한을 넘으면 처리기의 403이 아니라 413이 난다(둘 다 거절).
- `AskedSite`를 계약의 `SiteToCheck`에서 뽑은 타입으로 바꿨다. 위젯 관리 서버가 요청 칸 이름을 바꾸면 타입 검사가 빨개진다.
- 실패를 기대하는 시험(`test_portal_openness.py`)에 "물음이 대역까지 갔다"는 표지(`len(portal.calls) == 1`)를 더했다.
- 변이 표 머리의 "줄 하나"를 "한 곳"으로 고치고, `파일:줄:칸` 표지가 시험 파일을 고치면 어긋난다는 말을 더했다.
- `_contract_only_route`의 독스트링이 "경로는 계약에서 뺀다"로 적던 것을 "싣지 않는다"로 고쳤다.

남긴 것과 이유:
- `upgrade/` 올림 원고는 쓰지 않는다. 제목에 느낌표가 붙은 PR이 싣는 규약이고(`docs/constitution/operations.md`), 이 값은 선택이며 compose가 기본값을 준다. 덧씌움 파일 사례는 배포 안내에 한 문장으로 적었다.
- 단독 배포 e2e의 둘째 시험(실제 두 서버로 닫힌 사이트를 등록)은 티켓 17의 8단계와 가깝지만, 이쪽은 compose가 잇는 주소(`http://portal:3000`)가 실제로 이어지는지를 API로 본다. 17은 브라우저로 화면을 본다(`17-end-to-end-browser-test.md`의 8단계 문장에서 읽었다). 17에서 중복이 드러나면 그때 줄인다.
- `site_routes._to_check`와 `site_store.listing`의 사이트 짓기는 입력이 다르다(모델과 한 번의 읽기에서 나온 행). 합치려면 모델을 새로 지어야 해서 두었다.
- `portal_check.py`가 계약 모델, 클라이언트, 주소 읽기를 한 파일에 둔 것, `parse_portal_url`이 `parse_agent_os_url`에 위임하는 것, `UNREADABLE_PORTAL_URL` 표지 문자열, `isClosed`와 `closedReasonsOf`가 같은 `state`를 두 번 읽는 것은 Minor/Nit이라 남겼다. 같은 모양이 `agent_os_url` 쪽에도 있어 한 번에 손댈 일이다.
- 적었는데 읽지 못한 `WIDGET_ADMIN_PORTAL_URL`이 종료 코드 1로 멈추는 동작은 명세에 없고 배포 안내 표에만 있다. `WIDGET_ADMIN_AGENT_OS_URL`과 같은 규약이라 그대로 둔다.

PR 직전 리뷰에 밀 주장(이번에 새로 쓴 사실 문장):
- "`serve.ts`는 모든 요청의 본문을 읽고, 1MiB를 넘으면 처리기를 부르지 않고 413으로 답한다. 브라우저 머리를 단 요청이 큰 본문을 달고 오면 403이 아니라 413이 난다."
- "알림은 목록 위의 정보 알림 하나이고 사이트 화면에는 두지 않는다(주소 없음, 2초 초과, 닿지 못함, 알아볼 수 없는 답 모두 `unknown`)."
- "`compose.override.yaml`로 `widget-admin`의 `environment:`를 통째로 다시 정의했다면 `WIDGET_ADMIN_PORTAL_URL`을 더해야 알림이 늘 서지 않는다."

## PR 직전 리뷰

`coderabbit-review` 서브에이전트가 기준점 `498d249a`(origin/dev와 같다) 이후 커밋 하나를 봤다. CLI 0.7.5, `Seat: not assigned`(Plan: Free)에서 `coderabbit review --agent --committed --base origin/dev`가 파일 60개를 한 번에 돌아 종료 코드 0, `review_completed`, findings 3건(major 1, minor 2)을 냈다. 위 세 밀 주장도 서브에이전트가 코드를 읽어 대 봤다(손으로 읽은 것이고 시험을 돌리지 않았다).

고친 것(PR 열기 전, 값이 작아서):
- 제한 시간 시험(`test_portal_openness.py`)의 대역이 `{"sites": []}`를 늦게 줘서, 끝까지 기다리는 클라이언트도 `unknown`이 되어 같이 통과했다. 늦은 답을 물은 사이트(`acme`)의 `open`으로 바꿨다. 제한 시간을 30초로 늘린 변이를 손으로 넣어 `{'state': 'open'} != {'state': 'unknown'}`로 빨강인 것을 봤고 되돌렸다. 그 파일의 17개는 초록이다.
- 단독 배포 e2e의 `listed.get(WIDGET_SITE)?.portal_openness ?? null`이 목록에서 그 사이트가 빠져도 통과해서, 앞에 `listed.has(WIDGET_SITE)`를 단언했다.
- 배포 안내 둘째 밀 주장의 불완전함. "사이트 화면에는 알림을 두지 않습니다"가 `unknown` 알림에 한한다는 말이 없어 앞 문장의 "사이트 화면 머리 아래의 알림"과 부딪혀 보였다. 또 알림은 담은 사이트가 하나 이상일 때만 선다는 조건이 빠져 있었다. 둘 다 적었다.
- 배포 안내 셋째 밀 주장의 표현. 서브에이전트는 compose가 override 파일의 `environment:`를 키별로 합치므로 "통째로 다시 정의"는 `!override`를 쓸 때만 일어난다고 짚었다(그 합침은 내가 확인하지 못했다). 합침 방식을 단정하지 않는 말로 바꿨다. 자기 파일에서 `widget-admin`의 `environment:`를 다시 적었다면 `WIDGET_ADMIN_PORTAL_URL`이 남았는지 보라고 하고, 고쳐 쓴 `compose.yaml`도 같은 영향을 받는다고 더했다.

남긴 것과 이유:
- `serve.ts`가 상한을 넘은 본문을 끝까지 흘려보내 느린 큰 본문이 연결을 오래 쥘 수 있다는 지적(CLI는 Major, 우리는 Minor로 내림). 방문자 쪽 nginx의 세 리스너가 `client_max_body_size 1m`로 끊고(`deploy/standalone/proxy/site.conf`), 안쪽 길은 프록시가 넘기지 않아 같은 네트워크에서만 닿으며, `createServer`에 요청 제한 시간을 따로 주지 않아 Node의 기본값이 끊는다. 흘려보내는 까닭(읽다 멈추면 소켓이 끊겨 413이 나가지 못한다)은 주석에 있어, 이 판단 근거 한 문장을 `readBody` 주석에 더하는 데 그쳤다.

## 검증

(아래는 각 명령이 끝난 턴에 채운다.)

- 정적 검사: `ruff check`·`format --check`, `pyright`(오류 0), `lint-imports`(계약 9개 모두 지킴), web의 `prettier --check`·`tsc`·`eslint`가 모두 초록이다. 리뷰 반영 뒤에 바뀐 파일은 prettier, eslint, tsc(포털 앱), ruff를 다시 쳐 초록이다.
- 첫 커밋 시도는 pre-commit의 `mutation tables` 검사(`tools/mutate.py --staged`)에서 빨개져 커밋되지 않았다(pytest, web-verify 등 다른 검사는 모두 통과). 티켓 06의 변이 표 `site_list_mutations.toml`이 가리키던 줄 `return { text: "담지 않음", muted: true };`이 이번에 `portalOf`를 `content`를 돌려주는 모양으로 고치며 `return { content: "담지 않음", muted: true };`로 바뀌어, 원문이 0번이었다. 표의 `old`와 `new`를 새 모양에 맞췄다. `mutate.py --check`로 원문 15개가 한 번씩 있음을 보았고, 그 변이(4번)만 번호를 골라 돌려 기대대로 빨강(표지 포함)임을 도구의 출력으로 확인했다.
- 변이 표 여덟: `tools/mutate.py`가 "변이 8 모두 기대대로"로 단언했다(표지 포함, 도구의 출력). 변이 뒤 소스에 변이가 남지 않은 것은 손으로 봤다(변이가 넣은 글을 `Grep`으로 세어 0건).
- 사진 비교 `pnpm -C web visual:widget-admin`: 94개 통과(도구의 출력). 바뀐 기존 사진은 없고 새 사진 열두 장(`pages-sitepage--broken`, `templates-sitesscreen--with-closed-site`, `templates-sitesscreen--openness-unknown`의 두 폭과 라이트·다크)이 늘었다는 것은 `git status`로 봤다. 새 사진 가운데 다섯 장(`with-closed-site` 1280 라이트와 320 다크, `openness-unknown` 1280 다크, `broken` 1280 라이트와 320 다크)은 `Read`로 열어 손으로 봤다. 닫힌 줄은 경고 아이콘과 "열리지 않음", 알림은 표 위와 사이트 화면 머리 아래에 선다. 나머지 일곱 장은 열지 않았고 같은 스토리의 다른 모드라 어림이다.
- e2e 셋(이 PC, 중재 세션의 슬롯 안, 도구의 출력): 단독 배포 `pnpm -C web/packages/e2e-standalone exec playwright test` 39개 통과(6.9분, 새 시험 둘 포함), 위젯 관리 화면 11개 통과(1.0분), 위젯 테스트 페이지 54개 통과(1.3분). 세 로그 모두 건너뜀과 실패가 0이다. 새 단독 배포 시험 둘은 방문자용 포트 443과 8444에서 안쪽 길이 404로 끊기고 서버 안에서는 닿아 브라우저 머리가 있는 요청만 거절하는 것, 위젯 관리 서버가 실제 위젯 테스트 페이지 서버에 물어 사이트 파일에 없는 발급자를 닫힘과 까닭으로 싣는 것이다. 끝난 뒤 `docker ps`로 시험용 postgres 둘(다른 세션의 것)만 남은 것을 봤다.
- 카나리아(측정 아님): `.claude/rules/widget-admin.md`를 또 고쳐 `tools/sibling_overlap.py`가 그 규칙을 원천으로 든 명세 여덟을 다시 재라고 알렸다(종료 코드 1). 자식 `claude -p`에 짧은 질문 하나(`claude -p --setting-sources project,local --strict-mcp-config --model sonnet`, 질문은 파일로)를 보내 봤더니 `Failed to authenticate: this login reached its time limit and cannot be renewed`로 답했다(손으로 봤다). 로그인은 사람만 할 수 있는 일이라 측정하지 못했다. 티켓 15와 같은 증상이고 사용자가 정한 대기열 항목 `canary-relogin-remeasure`(상태 열림, 사람 몫)가 그대로 받는다. `uv run python tools/canary.py --preflight`로 여덟 명세의 돌리기 전 확인만 돌려 모두 통과했다(`사전 확인 통과 8 · 실패 0. claude 는 돌리지 않았다`, 도구의 출력). 이 확인은 규칙이 실리는지를 재지 않는다. 이 알림이 남은 채 커밋한다. 이번에 고친 곳은 `create_app` 줄(인자 둘 더함)과 새 항목 하나(`portal_openness`)뿐이고, 명세 여덟의 카나리아 문구가 든 항목은 건드리지 않았다(`git diff`를 읽었다).
- 실제 모델 e2e `uv run --env-file ../../../.env pytest -m llm_portal -q`: 1개 통과(145초). `LLM 토큰 합계 6,997(입력 6,925, 출력 72). 트레이스 1개, 모델 호출 2건.` 계기는 `web/apps/portal/server`를 건드린 것이다(`operations.md` LLM 테스트).
