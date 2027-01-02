# Agent OS

플러그인 기반 에이전트 런타임. an agent OS.

미리 허락을 받지 않고는 쓸 수 없다. 막지 않는 것 둘과 함께 [LICENSE](LICENSE)에 적었다.

규칙은 [docs/constitution/](docs/constitution/README.md), 용어는 [CONTEXT.md](CONTEXT.md), 결정은 [docs/adr/](docs/adr/), 진행 기록은 [docs/journal/](docs/journal/), 전체 계획은 [.scratch/plan.md](.scratch/plan.md)(기능 계획에서 도구가 만든 생성 파일).

```bash
uv sync
pnpm -C web install
pnpm -C web exec playwright install --only-shell chromium
uv run pre-commit install
docker compose -f compose.test.yaml up -d --wait
uv run pytest -q
pnpm -C web verify
```

`pre-commit install`은 주 체크아웃에서 한 번만 친다. git 훅은 워크트리와 공유된다. `uv sync`와 `pnpm -C web install --frozen-lockfile`은 워크트리마다 친다. claude.ai 클라우드 세션에서는 SessionStart 훅(`tools/hook_session_web_deps.py`)이 시작·이어 하기·`/clear`·fork 때마다 `uv run pre-commit install`(빈 `.venv`를 맞추는 `uv sync`가 따라온다)과 pnpm 설치를 대신한다. 같은 훅이 Node 24를 `PATH` 앞에 두고, Docker 데몬을 띄우고, web 시험의 브라우저 판을 맞춘다. 클론에 `origin/HEAD`가 없으면 `dev`를 가리키게 세운다. chromium은 `pnpm -C web verify`의 스토리 테스트가 쓰고, 체크아웃마다가 아니라 기계마다 처음과 Playwright 판이 바뀔 때 한 번 친다(Playwright의 브라우저 캐시, Windows는 `%LOCALAPPDATA%\ms-playwright`). 사진 비교(`web/packages/ui`를 건드렸을 때 `pnpm -C web visual`, `pnpm -C web visual:widget`, `pnpm -C web visual:admin`, `pnpm -C web visual:widget-admin`, `web/apps/widget`·`web/apps/admin`·`web/apps/widget-admin-ui`를 건드렸을 때 그 앱의 것)는 Docker가 있어야 하고, 처음 치면 판을 고정한 Playwright 이미지(받는 양 약 956MB)를 받는다. `docker compose -f compose.test.yaml up -d --wait`는 데이터베이스 시험이 붙는 테스트 컨테이너(`127.0.0.1:25432`의 PostgreSQL, 데이터는 메모리에만 있다)를 띄운다. 모든 워크트리와 세션이 이 하나를 함께 쓰고, 커밋 때 도는 러너(`tools/run_checks.py`)는 컨테이너가 답하지 않으면 스스로 띄우되 내리지 않는다. 손으로 치는 `uv run pytest -q`는 띄우지 않으므로 컨테이너가 없으면 데이터베이스 시험이 띄우는 명령과 함께 실패한다(ADR 0066). `uv run pytest -q`는 PATH의 PowerShell 7(`pwsh`)로 `tools/open_session.ps1`의 함수를 부르므로 기계마다 pwsh가 있어야 하고, 없으면 그 시험이 실패한다(ADR 0030). 같은 pytest가 `.env` 읽기 훅을 실제 rg와 맞대므로 PATH에 `rg`나 Claude Code(`claude`)가 있어야 한다(ADR 0038).

## 구조

