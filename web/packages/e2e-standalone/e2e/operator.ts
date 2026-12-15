// 위젯 테스트 페이지는 운영자로 로그인한 브라우저에만 사이트를 보여 준다. 시험이 `/portal/` 을 열기 전에 관리 화면의 중계로
// 준비가 만든 계정에 로그인해, 받은 로그인 쿠키를 브라우저 문맥에 넣어 주는 길이다. 쿠키 이름은 `__Host-` 로 시작해 `Secure`
// 이고 호스트에만 묶이므로(포트와 무관하다) 관리 화면용 포트 8443 에서 받은 쿠키가 같은 호스트의 공개 출처(443)에도 간다.

import type { APIRequestContext, BrowserContext } from "@playwright/test";
import { ADMIN_ORIGIN, deployment, ORIGIN } from "./env.ts";
import { loginCookie } from "./login.ts";

/** `loginCookie` 가 준 `Cookie` 머리의 값(`이름=값; 이름=값`)을 쿠키 쌍으로 푼다. */
function pairsOf(header: string): { name: string; value: string }[] {
  return header
    .split("; ")
    .filter((pair) => pair.includes("="))
    .map((pair) => {
      const at = pair.indexOf("=");
      return { name: pair.slice(0, at), value: pair.slice(at + 1) };
    });
}

/** 운영자 로그인으로 받은 `Cookie` 머리의 값. 쿠키를 머리로 직접 싣는 요청에 쓴다. */
export async function operatorCookieHeader(request: APIRequestContext): Promise<string> {
  const { accountName, accountPassword } = deployment();
  return loginCookie(request, ADMIN_ORIGIN, accountName, accountPassword);
}

/** 받아 둔 `Cookie` 머리의 값으로 브라우저 문맥이 공개 출처에서 운영자로 들어와 있게 한다. 다시 로그인하지 않는다. */
export async function addOperatorCookies(context: BrowserContext, header: string): Promise<void> {
  await context.addCookies(
    pairsOf(header).map(({ name, value }) => ({ name, value, url: ORIGIN })),
  );
}

/** 로그인해 브라우저 문맥이 공개 출처에서 운영자로 들어와 있게 한다. */
export async function signInOperator(
  context: BrowserContext,
  request: APIRequestContext,
): Promise<void> {
  await addOperatorCookies(context, await operatorCookieHeader(request));
}
