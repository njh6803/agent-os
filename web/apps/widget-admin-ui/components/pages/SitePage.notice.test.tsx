// 이미 등록한 사이트에서 위젯 테스트 페이지에 담기를 켤 때의 고지 전문(portal-admin 티켓 09). 고지 전문이 비어 있으면 등록 화면과 같은 처음
// 값이 들어가고, 글이 있으면 그대로이며, 끌 때는 건드리지 않는다. 주 이음매다. 페이지를 jsdom 에 그리고 HTTP 만 MSW 가 받는다.

import { screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { siteFixture } from "../../testing/site";
import { openSite, serveSite, tab } from "../../testing/sitePage";

const portalOff = { portal_enabled: false, issuer: null, assurance: null, report_url: null };
const toggle = () => screen.getByRole("checkbox", { name: /위젯 테스트 페이지에 담는다/ });
const full = () => screen.getByRole("textbox", { name: /^고지 전문/ });

describe("담기를 켜면", () => {
  test("비어 있던 고지 전문에 처음 값이 들어간다", async () => {
    serveSite(siteFixture({ ...portalOff, notice_full: null }));
    const user = await openSite();
    await user.click(tab("위젯 테스트 페이지"));

    await user.click(toggle());
    await user.click(tab(/^고지/));

    expect(full()).toHaveProperty("value", expect.stringContaining("익명 식별자를 쿠키로 둡니다."));
    expect(tab(/^고지/).textContent).toContain("1");
  });

  test("글이 있던 고지 전문은 그대로 둔다", async () => {
    serveSite(siteFixture({ ...portalOff, notice_full: "내가 쓴 고지" }));
    const user = await openSite();
    await user.click(tab("위젯 테스트 페이지"));

    await user.click(toggle());
    await user.click(tab(/^고지/));

    expect(full()).toHaveProperty("value", "내가 쓴 고지");
  });

  test("등록한 뒤의 고지 두 칸 도움말이 선다", async () => {
    serveSite();
    const user = await openSite();

    await user.click(tab(/^고지/));

    expect(screen.getByText("비우면 위젯은 줄의 글 없이 “고지 전문” 단추만 그린다.")).toBeTruthy();
    expect(
      screen.getByText("위젯의 “고지 전문” 단추로 열리는 글이다. 문단은 빈 줄로 가른다."),
    ).toBeTruthy();
  });
});

describe("등록한 사이트를 열면", () => {
  test("저장된 고지 글이 그대로이고 비어 있던 짧은 줄은 빈 채다", async () => {
    serveSite(siteFixture({ notice_summary: null, notice_full: "내가 쓴 고지" }));
    const user = await openSite();

    await user.click(tab(/^고지/));

    expect(screen.getByRole("textbox", { name: /^고지의 짧은 줄/ })).toHaveProperty("value", "");
    expect(full()).toHaveProperty("value", "내가 쓴 고지");
    expect(tab(/^고지/).textContent).toBe("고지");
  });

  test("담기를 켜도 비어 있던 짧은 줄은 채우지 않는다", async () => {
    serveSite(siteFixture({ ...portalOff, notice_summary: null, notice_full: null }));
    const user = await openSite();
    await user.click(tab("위젯 테스트 페이지"));

    await user.click(toggle());
    await user.click(tab(/^고지/));

    expect(screen.getByRole("textbox", { name: /^고지의 짧은 줄/ })).toHaveProperty("value", "");
  });
});

describe("담기를 끄면", () => {
  test("고지 전문을 건드리지 않는다", async () => {
    serveSite(siteFixture({ notice_full: "" }));
    const user = await openSite();
    await user.click(tab("위젯 테스트 페이지"));

    await user.click(toggle());
    await user.click(tab(/^고지/));

    expect(full()).toHaveProperty("value", "");
  });
});