```
src/agent_os/
  main.py          진입점. run·resume → channel, serve → server, worker → worker, migrate → adapters/postgres. 어댑터를 조립해 넘긴다
  server.py        HTTP 표면의 조립 층. create_app() 하나. 전역 app을 두지 않는다
  sdk/             플러그인이 import하는 유일한 표면. 이벤트, 매니페스트, BaseAgent
  core/            런타임, 로더, 루프, 재생, 포트 선언
  channel/cli/     실행을 일으키는 면. run·resume·migrate 와 명령들의 인자
  channel/http/    실행을 일으키는 면. router(운영자 채널 /runs 의 시작·결정·이어 가기·구독·멈추기와 두
                   접두사의 조립), end_user(최종 사용자 면 /end-user 의 시작·결정·구독·이어 가기·멈추기),
                   items(최종 사용자 항목과 투영), bodies(두 면의 요청 본문), resubscribe(두 구독의
                   Last-Event-ID 규칙), stopping(두 면의 멈추기 판정),
                   runs(실행을 앱의 수명에 묶는 것과 실행 중 목록, 연결마다의 백로그),
                   limits(최종 사용자 경로의 상한. 기본값 일곱과 셈)
  admin/           구성을 바꾸고 관찰하는 면. http(라우터와 관리의 응답 모델), traces(목록과 상세의 모양),
                   evaluation_sets(평가 세트의 경로), evaluations(평가를 시작하고 읽고 지우는 경로)
  evaluation/      에이전트 평가의 규칙과 포트(ADR 0069). content(세트의 내용과 그 규칙),
                   set_file(파일 검사), set_admin(만들기·저장·지우기의 판정), run_admin(평가를
                   시작하고 읽고 지우는 판정), retrieval(검색 적중), slots(남은 자리), measures(호출 수와
                   토큰), store(저장소 포트), ports(실행의 트레이스와 worker 잠금 포트)
  worker/          줄에 선 평가를 하나씩 돌리는 앱(`agent-os worker`). runner
  http/            채널과 관리가 같이 쓰는 HTTP 배관. errors(봉투와 면별 상태 코드 표), routes(에러 문서와 verbatim),
                   auth(fail-closed 인증. 운영자 로그인 쿠키와 사이트가 서명한 토큰), sites(사이트 목록과 서명 토큰 검증),
                   cors(최종 사용자 접두사에만 거는 CORS), paths(접두사 비교)
  adapters/        포트 구현
plugins/
  agents/  mcp/  skills/  models/    각각 <name>/plugin.toml. 스킬에는 SKILL.md도 있다
  disabled.toml    선택. 운영자가 끈 플러그인의 이름(ADR 0017). 없으면 전부 켜짐. 관리 API의 PUT이 쓰고
                   손으로 고쳐도 같다. skill은 에이전트가 고르면 런타임이 실행을 준비할 때 켜짐을 본다
  rules.toml       선택. 운영자의 규칙 파일(ADR 0044). 도구 호출마다 막고(deny), 로그인하지 않은 최종 사용자는 못 부르게 하고(require_login), 묻고(ask), 그냥 부른다(allow).
                   없으면 연결에 있는 도구의 모든 호출이 묻는다. 손으로 고치고 다음 실행과 다음 재개부터 듣는다
  README.md        커스텀 에이전트를 만드는 안내(기본 에이전트 assistant를 복사하는 순서, 두 끝, 열기, 문서 검색 서버에
                   붙이는 설정). 종류 폴더 밖이라 플러그인으로 읽히지 않는다
widget-admin/      둘째 설치 묶음(uv 작업공간의 멤버, 패키지 widget_admin). 위젯 관리 서버이고 agent_os와 서로 import하지 않는다(ADR 0064).
                   src/widget_admin/ 에 main(명령 serve·migrate·backup과 루프백 규칙), backups(백업 하나의 규칙과 백업 폴더)·backup_command(백업 명령의 종료 코드와 찍는 글)·exit_codes(종료 코드 상수), lifespan(뜨기 전 데이터베이스 점검), server(앱 조립과 GET /widget-settings/<사이트 이름>),
                   database(연결 묶음과 뜰 때의 확인과 표 올리기와 설정 읽기), settings(응답 모델), errors·paths(Agent OS 의 같은 이름 배관의 사본), migrations/ 가 서고, 계약은 openapi.json
tests/             src를 미러링. widget_admin/ 은 위젯 관리 서버의 시험(진짜 테스트 데이터베이스, 접두 widget_admin). fixtures/site_file/ 은 서버와 위젯의 시험이 함께 읽는 사이트 파일 픽스처, fixtures/container_network/ 는 여섯 프로세스의 시험이 함께 읽는 루프백 예외의 사례 표
web/               pnpm 워크스페이스(Node 24, TypeScript 5.9). 파이썬과 루트를 나눈다. 앱은 apps/*, 공유 패키지는 packages/*
  eslint.config.mjs  원칙 III의 TS 판정자와 층 경계. 변이 테스트는 eslint.config.test.ts
  tsconfig.base.json 기준 tsconfig. 다른 tsconfig는 이것을 extends 한다
  tools/           web의 검사. check-tsconfig(strict 계열을 끈 tsconfig를 잡는다), generate-api-client(생성 클라이언트 둘의
                   타입을 계약 파일 둘, 루트 openapi.json과 widget-admin/openapi.json에서 만들고 --check 로 최신성을 본다), visual(사진 비교를 판을 고정한 Playwright
                   이미지의 Docker 컨테이너에서 돌린다), sync-design-system(디자인 시스템 아티팩트의 확인·들이기·
                   올리기 명령과 올릴 산출을 짓는 assemble. artifact-source/ 는 아티팩트에 바이트 그대로 오르는 README
                   원본과 기초 카드 원본, previous-output.json 은 지난 산출 목록. 절차는 `/sync-design-system` 스킬)
  packages/api-client/  생성 클라이언트. src/generated(생성물, 커밋하고 손으로 고치지 않는다), 관리·채널·위젯 클라이언트 셋,
                   운영자·최종 사용자 스트림을 프레임으로 읽는 것(ADR 0021·0024)
  packages/widget-admin-client/  위젯 관리 서버의 생성 클라이언트(@agent-os/widget-admin-client). src/generated(생성물,
                   widget-admin/openapi.json 에서 만든다), 토큰 없는 공개 경로를 자격 증명과 머리 없이 부르는 팩토리(ADR 0064)
  packages/widget-ui/  위젯 화면 부품(@agent-os/widget-ui). 위젯 앱과 위젯 관리 화면의 미리보기가 나눠 쓰는 화면 부품, 값 모양과
                   글을 만드는 모듈(src/lib/), 스토리와 그 부품 시험을 층(src/components/molecules~pages)별로 든다. src/index.ts 가
                   내보내는 것과 src/styles/source.css(앱의 CSS 가 import 해 Tailwind 가 소스를 훑게 한다)가 공개 면이다. 소스를 그대로
                   내보내고(빌드 없음) 생성 클라이언트·swr 는 타입으로만 들이며 apps/ 를 import 하지 않는다. 사진 비교 정답은 위젯 앱
                   폴더에 남는다
  packages/portal-policy/  위젯 테스트 페이지의 방침 값(@agent-os/portal-policy). 익명 식별자 쿠키가 남는 날 수와 새 사이트의 고지 처음
                   값(짧은 줄과 전문)을 내서, 위젯 테스트 페이지(쿠키를 심는 쪽)와 위젯 관리 화면(사이트 등록의 처음 값)이 같은 값을 읽는다. 소스를
                   그대로 내보내고(빌드 없음) 의존성이 없다
  packages/site-file/  사이트 파일 읽기(@agent-os/site-file). 서버와 같은 규칙으로 사이트 파일(ADR 0023)을 읽어 사이트마다
                   발급자·audience·열 에이전트·허용 출처·공개 키·요청 글자 수 상한을 든 모델과 위젯이 뜰 때 받을 값(허용 출처와 상한)을 낸다.
                   node 가 빌드 없이 읽는 꼴이라 상대 import 에 확장자를 붙인다. smol-toml 을 제 의존성으로 든다
  packages/e2e-stack/  e2e 준비(@agent-os/e2e-stack, 앱의 devDependency). 같은 출처 중계, 픽스처 플러그인(저장소 플러그인 복사
                   포함), 실제 serve 띄우기와 빈 포트·기다리기·끄기 도우미(Stack), 사이트 키와 토큰 서명, 준비가 시험에 넘긴
                   트레이스 폴더에서 실행의 주체를 읽는 것. 환경 변수 이름은 앱이 준다. 상대 import 에 확장자를 붙인다
  packages/e2e-standalone/  단독 배포 e2e(@agent-os/e2e-standalone). 묶음(deploy/standalone)을 실제 이미지 여섯과 프록시와 PostgreSQL 둘로 띄워
                   실제 브라우저와 HTTP 로 지난다. 이미지는 지은 것이나 환경 변수가 가리키는 것을 쓰고, 프로젝트 이름을
                   시험마다 따로 줘 끝나면 볼륨까지 지운다. 선택 모드로 실제 모델과 IPv6 없는 컨테이너가 있다
  packages/e2e-reference/  통합 배포 e2e(@agent-os/e2e-reference). 통합 배포의 묶음을 지어 풀고 묶음의 manage.sh 로 띄운 뒤,
                   브라우저로 위젯 테스트 페이지에서 출처가 붙은 답을 받고, 이어 백업, 진단, 토큰 거부와 바꾸기, 끄기를
                   본다. 문서 검색 서버는 고정한 판의 진짜 이미지이고 모델은 가짜다. 이미지 짓기·계정 만들기·로그인은 e2e-standalone 의 코드를 함께 쓴다
  packages/react-18/  React·ReactDOM 18.3.1 만 든 시험 전용 패키지(@agent-os/react-18, 판 고정). 디자인 시스템 카드 시험이
                   페이지가 싣는 판으로도 카드를 그리려고 쓴다. 코드는 그 판의 폴더 경로와 판 번호뿐이다(ADR 0025 이력 2026-11-14)
  packages/ui/     디자인 시스템(@agent-os/ui). src/styles/(디자인 토큰 CSS theme.css, 글꼴 CSS fonts.css, shadow 보정,
                   판정 스토리), src/themes.ts(`./themes`), node/(`./fonts`. 글꼴 파일을 고르고 복사하는 node 쪽
                   도우미와 FontFaceSource 타입), src/components/atoms/·molecules/(컴포넌트와 스토리, <Name>.md),
                   src/markdown/(마크다운 부품의 변환과 주소 판정. 화면을 그리지 않고 패키지 밖으로 내보내지 않는다),
                   src/testing/(판정 함수와 부품 시험의 격리 setup.ts, 부품 시험은 vitest 의 ui-pages 프로젝트가 jsdom 에서 돈다),
                   src/storybook/(앱도 나눠 쓰는 미리보기), .storybook/(Storybook 설정), visual/(사진 비교와 정답
                   사진 snapshots/, 앱도 나눠 쓰는 정적 빌드 열기 index.ts). 스토리 테스트는 뿌리 vitest.config.ts 의
                   storybook 프로젝트가 실제 chromium 에서 돈다(ADR 0026)
  apps/admin/      관리 화면(Next). app/(라우팅과 레이아웃), components/(아토믹 층, pages/가 화면), api/·hooks/queries/
                   (요청 함수와 SWR 훅), stores/(테마), api/session/(로그인 상태와 갱신 규칙), public/(첫 그림 전에 테마를 다는 스크립트),
                   styles/(관리 화면 CSS), next.config.ts(/api 중계),
                   tools/start.ts(루프백에만 띄우는 시작 래퍼. 이미지 안의 예외는 아래), testing/(페이지 테스트의 가짜 네트워크와 격리),
                   .storybook/·visual/(관리 화면의 Storybook 과 사진 비교. 스토리 테스트는 창 폭 둘의
                   admin-storybook-wide·admin-storybook-narrow 프로젝트), e2e/(실제 serve 를 지나는 Playwright)
  apps/widget/     위젯(Next, basePath /widget). 사이트가 iframe 으로 열거나 창으로 여는(URL 방식) 페이지와 사이트 페이지
                   안에 서는 커스텀 요소의 번들(/widget/element.js). app/(라우팅과 레이아웃), components/(아토믹 층, pages/가 화면),
                   lib/(사이트가 준 질의를 읽는 embed, 두 방식이 나눠 쓰는 connection), element/(페이지 안 방식의
                   `<agent-os-widget>` 과 번들 입구), styles/(위젯 CSS),
                   tools/start.ts(루프백에만 띄우고(이미지 안의 예외는 아래) dev·start 에서 값 파일을 쓰고 start 에서 응답 머리 목록의 사본을 쓰고 build 에서 그 원본을 남기고 dev·build 에서 글꼴을 public/fonts/ 에 복사하고 번들을 짓는 시작 래퍼),
                   tools/runtime.ts(값 파일 public/runtime.json 을 쓴다),
                   tools/manifest.ts(응답 머리 목록 .next/routes-manifest.json 의 원본을 남기고, 뜰 때 frame-ancestors 'none' 자리를 허용 출처로 바꾼 사본을 쓴다),
                   tools/element.ts(번들을 Vite 라이브러리 빌드로 public/element.js 에 내는 설정. 번들은 사이트 파일의 값을 싣지 않는다),
                   lib/runtime.ts(위젯이 뜰 때 /widget/runtime.json 을 받는 자리. 전역 fetch 의 예외 한 파일),
                   뜰 때 받는 값(packages/site-file 의 widgetValues. AGENT_OS_SITE_FILE 의 사이트 파일에서 합친 허용 출처와
                   가장 작은 요청 글자 수 상한을 끌어낸다. 허용 출처와 상한은 값 파일로 나가고, 허용 출처는 응답 머리 목록의 사본으로도 나간다.
                   빌드는 사이트 파일을 읽지 않고 frame-ancestors 를 'none' 으로 짓는다. 개발 서버에서만 next.config.ts 가 허용 출처를 frame-ancestors 에 싣는다),
                   .storybook/·visual/(위젯의 Storybook 과 사진 비교. 스토리 테스트는 widget-storybook 프로젝트),
                   e2e/·playwright.config.ts(실제 serve·Next 앞의 같은 출처 중계 뒤에서 세 방식(iframe, 페이지 안, URL)의 위젯을 미는 e2e.
                   준비의 몸통은 packages/e2e-stack 이고 e2e/stack.ts 에는 위젯 빌드와 사이트 서버를 띄우는 일이 남는다),
                   EMBED.md(사이트 개발자가 읽는 임베드 안내)
  apps/portal/     위젯 테스트 페이지(@agent-os/portal. Next 가 아니라 node:http 서버 하나이고 빌드 없이 node 가 타입만 벗겨 .ts 를
                   바로 돌린다). server/(설정 읽기 config, 쿠키 머리글 읽기
                   cookies, 익명 식별자 쿠키 anonymous-cookie, 사이트 토큰 서명과 익명 주체 이름 token, 사이트 파일과
                   개인 키를 대는 시작 검사 site-check·load, 시작 검사 결과를 요청 처리기가 쓰는 값으로 잇는 context,
                   진단 글 diagnostics, 서버가 쓰는 경로의 한 자리 paths, 위젯 테스트 페이지 HTML을 짓는 page, 시작 때 짓는 정적 파일
                   assets, 위젯 테스트 페이지·정적 파일·고지 확인·토큰·회사 로그인과 로그아웃·health 끝점을 내는 요청 처리기 handler,
                   회사의 로그인 서버를 부르고 로그인 상태를 만드는 oidc·identity·login-server·login-cookies·login-callback, node:http 에 거는
                   serve), browser/(브라우저가 받는 페이지 스크립트 portal.ts, 로그인 창의 시작 스크립트 login-start.ts, 새 창을
                   닫는 스크립트 close-window.ts, 페이지 CSS portal.css),
                   e2e/·playwright.config.ts(실제 serve·위젯·위젯 테스트 페이지를 한 출처로 모으는 중계 뒤에서 도는 e2e),
                   tools/start.ts(설정과 사이트 파일을 대 본 뒤, 정적 파일을 짓고서야 뜨는 시작 명령),
                   tools/make-key.ts(RSA 키 쌍과 사이트 파일에 붙일 공개 키 조각을 내는 명령), tools/args.ts(두 명령이
                   함께 쓰는 인자 도우미), testing/(시험이 임시 폴더에 짓는 설정·사이트 파일·키와 가짜 로그인 서버 fake-idp)
  apps/widget-admin-ui/ 위젯 관리 화면(@agent-os/widget-admin-ui. Next 앱). next.config.ts(`/operator/` 아래만 위젯 관리 서버로 넘기는 rewrites.
                   `/operator/` 밖의 길은 서버에 닿지 않고 404), tools/start.ts(시작 래퍼. 위젯 관리 서버의 주소 WIDGET_ADMIN_UI_SERVER_URL 이
                   없으면 뜨지 않고, 관리 화면 주소와 위젯 테스트 페이지 주소는 없으면 현재 화면과 같은 이름으로 짓는다. 빌드는 자리표시
                   주소로 굳히고 `start` 때 그 굳은 표를 상류만 바꾼 사본으로 바꾼다), lib/start-values.ts·links.ts(시작 값 읽기와 링크 짓기),
                   components/pages/(WidgetAdminScreen 은 요청마다 시작 값을 읽고, HomePage 는 첫 화면의 계정 이름 한 줄이나
                   로그인하지 않았다는 한 줄), api/operator·hooks/(운영자 계정 조회, 시작 값과 링크). 사이트의 화면과 로그인 서버의
                   목록·등록·항목 화면(`/login-servers`, `/new-login-server`, `/login-servers/<이름>`)이 있고, 사이트마다 등록해 둔
                   로그인 서버 하나를 고른다. e2e/·playwright.config.ts(실제 serve·위젯 관리 서버·이 앱을 띄운다. 중계와 저장을
                   보고, 사이트 등록에서 위젯 테스트 페이지까지, 로그인 서버 등록에서 사이트 고르기까지를 끝까지 간다. 준비의
                   몸통은 packages/e2e-stack)
docs/
  constitution/    헌법 (principles, tech, operations)
  adr/  agents/  journal/
.scratch/          로컬 이슈 트래커. 생성 파일 plan.md(손 파일 plan-head.md)와 기능별 plan·spec·티켓
.claude/
  agents/          프로젝트 서브에이전트. coderabbit-review(트리아지만), bug-perf-review(CLI가 못 돌 때 버그·성능), spec-reviewer(명세 검토). 모두 수정 없음
  rules/           디렉터리별 규칙. 해당 파일을 Read 도구로 열 때만 로드
  skills/          엔지니어링 스킬
  settings.json    훅 등록, 권한(`.env` 읽기 거부), 플러그인, 스킬 덮어쓰기
deploy/            배포에 드는 파일(제품 변경의 경로). images/serve.Dockerfile 이 serve 이미지를, images/widget-admin.Dockerfile 이 위젯 관리 서버 이미지를, images/widget-admin-ui.Dockerfile 이 위젯 관리 화면 이미지를 짓는다(serve와 위젯 관리 서버 이미지는 빌드 인자 APP_VERSION 필수, 컨텍스트는 저장소 루트이고 들일 파일은 각 Dockerfile 옆의 .dockerignore 가 고른다. 위젯 관리 화면 이미지는 컨텍스트가 web/ 이고 인자가 IMAGE_VERSION·IMAGE_REVISION·IMAGE_SOURCE 이다). images/docker-bake.hcl 은 판 내기 워크플로가 이미지 여섯을 한 번에 짓는 목록이다. release.toml 은 판 설정 파일(`candidate_for` 한 칸)이다. standalone/ 은 단독 배포의 compose 묶음(이미지 여섯과 nginx 프록시와 PostgreSQL 둘, 한 번씩 도는 migrate 둘, 사이트·포털 설정, 환경 변수 견본)이다. reference/ 는 통합 배포(Agent OS와 문서 검색 서버를 함께 올리는 묶음)의 자리다. manage.sh 는 두 묶음을 함께 다루는 관리 명령(지금은 처음 채우기 돕기 setup, 켜기 up, 끄기 down, 상태 보기 status, 인터넷이 막힌 서버로 이미지와 임베딩 모델을 옮기는 offline save·load, help), join/ 은 두 구성 파일 위에 얹어 잇는 compose 파일 둘, rag-engine.lock 은 그 묶음이 담는 문서 검색 서버의 고정한 판이다
tools/             배포되지 않는 저장소 유틸. 훅(hook_*)과 그 실행 래퍼(launch_hook), 검사(check_*), 검사 러너(run_checks), 훅 러너(run_hooks + hook_payloads.toml), 변이 도구, 체크아웃 정리(tidy_checkouts), OpenAPI 내보내기, 전체 계획 생성(plan_table), Actions 요약, 커밋 직전 형제 번호 대조(sibling_overlap), 주석·독스트링 감기(rewrap_comments), PR 검사의 대기(wait_ci)
kickoff/           다른 프로젝트용 킥오프 런북(KICKOFF.md)의 진행 규율(runner.md, /kickoff가 읽는다), 템플릿, 부록. 이 프로젝트의 문서가 아니다
.coderabbit.yaml   CodeRabbit 설정. PR 봇과 로컬 CLI가 같이 읽는다
openapi.json       관리 API와 HTTP 채널(운영자와 최종 사용자)의 계약. 손으로 고치지 않고 tools/export_openapi.py로 뽑는다
```

