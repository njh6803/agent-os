// 위젯의 저장(web-widget 티켓 09). 같은 탭에서 새로 고쳐도 대화가 남고, 새 탭은 새 대화로 시작하며, 같은 탭에서 사이트
// 계정이 바뀌면 앞 사람의 대화가 보이지 않는지를 화면에 보이는 글과 역할로 본다(스토리 12·14·15). 새로 고침은 그린 것을
// 걷고 같은 질의로 다시 그리는 것이고(testing/widget 의 `reload`), sessionStorage 는 한 테스트 안에서 남는다. 새 탭은 빈
// sessionStorage 다. 기대하는 규칙은 명세(.scratch/web-widget/spec.md)의 "저장" 절에서 옮겼다.
//
// 저장한 값의 글자는 두 자리에서만 본다. 명세가 이름을 정한 판 번호 필드(`version`)를 바꾸는 사례와, 모양 검사를 깨려고
// 고친 값을 다시 넣는 사례다. 용량은 sessionStorage 의 쓰기를 글자 수로 막는 흉내(`limitStorage`)로 만든다.

import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, test, vi } from "vitest";
import { frame, gate, items, network, rejection, stream } from "../../testing/network";
import { focusWindow, showDocument } from "../../testing/signals";
import {
  answerTokens,
  ISSUER,
  logIn,
  MEMBER,
  onTokenRequest,
  post,
  removeTokenListeners,
  serveTimedTokens,
  serveTokens,
  siteToken,
  SUBJECT,
  timedToken,
} from "../../testing/site";
import {
  advance,
  ask,
  FINISHED,
  findOutput,
  inTurn,
  LOGIN_URL,
  onContinue,
  onDecide,
  onStart,
  opened,
  openSiteWidget,
  shownRequests,
  readAloud,
  serveSettings,
  SITE_QUERY,
  onSubscribe,
  openWidget,
  reload,
  requestBox,
  savedConversation,
  sendButton,
  STORAGE_KEY,
  storageKeyOf,
  untilSaved,
} from "../../testing/widget";

const WELCOME = "아래 입력창에 적어 보내 주세요.";

function finished(runId: string, output: string): () => Response {
  return () =>
    items({ type: "started", run_id: runId }, { type: "finished", output, stopped: null });
}

/** 끝난 실행 하나(run_1)를 두고 그 출력이 선 것까지 기다린다. */
async function afterFinished(user: UserEvent, request = "첫째"): Promise<void> {
  await ask(user, request);
  await findOutput("도착 예정입니다.");
}

/** 긴 요청을 붙여 넣어 보낸다. 글자를 하나씩 치면 느리다. */
async function askLong(user: UserEvent, text: string): Promise<void> {
  await user.click(requestBox());
  await user.paste(text);
  await user.keyboard("{Enter}");
}

// --- 상태의 옮김과 다음 요청 ---

test("같은 탭에서 새로 고치면 끝난 교환이 도구 줄째 남고, 다음 요청은 마지막으로 끝난 실행의 이어 가기다", async () => {
  serveTokens();
  onStart(() =>
    items(
      { type: "started", run_id: "run_1" },
      { type: "progress", tool: "orders.lookup", ok: true },
      { type: "finished", output: "도착 예정입니다.", stopped: null },
    ),
  );
  const continued = onContinue(finished("run_2", "둘째 끝"));
  await afterFinished(openWidget());

  const user = reload();

  await findOutput("도착 예정입니다.");
  expect(screen.getByText("첫째")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "도구 1개를 불렀습니다" }));
  expect(screen.getByText("orders.lookup")).toBeTruthy();
  await ask(user, "둘째");
  await findOutput("둘째 끝");
  expect(continued.map((request) => request.url)).toEqual([
    `${location.origin}/end-user/runs/run_1/continuation`,
  ]);
});

test("실패와 끝내지 못함의 교환은 원인과 실행 식별자째 남고, 새로 고친 뒤 다시 붙지 않으며, 이어 갈 실행은 그대로다", async () => {
  serveTokens();
  onStart(FINISHED);
  const continued = onContinue(
    inTurn(
      () =>
        items(
          { type: "started", run_id: "run_2" },
          { type: "failed", message: "고정 문구", run_id: "run_2", cause: "timeout" },
        ),
      () => items({ type: "started", run_id: "run_3" }, { type: "unfinished" }),
      finished("run_4", "넷째 끝"),
    ),
  );
  let user = openWidget();
  await afterFinished(user);
  await ask(user, "둘째");
  await screen.findByText("정해진 시간 안에 끝나지 않았습니다.");
  await ask(user, "셋째");
  await screen.findByText("실행을 끝내지 못했습니다.");

  // 다시 붙을 실행이 비어 구독을 보내지 않는다. 보내면 처리하지 않은 요청으로 실패한다.
  user = reload();

  await screen.findByText("정해진 시간 안에 끝나지 않았습니다.");
  expect(screen.getByText("실행을 끝내지 못했습니다.")).toBeTruthy();
  expect(screen.getByText("run_2")).toBeTruthy();
  expect(screen.getByText("run_3")).toBeTruthy();
  await ask(user, "넷째");
  await findOutput("넷째 끝");
  expect(continued.map((request) => request.url)).toEqual(
    Array.from({ length: 3 }, () => `${location.origin}/end-user/runs/run_1/continuation`),
  );
});

test("로그인 요구로 실패한 교환은 새로 고친 뒤에도 그 안내이고 '다시 보내기'가 없다", async () => {
  serveTokens();
  onStart(() =>
    items(
      { type: "started", run_id: "run_1" },
      { type: "failed", message: "고정 문구", run_id: "run_1", cause: "login_required" },
    ),
  );
  await ask(openWidget(), "첫째");
  await screen.findByRole("group", { name: "답할 수 없는 질문 안내" });

  reload();

  await screen.findByRole("group", { name: "답할 수 없는 질문 안내" });
  expect(screen.queryByRole("button", { name: "다시 보내기" })).toBeNull();
});

// --- 새 탭과 묶음 견주기 ---

test("저장이 없으면(새 탭) 첫 화면을 바로 그리고 토큰은 뜰 때의 물음 하나만 묻는다", async () => {
  const asked = serveTokens();
  openWidget();

  expect(await screen.findByText(WELCOME)).toBeTruthy();
  await waitFor(() => {
    expect(asked).toHaveLength(1);
  });
});

