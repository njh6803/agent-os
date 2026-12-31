// 로그인의 앞부분(portal-login 명세 "로그인 흐름"): 들르는 페이지와 "시작". 로그인 서버를 부르는 자리만 가짜 `fetch` 로 바꿔 끼워
// 진짜 `openid-client` 를 지난다. 갈래마다 로그인 서버를 불렀는지와 낸 쿠키를 본다.

import { createHash, createPrivateKey } from "node:crypto";
import { afterAll, afterEach, expect, test, vi } from "vitest";
import {
  type AgentOsStub,
  COOKIE_AT,
  COOKIE_RT,
  OPERATOR_NAME,
  startAgentOsStub,
} from "../testing/agent-os-stub.ts";
import { fileSite, judgeBasis, rsaKey, testAssets } from "../testing/fixtures.ts";
import {
  connectionRefused,
  discoveryDocument,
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
import { loginCookies, operatorMarkOf, serverMarkOf } from "./login-cookies.ts";
import { createOidc } from "./oidc.ts";
import { secretSeal } from "./secret-seal.ts";
import { judgeSite } from "./site-check.ts";
import { createSiteGate } from "./site-gate.ts";
import { createWidgetAdmin } from "./widget-admin.ts";

const ORIGIN = "http://portal.localhost:8080";
const NOW_MS = 1_800_000_000_000;
const NOW_SECONDS = NOW_MS / 1000;
const ISSUER = "https://login.corp.example/";
const SECRET = "corp-client-secret-value";
const CALLBACK = `${ORIGIN}/portal/login/corp/callback`;
const TIMEOUT_MS = 30_000;
const SHORT_TIMEOUT_MS = 300;

const stub: AgentOsStub = await startAgentOsStub();
const widgetAdminStub: WidgetAdminStub = await startWidgetAdminStub();
const loginServer = loginServerFetch();

afterAll(async () => {
  await stub.close();
  await widgetAdminStub.close();
});

const privateKey = () => createPrivateKey(rsaKey().pkcs8);

/** 저장해 둔 글을 제품의 암호화로 지은 로그인 서버 항목. */
function entry(
  name: string,
  overrides: Partial<StubLoginServer> = {},
  secret = SECRET,
): StubLoginServer {
  const issuer = overrides.issuer ?? ISSUER;
  const clientId = overrides.client_id ?? `${name}-client`;
  return stubLoginServer({
    name,
    scopes: ["openid", "profile"],
    ...overrides,
    issuer,
    client_id: clientId,
    client_secret_sealed: secretSeal(privateKey()).seal(secret, { issuer, clientId }),
  });
}

const CORP = entry("corp");
// 로그인의 앞부분은 사이트를 보지 않고 항목만 본다. 사이트를 두면 그 판정의 로그가 아래 로그 단언에 섞인다.
const SITES: Parameters<WidgetAdminStub["setSites"]>[0] = [];

afterEach(() => {
  stub.requests.splice(0);
  stub.me = { status: 200, name: OPERATOR_NAME };
  widgetAdminStub.requests.splice(0);
  widgetAdminStub.setSites(SITES, [CORP]);
  loginServer.reset();
  vi.restoreAllMocks();
});

widgetAdminStub.setSites(SITES, [CORP]);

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

const LOGIN: readonly Cookie[] = [
  { name: COOKIE_AT, value: "at-value" },
  { name: COOKIE_RT, value: "rt-value" },
];

const FROM_ORIGIN = { origin: ORIGIN, "sec-fetch-site": "same-origin" };

interface Extras {
  readonly headers?: Record<string, string>;
  /** 운영자의 로그인 쿠키를 싣지 않는 요청이면 `signed-out`. */
  readonly login?: "signed-out";
}

function call(
  method: string,
  path: string,
  extras: Extras = {},
  ctx = context(),
): Promise<PortalResponse> {
  const request: PortalRequest = {
    method,
    path,
    query: "",
    headers: extras.headers ?? {},
    cookies: extras.login === "signed-out" ? [] : LOGIN,
  };
  return handle(request, ctx);
}

/** 같은 출처에서 부르는 "시작". */
function start(name = "corp", extras: Extras = {}, ctx = context()): Promise<PortalResponse> {
  return call("POST", `/portal/login/${name}/start`, { headers: FROM_ORIGIN, ...extras }, ctx);
}

function cookieLinesOf(response: PortalResponse): string[] {
  const header = response.headers["Set-Cookie"];
  return [...(header === undefined ? [] : [header]), ...(response.setCookies ?? [])];
}

function json(response: PortalResponse): unknown {
  const parsed: unknown = JSON.parse(response.body);
  return parsed;
}

/** 200 답의 인가 주소. */
function locationOf(response: PortalResponse): URL {
  const body = json(response);
  if (
    typeof body !== "object" ||
    body === null ||
    !("location" in body) ||
    typeof body.location !== "string"
  ) {
    throw new Error(`인가 주소가 없는 답이다: ${String(response.status)} ${response.body}`);
  }
  return new URL(body.location);
}

/** 낸 쿠키 한 줄을 브라우저가 돌려보내는 모양으로 읽어 로그인 도중 값을 낸다. */
function transactionOf(response: PortalResponse, name = "corp") {
  const [line = ""] = cookieLinesOf(response);
  const [pair = ""] = line.split("; ");
  return loginCookies(privateKey(), ORIGIN).readTransaction(
    parseCookieHeader(pair),
    name,
    NOW_SECONDS,
  );
}

const outcome = (response: PortalResponse) => ({
  status: response.status,
  cache: response.headers["Cache-Control"],
  cookies: cookieLinesOf(response),
});

// 들르는 페이지

test.each([
  ["위젯이 연 창", { "sec-fetch-site": "same-origin" }],
  ["주소창에 적은 이동", { "sec-fetch-site": "none" }],
  ["머리 없는 브라우저", {}],
])(
  "%s 에는 들르는 페이지를 200 으로 내고 아무 곳도 부르지 않는다",
  async (_case, headers: Record<string, string>) => {
    const response = await call("GET", "/portal/login/corp", { headers, login: "signed-out" });

    expect(outcome(response)).toEqual({ status: 200, cache: "no-store", cookies: [] });
    expect(response.headers["Content-Type"]).toBe("text/html; charset=utf-8");
    expect(response.headers["Content-Security-Policy"]).toContain("script-src 'self'");
    expect(response.body).toContain("로그인 서버로 가는 중이다");
    expect(response.body).toContain('<script defer src="/portal/login-start.js"></script>');
    expect([stub.requests, widgetAdminStub.requests, loginServer.requests]).toEqual([[], [], []]);
  },
);

/** 들르는 페이지의 갈래 하나(`data-start`)의 HTML. */
function startBlockOf(body: string, status: string): string {
  const [, rest = ""] = body.split(`<div data-start="${status}"`);
  const [block = ""] = rest.split("<div data-start=");
  return block;
}

const RETRY = "data-start-retry";

test.each([
  ["going", "로그인 서버로 가는 중이다", "", false],
  [
    "signed-out",
    "운영자로 들어와야 한다",
    "이 창을 닫고 위젯 테스트 페이지에서 운영자 계정으로 들어온 뒤 다시 누른다.",
    false,
  ],
  ["unverified", "운영자 로그인을 확인하지 못했다", "Agent OS 서버가 답하지 않는다.", true],
  [
    "settings-unavailable",
    "로그인 서버의 값을 받아 오지 못했다",
    "위젯 관리 서버가 답하지 않는다.",
    true,
  ],
  [
    "login-server-not-found",
    "이 주소의 로그인 서버가 없다",
    "이름이 바뀌었거나 지워졌다. 위젯 관리 화면에서 이 사이트의 로그인 주소를 확인한다.",
    false,
  ],
  [
    "client-secret-unreadable",
    "이 로그인 서버의 비밀 값을 다시 넣어야 한다",
    '위젯 관리 화면의 "로그인 서버"에서 비밀 값을 넣고 저장한 뒤 다시 로그인한다.',
    false,
  ],
  ["login-server-unreachable", "로그인 서버가 응답하지 않는다", "잠시 뒤 다시 시도한다.", true],
  [
    "login-server-mismatch",
    "로그인 서버의 답이 등록한 값과 맞지 않는다",
    '위젯 관리 화면의 "로그인 서버"에서 로그인 서버 주소를 끝의 "/"까지 확인한다.',
    false,
  ],
  ["failed", "로그인을 시작하지 못했다", "이 창을 닫고 위젯의 로그인 단추를 다시 누른다.", false],
])(
  "들르는 페이지는 %s 갈래의 글을 들고, 다시 시도 단추는 있어야 하는 갈래에만 있다",
  async (status, title, text, retry) => {
    const { body } = await call("GET", "/portal/login/corp");

    const block = startBlockOf(body, status);

    expect(block).toContain(title);
    expect(block).toContain(text);
    expect(block.includes(RETRY)).toBe(retry);
    expect(block.startsWith(" hidden>")).toBe(status !== "going");
  },
);

test("시작을 부르는 스크립트를 같은 출처의 정적 파일로 낸다", async () => {
  const response = await call("GET", "/portal/login-start.js");

  expect(response.status).toBe(200);
  expect(response.headers["Content-Type"]).toBe("text/javascript; charset=utf-8");
});

test.each(["cross-site", "same-site"])(
  "%s 의 페이지가 연 이동은 스크립트 없는 403 페이지다",
  async (site) => {
    const response = await call("GET", "/portal/login/corp", {
      headers: { "sec-fetch-site": site },
    });

    expect(outcome(response)).toEqual({ status: 403, cache: "no-store", cookies: [] });
    expect(response.body).toContain("이 주소는 위젯 테스트 페이지의 위젯에서 연다.");
    expect(response.body).not.toContain("<script");
  },
);

test("들르는 페이지는 GET 만, 시작은 POST 만 받는다", async () => {
  const page = await call("POST", "/portal/login/corp", { headers: FROM_ORIGIN });
  const begin = await call("GET", "/portal/login/corp/start", { headers: FROM_ORIGIN });

  expect([page.status, page.headers["Allow"], begin.status, begin.headers["Allow"]]).toEqual([
    405,
    "GET",
    405,
    "POST",
  ]);
  expect([stub.requests, loginServer.requests]).toEqual([[], []]);
});

test.each(["Corp", "a", "a;b", "a_b", "corp/extra"])(
  "이름의 꼴이 아닌 %j 는 페이지도 시작도 404 이고 쿠키가 없다",
  async (name) => {
    const page = await call("GET", `/portal/login/${name}`);
    const begin = await start(name);

    expect([page.status, begin.status]).toEqual([404, 404]);
    expect([...cookieLinesOf(page), ...cookieLinesOf(begin)]).toEqual([]);
    expect(loginServer.requests).toEqual([]);
  },
);

// 시작: 갈 수 없는 갈래

test("출처가 어긋난 시작은 운영자 로그인을 묻기 전에 403 이다", async () => {
  const response = await start("corp", { headers: { "sec-fetch-site": "cross-site" } });

  expect(outcome(response)).toEqual({ status: 403, cache: "no-store", cookies: [] });
  expect([stub.requests, widgetAdminStub.requests, loginServer.requests]).toEqual([[], [], []]);
});

test("운영자로 들어오지 않은 브라우저는 401 signed-out 이고 로그인 서버를 부르지 않는다", async () => {
  const response = await start("corp", { login: "signed-out" });

  expect(outcome(response)).toEqual({ status: 401, cache: "no-store", cookies: [] });
  expect(json(response)).toEqual({ status: "signed-out" });
  expect([widgetAdminStub.requests, loginServer.requests]).toEqual([[], []]);
});

test("운영자 로그인을 확인하지 못하면 503 unverified 다", async () => {
  stub.me = { status: 500 };

  const response = await start();

  expect(outcome(response)).toEqual({ status: 503, cache: "no-store", cookies: [] });
  expect(json(response)).toEqual({ status: "unverified" });
  expect(loginServer.requests).toEqual([]);
});

test("항목을 받아 오지 못하면 502 settings-unavailable 이다", async () => {
  widgetAdminStub.settings = { status: 500 };
  vi.spyOn(console, "error").mockImplementation(() => undefined);

  const response = await start();

  expect(outcome(response)).toEqual({ status: 502, cache: "no-store", cookies: [] });
  expect(json(response)).toEqual({ status: "settings-unavailable" });
  expect(loginServer.requests).toEqual([]);
});

test("그 이름의 항목이 없으면 404 login-server-not-found 다", async () => {
  const response = await start("gone");

  expect(outcome(response)).toEqual({ status: 404, cache: "no-store", cookies: [] });
  expect(json(response)).toEqual({ status: "login-server-not-found" });
  expect(loginServer.requests).toEqual([]);
});

test("비밀 값을 풀지 못하면 409 client-secret-unreadable 이고 항목의 이름만 적은 한 줄을 남긴다", async () => {
  widgetAdminStub.setSites(SITES, [{ ...CORP, client_secret_sealed: "v1.broken" }]);
  const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);

  const response = await start();

  expect(outcome(response)).toEqual({ status: 409, cache: "no-store", cookies: [] });
  expect(json(response)).toEqual({ status: "client-secret-unreadable" });
  expect(loginServer.requests).toEqual([]);
  expect(logged.mock.calls).toEqual([["로그인 서버 corp: 비밀 값을 풀지 못했다"]]);
});

