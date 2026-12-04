// 위젯 e2e 의 페이지 안 사례(web-widget 티켓 10). 준비(stack.ts)가 띄운 실제 serve·위젯 Next·같은 출처의 중계 앞에서,
// 다른 출처의 사이트 페이지(element-site.ts)가 번들 script 한 줄과 `<agent-os-widget>` 하나로 위젯을 넣는다. 번들은 준비의
// 위젯 빌드가 시작 래퍼로 짓는다(tools/element.ts).
//
// Playwright 의 위치 지정자는 open shadow root 안까지 찾는다. 그래서 위젯의 화면을 페이지에서 바로 찾는다.

import { expect, type FrameLocator, type Locator, type Page, test } from "@playwright/test";
import { elementCsp, SIGNED_IN_NAME } from "./element-site";
import { SITE_REQUEST_CHARS, stack } from "./env";
import { loopback, recordRequests, registerSite, send } from "./helpers";
import { LOGIN_NAME } from "./login-site";

/** 그 페이지의 console.error 글을 모은다. */
function consoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });
  return errors;
}

/** 위젯의 첫 화면이 서고 그때 받기 시작한 글꼴이 다 올 때까지 기다린다. */
async function settled(page: Page, agent: string): Promise<void> {
  await expect(page.getByRole("heading", { name: agent })).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

function output(page: Page, text: string): Locator {
  // 화면 읽기 알림(status)도 같은 글을 싣는다. 대화 영역 안으로 좁힌다.
  return page.getByRole("region", { name: "대화" }).getByText(`출력: ${text}`, { exact: true });
}

/** 그 문서에 받아 온 글꼴의 family 이름. */
function loadedFamilies(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const loaded: string[] = [];
    document.fonts.forEach((face) => {
      if (face.status === "loaded") {
        loaded.push(face.family);
      }
    });
    return loaded;
  });
}

/** 위젯 안 요소 하나의 크기와 글자에 관한 계산값. */
function measure(locator: Locator) {
  return locator.evaluate((element) => {
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return {
      width: rect.width,
      height: rect.height,
      fontFamily: style.fontFamily,
      fontSize: style.fontSize,
      lineHeight: style.lineHeight,
      letterSpacing: style.letterSpacing,
      wordSpacing: style.wordSpacing,
      color: style.color,
      padding: style.padding,
      backgroundColor: style.backgroundColor,
    };
  });
}

/**
 * 위젯의 크기. 글자 폭에 기대는 요소(제목, 보내기)는 높이만 본다. 호스트는 상자의 크기만 본다. 호스트는 사이트의 light
 * DOM 에 있어 글자 크기·글자 간격 같은 상속 속성을 바깥 문서에서 그대로 물려받고, 글자를 그리는 것은 그 값을 다시 정하는
 * 감싼 요소 아래다(디자인 토큰 CSS 의 `[data-ui-root]`).
 */
async function widgetLayout(page: Page) {
  return {
    host: await page.locator("agent-os-widget").evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    }),
    root: await measure(page.locator("[data-ui-root]")),
    heading: { ...(await measure(page.getByRole("heading", { name: "echo" }))), width: null },
    field: await measure(page.getByRole("textbox", { name: "질문" })),
    button: { ...(await measure(page.getByRole("button", { name: "보내기" }))), width: null },
  };
}

/** 사이트 쪽 요소의 계산값과 문서의 시트 수. 위젯의 CSS 가 새면 바뀐다. */
function siteStyles(page: Page) {
  return page.evaluate(() => {
    const pick = (element: Element | null) => {
      if (element === null) {
        return null;
      }
      const style = getComputedStyle(element);
      return {
        fontFamily: style.fontFamily,
        fontSize: style.fontSize,
        lineHeight: style.lineHeight,
        letterSpacing: style.letterSpacing,
        color: style.color,
        backgroundColor: style.backgroundColor,
        padding: style.padding,
        margin: style.margin,
        borderTopWidth: style.borderTopWidth,
        boxSizing: style.boxSizing,
      };
    };
    return {
      html: pick(document.documentElement),
      body: pick(document.body),
      text: pick(document.getElementById("site-text")),
      button: pick(document.getElementById("site-button")),
      sheets: document.styleSheets.length,
      adopted: document.adoptedStyleSheets.length,
    };
  });
}

