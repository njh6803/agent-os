// 위젯 테스트 페이지 e2e 의 로그인 사례(portal-login 티켓 04·05, 명세 Testing Decisions (가)). 위젯의 로그인 단추가 연 새 창이
// 들르는 페이지를 거쳐 가짜 로그인 서버(`testing/fake-idp.ts`)의 로그인 화면에 닿고, 로그인을 마치면 창이 닫히고 위젯에 이름이
// 서는 것과, 갈 수 없거나 거절될 때의 창과 위젯, 로그인 모드 사이트와 항목을 함께 쓰는 사이트들의 로그인을 실제 브라우저로
// 본다(티켓 06). 로그인 시간이 끝난 뒤의 만료 알림과 "다시 로그인"과 "로그인 없이 계속"도 본다(티켓 07). 로그인 서버에서도
// 함께 로그아웃하는 길도 본다(티켓 08). 익명으로 나눈 대화가 로그인한 뒤에도 남아 이어지는 것은 step-up-login 티켓 09 이고,
// 로그인이 필요한 도구에 닿은 질문이 안내를 거쳐 다시 가는 것은 step-up-login 티켓 10 이다.

import { RECALL_TOOL_PREFIX, startedRuns, traceEvents, type StartedRun } from "@agent-os/e2e-stack";
import type { APIRequestContext, BrowserContext, Locator, Page } from "@playwright/test";
import {
  COOP_COOKIE,
  ID_TOKEN_LIFETIME_COOKIE,
  SESSION_COOKIE,
  type Account,
} from "../testing/fake-idp.ts";
import { expect, test } from "./fixtures.ts";
import { portalOutput, stack, traces } from "./env.ts";
import {
  answerAfterLoginButton,
  IDP_BUTTON,
  LOGIN_BUTTON,
  logIn,
  loginButton,
  loginLine,
  loginRequiredNotice,
  pressLogin,
  useAccount,
} from "./login-steps.ts";
import {
  ACKNOWLEDGE,
  COVER_TITLE,
  DOWN_SERVER,
  ID_TOKEN_SERVER,
  LOGIN_SERVER,
  SITES,
  TOGETHER_SERVER,
  TWIN_SERVER,
  type E2eSite,
} from "./sites.ts";

const IDP_TITLE = "가짜 로그인 서버의 로그인 화면";
const OPEN_LOGIN = "위젯 테스트 페이지의 로그인 열기";
/** 식별자 주장이 없는 계정의 거절 문장(`server/handler.ts` 의 `subject-missing`). */
const NO_SUBJECT = "로그인 서버가 이 계정의 식별자를 알려 주지 않아 로그인할 수 없습니다.";

/** 조건에 맞는 첫 사이트. 없으면 `missing` 으로 실패한다. */
function siteWhere(matches: (site: E2eSite) => boolean, missing: string): E2eSite {
  const found = SITES.find(matches);
  if (found === undefined) {
    throw new Error(missing);
  }
  return found;
}

function siteWithButton(server: string, assurance: E2eSite["assurance"]): E2eSite {
  return siteWhere(
    (site) => site.loginButton === server && site.assurance === assurance,
    `로그인 단추가 ${server} 를 여는 ${assurance} 사이트가 없다`,
  );
}

const EITHER = siteWithButton(LOGIN_SERVER, "both");
/** `EITHER` 와 같은 항목을 쓰는 로그인 모드 사이트. */
const GATED = siteWithButton(LOGIN_SERVER, "login");
const OFFLINE = siteWithButton(DOWN_SERVER, "both");
/** 주소가 같고 이름만 다른 항목을 쓰는 로그인 모드 사이트. */
const TWIN = siteWithButton(TWIN_SERVER, "login");
/** 로그인 서버에서도 함께 로그아웃하는 항목을 쓰는 로그인 모드 사이트. */
const TOGETHER = siteWithButton(TOGETHER_SERVER, "login");
const [FIRST] = SITES;
/** 로그인 상태가 ID 토큰의 만료에 끝나는 둘 다 사이트. */
const SHORT = siteWithButton(ID_TOKEN_SERVER, "both");
/** 픽스처 에이전트 `recall` 을 여는 둘 다 사이트. 답이 앞선 교환의 수를 말한다. */
const RECALL = siteWhere((site) => site.agent === "recall", "recall 에이전트를 여는 사이트가 없다");

