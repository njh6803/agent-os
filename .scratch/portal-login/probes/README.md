# portal-login 프로브

로그인 사이트의 OIDC 로그인을 설계하며 근거로 들 측정 스크립트다. 규약은 `docs/agents/issue-tracker.md`의 "프로브와 근거", 짓는 규칙은 `.claude/rules/probes.md`다. 이 폴더의 코드는 프로브의 것이고 제품 코드가 아니다.

## 돌리는 법

저장소 루트에서 한 줄씩 돈다(Windows, Git Bash). node 24와 pnpm 11.24.0이 있어야 하고, `tls` 묶음은 `openssl`이 PATH에 있어야 한다. 패키지는 프로브 폴더 안의 독립된 `package.json`으로 npm 공식 레지스트리에서 설치하고 `web/`의 것은 건드리지 않는다. `node_modules/`는 저장소 `.gitignore`가, 산출물 `out/`은 프로브의 `.gitignore`가 무시한다. `registry.mjs`만 바깥(`https://registry.npmjs.org/<패키지 이름>` 읽기 다섯)에 닿는다.

```sh
pnpm -C .scratch/portal-login/probes/oidc_client install --frozen-lockfile
node .scratch/portal-login/probes/oidc_client/probe/typecheck.mjs
node .scratch/portal-login/probes/oidc_client/probe/lint.mjs
node .scratch/portal-login/probes/oidc_client/probe/flow.mjs
node .scratch/portal-login/probes/oidc_client/probe/report.mjs --reasons
node .scratch/portal-login/probes/oidc_client/probe/deps.mjs
node .scratch/portal-login/probes/oidc_client/probe/registry.mjs
node .scratch/portal-login/probes/oidc_client/probe/loc.mjs
uv run python .scratch/portal-login/probes/proxy_access_log/probe.py
```

마지막 줄의 `proxy_access_log/`는 파이썬이고 node와 pnpm이 필요 없다. Docker와 `openssl`이 있어야 한다.

`flow.mjs`는 `--group <묶음>`으로 묶음 하나만 돌 수 있다(`good`, `fault`, `callback`, `provider`, `insecure`, `transport`, `tls`. 여러 번 줄 수 있다. 모르는 이름이면 돌지 않고 종료 코드 2로 끝난다). `report.mjs`는 재지 않고 `out/flow/summary.json`을 표로 찍기만 한다. 스크립트마다 측정이 아닌 회차가 하나라도 있으면 종료 코드 1이고, 무엇을 표지로 보는지는 각 파일 머리의 주석이 원천이다.