test("허용 출처의 페이지에서 script 한 줄로 실린 위젯이 번들 출처의 최종 사용자 경로로 요청 하나를 결말까지 보낸다", async ({
  page,
}) => {
  const { siteOrigin, widgetOrigin } = stack();
  const requests = recordRequests(page);
  const errors = consoleErrors(page);
  await page.goto(`${siteOrigin}/element?agent=echo`);
  await settled(page, "echo");

  await send(page, "element");

  await expect(output(page, "chars:7")).toBeVisible();
  // 사이트 스크립트는 요소가 정의되기 전에 토큰 함수를 대입했다. 업그레이드가 그것을 옮겨 담아 한 번 불렀다.
  await expect(page.locator("body")).toHaveAttribute("data-token-calls", "1");
  const endUser = requests.filter((request) =>
    request.url().startsWith(`${widgetOrigin}/end-user/`),
  );
  expect(
    endUser.map((request) => `${request.method()} ${new URL(request.url()).pathname}`),
  ).toEqual(["POST /end-user/runs"]);
  const host = page.locator("agent-os-widget");
  expect(await host.evaluate((element) => element.shadowRoot?.mode)).toBe("open");
  await expect(host).toHaveAttribute("data-density", "regular");
  expect(errors.filter((error) => error.includes("위젯"))).toEqual([]);
});

test("토큰 함수가 { token, signedIn, name } 으로 답해도 요청이 결말까지 가고 인자는 빈 객체이며 이름은 요청에 실리지 않는다", async ({
  page,
}) => {
  const { siteOrigin, widgetOrigin } = stack();
  const requests = recordRequests(page);
  const errors = consoleErrors(page);
  await page.goto(`${siteOrigin}/element?agent=echo&answer=object`);
  await settled(page, "echo");

  await send(page, "객체");

  await expect(output(page, "chars:2")).toBeVisible();
  await expect(page.locator("body")).toHaveAttribute("data-token-arguments", "[{}]");
  const endUser = requests.filter((request) =>
    request.url().startsWith(`${widgetOrigin}/end-user/`),
  );
  expect(
    endUser.map((request) => `${request.method()} ${new URL(request.url()).pathname}`),
  ).toEqual(["POST /end-user/runs"]);
  for (const request of endUser) {
    expect(request.url() + (request.postData() ?? "")).not.toContain(SIGNED_IN_NAME);
    expect(JSON.stringify(await request.allHeaders())).not.toContain(SIGNED_IN_NAME);
  }
  expect(errors.filter((error) => error.includes("위젯"))).toEqual([]);
});

