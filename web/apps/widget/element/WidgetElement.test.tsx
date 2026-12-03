// 페이지 안 방식의 커스텀 요소가 shadow root 에 마운트되는지 본다(web-widget 명세 Testing Decisions 1, ADR 0024 의
// 테스트 항목). 화면 동작은 위젯 페이지 시험이 light DOM 에서 이미 본다. jsdom 의 shadow root 안에서는 user-event 로 친
// 글자가 React 의 onChange 에 닿지 않아(ADR 0024), 실제 shadow 동작은 위젯 e2e 가 본다.
//
// 요소의 이름은 문서마다 한 번만 정의되므로 사례마다 다른 이름으로 정의한다.

import { UI_ROOT_ATTRIBUTE } from "@agent-os/ui";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { MODE_STORAGE_KEY } from "../lib/mode";
import { RUNTIME_PATH } from "../lib/runtime";
import { gate, network } from "../testing/network";
import { currentStores, emptyStores, seedValues } from "../testing/runtime";
import { widgetElement, type ElementSetup } from "./WidgetElement";

const BASE = new URL("https://widget.example");

// 요소는 번들이 실려 온 출처의 값 파일을 받는다. 그 출처의 값을 받은 상태로 시작한다(testing/setup.ts 가 새 보관소를 준다).
beforeEach(() => {
  seedValues(BASE);
});
let defined = 0;

/** 요소를 정의한다. 받은 것을 보관하는 곳은 지금 사례의 보관소다. 요소를 정의하기 전에 보관소를 바꿔 두어야 한다. */
function define(setup: Partial<ElementSetup> = {}): string {
  const name = `agent-os-widget-test-${String(++defined)}`;
  customElements.define(
    name,
    widgetElement({ sheets: [], baseUrl: BASE, stores: currentStores(), ...setup }),
  );
  return name;
}

function mount(name: string, attributes: Record<string, string>): HTMLElement {
  const host = document.createElement(name);
  for (const [attribute, value] of Object.entries(attributes)) {
    host.setAttribute(attribute, value);
  }
  act(() => {
    document.body.append(host);
  });
  return host;
}

function wrapper(host: HTMLElement): HTMLElement {
  const found = host.shadowRoot?.querySelector<HTMLElement>(`[${UI_ROOT_ATTRIBUTE}]`);
  if (found === null || found === undefined) {
    throw new Error("shadow root 안에 감싼 요소가 없다");
  }
  return found;
}

afterEach(() => {
  act(() => {
    document.body.replaceChildren();
  });
});

test("붙이면 open 모드의 shadow root 안 감싼 요소에 위젯이 그려지고 시트가 실린다", () => {
  const sheet = new CSSStyleSheet();
  const host = mount(define({ sheets: [sheet] }), {
    agent: "order-helper",
    heading: "주문 도우미",
    intro: "주문을 찾아 드립니다.",
  });

  expect(host.shadowRoot?.mode).toBe("open");
  expect(host.shadowRoot?.adoptedStyleSheets).toEqual([sheet]);
  const root = wrapper(host);
  expect(root.parentNode).toBe(host.shadowRoot);
  expect(within(root).getByRole("heading", { name: "주문 도우미" })).toBeTruthy();
  expect(within(root).getByText("주문을 찾아 드립니다.")).toBeTruthy();
  expect(within(root).getByRole("textbox", { name: "질문" })).toBeTruthy();
  // 위젯은 light DOM 에 아무것도 그리지 않는다.
  expect(screen.queryByRole("heading")).toBeNull();
});

test("호스트에 테마와 모드와 보통 밀도가 달리고, 속성을 바꾸면 따라간다", () => {
  const host = mount(define(), { agent: "order-helper", theme: "guncheong", mode: "dark" });
  expect(host.dataset).toMatchObject({ theme: "guncheong", mode: "dark", density: "regular" });

  act(() => {
    host.setAttribute("heading", "주문 도우미");
    host.removeAttribute("mode");
    host.setAttribute("theme", "jacho");
  });
  expect(host.dataset["theme"]).toBe("jacho");
  expect(host.dataset["mode"]).toBeUndefined();
  expect(host.dataset["density"]).toBe("regular");
  expect(within(wrapper(host)).getByRole("heading", { name: "주문 도우미" })).toBeTruthy();
});

