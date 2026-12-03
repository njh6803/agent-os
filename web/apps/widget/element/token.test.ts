// 페이지 안 방식의 토큰 손잡이. 사이트가 요소의 `tokenProvider` 에 준 값을 부르고, 풀린 값을 토큰 답의 여섯 꼴로 읽으며
// (widget-login-state 명세 "토큰 답의 꼴"), 받지 못한 갈래(함수가 없음, 던짐, 거부, 10초 안에 답 없음)를 "없음"으로 낸다
// (web-widget 명세 "토큰을 받지 못한 경우"). 함수에는 객체 하나를 인자로 주고, 까닭이 있는 물음에서만 `{ reason }` 이다.

import { afterEach, describe, expect, test, vi } from "vitest";
import { TOKEN_TIMEOUT_MS } from "../lib/token";
import { providerToken } from "./token";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("함수가 문자열로 답하면 그 토큰을 받는다", async () => {
  await expect(providerToken(() => Promise.resolve("signed.token.value"))).resolves.toEqual({
    kind: "token",
    token: "signed.token.value",
    signedIn: false,
    name: null,
  });
});

test("약속이 아니라 문자열을 곧바로 돌려줘도 받는다", async () => {
  await expect(providerToken(() => "signed.token.value")).resolves.toMatchObject({
    kind: "token",
    token: "signed.token.value",
  });
});

test("객체 꼴 답은 토큰과 로그인 여부와 이름을 읽는다", async () => {
  await expect(
    providerToken(() => Promise.resolve({ token: "signed.token.value", name: "김하나" })),
  ).resolves.toEqual({
    kind: "token",
    token: "signed.token.value",
    signedIn: true,
    name: "김하나",
  });
});

test("함수를 요청마다 새로 부른다", async () => {
  let calls = 0;
  const provider = () => Promise.resolve(`token-${String(++calls)}`);
  await expect(providerToken(provider)).resolves.toMatchObject({ token: "token-1" });
  await expect(providerToken(provider)).resolves.toMatchObject({ token: "token-2" });
});

describe("함수에 주는 인자", () => {
  test("까닭이 없는 물음은 빈 객체를 준다", async () => {
    const provider = vi.fn(() => Promise.resolve("signed.token.value"));

    await providerToken(provider);

    // `{ reason: undefined }` 도 `toEqual({})` 를 지나가므로 칸이 아예 없다는 것은 엄격한 비교로 본다.
    expect(provider.mock.calls).toStrictEqual([[{}]]);
  });

  for (const reason of ["notice-acknowledged", "continue-anonymous"] as const) {
    test(`까닭 ${reason} 이 있는 물음은 { reason } 을 준다`, async () => {
      const provider = vi.fn(() => Promise.resolve("signed.token.value"));

      await providerToken(provider, reason);

      expect(provider).toHaveBeenCalledWith({ reason });
    });
  }

  test("인자를 읽지 않는 함수는 까닭이 있어도 지금과 똑같이 돈다", async () => {
    await expect(
      providerToken(() => Promise.resolve("signed.token.value"), "notice-acknowledged"),
    ).resolves.toMatchObject({ kind: "token", token: "signed.token.value" });
  });
});

