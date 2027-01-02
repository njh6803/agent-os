// iframe 위젯의 대화(web-widget 티켓 05). 최종 사용자가 요청을 보내면 위젯이 부모 창에서 토큰을 받아 최종 사용자
// 경로로 실행을 일으키고, 도는 동안 부르는 도구를 보이고, 출력을 받아 이어 가는지를 화면에 보이는 글과 역할로 본다.
// 가짜는 HTTP(MSW)와 부모 창(testing/site.ts)뿐이다.

import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { gate, items, KEEPALIVE, frame, rejection, stream, writing } from "../../testing/network";
import { DEFAULT_VALUES, seedValues } from "../../testing/runtime";
import { onTokenRequest, post, serveTokens, siteToken } from "../../testing/site";
import {
  ask,
  FINISHED,
  findOutput,
  onContinue,
  onStart,
  openWidget,
  requestBox,
  sendButton,
  spyRequests,
} from "../../testing/widget";

// --- 토큰 ---

test("보내면 부모 창에 새 id 의 토큰 요청을 대상 출처 * 로 보내고, 받은 토큰을 Authorization 으로 실어 자기 출처의 /end-user/runs 로 시작한다", async () => {
  const posted = vi.spyOn(window, "postMessage");
  const ids = serveTokens(siteToken("token-a"));
  const seen = onStart(FINISHED);
  const user = openWidget();

  await ask(user, "배송 어디쯤이에요?");

  await findOutput("도착 예정입니다.");
  // 첫 물음은 뜰 때의 것이고, 이 토큰은 끝을 읽을 수 없어 쓰이지 않으므로 질문이 새로 묻는다.
  expect(ids).toHaveLength(2);
  expect(posted).toHaveBeenCalledWith({ type: "agent-os/token-request", id: ids[1] }, "*");
  expect(seen).toEqual([
    {
      url: `${location.origin}/end-user/runs`,
      authorization: `Bearer ${siteToken("token-a")}`,
      body: { agent: "order-helper", request: "배송 어디쯤이에요?" },
    },
  ]);
});

test("끝을 읽을 수 없는 토큰은 한 번만 쓰여 요청마다 새로 묻고 그때 받은 토큰을 싣는다", async () => {
  const ids: string[] = [];
  onTokenRequest(({ id }) => {
    ids.push(id);
    post({ type: "agent-os/token", id, token: siteToken(`token-${String(ids.length)}`) });
  });
  const started = onStart(FINISHED);
  const continued = onContinue(FINISHED);
  const user = openWidget();

  await ask(user, "첫 요청");
  await findOutput("도착 예정입니다.");
  await ask(user, "둘째 요청");
  await waitFor(() => {
    expect(continued).toHaveLength(1);
  });

  // 첫 토큰은 뜰 때의 물음이 받았고 쓰이지 않는다. 요청마다 새로 묻는다.
  expect(new Set(ids).size).toBe(3);
  expect(started[0]?.authorization).toBe(`Bearer ${siteToken("token-2")}`);
  expect(continued[0]?.authorization).toBe(`Bearer ${siteToken("token-3")}`);
});

test("부모가 아닌 창, 허용 밖 출처, 다른 id 의 답은 버리고 맞는 답의 토큰으로 보낸다", async () => {
  // 같은 페이지의 다른 iframe 이 보낸 것처럼 꾸민다.
  const frameElement = document.body.appendChild(document.createElement("iframe"));
  onTokenRequest(({ id }) => {
    post(
      { type: "agent-os/token", id, token: siteToken("from-other-window") },
      { source: frameElement.contentWindow },
    );
    post(
      { type: "agent-os/token", id, token: siteToken("from-other-origin") },
      { origin: "https://evil.example" },
    );
    post({ type: "agent-os/token", id: `${id}-x`, token: siteToken("for-other-request") });
    post({ type: "agent-os/token", id, token: siteToken("right") });
  });
  const seen = onStart(FINISHED);
  const user = openWidget();

  await ask(user, "요청");

  await findOutput("도착 예정입니다.");
  expect(seen.map((request) => request.authorization)).toEqual([`Bearer ${siteToken("right")}`]);
});

