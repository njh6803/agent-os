// 등록부터 위젯 테스트 페이지까지 브라우저로 한 번 끝까지 간다(portal-admin 티켓 17, 명세 "Testing Decisions"의 "브라우저로 끝까지 가는 시험").
// 규칙(칸 검사, 저장 번호, 열림 판정의 갈래)은 앞 티켓들의 서버 시험과 화면 부품 시험이 보고, 이 시험은 길이 이어졌는지만 본다. 관리 화면,
// 위젯 관리 화면, 방문자용 주소가 같은 이름(`127.0.0.1`)의 다른 포트에 서 있어, 관리 화면에서 한 로그인이 셋에 같이 실린다(준비는
// `stack.ts`). 이 파일은 파일 이름이 가장 뒤라 앞의 시험들이 본 사이트 목록에 이 시험이 등록한 사이트가 끼지 않는다.
//
// 시험이 둘로 나뉘지 않고 하나인 까닭은 단계가 앞 단계가 만든 상태(로그인, 등록한 사이트)에 기대기 때문이다. 단계마다 `test.step` 이라
// 실패한 단계 이름이 보고서에 선다.

import { ISSUER, readSiteChanges } from "@agent-os/e2e-stack";
import { INITIAL_NOTICE_SUMMARY } from "@agent-os/portal-policy";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { stack } from "./env.ts";

const FIRST = "walk-first";
const CLOSED = "walk-closed";
// 사이트 파일에 없는 발급자(준비의 사이트 파일에는 `ISSUER` 와 로그인 서버 시험의 `LOGIN_SITE_ISSUER` 만 든다).
const MISSING_ISSUER = "https://missing.walkthrough.example";
const HEADING = "끝까지 간 위젯";
const SUMMARY = "끝까지 가는 시험이 적은 짧은 고지";
const COVER_TITLE = "질문하기 전에 읽어 주세요";
const ACKNOWLEDGE = "확인하고 질문하기";

/** 양식 옆의 미리보기 그림. 위젯을 그림 하나로 묶어 이름을 붙인 것이다. */
function preview(page: Page): Locator {
  return page.getByRole("img", { name: "미리보기, 저장하지 않은 값으로 그린 위젯" });
}

/** 양식 아래의 저장 띠. 저장 단추와 바뀐 칸의 수가 든다. */
function saveBar(page: Page): Locator {
  return page.getByRole("group", { name: "저장" });
}

/** 사이트를 등록 화면에서 등록한다. 이름과 에이전트와 발급자만 적고 위젯 테스트 페이지에 담은 채 익명으로 둔다. */
async function register(page: Page, name: string, issuer: string): Promise<void> {
  const { appUrl } = stack();
  await page.goto(`${appUrl}/new`);
  await page.getByRole("textbox", { name: /^사이트 이름/ }).fill(name);
  await page.getByRole("textbox", { name: /^에이전트/ }).fill("echo");
  await page.getByRole("tab", { name: /^위젯 테스트 페이지/ }).click();
  await expect(page.getByRole("checkbox", { name: /위젯 테스트 페이지에 담는다/ })).toBeChecked();
  await expect(page.getByRole("radio", { name: /^익명/ })).toBeChecked();
  await page.getByRole("textbox", { name: /^발급자/ }).fill(issuer);
  await saveBar(page).getByRole("button", { name: "등록" }).click();
  await expect(page).toHaveURL(`${appUrl}/sites/${name}`);
}

/** 포커스가 있는 요소가 그 자리 안에 있는가. 위젯의 그림자 뿌리 안에 있으면 문서의 활성 요소는 그 위젯 요소이므로 이 자리 안이다. */
function focusInside(area: Locator): Promise<boolean> {
  return area.evaluate((element) => element.contains(document.activeElement));
}

