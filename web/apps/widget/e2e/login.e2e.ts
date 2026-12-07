// 위젯 e2e 의 로그인 사례(widget-login-state 티켓 07). 준비(stack.ts)가 띄운 실제 serve·위젯 Next·위젯 관리 서버 앞에서, 로그인
// 사이트(login-site.ts)가 두 임베드 방식(iframe, 페이지 안)으로 위젯을 품고, 셋째 방식인 URL 방식은 사이트가 위젯 주소를 창으로
// 연다(`/login-open`, 아래 "URL 방식" 사례). 사이트의 위젯 설정은 위젯 관리 서버의 데이터베이스에 직접 넣는다
// (helpers.ts 의 `registerSite`).
//
// 새 창은 실제로 열린다. 사람이 로그인을 마치고 창이 닫히는 길(`/login` 이 쿠키를 달고 스스로 닫는다)만 잰다. 사람이 다른 창에서
// 돌아와 문서가 다시 보이거나 창이 포커스를 받는 신호는 Playwright 가 믿을 만하게 흉내 내지 못해 여기서 재지 않는다. 그 신호는
// 페이지 시험(jsdom)이 직접 낸 사건으로 본다.
//
// 새 창 열기가 브라우저에 막히지 않는지는 따로 잰다. Playwright 가 기본으로 주는 `--disable-popup-blocking` 을 빼고 띄운 브라우저에서
// (`ignoreDefaultArgs`) 대조 사례가 먼저 막힘을 보이고(사람이 누른 활성이 지난 뒤의 `window.open`), 그 브라우저에서 위젯의 로그인
// 단추가 창을 연다. 대조가 막히지 않으면 그 브라우저는 막음을 재지 못한 것이라 본 사례의 결과를 "재지 못함"으로 적고 판정을 하지
// 않는다.

import {
  chromium,
  devices,
  expect,
  test,
  type FrameLocator,
  type Locator,
  type Page,
} from "@playwright/test";
import { stack } from "./env";
import { registerSite, send } from "./helpers";
import {
  CONTROL_WAIT_MS,
  EXPIRED_VALUE,
  LOGIN_COOKIE,
  LOGIN_DENIAL,
  LOGIN_NAME,
} from "./login-site";

function widget(page: Page): FrameLocator {
  return page.frameLocator('iframe[title="위젯"]');
}

/** 시험 사이트의 위젯 설정. 로그인 주소는 사이트의 `/login` 이다. */
function loginSite(settings: Readonly<Record<string, unknown>> = {}): string {
  return registerSite("e2e-login", {
    agent: "echo",
    heading: "로그인 시험",
    intro: "주문과 배송을 물어볼 수 있습니다.",
    login_url: `${stack().siteOrigin}/login`,
    ...settings,
  });
}

const CARD = "로그인해야 질문할 수 있습니다";
const OPENED = "새 창에서 로그인한 뒤 이 창으로 돌아와 주세요.";
const LOGIN_BUTTON = "로그인하고 질문하기";

/** 두 임베드 방식. 위젯을 가리키는 범위와 사이트 페이지의 경로를 낸다. */
const EMBEDS = [
  { name: "iframe", path: "/login-site", scope: (page: Page) => widget(page) },
  { name: "페이지 안", path: "/login-element", scope: (page: Page) => page },
] as const;

/** 거절 알림. 쪽 이동을 알리는 Next 의 `alert` 가 따로 있어 문장으로 좁힌다. */
function denial(scope: FrameLocator): Locator {
  return scope.getByRole("alert").filter({ hasText: LOGIN_DENIAL });
}

function request(scope: Page | FrameLocator): Locator {
  return scope.getByRole("textbox", { name: "질문" });
}

for (const embed of EMBEDS) {
  test(`${embed.name} 방식에서 로그인 전 화면의 단추가 새 창을 열고, 창이 스스로 닫히면 이름이 서고 질문이 열린다`, async ({
    page,
  }) => {
    const { siteOrigin } = stack();
    const site = loginSite();
    await page.goto(`${siteOrigin}${embed.path}?site=${site}`);
    const scope = embed.scope(page);

    // 로그인하지 않은 사람에게 사이트는 signed-out 로 답한다.
    await expect(scope.getByText(CARD)).toBeVisible();
    await expect(request(scope)).toBeDisabled();
    await expect(scope.getByRole("group", { name: "로그인 상태" })).toContainText(
      "로그인하지 않음",
    );

    const opened = page.waitForEvent("popup");
    await scope.getByRole("button", { name: LOGIN_BUTTON }).click();
    const login = await opened;
    // 창은 열린 지 2초 뒤에 스스로 닫히니, 열려 있는 동안의 안내를 먼저 본다.
    await expect(scope.getByText(OPENED)).toBeVisible();
    expect(login.url()).toBe(`${siteOrigin}/login`);

    // 창이 닫히면 위젯이 1초 안에 알아채고 이름을 세운다.
    await expect(scope.getByRole("group", { name: "로그인 상태" })).toContainText(LOGIN_NAME, {
      timeout: 15_000,
    });
    await expect(scope.getByText(OPENED)).toHaveCount(0);
    await expect(request(scope)).toBeEnabled();
    await send(scope, "iframe");
    await expect(
      scope.getByRole("region", { name: "대화" }).getByText("출력: chars:6", { exact: true }),
    ).toBeVisible();
  });
}

