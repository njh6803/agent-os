// 위젯 관리 화면의 문(portal-admin 티켓 04). 어느 주소로 열든 먼저 "지금 누구인지"를 묻고, 답이 오기 전에는 틀만 그리며, 로그인했으면
// 틀과 본문을, 아니면 그 주소에서 "로그인이 필요하다" 화면을 그린다. 주 이음매다. 페이지를 jsdom 에 그리고 HTTP 만 MSW 가 받는다.

import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { SWRConfig } from "swr";
import { afterEach, describe, expect, test } from "vitest";
import { StartValuesProvider } from "../../hooks/links";
import { envelope, network, operatorPath } from "../../testing/network";
import { renderPage } from "../../testing/render";
import { OperatorScreen } from "./OperatorScreen";

const VALUES = {
  adminAddress: "https://admin.example.com:8443/",
  portalAddress: "https://visit.example.com/portal/",
};

function renderScreen() {
  return renderPage(
    <StartValuesProvider values={VALUES}>
      <OperatorScreen>
        <h1>사이트 목록 본문</h1>
      </OperatorScreen>
    </StartValuesProvider>,
  );
}

function signedIn(name = "ops-lead") {
  network.use(http.get(operatorPath("/me"), () => HttpResponse.json({ name })));
}

function signedOut() {
  network.use(
    http.get(operatorPath("/me"), () =>
      HttpResponse.json(envelope("unauthorized", "로그인하지 않았다"), { status: 401 }),
    ),
  );
  network.use(
    http.post(operatorPath("/refresh"), () =>
      HttpResponse.json(envelope("unauthorized", "로그인하지 않았다"), { status: 401 }),
    ),
  );
}

