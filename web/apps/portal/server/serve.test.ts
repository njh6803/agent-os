// `node:http` 겉. 요청을 값으로 옮기는 일과 응답 값을 쓰는 일, 처리기가 던졌을 때의 500 을 실제 소켓으로 본다. 전역 `fetch` 는
// 쓰지 않고 `node:http` 의 `request` 로 부른다.

import { mkdtempSync, writeFileSync } from "node:fs";
import { request, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { OUTSIDE } from "../testing/container-network.ts";
import { ISSUER, testAssets, writeSetup } from "../testing/fixtures.ts";
import { type PortalContext, portalContext } from "./context.ts";
import { handle, type PortalRequest, type PortalResponse } from "./handler.ts";
import { loadPortal } from "./load.ts";
import { createOidc } from "./oidc.ts";
import { listen, MAX_BODY_BYTES } from "./serve.ts";

const servers: Server[] = [];

afterEach(() => {
  vi.restoreAllMocks();
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    server.close();
  }
});

/** 동기 처리기도 받는다. 던지는 처리기는 `async` 로 감싸 거부로 바꾼다(실제 처리기는 늘 비동기다). */
async function start(
  handler: (request: PortalRequest) => PortalResponse | Promise<PortalResponse>,
): Promise<number> {
  const server = await listen(
    (incoming) => Promise.resolve().then(() => handler(incoming)),
    "127.0.0.1",
    0,
  );
  servers.push(server);
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("포트를 알 수 없다");
  }
  return address.port;
}

interface Answer {
  readonly status: number;
  readonly headers: Record<string, string | string[] | undefined>;
  readonly body: string;
}

function send(
  port: number,
  method: string,
  path: string,
  headers: Record<string, string> = {},
  body = "",
): Promise<Answer> {
  return new Promise((resolve, reject) => {
    const outgoing = request({ host: "127.0.0.1", port, method, path, headers }, (incoming) => {
      const chunks: Buffer[] = [];
      incoming.on("data", (chunk: Buffer) => chunks.push(chunk));
      incoming.on("end", () => {
        resolve({
          status: incoming.statusCode ?? 0,
          headers: incoming.headers,
          body: Buffer.concat(chunks).toString("utf-8"),
        });
      });
    });
    outgoing.on("error", reject);
    // 응답이 오지 않으면(처리기의 예외가 소켓을 그냥 둔 경우) 시험의 시간 제한까지 기다리지 않고 바로 실패한다.
    outgoing.setTimeout(5000, () => {
      outgoing.destroy(new Error("응답이 없다"));
    });
    // 큰 본문을 보내는 도중 서버가 413 을 쓰고 소켓을 닫을 수 있어 쓰기 오류는 응답으로 가린다(응답이 오면 아래가 풀린다).
    outgoing.end(body);
  });
}

test("처리기가 낸 상태와 헤더와 본문을 그대로 쓴다", async () => {
  const port = await start(() => ({
    status: 418,
    headers: { "Content-Type": "text/plain; charset=utf-8", "X-Test": "yes" },
    body: "찻주전자",
  }));

  const answer = await send(port, "GET", "/anything");

  expect(answer.status).toBe(418);
  expect(answer.headers["x-test"]).toBe("yes");
  expect(answer.body).toBe("찻주전자");
});

test("요청을 메서드와 질의를 뗀 경로와 소문자 헤더와 쿠키로 옮긴다", async () => {
  const seen: PortalRequest[] = [];
  const port = await start((incoming) => {
    seen.push(incoming);
    return { status: 204, headers: {}, body: "" };
  });

  await send(port, "POST", "/portal/sites/demo/token?x=1", {
    Origin: "http://portal.localhost:8080",
    Cookie: "portal_anon=abc; other=1",
  });

  expect(seen).toHaveLength(1);
  expect(seen[0]?.method).toBe("POST");
  expect(seen[0]?.path).toBe("/portal/sites/demo/token");
  expect(seen[0]?.headers["origin"]).toBe("http://portal.localhost:8080");
  expect(seen[0]?.cookies).toEqual([
    { name: "portal_anon", value: "abc" },
    { name: "other", value: "1" },
  ]);
});

test("요청 본문을 글로 읽어 요청에 싣고 본문이 없으면 빈 글이다", async () => {
  const seen: PortalRequest[] = [];
  const port = await start((incoming) => {
    seen.push(incoming);
    return { status: 204, headers: {}, body: "" };
  });

  await send(port, "POST", "/internal/site-openness", {}, '{"sites":[{"이름":"한글"}]}');
  await send(port, "GET", "/portal/health");

  expect(seen.map((one) => one.body)).toEqual(['{"sites":[{"이름":"한글"}]}', ""]);
});

