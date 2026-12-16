// 위젯 관리 서버의 답을 위젯 설정의 모형으로 옮기는 규칙(lib/widgetSettings.ts). 화면에 무엇이 서는지는 위젯 전체의 시험
// (components/pages/WidgetSiteSettings.test.tsx)이 본다.

import { expect, test } from "vitest";
import { readWidgetSettings, type WidgetSettings } from "./widgetSettings.ts";

/** 스무 칸이 모두 든 답. */
const FULL = {
  schema_version: 1,
  agent: "order-helper",
  heading: "주문 도우미",
  intro: "주문을 물어보세요",
  theme: "jacho",
  mode: "dark",
  placeholder: "질문을 적어 주세요",
  notice_summary: "질문은 기록됩니다.",
  notice_full: "첫 문단\n\n둘째 문단",
  login_url: "https://shop.example/login",
  login_label: "로그인",
  logout_url: "https://shop.example/logout",
  logout_method: "new_window",
  expiry_notice_style: "banner",
  tab_title: "주문 도우미 창",
  contact_url: "https://shop.example/contact",
  example_questions: ["배송은 언제 오나요?", "환불하고 싶어요"],
  hide_mode_switch: true,
  login_prompt_style: "intro_button",
  notice_full_style: "overlay",
  example_questions_style: "pills",
};

/** 값이 모두 비어 있는 답. 서버는 이 꼴로 늘 스무 칸을 싣는다. */
const EMPTY = {
  schema_version: 1,
  agent: null,
  heading: null,
  intro: null,
  theme: null,
  mode: null,
  placeholder: null,
  notice_summary: null,
  notice_full: null,
  login_url: null,
  login_label: null,
  logout_url: null,
  logout_method: null,
  expiry_notice_style: null,
  tab_title: null,
  contact_url: null,
  example_questions: [],
  hide_mode_switch: false,
  login_prompt_style: null,
  notice_full_style: null,
  example_questions_style: null,
};

const NOTHING: WidgetSettings = {
  agent: null,
  heading: null,
  intro: null,
  theme: null,
  mode: null,
  placeholder: null,
  noticeSummary: null,
  noticeFull: null,
  loginUrl: null,
  loginLabel: null,
  logoutUrl: null,
  logoutMethod: "background",
  expiryNoticeStyle: "card",
  tabTitle: null,
  contactUrl: null,
  exampleQuestions: [],
  hideModeSwitch: false,
  loginPromptStyle: "card",
  noticeFullStyle: "inline",
  exampleQuestionsStyle: "list",
};

test("스무 칸이 모두 든 답은 그대로 모형이 되고 문제가 없다", () => {
  expect(readWidgetSettings(FULL)).toEqual({
    kind: "ok",
    settings: {
      agent: "order-helper",
      heading: "주문 도우미",
      intro: "주문을 물어보세요",
      theme: "jacho",
      mode: "dark",
      placeholder: "질문을 적어 주세요",
      noticeSummary: "질문은 기록됩니다.",
      noticeFull: "첫 문단\n\n둘째 문단",
      loginUrl: "https://shop.example/login",
      loginLabel: "로그인",
      logoutUrl: "https://shop.example/logout",
      logoutMethod: "new_window",
      expiryNoticeStyle: "banner",
      tabTitle: "주문 도우미 창",
      contactUrl: "https://shop.example/contact",
      exampleQuestions: ["배송은 언제 오나요?", "환불하고 싶어요"],
      hideModeSwitch: true,
      loginPromptStyle: "intro_button",
      noticeFullStyle: "overlay",
      exampleQuestionsStyle: "pills",
    },
    problems: [],
  });
});

test("값이 모두 비어 있는 답(null, [], false)은 없는 것으로 담고 고르는 값은 없을 때의 값이다", () => {
  expect(readWidgetSettings(EMPTY)).toEqual({ kind: "ok", settings: NOTHING, problems: [] });
});

test("칸이 아예 없는 것도 값이 없는 것과 같게 읽는다", () => {
  expect(readWidgetSettings({ schema_version: 1 })).toEqual({
    kind: "ok",
    settings: NOTHING,
    problems: [],
  });
});