test("저장한 것이 있으면 토큰을 받아 견주기 전에는 진행 표시만 보이고, 같은 발급자와 sub 의 토큰이 오면 그린다", async () => {
  serveTokens();
  onStart(FINISHED);
  await afterFinished(openWidget());
  removeTokenListeners();
  const pending: string[] = [];
  onTokenRequest(({ id }) => {
    pending.push(id);
  });

  reload();

  await waitFor(() => {
    expect(pending).toHaveLength(1);
  });
  expect(screen.getByRole("progressbar", { name: "이전 대화를 불러오고 있습니다." })).toBeTruthy();
  expect(screen.queryByText("첫째")).toBeNull();
  expect(screen.queryByText(WELCOME)).toBeNull();
  expect(sendButton()).toHaveProperty("disabled", true);
  expect(screen.getByRole("button", { name: "새 대화" })).toHaveProperty("disabled", true);

  post({ type: "agent-os/token", id: pending[0], token: siteToken("again") });

  await findOutput("도착 예정입니다.");
  expect(screen.queryByRole("progressbar", { name: "이전 대화를 불러오고 있습니다." })).toBeNull();
});

for (const [label, claims] of [
  ["발급자", { iss: "https://other-shop.example", sub: SUBJECT }],
  ["sub", { iss: ISSUER, sub: "user-2" }],
] as const) {
  test(`새로 고친 뒤 받은 토큰의 ${label}가 저장한 것과 다르면 저장을 지우고 빈 화면으로 시작한다`, async () => {
    serveTokens();
    onStart(FINISHED);
    await afterFinished(openWidget());
    answerTokens(siteToken("other", claims));

    reload();

    expect(await screen.findByText(WELCOME)).toBeTruthy();
    expect(screen.queryByText("첫째")).toBeNull();
    await untilSaved((value) => {
      expect(value).toBeNull();
    });
  });
}

for (const [label, token] of [
  ["받지 못한 토큰", null],
  ["점이 없는 토큰", "not-a-jwt"],
  ["페이로드가 base64url 이 아닌 토큰", "eyJ.%%%.sig"],
  ["페이로드가 JSON 이 아닌 토큰", `x.${btoa("not json")}.sig`],
  ["sub 가 없는 토큰", siteToken("no-sub", { iss: ISSUER })],
  ["sub 가 글자가 아닌 토큰", siteToken("number-sub", { iss: ISSUER, sub: 7 })],
] as const) {
  test(`새로 고친 뒤 ${label}이면 저장을 지우지도 그리지도 않고 '로그인 정보를 받지 못했습니다.'를 보인다`, async () => {
    serveTokens();
    onStart(FINISHED);
    await afterFinished(openWidget());
    answerTokens(token);

    reload();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("로그인 정보를 받지 못했습니다.페이지를 새로 고쳐 주세요.");
    expect(within(alert).queryAllByRole("button")).toEqual([]);
    expect(screen.queryByText("첫째")).toBeNull();
    expect(screen.queryByText(WELCOME)).toBeNull();
    expect(sendButton()).toHaveProperty("disabled", true);
    expect(sessionStorage.getItem(STORAGE_KEY)).not.toBeNull();

    // 맞는 토큰을 받으면 그대로 그린다.
    answerTokens(siteToken());
    reload();
    await findOutput("도착 예정입니다.");
  });
}

test("토큰을 받지 못해 그리지 못한 화면에서 '새 대화'를 누르면 저장을 지우고 첫 화면으로 간다", async () => {
  serveTokens();
  onStart(FINISHED);
  await afterFinished(openWidget());
  answerTokens(null);
  const user = reload();
  await screen.findByRole("alert");

  await user.click(screen.getByRole("button", { name: "새 대화" }));

  expect(await screen.findByText(WELCOME)).toBeTruthy();
  expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
});

test("요청을 보낼 때 받은 토큰의 sub 가 바뀌었으면 앞 대화를 지우고 그 요청을 새 대화의 시작으로 보낸다", async () => {
  serveTokens();
  const started = onStart(inTurn(FINISHED, finished("run_9", "새 사람의 답")));
  const user = openWidget();
  await afterFinished(user);
  answerTokens(siteToken("next", { iss: ISSUER, sub: "user-2" }));

  await ask(user, "둘째");

  await findOutput("새 사람의 답");
  expect(screen.queryByText("첫째")).toBeNull();
  expect(screen.queryByText("도착 예정입니다.")).toBeNull();
  expect(started.map((request) => request.body)).toEqual([
    { agent: "order-helper", request: "첫째" },
    { agent: "order-helper", request: "둘째" },
  ]);

  // 새로 고쳐도 새 사람의 대화만 남는다.
  reload();
  await findOutput("새 사람의 답");
  expect(screen.queryByText("첫째")).toBeNull();
});

test("결정을 보낼 때 받은 토큰의 sub 가 바뀌었으면 결정을 보내지 않고 저장과 화면을 비운다", async () => {
  serveTokens();
  onStart(() =>
    items(
      { type: "started", run_id: "run_1" },
      { type: "paused", tool: "payments.refund", args: { amount: 18900 } },
    ),
  );
  const decided = onDecide(() => rejection(500));
  const user = openWidget();
  await ask(user, "환불해 주세요");
  await screen.findByRole("group", { name: "승인 묻기" });
  answerTokens(siteToken("next", { iss: ISSUER, sub: "user-2" }));

  await user.click(screen.getByRole("button", { name: "승인" }));

  expect(await screen.findByText(WELCOME)).toBeTruthy();
  expect(decided).toEqual([]);
  await untilSaved((value) => {
    expect(value).toBeNull();
  });
});

// --- 용량 ---

/**
 * sessionStorage 의 쓰기를 키와 값의 글자 수 합으로 막는다. 넘으면 브라우저처럼 QuotaExceededError 를 던진다. 읽기와
 * 지우기는 같은 자리에 닿는다. 돌려준 함수로 한도를 바꾼다.
 */
