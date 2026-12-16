// 시작 검사를 지난 결과를 요청 처리기가 쓰는 값으로 잇는 일. 설정의 사이트와 사이트 파일의 audience 를 발급자로 맞댄다.

import { expect, test } from "vitest";
import type { AgentOs } from "./agent-os.ts";
import { portalContext } from "./context.ts";
import { loadPortal } from "./load.ts";
import { OUTSIDE } from "../testing/container-network.ts";
import { rsaKey, siteSpec, testAssets, writeSetup } from "../testing/fixtures.ts";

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
const CLOCK = { now: () => 1_800_000_000_000, newAnonymousId: () => "id", agentOs: AGENT_OS };

test("설정의 사이트마다 이름과 발급자와 신원 확인 방식과 보고서 주소에 사이트 파일의 audience 를 붙인다", () => {
  const context = portalContext(
    loaded({
      config: (doc) => {
        Object.assign(doc.sites[0] ?? {}, { report_url: "https://report.example/demo" });
      },
    }),
    testAssets(),
    CLOCK,
  );

  expect(context.sites).toEqual([
    {
      name: "demo",
      issuer: "https://demo.example",
      audience: "agent-os",
      assurance: "anonymous",
      reportUrl: "https://report.example/demo",
    },
  ]);
});

test("보고서 주소가 없는 사이트는 undefined 로 든다", () => {
  const context = portalContext(loaded(), testAssets(), CLOCK);

  expect(context.sites[0]?.reportUrl).toBeUndefined();
});

test("Agent OS 클라이언트는 받은 것을 그대로 든다", () => {
  const context = portalContext(loaded(), testAssets(), CLOCK);

  expect(context.agentOs).toBe(AGENT_OS);
});

test("공개 출처와 kid 와 시작 때 읽은 개인 키를 그대로 든다", () => {
  const result = loaded();

  const context = portalContext(result, testAssets(), CLOCK);

  expect(context.publicOrigin).toBe(result.config.publicOrigin);
  expect(context.kid).toBe(result.config.kid);
  expect(context.privateKey).toBe(result.privateKey);
});

test("시계와 식별자 만들기는 받은 것을 그대로 든다", () => {
  const context = portalContext(loaded(), testAssets(), CLOCK);

  expect(context.now()).toBe(1_800_000_000_000);
  expect(context.newAnonymousId()).toBe("id");
});

test("발급자마다 audience 가 다른 사이트 파일에서 사이트마다 제 발급자의 audience 를 붙인다", () => {
  const result = loaded({
    config: (doc) => {
      doc.sites.push({
        name: "second",
        issuer: "https://second.example",
        assurance: "both",
      });
    },
    sites: (sites) => {
      // 사이트 파일에는 설정과 거꾸로 적어 차례가 아니라 발급자로 맞대는지 본다.
      sites.unshift({
        ...siteSpec(),
        issuer: "https://second.example",
        audience: "second-aud",
        keys: [{ kid: "portal-1", pem: rsaKey().spki }],
      });
    },
  });

  const context = portalContext(result, testAssets(), CLOCK);

  expect(context.sites.map(({ name, issuer, audience }) => [name, issuer, audience])).toEqual([
    ["demo", "https://demo.example", "agent-os"],
    ["second", "https://second.example", "second-aud"],
  ]);
  expect(context.sites[1]?.assurance).toBe("both");
});

test("발급자가 사이트 파일에 없으면 서버가 뜨기 전에 오류로 멈춘다", () => {
  const result = loaded();

  expect(() => portalContext({ ...result, siteFile: { sites: [] } }, testAssets(), CLOCK)).toThrow(
    /demo/u,
  );
});

test("시작 때 지은 정적 파일 묶음을 그대로 든다", () => {
  const assets = testAssets();

  const context = portalContext(loaded(), assets, CLOCK);

  expect(context.assets).toBe(assets);
});
