// 로그인 서버 하나의 화면(`LoginServerPage`)을 jsdom 에 그리는 페이지 시험들이 나눠 쓰는 도우미. 항목 하나의 읽기와 저장 요청을 MSW 에
// 걸고 화면을 연다. 서버는 HTTP(MSW)에서만 가짜로 둔다. 등록 화면과 같은 값(`loginServerFixture`, `ADDRESSES`, 칸 찾기)은
// `newLoginServerPage` 의 것을 쓴다.

import type { components } from "@agent-os/widget-admin-client";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import type { Cache } from "swr";
import { LoginServerPage } from "../components/pages/LoginServerPage";
import { envelope, network, operatorPath } from "./network";
import { ADDRESSES, loginServerFixture } from "./newLoginServerPage";
import { renderPage } from "./render";

type LoginServer = components["schemas"]["LoginServer"];
type LoginServerDetail = components["schemas"]["LoginServerDetail"];
type Addresses = components["schemas"]["LoginServerAddresses"];
type Violation = components["schemas"]["Violation"];

export const oneLoginServer = (name: string) => operatorPath(`/login-servers/${name}`);

/** 저장해 둔 항목 `corp` 하나. 쓰는 사이트 둘과 마지막으로 바꾼 때가 있다. */
export function detailOf(
  overrides: Partial<LoginServer> = {},
  addresses: Addresses | null = ADDRESSES,
): LoginServerDetail {
  return {
    addresses,
    login_server: {
      ...loginServerFixture("corp"),
      sites: ["help-center", "intranet"],
      save_number: "7",
      last_changed_at: "2026-12-22T05:10:00Z",
      last_changed_by: "ops-lead",
      ...overrides,
    },
  };
}

/** 항목 하나의 읽기에 차례로 답한다. 마지막 것이 그 뒤의 답이다. */
export function serveLoginServer(name: string, ...replies: readonly LoginServerDetail[]): void {
  let index = 0;
  network.use(
    http.get(oneLoginServer(name), () => {
      const reply = replies[Math.min(index, replies.length - 1)];
      index += 1;
      return reply === undefined
        ? HttpResponse.json(envelope("not_found", "찾는 것이 없다"), { status: 404 })
        : HttpResponse.json(reply);
    }),
  );
}

/** 저장 요청이 받은 본문을 쌓는다. 응답은 `reply` 가 정한다. */
export function serveSave(name: string, reply: () => Response | Promise<Response>): unknown[] {
  const bodies: unknown[] = [];
  network.use(
    http.put(oneLoginServer(name), async ({ request }) => {
      const body: unknown = await request.json();
      bodies.push(body);
      return reply();
    }),
  );
  return bodies;
}

export const saved = (detail: LoginServerDetail = detailOf()): Response =>
  HttpResponse.json(detail);

export function conflict(): Response {
  return HttpResponse.json(envelope("conflict", "다른 저장이 먼저 있었다"), { status: 409 });
}

export function portalUnavailable(): Response {
  return HttpResponse.json(envelope("portal_unavailable", "답하지 않는다"), { status: 502 });
}

export function rejected(...violations: readonly [field: string, reason: Violation["reason"]][]) {
  return HttpResponse.json(
    {
      ...envelope("invalid_request", "값이 어긋났다"),
      violations: violations.map(([field, reason]) => ({
        field: `body.${field}`,
        message: "rejected",
        reason,
        site: null,
      })),
    },
    { status: 422 },
  );
}

/** 화면을 열고 양식이 서기를 기다린다. 읽기(`serveLoginServer`)는 부른 쪽이 먼저 걸어 둔다. */
export async function openLoginServer(name = "corp", cache?: Cache) {
  const user = userEvent.setup();
  renderPage(<LoginServerPage name={name} />, cache);
  await screen.findByRole("heading", { level: 1, name });
  return user;
}

export const changeSecretButton = () => screen.getByRole("button", { name: "바꾸기: 비밀 값" });
export const cancelSecretButton = () =>
  screen.getByRole("button", { name: "그만두기: 비밀 값 바꾸기" });
export const noCancelSecretButton = () =>
  screen.queryByRole("button", { name: "그만두기: 비밀 값 바꾸기" });
/** 열린 비밀 값 입력. 닫혀 있으면 null 이다. */
export const openSecretField = () =>
  screen.queryByLabelText(/^비밀 값 \(Client Secret\)/, { selector: "input" });
/** 열린 비밀 값 입력에 친다. 닫혀 있으면 시험이 실패한다. */
export function secretInput(): HTMLElement {
  return screen.getByLabelText(/^비밀 값 \(Client Secret\)/, { selector: "input" });
}
/** 닫힌 비밀 값의 상태 상자. */
export const secretBox = () => screen.getByRole("group", { name: /^비밀 값 \(Client Secret\)/ });
export const saveButton = () => within(saveBarOf()).getByRole("button", { name: "저장" });
export const saveBarOf = () => screen.getByRole("group", { name: "저장" });
export const querySaveBar = () => screen.queryByRole("group", { name: "저장" });

/** 지우기 요청이 받은 저장 번호를 쌓는다. 응답은 `reply` 가 정한다. */
export function serveDelete(name: string, reply: () => Response | Promise<Response>): string[] {
  const saveNumbers: string[] = [];
  network.use(
    http.delete(oneLoginServer(name), ({ request }) => {
      saveNumbers.push(new URL(request.url).searchParams.get("save_number") ?? "");
      return reply();
    }),
  );
  return saveNumbers;
}

/** 서버가 "쓰는 사이트가 있다"고 거절한 답. 사이트마다 한 줄이다. */
export function inUse(...sites: readonly string[]): Response {
  return HttpResponse.json(
    {
      ...envelope("invalid_request", "값이 어긋났다"),
      violations: sites.map((site) => ({
        field: "path.name",
        message: "in use",
        reason: "in_use",
        site,
      })),
    },
    { status: 422 },
  );
}

type User = Awaited<ReturnType<typeof openLoginServer>>;

/** 저장 띠의 "저장"을 누르고, 뜬 확인 창의 저장 단추("저장"이나 "이름 바꾸고 저장")를 누른다. */
export async function saveAndConfirm(user: User): Promise<void> {
  await user.click(saveButton());
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: /저장$/ }));
}

/** "더 보기" 메뉴를 열어 "로그인 서버 지우기"를 누른다. */
export async function askToDelete(user: User): Promise<void> {
  await user.click(screen.getByRole("button", { name: "더 보기" }));
  await user.click(screen.getByRole("menuitem", { name: "로그인 서버 지우기" }));
}
