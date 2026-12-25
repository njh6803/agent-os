// 사이트 하나를 고치는 화면(SiteEditor)을 틀(WidgetAdminFrame) 안에 그린다. 서버에 묻는 `SitePage` 대신 편집기를 바로 그리는 까닭은
// 사진 비교가 클릭하기 전의 그림이고 네트워크를 쓰지 않기 때문이다(portal-admin 티켓 07, 화면 디자인 mk-site, ch-form-4,
// mk-site-m, mk-site-dark). 스토리 테스트의 넓은 폭(widget-admin-storybook-wide)과 좁은 폭(widget-admin-storybook-narrow) 둘에서 돈다.
// 넓은 폭에서는 머리 오른쪽에 "위젯 테스트 페이지에서 열기"와 저장 띠의 흐린 문장이 서고, 좁은 폭에서는 그 링크가 더 보기 메뉴로 들어가고
// 흐린 문장이 빠진다. 탭마다 한 장씩, 바뀐 모양, 저장한 직후, 다크를 둔다. "위젯 테스트 페이지" 탭은 로그인 서버를 고른 모양과 등록된 로그인
// 서버가 없는 모양을 두고, 로그인만 받게 바꿀 때의 확인 창을 연 모양도 둔다(portal-login-admin 티켓 10, 화면 디자인 mk-site-tab,
// mk-dialogs). 고른 로그인 서버를 따라 주소를 채운 직후의 모양과, 적힌 주소가 고른 것과 맞지 않는 모양도 둔다(티켓 11). 고치고 저장하는 행동은 페이지 시험(pages/SitePage.test)이 본다.
import { semanticColor } from "@agent-os/ui/storybook/expect";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { STORY_LOGIN_SERVERS } from "../../testing/loginServerChoices";
import { siteFixture, type Site } from "../../testing/site";
import type { LoginServerChoices } from "../../lib/site-form/form";
import { rejectedOf, type StartPreview } from "../../lib/site-form/state";
import { AccountMenu } from "../organisms/AccountMenu";
import { DeleteDialog } from "../organisms/DeleteDialog";
import { LeaveDialog } from "../organisms/LeaveDialog";
import { LoginOnlyDialog } from "../organisms/LoginOnlyDialog";
import { SiteEditor } from "../organisms/SiteEditor";
import { WidgetAdminNav } from "../organisms/WidgetAdminNav";
import { WidgetAdminFrame } from "../templates/WidgetAdminFrame";

const PORTAL = "https://visit.example.com/portal/";

