// iframe 위젯이 받은 토큰을 끝나기 전까지 다시 쓰고, 뜰 때와 다른 창에서 돌아왔을 때 다시 묻는지를 본다(widget-login-state 티켓
// 02, 명세 "토큰을 다시 쓰는 규칙"과 "묻는 때가 겹칠 때와 401"). 보는 것은 토큰 통로로 오간 것(물은 횟수), 최종 사용자 경로에
// 실린 토큰, 화면에 선 글이다. 가짜는 HTTP(MSW)와 부모 창(testing/site.ts)뿐이고, 시간은 가짜 시계가 돌린다.

import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http } from "msw";
import { expect, test, vi } from "vitest";
import { api, frame, gate, items, network, rejection, stream } from "../../testing/network";
import {
  focusWindow,
  hideDocument,
  showDocument,
  showFirstPage,
  showRevivedPage,
} from "../../testing/signals";
import {
  onTokenRequest,
  post,
  removeTokenListeners,
  serveTimedTokens,
  serveTokens,
  SUBJECT,
  timedToken,
  type TimedSite,
} from "../../testing/site";
import {
  advance,
  ask,
  FINISHED,
  findOutput,
  inTurn,
  onContinue,
  onDecide,
  onStart,
  onSubscribe,
  openWidget,
  requestBox,
  savedConversation,
  spyRequests,
  STORAGE_KEY,
  storageKeyOf,
  untilSaved,
  type Seen,
} from "../../testing/widget";

const NOT_RECEIVED = "로그인 정보를 받지 못했습니다.";

function second(output: string): () => Response {
  return () => items({ type: "started", run_id: "run_1" }, { type: "finished", output });
}

function bearers(seen: readonly Seen[]): (string | null)[] {
  return seen.map((request) => request.authorization);
}

/** 사이트가 `index` 번째로 낸 토큰이 요청의 Authorization 에 실린 꼴. 아직 내지 않았으면 시험이 틀린 것이다. */
function bearer(site: TimedSite, index: number): string {
  const token = site.issued[index];
  if (token === undefined) {
    throw new Error(`${String(index + 1)}번째 토큰이 발급되지 않았다`);
  }
  return `Bearer ${token}`;
}

// --- 뜰 때와 다시 쓰기 ---

test("위젯이 뜨면 질문을 하기 전에 토큰을 한 번 묻는다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();

  openWidget();

  await waitFor(() => {
    expect(site.ids).toHaveLength(1);
  });
  await advance(100);
  expect(site.ids).toHaveLength(1);
});

test("에이전트를 주지 않은 위젯은 뜰 때도 돌아온 신호에도 토큰을 묻지 않는다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();

  openWidget(new URLSearchParams({ heading: "주문 도우미" }).toString());
  await screen.findByRole("alert");
  showDocument();
  focusWindow();
  await advance(200);

  expect(site.ids).toHaveLength(0);
});

test("끝나기 전의 두 질문은 토큰을 한 번만 물어 같은 토큰으로 나간다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  const starts = onStart(FINISHED);
  const continues = onContinue(second("둘째 답"));
  const user = openWidget();

  await ask(user, "첫째");
  await findOutput("도착 예정입니다.");
  await ask(user, "둘째");
  await findOutput("둘째 답");

  expect(site.ids).toHaveLength(1);
  expect(bearers(starts)).toEqual([bearer(site, 0)]);
  expect(bearers(continues)).toEqual([bearer(site, 0)]);
});

test("끝나기 10초 전이 지난 뒤의 질문은 토큰을 새로 묻는다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens(120);
  onStart(FINISHED);
  const continues = onContinue(second("둘째 답"));
  const user = openWidget();
  await ask(user, "첫째");
  await findOutput("도착 예정입니다.");

  await advance(111_000);
  await ask(user, "둘째");
  await findOutput("둘째 답");

  expect(site.ids).toHaveLength(2);
  expect(bearers(continues)).toEqual([bearer(site, 1)]);
});

test("iat 와 exp 가 없는 토큰은 한 번만 쓰여 질문마다 새로 묻는다", async () => {
  const ids = serveTokens();
  onStart(FINISHED);
  onContinue(second("둘째 답"));
  const user = openWidget();

  await ask(user, "첫째");
  await findOutput("도착 예정입니다.");
  await ask(user, "둘째");
  await findOutput("둘째 답");

  // 뜰 때의 물음은 쓰이지 않고 버려지고, 질문마다 하나씩 묻는다.
  expect(ids.length).toBe(3);
});

