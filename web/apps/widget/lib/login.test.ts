// 지난 토큰 답으로 화면을 가르는 규칙(lib/login.ts).

import { describe, expect, test } from "vitest";
import type { TokenAnswer } from "./answer";
import { asksAgainOnTouch, isSignedInAnswer, screenOf } from "./login";

const SIGNED_IN: TokenAnswer = { kind: "token", token: "t", signedIn: true, name: "김하나" };
const ANONYMOUS: TokenAnswer = { kind: "token", token: "t", signedIn: false, name: null };

describe("화면을 가른다", () => {
  test("답이 아직 없으면 열려 있다", () => {
    expect(screenOf(null)).toEqual({ kind: "open" });
  });

  test("로그인한 사람의 토큰은 이름과 함께 로그인한 화면이다", () => {
    expect(screenOf(SIGNED_IN)).toEqual({ kind: "signed-in", name: "김하나" });
    expect(screenOf({ kind: "token", token: "t", signedIn: true, name: null })).toEqual({
      kind: "signed-in",
      name: null,
    });
  });

  test("로그인한 사람이 아닌 토큰은 열려 있다", () => {
    expect(screenOf(ANONYMOUS)).toEqual({ kind: "open" });
  });

  test("고지가 필요한 답도 로그인한 사람이면 로그인한 화면이다", () => {
    expect(screenOf({ kind: "notice-required", signedIn: true, name: "김하나" })).toEqual({
      kind: "signed-in",
      name: "김하나",
    });
    expect(screenOf({ kind: "notice-required", signedIn: false, name: null })).toEqual({
      kind: "open",
    });
  });

  test("signed-out 는 잠긴다", () => {
    expect(screenOf({ kind: "signed-out" })).toEqual({ kind: "locked" });
  });

  test("거절은 익명 질문이 허용되면 열려 있고 아니면 잠긴다", () => {
    expect(screenOf({ kind: "denied", message: null, anonymous: true })).toEqual({ kind: "open" });
    expect(screenOf({ kind: "denied", message: null, anonymous: false })).toEqual({
      kind: "locked",
    });
  });

  test("만료는 익명으로 계속할 수 있는지를 실은 만료 화면이다", () => {
    expect(screenOf({ kind: "expired", anonymous: false })).toEqual({
      kind: "expired",
      anonymous: false,
    });
    expect(screenOf({ kind: "expired", anonymous: true })).toEqual({
      kind: "expired",
      anonymous: true,
    });
  });

  test("이 화면이 따로 그리지 않는 답은 열려 있다", () => {
    for (const answer of [{ kind: "none" }, { kind: "unreadable" }] as const) {
      expect(screenOf(answer)).toEqual({ kind: "open" });
    }
  });
});

describe("로그인한 사람의 답", () => {
  test("로그인한 사람의 토큰과 고지 답만 참이다", () => {
    expect(isSignedInAnswer(SIGNED_IN)).toBe(true);
    expect(isSignedInAnswer({ kind: "notice-required", signedIn: true, name: null })).toBe(true);
    expect(isSignedInAnswer(ANONYMOUS)).toBe(false);
    expect(isSignedInAnswer({ kind: "signed-out" })).toBe(false);
    expect(isSignedInAnswer(null)).toBe(false);
  });
});

describe("닿으면 다시 묻는다", () => {
  test("지난 답이 signed-out 이나 expired 일 때만 묻는다", () => {
    expect(asksAgainOnTouch({ kind: "signed-out" })).toBe(true);
    expect(asksAgainOnTouch({ kind: "expired", anonymous: false })).toBe(true);
    expect(asksAgainOnTouch({ kind: "expired", anonymous: true })).toBe(true);
    expect(asksAgainOnTouch(null)).toBe(false);
    expect(asksAgainOnTouch(SIGNED_IN)).toBe(false);
    expect(asksAgainOnTouch({ kind: "denied", message: null, anonymous: false })).toBe(false);
  });
});
