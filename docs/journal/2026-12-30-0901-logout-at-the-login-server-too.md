# 2026-12-30 로그인 서버에서도 함께 로그아웃한다 (portal-login 티켓 08)

## 받은 말

사람이 직접 친 프롬프트는 이 세션에 없었다. 첫 메시지는 앞 세션이 보낸 지시문이다.

> 다음 작업: .scratch/portal-login/issues/08-logout-at-the-login-server-too.md. 로그인 서버에서도 함께 로그아웃
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 2 중 2
> 시작 프롬프트: /implement .scratch/portal-login/issues/08-logout-at-the-login-server-too.md
> 브랜치: feature/08-logout-at-the-login-server-too
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-29-2131-login-mode-sites-show-the-widget.md의 "다음", .scratch/portal-login/issues/07-expired-login-continues-without-login.md
> 이어받을 상태: 없음
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지

## 한 것

- 새 창의 로그아웃(`windowLogout`)에 명세 "로그아웃" 표의 5, 6, 7줄을 지었다. `oidc.ts`에 `logoutAddress`를 더했고, 설정 문서가 로그아웃 주소를 알리지 않는 갈래의 페이지를 더했다.
- 가짜 로그인 서버에 로그아웃 끝점을 더하고, e2e에 "함께 로그아웃" 항목과 사이트(`together`)와 사례 하나를 더했다.
- `deploy/standalone/README.md` "로그인 서버 등록하기" 차례 6을 지금의 일로 고쳤다.
- 느낌표는 붙이지 않는다. 운영자가 올릴 때 고칠 것이 없고, 돌아오는 주소의 등록은 배포 안내 차례 3이 이미 말한다. 기능 단락은 마지막 티켓(09)의 몫이다.

## 디자인 시스템 웹 편집 확인 (`/sync-design-system 확인`)

판정 `clean`, 결정 `continue`(실행). `read_file`은 거부해 `read_shared_artifact`로 읽었고, 그 출력은 세션 기록 파일에서 스크립트로 꺼냈다. 꺼낸 파일 19개의 바이트 수는 도구 요약의 값과 같았다(스크립트가 찍은 수를 눈으로 대 봤다). 앞의 호출은 `files` 없이 불러 파일 목록 전체가 컨텍스트에 실렸다.

## 셀프 리뷰 (`/code-review`, 고정점 `origin/dev` `885f2de9`, 커밋 0, 파일 12, 미추적 2)

두 축 모두 Critical·Major 없음.

### 명세 축

- Minor, 고침: 로그아웃 주소를 알리지 않는 설정 문서를 기억하지 않았다. 명세 "로그인 흐름"은 쓸 수 있는 답을 기억한다. 시험을 먼저 빨갛게 보고 고쳤다.
- Minor, 고침: `e2e/stack.ts` 머리의 사이트 수와 로그인 서버 항목 수가 옛 값이었다.
- Nit, 남김: 가짜 로그인 서버가 로그아웃 호출을 따로 세지 않는다. e2e는 브라우저의 요청(`watchIdpRequests`)으로 본다.

### 표준 축

- Minor, 고침: `e2e/stack.ts`의 옛 수(위와 같다), 프로브 표 `README.md`의 빠진 줄, 새 변이 표 머리의 대상 설명, `logout.test.ts` 머리의 넓은 문장.
- Nit, 고침: `oidc.ts`의 `end`를 `buildLogoutAddress`로 바꿨다. 다른 사이트 이동 변이의 표지를 좁혔다.
- Nit, 고침: 지문 변이에서 `handler.test.ts`가 진짜 `fetch`로 로그인 서버를 부르게 될 수 있었다(표준 축이 코드를 읽고 짚었다). 그 파일의 `oidc`를 연결 실패 `fetch`로 바꿨고, `logout_mutations.toml` 일곱을 다시 돌려 모두 기대대로였다.
- 남김: `afterLogout`의 실패 갈래 셋이 로그 한 줄과 페이지를 되풀이하는 것("시작"과 같은 모양), `{issuer, clientId}` 타입의 반복.

