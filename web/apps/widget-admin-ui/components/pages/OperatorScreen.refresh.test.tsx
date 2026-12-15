// 화면이 갱신을 부르는 규칙(portal-admin 티켓 04, 명세 "로그인 확인"의 "갱신을 일으키는 쪽은 화면이다"와 "답의 가름"). 위젯 관리
// 서버로 가는 요청이 401 을 받으면 화면이 "갱신"을 한 번 부르고, 받아 주면 같은 요청을 한 번 다시 보낸다. 규칙은 요청 함수 아래의 한
// 층이라 어느 화면의 요청이든 같다. 여기서는 문이 처음 묻는 "지금 누구인지"와, 다른 화면이 부르는 요청(`readWhoAmI` 를 직접 부른
// 것이 그 대역이다)으로 본다. 주 이음매다. 페이지를 jsdom 에 그리고 HTTP 만 MSW 가 받는다.

import { screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, test } from "vitest";
import { readWhoAmI } from "../../api/operator";
import { envelope, network, operatorPath } from "../../testing/network";
import { renderPage } from "../../testing/render";
import { OperatorScreen } from "./OperatorScreen";

function renderScreen() {
  return renderPage(
    <OperatorScreen>
      <h1>본문</h1>
    </OperatorScreen>,
  );
}

const unauthorized = (): Response =>
  HttpResponse.json(envelope("unauthorized", "로그인하지 않았다"), { status: 401 });
const unavailable = (): Response =>
  HttpResponse.json(envelope("service_unavailable", "Agent OS 가 답하지 않았다"), { status: 503 });
const me = (): Response => HttpResponse.json({ name: "ops-lead" });
const renewed = (): Response => new Response(null, { status: 204 });

/** "지금 누구인지"가 `replies` 의 차례대로 답하게 하고 받은 횟수를 세는 함수를 돌려준다. 끝을 넘으면 마지막 답을 되풀이한다. */
function serveMe(...replies: (() => Response)[]): () => number {
  let calls = 0;
  network.use(
    http.get(operatorPath("/me"), () => {
      const reply = replies[Math.min(calls, replies.length - 1)];
      calls += 1;
      return reply?.() ?? me();
    }),
  );
  return () => calls;
}

/** 갱신 요청에 답하고 받은 횟수를 세는 함수를 돌려준다. */
function serveRefresh(reply: () => Response | Promise<Response>): () => number {
  let calls = 0;
  network.use(
    http.post(operatorPath("/refresh"), () => {
      calls += 1;
      return reply();
    }),
  );
  return () => calls;
}

describe("401 을 받으면", () => {
  test("갱신을 한 번 부르고 같은 요청을 한 번 다시 보내 본문을 보인다. 로그인이 필요하다는 화면은 보이지 않는다", async () => {
    const meCalls = serveMe(unauthorized, me);
    const refreshCalls = serveRefresh(renewed);

    renderScreen();

    expect(await screen.findByRole("heading", { name: "본문" })).toBeTruthy();
    expect(meCalls()).toBe(2);
    expect(refreshCalls()).toBe(1);
    expect(screen.queryByRole("heading", { name: "로그인이 필요하다" })).toBeNull();
  });

  test("동시에 보낸 요청 여럿이 함께 401 을 받으면 갱신은 한 번만 나가고 요청들은 그 응답이 온 뒤에 한 번씩만 다시 나간다", async () => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const refreshCalls = serveRefresh(async () => {
      await held;
      return renewed();
    });
    const meCalls = serveMe(unauthorized, unauthorized, unauthorized, me);

    const reads = Promise.all([readWhoAmI(), readWhoAmI(), readWhoAmI()]);
    await waitFor(() => {
      expect(meCalls()).toBe(3);
    });
    // 갱신이 끝나기 전에는 다시 보낸 요청이 나가지 않는다.
    expect(refreshCalls()).toBe(1);
    expect(meCalls()).toBe(3);
    release();

    expect(await reads).toEqual([
      { kind: "signed-in", name: "ops-lead" },
      { kind: "signed-in", name: "ops-lead" },
      { kind: "signed-in", name: "ops-lead" },
    ]);
    expect(refreshCalls()).toBe(1);
    expect(meCalls()).toBe(6);
  });

  test("갱신이 끝난 뒤에 받은 새 401 은 새 갱신을 부른다", async () => {
    serveMe(unauthorized, me, unauthorized, me);
    const refreshCalls = serveRefresh(renewed);

    expect(await readWhoAmI()).toEqual({ kind: "signed-in", name: "ops-lead" });
    expect(await readWhoAmI()).toEqual({ kind: "signed-in", name: "ops-lead" });

    expect(refreshCalls()).toBe(2);
  });
});

describe("다시 보낸 요청이 401 이면", () => {
  test("갱신을 또 부르지 않고 로그인이 필요하다는 화면을 보인다", async () => {
    const meCalls = serveMe(unauthorized);
    const refreshCalls = serveRefresh(renewed);

    renderScreen();

    expect(await screen.findByRole("heading", { name: "로그인이 필요하다" })).toBeTruthy();
    expect(meCalls()).toBe(2);
    expect(refreshCalls()).toBe(1);
    expect(screen.queryByText("본문")).toBeNull();
  });
});

describe("갱신이 거절되면", () => {
  test("401 이면 원래 요청을 다시 보내지 않고 로그인이 필요하다는 화면을 보인다", async () => {
    const meCalls = serveMe(unauthorized);
    const refreshCalls = serveRefresh(unauthorized);

    renderScreen();

    expect(await screen.findByRole("heading", { name: "로그인이 필요하다" })).toBeTruthy();
    expect(meCalls()).toBe(1);
    expect(refreshCalls()).toBe(1);
    expect(screen.queryByText("로그인을 확인하지 못했다")).toBeNull();
  });

  test("503 이면 다시 보내지 않고 로그인을 확인하지 못했다고 보인다. 로그인이 끝났다고 하지 않는다", async () => {
    const meCalls = serveMe(unauthorized);
    serveRefresh(unavailable);

    renderScreen();

    expect(await screen.findByText("로그인을 확인하지 못했다")).toBeTruthy();
    expect(meCalls()).toBe(1);
    expect(screen.queryByText("로그인이 끝났다")).toBeNull();
    expect(screen.queryByRole("link", { name: /관리 화면에서 로그인/ })).toBeNull();
  });

  test("닿지 못해도 다시 보내지 않고 로그인을 확인하지 못했다고 보인다", async () => {
    const meCalls = serveMe(unauthorized);
    serveRefresh(() => HttpResponse.error());

    renderScreen();

    expect(await screen.findByText("로그인을 확인하지 못했다")).toBeTruthy();
    expect(meCalls()).toBe(1);
    expect(screen.queryByText("로그인이 끝났다")).toBeNull();
  });
});

describe("문이 묻는 요청이 아닌 다른 요청이", () => {
  test("끝내 로그인하지 않았다는 답을 받으면 그 화면이 로그인이 필요하다는 화면으로 바뀌고 로그인이 끝났다는 알림이 선다", async () => {
    serveMe(me);
    renderScreen();
    await screen.findByRole("heading", { name: "본문" });

    serveMe(unauthorized);
    serveRefresh(unauthorized);
    // 다른 화면의 요청이다. 문이 묻지 않았어도 같은 결말이 화면에 닿는다.
    expect(await readWhoAmI()).toEqual({ kind: "signed-out" });

    expect(await screen.findByRole("heading", { name: "로그인이 필요하다" })).toBeTruthy();
    expect(screen.getByText("로그인이 끝났다")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "본문" })).toBeNull();
  });
});
