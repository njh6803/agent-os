// 요청마다 사이트의 값을 받아 와 사이트마다 판정하는 묶음의 시험. 위젯 관리 서버는 진짜 소켓 위의 대역이고, 판정은 순수 함수다.

import { createPrivateKey } from "node:crypto";
import { afterAll, afterEach, beforeAll, expect, type MockInstance, test, vi } from "vitest";
import { fileSite, ISSUER, judgeBasis, KID, PUBLIC_ORIGIN, rsaKey } from "../testing/fixtures.ts";
import {
  startWidgetAdminStub,
  stubLoginServer,
  stubSite,
  type WidgetAdminStub,
} from "../testing/widget-admin-stub.ts";
import { secretSeal } from "./secret-seal.ts";
import { createSiteGate } from "./site-gate.ts";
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

const GOOD = fileSite();
const OTHER_ISSUER = "https://second.example";
// 이 파일에는 제한 시간을 넘기는 시험이 없다. PC 가 바빠 대역의 답이 늦어도 넘기지 않게 넉넉히 준다.
const TIMEOUT_MS = 30_000;

function gate(...sites: Parameters<typeof judgeBasis>[0][]) {
  return createSiteGate(
    createWidgetAdmin(stub.url, TIMEOUT_MS),
    judgeBasis(...sites),
    secretSeal(createPrivateKey(rsaKey().pkcs8)),
  );
}

function logs(spy: MockInstance<typeof console.error>): string[] {
  return spy.mock.calls.map((call) => call.map(String).join(" "));
}

test("열리는 사이트는 위젯의 이름과 audience 와 함께 낸다", async () => {
  stub.setSites(
    [
      stubSite({
        name: "demo",
        issuer: ISSUER,
        assurance: "both",
        report_url: "https://r.example/x",
        login_server: "corp",
      }),
    ],
    [stubLoginServer({ name: "corp" })],
  );

  const answer = await gate([fileSite({ audience: "demo-aud" })]).open();

  expect(answer).toEqual({
    kind: "ok",
    sites: [
      {
        name: "demo",
        issuer: ISSUER,
        assurance: "both",
        reportUrl: "https://r.example/x",
        widgetName: "demo 위젯",
        loginServer: "corp",
        audience: "demo-aud",
      },
    ],
    loginServers: new Map([["corp", expect.objectContaining({ name: "corp" })]]),
  });
});

test("까닭이 있는 사이트만 목록에서 빠지고 같은 설정의 다른 사이트는 열린다", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  stub.setSites([
    stubSite({ name: "good", issuer: ISSUER }),
    stubSite({ name: "no-issuer", issuer: "https://nobody.example" }),
    stubSite({ name: "bad-origin", issuer: OTHER_ISSUER }),
  ]);

  const answer = await gate([
    GOOD,
    fileSite({ issuer: OTHER_ISSUER, allowedOrigins: ["https://elsewhere.example"] }),
  ]).open();

  expect(answer.kind === "ok" && answer.sites.map((site) => site.name)).toEqual(["good"]);
});

test("값을 고친 사이트를 다시 받아 오면 그 사이트가 열린다", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const subject = gate([GOOD]);
  stub.setSites([stubSite({ name: "demo", issuer: "https://typo.example" })]);
  const closed = await subject.open();
  stub.setSites([stubSite({ name: "demo", issuer: ISSUER })]);
  const reopened = await subject.open();

  expect(closed).toEqual({ kind: "ok", sites: [], loginServers: new Map() });
  expect(reopened.kind === "ok" && reopened.sites.map((site) => site.name)).toEqual(["demo"]);
});

test("신원 확인 방식을 고친 값은 바로 다음 요청의 답에 실린다", async () => {
  const subject = gate([GOOD]);
  stub.setSites([stubSite({ name: "demo", assurance: "anonymous", issuer: ISSUER })]);
  await subject.open();
  stub.setSites(
    [stubSite({ name: "demo", assurance: "login", issuer: ISSUER, login_server: "corp" })],
    [stubLoginServer({ name: "corp" })],
  );

  const answer = await subject.open();

  expect(answer.kind === "ok" && answer.sites[0]?.assurance).toBe("login");
});

