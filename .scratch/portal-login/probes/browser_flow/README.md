# browser_flow: 새 창으로 여는 로그인과 로그아웃의 브라우저 동작

portal-login 명세는 위젯이 든 페이지가 새 창으로 로그인 시작 주소와 로그아웃 주소를 열고, 그 창이 로그인 서버(다른 사이트)를 다녀와 스스로 닫히며, 여는 쪽이 창 손잡이의 `closed`를 보다가 토큰 끝점을 부른다고 설계한다. ADR 0059 Consequences "한계"는 로그인 도중 쿠키에 `SameSite=Strict`를 쓸 수 없다는 것을 "쿠키 규격으로 아는 것이고 브라우저로 재지 않았다(어림)"로 남겼고(그 ADR 54행 [읽음]), ADR 0061은 "사람이 단추를 누른 그 순간에 여는 창은 보통 차단되지 않는다고 알지만 재 보지 않았다(어림)"로 남겼다(그 ADR 21행 [읽음]). `probe.mjs`가 그 동작을 Chromium으로 관찰한다. 제품 코드는 쓰지 않고, 위젯 테스트 페이지와 로그인 서버를 `node:https`로 흉내 낸다. 흉내 낸 서버는 아무것도 거절하지 않고 받은 요청의 `Cookie`와 `Sec-Fetch-Site`를 적기만 한다. 재는 회차, 표지, 띄우는 것은 그 스크립트의 머리 주석이 원천이다.

로그인을 시작하는 길은 둘을 잰다. `login` 회차는 로그인 시작 주소의 GET이 곧바로 302와 쿠키를 내는 길이고, `stopover` 회차는 명세가 고른 길이다. 새 창의 첫 GET이 200의 "들르는 페이지"를 받고, 그 페이지의 스크립트 파일이 같은 출처의 `fetch`로 "시작"(POST)을 불러 좁은 경로의 쿠키와 로그인 서버로 갈 주소를 받은 뒤, 스크립트가 창을 그 주소로 옮긴다. 결과의 A~G는 앞의 길, H는 뒤의 길이다.

근거의 종류는 문장 끝의 꼬리표로 가른다. **[프로브]**는 `.scratch/portal-login/probes/browser_flow/probe.mjs`가 다시 내는 값이다(쟀다). **[손]**은 손으로 돌려 본 것이고 명령을 함께 적는다. **[읽음]**은 파일을 읽은 것이고 파일과 판을 함께 적는다. **[어림]**은 재지도 읽지도 않은 것이다. 설계 추천은 여기 두지 않는다.

## 다시 돌리기

저장소 루트에서 친다.

```bash
node .scratch/portal-login/probes/browser_flow/probe.mjs
```

- 필요한 것: `web/`의 의존성이 설치된 체크아웃(`pnpm -C web install --frozen-lockfile`). 이 체크아웃의 `web/`에 없으면(워크트리) 주 체크아웃의 `web/`을 찾아 쓴다. Playwright가 내려받아 둔 Chromium 두 빌드(`chromium_headless_shell-1243`, `chromium-1243`), `openssl`(Git Bash의 것으로 돌렸다). 네트워크를 타지 않고 hosts 파일을 건드리지 않는다. 스크립트는 아무것도 내려받지 않는다.
- 2026-12-17의 마지막 실행은 208초였다(스크립트가 끝 줄에 찍는 걸린 시간, 한 번. 회차가 268개였던 두 실행은 193초와 183초, 132개였던 실행은 107초, 124개였던 실행은 84초였다). Bash 도구로 돌리면 제한 시간을 600초로 주거나 백그라운드로 돌린다(마지막 실행은 백그라운드로 돌렸다).
- 회차는 빌드 둘 x 회차 이름 75 x 되풀이 2 = 300이다. 회차 이름은 로그인 16, 로그아웃 4, 다른 사이트 6, `chain` 2, 인증서 2, 대조 3, `stopover` 32, `stopover-chain` 2, `stopover-bare` 8이다. 측정이 아닌 회차나 빠진 묶음 표지가 하나라도 있으면 종료 코드 1, 모두 있으면 0이다. 관찰한 값은 기대와 견주지 않는다(찍기만 한다).
- 원본 기록은 `out/results.json`(회차마다 서버가 받은 요청 전부, 여는 쪽 페이지의 상태, 쿠키 저장소), 줄인 것은 `out/summary.json`과 표준 출력의 `요약` 줄이다. `out/`과 스크립트가 만든 인증서는 이 폴더의 `.gitignore`가 무시한다.
- `--flavor headless-shell`이나 `--flavor chromium`으로 빌드 하나만, `--only login/open/`처럼 회차 이름의 앞머리로 일부만, `--repeat 1`로 되풀이를 줄여 돌 수 있다. 걸러서 돌면 걸러진 회차에 기대는 묶음 표지는 "보지 않았다"로 찍힌다. `--only`에 맞는 회차가 하나도 없으면(이름의 철자가 틀렸을 때) 아무것도 띄우지 않고 종료 코드 2로 멈춘다.

## 잰 판

node v24.19.0, Playwright 1.63.0, Chromium 153.0.8010.12(Playwright의 빌드 번호 1243), OpenSSL 1.1.1k, Windows 10(10.0.19045, x64. 운영체제 판은 세션의 환경 정보에서 옮겼다). 2026-12-17.

브라우저 빌드는 둘이다. 둘 다 `headless: true`를 적어 띄운다(headless는 화면에 창을 그리지 않고 도는 방식이다).

| 이름 | 띄운 법 | 무엇인가 |
|---|---|---|
| `headless-shell` | `chromium.launch({ headless: true })` | Playwright의 기본 빌드. CDP `Browser.getVersion`의 product가 `HeadlessChrome/153.0.8010.12`이고 userAgent에 `HeadlessChrome/153.0.8010.12`가 있다 [프로브] |
| `chromium` | `chromium.launch({ headless: true, channel: "chromium", ignoreDefaultArgs: ["--disable-popup-blocking"] })` | 같은 판의 전체 Chromium. product가 `Chrome/153.0.8010.12`이고 userAgent에 `HeadlessChrome/153.0.0.0`이 있다 [프로브]. Playwright가 기본으로 주는 `--disable-popup-blocking`(`playwright-core` 1.63.0의 `lib/coreBundle.js` 34876행 [읽음])을 빼서 팝업 차단을 켰다 |

- 프로브가 "headless로 떴다"고 보는 표지는 뜬 브라우저가 알린 userAgent에 `HeadlessChrome`이 있다는 것이고, 빌드마다 묶음 표지로 본다 [프로브]. 132회차까지의 실행은 `headless`를 적지 않고 띄웠고(Playwright의 기본값에 맡겼다) 이 표지도 없었다. 그 실행들이 headless였다는 것은 product와 회차의 값이 지금과 같았다는 데서 미루어 본 것이다 [어림].
- 창이 화면에 실제로 그려지지 않았는지는 눈으로도 운영체제의 창 목록으로도 보지 않았다. 창을 띄운 브라우저의 userAgent에는 그 글자가 없다는 대조도 두지 않았다(창을 띄우는 회차를 돌리지 않았다) [어림]. 명령줄의 `--headless`는 보지 못했다. CDP `Browser.getBrowserCommandLine`이 `Command line not returned because --enable-automation not set.`로 실패했다 [손](그 호출을 넣은 판으로 `node .scratch/portal-login/probes/browser_flow/probe.mjs --flavor headless-shell --repeat 1 --only stopover/open/redirect/plain/assign --only stopover/open/form-post/coop/replace --only stopover-chain/open`을 한 번 돌렸다. 지금 판에는 그 호출이 없다).
- `channel: "chromium"`이 Chromium의 "새 headless 방식"이라는 것은 Playwright 문서로 아는 것이고 이 자리에서 읽지 않았다 [어림]. 프로브가 본 것은 product의 글자가 다르다는 것과 팝업 차단이 켜진다는 것이다.

## 호스트 이름을 정한 법

- 공개 주소는 `https://portal.site.test:<포트>`, 로그인 서버는 `https://login.idp.test:<포트>`다. 등록 도메인이 `site.test`와 `idp.test`로 다르다. `.test`는 바깥에서 풀리지 않는 이름이라 잘못 나가도 닿을 곳이 없다.
- 이름을 127.0.0.1에 맞추는 것은 프록시다. 스크립트가 그 두 이름으로 가는 CONNECT만 로컬 서버로 잇는 프록시를 띄우고 브라우저를 그 프록시로 띄운다. hosts 파일을 건드리지 않는다. 같은 기능 묶음의 앞선 브라우저 프로브 둘(`.scratch/widget-login-state/probes/logout_fetch/`, `opener_message/`)이 쓴 방법이고, Chromium에만 있는 `--host-resolver-rules`와 달리 다른 엔진을 더할 때도 그대로 쓸 수 있어 골랐다. `portal.localhost`와 `idp.localhost`는 쓰지 않았다. Chromium이 그 둘을 다른 사이트로 다루는지 본 적이 없어서다 [어림].
- 두 호스트가 실제로 다른 사이트로 다뤄졌다는 것은 묶음 표지로 본다. 로그인 서버의 화면에서 돌아온 요청(빌드마다 24개)과 로그인 서버 호스트의 페이지가 연 요청(빌드마다 8개)의 `Sec-Fetch-Site`가 32개 모두 `cross-site`였다 [프로브].

## 쿠키와 회차의 이름

쿠키는 여덟이고 모두 `HttpOnly; Secure`이며 `Domain`을 적지 않는다. 값은 회차 이름표다. 끝의 둘은 `stopover` 회차만 쓴다.

