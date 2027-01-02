// 위젯 페이지 시험(widget-pages)이 함께 쓰는 조작. 질의를 준 iframe 페이지를 그리고, 요청을 적어 보내고, 최종 사용자
// 경로에 응답을 건다. 가짜는 HTTP(testing/network)와 부모 창(testing/site)뿐이다.

import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, vi } from "vitest";
import { WidgetPage } from "../components/pages/WidgetPage";
import { ReceiveStoresContext } from "../lib/received";
import { api, items, network } from "./network";
import { currentStores } from "./runtime";
import { ISSUER } from "./site";

export const QUERY = new URLSearchParams({
  agent: "order-helper",
  heading: "주문 도우미",
}).toString();

export function openWidget(query = QUERY): UserEvent {
  window.history.replaceState(null, "", `/widget?${query}`);
  const user = userEvent.setup();
  render(
    <ReceiveStoresContext.Provider value={currentStores()}>
      <WidgetPage />
    </ReceiveStoresContext.Provider>,
  );
  return user;
}

/** 위젯 설정(`site=shop`)을 받는 위젯의 질의. 로그인 주소는 위젯 설정이 준다. */
export const SITE_QUERY = "site=shop";

export const LOGIN_URL = "https://shop.example/login";

/** 위젯 설정에 응답을 건다. 로그인 주소는 기본으로 준다. */
export function serveSettings(overrides: Record<string, unknown> = {}): void {
  network.use(
    http.get(new URL("/widget-settings/shop", window.location.origin).href, () =>
      HttpResponse.json({
        schema_version: 1,
        agent: "order-helper",
        heading: "주문 도우미",
        login_url: LOGIN_URL,
        ...overrides,
      }),
    ),
  );
}

/** 값 파일과 위젯 설정을 다 받아 입력창이 열릴 때까지 기다린다. */
export async function opened(): Promise<void> {
  await waitFor(() => {
    const box = requestBox();
    expect("disabled" in box && box.disabled === true).toBe(false);
  });
}

/** 위젯 설정을 걸고 사이트의 위젯을 열어 입력창이 열릴 때까지 기다린다. */
export async function openSiteWidget(overrides: Record<string, unknown> = {}): Promise<UserEvent> {
  serveSettings(overrides);
  const user = openWidget(SITE_QUERY);
  await opened();
  return user;
}

export function requestBox(): HTMLElement {
  return screen.getByRole("textbox", { name: "질문" });
}

export function sendButton(): HTMLElement {
  return screen.getByRole("button", { name: "보내기" });
}

/** 입력창 위 띠의 자리. 대화 뒤, 입력창 앞의 status 다. */
export function band(): HTMLElement {
  const statuses = screen.getAllByRole("status");
  const last = statuses.at(-1);
  if (
    last === undefined ||
    last.compareDocumentPosition(requestBox()) !== Node.DOCUMENT_POSITION_FOLLOWING
  ) {
    throw new Error("입력창 앞의 status 가 없다");
  }
  return last;
}

/** 지금 화면의 요청 상자에 선 글들. 요청 상자는 화면 읽기 프로그램에 "요청: " 으로 시작한다. */
export function shownRequests(): string[] {
  return screen
    .queryAllByText("요청:")
    .map((label) => label.parentElement?.textContent.replace("요청: ", "") ?? "");
}

/** 화면 읽기 프로그램이 읽는 글. aria-hidden 인 것을 뺀다. */
export function spoken(element: Element): string {
  const copy = element.cloneNode(true);
  if (!(copy instanceof Element)) {
    throw new Error("요소가 아니다");
  }
  for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) {
    hidden.remove();
  }
  return copy.textContent;
}

/** 띠의 줄어드는 숫자. 화면 읽기 프로그램에서 숨는다. 같이 숨는 아이콘은 글이 없어 거른다. */
export function countdown(): string | null {
  const hidden = Array.from(
    band().querySelectorAll('[aria-hidden="true"]'),
    (element) => element.textContent,
  );
  return hidden.find((text) => text !== "") ?? null;
}

/** 대화 목록에 선 출력. 읽기 영역의 같은 글과 가른다. */
export function findOutput(text: string): Promise<HTMLElement> {
  return screen.findByText(text, { selector: "ol p" });
}

export async function ask(user: UserEvent, text: string): Promise<void> {
  await user.type(requestBox(), text);
  await user.keyboard("{Enter}");
}

