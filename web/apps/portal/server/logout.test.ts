// 로그인 서버에서도 함께 로그아웃하는 항목의 새 창 로그아웃(portal-login 명세 "로그아웃"의 표, 티켓 08). 로그인 서버를 부르는
// 자리만 가짜 `fetch` 로 바꿔 끼워 진짜 `openid-client` 를 지난다. 표의 갈래마다 로그인 서버로 보냈는지와 지운 쿠키를 본다.
// 로그인 서버를 부르지 않는 갈래(1~4줄)의 페이지 글은 `handler.test.ts` 가 본다.

import { createPrivateKey } from "node:crypto";
import { afterAll, afterEach, expect, test, vi } from "vitest";
import {
  type AgentOsStub,
  COOKIE_AT,
  OPERATOR_NAME,
  startAgentOsStub,
} from "../testing/agent-os-stub.ts";
import { fileSite, judgeBasis, rsaKey, testAssets } from "../testing/fixtures.ts";
import {
  connectionRefused,
  discoveryDocument,
  type LoginServerAnswer,
  loginServerFetch,
  neverAnswers,
} from "../testing/login-server-fetch.ts";
import {
  startWidgetAdminStub,
  type StubLoginServer,
  stubLoginServer,
  type WidgetAdminStub,
} from "../testing/widget-admin-stub.ts";
import { createAgentOs } from "./agent-os.ts";
import type { PortalContext } from "./context.ts";
import { type Cookie, parseCookieHeader } from "./cookies.ts";
import { handle, type PortalRequest, type PortalResponse } from "./handler.ts";
import { loginCookies, operatorMarkOf } from "./login-cookies.ts";
import { createOidc } from "./oidc.ts";
import { secretSeal } from "./secret-seal.ts";
import { judgeSite } from "./site-check.ts";
import { createSiteGate } from "./site-gate.ts";
import { createWidgetAdmin } from "./widget-admin.ts";

const ORIGIN = "http://portal.localhost:8080";
const NOW_MS = 1_800_000_000_000;
const NOW_SECONDS = NOW_MS / 1000;
const ISSUER = "https://login.corp.example/";
const LOGOUT = "/portal/logout/corp";
const DONE = `${ORIGIN}/portal/logout/corp/done`;
const END_SESSION = "https://login.corp.example/logout";
const DISCOVERY = `${ISSUER}.well-known/openid-configuration`;
const TIMEOUT_MS = 30_000;
const SHORT_TIMEOUT_MS = 300;
const CLOSE_TAG = '<script defer src="/portal/close-window.js"></script>';
const BACK = "이 창을 닫고 위젯 테스트 페이지로 돌아간다.";
const ONLY_HERE = "위젯 테스트 페이지에서만 로그아웃했다";
const ADDRESS_UNKNOWN = {
  title: ONLY_HERE,
  text: `로그인 서버에서 로그아웃 주소를 받지 못했다. ${BACK}`,
};
const ADDRESS_NOT_ANNOUNCED = {
  title: ONLY_HERE,
  text: `이 로그인 서버가 로그아웃 주소를 알리지 않는다. ${BACK}`,
};
const NO_HEADERS: Readonly<Record<string, string>> = {};
const CROSS_SITE: Readonly<Record<string, string>> = { "sec-fetch-site": "cross-site" };
const FROM_ORIGIN = { origin: ORIGIN, "sec-fetch-site": "same-origin" };

const stub: AgentOsStub = await startAgentOsStub();
const widgetAdminStub: WidgetAdminStub = await startWidgetAdminStub();
const loginServer = loginServerFetch();

afterAll(async () => {
  await stub.close();
  await widgetAdminStub.close();
});

const privateKey = () => createPrivateKey(rsaKey().pkcs8);

/** 로그인 서버에서도 함께 로그아웃하는 항목. */
function entry(overrides: Partial<StubLoginServer> = {}): StubLoginServer {
  return stubLoginServer({
    name: "corp",
    issuer: ISSUER,
    client_id: "corp-client",
    client_secret_sealed: secretSeal(privateKey()).seal("corp-client-secret-value", {
      issuer: ISSUER,
      clientId: "corp-client",
    }),
    logout: "login_server",
    ...overrides,
  });
}

/** 설정 문서가 로그아웃 주소를 알리는 로그인 서버. */
function announcing(endSession: unknown = END_SESSION): LoginServerAnswer {
  return () => discoveryDocument(ISSUER, { end_session_endpoint: endSession });
}

afterEach(() => {
  widgetAdminStub.requests.splice(0);
  widgetAdminStub.setSites([], [entry()]);
  loginServer.reset();
  loginServer.answer = announcing();
  vi.restoreAllMocks();
});

widgetAdminStub.setSites([], [entry()]);
loginServer.answer = announcing();

