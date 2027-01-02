// iframe 위젯이 받은 토큰을 끝나기 전까지 다시 쓰고, 뜰 때와 다른 창에서 돌아왔을 때 다시 묻는지를 본다(widget-login-state 티켓
// 02, 명세 "토큰을 다시 쓰는 규칙"과 "묻는 때가 겹칠 때와 401"). 보는 것은 토큰 통로로 오간 것(물은 횟수), 최종 사용자 경로에
// 실린 토큰, 화면에 선 글이다. 가짜는 HTTP(MSW)와 부모 창(testing/site.ts)뿐이고, 시간은 가짜 시계가 돌린다.

import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http } from "msw";
import { expect, test, vi } from "vitest";
import {
  api,
  frame,
  gate,
  items,
  limited,
  network,
  rejection,
  stream,
  writing,
} from "../../testing/network";
import {
  focusWindow,
  hideDocument,
  showDocument,
  showFirstPage,
  showRevivedPage,
} from "../../testing/signals";
import {
  ISSUER,
  logIn,
  MEMBER,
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
  countdown,
  FINISHED,
  findOutput,
  inTurn,
  onContinue,
  openSiteWidget,
  shownRequests,
  onDecide,
  onStart,
  onSubscribe,
  openWidget,
  requestBox,
  savedConversation,
  sendButton,
  reload,
  spyRequests,
  STORAGE_KEY,
  storageKeyOf,
  untilSaved,
  type Seen,
} from "../../testing/widget";

const NOT_RECEIVED = "로그인 정보를 받지 못했습니다.";

function second(output: string): () => Response {
  return () =>
    items({ type: "started", run_id: "run_1" }, { type: "finished", output, stopped: null });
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
      frame(1, { type: "finished", output: "끝난 토큰으로도 이어진 출력", stopped: null }),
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
      frame(1, { type: "finished", output: "앞 사람의 늦은 출력", stopped: null }),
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
  await untilSaved((saved) => {
    expect(saved).toBeNull();
  });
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

// --- 로그인해서 주체가 바뀔 때의 대화 넘겨받기(step-up-login 티켓 05) ---

const CUT_ANSWER = "로그인하면서 받던 답이 끊겼습니다.";
const CUT_ADVICE = "질문은 이미 처리됐을 수 있습니다. 필요할 때만 다시 보내 주세요.";
const UNFINISHED = "실행을 끝내지 못했습니다.";
const NO_MORE_DECISIONS = "이 승인 묻기는 더 이상 받을 수 없습니다.";

/** 로그인하지 않은 채 질문 하나를 마치고 입력창에 글을 둔다. */
async function anonymousConversation(): Promise<UserEvent> {
  const user = openWidget();
  await ask(user, "배송 어디쯤이에요?");
  await findOutput("도착 예정입니다.");
  await user.type(requestBox(), "적던 글");
  return user;
}

/** 다른 창에서 로그인하고 위젯으로 돌아온다. */
function returnLoggedIn(site: TimedSite): void {
  logIn(site);
  showDocument();
}

async function untilTakenOver(): Promise<void> {
  await untilSaved((saved) => {
    expect(saved).toContain(`"sub":"${MEMBER}"`);
    expect(saved).toContain('"verified":true');
  });
}

test("로그인해서 sub 가 바뀌고 토큰에 로그인 확인 표시와 익명 주체가 있으면 대화와 적던 글이 남고 다음 질문이 앞 대화를 잇는다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  onStart(FINISHED);
  const continued = onContinue(second("이어 간 답"));
  const user = await anonymousConversation();

  returnLoggedIn(site);
  await untilTakenOver();

  expect(screen.getByText("배송 어디쯤이에요?")).toBeTruthy();
  expect(requestBox()).toHaveProperty("value", "적던 글");
  await user.clear(requestBox());
  await ask(user, "둘째");
  await findOutput("이어 간 답");
  expect(continued.map((request) => request.url)).toEqual([
    `${location.origin}/end-user/runs/run_1/continuation`,
  ]);
  expect(bearers(continued)).toEqual([bearer(site, 1)]);
});

