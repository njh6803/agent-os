// 로그인 서버 등록 화면에서 저장하지 않고 떠날 때(portal-login-admin 티켓 07). 사이트 화면과 같은 확인 창이 뜨고, 등록하는 중에 떠난
// 운영자를 늦게 온 성공 답이 새 항목의 화면으로 끌어오지 않는다.

import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { type Cache, SWRConfig } from "swr";
import { describe, expect, test } from "vitest";
import { useLoginServers } from "../../hooks/queries/loginServers";
import { pushed } from "../../testing/navigation";
import { network } from "../../testing/network";
import {
  ADDRESSES,
  created,
  fillReceived,
  LOGIN_SERVERS,
  loginServerFixture,
  nameField,
  openNewLoginServer,
  registerButton,
  serveAddresses,
  serveRegister,
} from "../../testing/newLoginServerPage";
import { NewLoginServerPage } from "./NewLoginServerPage";

describe("적은 값이 있는 채 떠나려 하면", () => {
  test("확인 창이 뜨고 머무르면 그대로 남는다", async () => {
    serveAddresses();
    const user = await openNewLoginServer();
    await user.type(nameField(), "corp");

    await user.click(screen.getByRole("link", { name: "로그인 서버 목록" }));

    const dialog = screen.getByRole("dialog", { name: "저장하지 않은 바뀜이 있다" });
    expect(dialog.textContent).toContain("바뀐 칸 1개를 저장하지 않았다.");
    await user.click(within(dialog).getByRole("button", { name: "머무르기" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByDisplayValue("corp")).toBeTruthy();
  });

  test("아무것도 적지 않았으면 묻지 않는다", async () => {
    serveAddresses();
    const user = await openNewLoginServer();

    await user.click(screen.getByRole("link", { name: "로그인 서버 목록" }));

    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

/** 목록 화면처럼 같은 키를 읽는 것. 등록이 끝나 목록을 다시 읽었는지 보인다. */
function Listing() {
  const { data } = useLoginServers();
  return <p>{data === undefined ? "읽는 중" : `항목 ${String(data.login_servers.length)}개`}</p>;
}

describe("등록하는 중에 화면을 떠나면", () => {
  test("등록이 끝나도 항목의 화면으로 보내지 않고 새 항목이 든 목록을 다시 읽는다", async () => {
    const items: ReturnType<typeof loginServerFixture>[] = [];
    network.use(
      http.get(LOGIN_SERVERS(), () =>
        HttpResponse.json({ login_servers: items, addresses: ADDRESSES }),
      ),
    );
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
        <NewLoginServerPage />
      </SWRConfig>,
    );
    await screen.findByRole("heading", { name: "로그인 서버 등록" });
    await fillReceived(user);
    await user.click(registerButton());
    view.rerender(
      <SWRConfig value={config}>
        <Listing />
      </SWRConfig>,
    );
    await screen.findByText("항목 0개");

    items.push(loginServerFixture("corp"));
    release(created());

    // 새 항목이 보이면 등록의 답을 받아 훅이 다시 읽기를 일으킨 것이다. 그 뒤에 이동 여부가 정해진다.
    await screen.findByText("항목 1개");
    await act(async () => {
      await Promise.resolve();
    });
    expect(pushed).toEqual([]);
  });
});