/**
 * 만료를 보는 사례의 ID 토큰 수명(초). 위젯이 받은 토큰을 다시 쓰는 110초보다 훨씬 짧다. 그래서 토큰의 만료 시각을 로그인이
 * 끝나는 시각에서 자르지 않으면 그 시각이 지나도 앞서 받은 토큰이 다시 쓰여 만료가 서지 않는다.
 */
const SHORT_ID_TOKEN_SECONDS = 20;
/** 만료를 기다리는 사례의 제한 시간. */
const EXPIRY_TIMEOUT_MS = 90_000;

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

async function openSite(page: Page, site: E2eSite): Promise<void> {
  await page.goto(`${stack().portalOrigin}/portal/?site=${site.name}`);
}

/** 서 있는 고지 확인 덮개를 확인하고 입력창이 열리기를 기다린다. */
async function acknowledgeCover(page: Page): Promise<void> {
  await page.getByRole("button", { name: ACKNOWLEDGE }).click();
  await expect(page.getByRole("textbox", { name: "질문" })).toBeEnabled();
}

async function acknowledge(page: Page, site: E2eSite): Promise<void> {
  await openSite(page, site);
  await acknowledgeCover(page);
}

/** 사이트 고르기로 옮기고 위젯이 그 사이트로 다시 서기를 기다린다. */
async function chooseSite(page: Page, site: E2eSite): Promise<void> {
  await page.getByLabel("사이트", { exact: true }).selectOption(site.name);
  await expect(page.locator("agent-os-widget")).toHaveAttribute("site", site.name);
}

/** 이 문맥의 창들이 가짜 로그인 서버에 보낸 요청의 경로를 모은다. */
function watchIdpRequests(context: BrowserContext): string[] {
  const paths: string[] = [];
  context.on("request", (request) => {
    const url = new URL(request.url());
    if (url.origin === stack().idpOrigin) {
      paths.push(url.pathname);
    }
  });
  return paths;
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

/** 사람이 다른 창에 다녀온 신호(창이 포커스를 받음). 위젯이 이 신호에 토큰을 다시 묻는다. */
async function returnToWidget(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.dispatchEvent(new Event("focus"));
  });
}

function echoed(page: Page, request: string): Locator {
  return page.getByText(`출력: chars:${String(request.length)}`, { exact: true });
}

async function send(page: Page, request: string): Promise<void> {
  await page.getByRole("textbox", { name: "질문" }).fill(request);
  await page.getByRole("button", { name: "보내기" }).click();
}

async function ask(page: Page, request: string): Promise<void> {
  await send(page, request);
  await expect(echoed(page, request)).toBeVisible();
}

/** 그 질문을 연 실행. 실행이 하나가 아니면 실패한다. */
function runOf(request: string): StartedRun {
  const runs = startedRuns(traces()).filter((run) => run.request === request);
  expect(runs).toHaveLength(1);
  const [run] = runs;
  if (run === undefined) {
    throw new Error(`${request} 를 연 실행이 없다`);
  }
  return run;
}

/** 그 질문을 연 실행의 주체. */
function principalOf(request: string): string {
  return runOf(request).principal;
}

/** `recall` 에이전트의 답. 앞선 교환의 수와 질문의 글자 수를 말한다. */
function recalled(page: Page, exchanges: number, request: string): Locator {
  return page.getByText(`출력: exchanges:${String(exchanges)} chars:${String(request.length)}`, {
    exact: true,
  });
}

/** `recall` 사이트에서 질문하고, 앞선 교환 `exchanges` 개를 안다는 답이 설 때까지 기다린다. */
async function askRecall(page: Page, request: string, exchanges: number): Promise<void> {
  await send(page, request);
  await expect(recalled(page, exchanges, request)).toBeVisible();
}

/** 그 사이트의 익명 주체의 꼴. */
function anonymousPrincipal(site: E2eSite = EITHER): RegExp {
  return new RegExp(`^${site.issuer.replaceAll(".", "\\.")}\\|anon-`, "u");
}

test("이름 주장이 있는 계정은 창이 닫히고 위젯에 그 이름이 선다", async ({ page, context }) => {
  await useAccount(context, { sub: "named", employee_id: "E-1001", name: "박두리" });
  await acknowledge(page, EITHER);

  await logIn(page);

  await expect(loginLine(page)).toContainText("박두리");
});