| 파일 | 재는 것 | 근거로 드는 자리 | 다시 돌 때 | 잰 판 |
|---|---|---|---|---|
| `oidc_client/` | OIDC 클라이언트 후보 셋(가 `openid-client`, 나 `oauth4webapi`+`jose`, 다 `node:crypto`와 `node:http`·`node:https`의 `request`로 직접 구현)과 가짜 로그인 서버 후보 둘(ㄱ `node:http`로 직접 만든 것, ㄴ `oidc-provider`)을 위젯 미리보기 페이지 앱과 같은 배치(`apps/portal/server/oidc/`, `apps/portal/testing/`)에 두고 여섯 가지를 본다. `probe/typecheck.mjs`: `web/apps/portal/tsconfig.json`의 복사로 `tsc --noEmit`(복사가 원본과 같은지, tsc가 본 파일 목록, 심은 오류 여섯의 양성 대조). `probe/lint.mjs`: `web/eslint.config.mjs`를 글자 그대로 옮긴 무대에서 ESLint(심은 위반 여섯, 페이지 스크립트 자리의 예외, `node_modules` 안 파일이 범위 밖인지). `probe/flow.mjs`: node가 `.ts`를 빌드 없이 돌려 흐름 한 바퀴(설정 문서, PKCE·state·nonce가 든 인가 요청, 돌아온 요청 검증, 토큰 교환, ID 토큰 검증, `sub`)를 79회차. ID 토큰 고장 여덟, 돌아온 요청 고장 둘, `http` 발급자의 허용과 거부, `customFetch`로 HTTP 바꿔 끼우기, 사설 인증 기관과 `NODE_EXTRA_CA_CERTS`. `probe/deps.mjs`: 전이 의존성까지의 패키지 수·설치 크기·라이선스. `probe/registry.mjs`: 설치한 판과 최신 판이 나온 날짜. `probe/loc.mjs`: 파일마다 줄 수 | ADR 0059의 결정 "로그인 방식"(서명 검사, `http` 발급자 거부, 린트의 `no-deprecated`)과 "시험"(`tls` 묶음), Considered Options(후보 셋의 줄 수와 패키지 수, `oidc-provider`), Consequences "의존성". deploy-package 기능 계획의 `NODE_EXTRA_CA_CERTS` 문장. 일지 2026-11-12-1937의 "측정" 절 | 위 명령. `openid-client`·`oauth4webapi`·`jose`·`oidc-provider`의 판을 올릴 때, `web/eslint.config.mjs`나 `web/apps/portal/tsconfig.json`을 고칠 때, node의 major를 올릴 때. 전체 시간은 재지 않았다 | node 24.19.0, pnpm 11.24.0, typescript 5.9.3, eslint 10.11.0, typescript-eslint 8.70.1, eslint-plugin-boundaries 7.2.0, @types/node 24.19.0, openid-client 6.8.9, oauth4webapi 3.8.8, jose 6.2.17, oidc-provider 9.13.3, @types/oidc-provider 9.13.1, OpenSSL 1.1.1k. Windows 10(이 PC)만. 2026-11-12 |
| `browser_flow/` | 새 창으로 여는 로그인과 로그아웃이 기대는 브라우저 동작. `probe.mjs`가 위젯 테스트 페이지(공개 주소)와 로그인 서버를 등록 도메인이 다른 `.test` 이름 둘의 `node:https` 서버로 흉내 내고(사설 인증 기관의 인증서를 쓰고, 이름은 프록시로 127.0.0.1에 맞춘다) Chromium 두 빌드로 300회차를 돌며 서버가 받은 `Cookie`와 `Sec-Fetch-Site`를 적는다. 로그인을 시작하는 길은 둘을 잰다(로그인 시작 주소의 GET이 곧바로 302와 쿠키를 내는 길, 명세가 고른 들르는 페이지와 "시작" POST의 길). 보는 것은 여덟이다. 누른 처리 안의 `window.open`과 `rel="noopener"` 링크로 연 로그인 시작 요청, 로그인 서버에서 돌아오는 요청(화면 없는 302, 화면을 거친 폼 GET·링크·폼 POST, 다른 사이트의 페이지가 시작한 302 사슬), 돌아오는 응답이 심은 쿠키와 그 뒤의 토큰 POST, 끝난 페이지의 `window.close()`와 여는 쪽 손잡이의 `closed`(로그인 서버가 `Cross-Origin-Opener-Policy: same-origin`을 내는 갈래 포함), 새 창으로 여는 로그아웃 GET과 쿠키 지우기, 다른 사이트의 페이지와 `page.goto`가 여는 요청, `ignoreHTTPSErrors`와 사설 인증 기관, 명세가 고른 흐름(새 창의 첫 GET이 200의 들르는 페이지를 받고, 그 페이지의 스크립트 파일이 같은 출처의 `fetch` POST로 "시작"을 불러 좁은 경로(`Path=/portal/login/<항목>`)의 쿠키를 받은 뒤 스크립트가 `location.assign`이나 `location.replace`로 창을 옮긴다)에서 들르는 페이지의 GET과 "시작" POST와 돌아오는 요청의 `Sec-Fetch-Site`와 쿠키, 좁은 경로의 쿠키가 경로 안에만 실리는지, 돌아온 응답이 심은 쿠키와 그 뒤의 토큰 POST, 돌아온 페이지의 `window.close()`와 손잡이의 `closed`(다른 사이트의 페이지가 들르는 페이지를 여는 갈래와, 프로브가 넣은 대조 `fetch`를 뺀 갈래 포함). 대조는 셋이다(페이지가 열지 않은 탭의 `window.close()`, 누르지 않은 `window.open`, `page.evaluate` 안의 사용자 활성화). 결과 표, 측정이 아닌 회차, 재지 못한 것은 `browser_flow/README.md` | portal-login 명세(`.scratch/portal-login/spec.md`)에서 이 프로브를 이름으로 든 문장들(2026-12-17에 Grep으로 본 것은 `Sec-Fetch-Site`로 거르는 문장, "운영자로 들어온 브라우저만 시작한다", "`SameSite`", "창 닫기", e2e의 브라우저 범위, "프로브"). ADR 0059 Consequences "한계"의 로그인 도중 쿠키 문장과 ADR 0061의 누른 순간에 여는 창 문장이 어림으로 남긴 것을 본다 | `node .scratch/portal-login/probes/browser_flow/probe.mjs`(저장소 루트에서. `web/`의 의존성과 Playwright가 내려받아 둔 Chromium 두 빌드와 `openssl`이 있어야 하고 아무것도 내려받지 않는다. 이 체크아웃의 `web/`에 의존성이 없으면 주 체크아웃의 것을 쓴다). Playwright나 Chromium의 판을 올릴 때, 명세가 창을 여는 법이나 로그인을 시작하는 길(들르는 페이지와 "시작")이나 쿠키의 `SameSite`·`Path`나 로그아웃의 흐름을 바꿀 때. 2026-12-17의 마지막 실행은 208초였다(한 번) | node 24.19.0, Playwright 1.63.0, Chromium 153.0.8010.12(headless shell과 전체 Chromium. 둘 다 `headless: true`를 적어 띄웠고, 프로브가 보는 것은 뜬 브라우저의 userAgent에 `HeadlessChrome`이 있다는 것까지다), OpenSSL 1.1.1k. Windows 10(이 PC)만. 2026-12-17 |
| `proxy_access_log/` | 단독 배포의 프록시(nginx)가 주소의 `?` 뒤를 접속 기록과 오류 기록에 남기는지. `probe.py`가 compose가 고정한 nginx 이미지를 설정 폴더만 얹어 띄우고 날 소켓으로 요청을 보낸다. 갈래는 셋이다(고치기 전 커밋 `5633fc89`의 설정, 작업 트리의 설정, `$uri`로만 가르게 바꾼 설정). 사례는 로그인 주소(HTTPS, HTTP, 겹친 `/`, `%6C`로 적은 글자, 절대 주소, 너무 긴 주소), 너무 긴 주소를 겹친 `/`·`%6C`·절대 주소로 적은 것, 대조(로그인이 아닌 주소, 로그인 주소가 든 `Referer`, 로그인 주소처럼 시작하나 정규화하면 다른 주소)다 | portal-login 명세의 "기록" 프록시 문장, `deploy/standalone/proxy/site.conf`의 접속 기록 주석(414는 `$uri`가 비어 있다), `deploy/standalone/README.md`의 "접속 기록과 로그인 주소"가 적은 한계, `docs/release-notes/upgrade/proxy-login-access-log.md` | 위 명령. compose의 nginx 이미지를 올릴 때, `proxy/site.conf`의 접속 기록이나 `error_log`를 고칠 때 | nginx 1.30.6(compose가 고정한 digest), Docker Desktop(WSL2), OpenSSL 1.1.1k. Windows 10(이 PC)만. 2026-12-28 |
| `logout_mutations.toml` | 위젯 테스트 페이지의 로그아웃 끝점 시험이 재는 것을 겨누는 변이 일곱. 쿠키 없이 다시 부른 창에 로그아웃했다를 보이기, 이름의 꼴 검사 빼기, 64자 이름 받기, `same-site` 이동 받기, 창 없는 로그아웃의 요청 출처 검사 빼기, 항목의 지문 견줌 빼기, 쿠키 서명을 보지 않기 | 티켓 portal-login 02 | `handler.ts`의 로그아웃, `paths.ts`의 `loginServerNameIn`, `login-cookies.ts`의 `signedStateMark`나 그 시험을 고칠 때. `PYTHONUTF8=1 uv run python tools/mutate.py .scratch/portal-login/probes/logout_mutations.toml`. 네트워크를 타지 않는다 | 일곱 모두 기대대로 빨강(기준선 `handler.test.ts` 147건 초록). Windows 10(이 PC)만. 2026-12-28 |
| `login_start_mutations.toml` | 로그인 시작의 시험이 재는 것을 겨누는 변이 열하나. 설정 문서의 발급자 글자 비교 빼기, 맞지 않는 설정 문서 기억하기, 넘기라는 답 따라가기, 들르는 페이지가 다른 사이트의 이동 받기, "시작"의 요청 출처 검사 빼기, 비밀 값을 보기 전에 로그인 서버 부르기, `e2e-stack`의 저장 본문 둘이 준 값 버리기, 서버의 갱신 경로만 바꾸기, 갱신 뒤 다시 시작하지 않기, 갱신 두 번 부르기 | 티켓 portal-login 04 | `oidc.ts`, `handler.ts`의 로그인 시작, `browser/login-start.ts`, `paths.ts`의 `REFRESH`, `e2e-stack`의 `widget-admin.ts`나 그 시험을 고칠 때. `PYTHONUTF8=1 uv run python tools/mutate.py .scratch/portal-login/probes/login_start_mutations.toml`. 끝의 둘은 playwright라 테스트 데이터베이스 컨테이너와 `openssl`이 든다 | 열하나 모두 기대대로 빨강(기준선 vitest `login-start.test.ts` 42건, `widget-admin.test.ts` 9건, `assets.test.ts` 10건, playwright `login.e2e.ts` 6건 초록). 열하나 모두 표지까지 도구가 판정했다. playwright 둘의 표지는 첫 실행의 빨강 출력을 본 뒤 골랐고, 표지를 넣고 그 둘만 다시 돌렸다. Windows 10(이 PC)만. 2026-12-29. 티켓 05가 발급자 비교를 `matchingMetadata`로 옮겨 원문 둘을 맞추고 열하나를 다시 돌려 모두 기대대로였다(2026-12-29, Linux 컨테이너) |
| `login_callback_mutations.toml` | "돌아온 요청" 시험이 재는 것을 겨누는 변이 열하나. ID 토큰의 서명을 보지 않기, `state`가 다른 요청도 도중 쿠키 지우기, 로그인 도중에 바뀐 항목으로 보내기, 본문에 넣는 방식 무시하기, `Referrer-Policy` 빼기, `anon-` 접두·긴 식별자·정확히 읽지 못하는 큰 정수 받기, 이름 자르지 않기, 정해 둔 시간 대신 ID 토큰의 끝 쓰기, 설정 문서의 발급자를 글자로 견주지 않기 | 티켓 portal-login 05 | `login-callback.ts`, `identity.ts`, `oidc.ts`의 `completeLogin`, `handler.ts`의 `callbackEndpoint`나 그 시험을 고칠 때. `PYTHONUTF8=1 uv run python tools/mutate.py .scratch/portal-login/probes/login_callback_mutations.toml`. 네트워크를 타지 않는다 | 열하나 모두 기대대로 빨강(기준선 `login-callback.test.ts` 57건 초록). 첫 실행에서 이름 자르기는 표지를 잘못 골랐고 발급자 비교는 시험이 약해 초록이어서, 표지와 시험을 고쳤다. 셀프 리뷰가 식별자 변이 셋의 표지가 같다고 짚어 표지를 좁히고 열하나를 모두 다시 돌렸다. Linux 컨테이너, node 24.24.0. 2026-12-29 |
| `anonymous_ack_mutations.toml` | 익명으로 고지를 확인한 브라우저가 로그인한 뒤 다시 확인하지 않는다는 시험이 재는 것을 겨누는 변이 하나. 로그인한 요청이 익명 때의 고지 확인 쿠키를 읽지 않기 | 티켓 portal-login 06 | `handler.ts`의 `signedInAnswer`나 그 시험을 고칠 때. `PYTHONUTF8=1 uv run python tools/mutate.py .scratch/portal-login/probes/anonymous_ack_mutations.toml`. 테스트 데이터베이스 컨테이너와 `openssl`이 든다 | 기대대로 빨강(기준선 playwright 1건 초록). Linux 컨테이너. 2026-12-29 |
| `logout_login_server_mutations.toml` | 로그인 서버에서도 함께 로그아웃하는 길의 시험이 재는 것을 겨누는 변이 여덟. `local` 인 항목도 로그인 서버로 보내기, 창 없는 로그아웃이 새 창의 길 타기, 다른 사이트의 이동 받기, 로그아웃에서 받은 설정 문서를 기억하지 않기, 로그아웃 주소를 알리지 않는 문서를 기억하지 않기, 인가 주소를 지을 수 없는 문서를 기억하기, 쓰지 못한 문서 기억하기, 로그인 서버로 보내지 않기 | 티켓 portal-login 08 | `handler.ts`의 `windowLogout`·`afterLogout`, `oidc.ts`의 `logoutAddress`나 그 시험을 고칠 때. `PYTHONUTF8=1 uv run python tools/mutate.py .scratch/portal-login/probes/logout_login_server_mutations.toml`. 끝의 하나는 playwright라 테스트 데이터베이스 컨테이너와 `openssl`이 든다 | 여덟 모두 기대대로 빨강(기준선 vitest `logout.test.ts` 22건, playwright 1건 초록). Linux 컨테이너. 2026-12-30. PR의 CodeRabbit 지적과 셀프 리뷰로 문서를 기억하는 조건을 인가 주소를 지을 수 있는지로 바꿔 원문 셋을 맞추고 여덟을 다시 돌려 모두 기대대로였다(기준선 vitest 24건, playwright 1건. 2026-12-30) |
| `expired_login_mutations.toml` | 로그인 시간이 끝난 뒤의 처리 시험이 재는 것을 겨누는 변이 열. 로그인 토큰의 만료 시각 자르지 않기, 정한 길이 항목도 ID 토큰의 만료에 끝내기, 페이지가 까닭 싣지 않기, 갱신 뒤 다시 보낼 때 까닭 빠뜨리기, 로그인 모드 사이트와 로그인한 브라우저와 로그인하지 않은 브라우저도 "로그인 없이 계속" 받기, 로그인 상태 쿠키 지우지 않기, 본문 상한 없애기, 까닭을 보지 않기 | 티켓 portal-login 07 | `token.ts`의 만료 시각, `login-callback.ts`의 끝 시각, `handler.ts`의 토큰 끝점, `browser/portal.ts`의 토큰 함수나 그 시험을 고칠 때. `PYTHONUTF8=1 uv run python tools/mutate.py .scratch/portal-login/probes/expired_login_mutations.toml`. 앞의 넷은 playwright라 테스트 데이터베이스 컨테이너와 `openssl`이 든다 | 열 모두 기대대로 빨강(기준선 `handler.test.ts` 164건과 playwright 세 사례 초록). 첫 실행에서 vitest 표지 둘을 잘못 골라 고쳐 다시 돌렸고, 셀프 리뷰가 playwright 표지 `Received: 1`이 너무 넓다고 짚어 로케이터와 기대 줄을 더해 그 둘만 다시 돌렸다. Linux 컨테이너, node 24.24.0. 2026-12-30 |
| `llm_login_mutations.toml` | 로그인 모드 사이트의 실제 모델 사례가 재는 것을 겨누는 변이 둘. 식별자 주장 대신 `sub` 를 쓰기, `gated` 가 계산 에이전트를 열지 않기 | 티켓 portal-login 09 | `identity.ts`나 `e2e/calc.llm.ts`, `sites.ts`를 고칠 때. 머리 주석의 명령(실제 모델을 부른다). 테스트 데이터베이스 컨테이너와 `mcp-server-everything`, `openssl`이 든다 | 기대대로 빨강(기준선 playwright 1건 초록). Linux 컨테이너. 2026-12-30 |

