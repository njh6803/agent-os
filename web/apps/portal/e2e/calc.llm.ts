// 위젯 테스트 페이지의 실제 모델 e2e(pilot-portal 티켓 09, portal-login 티켓 09, step-up-login 티켓 10). 프로젝트 `llm` 만 이 파일을
// 돈다(playwright.config.ts). 그 프로젝트는 감싸는 파이썬 시험(tests/test_portal_llm.py)이 `AGENT_OS_PORTAL_LLM=1` 을 줄 때만
// 서고, 준비(stack.ts)가 저장소의 플러그인 루트를 함께 옮겨 `llmAgent` 를 적은 사이트의 계산 에이전트가 실제 모델을 부른다.
//
// 사례는 셋이다. 첫째는 처음 온 브라우저가 `?site=` 없이 위젯 테스트 페이지를 열어(첫 사이트, 익명) 위젯의 덮개에서 확인하고
// 요청 하나를 보낸다. 둘째는 로그인 모드 사이트에서 회사 로그인(가짜 로그인 서버)을 거친 뒤 확인하고 요청 하나를 보내고,
// 로그인하기 전에는 입력창이 없는 것과 실행의 주체가 그 사람인 것을 본다. 앞의 두 사례는 모델이 도구를 부를지 단언하지
// 않는다. 셋째는 "둘 다" 사이트가 로그인한 사람만 `get-sum` 을 부르는 `calc` 의 사본을 열어, 익명으로 도구를 부르게 하는 질문에
// 안내가 서고 안내의 단추로 로그인해 돌아오면 같은 대화에 답이 서는 것을 본다(ADR 0060 의 수락 조건). 모델이 도구를 부르지
// 않으면 실패한다.
//
// 화면에 선 출력은 주석(annotation)으로 JSON 리포트에 요청 문장과 함께 싣고, 그것이 serve 가 남긴 트레이스의 `run_finished` 출력에서
// 온 글인지(기호를 뗀 글이 원문의 부분열인지)와 `llm_called` 가 있는지는 감싸는 시험이 본다. 실행 주체와 앞 실행과 넘겨받은
// 주체는 여기서 본다. 출력 요소 머리의 "출력: " 은 화면 읽기 프로그램에만 읽히는 숨긴 글이지만 그대로 싣고, 떼는 것은 견주는
// 규칙(tests/screen_text.py)이 한다.

import {
  LOGIN_CALC_AGENT,
  LLM_AGENT,
  startedRuns,
  traceEvents,
  type StartedRun,
} from "@agent-os/e2e-stack";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";
import { stack, traces } from "./env.ts";
import {
  answerAfterLoginButton,
  logIn,
  loginButton,
  loginLine,
  loginRequiredNotice,
  useAccount,
} from "./login-steps.ts";
import { ACKNOWLEDGE, COVER_TITLE, SITES } from "./sites.ts";

const [FIRST] = SITES;
if (FIRST === undefined) {
  throw new Error("e2e 사이트 목록이 비었다");
}
const GATED = SITES.find((site) => site.name === "gated");
if (GATED === undefined) {
  throw new Error("e2e 사이트 목록에 gated 가 없다");
}
const MIXED = SITES.find((site) => site.name === "mixed");
if (MIXED === undefined) {
  throw new Error("e2e 사이트 목록에 mixed 가 없다");
}

// 감싸는 시험이 리포트에서 찾는 주석의 이름(tests/test_portal_llm.py 의 SHOWN_ANNOTATION). 설명은 `request` 와 `text` 를 든
// JSON 글이다.
const SHOWN_ANNOTATION = "화면의 출력";
const OUTPUT_PREFIX = "출력: ";
// 감싸는 시험이 사례를 가르는 요청 문장(tests/test_portal_llm.py 의 ANONYMOUS_REQUEST, LOGIN_REQUEST, GATE_FIRST_REQUEST,
// GATE_TOOL_REQUEST). 같은 글자다.
const ANONYMOUS_REQUEST = "2 더하기 3은?";
const LOGIN_REQUEST = "4 더하기 5는?";
const GATE_FIRST_REQUEST = "도구는 쓰지 말고, 덧셈을 부탁해도 되는지 한 문장으로 답해 줘";
const GATE_TOOL_REQUEST = "get-sum 도구로 17 더하기 25를 계산해 줘";
// 실제 모델의 답을 기다리는 시간. 프로젝트의 시험 제한(playwright.config.ts)보다 짧게 둔다.
const ANSWER_MS = 150_000;

