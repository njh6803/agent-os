// 로그인 서버의 비밀 값을 암호화하는 길(`POST /internal/login-server-secret`)과 항목의 상태를 답하는 길
// (`POST /internal/login-server-states`). portal-login-admin 티켓 01. 사이트가 열리는지 묻는 길과 같은 자리이고 같은 거절을 한다.
// 두 길은 Agent OS 도 위젯 관리 서버도 부르지 않아 대역 서버 없이 처리기만 부른다. 비밀 값과 개인 키는 시험이 만든 것이다.

import { createDecipheriv, createPrivateKey, hkdfSync } from "node:crypto";
import { afterEach, expect, test, vi } from "vitest";
import { judgeBasis, rsaKey, testAssets } from "../testing/fixtures.ts";
import { createAgentOs } from "./agent-os.ts";
import { createOidc } from "./oidc.ts";
import { type PortalContext, portalContext } from "./context.ts";
import { handle, type PortalResponse } from "./handler.ts";
import { MAX_ASKED_LOGIN_SERVERS } from "./login-server-internal.ts";
import { createWidgetAdmin } from "./widget-admin.ts";

const SECRET_PATH = "/internal/login-server-secret";
const STATES_PATH = "/internal/login-server-states";
const PUBLIC_ORIGIN = "https://portal.example";
const ISSUER = "https://login.corp.example/realms/corp";
const CLIENT_ID = "portal-test-page";
/** 로그와 답에서 찾을 비밀 값. 다른 글에 우연히 들 수 없는 글자다. */
const SECRET = "s3cr3t-Value~with space!9f1c";
const ADDRESSES = {
  login: "https://portal.example/portal/login/{name}",
  logout: "https://portal.example/portal/logout/{name}",
  login_callback: "https://portal.example/portal/login/{name}/callback",
  logout_done: "https://portal.example/portal/logout/{name}/done",
};

afterEach(() => {
  vi.restoreAllMocks();
});

/** 그 개인 키로 새로 뜬 서버. 부를 때마다 처음부터 다시 짓는다. */
function server(privateKeyPem: string = rsaKey().pkcs8): PortalContext {
  const basis = judgeBasis();
  return portalContext(
    {
      config: {
        publicOrigin: PUBLIC_ORIGIN,
        agentOsUrl: "http://127.0.0.1:9",
        widgetAdminUrl: "http://127.0.0.1:9",
        adminUrl: "https://portal.example:8443",
        privateKeyPath: "쓰지 않는다",
        kid: basis.kid,
        host: "127.0.0.1",
        port: 8080,
      },
      privateKey: createPrivateKey(privateKeyPem),
      siteFile: basis.siteFile,
    },
    testAssets(),
    {
      agentOs: createAgentOs("http://127.0.0.1:9", 100),
      oidc: createOidc(),
      widgetAdmin: createWidgetAdmin("http://127.0.0.1:9", 100),
      now: () => 0,
      newAnonymousId: () => "쓰지 않는다",
    },
  );
}

function send(
  context: PortalContext,
  method: string,
  path: string,
  body: string,
  headers: Record<string, string> = {},
): Promise<PortalResponse> {
  return handle({ method, path, query: "", headers, cookies: [], body }, context);
}

function secretBody(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    issuer: ISSUER,
    client_id: CLIENT_ID,
    client_secret: SECRET,
    ...overrides,
  });
}

function sealedOf(response: PortalResponse): string {
  const answer: unknown = JSON.parse(response.body);
  if (
    typeof answer !== "object" ||
    answer === null ||
    !("client_secret_sealed" in answer) ||
    typeof answer.client_secret_sealed !== "string"
  ) {
    throw new Error(`암호화한 글이 없다: ${response.body}`);
  }
  return answer.client_secret_sealed;
}

async function sealedBy(
  context: PortalContext,
  overrides: Record<string, unknown> = {},
): Promise<string> {
  return sealedOf(await send(context, "POST", SECRET_PATH, secretBody(overrides)));
}