test("agent 를 바꾸면 위젯을 새로 띄워 대화를 새로 시작하고, 다른 속성은 그 자리에서 다시 그린다", () => {
  // 대화의 상태(이어 갈 실행, 초안)는 위젯 한 벌이 든다. jsdom 의 shadow root 에서는 user-event 로 친 글자가 React 의
  // onChange 에 닿지 않아(ADR 0024) 초안 대신 입력창이 새 요소인지로 본다.
  const host = mount(define(), { agent: "order-helper" });
  const first = within(wrapper(host)).getByRole("textbox", { name: "질문" });

  act(() => {
    host.setAttribute("heading", "주문 도우미");
    host.setAttribute("theme", "jacho");
  });
  expect(within(wrapper(host)).getByRole("textbox", { name: "질문" })).toBe(first);

  act(() => {
    host.setAttribute("agent", "refund-helper");
  });
  expect(within(wrapper(host)).getByRole("textbox", { name: "질문" })).not.toBe(first);
});

test("잘못 준 agent 는 위험 알림과 막힌 입력창, 그 속성 이름을 든 console.error 를 남긴다", () => {
  const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const host = mount(define(), { agent: "Order Helper", mode: "sepia" });

  const root = wrapper(host);
  expect(within(root).getByText("위젯 설정이 올바르지 않습니다.")).toBeTruthy();
  expect(within(root).getByRole("textbox", { name: "질문" })).toHaveProperty("disabled", true);
  const logged = errors.mock.calls.map((call) => String(call[0]));
  expect(logged.filter((line) => line.startsWith("위젯 속성 agent: "))).toHaveLength(1);
  expect(logged.filter((line) => line.startsWith("위젯 속성 mode: "))).toHaveLength(1);
  // 목록 밖의 모드는 기본값으로 그린다.
  expect(host.dataset["mode"]).toBeUndefined();
});

test("번들의 기준 주소가 없으면 위험 알림과 console.error 를 남기고 입력창을 막는다", () => {
  const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const host = mount(define({ baseUrl: null }), { agent: "order-helper" });

  const root = wrapper(host);
  expect(within(root).getByText("위젯 설정이 올바르지 않습니다.")).toBeTruthy();
  expect(within(root).getByRole("textbox", { name: "질문" })).toHaveProperty("disabled", true);
  const logged = errors.mock.calls.map((call) => String(call[0]));
  expect(logged.filter((line) => line.includes("document.currentScript"))).toHaveLength(1);
});

test("값 파일은 번들이 실려 온 출처에서 받고, 받는 동안은 입력창이 막혀 있으며, 받은 상한을 따른다", async () => {
  emptyStores();
  const release = gate();
  const asked: string[] = [];
  network.use(
    http.get(new URL(RUNTIME_PATH, BASE).href, async ({ request }) => {
      asked.push(request.url);
      await release.wait;
      return HttpResponse.json({ allowedOrigins: [], requestChars: 7 });
    }),
  );
  const host = mount(define(), { agent: "order-helper" });
  const box = () => within(wrapper(host)).getByRole("textbox", { name: "질문" });

  expect(box()).toHaveProperty("disabled", true);
  release.open();
  await waitFor(() => {
    expect(box()).toHaveProperty("disabled", false);
  });

  expect(asked).toEqual(["https://widget.example/widget/runtime.json"]);
});