/** 고지 확인 덮개를 확인한다. 확인 단추를 누르면 위젯이 페이지의 토큰 함수를 확인 사유와 함께 부른다. */
async function acknowledgeCover(page: Page): Promise<void> {
  await page
    .getByRole("dialog", { name: COVER_TITLE })
    .getByRole("button", { name: ACKNOWLEDGE })
    .click();
}

async function send(page: Page, request: string): Promise<void> {
  await page.getByRole("textbox", { name: "질문" }).fill(request);
  await page.getByRole("button", { name: "보내기" }).click();
}

/**
 * 결말이 오기를 기다린다. 답의 글은 결말보다 먼저 나타나므로 글이 보이는 것으로는 끝을 알 수 없다. 실행이 도는 동안에는
 * 입력이 있어도 '보내기'가 막혀 있어, 아무 글이나 넣고 '보내기'가 눌리게 되기를 기다린 뒤 지운다.
 */
async function waitForOutcome(page: Page): Promise<void> {
  const box = page.getByRole("textbox", { name: "질문" });
  await box.fill("다음 질문");
  await expect(page.getByRole("button", { name: "보내기" })).toBeEnabled({ timeout: ANSWER_MS });
  await box.fill("");
}

/** 대화의 `index` 번째(0부터) 출력. 문단이 아니라, 숨긴 "출력: " 과 마크다운 부품을 함께 감싼 요소라 숨긴 글의 부모를 찾는다. */
function outputAt(page: Page, index: number): Locator {
  return page
    .getByRole("region", { name: "대화" })
    .getByText(OUTPUT_PREFIX.trim(), { exact: true })
    .nth(index)
    .locator("xpath=..");
}

function failure(page: Page): Locator {
  return page.getByRole("region", { name: "대화" }).getByRole("alert");
}

/** `index` 번째 출력이 서는 것을 기다리고 화면의 출력을 주석으로 싣는다. */
async function shownOutput(page: Page, request: string, index = 0): Promise<void> {
  const output = outputAt(page, index);
  // 실행이 실패하면 출력 대신 위험 알림이 선다. 그때는 답을 기다리는 시간을 다 쓰지 않는다.
  await expect(output.or(failure(page))).toBeVisible({ timeout: ANSWER_MS });
  await expect(failure(page), "출력 대신 실패 알림이 섰다").toHaveCount(0);
  await waitForOutcome(page);

  // 숨긴 "출력: " 까지 그대로 싣는다. 떼는 것은 견주는 규칙(tests/screen_text.py)이 한다.
  test.info().annotations.push({
    type: SHOWN_ANNOTATION,
    description: JSON.stringify({ request, text: (await output.textContent()) ?? "" }),
  });
}

/** 확인 덮개를 확인하고 요청 하나를 보내 출력이 서는 것을 본다. */
async function askAfterNotice(page: Page, request: string): Promise<void> {
  await acknowledgeCover(page);
  await send(page, request);
  await shownOutput(page, request);
}

/** 그 요청으로 시작한 실행. 하나가 아니거나 그 에이전트가 아니면 실패한다. */
function calcRun(request: string, agent: string = LLM_AGENT): StartedRun {
  const runs = startedRuns(traces()).filter((run) => run.request === request);
  expect(runs.map((run) => run.agent)).toEqual([agent]);
  const [run] = runs;
  if (run === undefined) {
    throw new Error(`"${request}" 로 시작한 실행이 없다`);
  }
  return run;
}

// 움직임 줄이기로 띄워 답의 글이 천천히 풀리지 않고 바로 보이게 한다.
test.use({ contextOptions: { reducedMotion: "reduce" } });

