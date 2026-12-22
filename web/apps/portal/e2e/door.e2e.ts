// 위젯 테스트 페이지 e2e 의 운영자 문 사례(portal-admin 티켓 13). 위젯 테스트 페이지는 운영자로 로그인한 브라우저에만 열린다.
// 들어오지 않은 브라우저에는 문만 보이고(가), 들어와 있다가 로그인이 끊기면 "로그인이 끝났다"(나), Agent OS 가 답하지 않으면
// "확인하지 못했다"(다)가 보인다. 로그인 시간이 끝나는 일은 페이지 스크립트가 갱신을 한 번 불러 이어 가는데, 서버는 스스로 갱신하지
// 않으므로 그 길은 이 파일이 끝점의 답을 가로채 만든다(`page.route`). 갱신 끝점의 Set-Cookie 를 브라우저가 쿠키로 받는지는 서버
// 시험(`server/handler.test.ts`)과 위젯 관리 화면 e2e 가 본다. 여기서는 갱신 요청의 수와 다시 보내는 요청의 수를 센다.

import type { Page, Route } from "@playwright/test";
import { stack } from "./env.ts";
import { cookieHeader, expect, signIn, signInCookies, test } from "./fixtures.ts";
import { COVER_TITLE, SITES } from "./sites.ts";

const [FIRST] = SITES;
if (FIRST === undefined) {
  throw new Error("e2e 사이트가 비었다");
}

const SIGNED_OUT = { status: "signed-out" };
const UNVERIFIED = { status: "unverified" };

function url(path: string): string {
  return `${stack().portalOrigin}${path}`;
}

/** 브라우저 밖의 요청은 `*.localhost` 이름을 풀지 못해 같은 포트의 루프백 주소로 보낸다(중계는 호스트 이름을 보지 않는다). */
function loopback(path: string): string {
  return url(path).replace("portal.localhost", "127.0.0.1");
}

/** 설정에 `admin_url` 을 적지 않았을 때의 기본값. 공개 출처의 호스트에 8443 이다. */
function defaultAdminUrl(): string {
  const { protocol, hostname } = new URL(stack().portalOrigin);
  return `${protocol}//${hostname}:8443`;
}

function door(page: Page) {
  return {
    root: page.locator("#pp-door"),
    expired: page.locator("#pp-door-expired"),
    signin: page.locator("#pp-door-signin"),
    unverified: page.locator("#pp-door-unverified"),
    login: page.locator("#pp-door-login"),
    recheck: page.locator("#pp-door-recheck"),
    recheckUnverified: page.locator("#pp-door-recheck-unverified"),
  };
}

function json(route: Route, status: number, body: unknown): Promise<void> {
  return route.fulfill({
    status,
    contentType: "application/json",
    headers: { "Cache-Control": "no-store" },
    body: JSON.stringify(body),
  });
}

/** 그 경로의 요청 수를 센다. 센 뒤 처리기가 정한 대로 답하고, 처리기를 주지 않으면 서버로 그대로 보낸다. */
async function watch(
  page: Page,
  path: string,
  answer: (route: Route, count: number) => Promise<void> = (route) => route.continue(),
): Promise<{ readonly count: () => number }> {
  let count = 0;
  await page.route(url(path), async (route) => {
    count += 1;
    await answer(route, count);
  });
  return { count: () => count };
}

// ---- 들어오지 않은 브라우저 ----------------------------------------------------------------------------------------