const UNREACHABLE = [
  ["연결하지 못한다", connectionRefused],
  ["제한 시간 안에 답이 없다", neverAnswers],
  ["5xx 를 답한다", () => new Response("down", { status: 503 })],
] as const;

test.each(UNREACHABLE)(
  "로그인 서버가 %s 면 502 login-server-unreachable 이고 기억하지 않는다",
  async (_case, answer) => {
    loginServer.answer = answer;
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const ctx = context(SHORT_TIMEOUT_MS);

    const first = await start("corp", {}, ctx);
    const second = await start("corp", {}, ctx);

    expect(outcome(first)).toEqual({ status: 502, cache: "no-store", cookies: [] });
    expect(json(first)).toEqual({ status: "login-server-unreachable" });
    expect(second.status).toBe(502);
    expect(loginServer.requests).toHaveLength(2);
    expect(logged.mock.calls[0]).toEqual(["로그인 서버 corp: 설정 문서를 받지 못했다"]);
  },
);

const MISMATCH = [
  ["4xx 를 답한다", () => new Response("no", { status: 404 })],
  [
    "다른 주소로 넘기라고 답한다",
    () => new Response(null, { status: 302, headers: { Location: "https://evil.example/" } }),
  ],
  [
    "JSON 이 아닌 답을 낸다",
    () => new Response("<html></html>", { headers: { "Content-Type": "text/html" } }),
  ],
  ["끝의 / 만 다른 발급자를 알린다", () => discoveryDocument("https://login.corp.example")],
  ["다른 발급자를 알린다", () => discoveryDocument("https://other.example/")],
  [
    "인가 끝점을 알리지 않는다",
    () => discoveryDocument(ISSUER, { authorization_endpoint: undefined }),
  ],
] as const;