// --- 돌아온 신호 ---

for (const [name, signal] of [
  ["문서가 다시 보이게 되면", showDocument],
  ["창이 포커스를 받으면", focusWindow],
  ["되살아난 페이지(pageshow 의 persisted)이면", showRevivedPage],
] as const) {
  test(`${name} 토큰을 다시 묻는다`, async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const site = serveTimedTokens();
    openWidget();
    await waitFor(() => {
      expect(site.ids).toHaveLength(1);
    });

    signal();

    await waitFor(() => {
      expect(site.ids).toHaveLength(2);
    });
  });
}

test("문서가 가려질 때는 묻지 않는다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  openWidget();
  await waitFor(() => {
    expect(site.ids).toHaveLength(1);
  });

  hideDocument();
  await advance(200);

  expect(site.ids).toHaveLength(1);
});

test("처음 뜬 pageshow 에는 묻지 않는다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  openWidget();
  await waitFor(() => {
    expect(site.ids).toHaveLength(1);
  });

  showFirstPage();
  await advance(200);

  expect(site.ids).toHaveLength(1);
});

test("신호 둘이 함께 와도 한 번만 묻는다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  openWidget();
  await waitFor(() => {
    expect(site.ids).toHaveLength(1);
  });

  showDocument();
  focusWindow();
  showRevivedPage();
  await advance(200);

  expect(site.ids).toHaveLength(2);
});

test("위젯이 걷히면 신호에 더는 묻지 않는다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  openWidget();
  await waitFor(() => {
    expect(site.ids).toHaveLength(1);
  });
  cleanup();

  showDocument();
  focusWindow();
  showRevivedPage();
  await advance(200);

  expect(site.ids).toHaveLength(1);
});

// --- 401 ---

test("다시 쓴 토큰이 401 이면 한 번 새로 물어 같은 요청을 새 토큰으로 다시 보낸다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  const starts = onStart(inTurn(() => rejection(401), FINISHED));
  const user = openWidget();
  await waitFor(() => {
    expect(site.ids).toHaveLength(1);
  });

  await ask(user, "배송 어디쯤이에요?");

  await findOutput("도착 예정입니다.");
  expect(bearers(starts)).toEqual([bearer(site, 0), bearer(site, 1)]);
  expect(site.ids).toHaveLength(2);
  expect(starts.map((request) => request.body)).toEqual([
    { agent: "order-helper", request: "배송 어디쯤이에요?" },
    { agent: "order-helper", request: "배송 어디쯤이에요?" },
  ]);
});

test("다시 보낸 요청도 401 이면 더 보내지 않고 알림이 선다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  const starts = onStart(() => rejection(401));
  const user = openWidget();
  await waitFor(() => {
    expect(site.ids).toHaveLength(1);
  });

  await ask(user, "요청");

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain(NOT_RECEIVED);
  expect(starts).toHaveLength(2);
  expect(site.ids).toHaveLength(2);
});

test("방금 받은 토큰이 401 이면 다시 보내지 않고 알림이 선다", async () => {
  // iat 와 exp 가 없는 토큰은 요청마다 새로 받아 늘 방금 받은 토큰이다.
  const ids = serveTokens();
  const starts = onStart(() => rejection(401));
  const user = openWidget();

  await ask(user, "요청");

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain(NOT_RECEIVED);
  expect(starts).toHaveLength(1);
  // 뜰 때의 물음과 요청을 위한 물음.
  expect(ids).toHaveLength(2);
});

test("401 뒤에 받은 토큰의 주체가 다르면 질문은 앞 대화를 비우고 새 대화의 첫 질문으로 나간다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  const starts = onStart(inTurn(FINISHED, second("새 사람의 답")));
  const continues = onContinue(() => rejection(401));
  const user = openWidget();
  await ask(user, "앞 사람의 질문");
  await findOutput("도착 예정입니다.");

  site.subject = "user-2";
  await ask(user, "새 사람의 질문");

  await findOutput("새 사람의 답");
  expect(continues).toHaveLength(1);
  expect(starts.map((request) => request.body)).toEqual([
    { agent: "order-helper", request: "앞 사람의 질문" },
    { agent: "order-helper", request: "새 사람의 질문" },
  ]);
  expect(bearers(starts)[1]).toBe(bearer(site, 1));
  expect(screen.queryByText("도착 예정입니다.")).toBeNull();
  expect(screen.queryByText("앞 사람의 질문")).toBeNull();
});

