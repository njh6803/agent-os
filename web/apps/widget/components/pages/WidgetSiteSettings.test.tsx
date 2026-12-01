// 태그에 `site` 만 적으면 위젯이 그 사이트의 위젯 설정을 받아 와 그린다(widget-login-state 티켓 03). iframe 방식의 질의로
// 본다. 페이지 안 방식의 속성은 element/WidgetElement.test.tsx 가 본다. 이 티켓에서 화면에 닿는 것은 에이전트, 이름, 소개,
// 테마, 처음 밝기, 입력창 안내 문구다. 값 파일은 사례마다 받은 상태로 시작하고(testing/setup.ts) 위젯 설정만 응답을 흉내
// 낸다. 가짜는 HTTP(MSW)뿐이다.

import { cleanup, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, test, vi } from "vitest";
import { RUNTIME_PATH } from "../../lib/runtime";
import { gate, network } from "../../testing/network";
import { emptyStores, resetStores } from "../../testing/runtime";
import { SITE_ORIGIN, serveTokens } from "../../testing/site";
import {
  advance,
  ask,
  FINISHED,
  onStart,
  openWidget,
  requestBox,
  sendButton,
} from "../../testing/widget";

const SETTINGS_URL = new URL("/widget-settings/shop", window.location.origin).href;
const VALUES_URL = new URL(RUNTIME_PATH, window.location.origin).href;

/** 값 파일에 응답을 걸고, 받은 요청의 수를 세어 돌려준다. 사례가 보관소를 비운 뒤에 쓴다. */
function serveValues(respond: () => Response): { count: number } {
  const asked = { count: 0 };
  network.use(
    http.get(VALUES_URL, () => {
      asked.count += 1;
      return respond();
    }),
  );
  return asked;
}

function goodValues(): Response {
  return HttpResponse.json({ allowedOrigins: [SITE_ORIGIN], requestChars: 20_000 });
}

/** 위젯 관리 서버가 주는 답. 칸을 덮어 쓴다. */
function body(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schema_version: 1,
    agent: "order-helper",
    heading: "주문 도우미",
    intro: "주문, 배송, 환불을 물어볼 수 있습니다.",
    theme: "jacho",
    mode: "dark",
    placeholder: "주문번호를 적어 주세요",
    ...overrides,
  };
}

/** 사이트의 위젯 설정에 응답을 걸고, 받은 요청을 적어 돌려준다. */
function serveSettings(respond: () => Response | Promise<Response>): Request[] {
  const asked: Request[] = [];
  network.use(
    http.get(SETTINGS_URL, ({ request }) => {
      asked.push(request.clone());
      return respond();
    }),
  );
  return asked;
}

/** 위젯이 남긴 console.error. */
function captureErrors(): string[] {
  const errors: string[] = [];
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    errors.push(args.map(String).join(" "));
  });
  return errors;
}

function isDisabled(element: HTMLElement): boolean {
  return "disabled" in element && element.disabled === true;
}

async function opened(): Promise<void> {
  await waitFor(() => {
    expect(isDisabled(requestBox())).toBe(false);
  });
}

function rootAttributes() {
  const { theme, mode } = document.documentElement.dataset;
  return { theme, mode };
}

