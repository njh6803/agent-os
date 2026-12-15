# 2026-12-15 (22:15) 위젯 테스트 페이지에 운영자 문을 낸다 (portal-admin 티켓 13)

브랜치 `feature/13-test-page-operator-door`, 워크트리 `.claude/worktrees/13-test-page-operator-door`. 모델 Sonnet 5.5 / high. 나란히 도는 세션 셋 가운데 셋째다(형제는 04와 14).

## 사용자 프롬프트

지시문으로 연 세션이다. 사용자가 붙여 넣은 지시문의 요지는 아래와 같다.

> 사용자: /implement .scratch/portal-admin/issues/13-test-page-operator-door.md

범위는 "PR과 병합까지"다. 병합은 워크트리 사본의 `next-session` `merge.md`의 "워크트리에서 병합할 때"를 Read로 열어 따른다. 사용자의 정정이나 방향 전환은 없었다.

## 한 일

- 서버: `server/agent-os.ts`(Agent OS의 `/auth/me`와 `/auth/refresh`를 부르는 얇은 층, 제한 시간 2초, 쿠키 항아리 없음), `server/handler.ts`(`/portal/me`, `/portal/refresh`, 사이트 끝점의 차례를 정규식 매치, 모든 POST의 출처 검사(PR 직전 CodeRabbit 리뷰 뒤에 익명 사이트만에서 넓혔다, 아래), 로그인 질문, 사이트 없음, 로그인 사이트, 메서드, 처리의 순서로 정함), `server/serve.ts`(`Set-Cookie`를 줄마다 그대로 되돌림, 처리기가 거부해도 500). `web/packages/api-client`에 `createLoginClient`를 더했다.
- 설정: `server/config.ts`가 판 "3"과 `agent_os_url`(필수), `admin_url`(선택, 기본은 공개 출처의 호스트에 :8443)을 받는다. 판 "2"는 고치는 방법과 함께 거절한다.
- 페이지: `server/page.ts`가 사이트 값 없이 숨은 띠·문(가/나/다)·사이트 화면을 내고, `browser/portal.ts`가 "들어온 사람"을 물어 화면을 가른다. 401이면 갱신을 하나만 나눠 쓰고, 갱신이 받아졌을 때만 한 번 다시 보낸다.
- 단독 배포: `deploy/standalone/portal/portal.toml`과 `README.md`를 판 "3"으로 고쳤고, e2e의 설정 짓기(`files.ts`)도 판 "3"과 `agent_os_url`로 올렸다.
- 문서: `docs/constitution/operations.md`의 `llm_portal` 흐름에 운영자 입장 단계를 적었고, 릴리스 노트 `docs/release-notes/upgrade/portal-operator-door.md`를 썼다. PR 제목에는 `!`를 붙인다.

## 고친 것과 번복한 것

- 단독 배포 e2e가 이미지의 진짜 결함을 찾았다. 위젯 테스트 페이지 이미지(`deploy/images/portal.Dockerfile`)가 `packages/api-client`를 담지 않아 컨테이너가 `ERR_MODULE_NOT_FOUND`로 종료 코드 1을 내며 계속 재시작했다. `COPY packages/api-client packages/api-client`를 더했다. 포털 e2e와 단위 시험은 작업공간에서 도므로 이 결함을 보지 못했다.
- 같은 e2e에서 안내의 명령으로 `serve`를 다시 띄운 직후 로그인을 다시 하다 500을 받았다. 로그인은 다시 띄우기 전에 한 번만 하고 쿠키를 재사용하며, 새 화면을 열기 전에 `/portal/me`가 200일 때까지 기다리게 했다.
- 포털 e2e의 동시 401 사례는 위젯이 토큰을 기다리는 동안 다시 묻지 않아 둘째 요청이 생기지 않았다. 셀렉트로 다른 사이트를 골라 새 위젯이 토큰을 묻게 하고, 갱신은 401이 둘 닿을 때까지 붙들어 두는 모양으로 바꿨다.
- 사이트가 하나일 때 "라벨과 셀렉트가 없다"를 세던 사례는 띠가 늘 문서에 남으므로 "보이지 않는다"(`toBeHidden`)로 바꿨다. 보는 것(사용자에게 안 보인다)은 같다.
- 린트가 불리언 매개변수 둘을 걸었다(`setChecking`, `serverUrlOf`). 함수를 둘로 나눴다.
- 판정자가 걸 `as`와 꺾쇠 타입 단언을 sed로 넣었다가 알아채고 바로 타입 선언 상수로 바꿨다.

