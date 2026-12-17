// portal-login 프로브: 새 창으로 여는 로그인과 로그아웃이 기대는 브라우저 동작.
//
// 명세(portal-login)는 위젯이 든 페이지가 새 창으로 로그인 시작 주소와 로그아웃 주소를 열고, 그 창이 로그인 서버(다른
// 사이트)를 다녀와 스스로 닫히며, 여는 쪽이 창 손잡이의 closed 를 보다가 토큰 끝점을 부른다고 설계한다. ADR 0059 와
// ADR 0061 은 이 동작을 쿠키 규격으로 아는 어림으로 남겼다. 이 스크립트가 그것을 Chromium 으로 관찰한다. 제품 코드는
// 쓰지 않고, 위젯 테스트 페이지와 로그인 서버를 node:https 로 흉내 낸다. 판정(무엇을 받고 거절할지)은 넣지 않았다.
// 서버는 받은 요청의 Cookie 와 Sec-Fetch-Site 를 적기만 한다.
//
// 돌리기(저장소 루트에서):
//   node .scratch/portal-login/probes/browser_flow/probe.mjs [--flavor <빌드>]... [--only <회차 이름의 앞머리>]...
//                                                            [--repeat <수>] [--web <web 폴더>]
//   빌드: headless-shell, chromium (주지 않으면 둘 다). 모르는 이름이면 돌지 않고 종료 코드 2.
//   --repeat 은 회차마다 되풀이하는 수(기본 2). --only 로 거르면 걸러진 회차에 기대는 묶음 표지는 "보지 않았다"로 찍는다.
//   --only 에 맞는 회차가 하나도 없으면 돌지 않고 종료 코드 2.
// 산출물: out/results.json(회차마다 서버가 받은 요청 전부와 페이지의 상태), out/summary.json, 표준 출력의 `요약` 줄.
//
// 띄우는 것(모두 127.0.0.1, 포트는 빈 것을 받는다. 네트워크를 타지 않고 hosts 파일을 건드리지 않는다)
//   - https 서버 둘. 사설 인증 기관이 낸 인증서 하나를 함께 쓴다(openssl 로 out/tls/ 에 만든다. 만드는 법은 같은 기능의
//     oidc_client/probe/flow.mjs 의 tls 묶음과 같다)
//       portal.site.test  공개 주소. 위젯이 든 페이지(/portal/)와 로그인·로그아웃·토큰 끝점
//       login.idp.test    로그인 서버. 등록 도메인이 공개 주소와 다르다(site.test 와 idp.test)
//   - 그 두 이름으로 가는 CONNECT 만 위 서버로 잇는 프록시 하나. 브라우저를 이 프록시로 띄워 이름을 127.0.0.1 에 맞춘다.
//     widget-login-state 의 두 프로브(logout_fetch, opener_message)와 같은 방법이다
//
// 브라우저 빌드 둘(둘 다 Playwright 가 내려받아 둔 Chromium 이고 새로 내려받지 않는다)
//   headless-shell  Playwright 의 기본값(chromium.launch()). 팝업 차단이 없는 빌드다
//   chromium        같은 판의 전체 Chromium 을 새 headless 로 띄운다(channel "chromium"). Playwright 가 기본으로 주는
//                   --disable-popup-blocking 을 빼서 팝업 차단을 켠 채로 돈다
//   어느 실행 파일이 떴는지는 CDP 의 Browser.getVersion 의 product 로 본다(앞의 것은 HeadlessChrome/…, 뒤의 것은 Chrome/…)
//   둘 다 headless: true 를 적어 띄우고(Playwright 의 기본값과 같다), 뜬 브라우저가 알린 userAgent 에 HeadlessChrome 이 있는지를 본다
//
// 쿠키(값은 회차 이름표이고 비밀이 아니다. 모두 HttpOnly; Secure 이고 Domain 을 적지 않는다)
//   __Host-aos_at  운영자의 로그인 쿠키. SameSite=Strict; Path=/ (src/agent_os/http/login_tokens.py 의 속성 그대로)
//   op_lax         견줄 쿠키. SameSite=Lax; Path=/
//   flow_lax       로그인 도중 쿠키. SameSite=Lax; Path=/portal/ (로그인 시작 응답이 심는다)
//   flow_strict    견줄 쿠키. SameSite=Strict; Path=/portal/ (같은 응답이 심는다)
//   sess_strict    로그인 상태 쿠키. SameSite=Strict; Path=/portal/ (돌아오는 응답이 심는다)
//   sess_lax       로그인 상태 쿠키. SameSite=Lax; Path=/portal/ (같은 응답이 심는다)
//   tx_lax         좁은 경로의 로그인 도중 쿠키. SameSite=Lax; Path=/portal/login/s (stopover 회차의 "시작" POST 응답이 심고
//                  돌아오는 응답이 지운다)
//   tx_strict      견줄 쿠키. SameSite=Strict; Path=/portal/login/s (같은 응답이 심고 지운다)
//
// 회차(빌드마다. 회차마다 새 브라우저 컨텍스트이고 ignoreHTTPSErrors 를 켠다. tls 회차만 따로 정한다)
//   login/<여는 법>/<로그인 서버의 답>/<plain|coop>   항목 A·B·C·D
//     여는 법            open  단추를 누른 처리 안에서 window.open(같은 출처의 로그인 시작 주소, "_blank")
//                        link  <a target="_blank" rel="noopener"> 를 누른다
//     로그인 서버의 답   redirect   화면 없이 302 로 돌려보낸다
//                        form-get   로그인 화면(HTML)을 보이고, 사람이 누른 폼 GET 이 돌아오는 주소로 간다
//                        link       로그인 화면을 보이고, 사람이 누른 링크가 돌아오는 주소로 간다
//                        form-post  로그인 화면을 보이고, 사람이 누른 폼 POST 를 로그인 서버가 받아 302 로 돌려보낸다
//     coop               로그인 서버의 모든 응답이 Cross-Origin-Opener-Policy: same-origin 을 싣는다
//   logout/<여는 법>/<plain|coop>   항목 E. 로그아웃 주소(GET)가 쿠키를 지우는 Set-Cookie 와 함께 로그인 서버로 302,
//                                   로그인 서버가 끝난 페이지로 302. 끝난 페이지가 window.close() 를 부른다
//   cross/<login|logout>/<open|link|goto>   항목 F. 로그인 서버 호스트가 낸 페이지에서 window.open 이나
//                                   <a target="_blank"> 로 공개 주소의 로그인 시작·로그아웃 주소를 연다. goto 는 주소창에
//                                   친 것에 해당하는 page.goto 다. 이 회차의 서버는 302 를 내지 않고 요청만 적는다
//   chain/<open|link>               항목 B 의 갈래. 로그인 서버 호스트가 낸 페이지에서 공개 주소의 로그인 시작 주소를 열고,
//                                   그 창이 화면 없는 302 만으로 로그인 서버를 다녀와 돌아오는 주소에 닿는다. login 의
//                                   redirect 갈래와 다른 점은 그 탐색을 시작한 문서뿐이다
//   stopover/<여는 법>/<로그인 서버의 답>/<plain|coop>/<assign|replace>   항목 H. 명세가 고른 흐름이다. login 회차와 다른 점은
//                                   로그인을 시작하는 길이다. 새 창의 첫 GET(/portal/login/s)이 302 가 아니라 200 의 "들르는
//                                   페이지"를 받는다. 그 페이지의 스크립트 파일이 같은 출처의 fetch 로 POST /portal/login/s/start
//                                   ("시작")를 부르고, 그 응답이 로그인 도중 쿠키를 좁은 경로(Path=/portal/login/s)로 심고
//                                   로그인 서버로 갈 주소를 JSON 으로 답한다. 스크립트가 창을 그 주소로 옮긴다(assign 은
//                                   location.assign, replace 는 location.replace. 그 창에서 사람이 누른 것은 없다). 돌아오는
//                                   주소는 /portal/login/s/callback 이고, 그 응답이 로그인 상태 쿠키를 심고 좁은 경로의 쿠키를
//                                   지우며 200 의 "돌아온 페이지"를 낸다. 돌아온 페이지의 스크립트 파일이 window.close() 를
//                                   부른다. 두 페이지는 인라인 스크립트와 인라인 스타일이 없고, 위젯 테스트 페이지가 페이지
//                                   응답에 다는 CSP 를 글자 그대로 단다. 대조로 들르는 페이지의 스크립트가 "시작"의 답을 받은
//                                   뒤 창을 옮기기 전에 같은 출처의 fetch 둘을 더 보낸다(경로 안 /portal/login/s/peek, 경로 밖
//                                   /portal/login/t/peek). 이 둘은 명세의 스크립트에 없는 요청이다
//   stopover-chain/<open|link>      항목 H 의 갈래. 로그인 서버 호스트가 낸 페이지에서 공개 주소의 들르는 페이지를 연다. 흉내 낸
//                                   서버는 거절하지 않고 들르는 페이지를 낸다. 로그인 서버는 화면 없이 302 로 답한다. chain
//                                   회차와 다른 점은 로그인을 시작하는 길(302 가 아니라 들르는 페이지와 "시작" POST)뿐이다
//   stopover-bare/<여는 법>/<redirect|form-post>/<plain|coop>   항목 H 의 갈래. stopover 회차에서 대조 fetch 둘을 뺀 것이다.
//                                   들르는 페이지의 스크립트가 명세의 스크립트처럼 "시작"의 답을 받자마자 창을 옮긴다
//                                   (location.assign). 대조 fetch 가 결과를 바꾸지 않았는지를 가른다. 대표 갈래 여덟만 돈다
//   tls/<ignore|strict>             항목 G. ignoreHTTPSErrors 를 켠 컨텍스트와 끈 컨텍스트로 같은 주소를 연다
//   control/close-driver-tab        대조. 페이지의 스크립트나 링크가 아니라 Playwright 가 연 탭(context.newPage())을 끝난
//                                   페이지와 같은 페이지로 보내 window.close() 를 부르게 한다. 그 탭의 방문 기록은 둘이다
//                                   (about:blank 와 그 페이지. 첫 실행의 원본 기록에서 history.length 가 2 인 것을 봤다)
//   control/open-without-gesture    대조. 사람이 누르지 않았는데 페이지가 스스로 window.open 을 부른다
//   control/evaluate-activation     대조. 아무것도 누르지 않은 페이지에서 page.evaluate 로 돌린 코드가 본
//                                   navigator.userActivation.isActive
//
// 사람이 누른 것은 Playwright 의 page.mouse.click(좌표)다. 브라우저에 진짜 입력 이벤트를 넣고 페이지 안에서 코드를 돌리지
// 않는다. 누르기 전에는 여는 쪽 페이지에서 page.evaluate 를 부르지 않는다. page.evaluate 안의 코드는 누른 것이 없어도
// navigator.userActivation.isActive 가 참이라(control/evaluate-activation 이 잰다), 누르지 않은 열기도 누른 것처럼
// 지나갈 수 있어서다. 그래서 단추와 링크는 고정 자리(position: fixed)에 둔다.
//
// 표지(재려는 상황이 그 회차에 실제로 났는가). 없으면 그 회차는 측정이 아니고 결과에 넣지 않는다
//   login    여는 쪽 페이지의 요청에 운영자 쿠키 둘이 실렸다(쿠키가 심겼고 같은 출처의 탐색에 실린다는 양성 대조).
//            누른 것이 뜻한 요소의 진짜 입력이다(click 이벤트의 isTrusted 가 참). 로그인 시작 요청이 정확히 한 번 닿았고
//            문서 탐색이다. 로그인 서버가 인가 요청을 한 번 받았고 뜻한 답(화면 또는 302)과 COOP 머리를 냈다.
//            form-post 면 로그인 서버가 POST 를 한 번 받았다. 돌아오는 요청이 정확히 한 번 닿았고 code 와 state 가 이 회차의
//            것이다. 끝난 페이지가 window.close() 를 부르기 직전에 보낸 알림(close-called)이 닿았다. 끝의 토큰 POST 와
//            확인용 탐색이 한 번씩 닿았다. open 이면 window.open 이 손잡이를 돌려줬다
//   logout   로그아웃을 부르기 전의 토큰 POST 에 로그인 상태 쿠키 둘이 실렸다(지워지기 전에는 실린다는 양성 대조).
//            로그아웃 요청, 로그인 서버의 요청, 끝난 페이지의 요청이 한 번씩 닿았다. 나머지는 login 과 같다
//   cross    공개 주소로 간 요청이 정확히 한 번 닿았다. 같은 컨텍스트에서 그 앞과 뒤의 같은 출처 탐색에 쿠키 넷이 실렸다
//            ("실리지 않았다"가 쿠키가 없어서가 아니라는 양성 대조)
//   chain    다른 사이트의 페이지가 떴고, 로그인 시작 요청과 로그인 서버의 화면 없는 302 와 돌아오는 요청이 한 번씩
//            닿았다. 앞의 같은 출처 탐색에 운영자 쿠키 둘이, 뒤의 같은 출처 탐색에 운영자 쿠키 둘과 로그인 도중 쿠키 둘이
//            실렸다("실리지 않았다"가 쿠키가 없어서가 아니라는 양성 대조)
//   stopover 여는 쪽 페이지의 요청에 운영자 쿠키 둘이 실렸다. 누른 것이 뜻한 요소의 진짜 입력이다. 들르는 페이지의 요청이
//            정확히 한 번 닿았고 문서 탐색이며 서버가 200 을 냈다. "시작" POST 가 이 회차의 이름표와 함께 정확히 한 번
//            닿았고 문서 탐색이 아니라 fetch 이며(Sec-Fetch-Dest 가 empty) 들르는 페이지에서 나왔다(Referer 가 그 페이지의
//            주소다). 대조 fetch 둘이 한 번씩 닿았고, 경로 안의 것에 "시작"이 심은 쿠키 둘이 실렸다(그 응답의 쿠키가 저장됐고
//            경로 안의 같은 출처 요청에 실린다는 양성 대조. 이것이 있어야 "돌아오는 요청에 실리지 않았다"가 쿠키가 없어서가
//            아니다). 스크립트가 창을 옮기기 직전의 알림(leaving)이 한 번 닿았고 옮기는 법이 뜻한 것이며, 그때 그 문서의
//            navigator.userActivation.isActive 가 거짓이다(사람이 누르지 않은 이동이다. 탐침이 그 창을 건드려 활성화를 준
//            회차를 거른다). 스크립트가 실패했다는 알림(failed)이 없다. 로그인 서버가 인가 요청을 한 번 받았고 뜻한 답과 COOP 머리를 냈다. 돌아오는
//            요청이 이 회차의 이름표와 함께 정확히 한 번 닿았고 code 와 state 가 이 회차의 것이다. 돌아온 페이지가
//            window.close() 를 부르기 직전의 알림이 닿았다. 끝의 토큰 POST 와 확인용 탐색 둘(경로 밖, 경로 안)이 한 번씩
//            닿았다. open 이면 window.open 이 손잡이를 돌려줬다
//   stopover-bare   stopover 와 같되 대조 fetch 의 표지 대신 "대조 fetch 가 하나도 닿지 않았다"를 본다. 좁은 경로의 쿠키가
//            저장됐다는 양성 대조는 이 회차 안에 없고 같은 갈래의 stopover 회차에 기댄다
//   stopover-chain  다른 사이트의 페이지가 떴고, 들르는 페이지의 요청과 "시작" POST 와 로그인 서버의 화면 없는 302 와
//            돌아오는 요청이 한 번씩 닿았다. 경로 안의 대조 fetch 에 "시작"이 심은 쿠키 둘이 실렸다. 창을 옮기기 직전의
//            알림이 한 번 닿았고 그때 userActivation.isActive 가 거짓이다. 앞의 같은 출처 탐색에
//            운영자 쿠키 둘이, 뒤의 같은 출처 탐색에 운영자 쿠키 둘과 로그인 상태 쿠키 둘이 실렸다
//   tls      그 회차 동안 브라우저가 프록시에 공개 주소로 가는 CONNECT 를 보냈다. strict 가 실패했으면 오류 글에
//            net::ERR_CERT_ 가 있다(다른 까닭의 실패는 측정이 아니다)
//   control  close-driver-tab 은 끝난 페이지의 알림이 닿았고 방문 기록의 길이가 2 이며 연 쪽(opener)이 없다.
//            open-without-gesture 는 여는 순간의 navigator.userActivation.isActive 가 거짓이다.
//            evaluate-activation 은 그 페이지의 요청이 닿았고 그 페이지에 기록된 누름이 없다
// 묶음 표지(빌드마다. 하나라도 없으면 종료 코드가 0 이 아니다)
//   - 브라우저가 떴고 뜻한 실행 파일이다
//   - headless 로 떴다: launch 에 headless: true 를 주고, 뜬 브라우저가 알린 userAgent(CDP 의 Browser.getVersion)에
//     HeadlessChrome 이 있다. 명령줄의 --headless 는 보지 못한다(Browser.getBrowserCommandLine 은 --enable-automation 없이
//     뜬 브라우저에서 "Command line not returned because --enable-automation not set." 로 실패했다). 화면에 창이 그려지지
//     않았는지를 눈이나 운영체제의 창 목록으로 보지 않고, 창을 띄운 브라우저의 userAgent 에 그 글자가 없다는 것도 재지 않는다
//   - 두 호스트가 다른 사이트로 다뤄졌다: 로그인 서버의 화면에서 돌아온 요청(login 의 form-get, link, form-post)과
//     로그인 서버 호스트의 페이지가 연 요청(cross 의 open, link)의 Sec-Fetch-Site 가 모두 cross-site 다
//   - 스크립트로 닫기가 무조건 되는 환경이 아니다: control/close-driver-tab 의 탭이 닫히지 않았다. 이것이 있어야
//     "끝난 페이지의 window.close() 가 창을 닫았다"가 이 환경의 특수한 설정 탓이 아니다
//   - chromium 빌드는 팝업 차단이 켜져 있다: control/open-without-gesture 의 window.open 이 null 을 돌려줬다
// 그리고 인증서 준비의 표지: openssl verify 가 사슬을 받았고, node 가 그 인증 기관을 주면 200 을 받고 주지 않으면
// 인증서 오류로 실패한다(인증서가 이름과 사슬에 맞고, 실패의 까닭이 인증 기관을 모르는 것뿐이라는 대조).
// 측정이 아닌 회차나 빠진 묶음 표지가 하나라도 있으면 종료 코드 1.

