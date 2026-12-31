// 답의 모음마다 앞부분을 한 글자씩 늘려 가며 덜 온 글의 방식(`stage="arriving"`)으로 그려, 기호가 보이는 앞부분(보이는 글이 다 온
// 답의 보이는 글의 앞부분이 아닌 때)과 다 온 답에 없는 주소가 눌리는 앞부분이 하나도 없는지 본다(answer-streaming 명세의
// Testing Decisions 32). 멈춘 답처럼 글의 가운데서 끝난 것도 같은 방식으로 그리므로 이 앞부분들이 그 자리를 모두 지난다. 규칙을
// 잰 것은 `.scratch/answer-streaming/probes/markdown_prefixes/held.mjs` 이고, 여기의 "보이는 글"은 그 프로브가 세는 방식과 같다.
// 코드 안의 글(줄 안 코드와 코드 블록)과 화면 읽기 프로그램만 읽는 글은 빼고, 공백과 블록 사이는 빈칸 하나로 접는다.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LINK, LONG, MAIN, WRITTEN } from "../../markdown/cases/answers";
import { BRACKET_ENDS, DOMAIN_ENDS, MASKED, TILDES } from "../../markdown/cases/as-written";
import { BREAKS } from "../../markdown/cases/breaks";
import { CITE, CITE_EDGES } from "../../markdown/cases/cite";
import { COMBINED } from "../../markdown/cases/combined";
import { DANGER_CASES } from "../../markdown/cases/danger";
import { CJK, INTERPLAY, LITERAL } from "../../markdown/cases/emphasis";
import { LINKS, SHAPE } from "../../markdown/cases/shape";
import { SOURCE_EDGES, SOURCES } from "../../markdown/cases/sources";
import { normalizeLineEnds } from "../../markdown/options";
import { settled } from "../../markdown/settled";
import { Markdown, type MarkdownStage } from "./Markdown";

interface Answer {
  readonly name: string;
  readonly input: string;
}

/**
 * 받아들인 한계(명세의 "덜 온 모양을 감추는 규칙"의 "남은 것"). 쓰는 도중에 기호가 보이는 것이 알려져 있어 뺀다. 여기 없는
 * 글이 어긋나면 새로 생긴 것이다.
 */
const LIMITS = new Set([
  // 주소를 뒤에 적는 링크와 이미지는 정의가 올 때까지 대괄호가 보인다.
  "주소를 뒤에 적은 링크",
  "c25",
  "c26",
  "t03-trailing-link-definition",
  "l15-reference",
  "x41-image-reference",
  // 꺾쇠로 싼 링크 주소 `[글](<주소>)` 는 닫는 괄호가 올 때까지 글자로 보인다.
  "x24-js-whitespace",
  // 역슬래시로 쓴 대괄호를 번호로 그리는 지금 부품의 한계가 쓰는 도중에도 보인다.
  "k7-after-literal-marks",
  "k8-after-cjk-repair",
  // 경로 뒤에 붙은 별표는 주소의 글자와 가를 수 없어 주소에 남는다(ADR 0053 이력 2026-12-31). 그래서 쓰는 동안의 모습이 다 온
  // 답과 잠깐 갈린다. 앞의 것은 굵게로 보이다가 끝나면 별표가 드러나고, 뒤의 것은 별표가 보이다가 끝나면 주소 안의 굵게가 된다.
  "v31-strong",
  "v13-strong-inside",
]);

/** 마지막으로 그린 HTML 을 읽는다. */
function see(markup: string): { readonly text: string; readonly links: readonly string[] } {
  const holder = document.createElement("div");
  holder.innerHTML = markup;
  let text = "";
  let gap = false;
  const walk = (node: Node): void => {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        for (const char of child.textContent ?? "") {
          if (/\s/.test(char)) {
            gap = true;
            continue;
          }
          text += gap && text !== "" ? ` ${char}` : char;
          gap = false;
        }
        continue;
      }
      if (!(child instanceof Element) || child.matches(".sr-only, code")) continue;
      const block =
        child.matches("p, li, div, table, thead, tbody, tr, th, td, pre, hr, br") ||
        child.matches("h2, h3, h4, h5, h6, ul, ol, blockquote");
      gap ||= block;
      walk(child);
      gap ||= block;
    }
  };
  walk(holder);
  const links = [...holder.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? "");
  return { text, links };
}