test("이름도 계정 이름도 없는 계정은 위젯에 로그인됨이 선다", async ({ page, context }) => {
  await useAccount(context, { sub: "nameless", employee_id: "E-1002" });
  await acknowledge(page, EITHER);

  await logIn(page);

  await expect(loginLine(page)).toContainText("로그인됨");
});

test("둘 다 사이트에서 익명으로 질문한 뒤 로그인하면 앞의 대화가 남고 이름이 서며 새 질문의 답이 앞의 대화를 안다", async ({
  page,
  context,
}) => {
  await useAccount(context, { sub: "traced", employee_id: "E-2001", name: "이세나" });
  await acknowledge(page, RECALL);
  await askRecall(page, "before-login", 0);

  await logIn(page);

  await expect(loginLine(page)).toContainText("이세나");
  await expect(recalled(page, 0, "before-login")).toBeVisible();
  // 위쪽 줄의 단추로 한 로그인이라 걸린 질문이 없다. 다시 보냈다는 한 줄이 서지 않는다.
  await expect(page.getByText("로그인한 뒤 질문을 다시 보냈습니다")).toHaveCount(0);

  await askRecall(page, "after-the-login", 1);

  const before = runOf("before-login");
  const after = runOf("after-the-login");
  expect(before.principal).toMatch(anonymousPrincipal(RECALL));
  expect(after.principal).toBe(`${RECALL.issuer}|E-2001`);
  expect(after.previousRun).toBe(before.runId);
  expect(after.takenOverPrincipal).toBe(before.principal);
});

test("둘 다 사이트에서 로그인이 필요한 도구에 닿은 질문은 안내를 보이고, 안내의 단추로 로그인해 돌아오면 같은 대화에 답이 선다", async ({
  page,
  context,
}) => {
  const question = `${RECALL_TOOL_PREFIX}two-and-three`;
  await useAccount(context, { sub: "gate", employee_id: "E-2002", name: "지안" });
  await acknowledge(page, RECALL);
  await askRecall(page, "before-the-gate", 0);

  await send(page, question);
  const notice = loginRequiredNotice(page);
  await expect(notice.getByText("이 질문에 답하려면 로그인이 필요합니다")).toBeVisible();

  await logIn(page, answerAfterLoginButton(page));

  await expect(loginLine(page)).toContainText("지안");
  const conversation = page.getByRole("region", { name: "대화" });
  const answer = `출력: exchanges:1 chars:${String(question.length)} total:5`;
  await expect(conversation.getByText(answer, { exact: true })).toBeVisible();
  await expect(notice).toHaveCount(0);
  // 앞의 질문과 답이 남는다. 질문 글에는 화면 읽기 프로그램에만 읽히는 "요청: " 이 앞에 붙는다.
  await expect(conversation.getByText("요청: before-the-gate", { exact: true })).toBeVisible();
  await expect(recalled(page, 0, "before-the-gate")).toBeVisible();
  // 걸린 질문은 한 번만 보이고, 그 아래에 다시 보냈다는 한 줄과 답이 선다.
  await expect(conversation.getByText(question)).toHaveCount(1);
  const shown = (await conversation.textContent()) ?? "";
  const resentLine = shown.indexOf("로그인한 뒤 질문을 다시 보냈습니다");
  expect(resentLine).toBeGreaterThan(shown.indexOf(question));
  expect(shown.indexOf(answer)).toBeGreaterThan(resentLine);

  // 걸린 질문은 두 실행이다. 익명 주체의 실패한 실행과, 로그인 주체가 첫 실행을 이어 넘겨받은 실행이다.
  const first = runOf("before-the-gate");
  const runs = startedRuns(traces()).filter((run) => run.request === question);
  expect(runs).toHaveLength(2);
  const blocked = runs.find((run) => run.principal === first.principal);
  const resent = runs.find((run) => run.principal === `${RECALL.issuer}|E-2002`);
  if (blocked === undefined || resent === undefined) {
    throw new Error(`걸린 질문의 두 실행을 찾지 못했다: ${JSON.stringify(runs)}`);
  }
  const events = traceEvents(traces(), blocked.runId);
  expect(events.filter((event) => event["type"] === "tool_called")).toMatchObject([
    { tool: "add", ok: false, rule: "require_login" },
  ]);
  expect(events.at(-1)).toMatchObject({ type: "run_failed", cause: "login_required" });
  expect(resent.previousRun).toBe(first.runId);
  expect(resent.takenOverPrincipal).toBe(first.principal);
});

