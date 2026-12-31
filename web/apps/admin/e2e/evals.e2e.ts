// 평가 메뉴의 첫 화면(answer-eval 티켓 16, 명세 Testing Decisions 3). 관리 API로 평가 세트를 만들고 평가를 시작하면 실제
// worker 가 돌리고, 첫 화면에서 '새로 고침'으로 끝난 것을 보고 지운다. 모델은 부르지 않는다. 픽스처 에이전트 echo 는 요청을
// "echo:<요청>"으로 되돌리고(stack.ts), 세트의 항목은 그 글귀가 답에 있는지만 검사한다.
//
// 평가 시작 창(티켓 19)의 흐름은 worker 를 끈 채 화면에서 시작해 알림과 줄에 선 것을 보고, worker 를 다시 켜 '새로 고침'으로
// 끝난 것을 본다. 모델은 고르기만 하고 부르지 않는다(echo 는 `llm()` 을 부르지 않는다).

import { expect, test } from "@playwright/test";
import { controlWorker, createEvaluationSet, startEvaluation } from "./channel";
import { stack } from "./env";
import { openSection, signInTo } from "./screen";

/** echo 가 모델 없이 끝까지 도는 세트. 항목 둘이고 답에 "echo:" 가 있는지만 검사한다. */
function echoSet(name: string) {
  return {
    name,
    items: ["first", "second"].map((id) => ({
      id,
      request: `${id} 의 평가 요청`,
      evidence: [],
      tools: { required: [], forbidden: [] },
      phrases: { required: ["echo:"], forbidden: [] },
    })),
    settings: {
      judging_instructions: "",
      reading: { tool: "", document: "", text: "", title: "", updated_at: "", source_line: "" },
    },
  };
}

test("관리 API로 시작한 평가가 첫 화면에 보이고, 새로 고치면 끝난 것이 보이며 지우면 사라진다", async ({
  page,
  request,
}) => {
  const { adminUrl } = stack();
  const name = `e2e 평가 ${String(Date.now())}`;
  const setId = await createEvaluationSet(request, echoSet(name));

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

  await row.getByRole("button", { name: /평가의 동작$/ }).click();
  await page.getByRole("menuitem", { name: "삭제" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "평가 삭제" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(row).toHaveCount(0);
});

test("화면에서 시작한 평가는 worker 가 없으면 알림과 함께 줄에 서고, worker 를 켜고 새로 고치면 끝난다", async ({
  page,
  request,
}) => {
  const { adminUrl } = stack();
  // worker 를 껐다 켜고 실행까지 기다려, 느린 러너에서는 기본 시험 제한(30초)이 모자랄 수 있다.
  test.slow();
  const name = `e2e 시작 창 ${String(Date.now())}`;
  await createEvaluationSet(request, echoSet(name));

  await controlWorker(request, "stop");
  try {
    await signInTo(page, `${adminUrl}/`);
    await openSection(page, "평가");
    await expect(page.getByText("평가를 돌리는 worker가 떠 있지 않다")).toBeVisible();

    await page.getByRole("button", { name: "평가 시작" }).click();
    const dialog = page.getByRole("dialog", { name: "평가 시작" });
    await dialog.getByRole("combobox", { name: "평가 세트" }).selectOption({ label: name });
    await dialog.getByRole("combobox", { name: "에이전트" }).selectOption("echo");
    await expect(dialog.getByText("항목 2개, 판정 기준 0개.")).toBeVisible();
    await dialog.getByRole("button", { name: "다음" }).click();
    await dialog.getByRole("combobox", { name: "모델" }).selectOption("claude-opus-5");
    await dialog.getByRole("button", { name: "다음" }).click();
    await dialog.getByRole("button", { name: "다음" }).click();
    await expect(dialog.getByText("실행 2번(항목 2개 × 1회)")).toBeVisible();
    await expect(dialog.getByText("평가를 돌리는 worker가 떠 있지 않다")).toBeVisible();
    await dialog.getByRole("button", { name: "평가 시작" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    const row = page
      .getByRole("table", { name: "평가" })
      .getByRole("row")
      .filter({ hasText: name });
    await expect(row).toContainText("기다리는 중");
  } finally {
    await controlWorker(request, "start");
  }

  const row = page.getByRole("table", { name: "평가" }).getByRole("row").filter({ hasText: name });
  await expect(async () => {
    await page.getByRole("button", { name: "새로 고침" }).click();
    await expect(row).toContainText("끝남", { timeout: 1000 });
  }).toPass({ timeout: 60_000 });
  await expect(row).not.toContainText("실패");

  await row.getByRole("button", { name: /평가의 동작$/ }).click();
  await page.getByRole("menuitem", { name: "삭제" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "평가 삭제" }).click();
  await expect(row).toHaveCount(0);
});
