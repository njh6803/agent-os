// 사이트 화면(`SitePage`)을 jsdom 에 그리는 페이지 시험들이 나눠 쓰는 도우미. 사이트를 읽고 저장하는 요청을 MSW 에 걸고, 화면을 열어
// 머리가 서기를 기다린다. 가짜는 바깥 경계(HTTP) 하나에만 둔다.

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import type { Cache } from "swr";
import { beforeEach } from "vitest";
import type { Violation } from "../api/site";
import { SitePage } from "../components/pages/SitePage";
import { StartValuesProvider } from "../hooks/links";
import { serveLoginServers } from "./loginServers";
import { envelope, network, operatorPath } from "./network";
import { renderPage } from "./render";
import { siteFixture, type Site } from "./site";

export const VALUES = {
  adminAddress: "https://admin.example.com:8443/",
  portalAddress: "https://visit.example.com/portal/",
};

// 화면이 열 때 받는 로그인 서버의 목록. 다른 목록이 필요한 시험은 `serveLoginServers` 로 덮는다.
beforeEach(() => {
  serveLoginServers([]);
});

export const SITE_PATH = () => operatorPath("/sites/help-center");

export function serveSite(site: Site = siteFixture()): void {
  network.use(http.get(SITE_PATH(), () => HttpResponse.json(site)));
}

/** 저장 요청이 받은 본문을 쌓는다. 응답은 `reply` 가 정한다. */
export function serveSave(reply: (body: unknown) => Response | Promise<Response>): unknown[] {
  const bodies: unknown[] = [];
  network.use(
    http.put(SITE_PATH(), async ({ request }) => {
      const body: unknown = await request.json();
      bodies.push(body);
      return reply(body);
    }),
  );
  return bodies;
}

/** 서버가 값을 거절하는 답(422)이다. 칸마다의 까닭이 `violations` 에 실린다. */
export function rejection(violations: readonly Violation[]): Response {
  return HttpResponse.json(
    { ...envelope("invalid_request", "값이 어긋났다"), violations: [...violations] },
    { status: 422 },
  );
}

/** 지우는 요청이 받은 저장 번호를 쌓는다(질의 `save_number`). 응답은 `reply` 가 정한다. */
export function serveDelete(reply: () => Response | Promise<Response>): string[] {
  const saveNumbers: string[] = [];
  network.use(
    http.delete(SITE_PATH(), ({ request }) => {
      saveNumbers.push(new URL(request.url).searchParams.get("save_number") ?? "");
      return reply();
    }),
  );
  return saveNumbers;
}

export async function openSite(cache?: Cache) {
  const user = userEvent.setup();
  renderPage(
    <StartValuesProvider values={VALUES}>
      <SitePage name="help-center" />
    </StartValuesProvider>,
    cache,
  );
  await screen.findByRole("heading", { name: "help-center" });
  return user;
}

export const tab = (name: RegExp | string) => screen.getByRole("tab", { name });
export const saveBar = () => screen.queryByRole("group", { name: "저장" });