test("토큰 함수가 signed-out 으로 답하면 요청을 보내지 않고 입력창을 막으며 받은 답의 꼴만 든 기록을 남긴다", async ({
  page,
}) => {
  const { siteOrigin, widgetOrigin } = stack();
  const requests = recordRequests(page);
  const errors = consoleErrors(page);
  // 위젯 설정이 없어 로그인 주소도 없다. 로그인할 길이 없다고 알린다.
  await page.goto(`${siteOrigin}/element?agent=echo&answer=signed-out`);

  await expect(page.getByText("이 사이트에서 로그인한 뒤 이 창으로 돌아와 주세요.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "질문" })).toBeDisabled();
  // 뜰 때의 물음 하나다. 로그인 전 화면은 질문을 받지 않아 질문을 위한 물음이 없다.
  await expect(page.locator("body")).toHaveAttribute("data-token-arguments", "[{}]");
  expect(
    requests.filter((request) => request.url().startsWith(`${widgetOrigin}/end-user/`)),
  ).toEqual([]);
  const records = errors.filter((error) => error.includes("위젯 토큰 답"));
  expect(records).toHaveLength(1);
  expect(records[0]).toContain("status: signed-out");
});

test('crossorigin="anonymous" 를 붙인 script 로도 번들이 실린다', async ({ page }) => {
  const { siteOrigin, widgetOrigin } = stack();
  const bundle = page.waitForResponse(
    (response) => response.url() === `${widgetOrigin}/widget/element.js`,
  );
  await page.goto(`${siteOrigin}/element?agent=echo&crossorigin=1`);

  const response = await bundle;
  expect(response.headers()["access-control-allow-origin"]).toBe("*");
  await settled(page, "echo");
  await send(page, "cors");
  await expect(output(page, "chars:4")).toBeVisible();
});

test("document.currentScript 가 이름 있는 요소에 가려진 페이지에서는 그 출처로 아무것도 보내지 않고 위험 알림을 보인다", async ({
  page,
}) => {
  const { siteOrigin, widgetOrigin, otherOrigin } = stack();
  const requests = recordRequests(page);
  const errors = consoleErrors(page);
  await page.goto(`${siteOrigin}/element?agent=echo&clobber=1`);

  await expect(page.getByText("위젯 설정이 올바르지 않습니다.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "질문" })).toBeDisabled();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  // 가린 요소가 실제로 그 자리에 섰다.
  expect(
    await page.evaluate(() => {
      const found: unknown = document.currentScript;
      return found instanceof HTMLImageElement;
    }),
  ).toBe(true);
  await expect
    .poll(() => errors.filter((error) => error.includes("document.currentScript")).length)
    .toBe(1);
  await expect(page.locator("body")).toHaveAttribute("data-token-calls", "0");
  // 가린 출처로 간 것은 사이트가 둔 그 이미지 하나다. 글꼴도 토큰도 요청도 가지 않았다.
  expect(
    requests
      .filter((request) => request.url().startsWith(`${otherOrigin}/`))
      .map((request) => `${request.resourceType()} ${new URL(request.url()).pathname}`),
  ).toEqual(["image /clobber"]);
  // 위젯 출처로 간 것은 번들 하나다. 기준 주소가 없으면 글꼴을 등록하지 않는다.
  expect(
    requests
      .filter((request) => request.url().startsWith(`${widgetOrigin}/`))
      .map((request) => new URL(request.url()).pathname),
  ).toEqual(["/widget/element.js"]);
});

test("페이지 안 방식의 CORS 는 허용 출처의 페이지에서 읽히고 허용 밖 출처의 페이지에서 읽히지 않는다", async ({
  page,
}) => {
  const { siteOrigin, otherOrigin, widgetOrigin } = stack();
  await page.goto(`${otherOrigin}/element?agent=echo`);
  await settled(page, "echo");

  await send(page, "cors");

  await expect(page.getByText("요청을 처리하지 못했습니다.")).toBeVisible();
  // 토큰은 받았다. 막은 것은 브라우저가 읽은 CORS 다.
  await expect(page.locator("body")).toHaveAttribute("data-token-calls", "1");
  await expect(page.getByText("chars:", { exact: false })).toHaveCount(0);

  const preflight = (origin: string) =>
    page.request.fetch(`${loopback(widgetOrigin)}/end-user/runs`, {
      method: "OPTIONS",
      headers: {
        Origin: origin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "authorization,content-type",
      },
    });
  expect((await preflight(siteOrigin)).headers()["access-control-allow-origin"]).toBe(siteOrigin);
  expect((await preflight(otherOrigin)).headers()["access-control-allow-origin"]).toBeUndefined();
});

test("페이지 안 방식은 번들 출처의 값 파일을 한 번 받아 입력창의 글자 수 상한을 따른다", async ({
  page,
}) => {
  const { siteOrigin, widgetOrigin } = stack();
  const requests = recordRequests(page);
  await page.goto(`${siteOrigin}/element?agent=echo`);
  await settled(page, "echo");
  const field = page.getByRole("textbox", { name: "질문" });
  // 값을 받으면 입력창이 열린다. 받는 동안은 막혀 있다.
  await expect(field).toBeEnabled();

  await field.fill("a".repeat(SITE_REQUEST_CHARS + 1));
  await expect(
    page.getByText(`${SITE_REQUEST_CHARS.toLocaleString("en-US")}자를 넘었습니다`),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "보내기" })).toBeDisabled();

  const valueFiles = requests.filter(
    (request) => new URL(request.url()).pathname === "/widget/runtime.json",
  );
  expect(valueFiles.map((request) => request.url())).toEqual([
    `${widgetOrigin}/widget/runtime.json`,
  ]);
});

test("값 파일은 허용 밖 출처의 페이지에서도 읽혀 입력창이 열리고, 응답 머리가 모든 출처를 허용한다", async ({
  page,
}) => {
  const { siteOrigin, otherOrigin, widgetOrigin } = stack();
  await page.goto(`${otherOrigin}/element?agent=echo`);
  await settled(page, "echo");
  const field = page.getByRole("textbox", { name: "질문" });

  await expect(field).toBeEnabled();
  await expect(page.getByText("위젯 설정을 받아 오지 못했습니다.")).toHaveCount(0);
  const response = await page.request.get(`${loopback(widgetOrigin)}/widget/runtime.json`, {
    headers: { Origin: otherOrigin },
  });
  expect(response.status()).toBe(200);
  expect(response.headers()["access-control-allow-origin"]).toBe("*");
  // 값 파일은 허용 출처와 글자 수 상한 둘뿐이다. 비밀은 담기지 않는다.
  expect(await response.json()).toEqual({
    allowedOrigins: [siteOrigin],
    requestChars: SITE_REQUEST_CHARS,
  });
});

test("사이트의 뿌리 글자 크기와 상속 속성이 위젯의 크기를 바꾸지 않고, 위젯의 CSS 가 사이트로 새지 않는다", async ({
  page,
}) => {
  const { siteOrigin } = stack();
  await page.goto(`${siteOrigin}/element?agent=echo`);
  await settled(page, "echo");
  const plain = await widgetLayout(page);
  const withWidget = await siteStyles(page);
  // 호스트는 블록이라 사이트 CSS 가 준 폭과 높이(element-site.ts 의 site.css)를 받고, 위젯은 그 자리를 채운다.
  expect(plain.host).toEqual({ width: 400, height: 600 });
  expect([plain.root.width, plain.root.height]).toEqual([400, 600]);

  await page.goto(`${siteOrigin}/element?agent=echo&hostile=1`);
  await settled(page, "echo");
  // 사이트 CSS 가 실제로 실렸다.
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe(
    "10px",
  );
  expect(await widgetLayout(page)).toEqual(plain);
  await expect(page.locator("agent-os-widget")).toHaveAttribute("data-density", "regular");

  await page.goto(`${siteOrigin}/element?bare=1`);
  expect(await siteStyles(page)).toEqual(withWidget);
  expect(withWidget.adopted).toBe(0);
});

/** 마크다운 출력의 제목과 표의 계산된 스타일. iframe 방식과 페이지 안 방식을 같은 값으로 견준다. */
async function markdownShape(scope: Page | FrameLocator) {
  const conversation = scope.getByRole("region", { name: "대화" });
  const heading = conversation.getByRole("heading", { level: 3, name: "배송 안내" });
  const table = conversation.getByRole("table");
  await expect(heading).toBeVisible();
  await expect(table).toBeVisible();
  await expect(conversation.getByRole("link", { name: /조회 페이지/ })).toBeVisible();
  const edges = (element: Locator) =>
    element.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        top: style.borderTopWidth,
        bottom: style.borderBottomWidth,
        left: style.borderLeftWidth,
      };
    });
  return {
    heading: await heading.evaluate((node) => {
      const style = getComputedStyle(node);
      return { fontSize: style.fontSize, fontWeight: style.fontWeight, color: style.color };
    }),
    table: await edges(table),
    head: await edges(conversation.getByRole("columnheader", { name: "구간" })),
    cell: await edges(conversation.getByRole("cell", { name: "출고" })),
  };
}

