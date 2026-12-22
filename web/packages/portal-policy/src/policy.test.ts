import { describe, expect, test } from "vitest";
import { COOKIE_LIFETIME_DAYS, initialNoticeFull } from "./policy.ts";

describe("익명 식별자 쿠키의 날 수", () => {
  test("마지막으로 질문한 뒤 30일이다", () => {
    expect(COOKIE_LIFETIME_DAYS).toBe(30);
  });
});

describe("고지 전문의 처음 값", () => {
  test("빈 줄로 가른 세 문단이다", () => {
    const paragraphs = initialNoticeFull(COOKIE_LIFETIME_DAYS).split("\n\n");

    expect(paragraphs).toEqual([
      "이 위젯에서 보낸 질문과 받은 출력은 기록되고, 출력을 만들기 위해 모델 API로 보내집니다.",
      "이 브라우저를 알아보기 위해 익명 식별자를 쿠키로 둡니다. 쿠키는 마지막으로 질문한 뒤 30일 동안 남습니다.",
      "로그인하면 질문이 로그인한 계정과 함께 기록됩니다.",
    ]);
  });

  test("둘째 문단의 날 수는 받은 수다", () => {
    expect(initialNoticeFull(45)).toContain("마지막으로 질문한 뒤 45일 동안 남습니다.");
    expect(initialNoticeFull(45)).not.toContain("30일");
  });

  test("앞뒤에 공백이나 빈 줄이 없다", () => {
    const text = initialNoticeFull(COOKIE_LIFETIME_DAYS);

    expect(text).toBe(text.trim());
  });
});
