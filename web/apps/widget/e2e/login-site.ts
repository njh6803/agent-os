// 로그인을 시험하는 사이트(widget-login-state 티켓 07, 명세 "시험용 사이트"). site.ts 의 서버가 같은 두 호스트 이름으로 낸다.
// 위젯 설정(로그인 주소)은 시험이 위젯 관리 서버의 데이터베이스에 넣고, 이 사이트는 로그인 주소 `/login` 과 쿠키로 사람을 알아보는
// 토큰 길을 준다. 시험 쪽이 경로를 알아야 하므로 이름을 내보낸다.
//
// - `/login` 은 로그인 페이지다. 열린 2초 뒤 `/login-done` 이 쿠키(`e2e-login`)를 달고 스스로 창을 닫는다(`window.close()`. 위젯이
//   `window.open` 으로 연 창이라 닫을 수 있다). 사람이 로그인을 마치고 창이 닫히는 흐름을 그대로 낸다. 열린 직후에는 아직
//   로그인하지 않은 상태라 위젯의 첫 물음이 signed-out 을 받고, 창이 열려 있는 동안의 안내 문구를 시험이 볼 수 있다.
//   `/logout` 은 로그아웃 끝점이다(티켓 08). POST 만 받고 쿠키를 지워 204 로 답한다. 본문도 CORS 응답 머리도 없다. 위젯이 응답을
//   읽지 않고 새 토큰 답으로 판정하기 때문이다(EMBED.md "로그아웃 끝점이 받는 요청"). 만료(티켓 09)는 경로가 아니라 쿠키가
//   스위치다. 시험이 같은 쿠키를 `expired` 값으로 달면(`LOGIN_COOKIE`, `EXPIRED_VALUE`) `/session` 이 만료로 답하고, 위젯의 다음
//   물음은 `expired` 를 받는다. 창이 다시 로그인하면 `/login-done` 이 같은 쿠키를 `1` 로 되돌린다. 질의 `anonymous=1` 이면
//   만료의 답이 익명 계속을 허락한다. 경로로 두지 않은 까닭은 시험의 전역 `fetch` 가 막혀 있고(ADR 0021), 시험 쪽 요청
//   객체는 `*.localhost` 를 풀지 못해 쿠키가 사이트의 호스트에 달리지 않기 때문이다.
// - `/session` 은 쿠키로 알아보는 토큰 길이다. 쿠키가 있으면 사이트의 키로 서명한 토큰과 이름을, 없으면 로그인하지 않았다고 답한다.
// - `/login-answer.js` 는 위젯이 토큰을 물을 때 사이트가 내는 답을 정하는 스크립트다. 질의 `mode=denied-once` 이면 첫 물음에만
//   거절로 답하고(`anonymous=1` 이면 익명 질문을 허용한다) 그 뒤로는 쿠키를 따른다. iframe 방식, 페이지 안 방식, URL 방식이 같은 파일을 쓴다.
// - `/login-site` 는 iframe 위젯을 품은 페이지, `/login-element` 는 페이지 안 위젯을 품은 페이지다. 둘 다 질의 `site`(위젯 설정의 이름)를
//   위젯에 넘긴다. iframe 페이지는 위젯의 토큰 요청에 `/login-answer.js` 의 답을 보낸다. `/login-element` 는 질의 `csp=1` 이면
//   페이지 안 방식의 사이트 정책(`elementCsp`)을 응답 머리로 단다. 로그아웃 요청이 `connect-src` 에 막히는지 재는 사례가 쓴다.
// - `/login-open` 은 URL 방식의 여는 페이지다(티켓 11). 단추를 누르면 위젯 주소를 `window.open` 으로 열고 그 창의 토큰 물음에
//   `/login-answer.js` 의 답을 돌려준다. 질의 `lifetime`(초)을 주면 답의 토큰이 그 수명이다(`/session` 이 받는다).
// - `/popup-control` 은 새 창 열기의 대조 사례다. 단추를 누른 뒤 `wait` 밀리초(질의, 기본 6,000)를 기다렸다가 `window.open` 을
//   부르고 결과를 `data-control` 에 적는다. 사람이 누른 활성이 지난 뒤의 `window.open` 은 막혀야 한다.