## 확인한 것

아래는 이 PC에서 손으로 친 명령의 결과다.

- 위젯 테스트 페이지 e2e(`pnpm -C web/apps/portal exec playwright test`): 첫 실행 51건 가운데 49 통과, 2 실패(위 동시 401, 사이트 하나). 고친 뒤 그 둘을 다시 쳐 통과했다.
- `uv run --env-file ../../../.env pytest -m llm_portal`: 1 통과(530.69초). `LLM 토큰 합계 6,997(입력 6,925, 출력 72). 트레이스 1개, 모델 호출 2건.`
- 단독 배포 e2e(`pnpm -C web/packages/e2e-standalone exec playwright test`): 첫 실행은 이미지 빌드가 제한 시간(15분)을 넘겨 끝났다(의존성 설치가 8분 넘게 걸렸다. 테스트 실패가 아니다). 둘째 실행은 포털 이미지 결함으로 `docker compose up`이 실패했다. 이미지를 고친 셋째 실행에서 33건 가운데 32 통과, 1 실패(안내의 명령으로 다시 띄우는 사례, 위 로그인 500)였다. 그 사례를 고쳐 다시 치니 통과했다(21.6초). 고친 뒤의 전체 33건을 한 번에 다시 치지는 않았다.
- `uv run ruff check .`, `ruff format --check .`: 통과. `uv run pyright`: 0 오류. `uv run lint-imports`: 9 계약 모두 유지.
- `pnpm -C web verify`: 첫 두 번은 린트와 prettier에서 빨개 고쳤다. 셋째에서 Vitest 224 파일, 4314 통과 1 건너뜀, `check:tsconfig`까지 통과했다.
- `uv run pytest tests/tools/test_deploy_guide.py`: 84 통과.
- `uv run python tools/run_checks.py`: 종료 0. check-ticket, check-notes, lint-imports, zizmor, check-instructions, check-type-escapes, pyright 둘, run-hooks, web-verify(600초), pytest(872초)가 모두 `Passed`였다.
- 변이 시험(`tools/mutate.py`, 표는 세션 스크래치패드의 `portal_door_mutations.toml`이고 커밋하지 않았다): 변이 넷(출처 규칙에서 `Origin` 검사 빼기, 갱신의 `Set-Cookie`를 첫 줄만 되돌리기, 로그인 쿠키 밖의 쿠키도 전하기, 거절 때 `Set-Cookie` 버리기)이 모두 기대대로 빨갰다. 기준선은 `handler.test.ts` 66 통과, `agent-os.test.ts`와 합쳐 80 통과였다.

## 인계

컨텍스트가 인계 문턱(20만 토큰)을 넘은 채 `셀프 리뷰 직전` 경계에 와서 같은 브랜치·워크트리의 새 세션에 넘긴다. 커밋하지 않은 변경이 워크트리에 있다. 지시문 파일은 세션 스크래치패드의 `handoff-13-test-page-operator-door.txt`다. 지시문의 요지는 아래와 같다.

- 다음 단계는 구현(셀프 리뷰 `/code-review origin/dev`부터), 모델은 Sonnet 5.5 / high, 범위는 PR과 병합까지다.
- 이어받을 상태: `인계: 셀프 리뷰 직전`. 헌법 판은 3.1.23으로 올렸다(형제 04가 3.1.22를 쥐고 있다). 변이 표는 스크래치패드 파일이라 커밋하지 않았다. 단독 배포 e2e는 고친 뒤 전체 33건을 한 번에 다시 치지 않았다. origin/dev는 #724(티켓 02 기록)로 앞섰고 겹치는 파일은 없다. PR 제목은 `feat!:`로 시작한다.
- 선행 조건: 주 체크아웃 미갱신(루트는 dev). 병합은 이 워크트리 사본의 `next-session` `merge.md`의 "워크트리에서 병합할 때"를 Read로 열어 따른다.

