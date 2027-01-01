// 덜 온 끝부분을 감추는 후보(`settled.ts`, `trailing-address.ts`)를 진짜 부품에 끼우고, 글을 한 글자씩 늘려 가며 그려
// 화면이 다 온 답과 어긋나는 순간을 센다(answer-streaming 명세의 "덜 온 모양을 감추는 규칙"의 근거).
//
//   pnpm -C web install --frozen-lockfile   (web/node_modules 가 없을 때만)
//   node .scratch/answer-streaming/probes/markdown_prefixes/held.mjs
//   node .scratch/answer-streaming/probes/markdown_prefixes/held.mjs --random 500 --seed 7   (무작위 글만 더 많이)
//   node .scratch/answer-streaming/probes/markdown_prefixes/held.mjs --show "주문 문의"      (그 글의 순간을 차례로 찍는다)
//
// 글마다 앞의 1자, 2자, … 전체를 그리고 끝으로 다 온 답을 그린다(글자는 코드 포인트로 센다). 순간은 그 하나하나다. "없이"는
// 지금 부품에 앞부분을 그대로 주고, "후보"는 `settled` 를 지난 앞부분을 "아직 덜 온 글" 모드로 그린다. "없이"가 양성 대조다.
//
// 세는 것
// - 남은 기호. 보이는 글이 다 온 답의 보이는 글의 앞부분이 아닌 순간. 코드 안의 글과 화면 낭독기만 읽는 글은 빼고, 공백과
//   줄바꿈과 블록 사이는 빈칸 하나로 접으며 끝의 빈칸은 뗀다. 코드 안의 글까지 넣고 본 수를 "코드까지"에 따로 적는다.
// - 틀린 링크. 다 온 답에 없는 주소로 가는 누를 수 있는 링크가 있는 순간.
// - 줄어듦. 바로 앞 순간의 보이는 글이 지금 보이는 글의 앞부분이 아닌 순간(짧아졌거나 바뀌었다).
// - 모양의 바뀜. 이미 보인 글자의 블록이 달라진 순간. 글자마다 자기를 감싼 블록(제목, 목록과 그 겹, 인용, 표의 머리와 칸,
//   출처 덩이, 코드 블록)을 적어 두고, 이어진 두 순간에 함께 보인 글자끼리 맞댄다. 목록 항목 안의 문단은 세지 않는다(항목
//   사이에 빈 줄이 오면 생기는데 이 부품에서는 모양이 같다). 줄 안의 꾸밈(굵게, 링크, 번호)이 달라진 순간은 "꾸밈의 바뀜"에
//   따로 센다. 다 온 주소가 글자에서 링크가 되는 것이 여기에 든다.
// - 빈 모양. 글이 없는 목록 항목, 제목, 인용, 코드 블록, 표의 줄이 다 온 답보다 많이 그려진 순간.
// - 감춘 길이. 순간마다 원문에서 잘라 낸 글자 수.
//
// 표지. 다 온 답이 기대한 모양이어야 그 글을 측정으로 센다. 사례 모음은 단위 시험의 기대(뼈대, 규칙)와 같은지, 지은 글은 든
// 요소가 다 그려졌는지 본다. "없이"가 어긋난 글에서는 후보가 실제로 무엇인가 감추거나 링크를 벗겼어야 한다. 멈춘 답은 다 온
// 글처럼 그렸을 때 어긋나는 자리가 있어야 하고, 닫는 괄호와 상한은 견주는 갈래가 실제로 갈려야 하고, 고친 결함 넷은 다 온
// 답에서 다시 나오지 않아야 하고, 시간은 길이에 비례해야 한다. 표지가 없는 회차는 측정 아님으로 세고 하나라도 있으면 1로 끝난다. 모두 측정이어도 후보의 틀린 링크가 0이 아니거나 `LIMITS` 에 없는 글이 어긋나면 2로 끝난다.
//
// 서버 렌더한 HTML 을 jsdom 으로 읽는다. 브라우저의 배치와 움직임, 화면이 글을 풀어 보이는 빠르기는 보지 않는다. 스트레스 입력은
// 길어서 이어진 순간의 묶음 넷(하나에 15자쯤)만 그린다.
import { EDGES, HOST, LINK, LONG, MAIN, WRITTEN } from "./answers.mjs";
import { holder, kit, KINDS, measure, moved, patient, see, strayed, VARIANTS } from "./frames.mjs";
import { randomAnswers } from "./random.mjs";
import { timing } from "./timing.mjs";

