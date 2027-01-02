// 위젯이 이름 줄의 "로그아웃"으로 로그아웃한다(widget-login-state 티켓 08). iframe 방식의 질의로 본다. 가짜는 HTTP(MSW), 부모 창
// (testing/site.ts), 새 창(testing/loginWindow.ts)뿐이다. 창 없이 부르는 로그아웃은 전역 `fetch` 로 나가고 가짜 네트워크가 그
// 요청의 모양을 적는다(testing/widget.tsx 의 `onLogout`). 위젯은 응답이 아니라 그 뒤 새로 받은 토큰 답으로 판정하므로, 사이트가
// 어떤 답을 내는지는 시험이 정한다.

import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, test, vi } from "vitest";
import { fakeWindowOpen } from "../../testing/loginWindow";
import { api, frame, gate, network, stream } from "../../testing/network";
import { showDocument } from "../../testing/signals";
import { ISSUER, onTokenRequest, post, siteToken } from "../../testing/site";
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
} from "../../testing/widget";

const LOGIN_URL = "https://shop.example/login";
const LOGOUT_URL = "https://shop.example/logout";
const SETTINGS_URL = new URL("/widget-settings/shop", window.location.origin).href;
const FAILED = "로그아웃하지 못했습니다.";
const OPENED_NOTE = "새 창에서 로그아웃한 뒤 이 창으로 돌아와 주세요.";
const CARD = "로그인해야 질문할 수 있습니다";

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

/** 사이트의 흉내. 시험이 `answer` 를 바꾸면 그다음 물음부터 그 답을 한다. 물음마다 `log` 에 "token" 을 적는다. */
interface Site {
  answer: Record<string, unknown>;
  readonly log: string[];
}

function serveAnswers(first: Record<string, unknown>, log: string[] = []): Site {
  const site: Site = { answer: first, log };
  onTokenRequest(({ id }) => {
    site.log.push("token");
    post({ type: "agent-os/token", id, ...site.answer });
  });
  return site;
}

const SIGNED_OUT = { status: "signed-out" };

function signedIn(name = "김하나", subject = "user-1"): Record<string, unknown> {
  return {
    token: siteToken("signed-in", { iss: ISSUER, sub: subject }),
    signedIn: true,
    name,
  };
}

function anonymous(): Record<string, unknown> {
  return { token: siteToken("anonymous", { iss: ISSUER, sub: "anonymous" }) };
}

async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
}

async function opened(): Promise<void> {
  await waitFor(() => {
    expect(isDisabled(requestBox())).toBe(false);
  });
}

function isDisabled(element: HTMLElement): boolean {
  return "disabled" in element && element.disabled === true;
}

function logoutButton(): HTMLElement {
  return screen.getByRole("button", { name: "로그아웃" });
}

/** 로그인한 사람이 질문 하나를 마친 위젯. */
async function signedInWithConversation(site: Site) {
  serveSettings();
  onStart(FINISHED);
  const user = openWidget("site=shop");
  await opened();
  await ask(user, "배송 어디쯤이에요?");
  await findOutput("도착 예정입니다.");
  expect(site.log.length).toBeGreaterThan(0);
  return user;
}

describe("로그아웃 단추", () => {
  test("로그인한 사람의 줄에 로그아웃 주소가 있으면 단추가 선다", async () => {
    serveSettings();
    serveAnswers(signedIn());

    openWidget("site=shop");

    const line = await screen.findByRole("group", { name: "로그인 상태" });
    expect(within(line).getByText("김하나")).toBeTruthy();
    expect(within(line).getByRole("button", { name: "로그아웃" })).toBeTruthy();
  });

  test("로그아웃 주소가 없으면 단추가 없다", async () => {
    serveSettings({ logout_url: undefined });
    serveAnswers(signedIn());

    openWidget("site=shop");

    await screen.findByText("김하나");
    expect(screen.queryByRole("button", { name: "로그아웃" })).toBeNull();
  });

  test("주소의 검사를 지나지 못한 로그아웃 주소면 단추가 없다", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    serveSettings({ logout_url: "http://shop.example/logout" });
    serveAnswers(signedIn());

    openWidget("site=shop");

    await screen.findByText("김하나");
    expect(screen.queryByRole("button", { name: "로그아웃" })).toBeNull();
  });

  test("로그인한 사람이 아니면 로그아웃 단추가 없다", async () => {
    serveSettings();
    serveAnswers(anonymous());

    openWidget("site=shop");

    await screen.findByText("로그인하지 않음");
    expect(screen.queryByRole("button", { name: "로그아웃" })).toBeNull();
  });
});