describe("받아 와 그린다", () => {
  test("site 만 주면 위젯 설정의 에이전트, 이름, 소개, 테마, 처음 밝기, 입력창 안내 문구로 그린다", async () => {
    serveSettings(() => HttpResponse.json(body()));
    const errors = captureErrors();

    openWidget("site=shop");
    await opened();

    expect(screen.getByRole("heading", { name: "주문 도우미" })).toBeTruthy();
    expect(screen.getByText("주문, 배송, 환불을 물어볼 수 있습니다.")).toBeTruthy();
    expect(requestBox().getAttribute("placeholder")).toBe("주문번호를 적어 주세요");
    expect(rootAttributes()).toEqual({ theme: "jacho", mode: "dark" });
    expect(errors).toEqual([]);
  });

  test("임베드 속성이 위젯 설정보다 앞선다", async () => {
    serveSettings(() => HttpResponse.json(body()));

    openWidget(
      new URLSearchParams({
        site: "shop",
        heading: "직접 쓴 이름",
        intro: "직접 쓴 소개",
        theme: "guncheong",
        mode: "light",
      }).toString(),
    );
    await opened();

    expect(screen.getByRole("heading", { name: "직접 쓴 이름" })).toBeTruthy();
    expect(screen.getByText("직접 쓴 소개")).toBeTruthy();
    expect(rootAttributes()).toEqual({ theme: "guncheong", mode: "light" });
    // 안내 문구에는 임베드 속성이 없어 위젯 설정이 그대로 선다.
    expect(requestBox().getAttribute("placeholder")).toBe("주문번호를 적어 주세요");
  });

  test("위젯 설정이 주지 않은 항목은 기본값으로 그린다", async () => {
    serveSettings(() =>
      HttpResponse.json({ schema_version: 1, agent: "order-helper", theme: null, mode: null }),
    );

    openWidget("site=shop");
    await opened();

    expect(screen.getByRole("heading", { name: "order-helper" })).toBeTruthy();
    expect(screen.getByText("아래 입력창에 적어 보내 주세요.")).toBeTruthy();
    expect(requestBox().getAttribute("placeholder")).toBe("무엇을 도와드릴까요?");
    expect(rootAttributes()).toEqual({ theme: "nokcheong", mode: undefined });
  });

  test("에이전트 속성이 있으면 위젯 설정의 에이전트는 보지 않는다", async () => {
    serveSettings(() => HttpResponse.json(body({ agent: "Wrong Name" })));
    const errors = captureErrors();

    openWidget("site=shop&agent=refund-helper");
    await opened();

    // 위젯 설정의 에이전트는 패턴 밖이지만 속성이 앞서 문제가 되지 않는다. 이름은 위젯 설정의 것이 선다.
    expect(screen.getByRole("heading", { name: "주문 도우미" })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(errors).toEqual([]);
  });

  test("받은 뒤 같은 문서에서 다시 그려도 위젯 설정을 다시 받지 않는다", async () => {
    const asked = serveSettings(() => HttpResponse.json(body()));
    openWidget("site=shop");
    await opened();

    cleanup();
    openWidget("site=shop");
    await opened();

    expect(asked).toHaveLength(1);
  });

  test("쿠키와 자격 증명과 인증 머리를 싣지 않고 받는다", async () => {
    // MSW 가 요청을 다시 지어 `credentials` 가 가려져, 전역 fetch 에 준 요청을 본다.
    const fetched = vi.spyOn(globalThis, "fetch");
    const asked = serveSettings(() => HttpResponse.json(body()));

    openWidget("site=shop");
    await opened();

    expect(asked).toHaveLength(1);
    const own = fetched.mock.calls
      .map(([input]) => input)
      .filter((input): input is Request => input instanceof Request && input.url === SETTINGS_URL);
    expect(own.map((request) => request.credentials)).toEqual(["omit"]);
    expect(own[0]?.headers.has("Authorization")).toBe(false);
    expect(asked[0]?.headers.has("Authorization")).toBe(false);
  });
});

describe("받는 동안", () => {
  test("틀만 그리고 입력을 막으며, 받으면 열린다", async () => {
    const release = gate();
    serveSettings(async () => {
      await release.wait;
      return HttpResponse.json(body());
    });

    openWidget("site=shop");

    // 값 파일은 받았지만 위젯 설정이 아직이다. 위쪽 띠의 이름도 첫 화면의 안내도 받은 뒤에 선다.
    expect(isDisabled(requestBox())).toBe(true);
    expect(isDisabled(sendButton())).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("아래 입력창에 적어 보내 주세요.")).toBeNull();

    release.open();
    await opened();
    expect(screen.getByRole("heading", { name: "주문 도우미" })).toBeTruthy();
  });

  test("위젯 설정만 늦어도 받기 전에는 부모 창에 토큰을 묻지 않고, 받은 뒤에 저장한 대화를 되살린다", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    // 먼저 위젯 설정을 받은 상태로 대화하고 새로 고친다. 저장이 남는다.
    serveSettings(() => HttpResponse.json(body()));
    const tokens = serveTokens();
    onStart(() => FINISHED());
    const first = openWidget("site=shop");
    await opened();
    await ask(first, "배송은 언제 오나요?");
    await screen.findByText("도착 예정입니다.", { selector: "ol p" });
    cleanup();
    // 값 파일은 받은 채로 두고 위젯 설정만 새로 받게 한다.
    resetStores(new URL(window.location.origin));
    const askedBefore = tokens.length;

    const release = gate();
    serveSettings(async () => {
      await release.wait;
      return HttpResponse.json(body());
    });
    openWidget("site=shop");
    // 에이전트가 위젯 설정에서 오므로, 위젯 설정을 받기 전에는 토큰을 묻지 않아 저장한 대화도 되살리지 않는다.
    await advance(50);
    expect(tokens).toHaveLength(askedBefore);
    expect(screen.queryByText("도착 예정입니다.", { selector: "ol p" })).toBeNull();

    release.open();
    await screen.findByText("도착 예정입니다.", { selector: "ol p" });
    expect(tokens.length).toBeGreaterThan(askedBefore);
  });
});

