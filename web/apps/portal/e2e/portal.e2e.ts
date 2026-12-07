// 위젯 미리보기 페이지 e2e 의 사례(pilot-portal 티켓 06 의 몫, widget-login-state 티켓 12 에서 고침). 준비가 띄운 실제 위젯
// 미리보기 페이지와 위젯을 실제 브라우저로 연다. 페이지는 위젯에 사이트 이름만 넘기고, 제목과 소개 글과 테마와 모드와 고지는
// 위젯이 위젯 관리 서버에서 받은 위젯 설정으로 그린다.

import { expect, test } from "@playwright/test";
import { stack } from "./env.ts";
import { SITES } from "./sites.ts";

const [FIRST, SECOND] = SITES;
if (FIRST === undefined || SECOND === undefined) {
  throw new Error("e2e 사이트가 둘보다 적다");
}
// 위젯 설정이 정하던 속성들. 이제 페이지는 `site` 하나만 넘긴다.
const REMOVED_ATTRIBUTES = ["agent", "heading", "intro", "theme", "mode"];
const DEFAULT_THEME = "nokcheong";

test("페이지에 CSP 위반이 없고 본문의 글꼴 변수가 토큰 값으로 풀린다", async ({ page }) => {
  const messages: string[] = [];
  page.on("console", (message) => {
    messages.push(message.text());
  });
  const failures: string[] = [];
  page.on("requestfailed", (request) => {
    failures.push(request.url());
  });

  await page.goto(`${stack().portalOrigin}/portal/`);
  await page.evaluate(() => document.fonts.ready);

  expect(messages.filter((text) => text.includes("Content Security Policy"))).toEqual([]);
  expect(failures).toEqual([]);
  const resolved = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    return {
      sans: root.getPropertyValue("--sans").trim(),
      body: getComputedStyle(document.body).fontFamily,
    };
  });
  // 토큰 CSS 가 실려 `--sans` 가 풀리고, 본문이 그 글꼴 묶음을 쓴다.
  expect(resolved.sans).toContain("Noto Sans KR");
  expect(resolved.body).toContain("Noto Sans KR");
});

test("위젯 요소에는 사이트 이름만 속성으로 넘기고 제목과 소개 글은 위젯이 위젯 설정으로 그린다", async ({
  page,
}) => {
  await page.goto(`${stack().portalOrigin}/portal/`);

  const widget = page.locator("agent-os-widget");
  await expect(widget).toHaveAttribute("site", FIRST.name);
  for (const name of REMOVED_ATTRIBUTES) {
    await expect(widget).not.toHaveAttribute(name, /.*/u);
  }
  // 위젯 설정의 제목과 소개 글을 위젯이 그린다.
  await expect(widget.getByRole("heading", { name: FIRST.heading })).toBeVisible();
  await expect(widget.getByText(FIRST.intro ?? "")).toBeVisible();
  // 위젯 설정의 모드(다크)를 위젯 요소가 따른다.
  await expect(widget).toHaveAttribute("data-mode", FIRST.mode ?? "");
});

test("페이지 제목과 큰 제목은 사이트 이름이고 기본 테마이며 스크립트가 고른 사이트를 주소에 적는다", async ({
  page,
}) => {
  await page.goto(`${stack().portalOrigin}/portal/`);

  await expect(page).toHaveTitle(FIRST.name);
  // 위젯의 머리글도 h1 이라 페이지 쪽 것을 id 로 짚는다.
  await expect(page.locator("#pp-heading")).toHaveText(FIRST.name);
  await expect(page.locator("html")).toHaveAttribute("data-theme", DEFAULT_THEME);
  await expect(page).toHaveURL(`${stack().portalOrigin}/portal/?site=${FIRST.name}`);
});

test("?site= 로 열면 그 사이트가 골라지고 페이지 제목이 그 사이트의 이름이며 테마는 위젯 설정이 아니라 기본이다", async ({
  page,
}) => {
  await page.goto(`${stack().portalOrigin}/portal/?site=${SECOND.name}`);

  const widget = page.locator("agent-os-widget");
  await expect(widget).toHaveAttribute("site", SECOND.name);
  await expect(widget.getByRole("heading", { name: SECOND.heading })).toBeVisible();
  await expect(page).toHaveTitle(SECOND.name);
  // 둘째 사이트의 위젯 설정 테마(건청)는 위젯이 쓰고, 페이지는 기본 테마다.
  await expect(page.locator("html")).toHaveAttribute("data-theme", DEFAULT_THEME);
});

test("페이지 배경은 기기 설정을 따르고 위젯의 모드와 무관하다", async ({ page }) => {
  const background = async (): Promise<string> =>
    page.evaluate(() => getComputedStyle(document.body).backgroundColor);

  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(`${stack().portalOrigin}/portal/`);
  const light = await background();
  await page.emulateMedia({ colorScheme: "dark" });
  const dark = await background();

  // 첫 사이트의 위젯 설정이 다크 모드여도 페이지의 뿌리에는 모드 속성이 없고, 기기 설정만 배경을 가른다.
  await expect(page.locator("html")).not.toHaveAttribute("data-mode", /.*/u);
  expect(dark).not.toBe(light);
});

test("루트로 들어오면 질의를 지킨 채 위젯 미리보기 페이지로 넘어간다", async ({ page }) => {
  await page.goto(`${stack().portalOrigin}/?site=${SECOND.name}`);

  await expect(page).toHaveURL(`${stack().portalOrigin}/portal/?site=${SECOND.name}`);
  await expect(page).toHaveTitle(SECOND.name);
});
