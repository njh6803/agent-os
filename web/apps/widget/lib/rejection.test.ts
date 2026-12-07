// 시작과 이어 가기의 거절이 위젯의 다음 걸음으로 옮겨지는 표(lib/rejection.ts). 특히 어느 거절이 질문을 입력창에 되돌리는지를 본다
// (widget-login-state 명세 "되돌려 놓는 규칙").

import { describe, expect, test } from "vitest";
import { runStep } from "./rejection";

const STARTING = { continuing: false, retried: false } as const;

describe("질문을 입력창에 되돌리는 거절", () => {
  test("서버가 실행을 세우지 않고 거절한 401, 422, 429 는 되돌린다", () => {
    for (const status of [401, 422, 429]) {
      expect(runStep(status, STARTING)).toBe("return");
    }
  });

  test("이어 가기 중에도 같은 거절은 되돌린다", () => {
    for (const status of [401, 422, 429]) {
      expect(runStep(status, { continuing: true, retried: false })).toBe("return");
    }
  });

  test("실행이 섰는지 알 수 없는 5xx 와 네트워크 실패는 되돌리지 않고 결말을 준다", () => {
    for (const status of [500, 502, 503, null]) {
      expect(runStep(status, STARTING)).toBe("settle");
    }
  });

  test("그 밖의 거절(404 시작, 409)도 되돌리지 않는다", () => {
    expect(runStep(404, STARTING)).toBe("settle");
    expect(runStep(409, STARTING)).toBe("settle");
  });
});

describe("이어 가기의 404", () => {
  test("첫 404 는 다시 보내고 둘째 404 는 시작으로 다시 보낸다", () => {
    expect(runStep(404, { continuing: true, retried: false })).toBe("retry");
    expect(runStep(404, { continuing: true, retried: true })).toBe("restart");
  });
});
