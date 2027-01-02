// 답이 쓰는 대로 보이는 위젯(answer-streaming 티켓 06). 서버가 쓰고 있는 글의 조각(`writing`)과 새 항목(`written`,
// `calling.interim_text`)을 보내면 화면이 단계(굳은 글, 도구 줄, 승인 묻기)와 쓰고 있는 글로 쌓는다(answer-streaming 명세
// "화면이 받은 것을 대화로 만드는 규칙"). 가짜는 HTTP(MSW)와 부모 창(testing/site.ts)뿐이다. 풀어 보이는 빠르기와 덜 온
// 모양을 감추는 규칙은 디자인 시스템의 `RevealingMarkdown` 시험이 보고, 여기서는 화면이 무엇을 남기고 지우는지를 본다.

import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { frame, gate, rejection, stream, writing, type Step } from "../../testing/network";
import { serveTokens, siteToken } from "../../testing/site";
import {
  ask,
  onContinue,
  onDecide,
  onStart,
  onSubscribe,
  openWidget,
  reload,
  requestBox,
  sendButton,
  spoken,
  STORAGE_KEY,
  untilSaved,
} from "../../testing/widget";

const STARTED = frame(0, { type: "started", run_id: "run_1" });

afterEach(() => {
  vi.unstubAllGlobals();
});

const ARGS = { order: "ORD-1" };

const NOTICE =
  "위의 글은 에이전트가 쓴 것이라 틀릴 수 있습니다. 아래 도구와 인자를 보고 정해 주세요.";

function conversation(): HTMLElement {
  return screen.getByRole("region", { name: "대화" });
}

/** 대화 안의 글. 숨긴 읽기 영역에 선 같은 글과 가른다. */
function shown(text: string | RegExp): Promise<HTMLElement> {
  return within(conversation()).findByText(text, { selector: "ol p" });
}

function notShown(text: string | RegExp): void {
  expect(within(conversation()).queryByText(text, { selector: "ol p" })).toBeNull();
}

/** 대화 안의 도는 표시. 진행 표시와 글 아래의 아이콘이 모두 이 클래스를 쓴다. */
function spinners(): number {
  return conversation().querySelectorAll(".animate-spin").length;
}

/** 숨긴 읽기 영역의 글. 대화 앞의 첫 status 다. */
function read(): string[] {
  const reader = screen.getAllByRole("status")[0];
  if (reader === undefined) {
    throw new Error("읽기 영역이 없다");
  }
  return Array.from(reader.children, (line) => spoken(line));
}

/** 대화에 놓인 글의 차례. 굳은 글, 도구 줄, 출력을 위에서 아래로 본다. */
function order(...texts: readonly string[]): void {
  const whole = conversation().textContent;
  const places = texts.map((text) => whole.indexOf(text));
  expect(places).not.toContain(-1);
  expect(places).toEqual([...places].sort((a, b) => a - b));
}

async function started(steps: readonly Step[]): Promise<ReturnType<typeof openWidget>> {
  serveTokens(siteToken("token-a"));
  onStart(() => stream([STARTED, ...steps]));
  const user = openWidget();
  await ask(user, "환불해 주세요");
  return user;
}

test("답이 끝나기 전에 조각이 글로 쌓이고 그 아래에 도는 표시 하나가 있다", async () => {
  const held = gate();
  await started([
    writing("start", "서울의 "),
    writing("more", "날씨는 맑습니다."),
    held.wait,
    frame(1, { type: "finished", output: "서울의 날씨는 맑습니다.", stopped: null }),
  ]);

  await shown("서울의 날씨는 맑습니다.");
  expect(spinners()).toBe(1);
  expect(screen.queryByText("요청을 처리하고 있습니다.")).toBeNull();

  act(held.open);
  await waitFor(() => {
    expect(spinners()).toBe(0);
  });
  await shown("서울의 날씨는 맑습니다.");
});

test("첫 조각이 오기 전에는 지금의 진행 표시가 보인다", async () => {
  const held = gate();
  await started([held.wait]);

  await screen.findByText("요청을 처리하고 있습니다.");
  expect(spinners()).toBe(1);
  act(held.open);
});

