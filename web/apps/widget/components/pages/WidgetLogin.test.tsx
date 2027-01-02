// 위젯이 로그인 상태 줄을 그리고 새 창으로 로그인한다(widget-login-state 티켓 07). iframe 방식의 질의로 본다. 가짜는 HTTP(MSW)와
// 부모 창(testing/site.ts)과 새 창(testing/loginWindow.ts)뿐이다. 사이트의 답은 시험이 정하고, 돌아온 신호는 문서가 다시 보이는 것
// (testing/signals.ts)으로 낸다.

import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { fakeWindowOpen } from "../../testing/loginWindow";
import { frame, gate, items, limited, rejection, stream } from "../../testing/network";
import { focusWindow, showDocument, showRevivedPage } from "../../testing/signals";
import {
  ISSUER,
  logIn,
  MEMBER,
  onTokenRequest,
  post,
  removeTokenListeners,
  serveTimedTokens,
  siteToken,
  SUBJECT,
  useOpenedWindow,
  type TimedSite,
} from "../../testing/site";
import {
  advance,
  ask,
  FINISHED,
  findOutput,
  inTurn,
  LOGIN_REQUIRED,
  LOGIN_URL,
  onContinue,
  onStart,
  openSiteWidget,
  readAloud,
  shownRequests,
  opened,
  openWidget,
  requestBox,
  savedConversation,
  serveSettings,
  STORAGE_KEY,
  storageKeyOf,
  untilSaved,
} from "../../testing/widget";

const SIGNED_OUT_LINE = "로그인하지 않음";
const OPENED_NOTE = "새 창에서 로그인한 뒤 이 창으로 돌아와 주세요.";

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

function signedIn(name: string | null = "김하나"): Record<string, unknown> {
  return {
    token: siteToken("signed-in"),
    signedIn: true,
    ...(name === null ? {} : { name }),
  };
}

/** 가짜 시계를 쓰지 않는 사례에서 이미 보낸 일이 그려질 짧은 틈을 준다. */
async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
}

function isDisabled(element: HTMLElement): boolean {
  return "disabled" in element && element.disabled === true;
}

function captureErrors(): string[] {
  const errors: string[] = [];
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    errors.push(args.map(String).join(" "));
  });
  return errors;
}

function loginButton(label = "로그인하고 질문하기"): HTMLElement {
  return screen.getByRole("button", { name: label });
}