for (const embed of EMBEDS) {
  test(`${embed.name} 방식에서 로그인한 사람이 이름 줄의 로그아웃을 누르면 대화가 비워지고 로그인하지 않음이 선다`, async ({
    page,
  }) => {
    const { siteOrigin } = stack();
    const site = loginSite({ logout_url: `${siteOrigin}/logout` });
    await page.goto(`${siteOrigin}${embed.path}?site=${site}`);
    const scope = embed.scope(page);
    await expect(scope.getByText(CARD)).toBeVisible();

    const opened = page.waitForEvent("popup");
    await scope.getByRole("button", { name: LOGIN_BUTTON }).click();
    await opened;
    const line = scope.getByRole("group", { name: "로그인 상태" });
    await expect(line).toContainText(LOGIN_NAME, { timeout: 15_000 });
    await send(scope, "iframe");
    const reply = scope
      .getByRole("region", { name: "대화" })
      .getByText("출력: chars:6", { exact: true });
    await expect(reply).toBeVisible();

    await line.getByRole("button", { name: "로그아웃" }).click();

    // 사이트가 쿠키를 지웠으므로 위젯이 새로 받은 답은 로그인하지 않았다는 것이고, 대화가 비워지고 잠긴 화면이 선다.
    await expect(line).toContainText("로그인하지 않음");
    await expect(line).not.toContainText(LOGIN_NAME);
    await expect(reply).toHaveCount(0);
    await expect(scope.getByText(CARD)).toBeVisible();
    await expect(request(scope)).toBeDisabled();
    await expect(scope.getByText("로그아웃하지 못했습니다.")).toHaveCount(0);
  });
}

// --- 만료(widget-login-state 티켓 09) ---

const EXPIRED_TITLE = "로그인 시간이 끝났습니다";

/** 새 창으로 로그인해 이름이 설 때까지 기다린다. */
async function logIn(page: Page, scope: FrameLocator | Page): Promise<void> {
  const opened = page.waitForEvent("popup");
  await scope.getByRole("button", { name: LOGIN_BUTTON }).click();
  await opened;
  await expect(scope.getByRole("group", { name: "로그인 상태" })).toContainText(LOGIN_NAME, {
    timeout: 15_000,
  });
}

/**
 * 사이트의 로그인 쿠키를 만료 값으로 바꿔 로그인 시간을 끝낸다. 위젯의 다음 토큰 물음부터 사이트가 `expired` 로 답한다. 위젯은
 * 든 토큰이 끝나기 전에는 그것을 다시 써 사이트에 묻지 않으므로, 이어 `returnToWidget` 으로 돌아온 신호를 내 사이트에 묻게 한다.
 * 쿠키는 브라우저 컨텍스트에 직접 단다. 시험 쪽 요청 객체(`page.request`)는 `*.localhost` 를 풀지 못해 사이트의 호스트에
 * 쿠키를 달지 못하고, 전역 `fetch` 는 판정자가 막는다. 주소(`url`)로 주면 Playwright 가 `http` 주소의 `Secure` 쿠키를 말없이
 * 버려(손으로 봤다) 호스트와 경로로 준다. 사이트가 단 쿠키와 같은 속성이라 그 쿠키를 덮는다.
 */
async function expire(page: Page): Promise<void> {
  await page.context().addCookies([
    {
      name: LOGIN_COOKIE,
      value: EXPIRED_VALUE,
      domain: new URL(stack().siteOrigin).hostname,
      path: "/",
      sameSite: "None",
      secure: true,
    },
  ]);
}

/**
 * 사람이 다른 창에 다녀온 신호(창이 포커스를 받음)를 모든 틀에 낸다. 위젯이 든 토큰을 버리고 사이트에 다시 묻는다. 진짜 창
 * 전환은 Playwright 가 믿을 만하게 흉내 내지 못해 사건을 직접 낸다.
 */