test("등록한 사이트가 위젯 테스트 페이지의 위젯이 되고, 사이트 파일에 없는 발급자는 저장되지만 열리지 않는다", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const {
    appUrl,
    adminUrl,
    portalOrigin,
    accountName,
    accountPassword,
    python,
    widgetAdminDatabaseUrl,
  } = stack();

  await test.step("1. 로그인하지 않은 브라우저에는 문과 로그인이 필요하다는 화면만 보인다", async () => {
    await page.goto(`${portalOrigin}/portal/`);
    await expect(page.locator("#pp-door-signin")).toBeVisible();
    await expect(page.locator("#pp-tester")).toBeHidden();
    await expect(page.locator("agent-os-widget")).toHaveCount(0);

    await page.goto(`${appUrl}/sites`);
    await expect(page.getByRole("heading", { name: "로그인이 필요하다" })).toBeVisible();
    await expect(page.getByRole("link", { name: /관리 화면에서 로그인/ })).toHaveAttribute(
      "href",
      `${adminUrl}/`,
    );
    await expect(page.getByText(accountName, { exact: true })).toHaveCount(0);
  });

  await test.step("2. 관리 화면에서 운영자 계정으로 로그인한다", async () => {
    await page.goto(adminUrl);
    await page.getByLabel("계정 이름", { exact: true }).fill(accountName);
    await page.getByLabel("비밀번호", { exact: true }).fill(accountPassword);
    await page.getByRole("button", { name: "로그인", exact: true }).click();
    await expect(page).toHaveURL(`${adminUrl}/`);
    await expect(page.getByLabel("계정 이름", { exact: true })).toHaveCount(0);
  });

  await test.step("3. 위젯 관리 화면에서 사이트 하나를 등록한다. 위젯 테스트 페이지에 담고 익명으로 둔다", async () => {
    // 같은 브라우저 문맥이라 관리 화면에서 한 로그인이 위젯 관리 화면에도 실려 로그인이 필요하다는 화면이 서지 않는다.
    await register(page, FIRST, ISSUER);
    await expect(page.getByRole("heading", { name: FIRST })).toBeVisible();
    await expect(page.getByRole("button", { name: new RegExp(accountName) })).toBeVisible();
  });

  await test.step("4. 위젯의 이름과 고지의 짧은 줄을 고치면 저장하기 전에 미리보기가 바뀌고, Tab 은 미리보기 안에 서지 않고 저장 단추에 닿는다", async () => {
    await page.getByRole("tab", { name: /^글/ }).click();
    await page.getByRole("textbox", { name: /^위젯의 이름/ }).fill(HEADING);
    await page.getByRole("tab", { name: /^고지/ }).click();
    await page.getByRole("textbox", { name: /^고지의 짧은 줄/ }).fill(SUMMARY);

    // 저장하지 않았는데 미리보기의 위젯이 고친 이름으로 그려진다.
    await expect(preview(page).getByText(HEADING)).toBeVisible();
    await expect(preview(page).getByText(SUMMARY)).toBeVisible();
    const bar = saveBar(page);
    await expect(bar.getByText("바뀐 칸 2개")).toBeVisible();

    // 화면의 조작을 문서 처음부터 끝까지 Tab 으로 돈다. 포커스가 미리보기 안에 한 번도 서지 않고 저장 단추에는 닿는다.
    // 입력칸에서 포커스만 빼면 Tab 의 출발점이 그 칸에 남으므로, 문서 맨 앞에 잠깐 둔 요소에 포커스를 주고 지워 출발점을 문서 처음으로 옮긴다.
    await page.evaluate(() => {
      const anchor = document.createElement("div");
      anchor.tabIndex = -1;
      document.body.prepend(anchor);
      anchor.focus();
      anchor.remove();
    });
    const save = bar.getByRole("button", { name: "저장" });
    let reachedSave = false;
    let wrapped = false;
    for (let pressed = 0; pressed < 150 && !wrapped; pressed += 1) {
      await page.keyboard.press("Tab");
      expect(
        await focusInside(preview(page)),
        `포커스가 미리보기 안에 섰다(Tab ${String(pressed + 1)}번째)`,
      ).toBe(false);
      if (await save.evaluate((button) => button === document.activeElement)) {
        reachedSave = true;
      }
      // 마지막 조작을 지나면 포커스가 문서 처음으로 돌아가 몸통에 선다.
      wrapped = await page.evaluate(() => document.activeElement === document.body);
    }
    expect(wrapped, "Tab 이 마지막 조작을 지나 문서 처음으로 돌아온다").toBe(true);
    expect(reachedSave, "저장 단추에 Tab 이 닿는다").toBe(true);
  });

  await test.step("5. 저장한다", async () => {
    await saveBar(page).getByRole("button", { name: "저장" }).click();
    await expect(page.getByText("저장했다. 다음에 위젯을 여는 사람부터 바뀐다.")).toBeVisible();
  });

  await test.step("6. 위젯 테스트 페이지의 위젯이 고친 이름과 고지로 그려지고 질문 하나에 출력이 선다", async () => {
    // 아무것도 다시 띄우지 않았다. 위젯 테스트 페이지는 요청마다 위젯 관리 서버에서 사이트의 목록을 받는다.
    await page.goto(`${portalOrigin}/portal/?site=${FIRST}`);
    const widget = page.locator("agent-os-widget");
    await expect(widget).toHaveAttribute("site", FIRST);
    await expect(widget.getByRole("heading", { name: HEADING })).toBeVisible();

    // 고지의 짧은 줄은 위젯 아래쪽의 고지 줄에 서고, 질문 전에는 고지 전문을 담은 덮개가 입력을 막는다.
    await expect(widget.getByRole("group", { name: "고지" }).getByText(SUMMARY)).toBeVisible();
    const cover = page.getByRole("dialog", { name: COVER_TITLE });
    await expect(cover).toBeVisible();
    await cover.getByRole("button", { name: ACKNOWLEDGE }).click();
    await expect(cover).toBeHidden();

    await page.getByRole("textbox", { name: "질문" }).fill("walkthrough");
    await page.getByRole("button", { name: "보내기" }).click();
    await expect(page.getByText("출력: chars:11")).toBeVisible();
  });

  await test.step("7. 위젯 쪽 데이터베이스의 바꾼 기록에 계정 이름과 이전 값과 새 값이 남는다", () => {
    const changes = readSiteChanges(python, widgetAdminDatabaseUrl, FIRST);
    expect(changes.map(({ action }) => action)).toEqual(["create", "update"]);
    expect(changes.map(({ account }) => account)).toEqual([accountName, accountName]);
    const [create, update] = changes;
    // 등록은 값이 있는 칸마다 새 값을 남긴다. 위젯의 이름은 등록 때 비워 두었으므로 이 기록에 없고, 고지의 짧은 줄은
    // 등록 화면이 채워 둔 AI 안내가 남는다.
    expect(create?.changes).toMatchObject({
      agent: { after: "echo" },
      notice_summary: { after: INITIAL_NOTICE_SUMMARY },
    });
    expect(create?.changes).not.toHaveProperty("heading");
    // 고침은 바뀐 칸마다 이전 값과 새 값을 남긴다. 위젯의 이름은 비어 있던 칸이고 짧은 줄은 등록 때의 AI 안내였다.
    expect(update?.changes).toMatchObject({
      heading: { before: null, after: HEADING },
      notice_summary: { before: INITIAL_NOTICE_SUMMARY, after: SUMMARY },
    });
  });

  await test.step("8. 사이트 파일에 없는 발급자의 사이트는 저장되지만 열리지 않음으로 알려지고 위젯 테스트 페이지에는 없다", async () => {
    await register(page, CLOSED, MISSING_ISSUER);

    await page.goto(`${appUrl}/sites`);
    // 목록의 그 줄에 "열리지 않음"이 서고 첫 사이트의 줄에는 서지 않는다. 창 폭에 따라 표나 카드 하나만 보이므로 보이는 것을 센다.
    const closedRow = page.getByRole("row", { name: new RegExp(CLOSED) });
    await expect(closedRow.getByText("열리지 않음")).toBeVisible();
    await expect(page.getByRole("row", { name: new RegExp(FIRST) })).not.toContainText(
      "열리지 않음",
    );
    // 표 위에 그 까닭의 알림이 선다. 위젯 관리 서버가 실제 위젯 테스트 페이지 서버에 물어 받은 까닭이다.
    const notice = page
      .getByRole("status")
      .filter({ hasText: "위젯 테스트 페이지가 열지 않는 사이트가 있다" });
    await expect(notice).toContainText(`${CLOSED}: 발급자 ${MISSING_ISSUER}이 사이트 파일에 없다`);
    await expect(notice).not.toContainText(FIRST);

    // 위젯 테스트 페이지의 사이트 고르기에는 그 사이트가 없고 첫 사이트는 그대로 열린다.
    await page.goto(`${portalOrigin}/portal/`);
    await expect(page.locator("agent-os-widget")).toHaveAttribute("site", FIRST);
    await expect(page.locator(`#pp-site option[value="${FIRST}"]`)).toHaveCount(1);
    await expect(page.locator(`#pp-site option[value="${CLOSED}"]`)).toHaveCount(0);
  });
});