test("iframe 방식과 페이지 안 방식이 같은 마크다운 출력을 같은 모양으로 그리고, 사이트의 표와 제목 CSS 가 그 모양을 바꾸지 않는다", async ({
  page,
}) => {
  const { siteOrigin } = stack();
  await page.goto(`${siteOrigin}/?agent=markdown`);
  const framed = page.frameLocator('iframe[title="위젯"]');
  await send(framed, "markdown");
  const inFrame = await markdownShape(framed);

  await page.goto(`${siteOrigin}/element?agent=markdown&hostile=1`);
  await settled(page, "markdown");
  // 사이트의 표와 제목 CSS 가 실제로 실렸다(사이트 쪽 제목에 걸린다).
  const siteHeading = page.getByRole("heading", { level: 1, name: "사이트", exact: true });
  expect(await siteHeading.evaluate((node) => getComputedStyle(node).fontSize)).toBe("40px");
  await send(page, "markdown");
  const inPage = await markdownShape(page);

  expect(inPage).toEqual(inFrame);
  // 사이트의 값(제목 40px, 표 테두리 4px)이 새지 않았다.
  expect(inPage.heading.fontSize).not.toBe("40px");
  expect(inPage.table.top).not.toBe("4px");
  expect(inPage.head.left).not.toBe("4px");
});