## 결과

2026-11-12에 여러 번 돌렸고, 아래 값은 그날 마지막 전체 실행의 것이다(스크립트 여섯 모두 종료 코드 0, 측정이 아닌 회차 0). 근거의 종류는 문장마다 적는다. 설계 추천은 여기 두지 않는다.

### 결과를 본 뒤 바꾼 기준

- `tls` 묶음의 첫 실행은 인증 기관을 준 회차까지 모두 거부였다. 까닭은 프로브가 만든 인증 기관 인증서에 `basicConstraints`가 두 번 든 것이었다(openssl 기본 설정과 프로브의 `-addext`가 겹쳤다). 인증서를 프로브 자신의 설정 파일(`ca.cnf`, `server.cnf`, `server.ext`)로만 만들게 고치고, `openssl verify -CAfile ca.crt server.crt`가 `server.crt: OK`를 내지 않으면 그 묶음의 회차를 측정이 아닌 것으로 세는 조건을 더했다. 고친 뒤 인증 기관을 준 회차가 통과했다.
- `typecheck.mjs`의 양성 대조 가운데 jose의 줄은 첫 판이 `decodeJwt`를 써서 걸리지 않았다(제네릭 반환이 기대 타입으로 추론돼 지나간다). `base64url.encode`로 바꾼 뒤 걸렸다.
- 이 세션의 환경에 `NODE_USE_SYSTEM_CA=1`이 있었다(`node --help`의 "(currently set)"과 `printenv`로 손으로 봤다). 앞선 실행은 그것을 물려받았다. `flow.mjs`가 자식 환경에서 그 변수와 `NODE_EXTRA_CA_CERTS`·`NODE_TLS_REJECT_UNAUTHORIZED`·`NODE_OPTIONS`를 지우게 고치고, 회차의 JSON에 `extraCaGiven`·`systemCaGiven`을 실어 뜻한 환경이 아니면 측정이 아닌 것으로 세게 했다. 고친 뒤 전체를 다시 돌렸고 회차마다의 결과는 앞선 실행과 같았다.
- 2026-11-13에 PR 직전 리뷰의 지적을 받아 `oidc_client/probe/flow.mjs`의 판정 둘을 좁혔다. 재는 것과 재는 방법은 그대로다. `fault` 묶음은 거부를 그대로 그 고장의 거부로 셌는데, 회차가 남긴 오류(원인 사슬 포함)에 그 고장의 문구가 있어야 세게 했다(`FAULT_REASONS`. 오류 코드는 여러 고장이 함께 써서 문구로 댄다. 문구는 `oauth4webapi` 3.8.8, `jose` 6.2.17, `hand.ts`의 것이다). `insecure` 묶음은 거부면 서버가 받은 설정 문서 요청이 0이어야 세게 했다(머리 주석은 처음부터 그렇게 적었는데 코드가 보지 않았다). 고친 뒤 전체를 다시 돌렸고 79회차 모두 측정이며 회차마다의 결과는 아래 표와 같았다(판정을 고친 서브에이전트가 돌렸다고 보고한 것이다). 그 뒤 본 세션이 `alg` 고장 둘의 문구를 `"alg" header parameter`에서 `unexpected JWT "alg" header parameter`로 좁혔다. `oauth4webapi` 3.8.8이 앞의 글자를 다른 까닭(`missing client or server configuration to verify used JWT "alg" header parameter`, `build/index.js` 2062행을 읽었다)에도 쓰기 때문이다. 좁힌 뒤 본 세션이 전체를 한 번 더 돌려 79회차 모두 측정이고 통과와 거부가 아래 표와 같은 것을 봤다(`provider` 묶음의 stderr 경고 줄은 다시 보지 않았다). 좁힌 판정이 실제로 거르는지는 서브에이전트가 손으로 봤다고 보고했고, 본 세션은 아래 두 변이를 다시 넣지 않았다. `FAULT_REASONS`의 `expired` 문구를 `iat`의 것으로 바꾸고 `node .scratch/portal-login/probes/oidc_client/probe/flow.mjs --group fault`를 돌리니 `expired` 여섯 회차와 그 고장의 양성 대조만 측정이 아닌 것으로 빠져 종료 코드 1이었다. `hand.ts`가 설정 문서 요청을 주소 검사 없이 먼저 보내게 바꾸고 같은 명령의 `--group insecure`를 돌리니 `insecure/다`가 앞과 같은 단계(`begin`)와 같은 문구로 거부됐는데 설정 문서 요청이 1이라 측정이 아닌 것으로 빠졌다. 바꾼 두 줄은 되돌렸다. `callback` 묶음의 판정은 그대로다. 거부의 단계(`finish`)만 보고 까닭의 문구는 대지 않는다(문구는 회차의 `error`에 남고 `report.mjs`가 찍는다). `insecure` 묶음도 까닭의 문구는 대지 않고, 거부면 서버가 받은 설정 문서 요청이 0인지만 본다.
- 같은 날 `oidc_client/probe/registry.mjs`는 최신 판(`dist-tags.latest`)이나 그 날짜가 문서에 없는 패키지도 측정이 아닌 것으로 세게 했다. 다시 읽은 다섯 패키지의 값은 아래 표와 같았다(2026-11-12T16:45Z, 한국 시각 2026-11-13 01:45).