describe("로그인 상태 줄", () => {
  test("로그인한 사람이면 이름이 선다", async () => {
    serveSettings();
    serveAnswers(signedIn("김하나"));

    openWidget("site=shop");

    const line = await screen.findByRole("group", { name: "로그인 상태" });
    expect(within(line).getByText("김하나")).toBeTruthy();
    expect(within(line).queryByRole("button")).toBeNull();
    // 점은 꾸밈이라 화면 읽기 프로그램에 숨긴다.
    expect(line.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });

  test("이름이 없는 토큰이면 로그인됨을 보인다", async () => {
    serveSettings();
    serveAnswers(signedIn(null));

    openWidget("site=shop");

    const line = await screen.findByRole("group", { name: "로그인 상태" });
    expect(within(line).getByText("로그인됨")).toBeTruthy();
  });

  test("로그인 주소가 있고 로그인한 사람이 아니면 로그인하지 않음과 단추가 선다", async () => {
    serveSettings();
    serveAnswers({ token: siteToken("anonymous") });

    openWidget("site=shop");

    const line = await screen.findByRole("group", { name: "로그인 상태" });
    expect(within(line).getByText(SIGNED_OUT_LINE)).toBeTruthy();
    expect(within(line).getByRole("button", { name: "로그인하고 질문하기" })).toBeTruthy();
    // 질문은 막히지 않는다.
    expect(isDisabled(requestBox())).toBe(false);
  });

  test("로그인 주소도 없고 로그인한 사람도 아니면 줄이 서지 않는다", async () => {
    serveAnswers({ token: siteToken("anonymous") });

    openWidget();
    await settle();

    expect(screen.queryByRole("group", { name: "로그인 상태" })).toBeNull();
  });

  test("단추의 글은 위젯 설정이 정한다", async () => {
    serveSettings({ login_label: "회원 로그인" });
    serveAnswers({ token: siteToken("anonymous") });

    openWidget("site=shop");

    await screen.findByRole("button", { name: "회원 로그인" });
    expect(screen.queryByRole("button", { name: "로그인하고 질문하기" })).toBeNull();
  });
});

describe("signed-out 화면", () => {
  test("입력과 새 대화를 막고 안내와 단추를 보이며 요청을 보내지 않는다", async () => {
    serveSettings();
    serveAnswers(SIGNED_OUT);
    const seen = onStart(FINISHED);

    openWidget("site=shop");

    await screen.findByText("로그인해야 질문할 수 있습니다");
    expect(isDisabled(requestBox())).toBe(true);
    expect(requestBox().getAttribute("placeholder")).toBe("로그인한 뒤 질문할 수 있습니다");
    expect(isDisabled(screen.getByRole("button", { name: "새 대화" }))).toBe(true);
    expect(loginButton()).toBeTruthy();
    // 01 의 알림은 이 화면이 대신한다.
    expect(screen.queryByText(/로그인 정보를 받지 못했습니다/)).toBeNull();
    expect(seen).toEqual([]);
  });

  test("줄에는 글만 서고 단추는 안내 쪽에 하나만 있다", async () => {
    serveSettings();
    serveAnswers(SIGNED_OUT);

    openWidget("site=shop");

    const line = await screen.findByRole("group", { name: "로그인 상태" });
    expect(within(line).getByText(SIGNED_OUT_LINE)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "로그인하고 질문하기" })).toHaveLength(1);
  });

  test("입력 자리를 단추로 바꾸는 모양이면 입력창이 없다", async () => {
    serveSettings({ login_prompt_style: "input_button" });
    serveAnswers(SIGNED_OUT);

    openWidget("site=shop");

    await screen.findByRole("button", { name: "로그인하고 질문하기" });
    expect(screen.queryByRole("textbox", { name: "질문" })).toBeNull();
  });

  test("첫 화면 안내 안에 단추를 두는 모양이면 입력창은 막힌 채 남는다", async () => {
    serveSettings({ login_prompt_style: "intro_button", intro: "주문을 물어보세요" });
    serveAnswers(SIGNED_OUT);

    openWidget("site=shop");

    await screen.findByRole("button", { name: "로그인하고 질문하기" });
    expect(screen.getByText("주문을 물어보세요")).toBeTruthy();
    expect(isDisabled(requestBox())).toBe(true);
  });

  test("로그인 주소가 없으면 안내와 막힌 입력창을 보이고 console.error 를 남긴다", async () => {
    const errors = captureErrors();
    serveAnswers(SIGNED_OUT);

    openWidget();

    await screen.findByText("이 사이트에서 로그인한 뒤 이 창으로 돌아와 주세요.");
    expect(isDisabled(requestBox())).toBe(true);
    expect(screen.queryByRole("button", { name: "로그인하고 질문하기" })).toBeNull();
    await waitFor(() => {
      expect(errors.filter((line) => line.includes("로그인 주소"))).toHaveLength(1);
    });
  });

  test("signed-out 로 바뀌면 대화와 입력창의 글을 지운다", async () => {
    serveSettings();
    const site = serveAnswers(signedIn());
    onStart(FINISHED);
    const user = openWidget("site=shop");
    await opened();
    await ask(user, "배송 어디쯤이에요?");
    await findOutput("도착 예정입니다.");
    await user.type(requestBox(), "적던 글");

    site.answer = SIGNED_OUT;
    showDocument();

    await screen.findByText("로그인해야 질문할 수 있습니다");
    expect(screen.queryByText("배송 어디쯤이에요?")).toBeNull();
    expect(requestBox()).toHaveProperty("value", "");
  });

  test("저장한 대화는 signed-out 로 지운다", async () => {
    serveSettings();
    const site = serveAnswers(signedIn());
    onStart(FINISHED);
    const user = openWidget("site=shop");
    await opened();
    await ask(user, "배송 어디쯤이에요?");
    await findOutput("도착 예정입니다.");
    expect(sessionStorage.length).toBeGreaterThan(0);

    site.answer = SIGNED_OUT;
    showDocument();
    await screen.findByText("로그인해야 질문할 수 있습니다");
    cleanup();

    expect(sessionStorage.length).toBe(0);
  });

  test("질문을 보내다 받은 signed-out 도 대화와 입력창을 비우고 알림 대신 로그인 화면이 선다", async () => {
    serveSettings();
    const site = serveAnswers(signedIn());
    onStart(FINISHED);
    const user = openWidget("site=shop");
    await opened();
    await ask(user, "배송 어디쯤이에요?");
    await findOutput("도착 예정입니다.");

    site.answer = SIGNED_OUT;
    await ask(user, "다음 질문");

    await screen.findByText("로그인해야 질문할 수 있습니다");
    expect(screen.queryByText("배송 어디쯤이에요?")).toBeNull();
    expect(screen.queryByText("다음 질문")).toBeNull();
    expect(screen.queryByText(/로그인 정보를 받지 못했습니다/)).toBeNull();
    expect(requestBox()).toHaveProperty("value", "");
  });

  test("뜰 때 저장한 대화가 있어도 signed-out 이면 저장을 지우고 빈 로그인 화면이 선다", async () => {
    serveSettings();
    const site = serveAnswers(signedIn());
    onStart(FINISHED);
    const user = openWidget("site=shop");
    await opened();
    await ask(user, "배송 어디쯤이에요?");
    await findOutput("도착 예정입니다.");
    expect(sessionStorage.length).toBeGreaterThan(0);
    cleanup();

    site.answer = SIGNED_OUT;
    openWidget("site=shop");

    await screen.findByText("로그인해야 질문할 수 있습니다");
    expect(screen.queryByText("배송 어디쯤이에요?")).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });

  test("뜰 때 저장한 대화가 있어도 denied 는 그 저장을 지우지도 빈 대화로 덮지도 않는다", async () => {
    serveSettings();
    const site = serveAnswers(signedIn());
    onStart(FINISHED);
    const user = openWidget("site=shop");
    await opened();
    await ask(user, "배송 어디쯤이에요?");
    await findOutput("도착 예정입니다.");
    // 저장은 화면을 그린 뒤의 효과가 한다. 끝난 출력이 화면에 보이는 순간과 끝난 상태가 저장되는 순간은 같지 않아, 저장이
    // 끝난 상태가 될 때까지 기다린 뒤에 견줄 값을 찍는다. 그러지 않으면 진행 중 상태를 찍어 두고 나중에 바뀐 저장과 견주게 된다.
    await waitFor(() => {
      expect(JSON.stringify(Object.entries(sessionStorage))).toContain('\\"kind\\":\\"finished\\"');
    });
    const saved = JSON.stringify(Object.entries(sessionStorage));
    cleanup();

    site.answer = { status: "denied", message: "거절", anonymous: true };
    openWidget("site=shop");

    await screen.findByRole("alert");
    await settle();
    expect(JSON.stringify(Object.entries(sessionStorage))).toBe(saved);
  });
});