const draw = (text: string, stage: MarkdownStage) =>
  renderToStaticMarkup(<Markdown text={text} stage={stage} />);

/** 앞부분 가운데 어긋난 것들. 한 글마다 처음 하나만 적는다. */
function strayed(answers: readonly Answer[]): string[] {
  const bad: string[] = [];
  for (const { name, input } of answers) {
    if (LIMITS.has(name)) continue;
    const whole = see(draw(input, "complete"));
    let raw = "";
    // 덜 온 글의 그림은 감춘 뒤의 글로 정해지므로 그것이 앞과 같으면 다시 그리지 않는다. 원문으로 물러선 그림(`<p>`)은 원문으로
    // 정해져 매번 그린다. 모든 앞부분을 그리면 전체 검사와 함께 돌 때 시험 하나가 1분을 넘겼다.
    let drawn: string | null = null;
    for (const char of input) {
      raw += char;
      const kept = settled(normalizeLineEnds(raw));
      if (kept === drawn) continue;
      const markup = draw(raw, "arriving");
      drawn = markup.startsWith("<div") ? kept : null;
      const now = see(markup);
      const wrong = now.links.filter((href) => !whole.links.includes(href));
      if (!whole.text.startsWith(now.text) || wrong.length > 0) {
        bad.push(
          `${name}: ${JSON.stringify(raw.slice(-20))} → ${JSON.stringify(now.text.slice(-30))} ${wrong.join(" ")}`,
        );
        break;
      }
    }
  }
  return bad;
}

const named = (record: Readonly<Record<string, string>>): Answer[] =>
  Object.entries(record).map(([name, input]) => ({ name, input }));
const cases = (list: readonly { readonly id: string; readonly input: string }[]): Answer[] =>
  list.map(({ id, input }) => ({ name: id, input }));

const COLLECTIONS: ReadonlyArray<readonly [string, readonly Answer[]]> = [
  [
    "기본 에이전트 모양의 답과 링크 문장",
    [
      { name: "MAIN", input: MAIN },
      { name: "LINK", input: LINK },
    ],
  ],
  ["주소를 쓰는 방법 다섯", named(WRITTEN)],
  ["실제 답처럼 지은 긴 답", named(LONG)],
  ["한 줄 바꿈", cases(BREAKS)],
  ["문장 끝 번호", cases([...CITE, ...CITE_EDGES])],
  ["출처 덩이", cases([...SOURCES, ...SOURCE_EDGES])],
  ["닫히지 않는 굵게", cases(CJK)],
  ["글자로 두는 기호", cases([...LITERAL, ...INTERPLAY])],
  ["모양과 링크", cases([...SHAPE, ...LINKS])],
  ["합친 것", cases(COMBINED)],
  ["위험한 입력", cases(DANGER_CASES)],
  ["쓴 대로 그리는 것", cases([...TILDES, ...DOMAIN_ENDS, ...BRACKET_ENDS, ...MASKED])],
];

describe("앞부분을 한 글자씩 늘려 가며 그려도 기호가 보이지 않고 다른 주소가 눌리지 않는다", () => {
  // 그리는 일이 많은 시험이라 다른 검사와 함께 도는 커밋의 전체 실행을 견디게 시간 제한을 넉넉히 둔다.
  it.each(COLLECTIONS)(
    "%s",
    (_, answers) => {
      expect(strayed(answers)).toEqual([]);
    },
    180_000,
  );

  it("받아들인 한계로 적은 이름은 모음에 있는 글이다", () => {
    const names = new Set(COLLECTIONS.flatMap(([, answers]) => answers.map(({ name }) => name)));
    expect([...LIMITS].filter((name) => !names.has(name))).toEqual([]);
  });
});
