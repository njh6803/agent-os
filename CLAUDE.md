# Agent OS

플러그인 기반 에이전트 런타임. an agent OS. 원칙 다섯은 아래에서 임포트되고, 나머지는 필요할 때 경로로 읽는다.

@docs/constitution/principles.md

## 레이어

탐색 전에 이것만 알면 된다. 전체 트리는 `README.md`, 아직 없는 미래 배치는 `.scratch/plan.md`.

- `src/agent_os/sdk/`: 플러그인이 import하는 유일한 표면. 이벤트, 매니페스트, BaseAgent, AgentContext
- `src/agent_os/core/`: 런타임, 로더, 루프, 재생, 포트 선언. 바깥을 모른다
- `src/agent_os/channel/`: 실행을 일으키는 면. `cli/`, `http/`
- `src/agent_os/admin/`: 구성을 바꾸고 관찰하는 면
- `src/agent_os/adapters/`: 포트 구현. JSONL 트레이스 싱크 등
- `src/agent_os/evaluation/`: 에이전트 평가의 규칙과 포트. 관리 API와 worker가 쓰고 `core`와 `sdk`만 import한다
- `src/agent_os/worker/`: 줄에 선 평가를 돌리는 앱(`agent-os worker`). `evaluation`과 `core`와 `sdk`만 import하고 `main`이 조립한다
- `src/agent_os/http/`: 채널과 관리가 같이 쓰는 HTTP 배관. 에러 봉투, 상태 코드 표, 인증, 경로 변환기
- `src/agent_os/server.py`: HTTP 표면의 조립 층. `create_app()` 하나이고 전역 `app`이 없다. 계약은 루트 `openapi.json`
- `src/agent_os/main.py`: 조합 층. 의존 방향은 원칙 IV
- `plugins/{agents,mcp,skills,models}/`: 플러그인. 코드가 아니라 내용물
- `widget-admin/`: 둘째 설치 묶음(uv 작업공간의 멤버, 패키지 `widget_admin`). 위젯 관리 서버이고 `agent_os`와 서로 import하지 않는다. 계약은 `widget-admin/openapi.json`
- `web/`: pnpm 워크스페이스(TypeScript). 앱은 `apps/*`(`admin`, `widget`, `portal`, 위젯 관리 서버의 화면 `widget-admin-ui`), 공유 패키지는 `packages/*`. 파이썬과 루트를 나눈다
- `tests/`: `src/`를 대체로 미러링. admin·http 층의 테스트는 `tests/test_server.py`, 하네스는 `tests/tools/`, 위젯 관리 서버는 `tests/widget_admin/`

## 지도

무엇을 언제 읽고 어디에 쓰는지. `@`로 임포트하는 것은 `principles.md` 하나뿐이고 나머지는 경로다. 같은 사실은 한 곳에만 둔다. 원천 표는 `README.md`, 문서 위치 규약은 `docs/constitution/operations.md`.

