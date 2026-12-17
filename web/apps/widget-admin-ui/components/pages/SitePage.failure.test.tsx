// 사이트 화면에서 저장이 되지 못했을 때의 표시와 주소 칸을 벗어날 때의 검사(portal-admin 티켓 08). 주 이음매다. 페이지를 jsdom 에
// 그리고 HTTP 만 MSW 가 받는다. 저장이 되지 못하는 갈래는 넷(값이 거절됨, 다른 계정이 먼저 고침, 요청이 닿지 않음, 로그인이 끝남)이고,
// 마지막은 문과 함께 보는 `SitePage.signedout.test.tsx` 가 맡는다.

import { act, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, test } from "vitest";
import type { Violation } from "../../api/site";
import { envelope, network } from "../../testing/network";
import { siteFixture } from "../../testing/site";
import {
  openSite,
  rejection,
  saveBar,
  serveSave,
  serveSite,
  SITE_PATH,
  tab,
} from "../../testing/sitePage";

/** 칸에 달린 설명(오류 글 포함)의 글을 모은다. */
function descriptionOf(control: HTMLElement): string {
  const ids = control.getAttribute("aria-describedby")?.split(" ") ?? [];
  return ids.map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
}

const barNotice = () => within(screen.getByRole("group", { name: "저장" })).getByRole("alert");

function violation(field: string, reason: Violation["reason"], site: string | null = null) {
  return { field, reason, site, message: "값이 어긋났다" } satisfies Violation;
}

describe("서버가 값을 거절하면", () => {
  test("첫 오류가 든 탭이 골라지고 그 칸에 까닭이 서며 포커스가 가고 양식은 그대로다", async () => {
    serveSite();
    serveSave(() => rejection([violation("body.issuer", "issuer_taken", "other-site")]));
    const user = await openSite();
    await user.click(tab("위젯 테스트 페이지"));
    const issuer = screen.getByRole("textbox", { name: /^발급자/ });
    await user.clear(issuer);
    await user.type(issuer, "https://other.example.com");
    // 다른 탭에서 저장한다. 거절되면 오류가 든 탭으로 옮겨 간다.
    await user.click(tab("기본"));

    await user.click(screen.getByRole("button", { name: "저장" }));

    await waitFor(() => {
      expect(tab(/^위젯 테스트 페이지/).getAttribute("aria-selected")).toBe("true");
    });
    const field = screen.getByRole("textbox", { name: /^발급자/ });
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(descriptionOf(field)).toContain(
      "이 발급자는 사이트 other-site이 이미 쓴다. 발급자는 사이트마다 달라야 한다.",
    );
    await waitFor(() => {
      expect(document.activeElement).toBe(field);
    });
    expect(field).toHaveProperty("value", "https://other.example.com");
    expect(tab(/^위젯 테스트 페이지.*오류 칸 1개/)).toBeTruthy();
    expect(barNotice().textContent).toContain("저장하지 못했다. 칸 1개를 고친다.");
    // 저장은 다시 누를 수 있다.
    expect(screen.getByRole("button", { name: "저장" })).toHaveProperty("disabled", false);
  });

  test("그 칸을 고치면 그 칸의 오류만 사라지고, 오류가 모두 사라지면 저장 띠의 글도 사라진다", async () => {
    serveSite();
    serveSave(() => rejection([violation("body.issuer", "issuer_taken", "other-site")]));
    const user = await openSite();
    await user.click(tab("위젯 테스트 페이지"));
    const issuer = screen.getByRole("textbox", { name: /^발급자/ });
    await user.clear(issuer);
    await user.type(issuer, "https://other.example.com");
    await user.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => {
      expect(barNotice().textContent).toContain("저장하지 못했다");
    });

    await user.type(screen.getByRole("textbox", { name: /^발급자/ }), "/a");

    expect(
      screen.getByRole("textbox", { name: /^발급자/ }).getAttribute("aria-invalid"),
    ).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText(/오류 칸/)).toBeNull();
  });

  test("비워 둘 수 없는 칸은 그 까닭이 칸 아래에 선다", async () => {
    serveSite();
    serveSave(() => rejection([violation("body.agent", "required")]));
    const user = await openSite();
    await user.type(screen.getByRole("textbox", { name: /^에이전트/ }), "-2");

    await user.click(screen.getByRole("button", { name: "저장" }));

    await waitFor(() => {
      expect(descriptionOf(screen.getByRole("textbox", { name: /^에이전트/ }))).toContain(
        "비워 둘 수 없다.",
      );
    });
  });

  test("칸으로 읽지 못하는 거절은 요청 실패로 보이고 양식은 그대로다", async () => {
    serveSite();
    serveSave(() => rejection([violation("body.nothing_like_it", "required")]));
    const user = await openSite();
    const agent = screen.getByRole("textbox", { name: /^에이전트/ });
    await user.type(agent, "-2");

    await user.click(screen.getByRole("button", { name: "저장" }));

    await waitFor(() => {
      expect(barNotice().textContent).toContain("저장하지 못했다. 잠시 뒤 다시 저장한다.");
    });
    expect(agent).toHaveProperty("value", "support-bot-2");
    expect(screen.queryByText(/오류 칸/)).toBeNull();
  });
});