test("둘 다 사이트에서 로그아웃하면 이름과 대화가 사라지고 다시 로그인하지 않고 익명으로 질문한다", async ({
  page,
  context,
}) => {
  await useAccount(context, { sub: "leaving", employee_id: "E-3001", name: "최네오" });
  await acknowledge(page, EITHER);
  await logIn(page);
  await expect(loginLine(page)).toContainText("최네오");
  await ask(page, "signed-in-asks");

  await loginLine(page).getByRole("button", { name: "로그아웃" }).click();

  await expect(loginLine(page)).toContainText("로그인하지 않음");
  await expect(loginLine(page)).not.toContainText("최네오");
  await expect(echoed(page, "signed-in-asks")).toHaveCount(0);

  await ask(page, "anonymous-after-logout");

  expect(principalOf("anonymous-after-logout")).toMatch(anonymousPrincipal());
});

test("식별자 주장이 없는 계정은 위젯이 거절의 문장을 한 번 보이고 다시 열면 로그인 단추가 선다", async ({
  page,
  context,
}) => {
  await useAccount(context, { sub: "no-identifier", name: "한결" });
  await acknowledge(page, EITHER);

  await logIn(page);

  const widget = page.locator("agent-os-widget");
  await expect(widget.getByRole("alert")).toHaveText(NO_SUBJECT);
  await expect(loginLine(page)).toContainText("로그인하지 않음");

  await page.reload();

  await expect(loginLine(page).getByRole("button", { name: LOGIN_BUTTON })).toBeVisible();
  await expect(widget.getByText(NO_SUBJECT)).toHaveCount(0);
});

test("새 창이 막힌 브라우저에서는 로그인 페이지 열기 링크로 연 창에서 로그인해 위젯에 이름이 선다", async ({
  page,
  context,
}) => {
  await useAccount(context, { sub: "blocked", employee_id: "E-4001", name: "윤하늘" });
  // 팝업 차단은 사람이 누른 처리 안의 새 창을 막지 않는다(위젯 e2e 가 단언한다). 그래서 문서의 `window.open` 을 바꿔 둔다.
  await page.addInitScript(() => {
    window.open = () => null;
  });
  await acknowledge(page, EITHER);
  const widget = page.locator("agent-os-widget");
  await widget.getByRole("button", { name: LOGIN_BUTTON }).click();

  const opened = context.waitForEvent("page");
  await widget.getByRole("link", { name: "로그인 페이지 열기" }).click();
  const login = await opened;
  const closed = login.waitForEvent("close");
  await login.getByRole("button", { name: IDP_BUTTON }).click();
  await closed;
  await returnToWidget(page);

  await expect(loginLine(page)).toContainText("윤하늘");
});

test("로그인 화면에서 창을 닫고 다시 누른 로그인은 끝까지 간다", async ({ page, context }) => {
  await useAccount(context, { sub: "again", employee_id: "E-4501", name: "서다시" });
  await acknowledge(page, EITHER);
  const abandoned = await pressLogin(page);
  await expect(abandoned.getByRole("heading", { name: IDP_TITLE })).toBeVisible();
  await abandoned.close();
  await returnToWidget(page);

  await logIn(page);
  await returnToWidget(page);

  await expect(loginLine(page)).toContainText("서다시");
});

test("창 사이의 연결을 끊는 로그인 서버에서도 로그인한 뒤 위젯이 든 창이 포커스를 받으면 이름이 선다", async ({
  page,
  context,
}) => {
  await useAccount(context, { sub: "isolated", employee_id: "E-5001", name: "정바다" });
  await context.addCookies([{ name: COOP_COOKIE, value: "1", url: stack().idpOrigin }]);
  await acknowledge(page, EITHER);

  const login = await pressLogin(page);
  await expect(login.getByRole("heading", { name: IDP_TITLE })).toBeVisible();
  // 양성 대조. 머리가 실제로 창 사이의 연결을 끊었다.
  expect(await login.evaluate(() => window.opener === null)).toBe(true);
  const closed = login.waitForEvent("close");
  await login.getByRole("button", { name: IDP_BUTTON }).click();
  await closed;
  await returnToWidget(page);

  await expect(loginLine(page)).toContainText("정바다");
});

