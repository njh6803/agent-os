// 되돌리는 질문과 입력창의 글을 합치는 규칙(lib/returned.ts, widget-login-state 명세 "사람이 그사이 적은 글").

import { describe, expect, test } from "vitest";
import { mergeReturned } from "./returned";

describe("입력창이 비어 있을 때", () => {
  test("되돌리는 글이 그대로 입력창이 된다", () => {
    expect(mergeReturned("1,284 더하기 3,716은?", "")).toBe("1,284 더하기 3,716은?");
  });

  test("공백만 있는 입력창도 비었다고 보아 되돌리는 글만 남는다", () => {
    expect(mergeReturned("질문", "  \n ")).toBe("질문");
  });
});

describe("입력창에 글이 있을 때", () => {
  test("되돌리는 글을 앞에 두고 줄을 바꿔 사람이 적은 글을 잇는다", () => {
    expect(mergeReturned("앞서 보낸 질문", "그 뒤에 적은 글")).toBe(
      "앞서 보낸 질문\n그 뒤에 적은 글",
    );
  });

  test("사람이 적은 글은 앞뒤 공백까지 한 글자도 바꾸지 않는다", () => {
    expect(mergeReturned("질문", "  적은 글 \n")).toBe("질문\n  적은 글 \n");
  });

  test("되돌리는 글에 줄바꿈이 있어도 그대로 앞에 둔다", () => {
    expect(mergeReturned("첫 줄\n둘째 줄", "뒤")).toBe("첫 줄\n둘째 줄\n뒤");
  });
});
