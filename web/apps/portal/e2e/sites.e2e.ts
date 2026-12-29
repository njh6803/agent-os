// 위젯 테스트 페이지 e2e 의 사이트 바꾸기와 신원 확인 방식 사례(pilot-portal 티켓 08 의 몫, widget-login-state 티켓 12 에서 고침).
// 셀렉트로 사이트를 바꾸면 위젯이 그 사이트의 위젯 설정으로 다시 그려지고, 로그인 사이트가 제 모습을 보이며, 밝기는 위젯의 설정
// 메뉴가 맡고 보고서 링크가 화면에 서는 것을 실제 브라우저로 지난다. 고지 확인 흐름 자체는 `acknowledge.e2e.ts` 가 본다.

import type { Locator, Page, Route } from "@playwright/test";
import { expect, test } from "./fixtures.ts";
import { stack } from "./env.ts";
import { ACKNOWLEDGE, COVER_TITLE, SITES, SITES_BY_NAME, type E2eSite } from "./sites.ts";

const [FIRST, LIMITED, EITHER, GATED] = SITES;
if (
  FIRST?.reportUrl === undefined ||
  LIMITED === undefined ||
  EITHER?.reportUrl === undefined ||
  GATED === undefined
) {
  throw new Error("e2e 사이트가 기대와 다르다. 첫째와 셋째가 보고서 주소를 적고 넷이 있어야 한다");
}
const FIRST_REPORT = FIRST.reportUrl;
const EITHER_REPORT = EITHER.reportUrl;

const SWITCHED = "사이트를 바꿔 새 대화로 시작합니다.";
const LOGIN_BUTTON = "로그인하고 질문하기";
const REPORT = "이 에이전트의 평가 보고서";

/** 사이트 고르기의 항목에 보이는 글. 위젯의 이름(위젯 설정의 제목)과 사이트 이름을 괄호로 붙인다. */
function optionLabel(site: E2eSite): string {
  return `${site.heading} (${site.name})`;
}

function endpoint(site: E2eSite, name: "acknowledgement" | "token"): string {
  return `${stack().portalOrigin}/portal/sites/${site.name}/${name}`;
}

async function open(page: Page, site: E2eSite): Promise<void> {
  await page.goto(`${stack().portalOrigin}/portal/?site=${site.name}`);
}

/** 위젯이 그리는 고지 확인 덮개. */
function gate(page: Page): Locator {
  return page.getByRole("dialog", { name: COVER_TITLE });
}

function field(page: Page): Locator {
  return page.getByRole("textbox", { name: "질문" });
}

function acknowledgeButton(page: Page): Locator {
  return gate(page).getByRole("button", { name: ACKNOWLEDGE });
}

function siteSelect(page: Page): Locator {
  return page.getByLabel("사이트", { exact: true });
}

function widget(page: Page): Locator {
  return page.locator("agent-os-widget");
}

/** 위젯 위쪽 띠의 설정 단추와 그 메뉴의 다크 모드 스위치. */
function settingsButton(page: Page): Locator {
  return widget(page).getByRole("button", { name: "설정" });
}

function darkSwitch(page: Page): Locator {
  return widget(page).getByRole("switch", { name: "다크 모드" });
}

function note(page: Page): Locator {
  return page.getByRole("status").getByText(SWITCHED);
}

function reportLink(page: Page): Locator {
  return page.getByRole("link", { name: REPORT });
}

function echoed(page: Page, request: string): Locator {
  return page.getByText(`출력: chars:${String(request.length)}`);
}

async function chooseSite(page: Page, site: E2eSite): Promise<void> {
  await siteSelect(page).selectOption(site.name);
}

async function acknowledge(page: Page, site: E2eSite): Promise<void> {
  await open(page, site);
  await acknowledgeButton(page).click();
  await expect(gate(page)).toBeHidden();
}

async function ask(page: Page, request: string): Promise<void> {
  await field(page).fill(request);
  await page.getByRole("button", { name: "보내기" }).click();
}

/** 앞서 보낸 응답이 페이지의 처리기에 닿을 틈을 준다. 늦게 온 답이 화면을 덮지 않는 것처럼 "일어나지 않는 일"을 볼 때 쓴다. */
async function settle(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve();
          });
        });
      }),
  );
}

// ---- 사이트 바꾸기 ---------------------------------------------------------------------------------------------

