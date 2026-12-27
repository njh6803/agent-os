// 사이트 양식의 값과 바뀐 칸을 가르는 규칙(portal-admin 티켓 07). 순수 함수라 화면 없이 본다.

import { describe, expect, test } from "vitest";
import { siteFixture } from "../../testing/site";
import {
  changedFields,
  createOf,
  FIELD_KEYS,
  formOf,
  isSwitchToLoginOnly,
  updateOf,
  type SiteForm,
} from "./form";
import { changedCountByTab, TABS } from "./layout";

describe("양식의 칸 목록은", () => {
  test("양식이 가진 모든 칸을 빠짐없이 든다", () => {
    expect([...FIELD_KEYS].sort()).toEqual(Object.keys(formOf(siteFixture())).sort());
  });

  test("탭이 나눠 가진 칸과 같다. 어느 칸도 두 탭에 있거나 어느 탭에도 없지 않다", () => {
    const inTabs = TABS.flatMap((tab) => [...tab.fields]).sort();
    expect(inTabs).toEqual([...FIELD_KEYS].sort());
  });
});

describe("서버의 사이트를 양식 값으로 읽을 때", () => {
  test("비운 글 칸은 빈 글이 되고, 비운 처음 밝기는 기기 설정을 따른다가 된다", () => {
    const form = formOf(siteFixture({ agent: null, heading: null, contact_url: null, mode: null }));
    expect(form.agent).toBe("");
    expect(form.heading).toBe("");
    expect(form.contact_url).toBe("");
    expect(form.mode).toBe("device");
  });

  test("밝게나 어둡게를 골라 둔 사이트는 그 값을 그대로 든다", () => {
    expect(formOf(siteFixture({ mode: "dark" })).mode).toBe("dark");
  });
});

describe("저장 요청의 본문은", () => {
  test("모든 칸과 화면이 읽은 저장 번호를 함께 보낸다", () => {
    const body = updateOf(formOf(siteFixture({ save_number: "7" })), "7");
    expect(body.save_number).toBe("7");
    expect(body.agent).toBe("support-bot");
    expect(body.example_questions).toEqual([
      "주문한 상품은 언제 오나요?",
      "환불은 어떻게 신청하나요?",
    ]);
  });

  test("기기 설정을 따른다는 처음 밝기를 비운 값(null)으로 보낸다", () => {
    expect(updateOf(formOf(siteFixture({ mode: null })), "1").mode).toBeNull();
    expect(updateOf(formOf(siteFixture({ mode: "light" })), "1").mode).toBe("light");
  });

  test("위젯 테스트 페이지에 담지 않으면 발급자와 신원 확인 방식과 보고서 링크를 비워 보낸다", () => {
    const form = { ...formOf(siteFixture()), portal_enabled: false };
    const body = updateOf(form, "1");
    expect(body.portal_enabled).toBe(false);
    expect(body.issuer).toBeNull();
    expect(body.assurance).toBeNull();
    expect(body.report_url).toBeNull();
  });

  test("담으면 세 칸을 있는 그대로 보낸다", () => {
    const body = updateOf(formOf(siteFixture()), "1");
    expect(body.issuer).toBe("https://help.example.com");
    expect(body.assurance).toBe("both");
    expect(body.report_url).toBe("https://agent.example.com/reports/help-center.html");
  });

  test("사이트가 가리키는 로그인 서버를 읽은 그대로 되돌려 보낸다", () => {
    const form = formOf(siteFixture({ login_server: "corp" }));
    expect(updateOf(form, "1").login_server).toBe("corp");
    expect(createOf(form).login_server).toBe("corp");
  });

  test("위젯 테스트 페이지에 담지 않으면 로그인 서버를 비워 보낸다", () => {
    const form = { ...formOf(siteFixture({ login_server: "corp" })), portal_enabled: false };
    expect(updateOf(form, "1").login_server).toBeNull();
  });

  test("신원 확인 방식이 익명이면 로그인 서버를 비워 보낸다", () => {
    const form = formOf(siteFixture({ login_server: "corp", assurance: "anonymous" }));
    expect(updateOf(form, "1").login_server).toBeNull();
    expect(createOf(form).login_server).toBeNull();
  });

  test("신원 확인 방식이 로그인이면 로그인 서버를 그대로 보낸다", () => {
    const form = formOf(siteFixture({ login_server: "corp", assurance: "login" }));
    expect(updateOf(form, "1").login_server).toBe("corp");
  });
});

describe("저장 전에 로그인만 받게 바꾸는 것을 묻는 것은", () => {
  type Change = Pick<SiteForm, "portal_enabled" | "assurance">;
  const formWith = (change: Change) => ({ ...formOf(siteFixture()), ...change });
  const inPortal = (assurance: SiteForm["assurance"]) =>
    formWith({ portal_enabled: true, assurance });
  const offPortal = (assurance: SiteForm["assurance"]) =>
    formWith({ portal_enabled: false, assurance });

  test.each([
    { before: "anonymous", after: "login", asks: true },
    { before: "both", after: "login", asks: true },
    { before: "login", after: "login", asks: false },
    { before: "anonymous", after: "both", asks: false },
    { before: "both", after: "anonymous", asks: false },
  ] as const)("담은 사이트가 $before 에서 $after 로 바뀌면 $asks", ({ before, after, asks }) => {
    expect(isSwitchToLoginOnly(inPortal(before), inPortal(after))).toBe(asks);
  });

  test("담지 않던 사이트를 로그인으로 담을 때는 묻지 않는다", () => {
    expect(isSwitchToLoginOnly(offPortal(null), inPortal("login"))).toBe(false);
  });

  test("담지 않게 바꿀 때는 묻지 않는다", () => {
    expect(isSwitchToLoginOnly(inPortal("both"), offPortal("login"))).toBe(false);
  });
});

