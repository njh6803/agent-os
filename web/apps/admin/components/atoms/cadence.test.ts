// 예약의 cron 표현식에서 주기를 짓는 규칙(ops-backup-upgrade 명세 "예약 창의 늘 보이는 cron 칸", "사람 말 풀이는 짓지 않는다").
// 백업 목록의 실행 주기 칸이 쓰고, 예약 표와 예약 창(티켓 11)이 같은 규칙을 쓴다.

import { describe, expect, test } from "vitest";
import { buildCron, cadenceLabel, clockText, parseClock, readCron } from "./cadence";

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
    ["05 4 * * *", "분에 앞의 0이 붙어 다시 지으면 글자가 달라진다"],
    ["0 03 * * 1", "시에 앞의 0이 붙어 다시 지으면 글자가 달라진다"],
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

describe("고르는 칸의 값으로 표현식 짓기", () => {
  test("매일은 분 시 * * * 이다", () => {
    expect(buildCron({ kind: "daily", minute: 0, hour: 3 })).toBe("0 3 * * *");
  });

  test("매주는 요일을 마지막 칸에 둔다", () => {
    expect(buildCron({ kind: "weekly", minute: 30, hour: 4, weekday: 1 })).toBe("30 4 * * 1");
  });

  test("매달은 날짜를 셋째 칸에 둔다", () => {
    expect(buildCron({ kind: "monthly", minute: 0, hour: 3, day: 31 })).toBe("0 3 31 * *");
  });

  test("지은 표현식은 읽으면 같은 꼴로 돌아온다", () => {
    const shapes = [
      { kind: "daily", minute: 5, hour: 21 },
      { kind: "weekly", minute: 0, hour: 0, weekday: 6 },
      { kind: "monthly", minute: 59, hour: 23, day: 15 },
    ] as const;
    for (const shape of shapes) {
      expect(readCron(buildCron(shape))).toEqual(shape);
    }
  });
});

describe("시각 칸의 글", () => {
  test("시:분을 시와 분의 숫자로 읽는다", () => {
    expect(parseClock("04:30")).toEqual({ hour: 4, minute: 30 });
    expect(parseClock("4:05")).toEqual({ hour: 4, minute: 5 });
    expect(parseClock(" 23:59 ")).toEqual({ hour: 23, minute: 59 });
  });

  test.each(["", "24:00", "12:60", "1230", "12:3", "ab:cd", "12:30:00"])(
    "%s 은 시각이 아니다",
    (text) => {
      expect(parseClock(text)).toBeNull();
    },
  );

  test("시각 칸에 적을 글은 두 자리씩이다", () => {
    expect(clockText({ hour: 4, minute: 5 })).toBe("04:05");
  });
});
