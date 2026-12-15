// 받은 토큰을 메모리에 들고 끝나기 전까지 다시 쓰며, 묻는 때가 겹치면 한 번만 묻는 보관소를 본다(widget-login-state 명세 "토큰을
// 다시 쓰는 규칙", "묻는 때가 겹칠 때와 401"). 사이트는 직접 만든 통로 하나로 흉내 내고, 시간은 가짜 시계로 돌린다.

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { TokenAnswer, TokenReason } from "@agent-os/widget-ui";
import { createKeeper } from "./keeper";
import { siteToken } from "../testing/site";

const START = Date.UTC(2026, 11, 1, 9, 0, 0);
const SECOND = 1_000;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});

afterEach(() => {
  vi.useRealTimers();
});

/** `lifetime` 초 동안 쓸 수 있는 토큰의 답. 지금 발급한 것이다. */
function tokenAnswer(name: string, lifetime = 120, sub = "user-1"): TokenAnswer {
  const now = Math.floor(Date.now() / SECOND);
  return {
    kind: "token",
    token: siteToken(name, { iss: "https://shop.example", sub, iat: now, exp: now + lifetime }),
    signedIn: false,
    name: null,
  };
}

interface Asked {
  readonly reason: TokenReason | undefined;
  readonly answer: (answer: TokenAnswer) => void;
}

/** 사이트의 흉내. 물음이 올 때마다 적고, 답은 시험이 정한 때에 낸다. */
function site() {
  const asked: Asked[] = [];
  const channel = (reason?: TokenReason) =>
    new Promise<TokenAnswer>((resolve) => {
      asked.push({ reason, answer: resolve });
    });
  return { asked, channel };
}

/** 마이크로태스크를 비운다. 통로를 부르는 일이 앞선 물음이 끝난 뒤로 미뤄지는 것을 지나게 한다. */
async function settle(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
}

describe("든 토큰을 다시 쓴다", () => {
  test("끝나기 전에는 두 번째 요청이 묻지 않고 든 토큰을 쓴다", async () => {
    const { asked, channel } = site();
    const keeper = createKeeper(channel);

    const first = keeper.use();
    await settle();
    asked[0]?.answer(tokenAnswer("one"));
    const firstUse = await first;
    const secondUse = await keeper.use();

    expect(asked).toHaveLength(1);
    expect(firstUse.fresh).toBe(true);
    expect(secondUse.fresh).toBe(false);
    expect(secondUse.answer).toEqual(firstUse.answer);
  });

  test("끝나기 10초 전의 1밀리초 앞까지는 쓰고 그 때부터는 새로 묻는다", async () => {
    const { asked, channel } = site();
    const keeper = createKeeper(channel);
    const first = keeper.use();
    await settle();
    asked[0]?.answer(tokenAnswer("one", 120));
    await first;
    // 수명 120초에서 여유 10초를 뺀 110초가 끝이다.
    const limit = START + 110 * SECOND;

    vi.setSystemTime(limit - 1);
    const before = await keeper.use();
    vi.setSystemTime(limit);
    const second = keeper.use();
    await settle();

    expect(before.fresh).toBe(false);
    expect(asked).toHaveLength(2);
    asked[1]?.answer(tokenAnswer("two"));
    expect((await second).fresh).toBe(true);
  });

  test("iat 나 exp 를 읽지 못하는 토큰은 한 번만 쓰고 다음 요청은 새로 묻는다", async () => {
    const { asked, channel } = site();
    const keeper = createKeeper(channel);
    const plain: TokenAnswer = {
      kind: "token",
      token: siteToken("no-times"),
      signedIn: false,
      name: null,
    };

    const first = keeper.use();
    await settle();
    asked[0]?.answer(plain);
    const used = await first;
    const second = keeper.use();
    await settle();

    expect(used.answer).toEqual(plain);
    expect(asked).toHaveLength(2);
    asked[1]?.answer(plain);
    await second;
  });

  test("토큰이 아닌 답은 들지 않아 다음 요청이 새로 묻는다", async () => {
    const { asked, channel } = site();
    const keeper = createKeeper(channel);

    const first = keeper.use();
    await settle();
    asked[0]?.answer({ kind: "signed-out" });
    expect((await first).answer).toEqual({ kind: "signed-out" });
    const second = keeper.use();
    await settle();

    expect(asked).toHaveLength(2);
    asked[1]?.answer(tokenAnswer("later"));
    await second;
  });

  test("든 토큰이 있어도 확인의 답이 토큰이 아니면 든 토큰을 버려 다음 요청이 새로 묻는다", async () => {
    const { asked, channel } = site();
    const keeper = createKeeper(channel);
    const first = keeper.use();
    await settle();
    asked[0]?.answer(tokenAnswer("one"));
    await first;
    const checked = keeper.check();
    await settle();
    asked[1]?.answer({ kind: "signed-out" });
    await checked;

    const next = keeper.use();
    await settle();

    expect(asked).toHaveLength(3);
    asked[2]?.answer(tokenAnswer("again"));
    expect((await next).fresh).toBe(true);
  });

  test("물음이 던지거나 거부해도 받지 못한 것으로 풀린다", async () => {
    const keeper = createKeeper(() => Promise.reject(new Error("사이트가 거부했다")));

    const used = await keeper.use();

    expect(used.answer).toEqual({ kind: "none" });
  });
});

