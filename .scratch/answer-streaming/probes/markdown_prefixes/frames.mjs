// 글을 한 글자씩 늘려 가며 진짜 부품으로 그리고, 다 온 답과 어긋난 순간을 센다. `held.mjs` 가 쓴다. 무엇을 어떻게 세는지는
// `held.mjs` 의 머리 주석에 있다.
import { JSDOM, load } from "./bundle.mjs";

export const kit = await load("held-entry.tsx");

const { window } = new JSDOM("<!doctype html><body></body>");
// 사례 모음의 뼈대 판정이 브라우저의 전역 이름을 쓴다.
globalThis.Element = window.Element;
globalThis.Text = window.Text;
/** 마지막으로 읽은 HTML 이 든 요소. 표지의 판정이 이것을 본다. */
export const holder = window.document.createElement("div");

const BLOCK_NAMES = new Map([
  ...["h2", "h3", "h4", "h5", "h6"].map((tag) => [tag, "제목"]),
  ["ul", "글머리 목록"],
  ["ol", "번호 목록"],
  ["blockquote", "인용"],
  ["th", "표 머리"],
  ["td", "표 칸"],
  ["pre", "코드 블록"],
]);
const SEPARATING = new Set([
  ...BLOCK_NAMES.keys(),
  ...["p", "li", "div", "table", "thead", "tbody", "tr", "hr", "br"],
]);
/** 글이 없어도 화면에 무엇인가 보이거나 자리를 차지하는 블록(글머리 점, 번호, 인용의 세로선, 코드 블록의 칸, 표의 줄). */
const FRAMES = "li, h2, h3, h4, h5, h6, blockquote, pre, tbody tr";
const STYLE_NAMES = new Map([
  ["strong", "굵게"],
  ["em", "기울임"],
  ["del", "취소선"],
  ["sup", "번호"],
  ["a", "링크"],
]);

/** 빈칸을 하나로 접으며 글자를 모은다. */
class Ink {
  text = "";
  gap = false;

  add(char) {
    this.text += this.gap && this.text !== "" ? ` ${char}` : char;
    this.gap = false;
  }
}

/** 그린 HTML 에서 보이는 글, 코드까지 넣은 글, 글자마다의 블록과 꾸밈, 링크의 주소, 빈 블록의 수, 허용 목록을 어긴 것을 읽는다. */
export function see(html) {
  holder.innerHTML = html;
  const shown = new Ink();
  const all = new Ink();
  const seen = { blocks: [], styles: [], links: [] };
  const separate = () => {
    shown.gap = true;
    all.gap = true;
  };
  const walk = (node, block, style, inCode) => {
    for (const child of node.childNodes) {
      if (child.nodeType === window.Node.TEXT_NODE) {
        for (const char of child.data) {
          if (/\s/.test(char)) {
            separate();
            continue;
          }
          all.add(char);
          if (inCode) continue;
          shown.add(char);
          seen.blocks.push(block);
          seen.styles.push(style);
        }
        continue;
      }
      if (child.classList.contains("sr-only")) continue;
      const tag = child.localName;
      const isSources = tag === "div" && child.classList.contains("border-t");
      const name = isSources ? "출처 덩이" : BLOCK_NAMES.get(tag);
      if (tag === "a") seen.links.push(child.getAttribute("href"));
      if (SEPARATING.has(tag)) separate();
      walk(
        child,
        name === undefined ? block : `${block} > ${name}`,
        STYLE_NAMES.has(tag) ? `${style} > ${STYLE_NAMES.get(tag)}` : style,
        inCode || tag === "code",
      );
      if (SEPARATING.has(tag)) separate();
    }
  };
  walk(holder, "", "", false);
  const blank = [...holder.querySelectorAll(FRAMES)].filter(
    (node) => node.textContent.trim() === "",
  );
  return {
    ...seen,
    text: shown.text,
    all: all.text,
    blank: blank.length,
    broken: holder.firstElementChild === null ? [] : kit.violations(holder.firstElementChild),
  };
}

/** 두 순간에 함께 보인 글자 가운데 처음으로 달라진 글자의 앞뒤 이름. 같으면 null 이다. */
function changed(before, after) {
  const say = (path) => (path === "" ? "보통 글" : path.slice(3));
  const shared = Math.min(before.length, after.length);
  for (let index = 0; index < shared; index += 1) {
    if (before[index] !== after[index]) return `${say(before[index])} → ${say(after[index])}`;
  }
  return null;
}

