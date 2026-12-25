// 사이트 화면의 양식 옆 미리보기(portal-admin 티켓 11). 페이지를 jsdom 에 그리고 HTTP 만 MSW 가 받는다. 양식의 값과 보는 상태가 화면 부품의
// 입력이 되는 규칙 자체는 `lib/preview/screen.test.ts` 가 보고, 여기서는 그 입력이 실제 위젯 화면으로 그려지는 것과 화면의 짜임(가리는
// 법, 밝기 단추, 보는 상태 고르기)을 본다. 좁은 폭의 창과 CSS 로 갈리는 보임은 스토리 시험이 본다(jsdom 은 CSS 를 싣지 않는다).
//
// Tab 이 미리보기 안에 서지 않는다는 것은 여기서 보지 않는다. jsdom 의 흉내 Tab 은 `inert` 를 건너지 못하기 때문이고, 실제 키보드는
// 17 의 4단계가 본다.

import { screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { LOGIN_SERVER_LIST } from "../../testing/loginServers";
import { network } from "../../testing/network";
import { siteFixture } from "../../testing/site";
import { openSite, serveSite, SITE_PATH, tab } from "../../testing/sitePage";

const NAME = "미리보기, 저장하지 않은 값으로 그린 위젯";

function stage(): HTMLElement {
  return screen.getByRole("img", { name: NAME });
}

/** 위젯을 감싼 요소. 색 테마와 밝기와 밀도(보통)를 단 것이다. */
function widgetBox(): HTMLElement {
  const box = stage().querySelector("[data-mode]");
  if (!(box instanceof HTMLElement)) {
    throw new Error("위젯을 감싼 요소가 없다");
  }
  return box;
}

/** 미리보기 안의 글. 가린 요소 안이라 역할로는 찾을 수 없어 글로 찾는다. */
function inStage() {
  return within(stage());
}

async function pick(user: Awaited<ReturnType<typeof openSite>>, state: string): Promise<void> {
  await user.selectOptions(screen.getByRole("combobox", { name: "보는 상태" }), state);
}

describe("미리보기 칸", () => {
  test("양식 옆에 제목과 안내와 보는 상태와 밝기 단추와 도움말이 선다", async () => {
    serveSite();
    await openSite();

    expect(screen.getByRole("heading", { name: "미리보기" })).toBeTruthy();
    expect(screen.getByText("저장하지 않은 값으로 그린다. 질문은 보내지 않는다.")).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "보는 상태" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "미리보기 밝기" })).toBeTruthy();
    expect(
      screen.getByText(
        '미리보기 안은 스크롤할 수 없다. 긴 글의 나머지는 저장한 뒤 "테스트"에서 본다.',
      ),
    ).toBeTruthy();
  });

  test("보는 상태는 늘 일곱이고 첫 화면이 골라져 있다", async () => {
    serveSite();
    await openSite();

    const select = screen.getByRole("combobox", { name: "보는 상태" });
    const options = within(select)
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(options).toEqual([
      "첫 화면",
      "대화가 한 번 오간 뒤",
      "로그인 전",
      "로그인한 뒤",
      "고지 확인 전",
      "고지 전문을 연 뒤",
      "로그인 시간이 끝남",
    ]);
    expect(select).toHaveProperty("value", "first");
  });

  test("위젯은 양식의 값으로 그려진다", async () => {
    serveSite();
    await openSite();

    expect(inStage().getByRole("heading", { hidden: true, name: "고객센터 도우미" })).toBeTruthy();
    expect(inStage().getByText("주문, 배송, 환불을 물어보세요.")).toBeTruthy();
    expect(inStage().getByText("주문한 상품은 언제 오나요?")).toBeTruthy();
  });

  test("칸을 고치면 저장하기 전에 위젯이 그 값으로 바뀐다", async () => {
    serveSite();
    const user = await openSite();

    await user.click(tab("글"));
    const heading = screen.getByRole("textbox", { name: /^위젯의 이름/ });
    await user.clear(heading);
    await user.type(heading, "새 도우미");

    expect(inStage().getByRole("heading", { hidden: true, name: "새 도우미" })).toBeTruthy();
    expect(inStage().queryByRole("heading", { hidden: true, name: "고객센터 도우미" })).toBeNull();
  });

  test("비운 칸은 위젯의 기본값으로 그려진다", async () => {
    serveSite();
    const user = await openSite();

    await user.click(tab("글"));
    await user.clear(screen.getByRole("textbox", { name: /^입력창 안내 문구/ }));

    expect(inStage().getByPlaceholderText("무엇을 도와드릴까요?")).toBeTruthy();
  });

  test("위젯을 감싼 요소가 색 테마와 보통 밀도를 단다", async () => {
    serveSite(siteFixture({ theme: "guncheong" }));
    await openSite();

    expect(widgetBox().getAttribute("data-theme")).toBe("guncheong");
    expect(widgetBox().getAttribute("data-density")).toBe("regular");
  });

  test("색 테마를 고치면 감싼 요소의 테마가 바뀐다", async () => {
    serveSite();
    const user = await openSite();

    await user.click(tab("모양"));
    await user.click(screen.getByRole("radio", { name: "군청" }));

    expect(widgetBox().getAttribute("data-theme")).toBe("guncheong");
  });
});

