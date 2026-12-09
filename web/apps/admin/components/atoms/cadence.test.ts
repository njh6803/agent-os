// 예약의 cron 표현식에서 주기를 짓는 규칙(ops-backup-upgrade 명세 "예약 창의 늘 보이는 cron 칸", "사람 말 풀이는 짓지 않는다").
// 백업 목록의 실행 주기 칸이 쓰고, 예약 표와 예약 창(티켓 11)이 같은 규칙을 쓴다.

import { describe, expect, test } from "vitest";
import { cadenceLabel, readCron } from "./cadence";

describe("읽을 수 있는 꼴", () => {
  test("분과 시가 숫자 하나이고 나머지가 * * * 이면 매일이다", () => {
    expect(readCron("0 3 * * *")).toEqual({ kind: "daily", minute: 0, hour: 3 });
  });

  test("나머지가 * * 요일이면 매주이고 요일은 0(일요일)부터 6(토요일)이다", () => {
    expect(readCron("30 4 * * 0")).toEqual({ kind: "weekly", minute: 30, hour: 4, weekday: 0 });
    expect(readCron("0 21 * * 6")).toEqual({ kind: "weekly", minute: 0, hour: 21, weekday: 6 });
  });

  test("나머지가 날짜 * * 이고 날짜가 1, 15, 28, 31 가운데 하나이면 매달이다", () => {
    for (const day of [1, 15, 28, 31]) {
      expect(readCron(`0 3 ${String(day)} * *`)).toEqual({
        kind: "monthly",
        minute: 0,
        hour: 3,
        day,
      });
    }
  });

  test("칸 사이의 공백이 여럿이어도 읽는다", () => {
    expect(readCron("  15   2  *  *   *  ")).toEqual({ kind: "daily", minute: 15, hour: 2 });
  });
});

describe("읽을 수 없는 꼴", () => {
  test.each([
    ["0 */6 * * *", "시가 숫자 하나가 아니다"],
    ["0 3 30 * *", "매달의 날짜가 고르는 칸의 값이 아니다"],
    ["0 3 * 6 *", "달이 정해졌다"],
    ["0 3 1 * 1", "날짜와 요일이 함께 정해졌다"],
    ["0 3 * * 7", "요일이 0~6 밖이다"],
    ["60 3 * * *", "분이 59를 넘는다"],
    ["0 24 * * *", "시가 23을 넘는다"],
    ["0 3 * *", "칸이 모자라다"],
    ["0 3 * * * *", "칸이 넘친다"],
    ["0,30 3 * * *", "분이 둘이다"],
    ["", "비었다"],
  ])("%s 은 다시 지을 수 없다(%s)", (cron) => {
    expect(readCron(cron)).toBeNull();
  });
});

describe("실행 주기의 글", () => {
  test("매일은 매일 HH:mm 이다", () => {
    expect(cadenceLabel("0 3 * * *", "Asia/Seoul")).toBe("매일 03:00");
  });

  test("매주는 요일 이름과 HH:mm 이다", () => {
    expect(cadenceLabel("30 4 * * 0", "Asia/Seoul")).toBe("매주 일요일 04:30");
    expect(cadenceLabel("5 21 * * 3", "UTC")).toBe("매주 수요일 21:05");
  });

  test("매달은 날짜와 HH:mm 이다", () => {
    expect(cadenceLabel("0 3 15 * *", "Asia/Seoul")).toBe("매달 15일 03:00");
  });

  test("읽을 수 없는 표현식은 표현식과 시간대를 그대로 보인다", () => {
    expect(cadenceLabel("0 */6 * * *", "UTC")).toBe("0 */6 * * * (UTC)");
    expect(cadenceLabel("0 3 30 * *", "Asia/Seoul")).toBe("0 3 30 * * (Asia/Seoul)");
  });
});