/**
 * 로그인하고 돌아온 창의 글이 선 것을 본 뒤, 그 창의 응답 머리를 다 읽고 창을 닫는다. 창이 스스로 닫히면 그 응답의 머리를
 * 읽지 못하므로 부르는 쪽이 `window.close` 를 아무것도 하지 않게 바꿔 둔다. 닫히지 않는 창에는 닫으라는 안내가 서는 것도
 * 함께 본다.
 */
async function logInKeepingWindow(
  page: Page,
  title: string,
  read: () => Promise<unknown>,
): Promise<void> {
  const login = await pressLogin(page);
  await login.getByRole("button", { name: IDP_BUTTON }).click();
  await expect(login.getByText(title, { exact: true })).toBeVisible();
  await expect(login.getByText("이 창을 닫고 위젯 테스트 페이지로 돌아간다.")).toBeVisible();
  await login.waitForLoadState();
  await read();
  await login.close();
  await returnToWidget(page);
}

/** 이 문맥의 응답이 심은 쿠키의 값(지운 쿠키의 빈 값은 뺀다)을 모은다. */
function watchCookieValues(context: BrowserContext): () => Promise<string[]> {
  const pending: Promise<string[]>[] = [];
  context.on("response", (response) => {
    if (new URL(response.url()).origin !== stack().portalOrigin) {
      return;
    }
    pending.push(
      response.headersArray().then((headers) =>
        headers
          .filter(({ name }) => name.toLowerCase() === "set-cookie")
          .map(({ value }) => value.slice(value.indexOf("=") + 1).split(";")[0] ?? "")
          // 거절 표시 쿠키의 값은 까닭의 갈래 이름이라 로그에도 적힌다.
          .filter((value) => value !== "" && value !== "subject-missing"),
      ),
    );
  });
  return async () => (await Promise.all(pending)).flat();
}

/** 가짜 로그인 서버의 토큰 끝점이 주고받은 값의 글. */
async function exchangedValues(request: APIRequestContext): Promise<string[]> {
  const answer = await request.get(`${stack().idpOrigin}/test/exchanges`);
  const body: unknown = await answer.json();
  if (!Array.isArray(body)) {
    throw new Error(`가짜 로그인 서버의 교환 기록을 읽지 못했다: ${JSON.stringify(body)}`);
  }
  return body.flatMap((exchange: unknown) => {
    if (typeof exchange !== "object" || exchange === null) {
      throw new Error("가짜 로그인 서버의 교환 기록이 객체가 아니다");
    }
    return Object.values(exchange).map(String);
  });
}

test("로그인과 거절을 지난 위젯 테스트 페이지 프로세스의 출력에 로그인의 값이 하나도 없다", async ({
  page,
  context,
  request,
}) => {
  const cookieValues = watchCookieValues(context);
  const returned: string[] = [];
  context.on("request", (sent) => {
    const url = new URL(sent.url());
    if (url.origin === stack().portalOrigin && url.pathname.endsWith("/callback")) {
      returned.push(url.searchParams.get("code") ?? "", url.searchParams.get("state") ?? "");
    }
  });

  await context.addInitScript(() => {
    window.close = () => {};
  });

  await useAccount(context, { sub: "quiet", employee_id: "E-6001", name: "출력점검" });
  await acknowledge(page, EITHER);
  await logInKeepingWindow(page, "로그인했다", cookieValues);
  await expect(loginLine(page)).toContainText("출력점검");
  await loginLine(page).getByRole("button", { name: "로그아웃" }).click();
  await expect(loginLine(page)).toContainText("로그인하지 않음");
  // 로그인 서버가 앞 사람의 로그인을 기억해 로그인 화면 없이 돌려보내지 않게 그 기억을 지운다.
  await context.clearCookies({ name: SESSION_COOKIE });
  await useAccount(context, { sub: "quiet-denied", name: "거절점검" });
  await logInKeepingWindow(page, "로그인하지 못했다", cookieValues);
  await expect(page.locator("agent-os-widget").getByRole("alert")).toHaveText(NO_SUBJECT);

  // 양성 대조. 거절의 로그 한 줄이 실린 뒤에 본다. 출력이 비어 있어도 "없다"는 초록이다.
  await expect.poll(portalOutput).toContain("식별자를 얻지 못했다(subject-missing)");
  const output = portalOutput();
  const { accountName, clientSecret } = stack();
  const exchanged = await exchangedValues(request);
  const cookies = await cookieValues();
  expect(returned.length).toBeGreaterThanOrEqual(4);
  expect(exchanged.length).toBeGreaterThanOrEqual(8);
  expect(cookies.length).toBeGreaterThan(0);
  const secrets = [
    ...returned,
    ...exchanged,
    ...cookies,
    accountName,
    clientSecret,
    "E-6001",
    "출력점검",
    "거절점검",
  ];
  for (const secret of secrets) {
    expect(secret).not.toBe("");
    expect(output).not.toContain(secret);
  }
});

