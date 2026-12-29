// "돌아온 요청"(portal-login 명세 "로그인 흐름"): 로그인 서버가 사람을 돌려보내는 `/portal/login/<항목>/callback`. 로그인 서버를
// 부르는 자리만 가짜 `fetch` 로 바꿔 끼워 진짜 `openid-client` 를 지난다. 갈래마다 낸 쿠키와 지운 쿠키, 보이는 글을 보고, 로그인
// 서버를 부르지 않아야 하는 갈래에서는 부르지 않은 것을 본다. 라이브러리가 시각(ID 토큰의 `exp`)을 실제 시계로 보므로 고정한 시계는 지금 시각에서 시작한다.

import { createPrivateKey } from "node:crypto";
import { afterAll, afterEach, expect, test, vi } from "vitest";
import {
  type AgentOsStub,
  COOKIE_AT,
  COOKIE_RT,
  OPERATOR_NAME,
  startAgentOsStub,
} from "../testing/agent-os-stub.ts";
import { codeExchange, idToken, signingKey } from "../testing/code-exchange.ts";
import { fileSite, judgeBasis, rsaKey, testAssets } from "../testing/fixtures.ts";
import {
  connectionRefused,
  discoveryDocument,
  type LoginServerAnswer,
  loginServerFetch,
  neverAnswers,
  type SentRequest,
} from "../testing/login-server-fetch.ts";
import {
  startWidgetAdminStub,
  type StubLoginServer,
  stubLoginServer,
  stubSite,
  type WidgetAdminStub,
} from "../testing/widget-admin-stub.ts";
import { createAgentOs } from "./agent-os.ts";
import type { PortalContext } from "./context.ts";
import { type Cookie, parseCookieHeader } from "./cookies.ts";
import { handle, type PortalResponse } from "./handler.ts";
import { loginCookies } from "./login-cookies.ts";
import { createOidc } from "./oidc.ts";
import { CLOSE_WINDOW_SCRIPT } from "./paths.ts";
import { secretSeal } from "./secret-seal.ts";
import { judgeSite } from "./site-check.ts";
import { createSiteGate } from "./site-gate.ts";
import { createWidgetAdmin } from "./widget-admin.ts";

const ORIGIN = "http://portal.localhost:8080";
const NOW_SECONDS = Math.floor(Date.now() / 1000);
const ISSUER = "https://login.corp.example/";
const CLIENT_ID = "corp-client";
const SECRET = "corp-client-secret-value";
const CALLBACK_PATH = "/portal/login/corp/callback";
const TIMEOUT_MS = 30_000;

const CODE = "authorization-code-value";
const STATE = "state-value-0001";
const NONCE = "nonce-value-0001";
const VERIFIER = "code-verifier-value-0123456789-0123456789-0123456789";

const KEY = signingKey();

const stub: AgentOsStub = await startAgentOsStub();
const widgetAdminStub: WidgetAdminStub = await startWidgetAdminStub();
const loginServer = loginServerFetch();

afterAll(async () => {
  await stub.close();
  await widgetAdminStub.close();
});

const privateKey = () => createPrivateKey(rsaKey().pkcs8);
const cookies = () => loginCookies(privateKey(), ORIGIN);

/** 저장해 둔 글을 제품의 암호화로 지은 로그인 서버 항목. */
function entry(overrides: Partial<StubLoginServer> = {}): StubLoginServer {
  const issuer = overrides.issuer ?? ISSUER;
  const clientId = overrides.client_id ?? CLIENT_ID;
  return stubLoginServer({
    name: "corp",
    ...overrides,
    issuer,
    client_id: clientId,
    client_secret_sealed: secretSeal(privateKey()).seal(SECRET, { issuer, clientId }),
  });
}

const CORP = entry();
const identity = (server: StubLoginServer) => ({
  name: server.name,
  issuer: server.issuer,
  clientId: server.client_id,
  subjectClaim: server.subject_claim,
});