test("빈 글과 공백만 든 글은 없는 것이다", () => {
  const reading = readWidgetSettings({ ...FULL, heading: "", intro: "  \t", login_label: "\n" });
  expect(reading.kind === "ok" && reading.settings.heading).toBeNull();
  expect(reading.kind === "ok" && reading.settings.intro).toBeNull();
  expect(reading.kind === "ok" && reading.settings.loginLabel).toBeNull();
});

test("모르는 칸이 더 들어도 무시하고 모형에는 아는 칸만 든다", () => {
  const reading = readWidgetSettings({ ...EMPTY, next_feature: "x", another: 1 });
  expect(reading).toEqual({ kind: "ok", settings: NOTHING, problems: [] });
});

for (const version of [2, 0, "1", 1.5, null, undefined, true]) {
  test(`schema_version 이 ${JSON.stringify(version)} 이면 옮기지 못한 답이다`, () => {
    const reading = readWidgetSettings({ ...FULL, schema_version: version });
    expect(reading.kind).toBe("unreadable");
  });
}

test("schema_version 칸이 없으면 옮기지 못한 답이다", () => {
  const withoutVersion = Object.fromEntries(
    Object.entries(FULL).filter(([key]) => key !== "schema_version"),
  );
  expect(readWidgetSettings(withoutVersion).kind).toBe("unreadable");
});

for (const body of [null, undefined, "글", 1, [], [FULL]]) {
  test(`객체가 아닌 답 ${JSON.stringify(body)} 은 옮기지 못한 답이다`, () => {
    expect(readWidgetSettings(body).kind).toBe("unreadable");
  });
}

for (const [key, value] of [
  ["heading", 1],
  ["intro", false],
  ["notice_full", ["글"]],
  ["login_url", 3],
  ["theme", 1],
  ["mode", {}],
  ["logout_method", 0],
  ["example_questions", "글"],
  ["example_questions", ["글", 2]],
  ["example_questions_style", 1],
  ["example_questions_style", ["list"]],
  ["hide_mode_switch", "false"],
  ["hide_mode_switch", 0],
] as const) {
  test(`${key} 의 값이 ${JSON.stringify(value)} 로 그 칸의 꼴이 아니면 답 전체를 옮기지 못한다`, () => {
    const reading = readWidgetSettings({ ...FULL, [key]: value });
    expect(reading.kind).toBe("unreadable");
    expect(reading.kind === "unreadable" && reading.reason).toContain(key);
  });
}

test("옮기지 못한 까닭은 칸의 이름만 들고 받은 값은 싣지 않는다", () => {
  const reading = readWidgetSettings({ ...FULL, heading: 1, notice_full: ["비밀 글"] });
  expect(reading).toEqual({
    kind: "unreadable",
    reason: "칸의 꼴이 틀리다: heading, notice_full",
  });
});

test("목록 밖의 테마와 모드는 없는 것으로 담고 칸의 이름과 받은 값을 든 문제를 낸다", () => {
  const reading = readWidgetSettings({ ...FULL, theme: "purple", mode: "system" });
  expect(reading.kind === "ok" && reading.settings.theme).toBeNull();
  expect(reading.kind === "ok" && reading.settings.mode).toBeNull();
  expect(reading.kind === "ok" && reading.problems).toHaveLength(2);
  expect(reading.kind === "ok" && reading.problems[0]).toContain("theme");
  expect(reading.kind === "ok" && reading.problems[0]).toContain('"purple"');
  expect(reading.kind === "ok" && reading.problems[1]).toContain("mode");
});

