// 로그인 서버 등록 화면(`NewLoginServerPage`)을 jsdom 에 그리는 페이지 시험들이 나눠 쓰는 도우미. 목록(주소의 틀이 함께 온다)과
// 등록 요청을 MSW 에 걸고, 화면을 연다. 서버는 HTTP(MSW)에서만 가짜로 둔다.

import type { components } from "@agent-os/widget-admin-client";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import type { Cache } from "swr";
import { NewLoginServerPage } from "../components/pages/NewLoginServerPage";
import { network, operatorPath } from "./network";
import { renderPage } from "./render";

type Addresses = components["schemas"]["LoginServerAddresses"];
type LoginServer = components["schemas"]["LoginServer"];

export const LOGIN_SERVERS = () => operatorPath("/login-servers");

/** 위젯 테스트 페이지의 공개 주소가 `https://agent.example.com` 일 때의 주소의 틀. */
export const ADDRESSES: Addresses = {
  accepted_by_sites: true,
  login: "https://agent.example.com/portal/login/{name}",
  login_callback: "https://agent.example.com/portal/login/{name}/callback",
  logout: "https://agent.example.com/portal/logout/{name}",
  logout_done: "https://agent.example.com/portal/logout/{name}/done",
};

/** 목록 요청에 주소의 틀을 답한다. */
export function serveAddresses(addresses: Addresses | null = ADDRESSES): void {
  network.use(http.get(LOGIN_SERVERS(), () => HttpResponse.json({ login_servers: [], addresses })));
}

/** 등록 요청이 받은 본문을 쌓는다. 응답은 `reply` 가 정한다. */
export function serveRegister(reply: () => Response | Promise<Response>): unknown[] {
  const bodies: unknown[] = [];
  network.use(
    http.post(LOGIN_SERVERS(), async ({ request }) => {
      const body: unknown = await request.json();
      bodies.push(body);
      return reply();
    }),
  );
  return bodies;
}

export function loginServerFixture(name: string): LoginServer {
  return {
    name,
    method: "oidc",
    issuer: "https://login.example.com",
    client_id: "agent-os-portal",
    client_auth: "basic",
    subject_claim: "sub",
    scopes: ["openid", "profile"],
    session: "fixed",
    session_minutes: 480,
    logout: "local",
    secret_state: "set",
    sites: [],
    save_number: "1",
    last_changed_at: null,
    last_changed_by: null,
  };
}

/** 등록이 되었다는 답(201). */
export function created(name = "corp"): Response {
  return HttpResponse.json(
    { login_server: loginServerFixture(name), addresses: ADDRESSES },
    { status: 201 },
  );
}

/** 화면을 연다. 목록 요청(`serveAddresses`)은 부른 쪽이 먼저 걸어 둔다. */
export async function openNewLoginServer(cache?: Cache) {
  const user = userEvent.setup();
  renderPage(<NewLoginServerPage />, cache);
  await screen.findByRole("heading", { name: "로그인 서버 등록" });
  return user;
}

export type User = Awaited<ReturnType<typeof openNewLoginServer>>;

export const nameField = () => screen.getByRole("textbox", { name: /^이름/ });
export const issuerField = () => screen.getByRole("textbox", { name: /^로그인 서버 주소/ });
export const clientIdField = () => screen.getByRole("textbox", { name: /^클라이언트 식별자/ });
export const secretField = () => screen.getByLabelText(/^비밀 값 \(Client Secret\)/);
export const saveBar = () => screen.getByRole("group", { name: "저장" });
export const registerButton = () => within(saveBar()).getByRole("button", { name: "등록" });

/** 이름과 회사에서 받은 값 셋을 채운다. */
export async function fillReceived(user: User): Promise<void> {
  await user.type(nameField(), "corp");
  await user.type(issuerField(), "https://login.example.com");
  await user.type(clientIdField(), "agent-os-portal");
  await user.type(secretField(), "s3cret-value");
}

export async function openMore(user: User): Promise<void> {
  await user.click(screen.getByRole("button", { name: "나머지 설정" }));
}