/** 로그인 서버가 낼 ID 토큰의 값. 시험이 값을 바꿔 끼운다. */
function claims(overrides: Readonly<Record<string, unknown>> = {}): Record<string, unknown> {
  return {
    iss: ISSUER,
    sub: "user-1",
    aud: CLIENT_ID,
    iat: NOW_SECONDS,
    exp: NOW_SECONDS + 300,
    nonce: NONCE,
    name: "김직원",
    ...overrides,
  };
}

function loginServerIssues(overrides: Readonly<Record<string, unknown>> = {}): void {
  loginServer.answer = codeExchange({
    issuer: ISSUER,
    key: KEY,
    idToken: () => idToken(KEY, claims(overrides)),
  });
}

afterEach(() => {
  widgetAdminStub.requests.splice(0);
  widgetAdminStub.setSites([], [CORP]);
  loginServer.reset();
  vi.restoreAllMocks();
});

widgetAdminStub.setSites([], [CORP]);

interface Setup {
  readonly nowSeconds?: number;
  readonly timeoutMs?: number;
}

function context({ nowSeconds = NOW_SECONDS, timeoutMs = TIMEOUT_MS }: Setup = {}): PortalContext {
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
    loginCookies: cookies(),
    assets: testAssets(),
    agentOs: createAgentOs(stub.url, TIMEOUT_MS),
    oidc: createOidc({ fetch: loginServer.fetch, timeoutMs }),
    now: () => nowSeconds * 1000,
    newAnonymousId: () => "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
  };
}

/** "시작"이 낸 로그인 도중 쿠키. `server` 는 그때의 항목이다. */
function transaction(server: StubLoginServer = CORP): readonly Cookie[] {
  const line = cookies().transactionCookie({
    server: identity(server),
    operatorName: OPERATOR_NAME,
    state: STATE,
    nonce: NONCE,
    codeVerifier: VERIFIER,
    nowSeconds: NOW_SECONDS,
  });
  const [pair = ""] = line.split("; ");
  return parseCookieHeader(pair);
}

interface Return {
  readonly query?: string;
  readonly cookies?: readonly Cookie[];
}

function comeBack(
  { query = `?code=${CODE}&state=${STATE}`, cookies: sent = transaction() }: Return = {},
  ctx = context(),
): Promise<PortalResponse> {
  return handle({ method: "GET", path: CALLBACK_PATH, query, headers: {}, cookies: sent }, ctx);
}

function cookieLinesOf(response: PortalResponse): string[] {
  const header = response.headers["Set-Cookie"];
  return [...(header === undefined ? [] : [header]), ...(response.setCookies ?? [])];
}

/** 낸 로그인 상태 쿠키를 위젯 테스트 페이지가 읽는 모양으로 읽는다. */
function stateOf(response: PortalResponse, server: StubLoginServer = CORP) {
  const pairs = cookieLinesOf(response).map((line) => line.split("; ")[0] ?? "");
  return cookies().readState(parseCookieHeader(pairs.join("; ")), {
    server: identity(server),
    operatorName: OPERATOR_NAME,
    nowSeconds: NOW_SECONDS,
  });
}

test("로그인에 성공하면 로그인 상태 쿠키를 남기고 창이 닫히는 '로그인했다' 페이지를 낸다", async () => {
  loginServerIssues();

  const response = await comeBack();

  expect(response.status).toBe(200);
  expect(response.headers["Content-Type"]).toBe("text/html; charset=utf-8");
  expect(response.headers["Cache-Control"]).toBe("no-store");
  expect(response.headers["Referrer-Policy"]).toBe("no-referrer");
  expect(response.headers["Content-Security-Policy"]).toContain("script-src 'self'");
  expect(response.body).toContain("로그인했다");
  expect(response.body).toContain("이 창을 닫고 위젯 테스트 페이지로 돌아간다.");
  expect(response.body).toContain(`<script defer src="${CLOSE_WINDOW_SCRIPT}"></script>`);
  expect(stateOf(response)).toEqual({
    kind: "present",
    subject: "user-1",
    name: "김직원",
    endsAtSeconds: NOW_SECONDS + 3600,
  });
  expect(cookieLinesOf(response)).toEqual(
    expect.arrayContaining([
      cookies().clearedTransactionCookie("corp"),
      cookies().clearedDenialCookie("corp"),
    ]),
  );
  expect(cookieLinesOf(response)).toHaveLength(3);
});

