// Agent OS 를 부르는 얇은 겉의 시험. 진짜 소켓 위의 대역을 부르므로 생성 클라이언트가 실제로 보내는 머리를 대역이 적는다.

import { afterAll, afterEach, beforeAll, expect, test, vi } from "vitest";
import {
  type AgentOsStub,
  CLEARING_LINES,
  COOKIE_AT,
  COOKIE_RT,
  OPERATOR_NAME,
  REFRESH_LINES,
  startAgentOsStub,
} from "../testing/agent-os-stub.ts";
import { ownStub } from "../testing/own-stub.ts";
import { createAgentOs } from "./agent-os.ts";
import type { Cookie } from "./cookies.ts";

let stub: AgentOsStub;

beforeAll(async () => {
  stub = await startAgentOsStub();
});

afterAll(async () => {
  await stub.close();
});

afterEach(() => {
  stub.requests.splice(0);
  stub.me = { status: 200, name: OPERATOR_NAME };
  stub.refresh = { status: 204, setCookies: REFRESH_LINES };
  vi.restoreAllMocks();
});

const AT: Cookie = { name: COOKIE_AT, value: "at-value" };
const RT: Cookie = { name: COOKIE_RT, value: "rt-value" };
// 제한 시간을 일부러 넘기는 답의 늦춤. 기본 제한 시간(2초)보다 짧아야 한다. 길면 넘겨준 제한을 무시하고 기본값으로 끊는 잘못도
// 같은 답을 내어 시험이 지나간다.
const SLOW_MS = 1500;

test("로그인 쿠키가 하나도 없으면 Agent OS 를 부르지 않고 들어오지 않았다고 답한다", async () => {
  const other: Cookie = { name: "portal_anon", value: "x" };

  expect(await createAgentOs(stub.url).who([other])).toEqual({ kind: "out" });
  expect(await createAgentOs(stub.url).who([])).toEqual({ kind: "out" });
  expect(await createAgentOs(stub.url).refresh([other])).toEqual({
    kind: "rejected",
    setCookies: [],
  });
  expect(stub.requests).toEqual([]);
});

test("들어온 사람은 Agent OS 가 답한 계정 이름이다", async () => {
  const answer = await createAgentOs(stub.url).who([AT, RT]);

  expect(answer).toEqual({ kind: "in", name: OPERATOR_NAME });
});

test("Agent OS 에는 로그인 쿠키 둘만 담은 Cookie 머리를 싣고 브라우저의 다른 머리는 싣지 않는다", async () => {
  await createAgentOs(stub.url).who([{ name: "portal_anon", value: "other-cookie" }, RT, AT]);

  const [seen] = stub.requests;
  expect(stub.requests).toHaveLength(1);
  expect(seen?.method).toBe("GET");
  expect(seen?.path).toBe("/auth/me");
  expect(seen?.headers["cookie"]).toBe(`${COOKIE_AT}=at-value; ${COOKIE_RT}=rt-value`);
  for (const name of [
    "origin",
    "referer",
    "sec-fetch-site",
    "authorization",
    "x-forwarded-for",
    "x-forwarded-host",
    "x-forwarded-proto",
  ]) {
    expect(seen?.headers[name], name).toBeUndefined();
  }
});

test("같은 이름의 쿠키가 둘이면 첫 것만 전한다", async () => {
  await createAgentOs(stub.url).who([AT, { name: COOKIE_AT, value: "second" }, RT]);

  expect(stub.requests[0]?.headers["cookie"]).toBe(`${COOKIE_AT}=at-value; ${COOKIE_RT}=rt-value`);
});

test("401 은 들어오지 않았다는 답이고 그 밖의 오류는 확인하지 못했다는 답이다", async () => {
  const agentOs = createAgentOs(stub.url);

  stub.me = { status: 401 };
  expect(await agentOs.who([AT, RT])).toEqual({ kind: "out" });
  for (const status of [403, 500, 502]) {
    stub.me = { status };
    expect(await agentOs.who([AT, RT]), String(status)).toEqual({ kind: "unverified" });
  }
});

test("제한 시간 안에 답하지 않으면 확인하지 못했다는 답이다", async () => {
  const slow = await ownStub(startAgentOsStub);
  slow.me = { status: 200, name: OPERATOR_NAME, delayMs: SLOW_MS };

  const started = Date.now();
  const answer = await createAgentOs(slow.url, 50).who([AT, RT]);

  expect(answer).toEqual({ kind: "unverified" });
  expect(Date.now() - started).toBeLessThan(SLOW_MS);
});

