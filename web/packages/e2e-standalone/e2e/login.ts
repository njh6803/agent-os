// 시험이 관리 화면의 중계로 계정에 로그인해 `Cookie` 머리의 값을 받는 길. `__Host-` 쿠키는 `Secure` 속성이라 http 주소의
// 요청 컨텍스트에는 저장되지 않고, https 주소(관리 화면용 포트 8443)에서는 저장된다. 어느 쪽이든 응답의 `Set-Cookie` 값을
// 읽어 직접 싣는다. 저장되는 주소에서 쿠키 없는 요청을 보이려면 로그인하기 전에 보낸다. 요청 컨텍스트는 `Sec-Fetch-Site` 도
// `Origin` 도 달지 않아 요청 출처 검사를 지난다. 통합 배포 e2e(`@agent-os/e2e-reference`)도 이 파일을 함께 쓴다.

import type { APIRequestContext, BrowserContext } from "@playwright/test";

/** `loginCookie` 가 준 `Cookie` 머리의 값(`이름=값; 이름=값`)을 브라우저 문맥의 `origin` 에 쿠키로 넣는다. */
export async function addLoginCookies(
  context: BrowserContext,
  origin: string,
  header: string,
): Promise<void> {
  const cookies = header
    .split("; ")
    .filter((pair) => pair.includes("="))
    .map((pair) => {
      const at = pair.indexOf("=");
      return { name: pair.slice(0, at), value: pair.slice(at + 1), url: origin };
    });
  await context.addCookies(cookies);
}

/** 로그인해 `Cookie` 머리의 값을 준다. 로그인 응답의 `Set-Cookie` 줄마다 `이름=값` 앞 조각만 모은다. */
export async function loginCookie(
  request: APIRequestContext,
  origin: string,
  name: string,
  password: string,
): Promise<string> {
  const response = await request.post(`${origin}/api/auth/login`, { data: { name, password } });
  if (!response.ok()) {
    throw new Error(`로그인이 실패했다(${String(response.status())})`);
  }
  const pairs = response
    .headersArray()
    .filter((header) => header.name.toLowerCase() === "set-cookie")
    .map((header) => header.value.split(";")[0] ?? "")
    .filter((pair) => pair !== "");
  if (pairs.length === 0) {
    throw new Error("로그인 응답에 Set-Cookie 줄이 없다");
  }
  return pairs.join("; ");
}