### 타입 검사와 린트

- `.scratch/portal-login/probes/oidc_client/probe/typecheck.mjs`로 쟀다. `tsc --noEmit -p apps/portal/tsconfig.json`이 종료 코드 0, 오류 0줄이고 tsc가 본 파일 240개에 프로브의 `.ts` 아홉과 네 라이브러리의 타입 선언이 들었다. 두 tsconfig 복사는 원본과 같았다. 양성 대조 여섯(`indexed.ts` TS2322, `enum.ts` TS1294, `library-types.ts` 5~8행 TS2322)이 모두 걸렸다. 후보 셋과 가짜 서버 둘의 코드에 `any`, 타입 단언, 비null 단언 `!`, `@ts-ignore`를 쓴 자리는 없다.
- `oidc-provider`는 타입 선언을 싣지 않는다(`node_modules/oidc-provider/package.json`에 `types`가 없다. 9.13.3에서 읽었다). 위 타입 검사는 `@types/oidc-provider` 9.13.1을 함께 설치한 것이고, 그것 없이 tsc가 어떻게 끝나는지는 돌려 보지 않았다.
- `.scratch/portal-login/probes/oidc_client/probe/lint.mjs`로 쟀다. 판정한 파일 11개에 파싱 오류 0. 프로브 코드에 걸린 것은 `@typescript-eslint/no-deprecated` 셋뿐이다. `server/oidc/openid-client.ts` 15행과 `server/oidc/oauth4webapi.ts` 14·21행이고, 셋 다 `http` 발급자를 허용하는 `allowInsecureRequests`를 든 자리다(두 라이브러리가 그 이름에 `@deprecated`를 달았다. `node_modules/openid-client/build/index.d.ts` 1398~1400행과 `node_modules/oauth4webapi/build/index.d.ts` 222~225행을 6.8.9와 3.8.8에서 읽었다. 판정자는 인라인 끄기 주석을 받지 않는다, `web/eslint.config.mjs` 156행의 `noInlineConfig`). `hand.ts`, `node-fetch.ts`, `contract.ts`, `fake-idp.ts`, `fake-idp-provider.ts`, `browser.ts`, `round.ts`는 오류 0, 경고 0이다.
- 같은 실행의 갈래. 심은 위반은 기대한 규칙 ID로 모두 걸렸다(타입 단언, `any`, `fetch(…)` 호출의 `no-restricted-globals`, `globalThis.fetch`의 `no-restricted-properties`, `fetch`를 값으로 넘기는 `const handedOver: unknown = fetch`의 `no-restricted-globals`, `!`). 타입 자리의 `typeof fetch`(9행)는 걸리지 않았다. `apps/portal/browser/portal.ts` 자리의 `fetch`는 걸리지 않았다. `apps/portal/node_modules/planted-lib/index.ts`에 둔 `fetch` 호출은 판정자가 그 파일을 보지 않았다.

