// 운영자의 로그인 쿠키 둘을 브라우저 문맥에 더한다. 로그인은 Agent OS(`serve`)에 직접 하고, 화면에서 로그인하는 길은 끝까지 가는
// 시험(`walkthrough.e2e.ts`)이 본다.

import { loginOperator } from "@agent-os/e2e-stack";
import type { BrowserContext } from "@playwright/test";
import { stack } from "./env.ts";

export async function signIn(context: BrowserContext): Promise<void> {
  const { appUrl, serveUrl, accountName, accountPassword } = stack();
  const cookies = await loginOperator(serveUrl, accountName, accountPassword);
  // `url` 로 주면 Chromium 이 http 주소의 `Secure` 쿠키를 거부한다. 이름(호스트)과 경로로 준다. 쿠키는 포트를 가리지 않는다.
  const { hostname } = new URL(appUrl);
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
