// 받아 온 로그인 서버 항목과 그 비밀 값을 푸는 법을 내주는 자리의 시험(portal-login-admin 티켓 05). 암호화하는 길이 낸 글을 위젯 관리
// 서버 대역에 그대로 두고, 요청마다 사이트를 여는 묶음에서 받아 푼다. 비밀 값과 개인 키는 시험이 만든 것이다.

import { createPrivateKey } from "node:crypto";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { ISSUER, judgeBasis, rsaKey, testAssets } from "../testing/fixtures.ts";
import {
  startWidgetAdminStub,
  stubLoginServer,
  stubSite,
  type WidgetAdminStub,
} from "../testing/widget-admin-stub.ts";
import { createAgentOs } from "./agent-os.ts";
import { createOidc } from "./oidc.ts";
import { type PortalContext, portalContext } from "./context.ts";
import { handle } from "./handler.ts";
import type { LoginServer } from "./login-server.ts";
import { type SecretSeal, secretSeal } from "./secret-seal.ts";
import { createSiteGate, type SiteGate } from "./site-gate.ts";
import { createWidgetAdmin } from "./widget-admin.ts";

const CLIENT_ID = "portal-test-page";
const SECRET = "s3cr3t-Value~with space!9f1c";
// 제한 시간을 넘기는 시험이 없다. PC 가 바빠 대역의 답이 늦어도 넘기지 않게 넉넉히 준다.
const TIMEOUT_MS = 30_000;

let stub: WidgetAdminStub;

beforeAll(async () => {
  stub = await startWidgetAdminStub();
});

afterAll(async () => {
  await stub.close();
});

afterEach(() => {
  stub.requests.splice(0);
  stub.setSites([]);
});

/** 그 대역에서 받는 새로 뜬 서버. 부를 때마다 같은 개인 키로 처음부터 다시 짓는다. */
function server(): PortalContext {
  const basis = judgeBasis();
  return portalContext(
    {
      config: {
        publicOrigin: "https://portal.example",
        agentOsUrl: "http://127.0.0.1:9",
        widgetAdminUrl: stub.url,
        adminUrl: "https://portal.example:8443",
        privateKeyPath: "쓰지 않는다",
        kid: basis.kid,
        host: "127.0.0.1",
        port: 8080,
      },
      privateKey: createPrivateKey(rsaKey().pkcs8),
      siteFile: basis.siteFile,
    },
    testAssets(),
    {
      agentOs: createAgentOs("http://127.0.0.1:9", 100),
      oidc: createOidc(),
      widgetAdmin: createWidgetAdmin(stub.url, TIMEOUT_MS),
      now: () => 0,
      newAnonymousId: () => "쓰지 않는다",
    },
  );
}

/** 암호화하는 길이 낸 글. 위젯 관리 서버가 저장할 때 부르는 그 길이다. */
async function sealedBy(context: PortalContext, secret: string): Promise<string> {
  const response = await handle(
    {
      method: "POST",
      path: "/internal/login-server-secret",
      query: "",
      headers: {},
      cookies: [],
      body: JSON.stringify({ issuer: ISSUER, client_id: CLIENT_ID, client_secret: secret }),
    },
    context,
  );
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

/** 대역에 "corp" 항목 하나와 그것을 고른 사이트를 놓는다. */
function stored(sealed: string, clientAuth: "basic" | "post" = "basic"): void {
  stub.setSites(
    [stubSite({ name: "demo", issuer: ISSUER, login_server: "corp" })],
    [
      stubLoginServer({
        name: "corp",
        issuer: ISSUER,
        client_id: CLIENT_ID,
        client_secret_sealed: sealed,
        client_auth: clientAuth,
      }),
    ],
  );
}

async function corpFrom(gate: SiteGate): Promise<LoginServer> {
  const answer = await gate.open();
  const found = answer.kind === "ok" ? answer.loginServers.get("corp") : undefined;
  if (found === undefined) {
    throw new Error("항목을 받지 못했다");
  }
  return found;
}

test("암호화하는 길이 낸 글이 든 항목은 값과 푸는 법을 함께 내주고, 같은 키로 새로 만든 서버에서도 원래 값이 나온다", async () => {
  const context = server();
  stored(await sealedBy(context, SECRET));

  const first = await corpFrom(context.sites);
  const again = await corpFrom(server().sites);

  const { openClientSecret, ...shown } = first;
  expect(shown).toEqual({
    name: "corp",
    method: "oidc",
    issuer: ISSUER,
    clientId: CLIENT_ID,
    clientAuth: "basic",
    subjectClaim: "sub",
    scopes: ["openid"],
    session: "fixed",
    sessionMinutes: 60,
    logout: "local",
  });
  expect(openClientSecret()).toBe(SECRET);
  expect(again.openClientSecret()).toBe(SECRET);
});

test("저장한 값을 바꾸면 다시 띄우지 않고 다음 요청에서 새 값을 읽는다", async () => {
  const context = server();
  stored(await sealedBy(context, SECRET));
  const before = await corpFrom(context.sites);

  stored(await sealedBy(context, "new-secret"), "post");
  const after = await corpFrom(context.sites);

  expect([before.clientAuth, before.openClientSecret()]).toEqual(["basic", SECRET]);
  expect([after.clientAuth, after.openClientSecret()]).toEqual(["post", "new-secret"]);
});

test("사이트를 여는 것만으로는 비밀 값을 풀지 않고, 쓰는 쪽이 부를 때 푼다", async () => {
  const real = secretSeal(createPrivateKey(rsaKey().pkcs8));
  let opened = 0;
  const counted: SecretSeal = {
    seal: real.seal,
    open: (sealed, binding) => {
      opened += 1;
      return real.open(sealed, binding);
    },
  };
  stored(real.seal(SECRET, { issuer: ISSUER, clientId: CLIENT_ID }));
  const gate = createSiteGate(createWidgetAdmin(stub.url, TIMEOUT_MS), judgeBasis(), counted);

  const corp = await corpFrom(gate);
  const beforeUse = opened;
  const secret = corp.openClientSecret();

  expect([beforeUse, secret, opened]).toEqual([0, SECRET, 1]);
});