test("중간 글이 실린 calling 은 그 글을 단계로 굳히고 쓰고 있는 글을 비운다", async () => {
  const held = gate();
  const after = gate();
  await started([
    writing("start", "주문을 찾아보겠습니다."),
    frame(1, { type: "calling", tools: ["orders.lookup"], interim_text: "주문을 찾아보겠습니다." }),
    held.wait,
    frame(2, { type: "progress", tool: "orders.lookup", ok: true }),
    writing("start", "주문은 어제 출발했습니다."),
    after.wait,
  ]);

  await screen.findByText("orders.lookup 부르는 중");
  await shown("주문을 찾아보겠습니다.");
  expect(spinners()).toBe(1);

  act(held.open);
  await shown("주문은 어제 출발했습니다.");
  order("주문을 찾아보겠습니다.", "orders.lookup", "주문은 어제 출발했습니다.");
  expect(spinners()).toBe(1);
  act(after.open);
});

test("중간 글이 없는 calling 은 쓰고 있는 글을 그대로 두고 도구 표시만 돈다", async () => {
  const held = gate();
  await started([
    writing("start", "잠시만요."),
    frame(1, { type: "calling", tools: ["orders.lookup"], interim_text: null }),
    held.wait,
  ]);

  await screen.findByText("orders.lookup 부르는 중");
  await shown("잠시만요.");
  expect(spinners()).toBe(1);
  act(held.open);
});

test("새 칸이 없는 옛 서버의 calling 은 중간 글이 없는 것과 같게 그린다", async () => {
  const held = gate();
  await started([
    writing("start", "잠시만요."),
    'data: {"type":"calling","tools":["orders.lookup"]}\nid: 1\n\n',
    held.wait,
  ]);

  await screen.findByText("orders.lookup 부르는 중");
  await shown("잠시만요.");
  act(held.open);
});

test("progress 는 도구 줄을 단계로 더하고 쓰고 있는 글은 그대로 둔다", async () => {
  const held = gate();
  await started([
    writing("start", "잠시만요."),
    frame(1, { type: "progress", tool: "orders.lookup", ok: true }),
    held.wait,
  ]);

  await within(conversation()).findByText("orders.lookup");
  await shown("잠시만요.");
  order("orders.lookup", "잠시만요.");
  act(held.open);
});

test("so_far 는 쓰고 있는 글을 통째로 바꾸고 바로 보이며, 빈 so_far 는 지운다", async () => {
  const replaced = gate();
  const erased = gate();
  const last = gate();
  await started([
    writing("start", "끊기기 전의 글. "),
    replaced.wait,
    writing("so_far", `끊기기 전의 글. ${"이어 받은 글입니다. ".repeat(40)}`),
    erased.wait,
    writing("so_far", ""),
    last.wait,
  ]);

  await shown("끊기기 전의 글.");
  act(replaced.open);
  // 바로 보인다. 앞 글에 이어지는 글이라, 풀어 보이면 처음 나타난 순간에는 앞의 몇 문장만 있다.
  const first = await shown(/이어 받은 글입니다/);
  expect(first.textContent).toMatch(/(이어 받은 글입니다\. ?){40}/);

  act(erased.open);
  await waitFor(() => {
    notShown(/이어 받은 글/);
  });
  await screen.findByText("요청을 처리하고 있습니다.");
  act(last.open);
});

test("결말이 오면 쓰고 있는 글 자리에 출력이 놓이고, 빈 출력은 놓지 않는다", async () => {
  await started([
    writing("start", "초안입니다."),
    frame(1, { type: "finished", output: "", stopped: null }),
  ]);

  await waitFor(() => {
    expect(spinners()).toBe(0);
    notShown("초안입니다.");
  });
  expect(screen.queryByText("출력:")).toBeNull();
});

test("실패하면 쓰던 글만 지우고 굳은 글과 지금의 실패 안내를 남긴다", async () => {
  const held = gate();
  await started([
    frame(1, { type: "calling", tools: ["orders.lookup"], interim_text: "찾아보겠습니다." }),
    frame(2, { type: "progress", tool: "orders.lookup", ok: true }),
    writing("start", "배송은 "),
    held.wait,
    frame(3, { type: "failed", message: "고정 문구", run_id: "run_1", cause: null }),
  ]);

  await shown("배송은");
  act(held.open);

  await screen.findByRole("alert");
  await shown("찾아보겠습니다.");
  notShown("배송은");
});

