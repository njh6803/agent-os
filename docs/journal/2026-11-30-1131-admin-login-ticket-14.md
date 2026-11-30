# 2026-11-30 admin-login 티켓 14: 관리 화면용 포트 8443과 배포 안내

브랜치 `feature/14-admin-port-8443-and-deploy-guide`, 티켓 `.scratch/admin-login/issues/14-admin-port-8443-and-deploy-guide.md`. 새 세션(Sonnet 5.5 / high)이 워크트리 `14-admin-port-8443-and-deploy-guide`에서 구현했다. 이 일지는 인계(`커밋 뒤`)로 넘기는 세션이 쓴 앞부분이다. 새 세션이 같은 파일을 이어 쓴다.

## 사용자 프롬프트

붙여 넣은 `next-session` 지시문 하나뿐이다. 원문 그대로 옮긴다(CodeRabbit이 요지만 옮긴 앞 판을 Minor로 짚어 이 PR에서 원문으로 바꿨다).

> 사용자: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/admin-login/issues/14-admin-port-8443-and-deploy-guide.md
>
> 다음 작업: .scratch/admin-login/issues/14-admin-port-8443-and-deploy-guide.md. 관리 화면용 포트 8443을 열고 배포 안내를 8443 기준으로 쓴다(PR 제목에 느낌표). 이 티켓이 기능 계획의 `**끝:**` 줄과 기능 단락을 싣는 마지막 병합이다
> 다음 단계: 구현
> 어디서: 새 세션. 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌고(그 스킬이 사람에게 넘기는 것은 보고만 하고 답을 기다리지 않는다) 그 뒤 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 14-admin-port-8443-and-deploy-guide)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 시작 프롬프트: /implement .scratch/admin-login/issues/14-admin-port-8443-and-deploy-guide.md
> 브랜치: feature/14-admin-port-8443-and-deploy-guide
> 모델: Sonnet 5.5 / high
> 읽을 것: docs/journal/2026-11-28-1131-admin-login-ticket-13.md의 "다음"(13이 둔 `127.0.0.1:3000` 로그인 안내를 8443으로 바꾸는 일과 뒤로 넘긴 일을 본다). 단독 compose는 PR #651(widget-admin-server 04)이 이미 병합돼 있어 그 판 위에서 고친다
> 이어받을 상태: 없음. 다만 일지 "다음"에 ADR 0011·0015 이력 항목(공유 토큰을 걷었다는 것)이 사용자 승인을 기다리는 일로 남아 있다. 이 티켓의 일이 아니다
> 확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
> 이번 요청 범위: PR과 병합까지

선택 화면의 답은 없었다. 사용자의 정정이나 피드백도 없었다.

## 한 것