async function returnToWidget(page: Page): Promise<void> {
  for (const frame of page.frames()) {
    await frame.evaluate(() => window.dispatchEvent(new Event("focus")));
  }
}

for (const embed of EMBEDS) {
  test(`${embed.name} 방식에서 로그인 시간이 끝나면 만료 알림이 서고 글이 입력창에 남으며, 다시 로그인하면 같은 대화가 이어진다`, async ({
    page,
  }) => {
    const { siteOrigin } = stack();
    const site = loginSite();
    await page.goto(`${siteOrigin}${embed.path}?site=${site}`);
    const scope = embed.scope(page);
    await logIn(page, scope);
    await send(scope, "iframe");
    const reply = scope
      .getByRole("region", { name: "대화" })
      .getByText("출력: chars:6", { exact: true });
    await expect(reply).toBeVisible();

    await request(scope).fill("다음 질문");
    await expire(page);
    await returnToWidget(page);

    // 만료 알림이 서고(기본 모양은 카드), 적어 둔 글이 입력창에 남으며, 지난 대화는 지워지지 않는다.
    const card = scope.getByRole("group", { name: "로그인 시간 만료" });
    await expect(card).toContainText(EXPIRED_TITLE);
    await expect(card).toContainText("적어 둔 질문은 입력창에 남아 있습니다.");
    await expect(request(scope)).toHaveValue("다음 질문");
    await expect(reply).toBeVisible();
    await expect(card.getByRole("button", { name: "로그인 없이 계속" })).toHaveCount(0);

    // 다시 로그인하면 알림이 걷히고 같은 대화에 이어 질문할 수 있다.
    const opened = page.waitForEvent("popup");
    await card.getByRole("button", { name: "다시 로그인" }).click();
    await opened;
    await expect(card).toHaveCount(0, { timeout: 15_000 });
    await expect(request(scope)).toHaveValue("다음 질문");
    await expect(reply).toBeVisible();
    await scope.getByRole("button", { name: "보내기" }).click();
    await expect(
      scope.getByRole("region", { name: "대화" }).getByText("출력: chars:5", { exact: true }),
    ).toBeVisible();
    await expect(reply).toBeVisible();
  });
}

test("만료 알림의 모양을 덮는 상자와 띠로 정하면 그 모양으로 서고 글은 입력창에 남는다", async ({
  page,
}) => {
  const { siteOrigin } = stack();

  const overlaySite = loginSite({ expiry_notice_style: "overlay" });
  await page.goto(`${siteOrigin}/login-site?site=${overlaySite}`);
  const frame = widget(page);
  await logIn(page, frame);
  await request(frame).fill("덮는 상자");
  await expire(page);
  await returnToWidget(page);
  const dialog = frame.getByRole("dialog", { name: EXPIRED_TITLE });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "다시 로그인" })).toBeVisible();
  await expect(frame.getByRole("group", { name: "로그인 시간 만료" })).toHaveCount(0);

  const bannerSite = loginSite({ expiry_notice_style: "banner" });
  await page.goto(`${siteOrigin}/login-site?site=${bannerSite}`);
  // 같은 쿠키라 새 페이지의 첫 물음부터 사이트가 expired 로 답한다. 띠는 입력창 위에 서고 제목에 마침표가 붙는다.
  await expect(frame.getByText(`${EXPIRED_TITLE}.`)).toBeVisible();
  await expect(frame.getByRole("dialog")).toHaveCount(0);
  await expect(frame.getByRole("group", { name: "로그인 시간 만료" })).toHaveCount(0);
});

test("거절이 한 번 오고 익명 질문이 허용되면 알림이 서고 줄에 단추가 서며, 단추를 누르면 알림이 걷히고 로그인하면 이름이 선다", async ({
  page,
}) => {
  const { siteOrigin } = stack();
  const site = loginSite();
  await page.goto(`${siteOrigin}/login-site?site=${site}&mode=denied-once&anonymous=1`);
  const frame = widget(page);

  await expect(denial(frame)).toBeVisible();
  await expect(request(frame)).toBeEnabled();
  await expect(frame.getByRole("group", { name: "로그인 상태" })).toContainText("로그인하지 않음");

  const opened = page.waitForEvent("popup");
  await frame.getByRole("button", { name: LOGIN_BUTTON }).click();
  await opened;
  await expect(denial(frame)).toHaveCount(0);
  await expect(frame.getByRole("group", { name: "로그인 상태" })).toContainText(LOGIN_NAME, {
    timeout: 15_000,
  });
});

