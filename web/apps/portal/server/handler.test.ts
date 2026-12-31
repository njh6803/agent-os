// HTTP 요청 처리기. 요청을 값으로 만들어 부른다. 시계와 UUID 만들기는 시험이 고정한다. Agent OS 는 진짜 소켓 위의 대역이라
// 서버가 생성 클라이언트로 부르는 길을 그대로 지난다. 실제 소켓의 서버와 브라우저는 e2e 가 지난다.

import { createHash, createPrivateKey, createPublicKey, verify } from "node:crypto";
import { afterAll, afterEach, expect, test, vi } from "vitest";
import {
  type AgentOsStub,
  CLEARING_LINES,
  COOKIE_AT,
  COOKIE_RT,
  OPERATOR_NAME,
  REFRESH_LINES,
  startAgentOsStub,
} from "../testing/agent-os-stub.ts";
import { fileSite, judgeBasis, rsaKey, testAssets } from "../testing/fixtures.ts";
import { ownStub } from "../testing/own-stub.ts";
import {
  startWidgetAdminStub,
  type StubSite,
  stubLoginServer,
  stubSite,
  type WidgetAdminStub,
} from "../testing/widget-admin-stub.ts";
import {
  connectionRefused,
  discoveryDocument,
  loginServerFetch,
} from "../testing/login-server-fetch.ts";
import { createAgentOs } from "./agent-os.ts";
import { createOidc } from "./oidc.ts";
import type { PortalContext } from "./context.ts";
import type { Cookie } from "./cookies.ts";
import { parseCookieHeader } from "./cookies.ts";
import { handle, type PortalRequest, type PortalResponse } from "./handler.ts";
import { loginCookies, operatorMarkOf, type DenialReason } from "./login-cookies.ts";
import { secretSeal } from "./secret-seal.ts";
import { judgeSite } from "./site-check.ts";
import { createSiteGate } from "./site-gate.ts";
import { MAX_ASKED_SITES } from "./site-openness.ts";
import { createWidgetAdmin } from "./widget-admin.ts";

const ORIGIN = "http://portal.localhost:8080";
const ID = "3f2b8c1e-5d4a-4e7b-9a6c-0d1e2f3a4b5c";
const OTHER_ID = "9c1d7e22-0b3f-4a58-8d2e-6f4a1b9c3d70";
const FRESH_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const NOW_MS = 1_800_000_000_000;
const ORIGIN_REFUSED = "허용하지 않는 출처입니다.";
const SIGNED_OUT = { status: "signed-out" };
const UNVERIFIED = { status: "unverified" };

// 답이 와야 하는 시험의 제한 시간. PC 가 바빠 대역의 답이 늦어도 넘기지 않게 넉넉히 준다.
const TIMEOUT_MS = 30_000;
// 대역이 제한 시간을 일부러 넘기는 시험만 쓴다.
const SHORT_TIMEOUT_MS = 300;
const stub: AgentOsStub = await startAgentOsStub();
const widgetAdminStub: WidgetAdminStub = await startWidgetAdminStub();

afterAll(async () => {
  await stub.close();
  await widgetAdminStub.close();
});

/** 위젯 관리 서버 대역이 처음에 담고 있는 사이트 셋. 사이트 파일에는 셋 모두 맞는 사이트가 있다. */
const STUB_SITES: readonly StubSite[] = [
  stubSite({
    name: "demo",
    issuer: "https://demo.example",
    report_url: "https://report.example/demo",
    widget_name: "데모 위젯",
  }),
  stubSite({
    name: "wide",
    issuer: "https://wide.example",
    assurance: "both",
    widget_name: "",
    login_server: "corp",
  }),
  stubSite({
    name: "gate",
    issuer: "https://gate.example",
    assurance: "login",
    login_server: "corp",
  }),
];
/** 로그인을 받는 두 사이트가 고른 로그인 서버 항목. 사이트가 열리려면 받아 온 목록에 이름이 있어야 한다. */
const STUB_SERVERS = [stubLoginServer({ name: "corp" })];
const FILE_SITES = [
  fileSite({ issuer: "https://demo.example" }),
  fileSite({ issuer: "https://wide.example", audience: "wide-aud" }),
  fileSite({ issuer: "https://gate.example" }),
];

afterEach(() => {
  stub.requests.splice(0);
  stub.me = { status: 200, name: OPERATOR_NAME };
  stub.refresh = { status: 204, setCookies: REFRESH_LINES };
  widgetAdminStub.requests.splice(0);
  widgetAdminStub.setSites(STUB_SITES, STUB_SERVERS);
  vi.restoreAllMocks();
});

widgetAdminStub.setSites(STUB_SITES, STUB_SERVERS);

function context(overrides: Partial<PortalContext> = {}): PortalContext {
  return {
    publicOrigin: ORIGIN,
    kid: "portal-1",
    privateKey: createPrivateKey(rsaKey().pkcs8),
    sites: createSiteGate(
      createWidgetAdmin(widgetAdminStub.url, TIMEOUT_MS),
      judgeBasis(FILE_SITES),
      secretSeal(createPrivateKey(rsaKey().pkcs8)),
    ),
    judge: (site) => judgeSite(site, judgeBasis(FILE_SITES)),
    secretSeal: secretSeal(createPrivateKey(rsaKey().pkcs8)),
    loginCookies: loginCookies(createPrivateKey(rsaKey().pkcs8), ORIGIN),
    assets: testAssets(),
    agentOs: createAgentOs(stub.url, TIMEOUT_MS),
    // 기본은 연결에 실패하는 `fetch` 라 네트워크를 타지 않는다. 로그인 서버의 답이 필요한 시험은 `oidc` 를 덮어쓴다.
    oidc: createOidc({ fetch: connectionRefused }),
    now: () => NOW_MS,
    newAnonymousId: () => FRESH_ID,
    ...overrides,
  };
}

/** 로그인 쿠키 둘. 사이트 끝점과 들어온 사람은 이 쿠키로 들어온 브라우저를 안다. */
const LOGIN: readonly Cookie[] = [
  { name: COOKIE_AT, value: "at-value" },
  { name: COOKIE_RT, value: "rt-value" },
];

interface Extras {
  readonly headers?: Record<string, string>;
  /** 익명 식별자 쿠키 같은 그 밖의 쿠키. 로그인 쿠키 둘은 `signedOut` 이 아니면 늘 실린다. */
  readonly cookies?: readonly Cookie[];
  /** 참이면 로그인 쿠키를 싣지 않는다. */
  readonly signedOut?: boolean;
  /** 물음표를 포함한 질의. 주지 않으면 비어 있다. */
  readonly query?: string;
  /** 요청 본문의 글. 주지 않으면 본문이 없다. */
  readonly body?: string;
}

function request(method: string, path: string, extras: Extras = {}): PortalRequest {
  return {
    method,
    path,
    query: extras.query ?? "",
    headers: extras.headers ?? {},
    cookies: [...(extras.signedOut === true ? [] : LOGIN), ...(extras.cookies ?? [])],
    ...(extras.body === undefined ? {} : { body: extras.body }),
  };
}

function call(
  method: string,
  path: string,
  extras: Extras = {},
  ctx = context(),
): Promise<PortalResponse> {
  return handle(request(method, path, extras), ctx);
}

const anon = (value: string): Cookie => ({ name: "portal_anon", value });
/** 같은 출처의 브라우저가 싣는 머리. `Sec-Fetch-Site` 와 `Origin` 이 함께 온다. */
const fromOrigin = (origin = ORIGIN): Record<string, string> => ({
  origin,
  "sec-fetch-site": "same-origin",
});

/** 응답이 내는 `Set-Cookie` 줄 모두. 머리와 `setCookies` 를 함께 봐야 쿠키가 없다는 단언이 어느 자리의 쿠키에도 빨개진다. */
function cookieLinesOf(response: PortalResponse): string[] {
  const header = response.headers["Set-Cookie"];
  return [...(header === undefined ? [] : [header]), ...(response.setCookies ?? [])];
}

/** 쿠키를 한 줄만 내는 응답의 그 줄을 속성 조각으로 가른다. */
function setCookieOf(response: PortalResponse): string[] {
  const [line = "", ...rest] = cookieLinesOf(response);
  expect(rest).toEqual([]);
  return line.split("; ").filter((piece) => piece !== "");
}

function json(response: PortalResponse): unknown {
  const parsed: unknown = JSON.parse(response.body);
  return parsed;
}

test("health 는 살아 있다고 JSON 으로 답하고 캐시하지 않는다", async () => {
  const response = await call("GET", "/portal/health");

  expect(response.status).toBe(200);
  expect(response.headers["Content-Type"]).toBe("application/json");
  expect(response.headers["Cache-Control"]).toBe("no-store");
  expect(JSON.parse(response.body)).toEqual({ status: "ok" });
});

test("모르는 경로는 404 다", async () => {
  expect((await call("GET", "/nothing")).status).toBe(404);
  // 끝 슬래시가 없는 /portal 은 넘기지 않고 404 다(운영의 프록시가 그 경로를 404 로 답한다).
  expect((await call("GET", "/portal")).status).toBe(404);
  expect((await call("GET", "/portal/nothing")).status).toBe(404);
  expect((await call("GET", "/portal/portal.js/extra")).status).toBe(404);
});

const CSP =
  "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'";

test("페이지는 질의와 쿠키를 보지 않고 같은 HTML 을 낸다", async () => {
  const plain = await call("GET", "/portal/");
  const withQuery = await call("GET", "/portal/", {
    query: "?site=other",
    cookies: [anon(ID)],
    headers: { cookie: `portal_anon=${ID}` },
  });

  expect(plain.status).toBe(200);
  expect(plain.headers["Content-Type"]).toBe("text/html; charset=utf-8");
  expect(plain.body).toBe(testAssets().page.body);
  expect(withQuery.body).toBe(plain.body);
});

test("페이지 응답의 Content-Security-Policy 는 글자 그대로다", async () => {
  const response = await call("GET", "/portal/");

  expect(response.headers["Content-Security-Policy"]).toBe(CSP);
});

test("페이지와 정적 파일은 no-cache 와 ETag 와 nosniff 를 단다", async () => {
  for (const path of ["/portal/", "/portal/portal.js", "/portal/portal.css", "/portal/theme.css"]) {
    const response = await call("GET", path);

    expect(response.status, path).toBe(200);
    expect(response.headers["Cache-Control"], path).toBe("no-cache");
    expect(response.headers["ETag"], path).toMatch(/^"[0-9a-f]{32}"$/u);
    expect(response.headers["X-Content-Type-Options"], path).toBe("nosniff");
  }
});

test("정적 파일의 콘텐츠 타입은 명세 표대로다", async () => {
  const types = async (path: string): Promise<string | undefined> =>
    (await call("GET", path)).headers["Content-Type"];

  expect(await types("/portal/portal.js")).toBe("text/javascript; charset=utf-8");
  expect(await types("/portal/portal.css")).toBe("text/css; charset=utf-8");
  expect(await types("/portal/theme.css")).toBe("text/css; charset=utf-8");
  expect(await types("/portal/fonts.css")).toBe("text/css; charset=utf-8");
  expect(await types("/portal/fonts/font-a.woff2")).toBe("font/woff2");
});

test("조건부 요청이 같은 ETag 를 보내면 304 와 빈 본문으로 답한다", async () => {
  for (const path of ["/portal/", "/portal/portal.js", "/portal/fonts/font-a.woff2"]) {
    const first = await call("GET", path);
    const etag = first.headers["ETag"] ?? "";

    const second = await call("GET", path, { headers: { "if-none-match": etag } });

    expect(second.status, path).toBe(304);
    expect(second.body, path).toBe("");
    expect(second.headers["ETag"], path).toBe(etag);
    expect(second.headers["Cache-Control"], path).toBe("no-cache");
    expect(second.file, path).toBeUndefined();
  }
});

const PAGE_ETAG = (await call("GET", "/portal/")).headers["ETag"] ?? "";

async function conditional(value: string): Promise<number> {
  return (await call("GET", "/portal/", { headers: { "if-none-match": value } })).status;
}

test("다른 ETag 를 보내면 304 가 아니라 200 이다", async () => {
  expect(await conditional('"other"')).toBe(200);
});

test("쉼표로 이은 목록의 가운데에 같은 ETag 가 있으면 304 다", async () => {
  expect(await conditional(`"x", ${PAGE_ETAG}`)).toBe(304);
});

