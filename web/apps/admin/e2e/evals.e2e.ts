// 평가 메뉴의 첫 화면과 결과 화면(answer-eval 티켓 16·20, 명세 Testing Decisions 3)과 평가 세트 파일 올리기(티켓 17).
// 관리 API로 평가 세트를 만들고 평가를 시작하면 실제 worker 가 돌리고, 첫 화면에서 '새로 고침'으로 끝난 것을 본 뒤
// 결과 화면을 열어 읽고, 돌아와 지운다. 모델은 부르지 않는다. 픽스처 에이전트 echo 는 요청을
// "echo:<요청>"으로 되돌리고(stack.ts), 세트의 항목은 그 글귀가 답에 있는지만 검사한다.

import { expect, test } from "@playwright/test";
import { createEvaluationSet, startEvaluation } from "./channel";
import { stack } from "./env";
import { openSection, signInTo } from "./screen";

const emptySettings = {
  judging_instructions: "",
  reading: { tool: "", document: "", text: "", title: "", updated_at: "", source_line: "" },
};

test("관리 API로 시작한 평가가 끝나면 첫 화면에서 결과 화면을 열어 숫자와 조건을 읽고, 지우면 사라진다", async ({
  page,
  request,
}) => {
  const { adminUrl } = stack();
  const name = `e2e 평가 ${String(Date.now())}`;
  const setId = await createEvaluationSet(request, {
    name,
    items: ["first", "second"].map((id) => ({
      id,
      request: `${id} 의 평가 요청`,
      evidence: [],
      tools: { required: [], forbidden: [] },
      phrases: { required: ["echo:"], forbidden: [] },
    })),
    settings: emptySettings,
  });

  await signInTo(page, `${adminUrl}/`);
  await openSection(page, "평가");
  await expect(page.getByRole("tab", { name: /^평가 \d+$/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );

  await page.getByRole("tab", { name: /^평가 세트/ }).click();
  await expect(page).toHaveURL(`${adminUrl}/evals?tab=sets`);
  await expect(
    page.getByRole("table", { name: "평가 세트" }).getByRole("row").filter({ hasText: name }),
  ).toContainText("2개");
  await page.getByRole("tab", { name: /^평가 \d+$/ }).click();

  await startEvaluation(request, {
    set_id: setId,
    version: 1,
    agent: "echo",
    model: "claude-opus-5",
    rounds: 1,
    approved_tools: [],
    model_card: {},
  });
  const row = page.getByRole("table", { name: "평가" }).getByRole("row").filter({ hasText: name });
  await expect(async () => {
    await page.getByRole("button", { name: "새로 고침" }).click();
    await expect(row).toContainText("끝남", { timeout: 1000 });
  }).toPass({ timeout: 60_000 });
  await expect(row).toContainText("판정 기준 없음");
  await expect(row).not.toContainText("실패");

  // 시작한 때가 결과 화면으로 가는 링크다
  await row.getByRole("link").click();
  await expect(page).toHaveURL(/\/evals\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: `${name} 판 1` })).toBeVisible();
  const numbers = page.getByRole("table", { name: "숫자" });
  await expect(numbers.getByRole("row").filter({ hasText: "정답률" })).toContainText(
    "판정 기준이 붙은 항목이 없다.",
  );
  await expect(numbers.getByRole("row").filter({ hasText: "글귀 검사" })).toContainText("100%");
  await page.getByRole("tab", { name: "조건과 모델카드" }).click();
  await expect(page).toHaveURL(/\?tab=conditions$/);
  await expect(
    page
      .getByRole("table", { name: "시작할 때 고른 것" })
      .getByRole("row")
      .filter({
        has: page.getByRole("rowheader", { name: "에이전트", exact: true }),
      }),
  ).toContainText("echo");
  await page.getByRole("link", { name: "평가", exact: true }).last().click();
  await expect(page).toHaveURL(`${adminUrl}/evals`);

  await row.getByRole("button", { name: /평가의 동작$/ }).click();
  await page.getByRole("menuitem", { name: "삭제" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "평가 삭제" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(row).toHaveCount(0);
});

test("평가 세트 파일을 올리면 저장되고 그 세트의 화면에서 항목을 읽는다", async ({
  page,
  request,
}) => {
  const { adminUrl } = stack();
  const name = `e2e 올리기 ${String(Date.now())}`;
  // 평가 세트가 하나도 없으면 탭 대신 빈 화면이 선다. 이 시험이 혼자 돌아도 탭이 서도록 세트 하나를 먼저 만든다.
  await createEvaluationSet(request, {
    name: `${name} 앞선 세트`,
    items: [],
    settings: emptySettings,
  });
  const lines = [
    { id: "first", request: "첫 번째 올린 요청", phrases: { required: ["echo:"] } },
    { id: "second", request: "두 번째 올린 요청", type: "인사", criterion: "인사한다." },
  ];

  await signInTo(page, `${adminUrl}/`);
  await openSection(page, "평가");
  await page.getByRole("tab", { name: /^평가 세트/ }).click();
  await page.getByRole("button", { name: "파일 올리기" }).click();
  await page.getByLabel("평가 세트 파일").setInputFiles({
    name: "e2e.jsonl",
    mimeType: "application/jsonl",
    buffer: Buffer.from(lines.map((line) => JSON.stringify(line)).join("\n"), "utf-8"),
  });
  const dialog = page.getByRole("dialog", { name: "파일 올리기" });
  await expect(dialog).toContainText("항목 2개, 판정 기준 1개.");
  await dialog.getByLabel("이름").fill(name);
  await dialog.getByRole("button", { name: "저장" }).click();
  await expect(dialog).toHaveCount(0);

  await page.getByRole("link", { name, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`^${adminUrl}/evals/sets/[0-9a-f-]{36}$`));
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  const items = page.getByRole("table", { name: "항목" });
  await expect(items.getByRole("row").filter({ hasText: "first" })).toContainText(
    "첫 번째 올린 요청",
  );
  await expect(items.getByRole("row").filter({ hasText: "second" })).toContainText("판정 기준");
});
