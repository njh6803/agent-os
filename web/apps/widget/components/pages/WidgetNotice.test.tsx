// 고지가 있는 사이트의 위젯(widget-login-state 티켓 06). 사이트가 `notice-required` 로 답하면 위젯이 덮개에서 고지 전문을
// 보이고, "확인하고 질문하기"를 누르면 까닭 `notice-acknowledged` 를 실어 토큰을 다시 묻는다. 확인한 뒤에도 입력창 아래의
// 고지 줄에서 전문을 다시 본다. iframe 방식의 질의로 본다(페이지 안 방식은 element/WidgetElement.test.tsx). 값 파일은 사례마다
// 받은 상태로 시작하고(testing/setup.ts) 위젯 설정만 응답을 흉내 낸다. 가짜는 HTTP(MSW)와 부모 창(testing/site)뿐이다.

import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, test, vi } from "vitest";
import { network } from "../../testing/network";
import { showDocument } from "../../testing/signals";
import { onTokenRequest, post, timedToken } from "../../testing/site";
import { ask, FINISHED, findOutput, onStart, openWidget, requestBox } from "../../testing/widget";

const SETTINGS_URL = new URL("/widget-settings/shop", window.location.origin).href;

const FULL = "첫 문단입니다.\n\n둘째 문단입니다.\n\n셋째 문단입니다.";
const SUMMARY = "질문과 출력은 기록됩니다.";
const GATE = "질문하기 전에 읽어 주세요";

/** 위젯 관리 서버가 주는 답. 고지 항목은 사례가 덮어 쓴다. */
function serveSettings(overrides: Record<string, unknown> = {}): void {
  network.use(
    http.get(SETTINGS_URL, () =>
      HttpResponse.json({
        schema_version: 1,
        agent: "order-helper",
        heading: "주문 도우미",
        notice_summary: SUMMARY,
        notice_full: FULL,
        ...overrides,
      }),
    ),
  );
}

/**
 * 사이트의 흉내. 까닭 없이 묻으면 `notice-required` 로 답하고, 까닭 `notice-acknowledged` 를 받으면 `afterAck` 로 답한다. 받은
 * 물음의 까닭을 차례로 적어 돌려준다(까닭이 없으면 null).
 */
function serveNotice(afterAck: "token" | "notice-required" = "token"): (string | null)[] {
  const reasons: (string | null)[] = [];
  onTokenRequest(({ id, message }) => {
    const reason =
      "reason" in message && typeof message.reason === "string" ? message.reason : null;
    reasons.push(reason);
    if (reason === "notice-acknowledged" && afterAck === "token") {
      post({ type: "agent-os/token", id, token: timedToken() });
    } else {
      post({ type: "agent-os/token", id, status: "notice-required" });
    }
  });
  return reasons;
}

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

async function gateShown(): Promise<HTMLElement> {
  return screen.findByRole("dialog", { name: GATE });
}