import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { createRequire } from "node:module";
import { connect } from "node:net";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";

const HERE = import.meta.dirname;
const ROOT = join(HERE, "..", "..", "..", "..");
const OUT = join(HERE, "out");
const TLS = join(OUT, "tls");

const PORTAL_HOST = "portal.site.test";
const IDP_HOST = "login.idp.test";
const HOST_NAMES = [PORTAL_HOST, IDP_HOST];

const STEP_MS = 15_000; // 한 걸음(탐색, 요소 기다리기)의 제한 시간
const ARRIVE_MS = 5_000; // 요청이 서버 기록에 닿기를 기다리는 시간
const CLOSE_MS = 3_000; // 창이 닫히기를 기다리는 시간
const POLL_MS = 100; // 여는 쪽이 손잡이의 closed 를 보는 간격. 명세는 1초이고, 언제 참이 되는지 보려고 줄였다

const FLAVORS = {
  "headless-shell": { launch: {}, product: /^HeadlessChrome\//, popupBlocker: false },
  chromium: {
    launch: { channel: "chromium", ignoreDefaultArgs: ["--disable-popup-blocking"] },
    product: /^Chrome\//,
    popupBlocker: true,
  },
};

const COOKIES = {
  operatorStrict: { name: "__Host-aos_at", attributes: "HttpOnly; Secure; SameSite=Strict; Path=/" },
  operatorLax: { name: "op_lax", attributes: "HttpOnly; Secure; SameSite=Lax; Path=/" },
  flowLax: { name: "flow_lax", attributes: "HttpOnly; Secure; SameSite=Lax; Path=/portal/" },
  flowStrict: { name: "flow_strict", attributes: "HttpOnly; Secure; SameSite=Strict; Path=/portal/" },
  sessStrict: { name: "sess_strict", attributes: "HttpOnly; Secure; SameSite=Strict; Path=/portal/" },
  sessLax: { name: "sess_lax", attributes: "HttpOnly; Secure; SameSite=Lax; Path=/portal/" },
};
const NAME = Object.fromEntries(Object.entries(COOKIES).map(([key, cookie]) => [key, cookie.name]));
const setCookie = (key, run) => `${COOKIES[key].name}=${run}; ${COOKIES[key].attributes}`;
const clearCookie = (key) => `${COOKIES[key].name}=; Max-Age=0; ${COOKIES[key].attributes}`;

// stopover 회차(항목 H)만 쓰는 좁은 경로의 쿠키 둘. COOKIES 에 넣지 않는다. cross 회차의 표지가 COOKIES 의 이름을 모두 세기
// 때문이다. 경로의 항목 이름은 s 다(앞선 회차의 항목 x 와 겹치지 않는다).
const TX_PATH = "/portal/login/s";
const TX = {
  lax: { name: "tx_lax", attributes: `HttpOnly; Secure; SameSite=Lax; Path=${TX_PATH}` },
  strict: { name: "tx_strict", attributes: `HttpOnly; Secure; SameSite=Strict; Path=${TX_PATH}` },
};
const TX_NAMES = [TX.lax.name, TX.strict.name];
const setTx = (key, run) => `${TX[key].name}=${run}; ${TX[key].attributes}`;
const clearTx = (key) => `${TX[key].name}=; Max-Age=0; ${TX[key].attributes}`;
// 위젯 테스트 페이지가 페이지 응답에 다는 CSP 를 글자 그대로 옮겼다(web/apps/portal/server/handler.ts 의 PAGE_CSP. 커밋
// 754a3be4 에서 읽었다). 들르는 페이지와 돌아온 페이지에 단다.
const PAGE_CSP =
  "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'";

// 화면 요소의 고정 자리(세로 가운데). 마우스로 누를 좌표다.
const SPOT = {
  "open-login": 38,
  "link-login": 88,
  "open-logout": 138,
  "link-logout": 188,
  "fetch-before": 238,
  "fetch-after": 288,
  approve: 38,
  open: 38,
  link: 88,
};
const press = (page, id) => page.mouse.click(60, SPOT[id]);

const { values: args } = parseArgs({
  options: {
    flavor: { type: "string", multiple: true },
    only: { type: "string", multiple: true },
    repeat: { type: "string", default: "2" },
    web: { type: "string" },
  },
});
const WANTED_FLAVORS = args.flavor ?? Object.keys(FLAVORS);
const REPEAT = Number.parseInt(args.repeat, 10);
if (!WANTED_FLAVORS.every((name) => name in FLAVORS) || !Number.isInteger(REPEAT) || REPEAT < 1) {
  console.error(`--flavor 는 ${Object.keys(FLAVORS).join(", ")} 가운데 하나이고 --repeat 은 1 이상의 정수다`);
  process.exit(2);
}
// --only 에 맞는 회차가 없으면 아무것도 재지 않은 채 0 으로 끝난다. 재기 전에 멈춘다.
if (roundSpecs().length === 0) {
  console.error(`--only ${(args.only ?? []).join(", ")} 에 맞는 회차가 없다. 회차 이름의 앞머리(login, logout, cross, chain, tls, control, stopover)를 확인한다`);
  process.exit(2);
}

const STARTED = Date.now();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const firstLine = (error) => String(error?.message ?? error).split("\n")[0];
const yes = (value) => (value === null || value === undefined ? "?" : value ? "예" : "아니오");

async function until(check, timeoutMs, stepMs = 25) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await check();
    if (value !== null && value !== undefined && value !== false) return value;
    if (Date.now() > deadline) return null;
    await sleep(stepMs);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Playwright 를 찾는다. 새로 설치하지 않는다. 이 체크아웃의 web/ 에 없으면(워크트리) 주 체크아웃의 web/ 을 본다.

function findWeb() {
  const candidates = [];
  if (args.web !== undefined) candidates.push(args.web);
  candidates.push(join(ROOT, "web"));
  const common = spawnSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: ROOT, encoding: "utf8" });
  if (common.status === 0) candidates.push(join(dirname(common.stdout.trim()), "web"));
  for (const web of candidates) {
    if (existsSync(join(web, "apps", "portal", "node_modules", "@playwright", "test", "package.json"))) return web;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------
// 인증서. 사설 인증 기관 하나와 그것이 낸 서버 인증서 하나. 설정은 여기서 다 적어 openssl 의 기본 설정 파일에 기대지 않는다
// (oidc_client/probe/flow.mjs 의 makeCertificates 와 같다).

function makeCertificates() {
  mkdirSync(TLS, { recursive: true });
  for (const name of ["ca.cnf", "ca.crt", "ca.key", "ca.srl", "server.cnf", "server.crt", "server.csr", "server.ext", "server.key"]) {
    rmSync(join(TLS, name), { force: true });
  }
  writeFileSync(
    join(TLS, "ca.cnf"),
    "[req]\ndistinguished_name=dn\nx509_extensions=v3_ca\nprompt=no\n[dn]\nCN=Browser Flow Probe Private CA\n[v3_ca]\nbasicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign,cRLSign\nsubjectKeyIdentifier=hash\n",
  );
  writeFileSync(join(TLS, "server.cnf"), `[req]\ndistinguished_name=dn\nprompt=no\n[dn]\nCN=${PORTAL_HOST}\n`);
  writeFileSync(
    join(TLS, "server.ext"),
    `subjectAltName=${HOST_NAMES.map((name) => `DNS:${name}`).join(",")}\nbasicConstraints=CA:FALSE\nkeyUsage=digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\nauthorityKeyIdentifier=keyid\n`,
  );
  const steps = [
    ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", "ca.key", "-out", "ca.crt", "-days", "2", "-config", "ca.cnf"],
    ["req", "-newkey", "rsa:2048", "-nodes", "-keyout", "server.key", "-out", "server.csr", "-config", "server.cnf"],
    ["x509", "-req", "-in", "server.csr", "-CA", "ca.crt", "-CAkey", "ca.key", "-CAcreateserial", "-out", "server.crt", "-days", "2", "-extfile", "server.ext"],
  ];
  for (const step of steps) {
    const done = spawnSync("openssl", step, { cwd: TLS, encoding: "utf8", timeout: 60_000 });
    if (done.status !== 0) return { problem: `openssl ${step[0]} 이 실패했다: ${done.error?.message ?? done.stderr}` };
  }
  const verified = spawnSync("openssl", ["verify", "-CAfile", "ca.crt", "server.crt"], { cwd: TLS, encoding: "utf8" });
  if (verified.status !== 0 || !/server\.crt: OK/.test(verified.stdout)) {
    return { problem: `openssl verify 가 사슬을 받지 않았다: ${verified.stdout}${verified.stderr}` };
  }
  const version = spawnSync("openssl", ["version"], { encoding: "utf8" });
  return {
    key: readFileSync(join(TLS, "server.key")),
    cert: readFileSync(join(TLS, "server.crt")),
    ca: readFileSync(join(TLS, "ca.crt")),
    openssl: version.stdout.trim(),
    verify: verified.stdout.trim(),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// 프록시. 두 이름으로 가는 CONNECT 만 127.0.0.1 의 같은 포트로 잇는다. 그 밖의 이름은 바깥으로 잇지 않는다.

function createProxy() {
  const sockets = new Set();
  const refusedHosts = new Set();
  const connects = [];
  const server = http.createServer((_request, response) => {
    response.writeHead(502);
    response.end();
  });
  server.on("connect", (request, client) => {
    const [, host, port] = /^(.*):(\d+)$/.exec(request.url ?? "") ?? [null, "", ""];
    if (!HOST_NAMES.includes(host)) {
      refusedHosts.add(host);
      client.end("HTTP/1.1 403 Forbidden\r\n\r\n");
      return;
    }
    connects.push({ t: Date.now(), host });
    const upstream = connect(Number(port), "127.0.0.1", () => {
      client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      upstream.pipe(client);
      client.pipe(upstream);
    });
    for (const socket of [client, upstream]) {
      sockets.add(socket);
      socket.on("close", () => sockets.delete(socket));
    }
    upstream.on("error", () => client.destroy());
    client.on("error", () => upstream.destroy());
  });
  return { server, sockets, refusedHosts, connects };
}

const listen = (server) =>
  new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve(server.address().port));
  });

// ---------------------------------------------------------------------------------------------------------------------
// 서버 둘. 받은 요청마다 Cookie 와 Sec-Fetch-* 를 적는다.

