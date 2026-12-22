// 임베드 속성과 위젯 설정과 기본값의 앞서는 차례(lib/resolve.ts).

import { readWidgetSettings, type WidgetSettings } from "@agent-os/widget-ui";
import { describe, expect, test } from "vitest";
import type { Embed } from "./embed.ts";
import { DEFAULT_PLACEHOLDER, resolveWidget } from "./resolve.ts";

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
    modeSwitch: "shown",
    placeholder: DEFAULT_PLACEHOLDER,
    noticeSummary: null,
    noticeFull: null,
    noticeFullStyle: "inline",
    exampleQuestions: [],
    exampleStyle: "list",
    contactUrl: null,
    loginUrl: null,
    loginLabel: "로그인하고 질문하기",
    loginPromptStyle: "card",
    logoutUrl: null,
    logoutMethod: "background",
    expiryNoticeStyle: "card",
    tabTitle: null,
    problems: [],
  });
});

test("탭 제목은 위젯 설정이 주는 값이고 없으면 null 이다", () => {
  const given = resolveWidget(
    WITH_SITE,
    settingsOf({ agent: "order-helper", tab_title: "주문 도우미 - 쇼핑몰" }),
  );
  expect(given.tabTitle).toBe("주문 도우미 - 쇼핑몰");
  expect(resolveWidget(WITH_SITE, settingsOf({ agent: "order-helper" })).tabTitle).toBeNull();
});

test("고지의 세 항목은 위젯 설정이 정하고 임베드 속성이 없다", () => {
  const resolved = resolveWidget(
    WITH_SITE,
    settingsOf({
      agent: "order-helper",
      notice_summary: "질문은 기록됩니다.",
      notice_full: "첫 문단\n\n둘째 문단",
      notice_full_style: "card",
    }),
  );
  expect(resolved.noticeSummary).toBe("질문은 기록됩니다.");
  expect(resolved.noticeFull).toBe("첫 문단\n\n둘째 문단");
  expect(resolved.noticeFullStyle).toBe("card");
});

test("예시 질문의 모양은 위젯 설정이 정하고 임베드 속성이 없다. 값이 없으면 세로 목록이다", () => {
  for (const style of ["list", "pills", "band"] as const) {
    const resolved = resolveWidget(
      WITH_SITE,
      settingsOf({ agent: "order-helper", example_questions_style: style }),
    );
    expect(resolved.exampleStyle).toBe(style);
  }
  expect(resolveWidget(WITH_SITE, settingsOf({ agent: "order-helper" })).exampleStyle).toBe("list");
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
      example_questions: ["환불은 어떻게 하나요?", "배송은 얼마나 걸리나요?"],
      contact_url: "https://shop.example.com/contact",
      login_url: "https://shop.example.com/login",
      login_label: "회원 로그인",
      login_prompt_style: "input_button",
      logout_url: "https://shop.example.com/logout",
      logout_method: "new_window",
      expiry_notice_style: "banner",
    }),
  );
  expect(resolved).toEqual({
    agent: "order-helper",
    agentDecided: true,
    heading: "주문 도우미",
    intro: "주문을 물어보세요",
    theme: "jacho",
    mode: "dark",
    modeSwitch: "shown",
    placeholder: "질문을 적어 주세요",
    noticeSummary: null,
    noticeFull: null,
    noticeFullStyle: "inline",
    exampleQuestions: ["환불은 어떻게 하나요?", "배송은 얼마나 걸리나요?"],
    exampleStyle: "list",
    contactUrl: "https://shop.example.com/contact",
    loginUrl: "https://shop.example.com/login",
    loginLabel: "회원 로그인",
    loginPromptStyle: "input_button",
    logoutUrl: "https://shop.example.com/logout",
    logoutMethod: "new_window",
    expiryNoticeStyle: "banner",
    tabTitle: null,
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

describe("밝기의 차례", () => {
  test("사람이 고른 값이 속성과 위젯 설정의 처음 밝기보다 앞선다", () => {
    const embed: Embed = { ...WITH_SITE, mode: "light" };
    const settings = settingsOf({ mode: "light" });

    expect(resolveWidget(embed, settings, "dark").mode).toBe("dark");
  });

  test("고른 값이 없으면 속성, 위젯 설정의 처음 밝기, 기기의 설정(null) 차례로 쓴다", () => {
    const settings = settingsOf({ mode: "dark" });

    expect(resolveWidget({ ...WITH_SITE, mode: "light" }, settings, null).mode).toBe("light");
    expect(resolveWidget(WITH_SITE, settings, null).mode).toBe("dark");
    expect(resolveWidget(WITH_SITE, settingsOf({}), null).mode).toBeNull();
    expect(resolveWidget(NO_EMBED, null, null).mode).toBeNull();
  });

  test("스위치를 숨긴 위젯은 고른 값을 무시하고 속성, 위젯 설정의 처음 밝기, 기기의 설정 차례로 고정한다", () => {
    const hidden = (fields: Record<string, unknown> = {}) =>
      settingsOf({ hide_mode_switch: true, ...fields });

    expect(resolveWidget(WITH_SITE, hidden({ mode: "light" }), "dark").mode).toBe("light");
    expect(
      resolveWidget({ ...WITH_SITE, mode: "dark" }, hidden({ mode: "light" }), "light").mode,
    ).toBe("dark");
    expect(resolveWidget(WITH_SITE, hidden(), "dark").mode).toBeNull();
    expect(resolveWidget(WITH_SITE, hidden(), "dark").modeSwitch).toBe("hidden");
  });

  test("스위치를 숨기는지는 위젯 설정을 받아야 알고, site 가 없으면 받을 것이 없어 바로 안다", () => {
    expect(resolveWidget(WITH_SITE, null).modeSwitch).toBe("pending");
    expect(resolveWidget(WITH_SITE, settingsOf({})).modeSwitch).toBe("shown");
    expect(resolveWidget(NO_EMBED, null).modeSwitch).toBe("shown");
  });
});
