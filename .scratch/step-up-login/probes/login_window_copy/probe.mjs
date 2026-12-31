// step-up-login 프로브: 위젯이 연 로그인 창이 저장한 대화의 사본을 들고 뜨는지, 여는 순간에 대화를 치우면 사본이 없는지.
//
// 위젯은 대화를 sessionStorage 에 두고(web/packages/widget-ui/src/lib/storage.ts) 로그인 주소를 window.open(주소, "_blank")
// 으로 연다(web/apps/widget/components/pages/useLoginWindow.ts). 로그인을 마친 창이 위젯이 있는 페이지로 가는 사이트에서 그
// 창의 위젯이 저장한 대화를 읽으면, 로그인을 기다리던 질문을 두 창이 저마다 다시 보낸다. 창을 여는 순간에만 대화를
// 저장소에서 치웠다가 곧바로 되돌려 놓으면 그 창에는 대화가 없어야 한다. 그 둘을 Chromium, Firefox, WebKit 으로 본다. 위젯이 아니라 사이트의
// 페이지가 로그인 창을 스스로 여는 경우도 함께 본다. 제품 코드는 쓰지 않고 사이트의 페이지, 위젯의 문서, 로그인 서버를
// node:https 로 흉내 낸다. 열쇠의 이름은 프로브의 것이다.
//
// 띄우는 것(모두 127.0.0.1, 네트워크를 타지 않는다). 인증서와 프록시는 widget-login-state 의 kit.mjs 의 것이다
//   - https 서버 하나. 세 이름으로 답한다
//       app.site.test      사이트의 페이지 (S)
//       widget.other.test  사이트와 등록 도메인이 다른 위젯의 출처 (W)
//       login.idp.test     사이트와 등록 도메인이 다른 로그인 서버 (I)
//
// 재는 칸(빌드마다). 붙이는 방식 넷 x 로그인하는 길 셋 x 여는 법 여섯
//   붙이는 방식
//     inPage     사이트의 페이지 안. 저장소가 사이트 출처의 것이다. 로그인을 마친 창은 위젯이 있는 같은 페이지로 간다
//     iframe     사이트의 페이지 안의 iframe 이 위젯이다. 로그인을 마친 창은 같은 iframe 이 든 페이지로 간다
//     url        사이트의 페이지가 연 창 전체가 위젯이다. 로그인을 마친 창은 위젯을 여는 단추가 있는 사이트의 페이지로 가고,
//                그 단추를 눌러 위젯을 연다. 창의 이름은 EMBED.md 의 예시 코드처럼 언제나 같다
//     urlBlank   url 과 같고, 창의 이름을 주지 않는다("_blank")
//   로그인하는 길. 길마다 로그인 페이지에서 사람이 단추를 한 번 눌러 돌아온다
//     sameOrigin   로그인 페이지가 사이트의 출처에 있다
//     crossOrigin  로그인 시작 주소가 로그인 서버(I)로 보내고, 거기서 사이트로 돌아온다
//     coop         crossOrigin 과 같고, 로그인 서버의 응답이 Cross-Origin-Opener-Policy: same-origin 을 싣는다
//   여는 법
//     keep     지금의 위젯처럼 window.open(주소, "_blank") 만 부른다
//     stash    대화의 열쇠를 지우고, window.open 을 부르고, 곧바로 대화를 다시 쓴다
//     cut      window.open(주소, "_blank", "noopener")
//     link     <a target="_blank" rel="noopener"> 를 누른다. 새 창이 막혔을 때 위젯이 보이는 링크의 꼴이다
//     site     위젯이 아니라 사이트의 페이지가 window.open(주소, "_blank") 로 연다. url 과 urlBlank 에서는 위젯의 창을 연 그
//              페이지다. inPage 에서는 위젯의 문서가 곧 사이트의 페이지라 keep 과 같다
//     siteCut  site 와 같고 "noopener" 를 준다
//   칸마다 적는 것
//     readIn        대화를 어디에서 읽었나. loginWindow(로그인 창), newWindow(로그인 창이 새로 연 위젯의 창),
//                   originalWindow(로그인 창이 연 위젯이 새 창이 아니라 처음 위젯의 창에 떴다)
//     conversation  거기에 대화의 열쇠가 있는가
//     other         거기에 같은 저장소의 다른 열쇠가 있는가. 사본이 만들어졌는지를 이것으로 본다
//     original      처음 위젯에 대화가 그대로 있는가
//
// 표지(측정이 재려던 상황에서 났는지). 하나라도 없으면 그 회차는 측정이 아니라고 세고 종료 코드가 0 이 아니다.
//   회차마다
//     - 단추를 누르기 앞에 위젯의 저장소에 대화가 있었다
//     - 여는 순간의 위젯의 저장소: stash 는 대화가 없었고 위젯이 여는 나머지 셋은 있었다(창을 열기 바로 앞에 읽었다)
//     - 로그인 창은 처음 창과 다른 창이고, 로그인하는 길의 문서를 차례로 받은 뒤 도착할 페이지에 있다(서버의 기록과 주소)
//     - 손잡이: 로그인 창이 열려 있을 때 여는 쪽의 손잡이는 closed 가 거짓이다. coop 에서는 참으로 바뀐다(머리가 실제로
//       걸렸다는 뜻이다. 문서가 뜬 뒤 곧바로 바뀌지 않는 때가 있어 바뀔 때까지 기다린다). cut, link, siteCut 에는 손잡이가 없다
//     - coop: 로그인 서버가 그 머리를 냈다고 기록했다
//     - 읽은 문서가 보안 컨텍스트이고, 그 주소가 기대한 위젯의 문서다
//   빌드마다
//     - 양성 대조: keep 의 inPage/sameOrigin 에서 로그인 창에 대화가 있다. 프로브가 사본을 볼 줄 안다는 뜻이다
//     - 음성 대조: cut 과 link 의 inPage/sameOrigin 에서 로그인 창에 두 열쇠가 모두 없다. 앞의 대화가 창을 열며 생긴
//       사본이라는 뜻이다
//     - 되풀이한 회차의 결과가 서로 같다(--repeat 1 이면 견줄 것이 없어 이 표지를 찍지 않는다). webkit 의 stash 는 본래 갈려서
//       빼고 횟수만 찍는다
//     - 그렇게 뺀 칸에서도 처음 위젯의 대화는 회차마다 그대로다. 뺀 칸이 있을 때만 찍는다
//
// 회차 하나가 예외로 끝나거나 ROUND_TIMEOUT_MS 안에 끝나지 않으면 그 회차만 측정이 아니라고 세고 나머지를 이어 간다.
//
// 결과는 같은 폴더의 expected.json 과 견준다. 다르면 다른 자리를 찍고 1 로 끝난다. expected.json 은 미리 적은 기대가 아니라 첫
// 측정의 결과를 --update 로 받아 적은 것이다. --only 로 칸을 고르면 견주지 않고 대조 둘도 보지 않는다. 원본 기록은 --out 폴더의
// results.json 에 쓴다.
//
// 빌드 넷(모두 Playwright 가 내려받은 것이고 제품 브라우저가 아니다). --flavor all 은 앞의 둘이다
//   headless-shell  Playwright 의 기본값
//   chromium        깔려 있는 전체 Chromium 을 새 headless 로 띄운다(channel "chromium"). 판이 앞의 것과 다를 수 있어 저마다
//                   찍는다
//   firefox, webkit  깔려 있어야 돌므로 이름으로만 고른다. 둘이 없는 기계에서는 사진 비교가 쓰는 Playwright 이미지
//                   (web/tools/visual.ts 의 IMAGE)에서 돌린다. 명령은 폴더 위의 README.md 에 있다
//
// 돌리기: node .scratch/step-up-login/probes/login_window_copy/probe.mjs [--flavor headless-shell|chromium|firefox|webkit|all]
//                                                                       [--repeat 수]
//                                                                       [--only 칸 이름의 앞머리] [--out 폴더] [--update]

