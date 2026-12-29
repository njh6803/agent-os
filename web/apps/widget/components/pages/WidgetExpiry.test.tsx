// 위젯이 만료(`expired`)를 알리고 되돌려 놓은 질문을 입력창에 잇는다(widget-login-state 티켓 09). iframe 방식의 질의로 본다.
// 가짜는 HTTP(MSW)와 부모 창(testing/site.ts)과 새 창(testing/loginWindow.ts)뿐이다. 사이트의 답은 시험이 정하고, 돌아온
// 신호는 문서가 다시 보이는 것(testing/signals.ts)으로 낸다.

import { act, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, test } from "vitest";
import { fakeWindowOpen } from "../../testing/loginWindow";
import { api, network, rejection } from "../../testing/network";
import { showDocument } from "../../testing/signals";
import { ISSUER, onTokenRequest, post, siteToken } from "../../testing/site";
import {
  ask,
  FINISHED,
  findOutput,
  onStart,
  openWidget,
  requestBox,
  STORAGE_KEY,
} from "../../testing/widget";

const LOGIN_URL = "https://shop.example/login";
const SETTINGS_URL = new URL("/widget-settings/shop", window.location.origin).href;
const TITLE = "로그인 시간이 끝났습니다";
const FIRST_SENTENCE = "다시 로그인하면 이 대화를 이어 갈 수 있습니다.";
const KEPT_SENTENCE = "적어 둔 질문은 입력창에 남아 있습니다.";
const WITHOUT_URL = "이 사이트에서 다시 로그인한 뒤 이 창으로 돌아와 주세요.";
const EXPIRED = { status: "expired" };

function serveSettings(overrides: Record<string, unknown> = {}): void {
  network.use(
    http.get(SETTINGS_URL, () =>
      HttpResponse.json({
        schema_version: 1,
        agent: "order-helper",
        heading: "주문 도우미",
        login_url: LOGIN_URL,
        ...overrides,
      }),
    ),
  );
}

/** 사이트의 흉내. 시험이 `answer` 를 바꾸면 그다음 물음부터 그 답을 한다. 받은 까닭을 `reasons` 에 적는다. */
interface Site {
  answer: Record<string, unknown>;
  readonly reasons: (string | null)[];
}

function serveAnswers(first: Record<string, unknown>, log: string[] = []): Site {
  const site: Site = { answer: first, reasons: [] };
  onTokenRequest(({ id, message }) => {
    log.push("token");
    const reason: unknown = Reflect.get(message, "reason");
    site.reasons.push(typeof reason === "string" ? reason : null);
    post({ type: "agent-os/token", id, ...site.answer });
  });
  return site;
}

function signedIn(name = "김하나"): Record<string, unknown> {
  return { token: siteToken("signed-in"), signedIn: true, name };
}

function isDisabled(element: HTMLElement): boolean {
  return "disabled" in element && element.disabled === true;
}

async function opened(): Promise<void> {
  await waitFor(() => {
    expect(isDisabled(requestBox())).toBe(false);
  });
}

async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
}

/** 로그인한 채 질문 하나를 마치고, 사이트가 만료로 바뀐 뒤 둘째 질문을 보내 알림이 서게 한다. */
async function expireWhileAsking(
  site: Site,
  user: ReturnType<typeof openWidget>,
  second = "둘째 질문",
): Promise<void> {
  await opened();
  await ask(user, "첫 질문");
  await findOutput("도착 예정입니다.");
  site.answer = EXPIRED;
  await ask(user, second);
}

function card(): HTMLElement {
  return screen.getByRole("group", { name: "로그인 시간 만료" });
}