test("사이트가 여럿이면 라벨 사이트와 셀렉트가 있고 항목은 사이트 이름마다 하나이며 고른 사이트가 골라져 있다", async ({
  page,
}) => {
  await open(page, LIMITED);

  const select = siteSelect(page);
  await expect(select).toBeVisible();
  await expect(select.locator("option")).toHaveText(SITES_BY_NAME.map(optionLabel));
  await expect(select).toHaveValue(LIMITED.name);
});

test("사이트 고르기의 항목은 위젯의 이름과 사이트 이름을 괄호로 붙여 보이고 고른 값은 사이트 이름이다", async ({
  page,
}) => {
  await open(page, EITHER);

  const select = siteSelect(page);
  await expect(
    select.getByRole("option", { name: `${EITHER.heading} (${EITHER.name})` }),
  ).toHaveCount(1);
  await expect(select).toHaveValue(EITHER.name);
});

test("담은 사이트가 하나도 없으면 위젯 자리에 열 사이트가 없다는 안내가 서고 위젯도 사이트 고르기도 없다", async ({
  page,
}) => {
  await page.goto(`${stack().emptyOrigin}/portal/`);

  const notice = page.getByRole("status").filter({ hasText: "열 수 있는 사이트가 없다." });
  await expect(notice).toBeVisible();
  await expect(notice).toContainText("위젯 관리 화면에서 사이트를 위젯 테스트 페이지에 담는다.");
  await expect(page.locator("#pp-band")).toBeVisible();
  await expect(widget(page)).toHaveCount(0);
  await expect(page.locator("select")).toBeHidden();
});

test("셀렉트로 바꾸면 위젯이 그 사이트의 위젯 설정으로 다시 그려지고 주소와 제목이 따라 바뀐다", async ({
  page,
}) => {
  await open(page, FIRST);
  await expect(widget(page).getByRole("heading", { name: FIRST.heading })).toBeVisible();

  await chooseSite(page, LIMITED);

  await expect(widget(page)).toHaveAttribute("site", LIMITED.name);
  await expect(widget(page).getByRole("heading", { name: LIMITED.heading })).toBeVisible();
  await expect(widget(page).getByText(FIRST.intro ?? "")).toHaveCount(0);
  await expect(page.locator("#pp-heading")).toHaveText(LIMITED.name);
  await expect(page).toHaveTitle(LIMITED.name);
  await expect(page).toHaveURL(`${stack().portalOrigin}/portal/?site=${LIMITED.name}`);
  await expect(siteSelect(page)).toHaveValue(LIMITED.name);
});

test("확인한 사이트에서 확인한 다른 사이트로 바꾸면 앞 대화가 없고 정보 글이 보인다", async ({
  page,
}) => {
  const before = "before-switch";
  await acknowledge(page, LIMITED);
  await acknowledge(page, FIRST);
  await ask(page, before);
  await expect(echoed(page, before)).toBeVisible();

  await chooseSite(page, LIMITED);

  // 위젯이 저장한 대화를 되돌릴 차례를 마친 뒤(입력창이 켜진 뒤)에도 앞 사이트의 대화가 보이지 않는다.
  await expect(field(page)).toBeEnabled();
  await expect(echoed(page, before)).toHaveCount(0);
  await expect(gate(page)).toBeHidden();
  await expect(note(page)).toBeVisible();
});

test("확인한 사이트에서 확인하지 않은 사이트로 바꾸면 덮개가 서고 입력창이 막힌다", async ({
  page,
}) => {
  await acknowledge(page, FIRST);

  await chooseSite(page, LIMITED);

  await expect(gate(page)).toBeVisible();
  await expect(field(page)).toBeDisabled();
  await expect(note(page)).toBeVisible();
});

test("사이트를 바꾼 뒤 위젯의 단추를 처음 누르면 그 누름이 단추에 닿는다", async ({ page }) => {
  await acknowledge(page, FIRST);
  await chooseSite(page, LIMITED);
  await expect(note(page)).toBeVisible();

  // 누르는 순간에 정보 글이 거둬져 위젯이 밀려 올라가면, 손을 떼는 자리에 단추가 없어 누름이 사라진다.
  await acknowledgeButton(page).click();

  await expect(gate(page)).toBeHidden();
  await expect(field(page)).toBeEnabled();
  await expect(page.locator("#pp-switched")).toBeEmpty();
});