// 갈래의 표(명세 "로그인 흐름"의 "돌아온 요청"). 위에서부터 처음 걸리는 줄에서 멈춘다.

const CLEARED_TRANSACTION = () => cookies().clearedTransactionCookie("corp");
const CLOSE_TAG = `<script defer src="${CLOSE_WINDOW_SCRIPT}"></script>`;

/** 갈래가 남긴 로그의 줄. 시험마다 새로 건다. */
function logged() {
  return vi.spyOn(console, "error").mockImplementation(() => {});
}

const tampered = (): readonly Cookie[] =>
  transaction().map(({ name, value }) => ({ name, value: `${value}x` }));

interface Branch {
  readonly when: string;
  readonly came?: () => Return;
  readonly ctx?: () => PortalContext;
  /** 로그인 도중 쿠키를 남기는가. `state` 가 다른 갈래만 남기고 나머지는 지운다. */
  readonly transaction?: "kept";
}

const INCOMPLETE: readonly Branch[] = [
  { when: "로그인 도중 쿠키가 없다", came: () => ({ cookies: [] }) },
  { when: "로그인 도중 쿠키의 서명이 틀렸다", came: () => ({ cookies: tampered() }) },
  {
    when: "로그인 도중 쿠키가 10분을 넘겼다",
    ctx: () => context({ nowSeconds: NOW_SECONDS + 600 }),
  },
  {
    when: "state 가 쿠키와 다르다",
    came: () => ({ query: `?code=${CODE}&state=other` }),
    transaction: "kept",
  },
  { when: "state 가 없다", came: () => ({ query: `?code=${CODE}` }), transaction: "kept" },
  { when: "code 도 error 도 없다", came: () => ({ query: `?state=${STATE}` }) },
];

test.each(INCOMPLETE)(
  "$when 면 로그인 서버를 부르지 않고 '로그인을 끝내지 못했다'를 보인다",
  async ({ came = () => ({}), ctx = context, transaction: kept }) => {
    loginServerIssues();
    const errors = logged();

    const response = await comeBack(came(), ctx());

    expect(response.status).toBe(200);
    expect(response.body).toContain("로그인을 끝내지 못했다");
    expect(response.body).toContain("이 창을 닫고 위젯의 로그인 단추를 다시 누른다.");
    expect(response.body).not.toContain(CLOSE_TAG);
    expect(cookieLinesOf(response)).toEqual(kept === "kept" ? [] : [CLEARED_TRANSACTION()]);
    expect(loginServer.requests).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  },
);

test("state 가 다른 요청이 먼저 와도 뒤에 온 맞는 요청은 끝까지 간다", async () => {
  loginServerIssues();

  const first = await comeBack({ query: `?code=${CODE}&state=other` });
  // 브라우저처럼, 앞 응답이 다시 낸 쿠키는 들고 가지 않는다.
  const replaced = cookieLinesOf(first).map((line) => line.split("=")[0]);
  const response = await comeBack({
    cookies: transaction().filter(({ name }) => !replaced.includes(name)),
  });

  expect(response.body).toContain("로그인했다");
});

test("로그인 서버가 오류를 돌려보내면 설명은 보이지 않고 '받아들이지 않았다'를 보인다", async () => {
  loginServerIssues();
  const errors = logged();

  const response = await comeBack({
    query: `?error=access_denied&error_description=hidden-description&state=${STATE}`,
  });

  expect(response.body).toContain("로그인 서버가 로그인을 받아들이지 않았다");
  expect(response.body).toContain(
    "이 계정으로 로그인할 수 있는지 로그인 서버의 관리자에게 묻는다.",
  );
  expect(response.body).not.toContain("hidden-description");
  expect(response.body).not.toContain("access_denied");
  expect(response.body).not.toContain(CLOSE_TAG);
  expect(cookieLinesOf(response)).toEqual([CLEARED_TRANSACTION()]);
  expect(loginServer.requests).toEqual([]);
  expect(errors).not.toHaveBeenCalled();
});

