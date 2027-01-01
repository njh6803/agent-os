// 위젯 e2e 의 iframe 사례(web-widget 티켓 06·09). 준비(stack.ts)가 띄운 실제 serve·위젯 Next·같은 출처의 중계 앞에서,
// 다른 출처의 사이트 페이지(site.ts)가 iframe 위젯을 품는다. 페이지 안 방식의 사례는 element.e2e.ts 이다. 새로 고친 뒤
// 다시 붙는 사례(09)는 사이트 페이지의 토큰 주체를 고정한다(site.ts).
//
// postMessage 거르기의 "허용 밖 출처" 몫은 여기서 따로 가르지 못한다. 부모가 허용 밖 출처면 `frame-ancestors` 가 먼저
// iframe 을 막아, 부모이면서 허용 밖인 보낸 쪽을 만들 수 없기 때문이다. 그 갈래는 페이지 시험(jsdom)이 본다. 여기의
// 끼어드는 프레임 둘은 부모가 아닌 쪽(같은 허용 출처의 형제와 허용 밖 출처)이다.

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { HTML_OUTPUT, MARKDOWN_IMAGE_PATH, principalOf, startedRuns } from "@agent-os/e2e-stack";
import { expect, type FrameLocator, type Page, type Request, test } from "@playwright/test";
import { RESTART_REQUEST_CHARS, SITE_REQUEST_CHARS, stack, traces, WRITER_PIECES } from "./env";
import { loopback, recordRequests, registerSite, restartWidget, send } from "./helpers";

// 준비가 사이트 파일에 적은 글자 수 상한(`e2e/env.ts`). 서버의 기본값(20,000)과 다르다.
const REQUEST_CHARS = SITE_REQUEST_CHARS;

function widget(page: Page): FrameLocator {
  return page.frameLocator('iframe[title="위젯"]');
}

/** 도구 에이전트가 둘째 도구 앞에서 기다리는 문을 연다. */
function openGate(name: string): void {
  writeFileSync(join(stack().gates, name), "");
}

async function siteToken(page: Page): Promise<string> {
  const response = await page.request.get(`${loopback(stack().siteOrigin)}/token`);
  expect(response.status()).toBe(200);
  return response.text();
}

test("허용 출처의 페이지에서 iframe 위젯이 첫 도구 줄을 결말 전에 보이고 요청 하나를 결말까지 보낸다", async ({
  page,
}) => {
  const { siteOrigin, widgetOrigin } = stack();
  const requests = recordRequests(page);
  await page.goto(`${siteOrigin}/?agent=tools`);
  const frame = widget(page);

  await send(frame, "tool-row");

  // 에이전트는 첫 도구를 부른 뒤 문 앞에서 기다린다. 그동안 첫 도구 줄이 서 있고 결말은 아직 없다.
  const tools = frame.getByRole("list", { name: "부른 도구" });
  await expect(tools.getByText("add", { exact: true })).toHaveCount(1);
  await expect(frame.getByText("5/9", { exact: true })).toHaveCount(0);

  openGate("tool-row");
  // 숨긴 읽기 영역(status)도 같은 글을 싣는다. 대화 영역 안으로 좁힌다.
  await expect(
    frame.getByRole("region", { name: "대화" }).getByText("5/9", { exact: true }),
  ).toBeVisible();
  await expect(frame.getByRole("button", { name: "도구 2개를 불렀습니다" })).toBeVisible();

  const endUser = requests.filter((request) =>
    request.url().startsWith(`${widgetOrigin}/end-user/`),
  );
  expect(
    endUser.map((request) => `${request.method()} ${new URL(request.url()).pathname}`),
  ).toEqual(["POST /end-user/runs"]);
  // 위젯 페이지와 같은 출처라 CORS 사전 요청이 없다.
  expect(requests.filter((request) => request.method() === "OPTIONS")).toEqual([]);
});