function limitStorage(maxChars: number): (next: number) => void {
  let quota = maxChars;
  const kept = new Map<string, string>();
  vi.spyOn(Storage.prototype, "getItem").mockImplementation((key) => kept.get(key) ?? null);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation((key, value) => {
    if (key.length + value.length > quota) {
      throw new DOMException("용량을 넘었다", "QuotaExceededError");
    }
    kept.set(key, value);
  });
  vi.spyOn(Storage.prototype, "removeItem").mockImplementation((key) => {
    kept.delete(key);
  });
  return (next) => {
    quota = next;
  };
}

const LONG_FIRST = "가".repeat(2_000);
const LONG_SECOND = "나".repeat(2_000);

test("저장이 용량을 넘으면 오래된 교환부터 빼고 남은 것을 저장한다", async () => {
  limitStorage(1_000);
  serveTokens();
  onStart(FINISHED);
  const continued = onContinue(inTurn(finished("run_2", "둘째 끝"), finished("run_3", "셋째 끝")));
  let user = openWidget();
  await askLong(user, LONG_FIRST);
  await findOutput("도착 예정입니다.");
  await ask(user, "둘째");
  await findOutput("둘째 끝");

  user = reload();

  await findOutput("둘째 끝");
  expect(screen.getByText("둘째")).toBeTruthy();
  expect(screen.queryByText(LONG_FIRST)).toBeNull();
  expect(screen.queryByText("도착 예정입니다.")).toBeNull();
  await ask(user, "셋째");
  await findOutput("셋째 끝");
  expect(continued.map((request) => request.url).at(-1)).toBe(
    `${location.origin}/end-user/runs/run_2/continuation`,
  );
});

test("교환을 다 빼도 넘으면 묶음과 run_id 만 두어, 새로 고친 뒤 빈 화면에서 보낸 요청이 마지막으로 끝난 실행의 이어 가기다", async () => {
  limitStorage(1_000);
  serveTokens();
  onStart(FINISHED);
  const continued = onContinue(inTurn(finished("run_2", "둘째 끝"), finished("run_3", "셋째 끝")));
  let user = openWidget();
  await askLong(user, LONG_FIRST);
  await findOutput("도착 예정입니다.");
  await askLong(user, LONG_SECOND);
  await findOutput("둘째 끝");

  user = reload();

  expect(await screen.findByText(WELCOME)).toBeTruthy();
  await ask(user, "셋째");
  await findOutput("셋째 끝");
  expect(continued.map((request) => request.url).at(-1)).toBe(
    `${location.origin}/end-user/runs/run_2/continuation`,
  );
});

test("다시 붙을 교환의 요청 글까지 빼면, 새로 고친 뒤 요청 글 없이 그 실행에 처음부터 다시 붙는다", async () => {
  limitStorage(1_000);
  serveTokens();
  const running = gate();
  onStart(() =>
    stream([
      frame(0, { type: "started", run_id: "run_1" }),
      frame(1, { type: "progress", tool: "orders.lookup", ok: true }),
      running.wait,
    ]),
  );
  const subscribed = onSubscribe(() =>
    items(
      { type: "started", run_id: "run_1" },
      { type: "progress", tool: "orders.lookup", ok: true },
      { type: "finished", output: "도착 예정입니다.", stopped: null },
    ),
  );
  await askLong(openWidget(), LONG_FIRST);
  await screen.findByText("orders.lookup");

  reload();

  await findOutput("도착 예정입니다.");
  expect(screen.queryByText(LONG_FIRST)).toBeNull();
  // 요청 상자는 화면 읽기 프로그램에 "요청: " 으로 시작한다. 빈 요청의 상자를 그리지 않는다.
  expect(screen.queryByText("요청:")).toBeNull();
  expect(subscribed.map((request) => request.lastEventId)).toEqual([null]);
});

test("요청 글을 빼고 다시 붙은 실행이 실패하면 다시 보낼 글이 없어 알림에 '다시 보내기'가 없다", async () => {
  limitStorage(1_000);
  serveTokens();
  const running = gate();
  onStart(() =>
    stream([
      frame(0, { type: "started", run_id: "run_1" }),
      frame(1, { type: "progress", tool: "orders.lookup", ok: true }),
      running.wait,
    ]),
  );
  onSubscribe(() =>
    items(
      { type: "started", run_id: "run_1" },
      { type: "failed", message: "고정 문구", run_id: "run_1", cause: "timeout" },
    ),
  );
  await askLong(openWidget(), LONG_FIRST);
  await screen.findByText("orders.lookup");

  reload();

  const alert = await screen.findByRole("alert");
  expect(within(alert).getByRole("button", { name: "새 대화" })).toBeTruthy();
  expect(within(alert).queryByRole("button", { name: "다시 보내기" })).toBeNull();
});

test("묶음과 run_id 도 넘으면 앞서 저장한 것을 지우고 메모리로만 이어 간다", async () => {
  const setQuota = limitStorage(100_000);
  serveTokens();
  const started = onStart(inTurn(FINISHED, finished("run_5", "새로 끝")));
  const continued = onContinue(finished("run_2", "둘째 끝"));
  let user = openWidget();
  await afterFinished(user);
  expect(sessionStorage.getItem(STORAGE_KEY)).not.toBeNull();
  setQuota(10);

  // 메모리로는 이어 간다.
  await ask(user, "둘째");
  await findOutput("둘째 끝");
  expect(continued.map((request) => request.url)).toEqual([
    `${location.origin}/end-user/runs/run_1/continuation`,
  ]);
  expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();

  user = reload();

  expect(await screen.findByText(WELCOME)).toBeTruthy();
  await ask(user, "셋째");
  await findOutput("새로 끝");
  expect(started).toHaveLength(2);
});

// --- 판과 모양 ---

