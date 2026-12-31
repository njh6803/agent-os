// 위젯 관리 화면에서 `setup` 이 알려 준 발급자로 사이트를 등록하고, 위젯 테스트 페이지에 위젯이 뜨는지 본다(티켓 05).
// `probe.py` 가 부른다. 인자는 서버 이름, 서버의 바깥 주소, 발급자, 계정 이름이고 비밀번호는 표준 입력으로 받는다.
// 끝까지 가면 마지막 줄에 `widget-shown` 을 찍는다. 그 밖에는 어디서 멈췄는지 오류를 내고 0 이 아닌 값으로 끝난다.
// `@playwright/test` 는 web 작업공간의 것을 빌려 쓴다.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(
  new URL("../../../../web/apps/widget-admin-ui/package.json", import.meta.url),
);
const { chromium, expect } = require("@playwright/test");

const [serverName, address, issuer, accountName] = process.argv.slice(2);
const password = readFileSync(0, "utf-8").trim();
const admin = `https://${serverName}:8443`;
const widgetAdmin = `https://${serverName}:8444`;

// 서버 이름은 DNS 에 없어 서버의 바깥 주소로 풀고, 자체 서명 인증서를 받는다.
// 셸의 프록시 변수를 빼고 띄운다. 그 변수가 있으면 `--no-proxy-server` 를 줘도 이름으로 여는 주소가
// ERR_CONNECTION_RESET 이었다(2026-12-31, 클라우드 컨테이너에서 손으로 봤다).
const browser = await chromium.launch({
  args: [`--host-resolver-rules=MAP ${serverName} ${address}`],
  env: Object.fromEntries(Object.entries(process.env).filter(([name]) => !/proxy/i.test(name))),
});
try {
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);

  await page.goto(`${admin}/`);
  await page.getByLabel("계정 이름", { exact: true }).fill(accountName);
  await page.getByLabel("비밀번호", { exact: true }).fill(password);
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  await expect(page.getByLabel("계정 이름", { exact: true })).toHaveCount(0);
  console.log("logged-in");

  // 사이트가 없는 위젯 테스트 페이지에는 위젯의 고지 덮개가 없다(대조).
  await page.goto(`https://${serverName}/portal/`);
  await expect(page.getByText("열 수 있는 사이트가 없다.")).toBeVisible();
  const cover = page.getByRole("dialog", { name: "질문하기 전에 읽어 주세요" });
  await expect(cover).toHaveCount(0);
  console.log("no-widget-before-register");

  await page.goto(`${widgetAdmin}/new`);
  await page.getByRole("textbox", { name: /^사이트 이름/ }).fill("main");
  await page.getByRole("textbox", { name: /^에이전트/ }).fill("assistant");
  await page.getByRole("tab", { name: /^위젯 테스트 페이지/ }).click();
  await expect(page.getByRole("checkbox", { name: /위젯 테스트 페이지에 담는다/ })).toBeChecked();
  await page.getByRole("textbox", { name: /^발급자/ }).fill(issuer);
  await page.getByRole("group", { name: "저장" }).getByRole("button", { name: "등록" }).click();
  await expect(page).toHaveURL(`${widgetAdmin}/sites/main`);
  console.log("registered");

  await page.goto(`https://${serverName}/portal/`);
  await expect(cover).toBeVisible();
  await cover.getByRole("button", { name: "확인하고 질문하기" }).click();
  await expect(page.getByRole("textbox", { name: "질문" })).toBeVisible();
  console.log("widget-shown");
} finally {
  await browser.close();
}