test.each(MISMATCH)(
  "로그인 서버가 %s 면 502 login-server-mismatch 이고 따라가거나 기억하지 않는다",
  async (_case, answer) => {
    loginServer.answer = answer;
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const ctx = context();

    const first = await start("corp", {}, ctx);
    await start("corp", {}, ctx);

    expect(outcome(first)).toEqual({ status: 502, cache: "no-store", cookies: [] });
    expect(json(first)).toEqual({ status: "login-server-mismatch" });
    expect(loginServer.requests).toEqual([
      "https://login.corp.example/.well-known/openid-configuration",
      "https://login.corp.example/.well-known/openid-configuration",
    ]);
    expect(logged.mock.calls[0]).toEqual(["로그인 서버 corp: 받은 설정 문서가 맞지 않는다"]);
    expect(loginServer.redirects).toEqual(["manual", "manual"]);
  },
);

// 시작: 갈 수 있는 갈래

test("갈 수 있으면 200 과 인가 주소를 답하고 로그인 도중 쿠키를 낸다", async () => {
  const response = await start();

  expect(response.status).toBe(200);
  expect(response.headers["Cache-Control"]).toBe("no-store");
  expect(cookieLinesOf(response)).toHaveLength(1);
  expect(loginServer.requests).toEqual([
    "https://login.corp.example/.well-known/openid-configuration",
  ]);
  const location = locationOf(response);
  const transaction = transactionOf(response);
  expect(`${location.origin}${location.pathname}`).toBe("https://login.corp.example/authorize");
  expect(Object.fromEntries(location.searchParams)).toEqual({
    client_id: "corp-client",
    response_type: "code",
    redirect_uri: CALLBACK,
    scope: "openid profile",
    code_challenge: createHash("sha256")
      .update(transaction?.codeVerifier ?? "")
      .digest("base64url"),
    code_challenge_method: "S256",
    state: transaction?.state,
    nonce: transaction?.nonce,
  });
  expect(transaction).toEqual({
    state: transaction?.state,
    nonce: transaction?.nonce,
    codeVerifier: transaction?.codeVerifier,
    serverMark: serverMarkOf({
      name: "corp",
      issuer: ISSUER,
      clientId: "corp-client",
      subjectClaim: "sub",
    }),
    operatorMark: operatorMarkOf(OPERATOR_NAME),
  });
});

