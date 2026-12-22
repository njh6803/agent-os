// 서버의 시각(ISO 8601)을 이 브라우저의 시간대로 "YYYY-MM-DD HH:mm" 으로 적는다. 사이트 목록의 마지막으로 바꾼 때가 쓴다. 하이드레이션
// 뒤에만 그려지는 본문이라 서버의 시간대와 갈릴 일이 없다(`OperatorScreen` 이 로그인을 확인한 뒤에야 본문을 그린다).

/**
 * 이 브라우저의 시간대로 시각을 적는 형식. 시간대를 주지 않아 `Intl` 이 고른 시간대다. 숫자는 늘 라틴 숫자이고 시는 0~23 이다.
 * `hour12: false` 대신 시 주기를 바로 준다(옛 사양을 따르는 엔진은 자정을 24 로 적을 수 있다).
 */
const MINUTE = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  numberingSystem: "latn",
});

/** "YYYY-MM-DD HH:mm". 초는 적지 않는다. 읽을 수 없는 글이면 받은 글을 그대로 돌려준다. */
export function formatMinute(at: string): string {
  const time = new Date(at);
  if (Number.isNaN(time.getTime())) {
    return at;
  }
  const parts = MINUTE.formatToParts(time);
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((found) => found.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}`;
}
