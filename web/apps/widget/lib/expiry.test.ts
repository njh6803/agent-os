// 받은 토큰을 언제까지 다시 쓸 수 있는지 재는 함수(widget-login-state 명세 "끝을 재는 법"과 "읽지 못하는 토큰")를 본다.
// 시간은 인자로 넘겨 가짜 시계 없이 잰다.

import { describe, expect, test } from "vitest";
import { usableUntil } from "./expiry";
import { siteToken } from "../testing/site";

const SECOND = 1_000;
const RECEIVED = Date.UTC(2026, 11, 1, 9, 0, 0);

/** 받은 때(RECEIVED)를 기준으로 `iat` 와 `exp` 를 초 단위로 실은 토큰. */
function tokenWith(iatOffset: number, expOffset: number): string {
  return siteToken("timed", {
    iss: "https://shop.example",
    sub: "user-1",
    iat: RECEIVED / SECOND + iatOffset,
    exp: RECEIVED / SECOND + expOffset,
  });
}

describe("끝을 재는 법", () => {
  test("PC 의 시계가 사이트와 같으면 exp 에서 여유 10초를 뺀 때가 끝이다", () => {
    const end = usableUntil(tokenWith(0, 120), RECEIVED);

    expect(end).toBe(RECEIVED + 110 * SECOND);
  });

  test("PC 의 시계가 사이트보다 앞서 있어 exp 를 PC 시계로 읽은 시각이 이미 지났으면 끝은 받은 때보다 앞이라 다시 쓰지 못한다", () => {
    // 사이트의 시계로 한 시간 전에 발급한 토큰(수명 120초)을 지금 받았다. PC 시계로는 exp 가 59분 전이다.
    const token = tokenWith(-3_600, -3_600 + 120);

    const end = usableUntil(token, RECEIVED);

    expect(end).not.toBeNull();
    expect(end).toBeLessThan(RECEIVED);
  });

  test("PC 의 시계가 사이트보다 뒤처져 있으면 받은 때에 수명을 더한 시각이 끝을 정한다", () => {
    // 사이트의 시계가 PC 보다 10분 앞이다. exp 를 PC 시계로 읽으면 수명보다 10분 뒤라 받은 때 + 수명이 이르다.
    const token = tokenWith(600, 600 + 120);

    expect(usableUntil(token, RECEIVED)).toBe(RECEIVED + 110 * SECOND);
  });

  test("수명이 여유보다 짧은 토큰은 끝이 받은 때보다 앞이다", () => {
    const end = usableUntil(tokenWith(0, 5), RECEIVED);

    expect(end).not.toBeNull();
    expect(end).toBeLessThan(RECEIVED);
  });
});

describe("읽지 못하는 토큰", () => {
  test("iat 가 없으면 null 이다", () => {
    const token = siteToken("no-iat", {
      iss: "https://shop.example",
      sub: "user-1",
      exp: RECEIVED / SECOND + 120,
    });

    expect(usableUntil(token, RECEIVED)).toBeNull();
  });

  test("exp 가 없으면 null 이다", () => {
    const token = siteToken("no-exp", {
      iss: "https://shop.example",
      sub: "user-1",
      iat: RECEIVED / SECOND,
    });

    expect(usableUntil(token, RECEIVED)).toBeNull();
  });

  test("iat 나 exp 가 숫자가 아니면 null 이다", () => {
    const token = siteToken("text-exp", {
      iss: "https://shop.example",
      sub: "user-1",
      iat: "어제",
      exp: "내일",
    });

    expect(usableUntil(token, RECEIVED)).toBeNull();
  });

  test("점으로 나뉘지 않는 글자는 null 이다", () => {
    expect(usableUntil("토큰이-아니다", RECEIVED)).toBeNull();
  });

  test("페이로드가 JSON 이 아니면 null 이다", () => {
    expect(usableUntil("aa.%%%.zz", RECEIVED)).toBeNull();
  });
});
