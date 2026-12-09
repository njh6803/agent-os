// 파일 크기를 사람이 읽는 글로 적는 규칙. 백업 목록의 크기 칸과 요약 줄이 쓴다.

import { describe, expect, test } from "vitest";
import { formatBytes } from "./size";

describe("크기의 글", () => {
  test("1000 미만은 바이트 그대로다", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(999)).toBe("999 B");
  });

  test("그 위는 1000 단위로 올려 소수 한 자리까지 적는다", () => {
    expect(formatBytes(1_000)).toBe("1.0 KB");
    expect(formatBytes(48_600_000)).toBe("48.6 MB");
    expect(formatBytes(1_100_000_000)).toBe("1.1 GB");
    expect(formatBytes(18_400_000_000)).toBe("18.4 GB");
  });

  test("반올림으로 단위가 넘치면 다음 단위로 적는다", () => {
    expect(formatBytes(999_960)).toBe("1.0 MB");
  });
});