test("화면에 대화가 없어도 로그인하기 전에 적던 글이 남는다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  const user = openWidget();
  await waitFor(() => {
    expect(site.ids).toHaveLength(1);
  });
  await user.type(requestBox(), "적던 글");

  returnLoggedIn(site);
  await waitFor(() => {
    expect(site.ids).toHaveLength(2);
  });
  await advance(200);

  expect(requestBox()).toHaveProperty("value", "적던 글");
});

for (const { name, change } of [
  {
    name: "로그인 확인 표시가 없으면",
    change: (site: TimedSite) => {
      site.verified = false;
    },
  },
  {
    name: "anonymous_sub 가 든 대화의 sub 와 다르면",
    change: (site: TimedSite) => {
      site.anonymousSub = "someone-else";
    },
  },
]) {
  test(`주체가 바뀌었는데 ${name} 대화와 적던 글을 비운다`, async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const site = serveTimedTokens();
    onStart(FINISHED);
    await anonymousConversation();

    logIn(site);
    change(site);
    showDocument();

    await waitFor(() => {
      expect(screen.queryByText("배송 어디쯤이에요?")).toBeNull();
    });
    expect(requestBox()).toHaveProperty("value", "");
  });
}

test("발급자가 다르면 익명 주체가 같아도 대화를 비운다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  serveTimedTokens();
  onStart(FINISHED);
  await anonymousConversation();

  removeTokenListeners();
  onTokenRequest(({ id }) => {
    const token = timedToken("other", 120, MEMBER, {
      iss: "https://other.example",
      login_verified: true,
      anonymous_sub: SUBJECT,
    });
    post({ type: "agent-os/token", id, token, signedIn: true });
  });
  showDocument();

  await waitFor(() => {
    expect(screen.queryByText("배송 어디쯤이에요?")).toBeNull();
  });
});

test("로그인한 사람의 대화는 다른 사람의 토큰에 적힌 익명 주체가 그 사람을 가리켜도 넘겨받지 않고 비운다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  onStart(FINISHED);
  await verifiedConversation(site);

  logIn(site, "member-2");
  showDocument();

  await waitFor(() => {
    expect(screen.queryByText("배송 어디쯤이에요?")).toBeNull();
  });
});

/** 끝난 첫 교환(run_1) 뒤, 도구 하나를 부르고 결말 없이 붙들린 둘째 교환(run_2)을 시작한다. */
async function receivingAnswer(hold: ReturnType<typeof gate>): Promise<UserEvent> {
  onStart(FINISHED);
  const user = openWidget();
  await ask(user, "첫째");
  await findOutput("도착 예정입니다.");
  onContinue(() =>
    stream([
      frame(0, { type: "started", run_id: "run_2" }),
      frame(1, { type: "progress", tool: "orders.cancel", ok: true }),
      hold.wait,
      frame(2, { type: "finished", output: "늦게 온 답", stopped: null }),
    ]),
  );
  await ask(user, "취소해 줘");
  await screen.findByText("orders.cancel");
  return user;
}

test("답을 받는 사이에 로그인하면 연결을 끊고 끊은 답의 알림으로 닫으며, 늦게 온 답은 그리지 않고 '다시 보내기'는 앞 대화를 잇는다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  const hold = gate();
  const user = await receivingAnswer(hold);
  const continued = onContinue(() =>
    items(
      { type: "started", run_id: "run_3" },
      { type: "finished", output: "다시 받은 답", stopped: null },
    ),
  );

  returnLoggedIn(site);

  await screen.findByText(CUT_ANSWER);
  expect(screen.getByText(CUT_ADVICE)).toBeTruthy();
  hold.open();
  await advance(200);
  expect(screen.queryByText("늦게 온 답")).toBeNull();

  await user.click(screen.getByRole("button", { name: "다시 보내기" }));
  await findOutput("다시 받은 답");
  expect(continued.map((request) => request.url)).toEqual([
    `${location.origin}/end-user/runs/run_1/continuation`,
  ]);
  expect(screen.getAllByText("취소해 줘")).toHaveLength(2);
});

