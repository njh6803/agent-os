// 사이트가 위젯 주소를 창으로 열면 그 창 전체가 위젯이 되고 연 페이지에 토큰을 묻는다(widget-login-state 티켓 11, URL 방식).
// 위젯 페이지는 다른 문서 안에 있으면 iframe 방식으로 부모 창에, 최상위 창이면 URL 방식으로 자기를 연 창(`window.opener`)에
// 묻는다. 시험은 jsdom 의 `window.parent` 와 `window.opener` 를 바꿔 둘을 가르고(testing/site.ts), 가짜는 HTTP(MSW)와 사이트의
// 창뿐이다. 물을 곳이 없을 때의 문장은 연 창이 없거나 닫혔거나 10초 안에 답이 없을 때 서고, 그 화면에서 로그인 상태 줄의
// 단추와 "새 대화"와 입력창이 막힌다.

import { act, cleanup, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, test, vi } from "vitest";
import { network, rejection } from "../../testing/network";
import {
  onTokenRequest,
  post,
  sent,
  serveTokens,
  siteToken,
  stranger,
  timedToken,
  useFrameParent,
  useOpenedWindow,
} from "../../testing/site";
import {
  advance,
  ask,
  FINISHED,
  findOutput,
  onContinue,
  onLogout,
  onStart,
  openWidget,
  requestBox,
  STORAGE_KEY,
  untilSaved,
} from "../../testing/widget";

const SENTENCE = "이 창을 연 페이지에서 다시 열어 주세요.";
const LOGIN_URL = "https://shop.example/login";
const LOGOUT_URL = "https://shop.example/logout";
const SETTINGS_URL = new URL("/widget-settings/shop", window.location.origin).href;

function serveSettings(overrides: Record<string, unknown> = {}): void {
  network.use(
    http.get(SETTINGS_URL, () =>
      HttpResponse.json({
        schema_version: 1,
        agent: "order-helper",
        heading: "주문 도우미",
        login_url: LOGIN_URL,
        logout_url: LOGOUT_URL,
        ...overrides,
      }),
    ),
  );
}

function isDisabled(element: HTMLElement): boolean {
  return "disabled" in element && element.disabled === true;
}

function line(): HTMLElement {
  return screen.getByRole("group", { name: "로그인 상태" });
}

function signedInAnswer(name = "김하나"): Record<string, unknown> {
  return { token: timedToken("signed-in", 120), signedIn: true, name };
}

/** 토큰 요청마다 `answer()` 의 답으로 사이트가 답한다. 새 토큰이 필요하면 호출마다 새로 짓는 함수를 준다. */
function serveAnswers(answer: () => Record<string, unknown>): void {
  onTokenRequest(({ id }) => {
    post({ type: "agent-os/token", id, ...answer() });
  });
}