test("약한 표시(W/)가 붙은 같은 ETag 도 304 다", async () => {
  expect(await conditional(`W/${PAGE_ETAG}`)).toBe(304);
});

test("별표는 어느 ETag 와도 맞아 304 다", async () => {
  expect(await conditional("*")).toBe(304);
});

test("글꼴 파일은 목록의 이름만 파일 경로로 내고 본문은 비운다", async () => {
  const response = await call("GET", "/portal/fonts/font-a.woff2");

  expect(response.status).toBe(200);
  expect(response.body).toBe("");
  expect(response.file).toBe(testAssets().fonts.get("font-a.woff2")?.path);
  expect(response.headers["Content-Length"]).toBe("3");
});

test("글꼴 목록 밖 이름은 404 다", async () => {
  expect((await call("GET", "/portal/fonts/not-in-list.woff2")).status).toBe(404);
  expect((await call("GET", "/portal/fonts/")).status).toBe(404);
  // 경로를 거슬러 오르는 이름도 목록에 없어 404 다.
  expect((await call("GET", "/portal/fonts/../portal.js")).status).toBe(404);
  expect((await call("GET", "/portal/fonts/%2e%2e%2fportal.js")).status).toBe(404);
});

test("루트는 질의를 그대로 붙여 /portal/ 로 302 한다", async () => {
  const plain = await call("GET", "/");
  const withQuery = await call("GET", "/", { query: "?site=other&x=1" });

  expect(plain.status).toBe(302);
  expect(plain.headers["Location"]).toBe("/portal/");
  expect(withQuery.status).toBe(302);
  expect(withQuery.headers["Location"]).toBe("/portal/?site=other&x=1");
});

test("정적 경로와 루트의 다른 메서드는 405 와 Allow 로 답한다", async () => {
  for (const path of ["/", "/portal/", "/portal/portal.js", "/portal/fonts/font-a.woff2"]) {
    const response = await call("POST", path);

    expect(response.status, path).toBe(405);
    expect(response.headers["Allow"], path).toBe("GET");
  }
});

test("아는 경로의 다른 메서드는 405 와 Allow 로 답한다", async () => {
  for (const method of ["POST", "PUT", "DELETE", "HEAD"]) {
    const response = await call(method, "/portal/health");

    expect(response.status, method).toBe(405);
    expect(response.headers["Allow"], method).toBe("GET");
  }
});

test("모든 응답에 nosniff 를 단다", async () => {
  const responses = [
    await call("GET", "/portal/health"),
    await call("GET", "/nothing"),
    await call("POST", "/portal/health"),
    await call("GET", "/portal/sites/demo/acknowledgement"),
    await call("POST", "/portal/sites/demo/acknowledgement", { headers: fromOrigin() }),
    await call("POST", "/portal/sites/demo/acknowledgement"),
    await call("POST", "/portal/sites/demo/token"),
    await call("POST", "/portal/sites/demo/token", { cookies: [anon(ID)] }),
    await call("GET", "/portal/sites/gate/acknowledgement"),
    await call("GET", "/portal/sites/missing/acknowledgement"),
    await call("GET", "/portal/sites/demo/token"),
  ];

  for (const response of responses) {
    expect(response.headers["X-Content-Type-Options"]).toBe("nosniff");
  }
});

test("고지 확인을 읽는 길(GET)은 없다. 쿠키가 있어도 405 이고 쿠키를 내지 않는다", async () => {
  for (const cookies of [[], [anon(ID)]]) {
    const response = await call("GET", "/portal/sites/demo/acknowledgement", { cookies });

    expect(response.status).toBe(405);
    expect(response.headers["Allow"]).toBe("POST");
    expect(cookieLinesOf(response)).toEqual([]);
  }
});

test("고지 확인은 Origin 이 공개 출처와 같으면 204 와 새 식별자 쿠키를 낸다", async () => {
  const response = await call("POST", "/portal/sites/demo/acknowledgement", {
    headers: fromOrigin(),
  });

  expect(response.status).toBe(204);
  expect(response.body).toBe("");
  expect(setCookieOf(response)).toEqual([
    `portal_anon=${FRESH_ID}`,
    "HttpOnly",
    "SameSite=Strict",
    "Path=/portal/sites/demo",
    "Max-Age=2592000",
  ]);
});

test("고지 확인은 꼴이 맞는 쿠키가 있으면 같은 값으로 만료만 다시 적는다", async () => {
  const response = await call("POST", "/portal/sites/demo/acknowledgement", {
    headers: fromOrigin(),
    cookies: [anon(ID)],
  });

  expect(response.status).toBe(204);
  expect(setCookieOf(response)[0]).toBe(`portal_anon=${ID}`);
  expect(setCookieOf(response)).toContain("Max-Age=2592000");
});

test("고지 확인은 꼴이 틀린 쿠키가 있으면 새 값을 낸다", async () => {
  const response = await call("POST", "/portal/sites/demo/acknowledgement", {
    headers: fromOrigin(),
    cookies: [anon("broken")],
  });

  expect(setCookieOf(response)[0]).toBe(`portal_anon=${FRESH_ID}`);
});

test("고지 확인은 같은 이름의 쿠키가 둘이면 첫 것의 값을 다시 적는다", async () => {
  const response = await call("POST", "/portal/sites/demo/acknowledgement", {
    headers: fromOrigin(),
    cookies: [anon(ID), anon(OTHER_ID)],
  });

  expect(setCookieOf(response)[0]).toBe(`portal_anon=${ID}`);
});

test("고지 확인은 Origin 이 없으면 쿠키 없이 403 이다", async () => {
  const response = await call("POST", "/portal/sites/demo/acknowledgement");

  expect(response.status).toBe(403);
  expect(response.headers["Content-Type"]).toBe("text/plain; charset=utf-8");
  expect(cookieLinesOf(response)).toEqual([]);
});

test("고지 확인은 Origin 이 공개 출처와 다르면 쿠키 없이 403 이다", async () => {
  const different = [
    "http://evil.example",
    "https://portal.localhost:8080",
    "http://portal.localhost:8081",
    // 글자 그대로 견준다. 끝 슬래시와 대문자는 다른 출처로 본다.
    `${ORIGIN}/`,
    ORIGIN.toUpperCase(),
    "null",
    "",
  ];

  for (const origin of different) {
    const response = await call("POST", "/portal/sites/demo/acknowledgement", {
      headers: fromOrigin(origin),
      cookies: [anon(ID)],
    });

    expect(response.status, JSON.stringify(origin)).toBe(403);
    expect(cookieLinesOf(response), JSON.stringify(origin)).toEqual([]);
  }
});

test("Secure 는 공개 출처가 https 일 때만 붙는다", async () => {
  const secure = await call(
    "POST",
    "/portal/sites/demo/acknowledgement",
    { headers: fromOrigin("https://portal.example") },
    context({ publicOrigin: "https://portal.example" }),
  );
  const plain = await call("POST", "/portal/sites/demo/acknowledgement", { headers: fromOrigin() });

  expect(setCookieOf(secure)).toContain("Secure");
  expect(setCookieOf(plain)).not.toContain("Secure");
});

test("토큰은 쿠키가 없으면 200 과 notice-required 상태를 JSON 으로 낸다", async () => {
  const response = await call("POST", "/portal/sites/demo/token");

  expect(response.status).toBe(200);
  expect(response.headers["Content-Type"]).toBe("application/json");
  expect(JSON.parse(response.body)).toEqual({ status: "notice-required" });
  expect(cookieLinesOf(response)).toEqual([]);
});

test("토큰은 꼴이 틀린 쿠키를 없는 것으로 보고 같은 상태를 낸다", async () => {
  const response = await call("POST", "/portal/sites/demo/token", { cookies: [anon("broken")] });

  expect(response.status).toBe(200);
  expect(JSON.parse(response.body)).toEqual({ status: "notice-required" });
  expect(cookieLinesOf(response)).toEqual([]);
});

/** 토큰 응답의 JSON 에서 토큰 글을 꺼낸다. 토큰 글 하나만 든 `{token}` 꼴이어야 한다. */
function tokenOf(response: PortalResponse): string {
  const parsed: unknown = JSON.parse(response.body);
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("token" in parsed) ||
    typeof parsed.token !== "string" ||
    Object.keys(parsed).length !== 1
  ) {
    throw new Error(`토큰 응답이 {token} 꼴이 아니다: ${response.body}`);
  }
  return parsed.token;
}

function parseToken(response: PortalResponse) {
  const [head, claimsPart, signature] = tokenOf(response).split(".");
  if (head === undefined || claimsPart === undefined || signature === undefined) {
    throw new Error("토큰이 아니다");
  }
  const header: unknown = JSON.parse(Buffer.from(head, "base64url").toString("utf-8"));
  const claims: unknown = JSON.parse(Buffer.from(claimsPart, "base64url").toString("utf-8"));
  return { head, claimsPart, signature, header, claims };
}

test("토큰은 꼴이 맞는 쿠키가 있으면 200 과 {token} 하나를 JSON 으로 낸다", async () => {
  const response = await call("POST", "/portal/sites/demo/token", { cookies: [anon(ID)] });

  expect(response.status).toBe(200);
  expect(response.headers["Content-Type"]).toBe("application/json");
  expect(tokenOf(response)).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/u);
});

test("토큰은 공개 키로 검증되고 클레임이 그 사이트의 것이다", async () => {
  const response = await call("POST", "/portal/sites/demo/token", { cookies: [anon(ID)] });
  const { head, claimsPart, signature, header, claims } = parseToken(response);

  expect(
    verify(
      "RSA-SHA256",
      Buffer.from(`${head}.${claimsPart}`),
      createPublicKey(rsaKey().spki),
      Buffer.from(signature, "base64url"),
    ),
  ).toBe(true);
  expect(header).toEqual({ alg: "RS256", typ: "JWT", kid: "portal-1" });
  const expectedSubject = `anon-${createHash("sha256").update(ID, "utf8").digest("hex").slice(0, 32)}`;
  expect(claims).toEqual({
    iss: "https://demo.example",
    sub: expectedSubject,
    aud: "agent-os",
    iat: NOW_MS / 1000,
    exp: NOW_MS / 1000 + 120,
  });
});

test("토큰의 발급자와 audience 는 사이트마다 그 사이트의 것이다", async () => {
  const response = await call("POST", "/portal/sites/wide/token", { cookies: [anon(ID)] });

  expect(parseToken(response).claims).toMatchObject({
    iss: "https://wide.example",
    aud: "wide-aud",
  });
});

test("토큰과 토큰 응답의 어느 곳에도 쿠키 값 원문이 없다", async () => {
  const response = await call("POST", "/portal/sites/demo/token", { cookies: [anon(ID)] });

  expect(response.body).not.toContain(ID);
  expect(
    Buffer.from(tokenOf(response).split(".")[1] ?? "", "base64url").toString("utf-8"),
  ).not.toContain(ID);
});

test("토큰 200 은 받은 쿠키와 같은 값으로 만료를 다시 적는다", async () => {
  const response = await call("POST", "/portal/sites/demo/token", { cookies: [anon(ID)] });

  expect(setCookieOf(response)).toEqual([
    `portal_anon=${ID}`,
    "HttpOnly",
    "SameSite=Strict",
    "Path=/portal/sites/demo",
    "Max-Age=2592000",
  ]);
});

test("토큰은 같은 이름의 쿠키가 둘이면 첫 것의 주체로 낸다", async () => {
  const response = await call("POST", "/portal/sites/demo/token", {
    cookies: [anon(ID), anon(OTHER_ID)],
  });

  expect(parseToken(response).claims).toMatchObject({
    sub: `anon-${createHash("sha256").update(ID, "utf8").digest("hex").slice(0, 32)}`,
  });
});