test("상한을 넘는 본문은 처리기를 부르지 않고 413 으로 답하고 서버는 다음 요청을 받는다", async () => {
  let calls = 0;
  const port = await start(() => {
    calls += 1;
    return { status: 200, headers: {}, body: "살아 있다" };
  });

  const refused = await send(port, "POST", "/x", {}, "가".repeat(MAX_BODY_BYTES));
  const next = await send(port, "POST", "/x", {}, "작은 본문");

  expect(refused.status).toBe(413);
  expect(refused.body).toBe("요청이 너무 큽니다.");
  expect(next.body).toBe("살아 있다");
  expect(calls).toBe(1);
});

test("브라우저의 머리가 있어도 상한을 넘는 본문은 처리기의 거절보다 먼저 413 이다", async () => {
  let calls = 0;
  const port = await start(() => {
    calls += 1;
    return { status: 403, headers: {}, body: "허용하지 않는 출처입니다." };
  });

  for (const path of ["/internal/login-server-secret", "/internal/login-server-states"]) {
    const answer = await send(
      port,
      "POST",
      path,
      { Origin: "https://other.example" },
      "가".repeat(MAX_BODY_BYTES),
    );

    expect(answer.status, path).toBe(413);
  }
  expect(calls).toBe(0);
});

test("질의는 물음표를 붙여 그대로 요청에 싣는다", async () => {
  const seen: PortalRequest[] = [];
  const port = await start((incoming) => {
    seen.push(incoming);
    return { status: 204, headers: {}, body: "" };
  });

  await send(port, "GET", "/?site=other&x=1");
  await send(port, "GET", "/portal/");

  expect(seen.map((one) => one.query)).toEqual(["?site=other&x=1", ""]);
  expect(seen.map((one) => one.path)).toEqual(["/", "/portal/"]);
});

test("응답이 파일 경로를 주면 그 파일을 본문으로 흘려보낸다", async () => {
  const path = join(mkdtempSync(join(tmpdir(), "portal-serve-")), "font.woff2");
  writeFileSync(path, "글꼴 바이트");
  const port = await start(() => ({
    status: 200,
    headers: { "Content-Type": "font/woff2" },
    body: "",
    file: path,
  }));

  const answer = await send(port, "GET", "/portal/fonts/font.woff2");

  expect(answer.status).toBe(200);
  expect(answer.headers["content-type"]).toBe("font/woff2");
  expect(answer.body).toBe("글꼴 바이트");
});

test("파일을 열지 못하면 그 요청만 500 으로 답하고 서버는 다음 요청을 받는다", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const missing = join(mkdtempSync(join(tmpdir(), "portal-serve-")), "없는 파일.woff2");
  let calls = 0;
  const port = await start((): PortalResponse => {
    calls += 1;
    if (calls === 1) {
      return { status: 200, headers: { "Content-Type": "font/woff2" }, body: "", file: missing };
    }
    return { status: 200, headers: {}, body: "살아 있다" };
  });

  const failed = await send(port, "GET", "/x");
  const next = await send(port, "GET", "/x");

  expect(failed.status).toBe(500);
  expect(failed.headers["content-type"]).toBe("text/plain; charset=utf-8");
  expect(failed.body).toBe("서버 오류입니다.");
  expect(next.body).toBe("살아 있다");
  // 읽기 오류도 이름만 남기고 경로와 메시지는 싣지 않는다.
  expect(log).toHaveBeenCalledTimes(1);
  expect(String(log.mock.calls[0]?.[0])).not.toContain("없는 파일");
});

test("204 응답은 본문 없이 나간다", async () => {
  const port = await start(() => ({ status: 204, headers: { "Set-Cookie": "a=b" }, body: "" }));

  const answer = await send(port, "POST", "/x");

  expect(answer.status).toBe(204);
  expect(answer.body).toBe("");
  expect(answer.headers["set-cookie"]).toEqual(["a=b"]);
});

test("Set-Cookie 목록은 줄마다 따로 내고 합치지 않는다", async () => {
  const lines = [
    "__Host-aos_at=new-at; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=900",
    "__Host-aos_rt=new-rt; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=604800",
  ];
  const port = await start(() => ({
    status: 204,
    headers: { "Cache-Control": "no-store" },
    body: "",
    setCookies: lines,
  }));

  const answer = await send(port, "POST", "/portal/refresh");

  expect(answer.status).toBe(204);
  expect(answer.headers["set-cookie"]).toEqual(lines);
  expect(answer.headers["cache-control"]).toBe("no-store");
});

