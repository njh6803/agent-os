// 서버의 거절 한 줄을 화면의 칸 오류로 옮기는 규칙(lib/site-form/violations.ts, portal-admin 티켓 08). 까닭마다의 글은 명세 "문구"의
// 표와 같아야 하고, 화면이 글을 정하지 못하는 답(모르는 칸, 어긋난 까닭, 형이 틀림)은 오류로 옮기지 않는다.

import type { components } from "@agent-os/widget-admin-client";
import { expect, test } from "vitest";
import { siteFixture } from "../../testing/site";
import { formOf } from "./form";
import {
  clearEdited,
  errorCount,
  errorCountByTab,
  fieldErrorsOf,
  firstErrorTarget,
  NO_ERRORS,
  visibleErrors,
  type FieldErrors,
} from "./violations";

type Violation = components["schemas"]["Violation"];

function violation(
  field: string,
  reason: Violation["reason"],
  site: string | null = null,
): Violation {
  return { field: `body.${field}`, reason, site, message: "x" };
}

function errorsOf(...violations: Violation[]): FieldErrors {
  const errors = fieldErrorsOf(violations);
  if (errors === null) {
    throw new Error("오류로 옮겨지지 않았다");
  }
  return errors;
}

const SITE = siteFixture({ example_questions: ["하나", "둘", "셋"] });

test("비었다는 까닭은 어느 칸이든 같은 글이고 고지 전문만 다른 글이다", () => {
  const errors = errorsOf(violation("agent", "required"), violation("notice_full", "required"));

  expect(errors.fields.get("agent")).toBe("비워 둘 수 없다.");
  expect(errors.fields.get("notice_full")).toBe(
    "위젯 테스트 페이지에 담는 사이트는 고지 전문을 비울 수 없다.",
  );
});

test("너무 길다는 글은 그 칸의 상한을 싣는다", () => {
  const errors = errorsOf(
    violation("agent", "too_long"),
    violation("notice_full", "too_long"),
    violation("login_url", "too_long"),
  );

  expect(errors.fields.get("agent")).toBe("100자까지 적을 수 있다.");
  expect(errors.fields.get("notice_full")).toBe("4,000자까지 적을 수 있다.");
  expect(errors.fields.get("login_url")).toBe("2,000자까지 적을 수 있다.");
});

test("한 줄 칸의 줄바꿈과 주소의 두 까닭은 각자의 글이다", () => {
  const errors = errorsOf(
    violation("heading", "bad_format"),
    violation("contact_url", "not_url"),
    violation("report_url", "url_userinfo"),
  );

  expect(errors.fields.get("heading")).toBe("한 줄로 적는다.");
  expect(errors.fields.get("contact_url")).toBe("https://로 시작하는 완전한 주소를 넣는다.");
  expect(errors.fields.get("report_url")).toBe("주소에 이름이나 비밀번호를 넣을 수 없다.");
});

test("발급자가 겹친 줄은 겹친 사이트의 이름을 글에 넣는다", () => {
  const errors = errorsOf(violation("issuer", "issuer_taken", "other-site"));

  expect(errors.fields.get("issuer")).toBe(
    "이 발급자는 사이트 other-site이 이미 쓴다. 발급자는 사이트마다 달라야 한다.",
  );
});

test("신원 확인 방식이 비었다는 줄은 그 묶음의 오류다", () => {
  expect(errorsOf(violation("assurance", "required")).fields.get("assurance")).toBe(
    "비워 둘 수 없다.",
  );
});

test("예시 질문 한 줄의 오류는 그 줄의 순번에 선다", () => {
  const errors = errorsOf(
    violation("example_questions.2", "too_long"),
    violation("example_questions.0", "bad_format"),
  );

  expect([...errors.questions]).toEqual([
    [2, "100자까지 적을 수 있다."],
    [0, "한 줄로 적는다."],
  ]);
});

test("한 칸의 줄이 둘이면 앞의 줄을 쓴다", () => {
  const errors = errorsOf(violation("agent", "required"), violation("agent", "too_long"));

  expect(errors.fields.get("agent")).toBe("비워 둘 수 없다.");
});

test("화면이 글을 정하지 못하는 답은 오류로 옮기지 않는다", () => {
  const unmapped: Violation[][] = [
    [],
    [violation("agent", "malformed")],
    [violation("agent", "name_taken")],
    [violation("theme", "required")],
    [violation("example_questions", "too_long")],
    [violation("example_questions.x", "too_long")],
    [violation("example_questions.1", "required")],
    [violation("issuer", "issuer_taken")],
    [violation("agent", "not_url")],
    [violation("notice_full", "bad_format")],
    [violation("agent", "out_of_range")],
    [violation("login_server", "required")],
    [violation("agent", "unknown_login_server")],
    [violation("agent", "in_use", "other-site")],
    [{ field: "body", reason: "required", site: null, message: "x" }],
    [violation("agent", "required"), violation("nothing", "required")],
  ];

  for (const violations of unmapped) {
    expect(fieldErrorsOf(violations)).toBeNull();
  }
});

test("고른 로그인 서버가 없다는 거절은 로그인 서버 칸의 글이 되고 위젯 테스트 페이지 탭에 든다", () => {
  const errors = errorsOf(violation("login_server", "unknown_login_server"));

  expect(errors.fields.get("login_server")).toBe(
    "고른 로그인 서버가 없다. 이름이 바뀌었거나 지워졌다. 화면을 새로 열어 다시 고른다.",
  );
  expect(errorCountByTab(errors).get("portal")).toBe(1);
  expect(firstErrorTarget(errors)).toEqual({
    tab: "portal",
    target: { kind: "field", field: "login_server" },
  });
});