| 문서 | 읽는 때 | 쓰는 때 |
|---|---|---|
| `docs/constitution/principles.md` | 항상(임포트) | 개정은 ADR과 승인 |
| `docs/constitution/tech.md` | 의존성을 더하거나 스택을 바꿀 때 | ADR 뒤 |
| `docs/constitution/operations.md` | 커밋·병합·리뷰·트래커·LLM 테스트·가드레일을 만질 때 | ADR 뒤 |
| `docs/PRD.md` | 범위를 정하거나 스펙이 충돌할 때 | 사용자 승인으로 |
| `CONTEXT.md` | 용어를 쓰거나 새 개념이 나올 때 | domain-modeling 스킬이 |
| `docs/adr/` | 결정을 바꾸기 전, 그 영역을 처음 만질 때 | 아키텍처 결정 뒤 초안을 보여주고 승인 |
| `docs/model-selection.md` | 결정표의 모델 칸을 바꾸려 할 때, 새 모델이 나왔을 때 | 공식 원문을 다시 대 보거나 다시 잰 뒤 |
| `CODING_STANDARDS.md` | code-review 때 | retro가 다섯 번째 반복에서 더할 때 |
| `.scratch/plan.md` | 이어서 할 때, 티켓을 고를 때 | 손으로 쓰지 않는다. `uv run python tools/plan_table.py`가 `.scratch/plan-head.md`와 기능 계획과 티켓에서 만들고, 그 입력을 고친 세션이 돌려 같은 커밋에 싣는다 |
| `.scratch/retro-queue/`(폴더, 항목마다 파일 하나. 모양과 인용을 푸는 규칙은 그 `README.md`) | 회고 뒤, chore 브랜치를 딸 때 | 후보가 승인될 때와 반영을 닫을 때 |
| `.scratch/<slug>/spec.md`, `plan.md`(기능 계획), `issues/` | 티켓 작업을 시작하기 전 | to-spec, to-tickets 스킬이(사용자만 부른다). 기능 계획의 `**설계:**` 줄은 설계 인터뷰를 마친 세션이, `**끝:**` 줄은 마지막 티켓을 닫는 커밋이(닫은 뒤 done 티켓이 하나 이상일 때. 제품 변경을 담은 기능이면 기능 단락도 함께 싣는다. 규칙은 `docs/agents/issue-tracker.md`) 적는다. harness 티켓은 그 일을 하는 세션이(같은 문서) |
| `docs/journal/` | 이어서 할 때 지시문이 가리킨 일지 끝의 "다음". 이 브랜치의 일지는 `uv run python tools/sibling_overlap.py --journal` | 단계를 마칠 때. 이름은 `<날짜>-<HHMM>-<슬러그>.md`. 사용자 프롬프트 원문 포함 |
| `docs/agents/` | 트래커·도메인 문서 규약이 헷갈릴 때 | setup 스킬이 |
| `tools/token_report.py` 독스트링, `.scratch/token-report/` | 토큰·비용·한도를 묻거나 잴 때 | 지표를 바꿀 때 |
| `.claude/rules/*.md` | 해당 경로의 파일을 Read 도구로 열 때 자동. Bash(`cat`·`sed`)로 읽으면 안 실린다 | 아래 로드 시점 표에 따라 |
| `README.md` | 사람이 처음 볼 때 | 구조가 바뀔 때 |