describe("상태 답은 모형으로 읽고 받은 답의 꼴을 든 기록을 한 줄 남긴다", () => {
  for (const [status, answer, expected] of [
    ["signed-out", { status: "signed-out" }, { kind: "signed-out" }],
    ["expired", { status: "expired", anonymous: true }, { kind: "expired", anonymous: true }],
    [
      "denied",
      { status: "denied", message: "막혔습니다." },
      { kind: "denied", message: "막혔습니다.", anonymous: false },
    ],
  ] as const) {
    test(`${status} 로 답하면 그 상태 답으로 읽고 기록을 남긴다`, async () => {
      const error = vi.spyOn(console, "error").mockImplementation(() => undefined);

      await expect(providerToken(() => Promise.resolve(answer))).resolves.toEqual(expected);

      expect(error).toHaveBeenCalledTimes(1);
      expect(String(error.mock.calls[0]?.[0])).toContain(`status: ${status}`);
    });
  }

  test("notice-required 로 답하면 그 상태 답으로 읽고 기록은 남기지 않는다", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(
      providerToken(() => Promise.resolve({ status: "notice-required", name: "김하나" })),
    ).resolves.toEqual({ kind: "notice-required", signedIn: true, name: "김하나" });

    expect(error).not.toHaveBeenCalled();
  });

  test("기록에 이름과 거절 문장이 없다", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await providerToken(() =>
      Promise.resolve({ status: "denied", message: "비밀 문장", name: "김하나" }),
    );

    const written = error.mock.calls.map((call) => call.join(" ")).join("\n");
    expect(written).not.toContain("비밀 문장");
    expect(written).not.toContain("김하나");
  });
});

describe("읽지 못한 답은 기록을 남기고 토큰을 받지 못한 것이다", () => {
  for (const [name, answer] of [
    ["숫자로 답한다", 42],
    ["null 로 답한다", null],
    ["글자가 아닌 token 의 객체로 답한다", { token: 42 }],
    ["모르는 status 로 답한다", { status: "suspended" }],
    ["배열로 답한다", ["signed.token.value"]],
  ] as const) {
    test(name, async () => {
      const error = vi.spyOn(console, "error").mockImplementation(() => undefined);

      await expect(providerToken(() => Promise.resolve(answer))).resolves.toEqual({
        kind: "unreadable",
      });

      expect(error).toHaveBeenCalledTimes(1);
    });
  }
});

test("칸을 읽을 때 던지는 객체로 답해도 영영 기다리지 않고 읽지 못한 답으로 끝난다", async () => {
  vi.useFakeTimers();
  const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const throwing = {
    get status(): string {
      throw new Error("사이트의 getter");
    },
  };

  const answer = providerToken(() => Promise.resolve(throwing));

  await expect(answer).resolves.toEqual({ kind: "unreadable" });
  expect(error).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(0);
});

describe("토큰을 받지 못한 것은 없음이고 기록을 남기지 않는다", () => {
  for (const [name, provider] of [
    ["함수가 없다", undefined],
    ["함수가 아닌 값이다", "signed.token.value"],
    ["거부한다", () => Promise.reject(new Error("로그인이 풀렸다"))],
    [
      "던진다",
      () => {
        throw new Error("사이트의 버그");
      },
    ],
  ] as const) {
    test(name, async () => {
      const error = vi.spyOn(console, "error").mockImplementation(() => undefined);

      await expect(providerToken(provider)).resolves.toEqual({ kind: "none" });

      expect(error).not.toHaveBeenCalled();
    });
  }
});

test("10초 안에 답하지 않으면 받지 못한 것이고, 늦게 온 답은 버린다", async () => {
  vi.useFakeTimers();
  const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
  let answer: (value: unknown) => void = () => undefined;
  const result = providerToken(
    () =>
      new Promise<unknown>((resolve) => {
        answer = resolve;
      }),
  );

  await vi.advanceTimersByTimeAsync(TOKEN_TIMEOUT_MS - 1);
  let settled = false;
  void result.then(() => {
    settled = true;
  });
  await Promise.resolve();
  expect(settled).toBe(false);

  await vi.advanceTimersByTimeAsync(1);
  // 늦게 온 답이 읽는 길에 들어가면 기록을 남기는 답(상태 답)으로 그 길을 가른다.
  answer({ status: "expired" });
  await expect(result).resolves.toEqual({ kind: "none" });
  await vi.advanceTimersByTimeAsync(0);
  expect(error).not.toHaveBeenCalled();
});

test("답을 받으면 기다리던 시계를 걷는다", async () => {
  vi.useFakeTimers();
  await providerToken(() => Promise.resolve("signed.token.value"));
  expect(vi.getTimerCount()).toBe(0);
});
