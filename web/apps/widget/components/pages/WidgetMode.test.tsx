// 위쪽 띠 설정 메뉴의 다크 모드 스위치(widget-login-state 티켓 04). iframe 방식의 질의로 본다. 페이지 안 방식은
// element/WidgetElement.test.tsx 가 본다. 사람이 고른 밝기는 `localStorage` 의 한 키에 남고, 임베드 속성과 위젯 설정의
// 처음 밝기보다 앞선다. 위젯 설정이 스위치를 숨겼으면 설정 단추도 없고 저장소를 읽지도 쓰지도 않는다. 가짜는 HTTP(MSW)뿐이다.

import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, test, vi } from "vitest";
import { MODE_STORAGE_KEY } from "../../lib/mode";
import { network } from "../../testing/network";
import { openWidget, requestBox } from "../../testing/widget";

const SETTINGS_URL = new URL("/widget-settings/shop", window.location.origin).href;

function serveSettings(overrides: Record<string, unknown> = {}): void {
  network.use(
    http.get(SETTINGS_URL, () =>
      HttpResponse.json({ schema_version: 1, agent: "order-helper", ...overrides }),
    ),
  );
}

function isDisabled(element: HTMLElement): boolean {
  return "disabled" in element && element.disabled === true;
}

async function opened(): Promise<void> {
  await waitFor(() => {
    expect(isDisabled(requestBox())).toBe(false);
  });
}

function rootMode(): string | undefined {
  return document.documentElement.dataset.mode;
}

/** 설정 메뉴를 열고 다크 모드 스위치를 돌려준다. */
async function openMenu(user: ReturnType<typeof openWidget>): Promise<HTMLInputElement> {
  await user.click(screen.getByRole("button", { name: "설정" }));
  const toggle = within(screen.getByRole("group", { name: "설정" })).getByRole("switch", {
    name: "다크 모드",
  });
  if (!(toggle instanceof HTMLInputElement)) {
    throw new Error("다크 모드 스위치가 입력 요소가 아니다");
  }
  return toggle;
}

describe("스위치로 고른다", () => {
  test("스위치를 켜면 어두워지고 고른 값이 localStorage 에 남는다", async () => {
    const user = openWidget();
    await opened();
    const toggle = await openMenu(user);
    expect(toggle.checked).toBe(false);

    await user.click(toggle);

    expect(rootMode()).toBe("dark");
    expect(toggle.checked).toBe(true);
    expect(localStorage.getItem(MODE_STORAGE_KEY)).toBe("dark");

    await user.click(toggle);

    expect(rootMode()).toBe("light");
    expect(localStorage.getItem(MODE_STORAGE_KEY)).toBe("light");
  });

  test("남은 값이 있으면 열릴 때부터 그 밝기로 그리고 스위치도 그대로 켜져 있다", async () => {
    localStorage.setItem(MODE_STORAGE_KEY, "dark");

    const user = openWidget();
    await opened();

    expect(rootMode()).toBe("dark");
    expect((await openMenu(user)).checked).toBe(true);
  });

  test("남은 값은 임베드 속성의 mode 보다 앞선다", async () => {
    localStorage.setItem(MODE_STORAGE_KEY, "dark");

    openWidget(new URLSearchParams({ agent: "order-helper", mode: "light" }).toString());
    await opened();

    expect(rootMode()).toBe("dark");
  });

  test("메뉴는 Esc 로 닫히고 포커스가 설정 단추로 돌아온다", async () => {
    const user = openWidget();
    await opened();
    const toggle = await openMenu(user);
    // 포커스를 메뉴 안의 스위치로 옮긴 뒤 닫아야 "단추로 돌아온다"가 단추에 남아 있던 포커스와 가려진다.
    await user.tab();
    expect(document.activeElement).toBe(toggle);

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("group", { name: "설정" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "설정" }));
  });

  test("설정 단추를 다시 누르면 메뉴가 닫히고 단추가 닫혔다고 알린다", async () => {
    const user = openWidget();
    await opened();
    await openMenu(user);
    const button = screen.getByRole("button", { name: "설정" });
    expect(button.getAttribute("aria-expanded")).toBe("true");

    await user.click(button);

    expect(screen.queryByRole("group", { name: "설정" })).toBeNull();
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });

  test("메뉴 밖의 포커스를 받지 않는 자리를 누르면 닫히고 포커스가 설정 단추에 남는다", async () => {
    // 이름 글자는 포커스를 받지 않아 포커스가 빠지는 길(onBlur)로는 닫히지 않는다. 바깥 누름 처리기가 닫는 길이다.
    const user = openWidget();
    await opened();
    await openMenu(user);
    await user.tab();

    await user.click(screen.getByRole("heading", { name: "주문 도우미" }));

    expect(screen.queryByRole("group", { name: "설정" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "설정" }));
  });

  test("메뉴 밖의 포커스를 받는 자리를 누르면 닫히고 그 자리가 포커스를 받는다", async () => {
    const user = openWidget();
    await opened();
    await openMenu(user);

    await user.click(requestBox());

    expect(screen.queryByRole("group", { name: "설정" })).toBeNull();
    expect(document.activeElement).toBe(requestBox());
  });
});

