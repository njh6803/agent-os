// 사이트 화면의 "로그인 서버" 칸과, 익명으로도 받던 사이트를 로그인만 받게 바꿀 때의 확인 창(portal-login-admin 티켓 10). 페이지를
// jsdom 에 그리고 HTTP 만 MSW 가 받는다. 칸의 상태 표의 줄마다, 칸이 보이고 사라지는 조건, 거절의 글, 창이 뜨는 때와 뜨지 않는 때를
// 본다. 등록 화면은 `NewSitePage.login-server.test.tsx` 가 본다.

import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, test } from "vitest";
import { LOGIN_SERVER_LIST, serveLoginServers } from "../../testing/loginServers";
import { envelope, network } from "../../testing/network";
import { siteFixture, type Site } from "../../testing/site";
import { openSite, rejection, saveBar, serveSave, serveSite, tab } from "../../testing/sitePage";

const PORTAL_TAB = /^위젯 테스트 페이지/;
const HELP = /이 사이트의 로그인을 맡길 로그인 서버를 고른다/;
const EMPTY_TEXT = /등록된 로그인 서버가 없다/;
const FAILED_TEXT = "로그인 서버의 목록을 받아 오지 못했다. 다른 칸은 고치고 저장할 수 있다.";
const UNKNOWN_TEXT =
  "고른 로그인 서버가 없다. 이름이 바뀌었거나 지워졌다. 화면을 새로 열어 다시 고른다.";
const CONFIRM_TITLE = "로그인한 사람만 질문하게 바꿀까";

const select = () => screen.getByRole<HTMLSelectElement>("combobox", { name: /^로그인 서버/ });
const querySelect = () => screen.queryByRole("combobox", { name: /^로그인 서버/ });
const optionNames = () =>
  within(select())
    .getAllByRole("option")
    .map((option) => option.textContent);
const assurance = (name: RegExp) => screen.getByRole("radio", { name });

/** 저장을 누른다. 확인 창의 "저장"과 가르려고 저장 띠 안에서 찾는다. */
async function pressSave(user: Awaited<ReturnType<typeof openSite>>): Promise<void> {
  const bar = screen.getByRole("group", { name: "저장" });
  await user.click(within(bar).getByRole("button", { name: "저장" }));
}

/** 사이트를 열고 "위젯 테스트 페이지" 탭을 고른다. */
async function openPortalTab(site: Site = siteFixture()) {
  serveSite(site);
  const user = await openSite();
  await user.click(tab(PORTAL_TAB));
  return user;
}

describe("로그인 서버 칸이 보이는 때는", () => {
  test("신원 확인 방식이 로그인이나 둘 다일 때뿐이다", async () => {
    const user = await openPortalTab();
    expect(querySelect()).not.toBeNull();

    await user.click(assurance(/^익명/));
    expect(querySelect()).toBeNull();

    await user.click(assurance(/^로그인/));
    expect(querySelect()).not.toBeNull();
  });

  test("위젯 테스트 페이지에 담지 않으면 사라진다", async () => {
    const user = await openPortalTab();

    await user.click(screen.getByRole("checkbox", { name: /^위젯 테스트 페이지에 담는다/ }));

    expect(querySelect()).toBeNull();
  });
});