test("state, nonce, PKCE 검증 값은 로그인마다 새로 만든다", async () => {
  const ctx = context();

  const first = transactionOf(await start("corp", {}, ctx));
  const second = transactionOf(await start("corp", {}, ctx));

  expect(second?.state).not.toBe(first?.state);
  expect(second?.nonce).not.toBe(first?.nonce);
  expect(second?.codeVerifier).not.toBe(first?.codeVerifier);
});

test("설정 문서는 발급자마다 한 번 받고 발급자가 같은 항목들이 함께 쓴다", async () => {
  widgetAdminStub.setSites(SITES, [CORP, entry("twin")]);
  const ctx = context();

  const corp = await start("corp", {}, ctx);
  const twin = await start("twin", {}, ctx);
  await start("corp", {}, ctx);

  expect(loginServer.requests).toEqual([
    "https://login.corp.example/.well-known/openid-configuration",
  ]);
  expect(locationOf(corp).searchParams.get("client_id")).toBe("corp-client");
  expect(locationOf(twin).searchParams.get("client_id")).toBe("twin-client");
});

test("항목의 발급자를 고치면 새 문서를 받고 앞 발급자의 끝점을 부르지 않는다", async () => {
  const ctx = context();
  await start("corp", {}, ctx);
  widgetAdminStub.setSites(SITES, [entry("corp", { issuer: "https://new.example/" })]);

  const response = await start("corp", {}, ctx);

  expect(locationOf(response).origin).toBe("https://new.example");
  expect(loginServer.requests).toEqual([
    "https://login.corp.example/.well-known/openid-configuration",
    "https://new.example/.well-known/openid-configuration",
  ]);
});