import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import https from "node:https";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { createProxy, differences, listen, makeCert, writeExpected } from "../../../widget-login-state/probes/kit.mjs";

const HERE = import.meta.dirname;
const ROOT = join(HERE, "..", "..", "..", "..");
const APP = join(ROOT, "web", "apps", "widget");
const EXPECTED = join(HERE, "expected.json");
const load = createRequire(join(APP, "package.json"));

const HOSTS = { S: "app.site.test", W: "widget.other.test", I: "login.idp.test" };
const HOST_NAMES = Object.values(HOSTS);
const KEYS = { conversation: "probe-widget:agent", other: "probe-site:other" };
const WINDOW_NAME = "agent-os-widget";
const COOP = "same-origin";

const METHODS = ["inPage", "iframe", "url", "urlBlank"];
const ROUTES = ["sameOrigin", "crossOrigin", "coop"];
const OPENS = ["keep", "stash", "cut", "link", "site", "siteCut"];
const FLAVORS = {
  "headless-shell": { engine: "chromium", options: {} },
  chromium: { engine: "chromium", options: { channel: "chromium" } },
  firefox: { engine: "firefox", options: {} },
  webkit: { engine: "webkit", options: {} },
};
// 이름 없이 부를 때 도는 빌드. Firefox 와 WebKit 은 이 저장소의 다른 시험이 쓰지 않아 깔려 있지 않은 기계가 많다.
const DEFAULT_FLAVORS = ["headless-shell", "chromium"];
// 되풀이할 때마다 결과가 갈리는 칸. WebKit 은 여는 순간에 치운 대화를 로그인 창에 복사할 때가 있다. 이 칸은 결과를 하나로 적지
// 않고 횟수를 찍으며, "되풀이한 회차의 결과가 같다"와 expected.json 에 들지 않는다. 첫 측정을 본 뒤에 뺐다. 갈리는 것은
// 로그인 창의 사본뿐이라, 처음 위젯의 대화가 남았는지는 이 칸에서도 회차마다 표지로 본다.
const varies = (flavor, cell) => flavor === "webkit" && cell.open === "stash";
const STEP_TIMEOUT_MS = 20_000;
const ROUND_TIMEOUT_MS = 90_000;
const AT_ONCE = 4;