test("토큰 끝점은 Agent OS 와 같은 규칙으로 요청 출처를 본다. 같은 출처의 요청과 머리가 없는 요청만 받는다", async () => {
  for (const headers of [{}, fromOrigin(), { "sec-fetch-site": "same-origin" }]) {
    const response = await call("POST", "/portal/sites/demo/token", {
      headers,
      cookies: [anon(ID)],
    });

    expect(response.status, JSON.stringify(headers)).toBe(200);
  }
  const refused: Record<string, string>[] = [
    { "sec-fetch-site": "cross-site" },
    { "sec-fetch-site": "same-site" },
    { "sec-fetch-site": "none" },
    { origin: "http://evil.example" },
    { origin: ORIGIN },
    { origin: ORIGIN, "sec-fetch-site": "cross-site" },
  ];
  for (const headers of refused) {
    stub.requests.splice(0);
    const response = await call("POST", "/portal/sites/demo/token", {
      headers,
      cookies: [anon(ID)],
    });

    expect(response.status, JSON.stringify(headers)).toBe(403);
    expect(cookieLinesOf(response), JSON.stringify(headers)).toEqual([]);
    expect(stub.requests, JSON.stringify(headers)).toEqual([]);
  }
});

test("토큰 끝점의 Secure 도 공개 출처가 https 일 때만 붙는다", async () => {
  const secure = await call(
    "POST",
    "/portal/sites/demo/token",
    { cookies: [anon(ID)] },
    context({ publicOrigin: "https://portal.example" }),
  );

  expect(setCookieOf(secure)).toContain("Secure");
  expect(
    setCookieOf(await call("POST", "/portal/sites/demo/token", { cookies: [anon(ID)] })),
  ).not.toContain("Secure");
});

test("로그인 사이트의 끝점도 다른 사이트처럼 메서드와 Origin 을 보고, 고지 확인은 익명 식별자 쿠키를 남긴다", async () => {
  for (const [method, path, allow] of [
    ["GET", "/portal/sites/gate/acknowledgement", "POST"],
    ["PUT", "/portal/sites/gate/acknowledgement", "POST"],
    ["GET", "/portal/sites/gate/token", "POST"],
    ["DELETE", "/portal/sites/gate/token", "POST"],
  ] as const) {
    const response = await call(method, path, { cookies: [anon(ID)], headers: fromOrigin() });

    expect(response.status, `${method} ${path}`).toBe(405);
    expect(response.headers["Allow"], `${method} ${path}`).toBe(allow);
    expect(cookieLinesOf(response), `${method} ${path}`).toEqual([]);
  }

  const refused = await call("POST", "/portal/sites/gate/acknowledgement");
  const acknowledged = await call("POST", "/portal/sites/gate/acknowledgement", {
    headers: fromOrigin(),
  });

  expect(refused.status).toBe(403);
  expect(refused.body).toBe(ORIGIN_REFUSED);
  expect(cookieLinesOf(refused)).toEqual([]);
  expect(acknowledged.status).toBe(204);
  expect(setCookieOf(acknowledged)).toEqual([
    `portal_anon=${FRESH_ID}`,
    "HttpOnly",
    "SameSite=Strict",
    "Path=/portal/sites/gate",
    "Max-Age=2592000",
  ]);
});

test("both 사이트는 anonymous 와 같이 고지 확인과 토큰을 낸다", async () => {
  const acknowledged = await call("POST", "/portal/sites/wide/acknowledgement", {
    headers: fromOrigin(),
  });
  const token = await call("POST", "/portal/sites/wide/token", { cookies: [anon(ID)] });

  expect(acknowledged.status).toBe(204);
  expect(token.status).toBe(200);
});

test("모르는 사이트 이름과 모르는 끝점은 404 다", async () => {
  for (const path of [
    "/portal/sites/missing/acknowledgement",
    "/portal/sites/missing/token",
    "/portal/sites/demo/other",
    "/portal/sites/demo",
    "/portal/sites/demo/",
    "/portal/sites//token",
    "/portal/sites/demo/token/",
    "/portal/sites/demo/acknowledgement/extra",
    "/portal/sites/DEMO/token",
    "/portal/sites/de%6Do/token",
  ]) {
    expect(
      (await call("POST", path, { cookies: [anon(ID)], headers: fromOrigin() })).status,
      path,
    ).toBe(404);
  }
});

test("고지 확인 끝점의 다른 메서드는 405 와 Allow 로 답한다", async () => {
  for (const method of ["GET", "PUT", "DELETE", "PATCH", "HEAD"]) {
    const response = await call(method, "/portal/sites/demo/acknowledgement", {
      headers: fromOrigin(),
    });

    expect(response.status, method).toBe(405);
    expect(response.headers["Allow"], method).toBe("POST");
  }
});

test("토큰 끝점의 다른 메서드는 405 와 Allow 로 답한다", async () => {
  for (const method of ["GET", "PUT", "DELETE", "HEAD"]) {
    const response = await call(method, "/portal/sites/demo/token", { cookies: [anon(ID)] });

    expect(response.status, method).toBe(405);
    expect(response.headers["Allow"], method).toBe("POST");
  }
});

test("사이트 끝점의 모든 응답은 캐시하지 않는다", async () => {
  const responses = [
    await call("GET", "/portal/sites/demo/acknowledgement"),
    await call("GET", "/portal/sites/demo/acknowledgement", { cookies: [anon(ID)] }),
    await call("POST", "/portal/sites/demo/acknowledgement", { headers: fromOrigin() }),
    await call("POST", "/portal/sites/demo/acknowledgement"),
    await call("POST", "/portal/sites/demo/token"),
    await call("POST", "/portal/sites/demo/token", { cookies: [anon(ID)] }),
    await call("GET", "/portal/sites/gate/acknowledgement"),
    await call("PUT", "/portal/sites/demo/acknowledgement"),
    await call("GET", "/portal/sites/demo/token"),
    await call("GET", "/portal/sites/missing/token"),
  ];

  for (const response of responses) {
    expect(response.headers["Cache-Control"], String(response.status)).toBe("no-store");
  }
});

test("출처를 거절한 본문과 signed-out 과 notice-required 의 본문에 쿠키 값이 들지 않는다", async () => {
  const refused = await call("POST", "/portal/sites/demo/acknowledgement", {
    headers: fromOrigin("http://evil.example"),
    cookies: [anon(ID)],
  });
  const signedOutAnswer = await call("POST", "/portal/sites/gate/token", { cookies: [anon(ID)] });
  const noticeRequired = await call("POST", "/portal/sites/demo/token", {
    cookies: [anon("broken-" + ID)],
  });

  for (const response of [refused, signedOutAnswer, noticeRequired]) {
    expect(response.body).not.toContain(ID);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// 운영자 문(portal-admin 13). 들어왔는지는 요청마다 로그인 쿠키를 Agent OS 에 물어 알고 서버는 기억하지 않는다.

// 쿠키 값과 헤더에 그대로 실리므로 ASCII 다.
const MARKER = "marker-cookie-91c2";
const LOCKED = { signedOut: true } as const;

/** Agent OS 대역이 받은 요청을 `메서드 경로` 글로 모은다. */
function seen(): string[] {
  return stub.requests.map((entry) => `${entry.method} ${entry.path}`);
}

test("페이지와 정적 파일과 상태 확인은 Agent OS 를 부르지 않고 쿠키가 없어도 같은 답이다", async () => {
  for (const path of [
    "/",
    "/portal/",
    "/portal/portal.js",
    "/portal/portal.css",
    "/portal/theme.css",
    "/portal/fonts.css",
    "/portal/fonts/font-a.woff2",
    "/portal/health",
  ]) {
    const response = await call("GET", path, LOCKED);

    expect(response.status, path).not.toBe(401);
  }

  expect(stub.requests).toEqual([]);
});

test("들어온 사람: 로그인 쿠키가 없으면 들어오지 않았다는 답이고 사이트를 싣지 않으며 Agent OS 를 부르지 않는다", async () => {
  const response = await call("GET", "/portal/me", { ...LOCKED, cookies: [anon(ID)] });

  expect(response.status).toBe(401);
  expect(response.headers["Content-Type"]).toBe("application/json");
  expect(response.headers["Cache-Control"]).toBe("no-store");
  expect(json(response)).toEqual(SIGNED_OUT);
  for (const name of ["demo", "wide", "gate", "report.example"]) {
    expect(response.body, name).not.toContain(name);
  }
  expect(stub.requests).toEqual([]);
});

test("들어온 사람: 로그인 쿠키가 있고 Agent OS 가 받아 주면 계정 이름과 사이트 목록을 답한다", async () => {
  const response = await call("GET", "/portal/me");

  expect(response.status).toBe(200);
  expect(response.headers["Content-Type"]).toBe("application/json");
  expect(response.headers["Cache-Control"]).toBe("no-store");
  expect(json(response)).toEqual({
    name: OPERATOR_NAME,
    sites: [
      {
        name: "demo",
        widgetName: "데모 위젯",
        assurance: "anonymous",
        reportUrl: "https://report.example/demo",
      },
      { name: "wide", widgetName: "", assurance: "both", reportUrl: null },
      { name: "gate", widgetName: "gate 위젯", assurance: "login", reportUrl: null },
    ],
  });
  expect(seen()).toEqual(["GET /auth/me"]);
});

// ---- 사이트의 값은 요청마다 위젯 관리 서버에서 받는다 ----

const widgetAdminSeen = (): string[] =>
  widgetAdminStub.requests.map((request) => `${request.method} ${request.path}`);
const SETTINGS_REQUEST = "GET /internal/portal-settings";
const SETTINGS_UNAVAILABLE = { status: "settings-unavailable" };

test("들어온 사람: 빈 위젯 이름은 빈 채로 싣는다", async () => {
  const response = await call("GET", "/portal/me");

  const body = json(response);
  expect(JSON.stringify(body)).toContain('"name":"wide","widgetName":""');
});

test("위젯 관리 서버 대역의 값을 바꾼 뒤의 첫 요청이 새 값을 답한다", async () => {
  const subject = context();
  const before = await call("GET", "/portal/me", {}, subject);
  widgetAdminStub.setSites([
    stubSite({
      name: "demo",
      issuer: "https://demo.example",
      report_url: "https://report.example/new",
      widget_name: "바꾼 위젯",
    }),
  ]);
  const after = await call("GET", "/portal/me", {}, subject);

  expect(JSON.stringify(json(before))).toContain("데모 위젯");
  expect(json(after)).toEqual({
    name: OPERATOR_NAME,
    sites: [
      {
        name: "demo",
        widgetName: "바꾼 위젯",
        assurance: "anonymous",
        reportUrl: "https://report.example/new",
      },
    ],
  });
});

test("신원 확인 방식을 익명에서 로그인으로 바꾸면 바로 다음 토큰 요청이 signed-out 이다", async () => {
  const subject = context();
  const open = await call("POST", "/portal/sites/demo/token", { cookies: [anon(ID)] }, subject);
  widgetAdminStub.setSites(
    [
      stubSite({
        name: "demo",
        issuer: "https://demo.example",
        assurance: "login",
        login_server: "corp",
      }),
    ],
    STUB_SERVERS,
  );
  const closed = await call("POST", "/portal/sites/demo/token", { cookies: [anon(ID)] }, subject);

  expect(open.status).toBe(200);
  expect(closed.status).toBe(200);
  expect(json(closed)).toEqual({ status: "signed-out" });
  expect(cookieLinesOf(closed)).toEqual([]);
});

test("사이트 파일과 어긋난 사이트는 목록에 없고 끝점은 없는 사이트의 답을 내며 다른 사이트는 열린다", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  widgetAdminStub.setSites([
    stubSite({ name: "typo", issuer: "https://typo.example" }),
    stubSite({ name: "demo", issuer: "https://demo.example" }),
  ]);

  const me = await call("GET", "/portal/me");
  const missing = await call("POST", "/portal/sites/missing/token", { cookies: [anon(ID)] });
  const closedToken = await call("POST", "/portal/sites/typo/token", { cookies: [anon(ID)] });
  const closedAck = await call("POST", "/portal/sites/typo/acknowledgement", {
    headers: fromOrigin(),
  });
  const missingAck = await call("POST", "/portal/sites/missing/acknowledgement", {
    headers: fromOrigin(),
  });
  const otherToken = await call("POST", "/portal/sites/demo/token", { cookies: [anon(ID)] });

  expect(JSON.stringify(json(me))).not.toContain("typo");
  expect(closedToken.status).toBe(404);
  expect(`${String(closedToken.status)} ${closedToken.body}`).toBe(
    `${String(missing.status)} ${missing.body}`,
  );
  expect(`${String(closedAck.status)} ${closedAck.body}`).toBe(
    `${String(missingAck.status)} ${missingAck.body}`,
  );
  expect(otherToken.status).toBe(200);
});

test("들어온 사람과 사이트 끝점은 요청마다 위젯 관리 서버에서 새로 받는다", async () => {
  await call("GET", "/portal/me");
  await call("POST", "/portal/sites/demo/token", { cookies: [anon(ID)] });
  await call("POST", "/portal/sites/demo/acknowledgement", { headers: fromOrigin() });

  expect(widgetAdminSeen()).toEqual([SETTINGS_REQUEST, SETTINGS_REQUEST, SETTINGS_REQUEST]);
});

test("운영자 쿠키가 없거나 Agent OS 가 들어오지 않았다고 답하거나 확인하지 못하면 위젯 관리 서버를 부르지 않는다", async () => {
  await call("GET", "/portal/me", LOCKED);
  await call("POST", "/portal/sites/demo/token", { ...LOCKED, cookies: [anon(ID)] });
  stub.me = { status: 401 };
  await call("GET", "/portal/me");
  await call("POST", "/portal/sites/demo/token", { cookies: [anon(ID)] });
  stub.me = { status: 500 };
  await call("GET", "/portal/me");
  await call("POST", "/portal/sites/demo/acknowledgement", { headers: fromOrigin() });

  expect(widgetAdminSeen()).toEqual([]);
});

test("출처가 어긋난 요청은 위젯 관리 서버도 부르지 않는다", async () => {
  const wrongOrigin = { origin: "http://evil.example", "sec-fetch-site": "cross-site" };
  await call("GET", "/portal/me", { headers: wrongOrigin });
  await call("POST", "/portal/sites/demo/token", { headers: wrongOrigin });

  expect(widgetAdminSeen()).toEqual([]);
});

test("페이지와 정적 파일과 상태 확인은 Agent OS 도 위젯 관리 서버도 부르지 않는다", async () => {
  for (const path of [
    "/portal/",
    "/portal/portal.js",
    "/portal/portal.css",
    "/portal/theme.css",
    "/portal/fonts.css",
    "/portal/fonts/font-a.woff2",
    "/portal/health",
  ]) {
    await call("GET", path);
  }

  expect(widgetAdminSeen()).toEqual([]);
  expect(stub.requests).toEqual([]);
});

const UNAVAILABLE_CASES: readonly (readonly [string, () => void])[] = [
  ["오류를 답하면", () => void (widgetAdminStub.settings = { status: 500 })],
  ["꼴에 맞지 않는 답을 내면", () => void (widgetAdminStub.settings = { status: 200, body: "x" })],
  [
    "답하지 않고 연결을 끊으면",
    () => void (widgetAdminStub.settings = { status: 200, drop: true }),
  ],
];

test("위젯 관리 서버가 받아 오지 못하게 하면 들어온 사람은 계정 이름과 그 사실을 답하고 문으로 돌려보내지 않는다", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  for (const [label, arrange] of UNAVAILABLE_CASES) {
    arrange();

    const response = await call("GET", "/portal/me");

    expect(response.status, label).toBe(200);
    expect(json(response), label).toEqual({ name: OPERATOR_NAME, ...SETTINGS_UNAVAILABLE });
  }
});

test("위젯 관리 서버가 제한 시간 안에 답하지 않아도 제한 시간 안에 받아 오지 못했다는 답이 온다", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const slow = await ownStub(startWidgetAdminStub);
  slow.settings = { status: 200, body: { sites: [] }, delayMs: 3000 };
  const ctx = context({
    sites: createSiteGate(
      createWidgetAdmin(slow.url, SHORT_TIMEOUT_MS),
      judgeBasis(FILE_SITES),
      secretSeal(createPrivateKey(rsaKey().pkcs8)),
    ),
  });

  const started = Date.now();
  const response = await call("GET", "/portal/me", {}, ctx);

  expect(json(response)).toEqual({ name: OPERATOR_NAME, ...SETTINGS_UNAVAILABLE });
  expect(Date.now() - started).toBeLessThan(2500);
});

