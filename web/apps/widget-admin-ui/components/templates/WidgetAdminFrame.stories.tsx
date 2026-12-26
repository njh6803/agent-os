// 위젯 관리 화면의 틀(WidgetAdminFrame)을 탐색(WidgetAdminNav)과 계정 자리(AccountMenu)와 본문 한 줄로 그린다(portal-admin 티켓 04,
// 화면 디자인 mk-sites-m, mk-account-menu). 스토리 테스트의 넓은 폭(widget-admin-storybook-wide)에서는 왼쪽 옆 탐색의 맨 아래에
// 계정 자리가 서고, 좁은 폭(widget-admin-storybook-narrow)에서는 위 막대가 두 줄이 되어 첫 줄에 "위젯 관리 화면"과 계정 단추, 둘째
// 줄에 탐색이 선다. 메뉴가 열린 모양, "지금 누구인지"를 읽기 전의 틀만 선 모양을 둔다. 화면을 읽고 옮기는 행동은 페이지 시험
// (pages/OperatorScreen.test)이 본다.
import { expectedFocusRing, focusRingOf, semanticColor } from "@agent-os/ui/storybook/expect";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { AccountMenu } from "../organisms/AccountMenu";
import { WidgetAdminNav } from "../organisms/WidgetAdminNav";
import { WidgetAdminFrame } from "./WidgetAdminFrame";

/** 문서 뿌리에 선언된 디자인 토큰의 값. */
function rootToken(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** 창이 화면 중단점 `wide` 이상인가. */
function isWide(): boolean {
  return window.matchMedia(`(min-width: ${rootToken("--breakpoint-wide")})`).matches;
}

interface SitesScreenProps {
  /** false 면 "지금 누구인지"를 읽기 전이라 틀만 서고 계정 자리와 본문이 비었다. */
  readonly signedIn: boolean;
  /** 계정 메뉴가 열린 채 그린다(사진에 열린 모양을 남긴다). */
  readonly menuOpen: boolean;
}

/** 사이트 화면의 틀. 틀만 보이도록 본문은 제목 한 줄이다(사이트 목록을 담은 모양은 `SitesScreen`). */
function SitesScreen({ signedIn, menuOpen }: SitesScreenProps) {
  return (
    <WidgetAdminFrame
      nav={<WidgetAdminNav path="/sites" portalLink="https://visit.example.com/portal/" />}
      account={
        signedIn ? (
          <AccountMenu
            name="ops-lead"
            adminLink="https://admin.example.com:8443/"
            initiallyOpen={menuOpen}
          />
        ) : undefined
      }
    >
      {signedIn ? <h1 className="text-title">사이트</h1> : null}
    </WidgetAdminFrame>
  );
}

const meta = {
  title: "templates/WidgetAdminFrame",
  component: SitesScreen,
  parameters: { layout: "fullscreen" },
  args: { signedIn: true, menuOpen: false },
} satisfies Meta<typeof SitesScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * 로그인한 틀. 넓은 폭에서 옆 탐색은 폭 `nav` 이고 항목은 아이콘과 글자, 높이 `nav-item` 이다. 계정 자리는 그 맨 아래에 이름과
 * "Agent OS 운영자 계정"이 두 줄로 선다. 좁은 폭에서는 위 막대 첫 줄 오른쪽에 이름만 든 단추가 서고 항목은 글자만이다. 지금 항목은
 * `aria-current="page"` 와 `bg-selected` 이고, "테스트"는 새 탭으로 여는 링크다.
 */
export const SignedIn: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    const nav = canvas.getByRole("navigation", { name: "위젯 관리 화면" });
    const links = within(nav).getAllByRole("link");
    await expect(links.map((link) => link.textContent.trim())).toEqual([
      "사이트",
      "로그인 서버",
      "테스트 (새 탭에서 열림)",
    ]);
    const current = within(nav).getByRole("link", { current: "page" });
    await expect(current).toHaveTextContent("사이트");
    await expect(current).toHaveAttribute("href", "/sites");
    await expect(getComputedStyle(current).backgroundColor).toBe(
      semanticColor(current, "bg-selected"),
    );
    const test = within(nav).getByRole("link", { name: "테스트 (새 탭에서 열림)" });
    await expect(test).toHaveAttribute("target", "_blank");
    await expect(canvas.queryByRole("heading", { name: "위젯 관리 화면" })).toBeNull();
    await expect(canvas.getByRole("heading", { level: 1, name: "사이트" })).toBeVisible();
    // 본문 칸은 이름 없는 컨테이너다. 그 안의 컨테이너 기준 폭(`@split:`)이 본문 칸의 폭을 따른다.
    await expect(getComputedStyle(canvas.getByRole("main")).containerType).toBe("inline-size");

    const account = canvas.getByRole("button", { name: /ops-lead/ });
    await expect(account).toHaveAttribute("aria-haspopup", "menu");
    await expect(account).toHaveAttribute("aria-expanded", "false");
    if (isWide()) {
      // 폭 `nav` 는 옆 탐색 전체(머리 요소)의 폭이다.
      const side = nav.closest("header");
      await expect(`${String(side?.getBoundingClientRect().width)}px`).toBe(
        rootToken("--spacing-nav"),
      );
      await expect(`${String(current.getBoundingClientRect().height)}px`).toBe(
        rootToken("--spacing-nav-item"),
      );
      // 계정 자리는 탐색 항목 아래, 옆 탐색의 맨 아래에 선다. "Agent OS 운영자 계정"이 단추 안에 보인다.
      await expect(account.getBoundingClientRect().top).toBeGreaterThan(
        test.getBoundingClientRect().bottom,
      );
      await expect(within(account).getByText("Agent OS 운영자 계정")).toBeVisible();
    } else {
      // 위 막대는 두 줄이다. 첫 줄에 계정 단추, 그 아래 줄에 탐색이 선다.
      await expect(account.getBoundingClientRect().bottom).toBeLessThanOrEqual(
        nav.getBoundingClientRect().top,
      );
      await expect(within(account).getByText("Agent OS 운영자 계정")).not.toBeVisible();
    }

    // 키보드로 첫 항목에 포커스를 옮긴다. 사진은 이 앞의 그림이다(`.claude/rules/web-design.md`).
    await userEvent.tab();
    const first = within(nav).getByRole("link", { name: "사이트" });
    await expect(first).toHaveFocus();
    await expect(focusRingOf(first)).toEqual(expectedFocusRing(first));
  },
};