test("401 뒤에 받은 토큰의 주체가 다르면 승인 결정은 나가지 않고 대화가 비워진다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  onStart(() =>
    stream([
      frame(0, { type: "started", run_id: "run_1" }),
      frame(1, { type: "paused", tool: "payments.refund", args: { order: "ORD-1" } }),
    ]),
  );
  const decisions = onDecide(() => rejection(401));
  const user = openWidget();
  await ask(user, "우산 값 환불해 주세요");
  const card = await screen.findByRole("group", { name: "승인 묻기" });

  site.subject = "user-2";
  await user.click(within(card).getByRole("button", { name: "승인" }));

  await waitFor(() => {
    expect(screen.queryByRole("group", { name: "승인 묻기" })).toBeNull();
  });
  expect(decisions).toHaveLength(1);
  expect(site.ids).toHaveLength(2);
  expect(screen.queryByText("우산 값 환불해 주세요")).toBeNull();
});

test("결정이 409 라 따라가던 구독이 401 을 받고 새 토큰의 주체가 다르면 구독은 나가지 않고 대화가 비워진다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  onStart(() =>
    stream([
      frame(0, { type: "started", run_id: "run_1" }),
      frame(1, { type: "paused", tool: "payments.refund", args: { order: "ORD-1" } }),
    ]),
  );
  onDecide(() => rejection(409));
  const subscribes = onSubscribe(() => rejection(401));
  const user = openWidget();
  await ask(user, "우산 값 환불해 주세요");
  const card = await screen.findByRole("group", { name: "승인 묻기" });

  site.subject = "user-2";
  await user.click(within(card).getByRole("button", { name: "승인" }));

  await waitFor(() => {
    expect(screen.queryByRole("group", { name: "승인 묻기" })).toBeNull();
  });
  // 결정과 구독은 앞 사람의 토큰으로 나갔고, 401 뒤 새로 받은 토큰의 주체가 달라 그 뒤의 요청은 없다.
  expect(subscribes).toHaveLength(1);
  expect(site.ids).toHaveLength(2);
  expect(screen.queryByText("우산 값 환불해 주세요")).toBeNull();
});

test("열린 응답 스트림은 토큰이 끝나도 끊기지 않고 끝까지 온다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  // 수명 12초라 받은 지 2초 뒤에 끝난다(끝나기 10초 전까지만 쓴다).
  const site = serveTimedTokens(12);
  const hold = gate();
  const firstRequest = spyRequests();
  onStart(() =>
    stream([
      frame(0, { type: "started", run_id: "run_1" }),
      hold.wait,
      frame(1, { type: "finished", output: "끝난 토큰으로도 이어진 출력" }),
    ]),
  );
  const user = openWidget();
  await ask(user, "배송 어디쯤이에요?");
  await screen.findByText("배송 어디쯤이에요?");
  const request = firstRequest();

  await advance(4_000);
  expect(request.signal.aborted).toBe(false);
  hold.open();

  await findOutput("끝난 토큰으로도 이어진 출력");
  expect(request.signal.aborted).toBe(false);
  // 스트림이 열려 있던 동안 위젯이 스스로 토큰을 다시 묻지 않았다.
  expect(site.ids).toHaveLength(1);
});

test("앞선 물음의 답이 늦어도 그 뒤에 묻는 새 물음의 답이 요청에 쓰인다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const asked: string[] = [];
  onTokenRequest(({ id }) => {
    asked.push(id);
  });
  const seen: Seen[] = [];
  const reject = gate();
  const respond = inTurn(() => rejection(401), FINISHED);
  network.use(
    http.post(api("/runs"), async ({ request }) => {
      seen.push({
        url: request.url,
        authorization: request.headers.get("Authorization"),
        body: await request.json(),
      });
      await reject.wait;
      return respond();
    }),
  );
  const user = openWidget();
  await waitFor(() => {
    expect(asked).toHaveLength(1);
  });
  post({ type: "agent-os/token", id: asked[0] ?? "", token: timedToken("first") });
  await ask(user, "요청");
  await waitFor(() => {
    expect(seen).toHaveLength(1);
  });

  // 요청이 나간 사이에 돌아온 신호가 물음 하나를 시작했고 사이트는 아직 답하지 않았다.
  showDocument();
  await waitFor(() => {
    expect(asked).toHaveLength(2);
  });
  reject.open();
  await advance(100);

  // 401 뒤의 새 물음은 앞선 물음이 끝나기 전에는 통로에 나가지 않는다.
  expect(asked).toHaveLength(2);
  post({ type: "agent-os/token", id: asked[1] ?? "", token: timedToken("early") });
  await waitFor(() => {
    expect(asked).toHaveLength(3);
  });
  const late = timedToken("late");
  post({ type: "agent-os/token", id: asked[2] ?? "", token: late });

  await findOutput("도착 예정입니다.");
  expect(seen).toHaveLength(2);
  expect(seen[1]?.authorization).toBe(`Bearer ${late}`);
});

