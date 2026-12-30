// 로그아웃한 페이지(portal-login 티켓 02). 새 창의 페이지가 브라우저에서 창을 닫는지만 본다. 끝점의 갈래와 쿠키를 든 로그아웃은
// 서버 시험(`server/handler.test.ts`)이 본다. 로그인까지 거친 로그아웃은 `e2e/login.e2e.ts` 가 보고, 이 시험에는 브라우저에 로그인
// 상태 쿠키를 심는 길을 두지 않는다.

import { stack } from "./env.ts";
import { expect, test } from "./fixtures.ts";

// 로그아웃한 페이지는 누구에게나 답한다. 운영자 로그인이 필요 없다.
test.use({ signedIn: false });

/** 항목이 있는지는 보지 않으므로 이름은 꼴만 맞으면 된다. */
function doneUrl(): string {
  return `${stack().portalOrigin}/portal/logout/corp/done`;
}

test("로그아웃한 페이지를 탭에서 바로 열면 로그아웃했다와 닫으라는 글이 남는다", async ({
  page,
}) => {
  await page.goto(doneUrl());

  await expect(page.getByText("로그아웃했다", { exact: true })).toBeVisible();
  await expect(page.getByText("이 창을 닫고 위젯 테스트 페이지로 돌아간다.")).toBeVisible();
  // 페이지가 열지 않았고 방문 기록이 둘(빈 탭과 이 주소)인 탭이라 브라우저가 닫기를 거절한다
  // (`.scratch/portal-login/probes/browser_flow/README.md` 의 대조).
  expect(page.isClosed()).toBe(false);
});

test("위젯 테스트 페이지의 페이지가 연 로그아웃한 페이지의 창은 스스로 닫힌다", async ({
  page,
}) => {
  await page.goto(`${stack().portalOrigin}/portal/`);
  const opened = page.waitForEvent("popup");

  await page.evaluate((url) => {
    window.open(url);
  }, doneUrl());
  const popup = await opened;

  await expect.poll(() => popup.isClosed()).toBe(true);
});