## 검사

- 서버 시험: `pnpm -C web exec vitest run apps/portal/server` 552개 통과(실행).
- 위젯 테스트 페이지 e2e: 78개 통과(실행, 셀프 리뷰 반영 전).
- 위젯 관리 화면 e2e: 13개 통과(실행).
- 단독 배포 e2e: 42개 통과(실행). 클라우드의 도커 빌드가 프록시 인증서를 믿어야 해서, 스크래치패드의 스크립트로 python·node 밑바탕 이미지에 인증서를 더해 여섯 이미지를 짓고 `AGENT_OS_STANDALONE_NAMESPACE`와 `AGENT_OS_STANDALONE_VERSION`을 주었다. 저장소 파일은 고치지 않았다. 대기열 `standalone-e2e-cloud-build-needs-proxy-ca`의 일이 또 났다(회고에서 셀 것).
- `-m llm_portal`: 클라우드에서 `AGENT_OS_ANTHROPIC_KEY`를 옮겨 담아 돌렸다(ADR 0074). `1 passed, 11437 deselected in 54.56s`, LLM 토큰 합계 6,997(입력 6,925, 출력 72), 트레이스 1개, 모델 호출 2건.
- 변이: `logout_login_server_mutations.toml` 일곱 모두 기대대로 빨강(실행).

## 인계 (커밋 뒤)

이 세션의 제목은 `feature/08-logout-at-the-login-server-too`다. 세션 컨텍스트가 인계 문턱을 넘어 첫 커밋(`a6ec0255`) 뒤에 넘긴다. 그 커밋의 pre-commit은 모두 통과했다(실행).

- 그 뒤 `origin/dev`(`5de29f3`, 문서만 2커밋)를 합쳤다. 충돌은 없었다. `pytest -m repo_docs` 54개, ruff 둘, `tools/sibling_overlap.py`가 통과했다(실행).
- 셀프 리뷰 반영으로 `oidc.ts`를 고친 뒤의 위젯 테스트 페이지 e2e도 78개 통과했다(실행).
- 병합은 사용자에게 먼저 묻는다.

### 남은 단계

1. 티켓 08의 체크박스를 표시하고 `Status: done`, `uv run python tools/plan_table.py`. 07과 09가 열려 있어 `끝` 줄과 기능 단락은 적지 않는다. 검증 칸의 `-m llm_portal`, 위젯 관리 화면 e2e, 단독 배포 e2e는 위 "검사" 절대로 돌았다.
2. PR 직전 리뷰(`/security-review`, `bug-perf-review`), PR(base `dev`), 봇 리뷰, 병합(사용자에게 먼저 묻는다).

### PR 직전 리뷰에 밀 주장 (반영하며 새로 쓴 문장)

- `oidc.ts` 머리: "로그아웃 주소를 알리지 않는 문서도 기억한다."
- `logout.test.ts` 머리: "표의 갈래마다 로그인 서버로 보냈는지와 지운 쿠키를 본다."
- `handler.test.ts`의 `context()`: "이 파일의 시험은 로그인 서버의 답에 기대지 않는다. 부르게 되어도 네트워크를 타지 않고 연결 실패로 끝난다."
- `e2e/stack.ts` 머리: "로그인 서버 항목은 넷이다. 셋은 같은 가짜 로그인 서버를 가리키고(둘은 이름만 다르고 하나는 로그인 서버에서도 함께 로그아웃한다) 하나는 아무도 듣지 않는 포트를 가리킨다."
- `.scratch/portal-login/probes/README.md`의 `logout_login_server_mutations.toml` 줄.

### 회고 때 셀 것

- `standalone-e2e-cloud-build-needs-proxy-ca`: 위 "검사" 절의 일이 또 났다.
- `design-system-artifact-belongs-to-previous-account`: `read_shared_artifact`로 읽은 파일이 컨텍스트에 통째로 실려 세션 컨텍스트가 인계 문턱을 크게 넘었다(크기의 몫은 어림).
- 훅이 막았거나 알린 것: 작업 폴더를 옮기는 `cd`, 큰 heredoc, 파이프 뒤의 판정 명령, 뒤처진 채 푸시.