describe("등록되지 않은 사이트(404)", () => {
  test('"올바르지 않습니다" 알림이 서고 "다시 시도"는 없으며 입력이 막히고 site 이름을 든 console.error 를 남긴다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const errors = captureErrors();
    const asked = serveSettings(() => new HttpResponse(null, { status: 404 }));

    openWidget("site=shop");

    expect(await screen.findByText("위젯 설정이 올바르지 않습니다.")).toBeTruthy();
    expect(screen.getByText("사이트 관리자에게 알려 주세요.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "다시 시도" })).toBeNull();
    expect(isDisabled(requestBox())).toBe(true);
    expect(errors.filter((line) => line.includes('"shop"'))).toHaveLength(1);
    await advance(60_000);
    expect(asked).toHaveLength(1);
  });

  for (const site of [".", ".."]) {
    test(`site 가 ${JSON.stringify(site)} 이면 요청을 보내지 않고 등록되지 않은 사이트처럼 다룬다`, async () => {
      const errors = captureErrors();

      openWidget(new URLSearchParams({ site }).toString());

      // 요청이 나가면 setup.ts 의 처리하지 않은 요청 검사가 빨개진다.
      expect(await screen.findByText("위젯 설정이 올바르지 않습니다.")).toBeTruthy();
      expect(isDisabled(requestBox())).toBe(true);
      expect(errors.filter((line) => line.includes(JSON.stringify(site)))).toHaveLength(1);
    });
  }

  test("위젯 설정에 에이전트가 없고 속성도 없으면 올바르지 않다", async () => {
    serveSettings(() => HttpResponse.json(body({ agent: null })));
    const errors = captureErrors();

    openWidget("site=shop");

    expect(await screen.findByText("위젯 설정이 올바르지 않습니다.")).toBeTruthy();
    expect(isDisabled(requestBox())).toBe(true);
    expect(errors.filter((line) => line.startsWith("위젯 설정 agent: "))).toHaveLength(1);
  });

  test("위젯 설정의 에이전트가 플러그인 이름의 패턴 밖이면 올바르지 않다", async () => {
    serveSettings(() => HttpResponse.json(body({ agent: "Order Helper" })));
    const errors = captureErrors();

    openWidget("site=shop");

    expect(await screen.findByText("위젯 설정이 올바르지 않습니다.")).toBeTruthy();
    expect(errors.filter((line) => line.includes('"Order Helper"'))).toHaveLength(1);
  });
});

describe("다시 받으면 풀릴 수 있는 실패", () => {
  const FAILURES: readonly (readonly [string, () => Response])[] = [
    ["요청이 실패했다", () => HttpResponse.error()],
    ["500 이다", () => new HttpResponse(null, { status: 500 })],
    ["404 가 아닌 다른 200 밖의 답이다", () => new HttpResponse(null, { status: 403 })],
    ["JSON 이 아니다", () => HttpResponse.text("<html>")],
    ["판이 모르는 것이다", () => HttpResponse.json(body({ schema_version: 2 }))],
    ["판이 글자다", () => HttpResponse.json(body({ schema_version: "1" }))],
    ["아는 칸의 꼴이 틀리다", () => HttpResponse.json(body({ example_questions: "질문" }))],
    ["답이 목록이다", () => HttpResponse.json([])],
  ];

  for (const [name, respond] of FAILURES) {
    test(`${name}. 알림과 "다시 시도"가 서고 입력이 막히며 스스로 다시 받지 않는다`, async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      const asked = serveSettings(respond);

      openWidget("site=shop");

      expect(await screen.findByText("위젯 설정을 받아 오지 못했습니다.")).toBeTruthy();
      expect(screen.getByRole("button", { name: "다시 시도" })).toBeTruthy();
      expect(isDisabled(requestBox())).toBe(true);
      await advance(60_000);
      expect(asked).toHaveLength(1);
    });
  }

  test("옮기지 못한 답은 까닭을 든 console.error 를 남긴다", async () => {
    const errors = captureErrors();
    serveSettings(() => HttpResponse.json(body({ schema_version: 2 })));

    openWidget("site=shop");

    await screen.findByText("위젯 설정을 받아 오지 못했습니다.");
    expect(errors.filter((line) => line.includes("schema_version"))).toHaveLength(1);
  });

  test("10초 안에 답이 없으면 받지 못한 것이다", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveSettings(() => new Promise<Response>(() => {}));
    openWidget("site=shop");

    await advance(9_000);
    expect(screen.queryByText("위젯 설정을 받아 오지 못했습니다.")).toBeNull();

    await advance(1_000);
    expect(await screen.findByText("위젯 설정을 받아 오지 못했습니다.")).toBeTruthy();
  });

  test('"다시 시도"는 실패한 위젯 설정만 다시 받고, 받으면 열린다', async () => {
    const release = gate();
    let calls = 0;
    // 값 파일은 받은 상태라 다시 받으면 처리하지 않은 요청으로 빨개진다.
    const asked = serveSettings(async () => {
      calls += 1;
      if (calls === 1) {
        return new HttpResponse(null, { status: 503 });
      }
      await release.wait;
      return HttpResponse.json(body());
    });
    const user = openWidget("site=shop");
    await user.click(await screen.findByRole("button", { name: "다시 시도" }));

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "다시 시도" })).toBeNull();
    });
    expect(screen.queryByText("위젯 설정을 받아 오지 못했습니다.")).toBeNull();
    expect(isDisabled(requestBox())).toBe(true);

    release.open();
    await opened();
    expect(asked).toHaveLength(2);
  });

  test('값 파일만 실패하면 "다시 시도"는 값 파일만 다시 받는다', async () => {
    emptyStores();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const settings = serveSettings(() => HttpResponse.json(body()));
    let calls = 0;
    const values = serveValues(() => {
      calls += 1;
      return calls === 1 ? new HttpResponse(null, { status: 503 }) : goodValues();
    });
    const user = openWidget("site=shop");

    await user.click(await screen.findByRole("button", { name: "다시 시도" }));

    await opened();
    expect(values.count).toBe(2);
    // 받아 둔 위젯 설정은 다시 받지 않는다.
    expect(settings).toHaveLength(1);
  });

  test('둘 다 실패하면 한 번 누른 "다시 시도"가 둘 다 다시 받는다', async () => {
    emptyStores();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    let settingsCalls = 0;
    const settings = serveSettings(() => {
      settingsCalls += 1;
      return settingsCalls === 1
        ? new HttpResponse(null, { status: 503 })
        : HttpResponse.json(body());
    });
    let valuesCalls = 0;
    const values = serveValues(() => {
      valuesCalls += 1;
      return valuesCalls === 1 ? new HttpResponse(null, { status: 503 }) : goodValues();
    });
    const user = openWidget("site=shop");

    await user.click(await screen.findByRole("button", { name: "다시 시도" }));

    await opened();
    expect(values.count).toBe(2);
    expect(settings).toHaveLength(2);
  });
});

describe("고르는 값과 주소", () => {
  test("목록 밖의 테마는 기본 테마로 그리고 항목의 이름을 든 console.error 를 남긴다", async () => {
    serveSettings(() => HttpResponse.json(body({ theme: "purple", mode: null })));
    const errors = captureErrors();

    openWidget("site=shop");
    await opened();

    expect(rootAttributes()).toEqual({ theme: "nokcheong", mode: undefined });
    expect(errors.filter((line) => line.startsWith("위젯 설정 theme: "))).toHaveLength(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("형식을 지나지 못한 주소는 없는 것으로 담고 항목의 이름을 든 console.error 를 남긴다", async () => {
    serveSettings(() => HttpResponse.json(body({ login_url: "javascript:alert(1)" })));
    const errors = captureErrors();

    openWidget("site=shop");
    await opened();

    expect(errors.filter((line) => line.startsWith("위젯 설정 login_url: "))).toHaveLength(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("모르는 칸은 무시한다", async () => {
    serveSettings(() => HttpResponse.json(body({ future_field: { a: 1 } })));
    const errors = captureErrors();

    openWidget("site=shop");
    await opened();

    expect(errors).toEqual([]);
  });
});