- `deploy/standalone/proxy/site.conf`: 컨테이너 안 9443을 듣는 관리 화면용 서버 덩이와 `upstream up_admin`(`admin:3000 resolve`)을 더했다. 인증서와 키, TLS 판, HSTS, 본문 상한 1m, `proxy_http_version 1.1`, `Host`, `X-Forwarded-Proto`는 방문자용과 같고, `X-Forwarded-For`와 `X-Real-IP`를 `$remote_addr` 하나로 덮어쓴다. `location /` 하나이고 허용 목록, 버퍼링 지시문, 요청 수 제한을 두지 않는다.
- `compose.yaml`: 프록시가 `"0.0.0.0:443:8443"`, `"0.0.0.0:80:8080"`, `"${AGENT_OS_ADMIN_ADDRESS:-0.0.0.0}:${AGENT_OS_ADMIN_PORT:-8443}:9443"`으로 발행한다. 머리 주석의 `ports` 경고를 넷(443, 80, 관리 화면용 8443, 127.0.0.1의 3000)으로 고쳤고, 호스트의 8443이 컨테이너 안 9443으로 가며 컨테이너 안 8443은 방문자용이라는 것을 적었다.
- `.env.example`: 새 환경 변수 다섯(`AGENT_OS_ADMIN_ADDRESS`, `AGENT_OS_ADMIN_PORT`, 유지 시간 셋)을 주석으로 기본값과 함께 더했다.
- `deploy/standalone/README.md`: 4절 첫 계정과 로그인을 `https://<이름>:8443/`으로 바꾸고, 8443이 기본으로 인터넷에 열린다는 것과 방화벽 권고, `AGENT_OS_ADMIN_ADDRESS=127.0.0.1`과 `ssh -L 8443:127.0.0.1:8443`으로 닫는 법(hosts 파일 줄 포함), 로그인 유지 시간 세 변수의 표(범위·기본값·어기면 종료 코드 2), 로그인 기록 주소의 한계 둘을 적었다. 7절 `ports` 경고도 넷으로 맞췄다.
- 시험: `tests/tools/test_deploy_guide.py`에 필수 낱말과 프록시 관리 화면용 덩이의 줄 고정(변이식 시험), compose 발행 고정, 유지 시간 표의 범위·기본값이 제품 상수와 같은지 보는 시험을 더했다. `web/packages/e2e-standalone/e2e/`는 `ADMIN_ORIGIN`을 `https://127.0.0.1:8443`으로 옮기고(인증서 SAN에 그 주소가 있다), 8443에서 브라우저로 로그인해 플러그인 목록을 읽고 모델 없는 에이전트의 스트림을 받는 시험, 로그인 기록의 접속 주소가 지어 보낸 `X-Forwarded-For`가 아닌 것을 보는 시험, 방문자용 443의 관리 경로 404, 발행 포트 넷(8443은 `0.0.0.0`)을 더했다.
- `CLAUDE.md`: 단독 배포 e2e의 포트 괄호에 8443을 더했다(`writing-for-agents`를 먼저 불렀다).
- 릴리스 노트: 새 `docs/release-notes/upgrade/admin-port.md`(방화벽을 먼저 보라는 안내, 닫는 법, 두 파일 교체 순서, 환경 변수 다섯과 기본값), `upgrade/remove-shared-tokens.md` 3단계의 로그인 주소를 8443으로 고침, 기능 단락 `features/admin-login.md`.
- 기능을 닫는 일: 티켓을 done으로 닫고, `.scratch/admin-login/plan.md`에 `**끝:** 2026-11-30`을 적고 `tools/plan_table.py`를 돌려 `.scratch/plan.md`를 갱신했다.

## 이 세션이 번복하거나 정한 것

- 로그인 기록 e2e는 `operator_login_records`의 `login_succeeded` 가장 나중 줄의 `address`를 읽어 지어 보낸 주소가 아님과 IP 모양만 본다. nginx가 실제로 본 주소와 같은지는 Docker 관문 주소가 환경마다 달라 보지 않았다(아래 셀프 리뷰의 "남긴 것" 첫 항목과 같다).
- 로그인 응답은 200이 아니라 204다(처음 시험이 200으로 단언해 빨강이었고 고쳤다). 스트림 시험은 위젯 테스트 페이지의 `echoed()`가 아니라 실행 시작 이벤트의 `request`와 `requesting_account`, 끝 이벤트의 `output`(`chars:<글자 수>`)을 본다.
- https 주소의 요청 컨텍스트는 `Secure` 쿠키를 저장하므로, 쿠키 없는 401 확인은 로그인하기 전에 보낸다(리뷰가 짚었고 `login.ts`의 낡은 머리 주석도 고쳤다).
- ADR 0011·0015 이력 항목은 사용자 승인이 필요해 이 PR에 넣지 않았다(이전 일지의 "다음"이 가리키는 일이다).
- `llm`·`llm_widget`·`llm_portal`·로컬 모델 시험은 치지 않았다. 이 변경은 `deploy/`, e2e 하네스, 지침 한 줄, 문서이고 위젯·api-client의 위젯 몫·서버 최종 사용자 경로·병합 조건의 LLM 범위를 건드리지 않았다.

## 검증 결과(셀프 리뷰 반영 뒤, 이 세션이 직접 친 명령의 결과)

