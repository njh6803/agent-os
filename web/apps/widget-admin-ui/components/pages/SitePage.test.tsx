// 사이트 하나의 화면에서 설정을 고치고 저장한다(portal-admin 티켓 07). 주 이음매다. 페이지를 jsdom 에 그리고 HTTP 만 MSW 가 받는다.
// 저장이 되지 못한 까닭을 화면에 보이는 것은 티켓 08 이라 여기서는 양식이 그대로 남고 칸이 풀리는 것까지만 본다.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, test } from "vitest";
import { StartValuesProvider } from "../../hooks/links";
import { envelope, network, operatorPath } from "../../testing/network";
import { renderPage } from "../../testing/render";
import { siteFixture, type Site } from "../../testing/site";
import { SitePage } from "./SitePage";

const VALUES = {
  adminAddress: "https://admin.example.com:8443/",
  portalAddress: "https://visit.example.com/portal/",
};

const SITE_PATH = () => operatorPath("/sites/help-center");

function serveSite(site: Site = siteFixture()): void {
  network.use(http.get(SITE_PATH(), () => HttpResponse.json(site)));
}

/** 저장 요청이 받은 본문을 쌓는다. 응답은 `reply` 가 정한다. */
function serveSave(reply: (body: unknown) => Response | Promise<Response>): unknown[] {
  const bodies: unknown[] = [];
  network.use(
    http.put(SITE_PATH(), async ({ request }) => {
      const body: unknown = await request.json();
      bodies.push(body);
      return reply(body);
    }),
  );
  return bodies;
}

async function openSite() {
  const user = userEvent.setup();
  renderPage(
    <StartValuesProvider values={VALUES}>
      <SitePage name="help-center" />
    </StartValuesProvider>,
  );
  await screen.findByRole("heading", { name: "help-center" });
  return user;
}

const tab = (name: RegExp | string) => screen.getByRole("tab", { name });
const saveBar = () => screen.queryByRole("group", { name: "저장" });

describe("처음 열면", () => {
  test("머리에 사이트 이름과 위젯 이름과 마지막으로 바꾼 때와 계정이 선다", async () => {
    serveSite();
    await openSite();

    expect(screen.getByRole("link", { name: "사이트 목록" }).getAttribute("href")).toBe("/sites");
    expect(screen.getByText("고객센터 도우미")).toBeTruthy();
    expect(screen.getByText("2026-11-16 10:42")).toBeTruthy();
    expect(screen.getByText("ops-lead")).toBeTruthy();
  });

  test("기본 탭이 골라져 있고 그 탭의 칸만 보인다", async () => {
    serveSite();
    await openSite();

    expect(tab("기본").getAttribute("aria-selected")).toBe("true");
    const agent = screen.getByRole("textbox", { name: /^에이전트/ });
    expect(agent).toHaveProperty("value", "support-bot");
    expect(screen.queryByRole("textbox", { name: /^소개 한 줄/ })).toBeNull();
  });

  test("저장 띠도 바뀜 표시도 저장했다는 안내도 없다", async () => {
    serveSite();
    await openSite();

    expect(saveBar()).toBeNull();
    expect(screen.queryByText("바뀜")).toBeNull();
    expect(screen.queryByText(/저장했다/)).toBeNull();
  });

  test("에이전트가 빈 옛 줄은 빈 칸으로 보인다", async () => {
    serveSite(siteFixture({ agent: null }));
    await openSite();

    expect(screen.getByRole("textbox", { name: /^에이전트/ })).toHaveProperty("value", "");
  });

  test("위젯 테스트 페이지에서 열기는 그 사이트를 고른 주소를 새 탭으로 연다", async () => {
    serveSite();
    await openSite();

    const link = screen.getByRole("link", { name: "위젯 테스트 페이지에서 열기 (새 탭에서 열림)" });
    expect(link.getAttribute("href")).toBe("https://visit.example.com/portal/?site=help-center");
    expect(link.getAttribute("target")).toBe("_blank");
  });

  test("위젯 테스트 페이지에 담지 않은 사이트에는 열기가 없다", async () => {
    serveSite(
      siteFixture({ portal_enabled: false, issuer: null, assurance: null, report_url: null }),
    );
    await openSite();

    expect(screen.queryByRole("link", { name: /위젯 테스트 페이지에서 열기/ })).toBeNull();
  });

  test("열기는 저장한 값을 따라서 저장하지 않은 끔은 링크를 지우지 않는다", async () => {
    serveSite();
    const user = await openSite();
    await user.click(tab("위젯 테스트 페이지"));

    await user.click(screen.getByRole("checkbox", { name: /^위젯 테스트 페이지에 담는다/ }));

    expect(screen.getByRole("link", { name: /위젯 테스트 페이지에서 열기/ })).toBeTruthy();
  });

  test("열기는 저장한 값을 따라서 저장하지 않은 켬은 링크를 만들지 않는다", async () => {
    serveSite(
      siteFixture({ portal_enabled: false, issuer: null, assurance: null, report_url: null }),
    );
    const user = await openSite();
    await user.click(tab("위젯 테스트 페이지"));

    await user.click(screen.getByRole("checkbox", { name: /^위젯 테스트 페이지에 담는다/ }));

    expect(screen.queryByRole("link", { name: /위젯 테스트 페이지에서 열기/ })).toBeNull();
  });

  test("없는 사이트면 그렇다고 알린다", async () => {
    network.use(
      http.get(SITE_PATH(), () =>
        HttpResponse.json(envelope("not_found", "사이트가 없다"), { status: 404 }),
      ),
    );
    renderPage(
      <StartValuesProvider values={VALUES}>
        <SitePage name="help-center" />
      </StartValuesProvider>,
    );

    expect(await screen.findByText("이 이름의 사이트가 없다.")).toBeTruthy();
  });
});