describe("물음이 겹칠 때", () => {
  test("답을 기다리는 동안 온 요청들은 물음 하나의 답을 함께 쓴다", async () => {
    const { asked, channel } = site();
    const keeper = createKeeper(channel);

    const first = keeper.use();
    const second = keeper.use();
    const third = keeper.check();
    await settle();
    asked[0]?.answer(tokenAnswer("shared"));
    const [a, b, c] = await Promise.all([first, second, third]);

    expect(asked).toHaveLength(1);
    expect(a.answer).toEqual(b.answer);
    expect(c.answer).toEqual(a.answer);
    expect(a.fresh).toBe(true);
    expect(b.fresh).toBe(true);
  });

  test("든 토큰이 있어도 확인(check)은 새로 묻는다", async () => {
    const { asked, channel } = site();
    const keeper = createKeeper(channel);
    const first = keeper.use();
    await settle();
    asked[0]?.answer(tokenAnswer("one"));
    await first;

    const checked = keeper.check();
    await settle();

    expect(asked).toHaveLength(2);
    asked[1]?.answer(tokenAnswer("two"));
    expect((await checked).answer).toMatchObject({ kind: "token" });
  });

  test("확인의 답을 요청이 함께 썼으면 그 사실이 함께 온다", async () => {
    const { asked, channel } = site();
    const keeper = createKeeper(channel);

    const checked = keeper.check();
    const used = keeper.use();
    await settle();
    asked[0]?.answer(tokenAnswer("shared"));

    expect((await checked).claimed).toBe(true);
    await used;
  });

  test("요청이 함께 쓰지 않은 확인의 답은 그런 사실이 없다", async () => {
    const { asked, channel } = site();
    const keeper = createKeeper(channel);

    const checked = keeper.check();
    await settle();
    asked[0]?.answer(tokenAnswer("alone"));

    expect((await checked).claimed).toBe(false);
  });

  test("까닭을 실은 물음은 앞선 물음이 끝난 뒤 따로 한 번 묻는다", async () => {
    const { asked, channel } = site();
    const keeper = createKeeper(channel);
    const first = keeper.check();
    await settle();

    const reasoned = keeper.ask("notice-acknowledged");
    await settle();

    expect(asked.map((entry) => entry.reason)).toEqual([undefined]);
    asked[0]?.answer({ kind: "signed-out" });
    await first;
    await settle();
    expect(asked.map((entry) => entry.reason)).toEqual([undefined, "notice-acknowledged"]);
    asked[1]?.answer(tokenAnswer("acknowledged"));
    expect((await reasoned).kind).toBe("token");
  });

  test("든 토큰을 버리는 물음도 앞선 물음이 끝난 뒤 따로 한 번 묻는다", async () => {
    const { asked, channel } = site();
    const keeper = createKeeper(channel);
    const first = keeper.check();
    await settle();

    const renewed = keeper.renew();
    await settle();

    expect(asked).toHaveLength(1);
    asked[0]?.answer(tokenAnswer("before"));
    await first;
    await settle();
    expect(asked).toHaveLength(2);
    asked[1]?.answer(tokenAnswer("after"));
    expect((await renewed).kind).toBe("token");
  });

  test("든 토큰을 버리고 새로 물으면 앞선 물음의 이른 답은 들지 않고 그 사이에 온 요청은 새 물음의 답을 쓴다", async () => {
    const { asked, channel } = site();
    const keeper = createKeeper(channel);
    const early = keeper.check();
    await settle();
    const renewed = keeper.renew();
    await settle();

    // 앞선 물음의 답이 먼저 오고, 새 물음의 답이 오기 전에 요청이 온다.
    asked[0]?.answer(tokenAnswer("early", 120, "user-early"));
    await early;
    await settle();
    const during = keeper.use();
    await settle();
    expect(asked).toHaveLength(2);
    asked[1]?.answer(tokenAnswer("late", 120, "user-late"));
    await renewed;

    const used = await during;
    expect(used.fresh).toBe(true);
    expect(used.answer).toMatchObject({ kind: "token" });
    if (used.answer.kind === "token") {
      expect(used.answer.token).toMatch(/\.late$/);
    }
    const reused = await keeper.use();
    expect(reused.fresh).toBe(false);
    expect(reused.answer).toEqual(used.answer);
  });

  test("든 토큰을 버리는 물음은 그 토큰을 곧바로 버려 다음 요청이 새로 묻게 한다", async () => {
    const { asked, channel } = site();
    const keeper = createKeeper(channel);
    const first = keeper.use();
    await settle();
    asked[0]?.answer(tokenAnswer("one"));
    await first;

    const renewed = keeper.renew();
    await settle();
    const next = keeper.use();
    await settle();

    // 새로 묻는 물음 하나를 요청도 함께 쓴다.
    expect(asked).toHaveLength(2);
    asked[1]?.answer(tokenAnswer("two"));
    expect((await next).fresh).toBe(true);
    await renewed;
  });
});

