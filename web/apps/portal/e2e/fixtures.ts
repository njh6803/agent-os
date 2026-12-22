// 위젯 테스트 페이지 e2e 의 `test`. 위젯 테스트 페이지는 운영자로 로그인한 브라우저에만 열리므로(portal-admin 티켓 13), 시험마다
// 새 브라우저 문맥에 운영자의 로그인 쿠키를 먼저 넣는다. 로그인하지 않은 브라우저가 필요한 사례는 `test.use({ signedIn: false })` 로
// 끈다. 시험 파일은 `@playwright/test` 가 아니라 여기서 `test` 와 `expect` 를 가져온다.
//
// 쿠키는 위젯 테스트 페이지와 둘째와 셋째 위젯 테스트 페이지의 호스트에 넣는다. 로그인 쿠키(`__Host-aos_at`, `__Host-aos_rt`)는 `Secure` 에
// 호스트에 묶인 쿠키라 `url` 로 주면 Chromium 이 http 주소에서 거부한다. 이름(호스트)과 경로로 준다(위젯 관리 화면 e2e 와 같다).

import { loginOperator, type LoginCookie } from "@agent-os/e2e-stack";
import { test as base, type BrowserContext } from "@playwright/test";
import { stack } from "./env.ts";

export { expect } from "@playwright/test";

/** 계정으로 새로 로그인해 받은 쿠키 둘. 호출마다 로그인한다. */
export function signInCookies(): Promise<LoginCookie[]> {
  const { serveUrl, accountName, accountPassword } = stack();
  return loginOperator(serveUrl, accountName, accountPassword);
}

/** 로그인 쿠키를 `Cookie` 요청 머리의 글로 만든다. 브라우저 밖의 요청(`request`)에 직접 싣는다. */
export function cookieHeader(cookies: readonly LoginCookie[]): string {
  return cookies.map(({ name, value }) => `${name}=${value}`).join("; ");
}

/** 쿠키를 그 출처의 호스트에 넣는다. */
export async function addLoginCookies(
  context: BrowserContext,
  cookies: readonly LoginCookie[],
  origin: string,
): Promise<void> {
  const { hostname } = new URL(origin);
  await context.addCookies(
    cookies.map(({ name, value }) => ({
      name,
      value,
      domain: hostname,
      path: "/",
      httpOnly: true,
      secure: true,
      sameSite: "Strict" as const,
    })),
  );
}

/** 이 문맥을 운영자로 들어온 브라우저로 만든다. 위젯 테스트 페이지 셋의 호스트에 같은 쿠키를 넣는다. */
export async function signIn(context: BrowserContext): Promise<void> {
  const { portalOrigin, secondOrigin, emptyOrigin } = stack();
  const cookies = await signInCookies();
  await addLoginCookies(context, cookies, portalOrigin);
  await addLoginCookies(context, cookies, secondOrigin);
  await addLoginCookies(context, cookies, emptyOrigin);
}

export const test = base.extend<{ signedIn: boolean }>({
  signedIn: [true, { option: true }],
  context: async ({ context, signedIn }, use) => {
    if (signedIn) {
      await signIn(context);
    }
    await use(context);
  },
});