test("사이트를 바꾼 뒤의 정보 글은 role status 이고 다음 사이트 바꾸기에 거둬졌다 다시 선다", async ({
  page,
}) => {
  await acknowledge(page, LIMITED);
  await acknowledge(page, FIRST);
  await expect(page.locator("#pp-switched")).toHaveAttribute("role", "status");
  await expect(note(page)).toHaveCount(0);

  await chooseSite(page, LIMITED);
  await expect(note(page)).toBeVisible();
  await page
    .locator("#pp-switched > *")
    .first()
    .evaluate((line) => {
      line.setAttribute("data-seen", "first-switch");
    });

  // 다음 사이트 바꾸기는 있던 글을 거두고 새 글을 세운다(화면 읽기 프로그램이 새 글로 읽는다).
  await chooseSite(page, FIRST);
  await expect(note(page)).toBeVisible();
  await expect(page.locator("#pp-switched > [data-seen]")).toHaveCount(0);
});

test("사람이 위젯을 누르면 정보 글이 거둬진다", async ({ page }) => {
  await acknowledge(page, LIMITED);
  await acknowledge(page, FIRST);
  await chooseSite(page, LIMITED);
  await expect(note(page)).toBeVisible();
  await expect(field(page)).toBeEnabled();

  await field(page).click();

  await expect(page.locator("#pp-switched")).toBeEmpty();
});

test("사람이 위젯에서 키를 누르면 정보 글이 거둬진다", async ({ page }) => {
  await acknowledge(page, LIMITED);
  await acknowledge(page, FIRST);
  await chooseSite(page, LIMITED);
  await expect(note(page)).toBeVisible();
  await expect(field(page)).toBeEnabled();

  await field(page).focus();
  await page.keyboard.press("a");

  await expect(page.locator("#pp-switched")).toBeEmpty();
});

test("사이트를 바꾼 뒤 위젯이 저장한 대화를 되돌리려고 토큰을 불러도 정보 글은 거두지 않는다", async ({
  page,
}) => {
  await acknowledge(page, LIMITED);
  await acknowledge(page, FIRST);
  await ask(page, "restore-token");
  await expect(echoed(page, "restore-token")).toBeVisible();
  const issued = page.waitForResponse(
    (response) =>
      response.url() === endpoint(LIMITED, "token") && response.request().method() === "POST",
  );

  await chooseSite(page, LIMITED);

  // 저장한 대화가 있어 위젯은 붙자마자 토큰을 받아 묶음을 견준다. 사람이 만진 것이 아니다.
  expect((await issued).status()).toBe(200);
  await expect(field(page)).toBeEnabled();
  await expect(note(page)).toBeVisible();
});

test("돌아온 신호로 토큰을 새로 받아도 정보 글은 거두지 않는다", async ({ page }) => {
  await acknowledge(page, LIMITED);
  await acknowledge(page, FIRST);
  await chooseSite(page, LIMITED);
  await expect(note(page)).toBeVisible();
  await expect(field(page)).toBeEnabled();
  const asked = page.waitForResponse(
    (response) =>
      response.url() === endpoint(LIMITED, "token") && response.request().method() === "POST",
  );

  // 다른 창에서 로그인하고 돌아온 때와 같은 신호다. 위젯은 이 신호마다 토큰을 새로 묻는다. 사람이 위젯을 만진 것이 아니다.
  await page.evaluate(() => {
    window.dispatchEvent(new Event("focus"));
  });

  expect((await asked).status()).toBe(200);
  await expect(note(page)).toBeVisible();
});

test("쿠키를 잃어 저장한 대화만 남은 브라우저가 다시 확인하면 입력창이 열려 질문에 답이 선다", async ({
  page,
}) => {
  await acknowledge(page, FIRST);
  await ask(page, "before-cookie-loss");
  await expect(echoed(page, "before-cookie-loss")).toBeVisible();

  // 덮개 뒤에 숨은 위젯이 저장한 대화를 되돌리려고 토큰을 받다 확인이 필요하다는 답을 받는다. 확인한 뒤에도 입력창이 막히면 안 된다.
  // 익명 식별자 쿠키만 지운다. 로그인 쿠키까지 지우면 문으로 나간다.
  await page.context().clearCookies({ name: "portal_anon" });
  await page.reload();
  await expect(gate(page)).toBeVisible();
  await acknowledgeButton(page).click();

  await expect(field(page)).toBeEnabled();
  await ask(page, "after-ack");
  await expect(echoed(page, "after-ack")).toBeVisible();
});

