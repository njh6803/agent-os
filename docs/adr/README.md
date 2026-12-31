# ADR 색인

번호열은 하나다. 지역 결정도 여기 넣고 제목에 범위를 적는다. 형식은 domain-modeling 스킬의 ADR-FORMAT(짧게, 결정과 이유). 새 ADR을 쓰면 이 표에 한 줄 더한다.

| 번호 | 제목 | 상태 | 날짜 |
|---|---|---|---|
| [0001](0001-runtime-engine-behind-the-plugin-contract.md) | 런타임 엔진은 플러그인 계약 뒤에 숨긴다 | accepted | 2026-09-19 |
| [0002](0002-agent-declares-its-mcp-servers.md) | 에이전트는 쓸 MCP 서버를 매니페스트에 명시한다 | accepted | 2026-09-19 |
| [0003](0003-filesystem-is-the-source-of-truth.md) | 플러그인의 진실의 원천은 파일시스템이다 | accepted | 2026-09-19 |
| [0004](0004-place-instructions-by-load-timing.md) | 지침은 로드 시점 기준으로 배치한다 | accepted | 2026-09-20 |
| [0005](0005-remote-ci-pr-from-day-one.md) | 원격, CI, PR은 첫날부터다 | accepted | 2026-09-20 |
| [0006](0006-review-pipeline.md) | 리뷰는 두 단계 세 축이다 | accepted | 2026-09-20 |
| [0007](0007-pytest-asyncio-auto-mode.md) | 비동기 테스트는 pytest-asyncio auto 모드로 돌린다 | accepted | 2026-09-21 |
| [0008](0008-manifest-schema-version-and-event-principal.md) | 매니페스트는 형식 버전을, 시작 이벤트는 주체를 필수로 가진다 | accepted | 2026-09-21 |
| [0009](0009-resume-by-replaying-the-trace.md) | 일시정지한 실행은 트레이스를 재생해 재개한다 | accepted | 2026-09-21 |
| [0010](0010-http-surface-assembled-by-server.md) | HTTP 표면은 FastAPI로 서고 `server.py` 하나가 조립한다 | accepted | 2026-09-22 |
| [0011](0011-admin-api-is-fail-closed.md) | 관리 API는 fail-closed 토큰 인증으로 선다 | accepted | 2026-09-22 |
| [0012](0012-ports-stay-five-lists-are-added.md) | 포트는 다섯 그대로이고 기존 포트에 목록이 는다 | accepted | 2026-09-22 |
| [0013](0013-principle-iii-has-its-own-judge.md) | 원칙 III의 판정자는 pyright가 아니라 전용 검사 하나다 | accepted | 2026-09-22 |
| [0014](0014-http-channel-streams-the-run.md) | HTTP 채널의 응답은 실행의 이벤트 스트림이고 실행은 연결에 묶이지 않는다 | accepted | 2026-09-24 |
| [0015](0015-http-channel-has-its-own-token.md) | HTTP 채널은 자기 토큰으로 서고 주체는 `serve`의 OS 사용자다 | accepted | 2026-09-24 |
| [0016](0016-shared-http-layer.md) | HTTP 표면의 공용 배관은 `agent_os.http` 층에 둔다 | accepted | 2026-09-24 |
| [0017](0017-plugin-enablement-lives-in-an-operator-file.md) | 플러그인의 켜짐은 플러그인 루트의 운영자 파일이 든다 | accepted | 2026-09-26 |
| [0018](0018-plugin-boundary-is-judged-by-a-test.md) | 원칙 IV의 플러그인 경계는 import-linter가 아니라 테스트가 판정한다 | accepted | 2026-09-28 |
| [0019](0019-admin-ui-browser-holds-the-tokens.md) | 관리 화면은 브라우저가 토큰을 들고 Next는 무상태 중계다 | accepted | 2026-09-28 |
| [0020](0020-principle-iii-covers-typescript.md) | 원칙 III은 TypeScript에도 걸리고 typescript-eslint가 판정한다 | accepted | 2026-09-28 |
| [0021](0021-web-workspace-stack.md) | web 워크스페이스의 스택과 API 클라이언트는 계약에서 생성해 커밋한다 | accepted | 2026-09-28 |
| [0022](0022-conversation-is-a-chain-of-finished-runs.md) | 대화는 끝난 실행을 가리키는 고리이고 에이전트는 자기 교환과 요약만 안다 | accepted | 2026-10-03 |
| [0023](0023-end-user-channel-is-signed-by-the-site.md) | 최종 사용자는 사이트가 서명한 토큰으로 자기 접두사의 채널을 쓰고 스트림은 걸러 받는다 | accepted | 2026-10-03 |
| [0024](0024-widget-app-ships-two-embeds-behind-nginx.md) | 위젯은 한 앱 폴더에서 iframe 페이지와 페이지 안 번들을 내고 nginx 뒤에 선다 | accepted | 2026-10-03 |
| [0025](0025-design-system-source-is-code.md) | 디자인 시스템은 코드가 원천이고 Claude Design은 탐색과 화면을 맡는다 | accepted | 2026-10-03 |
| [0026](0026-design-system-is-one-package-judged-by-storybook.md) | 디자인 시스템은 `packages/ui` 하나에 px 디자인 토큰과 두 테마를 두고, Storybook과 컨테이너 안의 사진으로 판정한다 | accepted | 2026-10-06 |
| [0027](0027-workflow-hardening-is-judged-by-zizmor.md) | 워크플로 하드닝은 zizmor가 판정하고, 판은 uv 개발 의존성이 고정한다 | accepted | 2026-10-07 |
| [0028](0028-kickoff-runs-by-a-thin-runner-skill.md) | 킥오프는 런북을 읽는 얇은 진행 스킬이 순서대로 진행하고 사람 몫에서 멈춘다 | accepted | 2026-10-12 |
| [0029](0029-session-model-is-picked-before-send.md) | 새 세션의 모델과 추론 레벨은 지시문이 정하고 open-session이 보내기 전에 입력창에서 고른다 | accepted | 2026-10-12 |
| [0030](0030-powershell-scripts-are-tested-by-pytest-through-pwsh.md) | `tools/`의 PowerShell 스크립트는 pytest가 pwsh로 함수를 떼어 시험하고, Pester는 들이지 않는다 | accepted | 2026-10-13 |
| [0031](0031-failed-run-carries-a-runtime-failure-cause.md) | 실패한 실행은 런타임이 정한 실패 원인을 들고 최종 사용자 항목에도 싣는다 | accepted | 2026-10-15 |
| [0032](0032-worktrees-stay-under-claude-and-are-checked-before-use.md) | 워크트리는 `.claude/worktrees/`에 두고, 들어가기 전에 목록으로 자리를 확인하며, 정리는 `tidy-checkouts`가 맡는다 | accepted | 2026-10-15 |
| [0033](0033-session-context-is-bounded-by-handoff-and-watched-by-a-ledger.md) | 세션 컨텍스트는 단계 경계의 인계와 40만 자동 압축 창으로 묶고, 토큰 사용은 사용량 장부에서 만든 일간 보고서로 지켜본다 | accepted | 2026-10-15 |
| [0034](0034-mcp-adapter-uses-mcp-2-and-closes-servers-even-when-cancelled.md) | MCP 어댑터는 mcp 2를 직접 써서 취소된 실행의 MCP 서버도 끝까지 닫는다 | accepted | 2026-10-16 |
| [0035](0035-precommit-pytest-is-split-by-xdist-in-the-runner.md) | pre-commit의 pytest는 러너만 pytest-xdist로 나눠 돌리고, 프로세스 수는 논리 CPU 수의 절반이다 | accepted | 2026-10-16 |
| [0036](0036-harness-grows-on-third-occurrence-and-queue-rows-expire.md) | 하네스에 더하는 것은 같은 실수의 세 번째나 손상 한 번에 더하고, 쓰이지 않는 훅은 빼자고 넘기며, 대기열 행은 14일이 지나면 목록에서 내린다 | accepted | 2026-10-19 |
| [0037](0037-every-pr-points-at-one-ticket.md) | main에 들어가는 PR은 모두 티켓 하나를 가리키고, 하네스의 작은 일은 harness 폴더의 세 자리 티켓이며, 커밋 검사와 첫 턴 알림이 지키고, 모델이 스스로 내는 세션 카드는 막는다 | accepted | 2026-10-20 |
| [0038](0038-env-read-hook-is-tested-against-real-ripgrep.md) | `.env` 읽기 훅의 glob 판정은 pytest가 실제 rg를 띄워 맞대고, rg는 PATH나 Claude Code 실행 파일에서 찾는다 | accepted | 2026-10-23 |
| [0039](0039-runtime-relays-call-events-as-recorded.md) | 런타임은 모델·도구 호출의 이벤트를 기록하는 자리에서 흘리고, 에이전트는 몸통과 맞물린 제 태스크에서 돈다 | accepted | 2026-10-23 |
| [0040](0040-model-is-a-plugin-built-per-run-from-its-manifest.md) | 모델은 플러그인이고, 런타임이 실행마다 그 매니페스트를 읽어 모델을 만든다 | accepted | 2026-10-31 |
| [0041](0041-skill-is-a-plugin-read-per-run-into-the-context.md) | 스킬은 플러그인이고, 런타임이 실행마다 SKILL.md를 읽어 컨텍스트로 넘긴다 | accepted | 2026-11-03 |
| [0042](0042-agent-os-mediates-enforces-and-records-every-call.md) | Agent OS는 플러그인으로 실은 실행의 모델·도구 호출을 중재·강제·기록하는 런타임이고, 다음 기능은 다섯 묶음 열일곱이다 | accepted | 2026-11-04 |
| [0043](0043-dev-integrates-and-main-releases.md) | 티켓 PR은 dev로 가고 기능이 끝나면 dev를 main에 merge 커밋으로 올리며 hotfix는 main에서 따 되돌려 합친다 | accepted | 2026-11-04 |
| [0044](0044-rules-file-is-enforced-per-call-and-operator-deny-beats-the-decision.md) | 운영자의 규칙 파일은 실행을 준비할 때 읽혀 도구 호출마다 집행되고, 적용 규칙이 기록에 남으며, 재개에서는 운영자의 deny가 결정을 이긴다 | accepted | 2026-11-05 |
| [0045](0045-coordination-state-is-one-file-per-item-named-by-slug.md) | 여러 브랜치가 함께 쓰는 조율 상태는 항목마다 파일 하나로 나누고 새 것은 번호 대신 제목으로 부르며, 전체 계획은 기능 계획에서 만든 생성 파일이고 헌법 README는 판 줄만 남긴다 | accepted | 2026-11-06 |
| [0046](0046-doc-qa-baseline-and-product-1-0-stand-before-the-rest-of-0042.md) | 다음은 설치형 문서 질의응답의 기준선과 제품 1.0이고, ADR 0042의 나머지 열셋은 그 뒤에 선다 | accepted | 2026-11-06 |
| [0047](0047-agent-os-does-not-know-the-widget.md) | Agent OS는 위젯을 모른다: 관리 화면과 serve는 위젯 전용 기능을 갖지 않고, 위젯의 외형과 문구는 위젯과 사이트가 가진다 | accepted | 2026-11-06 |
| [0048](0048-document-search-server-lives-in-another-repository.md) | 문서 검색 서버는 agent-os 밖의 저장소이고, agent-os의 런타임은 그 서버를 모른다 | accepted | 2026-11-06 |
| [0049](0049-mcp-server-has-a-transport-field-and-remote-servers-connect-per-run-by-manifest-url.md) | MCP 매니페스트의 `[server]`는 `transport` 칸으로 stdio와 http를 가르고, 원격 MCP 서버에는 매니페스트에 적은 주소로 실행마다 붙되 헤더 값은 환경에서 읽고 닫기는 취소에서 보호한다 | accepted | 2026-11-09 |
| [0050](0050-portal-is-one-node-server-hosting-many-sites-and-signing-anonymous-site-tokens.md) | 질문 페이지는 `node:http` 서버 하나로 사이트 여럿을 담고, 고지를 확인한 브라우저의 익명 식별자로 사이트 토큰을 낸다 | accepted | 2026-11-09 |
| [0051](0051-base-agent-is-task-agnostic-code-and-custom-agents-are-copies.md) | 기본 에이전트 `assistant`의 코드는 일에 묶이지 않고, 문서 검색은 스킬·연결 플러그인·규칙 파일에 둔다. 커스텀 에이전트는 그 폴더를 복사해 만든다 | accepted | 2026-11-10 |
| [0052](0052-agent-manifest-lowers-the-turn-limit-and-caps-tool-calls.md) | 에이전트 매니페스트의 선택 칸 둘로 턴의 끝을 낮추고 도구 호출 횟수에 끝을 둔다 | accepted | 2026-11-10 |
| [0053](0053-model-answers-are-drawn-as-markdown-by-one-shared-component.md) | 모델이 지은 답은 공유 부품 하나가 마크다운으로 그리고, 원시 HTML과 이미지는 그리지 않는다 | accepted | 2026-11-10 |
| [0054](0054-per-user-memory-is-an-mcp-server-outside-the-runtime-and-saving-asks-by-default.md) | 최종 사용자마다의 기억은 런타임 밖의 MCP 서버가 맡는 커스텀 에이전트용 부품이고, 저장은 묻는 것이 기본이며 문서에서 찾은 내용은 담지 않는다 | accepted | 2026-11-10 |
| [0055](0055-database-queries-ship-as-named-queries-and-text-to-sql-guarded-by-database-permissions.md) | 데이터베이스 조회는 정해 둔 조회와 조회문 직접 작성을 둘 다 커스텀 에이전트용 부품으로 내고, 실행 전에 묻지 않으며 안전은 데이터베이스 권한으로 지킨다 | accepted | 2026-11-10 |
| [0056](0056-ci-cuts-a-release-whenever-main-moves-and-the-standalone-compose-joins-proxy-and-four-containers-on-a-docker-network.md) | 판은 main이 움직일 때 CI가 스스로 내어 이미지 넷을 Docker Hub에 올리고, 단독 compose는 프록시와 네 컨테이너를 보통의 Docker 네트워크로 묶는다 | accepted | 2026-11-11 |
| [0057](0057-openai-compatible-provider-reaches-a-model-server-by-manifest-url.md) | 모델 제공사에 `openai-compatible`을 더해 모델 파일에 적은 주소의 모델 서버에 붙고, 키는 환경 변수의 이름으로만 적으며 엔진마다 다른 설정은 서버를 띄우는 쪽이 맞춘다 | accepted | 2026-11-11 |
| [0058](0058-local-model-tests-gate-merges-and-the-session-rents-a-gpu-server-with-terraform.md) | 로컬 모델 시험은 실행 코드를 고친 변경의 병합 조건이고, 그 시험의 모델 서버는 세션이 Runpod에 Terraform으로 띄웠다 지운다 | accepted | 2026-11-11 |
| [0059](0059-portal-login-mode-signs-in-through-named-oidc-login-servers-and-keeps-login-state-in-a-signed-cookie.md) | 질문 페이지의 로그인 모드는 설정에 이름 붙여 적은 로그인 서버의 OIDC로 사람을 확인하고, 로그인 상태를 서명된 쿠키에 두며 Agent OS의 계약은 바꾸지 않는다 | accepted | 2026-11-12 |
| [0060](0060-login-requirement-ends-an-unverified-run-and-the-login-principal-takes-over-the-anonymous-conversation.md) | 로그인 확인 표시가 없는 최종 사용자의 실행이 로그인 요구에 닿으면 실행이 끝나고, 로그인한 뒤에는 익명 주체의 대화를 넘겨받아 같은 질문을 다시 보낸다 | accepted | 2026-11-12 |
| [0061](0061-widget-draws-login-state-notice-and-dark-mode-switch-and-reads-per-site-widget-settings-from-a-widget-side-server.md) | 위젯이 로그인 상태와 고지와 다크 모드 스위치를 직접 그리고, 사이트마다의 위젯 설정을 위젯 쪽 서버에서 받아 오며, 주소 하나를 창으로 여는 URL 방식을 더한다 | accepted | 2026-11-14 |
| [0062](0062-admin-ui-signs-in-with-accounts-kept-in-postgres-and-the-two-shared-tokens-go-away.md) | 관리 화면은 PostgreSQL에 둔 운영자 계정으로 로그인하고, 운영자 로그인 상태를 쿠키의 짧은 JWT와 갱신용 번호에 두며, 관리 토큰과 채널 토큰을 없앤다 | accepted | 2026-11-15 |
| [0063](0063-admin-ui-starts-runs-from-a-chat-screen-and-the-trace-records-the-requesting-and-deciding-accounts.md) | 관리 화면은 대화 화면에서 채널로 실행을 일으키고, 트레이스는 요청한 계정과 결정한 계정을 주체와 따로 남긴다 | accepted | 2026-11-15 |
| [0064](0064-widget-admin-server-keeps-widget-settings-in-its-own-postgres-and-operators-register-them-on-a-widget-admin-ui-with-agent-os-accounts.md) | 위젯 관리 서버가 위젯 설정을 자기 PostgreSQL에 들고, 운영자는 다른 포트의 위젯 관리 화면에 Agent OS의 운영자 계정으로 들어와 등록하며, 위젯은 허용 출처와 요청 글자 수 상한을 컨테이너가 뜰 때 받는다 | accepted | 2026-11-15 |
| [0065](0065-widget-preview-page-becomes-a-login-only-test-page-and-the-public-demo-moves-to-a-separate-deployment-with-a-public-account.md) | 위젯 미리보기 페이지는 로그인해야 여는 위젯 테스트 페이지가 되고, 공개 데모는 공개 계정을 둔 따로 띄운 배포로 옮기며, 위젯 관리 화면은 양식 옆에 저장 전 위젯을 그린다 | accepted | 2026-11-16 |
| [0066](0066-agent-os-reaches-postgres-through-sqlalchemy-core-and-asyncpg-and-migrates-forward-only-before-serve.md) | agent-os는 SQLAlchemy Core 비동기와 asyncpg로 PostgreSQL 18에 닿고, 표는 serve 앞에 한 번 도는 migrate가 앞으로만 올리며, 데이터베이스를 쓰는 시험은 미리 띄운 테스트 컨테이너 하나를 함께 쓴다 | accepted | 2026-11-17 |
| [0067](0067-connection-check-lives-on-the-plugin-screen-and-there-is-no-diagnostic-bundle.md) | 접속 확인은 관리 화면의 플러그인 화면에 두어 켜 둔 원격 MCP 서버와 모델은 화면이 스스로 되풀이해 확인하고 stdio MCP 서버는 운영자가 누를 때만 확인하며, 진단 묶음 명령은 만들지 않는다 | accepted | 2026-11-20 |
| [0068](0068-backups-are-made-per-side-by-the-server-into-docker-volumes-and-restore-upgrade-and-rollback-run-by-guide-commands.md) | 백업은 Agent OS 쪽과 위젯 쪽으로 나눠 각 서버가 Docker 볼륨에 만들고, Agent OS 쪽은 관리 화면의 백업 예약과 '지금 백업'으로도 만들며, 복원과 판 올림과 판 되돌리기는 배포 안내의 명령으로 한다 | accepted | 2026-12-01 |
| [0069](0069-agent-evaluation-starts-from-an-admin-ui-menu-runs-on-a-new-worker-process-and-counts-only-human-confirmed-verdicts.md) | 에이전트 평가는 관리 화면의 평가 메뉴에서 평가 세트로 시작하고 새 worker 프로세스가 평가 실행을 차례로 돌리며, 판정 모델이 쓴 초벌 판정은 사람이 확정한 것만 정답률에 센다 (바뀜: 이력 2026-12-23 "정답률은 모델의 판정으로 세고 사람은 원할 때만 고친다") | accepted | 2026-12-22 |
| [0070](0070-login-server-entries-live-in-the-widget-side-database-edited-on-the-widget-admin-ui-and-the-client-secret-is-sealed-by-the-test-page-server.md) | 로그인 서버 항목은 위젯 쪽 데이터베이스에 두어 운영자가 위젯 관리 화면에서 고치고, 클라이언트 비밀은 위젯 테스트 페이지의 서버가 서명 키에서 끌어낸 열쇠로 암호화한 값만 저장하며, 이 일을 회사 로그인보다 먼저 짓는다 | accepted | 2026-12-22 |
| [0071](0071-public-demo-opens-after-product-0-1-with-every-screen-open-to-the-public-account-and-only-a-guide-page-is-built.md) | 공개 데모는 제품 0.1 판과 실행 상세의 답 미리보기 뒤에 열고, 공개용 배포는 화면을 하나도 막지 않고 공개 계정에 내놓으며, 새로 짓는 것은 공개 데모 안내 페이지 하나다 | accepted | 2026-12-23 |
| [0072](0072-reference-deployment-ships-both-bundles-side-by-side-joined-by-one-inner-network-and-run-by-a-shell-management-command.md) | 통합 배포는 Agent OS와 문서 검색 서버의 배포 파일 묶음을 폴더 둘로 그대로 담아 안쪽 통로 하나로 잇고, 셸 스크립트로 된 관리 명령 하나로 다루며, 문서 검색 서버의 관리자 페이지도 기본으로 밖에 연다 | accepted | 2026-12-24 |
| [0073](0073-product-0-1-ships-by-2027-01-29-with-two-local-models-measured-and-no-pass-mark-after-the-user-approves-the-results.md) | 제품 0.1 판은 2027-01-29까지, 합격 숫자를 정해 두지 않고 로컬 모델 둘을 재서 나온 값을 그대로 적은 뒤 사용자의 승인을 받아 내며, 지원 범위 문서 한 장과 허락 없이는 쓸 수 없다고 적은 라이선스 파일을 함께 싣는다 | accepted | 2026-12-30 |
| [0074](0074-cloud-sessions-pass-the-model-api-key-from-an-environment-variable-to-live-model-tests.md) | 클라우드 세션은 모델 API 키를 환경 변수에 두고, 실제 모델 시험 명령 앞에서 옮겨 담는다 | accepted | 2026-12-30 |
| [0075](0075-answers-appear-while-the-model-writes-them-text-pieces-stay-out-of-the-trace-and-people-can-stop-a-run.md) | 답은 모델이 쓰는 대로 위젯과 관리 화면의 '대화'에 나타나고, 그 글 조각은 이벤트가 아니어서 트레이스에 남기지 않으며, 사람은 진행 중인 실행을 '멈추기' 단추로 끝낼 수 있다 | accepted | 2026-12-30 |
| [0076](0076-mcp-servers-are-untrusted-by-default-their-results-reach-the-model-as-outside-text-and-changed-tool-definitions-wait-for-approval.md) | MCP 서버는 운영자가 서버 파일에 믿는다고 적기 전까지 믿지 않는 서버이고, 그 결과는 바깥 글로 감싸 모델에 넣으며, 도구 정의가 승인된 것과 달라지면 운영자가 승인할 때까지 그 서버를 쓰는 실행이 실패한다 | accepted | 2026-12-31 |
| [0077](0077-one-admin-ui-holds-the-widget-and-document-search-menus-and-the-document-search-server-asks-agent-os-who-is-signed-in.md) | 운영자 계정과 로그인은 Agent OS 하나로 모으고, 위젯 메뉴와 문서 검색 메뉴를 Agent OS 저장소의 관리 화면 하나로 합친다 | accepted | 2026-12-31 |
| [0078](0078-one-postgres-container-is-shared-by-the-three-services-with-a-database-and-an-account-per-service.md) | PostgreSQL 컨테이너 하나를 Agent OS와 위젯 관리 서버와 문서 검색 서버가 함께 쓰고, 그 안에 서비스마다 데이터베이스와 접속 계정을 따로 둔다 | accepted | 2026-12-31 |

ADR을 먼저 확인하는 상황 넷: 스택이나 라이브러리를 바꿀 때, 디렉터리나 층 경계를 바꿀 때, 디스크 형식(매니페스트, 이벤트)을 바꿀 때, 기존 코드가 왜 이렇게 되어 있는지 이해되지 않을 때.