test("글꼴은 위젯 출처의 /widget/fonts/ 에서 Access-Control-Allow-Origin 과 함께 오고 위젯만 쓰는 이름으로 그린다", async ({
  page,
}) => {
  const { siteOrigin, widgetOrigin } = stack();
  const font = page.waitForResponse((response) =>
    response.url().startsWith(`${widgetOrigin}/widget/fonts/`),
  );
  await page.goto(`${siteOrigin}/element?agent=echo`);

  const response = await font;
  expect(response.status()).toBe(200);
  expect(response.headers()["access-control-allow-origin"]).toBe("*");
  await settled(page, "echo");
  expect(await loadedFamilies(page)).toContain("agent-os-widget-sans");
  expect(
    await page.locator("[data-ui-root]").evaluate((root) => getComputedStyle(root).fontFamily),
  ).toMatch(/^"?agent-os-widget-sans"?,/);
  expect(
    await page.locator("#site-text").evaluate((text) => getComputedStyle(text).fontFamily),
  ).not.toContain("agent-os-widget");
});

test("CSP 가 style-src 'self' 인 사이트 페이지에서도 위젯이 디자인 토큰으로 칠해지고 요청과 글꼴이 선다", async ({
  page,
}) => {
  const { siteOrigin, widgetOrigin } = stack();
  const answered = page.waitForResponse((response) =>
    response.url().startsWith(`${siteOrigin}/element?`),
  );
  await page.goto(`${siteOrigin}/element?agent=echo&csp=1`);
  expect((await answered).headers()["content-security-policy"]).toBe(elementCsp(widgetOrigin));
  await settled(page, "echo");

  // 빈 입력창이면 보내기가 쓸 수 없음의 색이다. 글을 넣어 주 버튼의 색으로 둔다.
  await page.getByRole("textbox", { name: "질문" }).fill("csp");
  const button = page.getByRole("button", { name: "보내기" });
  await expect(button).toBeEnabled();
  const painted = await button.evaluate((element) => {
    // 같은 부모 안의 탐침으로 토큰을 풀어 버튼의 계산값과 맞댄다. 시트가 막혔으면 토큰이 풀리지 않는다.
    const probe = document.createElement("span");
    probe.style.backgroundColor = "var(--primary)";
    element.parentElement?.append(probe);
    const token = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return { token, button: getComputedStyle(element).backgroundColor };
  });
  expect(painted.token).not.toBe("rgba(0, 0, 0, 0)");
  expect(painted.button).toBe(painted.token);

  await button.click();
  await expect(output(page, "chars:3")).toBeVisible();
  expect(await loadedFamilies(page)).toContain("agent-os-widget-sans");
  expect(await page.locator("body").getAttribute("data-violations")).toBe("");
});

