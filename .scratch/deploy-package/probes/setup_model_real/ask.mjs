// 위젯 테스트 페이지에서 한 질문을 하고 가짜 모델 서버의 답이 화면에 오는지 본다(티켓 06). `probe.py` 가 부른다.
// 인자는 서버 이름, 서버의 바깥 주소, 계정 이름, 기다릴 답, 처음이면 `register` 다. 비밀번호는 표준 입력으로 받는다.
// `register` 면 위젯 관리 화면에서 계산 에이전트의 사이트를 먼저 등록한다. 끝까지 가면 마지막 줄에 `answered` 를
// 찍는다. `@playwright/test` 는 web 작업공간의 것을 빌려 쓴다.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(
  new URL("../../../../web/apps/widget-admin-ui/package.json", import.meta.url),
);
const { chromium, expect } = require("@playwright/test");

const [serverName, address, accountName, answer, mode] = process.argv.slice(2);
const password = readFileSync(0, "utf-8").trim();
const admin = `https://${serverName}:8443`;
const widgetAdmin = `https://${serverName}:8444`;

// 서버 이름은 DNS 에 없어 서버의 바깥 주소로 풀고, 자체 서명 인증서를 받는다. 셸의 프록시 변수는 뺀다
// (`setup_real/register_site.mjs` 와 같다).
const browser = await chromium.launch({
  args: [`--host-resolver-rules=MAP ${serverName} ${address}`],
  env: Object.fromEntries(Object.entries(process.env).filter(([name]) => !/proxy/i.test(name))),
});
try {
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);

  await page.goto(`${admin}/`);
  await page.getByLabel("계정 이름", { exact: true }).fill(accountName);
  await page.getByLabel("비밀번호", { exact: true }).fill(password);
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  await expect(page.getByLabel("계정 이름", { exact: true })).toHaveCount(0);
  console.log("logged-in");

  if (mode === "register") {
    await page.goto(`${widgetAdmin}/new`);
    await page.getByRole("textbox", { name: /^사이트 이름/ }).fill("main");
    await page.getByRole("textbox", { name: /^에이전트/ }).fill("calc");
    await page.getByRole("tab", { name: /^위젯 테스트 페이지/ }).click();
    await page.getByRole("textbox", { name: /^발급자/ }).fill(`https://${serverName}`);
    await page.getByRole("group", { name: "저장" }).getByRole("button", { name: "등록" }).click();
    await expect(page).toHaveURL(`${widgetAdmin}/sites/main`);
    console.log("registered");
  }

  await page.goto(`https://${serverName}/portal/`);
  // 고지 덮개는 처음 온 브라우저에만 뜬다. 이 문맥은 매번 새것이라 늘 뜬다.
  const cover = page.getByRole("dialog", { name: "질문하기 전에 읽어 주세요" });
  await cover.getByRole("button", { name: "확인하고 질문하기" }).click();
  const before = await page.getByText(answer).count();
  await page.getByRole("textbox", { name: "질문" }).fill("2 더하기 3은?");
  await page.getByRole("button", { name: "보내기" }).click();
  // 답은 화면의 한 곳보다 많은 곳에 그려진다(첫 실행에서 2였다. 그 실행의 출력을 손으로 봤다). 늘었는지만 본다.
  try {
    await expect
      .poll(() => page.getByText(answer).count(), { timeout: 60_000 })
      .toBeGreaterThan(before);
  } catch (error) {
    // 답이 오지 않으면 화면에 무엇이 떴는지 남긴다. 화면의 글에는 비밀 값이 없다.
    console.error(`답 전 개수 ${before}, 화면:\n${await page.locator("body").innerText()}`);
    throw error;
  }
  console.log("answered");
} finally {
  await browser.close();
}