// ---- 늦게 오는 답 ------------------------------------------------------------------------------------------------

test("앞 사이트의 늦게 온 확인 기록은 지금 화면을 덮지 못하고 포커스를 옮기지 못한다", async ({
  page,
}) => {
  let release = (): void => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(endpoint(FIRST, "acknowledgement"), async (route: Route) => {
    if (route.request().method() === "POST") {
      await held;
    }
    await route.continue();
  });
  await open(page, FIRST);
  const recorded = page.waitForResponse(
    (response) =>
      response.url() === endpoint(FIRST, "acknowledgement") &&
      response.request().method() === "POST",
  );
  await acknowledgeButton(page).click();
  await chooseSite(page, LIMITED);
  await expect(gate(page)).toBeVisible();

  release();
  expect((await recorded).status()).toBe(204);
  await settle(page);

  // 앞 사이트가 확인을 늦게 기록해도 지금 화면은 확인하지 않은 둘째 사이트의 덮개다.
  await expect(gate(page)).toBeVisible();
  await expect(field(page)).toBeDisabled();
  await expect(widget(page)).toHaveAttribute("site", LIMITED.name);
  await expect(widget(page)).toHaveCount(1);
});

// ---- 신원 확인 방식별 모습 -------------------------------------------------------------------------------------

test("로그인 사이트는 위젯이 로그인 전 화면을 그리고 페이지의 알림도 덮개도 없다", async ({
  page,
}) => {
  await open(page, GATED);

  await expect(widget(page).getByRole("button", { name: LOGIN_BUTTON })).toBeVisible();
  await expect(widget(page)).toHaveAttribute("site", GATED.name);
  await expect(field(page)).toHaveCount(0);
  await expect(gate(page)).toBeHidden();
  await expect(page.locator("#pp-login")).toHaveCount(0);
});

test("로그인하지 않은 로그인 사이트의 위젯은 토큰만 묻고 확인 끝점은 부르지 않는다", async ({
  page,
}) => {
  const asked: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/portal/sites/")) {
      asked.push(request.url());
    }
  });

  await open(page, GATED);
  await expect(widget(page).getByRole("button", { name: LOGIN_BUTTON })).toBeVisible();
  await settle(page);

  expect(asked).toContain(endpoint(GATED, "token"));
  expect(asked).not.toContain(endpoint(GATED, "acknowledgement"));
});

test("익명 사이트에서 로그인 사이트로 바꾸면 새 위젯이 로그인 전 화면으로 서고 다시 바꾸면 익명 위젯이 선다", async ({
  page,
}) => {
  await acknowledge(page, FIRST);

  await chooseSite(page, GATED);
  await expect(widget(page)).toHaveAttribute("site", GATED.name);
  await expect(widget(page)).toHaveCount(1);
  await expect(widget(page).getByRole("button", { name: LOGIN_BUTTON })).toBeVisible();
  await expect(field(page)).toHaveCount(0);
  await expect(note(page)).toBeVisible();

  await chooseSite(page, FIRST);
  await expect(widget(page).getByRole("button", { name: LOGIN_BUTTON })).toHaveCount(0);
  await expect(field(page)).toBeVisible();
  await expect(widget(page)).toHaveCount(1);
});

test("둘 다 사이트는 익명 흐름으로 열리고 로그인 단추는 위젯에만 있다. 페이지에는 로그인 단추 줄이 없다", async ({
  page,
}) => {
  await open(page, EITHER);

  await expect(gate(page)).toBeVisible();
  await acknowledgeButton(page).click();
  await expect(field(page)).toBeEnabled();
  await expect(widget(page).getByRole("button", { name: LOGIN_BUTTON })).toHaveCount(1);
  await expect(page.getByRole("button", { name: LOGIN_BUTTON })).toHaveCount(1);

  // 로그인 주소가 없는 사이트로 바꾸면 위젯이 새로 서고 단추가 없다. 로그인만 되는 사이트의 단추도 위젯 안의 하나뿐이다.
  await chooseSite(page, FIRST);
  await expect(gate(page)).toBeVisible();
  await expect(page.getByRole("button", { name: LOGIN_BUTTON })).toHaveCount(0);
  await chooseSite(page, GATED);
  await expect(widget(page).getByRole("button", { name: LOGIN_BUTTON })).toHaveCount(1);
  await expect(page.getByRole("button", { name: LOGIN_BUTTON })).toHaveCount(1);
});