test("거절이 한 번 오고 익명 질문이 허용되지 않으면 알림 아래가 로그인 전 화면이다", async ({
  page,
}) => {
  const { siteOrigin } = stack();
  const site = loginSite();
  await page.goto(`${siteOrigin}/login-site?site=${site}&mode=denied-once`);
  const frame = widget(page);

  await expect(denial(frame)).toBeVisible();
  // 사이트는 거절을 한 번만 답한다. 처음 물음 뒤의 답은 로그인하지 않았다는 답이다.
  await expect(frame.getByText(CARD)).toBeVisible();
  await expect(request(frame)).toBeDisabled();
});

test("입력 자리를 단추로 바꾸는 모양은 입력창 없이 단추만 서고, 로그인하면 입력창이 선다", async ({
  page,
}) => {
  const { siteOrigin } = stack();
  const site = loginSite({ login_prompt_style: "input_button" });
  await page.goto(`${siteOrigin}/login-site?site=${site}`);
  const frame = widget(page);

  await expect(frame.getByRole("button", { name: LOGIN_BUTTON })).toBeVisible();
  await expect(request(frame)).toHaveCount(0);

  const opened = page.waitForEvent("popup");
  await frame.getByRole("button", { name: LOGIN_BUTTON }).click();
  await opened;
  await expect(request(frame)).toBeEnabled({ timeout: 15_000 });
});

test("첫 화면 안내 안에 단추를 두는 모양은 안내와 단추가 서고 입력창은 막힌다", async ({
  page,
}) => {
  const { siteOrigin } = stack();
  const site = loginSite({ login_prompt_style: "intro_button", login_label: "회원 로그인" });
  await page.goto(`${siteOrigin}/login-site?site=${site}`);
  const frame = widget(page);

  await expect(frame.getByText("주문과 배송을 물어볼 수 있습니다.")).toBeVisible();
  await expect(frame.getByRole("button", { name: "회원 로그인" })).toBeVisible();
  await expect(request(frame)).toBeDisabled();
});

// --- URL 방식(widget-login-state 티켓 11) ---
//
// 사이트의 여는 페이지(`/login-open`)가 위젯 주소를 `window.open` 으로 열고, 열린 창 전체가 위젯이 된다. 위젯은 자기를 연 페이지
// (`window.opener`)에 토큰을 묻는다. 위젯 창과 연 페이지가 같은 브라우저 맥락에 있고 서로 다른 출처(`widget.localhost`,
// `site.localhost`)라서, 연결을 끊는 응답 머리가 없다는 것도 이 사례들이 함께 본다(있으면 `window.opener` 가 null 이 되어 아래가
// 모두 빨갛다).

/** 로그인한 사람으로 두려고 사이트의 로그인 끝점을 한 번 부른다(쿠키가 달린다). */
async function signIn(page: Page): Promise<void> {
  await page.goto(`${stack().siteOrigin}/login-done`);
}

/** 연 페이지에서 위젯 창을 연다. */
async function openWidgetWindow(page: Page, site: string, query = ""): Promise<Page> {
  await page.goto(`${stack().siteOrigin}/login-open?site=${site}${query}`);
  const opened = page.waitForEvent("popup");
  await page.getByRole("button", { name: "위젯 열기" }).click();
  return await opened;
}

test("URL 방식의 창이 연 페이지에 토큰을 물어 이름 줄이 서고 질문이 나간다", async ({ page }) => {
  const site = loginSite({ tab_title: "주문 도우미 - 쇼핑몰" });
  await signIn(page);
  const popup = await openWidgetWindow(page, site);

  const line = popup.getByRole("group", { name: "로그인 상태" });
  await expect(line).toContainText(LOGIN_NAME, { timeout: 15_000 });
  // 문서 제목은 위젯 설정의 탭 제목이다.
  await expect(popup).toHaveTitle("주문 도우미 - 쇼핑몰");
  await send(popup, "window");
  await expect(
    popup.getByRole("region", { name: "대화" }).getByText("출력: chars:6", { exact: true }),
  ).toBeVisible();
});

