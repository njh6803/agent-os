// 위젯 관리 화면 앱의 중계(portal-admin 티켓 03). 앱은 `/operator/` 아래만 위젯 관리 서버로 넘기고, 그 밖의 길은 위젯 관리 서버에
// 닿지 않은 채 404 다. 로그인 쿠키와 요청 출처 머리는 고치지 않고 전해지며, 갱신의 `Set-Cookie` 두 줄은 브라우저의 쿠키가 된다.
//
// 로그인은 Agent OS(`serve`)에 직접 하고 받은 쿠키 둘을 브라우저 문맥에 더한다(`loginOperator`). 쿠키는 앱과 같은 이름(`127.0.0.1`)에
// 더하므로 앱의 포트와 상관없이 같은 호스트의 요청에 실린다.

import { loginOperator } from "@agent-os/e2e-stack";
import { type BrowserContext, expect, test } from "@playwright/test";
import { stack } from "./env.ts";

/** 계정으로 로그인해 그 쿠키 둘을 브라우저 문맥에 더한다. */
async function signIn(context: BrowserContext): Promise<void> {
  const { appUrl, serveUrl, accountName, accountPassword } = stack();
  const cookies = await loginOperator(serveUrl, accountName, accountPassword);
  // `url` 로 주면 Chromium 이 http 주소의 `Secure` 쿠키를 거부한다. 이름(호스트)과 경로로 준다. 쿠키는 포트를 가리지 않는다.
  const { hostname } = new URL(appUrl);
  await context.addCookies(
    cookies.map(({ name, value }) => ({
      name,
      value,
      domain: hostname,
      path: "/",
      httpOnly: true,
      secure: true,
      sameSite: "Strict" as const,
    })),
  );
}

/** 문맥이 든 로그인 쿠키 둘의 값을 이름순으로 준다. */
async function loginCookieValues(context: BrowserContext): Promise<Record<string, string>> {
  const found = (await context.cookies()).filter(({ name }) => name.startsWith("__Host-aos_"));
  return Object.fromEntries(found.map(({ name, value }) => [name, value]));
}

test("로그인한 브라우저로 앱을 열면 사이트 화면으로 넘어가 틀과 계정 이름이 보인다", async ({
  page,
  context,
}) => {
  const { appUrl, accountName } = stack();
  await signIn(context);

  await page.goto(appUrl);

  await expect(page).toHaveURL(`${appUrl}/sites`);
  const nav = page.getByRole("navigation", { name: "위젯 관리 화면" });
  await expect(nav.getByRole("link", { name: "사이트" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: new RegExp(accountName) })).toBeVisible();
  await expect(page.getByRole("heading", { name: "로그인이 필요하다" })).toHaveCount(0);
});

test("로그인한 브라우저의 사이트 목록에 등록된 사이트가 서고 그 이름은 사이트 화면으로 간다", async ({
  page,
  context,
}) => {
  const { appUrl, site } = stack();
  await signIn(context);

  await page.goto(`${appUrl}/sites`);

  // 실제 위젯 관리 서버가 `/operator/sites` 로 답한 줄이 화면의 표나 카드에 선다(어느 쪽이 보이는지는 창 폭이 가른다).
  const link = page.getByRole("link", { name: site, exact: true });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href", `/sites/${site}`);
  await expect(page.getByRole("heading", { name: "등록된 사이트가 없다" })).toHaveCount(0);
  // 빈 `alert` 하나는 Next 가 모든 쪽에 두는 경로 안내 요소라 역할이 아니라 이 화면의 실패 알림 글로 본다.
  await expect(page.getByText("사이트 목록을 읽지 못했다")).toHaveCount(0);
});

test("로그인하지 않은 브라우저로 열면 그 주소에서 로그인이 필요하다는 화면이 선다", async ({
  page,
}) => {
  const { appUrl, accountName } = stack();

  await page.goto(`${appUrl}/sites/e2e-site`);

  await expect(page.getByRole("heading", { name: "로그인이 필요하다" })).toBeVisible();
  // 다른 주소로 옮기지 않는다. 로그인한 뒤 이 탭으로 돌아오면 열려던 화면이 열려야 한다.
  await expect(page).toHaveURL(`${appUrl}/sites/e2e-site`);
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /관리 화면에서 로그인/ })).toHaveAttribute(
    "target",
    "_blank",
  );
  await expect(page.getByText(accountName, { exact: true })).toHaveCount(0);
});

test("로그인이 필요하다는 화면에서 다른 탭이 로그인한 뒤 다시 확인하면 새로 고치지 않아도 열려던 화면이 선다", async ({
  page,
  context,
}) => {
  const { appUrl, accountName } = stack();
  await page.goto(`${appUrl}/sites/e2e-site`);
  await expect(page.getByRole("heading", { name: "로그인이 필요하다" })).toBeVisible();

  // 관리 화면의 탭에서 로그인한 것을 흉내 낸다. 쿠키는 문맥 전체가 나눈다.
  await signIn(context);
  await page.getByRole("button", { name: "다시 확인" }).click();

  await expect(page.getByRole("heading", { name: "e2e-site" })).toBeVisible();
  await expect(page).toHaveURL(`${appUrl}/sites/e2e-site`);
  await expect(page.getByRole("button", { name: new RegExp(accountName) })).toBeVisible();
});