// ---- 위젯의 설정 메뉴와 보고서 링크 ------------------------------------------------------------------------------

test("위젯 설정의 모드가 다크인 사이트의 스위치는 켜져 있고 켜고 끄면 위젯의 모드만 바뀐다", async ({
  page,
}) => {
  await acknowledge(page, FIRST);
  const root = page.locator("html");
  await expect(widget(page)).toHaveAttribute("data-mode", "dark");
  await settingsButton(page).click();
  await expect(darkSwitch(page)).toBeChecked();

  await darkSwitch(page).click();

  await expect(darkSwitch(page)).not.toBeChecked();
  await expect(widget(page)).toHaveAttribute("data-mode", "light");
  // 페이지의 뿌리는 모드 속성이 없고 기기 설정을 따른다.
  await expect(root).not.toHaveAttribute("data-mode", /.*/u);

  await darkSwitch(page).click();
  await expect(widget(page)).toHaveAttribute("data-mode", "dark");
});

test("모드를 적지 않은 사이트의 스위치는 기기 설정에서 시작하고 어두운 기기에서는 켜진 채 시작한다", async ({
  page,
}) => {
  await open(page, LIMITED);
  await settingsButton(page).click();
  await expect(darkSwitch(page)).not.toBeChecked();

  await page.emulateMedia({ colorScheme: "dark" });
  await open(page, LIMITED);
  await settingsButton(page).click();

  await expect(darkSwitch(page)).toBeChecked();
});

test("보고서 주소를 적은 사이트에는 새 탭으로 열리는 링크가 있고 적지 않은 사이트에는 없다", async ({
  page,
}) => {
  await open(page, FIRST);
  await expect(reportLink(page)).toHaveAttribute("href", FIRST_REPORT);
  await expect(reportLink(page)).toHaveAttribute("target", "_blank");
  await expect(reportLink(page)).toHaveAttribute("rel", /noopener/u);
  // 바깥 링크 아이콘은 꾸밈이라 링크의 이름에 들지 않는다.
  await expect(reportLink(page).locator("svg")).toHaveAttribute("aria-hidden", "true");

  await chooseSite(page, LIMITED);
  await expect(reportLink(page)).toHaveCount(0);

  await chooseSite(page, EITHER);
  await expect(reportLink(page)).toHaveAttribute("href", EITHER_REPORT);

  await chooseSite(page, GATED);
  await expect(reportLink(page)).toHaveCount(0);
});

test("읽는 차례는 셀렉트, 위젯의 설정과 새 대화, 입력창, 고지 전문 단추, 보고서 링크다", async ({
  page,
}) => {
  await acknowledge(page, FIRST);
  await page.reload();
  await expect(field(page)).toBeEnabled();

  await page.keyboard.press("Tab");
  await expect(siteSelect(page)).toBeFocused();
  await page.keyboard.press("Tab");
  // 위젯의 위쪽 띠에는 설정 단추가 새 대화 앞에 선다. 페이지에는 따로 다크 모드 스위치가 없다.
  await expect(settingsButton(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "새 대화" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(field(page)).toBeFocused();
  // 빈 입력창이면 보내기가 쓸 수 없음이라 다음 Tab 이 위젯의 고지 줄로 간다.
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "고지 전문" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(reportLink(page)).toBeFocused();
});

// ---- 사이트 하나 ----------------------------------------------------------------------------------------------

test("위젯 관리 서버에 사이트를 하나만 담았으면 셀렉트도 라벨 사이트도 보이지 않는다", async ({
  page,
}) => {
  await page.goto(`${stack().secondOrigin}/portal/`);

  // 스크립트가 돌아 사이트를 골랐는지 먼저 본다. 그래야 "안 보인다"가 스크립트가 돌기 전의 빈 화면이 아니다.
  // 위쪽 띠는 들어온 뒤에 늘 있어 라벨과 셀렉트는 문서에 남고, 사이트가 하나면 숨겨 둔다.
  await expect(page.locator("#pp-heading")).toHaveText(FIRST.name);
  await expect(page).toHaveTitle(FIRST.name);
  await expect(page.locator("#pp-band")).toBeVisible();
  await expect(page.getByText("사이트", { exact: true })).toBeHidden();
  await expect(page.locator("select")).toBeHidden();
});