const { values: args } = parseArgs({
  options: {
    flavor: { type: "string", default: "all" },
    repeat: { type: "string", default: "2" },
    only: { type: "string", default: "" },
    out: { type: "string" },
    update: { type: "boolean", default: false },
  },
});
const CHOSEN = args.flavor === "all" ? DEFAULT_FLAVORS : [args.flavor];
const REPEAT = Number(args.repeat);
if (!CHOSEN.every((name) => Object.hasOwn(FLAVORS, name)) || !Number.isInteger(REPEAT) || REPEAT < 1) {
  console.error(`--flavor 는 ${Object.keys(FLAVORS).join(", ")}, all 가운데 하나이고 --repeat 는 1 이상의 정수다`);
  process.exit(2);
}
const CELLS = METHODS.flatMap((method) =>
  ROUTES.flatMap((route) => OPENS.map((open) => ({ method, route, open, key: `${open}/${method}/${route}` }))),
).filter((cell) => cell.key.startsWith(args.only));
if (CELLS.length === 0) {
  console.error(`--only ${args.only} 에 맞는 칸이 없다`);
  process.exit(2);
}
const WHOLE = args.only === "";
const OUT = args.out ?? mkdtempSync(join(tmpdir(), "login-window-copy-"));
mkdirSync(OUT, { recursive: true });

const markers = [];
const mark = (name, ok, detail = "") => {
  markers.push({ name, ok, detail });
  console.log(`${ok ? "표지 있음" : "표지 없음"}  ${name}${detail ? `  (${detail})` : ""}`);
};