test("끝내지 못함도 쓰던 글만 지운다", async () => {
  const held = gate();
  await started([writing("start", "배송은 "), held.wait, frame(1, { type: "unfinished" })]);

  await shown("배송은");
  act(held.open);

  await screen.findByRole("alert");
  notShown("배송은");
});

test("다 쓴 글을 받고 승인을 기다리며 멈추면 글이 카드 위에 굳고 카드에 안내가 선다", async () => {
  await started([
    writing("start", "환불을 접수하겠습니다."),
    frame(1, { type: "written", text: "환불을 접수하겠습니다." }),
    frame(2, { type: "paused", tool: "payments.refund", args: ARGS }),
  ]);

  const card = await screen.findByRole("group", { name: "승인 묻기" });
  await shown("환불을 접수하겠습니다.");
  order("환불을 접수하겠습니다.", "승인이 필요합니다");
  expect(within(card).getByText(NOTICE)).toBeDefined();
  // 중간 글은 승인 묻기보다 먼저 읽는다. 보이는 차례와 같다.
  expect(read()).toEqual([
    "답을 쓰고 있습니다",
    "환불을 접수하겠습니다.",
    "승인이 필요합니다: payments.refund",
  ]);
});

test("덜 온 글은 승인을 기다리며 멈추면 사라지고 카드에 안내가 없다", async () => {
  await started([
    writing("start", "환불을 접수"),
    frame(1, { type: "paused", tool: "payments.refund", args: ARGS }),
  ]);

  const card = await screen.findByRole("group", { name: "승인 묻기" });
  notShown("환불을 접수");
  expect(within(card).queryByText(NOTICE)).toBeNull();
});

test("다 쓴 글을 받은 뒤 새 글이 시작되면 덜 온 새 글은 멈춤에서 굳지 않는다", async () => {
  await started([
    frame(1, { type: "written", text: "첫째 글." }),
    writing("so_far", "둘째 글은 "),
    frame(2, { type: "paused", tool: "payments.refund", args: ARGS }),
  ]);

  await screen.findByRole("group", { name: "승인 묻기" });
  notShown("첫째 글.");
  notShown("둘째 글은");
});

test("굳은 글과 카드 사이에 도구 줄이 끼어도 카드에 안내가 선다", async () => {
  await started([
    frame(1, { type: "calling", tools: ["orders.lookup"], interim_text: "확인해 보겠습니다." }),
    frame(2, { type: "progress", tool: "orders.lookup", ok: true }),
    frame(3, { type: "paused", tool: "payments.refund", args: ARGS }),
  ]);

  const card = await screen.findByRole("group", { name: "승인 묻기" });
  expect(within(card).getByText(NOTICE)).toBeDefined();
});

test("한 질문의 둘째 승인 카드도 첫 카드 앞에 굳은 글이 있으면 안내를 보인다", async () => {
  onDecide(() =>
    stream([
      frame(3, { type: "decided", decision: "approve", reason: null }),
      frame(4, { type: "progress", tool: "payments.refund", ok: true }),
      frame(5, { type: "paused", tool: "payments.receipt", args: ARGS }),
    ]),
  );
  const user = await started([
    frame(1, { type: "written", text: "환불을 접수하겠습니다." }),
    frame(2, { type: "paused", tool: "payments.refund", args: ARGS }),
  ]);
  const first = await screen.findByRole("group", { name: "승인 묻기" });
  await user.click(within(first).getByRole("button", { name: "승인" }));

  await screen.findByText("payments.receipt", { selector: "ol *" });
  const second = screen.getAllByRole("group", { name: "승인 묻기" }).at(-1);
  if (second === undefined) {
    throw new Error("둘째 카드가 없다");
  }
  expect(second.textContent).toContain("payments.receipt");
  expect(within(second).getByText(NOTICE)).toBeDefined();
});