describe("다른 계정이 먼저 고쳤으면", () => {
  test("저장 띠가 그 까닭을 말하고 양식은 그대로이며, 새로 불러오면 바뀜을 버리고 서버의 값으로 다시 선다", async () => {
    serveSite();
    serveSave(() => HttpResponse.json(envelope("conflict", "저장 번호가 다르다"), { status: 409 }));
    const user = await openSite();
    await user.click(tab("글"));
    const intro = screen.getByRole("textbox", { name: /^소개 한 줄/ });
    await user.type(intro, " 밤에도 답합니다.");

    await user.click(screen.getByRole("button", { name: "저장" }));

    await waitFor(() => {
      expect(barNotice().textContent).toContain(
        "다른 계정이 이 사이트를 먼저 고쳤다. 새로 불러온 뒤 다시 고친다.",
      );
    });
    expect(intro).toHaveProperty("value", "주문, 배송, 환불을 물어보세요. 밤에도 답합니다.");

    serveSite(siteFixture({ intro: "다른 계정이 고쳤다", save_number: "9" }));
    await user.click(screen.getByRole("button", { name: "새로 불러오기" }));

    // 양식을 새로 세우므로 고른 탭도 처음(기본)으로 돌아온다.
    await waitFor(() => {
      expect(saveBar()).toBeNull();
    });
    await user.click(tab("글"));
    expect(screen.getByRole("textbox", { name: /^소개 한 줄/ })).toHaveProperty(
      "value",
      "다른 계정이 고쳤다",
    );
    expect(screen.queryByText(/먼저 고쳤다/)).toBeNull();
  });

  test("새로 읽지 못하면 바뀜을 버리지 않고 저장 띠의 글과 새로 불러오기가 그대로 남는다", async () => {
    serveSite();
    serveSave(() => HttpResponse.json(envelope("conflict", "저장 번호가 다르다"), { status: 409 }));
    const user = await openSite();
    await user.click(tab("글"));
    const intro = screen.getByRole("textbox", { name: /^소개 한 줄/ });
    await user.type(intro, " 밤에도 답합니다.");
    await user.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => {
      expect(barNotice().textContent).toContain("먼저 고쳤다");
    });

    let reads = 0;
    network.use(
      http.get(SITE_PATH(), () => {
        reads += 1;
        return HttpResponse.json(envelope("service_unavailable", "서버가 답하지 않았다"), {
          status: 503,
        });
      }),
    );
    await user.click(screen.getByRole("button", { name: "새로 불러오기" }));
    await waitFor(() => {
      expect(reads).toBe(1);
    });
    // 읽기 실패가 화면에 닿을 시간을 준다. 양식이 다시 서면 이 시간 안에 저장 띠가 사라진다.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    expect(screen.getByRole("textbox", { name: /^소개 한 줄/ })).toBe(intro);
    expect(intro).toHaveProperty("value", "주문, 배송, 환불을 물어보세요. 밤에도 답합니다.");
    expect(barNotice().textContent).toContain("먼저 고쳤다");
    expect(screen.getByRole("button", { name: "새로 불러오기" })).toBeTruthy();
  });

  test("새로 읽는 동안 칸과 단추가 막히고 한 번 더 눌러도 읽기는 하나뿐이며, 읽고 나면 서버의 값으로 선다", async () => {
    serveSite();
    serveSave(() => HttpResponse.json(envelope("conflict", "저장 번호가 다르다"), { status: 409 }));
    const user = await openSite();
    await user.click(tab("글"));
    const intro = screen.getByRole("textbox", { name: /^소개 한 줄/ });
    await user.type(intro, " 밤에도 답합니다.");
    await user.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => {
      expect(barNotice().textContent).toContain("먼저 고쳤다");
    });

    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let reads = 0;
    network.use(
      http.get(SITE_PATH(), async () => {
        reads += 1;
        await gate;
        return HttpResponse.json(siteFixture({ intro: "다른 계정이 고쳤다", save_number: "9" }));
      }),
    );
    const reload = screen.getByRole("button", { name: "새로 불러오기" });
    await user.click(reload);
    await waitFor(() => {
      expect(reads).toBe(1);
    });

    // 읽는 동안: 칸은 읽기 전용이고 되돌리기와 저장은 막히며 새로 불러오기는 불러오는 중이다(포커스가 남는다).
    expect(reload.getAttribute("aria-busy")).toBe("true");
    expect(document.activeElement).toBe(reload);
    expect(intro.hasAttribute("readonly")).toBe(true);
    expect(screen.getByRole("button", { name: "되돌리기" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "저장" })).toHaveProperty("disabled", true);
    await user.type(intro, "더");
    expect(intro).toHaveProperty("value", "주문, 배송, 환불을 물어보세요. 밤에도 답합니다.");
    await user.click(reload);
    expect(reads).toBe(1);

    release();
    await waitFor(() => {
      expect(saveBar()).toBeNull();
    });
    await user.click(tab("글"));
    expect(screen.getByRole("textbox", { name: /^소개 한 줄/ })).toHaveProperty(
      "value",
      "다른 계정이 고쳤다",
    );
    expect(reads).toBe(1);
  });
});

