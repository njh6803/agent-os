// 답을 한 글자씩 늘려 가며 위젯의 진짜 부품(`Markdown`)으로 그려, 덜 온 모양이 화면에 그대로 보이는 순간을 센다
// (answer-streaming 설계의 근거).
//
//   pnpm -C web install --frozen-lockfile   (web/node_modules 가 없을 때만)
//   node .scratch/answer-streaming/probes/markdown_prefixes/prefixes.mjs
//
// 저장소의 esbuild 로 `entry.tsx` 를 임시 폴더에 묶고, 앞부분마다 서버 렌더한 뒤 보이는 글에서 기호를 찾는다. 코드 안의
// 글과 화면 낭독기만 읽는 글은 뺀다. 답은 기본 에이전트의 모양(굵은 글씨, 번호, 목록, 표, 끝의 출처)을 모두 넣어 지은
// 것이라, 실제 답에서의 비율은 답의 모양에 따라 다르다. 표지는 다 온 답이 표와 출처 묶음을 모두 그리고 기호를 하나도
// 보이지 않는 것이다. 브라우저의 배치와 움직임은 보지 않는다.
//
// 이어서 주소를 쓰는 방법 다섯마다, 다 온 주소와 다른 주소가 누를 수 있는 링크가 되는 앞부분을 센다. 그 가운데
// 사이트까지 다른 것(`.co.kr` 를 `.co` 까지만 쓴 때처럼)을 따로 센다. 표지는 다 온 글이 바른 사이트로 가는 링크를
// 하나만 그리는 것이다.
import { HOST, LINK, MAIN, WRITTEN } from "./answers.mjs";
import { JSDOM, load } from "./bundle.mjs";

const SIGNS = { 세로줄: "|", 별표: "*", 대괄호: "[" };

const { html } = await load("entry.tsx");

function look(text) {
  const root = new JSDOM(`<body>${html(text)}</body>`).window.document.body.firstElementChild;
  const visible = root.cloneNode(true);
  for (const node of visible.querySelectorAll("code, .sr-only")) node.remove();
  const sources = visible.querySelector("div.border-t") !== null;
  const shown = visible.textContent;
  return {
    table: root.querySelector("table") !== null,
    sources,
    signs: Object.keys(SIGNS).filter((name) => shown.includes(SIGNS[name])),
    plainSources: !sources && shown.includes("출처"),
  };
}

function count(source) {
  const counts = { 세로줄: 0, 별표: 0, 대괄호: 0, "보통 글로 보인 출처": 0, 하나라도: 0 };
  for (let length = 1; length <= source.length; length += 1) {
    const { signs, plainSources } = look(source.slice(0, length));
    for (const name of signs) counts[name] += 1;
    if (plainSources) counts["보통 글로 보인 출처"] += 1;
    if (signs.length > 0 || plainSources) counts["하나라도"] += 1;
  }
  return counts;
}

function addresses(text) {
  const page = new JSDOM(`<body>${html(text)}</body>`).window.document;
  return [...page.querySelectorAll("a[href]")].map((link) => link.getAttribute("href"));
}

function countAddresses(source) {
  const [whole, ...others] = addresses(source);
  const right = whole !== undefined && others.length === 0 && new URL(whole).host === HOST;
  const counts = { "다른 주소": 0, "그 가운데 다른 사이트": 0 };
  for (let length = 1; length < source.length; length += 1) {
    const wrong = addresses(source.slice(0, length)).filter((address) => address !== whole);
    if (wrong.length > 0) counts["다른 주소"] += 1;
    if (wrong.some((address) => new URL(address).host !== HOST)) {
      counts["그 가운데 다른 사이트"] += 1;
    }
  }
  return { right, counts };
}

const done = look(MAIN);
const doneLink = look(LINK);
const measured =
  done.table && done.sources && done.signs.length === 0 && doneLink.signs.length === 0;
for (const [name, source] of [
  ["기본 에이전트 모양의 답", MAIN],
  ["링크가 든 문장", LINK],
]) {
  const counts = count(source);
  const share = ((counts["하나라도"] / source.length) * 100).toFixed(0);
  console.log(
    `${name} ${source.length}자: ${JSON.stringify(counts)}, 덜 온 모양이 보인 앞부분 ${share}%`,
  );
}
let linked = true;
for (const [name, source] of Object.entries(WRITTEN)) {
  const { right, counts } = countAddresses(source);
  linked &&= right;
  console.log(`${name} ${source.length}자: 누를 수 있는 링크의 주소 ${JSON.stringify(counts)}`);
}
console.log(
  measured
    ? "다 온 답은 표와 출처를 그리고 기호를 보이지 않았다"
    : "측정 아님: 다 온 답의 표지가 없다",
);
console.log(
  linked
    ? "다 온 글은 바른 사이트로 가는 링크를 하나씩 그렸다"
    : "측정 아님: 다 온 글의 링크가 다르다",
);
process.exit(measured && linked ? 0 : 1);