test("허용 출처가 비면 부모의 답을 모두 버린다", async () => {
  seedValues(new URL(window.location.origin), { ...DEFAULT_VALUES, allowedOrigins: [] });
  vi.useFakeTimers({ shouldAdvanceTime: true });
  serveTokens();
  const user = openWidget();

  await ask(user, "요청");
  await act(async () => {
    await vi.advanceTimersByTimeAsync(10_000);
  });

  expect((await screen.findByRole("alert")).textContent).toContain(
    "로그인 정보를 받지 못했습니다.",
  );
});

for (const [label, answer] of [
  ["토큰이 null 이면(거부)", null],
  ["토큰이 문자열이 아니면", 42],
] as const) {
  test(`${label} 요청을 보내지 않고 버튼 없는 위험 알림 "로그인 정보를 받지 못했습니다."를 보인다`, async () => {
    onTokenRequest(({ id }) => {
      post({ type: "agent-os/token", id, token: answer });
    });
    const user = openWidget();

    await ask(user, "요청");

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("로그인 정보를 받지 못했습니다.");
    expect(alert.textContent).toContain("페이지를 새로 고쳐 주세요.");
    expect(within(alert).queryByRole("button")).toBeNull();
  });
}

test("10초 안에 답이 없으면 요청을 보내지 않고 같은 알림을 보인다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  onTokenRequest(() => {});
  const user = openWidget();

  // 질문은 뜰 때 시작한 물음의 답을 함께 기다려, 10초는 뜰 때부터 센다.
  await ask(user, "요청");
  await act(async () => {
    await vi.advanceTimersByTimeAsync(9_000);
  });
  expect(screen.queryByRole("alert")).toBeNull();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1_100);
  });

  expect((await screen.findByRole("alert")).textContent).toContain(
    "로그인 정보를 받지 못했습니다.",
  );
});

test("요청의 id 를 만들지 못하면(보안 맥락 밖이라 crypto.randomUUID 가 없을 때) 요청을 보내지 않고 같은 알림을 보인다", async () => {
  serveTokens();
  vi.spyOn(crypto, "randomUUID").mockImplementation(() => {
    throw new TypeError("crypto.randomUUID is not a function");
  });
  const user = openWidget();

  await ask(user, "요청");

  expect((await screen.findByRole("alert")).textContent).toContain(
    "로그인 정보를 받지 못했습니다.",
  );
});

test("서버의 401 도 버튼 없는 같은 알림이다", async () => {
  serveTokens();
  onStart(() => rejection(401));
  const user = openWidget();

  await ask(user, "요청");

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("로그인 정보를 받지 못했습니다.");
  expect(within(alert).queryByRole("button")).toBeNull();
});

// --- 보내기 ---

test("Enter 는 보내고 Shift+Enter 는 줄을 바꾸며, 한글을 조합하는 중의 Enter 는 보내지 않는다", async () => {
  serveTokens();
  const seen = onStart(FINISHED);
  const user = openWidget();

  await user.type(requestBox(), "첫 줄{Shift>}{Enter}{/Shift}둘째 줄");
  expect(requestBox()).toHaveProperty("value", "첫 줄\n둘째 줄");
  fireEvent.keyDown(requestBox(), { key: "Enter", isComposing: true });
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(seen).toEqual([]);

  await user.keyboard("{Enter}");

  await findOutput("도착 예정입니다.");
  expect(seen.map((request) => request.body)).toEqual([
    { agent: "order-helper", request: "첫 줄\n둘째 줄" },
  ]);
  expect(requestBox()).toHaveProperty("value", "");
});

test("보내기는 입력이 비었거나 앞뒤 공백만 있을 때 막힌다", async () => {
  const user = openWidget();

  expect(sendButton()).toHaveProperty("disabled", true);
  await user.type(requestBox(), "   ");
  expect(sendButton()).toHaveProperty("disabled", true);
  await user.type(requestBox(), "가");
  expect(sendButton()).toHaveProperty("disabled", false);
});

test("보내기는 설정이 잘못됐을 때 막힌다", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  openWidget("heading=주문 도우미");

  expect(sendButton()).toHaveProperty("disabled", true);
});