/** 기기의 설정이 어둡다고만 말하는 가짜 질의. jsdom 에는 `matchMedia` 가 없어 정의로 세우고 사례마다 지운다. 다른 질의에는 아니라고 답한다. */
function deviceIsDark(): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList => ({
      matches: query === "(prefers-color-scheme: dark)",
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}

describe("기기의 설정", () => {
  afterEach(() => {
    Reflect.deleteProperty(window, "matchMedia");
  });

  test("고른 값도 속성도 없으면 기기가 어두울 때 스위치가 켜진 채 시작한다", async () => {
    deviceIsDark();

    const user = openWidget();
    await opened();

    expect((await openMenu(user)).checked).toBe(true);
  });

  test("기기가 어두워도 남은 값이 밝음이면 그 값이 앞서고 스위치도 꺼져 있다", async () => {
    deviceIsDark();
    localStorage.setItem(MODE_STORAGE_KEY, "light");

    const user = openWidget();
    await opened();

    expect(rootMode()).toBe("light");
    expect((await openMenu(user)).checked).toBe(false);
  });
});

describe("위젯 설정과 함께", () => {
  test("위젯 설정의 처음 밝기를 따르고 남은 값이 있으면 그것이 앞선다", async () => {
    serveSettings({ mode: "dark" });
    openWidget("site=shop");
    await opened();
    expect(rootMode()).toBe("dark");

    cleanup();
    localStorage.setItem(MODE_STORAGE_KEY, "light");
    openWidget("site=shop");
    await opened();
    expect(rootMode()).toBe("light");
  });

  test("임베드 속성의 mode 가 위젯 설정의 처음 밝기보다 앞선다", async () => {
    serveSettings({ mode: "dark" });

    openWidget("site=shop&mode=light");
    await opened();

    expect(rootMode()).toBe("light");
  });

  test("스위치를 숨긴 위젯은 설정 단추도 없고 남은 값도 쓰지 않는다", async () => {
    serveSettings({ mode: "light", hide_mode_switch: true });
    localStorage.setItem(MODE_STORAGE_KEY, "dark");
    const reads = vi.spyOn(Storage.prototype, "getItem");

    openWidget("site=shop");
    await opened();

    expect(screen.queryByRole("button", { name: "설정" })).toBeNull();
    expect(rootMode()).toBe("light");
    expect(reads).not.toHaveBeenCalledWith(MODE_STORAGE_KEY);
  });

  test("위젯 설정을 받는 동안과 받지 못했을 때는 설정 단추를 그리지 않는다", async () => {
    network.use(http.get(SETTINGS_URL, () => HttpResponse.json({}, { status: 500 })));

    openWidget("site=shop");
    await screen.findByText("위젯 설정을 받아 오지 못했습니다.");

    expect(screen.queryByRole("button", { name: "설정" })).toBeNull();
  });
});

describe("저장소를 쓸 수 없을 때", () => {
  test("읽지 못하면 고른 값이 없는 것으로 보고 기기의 설정으로 그린다", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("막혔다");
    });

    openWidget();
    await opened();

    expect(rootMode()).toBeUndefined();
    expect(screen.getByRole("button", { name: "설정" })).toBeTruthy();
  });

  test("쓰지 못해도 이 화면이 살아 있는 동안은 고른 값을 쓴다", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("막혔다");
    });
    const user = openWidget();
    await opened();

    await user.click(await openMenu(user));

    expect(rootMode()).toBe("dark");
  });
});
