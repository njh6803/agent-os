// 예시 질문 거르기(lib/examples.ts). 앞의 넷까지, 빈 글과 100자를 넘는 글과 요청 글자 수 상한을 넘는 글은 그리지 않고 항목의
// 이름을 든 글을 남긴다. 질문의 글은 그 글에 넣지 않는다.

import { describe, expect, test } from "vitest";
import { selectExamples } from "./examples";

const LIMIT = 4000;

/** `count` 자짜리 글. */
function chars(count: number): string {
  return "가".repeat(count);
}

describe("예시 질문 거르기", () => {
  test("앞의 넷까지 그대로 그린다", () => {
    const result = selectExamples(["하나", "둘", "셋", "넷"], LIMIT);

    expect(result.shown).toEqual(["하나", "둘", "셋", "넷"]);
    expect(result.problems).toEqual([]);
  });

  test("목록이 비면 아무것도 그리지 않고 문제도 없다", () => {
    expect(selectExamples([], LIMIT)).toEqual({ shown: [], problems: [] });
  });

  test("넷을 넘는 질문은 그리지 않고 넘은 질문마다 문제 하나를 남긴다", () => {
    const result = selectExamples(["하나", "둘", "셋", "넷", "다섯", "여섯"], LIMIT);

    expect(result.shown).toEqual(["하나", "둘", "셋", "넷"]);
    expect(result.problems).toHaveLength(2);
    expect(result.problems[0]).toContain("example_questions");
    expect(result.problems[0]).toContain("5번째");
    expect(result.problems[1]).toContain("6번째");
  });

  test("빈 글과 공백뿐인 글은 그리지 않는다", () => {
    const result = selectExamples(["", "   ", "\n\t", "정상"], LIMIT);

    expect(result.shown).toEqual(["정상"]);
    expect(result.problems).toHaveLength(3);
    expect(result.problems[0]).toContain("1번째");
    expect(result.problems[2]).toContain("3번째");
  });

  test("100자는 그리고 101자는 그리지 않는다", () => {
    const result = selectExamples([chars(100), chars(101)], LIMIT);

    expect(result.shown).toEqual([chars(100)]);
    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]).toContain("2번째");
    expect(result.problems[0]).toContain("100자");
  });

  test("글자 수는 코드 포인트로 센다", () => {
    const emoji = "😀".repeat(100);

    expect(selectExamples([emoji, `${emoji}😀`], LIMIT).shown).toEqual([emoji]);
  });

  test("요청 글자 수 상한과 같은 글은 그리고 상한을 넘는 글은 그리지 않는다", () => {
    const result = selectExamples([chars(20), chars(21)], 20);

    expect(result.shown).toEqual([chars(20)]);
    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]).toContain("2번째");
    expect(result.problems[0]).toContain("20자");
  });

  test("상한이 100자보다 작으면 그 작은 상한이 앞선다", () => {
    expect(selectExamples([chars(10), chars(11)], 10).shown).toEqual([chars(10)]);
  });

  test("거른 질문의 글은 문제의 글에 싣지 않는다", () => {
    const secret = "비밀스러운 질문의 글입니다";
    const result = selectExamples([`${secret}${chars(100)}`], LIMIT);

    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]).not.toContain(secret);
  });

  test("거른 자리는 건너뛰고 남은 질문의 차례는 그대로다", () => {
    const result = selectExamples(["첫째", "", "셋째", chars(101)], LIMIT);

    expect(result.shown).toEqual(["첫째", "셋째"]);
    expect(result.problems).toHaveLength(2);
  });

  test("앞의 넷 가운데 거른 것이 있어도 다섯째 이후는 채워 넣지 않는다", () => {
    const result = selectExamples(["", "둘", "셋", "넷", "다섯"], LIMIT);

    expect(result.shown).toEqual(["둘", "셋", "넷"]);
    expect(result.problems).toHaveLength(2);
    expect(result.problems[1]).toContain("5번째");
  });
});