test("값 파일을 받아 오지 못하면 알림과 다시 시도가 서고, 누르면 다시 받는다", async () => {
  emptyStores();
  let calls = 0;
  network.use(
    http.get(new URL(RUNTIME_PATH, BASE).href, () => {
      calls += 1;
      return calls === 1
        ? new HttpResponse(null, { status: 500 })
        : HttpResponse.json({ allowedOrigins: [], requestChars: 20_000 });
    }),
  );
  const host = mount(define(), { agent: "order-helper" });
  const root = wrapper(host);

  const retry = await within(root).findByRole("button", { name: "다시 시도" });
  expect(within(root).getByText("위젯 설정을 받아 오지 못했습니다.")).toBeTruthy();
  act(() => {
    retry.click();
  });

  await waitFor(() => {
    expect(within(root).getByRole("textbox", { name: "질문" })).toHaveProperty("disabled", false);
  });
  expect(calls).toBe(2);
});

test("번들의 기준 주소가 없으면 값 파일도 받지 않는다", () => {
  // 값을 걷어 두면 요청이 나가는 즉시 setup.ts 의 처리하지 않은 요청 검사가 빨개진다.
  emptyStores();
  vi.spyOn(console, "error").mockImplementation(() => undefined);

  const host = mount(define({ baseUrl: null }), { agent: "order-helper" });

  expect(within(wrapper(host)).getByText("위젯 설정이 올바르지 않습니다.")).toBeTruthy();
});

const SETTINGS_URL = new URL("/widget-settings/shop", BASE).href;

test("site 만 주면 번들이 실려 온 출처에서 위젯 설정을 받아 그리고, 호스트에 위젯 설정의 테마와 모드를 단다", async () => {
  const asked: string[] = [];
  network.use(
    http.get(SETTINGS_URL, ({ request }) => {
      asked.push(request.url);
      return HttpResponse.json({
        schema_version: 1,
        agent: "order-helper",
        heading: "주문 도우미",
        theme: "jacho",
        mode: "dark",
        placeholder: "주문번호를 적어 주세요",
      });
    }),
  );
  const host = mount(define(), { site: "shop" });
  const box = () => within(wrapper(host)).getByRole("textbox", { name: "질문" });

  expect(box()).toHaveProperty("disabled", true);
  await waitFor(() => {
    expect(box()).toHaveProperty("disabled", false);
  });

  expect(asked).toEqual([SETTINGS_URL]);
  expect(within(wrapper(host)).getByRole("heading", { name: "주문 도우미" })).toBeTruthy();
  expect(box().getAttribute("placeholder")).toBe("주문번호를 적어 주세요");
  expect(host.dataset).toMatchObject({ theme: "jacho", mode: "dark", density: "regular" });
});

test("site 를 바꾸면 위젯 한 벌을 새로 띄우고 새 사이트의 위젯 설정을 받는다", async () => {
  network.use(
    http.get(SETTINGS_URL, () => HttpResponse.json({ schema_version: 1, agent: "order-helper" })),
    http.get(new URL("/widget-settings/other", BASE).href, () =>
      HttpResponse.json({ schema_version: 1, agent: "refund-helper", heading: "환불 도우미" }),
    ),
  );
  const host = mount(define(), { site: "shop" });
  await within(wrapper(host)).findByRole("heading", { name: "order-helper" });

  act(() => {
    host.setAttribute("site", "other");
  });

  expect(await within(wrapper(host)).findByRole("heading", { name: "환불 도우미" })).toBeTruthy();
});

/** 사이트의 위젯 설정에 응답을 걸고, 받은 요청의 주소를 적어 돌려준다. */
function serveSettings(respond: () => Response): string[] {
  const asked: string[] = [];
  network.use(
    http.get(SETTINGS_URL, ({ request }) => {
      asked.push(request.url);
      return respond();
    }),
  );
  return asked;
}

function boxOf(host: HTMLElement): HTMLElement {
  return within(wrapper(host)).getByRole("textbox", { name: "질문" });
}