test("위젯 관리 서버에서 받아 오지 못하면 목록을 내지 않고 받아 오지 못했다고 답한다", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const subject = gate([GOOD]);
  stub.setSites([stubSite({ name: "demo", issuer: ISSUER })]);
  await subject.open();
  stub.settings = { status: 500 };

  expect(await subject.open()).toEqual({ kind: "unavailable" });
});

test("닫힘의 까닭은 상태가 바뀔 때 한 줄만 남기고 되풀이해도 늘지 않는다", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const subject = gate([GOOD]);
  stub.setSites([stubSite({ name: "typo", issuer: "https://typo.example" })]);

  await subject.open();
  await subject.open();
  await subject.open();

  expect(logs(log)).toEqual([
    "위젯 테스트 페이지 사이트 typo: 열리지 않는다(issuer_not_in_site_file)",
  ]);
});

test("까닭이 달라지거나 열리거나 다시 닫힐 때마다 한 줄씩 남긴다", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const subject = gate([GOOD, fileSite({ issuer: OTHER_ISSUER, allowedOrigins: [] })]);

  stub.setSites([stubSite({ name: "demo", issuer: "https://typo.example" })]);
  await subject.open();
  stub.setSites([stubSite({ name: "demo", issuer: OTHER_ISSUER })]);
  await subject.open();
  stub.setSites([stubSite({ name: "demo", issuer: ISSUER })]);
  await subject.open();
  stub.setSites([stubSite({ name: "demo", issuer: "https://typo.example" })]);
  await subject.open();

  expect(logs(log)).toEqual([
    "위젯 테스트 페이지 사이트 demo: 열리지 않는다(issuer_not_in_site_file)",
    "위젯 테스트 페이지 사이트 demo: 열리지 않는다(origin_not_allowed)",
    "위젯 테스트 페이지 사이트 demo: 열린다",
    "위젯 테스트 페이지 사이트 demo: 열리지 않는다(issuer_not_in_site_file)",
  ]);
});

test("로그인 서버를 고르지 않은 로그인 사이트는 목록에서 빠지고 까닭 이름이 로그에 남는다", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const corp = stubLoginServer({ name: "corp" });
  stub.setSites(
    [
      stubSite({ name: "chosen", issuer: ISSUER, assurance: "login", login_server: "corp" }),
      stubSite({ name: "bare", issuer: ISSUER, assurance: "both" }),
      // 고른 이름이 받아 온 목록에 없으면 고르지 않은 것과 같다.
      stubSite({ name: "gone", issuer: ISSUER, assurance: "login", login_server: "deleted" }),
    ],
    [corp],
  );

  const answer = await gate([GOOD]).open();

  expect(answer.kind === "ok" && answer.sites.map((site) => site.name)).toEqual(["chosen"]);
  expect(logs(log)).toEqual([
    "위젯 테스트 페이지 사이트 chosen: 열린다",
    "위젯 테스트 페이지 사이트 bare: 열리지 않는다(login_server_missing)",
    "위젯 테스트 페이지 사이트 gone: 열리지 않는다(login_server_missing)",
  ]);
});

test("받아 오지 못한 요청은 사이트의 상태를 바꾸지 않아 같은 줄을 다시 남기지 않는다", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const subject = gate([GOOD]);
  const closed = stubSite({ name: "typo", issuer: "https://typo.example" });
  stub.setSites([closed]);
  await subject.open();
  stub.settings = { status: 500 };
  await subject.open();
  stub.setSites([closed]);
  await subject.open();

  expect(logs(log).filter((line) => line.includes("typo"))).toHaveLength(1);
});

test("로그에는 사이트 이름과 까닭 이름만 싣고 키의 글과 출처와 kid 를 싣지 않는다", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  stub.setSites([stubSite({ name: "demo", issuer: ISSUER })]);

  await gate([
    fileSite({
      allowedOrigins: ["https://elsewhere.example"],
      publicKeys: [{ kid: "other-kid", pem: rsaKey().spki }],
    }),
  ]).open();

  const text = logs(log).join("\n");
  expect(text).toContain("demo");
  expect(text).toContain("origin_not_allowed, key_mismatch");
  for (const secret of [PUBLIC_ORIGIN, KID, "other-kid", "elsewhere", "BEGIN PUBLIC KEY"]) {
    expect(text, secret).not.toContain(secret);
  }
});