interface Entry {
  readonly name: string;
  readonly issuer: string;
  readonly client_id: string;
  readonly client_secret_sealed: string;
}

function entry(name: string, sealed: string, overrides: Partial<Entry> = {}): Entry {
  return {
    name,
    issuer: ISSUER,
    client_id: CLIENT_ID,
    client_secret_sealed: sealed,
    ...overrides,
  };
}

async function statesOf(context: PortalContext, ...entries: readonly Entry[]): Promise<unknown> {
  const response = await send(
    context,
    "POST",
    STATES_PATH,
    JSON.stringify({ login_servers: entries }),
  );
  expect(response.status).toBe(200);
  return JSON.parse(response.body);
}

test("암호화하는 길은 v1. 으로 시작하는 글 하나를 답하고 그 글은 푸는 함수가 원래 값으로 푼다", async () => {
  const context = server();

  const response = await send(context, "POST", SECRET_PATH, secretBody());

  expect(response.status).toBe(200);
  expect(response.headers["Content-Type"]).toBe("application/json");
  expect(response.headers["Cache-Control"]).toBe("no-store");
  const sealed = sealedOf(response);
  expect(JSON.parse(response.body)).toEqual({ client_secret_sealed: sealed });
  expect(sealed).toMatch(/^v1\.[A-Za-z0-9_-]+$/u);
  expect(context.secretSeal.open(sealed, { issuer: ISSUER, clientId: CLIENT_ID })).toBe(SECRET);
});

// 왕복 시험은 `seal` 과 `open` 이 함께 바뀌면 초록이다. 저장한 글은 판을 넘어 남으므로, 명세 "비밀 값의 암호화"의 방식을
// 여기서 따로 짜 풀어 본다. 방식이 조용히 바뀌면 저장해 둔 비밀 값을 모두 다시 넣어야 한다.
test("암호화한 글은 명세의 방식을 따로 짠 풀기로도 원래 값이다", async () => {
  const sealed = await sealedBy(server());
  const material = createPrivateKey(rsaKey().pkcs8).export({ type: "pkcs8", format: "der" });
  const purpose = "agent-os/portal/login-server-secret/v1";
  const key = Buffer.from(hkdfSync("sha256", material, new Uint8Array(0), purpose, 32));
  const bytes = Buffer.from(sealed.slice("v1.".length), "base64url");

  const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12), {
    authTagLength: 16,
  });
  decipher.setAAD(Buffer.from(JSON.stringify(["v1", ISSUER, CLIENT_ID]), "utf8"));
  decipher.setAuthTag(bytes.subarray(-16));
  const opened = Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]);

  expect(opened.toString("utf8")).toBe(SECRET);
});

test("같은 값을 두 번 암호화하면 글이 다르다", async () => {
  const context = server();

  expect(await sealedBy(context)).not.toBe(await sealedBy(context));
});

test("같은 키로 새로 뜬 서버도 앞서 암호화한 글을 푼다", async () => {
  const sealed = await sealedBy(server());
  const restarted = server();

  expect(restarted.secretSeal.open(sealed, { issuer: ISSUER, clientId: CLIENT_ID })).toBe(SECRET);
  expect(await statesOf(restarted, entry("corp", sealed))).toEqual({
    unreadable: [],
    addresses: ADDRESSES,
  });
});

test("같은 키를 PKCS#1 이나 다른 줄 끝으로 적은 파일에서도 같은 열쇠가 난다", async () => {
  const { pkcs8, pkcs1 } = rsaKey();
  const sealed = await sealedBy(server(pkcs8));

  for (const [written, pem] of Object.entries({
    pkcs1,
    "pkcs8 CRLF": pkcs8.replaceAll("\n", "\r\n"),
    "pkcs1 CRLF": pkcs1.replaceAll("\n", "\r\n"),
  })) {
    expect(
      server(pem).secretSeal.open(sealed, { issuer: ISSUER, clientId: CLIENT_ID }),
      written,
    ).toBe(SECRET);
  }
});