test("위젯 관리 서버에서 받아 오지 못하면 토큰도 고지 확인의 기록도 내지 않고 들어오지 않았다는 답과도 없는 사이트의 답과도 다르다", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const missing = await call("POST", "/portal/sites/missing/token", { cookies: [anon(ID)] });
  for (const [label, arrange] of UNAVAILABLE_CASES) {
    arrange();

    for (const [path, headers] of [
      ["/portal/sites/demo/token", {}],
      ["/portal/sites/demo/acknowledgement", fromOrigin()],
    ] as const) {
      const response = await call("POST", path, { headers, cookies: [anon(ID)] });

      expect(response.status, `${label} ${path}`).toBe(502);
      expect(json(response), `${label} ${path}`).toEqual(SETTINGS_UNAVAILABLE);
      expect(cookieLinesOf(response), `${label} ${path}`).toEqual([]);
      expect(response.body, `${label} ${path}`).not.toContain("token");
      expect(response.status).not.toBe(missing.status);
      expect(json(response)).not.toEqual(SIGNED_OUT);
      expect(json(response)).not.toEqual(UNVERIFIED);
    }
  }
});

test("받아 오지 못하면 앞서 받은 값을 대신 쓰지 않는다", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const subject = context();
  const first = await call("POST", "/portal/sites/demo/token", { cookies: [anon(ID)] }, subject);
  widgetAdminStub.settings = { status: 500 };
  const second = await call("POST", "/portal/sites/demo/token", { cookies: [anon(ID)] }, subject);

  expect(first.status).toBe(200);
  expect(second.status).toBe(502);
});

test("받아 오지 못한 요청마다 까닭의 종류를 로그에 한 줄 남기고 쿠키와 계정 이름은 싣지 않는다", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  widgetAdminStub.settings = { status: 500 };

  await call("GET", "/portal/me", { cookies: [anon(ID)] });
  await call("POST", "/portal/sites/demo/token", { cookies: [anon(ID)] });

  const lines = log.mock.calls.map((callArguments) => callArguments.map(String).join(" "));
  expect(lines).toEqual([
    "위젯 테스트 페이지 설정을 받아 오지 못했다(오류 답)",
    "위젯 테스트 페이지 설정을 받아 오지 못했다(오류 답)",
  ]);
  for (const secret of [OPERATOR_NAME, "at-value", "rt-value", ID]) {
    expect(lines.join("\n"), secret).not.toContain(secret);
  }
});

test("들어온 사람: 사이트 목록에 발급자와 audience 같은 사이트 파일의 값은 싣지 않는다", async () => {
  const response = await call("GET", "/portal/me");

  for (const secret of ["issuer", "audience", "demo.example", "wide-aud", "private", "kid"]) {
    expect(response.body, secret).not.toContain(secret);
  }
});

test("들어온 사람: Agent OS 가 들어오지 않았다고 답하면 401 이고 스스로 갱신하지 않는다", async () => {
  stub.me = { status: 401 };

  const response = await call("GET", "/portal/me");

  expect(response.status).toBe(401);
  expect(json(response)).toEqual(SIGNED_OUT);
  expect(seen()).toEqual(["GET /auth/me"]);
});

test("들어온 사람: Agent OS 가 서버 오류를 답하면 로그인을 확인하지 못했다는 503 이고 들어오지 않았다는 답과 다르다", async () => {
  stub.me = { status: 500 };

  const response = await call("GET", "/portal/me");

  expect(response.status).toBe(503);
  expect(json(response)).toEqual(UNVERIFIED);
  expect(json(response)).not.toEqual(SIGNED_OUT);
});

test("들어온 사람: Agent OS 가 제한 시간 안에 답하지 않아도 제한 시간 안에 503 이 온다", async () => {
  const slow = await ownStub(startAgentOsStub);
  slow.me = { status: 200, name: OPERATOR_NAME, delayMs: 3000 };
  const ctx = context({ agentOs: createAgentOs(slow.url, SHORT_TIMEOUT_MS) });

  const started = Date.now();
  const response = await call("GET", "/portal/me", {}, ctx);

  expect(response.status).toBe(503);
  expect(Date.now() - started).toBeLessThan(2500);
});

test("기억하지 않는다: 들어온 뒤 Agent OS 가 들어오지 않았다고 답하면 다음 요청부터 닫힌다", async () => {
  expect((await call("POST", "/portal/sites/demo/token", { cookies: [anon(ID)] })).status).toBe(
    200,
  );

  stub.me = { status: 401 };

  expect((await call("POST", "/portal/sites/demo/token", { cookies: [anon(ID)] })).status).toBe(
    401,
  );
  expect((await call("GET", "/portal/me")).status).toBe(401);
});

test("요청마다 지금 누구인지를 한 번 묻는다", async () => {
  await call("POST", "/portal/sites/demo/token", { cookies: [anon(ID)] });
  await call("POST", "/portal/sites/demo/acknowledgement", { headers: fromOrigin() });
  await call("GET", "/portal/me");

  expect(seen()).toEqual(["GET /auth/me", "GET /auth/me", "GET /auth/me"]);
});

test("토큰과 고지 확인의 기록은 들어오지 않았으면 401 이고 쿠키를 내지 않으며 사이트가 있는지도 알리지 않는다", async () => {
  for (const path of [
    "/portal/sites/demo/token",
    "/portal/sites/wide/token",
    "/portal/sites/gate/token",
    "/portal/sites/missing/token",
    "/portal/sites/demo/acknowledgement",
    "/portal/sites/gate/acknowledgement",
    "/portal/sites/missing/acknowledgement",
  ]) {
    const response = await call("POST", path, {
      ...LOCKED,
      headers: fromOrigin(),
      cookies: [anon(ID)],
    });

    expect(response.status, path).toBe(401);
    expect(json(response), path).toEqual(SIGNED_OUT);
    expect(cookieLinesOf(response), path).toEqual([]);
    expect(response.headers["Cache-Control"], path).toBe("no-store");
  }
  expect(stub.requests).toEqual([]);
});

test("출처가 어긋난 POST 는 로그인하지 않았어도 사이트가 있든 없든 모드가 어떻든 같은 403 이고 Agent OS 를 부르지 않는다", async () => {
  const wrongOrigin = { origin: "http://evil.example", "sec-fetch-site": "cross-site" };
  const answersByEndpoint = new Map<string, Set<string>>();

  for (const path of [
    "/portal/sites/demo/token",
    "/portal/sites/wide/token",
    "/portal/sites/gate/token",
    "/portal/sites/missing/token",
    "/portal/sites/demo/acknowledgement",
    "/portal/sites/gate/acknowledgement",
    "/portal/sites/missing/acknowledgement",
  ]) {
    const response = await call("POST", path, { ...LOCKED, headers: wrongOrigin });

    expect(response.status, path).toBe(403);
    expect(cookieLinesOf(response), path).toEqual([]);
    const endpoint = path.slice(path.lastIndexOf("/") + 1);
    const answers = answersByEndpoint.get(endpoint) ?? new Set<string>();
    answers.add(`${String(response.status)} ${response.body}`);
    answersByEndpoint.set(endpoint, answers);
  }
  expect([...answersByEndpoint.keys()].sort()).toEqual(["acknowledgement", "token"]);
  for (const [endpoint, answers] of answersByEndpoint) {
    expect(answers.size, endpoint).toBe(1);
  }
  expect(stub.requests).toEqual([]);
});

test("토큰과 고지 확인의 기록은 로그인을 확인하지 못하면 503 이다", async () => {
  stub.me = { status: 500 };

  for (const [path, headers] of [
    ["/portal/sites/demo/token", {}],
    ["/portal/sites/demo/acknowledgement", fromOrigin()],
  ] as const) {
    const response = await call("POST", path, { headers, cookies: [anon(ID)] });

    expect(response.status, path).toBe(503);
    expect(json(response), path).toEqual(UNVERIFIED);
    expect(cookieLinesOf(response), path).toEqual([]);
  }
});

test("토큰은 운영자로 들어온 브라우저에 익명 모드 사이트의 것이 나오고 주장에 계정 이름이 없다", async () => {
  const response = await call("POST", "/portal/sites/demo/token", { cookies: [anon(ID)] });

  expect(response.status).toBe(200);
  const { claims, claimsPart } = parseToken(response);
  expect(JSON.stringify(claims)).not.toContain(OPERATOR_NAME);
  expect(Buffer.from(claimsPart, "base64url").toString("utf-8")).not.toContain(OPERATOR_NAME);
  expect(claims).toMatchObject({
    iss: "https://demo.example",
    sub: `anon-${createHash("sha256").update(ID, "utf8").digest("hex").slice(0, 32)}`,
  });
  expect(response.body).not.toContain(OPERATOR_NAME);
});

