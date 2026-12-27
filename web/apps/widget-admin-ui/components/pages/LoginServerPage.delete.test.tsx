// 로그인 서버 지우기(portal-login-admin 티켓 09, 명세 "지우기", 완성 화면 `mk-dialogs.dc.html`). 쓰는 사이트가 있으면
// 지울 수 없다고 하고 없으면 묻는다. 지우는 사이의 거절(쓰는 사이트, 낡은 저장 번호, 실패, 로그인 끝남)도 창이 말한다. 페이지를 jsdom
// 에 그리고 HTTP 만 MSW 가 받는다.

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { type Cache, SWRConfig, unstable_serialize } from "swr";
import { describe, expect, test } from "vitest";
import { loginServerKeys } from "../../hooks/queries/loginServers";
import {
  askToDelete,
  conflict,
  detailOf,
  inUse,
  openLoginServer,
  saveButton,
  serveDelete,
  serveLoginServer,
} from "../../testing/loginServerPage";
import { pushed } from "../../testing/navigation";
import { envelope, network, operatorPath } from "../../testing/network";
import { nameField } from "../../testing/newLoginServerPage";
import { renderPage } from "../../testing/render";
import { LoginServerPage } from "./LoginServerPage";
import { OperatorScreen } from "./OperatorScreen";

const ASK = "로그인 서버 corp를 지울까";
const CANNOT = "로그인 서버 corp를 지울 수 없다";

const unused = () => detailOf({ sites: [] });
const deleted = () => new HttpResponse(null, { status: 204 });
const dialog = (name: string) => screen.getByRole("dialog", { name });
const button = (title: string, name: string) => within(dialog(title)).getByRole("button", { name });

/**
 * `corp` 화면을 열고, 다른 화면으로 옮겨 간 것처럼 화면만 치우는 함수(`leave`)와 다시 돌아오는 함수(`comeBack`)를 함께 준다. 지운
 * 뒤에는 화면이 읽은 값을 떠날 때 비우는데, 실제 앱의 SWR 캐시는 화면보다 오래 산다. 화면만 치우지 않고 시험이 끝에 통째로 걷으면
 * 캐시가 먼저 사라진다. 시험은 곧바로 돌아오므로 겹친 요청을 합치는 시간(`dedupingInterval`)을 없애 다시 읽게 한다.
 */
async function openCorp(cache: Cache = new Map()) {
  const config = { provider: () => cache, dedupingInterval: 0 };
  const user = userEvent.setup();
  const page = (
    <SWRConfig value={config}>
      <LoginServerPage name="corp" />
    </SWRConfig>
  );
  const view = render(page);
  await screen.findByRole("heading", { level: 1, name: "corp" });
  const leave = () => {
    view.rerender(
      <SWRConfig value={config}>
        <p>목록</p>
      </SWRConfig>,
    );
  };
  const comeBack = () => {
    view.rerender(page);
  };
  return { user, leave, comeBack };
}

/** 쓰는 사이트가 없는 항목을 열고 지우기 창을 띄운 뒤 "지우기"를 누른다. */
async function removeWith(reply: () => Response | Promise<Response>) {
  serveLoginServer("corp", unused());
  const saveNumbers = serveDelete("corp", reply);
  const page = await openCorp();
  await askToDelete(page.user);
  await page.user.click(button(ASK, "지우기"));
  return { ...page, saveNumbers };
}

