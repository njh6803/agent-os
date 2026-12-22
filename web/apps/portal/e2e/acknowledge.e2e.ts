// 위젯 테스트 페이지 e2e 의 고지 확인 흐름 사례(pilot-portal 티켓 07, widget-login-state 티켓 12 에서 고침). 고지 확인 덮개는
// 위젯이 그리고, 페이지는 토큰 끝점이 준 답(`{"status":"notice-required"}` 또는 `{"token":"…"}`)을 위젯에 돌려주고 위젯이 확인
// 사유를 실어 부르면 확인을 먼저 기록한 뒤 토큰을 받는다. 그 길을 실제 브라우저로 지난다. 토큰 끝점을 실제로 부르는 사례가 여기서
// 처음이라, 페이지 스크립트(`browser/portal.ts`)와 서버(`server/paths.ts`)에 따로 적힌 끝점 경로가 어긋나면 질문에 답이 서지 않아
// 이 파일이 빨개진다.

import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { startedRuns } from "@agent-os/e2e-stack";
import type { Locator, Page, Route } from "@playwright/test";
import { cookieHeader, expect, signInCookies, test } from "./fixtures.ts";
import { portalOutput, stack, traces } from "./env.ts";
import { ACKNOWLEDGE, COVER_TITLE, FIRST_NOTICE_FULL, SITES, type E2eSite } from "./sites.ts";

const [FIRST, LIMITED] = SITES;
if (FIRST === undefined || LIMITED === undefined) {
  throw new Error("e2e 사이트가 기대와 다르다. 사이트가 둘 이상 있어야 한다");
}
const FIRST_PARAGRAPHS = FIRST_NOTICE_FULL.split("\n\n");

const COOKIE_NAME = "portal_anon";
const NOTICE_REQUIRED = { status: "notice-required" };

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

/**
 * 요청 컨텍스트(브라우저 밖의 Node 요청)는 브라우저 실행 인자의 `*.localhost` 규칙을 받지 못해 이름을 풀지 못한다. 중계는
 * 호스트 이름을 보지 않으므로 같은 포트의 루프백 주소로 보낸다. 브라우저의 쿠키가 필요한 요청에는 쓰지 않는다.
 */