### 실행 — `flow.mjs`

`.scratch/portal-login/probes/oidc_client/probe/flow.mjs`로 쟀다. node v24.19.0이 `.ts`를 빌드 없이 돌렸고 79회차 모두 측정이다. 변형은 가-기본, 가-서명(`enableNonRepudiationChecks`), 나-기본(`oauth4webapi`만), 나-자체서명(`validateApplicationLevelSignature`), 나-jose(`jwtVerify`), 다.

| 묶음 | 결과 |
|---|---|
| `good`(ㄱ, `http://127.0.0.1` 발급자, http 허용) | 여섯 변형 모두 통과, `sub`가 서버가 정한 무작위 계정과 같음. 공개 키 요청은 가-기본·나-기본이 0, 나머지가 1. 전역 `fetch` 호출은 가-기본 3, 가-서명 4, 나-기본 3, 나-자체서명 4, 나-jose 4, 다 0. stderr 0줄(타입 벗기기 경고 없음) |
| `fault`(ID 토큰 고장 여덟 × 변형 여섯) | `bad_signature`를 가-기본과 나-기본이 받아들였고(공개 키 요청 0) 가-서명·나-자체서명·나-jose·다는 거부. `wrong_issuer`, `wrong_audience`, `expired`, `wrong_nonce`, `missing_nonce`, `alg_none`, `alg_hs256`은 여섯 변형 모두 거부 |
| `callback`(남의 `state`, `error=access_denied`) | 가-서명·나-jose·다 모두 `finish`에서 거부, 토큰 요청 0 |
| `provider`(ㄴ `oidc-provider`, `http://127.0.0.1` 발급자) | 가-서명·나-jose·다 모두 통과. 회차마다 stderr에 `oidc-provider WARNING` 세 줄(개발용 메모리 저장소, 개발용 서명 키, `devInteractions`) |
| `insecure`(`http` 발급자, 허용 끔) | 셋 다 `begin`에서 거부. 가·나는 `OAUTH_HTTP_REQUEST_FORBIDDEN`("only requests to HTTPS are allowed"), 다는 자기 검사. 서버가 받은 설정 문서 요청 0, 전역 `fetch` 0 |
| `transport`(`customFetch`에 `node:http`의 `request`로 만든 함수) | 가-서명·나-자체서명·나-jose 통과, 전역 `fetch` 0, 바꿔 끼운 함수 호출 4 |
| `tls`(사설 인증 기관의 인증서로 `https://127.0.0.1` 발급자, http 허용 끔) | `NODE_EXTRA_CA_CERTS`를 준 회차는 가-서명·나-jose(전역 `fetch` 4)·다(`node:https`)와 `customFetch` 변형 둘 모두 통과. 주지 않은 회차는 다섯 모두 `begin`에서 `UNABLE_TO_VERIFY_LEAF_SIGNATURE`로 거부 |