import type { IncomingMessage } from "node:http";
import { signToken, type SiteKey } from "@agent-os/e2e-stack";
import { elementCsp, type Answer } from "./element-site";
import type { SiteOrigins } from "./site";

/** 로그인한 사람의 이름. */
export const LOGIN_NAME = "김하나";
/** `denied-once` 판이 첫 물음에 싣는 거절 문장. */
export const LOGIN_DENIAL = "이 계정은 사용할 수 없습니다.";
/** 새 창 열기의 대조 사례가 기다리는 기본 시간(밀리초). 근거는 EMBED.md 의 "잰 것과 재지 못한 것". */
export const CONTROL_WAIT_MS = 6_000;

/** 로그인 쿠키의 이름. 시험이 만료를 흉내 낼 때도 이 이름으로 쿠키를 단다. */
export const LOGIN_COOKIE = "e2e-login";
/** 로그인 시간이 끝난 사람의 쿠키 값. 이 값이면 `/session` 이 `expired` 로 답한다. */
export const EXPIRED_VALUE = "expired";

const COOKIE = LOGIN_COOKIE;
/**
 * 로그인 쿠키의 속성. 지울 때도 같은 속성을 준다. 위젯(`widget.localhost`)과 사이트(`site.localhost`)는 등록 도메인이 달라, iframe
 * 방식에서 위젯의 문서가 보내는 로그아웃 요청은 사이트에 `cross-site` 요청이다. 그때 쿠키가 실리려면 `SameSite=None` 이어야 한다
 * (`SameSite=Lax` 로 두자 iframe 방식의 로그아웃이 통하지 않는 것을 손으로 봤다. EMBED.md "잰 것과 재지 못한 것").
 */
const COOKIE_ATTRIBUTES = "SameSite=None; Secure";
const HTML = "text/html; charset=utf-8";
const JS = "text/javascript; charset=utf-8";

function attribute(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
}

function hasCookie(request: IncomingMessage, value: string): boolean {
  const cookies = request.headers.cookie ?? "";
  return cookies.split(";").some((part) => part.trim() === `${COOKIE}=${value}`);
}

function signedIn(request: IncomingMessage): boolean {
  return hasCookie(request, "1");
}

/** 로그인한 사람의 로그인 시간이 끝난 상태. 시험이 쿠키를 `expired` 로 달면 서고, 다시 로그인하면(`/login-done`) `1` 로 바뀐다. */
function expired(request: IncomingMessage): boolean {
  return hasCookie(request, EXPIRED_VALUE);
}

const LOGIN_PAGE = `<!doctype html>
<html lang="ko">
<head><meta charset="utf-8"><title>로그인</title></head>
<body>
<p>로그인했습니다. 이 창은 곧 닫힙니다.</p>
<script>
// 사람이 로그인을 마치는 데 걸리는 시간. 쿠키는 그 끝에 달리고, 열린 직후에는 아직 로그인하지 않은 상태다.
setTimeout(async () => {
  await fetch("/login-done", { cache: "no-store" });
  window.close();
}, 2000);
</script>
</body>
</html>
`;

const ANSWER_SCRIPT = `// 사이트가 위젯의 토큰 물음에 내는 답. 물음마다 불린다.
let asked = 0;
window.loginAnswer = async () => {
  asked += 1;
  const params = new URLSearchParams(location.search);
  if (params.get("mode") === "denied-once" && asked === 1) {
    return { status: "denied", message: ${JSON.stringify(LOGIN_DENIAL)}, anonymous: params.get("anonymous") === "1" };
  }
  // 질의 lifetime(초)이 있으면 그 수명의 토큰을 받는다(위젯이 토큰이 끝나는 것을 보는 사례가 쓴다).
  const lifetime = params.get("lifetime");
  const path = lifetime === null ? "/session" : "/session?lifetime=" + encodeURIComponent(lifetime);
  const session = await (await fetch(path, { cache: "no-store" })).json();
  if (session.expired) {
    return { status: "expired", anonymous: params.get("anonymous") === "1" };
  }
  if (!session.signedIn) {
    return { status: "signed-out" };
  }
  return { token: session.token, signedIn: true, name: session.name };
};
`;