test("신원 확인 방식이 익명이면 보이지 않는 로그인 서버 칸의 오류는 보이지 않는다", () => {
  const errors = errorsOf(violation("login_server", "unknown_login_server"));
  const form = { ...formOf(SITE), assurance: "anonymous" as const };

  expect(visibleErrors(errors, form).fields.size).toBe(0);
});

test("고친 칸의 오류만 사라진다", () => {
  const form = formOf(SITE);
  const errors = errorsOf(violation("agent", "required"), violation("intro", "too_long"));

  const after = clearEdited(errors, form, { agent: "새 이름" });

  expect([...after.fields.keys()]).toEqual(["intro"]);
});

test("값이 그대로인 바뀜은 오류를 지우지 않는다", () => {
  const form = formOf(SITE);
  const errors = errorsOf(violation("agent", "required"));

  expect(clearEdited(errors, form, { agent: form.agent })).toBe(errors);
});

test("예시 질문은 고친 줄의 오류만 사라진다", () => {
  const form = formOf(SITE);
  const errors = errorsOf(
    violation("example_questions.0", "too_long"),
    violation("example_questions.2", "too_long"),
  );

  const after = clearEdited(errors, form, { example_questions: ["하나", "둘", "셋 고침"] });

  expect([...after.questions.keys()]).toEqual([0]);
});

test("예시 질문을 더하거나 지우면 줄의 차례가 달라져 줄의 오류가 모두 사라진다", () => {
  const form = formOf(SITE);
  const errors = errorsOf(violation("example_questions.2", "too_long"));

  expect(clearEdited(errors, form, { example_questions: ["하나", "둘"] }).questions.size).toBe(0);
  expect(
    clearEdited(errors, form, { example_questions: ["하나", "둘", "셋", ""] }).questions.size,
  ).toBe(0);
});

test("위젯 테스트 페이지에 담지 않으면 그 탭 칸의 오류는 보이지 않는다", () => {
  const errors = errorsOf(
    violation("agent", "required"),
    violation("issuer", "required"),
    violation("assurance", "required"),
    violation("report_url", "not_url"),
  );
  const form = { ...formOf(SITE), portal_enabled: false };

  expect([...visibleErrors(errors, form).fields.keys()]).toEqual(["agent"]);
  expect(visibleErrors(errors, formOf(SITE))).toBe(errors);
});

test("담는 것을 끄면 고지 전문의 비울 수 없다는 오류는 사라지고 너무 길다는 오류는 남는다", () => {
  const form = { ...formOf(SITE), portal_enabled: false };

  const required = errorsOf(violation("notice_full", "required"));
  expect(visibleErrors(required, form).fields.size).toBe(0);
  expect(visibleErrors(required, formOf(SITE))).toBe(required);

  const tooLong = errorsOf(violation("notice_full", "too_long"));
  expect(visibleErrors(tooLong, form)).toBe(tooLong);
});

test("오류 칸의 수는 줄 하나하나를 센다", () => {
  const errors = errorsOf(
    violation("agent", "required"),
    violation("example_questions.1", "too_long"),
    violation("example_questions.3", "too_long"),
  );

  expect(errorCount(errors)).toBe(3);
  expect(errorCount(NO_ERRORS)).toBe(0);
});

test("탭마다 오류 칸의 수를 센다", () => {
  const errors = errorsOf(
    violation("agent", "required"),
    violation("example_questions.1", "too_long"),
    violation("contact_url", "not_url"),
    violation("issuer", "required"),
  );

  const counts = errorCountByTab(errors);

  expect(counts.get("basic")).toBe(1);
  expect(counts.get("text")).toBe(2);
  expect(counts.get("look")).toBe(0);
  expect(counts.get("portal")).toBe(1);
});

test("첫 오류는 탭의 차례와 칸의 차례로 고른다", () => {
  const errors = errorsOf(
    violation("issuer", "required"),
    violation("example_questions.2", "too_long"),
    violation("example_questions.1", "too_long"),
    violation("intro", "too_long"),
  );

  expect(firstErrorTarget(errors)).toEqual({
    tab: "text",
    target: { kind: "field", field: "intro" },
  });
  expect(firstErrorTarget(clearEdited(errors, formOf(SITE), { intro: "바꿈" }))).toEqual({
    tab: "text",
    target: { kind: "question", index: 1 },
  });
});

test("오류가 없으면 첫 오류도 없다", () => {
  expect(firstErrorTarget(NO_ERRORS)).toBeNull();
});

test("사이트 이름이 이미 있다는 거절은 칸 아래의 글로 옮긴다", () => {
  const errors = errorsOf(violation("name", "name_taken"));

  expect(errors.fields.get("name")).toBe("이 이름의 사이트가 이미 있다.");
});

test("사이트 이름이 비었거나 꼴이 아니면 꼴을 말로 옮긴 글이 선다", () => {
  expect(errorsOf(violation("name", "required")).fields.get("name")).toBe("비워 둘 수 없다.");
  expect(errorsOf(violation("name", "bad_format")).fields.get("name")).toBe(
    "영문 소문자로 시작하고 영문 소문자, 숫자, 하이픈으로 이어지는 2~63자로 적는다.",
  );
});

test("이름이 겹친다는 줄은 이름 칸에만 어울린다", () => {
  expect(fieldErrorsOf([violation("intro", "name_taken")])).toBeNull();
});

test("사이트 이름의 오류는 기본 탭에서 센다", () => {
  expect(errorCountByTab(errorsOf(violation("name", "name_taken"))).get("basic")).toBe(1);
});

test("사이트 이름의 오류가 첫 오류면 기본 탭의 이름 칸에 포커스를 요청한다", () => {
  expect(firstErrorTarget(errorsOf(violation("name", "name_taken")))).toEqual({
    tab: "basic",
    target: { kind: "field", field: "name" },
  });
});
