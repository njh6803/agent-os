// 통합 배포 안내의 브라우저 단계를 안내가 적은 글자로 누른다(deploy-package 티켓 12). `probe.py` 가 부른다.
// 인자는 단계(`login`·`plugins`·`ask`), 서버 이름, 서버의 바깥 주소, 계정 이름, 발급자다. 비밀번호는 표준 입력의
// 첫 줄(Agent OS)과 둘째 줄(문서 검색 서버)로 받는다. 단계마다 지난 자리를 한 줄씩 찍는다.
// `@playwright/test` 는 web 작업공간의 것을 빌려 쓴다.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(
  new URL("../../../../web/apps/widget-admin-ui/package.json", import.meta.url),
);
const { chromium, expect } = require("@playwright/test");

const [stage, serverName, address, accountName, issuer] = process.argv.slice(2);
const [password, searchPassword] = readFileSync(0, "utf-8").split("\n");
const admin = `https://${serverName}:8443`;
const widgetAdmin = `https://${serverName}:8444`;
const searchAdmin = `https://${serverName}:8445`;

// 서버 이름은 DNS 에 없어 서버의 바깥 주소로 풀고, 자체 서명 인증서를 받는다. 셸의 프록시 변수는 뺀다.
const browser = await chromium.launch({
  args: [`--host-resolver-rules=MAP ${serverName} ${address}`],
  env: Object.fromEntries(Object.entries(process.env).filter(([name]) => !/proxy/i.test(name))),
});

let page;

async function newPage() {
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  page = await context.newPage();
  page.setDefaultTimeout(60_000);
  return page;
}

// serve 를 다시 만든 뒤 잠깐은 프록시의 답이 502 라, 로그인 칸이 뜰 때까지 다시 연다(사람의 새로 고침).
async function login(target, url, secret) {
  await expect(async () => {
    await target.goto(url);
    await expect(target.getByLabel("계정 이름", { exact: true })).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 90_000 });
  await target.getByLabel("계정 이름", { exact: true }).fill(accountName);
  await target.getByLabel("비밀번호", { exact: true }).fill(secret);
  await target.getByRole("button", { name: "로그인", exact: true }).click();
  await expect(target.getByLabel("계정 이름", { exact: true })).toHaveCount(0);
}

try {
  const first = await newPage();
  if (stage === "login") {
    // 4-5 와 4-6 의 로그인과 플러그인 화면
    await login(first, `${admin}/`, password);
    console.log("admin-logged-in");
    for (const name of ["assistant", "doc-search", "cite-sources"]) {
      await expect(first.getByRole("switch", { name, exact: true })).toBeChecked();
      console.log(`enabled-${name}`);
    }
    await expect(first.getByText("붙음", { exact: true }).first()).toBeVisible();
    console.log("reached-before-link");
    const search = await newPage();
    await login(search, `${searchAdmin}/`, searchPassword);
    console.log("search-admin-logged-in");
  }
  if (stage === "plugins") {
    // 검색 토큰을 이은 뒤의 플러그인 화면. 모델 행과 doc-search 행이 모두 붙는다.
    await login(first, `${admin}/`, password);
    await expect(first.getByText("붙음", { exact: true })).toHaveCount(2);
    console.log("reached-both");
  }
  if (stage === "ask") {
    // 4-9 사이트 등록과 4-10 질문
    // 8444 에는 로그인 칸이 없다. 로그인 없이 열면 관리 화면의 로그인을 안내한다(대조).
    const stranger = await newPage();
    await stranger.goto(`${widgetAdmin}/`);
    await expect(stranger.getByText("로그인이 필요하다").first()).toBeVisible();
    await expect(stranger.getByText("관리 화면에서 로그인").first()).toBeVisible();
    console.log("widget-admin-needs-admin-login");
    page = first;
    await login(first, `${admin}/`, password);
    await first.goto(`${widgetAdmin}/`);
    await first.getByRole("link", { name: "사이트 등록" }).first().click();
    await first.getByRole("textbox", { name: /^사이트 이름/ }).fill("main");
    await first.getByRole("textbox", { name: /^에이전트/ }).fill("assistant");
    await first.getByRole("tab", { name: /^글/ }).click();
    await first.getByRole("textbox", { name: /^위젯의 이름/ }).fill("문서 도우미");
    await first.getByRole("tab", { name: /^고지/ }).click();
    await expect(first.getByRole("textbox", { name: /^고지 전문/ })).not.toHaveValue("");
    console.log("notice-prefilled");
    await first.getByRole("tab", { name: /^위젯 테스트 페이지/ }).click();
    await expect(
      first.getByRole("checkbox", { name: /위젯 테스트 페이지에 담는다/ }),
    ).toBeChecked();
    await first.getByRole("textbox", { name: /^발급자/ }).fill(issuer);
    await expect(first.getByText("익명", { exact: true }).first()).toBeVisible();
    await first.getByRole("button", { name: "등록", exact: true }).click();
    await expect(first).toHaveURL(`${widgetAdmin}/sites/main`);
    console.log("registered");

    // 로그인이 없는 브라우저에서 보이는 것(대조)
    const outsider = await newPage();
    await outsider.goto(`https://${serverName}/`);
    await expect(outsider.getByText("관리 화면에서 로그인").first()).toBeVisible();
    await expect(outsider.getByText("다시 확인").first()).toBeVisible();
    console.log("login-needed-without-session");

    page = first;
    await first.goto(`https://${serverName}/`);
    await first.getByRole("button", { name: "확인하고 질문하기" }).click();
    await first.getByRole("textbox", { name: "질문" }).fill("육아휴직은 얼마나 쓸 수 있나요?");
    await first.getByRole("button", { name: "보내기" }).click();
    await expect(first.getByText("육아휴직은 자녀 1명당").first()).toBeVisible({ timeout: 120_000 });
    await expect(first.getByText("출처").first()).toBeVisible();
    console.error(`답 뒤의 화면:\n${(await first.locator("body").innerText()).slice(-1500)}`);
    console.log("answered-with-sources");
  }
} catch (error) {
  // 어디서 멈췄는지 보게 화면의 글을 남긴다. 화면의 글에는 비밀 값이 없다.
  console.error(`화면:\n${(await page.locator("body").innerText()).slice(0, 3000)}`);
  throw error;
} finally {
  await browser.close();
}
