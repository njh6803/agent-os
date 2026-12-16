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
