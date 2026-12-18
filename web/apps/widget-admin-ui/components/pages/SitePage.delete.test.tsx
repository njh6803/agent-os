// 사이트 지우기(portal-admin 티켓 09, 완성 화면 `mk-delete.dc.html`). 주 이음매다. 페이지를 jsdom 에 그리고 HTTP 만 MSW 가 받는다. 더 보기
// 메뉴의 "사이트 지우기"가 확인 창을 열고, "지우기"가 화면이 읽은 저장 번호와 함께 지우며, 지워지지 않으면 창을 닫지 않고 까닭을 한 줄로 보인다.

import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { unstable_serialize, type Cache } from "swr";
import { describe, expect, test } from "vitest";
import { siteKeys } from "../../hooks/queries/site";
import { pushed } from "../../testing/navigation";
import { envelope, network, operatorPath } from "../../testing/network";
import { siteFixture } from "../../testing/site";
import { openSite, serveDelete, serveSave, serveSite } from "../../testing/sitePage";

const TITLE = "사이트 help-center를 지울까";
const menuButton = () => screen.getByRole("button", { name: "더 보기" });
const dialog = () => screen.queryByRole("dialog", { name: TITLE });
const confirm = () => within(screen.getByRole("dialog", { name: TITLE }));
const noContent = () => new HttpResponse(null, { status: 204 });

async function askToDelete(user: Awaited<ReturnType<typeof openSite>>): Promise<void> {
  await user.click(menuButton());
  await user.click(screen.getByRole("menuitem", { name: "사이트 지우기" }));
}

describe("더 보기 메뉴는", () => {
  test("위젯 테스트 페이지에 담은 사이트에도 담지 않은 사이트에도 서고 사이트 지우기가 든다", async () => {
    serveSite(
      siteFixture({ portal_enabled: false, issuer: null, assurance: null, report_url: null }),
    );
    const user = await openSite();

    await user.click(menuButton());

    expect(screen.getByRole("menuitem", { name: "사이트 지우기" })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: /위젯 테스트 페이지에서 열기/ })).toBeNull();
  });

  test("담은 사이트에서는 위젯 테스트 페이지에서 열기도 든다", async () => {
    serveSite();
    const user = await openSite();

    await user.click(menuButton());

    const names = within(screen.getByRole("menu")).getAllByRole("menuitem");
    expect(names.map((item) => item.textContent)).toEqual([
      "위젯 테스트 페이지에서 열기 (새 탭에서 열림)",
      "사이트 지우기",
    ]);
  });
});

describe("사이트 지우기를 누르면", () => {
  test("확인 창이 사이트 이름과 되돌릴 수 없다는 것을 묻고 포커스가 취소에 선다", async () => {
    serveSite();
    const user = await openSite();

    await askToDelete(user);

    expect(
      confirm().getByText(
        "이 사이트의 위젯 설정과 위젯 테스트 페이지 설정이 지워진다. 이 사이트 이름을 적은 위젯은 위젯 설정을 받지 못하고, 위젯 테스트 페이지에서도 빠진다. 되돌릴 수 없다.",
      ),
    ).toBeTruthy();
    expect(document.activeElement).toBe(confirm().getByRole("button", { name: "취소" }));
    expect(menuButton().getAttribute("aria-expanded")).toBe("false");
  });

  test("취소하면 창이 닫히고 아무것도 지우지 않는다", async () => {
    serveSite();
    const user = await openSite();
    await askToDelete(user);

    await user.click(confirm().getByRole("button", { name: "취소" }));

    expect(dialog()).toBeNull();
    expect(pushed).toEqual([]);
  });

  test("Esc 도 취소다", async () => {
    serveSite();
    const user = await openSite();
    await askToDelete(user);

    await user.keyboard("{Escape}");

    expect(dialog()).toBeNull();
  });
});