// ---------------------------------------------------------------------------------------------------------------------
// 서버. 문서는 모두 비어 있고, 단추와 저장은 브라우저 안에서 심는다.

const html = (body) =>
  `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>probe</title></head><body>${body}</body></html>`;

/** 로그인을 마친 창이 닿을 사이트의 페이지. */
const LANDING = { inPage: "/page", iframe: "/host", url: "/launcher", urlBlank: "/launcher" };

function createSite(tls) {
  const log = [];
  const server = https.createServer(tls, (request, response) => {
    const url = new URL(request.url ?? "/", `https://${request.headers.host}`);
    const { port, pathname, searchParams } = url;
    const at = (name, path) => `https://${HOSTS[name]}:${port}${path}?${searchParams.toString()}`;
    const run = searchParams.get("run");
    const route = searchParams.get("route");
    const method = searchParams.get("method");
    const coop = pathname === "/authorize" && route === "coop" ? COOP : null;
    log.push({ run, host: url.hostname, path: pathname, coop });
    const send = (status, headers, body = "") => {
      response.writeHead(status, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        ...(coop === null ? {} : { "Cross-Origin-Opener-Policy": coop }),
        ...headers,
      });
      response.end(body);
    };
    const continueLink = `<a id="continue" href="${at("S", "/login/done")}">로그인</a>`;
    switch (`${url.hostname}${pathname}`) {
      case `${HOSTS.S}/page`:
      case `${HOSTS.S}/launcher`:
      case `${HOSTS.W}/widget`:
        send(200, {}, html(""));
        return;
      case `${HOSTS.S}/host`:
        send(200, {}, html(`<iframe id="widget" src="${at("W", "/widget")}"></iframe>`));
        return;
      case `${HOSTS.S}/login/start`:
        if (route === "sameOrigin") send(200, {}, html(continueLink));
        else send(302, { Location: at("I", "/authorize") });
        return;
      case `${HOSTS.I}/authorize`:
        send(200, {}, html(continueLink));
        return;
      case `${HOSTS.S}/login/done`:
        send(302, { Location: at("S", LANDING[method] ?? "/page") });
        return;
      default:
        send(404, {});
    }
  });
  return { server, log };
}

// ---------------------------------------------------------------------------------------------------------------------
// 브라우저 안에서 도는 것

/** 위젯의 몫. 저장소에 대화와 다른 열쇠를 적는다. __first 는 이 문서가 처음 위젯의 것이라는 표시다. */
const installConversation = ({ keys, run }) => {
  window.__first = true;
  sessionStorage.setItem(keys.other, run);
  sessionStorage.setItem(keys.conversation, run);
};

/** 로그인 주소를 여는 문서(위젯이나 사이트의 페이지)의 몫. 로그인 단추(또는 링크)를 둔다. 여는 순간의 저장소를 적어 둔다. */
const installLogin = ({ loginUrl, open, keys }) => {
  window.__probe = { atOpen: "안 열었다", handle: null };
  const link = document.createElement(open === "link" ? "a" : "button");
  link.id = "login";
  link.textContent = "로그인";
  if (open === "link") {
    link.href = loginUrl;
    link.target = "_blank";
    link.rel = "noopener";
  }
  link.addEventListener("click", () => {
    const saved = sessionStorage.getItem(keys.conversation);
    if (open === "stash") sessionStorage.removeItem(keys.conversation);
    window.__probe.atOpen = sessionStorage.getItem(keys.conversation);
    if (["cut", "siteCut"].includes(open)) window.__probe.handle = window.open(loginUrl, "_blank", "noopener");
    if (["keep", "stash", "site"].includes(open)) window.__probe.handle = window.open(loginUrl, "_blank");
    if (open === "stash") sessionStorage.setItem(keys.conversation, saved);
  });
  document.body.append(link);
};