이 세션의 지금 제목은 `feature/13-test-page-operator-door`였다(인계 때 `(인계함)`을 붙인다).

open-session을 부른다 2026-12-15T13:41:25Z

## 이어받은 세션: 셀프 리뷰

이 절은 인계받은 새 세션(같은 브랜치, 같은 워크트리)이 쓴다. 사용자 프롬프트는 지시문 그대로이고 정정은 없었다. 디자인 시스템 웹 편집 확인(`sync-design-system 확인`)은 `clean`이라 찾은 것이 없었다.

범위: 기준 `d0267061`(origin/dev와의 merge-base), 43개 파일 변경(+1997 -524), 커밋 0, 미추적 7개. 표준 축은 sonnet·high, 명세 축은 세션 모델.

### 명세 축 보고

- Major 1: `tokenProviderOf`가 확인하지 못함(503, 닿지 못함, 갱신 503)을 받으면 `leave`로 화면까지 문의 (다)로 바꿨다. 티켓은 토큰 함수가 끝점이 답하지 못한 것으로 끝나고, 들어온 사람의 확인은 문의 (다)로 간다고 적는다. e2e 사례가 그 어긋남을 고정하고 있었다.
- 빠진 것(부분 구현): e2e가 "들어온 사람"과 토큰에 401을 한 번씩 돌려주고 갱신이 하나인지 세는 한 사례가 없다. 갱신 503 회차에서 "들어온 사람" 쪽 재전송 없음을 세지 않았다. 첫 로드에서 갱신까지 거절된 방문자는 (나)가 아니라 (가)를 본다.
- 범위 추가(가벼움): 열 사이트가 없을 때의 안내(`EMPTY_*`), 고지 확인의 `Sec-Fetch-Site` 검사. 이미지 Dockerfile과 `.ts` 확장자 import는 단독 배포 e2e가 찾은 결함의 수정이라 정당하다.
- Minor: `/portal/me`와 `/portal/refresh`에 요청 한도가 없다. `config.test.ts` 제목이 "적은 그대로"인데 끝 슬래시를 뗀다.

### 표준 축 보고

Critical과 Major는 없었다. Minor: (1) `e2e/stack.ts` 주석이 없는 `e2e/operator.ts`를 가리킨다. (2) `serverUrl`이 `http:agent.example`, 앞 공백, `?`·`#`만 붙은 주소를 받는다. (3) "문", "들어온 사람", "로그인 시간"이 `CONTEXT.md`에 없다. (4) 오래된 브라우저(`Sec-Fetch-Site`가 없고 `Origin`이 있는 POST)가 토큰에서 거절되는 것을 릴리스 노트가 적지 않았다. (5) `api-client`를 건드렸는데 관리 화면 e2e가 일지에 없다. (6) 헌법 판이 3.1.21에서 3.1.23으로 건너뛴다. 판단 항목: `check()`의 중첩 삼항, `fetchSiteAllows`와 `sameOriginAsAgentOs`의 이름이 비슷한 것, "관리 화면 호스트 일치" 규칙이 세 문서에 있고 코드가 검사하지 않는 것.

### 판정과 반영

고친 것:
- 명세 Major: 토큰 함수는 확인하지 못함에서 화면을 바꾸지 않고 던지기만 한다. 로그인 시간이 끝난 경우(갱신 거절)에만 문의 (나)로 나간다(`browser/portal.ts`의 `leaveSignedOut`). 기존 e2e 사례를 둘로 나눴다. "들어온 사람" 401 + 갱신 503은 문의 (다)이고 재전송이 없다. 토큰 401 + 갱신 503은 화면이 문으로 바뀌지 않고 재전송이 없다.
- `e2e/stack.ts` 주석을 `e2e/fixtures.ts`의 `signIn`으로 고쳤다.
- `serverUrl`이 글자 그대로 `http://`나 `https://`로 시작하고 공백과 `?`·`#`가 없는 꼴만 받는다. 시험 사례 넷(`?`만, `#`만, 슬래시 없음, 앞 공백)을 더했다.
- 릴리스 노트에 오래된 브라우저 한 문단을 더했다.