아직 없는 것은 [.scratch/plan.md](.scratch/plan.md)의 목표 배치에 있다. 그 글의 원천은 손 파일 `.scratch/plan-head.md`다.

## 관리 화면

관리 화면(`web/apps/admin`)은 루프백에만 서고(컨테이너 이미지 안의 예외는 아래), 같은 출처의 `/api/*`를 파이썬 `serve`로 넘기는 중계다(ADR 0019).

```bash
# 기본 모델을 반드시 골라야 선다. 운영자 경로는 로그인한 계정으로만 열리므로 첫 계정은 서버에서 `uv run agent-os operator system-admin <계정 이름>`으로 만든다.
# --model 은 기본 모델의 이름이다. 에이전트가 모델을 고르지 않았을 때 쓰는 plugins/models/<이름>/plugin.toml 을 가리키고, 그 파일을 실행마다 읽는다(ADR 0040). 환경변수 AGENT_OS_MODEL 로도 넘기는데, --model 이 있으면 그 값이 우선하므로 환경변수로 고르려면 아래 명령에서 --model 을 뺀다. 코드에 기본값은 없다. 이름이 없거나, 플러그인 이름 형식이 아니거나, 그 모델 파일이 없거나 읽히지 않으면 시작할 때 다른 구성 문제와 함께 알리고 서지 않는다. 같은 확인을 CLI의 run·resume도 실행 전에 한다. 모델을 꺼 둔 것은 시작을 막지 않는다.
# --site-file 은 선택이다(최종 사용자 경로, ADR 0023)
# 데이터베이스 주소(AGENT_OS_DATABASE_URL)도 환경에 있어야 한다. serve 는 표의 판이 맞는 데이터베이스에 닿아야 뜨고, 아니면 이유를 알리고 서지 않는다(ADR 0066).
# 개발 PC에서는 테스트 컨테이너의 기본 데이터베이스를 쓴다. 컨테이너를 다시 띄우면 데이터가 사라지므로 migrate 를 다시 친다.
docker compose -f compose.test.yaml up -d --wait
export AGENT_OS_DATABASE_URL=postgresql://agent_os:agent_os@127.0.0.1:25432/agent_os
uv run agent-os migrate
uv run agent-os serve --model claude-opus-5 --backups backups
pnpm -C web/apps/admin build
pnpm -C web/apps/admin start       # http://127.0.0.1:3000
```