test("짧은 로그인이 끝났어도 갱신이 이어 주어 로그인이 필요하다는 화면은 서지 않는다", async ({
  page,
  context,
}) => {
  const { appUrl, accountName } = stack();
  await signIn(context);
  // 접근 쿠키만 없애 짧은 로그인이 끝난 모양을 만든다. 갱신 쿠키는 남는다.
  await context.clearCookies({ name: "__Host-aos_at" });
  const refreshes: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/operator/refresh") {
      refreshes.push(request.method());
    }
  });

  await page.goto(`${appUrl}/sites`);

  await expect(page.getByRole("button", { name: new RegExp(accountName) })).toBeVisible();
  await expect(page.getByRole("heading", { name: "로그인이 필요하다" })).toHaveCount(0);
  expect(refreshes).toEqual(["POST"]);
});

test("`/operator/` 아래는 위젯 관리 서버로 넘어가 답이 그대로 온다", async ({ request }) => {
  const { appUrl } = stack();

  // 로그인 쿠키도 요청 출처 머리도 없는 프로그램의 요청. 서버의 답(로그인하지 않았다)이 중계를 지나 그대로 온다.
  const response = await request.get(`${appUrl}/operator/me`);

  expect(response.status()).toBe(401);
  expect(await response.json()).toMatchObject({ code: "unauthorized" });
});

test("`/operator/` 밖의 길은 위젯 관리 서버에 닿지 않은 채 404 다", async ({ request }) => {
  const { appUrl, widgetAdminUrl, site } = stack();

  // 위젯 관리 서버가 직접 답하는 길 둘을 먼저 본다. 그래야 아래의 404 가 "그 길이 서버에 없어서"가 아니다.
  expect((await request.get(`${widgetAdminUrl}/widget-settings/${site}`)).status()).toBe(200);
  expect((await request.get(`${widgetAdminUrl}/health`)).status()).toBe(200);

  const settings = await request.get(`${appUrl}/widget-settings/${site}`);
  expect(settings.status()).toBe(404);
  // 위젯 설정이 실리지 않았다.
  expect(await settings.text()).not.toContain("e2e 사이트");
  expect((await request.get(`${appUrl}/health`)).status()).toBe(404);
  const internal = await request.get(`${appUrl}/internal/anything`);
  expect(internal.status()).toBe(404);
  // 그 404 는 앱이 낸 것이다. 위젯 관리 서버의 오류 봉투(JSON, `code` 칸)가 아니다.
  expect(internal.headers()["content-type"] ?? "").not.toContain("application/json");
  expect(await internal.text()).not.toContain('"code"');
});

test("로그인한 브라우저의 갱신 요청은 중계를 지나 쿠키 둘의 값을 바꾼다", async ({
  page,
  context,
}) => {
  const { appUrl } = stack();
  await signIn(context);
  await page.goto(appUrl);
  const before = await loginCookieValues(context);
  expect(Object.keys(before).toSorted()).toEqual(["__Host-aos_at", "__Host-aos_rt"]);
  // 짧은 JWT 의 발급 시각(`iat`)은 초 단위다. 로그인한 같은 초에 갱신하면 새로 발급해도 값이 같다. 수명이 끝나기를 기다리지는
  // 않고 초가 바뀔 만큼만 기다린다.
  await page.waitForTimeout(1100);

  // 같은 출처의 폼 제출이라 브라우저가 `Sec-Fetch-Site: same-origin` 과 쿠키를 스스로 싣는다. 응답이 204 라 페이지는 그대로다.
  const [response] = await Promise.all([
    page.waitForResponse((reply) => new URL(reply.url()).pathname === "/operator/refresh"),
    page.evaluate(() => {
      const form = document.createElement("form");
      form.method = "post";
      form.action = "/operator/refresh";
      document.body.append(form);
      form.submit();
    }),
  ]);

  expect(response.status()).toBe(204);
  // 응답의 `Set-Cookie` 줄이 줄마다 온다(두 줄).
  const lines = (await response.headersArray()).filter(
    ({ name }) => name.toLowerCase() === "set-cookie",
  );
  expect(lines).toHaveLength(2);
  const after = await loginCookieValues(context);
  // 갱신이 쿠키를 지워도 `undefined` 는 이전 값과 다르다. 먼저 둘이 남아 있는지 본다.
  expect(Object.keys(after).toSorted()).toEqual(["__Host-aos_at", "__Host-aos_rt"]);
  expect(after["__Host-aos_at"]).not.toBe(before["__Host-aos_at"]);
  expect(after["__Host-aos_rt"]).not.toBe(before["__Host-aos_rt"]);
});