test("로그인하면서 끊은 답의 알림은 새로 고쳐도 같고 저절로 다시 보내지 않는다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  const hold = gate();
  await receivingAnswer(hold);
  returnLoggedIn(site);
  await screen.findByText(CUT_ANSWER);
  await untilSaved((saved) => {
    expect(saved).toContain('"login":"cut"');
  });

  reload();

  await screen.findByText(CUT_ANSWER);
  expect(screen.getByRole("button", { name: "다시 보내기" })).toBeTruthy();
  // 구독이나 질문을 저절로 다시 보내면 처리하지 않은 요청이 되어 시험이 빨개진다.
  await advance(60_000);
});

test("실행이 시작됐다는 항목이 오기 전에 로그인해 끊은 교환은 화면에 남고 새로 고치면 사라진다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  onStart(FINISHED);
  const user = openWidget();
  await ask(user, "첫째");
  await findOutput("도착 예정입니다.");
  const never = gate();
  onContinue(() => stream([never.wait]));
  await ask(user, "둘째");
  await screen.findByRole("progressbar", { name: "요청을 처리하고 있습니다." });

  returnLoggedIn(site);

  await screen.findByText(CUT_ANSWER);
  expect(screen.getByText("둘째")).toBeTruthy();
  await untilTakenOver();
  reload();
  await findOutput("도착 예정입니다.");
  expect(screen.queryByText("둘째")).toBeNull();
});

/** 승인을 기다리는 교환을 만든다. `called` 면 묻기 전에 도구 하나를 부른 뒤다. */
async function waitingForApproval({ called }: { readonly called: boolean }): Promise<UserEvent> {
  onStart(() =>
    items(
      { type: "started", run_id: "run_1" },
      ...(called ? [{ type: "progress" as const, tool: "orders.lookup", ok: true }] : []),
      { type: "paused", tool: "payments.refund", args: { order: "ORD-1" } },
    ),
  );
  const user = openWidget();
  await ask(user, "우산 값 환불해 주세요");
  await screen.findByRole("group", { name: "승인 묻기" });
  return user;
}

for (const { name, called, notice } of [
  { name: "도구를 부른 적이 없으면 '실행을 끝내지 못했습니다'", called: false, notice: UNFINISHED },
  { name: "도구를 부른 적이 있으면 끊은 답의 알림", called: true, notice: CUT_ANSWER },
]) {
  test(`승인을 기다리던 교환은 ${name}으로 닫고, 승인 단추가 사라지며, 새로 고쳐도 같다`, async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const site = serveTimedTokens();
    await waitingForApproval({ called });

    returnLoggedIn(site);

    await screen.findByText(notice);
    expect(screen.getByText(NO_MORE_DECISIONS)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "승인" })).toBeNull();
    expect(screen.queryByRole("button", { name: "거부" })).toBeNull();
    expect(screen.getByText("payments.refund")).toBeTruthy();
    await untilTakenOver();

    reload();

    await screen.findByText(notice);
    expect(screen.getByText(NO_MORE_DECISIONS)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "승인" })).toBeNull();
  });
}

/** 대화 안의 글. 숨긴 읽기 영역의 같은 글과 가른다. */
function drawn(text: string): HTMLElement | null {
  return within(screen.getByRole("region", { name: "대화" })).queryByText(text, {
    selector: "ol p",
  });
}