## 검증 명령
- 테스트: `uv run pytest -q` (데이터베이스 시험은 테스트 컨테이너가 떠 있어야 돈다. 손으로 치기 전에 `docker compose -f compose.test.yaml up -d --wait`를 치고, 러너는 스스로 띄운다. 없으면 skip이 아니라 setup 오류다. `serve`를 띄우는 LLM 테스트(`-m llm`·`llm_widget`·`llm_portal`)와 e2e 넷(관리 화면·위젯·위젯 테스트 페이지·위젯 관리 화면)도 같은 컨테이너가 필요하다. LLM 호출 테스트는 `uv run --env-file .env pytest -m llm`. 위젯, api-client의 위젯 몫, 서버의 최종 사용자 경로와 항목의 투영을 건드렸으면 위젯의 실제 모델 e2e인 `-m llm_widget`도 친다. 위젯 테스트 페이지와 서버의 최종 사용자 경로를 건드렸으면 위젯 테스트 페이지의 실제 모델 e2e인 `-m llm_portal`도 친다. 병합 조건의 범위(`docs/constitution/operations.md` LLM 테스트)를 건드렸으면 로컬 모델 시험인 `uv run --env-file ../../../.env python tools/llm_local.py run`도 친다(`--yes` 없이 쳐 예상 비용을 사용자에게 보여 확인받은 뒤에만 `--yes`). 워크트리에서 쓸 `.env` 경로는 `docs/constitution/operations.md` LLM 테스트). 커밋할 변경의 전체는 손으로 치지 않고 그 커밋의 pre-commit에 맡긴다(ADR 0035 이력 2026-12-25). 커밋 없이 전체를 볼 때는 `uv run pytest -q` 대신 `uv run python tools/run_checks.py`를 친다. pre-commit의 러너라 pytest를 프로세스로 나눠 돌고(한 프로세스로는 8분을 넘긴다) 타입체크·경계·web도 함께 띄운다. 커밋도 러너도 Bash의 `timeout` 상한(600000)을 넘길 수 있으니(2분 넘게 걸린 커밋의 가운데 값이 15.5분이었다, 같은 이력) 백그라운드로 돌리고, 다시 치지 않고 끝 알림을 기다린다. ruff 둘은 러너에 없어 린트 줄은 따로 친다(ADR 0035)
- 린트: `uv run ruff check . && uv run ruff format --check .`
- 타입체크: `uv run pyright`
- 경계: `uv run lint-imports`
- web: `pnpm -C web verify` (단계는 `web/package.json`의 `verify`. 원칙 III의 TS 판정자가 여기 든다. e2e는 `pnpm -C web/apps/admin exec playwright test`이고 CI의 `e2e` 잡이 돈다. 로컬에서는 중계·시작 래퍼·api-client·서버 라우트를 건드렸을 때 친다. 위젯 e2e는 `pnpm -C web/apps/widget exec playwright test`이고 CI의 `e2e-widget` 잡이 돈다. 로컬에서는 위젯, api-client의 위젯 몫, 서버의 최종 사용자 경로를 건드렸을 때 친다. 위젯 테스트 페이지 e2e는 `pnpm -C web/apps/portal exec playwright test`이고 CI의 `e2e-portal` 잡이 돈다. https의 가짜 로그인 서버를 함께 띄우고 그 인증서를 `openssl`로 만들어, `openssl`이 PATH에 없으면 준비 단계에서 실패한다. 로컬에서는 위젯 테스트 페이지, `e2e-stack`, 서버의 최종 사용자 경로를 건드렸을 때 친다. 위젯 관리 화면 e2e는 `pnpm -C web/apps/widget-admin-ui exec playwright test`이고 CI의 `e2e-widget-admin` 잡이 돈다. 로컬에서는 위젯 관리 화면, 그 중계와 시작 래퍼, `e2e-stack`, `widget-admin-client`, 위젯 관리 서버의 운영자 경로를 건드렸을 때 친다. 끝까지 가는 시험이 관리 화면과 위젯과 위젯 테스트 페이지도 세우므로, 그 셋의 로그인과 사이트 받기와 열림 판정을 건드렸을 때도 친다. 단독 배포 e2e는 `pnpm -C web/packages/e2e-standalone exec playwright test`이고 CI의 `e2e-standalone` 잡이 돈다(시험은 base가 main인 PR과 main 푸시에서만 한다. dev로 가는 PR에서는 시험 없이 초록이다). 로컬에서는 `deploy/`의 배포 파일 묶음과 이미지 Dockerfile, `tools/release.py`, 서버의 시작 인자, `e2e-stack`의 픽스처 플러그인을 건드렸을 때 친다. Docker가 있어야 하고 호스트의 80·443·3000·8443·8444 포트가 비어 있어야 한다. 통합 배포 e2e는 `pnpm -C web/packages/e2e-reference exec playwright test`이고 CI의 `e2e-reference` 잡이 돈다(단독 배포 e2e와 같이 base가 main인 PR과 main 푸시에서만 시험한다). 로컬에서는 `deploy/reference/`(잇는 파일과 잠금 파일 포함), 묶음을 짓는 `tools/release.py`, 그 시험이 함께 쓰는 `web/packages/e2e-standalone/e2e/`의 `account`·`docker`·`host`·`images`·`login`과 `e2e-stack`을 건드렸을 때 친다. 리눅스의 Docker가 있어야 하고 호스트의 80·443·3000·8443·8444·8445·9443 포트가 비어 있어야 하며, 그 Docker에 `agent-os`·`rag-engine` 프로젝트의 컨테이너나 볼륨이 남아 있으면 시험이 지우지 않고 멈춘다. 처음에는 임베딩 모델(약 2.2GiB)을 받는다. 사진 비교는 `pnpm -C web visual`(디자인 시스템 패키지), `pnpm -C web visual:widget`(위젯), `pnpm -C web visual:admin`(관리 화면), `pnpm -C web visual:widget-admin`(위젯 관리 화면)이고 CI의 `visual` 잡이 넷 다 돈다. 로컬에서는 Docker로, `packages/ui`를 건드렸을 때 넷을, `apps/widget`·`apps/admin`·`apps/widget-admin-ui`를 건드렸을 때 그 앱의 것을 친다)