test("결말이 오면 이어진 도구 줄끼리 접고, 사이에 굳은 글이 있으면 묶음이 나뉜다", async () => {
  await started([
    frame(1, { type: "progress", tool: "orders.lookup", ok: true }),
    frame(2, { type: "progress", tool: "shipping.track", ok: true }),
    frame(3, { type: "calling", tools: ["refunds.policy"], interim_text: "규정을 확인합니다." }),
    frame(4, { type: "progress", tool: "refunds.policy", ok: true }),
    frame(5, { type: "finished", output: "환불할 수 있습니다.", stopped: null }),
  ]);

  await shown("환불할 수 있습니다.");
  const groups = await within(conversation()).findAllByRole("button", {
    name: /도구 \d개를 불렀습니다/,
  });
  expect(groups.map((group) => group.textContent)).toEqual([
    "도구 2개를 불렀습니다",
    "도구 1개를 불렀습니다",
  ]);
  order(
    "도구 2개를 불렀습니다",
    "규정을 확인합니다.",
    "도구 1개를 불렀습니다",
    "환불할 수 있습니다.",
  );
});

test("읽기 영역은 첫 글에 쓰고 있다고 한 번, 중간 글은 굳을 때, 답은 끝났을 때 한 번씩 읽는다", async () => {
  await started([
    writing("start", "찾아"),
    writing("more", "보겠습니다."),
    frame(1, { type: "calling", tools: ["orders.lookup"], interim_text: "찾아보겠습니다." }),
    frame(2, { type: "progress", tool: "orders.lookup", ok: true }),
    writing("start", "도착"),
    writing("more", " 예정입니다."),
    frame(3, { type: "finished", output: "도착 예정입니다.", stopped: null }),
  ]);

  await waitFor(() => {
    expect(read()).toEqual([
      "답을 쓰고 있습니다",
      "찾아보겠습니다.",
      "orders.lookup 성공",
      "도착 예정입니다.",
    ]);
  });
});

test("승인한 뒤 이어진 실행의 쓰고 있는 글도 같은 교환에 놓인다", async () => {
  const held = gate();
  onDecide(() =>
    stream([
      frame(3, { type: "decided", decision: "approve", reason: null }),
      frame(4, { type: "progress", tool: "payments.refund", ok: true }),
      writing("start", "환불했습니다."),
      held.wait,
      frame(5, { type: "finished", output: "환불했습니다.", stopped: null }),
    ]),
  );
  const user = await started([
    frame(1, { type: "written", text: "환불을 접수하겠습니다." }),
    frame(2, { type: "paused", tool: "payments.refund", args: ARGS }),
  ]);

  const card = await screen.findByRole("group", { name: "승인 묻기" });
  await user.click(within(card).getByRole("button", { name: "승인" }));

  await shown("환불했습니다.");
  expect(spinners()).toBe(1);
  order("환불을 접수하겠습니다.", "승인이 필요합니다", "payments.refund", "환불했습니다.");
  act(held.open);
  await waitFor(() => {
    expect(spinners()).toBe(0);
  });
});

// --- 저장 ---

test("새로 고치면 중간 글과 도구 줄과 답이 같은 차례로 서고, 답은 풀어 보이지 않고 바로 선다", async () => {
  const output = "끝난 답입니다. ".repeat(40).trim();
  await started([
    frame(1, { type: "calling", tools: ["orders.lookup"], interim_text: "주문을 보겠습니다." }),
    frame(2, { type: "progress", tool: "orders.lookup", ok: true }),
    frame(3, { type: "finished", output, stopped: null }),
  ]);
  await untilSaved((saved) => {
    expect(saved).toContain(output);
  });

  reload();

  await screen.findByRole("region", { name: "대화" });
  const answer = await within(conversation()).findByText(/끝난 답입니다/, { selector: "ol p" });
  expect(answer.textContent).toBe(output);
  order("주문을 보겠습니다.", "도구 1개를 불렀습니다", "끝난 답입니다.");
  expect(spinners()).toBe(0);
});

test("조각이 오는 동안에는 저장을 쓰지 않는다", async () => {
  const hold = gate();
  const next = gate();
  await started([
    writing("start", "첫 조각, "),
    hold.wait,
    writing("more", "둘째 조각, "),
    writing("more", "셋째 조각"),
    next.wait,
  ]);
  await shown(/첫 조각/);
  await untilSaved((saved) => {
    expect(saved).toContain("run_1");
  });
  const written = vi.spyOn(Storage.prototype, "setItem");

  hold.open();

  await shown(/셋째 조각/);
  expect(written).not.toHaveBeenCalled();
});