test.describe("들어오지 않은 브라우저", () => {
  test.use({ signedIn: false });

  test("문만 보이고 사이트와 위젯과 위쪽 띠는 보이지 않으며 페이지에 사이트의 값이 실리지 않는다", async ({
    page,
  }) => {
    await page.goto(url("/portal/"));

    const gate = door(page);
    await expect(gate.root).toBeVisible();
    await expect(gate.signin).toBeVisible();
    await expect(gate.expired).toBeHidden();
    await expect(gate.unverified).toBeHidden();
    await expect(page.getByRole("heading", { name: "위젯 테스트 페이지" })).toBeVisible();
    await expect(page.locator("#pp-band")).toBeHidden();
    await expect(page.locator("#pp-tester")).toBeHidden();
    await expect(page.locator("agent-os-widget")).toHaveCount(0);
    await expect(page).toHaveTitle("위젯 테스트 페이지");
    const html = await page.content();
    for (const site of SITES) {
      expect(html, site.name).not.toContain(`"${site.name}"`);
    }
    expect(html).not.toContain("report.example");
  });

  test("관리 화면에서 로그인 링크는 관리 화면 주소를 새 탭으로 연다", async ({ page }) => {
    await page.goto(url("/portal/"));

    const { login } = door(page);
    await expect(login).toHaveAttribute("href", defaultAdminUrl());
    await expect(login).toHaveAttribute("target", "_blank");
    await expect(login).toHaveAttribute("rel", /noopener/u);
  });

  test("들어온 사람 끝점은 들어오지 않았다고 답하고 갱신도 거절하며 사이트 이름을 싣지 않는다", async ({
    request,
  }) => {
    const me = await request.get(loopback("/portal/me"));
    const refresh = await request.post(loopback("/portal/refresh"));

    expect(me.status()).toBe(401);
    expect(await me.json()).toEqual(SIGNED_OUT);
    expect(refresh.status()).toBe(401);
    expect(await refresh.json()).toEqual(SIGNED_OUT);
    for (const site of SITES) {
      expect(await me.text(), site.name).not.toContain(site.name);
    }
  });

  test("다른 탭에서 로그인한 뒤 다시 확인을 누르면 사이트 화면이 열리고 운영자 이름이 보인다", async ({
    page,
    context,
  }) => {
    await page.goto(url("/portal/"));
    await expect(door(page).root).toBeVisible();

    await signIn(context);
    await door(page).recheck.click();

    await expect(page.locator("#pp-tester")).toBeVisible();
    await expect(door(page).root).toBeHidden();
    await expect(page.locator("#pp-operator-name")).toHaveText(stack().accountName);
    await expect(page.locator("agent-os-widget")).toHaveAttribute("site", FIRST.name);
  });

  test("탭이 다시 보일 때도 들어온 사람을 다시 물어 사이트 화면이 열린다", async ({
    page,
    context,
  }) => {
    await page.goto(url("/portal/"));
    await expect(door(page).root).toBeVisible();

    await signIn(context);
    await page.evaluate(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    await expect(page.locator("#pp-tester")).toBeVisible();
    await expect(door(page).root).toBeHidden();
  });

  test("들어와 본 적이 없으면 갱신을 한 번 불러 보고 거절되면 알림 없이 문을 보인다", async ({
    page,
  }) => {
    const refresh = await watch(page, "/portal/refresh");

    await page.goto(url("/portal/"));

    await expect(door(page).signin).toBeVisible();
    await expect(door(page).expired).toBeHidden();
    expect(refresh.count()).toBe(1);
  });
});

// ---- 들어온 브라우저 -----------------------------------------------------------------------------------------------

test("들어온 브라우저는 사이트 화면과 위쪽 띠의 운영자 이름이 보이고 문은 보이지 않는다", async ({
  page,
}) => {
  await page.goto(url("/portal/"));

  await expect(page.locator("#pp-tester")).toBeVisible();
  await expect(page.locator("#pp-band")).toBeVisible();
  await expect(door(page).root).toBeHidden();
  await expect(page.locator("#pp-operator")).toContainText(`운영자 ${stack().accountName}`);
  // 사이트가 둘 이상이라 셀렉트가 보이고 그 사이트들이 든다.
  await expect(page.locator("#pp-site-group")).toBeVisible();
  await expect(page.locator("#pp-site option")).toHaveCount(SITES.length);
});

test("들어온 사람 끝점은 계정 이름과 사이트 목록만 답한다", async ({ request }) => {
  // 브라우저 밖의 요청이라 로그인 쿠키를 머리로 직접 싣는다.
  const me = await request.get(loopback("/portal/me"), {
    headers: { cookie: cookieHeader(await signInCookies()) },
  });

  expect(me.status()).toBe(200);
  const text = await me.text();
  expect(JSON.parse(text)).toMatchObject({ name: stack().accountName });
  for (const site of SITES) {
    expect(text, site.name).toContain(`"${site.name}"`);
  }
  for (const hidden of ["issuer", "audience", "private", "public_key"]) {
    expect(text, hidden).not.toContain(hidden);
  }
});

test("Agent OS 가 답하지 않으면 확인하지 못했다는 문이 보이고, 다시 확인하면 사이트 화면이 열린다", async ({
  page,
}) => {
  await page.route(url("/portal/me"), (route) => json(route, 503, UNVERIFIED));

  await page.goto(url("/portal/"));

  const gate = door(page);
  await expect(gate.unverified).toBeVisible();
  await expect(gate.unverified).toContainText("확인하지 못했다");
  await expect(gate.signin).toBeHidden();
  await expect(page.locator("#pp-tester")).toBeHidden();

  await page.unroute(url("/portal/me"));
  await gate.recheckUnverified.click();

  await expect(page.locator("#pp-tester")).toBeVisible();
  await expect(gate.root).toBeHidden();
});

test("로그인 시간이 끝나 갱신도 거절되면 로그인이 끝났다는 알림과 문이 보이고 앞 화면의 위젯이 지워진다", async ({
  page,
}) => {
  const refresh = await watch(page, "/portal/refresh", (route) => json(route, 401, SIGNED_OUT));
  await watch(page, "/portal/sites/first/token", (route) => json(route, 401, SIGNED_OUT));

  await page.goto(url("/portal/"));

  const gate = door(page);
  await expect(gate.expired).toBeVisible();
  await expect(gate.signin).toBeVisible();
  await expect(page.locator("#pp-tester")).toBeHidden();
  await expect(page.locator("#pp-band")).toBeHidden();
  await expect(page.locator("agent-os-widget")).toHaveCount(0);
  expect(refresh.count()).toBe(1);

  // 가로챈 길을 풀고 다시 확인하면 들어온 브라우저라 사이트 화면이 다시 열린다.
  await page.unroute(url("/portal/refresh"));
  await page.unroute(url("/portal/sites/first/token"));
  await gate.recheck.click();

  await expect(page.locator("#pp-tester")).toBeVisible();
  await expect(page.locator("agent-os-widget")).toHaveCount(1);
});

// ---- 갱신하고 다시 보내기 -------------------------------------------------------------------------------------------

test("들어온 사람 요청이 401 이면 갱신을 한 번 부르고 그 요청을 한 번 다시 보내 사이트 화면이 열린다", async ({
  page,
}) => {
  const refresh = await watch(page, "/portal/refresh", (route) => route.fulfill({ status: 204 }));
  const me = await watch(page, "/portal/me", (route, count) =>
    count === 1 ? json(route, 401, SIGNED_OUT) : route.continue(),
  );

  await page.goto(url("/portal/"));

  await expect(page.locator("#pp-tester")).toBeVisible();
  await expect(door(page).root).toBeHidden();
  expect(refresh.count()).toBe(1);
  expect(me.count()).toBe(2);
});

test("토큰 요청 둘이 함께 401 을 받아도 갱신은 한 번이고 둘 다 다시 보내진다", async ({ page }) => {
  // 갱신이 끝나기 전에 닿은 토큰 요청은 모두 401 이고, 갱신이 끝난 뒤에 닿은 요청은 서버로 보낸다. 갱신은 토큰 요청이 둘 닿을
  // 때까지 붙들어 두어 둘이 같은 갱신을 기다리게 한다. 위젯은 토큰을 기다리는 동안 다시 묻지 않으므로, 둘째 요청은 셀렉트로 다른
  // 사이트를 골라 새 위젯이 토큰을 묻게 만든다.
  let refreshed = false;
  let unauthorized = 0;
  const refresh = await watch(page, "/portal/refresh", async (route) => {
    const deadline = Date.now() + 4000;
    while (unauthorized < 2 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    refreshed = true;
    await route.fulfill({ status: 204 });
  });
  await watch(page, "/portal/sites/*/token", (route) => {
    if (refreshed) {
      return route.continue();
    }
    unauthorized += 1;
    return json(route, 401, SIGNED_OUT);
  });

  await page.goto(url("/portal/"));
  await expect.poll(() => unauthorized).toBe(1);
  await page.locator("#pp-site").selectOption("limited");
  await expect.poll(() => unauthorized).toBeGreaterThanOrEqual(2);

  await expect(page.getByRole("dialog", { name: COVER_TITLE })).toBeVisible();
  expect(refresh.count()).toBe(1);
  await expect(door(page).root).toBeHidden();
});

test("들어온 사람 요청이 401 이고 갱신이 서버 오류로 답하면 다시 보내지 않고 확인하지 못했다는 문이 보인다", async ({
  page,
}) => {
  const refresh = await watch(page, "/portal/refresh", (route) => json(route, 503, UNVERIFIED));
  const me = await watch(page, "/portal/me", (route) => json(route, 401, SIGNED_OUT));

  await page.goto(url("/portal/"));

  await expect(door(page).unverified).toBeVisible();
  await expect(door(page).expired).toBeHidden();
  expect(refresh.count()).toBe(1);
  expect(me.count()).toBe(1);
});

test("토큰 요청이 401 이고 갱신이 서버 오류로 답하면 다시 보내지 않고 화면은 문으로 바뀌지 않는다", async ({
  page,
}) => {
  // 토큰 함수는 확인하지 못한 것을 끝점이 답하지 못한 것으로 던질 뿐이다. 문으로 나가는 것은 "들어온 사람"의 몫이다.
  const refresh = await watch(page, "/portal/refresh", (route) => json(route, 503, UNVERIFIED));
  const token = await watch(page, "/portal/sites/first/token", (route) =>
    json(route, 401, SIGNED_OUT),
  );

  await page.goto(url("/portal/"));

  await expect.poll(() => refresh.count()).toBe(1);
  await expect.poll(() => token.count()).toBe(1);
  await expect(page.locator("#pp-tester")).toBeVisible();
  await expect(door(page).root).toBeHidden();
  expect(refresh.count()).toBe(1);
  expect(token.count()).toBe(1);
});

test("갱신이 받아들여졌어도 다시 보낸 요청이 또 401 이면 갱신을 되풀이하지 않고 문이 보인다", async ({
  page,
}) => {
  const refresh = await watch(page, "/portal/refresh", (route) => route.fulfill({ status: 204 }));
  const token = await watch(page, "/portal/sites/first/token", (route) =>
    json(route, 401, SIGNED_OUT),
  );

  await page.goto(url("/portal/"));

  await expect(door(page).expired).toBeVisible();
  expect(refresh.count()).toBe(1);
  expect(token.count()).toBe(2);
});