게이트는 스물둘(린트는 명령 둘)이고 다섯은 그중 손으로 치는 것이다. pre-commit도 그 다섯의 명령을 돌린다(pytest만 프로세스를 나눠 돌고, 한 프로세스에서만 나는 실패는 CI가 본다. CI가 시험을 나눈 두 잡 사이의 것은 못 본다. ADR 0035). 그래서 셀프 리뷰 전이든 리뷰를 반영한 뒤든 커밋 직전의 그 다섯은 그 커밋의 pre-commit 결과로 갈음한다. 커밋 전에 미리 쳐 볼 빠른 검사는 작업 규약 3이다. 문서만(`docs/`·`.scratch/` 아래의 `.md`와 루트의 `.md`) 바꾼 커밋의 pre-commit은 문서를 읽는 시험(`repo_docs` 마커)만 돌리고 web을 `Deferred to CI`로 찍는다. 그 커밋도 그 결과로 갈음하고 `Deferred to CI`인 검사는 손으로 치지 않는다. 전체는 그 PR의 CI가 판정한다. dev로 가는 문서만의 PR만 CI도 문서 시험만 돌아, 병합 뒤 dev의 CI가 판정한다(ADR 0035 이력 2026-12-24·2026-12-25). 갈음되지 않는 것은 위 괄호의 `-m llm`·`-m llm_widget`·`-m llm_portal`·`-m llm_local`·e2e·사진 비교와, 출력에서 `Skipped`인 검사다. ruff는 스테이지된 `.py`만 보므로 `.py` 없이 ruff 설정이나 판만 바꾼 커밋에서 `Skipped`이고, `SKIP`으로 뺀 검사도 그렇다. 그것은 손으로 친다. 나머지 가운데 열은 pre-commit이 돌린다 — 지침 검사(`tools/check_instructions.py`), 타입 우회 검사(`tools/check_type_escapes.py`, 원칙 III의 파이썬 판정자, ADR 0013), 훅 러너(`tools/run_hooks.py`), 워크플로 감사(zizmor, ADR 0027), 커밋 검사(`tools/check_ticket.py`, ADR 0037. CI는 가리키는 티켓이 done인지도 본다), 노트 검사(`tools/check_notes.py`. CI는 PR 제목의 꼴과 느낌표의 짝도 본다)는 CI도 돌리고, 마크다운 표·줄 구분 문자·카나리아 명세 모양 검사와 셸 문법 검사(`tools/check_md_tables.py`, `tools/check_line_separators.py`, `tools/canary.py --shape`, ShellCheck)는 CI에서 pytest의 저장소 상태 테스트로 돈다. 남은 일곱인 관리 화면 e2e, 위젯 e2e, 위젯 테스트 페이지 e2e, 위젯 관리 화면 e2e, 단독 배포 e2e, 통합 배포 e2e, 사진 비교는 CI만 돈다(위 web 괄호). 커밋 전에 보려면 직접 친다. 티켓의 "검증 명령이 모두 초록이다"는 위의 손으로 치는 명령 전부를 말한다.