describe("로그인 단추", () => {
  test("누르면 토큰을 묻기 전에 로그인 주소를 크기 없이 새 창으로 연다", async () => {
    serveSettings();
    const login = fakeWindowOpen();
    serveAnswers(SIGNED_OUT, login.log);
    const user = openWidget("site=shop");
    await screen.findByText("로그인해야 질문할 수 있습니다");
    login.log.length = 0;

    await user.click(loginButton());

    expect(login.calls).toHaveLength(1);
    expect(login.calls[0]?.[0]).toBe(LOGIN_URL);
    // 두 번째 칸은 대상이다. 세 번째 칸(창의 크기와 모양)은 주지 않는다.
    expect(login.calls[0]?.[2]).toBeUndefined();
    await waitFor(() => {
      expect(login.log).toEqual(["open", "token"]);
    });
  });

  test("든 토큰이 있어도 누르면 그것을 버리고 사이트에 다시 묻는다", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveSettings();
    fakeWindowOpen();
    const site = serveTimedTokens();
    const user = openWidget("site=shop");
    await screen.findByText(SIGNED_OUT_LINE);
    const before = site.ids.length;

    await user.click(loginButton());

    await waitFor(() => {
      expect(site.ids.length).toBe(before + 1);
    });
  });

  test("연 뒤에는 돌아와 달라는 안내가 서고 단추는 다시 누를 수 있다", async () => {
    serveSettings();
    const login = fakeWindowOpen();
    serveAnswers(SIGNED_OUT);
    const user = openWidget("site=shop");
    await screen.findByText("로그인해야 질문할 수 있습니다");

    await user.click(loginButton());

    await screen.findByText(OPENED_NOTE);
    await user.click(loginButton());
    expect(login.calls).toHaveLength(2);
  });

  test("연 창이 닫히면 한 번 묻고 보기를 그친다", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveSettings();
    const login = fakeWindowOpen();
    const site = serveAnswers(SIGNED_OUT, login.log);
    const user = openWidget("site=shop");
    await screen.findByText("로그인해야 질문할 수 있습니다");
    await user.click(loginButton());
    await screen.findByText(OPENED_NOTE);
    login.log.length = 0;

    await advance(3_000);
    expect(login.log).toEqual([]);

    login.close();
    site.answer = signedIn("김하나");
    await advance(1_000);

    await waitFor(() => {
      expect(login.log).toEqual(["token"]);
    });
    await screen.findByText("김하나");
    await advance(5_000);
    expect(login.log).toEqual(["token"]);
    // 로그인한 사람의 토큰이 오면 안내가 걷힌다.
    expect(screen.queryByText(OPENED_NOTE)).toBeNull();
  });

  test("위젯이 걷히면 창 보기를 그친다", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveSettings();
    const login = fakeWindowOpen();
    serveAnswers(SIGNED_OUT, login.log);
    const user = openWidget("site=shop");
    await screen.findByText("로그인해야 질문할 수 있습니다");
    await user.click(loginButton());
    await screen.findByText(OPENED_NOTE);
    login.log.length = 0;

    cleanup();
    login.close();
    await advance(5_000);

    expect(login.log).toEqual([]);
  });

  test("브라우저가 새 창을 막으면 열지 못했다는 안내와 새 탭 링크가 선다", async () => {
    serveSettings();
    fakeWindowOpen({ blocked: true });
    serveAnswers(SIGNED_OUT);
    const user = openWidget("site=shop");
    await screen.findByText("로그인해야 질문할 수 있습니다");

    await user.click(loginButton());

    await screen.findByText(/새 창을 열지 못했습니다\./);
    const link = screen.getByRole("link", { name: "로그인 페이지 열기" });
    expect(link.getAttribute("href")).toBe(LOGIN_URL);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener");
  });

  test("누른 뒤 로그인한 사람의 토큰이 오면 이름이 서고 안내가 걷히며 질문이 열린다", async () => {
    serveSettings();
    fakeWindowOpen();
    const site = serveAnswers(SIGNED_OUT);
    const user = openWidget("site=shop");
    await screen.findByText("로그인해야 질문할 수 있습니다");
    site.answer = signedIn("김하나");

    await user.click(loginButton());

    await screen.findByText("김하나");
    expect(screen.queryByText(OPENED_NOTE)).toBeNull();
    expect(isDisabled(requestBox())).toBe(false);
  });
});

describe("위젯 안을 누르면", () => {
  test("signed-out 화면은 토큰을 다시 묻는다", async () => {
    serveSettings();
    const site = serveAnswers(SIGNED_OUT);
    const user = openWidget("site=shop");
    await screen.findByText("로그인해야 질문할 수 있습니다");
    const before = site.log.length;
    site.answer = signedIn("김하나");

    await user.click(screen.getByRole("heading", { name: "주문 도우미" }));

    await screen.findByText("김하나");
    expect(site.log.length).toBe(before + 1);
  });

  test("답을 기다리는 물음이 있으면 여러 번 눌러도 새로 묻지 않고 그 답을 함께 쓴다", async () => {
    serveSettings();
    let hold = false;
    const held: string[] = [];
    onTokenRequest(({ id }) => {
      if (hold) {
        held.push(id);
        return;
      }
      post({ type: "agent-os/token", id, ...SIGNED_OUT });
    });
    const user = openWidget("site=shop");
    await screen.findByText("로그인해야 질문할 수 있습니다");
    hold = true;

    await user.click(screen.getByRole("heading", { name: "주문 도우미" }));
    await user.click(screen.getByRole("heading", { name: "주문 도우미" }));
    await settle();

    expect(held).toHaveLength(1);
    post({ type: "agent-os/token", id: held[0], ...signedIn("김하나") });
    await screen.findByText("김하나");
    // 합치지 않으면 두 번째 물음이 첫 답이 온 뒤에 따로 나간다.
    await settle();
    expect(held).toHaveLength(1);
  });

  test("signed-out 가 아닌 화면은 묻지 않는다", async () => {
    serveSettings();
    const site = serveAnswers(signedIn());
    const user = openWidget("site=shop");
    await screen.findByText("김하나");
    const before = site.log.length;

    await user.click(screen.getByRole("heading", { name: "주문 도우미" }));
    await settle();

    expect(site.log.length).toBe(before);
  });
});

