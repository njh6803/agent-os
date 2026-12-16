// 사이트 목록(SiteList)을 위젯 관리 화면의 틀(WidgetAdminFrame) 안에 그린다(portal-admin 티켓 06, 화면 디자인 Main,
// mk-sites-empty, mk-sites-m). 조직체는 템플릿을 import 하지 못해 틀을 두른 이 화면의 스토리는 템플릿의 자리에 둔다. 스토리 테스트의
// 넓은 폭(widget-admin-storybook-wide)에서는 표가, 좁은 폭(widget-admin-storybook-narrow)에서는 사이트마다 카드가 선다. 값이 있을 때,
// 빈 때, 다시 받아 오는 중, 받지 못했을 때, 다크를 둔다. 줄의 시각은 브라우저의 시간대로 적히므로 글자는 단언하지 않고 짜임만 본다.
// 서버에 묻는 행동은 페이지 시험(pages/SitesPage.test)이 본다.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, within } from "storybook/test";
import { RequestFailure } from "../../api/failure";
import { AccountMenu } from "../organisms/AccountMenu";
import { SiteList } from "../organisms/SiteList";
import { WidgetAdminNav } from "../organisms/WidgetAdminNav";
import { WidgetAdminFrame } from "./WidgetAdminFrame";

type SiteListProps = Parameters<typeof SiteList>[0];

/** 사이트 목록을 틀에 놓은 한 화면. */
function SitesScreen(props: SiteListProps) {
  return (
    <WidgetAdminFrame
      nav={<WidgetAdminNav portalLink="https://visit.example.com/portal/" />}
      account={<AccountMenu name="ops-lead" adminLink="https://admin.example.com:8443/" />}
    >
      <SiteList {...props} />
    </WidgetAdminFrame>
  );
}

const SITES: SiteListProps["data"] = [
  {
    name: "help-center",
    heading: "고객센터 도우미",
    agent: "support-bot",
    portal_enabled: true,
    assurance: "both",
    last_changed_at: "2026-11-16T10:42:00Z",
    last_changed_by: "ops-lead",
  },
  {
    name: "partner-trial",
    heading: "파트너 체험",
    agent: "calc",
    portal_enabled: true,
    assurance: "login",
    last_changed_at: "2026-11-16T09:15:00Z",
    last_changed_by: "kim.dev",
  },
  {
    name: "demo",
    heading: "Agent OS 데모",
    agent: "support-bot",
    portal_enabled: true,
    assurance: "anonymous",
    last_changed_at: "2026-11-15T18:20:00Z",
    last_changed_by: "ops-lead",
  },
  {
    name: "shop",
    heading: null,
    agent: "support-bot",
    portal_enabled: false,
    assurance: null,
    last_changed_at: "2026-11-14T11:30:00Z",
    last_changed_by: "ops-lead",
  },
  {
    name: "legacy-intranet",
    heading: "사내 도우미",
    agent: "helpdesk",
    portal_enabled: false,
    assurance: null,
    last_changed_at: null,
    last_changed_by: null,
  },
];

const meta = {
  title: "templates/SitesScreen",
  component: SitesScreen,
  parameters: { layout: "fullscreen" },
  args: { data: SITES, error: undefined, isValidating: false, onRefresh: fn() },
} satisfies Meta<typeof SitesScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * 값이 있을 때. 머리에 제목과 사이트 수, 설명, "새로 고침"과 "사이트 등록"이 서고 줄은 서버가 답한 차례 그대로다. 넓은 폭은 표(열
 * 다섯), 좁은 폭은 사이트마다 카드다. 위젯 이름이 빈 줄(`shop`)은 에이전트의 이름을 흐리게 보이고, 담지 않은 줄은 흐린 "담지
 * 않음", 바꾼 기록이 없는 줄(`legacy-intranet`)은 마지막으로 바꾼 때가 비어 보인다.
 */