test("글자 수가 상한의 90% 이상이면 센 수를, 넘으면 넘었다는 글을 입력창에 묶어 보이고 넘으면 보내기가 막힌다", async () => {
  seedValues(new URL(window.location.origin), { ...DEFAULT_VALUES, requestChars: 20 });
  const user = openWidget();

  // 코드 포인트로 센다. 이모지 하나는 UTF-16 으로 둘이지만 하나다.
  await user.click(requestBox());
  await user.paste("가".repeat(17));
  expect(requestBox().getAttribute("aria-describedby")).toBeNull();

  await user.paste("😀");
  const count = document.getElementById(requestBox().getAttribute("aria-describedby") ?? "");
  expect(count?.textContent).toBe("18 / 20");
  expect(sendButton()).toHaveProperty("disabled", false);

  await user.paste("가".repeat(3));
  const over = document.getElementById(requestBox().getAttribute("aria-describedby") ?? "");
  expect(over?.textContent).toBe("20자를 넘었습니다");
  expect(requestBox().getAttribute("aria-invalid")).toBe("true");
  expect(sendButton()).toHaveProperty("disabled", true);
});

test("센 수와 상한은 천 단위로 끊어 적는다", async () => {
  const user = openWidget();

  await user.click(requestBox());
  await user.paste("a".repeat(19_850));

  expect(screen.getByText("19,850 / 20,000")).toBeTruthy();
});

// --- 진행 ---

test("calling 이 오면 줄의 첫 도구를 '부르는 중'으로 보이고, progress 가 같은 이름의 첫 것을 빼며, 줄이 비면 고정 문구다", async () => {
  serveTokens();
  const gates = [gate(), gate(), gate(), gate()];
  onStart(() =>
    stream([
      frame(0, { type: "started", run_id: "run_1" }),
      gates[0]?.wait ?? "",
      frame(1, { type: "calling", tools: ["orders.lookup", "shipping.track"], interim_text: null }),
      gates[1]?.wait ?? "",
      frame(2, { type: "progress", tool: "orders.lookup", ok: true }),
      gates[2]?.wait ?? "",
      frame(3, { type: "progress", tool: "shipping.track", ok: false }),
      gates[3]?.wait ?? "",
      frame(4, { type: "finished", output: "끝", stopped: null }),
    ]),
  );
  const user = openWidget();

  await ask(user, "요청");
  await screen.findByRole("progressbar", { name: "요청을 처리하고 있습니다." });
  gates[0]?.open();
  await screen.findByRole("progressbar", { name: "orders.lookup 부르는 중" });
  gates[1]?.open();
  await screen.findByRole("progressbar", { name: "shipping.track 부르는 중" });
  const tools = screen.getByRole("list", { name: "부른 도구" });
  expect(within(tools).getAllByRole("listitem")[0]?.textContent).toBe("orders.lookup성공");
  gates[2]?.open();
  await screen.findByRole("progressbar", { name: "요청을 처리하고 있습니다." });
  expect(screen.getByText("실패")).toBeTruthy();
  expect(sendButton()).toHaveProperty("disabled", true);
  gates[3]?.open();

  await findOutput("끝");
  expect(screen.queryByRole("progressbar")).toBeNull();
});

