// 재개 스트림(SSE)을 읽는 층의 테스트. 프레임 파서와 판별자 술어는 순수 함수로, 스트림 읽기는 조각을 손으로
// 나눠 넣은 ReadableStream 으로 잰다. 네트워크를 타지 않는다. openapi-fetch 가 jsdom 의 MSW 스트림을 조각마다
// 넘기는 것은 설계 프로브(jsdom_sse.sh)가 쟀고, 화면을 지나는 것은 결정의 페이지 테스트
// (`apps/admin/components/pages/ConversationPage.write.test.tsx`)가 잰다.

import { describe, expect, test } from "vitest";
import {
  END_USER_ITEM_TYPES,
  EVENT_TYPES,
  isEndUserItem,
  isEvent,
  readEndUserFrames,
  readFrames,
  splitFrames,
  type EndUserFrame,
  type StreamFrame,
} from "./stream";

describe("SSE 프레임 파서", () => {
  test("빈 줄로 끝난 프레임의 data 를 떼어 내고 끝나지 않은 프레임은 남긴다", () => {
    expect(splitFrames('data: {"type":"run_started"}\n\ndata: {"type":')).toEqual({
      data: ['{"type":"run_started"}'],
      rest: 'data: {"type":',
    });
  });

  test("조각 경계가 프레임 한가운데서 갈려도 남은 것에 이어 붙이면 프레임 하나다", () => {
    const first = splitFrames('data: {"type":"run_');

    expect(first.data).toEqual([]);
    expect(splitFrames(`${first.rest}started"}\n\n`)).toEqual({
      data: ['{"type":"run_started"}'],
      rest: "",
    });
  });

  test("조각 경계가 data 줄 뒤, 프레임을 닫는 빈 줄 앞에서 갈려도 프레임 하나다", () => {
    const first = splitFrames("data: 1\n");

    expect(first.data).toEqual([]);
    expect(splitFrames(`${first.rest}\n`).data).toEqual(["1"]);
  });

  test("한 버퍼에 프레임이 여럿이면 차례대로 모두 떼어 낸다", () => {
    expect(splitFrames("data: 1\n\ndata: 2\n\ndata: 3\n\n").data).toEqual(["1", "2", "3"]);
  });

  test("keepalive 주석 줄은 프레임이 아니다", () => {
    expect(splitFrames(": ping\n\ndata: 1\n\n: ping\n\n").data).toEqual(["1"]);
  });

  test("줄 끝이 \\r\\n 이든 \\n 이든 같은 프레임이다", () => {
    expect(splitFrames("data: 1\r\n\r\ndata: 2\n\n: ping\r\n\r\n").data).toEqual(["1", "2"]);
  });

  test("\\r\\n 이 조각 사이에서 갈려도 줄 끝 하나다", () => {
    const first = splitFrames("data: 1\r");

    expect(splitFrames(`${first.rest}\n\r\n`).data).toEqual(["1"]);
  });

  test("data: 뒤의 공백 하나는 값이 아니고 둘째 공백부터는 값이다", () => {
    expect(splitFrames("data:1\n\ndata: 2\n\ndata:  3\n\n").data).toEqual(["1", "2", " 3"]);
  });

  test("한 프레임의 data 줄이 여럿이면 줄바꿈으로 이어 값 하나가 된다", () => {
    expect(splitFrames("data: 첫 줄\ndata: 둘째 줄\n\n").data).toEqual(["첫 줄\n둘째 줄"]);
  });

  test("data 가 아닌 필드는 값에 들지 않는다", () => {
    expect(splitFrames("event: run\nid: 7\nretry: 10\ndata: 1\n\n").data).toEqual(["1"]);
  });
});