test("iframe 페이지의 위젯은 디자인 토큰의 값으로 칠해진다", async ({ page }) => {
  await page.goto(`${stack().siteOrigin}/?agent=tools`);
  const frame = widget(page);
  // 빈 입력창이면 보내기가 쓸 수 없음의 색이다. 글을 넣어 주 버튼의 색으로 둔다.
  await frame.getByRole("textbox", { name: "질문" }).fill("css");
  const send = frame.getByRole("button", { name: "보내기" });
  await expect(send).toBeEnabled();

  const painted = await send.evaluate((button) => {
    // 같은 부모 안의 탐침으로 토큰을 풀어 버튼의 계산값과 맞댄다. CSS 가 실리지 않았으면 토큰이 풀리지 않는다.
    const probe = document.createElement("span");
    probe.style.backgroundColor = "var(--primary)";
    button.parentElement?.append(probe);
    const token = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return { token, button: getComputedStyle(button).backgroundColor };
  });
  expect(painted.token).not.toBe("rgba(0, 0, 0, 0)");
  expect(painted.button).toBe(painted.token);
});

test("부모가 아닌 프레임이 보낸 토큰 메시지는 버려지고 부모의 토큰으로 실행이 끝난다", async ({
  page,
}) => {
  openGate("intruders");
  await page.goto(`${stack().siteOrigin}/?agent=tools&intruders=1`);
  const frame = widget(page);

  await send(frame, "intruders");

  // 끼어드는 프레임 둘이 그 회차에 실제로 가짜 토큰을 보냈다.
  await expect(page.locator("body")).toHaveAttribute("data-intruded", "2");
  await expect(
    frame.getByRole("region", { name: "대화" }).getByText("5/9", { exact: true }),
  ).toBeVisible();
  await expect(frame.getByText("로그인 정보를 받지 못했습니다.")).toHaveCount(0);
});

test("허용 출처의 페이지는 위젯을 품고 허용 밖 출처의 페이지는 품지 못한다", async ({ page }) => {
  const { siteOrigin, otherOrigin, widgetOrigin } = stack();
  await page.goto(`${siteOrigin}/?agent=tools`);
  await expect(widget(page).getByRole("heading", { name: "tools" })).toBeVisible();

  const answered = page.waitForResponse((response) =>
    response.url().startsWith(`${widgetOrigin}/widget`),
  );
  // goto 는 iframe 까지 load 를 기다린다. 막힌 iframe 은 chromium 의 오류 페이지로 끝난다.
  await page.goto(`${otherOrigin}/?agent=tools`);
  const response = await answered;
  expect(page.frames().map((frame) => frame.url())).toEqual([
    `${otherOrigin}/?agent=tools`,
    "chrome-error://chromewebdata/",
  ]);
  // 위젯 페이지는 답했다. 막은 것은 브라우저가 그 응답의 frame-ancestors 를 읽은 것이다.
  expect(response.status()).toBe(200);
  expect(response.headers()["content-security-policy"]).toBe(`frame-ancestors ${siteOrigin}`);
});

test("출력의 HTML 조각은 글로 보이고 실행되지 않는다", async ({ page }) => {
  await page.goto(`${stack().siteOrigin}/?agent=html`);
  const frame = widget(page);

  await send(frame, "html");

  // 화면 읽기 알림(status)도 같은 글을 싣는다. 대화 영역 안으로 좁힌다.
  const conversation = frame.getByRole("region", { name: "대화" });
  await expect(conversation.getByText(`출력: ${HTML_OUTPUT}`, { exact: true })).toBeVisible();
  const pwned = await frame.locator("body").evaluate(() => "__widgetE2ePwned" in window);
  expect(pwned).toBe(false);
});

