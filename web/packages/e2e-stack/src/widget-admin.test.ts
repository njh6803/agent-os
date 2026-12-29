import { expect, test } from "vitest";
import { assertColumns, cookieHeaderOf, loginServerBody, siteSaveBody } from "./widget-admin.ts";

test("저장 요청의 본문은 이름과 모든 칸을 싣고 안 적은 선택 칸은 값 없음이다", () => {
  const body = siteSaveBody({
    name: "demo",
    agent: "echo",
    heading: "제목",
    theme: "jacho",
    noticeFull: "고지",
  });

  expect(body).toMatchObject({
    name: "demo",
    agent: "echo",
    heading: "제목",
    intro: null,
    theme: "jacho",
    mode: null,
    notice_full: "고지",
    portal_enabled: false,
    issuer: null,
    assurance: null,
    login_server: null,
    report_url: null,
    example_questions: [],
    hide_mode_switch: false,
    logout_method: "background",
    expiry_notice_style: "card",
    login_prompt_style: "card",
    notice_full_style: "inline",
    example_questions_style: "list",
  });
});

test("위젯 테스트 페이지에 담는 사이트는 발급자와 신원 확인 방식과 보고서 주소를 싣는다", () => {
  const body = siteSaveBody({
    name: "demo",
    agent: "echo",
    heading: "제목",
    theme: "jacho",
    noticeFull: "고지",
    portal: { issuer: "https://a.example", assurance: "both", reportUrl: "https://r.example/x" },
  });

  expect(body).toMatchObject({
    portal_enabled: true,
    issuer: "https://a.example",
    assurance: "both",
    report_url: "https://r.example/x",
  });
});

test("로그인 서버를 고른 사이트의 본문은 그 항목의 이름을 싣는다", () => {
  const body = siteSaveBody({
    name: "demo",
    agent: "echo",
    heading: "제목",
    theme: "jacho",
    noticeFull: "고지",
    portal: { issuer: "https://a.example", assurance: "login", loginServer: "corp" },
  });

  expect(body).toMatchObject({ assurance: "login", login_server: "corp" });
});

test("로그인 서버 등록의 본문은 항목의 칸을 모두 싣고 비밀 값은 시험이 준 값이다", () => {
  const body = loginServerBody("corp", "e2e-secret");

  expect(body).toEqual({
    name: "corp",
    method: "oidc",
    issuer: "https://idp.e2e.example",
    client_id: "agent-os-portal",
    client_secret: "e2e-secret",
    client_auth: "basic",
    subject_claim: "sub",
    scopes: ["openid", "profile"],
    session: "fixed",
    session_minutes: 480,
    logout: "local",
  });
});

test("로그인 주소와 로그아웃 주소를 준 사이트의 본문은 그 값을 싣는다", () => {
  const body = siteSaveBody({
    name: "demo",
    agent: "echo",
    heading: "제목",
    theme: "jacho",
    noticeFull: "고지",
    loginUrl: "https://p.example/portal/login/corp",
    logoutUrl: "https://p.example/portal/logout/corp",
  });

  expect(body).toMatchObject({
    login_url: "https://p.example/portal/login/corp",
    logout_url: "https://p.example/portal/logout/corp",
  });
});

test("로그인 서버 등록의 본문은 시험이 준 칸만 바꾸고 나머지는 처음 값이다", () => {
  const body = loginServerBody("corp", "e2e-secret", {
    issuer: "https://localhost:4444",
    logout: "login_server",
  });

  expect(body).toEqual({
    ...loginServerBody("corp", "e2e-secret"),
    issuer: "https://localhost:4444",
    logout: "login_server",
  });
  expect(body).toMatchObject({ client_id: "agent-os-portal", session_minutes: 480 });
});

test("로그인 쿠키는 Cookie 머리의 글 하나로 이어 붙인다", () => {
  expect(
    cookieHeaderOf([
      { name: "a", value: "1" },
      { name: "b", value: "2" },
    ]),
  ).toBe("a=1; b=2");
});

test("표의 칸 이름으로 쓸 수 있는 열쇠는 지난다", () => {
  expect(() => {
    assertColumns({ agent: "echo", example_questions: ["질문"], hide_mode_switch: true });
  }).not.toThrow();
});

test("SQL 글을 깨는 칸 이름은 거부한다", () => {
  for (const column of ["agent) VALUES (1); --", "Agent", "agent-name", "1agent", "", "agent "]) {
    expect(() => {
      assertColumns({ [column]: "x" });
    }).toThrow("칸 이름이 올바르지 않다");
  }
});
