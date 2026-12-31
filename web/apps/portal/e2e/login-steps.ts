// 위젯 안의 로그인 단추를 눌러 가짜 로그인 서버(`testing/fake-idp.ts`)에서 로그인하는 단계. 로그인 사례(`login.e2e.ts`)와 실제
// 모델 사례(`calc.llm.ts`)가 함께 쓴다. 시험 파일끼리는 import 하지 않는다(그 파일의 사례가 함께 등록된다).

import type { BrowserContext, Locator, Page } from "@playwright/test";
import { ACCOUNT_COOKIE, accountCookieValue, type Account } from "../testing/fake-idp.ts";
import { stack } from "./env.ts";

export const LOGIN_BUTTON = "로그인하고 질문하기";
export const IDP_BUTTON = "로그인";

/** 가짜 로그인 서버에서 로그인할 계정을 정한다. 정하지 않으면 그 서버의 처음 계정이다. */
export async function useAccount(context: BrowserContext, account: Account): Promise<void> {
  await context.addCookies([
    { name: ACCOUNT_COOKIE, value: accountCookieValue(account), url: stack().idpOrigin },
  ]);
}

/** 위젯 안의 로그인 단추. 로그인하지 않았을 때만 선다. */
export function loginButton(page: Page): Locator {
  return page.locator("agent-os-widget").getByRole("button", { name: LOGIN_BUTTON });
}

/** 로그인이 필요한 도구에 닿은 질문 아래의 안내. */
export function loginRequiredNotice(page: Page): Locator {
  return page.locator("agent-os-widget").getByRole("group", { name: "로그인이 필요한 질문 안내" });
}

/** 그 안내의 단추. */
export function answerAfterLoginButton(page: Page): Locator {
  return loginRequiredNotice(page).getByRole("button", { name: "로그인하고 답 받기" });
}

/** 위젯의 로그인 단추를 눌러 열린 새 창. 로그인 안내의 단추처럼 다른 단추를 누를 때는 그 단추를 준다. */
export async function pressLogin(page: Page, button: Locator = loginButton(page)): Promise<Page> {
  const opened = page.waitForEvent("popup");
  await button.click();
  return opened;
}

/** 위젯의 로그인 단추로 연 새 창에서 로그인하고 창이 스스로 닫히기를 기다린다. 누를 단추는 `pressLogin` 과 같다. */
export async function logIn(page: Page, button: Locator = loginButton(page)): Promise<void> {
  const login = await pressLogin(page, button);
  const closed = login.waitForEvent("close");
  await login.getByRole("button", { name: IDP_BUTTON }).click();
  await closed;
}

/** 위젯의 이름 줄. 로그인했으면 이름이, 아니면 "로그인하지 않음"이 선다. */
export function loginLine(page: Page): Locator {
  return page.locator("agent-os-widget").getByRole("group", { name: "로그인 상태" });
}
