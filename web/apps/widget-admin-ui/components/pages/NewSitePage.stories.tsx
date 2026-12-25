// 사이트를 등록하는 화면(SiteEditor 의 등록 모양)을 틀(WidgetAdminFrame) 안에 그린다(portal-admin 티켓 09, 완성 화면 `mk-site-new.dc.html`).
// 서버에 묻는 `NewSitePage` 대신 편집기를 바로 그리는 까닭은 사진 비교가 클릭하기 전의 그림이고 네트워크를 쓰지 않기 때문이다.
// 넓은 폭에서는 양식 옆에 미리보기가 서고, 위젯 이름과 에이전트가 모두 비어 있어 위젯 머리에 흐린 "위젯의 이름"이 보인다. 좁은 폭에서는
// 머리의 "미리보기" 단추가 같은 미리보기를 창으로 연다. 등록하는 행동은 페이지 시험(pages/NewSitePage.test)이 본다.
import { semanticColor } from "@agent-os/ui/storybook/expect";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import type { StartPreview } from "../../lib/site-form/state";
import { STORY_LOGIN_SERVERS } from "../../testing/loginServerChoices";
import { AccountMenu } from "../organisms/AccountMenu";
import { SiteEditor } from "../organisms/SiteEditor";
import { WidgetAdminNav } from "../organisms/WidgetAdminNav";
import { WidgetAdminFrame } from "../templates/WidgetAdminFrame";

const PORTAL = "https://visit.example.com/portal/";

function NewSiteScreen({ preview }: { readonly preview: StartPreview }) {
  return (
    <WidgetAdminFrame
      nav={<WidgetAdminNav path="/new" portalLink={PORTAL} />}
      account={<AccountMenu name="ops-lead" adminLink="https://admin.example.com:8443/" />}
    >
      <SiteEditor
        registering
        preview={preview}
        loginServers={STORY_LOGIN_SERVERS}
        onRegister={() => Promise.resolve({ kind: "failed" })}
      />
    </WidgetAdminFrame>
  );
}

const meta = {
  title: "pages/NewSitePage",
  component: NewSiteScreen,
  parameters: { layout: "fullscreen" },
  args: { preview: {} },
} satisfies Meta<typeof NewSiteScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * 처음 연 모양. "기본" 탭에 고칠 수 있는 사이트 이름 칸과 에이전트 칸이 서고, 저장 띠가 처음부터 "새 사이트 / 취소 / 등록"으로 보인다.
 * 이름을 쓰는 칸이 비어 있어 위젯 머리에는 흐린 "위젯의 이름"이 보인다.
 */
export const FirstOpen: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { name: "사이트 등록" })).toBeVisible();
    await expect(canvas.getByRole("textbox", { name: /^사이트 이름/ })).toBeEnabled();
    const bar = canvas.getByRole("group", { name: "저장" });
    await expect(within(bar).getByText("새 사이트")).toBeVisible();
    await expect(within(bar).getByRole("link", { name: "취소" })).toHaveAttribute("href", "/sites");
    await expect(within(bar).getByRole("button", { name: "등록" })).toBeEnabled();
  },
};

/** "고지" 탭. 위젯 테스트 페이지에 담는 사이트라 고지 전문에 처음 문장이 들어 있다. */
export const NoticeTab: Story = {
  args: { preview: { tab: "notice" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("tab", { name: "고지" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(canvas.getByRole("textbox", { name: /^고지 전문/ })).not.toHaveValue("");
  },
};

/** 다크. 같은 화면을 다크 모드로 그린다. 저장 띠의 바탕은 쓰임새 토큰이 모드에 따라 바꾼다. */
export const FirstOpenDark: Story = {
  globals: { mode: "dark" },
  play: async ({ canvasElement }) => {
    const bar = within(canvasElement).getByRole("group", { name: "저장" });
    await expect(getComputedStyle(bar).backgroundColor).toBe(semanticColor(bar, "bg-raised"));
  },
};
