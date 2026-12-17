// 사이트 화면에서 저장하다 로그인이 끝났을 때(portal-admin 티켓 08). 문(`OperatorScreen`)과 사이트 화면을 함께 그려 본다. 주 이음매다.
// 바뀐 칸이 있으면 문이 화면을 "로그인이 필요하다"로 바꾸지 않고 저장 띠가 까닭을 말한다. 바뀜이 없으면 문이 본래대로 로그인 화면을 그린다.

import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, test } from "vitest";
import { StartValuesProvider } from "../../hooks/links";
import { envelope, network, operatorPath } from "../../testing/network";
import { renderPage } from "../../testing/render";
import { siteFixture } from "../../testing/site";
import { SITE_PATH, serveSite, VALUES } from "../../testing/sitePage";
import { OperatorScreen } from "./OperatorScreen";
import { SitePage } from "./SitePage";

const unauthorized = (): Response =>
  HttpResponse.json(envelope("unauthorized", "로그인하지 않았다"), { status: 401 });
const unavailable = (): Response =>
  HttpResponse.json(envelope("service_unavailable", "Agent OS 가 답하지 않았다"), { status: 503 });

/** 로그인한 상태로 사이트 화면을 연다. 저장은 갱신까지 거절당하게 걸어 둔다(`refresh` 의 답이 정한다). */
async function openSignedIn(refresh: () => Response) {
  network.use(http.get(operatorPath("/me"), () => HttpResponse.json({ name: "ops-lead" })));
  serveSite();
  network.use(http.put(SITE_PATH(), unauthorized));
  network.use(http.post(operatorPath("/refresh"), refresh));
  const user = userEvent.setup();
  renderPage(
    <StartValuesProvider values={VALUES}>
      <OperatorScreen>
        <SitePage name="help-center" />
      </OperatorScreen>
    </StartValuesProvider>,
  );
  await screen.findByRole("heading", { name: "help-center" });
  return user;
}

const barNotice = () => within(screen.getByRole("group", { name: "저장" })).getByRole("alert");

describe("바뀐 칸이 있는 채 저장하다 로그인이 끝나면", () => {
  // 시험이 `visibilityState` 를 덮어쓰므로 중간에 실패해도 다음 시험에 새지 않게 여기서 지운다.
  afterEach(() => {
    Reflect.deleteProperty(document, "visibilityState");
  });

  test("화면과 양식이 그대로이고 계정 이름이 남으며 저장 띠가 까닭을 말한다. 로그인이 필요하다는 화면은 서지 않는다", async () => {
    const user = await openSignedIn(unauthorized);
    const agent = screen.getByRole("textbox", { name: /^에이전트/ });
    await user.type(agent, "-2");

    await user.click(screen.getByRole("button", { name: "저장" }));

    await waitFor(() => {
      expect(barNotice().textContent).toContain(
        "로그인이 끝났다. 관리 화면에서 다시 로그인한 뒤 저장한다.",
      );
    });
    expect(screen.queryByRole("heading", { name: "로그인이 필요하다" })).toBeNull();
    expect(screen.getByRole("textbox", { name: /^에이전트/ })).toHaveProperty(
      "value",
      "support-bot-2",
    );
    expect(screen.getByRole("button", { name: /^ops-lead/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "새로 불러오기" })).toBeNull();
  });

  test("되돌려 바뀜이 없어지면 그때서야 로그인이 필요하다는 화면과 로그인이 끝났다는 알림이 선다", async () => {
    const user = await openSignedIn(unauthorized);
    await user.type(screen.getByRole("textbox", { name: /^에이전트/ }), "-2");
    await user.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => {
      expect(barNotice().textContent).toContain("로그인이 끝났다");
    });

    await user.click(screen.getByRole("button", { name: "되돌리기" }));

    expect(await screen.findByRole("heading", { name: "로그인이 필요하다" })).toBeTruthy();
    expect(screen.getByText("로그인이 끝났다")).toBeTruthy();
  });

  test("다른 탭에서 로그인하고 돌아와 저장을 다시 누르면 같은 양식이 저장된다", async () => {
    const user = await openSignedIn(unauthorized);
    await user.type(screen.getByRole("textbox", { name: /^에이전트/ }), "-2");
    await user.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => {
      expect(barNotice().textContent).toContain("로그인이 끝났다");
    });

    // 다른 탭에서 로그인을 마치고 이 탭이 다시 보인다.
    network.use(
      http.put(SITE_PATH(), () => HttpResponse.json(siteFixture({ agent: "support-bot-2" }))),
    );
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await user.click(screen.getByRole("button", { name: "저장" }));

    expect(await screen.findByText(/저장했다/)).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "로그인이 필요하다" })).toBeNull();
    expect(screen.getByRole("textbox", { name: /^에이전트/ })).toHaveProperty(
      "value",
      "support-bot-2",
    );
  });

  test("로그인을 확인하지 못했을 때도 화면을 지키고, 저장 띠는 로그인이 끝났다고 하지 않고 다시 저장하라고 한다", async () => {
    const user = await openSignedIn(unavailable);
    await user.type(screen.getByRole("textbox", { name: /^에이전트/ }), "-2");

    await user.click(screen.getByRole("button", { name: "저장" }));

    await waitFor(() => {
      expect(barNotice().textContent).toContain("저장하지 못했다. 잠시 뒤 다시 저장한다.");
    });
    expect(screen.getByRole("textbox", { name: /^에이전트/ })).toHaveProperty(
      "value",
      "support-bot-2",
    );
    expect(screen.queryByRole("heading", { name: "로그인이 필요하다" })).toBeNull();
    expect(screen.queryByText("로그인이 끝났다")).toBeNull();
  });
});