describe("고지 확인 덮개", () => {
  test("notice-required 를 받으면 덮개에 전문의 문단과 확인 단추가 서고 입력창이 막힌다", async () => {
    serveSettings();
    serveNotice();

    openWidget("site=shop");

    const dialog = await gateShown();
    expect(within(dialog).getByText("첫 문단입니다.")).toBeTruthy();
    expect(within(dialog).getByText("둘째 문단입니다.")).toBeTruthy();
    expect(within(dialog).getByText("셋째 문단입니다.")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "확인하고 질문하기" })).toBeTruthy();
    expect(isDisabled(requestBox())).toBe(true);
  });

  test("덮개가 서도 위쪽 띠의 설정 단추는 쓸 수 있고 덮개는 모달로 알리지 않는다", async () => {
    serveSettings();
    serveNotice();

    openWidget("site=shop");

    const dialog = await gateShown();
    expect(dialog.getAttribute("aria-modal")).toBeNull();
    expect(screen.getByRole("button", { name: "설정" }).closest("[inert]")).toBeNull();
  });

  test("확인하고 질문하기를 누르면 까닭 notice-acknowledged 를 실어 묻고, 토큰이 오면 덮개가 닫히고 포커스가 입력창으로 간다", async () => {
    serveSettings();
    const reasons = serveNotice("token");
    onStart(() => FINISHED());

    const user = openWidget("site=shop");
    const dialog = await gateShown();
    expect(reasons).toEqual([null]);

    await user.click(within(dialog).getByRole("button", { name: "확인하고 질문하기" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(reasons).toEqual([null, "notice-acknowledged"]);
    await waitFor(() => {
      expect(document.activeElement).toBe(requestBox());
    });
  });

  test("덮개가 닫힌 뒤에는 질문을 보낼 수 있다", async () => {
    serveSettings();
    serveNotice("token");
    const started = onStart(() => FINISHED());

    const user = openWidget("site=shop");
    const dialog = await gateShown();
    await user.click(within(dialog).getByRole("button", { name: "확인하고 질문하기" }));
    await waitFor(() => {
      expect(isDisabled(requestBox())).toBe(false);
    });

    await ask(user, "배송은 언제 와요?");

    await screen.findByText("도착 예정입니다.", { selector: "ol p" });
    expect(started).toHaveLength(1);
  });

  test("확인한 뒤에도 notice-required 가 다시 오면 덮개가 그대로 남는다", async () => {
    serveSettings();
    const reasons = serveNotice("notice-required");

    const user = openWidget("site=shop");
    const dialog = await gateShown();
    await user.click(within(dialog).getByRole("button", { name: "확인하고 질문하기" }));

    await waitFor(() => {
      expect(reasons).toEqual([null, "notice-acknowledged"]);
    });
    expect(screen.getByRole("dialog", { name: GATE })).toBeTruthy();
    expect(isDisabled(requestBox())).toBe(true);
  });

  test("notice-required 를 받았는데 위젯 설정에 고지 전문이 없으면 올바르지 않다는 알림과 까닭을 남기고 입력창을 막는다", async () => {
    serveSettings({ notice_full: null });
    serveNotice();
    const errors = captureErrors();

    openWidget("site=shop");

    await screen.findByText("위젯 설정이 올바르지 않습니다.");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(isDisabled(requestBox())).toBe(true);
    await waitFor(() => {
      expect(errors.some((line) => line.includes("notice_full"))).toBe(true);
    });
  });

  test("site 가 없는 위젯이 notice-required 를 받으면 올바르지 않다는 알림을 보인다", async () => {
    serveNotice();
    const errors = captureErrors();

    openWidget();

    await screen.findByText("위젯 설정이 올바르지 않습니다.");
    expect(isDisabled(requestBox())).toBe(true);
    // 기록은 그린 뒤의 효과에서 남아, 부하가 걸리면 알림보다 늦게 찍힐 수 있다.
    await waitFor(() => {
      expect(errors.some((line) => line.includes("site"))).toBe(true);
    });
  });
});

describe("고지 확인과 대화", () => {
  /**
   * 사이트의 흉내. `notice` 가 참이면 까닭 없는 물음에 `notice-required` 로 답하고, 그 밖의 물음에는 `subject` 의 토큰으로
   * 답한다. 시험이 두 값을 바꾸면 그다음 물음부터 달라진다.
   */
  function serveSwitchable(): { notice: boolean; subject: string } {
    const site = { notice: false, subject: "user-1" };
    onTokenRequest(({ id, message }) => {
      const reason =
        "reason" in message && typeof message.reason === "string" ? message.reason : null;
      if (site.notice && reason !== "notice-acknowledged") {
        post({ type: "agent-os/token", id, status: "notice-required" });
      } else {
        post({ type: "agent-os/token", id, token: timedToken("signed", 120, site.subject) });
      }
    });
    return site;
  }

  async function opened(): Promise<void> {
    await waitFor(() => {
      expect(isDisabled(requestBox())).toBe(false);
    });
  }

  test("뜰 때 저장한 대화가 있어도 고지를 확인하면 저장한 대화가 되살아나고 입력창이 열린다", async () => {
    serveSettings();
    const site = serveSwitchable();
    onStart(() => FINISHED());
    const first = openWidget("site=shop");
    await opened();
    await ask(first, "배송은 언제 와요?");
    await findOutput("도착 예정입니다.");
    cleanup();

    site.notice = true;
    const again = openWidget("site=shop");
    const dialog = await gateShown();
    await again.click(within(dialog).getByRole("button", { name: "확인하고 질문하기" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    await screen.findByText("배송은 언제 와요?");
    await opened();
    expect(screen.queryByText(/로그인 정보를 받지 못했습니다/)).toBeNull();
  });

  test("확인하는 사이에 주체가 바뀌면 앞 사람의 대화와 입력창의 글이 비워진다", async () => {
    serveSettings();
    const site = serveSwitchable();
    onStart(() => FINISHED());
    const user = openWidget("site=shop");
    await opened();
    await ask(user, "배송은 언제 와요?");
    await findOutput("도착 예정입니다.");
    await user.type(requestBox(), "다 쓰지 못한 글");

    site.notice = true;
    site.subject = "user-2";
    showDocument();
    const dialog = await gateShown();
    await user.click(within(dialog).getByRole("button", { name: "확인하고 질문하기" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(screen.queryAllByText("배송은 언제 와요?")).toHaveLength(0);
    expect(requestBox()).toHaveProperty("value", "");
  });
});

describe("고지 줄", () => {
  async function opened(): Promise<void> {
    await waitFor(() => {
      expect(isDisabled(requestBox())).toBe(false);
    });
  }

  test("짧은 줄과 전문이 있으면 글과 고지 전문 단추가 서고, 확인했는지와 상관없이 늘 선다", async () => {
    serveSettings();
    onTokenRequest(({ id }) => {
      post({ type: "agent-os/token", id, token: timedToken() });
    });

    openWidget("site=shop");
    await opened();

    const line = screen.getByRole("group", { name: "고지" });
    expect(within(line).getByText(SUMMARY, { exact: false })).toBeTruthy();
    expect(within(line).getByRole("button", { name: "고지 전문" })).toBeTruthy();
  });

  test("전문만 있으면 고지 전문 단추만 선다", async () => {
    onTokenRequest(({ id }) => {
      post({ type: "agent-os/token", id, token: timedToken() });
    });

    serveSettings({ notice_summary: null });
    openWidget("site=shop");
    await opened();

    const line = screen.getByRole("group", { name: "고지" });
    expect(within(line).getByRole("button", { name: "고지 전문" })).toBeTruthy();
    expect(within(line).queryByText(SUMMARY)).toBeNull();
  });

  test("짧은 줄만 있으면 글만 서고 고지 전문 단추가 없다", async () => {
    serveSettings({ notice_full: null });
    onTokenRequest(({ id }) => {
      post({ type: "agent-os/token", id, token: timedToken() });
    });

    openWidget("site=shop");
    await opened();

    const line = screen.getByRole("group", { name: "고지" });
    expect(within(line).getByText(SUMMARY, { exact: false })).toBeTruthy();
    expect(within(line).queryByRole("button", { name: "고지 전문" })).toBeNull();
  });

  test("둘 다 없으면 고지 줄이 없다", async () => {
    serveSettings({ notice_full: null, notice_summary: null });
    onTokenRequest(({ id }) => {
      post({ type: "agent-os/token", id, token: timedToken() });
    });

    openWidget("site=shop");
    await opened();

    expect(screen.queryByRole("group", { name: "고지" })).toBeNull();
  });

  test("기본(펼침)은 고지 전문을 누르면 줄 안에서 문단마다 펼쳐지고 다시 누르면 접힌다", async () => {
    serveSettings();
    onTokenRequest(({ id }) => {
      post({ type: "agent-os/token", id, token: timedToken() });
    });

    const user = openWidget("site=shop");
    await opened();
    const button = screen.getByRole("button", { name: "고지 전문" });
    expect(button.getAttribute("aria-expanded")).toBe("false");

    await user.click(button);

    expect(button.getAttribute("aria-expanded")).toBe("true");
    const line = screen.getByRole("group", { name: "고지" });
    expect(within(line).getByText("둘째 문단입니다.")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();

    await user.click(button);

    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(within(line).queryByText("둘째 문단입니다.")).toBeNull();
  });

  test("덮개로 보이기를 고른 사이트는 고지 전문을 누르면 덮개가 서고 닫기로 닫으면 포커스가 입력창으로 간다", async () => {
    serveSettings({ notice_full_style: "overlay" });
    onTokenRequest(({ id }) => {
      post({ type: "agent-os/token", id, token: timedToken() });
    });

    const user = openWidget("site=shop");
    await opened();

    await user.click(screen.getByRole("button", { name: "고지 전문" }));

    const dialog = await screen.findByRole("dialog", { name: "고지 전문" });
    expect(within(dialog).getByText("셋째 문단입니다.")).toBeTruthy();

    await user.click(within(dialog).getByRole("button", { name: "닫기" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(requestBox());
    });
  });

  test("대화 안의 카드로 보이기를 고른 사이트는 고지 전문을 누르면 대화 자리에 카드가 서고 닫기로 접힌다", async () => {
    serveSettings({ notice_full_style: "card" });
    onTokenRequest(({ id }) => {
      post({ type: "agent-os/token", id, token: timedToken() });
    });

    const user = openWidget("site=shop");
    await opened();

    await user.click(screen.getByRole("button", { name: "고지 전문" }));

    const card = await screen.findByRole("group", { name: "고지 전문" });
    expect(within(card).getByText("둘째 문단입니다.")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    // 카드가 서면 포커스를 받아 화면 안으로 온다.
    await waitFor(() => {
      expect(document.activeElement).toBe(card);
    });

    await user.click(within(card).getByRole("button", { name: "닫기" }));

    expect(screen.queryByRole("group", { name: "고지 전문" })).toBeNull();
    // 닫기 단추가 사라져도 포커스는 입력창으로 간다.
    await waitFor(() => {
      expect(document.activeElement).toBe(requestBox());
    });
  });

  test("고지 확인 덮개가 서 있는 동안에는 고지 전문의 덮개가 서지 않고, 확인이 끝난 뒤에 선다", async () => {
    serveSettings({ notice_full_style: "overlay" });
    serveNotice("token");

    const user = openWidget("site=shop");
    const gate = await gateShown();
    // 덮인 자리의 줄은 누를 수 없어도, 덮개 한 번에 하나의 규칙은 고지 확인이 먼저다.
    expect(screen.queryByRole("dialog", { name: "고지 전문" })).toBeNull();

    await user.click(within(gate).getByRole("button", { name: "확인하고 질문하기" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });
});