describe("창 없이 부르기", () => {
  test("본문과 머리 없이 쿠키를 실어 따라가지 않는 POST 로 부른다", async () => {
    serveSettings();
    const site = serveAnswers(signedIn());
    const seen = onLogout(LOGOUT_URL);
    const user = openWidget("site=shop");
    await screen.findByText("김하나");
    site.answer = SIGNED_OUT;

    await user.click(logoutButton());

    await screen.findByText(CARD);
    expect(seen()).toEqual([
      {
        url: LOGOUT_URL,
        method: "POST",
        credentials: "include",
        redirect: "manual",
        mode: "cors",
        body: "",
        headers: [],
      },
    ]);
  });

  test("요청이 끝난 뒤 든 토큰을 버리고 사이트에 새로 묻는다", async () => {
    serveSettings();
    const log: string[] = [];
    const site = serveAnswers(signedIn(), log);
    onLogout(LOGOUT_URL, () => {
      log.push("logout");
      return new Response(null, { status: 204 });
    });
    const user = openWidget("site=shop");
    await screen.findByText("김하나");
    site.answer = SIGNED_OUT;
    log.length = 0;

    await user.click(logoutButton());

    await screen.findByText(CARD);
    expect(log).toEqual(["logout", "token"]);
  });

  test("누르는 동안은 단추가 불러오는 중이고 다시 눌러도 요청이 하나다", async () => {
    serveSettings();
    const site = serveAnswers(signedIn());
    const hold = gate();
    const seen = onLogout(LOGOUT_URL, async () => {
      await hold.wait;
      return new Response(null, { status: 204 });
    });
    const user = openWidget("site=shop");
    await screen.findByText("김하나");
    site.answer = SIGNED_OUT;

    await user.click(logoutButton());
    await waitFor(() => {
      expect(logoutButton().getAttribute("aria-busy")).toBe("true");
    });
    await user.click(logoutButton());
    hold.open();

    await screen.findByText(CARD);
    expect(seen()).toHaveLength(1);
  });

  test("거절로 끝난 요청도 실패로 치지 않고 판정으로 간다", async () => {
    serveSettings();
    const site = serveAnswers(signedIn());
    onLogout(LOGOUT_URL, () => HttpResponse.error());
    const user = openWidget("site=shop");
    await screen.findByText("김하나");
    site.answer = SIGNED_OUT;

    await user.click(logoutButton());

    await screen.findByText(CARD);
    expect(screen.queryByText(FAILED)).toBeNull();
  });

  test("10초 안에 끝나지 않으면 기다리기를 그만두고 묻는다", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveSettings();
    const log: string[] = [];
    const site = serveAnswers(signedIn(), log);
    const hold = gate();
    onLogout(LOGOUT_URL, async () => {
      log.push("logout");
      await hold.wait;
      return new Response(null, { status: 204 });
    });
    const user = openWidget("site=shop");
    await screen.findByText("김하나");
    site.answer = SIGNED_OUT;
    log.length = 0;

    await user.click(logoutButton());
    await advance(9_900);
    expect(log).toEqual(["logout"]);

    await advance(200);
    await screen.findByText(CARD);
    expect(log).toEqual(["logout", "token"]);
    hold.open();
  });
});

