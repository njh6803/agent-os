<!-- 이 파일은 도구가 만든다. 기능 계획(`.scratch/<slug>/plan.md`)이나 `.scratch/plan-head.md`를 고치고 `uv run python tools/plan_table.py`를 돌린다. -->
# 전체 계획

규약(기능 하나에 디렉터리 하나, 프론티어, 계약 티켓, 상태 전이)은 `docs/agents/issue-tracker.md`의 전체 계획 절이 원천이다. 순서와 범위의 근거는 `docs/journal/`에 있고, 첫 슬라이스의 범위는 아래 목표 배치 뒤에 있다.

아래 기능 표와 프론티어는 도구가 기능 계획에서 만든다. 기능 계획 `.scratch/<slug>/plan.md`나 이 파일(`.scratch/plan-head.md`)을 고치고 `uv run python tools/plan_table.py`를 돈다. 기능의 상태는 손으로 적지 않고 기능 계획의 `끝` 줄과 티켓의 `Status:`에서 정해진다.

프론티어에 오른 기능이라도 그 기능 계획 본문의 첫 문장이 먼저 끝낼 하네스 일을 적었으면 그 일이 끝난 뒤에 시작한다. 하네스 일은 `**Blocked by:**`에 적을 수 없어 프론티어가 그것을 보이지 못한다. 지금 그렇게 기다리는 기능은 없다.

## 목표 배치

슬라이스가 끝날 때마다 채워진다. 현재 트리는 `README.md`.

```
src/agent_os/
  main.py                  진입점. run → channel, serve → server. 어댑터를 조립해 넘긴다
  server.py                슬라이스 2. create_app() 하나가 FastAPI 앱을 조립한다. 전역 app은 없다(ADR 0010)
  sdk/  core/  adapters/
  channel/cli/             슬라이스 1
  http/                    슬라이스 2. HTTP 표면의 공용 배관(에러 봉투, 상태 코드 표, 미들웨어, 변환기). 채널과 관리가 쓴다(ADR 0016)
  channel/http/            슬라이스 2. POST /runs, POST /runs/{run_id}/approval. SSE(ADR 0014). 슬라이스 4가 최종 사용자 접두사의 시작, 결정, 구독을 더하고(ADR 0023) end-user-continuation이 이어 가기를 더한다(ADR 0022 이력)
  admin/http/              슬라이스 2. GET 넷과 /health. plugin-toggle 이 첫 쓰기 경로 PUT /plugins/{kind}/{name}/enabled 를 더한다. 승인은 여기가 아니라 채널이다
openapi.json               슬라이스 2. 커밋된 계약. tools/export_openapi.py 가 만들고 테스트가 최신성을 본다
web/                       슬라이스 3부터. pnpm 워크스페이스. 파이썬과 루트 분리
  apps/admin/              Next.js 관리 화면. 브라우저가 토큰을 들고 Next 는 rewrites 중계, 루프백만(ADR 0019. 이미지 안의 예외는 ADR 0056)
  apps/widget/             슬라이스 4. 채팅 위젯. React 19 컴포넌트로 Next 16 iframe 페이지와 Vite element 번들을 낸다(ADR 0024)
  packages/api-client/     openapi.json에서 openapi-typescript 로 생성해 커밋한다(ADR 0021). 위젯 클라이언트가 는다
  packages/ui/             슬라이스 4. 디자인 시스템. 디자인 토큰과 atoms·molecules, Storybook. 두 앱이 소스를 import 한다(ADR 0026)
```

첫 슬라이스: `plugins/agents/`의 파이썬 에이전트 하나를 CLI로 실행하면, Anthropic 모델을 호출하고 MCP stdio 서버 하나의 도구를 써서 답을 내며, 실행 전체가 이벤트 스트림으로 나오고 JSONL 트레이스로 남는다. 첫 슬라이스가 끝나기 전에는 만들지 않는 것: 선언적 그래프 정의, 원격·WASM·FaaS 실행, 메모리·RAG, 멀티테넌시, UI, 스케줄러, HTTP 채널, 스킬 로더와 모델 로더(디렉터리와 `kind`만 예약).

## 기능 표