남긴 것과 이유:
- "문"·"들어온 사람" 용어집 등재: 명세 `.scratch/portal-admin/spec.md`와 ADR 0065가 쓰는 말이고 티켓 문구와 같아 이 PR에서 바꾸지 않는다. 용어집 정리는 domain-modeling의 몫이라 retro 후보로 둔다. "로그인 시간"은 디자인과 명세의 문구다.
- 첫 로드에서 갱신 거절이 (가)로 보이는 것: 서버가 쿠키 없음과 만료를 가르지 못하고, 티켓의 (나)는 갱신이 거절된 흐름(한 번 들어온 뒤)을 말한다고 읽었다. 판단 항목으로 남긴다.
- "들어온 사람"과 토큰이 한 갱신을 함께 기다리는 e2e: 위젯은 "들어온 사람"이 열린 뒤에야 마운트되어 두 요청이 같은 갱신을 기다릴 수 없다. 갱신 공유는 토큰 요청 둘 사례가, "들어온 사람" 재전송은 앞의 사례가 본다.
- 프록시 요청 한도(`/portal/me`, `/portal/refresh`): 티켓이 요구하지 않았다. 후속 후보로 둔다.
- 판 번호 3.1.22 줄: 형제 04가 쓴다. 커밋 직전 `sibling_overlap`으로 다시 본다.
- `MOVE_HINT`의 "위젯 관리 화면이 아직 없어" 문장: 티켓은 문체만 따르라고 했고, 15가 판 "4"와 함께 고친다.

### 다시 돌린 것(이 세션이 손으로 친 명령의 결과)

- `pnpm -C web/apps/portal exec playwright test`: 반영 직후 52건 통과(2.4분), `api-client` 입구를 바꾼 뒤 다시 쳐 52건 통과(1.3분).
- `pnpm -C web/packages/e2e-standalone exec playwright test`: 33건을 한 번에 쳐 모두 통과(14.7분). 앞 세션이 남긴, 고친 뒤 전체를 한 번에 다시 치지 않은 공백이 닫혔다.
- `pnpm -C web/apps/portal exec vitest run server`: 286건 통과. `uv run ruff check .`와 `ruff format --check .`: 통과.
- `uv run python tools/run_checks.py`: 전부 통과. 다만 첫 커밋 시도에서 pre-commit의 변이 표 검사(`--staged`)가 원문 아홉 곳이 사라졌다며 막았다. 코드 변경으로 원문이 바뀐 변이를 새 코드에 맞춰 고쳤다. `acknowledge`(토큰·확인 끝점 경로의 원문 둘), `endpoints`(Origin 둘, no-store), `page_and_static`(JSON 꺾쇠와 h1 이름 변이는 시험이 그 자리를 보지 않게 되어 삭제하고, 앰퍼샌드 변이는 시험이 실제로 보는 `<` 이스케이프 변이로 바꿈), `site_switching`(토큰 함수의 인자 하나, 사이트 하나일 때의 띠 숨김이 서버에서 페이지 스크립트로 옮겨 감). 네 표 모두 `--check`에서 원문이 한 번씩 있고, 바뀐 변이 여덟(`acknowledge` 1·3, `endpoints` 1·2·17, `page_and_static` 14, `site_switching` 4·9)을 돌려 모두 기대한 빨강과 표지를 봤다. `page_and_static` 14와 `site_switching` 9는 `expect_output`을 실제 실패 출력의 문구로 새로 정했다.

### 관리 화면 e2e와 `api-client` 입구(코드를 읽고 손으로 대조한 것)

`api-client`를 건드렸으므로 `pnpm -C web/apps/admin exec playwright test`를 쳤다. 첫 전체 실행은 21건 가운데 19 통과, 2 실패였고(`chat-write.e2e.ts:57`, `decision.e2e.ts:13`, 둘 다 승인 뒤 5초 안에 "끝남"이 뜨지 않은 시간 초과) 그 둘만 다시 쳐도 실패했다(연달아 세 번). 같은 모양의 실패가 12월 8일·9일·15일 일지에 이미 있다(대기열 항목 없음, 일지의 "부하 탓" 서술).

원인을 가르려고 같은 두 사례를 `--repeat-each=3`으로 대조했다.