describe("묻는 상대", () => {
  test("최상위 창이면 자기를 연 창에 묻고, 묻는 메시지는 type 과 id 뿐이며 대상 출처는 별표다", async () => {
    useOpenedWindow();
    const token = siteToken("from-opener");
    serveTokens(token);
    const seen = onStart(FINISHED);
    const user = openWidget();

    await ask(user, "배송 어디쯤이에요?");

    await findOutput("도착 예정입니다.");
    expect(seen.map((request) => request.authorization)).toEqual([`Bearer ${token}`]);
    expect(sent.length).toBeGreaterThan(0);
    for (const { to, message, targetOrigin } of sent) {
      expect(to).toBe("opener");
      expect(targetOrigin).toBe("*");
      expect(
        typeof message === "object" && message !== null ? Object.keys(message).sort() : null,
      ).toEqual(["id", "type"]);
    }
  });

  test("iframe 안의 창이면 연 창이 있어도 부모 창에 묻는다", async () => {
    const parent = useFrameParent();
    // `useFrameParent` 가 연 창을 걷으므로 그 뒤에 심어야 연 창이 있는 iframe 이 된다.
    Object.defineProperty(window, "opener", { configurable: true, value: stranger() });
    serveTokens(siteToken("from-parent"));
    onStart(FINISHED);
    const user = openWidget();

    await ask(user, "배송 어디쯤이에요?");

    await findOutput("도착 예정입니다.");
    expect(parent).not.toBe(window);
    expect(sent.length).toBeGreaterThan(0);
    expect(sent.every(({ to }) => to === "parent")).toBe(true);
  });

  test("연 창이 아닌 창의 답과 허용 출처가 아닌 출처의 답은 받지 않는다", async () => {
    useOpenedWindow();
    const outsider = stranger();
    onTokenRequest(({ id }) => {
      post({ type: "agent-os/token", id, token: siteToken("other-window") }, { source: outsider });
      post(
        { type: "agent-os/token", id, token: siteToken("other-origin") },
        { origin: "https://evil.example" },
      );
      post({ type: "agent-os/token", id, token: siteToken("right") });
    });
    const seen = onStart(FINISHED);
    const user = openWidget();

    await ask(user, "배송 어디쯤이에요?");

    await findOutput("도착 예정입니다.");
    expect(seen.map((request) => request.authorization)).toEqual([`Bearer ${siteToken("right")}`]);
  });
});

