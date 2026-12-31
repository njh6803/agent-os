// 위젯을 품는 사이트(web-widget 명세 "임베드"의 두 방식). 위젯과 다른 출처에 선다. 같은 서버가 두 호스트 이름으로
// 불리며 출처 둘을 낸다. `site.localhost` 는 사이트 파일의 허용 출처이고 `other.localhost` 는 아니다.
//
// - `/` 는 iframe 위젯을 품은 페이지다. 질의 `agent` 가 위젯의 에이전트다. 질의 `site` 를 주면 위젯에 그대로 넘기고 그때는
//   `agent` 를 주지 않으면 넘기지 않는다(위젯 설정이 에이전트를 준다). 위젯이 토큰을 물으면 이 서버의 `/token` 에서
//   받아 그 iframe 의 창에만 위젯 출처를 대상으로 답한다.
// - 질의 `intruders=1` 이면 페이지가 답하기 전에 끼어드는 iframe 둘(같은 허용 출처의 형제, 허용 밖 출처)이 같은 `id`
//   로 가짜 토큰을 위젯에 먼저 보낸다. 둘이 보냈다고 알린 뒤 0.5초를 더 기다려 페이지가 진짜 토큰을 보낸다. 위젯이
//   가짜를 받으면 401 이 되고, 버리면 진짜로 실행이 끝난다.
// - 질의 `sub` 가 있으면 페이지가 토큰마다 그 주체를 청한다. 없으면 이 사이트 서버가 뜰 때 정한 사용자 하나가 주체다. 위젯은
//   저장한 대화의 묶음(발급자와 주체)을 새로 받은 토큰과 견줘, 넘겨받을 수 없는 다른 주체면(로그인 확인 표시와 그 앞의
//   주체를 적은 `anonymous_sub` 가 없는 이 시험의 토큰은 모두 그렇다) 앞 사람의 대화와 입력창의 글을 지운다. 뜰 때와
//   돌아온 신호(창이 포커스를 받는 때 등)마다 다시 묻기 때문에, 토큰마다 새 주체를 내면 같은 사람이 계속 바뀐 것으로 읽혀
//   쓰던 글이 지워진다.
// - 질의 `notice=1` 이면 페이지가 고지를 확인받아야 하는 사이트를 흉내 낸다(widget-login-state 티켓 06). 위젯이 까닭
//   `notice-acknowledged` 를 싣지 않은 물음에는 상태 답 `notice-required` 를 보내고, 싣고 물으면 그때부터 토큰을 준다.
//   받은 물음의 까닭은 `document.body.dataset.reasons` 에 쉼표로 이어 적어, 시험이 위젯이 까닭을 실었는지 본다(까닭이 없으면
//   `-`). 확인은 페이지가 기억할 뿐 위젯은 저장하지 않는다.
// - `/token` 은 사이트의 키로 서명한 새 토큰이다. 질의 `sub` 가 그 주체다. 시험이 서버에 직접 보내는 요청도 이것을 쓴다.
// - `/element` 와 그 아래는 페이지 안 방식의 페이지다(element-site.ts).
// - `/login`, `/session`, `/login-site`, `/login-element` 등은 로그인을 시험하는 사이트다(login-site.ts).
//
// iframe 페이지의 스크립트는 인라인이고 CSP 를 두지 않는다. CSP 를 다는 페이지는 페이지 안 방식의 한 판뿐이다.

import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { MARKDOWN_IMAGE_PATH, signToken, type SiteKey } from "@agent-os/e2e-stack";
import { elementAnswer } from "./element-site";
import { loginAnswer } from "./login-site";

export const INTRUDER_TOKEN = "intruder-token";

/** 한 점짜리 PNG. 이미지가 실제로 그려지면 불려 가는 그림이다. */
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

/** 끼어드는 iframe 둘. 같은 허용 출처의 형제와 허용 밖 출처(`otherOrigin`)다. */
function intruderFrames(otherOrigin: string): string {
  return `<iframe class="intruder" title="형제" src="/intruder"></iframe>
<iframe class="intruder" title="남" src="${otherOrigin}/intruder"></iframe>`;
}

