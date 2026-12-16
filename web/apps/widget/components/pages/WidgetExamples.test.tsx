// 예시 질문과 문의 링크가 있는 사이트의 위젯(widget-login-state 티켓 10). 위젯 설정의 예시 질문은 첫 화면에 단추로 서고
// 누르면 그 글이 바로 질문으로 나간다. 문의 링크는 입력창 아래 줄의 오른쪽 끝에 서고 새 탭으로 열린다. iframe 방식의 질의로
// 본다. 값 파일은 사례마다 받은 상태로 시작하고(testing/setup.ts) 위젯 설정만 응답을 흉내 낸다. 가짜는 HTTP(MSW)와 부모
// 창(testing/site)뿐이다.

import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, test, vi } from "vitest";
import { network } from "../../testing/network";
import { onTokenRequest, post, timedToken } from "../../testing/site";
import { FINISHED, findOutput, onStart, openWidget, requestBox } from "../../testing/widget";

const SETTINGS_URL = new URL("/widget-settings/shop", window.location.origin).href;

const QUESTIONS = ["1,284 더하기 3,716은 얼마예요?", "배송은 언제 와요?", "환불은 어떻게 하나요?"];
const CONTACT = "https://example.com/contact";

/** 위젯 관리 서버가 주는 답. 항목은 사례가 덮어 쓴다. */
function serveSettings(overrides: Record<string, unknown> = {}): void {
  network.use(
    http.get(SETTINGS_URL, () =>
      HttpResponse.json({
        schema_version: 1,
        agent: "order-helper",
        heading: "주문 도우미",
        example_questions: QUESTIONS,
        contact_url: CONTACT,
        ...overrides,
      }),
    ),
  );
}

