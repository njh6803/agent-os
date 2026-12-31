// 글을 풀어 보이는 규칙의 후보가 1초쯤에 다 보이는지, 글이 늘 때마다 다시 그리는 데 얼마나 걸리는지 크로미움에서 잰다
// (answer-streaming 명세의 근거).
//
//   pnpm -C web install --frozen-lockfile   (web/node_modules 가 없을 때만)
//   node .scratch/answer-streaming/probes/reveal/reveal.mjs
//
// 저장소의 esbuild 로 `entry.tsx` 를 묶어 빈 페이지에서 연다. 그리는 것은 두 화면이 쓰는 진짜 `Markdown` 부품이다. CSS 는
// 싣지 않아 배치는 브라우저의 기본 모양이다. 컴퓨터의 빠르기는 크로미움의 조절(`Emulation.setCPUThrottlingRate`)로 넷으로
// 나눈 것도 함께 잰다. 느린 전화기를 어림한 것이고 진짜 전화기로 잰 것이 아니다.
//
// 1. 그리는 시간. 지나간 답 다섯(하나에 2,000자)이 있는 대화에서 쓰고 있는 답을 한 글자씩 늘려 가며 스무 번 그린다.
//    지나간 답을 매번 다시 그리는 지금의 방식과, 글이 바뀔 때만 다시 그리는 방식을 견준다.
// 2. 풀어 보이기. 규칙은 "밀린 글을 0.25초에 따라잡는 빠르기와 초당 80자 가운데 빠른 쪽"이고, 한 번 그린 뒤 다음 그리기까지
//    50밀리초를 쉰다. 글이 한꺼번에 온 것(52자에서 4,000자까지), 설계 때 잰 새 Claude 모델의 긴 답(처음 871자가 한꺼번에,
//    나머지 812자가 6.65초에 걸쳐), 느린 로컬 모델(초당 20자)을 흉내 낸다.
//
// 표지는 회차마다 다르다. 그리는 시간은 스무 번을 모두 쟀는지, 풀어 보이기는 끝에 보인 글자 수가 온 글자 수와 같은지다.
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(HERE, "../../../../web");
const STORE = join(WEB, "node_modules/.pnpm");
const RULE = { catchUp: 0.25, least: 80, rest: 50 };
const TIMES = 20;

const need = createRequire(join(WEB, "packages/ui/package.json"));
const { chromium } = need("@playwright/test");

function installed(name) {
  const folder = readdirSync(STORE).find((entry) => entry.startsWith(`${name}@`));
  if (folder === undefined) throw new Error(`${name} 이 web/node_modules 에 없다`);
  return createRequire(join(STORE, folder, "node_modules", name, "package.json"))(name);
}

async function bundled() {
  const out = mkdtempSync(join(tmpdir(), "reveal-"));
  try {
    const built = await installed("esbuild").build({
      entryPoints: [join(HERE, "entry.tsx")],
      bundle: true,
      write: false,
      platform: "browser",
      format: "iife",
      jsx: "automatic",
      nodePaths: [
        join(WEB, "packages/ui/node_modules"),
        join(WEB, "packages/widget-ui/node_modules"),
      ],
      define: { "process.env.NODE_ENV": '"production"' },
      logLevel: "error",
    });
    return built.outputFiles[0].text;
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

const rounds = [];
function round(label, measured, values) {
  rounds.push({ label, measured });
  console.log(JSON.stringify({ case: label, measured, ...values }));
}

const at = (sorted, share) =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
const tenth = (value) => Math.round(value * 10) / 10;

async function drawing(page, slow) {
  for (const kept of [false, true]) {
    for (const length of [500, 2000, 4000]) {
      const shape = { past: 5, pastLength: 2000, kept };
      const took = await page.evaluate(
        ([shape, length, times]) => window.probe.drawing(shape, length, times),
        [shape, length, TIMES],
      );
      const sorted = took.toSorted((a, b) => a - b);
      round(
        `그리기 ${slow}분의 1 · ${kept ? "지나간 답은 그대로" : "모두 다시"} · ${length}자`,
        took.length === TIMES,
        {
          median: tenth(at(sorted, 0.5)),
          slowest: tenth(sorted.at(-1)),
        },
      );
    }
  }
}

const burst = (size) => [[0, size]];
const steady = (size, chars, seconds) =>
  Array.from({ length: Math.round(chars / size) }, (_, turn) => [
    Math.round(((turn + 1) * seconds * 1000 * size) / chars),
    size,
  ]);
const ARRIVALS = {
  "한꺼번에 52자": burst(52),
  "한꺼번에 300자": burst(300),
  "한꺼번에 490자": burst(490),
  "한꺼번에 911자": burst(911),
  "한꺼번에 2000자": burst(2000),
  "한꺼번에 4000자": burst(4000),
  "새 모델의 긴 답": [...burst(871), ...steady(8, 812, 6.65)],
  "느린 로컬 모델": steady(2, 80, 4),
};

async function revealing(page, slow) {
  const shape = { past: 5, pastLength: 2000, kept: true };
  for (const [label, arrivals] of Object.entries(ARRIVALS)) {
    const total = arrivals.reduce((sum, [, size]) => sum + size, 0);
    const seen = await page.evaluate(
      ([shape, arrivals, rule]) => window.probe.revealing(shape, arrivals, rule),
      [shape, arrivals, RULE],
    );
    round(`풀기 ${slow}분의 1 · ${label}`, seen.shown === total, {
      seconds_after_last: Math.round(seen.tail) / 1000,
      first_ms: Math.round(seen.first),
      draws: seen.draws,
      longest_stall_ms: Math.round(seen.stall),
      behind: Math.round(seen.behind),
    });
  }
}

const script = await bundled();
const browser = await chromium.launch();
try {
  for (const slow of [1, 4]) {
    const page = await browser.newPage({
      viewport: { width: 400, height: 700 },
    });
    await page.setContent("<!doctype html><html lang='ko'><body></body></html>");
    await page.addScriptTag({ content: script });
    const session = await page.context().newCDPSession(page);
    await session.send("Emulation.setCPUThrottlingRate", { rate: slow });
    await drawing(page, slow);
    await revealing(page, slow);
    await page.close();
  }
} finally {
  await browser.close();
}
const missed = rounds.filter((one) => !one.measured);
console.log(`측정 ${rounds.length - missed.length}회차, 측정 아님 ${missed.length}회차`);
for (const one of missed) console.log(`측정 아님 ${one.label}`);
process.exitCode = missed.length === 0 && rounds.length > 0 ? 0 : 1;