/** 다크. 같은 틀을 다크 모드로 그린다. 색은 모두 쓰임새 토큰이라 모드가 바꾼다. */
export const SignedInDark: Story = {
  globals: { mode: "dark" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const current = within(canvas.getByRole("navigation", { name: "위젯 관리 화면" })).getByRole(
      "link",
      { current: "page" },
    );
    await expect(getComputedStyle(current).backgroundColor).toBe(
      semanticColor(current, "bg-selected"),
    );
  },
};

/**
 * 계정 자리를 눌러 연 메뉴. 넓은 폭에서는 위로, 좁은 폭에서는 아래로 열리고 좁은 폭의 메뉴 맨 위에 "Agent OS 운영자 계정"과 이름이
 * 선다. 메뉴에는 새 탭으로 여는 "관리 화면 열기"뿐이고 로그아웃 단추는 없다. 로그아웃이 어디서 되는지를 메뉴 아래에 안내한다.
 */
export const MenuOpen: Story = {
  args: { menuOpen: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const account = canvas.getByRole("button", { name: /ops-lead/ });
    await expect(account).toHaveAttribute("aria-expanded", "true");
    const menu = canvas.getByRole("menu", { name: "ops-lead 계정" });
    const open = within(menu).getByRole("menuitem", { name: "관리 화면 열기 (새 탭에서 열림)" });
    await expect(open).toHaveAttribute("href", "https://admin.example.com:8443/");
    await expect(open).toHaveAttribute("target", "_blank");
    await expect(canvas.queryByRole("menuitem", { name: /로그아웃/ })).toBeNull();
    await expect(
      canvas.getByText(
        "로그아웃은 관리 화면에서 한다. 관리 화면에서 로그아웃하면 이 화면에서도 나간다.",
      ),
    ).toBeVisible();
    const box = menu.getBoundingClientRect();
    const spot = account.getBoundingClientRect();
    if (isWide()) {
      await expect(box.bottom).toBeLessThanOrEqual(spot.top);
    } else {
      await expect(box.top).toBeGreaterThanOrEqual(spot.bottom);
      await expect(within(menu).getByText("Agent OS 운영자 계정")).toBeVisible();
    }
    // 그림자와 테두리는 메뉴를 감싼 카드에 있다(안내가 메뉴 밖, 같은 카드 안에 서기 때문이다).
    await expect(getComputedStyle(menu.parentElement ?? menu).boxShadow).not.toBe("none");
  },
};

/** "지금 누구인지"를 읽기 전. 틀만 서고 계정 자리와 본문은 비었다. */
export const BeforeSignedIn: Story = {
  args: { signedIn: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("navigation", { name: "위젯 관리 화면" })).toBeVisible();
    await expect(canvas.queryByRole("button", { name: /ops-lead/ })).toBeNull();
    await expect(canvas.getByRole("main")).toBeEmptyDOMElement();
  },
};