const escapeHtml = (text) => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
const STYLE = "<style>.t{position:fixed;left:20px;width:260px;height:36px;display:block;box-sizing:border-box}</style>";
const head = (title) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${title}</title>${STYLE}</head>`;
const spot = (id) => `class="t" id="${id}" style="top:${SPOT[id] - 18}px"`;

function note(log, server, request, url) {
  const cookie = request.headers.cookie ?? null;
  const entry = {
    t: Date.now(),
    server,
    method: request.method,
    host: request.headers.host ?? null,
    path: url.pathname,
    run: url.searchParams.get("run"),
    query: Object.fromEntries(url.searchParams),
    cookie,
    secFetchSite: request.headers["sec-fetch-site"] ?? null,
    secFetchMode: request.headers["sec-fetch-mode"] ?? null,
    secFetchDest: request.headers["sec-fetch-dest"] ?? null,
    secFetchUser: request.headers["sec-fetch-user"] ?? null,
    referer: request.headers.referer ?? null,
    origin: request.headers.origin ?? null,
  };
  log.push(entry);
  return entry;
}

// 여는 쪽 페이지. 단추와 링크, 손잡이의 closed 를 보는 타이머, 토큰 끝점을 부르는 fetch.
const OPENER_PAGE = `${head("여는 쪽")}<body>
<button ${spot("open-login")}>로그인 창 열기</button>
<a ${spot("link-login")} target="_blank" rel="noopener">로그인 링크</a>
<button ${spot("open-logout")}>로그아웃 창 열기</button>
<a ${spot("link-logout")} target="_blank" rel="noopener">로그아웃 링크</a>
<button ${spot("fetch-before")}>토큰 묻기(앞)</button>
<button ${spot("fetch-after")}>토큰 묻기(뒤)</button>
<script>
(function () {
  var params = new URLSearchParams(location.search);
  var run = params.get("run");
  var pass = "run=" + run + "&mode=" + (params.get("mode") || "redirect") + "&coop=" + (params.get("coop") || "0");
  // item, nav, bare 는 stopover 회차만 준다. 주지 않으면 앞선 회차와 글자 그대로 같은 주소(/portal/login/x?run=…&mode=…&coop=…)다.
  var more = (params.get("nav") ? "&nav=" + params.get("nav") : "") + (params.get("bare") ? "&bare=" + params.get("bare") : "");
  var loginUrl = location.origin + "/portal/login/" + (params.get("item") || "x") + "?" + pass + more;
  var logoutUrl = location.origin + "/portal/logout/x?" + pass;
  var state = { secure: window.isSecureContext, clicks: [], opens: [], fetches: [], auto: null };
  window.__state = state;
  window.__child = null;
  function active() { return navigator.userActivation ? navigator.userActivation.isActive : null; }
  function clicked(id, event) { state.clicks.push({ id: id, isTrusted: event.isTrusted, active: active(), at: Date.now() }); }
  function ask(phase) {
    return fetch("/portal/sites/x/token?run=" + run + "&phase=" + phase, { method: "POST", credentials: "same-origin" })
      .then(function (answer) { state.fetches.push({ phase: phase, status: answer.status, at: Date.now() }); })
      .catch(function (error) { state.fetches.push({ phase: phase, error: String(error), at: Date.now() }); });
  }
  function openChild(url) {
    var child = window.open(url, "_blank");
    window.__child = child;
    var record = { at: Date.now(), handleIsNull: child === null, closedAtOpen: child === null ? null : child.closed, firstClosedAt: null, polls: 0 };
    state.opens.push(record);
    if (child === null) return;
    var timer = setInterval(function () {
      record.polls += 1;
      if (child.closed) {
        record.firstClosedAt = Date.now();
        clearInterval(timer);
        ask("auto");
      }
    }, ${POLL_MS});
  }
  document.getElementById("link-login").href = loginUrl;
  document.getElementById("link-logout").href = logoutUrl;
  document.getElementById("open-login").addEventListener("click", function (event) { clicked("open-login", event); openChild(loginUrl); });
  document.getElementById("open-logout").addEventListener("click", function (event) { clicked("open-logout", event); openChild(logoutUrl); });
  document.getElementById("link-login").addEventListener("click", function (event) { clicked("link-login", event); });
  document.getElementById("link-logout").addEventListener("click", function (event) { clicked("link-logout", event); });
  document.getElementById("fetch-before").addEventListener("click", function (event) { clicked("fetch-before", event); ask("before"); });
  document.getElementById("fetch-after").addEventListener("click", function (event) { clicked("fetch-after", event); ask("after"); });
  if (params.get("auto") === "1") {
    setTimeout(function () {
      var wasActive = active();
      var child = window.open(location.origin + "/portal/echo?run=" + run + "&phase=auto-open", "_blank");
      state.auto = { handleIsNull: child === null, active: wasActive };
    }, 300);
  }
})();
</script></body></html>`;

// 끝난 페이지. 명세대로 스크립트가 window.close() 를 부른다. 부르기 직전에 알림을 보내 "불렀다"는 표지를 남긴다.
const donePage = (run, what) => `${head("끝")}<body><p id="msg">창을 닫는다</p>
<script>
navigator.sendBeacon("/portal/beacon?run=${run}&what=${what}&e=close-called&hl=" + history.length + "&opener=" + (window.opener === null ? "null" : "set"));
window.close();
setTimeout(function () {
  navigator.sendBeacon("/portal/beacon?run=${run}&what=${what}&e=still-open&closed=" + window.closed);
  document.getElementById("msg").textContent = "창이 닫히지 않았다";
}, 400);
</script></body></html>`;

// stopover 회차의 두 페이지(들르는 페이지, 돌아온 페이지). 인라인 스크립트와 인라인 스타일이 없고 같은 출처의 스크립트 파일
// 하나를 싣는다. 스크립트 파일은 회차의 이름표를 페이지의 주소에서 읽는다.
const filePage = (title, message, script, run) =>
  `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${title}</title></head><body><p id="msg">${message}</p>` +
  `<script src="/portal/assets/${script}?run=${encodeURIComponent(run)}"></script></body></html>`;

// 들르는 페이지의 스크립트 파일. "시작"을 fetch POST 로 부르고, 대조 fetch 둘(경로 안, 경로 밖)을 보낸 뒤, 창을 옮기기 직전의
// 상태를 알림(leaving)으로 남기고 창을 옮긴다. 어디서든 실패하면 알림(failed)을 남기고 멈춘다. 주소에 bare=1 이 있으면 대조
// fetch 둘을 보내지 않는다(명세의 스크립트처럼 "시작"의 답을 받자마자 옮긴다. stopover-bare 회차).
const STOPOVER_SCRIPT = `(function () {
  var params = new URLSearchParams(location.search);
  var run = params.get("run");
  var nav = params.get("nav") === "replace" ? "replace" : "assign";
  var bare = params.get("bare") === "1";
  var pass = "run=" + run + "&mode=" + (params.get("mode") || "redirect") + "&coop=" + (params.get("coop") || "0");
  var here = location.pathname;
  function beacon(rest) { navigator.sendBeacon("/portal/beacon?run=" + run + "&what=stopover&" + rest); }
  function peek(path, phase) { return fetch(path + "?run=" + run + "&phase=" + phase, { credentials: "same-origin" }); }
  fetch(here + "/start?" + pass, { method: "POST", credentials: "same-origin" })
    .then(function (answer) { return answer.json(); })
    .then(function (body) {
      if (bare) return body.to;
      return peek(here + "/peek", "inside")
        .then(function () { return peek("/portal/login/t/peek", "outside"); })
        .then(function () { return body.to; });
    })
    .then(function (to) {
      var active = navigator.userActivation ? navigator.userActivation.isActive : null;
      beacon("e=leaving&nav=" + nav + "&rs=" + document.readyState + "&ua=" + active + "&hl=" + history.length);
      if (nav === "replace") location.replace(to);
      else location.assign(to);
    })
    .catch(function (error) { beacon("e=failed&why=" + encodeURIComponent(String(error))); });
})();
`;

// 돌아온 페이지의 스크립트 파일. 끝난 페이지(donePage)의 인라인 스크립트와 같은 일을 한다.
const RETURNED_SCRIPT = `(function () {
  var run = new URLSearchParams(location.search).get("run");
  function beacon(rest) { navigator.sendBeacon("/portal/beacon?run=" + run + "&what=stopover&" + rest); }
  beacon("e=close-called&hl=" + history.length + "&opener=" + (window.opener === null ? "null" : "set"));
  window.close();
  setTimeout(function () {
    beacon("e=still-open&closed=" + window.closed);
    document.getElementById("msg").textContent = "창이 닫히지 않았다";
  }, 400);
})();
`;

function createPortal(tls, env, log) {
  return https.createServer(tls, (request, response) => {
    const url = new URL(request.url ?? "/", `https://${request.headers.host}`);
    const entry = note(log, "portal", request, url);
    const run = entry.run ?? "none";
    const query = url.searchParams;
    const send = (status, headers, body = "") => {
      entry.status = status; // 서버가 실제로 낸 상태 코드. stopover 회차의 표지가 본다
      response.writeHead(status, { "Cache-Control": "no-store", ...headers });
      response.end(body);
    };
    const text = (body, headers = {}) => send(200, { "Content-Type": "text/plain; charset=utf-8", ...headers }, body);
    const html = (body, headers = {}) => send(200, { "Content-Type": "text/html; charset=utf-8", ...headers }, body);
    const scriptFile = (body) => send(200, { "Content-Type": "text/javascript; charset=utf-8" }, body);
    const at = (method, path) => request.method === method && url.pathname === path;

    if (at("GET", "/seed")) {
      const cookies = [setCookie("operatorStrict", run), setCookie("operatorLax", run)];
      if (query.get("session") === "1") cookies.push(setCookie("sessStrict", run), setCookie("sessLax", run));
      return text("seeded", { "Set-Cookie": cookies });
    }
    if (at("GET", "/portal/")) return html(OPENER_PAGE);
    if (at("GET", "/portal/echo")) return text("echo");
    if (at("GET", "/portal/login/x")) {
      if (query.get("stop") === "1") return text("login start (stopped)");
      const target = new URL(`${env.idp}/authorize`);
      target.searchParams.set("run", run);
      target.searchParams.set("mode", query.get("mode") ?? "redirect");
      target.searchParams.set("coop", query.get("coop") ?? "0");
      target.searchParams.set("redirect_uri", `${env.portal}/portal/login/x/callback?run=${run}`);
      target.searchParams.set("state", `st-${run}`);
      return send(302, { Location: target.href, "Set-Cookie": [setCookie("flowLax", run), setCookie("flowStrict", run)] });
    }
    if (at("GET", "/portal/login/x/callback")) {
      entry.codeOk = query.get("code") === `c-${run}`;
      entry.stateOk = query.get("state") === `st-${run}`;
      return html(donePage(run, "login"), { "Set-Cookie": [setCookie("sessStrict", run), setCookie("sessLax", run)] });
    }
    if (at("POST", "/portal/sites/x/token")) return send(200, { "Content-Type": "application/json" }, JSON.stringify({ ok: true }));
    if (at("GET", "/portal/logout/x")) {
      if (query.get("stop") === "1") return text("logout (stopped)");
      const target = new URL(`${env.idp}/end-session`);
      target.searchParams.set("run", run);
      target.searchParams.set("coop", query.get("coop") ?? "0");
      target.searchParams.set("post_logout_redirect_uri", `${env.portal}/portal/logout/x/done?run=${run}`);
      return send(302, { Location: target.href, "Set-Cookie": [clearCookie("sessStrict"), clearCookie("sessLax")] });
    }
    if (at("GET", "/portal/logout/x/done")) return html(donePage(run, "logout"));
    if (at("GET", "/portal/close-test")) return html(donePage(run, "control"));
    // stopover 회차(항목 H). 들르는 페이지, "시작", 대조 fetch 의 주소 둘, 돌아오는 주소, 두 페이지의 스크립트 파일.
    if (at("GET", TX_PATH)) return html(filePage("들르는 페이지", "로그인 서버로 가는 중이다", "stopover.js", run), { "Content-Security-Policy": PAGE_CSP });
    if (at("GET", "/portal/assets/stopover.js")) return scriptFile(STOPOVER_SCRIPT);
    if (at("GET", "/portal/assets/returned.js")) return scriptFile(RETURNED_SCRIPT);
    if (at("POST", `${TX_PATH}/start`)) {
      const target = new URL(`${env.idp}/authorize`);
      target.searchParams.set("run", run);
      target.searchParams.set("mode", query.get("mode") ?? "redirect");
      target.searchParams.set("coop", query.get("coop") ?? "0");
      target.searchParams.set("redirect_uri", `${env.portal}${TX_PATH}/callback?run=${run}`);
      target.searchParams.set("state", `st-${run}`);
      return send(200, { "Content-Type": "application/json", "Set-Cookie": [setTx("lax", run), setTx("strict", run)] }, JSON.stringify({ to: target.href }));
    }
    if (at("GET", `${TX_PATH}/peek`) || at("GET", "/portal/login/t/peek")) return text("peek");
    if (at("GET", `${TX_PATH}/callback`)) {
      entry.codeOk = query.get("code") === `c-${run}`;
      entry.stateOk = query.get("state") === `st-${run}`;
      return html(filePage("돌아온 페이지", "창을 닫는다", "returned.js", run), {
        "Content-Security-Policy": PAGE_CSP,
        "Set-Cookie": [setCookie("sessStrict", run), setCookie("sessLax", run), clearTx("lax"), clearTx("strict")],
      });
    }
    if (at("POST", "/portal/beacon")) return send(204, {});
    if (at("GET", "/favicon.ico")) return send(204, {});
    return send(404, {});
  });
}