| 쿠키 | 흉내 낸 것 | 속성 | 심는 응답 |
|---|---|---|---|
| `__Host-aos_at` | 운영자의 로그인 쿠키 | `SameSite=Strict; Path=/`(`src/agent_os/http/login_tokens.py` 54행의 속성 [읽음]) | 회차의 첫 탐색(`page.goto`) |
| `op_lax` | 견줄 쿠키 | `SameSite=Lax; Path=/` | 같은 응답 |
| `flow_lax` | 로그인 도중 쿠키 | `SameSite=Lax; Path=/portal/` | 로그인 시작 끝점의 302 |
| `flow_strict` | 견줄 쿠키 | `SameSite=Strict; Path=/portal/` | 같은 응답 |
| `sess_strict` | 로그인 상태 쿠키 | `SameSite=Strict; Path=/portal/` | 돌아오는 끝점의 응답 |
| `sess_lax` | 로그인 상태 쿠키 | `SameSite=Lax; Path=/portal/` | 같은 응답 |
| `tx_lax` | 좁은 경로의 로그인 도중 쿠키 | `SameSite=Lax; Path=/portal/login/s` | "시작"(`POST /portal/login/s/start`)의 응답. 돌아오는 끝점의 응답이 지운다(`Max-Age=0`) |
| `tx_strict` | 견줄 쿠키 | `SameSite=Strict; Path=/portal/login/s` | 같은 응답이 심고 지운다 |

- **여는 법**은 둘이다. `open`은 단추를 누른 처리 안에서 `window.open(같은 출처의 주소, "_blank")`, `link`는 `<a target="_blank" rel="noopener">`를 누르는 것이다.
- **로그인 서버의 답**은 넷이다. `redirect`는 화면 없이 302로 돌려보낸다. `form-get`과 `link`는 로그인 화면(HTML)을 보이고 사람이 누른 폼 GET이나 링크가 돌아오는 주소로 간다. `form-post`는 로그인 화면을 보이고 사람이 누른 폼 POST를 로그인 서버가 받아 302로 돌려보낸다.
- **COOP**는 로그인 서버의 모든 응답(화면과 302)이 `Cross-Origin-Opener-Policy: same-origin`을 싣는 갈래다.
- **`chain` 회차**는 B의 해석을 가르려고 둔 갈래다. 로그인 서버 호스트가 낸 페이지에서 사람이 눌러 공개 주소의 로그인 시작 주소를 열고(`open`은 `window.open`, `link`는 `<a target="_blank">`), 그 창이 화면 없는 302만으로 로그인 서버를 다녀와 돌아오는 주소에 닿는다. 로그인 회차의 `redirect` 갈래와 다른 점은 그 탐색을 시작한 문서가 공개 주소의 페이지가 아니라 다른 사이트의 페이지라는 것 하나다.
- **`stopover` 회차**는 명세가 고른 흐름이고 이름은 `stopover/<여는 법>/<로그인 서버의 답>/<plain|coop>/<assign|replace>`다. 여는 법 둘, 로그인 서버의 답 넷, COOP 둘은 로그인 회차와 같고, 끝 토막은 스크립트가 창을 옮기는 법(`location.assign`, `location.replace`)이다. 갈래는 32가지다. 차례는 이렇다.
  1. 공개 주소의 페이지에서 사람이 눌러 `/portal/login/s`를 새 창으로 연다.
  2. 서버가 그 GET에 200의 "들르는 페이지"를 낸다. 이 페이지는 인라인 스크립트와 인라인 스타일이 없고 같은 출처의 스크립트 파일 하나(`/portal/assets/stopover.js`)를 싣는다. 응답에는 위젯 테스트 페이지가 페이지 응답에 다는 CSP를 글자 그대로 달았다(`web/apps/portal/server/handler.ts` 62~63행의 `PAGE_CSP`, 커밋 754a3be4 [읽음]).
  3. 그 스크립트가 `fetch("/portal/login/s/start?…", { method: "POST", credentials: "same-origin" })`를 부른다. 서버가 `tx_lax`와 `tx_strict`를 심고 로그인 서버로 갈 주소를 JSON으로 답한다.
  4. 대조로 스크립트가 같은 출처의 `fetch` 둘을 더 보낸다. 쿠키의 경로 안(`/portal/login/s/peek`)과 경로 밖(`/portal/login/t/peek`, 다른 항목의 자리)이다. **이 둘은 명세의 스크립트에 없는 요청이다.** 좁은 경로의 쿠키가 저장됐고 경로 안에만 실린다는 것을 같은 회차에서 보려고 넣었다.
  5. 스크립트가 창을 로그인 서버의 주소로 옮긴다. 그 창에서 사람이 누른 것은 없다. 옮기기 직전의 `navigator.userActivation.isActive`, `document.readyState`, `history.length`를 알림(`sendBeacon`)으로 남긴다.
  6. 로그인 서버가 답한다(넷 가운데 하나). 창이 `/portal/login/s/callback`으로 돌아온다.
  7. 그 응답이 `sess_strict`와 `sess_lax`를 심고 `tx_lax`와 `tx_strict`를 지우며 200의 "돌아온 페이지"를 낸다(같은 CSP, 스크립트 파일 `/portal/assets/returned.js`). 그 스크립트가 뜨자마자 `window.close()`를 부른다.
  8. 여는 쪽 페이지가 손잡이의 `closed`를 보고 토큰 끝점(`/portal/sites/x/token`)을 부른다. 그 뒤 프로브가 여는 쪽 페이지의 단추를 눌러 그 끝점을 한 번 더 부르게 하고, 새 탭의 `page.goto`로 경로 밖(`/portal/echo`)과 경로 안(`/portal/login/s/peek`)을 연다.
- **`stopover-chain` 회차**는 H의 갈래다. 로그인 서버 호스트가 낸 페이지에서 사람이 눌러 공개 주소의 들르는 페이지를 연다(`open`은 `window.open`, `link`는 `<a target="_blank">`). 흉내 낸 서버는 거절하지 않고 들르는 페이지를 낸다. 로그인 서버는 화면 없이 302로 답하고 COOP는 없으며 창은 `location.assign`으로 옮긴다. `chain` 회차와 다른 점은 로그인을 시작하는 길(302가 아니라 들르는 페이지와 "시작" POST) 하나다.
- **`stopover-bare` 회차**도 H의 갈래다. `stopover` 회차에서 위 4의 대조 `fetch` 둘을 뺀 것이고, 들르는 페이지의 스크립트가 명세의 스크립트처럼 "시작"의 답을 받자마자 창을 옮긴다(`location.assign`). 대조 `fetch`가 결과를 바꾸지 않았는지를 가르려고 두었다. 대표 갈래 여덟(여는 법 2 x 로그인 서버의 답 `redirect`·`form-post` x COOP 2)만 돈다.
- **누른 것**은 `page.mouse.click(좌표)`다. 브라우저에 진짜 입력 이벤트를 넣는다. 회차마다 그 `click` 이벤트의 `isTrusted`가 참인 것을 표지로 본다.
- **창이 닫혔다**는 그 회차에 새로 생긴 페이지 타깃이 3초 안에 브라우저의 타깃 목록(CDP `Target.getTargets`)에서 사라졌다는 뜻이다.

## 결과

2026-12-17의 마지막 실행(여섯째)이다. 300회차 모두 측정이고 빠진 묶음 표지가 없으며 종료 코드 0이다. 아래 값은 꼬리표가 없으면 모두 [프로브]다. 두 빌드의 값은 "대조" 표의 팝업 차단 한 줄만 달랐고, 되풀이마다 다른 값은 없었다(출력에 "되풀이마다 달랐다"가 찍힌 줄이 0개다 [손], `out/stdout.txt`를 Grep으로 봤다).

A~G와 "대조"의 132회차는 회차가 132개였던 실행(같은 날의 셋째 실행)과 값이 같았다 [손](그 실행의 `out/summary.json` 사본과 마지막 실행의 것을 세션 스크래치의 node 스크립트로 견줬다. 빌드마다 회차 이름 33개, 모두 66개의 줄인 결과가 JSON 글자 그대로 같았고, 그때의 묶음 표지 9개도 같은 값으로 있었다. 사본과 스크립트는 커밋하지 않았다). A~G의 글에서 셋째 실행의 `out/results.json`에서 옮겼다고 적은 원본 기록 세 자리(B의 쿠키 한 줄, D의 밀리초 둘)는 그때의 것이다. `out/`은 실행마다 덮이므로 지금의 `out/results.json`에서는 이름표와 포트와 밀리초가 다르다.

### A. 누른 처리 안에서 연 로그인 시작 요청

| 여는 법 | 서버가 받은 `Sec-Fetch-Site` | `Sec-Fetch-User` | 실린 쿠키 |
|---|---|---|---|
| `open` | `same-origin` | `?1` | `__Host-aos_at`(Strict), `op_lax`(Lax) |
| `link` | `same-origin` | `?1` | `__Host-aos_at`(Strict), `op_lax`(Lax) |

- 로그인 회차 16가지(여는 법 2 x 로그인 서버의 답 4 x COOP 2) 모두 같은 값이었다.
- 팝업 차단을 켠 `chromium` 빌드에서도 누른 처리 안의 `window.open`은 손잡이를 돌려줬고 요청이 서버에 닿았다. 같은 빌드에서 누르지 않고 부른 `window.open`은 `null`을 돌려줬다(아래 "대조").

### B. 로그인 서버에서 돌아오는 요청(최상위 창의 GET)

| 로그인 서버의 답 | `Sec-Fetch-Site` | 실린 쿠키 | Strict 쿠키 |
|---|---|---|---|
| `redirect`(화면 없이 302) | `cross-site` | `flow_lax`, `flow_strict`, `__Host-aos_at`, `op_lax` | **실렸다** |
| `form-get`(화면, 누른 폼 GET) | `cross-site` | `flow_lax`, `op_lax` | 실리지 않았다 |
| `link`(화면, 누른 링크) | `cross-site` | `flow_lax`, `op_lax` | 실리지 않았다 |
| `form-post`(화면, 누른 폼 POST 뒤 302) | `cross-site` | `flow_lax`, `op_lax` | 실리지 않았다 |