test("URL 방식의 창에서 로그인 단추로 로그인하고 돌아오면 이름 줄이 선다", async ({ page }) => {
  const { siteOrigin } = stack();
  const site = loginSite();
  const popup = await openWidgetWindow(page, site);

  // 연 페이지가 signed-out 으로 답해 잠긴 화면이 선다.
  await expect(popup.getByText(CARD)).toBeVisible();
  await expect(request(popup)).toBeDisabled();

  const login = popup.waitForEvent("popup");
  await popup.getByRole("button", { name: LOGIN_BUTTON }).click();
  expect((await login).url()).toBe(`${siteOrigin}/login`);
  await expect(popup.getByText(OPENED)).toBeVisible();

  // 로그인 창이 스스로 닫히면 위젯이 연 페이지에 다시 물어 이름이 선다.
  await expect(popup.getByRole("group", { name: "로그인 상태" })).toContainText(LOGIN_NAME, {
    timeout: 15_000,
  });
  await expect(request(popup)).toBeEnabled();
});

test("연 페이지를 닫은 뒤 토큰이 끝나면 이 창을 연 페이지에서 다시 열라는 문장이 서고 질문은 입력창에 남는다", async ({
  page,
}) => {
  const site = loginSite();
  await signIn(page);
  // 수명 12초의 토큰은 받은 지 2초 뒤부터 새로 물어야 한다(위젯은 끝보다 10초 앞서 끝난 것으로 본다).
  const popup = await openWidgetWindow(page, site, "&lifetime=12");
  const line = popup.getByRole("group", { name: "로그인 상태" });
  await expect(line).toContainText(LOGIN_NAME, { timeout: 15_000 });

  await page.close();
  // 토큰이 끝날 때까지 기다린다. 끝나기 전의 질문은 든 토큰으로 나가므로 끝난 뒤에 보낸다.
  await popup.waitForTimeout(3_000);
  await send(popup, "window");

  await expect(popup.getByText("이 창을 연 페이지에서 다시 열어 주세요.")).toBeVisible();
  // 앞서 받은 답대로 이름 줄이 남고 줄의 로그아웃과 입력창이 막힌다. 질문은 입력창에 돌아온다.
  await expect(line).toContainText(LOGIN_NAME);
  await expect(request(popup)).toBeDisabled();
  await expect(request(popup)).toHaveValue("window");
});

// --- 새 창이 막히는지 ---

const BROWSERS = [
  { name: "데스크톱", descriptor: devices["Desktop Chrome"] },
  { name: "휴대폰 화면", descriptor: devices["Pixel 7"] },
] as const;

for (const { name, descriptor } of BROWSERS) {
  test(`${name}에서 팝업 차단을 켠 브라우저도 로그인 단추가 연 새 창을 막지 않는다`, async () => {
    const { siteOrigin } = stack();
    const site = loginSite();
    const browser = await chromium.launch({
      // Playwright 가 기본으로 주는 `--disable-popup-blocking` 을 뺀다. 그래야 브라우저의 팝업 차단이 켜진다.
      ignoreDefaultArgs: ["--disable-popup-blocking"],
      args: ["--host-resolver-rules=MAP *.localhost 127.0.0.1"],
    });
    try {
      const context = await browser.newContext({ ...descriptor });
      const page = await context.newPage();

      // 대조: 눌렀던 활성이 지난 뒤의 `window.open` 은 막혀야 한다. 기다림은 크롬의 일시 활성(알려진 값으로 5초이고 이
      // 저장소에서 재지 않았다)보다 길게 6초를 둔다.
      await page.goto(`${siteOrigin}/popup-control?wait=${String(CONTROL_WAIT_MS)}`);
      await page.getByRole("button", { name: "기다렸다가 열기" }).click();
      await expect(page.locator("body")).toHaveAttribute("data-control", /.+/, {
        timeout: CONTROL_WAIT_MS + 10_000,
      });
      const control = await page.locator("body").getAttribute("data-control");
      if (control !== "blocked") {
        test.info().annotations.push({
          type: "재지 못함",
          description: `대조가 막히지 않았다(${String(control)}). 이 브라우저에서 팝업 차단이 켜졌다고 볼 수 없다.`,
        });
        return;
      }

      await page.goto(`${siteOrigin}/login-site?site=${site}`);
      const frame = widget(page);
      await expect(frame.getByText(CARD)).toBeVisible();
      const opened = page.waitForEvent("popup", { timeout: 5_000 });
      await frame.getByRole("button", { name: LOGIN_BUTTON }).click();
      const login = await opened;
      await login.waitForLoadState();
      expect(login.url()).toBe(`${siteOrigin}/login`);
      // 열지 못했을 때의 링크가 서지 않았다.
      await expect(frame.getByRole("link", { name: "로그인 페이지 열기" })).toHaveCount(0);
    } finally {
      await browser.close();
    }
  });
}
