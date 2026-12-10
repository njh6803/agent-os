// 서버의 시각(ISO 8601)을 이 브라우저의 시간대로 적는 함수들. 실행 목록, 대화 목록, 대화 화면, 계정 목록이 함께 쓴다.
// 실행 패널은 트레이스의 UTC 값을 그대로 보이므로 쓰지 않는다. 하이드레이션 뒤에만 그려지는 본문이라 서버의 시간대와
// 갈릴 일이 없다(`AdminScreen`).

/**
 * 이 브라우저의 시간대로 시각을 적는 형식. 시간대를 주지 않아 `Intl` 이 고른 시간대이고, 그 이름도 이것이 든다. 숫자는
 * 늘 라틴 숫자이고 시는 0~23 이다. `hour12: false` 대신 시 주기를 바로 준다. 옛 사양을 따르는 엔진은 `hour12: false` 에
 * en-US 의 자정을 24 로 적을 수 있다(그런 엔진에서 재지는 않았다. Node 24.19·ICU 78.3 에서 `node -e` 로 손으로 보니
 * 둘 다 00 이었다).
 */
export function localClock(): Intl.DateTimeFormat {
  return clockIn(undefined);
}

/** 시간대를 주면 그 시간대의, 주지 않으면(`undefined`) 이 브라우저의 시간대의 시계다. 형식은 `localClock` 이 말한 그대로다. */
function clockIn(timeZone: string | undefined): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone,
    hourCycle: "h23",
    numberingSystem: "latn",
  });
}

function partsOf(
  clock: Intl.DateTimeFormat,
  at: string,
): (type: Intl.DateTimeFormatPartTypes) => string {
  const parts = clock.formatToParts(new Date(at));
  return (type) => parts.find((found) => found.type === type)?.value ?? "";
}

/** "YYYY-MM-DD HH:mm:ss". 초 아래는 버린다. */
export function formatTime(clock: Intl.DateTimeFormat, at: string): string {
  const part = partsOf(clock, at);
  return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}:${part("second")}`;
}

/** "YYYY-MM-DD HH:mm". 초는 적지 않는다. */
export function formatMinute(clock: Intl.DateTimeFormat, at: string): string {
  const part = partsOf(clock, at);
  return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}`;
}

/**
 * 시간대 이름이 가리키는 시계. 백업 예약의 다음 실행과 돌지 않은 시각처럼 예약의 시간대로 적는 자리가 쓴다(그 밖의 시각은
 * `localClock`). 서버가 아는 이름을 이 브라우저의 `Intl` 이 모를 수 있어(`RangeError`) 그때는 던지지 않고 이 브라우저의
 * 시간대로 적는다.
 */
export function zoneClock(timeZone: string): Intl.DateTimeFormat {
  try {
    return clockIn(timeZone);
  } catch {
    return localClock();
  }
}

/** 미리 보기의 한 줄. 그 시간대의 "YYYY-MM-DD (요일) HH:mm"이고 요일은 한 글자다. */
export function formatRun(timeZone: string, at: string): string {
  const clock = zoneClock(timeZone);
  const part = partsOf(clock, at);
  let weekday = "";
  try {
    weekday = new Intl.DateTimeFormat("ko-KR", {
      weekday: "short",
      timeZone: clock.resolvedOptions().timeZone,
    }).format(new Date(at));
  } catch {
    weekday = "";
  }
  return `${part("year")}-${part("month")}-${part("day")} (${weekday}) ${part("hour")}:${part("minute")}`;
}

/**
 * 시간대를 고르는 칸의 이름들. 이 브라우저의 `Intl` 이 아는 이름에 UTC 와 `extra`(고치려는 예약에 저장된 이름, 이 브라우저의
 * 시간대)를 더하고, 겹치는 것은 하나로 해서 이름 차례로 늘어놓는다. `extra` 를 더하는 까닭은 서버가 아는 이름을 이 브라우저가
 * 목록에 싣지 않아도 그 예약을 고칠 때 이름이 사라지지 않게 하려는 것이다.
 */
export function timeZoneNames(extra: readonly string[]): string[] {
  let known: string[] = [];
  try {
    known = Intl.supportedValuesOf("timeZone");
  } catch {
    known = [];
  }
  return Array.from(new Set([...known, "UTC", ...extra])).sort();
}

/** "HH:mm". 잠김이 풀리는 시각처럼 곧 닥칠 때에 쓴다. */
export function formatClockTime(clock: Intl.DateTimeFormat, at: string): string {
  const part = partsOf(clock, at);
  return `${part("hour")}:${part("minute")}`;
}