describe("만료 알림의 세 모양", () => {
  test("질문을 보내다 expired 를 받으면 질문이 입력창으로 돌아오고 카드가 선다", async () => {
    serveSettings();
    const site = serveAnswers(signedIn());
    const seen = onStart(FINISHED);
    const user = openWidget("site=shop");

    await expireWhileAsking(site, user);

    await screen.findByRole("group", { name: "로그인 시간 만료" });
    expect(within(card()).getByText(TITLE)).toBeTruthy();
    expect(within(card()).getByText(`${FIRST_SENTENCE} ${KEPT_SENTENCE}`)).toBeTruthy();
    expect(requestBox()).toHaveProperty("value", "둘째 질문");
    // 첫 질문 하나만 갔고, 만료로 받은 둘째 질문은 서버에 가지 않았다.
    expect(seen).toHaveLength(1);
  });

  test("카드는 지난 대화를 지우지 않고 보내기만 막는다", async () => {
    serveSettings();
    const site = serveAnswers(signedIn());
    const seen = onStart(FINISHED);
    const user = openWidget("site=shop");
    await expireWhileAsking(site, user);
    await screen.findByRole("group", { name: "로그인 시간 만료" });

    expect(screen.getByText("첫 질문")).toBeTruthy();
    expect(isDisabled(requestBox())).toBe(false);
    await user.type(requestBox(), " 더");
    await user.keyboard("{Enter}");
    await settle();

    expect(seen).toHaveLength(1);
    expect(requestBox()).toHaveProperty("value", "둘째 질문 더");
  });

  test("입력창이 비어 있으면 둘째 문장이 없다", async () => {
    serveSettings();
    serveAnswers(EXPIRED);
    openWidget("site=shop");

    await screen.findByRole("group", { name: "로그인 시간 만료" });
    expect(within(card()).getByText(FIRST_SENTENCE)).toBeTruthy();
    expect(screen.queryByText(KEPT_SENTENCE, { exact: false })).toBeNull();
  });

  test("덮는 상자 모양은 입력창을 덮는 대화상자로 선다", async () => {
    serveSettings({ expiry_notice_style: "overlay" });
    serveAnswers(EXPIRED);
    openWidget("site=shop");

    const dialog = await screen.findByRole("dialog", { name: TITLE });
    expect(within(dialog).getByText(FIRST_SENTENCE)).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "다시 로그인" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: "로그인 시간 만료" })).toBeNull();
  });

  test("띠 모양은 제목에 마침표가 붙고 둘째 문장이 없다", async () => {
    serveSettings({ expiry_notice_style: "banner" });
    const site = serveAnswers(signedIn());
    onStart(FINISHED);
    const user = openWidget("site=shop");
    await expireWhileAsking(site, user);

    await screen.findByText(`${TITLE}.`);
    expect(screen.getByText("다시 로그인하면 이 대화를 이어 갑니다.")).toBeTruthy();
    expect(screen.queryByText(KEPT_SENTENCE, { exact: false })).toBeNull();
    expect(requestBox()).toHaveProperty("value", "둘째 질문");
  });
});