- `uv run ruff check .`와 `uv run ruff format --check .` 통과.
- `uv run python tools/run_checks.py`: check-ticket, check-notes, lint-imports, zizmor, check-instructions, check-type-escapes, pyright 둘, run-hooks, web-verify 통과. pytest는 8958개 통과에 1개 실패였다. 실패는 `tests/tools/test_hook_push_behind_main.py::test_dev의_유무를_조회하다_시간을_넘기면_재지_않는다`로 이 변경이 건드리지 않은 파일의 시간 제한 시험이고, 부하가 걸린 러너에서 났으며 그 시험만 따로 돌리면 2개 모두 통과했다(188초). 그 뒤 pre-commit이 같은 검사를 한 번 더 돌았고 커밋이 통과했다.
- `pnpm -C web verify` 통과(셀프 리뷰 반영 전). 반영 뒤에는 e2e 패키지에서 `tsc --noEmit`, `prettier --check`, `eslint`를 따로 쳐 통과했고 러너의 web-verify도 통과했다.
- `pnpm -C web/packages/e2e-standalone exec playwright test`: 처음에 21건 통과 2건 실패(위 두 단언 잘못)였고, 고친 뒤 다시 쳐 전부 통과했다(Docker 29.9.2, 호스트 80·443·3000·8443이 비어 있었다).
- `uv run python tools/check_notes.py` 통과.

## 셀프 리뷰(`/code-review`, 표준 축과 명세 축 서브에이전트 둘)

범위: 기준 `9a80339e78124ed53bff06a1b6a8b465ae6534b0`(origin/dev와의 merge-base), 파일 12개 수정과 미추적 2개(`features/admin-login.md`, `upgrade/admin-port.md`), 커밋 0개. 표준 축은 sonnet·high였다.

고친 것:
- 명세 축 Major: `AGENT_OS_LOGIN_IDLE_MINUTES`를 480보다 크게 주고 총 시간을 비워 두면 `serve`가 종료 코드 2로 끝난다. `read_login_durations({'AGENT_OS_LOGIN_IDLE_MINUTES': '600'})`로 직접 재현했다. 안내(4절 로그인 유지 시간)와 업그레이드 노트에 "쉬는 시간을 480분보다 길게 잡을 때는 총 시간도 함께 올려야 한다"를 더했다.
- 표준 축 Major 후보: https 주소에서는 요청 컨텍스트가 쿠키를 저장해 "쿠키 없는 401" 단언이 200이 될 수 있다. 쿠키 없는 요청을 로그인보다 앞에 두고 `login.ts` 머리 주석을 고쳤다.
- 안내의 "방문자용 443에서는 관리 화면의 경로가 모두 404" 문장이 `location = /`(위젯 테스트 페이지)와 어긋난다는 하드 위반을 "로그인 화면(`/login`)과 관리 API(`/api/...`) 경로가 404"로 좁혔다.
- `compose.yaml` 14행의 "443과 80이 IPv4에만" 문장에 8443도 같은 식으로 IPv4에만 발행한다는 것을 더했다. `.env.example`의 안내 절 이름 인용을 "관리 화면용 포트 좁히기와 닫기"로 고쳤다. `remove-shared-tokens.md` 3단계의 로그인 주소를 8443으로 고쳤다.
- 시험: 헤더 주석 시험의 이름을 하는 일에 맞췄고, 유지 시간 시험이 표의 행에서 변수마다 범위와 기본값을 읽게 했으며 안내와 무관한 두 줄을 걷었다. 줄 하나가 빠진 프록시 시험의 분기를 별도 시험으로 가르고, `X-Forwarded-For`가 두 줄이면 잡는 시험과 판정을 더했다. `request_text`를 `requestText`로 고쳤다. 업그레이드 노트 4단계의 모호한 문장을 풀어 썼다.

남긴 것과 이유:
- 로그인 기록 e2e가 nginx가 본 주소와 같은지까지 보지 않는다(Docker Desktop과 리눅스에서 관문 주소가 다르다). 강도 문제이고 범위 문제가 아니다.
- 스트림 시험이 `run.text()`로 끝까지 받은 뒤 보므로 버퍼링을 끄는 지시문이 없다는 `site.conf` 주석의 근거(`X-Accel-Buffering`)를 못 잡는다. 그 머리는 `tests/channel/http/test_router.py:676`이 serve 쪽에서 확인한다.
- `site.conf`의 관리 화면용 덩이가 인증서·TLS·HSTS·1m를 방문자용과 되풀이한다. nginx 설정의 특성이고 시험이 같다고 고정한다.
- 한 e2e 시험이 로그인 화면·목록·스트림 셋을 함께 잰다.