## 작업 규약
1. 작업 전에 `.scratch/<slug>/`의 명세와 티켓, 건드릴 영역의 ADR을 읽는다. 다음 작업 지시문 없이 새 기능을 시작하는데 명세(`.scratch/<slug>/spec.md`)도 기능 계획의 `**설계:**` 줄도 없으면, 그 전에 Skill 도구로 `grill-with-docs`를 불러 설계 인터뷰부터 한다. ADR을 먼저 보는 상황은 넷이다. 스택·라이브러리를 바꿀 때, 디렉터리나 층 경계를 바꿀 때, 디스크 형식(매니페스트·이벤트)을 바꿀 때, 기존 코드가 왜 이런지 이해되지 않을 때. 색인은 `docs/adr/README.md`. 경로를 안다고 추측으로 대신하지 않는다.
2. 고칠 파일과 영향을 세 줄로 적고 시작한다. 계약(`sdk/`, `openapi.json`, 헌법)에 닿으면 그 티켓이 다른 티켓을 막는다.
3. 끝나면 검증 명령을 모두 돌린다. 다음이 커밋이면 손으로 치는 다섯의 판정은 그 커밋의 pre-commit에 맡기고, 커밋 전에는 빨강을 일찍 보려고 고친 코드에 닿는 시험 파일과 린트·타입체크·경계를 친다(`web/`을 고쳤으면 `pnpm -C web lint`와 `format`과 `typecheck`도). 셀프 리뷰를 반영해 코드를 고친 뒤에도 같다. pre-commit이 갈음하지 않는 것(검증 명령 절의 `-m llm` 계열, e2e, 사진 비교, `Skipped`인 검사)은 그 절의 계기대로 친다. 하네스(스킬, 훅, rules, 설정)를 바꿨으면 실제 실행 결과로 확인한다. 바꾼 스킬과 rules는 새 세션에서 불러 본다(`docs/constitution/operations.md` 환경 규약 상세). 파일이 그럴듯해 보이는 것은 확인이 아니다.
4. 결정이 바뀌면 그것을 참조하는 스킬·훅·rules·워크플로·명세를 같이 고치고, 옛 표현을 저장소 전체에서 grep해 살아 있는 문서에 잔존이 0인지 본 뒤 3을 다시 돈다. 기록과의 가름은 `docs/constitution/operations.md` 문서 위치. 하네스는 언젠가 맞출 문서가 아니라 다음 실행에 바로 영향을 주는 코드다.
5. 아키텍처 결정을 내렸으면 `docs/adr/`에 초안을 쓰고, 7의 셀프 리뷰를 반영한 뒤에 보여주고 승인을 받는다. 먼저 물으면 리뷰가 승인받은 글을 고친다(대기열 126). 임의로 확정하지 않는다.
6. 같은 테스트가 두 번 연속 실패하면 추측 수정을 멈추고 diagnosing-bugs 스킬을 쓴다.
7. 커밋 전에 `/code-review`로 셀프 리뷰하고 Critical·Major를 고친다. 건너뛰지 않는다. PR 직전 CLI와 PR 봇의 역할 분담과 초록 착시는 `docs/constitution/operations.md`의 리뷰 파이프라인.