test("속성이 위젯 설정보다 앞서고, 속성에 없는 항목은 위젯 설정으로 선다", async () => {
  serveSettings(() =>
    HttpResponse.json({
      schema_version: 1,
      agent: "order-helper",
      heading: "설정의 이름",
      theme: "jacho",
      mode: "dark",
      placeholder: "주문번호를 적어 주세요",
    }),
  );
  const host = mount(define(), {
    site: "shop",
    heading: "속성의 이름",
    theme: "guncheong",
    mode: "light",
  });

  await waitFor(() => {
    expect(boxOf(host)).toHaveProperty("disabled", false);
  });

  expect(within(wrapper(host)).getByRole("heading", { name: "속성의 이름" })).toBeTruthy();
  expect(within(wrapper(host)).queryByRole("heading", { name: "설정의 이름" })).toBeNull();
  expect(host.dataset).toMatchObject({ theme: "guncheong", mode: "light" });
  expect(boxOf(host).getAttribute("placeholder")).toBe("주문번호를 적어 주세요");
});

test("agent 속성이 있으면 위젯 설정의 에이전트가 틀려도 보지 않고, 속성이 없으면 올바르지 않다", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  serveSettings(() => HttpResponse.json({ schema_version: 1, agent: "Wrong Name" }));

  const given = mount(define(), { site: "shop", agent: "refund-helper" });
  await waitFor(() => {
    expect(boxOf(given)).toHaveProperty("disabled", false);
  });
  expect(within(wrapper(given)).queryByText("위젯 설정이 올바르지 않습니다.")).toBeNull();

  // 같은 사이트의 위젯 설정은 문서에서 한 번만 받아 이미 보관소에 있다.
  const absent = mount(define(), { site: "shop" });
  expect(await within(wrapper(absent)).findByText("위젯 설정이 올바르지 않습니다.")).toBeTruthy();
  expect(boxOf(absent)).toHaveProperty("disabled", true);
});

test('site 가 ".." 이면 요청을 보내지 않고 등록되지 않은 사이트처럼 다룬다', async () => {
  // 요청이 나가면 setup.ts 의 처리하지 않은 요청 검사가 빨개진다.
  const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);

  const host = mount(define(), { site: ".." });

  expect(await within(wrapper(host)).findByText("위젯 설정이 올바르지 않습니다.")).toBeTruthy();
  expect(boxOf(host)).toHaveProperty("disabled", true);
  const logged = errors.mock.calls.map((call) => String(call[0]));
  expect(logged.filter((line) => line.includes('".."'))).toHaveLength(1);
});

test("등록되지 않은 사이트는 올바르지 않음 알림과 site 를 든 console.error 를 남기고 다시 시도는 없다", async () => {
  const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const asked = serveSettings(() => new HttpResponse(null, { status: 404 }));

  const host = mount(define(), { site: "shop" });

  const root = wrapper(host);
  expect(await within(root).findByText("위젯 설정이 올바르지 않습니다.")).toBeTruthy();
  expect(within(root).queryByRole("button", { name: "다시 시도" })).toBeNull();
  expect(boxOf(host)).toHaveProperty("disabled", true);
  const logged = errors.mock.calls.map((call) => String(call[0]));
  expect(logged.filter((line) => line.includes('"shop"'))).toHaveLength(1);
  expect(asked).toHaveLength(1);
});

test("위젯 설정을 받아 오지 못하면 알림과 다시 시도가 서고, 누르면 위젯 설정만 다시 받는다", async () => {
  let calls = 0;
  serveSettings(() => {
    calls += 1;
    return calls === 1
      ? new HttpResponse(null, { status: 503 })
      : HttpResponse.json({ schema_version: 1, agent: "order-helper" });
  });
  const host = mount(define(), { site: "shop" });
  const root = wrapper(host);

  const retry = await within(root).findByRole("button", { name: "다시 시도" });
  expect(within(root).getByText("위젯 설정을 받아 오지 못했습니다.")).toBeTruthy();
  expect(boxOf(host)).toHaveProperty("disabled", true);
  act(() => {
    retry.click();
  });

  // 값 파일은 받은 상태라 다시 받으면 처리하지 않은 요청으로 빨개진다.
  await waitFor(() => {
    expect(boxOf(host)).toHaveProperty("disabled", false);
  });
  expect(calls).toBe(2);
});

