// 예약의 시간대로 시각을 적는 함수들(ops-backup-upgrade 명세 "화면"의 시각 규칙). 이 브라우저의 시간대는 시험이 America/New_York 로 고정한다.

import { describe, expect, test } from "vitest";
import { formatMinute, formatRun, timeZoneNames, zoneClock } from "./clock";

describe("예약의 시간대로 적기", () => {
  test("서버의 시각을 그 예약의 시간대의 날짜와 시각으로 적는다", () => {
    // 2026-12-01 18:00 UTC 는 서울에서 12월 2일 새벽 3시다.
    expect(formatMinute(zoneClock("Asia/Seoul"), "2026-12-01T18:00:00Z")).toBe("2026-12-02 03:00");
  });

  test("시간대가 달라도 같은 순간이 그 시간대의 시계로 적힌다", () => {
    expect(formatMinute(zoneClock("UTC"), "2026-12-01T18:00:00Z")).toBe("2026-12-01 18:00");
    expect(formatMinute(zoneClock("America/New_York"), "2026-12-01T18:00:00Z")).toBe(
      "2026-12-01 13:00",
    );
  });

  test("미리 보기의 한 줄은 날짜 뒤에 요일이 한 글자로 붙는다", () => {
    expect(formatRun("Asia/Seoul", "2026-12-05T19:30:00Z")).toBe("2026-12-06 (일) 04:30");
  });

  test("시계가 모르는 이름이어도 던지지 않고 이 브라우저의 시간대로 적는다", () => {
    const at = "2026-12-01T18:00:00Z";
    const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
    expect(formatMinute(zoneClock("Mars/Olympus"), at)).toBe(formatMinute(zoneClock(here), at));
    expect(formatRun("Mars/Olympus", at)).toBe(formatRun(here, at));
  });
});

describe("시간대 선택지", () => {
  test("브라우저가 아는 이름 위에 UTC와 덧붙인 이름이 한 번씩만 들고 정렬되어 있다", () => {
    const names = timeZoneNames(["Asia/Seoul", "UTC", "Asia/Seoul"]);
    expect(names).toContain("UTC");
    expect(names.filter((name) => name === "Asia/Seoul")).toHaveLength(1);
    expect(names).toEqual([...names].sort());
  });

  test("브라우저 목록에 없는 이름도 덧붙이면 선택지에 든다", () => {
    expect(timeZoneNames(["Mars/Olympus"])).toContain("Mars/Olympus");
  });
});