for (const [label, edit] of [
  ["판이 2 인", (value: string) => value.replace('"version":3', '"version":2')],
  ["판이 4 인", (value: string) => value.replace('"version":3', '"version":4')],
  ["판이 없는", (value: string) => value.replace('"version":3,', "")],
  [
    "verified 가 참거짓이 아닌",
    (value: string) => value.replace('"verified":false', '"verified":"no"'),
  ],
  ["verified 가 없는", (value: string) => value.replace('"verified":false,', "")],
  [
    "login 이 모르는 값인",
    (value: string) => value.replace('"outcome":{', '"login":"later","outcome":{'),
  ],
  ["JSON 이 아닌", (value: string) => value.slice(1)],
  ["sub 가 글자가 아닌", (value: string) => value.replace(`"sub":"${SUBJECT}"`, '"sub":7')],
  ["도구 줄의 상태가 모르는 값인", (value: string) => value.replace('"state":"ok"', '"state":"y"')],
  ["단계의 종류가 모르는 값인", (value: string) => value.replace('"kind":"tool"', '"kind":"x"')],
  [
    "멈춤 표시가 참이 아닌",
    (value: string) => value.replace('"outcome":{', '"outcome":{"stopped":false,'),
  ],
  ["교환이 배열이 아닌", (value: string) => value.replace(/"exchanges":\[.*\]/, '"exchanges":{}')],
] as const) {
  test(`${label} 저장은 되돌리려 토큰을 묻지 않고(뜰 때의 물음만 간다) 지운 뒤 빈 화면으로 시작한다`, async () => {
    const asked = serveTokens();
    onStart(() =>
      items(
        { type: "started", run_id: "run_1" },
        { type: "progress", tool: "orders.lookup", ok: true },
        { type: "finished", output: "도착 예정입니다.", stopped: null },
      ),
    );
    await afterFinished(openWidget());
    await untilSaved((value) => {
      expect(value).toContain("도착 예정입니다.");
    });
    const saved = sessionStorage.getItem(STORAGE_KEY);
    if (saved === null) {
      throw new Error("저장이 없다");
    }
    const broken = edit(saved);
    expect(broken).not.toBe(saved);
    sessionStorage.setItem(STORAGE_KEY, broken);
    const before = asked.length;

    reload();

    expect(await screen.findByText(WELCOME)).toBeTruthy();
    expect(screen.queryByText("첫째")).toBeNull();
    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
    // 되돌릴 저장이 없어 되돌리려는 물음은 없고, 뜰 때의 물음 하나만 늘어난다.
    await waitFor(() => {
      expect(asked).toHaveLength(before + 1);
    });
  });
}

// --- 저장하지 않는 것 ---

test("시작 항목 전에 거절된 요청과 그 알림, 입력창의 글은 저장하지 않는다", async () => {
  serveTokens();
  onStart(FINISHED);
  onContinue(() => rejection(409));
  const user = openWidget();
  await afterFinished(user);
  await ask(user, "둘째");
  await screen.findByText("에이전트를 지금 쓸 수 없습니다.");
  await user.type(requestBox(), "쓰던 글");

  reload();

  await findOutput("도착 예정입니다.");
  expect(screen.queryByText("둘째")).toBeNull();
  expect(screen.queryByText("에이전트를 지금 쓸 수 없습니다.")).toBeNull();
  expect(requestBox()).toHaveProperty("value", "");
});

test("이어 가기의 마지막 404 는 그 순간 저장도 비우고, 그 뒤에 남긴 정보 알림은 저장하지 않는다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  serveTokens();
  const restart = gate();
  onStart(
    inTurn(FINISHED, () =>
      stream([
        restart.wait,
        frame(0, { type: "started", run_id: "run_3" }),
        frame(1, { type: "finished", output: "새로 끝", stopped: null }),
      ]),
    ),
  );
  onContinue(() => rejection(404));
  let user = openWidget();
  await afterFinished(user);
  await ask(user, "둘째");
  await advance(1_000);
  await screen.findByText("이전 대화를 이어 갈 수 없어 새 대화로 시작합니다.");
  await untilSaved((value) => {
    expect(value).toBeNull();
  });
  restart.open();
  await findOutput("새로 끝");

  user = reload();

  await findOutput("새로 끝");
  expect(screen.getByText("둘째")).toBeTruthy();
  expect(screen.queryByText("첫째")).toBeNull();
  expect(screen.queryByText("이전 대화를 이어 갈 수 없어 새 대화로 시작합니다.")).toBeNull();
  expect(user).toBeTruthy();
});

test("'새 대화'는 저장도 비워, 새로 고치면 첫 화면이고 다음 요청은 시작이다", async () => {
  serveTokens();
  const started = onStart(inTurn(FINISHED, finished("run_2", "새로 끝")));
  let user = openWidget();
  await afterFinished(user);

  await user.click(screen.getByRole("button", { name: "새 대화" }));
  expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
  user = reload();

  expect(await screen.findByText(WELCOME)).toBeTruthy();
  await ask(user, "둘째");
  await findOutput("새로 끝");
  expect(started).toHaveLength(2);
});

// --- 주인과 로그인한 사람의 대화(step-up-login 티켓 04) ---

/** 저장한 글. 저장이 없으면 시험이 틀린 것이다. */
function savedText(): string {
  const saved = sessionStorage.getItem(STORAGE_KEY);
  if (saved === null) {
    throw new Error("저장이 없다");
  }
  return saved;
}

test("로그인한 적이 없는 대화에 로그인 확인 표시가 든 토큰이 오면 대화가 바뀌지 않아도 곧바로 저장한다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  onStart(FINISHED);
  await afterFinished(openWidget());
  await untilSaved((saved) => {
    expect(saved).toContain('"verified":false');
  });

  site.verified = true;
  showDocument();

  await untilSaved((saved) => {
    expect(saved).toContain('"verified":true');
  });
  expect(screen.getByText("첫째")).toBeTruthy();
});

test("저장한 로그인한 사람의 대화는 새로 고친 뒤 같은 사람의 로그인하지 않은 토큰이면 그리지 않는다", async () => {
  const site = serveTimedTokens();
  site.verified = true;
  onStart(FINISHED);
  await afterFinished(openWidget());
  await untilSaved((saved) => {
    expect(saved).toContain('"verified":true');
  });
  site.verified = false;

  reload();

  expect(await screen.findByText(WELCOME)).toBeTruthy();
  expect(screen.queryByText("첫째")).toBeNull();
  await untilSaved((saved) => {
    expect(saved).toBeNull();
  });
});

test("저장을 되돌리며 로그아웃한 것으로 보고 비운 뒤에 나눈 새 대화는 같은 토큰을 또 받아도 남는다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens(10);
  site.verified = true;
  onStart(inTurn(FINISHED, finished("run_2", "새 대화의 답")));
  await afterFinished(openWidget());
  await untilSaved((saved) => {
    expect(saved).toContain('"verified":true');
  });
  site.verified = false;

  const user = reload();
  expect(await screen.findByText(WELCOME)).toBeTruthy();
  await ask(user, "로그아웃 뒤의 질문");
  await findOutput("새 대화의 답");
  const asked = site.ids.length;
  await advance(1_000);
  showDocument();
  await waitFor(() => {
    expect(site.ids.length).toBeGreaterThan(asked);
  });
  await advance(200);

  expect(screen.getByText("로그아웃 뒤의 질문")).toBeTruthy();
});