describe("칸을 고치면", () => {
  test("그 칸의 라벨 뒤에 바뀜이 서고 탭 이름 뒤에 수가, 저장 띠에 바뀐 칸 수가 선다", async () => {
    serveSite();
    const user = await openSite();
    await user.click(tab("글"));

    await user.type(screen.getByRole("textbox", { name: /^소개 한 줄/ }), " 밤에도 답합니다.");

    // 바뀜은 글자라 칸의 이름에도 실려 화면 읽기 프로그램이 "소개 한 줄 바뀜"으로 읽는다.
    expect(screen.getByRole("textbox", { name: "소개 한 줄 바뀜" })).toBeTruthy();
    expect(tab("글 바뀐 칸 1개")).toBeTruthy();
    const bar = screen.getByRole("group", { name: "저장" });
    expect(within(bar).getByText("바뀐 칸 1개")).toBeTruthy();
    expect(within(bar).getByText(/저장하면 다음에 위젯을 여는 사람부터 바뀐다/)).toBeTruthy();
  });

  test("값을 처음 값으로 되돌려 놓으면 바뀜도 저장 띠도 사라진다", async () => {
    serveSite();
    const user = await openSite();
    await user.click(tab("글"));
    const intro = screen.getByRole("textbox", { name: /^소개 한 줄/ });

    await user.type(intro, "x");
    expect(saveBar()).not.toBeNull();
    await user.type(intro, "{Backspace}");

    expect(saveBar()).toBeNull();
    expect(screen.queryByText("바뀜")).toBeNull();
    expect(screen.queryByRole("tab", { name: /바뀐 칸/ })).toBeNull();
  });

  test("예시 질문은 둘을 고쳐도 한 칸으로 센다", async () => {
    serveSite();
    const user = await openSite();
    await user.click(tab("글"));

    await user.type(screen.getByRole("textbox", { name: "예시 질문 1" }), "!");
    await user.type(screen.getByRole("textbox", { name: "예시 질문 2" }), "?");

    expect(
      within(screen.getByRole("group", { name: "저장" })).getByText("바뀐 칸 1개"),
    ).toBeTruthy();
    expect(tab("글 바뀐 칸 1개")).toBeTruthy();
  });

  test("탭을 옮겨도 바뀜과 저장 띠가 남는다", async () => {
    serveSite();
    const user = await openSite();
    await user.type(screen.getByRole("textbox", { name: /^에이전트/ }), "-2");

    await user.click(tab("모양"));

    expect(tab("기본 바뀐 칸 1개")).toBeTruthy();
    expect(saveBar()).not.toBeNull();
  });
});