test("고지 확인의 기록은 같은 출처만 받는다. Sec-Fetch-Site 가 다른 출처이면 Origin 이 맞아도 403 이다", async () => {
  for (const site of ["cross-site", "same-site", "none"]) {
    stub.requests.splice(0);
    const response = await call("POST", "/portal/sites/demo/acknowledgement", {
      headers: { origin: ORIGIN, "sec-fetch-site": site },
    });

    expect(response.status, site).toBe(403);
    expect(cookieLinesOf(response), site).toEqual([]);
    expect(stub.requests, site).toEqual([]);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// 회사 로그인(portal-login 01). 로그인 상태는 쿠키 모듈이 지은 값을 브라우저가 실어 보낸 것으로 만들고, 토큰 끝점의 답을 본다.

/** 대역의 `corp` 항목. 받아 온 항목과 셋(발급자, 클라이언트 식별자, 주장 이름)이 같아야 쿠키가 읽힌다. */
const CORP = {
  name: "corp",
  issuer: "https://login.corp.example/",
  clientId: "corp-client",
  subjectClaim: "sub",
};
const NOW_SECONDS = NOW_MS / 1000;
const SUBJECT = "emp-1";
const PERSON = "홍길동";

function moduleCookies() {
  return loginCookies(createPrivateKey(rsaKey().pkcs8), ORIGIN);
}

/** 모듈이 지은 `Set-Cookie` 줄에서 브라우저가 실어 보낼 쿠키를 꺼낸다. */
function sent(line: string): Cookie {
  const [cookie] = parseCookieHeader(line.split("; ")[0]);
  if (cookie === undefined) {
    throw new Error(`쿠키 줄이 아니다: ${line}`);
  }
  return cookie;
}

function loggedIn({
  endsAtSeconds = NOW_SECONDS + 3600,
  operatorName = OPERATOR_NAME,
} = {}): Cookie {
  return sent(
    moduleCookies().stateCookie({
      server: CORP,
      operatorMark: operatorMarkOf(operatorName),
      subject: SUBJECT,
      name: PERSON,
      endsAtSeconds,
      nowSeconds: NOW_SECONDS,
    }),
  );
}

const endedLogin = (): Cookie => loggedIn({ endsAtSeconds: NOW_SECONDS });
const denied = (reason: DenialReason): Cookie => sent(moduleCookies().denialCookie("corp", reason));

/** 토큰 글은 자리표시자로 바꾼 답의 본문. 표의 시험은 답의 꼴을 보고 토큰의 속은 따로 본다. */
function shapeOf(response: PortalResponse): unknown {
  const body = json(response);
  return typeof body === "object" && body !== null && "token" in body
    ? { ...body, token: "토큰" }
    : body;
}

/** 답의 `token` 칸에 든 JWT 의 주장. 서명이 사이트 토큰의 공개 키로 맞지 않으면 실패한다. */
function claimsOf(response: PortalResponse): unknown {
  const body = json(response);
  if (typeof body !== "object" || body === null || !("token" in body)) {
    throw new Error(`토큰이 든 답이 아니다: ${response.body}`);
  }
  const [head = "", part = "", signature = ""] = String(body.token).split(".");
  const holds = verify(
    "RSA-SHA256",
    Buffer.from(`${head}.${part}`),
    createPublicKey(rsaKey().spki),
    Buffer.from(signature, "base64url"),
  );
  expect(holds).toBe(true);
  const claims: unknown = JSON.parse(Buffer.from(part, "base64url").toString("utf-8"));
  return claims;
}

const SIGNED_IN = { signedIn: true, name: PERSON };

interface TableRow {
  readonly title: string;
  readonly site: "demo" | "wide" | "gate";
  readonly cookies: () => readonly Cookie[];
  readonly answer: unknown;
  /** 토큰이 든 답은 익명 식별자 쿠키를 다시 낸다. 그 밖의 답은 어떤 쿠키도 내지 않는다. */
  readonly renewsAnon?: boolean;
}

// 명세 "토큰 끝점의 답"의 열한 줄. 확인은 익명 식별자 쿠키가 있는지다.
const TABLE: readonly TableRow[] = [
  {
    title: "익명: 확인하지 않았으면 로그인 쿠키가 있어도 보지 않고 notice-required 다",
    site: "demo",
    cookies: () => [loggedIn()],
    answer: { status: "notice-required" },
  },
  {
    title: "익명: 확인했으면 로그인 쿠키가 있어도 보지 않고 익명 토큰이다",
    site: "demo",
    cookies: () => [loggedIn(), anon(ID)],
    answer: { token: "토큰" },
    renewsAnon: true,
  },
  {
    title: "로그인: 로그인 상태가 없으면 확인과 상관없이 signed-out 이다",
    site: "gate",
    cookies: () => [anon(ID)],
    answer: { status: "signed-out" },
  },
  {
    title: "로그인: 로그인 상태가 끝났으면 확인과 상관없이 expired 다",
    site: "gate",
    cookies: () => [endedLogin(), anon(ID)],
    answer: { status: "expired" },
  },
  {
    title: "로그인: 로그인했고 확인하지 않았으면 notice-required 에 이름을 싣는다",
    site: "gate",
    cookies: () => [loggedIn()],
    answer: { status: "notice-required", ...SIGNED_IN },
  },
  {
    title: "로그인: 로그인했고 확인했으면 토큰에 이름을 싣는다",
    site: "gate",
    cookies: () => [loggedIn(), anon(ID)],
    answer: { token: "토큰", ...SIGNED_IN },
    renewsAnon: true,
  },
  {
    title: "둘 다: 로그인 상태가 없고 확인하지 않았으면 notice-required 다",
    site: "wide",
    cookies: () => [],
    answer: { status: "notice-required" },
  },
  {
    title: "둘 다: 로그인 상태가 없고 확인했으면 익명 토큰이다",
    site: "wide",
    cookies: () => [anon(ID)],
    answer: { token: "토큰" },
    renewsAnon: true,
  },
  {
    title: "둘 다: 로그인 상태가 끝났으면 확인했어도 익명 토큰을 내지 않고 expired 다",
    site: "wide",
    cookies: () => [endedLogin(), anon(ID)],
    answer: { status: "expired", anonymous: true },
  },
  {
    title: "둘 다: 로그인했고 확인하지 않았으면 notice-required 에 이름을 싣는다",
    site: "wide",
    cookies: () => [loggedIn()],
    answer: { status: "notice-required", ...SIGNED_IN },
  },
  {
    title: "둘 다: 로그인했고 확인했으면 익명 식별자 쿠키가 있어도 로그인 토큰이다",
    site: "wide",
    cookies: () => [loggedIn(), anon(ID)],
    answer: { token: "토큰", ...SIGNED_IN },
    renewsAnon: true,
  },
];

test.each(TABLE)("$title", async ({ site, cookies, answer, renewsAnon = false }) => {
  const response = await call("POST", `/portal/sites/${site}/token`, { cookies: cookies() });

  expect(response.status).toBe(200);
  expect(response.headers["Content-Type"]).toBe("application/json");
  expect(shapeOf(response)).toEqual(answer);
  expect(cookieLinesOf(response)).toEqual(
    renewsAnon
      ? [
          `portal_anon=${ID}; HttpOnly; SameSite=Strict; Path=/portal/sites/${site}; Max-Age=2592000`,
        ]
      : [],
  );
});

// 표에서 확인을 "보지 않는다"고 적은 줄은 확인하지 않은 브라우저에도 같은 답이다.
test.each([
  { site: "gate", cookies: (): Cookie[] => [], answer: { status: "signed-out" } },
  { site: "gate", cookies: () => [endedLogin()], answer: { status: "expired" } },
  { site: "wide", cookies: () => [endedLogin()], answer: { status: "expired", anonymous: true } },
])(
  "확인을 보지 않는 줄은 확인하지 않아도 $answer.status 다($site)",
  async ({ site, cookies, answer }) => {
    const response = await call("POST", `/portal/sites/${site}/token`, { cookies: cookies() });

    expect(json(response)).toEqual(answer);
    expect(cookieLinesOf(response)).toEqual([]);
  },
);

/** 페이지 스크립트가 위젯의 까닭을 싣는 본문. */
const reasonBody = (reason: string): string => JSON.stringify({ reason });
const CONTINUE = reasonBody("continue-anonymous");
const CLEARED_STATE = "portal_login_corp=; HttpOnly; SameSite=Strict; Path=/portal/; Max-Age=0";
const renewedAnon = (site: string): string =>
  `portal_anon=${ID}; HttpOnly; SameSite=Strict; Path=/portal/sites/${site}; Max-Age=2592000`;

/** 둘 다 사이트의 토큰 요청. */
function askWide(body: string, cookies: readonly Cookie[]): Promise<PortalResponse> {
  return call("POST", "/portal/sites/wide/token", { body, cookies });
}

test("둘 다 사이트의 로그인이 끝났을 때 로그인 없이 계속하면 로그인 상태 쿠키를 지우고 익명 토큰을 낸다", async () => {
  const response = await askWide(CONTINUE, [endedLogin(), anon(ID)]);

  expect(response.status).toBe(200);
  expect(shapeOf(response)).toEqual({ token: "토큰" });
  expect(claimsOf(response)).toMatchObject({
    sub: `anon-${createHash("sha256").update(ID, "utf8").digest("hex").slice(0, 32)}`,
  });
  expect(cookieLinesOf(response)).toEqual([CLEARED_STATE, renewedAnon("wide")]);
});

test("확인하지 않은 브라우저가 로그인 없이 계속하면 로그인 상태 쿠키를 지우고 notice-required 다", async () => {
  const response = await askWide(CONTINUE, [endedLogin()]);

  expect(json(response)).toEqual({ status: "notice-required" });
  expect(cookieLinesOf(response)).toEqual([CLEARED_STATE]);
});

test("다른 탭에서 이미 다시 로그인한 브라우저의 로그인 없이 계속은 로그인한 사람의 답을 그대로 낸다", async () => {
  const response = await askWide(CONTINUE, [loggedIn(), anon(ID)]);

  expect(shapeOf(response)).toEqual({ token: "토큰", ...SIGNED_IN });
  expect(claimsOf(response)).toMatchObject({ sub: SUBJECT });
  expect(cookieLinesOf(response)).toEqual([renewedAnon("wide")]);
});

test.each([
  {
    title: "로그인 모드 사이트의 끝난 로그인",
    site: "gate",
    cookies: (): Cookie[] => [endedLogin(), anon(ID)],
    answer: { status: "expired" },
    lines: (): string[] => [],
  },
  {
    title: "로그인하지 않은 브라우저(확인함)",
    site: "wide",
    cookies: (): Cookie[] => [anon(ID)],
    answer: { token: "토큰" },
    lines: (): string[] => [renewedAnon("wide")],
  },
  {
    title: "로그인하지 않은 브라우저(확인하지 않음)",
    site: "wide",
    cookies: (): Cookie[] => [],
    answer: { status: "notice-required" },
    lines: (): string[] => [],
  },
  {
    title: "익명 사이트",
    site: "demo",
    cookies: (): Cookie[] => [endedLogin(), anon(ID)],
    answer: { token: "토큰" },
    lines: (): string[] => [renewedAnon("demo")],
  },
])(
  "로그인 없이 계속이 $title 에서 오면 없는 것으로 본다",
  async ({ site, cookies, answer, lines }) => {
    const response = await call("POST", `/portal/sites/${site}/token`, {
      body: CONTINUE,
      cookies: cookies(),
    });

    expect(shapeOf(response)).toEqual(answer);
    expect(cookieLinesOf(response)).toEqual(lines());
  },
);

/** 끝에 빈칸을 붙여 그 바이트 수로 늘린 까닭 본문. 꼴은 그대로 맞다. */
const continueOfBytes = (bytes: number): string => CONTINUE.padEnd(bytes, " ");

test("까닭 본문은 256바이트까지 읽는다", async () => {
  const response = await askWide(continueOfBytes(256), [endedLogin(), anon(ID)]);

  expect(shapeOf(response)).toEqual({ token: "토큰" });
});

test.each([
  { title: "본문이 없는 요청", body: "" },
  { title: "257바이트인 본문", body: continueOfBytes(257) },
  { title: "JSON 이 아닌 본문", body: "continue-anonymous" },
  { title: "객체가 아닌 JSON", body: JSON.stringify("continue-anonymous") },
  { title: "배열", body: JSON.stringify(["continue-anonymous"]) },
  { title: "null", body: "null" },
  { title: "글이 아닌 까닭", body: JSON.stringify({ reason: ["continue-anonymous"] }) },
  { title: "모르는 까닭", body: reasonBody("continue") },
  { title: "고지 확인 직후라는 까닭", body: reasonBody("notice-acknowledged") },
])("토큰 끝점은 $title 을 까닭 없는 요청과 같이 답한다", async ({ body }) => {
  const response = await askWide(body, [endedLogin(), anon(ID)]);

  expect(response.status).toBe(200);
  expect(json(response)).toEqual({ status: "expired", anonymous: true });
  expect(cookieLinesOf(response)).toEqual([]);
});

/** 이 브라우저(익명 식별자 쿠키 `ID`)의 익명 주체의 `sub`. 시험이 쿠키 값에서 스스로 계산한다. */
const ANONYMOUS_OF_ID = `anon-${createHash("sha256").update(ID, "utf8").digest("hex").slice(0, 32)}`;

// step-up-login 명세 "위젯 테스트 페이지의 토큰"의 표 네 줄. 주장 전체를 견줘 표 밖의 것이 없는지도 본다.
test.each([
  {
    title: "익명 사이트의 익명 주체에는 새 주장이 없다",
    site: "demo",
    cookies: (): Cookie[] => [anon(ID)],
    claims: { iss: "https://demo.example", sub: ANONYMOUS_OF_ID, aud: "agent-os" },
  },
  {
    title: "둘 다 사이트의 익명 주체에는 새 주장이 없다",
    site: "wide",
    cookies: (): Cookie[] => [anon(ID)],
    claims: { iss: "https://wide.example", sub: ANONYMOUS_OF_ID, aud: "wide-aud" },
  },
  {
    title: "둘 다 사이트의 로그인 주체에는 login_verified 와 이 브라우저의 익명 주체를 적는다",
    site: "wide",
    cookies: (): Cookie[] => [loggedIn(), anon(ID)],
    claims: {
      iss: "https://wide.example",
      sub: SUBJECT,
      aud: "wide-aud",
      login_verified: true,
      anonymous_sub: ANONYMOUS_OF_ID,
    },
  },
  {
    title: "로그인만 받는 사이트의 로그인 주체에는 login_verified 만 적는다",
    site: "gate",
    cookies: (): Cookie[] => [loggedIn(), anon(ID)],
    claims: {
      iss: "https://gate.example",
      sub: SUBJECT,
      aud: "agent-os",
      login_verified: true,
    },
  },
])("$title", async ({ site, cookies, claims }) => {
  const response = await call("POST", `/portal/sites/${site}/token`, { cookies: cookies() });

  expect(claimsOf(response)).toEqual({ ...claims, iat: NOW_SECONDS, exp: NOW_SECONDS + 120 });
});

test("로그인한 사람의 토큰은 로그인 상태가 120초보다 먼저 끝나면 그 시각에 끝난다", async () => {
  const response = await call("POST", "/portal/sites/gate/token", {
    cookies: [loggedIn({ endsAtSeconds: NOW_SECONDS + 30 }), anon(ID)],
  });

  expect(claimsOf(response)).toMatchObject({ iat: NOW_SECONDS, exp: NOW_SECONDS + 30 });
});

test("다른 운영자 계정이 남긴 로그인 상태는 없는 것으로 본다", async () => {
  const response = await call("POST", "/portal/sites/gate/token", {
    cookies: [loggedIn({ operatorName: "다른 운영자" }), anon(ID)],
  });

  expect(json(response)).toEqual({ status: "signed-out" });
});

test("항목의 클라이언트 식별자를 바꾸면 앞서 낸 로그인 상태는 다음 요청부터 없는 것이다", async () => {
  widgetAdminStub.setSites(STUB_SITES, [stubLoginServer({ name: "corp", client_id: "changed" })]);

  const response = await call("POST", "/portal/sites/gate/token", {
    cookies: [loggedIn(), anon(ID)],
  });

  expect(json(response)).toEqual({ status: "signed-out" });
});

test("로그인한 사람의 토큰 요청도 위젯 관리 서버에서 항목을 한 번만 받는다", async () => {
  await call("POST", "/portal/sites/gate/token", { cookies: [loggedIn(), anon(ID)] });

  expect(widgetAdminSeen()).toEqual([SETTINGS_REQUEST]);
});

const DENIAL_MESSAGES: readonly (readonly [DenialReason, string])[] = [
  ["subject-missing", "로그인 서버가 이 계정의 식별자를 알려 주지 않아 로그인할 수 없습니다."],
  ["subject-anonymous", "이 계정의 식별자는 쓸 수 없는 글자로 시작해 로그인할 수 없습니다."],
  [
    "subject-invalid",
    "이 계정의 식별자가 너무 길거나 쓸 수 없는 글자가 들어 있어 로그인할 수 없습니다.",
  ],
];

/** 거절 표시 쿠키를 지우는 줄. 모듈이 지은 것과 같아야 브라우저가 같은 쿠키로 본다. */
const clearedDenial = (): string => moduleCookies().clearedDenialCookie("corp");

test.each(DENIAL_MESSAGES)(
  "거절 표시(%s)가 있으면 표보다 먼저 denied 를 답하고 그 쿠키를 지운다",
  async (reason, message) => {
    const response = await call("POST", "/portal/sites/gate/token", {
      cookies: [denied(reason), loggedIn(), anon(ID)],
    });

    expect(response.status).toBe(200);
    expect(json(response)).toEqual({ status: "denied", message });
    expect(cookieLinesOf(response)).toEqual([clearedDenial()]);
  },
);

test("둘 다 사이트의 거절은 익명으로 쓸 수 있다는 표시를 함께 싣고, 지운 뒤의 요청은 표대로 답한다", async () => {
  const first = await call("POST", "/portal/sites/wide/token", {
    cookies: [denied("subject-missing"), anon(ID)],
  });
  const second = await call("POST", "/portal/sites/wide/token", { cookies: [anon(ID)] });

  expect(json(first)).toMatchObject({ status: "denied", anonymous: true });
  expect(cookieLinesOf(first)).toEqual([clearedDenial()]);
  expect(shapeOf(second)).toEqual({ token: "토큰" });
});

test("모르는 까닭이 적힌 거절 표시는 지우기만 하고 표대로 답한다", async () => {
  const unknown = { ...denied("subject-missing"), value: "모르는-까닭" };

  const login = await call("POST", "/portal/sites/gate/token", { cookies: [unknown] });
  const both = await call("POST", "/portal/sites/wide/token", { cookies: [unknown, anon(ID)] });

  expect(json(login)).toEqual({ status: "signed-out" });
  expect(cookieLinesOf(login)).toEqual([clearedDenial()]);
  expect(shapeOf(both)).toEqual({ token: "토큰" });
  expect(cookieLinesOf(both)).toEqual([
    clearedDenial(),
    `portal_anon=${ID}; HttpOnly; SameSite=Strict; Path=/portal/sites/wide; Max-Age=2592000`,
  ]);
});

test("익명 사이트는 거절 표시 쿠키를 보지 않는다", async () => {
  const response = await call("POST", "/portal/sites/demo/token", {
    cookies: [denied("subject-missing"), anon(ID)],
  });

  expect(shapeOf(response)).toEqual({ token: "토큰" });
  expect(cookieLinesOf(response)).toHaveLength(1);
});

// ---- 갱신 ----

test("갱신: Agent OS 가 낸 Set-Cookie 를 줄의 수와 차례와 글자 그대로 되돌리고 합치지 않는다", async () => {
  const response = await call("POST", "/portal/refresh", { headers: fromOrigin() });

  expect(response.status).toBe(204);
  expect(response.body).toBe("");
  expect(response.setCookies).toEqual(REFRESH_LINES);
  expect(response.setCookies).toHaveLength(2);
  expect(response.headers["Set-Cookie"]).toBeUndefined();
  expect(response.headers["Cache-Control"]).toBe("no-store");
  expect(seen()).toEqual(["POST /auth/refresh"]);
});

test("갱신: 거절되면 401 이고 Agent OS 가 쿠키를 지우는 줄도 그대로 되돌린다", async () => {
  stub.refresh = { status: 401, setCookies: CLEARING_LINES };

  const response = await call("POST", "/portal/refresh", { headers: fromOrigin() });

  expect(response.status).toBe(401);
  expect(json(response)).toEqual(SIGNED_OUT);
  expect(response.setCookies).toEqual(CLEARING_LINES);
});

test("갱신: 서버 오류이거나 제한 시간을 넘기면 503 이고 쿠키를 내지 않는다", async () => {
  stub.refresh = { status: 500, setCookies: ["ignored=1"] };
  const failed = await call("POST", "/portal/refresh", { headers: fromOrigin() });

  const slow = await ownStub(startAgentOsStub);
  slow.refresh = { status: 204, setCookies: REFRESH_LINES, delayMs: 3000 };
  const ctx = context({ agentOs: createAgentOs(slow.url, SHORT_TIMEOUT_MS) });
  const late = await call("POST", "/portal/refresh", { headers: fromOrigin() }, ctx);

  for (const response of [failed, late]) {
    expect(response.status).toBe(503);
    expect(json(response)).toEqual(UNVERIFIED);
    expect(response.setCookies).toBeUndefined();
  }
});

test("갱신: 로그인 쿠키가 없으면 Agent OS 를 부르지 않고 401 이다", async () => {
  const response = await call("POST", "/portal/refresh", { ...LOCKED, headers: fromOrigin() });

  expect(response.status).toBe(401);
  expect(response.setCookies).toBeUndefined();
  expect(stub.requests).toEqual([]);
});

test("갱신은 POST 만 받고 들어온 사람은 GET 만 받는다", async () => {
  for (const method of ["GET", "PUT", "DELETE", "HEAD"]) {
    const response = await call(method, "/portal/refresh", { headers: fromOrigin() });

    expect(response.status, method).toBe(405);
    expect(response.headers["Allow"], method).toBe("POST");
  }
  for (const method of ["POST", "PUT", "DELETE"]) {
    const response = await call(method, "/portal/me", { headers: fromOrigin() });

    expect(response.status, method).toBe(405);
    expect(response.headers["Allow"], method).toBe("GET");
  }
  expect(stub.requests).toEqual([]);
});

test("들어온 사람과 갱신은 Agent OS 와 같은 규칙으로 요청 출처를 본다", async () => {
  const refused: Record<string, string>[] = [
    { "sec-fetch-site": "cross-site" },
    { "sec-fetch-site": "same-site" },
    { "sec-fetch-site": "none" },
    { origin: "http://evil.example" },
  ];
  const accepted: Record<string, string>[] = [
    {},
    { "sec-fetch-site": "same-origin" },
    fromOrigin(),
  ];

  for (const [method, path] of [
    ["GET", "/portal/me"],
    ["POST", "/portal/refresh"],
  ] as const) {
    for (const headers of refused) {
      stub.requests.splice(0);
      const response = await call(method, path, { headers });

      expect(response.status, `${path} ${JSON.stringify(headers)}`).toBe(403);
      expect(response.setCookies, path).toBeUndefined();
      expect(stub.requests, `${path} ${JSON.stringify(headers)}`).toEqual([]);
    }
    for (const headers of accepted) {
      const response = await call(method, path, { headers });

      expect(response.status, `${path} ${JSON.stringify(headers)}`).not.toBe(403);
    }
  }
});

// ---- Agent OS 에 보내는 것 ----

test("Agent OS 에 보낸 요청은 지금 누구인지와 갱신 둘뿐이고 서버가 스스로 갱신하지 않는다", async () => {
  stub.me = { status: 401 };

  await call("GET", "/portal/me");
  await call("POST", "/portal/sites/demo/token", { cookies: [anon(ID)] });
  await call("POST", "/portal/sites/demo/acknowledgement", { headers: fromOrigin() });
  await call("POST", "/portal/refresh", { headers: fromOrigin() });

  expect(seen()).toEqual(["GET /auth/me", "GET /auth/me", "GET /auth/me", "POST /auth/refresh"]);
});

test("Agent OS 에는 로그인 쿠키 둘을 담은 Cookie 만 전하고 브라우저의 다른 머리와 쿠키는 전하지 않는다", async () => {
  const headers = {
    origin: ORIGIN,
    "sec-fetch-site": "same-origin",
    referer: `${ORIGIN}/portal/`,
    "x-forwarded-for": "203.0.113.9",
    authorization: "Bearer other",
  };

  await call("GET", "/portal/me", {
    headers,
    cookies: [anon(ID), { name: "marker", value: MARKER }],
  });
  await call("POST", "/portal/refresh", { headers, cookies: [anon(ID)] });

  expect(stub.requests).toHaveLength(2);
  for (const entry of stub.requests) {
    expect(entry.headers["cookie"]).toBe(`${COOKIE_AT}=at-value; ${COOKIE_RT}=rt-value`);
    for (const name of Object.keys(headers)) {
      expect(entry.headers[name], `${entry.path} ${name}`).toBeUndefined();
    }
  }
});

test("서버의 클라이언트는 갱신 답의 쿠키를 기억하지 않는다. Secure 가 없는 표식 쿠키도 다음 요청에 싣지 않는다", async () => {
  stub.refresh = { status: 204, setCookies: [...REFRESH_LINES, `marker=${MARKER}; Path=/`] };

  await call("POST", "/portal/refresh", { headers: fromOrigin() });
  await call("GET", "/portal/me");

  expect(stub.requests[1]?.headers["cookie"]).toBe(`${COOKIE_AT}=at-value; ${COOKIE_RT}=rt-value`);
  expect(JSON.stringify(stub.requests[1]?.headers)).not.toContain(MARKER);
});

test("표식을 넣은 쿠키로 모든 경로를 부른 뒤 로그에 표식과 계정 이름이 없다", async () => {
  const lines: string[] = [];
  for (const method of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      lines.push(args.map(String).join(" "));
    });
  }
  const marked = [anon(MARKER), { name: "marker", value: MARKER }];

  for (const me of [{ status: 200, name: OPERATOR_NAME }, { status: 401 }, { status: 500 }]) {
    stub.me = me;
    for (const [method, path] of [
      ["GET", "/portal/me"],
      ["POST", "/portal/sites/demo/token"],
      ["POST", "/portal/sites/demo/acknowledgement"],
      ["POST", "/portal/refresh"],
    ] as const) {
      await call(method, path, { headers: fromOrigin(), cookies: marked });
    }
  }
  stub.refresh = { status: 500, setCookies: [] };
  await call("POST", "/portal/refresh", { headers: fromOrigin(), cookies: marked });

  const logged = lines.join("\n");
  for (const secret of [MARKER, OPERATOR_NAME, "at-value", "rt-value"]) {
    expect(logged, secret).not.toContain(secret);
  }
});

// 위젯 관리 서버가 사이트가 열리는지 묻는 안쪽 길(`POST /internal/site-openness`, 티켓 16).
const OPENNESS = "/internal/site-openness";

/** 묻는 사이트 하나. 신원 확인 방식과 로그인 서버를 주지 않으면 익명 사이트다. */
interface Asked {
  readonly name: string;
  readonly issuer: string;
  readonly assurance?: "anonymous" | "login" | "both";
  readonly login_server?: string | null;
}

function asking(...sites: readonly Asked[]): string {
  return JSON.stringify({
    sites: sites.map(({ name, issuer, assurance = "anonymous", login_server = null }) => ({
      name,
      issuer,
      assurance,
      login_server,
    })),
  });
}

test("열림을 묻는 길은 사이트마다 열림이나 닫힘과 까닭을 답하고 캐시하지 않는다", async () => {
  const body = asking(
    { name: "demo", issuer: "https://demo.example" },
    { name: "ghost", issuer: "https://ghost.example" },
  );

  const response = await call("POST", OPENNESS, { body, signedOut: true });

  expect(response.status).toBe(200);
  expect(response.headers["Content-Type"]).toBe("application/json");
  expect(response.headers["Cache-Control"]).toBe("no-store");
  expect(json(response)).toEqual({
    sites: [
      { name: "demo", openness: { state: "open" } },
      { name: "ghost", openness: { state: "closed", reasons: ["issuer_not_in_site_file"] } },
    ],
  });
});

test("열림을 묻는 길은 위젯 테스트 페이지가 사이트를 열 때와 같은 판정을 낸다", async () => {
  // demo 는 허용 출처가 어긋나고 wide 는 맞으며 gate 는 사이트 파일에 없다.
  const file = [
    fileSite({ issuer: "https://demo.example", allowedOrigins: ["https://elsewhere.example"] }),
    fileSite({ issuer: "https://wide.example" }),
  ];
  const ctx = context({
    sites: createSiteGate(
      createWidgetAdmin(widgetAdminStub.url, TIMEOUT_MS),
      judgeBasis(file),
      secretSeal(createPrivateKey(rsaKey().pkcs8)),
    ),
    judge: (site) => judgeSite(site, judgeBasis(file)),
  });
  vi.spyOn(console, "error").mockImplementation(() => undefined);

  const opened = await ctx.sites.open();
  const answered = await call("POST", OPENNESS, { body: asking(...STUB_SITES) }, ctx);

  expect(opened.kind === "ok" ? opened.sites.map((site) => site.name) : []).toEqual(["wide"]);
  expect(json(answered)).toEqual({
    sites: [
      { name: "demo", openness: { state: "closed", reasons: ["origin_not_allowed"] } },
      { name: "wide", openness: { state: "open" } },
      { name: "gate", openness: { state: "closed", reasons: ["issuer_not_in_site_file"] } },
    ],
  });
});

test("열림을 묻는 길은 로그인을 받는데 로그인 서버가 없는 사이트를 넷째 까닭으로 닫는다", async () => {
  const response = await call("POST", OPENNESS, {
    body: asking(
      { name: "anon", issuer: "https://demo.example" },
      { name: "bare", issuer: "https://wide.example", assurance: "both" },
      { name: "chosen", issuer: "https://gate.example", assurance: "login", login_server: "corp" },
      { name: "ghost", issuer: "https://ghost.example", assurance: "login" },
    ),
    signedOut: true,
  });

  expect(json(response)).toEqual({
    sites: [
      { name: "anon", openness: { state: "open" } },
      { name: "bare", openness: { state: "closed", reasons: ["login_server_missing"] } },
      { name: "chosen", openness: { state: "open" } },
      {
        name: "ghost",
        openness: {
          state: "closed",
          reasons: ["issuer_not_in_site_file", "login_server_missing"],
        },
      },
    ],
  });
});

test("열림을 묻는 길은 브라우저의 머리가 하나라도 있으면 값과 상관없이 거절한다", async () => {
  const body = asking({ name: "demo", issuer: "https://demo.example" });
  const browserHeaders = [
    { "sec-fetch-site": "same-origin" },
    { "sec-fetch-site": "cross-site" },
    { origin: ORIGIN },
    { origin: "null" },
    fromOrigin(),
  ];

  for (const headers of browserHeaders) {
    const response = await call("POST", OPENNESS, { headers, body });

    expect(response.status, JSON.stringify(headers)).toBe(403);
    expect(response.body).toBe(ORIGIN_REFUSED);
  }
});

test("열림을 묻는 길은 브라우저의 머리가 있으면 메서드나 본문이 틀려도 같은 403 이다", async () => {
  const headers = { "sec-fetch-site": "same-origin" };

  expect((await call("GET", OPENNESS, { headers })).status).toBe(403);
  expect((await call("POST", OPENNESS, { headers, body: "꼴이 아니다" })).status).toBe(403);
});

test("열림을 묻는 길은 POST 만 받는다", async () => {
  for (const method of ["GET", "PUT", "DELETE"]) {
    const response = await call(method, OPENNESS);

    expect(response.status, method).toBe(405);
    expect(response.headers["Allow"]).toBe("POST");
  }
});

test("열림을 묻는 길은 꼴이 맞지 않는 본문을 400 으로 거절한다", async () => {
  // 칸이 맞는 사이트만 담아 개수만 어긋나게 한다.
  const tooMany = asking(
    ...Array.from({ length: MAX_ASKED_SITES + 1 }, (_unused, index) => ({
      name: `site-${String(index)}`,
      issuer: `https://site-${String(index)}.example`,
    })),
  );
  const bodies = [
    undefined,
    "",
    "JSON 이 아니다",
    "[]",
    "{}",
    '{"sites":"목록이 아니다"}',
    '{"sites":[1]}',
    '{"sites":[{"name":"demo"}]}',
    '{"sites":[{"name":1,"issuer":"https://demo.example"}]}',
    // 판정에 쓰는 신원 확인 방식과 로그인 서버의 이름이 빠지거나 어긋난 것. 로그인 서버는 없으면 null 이다.
    '{"sites":[{"name":"demo","issuer":"https://demo.example","login_server":null}]}',
    '{"sites":[{"name":"demo","issuer":"https://demo.example","assurance":"mfa","login_server":null}]}',
    '{"sites":[{"name":"demo","issuer":"https://demo.example","assurance":"login"}]}',
    '{"sites":[{"name":"demo","issuer":"https://demo.example","assurance":"login","login_server":1}]}',
    tooMany,
  ];

  for (const body of bodies) {
    const response = await call("POST", OPENNESS, body === undefined ? {} : { body });

    expect(response.status, String(body).slice(0, 40)).toBe(400);
  }
});

test("열림을 묻는 길은 빈 목록에 빈 목록으로 답한다", async () => {
  const response = await call("POST", OPENNESS, { body: asking() });

  expect(response.status).toBe(200);
  expect(json(response)).toEqual({ sites: [] });
});

test("열림을 묻는 길은 로그인도 위젯 관리 서버도 부르지 않고 앞서 받은 값을 기억하지 않는다", async () => {
  const body = asking({ name: "demo", issuer: "https://demo.example" });
  const before = await call("POST", OPENNESS, { body });
  const drifted = context({
    judge: (site) => judgeSite(site, judgeBasis([fileSite({ issuer: "https://other.example" })])),
  });

  const after = await call("POST", OPENNESS, { body }, drifted);

  expect(json(before)).toEqual({ sites: [{ name: "demo", openness: { state: "open" } }] });
  expect(json(after)).toEqual({
    sites: [{ name: "demo", openness: { state: "closed", reasons: ["issuer_not_in_site_file"] } }],
  });
  expect(stub.requests).toEqual([]);
  expect(widgetAdminStub.requests).toEqual([]);
});

test("열림을 묻는 길의 답과 로그에 개인 키와 공개 키와 audience 가 없다", async () => {
  const lines: string[] = [];
  for (const method of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      lines.push(args.map(String).join(" "));
    });
  }

  const response = await call("POST", OPENNESS, {
    body: asking({ name: "wide", issuer: "https://wide.example" }),
  });

  const everything = `${response.body}\n${lines.join("\n")}`;
  for (const secret of ["wide-aud", "BEGIN", "portal-1"]) {
    expect(everything, secret).not.toContain(secret);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// 로그아웃(portal-login 02). 쿠키는 쿠키 모듈이 지은 것을 브라우저가 실어 보낸 것으로 만든다.

const LOGOUT = "/portal/logout/corp";
const LOGOUT_DONE = "/portal/logout/corp/done";
const CLOSE_TAG = '<script defer src="/portal/close-window.js"></script>';
const BACK = "이 창을 닫고 위젯 테스트 페이지로 돌아간다.";
const ONLY_HERE = "위젯 테스트 페이지에서만 로그아웃했다";
const LOGGED_OUT_PAGE = { title: "로그아웃했다", text: BACK };

const clearedState = (serverName: string): string => moduleCookies().clearedStateCookie(serverName);

/** 새 창의 페이지에 선 상자의 제목과 본문. */
function alertOf(response: PortalResponse): unknown {
  return {
    title: /<p class="pp-alert-title">([^<]*)<\/p>/u.exec(response.body)?.[1],
    text: /<p class="pp-alert-body">([^<]*)<\/p>/u.exec(response.body)?.[1],
  };
}

test("창 없이 부른 로그아웃은 로그인 상태 쿠키를 지우고 본문 없이 답하며 운영자 로그인도 항목도 보지 않는다", async () => {
  const response = await call("POST", LOGOUT, {
    signedOut: true,
    cookies: [loggedIn()],
    headers: fromOrigin(),
  });

  expect(response.status).toBe(204);
  expect(response.body).toBe("");
  expect(cookieLinesOf(response)).toEqual([clearedState("corp")]);
  expect(response.headers["Cache-Control"]).toBe("no-store");
  expect(stub.requests).toEqual([]);
  expect(widgetAdminStub.requests).toEqual([]);
});

test("창 없이 부른 로그아웃의 답은 항목이 있는지와 쿠키가 있었는지에 따라 다르지 않다", async () => {
  const withCookie = await call("POST", LOGOUT, { signedOut: true, cookies: [loggedIn()] });
  const without = await call("POST", LOGOUT, { signedOut: true });
  const unknown = await call("POST", "/portal/logout/other", { signedOut: true });

  expect(without).toEqual(withCookie);
  expect(unknown).toEqual({ ...withCookie, setCookies: [clearedState("other")] });
});

test.each([
  ["다른 사이트의 페이지가 부르면", { "sec-fetch-site": "cross-site" }],
  ["같은 site 의 다른 출처가 부르면", { "sec-fetch-site": "same-site" }],
  ["Sec-Fetch-Site 없이 Origin 만 실리면", { origin: ORIGIN }],
])("창 없이 부른 로그아웃은 %s 403 이고 쿠키를 건드리지 않는다", async (_label, headers) => {
  const response = await call("POST", LOGOUT, { cookies: [loggedIn()], headers });

  expect(response.status).toBe(403);
  expect(response.body).toBe(ORIGIN_REFUSED);
  expect(cookieLinesOf(response)).toEqual([]);
});

test("로그아웃 끝점은 다른 메서드에 405 로 답하고 쿠키를 건드리지 않는다", async () => {
  for (const [method, path, allow] of [
    ["PUT", LOGOUT, "GET, POST"],
    ["POST", LOGOUT_DONE, "GET"],
  ] as const) {
    const response = await call(method, path, { cookies: [loggedIn()] });

    expect(response.status, path).toBe(405);
    expect(response.headers["Allow"], path).toBe(allow);
    expect(cookieLinesOf(response), path).toEqual([]);
  }
});

test.each(["Corp", "c", "1corp", "corp_a", "corp%20a", "corp;a=b", `a${"b".repeat(63)}`])(
  "이름 자리의 글 %s 는 항목 이름의 꼴이 아니라 세 끝점 모두 404 이고 쿠키를 내지 않는다",
  async (name) => {
    for (const [method, path] of [
      ["POST", `/portal/logout/${name}`],
      ["GET", `/portal/logout/${name}`],
      ["GET", `/portal/logout/${name}/done`],
    ] as const) {
      const response = await call(method, path, { cookies: [loggedIn()] });

      expect(response.status, `${method} ${path}`).toBe(404);
      expect(cookieLinesOf(response), `${method} ${path}`).toEqual([]);
    }
  },
);

test("로그아웃 끝점은 2자부터 63자까지의 항목 이름을 받는다", async () => {
  for (const name of ["ab", `a${"b".repeat(62)}`]) {
    const response = await call("POST", `/portal/logout/${name}`, { signedOut: true });

    expect(response.status, name).toBe(204);
    expect(cookieLinesOf(response), name).toEqual([clearedState(name)]);
  }
});

test.each(["cross-site", "same-site"])(
  "%s 이동으로 연 로그아웃 주소는 403 페이지이고 쿠키를 건드리지 않는다",
  async (site) => {
    const response = await call("GET", LOGOUT, {
      cookies: [loggedIn()],
      headers: { "sec-fetch-site": site },
    });

    expect(response.status).toBe(403);
    expect(response.headers["Content-Type"]).toBe("text/html; charset=utf-8");
    expect(alertOf(response)).toEqual({
      title: "위젯 테스트 페이지",
      text: "이 주소는 위젯 테스트 페이지의 위젯에서 연다.",
    });
    expect(response.body).not.toContain(CLOSE_TAG);
    expect(cookieLinesOf(response)).toEqual([]);
    expect(widgetAdminStub.requests).toEqual([]);
  },
);

test.each([
  ["위젯이 연 창", { "sec-fetch-site": "same-origin" }],
  ["주소창에 적은 이동", { "sec-fetch-site": "none" }],
  ["Sec-Fetch-Site 를 보내지 않는 브라우저", {}],
])("%s 은 받아 로그아웃하며 운영자 로그인을 보지 않는다", async (_label, headers) => {
  const response = await call("GET", LOGOUT, {
    signedOut: true,
    cookies: [loggedIn()],
    headers,
  });

  expect(response.status).toBe(200);
  expect(alertOf(response)).toEqual(LOGGED_OUT_PAGE);
  expect(cookieLinesOf(response)).toEqual([clearedState("corp")]);
  expect(stub.requests).toEqual([]);
});

test.each([
  {
    title: "로그인 상태 쿠키가 없으면",
    path: LOGOUT,
    cookies: (): readonly Cookie[] => [],
  },
  {
    title: "서명이 틀리면",
    path: LOGOUT,
    cookies: (): readonly Cookie[] => [
      { name: "portal_login_corp", value: `${loggedIn().value}x` },
    ],
  },
  {
    title: "다른 항목의 쿠키 값을 옮겨 실으면",
    path: "/portal/logout/other",
    cookies: (): readonly Cookie[] => [{ name: "portal_login_other", value: loggedIn().value }],
  },
])(
  "$title 아무것도 바꾸지 않고 로그아웃할 로그인을 찾지 못했다를 보인다",
  async ({ path, cookies }) => {
    const response = await call("GET", path, { cookies: cookies() });

    expect(response.status).toBe(200);
    expect(alertOf(response)).toEqual({ title: "로그아웃할 로그인을 찾지 못했다", text: BACK });
    expect(response.body).not.toContain(CLOSE_TAG);
    expect(cookieLinesOf(response)).toEqual([]);
    expect(widgetAdminStub.requests).toEqual([]);
  },
);

test.each([
  ["끝난 로그인", () => endedLogin()],
  ["다른 운영자 계정이 남긴 로그인", () => loggedIn({ operatorName: "operator-lee" })],
])("%s 도 서명이 맞으면 지운다", async (_label, cookie) => {
  const response = await call("GET", LOGOUT, { cookies: [cookie()] });

  expect(cookieLinesOf(response)).toEqual([clearedState("corp")]);
  expect(alertOf(response)).toEqual(LOGGED_OUT_PAGE);
});

function withCorp(overrides: {
  readonly issuer?: string;
  readonly logout?: "local" | "login_server";
}): void {
  widgetAdminStub.setSites(STUB_SITES, [stubLoginServer({ name: "corp", ...overrides })]);
}

// 명세 "로그아웃"의 표 가운데 로그인 서버를 부르지 않는 네 줄. 그 뒤의 갈래(로그인 서버에서도 함께 로그아웃)는 `logout.test.ts` 가
// 본다.
test.each([
  {
    title: "항목을 받아 오지 못하면",
    arrange: () => void (widgetAdminStub.settings = { status: 500 }),
    page: { title: ONLY_HERE, text: `로그인 서버의 값을 받아 오지 못했다. ${BACK}` },
    closes: false,
  },
  {
    title: "그 이름의 항목이 없으면",
    arrange: () => {
      widgetAdminStub.setSites(STUB_SITES, []);
    },
    page: { title: ONLY_HERE, text: `로그인한 뒤에 로그인 서버의 설정이 바뀌었다. ${BACK}` },
    closes: false,
  },
  {
    title: "항목의 지문이 쿠키의 것과 다르면 방식보다 먼저",
    arrange: () => {
      withCorp({ issuer: "https://new.example/", logout: "login_server" });
    },
    page: { title: ONLY_HERE, text: `로그인한 뒤에 로그인 서버의 설정이 바뀌었다. ${BACK}` },
    closes: false,
  },
  {
    title: "로그아웃 방식이 local 이면",
    arrange: () => {
      withCorp({ logout: "local" });
    },
    page: LOGGED_OUT_PAGE,
    closes: true,
  },
])("새 창의 로그아웃은 $title 그 글을 보이고 쿠키는 지운다", async ({ arrange, page, closes }) => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  arrange();

  const response = await call("GET", LOGOUT, { cookies: [loggedIn()] });

  expect(response.status).toBe(200);
  expect(alertOf(response)).toEqual(page);
  expect(response.body.includes(CLOSE_TAG)).toBe(closes);
  expect(cookieLinesOf(response)).toEqual([clearedState("corp")]);
});

// 명세 Testing Decisions (다): 위젯 테스트 페이지에서만 로그아웃했다고 알린 창을 새로고침하면 쿠키 없이 같은 주소가 온다.
test("위젯 테스트 페이지에서만 로그아웃했다고 알린 뒤 같은 주소를 쿠키 없이 다시 부르면 로그아웃했다가 나오지 않는다", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  widgetAdminStub.settings = { status: 500 };

  const first = await call("GET", LOGOUT, { cookies: [loggedIn()] });
  const again = await call("GET", LOGOUT);

  expect(alertOf(first)).toEqual({
    title: ONLY_HERE,
    text: `로그인 서버의 값을 받아 오지 못했다. ${BACK}`,
  });
  expect(alertOf(again)).toEqual({ title: "로그아웃할 로그인을 찾지 못했다", text: BACK });
  expect(again.body).not.toContain(CLOSE_TAG);
});