test("저장한 로그인한 사람의 대화는 새로 고친 뒤 표시가 빠져도 로그인한 사람이라는 답이면 되살리고 표시를 든다", async () => {
  const site = serveTimedTokens();
  site.verified = true;
  onStart(FINISHED);
  await afterFinished(openWidget());
  await untilSaved((saved) => {
    expect(saved).toContain('"verified":true');
  });
  site.verified = false;
  site.signedIn = true;

  reload();

  await findOutput("도착 예정입니다.");
  expect(savedText()).toContain('"verified":true');
});

test("교환의 로그인 표시(login)는 되살린 뒤 다시 저장해도 남는다", async () => {
  serveTokens();
  onStart(FINISHED);
  onContinue(finished("run_2", "둘째 끝"));
  await afterFinished(openWidget());
  await untilSaved((saved) => {
    expect(saved).toContain("도착 예정입니다.");
  });
  sessionStorage.setItem(
    STORAGE_KEY,
    savedText().replace('"outcome":{', '"login":"cut","outcome":{'),
  );

  const user = reload();
  await findOutput("도착 예정입니다.");
  await ask(user, "둘째");
  await findOutput("둘째 끝");

  await untilSaved((saved) => {
    expect(saved).toContain("둘째 끝");
    expect(saved).toContain('"login":"cut"');
  });
});

// --- 로그인해서 주체가 바뀔 때(step-up-login 티켓 05) ---

const CUT_ANSWER = "로그인하면서 받던 답이 끊겼습니다.";

async function untilTakenOver(): Promise<void> {
  await untilSaved((saved) => {
    expect(saved).toContain(`"sub":"${MEMBER}"`);
    expect(saved).toContain('"verified":true');
  });
}

test("새로 고친 뒤 되살리려 받은 토큰이 로그인한 것이면 넘겨받고, 돌던 실행에는 붙지 않고 끊은 답으로 닫는다", async () => {
  const site = serveTimedTokens();
  onStart(finished("run_1", "도착 예정입니다."));
  const never = gate();
  onContinue(() => stream([frame(0, { type: "started", run_id: "run_2" }), never.wait]));
  const user = openWidget();
  await afterFinished(user);
  await ask(user, "둘째");
  await untilSaved((saved) => {
    expect(saved).toContain('"reattach":"run_2"');
  });

  logIn(site);
  const reloaded = reload();

  await screen.findByText(CUT_ANSWER);
  await findOutput("도착 예정입니다.");
  await untilTakenOver();
  const continued = onContinue(finished("run_3", "셋째 끝"));
  await ask(reloaded, "셋째");
  await findOutput("셋째 끝");
  expect(continued.map((request) => request.url)).toEqual([
    `${location.origin}/end-user/runs/run_1/continuation`,
  ]);
});

/** 다음 토큰 답을 사이트의 거절(`denied`)로 바꾼다. */
function denyTokens(): void {
  removeTokenListeners();
  onTokenRequest(({ id }) => {
    post({ type: "agent-os/token", id, status: "denied", anonymous: true });
  });
}

test("로그인이 거절돼 되살리지 못한 대화도 다음에 받은 토큰으로 되살리고 넘겨받는다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  serveTimedTokens();
  onStart(FINISHED);
  await afterFinished(openWidget());
  await untilSaved((saved) => {
    expect(saved).toContain("첫째");
  });
  denyTokens();
  reload();
  await screen.findByRole("alert");
  expect(screen.queryByText("첫째")).toBeNull();

  removeTokenListeners();
  logIn(serveTimedTokens());
  showDocument();

  await findOutput("도착 예정입니다.");
  expect(screen.getByText("첫째")).toBeTruthy();
  await untilTakenOver();
});

test("되살리지 못한 로그인한 사람의 대화는 다음 토큰이 로그아웃한 것이면 되살리지 않고 비워, 뒤에 로그인해 새로 고쳐도 보이지 않는다", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const site = serveTimedTokens();
  site.verified = true;
  site.signedIn = true;
  onStart(FINISHED);
  await afterFinished(openWidget());
  await untilSaved((saved) => {
    expect(saved).toContain('"verified":true');
  });
  denyTokens();
  reload();
  await screen.findByRole("alert");

  removeTokenListeners();
  serveTimedTokens();
  showDocument();

  await untilSaved((saved) => {
    expect(saved).toBeNull();
  });
  expect(screen.queryByText("첫째")).toBeNull();
  removeTokenListeners();
  const next = serveTimedTokens();
  next.verified = true;
  next.signedIn = true;
  reload();
  await waitFor(() => {
    expect(next.ids.length).toBeGreaterThan(0);
  });
  await advance(100);
  expect(screen.queryByText("첫째")).toBeNull();
});

/** 로그인하지 않은 채 끝난 교환 하나를 저장한 위젯. */
async function savedAnonymously(): Promise<UserEvent> {
  onStart(FINISHED);
  const user = openWidget();
  await afterFinished(user);
  await untilSaved((saved) => {
    expect(saved).toContain("첫째");
  });
  return user;
}

test("저장한 대화를 다른 페이지가 이어 갔으면 넘겨받기 전에 저장한 것으로 다시 그리고, 적던 글은 남는다", async () => {
  const site = serveTimedTokens();
  const user = await savedAnonymously();
  await user.type(requestBox(), "적던 글");
  sessionStorage.setItem(STORAGE_KEY, savedConversation({ sub: SUBJECT, verified: false }));

  logIn(site);
  showDocument();

  await findOutput("다른 에이전트의 답");
  expect(screen.queryByText("첫째")).toBeNull();
  expect(requestBox()).toHaveProperty("value", "적던 글");
  await untilSaved((saved) => {
    expect(saved).toContain("다른 에이전트의 질문");
    expect(saved).toContain(`"sub":"${MEMBER}"`);
  });
});