describe("알림 안의 단추", () => {
  test("로그인 주소가 없으면 단추 없이 이 사이트에서 로그인하라는 글이 선다", async () => {
    serveSettings({ login_url: null });
    serveAnswers({ ...EXPIRED, anonymous: true });
    openWidget("site=shop");

    await screen.findByRole("group", { name: "로그인 시간 만료" });
    expect(within(card()).getByText(WITHOUT_URL)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "다시 로그인" })).toBeNull();
  });

  test("익명으로 계속할 수 없으면 로그인 없이 계속 단추가 없다", async () => {
    serveSettings();
    serveAnswers(EXPIRED);
    openWidget("site=shop");

    await screen.findByRole("group", { name: "로그인 시간 만료" });
    expect(screen.queryByRole("button", { name: "로그인 없이 계속" })).toBeNull();
  });

  test("다시 로그인은 로그인 단추와 같은 길로 새 창을 연다", async () => {
    serveSettings();
    const login = fakeWindowOpen();
    serveAnswers(EXPIRED);
    const user = openWidget("site=shop");
    await screen.findByRole("group", { name: "로그인 시간 만료" });

    await user.click(screen.getByRole("button", { name: "다시 로그인" }));

    expect(login.calls).toHaveLength(1);
    expect(login.calls[0]?.[0]).toBe(LOGIN_URL);
  });

  test("다시 로그인은 토큰을 묻기 전에 먼저 창을 연다", async () => {
    serveSettings();
    const login = fakeWindowOpen();
    serveAnswers(EXPIRED, login.log);
    const user = openWidget("site=shop");
    await screen.findByRole("group", { name: "로그인 시간 만료" });
    login.log.length = 0;

    await user.click(screen.getByRole("button", { name: "다시 로그인" }));

    await waitFor(() => {
      expect(login.log).toEqual(["open", "token"]);
    });
  });

  test("다시 로그인으로 여는 순간에도 저장한 대화는 없고 연 뒤에는 그대로 있다", async () => {
    serveSettings();
    const site = serveAnswers(signedIn());
    onStart(FINISHED);
    let atOpen = -1;
    fakeWindowOpen({
      onOpen: () => {
        atOpen = sessionStorage.length;
      },
    });
    const user = openWidget("site=shop");
    await expireWhileAsking(site, user);
    await screen.findByRole("group", { name: "로그인 시간 만료" });
    const before = sessionStorage.getItem(STORAGE_KEY);

    await user.click(screen.getByRole("button", { name: "다시 로그인" }));

    expect(atOpen).toBe(0);
    expect(sessionStorage.getItem(STORAGE_KEY)).toBe(before);
    expect(before).not.toBeNull();
  });

  test("로그인한 사람의 토큰이 다시 오면 알림이 걷히고 같은 대화가 이어진다", async () => {
    serveSettings();
    fakeWindowOpen();
    const site = serveAnswers(signedIn());
    onStart(FINISHED);
    const user = openWidget("site=shop");
    await expireWhileAsking(site, user);
    await screen.findByRole("group", { name: "로그인 시간 만료" });

    site.answer = signedIn();
    await user.click(screen.getByRole("button", { name: "다시 로그인" }));

    await waitFor(() => {
      expect(screen.queryByRole("group", { name: "로그인 시간 만료" })).toBeNull();
    });
    expect(screen.getByText("첫 질문")).toBeTruthy();
    expect(requestBox()).toHaveProperty("value", "둘째 질문");
  });

  test("로그인 없이 계속으로 받은 토큰이 로그아웃한 것이면 로그인한 사람의 대화만 지우고 적어 둔 질문을 남긴다", async () => {
    serveSettings();
    const verified = { iss: ISSUER, sub: "user-1", login_verified: true };
    const site = serveAnswers({ ...signedIn(), token: siteToken("signed-in", verified) });
    onStart(FINISHED);
    const user = openWidget("site=shop");
    await expireWhileAsking(site, user);
    site.answer = { ...EXPIRED, anonymous: true };
    showDocument();
    await screen.findByRole("button", { name: "로그인 없이 계속" });
    // 로그인하기 전과 뒤에 같은 sub 를 쓰는 사이트다.
    site.answer = { token: siteToken("anonymous", { iss: ISSUER, sub: "user-1" }) };

    await user.click(screen.getByRole("button", { name: "로그인 없이 계속" }));

    await waitFor(() => {
      expect(screen.queryByText("첫 질문")).toBeNull();
    });
    expect(requestBox()).toHaveProperty("value", "둘째 질문");
  });

  test("로그인 없이 계속은 까닭을 실어 묻고 대화만 지우며 적어 둔 질문을 남긴다", async () => {
    serveSettings();
    const site = serveAnswers(signedIn());
    onStart(FINISHED);
    const user = openWidget("site=shop");
    await expireWhileAsking(site, user);
    site.answer = { ...EXPIRED, anonymous: true };
    showDocument();
    await screen.findByRole("button", { name: "로그인 없이 계속" });
    site.reasons.length = 0;
    site.answer = { token: siteToken("anonymous", { iss: ISSUER, sub: "anonymous-1" }) };

    await user.click(screen.getByRole("button", { name: "로그인 없이 계속" }));

    await waitFor(() => {
      expect(screen.queryByRole("group", { name: "로그인 시간 만료" })).toBeNull();
    });
    expect(site.reasons).toContain("continue-anonymous");
    expect(screen.queryByText("첫 질문")).toBeNull();
    expect(requestBox()).toHaveProperty("value", "둘째 질문");
  });
});

describe("되돌려 놓는 질문", () => {
  for (const status of [401, 422, 429]) {
    test(`서버가 ${String(status)} 로 거절하면 질문이 입력창으로 돌아온다`, async () => {
      serveSettings();
      serveAnswers(signedIn());
      onStart(() => rejection(status));
      const user = openWidget("site=shop");
      await opened();

      await ask(user, "돌아올 질문");

      await waitFor(() => {
        expect(requestBox()).toHaveProperty("value", "돌아올 질문");
      });
    });
  }

  test("실행이 섰는지 알 수 없는 5xx 는 되돌리지 않는다", async () => {
    serveSettings();
    serveAnswers(signedIn());
    onStart(() => rejection(500));
    const user = openWidget("site=shop");
    await opened();

    await ask(user, "보낸 질문");
    await settle();

    expect(requestBox()).toHaveProperty("value", "");
  });

  test("그사이 입력창에 글을 적었으면 되돌리는 글을 앞에 두고 줄을 바꿔 잇는다", async () => {
    serveSettings();
    serveAnswers(signedIn());
    const wait = Promise.withResolvers<null>();
    network.use(
      http.post(api("/runs"), async () => {
        await wait.promise;
        return rejection(422);
      }),
    );
    const user = openWidget("site=shop");
    await opened();
    await ask(user, "앞서 보낸 질문");
    await user.type(requestBox(), "그 뒤에 적은 글");

    wait.resolve(null);

    await waitFor(() => {
      expect(requestBox()).toHaveProperty("value", "앞서 보낸 질문\n그 뒤에 적은 글");
    });
  });
});