describe("목록을 받아 온 모양은", () => {
  test("첫 항목이 고르지 않음이고 그 아래가 받은 이름의 차례이며 저장해 둔 것이 골라져 있다", async () => {
    serveLoginServers(["corp", "lab", "partner"]);
    await openPortalTab(siteFixture({ login_server: "partner" }));

    await screen.findByRole("option", { name: "corp" });
    expect(optionNames()).toEqual(["고르지 않음", "corp", "lab", "partner"]);
    expect(select().value).toBe("partner");
    expect(select().disabled).toBe(false);
    expect(screen.getByText(HELP)).toBeTruthy();
    expect(screen.getByRole("link", { name: "로그인 서버" }).getAttribute("href")).toBe(
      "/login-servers",
    );
  });

  test("등록된 것이 없으면 고르지 않음만 있고 등록 화면으로 가는 링크가 선다", async () => {
    await openPortalTab();

    expect(await screen.findByText(EMPTY_TEXT)).toBeTruthy();
    expect(optionNames()).toEqual(["고르지 않음"]);
    expect(
      screen.getByRole("link", { name: "로그인 서버를 먼저 등록한다" }).getAttribute("href"),
    ).toBe("/new-login-server");
    expect(screen.queryByText(HELP)).toBeNull();
  });

  test("받아 오는 중에는 저장해 둔 값만 보이고 바꿀 수 없으며 칸 아래에 글이 없다", async () => {
    network.use(http.get(LOGIN_SERVER_LIST(), () => new Promise<never>(() => undefined)));
    await openPortalTab(siteFixture({ login_server: "corp" }));

    expect(select().disabled).toBe(true);
    expect(select().value).toBe("corp");
    expect(select().getAttribute("aria-describedby")).toBeNull();
  });

  test("받아 오지 못하면 저장해 둔 값만 보이고 바꿀 수 없으며 다른 칸은 저장되고 이 값이 그대로 간다", async () => {
    network.use(
      http.get(LOGIN_SERVER_LIST(), () =>
        HttpResponse.json(envelope("internal_error", "실패"), { status: 500 }),
      ),
    );
    const bodies = serveSave(() =>
      HttpResponse.json(siteFixture({ login_server: "corp", save_number: "8" })),
    );
    const user = await openPortalTab(siteFixture({ login_server: "corp" }));

    expect(await screen.findByText(FAILED_TEXT)).toBeTruthy();
    expect(select().disabled).toBe(true);
    expect(select().value).toBe("corp");
    await user.type(screen.getByRole("textbox", { name: /^보고서 링크/ }), "x");
    await pressSave(user);

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toMatchObject({ login_server: "corp" });
  });

  test("저장해 둔 이름이 목록에 없어도 그 이름이 골라진 채 보인다", async () => {
    serveLoginServers(["lab"]);
    await openPortalTab(siteFixture({ login_server: "corp" }));

    await screen.findByRole("option", { name: "lab" });
    expect(select().value).toBe("corp");
  });
});

describe("고쳐 고르면", () => {
  test("바뀜이 붙고 탭과 저장 띠의 수에 들며 되돌리기가 되돌린다", async () => {
    serveLoginServers(["corp", "partner"]);
    const user = await openPortalTab(siteFixture({ login_server: "corp" }));
    await screen.findByRole("option", { name: "partner" });

    await user.selectOptions(select(), "partner");

    expect(screen.getByRole("combobox", { name: "로그인 서버 바뀜" })).toBeTruthy();
    expect(tab(/^위젯 테스트 페이지 바뀐 칸 1개/)).toBeTruthy();
    expect(
      within(screen.getByRole("group", { name: "저장" })).getByText("바뀐 칸 1개"),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "되돌리기" }));
    expect(select().value).toBe("corp");
    expect(saveBar()).toBeNull();
  });

  test("고른 이름으로 저장하고, 고르지 않음은 비워 보낸다", async () => {
    serveLoginServers(["corp"]);
    const bodies = serveSave(() => HttpResponse.json(siteFixture({ save_number: "8" })));
    const user = await openPortalTab(siteFixture({ login_server: "corp" }));
    await screen.findByRole("option", { name: "corp" });

    await user.selectOptions(select(), "고르지 않음");
    await pressSave(user);

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toMatchObject({ login_server: null });
  });

  test("익명으로 바꿔 저장하면 로그인 서버를 비워 보낸다", async () => {
    serveLoginServers(["corp"]);
    const bodies = serveSave(() =>
      HttpResponse.json(siteFixture({ assurance: "anonymous", save_number: "8" })),
    );
    const user = await openPortalTab(siteFixture({ login_server: "corp" }));

    await user.click(assurance(/^익명/));
    await pressSave(user);

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toMatchObject({ assurance: "anonymous", login_server: null });
  });
});

describe("로그인 서버를 고르지 않아 닫힌 사이트는", () => {
  const BROKEN = "위젯 테스트 페이지가 이 사이트를 열지 않는다";
  const SENTENCE =
    '이 사이트는 로그인을 받는데 로그인 서버를 고르지 않았다. "위젯 테스트 페이지" 탭의 "로그인 서버"에서 하나를 고른다.';

  test("머리 아래 알림이 까닭과 고칠 자리를 적고, 그 칸에서 골라 저장하면 알림이 걷힌다", async () => {
    serveLoginServers(["corp"]);
    const bodies = serveSave(() =>
      HttpResponse.json(
        siteFixture({
          login_server: "corp",
          save_number: "8",
          portal_openness: { state: "open" },
        }),
      ),
    );
    const user = await openPortalTab(
      siteFixture({
        login_server: null,
        portal_openness: { state: "closed", reasons: ["login_server_missing"] },
      }),
    );
    expect(screen.getByText(BROKEN).closest("[role='status']")?.textContent).toContain(SENTENCE);

    await screen.findByRole("option", { name: "corp" });
    await user.selectOptions(select(), "corp");
    await pressSave(user);

    await waitFor(() => {
      expect(screen.queryByText(BROKEN)).toBeNull();
    });
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({ login_server: "corp" });
  });
});

