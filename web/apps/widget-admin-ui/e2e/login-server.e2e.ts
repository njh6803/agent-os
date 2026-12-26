// 로그인 서버의 등록부터 위젯 테스트 페이지에서 사이트를 고르기까지 브라우저로 한 번 끝까지 간다(portal-login-admin 티켓 13,
// 명세 "Testing Decisions" (라)). 규칙(칸 검사, 저장 번호, 열림 판정의 갈래, 이름 바꾸기)은 서버 시험과 화면 부품 시험이 보고,
// 이 시험은 길이 이어졌는지만 본다.
//
// - "설정됨"은 위젯 테스트 페이지 서버가 저장해 둔 암호문을 풀어 본 결과다.
// - 위젯 테스트 페이지의 사이트 고르기에 사이트가 서는 것은 그 서버가 로그인 서버 항목을 받아 온 결과다. 받지 못했으면 그 사이트를 닫는다.
// - 로그인 주소와 로그아웃 주소가 채워지는 것은 보지 않는다. 이 준비의 공개 주소(`http://127.0.0.1:…`)는 사이트가 받는 주소가 아니고
//   화면 부품 시험(티켓 11)이 그 규칙을 본다. 회사의 로그인도 하지 않는다.
//
// 이 시험이 등록한 사이트는 이름이 끝까지 가는 시험(`walkthrough.e2e.ts`)의 첫 사이트보다 뒤라, 그 시험이 보는 위젯 테스트 페이지의
// 첫 사이트는 바뀌지 않는다. 발급자도 이 시험만의 것이다(`env.ts`의 `LOGIN_SITE_ISSUER`). 단계가 앞 단계의 상태에 기대므로 시험은
// 하나이고 단계마다 `test.step` 이다.

import { randomBytes } from "node:crypto";
import { readRowTexts, type SecretFreeTable } from "@agent-os/e2e-stack";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { LOGIN_SITE_ISSUER, stack } from "./env.ts";
import { signIn } from "./sign-in.ts";

const LOGIN_SERVER = "corp-e2e";
const SITE = "with-login";
const ISSUER_ADDRESS = "https://idp.e2e.example";
const CLIENT_ID = "agent-os-portal-e2e";
const CLOSED_TITLE = "위젯 테스트 페이지가 이 사이트를 열지 않는다";

/** 양식 아래의 저장 띠. 등록 단추와 저장 단추가 든다. */
function saveBar(page: Page): Locator {
  return page.getByRole("group", { name: "저장" });
}

test("등록한 로그인 서버를 고른 사이트가 위젯 테스트 페이지에서 열리고, 비밀 값은 데이터베이스에 글자 그대로 남지 않는다", async ({
  page,
  context,
}) => {
  const { appUrl, portalOrigin, python, widgetAdminDatabaseUrl } = stack();
  const secret = `e2e-secret-${randomBytes(24).toString("hex")}`;
  await signIn(context);

  await test.step("1. 로그인 서버를 등록하면 목록에 비밀 값이 설정됨으로 선다", async () => {
    await page.goto(`${appUrl}/new-login-server`);
    await page.getByRole("textbox", { name: /^이름/ }).fill(LOGIN_SERVER);
    await page.getByRole("textbox", { name: /^로그인 서버 주소/ }).fill(ISSUER_ADDRESS);
    await page.getByRole("textbox", { name: /^클라이언트 식별자/ }).fill(CLIENT_ID);
    await page.getByLabel(/^비밀 값 \(Client Secret\)/).fill(secret);
    await saveBar(page).getByRole("button", { name: "등록" }).click();
    await expect(page).toHaveURL(`${appUrl}/login-servers/${LOGIN_SERVER}`);

    await page.goto(`${appUrl}/login-servers`);
    await expect(page.getByRole("row", { name: new RegExp(LOGIN_SERVER) })).toContainText("설정됨");
  });

  await test.step("2. 로그인 서버를 고르지 않고 로그인 사이트를 등록하면 닫힌 것으로 알려진다", async () => {
    await page.goto(`${appUrl}/new`);
    await page.getByRole("textbox", { name: /^사이트 이름/ }).fill(SITE);
    await page.getByRole("textbox", { name: /^에이전트/ }).fill("echo");
    await page.getByRole("tab", { name: /^위젯 테스트 페이지/ }).click();
    await expect(page.getByRole("checkbox", { name: /위젯 테스트 페이지에 담는다/ })).toBeChecked();
    await page.getByRole("radio", { name: /^로그인/ }).check();
    await page.getByRole("textbox", { name: /^발급자/ }).fill(LOGIN_SITE_ISSUER);
    await saveBar(page).getByRole("button", { name: "등록" }).click();

    await expect(page).toHaveURL(`${appUrl}/sites/${SITE}`);
    await expect(page.getByText(CLOSED_TITLE)).toBeVisible();
    await expect(page.getByText("로그인 서버를 고르지 않았다")).toBeVisible();
  });

  await test.step("3. 로그인 서버를 골라 다시 저장하면 알림이 걷힌다", async () => {
    await page.getByRole("tab", { name: /^위젯 테스트 페이지/ }).click();
    await page.getByRole("combobox", { name: /^로그인 서버/ }).selectOption(LOGIN_SERVER);
    await saveBar(page).getByRole("button", { name: "저장" }).click();

    await expect(page.getByText("저장했다. 다음에 위젯을 여는 사람부터 바뀐다.")).toBeVisible();
    await expect(page.getByText(CLOSED_TITLE)).toHaveCount(0);
  });

  await test.step("4. 로그인 서버의 화면이 쓰는 사이트로 이 사이트를 보인다", async () => {
    await page.goto(`${appUrl}/login-servers/${LOGIN_SERVER}`);
    await expect(page.getByRole("link", { name: SITE, exact: true })).toHaveAttribute(
      "href",
      `/sites/${SITE}`,
    );
  });

  await test.step("5. 위젯 테스트 페이지의 사이트 고르기에 이 사이트가 선다", async () => {
    await page.goto(`${portalOrigin}/portal/`);
    await expect(page.locator(`#pp-site option[value="${SITE}"]`)).toHaveCount(1);
  });

  await test.step("6. 비밀 값은 항목의 표에도 두 바꾼 기록에도 글자 그대로 남지 않는다", () => {
    const rows = (table: SecretFreeTable): readonly string[] =>
      readRowTexts(python, widgetAdminDatabaseUrl, table);
    const loginServers = rows("login_servers");
    const loginServerChanges = rows("login_server_changes");
    const siteChanges = rows("site_changes");

    // 양성 대조. 방금 저장한 글자가 줄에 실려 나오므로, 아래의 "없다"는 줄을 못 읽어서가 아니다.
    expect(loginServers.some((row) => row.includes(CLIENT_ID))).toBe(true);
    expect(loginServerChanges.some((row) => row.includes(CLIENT_ID))).toBe(true);
    expect(siteChanges.some((row) => row.includes(LOGIN_SERVER))).toBe(true);

    for (const row of [...loginServers, ...loginServerChanges, ...siteChanges]) {
      expect(row).not.toContain(secret);
    }
  });
});