test("로그인 모드 사이트는 로그인하기 전에 입력창이 없고, 로그인하면 이름과 고지가 서며 확인한 뒤의 질문이 그 식별자로 기록된다", async ({
  page,
  context,
}) => {
  await useAccount(context, { sub: "gated", employee_id: "E-7001", name: "문로운" });
  await openSite(page, GATED);
  await expect(loginButton(page)).toBeVisible();
  await expect(page.getByRole("textbox", { name: "질문" })).toHaveCount(0);

  await logIn(page);

  await expect(loginLine(page)).toContainText("문로운");
  await expect(page.getByRole("dialog", { name: COVER_TITLE })).toBeVisible();

  await acknowledgeCover(page);
  await ask(page, "gated-question");

  expect(principalOf("gated-question")).toBe(`${GATED.issuer}|E-7001`);
});

test("로그인 모드 사이트에서 로그아웃하면 대화가 사라지고 로그인 단추가 서며, 로그인 서버의 로그인은 남아 다시 누르면 화면 없이 로그인된다", async ({
  page,
  context,
}) => {
  await useAccount(context, { sub: "local-out", employee_id: "E-7002", name: "강나루" });
  await openSite(page, GATED);
  await logIn(page);
  await acknowledgeCover(page);
  await ask(page, "gated-before-logout");
  const idpRequests = watchIdpRequests(context);

  await loginLine(page).getByRole("button", { name: "로그아웃" }).click();

  await expect(loginButton(page)).toBeVisible();
  await expect(echoed(page, "gated-before-logout")).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "질문" })).toHaveCount(0);
  // 위젯 테스트 페이지에서만 로그아웃하는 항목이라 브라우저는 로그인 서버에 가지 않는다.
  expect(idpRequests).toEqual([]);

  const opened = page.waitForEvent("popup");
  await loginButton(page).click();
  const login = await opened;
  if (!login.isClosed()) {
    await login.waitForEvent("close");
  }

  await expect(loginLine(page)).toContainText("강나루");
  // 인가 끝점은 불렸고, 로그인 화면의 단추가 보내는 요청(`/login`)은 없다.
  expect(idpRequests).toContain("/authorize");
  expect(idpRequests).not.toContain("/login");
});

test("함께 로그아웃하는 사이트에서 로그아웃하면 새 창이 로그인 서버를 거쳐 닫히고, 다시 누르면 로그인 화면이 다시 뜬다", async ({
  page,
  context,
}) => {
  await useAccount(context, { sub: "together-out", employee_id: "E-7006", name: "윤다온" });
  await openSite(page, TOGETHER);
  await logIn(page);
  await acknowledgeCover(page);
  await ask(page, "together-before-logout");
  const idpRequests = watchIdpRequests(context);
  const opened = page.waitForEvent("popup");

  await loginLine(page).getByRole("button", { name: "로그아웃" }).click();
  const logout = await opened;
  if (!logout.isClosed()) {
    await logout.waitForEvent("close");
  }

  await expect(loginButton(page)).toBeVisible();
  await expect(echoed(page, "together-before-logout")).toHaveCount(0);
  expect(idpRequests).toContain("/logout");

  // 로그인 서버의 로그인도 끝나, 다음 로그인은 곧바로 돌아오지 않고 로그인 화면에서 멈춘다.
  const login = await pressLogin(page);
  await expect(login.getByRole("heading", { name: IDP_TITLE })).toBeVisible();
  expect(login.isClosed()).toBe(false);
});

