// 로그인을 시험하는 사이트(widget-login-state 티켓 07, 명세 "시험용 사이트"). site.ts 의 서버가 같은 두 호스트 이름으로 낸다.
// 위젯 설정(로그인 주소)은 시험이 위젯 관리 서버의 데이터베이스에 넣고, 이 사이트는 로그인 주소 `/login` 과 쿠키로 사람을 알아보는
// 토큰 길을 준다. 시험 쪽이 경로를 알아야 하므로 이름을 내보낸다.
//
// - `/login` 은 로그인 페이지다. 열린 2초 뒤 `/login-done` 이 쿠키(`e2e-login`)를 달고 스스로 창을 닫는다(`window.close()`. 위젯이
//   `window.open` 으로 연 창이라 닫을 수 있다). 사람이 로그인을 마치고 창이 닫히는 흐름을 그대로 낸다. 열린 직후에는 아직
//   로그인하지 않은 상태라 위젯의 첫 물음이 signed-out 을 받고, 창이 열려 있는 동안의 안내 문구를 시험이 볼 수 있다.
//   로그아웃 끝점은 티켓 08 이 더한다.
// - `/session` 은 쿠키로 알아보는 토큰 길이다. 쿠키가 있으면 사이트의 키로 서명한 토큰과 이름을, 없으면 로그인하지 않았다고 답한다.
// - `/login-answer.js` 는 위젯이 토큰을 물을 때 사이트가 내는 답을 정하는 스크립트다. 질의 `mode=denied-once` 이면 첫 물음에만
//   거절로 답하고(`anonymous=1` 이면 익명 질문을 허용한다) 그 뒤로는 쿠키를 따른다. 두 임베드 방식이 같은 파일을 쓴다.
// - `/login-site` 는 iframe 위젯을 품은 페이지, `/login-element` 는 페이지 안 위젯을 품은 페이지다. 둘 다 질의 `site`(위젯 설정의 이름)를
//   위젯에 넘긴다. iframe 페이지는 위젯의 토큰 요청에 `/login-answer.js` 의 답을 보낸다.
// - `/popup-control` 은 새 창 열기의 대조 사례다. 단추를 누른 뒤 `wait` 밀리초(질의, 기본 6,000)를 기다렸다가 `window.open` 을
//   부르고 결과를 `data-control` 에 적는다. 사람이 누른 활성이 지난 뒤의 `window.open` 은 막혀야 한다.

import type { IncomingMessage } from "node:http";
import { signToken, type SiteKey } from "@agent-os/e2e-stack";
import type { Answer } from "./element-site";
import type { SiteOrigins } from "./site";

/** 로그인한 사람의 이름. */
export const LOGIN_NAME = "김하나";
/** `denied-once` 판이 첫 물음에 싣는 거절 문장. */
export const LOGIN_DENIAL = "이 계정은 사용할 수 없습니다.";
/** 새 창 열기의 대조 사례가 기다리는 기본 시간(밀리초). 근거는 EMBED.md 의 "잰 것과 재지 못한 것". */
export const CONTROL_WAIT_MS = 6_000;

const COOKIE = "e2e-login";
const HTML = "text/html; charset=utf-8";
const JS = "text/javascript; charset=utf-8";

function attribute(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
}

function signedIn(request: IncomingMessage): boolean {
  const cookies = request.headers.cookie ?? "";
  return cookies.split(";").some((part) => part.trim() === `${COOKIE}=1`);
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
  const session = await (await fetch("/session", { cache: "no-store" })).json();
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

const ELEMENT_SCRIPT = `document.querySelector("agent-os-widget").tokenProvider = () => window.loginAnswer();\n`;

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
          "Set-Cookie": `${COOKIE}=1; Path=/; SameSite=Lax`,
        },
        body: "ok",
      };
    case "/session":
      return json(
        signedIn(request)
          ? { signedIn: true, name: LOGIN_NAME, token: signToken(key, "login-user") }
          : { signedIn: false },
      );
    case "/login-answer.js":
      return { status: 200, headers: { "Content-Type": JS }, body: ANSWER_SCRIPT };
    case "/login-site":
      return { status: 200, headers: { "Content-Type": HTML }, body: iframePage(origins, site) };
    case "/login-element":
      return { status: 200, headers: { "Content-Type": HTML }, body: elementPage(origins, site) };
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