function context(timeoutMs = TIMEOUT_MS): PortalContext {
  const basis = judgeBasis([fileSite()]);
  return {
    publicOrigin: ORIGIN,
    kid: "portal-1",
    privateKey: privateKey(),
    sites: createSiteGate(
      createWidgetAdmin(widgetAdminStub.url, TIMEOUT_MS),
      basis,
      secretSeal(privateKey()),
    ),
    judge: (site) => judgeSite(site, basis),
    secretSeal: secretSeal(privateKey()),
    loginCookies: loginCookies(privateKey(), ORIGIN),
    assets: testAssets(),
    agentOs: createAgentOs(stub.url, TIMEOUT_MS),
    oidc: createOidc({ fetch: loginServer.fetch, timeoutMs }),
    now: () => NOW_MS,
    newAnonymousId: () => "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
  };
}

/** 그 항목으로 로그인한 브라우저의 로그인 상태 쿠키. 제품의 쿠키 모듈이 지은 줄에서 뽑는다. */
function loggedIn(): Cookie {
  const line = loginCookies(privateKey(), ORIGIN).stateCookie({
    server: { name: "corp", issuer: ISSUER, clientId: "corp-client", subjectClaim: "sub" },
    operatorMark: operatorMarkOf(OPERATOR_NAME),
    subject: "E-0001",
    name: "김하나",
    endsAtSeconds: NOW_SECONDS + 3600,
    nowSeconds: NOW_SECONDS,
  });
  const [cookie] = parseCookieHeader(line.split(";")[0] ?? "");
  if (cookie === undefined) {
    throw new Error("로그인 상태 쿠키를 만들지 못했다");
  }
  return cookie;
}

interface Extras {
  readonly headers?: Readonly<Record<string, string>>;
  /** 주지 않으면 로그인 상태 쿠키 하나를 싣는다. */
  readonly cookies?: readonly Cookie[];
}

function call(
  method: string,
  path: string,
  ctx: PortalContext,
  extras: Extras = {},
): Promise<PortalResponse> {
  const request: PortalRequest = {
    method,
    path,
    query: "",
    headers: extras.headers ?? {},
    cookies: extras.cookies ?? [loggedIn()],
  };
  return handle(request, ctx);
}

const logOut = (ctx = context(), extras: Extras = {}): Promise<PortalResponse> =>
  call("GET", LOGOUT, ctx, extras);

/** 운영자의 로그인 쿠키로 "시작"을 불러, 설정 문서를 기억하게 한다. */
async function startLogin(ctx: PortalContext): Promise<void> {
  const started = await call("POST", "/portal/login/corp/start", ctx, {
    headers: FROM_ORIGIN,
    cookies: [{ name: COOKIE_AT, value: "at-value" }],
  });
  expect(started.status).toBe(200);
}

const cleared = (): string => loginCookies(privateKey(), ORIGIN).clearedStateCookie("corp");

function alertOf(response: PortalResponse): unknown {
  return {
    title: /<p class="pp-alert-title">([^<]*)<\/p>/u.exec(response.body)?.[1],
    text: /<p class="pp-alert-body">([^<]*)<\/p>/u.exec(response.body)?.[1],
  };
}

/** 로그아웃 주소의 `?` 앞과 질의의 쌍들. */
function addressOf(response: PortalResponse): unknown {
  const location = response.headers["Location"];
  if (location === undefined) {
    return undefined;
  }
  const url = new URL(location);
  return { to: `${url.origin}${url.pathname}`, query: [...url.searchParams] };
}

const AT_LOGIN_SERVER = {
  to: END_SESSION,
  query: [
    ["post_logout_redirect_uri", DONE],
    ["client_id", "corp-client"],
  ],
};

/** 처리하며 남긴 `console.error` 의 줄. */
function errorLines(): () => string[] {
  const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
  return () => spy.mock.calls.map((args) => args.join(" "));
}

test("함께 로그아웃하는 항목의 로그아웃은 로그인 상태 쿠키를 지우고 로그인 서버의 로그아웃 주소로 보낸다", async () => {
  const logged = errorLines();

  const response = await logOut();

  expect(response.status).toBe(302);
  // ID 토큰(`id_token_hint`)은 싣지 않는다. 싣는 것은 클라이언트 식별자와 돌아올 주소 둘뿐이다.
  expect(addressOf(response)).toEqual(AT_LOGIN_SERVER);
  expect(response.body).toBe("");
  expect(response.headers["Cache-Control"]).toBe("no-store");
  expect(response.headers["X-Content-Type-Options"]).toBe("nosniff");
  expect(response.setCookies).toEqual([cleared()]);
  expect(loginServer.requests).toEqual([DISCOVERY]);
  expect(logged()).toEqual([]);
});