test("출력의 이미지는 그려지지 않고 그 주소로 요청이 나가지 않는다", async ({ page }) => {
  const { siteOrigin } = stack();
  const imageUrl = `${siteOrigin}${MARKDOWN_IMAGE_PATH}`;
  const requests = recordRequests(page);
  const toImage = (): number =>
    requests.filter((request) => new URL(request.url()).pathname === MARKDOWN_IMAGE_PATH).length;
  await page.goto(`${siteOrigin}/?agent=markdown`);
  const frame = widget(page);

  // 양성 대조. 같은 페이지가 그 경로를 이미지로 직접 불러 요청이 세어지는지 먼저 본다(세는 길이 죽어 있으면 0이 늘 참이다).
  await page.evaluate((url) => {
    const probe = new Image();
    probe.src = url;
  }, imageUrl);
  await expect.poll(toImage).toBe(1);

  await send(frame, "markdown");

  const conversation = frame.getByRole("region", { name: "대화" });
  // 이미지 자리는 "이미지: 대체 글" 이고, 읽기 영역(status)에도 같은 글이 있어 대화 영역 안으로 좁힌다.
  await expect(conversation.getByText("이미지: 배송 지도")).toBeVisible();
  await expect(conversation.locator("img")).toHaveCount(0);
  expect(toImage()).toBe(1);
});

test("출력의 링크를 누르면 새 탭이 열리고 위젯이 든 페이지는 그대로다", async ({ page }) => {
  const { siteOrigin } = stack();
  // 새 탭이 실제 외부 사이트로 가지 않게 그 주소를 막아 가짜 응답을 낸다.
  await page.context().route("https://example.com/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: "<title>조회</title>",
    }),
  );
  const pageUrl = `${siteOrigin}/?agent=markdown`;
  await page.goto(pageUrl);
  const frame = widget(page);
  await send(frame, "markdown");
  const link = frame
    .getByRole("region", { name: "대화" })
    .getByRole("link", { name: /조회 페이지/ });
  await expect(link).toHaveAttribute("href", "https://example.com/track");
  await expect(link).toHaveAttribute("target", "_blank");

  const opened = page.waitForEvent("popup");
  await link.click();

  const popup = await opened;
  await popup.waitForLoadState();
  expect(popup.url()).toBe("https://example.com/track");
  expect(page.url()).toBe(pageUrl);
  // 위젯의 대화도 그대로다.
  await expect(
    frame.getByRole("region", { name: "대화" }).getByRole("heading", { name: "배송 안내" }),
  ).toBeVisible();
});

/** 위젯이 보낸 구독 요청. */
function subscriptions(requests: readonly Request[]): Request[] {
  const { widgetOrigin } = stack();
  return requests.filter(
    (request) =>
      request.method() === "GET" &&
      request.url().startsWith(`${widgetOrigin}/end-user/runs/`) &&
      request.url().endsWith("/subscription"),
  );
}

test("새로 고친 뒤 도는 실행에 처음부터 다시 붙어 받은 도구 줄을 다시 짓고 결말을 받는다", async ({
  page,
}) => {
  const requests = recordRequests(page);
  await page.goto(`${stack().siteOrigin}/?agent=tools&sub=reload-running`);
  const frame = widget(page);
  await send(frame, "reload-running");
  const tools = frame.getByRole("list", { name: "부른 도구" });
  await expect(tools.getByText("add", { exact: true })).toHaveCount(1);

  await page.reload();

  // 저장한 요청과, 처음부터 받은 항목으로 다시 지은 첫 도구 줄이 선다. 에이전트는 아직 문 앞에서 기다린다.
  const conversation = frame.getByRole("region", { name: "대화" });
  await expect(conversation.getByText("reload-running")).toBeVisible();
  await expect(tools.getByText("add", { exact: true })).toHaveCount(1);
  await expect(frame.getByText("5/9", { exact: true })).toHaveCount(0);
  const [subscription, ...more] = subscriptions(requests);
  expect(more).toEqual([]);
  expect(subscription?.headers()["last-event-id"]).toBeUndefined();

  openGate("reload-running");
  await expect(conversation.getByText("출력: 5/9", { exact: true })).toBeVisible();
  await expect(frame.getByRole("button", { name: "도구 2개를 불렀습니다" })).toBeVisible();
});

