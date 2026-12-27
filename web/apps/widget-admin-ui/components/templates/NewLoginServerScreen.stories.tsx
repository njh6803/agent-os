// 로그인 서버를 등록하는 화면(LoginServerEditor)을 위젯 관리 화면의 틀(WidgetAdminFrame) 안에 그린다(portal-login-admin 티켓 07, 완성 화면
// `mk-new.dc.html`, `mk-item-more.dc.html`, `mk-save-failed.dc.html`). 조직체는 템플릿을 import 하지 못해 틀을 두른 이 화면의 스토리는
// 템플릿의 자리에 둔다. 서버에 묻는 `NewLoginServerPage` 대신 편집기를 바로 그리는 까닭은 사진 비교가 클릭하기 전의 그림이고 네트워크를
// 쓰지 않기 때문이다. 적거나 누르는 행동은 페이지 시험(pages/NewLoginServerPage.test)이 본다.
import { semanticColor } from "@agent-os/ui/storybook/expect";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { rejectedOf, type LoginServerPreview } from "../../lib/login-server-form/state";
import { AccountMenu } from "../organisms/AccountMenu";
import { LoginServerEditor } from "../organisms/LoginServerEditor";
import type { AddressesRead } from "../organisms/RegistrationAddresses";
import { WidgetAdminNav } from "../organisms/WidgetAdminNav";
import { WidgetAdminFrame } from "./WidgetAdminFrame";

const ADDRESSES: AddressesRead = {
  kind: "ready",
  addresses: {
    login: "https://visit.example.com/portal/login/{name}",
    login_callback: "https://visit.example.com/portal/login/{name}/callback",
    logout: "https://visit.example.com/portal/logout/{name}",
    logout_done: "https://visit.example.com/portal/logout/{name}/done",
    accepted_by_sites: true,
  },
};

interface NewLoginServerScreenProps {
  readonly preview: LoginServerPreview;
  readonly addresses: AddressesRead;
}

function NewLoginServerScreen({ preview, addresses }: NewLoginServerScreenProps) {
  return (
    <WidgetAdminFrame
      nav={
        <WidgetAdminNav path="/new-login-server" portalLink="https://visit.example.com/portal/" />
      }
      account={<AccountMenu name="ops-lead" adminLink="https://admin.example.com:8443/" />}
    >
      <LoginServerEditor
        addresses={addresses}
        preview={preview}
        onRegister={() => Promise.resolve({ kind: "failed" })}
      />
    </WidgetAdminFrame>
  );
}

const meta = {
  title: "templates/NewLoginServerScreen",
  component: NewLoginServerScreen,
  parameters: { layout: "fullscreen" },
  args: { preview: {}, addresses: ADDRESSES },
} satisfies Meta<typeof NewLoginServerScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * 처음 연 모양(완성 화면 `mk-new.dc.html`). 이름이 비어 있어 주소 상자는 이름을 적으라고 말하고, "나머지 설정"은 접혀 기본값을 한 문장으로
 * 말한다. 저장 띠가 처음부터 "새 로그인 서버 / 취소 / 등록"으로 보인다.
 */
export const FirstOpen: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { level: 1, name: "로그인 서버 등록" })).toBeVisible();
    await expect(
      canvas.getByText("아래에 이름을 적으면 등록할 주소가 여기에 나온다."),
    ).toBeVisible();
    await expect(canvas.getByRole("button", { name: "나머지 설정" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    const bar = canvas.getByRole("group", { name: "저장" });
    await expect(within(bar).getByRole("button", { name: "등록" })).toBeEnabled();
  },
};

/** 값을 적고 "나머지 설정"을 펼친 모양(완성 화면 `mk-item-more.dc.html`). 로그아웃을 함께 하면 등록할 주소가 둘이다. */
export const Filled: Story = {
  args: {
    preview: {
      moreOpen: true,
      edit: {
        name: "corp",
        issuer: "https://login.example.com",
        client_id: "agent-os-portal",
        client_secret: "s3cret-value",
        logout: "login_server",
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole("group", { name: "로그인을 마치고 돌아오는 주소 (Redirect URI)" }),
    ).toBeVisible();
    await expect(canvas.getByRole("textbox", { name: "유지하는 시간(분)" })).toHaveValue("480");
    await expect(canvas.getByRole("radio", { name: /^로그인 서버에서도 함께/ })).toBeChecked();
  },
};

/** 칸이 거절된 모양. 거절된 칸이 접힌 영역에 있으면 펼쳐 보인다. */
export const Rejected: Story = {
  args: {
    preview: {
      edit: { name: "corp", issuer: "login.example.com", scopes: "profile" },
      notSaved: rejectedOf([
        { field: "body.issuer", message: "rejected", reason: "not_url", site: null },
        { field: "body.scopes", message: "rejected", reason: "required", site: null },
      ]),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent("저장하지 못했다. 칸 2개를 고친다.");
    await expect(canvas.getByRole("button", { name: "나머지 설정" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  },
};

/** 비밀 값을 암호화할 위젯 테스트 페이지의 서버가 답하지 않은 모양(완성 화면 `mk-save-failed.dc.html`의 저장 띠). 넣은 값은 화면에 남는다. */
export const PortalUnavailable: Story = {
  args: {
    preview: {
      edit: {
        name: "corp",
        issuer: "https://login.example.com",
        client_id: "agent-os-portal",
        client_secret: "s3cret-value",
      },
      notSaved: { kind: "portal-unavailable" },
    },
    addresses: { kind: "ready", addresses: null },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      "위젯 테스트 페이지의 서버가 답하지 않는다.",
    );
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