| 상태 | 결과 |
|---|---|
| 변경을 `git stash`로 치운 기준 상태(HEAD) | 6건 통과, 뒤의 반복에서는 6건 중 1건 실패 |
| `api-client/src/index.ts`의 재내보내기에서 `.ts` 확장자를 임시로 뺀 상태 | 6건 통과 |
| `api-client`를 기준 그대로 두고 새 입구 `login.ts`를 더한 상태(지금 상태) | 세 번 쳤다. 두 사례를 한 번씩 친 것은 6건 중 5건 통과(`chat-write.e2e.ts:57` 실패), 세 번씩 되풀이한 것은 6건 모두 실패, 이어서 되풀이한 것은 6건 모두 통과 |

기준 상태에서도 실패가 나므로 이 변경이 원인이라는 증거는 없다. 이 두 사례는 5초 안에 모델이 끝나기를 기다리는 시간 의존 사례라 흔들린다(어림. 모델 호출의 지연을 따로 재지는 않았다). 원인을 `index.ts`의 `.ts` 확장자로 단정하지 않는다. 다만 앞 세션이 `index.ts`·`clients.ts`·`stream.ts`와 두 테스트 파일에 `.ts` 확장자를 붙여 관리 화면이 읽는 입구를 바꿨던 것은 그대로 두면 이 PR이 필요 이상으로 넓다. 그래서 포털 서버만 쓰는 클라이언트를 새 입구 `@agent-os/api-client/login`(`src/login.ts`)으로 따로 두고, 입구와 기존 파일은 기준 그대로 되돌렸다. 시험은 `login.test.ts`와 `login.test-d.ts`로 옮겼다. 패키지의 `tsconfig.json`에는 `allowImportingTsExtensions`를 더했다(`login.ts`의 생성 타입 import가 `.ts` 확장자를 쓰고, 포털의 타입 검사가 `nodenext`라 그 확장자를 요구한다). 이 구조의 관리 화면 e2e 결과는 위 표의 마지막 줄이 전부이고, 전체 21건을 이 구조로 한 번에 다시 치지는 않았다. CI의 `e2e` 잡이 깨끗한 체크아웃으로 다시 잰다.

## PR 직전 리뷰(CodeRabbit CLI)

커밋과 dev 병합 뒤 `coderabbit review --agent --include-untracked --base origin/dev`가 끝까지 돌아 `review_completed`를 냈다(`Seat: not assigned`, `Plan: Free`에서도 돈 것은 운영 규약에 적힌 대로다). 변경 파일 52개라 `--dir`로 좁히지 않았다. 지적은 Minor 셋이다. Critical과 Major는 없었다.

- 유효, 고침: `server/handler.ts`의 사이트 끝점이 출처 검사를 알려진 익명 사이트의 POST에만 걸어, 로그인하지 않고 출처가 어긋난 POST가 사이트에 따라 403(익명·둘 다 모드 사이트)과 401(없는 사이트, 로그인 모드 사이트)로 갈렸다. 코드 주석과 티켓이 말한 대로 들어오지 않은 브라우저에 사이트가 있는지 드러났다. 새는 것은 사이트 이름뿐이라 영향은 작다. 출처 검사를 모든 POST에 걸었다(끝점 종류로만 가른다). 곁효과: 출처 머리가 없는 로그인 사이트의 확인 POST는 로그인 안내 대신 출처 거절 문구를 받는다(상태 403은 같다. 실제 브라우저는 같은 출처의 POST에도 `Origin`을 싣는다). 기존 시험(`로그인 사이트의 세 끝점은 …`)의 문구 기대를 그 사례에 맞게 갈랐다. 새 시험 `출처가 어긋난 POST 는 로그인하지 않았어도 …`가 일곱 경로(익명, 둘 다, 로그인, 없는 사이트의 두 끝점)가 끝점마다 같은 답을 받고 Agent OS를 부르지 않는 것을 본다. 변이 표 `endpoints_mutations.toml` 17번(옛 조건으로 되돌리면 `/portal/sites/gate/token: expected 401 to be 403`으로 빨갛다)으로 빨강을 봤고, 서버 단위 시험은 287건이 통과했다.
- 유효, 고침: `deploy/standalone/README.md`의 SSH 터널 절에 터널로 관리 화면에 로그인한 뒤 위젯 테스트 페이지로 돌아오는 순서가 없었다. hosts 줄이 남으면 `<이름>`의 443도 내 PC로 풀려 위젯 테스트 페이지가 열리지 않는다. 줄을 지우고 터널을 닫은 뒤 `https://<이름>/`을 새로 여는 순서를 적었다. 쿠키가 포트를 가리지 않아 로그인이 유지될 것이라는 점은 재 보지 않았다고 README에 적었다.
- 보류: `browser/portal.ts`의 `refreshOnce()`는 진행 중인 갱신만 나눠 써서, 갱신이 끝난 뒤에 도착한 낡은 401이 갱신을 한 번 더 일으킬 수 있다. 호출이 하나 더 나가는 정도이고(브라우저가 새 쿠키를 갖고 있어 두 번째 갱신도 대개 받아진다), "들어온 사람"을 먼저 묻고 위젯이 그 뒤에 붙어 요청이 겹칠 일이 드물다. Agent OS가 갱신 토큰 재사용을 막는지는 열어 보지 못했다. 고치는 값(갱신 세대 번호)은 작지 않고 Agent OS 쪽 확인이 먼저라 이번에는 두고 PR 체크리스트에 적는다.