describe("보기만 하는 그림", () => {
  test("이름이 붙은 그림 하나로 잡히고 그 안의 단추와 입력창과 본문 영역은 역할로 잡히지 않는다", async () => {
    serveSite();
    await openSite();

    expect(screen.getAllByRole("img", { name: NAME })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "새 대화" })).toBeNull();
    expect(screen.queryByRole("button", { name: "설정" })).toBeNull();
    expect(screen.queryByRole("button", { name: "보내기" })).toBeNull();
    expect(screen.queryByRole("textbox", { name: "질문" })).toBeNull();
    expect(screen.queryByRole("main")).toBeNull();
  });

  test("위젯을 감싼 안쪽 요소에 inert 와 aria-hidden 을 함께 준다", async () => {
    serveSite();
    await openSite();

    const inner = stage().firstElementChild;
    expect(inner?.getAttribute("aria-hidden")).toBe("true");
    expect(inner?.hasAttribute("inert")).toBe(true);
    expect(inner?.contains(widgetBox())).toBe(true);
  });

  test("그림을 일곱 상태로 바꿔 가며, 칸을 고쳐 다시 그려도 서버에 아무것도 묻지 않는다", async () => {
    serveSite();
    // 처음 그림부터 감시하려고 사이트를 열기 전에 건다. 처음 그림은 사이트를 불러오는 요청과 같은 때에 그려지므로, 그 요청(사이트
    // 읽기)과 화면이 열 때 한 번 받는 로그인 서버 목록만 허용하고 그 밖의 주소가 불리면 실패한다. 전역 `fetch` 에 스파이를 걸면 안 된다. 요청 클라이언트(`openapi-fetch`)가
    // 만들 때 `fetch` 를 쥐어, 스파이는 요청을 하나도 보지 못한다(처음 써 본 판이 사이트 읽기도 0건으로 셌다). 요청을 받는 쪽인
    // MSW 에서 본다. 감시가 실제로 요청을 보고 있다는 것은 사이트 읽기가 잡히는 것으로 본다.
    const urls: string[] = [];
    const listener = ({ request }: { request: Request }): void => {
      urls.push(request.url);
    };
    network.events.on("request:start", listener);
    const user = await openSite();
    expect(urls.length).toBeGreaterThan(0);

    for (const state of [
      "대화가 한 번 오간 뒤",
      "로그인 전",
      "로그인한 뒤",
      "고지 확인 전",
      "고지 전문을 연 뒤",
      "로그인 시간이 끝남",
      "첫 화면",
    ]) {
      await pick(user, state);
    }
    await user.click(screen.getByRole("button", { name: "어둡게" }));
    await user.click(screen.getByRole("button", { name: "밝게" }));
    await user.click(tab("글"));
    await user.type(screen.getByRole("textbox", { name: /^위젯의 이름/ }), "!");

    network.events.removeListener("request:start", listener);
    expect(urls.filter((url) => url === LOGIN_SERVER_LIST())).toHaveLength(1);
    expect(urls.filter((url) => url !== SITE_PATH() && url !== LOGIN_SERVER_LIST())).toEqual([]);
  });
});