/** 사이트의 몫. 위젯을 창으로 여는 단추다. */
const installLauncher = ({ widgetUrl, name }) => {
  const button = document.createElement("button");
  button.id = "launch";
  button.textContent = "상담 열기";
  button.addEventListener("click", () => {
    window.open(widgetUrl, name);
  });
  document.body.append(button);
};

const readStorage = (keys) => ({
  secure: window.isSecureContext,
  url: window.location.href,
  conversation: sessionStorage.getItem(keys.conversation),
  other: sessionStorage.getItem(keys.other),
});

const readOpener = () => ({
  atOpen: window.__probe.atOpen,
  handle: window.__probe.handle === null ? null : { closed: window.__probe.handle.closed },
});

// ---------------------------------------------------------------------------------------------------------------------
// 한 회차

/** 조건이 맞을 때까지 기다린다. 제한 시간을 넘기면 null 이다. */
async function until(look) {
  const end = Date.now() + STEP_TIMEOUT_MS;
  for (;;) {
    const seen = await look();
    if (seen !== null) return seen;
    if (Date.now() > end) return null;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

/** 제한 시간 안에 끝나지 않으면 예외로 끝낸다. page.evaluate 와 browser.close 는 제한 시간을 받지 않아 여기서 건다. */
async function within(ms, what, work) {
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} ${ms / 1000}초 안에 끝나지 않았다`)), ms);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** 창을 여는 일을 하고 새로 뜬 창을 돌려준다. 둘을 함께 기다려, 하나가 실패해도 다른 하나의 거절이 처리기 없이 남지 않는다. */
async function opened(context, act) {
  const [popup] = await Promise.all([context.waitForEvent("page", { timeout: STEP_TIMEOUT_MS }), act()]);
  popup.setDefaultTimeout(STEP_TIMEOUT_MS);
  await popup.waitForLoadState("load");
  return popup;
}

async function widgetFrame(page, widgetUrl) {
  return until(async () => {
    const frame = page.frames().find((one) => one.url() === widgetUrl) ?? null;
    if (frame !== null) await frame.waitForLoadState("load");
    return frame;
  });
}

async function runCell(browser, env, cell) {
  const run = `r${randomBytes(6).toString("hex")}`;
  const query = `run=${run}&method=${cell.method}&route=${cell.route}`;
  const at = (name, path) => `https://${HOSTS[name]}:${env.port}${path}?${query}`;
  const widgetUrl = at("W", "/widget");
  const landingUrl = at("S", LANDING[cell.method]);
  const byUrl = cell.method === "url" || cell.method === "urlBlank";
  const windowName = cell.method === "url" ? WINDOW_NAME : "_blank";
  const problems = [];
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  try {
    // 처음 위젯을 띄운다.
    const page = await context.newPage();
    page.setDefaultTimeout(STEP_TIMEOUT_MS);
    await page.goto(landingUrl);
    let widget = page;
    if (cell.method === "iframe") widget = await widgetFrame(page, widgetUrl);
    if (byUrl) {
      await page.evaluate(installLauncher, { widgetUrl, name: windowName });
      widget = await opened(context, () => page.click("#launch"));
    }
    if (widget === null) return { problems: ["처음 위젯의 문서가 뜨지 않았다"] };
    const loginUrl = at("S", "/login/start");
    await widget.evaluate(installConversation, { keys: KEYS, run });
    const bySite = cell.open === "site" || cell.open === "siteCut";
    const opener = bySite ? page : widget;
    await opener.evaluate(installLogin, { loginUrl, open: cell.open, keys: KEYS });

    // 로그인 창을 열고, 로그인 페이지에서 단추를 눌러 사이트로 돌아온다.
    const ready = await widget.evaluate(readStorage, KEYS);
    if (ready.conversation !== run) problems.push("단추를 누르기 앞에 위젯의 저장소에 대화가 없다");
    const login = await opened(context, () => opener.click("#login"));
    if (login === page || login === widget) problems.push("로그인 창이 새 창이 아니다");
    const loginPage = cell.route === "sameOrigin" ? loginUrl : at("I", "/authorize");
    if (login.url() !== loginPage) problems.push(`로그인 페이지의 주소가 다르다: ${login.url()}`);
    const seen = await opener.evaluate(readOpener);
    const expectedAtOpen = cell.open === "stash" ? null : run;
    if (opener === widget && seen.atOpen !== expectedAtOpen) {
      problems.push(`여는 순간의 대화가 기대와 다르다: ${String(seen.atOpen)}`);
    }
    if (["cut", "link", "siteCut"].includes(cell.open)) {
      if (seen.handle !== null) problems.push(`손잡이가 없어야 하는데 있다: ${JSON.stringify(seen.handle)}`);
    } else {
      const wanted = cell.route === "coop";
      const settled = await until(async () => {
        const { handle } = await opener.evaluate(readOpener);
        return handle?.closed === wanted ? handle : null;
      });
      if (settled === null) problems.push(`로그인 창이 열려 있을 때 손잡이의 closed 가 ${wanted} 가 되지 않았다`);
    }
    await login.click("#continue");
    await login.waitForURL(landingUrl);
    await login.waitForLoadState("load");

    // 서버가 받은 차례. 로그인 창이 로그인하는 길을 정말 지났는지 본다.
    const passed = env.log.filter((entry) => entry.run === run).map((entry) => entry.path);
    const route = ["/login/start", ...(cell.route === "sameOrigin" ? [] : ["/authorize"]), "/login/done", LANDING[cell.method]];
    const from = passed.indexOf("/login/start");
    if (JSON.stringify(passed.slice(from, from + route.length)) !== JSON.stringify(route)) {
      problems.push(`서버가 받은 차례가 다르다: ${passed.join(" ")}`);
    }
    const headers = env.log.filter((entry) => entry.run === run && entry.coop === COOP).length;
    if (headers !== (cell.route === "coop" ? 1 : 0)) problems.push(`머리를 실은 응답이 ${headers}번이다`);

    // 로그인 창 쪽의 위젯이 읽을 저장소를 읽는다.
    let readIn = "loginWindow";
    let target = login;
    if (cell.method === "iframe") target = await widgetFrame(login, widgetUrl);
    if (byUrl) {
      await login.evaluate(installLauncher, { widgetUrl, name: windowName });
      const before = new Set(context.pages());
      await login.click("#launch");
      const landed = await until(async () => {
        const fresh = context.pages().find((one) => !before.has(one));
        if (fresh !== undefined) return { page: fresh, readIn: "newWindow" };
        const kept = await widget.evaluate(() => window.__first === true).catch(() => true);
        return kept ? null : { page: widget, readIn: "originalWindow" };
      });
      if (landed === null) return { run, problems: [...problems, "로그인 창이 연 위젯을 찾지 못했다"] };
      ({ readIn } = landed);
      target = landed.page;
      await target.waitForURL(widgetUrl);
      await target.waitForLoadState("load");
    }
    if (target === null) return { run, problems: [...problems, "로그인 창에 위젯의 문서가 뜨지 않았다"] };
    const copy = await target.evaluate(readStorage, KEYS);
    if (copy.secure !== true) problems.push("읽은 문서가 보안 컨텍스트가 아니다");
    const readUrl = cell.method === "inPage" ? landingUrl : widgetUrl;
    if (copy.url !== readUrl) problems.push(`읽은 문서의 주소가 다르다: ${copy.url}`);
    for (const [name, value] of Object.entries({ conversation: copy.conversation, other: copy.other })) {
      if (value !== null && value !== run) problems.push(`${name} 의 값이 이 회차의 것이 아니다: ${value}`);
    }
    const original = await widget.evaluate(readStorage, KEYS);
    if (problems.length > 0) return { run, problems };
    return {
      run,
      fact: {
        readIn,
        conversation: copy.conversation !== null,
        other: copy.other !== null,
        original: original.conversation === run,
      },
    };
  } finally {
    await context.close();
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// 한 빌드

async function pool(jobs, size) {
  const results = new Array(jobs.length);
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const index = next++;
      results[index] = await jobs[index]();
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, jobs.length) }, worker));
  return results;
}

