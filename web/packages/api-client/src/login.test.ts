// 로그인 확인 클라이언트가 어디로 무엇을 싣고 보내는지 잰다. 쿠키는 부르는 쪽이 호출마다 준 것만 실리고 토큰 머리는 없다.
// openapi-fetch 는 클라이언트를 만들 때 전역 fetch 를 쥐므로, 가짜는 만들기 전에 건다.

import { afterEach, expect, test, vi } from "vitest";
import { createLoginClient } from "./login";

const urls: string[] = [];
const requests: Request[] = [];

/** 요청을 적고 빈 응답을 돌려주는 fetch 를 건다. */
function recordRequests(): void {
  vi.stubGlobal("fetch", (input: unknown) => {
    if (input instanceof Request) {
      requests.push(input);
    }
    urls.push(input instanceof Request ? input.url : `Request 가 아니다: ${String(input)}`);
    return Promise.resolve(Response.json([]));
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  urls.splice(0);
  requests.splice(0);
});

test("로그인 확인 클라이언트는 받은 기준 주소 아래 두 경로를 부르고 받은 Cookie 머리만 싣는다", async () => {
  recordRequests();
  const signal = AbortSignal.timeout(2000);

  await createLoginClient("https://agent.example").GET("/auth/me", {
    headers: { Cookie: "__Host-aos_at=a; __Host-aos_rt=b" },
    signal,
  });
  await createLoginClient("https://agent.example").POST("/auth/refresh", {
    headers: { Cookie: "__Host-aos_rt=b" },
    signal,
  });

  expect(urls).toEqual(["https://agent.example/auth/me", "https://agent.example/auth/refresh"]);
  expect(requests[0]?.headers.get("Cookie")).toBe("__Host-aos_at=a; __Host-aos_rt=b");
  expect(requests[1]?.headers.get("Cookie")).toBe("__Host-aos_rt=b");
  for (const request of requests) {
    expect(request.headers.has("Authorization")).toBe(false);
  }
});
