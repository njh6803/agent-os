// 사이트 지우기와 등록이 사이트 목록의 읽은 값을 비운 뒤(portal-admin 티켓 09), 목록으로 곧바로 돌아오면 목록을 다시 읽는지 본다.
// SWR 은 같은 키를 막 읽었으면 일정 시간 다시 읽지 않는데(중복 요청 표지), 값만 비우고 표지를 두면 낡은 값이 되살아나거나 화면이 읽는 중으로
// 남는다. 실제 앱에서는 SWR 설정이 계속 떠 있으므로 시험도 설정을 둔 채 목록 화면만 갈아 끼운다(설정을 내리면 표지도 함께 지워진다).
// HTTP 만 MSW 가 받는다.

import { act, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { type Cache, SWRConfig } from "swr";
import { describe, expect, test } from "vitest";
import type { DeleteResult, SaveResult, SiteCreate } from "../../../api/site";
import { created, serveRegister } from "../../../testing/newSitePage";
import { network, operatorPath } from "../../../testing/network";
import { siteFixture } from "../../../testing/site";
import { serveDelete } from "../../../testing/sitePage";
import { useSites } from "../sites";
import { useDeleteSite, useRegisterSite } from ".";

const actions: {
  remove: (saveNumber: string) => Promise<DeleteResult>;
  register: (body: SiteCreate) => Promise<SaveResult>;
} = {
  remove: () => Promise.reject(new Error("아직 그려지지 않았다")),
  register: () => Promise.reject(new Error("아직 그려지지 않았다")),
};

/** 언제나 떠 있는 쪽. 처리기를 시험에 내놓는다. */
function Actions() {
  actions.remove = useDeleteSite("help-center");
  actions.register = useRegisterSite();
  return null;
}

function Listing() {
  const { data } = useSites();
  return <p>{data === undefined ? "읽는 중" : `${String(data.length)}줄`}</p>;
}

function Tree({ cache, listed }: { readonly cache: Cache; readonly listed: boolean }) {
  return (
    <SWRConfig value={{ provider: () => cache }}>
      <Actions />
      {listed ? <Listing /> : null}
    </SWRConfig>
  );
}

function serveList(): { readonly calls: () => number } {
  let calls = 0;
  network.use(
    http.get(operatorPath("/sites"), () => {
      calls += 1;
      return HttpResponse.json({ sites: [] });
    }),
  );
  return { calls: () => calls };
}

/** 목록을 읽어 보인 뒤 떠난다. */
async function readThenLeave(cache: Cache) {
  const view = render(<Tree cache={cache} listed />);
  await screen.findByText("0줄");
  view.rerender(<Tree cache={cache} listed={false} />);
  return view;
}

describe("목록을 막 읽은 직후에", () => {
  test("사이트를 지우고 곧바로 목록으로 돌아오면 목록을 다시 읽는다", async () => {
    const list = serveList();
    serveDelete(() => new HttpResponse(null, { status: 204 }));
    const cache: Cache = new Map();
    const view = await readThenLeave(cache);

    await act(async () => {
      await actions.remove("7");
    });
    view.rerender(<Tree cache={cache} listed />);

    await waitFor(() => {
      expect(list.calls()).toBe(2);
    });
    expect(await screen.findByText("0줄")).toBeTruthy();
  });

  test("사이트를 등록하고 곧바로 목록으로 돌아오면 새 사이트가 든 목록을 다시 읽는다", async () => {
    const list = serveList();
    serveRegister(() => created("new-site"));
    const cache: Cache = new Map();
    const view = await readThenLeave(cache);
    // 등록 요청의 본문은 이 시험이 보는 것이 아니다. 서버는 어떤 본문에도 같은 답을 준다.
    const body: SiteCreate = siteFixture({ name: "new-site" });

    await act(async () => {
      await actions.register(body);
    });
    view.rerender(<Tree cache={cache} listed />);

    await waitFor(() => {
      expect(list.calls()).toBe(2);
    });
  });
});