async function runFlavor(name, env, playwright) {
  let browser;
  try {
    const { engine, options } = FLAVORS[name];
    browser = await playwright[engine].launch({
      ...options,
      proxy: { server: `http://127.0.0.1:${env.proxyPort}` },
    });
  } catch (error) {
    mark(`${name}: 브라우저를 띄웠다`, false, String(error?.message ?? error).split("\n")[0]);
    return null;
  }
  const version = browser.version();
  mark(`${name}: 브라우저를 띄웠다`, true, version);
  const rounds = CELLS.flatMap((cell) => Array.from({ length: REPEAT }, () => cell));
  let done;
  try {
    done = await pool(
      rounds.map((cell) => async () => {
        try {
          return { cell, ...(await within(ROUND_TIMEOUT_MS, "회차가", runCell(browser, env, cell))) };
        } catch (error) {
          return { cell, problems: [`예외: ${String(error?.message ?? error).split("\n")[0]}`] };
        }
      }),
      AT_ONCE,
    );
  } finally {
    await within(STEP_TIMEOUT_MS, "브라우저 닫기가", browser.close()).catch(() => undefined);
  }

  const facts = {};
  const seen = {};
  const unmeasured = [];
  const varying = [];
  for (const { cell, fact, problems } of done) {
    if (fact === undefined) {
      unmeasured.push({ cell: cell.key, problems });
      console.log(`측정 아님  ${name} ${cell.key}: ${problems.join("; ")}`);
      continue;
    }
    const counts = (seen[cell.key] ??= {});
    const text = outcome(fact);
    counts[text] = (counts[text] ?? 0) + 1;
    if (varies(name, cell)) varying.push({ key: cell.key, original: fact.original });
    else facts[cell.key] = fact;
  }
  mark(`${name}: 표지가 빠진 회차가 없다`, unmeasured.length === 0, `회차 ${rounds.length}, 측정 아님 ${unmeasured.length}`);
  const mixed = Object.keys(facts).filter((key) => Object.keys(seen[key]).length > 1);
  if (REPEAT > 1) mark(`${name}: 되풀이한 회차의 결과가 같다`, mixed.length === 0, mixed.join(", "));
  if (varying.length > 0) {
    const lost = [...new Set(varying.filter((one) => !one.original).map((one) => one.key))];
    mark(
      `${name}: 갈리는 칸에서도 처음 위젯의 대화가 그대로다`,
      lost.length === 0,
      lost.length === 0 ? `회차 ${varying.length}` : lost.join(", "),
    );
  }
  for (const key of Object.keys(seen).filter((one) => mixed.includes(one) || facts[one] === undefined)) {
    for (const [text, count] of Object.entries(seen[key])) console.log(`횟수  ${name} ${key}: ${count}번 ${text}`);
  }
  if (WHOLE) {
    const positive = facts["keep/inPage/sameOrigin"];
    mark(
      `${name}: 양성 대조. 지금처럼 연 로그인 창에 대화의 사본이 있다`,
      positive?.conversation === true && positive.other === true,
    );
    const negatives = ["cut/inPage/sameOrigin", "link/inPage/sameOrigin"].map((key) => facts[key]);
    mark(
      `${name}: 음성 대조. 연결을 끊고 연 창에는 두 열쇠가 모두 없다`,
      negatives.every((fact) => fact?.conversation === false && fact.other === false),
    );
  }
  return { version, facts, seen, unmeasured, rounds: rounds.length };
}