- 여는 법(`open`, `link`)과 COOP의 있고 없음은 이 표의 값을 바꾸지 않았다.
- Lax 쿠키는 네 갈래 모두에서 실렸다.
- Strict 쿠키가 실리지 않은 회차에서도 그 쿠키는 저장되어 있었다. 같은 회차 끝의 같은 출처 `fetch` POST와 `page.goto` 탐색에 여섯 쿠키가 모두 실렸다(양성 대조).
- 화면 없는 302 갈래의 원본 기록 한 줄(셋째 실행(132회차)의 `out/results.json`에서 `headless-shell` 빌드의 `login/open/redirect/plain` 첫 회차를 Read로 열어 손으로 옮겼다 [손]): 돌아오는 요청의 `"cookie": "flow_lax=r1xae3f2fbc; flow_strict=r1xae3f2fbc; __Host-aos_at=r1xae3f2fbc; op_lax=r1xae3f2fbc"`, `"secFetchSite": "cross-site"`, `"secFetchUser": "?1"`, `"referer": "https://portal.site.test:65504/"`. 쿠키의 값은 그 회차의 이름표이고 포트는 그 실행이 받은 빈 포트다.

B의 갈래(`chain` 회차). 같은 화면 없는 302 사슬을 다른 사이트의 페이지가 시작하게 한 것이다.

| 본 것 | `Sec-Fetch-Site` | 실린 쿠키 | Strict 쿠키 |
|---|---|---|---|
| 로그인 서버 호스트의 페이지가 연 로그인 시작 요청 | `cross-site` | `op_lax` | 실리지 않았다 |
| 그 창이 화면 없는 302로 돌아오는 요청 | `cross-site` | `flow_lax`, `op_lax` | 실리지 않았다 |
| 그 뒤 같은 컨텍스트의 같은 출처 탐색(`page.goto`) | `none` | 여섯 쿠키 모두 | 실렸다(양성 대조) |

- 여는 법 둘(`open`, `link`)의 값이 같았고, 두 갈래 모두 끝난 페이지에서 창이 닫혔다.
- 이 갈래의 로그인 시작 요청에는 운영자 쿠키(`__Host-aos_at`)가 실리지 않았다. 흉내 낸 서버는 거절하지 않으므로 302를 그대로 냈다.

### C. 돌아오는 응답이 심은 쿠키와 그 뒤의 토큰 요청

| 본 것 | 값 |
|---|---|
| 돌아오는 응답의 `Set-Cookie` 뒤 쿠키 저장소(`context.cookies()`) | `sess_strict`와 `sess_lax`가 모두 있다(여섯 쿠키 모두) |
| 여는 쪽 창의 `fetch("/portal/sites/x/token", { method: "POST", credentials: "same-origin" })` | `Sec-Fetch-Site: same-origin`. `sess_strict`, `sess_lax`를 포함해 여섯 쿠키가 모두 실렸다 |

- 로그인 회차 16가지 모두 같은 값이었다. 돌아오는 요청에 Strict 쿠키가 실리지 않은 갈래(화면을 거친 갈래)에서도 그 응답이 낸 `SameSite=Strict` 쿠키는 저장됐다.
- 이 토큰 요청은 창이 닫힌 뒤 스크립트가 단추를 눌러 보낸 것이다. 여는 쪽이 `closed`를 보고 저절로 보낸 요청은 D의 표에 있다.

### D. 끝난 페이지의 `window.close()`와 여는 쪽의 손잡이

| 여는 법 | 로그인 서버의 답 | COOP | 창이 닫혔나 | 끝난 페이지의 `history.length` | 끝난 페이지의 `window.opener` | 여는 쪽이 손잡이로 본 것 |
|---|---|---|---|---|---|---|
| `open` | `redirect` | 없음 | 닫혔다 | 1 | 있다 | `closed`가 참이 되는 것을 봤다. 그때 저절로 보낸 토큰 POST는 돌아오는 요청 뒤에 닿았고 로그인 상태 쿠키 둘이 실렸다 |
| `open` | `form-get`, `link`, `form-post` | 없음 | 닫혔다 | 2 | 있다 | 로그인 화면이 떠 있는 동안 `closed`는 거짓, 창이 닫힌 뒤 참. 저절로 보낸 토큰 POST는 돌아오는 요청 뒤에 닿았고 로그인 상태 쿠키 둘이 실렸다 |
| `open` | `redirect` | 있음 | 닫혔다 | 1 | `null` | `closed`가 참이 되는 것을 봤다. 저절로 보낸 토큰 POST는 돌아오는 요청 뒤에 닿았고 로그인 상태 쿠키 둘이 실렸다 |
| `open` | `form-get`, `link`, `form-post` | 있음 | 닫혔다 | 2 | `null` | **로그인 화면이 떠 있는 동안 이미 `closed`가 참이었다.** 저절로 보낸 토큰 POST는 돌아오는 요청보다 먼저 닿았고 로그인 상태 쿠키가 없었다(실린 것은 `__Host-aos_at`, `op_lax`, `flow_lax`, `flow_strict`) |
| `link` | `redirect` | 없음, 있음 | 닫혔다 | 1 | `null` | 손잡이가 없다 |
| `link` | `form-get`, `link`, `form-post` | 없음, 있음 | 닫혔다 | 2 | `null` | 손잡이가 없다 |

- 로그인 회차 16가지 모두에서 창이 닫혔다. 콘솔에 닫기를 거절하는 문구는 없었다.
- `window.open`이 돌려준 손잡이의 `closed`는 연 직후에는 모든 갈래에서 거짓이었다.
- COOP가 붙은 화면 갈래의 원본 기록(셋째 실행(132회차)의 `out/results.json`에서 `chromium` 빌드의 `login/open/form-post/coop` 첫 회차를 Read로 열어 손으로 옮겼다 [손]): 여는 쪽이 창을 연 지 109밀리초 뒤의 첫 확인에서 `closed`가 참이었다. 서버가 저절로 보낸 토큰 POST를 받은 것은 창을 연 지 111밀리초 뒤, 로그인 서버가 사람이 누른 폼 POST를 받은 것은 532밀리초 뒤, 돌아오는 요청이 닿은 것은 538밀리초 뒤다.
- 창을 연 뒤 `closed`가 처음 참으로 보인 때(셋째 실행(132회차)의 `out/results.json`에서 `openedToFirstClosedMs`를 Grep으로 뽑아 회차 순서에 손으로 맞췄다 [손]): COOP가 붙은 화면 갈래 12회차는 101~211밀리초, COOP가 없는 화면 갈래 12회차는 500~615밀리초였다. 스크립트는 로그인 화면이 뜬 것을 확인하고 나서 그 화면의 단추를 누른다.
- COOP가 붙은 화면 갈래에서도 로그인을 마친 뒤 다시 보낸 토큰 POST에는 로그인 상태 쿠키 둘이 실렸다(C의 표).
- 여는 쪽이 `closed`를 보는 간격은 100밀리초다. 명세의 1초보다 짧게 두어 언제 참이 되는지 보았다.

### E. 새 창으로 여는 로그아웃(GET)

| 본 것 | 값 |
|---|---|
| 로그아웃 요청의 `Sec-Fetch-Site`와 `Sec-Fetch-User` | `same-origin`, `?1` |
| 로그아웃 요청에 실린 쿠키 | `sess_strict`, `sess_lax`, `__Host-aos_at`, `op_lax`(Strict와 Lax 모두) |
| 로그인 서버를 거쳐 돌아온 끝난 페이지의 요청 | `Sec-Fetch-Site: cross-site`. 실린 쿠키는 `__Host-aos_at`, `op_lax`. 로그인 상태 쿠키는 없다 |
| 302 응답의 `Set-Cookie`(`Max-Age=0`) 뒤 쿠키 저장소 | `sess_strict`, `sess_lax`가 없다. `__Host-aos_at`, `op_lax`는 남았다 |
| 그 뒤 여는 쪽의 `fetch` POST | 로그인 상태 쿠키가 없다(실린 것은 `__Host-aos_at`, `op_lax`) |
| 끝난 페이지의 `window.close()` | 창이 닫혔다(`history.length` 1) |
| 여는 쪽의 손잡이(`open`) | `closed`가 참이 되는 것을 봤다. 저절로 보낸 토큰 POST는 끝난 페이지의 요청 뒤에 닿았고 로그인 상태 쿠키가 없었다 |

- 네 갈래(여는 법 2 x COOP 2) 모두 같은 값이었다. 다른 것은 끝난 페이지의 `window.opener`뿐이다(`open`에 COOP가 없을 때만 있고 나머지 셋은 `null`).
- 양성 대조: 로그아웃을 부르기 전의 `fetch` POST에는 `sess_strict`, `sess_lax`가 실렸다.
- 이 회차의 로그인 서버는 화면 없이 302로 돌려보낸다. 로그인 서버가 확인 화면을 보이는 로그아웃은 돌리지 않았다.

### F. 다른 사이트의 페이지가 여는 요청과 주소창에 친 것에 해당하는 요청

