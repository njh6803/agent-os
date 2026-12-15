// 로그인하기 전의 틀(EntryFrame) 안에 "로그인이 필요하다" 화면(LoginRequired)을 그린다(portal-admin 티켓 04, 화면 디자인 mk-login,
// mk-login-states). 조직체는 템플릿을 import 하지 못해 틀을 두른 이 화면의 스토리는 템플릿의 자리에 둔다. 상태 넷(처음, 로그인이
// 끝남, 확인하지 못함, https 가 아님)과 다시 확인하는 중, 다크를 둔다. 서버에 묻고 상태를 고르는 행동은 페이지 시험
// (pages/OperatorScreen.test)이 본다. 여기서는 상태마다 서는 알림과 단추와 링크를 본다.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, within } from "storybook/test";
import { LoginRequired } from "../organisms/LoginRequired";
import { EntryFrame } from "./EntryFrame";

const ADMIN = "https://admin.example.com:8443/";

type LoginScreenProps = Parameters<typeof LoginRequired>[0];

/** 로그인하기 전의 틀에 "로그인이 필요하다" 화면을 놓은 한 화면. */
function LoginScreen(props: LoginScreenProps) {
  return (
    <EntryFrame>
      <LoginRequired {...props} />
    </EntryFrame>
  );
}

const meta = {
  title: "templates/EntryFrame",
  component: LoginScreen,
  parameters: { layout: "fullscreen" },
  args: { state: "signed-out", adminLink: ADMIN, rechecking: false, onRecheck: fn() },
} satisfies Meta<typeof LoginScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * 처음 연 화면. 알림 없이 안내와 "관리 화면에서 로그인"(관리 화면의 주소를 새 탭으로 연다)과 "다시 확인"이 서고, 이 탭으로
 * 돌아오면 다시 확인한다는 안내가 있다. 옆 탐색도 위 막대도 없다.
 */
export const SignedOut: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole("heading", { level: 1, name: "로그인이 필요하다" }),
    ).toBeVisible();
    const login = canvas.getByRole("link", { name: "관리 화면에서 로그인 (새 탭에서 열림)" });
    await expect(login).toHaveAttribute("href", ADMIN);
    await expect(login).toHaveAttribute("target", "_blank");
    await expect(canvas.getByRole("button", { name: "다시 확인" })).toBeVisible();
    await expect(canvas.getByText("이 탭으로 돌아오면 로그인을 다시 확인한다.")).toBeVisible();
    await expect(canvas.queryByRole("status")).toBeNull();
    await expect(canvas.queryByRole("navigation")).toBeNull();
  },
};

/** 이 탭에서 로그인이 한 번 확인된 뒤 끊겼다. "로그인이 끝났다" 알림이 함께 선다. */
export const Expired: Story = {
  args: { state: "expired" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(within(canvas.getByRole("status")).getByText("로그인이 끝났다")).toBeVisible();
    await expect(canvas.getByRole("link", { name: /관리 화면에서 로그인/ })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "다시 확인" })).toBeVisible();
  },
};

/**
 * 위젯 관리 서버가 로그인을 확인하지 못했다. 로그인하지 않은 것과 다르다. 알림과 "다시 확인"만 서고 로그인 링크는 없다(로그인한
 * 사람에게 로그인하라고 하지 않으려는 것이다).
 */
export const Unverified: Story = {
  args: { state: "unverified" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      within(canvas.getByRole("status")).getByText("로그인을 확인하지 못했다"),
    ).toBeVisible();
    await expect(canvas.queryByRole("link", { name: /관리 화면에서 로그인/ })).toBeNull();
    await expect(canvas.getByRole("button", { name: "다시 확인" })).toBeVisible();
    await expect(canvas.queryByText("로그인이 끝났다")).toBeNull();
  },
};

/** 브라우저가 이 페이지를 보안 맥락으로 보지 않는다. 요청을 보내지 않으므로 단추도 링크도 없다. */
export const Insecure: Story = {
  args: { state: "insecure" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      within(canvas.getByRole("status")).getByText("이 주소에서는 로그인할 수 없다"),
    ).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
    await expect(canvas.queryByRole("link")).toBeNull();
  },
};

/** 다시 확인하는 중. 보인 화면은 그대로 두고 단추만 불러오는 중(`aria-busy`)이 된다. */
export const Rechecking: Story = {
  args: { state: "expired", rechecking: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "다시 확인" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
    await expect(canvas.getByRole("heading", { name: "로그인이 필요하다" })).toBeVisible();
  },
};

/** 다크. 같은 화면을 다크 모드로 그린다. */
export const ExpiredDark: Story = {
  args: { state: "expired" },
  globals: { mode: "dark" },
};