/** 탭이 다시 보이게 된 것을 흉내 낸다. */
function showTabAgain(): void {
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

/** 브라우저가 이 페이지를 보안 맥락으로 보지 않는 것을 흉내 낸다(http 주소로 연 것). */
function stubInsecureContext(): void {
  Object.defineProperty(window, "isSecureContext", { configurable: true, value: false });
}

afterEach(() => {
  Reflect.deleteProperty(window, "isSecureContext");
  Reflect.deleteProperty(document, "visibilityState");
});

describe("답이 오기 전에는", () => {
  test("틀만 그린다. 본문도 로그인이 필요하다는 화면도 그리지 않는다", async () => {
    network.use(
      http.get(operatorPath("/me"), async () => {
        await delay("infinite");
        return HttpResponse.json({ name: "never" });
      }),
    );

    renderScreen();

    const nav = await screen.findByRole("navigation", { name: "위젯 관리 화면" });
    expect(within(nav).getByRole("link", { name: "사이트" })).toBeTruthy();
    expect(screen.queryByText("사이트 목록 본문")).toBeNull();
    expect(screen.queryByRole("heading", { name: "로그인이 필요하다" })).toBeNull();
    expect(screen.queryByRole("button", { name: /ops-lead|계정/ })).toBeNull();
  });
});

describe("로그인했으면", () => {
  test("틀의 맨 아래에 계정 이름이 서고 본문이 선다", async () => {
    signedIn();

    renderScreen();

    expect(await screen.findByRole("heading", { name: "사이트 목록 본문" })).toBeTruthy();
    const account = screen.getByRole("button", { name: /ops-lead/ });
    expect(account.textContent).toContain("ops-lead");
    expect(account.textContent).toContain("Agent OS 운영자 계정");
    expect(screen.queryByRole("heading", { name: "로그인이 필요하다" })).toBeNull();
  });

  test("옆 탐색의 사이트는 지금 화면이고 테스트는 위젯 테스트 페이지를 새 탭으로 여는 링크다", async () => {
    signedIn();

    renderScreen();

    const nav = await screen.findByRole("navigation", { name: "위젯 관리 화면" });
    const sites = within(nav).getByRole("link", { name: "사이트" });
    expect(sites.getAttribute("href")).toBe("/sites");
    expect(sites.getAttribute("aria-current")).toBe("page");
    // 글자 뒤의 아이콘은 꾸밈이라 숨기고, 새 탭에서 열린다는 것을 화면 읽기 프로그램에 읽힌다.
    const test_ = within(nav).getByRole("link", { name: "테스트 (새 탭에서 열림)" });
    expect(test_.getAttribute("href")).toBe("https://visit.example.com/portal/");
    expect(test_.getAttribute("target")).toBe("_blank");
    expect(test_.getAttribute("rel")).toContain("noopener");
  });

  test("로그인 서버의 주소에서는 옆 탐색의 로그인 서버가 지금 화면이다", async () => {
    history.replaceState(null, "", "/login-servers");
    signedIn();

    renderScreen();

    const nav = await screen.findByRole("navigation", { name: "위젯 관리 화면" });
    const loginServers = within(nav).getByRole("link", { name: "로그인 서버" });
    expect(loginServers.getAttribute("aria-current")).toBe("page");
    expect(
      within(nav).getByRole("link", { name: "사이트" }).getAttribute("aria-current"),
    ).toBeNull();
  });

  test("계정 자리를 누르면 메뉴가 열린다. 로그아웃 단추는 없고 관리 화면 열기와 안내가 있다", async () => {
    signedIn();
    const user = userEvent.setup();
    renderScreen();
    await screen.findByRole("heading", { name: "사이트 목록 본문" });
    expect(screen.queryByRole("menu")).toBeNull();

    await user.click(screen.getByRole("button", { name: /ops-lead/ }));

    const menu = screen.getByRole("menu", { name: "ops-lead 계정" });
    const open = within(menu).getByRole("menuitem", { name: "관리 화면 열기 (새 탭에서 열림)" });
    expect(open.getAttribute("href")).toBe("https://admin.example.com:8443/");
    expect(open.getAttribute("target")).toBe("_blank");
    expect(
      screen.getByText(
        "로그아웃은 관리 화면에서 한다. 관리 화면에서 로그아웃하면 이 화면에서도 나간다.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: /로그아웃/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /로그아웃/ })).toBeNull();
  });

  test("Esc 로 메뉴를 닫으면 포커스가 계정 단추로 돌아온다", async () => {
    signedIn();
    const user = userEvent.setup();
    renderScreen();
    await screen.findByRole("heading", { name: "사이트 목록 본문" });
    const account = screen.getByRole("button", { name: /ops-lead/ });
    await user.click(account);

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(account);
  });
});

describe("로그인하지 않았으면", () => {
  test("그 주소에서 로그인이 필요하다는 화면이 서고 옆 탐색도 본문도 없다", async () => {
    signedOut();

    renderScreen();

    expect(await screen.findByRole("heading", { name: "로그인이 필요하다" })).toBeTruthy();
    expect(screen.queryByText("사이트 목록 본문")).toBeNull();
    expect(screen.queryByRole("navigation")).toBeNull();
    // 처음 연 화면이라 "로그인이 끝났다"는 알림이 없다.
    expect(screen.queryByText("로그인이 끝났다")).toBeNull();
    expect(screen.queryByText("로그인을 확인하지 못했다")).toBeNull();
  });

  test("관리 화면에서 로그인은 관리 화면의 주소를 새 탭으로 연다. 다시 확인도 있다", async () => {
    signedOut();

    renderScreen();

    const login = await screen.findByRole("link", {
      name: "관리 화면에서 로그인 (새 탭에서 열림)",
    });
    expect(login.getAttribute("href")).toBe("https://admin.example.com:8443/");
    expect(login.getAttribute("target")).toBe("_blank");
    expect(login.getAttribute("rel")).toContain("noopener");
    expect(screen.getByRole("button", { name: "다시 확인" })).toBeTruthy();
    expect(screen.getByText("이 탭으로 돌아오면 로그인을 다시 확인한다.")).toBeTruthy();
  });

  test("이 탭에서 로그인이 한 번 확인된 뒤 끊겼으면 로그인이 끝났다는 알림이 함께 선다", async () => {
    signedIn();
    renderScreen();
    await screen.findByRole("heading", { name: "사이트 목록 본문" });

    signedOut();
    showTabAgain();

    expect(await screen.findByRole("heading", { name: "로그인이 필요하다" })).toBeTruthy();
    const notice = screen.getByRole("status");
    expect(within(notice).getByText("로그인이 끝났다")).toBeTruthy();
    expect(screen.queryByText("사이트 목록 본문")).toBeNull();
    expect(screen.getByRole("link", { name: /관리 화면에서 로그인/ })).toBeTruthy();
  });
});

describe("위젯 관리 서버가 로그인을 확인하지 못했다고 답하면", () => {
  test.each([
    [
      "503",
      () =>
        HttpResponse.json(envelope("service_unavailable", "Agent OS 가 답하지 않았다"), {
          status: 503,
        }),
    ],
    [
      "서버 오류",
      () => HttpResponse.json(envelope("internal_error", "서버 오류"), { status: 500 }),
    ],
    ["닿지 못함", () => HttpResponse.error()],
  ])(
    "%s: 로그인을 확인하지 못했다는 알림과 다시 확인만 보이고 로그인이 끝났다고 하지 않는다",
    async (_name, reply) => {
      network.use(http.get(operatorPath("/me"), reply));

      renderScreen();

      expect(await screen.findByText("로그인을 확인하지 못했다")).toBeTruthy();
      expect(screen.getByRole("heading", { name: "로그인이 필요하다" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "다시 확인" })).toBeTruthy();
      expect(screen.queryByRole("link", { name: /관리 화면에서 로그인/ })).toBeNull();
      expect(screen.queryByText("로그인이 끝났다")).toBeNull();
    },
  );

  test("로그인한 화면을 쓰다 다시 확인이 실패해도 로그인이 끝났다고 하지 않는다", async () => {
    signedIn();
    renderScreen();
    await screen.findByRole("heading", { name: "사이트 목록 본문" });

    network.use(
      http.get(operatorPath("/me"), () =>
        HttpResponse.json(envelope("service_unavailable", "답하지 않았다"), { status: 503 }),
      ),
    );
    showTabAgain();

    expect(await screen.findByText("로그인을 확인하지 못했다")).toBeTruthy();
    expect(screen.queryByText("로그인이 끝났다")).toBeNull();
  });
});

describe("https 가 아닌 주소로 열었으면", () => {
  test("요청을 보내지 않고 이 주소에서는 로그인할 수 없다고 보인다. 버튼은 없다", async () => {
    stubInsecureContext();
    let asked = 0;
    network.use(
      http.get(operatorPath("/me"), () => {
        asked += 1;
        return HttpResponse.json({ name: "ops-lead" });
      }),
    );

    renderScreen();

    expect(await screen.findByText("이 주소에서는 로그인할 수 없다")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "로그인이 필요하다" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "다시 확인" })).toBeNull();
    expect(screen.queryByRole("link", { name: /관리 화면에서 로그인/ })).toBeNull();
    showTabAgain();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(asked).toBe(0);
  });

  test("서버가 미리 그려 둔 화면을 이어받는 때에도 요청을 보내지 않는다", async () => {
    stubInsecureContext();
    let asked = 0;
    network.use(
      http.get(operatorPath("/me"), () => {
        asked += 1;
        return HttpResponse.json({ name: "ops-lead" });
      }),
    );
    const page = (
      <SWRConfig value={{ provider: () => new Map() }}>
        <StartValuesProvider values={VALUES}>
          <OperatorScreen>
            <h1>사이트 목록 본문</h1>
          </OperatorScreen>
        </StartValuesProvider>
      </SWRConfig>
    );
    const container = document.createElement("div");
    container.innerHTML = renderToString(page);
    document.body.append(container);

    try {
      act(() => {
        hydrateRoot(container, page);
      });

      expect(await within(container).findByText("이 주소에서는 로그인할 수 없다")).toBeTruthy();
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(asked).toBe(0);
    } finally {
      container.remove();
    }
  });
});

describe("다시 확인하는 때", () => {
  test("탭이 다시 보이게 되면 다시 묻고, 그 사이에 로그인했으면 새로 고치지 않아도 본문이 선다", async () => {
    signedOut();
    renderScreen();
    await screen.findByRole("heading", { name: "로그인이 필요하다" });

    signedIn("kim.dev");
    showTabAgain();

    expect(await screen.findByRole("heading", { name: "사이트 목록 본문" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /kim\.dev/ })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "로그인이 필요하다" })).toBeNull();
  });

  test("탭이 보이지 않게 될 때는 묻지 않는다", async () => {
    let asked = 0;
    network.use(
      http.get(operatorPath("/me"), () => {
        asked += 1;
        return HttpResponse.json({ name: "ops-lead" });
      }),
    );
    renderScreen();
    await screen.findByRole("heading", { name: "사이트 목록 본문" });

    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    fireEvent.focus(window);
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(asked).toBe(1);
  });

  test("다시 확인을 누르면 다시 묻고 그 사이에 로그인했으면 본문이 선다", async () => {
    signedOut();
    const user = userEvent.setup();
    renderScreen();
    await screen.findByRole("heading", { name: "로그인이 필요하다" });

    signedIn();
    await user.click(screen.getByRole("button", { name: "다시 확인" }));

    expect(await screen.findByRole("heading", { name: "사이트 목록 본문" })).toBeTruthy();
  });

  test("다시 확인하는 동안에는 단추가 불러오는 중이고 보인 화면은 그대로다", async () => {
    signedOut();
    const user = userEvent.setup();
    renderScreen();
    await screen.findByRole("heading", { name: "로그인이 필요하다" });

    network.use(
      http.get(operatorPath("/me"), async () => {
        await delay("infinite");
        return HttpResponse.json({ name: "never" });
      }),
    );
    await user.click(screen.getByRole("button", { name: "다시 확인" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "다시 확인" }).getAttribute("aria-busy")).toBe(
        "true",
      );
    });
    expect(screen.getByRole("heading", { name: "로그인이 필요하다" })).toBeTruthy();
  });
});