function iframePage(origins: SiteOrigins, site: string): string {
  const widget = `${origins.widget}/widget?site=${encodeURIComponent(site)}`;
  return `<!doctype html>
<html lang="ko">
<head><meta charset="utf-8"><title>로그인 사이트</title></head>
<body>
<h1>로그인 사이트</h1>
<iframe id="widget" title="위젯" src="${attribute(widget)}" style="width: 400px; height: 600px; border: 0"></iframe>
<script src="/login-answer.js"></script>
<script>
const frame = document.getElementById("widget");
window.addEventListener("message", async (event) => {
  const data = event.data;
  if (event.source !== frame.contentWindow || !data || data.type !== "agent-os/token-request") {
    return;
  }
  const answer = await window.loginAnswer();
  frame.contentWindow.postMessage({ type: "agent-os/token", id: data.id, ...answer }, ${JSON.stringify(origins.widget)});
});
</script>
</body>
</html>
`;
}

/**
 * URL 방식의 여는 페이지(EMBED.md "URL 방식"의 예시 코드와 같은 모양). 단추를 누르면 위젯 주소를 `window.open` 으로 열고, 그 창이
 * 보낸 토큰 물음에만 `/login-answer.js` 의 답을 돌려준다. 질의 `lifetime`(초)은 답이 싣는 토큰의 수명이다.
 */
function openerPage(origins: SiteOrigins, site: string, agent: string): string {
  // 위젯 설정의 이름(`site`)이나 에이전트 이름(`agent`)을 위젯 주소의 질의로 넘긴다.
  const query =
    site === "" ? `agent=${encodeURIComponent(agent)}` : `site=${encodeURIComponent(site)}`;
  const widget = `${origins.widget}/widget?${query}`;
  return `<!doctype html>
<html lang="ko">
<head><meta charset="utf-8"><title>로그인 사이트(여는 페이지)</title></head>
<body>
<h1>로그인 사이트</h1>
<button id="open" type="button">위젯 열기</button>
<script src="/login-answer.js"></script>
<script>
let widgetWindow = null;
document.getElementById("open").addEventListener("click", () => {
  widgetWindow = window.open(${JSON.stringify(widget)}, "agent-os-widget");
});
window.addEventListener("message", async (event) => {
  const data = event.data;
  if (
    widgetWindow === null ||
    event.source !== widgetWindow ||
    event.origin !== ${JSON.stringify(origins.widget)} ||
    !data ||
    data.type !== "agent-os/token-request"
  ) {
    return;
  }
  const answer = await window.loginAnswer();
  event.source.postMessage({ type: "agent-os/token", id: data.id, ...answer }, ${JSON.stringify(origins.widget)});
});
</script>
</body>
</html>
`;
}

