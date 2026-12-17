// 사이트 화면에서 바뀐 채 떠나려 할 때의 확인(portal-admin 티켓 08). 주 이음매다. 페이지를 jsdom 에 그리고 HTTP 만 MSW 가 받는다.
// 떠나는 길은 같은 탭에서 다른 곳으로 가는 링크와 브라우저 탭 닫기·새로 고침이다. 탭을 바꾸는 것은 떠나는 것이 아니라 묻지 않는다.
//
// 링크를 누른 끝에 jsdom 이 이동을 흉내 내지 못해 오류를 내므로, 누름이 닿았는지는 문서 맨 끝(거품 단계)의 감시자로 본다. 감시자는 이동을
// 막는다. 확인 창이 링크를 멈춰 두었다면 첫 누름은 이 감시자에 닿지 않는다(캡처 단계에서 멈췄기 때문이다).

import { screen, within } from "@testing-library/react";
import { HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { siteFixture } from "../../testing/site";
import { openSite, serveSave, serveSite, tab } from "../../testing/sitePage";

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

const leaveLink = () => screen.getByRole("link", { name: "사이트 목록" });
const dialog = () => screen.queryByRole("dialog", { name: "저장하지 않은 바뀜이 있다" });

async function changeAgent(user: Awaited<ReturnType<typeof openSite>>): Promise<void> {
  await user.type(screen.getByRole("textbox", { name: /^에이전트/ }), "-2");
}

describe("바뀐 칸이 없으면", () => {
  test("링크를 눌러도 묻지 않고 그대로 간다", async () => {
    serveSite();
    const user = await openSite();

    await user.click(leaveLink());

    expect(dialog()).toBeNull();
    expect(reached).toEqual(["/sites"]);
  });

  test("브라우저 탭을 닫거나 새로 고치는 것도 막지 않는다", async () => {
    serveSite();
    await openSite();

    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
  });
});

describe("바뀐 칸이 있는 채 다른 곳으로 가는 링크를 누르면", () => {
  test("가지 않고 확인 창이 바뀐 칸 수를 알리며 포커스가 머무르기에 선다", async () => {
    serveSite();
    const user = await openSite();
    await changeAgent(user);
    await user.click(tab("글"));
    await user.type(screen.getByRole("textbox", { name: /^소개 한 줄/ }), "!");

    await user.click(leaveLink());

    const box = screen.getByRole("dialog", { name: "저장하지 않은 바뀜이 있다" });
    expect(
      within(box).getByText("바뀐 칸 2개를 저장하지 않았다. 떠나면 바뀜이 사라진다."),
    ).toBeTruthy();
    expect(document.activeElement).toBe(within(box).getByRole("button", { name: "머무르기" }));
    expect(reached).toEqual([]);
  });

  test("머무르기를 누르면 창이 닫히고 바뀜이 그대로이며 포커스가 누르던 링크로 돌아온다", async () => {
    serveSite();
    const user = await openSite();
    await changeAgent(user);
    await user.click(leaveLink());

    await user.click(screen.getByRole("button", { name: "머무르기" }));

    expect(dialog()).toBeNull();
    expect(reached).toEqual([]);
    expect(screen.getByRole("textbox", { name: /^에이전트/ })).toHaveProperty(
      "value",
      "support-bot-2",
    );
    expect(document.activeElement).toBe(leaveLink());
  });

  test("Esc 도 머무르기다", async () => {
    serveSite();
    const user = await openSite();
    await changeAgent(user);
    await user.click(leaveLink());

    await user.keyboard("{Escape}");

    expect(dialog()).toBeNull();
    expect(reached).toEqual([]);
  });

  test("버리고 떠나기를 누르면 멈춘 링크로 한 번 간다", async () => {
    serveSite();
    const user = await openSite();
    await changeAgent(user);
    await user.click(leaveLink());

    await user.click(screen.getByRole("button", { name: "버리고 떠나기" }));

    expect(reached).toEqual(["/sites"]);
    expect(dialog()).toBeNull();
  });

  test("떠나기를 고른 뒤 브라우저의 닫기 확인은 한 번 더 띄우지 않는다", async () => {
    serveSite();
    const user = await openSite();
    await changeAgent(user);
    await user.click(leaveLink());
    await user.click(screen.getByRole("button", { name: "버리고 떠나기" }));

    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
  });

  test("Tab 은 창 안에서만 돈다", async () => {
    serveSite();
    const user = await openSite();
    await changeAgent(user);
    await user.click(leaveLink());
    const stay = screen.getByRole("button", { name: "머무르기" });
    const discard = screen.getByRole("button", { name: "버리고 떠나기" });

    await user.tab();
    expect(document.activeElement).toBe(discard);
    await user.tab();
    expect(document.activeElement).toBe(stay);
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(discard);
  });
});

describe("떠나는 것이 아닌 이동은", () => {
  test("탭을 바꾸는 것은 묻지 않는다", async () => {
    serveSite();
    const user = await openSite();
    await changeAgent(user);

    await user.click(tab("모양"));

    expect(dialog()).toBeNull();
    expect(tab("모양").getAttribute("aria-selected")).toBe("true");
  });

  test("새 탭으로 여는 링크는 묻지 않는다", async () => {
    serveSite();
    const user = await openSite();
    await changeAgent(user);

    await user.click(screen.getByRole("link", { name: /위젯 테스트 페이지에서 열기/ }));

    expect(dialog()).toBeNull();
    expect(reached).toEqual(["https://visit.example.com/portal/?site=help-center"]);
  });

  test("주소를 풀 수 없는 링크는 막지 않고 오류도 내지 않는다", async () => {
    serveSite();
    const user = await openSite();
    await changeAgent(user);
    const broken = document.createElement("a");
    broken.setAttribute("href", "http://[");
    broken.textContent = "깨진 링크";
    document.body.append(broken);
    // 문서의 누름 처리기가 던지면 jsdom 이 창의 error 이벤트로 알린다. 던진 오류를 여기서 받아 단언으로 본다.
    const thrown: string[] = [];
    function collect(event: ErrorEvent): void {
      event.preventDefault();
      thrown.push(event.message);
    }
    window.addEventListener("error", collect);

    await user.click(broken);
    window.removeEventListener("error", collect);
    broken.remove();

    expect(thrown).toEqual([]);
    expect(dialog()).toBeNull();
    expect(reached).toEqual(["http://["]);
  });

  test("조합 키를 누르고 누른 링크(새 탭으로 열기)는 묻지 않는다", async () => {
    serveSite();
    const user = await openSite();
    await changeAgent(user);

    await user.keyboard("{Control>}");
    await user.click(leaveLink());
    await user.keyboard("{/Control}");

    expect(dialog()).toBeNull();
    expect(reached).toEqual(["/sites"]);
  });
});

describe("바뀜이 없어지면", () => {
  test("저장이 되면 링크를 눌러도 묻지 않는다", async () => {
    serveSite();
    serveSave(() => HttpResponse.json(siteFixture({ save_number: "8" })));
    const user = await openSite();
    await changeAgent(user);
    await user.click(screen.getByRole("button", { name: "저장" }));
    await screen.findByText(/저장했다/);

    await user.click(leaveLink());

    expect(dialog()).toBeNull();
    expect(reached).toEqual(["/sites"]);
  });

  test("되돌리면 링크를 눌러도 묻지 않는다", async () => {
    serveSite();
    const user = await openSite();
    await changeAgent(user);
    await user.click(screen.getByRole("button", { name: "되돌리기" }));

    await user.click(leaveLink());

    expect(dialog()).toBeNull();
  });

  test("확인 창이 뜬 채 바뀜이 없어졌다가 다시 고쳐도 낡은 확인 창이 저절로 뜨지 않는다", async () => {
    serveSite();
    const user = await openSite();
    await changeAgent(user);
    await user.click(leaveLink());
    expect(dialog()).not.toBeNull();
    await user.click(screen.getByRole("button", { name: "되돌리기" }));
    expect(dialog()).toBeNull();

    await changeAgent(user);

    expect(dialog()).toBeNull();
    expect(reached).toEqual([]);
  });
});

describe("바뀜이 있는 채 브라우저 탭을 닫거나 새로 고치면", () => {
  test("브라우저가 띄우는 확인에 맡긴다", async () => {
    serveSite();
    const user = await openSite();
    await changeAgent(user);

    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });
});