## 이어받은 세션 (티켓 마감, PR, 병합)

사람이 직접 친 프롬프트는 시작 때 없었다. 첫 메시지는 앞 세션이 보낸 지시문이다.

> 다음 작업: .scratch/portal-login/issues/08-logout-at-the-login-server-too.md. 로그인 서버에서도 함께 로그아웃. 구현과 커밋은 끝났고 티켓 마감, PR, 병합이 남았다
> 다음 단계: 구현
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/08-logout-at-the-login-server-too, git switch feature/08-logout-at-the-login-server-too, git merge --ff-only origin/feature/08-logout-at-the-login-server-too 를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: /implement .scratch/portal-login/issues/08-logout-at-the-login-server-too.md
> 브랜치: feature/08-logout-at-the-login-server-too
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-30-0901-logout-at-the-login-server-too.md의 "인계 (커밋 뒤)"
> 이어받을 상태: 인계: 커밋 뒤. 구현, 셀프 리뷰 반영, 커밋, 푸시까지 했다. 구현을 다시 하지 말고 일지의 "남은 단계"부터 한다.
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

- 티켓 08의 체크박스를 표시하고 `done`으로 바꿨다. 표시하기 전에 항목마다 diff의 코드와 시험 이름을 대 봤다. 검증 칸은 위 "검사" 절의 앞 세션 실행에 기댄다. 상태와 체크박스만 바꾼 커밋이라 `/code-review`는 다시 돌리지 않았다.

## PR 직전 리뷰

CodeRabbit CLI가 이 컨테이너에 없어(`which coderabbit`이 아무것도 내지 않았다) 대체 둘을 돌렸다.

- `/security-review`(범위 `origin/dev...HEAD`): High·Medium 지적 없음. 식별을 맡긴 서브태스크가 코드를 읽기만 했고 시험은 돌리지 않았다. 지적이 없어 오탐 거르기 서브태스크는 띄우지 않았다. `openid-client`가 `http` 로그아웃 주소를 거절하는지는 라이브러리 소스에서 확인하지 않았다(그 주소는 등록한 발급자가 내는 값이다).
- `bug-perf-review`(범위 `origin/dev...HEAD`): Critical·Major 없음, Minor 셋(유효 3, 오탐 3). 셋 다 고쳤다.
  - 로그아웃 주소도 인가 주소도 없는 설정 문서를 기억했다. 명세 "로그인 흐름"은 쓸 수 없는 답을 기억하지 않는다고 적는다. 인가 주소가 있을 때만 기억하게 고쳤고, 시험을 먼저 빨갛게 봤다(vitest, `expected 502 to be 200`).
  - `handler.test.ts`의 `context()` 주석이 "로그인 서버의 답에 기대지 않는다"고 적었지만 같은 파일에 `oidc`를 덮어쓰는 시험이 있었다. 주석을 고쳤다.
  - `oidc.ts` 머리의 "때만 기억한다"와 "알리지 않는 문서도 기억한다"가 어긋났다. 한 뜻으로 고쳤다.
  - 그 서브에이전트가 `createOidc`를 직접 불러 `http` 로그아웃 주소가 `mismatch`가 되는 것을 확인했다(위 `/security-review` 줄의 확인하지 않은 것).
