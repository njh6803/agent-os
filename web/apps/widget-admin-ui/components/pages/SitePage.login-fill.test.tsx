// 사이트 화면에서 로그인 서버를 고르면 "로그인과 로그아웃" 탭의 두 주소가 채워지고 비워지는 일과, 그것을 알리는 글, 주소가 맞지 않을 때의
// 글, 채우지 못할 때의 글(portal-login-admin 티켓 11). 페이지를 jsdom 에 그리고 HTTP 만 MSW 가 받는다. 채우는 규칙은 화면에만 있어
// 여기서 본다. 등록 화면은 `NewSitePage.login-server.test.tsx` 가 본다.

import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, test } from "vitest";
import { LOGIN_SERVER_LIST, serveLoginServers } from "../../testing/loginServers";
import { ADDRESSES } from "../../testing/newLoginServerPage";
import { envelope, network } from "../../testing/network";
import { siteFixture, type Site } from "../../testing/site";
import { openSite, saveBar, serveSave, serveSite, tab } from "../../testing/sitePage";

const PORTAL_TAB = /^위젯 테스트 페이지/;
const LOGIN_TAB = /^로그인과 로그아웃/;

const BOTH_FILLED = '"로그인과 로그아웃" 탭의 로그인 주소와 로그아웃 주소를 채웠다.';
const ONLY_LOGIN =
  '"로그인과 로그아웃" 탭의 로그인 주소를 채웠다. 다른 주소는 적어 둔 값 그대로다.';
const ONLY_LOGOUT =
  '"로그인과 로그아웃" 탭의 로그아웃 주소를 채웠다. 다른 주소는 적어 둔 값 그대로다.';
const CLEARED = '"로그인과 로그아웃" 탭에서 화면이 채웠던 주소를 비웠다.';
const KEPT =
  '로그인 주소와 로그아웃 주소를 그대로 뒀다. 이 사이트에서 로그인을 받지 않으려면 "로그인과 로그아웃" 탭에서 두 주소를 직접 지운다.';
const WRONG_LOGIN =
  "로그인 주소가 이 로그인 서버의 주소와 다르다. 위젯의 로그인 단추가 다른 곳을 연다.";
const WRONG_METHOD =
  '이 로그인 서버는 로그인 서버에서도 함께 로그아웃한다. "로그아웃을 부르는 방법"을 "새 창으로 열기"로 골라야 그렇게 된다.';
const NO_TEMPLATE =
  "위젯 테스트 페이지의 서버가 답하지 않아 로그인 주소와 로그아웃 주소를 채우지 못한다.";
const NOT_ACCEPTED =
  "위젯 테스트 페이지의 주소가 https://로 시작하지 않아 로그인 주소와 로그아웃 주소를 채우지 않는다.";
const FILL_HELP =
  '고르면 "로그인과 로그아웃" 탭의 로그인 주소와 로그아웃 주소가 비어 있을 때 채워진다.';

const loginOf = (name: string) => `https://agent.example.com/portal/login/${name}`;
const logoutOf = (name: string) => `https://agent.example.com/portal/logout/${name}`;
const OWN_LOGIN = "https://help.example.com/widget-login";
const OWN_LOGOUT = "https://help.example.com/api/logout";

/** 로그인 주소와 로그아웃 주소가 비어 있는 사이트. */
const blank = (overrides: Partial<Site> = {}) =>
  siteFixture({ login_url: null, logout_url: null, ...overrides });

/** 화면이 `corp` 의 주소를 채워 저장한 사이트. */
const filledWithCorp = (overrides: Partial<Site> = {}) =>
  siteFixture({
    login_server: "corp",
    login_url: loginOf("corp"),
    logout_url: logoutOf("corp"),
    ...overrides,
  });

const select = () => screen.getByRole<HTMLSelectElement>("combobox", { name: /^로그인 서버/ });
const assurance = (name: RegExp) => screen.getByRole("radio", { name });
const included = () => screen.getByRole("checkbox", { name: /^위젯 테스트 페이지에 담는다/ });
const loginUrl = () => screen.getByRole<HTMLInputElement>("textbox", { name: /^로그인 주소/ });
const logoutUrl = () => screen.getByRole<HTMLInputElement>("textbox", { name: /^로그아웃 주소/ });
const method = (name: RegExp) => screen.getByRole<HTMLInputElement>("radio", { name });