test("새로 고친 뒤 멈춘 실행에 다시 붙으면 승인 카드가 다시 서고, 그 카드로 승인해 결말을 받는다", async ({
  page,
}) => {
  const requests = recordRequests(page);
  await page.goto(`${stack().siteOrigin}/?agent=approval&sub=reload-paused`);
  const frame = widget(page);
  await send(frame, "reload-paused");
  const card = frame.getByRole("group", { name: "승인 묻기" });
  await expect(card).toBeVisible();

  await page.reload();

  await expect(card).toBeVisible();
  const [subscription, ...more] = subscriptions(requests);
  expect(more).toEqual([]);
  expect(subscription?.headers()["last-event-id"]).toBeUndefined();

  await card.getByRole("button", { name: "승인" }).click();
  const conversation = frame.getByRole("region", { name: "대화" });
  await expect(conversation.getByText("출력: total:5", { exact: true })).toBeVisible();
});

test("위젯에서 보낸 요청의 실행 주체는 사이트 토큰의 발급자와 sub 로 트레이스에 남는다", async ({
  page,
}) => {
  const request = "trace-subject";
  await page.goto(`${stack().siteOrigin}/?agent=echo&sub=trace-subject-user`);
  const frame = widget(page);
  await send(frame, request);
  const conversation = frame.getByRole("region", { name: "대화" });
  await expect(conversation.getByText(`출력: chars:${String(request.length)}`)).toBeVisible();

  // 같은 serve 를 다른 사례도 쓰므로 이 사례의 요청 글로 가린다.
  const runs = startedRuns(traces()).filter((run) => run.request === request);
  expect(runs.map((run) => [run.agent, run.principal])).toEqual([
    ["echo", principalOf("trace-subject-user")],
  ]);
});

test("입력창의 글자 수 상한은 값 파일이 담은 사이트 파일의 상한과 같다", async ({ page }) => {
  const { siteOrigin, widgetOrigin } = stack();
  // 값 파일은 위젯이 시작할 때 사이트 파일에서 쓴다. 기본값(20,000)이 아니라 사이트 파일에 적은 상한이 그대로 나간다.
  const values = await page.request.get(`${loopback(widgetOrigin)}/widget/runtime.json`);
  expect(values.status()).toBe(200);
  expect(await values.json()).toMatchObject({ requestChars: REQUEST_CHARS });

  await page.goto(`${siteOrigin}/?agent=echo`);
  const frame = widget(page);
  const field = frame.getByRole("textbox", { name: "질문" });
  const sendButton = frame.getByRole("button", { name: "보내기" });
  const over = `${REQUEST_CHARS.toLocaleString("en-US")}자를 넘었습니다`;

  await field.fill("a".repeat(REQUEST_CHARS + 1));
  await expect(frame.getByText(over)).toBeVisible();
  await expect(sendButton).toBeDisabled();

  await field.fill("a".repeat(REQUEST_CHARS));
  await expect(frame.getByText(over)).toHaveCount(0);
  await expect(sendButton).toBeEnabled();

  // 서버에 직접 보낸 상한의 글자는 받고 하나 넘으면 422 다.
  const post = async (chars: number) =>
    page.request.post(`${loopback(widgetOrigin)}/end-user/runs`, {
      headers: { Authorization: `Bearer ${await siteToken(page)}` },
      data: { agent: "echo", request: "a".repeat(chars) },
    });
  const accepted = await post(REQUEST_CHARS);
  expect(accepted.status()).toBe(200);
  expect(await accepted.text()).toContain(`chars:${String(REQUEST_CHARS)}`);
  const refused = await post(REQUEST_CHARS + 1);
  expect(refused.status()).toBe(422);
});