describe("지우기를 누르면", () => {
  test("화면이 읽은 저장 번호와 함께 지우고 사이트 목록으로 간다", async () => {
    serveSite();
    const saveNumbers = serveDelete(noContent);
    const user = await openSite();
    await askToDelete(user);

    await user.click(confirm().getByRole("button", { name: "지우기" }));

    await waitFor(() => {
      expect(pushed).toEqual(["/sites"]);
    });
    expect(saveNumbers).toEqual(["7"]);
  });

  test("지운 사이트의 읽은 값을 캐시에서 비운다", async () => {
    serveSite();
    serveDelete(noContent);
    const cache: Cache = new Map();
    const user = await openSite(cache);
    expect(cache.get(unstable_serialize(siteKeys.one("help-center")))?.data).toBeTruthy();
    await askToDelete(user);

    await user.click(confirm().getByRole("button", { name: "지우기" }));

    await waitFor(() => {
      expect(pushed).toEqual(["/sites"]);
    });
    expect(cache.get(unstable_serialize(siteKeys.one("help-center")))?.data).toBeUndefined();
  });

  test("저장하지 않은 바뀜이 있어도 묻지 않고 지운다", async () => {
    serveSite();
    serveDelete(noContent);
    const user = await openSite();
    await user.type(screen.getByRole("textbox", { name: /^에이전트/ }), "-2");
    await askToDelete(user);

    await user.click(confirm().getByRole("button", { name: "지우기" }));

    await waitFor(() => {
      expect(pushed).toEqual(["/sites"]);
    });
    expect(screen.queryByRole("dialog", { name: "저장하지 않은 바뀜이 있다" })).toBeNull();
  });

  test("그 화면에서 저장한 뒤에는 서버가 돌려준 새 저장 번호를 보낸다", async () => {
    serveSite();
    serveSave(() => HttpResponse.json(siteFixture({ save_number: "8" })));
    const saveNumbers = serveDelete(noContent);
    const user = await openSite();
    await user.type(screen.getByRole("textbox", { name: /^에이전트/ }), "-2");
    await user.click(screen.getByRole("button", { name: "저장" }));
    await screen.findByText(/저장했다/);
    await askToDelete(user);

    await user.click(confirm().getByRole("button", { name: "지우기" }));

    await waitFor(() => {
      expect(saveNumbers).toEqual(["8"]);
    });
  });

  test("이미 지워진 사이트(404)도 목록으로 보낸다. 바라던 결과가 이미 서 있다", async () => {
    serveSite();
    serveDelete(() => HttpResponse.json(envelope("not_found", "없다"), { status: 404 }));
    const user = await openSite();
    await askToDelete(user);

    await user.click(confirm().getByRole("button", { name: "지우기" }));

    await waitFor(() => {
      expect(pushed).toEqual(["/sites"]);
    });
  });

  test("보내는 동안 지우기는 불러오는 중이고 취소는 막힌다", async () => {
    serveSite();
    let release: (response: Response) => void = () => undefined;
    serveDelete(
      () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    );
    const user = await openSite();
    await askToDelete(user);

    await user.click(confirm().getByRole("button", { name: "지우기" }));

    expect(confirm().getByRole("button", { name: "지우기" }).getAttribute("aria-busy")).toBe(
      "true",
    );
    expect(confirm().getByRole("button", { name: "취소" })).toHaveProperty("disabled", true);
    release(noContent());
    await waitFor(() => {
      expect(pushed).toEqual(["/sites"]);
    });
  });

  test("보내는 동안에는 Esc 를 눌러도 창이 닫히지 않는다", async () => {
    serveSite();
    let release: (response: Response) => void = () => undefined;
    serveDelete(
      () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    );
    const user = await openSite();
    await askToDelete(user);
    await user.click(confirm().getByRole("button", { name: "지우기" }));

    await user.keyboard("{Escape}");

    expect(dialog()).not.toBeNull();
    release(noContent());
    await waitFor(() => {
      expect(pushed).toEqual(["/sites"]);
    });
  });
});