- 고친 뒤 `pnpm -C web exec vitest run apps/portal/server` 553개 통과, `pnpm -C web lint`·`format`·`typecheck` 종료 0.
- 그 반영 커밋의 pre-commit은 모두 통과했다(실행). 파이썬 파일이 없어 ruff 둘은 `Skipped`였고, `origin/dev`(`6adcf065`, 문서 3파일)를 합친 뒤 `pytest -m repo_docs` 54개, ruff 둘, `tools/sibling_overlap.py`를 손으로 돌려 통과했다(실행).
- 변이 `logout_login_server_mutations.toml` 여덟 모두 기대대로 빨강, 기준선 vitest 22건과 playwright 1건 초록(실행).
- 반영 뒤 위젯 테스트 페이지 e2e 78개 통과(실행). `-m llm_portal` `1 passed, 11437 deselected in 38.23s`, LLM 토큰 합계 6,997(입력 6,925, 출력 72), 트레이스 1개, 모델 호출 2건(실행). 컨테이너에 `mcp-server-everything` 2.3.0을 전역에 깔고 돌렸다.
- 위젯 관리 화면 e2e와 단독 배포 e2e는 반영 뒤에 다시 돌리지 않았다. 반영한 것은 로그아웃에서 설정 문서를 기억하는 조건과 주석, 시험이다.

## 인계 (PR 연 뒤)

이 세션의 제목은 `feature/08-logout-at-the-login-server-too`다. PR #850(base `dev`)을 연 뒤 세션 컨텍스트가 인계 문턱을 넘어 넘긴다. 봇 리뷰는 아직 부르지 않았다(`@coderabbitai review` 코멘트 없음).

- 남은 단계: `next-session` `merge.md` 2(봇 회차)부터. 그 뒤 회고(`retro`)와 "다음", 병합.
- 병합은 사용자에게 먼저 묻는다.
- 로컬 모델 시험은 범위(`operations.md` LLM 테스트)의 경로를 고치지 않아 해당하지 않는다(`web/apps/portal`만 고쳤다).
- 사용자에게 묻고 답을 기다리는 질문은 없다. 사용자의 PC에는 붙어 있지 않았다.

### 회고 때 셀 것 (이어받은 세션의 것)

- 변이 전체 실행을 커밋 전에 띄웠다가 도구의 알림과 Stop 훅(커밋하지 않은 변경)을 받고 멈춘 뒤 커밋하고 다시 돌렸다(대기열 359의 알림이 났다).
- 훅이 막은 것: 작업 폴더를 옮기는 `cd`, 40줄 넘는 heredoc, dev에 뒤처진 채 푸시. 파이프 뒤의 판정 명령은 알림을 받았다.

## 이어받은 세션 (봇 회차, 병합)

사람이 직접 친 프롬프트는 시작 때 없었다. 첫 메시지는 앞 세션이 보낸 지시문이다.

> 다음 작업: .scratch/portal-login/issues/08-logout-at-the-login-server-too.md. 로그인 서버에서도 함께 로그아웃. PR #850을 열었고 봇 리뷰와 병합이 남았다
> 다음 단계: PR 반영·병합
> 어디서: 새 세션. (git fetch, switch, merge --ff-only 를 차례로 치는 문장)
> 시작 프롬프트: /implement .scratch/portal-login/issues/08-logout-at-the-login-server-too.md
> 브랜치: feature/08-logout-at-the-login-server-too
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-30-0901-logout-at-the-login-server-too.md의 "인계 (PR 연 뒤)"
> 이어받을 상태: 인계: PR 연 뒤. next-session merge.md 2(봇 회차)부터 한다.
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

- `claude-review` 첫 회차: 지적은 Nit 하나(`oidc.ts` 머리 주석의 겹친 괄호)였고 고쳤다. 세 변이 파일의 `--check`와 `pnpm -C web lint`·`format`·`typecheck`가 통과했다(실행).
- 그 주석을 고치자 계기 훅이 디자인 시스템 웹 편집 확인을 알렸다. 스킬을 불러 읽었고 확인 절차는 돌리지 않았다. 고친 것은 서버 파일의 주석이고, 화면 코드를 더 고치지 않으며, 같은 브랜치의 앞 세션이 `clean`으로 판정했다(위 "디자인 시스템 웹 편집 확인" 절). 화면 코드를 고칠 일이 생기면 그 전에 돌린다.

### 회고 때 셀 것 (봇 회차 세션의 것)

- 웹 편집 확인의 계기 훅이 `web/apps/portal/server`의 주석 수정에도 떴다.