- **계정으로 로그인한다.** 로그인하지 않고 어느 주소를 열든 로그인 화면(`/login`)으로 가고, 이름과 비밀번호를 넣으면 보던 화면으로 돌아온다. 계정이 하나도 없는 서버의 로그인 화면은 입력 칸 대신 첫 계정을 만드는 명령을 보인다: `uv run agent-os operator system-admin <계정 이름>`(비밀번호는 명령이 묻는다). 로그인은 쿠키 둘로 남고(HttpOnly에 Secure) 브라우저의 스크립트가 읽지 못한다. 그래서 `localhost`·`127.0.0.1`·`[::1]`이 아닌 `http:` 주소에서는 브라우저가 쿠키를 저장하지 않아(프로브가 잰 주소는 `probe.test` 하나다) 로그인할 수 없다고 보고, 로그인 화면이 https 주소로 열라고 알린다. 기본 5분짜리 짧은 로그인이 끝나도 화면이 스스로 갱신해 운영자는 알아채지 못하고, 갱신까지 끝나면 로그인 화면으로 돌아간다(ADR 0062). 로그아웃은 탐색 아래의 계정 자리를 눌러 연 메뉴에 있다. 같은 메뉴의 "내 비밀번호 바꾸기"(`/password`)는 누구나 쓴다. 시스템 관리자에게만 탐색에 "계정"(`/accounts`)이 보이고, 거기서 계정을 만들고 비밀번호 링크를 받아 새 운영자에게 직접 전한다. 링크를 연 사람은 로그인 없이 `/set-password#<토큰>`에서 비밀번호를 정하고, 토큰은 읽자마자 주소창에서 지워진다.
- **결정 자리는 권한을 따른다.** 로그인한 계정에게 결정 권한이 있으면 대화 화면에서 승인을 기다리는 실행에 결정 자리(사유를 적는 "거부"와 "승인")가 선다. 최종 사용자의 대화에는 서지 않는다. 입력 칸으로 받는 토큰은 이 화면에 없다. 이전 판이 탭에 남긴 토큰 저장 키는 화면이 뜰 때 지운다. 공유 토큰은 없다. 관리 API와 운영자 채널(`/runs`)은 로그인 쿠키로만 열린다.
- **`serve`와 상류를 맞춘다.** 관리 화면이 넘기는 곳(상류)은 `AGENT_OS_UPSTREAM`이고, 기본은 `serve`의 기본 주소 `http://127.0.0.1:8000`이다. `serve`를 다른 포트로 띄우면 같은 주소를 `AGENT_OS_UPSTREAM`에 두고 빌드한다.
- **상류 포트를 바꾸면 다시 빌드한다.** 상류는 빌드 산출물에 박힌다. `start` 때 준 값은 판정만 하고 넘기는 곳을 바꾸지 않는다. `dev`(`pnpm -C web/apps/admin dev`)는 설정에서 바로 읽는다.
- **루프백에만 선다.** 관리 화면은 `127.0.0.1`(기본)이나 `::1`에만 서고, 받는 인자는 `--hostname`과 `--port` 둘이다. 상류는 `127.0.0.1`만 받는다(이미지 안의 예외는 아래). Next가 IPv6 주소로 넘기지 못한다(ADR 0011의 2026-09-30 이력). 원격에서 보려면 SSH 포트 포워딩을 쓴다: `ssh -L 3000:127.0.0.1:3000 <서버>`.
- **컨테이너 이미지 안에서만 예외가 있다.** 이미지를 지을 때 root 소유로 굽는 표지 파일 `/etc/agent-os/image`와 compose가 주는 환경 변수 `AGENT_OS_CONTAINER_NETWORK=1`이 둘 다 있을 때만, `serve`와 `widget-admin serve`(`--host`)와 관리 화면·위젯·위젯 관리 화면(`--hostname`)과 위젯 테스트 페이지(`portal.host`)가 `0.0.0.0` 하나를 더 받고, 관리 화면의 상류는 `serve` 하나를, 위젯 관리 화면의 상류는 위젯 관리 서버(`widget-admin`) 하나를 더 받는다. 표지 파일 없이 환경 변수만 있으면(개발 PC에서 내보냈을 때) 켜지지 않고, 환경 변수 없이 표지 파일만 있어도(이미지를 `docker run`으로 띄웠을 때) 켜지지 않으며, `1`이 아닌 값은 구성 오류다(ADR 0056 결정 "루프백 규칙의 예외"). 여섯 프로세스의 판정은 `tests/fixtures/container_network/cases.json`의 사례 표 하나가 잠근다.
- **컨테이너의 첫 프로세스로 띄우면 init을 둔다.** `serve`를 컨테이너의 첫 프로세스로 띄우려면 `docker run --init`처럼 고아 프로세스를 거두는 init을 함께 둔다. 상류는 PID 1인 클라이언트가 고아를 거두지 않으면 그룹이 사라지기를 기다리는 시간이 상한(2초)을 다 채운다고 적었다(ADR 0034, mcp 2.3.0 `terminate_posix_process_tree`의 독스트링). 그룹은 모든 구성원이 죽어 거두어져야 사라진다. 윈도우가 아닌 OS에서 `serve`의 직접 자식은 MCP 서버마다 선 런처이고 서버는 그 아래에 있다(`.claude/rules/adapters.md`의 런처 항목). 그래서 상류나 런처가 서버의 그룹을 끄면 런처 말고는 모두 고아가 되어 PID 1에 맡겨진다. asyncio의 기본 자식 감시자는 제가 띄운 자식(런처)의 번호만 `waitpid`하므로 맡겨진 고아는 거두지 않고, init이 없으면 그것들이 좀비로 남는다. 입력이 닫혀도 2초 안에 끝나지 않아 상류가 그룹째 끄는 서버는 상류가 그 기다림의 상한을 다 채우고, 입력이 닫혀 스스로 끝나며 자식을 남긴 서버는 런처가 끈 그 자식이 좀비로 남는다(Python 3.12 `asyncio/unix_events.py`와 상류 코드를 읽은 어림. init 없이는 재지 않았다).