test("닿지 못하면 확인하지 못했다는 답이다", async () => {
  const closed = await startAgentOsStub();
  const { url } = closed;
  await closed.close();

  expect(await createAgentOs(url).who([AT, RT])).toEqual({ kind: "unverified" });
  expect(await createAgentOs(url).refresh([AT, RT])).toEqual({ kind: "unverified" });
});

test("계정 이름이 글자가 아니면 확인하지 못했다는 답이다", async () => {
  const bogus = await startRawServer('{"name": 7}');

  try {
    expect(await createAgentOs(bogus.url).who([AT, RT])).toEqual({ kind: "unverified" });
  } finally {
    await bogus.close();
  }
});

test("갱신은 받은 쿠키를 전하고 Set-Cookie 를 줄마다 그대로 돌려준다", async () => {
  const answer = await createAgentOs(stub.url).refresh([RT, AT]);

  expect(answer).toEqual({ kind: "accepted", setCookies: REFRESH_LINES });
  expect(stub.requests).toHaveLength(1);
  expect(stub.requests[0]?.method).toBe("POST");
  expect(stub.requests[0]?.path).toBe("/auth/refresh");
  expect(stub.requests[0]?.headers["cookie"]).toBe(`${COOKIE_AT}=at-value; ${COOKIE_RT}=rt-value`);
});

test("갱신이 거절되면 쿠키를 지우는 줄도 줄마다 그대로 돌려준다", async () => {
  stub.refresh = { status: 401, setCookies: CLEARING_LINES };

  const answer = await createAgentOs(stub.url).refresh([AT, RT]);

  expect(answer).toEqual({ kind: "rejected", setCookies: CLEARING_LINES });
});

test("갱신이 서버 오류나 제한 시간을 넘기면 확인하지 못했다는 답이다", async () => {
  stub.refresh = { status: 500, setCookies: [] };
  expect(await createAgentOs(stub.url).refresh([AT, RT])).toEqual({ kind: "unverified" });

  const slow = await ownStub(startAgentOsStub);
  slow.refresh = { status: 204, setCookies: REFRESH_LINES, delayMs: SLOW_MS };
  expect(await createAgentOs(slow.url, 50).refresh([AT, RT])).toEqual({ kind: "unverified" });
});

test("클라이언트는 응답의 쿠키를 기억하지 않는다. Secure 가 없는 표식 쿠키도 다음 요청에 싣지 않는다", async () => {
  stub.refresh = {
    status: 204,
    setCookies: [...REFRESH_LINES, "marker=remembered; Path=/"],
  };
  const agentOs = createAgentOs(stub.url);

  await agentOs.refresh([AT, RT]);
  await agentOs.who([{ name: COOKIE_RT, value: "only-rt" }]);

  expect(stub.requests[1]?.headers["cookie"]).toBe(`${COOKIE_RT}=only-rt`);
});

test("부르는 경로는 지금 누구인지와 갱신 둘뿐이다", async () => {
  const agentOs = createAgentOs(stub.url);

  await agentOs.who([AT, RT]);
  await agentOs.refresh([AT, RT]);
  stub.me = { status: 401 };
  await agentOs.who([AT, RT]);

  expect(stub.requests.map((request) => `${request.method} ${request.path}`)).toEqual([
    "GET /auth/me",
    "POST /auth/refresh",
    "GET /auth/me",
  ]);
});

test("확인하지 못한 까닭은 한 줄로 남고 그 줄에 쿠키 값과 계정 이름이 없다", async () => {
  const lines: string[] = [];
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    lines.push(args.map(String).join(" "));
  });
  stub.me = { status: 500 };

  await createAgentOs(stub.url).who([AT, RT]);
  const slow = await ownStub(startAgentOsStub);
  slow.me = { status: 200, name: OPERATOR_NAME, delayMs: SLOW_MS };
  await createAgentOs(slow.url, 40).who([AT, RT]);

  expect(lines).toHaveLength(2);
  for (const line of lines) {
    expect(line).not.toContain("at-value");
    expect(line).not.toContain("rt-value");
    expect(line).not.toContain(OPERATOR_NAME);
  }
});

/** 고정한 본문만 200 으로 내는 서버. 계약에 없는 몸을 만들려고 쓴다. */
async function startRawServer(body: string): Promise<{ url: string; close: () => Promise<void> }> {
  const { createServer } = await import("node:http");
  const server = createServer((_incoming, outgoing) => {
    outgoing.writeHead(200, { "Content-Type": "application/json" });
    outgoing.end(body);
  });
  await new Promise<void>((resolve) => {
    server.listen({ host: "127.0.0.1", port: 0 }, resolve);
  });
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("포트를 받지 못했다");
  }
  return {
    url: `http://127.0.0.1:${String(address.port)}`,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => {
          resolve();
        });
      }),
  };
}