test("답을 받던 중에 로그인해 끊으면 쓰던 글은 지우고 굳은 글과 도구 줄과 알림을 남긴다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  const hold = gate();
  onStart(() =>
    stream([
      frame(0, { type: "started", run_id: "run_1" }),
      frame(1, { type: "calling", tools: ["orders.cancel"], interim_text: "취소해 보겠습니다." }),
      frame(2, { type: "progress", tool: "orders.cancel", ok: true }),
      writing("start", "쓰던 글입니다."),
      hold.wait,
    ]),
  );
  const user = openWidget();
  await ask(user, "취소해 줘");
  await waitFor(() => {
    expect(drawn("쓰던 글입니다.")).toBeTruthy();
  });

  returnLoggedIn(site);

  await screen.findByText(CUT_ANSWER);
  expect(drawn("쓰던 글입니다.")).toBeNull();
  expect(drawn("취소해 보겠습니다.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "도구 1개를 불렀습니다" })).toBeTruthy();
  hold.open();
});

test("승인을 기다리던 교환에 굳은 글만 있고 도구 줄이 없으면 로그인해도 끊은 답이 아니고 글은 남는다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  onStart(() =>
    items(
      { type: "started", run_id: "run_1" },
      { type: "written", text: "환불하겠습니다." },
      { type: "paused", tool: "payments.refund", args: { order: "ORD-1" } },
    ),
  );
  const user = openWidget();
  await ask(user, "우산 값 환불해 주세요");
  await screen.findByRole("group", { name: "승인 묻기" });

  returnLoggedIn(site);

  await screen.findByText(UNFINISHED);
  expect(screen.queryByText(CUT_ANSWER)).toBeNull();
  expect(drawn("환불하겠습니다.")).toBeTruthy();
});

test("결정을 보내려고 받은 토큰이 로그인한 것이면 결정을 보내지 않고 승인을 기다리던 교환을 닫는다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens(10);
  const decisions = onDecide(second("환불했습니다."));
  const user = await waitingForApproval({ called: false });

  logIn(site);
  await user.click(screen.getByRole("button", { name: "승인" }));

  await screen.findByText(UNFINISHED);
  expect(screen.getByText(NO_MORE_DECISIONS)).toBeTruthy();
  expect(decisions).toHaveLength(0);
});

test("결정을 보낸 뒤 답을 받기 전에 로그인하면 도구를 부르지 않았어도 끊은 답이다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  const hold = gate();
  const decisions = onDecide(() => stream([hold.wait]));
  const user = await waitingForApproval({ called: false });
  await user.click(screen.getByRole("button", { name: "승인" }));
  await waitFor(() => {
    expect(decisions).toHaveLength(1);
  });

  returnLoggedIn(site);

  await screen.findByText(CUT_ANSWER);
  expect(screen.getByText(NO_MORE_DECISIONS)).toBeTruthy();
});

test("질문을 보내려고 받은 토큰이 로그인한 것이면 대화를 남기고 그 질문을 앞 대화의 이어 가기로 보낸다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens(10);
  const starts = onStart(FINISHED);
  const continued = onContinue(second("이어 간 답"));
  const user = await anonymousConversation();
  await user.clear(requestBox());

  logIn(site);
  await ask(user, "둘째");

  await findOutput("이어 간 답");
  expect(starts).toHaveLength(1);
  expect(continued.map((request) => request.url)).toEqual([
    `${location.origin}/end-user/runs/run_1/continuation`,
  ]);
  expect(screen.getByText("배송 어디쯤이에요?")).toBeTruthy();
  expect(screen.queryByText(CUT_ANSWER)).toBeNull();
  await untilTakenOver();
});

test("서버가 넘겨받은 대화를 찾지 못하면 1초 뒤 한 번 더 해 보고 새 대화로 시작한다는 알림과 함께 보낸다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  const starts = onStart(inTurn(FINISHED, second("새 대화의 답")));
  const continued = onContinue(() => rejection(404));
  const user = await anonymousConversation();
  returnLoggedIn(site);
  await untilTakenOver();
  await user.clear(requestBox());

  await ask(user, "둘째");
  await advance(1_000);

  await findOutput("새 대화의 답");
  expect(screen.getByText("이전 대화를 이어 갈 수 없어 새 대화로 시작합니다.")).toBeTruthy();
  expect(continued).toHaveLength(2);
  expect(starts).toHaveLength(2);
});