/** 사이트의 흉내. 어느 물음에도 토큰으로 답한다. */
function serveToken(): void {
  onTokenRequest(({ id }) => {
    post({ type: "agent-os/token", id, token: timedToken() });
  });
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

async function opened(): Promise<void> {
  await waitFor(() => {
    expect(isDisabled(requestBox())).toBe(false);
  });
}

function examples(): HTMLElement | null {
  return screen.queryByRole("group", { name: "예시 질문" });
}

describe("예시 질문", () => {
  test("위젯 설정의 예시 질문이 첫 화면에 단추로 서고 묶음의 이름은 예시 질문이다", async () => {
    serveSettings();
    serveToken();

    openWidget("site=shop");
    await opened();

    const group = screen.getByRole("group", { name: "예시 질문" });
    const buttons = within(group).getAllByRole("button");
    expect(buttons.map((button) => button.textContent)).toEqual(QUESTIONS);
  });

  test("누르면 그 글이 입력창을 거치지 않고 질문으로 나가고, 입력창에 적던 글은 그대로 남고 포커스는 입력창으로 간다", async () => {
    serveSettings();
    serveToken();
    const started = onStart(() => FINISHED());

    const user = openWidget("site=shop");
    await opened();
    await user.type(requestBox(), "적던 글");

    await user.click(screen.getByRole("button", { name: QUESTIONS[1] }));

    await findOutput("도착 예정입니다.");
    expect(started.map((request) => request.body)).toEqual([
      { agent: "order-helper", request: QUESTIONS[1] },
    ]);
    expect(requestBox()).toHaveProperty("value", "적던 글");
    await waitFor(() => {
      expect(document.activeElement).toBe(requestBox());
    });
  });

  test("키보드로 단추에 닿아 Enter 로 눌러도 질문으로 나간다", async () => {
    serveSettings();
    serveToken();
    const started = onStart(() => FINISHED());

    const user = openWidget("site=shop");
    await opened();
    const first = screen.getByRole("button", { name: QUESTIONS[0] });
    first.focus();

    await user.keyboard("{Enter}");

    await findOutput("도착 예정입니다.");
    expect(started.map((request) => request.body)).toEqual([
      { agent: "order-helper", request: QUESTIONS[0] },
    ]);
  });

  test("첫 질문을 보내면 사라지고 '새 대화'를 누르면 다시 나온다", async () => {
    serveSettings();
    serveToken();
    onStart(() => FINISHED());

    const user = openWidget("site=shop");
    await opened();
    await user.click(screen.getByRole("button", { name: QUESTIONS[0] }));
    await findOutput("도착 예정입니다.");

    expect(examples()).toBeNull();

    await waitFor(() => {
      expect(isDisabled(screen.getByRole("button", { name: "새 대화" }))).toBe(false);
    });
    await user.click(screen.getByRole("button", { name: "새 대화" }));

    expect(screen.getByRole("group", { name: "예시 질문" })).toBeTruthy();
  });

  test("입력창으로 질문을 보내도 사라진다", async () => {
    serveSettings();
    serveToken();
    onStart(() => FINISHED());

    const user = openWidget("site=shop");
    await opened();
    await user.type(requestBox(), "직접 쓴 질문");
    await user.keyboard("{Enter}");
    await findOutput("도착 예정입니다.");

    expect(examples()).toBeNull();
  });

  test("위젯 설정을 받아 오지 못한 화면에서는 서지 않는다", async () => {
    network.use(http.get(SETTINGS_URL, () => new HttpResponse(null, { status: 500 })));
    serveToken();

    openWidget("site=shop");

    await screen.findByText("위젯 설정을 받아 오지 못했습니다.");
    expect(examples()).toBeNull();
  });

  test("고지 확인 덮개가 선 화면에서는 서지 않는다", async () => {
    serveSettings({ notice_full: "첫 문단입니다." });
    onTokenRequest(({ id }) => {
      post({ type: "agent-os/token", id, status: "notice-required" });
    });

    openWidget("site=shop");

    await screen.findByRole("dialog", { name: "질문하기 전에 읽어 주세요" });
    expect(examples()).toBeNull();
  });

  test("예시 질문이 없는 사이트는 묶음이 없다", async () => {
    serveSettings({ example_questions: [] });
    serveToken();

    openWidget("site=shop");
    await opened();

    expect(examples()).toBeNull();
  });

  test("site 가 없으면 위젯 설정이 없어 서지 않는다", async () => {
    serveToken();

    openWidget();
    await opened();

    expect(examples()).toBeNull();
  });

  test("거른 질문은 그리지 않고 항목의 이름을 든 console.error 를 남기며 질문의 글은 싣지 않는다", async () => {
    const tooLong = "길".repeat(101);
    serveSettings({ example_questions: ["정상 질문", "", tooLong] });
    serveToken();
    const errors = captureErrors();

    openWidget("site=shop");
    await opened();

    const group = screen.getByRole("group", { name: "예시 질문" });
    expect(
      within(group)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["정상 질문"]);
    const problems = errors.filter((error) => error.includes("example_questions"));
    expect(problems).toHaveLength(2);
    expect(errors.some((error) => error.includes(tooLong))).toBe(false);
  });

  // 모양마다 묶음이 입는 클래스가 다르다(molecules/ExampleQuestions). jsdom 은 스타일을 풀지 않으므로 그 클래스로 가른다.
  test.each([
    ["list", "flex-col"],
    ["pills", "justify-center"],
    ["band", "border-t"],
  ])("위젯 설정의 예시 질문의 모양 %s 이 답으로 닿아 그 모양으로 선다", async (style, marker) => {
    serveSettings({ example_questions_style: style });
    serveToken();

    openWidget("site=shop");
    await opened();

    const group = screen.getByRole("group", { name: "예시 질문" });
    expect(group.className).toContain(marker);
    for (const other of ["flex-col", "justify-center", "border-t"].filter((m) => m !== marker)) {
      expect(group.className).not.toContain(other);
    }
  });

  test("예시 질문의 모양이 없거나 비어 있으면 세로 목록으로 서고 문제를 남기지 않는다", async () => {
    serveSettings({ example_questions_style: null });
    serveToken();
    const errors = captureErrors();

    openWidget("site=shop");
    await opened();

    expect(screen.getByRole("group", { name: "예시 질문" }).className).toContain("flex-col");
    expect(errors.some((error) => error.includes("example_questions_style"))).toBe(false);
  });

  test("예시 질문의 모양 칸이 아예 없는 답을 받아도 세로 목록으로 서고 문제를 남기지 않는다", async () => {
    // 기본 답(serveSettings)에는 이 칸이 없다. 판을 올리지 않고 칸을 더했으므로 옛 답도 같은 길로 읽혀야 한다.
    serveSettings();
    serveToken();
    const errors = captureErrors();

    openWidget("site=shop");
    await opened();

    expect(screen.getByRole("group", { name: "예시 질문" }).className).toContain("flex-col");
    expect(errors.some((error) => error.includes("example_questions_style"))).toBe(false);
  });

  test("예시 질문의 모양이 모르는 값이면 세로 목록으로 서고 항목의 이름을 든 console.error 를 남긴다", async () => {
    serveSettings({ example_questions_style: "carousel" });
    serveToken();
    const errors = captureErrors();

    openWidget("site=shop");
    await opened();

    expect(screen.getByRole("group", { name: "예시 질문" }).className).toContain("flex-col");
    expect(errors.some((error) => error.includes("example_questions_style"))).toBe(true);
  });

  test("넷을 넘는 목록은 앞의 넷만 그린다", async () => {
    serveSettings({ example_questions: ["하나", "둘", "셋", "넷", "다섯"] });
    serveToken();
    captureErrors();

    openWidget("site=shop");
    await opened();

    const group = screen.getByRole("group", { name: "예시 질문" });
    expect(
      within(group)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["하나", "둘", "셋", "넷"]);
  });
});

describe("문의 링크", () => {
  test("검사를 지난 주소면 입력창 아래 줄에 문의하기 링크가 서고 새 탭으로 열리며 연 창과의 연결을 끊는다", async () => {
    serveSettings();
    serveToken();

    openWidget("site=shop");
    await opened();

    const link = screen.getByRole("link", { name: /^문의하기\s?\(새 탭에서 열림\)$/ });
    expect(link.getAttribute("href")).toBe(CONTACT);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener");
    expect(link.textContent).toMatch(/^문의하기\s?\(새 탭에서 열림\)$/);
    expect(requestBox().compareDocumentPosition(link)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  test("고지 줄이 있으면 그 줄에 함께 서되 고지 묶음 밖에 선다", async () => {
    serveSettings({ notice_summary: "질문과 출력은 기록됩니다.", notice_full: "전문입니다." });
    serveToken();

    openWidget("site=shop");
    await opened();

    const notice = screen.getByRole("group", { name: "고지" });
    const link = screen.getByRole("link", { name: /문의하기/ });
    expect(within(notice).queryByRole("link")).toBeNull();
    expect(notice.parentElement?.contains(link)).toBe(true);
  });

  test("고지가 없어도 링크 하나만 선 줄이 된다", async () => {
    serveSettings({ notice_summary: null, notice_full: null });
    serveToken();

    openWidget("site=shop");
    await opened();

    expect(screen.queryByRole("group", { name: "고지" })).toBeNull();
    expect(screen.getByRole("link", { name: /문의하기/ })).toBeTruthy();
  });

  test("문의 링크가 없으면 서지 않는다", async () => {
    serveSettings({ contact_url: null });
    serveToken();

    openWidget("site=shop");
    await opened();

    expect(screen.queryByRole("link", { name: /문의하기/ })).toBeNull();
  });

  test("mailto: 주소는 받지 않아 링크가 없고 항목의 이름을 든 console.error 를 남긴다", async () => {
    serveSettings({ contact_url: "mailto:help@example.com" });
    serveToken();
    const errors = captureErrors();

    openWidget("site=shop");
    await opened();

    expect(screen.queryByRole("link", { name: /문의하기/ })).toBeNull();
    expect(errors.some((error) => error.includes("contact_url"))).toBe(true);
  });

  test("검사를 지나지 못한 주소(http 로 시작하는 외부 주소)는 링크가 없다", async () => {
    serveSettings({ contact_url: "http://example.com/contact" });
    serveToken();
    const errors = captureErrors();

    openWidget("site=shop");
    await opened();

    expect(screen.queryByRole("link", { name: /문의하기/ })).toBeNull();
    expect(errors.some((error) => error.includes("contact_url"))).toBe(true);
  });
});
