// 글을 차례로 풀어 보이는 부품(answer-streaming 명세 "글을 풀어 보이는 빠르기", "덜 온 모양을 감추는 규칙"). 바깥 행동만 본다.
// 시간이 지나며 화면에 보이는 글과, 바로 보이는 때다. 빠르기의 셈은 순수 함수의 시험(`reveal/reveal.test.ts`)이 본다.
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RevealingMarkdown, type RevealingMarkdownProps } from "./RevealingMarkdown";

/** 부품이 한 번 그리고 쉬는 시간보다 짧은 시간 간격. */
const TICK_MS = 10;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** 시간을 조금씩 흘리며 React 가 그 사이에 그리게 한다. */
function pass(ms: number): void {
  for (let passed = 0; passed < ms; passed += TICK_MS) {
    act(() => {
      vi.advanceTimersByTime(TICK_MS);
    });
  }
}

function mount(props: RevealingMarkdownProps) {
  const view = render(<RevealingMarkdown {...props} />);
  return {
    text: (): string => view.container.textContent.replaceAll("(새 탭에서 열림)", ""),
    links: (): number => view.container.querySelectorAll("a").length,
    hrefs: (): string[] =>
      [...view.container.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? ""),
    has: (selector: string): boolean => view.container.querySelector(selector) !== null,
    change(next: RevealingMarkdownProps): void {
      view.rerender(<RevealingMarkdown {...next} />);
    },
  };
}

const LONG = "가나다라마바사아자차카타파하".repeat(30); // 420자

describe("한꺼번에 온 글도 1초쯤에 걸쳐 차례로 보인다", () => {
  it("처음에는 보이지 않고, 앞에서부터 늘어나다가, 다 보인다", () => {
    const view = mount({ text: LONG });
    expect(view.text()).toBe("");
    pass(200);
    const early = view.text();
    expect(early.length).toBeGreaterThan(0);
    expect(early.length).toBeLessThan(LONG.length);
    expect(LONG.startsWith(early)).toBe(true);
    pass(1_500);
    expect(view.text()).toBe(LONG);
  });
});

describe("지난 시간으로 센다", () => {
  it("그린 횟수가 한 번이어도 오래 지났으면 그사이 온 글이 바로 다 보인다", () => {
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const view = mount({ text: LONG });
    now = 30_000;
    act(() => {
      vi.advanceTimersToNextTimer();
    });
    expect(view.text()).toBe(LONG);
    vi.restoreAllMocks();
  });
});

describe("바로 보이라고 시키는 때", () => {
  it("immediate 이면 처음부터 다 보인다", () => {
    expect(mount({ text: LONG, reveal: "immediate" }).text()).toBe(LONG);
  });

  it("기기가 움직임을 줄이도록 설정됐으면 스스로 바로 보인다", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    expect(mount({ text: LONG }).text()).toBe(LONG);
  });

  it("바로 보인 뒤에 이어 온 글은 다시 풀어 보인다", () => {
    const view = mount({ text: LONG, reveal: "immediate" });
    view.change({ text: `${LONG}${LONG}` });
    expect(view.text()).toBe(LONG);
    pass(1_500);
    expect(view.text()).toBe(`${LONG}${LONG}`);
  });
});

describe("글이 다른 글로 바뀐다", () => {
  it("새 글이 지금 보인 글로 시작하면 이어서 푼다", () => {
    const view = mount({ text: LONG });
    pass(200);
    const before = view.text();
    view.change({ text: `${LONG}끝입니다.` });
    expect(view.text()).toBe(before);
    pass(1_500);
    expect(view.text()).toBe(`${LONG}끝입니다.`);
  });

  it("지금 보인 글로 시작하지 않으면 바로 보인다", () => {
    const view = mount({ text: LONG });
    pass(200);
    // 지금 보인 것보다 긴 글이어야 앞의 진척을 그대로 쓰는 것과 갈린다.
    const fixed = "에이전트 코드가 고친 답입니다. ".repeat(40).trimEnd();
    view.change({ text: fixed });
    expect(view.text()).toBe(fixed);
  });
});

describe("자를 자리는 지금 보이려는 앞부분을 보고 정한다", () => {
  it("굵은 글씨와 표의 가운데에 멈춰도 기호가 보이지 않는다", () => {
    const text = [
      "**휴직 기간은 자녀 한 명에 1년**까지이고 나눠 쓸 수 있습니다.",
      "",
      "| 기간 | 급여 |",
      "| --- | --- |",
      "| 1~3개월 | 통상임금의 100% |",
    ].join("\n");
    const view = mount({ text });
    const seen: string[] = [];
    for (let passed = 0; passed < 2_000; passed += TICK_MS) {
      pass(TICK_MS);
      seen.push(view.text());
    }
    expect(seen.filter((shown) => /[*|]|---/.test(shown))).toEqual([]);
    expect(view.has("strong")).toBe(true);
    expect(view.has("table")).toBe(true);
  });

  it("그림글자를 반으로 가르지 않는다", () => {
    const family = "👨‍👩‍👧";
    const view = mount({ text: family.repeat(20) });
    const seen = new Set<string>();
    for (let passed = 0; passed < 1_500; passed += TICK_MS) {
      pass(TICK_MS);
      seen.add(view.text());
    }
    for (const shown of seen) expect(shown).toBe(family.repeat(shown.length / family.length));
  });
});

describe("다 풀어 보인 뒤의 모습", () => {
  const address = "신청은 https://www.example.co.kr";

  it("다 온 글이면 맨 끝의 주소를 누를 수 있다", () => {
    const view = mount({ text: address });
    expect(view.links()).toBe(0);
    pass(1_500);
    expect(view.links()).toBe(1);
  });

  it("덜 온 글이면 다 보인 뒤에도 덜 온 글의 방식으로 그린다", () => {
    const view = mount({ text: address, stage: "arriving" });
    pass(1_500);
    expect(view.links()).toBe(0);
    view.change({ text: address, stage: "complete" });
    expect(view.links()).toBe(1);
  });

  it("푸는 동안에는 다 온 글이어도 덜 온 주소가 누를 수 있게 되는 때가 없다", () => {
    const view = mount({ text: `${address} 에서 합니다.` });
    const hrefs = new Set<string>();
    for (let passed = 0; passed < 1_500; passed += TICK_MS) {
      pass(TICK_MS);
      for (const href of view.hrefs()) hrefs.add(href);
    }
    expect([...hrefs]).toEqual(["https://www.example.co.kr/"]);
  });
});