반영으로 새로 쓴 사실 문장(PR 직전 `bug-perf-review`에 밀 주장으로 넘긴다):
- "쉬는 시간을 총 시간의 기본값(480분)보다 길게 잡으려면 총 시간도 함께 올려야 합니다. 총 시간을 비워 두면 기본값 480이 쉬는 시간 이상이라는 조건에 걸려 `serve`가 뜨지 않습니다."
- "방문자용 443에서는 관리 화면의 로그인 화면(`/login`)과 관리 API(`/api/...`) 경로가 404입니다."
- "다시 만들어진 프록시가 새 `proxy/site.conf`를 읽으므로 프록시를 따로 다시 시작하지 않아도 됩니다."
- 업그레이드 노트의 환경 변수 표와 `site.conf`·`compose.yaml` 주석의 "관리 화면용 8443도 같은 식으로 IPv4 주소에만 발행한다".

## 지금 상태

커밋 `f2665ff5d`(`feat!: 관리 화면용 포트 8443을 열고 배포 안내를 8443 기준으로 쓴다 (admin-login 14)`)까지 했고 아직 푸시하지 않았다. 열린 PR이 없다. 남은 단계: 푸시, PR 열기(제목에 느낌표, 본문 끝에 Claude Code 줄, 업그레이드 노트를 본문에 적는다), PR 직전 리뷰(`coderabbit-review` 또는 `bug-perf-review`와 `/security-review`. 방법은 `docs/constitution/operations.md` 리뷰 파이프라인), `merge.md` 2(봇 회차)와 병합("워크트리에서 병합할 때"), 병합 뒤 일지의 "다음"과 회고. 열린 PR #666(widget-image 티켓 03)이 같은 파일(`README.md`, `compose.yaml`, `test_deploy_guide.py`, `deployment.e2e.ts`, `env.ts`, `.scratch/plan.md`)을 고치므로 나중에 병합하는 쪽이 충돌을 푼다. 이 브랜치가 먼저 병합되면 PR #666의 세션이 푼다.

인계 줄: 인계(커밋 뒤)로 제목을 `feature/14-admin-port-8443-and-deploy-guide (인계함)`으로 바꾸고 워크트리 잠금을 풀었다.
open-session을 부른다 2026-11-30T02:32Z
인계 못함 커밋 뒤: open_session.ps1 호출이 자동 모드 분류기에 거부되어(Unsanctioned Communication) 새 세션을 열지 못했다. 제목을 되돌리고 이 세션에서 푸시부터 잇는다. 워크트리 잠금은 풀린 채다.

## PR 직전 리뷰(CodeRabbit CLI 0.7.5)

`coderabbit-review` 서브에이전트가 `coderabbit review --agent --include-untracked --base origin/dev`를 돌렸다. 종료 코드 0, `review_completed`, 파일 17개, 지적 3건. `auth status`가 `Plan: Free`와 `Seat: not assigned`였지만 리뷰는 끝까지 돌아 CLI 축은 유효했다(대체 둘은 돌리지 않았다). 서브에이전트가 Playwright 쿠키 저장을 재는 임시 탐침을 직접 돌렸고(https 주소에서 `Secure`·`__Host-` 쿠키가 다음 요청에 실렸고 http에서는 실리지 않았다) 나머지는 코드를 읽었다. docker e2e와 pytest는 돌리지 않았다.