test("상태의 길은 항목이 없어도 공개 주소로 지은 등록할 주소의 틀 넷을 답하고 캐시하지 않는다", async () => {
  const response = await send(server(), "POST", STATES_PATH, '{"login_servers":[]}');

  expect(response.status).toBe(200);
  expect(response.headers["Content-Type"]).toBe("application/json");
  expect(response.headers["Cache-Control"]).toBe("no-store");
  expect(JSON.parse(response.body)).toEqual({ unreadable: [], addresses: ADDRESSES });
});

test("상태의 길은 발급자나 클라이언트 식별자가 다르거나 글이 망가진 항목의 이름만 풀리지 않는다고 답한다", async () => {
  const context = server();
  const sealed = await sealedBy(context);

  expect(
    await statesOf(
      context,
      entry("fine", sealed),
      entry("moved-issuer", sealed, { issuer: `${ISSUER}/` }),
      entry("other-client", sealed, { client_id: `${CLIENT_ID}2` }),
      entry("cut", sealed.slice(0, -4)),
      entry("headless", sealed.slice("v1.".length)),
      entry("unknown-head", `v2.${sealed.slice("v1.".length)}`),
      entry("only-head", "v1."),
      entry("not-sealed", SECRET),
      entry("empty", ""),
      entry("also-fine", await sealedBy(context)),
    ),
  ).toEqual({
    unreadable: [
      "moved-issuer",
      "other-client",
      "cut",
      "headless",
      "unknown-head",
      "only-head",
      "not-sealed",
      "empty",
    ],
    addresses: ADDRESSES,
  });
});

test("다른 키로 뜬 서버는 앞서 암호화한 글을 풀리지 않는다고 답한다", async () => {
  const sealed = await sealedBy(server());
  const rekeyed = server(rsaKey(1).pkcs8);

  expect(rekeyed.secretSeal.open(sealed, { issuer: ISSUER, clientId: CLIENT_ID })).toBeUndefined();
  expect(await statesOf(rekeyed, entry("corp", sealed))).toEqual({
    unreadable: ["corp"],
    addresses: ADDRESSES,
  });
});

test("발급자와 클라이언트 식별자의 경계만 다른 짝으로는 풀리지 않는다", async () => {
  const context = server();
  const sealed = await sealedBy(context, { issuer: "https://a.test/x", client_id: "yz" });

  expect(
    await statesOf(
      context,
      entry("same", sealed, { issuer: "https://a.test/x", client_id: "yz" }),
      entry("shifted", sealed, { issuer: "https://a.test/xy", client_id: "z" }),
    ),
  ).toEqual({ unreadable: ["shifted"], addresses: ADDRESSES });
});

const PATHS = {
  [SECRET_PATH]: secretBody(),
  [STATES_PATH]: '{"login_servers":[]}',
};

test("두 길은 브라우저의 머리가 하나라도 있으면 메서드나 본문과 상관없이 403 이다", async () => {
  const context = server();
  const browserHeaders: readonly Record<string, string>[] = [
    { "sec-fetch-site": "same-origin" },
    { "sec-fetch-site": "cross-site" },
    { origin: PUBLIC_ORIGIN },
    { origin: "null" },
  ];

  for (const [path, body] of Object.entries(PATHS)) {
    for (const headers of browserHeaders) {
      const response = await send(context, "POST", path, body, headers);

      expect(response.status, `${path} ${JSON.stringify(headers)}`).toBe(403);
      expect(response.body).toBe("허용하지 않는 출처입니다.");
    }
    const [headers] = browserHeaders;
    expect((await send(context, "GET", path, "", headers)).status, path).toBe(403);
    expect((await send(context, "POST", path, "꼴이 아니다", headers)).status, path).toBe(403);
  }
});

test("두 길은 POST 만 받는다", async () => {
  const context = server();

  for (const [path, body] of Object.entries(PATHS)) {
    for (const method of ["GET", "PUT", "DELETE"]) {
      const response = await send(context, method, path, body);

      expect(response.status, `${method} ${path}`).toBe(405);
      expect(response.headers["Allow"]).toBe("POST");
    }
  }
});