test("클라이언트 식별자와 범위는 문서를 기억한 뒤에도 요청마다 항목에서 읽는다", async () => {
  const ctx = context();
  await start("corp", {}, ctx);
  widgetAdminStub.setSites(SITES, [entry("corp", { client_id: "renewed", scopes: ["openid"] })]);

  const location = locationOf(await start("corp", {}, ctx));

  expect([location.searchParams.get("client_id"), location.searchParams.get("scope")]).toEqual([
    "renewed",
    "openid",
  ]);
  expect(loginServer.requests).toHaveLength(1);
});

test("성공한 시작과 로그를 남기는 갈래의 로그에 비밀 값, 쿠키의 값, state, nonce, 검증 값, 운영자 이름이 없다", async () => {
  const logged = [
    vi.spyOn(console, "error").mockImplementation(() => undefined),
    vi.spyOn(console, "warn").mockImplementation(() => undefined),
    vi.spyOn(console, "log").mockImplementation(() => undefined),
  ];
  const ctx = context();
  const ok = await start("corp", {}, ctx);
  loginServer.answer = () => discoveryDocument("https://other.example/");
  widgetAdminStub.setSites(SITES, [entry("corp", { issuer: "https://new.example/" })]);
  await start("corp", {}, ctx);
  widgetAdminStub.setSites(SITES, [{ ...CORP, client_secret_sealed: "v1.broken" }]);
  await start("corp", {}, ctx);
  loginServer.answer = connectionRefused;
  widgetAdminStub.setSites(SITES, [entry("corp", { issuer: "https://down.example/" })]);
  await start("corp", {}, ctx);
  widgetAdminStub.settings = { status: 500 };
  await start("corp", {}, context());

  const transaction = transactionOf(ok);
  const text = JSON.stringify(logged.flatMap((spy) => spy.mock.calls));
  for (const secret of [
    SECRET,
    OPERATOR_NAME,
    "at-value",
    "rt-value",
    transaction?.state,
    transaction?.nonce,
    transaction?.codeVerifier,
    "v1.broken",
  ]) {
    expect(secret).toBeTruthy();
    expect(text).not.toContain(secret);
  }
});