/** 화면이 한 일을 알리는 글. 글이 든 알림 자리(`role="status"`)에서 맞지 않는다는 글의 자리는 뺀다. */
const notes = () =>
  screen
    .queryAllByRole("status")
    .map((region) => region.textContent)
    .filter(
      (text) => text !== "" && !text.startsWith(WRONG_LOGIN) && !text.startsWith(WRONG_METHOD),
    );

type User = Awaited<ReturnType<typeof openSite>>;

/** 사이트를 열고 "위젯 테스트 페이지" 탭을 고른 뒤 목록을 받을 때까지 기다린다. */
async function openPortalTab(site: Site, first = "corp") {
  serveSite(site);
  const user = await openSite();
  await user.click(tab(PORTAL_TAB));
  await screen.findByRole("option", { name: first });
  return user;
}

/** "로그인과 로그아웃" 탭의 두 주소와 부르는 방법을 읽고 "위젯 테스트 페이지" 탭으로 돌아온다. */
async function loginTab(user: User) {
  await user.click(tab(LOGIN_TAB));
  const read = {
    login: loginUrl().value,
    logout: logoutUrl().value,
    method: method(/^새 창으로 열기/).checked ? "new_window" : "background",
  };
  await user.click(tab(PORTAL_TAB));
  return read;
}

const serveCorpAndPartner = () => {
  serveLoginServers(["corp", "partner"], { together: ["corp"] });
};