test("조각과 written 과 calling 의 interim_text 는 대화에 쌓이고, 결말이 오면 출력이 쓰고 있던 글의 자리에 선다", async () => {
  serveTokens();
  const gates = [gate()];
  onStart(() =>
    stream([
      frame(0, { type: "started", run_id: "run_1" }),
      writing("start", "규정을 "),
      writing("more", "찾아보겠습니다."),
      frame(1, { type: "calling", tools: ["orders.lookup"], interim_text: "중간에 한 말" }),
      frame(2, { type: "progress", tool: "orders.lookup", ok: true }),
      writing("start", "답의 조각"),
      writing("so_far", "답의 조각 전체"),
      frame(3, { type: "written", text: "쓴 글" }),
      // 앞 프레임이 모두 처리됐다는 것을 화면에서 볼 수 있게 두는 항목이다.
      frame(4, { type: "calling", tools: ["shipping.track"], interim_text: null }),
      gates[0]?.wait ?? "",
      frame(5, { type: "finished", output: "끝", stopped: null }),
    ]),
  );
  const user = openWidget();
  // 읽기 영역에 선 같은 글과 가른다.
  const drawn = (text: string) =>
    within(screen.getByRole("region", { name: "대화" })).queryByText(new RegExp(text), {
      selector: "ol p",
    });

  await ask(user, "요청");
  await screen.findByRole("progressbar", { name: "shipping.track 부르는 중" });
  expect(
    screen.getAllByRole("listitem").some((item) => item.textContent === "orders.lookup성공"),
  ).toBe(true);
  await waitFor(() => {
    expect(drawn("쓴 글")).toBeTruthy();
  });
  expect(drawn("중간에 한 말")).toBeTruthy();
  // 버린 글(처음 조각)과 바뀐 글(다시 받은 조각)은 남지 않는다.
  expect(drawn("규정을")).toBeNull();
  expect(drawn("답의 조각")).toBeNull();
  gates[0]?.open();

  await findOutput("끝");
  expect(drawn("중간에 한 말")).toBeTruthy();
  expect(drawn("쓴 글")).toBeNull();
});

test("같은 이름이 줄에 둘이면 progress 는 첫 것 하나만 빼고, 거부의 decided 는 줄을 바꾸지 않으며 그 도구는 progress(실패)로 빠진다", async () => {
  serveTokens();
  const gates = [gate(), gate()];
  onStart(() =>
    stream([
      frame(0, { type: "started", run_id: "run_1" }),
      frame(1, { type: "calling", tools: ["refunds.issue", "refunds.issue"], interim_text: null }),
      frame(2, { type: "progress", tool: "refunds.issue", ok: true }),
      frame(3, { type: "decided", decision: "deny", reason: "아니요" }),
      gates[0]?.wait ?? "",
      frame(4, { type: "progress", tool: "refunds.issue", ok: false }),
      gates[1]?.wait ?? "",
      frame(5, { type: "finished", output: "끝", stopped: null }),
    ]),
  );
  const user = openWidget();

  await ask(user, "요청");
  await waitFor(() => {
    expect(
      screen.getAllByRole("listitem").some((item) => item.textContent === "refunds.issue성공"),
    ).toBe(true);
  });
  expect(screen.getByRole("progressbar", { name: "refunds.issue 부르는 중" })).toBeTruthy();
  gates[0]?.open();
  await screen.findByRole("progressbar", { name: "요청을 처리하고 있습니다." });
  gates[1]?.open();
  await findOutput("끝");
});

test("모델 없이 부른 도구의 progress 는 줄에 없어 그냥 지나가고 이름표는 고정 문구로 남는다", async () => {
  serveTokens();
  const hold = gate();
  onStart(() =>
    stream([
      frame(0, { type: "started", run_id: "run_1" }),
      frame(1, { type: "progress", tool: "catalog.search", ok: true }),
      hold.wait,
      frame(2, { type: "finished", output: "끝", stopped: null }),
    ]),
  );
  const user = openWidget();

  await ask(user, "요청");
  await screen.findByText("catalog.search");

  expect(screen.getByRole("progressbar", { name: "요청을 처리하고 있습니다." })).toBeTruthy();
  hold.open();
  await findOutput("끝");
});

test("keepalive 와 읽지 못한 프레임은 화면을 바꾸지 않는다", async () => {
  serveTokens();
  onStart(() =>
    stream([
      frame(0, { type: "started", run_id: "run_1" }),
      KEEPALIVE,
      'data: {"type":"brand_new"}\nid: 1\n\n',
      frame(2, { type: "finished", output: "끝", stopped: null }),
    ]),
  );
  const user = openWidget();

  await ask(user, "요청");

  await findOutput("끝");
  expect(screen.queryByRole("alert")).toBeNull();
});