반영 뒤 `pnpm -C web/apps/portal exec playwright test`: 52건 통과(3.8분). 나머지 검사는 이 수정 커밋의 pre-commit 결과로 갈음한다.

## 인계(커밋 뒤)

컨텍스트가 문턱을 넘어 커밋 뒤 경계에서 새 세션으로 넘긴다. 커밋은 `b56eac7f`(본 변경), `58233a12`(origin/dev 병합), `a5f5782b`(PR 직전 리뷰 반영)이다. 푸시와 PR은 아직 하지 않았다. 남은 일은 푸시, PR 열기(제목은 `feat!:`로 시작, 본문 끝에 Generated with Claude Code 줄), `@coderabbitai review` 요청, 봇 회차, 병합(워크트리 사본 `merge.md`의 "워크트리에서 병합할 때")이다.

PR 직전 리뷰는 CodeRabbit CLI가 끝까지 돌았으므로(위 절) `/security-review`와 `bug-perf-review`는 돌리지 않는다. PR 체크리스트에 적을 것: 보류한 지적(갱신 세대 번호, 위 절)과 그 값, 관리 화면 e2e의 흔들리는 두 사례(`chat-write.e2e.ts:57`, `decision.e2e.ts:13`, 위 절), 단독 배포 e2e 33건 통과(14.7분, 출처 검사를 넓히기 전 판이다. 넓힌 뒤에는 위젯 테스트 페이지 e2e 52건과 서버 단위 시험 287건과 `pnpm -C web verify`와 pre-commit 전체를 봤고 단독 배포 e2e는 다시 치지 않았다. 바뀐 것은 포털 서버의 출처 검사 한 줄과 `deploy/standalone/README.md`의 한 문단이다).

PR 직전 `bug-perf-review`가 밀 주장으로 넘길 새 문장(code-review 6단계 1): 이 일지의 "PR 직전 리뷰" 절에 적은 "새는 것은 사이트 이름뿐", "실제 브라우저는 같은 출처의 POST에도 `Origin`을 싣는다", README 터널 절의 "브라우저의 쿠키는 포트를 가리지 않고 호스트 이름에만 묶이므로 로그인은 그대로 유지될 것으로 보지만, 이 안내에서 재 보지는 않았습니다". CLI가 도는 PR이라 넘기는 길이 없으니 PR 봇 회차에서 짚이면 근거를 다시 연다.

open-session을 부른다 2026-12-15T17:34:11Z

## 이어받은 세션: 푸시, PR, 병합

사용자 프롬프트는 지시문 그대로이고 정정은 없었다(`/implement .scratch/portal-admin/issues/13-test-page-operator-door.md`, 범위는 PR과 병합까지). 이 절의 결과는 이 세션이 손으로 친 명령에서 읽은 것이다.