test("한도에 걸려 기다리던 중에 로그인하면 대화를 남기고 기다림을 푼다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  onStart(FINISHED);
  onContinue(() => limited("principal_rate", "60"));
  const user = await anonymousConversation();
  await user.clear(requestBox());
  await ask(user, "둘째");
  await waitFor(() => {
    expect(countdown()).not.toBeNull();
  });

  returnLoggedIn(site);

  await waitFor(() => {
    expect(countdown()).toBeNull();
  });
  expect(screen.getByText("배송 어디쯤이에요?")).toBeTruthy();
  await waitFor(() => {
    expect(sendButton()).toHaveProperty("disabled", false);
  });
});

// --- 넘겨받지 못할 때 걸린 질문(step-up-login 티켓 07) ---

const RESENT_LINE = "로그인한 뒤 질문을 다시 보냈습니다";
const RESTARTED = "이전 대화를 이어 갈 수 없어 새 대화로 시작합니다.";

/** 로그인할 수 있는 사이트에서 끝난 질문 하나 뒤에 걸린 질문을 두고 입력창에 글을 둔다. */
async function pendingQuestion(): Promise<{
  readonly user: UserEvent;
  readonly starts: readonly Seen[];
}> {
  const starts = onStart(inTurn(FINISHED, second("새 대화의 답")));
  onContinue(() =>
    items(
      { type: "started", run_id: "run_7" },
      { type: "failed", message: "고정 문구", run_id: "run_7", cause: "login_required" },
    ),
  );
  const user = await openSiteWidget();
  await ask(user, "첫째");
  await findOutput("도착 예정입니다.");
  await ask(user, "적립금은?");
  await screen.findByRole("group", { name: "로그인이 필요한 질문 안내" });
  await user.type(requestBox(), "적던 글");
  return { user, starts };
}

for (const { name, anonymousSub } of [
  { name: "anonymous_sub 를 적지 않았으면", anonymousSub: null },
  { name: "anonymous_sub 가 든 대화의 sub 와 다르면", anonymousSub: "someone-else" },
]) {
  test(`주체가 바뀌었는데 ${name} 대화와 적던 글을 비우고 걸린 질문만 새 대화의 첫 질문으로 보낸다`, async () => {
    const site = serveTimedTokens();
    const { starts } = await pendingQuestion();

    logIn(site);
    site.anonymousSub = anonymousSub;
    showDocument();

    await findOutput("새 대화의 답");
    expect(shownRequests()).toEqual(["적립금은?"]);
    expect(starts.map((request) => request.body)).toEqual([
      { agent: "order-helper", request: "첫째" },
      { agent: "order-helper", request: "적립금은?" },
    ]);
    expect(screen.getByText(RESENT_LINE, { selector: "li span" })).toBeTruthy();
    expect(screen.queryByText(RESTARTED)).toBeNull();
    expect(requestBox()).toHaveProperty("value", "");
  });
}

