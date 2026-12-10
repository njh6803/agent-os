// 백업 화면의 흐름(ops-backup-upgrade 티켓 10). 시스템 관리자가 옆 탐색의 "백업"을 열고, '지금 백업'을 누르면 서버가 202 로
// 받아 목록에 행이 하나 생긴다. 실제 serve, 시작 래퍼로 띄운 실제 next start, 실제 중계(rewrites)를 지난다.
//
// 성공한 백업의 내용은 보지 않는다. 이 serve 는 앞머리 없이 `pg_dump` 를 부르는데 윈도 개발 PC 에는 그 도구가 없어 실패한 행이
// 생기고(명세 Testing Decisions 4), 도구가 있는 환경(CI 의 리눅스 러너 등)에서는 성공할 수 있다. 그래서 "백업 중인 행이 하나
// 생기고, 끝나면 성공이나 실패다"까지 본다. 관리자 계정에 메뉴가 없는 것은 계정 흐름(accounts.e2e)이 새 관리자 계정으로 본다.

import { expect, test } from "@playwright/test";
import { stack } from "./env";
import { group, openSection, signInTo } from "./screen";

test("시스템 관리자는 백업 화면에서 '지금 백업'을 누르면 목록에 행이 하나 생기고, 지우면 사라진다", async ({
  page,
}) => {
  const { adminUrl } = stack();

  await signInTo(page, `${adminUrl}/`);
  await openSection(page, "백업");
  await expect(page.getByRole("heading", { level: 1, name: "백업", exact: true })).toBeVisible();
  const list = group(page, "백업 목록");
  await expect(list).toBeVisible();
  const rows = list.getByRole("row").or(list.getByRole("listitem"));
  // 표의 머리 행과 실패 까닭만 든 줄은 세지 않는다. 백업 날짜가 적힌 행과 가로줄 목록의 항목만 센다. 백업 중인 행에는
  // 메뉴 단추가 없어 단추로는 거를 수 없다.
  const dataRows = rows.filter({ hasText: /\d{4}-\d{2}-\d{2} \d{2}:\d{2}/ });
  const before = await dataRows.count();

  await page.getByRole("button", { name: "지금 백업", exact: true }).click();

  // 202 뒤 목록을 다시 읽어 행이 하나 늘고, 그 행은 백업 중이거나 이미 끝났다.
  await expect(dataRows).toHaveCount(before + 1);
  await expect(dataRows.first()).toContainText(/백업 중|성공|실패/);

  // 끝날 때까지 새로 고친 뒤(이 PC 에서는 곧 실패로 끝난다) 그 행을 지운다. 확인 창이 먼저 열린다.
  await expect(async () => {
    await page.getByRole("button", { name: "새로 고침", exact: true }).click();
    await expect(dataRows.first()).toContainText(/성공|실패/, { timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await dataRows
    .first()
    .getByRole("button", { name: /백업의 동작$/ })
    .click();
  await page.getByRole("menuitem", { name: "삭제", exact: true }).click();
  const confirm = page.getByRole("dialog", { name: "백업을 삭제한다" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "백업 삭제", exact: true }).click();
  await expect(confirm).toHaveCount(0);
  await expect(dataRows).toHaveCount(before);
});

// 예약의 흐름(ops-backup-upgrade 티켓 11). 매일 하루 한 번 도는 예약을 만들고, 끄고, 지운다. 같은 serve 를 다른 시험도 쓰므로
// 다른 줄과 겹치지 않는 시각(05:17)을 쓰고 그 줄만 본다. 예약이 정한 때에 서버가 백업을 만들어도 이 시험은 그 백업을 보지 않는다.
test("시스템 관리자는 백업 예약을 만들고 끄고 지운다", async ({ page }) => {
  const { adminUrl } = stack();

  await signInTo(page, `${adminUrl}/`);
  await openSection(page, "백업");
  const schedules = group(page, "백업 예약");
  await expect(schedules).toBeVisible();

  // 만든다. 처음 열린 창은 주기가 매일이고 시간대가 이 브라우저의 것이다. 시각만 고쳐 넣는다.
  await schedules.getByRole("button", { name: "예약 생성", exact: true }).first().click();
  const form = page.getByRole("dialog", { name: "백업 예약 생성" });
  await expect(form).toBeVisible();
  await form.getByLabel("시각", { exact: true }).fill("05:17");
  // 서버가 미리 보기 세 줄을 돌려주면 생성 단추가 눌린다.
  await expect(form.getByRole("region", { name: /^다음 실행/ }).getByRole("listitem")).toHaveCount(
    3,
  );
  await form.getByRole("button", { name: "생성", exact: true }).click();
  await expect(form).toHaveCount(0);

  // 표나 가로줄 목록에 그 예약의 스위치가 켜진 채 선다.
  const cadence = schedules.getByRole("switch", { name: "매일 05:17" });
  await expect(cadence).toBeChecked();

  // 끈다. 켜 둔 예약만 다음 실행을 보이므로 줄이 "꺼져 있다"로 바뀐다.
  await cadence.click();
  await expect(cadence).not.toBeChecked();
  await expect(schedules.getByText("꺼져 있다").first()).toBeVisible();

  // 지운다. 확인 창이 먼저 열린다.
  await schedules.getByRole("button", { name: "매일 05:17 예약의 동작" }).click();
  await page.getByRole("menuitem", { name: "삭제", exact: true }).click();
  const confirm = page.getByRole("dialog", { name: "매일 05:17 예약을 삭제한다" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "예약 삭제", exact: true }).click();
  await expect(confirm).toHaveCount(0);
  await expect(schedules.getByRole("switch", { name: "매일 05:17" })).toHaveCount(0);
});