const arrivingText = (options) => (raw) => kit.settled(kit.normalizeLineEnds(raw), options);
/** 재는 갈래. `plain` 은 지금 부품 그대로이고 양성 대조다. */
export const VARIANTS = {
  plain: { keep: kit.normalizeLineEnds, draw: kit.whole },
  held: { keep: arrivingText(), draw: kit.arriving },
  /** 닫는 괄호도 주소의 끝으로 본 판. */
  paren: { keep: arrivingText(), draw: kit.arrivingParen },
};
/** 여는 기호 뒤로 `patience` 자까지만 기다리는 판. */
export const patient = (patience) => ({ keep: arrivingText({ patience }), draw: kit.arriving });

/** 그릴 순간들. 이어진 순간의 묶음이고, `sampled` 인 긴 글만 묶음 넷으로 줄인다. */
function windowsOf(size, sampled) {
  if (!sampled || size <= 200) return [[1, size]];
  const span = 15;
  return [0, 1 / 3, 2 / 3, 1].map((share) => {
    const from = Math.max(1, Math.round((size - span) * share));
    return [from, Math.min(size, from + span)];
  });
}

export const KINDS = {
  signs: "남은 기호",
  signsAll: "남은 기호(코드까지)",
  wrong: "틀린 링크",
  shrunk: "줄어듦",
  reshaped: "모양의 바뀜",
  restyled: "꾸밈의 바뀜",
  blank: "빈 모양",
  broken: "허용 목록을 어김",
};

/** 바로 앞 순간과 견주어 달라진 것. */
export function moved(before, now) {
  return {
    shrunk: now.text.startsWith(before.text)
      ? null
      : `${before.text.slice(-30)} ⇒ ${now.text.slice(-30)}`,
    reshaped: changed(before.blocks, now.blocks),
    restyled: changed(before.styles, now.styles),
  };
}

/** 다 온 답과 견주어 어긋난 것. */
export function strayed(now, final) {
  const wrong = now.links.filter((href) => !final.links.includes(href));
  return {
    signs: final.text.startsWith(now.text) ? null : now.text.slice(-40),
    signsAll: final.all.startsWith(now.all) ? null : now.all.slice(-40),
    wrong: wrong.length === 0 ? null : wrong.join(" "),
    blank: now.blank > final.blank ? now.all.slice(-20) : null,
    broken: now.broken.length === 0 ? null : now.broken.join(", "),
  };
}

/** 글 하나를 한 갈래로 재고, 어긋난 순간의 수와 보기를 낸다. `final` 은 다 온 답을 `see` 로 읽은 것이다. */
export function measure({ input, sampled = false }, final, { keep, draw }) {
  const chars = Array.from(input);
  const counts = Object.fromEntries(Object.keys(KINDS).map((kind) => [kind, 0]));
  const notes = [];
  const hidden = [];
  const note = (length, details) => {
    for (const [kind, detail] of Object.entries(details)) {
      if (detail === null) continue;
      counts[kind] += 1;
      if (counts[kind] <= 3) notes.push({ kind, length, detail });
    }
  };
  let drawn = { kept: null, seen: null };
  let acted = 0;
  let before = null;
  for (const [from, to] of windowsOf(chars.length, sampled)) {
    let raw = chars.slice(0, from - 1).join("");
    before = null;
    for (let length = from; length <= to; length += 1) {
      raw += chars[length - 1];
      const whole = kit.normalizeLineEnds(raw);
      const kept = keep(raw);
      if (kept !== drawn.kept) drawn = { kept, seen: see(draw(kept)) };
      const now = drawn.seen;
      const tail = whole.slice(kept.length);
      hidden.push({ length, size: Array.from(tail).length, tail });
      // 후보가 일한 순간. 끝을 감췄거나, 부품이 링크로 그릴 주소를 글자로 두었다.
      if (tail !== "") acted += 1;
      else if (/https?:|www\./i.test(kept)) {
        if (now.links.length < see(kit.whole(kept)).links.length) acted += 1;
      }
      note(length, strayed(now, final));
      if (before !== null && before !== now) note(length, moved(before, now));
      before = now;
    }
  }
  // 실행이 끝나는 순간. 덜 온 글의 마지막 모습이 다 온 답으로 바뀐다.
  if (before !== null) note(chars.length + 1, moved(before, final));
  return { counts, notes, hidden, acted };
}