describe("로그인 서버를 고르면", () => {
  test("빈 두 주소가 채워지고 함께 로그아웃하는 항목이면 새 창으로 열기가 된다. 바뀜이 붙고 되돌리기가 함께 되돌린다", async () => {
    serveCorpAndPartner();
    const user = await openPortalTab(blank());
    expect(notes()).toEqual([]);

    await user.selectOptions(select(), "corp");

    expect(notes()).toEqual([BOTH_FILLED]);
    expect(tab(/^로그인과 로그아웃 바뀐 칸 3개/)).toBeTruthy();
    expect(
      within(screen.getByRole("group", { name: "저장" })).getByText("바뀐 칸 4개"),
    ).toBeTruthy();
    expect(await loginTab(user)).toEqual({
      login: loginOf("corp"),
      logout: logoutOf("corp"),
      method: "new_window",
    });

    await user.click(screen.getByRole("button", { name: "되돌리기" }));

    expect(saveBar()).toBeNull();
    expect(notes()).toEqual([]);
    expect(await loginTab(user)).toEqual({ login: "", logout: "", method: "background" });
  });

  test("위젯 테스트 페이지에서만 로그아웃하는 항목이면 창 없이 부르기가 된다", async () => {
    serveCorpAndPartner();
    const user = await openPortalTab(blank({ logout_method: "new_window" }));

    await user.selectOptions(select(), "partner");

    expect(await loginTab(user)).toEqual({
      login: loginOf("partner"),
      logout: logoutOf("partner"),
      method: "background",
    });
  });

  test("손으로 적은 로그아웃 주소는 두고 빈 로그인 주소만 채운다. 부르는 방법도 둔다", async () => {
    serveCorpAndPartner();
    const user = await openPortalTab(siteFixture({ login_url: null }));

    await user.selectOptions(select(), "corp");

    expect(notes()).toEqual([ONLY_LOGIN]);
    expect(await loginTab(user)).toEqual({
      login: loginOf("corp"),
      logout: OWN_LOGOUT,
      method: "background",
    });
  });

  test("손으로 적은 로그인 주소는 두고 빈 로그아웃 주소만 채운다. 부르는 방법은 맞춘다", async () => {
    serveCorpAndPartner();
    const user = await openPortalTab(siteFixture({ logout_url: null }));

    await user.selectOptions(select(), "corp");

    expect(notes()).toEqual([ONLY_LOGOUT]);
    expect(await loginTab(user)).toEqual({
      login: OWN_LOGIN,
      logout: logoutOf("corp"),
      method: "new_window",
    });
  });

  test("다른 것으로 바꾸면 앞서 고른 것의 주소와 같은 칸만 새 주소가 된다", async () => {
    serveCorpAndPartner();
    const user = await openPortalTab(filledWithCorp({ logout_url: OWN_LOGOUT }));

    await user.selectOptions(select(), "partner");

    expect(notes()).toEqual([ONLY_LOGIN]);
    expect(await loginTab(user)).toEqual({
      login: loginOf("partner"),
      logout: OWN_LOGOUT,
      method: "background",
    });
  });

  test("두 주소를 모두 손으로 적었으면 아무 칸도 건드리지 않고 알리는 글도 없다", async () => {
    serveCorpAndPartner();
    const user = await openPortalTab(siteFixture());

    await user.selectOptions(select(), "corp");

    expect(notes()).toEqual([]);
    expect(await loginTab(user)).toEqual({
      login: OWN_LOGIN,
      logout: OWN_LOGOUT,
      method: "background",
    });
  });

  test("알리는 글의 자리는 글이 없을 때도 그려져 있고, 저장하면 글이 걷힌다", async () => {
    serveCorpAndPartner();
    serveSave(() => HttpResponse.json(filledWithCorp({ save_number: "8" })));
    const user = await openPortalTab(blank());
    const regions = screen.getAllByRole("status");

    await user.selectOptions(select(), "corp");

    // 글이 든 자리는 고르기 전부터 있던 자리다(화면 읽기 프로그램이 바뀜을 읽으려면 그래야 한다).
    expect(regions.some((region) => region.textContent === BOTH_FILLED)).toBe(true);
    await user.click(
      within(screen.getByRole("group", { name: "저장" })).getByRole("button", { name: "저장" }),
    );

    await waitFor(() => {
      expect(saveBar()).toBeNull();
    });
    expect(screen.queryByText(BOTH_FILLED)).toBeNull();
  });

  test("건드린 칸이 없는 고침과 고름은 앞의 글을 바꾸지 않는다", async () => {
    serveCorpAndPartner();
    const user = await openPortalTab(blank());
    await user.selectOptions(select(), "corp");

    await user.click(tab(LOGIN_TAB));
    await user.clear(loginUrl());
    await user.type(loginUrl(), OWN_LOGIN);
    await user.clear(logoutUrl());
    await user.type(logoutUrl(), OWN_LOGOUT);
    await user.click(tab(PORTAL_TAB));
    await user.selectOptions(select(), "partner");

    expect(notes()).toEqual([BOTH_FILLED]);
  });

  test("담지 않았다가 다시 담아 칸이 다시 서도, 그 아래의 글은 전부터 있던 자리에 선다", async () => {
    serveCorpAndPartner();
    const user = await openPortalTab(filledWithCorp());
    await user.click(included());
    const regions = screen.getAllByRole("status");

    await user.click(included());

    expect(regions.some((region) => region.textContent === BOTH_FILLED)).toBe(true);
  });

  test("이어서 다른 것을 골라 글이 같아도, 화면 읽기 프로그램이 다시 읽도록 글을 새로 넣는다", async () => {
    serveCorpAndPartner();
    const user = await openPortalTab(blank());
    await user.selectOptions(select(), "corp");
    const region = screen.getByText(BOTH_FILLED).closest('[role="status"]');
    const first = region?.firstChild;

    await user.selectOptions(select(), "partner");

    expect(region?.textContent).toBe(BOTH_FILLED);
    expect(region?.firstChild).not.toBe(first);
  });

  test("도움말이 고르면 채워진다고 말한다", async () => {
    serveCorpAndPartner();
    await openPortalTab(blank());

    const described = select().getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(described)?.textContent).toContain(FILL_HELP);
  });
});

