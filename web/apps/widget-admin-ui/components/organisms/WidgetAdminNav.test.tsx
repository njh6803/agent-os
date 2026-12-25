// 옆 탐색의 항목과 지금 자리(portal-login-admin 티켓 06). 항목 하나의 화면은 아직 없어(08) 그 주소를 탐색 부품에 직접 주어 본다. 등록
// 화면의 주소(티켓 07)도 같이 직접 준다.

import { screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { renderPage } from "../../testing/render";
import { WidgetAdminNav } from "./WidgetAdminNav";

function renderNav(path: string) {
  renderPage(
    <nav aria-label="탐색">
      <WidgetAdminNav path={path} portalLink="https://visit.example.com/portal/" />
    </nav>,
  );
  return screen.getByRole("navigation", { name: "탐색" });
}

/** 지금 자리로 보이는 항목의 글자. */
function currentOf(nav: HTMLElement): string[] {
  return within(nav)
    .getAllByRole("link")
    .filter((link) => link.getAttribute("aria-current") === "page")
    .map((link) => link.textContent.trim());
}

describe("옆 탐색", () => {
  test("사이트, 로그인 서버, 테스트의 차례로 서고 로그인 서버는 /login-servers 로 간다", () => {
    const nav = renderNav("/sites");

    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/sites",
      "/login-servers",
      "https://visit.example.com/portal/",
    ]);
  });

  test.each(["/login-servers", "/login-servers/corp", "/new-login-server"])(
    "%s 에서는 로그인 서버가 지금 자리다",
    (path) => {
      expect(currentOf(renderNav(path))).toEqual(["로그인 서버"]);
    },
  );

  test.each(["/", "/sites", "/sites/help-center", "/new", "/login-serversX"])(
    "%s 에서는 사이트가 지금 자리다",
    (path) => {
      expect(currentOf(renderNav(path))).toEqual(["사이트"]);
    },
  );
});