test("결말이 오면 도구 줄이 '도구 N개를 불렀습니다' 버튼 한 줄로 접히고 누르면 aria-expanded 와 함께 펴진다", async () => {
  serveTokens();
  onStart(() =>
    items(
      { type: "started", run_id: "run_1" },
      { type: "calling", tools: ["orders.lookup"], interim_text: null },
      { type: "progress", tool: "orders.lookup", ok: true },
      { type: "calling", tools: ["shipping.track"], interim_text: null },
      { type: "progress", tool: "shipping.track", ok: false },
      { type: "finished", output: "끝", stopped: null },
    ),
  );
  const user = openWidget();

  await ask(user, "요청");
  const summary = await screen.findByRole("button", { name: "도구 2개를 불렀습니다" });
  expect(summary.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("list", { name: "부른 도구" })).toBeNull();

  await user.click(summary);

  expect(summary.getAttribute("aria-expanded")).toBe("true");
  const rows = within(screen.getByRole("list", { name: "부른 도구" })).getAllByRole("listitem");
  expect(rows.map((row) => row.textContent)).toEqual(["orders.lookup성공", "shipping.track실패"]);
});

test("실패와 끝내지 못함의 결말에서도 도구 줄이 접히고, 도구 줄이 없는 실행에는 접힌 줄도 없다", async () => {
  serveTokens();
  let call = 0;
  onStart(() => {
    call += 1;
    return call === 1
      ? items(
          { type: "started", run_id: "run_1" },
          { type: "progress", tool: "orders.lookup", ok: true },
          { type: "unfinished" },
        )
      : items(
          { type: "started", run_id: "run_2" },
          { type: "finished", output: "끝", stopped: null },
        );
  });
  const user = openWidget();

  await ask(user, "요청");
  await screen.findByRole("button", { name: "도구 1개를 불렀습니다" });
  await user.click(screen.getByRole("button", { name: "다시 보내기" }));

  await findOutput("끝");
  expect(screen.getAllByRole("button", { name: /불렀습니다$/ })).toHaveLength(1);
});

test("출력의 HTML 조각은 요소가 되지 않고 글자로 보인다", async () => {
  serveTokens();
  const output = "첫 줄\n<b>굵게</b> **별표**";
  onStart(() =>
    items({ type: "started", run_id: "run_1" }, { type: "finished", output, stopped: null }),
  );
  const user = openWidget();

  await ask(user, "요청");

  // 마크다운 부품이 그리므로 `**별표**` 는 strong 이 되고 `<b>` 는 글자로 남는다. 출력을 감싸는 요소는 문단이 아니다.
  const wrapper = await screen.findByText(
    (_, element) =>
      element?.tagName === "DIV" &&
      element.textContent.startsWith("출력: 첫 줄") &&
      element.textContent.includes("<b>굵게</b> 별표"),
  );
  expect(wrapper.querySelector("b")).toBeNull();
  expect(wrapper.querySelector("strong")?.textContent).toBe("별표");
});

// --- 이어 가기와 새 대화 ---

test("끝난 실행이 있으면 다음 요청은 그 실행의 이어 가기이고, 실패한 교환은 이어 갈 실행을 바꾸지 않는다", async () => {
  serveTokens();
  const started = onStart(FINISHED);
  let call = 0;
  const continued = onContinue(() => {
    call += 1;
    return call === 1
      ? items(
          { type: "started", run_id: "run_2" },
          { type: "failed", message: "실패", run_id: "run_2", cause: "timeout" },
        )
      : items(
          { type: "started", run_id: "run_3" },
          { type: "finished", output: "셋째 끝", stopped: null },
        );
  });
  const user = openWidget();

  await ask(user, "첫째");
  await findOutput("도착 예정입니다.");
  await ask(user, "둘째");
  await screen.findByRole("alert");
  await ask(user, "셋째");
  await findOutput("셋째 끝");

  expect(started).toHaveLength(1);
  expect(continued.map((request) => [request.url, request.body])).toEqual([
    [
      `${location.origin}/end-user/runs/run_1/continuation`,
      { agent: "order-helper", request: "둘째" },
    ],
    [
      `${location.origin}/end-user/runs/run_1/continuation`,
      { agent: "order-helper", request: "셋째" },
    ],
  ]);
});