test("항목을 받아 오지 못하면 로그인 서버를 부르지 않는다", async () => {
  loginServerIssues();
  widgetAdminStub.settings = { status: 500 };
  const errors = logged();

  const response = await comeBack();

  expect(response.body).toContain("로그인 서버의 값을 받아 오지 못했다");
  expect(response.body).toContain("위젯 관리 서버가 답하지 않는다.");
  expect(cookieLinesOf(response)).toEqual([CLEARED_TRANSACTION()]);
  expect(loginServer.requests).toEqual([]);
  // 사이트의 값을 받는 쪽이 남기는 줄 말고는 없다.
  expect(errors.mock.calls.filter(([line]) => String(line).startsWith("로그인 서버"))).toEqual([]);
});

test.each([
  ["항목이 지워졌다", []],
  ["이름이 바뀌었다", [entry({ name: "corp2" })]],
  [
    "옛 이름으로 다른 항목이 등록되었다",
    [
      entry({ name: "corp2" }),
      entry({ issuer: "https://other.corp.example/", client_id: "other-client" }),
    ],
  ],
  ["로그인 서버 주소가 바뀌었다", [entry({ issuer: "https://other.corp.example/" })]],
  ["클라이언트 식별자가 바뀌었다", [entry({ client_id: "other-client" })]],
  ["식별자로 쓸 주장이 바뀌었다", [entry({ subject_claim: "employee_id" })]],
])(
  "로그인하는 동안 %s 면 아무것도 보내지 않고 '설정이 바뀌었다'를 보인다",
  async (_case, servers) => {
    loginServerIssues();
    widgetAdminStub.setSites([], servers);
    const errors = logged();

    const response = await comeBack();

    expect(response.body).toContain("로그인하는 동안 로그인 서버의 설정이 바뀌었다");
    expect(response.body).not.toContain(CLOSE_TAG);
    expect(cookieLinesOf(response)).toEqual([CLEARED_TRANSACTION()]);
    expect(loginServer.requests).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  },
);

test("지웠다가 같은 이름과 같은 세 값으로 다시 등록한 항목으로는 끝난다", async () => {
  loginServerIssues();
  widgetAdminStub.setSites([], [entry()]);

  const response = await comeBack();

  expect(response.body).toContain("로그인했다");
});

test("비밀 값과 유지 시간만 바꿨으면 새 값으로 끝낸다", async () => {
  loginServerIssues();
  const changed = secretSeal(privateKey()).seal("new-secret-value", {
    issuer: ISSUER,
    clientId: CLIENT_ID,
  });
  widgetAdminStub.setSites([], [{ ...CORP, client_secret_sealed: changed, session_minutes: 5 }]);

  const response = await comeBack();

  expect(stateOf(response)).toMatchObject({ endsAtSeconds: NOW_SECONDS + 300 });
  expect(credentialsOf(tokenRequest())).toEqual([CLIENT_ID, "new-secret-value"]);
});

test("비밀 값을 풀지 못하면 로그인 서버를 부르지 않고 다시 넣으라고 보인다", async () => {
  loginServerIssues();
  widgetAdminStub.setSites([], [{ ...CORP, client_secret_sealed: "sealed" }]);
  const errors = logged();

  const response = await comeBack();

  expect(response.body).toContain("이 로그인 서버의 비밀 값을 다시 넣어야 한다");
  expect(cookieLinesOf(response)).toEqual([CLEARED_TRANSACTION()]);
  expect(loginServer.requests).toEqual([]);
  expect(errors.mock.calls).toEqual([["로그인 서버 corp: 비밀 값을 풀지 못했다"]]);
});

/** 설정 문서, 토큰 끝점, 공개 키 가운데 하나만 다르게 답하는 로그인 서버. 나머지는 맞는 답이다. */
function broken(
  at: "openid-configuration" | "token" | "jwks",
  answer: LoginServerAnswer,
  overrides: Readonly<Record<string, unknown>> = {},
): void {
  loginServerIssues(overrides);
  const right = loginServer.answer;
  loginServer.answer = (url, signal, sent) =>
    url.endsWith(at) ? answer(url, signal, sent) : right(url, signal, sent);
}

