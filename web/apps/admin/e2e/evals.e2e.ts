// 평가 메뉴의 첫 화면과 결과 화면(answer-eval 티켓 16·20, 명세 Testing Decisions 3)과 평가 세트 파일 올리기(티켓 17).
// 관리 API로 평가 세트를 만들고 평가를 시작하면 실제 worker 가 돌리고, 첫 화면에서 '새로 고침'으로 끝난 것을 본 뒤
// 결과 화면을 열어 읽고, 돌아와 지운다. 모델은 부르지 않는다. 픽스처 에이전트 echo 는 요청을
// "echo:<요청>"으로 되돌리고(stack.ts), 세트의 항목은 그 글귀가 답에 있는지만 검사한다.
//
// 평가 시작 창(티켓 19)의 흐름은 worker 를 끈 채 화면에서 시작해 알림과 줄에 선 것을 보고, worker 를 다시 켜 '새로 고침'으로
// 끝난 것을 본다. 모델은 고르기만 하고 부르지 않는다(echo 는 `llm()` 을 부르지 않는다).
//
// 견주기와 내려받기(티켓 23)는 같은 세트의 평가 둘을 관리 API로 시작해, 결과 화면에서 보고서를 내려받고 견주기 화면으로
// 옮겨 견준 보고서를 내려받는다. 두 파일에 질문의 글이 없는지 본다.

import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { controlWorker, createEvaluationSet, startEvaluation } from "./channel";
import { stack } from "./env";
import { openSection, signInTo } from "./screen";

const emptySettings = {
  judging_instructions: "",
  reading: { tool: "", document: "", text: "", title: "", updated_at: "", source_line: "" },
};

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
    settings: emptySettings,
  };
}