describe("판정", () => {
  test("로그인한 사람의 것이 아닌 답이면 대화와 입력창의 글이 지워지고 로그인 전 화면이 선다", async () => {
    const site = serveAnswers(signedIn());
    const user = await signedInWithConversation(site);
    await user.type(requestBox(), "적던 글");
    onLogout(LOGOUT_URL);
    site.answer = SIGNED_OUT;

    await user.click(logoutButton());

    await screen.findByText(CARD);
    expect(screen.queryByText("배송 어디쯤이에요?")).toBeNull();
    expect(requestBox()).toHaveProperty("value", "");
    expect(sessionStorage.length).toBe(0);
  });

  test("익명 토큰이 오면 대화가 지워지고 줄이 로그인 전으로 돌아간다", async () => {
    const site = serveAnswers(signedIn());
    const user = await signedInWithConversation(site);
    onLogout(LOGOUT_URL);
    site.answer = anonymous();

    await user.click(logoutButton());

    await screen.findByText("로그인하지 않음");
    expect(screen.queryByText("배송 어디쯤이에요?")).toBeNull();
    expect(screen.queryByText("김하나")).toBeNull();
  });

  test("거절(denied)이 와도 로그아웃된 것으로 보고 대화를 비운다", async () => {
    const site = serveAnswers(signedIn());
    const user = await signedInWithConversation(site);
    onLogout(LOGOUT_URL);
    site.answer = { status: "denied", message: "이 계정은 쓸 수 없습니다.", anonymous: true };

    await user.click(logoutButton());

    await screen.findByText("이 계정은 쓸 수 없습니다.");
    expect(screen.queryByText("배송 어디쯤이에요?")).toBeNull();
  });

  test("아직 같은 사람이면 알림을 보이고 화면은 그대로다", async () => {
    const site = serveAnswers(signedIn());
    const user = await signedInWithConversation(site);
    await user.type(requestBox(), "적던 글");
    onLogout(LOGOUT_URL);

    await user.click(logoutButton());

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(FAILED);
    expect(alert.textContent).toContain("아직 로그인되어 있습니다. 잠시 뒤 다시 눌러 주세요.");
    expect(screen.getByText("배송 어디쯤이에요?")).toBeTruthy();
    expect(screen.getByText("김하나")).toBeTruthy();
    expect(requestBox()).toHaveProperty("value", "적던 글");
    expect(logoutButton().getAttribute("aria-busy")).toBeNull();
  });

  test("알림이 선 뒤에 다시 눌러 로그아웃되면 알림이 걷힌다", async () => {
    const site = serveAnswers(signedIn());
    const user = await signedInWithConversation(site);
    onLogout(LOGOUT_URL);
    await user.click(logoutButton());
    await screen.findByText(FAILED);

    site.answer = SIGNED_OUT;
    await user.click(logoutButton());

    await screen.findByText(CARD);
    expect(screen.queryByText(FAILED)).toBeNull();
  });

  test("알림이 선 뒤 돌아온 신호가 로그인한 사람의 것이 아닌 답을 받으면 알림이 걷히고 로그인 전 화면이 선다", async () => {
    const site = serveAnswers(signedIn());
    const user = await signedInWithConversation(site);
    onLogout(LOGOUT_URL);
    await user.click(logoutButton());
    await screen.findByText(FAILED);

    site.answer = SIGNED_OUT;
    showDocument();

    await screen.findByText(CARD);
    expect(screen.queryByText(FAILED)).toBeNull();
    expect(screen.queryByText("배송 어디쯤이에요?")).toBeNull();
  });

  test("알림이 선 뒤 돌아온 신호가 다른 사람의 로그인 답을 받으면 알림이 걷히고 새 사람의 이름 줄이 선다", async () => {
    const site = serveAnswers(signedIn());
    const user = await signedInWithConversation(site);
    onLogout(LOGOUT_URL);
    await user.click(logoutButton());
    await screen.findByText(FAILED);

    site.answer = signedIn("이영희", "user-2");
    showDocument();

    await screen.findByText("이영희");
    expect(screen.queryByText(FAILED)).toBeNull();
    expect(screen.queryByText("배송 어디쯤이에요?")).toBeNull();
  });

  test("로그아웃하는 사이 다른 사람이 로그인했으면 알림 없이 앞 사람의 대화와 글이 비고 새 사람의 이름 줄이 선다", async () => {
    const site = serveAnswers(signedIn());
    const user = await signedInWithConversation(site);
    await user.type(requestBox(), "앞 사람이 적던 글");
    onLogout(LOGOUT_URL);
    site.answer = signedIn("박둘", "user-2");

    await user.click(logoutButton());

    await screen.findByText("박둘");
    expect(screen.queryByText(FAILED)).toBeNull();
    expect(screen.queryByText("배송 어디쯤이에요?")).toBeNull();
    expect(requestBox()).toHaveProperty("value", "");
  });

  test("응답이 오는 도중에 로그아웃되면 스트림을 끊고 늦게 온 이벤트가 화면에 서지 않는다", async () => {
    serveSettings();
    const site = serveAnswers(signedIn());
    const hold = gate();
    onStart(() =>
      stream([
        frame(0, { type: "started", run_id: "run_1" }),
        hold.wait,
        frame(1, { type: "finished", output: "로그아웃 뒤에 온 출력", stopped: null }),
      ]),
    );
    onLogout(LOGOUT_URL);
    // `onLogout` 도 같은 엿보기를 쓴다. 이미 엿본 `fetch` 에는 같은 엿보기가 돌려진다.
    const fetched = vi.spyOn(globalThis, "fetch");
    const user = openWidget("site=shop");
    await opened();
    await ask(user, "배송 어디쯤이에요?");
    await screen.findByText("배송 어디쯤이에요?");
    const started = fetched.mock.calls
      .map(([input]) => input)
      .find((input) => input instanceof Request && input.url === api("/runs"));
    if (!(started instanceof Request)) {
      throw new Error("위젯이 질문을 보내지 않았다");
    }
    expect(started.signal.aborted).toBe(false);
    site.answer = SIGNED_OUT;

    await user.click(logoutButton());

    await screen.findByText(CARD);
    expect(started.signal.aborted).toBe(true);
    hold.open();
    await settle();
    expect(screen.queryByText("로그아웃 뒤에 온 출력")).toBeNull();
  });
});