describe("보는 상태 일곱", () => {
  test("첫 화면은 예시 질문이 서고 대화는 비어 있다", async () => {
    serveSite();
    await openSite();

    expect(inStage().getByText("환불은 어떻게 신청하나요?")).toBeTruthy();
    expect(inStage().queryByText("주문 번호를 알려 주시면 배송 상태를 찾아 드릴게요.")).toBeNull();
  });

  test("대화가 한 번 오간 뒤에는 질문과 도구 줄과 출력이 선다", async () => {
    serveSite();
    const user = await openSite();
    await pick(user, "대화가 한 번 오간 뒤");

    expect(inStage().getByText("주문한 상품은 언제 오나요?")).toBeTruthy();
    expect(inStage().getByText("도구 1개를 불렀습니다")).toBeTruthy();
    expect(inStage().getByText("주문 번호를 알려 주시면 배송 상태를 찾아 드릴게요.")).toBeTruthy();
  });

  test("로그인 전에는 예시 질문이 보이지 않는다", async () => {
    serveSite();
    const user = await openSite();
    await pick(user, "로그인 전");

    expect(inStage().getByText("로그인하지 않음")).toBeTruthy();
    expect(inStage().queryByText("환불은 어떻게 신청하나요?")).toBeNull();
    expect(inStage().queryByText("주문한 상품은 언제 오나요?")).toBeNull();
  });

  test("로그인한 뒤에는 견본 이름과 로그아웃이 선다", async () => {
    serveSite();
    const user = await openSite();
    await pick(user, "로그인한 뒤");

    expect(inStage().getByText("김하늘")).toBeTruthy();
    expect(inStage().getByText("로그아웃")).toBeTruthy();
  });

  test("고지 확인 전에는 확인을 요구하는 덮개가 선다", async () => {
    serveSite();
    const user = await openSite();
    await pick(user, "고지 확인 전");

    expect(inStage().getByText("확인하고 질문하기")).toBeTruthy();
    expect(inStage().getByText(/로그인하면 질문이 계정과 함께 기록됩니다/)).toBeTruthy();
  });

  test("고지 전문이 비어 있어도 고지 확인 전을 숨기지 않고 실제 위젯처럼 그린다", async () => {
    serveSite(siteFixture({ notice_full: null }));
    const user = await openSite();
    await pick(user, "고지 확인 전");

    expect(screen.getByRole("combobox", { name: "보는 상태" })).toHaveProperty(
      "value",
      "notice-gate",
    );
    expect(inStage().queryByText("확인하고 질문하기")).toBeNull();
  });

  test("고지 전문을 연 뒤에는 전문이 펼쳐진다", async () => {
    serveSite();
    const user = await openSite();
    await pick(user, "고지 전문을 연 뒤");

    expect(inStage().getByText(/로그인하면 질문이 계정과 함께 기록됩니다/)).toBeTruthy();
  });

  test("로그인 시간이 끝남에는 만료 알림이 서고 적던 글이 남는다", async () => {
    serveSite();
    const user = await openSite();
    await pick(user, "로그인 시간이 끝남");

    expect(inStage().getByText("로그인 시간이 끝났습니다")).toBeTruthy();
    expect(inStage().getByText("다시 로그인")).toBeTruthy();
    expect(inStage().getByDisplayValue("주문 번호는 A-1042예요.")).toBeTruthy();
  });

  test("로그인 주소를 비워도 로그인 전을 고를 수 있고 단추 없는 안내가 선다", async () => {
    serveSite(siteFixture({ login_url: null }));
    const user = await openSite();
    await pick(user, "로그인 전");

    expect(inStage().queryByText("로그인하고 질문하기")).toBeNull();
  });
});

