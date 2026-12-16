// 시험이 쓰는 Agent OS 대역. 진짜 `node:http` 서버라 서버 코드는 생성 클라이언트(`openapi-fetch`)로 소켓을 지나 부른다.
// 받은 요청(메서드, 경로, 머리)을 모두 적어 두고, 경로마다의 답과 늦춤을 시험이 고른다. 대역이 쿠키를 기억하는 일은 없다.

import { createServer, type IncomingHttpHeaders } from "node:http";

export interface RecordedRequest {
  readonly method: string;
  readonly path: string;
  readonly headers: IncomingHttpHeaders;
}

/** "지금 누구인지"의 답. `status` 가 200 이면 `name` 을 몸에 싣는다. */
export interface MeAnswer {
  readonly status: number;
  readonly name?: string;
  /** 답을 늦추는 밀리초. 제한 시간을 넘기는 시험이 쓴다. */
  readonly delayMs?: number;
}

/** "갱신"의 답. `setCookies` 는 줄마다 그대로 `Set-Cookie` 로 나간다. */
export interface RefreshAnswer {
  readonly status: number;
  readonly setCookies: readonly string[];
  readonly delayMs?: number;
}

export interface AgentOsStub {
  readonly url: string;
  readonly requests: RecordedRequest[];
  me: MeAnswer;
  refresh: RefreshAnswer;
  close(): Promise<void>;
}

export const OPERATOR_NAME = "운영자-표식-7f3a";
export const COOKIE_AT = "__Host-aos_at";
export const COOKIE_RT = "__Host-aos_rt";

/** 대역이 갱신을 받아 줄 때 내는 줄 둘. 둘째 줄의 값은 첫째와 달라 합쳐서 되돌리면 알아본다. */
export const REFRESH_LINES: readonly string[] = [
  `${COOKIE_AT}=new-at; Path=/; Secure; HttpOnly; SameSite=Strict`,
  `${COOKIE_RT}=new-rt; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=3600`,
];

/** 갱신을 거절하며 쿠키를 지우는 줄 둘. */
export const CLEARING_LINES: readonly string[] = [
  `${COOKIE_AT}=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0`,
  `${COOKIE_RT}=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0`,
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function startAgentOsStub(): Promise<AgentOsStub> {
  const requests: RecordedRequest[] = [];
  const stub: AgentOsStub = {
    url: "",
    requests,
    me: { status: 200, name: OPERATOR_NAME },
    refresh: { status: 204, setCookies: REFRESH_LINES },
    close: () => Promise.resolve(),
  };
  const server = createServer((incoming, outgoing) => {
    const path = incoming.url ?? "";
    requests.push({ method: incoming.method ?? "", path, headers: incoming.headers });
    incoming.resume();
    void (async () => {
      if (path === "/auth/me") {
        await sleep(stub.me.delayMs ?? 0);
        if (stub.me.status === 200) {
          outgoing.writeHead(200, { "Content-Type": "application/json" });
          outgoing.end(
            JSON.stringify({
              name: stub.me.name ?? OPERATOR_NAME,
              tier: "admin",
              token_minutes: 5,
              run_timeout_seconds: 600,
            }),
          );
          return;
        }
        outgoing.writeHead(stub.me.status, { "Content-Type": "application/json" });
        outgoing.end(JSON.stringify({ error: { code: "unauthorized", message: "x" } }));
        return;
      }
      if (path === "/auth/refresh") {
        await sleep(stub.refresh.delayMs ?? 0);
        outgoing.writeHead(stub.refresh.status, {
          "Set-Cookie": [...stub.refresh.setCookies],
          ...(stub.refresh.status === 204 ? {} : { "Content-Type": "application/json" }),
        });
        outgoing.end(
          stub.refresh.status === 204
            ? undefined
            : JSON.stringify({ error: { code: "unauthorized", message: "x" } }),
        );
        return;
      }
      outgoing.writeHead(404);
      outgoing.end();
    })();
  });
  await new Promise<void>((resolve) => {
    server.listen({ host: "127.0.0.1", port: 0 }, resolve);
  });
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("Agent OS 대역이 포트를 받지 못했다");
  }
  return Object.assign(stub, {
    url: `http://127.0.0.1:${String(address.port)}`,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => {
          resolve();
        });
      }),
  });
}