const PLACES = { loginWindow: "로그인 창", newWindow: "로그인 창이 연 새 창", originalWindow: "처음 위젯의 창" };
const outcome = (fact) =>
  `${PLACES[fact.readIn]}: 대화 ${fact.conversation ? "있음" : "없음"}, 다른 열쇠 ${fact.other ? "있음" : "없음"}` +
  `, 처음 위젯의 대화 ${fact.original ? "그대로" : "없음"}`;

// ---------------------------------------------------------------------------------------------------------------------

const started = Date.now();
const versions = {
  playwright: load("@playwright/test/package.json").version,
  node: process.version,
  platform: process.platform,
};
const cert = makeCert(OUT, HOST_NAMES);
if ("problem" in cert) {
  console.error(`인증서를 짓지 못했다(openssl): ${cert.problem}`);
  process.exit(1);
}
const site = createSite(cert);
const port = await listen(site.server);
const proxy = createProxy(() => port, HOST_NAMES);
const proxyPort = await listen(proxy.server);
const playwright = load("@playwright/test");

const facts = {};
const seen = {};
const unmeasured = {};
let failure = null;
try {
  for (const name of CHOSEN) {
    const done = await runFlavor(name, { port, proxyPort, log: site.log }, playwright);
    if (done === null) continue;
    versions[name] = done.version;
    facts[name] = done.facts;
    seen[name] = done.seen;
    unmeasured[name] = done.unmeasured;
  }
} catch (error) {
  failure = error;
  console.error(error);
} finally {
  for (const socket of proxy.sockets) socket.destroy();
  await new Promise((resolve) => proxy.server.close(resolve));
  site.server.closeAllConnections();
  await new Promise((resolve) => site.server.close(resolve));
}
console.log(`판: ${JSON.stringify(versions)}, 걸린 시간 ${Math.round((Date.now() - started) / 1000)}초`);
if (proxy.refusedHosts.size > 0) console.log(`프록시가 잇지 않은 이름: ${[...proxy.refusedHosts].join(", ")}`);
for (const [name, measured] of Object.entries(facts)) {
  for (const cell of CELLS) {
    if (varies(name, cell)) continue;
    const fact = measured[cell.key];
    console.log(`요약  ${name} ${cell.key}: ${fact === undefined ? "빠진 칸" : outcome(fact)}`);
  }
}