describe("답을 받지 못한 때", () => {
  test("판정하지 않고 알림을 보이며 대화와 입력창의 글은 그대로다", async () => {
    const site = serveAnswers(signedIn());
    const user = await signedInWithConversation(site);
    await user.type(requestBox(), "적던 글");
    onLogout(LOGOUT_URL);
    site.answer = { token: null };

    await user.click(logoutButton());

    await screen.findByText("로그인 정보를 받지 못했습니다.");
    expect(screen.queryByText(FAILED)).toBeNull();
    expect(screen.getByText("배송 어디쯤이에요?")).toBeTruthy();
    expect(requestBox()).toHaveProperty("value", "적던 글");
  });

  test("다음 물음이 답을 받으면 그때 판정한다", async () => {
    const site = serveAnswers(signedIn());
    const user = await signedInWithConversation(site);
    onLogout(LOGOUT_URL);
    site.answer = { token: null };
    await user.click(logoutButton());
    await screen.findByText("로그인 정보를 받지 못했습니다.");

    site.answer = SIGNED_OUT;
    showDocument();

    await screen.findByText(CARD);
    expect(screen.queryByText("배송 어디쯤이에요?")).toBeNull();
    expect(screen.queryByText("로그인 정보를 받지 못했습니다.")).toBeNull();
  });

  test("다음 물음이 돌아온 신호가 아니라 질문이어도 그 답으로 판정한다", async () => {
    const site = serveAnswers(signedIn());
    const user = await signedInWithConversation(site);
    onLogout(LOGOUT_URL);
    site.answer = { token: null };
    await user.click(logoutButton());
    await screen.findByText("로그인 정보를 받지 못했습니다.");

    onContinue(FINISHED);
    site.answer = signedIn();
    await ask(user, "한 번 더요");

    await screen.findByText(FAILED);
  });

  test("다음 물음의 답이 아직 같은 사람이면 그때 알림을 보인다", async () => {
    const site = serveAnswers(signedIn());
    const user = await signedInWithConversation(site);
    onLogout(LOGOUT_URL);
    site.answer = { token: null };
    await user.click(logoutButton());
    await screen.findByText("로그인 정보를 받지 못했습니다.");

    site.answer = signedIn();
    showDocument();

    await screen.findByText(FAILED);
    expect(screen.queryByText("로그인 정보를 받지 못했습니다.")).toBeNull();
    expect(screen.getByText("배송 어디쯤이에요?")).toBeTruthy();
  });
});