describe("고른 항목이 그사이 없어져 저장이 거절되면", () => {
  test("이 칸 아래에 까닭이 서고 칸에 포커스가 가며 고른 값은 남는다", async () => {
    serveLoginServers(["corp", "partner"]);
    serveSave(() =>
      rejection([
        {
          field: "body.login_server",
          reason: "unknown_login_server",
          site: null,
          message: "없다",
        },
      ]),
    );
    const user = await openPortalTab(siteFixture({ login_server: "corp" }));
    await screen.findByRole("option", { name: "partner" });

    await user.selectOptions(select(), "partner");
    await pressSave(user);

    expect(await screen.findByText(UNKNOWN_TEXT)).toBeTruthy();
    expect(select().getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(select());
    expect(select().value).toBe("partner");
    expect(tab(/^위젯 테스트 페이지.*오류 칸 1개/)).toBeTruthy();
  });
});

describe("신원 확인 방식의 확인 창은", () => {
  const reply = () => HttpResponse.json(siteFixture({ assurance: "login", save_number: "8" }));

  test.each(["anonymous", "both"] as const)(
    "저장해 둔 사이트가 %s 였고 로그인으로 바꿔 저장하면 뜬다. 취소하면 요청이 나가지 않고 고친 값이 남는다",
    async (before) => {
      // 답하지 않는 대역이라, 취소가 저장을 부르면 저장이 끝나지 않고 단추가 불러오는 중에 머문다.
      const bodies = serveSave(() => new Promise<never>(() => undefined));
      const user = await openPortalTab(siteFixture({ assurance: before }));

      await user.click(assurance(/^로그인/));
      await pressSave(user);

      const dialog = screen.getByRole("dialog", { name: CONFIRM_TITLE });
      expect(dialog.textContent).toContain(
        "익명으로 질문하던 사람은 저장한 뒤에도 최대 약 2분 30초 동안 더 질문할 수 있다. 그 뒤에는 로그인해야 질문할 수 있다.",
      );
      await user.click(within(dialog).getByRole("button", { name: "취소" }));

      expect(screen.queryByRole("dialog")).toBeNull();
      // 요청은 대역에 늦게 닿는다. 저장을 시작했으면 누른 순간에 단추가 불러오는 중이 되므로 이것을 먼저 본다.
      const bar = screen.getByRole("group", { name: "저장" });
      expect(
        within(bar).getByRole("button", { name: "저장" }).getAttribute("aria-busy"),
      ).toBeNull();
      expect(bodies).toHaveLength(0);
      expect(assurance(/^로그인/)).toHaveProperty("checked", true);
    },
  );

  test("창의 저장을 누르면 요청이 한 번 나간다", async () => {
    const bodies = serveSave(reply);
    const user = await openPortalTab();

    await user.click(assurance(/^로그인/));
    await pressSave(user);
    await user.click(
      within(screen.getByRole("dialog", { name: CONFIRM_TITLE })).getByRole("button", {
        name: "저장",
      }),
    );

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toMatchObject({ assurance: "login" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test.each([
    { name: "이미 로그인만 받던 사이트의 다른 칸을 고칠 때", before: "login", choose: null },
    { name: "둘 다로 바꿀 때", before: "anonymous", choose: /^둘 다/ },
  ] as const)("$name 뜨지 않는다", async ({ before, choose }) => {
    const bodies = serveSave(reply);
    const user = await openPortalTab(siteFixture({ assurance: before }));

    if (choose === null) {
      await user.type(screen.getByRole("textbox", { name: /^보고서 링크/ }), "x");
    } else {
      await user.click(assurance(choose));
    }
    await pressSave(user);

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("담지 않던 사이트를 로그인으로 담을 때는 뜨지 않는다", async () => {
    const bodies = serveSave(reply);
    const user = await openPortalTab(
      siteFixture({
        portal_enabled: false,
        issuer: null,
        assurance: null,
        report_url: null,
      }),
    );

    await user.click(screen.getByRole("checkbox", { name: /^위젯 테스트 페이지에 담는다/ }));
    await user.type(screen.getByRole("textbox", { name: /^발급자/ }), "https://help.example.com");
    await user.click(assurance(/^로그인/));
    await pressSave(user);

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("담지 않게 저장할 때는 뜨지 않는다", async () => {
    const bodies = serveSave(() =>
      HttpResponse.json(siteFixture({ portal_enabled: false, assurance: null })),
    );
    const user = await openPortalTab();

    await user.click(screen.getByRole("checkbox", { name: /^위젯 테스트 페이지에 담는다/ }));
    await pressSave(user);

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