describe("denied 화면", () => {
  test("사이트의 문장을 위험 알림 제목으로 보이고 문장은 console.error 에 남기지 않는다", async () => {
    const errors = captureErrors();
    serveSettings();
    serveAnswers({ status: "denied", message: "비밀 거절 문장" });

    openWidget("site=shop");

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("비밀 거절 문장");
    expect(errors.join("\n")).not.toContain("비밀 거절 문장");
  });

  test("문장이 없으면 기본 제목을 쓴다", async () => {
    serveSettings();
    serveAnswers({ status: "denied" });

    openWidget("site=shop");

    expect((await screen.findByRole("alert")).textContent).toBe("로그인이 거절되었습니다.");
  });

  test("익명 질문이 허용되면 위쪽 띠 아래 줄에 단추가 서고 알림이 서며 입력창은 열려 있다", async () => {
    serveSettings();
    serveAnswers({ status: "denied", message: "거절", anonymous: true });

    openWidget("site=shop");

    await screen.findByRole("alert");
    const line = screen.getByRole("group", { name: "로그인 상태" });
    expect(within(line).getByText(SIGNED_OUT_LINE)).toBeTruthy();
    expect(within(line).getByRole("button", { name: "로그인하고 질문하기" })).toBeTruthy();
    expect(isDisabled(requestBox())).toBe(false);
  });

  test("익명 질문이 허용되지 않으면 알림 아래가 signed-out 화면이다", async () => {
    serveSettings();
    serveAnswers({ status: "denied", message: "거절", anonymous: false });

    openWidget("site=shop");

    await screen.findByRole("alert");
    await screen.findByText("로그인해야 질문할 수 있습니다");
    expect(isDisabled(requestBox())).toBe(true);
  });

  test("대화는 지우지 않는다", async () => {
    serveSettings();
    const site = serveAnswers(signedIn());
    onStart(FINISHED);
    const user = openWidget("site=shop");
    await opened();
    await ask(user, "배송 어디쯤이에요?");
    await findOutput("도착 예정입니다.");

    site.answer = { status: "denied", message: "거절", anonymous: true };
    showDocument();

    await screen.findByRole("alert");
    expect(screen.getByText("배송 어디쯤이에요?")).toBeTruthy();
  });

  test("돌아온 신호의 다른 답은 알림을 걷지 않고, 로그인 단추를 누르면 걷는다", async () => {
    serveSettings();
    fakeWindowOpen();
    const site = serveAnswers({ status: "denied", message: "거절", anonymous: true });
    const user = openWidget("site=shop");
    await screen.findByRole("alert");

    site.answer = SIGNED_OUT;
    showDocument();
    await screen.findByText("로그인해야 질문할 수 있습니다");
    expect(screen.getByRole("alert").textContent).toBe("거절");

    await user.click(loginButton());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("질문을 보내거나 새 대화를 열면 알림이 걷힌다", async () => {
    serveSettings();
    const site = serveAnswers({ status: "denied", message: "거절", anonymous: true });
    onStart(FINISHED);
    const user = openWidget("site=shop");
    await screen.findByRole("alert");
    site.answer = { token: siteToken("anonymous") };

    await opened();
    await ask(user, "배송 어디쯤이에요?");
    await findOutput("도착 예정입니다.");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("실패한 교환의 '다시 보내기'를 눌러도 알림이 걷힌다", async () => {
    serveSettings();
    const site = serveAnswers(signedIn());
    let call = 0;
    onStart(() => {
      call += 1;
      return call === 1 ? rejection(500) : FINISHED();
    });
    const user = openWidget("site=shop");
    await opened();
    await ask(user, "배송 어디쯤이에요?");
    const failure = await screen.findByRole("alert");

    site.answer = { status: "denied", message: "거절", anonymous: true };
    showDocument();
    await screen.findByText("거절");

    // 익명 토큰은 알림을 걷지 않으므로, 알림이 걷히면 다시 보내기가 걷은 것이다.
    site.answer = { token: siteToken("anonymous") };
    await user.click(within(failure).getByRole("button", { name: "다시 보내기" }));

    await findOutput("도착 예정입니다.");
    expect(screen.queryByText("거절")).toBeNull();
  });

  test("질문을 보내다 거절을 받으면 질문이 입력창으로 돌아오고 거절 알림만 선다", async () => {
    serveSettings();
    const site = serveAnswers(signedIn());
    onStart(FINISHED);
    const user = openWidget("site=shop");
    await opened();
    await ask(user, "배송 어디쯤이에요?");
    await findOutput("도착 예정입니다.");

    site.answer = { status: "denied", message: "이 사이트에서 막혔습니다", anonymous: true };
    await ask(user, "다음 질문");

    expect((await screen.findByRole("alert")).textContent).toBe("이 사이트에서 막혔습니다");
    expect(requestBox()).toHaveProperty("value", "다음 질문");
    expect(screen.getByText("배송 어디쯤이에요?")).toBeTruthy();
    expect(screen.queryByText(/로그인 정보를 받지 못했습니다/)).toBeNull();
  });

  test("새 대화를 열면 알림이 걷힌다", async () => {
    serveSettings();
    serveAnswers({ status: "denied", message: "거절", anonymous: true });
    const user = openWidget("site=shop");
    await screen.findByRole("alert");

    await user.click(screen.getByRole("button", { name: "새 대화" }));

    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("로그인한 사람의 토큰이 오면 알림이 걷힌다", async () => {
    serveSettings();
    const site = serveAnswers({ status: "denied", message: "거절", anonymous: true });
    openWidget("site=shop");
    await screen.findByRole("alert");

    site.answer = signedIn("김하나");
    showDocument();

    await screen.findByText("김하나");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

// --- 로그인 창에는 저장한 대화를 넘기지 않는다(step-up-login 티켓 04, 규칙 21) ---

/** 저장소의 지금 내용. 키의 차례와 상관없이 견준다. */
function stored(): Record<string, string | null> {
  const keys = Array.from({ length: sessionStorage.length }, (_, index) =>
    sessionStorage.key(index),
  );
  return Object.fromEntries(keys.map((key) => [key ?? "", sessionStorage.getItem(key ?? "")]));
}

describe("로그인 창을 여는 순간의 저장", () => {
  /** 이 위젯의 대화, 다른 에이전트의 대화, 사이트가 둔 값이 든 저장소를 만든다. */
  function seed(): Record<string, string | null> {
    sessionStorage.setItem(STORAGE_KEY, savedConversation({ sub: SUBJECT, verified: false }));
    sessionStorage.setItem(
      storageKeyOf("refund-helper"),
      savedConversation({ sub: SUBJECT, verified: false }),
    );
    sessionStorage.setItem("shop-cart", "3");
    return stored();
  }

  for (const [label, blocked] of [
    ["새 창이 열리면", false],
    ["새 창이 막혀도", true],
  ] as const) {
    test(`${label} 여는 순간에는 대화가 없고 연 뒤에는 그대로 있다. 사이트가 둔 값은 건드리지 않는다`, async () => {
      serveSettings();
      serveAnswers({ token: siteToken("anonymous") });
      const user = openWidget("site=shop");
      await screen.findByRole("group", { name: "로그인 상태" });
      const before = seed();
      let atOpen: Record<string, string | null> = {};
      const login = fakeWindowOpen({
        blocked,
        onOpen: () => {
          atOpen = stored();
        },
      });

      await user.click(loginButton());

      expect(login.calls).toHaveLength(1);
      expect(atOpen).toEqual({ "shop-cart": "3" });
      expect(stored()).toEqual(before);
    });
  }

  test("로그인해야 질문할 수 있을 때의 단추도 같다", async () => {
    serveSettings();
    serveAnswers(SIGNED_OUT);
    captureErrors();
    const user = openWidget("site=shop");
    await screen.findByRole("group", { name: "로그인 상태" });
    sessionStorage.setItem(
      storageKeyOf("refund-helper"),
      savedConversation({ sub: SUBJECT, verified: false }),
    );
    let atOpen: Record<string, string | null> = {};
    fakeWindowOpen({
      onOpen: () => {
        atOpen = stored();
      },
    });

    const [button] = screen.getAllByRole("button", { name: "로그인하고 질문하기" });
    if (button === undefined) {
      throw new Error("로그인 단추가 없다");
    }
    await user.click(button);

    expect(atOpen).toEqual({});
    expect(sessionStorage.getItem(storageKeyOf("refund-helper"))).not.toBeNull();
  });
});

// 로그인 요구로 끝난 질문의 안내(step-up-login 티켓 06). 로그인 안내와 다시 보내기는 아래 "로그인 안내와 다시 보내기"가 본다. 여기서는
// 어느 사람에게 어느 안내가 서는지와 개발자 도구의 한 줄만 본다.
describe("로그인 요구로 끝난 질문의 안내", () => {
  const MISSING_MARK =
    "로그인한 사람의 토큰에 로그인 확인 표시(login_verified)가 없어 로그인이 필요한 질문에 답할 수 없습니다. 사이트 백엔드가 로그인한 사람의 토큰에 login_verified: true 를 적어 주세요.";

  function anonymous(): Record<string, unknown> {
    return { token: siteToken("anonymous") };
  }

  function verified(): Record<string, unknown> {
    return {
      token: siteToken("verified", { iss: ISSUER, sub: SUBJECT, login_verified: true }),
      signedIn: true,
      name: "김하나",
    };
  }

  function markLines(errors: readonly string[]): string[] {
    return errors.filter((error) => error.includes("login_verified"));
  }

  /** 위젯 설정(`settings`)과 사이트의 답(`answer`)을 두고 로그인 요구로 끝나는 질문을 보낸다. */
  async function askLoginOnly(
    answer: Record<string, unknown>,
    settings: Record<string, unknown>,
    name = "답할 수 없는 질문 안내",
  ): Promise<HTMLElement> {
    serveSettings(settings);
    serveAnswers(answer);
    onStart(LOGIN_REQUIRED);
    const user = openWidget("site=shop");
    await opened();
    await ask(user, "적립금은?");
    return screen.findByRole("group", { name });
  }

  for (const [label, answer, settings, lines] of [
    ["로그인 확인 표시가 없는 로그인한 사람(로그인 주소가 있다)", signedIn, {}, [MISSING_MARK]],
    [
      "로그인 확인 표시가 없는 로그인한 사람(로그인 주소가 없다)",
      signedIn,
      { login_url: null },
      [MISSING_MARK],
    ],
    ["로그인 확인 표시가 있는 사람", verified, {}, []],
    ["로그인하지 않은 사람(로그인 주소가 없다)", anonymous, { login_url: null }, []],
  ] as const) {
    test(`${label}의 답할 수 없는 질문 안내에는 단추가 없고 개발자 도구의 로그인 확인 표시 줄은 ${String(lines.length)}개다`, async () => {
      const errors = captureErrors();

      const notice = await askLoginOnly(answer(), settings);

      expect(within(notice).queryAllByRole("button")).toEqual([]);
      expect(screen.queryByRole("button", { name: "로그인하고 답 받기" })).toBeNull();
      await settle();
      expect(markLines(errors)).toEqual(lines);
    });
  }

  test("로그인하지 않은 사람(로그인 주소가 있다)의 로그인 안내는 단추를 하나 두고 개발자 도구에 줄을 남기지 않는다", async () => {
    const errors = captureErrors();

    const notice = await askLoginOnly(anonymous(), {}, "로그인이 필요한 질문 안내");

    expect(within(notice).getAllByRole("button")).toHaveLength(1);
    await settle();
    expect(markLines(errors)).toEqual([]);
  });

  for (const [label, next] of [
    ["고지 요구", { status: "notice-required", signedIn: true, name: "김하나" }],
    ["로그인 거절", { status: "denied", message: "거절", anonymous: true }],
    ["로그인 시간이 끝남", { status: "expired" }],
  ] as const) {
    test(`안내가 설 때 마지막 답이 토큰이 아니면(${label}) 로그인한 사람이었어도 줄을 남기지 않는다`, async () => {
      const errors = captureErrors();
      serveSettings({ notice_full: "고지 전문" });
      const site = serveAnswers(signedIn());
      const hold = gate();
      onStart(() =>
        stream([
          frame(0, { type: "started", run_id: "run_1" }),
          hold.wait,
          frame(1, {
            type: "failed",
            message: "고정 문구",
            run_id: "run_1",
            cause: "login_required",
          }),
        ]),
      );
      const user = openWidget("site=shop");
      await opened();
      await ask(user, "적립금은?");
      await screen.findByRole("progressbar");
      site.answer = next;
      showDocument();
      await settle();

      hold.open();

      await screen.findByRole("group", { name: "로그인이 필요한 질문 안내", hidden: true });
      await settle();
      expect(markLines(errors)).toEqual([]);
    });
  }
});

// 로그인 안내와 다시 보내기(step-up-login 티켓 07). 안내의 갈래 다섯, 단추, 다시 보내는 때, 읽어 주는 글, 포커스를 본다. 저장과 새로
// 고침은 WidgetStorage.test, 넘겨받지 못하는 때는 WidgetTokenReuse.test 가 본다.
describe("로그인 안내와 다시 보내기", () => {
  const NOTICE = "로그인이 필요한 질문 안내";
  const UNANSWERABLE = "답할 수 없는 질문 안내";
  const TITLE = "이 질문에 답하려면 로그인이 필요합니다";
  const BODY = "로그인하고 돌아오면 이 질문을 자동으로 다시 보냅니다.";
  const PRESS = "로그인하고 답 받기";
  const RESENT = "로그인한 뒤 질문을 다시 보냈습니다";
  const UNANSWERABLE_HEADING = "이 사이트에서는 답할 수 없는 질문입니다";

  function answered(output = "도착 예정입니다.", runId = "run_2"): () => Response {
    return () =>
      items({ type: "started", run_id: runId }, { type: "finished", output, stopped: null });
  }

  function failedOnce(cause: "login_required" | "timeout", runId: string): () => Response {
    return () =>
      items(
        { type: "started", run_id: runId },
        { type: "failed", message: "고정 문구", run_id: runId, cause },
      );
  }

  /** 안내에서 단추를 누르지 않고, 다른 창에서 로그인한 것처럼 위젯으로 돌아온다(주체가 바뀌는 사이트). */
  function returnLoggedIn(site: TimedSite): void {
    logIn(site);
    showDocument();
  }

  function notice(): HTMLElement {
    return screen.getByRole("group", { name: NOTICE });
  }

  /** 로그인하지 않은 사람의 질문 하나가 로그인 요구에 닿은 화면까지. `replies` 는 시작 경로의 응답 차례다. */
  async function askedAnonymous(
    replies: readonly (() => Response)[] = [LOGIN_REQUIRED, answered()],
    settings: Record<string, unknown> = {},
  ) {
    const site = serveTimedTokens();
    const starts = onStart(inTurn(...replies));
    const user = await openSiteWidget(settings);
    await ask(user, "적립금은?");
    await screen.findByRole("group", { name: NOTICE });
    return { site, starts, user };
  }

  test("로그인하지 않은 사람의 질문이 로그인 요구에 닿으면 로그인 안내가 서고 단추의 글은 고정이며 제목과 본문을 한 번 읽는다", async () => {
    await askedAnonymous([LOGIN_REQUIRED], { login_label: "회원 로그인" });

    const card = notice();
    expect(within(card).getByText(TITLE)).toBeTruthy();
    expect(within(card).getByText(BODY)).toBeTruthy();
    expect(within(card).getByRole("button", { name: PRESS })).toBeTruthy();
    expect(screen.queryByRole("group", { name: UNANSWERABLE })).toBeNull();
    expect(screen.queryByRole("button", { name: "다시 보내기" })).toBeNull();
    expect(screen.queryByText("run_7")).toBeNull();
    expect(readAloud().filter((text) => text === TITLE)).toHaveLength(1);
    expect(readAloud().filter((text) => text === BODY)).toHaveLength(1);
    expect(document.activeElement).toBe(requestBox());
    await untilSaved((saved) => {
      expect(saved).toContain('"login":"waiting"');
    });
  });

  test("안내의 단추는 로그인 주소를 새 창으로 열고, 누른 뒤의 문장은 안내 안에만 선다", async () => {
    const { user } = await askedAnonymous();
    const login = fakeWindowOpen();

    await user.click(within(notice()).getByRole("button", { name: PRESS }));

    expect(login.calls[0]?.[0]).toBe(LOGIN_URL);
    expect(within(notice()).getByText(OPENED_NOTE)).toBeTruthy();
    expect(screen.getAllByText(OPENED_NOTE)).toHaveLength(1);
  });

  test("새 창이 막히면 '로그인 페이지 열기' 링크는 안내 안에만 선다", async () => {
    const { user } = await askedAnonymous();
    fakeWindowOpen({ blocked: true });

    await user.click(within(notice()).getByRole("button", { name: PRESS }));

    expect(within(notice()).getByRole("link", { name: "로그인 페이지 열기" })).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "로그인 페이지 열기" })).toHaveLength(1);
  });

  test("위쪽 줄의 단추를 누른 문장은 그 단추 곁에만 서고, 안내의 단추를 누르면 안내로 옮겨 선다", async () => {
    const { user } = await askedAnonymous();
    fakeWindowOpen();
    const line = screen.getByRole("group", { name: "로그인 상태" });

    await user.click(within(line).getByRole("button", { name: "로그인하고 질문하기" }));

    expect(within(line).getByText(OPENED_NOTE)).toBeTruthy();
    expect(screen.getAllByText(OPENED_NOTE)).toHaveLength(1);

    await user.click(within(notice()).getByRole("button", { name: PRESS }));

    expect(within(notice()).getByText(OPENED_NOTE)).toBeTruthy();
    expect(screen.getAllByText(OPENED_NOTE)).toHaveLength(1);
  });

  for (const { name, answer, keepsButton } of [
    { name: "로그인 시간이 끝남", answer: { status: "expired" }, keepsButton: false },
    {
      name: "로그인 없이 계속할 수 없는 로그인 거절",
      answer: { status: "denied", message: "거절", anonymous: false },
      keepsButton: false,
    },
    {
      name: "로그인 없이 계속할 수 있는 로그인 거절",
      answer: { status: "denied", message: "거절", anonymous: true },
      keepsButton: true,
    },
  ]) {
    test(`${name}이면 안내의 제목과 본문은 남고 단추는 ${keepsButton ? "남는다" : "없다"}`, async () => {
      captureErrors();
      await askedAnonymous();
      removeTokenListeners();
      serveAnswers(answer);

      showDocument();
      await settle();

      const card = screen.getByRole("group", { name: NOTICE, hidden: true });
      expect(within(card).getByText(BODY)).toBeTruthy();
      expect(within(card).queryAllByRole("button", { hidden: true })).toHaveLength(
        keepsButton ? 1 : 0,
      );
    });
  }

  test("URL 방식의 창이 연 창을 잃으면 안내의 단추를 누를 수 없다", async () => {
    const opener = useOpenedWindow();
    await askedAnonymous();

    opener.close();
    showDocument();
    await settle();

    expect(within(notice()).getByRole("button", { name: PRESS })).toHaveProperty("disabled", true);
  });

  test("로그인하지 않고 돌아오면 안내는 그대로이고 다시 보내지 않는다", async () => {
    const { starts } = await askedAnonymous();

    showDocument();
    await settle();

    expect(notice()).toBeTruthy();
    expect(starts).toHaveLength(1);
  });

  test("로그인하고 돌아오면 같은 질문이 한 번만 다시 가고, 흐린 한 줄이 서고, 적던 글이 남고, 한 줄을 읽는다", async () => {
    const { site, starts, user } = await askedAnonymous();
    await user.type(requestBox(), "적던 글");

    returnLoggedIn(site);

    await findOutput("도착 예정입니다.");
    expect(starts.map((request) => request.body)).toEqual([
      { agent: "order-helper", request: "적립금은?" },
      { agent: "order-helper", request: "적립금은?" },
    ]);
    expect(starts[1]?.authorization).toBe(`Bearer ${site.issued[1] ?? ""}`);
    expect(shownRequests()).toEqual(["적립금은?"]);
    expect(screen.getByText(RESENT, { selector: "li span" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: NOTICE })).toBeNull();
    // 앞서 부른 도구의 줄은 지운다. 다시 보낸 실행은 도구를 부르지 않았다.
    expect(screen.queryByText(/도구 \d+개를 불렀습니다/)).toBeNull();
    expect(requestBox()).toHaveProperty("value", "적던 글");
    expect(readAloud().filter((text) => text === RESENT)).toHaveLength(1);
    await untilSaved((saved) => {
      expect(saved).toContain('"login":"resent"');
    });
  });

  test("로그인한 뒤 같은 질문을 다시 보내면 앞서 굳은 글도 지운다", async () => {
    const said = () =>
      items(
        { type: "started", run_id: "run_7" },
        { type: "calling", tools: ["points.mine"], interim_text: "적립금을 확인해 보겠습니다." },
        { type: "failed", message: "고정 문구", run_id: "run_7", cause: "login_required" },
      );
    const { site } = await askedAnonymous([said, answered()]);
    const interim = () =>
      within(screen.getByRole("region", { name: "대화" })).queryByText(
        "적립금을 확인해 보겠습니다.",
        { selector: "ol p" },
      );
    expect(interim()).toBeTruthy();

    returnLoggedIn(site);

    await findOutput("도착 예정입니다.");
    expect(interim()).toBeNull();
  });

  test("앞 대화가 있으면 다시 보낸 질문은 그 대화의 마지막으로 끝난 실행을 잇는다", async () => {
    const site = serveTimedTokens();
    onStart(FINISHED);
    const continued = onContinue(
      inTurn(failedOnce("login_required", "run_7"), answered("이어 간 답")),
    );
    const user = await openSiteWidget();
    await ask(user, "첫째");
    await findOutput("도착 예정입니다.");
    await ask(user, "적립금은?");
    await screen.findByRole("group", { name: NOTICE });

    returnLoggedIn(site);

    await findOutput("이어 간 답");
    expect(continued.map((request) => request.url)).toEqual([
      `${location.origin}/end-user/runs/run_1/continuation`,
      `${location.origin}/end-user/runs/run_1/continuation`,
    ]);
    expect(shownRequests()).toEqual(["첫째", "적립금은?"]);
  });

  test("돌아온 신호가 잇따라 와도 다시 보내는 것은 한 번이다", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const hold = gate();
    const { site, starts, user } = await askedAnonymous([
      LOGIN_REQUIRED,
      () =>
        stream([
          frame(0, { type: "started", run_id: "run_2" }),
          hold.wait,
          frame(1, { type: "finished", output: "도착 예정입니다.", stopped: null }),
        ]),
    ]);
    const login = fakeWindowOpen();
    await user.click(within(notice()).getByRole("button", { name: PRESS }));
    logIn(site);

    focusWindow();
    showDocument();
    showRevivedPage();
    login.close();
    await advance(5_000);

    expect(starts).toHaveLength(2);
    hold.open();
    await findOutput("도착 예정입니다.");
    expect(screen.getByText(RESENT, { selector: "li span" })).toBeTruthy();
  });

  test("답을 기다리는 사이에 로그인했고 주체가 그대로면 안내 없이 한 번만 다시 보낸다", async () => {
    const site = serveTimedTokens();
    const hold = gate();
    const starts = onStart(
      inTurn(
        () =>
          stream([
            frame(0, { type: "started", run_id: "run_1" }),
            hold.wait,
            frame(1, {
              type: "failed",
              message: "고정 문구",
              run_id: "run_1",
              cause: "login_required",
            }),
          ]),
        answered(),
      ),
    );
    const user = await openSiteWidget();
    await ask(user, "적립금은?");
    await screen.findByRole("progressbar");
    site.verified = true;
    site.signedIn = true;
    showDocument();
    await waitFor(() => {
      expect(site.ids).toHaveLength(2);
    });

    hold.open();

    await findOutput("도착 예정입니다.");
    expect(starts).toHaveLength(2);
    expect(screen.queryByRole("group", { name: NOTICE })).toBeNull();
    expect(readAloud()).not.toContain(TITLE);
    expect(screen.getByText(RESENT, { selector: "li span" })).toBeTruthy();
    expect(shownRequests()).toEqual(["적립금은?"]);
  });

  test("다시 보낸 질문이 또 로그인 요구로 끝나면 흐린 한 줄과 답할 수 없는 질문 안내이고 더 보내지 않는다", async () => {
    const { site, starts } = await askedAnonymous([
      LOGIN_REQUIRED,
      failedOnce("login_required", "run_8"),
    ]);

    returnLoggedIn(site);

    await screen.findByRole("group", { name: UNANSWERABLE });
    await settle();
    expect(screen.getByText(RESENT, { selector: "li span" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: NOTICE })).toBeNull();
    expect(screen.queryByRole("button", { name: PRESS })).toBeNull();
    expect(starts).toHaveLength(2);
    expect(readAloud()).toContain(UNANSWERABLE_HEADING);
  });

  test("다시 보낸 질문이 다른 까닭으로 실패하면 한 줄과 실패 알림이 함께 서고, '다시 보내기'의 새 교환에는 한 줄이 없다", async () => {
    const { site, user } = await askedAnonymous([
      LOGIN_REQUIRED,
      failedOnce("timeout", "run_8"),
      answered("다시 받은 답", "run_9"),
    ]);
    returnLoggedIn(site);
    await screen.findByRole("alert");
    expect(screen.getByText(RESENT, { selector: "li span" })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "다시 보내기" }));

    await findOutput("다시 받은 답");
    expect(screen.getAllByText(RESENT, { selector: "li span" })).toHaveLength(1);
    expect(shownRequests()).toEqual(["적립금은?", "적립금은?"]);
  });

  test("다시 보낸 질문이 상한에 걸리면 입력창으로 돌아오고 적던 글 앞에 붙는다", async () => {
    const { site, user } = await askedAnonymous([
      LOGIN_REQUIRED,
      () => limited("principal_rate", "60"),
    ]);
    await user.type(requestBox(), "적던 글");

    returnLoggedIn(site);

    await waitFor(() => {
      expect(requestBox()).toHaveProperty("value", "적립금은?\n적던 글");
    });
    expect(shownRequests()).toEqual([]);
  });

  test("다시 보낼 때 토큰이 거절되면 새로 받아 한 번 더 보낸다", async () => {
    const { site, starts } = await askedAnonymous([
      LOGIN_REQUIRED,
      () => rejection(401),
      answered(),
    ]);

    returnLoggedIn(site);

    await findOutput("도착 예정입니다.");
    expect(starts).toHaveLength(3);
    expect(starts[2]?.authorization).not.toBe(starts[1]?.authorization);
  });

  test("다시 보낼 때 앞 실행을 찾지 못하면 1초 뒤 한 번 더 해 보고 새 대화로 시작한다", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const site = serveTimedTokens();
    const starts = onStart(inTurn(FINISHED, answered("새 대화의 답")));
    const continued = onContinue(
      inTurn(
        failedOnce("login_required", "run_7"),
        () => rejection(404),
        () => rejection(404),
      ),
    );
    const user = await openSiteWidget();
    await ask(user, "첫째");
    await findOutput("도착 예정입니다.");
    await ask(user, "적립금은?");
    await screen.findByRole("group", { name: NOTICE });

    returnLoggedIn(site);
    await waitFor(() => {
      expect(continued).toHaveLength(2);
    });
    await advance(1_000);

    await findOutput("새 대화의 답");
    expect(continued).toHaveLength(3);
    expect(starts).toHaveLength(2);
    expect(screen.getByText("이전 대화를 이어 갈 수 없어 새 대화로 시작합니다.")).toBeTruthy();
    expect(screen.getByText(RESENT, { selector: "li span" })).toBeTruthy();
  });

  test("다른 질문을 보내면 걸린 질문은 제목만 남고, 뒤에 로그인해도 가지 않는다", async () => {
    const { site, starts, user } = await askedAnonymous([LOGIN_REQUIRED, answered("보통 답")]);
    await ask(user, "배송은?");
    await findOutput("보통 답");

    const card = notice();
    expect(card.textContent).toBe(TITLE);
    await untilSaved((saved) => {
      expect(saved).toContain('"login":"passed"');
    });

    returnLoggedIn(site);
    await settle();

    expect(starts).toHaveLength(2);
    expect(screen.queryByText(RESENT, { selector: "li span" })).toBeNull();
    expect(notice().textContent).toBe(TITLE);
  });

  test("새로 보낸 질문이 상한에 걸려 돌아와도 지나간 질문은 되살리지 않는다", async () => {
    const { site, starts, user } = await askedAnonymous([
      LOGIN_REQUIRED,
      () => limited("principal_rate", "60"),
    ]);
    await ask(user, "배송은?");
    await waitFor(() => {
      expect(requestBox()).toHaveProperty("value", "배송은?");
    });

    returnLoggedIn(site);
    await settle();

    expect(starts).toHaveLength(2);
    expect(notice().textContent).toBe(TITLE);
  });

  test("'새 대화'를 누르면 걸린 질문도 지워져 로그인해도 가지 않는다", async () => {
    const { site, starts, user } = await askedAnonymous();

    await user.click(screen.getByRole("button", { name: "새 대화" }));
    returnLoggedIn(site);
    await settle();

    expect(starts).toHaveLength(1);
    expect(screen.queryByText("적립금은?")).toBeNull();
  });

  test("로그인 주소가 없는 사이트는 답할 수 없는 질문 안내이고 로그인한 토큰이 와도 다시 보내지 않는다", async () => {
    const site = serveTimedTokens();
    const starts = onStart(LOGIN_REQUIRED);
    const user = await openSiteWidget({ login_url: null });
    await ask(user, "적립금은?");
    await screen.findByRole("group", { name: UNANSWERABLE });

    returnLoggedIn(site);
    await settle();

    expect(starts).toHaveLength(1);
    expect(screen.getByRole("group", { name: UNANSWERABLE })).toBeTruthy();
    expect(sessionStorage.getItem(STORAGE_KEY) ?? "").not.toContain('"login"');
  });

  test("로그인했는데 표시가 없고 주체가 그대로면 답할 수 없는 질문 안내로 바뀌고 개발자 도구에 한 줄이 남는다", async () => {
    const errors = captureErrors();
    const { site, starts } = await askedAnonymous();
    site.signedIn = true;

    showDocument();

    await screen.findByRole("group", { name: UNANSWERABLE });
    await settle();
    expect(screen.queryByRole("group", { name: NOTICE })).toBeNull();
    expect(screen.queryByRole("button", { name: PRESS })).toBeNull();
    expect(errors.filter((error) => error.includes("login_verified"))).toHaveLength(1);
    expect(readAloud()).toContain(UNANSWERABLE_HEADING);
    expect(starts).toHaveLength(1);
    await untilSaved((saved) => {
      expect(saved).not.toContain('"login"');
    });
  });

  for (const { name, pending } of [
    { name: "안내가 선 뒤에 고지 확인을 요구받으면", pending: false },
    { name: "답을 기다리는 사이에 로그인해 고지 확인을 먼저 요구받으면", pending: true },
  ]) {
    test(`${name} 확인해 토큰을 받은 뒤에 한 번 다시 보낸다`, async () => {
      const site = serveTimedTokens();
      const hold = gate();
      const starts = onStart(
        inTurn(
          () =>
            stream([
              frame(0, { type: "started", run_id: "run_1" }),
              pending ? hold.wait : Promise.resolve(),
              frame(1, {
                type: "failed",
                message: "고정 문구",
                run_id: "run_1",
                cause: "login_required",
              }),
            ]),
          answered(),
        ),
      );
      const user = await openSiteWidget({ notice_full: "고지 전문" });
      await ask(user, "적립금은?");
      if (!pending) {
        await screen.findByRole("group", { name: NOTICE });
      }
      removeTokenListeners();
      const acknowledged = serveAnswers({
        status: "notice-required",
        signedIn: true,
        name: "김하나",
      });
      showDocument();
      await screen.findByRole("button", { name: "확인하고 질문하기" });
      hold.open();
      await screen.findByRole("group", { name: NOTICE, hidden: true });
      await settle();
      expect(starts).toHaveLength(1);

      logIn(site);
      removeTokenListeners();
      acknowledged.answer = {
        token: siteToken("member", {
          iss: ISSUER,
          sub: MEMBER,
          login_verified: true,
          anonymous_sub: SUBJECT,
        }),
        signedIn: true,
        name: "김하나",
      };
      serveAnswers(acknowledged.answer);
      await user.click(screen.getByRole("button", { name: "확인하고 질문하기" }));

      await findOutput("도착 예정입니다.");
      expect(starts).toHaveLength(2);
      expect(shownRequests()).toEqual(["적립금은?"]);
    });
  }

  test("안내가 떠도 포커스를 옮기지 않고 Shift+Tab 으로 안내의 단추에 닿으며, 단추가 사라지면 입력창으로 간다", async () => {
    const { site, user } = await askedAnonymous();
    expect(document.activeElement).toBe(requestBox());

    await user.tab({ shift: true });
    expect(document.activeElement).toBe(within(notice()).getByRole("button", { name: PRESS }));

    returnLoggedIn(site);

    await findOutput("도착 예정입니다.");
    expect(document.activeElement).toBe(requestBox());
  });

  test("안내의 링크에 포커스가 있다가 사라지면 입력창으로 옮긴다", async () => {
    const { site, user } = await askedAnonymous();
    fakeWindowOpen({ blocked: true });
    await user.click(within(notice()).getByRole("button", { name: PRESS }));
    within(notice()).getByRole("link", { name: "로그인 페이지 열기" }).focus();

    returnLoggedIn(site);

    await findOutput("도착 예정입니다.");
    expect(document.activeElement).toBe(requestBox());
  });

  test("입력창이 막혀 있으면 위젯이 그린 로그인 단추로 포커스를 옮긴다", async () => {
    captureErrors();
    const { user } = await askedAnonymous();
    await user.tab({ shift: true });
    removeTokenListeners();
    serveAnswers({ status: "denied", message: "거절", anonymous: false });

    showDocument();

    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "로그인하고 질문하기" }),
      );
    });
  });

  test("덮개가 덮고 있으면 닫힐 때 입력창으로 포커스를 옮긴다", async () => {
    const { site, user } = await askedAnonymous([LOGIN_REQUIRED, answered()], {
      notice_full: "고지 전문",
    });
    await user.tab({ shift: true });
    removeTokenListeners();
    const answers = serveAnswers({ status: "notice-required", signedIn: true });
    showDocument();
    await screen.findByRole("button", { name: "확인하고 질문하기" });
    logIn(site);
    answers.answer = {
      token: siteToken("member", {
        iss: ISSUER,
        sub: MEMBER,
        login_verified: true,
        anonymous_sub: SUBJECT,
      }),
      signedIn: true,
    };

    await user.click(screen.getByRole("button", { name: "확인하고 질문하기" }));

    await findOutput("도착 예정입니다.");
    expect(document.activeElement).toBe(requestBox());
  });
});