- 유효(Major): "방화벽에서 8443을 좁히라"는 안내가 Docker 발행 포트는 서버 안의 ufw·firewalld 일반 규칙을 거치지 않을 수 있다는 것을 말하지 않는다. 고쳤다. 안내 4절, 업그레이드 노트 첫 문단, `.env.example`에 "서버 밖의 방화벽이나 `DOCKER-USER` 규칙을 쓰고 다른 호스트에서 8443이 거절되는지 확인한다"를 더했고, "이 안내에서 재 보지 않았다"고 적었다. 근거는 서브에이전트의 일반 지식 서술과 CodeRabbit 지적이고 이 세션이 Docker 문서를 다시 읽거나 재지 않았다.
- 유효(Minor): `프록시의_관리_화면용_리스너_문제`가 줄을 집합으로 모아 똑같은 `X-Forwarded-For` 줄 둘이 하나로 합쳐졌다. 리스트로 바꾸고 변이 시험을 둘로 늘렸다(`$proxy_add_x_forwarded_for` 줄 하나 더, 똑같은 줄 하나 더). 시험 84개 통과, ruff·pyright 통과(`uv run pytest -q tests/tools/test_deploy_guide.py`).
- 오탐: 관리 화면용 덩이의 `proxy_set_header Host $host;`가 요청 출처 검사와 어긋나 18443에서 로그인이 거절될 수 있다는 지적. 요청 출처 검사는 `Sec-Fetch-Site`와 `Origin`의 있고 없음만 보고 포트를 견주지 않는다(`.claude/rules/http.md`, 명세 249행). 바꾼 포트에서 로그인하는 시험은 없고 그 근거는 코드와 명세를 읽은 것이다. 고칠 것 없음.
- 문장 풀이(Minor): "기본값 480이 쉬는 시간 이상이라는 조건에 걸려"가 방향이 모호하다는 지적을 받아 "총 시간은 쉬는 시간 이상이어야 하는데, 총 시간을 비워 두면 기본값 480이 그보다 작아져"로 고쳤다(안내와 업그레이드 노트).
- 7절 "443과 80과 8443이 IPv4에만 열려야 접속 주소별 요청 한도와 로그인 기록의 주소가 맞게 섭니다"에서 8443에는 요청 한도가 없다는 지적을 받아 "443과 80이 IPv4에만 열려야 접속 주소별 요청 한도가 맞게 서고, 8443도 같은 식으로 IPv4 주소에만 연다"로 줄였다. 8443의 IPv6 경로는 재지 않았다.
- 남긴 것(Minor): 로그인 기록 e2e가 프록시가 본 실제 주소와 같은지는 단언하지 않는다. 스트림이 조각조각 흐르는지(버퍼링 없음)는 e2e가 재지 않고 `X-Accel-Buffering`을 serve 쪽 시험이 본다. `AGENT_OS_ADMIN_ADDRESS`에 IPv6 주소를 넣으면 "IPv4에만" 문장이 깨지지만 문서는 `127.0.0.1`만 안내한다. 안내의 "Docker Desktop에서는 모든 접속 주소가 도커의 관문 주소 하나로 보인다"는 명세(`spec.md:447`)가 쟀다고 적은 것이고 이 세션이 다시 재지 않았다.

## 봇 회차

PR #668의 머리 `648c5cc6a`에서 `tools/wait_ci.py 668`이 "모두 통과"로 끝났고 CodeRabbit도 Finished였다. claude-review는 지적 없음이었다. CodeRabbit이 이 일지에 Minor 하나를 남겼다("사용자 프롬프트의 원문을 기록해 주세요"). 맞는 지적이다. 위 "사용자 프롬프트" 절이 앞 판에서는 "원문은 길어 요지만 옮긴다"며 줄여 적었고, `CLAUDE.md` 지도의 `docs/journal/` 행이 사용자 프롬프트 원문 포함을 요구한다. 원문(1,235자)을 이전 대화 기록에서 뽑아 그대로 옮겼다. 이 회차 하나뿐이고 그 밖의 지적은 없었다.

## 회고

