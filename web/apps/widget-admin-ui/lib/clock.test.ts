// 서버의 시각을 이 브라우저의 시간대로 분까지 적는 함수(portal-admin 티켓 06). 시험이 도는 PC 의 시간대가 무엇이든 맞도록, 기대는
// 그 시간대의 지역 시각으로 `Date` 를 지어 거꾸로 낸다(시각의 글자는 `toISOString` 으로 UTC 로 바꿔 넘긴다).

import { describe, expect, test } from "vitest";
import { formatMinute } from "./clock.ts";

describe("서버의 시각을 분까지 적기", () => {
  test("지역 시각의 연월일과 시분을 두 자리씩 채워 적는다", () => {
    const local = new Date(2026, 0, 5, 3, 7, 41);

    expect(formatMinute(local.toISOString())).toBe("2026-01-05 03:07");
  });

  test("자정은 0시이고 24시가 아니다", () => {
    const local = new Date(2026, 10, 16, 0, 0, 0);

    expect(formatMinute(local.toISOString())).toBe("2026-11-16 00:00");
  });

  test("날짜가 바뀌는 시각은 지역 시각의 날짜로 적는다", () => {
    const local = new Date(2026, 11, 31, 23, 59, 59);

    expect(formatMinute(local.toISOString())).toBe("2026-12-31 23:59");
  });

  test("소수 초와 시간대 표기가 붙은 글도 같은 순간을 같게 적는다", () => {
    const local = new Date(2026, 5, 9, 14, 30, 12, 123);
    const utc = local.toISOString();
    const plain = utc.replace(/\.\d+Z$/, "Z");
    const offset = utc.replace("Z", "+00:00");

    expect(formatMinute(utc)).toBe("2026-06-09 14:30");
    expect(formatMinute(plain)).toBe("2026-06-09 14:30");
    expect(formatMinute(offset)).toBe("2026-06-09 14:30");
  });

  test("읽을 수 없는 글은 받은 글을 그대로 돌려준다", () => {
    expect(formatMinute("not a date")).toBe("not a date");
    expect(formatMinute("")).toBe("");
  });
});