describe("관찰자는 사이트의 답을 물은 차례대로 본다", () => {
  const NOTICE: TokenAnswer = { kind: "notice-required", signedIn: false, name: null };

  test("요청이 쓴 물음의 답도, 뜰 때의 물음의 답도, 까닭을 실은 물음의 답도 본다", async () => {
    const { asked, channel } = site();
    const seen: TokenAnswer[] = [];
    const keeper = createKeeper(channel, (answer) => {
      seen.push(answer);
    });

    const used = keeper.use();
    await settle();
    asked[0]?.answer(NOTICE);
    await used;
    const checked = keeper.check();
    await settle();
    asked[1]?.answer(NOTICE);
    await checked;
    const acknowledged = keeper.ask("notice-acknowledged");
    await settle();
    const token = tokenAnswer("one");
    asked[2]?.answer(token);
    await acknowledged;

    expect(seen).toEqual([NOTICE, NOTICE, token]);
    expect(asked.map((one) => one.reason)).toEqual([undefined, undefined, "notice-acknowledged"]);
  });

  test("함께 쓴 물음의 답은 한 번만 본다", async () => {
    const { asked, channel } = site();
    const seen: TokenAnswer[] = [];
    const keeper = createKeeper(channel, (answer) => {
      seen.push(answer);
    });

    const used = keeper.use();
    const checked = keeper.check();
    await settle();
    asked[0]?.answer(NOTICE);
    await Promise.all([used, checked]);

    expect(asked).toHaveLength(1);
    expect(seen).toEqual([NOTICE]);
  });

  test("통로가 던져도 받지 못한 답으로 본다", async () => {
    const seen: TokenAnswer[] = [];
    const keeper = createKeeper(
      () => Promise.reject(new Error("사이트의 오류")),
      (answer) => {
        seen.push(answer);
      },
    );

    await keeper.check();

    expect(seen).toEqual([{ kind: "none" }]);
  });
});

describe("물은 답마다 알린다", () => {
  test("통로를 부른 물음의 답을 물은 차례대로 알리고 든 토큰을 다시 쓴 요청은 알리지 않는다", async () => {
    const { asked, channel } = site();
    const seen: TokenAnswer[] = [];
    const keeper = createKeeper(channel, (answer) => {
      seen.push(answer);
    });

    const first = keeper.use();
    await settle();
    const one = tokenAnswer("one");
    asked[0]?.answer(one);
    await first;
    await keeper.use();
    const renewed = keeper.renew();
    await settle();
    const two = { kind: "signed-out" } as const;
    asked[1]?.answer(two);
    await renewed;

    expect(seen).toEqual([one, two]);
  });

  test("겹친 물음은 한 번만 알린다", async () => {
    const { asked, channel } = site();
    const seen: TokenAnswer[] = [];
    const keeper = createKeeper(channel, (answer) => {
      seen.push(answer);
    });

    const checked = keeper.check();
    const used = keeper.use();
    await settle();
    asked[0]?.answer({ kind: "signed-out" });
    await checked;
    await used;

    expect(seen).toEqual([{ kind: "signed-out" }]);
  });

  test("renew 로 버린 뒤 늦게 온 앞선 답도 알리되 든 토큰으로 삼지 않는다", async () => {
    const { asked, channel } = site();
    const seen: TokenAnswer[] = [];
    const keeper = createKeeper(channel, (answer) => {
      seen.push(answer);
    });

    const checked = keeper.check();
    await settle();
    const renewed = keeper.renew();
    asked[0]?.answer(tokenAnswer("old"));
    await checked;
    await settle();
    asked[1]?.answer({ kind: "signed-out" });
    await renewed;
    const next = keeper.use();
    await settle();

    expect(seen.map((answer) => answer.kind)).toEqual(["token", "signed-out"]);
    // 앞선 토큰을 들지 않아 요청이 새로 묻는다.
    expect(asked).toHaveLength(3);
    asked[2]?.answer(tokenAnswer("fresh"));
    expect((await next).fresh).toBe(true);
  });
});
