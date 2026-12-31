// 감추는 함수 `settled` 가 얼마나 걸리는지, 글 길이에 비례하는지 잰다. `held.mjs` 가 부른다. 시간은 이 기계의 값이다.
import { LONG } from "./answers.mjs";
import { kit } from "./frames.mjs";

function took(run) {
  const from = performance.now();
  run();
  return performance.now() - from;
}

function middle(rounds, run) {
  const times = Array.from({ length: rounds }, (_, index) => took(() => run(index)));
  return times.sort((a, b) => a - b)[Math.floor(rounds / 2)];
}

/** 되풀이할 토막. 짝이 없는 기호만 이어지거나, 앞의 것을 거듭 되짚게 만드는 꼴이다. */
const REPEATED = {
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
/** 한 줄에 빈칸이나 물결표가 길게 이어지는 꼴. 정규식이 되짚기 쉬운 자리다. 첫 판은 `출처` 뒤의 빈칸 4,000개에 8초가 걸렸다. */
const STRETCHED = {
  "출처 뒤의 빈칸": (size) => `출처${" ".repeat(size)}x`,
  "점 뒤의 빈칸": (size) => `--${" ".repeat(size)}x`,
  "정의 뒤의 빈칸": (size) => `[a]:${" ".repeat(size)}x y`,
  "제목 뒤의 빈칸": (size) => `#${" ".repeat(size)}# x`,
  "꺾쇠 뒤의 빈칸": (size) => `<a${" ".repeat(size)}가`,
  "링크 안의 빈칸": (size) => `[a](${" ".repeat(size)}b c)`,
  "물결표와 역따옴표": (size) => `${"~".repeat(size)}\``,
};
const GROWTH = 8;

/** 결과를 찍고, 글 길이에 비례하지 않는 것이 있으면 그 까닭을 낸다. */
export function timing() {
  const long = Object.values(LONG).join("\n\n");
  const text = long.repeat(Math.ceil(12_000 / long.length));
  middle(300, (index) => kit.settled(text.slice(0, 3_000 + index)));
  console.log("\n## 걸리는 시간(가운데 값)");
  console.log("| 글 길이 | `settled` 한 번 | 부품이 그리는 한 번 | 견줌 |");
  console.log("|---|---|---|---|");
  for (const size of [1_000, 4_000, 10_000]) {
    const cut = middle(400, (index) => kit.settled(text.slice(0, size - (index % 100))));
    const draw = middle(25, (index) => kit.arriving(kit.settled(text.slice(0, size - index))));
    const share = ((cut / draw) * 100).toFixed(1);
    console.log(
      `| ${size.toLocaleString("en")}자 | ${(cut * 1000).toFixed(0)}마이크로초 | ${draw.toFixed(1)}밀리초 | ${share}% |`,
    );
  }

  const makers = {
    ...Object.fromEntries(
      Object.entries(REPEATED).map(([name, unit]) => [
        name,
        (size) => unit.repeat(Math.ceil(size / unit.length)),
      ]),
    ),
    ...STRETCHED,
  };
  const fastest = (input) =>
    Math.min(...Array.from({ length: 12 }, () => took(() => kit.settled(input))));
  const grown = Object.entries(makers).map(([name, make]) => {
    const small = fastest(make(50_000));
    const large = fastest(make(50_000 * GROWTH));
    return { name, large, ratio: large / small };
  });
  const steepest = grown.reduce((best, entry) => (entry.ratio > best.ratio ? entry : best));
  const slowest = grown.reduce((best, entry) => (entry.large > best.large ? entry : best));
  console.log(
    `- 병적인 글 ${grown.length}가지를 50,000자에서 400,000자로 ${GROWTH}배 늘리면 시간이 많아야 ${steepest.ratio.toFixed(1)}배다(${steepest.name}). 비례하면 ${GROWTH}배, 제곱이면 ${GROWTH ** 2}배다. 400,000자에서 가장 느린 것은 ${slowest.name} ${slowest.large.toFixed(0)}밀리초다.`,
  );
  return steepest.ratio < GROWTH * 2.5
    ? []
    : [`시간: ${steepest.name} 이 ${steepest.ratio.toFixed(1)}배로 늘었다`];
}