test("로그아웃한 페이지의 주소는 누구에게나 로그아웃했다를 보이고 쿠키를 건드리지 않는다", async () => {
  const response = await call("GET", LOGOUT_DONE, {
    signedOut: true,
    cookies: [loggedIn()],
    headers: { "sec-fetch-site": "cross-site" },
  });

  expect(response.status).toBe(200);
  expect(alertOf(response)).toEqual(LOGGED_OUT_PAGE);
  expect(response.body).toContain(CLOSE_TAG);
  expect(cookieLinesOf(response)).toEqual([]);
  expect(widgetAdminStub.requests).toEqual([]);
});

test("새 창의 페이지는 CSP 를 달고 캐시되지 않으며 인라인 스크립트와 스타일이 없고 항목과 사람의 값을 싣지 않는다", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const responses = [
    await call("GET", LOGOUT, { cookies: [loggedIn()] }),
    await call("GET", LOGOUT),
    await call("GET", LOGOUT, { headers: { "sec-fetch-site": "cross-site" } }),
    await call("GET", LOGOUT_DONE),
  ];
  // 위젯 관리 서버와 로그인 서버의 답에 따라 갈리는 네 갈래: 받아 오지 못함, 설정이 바뀜, 로그아웃 주소를 모름, 알리지 않음.
  widgetAdminStub.settings = { status: 500 };
  responses.push(await call("GET", LOGOUT, { cookies: [loggedIn()] }));
  widgetAdminStub.setSites(STUB_SITES, []);
  responses.push(await call("GET", LOGOUT, { cookies: [loggedIn()] }));
  withCorp({ logout: "login_server" });
  const loginServer = loginServerFetch();
  const logOut = (): Promise<PortalResponse> => {
    const ctx = context({ oidc: createOidc({ fetch: loginServer.fetch }) });
    return call("GET", LOGOUT, { cookies: [loggedIn()] }, ctx);
  };
  loginServer.answer = connectionRefused;
  responses.push(await logOut());
  loginServer.answer = () => discoveryDocument("https://login.corp.example/");
  responses.push(await logOut());

  for (const response of responses) {
    expect(response.headers["Content-Security-Policy"]).toBe(CSP);
    expect(response.headers["Cache-Control"]).toBe("no-store");
    expect(response.headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(response.body).not.toMatch(/<style|\sstyle=|\son[a-z]+=|<script(?![^>]*\ssrc=)/u);
    for (const value of ["corp", "login.corp.example", SUBJECT, PERSON, OPERATOR_NAME]) {
      expect(response.body, value).not.toContain(value);
    }
  }
});

test("창을 닫는 스크립트는 정적 파일로 나간다", async () => {
  const response = await call("GET", "/portal/close-window.js");

  expect(response.status).toBe(200);
  expect(response.headers["Content-Type"]).toBe("text/javascript; charset=utf-8");
  expect(response.headers["Cache-Control"]).toBe("no-cache");
  expect(response.body).toBe(testAssets().closeScript.body);
});