describe("지우기 창", () => {
  test("쓰는 사이트가 있으면 지울 수 없다고 하고 그 사이트로 가는 링크를 둔다", async () => {
    serveLoginServer("corp", detailOf());
    const saveNumbers = serveDelete("corp", deleted);
    const user = await openLoginServer();

    await askToDelete(user);

    expect(dialog(CANNOT).textContent).toContain(
      "아래 사이트 2개가 쓰고 있다. 사이트에서 다른 로그인 서버를 고르거나 비운 뒤에 지운다.",
    );
    const links = within(dialog(CANNOT)).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/sites/help-center",
      "/sites/intranet",
    ]);
    expect(within(dialog(CANNOT)).queryByRole("button", { name: "지우기" })).toBeNull();

    await user.click(button(CANNOT, "닫기"));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(saveNumbers).toEqual([]);
  });

  test("쓰는 사이트가 없으면 무엇이 지워지는지 말하고 묻는다", async () => {
    serveLoginServer("corp", unused());
    const user = await openLoginServer();

    await askToDelete(user);

    expect(dialog(ASK).textContent).toContain("저장해 둔 비밀 값도 함께 지워진다. 되돌릴 수 없다.");
  });

  test("취소하면 지우지 않고 더 보기로 돌아간다", async () => {
    serveLoginServer("corp", unused());
    const saveNumbers = serveDelete("corp", deleted);
    const user = await openLoginServer();
    await askToDelete(user);

    await user.click(button(ASK, "취소"));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(saveNumbers).toEqual([]);
    expect(pushed).toEqual([]);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "더 보기" }));
  });

  test("고친 값이 있어도 지우면 저장 번호를 싣고 목록으로 간다", async () => {
    serveLoginServer("corp", unused());
    const saveNumbers = serveDelete("corp", deleted);
    const { user, leave } = await openCorp();
    await user.type(nameField(), "-2");

    await askToDelete(user);
    await user.click(button(ASK, "지우기"));

    await waitFor(() => {
      expect(pushed).toEqual(["/login-servers"]);
    });
    expect(saveNumbers).toEqual(["7"]);
    leave();
  });

  test("이미 지워진 항목이면 지워진 것으로 보고 목록으로 간다", async () => {
    const { leave } = await removeWith(() =>
      HttpResponse.json(envelope("not_found", "없다"), { status: 404 }),
    );

    await waitFor(() => {
      expect(pushed).toEqual(["/login-servers"]);
    });
    leave();
  });

  test("지우는 동안 취소할 수 없다", async () => {
    let release: (response: Response) => void = () => undefined;
    const { leave } = await removeWith(
      () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    );

    expect(button(ASK, "취소")).toHaveProperty("disabled", true);
    expect(button(ASK, "지우기").getAttribute("aria-busy")).toBe("true");
    release(deleted());
    await waitFor(() => {
      expect(pushed).toEqual(["/login-servers"]);
    });
    leave();
  });

  test("지우는 사이에 사이트가 골랐으면 창이 지울 수 없다로 바뀌고 서버가 답한 사이트를 보인다", async () => {
    const { user } = await removeWith(() => inUse("lab"));

    const changed = await screen.findByRole("dialog", { name: CANNOT });

    expect(changed.textContent).toContain("아래 사이트 1개가 쓰고 있다.");
    expect(within(changed).getByRole("link", { name: "lab" }).getAttribute("href")).toBe(
      "/sites/lab",
    );
    // 새 창이라 첫 조작 요소(사이트 링크)에 초점이 선다.
    expect(document.activeElement).toBe(within(changed).getByRole("link", { name: "lab" }));
    await user.click(within(changed).getByRole("button", { name: "닫기" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("다른 계정이 먼저 고쳤으면 그렇게 말하고 지우기를 끈다", async () => {
    await removeWith(conflict);

    expect((await screen.findByRole("alert")).textContent).toBe(
      "다른 계정이 이 로그인 서버를 먼저 고쳤다. 창을 닫고 새로 불러온 뒤 다시 지운다.",
    );
    expect(button(ASK, "지우기")).toHaveProperty("disabled", true);
    expect(document.activeElement).toBe(button(ASK, "취소"));
    expect(pushed).toEqual([]);
  });

  test("지우지 못했으면 그렇게 말하고 다시 누를 수 있다", async () => {
    await removeWith(() => new HttpResponse("broken", { status: 500 }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "지우지 못했다. 잠시 뒤 다시 지운다.",
    );
    expect(button(ASK, "지우기")).toHaveProperty("disabled", false);
  });

  test("로그인이 끝났으면 창이 닫히지 않고 다시 로그인하라고 말한다", async () => {
    network.use(
      http.get(operatorPath("/me"), () => HttpResponse.json({ name: "ops-lead" })),
      http.post(operatorPath("/refresh"), () =>
        HttpResponse.json(envelope("unauthorized", "로그인하지 않았다"), { status: 401 }),
      ),
    );
    serveLoginServer("corp", unused());
    serveDelete("corp", () => new HttpResponse(null, { status: 401 }));
    const user = userEvent.setup();
    renderPage(
      <OperatorScreen>
        <LoginServerPage name="corp" />
      </OperatorScreen>,
    );
    await screen.findByRole("heading", { level: 1, name: "corp" });
    await askToDelete(user);

    await user.click(button(ASK, "지우기"));

    expect(
      await screen.findByText("로그인이 끝났다. 관리 화면에서 다시 로그인한 뒤 지운다."),
    ).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "로그인이 필요하다" })).toBeNull();
    expect(pushed).toEqual([]);
  });

  test("사이트를 옮기고 돌아오면 창들이 새로 읽은 쓰는 사이트를 따른다", async () => {
    serveLoginServer("corp", detailOf(), unused());
    const cache: Cache = new Map();
    const { user, leave, comeBack } = await openCorp(cache);
    leave();

    // 캐시의 옛 값(사이트 둘)으로 먼저 서고, 뒤에서 새 값(사이트 없음)을 받는다.
    comeBack();
    await waitFor(() => {
      expect(cache.get(unstable_serialize(loginServerKeys.one("corp")))?.data).toEqual(unused());
    });

    expect(screen.queryByRole("link", { name: "help-center" })).toBeNull();
    await askToDelete(user);
    await user.click(button(ASK, "취소"));
    await user.type(nameField(), "-2");
    await user.click(saveButton());
    expect(screen.getByRole("dialog").textContent).not.toContain("help-center");
  });

  test("지운 뒤 화면을 떠나면 읽어 둔 값을 비운다", async () => {
    serveLoginServer("corp", unused());
    serveDelete("corp", deleted);
    const cache: Cache = new Map();
    const { user, leave } = await openCorp(cache);
    await askToDelete(user);
    await user.click(button(ASK, "지우기"));
    await waitFor(() => {
      expect(pushed).toEqual(["/login-servers"]);
    });
    network.use(
      http.get(operatorPath("/login-servers/corp"), () =>
        HttpResponse.json(envelope("not_found", "없다"), { status: 404 }),
      ),
    );

    leave();

    await waitFor(() => {
      expect(cache.get(unstable_serialize(loginServerKeys.one("corp")))?.data).toBeUndefined();
    });
  });
});