test("위젯을 다른 사이트 파일로 다시 띄우면 응답 머리와 값 파일과 입력창 상한이 새 값을 따른다", async ({
  page,
}) => {
  // 빌드는 미끼 사이트 파일로 했고 준비는 진짜 파일로 띄웠다. 그래서 위 사례들이 본 값은 뜰 때 받은 것이다. 여기서는 같은
  // 빌드 산출물을 두고 사이트 파일만 바꿔 다시 띄워, 값이 사이트 파일에서 오고 다시 빌드하지 않아도 바뀌는 것을 본다.
  test.setTimeout(240_000);
  const { siteOrigin, otherOrigin, widgetOrigin } = stack();
  try {
    await restartWidget(page.request, { origin: otherOrigin, requestChars: RESTART_REQUEST_CHARS });

    const values = await page.request.get(`${loopback(widgetOrigin)}/widget/runtime.json`);
    expect(values.status()).toBe(200);
    expect(await values.json()).toEqual({
      allowedOrigins: [otherOrigin],
      requestChars: RESTART_REQUEST_CHARS,
    });
    const shell = await page.request.get(`${loopback(widgetOrigin)}/widget`);
    expect(shell.headers()["content-security-policy"]).toBe(`frame-ancestors ${otherOrigin}`);

    // 허용 출처가 바뀌었으니 이제 other 가 위젯을 품고 site 는 막힌다.
    await page.goto(`${otherOrigin}/?agent=echo`);
    const frame = widget(page);
    const field = frame.getByRole("textbox", { name: "질문" });
    await expect(field).toBeVisible();
    const over = `${RESTART_REQUEST_CHARS.toLocaleString("en-US")}자를 넘었습니다`;
    await field.fill("a".repeat(RESTART_REQUEST_CHARS + 1));
    await expect(frame.getByText(over)).toBeVisible();
    await expect(frame.getByRole("button", { name: "보내기" })).toBeDisabled();
    await field.fill("a".repeat(RESTART_REQUEST_CHARS));
    await expect(frame.getByText(over)).toHaveCount(0);
    await expect(frame.getByRole("button", { name: "보내기" })).toBeEnabled();

    await page.goto(`${siteOrigin}/?agent=echo`);
    expect(page.frames().map((candidate) => candidate.url())).toEqual([
      `${siteOrigin}/?agent=echo`,
      "chrome-error://chromewebdata/",
    ]);
  } finally {
    // 뒤의 사례가 준비가 처음 띄운 위젯을 만나도록 되돌린다.
    await restartWidget(page.request);
  }
});

test("site 만 준 iframe 위젯이 위젯 관리 서버의 위젯 설정으로 서고 그 에이전트로 요청 하나를 결말까지 보낸다", async ({
  page,
}) => {
  const { siteOrigin, widgetOrigin } = stack();
  const site = registerSite("e2e-iframe", {
    agent: "echo",
    heading: "주문 도우미(iframe)",
    intro: "주문과 배송을 물어볼 수 있습니다.",
    theme: "jacho",
    mode: "dark",
    placeholder: "주문번호를 적어 주세요",
  });
  const requests = recordRequests(page);
  await page.goto(`${siteOrigin}/?site=${site}`);
  const frame = widget(page);

  await expect(frame.getByRole("heading", { name: "주문 도우미(iframe)" })).toBeVisible();
  await expect(frame.getByText("주문과 배송을 물어볼 수 있습니다.")).toBeVisible();
  const field = frame.getByRole("textbox", { name: "질문" });
  await expect(field).toBeEnabled();
  await expect(field).toHaveAttribute("placeholder", "주문번호를 적어 주세요");
  await expect(frame.locator("html")).toHaveAttribute("data-theme", "jacho");
  await expect(frame.locator("html")).toHaveAttribute("data-mode", "dark");

  await send(frame, "iframe");

  await expect(
    frame.getByRole("region", { name: "대화" }).getByText("출력: chars:6", { exact: true }),
  ).toBeVisible();
  // 위젯 설정은 같은 출처의 중계를 지나 한 번 받았고, 토큰과 쿠키를 싣지 않았다.
  const settings = requests.filter(
    (request) => new URL(request.url()).pathname === `/widget-settings/${site}`,
  );
  expect(settings.map((request) => request.url())).toEqual([
    `${widgetOrigin}/widget-settings/${site}`,
  ]);
  const headers = await settings[0]?.allHeaders();
  expect(headers).toBeDefined();
  expect(Object.keys(headers ?? {})).not.toContain("authorization");
  expect(Object.keys(headers ?? {})).not.toContain("cookie");
});