describe("지워지지 않으면 창을 닫지 않고 단추 위에 까닭을 한 줄로 보인다", () => {
  test("저장 번호가 다르면 까닭을 알리고 지우기를 끄고 취소만 남긴다", async () => {
    serveSite();
    serveDelete(() =>
      HttpResponse.json(envelope("conflict", "저장 번호가 다르다"), { status: 409 }),
    );
    const user = await openSite();
    await askToDelete(user);

    await user.click(confirm().getByRole("button", { name: "지우기" }));

    expect(
      await screen.findByText(
        "다른 계정이 이 사이트를 먼저 고쳤다. 창을 닫고 새로 불러온 뒤 다시 지운다.",
      ),
    ).toBeTruthy();
    expect(confirm().getByRole("button", { name: "지우기" })).toHaveProperty("disabled", true);
    expect(confirm().getByRole("button", { name: "취소" })).toHaveProperty("disabled", false);
    expect(pushed).toEqual([]);
  });

  test("지우기가 꺼져도 포커스는 창 안의 취소에 남는다", async () => {
    serveSite();
    serveDelete(() =>
      HttpResponse.json(envelope("conflict", "저장 번호가 다르다"), { status: 409 }),
    );
    const user = await openSite();
    await askToDelete(user);

    await user.click(confirm().getByRole("button", { name: "지우기" }));

    await screen.findByText(
      "다른 계정이 이 사이트를 먼저 고쳤다. 창을 닫고 새로 불러온 뒤 다시 지운다.",
    );
    expect(document.activeElement).toBe(confirm().getByRole("button", { name: "취소" }));
  });

  test("요청이 실패하면 까닭을 알리고 지우기를 다시 누를 수 있다", async () => {
    serveSite();
    let attempts = 0;
    serveDelete(() => {
      attempts += 1;
      return attempts === 1 ? new HttpResponse(null, { status: 500 }) : noContent();
    });
    const user = await openSite();
    await askToDelete(user);

    await user.click(confirm().getByRole("button", { name: "지우기" }));

    expect(await screen.findByText("지우지 못했다. 잠시 뒤 다시 지운다.")).toBeTruthy();
    expect(pushed).toEqual([]);
    expect(confirm().getByRole("button", { name: "지우기" })).toHaveProperty("disabled", false);
    await user.click(confirm().getByRole("button", { name: "지우기" }));
    await waitFor(() => {
      expect(pushed).toEqual(["/sites"]);
    });
    expect(screen.queryByText("지우지 못했다. 잠시 뒤 다시 지운다.")).toBeNull();
  });

  test("로그인이 끝났으면 까닭을 알린다", async () => {
    serveSite();
    serveDelete(() => new HttpResponse(null, { status: 401 }));
    network.use(
      http.post(operatorPath("/refresh"), () =>
        HttpResponse.json(envelope("unauthorized", "로그인하지 않았다"), { status: 401 }),
      ),
    );
    const user = await openSite();
    await askToDelete(user);

    await user.click(confirm().getByRole("button", { name: "지우기" }));

    expect(
      await screen.findByText("로그인이 끝났다. 관리 화면에서 다시 로그인한 뒤 지운다."),
    ).toBeTruthy();
    expect(pushed).toEqual([]);
  });

  test("까닭 글은 알림으로 읽힌다", async () => {
    serveSite();
    serveDelete(() => new HttpResponse(null, { status: 500 }));
    const user = await openSite();
    await askToDelete(user);

    await user.click(confirm().getByRole("button", { name: "지우기" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "지우지 못했다. 잠시 뒤 다시 지운다.",
    );
  });

  test("창을 닫았다가 다시 열면 지난 까닭이 남아 있지 않다", async () => {
    serveSite();
    serveDelete(() => new HttpResponse(null, { status: 500 }));
    const user = await openSite();
    await askToDelete(user);
    await user.click(confirm().getByRole("button", { name: "지우기" }));
    await screen.findByText("지우지 못했다. 잠시 뒤 다시 지운다.");
    await user.click(confirm().getByRole("button", { name: "취소" }));

    await askToDelete(user);

    expect(screen.queryByText("지우지 못했다. 잠시 뒤 다시 지운다.")).toBeNull();
  });
});
