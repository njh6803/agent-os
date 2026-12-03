// 고지의 글(lib/notice.ts). 문단을 가르는 규칙과, 고지 확인을 세울 수 없을 때의 까닭이다.

import { describe, expect, test } from "vitest";
import { noticeGateProblem, noticeParagraphs } from "./notice";

describe("고지 전문의 문단", () => {
  test("빈 줄로 문단을 가른다", () => {
    expect(noticeParagraphs("첫째.\n\n둘째.\n\n셋째.")).toEqual(["첫째.", "둘째.", "셋째."]);
  });

  test("문단 안의 줄바꿈은 글자 그대로 남긴다", () => {
    expect(noticeParagraphs("첫째 줄\n둘째 줄\n\n다음 문단")).toEqual([
      "첫째 줄\n둘째 줄",
      "다음 문단",
    ]);
  });

  test("공백만 든 줄도 빈 줄이고 연달아 빈 줄이 나와도 빈 문단을 만들지 않는다", () => {
    expect(noticeParagraphs("첫째.\n \t \n\n\n둘째.")).toEqual(["첫째.", "둘째."]);
  });

  test("공백만 든 줄이 홀수 개 이어져도 다음 문단 앞에 공백 줄이 남지 않는다", () => {
    expect(noticeParagraphs("첫째.\n \n \n둘째.")).toEqual(["첫째.", "둘째."]);
    expect(noticeParagraphs(" \n첫째.\n\n둘째.\n ")).toEqual(["첫째.", "둘째."]);
  });

  test("앞뒤의 빈 줄은 버린다", () => {
    expect(noticeParagraphs("\n\n첫째.\n\n둘째.\n\n")).toEqual(["첫째.", "둘째."]);
  });

  test("윈도 줄바꿈(CRLF)도 같게 가른다", () => {
    expect(noticeParagraphs("첫째.\r\n\r\n둘째.")).toEqual(["첫째.", "둘째."]);
  });

  test("마크다운 기호는 풀지 않고 글자 그대로 둔다", () => {
    expect(noticeParagraphs("**굵게** [링크](https://example.com)\n\n# 제목")).toEqual([
      "**굵게** [링크](https://example.com)",
      "# 제목",
    ]);
  });

  test("글이 비면 문단이 없다", () => {
    expect(noticeParagraphs("")).toEqual([]);
    expect(noticeParagraphs(" \n\n \n")).toEqual([]);
  });
});

describe("고지 확인을 세울 수 없는 까닭", () => {
  test("전문이 있으면 문제가 없다", () => {
    expect(noticeGateProblem("shop", "전문입니다.")).toBeNull();
    expect(noticeGateProblem(null, "전문입니다.")).toBeNull();
  });

  test("site 가 있는데 전문이 없으면 위젯 설정의 항목 이름을 든다", () => {
    expect(noticeGateProblem("shop", null)).toContain("notice_full");
  });

  test("전문이 공백뿐이어도 없는 것이다", () => {
    expect(noticeGateProblem("shop", "  \n\n ")).toContain("notice_full");
  });

  test("site 가 없으면 속성 이름을 든다", () => {
    expect(noticeGateProblem(null, null)).toContain("site");
  });
});