test("저장에 끊긴 도구 줄과 멈춘 결말이 있으면 새로 고쳐 '부르던 중에 멈춤'으로 그린다", async () => {
  await started([
    frame(1, { type: "progress", tool: "orders.cancel", ok: true }),
    frame(2, { type: "finished", output: "취소했습니다.", stopped: null }),
  ]);
  await untilSaved((saved) => {
    expect(saved).toContain('"state":"ok"');
  });
  const saved = sessionStorage.getItem(STORAGE_KEY) ?? "";
  cleanup();
  sessionStorage.setItem(
    STORAGE_KEY,
    saved
      .replace('"state":"ok"', '"state":"cut"')
      .replace('"output":"취소했습니다."', '"output":"","stopped":true,"maybeDone":true'),
  );

  const user = openWidget();

  await user.click(await screen.findByRole("button", { name: "도구 1개를 불렀습니다" }));
  expect(screen.getByText("부르던 중에 멈춤")).toBeTruthy();
  expect(screen.queryByText("성공")).toBeNull();
});

test("풀리는 중에 보낸 다음 질문이 거절돼 빠져도 앞의 답은 바로 다 보인다", async () => {
  // 다 풀리는 데 몇 초가 걸리는 긴 답이다.
  const answer = "환불은 결제한 수단으로 돌아갑니다. ".repeat(40).trim();
  serveTokens(siteToken("token-a"));
  onStart(() => stream([STARTED, frame(1, { type: "finished", output: answer, stopped: null })]));
  onContinue(() => rejection(429));
  const user = openWidget();
  await ask(user, "환불해 주세요");
  await shown(/환불은 결제한/);
  expect(conversation().textContent).not.toContain(answer);

  await ask(user, "하나 더 물을게요");

  await waitFor(() => {
    expect(screen.getByRole("textbox", { name: "질문" })).toHaveProperty(
      "value",
      "하나 더 물을게요",
    );
  });
  expect(conversation().textContent).toContain(answer);
});

test("승인을 기다리며 멈춘 대화는 새로 고쳐도 다 쓴 글이 카드 위에 있고 안내도 선다", async () => {
  await started([
    frame(1, { type: "written", text: "환불을 접수하겠습니다." }),
    frame(2, { type: "paused", tool: "payments.refund", args: ARGS }),
  ]);
  await screen.findByRole("group", { name: "승인 묻기" });
  await untilSaved((saved) => {
    expect(saved).toContain('"reattach":"run_1"');
  });
  // 멈춘 실행의 단계는 저장하지 않고 다시 구독해 받는다.
  onSubscribe(() =>
    stream([
      STARTED,
      frame(1, { type: "written", text: "환불을 접수하겠습니다." }),
      frame(2, { type: "paused", tool: "payments.refund", args: ARGS }),
    ]),
  );

  reload();

  const card = await screen.findByRole("group", { name: "승인 묻기" });
  await shown("환불을 접수하겠습니다.");
  expect(within(card).getByText(NOTICE)).toBeDefined();
});

// --- 바로 보이는 때와 입력 ---

const LONG_ANSWER = "환불은 결제한 수단으로 돌아갑니다. ".repeat(40).trim();

test("움직임을 줄이도록 설정한 기기에서는 끝난 답이 풀리지 않고 바로 다 보인다", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(prefers-reduced-motion: reduce)",
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  await started([frame(1, { type: "finished", output: LONG_ANSWER, stopped: null })]);

  await screen.findByText("출력:", { selector: "ol span" });

  expect(conversation().textContent).toContain(LONG_ANSWER);
});

test("결말이 오면 입력 칸과 보내기는 글이 다 풀리기를 기다리지 않고 열린다", async () => {
  const user = await started([frame(1, { type: "finished", output: LONG_ANSWER, stopped: null })]);
  await shown(/환불은 결제한/);

  await user.type(requestBox(), "다음 질문");

  await waitFor(() => {
    expect(sendButton()).toHaveProperty("disabled", false);
  });
  expect(conversation().textContent).not.toContain(LONG_ANSWER);
});
