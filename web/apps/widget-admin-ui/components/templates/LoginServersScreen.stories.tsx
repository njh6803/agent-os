// 로그인 서버의 목록(LoginServerList)을 위젯 관리 화면의 틀(WidgetAdminFrame) 안에 그린다(portal-login-admin 티켓 06, 화면 디자인
// Main, mk-list-empty, mk-list-m). 조직체는 템플릿을 import 하지 못해 틀을 두른 이 화면의 스토리는 템플릿의 자리에 둔다. 스토리 테스트의
// 넓은 폭에서는 표가, 좁은 폭에서는 항목마다 카드가 선다. 줄의 시각은 브라우저의 시간대로 적히므로 글자는 단언하지 않고 짜임만 본다.
// 서버에 묻는 행동은 페이지 시험(pages/LoginServersPage.test)이 본다.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, within } from "storybook/test";
import { AccountMenu } from "../organisms/AccountMenu";
import { LoginServerList } from "../organisms/LoginServerList";
import { WidgetAdminNav } from "../organisms/WidgetAdminNav";
import { WidgetAdminFrame } from "./WidgetAdminFrame";

type LoginServerListProps = Parameters<typeof LoginServerList>[0];
type LoginServer = NonNullable<LoginServerListProps["data"]>[number];

/** 로그인 서버의 목록을 틀에 놓은 한 화면. */
function LoginServersScreen(props: LoginServerListProps) {
  return (
    <WidgetAdminFrame
      nav={<WidgetAdminNav path="/login-servers" portalLink="https://visit.example.com/portal/" />}
      account={<AccountMenu name="ops-lead" adminLink="https://admin.example.com:8443/" />}
    >
      <LoginServerList {...props} />
    </WidgetAdminFrame>
  );
}

function loginServer(name: string, issuer: string, rest: Partial<LoginServer>): LoginServer {
  return {
    name,
    method: "oidc",
    issuer,
    client_id: "agent-os",
    client_auth: "basic",
    subject_claim: "sub",
    scopes: ["openid", "profile"],
    session: "fixed",
    session_minutes: 480,
    logout: "local",
    secret_state: "set",
    sites: [],
    save_number: "1",
    last_changed_at: null,
    last_changed_by: null,
    ...rest,
  };
}

const LOGIN_SERVERS: readonly LoginServer[] = [
  loginServer("corp", "https://login.example.com", {
    sites: ["help-center", "intranet"],
    last_changed_at: "2026-12-22T14:10:00Z",
    last_changed_by: "ops-lead",
  }),
  loginServer("lab", "https://sso.lab.example/realms/staff", {
    last_changed_at: "2026-12-15T17:48:00Z",
    last_changed_by: "ops-lead",
  }),
  loginServer("partner", "https://id.partner.example", {
    secret_state: "must_reenter",
    sites: ["partner-trial"],
    last_changed_at: "2026-12-18T09:32:00Z",
    last_changed_by: "kim.dev",
  }),
];

const meta = {
  title: "templates/LoginServersScreen",
  component: LoginServersScreen,
  parameters: { layout: "fullscreen" },
  args: { data: LOGIN_SERVERS, error: undefined, isValidating: false, onRefresh: fn() },
} satisfies Meta<typeof LoginServersScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * 값이 있을 때(완성 화면 `Main.dc.html`, `mk-list-m.dc.html`). 머리에 제목과 수, 설명, "새로 고침"과 "로그인 서버 등록"이 서고
 * 다시 넣어야 하는 `partner` 를 알리는 경고 알림 하나가 표 위에 선다. 넓은 폭은 표(열 다섯), 좁은 폭은 항목마다 카드다.
 */
export const Filled: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { level: 1, name: "로그인 서버" })).toBeVisible();
    await expect(canvas.getByText("3")).toBeVisible();
    await expect(canvas.getByRole("link", { name: "로그인 서버 등록" })).toHaveAttribute(
      "href",
      "/new-login-server",
    );
    await expect(canvas.getByText("비밀 값을 다시 넣어야 하는 로그인 서버가 있다")).toBeVisible();
    const shown =
      canvas.queryByRole("table") ?? canvas.queryByRole("list", { name: "로그인 서버" });
    if (shown === null) {
      throw new Error("표도 카드도 서지 않았다");
    }
    await expect(within(shown).getByText("다시 넣어야 함")).toBeVisible();
    await expect(within(shown).getAllByText("설정됨")).toHaveLength(2);
    await expect(within(shown).getByRole("link", { name: "help-center" })).toHaveAttribute(
      "href",
      "/sites/help-center",
    );
  },
};

/** 다크. 같은 화면을 다크 모드로 그린다. 색은 모두 쓰임새 토큰이라 모드가 바꾼다. */
export const FilledDark: Story = {
  globals: { mode: "dark" },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("heading", { level: 1, name: "로그인 서버" }),
    ).toBeVisible();
  },
};

/**
 * 비밀 값을 다시 넣어야 하는 항목이 여럿일 때. 서명 키를 바꾼 직후에는 모든 항목이 이 상태다. 알림은 하나이고 이름을 이름의
 * 차례로 모두 이어 적는다. "확인하지 못함"인 항목은 알림에 들지 않는다.
 */
export const SeveralMustReenter: Story = {
  args: {
    data: [
      ...LOGIN_SERVERS.map((server) => ({ ...server, secret_state: "must_reenter" as const })),
      loginServer("unreachable", "https://login.unreachable.example", {
        secret_state: "unknown",
      }),
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const alert = canvas
      .getByText("비밀 값을 다시 넣어야 하는 로그인 서버가 있다")
      .closest("[role='status']");
    await expect(alert).toHaveTextContent("corp, lab, partner: 저장해 둔 비밀 값을 풀지 못한다.");
    await expect(alert).not.toHaveTextContent("unreachable");
  },
};

/** 처음 배포한 직후(완성 화면 `mk-list-empty.dc.html`). 언제 필요한지 말하고 "로그인 서버 등록"이 선다. */
export const Empty: Story = {
  args: { data: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { name: "등록된 로그인 서버가 없다" })).toBeVisible();
    await expect(canvas.queryByRole("table")).toBeNull();
    await expect(canvas.getAllByRole("link", { name: "로그인 서버 등록" })).toHaveLength(2);
  },
};