export interface Seen {
  readonly url: string;
  readonly authorization: string | null;
  readonly body: unknown;
}

/** 시작 경로에 응답을 걸고, 받은 요청을 차례로 적어 돌려준다. */
export function onStart(respond: () => Response): Seen[] {
  return onPost("/runs", respond);
}

/** 이어 가기 경로에 응답을 걸고, 받은 요청을 차례로 적어 돌려준다. */
export function onContinue(respond: () => Response): Seen[] {
  return onPost("/runs/:runId/continuation", respond);
}

/** 결정 경로에 응답을 걸고, 받은 요청을 차례로 적어 돌려준다. */
export function onDecide(respond: () => Response): Seen[] {
  return onPost("/runs/:runId/approval", respond);
}

export interface Subscribed {
  readonly url: string;
  readonly authorization: string | null;
  readonly lastEventId: string | null;
  /** 받은 시각(`Date.now()`). 가짜 시계에서 간격을 잰다. */
  readonly at: number;
}

/** 구독 경로에 응답을 걸고, 받은 요청의 주소와 토큰과 `Last-Event-ID` 를 차례로 적어 돌려준다. */
export function onSubscribe(respond: () => Response): Subscribed[] {
  const seen: Subscribed[] = [];
  network.use(
    http.get(api("/runs/:runId/subscription"), ({ request }) => {
      seen.push({
        url: request.url,
        authorization: request.headers.get("Authorization"),
        lastEventId: request.headers.get("Last-Event-ID"),
        at: Date.now(),
      });
      return respond();
    }),
  );
  return seen;
}

/**
 * 창 없이 부른 로그아웃 요청 하나. 위젯이 전역 `fetch` 에 넘긴 주소와 옵션이다. 옵션을 주지 않은 칸은 브라우저의 기본값으로
 * 적는다(메서드 GET, `credentials` same-origin, `redirect` follow, 모드 cors).
 */
export interface LoggedOut {
  readonly url: string;
  readonly method: string;
  readonly credentials: string;
  readonly redirect: string;
  readonly mode: string;
  readonly body: string;
  /** 위젯이 덧붙인 머리의 이름. */
  readonly headers: readonly string[];
}

/**
 * 로그아웃 주소에 응답을 걸고, 위젯이 전역 `fetch` 로 낸 요청을 그때그때 꺼내 주는 함수를 돌려준다. `respond` 를 주지 않으면
 * 204 로 답한다. 거절로 끝나는 요청은 `HttpResponse.error()` 로 만든다. `credentials` 와 `redirect` 는 MSW 가 다시 짓는
 * `Request` 에 실리지 않아(`same-origin`, `follow` 로 보인다) 가로채는 쪽이 아니라 `fetch` 의 경계(`spyRequests` 와 같은 엿보기)
 * 에서 위젯이 넘긴 인자로 읽는다.
 */
export function onLogout(
  url: string,
  respond: () => Response | Promise<Response> = () => new Response(null, { status: 204 }),
): () => LoggedOut[] {
  const fetched = vi.spyOn(globalThis, "fetch");
  network.use(http.post(url, () => respond()));
  return () =>
    fetched.mock.calls
      .filter(([input]) => (input instanceof Request ? input.url : String(input)) === url)
      .map(([input, init]) => ({
        url: input instanceof Request ? input.url : String(input),
        method: init?.method ?? "GET",
        credentials: init?.credentials ?? "same-origin",
        redirect: init?.redirect ?? "follow",
        mode: init?.mode ?? "cors",
        body: bodyText(init?.body),
        headers: [...new Headers(init?.headers).keys()],
      }));
}

/** `fetch` 에 넘긴 본문의 글. 문자열이 아닌 본문은 이 시험이 쓰지 않아 자리만 적는다. */
function bodyText(body: BodyInit | null | undefined): string {
  if (typeof body === "string") {
    return body;
  }
  return body === undefined || body === null ? "" : "(문자열이 아닌 본문)";
}

/** `agent` 의 저장 키. 제품의 `storageKey` 를 부르지 않고 따로 적어, 키의 모양이 바뀌면 시험이 빨개지게 한다. */
export function storageKeyOf(agent: string): string {
  return `agent-os-widget:${agent}`;
}

/** 위젯의 저장 키. 에이전트는 `QUERY` 의 것이다. */
export const STORAGE_KEY = storageKeyOf("order-helper");