describe("밝기 단추", () => {
  test("처음 밝기가 기기 설정을 따른다면 밝게로 열린다", async () => {
    serveSite(siteFixture({ mode: null }));
    await openSite();

    expect(screen.getByRole("button", { name: "밝게" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "어둡게" }).getAttribute("aria-pressed")).toBe(
      "false",
    );
    expect(widgetBox().getAttribute("data-mode")).toBe("light");
  });

  test("처음 밝기가 어둡게면 어둡게로 열린다", async () => {
    serveSite(siteFixture({ mode: "dark" }));
    await openSite();

    expect(screen.getByRole("button", { name: "어둡게" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(widgetBox().getAttribute("data-mode")).toBe("dark");
  });

  test("누르면 미리보기의 위젯만 바뀌고 양식은 바뀌지 않는다", async () => {
    serveSite(siteFixture({ mode: "light" }));
    const user = await openSite();

    await user.click(screen.getByRole("button", { name: "어둡게" }));

    expect(widgetBox().getAttribute("data-mode")).toBe("dark");
    expect(screen.queryByRole("group", { name: "저장" })).toBeNull();
    expect(document.documentElement.getAttribute("data-mode")).not.toBe("dark");
  });

  test("양식의 처음 밝기를 고치면 밝기 단추가 그 값으로 옮겨 간다", async () => {
    serveSite(siteFixture({ mode: "light" }));
    const user = await openSite();

    await user.click(tab("모양"));
    await user.click(screen.getByRole("radio", { name: "어둡게" }));

    expect(screen.getByRole("button", { name: "어둡게" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(widgetBox().getAttribute("data-mode")).toBe("dark");

    await user.click(screen.getByRole("radio", { name: "기기 설정을 따른다" }));

    expect(screen.getByRole("button", { name: "밝게" }).getAttribute("aria-pressed")).toBe("true");
    expect(widgetBox().getAttribute("data-mode")).toBe("light");
  });

  test("운영자가 단추로 고른 밝기는 처음 밝기를 고치지 않는 동안 지켜진다", async () => {
    serveSite(siteFixture({ mode: "light" }));
    const user = await openSite();

    await user.click(screen.getByRole("button", { name: "어둡게" }));
    await user.click(tab("글"));
    await user.type(screen.getByRole("textbox", { name: /^소개 한 줄/ }), "!");

    expect(widgetBox().getAttribute("data-mode")).toBe("dark");
  });

  test("밝기 스위치를 숨기는 사이트는 위젯의 설정 단추가 없다", async () => {
    serveSite(siteFixture({ hide_mode_switch: true }));
    await openSite();

    expect(inStage().queryByLabelText("설정")).toBeNull();
  });
});

describe("좁은 폭의 미리보기 창", () => {
  test("머리의 미리보기 단추가 같은 미리보기를 창으로 연다", async () => {
    serveSite();
    const user = await openSite();

    await user.click(screen.getByRole("button", { name: "미리보기" }));

    const dialog = screen.getByRole("dialog", { name: "미리보기" });
    expect(within(dialog).getByRole("combobox", { name: "보는 상태" })).toBeTruthy();
    expect(within(dialog).getByRole("img", { name: NAME })).toBeTruthy();
    // 창의 제목이 칸의 제목을 대신하고, 한 줄 안내와 아래 도움말은 같이 선다.
    expect(within(dialog).queryByRole("heading", { name: "미리보기", level: 2 })).toBeTruthy();
    expect(
      within(dialog).getByText("저장하지 않은 값으로 그린다. 질문은 보내지 않는다."),
    ).toBeTruthy();
    expect(
      within(dialog).getByText(
        '미리보기 안은 스크롤할 수 없다. 긴 글의 나머지는 저장한 뒤 "테스트"에서 본다.',
      ),
    ).toBeTruthy();
  });

  test("창과 칸이 보는 상태와 밝기를 같이 본다", async () => {
    serveSite();
    const user = await openSite();
    await user.click(screen.getByRole("button", { name: "미리보기" }));
    const dialog = screen.getByRole("dialog", { name: "미리보기" });

    await user.selectOptions(
      within(dialog).getByRole("combobox", { name: "보는 상태" }),
      "로그인한 뒤",
    );
    await user.click(within(dialog).getByRole("button", { name: "어둡게" }));
    await user.click(within(dialog).getByRole("button", { name: "닫기" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("combobox", { name: "보는 상태" })).toHaveProperty(
      "value",
      "signed-in",
    );
    expect(widgetBox().getAttribute("data-mode")).toBe("dark");
  });

  test("Esc 로 닫으면 포커스가 미리보기 단추로 돌아온다", async () => {
    serveSite();
    const user = await openSite();
    const button = screen.getByRole("button", { name: "미리보기" });

    await user.click(button);
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(button);
  });
});