- 일지의 인계 절 두 줄을 커밋했다(`80774b87`). 그 커밋의 pre-commit은 전부 `Passed`였다(`parallel-checks` 1041.58초, 같은 커밋의 출력에서 읽음). 인용 대조가 인계 절의 README 인용이 원문과 다르다고 경고해 원문(`deploy/standalone/README.md`의 터널 절)대로 고쳤다.
- 푸시하고 PR 727을 열었다. 제목은 `feat!:`로 시작하고 본문 끝에 Generated with Claude Code 줄을 넣었다. `@coderabbitai review`를 코멘트로 요청했다.
- PR을 연 직후 `gh pr view`가 `CONFLICTING`을 냈다. 그사이 `dev`에 #726(portal-admin 04, 헌법 3.1.22)이 병합되어 있었다. `origin/dev`를 이 브랜치에 병합하니 충돌은 `docs/constitution/README.md`의 판 번호 한 줄뿐이었고(`git merge`의 출력에서 읽음), 높은 쪽인 3.1.23을 남겼다. 3.1.22는 04가 먼저 병합되어 건너뛴 번호가 아니다.

### 봇 회차와 병합 준비

- 병합 커밋(`90e4d6e3`)을 만들 때 pre-commit은 전부 `Passed`였고(`parallel-checks` 1237.84초, 출력에서 읽음) `git commit`이 마지막에 git 2.32의 `BUG: commit-reach.c:83: bad generation skip`으로 두 번 죽었다. `git commit-graph verify`는 통과했고 `git merge-base --independent`는 같은 부모에서 죽지 않았다(둘 다 손으로 침). 원인은 가리지 못했다. 훅이 확인한 스테이지된 트리 그대로 `git write-tree`, `git commit-tree -p 80774b87 -p 778ad06e`, `git merge --quit`, `git reset --soft`로 병합 커밋을 만들었다. 훅을 건너뛴 것은 아니고 `git commit`의 끝 단계만 대신했다. 같은 오류가 다시 나는 워크트리가 있으면 이 순서를 쓴다.
- CI 첫 실행은 `web`이 `apps/admin/components/pages/ConversationPage.write.test.tsx`의 "끝난 대화는 끝 실행에서 이어 가고 앞 실행을 다시 읽지 않는다"(`expected 2 to be 1`)에서 빨갰다. 이 브랜치는 `apps/admin`을 건드리지 않았다(`git diff --stat origin/dev...HEAD -- web/apps/admin`이 비었다). `gh run rerun --failed`로 실패한 잡만 다시 돌리니 `web`과 `verify`가 초록이었다. 같은 시험이 두 번 연속 실패하지 않아 원인은 가리지 않았고 흔들리는 시험으로만 적는다(어림. 실패 사례가 한 번이다).
- 봇 회차: CodeRabbit은 `Review limit reached`(무료 OSS 리뷰 한도)로 리뷰하지 않았다(PR 코멘트와 체크의 `Review skipped` 줄에서 읽음). 한도에 걸린 푸시는 회차로 세지 않고, 보안·버그·성능 축은 PR 직전 CodeRabbit CLI 리뷰가 대신한다. `claude-review`는 "지적 없음"이고 느낌표가 맞다고 확인했다(첫 회차). 반영할 지적이 없다.
- 로컬 모델 시험은 범위 밖이다. 이 PR의 변경 경로(`web/`, `deploy/`, `docs/`, `.scratch/`)에 `operations.md` LLM 테스트의 범위(`src/agent_os/adapters/`, `core/loop.py`·`model.py`·`run.py`, `channel/`, `main.py` 등)가 없다.
- 뒤로 넘긴 일은 PR 본문 "남긴 위험"에 있다(갱신 세대 번호, 프록시 요청 한도, 용어집 등재). 일지의 "다음"은 다음 지시문이 짓는다.

## 회고

후보 둘을 냈다. 승인 1(대기열에 둠), 기각 1.

