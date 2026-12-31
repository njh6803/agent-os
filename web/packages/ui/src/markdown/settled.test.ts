// 덜 온 끝을 감추는 함수의 두 성질. 원문의 뒤를 자를 뿐 닫는 기호를 지어 붙이지 않는다는 것과, 기호나 빈칸을 길게 되풀이한
// 글에서 느려지지 않는다는 것이다(answer-streaming 명세의 Testing Decisions 32). 무엇이 감춰지는지는 부품의 시험
// (`components/molecules/Markdown.arriving.test.tsx`)이 화면으로 본다.
import { describe, expect, it } from "vitest";
import { LONG, MAIN } from "./cases/answers";
import { settled } from "./settled";

describe("원문의 뒤를 잘라 둘 뿐이다", () => {
  it("어느 앞부분을 주어도 낸 글은 받은 글의 앞부분이다", () => {
    const texts = [MAIN, ...Object.values(LONG)];
    const added: string[] = [];
    for (const text of texts) {
      let raw = "";
      for (const char of text) {
        raw += char;
        const cut = settled(raw);
        if (!raw.startsWith(cut)) added.push(`${raw.slice(-20)} → ${cut.slice(-20)}`);
      }
    }
    expect(added).toEqual([]);
  });
});

/** 되풀이할 토막. 짝이 없는 기호만 이어지거나, 앞의 것을 거듭 되짚게 만드는 꼴이다. */
const REPEATED: Readonly<Record<string, string>> = {
  별표: "*",
  역따옴표: "`",
  물결표: "~",
  "여는 대괄호": "[",
  이미지: "![",
  "링크 시작": "[a](",
  꺾쇠: "<",
  엔티티: "&",
  역슬래시: "\\",
  "섞인 별표": "*a **b ",
  "섞인 역따옴표": "`a ``b ",
  "닫힌 굵게": "**a** ",
  "대괄호 짝": "[a] ",
  "꺾쇠와 글": "<a b",
  "링크의 제목": '[a](b "c ',
  "세로줄 줄": "|a|b|\n",
  "한 글자 줄": "a\n",
  인용: "> ",
  "점과 줄": "- a\n",
};

/** 한 줄에 빈칸이나 물결표가 길게 이어지는 꼴. 정규식이 되짚기 쉬운 자리다. */
const STRETCHED: Readonly<Record<string, (size: number) => string>> = {
  "출처 뒤의 빈칸": (size) => `출처${" ".repeat(size)}x`,
  "점 뒤의 빈칸": (size) => `--${" ".repeat(size)}x`,
  "정의 뒤의 빈칸": (size) => `[a]:${" ".repeat(size)}x y`,
  "제목 뒤의 빈칸": (size) => `#${" ".repeat(size)}# x`,
  "꺾쇠 뒤의 빈칸": (size) => `<a${" ".repeat(size)}가`,
  "링크 안의 빈칸": (size) => `[a](${" ".repeat(size)}b c)`,
  "물결표와 역따옴표": (size) => `${"~".repeat(size)}\``,
  // 링크 제목의 닫는 괄호가 글 끝에만 있어, `]` 마다 끝까지 다시 찾으면 제곱이 된다.
  "닫는 괄호가 끝에만 있는 링크 제목": (size) => {
    const links = Math.ceil(size / 6);
    return `${"[".repeat(links)}${"](a (".repeat(links)})x`;
  },
  // 위의 꼴에서 닫는 괄호 뒤에 빈칸이 길면, `]` 마다 그 빈칸을 다시 지날 때 제곱이 된다.
  "닫는 괄호 뒤에 빈칸이 긴 링크 제목": (size) => {
    const links = Math.ceil(size / 60);
    return `${"[".repeat(links)}${"](a (".repeat(links)})${" ".repeat(size)}x`;
  },
};

// 작은 글은 글 길이와 무관한 비용이 커서 제곱으로 느려져도 비율이 스무 배를 겨우 넘는다. 4,000자에서 32,000자로 재던 때에는
// 제곱으로 만든 변이가 초록인 회차가 있었다(`reveal_mutations.toml`).
const SIZE = 20_000;
const GROWTH = 8;
/**
 * 늘린 글이 이보다 빨리 끝나면 비율을 보지 않는다. 다른 검사와 함께 도는 커밋의 전체 실행에서는 수십 밀리초가 흔들려, 비례하는
 * 글도 비율이 서른 배까지 나왔다(48ms). 제곱으로 느려지는 것은 이 크기에서 수백 밀리초가 넘는다.
 */
const FLOOR_MS = 200;

/** 여러 번 재어 가장 빠른 것. 다른 일에 밀린 회차가 비율을 올리지 않게 한다. */
function fastest(input: string): number {
  let best = Infinity;
  for (let turn = 0; turn < 7; turn += 1) {
    const started = performance.now();
    settled(input);
    best = Math.min(best, performance.now() - started);
  }
  return best;
}

describe("길게 되풀이한 글에서 느려지지 않는다", () => {
  const makers: Readonly<Record<string, (size: number) => string>> = {
    ...Object.fromEntries(
      Object.entries(REPEATED).map(([name, unit]) => [
        name,
        (size: number) => unit.repeat(Math.ceil(size / unit.length)),
      ]),
    ),
    ...STRETCHED,
  };

  it(`${String(GROWTH)}배로 늘려도 걸린 시간이 스무 배를 넘지 않는다`, () => {
    const slow = Object.entries(makers).flatMap(([name, make]) => {
      const small = fastest(make(SIZE));
      const large = fastest(make(SIZE * GROWTH));
      return large > Math.max(small * 20, FLOOR_MS)
        ? [`${name}: ${small.toFixed(2)}ms → ${large.toFixed(2)}ms`]
        : [];
    });
    expect(slow).toEqual([]);
  });
});
