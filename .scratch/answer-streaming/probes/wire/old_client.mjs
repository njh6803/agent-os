// 지금 나가 있는 화면의 스트림 읽기(`web/packages/api-client/src/stream.ts`)가 모르는 메시지를 만나면 어떻게 하는지
// 본다(answer-streaming 설계의 근거). 저장소의 원본을 그대로 불러 쓴다.
//
//   node .scratch/answer-streaming/probes/wire/old_client.mjs
//
// 위젯은 `item` 인 프레임만 그린다. `id` 가 없는 프레임은 버리고 `Last-Event-ID` 도 옮기지 않는다
// (`web/apps/widget/components/pages/drivers.ts` 를 읽었다). 표지는 대조(아는 항목)가 `item` 으로 읽히는 것이다.
import { readEndUserFrames, readFrames } from "../../../../web/packages/api-client/src/stream.ts";

const encoder = new TextEncoder();
const bodyOf = (text) =>
  new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(text));
      controller.close();
    },
  });

async function read(reader, text) {
  const frames = [];
  for await (const frame of reader(bodyOf(text))) frames.push(frame);
  return frames;
}

const NEW = '{"type":"writing","text":"답"}';
const WIDER = '{"type":"calling","tools":["search"],"text":"찾아보겠습니다"}';
const cases = [
  ["대조, 아는 항목", readEndUserFrames, 'data: {"type":"finished","output":"답"}\nid: 4\n\n', "item", 4],
  ["새 종류, id 없음", readEndUserFrames, `data: ${NEW}\n\n`, "raw", null],
  ["새 종류, id 있음", readEndUserFrames, `data: ${NEW}\nid: 3\n\n`, "raw", 3],
  ["아는 항목에 새 칸", readEndUserFrames, `data: ${WIDER}\nid: 1\n\n`, "item", 1],
  ["관리 화면, 새 종류", readFrames, `data: ${NEW}\n\n`, "raw", undefined],
];

let wrong = 0;
for (const [label, reader, text, kind, id] of cases) {
  const frames = await read(reader, text);
  const got = frames[0];
  const ok = frames.length === 1 && got.kind === kind && (id === undefined || got.id === id);
  if (!ok) wrong += 1;
  console.log(`${ok ? "맞음" : "다름"} ${label}: ${JSON.stringify(frames)}`);
}
console.log(`사례 ${cases.length}, 다름 ${wrong}`);
process.exit(wrong === 0 ? 0 : 1);