describe("판별자 술어", () => {
  test("계약의 종류마다 참이다", () => {
    // 목록이 계약과 같은지는 컴파일러가 본다(stream.test-d.ts). 여기서는 술어가 그 목록을 쓰는지 본다.
    for (const type of Object.keys(EVENT_TYPES)) {
      expect(isEvent({ type }), type).toBe(true);
    }
  });

  test("판별자만 보고 다른 필드는 보지 않는다", () => {
    expect(isEvent({ type: "run_paused" })).toBe(true);
  });

  test("모르는 type 은 거짓이다", () => {
    expect(isEvent({ type: "run_exploded" })).toBe(false);
    // 트레이스 상세에만 있는 표지다. 스트림의 이벤트가 아니다.
    expect(isEvent({ type: "unknown", raw: "{}" })).toBe(false);
  });

  test("객체의 기본 속성 이름은 종류가 아니다", () => {
    for (const type of ["toString", "constructor", "__proto__", "hasOwnProperty"]) {
      expect(isEvent({ type }), type).toBe(false);
    }
  });

  test("객체가 아닌 것은 거짓이다", () => {
    for (const value of [null, undefined, "run_started", 1, true, [], ["run_started"]]) {
      expect(isEvent(value), JSON.stringify(value)).toBe(false);
    }
  });

  test("type 이 없거나 문자열이 아니면 거짓이다", () => {
    for (const value of [{}, { kind: "run_started" }, { type: 1 }, { type: null }]) {
      expect(isEvent(value), JSON.stringify(value)).toBe(false);
    }
  });
});

const encoder = new TextEncoder();

/** 준 조각을 차례로 흘리고 닫는 스트림. 문자열은 UTF-8 로 바꾼다. */
function streamOf(...chunks: readonly (string | Uint8Array)[]): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(typeof chunk === "string" ? encoder.encode(chunk) : chunk);
      }
      controller.close();
    },
  });
}

async function collect(stream: ReadableStream<Uint8Array>): Promise<StreamFrame[]> {
  const frames: StreamFrame[] = [];
  for await (const frame of readFrames(stream)) {
    frames.push(frame);
  }
  return frames;
}

const STARTED = { type: "run_started", run_id: "r1", ts: "2026-09-29T00:00:00Z" };