## 위젯 관리 서버

위젯 관리 서버(`widget-admin/`)는 위젯 설정을 자기 PostgreSQL에 두고 위젯이 토큰 없이 읽게 한다(ADR 0064). 운영자는 위젯 관리 화면에서 회사의 로그인 서버(OIDC)를 이름 붙여 등록해 두고 사이트마다 하나를 고른다. 로그인 서버의 비밀 값(Client Secret)은 위젯 테스트 페이지 서버가 암호화한 글로만 저장한다(ADR 0070). 명령은 `serve`, `migrate`, `backup`(`create`와 `list`와 `restore`, ADR 0068)이다. 단독 배포에서는 이미지 `agent-os-widget-admin`과 전용 PostgreSQL이 compose에 함께 오르고, 프록시가 `/widget-settings/` 한 경로만 밖에 낸다. 개발 PC에서는 Agent OS와 같은 테스트 컨테이너에 데이터베이스 하나를 더 만들어 쓴다.

```bash
# 연결 문자열은 환경 변수 WIDGET_ADMIN_DATABASE_URL 로만 받는다. 비밀번호가 들어 있어 명령줄 인자로 받지 않는다.
# 꼴은 postgresql://계정:비밀번호@호스트:포트/데이터베이스 하나뿐이다(드라이버 이름, ? 뒤의 질의, @ 가 둘 이상인 값은 받지 않는다).
docker compose -f compose.test.yaml up -d --wait
# 이미 있으면 "database "widget_admin" already exists" 로 1 로 끝난다. 그대로 두고 다음으로 가도 된다.
docker compose -f compose.test.yaml exec -T postgres createdb -U agent_os widget_admin
export WIDGET_ADMIN_DATABASE_URL=postgresql://agent_os:agent_os@127.0.0.1:25432/widget_admin
# serve 는 운영자의 로그인을 확인할 Agent OS 서버의 주소도 있어야 뜬다(경로 없이 http:// 로 시작하는 주소 하나).
export WIDGET_ADMIN_AGENT_OS_URL=http://127.0.0.1:8000
# 선택 값. 위젯 테스트 페이지 서버의 주소이고, 있으면 사이트가 위젯 테스트 페이지에서 열리는지 묻는다(없으면 위젯 관리 화면이 사이트가 열리는지 확인하지 못했다고 알린다).
# export WIDGET_ADMIN_PORTAL_URL=http://127.0.0.1:8080
uv run widget-admin migrate
uv run widget-admin serve --backups widget-backups          # http://127.0.0.1:8100
```