- 가와 나의 기본 호출은 ID 토큰의 서명을 보지 않는다. 표지는 서명이 틀린 토큰을 서버가 실제로 내줬고(`faultyTokens` 1) 공개 키 요청이 0인 채 통과한 것이고, 양성 대조는 같은 토큰을 나머지 네 변형이 서명 오류로 거부한 것이다. `openid-client`의 타입 선언 주석은 서명 검증이 필수가 아니라고 적는다(`node_modules/openid-client/build/index.d.ts` 1481~1486행, 6.8.9에서 읽었다).
- 가와 나는 `http` 발급자를 요청을 보내기 전에 막고 `127.0.0.1`도 봐주지 않는다. `oauth4webapi`의 검사는 프로토콜만 본다(`node_modules/oauth4webapi/build/index.js` 638~641행, 3.8.8에서 읽었다). 푸는 선택지는 가의 `allowInsecureRequests(configuration)`, 나의 `[allowInsecureRequests]: true`이고 둘 다 `@deprecated`다. jose의 `createRemoteJWKSet`은 선택지 없이 `http` 공개 키 끝점을 받았다(`good`의 나-jose).
- 가와 나는 HTTP를 전역 `fetch`로 낸다(부르는 순간에 전역을 찾는다. `oauth4webapi/build/index.js` 229행의 `(options?.[customFetch] || fetch)`, `jose/dist/webapi/jwks/remote.js` 10행을 읽었다). `customFetch`로 바꿔 끼우면 전역 `fetch`를 한 번도 부르지 않는다(`transport`).
- `NODE_EXTRA_CA_CERTS`는 전역 `fetch`와 `node:https` 모두에 듣는다. 양성 대조는 같은 인증서에 그 변수를 주지 않은 회차가 TLS 검증 오류로 거부된 것이다. 시스템 인증 기관 저장소(`--use-system-ca`, `NODE_USE_SYSTEM_CA`)에 사설 인증 기관을 넣는 길은 시스템 설정을 바꿔야 해서 돌려 보지 않았다.
- `ㄴ`은 고장 심기와 TLS를 붙이지 않았다. `fault`·`callback`·`insecure`·`transport`·`tls` 묶음은 ㄱ으로만 돌았다.