- **승인(대기열 `git-commit-graph-merge-crash`, 1회차):** 병합 커밋을 만드는 `git commit`이 모든 훅을 통과한 뒤 git 2.32의 `BUG: commit-reach.c:83: bad generation skip 9223372036854775807 > 750`으로 두 번 연달아 죽어 병합 커밋이 만들어지지 않았다(출력에서 읽음. 훅 통과에 17~20분이 두 번 들었다). 같은 부모에 대한 `git merge-base --independent`와 `git commit-graph verify`는 죽지 않아 원인은 가리지 못했다. 사건 하나는 있으나 더하는 것(`CLAUDE.md` 환경 함정 한 줄)이라 다섯 번째 반복이거나 손상이 한 번 났을 때 반영한다. 지금은 작업을 잃지 않았으므로(스테이지된 트리가 그대로였고 배관 명령으로 커밋을 만들었다) 회차를 세는 항목으로 둔다. 층은 지침이고, 같은 실수가 쌓이면 훅이 `commit-reach.c` 문구를 보고 배관 우회 순서를 알리는 길을 본다.
- **기각:** `web` 잡의 `ConversationPage.write.test.tsx` 흔들림. 시간에 기대는 시험이 부하에서 빨간 종류이고, 대기열 306(11회차)과 332(7회차)가 ADR 0036으로 "받아들이고 사례를 더 고치지 않는다"고 닫았다. 새 사례는 회차를 더하지 않고 일지에만 적는다(위 "봇 회차와 병합 준비").
- 문서만 바뀐 커밋을 포함해 pre-commit이 17~20분 걸린 것은 대기열 0309가 이미 다룬 일이다. 새 후보로 올리지 않았다.
- **만료:** `uv run python tools/queue_open_rows.py`와 `--ref origin/dev`를 붙인 출력이 같은 아홉 항목(`adr-quote-cites-wrong-section`, `glossary-entry-carries-detail`, `hook-report-flags-silent-setup-hook`, `kickoff-runbook-lags-harness`, `omitted-long-line-read-costs-whole-line`, `probe-ranges-hand-merged-across-docs`, `review-fix-started-while-axis-running`, `ticket-numbered-before-its-blocker`, `widget-vitest-wrong-workdir`)을 만료할 항목으로 냈다(승인 날짜 2026-12-01, 14일 넘게 지났고 사람 몫도 회차 5 이상도 아니다). 상태 줄을 `만료 2026-12-16 (ADR 0036)`으로 고쳤다. 고쳐졌다는 판정이 아니라 목록에서 내린 것이다.

## 다음

- **다음 작업 후보(결정은 병합 뒤 `next-session`이 한다):** portal-admin 티켓 06(사이트 목록 화면), 07(사이트 화면에서 고쳐 저장), 12(위젯이 예시 스타일을 읽고 URL 검사를 엄격히)가 막는 티켓이 모두 done이라 열려 있다(`.scratch/portal-admin/issues/`의 `Status`와 `Blocked by` 줄에서 읽음). 14는 형제 세션이 진행 중이고, 15는 09·14를, 08은 07을, 09는 06·08을, 11은 07을, 16·17은 그 뒤를 기다린다.
- **보류한 일(PR #727 본문 "남긴 위험"에도 있다):**
  - `browser/portal.ts`의 `refreshOnce()` 갱신 세대 번호: 갱신이 끝난 뒤 도착한 낡은 401이 갱신을 한 번 더 일으킬 수 있다. Agent OS가 갱신 토큰 재사용을 막는지 먼저 확인해야 한다.
  - `/portal/me`와 `/portal/refresh`의 요청 한도: 티켓이 요구하지 않았다.
  - 용어집(`CONTEXT.md`)의 "문"·"들어온 사람" 등재: domain-modeling의 몫이다.
  - 첫 로드에서 갱신까지 거절된 방문자가 문의 (나)가 아니라 (가)를 보는 것: 서버가 쿠키 없음과 만료를 가르지 못한다.
  - `MOVE_HINT`의 "위젯 관리 화면이 아직 없어" 문장: 티켓 15가 판 "4"와 함께 고친다.
- **확인하지 못한 가정:** README 터널 절의 쿠키가 포트를 가리지 않는다는 점, 단독 배포 e2e를 출처 검사를 넓힌 뒤 다시 치지 않은 것(CI의 `e2e-standalone`이 PR 머리에서 통과했다).
- 형제 14가 `deploy/standalone/README.md`·`web/apps/portal/server/config.ts`·`docs/constitution/`을 함께 고쳐 나중에 병합하는 쪽이 글자 충돌을 푼다(`sibling_overlap` 출력). 14의 헌법 판은 3.1.24다.