export const Filled: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { level: 1, name: "사이트" })).toBeVisible();
    await expect(canvas.getByText("5")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "새로 고침" })).toBeVisible();
    await expect(canvas.getByRole("link", { name: "사이트 등록" })).toHaveAttribute("href", "/new");

    const table = canvas.queryByRole("table");
    const cards = canvas.queryByRole("list", { name: "사이트" });
    // 둘은 같은 줄을 그리고, 본문 칸의 폭이 어느 쪽이 보일지 가른다.
    await expect((table === null) !== (cards === null)).toBe(true);
    if (table !== null) {
      const heads = within(table)
        .getAllByRole("columnheader")
        .map((head) => head.textContent.trim());
      await expect(heads).toEqual([
        "사이트 이름",
        "위젯 이름",
        "에이전트",
        "위젯 테스트 페이지",
        "마지막으로 바꾼 때",
      ]);
      const names = within(table)
        .getAllByRole("link")
        .map((link) => link.textContent.trim());
      await expect(names).toEqual([
        "help-center",
        "partner-trial",
        "demo",
        "shop",
        "legacy-intranet",
      ]);
      await expect(within(table).getByRole("link", { name: "shop" })).toHaveAttribute(
        "href",
        "/sites/shop",
      );
      // 담지 않은 줄이 둘(`shop`, `legacy-intranet`)이다.
      await expect(within(table).getAllByText("담지 않음", { selector: "td" })).toHaveLength(2);
    }
    if (cards !== null) {
      await expect(within(cards).getAllByRole("listitem")).toHaveLength(5);
      await expect(within(cards).getByRole("link", { name: "help-center" })).toHaveAttribute(
        "href",
        "/sites/help-center",
      );
    }
  },
};

/** 다크. 같은 화면을 다크 모드로 그린다. 색은 모두 쓰임새 토큰이라 모드가 바꾼다. */
export const FilledDark: Story = {
  globals: { mode: "dark" },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("heading", { level: 1, name: "사이트" }),
    ).toBeVisible();
  },
};

/** 처음 배포한 직후. 표도 카드도 없고 "등록된 사이트가 없다"와 "사이트 등록"이 선다. 머리의 사이트 수는 0이다. */
export const Empty: Story = {
  args: { data: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { name: "등록된 사이트가 없다" })).toBeVisible();
    await expect(canvas.getByText("0")).toBeVisible();
    await expect(canvas.queryByRole("table")).toBeNull();
    await expect(canvas.queryByRole("list", { name: "사이트" })).toBeNull();
    const register = canvas.getAllByRole("link", { name: "사이트 등록" });
    await expect(register).toHaveLength(2);
    for (const link of register) {
      await expect(link).toHaveAttribute("href", "/new");
    }
  },
};

/** 보인 줄을 다시 받아 오는 중. 줄은 그대로 있고 "새로 고침"만 불러오는 중이 된다. */
export const Refreshing: Story = {
  args: { isValidating: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const refresh = canvas.getByRole("button", { name: "새로 고침" });
    await expect(refresh).toHaveAttribute("aria-busy", "true");
    await expect(canvas.getByText("5")).toBeVisible();
  },
};

/** 처음 받아 오는 중. 진행 표시만 서고 빈 목록이라는 글은 서지 않는다. */
export const Loading: Story = {
  args: { data: undefined },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole("progressbar", { name: "사이트 목록을 불러오는 중" }),
    ).toBeVisible();
    await expect(canvas.queryByRole("heading", { name: "등록된 사이트가 없다" })).toBeNull();
  },
};

/** 받지 못했을 때. 위험 알림이 서고 보인 줄은 지운다. 서버의 메시지는 알림 본문에 보인다. */
export const Failed: Story = {
  args: {
    data: undefined,
    error: new RequestFailure(500, {
      code: "internal_error",
      message: "서버가 요청을 처리하지 못했다",
      request_id: "req-0042",
      violations: [],
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const alert = canvas.getByRole("alert");
    await expect(within(alert).getByText("사이트 목록을 읽지 못했다")).toBeVisible();
    await expect(within(alert).getByText("서버가 요청을 처리하지 못했다")).toBeVisible();
    await expect(within(alert).getByText("req-0042")).toBeVisible();
    await expect(canvas.queryByRole("table")).toBeNull();
    await expect(canvas.queryByRole("list", { name: "사이트" })).toBeNull();
  },
};
