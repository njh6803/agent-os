// 로그아웃의 판정과 창 없이 부르는 요청(widget-login-state 명세 "로그아웃", 티켓 08). 판정은 새로 받은 토큰 답 하나와 앞서 든
// 주체로만 가르고, 요청의 모양은 하네스가 아니라 `fetch` 에 넘긴 인자로 본다.

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { siteToken } from "../testing/site";
import { readTokenAnswer, type TokenAnswer } from "./answer";
import { judgeLogout, LOGOUT_TIMEOUT_MS, requestLogout } from "./logout";
import { bundleOf } from "./storage";

const ISSUER = "https://shop.example";

function signedInToken(sub: string, name: string | null = null): TokenAnswer {
  return {
    kind: "token",
    token: siteToken("t", { iss: ISSUER, sub }),
    signedIn: true,
    name,
  };
}

function anonymousToken(sub: string): TokenAnswer {
  return {
    kind: "token",
    token: siteToken("t", { iss: ISSUER, sub }),
    signedIn: false,
    name: null,
  };
}

function held(sub: string) {
  const answer = signedInToken(sub);
  const bundle = answer.kind === "token" ? bundleOf(answer.token) : null;
  if (bundle === null) {
    throw new Error("묶음을 읽지 못했다");
  }
  return bundle;
}

describe("judgeLogout", () => {
  test("같은 사람의 로그인한 토큰이면 로그아웃되지 않은 것이다", () => {
    expect(judgeLogout(signedInToken("user-1", "김하나"), held("user-1"))).toBe("still-signed-in");
  });

  test("이름만 실은 토큰도 로그인한 사람의 것이다", () => {
    const answer = readTokenAnswer({
      token: siteToken("t", { iss: ISSUER, sub: "user-1" }),
      name: "김하나",
    });
    expect(judgeLogout(answer, held("user-1"))).toBe("still-signed-in");
  });

  test("다른 사람의 로그인한 토큰이면 새 사람이 로그인한 것이다", () => {
    expect(judgeLogout(signedInToken("user-2"), held("user-1"))).toBe("other-subject");
  });

  test("앞서 든 주체가 없으면 같은 사람으로 본다", () => {
    expect(judgeLogout(signedInToken("user-2"), null)).toBe("still-signed-in");
  });

  test("로그인한 사람의 것이 아닌 토큰이면 로그아웃된 것이다", () => {
    expect(judgeLogout(anonymousToken("anonymous"), held("user-1"))).toBe("signed-out");
  });

  test("signed-out, expired, denied 는 로그아웃된 것이다", () => {
    const states: TokenAnswer[] = [
      { kind: "signed-out" },
      { kind: "expired", anonymous: false },
      { kind: "denied", message: null, anonymous: false },
    ];
    for (const answer of states) {
      expect(judgeLogout(answer, held("user-1"))).toBe("signed-out");
    }
  });

  test("로그인한 사람을 가리키지 않는 notice-required 는 로그아웃된 것이고 가리키면 아니다", () => {
    expect(judgeLogout({ kind: "notice-required", signedIn: false, name: null }, null)).toBe(
      "signed-out",
    );
    expect(judgeLogout({ kind: "notice-required", signedIn: true, name: null }, null)).toBe(
      "still-signed-in",
    );
    expect(judgeLogout(readTokenAnswer({ status: "notice-required", name: "김하나" }), null)).toBe(
      "still-signed-in",
    );
  });

  test("답을 받지 못했으면 판정하지 않는다", () => {
    expect(judgeLogout({ kind: "none" }, held("user-1"))).toBe("unreceived");
    expect(judgeLogout({ kind: "unreadable" }, held("user-1"))).toBe("unreceived");
  });
});

describe("requestLogout", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test("본문과 머리 없이 쿠키를 실어 따라가지 않는 POST 로 부른다", async () => {
    const fetched = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null));

    await requestLogout("https://shop.example/logout");

    expect(fetched).toHaveBeenCalledTimes(1);
    expect(fetched).toHaveBeenCalledWith("https://shop.example/logout", {
      method: "POST",
      credentials: "include",
      redirect: "manual",
    });
  });

  test("요청이 거절로 끝나도 던지지 않는다", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(requestLogout("https://shop.example/logout")).resolves.toBeUndefined();
  });

  test("10초 안에 끝나지 않으면 기다리기를 그만둔다", async () => {
    vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise<Response>(() => undefined));
    let done = false;
    void requestLogout("https://shop.example/logout").then(() => {
      done = true;
    });

    await vi.advanceTimersByTimeAsync(LOGOUT_TIMEOUT_MS - 1);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBe(true);
  });

  test("요청을 끊지 않는다", async () => {
    // 서버에서 나중에 끝나더라도 요청 자체는 그대로 둔다. 기다리기만 그만둔다.
    const fetched = vi
      .spyOn(globalThis, "fetch")
      .mockReturnValue(new Promise<Response>(() => undefined));
    void requestLogout("https://shop.example/logout");
    await vi.advanceTimersByTimeAsync(LOGOUT_TIMEOUT_MS);

    const init = fetched.mock.calls[0]?.[1];
    expect(init).not.toHaveProperty("signal");
  });
});