function loopback(url: string): string {
  return url.replace("portal.localhost", "127.0.0.1");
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

function echoed(page: Page, request: string): Locator {
  return page.getByText(`출력: chars:${String(request.length)}`);
}

/** 이 브라우저가 받은 익명 식별자 쿠키의 값. HttpOnly 라 페이지는 읽지 못하고 브라우저 컨텍스트가 읽는다. */
async function cookieValue(page: Page): Promise<string> {
  const cookie = (await page.context().cookies()).find((found) => found.name === COOKIE_NAME);
  expect(cookie).toBeDefined();
  return cookie?.value ?? "";
}

/** 토큰 끝점이 준 답의 글에서 토큰을 꺼낸다. `{"token":"…"}` 꼴이 아니면 던진다. */
function tokenIn(text: string): string {
  const body: unknown = JSON.parse(text);
  if (typeof body === "object" && body !== null && "token" in body) {
    const { token } = body;
    if (typeof token === "string") {
      return token;
    }
  }
  throw new Error(`토큰 끝점의 답에 토큰이 없다: ${text}`);
}

/** 그 사이트의 토큰 끝점이 토큰을 담은 답을 줄 때까지 기다린다(고지를 확인하기 전의 `notice-required` 답은 건너뛴다). */
function waitForIssuedToken(page: Page, site: E2eSite): Promise<string> {
  return page
    .waitForResponse(
      async (response) =>
        response.url() === endpoint(site, "token") &&
        response.request().method() === "POST" &&
        (await response.text()).includes('"token"'),
    )
    .then(async (response) => tokenIn(await response.text()));
}

test("처음 온 브라우저에는 위젯의 덮개가 서 입력창이 막혀 있고, 토큰 끝점은 익명 쿠키 없이 200으로 확인이 필요하다고 답한다", async ({
  page,
  request,
}) => {
  await open(page, FIRST);

  await expect(gate(page)).toBeVisible();
  await expect(field(page)).toBeDisabled();
  // 브라우저 밖의 요청이라 로그인 쿠키를 머리로 직접 싣는다. 운영자로 들어온 요청에만 토큰 끝점이 답한다.
  const token = await request.post(loopback(endpoint(FIRST, "token")), {
    headers: { cookie: cookieHeader(await signInCookies()) },
  });
  expect(token.status()).toBe(200);
  expect(await token.json()).toEqual(NOTICE_REQUIRED);
  expect(token.headers()["set-cookie"]).toBeUndefined();
});

test("로그인 쿠키가 없는 요청에는 토큰 끝점도 확인 끝점도 들어오지 않았다고 401로 답하고 쿠키를 내지 않는다", async ({
  request,
}) => {
  for (const name of ["token", "acknowledgement"] as const) {
    // 확인 끝점은 `Origin` 이 공개 출처와 같아야 하고, 토큰 끝점은 브라우저 밖의 요청처럼 `Origin` 이 없어야 한다.
    const headers: Record<string, string> =
      name === "acknowledgement" ? { origin: stack().portalOrigin } : {};
    const answer = await request.post(loopback(endpoint(FIRST, name)), { headers });

    expect(answer.status(), name).toBe(401);
    expect(await answer.json(), name).toEqual({ status: "signed-out" });
    expect(answer.headers()["set-cookie"], name).toBeUndefined();
  }
});

test("위젯 설정의 고지 전문이 덮개의 본문이 되고 쿠키 문장도 그 글에 들어 있다", async ({
  page,
}) => {
  await open(page, FIRST);

  for (const paragraph of FIRST_PARAGRAPHS) {
    await expect(gate(page).getByText(paragraph)).toBeVisible();
  }
});

test("확인하면 확인을 먼저 기록한 뒤 토큰을 받아 덮개가 걷히고 질문에 답이 서며, 트레이스에는 쿠키 값 원문이 없다", async ({
  page,
}) => {
  const request = "anon-subject";
  const calls: string[] = [];
  page.on("request", (sent) => {
    if (sent.method() === "POST" && sent.url().startsWith(endpoint(FIRST, "token"))) {
      calls.push("token");
    }
    if (sent.method() === "POST" && sent.url() === endpoint(FIRST, "acknowledgement")) {
      calls.push("acknowledgement");
    }
  });
  await open(page, FIRST);
  await expect(gate(page)).toBeVisible();
  await acknowledgeButton(page).click();

  await expect(gate(page)).toBeHidden();
  await expect(field(page)).toBeEnabled();
  // 확인 단추를 누른 뒤의 요청은 확인 기록, 토큰 순이다. 뜰 때의 토큰 물음은 그보다 앞이다.
  expect(calls.slice(-2)).toEqual(["acknowledgement", "token"]);
  expect(calls.filter((call) => call === "acknowledgement")).toHaveLength(1);

  await ask(page, request);
  await expect(echoed(page, request)).toBeVisible();

  // 트레이스의 주체는 그 브라우저의 쿠키 값에서 낸 이름이고, 그 폴더 어디에도 쿠키 값 원문이 없다.
  const value = await cookieValue(page);
  const hash = createHash("sha256").update(value).digest("hex").slice(0, 32);
  const runs = startedRuns(traces()).filter((run) => run.request === request);
  expect(runs.map((run) => [run.agent, run.principal])).toEqual([
    ["echo", `${FIRST.issuer}|anon-${hash}`],
  ]);
  for (const name of readdirSync(traces())) {
    expect(readFileSync(join(traces(), name), "utf-8")).not.toContain(value);
  }
});

test("확인한 뒤 새로 고치면 덮개 없이 이어서 질문한다", async ({ page }) => {
  await acknowledge(page, FIRST);

  await page.reload();

  await expect(field(page)).toBeEnabled();
  await expect(gate(page)).toBeHidden();
});

test("확인한 뒤 쿠키를 지우고 창이 포커스를 되찾으면 위젯이 다시 물어 덮개가 다시 선다", async ({
  page,
}) => {
  await acknowledge(page, FIRST);
  const asked = page.waitForResponse(
    async (response) =>
      response.url() === endpoint(FIRST, "token") &&
      response.request().method() === "POST" &&
      (await response.text()) === JSON.stringify(NOTICE_REQUIRED),
  );

  // 익명 식별자 쿠키만 지운다. 로그인 쿠키까지 지우면 문으로 나간다.
  await page.context().clearCookies({ name: COOKIE_NAME });
  // 위젯은 받은 토큰을 끝나기 전까지 다시 쓴다. 쿠키를 지운 것은 돌아온 신호(창이 포커스를 받는다)로 다시 물을 때 닿는다.
  await page.evaluate(() => {
    window.dispatchEvent(new Event("focus"));
  });
  await asked;

  await expect(gate(page)).toBeVisible();
});

test("다른 출처 페이지의 폼 POST는 403이고 그 뒤에도 확인이 없으며, 같은 출처의 확인은 204다", async ({
  page,
}) => {
  const sent = page.waitForResponse(
    (response) =>
      response.url() === endpoint(FIRST, "acknowledgement") &&
      response.request().method() === "POST",
  );
  await page.goto(`${stack().otherOrigin}/`);
  await page.getByRole("button", { name: "고지를 확인했다고 보낸다" }).click();

  expect((await sent).status()).toBe(403);
  // 같은 브라우저로 열어 본다. 쿠키가 섰다면 위젯이 토큰을 받아 덮개 없이 서고, 서지 않았다면 덮개가 선다.
  await open(page, FIRST);
  await expect(gate(page)).toBeVisible();
  const cookies = await page.context().cookies();
  expect(cookies.filter((cookie) => cookie.name === COOKIE_NAME)).toEqual([]);

  // 양성 대조. 같은 출처의 확인은 받아들여져 쿠키가 선다. 쿠키가 없다는 것만으로는 서버의 거절인지 브라우저의 거부인지 가르지 못한다.
  // 끝점 경로가 어긋나도 응답이 잡혀 상태 코드가 값으로 드러나도록 이름이 같은 접두까지 받는다.
  const same = page.waitForResponse(
    (response) =>
      response.url().startsWith(endpoint(FIRST, "acknowledgement")) &&
      response.request().method() === "POST",
  );
  await acknowledgeButton(page).click();
  expect((await same).status()).toBe(204);
});

test("사이트의 시간당 실행 수 상한을 넘긴 둘째 요청은 거부되어 위젯이 상한 알림을 보인다", async ({
  page,
}) => {
  const first = "limit-first";
  await acknowledge(page, LIMITED);

  await ask(page, first);
  await expect(echoed(page, first)).toBeVisible();
  await ask(page, "limit-second");

  await expect(page.getByText(/뒤에 다시 보낼 수 있습니다\./u).first()).toBeVisible();
});

/** 그 사이트의 확인 끝점 요청을 가로챈다. 처리기가 참을 주면 처리한 것이고, 아니면 그대로 서버로 보낸다. */
async function intercept(
  page: Page,
  site: E2eSite,
  handler: (method: string, route: Route) => Promise<boolean>,
): Promise<void> {
  await page.route(endpoint(site, "acknowledgement"), async (route) => {
    if (!(await handler(route.request().method(), route))) {
      await route.continue();
    }
  });
}

test("확인을 기록하지 못하면 토큰을 받지 않고, 다음 질문에서 덮개가 다시 서 단추를 다시 눌러 기록할 수 있다", async ({
  page,
}) => {
  let failNext = true;
  await intercept(page, FIRST, async (method, route) => {
    if (method === "POST" && failNext) {
      failNext = false;
      await route.fulfill({ status: 500 });
      return true;
    }
    return false;
  });
  const tokens: number[] = [];
  page.on("response", (response) => {
    if (response.url() === endpoint(FIRST, "token") && response.request().method() === "POST") {
      tokens.push(response.status());
    }
  });
  await open(page, FIRST);
  await expect(gate(page)).toBeVisible();
  const before = tokens.length;

  const failed = page.waitForResponse(
    (response) =>
      response.url() === endpoint(FIRST, "acknowledgement") &&
      response.request().method() === "POST",
  );
  await acknowledgeButton(page).click();

  expect((await failed).status()).toBe(500);
  // 기록하지 못했으므로 페이지의 토큰 함수는 던지고 토큰 끝점을 부르지 않는다. 위젯은 마지막 답이 확인이 필요하다는 답이 아니게
  // 되어 덮개를 걷지만, 확인은 어디에도 남지 않았다.
  await expect(gate(page)).toBeHidden();
  expect(tokens.length).toBe(before);

  // 다음 질문에서 위젯이 토큰을 다시 묻고, 쿠키가 없으므로 덮개가 다시 선다. 다시 눌러 기록하면 걷힌다.
  await ask(page, "after-failure");
  await expect(gate(page)).toBeVisible();
  await acknowledgeButton(page).click();
  await expect(gate(page)).toBeHidden();
  await expect(field(page)).toBeEnabled();
});

test("기록하는 동안 단추를 다시 눌러도 확인 요청은 한 번만 간다", async ({ page }) => {
  let posts = 0;
  let release = (): void => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await intercept(page, FIRST, async (method) => {
    if (method === "POST") {
      posts += 1;
      await held;
    }
    return false;
  });
  await open(page, FIRST);
  const button = acknowledgeButton(page);

  await button.click();
  await expect(button).toHaveAttribute("aria-busy", "true");
  // 쓸 수 없음으로 읽히는 단추라 강제로 눌러야 두 번째 누름이 페이지에 닿는다.
  await button.click({ force: true });
  release();

  await expect(gate(page)).toBeHidden();
  expect(posts).toBe(1);
});

test("위젯 테스트 페이지 프로세스의 출력에 쿠키 값과 토큰이 없다", async ({ page }) => {
  const request = "output-check";
  // 위젯은 고지를 확인하기 전 뜰 때도 토큰을 묻는다. 그 답은 `notice-required` 라 토큰이 든 답만 기다린다.
  const issued = waitForIssuedToken(page, FIRST);
  await acknowledge(page, FIRST);
  await ask(page, request);
  await expect(echoed(page, request)).toBeVisible();

  const token = await issued;
  const value = await cookieValue(page);
  expect(token.split(".")).toHaveLength(3);
  const output = portalOutput();
  // 양성 대조. 출력을 모으지 못해 비어 있어도 "없다"는 초록이라, 시작 로그 한 줄이 있는 것을 함께 본다.
  expect(output).toContain("에 섰다");
  expect(output).not.toContain(value);
  expect(output).not.toContain(token);
});
