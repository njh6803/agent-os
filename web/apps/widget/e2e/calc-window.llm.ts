// URL 방식의 창에서 실제 모델로 묻는 e2e(widget-login-state 티켓 11). 프로젝트 `llm` 의 사례이고 감싸는 파이썬 시험
// (tests/test_widget_llm.py 의 URL 방식 시험)이 이 파일만 돈다. 사이트의 여는 페이지(`login-site.ts` 의 `/login-open`)가
// `window.open` 으로 위젯 주소를 열고, 열린 창이 연 페이지에 토큰을 물어 받은 뒤 그 창에서 계산 에이전트에게 질문을 보낸다.
// 화면에 선 출력은 `calc.llm.ts` 와 같은 주석으로 싣는다.

import { LLM_AGENT } from "@agent-os/e2e-stack";
import { expect, test } from "@playwright/test";
import { stack } from "./env";
import { send } from "./helpers";
import { annotateShown, waitForOutcome } from "./llm-ask";

const OUTPUT_PREFIX = "출력:";
// 실제 모델의 답을 기다리는 시간. 프로젝트의 시험 제한(playwright.config.ts)보다 짧게 둔다.
const ANSWER_MS = 150_000;

// 움직임 줄이기로 띄워 답의 글이 천천히 풀리지 않고 바로 보이게 한다.
test.use({ contextOptions: { reducedMotion: "reduce" } });

test("URL 방식의 창이 연 페이지에 토큰을 물어 받고 계산 에이전트가 실제 모델로 답한다", async ({
  page,
}, info) => {
  const { siteOrigin } = stack();
  // 쿠키로 사람을 알아보는 사이트의 토큰 길이라, 로그인한 사람으로 둔 뒤 연다.
  await page.goto(`${siteOrigin}/login-done`);
  await page.goto(`${siteOrigin}/login-open?agent=${LLM_AGENT}`);
  const opened = page.waitForEvent("popup");
  await page.getByRole("button", { name: "위젯 열기" }).click();
  const popup = await opened;
  await send(popup, "2 더하기 3은?");

  const conversation = popup.getByRole("region", { name: "대화" });
  const output = conversation.getByText(OUTPUT_PREFIX, { exact: true }).locator("xpath=..");
  const failed = conversation.getByRole("alert");
  await expect(output.or(failed)).toBeVisible({ timeout: ANSWER_MS });
  await expect(failed, "출력 대신 실패 알림이 섰다").toHaveCount(0);
  await waitForOutcome(popup);
  annotateShown(info, LLM_AGENT, (await output.textContent()) ?? "");
});