| 여는 쪽 | 연 주소 | `Sec-Fetch-Site` | 실린 쿠키 | Strict 쿠키 |
|---|---|---|---|---|
| 로그인 서버 호스트의 페이지, 누른 처리 안의 `window.open` | 로그인 시작 | `cross-site` | `op_lax`, `sess_lax` | 실리지 않았다 |
| 로그인 서버 호스트의 페이지, 누른 `<a target="_blank">` | 로그인 시작 | `cross-site` | `op_lax`, `sess_lax` | 실리지 않았다 |
| 로그인 서버 호스트의 페이지, 누른 처리 안의 `window.open` | 로그아웃 | `cross-site` | `op_lax`, `sess_lax` | 실리지 않았다 |
| 로그인 서버 호스트의 페이지, 누른 `<a target="_blank">` | 로그아웃 | `cross-site` | `op_lax`, `sess_lax` | 실리지 않았다 |
| `page.goto` | 로그인 시작 | `none` | `__Host-aos_at`, `op_lax`, `sess_strict`, `sess_lax` | 실렸다 |
| `page.goto` | 로그아웃 | `none` | `__Host-aos_at`, `op_lax`, `sess_strict`, `sess_lax` | 실렸다 |

- 이 회차의 컨텍스트에는 쿠키 넷(`__Host-aos_at`, `op_lax`, `sess_strict`, `sess_lax`)을 먼저 심었고, 재는 요청의 앞과 뒤의 같은 출처 탐색에 넷이 모두 실린 회차만 측정으로 셌다(양성 대조).
- 이 회차의 서버는 요청을 적기만 하고 302를 내지 않는다.

### G. 사설 인증 기관의 인증서를 쓰는 https 페이지

| 브라우저 컨텍스트 | 결과 |
|---|---|
| `ignoreHTTPSErrors: true` | 열렸다(상태 200, 서버에 요청 1개) |
| 그 옵션 없음 | 열리지 않았다. `page.goto`가 `net::ERR_CERT_AUTHORITY_INVALID`로 실패했고 서버에 닿은 요청은 0개다 |

- 인증서 준비의 대조: `openssl verify -CAfile ca.crt server.crt`가 `server.crt: OK`였고, node가 그 인증 기관을 주면 200을 받고 주지 않으면 `UNABLE_TO_VERIFY_LEAF_SIGNATURE`로 실패했다. 인증서가 이름과 사슬에 맞고, 실패의 까닭이 그 인증 기관을 모르는 것이라는 뜻이다.
- A~F와 H의 회차는 모두 `ignoreHTTPSErrors: true`인 컨텍스트에서 돌았고, 여는 쪽 페이지가 있는 회차(로그인, `stopover`)는 그 페이지의 `isSecureContext`가 참인 회차만 측정으로 셌다.

### H. 들르는 페이지를 거치는 로그인(`stopover` 회차, 명세가 고른 흐름)

서버가 받은 요청을 흐름의 차례대로 적는다. 갈래는 32가지(여는 법 2 x 로그인 서버의 답 4 x COOP 2 x 창을 옮기는 법 2)이고 128회차다. 갈래를 적지 않은 줄은 32갈래의 값이 모두 같았다.

| 요청 | `Sec-Fetch-Site` | 실린 쿠키 | Strict 쿠키 |
|---|---|---|---|
| 새 창의 첫 GET(들르는 페이지). 서버가 200을 냈다. `Sec-Fetch-User`는 `?1` | `same-origin` | `__Host-aos_at`, `op_lax` | 실렸다 |
| "시작" POST. 들르는 페이지의 스크립트가 보낸 `fetch`다(`Sec-Fetch-Mode: cors`) | `same-origin` | `__Host-aos_at`, `op_lax` | **운영자 쿠키가 실렸다** |
| 대조: "시작" 뒤 경로 안의 `fetch`(`/portal/login/s/peek`) | 적지 않았다 | `tx_lax`, `tx_strict`, `__Host-aos_at`, `op_lax` | 실렸다 |
| 대조: 그 뒤 경로 밖의 `fetch`(`/portal/login/t/peek`) | 적지 않았다 | `__Host-aos_at`, `op_lax` | 운영자 쿠키만. **`tx_lax`와 `tx_strict`는 없다** |
| 스크립트가 옮긴 창의 인가 요청(로그인 서버가 받았다). `Sec-Fetch-User`는 없다 | `cross-site` | 보지 않는다(다른 사이트다) | |
| 돌아오는 요청, 로그인 서버의 답이 `redirect`. `Sec-Fetch-User`는 없다 | `cross-site` | `tx_lax`, `tx_strict`, `__Host-aos_at`, `op_lax` | **실렸다** |
| 돌아오는 요청, 로그인 서버의 답이 `form-get`, `link`, `form-post`. `Sec-Fetch-User`는 `?1` | `cross-site` | `tx_lax`, `op_lax` | 실리지 않았다(`tx_strict`도 `__Host-aos_at`도) |
| 창이 닫힌 뒤 여는 쪽 페이지의 `fetch` POST(토큰 끝점, `/portal/sites/x/token`) | `same-origin` | `sess_strict`, `sess_lax`, `__Host-aos_at`, `op_lax` | 실렸다 |
| 그 뒤 경로 안의 탐색(`page.goto`로 연 `/portal/login/s/peek`) | 적지 않았다 | `sess_strict`, `sess_lax`, `__Host-aos_at`, `op_lax` | `tx_lax`와 `tx_strict`는 없다(돌아온 응답이 지웠다) |

- "적지 않았다"는 그 요청의 `Sec-Fetch-Site`를 회차의 결과(`facts`)에 넣지 않았다는 뜻이다. 원본 기록(`out/results.json`의 `requests`)에는 있다.
- 여는 법(`open`, `link`), COOP의 있고 없음, 창을 옮기는 법(`assign`, `replace`)은 이 표의 값을 바꾸지 않았다. 돌아오는 요청만 로그인 서버의 답으로 갈렸다.
- **좁은 경로의 `Lax` 쿠키(`tx_lax`)는 돌아오는 요청에 네 방식 모두에서 실렸다.** "시작"의 응답은 `fetch`가 받은 응답인데도 그 `Set-Cookie`가 저장됐다. 같은 회차의 경로 안 `fetch`에 `tx_lax`와 `tx_strict`가 실린 회차만 측정으로 셌다(양성 대조).
- 스크립트가 창을 옮기기 직전에 들르는 페이지가 남긴 값은 128회차 모두 `navigator.userActivation.isActive` 거짓, `document.readyState` `complete`, `history.length` 1이었다. 앞의 것은 표지다(참인 회차는 측정으로 세지 않는다. 아래 "결과를 본 뒤 바꾼 기준").
- 돌아온 응답 뒤 쿠키 저장소(`context.cookies()`)에는 `sess_strict`, `sess_lax`, `__Host-aos_at`, `op_lax`가 있고 `tx_lax`와 `tx_strict`는 없었다.

돌아온 페이지의 `window.close()`와 여는 쪽의 손잡이.

| 여는 법 | 로그인 서버의 답 | COOP | 창을 옮기는 법 | 창이 닫혔나 | 돌아온 페이지의 `history.length` | 돌아온 페이지의 `window.opener` | 여는 쪽이 손잡이로 본 것 |
|---|---|---|---|---|---|---|---|
| `open` | `redirect` | 없음 | `assign` / `replace` | 닫혔다 | 2 / 1 | 있다 | `closed`가 참이 되는 것을 봤다. 그때 저절로 보낸 토큰 POST는 돌아오는 요청 뒤에 닿았고 로그인 상태 쿠키 둘이 실렸다 |
| `open` | `form-get`, `link`, `form-post` | 없음 | `assign` / `replace` | 닫혔다 | 3 / 2 | 있다 | 로그인 화면이 떠 있는 동안 `closed`는 거짓, 창이 닫힌 뒤 참. 저절로 보낸 토큰 POST는 돌아오는 요청 뒤에 닿았고 로그인 상태 쿠키 둘이 실렸다 |
| `open` | `redirect` | 있음 | `assign` / `replace` | 닫혔다 | 2 / 1 | `null` | `closed`가 참이 되는 것을 봤다. 저절로 보낸 토큰 POST는 돌아오는 요청 뒤에 닿았고 로그인 상태 쿠키 둘이 실렸다 |
| `open` | `form-get`, `link`, `form-post` | 있음 | `assign` / `replace` | 닫혔다 | 3 / 2 | `null` | **로그인 화면이 떠 있는 동안 이미 `closed`가 참이었다.** 저절로 보낸 토큰 POST는 돌아오는 요청보다 먼저 닿았고 로그인 상태 쿠키가 없었다(실린 것은 `__Host-aos_at`, `op_lax`) |
| `link` | `redirect` | 없음, 있음 | `assign` / `replace` | 닫혔다 | 2 / 1 | `null` | 손잡이가 없다 |
| `link` | `form-get`, `link`, `form-post` | 없음, 있음 | `assign` / `replace` | 닫혔다 | 3 / 2 | `null` | 손잡이가 없다 |