/** 문서 뿌리에 선언된 디자인 토큰의 값. */
function rootToken(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** 본문 칸의 폭이 컨테이너 기준 폭 `split` 이상인가. 머리의 링크와 저장 띠의 흐린 문장이 이것으로 갈린다. */
function isSplit(main: HTMLElement): boolean {
  return main.getBoundingClientRect().width >= Number.parseFloat(rootToken("--container-split"));
}

function SiteScreen({
  preview,
  site = siteFixture(),
  dialog,
  loginServers = STORY_LOGIN_SERVERS,
}: {
  readonly preview: StartPreview;
  /** 고치는 사이트. 정하지 않으면 완성 화면 `mk-site` 의 help-center 다. */
  readonly site?: Site;
  /**
   * 확인 창을 연 채로 그린다. `leave` 는 떠나기(링크를 눌러야 열린다), `delete` 는 지우기(더 보기 메뉴의 항목을 눌러야 열린다),
   * `login-only` 는 로그인만 받게 바꾸기(저장을 눌러야 열린다)다. 사진 비교는 이렇게 열어 찍는다.
   */
  readonly dialog?: "leave" | "delete" | "login-only";
  /** 로그인 서버 칸이 고를 수 있는 것. */
  readonly loginServers?: LoginServerChoices;
}) {
  return (
    <WidgetAdminFrame
      nav={<WidgetAdminNav path="/sites/help-center" portalLink={PORTAL} />}
      account={<AccountMenu name="ops-lead" adminLink="https://admin.example.com:8443/" />}
    >
      <SiteEditor
        site={site}
        portalLink={PORTAL}
        preview={preview}
        loginServers={loginServers}
        onSave={() => Promise.resolve({ kind: "failed" })}
        onReload={() => Promise.resolve()}
        onDelete={() => Promise.resolve({ kind: "failed" })}
      />
      {dialog === "leave" ? (
        <LeaveDialog changedCount={3} onStay={() => undefined} onLeave={() => undefined} />
      ) : null}
      {dialog === "login-only" ? (
        <LoginOnlyDialog onCancel={() => undefined} onSave={() => undefined} />
      ) : null}
      {dialog === "delete" ? (
        <DeleteDialog
          name={siteFixture().name}
          onDelete={() => Promise.resolve({ kind: "failed" })}
          onCancel={() => undefined}
        />
      ) : null}
    </WidgetAdminFrame>
  );
}

const meta = {
  title: "pages/SitePage",
  component: SiteScreen,
  parameters: { layout: "fullscreen" },
  args: { preview: {} },
} satisfies Meta<typeof SiteScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * 처음 연 모양. "기본" 탭이 골라져 있고 그 탭의 칸(사이트 이름은 쓸 수 없는 칸, 에이전트)만 보인다. 저장 띠도 바뀜 표시도 없다. 머리에 사이트
 * 이름과 위젯 이름과 마지막으로 바꾼 때와 계정이 서고, 위젯 테스트 페이지에서 열기는 넓은 폭에서만 머리에 서고 좁은 폭에서는 더 보기 메뉴 안에 든다.
 * 더 보기 메뉴에는 "사이트 지우기"가 늘 든다.
 */
export const FirstOpen: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const tabs = canvas.getAllByRole("tab");
    await expect(tabs.map((tab) => tab.textContent.trim())).toEqual([
      "기본",
      "글",
      "모양",
      "로그인과 로그아웃",
      "고지",
      "창으로 열 때",
      "위젯 테스트 페이지",
    ]);
    await expect(canvas.getByRole("tab", { name: "기본" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(canvas.getByRole("textbox", { name: /^에이전트/ })).toHaveValue("support-bot");
    await expect(canvas.getByRole("textbox", { name: "사이트 이름" })).toBeDisabled();
    await expect(canvas.queryByRole("group", { name: "저장" })).toBeNull();
    await expect(canvas.getByText("2026-11-16 10:42")).toBeVisible();
    // 화면에 보이지 않는 요소는 역할 조회에서도 빠진다. 열기 링크는 보이는 쪽만 잡힌다. 더 보기 단추는 "사이트 지우기"가 들어 있어 어느 폭에서나 선다.
    const link = canvas.queryByRole("link", { name: /위젯 테스트 페이지에서 열기/ });
    await expect(canvas.getByRole("button", { name: "더 보기" })).toBeVisible();
    if (isSplit(canvas.getByRole("main"))) {
      await expect(link).toHaveAttribute("href", `${PORTAL}?site=help-center`);
      await expect(link).toBeVisible();
    } else {
      await expect(link).toBeNull();
    }
  },
};

/** "글" 탭. 예시 질문은 줄마다 입력과 지우기 단추, 아래에 더하기 단추가 서고 예시 질문의 모양은 작은 그림 고르기다. */
export const TextTab: Story = {
  args: { preview: { tab: "text" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("tab", { name: "글" })).toHaveAttribute("aria-selected", "true");
    await expect(canvas.getAllByRole("textbox", { name: /^예시 질문 \d$/ })).toHaveLength(2);
    await expect(canvas.getByRole("button", { name: "예시 질문 더하기" })).toBeEnabled();
    const group = canvas.getByRole("group", { name: /^예시 질문의 모양/ });
    // 고른 카드는 테두리를 강조색으로 두 줄 두께로 칠하고 체크 아이콘을 함께 둔다. 고르지 않은 카드는 쉬는 테두리다.
    const chosen = within(group).getByRole("radio", { name: /세로 목록/ });
    const chosenCard = chosen.nextElementSibling;
    const otherCard = within(group).getByRole("radio", { name: /감기는 알약/ }).nextElementSibling;
    await expect(chosen).toBeChecked();
    if (chosenCard === null || otherCard === null) {
      throw new Error("고르기 카드가 라디오 뒤에 서지 않는다");
    }
    await expect(getComputedStyle(chosenCard).borderTopColor).toBe(
      semanticColor(chosenCard, "accent"),
    );
    await expect(getComputedStyle(chosenCard).borderTopWidth).toBe("2px");
    await expect(getComputedStyle(otherCard).borderTopColor).toBe(
      semanticColor(otherCard, "border"),
    );
    await expect(chosenCard.closest("label")?.querySelector("svg.size-icon-s")).not.toBeNull();
  },
};

/** "모양" 탭. 색 테마의 라디오마다 그 테마의 주 버튼 색으로 칠한 작은 점이 서고, 처음 밝기는 기기 설정을 따른다가 골라져 있다. */
export const LookTab: Story = {
  args: { preview: { tab: "look" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("radio", { name: "녹청 (기본)" })).toBeChecked();
    await expect(canvas.getByRole("radio", { name: "기기 설정을 따른다" })).toBeChecked();
    await expect(
      canvas.getByRole("checkbox", { name: "위젯에서 밝기 스위치를 숨긴다" }),
    ).not.toBeChecked();
  },
};

/** "로그인과 로그아웃" 탭. 주소 칸에는 칸의 도움말 뒤에 주소의 도움말이 서고, 작은 그림 고르기가 둘이다. */
export const LoginTab: Story = {
  args: { preview: { tab: "login" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("textbox", { name: /^로그인 주소/ })).toHaveValue(
      "https://help.example.com/widget-login",
    );
    await expect(canvas.getByRole("radio", { name: /창 없이 부르기/ })).toBeChecked();
    await expect(canvas.getByRole("group", { name: /^로그인 전 모양/ })).toBeVisible();
    await expect(
      canvas.getByRole("group", { name: /^로그인 시간이 끝났을 때 알림의 모양/ }),
    ).toBeVisible();
  },
};

/** "고지" 탭. 고지 전문은 여러 줄 칸이다. */
export const NoticeTab: Story = {
  args: { preview: { tab: "notice" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const full = canvas.getByRole("textbox", { name: /^고지 전문$/ });
    await expect(full.tagName).toBe("TEXTAREA");
    await expect(canvas.getByRole("radio", { name: /고지 줄 안에서 펼침/ })).toBeChecked();
  },
};

/** "창으로 열 때" 탭. */
export const WindowTab: Story = {
  args: { preview: { tab: "window" } },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("textbox", { name: /^탭 제목/ })).toHaveValue(
      "고객센터 도우미 | Help Center",
    );
  },
};

/** "위젯 테스트 페이지" 탭. 담는 사이트라 발급자와 신원 확인 방식과 로그인 서버와 보고서 링크가 보인다. 로그인 서버 하나를 골라 두었다. */
export const PortalTab: Story = {
  args: {
    preview: { tab: "portal" },
    site: siteFixture({
      login_server: "corp",
      login_url: "https://visit.example.com/portal/login/corp",
      logout_url: "https://visit.example.com/portal/logout/corp",
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole("checkbox", { name: /^위젯 테스트 페이지에 담는다/ }),
    ).toBeChecked();
    await expect(canvas.getByRole("textbox", { name: /^발급자/ })).toHaveValue(
      "https://help.example.com",
    );
    await expect(canvas.getByRole("radio", { name: /둘 다/ })).toBeChecked();
    const select = canvas.getByRole("combobox", { name: "로그인 서버" });
    await expect(select).toHaveValue("corp");
    await expect(select).toHaveAccessibleDescription(
      '이 사이트의 로그인을 맡길 로그인 서버를 고른다. 로그인 서버 화면에 등록한 것이 나온다. 고르면 "로그인과 로그아웃" 탭의 로그인 주소와 로그아웃 주소가 비어 있을 때 채워진다.',
    );
  },
};

/**
 * 주소가 빈 사이트에서 "둘 다"와 로그인 서버를 고른 직후(완성 화면 `mk-site-tab.dc.html`). 화면이 두 주소를 채우고 칸 아래에 한 일을
 * 알리며, 저장 띠의 바뀐 칸에 두 주소가 든다.
 */
export const PortalTabFilledAddresses: Story = {
  args: {
    preview: {
      tab: "portal",
      actions: [
        { type: "edit", patch: { assurance: "both" }, loginServers: STORY_LOGIN_SERVERS },
        { type: "edit", patch: { login_server: "corp" }, loginServers: STORY_LOGIN_SERVERS },
      ],
    },
    site: siteFixture({ assurance: "login", login_url: "", logout_url: "" }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const note = canvas.getByText('"로그인과 로그아웃" 탭의 로그인 주소와 로그아웃 주소를 채웠다.');
    await expect(note).toHaveAttribute("role", "status");
    await expect(canvas.getByRole("combobox", { name: /^로그인 서버/ })).toHaveValue("corp");
    await expect(
      within(canvas.getByRole("group", { name: "저장" })).getByText("바뀐 칸 4개"),
    ).toBeVisible();
    await expect(canvas.queryByText(/위젯의 로그인 단추가 다른 곳을 연다/)).toBeNull();
  },
};

/**
 * 적어 둔 로그인 주소가 고른 로그인 서버의 것과 다르고, 함께 로그아웃하는 서버인데 "창 없이 부르기"인 사이트. 두 글이 로그인 서버 칸 아래에
 * 선다. 화면은 아무것도 고치지 않는다.
 */
export const PortalTabAddressMismatch: Story = {
  args: {
    preview: { tab: "portal" },
    site: siteFixture({
      login_server: "lab",
      logout_url: "https://visit.example.com/portal/logout/lab",
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const wrongLogin = canvas.getByText(
      "로그인 주소가 이 로그인 서버의 주소와 다르다. 위젯의 로그인 단추가 다른 곳을 연다.",
    );
    await expect(wrongLogin).toBeVisible();
    await expect(getComputedStyle(wrongLogin).color).toBe(semanticColor(wrongLogin, "text-muted"));
    await expect(
      canvas.getByText(/"로그아웃을 부르는 방법"을 "새 창으로 열기"로 골라야 그렇게 된다/),
    ).toBeVisible();
    await expect(canvas.queryByRole("group", { name: "저장" })).toBeNull();
  },
};

/** 등록된 로그인 서버가 없는 때. 고를 것은 "고르지 않음"뿐이고 칸 아래에 등록 화면으로 가는 링크가 선다. */
export const PortalTabNoLoginServers: Story = {
  args: { preview: { tab: "portal" }, loginServers: { ...STORY_LOGIN_SERVERS, servers: [] } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("combobox", { name: "로그인 서버" })).toHaveValue("");
    await expect(canvas.getByRole("link", { name: "로그인 서버를 먼저 등록한다" })).toHaveAttribute(
      "href",
      "/new-login-server",
    );
  },
};

/** 목록을 받아 오지 못한 때. 저장해 둔 것만 보이고 바꿀 수 없으며 칸 아래에 까닭이 선다. 받는 중도 칸의 모양은 같고 글이 없다. */
export const PortalTabLoginServersFailed: Story = {
  args: {
    preview: { tab: "portal" },
    site: siteFixture({ login_server: "corp" }),
    loginServers: { kind: "failed" },
  },
  play: async ({ canvasElement }) => {
    const select = within(canvasElement).getByRole("combobox", { name: "로그인 서버" });
    await expect(select).toBeDisabled();
    await expect(select).toHaveValue("corp");
    await expect(select).toHaveAccessibleDescription(
      "로그인 서버의 목록을 받아 오지 못했다. 다른 칸은 고치고 저장할 수 있다.",
    );
  },
};

/** 고른 로그인 서버가 그사이 없어져 저장이 거절됐다. 칸이 오류 모양이 되고 도움말의 자리에 까닭이 선다. */
export const PortalTabUnknownLoginServer: Story = {
  args: {
    preview: {
      tab: "portal",
      edit: { login_server: "partner" },
      notSaved: rejectedOf([
        {
          field: "body.login_server",
          reason: "unknown_login_server",
          site: null,
          message: "invalid",
        },
      ]),
    },
    site: siteFixture({ login_server: "corp" }),
  },
  play: async ({ canvasElement }) => {
    const select = within(canvasElement).getByRole("combobox", { name: /^로그인 서버/ });
    await expect(select).toHaveAttribute("aria-invalid", "true");
    await expect(select).toHaveAccessibleDescription(
      "고른 로그인 서버가 없다. 이름이 바뀌었거나 지워졌다. 화면을 새로 열어 다시 고른다.",
    );
  },
};

/** 익명으로도 받던 사이트를 "로그인"만 받게 바꾸고 저장을 눌렀다(완성 화면 `mk-dialogs.dc.html`). 포커스는 "취소"에 있다. */
export const AskingLoginOnly: Story = {
  args: {
    preview: { tab: "portal", edit: { assurance: "login" } },
    dialog: "login-only",
  },
  play: async ({ canvasElement }) => {
    const dialog = within(canvasElement.ownerDocument.body).getByRole("dialog", {
      name: "로그인한 사람만 질문하게 바꿀까",
    });
    await expect(dialog).toHaveTextContent(
      "익명으로 질문하던 사람은 저장한 뒤에도 최대 약 2분 30초 동안 더 질문할 수 있다. 그 뒤에는 로그인해야 질문할 수 있다.",
    );
    await expect(within(dialog).getByRole("button", { name: "취소" })).toHaveFocus();
    await expect(within(dialog).getByRole("button", { name: "저장" })).toBeEnabled();
  },
};

/**
 * 위젯 테스트 페이지가 열지 않는 사이트(완성 화면 `mk-site-broken.dc.html`). 발급자가 사이트 파일에 없다. 머리 아래에 경고 알림이 서서
 * 까닭과 고치는 법을 적고 끝에 위젯 설정은 그대로 쓰인다고 말한다. 머리에는 위젯 테스트 페이지에서 열기가 없고 더 보기 단추만 있다. 알림은
 * 탭 줄 위에 서므로 어느 탭에서나 보이고, 이 그림은 고칠 칸이 있는 "위젯 테스트 페이지" 탭을 골랐다.
 */
export const Broken: Story = {
  args: {
    preview: { tab: "portal" },
    site: siteFixture({
      name: "partner-trial",
      agent: "calc",
      heading: "파트너 체험",
      issuer: "https://partner.example",
      assurance: "anonymous",
      report_url: "https://agent.example.com/reports/partner-trial.html",
      last_changed_at: "2026-11-16T09:15:00",
      last_changed_by: "kim.dev",
      portal_openness: { state: "closed", reasons: ["issuer_not_in_site_file"] },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const alert = canvas.getByText("위젯 테스트 페이지가 이 사이트를 열지 않는다").closest("div");
    await expect(alert?.parentElement).toHaveTextContent(
      "발급자 https://partner.example이 사이트 파일에 없다. 사이트 파일에 그 발급자를 더하고 위젯 테스트 페이지를 다시 띄우거나, 아래 발급자를 고친다. 위젯 설정은 그대로 쓰인다.",
    );
    await expect(canvas.queryByRole("link", { name: /위젯 테스트 페이지에서 열기/ })).toBeNull();
    await expect(canvas.getByRole("button", { name: "더 보기" })).toBeVisible();
    await expect(canvas.getByRole("textbox", { name: /^발급자/ })).toHaveValue(
      "https://partner.example",
    );
  },
};

/** 로그인을 받는데 로그인 서버를 고르지 않아 닫힌 사이트. 머리 아래의 알림이 고칠 칸을 말하고 그 칸은 "위젯 테스트 페이지" 탭에 있다. */
export const LoginServerMissing: Story = {
  args: {
    preview: { tab: "portal" },
    site: siteFixture({
      assurance: "login",
      login_server: null,
      portal_openness: { state: "closed", reasons: ["login_server_missing"] },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const alert = canvas.getByText("위젯 테스트 페이지가 이 사이트를 열지 않는다").closest("div");
    await expect(alert?.parentElement).toHaveTextContent(
      '이 사이트는 로그인을 받는데 로그인 서버를 고르지 않았다. "위젯 테스트 페이지" 탭의 "로그인 서버"에서 하나를 고른다. 위젯 설정은 그대로 쓰인다.',
    );
    await expect(canvas.getByRole("combobox", { name: /^로그인 서버/ })).toHaveValue("");
  },
};

/** 담지 않는 사이트. 세 칸이 사라지고 머리에는 위젯 테스트 페이지에서 열기가 없다. */
export const PortalOff: Story = {
  args: { preview: { tab: "portal", edit: { portal_enabled: false } } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("textbox", { name: /^발급자/ })).toBeNull();
    await expect(canvas.queryByRole("group", { name: /^신원 확인 방식/ })).toBeNull();
    // 이 꺼짐 하나만 바뀐 칸이다.
    await expect(
      within(canvas.getByRole("group", { name: "저장" })).getByText("바뀐 칸 1개"),
    ).toBeVisible();
  },
};

/**
 * 칸 셋을 고치고 아직 저장하지 않았다. 고친 칸의 라벨 뒤에 흐린 "바뀜"이, 그 칸이 든 탭 이름 뒤에 바뀐 칸 수가 서고, 화면 아래에 저장 띠가
 * 붙는다. 흐린 문장은 넓은 폭에서만 선다.
 */
export const Changed: Story = {
  args: {
    preview: {
      tab: "login",
      edit: {
        intro: "주문, 배송, 환불을 물어보세요. 밤에도 답합니다.",
        theme: "guncheong",
        login_prompt_style: "input_button",
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const bar = canvas.getByRole("group", { name: "저장" });
    await expect(within(bar).getByText("바뀐 칸 3개")).toBeVisible();
    await expect(canvas.getByRole("tab", { name: "글 바뀐 칸 1개" })).toBeVisible();
    await expect(canvas.getByRole("tab", { name: "모양 바뀐 칸 1개" })).toBeVisible();
    await expect(canvas.getByRole("tab", { name: "로그인과 로그아웃 바뀐 칸 1개" })).toBeVisible();
    await expect(canvas.getByRole("group", { name: "로그인 전 모양 바뀜" })).toBeVisible();
    const note = within(bar).getByText(/저장하면 다음에 위젯을 여는 사람부터 바뀐다/);
    if (isSplit(canvas.getByRole("main"))) {
      await expect(note).toBeVisible();
    } else {
      await expect(note).not.toBeVisible();
    }
    await expect(within(bar).getByRole("button", { name: "되돌리기" })).toBeEnabled();
    await expect(within(bar).getByRole("button", { name: "저장" })).toBeEnabled();
  },
};

/** 저장한 직후. 저장 띠가 없고 머리 아래에 흐린 한 줄이 다음 바뀜까지 남는다. 고른 탭은 저장할 때의 탭 그대로다. */
export const JustSaved: Story = {
  args: { preview: { tab: "login", justSaved: true } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("저장했다. 다음에 위젯을 여는 사람부터 바뀐다.")).toBeVisible();
    await expect(canvas.queryByRole("group", { name: "저장" })).toBeNull();
    await expect(canvas.getByRole("tab", { name: "로그인과 로그아웃" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  },
};

/**
 * 저장하지 못했다(완성 화면 `mk-site-error.dc.html`). 서버가 두 칸을 거절했다. 첫 오류가 든 탭("로그인과 로그아웃")이 골라져 있고 그
 * 칸 아래에 까닭이 서며, 탭 이름 뒤에는 바뀐 칸 수 대신 위험 아이콘과 오류 칸 수가 선다. 저장 띠는 위험 아이콘과 거절 글로 바뀐다. 고친
 * 값은 그대로다.
 */
export const SaveFailed: Story = {
  args: {
    preview: {
      edit: { login_url: "help.example.com/widget-login", tab_title: "가".repeat(101) },
      notSaved: rejectedOf([
        { field: "body.login_url", reason: "not_url", site: null, message: "invalid" },
        { field: "body.tab_title", reason: "too_long", site: null, message: "invalid" },
      ]),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole("tab", { name: /^로그인과 로그아웃 오류 칸 1개$/ }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(canvas.getByRole("tab", { name: /^창으로 열 때 오류 칸 1개$/ })).toBeVisible();
    const field = canvas.getByRole("textbox", { name: /^로그인 주소/ });
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(field).toHaveAccessibleDescription(
      /^https:\/\/로 시작하는 완전한 주소를 넣는다\.$/,
    );
    await expect(canvas.getByRole("alert")).toHaveTextContent("저장하지 못했다. 칸 2개를 고친다.");
    const bar = canvas.getByRole("group", { name: "저장" });
    await expect(within(bar).getByRole("button", { name: "저장" })).toBeEnabled();
  },
};

/** 다른 계정이 먼저 고쳤다. 저장 띠가 그 까닭을 말하고 보조 단추 "새로 불러오기"가 서며, 고친 칸은 그대로다. */
export const Conflict: Story = {
  args: {
    preview: { tab: "text", edit: { intro: "밤에도 답합니다." }, notSaved: { kind: "conflict" } },
  },
  play: async ({ canvasElement }) => {
    const bar = within(canvasElement).getByRole("group", { name: "저장" });
    await expect(within(bar).getByRole("alert")).toHaveTextContent(
      "다른 계정이 이 사이트를 먼저 고쳤다. 새로 불러온 뒤 다시 고친다.",
    );
    await expect(within(bar).getByRole("button", { name: "새로 불러오기" })).toBeEnabled();
  },
};

/** 저장하지 않은 채 다른 곳으로 가려 한다(완성 화면 `mk-leave.dc.html`). 확인 창이 묻고 포커스는 "머무르기"에 있다. */
export const Leaving: Story = {
  args: {
    preview: {
      tab: "login",
      edit: {
        intro: "주문, 배송, 환불을 물어보세요. 밤에도 답합니다.",
        theme: "guncheong",
        login_prompt_style: "input_button",
      },
    },
    dialog: "leave",
  },
  play: async ({ canvasElement }) => {
    const dialog = within(canvasElement.ownerDocument.body).getByRole("dialog", {
      name: "저장하지 않은 바뀜이 있다",
    });
    await expect(dialog).toHaveTextContent(
      "바뀐 칸 3개를 저장하지 않았다. 떠나면 바뀜이 사라진다.",
    );
    await expect(within(dialog).getByRole("button", { name: "머무르기" })).toHaveFocus();
    await expect(within(dialog).getByRole("button", { name: "버리고 떠나기" })).toBeEnabled();
  },
};

/** 사이트 지우기를 눌렀다(완성 화면 `mk-delete.dc.html`). 확인 창이 사이트 이름과 되돌릴 수 없다는 것을 묻고 포커스는 "취소"에 있다. */
export const Deleting: Story = {
  args: { dialog: "delete" },
  play: async ({ canvasElement }) => {
    const dialog = within(canvasElement.ownerDocument.body).getByRole("dialog", {
      name: `사이트 ${siteFixture().name}를 지울까`,
    });
    await expect(dialog).toHaveTextContent("되돌릴 수 없다.");
    await expect(within(dialog).getByRole("button", { name: "취소" })).toHaveFocus();
    await expect(within(dialog).getByRole("button", { name: "지우기" })).toBeEnabled();
  },
};

/** 다크. 같은 화면을 다크 모드로 그린다. 색은 모두 쓰임새 토큰이라 모드가 바꾼다. 바뀐 모양으로 그려 저장 띠까지 본다. */
export const ChangedDark: Story = {
  globals: { mode: "dark" },
  args: { preview: { tab: "text", edit: { intro: "밤에도 답합니다." } } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const bar = canvas.getByRole("group", { name: "저장" });
    await expect(getComputedStyle(bar).backgroundColor).toBe(semanticColor(bar, "bg-raised"));
    await expect(within(bar).getByText("바뀐 칸 1개")).toBeVisible();
  },
};