const down = () => new Response("down", { status: 503 });

test.each([
  [
    "설정 문서에 연결하지 못한다",
    () => {
      broken("openid-configuration", connectionRefused);
    },
    context,
  ],
  [
    "토큰 끝점이 5xx 를 답한다",
    () => {
      broken("token", down);
    },
    context,
  ],
  [
    "토큰 끝점이 제한 시간 안에 답하지 않는다",
    () => {
      broken("token", neverAnswers);
    },
    () => context({ timeoutMs: 300 }),
  ],
  [
    "공개 키를 받지 못한다",
    () => {
      broken("jwks", connectionRefused);
    },
    context,
  ],
])("%s 면 '응답하지 않는다'를 보인다", async (_case, arrange, ctx) => {
  arrange();
  const errors = logged();

  const response = await comeBack({}, ctx());

  expect(response.body).toContain("로그인 서버가 응답하지 않는다");
  expect(response.body).not.toContain(CLOSE_TAG);
  expect(cookieLinesOf(response)).toEqual([CLEARED_TRANSACTION()]);
  expect(errors.mock.calls).toEqual([["로그인 서버 corp: 로그인을 확인하는 중에 답하지 않았다"]]);
});

const otherKey = signingKey();

function signedBy(key: typeof KEY, overrides: Readonly<Record<string, unknown>>): void {
  loginServer.answer = codeExchange({
    issuer: ISSUER,
    key: KEY,
    idToken: () => idToken(key, claims(overrides)),
  });
}

test.each([
  [
    "ID 토큰의 서명이 틀렸다",
    () => {
      signedBy(otherKey, {});
    },
  ],
  [
    "ID 토큰의 nonce 가 다르다",
    () => {
      loginServerIssues({ nonce: "other-nonce" });
    },
  ],
  [
    "ID 토큰의 발급자가 다르다",
    () => {
      loginServerIssues({ iss: "https://evil.example/" });
    },
  ],
  [
    "ID 토큰의 대상이 다르다",
    () => {
      loginServerIssues({ aud: "other-client" });
    },
  ],
  [
    "ID 토큰이 끝났다",
    () => {
      loginServerIssues({ exp: NOW_SECONDS - 120 });
    },
  ],
  [
    "sub 가 없다",
    () => {
      loginServerIssues({ sub: undefined });
    },
  ],
  [
    "토큰 끝점이 코드를 거절한다",
    () => {
      broken("token", () => Response.json({ error: "invalid_grant" }, { status: 400 }));
    },
  ],
  [
    "설정 문서의 발급자가 글자까지 같지 않다",
    () => {
      // ID 토큰도 그 문서의 발급자를 적어, 문서와 항목의 글자를 견주지 않으면 로그인이 된다.
      const issuer = "https://login.corp.example";
      broken("openid-configuration", () => discoveryDocument(issuer), { iss: issuer });
    },
  ],
])("%s 면 로그인 상태를 만들지 않고 '확인하지 못했다'를 보인다", async (_case, arrange) => {
  arrange();
  const errors = logged();

  const response = await comeBack();

  expect(response.body).toContain("로그인 서버의 답을 확인하지 못했다");
  expect(response.body).not.toContain(CLOSE_TAG);
  expect(cookieLinesOf(response)).toEqual([CLEARED_TRANSACTION()]);
  expect(errors.mock.calls).toEqual([["로그인 서버 corp: 로그인의 답을 확인하지 못했다"]]);
});

// 토큰 끝점에 보내는 값

function tokenRequest(): SentRequest {
  const sent = loginServer.sent.find(({ url }) => url.endsWith("/token"));
  if (sent === undefined) {
    throw new Error("토큰 끝점을 부르지 않았다");
  }
  return sent;
}

