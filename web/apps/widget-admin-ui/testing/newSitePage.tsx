// 사이트 등록 화면(`NewSitePage`)을 jsdom 에 그리는 페이지 시험들이 나눠 쓰는 도우미. 등록 요청을 MSW 에 걸고, 화면을 열어 머리가 서기를
// 기다린다. 가짜는 바깥 경계(HTTP) 하나에만 둔다.

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import type { Cache } from "swr";
import { beforeEach } from "vitest";
import { NewSitePage } from "../components/pages/NewSitePage";
import { serveLoginServers } from "./loginServers";
import { network, operatorPath } from "./network";
import { renderPage } from "./render";
import { siteFixture } from "./site";

export const SITES_PATH = () => operatorPath("/sites");

// 화면이 열 때 받는 로그인 서버의 목록. 다른 목록이 필요한 시험은 `serveLoginServers` 로 덮는다.
beforeEach(() => {
  serveLoginServers([]);
});

/** 등록 요청이 받은 본문을 쌓는다. 응답은 `reply` 가 정한다. */
export function serveRegister(reply: (body: unknown) => Response | Promise<Response>): unknown[] {
  const bodies: unknown[] = [];
  network.use(
    http.post(SITES_PATH(), async ({ request }) => {
      const body: unknown = await request.json();
      bodies.push(body);
      return reply(body);
    }),
  );
  return bodies;
}

/** 등록이 되었다는 답(201). 서버가 돌려주는 사이트다. */
export function created(name = "new-site"): Response {
  return HttpResponse.json(siteFixture({ name, save_number: "31" }), { status: 201 });
}

export async function openNewSite(cache?: Cache) {
  const user = userEvent.setup();
  renderPage(<NewSitePage />, cache);
  await screen.findByRole("heading", { name: "사이트 등록" });
  return user;
}

/** 이름과 에이전트와 발급자를 채운다. 등록 요청이 필요로 하는 세 칸이다. */
export async function fillRequired(user: Awaited<ReturnType<typeof openNewSite>>): Promise<void> {
  await user.type(screen.getByRole("textbox", { name: /^사이트 이름/ }), "new-site");
  await user.type(screen.getByRole("textbox", { name: /^에이전트/ }), "support-bot");
  await user.click(screen.getByRole("tab", { name: /^위젯 테스트 페이지/ }));
  await user.type(screen.getByRole("textbox", { name: /^발급자/ }), "https://help.example.com");
  await user.click(screen.getByRole("tab", { name: /^기본/ }));
}
