// 페이지 테스트의 격리. 테스트마다 그린 것을 걷고, 핸들러를 되돌리고, 주소를 처음으로 되돌린다. SWR 캐시는 render.tsx 가 그릴
// 때마다 새로 둔다.
//
// 처리하지 않은 요청은 에러다. "error" 전략은 그 요청을 네트워크 에러로 끝내고 콘솔에 찍기만 해서, 화면이 그것을 "확인하지
// 못했다"로 보이면 테스트는 초록일 수 있다. 그래서 사건으로 받아 적고 테스트가 끝날 때 비어 있는지 본다. 화면이 부르지 말아야 할
// 경로를 부르면 그 테스트가 빨갛다.

import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, expect, vi } from "vitest";
import { pushed, replaced } from "./navigation";
import { network, unhandled } from "./network";

// 앱 라우터가 없는 jsdom 에서 `useRouter` 는 던진다. 코드로 옮겨 가는 이동(`push`, `replace`)을 `pushed`, `replaced` 에 적어 시험이 본다.
// `usePathname` 은 jsdom 의 지금 주소를 돌려준다. 시험은 `history.replaceState` 로 주소를 고른다.
vi.mock("next/navigation", () => ({
  usePathname: () => location.pathname,
  useRouter: () => ({
    push: (href: string) => {
      pushed.push(href);
    },
    replace: (href: string) => {
      replaced.push(href);
    },
  }),
}));

beforeAll(() => {
  network.events.on("request:unhandled", ({ request }) => {
    unhandled.push(`${request.method} ${request.url}`);
  });
  network.listen({ onUnhandledFrame: "error" });
});

afterEach(() => {
  cleanup();
  pushed.length = 0;
  replaced.length = 0;
  network.resetHandlers();
  history.replaceState(null, "", "/");
  expect(unhandled.splice(0), "처리하지 않은 요청이 있다").toEqual([]);
});

afterAll(() => {
  network.close();
});