// --- 돌아온 신호가 주체를 바꿀 때 ---

test("응답이 오는 도중에 돌아온 신호로 주체가 바뀌면 스트림을 끊고 늦게 온 이벤트가 화면에 서지 않는다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  const hold = gate();
  const firstRequest = spyRequests();
  onStart(() =>
    stream([
      frame(0, { type: "started", run_id: "run_1" }),
      hold.wait,
      frame(1, { type: "finished", output: "앞 사람의 늦은 출력" }),
    ]),
  );
  const user = openWidget();
  await ask(user, "배송 어디쯤이에요?");
  await screen.findByText("배송 어디쯤이에요?");
  const request = firstRequest();
  expect(request.signal.aborted).toBe(false);

  site.subject = "user-2";
  showDocument();
  await waitFor(() => {
    expect(screen.queryByText("배송 어디쯤이에요?")).toBeNull();
  });
  // 열려 있던 스트림이 끊겼다. 화면만 비운 것이 아니다.
  expect(request.signal.aborted).toBe(true);
  hold.open();
  await advance(200);

  expect(screen.queryByText("앞 사람의 늦은 출력")).toBeNull();
});

test("돌아온 신호로 주체가 바뀌면 입력창에 적던 글도 비워진다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  const user = openWidget();
  await waitFor(() => {
    expect(site.ids).toHaveLength(1);
  });
  await user.type(requestBox(), "앞 사람이 적던 글");
  expect(requestBox()).toHaveProperty("value", "앞 사람이 적던 글");

  site.subject = "user-2";
  showDocument();

  await waitFor(() => {
    expect(requestBox()).toHaveProperty("value", "");
  });
});

test("돌아온 신호의 주체가 같으면 대화와 입력창의 글이 그대로 남는다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  onStart(FINISHED);
  const user = openWidget();
  await ask(user, "배송 어디쯤이에요?");
  await findOutput("도착 예정입니다.");
  await user.type(requestBox(), "적던 글");

  showDocument();
  await waitFor(() => {
    expect(site.ids).toHaveLength(2);
  });
  await advance(200);

  expect(screen.getByText("배송 어디쯤이에요?")).toBeTruthy();
  expect(requestBox()).toHaveProperty("value", "적던 글");
});

// `signed-out` 는 대화를 비운다(WidgetLogin.test.tsx). 여기는 화면이 없는 읽지 못한 답이다.
test("돌아온 신호가 받은 답이 읽지 못한 답이면 대화와 입력창은 그대로다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const asked: string[] = [];
  onTokenRequest(({ id }) => {
    asked.push(id);
    post({
      type: "agent-os/token",
      id,
      ...(asked.length === 1 ? { token: timedToken("first") } : { status: "suspended" }),
    });
  });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  onStart(FINISHED);
  const user = openWidget();
  await ask(user, "배송 어디쯤이에요?");
  await findOutput("도착 예정입니다.");
  await user.type(requestBox(), "적던 글");

  showDocument();
  await waitFor(() => {
    expect(asked).toHaveLength(2);
  });
  await advance(200);

  expect(screen.getByText("배송 어디쯤이에요?")).toBeTruthy();
  expect(requestBox()).toHaveProperty("value", "적던 글");
});

// --- 로그아웃한 것으로 보고 비우기(step-up-login 티켓 04) ---

/** 로그인 확인 표시가 든 토큰으로 질문 하나를 마치고 입력창에 글을 둔다. */
async function verifiedConversation(site: TimedSite): Promise<UserEvent> {
  site.verified = true;
  site.signedIn = true;
  const user = openWidget();
  await ask(user, "배송 어디쯤이에요?");
  await findOutput("도착 예정입니다.");
  await user.type(requestBox(), "적던 글");
  return user;
}