| 슬라이스 | 기능 | 내용 | Blocked by | Status |
|---|---|---|---|---|
| 1 | [first-slice](first-slice/plan.md) | CLI로 에이전트 하나를 실행하면 모델을 부르고 도구를 써서 답하며, 실행 전체가 이벤트로 남는다. | 없음 | done |
| 2 | [admin-api](admin-api/plan.md) | 관리 서버가 서고, 플러그인 목록과 지난 실행의 기록(트레이스)을 읽기 전용으로 볼 수 있다. | first-slice | done |
| 2 | [http-channel](http-channel/plan.md) | 운영자가 HTTP로 실행을 시작하고 승인하며, 응답은 실시간 이벤트 스트림으로 받는다. | first-slice | done |
| 2 | [interrupts](interrupts/plan.md) | 위험한 도구를 쓰기 전에 실행이 멈추고, 사람이 승인하면 멈춘 자리에서 이어 간다. | first-slice | done |
| 2 | [plugin-toggle](plugin-toggle/plan.md) | 운영자가 플러그인을 켜고 끌 수 있고, 꺼진 플러그인을 부른 실행은 시작 전에 막힌다. | admin-api | done |
| 3 | [admin-style](admin-style/plan.md) | 관리 화면에 디자인 시스템을 들여 모든 화면을 새 스타일과 반응형으로 다시 그린다. | design-system, design-refresh, design-artifacts | done |
| 3 | [web-admin](web-admin/plan.md) | 웹 관리 화면의 뼈대를 세워, 플러그인 보기와 켜고 끄기, 실행 보기, 승인을 화면에서 할 수 있게 한다. | admin-api, http-channel, plugin-toggle | done |
| 4 | [conversation](conversation/plan.md) | 끝난 실행을 이어 가며 대화를 나눌 수 있고, 대화가 길어지면 런타임이 앞부분을 요약한다. | http-channel, web-admin | done |
| 4 | [design-artifacts](design-artifacts/plan.md) | 디자인 시스템과 화면을 곧 닫히는 Claude Design에서 Claude 아티팩트로 옮겨 둔다. | design-refresh | done |
| 4 | [design-card-build](design-card-build/plan.md) | 디자인 시스템 아티팩트의 컴포넌트 카드를 저장소의 짓기 명령으로 직접 만들게 한다. | design-reverse-sync | done |
| 4 | [design-refresh](design-refresh/plan.md) | 디자인 시스템의 색과 글꼴과 밀도를 관리 화면에 어울리도록 다시 탐색해 골라 코드에 옮긴다. | design-system | done |
| 4 | [design-reverse-sync](design-reverse-sync/plan.md) | 사람이 웹에서 고친 디자인 시스템을 검사를 거쳐 저장소의 코드로 다시 들이는 길을 만든다. | design-artifacts | done |
| 4 | [design-system](design-system/plan.md) | 위젯과 관리 화면이 함께 쓰는 디자인 토큰과 기본 컴포넌트, 화면 사진 비교 검사를 만든다. | web-admin | done |
| 4 | [end-user-channel](end-user-channel/plan.md) | 사이트가 서명한 토큰을 가진 최종 사용자가 실행을 시작하고 결과를 받는 별도 경로를 연다. | http-channel, web-admin | done |
| 4 | [end-user-continuation](end-user-continuation/plan.md) | 최종 사용자 경로에서도 앞 대화를 이어 가고, 긴 대화의 비용과 실패 원인을 다룬다. | conversation, end-user-channel | done |
| 4 | [mcp-shutdown](mcp-shutdown/plan.md) | 실행이 취소되거나 서버가 내려갈 때 MCP 서버 프로세스와 그 자식까지 함께 내려가게 한다. | end-user-channel | done |
| 4 | [web-widget](web-widget/plan.md) | 다른 사이트에 붙이는 채팅 위젯을 만들어, 질문하고 답과 도구 호출과 승인을 대화 안에서 본다. | conversation, end-user-channel, end-user-continuation, design-system, design-refresh, design-artifacts | done |
| 5 | [model-plugin](model-plugin/plan.md) | 모델을 플러그인으로 읽어, 에이전트가 고른 모델 설정을 서버를 다시 띄우지 않고 쓴다. | 없음 | done |
| 6 | [skill-plugin](skill-plugin/plan.md) | 스킬을 플러그인으로 읽어, 에이전트가 고른 스킬의 이름과 설명과 본문을 받아 쓴다. | 없음 | done |
| 7 | [approval-rules](approval-rules/plan.md) | 운영자가 승인 규칙 파일로 도구 호출을 거부하거나 승인을 요구하거나 허용하게 정한다. | skill-plugin | done |
| 7 | [local-model](local-model/plan.md) | 바깥 API를 쓸 수 없는 환경에서도 OpenAI 호환 모델 서버로 에이전트를 돌릴 수 있게 한다. | 없음 | done |
| 7 | [mcp-http](mcp-http/plan.md) | 원격 MCP 서버에 주소로 접속해, 실행마다 서버를 새로 띄우는 시작 비용을 없앤다. | 없음 | done |
| 7 | [pilot-portal](pilot-portal/plan.md) | 위젯을 담는 위젯 미리보기 페이지가 로그인 없이 온 사람에게 사이트 토큰을 내, 위젯을 붙일 사이트가 없는 공개 데모와 배포 환경을 돕는다. | 없음 | done |
| 8 | [answer-eval](answer-eval/plan.md) | 운영자가 관리 화면에서 평가 세트로 에이전트를 돌려 도구 호출과 답과 문서 근거를 검사하고, 답이 맞았는지는 모델이 판정하고 사람이 고칠 수 있는 평가 보고서를 낸다. | base-agent, rag-engine:release-image | in-progress |
| 8 | [answer-markdown](answer-markdown/plan.md) | 모델이 지은 답을 마크다운으로 그리는 공유 부품을 만들어 위젯에 적용해, 제목·목록·표·링크가 든 답이 기호 없이 읽히게 한다. | 없음 | done |
| 8 | [base-agent](base-agent/plan.md) | 기본 에이전트 assistant와 문서 검색 스킬·연결·규칙을 함께 내, 요구가 없으면 그대로 쓰고 요구가 있으면 복사해 커스텀 에이전트를 만들게 한다. | mcp-http, approval-rules | done |
| 8 | [release-image](release-image/plan.md) | 판마다 서버와 관리 화면과 위젯과 위젯 미리보기 페이지의 컨테이너 이미지를 짓고 올리며 단독 배포 안내도 낸다. | pilot-portal | done |
| 9 | [admin-login](admin-login/plan.md) | 관리 화면에 운영자 계정 로그인과 대화 화면을 더하고, 관리 화면을 같은 서버의 다른 포트로 인터넷에 연다. | release-image, postgres-foundation | done |
| 9 | [answer-streaming](answer-streaming/plan.md) | 위젯과 관리 화면의 '대화'에서 답이 모델이 쓰는 대로 나타나고, 사람이 답을 도중에 멈출 수 있다. | 없음 | in-progress |
| 9 | [connection-check](connection-check/plan.md) | 관리 화면의 플러그인 화면에서 켜 둔 MCP 서버와 모델에 붙는지 보여 주고, 배포 안내에 문제 해결 절을 둔다. | release-image, mcp-http | done |
| 9 | [deploy-package](deploy-package/plan.md) | agent-os와 문서 검색 서버를 Docker Compose로 한 번에 띄우는 통합 배포를 준다. | local-model, portal-login, portal-admin, base-agent, release-image, ops-backup-upgrade, connection-check, mcp-http, rag-engine:release-image, rag-engine:admin, rag-engine:backup-upgrade, rag-engine:diag-bundle, rag-engine:api-port-and-reader-token | in-progress |
| 9 | [ops-backup-upgrade](ops-backup-upgrade/plan.md) | agent-os 데이터를 백업하고 새 서버에 복원하며, 판을 올린 뒤에도 옛 트레이스를 읽게 한다. | release-image, postgres-foundation, widget-admin-server | done |
| 9 | [pilot-release](pilot-release/plan.md) | 기준선의 기능이 모두 끝나면 로컬 모델 둘의 평가 보고서를 내고 사용자의 승인을 받아 제품 0.1 판을 내며, 지원 범위 문서와 라이선스 파일을 함께 싣는다. | answer-eval, deploy-package, answer-markdown, admin-login, step-up-login, portal-admin, widget-admin-server, widget-runtime-values, portal-login-admin, answer-streaming, rag-engine:qdrant-search | in-progress |
| 9 | [portal-admin](portal-admin/plan.md) | 운영자가 위젯 관리 화면에 Agent OS의 운영자 계정으로 들어와 사이트마다의 위젯 설정과 위젯 테스트 페이지 설정을 등록해, 파일을 열지 않고 위젯이 보일 것을 바꾼다. | widget-admin-server, admin-login, widget-login-state | done |
| 9 | [portal-login](portal-login/plan.md) | 위젯 테스트 페이지에 사내 로그인 모드를 더해, 운영자가 로그인 모드 사이트를 회사의 로그인 서버로 로그인해 시험하게 한다. | pilot-portal, widget-login-state, portal-admin, portal-login-admin | done |
| 9 | [portal-login-admin](portal-login-admin/plan.md) | 회사 로그인 서버 항목과 사이트가 쓰는 항목을 위젯 관리 화면에서 고쳐, 설정 파일을 열지 않고 사이트의 로그인을 바꾼다. | portal-admin | done |
| 9 | [postgres-foundation](postgres-foundation/plan.md) | agent-os 배포에 PostgreSQL을 들이고, 서버와 테스트와 CI가 그 데이터베이스에 닿는 길을 세운다. | release-image | done |
| 9 | [step-up-login](step-up-login/plan.md) | 익명으로 질문하다가 로그인한 사람만 쓰는 도구에 닿으면 로그인을 안내하고, 로그인한 뒤 같은 대화에 이어 답한다. | widget-login-state | in-progress |
| 9 | [widget-admin-server](widget-admin-server/plan.md) | 위젯 관리 서버를 세워 사이트마다의 위젯 설정을 위젯 쪽의 PostgreSQL에 들고, 위젯이 사이트의 이름으로 그 설정을 받아 가는 주소를 낸다. | postgres-foundation | done |
| 9 | [widget-login-state](widget-login-state/plan.md) | 위젯이 로그인 상태와 고지와 다크 모드 스위치를 직접 그리고 사이트마다의 위젯 설정을 받아 오며, 주소 하나를 창으로 여는 URL 방식을 더한다. | widget-admin-server | done |
| 9 | [widget-runtime-values](widget-runtime-values/plan.md) | 위젯 이미지를 미리 지어 두고 컨테이너가 뜰 때 사이트 파일의 허용 출처와 요청 글자 수 상한만 받게 해, 뜰 때마다 하던 빌드를 없앤다. | release-image | done |
| 10 | [admin-2fa](admin-2fa/plan.md) | 관리 화면의 로그인에 2단계 인증을 더해, 비밀번호가 새도 그것만으로는 들어오지 못하게 한다. | admin-login, pilot-release | todo |
| 10 | [admin-answer-preview](admin-answer-preview/plan.md) | 관리 화면 실행 상세의 최종 출력 칸에서 원문과 마크다운으로 그린 모양을 오가며 보게 해, 운영자가 최종 사용자에게 보인 모양을 바로 확인한다. | answer-markdown, pilot-release | todo |
| 10 | [admin-approval](admin-approval/plan.md) | 승인 규칙이 승인할 사람을 정해, 관리 화면의 운영자가 다른 사람이 일으킨 일시정지한 실행을 승인하거나 거부한다. | admin-login, pilot-release | todo |
| 10 | [admin-roles](admin-roles/plan.md) | 권한을 골라 역할을 만들고 운영자 계정에 붙여, 보기만 하는 사람이나 승인만 하는 사람을 둔다. | admin-login, pilot-release | todo |
| 10 | [audit-export](audit-export/plan.md) | 운영자가 트레이스를 주체와 기간과 에이전트와 도구별로 조회하고 파일로 내보낸다. | io-guardrail | todo |
| 10 | [author-login-requirement](author-login-requirement/plan.md) | 저자가 에이전트 매니페스트에 로그인한 사람만 쓰는 도구를 적어, 운영자가 따로 적지 않아도 로그인 요구가 걸리게 한다. | step-up-login, pilot-release | todo |
| 10 | [io-guardrail](io-guardrail/plan.md) | 최종 사용자의 입력과 에이전트의 출력에서 주민등록번호 같은 패턴을 규칙으로 막거나 가린다. | value-masking | todo |
| 10 | [kb-selection](kb-selection/plan.md) | 기본 에이전트가 지식베이스 목록을 보고 질문에 맞는 지식베이스를 골라 검색한다. | base-agent, principal-propagation, rag-engine:doc-permission | todo |
| 10 | [mcp-trust](mcp-trust/plan.md) | MCP 서버마다 믿는 정도와 도구 정의 해시를 정해, 믿지 않는 서버의 결과를 바깥 글로 다룬다. | approval-rules, pilot-release, mcp-http | todo |
| 10 | [one-admin](one-admin/plan.md) | 위젯 메뉴와 문서 검색 메뉴를 Agent OS 저장소의 관리 화면 하나로 옮기고, 위젯 관리 화면과 문서 검색 서버의 관리자 페이지를 없앤다. | one-login | todo |
| 10 | [one-login](one-login/plan.md) | 두 제품을 함께 설치한 곳에서 운영자 계정과 로그인을 Agent OS 하나로 모아, Agent OS에 한 번 로그인하면 문서 검색 서버의 관리자 페이지에도 들어가게 한다. | pilot-release | todo |
| 10 | [portal-ldap-login](portal-ldap-login/plan.md) | 위젯 미리보기 페이지가 아이디와 비밀번호를 직접 받아 조직의 계정 디렉터리에 확인하는 로그인 방식을 더한다. | portal-login, pilot-release | todo |
| 10 | [portal-login-recheck](portal-login-recheck/plan.md) | 위젯 미리보기 페이지가 refresh token으로 로그인 상태를 주기적으로 다시 확인해, 정지된 계정이 유지 시간보다 빨리 막히게 한다. | portal-login, pilot-release | todo |
| 10 | [principal-propagation](principal-propagation/plan.md) | 운영자가 켠 MCP 서버에만 실행의 주체를 넘겨, 사용자가 볼 수 있는 문서로만 답하게 한다. | mcp-trust | todo |
| 10 | [public-demo](public-demo/plan.md) | 제품 0.1 판과 문서 검색 서버의 첫 정식 판 0.1.0을 모두 낸 뒤에, 처음에 공개 정부 문서를 넣어 둔 배포 하나를 실제 운영할 배포와 따로 공개 주소에 열어, 누구나 공개 계정으로 로그인해 Agent OS와 문서 검색 서버의 화면을 모두 써 보고 출처가 붙은 답을 받게 한다. | pilot-release, admin-answer-preview, rag-engine:search-eval, rag-engine:release-0-1 | todo |
| 10 | [run-feedback](run-feedback/plan.md) | 최종 사용자가 틀린 답을 신고하고, 운영자가 신고된 실행을 관리 화면에서 볼 수 있게 한다. | pilot-release | todo |
| 10 | [server-login-requirement](server-login-requirement/plan.md) | 도구 서버가 로그인이 필요하다고 응답하면 그것을 로그인 요구로 받아, 익명인 사람에게 로그인 안내를 보인다. | step-up-login, principal-propagation, pilot-release | todo |
| 10 | [shared-postgres](shared-postgres/plan.md) | PostgreSQL 컨테이너 하나를 Agent OS와 위젯 관리 서버와 문서 검색 서버가 함께 쓰고, 그 안에 서비스마다 데이터베이스와 접속 계정을 따로 둔다. | one-admin | todo |
| 10 | [site-limits-admin](site-limits-admin/plan.md) | 사이트 파일의 허용 출처와 요청 글자 수 상한을 화면에서 고쳐, 아무것도 다시 띄우지 않고 바꾼 값이 듣게 한다. | widget-runtime-values, pilot-release | todo |
| 10 | [stale-warning](stale-warning/plan.md) | 검색 결과의 근거 문서가 오래됐다고 표시돼 있으면 답에 경고를 붙여, 낡은 근거로 답했음을 알린다. | pilot-release, rag-engine:doc-freshness | todo |
| 10 | [usage-report](usage-report/plan.md) | 기간별 질문 수와 사용자 수와 오류 신고 비율을 이용 보고로 내보내 운영 상황을 한눈에 알게 한다. | audit-export, run-feedback | todo |
| 10 | [value-masking](value-masking/plan.md) | 런타임이 아는 비밀 값을 트레이스에 쓰기 직전에 모든 글 칸에서 찾아 가려, 기록에 새지 않게 한다. | principal-propagation | todo |
| 10 | [widget-appearance](widget-appearance/plan.md) | 그림 올리기와 자유 색, 레이아웃 같은 새 모양 값을 위젯 설정에 더해, 사이트마다 위젯의 생김새를 더 넓게 고른다. | portal-admin, widget-login-state, pilot-release | todo |
| 11 | [orphan-recovery](orphan-recovery/plan.md) | 서버가 죽거나 멈춰 결말 없이 남은, 담당이 사라진 실행을 실행 담당 기록의 기한 만료로 찾아내 worker가 실패로 닫는다. | retention-worker | todo |
| 11 | [retention-worker](retention-worker/plan.md) | 별도 worker 명령이 승인 만료 닫기와 보존 기간이 지난 기록 지우기를 주기로 돌린다. | token-limit | todo |
| 11 | [run-cost](run-cost/plan.md) | 모델과 도구 호출에 걸린 시간을 남기고, 모델 단가로 실행 비용을 읽을 때 셈한다. | trace-postgres | todo |
| 11 | [token-limit](token-limit/plan.md) | 한 실행이 쓸 수 있는 토큰 합에 제한을 두고, 넘으면 그 실행을 실패로 끝낸다. | run-cost | todo |
| 11 | [trace-postgres](trace-postgres/plan.md) | 트레이스 저장소를 파일에서 PostgreSQL로 바꾸고, 같은 실행에 동시에 쓰는 일을 안전하게 막는다. | usage-report, stale-warning | todo |
| 12 | [claude-code-compat](claude-code-compat/plan.md) | Claude Code용 스킬과 서브에이전트와 MCP 설정을 올리면 우리 플러그인 형식으로 바꿔 설치한다. | declarative-agent | todo |
| 12 | [declarative-agent](declarative-agent/plan.md) | 코드 없이 설정 파일과 프롬프트 문서만으로 에이전트를 만들 수 있게 해, 운영자도 에이전트를 더하게 한다. | orphan-recovery | todo |
| 12 | [otel-export](otel-export/plan.md) | 실행의 트레이스를 OpenTelemetry 표준으로 내보내 Langfuse 같은 도구에서 볼 수 있게 한다. | claude-code-compat | todo |
| 13 | [delegation](delegation/plan.md) | 에이전트가 다른 에이전트에게 일을 위임하고, 위임한 기록이 위임하는 쪽의 트레이스에 남는다. | run-handoff | todo |
| 13 | [replay-evaluation](replay-evaluation/plan.md) | 지난 실행을 바뀐 에이전트나 모델로 다시 돌려 결과를 견주고 사람이 판정을 적는다. | delegation | todo |
| 13 | [run-handoff](run-handoff/plan.md) | 앞 에이전트가 끝나며 다음 에이전트를 지목하면 런타임이 이어서 곧바로 시작한다. | otel-export | todo |
| 14 | [admin-crud](admin-crud/plan.md) | 관리 화면에서 플러그인의 매니페스트와 본문 파일을 직접 만들고 고치고 지우며, 잘못된 내용은 거절한다. | replay-evaluation | todo |
| 14 | [multi-instance](multi-instance/plan.md) | 서버 인스턴스를 여럿 띄워도 동시 실행 상한과 실시간 구독이 하나의 서버처럼 동작하게 한다. | admin-crud | todo |
| 15 | [named-query](named-query/plan.md) | 운영자가 적어 둔 조회문을 모델이 값만 넘겨 불러 데이터베이스의 숫자로 답하게 하는 연결 플러그인, 스킬, 규칙의 본보기, 안내를 낸다. 조회문을 실행하고 묻는 사람이 볼 수 있는 데이터만 돌려주는 서버는 문서 검색 서버의 저장소(rag-engine)가 맡는다. | principal-propagation, user-memory | todo |
| 15 | [plan-tool](plan-tool/plan.md) | 여러 단계를 밟는 커스텀 에이전트가 계획표를 적고, 그 계획표가 질문한 사람의 화면에도 보인다. | text-to-sql | todo |
| 15 | [system-lookup](system-lookup/plan.md) | 사내 시스템을 조회하는 본보기 서버를 커스텀 에이전트에 붙이는 연결 플러그인, 규칙의 본보기, 붙이는 방법의 안내를 낸다. 그 본보기 서버와, 그것을 본떠 조직의 시스템에 맞는 서버를 만드는 안내는 문서 검색 서버의 저장소(rag-engine)가 맡는다. | principal-propagation, user-memory | todo |
| 15 | [text-to-sql](text-to-sql/plan.md) | 모델이 스스로 쓴 조회문으로 데이터베이스에 물어 답하게 하는 스킬, 규칙의 본보기, 안내, 평가를 낸다. 조회문을 실행하고 묻는 사람이 볼 수 있는 데이터만 돌려주는 서버는 문서 검색 서버의 저장소(rag-engine)가 맡는다. | named-query, system-lookup | todo |
| 15 | [user-memory](user-memory/plan.md) | 로그인한 최종 사용자마다 대화를 넘어 남는 기억을 커스텀 에이전트가 골라 붙이는 부품으로 낸다. | mcp-trust, principal-propagation | todo |

## 프론티어

done 이 아니고, Blocked by 가 비었거나 이 저장소의 막는 기능이 모두 done 인 기능이다. `answer-streaming`, `step-up-login`

## 다른 저장소를 기다리는 기능

Blocked by 에 `rag-engine:<slug>` 가 들고 이 저장소의 막는 기능은 모두 done 인 기능이다. 그 기능이 끝났는지는 문서 검색 서버 저장소를 보고 확인한다(ADR 0048). `answer-eval`, `deploy-package`