/** `Authorization: Basic` 의 두 값. OAuth 는 각각을 폼 인코딩해 잇는다(RFC 6749 2.3.1). */
function credentialsOf({ headers }: SentRequest): string[] {
  const [scheme, encoded = ""] = (headers["authorization"] ?? "").split(" ");
  expect(scheme).toBe("Basic");
  return Buffer.from(encoded, "base64")
    .toString("utf8")
    .split(":")
    .map((part) => decodeURIComponent(part));
}

test("코드와 확인값과 돌아올 주소를 비밀 값과 함께 머리로 보낸다", async () => {
  loginServerIssues();

  await comeBack();

  const sent = tokenRequest();
  const form = new URLSearchParams(sent.body);
  expect(sent.method).toBe("POST");
  expect(form.get("grant_type")).toBe("authorization_code");
  expect(form.get("code")).toBe(CODE);
  expect(form.get("code_verifier")).toBe(VERIFIER);
  expect(form.get("redirect_uri")).toBe(`${ORIGIN}${CALLBACK_PATH}`);
  expect(form.get("client_secret")).toBeNull();
  expect(credentialsOf(sent)).toEqual([CLIENT_ID, SECRET]);
});

test("항목이 본문에 넣는 방식이면 비밀 값을 본문에 보낸다", async () => {
  loginServerIssues();
  widgetAdminStub.setSites([], [{ ...CORP, client_auth: "post" }]);

  const response = await comeBack();

  const sent = tokenRequest();
  const form = new URLSearchParams(sent.body);
  expect(response.body).toContain("로그인했다");
  expect(sent.headers["authorization"]).toBeUndefined();
  expect(form.get("client_id")).toBe(CLIENT_ID);
  expect(form.get("client_secret")).toBe(SECRET);
});

// 끝나는 시각

test("ID 토큰에 맞추는 항목은 ID 토큰이 끝나는 시각을 그대로 쓴다", async () => {
  const server: StubLoginServer = { ...CORP, session: "id_token", session_minutes: null };
  widgetAdminStub.setSites([], [server]);
  loginServerIssues({ exp: NOW_SECONDS + 120 });

  const response = await comeBack();

  expect(stateOf(response)).toMatchObject({ kind: "present", endsAtSeconds: NOW_SECONDS + 120 });
});

// 식별자와 이름

/** 식별자로 `employee_id` 주장을 쓰는 항목으로 돌아온 요청. `sub` 는 라이브러리가 글만 받아 늘 글이다. */
async function withEmployeeId(employeeId: unknown, extra: Record<string, unknown> = {}) {
  const server = entry({ subject_claim: "employee_id" });
  widgetAdminStub.setSites([], [server]);
  loginServerIssues({ employee_id: employeeId, ...extra });
  const response = await comeBack({ cookies: transaction(server) });
  return { response, state: stateOf(response, server) };
}

test.each([
  ["글은 그대로 쓴다", " Emp-01 ", " Emp-01 "],
  ["정수는 십진 글자로 쓴다", 42, "42"],
  ["| 가 든 값도 받는다", "google-oauth2|123", "google-oauth2|123"],
  ["255자까지 받는다", "😀".repeat(255), "😀".repeat(255)],
])("식별자: %s", async (_case, claim, subject) => {
  const { state } = await withEmployeeId(claim);

  expect(state).toMatchObject({ kind: "present", subject });
});

test.each([
  ["주장이 없다", undefined, "subject-missing"],
  ["빈 글이다", "", "subject-missing"],
  ["글도 정수도 아니다", true, "subject-missing"],
  ["소수다", 1.5, "subject-missing"],
  ["anon- 으로 시작한다", "anon-1234", "subject-anonymous"],
  ["255자를 넘는다", "a".repeat(256), "subject-invalid"],
  ["제어 문자가 들었다", "emp\n1", "subject-invalid"],
  ["짝 없는 서로게이트가 들었다", "emp\uD800", "subject-invalid"],
  ["정확히 읽지 못하는 큰 정수다", 2 ** 60, "subject-invalid"],
] as const)("식별자가 %s 면 거절 표시를 남기고 창이 닫힌다", async (_case, claim, reason) => {
  const errors = logged();

  const { response, state } = await withEmployeeId(claim);

  expect(response.body).toContain("로그인하지 못했다");
  expect(response.body).toContain("까닭은 위젯에 보인다.");
  expect(response.body).toContain(CLOSE_TAG);
  expect(state).toEqual({ kind: "none" });
  expect(cookieLinesOf(response)).toEqual([
    CLEARED_TRANSACTION(),
    cookies().denialCookie("corp", reason),
  ]);
  expect(errors.mock.calls).toEqual([[`로그인 서버 corp: 식별자를 얻지 못했다(${reason})`]]);
});