test("발급자가 다른 토큰이면 대화를 지우고 걸린 질문도 보내지 않는다", async () => {
  serveTimedTokens();
  const { starts } = await pendingQuestion();

  removeTokenListeners();
  onTokenRequest(({ id }) => {
    const token = timedToken("other", 120, MEMBER, {
      iss: "https://other.example",
      login_verified: true,
    });
    post({ type: "agent-os/token", id, token, signedIn: true });
  });
  showDocument();

  await waitFor(() => {
    expect(screen.queryByText("적립금은?")).toBeNull();
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(starts).toHaveLength(1);
});

test("로그인 확인 표시가 없는 다른 사람의 토큰이면 걸린 질문을 보내지 않고 개발자 도구에 한 줄을 남긴다", async () => {
  const errors: string[] = [];
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    errors.push(args.map(String).join(" "));
  });
  const site = serveTimedTokens();
  const { starts } = await pendingQuestion();

  logIn(site);
  site.verified = false;
  showDocument();

  await waitFor(() => {
    expect(screen.queryByText("적립금은?")).toBeNull();
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(starts).toHaveLength(1);
  expect(errors.filter((error) => error.includes("login_verified"))).toHaveLength(1);
});

test("로그인하면 sub 가 그대로인 사이트는 anonymous_sub 없이도 대화를 남기고 걸린 질문을 그 자리에서 다시 보낸다", async () => {
  const site = serveTimedTokens();
  const starts = onStart(FINISHED);
  const continued = onContinue(
    inTurn(
      () =>
        items(
          { type: "started", run_id: "run_7" },
          { type: "failed", message: "고정 문구", run_id: "run_7", cause: "login_required" },
        ),
      second("이어 간 답"),
    ),
  );
  const user = await openSiteWidget();
  await ask(user, "첫째");
  await findOutput("도착 예정입니다.");
  await ask(user, "적립금은?");
  await screen.findByRole("group", { name: "로그인이 필요한 질문 안내" });

  site.verified = true;
  site.signedIn = true;
  showDocument();

  await findOutput("이어 간 답");
  expect(shownRequests()).toEqual(["첫째", "적립금은?"]);
  expect(starts).toHaveLength(1);
  expect(continued.at(-1)?.url).toBe(`${location.origin}/end-user/runs/run_1/continuation`);
});

/** 걸린 질문이 든 저장. 주인은 `sub` 이고 로그인한 사람의 대화인지는 `verified` 다. */
function savedPending({
  sub,
  verified,
}: {
  readonly sub: string;
  readonly verified: boolean;
}): string {
  return JSON.stringify({
    version: 3,
    bundle: { iss: ISSUER, sub },
    verified,
    exchanges: [
      {
        request: "적립금은?",
        runId: "run_7",
        steps: [],
        outcome: { kind: "failed", cause: "login_required", runId: "run_7" },
        login: "waiting",
      },
    ],
    continueFrom: null,
    reattach: null,
  });
}

/** `member` 로 로그인한 사람의 토큰이고, `anonymous_sub` 는 `from` 이다. */
function logInFrom(site: TimedSite, member: string, from: string): void {
  logIn(site, member);
  site.anonymousSub = from;
}

test("로그인한 사람의 대화는 다른 사람의 토큰에 적힌 anonymous_sub 가 그 사람을 가리켜도 걸린 질문을 보내지 않는다", async () => {
  sessionStorage.setItem(STORAGE_KEY, savedPending({ sub: MEMBER, verified: true }));
  const site = serveTimedTokens();
  logInFrom(site, "member-2", MEMBER);
  const starts = onStart(FINISHED);

  await openSiteWidget();
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 100));
  });

  expect(screen.queryByText("적립금은?")).toBeNull();
  expect(starts).toHaveLength(0);
});

test("다른 위젯이 넘겨받아 로그인한 사람의 것이 된 대화를 그 다음 사람이 열어도 걸린 질문을 보내지 않는다", async () => {
  sessionStorage.setItem(STORAGE_KEY, savedPending({ sub: SUBJECT, verified: false }));
  const site = serveTimedTokens();
  logIn(site);
  openWidget("agent=refund-helper");
  await waitFor(() => {
    expect(sessionStorage.getItem(STORAGE_KEY)).toContain('"verified":true');
  });
  cleanup();

  logInFrom(site, "member-2", MEMBER);
  const starts = onStart(FINISHED);
  await openSiteWidget();
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 100));
  });

  expect(screen.queryByText("적립금은?")).toBeNull();
  expect(starts).toHaveLength(0);
});

test("넘겨받지 못하는 로그인이어도 다른 페이지가 저장을 바꿨으면 걸린 질문을 보내지 않고 저장한 대화를 그린다", async () => {
  const site = serveTimedTokens();
  const { starts } = await pendingQuestion();
  const other = JSON.stringify({
    version: 3,
    bundle: { iss: ISSUER, sub: MEMBER },
    verified: true,
    exchanges: [
      {
        request: "적립금은?",
        runId: "run_9",
        steps: [],
        outcome: { kind: "finished", output: "다른 페이지의 답" },
      },
    ],
    continueFrom: "run_9",
    reattach: null,
  });
  sessionStorage.setItem(STORAGE_KEY, other);

  logIn(site);
  site.anonymousSub = null;
  showDocument();

  await findOutput("다른 페이지의 답");
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 80));
  });
  expect(starts).toHaveLength(1);
});