describe("재개 스트림 읽기", () => {
  test("조각이 프레임 한가운데서 갈려도 이벤트 하나로 온다", async () => {
    const frame = `data: ${JSON.stringify(STARTED)}\n\n`;

    expect(await collect(streamOf(frame.slice(0, 20), frame.slice(20)))).toEqual([
      { kind: "event", id: null, event: STARTED },
    ]);
  });

  test("여러 바이트 글자가 조각 사이에서 갈려도 깨지지 않는다", async () => {
    const paused = {
      type: "run_paused",
      run_id: "r1",
      ts: "2026-09-29T00:00:00Z",
      tool: "쓰기",
      args: {},
    };
    const text = `data: ${JSON.stringify(paused)}\n\n`;
    const bytes = encoder.encode(text);
    // "쓰" 는 UTF-8 로 세 바이트다. 그 첫 바이트 뒤에서 가른다.
    const inside = encoder.encode(text.slice(0, text.indexOf("쓰"))).length + 1;

    expect(await collect(streamOf(bytes.slice(0, inside), bytes.slice(inside)))).toEqual([
      { kind: "event", id: null, event: paused },
    ]);
  });

  test("keepalive 주석은 프레임으로 넘기지 않는다", async () => {
    expect(
      await collect(streamOf(": ping\n\n", `data: ${JSON.stringify(STARTED)}\n\n`, ": ping\n\n")),
    ).toEqual([{ kind: "event", id: null, event: STARTED }]);
  });

  test("술어를 지나지 못한 프레임은 버리지 않고 원문으로 넘기며 다음 프레임을 계속 읽는다", async () => {
    const stranger = '{"type":"run_exploded","run_id":"r1"}';

    expect(
      await collect(streamOf(`data: ${stranger}\n\ndata: ${JSON.stringify(STARTED)}\n\n`)),
    ).toEqual([
      { kind: "raw", raw: stranger },
      { kind: "event", id: null, event: STARTED },
    ]);
  });

  test("JSON 이 아닌 프레임도 원문으로 넘기며 다음 프레임을 계속 읽는다", async () => {
    expect(await collect(streamOf(`data: {깨진\n\ndata: ${JSON.stringify(STARTED)}\n\n`))).toEqual([
      { kind: "raw", raw: "{깨진" },
      { kind: "event", id: null, event: STARTED },
    ]);
  });

  test("스트림이 JSON 한가운데서 끝나면 남은 data 를 버리지 않고 원문으로 넘긴다", async () => {
    expect(await collect(streamOf('data: {"type":"run_fin'))).toEqual([
      { kind: "raw", raw: '{"type":"run_fin' },
    ]);
  });

  test("스트림이 프레임을 닫는 빈 줄 없이 끝나도 남은 프레임을 이벤트로 넘긴다", async () => {
    expect(await collect(streamOf(`data: ${JSON.stringify(STARTED)}\n`))).toEqual([
      { kind: "event", id: null, event: STARTED },
    ]);
  });

  test("다 읽으면 스트림의 잠금을 푼다", async () => {
    const stream = streamOf(`data: ${JSON.stringify(STARTED)}\n\n`);

    await collect(stream);

    expect(stream.locked).toBe(false);
  });

  test("요청을 끊어 다음 조각을 기다리던 스트림이 에러로 끝나면 그 에러를 던지고 잠금을 푼다", async () => {
    // 브라우저의 fetch 는 요청의 signal 이 끊기면 본문 스트림을 그 에러로 끝낸다. 여기서는 스트림을 손으로 끝낸다.
    let abort: (reason: unknown) => void = () => undefined;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(STARTED)}\n\n`));
        abort = (reason) => {
          controller.error(reason);
        };
      },
    });
    const frames = readFrames(stream);
    expect((await frames.next()).value).toEqual({ kind: "event", id: null, event: STARTED });

    const waiting = frames.next();
    abort(new DOMException("요청을 끊었다", "AbortError"));

    await expect(waiting).rejects.toThrow("요청을 끊었다");
    expect(stream.locked).toBe(false);
  });

  test("읽는 쪽이 도중에 멈추면 잠금을 풀어 부른 쪽이 스트림을 닫을 수 있다", async () => {
    const stream = streamOf(
      `data: ${JSON.stringify(STARTED)}\n\n`,
      `data: ${JSON.stringify(STARTED)}\n\n`,
    );

    for await (const frame of readFrames(stream)) {
      expect(frame.kind).toBe("event");
      break;
    }

    expect(stream.locked).toBe(false);
    await expect(stream.cancel()).resolves.toBeUndefined();
  });

  test("이벤트의 id 를 십진 정수로 읽어 함께 낸다", async () => {
    const text = `data: ${JSON.stringify(STARTED)}\nid: 0\n\ndata: ${JSON.stringify(STARTED)}\nid: 12\n\n`;

    expect(await collect(streamOf(text.slice(0, 30), text.slice(30)))).toEqual([
      { kind: "event", id: 0, event: STARTED },
      { kind: "event", id: 12, event: STARTED },
    ]);
  });

  test("id 없는 writing 프레임은 조각으로 내고 이벤트의 id 는 건드리지 않는다", async () => {
    const piece = { type: "writing", part: "start", text: "안녕" };
    const text = `data: ${JSON.stringify(piece)}\n\ndata: ${JSON.stringify(STARTED)}\nid: 3\n\n`;

    expect(await collect(streamOf(text))).toEqual([
      { kind: "writing", writing: piece },
      { kind: "event", id: 3, event: STARTED },
    ]);
  });

  test("id 를 단 writing 은 서버가 보내지 않는 모양이라 원문으로 낸다", async () => {
    const data = JSON.stringify({ type: "writing", part: "more", text: "요" });

    expect(await collect(streamOf(`data: ${data}\nid: 4\n\n`))).toEqual([
      { kind: "raw", raw: data },
    ]);
  });

  test("빈 줄로 닫히지 않은 블록의 id 는 잘렸을 수 있어 읽지 않는다", async () => {
    expect(await collect(streamOf(`data: ${JSON.stringify(STARTED)}\nid: 1`))).toEqual([
      { kind: "event", id: null, event: STARTED },
    ]);
  });
});

describe("최종 사용자 항목의 판별자 술어", () => {
  test("계약의 항목 종류마다 참이다", () => {
    for (const type of Object.keys(END_USER_ITEM_TYPES)) {
      expect(isEndUserItem({ type }), type).toBe(true);
    }
  });

  test("모르는 type 과 운영자 이벤트의 type 과 객체의 기본 속성 이름은 거짓이다", () => {
    for (const type of ["exploded", "run_started", "toString", "__proto__"]) {
      expect(isEndUserItem({ type }), type).toBe(false);
    }
  });

  test("객체가 아니거나 type 이 문자열이 아니면 거짓이다", () => {
    for (const value of [null, "started", [], {}, { type: 1 }]) {
      expect(isEndUserItem(value), JSON.stringify(value)).toBe(false);
    }
  });
});

async function collectEndUser(stream: ReadableStream<Uint8Array>): Promise<EndUserFrame[]> {
  const frames: EndUserFrame[] = [];
  for await (const frame of readEndUserFrames(stream)) {
    frames.push(frame);
  }
  return frames;
}

const ITEM_STARTED = { type: "started", run_id: "r1" };
const ITEM_CALLING = { type: "calling", tools: ["orders.lookup", "add"], interim_text: null };

describe("최종 사용자 스트림 읽기", () => {
  test("프레임마다 id 를 십진 정수로 읽어 항목과 함께 낸다", async () => {
    const started = `data: ${JSON.stringify(ITEM_STARTED)}\nid: 0\n\n`;
    const calling = `data: ${JSON.stringify(ITEM_CALLING)}\nid: 12\n\n`;
    const text = started + calling;

    expect(await collectEndUser(streamOf(text.slice(0, 30), text.slice(30)))).toEqual([
      { kind: "item", id: 0, item: ITEM_STARTED },
      { kind: "item", id: 12, item: ITEM_CALLING },
    ]);
  });

  test("모르는 type 의 프레임은 id 와 원문으로 내고 다음 프레임을 계속 읽는다", async () => {
    const stranger = '{"type":"exploded"}';
    const text = `data: ${stranger}\nid: 3\n\ndata: ${JSON.stringify(ITEM_STARTED)}\nid: 4\n\n`;

    expect(await collectEndUser(streamOf(text))).toEqual([
      { kind: "raw", id: 3, raw: stranger },
      { kind: "item", id: 4, item: ITEM_STARTED },
    ]);
  });

  test("JSON 이 아닌 프레임도 원문으로 낸다", async () => {
    expect(await collectEndUser(streamOf("data: {깨진\nid: 5\n\n"))).toEqual([
      { kind: "raw", id: 5, raw: "{깨진" },
    ]);
  });

  test("id 가 없거나 십진 정수가 아닌 프레임은 항목이어도 원문으로 낸다", async () => {
    const started = JSON.stringify(ITEM_STARTED);
    const text = `data: ${started}\n\ndata: ${started}\nid: 0x1\n\ndata: ${started}\nid: -1\n\n`;

    expect(await collectEndUser(streamOf(text))).toEqual([
      { kind: "raw", id: null, raw: started },
      { kind: "raw", id: null, raw: started },
      { kind: "raw", id: null, raw: started },
    ]);
  });

  test("id 없는 writing 프레임은 조각으로 내고 항목의 id 는 건드리지 않는다", async () => {
    const piece = { type: "writing", part: "start", text: "규정에 " };
    const text = `data: ${JSON.stringify(piece)}\n\ndata: ${JSON.stringify(ITEM_STARTED)}\nid: 0\n\n`;

    expect(await collectEndUser(streamOf(text.slice(0, 20), text.slice(20)))).toEqual([
      { kind: "writing", writing: piece },
      { kind: "item", id: 0, item: ITEM_STARTED },
    ]);
  });

  test("id 를 단 writing 은 서버가 보내지 않는 모양이라 원문으로 낸다", async () => {
    const piece = JSON.stringify({ type: "writing", part: "more", text: "따르면" });

    expect(await collectEndUser(streamOf(`data: ${piece}\nid: 3\n\n`))).toEqual([
      { kind: "raw", id: 3, raw: piece },
    ]);
  });

  test("빈 줄로 닫히지 않은 writing 은 글이 잘렸을 수 있어 원문으로 낸다", async () => {
    const piece = JSON.stringify({ type: "writing", part: "more", text: "따르면" });

    expect(await collectEndUser(streamOf(`data: ${piece}`))).toEqual([
      { kind: "raw", id: null, raw: piece },
    ]);
  });

  test("id 가 안전한 정수의 범위를 넘으면 반올림한 값을 id 로 쓰지 않고 원문으로 낸다", async () => {
    const started = JSON.stringify(ITEM_STARTED);
    const text = `data: ${started}\nid: 9007199254740993\n\n`;

    expect(await collectEndUser(streamOf(text))).toEqual([{ kind: "raw", id: null, raw: started }]);
  });

  test("주석만 든 블록은 keepalive 값 하나가 되고 조각 사이에서 갈려도 하나다", async () => {
    const started = `data: ${JSON.stringify(ITEM_STARTED)}\nid: 0\n\n`;

    expect(await collectEndUser(streamOf(": pi", "ng\n\n", started, ": ping\n\n"))).toEqual([
      { kind: "keepalive" },
      { kind: "item", id: 0, item: ITEM_STARTED },
      { kind: "keepalive" },
    ]);
  });

  test("data 없이 주석 아닌 줄이 든 블록은 버리지 않고 그 줄들을 원문으로 낸다", async () => {
    expect(await collectEndUser(streamOf("id: 9\nretry: 10\n\n"))).toEqual([
      { kind: "raw", id: 9, raw: "id: 9\nretry: 10" },
    ]);
  });

  test("스트림이 프레임을 닫는 빈 줄 없이 끝나면 남은 프레임은 id 가 잘렸을 수 있어 id 없는 원문으로 낸다", async () => {
    // 서버는 `data` 다음에 `id` 를 싣는다. `id: 123` 을 보내다 끊기면 `id: 12` 가 남는다.
    const text = `data: ${JSON.stringify(ITEM_STARTED)}\nid: 12`;

    expect(await collectEndUser(streamOf(text))).toEqual([
      { kind: "raw", id: null, raw: JSON.stringify(ITEM_STARTED) },
    ]);
  });

  test("닫히지 않은 남은 것이 주석뿐이어도 원문으로 낸다", async () => {
    expect(await collectEndUser(streamOf(": pi"))).toEqual([
      { kind: "raw", id: null, raw: ": pi" },
    ]);
  });

  test("다 읽으면 스트림의 잠금을 푼다", async () => {
    const stream = streamOf(": ping\n\n");

    await collectEndUser(stream);

    expect(stream.locked).toBe(false);
  });

  test("요청을 끊어 다음 조각을 기다리던 스트림이 에러로 끝나면 그 에러를 던지고 잠금을 푼다", async () => {
    let abort: (reason: unknown) => void = () => undefined;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(ITEM_STARTED)}\nid: 0\n\n`));
        abort = (reason) => {
          controller.error(reason);
        };
      },
    });
    const frames = readEndUserFrames(stream);
    expect((await frames.next()).value).toEqual({ kind: "item", id: 0, item: ITEM_STARTED });

    const waiting = frames.next();
    abort(new DOMException("위젯이 요청을 끊었다", "AbortError"));

    await expect(waiting).rejects.toThrow("위젯이 요청을 끊었다");
    expect(stream.locked).toBe(false);
  });

  test("읽는 쪽이 도중에 멈추면 잠금을 풀어 부른 쪽이 스트림을 닫을 수 있다", async () => {
    const started = `data: ${JSON.stringify(ITEM_STARTED)}\nid: 0\n\n`;
    const stream = streamOf(started, started);

    for await (const frame of readEndUserFrames(stream)) {
      expect(frame.kind).toBe("item");
      break;
    }

    expect(stream.locked).toBe(false);
    await expect(stream.cancel()).resolves.toBeUndefined();
  });
});
