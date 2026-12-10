// 백업 예약의 cron 표현식에서 주기를 짓는 규칙(ops-backup-upgrade 명세 "예약 창의 늘 보이는 cron 칸", "사람 말 풀이는 짓지
// 않는다"). 이 규칙은 한 자리에 둔다. 백업 목록의 실행 주기 칸이 쓰고, 예약 표와 예약 창(티켓 11)도 같은 것을 쓴다.
//
// 고르는 칸으로 다시 지을 수 있는 꼴은 셋뿐이다. 분과 시가 숫자 하나씩이고, 나머지가 `* * *`(매일), `* * 요일`(매주, 요일은
// 0이 일요일인 숫자 하나), `날짜 * *`(매달, 날짜가 예약 창이 고르는 1, 15, 28, 31 가운데 하나)이다. 그 밖의 표현식은 사람
// 말로 풀지 않고 표현식과 시간대를 그대로 보인다(`0 */6 * * * (UTC)`).

/** 예약 창의 매달이 고르는 날짜. 달마다 없을 수 있는 날짜는 31 하나다. */
export const MONTH_DAYS = [1, 15, 28, 31] as const;
export type MonthDay = (typeof MONTH_DAYS)[number];

export type CronShape =
  | { readonly kind: "daily"; readonly minute: number; readonly hour: number }
  | {
      readonly kind: "weekly";
      readonly minute: number;
      readonly hour: number;
      /** 0(일요일)부터 6(토요일). */
      readonly weekday: number;
    }
  | {
      readonly kind: "monthly";
      readonly minute: number;
      readonly hour: number;
      readonly day: MonthDay;
    };

/** 요일 이름. 인덱스가 표현식의 요일 숫자다(0 이 일요일). 예약 창의 요일 칸이 쓴다. */
export const WEEKDAYS = [
  "일요일",
  "월요일",
  "화요일",
  "수요일",
  "목요일",
  "금요일",
  "토요일",
] as const;

/**
 * 앞에 0을 붙이지 않은 한두 자리 숫자 하나. 범위(`1-3`)와 목록(`1,2`)과 간격(`0/6`)은 숫자 하나가 아니다. `05`처럼 앞에 0이
 * 붙은 글은 `buildCron`이 `5`로 다시 짓게 되어 저장된 글자가 조용히 바뀌므로 읽지 않는다.
 */
function numberIn(field: string, max: number): number | null {
  if (!/^(0|[1-9]\d?)$/.test(field)) {
    return null;
  }
  const value = Number(field);
  return value <= max ? value : null;
}

function monthDayOf(field: string): MonthDay | null {
  const value = numberIn(field, 31);
  return MONTH_DAYS.find((day) => day === value) ?? null;
}

/** 표현식을 고르는 칸의 꼴로 다시 지을 수 있으면 그 꼴을, 아니면 null 이다. */
export function readCron(cron: string): CronShape | null {
  const fields = cron.trim().split(/\s+/);
  const [minuteField, hourField, dayField, monthField, weekdayField] = fields;
  if (
    fields.length !== 5 ||
    minuteField === undefined ||
    hourField === undefined ||
    dayField === undefined ||
    monthField === undefined ||
    weekdayField === undefined
  ) {
    return null;
  }
  const minute = numberIn(minuteField, 59);
  const hour = numberIn(hourField, 23);
  if (minute === null || hour === null || monthField !== "*") {
    return null;
  }
  if (dayField === "*" && weekdayField === "*") {
    return { kind: "daily", minute, hour };
  }
  if (dayField === "*") {
    const weekday = numberIn(weekdayField, 6);
    return weekday === null ? null : { kind: "weekly", minute, hour, weekday };
  }
  if (weekdayField === "*") {
    const day = monthDayOf(dayField);
    return day === null ? null : { kind: "monthly", minute, hour, day };
  }
  return null;
}

/** 시각 칸에 적는 글("04:05"). 시와 분은 두 자리씩이다. */
export function clockText({
  hour,
  minute,
}: {
  readonly hour: number;
  readonly minute: number;
}): string {
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/** 시각 칸의 글("4:05", "04:30")을 시와 분으로 읽는다. 시:분이 아니거나 범위 밖이면 null 이다. */
export function parseClock(
  text: string,
): { readonly hour: number; readonly minute: number } | null {
  const found = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (found === null) {
    return null;
  }
  const hour = Number(found[1]);
  const minute = Number(found[2]);
  return hour <= 23 && minute <= 59 ? { hour, minute } : null;
}

/** 고르는 칸의 꼴로 표현식을 짓는다. `readCron` 의 거꾸로이고 지은 표현식은 읽으면 같은 꼴로 돌아온다. */
export function buildCron(shape: CronShape): string {
  switch (shape.kind) {
    case "daily":
      return `${String(shape.minute)} ${String(shape.hour)} * * *`;
    case "weekly":
      return `${String(shape.minute)} ${String(shape.hour)} * * ${String(shape.weekday)}`;
    case "monthly":
      return `${String(shape.minute)} ${String(shape.hour)} ${String(shape.day)} * *`;
  }
}

/**
 * 실행 주기의 글. 매일은 "매일 03:00", 매주는 "매주 일요일 04:30", 매달은 "매달 15일 03:00"이고, 읽을 수 없는 표현식은
 * 표현식 뒤에 괄호로 시간대를 붙여 그대로 보인다(시 칸이 6시간 간격인 표현식이면 그 표현식에 " (UTC)"를 붙인 꼴이다. 글자 그대로의
 * 예는 파일 머리와 시험(`cadence.test`)에 있다. 간격 표기의 별표와 빗금이 붙은 글자는 이 블록 주석을 끊어서 여기 쓰지 못한다).
 */
export function cadenceLabel(cron: string, timezone: string): string {
  const shape = readCron(cron);
  if (shape === null) {
    return `${cron} (${timezone})`;
  }
  switch (shape.kind) {
    case "daily":
      return `매일 ${clockText(shape)}`;
    case "weekly":
      return `매주 ${WEEKDAYS[shape.weekday] ?? ""} ${clockText(shape)}`;
    case "monthly":
      return `매달 ${String(shape.day)}일 ${clockText(shape)}`;
  }
}