## 교정 루프
- 내가 네 결과를 고치거나 되돌리면, 먼저 그 실수를 테스트·린트·훅 같은 자동 검사로 잡을 수 있는지 판단하고 검사를 제안한다.
- 자동 검사로 잡을 수 없는 판단 기준만 CODING_STANDARDS.md에 한 줄 후보로 올린다. 더할지는 retro가 판정한다(아래 회고 줄).
- 새 검사·훅·지침 문장과 규칙(CODING_STANDARDS.md의 줄)은 같은 실수의 다섯 번째이거나 손상이 한 번 났을 때 더한다. 그 전에는 대기열에서 회차를 센다. 고침(버그, 틀린 사실, 깨진 경로)은 사건 하나로 한다(retro 4단계, ADR 0036). 지침으로 적은 뒤에도 어겨지면 막는 훅 후보다. 계기만 넣는 훅은 단계를 닫는 순간의 지침에 처음부터 붙인다(retro, next-session).
- 규칙은 강제력이 가장 높은 층에 둔다. 타입 → 린터·훅 → 아키텍처 테스트 → 지침 → 리뷰. 린터가 잡는 것을 지침에 적지 않고, 거짓 양성이 많은 규칙을 하드 게이트로 만들지 않는다.
- 회고는 retro 스킬이 정해진 계기에 스스로 돈다. 계기는 그 스킬의 설명이 원천이다. 후보의 승인도 retro가 스스로 판정하고, 나에게는 그 스킬이 넘긴 것만 묻는다. 승인됐는데 아직 반영하지 않은 것은 `.scratch/retro-queue/`의 항목 파일이 든다.

지침을 추가할 때는 내용보다 로드 시점을 먼저 정한다. `paths` 없는 `.claude/rules/*.md`와 `@` 임포트로 쪼개도 컨텍스트는 줄지 않는다. 그것들도 이 파일과 똑같이 매 세션 전부 실린다.

| 성격 | 어디에 |
|---|---|
| 린터·타입체커·훅이 판정할 수 있는 것 | 도구 설정. 문서에는 실행 명령만 |
| 특정 디렉터리·파일 패턴에만 해당 | `.claude/rules/*.md` + `paths` 필수 |
| 순서 있는 다단계 절차 | `.claude/skills/` |
| 반드시 실행되어야 하는 것 | 문서가 아니라 훅. 문서는 강제력이 없다 |
| 가끔 참조하는 자료 | `docs/` + 마크다운 링크. `@`를 쓰지 않는다 |
| 매 세션 필요 | 이 파일. 넣기 전에 "이 줄을 지우면 실수하게 되나"를 묻고, 코드에서 유추 가능한 것은 넣지 않는다 |

