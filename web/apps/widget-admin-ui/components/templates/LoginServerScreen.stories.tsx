// 로그인 서버 하나를 고치는 화면(LoginServerEditor)을 위젯 관리 화면의 틀(WidgetAdminFrame) 안에 그린다(portal-login-admin 티켓 08·09,
// 완성 화면 `mk-item.dc.html`, `mk-item-m.dc.html`(좁은 폭 사진), `mk-item-more.dc.html`, `mk-item-dark.dc.html`, `mk-save-failed.dc.html`,
// `mk-rename.dc.html`, `mk-dialogs.dc.html`). 확인 창은 눌러야 열려, 사진에 남게 창을 연 채로 그린다(`dialog`). 비밀
// 값 칸의 다섯 상태(`mk-secret-states.dc.html`)는 `molecules/SecretField` 의 스토리다. 서버에 묻는 `LoginServerPage` 대신 편집기를 바로
// 그리는 까닭은 사진 비교가 클릭하기 전의 그림이고 네트워크를 쓰지 않기 때문이다. 적거나 누르는 행동은 페이지 시험
// (pages/LoginServerPage.test, .save.test, .confirm.test, .delete.test)이 본다.
import { semanticColor } from "@agent-os/ui/storybook/expect";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { saveConfirmationOf } from "../../lib/login-server-form/confirmation";
import { formOf, type LoginServer, type LoginServerForm } from "../../lib/login-server-form/form";
import type { LoginServerPreview } from "../../lib/login-server-form/state";
import { AccountMenu } from "../organisms/AccountMenu";
import { LoginServerDeleteDialog } from "../organisms/LoginServerDeleteDialog";
import { LoginServerEditor } from "../organisms/LoginServerEditor";
import type { AddressesRead } from "../organisms/RegistrationAddresses";
import { SaveConfirmDialog } from "../organisms/SaveConfirmDialog";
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

const CORP: LoginServer = {
  name: "corp",
  method: "oidc",
  issuer: "https://login.example.com",
  client_id: "agent-os-portal",
  client_auth: "basic",
  subject_claim: "sub",
  scopes: ["openid", "profile"],
  session: "fixed",
  session_minutes: 480,
  logout: "local",
  secret_state: "set",
  sites: ["help-center", "intranet"],
  save_number: "7",
  last_changed_at: "2026-12-22T05:10:00Z",
  last_changed_by: "ops-lead",
};

interface LoginServerScreenProps {
  readonly preview: LoginServerPreview;
  readonly server?: LoginServer;
  /** 확인 창을 연 채로 그린다. `save` 는 저장을, `delete` 는 더 보기의 지우기를 눌러야 열린다. */
  readonly dialog?: "save" | "delete";
}

/** 고친 칸(`edit`)으로 저장을 눌렀을 때 뜨는 창. */
function SaveDialog({
  server,
  edit,
}: {
  readonly server: LoginServer;
  readonly edit: Partial<LoginServerForm>;
}) {
  const saved = formOf(server);
  const form = { ...saved, ...edit };
  const confirmation = saveConfirmationOf(saved, form);
  return confirmation === null ? null : (
    <SaveConfirmDialog
      confirmation={confirmation}
      form={form}
      sites={server.sites}
      addresses={ADDRESSES}
      onCancel={() => undefined}
      onSave={() => undefined}
    />
  );
}

function LoginServerScreen({ preview, server = CORP, dialog }: LoginServerScreenProps) {
  return (
    <WidgetAdminFrame
      nav={
        <WidgetAdminNav path="/login-servers/corp" portalLink="https://visit.example.com/portal/" />
      }
      account={<AccountMenu name="ops-lead" adminLink="https://admin.example.com:8443/" />}
    >
      <LoginServerEditor
        server={server}
        addresses={ADDRESSES}
        preview={preview}
        onSave={() => Promise.resolve({ kind: "failed" })}
        onReload={() => Promise.resolve()}
        onDelete={() => Promise.resolve({ kind: "failed" })}
      />
      {dialog === "save" ? <SaveDialog server={server} edit={preview.edit ?? {}} /> : null}
      {dialog === "delete" ? (
        <LoginServerDeleteDialog
          name={server.name}
          sites={server.sites}
          onDelete={() => Promise.resolve({ kind: "failed" })}
          onCancel={() => undefined}
        />
      ) : null}
    </WidgetAdminFrame>
  );
}

const meta = {
  title: "templates/LoginServerScreen",
  component: LoginServerScreen,
  parameters: { layout: "fullscreen" },
  args: { preview: {} },
} satisfies Meta<typeof LoginServerScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 저장해 둔 값을 채운 모양(완성 화면 `mk-item.dc.html`). 비밀 값은 "설정됨"이고 저장 띠가 없다. */
export const FirstOpen: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { level: 1, name: "corp" })).toBeVisible();
    await expect(canvas.getByRole("textbox", { name: "이름" })).toHaveValue("corp");
    await expect(canvas.getByRole("button", { name: "바꾸기: 비밀 값" })).toBeEnabled();
    await expect(canvas.queryByRole("group", { name: "저장" })).not.toBeInTheDocument();
  },
};