/** iframe 위젯을 품은 페이지. `nested` 는 위젯 iframe 뒤에 둘 끼어드는 iframe 의 마크업이고 없으면 빈 글이다. */
function page(
  widgetOrigin: string,
  query: URLSearchParams,
  sub: string | null,
  nested: string,
  options: { readonly notice: boolean },
): string {
  const widget = `${widgetOrigin}/widget?${query.toString()}`;
  const tokenPath = sub === null ? "/token" : `/token?sub=${encodeURIComponent(sub)}`;
  // 위젯 iframe 이 첫 프레임이어야 끼어드는 iframe 이 `parent.frames[0]` 으로 찾는다.
  return `<!doctype html>
<html lang="ko">
<head><meta charset="utf-8"><title>사이트</title></head>
<body>
<h1>사이트</h1>
<iframe id="widget" title="위젯" src="${widget}" style="width: 400px; height: 600px; border: 0"></iframe>
${nested}
<script>
const WIDGET = ${JSON.stringify(widgetOrigin)};
const NOTICE = ${JSON.stringify(options.notice)};
let acknowledged = false;
const frame = document.getElementById("widget");
const intruders = Array.from(document.querySelectorAll("iframe.intruder"));
function intrude(id) {
  return new Promise((resolve) => {
    let sent = 0;
    const onSent = (event) => {
      if (event.data && event.data.type === "e2e/intruded" && ++sent === intruders.length) {
        window.removeEventListener("message", onSent);
        resolve();
      }
    };
    window.addEventListener("message", onSent);
    for (const nested of intruders) {
      nested.contentWindow.postMessage({ type: "e2e/intrude", id }, "*");
    }
  });
}
window.addEventListener("message", async (event) => {
  const data = event.data;
  if (event.source !== frame.contentWindow || !data || data.type !== "agent-os/token-request") {
    return;
  }
  if (intruders.length > 0) {
    await intrude(data.id);
    // 끼어들기가 그 회차에 실제로 났다는 표지. 시험이 이것을 본다.
    document.body.dataset.intruded = String(intruders.length);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (NOTICE) {
    const reason = data.reason === undefined ? "-" : String(data.reason);
    document.body.dataset.reasons = (document.body.dataset.reasons ? document.body.dataset.reasons + "," : "") + reason;
    if (data.reason === "notice-acknowledged") {
      acknowledged = true;
    }
    if (!acknowledged) {
      frame.contentWindow.postMessage({ type: "agent-os/token", id: data.id, status: "notice-required" }, WIDGET);
      return;
    }
  }
  const token = await (await fetch(${JSON.stringify(tokenPath)})).text();
  frame.contentWindow.postMessage({ type: "agent-os/token", id: data.id, token }, WIDGET);
});
</script>
</body>
</html>
`;
}

function intruder(widgetOrigin: string): string {
  return `<!doctype html>
<html lang="ko">
<head><meta charset="utf-8"><title>끼어드는 프레임</title></head>
<body>
<script>
window.addEventListener("message", (event) => {
  const data = event.data;
  if (event.source !== window.parent || !data || data.type !== "e2e/intrude") {
    return;
  }
  window.parent.frames[0].postMessage(
    { type: "agent-os/token", id: data.id, token: ${JSON.stringify(INTRUDER_TOKEN)} },
    ${JSON.stringify(widgetOrigin)},
  );
  window.parent.postMessage({ type: "e2e/intruded" }, "*");
});
</script>
</body>
</html>
`;
}

export interface SiteOrigins {
  readonly widget: string;
  readonly other: string;
}

/** 그 포트의 루프백에 선 사이트 서버. */
export async function startSite(port: number, origins: SiteOrigins, key: SiteKey): Promise<Server> {
  const user = randomUUID();
  const server = createServer((incoming, outgoing) => {
    const url = new URL(incoming.url ?? "/", "http://site.localhost");
    if (url.pathname === "/token") {
      outgoing.writeHead(200, {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      });
      outgoing.end(signToken(key, url.searchParams.get("sub") ?? user));
      return;
    }
    if (url.pathname === MARKDOWN_IMAGE_PATH) {
      // `markdown` 에이전트의 출력에 든 이미지의 주소. 위젯이 이미지를 그리지 않는지를 시험이 이 경로에 닿은 요청의 수로 본다.
      outgoing.writeHead(200, { "Content-Type": "image/png", "Cache-Control": "no-store" });
      outgoing.end(PIXEL);
      return;
    }
    if (url.pathname === "/intruder") {
      outgoing.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      outgoing.end(intruder(origins.widget));
      return;
    }
    if (url.pathname === "/") {
      // 위젯에 넘기는 질의. `site` 가 있으면 그것을 넘기고, `agent` 는 줄 때만 넘긴다. 둘 다 없으면 에이전트 `tools` 다.
      const query = new URLSearchParams();
      const site = url.searchParams.get("site");
      const agent = url.searchParams.get("agent") ?? (site === null ? "tools" : null);
      if (site !== null) {
        query.set("site", site);
      }
      if (agent !== null) {
        query.set("agent", agent);
      }
      const nested = url.searchParams.get("intruders") === "1" ? intruderFrames(origins.other) : "";
      outgoing.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      const notice = url.searchParams.get("notice") === "1";
      outgoing.end(page(origins.widget, query, url.searchParams.get("sub"), nested, { notice }));
      return;
    }
    const answer = loginAnswer(incoming, url, origins, key) ?? elementAnswer(url, origins);
    if (answer !== null) {
      outgoing.writeHead(answer.status, answer.headers);
      outgoing.end(answer.body);
      return;
    }
    outgoing.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    outgoing.end("site: not found\n");
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  return server;
}
