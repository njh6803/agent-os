// 시험이 쓰는 위젯 관리 서버 대역. 진짜 `node:http` 서버라 서버 코드는 생성 클라이언트(`openapi-fetch`)로 소켓을 지나 부른다.
// 받은 요청(메서드, 경로, 머리)을 모두 적어 두고, 답과 늦춤을 시험이 고른다. 사이트의 목록은 `setSites` 로 바꾸고, 바꾼 뒤의
// 첫 요청이 새 값을 받는지 시험이 본다.

import { createServer } from "node:http";
import type { RecordedRequest } from "./agent-os-stub.ts";

export type { RecordedRequest };

/** 안쪽 길이 싣는 사이트 하나(계약의 `PortalSite` 와 같은 칸). */
export interface StubSite {
  readonly name: string;
  readonly issuer: string;
  readonly assurance: "anonymous" | "login" | "both";
  readonly report_url: string | null;
  readonly widget_name: string;
  readonly login_server: string | null;
}

/** 안쪽 길이 싣는 로그인 서버 항목 하나(계약의 `PortalLoginServer` 와 같은 칸). */
export interface StubLoginServer {
  readonly name: string;
  readonly method: "oidc";
  readonly issuer: string;
  readonly client_id: string;
  readonly client_secret_sealed: string;
  readonly client_auth: "basic" | "post";
  readonly subject_claim: string;
  readonly scopes: readonly string[];
  readonly session: "fixed" | "id_token";
  readonly session_minutes: number | null;
  readonly logout: "local" | "login_server";
}

/** 안쪽 길의 답. `body` 는 글자면 그대로, 아니면 JSON 으로 싣는다. `drop` 이면 답하지 않고 연결을 끊는다. */
export interface SettingsAnswer {
  readonly status: number;
  readonly body?: unknown;
  /** 답을 늦추는 밀리초. 제한 시간을 넘기는 시험이 쓴다. */
  readonly delayMs?: number;
  readonly drop?: boolean;
}

export interface WidgetAdminStub {
  readonly url: string;
  readonly requests: RecordedRequest[];
  settings: SettingsAnswer;
  /** 사이트와 로그인 서버 항목의 목록을 답으로 놓는다. */
  setSites(sites: readonly StubSite[], loginServers?: readonly StubLoginServer[]): void;
  close(): Promise<void>;
}

export const SETTINGS_PATH = "/internal/portal-settings";

export function stubSite(overrides: Partial<StubSite> & Pick<StubSite, "name">): StubSite {
  return {
    issuer: `https://${overrides.name}.example/`,
    assurance: "anonymous",
    report_url: null,
    widget_name: `${overrides.name} 위젯`,
    login_server: null,
    ...overrides,
  };
}

export function stubLoginServer(
  overrides: Partial<StubLoginServer> & Pick<StubLoginServer, "name">,
): StubLoginServer {
  return {
    method: "oidc",
    issuer: `https://login.${overrides.name}.example/`,
    client_id: `${overrides.name}-client`,
    client_secret_sealed: "sealed",
    client_auth: "basic",
    subject_claim: "sub",
    scopes: ["openid"],
    session: "fixed",
    session_minutes: 60,
    logout: "local",
    ...overrides,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function answerWith(
  sites: readonly StubSite[],
  loginServers: readonly StubLoginServer[],
): SettingsAnswer {
  return { status: 200, body: { sites, login_servers: loginServers } };
}

export async function startWidgetAdminStub(): Promise<WidgetAdminStub> {
  const requests: RecordedRequest[] = [];
  const stub: WidgetAdminStub = {
    url: "",
    requests,
    settings: answerWith([], []),
    setSites(sites, loginServers = []) {
      stub.settings = answerWith(sites, loginServers);
    },
    close: () => Promise.resolve(),
  };
  const server = createServer((incoming, outgoing) => {
    const path = incoming.url ?? "";
    requests.push({ method: incoming.method ?? "", path, headers: incoming.headers });
    incoming.resume();
    void (async () => {
      if (path !== SETTINGS_PATH) {
        outgoing.writeHead(404);
        outgoing.end();
        return;
      }
      const answer = stub.settings;
      await sleep(answer.delayMs ?? 0);
      if (answer.drop === true) {
        outgoing.destroy();
        return;
      }
      const text =
        typeof answer.body === "string" ? answer.body : JSON.stringify(answer.body ?? {});
      outgoing.writeHead(answer.status, { "Content-Type": "application/json" });
      outgoing.end(text);
    })();
  });
  await new Promise<void>((resolve) => {
    server.listen({ host: "127.0.0.1", port: 0 }, resolve);
  });
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("위젯 관리 서버 대역이 포트를 받지 못했다");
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