test("'다시 보내기'는 같은 요청 글을 새 교환으로 덧붙이고 실패한 교환은 그대로 남는다", async () => {
  serveTokens();
  let call = 0;
  const seen = onStart(() => {
    call += 1;
    return call === 1 ? rejection(500) : FINISHED();
  });
  const user = openWidget();

  await ask(user, "환불 돼요?");
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("요청을 처리하지 못했습니다.");
  expect(alert.textContent).toContain("잠시 뒤 다시 보내 주세요.");
  await user.click(within(alert).getByRole("button", { name: "다시 보내기" }));

  await findOutput("도착 예정입니다.");
  expect(seen.map((request) => request.body)).toEqual([
    { agent: "order-helper", request: "환불 돼요?" },
    { agent: "order-helper", request: "환불 돼요?" },
  ]);
  expect(screen.getAllByText("환불 돼요?")).toHaveLength(2);
  expect(screen.getByRole("alert").textContent).toContain("요청을 처리하지 못했습니다.");
});

test("앞 교환의 '다시 보내기'는 뒤 교환이 도는 동안 막히고 결말이 오면 열린다", async () => {
  serveTokens();
  const hold = gate();
  let call = 0;
  onStart(() => {
    call += 1;
    return call === 1
      ? rejection(500)
      : stream([
          frame(0, { type: "started", run_id: "run_1" }),
          hold.wait,
          frame(1, { type: "finished", output: "끝", stopped: null }),
        ]);
  });
  const user = openWidget();

  await ask(user, "첫째");
  const retry = within(await screen.findByRole("alert")).getByRole("button", {
    name: "다시 보내기",
  });
  await ask(user, "둘째");
  await screen.findByRole("progressbar");
  expect(retry).toHaveProperty("disabled", true);
  hold.open();
  await findOutput("끝");
  expect(retry).toHaveProperty("disabled", false);
});

test("'새 대화'는 응답이 결말 전이면 막히고 끝나면 열리며, 누르면 묻지 않고 화면과 기억을 비워 다음 요청이 시작이 된다", async () => {
  serveTokens();
  const hold = gate();
  let call = 0;
  const started = onStart(() => {
    call += 1;
    return call === 1
      ? stream([
          frame(0, { type: "started", run_id: "run_1" }),
          hold.wait,
          frame(1, { type: "finished", output: "끝", stopped: null }),
        ])
      : FINISHED();
  });
  const user = openWidget();
  const newConversation = screen.getByRole("button", { name: "새 대화" });

  await ask(user, "첫째");
  await screen.findByRole("progressbar");
  expect(newConversation).toHaveProperty("disabled", true);
  hold.open();
  await findOutput("끝");
  expect(newConversation).toHaveProperty("disabled", false);

  await user.click(newConversation);

  expect(screen.queryByText("첫째")).toBeNull();
  expect(screen.getByText("아래 입력창에 적어 보내 주세요.")).toBeTruthy();
  await ask(user, "둘째");
  await findOutput("도착 예정입니다.");
  expect(started).toHaveLength(2);
});

// 05 는 멈춘 동안 입력창을 막아 두기만 했다. 카드와 결정은 08 이 들였고 그 규칙은 WidgetApproval.test 가 본다. 여기는
// 스트림이 닫히지 않은 채 멈췄을 때 "새 대화"가 그 스트림을 끊는 것을 본다.
test("승인 묻기로 멈추면 진행 표시를 걷고 카드를 세워 입력창과 보내기를 막고, '새 대화'는 열려 누르면 열린 스트림을 끊는다", async () => {
  serveTokens();
  const firstRequest = spyRequests();
  onStart(() =>
    stream([
      frame(0, { type: "started", run_id: "run_1" }),
      frame(1, { type: "calling", tools: ["refunds.issue"], interim_text: null }),
      frame(2, { type: "paused", tool: "refunds.issue", args: { amount: 1 } }),
      new Promise(() => {}),
    ]),
  );
  const user = openWidget();

  await ask(user, "환불해 주세요");
  await screen.findByRole("group", { name: "승인 묻기" });
  expect(screen.queryByRole("progressbar")).toBeNull();
  expect(requestBox()).toHaveProperty("disabled", true);
  expect(sendButton()).toHaveProperty("disabled", true);
  const newConversation = screen.getByRole("button", { name: "새 대화" });
  expect(newConversation).toHaveProperty("disabled", false);
  const request = firstRequest();
  expect(request.signal.aborted).toBe(false);

  await user.click(newConversation);

  expect(request.signal.aborted).toBe(true);
  expect(screen.queryByText("환불해 주세요")).toBeNull();
  expect(screen.queryByRole("group", { name: "승인 묻기" })).toBeNull();
  expect(requestBox()).toHaveProperty("disabled", false);
});