- 128회차 모두에서 창이 닫혔다. 콘솔에 닫기를 거절하는 문구는 없었다. `location.assign`과 `location.replace`는 돌아온 페이지의 `history.length`만 바꿨고(`assign`이 1 크다) 창 닫기는 가르지 않았다.
- `window.open`이 돌려준 손잡이의 `closed`는 연 직후에는 모든 갈래에서 거짓이었다.
- COOP가 붙은 화면 갈래의 원본 기록(마지막 실행의 `out/results.json`에서 `chromium` 빌드의 `stopover/open/form-post/coop/assign` 첫 회차의 요청을 세션 스크래치의 node 스크립트로 차례대로 찍어 손으로 옮겼다 [손]. 스크립트는 커밋하지 않았다. 밀리초는 여는 쪽 페이지가 창을 연 때부터 센 것이다): 들르는 페이지의 요청이 5밀리초, "시작" POST가 19밀리초, 로그인 서버가 받은 인가 요청이 40밀리초, 여는 쪽이 `closed`가 참인 것을 처음 본 것이 112밀리초, 서버가 저절로 보낸 토큰 POST를 받은 것이 113밀리초, 로그인 서버가 사람이 누른 폼 POST를 받은 것이 499밀리초, 돌아오는 요청이 503밀리초다. 그 회차의 "시작" POST는 `"secFetchSite": "same-origin"`, `"secFetchMode": "cors"`, `"secFetchDest": "empty"`이고 `Referer`가 들르는 페이지의 주소였다.
- 창을 연 뒤 `closed`가 처음 참으로 보인 때(같은 스크립트가 `openedToFirstClosedMs`를 갈래로 모았다 [손]): COOP가 붙은 화면 갈래 24회차는 100~201밀리초, COOP가 없는 화면 갈래 24회차는 500~806밀리초였다. 프로브는 로그인 화면이 뜬 것을 확인하고 0.4초 기다린 뒤 그 화면의 단추를 누른다.
- 다른 사이트 갈래의 원본 기록(같은 방법으로 `headless-shell` 빌드의 `stopover-chain/open` 첫 회차를 옮겼다 [손]): 들르는 페이지의 요청은 `"secFetchSite": "cross-site"`에 쿠키가 `op_lax` 하나, 그 15밀리초 뒤의 "시작" POST는 `"secFetchSite": "same-origin"`에 쿠키가 `__Host-aos_at`와 `op_lax`, 돌아오는 요청은 `"secFetchSite": "cross-site"`에 쿠키가 `tx_lax`, `tx_strict`, `__Host-aos_at`, `op_lax`였다.
- "시작" POST의 나머지 머리(세션 스크래치의 node 스크립트로 `out/results.json`에서 `stopover`, `stopover-bare`, `stopover-chain` 168회차의 "시작" POST를 값마다 모았다 [손]. 스크립트는 커밋하지 않았다): 168개 모두 `Origin`이 공개 주소의 출처(`https://portal.site.test:<포트>`)였고, `Referer`가 들르는 페이지의 주소, `Sec-Fetch-Site: same-origin`, `Sec-Fetch-Mode: cors`, `Sec-Fetch-Dest: empty`였으며 `Sec-Fetch-User`는 없었다. 다른 사이트의 페이지가 연 창(`stopover-chain` 8회차)의 것도 같았다.
- 들르는 페이지와 돌아온 페이지에는 위젯 테스트 페이지의 CSP를 달았고, `stopover` 128회차와 `stopover-bare` 32회차의 콘솔에 CSP 위반 문구는 없었다 [손](`out/results.json`에서 `Refused to`와 `Content Security Policy`를 Grep으로 세어 0줄이었다. 세션 스크래치의 node 스크립트로 세니 콘솔 줄이 남은 회차는 대조 `control/close-driver-tab`의 4회차뿐이었다. `stopover-chain` 회차는 콘솔을 적지 않아 이 셈에 들지 않는다). 두 페이지가 그 CSP 아래에서 스크립트 파일만으로 끝까지 돌았다는 뜻이다. 그 CSP가 인라인 스크립트를 실제로 막는지는 재지 않았다(막히는 것을 보이는 대조가 없다) [어림].

H의 갈래(`stopover-chain` 회차). 다른 사이트의 페이지가 들르는 페이지를 열게 한 것이다. 여는 법 둘(`open`, `link`)의 값이 같았다.

| 본 것 | `Sec-Fetch-Site` | 실린 쿠키 | Strict 쿠키 |
|---|---|---|---|
| 로그인 서버 호스트의 페이지가 연 들르는 페이지의 요청 | `cross-site` | `op_lax` | 실리지 않았다 |
| 그 들르는 페이지의 스크립트가 보낸 "시작" POST | `same-origin` | `__Host-aos_at`, `op_lax` | **운영자 쿠키가 실렸다** |
| 그 창이 화면 없는 302로 돌아오는 요청 | `cross-site` | `tx_lax`, `tx_strict`, `__Host-aos_at`, `op_lax` | **실렸다** |
| 그 뒤 같은 컨텍스트의 같은 출처 탐색(`page.goto`) | 적지 않았다 | `sess_strict`, `sess_lax`, `__Host-aos_at`, `op_lax` | 실렸다(양성 대조) |

- 흉내 낸 서버는 거절하지 않으므로 `cross-site`로 온 첫 GET에도 들르는 페이지를 냈다. 그 뒤는 로그인이 끝까지 갔고(로그인 상태 쿠키가 심겼다) 창이 닫혔다.
- `chain` 회차(B의 갈래)에서는 다른 사이트의 페이지가 연 로그인 시작 요청에도, 그 창이 돌아오는 요청에도 Strict 쿠키가 실리지 않았다. 두 회차에서 다른 것은 로그인을 시작하는 길뿐이다.

H의 갈래(`stopover-bare` 회차). 대조 `fetch` 둘을 뺀 들르는 페이지다. 여덟 갈래 32회차다.

| 본 것 | 값 |
|---|---|
| 대조 `fetch`가 서버에 닿았나 | 닿지 않았다(표지다) |
| 같은 갈래의 `stopover` 회차(`assign`)와 견준 값 | 대조 `fetch`의 쿠키 말고는 32짝 모두 같았다 [손] |

- 견준 것은 회차의 결과(`facts`)에서 대조 `fetch`의 쿠키를 뺀 전부다. 들르는 페이지의 요청, "시작" POST, 창을 옮길 때의 세 값, 인가 요청, 돌아오는 요청, 돌아온 뒤의 쿠키, 창 닫힘과 `history.length`와 `window.opener`, 손잡이가 든다(세션 스크래치의 node 스크립트가 `out/results.json`에서 빌드와 되풀이 차례가 같은 회차끼리 JSON 글자로 견줬다. 스크립트는 커밋하지 않았다).
- 이 회차에는 좁은 경로의 쿠키가 저장됐다는 양성 대조가 없다. 화면을 거친 갈래의 "돌아오는 요청에 `tx_strict`가 실리지 않았다"는 같은 갈래의 `stopover` 회차의 대조에 기댄다.

302로 시작하는 길(`login` 회차)과 견준 것. 같은 실행에서 여는 법, 로그인 서버의 답, COOP, 빌드, 되풀이 차례가 같은 회차끼리 짝지어(128짝) 열여섯 값을 견줬다 [손](세션 스크래치의 node 스크립트가 `out/results.json`을 읽어 견줬다. 스크립트는 커밋하지 않았다. `tx_lax`와 `tx_strict`는 `flow_lax`와 `flow_strict`로 읽었다. 견준 값은 첫 요청의 `Sec-Fetch-Site`·`Sec-Fetch-User`·쿠키, 돌아오는 요청의 `Sec-Fetch-Site`·`Sec-Fetch-User`·쿠키, 돌아온 뒤의 저장소와 토큰 POST의 쿠키, 창 닫힘, 돌아온 페이지의 `history.length`와 `window.opener`, 손잡이의 다섯 값이다).

| 값 | `login` 회차 | `stopover` 회차 | 갈래 |
|---|---|---|---|
| 돌아오는 요청의 `Sec-Fetch-User` | `?1` | 없다 | 로그인 서버의 답이 `redirect`인 갈래. 화면을 거친 갈래는 둘 다 `?1` |
| 돌아온 페이지의 `history.length` | 1(`redirect`), 2(화면) | `assign`이면 2, 3. `replace`면 1, 2로 같다 | `assign` 갈래 |
| 돌아온 뒤 저장소와 토큰 POST(프로브가 단추를 눌러 보낸 것과 여는 쪽이 `closed`를 보고 저절로 보낸 것)의 로그인 도중 쿠키 | `flow_lax`, `flow_strict`가 남아 실렸다 | `tx_lax`, `tx_strict`가 없다 | 모든 갈래. 브라우저의 차이가 아니라 흐름의 차이다. `login` 회차의 돌아오는 응답은 그 쿠키를 지우지 않고 경로가 `/portal/`이다 |
| COOP 화면 갈래에서 저절로 먼저 나간 토큰 POST의 쿠키 | `__Host-aos_at`, `op_lax`, `flow_lax`, `flow_strict` | `__Host-aos_at`, `op_lax` | 같은 까닭이다(토큰 끝점은 좁은 경로 밖이다) |

- 나머지 값은 128짝 모두 같았다 [손](같은 스크립트). 돌아오는 요청의 `Sec-Fetch-Site`와 실린 쿠키(로그인 도중 쿠키의 이름만 바꿔 읽으면), 창 닫힘, 돌아온 페이지의 `window.opener`, 손잡이의 `closed`가 보인 때가 그렇다.
- 견줄 짝이 없는 것은 "시작" POST다. `login` 회차의 로그인 시작 요청은 문서 탐색(GET)이고 `stopover` 회차의 "시작"은 들르는 페이지가 보낸 `fetch` POST다. 같은 출처의 페이지가 연 창에서는 둘 다 운영자 쿠키가 실렸고(A의 표와 위 표), 다른 사이트의 페이지가 연 창에서는 갈렸다(`chain`은 실리지 않았고 `stopover-chain`은 실렸다).

### 대조

| 대조 | `headless-shell` | `chromium` |
|---|---|---|
| 페이지가 열지 않은 탭(Playwright의 `context.newPage()`)에서 끝난 페이지와 같은 페이지가 `window.close()`를 부른다. `history.length`는 2다 | 닫히지 않았다. 콘솔에 `Scripts may close only the windows that were opened by them.` | 같다 |
| 누르지 않고(타이머로) 부른 `window.open`. 부르는 순간 `navigator.userActivation.isActive`는 거짓이다 | 손잡이를 돌려줬고 요청이 서버에 닿았다(팝업 차단이 없다) | `null`을 돌려줬고 서버에 닿은 요청이 없다(팝업 차단이 막았다) |
| 누른 것이 없는 페이지에서 `page.evaluate`로 돌린 코드가 본 `navigator.userActivation.isActive` | 참 | 참 |

## 측정 아님으로 센 회차

전체 실행은 2026-12-17에 여섯 번이었다.