test("저장한 대화를 다른 페이지가 지웠으면 넘겨받으며 되살리지 않고 빈 대화가 된다", async () => {
  const site = serveTimedTokens();
  const user = await savedAnonymously();
  await user.type(requestBox(), "적던 글");
  sessionStorage.removeItem(STORAGE_KEY);

  logIn(site);
  showDocument();

  await screen.findByText(WELCOME);
  expect(screen.queryByText("첫째")).toBeNull();
  expect(requestBox()).toHaveProperty("value", "적던 글");
});

test("질문을 보내려다 저장한 대화가 바뀐 것을 알면 바뀐 대화에 이어 그 질문을 보낸다", async () => {
  const site = serveTimedTokens(10);
  const user = await savedAnonymously();
  const continued = onContinue(finished("run_2", "이어 간 답"));
  sessionStorage.setItem(STORAGE_KEY, savedConversation({ sub: SUBJECT, verified: false }));

  logIn(site);
  await ask(user, "둘째");

  await findOutput("이어 간 답");
  expect(screen.getByText("다른 에이전트의 질문")).toBeTruthy();
  expect(screen.queryByText("첫째")).toBeNull();
  expect(screen.getByText("둘째")).toBeTruthy();
  expect(continued.map((request) => request.url)).toEqual([
    `${location.origin}/end-user/runs/run_9/continuation`,
  ]);
});

test("토큰을 받으면 다른 에이전트의 로그인하기 전의 대화도 넘겨받고 끝나지 않은 교환을 닫으며, 그 밖의 대화는 바꾸지 않는다", async () => {
  const unfinished = JSON.stringify({
    version: 3,
    bundle: { iss: ISSUER, sub: SUBJECT },
    verified: false,
    exchanges: [{ request: "돌던 질문", runId: "run_8", steps: [], outcome: null }],
    continueFrom: null,
    reattach: "run_8",
  });
  const mine = savedConversation({ sub: MEMBER, verified: true });
  const others = savedConversation({ sub: "user-2", verified: false });
  sessionStorage.setItem(storageKeyOf("refund-helper"), unfinished);
  sessionStorage.setItem(storageKeyOf("faq-helper"), mine);
  sessionStorage.setItem(storageKeyOf("other-helper"), others);
  logIn(serveTimedTokens());

  openWidget();

  await waitFor(() => {
    expect(sessionStorage.getItem(storageKeyOf("refund-helper"))).toContain(`"sub":"${MEMBER}"`);
  });
  expect(sessionStorage.getItem(storageKeyOf("refund-helper"))).toBe(
    JSON.stringify({
      version: 3,
      bundle: { iss: ISSUER, sub: MEMBER },
      verified: true,
      exchanges: [
        {
          request: "돌던 질문",
          runId: "run_8",
          steps: [],
          outcome: { kind: "unfinished", runId: "run_8" },
          login: "cut",
        },
      ],
      continueFrom: null,
      reattach: null,
    }),
  );
  expect(sessionStorage.getItem(storageKeyOf("faq-helper"))).toBe(mine);
  expect(sessionStorage.getItem(storageKeyOf("other-helper"))).toBe(others);
});

/** 로그인하지 않은 채 끝난 교환 하나를 둔 위젯의 저장을, 같은 페이지의 다른 에이전트의 위젯이 먼저 넘겨받은 모양으로 바꾼다. */
async function takenOverByAnotherWidget(): Promise<UserEvent> {
  const user = await savedAnonymously();
  sessionStorage.setItem(STORAGE_KEY, savedConversation({ sub: MEMBER, verified: true }));
  return user;
}

test("다른 위젯이 저장한 대화를 넘겨받은 뒤에도 '새 대화'는 저장을 비운다", async () => {
  const site = serveTimedTokens();
  const user = await takenOverByAnotherWidget();

  await user.click(screen.getByRole("button", { name: "새 대화" }));

  await untilSaved((saved) => {
    expect(saved).toBeNull();
  });
  logIn(site);
  showDocument();
  await waitFor(() => {
    expect(site.ids.length).toBeGreaterThan(1);
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(screen.getByText(WELCOME)).toBeTruthy();
});

test("저장이 바뀐 뒤 보낸 질문은 시작 전에 로그인해도 끊긴 답으로 남는다", async () => {
  const site = serveTimedTokens();
  const user = await takenOverByAnotherWidget();
  const never = gate();
  const continued = onContinue(() => stream([never.wait]));
  await ask(user, "둘째");
  await waitFor(() => {
    expect(continued).toHaveLength(1);
  });

  logIn(site);
  showDocument();

  await findOutput("다른 에이전트의 답");
  await screen.findByText(CUT_ANSWER);
  expect(screen.getByText("둘째")).toBeTruthy();
  expect(screen.queryByText("첫째")).toBeNull();
});

// --- 걸린 질문과 저장(step-up-login 티켓 07) ---

const PENDING_NOTICE = "로그인이 필요한 질문 안내";
const PENDING_TITLE = "이 질문에 답하려면 로그인이 필요합니다";
const RESENT_LINE = "로그인한 뒤 질문을 다시 보냈습니다";

function loginRequiredRun(runId: string): () => Response {
  return () =>
    items(
      { type: "started", run_id: runId },
      { type: "failed", message: "고정 문구", run_id: runId, cause: "login_required" },
    );
}

async function pause(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 80));
  });
}

/** 저장한 대화. 걸린 교환 하나이거나, `overrides` 가 바꾼 것이다. */
function saved(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    version: 3,
    bundle: { iss: ISSUER, sub: SUBJECT },
    verified: false,
    exchanges: [pendingExchange("waiting")],
    continueFrom: null,
    reattach: null,
    ...overrides,
  });
}

function pendingExchange(login: string): Record<string, unknown> {
  return {
    request: "적립금은?",
    runId: "run_7",
    steps: [],
    outcome: { kind: "failed", cause: "login_required", runId: "run_7" },
    login,
  };
}

function finishedExchange(request: string, runId: string, output: string): Record<string, unknown> {
  return {
    request,
    runId,
    steps: [],
    outcome: { kind: "finished", output },
  };
}

/** 로그인하지 않은 사람의 질문이 걸린 화면. */
async function waitingQuestion(replies: readonly (() => Response)[]) {
  const site = serveTimedTokens();
  const starts = onStart(inTurn(...replies));
  const user = await openSiteWidget();
  await ask(user, "적립금은?");
  await screen.findByRole("group", { name: PENDING_NOTICE });
  await untilSaved((value) => {
    expect(value).toContain('"login":"waiting"');
  });
  return { site, starts, user };
}

