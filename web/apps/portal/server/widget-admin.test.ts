// 위젯 관리 서버를 부르는 얇은 겉의 시험. 진짜 소켓 위의 대역을 부르므로 생성 클라이언트가 실제로 보내는 머리를 대역이 적는다.

import { afterAll, afterEach, beforeAll, expect, type MockInstance, test, vi } from "vitest";
import {
  SETTINGS_PATH,
  startWidgetAdminStub,
  type StubLoginServer,
  stubLoginServer,
  type StubSite,
  stubSite,
  type WidgetAdminStub,
} from "../testing/widget-admin-stub.ts";
import { createWidgetAdmin } from "./widget-admin.ts";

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
  vi.restoreAllMocks();
});

function logged(spy: MockInstance<typeof console.error>): string[] {
  return spy.mock.calls.map((call) => call.map(String).join(" "));
}

test("담은 사이트를 이름 차례 그대로 위젯의 이름과 함께 받는다", async () => {
  stub.setSites([
    stubSite({ name: "alpha", assurance: "both", report_url: "https://alpha.example/r" }),
    stubSite({ name: "beta", widget_name: "" }),
  ]);

  const answer = await createWidgetAdmin(stub.url).portalSettings();

  expect(answer).toEqual({
    kind: "ok",
    sites: [
      {
        name: "alpha",
        issuer: "https://alpha.example/",
        assurance: "both",
        reportUrl: "https://alpha.example/r",
        widgetName: "alpha 위젯",
        loginServer: undefined,
      },
      {
        name: "beta",
        issuer: "https://beta.example/",
        assurance: "anonymous",
        reportUrl: undefined,
        widgetName: "",
        loginServer: undefined,
      },
    ],
    loginServers: [],
  });
});

test("담은 사이트가 없으면 빈 목록이다", async () => {
  expect(await createWidgetAdmin(stub.url).portalSettings()).toEqual({
    kind: "ok",
    sites: [],
    loginServers: [],
  });
});

test("로그인 서버 항목을 칸 그대로 받고 사이트가 고른 항목의 이름을 함께 낸다", async () => {
  stub.setSites(
    [stubSite({ name: "alpha", login_server: "corp" })],
    [
      stubLoginServer({ name: "corp", client_auth: "post", scopes: ["openid", "email"] }),
      stubLoginServer({
        name: "mid",
        session: "id_token",
        session_minutes: null,
        logout: "login_server",
      }),
    ],
  );

  const answer = await createWidgetAdmin(stub.url).portalSettings();

  expect(answer.kind === "ok" && answer.sites[0]?.loginServer).toBe("corp");
  expect(answer.kind === "ok" && answer.loginServers).toEqual([
    {
      name: "corp",
      method: "oidc",
      issuer: "https://login.corp.example/",
      clientId: "corp-client",
      clientSecretSealed: "sealed",
      clientAuth: "post",
      subjectClaim: "sub",
      scopes: ["openid", "email"],
      session: "fixed",
      sessionMinutes: 60,
      logout: "local",
    },
    {
      name: "mid",
      method: "oidc",
      issuer: "https://login.mid.example/",
      clientId: "mid-client",
      clientSecretSealed: "sealed",
      clientAuth: "basic",
      subjectClaim: "sub",
      scopes: ["openid"],
      session: "id_token",
      sessionMinutes: undefined,
      logout: "login_server",
    },
  ]);
});

test("사이트가 가리키는 이름이 항목의 목록에 없으면 고르지 않은 것으로 다룬다", async () => {
  stub.setSites(
    [
      stubSite({ name: "alpha", login_server: "gone" }),
      stubSite({ name: "beta", login_server: "corp" }),
    ],
    [stubLoginServer({ name: "corp" })],
  );

  const answer = await createWidgetAdmin(stub.url).portalSettings();

  expect(answer.kind === "ok" && answer.sites.map((site) => site.loginServer)).toEqual([
    undefined,
    "corp",
  ]);
});

test("안쪽 길을 GET 으로 부르고 브라우저의 머리와 쿠키와 토큰을 싣지 않는다", async () => {
  await createWidgetAdmin(stub.url).portalSettings();

  const [seen] = stub.requests;
  expect(stub.requests).toHaveLength(1);
  expect(seen?.method).toBe("GET");
  expect(seen?.path).toBe(SETTINGS_PATH);
  for (const name of ["cookie", "origin", "referer", "sec-fetch-site", "authorization"]) {
    expect(seen?.headers[name], name).toBeUndefined();
  }
});

test("요청마다 새로 받고 앞서 받은 값을 기억하지 않는다", async () => {
  const widgetAdmin = createWidgetAdmin(stub.url);
  stub.setSites([stubSite({ name: "alpha" })]);
  const first = await widgetAdmin.portalSettings();
  stub.setSites([stubSite({ name: "alpha", assurance: "login" })]);
  const second = await widgetAdmin.portalSettings();

  expect(first.kind === "ok" && first.sites[0]?.assurance).toBe("anonymous");
  expect(second.kind === "ok" && second.sites[0]?.assurance).toBe("login");
  expect(stub.requests).toHaveLength(2);
});

