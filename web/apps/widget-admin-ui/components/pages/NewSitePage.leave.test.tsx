// 등록하는 중에 화면을 떠났을 때(portal-admin 티켓 09). 등록 요청은 취소되지 않으므로 서버에서는 등록이 끝난다. 그러나 운영자는 이미 다른
// 화면에 있으므로 늦게 온 성공 답이 그를 새 사이트의 화면으로 끌어오지 않아야 한다. 페이지를 jsdom 에 그리고 HTTP 만 MSW 가 받는다.

import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type Cache, SWRConfig, unstable_serialize } from "swr";
import { describe, expect, test } from "vitest";
import { siteKeys } from "../../hooks/queries/site";
import { pushed } from "../../testing/navigation";
import { created, fillRequired, serveRegister } from "../../testing/newSitePage";
import { NewSitePage } from "./NewSitePage";

describe("등록하는 중에 화면을 떠나면", () => {
  test("등록이 끝나도 사이트 화면으로 보내지 않는다", async () => {
    let release: (response: Response) => void = () => undefined;
    serveRegister(
      () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    );
    const cache: Cache = new Map();
    const config = { provider: () => cache };
    const user = userEvent.setup();
    // 화면만 갈아 끼운다. SWR 설정까지 내리면 캐시의 전역 상태가 사라져 늦은 갱신이 시험 도구 때문에 실패한다.
    const view = render(
      <SWRConfig value={config}>
        <NewSitePage />
      </SWRConfig>,
    );
    await screen.findByRole("heading", { name: "사이트 등록" });
    await fillRequired(user);
    await user.click(
      within(screen.getByRole("group", { name: "저장" })).getByRole("button", { name: "등록" }),
    );
    view.rerender(
      <SWRConfig value={config}>
        <p>사이트 목록</p>
      </SWRConfig>,
    );

    release(created("new-site"));

    // 등록이 끝났다는 표지는 읽은 값이 그 이름의 키에 들어간 것이다. 훅이 그 일을 마친 뒤에 이동 여부가 정해진다.
    await waitFor(() => {
      expect(cache.get(unstable_serialize(siteKeys.one("new-site")))?.data).toBeTruthy();
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(pushed).toEqual([]);
  });
});