- 첫 실행: 8회차(빌드 둘 x 대조 둘 x 되풀이 2). 까닭은 아래 "결과를 본 뒤 바꾼 기준"의 첫 항목이고 종료 코드는 1이었다. 그 실행의 로그인, 로그아웃, 다른 사이트, 인증서 회차 116개는 모두 측정이었다.
- 둘째 실행(대조를 고친 뒤): 0회차(124회차 모두 측정), 종료 코드 0.
- 셋째 실행(`chain` 회차를 더한 뒤): 0회차(132회차 모두 측정), 종료 코드 0. 빠진 묶음 표지도 없었다. 107초.
- 넷째 실행(`stopover` 회차와 `stopover-chain` 회차와 headless 표지를 더한 뒤): 그 판은 0회차로 셌다(268회차 모두 측정, 종료 코드 0, 193초). 그런데 그 실행의 `stopover` 128회차 가운데 32회차는 지금의 표지로는 측정이 아니다. 창을 옮길 때 들르는 페이지의 `navigator.userActivation.isActive`가 참이었다(아래 "결과를 본 뒤 바꾼 기준"의 끝 항목). 그 실행의 값은 위 "결과"에 쓰지 않았다.
- 다섯째 실행(그 표지를 더하고 프로브가 새 창을 건드리는 때를 늦춘 뒤): 0회차(268회차 모두 측정), 종료 코드 0, 183초. 빠진 묶음 표지도 없었다. `stopover` 128회차 모두 그 값이 거짓이었다. 이 실행의 `out/`은 사본을 남기지 않은 채 다음 실행이 덮었다. 그래서 위 "결과"의 값과 [손]으로 옮긴 밀리초는 모두 마지막 실행의 것이다.
- 마지막 실행(여섯째, `stopover-bare` 회차를 더한 뒤): 0회차(300회차 모두 측정), 종료 코드 0, 208초. 빠진 묶음 표지도 없었다. `stopover` 128회차와 `stopover-bare` 32회차 모두 그 값이 거짓이었다.

마지막 실행 뒤에 스크립트를 한 군데 고쳤고 전체 실행은 다시 하지 않았다. PR 직전 리뷰(CodeRabbit CLI)가 `--only`에 맞는 회차가 하나도 없으면 회차 0개로 종료 코드 0이 난다고 짚어, 인자를 검사하는 자리에서 재기 전에 종료 코드 2로 멈추게 했다. 회차의 표지와 판정, 서버와 페이지는 건드리지 않았으므로 위 "결과"의 값은 마지막 실행의 것 그대로다. 고친 뒤 두 번 돌려 봤다 [손]. `--only stopovr`는 "맞는 회차가 없다"를 찍고 종료 코드 2로 끝났고, `--only tls/strict --flavor headless-shell --repeat 1`은 "회차 1, 측정 1, 측정 아님 0, 빠진 표지 0"을 찍고 종료 코드 0으로 끝났다. 둘째 실행이 덮은 `out/results.json`과 `out/summary.json`은 미리 떠 둔 마지막 실행의 사본으로 되돌렸다.

## 결과를 본 뒤 바꾼 기준

- 첫 판의 대조는 "페이지가 열지 않았고 방문 기록이 하나인 탭"과 "둘인 탭" 둘이었고, Playwright의 `context.newPage()`로 연 탭을 한 번 보내면 `history.length`가 1, 두 번 보내면 2라고 미리 적었다. 첫 전체 실행에서 그 값은 2와 3이었고(처음의 `about:blank`가 하나로 세어졌다), 방문 기록의 길이가 뜻한 값과 다르다는 표지에 걸려 여덟 회차가 측정이 아닌 것으로 빠졌다. 대조를 "한 번 보낸 탭, `history.length` 2" 하나(`control/close-driver-tab`)로 고쳤다. 방문 기록이 하나인 페이지가 열지 않은 탭은 이 방법으로 만들 수 없어 대조에서 뺐다.
- 같은 때에 `control/evaluate-activation`을 더했다. 스크립트 머리 주석의 전제(`page.evaluate` 안의 코드는 누른 것이 없어도 `navigator.userActivation.isActive`가 참이다)를 손으로 본 것에서 프로브가 다시 내는 값으로 옮긴 것이다.
- 둘째 실행의 B를 본 뒤 `chain/open`과 `chain/link`를 더했다. 화면 없는 302로 돌아온 요청에 Strict 쿠키가 실린 것을 두고, "로그인 서버가 화면을 보이지 않아서"와 "그 탐색을 시작한 문서가 공개 주소의 페이지여서"를 가를 갈래가 없었기 때문이다. 새 회차는 화면 없는 302 사슬은 그대로 두고 시작한 문서만 다른 사이트의 페이지로 바꾼다. 앞선 회차의 표지와 판정은 건드리지 않았다.
- 로그인, 로그아웃, 다른 사이트, 인증서 회차의 표지와 판정은 여섯 실행 동안 바꾸지 않았다. 그 회차들의 값은 앞의 세 실행이 같았다 [손](첫 실행과 둘째 실행의 `요약` 줄을 읽고, 셋째 실행의 출력 `out/stdout.txt`에서는 그 값을 글자 그대로 적은 패턴에 맞는 줄의 수를 Grep으로 세어 회차 수와 맞췄다. "되풀이마다 달랐다"가 찍힌 줄은 0개였다). 셋째 실행과 넷째·다섯째·마지막 실행도 같았다 [손](위 "결과"의 머리에 적은 견줌을 넷째 실행과 다섯째 실행의 `out/summary.json`에도 그 실행 바로 뒤에 똑같이 했다. `chain`과 대조까지 66개가 모두 같았다. 다섯째 실행의 것은 사본이 없어 지금은 다시 견줄 수 없다).
- 셋째 실행 뒤, 셀프 리뷰의 지적을 받아 `stopover` 회차 32갈래와 `stopover-chain` 회차 2갈래를 더했다. 로그인 회차가 재는 길(로그인 시작 주소의 GET이 곧바로 302와 `Path=/portal/`의 쿠키를 낸다)이 명세가 고른 길(200의 들르는 페이지, `fetch` POST인 "시작"이 좁은 경로의 쿠키를 낸다, 스크립트가 창을 옮긴다)과 달라, 명세의 길은 돌려 본 적이 없었기 때문이다. 앞선 회차의 표지와 판정은 건드리지 않았고 새 회차는 차례의 끝에 두었다. 앞선 회차와 함께 쓰는 것 가운데 고친 것은 넷이다. 여는 쪽 페이지가 `item`과 `nav`를 받는다(주지 않으면 앞선 회차와 글자 그대로 같은 주소를 연다). 공개 주소의 서버가 자기가 낸 상태 코드를 요청 기록에 적는다. 다른 사이트의 페이지가 `through=stopover`를 받는다. 브라우저를 `headless: true`를 적어 띄운다(전에는 적지 않았다).
- 같은 때에 묶음 표지 "headless로 떴다"를 더했다. 첫 판은 브라우저의 명령줄에 `--headless`가 있는지를 봤는데 그 CDP 호출이 실패해(위 "잰 판") 회차 셋만 돌린 부분 실행이 빠진 표지 1개, 종료 코드 1로 끝났다. 표지를 userAgent의 `HeadlessChrome`으로 바꿨다.
- 넷째 실행의 결과를 본 뒤 `stopover` 회차에 표지 하나를 더했다. "스크립트가 창을 옮기기 직전에 들르는 페이지의 `navigator.userActivation.isActive`가 거짓이다"이다. 넷째 실행에서 `link`로 열고 로그인 화면을 거치는 갈래 48회차 가운데 32회차가 그 값이 참이었고, 그 회차의 인가 요청에는 `Sec-Fetch-User: ?1`이 실려 있었다(나머지 96회차는 거짓이고 그 머리가 없었다) [손](세션 스크래치의 node 스크립트로 넷째 실행의 `out/results.json` 사본에서 갈래마다 셌다. `open`으로 연 화면 갈래 48회차와 화면 없는 갈래 32회차는 모두 거짓이었다). 그 창에서 사람이 누른 것(프로브의 마우스 입력)은 없었다. 까닭으로 본 것은 프로브 자신이다. 화면 갈래에서 프로브는 새 창에 로그인 화면의 단추가 뜨기를 Playwright의 `waitForSelector`로 기다리는데, 그 기다림이 들르는 페이지가 아직 떠 있을 때 시작되면 Playwright가 그 문서 안에서 코드를 돌리고, 그렇게 돌린 코드는 누른 것이 없어도 그 문서에 활성화를 준다(대조 `control/evaluate-activation`이 `page.evaluate`로 잰다 [프로브]. `waitForSelector`가 같은 길로 코드를 돌린다는 것은 Playwright의 코드로 확인하지 않았다 [어림]). 고친 것은 둘이다. 화면 갈래에서 로그인 서버가 인가 요청을 받은 뒤에만 새 창을 건드린다. 그리고 위 표지로 그런 회차를 측정에서 뺀다. 고친 뒤 그 값이 참인 회차는 없었다(`link` 화면 갈래 둘과 `stopover-chain`만 세 번씩 돌린 부분 실행 60회차, 다섯째 실행의 `stopover` 128회차, 마지막 실행의 `stopover` 128회차와 `stopover-bare` 32회차 [프로브]). 달라진 것이 기다리는 때 하나뿐인데 32회차가 0회차가 됐으므로 프로브가 까닭이라는 풀이와 맞는다. "`rel="noopener"` 링크로 연 창은 누른 것을 물려받는다"는 다른 풀이는 화면 없는 `link` 갈래 16회차가 넷째 실행에서도 모두 거짓이었다는 것과 맞지 않는다 [손](같은 스크립트). `open`으로 연 화면 갈래에서는 왜 한 번도 나지 않았는지는 모른다 [어림].
- 넷째 실행에서 그 값이 참이었던 32회차는 그 값과 인가 요청의 `Sec-Fetch-User` 말고는 거짓이었던 회차와 값이 같았다 [손](세션 스크래치의 node 스크립트로 넷째 실행의 `out/results.json` 사본과 마지막 실행의 것에서 `stopover` 128회차를 값마다 모아 찍고 두 출력을 `diff`로 견줬다. "창을 옮길 때"와 "인가 요청" 말고는 두 실행에서 같은 갈래에 같은 값이 모였다. 들르는 페이지의 요청, "시작" POST, 대조 `fetch` 둘, 돌아오는 요청, 돌아온 뒤의 쿠키, 창 닫힘, `history.length`와 `window.opener`, 손잡이가 그렇다. 그 밖에 달랐던 줄은 `closed`가 처음 참으로 보인 밀리초와, 넷째 실행에 없던 `stopover-bare`의 셈이다). 그래도 "사람이 누르지 않은 이동"을 잰 것이 아니므로 넷째 실행의 값은 결과에 쓰지 않는다.
- 다섯째 실행 뒤 `stopover-bare` 회차 여덟 갈래를 더했다. `stopover` 회차의 들르는 페이지는 명세의 스크립트에 없는 대조 `fetch` 둘을 보낸 뒤에 창을 옮기는데, 그 둘이 값(쿠키, 창을 옮길 때의 활성화, 창 닫기)을 바꾸지 않았는지를 가를 갈래가 없었기 때문이다. 새 회차는 그 둘을 뺀 들르는 페이지로 대표 갈래만 돈다. `stopover` 회차의 표지는 그대로이고, 새 회차에서는 "대조 `fetch`가 한 번씩 닿았고 경로 안의 것에 `tx_lax`와 `tx_strict`가 실렸다"는 표지 자리에 "대조 `fetch`가 서버에 닿지 않았다"를 본다. 앞선 회차와 함께 쓰는 것 가운데 고친 것은 여는 쪽 페이지가 `bare`를 받는다는 것 하나다(주지 않으면 앞선 회차와 글자 그대로 같은 주소를 연다). 새 회차는 차례의 끝에 두었다.

