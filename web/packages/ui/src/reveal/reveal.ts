// 글을 풀어 보이는 빠르기(answer-streaming 명세 "글을 풀어 보이는 빠르기", ADR 0075). 규칙은 "밀린 글(받았지만 아직 보이지 않은
// 글)을 0.25초에 따라잡는 빠르기와 초당 80자 가운데 빠른 쪽으로 보인다"이다. 그리는 일은 부품
// (`components/molecules/RevealingMarkdown.tsx`)이 하고 여기는 지난 시간과 글자 수만 받는 순수 함수다. 글자 수는 UTF-16
// 코드 단위로 세고 자를 때만 글자 하나의 경계로 맞춘다. 세 값은 어림이라 써 보며 바꿔도 된다(명세 "어림으로 둔 값").

/** 밀린 글을 따라잡는 시간(밀리초). */
const CATCH_UP_MS = 250;
/** 아무리 조금 밀려도 초당 이만큼은 보인다. */
const LEAST_PER_SECOND = 80;
/** 한 번 그린 뒤 다음에 그리기까지 쉬는 시간(밀리초). */
export const REST_MS = 50;
/** 밀린 글이 이보다 많으면 따라잡는 빠르기가 초당 80자보다 빠르다. */
const LINEAR_BELOW = (LEAST_PER_SECOND * CATCH_UP_MS) / 1000;

/**
 * `shown` 자를 보인 때부터 `elapsedMs` 가 지난 뒤에 보일 글자 수. 소수이고 `received` 를 넘지 않는다. 그리는 간격이 달라도 같은
 * 시간이 지나면 같은 값이 되도록, 따라잡는 구간을 지수로 풀어 셈한다.
 */
export function revealedAfter(shown: number, received: number, elapsedMs: number): number {
  let behind = received - shown;
  if (behind <= 0) return received;
  let ms = elapsedMs;
  if (behind > LINEAR_BELOW) {
    const untilLinear = CATCH_UP_MS * Math.log(behind / LINEAR_BELOW);
    if (ms < untilLinear) return received - behind * Math.exp(-ms / CATCH_UP_MS);
    ms -= untilLinear;
    behind = LINEAR_BELOW;
  }
  behind -= (LEAST_PER_SECOND * ms) / 1000;
  return behind > 0 ? received - behind : received;
}

const SEGMENTER = new Intl.Segmenter("ko", { granularity: "grapheme" });

/** `count` 자 안에서 글자 하나(그림글자, 결합 문자)를 가르지 않는 자를 자리. */
export function graphemeCut(text: string, count: number): number {
  if (count >= text.length) return text.length;
  return SEGMENTER.segment(text).containing(count)?.index ?? 0;
}