/** "나머지 설정"을 펼치고 로그아웃을 고친 모양(완성 화면 `mk-item-more.dc.html`). 등록할 주소가 둘이고 저장 띠가 선다. */
export const MoreOpen: Story = {
  args: { preview: { moreOpen: true, edit: { logout: "login_server" } } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const bar = canvas.getByRole("group", { name: "저장" });
    await expect(bar).toHaveTextContent("바뀐 칸 1개");
    await expect(bar).toHaveTextContent("저장하면 다음 로그인과 로그아웃부터 바뀐다.");
    await expect(
      canvas.getByRole("group", { name: "로그아웃하고 돌아오는 주소 (Post-logout Redirect URI)" }),
    ).toBeVisible();
  },
};

/** 비밀 값을 암호화할 위젯 테스트 페이지의 서버가 답하지 않은 모양(완성 화면 `mk-save-failed.dc.html`의 저장 띠). 넣은 값은 화면에 남는다. */
export const PortalUnavailable: Story = {
  args: {
    preview: {
      edit: { client_secret: "s3cret-value" },
      notSaved: { kind: "portal-unavailable" },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      "비밀 값은 그 서버가 암호화해야 저장된다.",
    );
    await expect(canvas.getByRole("button", { name: "그만두기: 비밀 값 바꾸기" })).toBeVisible();
  },
};

/**
 * 띄어 쓴 데 없는 긴 사이트 이름과 계정 이름. 머리의 한 줄이 좁은 폭에서 화면 밖으로 넘치면 미리보기의 가로 스크롤 판정이 걸린다. 모양은
 * `FirstOpen` 이 덮어 사진은 찍지 않는다.
 */
export const LongNames: Story = {
  tags: ["judgment"],
  args: {
    server: { ...CORP, sites: ["a".repeat(63)], last_changed_by: "b".repeat(63) },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("link", { name: "a".repeat(63) })).toBeVisible();
  },
};

/**
 * 다크. 완성 화면 `mk-item-dark.dc.html` 의 구성은 `FirstOpen` 의 다크 사진이 덮고, 여기는 그림에 없는 저장 띠의 바탕이 모드에 따라
 * 바뀌는지 본다.
 */
export const Dark: Story = {
  globals: { mode: "dark" },
  args: { preview: { edit: { name: "corp-2" } } },
  play: async ({ canvasElement }) => {
    const bar = within(canvasElement).getByRole("group", { name: "저장" });
    await expect(bar).toHaveTextContent("저장하면 로그인해 있던 사람의 로그인이 풀린다.");
    await expect(getComputedStyle(bar).backgroundColor).toBe(semanticColor(bar, "bg-raised"));
  },
};

const dialogIn = (canvasElement: HTMLElement, name: string) =>
  within(canvasElement.ownerDocument.body).getByRole("dialog", { name });

/** 이름만 바꾸고 저장을 눌렀다(완성 화면 `mk-rename.dc.html`). 새 주소가 하나다. */
export const AskingRename: Story = {
  args: { preview: { edit: { name: "staff" } }, dialog: "save" },
  play: async ({ canvasElement }) => {
    const dialog = dialogIn(canvasElement, "이름을 corp에서 staff로 바꿀까");
    await expect(within(dialog).getAllByRole("listitem")).toHaveLength(3);
    await expect(
      within(dialog).getByRole("button", { name: "복사: 새로 등록할 주소" }),
    ).toBeEnabled();
    await expect(within(dialog).getByRole("button", { name: "이름 바꾸고 저장" })).toBeEnabled();
  },
};

/** 로그인 서버에서도 함께 로그아웃하는 항목의 이름을 바꾼다. 새 주소가 둘이고 어느 것인지 적혀 있다. */
export const AskingRenameTwoAddresses: Story = {
  args: {
    server: { ...CORP, logout: "login_server" },
    preview: { edit: { name: "staff" } },
    dialog: "save",
  },
  play: async ({ canvasElement }) => {
    const dialog = dialogIn(canvasElement, "이름을 corp에서 staff로 바꿀까");
    await expect(within(dialog).getAllByRole("button", { name: /^복사: / })).toHaveLength(2);
  },
};

/** 로그인 서버 주소를 고치고 저장을 눌렀다(완성 화면 `mk-dialogs.dc.html`). */
export const AskingLoginsEnd: Story = {
  args: { preview: { edit: { issuer: "https://login2.example.com" } }, dialog: "save" },
  play: async ({ canvasElement }) => {
    const dialog = dialogIn(canvasElement, "저장하면 로그인이 풀린다");
    await expect(dialog).toHaveTextContent("로그인 서버 주소를 고쳤다.");
    await expect(within(dialog).getByRole("button", { name: "취소" })).toHaveFocus();
  },
};

/** 쓰는 사이트가 있는 항목을 지우려 했다(완성 화면 `mk-dialogs.dc.html`). */
export const DeleteBlocked: Story = {
  args: { dialog: "delete" },
  play: async ({ canvasElement }) => {
    const dialog = dialogIn(canvasElement, "로그인 서버 corp를 지울 수 없다");
    await expect(within(dialog).getAllByRole("link")).toHaveLength(2);
  },
};

/** 쓰는 사이트가 없는 항목을 지우려 했다(완성 화면 `mk-dialogs.dc.html`). */
export const AskingDelete: Story = {
  args: { server: { ...CORP, sites: [] }, dialog: "delete" },
  play: async ({ canvasElement }) => {
    const dialog = dialogIn(canvasElement, "로그인 서버 corp를 지울까");
    await expect(within(dialog).getByRole("button", { name: "지우기" })).toBeEnabled();
  },
};