describe("되돌리기 전에 주체가 바뀌면", () => {
  test("거절이 늦게 와도 앞 사람의 질문을 입력창에 되돌리지 않는다", async () => {
    serveSettings();
    const site = serveAnswers(signedIn());
    const wait = Promise.withResolvers<null>();
    network.use(
      http.post(api("/runs"), async () => {
        await wait.promise;
        return rejection(422);
      }),
    );
    const user = openWidget("site=shop");
    await opened();
    await ask(user, "앞 사람의 질문");
    site.answer = {
      token: siteToken("other", { iss: ISSUER, sub: "user-2" }),
      signedIn: true,
      name: "이다은",
    };
    showDocument();
    await screen.findByText("이다은");

    wait.resolve(null);
    await settle();

    expect(requestBox()).toHaveProperty("value", "");
  });
});

describe("덮개의 차례", () => {
  test("고지 전문 덮개가 열려 있어도 만료의 덮는 상자가 먼저 서고, 다시 로그인하면 고지 전문 덮개가 남는다", async () => {
    serveSettings({
      expiry_notice_style: "overlay",
      notice_full: "첫 문단",
      notice_full_style: "overlay",
    });
    const site = serveAnswers(signedIn());
    const user = openWidget("site=shop");
    await screen.findByRole("button", { name: "고지 전문" });
    await user.click(screen.getByRole("button", { name: "고지 전문" }));
    await screen.findByRole("dialog", { name: "고지 전문" });

    site.answer = EXPIRED;
    showDocument();

    await screen.findByRole("dialog", { name: TITLE });
    expect(screen.queryByRole("dialog", { name: "고지 전문" })).toBeNull();

    site.answer = signedIn();
    showDocument();
    await screen.findByRole("dialog", { name: "고지 전문" });
    expect(screen.queryByRole("dialog", { name: TITLE })).toBeNull();
  });
});

describe("함께 닿는 화면", () => {
  test("로그인 모드 사이트의 로그인 전에는 고지 줄이 없고 문의 링크만 혼자 선다", async () => {
    serveSettings({
      notice_summary: "질문은 기록됩니다.",
      contact_url: "https://shop.example/contact",
    });
    const site = serveAnswers({ status: "signed-out" });
    openWidget("site=shop");

    await screen.findByText("로그인해야 질문할 수 있습니다");
    expect(screen.queryByText("질문은 기록됩니다.", { exact: false })).toBeNull();
    expect(screen.getByRole("link", { name: /문의하기/ })).toBeTruthy();

    site.answer = signedIn();
    showDocument();

    await screen.findByText("질문은 기록됩니다.", { exact: false });
    expect(screen.getByRole("link", { name: /문의하기/ })).toBeTruthy();
  });

  test("로그인하기 전에는 예시 질문이 없고 로그인하면 첫 화면에 선다", async () => {
    serveSettings({ example_questions: ["환불은 어떻게 하나요?"] });
    const site = serveAnswers({ status: "signed-out" });
    openWidget("site=shop");

    await screen.findByText("로그인해야 질문할 수 있습니다");
    expect(screen.queryByRole("button", { name: "환불은 어떻게 하나요?" })).toBeNull();

    site.answer = signedIn();
    showDocument();

    await screen.findByRole("button", { name: "환불은 어떻게 하나요?" });
  });

  test("고지 확인이 필요한 답이 로그인한 사람의 것이면 덮개 위에도 이름이 선다", async () => {
    serveSettings({ notice_full: "첫 문단" });
    serveAnswers({ status: "notice-required", signedIn: true, name: "김하나" });
    openWidget("site=shop");

    await screen.findByText("김하나");
  });
});
