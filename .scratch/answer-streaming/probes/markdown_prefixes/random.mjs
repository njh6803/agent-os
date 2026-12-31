// 답에 나올 만한 토막을 무작위로 이어 붙인 글을 짓는다. `held.mjs` 가 규칙이 손으로 고른 글에만 맞춰지지 않았는지 볼 때 쓴다.
// 씨앗이 같으면 같은 글이 나온다.
//
// 받아들일 한계로 이미 안 것은 토막에 넣지 않았다(역슬래시로 쓴 별표, 빈 줄 없이 그은
// `---`, 뒤에 정의가 오는 참조 링크, 가운데에 온 출처, 줄 머리에 태그만 온 HTML). 넣으면 그 어긋남이 새 어긋남을 가린다.
// 글자 뒤의 별표 하나와 한 문단의 물결표 둘은 answer-markdown 05 가 부품을 고쳐 한계가 아니지만, 앞의 수와 견주려고 토막은
// 그대로 둔다.

function random(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const FENCE = "```";
const SITE = "https://www.a-b.co.kr";
const WORDS = [
  ...[
    "신청서를",
    "냅니다.",
    "휴직",
    "기간은",
    "최대",
    "1년",
    "입니다.",
    "그리고",
    "부서장이",
    "2026년",
  ],
  ...[
    "3개월(90일)",
    "R&D",
    "a[1]",
    "__init__.py",
    "확인합니다!",
    "100%",
    '"규정"',
    "제4장,",
    "값 < 3",
  ],
  ...["12.5", "C++", "#태그", "50% 할인!"],
];
const CODE = [
  `${FENCE}bash\ncurl a | b **x**\n\n- y\n${FENCE}`,
  `${FENCE}\n\`x\`\n\`\`\n${FENCE}`,
  "~~~\na\n~~~",
  `\`${FENCE}md\n${FENCE}\nx\n${FENCE}\n\`${FENCE}`,
  `${FENCE}\n| a | b |\n# x\n1. y\n${FENCE}`,
];
const SOURCES = [
  ...["", "", ""],
  "\n\n출처\n1. 편람, 12쪽\n2. 규정 [개정]",
  `\n\n**출처**\n\n1. [편람](${SITE}/s)\n2. 규정`,
  "\n\n출처\n[1] 편람\n[2] 규정",
  "\n\n출처:\n1. 편람",
  "\n\n## 출처\n\n1. **편람**",
  "\n\n출처\n\n1. 편람\n\n2. 규정",
  "\n출처\n1. 편람\n2. 규정",
  "\n**출처**\n1. 편람",
];

/** 씨앗 하나에서 글 `count` 편을 짓는다. */
export function randomAnswers(count, seed) {
  const next = random(seed);
  const pick = (list) => list[Math.floor(next() * list.length)];
  const times = (most, make) =>
    Array.from({ length: 1 + Math.floor(next() * most) }, (_, index) => make(index));
  const words = () => times(4, () => pick(WORDS)).join(" ");
  const inlines = [
    ...[words, words, words, words],
    () => `**${words()}**`,
    () => `**${words()}**는`,
    () => `(**${words()}**)`,
    () => `총**${words()}**`,
    () => `**${words()}:** ${words()}`,
    () => `**${words()} *${words()}* ${words()}**`,
    () => `**${words()} *${words()}***`,
    () => `*${words()}*`,
    () => `*${words()}*은`,
    () => `***${words()}***`,
    () => `~~${words()}~~`,
    () => `\`${pick(["a[1]", "x | y", "**k", "f(x)", "<b>", "a\\"])}\``,
    () => "``a`b``",
    () => `[${words()}](${SITE}/${pick(["x", "x_(y)", "x?a=1&b=2", "한글"])})`,
    () => `[${words()}](${SITE}/x "제목")`,
    () => `[**${words()}**](${SITE}/x)`,
    () => `**[${words()}](${SITE}/x)**을`,
    () => `**[${words()}](${SITE}/x)(참고)**을`,
    () => pick(["[1]", "[1][2]", "[3].", "[개정 4판]", "**[1]**", "[^1]"]),
    () => `<${SITE}/${pick(["x", "y"])}>`,
    () => pick([`${SITE}/refund`, `(${SITE}/x)`, `${SITE}/x에서`, `(${SITE}/x)에서`]),
    () =>
      pick([
        "List<String>",
        "a < b",
        "글<br>글",
        "&amp;",
        "&copy; 2026",
        "![그림](https://a.b/c.png)",
      ]),
    () => `글 <a href="${SITE}" target="_blank">여기</a>`,
  ];
  const inline = () => times(5, () => pick(inlines)()).join(" ");
  const cells = [
    words,
    () => `**${words()}**`,
    () => `${words()} [1]`,
    () => pick(["`a`", "", "~~1~~ 2", "a \\| b", "`x \\| y`", `[글](${SITE}/x)`, `${SITE}/x`]),
  ];
  const table = () => {
    const width = 1 + Math.floor(next() * 3);
    const row = (make) => `| ${Array.from({ length: width }, make).join(" | ")} |`;
    const rows = times(3, () => row(() => pick(cells)()));
    return [row(words), row(() => pick(["---", ":---", "---:", ":-:"])), ...rows].join("\n");
  };
  const indent = (text, by) => text.replace(/^(?=.)/gm, by);
  const items = (mark, between = "\n") =>
    times(3, (index) => `${mark(index)} ${inline()}`).join(between);
  const blocks = [
    ...[inline, inline, inline, table, table],
    () => `${inline()}${pick(["\n", "  \n", "\\\n"])}${inline()}`,
    () => `${pick(["#", "##", "###"])} ${inline()}`,
    () => `### ${words()} ###`,
    () => items(() => pick(["-", "*"])),
    () => items((index) => `${index + 1}${pick([".", ")"])}`),
    () => items((index) => `${index + 1}.`, "\n\n"),
    () => `- ${inline()}\n  - ${inline()}\n    1. ${inline()}\n- ${inline()}`,
    () => `1. ${inline()}\n   - ${inline()}\n\n   ${inline()}\n2. ${inline()}`,
    () => `1. ${inline()}\n\n${indent(table(), "   ")}\n\n2. ${inline()}`,
    () => `- ${inline()}\n\n${indent(pick(CODE), "  ")}\n- ${inline()}`,
    () => `- [ ] ${inline()}\n- [x] ${inline()}`,
    () => `> ${inline()}\n> ${inline()}`,
    () => `> - ${inline()}\n> - ${inline()}`,
    () => indent(table(), "> "),
    () => pick(["\n---\n", "\n***\n"]),
    () => pick(CODE),
  ];
  return Array.from({ length: count }, (_, index) => {
    const body = times(5, () => pick(blocks)()).reduce(
      (sum, block) => sum + pick(["\n", "\n\n"]) + block,
    );
    const input = body + pick(SOURCES);
    return {
      name: `무작위 ${index + 1}`,
      input: next() < 0.1 ? input.replaceAll("\n", "\r\n") : input,
    };
  });
}
