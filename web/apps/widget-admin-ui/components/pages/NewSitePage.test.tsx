// 사이트 등록 화면(portal-admin 티켓 09). 주 이음매다. 페이지를 jsdom 에 그리고 HTTP 만 MSW 가 받는다. 사이트 화면과 같은 탭 짜임과 처음
// 값, 등록 요청과 그 답마다의 모양을 본다. 처음 값의 날 수가 공유 패키지에서 오는 것은 `NewSitePage.days.test.tsx` 가 본다.

import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { unstable_serialize, type Cache } from "swr";
import { siteKeys } from "../../hooks/queries/site";
import { pushed } from "../../testing/navigation";
import { envelope, network, operatorPath } from "../../testing/network";
import { created, fillRequired, openNewSite, serveRegister } from "../../testing/newSitePage";
import { rejection } from "../../testing/sitePage";

let reached: string[] = [];

function watchClicks(event: MouseEvent): void {
  const link = event.target instanceof Element ? event.target.closest("a") : null;
  if (link === null) {
    return;
  }
  event.preventDefault();
  reached.push(link.getAttribute("href") ?? "");
}

beforeEach(() => {
  reached = [];
  document.addEventListener("click", watchClicks);
});

afterEach(() => {
  document.removeEventListener("click", watchClicks);
});

const tab = (name: RegExp) => screen.getByRole("tab", { name });
const saveBar = () => screen.getByRole("group", { name: "저장" });
const nameBox = () => screen.getByRole("textbox", { name: /^사이트 이름/ });

describe("등록 화면은", () => {
  test("사이트 화면과 같은 일곱 탭이고 기본 탭이 골라져 있다", async () => {
    await openNewSite();

    const names = screen.getAllByRole("tab").map((item) => item.textContent);
    expect(names).toEqual([
      "기본",
      "글",
      "모양",
      "로그인과 로그아웃",
      "고지",
      "창으로 열 때",
      "위젯 테스트 페이지",
    ]);
    expect(tab(/^기본/).getAttribute("aria-selected")).toBe("true");
  });

  test("사이트 이름 칸이 비어 있고 쓸 수 있으며 꼴과 등록한 뒤에는 못 바꾼다는 도움말이 선다", async () => {
    await openNewSite();

    expect(nameBox()).toHaveProperty("value", "");
    expect(nameBox()).toHaveProperty("readOnly", false);
    expect(nameBox()).toHaveProperty("disabled", false);
    expect(
      screen.getByText(
        "위젯의 임베드 속성에 적는 이름이다. 영문 소문자로 시작하고 영문 소문자, 숫자, 하이픈으로 이어지는 2~63자다. 등록한 뒤에는 바꾸지 못한다.",
      ),
    ).toBeTruthy();
  });

  test("다른 칸은 비어 있고 머리가 이름을 등록한 뒤에는 바꾸지 못한다고 알린다", async () => {
    const user = await openNewSite();

    expect(screen.getByRole("textbox", { name: /^에이전트/ })).toHaveProperty("value", "");
    expect(screen.getByText("사이트 이름은 등록한 뒤에 바꾸지 못한다.")).toBeTruthy();
    await user.click(tab(/^글/));
    expect(screen.getByRole("textbox", { name: /^위젯의 이름/ })).toHaveProperty("value", "");
  });

  test("저장 띠가 처음부터 서 있고 새 사이트와 취소와 등록이 든다", async () => {
    await openNewSite();

    const bar = within(saveBar());
    expect(bar.getByText("새 사이트")).toBeTruthy();
    expect(bar.getByRole("link", { name: "취소" }).getAttribute("href")).toBe("/sites");
    expect(bar.getByRole("button", { name: "등록" })).toBeTruthy();
    expect(bar.queryByRole("button", { name: "저장" })).toBeNull();
    expect(bar.queryByRole("button", { name: "되돌리기" })).toBeNull();
  });

  test("바뀐 칸이 없어 탭에 바뀐 칸 수가 붙지 않는다", async () => {
    await openNewSite();

    expect(screen.getAllByRole("tab").map((item) => item.textContent)).not.toContain("기본 1");
    expect(screen.queryByText("바뀐 칸 1개")).toBeNull();
  });

  test("위젯 테스트 페이지에 담는 것이 켜져 있고 신원 확인 방식은 익명이다", async () => {
    const user = await openNewSite();

    await user.click(tab(/^위젯 테스트 페이지/));

    expect(screen.getByRole("checkbox", { name: /위젯 테스트 페이지에 담는다/ })).toHaveProperty(
      "checked",
      true,
    );
    expect(screen.getByRole("radio", { name: /^익명/ })).toHaveProperty("checked", true);
  });

  test("고지의 두 칸에 AI 안내로 시작하는 처음 값이 들어 있고 등록용 도움말이 선다", async () => {
    const user = await openNewSite();

    await user.click(tab(/^고지/));

    expect(screen.getByRole("textbox", { name: /^고지의 짧은 줄/ })).toHaveProperty(
      "value",
      "AI가 쓴 답입니다. 중요한 내용은 출처의 문서에서 확인하세요.",
    );
    const full = screen.getByRole("textbox", { name: /^고지 전문/ });
    expect(full).toHaveProperty(
      "value",
      expect.stringContaining("이 위젯의 답은 AI가 문서를 찾아 쓴 것이라 틀릴 수 있습니다."),
    );
    expect(full).toHaveProperty("value", expect.stringContaining("익명 식별자를 쿠키로 둡니다."));
    expect(full).toHaveProperty("value", expect.stringContaining("로그인하면 질문이"));
    expect(full).toHaveProperty("value", expect.stringContaining("개인정보를 질문에 넣지 마세요."));
    expect(
      screen.getByText(
        "AI가 쓴 답이라는 안내를 처음 값으로 넣어 두었다. 자기 말로 다듬어도 된다. 비우면 위젯은 줄의 글 없이 “고지 전문” 단추만 그린다.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "AI가 쓴 답이라는 안내, 위젯 테스트 페이지에 담는 사이트에 필요한 익명 식별자와 계정 기록의 문장, 개인정보를 넣지 말라는 문장을 처음 값으로 넣어 두었다. 자기 말로 다듬어도 된다.",
      ),
    ).toBeTruthy();
  });

  test("담기를 꺼도 고지 전문은 그대로이고 다시 켜도 고친 글을 지우지 않는다", async () => {
    const user = await openNewSite();
    await user.click(tab(/^고지/));
    const full = screen.getByRole("textbox", { name: /^고지 전문/ });
    await user.type(full, "내가 덧붙인 글");
    const written = full instanceof HTMLTextAreaElement ? full.value : "";

    await user.click(tab(/^위젯 테스트 페이지/));
    await user.click(screen.getByRole("checkbox", { name: /위젯 테스트 페이지에 담는다/ }));
    await user.click(screen.getByRole("checkbox", { name: /위젯 테스트 페이지에 담는다/ }));
    await user.click(tab(/^고지/));

    expect(screen.getByRole("textbox", { name: /^고지 전문/ })).toHaveProperty("value", written);
  });
});