test("암호화하는 길은 꼴이 맞지 않는 본문을 400 으로 거절하고 받은 값을 되돌려 싣지 않는다", async () => {
  const context = server();
  const bodies = [
    "",
    "JSON 이 아니다",
    `"${SECRET}"`,
    "[]",
    "null",
    "{}",
    secretBody({ issuer: undefined }),
    secretBody({ client_id: 7 }),
    secretBody({ client_secret: undefined }),
    secretBody({ client_secret: [SECRET] }),
    secretBody().slice(0, -1),
  ];

  for (const body of bodies) {
    const response = await send(context, "POST", SECRET_PATH, body);

    expect(response.status, body).toBe(400);
    expect(response.body, body).not.toContain(SECRET);
  }
});

test("상태의 길은 꼴이 맞지 않는 본문을 400 으로 거절한다", async () => {
  const context = server();
  const bodies = [
    "",
    "JSON 이 아니다",
    "[]",
    "{}",
    '{"login_servers":"목록이 아니다"}',
    '{"login_servers":[1]}',
    '{"login_servers":[{"name":"corp","issuer":"https://a.test","client_id":"x"}]}',
    JSON.stringify({ login_servers: [{ ...entry("corp", "v1.x"), name: 1 }] }),
    JSON.stringify({ login_servers: [{ ...entry("corp", "v1.x"), issuer: null }] }),
    JSON.stringify({ login_servers: [{ ...entry("corp", "v1.x"), client_id: ["x"] }] }),
  ];

  for (const body of bodies) {
    expect((await send(context, "POST", STATES_PATH, body)).status, body).toBe(400);
  }
});

test("상태의 길은 항목을 1,000개까지 받고 하나를 더 받으면 400 이다", async () => {
  const context = server();
  const body = (count: number): string =>
    JSON.stringify({
      login_servers: Array.from({ length: count }, (_unused, index) =>
        entry(`corp-${String(index)}`, "v1.x"),
      ),
    });

  expect(MAX_ASKED_LOGIN_SERVERS).toBe(1000);
  expect((await send(context, "POST", STATES_PATH, body(1000))).status).toBe(200);
  expect((await send(context, "POST", STATES_PATH, body(1001))).status).toBe(400);
});

test("거절한 답과 성공한 답과 로그 어디에도 넣은 비밀 값이 없고, 풀리지 않는 값이 있어도 로그에 줄이 남지 않는다", async () => {
  const logged: string[] = [];
  for (const method of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      logged.push(args.map(String).join(" "));
    });
  }
  for (const stream of [process.stdout, process.stderr]) {
    vi.spyOn(stream, "write").mockImplementation((chunk: unknown) => {
      logged.push(String(chunk));
      return true;
    });
  }
  const context = server();
  const sealed = await sealedBy(context);
  const answers = [
    await send(context, "POST", SECRET_PATH, secretBody()),
    await send(context, "POST", SECRET_PATH, secretBody(), { origin: PUBLIC_ORIGIN }),
    await send(context, "GET", SECRET_PATH, secretBody()),
    await send(context, "POST", SECRET_PATH, secretBody({ client_id: 7 })),
    await send(
      context,
      "POST",
      STATES_PATH,
      JSON.stringify({
        login_servers: [entry("fine", sealed), entry("broken", sealed.slice(0, -4))],
      }),
    ),
  ];
  const holds = (texts: readonly string[]): boolean => texts.some((text) => text.includes(SECRET));

  expect(holds(answers.map((answer) => JSON.stringify(answer)))).toBe(false);
  expect(logged).toEqual([]);

  // 양성 대조. 같은 찾기가 일부러 남긴 값은 찾아낸다.
  console.error(`일부러 남긴다: ${SECRET}`);
  expect(holds(logged)).toBe(true);
  logged.splice(0);
  process.stderr.write(`일부러 남긴다: ${SECRET}`);
  expect(holds(logged)).toBe(true);
  expect(holds([JSON.stringify({ body: SECRET })])).toBe(true);
});