// ---- 받아들일 한계 ----

/** 후보로도 어긋나는 글과 그 까닭. 여기 없는 글이 어긋나면 새로 생긴 것이라 2로 끝난다. */
const LIMITS = [
  [
    "정의가 뒤에 오는 참조 링크",
    ["주소를 뒤에 적은 링크", "c25", "c26", "t03-trailing-link-definition", "l15-reference"],
  ],
  ["정의가 뒤에 오는 참조 이미지", ["x41-image-reference"]],
  [
    "가운데에 온 출처",
    ["s08-paragraph-after-list", "s09-in-the-middle", "m16-text-after-sources", "가운데에 온 출처"],
  ],
  [
    "문단 바로 아랫줄의 `---`(밑줄 친 제목)",
    ["g29-setext", "h02-setext", "x06-plain-frontmatter-like", "빈 줄 없이 그은 가로줄"],
  ],
  ["세로줄로 시작하지 않는 표", ["세로줄로 시작하지 않는 표"]],
  ["꺾쇠로 싼 링크 주소 `[글](<주소>)`", ["x24-js-whitespace"]],
  ["역슬래시로 쓴 대괄호(지금 부품의 한계)", ["k7-after-literal-marks", "k8-after-cjk-repair"]],
  ["10겹 넘는 목록(원문으로 물러서는 가드)", ["nested-list-200"]],
];
const reasonOf = (name) => LIMITS.find(([, names]) => names.includes(name))?.[0];

// ---- 글 ----

const entries = (record) => Object.entries(record).map(([name, input]) => ({ name, input }));
const shaped = (cases) =>
  cases.map(({ id, input, want, pinned }) => ({
    name: id,
    input,
    check: () => (kit.skeletonOf(holder) === (want ?? pinned) ? [] : ["단위 시험의 뼈대와 다르다"]),
  }));
const needs = (wanted) =>
  Object.entries(wanted)
    .map(([selector, number]) => [selector, number, holder.querySelectorAll(selector).length])
    .filter(([, number, drawn]) => drawn !== number)
    .map(([selector, number, drawn]) => `${selector} ${number}개를 기대했는데 ${drawn}개다`);
