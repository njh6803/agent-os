// 시작 검사를 지난 결과와 바깥에서 받는 것을 요청 처리기가 쓰는 값으로 잇는 일. 사이트의 값은 시작 때가 아니라 요청마다 위젯 관리
// 서버에서 받으므로 여기서는 받는 길에 판정이 이어졌는지만 본다. 판정과 로그는 site-check.test.ts 와 site-gate.test.ts 가 본다.

import { expect, test, vi } from "vitest";
import type { AgentOs } from "./agent-os.ts";
import { portalContext } from "./context.ts";
import { loadPortal } from "./load.ts";
import { createOidc } from "./oidc.ts";
import { OUTSIDE } from "../testing/container-network.ts";
import { ISSUER, rsaKey, siteSpec, testAssets, writeSetup } from "../testing/fixtures.ts";
import type { PortalSiteSettings, WidgetAdmin } from "./widget-admin.ts";

function loaded(edits: Parameters<typeof writeSetup>[0] = {}) {
  const setup = writeSetup(edits);
  const result = loadPortal(setup.configPath, setup.siteFilePath, OUTSIDE);
  if ("problems" in result) {
    throw new Error(result.problems.join("\n"));
  }
  return result;
}

const AGENT_OS: AgentOs = {
  who: () => Promise.resolve({ kind: "out" }),
  refresh: () => Promise.resolve({ kind: "unverified" }),
};

function site(overrides: Partial<PortalSiteSettings> = {}): PortalSiteSettings {
  return {
    name: "demo",
    issuer: ISSUER,
    assurance: "anonymous",
    reportUrl: undefined,
    widgetName: "",
    loginServer: undefined,
    ...overrides,
  };
}

/** 부를 때마다 주어진 사이트를 내는 위젯 관리 서버의 길. */
function widgetAdminOf(...sites: PortalSiteSettings[]): WidgetAdmin {
  return { portalSettings: () => Promise.resolve({ kind: "ok", sites, loginServers: [] }) };
}

function sources(widgetAdmin: WidgetAdmin = widgetAdminOf(site())) {
  return {
    now: () => 1_800_000_000_000,
    newAnonymousId: () => "id",
    agentOs: AGENT_OS,
    oidc: createOidc(),
    widgetAdmin,
  };
}

test("받아 온 사이트마다 그 발급자의 사이트 파일 audience 를 붙여 낸다", async () => {
  const context = portalContext(loaded(), testAssets(), sources());

  expect(await context.sites.open()).toEqual({
    kind: "ok",
    sites: [{ ...site(), audience: "agent-os" }],
    loginServers: new Map(),
  });
});

test("발급자마다 audience 가 다른 사이트 파일에서 사이트마다 제 발급자의 audience 를 붙인다", async () => {
  const result = loaded({
    sites: (sites) => {
      // 사이트 파일에는 받아 온 차례와 거꾸로 적어 차례가 아니라 발급자로 맞대는지 본다.
      sites.unshift({
        ...siteSpec(),
        issuer: "https://second.example",
        audience: "second-aud",
        keys: [{ kid: "portal-1", pem: rsaKey().spki }],
      });
    },
  });
  const widgetAdmin = widgetAdminOf(
    site(),
    // 로그인을 받는 사이트는 로그인 서버를 골라야 열린다. 이 시험은 audience 를 보므로 이름만 준다.
    site({
      name: "second",
      issuer: "https://second.example",
      assurance: "both",
      loginServer: "corp",
    }),
  );

  const answer = await portalContext(result, testAssets(), sources(widgetAdmin)).sites.open();

  expect(
    answer.kind === "ok" &&
      answer.sites.map(({ name, issuer, audience }) => [name, issuer, audience]),
  ).toEqual([
    ["demo", ISSUER, "agent-os"],
    ["second", "https://second.example", "second-aud"],
  ]);
});

test("사이트 파일에 없는 발급자의 사이트가 있어도 서버가 뜨는 것을 막지 않고 그 사이트만 닫는다", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const widgetAdmin = widgetAdminOf(site(), site({ name: "lost", issuer: "https://lost.example" }));

  const answer = await portalContext(loaded(), testAssets(), sources(widgetAdmin)).sites.open();

  expect(answer.kind === "ok" && answer.sites.map((open) => open.name)).toEqual(["demo"]);
});

test("판정은 사이트를 여는 판정과 같은 사이트 파일에 같은 답을 낸다", async () => {
  const context = portalContext(loaded(), testAssets(), sources());

  const anonymous = { assurance: "anonymous", loginServer: undefined } as const;
  expect(context.judge({ ...anonymous, issuer: ISSUER })).toEqual({
    kind: "open",
    audience: "agent-os",
  });
  expect(context.judge({ ...anonymous, issuer: "https://lost.example" })).toEqual({
    kind: "closed",
    reasons: ["issuer_not_in_site_file"],
  });
  const opened = await context.sites.open();
  expect(opened.kind === "ok" && opened.sites.map((open) => open.issuer)).toEqual([ISSUER]);
});

test("Agent OS 클라이언트는 받은 것을 그대로 든다", () => {
  const context = portalContext(loaded(), testAssets(), sources());

  expect(context.agentOs).toBe(AGENT_OS);
});

test("공개 출처와 kid 와 시작 때 읽은 개인 키를 그대로 든다", () => {
  const result = loaded();

  const context = portalContext(result, testAssets(), sources());

  expect(context.publicOrigin).toBe(result.config.publicOrigin);
  expect(context.kid).toBe(result.config.kid);
  expect(context.privateKey).toBe(result.privateKey);
});

test("시계와 식별자 만들기는 받은 것을 그대로 든다", () => {
  const context = portalContext(loaded(), testAssets(), sources());

  expect(context.now()).toBe(1_800_000_000_000);
  expect(context.newAnonymousId()).toBe("id");
});

test("시작 때 지은 정적 파일 묶음을 그대로 든다", () => {
  const assets = testAssets();

  const context = portalContext(loaded(), assets, sources());

  expect(context.assets).toBe(assets);
});