test("같은 항목을 쓰는 두 사이트는 한 번 로그인하면 둘 다 로그인되고 로그아웃도 함께 된다", async ({
  page,
  context,
}) => {
  await useAccount(context, { sub: "shared", employee_id: "E-7003", name: "오한샘" });
  await openSite(page, GATED);
  await logIn(page);
  await expect(loginLine(page)).toContainText("오한샘");

  await chooseSite(page, EITHER);
  await expect(loginLine(page)).toContainText("오한샘");
  await acknowledgeCover(page);
  await loginLine(page).getByRole("button", { name: "로그아웃" }).click();
  await expect(loginLine(page)).toContainText("로그인하지 않음");

  await chooseSite(page, GATED);
  await expect(loginButton(page)).toBeVisible();
  await expect(loginLine(page)).not.toContainText("오한샘");
});

test("주소가 같고 이름만 다른 항목은 따로 로그인한다", async ({ page, context }) => {
  await useAccount(context, { sub: "twins", employee_id: "E-7004", name: "배가람" });
  await openSite(page, GATED);
  await logIn(page);
  await expect(loginLine(page)).toContainText("배가람");

  await chooseSite(page, TWIN);

  await expect(loginButton(page)).toBeVisible();
  await expect(loginLine(page)).toContainText("로그인하지 않음");

  // 앞 항목의 로그인은 그대로다. 위의 "로그인하지 않음"이 로그인이 통째로 사라진 것이 아니다.
  await chooseSite(page, GATED);
  await expect(loginLine(page)).toContainText("배가람");
});

test("익명으로 고지를 확인한 브라우저는 로그인한 뒤 같은 사이트의 고지를 다시 확인하지 않는다", async ({
  page,
  context,
}) => {
  await useAccount(context, { sub: "once", employee_id: "E-7005", name: "신아름" });
  await acknowledge(page, EITHER);

  await logIn(page);

  await expect(loginLine(page)).toContainText("신아름");
  await expect(page.getByRole("dialog", { name: COVER_TITLE })).toBeHidden();
  await ask(page, "asks-without-second-notice");
});

/** 위젯의 만료 알림(카드 모양). */
function expiredNotice(page: Page): Locator {
  return page.locator("agent-os-widget").getByRole("group", { name: "로그인 시간 만료" });
}

/**
 * ID 토큰의 수명이 짧은 계정으로 로그인하고, 그 ID 토큰이 끝났다고 볼 수 있는 시각(밀리초)을 낸다. ID 토큰은 창이 닫히기
 * 전에 났으므로 지금에서 수명을 더한 시각이면 지난 뒤다.
 */
async function logInWithShortIdToken(
  page: Page,
  context: BrowserContext,
  account: Account & { readonly name: string },
): Promise<number> {
  await useAccount(context, account);
  await context.addCookies([
    {
      name: ID_TOKEN_LIFETIME_COOKIE,
      value: String(SHORT_ID_TOKEN_SECONDS),
      url: stack().idpOrigin,
    },
  ]);
  await logIn(page);
  await expect(loginLine(page)).toContainText(account.name);
  return Date.now() + (SHORT_ID_TOKEN_SECONDS + 1) * 1000;
}

/** 위젯이 든 창을 건드리지 않고 그 시각까지 기다린다. 창을 떠났다 오면 위젯이 토큰을 다시 묻는다. */
async function waitUntil(page: Page, time: number): Promise<void> {
  await page.waitForTimeout(Math.max(0, time - Date.now()));
}

test("로그인이 ID 토큰의 만료까지인 항목은 그 뒤의 질문에 만료를 알리고, 다시 로그인하면 앞의 대화에 이어 묻는다", async ({
  page,
  context,
}) => {
  test.setTimeout(EXPIRY_TIMEOUT_MS);
  await acknowledge(page, SHORT);
  const over = await logInWithShortIdToken(page, context, {
    sub: "brief",
    employee_id: "E-8001",
    name: "표한솔",
  });
  await ask(page, "brief-before");
  await waitUntil(page, over);

  await send(page, "asks-after-expiry");

  await expect(expiredNotice(page)).toBeVisible();
  await expect(echoed(page, "brief-before")).toBeVisible();
  const opened = page.waitForEvent("popup");
  await expiredNotice(page).getByRole("button", { name: "다시 로그인" }).click();
  const login = await opened;
  if (!login.isClosed()) {
    await login.waitForEvent("close");
  }

  await expect(expiredNotice(page)).toHaveCount(0);
  await ask(page, "brief-after-the-relogin");
  await expect(echoed(page, "brief-before")).toBeVisible();
  expect(principalOf("brief-after-the-relogin")).toBe(`${SHORT.issuer}|E-8001`);
});