- 후보 6개: 승인 2(둘 다 회차로 세는 것), 기각 4, 넘김 0. 넘긴 것이 없어 사용자에게 묻지 않았다. 만료할 항목은 `uv run python tools/queue_open_rows.py`에서 없음이었다.
- 승인 1(23회차): 인계 열기를 자동 모드 분류기가 거부했다. 새 세션을 열려고 `open_session.ps1`을 부른 PowerShell 호출이 "Unsanctioned Communication"으로 거부되어, 우회하지 않고 제목을 되돌린 뒤 `인계 못함 커밋 뒤`를 일지에 적고 이 세션에서 이었다. 회차로 세는 것(4단계: 열린 항목이 이미 처방한 사건)이라 `open-session-send-denied-despite-allow-rule`의 승인 줄에 23회차를 더했다. 그 호출이 허용 규칙과 글자까지 맞았는지는 이번에도 재 보지 않았다.
- 승인 2(새 항목 1회차): 일지의 사용자 프롬프트를 요지로 줄여 적어 CodeRabbit이 Minor로 짚었다. 구현 때 실리는 지침(`CLAUDE.md` 지도의 `docs/journal/` 행, 사용자 프롬프트 원문 포함)을 어겨 리뷰가 잡은 사건이라 회차로 센다. 같은 일을 다룬 항목은 `--search 사용자.프롬프트`와 `--search 프롬프트.원문`으로 찾았으나 없었다(맞은 하나는 훅 입력의 일이라 다른 일이다). 새 항목 `journal-prompt-condensed-not-verbatim`을 1회차로 썼다. 처방은 검사지만 줄였는지를 글자로 가르는 길이 거짓 양성이 많을 듯해 다섯 번째에서 본다.
- 기각 1: 전체 검사에서 `tests/tools/test_hook_push_behind_main.py`의 시간 제한 시험 하나가 부하로 빨갰다가 혼자 돌리자 통과했다. 부하에서 시간 시험이 빨개지는 종류는 0306이 받아들인다고 닫았고, 새 사례는 잇지 않고 일지에만 적는다(5단계 "여러 곳에서 나는 같은 결함").
- 기각 2: 새 e2e 단언 둘이 틀렸다(로그인 응답은 200이 아니라 204였고, 스트림 글자는 위젯 테스트 페이지의 `echoed()`로 볼 수 없었다). 단독 배포 e2e가 그 자리에서 빨갛게 잡았다.
- 기각 3: 병합한 #666 때문에 `.scratch/plan.md`에서 충돌이 났다. 문서화된 길(origin/dev 파일을 받고 `plan_table.py`로 다시 만든다)로 풀렸고 도구가 맞게 돌았다.
- 기각 4: `tidy-checkouts`가 휴지통의 일부(`node.exe`·`esbuild.exe`가 쥔 항목)를 지우지 못했다. 도구가 그 이유와 프로세스를 이미 알렸고 다음 정리가 다시 비운다.

## 다음

- admin-login 기능은 이 PR(#668)의 병합으로 끝난다(`**끝:** 2026-11-30`, 기능 단락 `docs/release-notes/features/admin-login.md`). 병합 뒤 `merge.md`의 "출시 PR"에 따라 dev에서 main으로 올리는 출시 PR을 열지 판단한다. 계기는 `git log origin/main..origin/dev -G'^\*\*끝:\*\*' --format='%h %s' -- '.scratch/*/plan.md'`이고, 이 변경이 그 계기를 채운다.
- 사용자 승인을 기다리는 일(이 티켓의 일이 아니다): ADR 0011(`admin-api-is-fail-closed`)과 ADR 0015(`http-channel-has-its-own-token`)에 공유 토큰이 걷혔다는 이력 항목을 더하는 일이다. `CLAUDE.md` 작업 규약 5대로 초안을 보여 주고 승인을 받는다.
- 뒤로 넘긴 일(재지 않은 것): Docker 발행 포트가 서버 안 ufw·firewalld의 일반 규칙을 거치지 않는지는 재지 않았다(안내가 그렇게 적는다). 실제 `docker compose up`으로 옛 묶음에서 새 묶음으로 올라가는 경로를 재 보지 않았다. 로그인 기록 e2e는 프록시가 본 실제 주소와의 일치를 단언하지 않는다. 8443의 IPv6 경로와 `AGENT_OS_ADMIN_ADDRESS`에 IPv6 주소를 넣는 경우도 재지 않았다.
- 대기열: `open-session-send-denied-despite-allow-rule`이 23회차이고(chore 계기 몫이다), 새 항목 `journal-prompt-condensed-not-verbatim`이 1회차다.
- tidy-checkouts가 이 세션 시작 때 휴지통의 일부(`node.exe`·`esbuild.exe`가 쥔 항목)를 지우지 못하고 남겼다. 쥔 프로세스가 끝난 뒤의 정리가 다시 비운다.