test("목록 밖의 모양 다섯은 각자의 기본값으로 담고 칸마다 문제를 낸다", () => {
  const reading = readWidgetSettings({
    ...FULL,
    logout_method: "popup",
    expiry_notice_style: "toast",
    login_prompt_style: "modal",
    notice_full_style: "drawer",
    example_questions_style: "grid",
  });
  expect(reading.kind).toBe("ok");
  if (reading.kind !== "ok") {
    return;
  }
  expect(reading.settings.logoutMethod).toBe("background");
  expect(reading.settings.expiryNoticeStyle).toBe("card");
  expect(reading.settings.loginPromptStyle).toBe("card");
  expect(reading.settings.noticeFullStyle).toBe("inline");
  expect(reading.settings.exampleQuestionsStyle).toBe("list");
  expect(reading.problems.map((problem) => problem.split(":")[0])).toEqual([
    "위젯 설정 logout_method",
    "위젯 설정 expiry_notice_style",
    "위젯 설정 login_prompt_style",
    "위젯 설정 notice_full_style",
    "위젯 설정 example_questions_style",
  ]);
});

test("주소 셋은 형식을 지나지 못하면 없는 것으로 담고 칸의 이름을 든 문제를 낸다", () => {
  const reading = readWidgetSettings({
    ...FULL,
    login_url: "javascript:alert(1)",
    logout_url: "http://example.com/logout",
    contact_url: "mailto:help@shop.example",
  });
  expect(reading.kind).toBe("ok");
  if (reading.kind !== "ok") {
    return;
  }
  expect(reading.settings.loginUrl).toBeNull();
  expect(reading.settings.logoutUrl).toBeNull();
  expect(reading.settings.contactUrl).toBeNull();
  expect(reading.problems).toHaveLength(3);
  expect(reading.problems[0]).toContain("login_url");
  expect(reading.problems[1]).toContain("logout_url");
  expect(reading.problems[2]).toContain("contact_url");
});

test("받지 못한 주소의 문제는 사용자 이름과 암호 자리를 지우고 싣는다", () => {
  const reading = readWidgetSettings({
    ...FULL,
    login_url: "http://alice:secret-pw@shop.example/login",
  });
  expect(reading.kind).toBe("ok");
  if (reading.kind !== "ok") {
    return;
  }
  expect(reading.problems).toHaveLength(1);
  const [problem] = reading.problems;
  expect(problem).toContain("login_url");
  expect(problem).toContain("http://shop.example/login");
  expect(problem).not.toContain("secret-pw");
  expect(problem).not.toContain("alice");
});

test("사용자 정보 자리가 있거나 2,000자를 넘는 주소는 없는 것으로 담고 칸의 이름을 든 문제를 낸다", () => {
  const reading = readWidgetSettings({
    ...FULL,
    login_url: "https://alice:secret-pw@shop.example/login",
    logout_url: "https://alice@shop.example/logout",
    contact_url: `https://shop.example/${"a".repeat(2000)}`,
  });
  expect(reading.kind).toBe("ok");
  if (reading.kind !== "ok") {
    return;
  }
  expect(reading.settings.loginUrl).toBeNull();
  expect(reading.settings.logoutUrl).toBeNull();
  expect(reading.settings.contactUrl).toBeNull();
  expect(reading.problems.map((problem) => problem.split(":")[0])).toEqual([
    "위젯 설정 login_url",
    "위젯 설정 logout_url",
    "위젯 설정 contact_url",
  ]);
  expect(reading.problems.join("\n")).not.toContain("secret-pw");
});

test("자기 PC 시험용 http 주소는 받는다", () => {
  const reading = readWidgetSettings({
    ...FULL,
    login_url: "http://site.localhost:4000/login",
    logout_url: "http://localhost:4000/logout",
  });
  expect(reading.kind === "ok" && reading.settings.loginUrl).toBe(
    "http://site.localhost:4000/login",
  );
  expect(reading.kind === "ok" && reading.settings.logoutUrl).toBe("http://localhost:4000/logout");
  expect(reading.kind === "ok" && reading.problems).toEqual([]);
});

test("위젯 설정의 에이전트는 이 모듈이 꼴을 보지 않고 그대로 담는다", () => {
  const reading = readWidgetSettings({ ...FULL, agent: "Order Helper!" });
  expect(reading.kind === "ok" && reading.settings.agent).toBe("Order Helper!");
});