writeFileSync(
  join(OUT, "results.json"),
  JSON.stringify({ versions, markers, facts, seen, unmeasured, refusedHosts: [...proxy.refusedHosts], log: site.log }, null, 2),
);
console.log(`원본 기록: ${join(OUT, "results.json")}`);

let expectedOk = true;
if (failure === null && WHOLE) {
  const previous = existsSync(EXPECTED) ? JSON.parse(readFileSync(EXPECTED, "utf-8")) : { versions: {}, facts: {} };
  if (args.update) {
    const { written, skipped } = writeExpected(EXPECTED, previous, versions, facts, markers);
    console.log(`expected.json 에 쓴 빌드: ${written.join(", ") || "없음"}`);
    if (skipped.length > 0) console.log(`표지가 빠져 쓰지 않은 빌드: ${skipped.join(", ")}`);
  } else if (existsSync(EXPECTED)) {
    const drift = CHOSEN.flatMap((name) => differences(previous.facts[name], facts[name], `facts.${name}`));
    expectedOk = drift.length === 0;
    console.log(
      expectedOk
        ? "expected.json 과 모두 같다"
        : `expected.json 과 다른 자리 ${drift.length}(왼쪽이 expected):\n  ${drift.join("\n  ")}`,
    );
  } else {
    expectedOk = false;
    console.log("expected.json 이 없다. --update 로 이 회차의 결과를 적는다");
  }
}

const unmarked = markers.filter((marker) => !marker.ok);
if (unmarked.length > 0) console.log(`표지 없는 것 ${unmarked.length}: 이 실행은 측정으로 세지 않는다`);
process.exit(failure === null && unmarked.length === 0 && expectedOk ? 0 : 1);