## 환경 함정
명령을 치기 전에 알아야 해서 여기 있다. 나머지 운영 규약은 `docs/constitution/operations.md`.
- 맨 `python`은 프로젝트 인터프리터가 아니다(스토어 스텁이거나 pyenv shim). 언제나 `uv run python`. Bash에서는 훅이 막는다.
- 커밋 메시지는 Bash heredoc이나 파일(`git commit -F`)로 넘긴다. PowerShell here-string은 `@`를 메시지에 흘린다. 긴 스크립트는 파일로 쓰고 셸에는 경로만 넘긴다. 큰 heredoc은 셸 파서가 깨진다.
- 워크트리 세션에서는 데스크톱 앱의 가드가 git이 아니라고 보일 수 없는 Bash 명령을 거부한다. git 복합 명령과 주 체크아웃을 당기는 `git -C <루트> pull`뿐 아니라 따옴표 인자나 변수가 든 단일 명령도 거부했고, 같은 모양이 지나간 때도 있어 미리 알 수 없다(거부된 모양과 근거는 `docs/constitution/operations.md` 환경 규약 상세). 명령은 하나씩 치고, 변수 대신 절대 경로를 쓰며, 긴 입력과 따옴표가 필요한 인자는 파일로 써서 경로나 `<` 리다이렉트로 넘긴다. 가드는 워크트리 세션이 다른 체크아웃을 바꾸지 못하게 하는 경계라, 주 체크아웃 당기기와 다른 워크트리 지우기는 주 체크아웃 세션의 `tidy-checkouts`에 넘긴다. 워크트리에서 병합한 세션이 연 새 세션이 워크트리에 들어가기 전에 돈다(next-session merge.md의 "워크트리에서 병합할 때").
- 로컬 `main`과 `dev`는 그 브랜치를 체크아웃한 체크아웃에서 `pull`로만 옮기고, 워크트리의 기준은 `origin/<기준 브랜치>`다(고르는 규칙은 `docs/constitution/operations.md` 브랜치와 병합). 다른 체크아웃이 main을 체크아웃한 채 `fetch origin main:main`이나 `branch -f main`으로 옮기면 공유 ref라 그 체크아웃의 HEAD만 움직이고 파일은 남아, main의 새 변경이 스테이지된 되돌림으로 보인다(이 PC의 git 2.32에서 2026-10-05 워크트리 감사 서브에이전트가 임시 저장소로 손으로 재현했다. dev도 같은 공유 ref라 같다고 보지만 dev로는 재 보지 않았다).
- 파이프와 `&&`·`;` 체인 뒤의 `$?`는 마지막 명령의 종료 코드다. 판정 명령은 파이프·체인 없이 돌린다. 훅이 경고한다.
- 검사 도구가 내가 생각하는 것을 실제로 봤는지 먼저 확인한다(되풀이해 겪었다). 탐침은 실제 호출과 같은 실행 위치·환경으로 돈다. 실행 위치가 다르자 ruff가 그 프로젝트의 `fix` 설정을 읽지 않았다. pyright 프로브의 자리와 인자는 `docs/constitution/operations.md` 환경 규약 상세.
- Glob 도구는 설정 `env`의 `CLAUDE_CODE_GLOB_NO_IGNORE=false`로 `.gitignore`를 따른다. `.venv` 안의 파일은 루트에서도 `path` `.venv`에서도 찾지 않고, 그 파일이 든 하위 폴더(`.venv/Lib/site-packages`)를 `path`로 주면 찾았다(`claude -p`에서 `.venv`만 손으로 봤다, harness 티켓 010). 루트의 Glob이 시간 초과로 끝나면 `path`를 무시된 폴더(`.venv`, `node_modules`, `.claude/worktrees/`)를 품지 않는 하위 폴더(`.claude/skills`, `src`)로 좁힌다. 패턴에 `/`가 들면 `**/`로 연다. `**/` 없이 `/`가 든 패턴은 좁힌 `path`에서 찾지 못할 수 있어, `path` `.claude/skills`에 `tidy-checkouts/SKILL.md`를 주면 "No files found"가 났다(2026-10-19 claude 2.1.299에서 손으로 봤다, 일지 2026-10-19-21, 대기열 211).
- Grep 도구는 glob이 없으면 `.gitignore`를 따른다. glob을 주면 그 glob(중괄호면 갈래 하나)에 바로 맞는 무시된 파일과 폴더는 넘고, 맞은 폴더는 안까지 훑는다. `.claude/**`는 `.claude/worktrees/`에, `[!.]*`는 거의 모든 폴더 이름에 맞으니, 갈래마다 폴더 이름에 맞지 않는 조각(`*.md`, `SKILL.md`)으로 끝낸다. 두 도구 모두 결과 경로에 `.claude/worktrees/<이름>/`이 들면 그 파일은 `<이름>` 워크트리의 사본이다(2026-10-19 claude 2.1.299에서 손으로 봤다, 일지 2026-10-19-21, 대기열 211).
- 커밋 전에 `git branch --show-current`로 브랜치를 본다. 같은 체크아웃을 다른 세션이 옮길 수 있고, 몇 분 전의 `git status`는 캐시다. main과 dev 위의 커밋은 훅이 막는다. 그리고 `uv run python tools/sibling_overlap.py`를 친다(무엇을 보는지는 그 독스트링. 번호로는 ADR 번호와 헌법 판을 대 본다. 일지와 하네스 티켓과 대기열 항목은 번호가 없다). 긴 세션 동안 기준 브랜치에 병합된 PR(대기열 48)과 아직 열린 PR(대기열 115)이 번호를 먼저 가져갔다. 1로 끝나면 출력대로 고친다. 번호는 "옮길 번호"대로 비켜 가고, 이 브랜치의 변경(`git diff --merge-base origin/<기준 브랜치>`와 미추적 파일)에서 옛 번호를 가리킨 인용도 고친다. 출력의 기준 브랜치 줄이 움직였으면 `git diff --name-only HEAD...origin/<기준 브랜치>`를 이 브랜치가 이름으로 든 파일과도 대조한다. 따라야 할 규약이 새로 섰을 수 있다(대기열 48).
- 백그라운드 작업(워크플로, 서브에이전트, 백그라운드 명령)이 도는지는 기록 파일의 시각이 아니라 작업 도구의 상태로 본다. 멈춘 워크플로를 이어 돌렸으면, 사용자의 중지 메시지를 자기에게 온 말로 읽고 검증 없이 거절한 판정을 세어 그 몫을 다시 돌린다(일지 2026-10-05-05, 대기열 109·110).
- 기준 브랜치를 합친 뒤 바뀐 스킬은 Skill 도구가 합치기 전의 사본을 싣는다(스킬은 세션을 시작한 체크아웃의 사본이 실린다, `docs/constitution/operations.md` 환경 규약 상세). 그 스킬은 Read로 디스크의 `SKILL.md`를 열어 따른다(일지 2026-10-13-04).