test("오류를 답하면 받아 오지 못했다고 답하고 앞서 받은 값을 쓰지 않는다", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const widgetAdmin = createWidgetAdmin(stub.url);
  stub.setSites([stubSite({ name: "alpha" })]);
  await widgetAdmin.portalSettings();
  stub.settings = { status: 500, body: { code: "internal_error" } };

  expect(await widgetAdmin.portalSettings()).toEqual({ kind: "unavailable" });
  expect(logged(log)).toEqual(["위젯 테스트 페이지 설정을 받아 오지 못했다(오류 답)"]);
});

/** 항목의 칸마다 계약의 형이 아닌 값 하나. 대역의 항목(`StubLoginServer`)에 칸을 더하면 이 표의 타입이 어긋나 컴파일이 멈춘다. */
const WRONG_ITEM_VALUES: Readonly<Record<keyof StubLoginServer, unknown>> = {
  name: 3,
  method: "saml",
  issuer: null,
  client_id: 3,
  client_secret_sealed: null,
  client_auth: "none",
  subject_claim: 3,
  scopes: ["openid", 3],
  session: "forever",
  session_minutes: "60",
  logout: "global",
};

const WRONG_SITE_VALUES: Readonly<Record<keyof StubSite, unknown>> = {
  name: 3,
  issuer: null,
  assurance: "company",
  report_url: 3,
  widget_name: null,
  login_server: 3,
};

function without(value: object, key: string): object {
  return Object.fromEntries(Object.entries(value).filter(([name]) => name !== key));
}

/** 칸 하나를 형이 틀린 값으로 바꾸거나 뺀 것들. 형이 틀린 것을 앞에 두어, 형 확인이 빠지면 그 값이 든 답이 먼저 빨갛게 보인다. */
function broken(value: object, wrongValues: Readonly<Record<string, unknown>>): readonly unknown[] {
  return Object.entries(wrongValues).flatMap(([key, wrong]) => [
    { ...value, [key]: wrong },
    without(value, key),
  ]);
}

test("꼴에 맞지 않는 답은 받아 오지 못한 것으로 다룬다", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const widgetAdmin = createWidgetAdmin(stub.url);
  const site = stubSite({ name: "alpha" });
  const item = stubLoginServer({ name: "corp" });
  // 한 답은 한 군데만 틀린다. 두 군데가 틀리면 어느 판정이 거른 것인지 알 수 없다.
  const wrongShapes: readonly unknown[] = [
    "html 이다",
    { sites: "없다", login_servers: [] },
    { login_servers: [] },
    { sites: [] },
    { sites: [], login_servers: "없다" },
    { sites: ["alpha"], login_servers: [] },
    { sites: [], login_servers: ["corp"] },
    { sites: [], login_servers: [{ ...item, session_minutes: 1.5 }] },
    ...broken(site, WRONG_SITE_VALUES).map((wrong) => ({ sites: [wrong], login_servers: [] })),
    ...broken(item, WRONG_ITEM_VALUES).map((wrong) => ({ sites: [], login_servers: [wrong] })),
  ];

  for (const body of wrongShapes) {
    stub.settings = { status: 200, body };
    expect(await widgetAdmin.portalSettings(), JSON.stringify(body)).toEqual({
      kind: "unavailable",
    });
  }
  expect(logged(log)).toEqual(
    wrongShapes.map(() => "위젯 테스트 페이지 설정을 받아 오지 못했다(꼴이 아님)"),
  );
});

test("연결이 거절되면 받아 오지 못했다고 답한다", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const closed = await startWidgetAdminStub();
  const url = closed.url;
  await closed.close();

  expect(await createWidgetAdmin(url).portalSettings()).toEqual({ kind: "unavailable" });
  expect(logged(log)).toEqual(["위젯 테스트 페이지 설정을 받아 오지 못했다(연결 실패)"]);
});

test("답하지 않고 연결을 끊어도 받아 오지 못했다고 답한다", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  stub.settings = { status: 200, drop: true };

  expect(await createWidgetAdmin(stub.url).portalSettings()).toEqual({ kind: "unavailable" });
  expect(logged(log)).toEqual(["위젯 테스트 페이지 설정을 받아 오지 못했다(연결 실패)"]);
});

test("제한 시간 안에 답하지 않으면 그 시간 안에 받아 오지 못했다고 답한다", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  stub.settings = { status: 200, body: { sites: [], login_servers: [] }, delayMs: 2000 };
  const startedAt = Date.now();

  const answer = await createWidgetAdmin(stub.url, 100).portalSettings();

  expect(answer).toEqual({ kind: "unavailable" });
  expect(Date.now() - startedAt).toBeLessThan(1500);
  expect(logged(log)).toEqual(["위젯 테스트 페이지 설정을 받아 오지 못했다(제한 시간)"]);
});