### 의존성과 코드 분량

`.scratch/portal-login/probes/oidc_client/probe/deps.mjs`와 `registry.mjs`와 `loc.mjs`로 쟀다. 설치 크기는 패키지 폴더 안 파일 크기의 합이고, 뿌리 패키지의 값은 레지스트리의 `unpackedSize`와 같았다. 날짜는 2026-11-12T11:24Z에 읽은 것이다.

| 후보 | 패키지 수(전이 포함) | 설치 크기 | 라이선스 | 판과 나온 날 |
|---|---|---|---|---|
| 가 `openid-client` | 3(`jose`, `oauth4webapi` 포함) | 770,234바이트 | MIT 3 | 6.8.9, 2026-11-02 |
| 나 `oauth4webapi` + `jose` | 2 | 548,439바이트 | MIT 2 | 3.8.8, 2026-09-05 / 6.2.17, 2026-11-09 |
| 다 직접 구현 | 0 | 0 | 없음 | 없음 |
| ㄱ 직접 만든 가짜 서버 | 0 | 0 | 없음 | 없음 |
| ㄴ `oidc-provider` | 40 | 1,755,723바이트 | MIT 38, ISC 2 | 9.13.3, 2026-10-29(최신은 9.14.0, 2026-11-11) |
| ㄴ의 타입 `@types/oidc-provider` | 19(`@types/node`와 `undici-types` 포함) | 3,177,785바이트 | MIT 19 | 9.13.1, 2026-10-29 |