test("안내가 떠 있는 채로 새로 고쳐도 안내와 단추가 있고 읽지 않으며, 그 뒤에 로그인하면 질문이 간다", async () => {
  const { site, starts } = await waitingQuestion([
    loginRequiredRun("run_7"),
    finished("run_8", "답"),
  ]);

  reload(SITE_QUERY);

  const card = await screen.findByRole("group", { name: PENDING_NOTICE });
  await opened();
  expect(within(card).getByRole("button", { name: "로그인하고 답 받기" })).toBeTruthy();
  expect(readAloud()).toEqual([]);

  logIn(site);
  showDocument();

  await findOutput("답");
  expect(starts).toHaveLength(2);
  expect(shownRequests()).toEqual(["적립금은?"]);
});

test("새로 고치기 전에 이미 로그인했으면 되살리면서 걸린 질문을 다시 보낸다", async () => {
  sessionStorage.setItem(STORAGE_KEY, saved());
  const site = serveTimedTokens();
  logIn(site);
  const starts = onStart(finished("run_8", "답"));

  await openSiteWidget();

  await findOutput("답");
  expect(starts.map((request) => request.body)).toEqual([
    { agent: "order-helper", request: "적립금은?" },
  ]);
  expect(shownRequests()).toEqual(["적립금은?"]);
  expect(screen.getByText(RESENT_LINE, { selector: "li span" })).toBeTruthy();
});

test("다시 보낸 실행에 새로 고쳐 다시 붙어도 흐린 한 줄이 남고 읽지 않는다", async () => {
  const hold = gate();
  const { site } = await waitingQuestion([
    loginRequiredRun("run_7"),
    () => stream([frame(0, { type: "started", run_id: "run_8" }), hold.wait]),
  ]);
  logIn(site);
  showDocument();
  await untilSaved((value) => {
    expect(value).toContain('"reattach":"run_8"');
    expect(value).toContain('"login":"resent"');
  });
  onSubscribe(() =>
    items({ type: "started", run_id: "run_8" }, { type: "finished", output: "답", stopped: null }),
  );

  reload(SITE_QUERY);

  await findOutput("답");
  expect(screen.getByText(RESENT_LINE, { selector: "li span" })).toBeTruthy();
  expect(readAloud()).not.toContain(RESENT_LINE);
});

test("다시 보낸 실행이 시작됐다는 항목이 오기 전에 새로 고치면 그 질문은 저장에 없다", async () => {
  const never = gate();
  const { site, starts } = await waitingQuestion([
    loginRequiredRun("run_7"),
    () => stream([never.wait]),
  ]);
  logIn(site);
  showDocument();
  await waitFor(() => {
    expect(starts).toHaveLength(2);
  });

  expect(sessionStorage.getItem(STORAGE_KEY) ?? "").not.toContain("적립금은?");
});

for (const { name, other } of [
  {
    name: "다른 페이지가 이미 다시 보낸",
    other: () =>
      saved({
        verified: true,
        exchanges: [finishedExchange("적립금은?", "run_9", "다른 페이지의 답")],
        continueFrom: "run_9",
      }),
  },
  {
    name: "다른 페이지가 더 이어 간",
    other: () =>
      saved({
        verified: true,
        exchanges: [
          finishedExchange("적립금은?", "run_9", "다른 페이지의 답"),
          finishedExchange("배송은?", "run_10", "배송 답"),
        ],
        continueFrom: "run_10",
      }),
  },
]) {
  test(`${name} 질문은 돌아와도 보내지 않고 저장한 대화로 다시 그리며 덮지 않는다`, async () => {
    const { site, starts } = await waitingQuestion([loginRequiredRun("run_7")]);
    const text = other();
    sessionStorage.setItem(STORAGE_KEY, text);

    site.verified = true;
    site.signedIn = true;
    showDocument();

    await findOutput("다른 페이지의 답");
    await pause();
    expect(starts).toHaveLength(1);
    expect(screen.queryByRole("group", { name: PENDING_NOTICE })).toBeNull();
    expect(sessionStorage.getItem(STORAGE_KEY)).toBe(text);
  });
}

test("다른 페이지가 지운 질문은 돌아와도 보내지 않는다", async () => {
  const { site, starts } = await waitingQuestion([loginRequiredRun("run_7")]);
  sessionStorage.removeItem(STORAGE_KEY);

  site.verified = true;
  site.signedIn = true;
  showDocument();

  await waitFor(() => {
    expect(screen.queryByText("적립금은?")).toBeNull();
  });
  await pause();
  expect(starts).toHaveLength(1);
  expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
});

test("로그인이 거절돼 되살리지 못한 대화도 다음에 받은 토큰으로 되살리고 걸린 질문을 보낸다", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  sessionStorage.setItem(STORAGE_KEY, saved());
  onTokenRequest(({ id }) => {
    post({ type: "agent-os/token", id, status: "denied", message: "거절", anonymous: false });
  });
  const starts = onStart(finished("run_8", "답"));
  serveSettings();
  openWidget(SITE_QUERY);
  await screen.findByText("거절");

  removeTokenListeners();
  const site = serveTimedTokens();
  logIn(site);
  showDocument();

  await pause();
  await findOutput("답");
  expect(starts).toHaveLength(1);
  expect(shownRequests()).toEqual(["적립금은?"]);
});

for (const { name, verified } of [
  { name: "로그인하기 전이면", verified: false },
  { name: "이미 로그인했어도", verified: true },
]) {
  test(`질문의 글이 저장에 없는 실행이 로그인 요구로 끝나면 ${name} 제목만 그리고 다시 보내지 않는다`, async () => {
    sessionStorage.setItem(
      STORAGE_KEY,
      saved({ verified: false, exchanges: [], reattach: "run_7" }),
    );
    const site = serveTimedTokens();
    site.verified = verified;
    site.signedIn = verified;
    onSubscribe(loginRequiredRun("run_7"));
    const starts = onStart(finished("run_8", "답"));

    await openSiteWidget();

    const card = await screen.findByRole("group", { name: PENDING_NOTICE });
    expect(card.textContent).toBe(PENDING_TITLE);
    logIn(site);
    showDocument();
    await pause();
    expect(starts).toHaveLength(0);
  });
}