describe("되돌리기는", () => {
  test("모든 칸을 마지막으로 저장한 값으로 돌려놓고 묻지 않는다", async () => {
    serveSite();
    const user = await openSite();
    await user.type(screen.getByRole("textbox", { name: /^에이전트/ }), "-2");
    await user.click(tab("모양"));
    await user.click(screen.getByRole("radio", { name: "군청" }));
    expect(
      within(screen.getByRole("group", { name: "저장" })).getByText("바뀐 칸 2개"),
    ).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "되돌리기" }));

    expect(saveBar()).toBeNull();
    expect(screen.getByRole("radio", { name: "녹청 (기본)" })).toHaveProperty("checked", true);
    await user.click(tab("기본"));
    expect(screen.getByRole("textbox", { name: /^에이전트/ })).toHaveProperty(
      "value",
      "support-bot",
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("탭 줄은", () => {
  test("고른 탭 하나로만 들어가고 좌우 화살표 키로 탭을 옮긴다", async () => {
    serveSite();
    const user = await openSite();
    expect(tab("기본").getAttribute("tabindex")).toBe("0");
    expect(tab("글").getAttribute("tabindex")).toBe("-1");

    tab("기본").focus();
    await user.keyboard("{ArrowRight}");

    expect(tab("글").getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(tab("글"));
    expect(screen.getByRole("textbox", { name: /^소개 한 줄/ })).toBeTruthy();

    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(document.activeElement).toBe(tab("위젯 테스트 페이지"));
  });

  test("탭마다 칸이 다르고 고른 탭이 패널의 이름이 된다", async () => {
    serveSite();
    const user = await openSite();
    await user.click(tab("로그인과 로그아웃"));

    const panel = screen.getByRole("tabpanel", { name: "로그인과 로그아웃" });
    expect(within(panel).getByRole("textbox", { name: /^로그인 주소/ })).toBeTruthy();
    expect(within(panel).getByRole("group", { name: /^로그아웃을 부르는 방법/ })).toBeTruthy();
    expect(within(panel).getByRole("group", { name: /^로그인 전 모양/ })).toBeTruthy();
  });

  test("로그인과 로그아웃 탭의 맨 위에는 로그인 상태 줄이 서는 조건을 알린다", async () => {
    serveSite();
    const user = await openSite();
    await user.click(tab("로그인과 로그아웃"));

    const panel = screen.getByRole("tabpanel", { name: "로그인과 로그아웃" });
    expect(
      within(panel).getByText("로그인 주소를 넣은 사이트에만 위젯에 로그인 상태 줄이 선다."),
    ).toBeTruthy();
  });

  test("예시 질문의 도움말은 더하기 단추 아래에 선다", async () => {
    serveSite();
    const user = await openSite();
    await user.click(tab("글"));

    const add = screen.getByRole("button", { name: "예시 질문 더하기" });
    const help = screen.getByText("첫 화면에 단추로 보이고, 누르면 그 질문이 보내진다.");
    // 문서 차례에서 도움말이 단추 뒤에 온다.
    expect(add.compareDocumentPosition(help) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("고르는 칸은", () => {
  test("라디오 묶음이라 화살표 키로 고르고 묶음 이름이 칸의 라벨이다", async () => {
    serveSite();
    const user = await openSite();
    await user.click(tab("글"));
    const group = screen.getByRole("group", { name: /^예시 질문의 모양/ });
    const first = within(group).getByRole("radio", { name: /세로 목록/ });
    expect(first).toHaveProperty("checked", true);

    first.focus();
    await user.keyboard("{ArrowDown}");

    expect(within(group).getByRole("radio", { name: /감기는 알약/ })).toHaveProperty(
      "checked",
      true,
    );
    expect(
      within(screen.getByRole("group", { name: "저장" })).getByText("바뀐 칸 1개"),
    ).toBeTruthy();
  });

  test("기본인 선택지의 이름 뒤에 기본이라고 적힌다", async () => {
    serveSite();
    const user = await openSite();
    await user.click(tab("글"));

    const group = screen.getByRole("group", { name: /^예시 질문의 모양/ });
    expect(within(group).getByRole("radio", { name: /세로 목록.*\(기본\)/ })).toBeTruthy();
    expect(
      within(group)
        .getByRole("radio", { name: /감기는 알약/ })
        .closest("label")?.textContent,
    ).not.toContain("(기본)");
  });
});

describe("예시 질문은", () => {
  test("넷이 차면 더하기 단추가 쓸 수 없는 상태가 된다", async () => {
    serveSite();
    const user = await openSite();
    await user.click(tab("글"));
    const add = screen.getByRole("button", { name: "예시 질문 더하기" });

    await user.click(add);
    await user.click(add);

    expect(screen.getAllByRole("textbox", { name: /^예시 질문 \d$/ })).toHaveLength(4);
    expect(add).toHaveProperty("disabled", true);
  });

  test("줄마다 지우기 단추가 있고 지우면 뒤 줄이 앞으로 온다", async () => {
    serveSite();
    const user = await openSite();
    await user.click(tab("글"));

    await user.click(screen.getByRole("button", { name: "예시 질문 1 지우기" }));

    expect(screen.getAllByRole("textbox", { name: /^예시 질문 \d$/ })).toHaveLength(1);
    expect(screen.getByRole("textbox", { name: "예시 질문 1" })).toHaveProperty(
      "value",
      "환불은 어떻게 신청하나요?",
    );
  });
});

describe("위젯 테스트 페이지에 담는다를 끄면", () => {
  test("발급자와 신원 확인 방식과 보고서 링크 칸이 사라지고, 바뀐 칸은 그 꺼짐 하나뿐이다", async () => {
    serveSite();
    const user = await openSite();
    await user.click(tab("위젯 테스트 페이지"));
    expect(screen.getByRole("textbox", { name: /^발급자/ })).toBeTruthy();
    expect(screen.getByRole("group", { name: /^신원 확인 방식/ })).toBeTruthy();
    expect(screen.getByRole("textbox", { name: /^보고서 링크/ })).toBeTruthy();

    await user.click(screen.getByRole("checkbox", { name: /^위젯 테스트 페이지에 담는다/ }));

    expect(screen.queryByRole("textbox", { name: /^발급자/ })).toBeNull();
    expect(screen.queryByRole("group", { name: /^신원 확인 방식/ })).toBeNull();
    expect(screen.queryByRole("textbox", { name: /^보고서 링크/ })).toBeNull();
    // 이 꺼짐 하나만 바뀐 칸이다. 사라진 세 칸은 세지 않는다.
    expect(
      within(screen.getByRole("group", { name: "저장" })).getByText("바뀐 칸 1개"),
    ).toBeTruthy();
  });

  test("저장하기 전에 다시 켜면 세 칸에 지난 값이 그대로 남아 있고 바뀐 칸도 없다", async () => {
    serveSite();
    const user = await openSite();
    await user.click(tab("위젯 테스트 페이지"));
    const toggle = screen.getByRole("checkbox", { name: /^위젯 테스트 페이지에 담는다/ });

    await user.click(toggle);
    await user.click(toggle);

    expect(screen.getByRole("textbox", { name: /^발급자/ })).toHaveProperty(
      "value",
      "https://help.example.com",
    );
    expect(screen.getByRole("textbox", { name: /^보고서 링크/ })).toHaveProperty(
      "value",
      "https://agent.example.com/reports/help-center.html",
    );
    expect(screen.queryByRole("group", { name: "저장" })).toBeNull();
  });

  test("저장하면 세 값이 비워져 간다", async () => {
    serveSite();
    const bodies = serveSave(() =>
      HttpResponse.json(
        siteFixture({
          portal_enabled: false,
          issuer: null,
          assurance: null,
          report_url: null,
          save_number: "8",
        }),
      ),
    );
    const user = await openSite();
    await user.click(tab("위젯 테스트 페이지"));
    await user.click(screen.getByRole("checkbox", { name: /^위젯 테스트 페이지에 담는다/ }));

    await user.click(screen.getByRole("button", { name: "저장" }));

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toMatchObject({
      portal_enabled: false,
      issuer: null,
      assurance: null,
      report_url: null,
    });
    // 저장 응답이 적용되기 전에는 칸이 잠겨 있으므로, 안내가 뜬 뒤에 다시 켠다.
    await screen.findByText(/저장했다/);
    // 저장이 되면 다시 켜도 세 칸은 빈 채로 선다.
    await user.click(screen.getByRole("checkbox", { name: /^위젯 테스트 페이지에 담는다/ }));
    expect(screen.getByRole("textbox", { name: /^발급자/ })).toHaveProperty("value", "");
    expect(screen.getByRole("textbox", { name: /^보고서 링크/ })).toHaveProperty("value", "");
  });
});

describe("저장은", () => {
  test("모든 칸과 읽은 저장 번호를 한 번에 보낸다", async () => {
    serveSite();
    const bodies = serveSave(() => HttpResponse.json(siteFixture({ save_number: "8" })));
    const user = await openSite();
    await user.click(tab("글"));
    await user.type(screen.getByRole("textbox", { name: /^소개 한 줄/ }), "!");

    await user.click(screen.getByRole("button", { name: "저장" }));

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toMatchObject({
      save_number: "7",
      agent: "support-bot",
      intro: "주문, 배송, 환불을 물어보세요.!",
      theme: "nokcheong",
      mode: null,
      example_questions: ["주문한 상품은 언제 오나요?", "환불은 어떻게 신청하나요?"],
    });
  });

  test("보내는 동안 칸의 값을 바꾸지 못하고 두 단추가 막히며 포커스가 저장에 남는다", async () => {
    serveSite();
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    serveSave(async () => {
      await gate;
      return HttpResponse.json(siteFixture({ save_number: "8" }));
    });
    const user = await openSite();
    await user.click(tab("글"));
    await user.type(screen.getByRole("textbox", { name: /^소개 한 줄/ }), "!");
    const save = screen.getByRole("button", { name: "저장" });

    await user.click(save);

    const intro = screen.getByRole("textbox", { name: /^소개 한 줄/ });
    expect(save.getAttribute("aria-busy")).toBe("true");
    expect(screen.getByRole("button", { name: "되돌리기" })).toHaveProperty("disabled", true);
    expect(intro.hasAttribute("readonly")).toBe(true);
    // 막는 동안에도 포커스는 눌렀던 저장 단추에 남는다. 칸을 눌러 보기 전에 본다.
    expect(document.activeElement).toBe(save);
    await user.type(intro, "더");
    expect(intro).toHaveProperty("value", "주문, 배송, 환불을 물어보세요.!");

    release();
    await waitFor(() => {
      expect(saveBar()).toBeNull();
    });
  });

  test("되어서 서버가 돌려준 값으로 양식을 다시 채우고 머리를 바꾸고 저장했다는 안내를 남긴다", async () => {
    serveSite();
    serveSave(() =>
      HttpResponse.json(
        siteFixture({
          // 서버가 앞뒤 공백을 잘라 낸다.
          intro: "공백을 잘랐다",
          save_number: "8",
          last_changed_at: "2026-11-16T11:05:00",
          last_changed_by: "kim.dev",
        }),
      ),
    );
    const user = await openSite();
    await user.click(tab("글"));
    await user.type(screen.getByRole("textbox", { name: /^소개 한 줄/ }), "  ");
    // 공백만 더한 것도 바뀐 칸이다.
    expect(saveBar()).not.toBeNull();

    await user.click(screen.getByRole("button", { name: "저장" }));

    expect(await screen.findByText("저장했다. 다음에 위젯을 여는 사람부터 바뀐다.")).toBeTruthy();
    expect(saveBar()).toBeNull();
    expect(screen.getByRole("textbox", { name: /^소개 한 줄/ })).toHaveProperty(
      "value",
      "공백을 잘랐다",
    );
    expect(screen.getByText("2026-11-16 11:05")).toBeTruthy();
    expect(screen.getByText("kim.dev")).toBeTruthy();
    expect(screen.queryByText("바뀜")).toBeNull();
    // 저장한 탭이 그대로다.
    expect(tab("글").getAttribute("aria-selected")).toBe("true");
  });

  test("저장했다는 안내는 다음 바뀜까지 남고 칸을 고치면 사라진다", async () => {
    serveSite();
    serveSave(() => HttpResponse.json(siteFixture({ save_number: "8" })));
    const user = await openSite();
    await user.type(screen.getByRole("textbox", { name: /^에이전트/ }), "-2");
    await user.click(screen.getByRole("button", { name: "저장" }));
    await screen.findByText(/저장했다/);

    await user.type(screen.getByRole("textbox", { name: /^에이전트/ }), "x");

    expect(screen.queryByText(/저장했다/)).toBeNull();
  });

  test("저장한 뒤의 저장 번호를 다음 저장에 실어 보낸다", async () => {
    serveSite();
    const bodies = serveSave(() => HttpResponse.json(siteFixture({ save_number: "8" })));
    const user = await openSite();
    await user.type(screen.getByRole("textbox", { name: /^에이전트/ }), "-2");
    await user.click(screen.getByRole("button", { name: "저장" }));
    await screen.findByText(/저장했다/);
    await user.type(screen.getByRole("textbox", { name: /^에이전트/ }), "-3");

    await user.click(screen.getByRole("button", { name: "저장" }));

    await waitFor(() => {
      expect(bodies).toHaveLength(2);
    });
    expect(bodies[1]).toMatchObject({ save_number: "8" });
  });

  test("되지 못하면 양식이 그대로이고 칸이 풀리며 저장 띠가 남는다", async () => {
    serveSite();
    serveSave(() => HttpResponse.json(envelope("internal_error", "서버 오류"), { status: 500 }));
    const user = await openSite();
    const agent = screen.getByRole("textbox", { name: /^에이전트/ });
    await user.type(agent, "-2");
    const save = screen.getByRole("button", { name: "저장" });

    await user.click(save);

    await waitFor(() => {
      expect(save.getAttribute("aria-busy")).toBeNull();
    });
    expect(agent).toHaveProperty("value", "support-bot-2");
    expect(agent.hasAttribute("readonly")).toBe(false);
    expect(saveBar()).not.toBeNull();
    expect(document.activeElement).toBe(save);
    expect(screen.queryByText(/저장했다/)).toBeNull();
  });
});