- **`serve`는 표의 판이 맞아야 뜬다.** 데이터베이스에 닿지 못하면 30초가 지날 때까지 1초 간격으로 다시 시도하고(마지막 시도가 마감 직전에 시작되면 간격 1초와 시도 하나 5초만큼 더 길어질 수 있다), 첫 실패에 알림을 한 줄 찍는다. 표가 이 판보다 뒤처졌으면 이유를 찍고 종료 코드 3으로 끝난다. 그때 `widget-admin migrate`를 먼저 친다. 비밀번호가 틀리면 다시 시도하지 않고 바로 끝난다.
- **`migrate`는 앞으로만 간다.** 이미 마지막 판이면 그렇다고 알리고 끝난다. 표가 이 판보다 앞서 있으면 표를 건드리지 않고 1로 끝난다. 같은 데이터베이스에 `migrate`를 둘이 함께 돌리는 일은 막지 않는다(서버를 여럿 두는 것은 범위 밖이다).
- **연결 문자열은 찍지 않는다.** 읽지 못했을 때의 글도 값을 싣지 않는다.
- **루프백에만 선다.** 기본 주소는 `127.0.0.1:8100`이고 `--host`와 `--port`를 받는다. 컨테이너 이미지 안에서만 켜지는 예외는 위 "컨테이너 이미지 안에서만 예외가 있다."와 같다.
- **떠 있는지 본다.** `curl -i http://127.0.0.1:8100/health`가 200으로 `{"status":"ok"}`를 답하고, 등록되지 않은 이름 `curl -i http://127.0.0.1:8100/widget-settings/no-such-site`는 404 봉투를 답한다.