test.each([
  ["name 이 있으면 그것을 쓴다", { name: "김직원", preferred_username: "kim" }, "김직원"],
  [
    "name 이 없으면 preferred_username 을 쓴다",
    { name: undefined, preferred_username: "kim" },
    "kim",
  ],
  ["둘 다 없으면 로그인됨이다", { name: undefined }, "로그인됨"],
  ["공백뿐이거나 글이 아니면 다음 것을 본다", { name: "  ", preferred_username: 7 }, "로그인됨"],
  ["줄바꿈과 제어 문자를 뗀다", { name: "김\n직\u0007원\u2028" }, "김직원"],
  ["64자에서 자른다", { name: `${"가".repeat(63)}😀나` }, `${"가".repeat(63)}😀`],
])("이름: %s", async (_case, extra, name) => {
  loginServerIssues(extra);

  const response = await comeBack();

  expect(stateOf(response)).toMatchObject({ kind: "present", name });
});

// 끝에서 끝까지: 거절 표시가 위젯에 까닭의 문장으로 보인다

test.each([
  [undefined, "로그인 서버가 이 계정의 식별자를 알려 주지 않아 로그인할 수 없습니다."],
  ["anon-1", "이 계정의 식별자는 쓸 수 없는 글자로 시작해 로그인할 수 없습니다."],
  ["a\tb", "이 계정의 식별자가 너무 길거나 쓸 수 없는 글자가 들어 있어 로그인할 수 없습니다."],
])("거절한 식별자(%s)는 다음 토큰 요청에서 까닭의 문장이 된다", async (claim, message) => {
  logged();
  const server = entry({ subject_claim: "employee_id" });
  const site = stubSite({
    name: "mixed",
    issuer: fileSite().issuer,
    assurance: "both",
    login_server: "corp",
  });
  widgetAdminStub.setSites([site], [server]);
  loginServerIssues({ employee_id: claim });
  const { response } = await withEmployeeId(claim);
  widgetAdminStub.setSites([site], [server]);
  const denial = cookieLinesOf(response).map((line) => line.split("; ")[0] ?? "");

  const token = await handle(
    {
      method: "POST",
      path: "/portal/sites/mixed/token",
      query: "",
      headers: { origin: ORIGIN, "sec-fetch-site": "same-origin" },
      cookies: [
        { name: COOKIE_AT, value: "at-value" },
        { name: COOKIE_RT, value: "rt-value" },
        ...parseCookieHeader(denial.join("; ")),
      ],
    },
    context(),
  );

  expect(JSON.parse(token.body)).toMatchObject({ status: "denied", message });
});

// 주소와 메서드

test("GET 이 아니면 405 이고 쿠키를 건드리지 않는다", async () => {
  const response = await handle(
    { method: "POST", path: CALLBACK_PATH, query: "", headers: {}, cookies: transaction() },
    context(),
  );

  expect(response.status).toBe(405);
  expect(response.headers["Allow"]).toBe("GET");
  expect(cookieLinesOf(response)).toEqual([]);
});

test("항목 이름의 꼴이 아닌 주소는 404 이고 Set-Cookie 를 싣지 않는다", async () => {
  const response = await handle(
    {
      method: "GET",
      path: "/portal/login/Corp_1/callback",
      query: `?code=${CODE}&state=${STATE}`,
      headers: {},
      cookies: transaction(),
    },
    context(),
  );

  expect(response.status).toBe(404);
  expect(cookieLinesOf(response)).toEqual([]);
  expect([widgetAdminStub.requests, loginServer.requests]).toEqual([[], []]);
});
