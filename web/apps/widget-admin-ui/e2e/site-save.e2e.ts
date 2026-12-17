// 사이트 화면에서 설정을 고치고 저장한다(portal-admin 티켓 07). 실제 위젯 관리 서버와 데이터베이스에 저장이 닿는지를 브라우저로 끝까지
// 한 번 본다. 저장 규칙(공백 자르기, 저장 번호)은 서버 시험이 보므로 여기서는 보지 않는다. 사이트 줄은 e2e 준비(`stack.ts`)가 넣은 것이다.
//
// 로그인은 Agent OS(`serve`)에 직접 하고 받은 쿠키 둘을 브라우저 문맥에 더한다(`relay.e2e.ts` 와 같은 길이다. 그 파일의 도우미는
// 그 파일 안에 있어 같은 몇 줄을 여기도 둔다).

import { loginOperator } from "@agent-os/e2e-stack";
import { type BrowserContext, expect, test } from "@playwright/test";
import { stack } from "./env.ts";

async function signIn(context: BrowserContext): Promise<void> {
  const { appUrl, serveUrl, accountName, accountPassword } = stack();
  const cookies = await loginOperator(serveUrl, accountName, accountPassword);
  // `url` 로 주면 Chromium 이 http 주소의 `Secure` 쿠키를 거부한다. 이름(호스트)과 경로로 준다.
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

test("사이트 화면에서 소개를 고쳐 저장하면 위젯이 읽는 설정에 닿고 다시 열어도 그대로다", async ({
  page,
  context,
  request,
}) => {
  const { appUrl, widgetAdminUrl, site } = stack();
  await signIn(context);
  await page.goto(`${appUrl}/sites/${site}`);
  await expect(page.getByRole("heading", { name: site })).toBeVisible();
  // 처음 연 탭은 "기본"이고 저장 띠가 없다.
  await expect(page.getByRole("tab", { name: "기본" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("group", { name: "저장" })).toHaveCount(0);

  await page.getByRole("tab", { name: "글" }).click();
  await page.getByRole("textbox", { name: /^소개 한 줄/ }).fill("e2e 에서 고친 소개");

  const bar = page.getByRole("group", { name: "저장" });
  await expect(bar.getByText("바뀐 칸 1개")).toBeVisible();
  await expect(page.getByRole("tab", { name: "글 바뀐 칸 1개" })).toBeVisible();
  await bar.getByRole("button", { name: "저장" }).click();

  await expect(page.getByText("저장했다. 다음에 위젯을 여는 사람부터 바뀐다.")).toBeVisible();
  await expect(bar).toHaveCount(0);
  // 저장한 탭이 그대로이고 칸은 서버가 돌려준 값이다.
  await expect(page.getByRole("tab", { name: "글" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("textbox", { name: /^소개 한 줄/ })).toHaveValue(
    "e2e 에서 고친 소개",
  );

  // 위젯이 읽는 공개 경로가 고친 값을 낸다.
  const settings = await request.get(`${widgetAdminUrl}/widget-settings/${site}`);
  expect(settings.status()).toBe(200);
  expect(await settings.text()).toContain("e2e 에서 고친 소개");

  // 다시 열어도 저장한 값이 선다. 저장 띠도 다시 서지 않는다.
  await page.reload();
  await page.getByRole("tab", { name: "글" }).click();
  await expect(page.getByRole("textbox", { name: /^소개 한 줄/ })).toHaveValue(
    "e2e 에서 고친 소개",
  );
  await expect(page.getByRole("group", { name: "저장" })).toHaveCount(0);
});

test("에이전트를 비워 저장하면 서버가 거절하고 그 칸 아래에 까닭이 서며 양식은 그대로다", async ({
  page,
  context,
}) => {
  const { appUrl, site } = stack();
  await signIn(context);
  await page.goto(`${appUrl}/sites/${site}`);
  const agent = page.getByRole("textbox", { name: /^에이전트/ });
  await agent.fill("");

  const bar = page.getByRole("group", { name: "저장" });
  await bar.getByRole("button", { name: "저장" }).click();

  // 서버의 거절(422, 에이전트는 비울 수 없다)이 칸 아래의 글과 저장 띠의 글로 보인다. 그 칸에 포커스가 간다.
  await expect(bar.getByRole("alert")).toContainText("저장하지 못했다. 칸 1개를 고친다.");
  await expect(agent).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("비워 둘 수 없다.")).toBeVisible();
  await expect(agent).toBeFocused();
  await expect(agent).toHaveValue("");
  await expect(page.getByRole("tab", { name: /^기본.*오류 칸 1개/ })).toBeVisible();

  // 칸을 고치면 그 칸의 오류가 사라지고 저장 띠의 글도 사라진다.
  await agent.fill("e2e-agent");
  await expect(agent).not.toHaveAttribute("aria-invalid", "true");
  await expect(bar.getByRole("alert")).toHaveCount(0);
});

test("바뀐 채 다른 곳으로 가는 링크를 누르면 확인 창이 묻고, 머무르면 그대로이고 버리고 떠나면 간다", async ({
  page,
  context,
}) => {
  const { appUrl, site } = stack();
  await signIn(context);
  await page.goto(`${appUrl}/sites/${site}`);
  await page.getByRole("textbox", { name: /^에이전트/ }).fill("e2e-leaving");

  await page.getByRole("link", { name: "사이트 목록" }).click();

  const dialog = page.getByRole("dialog", { name: "저장하지 않은 바뀜이 있다" });
  await expect(
    dialog.getByText("바뀐 칸 1개를 저장하지 않았다. 떠나면 바뀜이 사라진다."),
  ).toBeVisible();
  await expect(dialog.getByRole("button", { name: "머무르기" })).toBeFocused();

  await dialog.getByRole("button", { name: "머무르기" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(`${appUrl}/sites/${site}`);
  await expect(page.getByRole("textbox", { name: /^에이전트/ })).toHaveValue("e2e-leaving");

  await page.getByRole("link", { name: "사이트 목록" }).click();
  await dialog.getByRole("button", { name: "버리고 떠나기" }).click();

  await expect(page).toHaveURL(`${appUrl}/sites`);
});
