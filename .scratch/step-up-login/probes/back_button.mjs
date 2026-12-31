// step-up-login 프로브: 뒤로 가기로 되살아난 페이지가 화면의 값은 옛것 그대로인데 저장소의 값은 새것인지.
//
// 위젯은 대화를 화면(메모리)과 sessionStorage 에 함께 둔다. 같은 탭의 다음 페이지가 걸린 질문을 다시 보내 저장소를 바꾼 뒤
// 뒤로 가기를 누르면, 브라우저가 앞의 페이지를 통째로 보관해 두었다가 되살릴 수 있다. 그 페이지의 위젯이 화면의 값만 믿으면
// 같은 질문을 한 번 더 보낸다. 그래서 위젯은 보내기 전에 저장소를 한 번 더 읽는다. 그 까닭이 맞는지를 본다.
// 제품 코드는 쓰지 않는다. 페이지 둘을 node:http 로 흉내 낸다(127.0.0.1, 네트워크를 타지 않는다).
//   /a  떴을 때 저장소에 값이 없으면 "waiting" 을 쓰고 화면의 값(window.mem)으로 든다. 있으면 그 값을 든다
//   /b  저장소의 값을 "resent" 로 바꾼다. 다음 페이지의 위젯이 질문을 다시 보낸 것에 해당한다
//
// 재는 칸: 페이지를 보관하는 기능이 켜짐과 꺼짐. 칸마다 세 번씩 돈다. Playwright 는 이 기능을 끄고 띄우므로, 켠 칸은 그 인자
// (--disable-back-forward-cache)를 뺀다. 브라우저는 Playwright 가 내려받은 전체 Chromium 하나다(channel "chromium"). 기본값인
// headless shell 은 첫 판에서 세 회차 모두 켠 칸의 표지(persisted 참)가 나지 않아 뺐다.
//
// 표지. 하나라도 없으면 그 회차는 측정이 아니라고 세고 종료 코드가 1 이다.
//   - 돌아온 주소가 /a 다
//   - /b 가 저장소를 바꾼 것을 /b 에서 읽어 확인했다
//   - 켠 칸은 돌아온 페이지의 pageshow 가 persisted 참이다(보관한 페이지가 되살아났다). 끈 칸은 거짓이다(새로 떴다. 대조)
// 결과: 켠 칸은 화면의 값이 "waiting" 이고 저장소의 값이 "resent" 다. 끈 칸은 둘 다 "resent" 다. 다르면 종료 코드가 1 이다.
//
// 돌리기(저장소 루트에서): node .scratch/step-up-login/probes/back_button.mjs

import http from "node:http";
import { createRequire } from "node:module";

const load = createRequire(new URL("../../../web/apps/widget/package.json", import.meta.url));
const { chromium } = load("@playwright/test");

const REPEAT = 3;
const page = (script) => `<!doctype html><meta charset="utf-8"><body><script>${script}</script></body>`;
const DOCUMENTS = {
  "/a": page(`
    const saved = sessionStorage.getItem("conversation");
    window.mem = saved ?? "waiting";
    if (saved === null) sessionStorage.setItem("conversation", "waiting");
    window.shows = [];
    addEventListener("pageshow", (event) => window.shows.push(event.persisted));
  `),
  "/b": page(`sessionStorage.setItem("conversation", "resent");`),
};

const server = http.createServer((request, response) => {
  const body = DOCUMENTS[request.url];
  response.writeHead(body === undefined ? 404 : 200, { "content-type": "text/html" });
  response.end(body ?? "");
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const KEEPING = {
  켬: { options: { ignoreDefaultArgs: ["--disable-back-forward-cache"] }, persisted: true, mem: "waiting" },
  끔: { options: {}, persisted: false, mem: "resent" },
};

async function round(options, expected) {
  const browser = await chromium.launch(options);
  try {
    const tab = await browser.newPage();
    await tab.goto(`${origin}/a`);
    await tab.goto(`${origin}/b`);
    const changed = await tab.evaluate(() => sessionStorage.getItem("conversation"));
    await tab.goBack({ waitUntil: "commit" });
    await tab.waitForFunction(() => Array.isArray(window.shows) && window.shows.length > 0, null, { timeout: 5000 });
    // 되살아난 페이지에는 처음 떴을 때의 pageshow 가 이미 있다. 그 뒤의 것이 올 때까지 기다린다.
    if (expected.persisted) await tab.waitForFunction(() => window.shows.length > 1, null, { timeout: 5000 });
    const seen = await tab.evaluate(() => ({
      persisted: window.shows.at(-1),
      mem: window.mem,
      store: sessionStorage.getItem("conversation"),
    }));
    const missing = [];
    if (tab.url() !== `${origin}/a`) missing.push(`주소가 ${tab.url()}`);
    if (changed !== "resent") missing.push(`/b 의 저장소가 ${changed}`);
    if (seen.persisted !== expected.persisted) missing.push(`persisted 가 ${seen.persisted}`);
    return { version: browser.version(), seen, missing };
  } finally {
    await browser.close();
  }
}

let measured = 0;
let unmeasured = 0;
let different = 0;
for (const [keeping, expected] of Object.entries(KEEPING)) {
  for (let turn = 1; turn <= REPEAT; turn += 1) {
    const name = `보관 ${keeping}, ${turn}회차`;
    let result;
    try {
      result = await round({ channel: "chromium", ...expected.options }, expected);
    } catch (error) {
      result = { version: "?", seen: null, missing: [String(error.message).split("\n")[0]] };
    }
    if (result.missing.length > 0) {
      unmeasured += 1;
      console.log(`측정 아님  ${name}: ${result.missing.join(", ")}`);
      continue;
    }
    measured += 1;
    const same = result.seen.mem === expected.mem && result.seen.store === "resent";
    if (!same) different += 1;
    console.log(
      `${same ? "같음" : "다름"}  ${name} (${result.version}): 화면 ${result.seen.mem}, 저장소 ${result.seen.store}`,
    );
  }
}
server.close();
console.log(`측정 ${measured}회차, 측정 아님 ${unmeasured}회차, 기대와 다름 ${different}회차`);
process.exitCode = unmeasured === 0 && different === 0 && measured === 2 * REPEAT ? 0 : 1;