describe("요청이 닿지 않았거나 서버가 오류를 냈으면", () => {
  test("다시 저장하라는 글이 서고 새로 불러오기는 없으며, 다시 저장해 되면 글이 사라진다", async () => {
    serveSite();
    serveSave(() => HttpResponse.json(envelope("internal_error", "서버 오류"), { status: 500 }));
    const user = await openSite();
    await user.type(screen.getByRole("textbox", { name: /^에이전트/ }), "-2");

    await user.click(screen.getByRole("button", { name: "저장" }));

    await waitFor(() => {
      expect(barNotice().textContent).toContain("저장하지 못했다. 잠시 뒤 다시 저장한다.");
    });
    expect(screen.queryByRole("button", { name: "새로 불러오기" })).toBeNull();

    serveSave(() => HttpResponse.json(siteFixture({ save_number: "8" })));
    await user.click(screen.getByRole("button", { name: "저장" }));

    expect(await screen.findByText(/저장했다/)).toBeTruthy();
    expect(saveBar()).toBeNull();
  });
});

describe("주소 칸을 벗어나면", () => {
  test("서버에 보내기 전에 어긋난 주소의 까닭이 서고, 칸을 고치면 사라진다", async () => {
    serveSite();
    const user = await openSite();
    await user.click(tab("로그인과 로그아웃"));
    const login = screen.getByRole("textbox", { name: /^로그인 주소/ });
    // 사이트에 이미 로그인 주소가 있어 비우고 새로 적는다.
    await user.clear(login);
    await user.type(login, "help.example.com/login");

    await user.tab();

    expect(login.getAttribute("aria-invalid")).toBe("true");
    expect(descriptionOf(login)).toContain("https://로 시작하는 완전한 주소를 넣는다.");
    expect(tab(/^로그인과 로그아웃.*오류 칸 1개/)).toBeTruthy();

    await user.type(login, "x");

    expect(login.getAttribute("aria-invalid")).toBeNull();
  });

  test("옳은 주소와 비운 칸에는 오류가 서지 않는다", async () => {
    serveSite();
    const user = await openSite();
    await user.click(tab("로그인과 로그아웃"));
    const login = screen.getByRole("textbox", { name: /^로그인 주소/ });

    await user.clear(login);
    await user.type(login, "https://help.example.com/other-login");
    await user.tab();

    expect(login.getAttribute("aria-invalid")).toBeNull();

    await user.clear(login);
    await user.tab();

    expect(login.getAttribute("aria-invalid")).toBeNull();
  });

  test("주소에 이름이나 비밀번호가 들면 그 까닭이 선다", async () => {
    serveSite();
    const user = await openSite();
    await user.click(tab("로그인과 로그아웃"));
    const login = screen.getByRole("textbox", { name: /^로그인 주소/ });
    await user.clear(login);
    await user.type(login, "https://user:pw@help.example.com/login");

    await user.tab();

    expect(descriptionOf(login)).toContain("주소에 이름이나 비밀번호를 넣을 수 없다.");
  });
});