function createIdp(tls, env, log) {
  return https.createServer(tls, (request, response) => {
    const url = new URL(request.url ?? "/", `https://${request.headers.host}`);
    const entry = note(log, "idp", request, url);
    const run = entry.run ?? "none";
    const query = url.searchParams;
    const coop = query.get("coop") === "1" ? { "Cross-Origin-Opener-Policy": "same-origin" } : {};
    entry.coopSent = "Cross-Origin-Opener-Policy" in coop;
    const send = (status, headers, body = "") => {
      response.writeHead(status, { "Cache-Control": "no-store", ...coop, ...headers });
      response.end(body);
    };
    const html = (body) => send(200, { "Content-Type": "text/html; charset=utf-8" }, body);
    const at = (method, path) => request.method === method && url.pathname === path;
    // 돌려보낼 주소는 공개 주소의 것만 받는다.
    const toPortal = (value) => {
      if (value === null || !URL.canParse(value)) return null;
      const target = new URL(value);
      return target.origin === env.portal ? target : null;
    };

    if (at("GET", "/authorize") || at("POST", "/login")) {
      const back = toPortal(query.get("redirect_uri"));
      if (back === null) return send(400, {});
      back.searchParams.set("code", `c-${run}`);
      back.searchParams.set("state", query.get("state") ?? "");
      const mode = query.get("mode");
      if (at("POST", "/login") || mode === "redirect") {
        entry.answered = "302";
        return send(302, { Location: back.href });
      }
      entry.answered = "screen";
      if (mode === "form-get") {
        const fields = [...back.searchParams].map(([name, value]) => `<input type="hidden" name="${escapeHtml(name)}" value="${escapeHtml(value)}">`);
        return html(
          `${head("로그인 서버")}<body><form method="get" action="${escapeHtml(back.origin + back.pathname)}">${fields.join("")}<button ${spot("approve")} type="submit">로그인</button></form></body></html>`,
        );
      }
      if (mode === "link") {
        return html(`${head("로그인 서버")}<body><a ${spot("approve")} href="${escapeHtml(back.href)}">로그인</a></body></html>`);
      }
      if (mode === "form-post") {
        return html(
          `${head("로그인 서버")}<body><form method="post" action="${escapeHtml(`/login${url.search}`)}"><button ${spot("approve")} type="submit">로그인</button></form></body></html>`,
        );
      }
      return send(400, {});
    }
    if (at("GET", "/end-session")) {
      const back = toPortal(query.get("post_logout_redirect_uri"));
      if (back === null) return send(400, {});
      entry.answered = "302";
      return send(302, { Location: back.href });
    }
    if (at("GET", "/attacker")) {
      // through=1 이면 공개 주소의 로그인 시작 끝점이 멈추지 않고 302 를 낸다(chain 회차). through=stopover 면 들르는 페이지를
      // 연다(stopover-chain 회차).
      const target =
        query.get("through") === "stopover"
          ? `${env.portal}${TX_PATH}?run=${run}&mode=redirect&coop=0&nav=assign&from=other-site`
          : query.get("through") === "1"
            ? `${env.portal}/portal/login/x?run=${run}&mode=redirect&coop=0&from=other-site`
            : `${env.portal}/portal/${query.get("target") === "logout" ? "logout" : "login"}/x?run=${run}&stop=1&from=other-site`;
      return html(
        `${head("다른 사이트")}<body><button ${spot("open")}>창으로 열기</button><a ${spot("link")} target="_blank" href="${escapeHtml(target)}">링크로 열기</a>` +
          `<script>document.getElementById("open").addEventListener("click", function () { window.open(${JSON.stringify(target)}, "_blank"); });</script></body></html>`,
      );
    }
    if (at("GET", "/favicon.ico")) return send(204, {});
    return send(404, {});
  });
}