/** 사이트가 로그아웃한 같은 사람의 토큰을 낸다(`sub` 는 그대로이고 표시와 로그인 답이 없다). */
function logOutSameSubject(site: TimedSite): void {
  site.verified = false;
  site.signedIn = false;
}

test("로그인한 사람의 대화를 든 채 돌아왔을 때 같은 사람의 로그인하지 않은 토큰이 오면 대화와 입력창의 글과 저장을 비운다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  onStart(FINISHED);
  await verifiedConversation(site);
  await untilSaved((saved) => {
    expect(saved).toContain('"verified":true');
  });

  logOutSameSubject(site);
  showDocument();

  await waitFor(() => {
    expect(screen.queryByText("배송 어디쯤이에요?")).toBeNull();
  });
  expect(requestBox()).toHaveProperty("value", "");
  expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
});

test("표시만 빠지고 로그인한 사람이라는 답이면 대화를 비우지 않는다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  onStart(FINISHED);
  await verifiedConversation(site);

  site.verified = false;
  showDocument();
  await waitFor(() => {
    expect(site.ids).toHaveLength(2);
  });
  await advance(200);

  expect(screen.getByText("배송 어디쯤이에요?")).toBeTruthy();
  expect(requestBox()).toHaveProperty("value", "적던 글");
});

test("로그인 시간이 끝났다는 답에는 대화를 비우지 않는다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  onStart(FINISHED);
  await verifiedConversation(site);

  removeTokenListeners();
  onTokenRequest(({ id }) => {
    post({ type: "agent-os/token", id, status: "expired" });
  });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  showDocument();
  await screen.findByRole("group", { name: "로그인 시간 만료" });

  expect(screen.getByText("배송 어디쯤이에요?")).toBeTruthy();
});

test("비운 뒤에 새로 나눈 대화는 같은 토큰을 또 받아도 남는다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens(10);
  onStart(inTurn(FINISHED, second("새 대화의 답")));
  const user = await verifiedConversation(site);
  logOutSameSubject(site);
  showDocument();
  await waitFor(() => {
    expect(screen.queryByText("배송 어디쯤이에요?")).toBeNull();
  });

  await ask(user, "로그아웃 뒤의 질문");
  await findOutput("새 대화의 답");
  const asked = site.ids.length;
  showDocument();
  await waitFor(() => {
    expect(site.ids.length).toBeGreaterThan(asked);
  });
  await advance(200);

  expect(screen.getByText("로그아웃 뒤의 질문")).toBeTruthy();
});

test("'새 대화'를 누르면 로그인한 사람의 대화인지를 마지막에 받은 토큰부터 다시 센다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens(10);
  onStart(inTurn(FINISHED, second("새 대화의 답")));
  const user = await verifiedConversation(site);
  // 로그인해 있는 사람인데 사이트가 표시만 빠뜨린 토큰이 온 뒤 새 대화를 연다.
  site.verified = false;
  const asked = site.ids.length;
  showDocument();
  await waitFor(() => {
    expect(site.ids.length).toBeGreaterThan(asked);
  });
  await user.click(screen.getByRole("button", { name: "새 대화" }));
  await user.clear(requestBox());
  await ask(user, "표시 없는 새 질문");
  await findOutput("새 대화의 답");

  await untilSaved((saved) => {
    expect(saved).toContain('"verified":false');
  });
  logOutSameSubject(site);
  showDocument();
  await advance(200);

  expect(screen.getByText("표시 없는 새 질문")).toBeTruthy();
});

test("서버가 앞 대화를 찾지 못해 비운 뒤에도 로그인한 사람의 대화인지를 마지막에 받은 토큰부터 다시 센다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  onStart(inTurn(FINISHED, second("새 대화의 답")));
  onContinue(() => rejection(404));
  const user = await verifiedConversation(site);
  await user.clear(requestBox());
  // 로그인해 있는 사람인데 사이트가 표시만 빠뜨린 토큰이 온다.
  site.verified = false;
  const asked = site.ids.length;
  showDocument();
  await waitFor(() => {
    expect(site.ids.length).toBeGreaterThan(asked);
  });

  await ask(user, "둘째 질문");
  await advance(1_000);
  await findOutput("새 대화의 답");

  await untilSaved((saved) => {
    expect(saved).toContain('"verified":false');
  });
});