## 원천 표

사실 하나에 원천 하나. 다른 문서는 이 원천을 가리키기만 하고 요약하지 않는다. 두 곳이 다르면 원천이 맞고 나머지가 버그다.

| 사실 | 원천 | 비고 |
|---|---|---|
| 원칙과 거버넌스 | `docs/constitution/principles.md` | `CLAUDE.md`가 임포트 |
| 스택과 의존성의 결정 | `docs/constitution/tech.md` | 구현은 `pyproject.toml`과 `web/package.json`. 둘이 다르면 구현을 맞추거나 ADR |
| 검증·운영 규약 | `docs/constitution/operations.md` | 검증 명령은 `CLAUDE.md`, 실행은 `.pre-commit-config.yaml`(커밋마다 도는 검사는 그것이 부르는 `tools/run_checks.py`의 `CHECKS`)과 `.github/workflows/ci.yml`. 명령이 바뀌면 넷 다. 워크플로 감사의 설정은 `.github/zizmor.yml` |
| 제품 의도와 성공의 정의 | `docs/PRD.md` | 헌법은 원칙 I의 기한만 |
| 용어 | `CONTEXT.md` | 피할 말 포함 |
| 결정과 이유 | `docs/adr/`, 색인 `docs/adr/README.md` | 헌법과 rules는 번호로 인용만 |
| 모델·추론 레벨의 근거(공식 자료, 이 저장소의 측정, 다시 재는 절차) | `docs/model-selection.md` | 작업과 모델의 짝은 `next-session` 결정표, 결정과 칸을 바꾸는 규칙은 ADR 0029 |
| 판단 기준(리뷰) | `CODING_STANDARDS.md` | 더할지는 retro 스킬 4단계가 판정 |
| 리뷰 파이프라인(누가 언제 무엇을) | `docs/constitution/operations.md` | 봇 설정은 `.coderabbit.yaml`과 `.github/workflows/claude-code-review.yml`. 기준은 CODING_STANDARDS |
| 디렉터리별 규칙 | `.claude/rules/*.md` | 해당 파일을 Read 도구로 열 때만 실림 |
| 지침의 로드 시점 표 | `CLAUDE.md` 교정 루프 절 | ADR 0004는 결정의 기록, 런북 3단계 템플릿은 새 프로젝트용 사본 |
| 현재 구조 | 코드 | 이 README의 트리는 안내 |
| 미래 배치 | `.scratch/plan-head.md` | 손으로 쓴다. `.scratch/plan.md`의 머리에 그대로 붙는다 |
| 기능 순서, 슬라이스, 막는 기능, 상태 | 기능 계획 `.scratch/<slug>/plan.md`와 그 폴더의 티켓 | `.scratch/plan.md`는 `uv run python tools/plan_table.py`가 만든 생성 파일이라 손으로 고치지 않는다. 제품 기능만. 하네스 기능과 harness 티켓의 상태는 티켓의 `Status:` |
| 기능 계획, 명세, 티켓 | `.scratch/<slug>/` | harness 티켓은 `.scratch/harness/issues/`. 규약은 `docs/agents/issue-tracker.md` |
| 디스크 형식(매니페스트, 이벤트) | `src/agent_os/sdk/`와 `tests/sdk/` | `rules/sdk.md`는 결정만 |
| 설치된 스킬과 해시 | `skills-lock.json` | |
| 진행 기록 | `docs/journal/` | 이력이지 원천이 아니다 |
| 환경 함정 | `CLAUDE.md`(명령 전에 볼 것), `operations.md`(나머지) | 런북 `kickoff/pitfalls.md`는 새 프로젝트용 사본 |
| 리뷰 봇 실행의 실제 내용 | Actions 로그. `tools/gh_run_summary.py`가 요약 | 체크의 초록은 원천이 아니다 |