/** 로그인 서버 `corp` 를 쓰는 둘 다 사이트 하나를 내는 처리 값. 운영자는 늘 들어와 있다. */
function bothSiteContext(): PortalContext {
  const setup = writeSetup({});
  const loaded = loadPortal(setup.configPath, setup.siteFilePath, OUTSIDE);
  if ("problems" in loaded) {
    throw new Error(loaded.problems.join("\n"));
  }
  return portalContext(loaded, testAssets(), {
    now: () => 1_800_000_000_000,
    newAnonymousId: () => "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
    agentOs: {
      who: () => Promise.resolve({ kind: "in", name: "operator" }),
      refresh: () => Promise.resolve({ kind: "unverified" }),
    },
    oidc: createOidc(),
    widgetAdmin: {
      portalSettings: () =>
        Promise.resolve({
          kind: "ok",
          sites: [
            {
              name: "demo",
              issuer: ISSUER,
              assurance: "both",
              reportUrl: undefined,
              widgetName: "",
              loginServer: "corp",
            },
          ],
          loginServers: [
            {
              name: "corp",
              method: "oidc",
              issuer: "https://login.corp.example/",
              clientId: "corp-client",
              clientSecretSealed: "sealed",
              clientAuth: "basic",
              subjectClaim: "sub",
              scopes: ["openid"],
              session: "fixed",
              sessionMinutes: 60,
              logout: "local",
            },
          ],
        }),
    },
  });
}

test("처리기가 쿠키 둘을 내는 응답은 Set-Cookie 가 두 줄로 나간다", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const context = bothSiteContext();
  const port = await start((incoming) => handle(incoming, context));

  // 모르는 까닭의 거절 표시를 지우는 줄과, 익명 토큰이 다시 적는 익명 식별자 쿠키의 줄이 함께 나간다.
  const [deniedName = ""] = context.loginCookies.clearedDenialCookie("corp").split("=");
  const answer = await send(port, "POST", "/portal/sites/demo/token", {
    Cookie: `${deniedName}=unknown; portal_anon=3f2b8c1e-5d4a-4e7b-9a6c-0d1e2f3a4b5c`,
  });

  expect(answer.status).toBe(200);
  expect(answer.headers["set-cookie"]).toEqual([
    context.loginCookies.clearedDenialCookie("corp"),
    "portal_anon=3f2b8c1e-5d4a-4e7b-9a6c-0d1e2f3a4b5c; HttpOnly; SameSite=Strict; Path=/portal/sites/demo; Max-Age=2592000",
  ]);
});

test("비동기 처리기가 거부해도 500 으로 답하고 서버는 다음 요청을 받는다", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  let calls = 0;
  const port = await start(async () => {
    calls += 1;
    await Promise.resolve();
    if (calls === 1) {
      throw new Error("비밀이 든 메시지 __Host-aos_at=SECRET");
    }
    return { status: 200, headers: {}, body: "살아 있다" };
  });

  const failed = await send(port, "GET", "/x");
  const next = await send(port, "GET", "/x");

  expect(failed.status).toBe(500);
  expect(failed.body).not.toContain("SECRET");
  expect(next.body).toBe("살아 있다");
  expect(String(log.mock.calls[0]?.[0])).not.toContain("SECRET");
});

test("처리기가 던지면 500 으로 답하고 서버는 다음 요청을 받는다", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  let calls = 0;
  const port = await start(() => {
    calls += 1;
    if (calls === 1) {
      throw new Error("비밀이 든 메시지 portal_anon=SECRET");
    }
    return { status: 200, headers: {}, body: "살아 있다" };
  });

  const failed = await send(port, "GET", "/x");
  const next = await send(port, "GET", "/x");

  expect(failed.status).toBe(500);
  expect(failed.headers["content-type"]).toBe("text/plain; charset=utf-8");
  expect(failed.headers["x-content-type-options"]).toBe("nosniff");
  expect(failed.body).not.toContain("SECRET");
  expect(next.status).toBe(200);
  expect(next.body).toBe("살아 있다");
  // 오류의 이름만 남기고 메시지는 싣지 않는다. 메시지에 쿠키 값이나 토큰이 섞일 수 있다.
  expect(log).toHaveBeenCalledTimes(1);
  expect(String(log.mock.calls[0]?.[0])).not.toContain("SECRET");
});
