// 사이트 등록 화면의 "로그인 서버" 칸(portal-login-admin 티켓 10). 사이트 화면과 같은 칸이고, 새 사이트라 확인 창이 뜨지 않는다.

import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { serveLoginServers } from "../../testing/loginServers";
import { created, fillRequired, openNewSite, serveRegister } from "../../testing/newSitePage";

const select = () => screen.getByRole<HTMLSelectElement>("combobox", { name: /^로그인 서버/ });

describe("사이트 등록 화면의 로그인 서버 칸은", () => {
  test("신원 확인 방식을 로그인으로 고르면 보이고 고른 이름으로 등록한다. 확인 창은 뜨지 않는다", async () => {
    serveLoginServers(["corp", "partner"]);
    const bodies = serveRegister(() => created());
    const user = await openNewSite();
    await fillRequired(user);
    await user.click(screen.getByRole("tab", { name: /^위젯 테스트 페이지/ }));
    expect(screen.queryByRole("combobox", { name: /^로그인 서버/ })).toBeNull();

    await user.click(screen.getByRole("radio", { name: /^로그인/ }));
    await screen.findByRole("option", { name: "corp" });
    expect(
      within(select())
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["고르지 않음", "corp", "partner"]);
    await user.selectOptions(select(), "partner");
    await user.click(screen.getByRole("button", { name: "등록" }));

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(bodies[0]).toMatchObject({ assurance: "login", login_server: "partner" });
  });

  test("고르면 빈 로그인 주소와 로그아웃 주소가 채워져 그대로 등록된다", async () => {
    serveLoginServers(["corp"], { together: ["corp"] });
    const bodies = serveRegister(() => created());
    const user = await openNewSite();
    await fillRequired(user);
    await user.click(screen.getByRole("tab", { name: /^위젯 테스트 페이지/ }));
    await user.click(screen.getByRole("radio", { name: /^로그인/ }));
    await screen.findByRole("option", { name: "corp" });

    await user.selectOptions(select(), "corp");

    expect(
      screen.getByText('"로그인과 로그아웃" 탭의 로그인 주소와 로그아웃 주소를 채웠다.'),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "등록" }));
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toMatchObject({
      login_url: "https://agent.example.com/portal/login/corp",
      logout_url: "https://agent.example.com/portal/logout/corp",
      logout_method: "new_window",
    });
  });

  test("등록된 것이 없으면 등록 화면으로 가는 링크가 선다", async () => {
    const user = await openNewSite();
    await user.click(screen.getByRole("tab", { name: /^위젯 테스트 페이지/ }));
    // 새 사이트는 처음부터 위젯 테스트 페이지에 담는다(`newSiteForm`).
    await user.click(screen.getByRole("radio", { name: /^둘 다/ }));

    expect(
      (await screen.findByRole("link", { name: "로그인 서버를 먼저 등록한다" })).getAttribute(
        "href",
      ),
    ).toBe("/new-login-server");
  });
});