describe("바뀐 칸을 셀 때", () => {
  test("익명으로 바꾸면 사라진 로그인 서버는 세지 않는다", () => {
    const saved = formOf(siteFixture({ login_server: "corp" }));
    const current: SiteForm = { ...saved, login_server: "partner", assurance: "anonymous" };
    expect([...changedFields(saved, current)]).toEqual(["assurance"]);
  });
});

describe("사이트 이름은", () => {
  test("서버가 준 사이트의 이름을 양식 값으로 든다", () => {
    expect(formOf(siteFixture({ name: "help-center" })).name).toBe("help-center");
  });

  test("저장 요청의 본문에 싣지 않는다. 등록한 뒤에는 바꾸지 못한다", () => {
    expect(updateOf(formOf(siteFixture()), "1")).not.toHaveProperty("name");
  });

  test("기본 탭의 첫 칸이다", () => {
    expect(TABS[0]?.fields[0]).toBe("name");
  });
});

describe("등록 요청의 본문은", () => {
  test("이름과 모든 칸을 보내고 저장 번호는 싣지 않는다", () => {
    const body = createOf({ ...formOf(siteFixture()), name: "new-site" });

    expect(body.name).toBe("new-site");
    expect(body.agent).toBe("support-bot");
    expect(body).not.toHaveProperty("save_number");
  });

  test("기기 설정을 따른다는 처음 밝기를 비운 값으로 보낸다", () => {
    expect(createOf(formOf(siteFixture({ mode: null }))).mode).toBeNull();
  });

  test("담지 않으면 발급자와 신원 확인 방식과 보고서 링크를 비워 보낸다", () => {
    const body = createOf({ ...formOf(siteFixture()), portal_enabled: false });

    expect(body.issuer).toBeNull();
    expect(body.assurance).toBeNull();
    expect(body.report_url).toBeNull();
  });

  test("저장 요청과 같은 칸을 같은 값으로 보낸다. 다른 것은 이름과 저장 번호뿐이다", () => {
    const form = formOf(siteFixture());
    const { name, ...created } = createOf(form);
    const { save_number: saveNumber, ...updated } = updateOf(form, "1");

    expect(name).toBe("help-center");
    expect(saveNumber).toBe("1");
    expect(created).toEqual(updated);
  });
});

describe("바뀐 칸은", () => {
  const saved = formOf(siteFixture());

  test("사이트 이름은 세지 않는다. 등록한 사이트의 이름은 늘 같다", () => {
    expect(changedFields(saved, { ...saved, intro: "새 글" }).has("name")).toBe(false);
  });

  test("고치지 않았으면 없다", () => {
    expect(changedFields(saved, saved).size).toBe(0);
  });

  test("지금 값이 저장한 값과 다른 칸이다", () => {
    const changed = changedFields(saved, {
      ...saved,
      intro: "밤에도 답합니다.",
      theme: "guncheong",
    });
    expect([...changed].sort()).toEqual(["intro", "theme"]);
  });

  test("고쳤다가 처음 값으로 되돌려 놓은 칸은 바뀐 칸이 아니다", () => {
    const edited = { ...saved, intro: "다른 글" };
    expect(changedFields(saved, edited).size).toBe(1);
    expect(changedFields(saved, { ...edited, intro: saved.intro }).size).toBe(0);
  });

  test("예시 질문은 둘을 고쳐도 한 칸이다", () => {
    const changed = changedFields(saved, {
      ...saved,
      example_questions: ["하나", "둘"],
    });
    expect([...changed]).toEqual(["example_questions"]);
  });

  test("예시 질문의 차례만 바뀌어도 바뀐 칸이다", () => {
    const [first = "", second = ""] = saved.example_questions;
    const changed = changedFields(saved, { ...saved, example_questions: [second, first] });
    expect(changed.has("example_questions")).toBe(true);
  });

  test("위젯 테스트 페이지에 담지 않는 사이트의 발급자와 신원 확인 방식과 보고서 링크는 세지 않는다", () => {
    const current = {
      ...saved,
      portal_enabled: false,
      issuer: "",
      assurance: null,
      report_url: "",
    };
    expect([...changedFields(saved, current)]).toEqual(["portal_enabled"]);
  });

  test("탭마다 바뀐 칸의 수로 센다", () => {
    const changed = changedFields(saved, {
      ...saved,
      intro: "새 글",
      heading: "새 이름",
      theme: "jacho",
    });
    const counts = changedCountByTab(changed);
    expect(counts.get("text")).toBe(2);
    expect(counts.get("look")).toBe(1);
    expect(counts.get("basic")).toBe(0);
  });
});