test("설정 문서를 기억한 뒤에는 로그인 서버가 내려가 있어도 다시 묻지 않고 그 로그아웃 주소로 보낸다", async () => {
  const ctx = context();
  await startLogin(ctx);
  loginServer.answer = connectionRefused;
  loginServer.requests.splice(0);

  const response = await logOut(ctx);

  expect(addressOf(response)).toEqual(AT_LOGIN_SERVER);
  expect(loginServer.requests).toEqual([]);
});

test("로그아웃에서 받은 설정 문서도 기억한다", async () => {
  const ctx = context();
  await logOut(ctx);
  loginServer.answer = connectionRefused;

  expect(addressOf(await logOut(ctx))).toEqual(AT_LOGIN_SERVER);
  expect(loginServer.requests).toEqual([DISCOVERY]);
});

test.each([
  {
    title: "연결하지 못하면",
    answer: connectionRefused,
    line: "로그인 서버 corp: 설정 문서를 받지 못했다",
  },
  {
    title: "답이 없으면",
    answer: neverAnswers,
    line: "로그인 서버 corp: 설정 문서를 받지 못했다",
  },
  {
    title: "5xx 를 답하면",
    answer: () => new Response("down", { status: 503 }),
    line: "로그인 서버 corp: 설정 문서를 받지 못했다",
  },
  {
    title: "4xx 를 답하면",
    answer: () => new Response("nope", { status: 404 }),
    line: "로그인 서버 corp: 받은 설정 문서가 맞지 않는다",
  },
  {
    title: "다른 발급자의 문서를 답하면",
    answer: () =>
      discoveryDocument("https://login.corp.example", { end_session_endpoint: END_SESSION }),
    line: "로그인 서버 corp: 받은 설정 문서가 맞지 않는다",
  },
  {
    title: "http 인 로그아웃 주소를 알리면",
    answer: announcing("http://login.corp.example/logout"),
    line: "로그인 서버 corp: 받은 설정 문서가 맞지 않는다",
  },
])(
  "기억한 문서가 없는데 로그인 서버가 $title 로그아웃 주소를 알아내지 못했다를 보이고 한 줄을 남긴다",
  async ({ answer, line }) => {
    loginServer.answer = answer;
    const logged = errorLines();
    const ctx = context(answer === neverAnswers ? SHORT_TIMEOUT_MS : TIMEOUT_MS);

    const response = await logOut(ctx);

    expect(response.status).toBe(200);
    expect(alertOf(response)).toEqual(ADDRESS_UNKNOWN);
    expect(response.body).not.toContain(CLOSE_TAG);
    expect(response.setCookies).toEqual([cleared()]);
    expect(logged()).toEqual([line]);
    // 쓰지 못한 답은 기억하지 않는다. 다음 로그아웃에서 다시 묻는다.
    loginServer.answer = announcing();
    expect(addressOf(await logOut(ctx))).toEqual(AT_LOGIN_SERVER);
  },
);

test("설정 문서가 로그아웃 주소를 알리지 않으면 그 까닭을 보이고 한 줄을 남긴다", async () => {
  loginServer.answer = () => discoveryDocument(ISSUER);
  const logged = errorLines();
  const ctx = context();

  const response = await logOut(ctx);

  expect(response.status).toBe(200);
  expect(alertOf(response)).toEqual(ADDRESS_NOT_ANNOUNCED);
  expect(response.body).not.toContain(CLOSE_TAG);
  expect(response.setCookies).toEqual([cleared()]);
  expect(logged()).toEqual(["로그인 서버 corp: 로그아웃 주소를 알리지 않는다"]);
  // 로그인에는 쓰는 문서라 기억한다. 로그인 서버가 내려가도 다시 묻지 않고 같은 까닭을 보인다.
  loginServer.answer = connectionRefused;
  expect(alertOf(await logOut(ctx))).toEqual(ADDRESS_NOT_ANNOUNCED);
  expect(loginServer.requests).toEqual([DISCOVERY]);
});

test("로그아웃 주소도 인가 주소도 알리지 않는 문서는 로그인에 쓸 수 없어 기억하지 않는다", async () => {
  loginServer.answer = () => discoveryDocument(ISSUER, { authorization_endpoint: undefined });
  errorLines();
  const ctx = context();

  expect(alertOf(await logOut(ctx))).toEqual(ADDRESS_NOT_ANNOUNCED);

  loginServer.answer = announcing();
  await startLogin(ctx);
  expect(loginServer.requests).toEqual([DISCOVERY, DISCOVERY]);
});