// node 로 같은 서버를 부른다. 인증서가 이름과 사슬에 맞는지의 대조다.
function nodeGet(port, host, path, ca) {
  return new Promise((resolve) => {
    const request = https.get(
      { host: "127.0.0.1", port, servername: host, path, headers: { Host: `${host}:${port}` }, agent: false, ...(ca === null ? {} : { ca }) },
      (response) => {
        response.resume();
        response.on("end", () => resolve({ status: response.statusCode ?? null }));
      },
    );
    request.on("error", (error) => resolve({ error: error.code ?? error.message }));
    request.setTimeout(5_000, () => request.destroy(new Error("timeout")));
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// 회차

let counter = 0;
const newRun = () => `r${++counter}x${randomBytes(4).toString("hex")}`;

const pick = (log, run, server, method, path, extra = () => true) =>
  log.filter((entry) => entry.run === run && entry.server === server && entry.method === method && entry.path === path && extra(entry));

// 그 요청에 이 회차의 값으로 실린 쿠키의 이름들(정렬). 다른 값의 쿠키는 foreign 에 모은다(있으면 안 된다).
function cookiesOf(entry, run) {
  const pairs = (entry.cookie ?? "").split(/;\s*/).filter((pair) => pair !== "");
  const names = pairs.filter((pair) => pair.endsWith(`=${run}`)).map((pair) => pair.slice(0, pair.indexOf("=")));
  return names.sort();
}
const foreignCookies = (entry, run) =>
  (entry.cookie ?? "").split(/;\s*/).filter((pair) => pair !== "" && !pair.endsWith(`=${run}`));
const jarOf = (jar, run) => jar.filter((cookie) => cookie.value === run).map((cookie) => cookie.name).sort();

async function pageTargets(cdp) {
  const { targetInfos } = await cdp.send("Target.getTargets");
  return targetInfos.filter((target) => target.type === "page");
}

// 이 회차에 새로 생긴 창이 사라지기를 기다린다. 창이 닫혔는지는 Playwright 의 Page 가 아니라 브라우저의 타깃 목록으로 본다.
// 화면 없이 곧바로 닫히는 창은 Playwright 가 Page 로 잡기 전에 사라질 수 있어서다.
async function waitClosed(cdp, before) {
  const gone = await until(async () => (await pageTargets(cdp)).every((target) => before.has(target.targetId)), CLOSE_MS, 50);
  const left = (await pageTargets(cdp)).filter((target) => !before.has(target.targetId));
  return { closed: gone !== null && left.length === 0, left: left.map((target) => target.url) };
}

function watchPopups(context) {
  const popups = [];
  context.on("page", (page) => {
    const item = { page, closedAt: null };
    page.on("close", () => {
      item.closedAt = Date.now();
    });
    popups.push(item);
  });
  return popups;
}

async function popupState(popups) {
  const popup = popups.find((item) => item.closedAt === null);
  if (popup === undefined) return null;
  return popup.page
    .evaluate(() => ({ href: location.href, historyLength: history.length, openerIsNull: window.opener === null, closed: window.closed }))
    .catch((error) => ({ error: String(error?.message ?? error).split("\n")[0] }));
}

// 여는 쪽이 손잡이로 본 것. anchor 는 "창이 할 일을 마친" 요청(로그인은 돌아오는 요청, 로그아웃은 끝난 페이지의 요청)이다.
function handleFacts(env, run, state, anchor, extra) {
  const open = state.opens[0] ?? null;
  if (open === null) return null;
  const auto = pick(env.log, run, "portal", "POST", "/portal/sites/x/token", (entry) => entry.query.phase === "auto");
  return {
    isNull: open.handleIsNull,
    closedAtOpen: open.closedAtOpen,
    ...extra,
    sawClosed: open.firstClosedAt !== null,
    autoTokenPosts: auto.length,
    // 서버에 닿은 순서로 본다(같은 서버의 기록이다).
    autoTokenBeforeAnchor: auto.length === 0 || anchor === undefined ? null : env.log.indexOf(auto[0]) < env.log.indexOf(anchor),
    autoTokenCookies: auto.length === 0 ? null : cookiesOf(auto[0], run),
  };
}

const closeRefused = (lines) => lines.some((line) => /Scripts may close only the windows that were opened by them/.test(line.text));

async function loginRound(browser, cdp, env, spec, run) {
  const problems = [];
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const consoleLines = [];
  context.on("console", (message) => consoleLines.push({ type: message.type(), text: message.text() }));
  try {
    const opener = await context.newPage();
    opener.setDefaultTimeout(STEP_MS);
    await opener.goto(`${env.portal}/seed?run=${run}`);
    await opener.goto(`${env.portal}/portal/?run=${run}&mode=${spec.idp}&coop=${spec.coop ? 1 : 0}`);
    const before = new Set((await pageTargets(cdp)).map((target) => target.targetId));
    const popups = watchPopups(context);
    const clickId = spec.method === "open" ? "open-login" : "link-login";
    await press(opener, clickId);

    let atScreen = {};
    let approve = null;
    if (spec.idp !== "redirect") {
      const popup = await until(() => popups[0], STEP_MS);
      if (popup === null) problems.push("로그인 화면의 창을 Playwright 가 잡지 못했다");
      else {
        try {
          await popup.page.waitForSelector("#approve", { timeout: STEP_MS });
          await sleep(4 * POLL_MS);
          if (spec.method === "open") {
            atScreen = {
              closedAtIdpScreen: await opener.evaluate(() => (window.__child === null ? null : window.__child.closed)),
              autoTokenPostsAtIdpScreen: pick(env.log, run, "portal", "POST", "/portal/sites/x/token").length,
            };
          }
          await press(popup.page, "approve");
          approve = "pressed";
        } catch (error) {
          approve = `실패: ${firstLine(error)}`;
          problems.push(`로그인 화면의 단추를 누르지 못했다: ${firstLine(error)}`);
        }
      }
    }
    const callback = await until(() => pick(env.log, run, "portal", "GET", "/portal/login/x/callback")[0], ARRIVE_MS);
    const beacon = await until(
      () => pick(env.log, run, "portal", "POST", "/portal/beacon", (entry) => entry.query.e === "close-called")[0],
      ARRIVE_MS,
    );
    const closing = await waitClosed(cdp, before);
    const left = closing.closed ? null : await popupState(popups);
    if (spec.method === "open") {
      const seen = await until(() => opener.evaluate(() => window.__state.opens[0]?.firstClosedAt ?? null), CLOSE_MS / 2, 50);
      if (seen !== null) await until(() => pick(env.log, run, "portal", "POST", "/portal/sites/x/token", (entry) => entry.query.phase === "auto")[0], ARRIVE_MS / 2);
    }
    await press(opener, "fetch-after");
    const tokenAfter = await until(
      () => pick(env.log, run, "portal", "POST", "/portal/sites/x/token", (entry) => entry.query.phase === "after")[0],
      ARRIVE_MS,
    );
    const jar = await context.cookies();
    const echoPage = await context.newPage();
    await echoPage.goto(`${env.portal}/portal/echo?run=${run}&phase=after`);
    const state = await opener.evaluate(() => window.__state);

    const openerRequest = pick(env.log, run, "portal", "GET", "/portal/")[0];
    const starts = pick(env.log, run, "portal", "GET", "/portal/login/x");
    const authorizes = pick(env.log, run, "idp", "GET", "/authorize");
    const posts = pick(env.log, run, "idp", "POST", "/login");
    const callbacks = pick(env.log, run, "portal", "GET", "/portal/login/x/callback");
    const tokensAfter = pick(env.log, run, "portal", "POST", "/portal/sites/x/token", (entry) => entry.query.phase === "after");
    const echoes = pick(env.log, run, "portal", "GET", "/portal/echo", (entry) => entry.query.phase === "after");

    const seeded = openerRequest === undefined ? [] : cookiesOf(openerRequest, run);
    if (!seeded.includes(NAME.operatorStrict) || !seeded.includes(NAME.operatorLax)) {
      problems.push(`여는 쪽 페이지의 요청에 운영자 쿠키 둘이 실리지 않았다(${seeded.join(",")})`);
    }
    if (state.secure !== true) problems.push("여는 쪽 페이지가 보안 컨텍스트가 아니다");
    const click = state.clicks.find((item) => item.id === clickId);
    if (click === undefined || click.isTrusted !== true) problems.push(`누른 것이 ${clickId} 의 진짜 입력으로 기록되지 않았다`);
    if (starts.length !== 1) problems.push(`로그인 시작 요청이 ${starts.length}번 닿았다`);
    else if (starts[0].secFetchDest !== "document" || starts[0].secFetchMode !== "navigate") problems.push("로그인 시작 요청이 문서 탐색이 아니다");
    if (!opener.url().startsWith(`${env.portal}/portal/?`)) problems.push(`여는 쪽 페이지가 다른 주소로 갔다: ${opener.url()}`);
    if (authorizes.length !== 1) problems.push(`로그인 서버가 인가 요청을 ${authorizes.length}번 받았다`);
    else {
      if (authorizes[0].answered !== (spec.idp === "redirect" ? "302" : "screen")) problems.push(`로그인 서버의 답이 ${String(authorizes[0].answered)} 이다`);
      if ([...authorizes, ...posts].some((entry) => entry.coopSent !== spec.coop)) problems.push("로그인 서버의 COOP 머리가 뜻한 것과 다르다");
    }
    if (posts.length !== (spec.idp === "form-post" ? 1 : 0)) problems.push(`로그인 서버가 POST /login 을 ${posts.length}번 받았다`);
    if (callbacks.length !== 1) problems.push(`돌아오는 요청이 ${callbacks.length}번 닿았다`);
    else if (!callbacks[0].codeOk || !callbacks[0].stateOk) problems.push("돌아오는 요청의 code 나 state 가 이 회차의 것이 아니다");
    if (beacon === null) problems.push("끝난 페이지가 window.close() 를 부르기 직전의 알림이 닿지 않았다");
    if (tokensAfter.length !== 1 || tokenAfter === null) problems.push(`끝의 토큰 POST 가 ${tokensAfter.length}번 닿았다`);
    if (echoes.length !== 1) problems.push(`끝의 확인용 탐색이 ${echoes.length}번 닿았다`);
    if (spec.method === "open" && (state.opens.length !== 1 || state.opens[0].handleIsNull)) problems.push("window.open 이 손잡이를 돌려주지 않았다");
    const foreign = [openerRequest, ...starts, ...callbacks, ...tokensAfter].filter((entry) => entry !== undefined).flatMap((entry) => foreignCookies(entry, run));
    if (foreign.length > 0) problems.push(`이 회차의 것이 아닌 쿠키가 실렸다: ${foreign.join("; ")}`);

    const detail = {
      spec,
      approve,
      openerState: state,
      popupLeft: left,
      popupLeftUrls: closing.left,
      playwrightSawPopup: popups.length,
      playwrightSawClose: popups.filter((item) => item.closedAt !== null).length,
      jar: jar.map(({ name, value, domain, path, sameSite, secure, httpOnly }) => ({ name, value, domain, path, sameSite, secure, httpOnly })),
      callbackReferer: callbacks[0]?.referer ?? null,
      // 여는 쪽이 창을 연 때부터 closed 가 참인 것을 처음 본 때까지(밀리초). 여는 쪽 페이지의 시계다.
      openedToFirstClosedMs: state.opens[0]?.firstClosedAt ? state.opens[0].firstClosedAt - state.opens[0].at : null,
      consoleLines,
    };
    if (problems.length > 0) return { problems, detail };
    const facts = {
      A: {
        secFetchSite: starts[0].secFetchSite,
        secFetchUser: starts[0].secFetchUser,
        cookies: cookiesOf(starts[0], run),
        clickIsTrusted: click.isTrusted,
        userActivationActive: click.active,
      },
      B: { secFetchSite: callbacks[0].secFetchSite, secFetchUser: callbacks[0].secFetchUser, cookies: cookiesOf(callbacks[0], run) },
      C: {
        stored: jarOf(jar, run),
        tokenPost: { secFetchSite: tokensAfter[0].secFetchSite, cookies: cookiesOf(tokensAfter[0], run) },
        navigation: cookiesOf(echoes[0], run),
      },
      D: {
        closed: closing.closed,
        historyLengthAtDone: beacon.query.hl,
        openerAtDone: beacon.query.opener,
        closeRefusedMessage: closeRefused(consoleLines),
        handle: spec.method === "open" ? handleFacts(env, run, state, callbacks[0], atScreen) : null,
      },
    };
    return { problems, facts, detail };
  } finally {
    await context.close().catch(() => undefined);
  }
}

async function logoutRound(browser, cdp, env, spec, run) {
  const problems = [];
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const consoleLines = [];
  context.on("console", (message) => consoleLines.push({ type: message.type(), text: message.text() }));
  try {
    const opener = await context.newPage();
    opener.setDefaultTimeout(STEP_MS);
    await opener.goto(`${env.portal}/seed?run=${run}&session=1`);
    await opener.goto(`${env.portal}/portal/?run=${run}&coop=${spec.coop ? 1 : 0}`);
    await press(opener, "fetch-before");
    const tokenBefore = await until(
      () => pick(env.log, run, "portal", "POST", "/portal/sites/x/token", (entry) => entry.query.phase === "before")[0],
      ARRIVE_MS,
    );
    const before = new Set((await pageTargets(cdp)).map((target) => target.targetId));
    const popups = watchPopups(context);
    const clickId = spec.method === "open" ? "open-logout" : "link-logout";
    await press(opener, clickId);
    const done = await until(() => pick(env.log, run, "portal", "GET", "/portal/logout/x/done")[0], ARRIVE_MS);
    const beacon = await until(
      () => pick(env.log, run, "portal", "POST", "/portal/beacon", (entry) => entry.query.e === "close-called")[0],
      ARRIVE_MS,
    );
    const closing = await waitClosed(cdp, before);
    const left = closing.closed ? null : await popupState(popups);
    if (spec.method === "open") {
      const seen = await until(() => opener.evaluate(() => window.__state.opens[0]?.firstClosedAt ?? null), CLOSE_MS / 2, 50);
      if (seen !== null) await until(() => pick(env.log, run, "portal", "POST", "/portal/sites/x/token", (entry) => entry.query.phase === "auto")[0], ARRIVE_MS / 2);
    }
    await press(opener, "fetch-after");
    const tokenAfter = await until(
      () => pick(env.log, run, "portal", "POST", "/portal/sites/x/token", (entry) => entry.query.phase === "after")[0],
      ARRIVE_MS,
    );
    const jar = await context.cookies();
    const echoPage = await context.newPage();
    await echoPage.goto(`${env.portal}/portal/echo?run=${run}&phase=after`);
    const state = await opener.evaluate(() => window.__state);

    const requests = pick(env.log, run, "portal", "GET", "/portal/logout/x");
    const endSessions = pick(env.log, run, "idp", "GET", "/end-session");
    const dones = pick(env.log, run, "portal", "GET", "/portal/logout/x/done");
    const echoes = pick(env.log, run, "portal", "GET", "/portal/echo", (entry) => entry.query.phase === "after");
    const session = [NAME.sessLax, NAME.sessStrict];
    const beforeCookies = tokenBefore === null ? [] : cookiesOf(tokenBefore, run);
    if (!session.every((name) => beforeCookies.includes(name))) {
      problems.push(`로그아웃 전의 토큰 POST 에 로그인 상태 쿠키 둘이 실리지 않았다(${beforeCookies.join(",")})`);
    }
    const click = state.clicks.find((item) => item.id === clickId);
    if (click === undefined || click.isTrusted !== true) problems.push(`누른 것이 ${clickId} 의 진짜 입력으로 기록되지 않았다`);
    if (requests.length !== 1) problems.push(`로그아웃 요청이 ${requests.length}번 닿았다`);
    else if (requests[0].secFetchDest !== "document") problems.push("로그아웃 요청이 문서 탐색이 아니다");
    if (!opener.url().startsWith(`${env.portal}/portal/?`)) problems.push(`여는 쪽 페이지가 다른 주소로 갔다: ${opener.url()}`);
    if (endSessions.length !== 1) problems.push(`로그인 서버가 로그아웃 요청을 ${endSessions.length}번 받았다`);
    else if (endSessions[0].coopSent !== spec.coop) problems.push("로그인 서버의 COOP 머리가 뜻한 것과 다르다");
    if (dones.length !== 1 || done === null) problems.push(`끝난 페이지의 요청이 ${dones.length}번 닿았다`);
    if (beacon === null) problems.push("끝난 페이지가 window.close() 를 부르기 직전의 알림이 닿지 않았다");
    if (tokenAfter === null) problems.push("끝의 토큰 POST 가 닿지 않았다");
    if (echoes.length !== 1) problems.push(`끝의 확인용 탐색이 ${echoes.length}번 닿았다`);
    if (spec.method === "open" && (state.opens.length !== 1 || state.opens[0].handleIsNull)) problems.push("window.open 이 손잡이를 돌려주지 않았다");

    const detail = {
      spec,
      openerState: state,
      popupLeft: left,
      popupLeftUrls: closing.left,
      playwrightSawPopup: popups.length,
      jar: jar.map(({ name, value, domain, path, sameSite, secure, httpOnly }) => ({ name, value, domain, path, sameSite, secure, httpOnly })),
      consoleLines,
    };
    if (problems.length > 0) return { problems, detail };
    const facts = {
      request: {
        secFetchSite: requests[0].secFetchSite,
        secFetchUser: requests[0].secFetchUser,
        cookies: cookiesOf(requests[0], run),
      },
      idp: { secFetchSite: endSessions[0].secFetchSite },
      done: { secFetchSite: dones[0].secFetchSite, cookies: cookiesOf(dones[0], run) },
      cleared: {
        tokenPostBefore: beforeCookies,
        stored: jarOf(jar, run),
        tokenPostAfter: cookiesOf(tokenAfter, run),
        navigation: cookiesOf(echoes[0], run),
      },
      window: {
        closed: closing.closed,
        historyLengthAtDone: beacon.query.hl,
        openerAtDone: beacon.query.opener,
        closeRefusedMessage: closeRefused(consoleLines),
        handle: spec.method === "open" ? handleFacts(env, run, state, dones[0], {}) : null,
      },
    };
    return { problems, facts, detail };
  } finally {
    await context.close().catch(() => undefined);
  }
}

async function crossRound(browser, _cdp, env, spec, run) {
  const problems = [];
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  try {
    const first = await context.newPage();
    first.setDefaultTimeout(STEP_MS);
    await first.goto(`${env.portal}/seed?run=${run}&session=1`);
    await first.goto(`${env.portal}/portal/echo?run=${run}&phase=before`);
    const path = `/portal/${spec.target}/x`;
    if (spec.how === "goto") {
      const direct = await context.newPage();
      direct.setDefaultTimeout(STEP_MS);
      await direct.goto(`${env.portal}${path}?run=${run}&stop=1&from=direct`);
    } else {
      const other = await context.newPage();
      other.setDefaultTimeout(STEP_MS);
      await other.goto(`${env.idp}/attacker?run=${run}&target=${spec.target}`);
      await press(other, spec.how);
    }
    const from = spec.how === "goto" ? "direct" : "other-site";
    await until(() => pick(env.log, run, "portal", "GET", path, (entry) => entry.query.from === from)[0], ARRIVE_MS);
    const last = await context.newPage();
    last.setDefaultTimeout(STEP_MS);
    await last.goto(`${env.portal}/portal/echo?run=${run}&phase=after`);

    const requests = pick(env.log, run, "portal", "GET", path);
    const beforeEcho = pick(env.log, run, "portal", "GET", "/portal/echo", (entry) => entry.query.phase === "before")[0];
    const afterEcho = pick(env.log, run, "portal", "GET", "/portal/echo", (entry) => entry.query.phase === "after")[0];
    const all = Object.values(NAME).filter((name) => name !== NAME.flowLax && name !== NAME.flowStrict).sort();
    const same = (entry) => entry !== undefined && JSON.stringify(cookiesOf(entry, run)) === JSON.stringify(all);
    if (!same(beforeEcho)) problems.push("앞의 같은 출처 탐색에 쿠키 넷이 실리지 않았다");
    if (!same(afterEcho)) problems.push("뒤의 같은 출처 탐색에 쿠키 넷이 실리지 않았다");
    if (requests.length !== 1 || requests[0].query.from !== from) problems.push(`공개 주소로 간 요청이 ${requests.length}번 닿았다`);
    else if (requests[0].secFetchDest !== "document") problems.push("그 요청이 문서 탐색이 아니다");
    if (spec.how !== "goto" && pick(env.log, run, "idp", "GET", "/attacker").length !== 1) problems.push("다른 사이트의 페이지가 뜨지 않았다");
    const detail = { spec };
    if (problems.length > 0) return { problems, detail };
    return {
      problems,
      detail,
      facts: {
        secFetchSite: requests[0].secFetchSite,
        secFetchUser: requests[0].secFetchUser,
        cookies: cookiesOf(requests[0], run),
        cookiesOnSameOriginNavigation: cookiesOf(afterEcho, run),
      },
    };
  } finally {
    await context.close().catch(() => undefined);
  }
}

// 다른 사이트의 페이지가 연 창이, 화면 없는 302 만으로 로그인 서버를 다녀와 돌아오는 주소에 닿는다. login 의 redirect
// 갈래와 다른 점은 그 탐색을 시작한 문서뿐이다(공개 주소의 페이지가 아니라 다른 사이트의 페이지).
async function chainRound(browser, cdp, env, spec, run) {
  const problems = [];
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  try {
    const first = await context.newPage();
    first.setDefaultTimeout(STEP_MS);
    await first.goto(`${env.portal}/seed?run=${run}`);
    await first.goto(`${env.portal}/portal/echo?run=${run}&phase=before`);
    const other = await context.newPage();
    other.setDefaultTimeout(STEP_MS);
    await other.goto(`${env.idp}/attacker?run=${run}&through=1`);
    const before = new Set((await pageTargets(cdp)).map((target) => target.targetId));
    await press(other, spec.how);
    await until(() => pick(env.log, run, "portal", "GET", "/portal/login/x/callback")[0], ARRIVE_MS);
    const beacon = await until(
      () => pick(env.log, run, "portal", "POST", "/portal/beacon", (entry) => entry.query.e === "close-called")[0],
      ARRIVE_MS,
    );
    const closing = await waitClosed(cdp, before);
    const last = await context.newPage();
    last.setDefaultTimeout(STEP_MS);
    await last.goto(`${env.portal}/portal/echo?run=${run}&phase=after`);

    const starts = pick(env.log, run, "portal", "GET", "/portal/login/x");
    const authorizes = pick(env.log, run, "idp", "GET", "/authorize");
    const callbacks = pick(env.log, run, "portal", "GET", "/portal/login/x/callback");
    const beforeEcho = pick(env.log, run, "portal", "GET", "/portal/echo", (entry) => entry.query.phase === "before")[0];
    const afterEcho = pick(env.log, run, "portal", "GET", "/portal/echo", (entry) => entry.query.phase === "after")[0];
    const operator = [NAME.operatorStrict, NAME.operatorLax];
    const carries = (entry, wanted) => entry !== undefined && wanted.every((name) => cookiesOf(entry, run).includes(name));
    if (!carries(beforeEcho, operator)) problems.push("앞의 같은 출처 탐색에 운영자 쿠키 둘이 실리지 않았다");
    if (!carries(afterEcho, [...operator, NAME.flowStrict, NAME.flowLax])) problems.push("뒤의 같은 출처 탐색에 운영자 쿠키와 로그인 도중 쿠키가 실리지 않았다");
    if (starts.length !== 1 || starts[0].query.from !== "other-site") problems.push(`로그인 시작 요청이 ${starts.length}번 닿았다`);
    if (authorizes.length !== 1 || authorizes[0].answered !== "302") problems.push("로그인 서버가 화면 없는 302 를 한 번 내지 않았다");
    if (callbacks.length !== 1) problems.push(`돌아오는 요청이 ${callbacks.length}번 닿았다`);
    else if (!callbacks[0].codeOk || !callbacks[0].stateOk) problems.push("돌아오는 요청의 code 나 state 가 이 회차의 것이 아니다");
    if (pick(env.log, run, "idp", "GET", "/attacker").length !== 1) problems.push("다른 사이트의 페이지가 뜨지 않았다");
    if (beacon === null) problems.push("끝난 페이지가 window.close() 를 부르기 직전의 알림이 닿지 않았다");
    const detail = { spec, popupLeftUrls: closing.left };
    if (problems.length > 0) return { problems, detail };
    return {
      problems,
      detail,
      facts: {
        start: { secFetchSite: starts[0].secFetchSite, cookies: cookiesOf(starts[0], run) },
        callback: { secFetchSite: callbacks[0].secFetchSite, cookies: cookiesOf(callbacks[0], run) },
        cookiesOnSameOriginNavigation: cookiesOf(afterEcho, run),
        closed: closing.closed,
      },
    };
  } finally {
    await context.close().catch(() => undefined);
  }
}

// 명세가 고른 흐름(항목 H). 새 창의 첫 GET 이 들르는 페이지(200)를 받고, 그 페이지의 스크립트 파일이 fetch POST 로 "시작"을
// 부른 뒤 창을 로그인 서버로 옮긴다. 로그인 서버에서 돌아온 뒤는 login 회차와 같은 차례로 본다.
async function stopoverRound(browser, cdp, env, spec, run) {
  const problems = [];
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const consoleLines = [];
  context.on("console", (message) => consoleLines.push({ type: message.type(), text: message.text() }));
  const beaconOf = (event) => pick(env.log, run, "portal", "POST", "/portal/beacon", (entry) => entry.query.e === event);
  const tokenOf = (phase) => pick(env.log, run, "portal", "POST", "/portal/sites/x/token", (entry) => entry.query.phase === phase);
  const peekOf = (path, phase) => pick(env.log, run, "portal", "GET", path, (entry) => entry.query.phase === phase);
  try {
    const opener = await context.newPage();
    opener.setDefaultTimeout(STEP_MS);
    await opener.goto(`${env.portal}/seed?run=${run}`);
    await opener.goto(`${env.portal}/portal/?run=${run}&mode=${spec.idp}&coop=${spec.coop ? 1 : 0}&item=s&nav=${spec.nav}${spec.bare ? "&bare=1" : ""}`);
    const before = new Set((await pageTargets(cdp)).map((target) => target.targetId));
    const popups = watchPopups(context);
    const clickId = spec.method === "open" ? "open-login" : "link-login";
    await press(opener, clickId);

    let atScreen = {};
    let approve = null;
    if (spec.idp !== "redirect") {
      // 새 창이 들르는 페이지를 떠난 뒤(인가 요청이 로그인 서버에 닿은 뒤)에만 Playwright 로 그 창을 건드린다. waitForSelector 는
      // 페이지 안에서 코드를 돌리고, 그렇게 돌린 코드는 그 문서에 사람이 누른 것과 같은 활성화를 준다(control/evaluate-activation
      // 이 잰다). 그것이 들르는 페이지에 닿으면 스크립트의 이동이 누른 뒤의 이동으로 바뀐다. 이 기다림이 없던 첫 전체 실행에서
      // link 로 연 화면 갈래 48회차 가운데 32회차가 그랬다.
      const gone = await until(() => pick(env.log, run, "idp", "GET", "/authorize")[0], ARRIVE_MS);
      const popup = gone === null ? null : await until(() => popups[0], STEP_MS);
      if (gone === null) problems.push("새 창이 로그인 서버로 가지 않았다");
      else if (popup === null) problems.push("새 창을 Playwright 가 잡지 못했다");
      else {
        try {
          await popup.page.waitForSelector("#approve", { timeout: STEP_MS });
          await sleep(4 * POLL_MS);
          if (spec.method === "open") {
            atScreen = {
              closedAtIdpScreen: await opener.evaluate(() => (window.__child === null ? null : window.__child.closed)),
              autoTokenPostsAtIdpScreen: pick(env.log, run, "portal", "POST", "/portal/sites/x/token").length,
            };
          }
          await press(popup.page, "approve");
          approve = "pressed";
        } catch (error) {
          approve = `실패: ${firstLine(error)}`;
          problems.push(`로그인 화면의 단추를 누르지 못했다: ${firstLine(error)}`);
        }
      }
    }
    await until(() => pick(env.log, run, "portal", "GET", `${TX_PATH}/callback`)[0], ARRIVE_MS);
    const beacon = await until(() => beaconOf("close-called")[0], ARRIVE_MS);
    const closing = await waitClosed(cdp, before);
    const left = closing.closed ? null : await popupState(popups);
    if (spec.method === "open") {
      const seen = await until(() => opener.evaluate(() => window.__state.opens[0]?.firstClosedAt ?? null), CLOSE_MS / 2, 50);
      if (seen !== null) await until(() => tokenOf("auto")[0], ARRIVE_MS / 2);
    }
    await press(opener, "fetch-after");
    const tokenAfter = await until(() => tokenOf("after")[0], ARRIVE_MS);
    const jar = await context.cookies();
    const last = await context.newPage();
    last.setDefaultTimeout(STEP_MS);
    await last.goto(`${env.portal}/portal/echo?run=${run}&phase=after`);
    await last.goto(`${env.portal}${TX_PATH}/peek?run=${run}&phase=after`);
    const state = await opener.evaluate(() => window.__state);

    const openerRequest = pick(env.log, run, "portal", "GET", "/portal/")[0];
    const pages = pick(env.log, run, "portal", "GET", TX_PATH);
    const starts = pick(env.log, run, "portal", "POST", `${TX_PATH}/start`);
    const insides = peekOf(`${TX_PATH}/peek`, "inside");
    const outsides = peekOf("/portal/login/t/peek", "outside");
    const insideAfters = peekOf(`${TX_PATH}/peek`, "after");
    const leavings = beaconOf("leaving");
    const failures = beaconOf("failed");
    const authorizes = pick(env.log, run, "idp", "GET", "/authorize");
    const posts = pick(env.log, run, "idp", "POST", "/login");
    const callbacks = pick(env.log, run, "portal", "GET", `${TX_PATH}/callback`);
    const tokensAfter = tokenOf("after");
    const echoes = pick(env.log, run, "portal", "GET", "/portal/echo", (entry) => entry.query.phase === "after");

    const seeded = openerRequest === undefined ? [] : cookiesOf(openerRequest, run);
    if (!seeded.includes(NAME.operatorStrict) || !seeded.includes(NAME.operatorLax)) {
      problems.push(`여는 쪽 페이지의 요청에 운영자 쿠키 둘이 실리지 않았다(${seeded.join(",")})`);
    }
    if (state.secure !== true) problems.push("여는 쪽 페이지가 보안 컨텍스트가 아니다");
    const click = state.clicks.find((item) => item.id === clickId);
    if (click === undefined || click.isTrusted !== true) problems.push(`누른 것이 ${clickId} 의 진짜 입력으로 기록되지 않았다`);
    if (pages.length !== 1) problems.push(`들르는 페이지의 요청이 ${pages.length}번 닿았다`);
    else if (pages[0].secFetchDest !== "document" || pages[0].secFetchMode !== "navigate") problems.push("들르는 페이지의 요청이 문서 탐색이 아니다");
    else if (pages[0].status !== 200) problems.push(`들르는 페이지의 요청에 서버가 ${String(pages[0].status)} 을 냈다`);
    if (starts.length !== 1) problems.push(`"시작" POST 가 ${starts.length}번 닿았다`);
    else {
      if (starts[0].secFetchDest !== "empty" || starts[0].secFetchMode === "navigate") problems.push('"시작" POST 가 fetch 가 아니다');
      if (!(starts[0].referer ?? "").startsWith(`${env.portal}${TX_PATH}?`)) problems.push(`"시작" POST 가 들르는 페이지에서 나오지 않았다(Referer ${String(starts[0].referer)})`);
    }
    if (failures.length > 0) problems.push(`들르는 페이지의 스크립트가 실패했다: ${String(failures[0].query.why)}`);
    if (spec.bare) {
      // stopover-bare: 대조 fetch 가 없는 흐름이 실제로 났다(하나도 닿지 않았다).
      if (insides.length !== 0 || outsides.length !== 0) problems.push(`대조 fetch 가 없어야 하는 회차에 경로 안 ${insides.length}번, 경로 밖 ${outsides.length}번 닿았다`);
    } else if (insides.length !== 1 || outsides.length !== 1) problems.push(`대조 fetch 가 경로 안 ${insides.length}번, 경로 밖 ${outsides.length}번 닿았다`);
    else if (!TX_NAMES.every((name) => cookiesOf(insides[0], run).includes(name))) {
      problems.push(`경로 안의 대조 fetch 에 "시작"이 심은 쿠키 둘이 실리지 않았다(${cookiesOf(insides[0], run).join(",")})`);
    }
    if (leavings.length !== 1) problems.push(`창을 옮기기 직전의 알림이 ${leavings.length}번 닿았다`);
    else if (leavings[0].query.nav !== spec.nav) problems.push(`창을 옮긴 법이 ${String(leavings[0].query.nav)} 이다`);
    else if (leavings[0].query.ua !== "false") {
      problems.push(`창을 옮길 때 들르는 페이지에 누른 것과 같은 활성화가 있었다(userActivation.isActive=${String(leavings[0].query.ua)}). 사람이 누르지 않은 이동이 아니다`);
    }
    if (!opener.url().startsWith(`${env.portal}/portal/?`)) problems.push(`여는 쪽 페이지가 다른 주소로 갔다: ${opener.url()}`);
    if (authorizes.length !== 1) problems.push(`로그인 서버가 인가 요청을 ${authorizes.length}번 받았다`);
    else {
      if (authorizes[0].answered !== (spec.idp === "redirect" ? "302" : "screen")) problems.push(`로그인 서버의 답이 ${String(authorizes[0].answered)} 이다`);
      if ([...authorizes, ...posts].some((entry) => entry.coopSent !== spec.coop)) problems.push("로그인 서버의 COOP 머리가 뜻한 것과 다르다");
    }
    if (posts.length !== (spec.idp === "form-post" ? 1 : 0)) problems.push(`로그인 서버가 POST /login 을 ${posts.length}번 받았다`);
    if (callbacks.length !== 1) problems.push(`돌아오는 요청이 ${callbacks.length}번 닿았다`);
    else if (!callbacks[0].codeOk || !callbacks[0].stateOk) problems.push("돌아오는 요청의 code 나 state 가 이 회차의 것이 아니다");
    if (beacon === null) problems.push("돌아온 페이지가 window.close() 를 부르기 직전의 알림이 닿지 않았다");
    if (tokensAfter.length !== 1 || tokenAfter === null) problems.push(`끝의 토큰 POST 가 ${tokensAfter.length}번 닿았다`);
    if (echoes.length !== 1 || insideAfters.length !== 1) problems.push(`끝의 확인용 탐색이 경로 밖 ${echoes.length}번, 경로 안 ${insideAfters.length}번 닿았다`);
    if (spec.method === "open" && (state.opens.length !== 1 || state.opens[0].handleIsNull)) problems.push("window.open 이 손잡이를 돌려주지 않았다");
    const foreign = [openerRequest, ...pages, ...starts, ...insides, ...outsides, ...callbacks, ...tokensAfter, ...insideAfters]
      .filter((entry) => entry !== undefined)
      .flatMap((entry) => foreignCookies(entry, run));
    if (foreign.length > 0) problems.push(`이 회차의 것이 아닌 쿠키가 실렸다: ${foreign.join("; ")}`);

    const detail = {
      spec,
      approve,
      openerState: state,
      popupLeft: left,
      popupLeftUrls: closing.left,
      playwrightSawPopup: popups.length,
      playwrightSawClose: popups.filter((item) => item.closedAt !== null).length,
      jar: jar.map(({ name, value, domain, path, sameSite, secure, httpOnly }) => ({ name, value, domain, path, sameSite, secure, httpOnly })),
      startReferer: starts[0]?.referer ?? null,
      callbackReferer: callbacks[0]?.referer ?? null,
      openedToFirstClosedMs: state.opens[0]?.firstClosedAt ? state.opens[0].firstClosedAt - state.opens[0].at : null,
      consoleLines,
    };
    if (problems.length > 0) return { problems, detail };
    const facts = {
      page: { secFetchSite: pages[0].secFetchSite, secFetchUser: pages[0].secFetchUser, cookies: cookiesOf(pages[0], run) },
      start: { secFetchSite: starts[0].secFetchSite, secFetchMode: starts[0].secFetchMode, cookies: cookiesOf(starts[0], run) },
      path: spec.bare ? null : { inside: cookiesOf(insides[0], run), outside: cookiesOf(outsides[0], run) },
      leave: { readyState: leavings[0].query.rs, userActivationActive: leavings[0].query.ua, historyLength: leavings[0].query.hl },
      authorize: { secFetchSite: authorizes[0].secFetchSite, secFetchUser: authorizes[0].secFetchUser },
      callback: { secFetchSite: callbacks[0].secFetchSite, secFetchUser: callbacks[0].secFetchUser, cookies: cookiesOf(callbacks[0], run) },
      after: {
        stored: jarOf(jar, run),
        tokenPost: { secFetchSite: tokensAfter[0].secFetchSite, cookies: cookiesOf(tokensAfter[0], run) },
        navigation: cookiesOf(echoes[0], run),
        insidePathNavigation: cookiesOf(insideAfters[0], run),
      },
      window: {
        closed: closing.closed,
        historyLengthAtDone: beacon.query.hl,
        openerAtDone: beacon.query.opener,
        closeRefusedMessage: closeRefused(consoleLines),
        handle: spec.method === "open" ? handleFacts(env, run, state, callbacks[0], atScreen) : null,
      },
    };
    return { problems, facts, detail };
  } finally {
    await context.close().catch(() => undefined);
  }
}

// 다른 사이트의 페이지가 연 창이 들르는 페이지를 받는다(흉내 낸 서버는 거절하지 않는다). chain 회차와 다른 점은 로그인을
// 시작하는 길뿐이다(302 가 아니라 들르는 페이지와 "시작" POST).
async function stopoverChainRound(browser, cdp, env, spec, run) {
  const problems = [];
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const peekOf = (path, phase) => pick(env.log, run, "portal", "GET", path, (entry) => entry.query.phase === phase);
  const beaconOf = (event) => pick(env.log, run, "portal", "POST", "/portal/beacon", (entry) => entry.query.e === event);
  try {
    const first = await context.newPage();
    first.setDefaultTimeout(STEP_MS);
    await first.goto(`${env.portal}/seed?run=${run}`);
    await first.goto(`${env.portal}/portal/echo?run=${run}&phase=before`);
    const other = await context.newPage();
    other.setDefaultTimeout(STEP_MS);
    await other.goto(`${env.idp}/attacker?run=${run}&through=stopover`);
    const before = new Set((await pageTargets(cdp)).map((target) => target.targetId));
    await press(other, spec.how);
    await until(() => pick(env.log, run, "portal", "GET", `${TX_PATH}/callback`)[0], ARRIVE_MS);
    const beacon = await until(() => beaconOf("close-called")[0], ARRIVE_MS);
    const closing = await waitClosed(cdp, before);
    const last = await context.newPage();
    last.setDefaultTimeout(STEP_MS);
    await last.goto(`${env.portal}/portal/echo?run=${run}&phase=after`);

    const pages = pick(env.log, run, "portal", "GET", TX_PATH);
    const starts = pick(env.log, run, "portal", "POST", `${TX_PATH}/start`);
    const insides = peekOf(`${TX_PATH}/peek`, "inside");
    const outsides = peekOf("/portal/login/t/peek", "outside");
    const failures = beaconOf("failed");
    const authorizes = pick(env.log, run, "idp", "GET", "/authorize");
    const callbacks = pick(env.log, run, "portal", "GET", `${TX_PATH}/callback`);
    const beforeEcho = pick(env.log, run, "portal", "GET", "/portal/echo", (entry) => entry.query.phase === "before")[0];
    const afterEcho = pick(env.log, run, "portal", "GET", "/portal/echo", (entry) => entry.query.phase === "after")[0];
    const operator = [NAME.operatorStrict, NAME.operatorLax];
    const carries = (entry, wanted) => entry !== undefined && wanted.every((name) => cookiesOf(entry, run).includes(name));
    if (!carries(beforeEcho, operator)) problems.push("앞의 같은 출처 탐색에 운영자 쿠키 둘이 실리지 않았다");
    if (!carries(afterEcho, [...operator, NAME.sessStrict, NAME.sessLax])) problems.push("뒤의 같은 출처 탐색에 운영자 쿠키와 로그인 상태 쿠키가 실리지 않았다");
    if (pick(env.log, run, "idp", "GET", "/attacker").length !== 1) problems.push("다른 사이트의 페이지가 뜨지 않았다");
    if (pages.length !== 1 || pages[0].query.from !== "other-site") problems.push(`들르는 페이지의 요청이 ${pages.length}번 닿았다`);
    else if (pages[0].secFetchDest !== "document" || pages[0].status !== 200) problems.push("들르는 페이지의 요청이 문서 탐색이 아니거나 서버가 200 을 내지 않았다");
    if (starts.length !== 1) problems.push(`"시작" POST 가 ${starts.length}번 닿았다`);
    else {
      if (starts[0].secFetchDest !== "empty" || starts[0].secFetchMode === "navigate") problems.push('"시작" POST 가 fetch 가 아니다');
      if (!(starts[0].referer ?? "").startsWith(`${env.portal}${TX_PATH}?`)) problems.push(`"시작" POST 가 들르는 페이지에서 나오지 않았다(Referer ${String(starts[0].referer)})`);
    }
    if (failures.length > 0) problems.push(`들르는 페이지의 스크립트가 실패했다: ${String(failures[0].query.why)}`);
    if (insides.length !== 1 || outsides.length !== 1) problems.push(`대조 fetch 가 경로 안 ${insides.length}번, 경로 밖 ${outsides.length}번 닿았다`);
    else if (!TX_NAMES.every((name) => cookiesOf(insides[0], run).includes(name))) {
      problems.push(`경로 안의 대조 fetch 에 "시작"이 심은 쿠키 둘이 실리지 않았다(${cookiesOf(insides[0], run).join(",")})`);
    }
    const leavings = beaconOf("leaving");
    if (leavings.length !== 1 || leavings[0].query.ua !== "false") {
      problems.push(`창을 옮기기 직전의 알림이 ${leavings.length}번 닿았거나 그때 누른 것과 같은 활성화가 있었다(${String(leavings[0]?.query.ua)})`);
    }
    if (authorizes.length !== 1 || authorizes[0].answered !== "302") problems.push("로그인 서버가 화면 없는 302 를 한 번 내지 않았다");
    if (callbacks.length !== 1) problems.push(`돌아오는 요청이 ${callbacks.length}번 닿았다`);
    else if (!callbacks[0].codeOk || !callbacks[0].stateOk) problems.push("돌아오는 요청의 code 나 state 가 이 회차의 것이 아니다");
    if (beacon === null) problems.push("돌아온 페이지가 window.close() 를 부르기 직전의 알림이 닿지 않았다");
    const detail = { spec, popupLeftUrls: closing.left };
    if (problems.length > 0) return { problems, detail };
    return {
      problems,
      detail,
      facts: {
        page: { secFetchSite: pages[0].secFetchSite, cookies: cookiesOf(pages[0], run) },
        start: { secFetchSite: starts[0].secFetchSite, cookies: cookiesOf(starts[0], run) },
        path: { inside: cookiesOf(insides[0], run), outside: cookiesOf(outsides[0], run) },
        callback: { secFetchSite: callbacks[0].secFetchSite, cookies: cookiesOf(callbacks[0], run) },
        cookiesOnSameOriginNavigation: cookiesOf(afterEcho, run),
        closed: closing.closed,
      },
    };
  } finally {
    await context.close().catch(() => undefined);
  }
}

async function tlsRound(browser, _cdp, env, spec, run) {
  const problems = [];
  const started = Date.now();
  const context = await browser.newContext(spec.ignore ? { ignoreHTTPSErrors: true } : {});
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(STEP_MS);
    let status = null;
    let error = null;
    try {
      const response = await page.goto(`${env.portal}/portal/echo?run=${run}&phase=tls`);
      status = response === null ? null : response.status();
    } catch (failure) {
      error = firstLine(failure);
    }
    const arrived = pick(env.log, run, "portal", "GET", "/portal/echo").length;
    const connects = env.connects.filter((item) => item.t >= started && item.host === PORTAL_HOST).length;
    if (connects < 1) problems.push("브라우저가 프록시에 공개 주소로 가는 CONNECT 를 보내지 않았다");
    const errorCode = error === null ? null : (/net::(ERR_[A-Z_]+)/.exec(error)?.[1] ?? "기타");
    if (error !== null && !/net::ERR_CERT_/.test(error)) problems.push(`인증서가 아닌 까닭으로 실패했다: ${error}`);
    const detail = { spec, error, connects };
    if (problems.length > 0) return { problems, detail };
    return { problems, detail, facts: { opened: status === 200 && arrived === 1, status, errorCode, requestsArrived: arrived } };
  } finally {
    await context.close().catch(() => undefined);
  }
}

async function controlRound(browser, cdp, env, spec, run) {
  const problems = [];
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const consoleLines = [];
  context.on("console", (message) => consoleLines.push({ type: message.type(), text: message.text() }));
  try {
    if (spec.what === "open-without-gesture") {
      const page = await context.newPage();
      page.setDefaultTimeout(STEP_MS);
      await page.goto(`${env.portal}/seed?run=${run}`);
      // 여기서부터 타이머가 창을 열 때까지 이 페이지에서 page.evaluate 를 부르지 않는다.
      await page.goto(`${env.portal}/portal/?run=${run}&auto=1`);
      await sleep(1_200);
      const state = await page.evaluate(() => window.__state);
      const arrived = pick(env.log, run, "portal", "GET", "/portal/echo", (entry) => entry.query.phase === "auto-open").length;
      if (state.auto === null) problems.push("페이지가 스스로 여는 코드가 돌지 않았다");
      else if (state.auto.active !== false) problems.push("여는 순간에 사람이 누른 것으로 쳐져 있었다(userActivation.isActive 가 거짓이 아니다)");
      const detail = { spec, openerState: state, consoleLines };
      if (problems.length > 0) return { problems, detail };
      return { problems, detail, facts: { userActivationActive: state.auto.active, handleIsNull: state.auto.handleIsNull, requestsArrived: arrived } };
    }
    if (spec.what === "evaluate-activation") {
      const page = await context.newPage();
      page.setDefaultTimeout(STEP_MS);
      await page.goto(`${env.portal}/portal/?run=${run}`);
      const active = await page.evaluate(() => navigator.userActivation.isActive);
      const state = await page.evaluate(() => window.__state);
      if (pick(env.log, run, "portal", "GET", "/portal/").length !== 1) problems.push("그 페이지의 요청이 닿지 않았다");
      if (state.clicks.length !== 0) problems.push("그 페이지에 누른 기록이 있다");
      const detail = { spec, openerState: state };
      if (problems.length > 0) return { problems, detail };
      return { problems, detail, facts: { userActivationActiveInEvaluate: active } };
    }
    const before = new Set((await pageTargets(cdp)).map((target) => target.targetId));
    const page = await context.newPage();
    page.setDefaultTimeout(STEP_MS);
    await page.goto(`${env.portal}/portal/close-test?run=${run}`).catch(() => undefined);
    const beacon = await until(
      () => pick(env.log, run, "portal", "POST", "/portal/beacon", (entry) => entry.query.e === "close-called")[0],
      ARRIVE_MS,
    );
    const closing = await waitClosed(cdp, before);
    if (beacon === null) problems.push("끝난 페이지의 알림이 닿지 않았다");
    else if (beacon.query.hl !== String(spec.history)) problems.push(`방문 기록의 길이가 ${beacon.query.hl} 이다(뜻한 값 ${spec.history})`);
    else if (beacon.query.opener !== "null") problems.push("이 탭에 연 쪽(opener)이 있다");
    const detail = { spec, popupLeftUrls: closing.left, consoleLines };
    if (problems.length > 0) return { problems, detail };
    return {
      problems,
      detail,
      facts: { closed: closing.closed, historyLengthAtDone: beacon.query.hl, closeRefusedMessage: closeRefused(consoleLines) },
    };
  } finally {
    await context.close().catch(() => undefined);
  }
}

const RUNNERS = {
  login: loginRound,
  logout: logoutRound,
  cross: crossRound,
  chain: chainRound,
  tls: tlsRound,
  control: controlRound,
  stopover: stopoverRound,
  "stopover-chain": stopoverChainRound,
};

function roundSpecs() {
  const specs = [];
  for (const method of ["open", "link"]) {
    for (const idp of ["redirect", "form-get", "link", "form-post"]) {
      for (const coop of [false, true]) specs.push({ id: `login/${method}/${idp}/${coop ? "coop" : "plain"}`, kind: "login", method, idp, coop });
    }
  }
  for (const method of ["open", "link"]) {
    for (const coop of [false, true]) specs.push({ id: `logout/${method}/${coop ? "coop" : "plain"}`, kind: "logout", method, coop });
  }
  for (const target of ["login", "logout"]) {
    for (const how of ["open", "link", "goto"]) specs.push({ id: `cross/${target}/${how}`, kind: "cross", target, how });
  }
  for (const how of ["open", "link"]) specs.push({ id: `chain/${how}`, kind: "chain", how });
  specs.push({ id: "tls/ignore", kind: "tls", ignore: true }, { id: "tls/strict", kind: "tls", ignore: false });
  specs.push({ id: "control/close-driver-tab", kind: "control", what: "close", history: 2 });
  specs.push({ id: "control/open-without-gesture", kind: "control", what: "open-without-gesture" });
  specs.push({ id: "control/evaluate-activation", kind: "control", what: "evaluate-activation" });
  // 항목 H 는 끝에 둔다. 앞선 회차가 도는 차례를 바꾸지 않는다.
  for (const method of ["open", "link"]) {
    for (const idp of ["redirect", "form-get", "link", "form-post"]) {
      for (const coop of [false, true]) {
        for (const nav of ["assign", "replace"]) {
          specs.push({ id: `stopover/${method}/${idp}/${coop ? "coop" : "plain"}/${nav}`, kind: "stopover", method, idp, coop, nav });
        }
      }
    }
  }
  for (const how of ["open", "link"]) specs.push({ id: `stopover-chain/${how}`, kind: "stopover-chain", how });
  // 대조 fetch 둘이 없는 들르는 페이지(명세의 스크립트 그대로). 대표 갈래 여덟만 돈다.
  for (const method of ["open", "link"]) {
    for (const idp of ["redirect", "form-post"]) {
      for (const coop of [false, true]) {
        specs.push({ id: `stopover-bare/${method}/${idp}/${coop ? "coop" : "plain"}`, kind: "stopover", method, idp, coop, nav: "assign", bare: true });
      }
    }
  }
  const only = args.only ?? [];
  return only.length === 0 ? specs : specs.filter((spec) => only.some((prefix) => spec.id.startsWith(prefix)));
}

// ---------------------------------------------------------------------------------------------------------------------
// 한 줄로 줄이기(표준 출력과 README 의 표가 드는 것)

const names = (list) => (list.length === 0 ? "없음" : list.join(","));
function describeHandle(handle) {
  if (handle === null) return "손잡이 없음";
  const screen = "closedAtIdpScreen" in handle ? ` 로그인 화면이 떠 있을 때 closed=${String(handle.closedAtIdpScreen)}(그때까지 토큰 POST ${handle.autoTokenPostsAtIdpScreen})` : "";
  const auto =
    handle.autoTokenPosts === 0
      ? "저절로 보낸 토큰 POST 없음"
      : `저절로 보낸 토큰 POST ${handle.autoTokenPosts}(창이 할 일을 마치기 전=${yes(handle.autoTokenBeforeAnchor)}, 쿠키 ${names(handle.autoTokenCookies)})`;
  return `열자마자 closed=${String(handle.closedAtOpen)}${screen} closed 가 참이 되는 것을 봄=${yes(handle.sawClosed)} ${auto}`;
}
function describe(spec, facts) {
  if (spec.kind === "login") {
    return [
      `A 로그인 시작 요청: Sec-Fetch-Site=${facts.A.secFetchSite} Sec-Fetch-User=${String(facts.A.secFetchUser)} 쿠키=${names(facts.A.cookies)}`,
      `B 돌아오는 요청: Sec-Fetch-Site=${facts.B.secFetchSite} 쿠키=${names(facts.B.cookies)}`,
      `C 저장=${names(facts.C.stored)} 토큰 POST(Sec-Fetch-Site=${facts.C.tokenPost.secFetchSite}) 쿠키=${names(facts.C.tokenPost.cookies)}`,
      `D 창 닫힘=${yes(facts.D.closed)} 방문 기록=${facts.D.historyLengthAtDone} opener=${facts.D.openerAtDone} 닫기 거절 문구=${yes(facts.D.closeRefusedMessage)} | ${describeHandle(facts.D.handle)}`,
    ].join("\n      ");
  }
  if (spec.kind === "logout") {
    return [
      `E 로그아웃 요청: Sec-Fetch-Site=${facts.request.secFetchSite} Sec-Fetch-User=${String(facts.request.secFetchUser)} 쿠키=${names(facts.request.cookies)}`,
      `끝난 페이지의 요청: Sec-Fetch-Site=${facts.done.secFetchSite} 쿠키=${names(facts.done.cookies)}`,
      `지우기: 앞의 토큰 POST 쿠키=${names(facts.cleared.tokenPostBefore)} 뒤의 저장=${names(facts.cleared.stored)} 뒤의 토큰 POST 쿠키=${names(facts.cleared.tokenPostAfter)}`,
      `창 닫힘=${yes(facts.window.closed)} 방문 기록=${facts.window.historyLengthAtDone} opener=${facts.window.openerAtDone} 닫기 거절 문구=${yes(facts.window.closeRefusedMessage)} | ${describeHandle(facts.window.handle)}`,
    ].join("\n      ");
  }
  if (spec.kind === "cross") {
    return `F Sec-Fetch-Site=${String(facts.secFetchSite)} Sec-Fetch-User=${String(facts.secFetchUser)} 쿠키=${names(facts.cookies)} (뒤의 같은 출처 탐색의 쿠키=${names(facts.cookiesOnSameOriginNavigation)})`;
  }
  if (spec.kind === "chain") {
    return [
      `B 갈래 다른 사이트의 페이지가 연 로그인 시작 요청: Sec-Fetch-Site=${facts.start.secFetchSite} 쿠키=${names(facts.start.cookies)}`,
      `화면 없는 302 로 돌아오는 요청: Sec-Fetch-Site=${facts.callback.secFetchSite} 쿠키=${names(facts.callback.cookies)} (뒤의 같은 출처 탐색의 쿠키=${names(facts.cookiesOnSameOriginNavigation)}) 창 닫힘=${yes(facts.closed)}`,
    ].join("\n      ");
  }
  if (spec.kind === "stopover") {
    return [
      `H 들르는 페이지의 요청: Sec-Fetch-Site=${facts.page.secFetchSite} Sec-Fetch-User=${String(facts.page.secFetchUser)} 쿠키=${names(facts.page.cookies)}`,
      `"시작" POST: Sec-Fetch-Site=${facts.start.secFetchSite} Sec-Fetch-Mode=${String(facts.start.secFetchMode)} 쿠키=${names(facts.start.cookies)} | ` +
        (facts.path === null ? "대조 fetch 없음" : `그 뒤 경로 안 fetch 의 쿠키=${names(facts.path.inside)} 경로 밖 fetch 의 쿠키=${names(facts.path.outside)}`),
      `스크립트가 창을 옮길 때: readyState=${String(facts.leave.readyState)} userActivation.isActive=${String(facts.leave.userActivationActive)} 방문 기록=${String(facts.leave.historyLength)} | 인가 요청: Sec-Fetch-Site=${facts.authorize.secFetchSite} Sec-Fetch-User=${String(facts.authorize.secFetchUser)}`,
      `돌아오는 요청: Sec-Fetch-Site=${facts.callback.secFetchSite} Sec-Fetch-User=${String(facts.callback.secFetchUser)} 쿠키=${names(facts.callback.cookies)}`,
      `돌아온 뒤 저장=${names(facts.after.stored)} 토큰 POST(Sec-Fetch-Site=${facts.after.tokenPost.secFetchSite}) 쿠키=${names(facts.after.tokenPost.cookies)} 경로 안 탐색의 쿠키=${names(facts.after.insidePathNavigation)}`,
      `창 닫힘=${yes(facts.window.closed)} 방문 기록=${facts.window.historyLengthAtDone} opener=${facts.window.openerAtDone} 닫기 거절 문구=${yes(facts.window.closeRefusedMessage)} | ${describeHandle(facts.window.handle)}`,
    ].join("\n      ");
  }
  if (spec.kind === "stopover-chain") {
    return [
      `H 갈래 다른 사이트의 페이지가 연 들르는 페이지의 요청: Sec-Fetch-Site=${facts.page.secFetchSite} 쿠키=${names(facts.page.cookies)}`,
      `"시작" POST: Sec-Fetch-Site=${facts.start.secFetchSite} 쿠키=${names(facts.start.cookies)} | 그 뒤 경로 안 fetch 의 쿠키=${names(facts.path.inside)} 경로 밖 fetch 의 쿠키=${names(facts.path.outside)}`,
      `화면 없는 302 로 돌아오는 요청: Sec-Fetch-Site=${facts.callback.secFetchSite} 쿠키=${names(facts.callback.cookies)} (뒤의 같은 출처 탐색의 쿠키=${names(facts.cookiesOnSameOriginNavigation)}) 창 닫힘=${yes(facts.closed)}`,
    ].join("\n      ");
  }
  if (spec.kind === "tls") return `G 열림=${yes(facts.opened)} 상태=${String(facts.status)} 오류=${String(facts.errorCode)} 서버에 닿은 요청=${facts.requestsArrived}`;
  if (spec.what === "evaluate-activation") return `대조 누른 것이 없는 페이지의 page.evaluate 안: userActivation.isActive=${String(facts.userActivationActiveInEvaluate)}`;
  if (spec.what === "open-without-gesture") {
    return `대조 누르지 않은 window.open: 손잡이가 null=${yes(facts.handleIsNull)} userActivation.isActive=${String(facts.userActivationActive)} 서버에 닿은 요청=${facts.requestsArrived}`;
  }
  return `대조 페이지가 열지 않은 탭의 window.close(): 창 닫힘=${yes(facts.closed)} 방문 기록=${facts.historyLengthAtDone} 닫기 거절 문구=${yes(facts.closeRefusedMessage)}`;
}

// ---------------------------------------------------------------------------------------------------------------------
// 한 빌드

async function runFlavor(name, env, playwright, markers) {
  const mark = (label, ok, detail = "") => {
    markers.push({ flavor: name, name: label, ok, detail });
    console.log(`${ok === null ? "보지 않았다" : ok ? "표지 있음" : "표지 없음"}  ${name}: ${label}${detail ? `  (${detail})` : ""}`);
  };
  const flavor = FLAVORS[name];
  let browser;
  try {
    browser = await playwright.chromium.launch({ ...flavor.launch, headless: true, proxy: { server: `http://127.0.0.1:${env.proxyPort}` } });
  } catch (error) {
    mark("브라우저를 띄웠다", false, firstLine(error));
    return null;
  }
  const rounds = [];
  let version = null;
  try {
    const cdp = await browser.newBrowserCDPSession();
    version = await cdp.send("Browser.getVersion");
    mark("브라우저를 띄웠고 뜻한 실행 파일이다", flavor.product.test(version.product), `product ${version.product}`);
    const headlessAgent = /HeadlessChrome\/[\d.]+/.exec(version.userAgent ?? "");
    mark("headless 로 떴다(브라우저가 알린 userAgent 에 HeadlessChrome 이 있다)", headlessAgent !== null, `userAgent ${String(version.userAgent)}`);
    for (const spec of roundSpecs()) {
      for (let repeat = 1; repeat <= REPEAT; repeat += 1) {
        const run = newRun();
        const started = Date.now();
        const from = env.log.length;
        let outcome;
        try {
          outcome = await RUNNERS[spec.kind](browser, cdp, env, spec, run);
        } catch (error) {
          outcome = { problems: [`예외: ${firstLine(error)}`], detail: { spec } };
        }
        const round = {
          flavor: name,
          id: spec.id,
          repeat,
          run,
          seconds: (Date.now() - started) / 1000,
          measured: outcome.problems.length === 0,
          problems: outcome.problems,
          facts: outcome.facts ?? null,
          detail: outcome.detail,
          requests: env.log.slice(from).filter((entry) => entry.run === run),
        };
        rounds.push(round);
        const label = `${name} ${spec.id} #${repeat}`;
        if (round.measured) console.log(`${label}\n      ${describe(spec, round.facts)}`);
        else console.log(`측정 아님  ${label}: ${round.problems.join("; ")}`);
      }
    }
  } finally {
    await browser.close().catch(() => undefined);
  }

  const measured = rounds.filter((round) => round.measured);
  const of = (prefix) => measured.filter((round) => round.id.startsWith(prefix));
  const screens = of("login/").filter((round) => !round.id.includes("/redirect/"));
  const crossOpened = of("cross/").filter((round) => !round.id.endsWith("/goto"));
  const crossSite = [...screens.map((round) => round.facts.B.secFetchSite), ...crossOpened.map((round) => round.facts.secFetchSite)];
  mark(
    "두 호스트가 다른 사이트로 다뤄졌다(로그인 서버의 화면에서 돌아온 요청과 그 호스트의 페이지가 연 요청이 모두 cross-site)",
    screens.length === 0 || crossOpened.length === 0 ? null : crossSite.every((value) => value === "cross-site"),
    `요청 ${crossSite.length}개: ${[...new Set(crossSite)].join(", ")}`,
  );
  const closeControls = of("control/close-driver-tab");
  mark(
    "스크립트로 닫기가 무조건 되는 환경이 아니다(페이지가 열지 않았고 방문 기록이 둘인 탭은 닫히지 않는다)",
    closeControls.length === 0 ? null : closeControls.every((round) => round.facts.closed === false),
  );
  const gestureControls = of("control/open-without-gesture");
  if (flavor.popupBlocker) {
    mark(
      "팝업 차단이 켜져 있다(누르지 않은 window.open 이 null 을 돌려준다)",
      gestureControls.length === 0 ? null : gestureControls.every((round) => round.facts.handleIsNull === true && round.facts.requestsArrived === 0),
    );
  }
  mark("측정이 아닌 회차가 없다", rounds.every((round) => round.measured), `측정 아님 ${rounds.length - measured.length} / 전체 ${rounds.length}`);
  return { version, rounds };
}

// 회차 이름마다 되풀이한 결과를 모은다. 되풀이마다 같으면 하나로 줄인다.
function summarize(rounds) {
  const byId = {};
  for (const round of rounds) {
    const slot = (byId[round.id] ??= { measured: 0, notMeasured: 0, variants: [] });
    if (!round.measured) {
      slot.notMeasured += 1;
      continue;
    }
    slot.measured += 1;
    const key = JSON.stringify(round.facts);
    const variant = slot.variants.find((item) => JSON.stringify(item.facts) === key);
    if (variant === undefined) slot.variants.push({ count: 1, facts: round.facts });
    else variant.count += 1;
  }
  return byId;
}

// ---------------------------------------------------------------------------------------------------------------------

const web = findWeb();
if (web === null) {
  console.error("Playwright 를 찾지 못했다. web/ 의 의존성이 설치된 체크아웃이 필요하다(pnpm -C web install --frozen-lockfile). 이 스크립트는 내려받지 않는다");
  process.exit(1);
}
const load = createRequire(join(web, "apps", "portal", "package.json"));
const playwright = load("@playwright/test");
const versions = {
  node: process.version,
  playwright: load("@playwright/test/package.json").version,
  platform: `${process.platform} ${process.arch}`,
  playwrightFrom: web,
};

mkdirSync(OUT, { recursive: true });
const setup = [];
const setupMark = (label, ok, detail = "") => {
  setup.push({ name: label, ok, detail });
  console.log(`${ok ? "표지 있음" : "표지 없음"}  준비: ${label}${detail ? `  (${detail})` : ""}`);
};
const certificates = makeCertificates();
setupMark("사설 인증 기관과 서버 인증서를 만들었고 openssl verify 가 사슬을 받았다", !("problem" in certificates), certificates.problem ?? certificates.verify);
if ("problem" in certificates) process.exit(1);
versions.openssl = certificates.openssl;

const log = [];
const env = { log, portal: "", idp: "", proxyPort: 0, connects: [] };
const tls = { key: certificates.key, cert: certificates.cert };
const portal = createPortal(tls, env, log);
const idp = createIdp(tls, env, log);
const portalPort = await listen(portal);
const idpPort = await listen(idp);
env.portal = `https://${PORTAL_HOST}:${portalPort}`;
env.idp = `https://${IDP_HOST}:${idpPort}`;
const proxy = createProxy();
env.proxyPort = await listen(proxy.server);
env.connects = proxy.connects;

const markers = [];
const flavors = {};
let failure = null;
try {
  const withCa = await nodeGet(portalPort, PORTAL_HOST, "/portal/echo?run=node-with-ca", certificates.ca);
  const withoutCa = await nodeGet(portalPort, PORTAL_HOST, "/portal/echo?run=node-without-ca", null);
  setupMark("node 가 그 인증 기관을 주면 200 을 받는다(인증서가 이름과 사슬에 맞다)", withCa.status === 200, JSON.stringify(withCa));
  setupMark(
    "node 가 그 인증 기관을 주지 않으면 인증서 오류로 실패한다",
    typeof withoutCa.error === "string" && /CERT|SIGNATURE/.test(withoutCa.error),
    JSON.stringify(withoutCa),
  );
  for (const name of WANTED_FLAVORS) {
    const done = await runFlavor(name, env, playwright, markers);
    if (done !== null) flavors[name] = done;
  }
} catch (error) {
  failure = error;
  console.error(error);
} finally {
  for (const socket of proxy.sockets) socket.destroy();
  await new Promise((resolve) => proxy.server.close(resolve));
  for (const server of [portal, idp]) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

const summaries = {};
for (const [name, done] of Object.entries(flavors)) {
  versions[name] = done.version?.product ?? null;
  summaries[name] = summarize(done.rounds);
  for (const spec of roundSpecs()) {
    const slot = summaries[name][spec.id];
    if (slot === undefined) continue;
    const title = `요약  ${name} ${spec.id} (측정 ${slot.measured}, 측정 아님 ${slot.notMeasured})`;
    if (slot.variants.length === 0) console.log(`${title}: 측정인 회차가 없다`);
    else if (slot.variants.length === 1) console.log(`${title}\n      ${describe(spec, slot.variants[0].facts)}`);
    else {
      console.log(`${title}: 되풀이마다 달랐다`);
      for (const variant of slot.variants) console.log(`    ${variant.count}번\n      ${describe(spec, variant.facts)}`);
    }
  }
}
console.log(`판: ${JSON.stringify(versions)}`);
if (proxy.refusedHosts.size > 0) console.log(`프록시가 잇지 않은 이름: ${[...proxy.refusedHosts].join(", ")}`);

const allRounds = Object.values(flavors).flatMap((done) => done.rounds);
const notMeasured = allRounds.filter((round) => !round.measured).map(({ flavor, id, repeat, problems }) => ({ flavor, id, repeat, problems }));
writeFileSync(
  join(OUT, "results.json"),
  JSON.stringify({ versions, args: { flavors: WANTED_FLAVORS, only: args.only ?? [], repeat: REPEAT }, setup, markers, notMeasured, rounds: allRounds, refusedHosts: [...proxy.refusedHosts] }, null, 2),
);
writeFileSync(
  join(OUT, "summary.json"),
  `${JSON.stringify({ versions, args: { flavors: WANTED_FLAVORS, only: args.only ?? [], repeat: REPEAT }, setup, markers, notMeasured, summaries }, null, 2)}\n`,
);
console.log(`원본 기록: ${join(OUT, "results.json")}`);

const missing = [...setup, ...markers].filter((marker) => marker.ok === false);
const absentFlavors = WANTED_FLAVORS.filter((name) => !(name in flavors));
console.log(
  `회차 ${allRounds.length}, 측정 ${allRounds.length - notMeasured.length}, 측정 아님 ${notMeasured.length}, 빠진 표지 ${missing.length}` +
    (absentFlavors.length > 0 ? `, 뜨지 않은 빌드 ${absentFlavors.join(", ")}` : "") +
    `, 걸린 시간 ${Math.round((Date.now() - STARTED) / 1000)}초`,
);
process.exit(failure === null && missing.length === 0 && notMeasured.length === 0 && absentFlavors.length === 0 ? 0 : 1);