test("유지 시간을 정한 항목은 ID 토큰이 만료된 뒤에도 질문에 답한다", async ({ page, context }) => {
  test.setTimeout(EXPIRY_TIMEOUT_MS);
  await acknowledge(page, EITHER);
  const over = await logInWithShortIdToken(page, context, {
    sub: "lasting",
    employee_id: "E-8002",
    name: "남궁솔",
  });
  await ask(page, "lasting-before");
  await waitUntil(page, over);

  await ask(page, "lasting-after-the-id-token");

  await expect(expiredNotice(page)).toHaveCount(0);
  expect(principalOf("lasting-after-the-id-token")).toBe(`${EITHER.issuer}|E-8002`);
});

/** 토큰 요청 하나의 본문과 `Content-Type`. */
interface TokenRequest {
  readonly body: string | null;
  readonly type: string | undefined;
}

/** 이 문맥이 그 사이트의 토큰 끝점에 보낸 요청을 차례대로 모은다. */
function watchTokenRequests(context: BrowserContext, site: E2eSite): TokenRequest[] {
  const seen: TokenRequest[] = [];
  context.on("request", (request) => {
    if (new URL(request.url()).pathname === `/portal/sites/${site.name}/token`) {
      seen.push({ body: request.postData(), type: request.headers()["content-type"] });
    }
  });
  return seen;
}

test("둘 다 사이트의 로그인이 끝나면 만료 알림과 대화가 남고, 로그인 없이 계속을 눌러야 익명의 새 대화로 묻는다", async ({
  page,
  context,
}) => {
  test.setTimeout(EXPIRY_TIMEOUT_MS);
  const continued = {
    body: JSON.stringify({ reason: "continue-anonymous" }),
    type: "application/json",
  };
  const asked = watchTokenRequests(context, SHORT);
  const refreshes = watchRefreshes(context);
  // "로그인 없이 계속"의 까닭을 실은 첫 요청에만 401 을 준다. 페이지가 갱신한 뒤 같은 까닭으로 다시 보내는 것을 본다.
  let rejected = false;
  await context.route(`**/portal/sites/${SHORT.name}/token`, async (route) => {
    if (!rejected && route.request().postData() === continued.body) {
      rejected = true;
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({ status: "signed-out" }),
      });
      return;
    }
    await route.fallback();
  });
  await acknowledge(page, SHORT);
  const over = await logInWithShortIdToken(page, context, {
    sub: "parting",
    employee_id: "E-8003",
    name: "제갈솔",
  });
  await ask(page, "parting-before");
  await waitUntil(page, over);
  await send(page, "asks-after-expiry");
  await expect(expiredNotice(page)).toBeVisible();

  // 누르기 전에는 창을 다녀와 토큰을 다시 물어도 말없이 익명이 되지 않는다.
  const again = page.waitForResponse((response) => response.url().endsWith("/token"));
  await returnToWidget(page);
  await again;
  await expect(expiredNotice(page)).toBeVisible();
  await expect(echoed(page, "parting-before")).toBeVisible();

  await expiredNotice(page).getByRole("button", { name: "로그인 없이 계속" }).click();

  await expect(expiredNotice(page)).toHaveCount(0);
  await expect(loginLine(page)).toContainText("로그인하지 않음");
  await expect(echoed(page, "parting-before")).toHaveCount(0);
  await ask(page, "parting-asks-without-login");
  expect(principalOf("parting-asks-without-login")).toMatch(anonymousPrincipal(SHORT));
  expect(asked.filter((request) => request.body === continued.body)).toEqual([
    continued,
    continued,
  ]);
  expect(refreshes).toEqual(["POST"]);
  // 까닭이 없는 요청은 본문 없이 간다.
  expect(asked[0]).toEqual({ body: null, type: undefined });
});