test.each([
  { title: "인가 주소 없이", authorization: undefined },
  { title: "http 인 인가 주소와", authorization: "http://login.corp.example/authorize" },
])(
  "$title 로그아웃 주소를 알리는 문서는 그 주소로 보내되 기억하지 않는다",
  async ({ authorization }) => {
    loginServer.answer = () =>
      discoveryDocument(ISSUER, {
        authorization_endpoint: authorization,
        end_session_endpoint: END_SESSION,
      });
    const ctx = context();

    expect(addressOf(await logOut(ctx))).toEqual(AT_LOGIN_SERVER);

    // 로그인 서버가 문서를 고치면 다음 로그인이 다시 받아 성공한다.
    loginServer.answer = announcing();
    await startLogin(ctx);
    expect(loginServer.requests).toEqual([DISCOVERY, DISCOVERY]);
  },
);

test("기억한 문서가 로그아웃 주소를 알리지 않으면 다시 묻지 않고 그 까닭을 보인다", async () => {
  loginServer.answer = () => discoveryDocument(ISSUER);
  const ctx = context();
  await startLogin(ctx);
  loginServer.requests.splice(0);
  errorLines();

  expect(alertOf(await logOut(ctx))).toEqual(ADDRESS_NOT_ANNOUNCED);
  expect(loginServer.requests).toEqual([]);
});

test("로그아웃 주소를 알리지 않는다고 알린 창을 새로고침하면 로그인 서버를 부르지 않고 로그아웃했다도 나오지 않는다", async () => {
  loginServer.answer = () => discoveryDocument(ISSUER);
  errorLines();
  await logOut();
  loginServer.requests.splice(0);

  const again = await logOut(context(), { cookies: [] });

  expect(alertOf(again)).toEqual({ title: "로그아웃할 로그인을 찾지 못했다", text: BACK });
  expect(loginServer.requests).toEqual([]);
});

test.each([
  { title: "로그인 상태 쿠키가 없는", cookies: (): readonly Cookie[] => [], headers: NO_HEADERS },
  {
    title: "서명이 틀린 쿠키를 든",
    cookies: (): readonly Cookie[] => [
      { name: "portal_login_corp", value: `${loggedIn().value}x` },
    ],
    headers: NO_HEADERS,
  },
  {
    title: "다른 사이트의 페이지가 일으킨",
    cookies: (): readonly Cookie[] => [loggedIn()],
    headers: CROSS_SITE,
  },
])("$title 요청은 로그인 서버로 나가는 호출을 일으키지 못한다", async ({ cookies, headers }) => {
  const response = await logOut(context(), { cookies: cookies(), headers });

  expect(response.headers["Location"]).toBeUndefined();
  expect(response.setCookies).toBeUndefined();
  expect(loginServer.requests).toEqual([]);
});

test("창 없이 부르는 로그아웃은 함께 로그아웃하는 항목에서도 로그인 서버를 부르지 않는다", async () => {
  const response = await call("POST", LOGOUT, context(), { headers: FROM_ORIGIN });

  expect(response.status).toBe(204);
  expect(response.headers["Location"]).toBeUndefined();
  expect(response.setCookies).toEqual([cleared()]);
  expect(loginServer.requests).toEqual([]);
});

// 표의 앞 네 줄(받아 오지 못함, 항목 없음, 지문이 다름, `local`)에서 걸리면 로그인 서버를 부르지 않는다.
test.each([
  {
    title: "항목을 받아 오지 못하면",
    arrange: () => {
      widgetAdminStub.settings = { status: 500 };
    },
  },
  {
    title: "그 이름의 항목이 없으면",
    arrange: () => {
      widgetAdminStub.setSites([], []);
    },
  },
  {
    title: "항목의 지문이 쿠키의 것과 다르면",
    arrange: () => {
      widgetAdminStub.setSites([], [entry({ client_id: "other-client" })]);
    },
  },
  {
    title: "로그아웃 방식이 local 이면",
    arrange: () => {
      widgetAdminStub.setSites([], [entry({ logout: "local" })]);
    },
  },
])("$title 로그인 서버를 부르지도 그리로 보내지도 않고 쿠키는 지운다", async ({ arrange }) => {
  errorLines();
  arrange();

  const response = await logOut();

  expect(response.status).toBe(200);
  expect(response.headers["Location"]).toBeUndefined();
  expect(response.setCookies).toEqual([cleared()]);
  expect(loginServer.requests).toEqual([]);
});

test("로그아웃이 남긴 로그에 쿠키의 값과 식별자와 이름과 운영자 계정의 이름이 없다", async () => {
  const logged = errorLines();
  const cookie = loggedIn();
  loginServer.answer = connectionRefused;
  await logOut(context(), { cookies: [cookie] });
  loginServer.answer = () => discoveryDocument(ISSUER);
  await logOut(context(), { cookies: [cookie] });

  const lines = logged();
  expect(lines).toHaveLength(2);
  for (const secret of [cookie.value, "E-0001", "김하나", OPERATOR_NAME]) {
    expect(lines.join("\n"), secret).not.toContain(secret);
  }
});
