// 위젯 테스트 페이지 e2e 의 로그인 시작 사례(portal-login 티켓 04, 명세 Testing Decisions (가)). 위젯의 로그인 단추가 연 새 창이
// 들르는 페이지를 거쳐 가짜 로그인 서버(`testing/fake-idp.ts`)의 로그인 화면에 닿는 것과, 갈 수 없을 때의 창을 실제 브라우저로
// 본다. 로그인을 마치고 돌아온 창은 다음 티켓의 것이라 여기서는 로그인 화면까지만 간다.

import type { APIRequestContext, BrowserContext, Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";
import { stack } from "./env.ts";
import { ACKNOWLEDGE, DOWN_SERVER, LOGIN_SERVER, SITES, type E2eSite } from "./sites.ts";

const LOGIN_BUTTON = "로그인하고 질문하기";
const IDP_TITLE = "가짜 로그인 서버의 로그인 화면";
const OPEN_LOGIN = "위젯 테스트 페이지의 로그인 열기";

function siteWithButton(server: string): E2eSite {
  const found = SITES.find((site) => site.loginButton === server);
  if (found === undefined) {
    throw new Error(`로그인 단추가 ${server} 를 여는 사이트가 없다`);
  }
  return found;
}

const EITHER = siteWithButton(LOGIN_SERVER);
const OFFLINE = siteWithButton(DOWN_SERVER);
const [FIRST] = SITES;

function loginAddress(server: string): string {
  return `${stack().portalOrigin}/portal/login/${server}`;
}

/** 가짜 로그인 서버의 인가 끝점이 지금까지 불린 횟수. */
async function authorizeCalls(request: APIRequestContext): Promise<number> {
  const answer = await request.get(`${stack().idpOrigin}/test/calls`);
  const body: unknown = await answer.json();
  if (
    typeof body === "object" &&
    body !== null &&
    "authorize" in body &&
    typeof body.authorize === "number"
  ) {
    return body.authorize;
  }
  throw new Error(`가짜 로그인 서버의 호출 횟수를 읽지 못했다: ${JSON.stringify(body)}`);
}

async function acknowledge(page: Page, site: E2eSite): Promise<void> {
  await page.goto(`${stack().portalOrigin}/portal/?site=${site.name}`);
  await page.getByRole("button", { name: ACKNOWLEDGE }).click();
  await expect(page.getByRole("textbox", { name: "질문" })).toBeEnabled();
}

/** 위젯의 로그인 단추를 눌러 열린 새 창. */
async function pressLogin(page: Page): Promise<Page> {
  const opened = page.waitForEvent("popup");
  await page.locator("agent-os-widget").getByRole("button", { name: LOGIN_BUTTON }).click();
  return opened;
}

/** 이 문맥의 창들이 보낸 갱신 요청의 방식을 모은다. */
function watchRefreshes(context: BrowserContext): string[] {
  const refreshes: string[] = [];
  context.on("request", (request) => {
    if (new URL(request.url()).pathname === "/portal/refresh") {
      refreshes.push(request.method());
    }
  });
  return refreshes;
}

/** 이 문맥의 창들이 보낸 "시작" 요청의 주소를 모은다. */
function watchStarts(context: BrowserContext): string[] {
  const starts: string[] = [];
  context.on("request", (request) => {
    if (new URL(request.url()).pathname.endsWith("/start")) {
      starts.push(request.url());
    }
  });
  return starts;
}

test("둘 다 사이트의 로그인 단추는 새 창을 열고 그 창은 로그인 서버의 로그인 화면에 닿는다", async ({
  page,
}) => {
  await acknowledge(page, EITHER);

  const login = await pressLogin(page);

  await expect(login.getByRole("heading", { name: IDP_TITLE })).toBeVisible();
  expect(new URL(login.url()).origin).toBe(stack().idpOrigin);
});

test("운영자 로그인의 짧은 토큰이 끝난 채 누른 로그인은 갱신을 한 번 부르고 다시 시작해 로그인 화면에 닿는다", async ({
  page,
  context,
}) => {
  let starts = 0;
  await context.route(`${loginAddress(LOGIN_SERVER)}/start`, async (route) => {
    starts += 1;
    if (starts === 1) {
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({ status: "signed-out" }),
      });
      return;
    }
    await route.fallback();
  });
  const refreshes = watchRefreshes(context);

  await page.goto(loginAddress(LOGIN_SERVER));

  await expect(page.getByRole("heading", { name: IDP_TITLE })).toBeVisible();
  expect(starts).toBe(2);
  expect(refreshes).toEqual(["POST"]);
});

test.describe("운영자로 들어오지 않은 브라우저", () => {
  test.use({ signedIn: false });

  test("로그인 주소를 열면 갱신을 한 번만 부른 뒤 운영자로 들어와야 한다가 서고 로그인 서버의 인가 끝점은 불리지 않는다", async ({
    page,
    context,
    request,
  }) => {
    const before = await authorizeCalls(request);
    const refreshes = watchRefreshes(context);

    await page.goto(loginAddress(LOGIN_SERVER));

    await expect(page.getByText("운영자로 들어와야 한다")).toBeVisible();
    expect(refreshes).toEqual(["POST"]);
    expect(new URL(page.url()).origin).toBe(stack().portalOrigin);
    expect(await authorizeCalls(request)).toBe(before);
  });
});

test("아무도 답하지 않는 로그인 서버의 사이트에서 로그인 단추를 누르면 새 창에 응답하지 않는다가 서고, 익명 사이트는 질문을 받는다", async ({
  page,
}) => {
  await acknowledge(page, OFFLINE);

  const login = await pressLogin(page);

  await expect(login.getByText("로그인 서버가 응답하지 않는다")).toBeVisible();
  const again = login.waitForRequest((request) =>
    new URL(request.url()).pathname.endsWith("/start"),
  );
  await login.getByRole("button", { name: "다시 시도" }).click();
  await again;
  await expect(login.getByText("로그인 서버가 응답하지 않는다")).toBeVisible();

  if (FIRST === undefined) {
    throw new Error("e2e 사이트 목록이 비었다");
  }
  await acknowledge(page, FIRST);
  await page.getByRole("textbox", { name: "질문" }).fill("안녕");
  await page.getByRole("button", { name: "보내기" }).click();
  await expect(page.getByText("출력: chars:2")).toBeVisible();
});

test("서버의 답이 정해 둔 갈래가 아니면 로그인을 시작하지 못했다가 선다", async ({
  page,
  context,
}) => {
  await context.route(`${loginAddress(LOGIN_SERVER)}/start`, (route) =>
    route.fulfill({ status: 502, contentType: "text/html", body: "<h1>502 Bad Gateway</h1>" }),
  );

  await page.goto(loginAddress(LOGIN_SERVER));

  await expect(page.getByText("로그인을 시작하지 못했다")).toBeVisible();
  await expect(page.getByRole("button", { name: "다시 시도" })).toHaveCount(0);
});

test("다른 사이트의 페이지가 연 로그인 주소는 거절하고 로그인을 시작하지 않는다", async ({
  page,
  context,
  request,
}) => {
  const starts = watchStarts(context);
  const before = await authorizeCalls(request);
  await page.goto(`${stack().idpOrigin}/open-login`);

  const opened = page.waitForEvent("popup");
  await page.getByRole("button", { name: OPEN_LOGIN }).click();
  const login = await opened;

  await expect(login.getByText("이 주소는 위젯 테스트 페이지의 위젯에서 연다.")).toBeVisible();
  expect(starts).toEqual([]);
  expect(await authorizeCalls(request)).toBe(before);
});