test("첫 사이트에서 고지를 확인한 최종 사용자의 요청 하나에 계산 에이전트가 실제 모델로 답한다", async ({
  page,
}) => {
  await page.goto(`${stack().portalOrigin}/portal/`);

  await askAfterNotice(page, ANONYMOUS_REQUEST);

  // 주체는 `발급자|sub` 이고 익명 최종 사용자의 sub 는 `anon-` 에 쿠키 값의 해시 앞 32자리가 붙은 이름이다.
  const [issuer, subject = ""] = calcRun(ANONYMOUS_REQUEST).principal.split("|");
  expect(issuer).toBe(FIRST.issuer);
  expect(subject).toMatch(/^anon-[0-9a-f]{32}$/u);
});

test("로그인 모드 사이트에서 회사 로그인을 거친 뒤의 요청에 계산 에이전트가 실제 모델로 답하고 실행의 주체가 그 사람이다", async ({
  page,
  context,
}) => {
  await useAccount(context, { sub: "llm-user", employee_id: "E-9001", name: "정계산" });
  await page.goto(`${stack().portalOrigin}/portal/?site=${GATED.name}`);
  // 로그인하기 전에는 위젯에 로그인 단추만 서고 질문을 보낼 입력창이 없다.
  await expect(loginButton(page)).toBeVisible();
  await expect(page.getByRole("textbox", { name: "질문" })).toHaveCount(0);

  await logIn(page);
  await expect(loginLine(page)).toContainText("정계산");

  await askAfterNotice(page, LOGIN_REQUEST);

  // 로그인 서버 항목이 식별자 주장을 `employee_id` 로 둔다(stack.ts).
  expect(calcRun(LOGIN_REQUEST).principal).toBe(`${GATED.issuer}|E-9001`);
});

test("둘 다 사이트에서 로그인이 필요한 도구에 닿은 질문은 안내를 거쳐 로그인한 뒤 같은 대화에서 실제 모델의 답을 받는다", async ({
  page,
  context,
}) => {
  await useAccount(context, { sub: "llm-gate", employee_id: "E-9002", name: "한계산" });
  await page.goto(`${stack().portalOrigin}/portal/?site=${MIXED.name}`);
  await acknowledgeCover(page);
  await send(page, GATE_FIRST_REQUEST);
  await shownOutput(page, GATE_FIRST_REQUEST);

  await send(page, GATE_TOOL_REQUEST);
  const notice = loginRequiredNotice(page);
  await expect(notice.or(outputAt(page, 1)).or(failure(page))).toBeVisible({ timeout: ANSWER_MS });
  await expect(notice, "모델이 로그인이 필요한 도구를 부르지 않았다").toBeVisible();

  await logIn(page, answerAfterLoginButton(page));
  await expect(loginLine(page)).toContainText("한계산");
  await shownOutput(page, GATE_TOOL_REQUEST, 1);
  await expect(notice).toHaveCount(0);

  // 도구 질문은 두 실행이다. 익명 주체의 막힌 실행과, 로그인 주체가 첫 실행을 이어 넘겨받아 도구를 부른 실행이다.
  const first = calcRun(GATE_FIRST_REQUEST, LOGIN_CALC_AGENT);
  const runs = startedRuns(traces()).filter((run) => run.request === GATE_TOOL_REQUEST);
  expect(runs.map((run) => run.agent)).toEqual([LOGIN_CALC_AGENT, LOGIN_CALC_AGENT]);
  const blocked = runs.find((run) => run.principal === first.principal);
  const resent = runs.find((run) => run.principal === `${MIXED.issuer}|E-9002`);
  if (blocked === undefined || resent === undefined) {
    throw new Error(`도구 질문의 두 실행을 찾지 못했다: ${JSON.stringify(runs)}`);
  }
  const calls = (runId: string) =>
    traceEvents(traces(), runId).filter((event) => event["type"] === "tool_called");
  expect(calls(blocked.runId)).toMatchObject([
    { tool: "get-sum", ok: false, rule: "require_login" },
  ]);
  expect(calls(resent.runId)).toContainEqual(
    expect.objectContaining({ tool: "get-sum", ok: true, rule: "allow" }),
  );
  expect(resent.previousRun).toBe(first.runId);
  expect(resent.takenOverPrincipal).toBe(first.principal);
});