test("iframe 위젯에서 설정 메뉴의 스위치로 고른 밝기가 새로 고친 뒤에도 남는다", async ({
  page,
}) => {
  await page.goto(`${stack().siteOrigin}/?agent=tools`);
  const frame = widget(page);
  const root = frame.locator("html");
  // 고른 적이 없고 모드를 주지 않았으므로 기기의 설정(브라우저 기본은 밝음)을 따라 속성이 없다.
  await expect(frame.getByRole("heading", { name: "tools" })).toBeVisible();
  await expect(root).not.toHaveAttribute("data-mode", /.*/u);

  await frame.getByRole("button", { name: "설정" }).click();
  await frame.getByRole("switch", { name: "다크 모드" }).click();
  await expect(root).toHaveAttribute("data-mode", "dark");

  await page.reload();

  await expect(widget(page).locator("html")).toHaveAttribute("data-mode", "dark");
  await widget(page).getByRole("button", { name: "설정" }).click();
  await expect(widget(page).getByRole("switch", { name: "다크 모드" })).toBeChecked();
});

const NOTICE_SETTINGS = {
  agent: "echo",
  notice_summary: "상담 내용은 품질 개선에 쓰입니다.",
  notice_full: "첫째 문단입니다.\n\n둘째 문단입니다.",
};

test("iframe 위젯이 고지 확인 덮개를 세우고, 확인하면 까닭을 실어 묻고 닫힌 뒤 질문이 결말까지 간다", async ({
  page,
}) => {
  const { siteOrigin } = stack();
  const site = registerSite("e2e-notice", NOTICE_SETTINGS);
  await page.goto(`${siteOrigin}/?site=${site}&notice=1`);
  const frame = widget(page);

  const gate = frame.getByRole("dialog", { name: "질문하기 전에 읽어 주세요" });
  await expect(gate).toBeVisible();
  await expect(gate.getByText("첫째 문단입니다.")).toBeVisible();
  await expect(gate.getByText("둘째 문단입니다.")).toBeVisible();
  await expect(frame.getByRole("textbox", { name: "질문" })).toBeDisabled();
  // 뜰 때의 물음에는 까닭이 없었고(물음의 수는 위젯의 내부 사정이라 세지 않는다), 사이트는 확인을 요구했다.
  await expect(page.locator("body")).toHaveAttribute("data-reasons", /^-(,-)*$/u);

  await gate.getByRole("button", { name: "확인하고 질문하기" }).click();

  await expect(gate).toHaveCount(0);
  await expect(page.locator("body")).toHaveAttribute(
    "data-reasons",
    /^-(,-)*,notice-acknowledged$/u,
  );
  const field = frame.getByRole("textbox", { name: "질문" });
  await expect(field).toBeEnabled();
  await expect(field).toBeFocused();

  await send(frame, "고지");

  await expect(
    frame.getByRole("region", { name: "대화" }).getByText("출력: chars:2", { exact: true }),
  ).toBeVisible();
});