describe("로그인 서버를 쓰지 않게 바꾸면", () => {
  test("고르지 않음은 화면이 채웠던 주소만 비우고 부르는 방법은 둔다", async () => {
    serveCorpAndPartner();
    const user = await openPortalTab(filledWithCorp({ logout_method: "new_window" }));

    await user.selectOptions(select(), "고르지 않음");

    expect(notes()).toEqual([CLEARED]);
    expect(await loginTab(user)).toEqual({ login: "", logout: "", method: "new_window" });
  });

  test("손으로 적은 주소는 고르지 않음으로 바꿔도 남고 알리는 글이 없다", async () => {
    serveCorpAndPartner();
    const user = await openPortalTab(siteFixture({ login_server: "corp" }));

    await user.selectOptions(select(), "고르지 않음");

    expect(notes()).toEqual([]);
    expect(await loginTab(user)).toMatchObject({ login: OWN_LOGIN, logout: OWN_LOGOUT });
  });

  test("익명으로 바꾸면 비우고 신원 확인 방식 아래에 알린다. 저장하기 전에 되돌리면 다시 채운다", async () => {
    serveCorpAndPartner();
    const user = await openPortalTab(filledWithCorp());

    await user.click(assurance(/^익명/));

    expect(notes()).toEqual([CLEARED]);
    expect(
      assurance(/^둘 다/).compareDocumentPosition(screen.getByText(CLEARED)) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);
    expect(await loginTab(user)).toMatchObject({ login: "", logout: "" });

    await user.click(assurance(/^로그인/));

    expect(notes()).toEqual([BOTH_FILLED]);
    expect(await loginTab(user)).toEqual({
      login: loginOf("corp"),
      logout: logoutOf("corp"),
      method: "new_window",
    });
  });

  test("담지 않게 바꾸면 비우고 그 체크박스 아래에 알린다. 다시 담으면 다시 채운다", async () => {
    serveCorpAndPartner();
    const user = await openPortalTab(filledWithCorp());

    await user.click(included());

    expect(notes()).toEqual([CLEARED]);
    expect(await loginTab(user)).toMatchObject({ login: "", logout: "" });

    await user.click(included());

    expect(notes()).toEqual([BOTH_FILLED]);
    expect(await loginTab(user)).toMatchObject({
      login: loginOf("corp"),
      logout: logoutOf("corp"),
    });
  });

  test("로그인에서 둘 다로 바꾸면 칸이 그대로라 주소를 건드리지 않는다", async () => {
    serveCorpAndPartner();
    const user = await openPortalTab(blank({ assurance: "login", login_server: "corp" }));

    await user.click(assurance(/^둘 다/));

    expect(notes()).toEqual([]);
    expect(await loginTab(user)).toMatchObject({ login: "", logout: "" });
  });
});

describe("주소가 고른 로그인 서버와 맞지 않으면", () => {
  test.each([
    { name: "로그인 주소가 다를 때", site: filledWithCorp({ login_url: OWN_LOGIN }) },
    { name: "로그인 주소가 비었을 때", site: filledWithCorp({ login_url: null }) },
  ])("$name 저장을 막지 않고 알린다", async ({ site }) => {
    serveCorpAndPartner();
    const bodies = serveSave(() => HttpResponse.json(site));
    const user = await openPortalTab(
      siteFixture({ ...site, logout_method: "new_window", report_url: null }),
    );

    expect(screen.getByText(WRONG_LOGIN)).toBeTruthy();
    await user.type(screen.getByRole("textbox", { name: /^보고서 링크/ }), "x");
    await user.click(
      within(screen.getByRole("group", { name: "저장" })).getByRole("button", { name: "저장" }),
    );

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
  });

  test("함께 로그아웃하는 항목의 로그아웃 주소를 창 없이 부르면 알리고, 새 창으로 열기로 바꾸면 걷힌다", async () => {
    serveCorpAndPartner();
    const user = await openPortalTab(filledWithCorp({ logout_method: "background" }));

    expect(screen.getByText(WRONG_METHOD)).toBeTruthy();
    expect(screen.queryByText(WRONG_LOGIN)).toBeNull();

    await user.click(tab(LOGIN_TAB));
    await user.click(method(/^새 창으로 열기/));
    await user.click(tab(PORTAL_TAB));

    expect(screen.queryByText(WRONG_METHOD)).toBeNull();
  });

  test("맞지 않는다는 글은 고르기 전부터 있던 알림 자리에 선다", async () => {
    serveCorpAndPartner();
    const user = await openPortalTab(siteFixture());
    const regions = screen.getAllByRole("status");

    // 두 주소를 손으로 적은 사이트라 채우는 것이 없고, 화면에 새로 뜨는 것은 맞지 않는다는 글뿐이다.
    await user.selectOptions(select(), "corp");

    expect(regions.some((region) => region.textContent === WRONG_LOGIN)).toBe(true);
  });

  test.each([
    {
      name: "함께 로그아웃하지 않는 항목",
      site: siteFixture({
        login_server: "partner",
        login_url: loginOf("partner"),
        logout_url: logoutOf("partner"),
      }),
    },
    { name: "손으로 적은 로그아웃 주소", site: filledWithCorp({ logout_url: OWN_LOGOUT }) },
    { name: "고르지 않은 사이트", site: siteFixture() },
  ])("$name 에는 알리지 않는다", async ({ site }) => {
    serveCorpAndPartner();
    await openPortalTab(site);

    expect(screen.queryByText(WRONG_LOGIN), "로그인 주소의 글").toBeNull();
    expect(screen.queryByText(WRONG_METHOD), "로그아웃 방법의 글").toBeNull();
  });
});