test("새로 고쳤더니 로그인 주소가 없어졌으면 답할 수 없는 질문 안내이고 다시 보내지 않는다", async () => {
  sessionStorage.setItem(STORAGE_KEY, saved());
  const site = serveTimedTokens();
  logIn(site);
  const starts = onStart(finished("run_8", "답"));

  await openSiteWidget({ login_url: null });

  await screen.findByRole("group", { name: "답할 수 없는 질문 안내" });
  await pause();
  expect(starts).toHaveLength(0);
});

test("새로 고친 뒤 넘겨받지 못하는 사람이면 걸린 질문만 새 대화로 다시 보낸다", async () => {
  sessionStorage.setItem(
    STORAGE_KEY,
    saved({
      exchanges: [finishedExchange("첫째", "run_1", "첫 답"), pendingExchange("waiting")],
      continueFrom: "run_1",
    }),
  );
  const site = serveTimedTokens();
  logIn(site);
  site.anonymousSub = null;
  const starts = onStart(finished("run_8", "답"));

  await openSiteWidget();

  await findOutput("답");
  expect(starts.map((request) => request.body)).toEqual([
    { agent: "order-helper", request: "적립금은?" },
  ]);
  expect(shownRequests()).toEqual(["적립금은?"]);
  expect(screen.getByText(RESENT_LINE, { selector: "li span" })).toBeTruthy();
});

test("위젯 설정을 받는 사이트에서 새로 고친 뒤 토큰을 받지 못해도 저장을 지우지 않는다", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const text = saved();
  sessionStorage.setItem(STORAGE_KEY, text);
  onTokenRequest(({ id }) => {
    post({ type: "agent-os/token", id, status: "expired" });
  });
  serveSettings();

  openWidget(SITE_QUERY);

  await screen.findByRole("group", { name: "로그인 시간 만료" });
  await pause();
  expect(sessionStorage.getItem(STORAGE_KEY)).toBe(text);
});

for (const { name, answer } of [
  { name: "로그인 시간 만료", answer: { status: "expired" } },
  { name: "고지 확인 요구", answer: { status: "notice-required" } },
]) {
  test(`${name}로 되살리지 못한 대화의 걸린 질문은 넘겨받지 못하는 사람이 로그인해도 새 대화로 간다`, async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    sessionStorage.setItem(STORAGE_KEY, saved());
    const asked: string[] = [];
    onTokenRequest(({ id }) => {
      asked.push(id);
      post({ type: "agent-os/token", id, ...answer });
    });
    const starts = onStart(finished("run_8", "답"));
    serveSettings({ notice_full: "고지 전문" });
    openWidget(SITE_QUERY);
    await waitFor(() => {
      expect(asked.length).toBeGreaterThan(0);
    });
    await pause();

    removeTokenListeners();
    const site = serveTimedTokens();
    logIn(site);
    site.anonymousSub = null;
    showDocument();

    await findOutput("답");
    expect(starts).toHaveLength(1);
    expect(shownRequests()).toEqual(["적립금은?"]);
  });
}

test("새로 고친 뒤 토큰을 기다리는 사이에 다른 페이지가 저장을 바꿨으면 새 대화로도 보내지 않는다", async () => {
  sessionStorage.setItem(STORAGE_KEY, saved());
  const waiting: string[] = [];
  onTokenRequest(({ id }) => {
    waiting.push(id);
  });
  const starts = onStart(finished("run_8", "답"));
  serveSettings();
  openWidget(SITE_QUERY);
  await waitFor(() => {
    expect(waiting.length).toBeGreaterThan(0);
  });
  sessionStorage.setItem(
    STORAGE_KEY,
    saved({
      verified: true,
      bundle: { iss: ISSUER, sub: MEMBER },
      exchanges: [finishedExchange("적립금은?", "run_9", "다른 페이지의 답")],
      continueFrom: "run_9",
    }),
  );

  const token = timedToken("m", 120, MEMBER, { login_verified: true });
  post({ type: "agent-os/token", id: waiting[0], token, signedIn: true });

  await findOutput("다른 페이지의 답");
  await pause();
  expect(starts).toHaveLength(0);
});

test("다른 페이지가 저장을 지운 뒤 신호가 잇따라 와도 걸린 질문을 새 대화로 보내지 않는다", async () => {
  const { site, starts } = await waitingQuestion([loginRequiredRun("run_7")]);
  sessionStorage.removeItem(STORAGE_KEY);

  logIn(site);
  site.anonymousSub = null;
  showDocument();
  focusWindow();

  await waitFor(() => {
    expect(screen.queryByText("적립금은?")).toBeNull();
  });
  await pause();
  expect(starts).toHaveLength(1);
});

test("다시 보낸 질문의 토큰이 거절돼 새로 받았더니 다른 사람이면 그 사람의 이름으로 보내지 않고 비운다", async () => {
  const { site, starts } = await waitingQuestion([
    loginRequiredRun("run_7"),
    () => {
      logIn(site, "member-2");
      site.anonymousSub = null;
      return rejection(401);
    },
    finished("run_8", "답"),
  ]);
  await userEvent.setup().type(requestBox(), "적던 글");

  logIn(site);
  showDocument();

  await waitFor(() => {
    expect(screen.queryByText("적립금은?")).toBeNull();
  });
  await pause();
  expect(starts).toHaveLength(2);
  expect(requestBox()).toHaveProperty("value", "");
});

test("에이전트를 속성으로 준 위젯도 위젯 설정이 늦게 오면 받은 뒤에 되살려 걸린 질문을 새 대화로 보낸다", async () => {
  sessionStorage.setItem(STORAGE_KEY, saved());
  const site = serveTimedTokens();
  logIn(site);
  site.anonymousSub = null;
  const hold = gate();
  network.use(
    http.get(new URL("/widget-settings/shop", window.location.origin).href, async () => {
      await hold.wait;
      return HttpResponse.json({
        schema_version: 1,
        agent: "order-helper",
        heading: "주문 도우미",
        login_url: LOGIN_URL,
      });
    }),
  );
  const starts = onStart(finished("run_8", "답"));
  openWidget("agent=order-helper&site=shop");
  await pause();
  expect(starts).toHaveLength(0);

  hold.open();

  await findOutput("답");
  expect(starts).toHaveLength(1);
});