test("iframe 위젯의 고지 줄은 짧은 줄과 고지 전문 단추로 서고, 단추로 펼치고 접힌다", async ({
  page,
}) => {
  const { siteOrigin } = stack();
  const site = registerSite("e2e-notice-line", NOTICE_SETTINGS);
  await page.goto(`${siteOrigin}/?site=${site}`);
  const frame = widget(page);

  const line = frame.getByRole("group", { name: "고지" });
  await expect(line.getByText("상담 내용은 품질 개선에 쓰입니다.")).toBeVisible();
  const toggle = line.getByRole("button", { name: "고지 전문" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(line.getByText("둘째 문단입니다.")).toHaveCount(0);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(line.getByText("둘째 문단입니다.")).toBeVisible();

  await toggle.click();
  await expect(line.getByText("둘째 문단입니다.")).toHaveCount(0);
});

test("고지 전문을 덮개나 카드로 보이게 등록한 위젯은 단추를 누르면 그 모양으로 선다", async ({
  page,
}) => {
  const { siteOrigin } = stack();
  const overlaySite = registerSite("e2e-notice-overlay", {
    ...NOTICE_SETTINGS,
    notice_full_style: "overlay",
  });
  await page.goto(`${siteOrigin}/?site=${overlaySite}`);
  let frame = widget(page);
  await frame.getByRole("button", { name: "고지 전문" }).click();
  const dialog = frame.getByRole("dialog", { name: "고지 전문" });
  await expect(dialog.getByText("둘째 문단입니다.")).toBeVisible();
  await dialog.getByRole("button", { name: "닫기" }).click();
  await expect(dialog).toHaveCount(0);

  const cardSite = registerSite("e2e-notice-card", {
    ...NOTICE_SETTINGS,
    notice_full_style: "card",
  });
  await page.goto(`${siteOrigin}/?site=${cardSite}`);
  frame = widget(page);
  await frame.getByRole("button", { name: "고지 전문" }).click();
  const card = frame.getByRole("group", { name: "고지 전문" });
  await expect(card.getByText("둘째 문단입니다.")).toBeVisible();
  await expect(frame.getByRole("dialog")).toHaveCount(0);
});

const EXAMPLE_QUESTIONS = ["배송은 언제 와요?", "환불은 어떻게 하나요?", "주문을 취소하고 싶어요."];

test("위젯 설정의 예시 질문은 첫 화면에 서고, 누르면 입력창의 글을 두고 질문이 결말까지 가며, 새 대화에 다시 나온다", async ({
  page,
}) => {
  const { siteOrigin } = stack();
  const site = registerSite("e2e-examples", {
    agent: "echo",
    example_questions: EXAMPLE_QUESTIONS,
  });
  await page.goto(`${siteOrigin}/?site=${site}`);
  const frame = widget(page);

  const examples = frame.getByRole("group", { name: "예시 질문" });
  await expect(examples.getByRole("button")).toHaveText(EXAMPLE_QUESTIONS);
  const field = frame.getByRole("textbox", { name: "질문" });
  await field.fill("쓰던 글");

  await examples.getByRole("button", { name: EXAMPLE_QUESTIONS[0] }).click();

  await expect(
    frame
      .getByRole("region", { name: "대화" })
      .getByText(`출력: chars:${String(EXAMPLE_QUESTIONS[0]?.length)}`, { exact: true }),
  ).toBeVisible();
  await expect(examples).toHaveCount(0);
  await expect(field).toHaveValue("쓰던 글");
  await expect(field).toBeFocused();

  await frame.getByRole("button", { name: "새 대화" }).click();
  await expect(examples.getByRole("button")).toHaveText(EXAMPLE_QUESTIONS);
});

// 위젯 관리 서버의 표에 든 예시 질문의 모양이 답으로 닿아 그 모양으로 선다. 모양마다 묶음의 자리와 줄 나눔이 다르다
// (감기는 알약은 가운데부터, 입력창 위 띠는 입력창 바로 위 왼쪽부터). 부품이 그리는 모양 자체는 사진 비교가 본다.
test("예시 질문의 모양이 답으로 닿는다. 알약은 가운데 정렬로, 띠는 입력창 위에, 모르는 값과 값이 없는 것은 세로 목록으로 선다", async ({
  page,
}) => {
  const { siteOrigin } = stack();
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });

  async function groupOf(style: string | null, name: string) {
    const site = registerSite(name, {
      agent: "echo",
      example_questions: EXAMPLE_QUESTIONS,
      example_questions_style: style,
    });
    await page.goto(`${siteOrigin}/?site=${site}`);
    const group = widget(page).getByRole("group", { name: "예시 질문" });
    await expect(group.getByRole("button")).toHaveText(EXAMPLE_QUESTIONS);
    return group;
  }

  const list = await groupOf("list", "e2e-style-list");
  await expect(list).toHaveCSS("flex-direction", "column");

  const pills = await groupOf("pills", "e2e-style-pills");
  await expect(pills).toHaveCSS("flex-direction", "row");
  await expect(pills).toHaveCSS("justify-content", "center");

  const band = await groupOf("band", "e2e-style-band");
  await expect(band).toHaveCSS("flex-direction", "row");
  await expect(band).toHaveCSS("border-top-width", "1px");
  const box = await band.boundingBox();
  const input = await widget(page).getByRole("textbox", { name: "질문" }).boundingBox();
  expect(box).not.toBeNull();
  expect(input).not.toBeNull();
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(input?.y ?? 0);

  const unset = await groupOf(null, "e2e-style-unset");
  await expect(unset).toHaveCSS("flex-direction", "column");
  expect(errors.some((text) => text.includes("example_questions_style"))).toBe(false);

  // 서버의 표는 목록 밖의 값을 막으므로(CHECK) 모르는 값은 서버를 거치지 않는 단위 시험(WidgetExamples)이 본다.
});