test("site 만 준 요소가 번들 출처의 위젯 설정으로 서고, 호스트에 위젯 설정의 테마와 모드가 달리며, 그 에이전트로 요청이 결말까지 간다", async ({
  page,
}) => {
  const { siteOrigin, widgetOrigin } = stack();
  const site = registerSite("e2e-element", {
    agent: "echo",
    heading: "주문 도우미(페이지 안)",
    intro: "주문과 배송을 물어볼 수 있습니다.",
    theme: "jacho",
    mode: "dark",
    placeholder: "주문번호를 적어 주세요",
  });
  const requests = recordRequests(page);
  const errors = consoleErrors(page);
  await page.goto(`${siteOrigin}/element?site=${site}`);

  await expect(page.getByRole("heading", { name: "주문 도우미(페이지 안)" })).toBeVisible();
  await expect(page.getByText("주문과 배송을 물어볼 수 있습니다.")).toBeVisible();
  const field = page.getByRole("textbox", { name: "질문" });
  await expect(field).toBeEnabled();
  await expect(field).toHaveAttribute("placeholder", "주문번호를 적어 주세요");
  const host = page.locator("agent-os-widget");
  await expect(host).toHaveAttribute("data-theme", "jacho");
  await expect(host).toHaveAttribute("data-mode", "dark");

  await send(page, "element");

  await expect(output(page, "chars:7")).toBeVisible();
  const settings = requests.filter(
    (request) => new URL(request.url()).pathname === `/widget-settings/${site}`,
  );
  expect(settings.map((request) => request.url())).toEqual([
    `${widgetOrigin}/widget-settings/${site}`,
  ]);
  const headers = await settings[0]?.allHeaders();
  expect(Object.keys(headers ?? {})).not.toContain("authorization");
  expect(Object.keys(headers ?? {})).not.toContain("cookie");
  expect(errors.filter((error) => error.includes("위젯"))).toEqual([]);
});

test("페이지 안 방식 위젯에서 설정 메뉴의 스위치로 고른 밝기가 새로 고친 뒤에도 남는다", async ({
  page,
}) => {
  await page.goto(`${stack().siteOrigin}/element?agent=echo`);
  await settled(page, "echo");
  const host = page.locator("agent-os-widget");
  // 고른 적이 없고 모드를 주지 않았으므로 기기의 설정을 따라 속성이 없다.
  await expect(host).not.toHaveAttribute("data-mode", /.*/u);

  await host.getByRole("button", { name: "설정" }).click();
  await host.getByRole("switch", { name: "다크 모드" }).click();
  await expect(host).toHaveAttribute("data-mode", "dark");

  await page.reload();
  await settled(page, "echo");

  await expect(page.locator("agent-os-widget")).toHaveAttribute("data-mode", "dark");
});

test("페이지 안 위젯이 고지 확인 덮개를 세우고, 확인하면 토큰 함수가 까닭을 받아 닫힌 뒤 질문이 결말까지 간다", async ({
  page,
}) => {
  const { siteOrigin } = stack();
  const site = registerSite("e2e-element-notice", {
    agent: "echo",
    notice_full: "첫째 문단입니다.\n\n둘째 문단입니다.",
  });
  const errors = consoleErrors(page);
  await page.goto(`${siteOrigin}/element?site=${site}&answer=notice`);

  const gate = page.getByRole("dialog", { name: "질문하기 전에 읽어 주세요" });
  await expect(gate).toBeVisible();
  await expect(gate.getByText("둘째 문단입니다.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "질문" })).toBeDisabled();

  await gate.getByRole("button", { name: "확인하고 질문하기" }).click();

  await expect(gate).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "질문" })).toBeEnabled();
  // 뜰 때의 물음은 인자가 빈 객체이고, 확인한 뒤의 물음이 까닭을 싣는다.
  await expect(page.locator("body")).toHaveAttribute(
    "data-token-arguments",
    JSON.stringify([{}, { reason: "notice-acknowledged" }]),
  );

  await send(page, "고지");

  await expect(output(page, "chars:2")).toBeVisible();
  expect(errors.filter((error) => error.includes("위젯"))).toEqual([]);
});

test("CSP 가 connect-src 에 위젯 출처만 연 사이트 페이지에서도 site 를 적은 위젯이 위젯 설정을 받아 와 선다", async ({
  page,
}) => {
  const { siteOrigin, widgetOrigin } = stack();
  const site = registerSite("e2e-csp", { agent: "echo", heading: "주문 도우미(CSP)" });
  const answered = page.waitForResponse((response) =>
    response.url().startsWith(`${siteOrigin}/element?`),
  );
  await page.goto(`${siteOrigin}/element?site=${site}&csp=1`);
  expect((await answered).headers()["content-security-policy"]).toBe(elementCsp(widgetOrigin));

  await expect(page.getByRole("heading", { name: "주문 도우미(CSP)" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "질문" })).toBeEnabled();
  expect(await page.locator("body").getAttribute("data-violations")).toBe("");
});