test("페이지를 떠나면 열린 스트림을 끊는다", async () => {
  serveTokens();
  const firstRequest = spyRequests();
  onStart(() => stream([frame(0, { type: "started", run_id: "run_1" }), new Promise(() => {})]));
  const user = openWidget();

  await ask(user, "요청");
  await screen.findByRole("progressbar");
  const request = firstRequest();
  expect(request.signal.aborted).toBe(false);

  cleanup();

  expect(request.signal.aborted).toBe(true);
});

// --- 접근성 ---

test("포커스 차례는 설정, 새 대화, 대화 영역, 대화 안의 버튼, 입력창, 보내기다", async () => {
  serveTokens();
  onStart(() =>
    items(
      { type: "started", run_id: "run_1" },
      { type: "progress", tool: "orders.lookup", ok: true },
      { type: "finished", output: "끝", stopped: null },
    ),
  );
  const user = openWidget();
  await ask(user, "요청");
  await findOutput("끝");
  await user.type(requestBox(), "다음");
  (document.activeElement instanceof HTMLElement ? document.activeElement : document.body).blur();

  const order: (Element | null)[] = [];
  for (let step = 0; step < 6; step += 1) {
    await user.tab();
    order.push(document.activeElement);
  }

  expect(order).toEqual([
    screen.getByRole("button", { name: "설정" }),
    screen.getByRole("button", { name: "새 대화" }),
    screen.getByRole("region", { name: "대화" }),
    screen.getByRole("button", { name: "도구 1개를 불렀습니다" }),
    requestBox(),
    sendButton(),
  ]);
});

test("숨긴 status 영역 하나가 새 도구 줄과 끝난 출력을 차례로 한 번씩 읽고 '부르는 중'은 읽지 않으며, 대화 목록에는 살아 있는 영역 속성이 없다", async () => {
  serveTokens();
  onStart(() =>
    items(
      { type: "started", run_id: "run_1" },
      { type: "calling", tools: ["orders.lookup", "shipping.track"], interim_text: null },
      { type: "progress", tool: "orders.lookup", ok: true },
      { type: "progress", tool: "shipping.track", ok: false },
      { type: "finished", output: "도착 예정입니다.", stopped: null },
    ),
  );
  const user = openWidget();

  await ask(user, "요청");
  await findOutput("도착 예정입니다.");

  // status 는 숨긴 읽기 영역과 입력창 위의 띠 둘이다. 띠는 비어 있다.
  const statuses = screen.getAllByRole("status");
  expect(statuses).toHaveLength(2);
  const [reader, band] = statuses;
  expect(band?.textContent).toBe("");
  // role="status" 의 aria-atomic 은 기본이 true 라 끄지 않으면 문단이 붙을 때마다 영역 전체를 다시 읽는다.
  expect(reader?.getAttribute("aria-atomic")).toBe("false");
  const read = [...(reader?.querySelectorAll("p") ?? [])].map((line) => line.textContent);
  expect(read).toEqual(["orders.lookup 성공", "shipping.track 실패", "도착 예정입니다."]);
  const conversation = screen.getByRole("region", { name: "대화" });
  expect(conversation.closest("[aria-live], [role='log']")).toBeNull();
  expect(conversation.querySelector("[aria-live], [role='log']")).toBeNull();
});

test("새 대화는 읽기 영역도 비운다", async () => {
  serveTokens();
  onStart(FINISHED);
  const user = openWidget();

  await ask(user, "요청");
  await findOutput("도착 예정입니다.");
  await user.click(screen.getByRole("button", { name: "새 대화" }));

  // 읽기 영역과 입력창 위의 띠다.
  expect(screen.getAllByRole("status").map((status) => status.textContent)).toEqual(["", ""]);
});
