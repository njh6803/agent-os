// 글을 풀어 보이는 빠르기(answer-streaming 명세 "글을 풀어 보이는 빠르기"). 기대 값은 명세가 적은 걸린 시간(52자 0.5초, 300자
// 0.9초, 911자 1.2초, 4,000자 1.6초쯤)과 "밀린 글을 0.25초에 따라잡는 빠르기와 초당 80자 가운데 빠른 쪽"이다. 시간은 지난
// 시간으로만 넘기고 화면을 그린 횟수는 함수가 알지 못한다.
import { describe, expect, it } from "vitest";
import { graphemeCut, revealedAfter } from "./reveal";

/** `tick` 밀리초마다 부를 때 `received` 자가 다 보일 때까지 걸리는 밀리초. */
function untilShown(received: number, tick: number): number {
  let shown = 0;
  let elapsed = 0;
  while (shown < received && elapsed < 60_000) {
    shown = revealedAfter(shown, received, tick);
    elapsed += tick;
  }
  return elapsed;
}

describe("revealedAfter", () => {
  it.each([
    [52, 500],
    [300, 900],
    [911, 1_200],
    [4_000, 1_600],
  ])("한꺼번에 온 %i자는 %i밀리초쯤에 다 보인다", (received, about) => {
    expect(Math.abs(untilShown(received, 16) - about)).toBeLessThanOrEqual(60);
  });

  it("밀린 글이 적으면 초당 80자로 보인다", () => {
    expect(revealedAfter(0, 20, 100)).toBeCloseTo(8, 5);
  });

  it("그린 횟수가 아니라 지난 시간으로 센다", () => {
    let often = 0;
    for (let turn = 0; turn < 10; turn += 1) often = revealedAfter(often, 911, 30);
    expect(revealedAfter(0, 911, 300)).toBeCloseTo(often, 5);
  });

  it("오래 지난 뒤에는 그사이 온 글이 모두 보인다", () => {
    expect(revealedAfter(0, 4_000, 10_000)).toBe(4_000);
  });

  it("받은 글자 수를 넘지 않는다", () => {
    expect(revealedAfter(90, 100, 10_000)).toBe(100);
    expect(revealedAfter(100, 100, 50)).toBe(100);
  });
});

describe("graphemeCut", () => {
  it("그림글자 하나를 반으로 가르지 않는다", () => {
    const family = "👨‍👩‍👧";
    const text = `가${family}나`;
    const cuts = Array.from({ length: text.length + 1 }, (_, count) =>
      text.slice(0, graphemeCut(text, count)),
    );
    expect(new Set(cuts)).toEqual(new Set(["", "가", `가${family}`, text]));
  });

  it("나라 깃발처럼 두 코드 점이 한 글자인 것도 가르지 않는다", () => {
    expect(graphemeCut("🇰🇷", 2)).toBe(0);
    expect(graphemeCut("🇰🇷", 4)).toBe(4);
  });
});