function elementPage(origins: SiteOrigins, site: string): string {
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>로그인 사이트(페이지 안)</title>
<link rel="stylesheet" href="/element/site.css">
</head>
<body>
<h1>로그인 사이트</h1>
<agent-os-widget site="${attribute(site)}"></agent-os-widget>
<script src="/login-answer.js"></script>
<script src="/login-element/page.js"></script>
<script src="${origins.widget}/widget/element.js"></script>
</body>
</html>
`;
}

// 사이트 정책이 막은 요청을 \`data-violations\` 에 적는다(CSP 판에서 로그아웃 요청이 막히는지 본다).
const ELEMENT_SCRIPT = `document.body.dataset.violations = "";
document.addEventListener("securitypolicyviolation", (event) => {
  document.body.dataset.violations += event.violatedDirective + " " + event.blockedURI + "\\n";
});
document.querySelector("agent-os-widget").tokenProvider = () => window.loginAnswer();
`;

/**
 * 새 창 열기의 대조 사례. 단추를 누른 뒤 기다렸다가 \`window.open\` 을 부른다. 누른 순간의 사람 활성은 그 사이에 지나, 기다림이
 * 충분하면 브라우저가 막아 \`data-control\` 이 \`blocked\` 가 된다. 열렸으면 \`opened\` 이고 시험은 "재지 못함"으로 기록한다.
 */
function controlPage(origins: SiteOrigins, wait: number): string {
  return `<!doctype html>
<html lang="ko">
<head><meta charset="utf-8"><title>새 창 대조</title></head>
<body>
<button id="control" type="button">기다렸다가 열기</button>
<script>
document.getElementById("control").addEventListener("click", () => {
  setTimeout(() => {
    const opened = window.open(${JSON.stringify(`${origins.widget}/`)});
    document.body.dataset.control = opened === null ? "blocked" : "opened";
  }, ${String(wait)});
});
</script>
</body>
</html>
`;
}

function json(body: unknown): Answer {
  return {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    body: JSON.stringify(body),
  };
}

/** 로그인 사이트의 경로면 그 답, 아니면 null. */
export function loginAnswer(
  request: IncomingMessage,
  url: URL,
  origins: SiteOrigins,
  key: SiteKey,
): Answer | null {
  const site = url.searchParams.get("site") ?? "";
  switch (url.pathname) {
    case "/login":
      return {
        status: 200,
        headers: { "Content-Type": HTML, "Cache-Control": "no-store" },
        body: LOGIN_PAGE,
      };
    case "/login-done":
      return {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
          "Set-Cookie": `${COOKIE}=1; Path=/; ${COOKIE_ATTRIBUTES}`,
        },
        body: "ok",
      };
    case "/logout":
      if (request.method !== "POST") {
        return {
          status: 405,
          headers: { Allow: "POST", "Cache-Control": "no-store" },
          body: "",
        };
      }
      return {
        status: 204,
        headers: {
          "Cache-Control": "no-store",
          "Set-Cookie": `${COOKIE}=; Path=/; Max-Age=0; ${COOKIE_ATTRIBUTES}`,
        },
        body: "",
      };
    case "/session": {
      if (expired(request)) {
        return json({ signedIn: false, expired: true });
      }
      const lifetime = Number(url.searchParams.get("lifetime"));
      return json(
        signedIn(request)
          ? {
              signedIn: true,
              name: LOGIN_NAME,
              token:
                lifetime > 0
                  ? signToken(key, "login-user", lifetime)
                  : signToken(key, "login-user"),
            }
          : { signedIn: false },
      );
    }
    case "/login-open":
      return {
        status: 200,
        headers: { "Content-Type": HTML },
        body: openerPage(origins, site, url.searchParams.get("agent") ?? ""),
      };
    case "/login-answer.js":
      return { status: 200, headers: { "Content-Type": JS }, body: ANSWER_SCRIPT };
    case "/login-site":
      return { status: 200, headers: { "Content-Type": HTML }, body: iframePage(origins, site) };
    case "/login-element": {
      const headers: Record<string, string> = { "Content-Type": HTML };
      if (url.searchParams.get("csp") === "1") {
        headers["Content-Security-Policy"] = elementCsp(origins.widget);
      }
      return { status: 200, headers, body: elementPage(origins, site) };
    }
    case "/login-element/page.js":
      return { status: 200, headers: { "Content-Type": JS }, body: ELEMENT_SCRIPT };
    case "/popup-control": {
      const wait = Number(url.searchParams.get("wait") ?? CONTROL_WAIT_MS);
      return {
        status: 200,
        headers: { "Content-Type": HTML },
        body: controlPage(origins, Number.isFinite(wait) ? wait : CONTROL_WAIT_MS),
      };
    }
    default:
      return null;
  }
}