## 읽는 법

- **돌아오는 요청에 Strict 쿠키가 실리는지는 그 탐색을 시작한 문서로 갈렸다.** 공개 주소의 페이지가 시작해(누른 `window.open`이나 링크) 화면 없이 302만으로 돌아온 요청에는 `SameSite=Strict` 쿠키(`flow_strict`, `__Host-aos_at`)가 실렸다 [프로브]. 사람이 로그인 서버의 화면에서 눌러 돌아온 요청(시작한 문서는 로그인 서버의 화면)에는 실리지 않았다 [프로브]. "화면이 없어서 실렸다"와 "시작한 문서가 같은 사이트여서 실렸다"는 `chain` 회차가 가른다. 화면 없는 302 사슬은 같은데 시작한 문서만 다른 사이트의 페이지로 바꾸니 Strict 쿠키가 실리지 않았다 [프로브]. 세 경우 모두 돌아오는 요청의 `Sec-Fetch-Site`는 `cross-site`였으므로, 이 빌드에서 `Sec-Fetch-Site: cross-site`인 요청이라고 해서 Strict 쿠키가 빠지는 것은 아니다 [프로브]. Chromium이 쿠키의 같은 사이트 판정에서 302가 거쳐 온 주소를 보지 않는다는 풀이는 코드나 문서로 확인하지 않았다 [어림].
- **ADR 0059가 어림으로 적은, 로그인 도중의 값을 든 쿠키에 `SameSite=Strict`를 쓸 수 없다는 것은 화면을 거치는 갈래에서 맞았다.** `flow_strict`는 화면을 거친 세 갈래의 돌아오는 요청에 실리지 않았고 `flow_lax`는 네 갈래 모두에 실렸다 [프로브]. 실제 로그인 서버는 화면을 거친다(이 프로브를 부탁한 쪽의 전제이고 로그인 서버 제품으로 돌려 보지 않았다 [어림]).
- **돌아오는 요청에 운영자 쿠키(`SameSite=Strict`)는 화면을 거치면 실리지 않는다.** 돌아오는 끝점이 받은 쿠키는 그 갈래에서 `flow_lax`와 `op_lax`뿐이었다 [프로브].
- **돌아오는 응답은 Strict 쿠키를 심을 수 있었다.** 그 요청에 Strict 쿠키가 실리지 않은 갈래에서도 응답의 `SameSite=Strict` 쿠키가 저장됐고 그 뒤 같은 출처의 `fetch` POST에 실렸다 [프로브].
- **끝난 페이지의 `window.close()`는 잰 모든 갈래에서 창을 닫았다.** `rel="noopener"` 링크로 열어 `window.opener`가 `null`이고 로그인 화면을 거쳐 `history.length`가 2인 창도 닫혔다 [프로브]. 이것이 무엇이든 닫히는 환경이어서가 아니라는 것은 대조가 가른다. 페이지가 열지 않은 탭은 같은 `history.length` 2에서 닫히지 않았고 거절 문구가 났다 [프로브]. 두 경우를 가르는 것이 "다른 창이 열었다"는 사실이라는 풀이는 Chromium의 코드로 확인하지 않았다 [어림].
- **로그인 서버가 `Cross-Origin-Opener-Policy: same-origin`을 내면 여는 쪽의 `closed`는 창이 닫혔다는 뜻이 아니게 된다.** 화면을 거치는 갈래에서 여는 쪽은 로그인 화면이 떠 있는 동안 이미 `closed`가 참인 것을 봤고, 그때 보낸 토큰 요청에는 로그인 상태 쿠키가 없었다 [프로브]. 그 머리가 없는 같은 갈래에서는 로그인 화면이 떠 있는 동안 `closed`가 거짓이었다(양성 대조) [프로브]. 그 머리가 있어도 창 자체는 끝난 페이지에서 닫혔다 [프로브]. 실제 로그인 서버 제품이 그 머리를 내는지는 보지 않았다 [어림].
- **로그아웃 요청은 여는 쪽이 같은 출처이면 `same-origin`으로, 다른 사이트의 페이지가 열면 `cross-site`로, `page.goto`면 `none`으로 왔다** [프로브]. 다른 사이트의 페이지가 연 로그아웃 요청에는 Strict 쿠키가 없고 Lax 쿠키(`sess_lax`)는 실렸다 [프로브].
- **팝업 차단은 누른 처리 안의 `window.open`을 막지 않았고, 막힌 `window.open`은 `null`을 돌려줬다** [프로브](`chromium` 빌드). `headless-shell` 빌드에는 팝업 차단이 없어 그 빌드의 A는 이 점을 말해 주지 않는다 [프로브]. ADR 0061이 어림으로 남긴 "누른 그 순간에 여는 창은 차단되지 않는다"는 이 빌드 하나에서 본 것이고, 제품 브라우저와 휴대폰은 아래 "재지 못한 것"에 있다.

아래는 명세가 고른 흐름(H, `stopover` 회차)을 읽는 법이다.