/**
 * 다른 에이전트의 위젯이 남긴 저장을 흉내 낸 값. 끝난 교환 하나를 들고, 주인과 로그인한 사람의 대화인지(`verified`)를
 * 시험이 정한다.
 */
export function savedConversation({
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
        request: "다른 에이전트의 질문",
        runId: "run_9",
        steps: [],
        outcome: { kind: "finished", output: "다른 에이전트의 답" },
      },
    ],
    continueFrom: "run_9",
    reattach: null,
  });
}

/**
 * 저장한 값이 `check` 를 지날 때까지 기다린다. 저장은 그린 뒤의 효과(`useEffect`)가 쓴다. 스트림이나 토큰 응답이 그린 글을
 * `findBy` 로 찾은 직후에는 그 커밋의 저장이 아직 밀려 있을 수 있어, 곧바로 읽으면 앞 판을 본다. 밀린 채 `reload` 하면
 * 걷기(`cleanup`)가 그 효과를 비워 시험이 고친 값을 덮는다. 부하를 건 탐침에서 기다리지 않으면 400회 가운데 7회 그랬고
 * 기다리면 400회 모두 지났다(일지 2026-10-26-01).
 */
export async function untilSaved(check: (saved: string | null) => void): Promise<void> {
  await waitFor(() => {
    check(sessionStorage.getItem(STORAGE_KEY));
  });
}

/** 같은 탭에서 새로 고친다. 그린 것을 걷고(열린 스트림도 끊긴다) 같은 질의로 다시 그린다. 저장은 남는다. */
export function reload(query = QUERY): UserEvent {
  cleanup();
  return openWidget(query);
}

/** 응답을 차례로 하나씩 낸다. 여러 경로가 함께 쓸 수 있다. */
export function inTurn(...responses: readonly (() => Response)[]): () => Response {
  let next = 0;
  return () => {
    const respond = responses[next];
    next += 1;
    if (respond === undefined) {
      throw new Error("준비한 응답보다 요청이 많다");
    }
    return respond();
  };
}

/**
 * 위젯이 첫 번째로 낸 요청을 돌려주는 함수. MSW 3.0.0 에서 끊김은 읽는 쪽에만 닿아 핸들러에서 볼 수 없다
 * (.scratch/web-admin/probes/msw_abort.mjs). 그래서 위젯이 낸 요청의 signal 을 바깥 경계(`fetch`)에서 엿본다.
 */
export function spyRequests(): () => Request {
  const fetched = vi.spyOn(globalThis, "fetch");
  return () => {
    const request = fetched.mock.calls[0]?.[0];
    if (!(request instanceof Request)) {
      throw new Error("위젯이 Request 로 부르지 않았다");
    }
    return request;
  };
}

/** 가짜 시계를 `ms` 만큼 돌리고 그동안 생긴 일을 그린다. */
export async function advance(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function onPost(path: string, respond: () => Response): Seen[] {
  const seen: Seen[] = [];
  network.use(
    http.post(api(path), async ({ request }) => {
      seen.push({
        url: request.url,
        authorization: request.headers.get("Authorization"),
        body: await request.json(),
      });
      return respond();
    }),
  );
  return seen;
}

export const FINISHED = () =>
  items(
    { type: "started", run_id: "run_1" },
    { type: "finished", output: "도착 예정입니다.", stopped: null },
  );

/** 로그인한 사람만 부르는 도구에 닿아 끝난 실행. 앞에 부른 도구 하나의 줄이 있다. */
export const LOGIN_REQUIRED = () =>
  items(
    { type: "started", run_id: "run_7" },
    { type: "calling", tools: ["orders.lookup"], interim_text: null },
    { type: "progress", tool: "orders.lookup", ok: true },
    { type: "failed", message: "고정 문구", run_id: "run_7", cause: "login_required" },
  );

/** 숨긴 읽기 영역에 선 글. 더해진 차례다. */
export function readAloud(): string[] {
  const region = screen
    .getAllByRole("status")
    .find((element) => element.getAttribute("aria-atomic") === "false");
  // 영역이 없는데 빈 목록을 주면 "아무것도 읽지 않았다"는 단언이 헛되이 통과한다.
  if (region === undefined) {
    throw new Error("숨긴 읽기 영역이 없다");
  }
  return Array.from(region.querySelectorAll("p"), (paragraph) => paragraph.textContent);
}