describe("주소를 채우지 못할 때는", () => {
  const UNFILLABLE = [
    { name: "주소의 틀이 없으면", addresses: null, reason: NO_TEMPLATE },
    {
      name: "공개 주소를 사이트가 받지 않으면",
      addresses: { ...ADDRESSES, accepted_by_sites: false },
      reason: NOT_ACCEPTED,
    },
  ];

  test.each(UNFILLABLE)(
    "$name 칸 아래에 까닭이 서고, 골라도 주소를 채우지 않으며 맞지 않는다는 글이 없다",
    async ({ addresses, reason }) => {
      serveLoginServers(["corp"], { addresses });
      const user = await openPortalTab(blank());

      const described = select().getAttribute("aria-describedby") ?? "";
      expect(document.getElementById(described)?.textContent).toContain(reason);
      await user.selectOptions(select(), "corp");

      expect(notes()).toEqual([]);
      expect(screen.queryByText(WRONG_LOGIN)).toBeNull();
      expect(await loginTab(user)).toEqual({ login: "", logout: "", method: "background" });
    },
  );

  test.each(UNFILLABLE)(
    "$name 고르지 않음으로 바꿔도 비우지 않고 직접 지우라고 알린다",
    async ({ addresses }) => {
      serveLoginServers(["corp"], { addresses });
      const user = await openPortalTab(filledWithCorp());

      await user.selectOptions(select(), "고르지 않음");

      expect(notes()).toEqual([KEPT]);
      expect(await loginTab(user)).toMatchObject({
        login: loginOf("corp"),
        logout: logoutOf("corp"),
      });
    },
  );

  test.each([
    {
      name: "목록을 받지 못했으면",
      reply: () => HttpResponse.json(envelope("internal_error", "실패"), { status: 500 }),
    },
    { name: "목록을 받는 중이면", reply: () => new Promise<never>(() => undefined) },
  ])("$name 익명이나 담지 않게 바꿔도 비우지 않고 직접 지우라고 알린다", async ({ reply }) => {
    network.use(http.get(LOGIN_SERVER_LIST(), reply));
    serveSite(filledWithCorp({ logout_url: null }));
    const user = await openSite();
    await user.click(tab(PORTAL_TAB));

    await user.click(assurance(/^익명/));

    expect(notes()).toEqual([KEPT]);
    expect(screen.queryByText(WRONG_LOGIN)).toBeNull();
    expect(await loginTab(user)).toMatchObject({ login: loginOf("corp") });
    await user.click(assurance(/^로그인/));
    await user.click(included());
    expect(notes()).toEqual([KEPT]);
  });

  test("주소의 틀이 없을 때 담지 않게 바꿔도 비우지 않고 직접 지우라고 알린다", async () => {
    serveLoginServers(["corp"], { addresses: null });
    const user = await openPortalTab(filledWithCorp());

    await user.click(included());

    expect(notes()).toEqual([KEPT]);
    expect(await loginTab(user)).toMatchObject({ login: loginOf("corp") });
  });

  test("두 주소가 모두 비었으면 직접 지우라는 글이 없다", async () => {
    serveLoginServers(["corp"], { addresses: null });
    const user = await openPortalTab(blank({ login_server: "corp" }));

    await user.selectOptions(select(), "고르지 않음");

    expect(notes()).toEqual([]);
  });
});