/** 다 온 긴 답에 기호가 글자로 남지 않았는가. */
const noSigns = (final) => (/\*\*|~~|\||\[\d/.test(final.text) ? ["기호가 글자로 남았다"] : []);
const oneLink = ({ links }) =>
  links.length === 1 && new URL(links[0]).host === HOST
    ? []
    : ["바른 사이트로 가는 링크 하나가 아니다"];
const danger = ({ id, input, must, shown }) => ({
  name: id,
  input,
  check: () => {
    const result = kit.analyze(holder.firstElementChild);
    const raw = shown === undefined || result.text.includes(shown);
    return [...(must?.(result) ?? []), ...(raw ? [] : ["원시 HTML 이 글자로 보이지 않았다"])];
  },
});

const LONG_NEEDS = [
  { table: 1, "div.border-t": 1, strong: 10, code: 1, li: 6 },
  { pre: 2, "div.border-t": 1, "ol ul": 1, blockquote: 1 },
  { "div.border-t": 1, ol: 2 },
  { table: 1, del: 1, a: 3, em: 1, ul: 1 },
  { h2: 1, h3: 2, h4: 1, blockquote: 1, hr: 1, "div.border-t": 1, em: 2 },
  { pre: 2, table: 1, a: 1 },
];
const DESIGNED = "설계의 답과 링크 문장";
const ADDRESSES = "주소를 쓰는 방법 다섯";
const ANSWERS = "실제 답처럼 지은 긴 답";
const CORNERS = "일부러 지은 모서리";
const STRESS = "스트레스 입력(표본)";
const RANDOM = "무작위로 이어 붙인 글";
const GROUPS = [
  {
    title: DESIGNED,
    items: [
      {
        name: "기본 에이전트 모양의 답",
        input: MAIN,
        check: (final) => [...needs({ table: 1, "div.border-t": 1 }), ...noSigns(final)],
      },
      { name: "링크가 든 문장", input: LINK, check: () => needs({ a: 1 }) },
    ],
  },
  { title: ADDRESSES, items: entries(WRITTEN).map((item) => ({ ...item, check: oneLink })) },
  {
    title: ANSWERS,
    items: entries(LONG).map((item, index) => ({
      ...item,
      check: (final) => [...needs(LONG_NEEDS[index]), ...noSigns(final)],
    })),
  },
  { title: "사례: 한 줄 바꿈", items: shaped(kit.BREAKS) },
  { title: "사례: 문장 끝 번호", items: shaped([...kit.CITE, ...kit.CITE_EDGES]) },
  { title: "사례: 출처 덩이", items: shaped([...kit.SOURCES, ...kit.SOURCE_EDGES]) },
  { title: "사례: 닫히지 않는 굵게", items: shaped(kit.CJK) },
  { title: "사례: 글자로 두는 기호", items: shaped([...kit.LITERAL, ...kit.INTERPLAY]) },
  {
    title: "사례: 모양과 링크",
    items: [
      ...shaped([...kit.SHAPE, ...kit.LINKS]),
      { name: "ALIGNED_TABLE", input: kit.ALIGNED_TABLE, check: () => needs({ table: 1 }) },
    ],
  },
  { title: "사례: 합친 것", items: shaped(kit.COMBINED) },
  { title: "사례: 위험한 입력", items: kit.DANGER_CASES.map(danger) },
  { title: CORNERS, items: entries(EDGES) },
  {
    title: STRESS,
    items: Object.entries(kit.STRESS_INPUTS).map(([name, make]) => ({
      name,
      input: make(),
      sampled: true,
    })),
  },
  { title: RANDOM, items: randomAnswers(40, 1) },
];

// ---- 인자 ----

const option = (name) => {
  const at = process.argv.indexOf(name);
  return at === -1 ? undefined : (process.argv[at + 1] ?? "");
};
const shownName = option("--show");
if (shownName !== undefined) {
  show(shownName);
  process.exit(0);
}
const randomCount = option("--random");
if (randomCount !== undefined) {
  if (!(Number.isInteger(Number(randomCount)) && Number(randomCount) > 0)) {
    console.error(`--random 은 양의 정수다: ${JSON.stringify(randomCount)}`);
    process.exit(1);
  }
  const items = randomAnswers(Number(randomCount), Number(option("--seed") ?? 1));
  GROUPS.splice(0, GROUPS.length, { title: RANDOM, items });
}

/** 이름에 `part` 가 든 글을 한 글자씩 늘리며 화면이 달라진 순간만 찍는다. */
function show(part) {
  const items = GROUPS.flatMap((group) => group.items).filter(({ name }) => name.includes(part));
  for (const { name, input } of items) {
    console.log(`===== ${name}`);
    const chars = Array.from(input);
    let previous = "";
    chars.forEach((_, index) => {
      const raw = chars.slice(0, index + 1).join("");
      const seen = see(VARIANTS.held.draw(VARIANTS.held.keep(raw)));
      const block = seen.blocks.at(-1)?.slice(3) || "보통 글";
      const line = `${JSON.stringify(seen.all.slice(-60))}, 링크 ${seen.links.length}, ${block}`;
      if (line !== previous)
        console.log(String(index + 1).padStart(5), JSON.stringify(raw.slice(-14)), "→", line);
      previous = line;
    });
    console.log("다 온 답", JSON.stringify(see(kit.whole(input)).all.slice(-60)));
  }
}

// ---- 한 글자씩 ----

const startedAt = performance.now();
const unmeasured = [];
let rounds = 0;
/** 회차 하나를 센다. `problems` 가 있으면 측정 아님이다. */
function round(name, problems) {
  rounds += 1;
  if (problems.length > 0) unmeasured.push(`${name}: ${problems.join(", ")}`);
}

const everyRow = GROUPS.flatMap(({ title, items }) =>
  items.map((item) => {
    const final = see(kit.whole(item.input));
    const problems = item.check?.(final) ?? [];
    if (item.input.trim() !== "" && kit.whole(item.input) === kit.whole(""))
      problems.push("다 온 답이 비었다");
    const plain = measure(item, final, VARIANTS.plain);
    const held = measure(item, final, VARIANTS.held);
    const { signs, wrong, shrunk, reshaped } = plain.counts;
    if (signs + wrong + shrunk + reshaped > 0 && held.acted === 0)
      problems.push("후보가 아무것도 감추거나 벗기지 않았다");
    round(item.name, problems);
    return { title, item, final, plain, held, measured: problems.length === 0 };
  }),
);
// 수는 측정인 회차만으로 낸다. 측정이 아닌 글은 끝에 이름과 까닭을 찍는다.
const rows = everyRow.filter(({ measured }) => measured);

const total = (list, variant, kind) =>
  list.reduce((sum, row) => sum + row[variant].counts[kind], 0);
const quantile = (sorted, share) =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0;
const COLUMNS = ["signs", "signsAll", "wrong", "shrunk", "reshaped", "restyled", "blank"];
function printRow(title, list) {
  const pairs = COLUMNS.map(
    (kind) => `${total(list, "plain", kind)} → ${total(list, "held", kind)}`,
  );
  const sizes = list.flatMap(({ held }) => held.hidden.map(({ size }) => size));
  sizes.sort((a, b) => a - b);
  const spread = `${quantile(sizes, 0.5)} / ${quantile(sizes, 0.95)} / ${sizes.at(-1) ?? 0}`;
  console.log(`| ${title} | ${list.length} | ${sizes.length} | ${pairs.join(" | ")} | ${spread} |`);
}
console.log("수는 `없이 → 후보` 다.\n");
console.log(
  `| 글 | 글 수 | 순간 | ${COLUMNS.map((kind) => KINDS[kind]).join(" | ")} | 감춘 길이(가운데/95%/최대) |`,
);
console.log(`|---|${"---|".repeat(COLUMNS.length + 3)}`);
for (const { title } of GROUPS)
  printRow(
    title,
    rows.filter((row) => row.title === title),
  );
printRow("모두", rows);

console.log("\n## 후보로도 어긋난 글");
const counted = Object.keys(KINDS).filter((kind) => kind !== "restyled");
const strayedRows = rows.filter(({ held }) => counted.some((kind) => held.counts[kind] > 0));
const unknown = strayedRows.filter(({ item }) => reasonOf(item.name) === undefined);
const reasons = [...LIMITS, ["까닭을 적지 않았다", unknown.map(({ item }) => item.name)]];
for (const [reason, names] of reasons) {
  const list = strayedRows.filter(({ item }) => names.includes(item.name));
  if (list.length === 0) continue;
  const counts = counted
    .map((kind) => [KINDS[kind], total(list, "held", kind)])
    .filter(([, count]) => count > 0)
    .map(([label, count]) => `${label} ${count}`);
  console.log(`- ${reason}: 글 ${list.length}편, ${counts.join(", ")}`);
  for (const { item, held } of list) {
    const note = held.notes.find(({ kind }) => kind !== "restyled");
    console.log(`    ${item.name} @${note.length} ${KINDS[note.kind]}: ${note.detail}`);
  }
}
if (strayedRows.length === 0) console.log("- 없다");

/** 이어서 감춘 자리 하나를 감춘 첫 글자로 가른다. */
function kindOfHold(tail) {
  if (/^\s*(?:`{3}|~{3})/.test(tail)) return "코드 블록의 여는 줄이나 닫는 줄";
  if (/^\s*\|/.test(tail)) return "표의 머리와 구분 줄";
  if (/^(?:#+ )?\*{0,2}출/.test(tail)) return "출처 표지";
  if (/^\*\*/.test(tail)) return "굵게";
  if (/^\*\S/.test(tail)) return "기울임";
  if (/^~/.test(tail)) return "취소선";
  if (/^`/.test(tail)) return "줄 안 코드";
  if (/^!?\[[^\]]*\]\(/.test(tail)) return "링크";
  if (/^!?\[/.test(tail)) return "대괄호(번호 등)";
  if (/^</.test(tail)) return "꺾쇠";
  return "줄 머리의 표시와 맨 끝의 기호";
}
console.log("\n## 긴 답에서 무엇을 얼마나 기다렸나(이어서 감춘 자리마다 가장 길었던 글자 수)");
const holds = new Map();
for (const { item, held } of rows.filter((row) => [DESIGNED, ANSWERS].includes(row.title))) {
  for (const { length, size, tail } of held.hidden) {
    if (size === 0) continue;
    const key = `${item.name}@${length - size}`;
    if (size > (holds.get(key)?.length ?? 0)) holds.set(key, Array.from(tail));
  }
}
const byKind = Map.groupBy(holds.values(), (tail) => kindOfHold(tail.join("")));
for (const [kind, tails] of byKind) {
  const sizes = tails.map((tail) => tail.length).sort((a, b) => a - b);
  console.log(
    `- ${kind}: ${sizes.length}곳, 가운데 ${quantile(sizes, 0.5)}자, 최대 ${sizes.at(-1)}자`,
  );
}

console.log("\n## 가장 길게 감춘 자리");
for (const { title } of GROUPS) {
  const hidden = rows
    .filter((row) => row.title === title)
    .flatMap(({ item, held }) => held.hidden.map((entry) => ({ ...entry, name: item.name })));
  const top = hidden.reduce((best, entry) => (entry.size > best.size ? entry : best), { size: 0 });
  const tail = JSON.stringify((top.tail ?? "").slice(0, 60));
  if (top.size > 0) console.log(`- ${title}: ${top.size}자, ${top.name} @${top.length} ${tail}`);
}

// ---- 멈춘 답 ----

function randomPositions(list, each) {
  let state = 20261231;
  const next = () => (state = (Math.imul(state, 48271) >>> 0) % 2147483647) / 2147483647;
  return list.flatMap((row) => {
    const size = Array.from(row.item.input).length;
    const pick = () => ({ row, length: 1 + Math.floor(next() * size) });
    return size === 0 ? [] : Array.from({ length: each }, pick);
  });
}

/**
 * 멈춘 글은 온 그대로 답으로 기록되고, 화면은 그 글을 덜 온 글과 같은 길로 그린다. 멈춘 순간의 화면(쓰던 글의 마지막 모습)과
 * 멈춘 답을 견주고, 멈춘 답을 다 온 글처럼 그렸을 때와도 견준다.
 */
function stopped() {
  const known = ({ title, item }) => title !== STRESS && reasonOf(item.name) === undefined;
  const positions = randomPositions(rows.filter(known), 6);
  console.log(`\n## 멈춘 답(한계의 글을 뺀 글마다 자리 여섯, 모두 ${positions.length}곳)`);
  const kinds = ["signs", "wrong", "shrunk", "reshaped", "blank", "broken"];
  const found = {};
  for (const [name, variant] of [
    ["다 온 글처럼 그리면", VARIANTS.plain],
    ["후보로 그리면", VARIANTS.held],
  ]) {
    const counts = Object.fromEntries(kinds.map((kind) => [kind, 0]));
    for (const { row, length } of positions) {
      const raw = Array.from(row.item.input).slice(0, length).join("");
      const writing = see(VARIANTS.held.draw(VARIANTS.held.keep(raw)));
      const stop = see(variant.draw(variant.keep(raw)));
      const bad = { ...strayed(stop, row.final), ...moved(writing, stop) };
      for (const kind of kinds) if (bad[kind] !== null) counts[kind] += 1;
    }
    console.log(`- ${name}: ${kinds.map((kind) => `${KINDS[kind]} ${counts[kind]}`).join(", ")}`);
    found[name] = counts;
  }
  const { signs, wrong } = found["다 온 글처럼 그리면"];
  round("멈춘 답", signs > 0 && wrong > 0 ? [] : ["다 온 글처럼 그려도 어긋난 자리가 없다"]);
}

// ---- 갈래 견주기 ----

const rowsOf = (...titles) => rows.filter(({ title }) => titles.includes(title));
const again = (list, variant) =>
  list.map(({ item, final }) => ({ item, held: measure(item, final, variant) }));

/** 한 글자씩 늘리는 동안 누를 수 있던 주소가 도로 글자가 된 순간. */
function lostLinks({ input }, variant) {
  const lost = [];
  let raw = "";
  let before = 0;
  for (const char of input) {
    raw += char;
    const count = see(variant.draw(variant.keep(raw))).links.length;
    if (count < before) lost.push(raw.slice(-30));
    before = count;
  }
  return lost;
}

/**
 * 닫는 괄호를 주소의 끝으로 볼지. ADR 0075 는 공백, 줄바꿈, 닫는 괄호를 끝으로 적었다. answer-markdown 05 가 부품을 고쳐 짝이
 * 맞지 않는 닫는 괄호에서 주소가 끝나므로 다른 주소가 눌리지는 않는다. 남는 차이는 `)` 에서 누를 수 있게 된 주소가 바로 뒤에
 * 글자가 오면 도로 글자가 되는 것이다. 긴 입력의 표본은 뺀다.
 */
function compareEnds() {
  const chosen = rowsOf(ADDRESSES, ANSWERS, CORNERS);
  const paren = again(chosen, VARIANTS.paren);
  console.log("\n## 닫는 괄호를 주소의 끝으로 볼지(주소가 든 세 묶음)");
  const [kept, ended] = [
    ["공백과 줄바꿈만 끝이다(후보)", chosen, VARIANTS.held],
    ["닫는 괄호도 끝이다(ADR 0075 의 글자)", paren, VARIANTS.paren],
  ].map(([label, list, variant]) => {
    const lost = list.flatMap(({ item }) =>
      lostLinks(item, variant).map((tail) => `${item.name} ${JSON.stringify(tail)}`),
    );
    console.log(
      `- ${label}: 틀린 링크 ${total(list, "held", "wrong")}, 누를 수 있던 주소가 도로 글자가 된 순간 ${lost.length}`,
    );
    for (const entry of lost.slice(0, 3)) console.log(`    ${entry}`);
    return lost.length;
  });
  round("닫는 괄호 갈래", ended > kept ? [] : ["두 갈래가 갈리는 글이 없다"]);
}

/** 짝을 기다리는 길이에 상한을 둘지. 짝이 끝내 오지 않는 글에서 화면이 얼마나 오래 멈추는지와 맞바꾸는 값이다. */
function comparePatience() {
  const good = rowsOf(DESIGNED, ADDRESSES, ANSWERS);
  const lost = rowsOf(CORNERS).filter(({ item }) => /닫지 않은|가린 이름/.test(item.name));
  console.log("\n## 짝을 기다리는 길이에 상한을 둘지");
  console.log(
    `| 상한 | 짝이 오는 글 ${good.length}편의 남은 기호 | 줄어듦 | 틀린 링크 | ${lost.map(({ item }) => `${item.name}: 가장 길게 감춘 길이`).join(" | ")} |`,
  );
  console.log(`|---|${"---|".repeat(lost.length + 3)}`);
  const found = new Map();
  for (const limit of [Infinity, 200, 100, 60, 40, 20]) {
    const variant = limit === Infinity ? VARIANTS.held : patient(limit);
    const kept = again(good, variant);
    const longest = again(lost, variant).map(({ held }) =>
      Math.max(...held.hidden.map(({ size }) => size)),
    );
    const cells = ["signs", "shrunk", "wrong"].map((kind) => total(kept, "held", kind));
    const name = limit === Infinity ? "없다(후보)" : `${limit}자`;
    console.log(`| ${name} | ${[...cells, ...longest].join(" | ")} |`);
    found.set(limit, { signs: cells[0], longest: Math.max(...longest) });
  }
  // 상한이 실제로 걸렸고(닫지 않은 글을 상한까지만 감췄다), 너무 짧은 상한에서는 기호가 드러나야 두 갈래가 갈린 것이다.
  const free = found.get(Infinity);
  const bites = [60, 40, 20].every((limit) => found.get(limit).longest <= limit);
  const hurts = found.get(20).signs > free.signs;
  round("상한 갈래", bites && hurts && free.longest > 60 ? [] : ["상한이 걸리는 글이 없다"]);
}

/**
 * 후보와 상관없이 부품이 다 온 답에서 잘못 그리던 것 넷. 재다가 드러났고 answer-markdown 05 가 고쳤다. 고친 모습이 표지라,
 * 다시 잘못 그리면 측정 아님이 된다.
 */
function fixedFaults() {
  console.log("\n## answer-markdown 05 가 고친 결함이 다 온 답에서 다시 나오지 않는지");
  const written = `https://${HOST}`;
  for (const [name, right] of [
    ["주소에 붙은 조사", `${written}/`],
    ["괄호로 싼 주소 뒤의 조사", `${written}/refund`],
  ]) {
    const { links } = see(kit.whole(EDGES[name]));
    console.log(`- ${name}: ${JSON.stringify(EDGES[name])} 의 링크가 ${links.join(" ")} 로 간다`);
    round(
      `고친 결함: ${name}`,
      links.length === 1 && links[0] === right ? [] : ["바른 주소로 가는 링크 하나가 아니다"],
    );
  }
  for (const [name, text, tag, what] of [
    ["한 문단의 물결표 둘", EDGES["한 문단의 물결표 둘"], "del", "취소선"],
    ["한 문단의 가린 이름 둘", "홍*동 고객님과 김*수 고객님의 주문입니다.", "em", "기울임"],
  ]) {
    see(kit.whole(text));
    const marked = [...holder.querySelectorAll(tag)].map((node) => node.textContent);
    console.log(`- ${name}: ${JSON.stringify(text)} 에서 ${what} ${marked.length}곳`);
    round(`고친 결함: ${name}`, marked.length === 0 ? [] : [`${what}이 생겼다`]);
  }
}

/** PR #874 의 리뷰가 짚은 모서리. 글 모음의 수를 바꾸지 않게 따로 센다. */
function reviewedCorners() {
  console.log("\n## 리뷰가 짚은 모서리");
  const fenced = ["```\n> ```\n**x", "```\n    ```\n**x"];
  const cut = fenced.filter((input) => VARIANTS.held.keep(input) !== input);
  console.log(`- 코드 블록 안의 \`>\`와 4칸 들여쓴 울타리: 잘린 글 ${cut.length}`);
  round("모서리: 코드 블록 안의 울타리", cut.length === 0 ? [] : ["코드 블록을 닫힌 것으로 읽었다"]);
  const written = `https&#58;//${HOST.slice(0, -3)}`;
  const whole = see(kit.whole(written)).links.length;
  const held = see(VARIANTS.held.draw(VARIANTS.held.keep(written))).links.length;
  console.log(`- 문자 참조가 든 덜 온 주소 ${JSON.stringify(written)}: 링크 ${whole} → ${held}`);
  round("모서리: 문자 참조가 든 주소", whole === 1 && held === 0 ? [] : ["링크가 남았거나 없었다"]);
}

if (randomCount === undefined) {
  reviewedCorners();
  stopped();
  compareEnds();
  comparePatience();
  fixedFaults();
  round("시간", timing());
}

const seconds = ((performance.now() - startedAt) / 1000).toFixed(0);
console.log(
  `\n측정 ${rounds - unmeasured.length}, 측정 아님 ${unmeasured.length}, 걸린 시간 ${seconds}초`,
);
for (const problem of unmeasured) console.log(`- 측정 아님: ${problem}`);
const broken = total(rows, "held", "wrong") > 0 || unknown.length > 0;
process.exit(unmeasured.length > 0 ? 1 : broken ? 2 : 0);