/** 새 창으로 로그인해 이름 줄이 서고 로그아웃 단추가 보일 때까지. */
async function signInThroughWindow(page: Page): Promise<void> {
  const opened = page.waitForEvent("popup");
  await page.getByRole("button", { name: "로그인하고 질문하기" }).click();
  await opened;
  await expect(page.getByRole("group", { name: "로그인 상태" })).toContainText(LOGIN_NAME, {
    timeout: 15_000,
  });
}

test("CSP 의 connect-src 가 사이트의 출처('self')를 열면 페이지 안 위젯의 로그아웃 요청이 나가 로그아웃된다", async ({
  page,
}) => {
  const { siteOrigin } = stack();
  const site = registerSite("e2e-csp-logout", {
    agent: "echo",
    login_url: `${siteOrigin}/login`,
    logout_url: `${siteOrigin}/logout`,
  });
  await page.goto(`${siteOrigin}/login-element?site=${site}&csp=1`);
  await signInThroughWindow(page);

  await page.getByRole("button", { name: "로그아웃" }).click();

  await expect(page.getByRole("group", { name: "로그인 상태" })).toContainText("로그인하지 않음");
  await expect(page.getByText("로그아웃하지 못했습니다.")).toHaveCount(0);
  expect(await page.locator("body").getAttribute("data-violations")).toBe("");
});

test("CSP 의 connect-src 가 로그아웃 주소의 출처를 열지 않았으면 요청이 막혀 '로그아웃하지 못했습니다.'가 서고 로그인한 채로 남는다", async ({
  page,
}) => {
  const { siteOrigin, otherOrigin } = stack();
  const site = registerSite("e2e-csp-logout-blocked", {
    agent: "echo",
    login_url: `${siteOrigin}/login`,
    // 정책이 연 출처는 사이트와 위젯뿐이다. 다른 출처의 주소는 막힌다.
    logout_url: `${otherOrigin}/logout`,
  });
  await page.goto(`${siteOrigin}/login-element?site=${site}&csp=1`);
  await signInThroughWindow(page);

  await page.getByRole("button", { name: "로그아웃" }).click();

  // 위젯은 응답이 아니라 새 토큰 답으로 판정한다. 요청이 막혀도 쿠키는 그대로라 같은 사람이 답한다.
  await expect(
    page.getByRole("alert").filter({ hasText: "로그아웃하지 못했습니다." }),
  ).toBeVisible();
  await expect(page.getByRole("group", { name: "로그인 상태" })).toContainText(LOGIN_NAME);
  const violations = await page.locator("body").getAttribute("data-violations");
  expect(violations).toContain("connect-src");
  expect(violations).toContain(`${otherOrigin}/logout`);
});

test("허용 밖 출처의 페이지에서도 위젯 설정의 답이 읽혀 위젯의 이름이 서고, 응답 머리가 모든 출처를 허용한다", async ({
  page,
}) => {
  const { otherOrigin, widgetOrigin } = stack();
  const site = registerSite("e2e-other", { agent: "echo", heading: "주문 도우미(다른 출처)" });
  const settings = page.waitForResponse(
    (response) => response.url() === `${widgetOrigin}/widget-settings/${site}`,
  );
  await page.goto(`${otherOrigin}/element?site=${site}`);

  expect((await settings).headers()["access-control-allow-origin"]).toBe("*");
  await expect(page.getByRole("heading", { name: "주문 도우미(다른 출처)" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "질문" })).toBeEnabled();
});

test("등록되지 않은 사이트 이름을 준 요소는 위험 알림을 보이고 입력을 막으며 site 이름을 든 기록을 한 번 남긴다", async ({
  page,
}) => {
  const { siteOrigin } = stack();
  const errors = consoleErrors(page);
  await page.goto(`${siteOrigin}/element?site=e2e-nobody-registered`);

  await expect(page.getByText("위젯 설정이 올바르지 않습니다.")).toBeVisible();
  await expect(page.getByRole("button", { name: "다시 시도" })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "질문" })).toBeDisabled();
  await expect
    .poll(
      () => errors.filter((error) => error.startsWith('위젯 site: "e2e-nobody-registered"')).length,
    )
    .toBe(1);
});