test("관리 API로 시작한 평가가 끝나면 첫 화면에서 결과 화면을 열어 숫자와 조건을 읽고, 지우면 사라진다", async ({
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

test("끝난 평가의 항목 탭에서 질문을 누르면 실행 패널에 도구 호출과 검사가 보이고, 주소로 다시 열린다", async ({
  page,
  request,
}) => {
  const { adminUrl } = stack();
  // 픽스처 에이전트 twice 는 모델 없이 승인 대상 도구 add 를 두 번 부른다. 미리 승인해 끝까지 돈다.
  const name = `e2e 항목 ${String(Date.now())}`;
  const setId = await createEvaluationSet(request, {
    name,
    items: [
      {
        id: "sum",
        request: "합을 더해 줘",
        evidence: [],
        tools: { required: ["add"], forbidden: [] },
        phrases: { required: [], forbidden: [] },
      },
    ],
    settings: emptySettings,
  });
  await startEvaluation(request, {
    set_id: setId,
    version: 1,
    agent: "twice",
    model: "claude-opus-5",
    rounds: 1,
    approved_tools: [{ server: "fixture", tool: "add" }],
    model_card: {},
  });

  await signInTo(page, `${adminUrl}/`);
  await openSection(page, "평가");
  const row = page.getByRole("table", { name: "평가" }).getByRole("row").filter({ hasText: name });
  await expect(async () => {
    await page.getByRole("button", { name: "새로 고침" }).click();
    await expect(row).toContainText("끝남", { timeout: 1000 });
  }).toPass({ timeout: 60_000 });
  await row.getByRole("link").click();

  await page.getByRole("tab", { name: "항목 1" }).click();
  await expect(page).toHaveURL(/\?tab=items$/);
  const items = page.getByRole("table", { name: "항목" });
  await expect(items.getByRole("row").filter({ hasText: "sum" })).toContainText("맞음");
  await items.getByRole("button", { name: "합을 더해 줘" }).click();

  const panel = page.getByRole("complementary", { name: "실행 패널" });
  await expect(panel.getByRole("group", { name: "검사" })).toContainText("불렀다");
  const events = panel.getByRole("list", { name: "이벤트" });
  await expect(events.getByRole("heading", { name: /^tool_called/ })).toHaveCount(2);
  await expect(
    events.getByRole("listitem").filter({ hasText: "tool_called" }).first(),
  ).toContainText("add");

  // 연 패널의 주소를 다시 열면 같은 항목이 열린다
  await page.reload();
  await expect(panel.getByRole("group", { name: "검사" })).toContainText("불렀다");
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

test("평가 세트의 항목을 고친 채 떠나려 하면 확인 창이 뜨고, 머무르면 고친 것이 남는다", async ({
  page,
  request,
}) => {
  const { adminUrl } = stack();
  const name = `e2e 고치기 ${String(Date.now())}`;
  const setId = await createEvaluationSet(request, {
    name,
    items: [
      {
        id: "first",
        request: "고치기 전의 요청",
        evidence: [],
        tools: { required: [], forbidden: [] },
        phrases: { required: ["echo:"], forbidden: [] },
      },
    ],
    settings: emptySettings,
  });

  await signInTo(page, `${adminUrl}/`);
  await page.goto(`${adminUrl}/evals/sets/${setId}`);
  const items = page.getByRole("table", { name: "항목" });
  await items.getByRole("button", { name: "고치기 전의 요청" }).click();
  const dialog = page.getByRole("dialog", { name: "항목 수정" });
  await dialog.getByLabel("에이전트에게 보낼 요청").fill("고친 뒤의 요청");
  await dialog.getByRole("button", { name: "목록에 반영" }).click();
  await expect(page.getByText("고친 항목 1개를 아직 저장하지 않았다")).toBeVisible();

  await openSection(page, "평가");
  const asking = page.getByRole("dialog", { name: "저장하지 않은 바뀜이 있다" });
  await expect(asking).toContainText("고친 항목 1개를 저장하지 않았다");
  await asking.getByRole("button", { name: "머무르기" }).click();
  await expect(asking).toHaveCount(0);
  await expect(page).toHaveURL(`${adminUrl}/evals/sets/${setId}`);
  await expect(items.getByRole("button", { name: "고친 뒤의 요청" })).toBeVisible();

  await page.getByRole("button", { name: "판 2로 저장" }).click();
  await expect(page.getByText("고친 항목 1개를 아직 저장하지 않았다")).toHaveCount(0);
  await expect(page.getByText(/판 2로 저장했다/)).toBeVisible();
  await openSection(page, "평가");
  await expect(page).toHaveURL(`${adminUrl}/evals`);
});

/** "내려받기"를 눌러 처음 고른 것(HTML, 글 없음)으로 받고, 저장한 파일의 이름과 글을 돌려준다. */
async function downloadReport(page: Page): Promise<{ name: string; text: string }> {
  await page.getByRole("button", { name: "내려받기" }).click();
  const dialog = page.getByRole("dialog", { name: "평가 보고서 내려받기" });
  const started = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "내려받기" }).click();
  const download = await started;
  await expect(dialog).toHaveCount(0);
  const text = await readFile(await download.path(), "utf-8");
  return { name: download.suggestedFilename(), text };
}

test("끝난 평가의 보고서를 내려받으면 질문의 글이 없고, 견주기 화면에서 둘을 골라 견준 보고서도 받는다", async ({
  page,
  request,
}) => {
  const { adminUrl } = stack();
  const name = `e2e 견주기 ${String(Date.now())}`;
  const setId = await createEvaluationSet(request, echoSet(name));
  const body = {
    set_id: setId,
    version: 1,
    agent: "echo",
    model: "claude-opus-5",
    rounds: 1,
    approved_tools: [],
    model_card: {},
  };
  await startEvaluation(request, body);
  await startEvaluation(request, body);

  await signInTo(page, `${adminUrl}/`);
  await openSection(page, "평가");
  const rows = page.getByRole("table", { name: "평가" }).getByRole("row").filter({ hasText: name });
  await expect(async () => {
    await page.getByRole("button", { name: "새로 고침" }).click();
    await expect(rows.filter({ hasText: "끝남" })).toHaveCount(2, { timeout: 1000 });
  }).toPass({ timeout: 60_000 });

  await rows.first().getByRole("link").click();
  await expect(page).toHaveURL(/\/evals\/[0-9a-f-]{36}$/);
  const report = await downloadReport(page);
  expect(report.name).toMatch(/^evaluation-\d{8}-\d{4}-[0-9a-f]{8}\.html$/);
  expect(report.text).toContain("first");
  expect(report.text).not.toContain("평가 요청");

  await page.getByRole("button", { name: "견주기" }).click();
  await expect(page).toHaveURL(/\/evals\/compare\?other=[0-9a-f-]{36}$/);
  const other = new URL(page.url()).searchParams.get("other");
  const base = page.getByRole("combobox", { name: "기준" });
  const named = base.getByRole("option").filter({ hasText: name });
  // `evaluateAll` 은 기다리지 않는다. 목록이 오기 전에 읽으면 빈 값을 골라 주소에 기준이 붙지 않는다.
  await expect(named).toHaveCount(2);
  const values = await named.evaluateAll((options) =>
    options.map((one) => one.getAttribute("value") ?? ""),
  );
  await base.selectOption(values.find((value) => value !== other) ?? "");
  await expect(page).toHaveURL(/base=[0-9a-f-]{36}/);
  await expect(page.getByRole("table", { name: "숫자" })).toBeVisible();
  // 머리 줄 하나와 항목 둘
  await expect(page.getByRole("table", { name: "항목" }).getByRole("row")).toHaveCount(3);

  const compared = await downloadReport(page);
  expect(compared.name).toMatch(/^comparison-\d{8}-\d{4}-[0-9a-f]{8}-[0-9a-f]{8}\.html$/);
  expect(compared.text).toContain("first");
  expect(compared.text).not.toContain("평가 요청");
});

test("끝난 평가에서 판정 하나를 고치면 결과 화면의 정답률과 사람이 본 수가 바뀐다", async ({
  page,
  request,
}) => {
  const { adminUrl } = stack();
  const name = `e2e 판정 ${String(Date.now())}`;
  const set = echoSet(name);
  const setId = await createEvaluationSet(request, {
    ...set,
    items: set.items.map((item) => ({ ...item, criterion: "인사를 되돌린다." })),
  });
  // 가짜 판정 모델(stack.ts)은 어떤 답이든 틀림으로 판정한다
  await startEvaluation(request, {
    set_id: setId,
    version: 1,
    agent: "echo",
    model: "claude-opus-5",
    judge_model: "fake-judge",
    rounds: 1,
    approved_tools: [],
    model_card: {},
  });

  await signInTo(page, `${adminUrl}/`);
  await openSection(page, "평가");
  const row = page.getByRole("table", { name: "평가" }).getByRole("row").filter({ hasText: name });
  await expect(async () => {
    await page.getByRole("button", { name: "새로 고침" }).click();
    await expect(row).toContainText("끝남", { timeout: 1000 });
  }).toPass({ timeout: 60_000 });
  await row.getByRole("link").click();
  const accuracy = page
    .getByRole("table", { name: "숫자" })
    .getByRole("row")
    .filter({ hasText: "정답률" });
  // 값 칸을 그대로 댄다. "0%" 는 "50%" 에도 들어 있다
  await expect(accuracy.getByRole("cell").first()).toHaveText("0%");
  await expect(accuracy).toContainText("사람이 본 것 0개");

  await page.getByRole("link", { name: "판정 보기" }).click();
  // 화면이 저절로 연 첫 답을 주소의 질의에 적는다
  await expect(page).toHaveURL(/\/evals\/[0-9a-f-]{36}\/judge(\?answer=[^&]+)?$/);
  await expect(page.getByRole("heading", { level: 2, name: "first 의 평가 요청" })).toBeVisible();
  await expect(page.getByRole("region", { name: "답" })).toContainText("echo:first 의 평가 요청");
  await expect(page.getByRole("region", { name: "모델의 판정" })).toContainText("틀림");
  // 글쇠로 맞음을 고르고 저장한 뒤 다음으로 넘어간다
  await page.keyboard.press("1");
  await page.keyboard.press("Control+Enter");
  await expect(page.getByRole("heading", { level: 2, name: "second 의 평가 요청" })).toBeVisible();
  await expect(
    page.getByRole("progressbar", { name: "2개 가운데 1개를 사람이 봤다" }),
  ).toBeVisible();

  await page.getByRole("link", { name: `${name} 판 1` }).click();
  await expect(accuracy.getByRole("cell").first()).toHaveText("50%");
  await expect(accuracy).toContainText("사람이 본 것 1개");

  await page.getByRole("link", { name: "평가", exact: true }).last().click();
  await row.getByRole("button", { name: /평가의 동작$/ }).click();
  await page.getByRole("menuitem", { name: "삭제" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "평가 삭제" }).click();
  await expect(row).toHaveCount(0);
});