describe("물을 곳이 없을 때", () => {
  test("주소를 직접 열어 연 창이 없으면 묻지 않고 곧바로 문장을 보이고 입력창을 막는다", async () => {
    useOpenedWindow({ opener: false });
    serveTokens();
    openWidget();

    expect(await screen.findByText(SENTENCE)).toBeTruthy();
    expect(sent).toEqual([]);
    expect(isDisabled(requestBox())).toBe(true);
    expect(requestBox().getAttribute("placeholder")).toBe("이 창에서는 더 질문할 수 없습니다");
    expect(isDisabled(screen.getByRole("button", { name: "새 대화" }))).toBe(true);
  });

  test("연 창이 닫혀 있으면 묻지 않고 같은 문장을 보인다", async () => {
    const opened = useOpenedWindow();
    opened.close();
    serveTokens();
    openWidget();

    expect(await screen.findByText(SENTENCE)).toBeTruthy();
    expect(sent).toEqual([]);
    expect(isDisabled(requestBox())).toBe(true);
  });

  test("연 창이 있는데 10초 안에 답이 없으면 같은 문장을 보인다", async () => {
    useOpenedWindow();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    openWidget();

    await advance(9_000);
    expect(screen.queryByText(SENTENCE)).toBeNull();
    await advance(1_500);

    expect(await screen.findByText(SENTENCE)).toBeTruthy();
    expect(isDisabled(requestBox())).toBe(true);
  });

  test("token: null 답은 문장이 아니라 지금처럼 '로그인 정보를 받지 못했습니다.'다", async () => {
    useOpenedWindow();
    onTokenRequest(({ id }) => {
      post({ type: "agent-os/token", id, token: null });
    });
    const user = openWidget();

    await ask(user, "요청");

    expect((await screen.findByRole("alert")).textContent).toContain(
      "로그인 정보를 받지 못했습니다.",
    );
    expect(screen.queryByText(SENTENCE)).toBeNull();
    expect(isDisabled(requestBox())).toBe(false);
  });

  test("받아 둔 토큰이 끝나지 않은 동안에는 연 창이 닫혀도 질문하고, 끝난 뒤 새로 물으려다 문장이 서면 질문은 입력창에 남는다", async () => {
    const opened = useOpenedWindow();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveAnswers(() => ({ token: timedToken("held", 120) }));
    const started = onStart(FINISHED);
    const continued = onContinue(FINISHED);
    const user = openWidget();

    await ask(user, "첫 질문");
    await findOutput("도착 예정입니다.");
    opened.close();
    const askedBefore = sent.length;
    await ask(user, "둘째 질문");
    await vi.waitFor(() => {
      expect(continued).toHaveLength(1);
    });
    expect(sent).toHaveLength(askedBefore);
    expect(screen.queryByText(SENTENCE)).toBeNull();

    await advance(125_000);
    await user.type(requestBox(), "셋째 질문");
    await user.keyboard("{Enter}");

    expect(await screen.findByText(SENTENCE)).toBeTruthy();
    expect(started).toHaveLength(1);
    expect(continued).toHaveLength(1);
    expect(screen.getByText("첫 질문")).toBeTruthy();
    expect(screen.getByText("둘째 질문")).toBeTruthy();
    expect(screen.queryByText("셋째 질문", { selector: "ol li" })).toBeNull();
    expect(requestBox()).toHaveProperty("value", "셋째 질문");
    expect(isDisabled(requestBox())).toBe(true);
  });

  test("고지 확인 덮개가 선 뒤 연 창이 닫혀 확인할 수 없게 되면 덮개가 걷히고 문장이 보인다", async () => {
    const opened = useOpenedWindow();
    serveSettings({ notice_summary: "질문과 출력은 기록됩니다.", notice_full: "첫 문단입니다." });
    onTokenRequest(({ id }) => {
      post({ type: "agent-os/token", id, status: "notice-required" });
    });
    const user = openWidget("site=shop");
    const gate = await screen.findByRole("dialog", { name: "질문하기 전에 읽어 주세요" });
    opened.close();

    await user.click(within(gate).getByRole("button", { name: "확인하고 질문하기" }));

    expect(await screen.findByText(SENTENCE)).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "질문하기 전에 읽어 주세요" })).toBeNull();
    expect(isDisabled(requestBox())).toBe(true);
  });

  test("저장한 대화가 있어도 연 창이 없으면 '로그인 정보를 받지 못했습니다.'가 아니라 문장만 보인다", async () => {
    serveTokens(siteToken("first"));
    onStart(FINISHED);
    const user = openWidget();
    await ask(user, "첫 질문");
    await findOutput("도착 예정입니다.");
    await untilSaved((saved) => {
      expect(saved).not.toBeNull();
    });
    cleanup();
    expect(sessionStorage.getItem(STORAGE_KEY)).not.toBeNull();

    useOpenedWindow({ opener: false });
    openWidget();

    expect(await screen.findByText(SENTENCE)).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("문장이 선 화면의 로그인 상태 줄", () => {
  test("로그인한 사람이었으면 이름이 남고 쓸 수 없는 '로그아웃'이 서며 '새 대화'도 쓸 수 없다", async () => {
    serveSettings();
    const opened = useOpenedWindow();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveAnswers(() => signedInAnswer());
    onStart(FINISHED);
    const user = openWidget("site=shop");
    await screen.findByText("김하나");
    await ask(user, "첫 질문");
    await findOutput("도착 예정입니다.");
    expect(isDisabled(within(line()).getByRole("button", { name: "로그아웃" }))).toBe(false);

    opened.close();
    await advance(125_000);
    await user.type(requestBox(), "다음 질문");
    await user.keyboard("{Enter}");

    expect(await screen.findByText(SENTENCE)).toBeTruthy();
    expect(within(line()).getByText("김하나")).toBeTruthy();
    expect(isDisabled(within(line()).getByRole("button", { name: "로그아웃" }))).toBe(true);
    expect(isDisabled(screen.getByRole("button", { name: "새 대화" }))).toBe(true);
  });

  test("받은 답이 없으면 '로그인하지 않음'과 쓸 수 없는 로그인 단추가 선다", async () => {
    serveSettings();
    useOpenedWindow({ opener: false });
    openWidget("site=shop");

    expect(await screen.findByText(SENTENCE)).toBeTruthy();
    expect(within(line()).getByText("로그인하지 않음")).toBeTruthy();
    expect(isDisabled(within(line()).getByRole("button", { name: "로그인하고 질문하기" }))).toBe(
      true,
    );
    expect(isDisabled(screen.getByRole("button", { name: "새 대화" }))).toBe(true);
  });

  test("연 창이 닫힌 뒤 '로그아웃'을 누르면 문장이 서고 대화와 입력창의 글은 남는다", async () => {
    serveSettings();
    const opened = useOpenedWindow();
    serveAnswers(() => signedInAnswer());
    onStart(FINISHED);
    const requests = onLogout(LOGOUT_URL);
    const user = openWidget("site=shop");
    await screen.findByText("김하나");
    await ask(user, "첫 질문");
    await findOutput("도착 예정입니다.");
    await user.type(requestBox(), "쓰던 글");

    opened.close();
    await user.click(within(line()).getByRole("button", { name: "로그아웃" }));

    expect(await screen.findByText(SENTENCE)).toBeTruthy();
    expect(requests()).toHaveLength(1);
    expect(screen.getByText("첫 질문")).toBeTruthy();
    expect(requestBox()).toHaveProperty("value", "쓰던 글");
    expect(within(line()).getByText("김하나")).toBeTruthy();
    // 로그아웃됐는지 모르는 채 대화를 비우지 않고, 새로 고치라는 알림도 이 창에는 맞지 않아 세우지 않는다.
    expect(screen.queryByText("로그인 정보를 받지 못했습니다.")).toBeNull();
  });

  test("앞서 실패한 교환의 '다시 보내기'도 문장이 선 뒤에는 쓸 수 없다", async () => {
    serveSettings();
    const opened = useOpenedWindow();
    serveAnswers(() => signedInAnswer());
    onStart(() => rejection(500));
    onLogout(LOGOUT_URL);
    const user = openWidget("site=shop");
    await screen.findByText("김하나");
    await ask(user, "첫 질문");
    const failure = await screen.findByRole("alert");
    const retry = within(failure).getByRole("button", { name: "다시 보내기" });
    expect(isDisabled(retry)).toBe(false);

    opened.close();
    await user.click(within(line()).getByRole("button", { name: "로그아웃" }));

    expect(await screen.findByText(SENTENCE)).toBeTruthy();
    expect(isDisabled(retry)).toBe(true);
  });
});

describe("창의 모습", () => {
  test("문서의 제목은 위젯 설정의 탭 제목이다", async () => {
    serveSettings({ tab_title: "주문 도우미 창" });
    useOpenedWindow();
    serveTokens();
    openWidget("site=shop");

    await vi.waitFor(() => {
      expect(document.title).toBe("주문 도우미 창");
    });
  });

  test("탭 제목이 없으면 위젯의 이름이 문서의 제목이다", async () => {
    serveSettings({ tab_title: null });
    useOpenedWindow();
    serveTokens();
    openWidget("site=shop");

    await vi.waitFor(() => {
      expect(document.title).toBe("주문 도우미");
    });
  });

  test("iframe 안의 위젯은 문서의 제목을 바꾸지 않는다", async () => {
    serveSettings({ tab_title: "주문 도우미 창" });
    serveTokens();
    const before = document.title;
    openWidget("site=shop");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(document.title).toBe(before);
  });

  test("최상위 창의 위젯은 떠 있지 않아 그림자와 둥근 모서리가 없고 폭 480px 의 열로 선다", async () => {
    useOpenedWindow();
    serveTokens();
    openWidget();
    const main = await screen.findByRole("main");
    const frame = main.closest('[class*="@container"]');
    const column = frame?.parentElement;

    expect(frame?.className).not.toContain("shadow-float");
    expect(frame?.className).not.toContain("rounded-l");
    expect(column?.className).toContain("max-w-panel");
    expect(column?.className).toContain("mx-auto");
  });

  test("iframe 안의 위젯은 지금처럼 떠 있는 모양이다", async () => {
    serveTokens();
    openWidget();
    const main = await screen.findByRole("main");

    expect(main.closest('[class*="@container"]')?.className).toContain("shadow-float");
  });
});