test("정의되기 전에 사이트가 단 tokenProvider 를 정의된 뒤에도 든다", () => {
  const name = `agent-os-widget-test-${String(++defined)}`;
  const host = document.createElement(name);
  const provider = () => Promise.resolve("signed.token.value");
  Reflect.set(host, "tokenProvider", provider);
  document.body.append(host);

  act(() => {
    customElements.define(
      name,
      widgetElement({ sheets: [], baseUrl: BASE, stores: currentStores() }),
    );
  });

  expect(Object.hasOwn(host, "tokenProvider")).toBe(false);
  expect(Reflect.get(host, "tokenProvider")).toBe(provider);
});

test("사이트가 고지 확인을 요구하면 덮개가 서고, 확인 단추는 tokenProvider 를 까닭 notice-acknowledged 로 부른다", async () => {
  serveSettings(() =>
    HttpResponse.json({
      schema_version: 1,
      agent: "order-helper",
      notice_full: "첫 문단입니다.\n\n둘째 문단입니다.",
    }),
  );
  const user = userEvent.setup();
  const calls: unknown[] = [];
  const provider = (argument: unknown) => {
    calls.push(argument);
    return Promise.resolve(
      typeof argument === "object" &&
        argument !== null &&
        "reason" in argument &&
        argument.reason === "notice-acknowledged"
        ? "signed.token.value"
        : { status: "notice-required" },
    );
  };
  const host = mount(define(), { site: "shop" });
  Reflect.set(host, "tokenProvider", provider);

  const dialog = await within(wrapper(host)).findByRole("dialog", {
    name: "질문하기 전에 읽어 주세요",
  });
  expect(within(dialog).getByText("둘째 문단입니다.")).toBeTruthy();
  expect(calls[0]).toEqual({});

  await user.click(within(dialog).getByRole("button", { name: "확인하고 질문하기" }));

  await waitFor(() => {
    expect(within(wrapper(host)).queryByRole("dialog")).toBeNull();
  });
  expect(calls).toEqual([{}, { reason: "notice-acknowledged" }]);
});

test("떼면 그림을 걷고, 다시 붙이면 다시 그린다", () => {
  const host = mount(define(), { agent: "order-helper" });
  act(() => {
    host.remove();
  });
  expect(host.shadowRoot?.querySelector("[role=textbox], textarea")).toBeNull();

  act(() => {
    document.body.append(host);
  });
  expect(within(wrapper(host)).getByRole("textbox", { name: "질문" })).toBeTruthy();
});

test("설정 메뉴의 스위치로 고른 밝기가 호스트에 달리고 localStorage 에 남으며, 다음에 붙일 때 그 값으로 선다", async () => {
  const user = userEvent.setup();
  const host = mount(define(), { agent: "order-helper", mode: "light" });
  expect(host.dataset["mode"]).toBe("light");

  await user.click(within(wrapper(host)).getByRole("button", { name: "설정" }));
  await user.click(within(wrapper(host)).getByRole("switch", { name: "다크 모드" }));

  expect(host.dataset["mode"]).toBe("dark");
  expect(localStorage.getItem(MODE_STORAGE_KEY)).toBe("dark");

  act(() => {
    document.body.replaceChildren();
  });
  const again = mount(define(), { agent: "order-helper", mode: "light" });
  expect(again.dataset["mode"]).toBe("dark");
});

test("사이트 페이지의 빈 곳을 누르면 설정 메뉴만 닫히고 포커스가 위젯으로 끌려오지 않는다", async () => {
  const user = userEvent.setup();
  const host = mount(define(), { agent: "order-helper" });
  await user.click(within(wrapper(host)).getByRole("button", { name: "설정" }));
  expect(within(wrapper(host)).getByRole("group", { name: "설정" })).toBeTruthy();

  await user.click(document.body);
  // 위젯이 포커스를 되돌린다면 누름의 기본 동작이 끝난 뒤(setTimeout 0)에 한다. 그 뒤까지 기다려 본다.
  await act(async () => {
    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, 0);
    });
  });

  expect(within(wrapper(host)).queryByRole("group", { name: "설정" })).toBeNull();
  expect(host.shadowRoot?.activeElement ?? null).toBeNull();
});
