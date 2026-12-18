// 바뀐 칸이 없는 사이트 화면에서 지우다 로그인이 끝났을 때(portal-admin 티켓 09). 문(`OperatorScreen`)과 사이트 화면을 함께 그려 본다.
// 확인 창이 열려 있는 동안은 문이 화면을 "로그인이 필요하다"로 바꾸지 않아 창이 까닭을 말하고, 창을 닫으면 문이 본래대로 로그인 화면을 그린다.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, test } from "vitest";
import { StartValuesProvider } from "../../hooks/links";
import { pushed } from "../../testing/navigation";
import { envelope, network, operatorPath } from "../../testing/network";
import { renderPage } from "../../testing/render";
import { serveDelete, serveSite, VALUES } from "../../testing/sitePage";
import { OperatorScreen } from "./OperatorScreen";
import { SitePage } from "./SitePage";

const TITLE = "사이트 help-center를 지울까";

async function openAndAskToDelete() {
  network.use(http.get(operatorPath("/me"), () => HttpResponse.json({ name: "ops-lead" })));
  serveSite();
  serveDelete(() => new HttpResponse(null, { status: 401 }));
  network.use(
    http.post(operatorPath("/refresh"), () =>
      HttpResponse.json(envelope("unauthorized", "로그인하지 않았다"), { status: 401 }),
    ),
  );
  const user = userEvent.setup();
  renderPage(
    <StartValuesProvider values={VALUES}>
      <OperatorScreen>
        <SitePage name="help-center" />
      </OperatorScreen>
    </StartValuesProvider>,
  );
  await screen.findByRole("heading", { name: "help-center" });
  await user.click(screen.getByRole("button", { name: "더 보기" }));
  await user.click(screen.getByRole("menuitem", { name: "사이트 지우기" }));
  await user.click(
    within(screen.getByRole("dialog", { name: TITLE })).getByRole("button", { name: "지우기" }),
  );
  return user;
}

describe("바뀐 칸이 없는 채 지우다 로그인이 끝나면", () => {
  test("확인 창이 닫히지 않고 까닭을 말한다. 로그인이 필요하다는 화면은 서지 않는다", async () => {
    await openAndAskToDelete();

    expect(
      await screen.findByText("로그인이 끝났다. 관리 화면에서 다시 로그인한 뒤 지운다."),
    ).toBeTruthy();
    expect(screen.getByRole("dialog", { name: TITLE })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "로그인이 필요하다" })).toBeNull();
    expect(pushed).toEqual([]);
  });

  test("창을 닫으면 그때서야 로그인이 필요하다는 화면이 선다", async () => {
    const user = await openAndAskToDelete();
    await screen.findByText("로그인이 끝났다. 관리 화면에서 다시 로그인한 뒤 지운다.");

    await user.click(
      within(screen.getByRole("dialog", { name: TITLE })).getByRole("button", { name: "취소" }),
    );

    expect(await screen.findByRole("heading", { name: "로그인이 필요하다" })).toBeTruthy();
  });
});
