// 위젯 관리 서버를 부르는 얇은 겉의 시험. 진짜 소켓 위의 대역을 부르므로 생성 클라이언트가 실제로 보내는 머리를 대역이 적는다.

import { afterAll, afterEach, beforeAll, expect, type MockInstance, test, vi } from "vitest";
import {
  SETTINGS_PATH,
  startWidgetAdminStub,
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
      },
      {
        name: "beta",
        issuer: "https://beta.example/",
        assurance: "anonymous",
        reportUrl: undefined,
        widgetName: "",
      },
    ],
  });
});

test("담은 사이트가 없으면 빈 목록이다", async () => {
  expect(await createWidgetAdmin(stub.url).portalSettings()).toEqual({ kind: "ok", sites: [] });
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

test("꼴에 맞지 않는 답은 받아 오지 못한 것으로 다룬다", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const widgetAdmin = createWidgetAdmin(stub.url);
  const wrongShapes: readonly unknown[] = [
    "html 이다",
    { sites: "없다" },
    { sites: [{ name: "alpha" }] },
    { sites: [{ ...stubSite({ name: "alpha" }), assurance: "company" }] },
    { sites: [{ ...stubSite({ name: "alpha" }), report_url: 3 }] },
    { sites: [{ ...stubSite({ name: "alpha" }), widget_name: null }] },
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
  stub.settings = { status: 200, body: { sites: [] }, delayMs: 2000 };
  const startedAt = Date.now();

  const answer = await createWidgetAdmin(stub.url, 100).portalSettings();

  expect(answer).toEqual({ kind: "unavailable" });
  expect(Date.now() - startedAt).toBeLessThan(1500);
  expect(logged(log)).toEqual(["위젯 테스트 페이지 설정을 받아 오지 못했다(제한 시간)"]);
});