test("구독이 두 번 404 라 비운 뒤에도 로그인한 사람의 대화인지를 마지막에 받은 토큰부터 다시 센다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  onStart(inTurn(FINISHED, second("새 대화의 답")));
  // 결말 없이 끝나는 스트림이라 위젯이 다시 붙고, 붙지 못해 대화를 비운다.
  onContinue(() => items({ type: "started", run_id: "run_2" }));
  onSubscribe(() => rejection(404));
  const user = await verifiedConversation(site);
  await user.clear(requestBox());
  site.verified = false;
  const asked = site.ids.length;
  showDocument();
  await waitFor(() => {
    expect(site.ids.length).toBeGreaterThan(asked);
  });
  await ask(user, "둘째 질문");
  await advance(1_000);
  await advance(1_000);
  await screen.findByText("이전 대화를 이어 갈 수 없어 새 대화로 시작합니다.");

  await ask(user, "셋째 질문");
  await findOutput("새 대화의 답");

  await untilSaved((saved) => {
    expect(saved).toContain('"verified":false');
  });
});

test("질문을 보내려 받은 토큰이 로그아웃한 것이면 앞 대화를 비우고 그 질문을 새 대화로 보낸다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens(10);
  const starts = onStart(inTurn(FINISHED, second("새 대화의 답")));
  const continued = onContinue(second("이어 간 답"));
  const user = await verifiedConversation(site);
  await user.clear(requestBox());

  logOutSameSubject(site);
  await ask(user, "로그아웃 뒤의 질문");

  await findOutput("새 대화의 답");
  expect(starts.map((request) => request.body)).toEqual([
    { agent: "order-helper", request: "배송 어디쯤이에요?" },
    { agent: "order-helper", request: "로그아웃 뒤의 질문" },
  ]);
  expect(continued).toHaveLength(0);
  expect(screen.queryByText("배송 어디쯤이에요?")).toBeNull();
});

test("승인의 결정을 보내려 받은 토큰이 로그아웃한 것이면 결정을 보내지 않고 대화를 비운다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens(10);
  site.verified = true;
  site.signedIn = true;
  onStart(() =>
    stream([
      frame(0, { type: "started", run_id: "run_1" }),
      frame(1, { type: "paused", tool: "payments.refund", args: { order: "ORD-1" } }),
    ]),
  );
  const decisions = onDecide(second("환불했습니다."));
  const user = openWidget();
  await ask(user, "우산 값 환불해 주세요");
  const card = await screen.findByRole("group", { name: "승인 묻기" });

  logOutSameSubject(site);
  await user.click(within(card).getByRole("button", { name: "승인" }));

  await waitFor(() => {
    expect(screen.queryByText("우산 값 환불해 주세요")).toBeNull();
  });
  expect(decisions).toHaveLength(0);
});

test("다른 에이전트의 저장한 대화는 로그아웃한 사람의 것만 지운다. 화면에 대화가 없는 위젯에서도 같다", async () => {
  const before = savedConversation({ sub: SUBJECT, verified: false });
  const others = savedConversation({ sub: "user-2", verified: true });
  sessionStorage.setItem(
    storageKeyOf("refund-helper"),
    savedConversation({ sub: SUBJECT, verified: true }),
  );
  sessionStorage.setItem(storageKeyOf("faq-helper"), before);
  sessionStorage.setItem(storageKeyOf("other-helper"), others);
  sessionStorage.setItem("shop-cart", "3");
  serveTokens();

  openWidget();

  await waitFor(() => {
    expect(sessionStorage.getItem(storageKeyOf("refund-helper"))).toBeNull();
  });
  expect(sessionStorage.getItem(storageKeyOf("faq-helper"))).toBe(before);
  expect(sessionStorage.getItem(storageKeyOf("other-helper"))).toBe(others);
  expect(sessionStorage.getItem("shop-cart")).toBe("3");
});

test("로그인한 사람의 토큰이면 다른 에이전트의 대화를 지우지 않는다", async () => {
  const mine = savedConversation({ sub: SUBJECT, verified: true });
  sessionStorage.setItem(storageKeyOf("refund-helper"), mine);
  const site = serveTimedTokens();
  site.signedIn = true;

  openWidget();
  await waitFor(() => {
    expect(site.ids).toHaveLength(1);
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });

  expect(sessionStorage.getItem(storageKeyOf("refund-helper"))).toBe(mine);
});