describe("등록을 누르면", () => {
  test("이름과 모든 칸을 보내고 저장 번호는 싣지 않는다", async () => {
    const bodies = serveRegister(() => created());
    const user = await openNewSite();
    await fillRequired(user);

    await user.click(within(saveBar()).getByRole("button", { name: "등록" }));

    await expectPushed("/sites/new-site");
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({
      name: "new-site",
      agent: "support-bot",
      portal_enabled: true,
      issuer: "https://help.example.com",
      assurance: "anonymous",
      mode: null,
      theme: "nokcheong",
    });
    expect(bodies[0]).not.toHaveProperty("save_number");
    expect(bodies[0]).toHaveProperty("notice_full", expect.stringContaining("익명 식별자"));
  });

  test("되면 그 사이트의 화면으로 가고 읽은 값을 같은 키에 넣는다", async () => {
    serveRegister(() => created());
    const cache: Cache = new Map();
    const user = await openNewSite(cache);
    await fillRequired(user);

    await user.click(within(saveBar()).getByRole("button", { name: "등록" }));

    await expectPushed("/sites/new-site");
    expect(cache.get(unstable_serialize(siteKeys.one("new-site")))?.data).toMatchObject({
      name: "new-site",
      save_number: "31",
    });
  });

  test("보내는 동안 등록 단추는 불러오는 중이고 칸을 고쳐도 값이 바뀌지 않는다", async () => {
    let release: (response: Response) => void = () => undefined;
    serveRegister(
      () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    );
    const user = await openNewSite();
    await fillRequired(user);

    await user.click(within(saveBar()).getByRole("button", { name: "등록" }));
    const sending = within(saveBar()).getByRole("button", { name: "등록" });
    expect(sending.getAttribute("aria-busy")).toBe("true");
    await user.type(nameBox(), "x");
    expect(nameBox()).toHaveProperty("value", "new-site");
    release(created());
    await expectPushed("/sites/new-site");
  });

  test("이름이 이미 있다는 거절이면 이름 칸 아래에 글이 서고 이동하지 않으며 포커스가 이름 칸에 간다", async () => {
    serveRegister(() =>
      rejection([{ field: "body.name", reason: "name_taken", site: null, message: "이름이 있다" }]),
    );
    const user = await openNewSite();
    await fillRequired(user);
    await user.click(tab(/^고지/));

    await user.click(within(saveBar()).getByRole("button", { name: "등록" }));

    expect(await screen.findByText("이 이름의 사이트가 이미 있다.")).toBeTruthy();
    expect(within(saveBar()).getByRole("alert").textContent).toContain("칸 1개를 고친다");
    expect(tab(/^기본/).getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(nameBox());
    expect(pushed).toEqual([]);
  });

  test("이름의 꼴이 틀렸다는 거절이면 꼴을 말로 옮긴 글이 선다", async () => {
    serveRegister(() =>
      rejection([{ field: "body.name", reason: "bad_format", site: null, message: "꼴" }]),
    );
    const user = await openNewSite();
    await fillRequired(user);

    await user.click(within(saveBar()).getByRole("button", { name: "등록" }));

    expect(
      await screen.findByText(
        "영문 소문자로 시작하고 영문 소문자, 숫자, 하이픈으로 이어지는 2~63자로 적는다.",
      ),
    ).toBeTruthy();
  });

  test("요청이 실패하면 저장 띠가 알리고 칸의 값은 그대로이며 이동하지 않는다", async () => {
    serveRegister(() => new HttpResponse(null, { status: 500 }));
    const user = await openNewSite();
    await fillRequired(user);

    await user.click(within(saveBar()).getByRole("button", { name: "등록" }));

    expect(await screen.findByText("저장하지 못했다. 잠시 뒤 다시 저장한다.")).toBeTruthy();
    expect(nameBox()).toHaveProperty("value", "new-site");
    expect(pushed).toEqual([]);
  });

  test("로그인이 끝났으면 저장 띠가 그 까닭을 알린다", async () => {
    serveRegister(() => new HttpResponse(null, { status: 401 }));
    // 401 이면 갱신을 한 번 해 보고(`sendOperator`) 그것도 거절당해야 로그인이 끝난 것이다.
    network.use(
      http.post(operatorPath("/refresh"), () =>
        HttpResponse.json(envelope("unauthorized", "로그인하지 않았다"), { status: 401 }),
      ),
    );
    const user = await openNewSite();
    await fillRequired(user);

    await user.click(within(saveBar()).getByRole("button", { name: "등록" }));

    expect(
      await screen.findByText("로그인이 끝났다. 관리 화면에서 다시 로그인한 뒤 저장한다."),
    ).toBeTruthy();
    expect(pushed).toEqual([]);
  });
});

describe("고치던 중 취소를 누르면", () => {
  test("바뀐 칸이 없으면 묻지 않고 사이트 목록으로 간다", async () => {
    const user = await openNewSite();

    await user.click(within(saveBar()).getByRole("link", { name: "취소" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(reached).toEqual(["/sites"]);
  });

  test("바뀐 칸이 있으면 가지 않고 확인 창이 묻는다", async () => {
    const user = await openNewSite();
    await user.type(nameBox(), "new-site");

    await user.click(within(saveBar()).getByRole("link", { name: "취소" }));

    expect(
      within(screen.getByRole("dialog", { name: "저장하지 않은 바뀜이 있다" })).getByText(
        "바뀐 칸 1개를 저장하지 않았다. 떠나면 바뀜이 사라진다.",
      ),
    ).toBeTruthy();
    expect(reached).toEqual([]);
  });

  test("이름을 적으면 이름 칸이 바뀐 칸으로 세어진다", async () => {
    const user = await openNewSite();

    await user.type(nameBox(), "new-site");

    expect(tab(/^기본/).textContent).toContain("1");
  });
});

async function expectPushed(href: string): Promise<void> {
  await waitFor(() => {
    expect(pushed).toEqual([href]);
  });
}
