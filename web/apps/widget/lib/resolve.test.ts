// 임베드 속성과 위젯 설정과 기본값의 앞서는 차례(lib/resolve.ts).

import { expect, test } from "vitest";
import type { Embed } from "./embed.ts";
import { DEFAULT_PLACEHOLDER, resolveWidget } from "./resolve.ts";
import { readWidgetSettings, type WidgetSettings } from "./widgetSettings.ts";

const NO_EMBED: Embed = {
  site: null,
  agent: null,
  agentGiven: false,
  heading: null,
  intro: null,
  theme: null,
  mode: null,
};

const WITH_SITE: Embed = { ...NO_EMBED, site: "shop" };

function settingsOf(fields: Record<string, unknown>): WidgetSettings {
  const reading = readWidgetSettings({ schema_version: 1, ...fields });
  if (reading.kind !== "ok") {
    throw new Error("위젯 설정을 옮기지 못했다");
  }
  return reading.settings;
}

test("위젯 설정도 속성도 없으면 기본값이다", () => {
  expect(resolveWidget({ ...NO_EMBED, agent: "order-helper", agentGiven: true }, null)).toEqual({
    agent: "order-helper",
    agentDecided: true,
    heading: "order-helper",
    intro: null,
    theme: "nokcheong",
    mode: null,
    placeholder: DEFAULT_PLACEHOLDER,
    problems: [],
  });
});

test("속성이 없으면 위젯 설정의 값으로 뜬다", () => {
  const resolved = resolveWidget(
    WITH_SITE,
    settingsOf({
      agent: "order-helper",
      heading: "주문 도우미",
      intro: "주문을 물어보세요",
      theme: "jacho",
      mode: "dark",
      placeholder: "질문을 적어 주세요",
    }),
  );
  expect(resolved).toEqual({
    agent: "order-helper",
    agentDecided: true,
    heading: "주문 도우미",
    intro: "주문을 물어보세요",
    theme: "jacho",
    mode: "dark",
    placeholder: "질문을 적어 주세요",
    problems: [],
  });
});

test("속성이 위젯 설정보다 앞선다", () => {
  const embed: Embed = {
    site: "shop",
    agent: "embed-agent",
    agentGiven: true,
    heading: "속성의 이름",
    intro: "속성의 소개",
    theme: "guncheong",
    mode: "light",
  };
  const resolved = resolveWidget(
    embed,
    settingsOf({
      agent: "settings-agent",
      heading: "설정의 이름",
      intro: "설정의 소개",
      theme: "jacho",
      mode: "dark",
    }),
  );
  expect(resolved.agent).toBe("embed-agent");
  expect(resolved.heading).toBe("속성의 이름");
  expect(resolved.intro).toBe("속성의 소개");
  expect(resolved.theme).toBe("guncheong");
  expect(resolved.mode).toBe("light");
});

test("이름은 속성, 위젯 설정, 에이전트 이름의 차례로 고른다", () => {
  expect(resolveWidget(WITH_SITE, settingsOf({ agent: "order-helper" })).heading).toBe(
    "order-helper",
  );
});

test("에이전트 속성이 있으면 위젯 설정의 에이전트가 꼴에 맞지 않아도 보지 않는다", () => {
  const resolved = resolveWidget(
    { ...WITH_SITE, agent: "embed-agent", agentGiven: true },
    settingsOf({ agent: "Not A Plugin!" }),
  );
  expect(resolved.agent).toBe("embed-agent");
  expect(resolved.problems).toEqual([]);
});

test("에이전트 속성이 패턴 밖이면 위젯 설정에 맞는 에이전트가 있어도 쓰지 않는다", () => {
  const resolved = resolveWidget(
    { ...WITH_SITE, agent: null, agentGiven: true },
    settingsOf({ agent: "order-helper" }),
  );
  expect(resolved.agent).toBeNull();
  expect(resolved.agentDecided).toBe(true);
});

test("에이전트 속성이 없고 위젯 설정의 에이전트가 꼴에 맞지 않으면 에이전트가 없고 문제를 낸다", () => {
  const resolved = resolveWidget(WITH_SITE, settingsOf({ agent: "Not A Plugin!" }));
  expect(resolved.agent).toBeNull();
  expect(resolved.agentDecided).toBe(true);
  expect(resolved.heading).toBe("");
  expect(resolved.problems).toHaveLength(1);
  expect(resolved.problems[0]).toContain('"Not A Plugin!"');
});

test("에이전트 속성도 위젯 설정의 에이전트도 없으면 에이전트가 없고 문제를 낸다", () => {
  const resolved = resolveWidget(WITH_SITE, settingsOf({}));
  expect(resolved.agent).toBeNull();
  expect(resolved.agentDecided).toBe(true);
  expect(resolved.problems).toHaveLength(1);
});

test("site 가 있는데 에이전트 속성이 없고 위젯 설정을 받기 전이면 에이전트를 아직 정하지 못한다", () => {
  const resolved = resolveWidget(WITH_SITE, null);
  expect(resolved.agent).toBeNull();
  expect(resolved.agentDecided).toBe(false);
  expect(resolved.problems).toEqual([]);
});

test("site 가 없고 에이전트 속성도 없으면 받을 것이 없어 바로 에이전트가 없는 것으로 정해진다", () => {
  const resolved = resolveWidget(NO_EMBED, null);
  expect(resolved.agent).toBeNull();
  expect(resolved.agentDecided).toBe(true);
});

test("위젯 설정을 받기 전에도 속성으로 준 값은 쓴다", () => {
  const resolved = resolveWidget({ ...WITH_SITE, heading: "속성의 이름", theme: "jacho" }, null);
  expect(resolved.heading).toBe("속성의 이름");
  expect(resolved.theme).toBe("jacho");
});