describe("새 창으로 열기", () => {
  test("토큰을 묻기 전에 로그아웃 주소를 새 창으로 열고 요청은 보내지 않는다", async () => {
    serveSettings({ logout_method: "new_window" });
    const login = fakeWindowOpen();
    const site = serveAnswers(signedIn(), login.log);
    const seen = onLogout(LOGOUT_URL);
    const user = openWidget("site=shop");
    await screen.findByText("김하나");
    login.log.length = 0;
    site.answer = signedIn();

    await user.click(logoutButton());

    expect(login.calls).toHaveLength(1);
    expect(login.calls[0]?.[0]).toBe(LOGOUT_URL);
    expect(login.calls[0]?.[2]).toBeUndefined();
    await waitFor(() => {
      expect(login.log).toEqual(["open", "token"]);
    });
    expect(seen()).toHaveLength(0);
    await screen.findByText(OPENED_NOTE);
  });

  test("연 직후에 받은 로그인한 사람의 답에는 알림을 띄우지 않고 연 창이 닫힌 뒤의 답으로 판정한다", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveSettings({ logout_method: "new_window" });
    const login = fakeWindowOpen();
    const site = serveAnswers(signedIn(), login.log);
    const user = openWidget("site=shop");
    await screen.findByText("김하나");

    await user.click(logoutButton());
    await screen.findByText(OPENED_NOTE);
    await advance(500);
    expect(screen.queryByText(FAILED)).toBeNull();

    // 사람이 새 창에서 로그아웃을 마치고 창이 닫혔다.
    login.close();
    site.answer = SIGNED_OUT;
    await advance(1_000);

    await screen.findByText(CARD);
    expect(screen.queryByText(FAILED)).toBeNull();
    expect(screen.queryByText(OPENED_NOTE)).toBeNull();
  });

  test("연 창이 닫혔는데 아직 같은 사람이면 그때 알림을 띄운다", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveSettings({ logout_method: "new_window" });
    const login = fakeWindowOpen();
    serveAnswers(signedIn(), login.log);
    const user = openWidget("site=shop");
    await screen.findByText("김하나");

    await user.click(logoutButton());
    await screen.findByText(OPENED_NOTE);
    login.close();
    await advance(1_000);

    await screen.findByText(FAILED);
    expect(screen.queryByText(OPENED_NOTE)).toBeNull();
    expect(screen.getByText("김하나")).toBeTruthy();
  });

  test("첫 토큰 물음이 오는 중에 연 창이 닫혀도 같은 사람이면 알림을 띄운다", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveSettings({ logout_method: "new_window" });
    const login = fakeWindowOpen();
    let holding = false;
    let release: () => void = () => undefined;
    onTokenRequest(({ id }) => {
      const reply = () => {
        post({ type: "agent-os/token", id, ...signedIn() });
      };
      if (holding) {
        holding = false;
        release = reply;
      } else {
        reply();
      }
    });
    const user = openWidget("site=shop");
    await screen.findByText("김하나");

    holding = true;
    await user.click(logoutButton());
    await screen.findByText(OPENED_NOTE);
    login.close();
    await advance(1_000);
    release();

    await screen.findByText(FAILED);
    expect(screen.queryByText(OPENED_NOTE)).toBeNull();
  });

  test("연 직후의 답을 받지 못했어도 새 창을 연 채 보낸 질문의 같은 사람의 답에는 알림을 띄우지 않는다", async () => {
    serveSettings({ logout_method: "new_window" });
    fakeWindowOpen();
    const site = serveAnswers(signedIn());
    onStart(FINISHED);
    const user = openWidget("site=shop");
    await screen.findByText("김하나");
    await opened();
    site.answer = { token: null };
    await user.click(logoutButton());
    await screen.findByText("로그인 정보를 받지 못했습니다.");

    site.answer = signedIn();
    await ask(user, "배송 어디쯤이에요?");
    await findOutput("도착 예정입니다.");

    expect(screen.queryByText(FAILED)).toBeNull();
    expect(screen.getByText(OPENED_NOTE)).toBeTruthy();
  });

  test("연 직후에 로그인한 사람의 것이 아닌 답이 오면 곧바로 로그아웃된 것이다", async () => {
    serveSettings({ logout_method: "new_window" });
    fakeWindowOpen();
    const site = serveAnswers(signedIn());
    const user = openWidget("site=shop");
    await screen.findByText("김하나");
    site.answer = SIGNED_OUT;

    await user.click(logoutButton());

    await screen.findByText(CARD);
    expect(screen.queryByText(FAILED)).toBeNull();
  });

  test("돌아온 신호에도 묻고 같은 사람이면 알림을 띄운다", async () => {
    serveSettings({ logout_method: "new_window" });
    fakeWindowOpen();
    serveAnswers(signedIn());
    const user = openWidget("site=shop");
    await screen.findByText("김하나");
    await user.click(logoutButton());
    await screen.findByText(OPENED_NOTE);

    showDocument();

    await screen.findByText(FAILED);
  });

  test("새 창을 연 채 보낸 질문이 받은 같은 사람의 답에는 알림을 띄우지 않는다", async () => {
    serveSettings({ logout_method: "new_window" });
    fakeWindowOpen();
    serveAnswers(signedIn());
    onStart(FINISHED);
    const user = openWidget("site=shop");
    await screen.findByText("김하나");
    await opened();
    await user.click(logoutButton());
    await screen.findByText(OPENED_NOTE);

    await ask(user, "배송 어디쯤이에요?");
    await findOutput("도착 예정입니다.");

    expect(screen.queryByText(FAILED)).toBeNull();
    expect(screen.getByText(OPENED_NOTE)).toBeTruthy();
  });

  test("새 창을 연 채 다시 눌러도 창은 하나만 열린다", async () => {
    serveSettings({ logout_method: "new_window" });
    const login = fakeWindowOpen();
    serveAnswers(signedIn());
    const user = openWidget("site=shop");
    await screen.findByText("김하나");
    await user.click(logoutButton());
    await screen.findByText(OPENED_NOTE);

    await user.click(logoutButton());

    expect(login.calls).toHaveLength(1);
  });

  test("브라우저가 새 창을 막으면 열지 못했다는 안내와 새 탭 링크가 선다", async () => {
    serveSettings({ logout_method: "new_window" });
    fakeWindowOpen({ blocked: true });
    serveAnswers(signedIn());
    const user = openWidget("site=shop");
    await screen.findByText("김하나");

    await user.click(logoutButton());

    await screen.findByText(/새 창을 열지 못했습니다\./);
    const link = screen.getByRole("link", { name: "로그아웃 페이지 열기" });
    expect(link.getAttribute("href")).toBe(LOGOUT_URL);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener");
  });

  test("위젯이 걷히면 창 보기를 그친다", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveSettings({ logout_method: "new_window" });
    const login = fakeWindowOpen();
    serveAnswers(signedIn(), login.log);
    const user = openWidget("site=shop");
    await screen.findByText("김하나");
    await user.click(logoutButton());
    await screen.findByText(OPENED_NOTE);
    login.log.length = 0;

    cleanup();
    login.close();
    await advance(5_000);

    expect(login.log).toEqual([]);
  });
});