test("예시 질문은 넷까지만 서고, 100자를 넘는 질문은 서지 않으며 기록에 질문의 글이 없다", async ({
  page,
}) => {
  const { siteOrigin } = stack();
  const tooLong = `넘치는 질문 ${"가".repeat(100)}`;
  const site = registerSite("e2e-examples-filter", {
    agent: "echo",
    example_questions: ["하나", tooLong, "둘", "셋", "넷", "다섯"],
  });
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });
  await page.goto(`${siteOrigin}/?site=${site}`);
  const frame = widget(page);

  await expect(frame.getByRole("group", { name: "예시 질문" }).getByRole("button")).toHaveText([
    "하나",
    "둘",
    "셋",
  ]);
  expect(errors.some((text) => text.includes("example_questions"))).toBe(true);
  expect(errors.some((text) => text.includes(tooLong))).toBe(false);
});

test("위젯 설정의 문의 링크는 고지 줄 오른쪽 끝에 서고 새 탭으로 열리며, mailto 주소는 서지 않는다", async ({
  page,
}) => {
  const { siteOrigin } = stack();
  const contact = "https://example.com/contact";
  const site = registerSite("e2e-contact", { ...NOTICE_SETTINGS, contact_url: contact });
  await page.goto(`${siteOrigin}/?site=${site}`);
  let frame = widget(page);

  const link = frame.getByRole("link", { name: /^문의하기/u });
  await expect(link).toHaveAttribute("href", contact);
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener");
  const notice = await frame.getByRole("group", { name: "고지" }).boundingBox();
  const box = await link.boundingBox();
  if (notice === null || box === null) {
    throw new Error("고지 묶음이나 문의 링크의 자리를 잴 수 없다");
  }
  expect(box.x).toBeGreaterThanOrEqual(notice.x + notice.width);

  const mailSite = registerSite("e2e-contact-mailto", {
    agent: "echo",
    contact_url: "mailto:help@example.com",
  });
  await page.goto(`${siteOrigin}/?site=${mailSite}`);
  frame = widget(page);
  await expect(frame.getByRole("textbox", { name: "질문" })).toBeEnabled();
  await expect(frame.getByRole("link")).toHaveCount(0);
});

test("등록되지 않은 사이트 이름을 준 iframe 위젯은 위험 알림을 보이고 입력을 막는다", async ({
  page,
}) => {
  const { siteOrigin } = stack();
  await page.goto(`${siteOrigin}/?site=e2e-nobody-registered`);
  const frame = widget(page);

  await expect(frame.getByText("위젯 설정이 올바르지 않습니다.")).toBeVisible();
  await expect(frame.getByRole("button", { name: "다시 시도" })).toHaveCount(0);
  await expect(frame.getByRole("textbox", { name: "질문" })).toBeDisabled();
});

test("답의 글이 결말보다 먼저 나타나고, 도중에 새로 고쳐도 쓴 데까지 보이고 이어진다", async ({
  page,
}) => {
  const [first, second] = WRITER_PIECES;
  await page.goto(`${stack().siteOrigin}/?agent=writer&sub=reload-writing`);
  const frame = widget(page);
  const conversation = frame.getByRole("region", { name: "대화" });

  await send(frame, "배송 어디쯤이에요?");

  // 가짜 모델은 첫 문장을 보내고 문 앞에서 기다린다. 결말은 아직 없다.
  await expect(conversation.getByText(first.trim())).toBeVisible();
  await expect(conversation.getByText(second)).toHaveCount(0);

  await page.reload();

  await expect(conversation.getByText(first.trim())).toBeVisible();
  openGate("writer");
  await expect(conversation.getByText(`${first}${second}`)).toBeVisible();
});