- **들르는 페이지와 "시작" POST를 거쳐도 돌아오는 요청의 쿠키는 302로 시작하는 흐름과 같았다.** 좁은 경로(`Path=/portal/login/s`)의 `Lax` 쿠키는 로그인 서버가 답하는 네 방식 모두에서 돌아오는 요청에 실렸고, 같은 경로의 `Strict` 쿠키와 운영자 쿠키(`Strict`)는 화면을 거친 세 방식에서 실리지 않았다 [프로브]. "실리지 않았다"가 쿠키가 없어서가 아니라는 것은 같은 회차의 경로 안 `fetch`에 `tx_strict`가, "시작" POST에 `__Host-aos_at`가 실린 것이 보인다(양성 대조) [프로브]. "실렸다"가 그 쿠키가 아무 요청에나 실려서가 아니라는 것은 같은 회차의 경로 밖 `fetch`가 가른다. 같은 문서가 같은 출처로 잇달아 보낸 두 `fetch`에서 경로만 달랐는데, 경로 안의 것에는 `tx_lax`와 `tx_strict`가 있고 경로 밖의 것에는 없었다 [프로브].
- **`fetch`가 받은 응답도 좁은 경로의 쿠키를 심었다.** "시작"은 문서 탐색이 아니라 페이지의 스크립트가 보낸 `fetch` POST였고(`Sec-Fetch-Dest: empty`를 표지로 본다), 그 응답의 `Set-Cookie` 둘이 바로 다음 요청부터 실렸다 [프로브].
- **"시작" POST에는 운영자의 `Strict` 쿠키가 실렸다.** `Sec-Fetch-Site`는 `same-origin`이었다 [프로브]. 들르는 페이지의 첫 GET에도 실렸다(공개 주소의 페이지가 연 창) [프로브].
- **들르는 페이지가 한 번 나가면, 그 창을 누가 열었는지는 "시작"에 남지 않았다.** 다른 사이트의 페이지가 연 창에서도 "시작" POST는 `same-origin`이고 운영자 쿠키가 실렸으며, 로그인이 끝까지 갔다(`stopover-chain`) [프로브]. 302로 시작하는 흐름에서는 같은 경우에 로그인 시작 요청에 운영자 쿠키가 없었다(`chain`) [프로브]. 두 회차에서 다른 것은 로그인을 시작하는 길 하나다. 그 창을 다른 사이트의 페이지가 열었다는 것이 남은 요청은 들르는 페이지의 첫 GET 하나였다(`Sec-Fetch-Site: cross-site`이고 `Strict` 쿠키가 없다) [프로브]. 흉내 낸 서버는 그 GET을 거절하지 않는다. 그 GET을 `Sec-Fetch-Site`로 거절하는 서버는 돌리지 않았다 [어림]. 브라우저가 `fetch`의 같은 사이트 판정을 그 요청을 보낸 문서로 한다는 풀이는 코드나 문서로 확인하지 않았다 [어림].
- **돌아온 응답은 `Strict` 쿠키를 심었고 좁은 경로의 쿠키를 지웠다.** 그 뒤 여는 쪽 페이지가 같은 출처로 보낸 `fetch` POST에 `sess_strict`가 실렸고, 경로 안의 탐색에 `tx_lax`와 `tx_strict`가 없었다 [프로브]. 지워지기 전에는 경로 안의 요청에 실렸다(같은 회차의 대조 `fetch`) [프로브].
- **돌아온 페이지의 `window.close()`는 `stopover` 128회차 모두에서 창을 닫았다.** 스크립트가 옮긴 창이고, `location.assign`으로 옮겨 `history.length`가 3인 창(화면 갈래)도 닫혔다 [프로브]. `location.assign`과 `location.replace`는 창 닫기를 가르지 않았다 [프로브]. 무엇이든 닫히는 환경이 아니라는 것은 앞의 대조(`control/close-driver-tab`)에 기댄다. 그 대조의 탭은 `history.length`가 2다. `history.length`가 3인 "페이지가 열지 않은 탭"은 대조에 없다.
- **로그인 서버가 `Cross-Origin-Opener-Policy: same-origin`을 낼 때 여는 쪽의 `closed`가 보이는 것도 같았다.** 새 창이 먼저 같은 출처의 들르는 페이지를 띄웠다가 로그인 서버로 가는 흐름에서도, 화면을 거치는 갈래의 여는 쪽은 로그인 화면이 떠 있는 동안 이미 `closed`가 참인 것을 봤고 그때 보낸 토큰 요청에는 로그인 상태 쿠키가 없었다 [프로브]. 그 머리가 없는 같은 갈래에서는 로그인 화면이 떠 있는 동안 거짓이었다(양성 대조) [프로브]. 들르는 페이지가 떠 있는 동안의 `closed`는 따로 재지 않았다. 여는 쪽은 100밀리초마다 보는데, 원본 기록을 본 한 회차에서 들르는 페이지의 요청부터 인가 요청까지가 35밀리초였다 [손](H에 옮긴 `chromium` 빌드의 회차).
- **302로 시작하는 흐름과 달라진 것은 H의 끝 표의 넷이다.** 브라우저의 동작으로 달라진 것은 둘이다. 화면 없이 돌아오는 요청에서 `Sec-Fetch-User: ?1`이 빠졌고(창을 옮긴 것이 사람이 누른 것이 아니라 스크립트다), `location.assign`으로 옮기면 돌아온 페이지의 `history.length`가 1 커졌다 [프로브]. 나머지 둘은 흐름이 달라서다(돌아온 응답이 로그인 도중 쿠키를 지우고, 그 쿠키의 경로가 토큰 끝점을 품지 않는다).
- **프로브가 넣은 대조 `fetch` 둘은 값을 바꾸지 않았다.** 그 둘을 뺀 들르는 페이지(`stopover-bare`, 명세의 스크립트처럼 "시작"의 답을 받자마자 창을 옮긴다)를 대표 갈래 여덟으로 돌리니, 같은 갈래의 `stopover` 회차와 대조 `fetch` 말고는 값이 모두 같았다 [손](H의 `stopover-bare` 표). 돌린 것은 여는 법 둘, 로그인 서버의 답 `redirect`와 `form-post`, COOP 둘, `location.assign`이다. 나머지 갈래는 대조 `fetch`가 있는 들르는 페이지로만 쟀다(아래 "재지 못한 것").
- **프로브가 새 창을 건드리면 "사람이 누르지 않은 이동"이 깨진다.** 넷째 실행에서 본 것이다(위 "결과를 본 뒤 바꾼 기준"). Playwright로 들르는 페이지를 다루는 시험(예: e2e가 들르는 페이지에서 무언가를 기다리거나 읽는 것)은 그 문서에 활성화를 줄 수 있고, 그러면 그 뒤의 이동에 `Sec-Fetch-User: ?1`이 실린다 [손](넷째 실행의 32회차). 쿠키와 창 닫기는 그 회차들에서도 같았다 [손](같은 자리).

## 재지 못한 것

- Firefox와 WebKit. Playwright 1.63.0이 찾는 빌드(`firefox-1543`, `webkit-2359`. `playwright-core` 1.63.0의 `browsers.json` [읽음])가 이 PC에 없다(있는 것은 `firefox-1509`, `webkit-2248`이다 [손], `ls` 로 Playwright의 브라우저 폴더를 봤다). 내려받지 않았다.
- 제품 브라우저(Chrome, Edge, Safari)와 휴대폰의 브라우저, 창이 보이는 방식. 잰 것은 Playwright가 내려받은 Chromium 두 빌드이고 둘 다 headless로 띄웠다(프로브가 본 것은 `headless: true`를 준 것과 뜬 브라우저의 userAgent에 `HeadlessChrome`이 있다는 것까지다. 위 "잰 판"). 창을 띄운 브라우저로는 돌리지 않았다. Playwright는 Chromium에 `--disable-field-trial-config`를 주고 기능 몇을 끈다(`playwright-core` 1.63.0의 `lib/coreBundle.js` 34821~34853행 [읽음]). 제품 Chrome이 실험으로 켜는 동작(쿠키의 같은 사이트 판정이 302가 거쳐 온 주소를 보는지 등)은 다를 수 있다 [어림].
- 실제 로그인 서버 제품. 그 제품이 내는 머리(`Cross-Origin-Opener-Policy` 등), 여러 걸음의 로그인 화면, 로그아웃의 확인 화면, 돌아오는 요청을 POST로 보내는 방식(`response_mode=form_post`)은 흉내 내지 않았다. 돌아오는 요청이 POST이면 Lax 쿠키도 실리지 않을 것으로 본다 [어림].
- 위젯 테스트 페이지의 실제 코드와 프록시를 거친 주소. 흉내 낸 서버는 아무것도 거절하지 않는다. 로그아웃 GET을 `Sec-Fetch-Site`로 거르는 끝점, 운영자 쿠키가 없으면 거절하는 로그인 시작 끝점, 들르는 페이지의 GET을 `Sec-Fetch-Site`로 거르는 끝점, 요청 출처를 보는 "시작"은 돌리지 않았다.
- 명세의 들르는 페이지가 하는 나머지 일. "시작"이 운영자로 들어오지 않았다고 답할 때 "갱신"을 부르고 "시작"을 다시 부르는 차례, "시작"이 느린 경우(운영자 로그인을 다른 서버에 묻는다), 실패를 알리는 화면과 "다시 시도" 단추(사람이 그 단추를 누른 뒤의 이동은 누른 이동이다)는 돌리지 않았다.
- 대조 `fetch` 둘이 없는 들르는 페이지의 나머지 갈래. `stopover-bare`가 돈 것은 여덟 갈래다(여는 법 2 x 로그인 서버의 답 `redirect`·`form-post` x COOP 2, `location.assign`). 로그인 서버가 `form-get`과 `link`로 답하는 갈래, `location.replace`, 다른 사이트의 페이지가 여는 갈래(`stopover-chain`)는 대조 `fetch`가 있는 들르는 페이지로만 쟀다. 그 갈래에서도 대조 `fetch`가 값을 바꾸지 않는다고 본다 [어림].
- 창을 옮기는 다른 법과 다른 때. 잰 것은 `location.assign`과 `location.replace`이고 `stopover` 128회차와 `stopover-bare` 32회차 모두 문서가 다 뜬 뒤(`document.readyState`가 `complete`)에 옮겼다. `location.href`에 값을 넣는 것, 문서가 다 뜨기 전에 옮기는 것, 폼 제출로 옮기는 것은 돌리지 않았다.
- 좁은 경로의 다른 경우. 경로 밖의 대조는 다른 항목의 자리(`/portal/login/t/peek`) 하나다. 항목 이름이 다른 항목 이름의 앞머리인 경우(`s`와 `s2`), 같은 항목의 로그인을 두 창에서 함께 시작하는 경우는 돌리지 않았다.
- `stopover-chain` 회차의 다른 경우. 돌린 것은 로그인 서버가 화면 없이 302로 답하고 COOP가 없으며 `location.assign`으로 옮기는 갈래 하나다.
- 들르는 페이지와 돌아온 페이지에 단 CSP가 인라인 스크립트를 실제로 막는지(막히는 것을 보이는 대조). 페이지의 나머지(디자인 시스템의 스타일 파일, 글꼴)도 싣지 않았다.
- 사람이 바꾼 쿠키 설정과 팝업 설정, `Domain`을 적은 쿠키, `SameSite=None` 쿠키, `SameSite`를 적지 않은 쿠키.
- 팝업 차단의 다른 경우. 본 것은 "누른 처리 안에서 곧바로 부른 `window.open`"과 "누르지 않고 타이머로 부른 `window.open`" 둘이다. 누른 뒤 `await`나 `fetch`를 거쳐 부른 `window.open`, 다른 브라우저의 팝업 차단은 돌리지 않았다.
- 여는 쪽이 `closed`를 1초마다 보는 것. 프로브는 100밀리초마다 본다. 간격이 길면 COOP 갈래에서 `closed`가 참으로 보이는 때가 늦어질 뿐이라고 본다 [어림].
- 여는 쪽 페이지가 `Cross-Origin-Opener-Policy`를 내는 경우, 위젯이 iframe 안에서 창을 여는 경우, 여는 쪽 페이지가 그사이 다른 문서로 가거나 새로 고쳐진 경우.
- `chain` 회차의 다른 경우. 돌린 것은 로그인 서버가 화면 없이 302로 답하고 COOP가 없는 갈래 하나다. 302가 두 번 넘게 이어지는 사슬, 로그인 서버 밖의 셋째 사이트가 시작한 탐색은 돌리지 않았다.
- Windows 10 밖의 운영체제.