- 설치 스크립트를 가진 패키지는 없다. `oidc-provider`는 재던 때 최신(9.14.0)이 나온 지 하루가 안 돼 pnpm의 공급망 유예에 걸려 9.13.3을 적었다(`oidc_client/pnpm-workspace.yaml`의 주석).
- 줄 수(전체/코드). 가 `openid-client.ts` 64/56, 나 `oauth4webapi.ts` 112/99, 다 `hand.ts` 319/273, 함께 쓰는 `contract.ts` 35/22, `node-fetch.ts` 92/80, ㄱ `fake-idp.ts` 305/274(고장 심기와 TLS 포함), ㄴ `fake-idp-provider.ts` 108/98, `browser.ts` 138/121(쿠키와 폼 제출은 ㄴ에만 필요하다), `round.ts` 159/137(2026-11-13에 인자 검사 둘을 서버를 띄우기 전으로 올린 뒤의 값이고 그 전은 156/135였다). 손으로 맞춘 줄바꿈이고 Prettier를 돌린 것이 아니다. 후보 파일에는 변형을 가르는 코드가 섞여 있다.
- 다가 한 검증과 하지 않은 검증의 목록은 `oidc_client/apps/portal/server/oidc/hand.ts` 머리의 주석이 원천이다.

### 돌려 보지 않은 것

`localhost` 이름의 발급자, ㄴ에 고장 심기와 TLS, 시스템 인증 기관 저장소에 넣은 사설 인증 기관, `@types/oidc-provider` 없는 타입 검사, 걸리는 시간, Windows 10 밖의 운영체제.

## 결과: 프록시의 접속 기록과 오류 기록

`.scratch/portal-login/probes/proxy_access_log/probe.py`로 2026-12-27에 쟀고, 설정을 고친 2026-12-28에 다시 쟀다. 마지막 실행은 26회차 모두 측정이다(측정이 아닌 회차 0). 표의 "남음"은 그 회차만 쓰는 비밀 값이 해당 기록의 줄에 있었다는 뜻이다.

| 사례 | 응답 | 접속 기록(고치기 전) | 접속 기록(고친 뒤) | 오류 기록(양쪽 같다) |
|---|---|---|---|---|
| HTTPS 로그인 주소 | 502 | 남음 | 없음 | 남음 |
| HTTP 로그인 주소 | 308 | 남음 | 없음 | 없음 |
| 겹친 `/` | 502 | 남음 | 없음 | 남음 |
| `%6C`로 적은 글자 | 502 | 남음 | 없음 | 남음 |
| 절대 주소 | 502 | 남음 | 없음 | 남음 |
| 너무 긴 주소 | 414 | 남음 | 없음 | 없음 |
| 너무 긴 주소, 겹친 `/` | 414 | 남음 | 남음 | 없음 |
| 너무 긴 주소, `%6C` | 414 | 남음 | 남음 | 없음 |
| 너무 긴 주소, 절대 주소 | 414 | 남음 | 남음 | 없음 |
| 로그인이 아닌 주소(대조) | 502 | 남음 | 남음 | 남음 |
| 로그인 주소가 든 `Referer`(대조) | 502 | 남음 | 남음 | 남음 |
| 로그인 주소처럼 시작하나 정규화하면 다른 주소(`/portal/login/…/../../health`, 대조) | 502 | 남음 | 남음 | 남음 |

- 502는 뒷단 컨테이너를 띄우지 않아서 난 것이다. 뒷단이 떠 있는데 느리거나 연결을 끊는 경우의 오류 기록은 재지 않았다.
- `$uri`로만 가르는 갈래는 HTTPS 로그인 주소를 지우고(대조), 너무 긴 주소(414)는 남겼다. 그 414 줄의 `$uri` 자리가 `-`(빈 값)인 것은 탐침이 찍은 줄을 손으로 봤다. 그래서 설정은 `$uri`가 빈 요청만 요청 줄의 머리로 가른다. 머리로 늘 가르면 정규화해 로그인 주소가 아닌 요청(`/portal/login/…/../../health`)의 `?` 뒤도 지워졌다(2026-12-28 단독 배포 e2e의 빨강).
- 머리로 가르는 그 `map`은 글자 그대로 `메서드 /portal/login/`으로 시작하는 줄만 잡는다. 그래서 414이면서 겹친 `/`, `%6C`, 절대 주소로 적은 요청은 고친 뒤에도 `?` 뒤가 남는다(위 표). 겹친 `/`와 절대 주소는 그 `map`의 식을 넓히면 걸릴 것으로 보지만(정규식을 읽은 어림) `%XX`로 적는 꼴까지 다 잡기는 어렵다. 그런 꼴의 긴 요청은 누가 손으로 지어 보내야 나오고 그때 적히는 값은 보낸 쪽이 넣은 값이라고 보아 넓히지 않았다(어림).
- 오류 기록에 받은 요청 줄과 `Referer`가 글자 그대로 실린 것은 탐침이 찍은 줄을 손으로 봤다. 그 줄의 꼴을 설정으로 바꿀 수 없다는 것은 어림이다(`error_log` 지시문에 꼴을 정하는 인자가 없다고 알고 있으나 nginx 문서를 대 보지 않았다).