## 원칙
- 답변과 문서는 한국어로 쓴다.
- 사람에게 보이는 글은 처음 보는 사람이 읽고 바로 판단할 수 있게 쉬운 말과 구체적인 장면(화면에 무엇이 뜨는지, 무엇이 바뀌는지)으로 쓴다. 대화의 질문, 선택지, 계획, 보고, 설명과 파일로 쓰는 명세, 티켓, ADR 초안, 용어집(`CONTEXT.md`)의 이름과 풀이가 모두 사람에게 보이는 글이다. 낱말은 사람이 흔히 쓰는 말에서 먼저 고른다. 어려운 한자어와 영어 이름은 흔히 쓰는 말로 바꾸고, 용어집의 이름처럼 바꿀 수 없는 말은 처음 나올 때 풀이를 붙인다. 선택지 라벨은 내부 이름(코드 이름, 형식 번호)이 아니라 고르면 실제로 바뀌는 것이고, 코드 이름은 꼭 필요할 때 괄호로 덧붙인다. 코드 이름과 ADR 용어로 쓴 선택지를 사용자가 고르지 못하고 쉽게 다시 설명해 달라고 했고(일지 2026-10-15-17), 명세와 티켓과 용어집의 낯선 말도 쉬운 말로 고쳐 달라고 했다(일지 2026-11-17-2031).
- 사람에게 묻는 질문에 처음 나오는 기술 개념은 묻기 전에 무엇인가·잡아 주는 것·치르는 값으로 푼다(대기열 114).
- 사람이 어딘가에 붙여 넣을 값(스크립트·명령·설정)은 그대로 붙여 넣을 수 있는 코드 블록으로, 실제로 돌려 본 뒤에 준다. 외부에 닿거나 상태를 바꾸는 값은 사람의 승인을 받고 돌리거나, 돌려 보지 못했다고 함께 적는다. 문장으로 나열한 클라우드 설정 스크립트가 종료 코드 127로 끝났다(일지 2026-10-07-08, 대기열 140).

## Agent skills
### Issue tracker
이슈와 명세는 `.scratch/<feature-slug>/` 아래 로컬 마크다운이고, 명세·ADR·코드 주석이 근거로 드는 프로브는 그 아래 `probes/`에 커밋한다. `docs/agents/issue-tracker.md` 참조. 근거 문장(쟀다·실측·수치)을 쓸 때는 그 문서의 프로브와 근거 절을 따른다.
### Domain docs
단일 컨텍스트. 루트 `CONTEXT.md`와 `docs/adr/`. `docs/agents/domain.md` 참조.
