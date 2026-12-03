// iframe 위젯이 토큰 답의 여섯 꼴을 읽고(widget-login-state 티켓 01), 토큰을 물을 때 까닭을 실을 수 있는 길이 있는지를 본다.
// 이 판의 위젯은 상태 답 셋(`signed-out`, `expired`, `denied`)과 읽지 못한 답을 그릴 화면이 없어 "로그인 정보를 받지
// 못했습니다."를 보이고 받은 답의 꼴을 든 `console.error` 를 남긴다. 고지 확인(`notice-required`)의 덮개는 WidgetNotice.test.tsx 가 본다. 토큰 글자와 이름은 그 기록에 없다. 페이지 안 방식의 같은 흐름은 위젯 e2e 가 본다(shadow root
// 안에서는 jsdom 의 user-event 가 글자를 치지 못한다, ADR 0024). 가짜는 HTTP(MSW)와 부모 창(testing/site.ts)뿐이다.

import { screen, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { requestToken } from "../../lib/token";
import { onTokenRequest, post, SITE_ORIGIN, siteToken } from "../../testing/site";
import { ask, FINISHED, findOutput, onStart, openWidget } from "../../testing/widget";

const ENVELOPE = (id: string) => ({ type: "agent-os/token", id });

function reasonOf(message: object): unknown {
  const reason: unknown = Reflect.get(message, "reason");
  return reason;
}

function tokenRecords(error: { mock: { calls: readonly (readonly unknown[])[] } }): string[] {
  return error.mock.calls
    .map((call) => call.map(String).join(" "))
    .filter((line) => line.includes("위젯 토큰 답"));
}

// --- 토큰 꼴의 답 ---

test("토큰 객체로 답해도 질문이 그 토큰으로 나가고, 이름은 요청에 실리지 않는다", async () => {
  const token = siteToken("object-token");
  onTokenRequest(({ id }) => {
    post({ ...ENVELOPE(id), token, signedIn: true, name: "김하나" });
  });
  const seen = onStart(FINISHED);
  const user = openWidget();

  await ask(user, "배송 어디쯤이에요?");

  await findOutput("도착 예정입니다.");
  expect(seen).toEqual([
    {
      url: `${location.origin}/end-user/runs`,
      authorization: `Bearer ${token}`,
      body: { agent: "order-helper", request: "배송 어디쯤이에요?" },
    },
  ]);
  expect(JSON.stringify(seen)).not.toContain("김하나");
});

test("토큰 글자만 답하는 지금의 사이트는 기록 없이 그대로 돈다", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
  onTokenRequest(({ id }) => {
    post({ ...ENVELOPE(id), token: siteToken("plain") });
  });
  const seen = onStart(FINISHED);
  const user = openWidget();

  await ask(user, "요청");

  await findOutput("도착 예정입니다.");
  expect(seen).toHaveLength(1);
  expect(tokenRecords(error)).toEqual([]);
});

// --- 상태 답과 읽지 못한 답 ---

for (const [name, fields] of [
  ["signed-out", { status: "signed-out" }],
  ["expired", { status: "expired", anonymous: true }],
  ["denied", { status: "denied", message: "비밀 거절 문장" }],
  ["모르는 status", { status: "suspended" }],
] as const) {
  test(`${name} 로 답하면 요청을 보내지 않고 '로그인 정보를 받지 못했습니다.'를 보이며 답마다 기록을 한 줄 남긴다`, async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    onTokenRequest(({ id }) => {
      post({ ...ENVELOPE(id), ...fields });
    });
    const seen = onStart(FINISHED);
    const user = openWidget();

    await ask(user, "요청");

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("로그인 정보를 받지 못했습니다.");
    expect(within(alert).queryByRole("button")).toBeNull();
    expect(seen).toEqual([]);
    // 뜰 때의 물음과 질문을 위한 물음이 답마다 한 줄씩 남긴다.
    const records = tokenRecords(error);
    expect(records).toHaveLength(2);
    for (const secret of ["비밀 거절 문장", "비밀 이름"]) {
      expect(records.join("\n")).not.toContain(secret);
    }
  });
}

test("토큰 모양의 글자를 status 값과 모르는 칸의 이름에 넣어도 그 글자가 기록에 남지 않는다", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const leaked = siteToken("leaked");
  onTokenRequest(({ id }) => {
    post({ ...ENVELOPE(id), status: leaked, [leaked]: 1 });
  });
  const user = openWidget();

  await ask(user, "요청");

  expect((await screen.findByRole("alert")).textContent).toContain(
    "로그인 정보를 받지 못했습니다.",
  );
  const records = tokenRecords(error);
  expect(records).toHaveLength(2);
  expect(records.join("\n")).not.toContain(leaked);
  expect(records.join("\n")).not.toContain("leaked");
});

test("token: null 은 토큰을 주지 않는다는 지금의 답이라 알림만 보이고 기록은 남기지 않는다", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
  onTokenRequest(({ id }) => {
    post({ ...ENVELOPE(id), token: null });
  });
  const user = openWidget();

  await ask(user, "요청");

  expect((await screen.findByRole("alert")).textContent).toContain(
    "로그인 정보를 받지 못했습니다.",
  );
  expect(tokenRecords(error)).toEqual([]);
});

// --- 까닭을 싣는 길 ---

test("고지 확인 단추 뒤가 아닌 물음에는 까닭을 싣지 않는다", async () => {
  const requests: object[] = [];
  onTokenRequest(({ id, message }) => {
    requests.push(message);
    post({ ...ENVELOPE(id), token: siteToken("no-reason") });
  });
  onStart(FINISHED);
  const user = openWidget();

  await ask(user, "요청");

  await findOutput("도착 예정입니다.");
  expect(requests.length).toBeGreaterThan(0);
  for (const message of requests) {
    expect("reason" in message).toBe(false);
  }
});

test("까닭이 없는 물음의 메시지는 type 과 id 둘뿐이다", async () => {
  const posted = vi.spyOn(window, "postMessage");
  onTokenRequest(({ id }) => {
    post({ ...ENVELOPE(id), token: siteToken("plain") });
  });

  await requestToken([SITE_ORIGIN]);

  expect(posted).toHaveBeenCalledTimes(1);
  const sent: unknown = posted.mock.calls[0]?.[0];
  if (typeof sent !== "object" || sent === null) {
    throw new Error("보낸 메시지가 객체가 아니다");
  }
  // 값이 undefined 인 칸이 끼어도 키 목록에 드러난다.
  expect(Object.keys(sent)).toEqual(["type", "id"]);
  expect(Reflect.get(sent, "type")).toBe("agent-os/token-request");
  expect(posted.mock.calls[0]?.[1]).toBe("*");
});

for (const reason of ["notice-acknowledged", "continue-anonymous"] as const) {
  test(`까닭 ${reason} 이 있는 물음은 메시지에 reason 칸을 싣는다`, async () => {
    const requests: object[] = [];
    onTokenRequest(({ id, message }) => {
      requests.push(message);
      post({ ...ENVELOPE(id), token: siteToken("with-reason") });
    });

    const answer = await requestToken([SITE_ORIGIN], reason);

    expect(requests.map((message) => Object.keys(message))).toEqual([["type", "id", "reason"]]);
    expect(requests.map(reasonOf)).toEqual([reason]);
    expect(answer).toMatchObject({ kind: "token" });
  });
}
