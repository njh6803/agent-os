// 사이트 화면의 미리보기를 틀(WidgetAdminFrame) 안에 그린다(portal-admin 티켓 11, 완성 화면 `mk-preview-states.dc.html`, `mk-site-m.dc.html`).
// 보는 상태 일곱마다 한 장, 어두운 밝기, 좁은 폭의 창을 둔다. 양식 옆에 선 모양은 `SitePage.stories.tsx` 의 사이트 화면이 보인다.
//
// 이 스토리가 공유 패키지(`@agent-os/widget-ui`)의 CSS 가 빠졌을 때 실패하는 자리다. 앱의 전역 CSS 가 `source.css` 를 들이지 않으면
// 빌드는 통과하고 위젯의 클래스는 규칙 없이 그려진다. 미리보기의 afterEach 가 규칙 없는 클래스를 판정한다. 그리고 위젯의 틀은 대화
// 자리를 `<main>` 으로 그리므로, 가리지 않으면 틀의 `<main>` 과 겹쳐 접근성 검사가 위반 셋을 낸다. 그 검사도 스토리마다 돈다.
import { semanticColor } from "@agent-os/ui/storybook/expect";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { initialView } from "../../lib/preview/view";
import { type PreviewStateKey } from "../../lib/preview/screen";
import { formOf, type SiteForm } from "../../lib/site-form/form";
import { siteFixture } from "../../testing/site";
import { PreviewDialog } from "../organisms/PreviewDialog";
import { PreviewPanel } from "../organisms/PreviewPanel";
import { WidgetAdminFrame } from "../templates/WidgetAdminFrame";
import { WidgetAdminNav } from "../organisms/WidgetAdminNav";
import { AccountMenu } from "../organisms/AccountMenu";

const PORTAL = "https://visit.example.com/portal/";
const NAME = "미리보기, 저장하지 않은 값으로 그린 위젯";

interface PreviewScreenProps {
  readonly state: PreviewStateKey;
  readonly dark?: boolean;
  readonly edit?: Partial<SiteForm>;
  /** 양식 옆의 칸(`panel`)으로 그릴지 좁은 폭의 창(`dialog`)으로 그릴지. 창은 `body` 에 포털로 선다. */
  readonly place?: "panel" | "dialog";
}

function PreviewScreen({ state, dark = false, edit = {}, place = "panel" }: PreviewScreenProps) {
  const form = { ...formOf(siteFixture()), ...edit };
  const view = { ...initialView(form.mode), state, dark };
  const none = () => undefined;
  return (
    <WidgetAdminFrame
      nav={<WidgetAdminNav path="/sites/help-center" portalLink={PORTAL} />}
      account={<AccountMenu name="ops-lead" adminLink="https://admin.example.com:8443/" />}
    >
      {place === "dialog" ? (
        <PreviewDialog form={form} view={view} onState={none} onBrightness={none} onClose={none} />
      ) : (
        <div className="max-w-wide">
          <PreviewPanel
            form={form}
            view={view}
            onState={none}
            onBrightness={none}
            placement="beside"
          />
        </div>
      )}
    </WidgetAdminFrame>
  );
}

const meta = {
  title: "pages/SitePreview",
  component: PreviewScreen,
  parameters: { layout: "fullscreen" },
  args: { state: "first" },
} satisfies Meta<typeof PreviewScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 화면 읽기 프로그램이 미리보기를 이름 있는 그림 하나로 읽고, 그 안의 위젯은 역할로 잡히지 않는지 본다. */
async function expectHidden(canvasElement: HTMLElement): Promise<HTMLElement> {
  const canvas = within(canvasElement);
  const stage = canvas.getByRole("img", { name: NAME });
  await expect(canvas.getAllByRole("img", { name: NAME })).toHaveLength(1);
  // 틀의 `<main>` 하나만 잡힌다. 위젯의 `<main>` 은 가려져 잡히지 않는다.
  await expect(canvas.getAllByRole("main")).toHaveLength(1);
  await expect(canvas.queryByRole("button", { name: "새 대화" })).toBeNull();
  await expect(canvas.queryByRole("textbox", { name: "질문" })).toBeNull();
  const inner = stage.firstElementChild;
  await expect(inner).toHaveAttribute("aria-hidden", "true");
  await expect(inner).toHaveAttribute("inert");
  return stage;
}

/** 보는 상태를 고른 모양과 그 상태의 글을 본다. */
async function expectState(
  canvasElement: HTMLElement,
  state: PreviewStateKey,
): Promise<HTMLElement> {
  const stage = await expectHidden(canvasElement);
  await expect(within(canvasElement).getByRole("combobox", { name: "보는 상태" })).toHaveValue(
    state,
  );
  return stage;
}

/** 첫 화면. 질문할 수 있고 대화가 비어 있어 소개와 예시 질문이 선다. 위젯은 틀을 채우는 높이를 받는다. */
export const FirstScreen: Story = {
  play: async ({ canvasElement }) => {
    const stage = await expectState(canvasElement, "first");
    const view = within(stage);
    await expect(view.getByText("주문, 배송, 환불을 물어보세요.")).toBeVisible();
    await expect(view.getByText("환불은 어떻게 신청하나요?")).toBeVisible();
    await expect(view.getByText("로그인하지 않음")).toBeVisible();
    await expect(stage.querySelector("[data-density]")).toHaveAttribute("data-density", "regular");
    await expect(stage.querySelector("[data-theme]")).toHaveAttribute("data-theme", "nokcheong");
    // 위젯 틀이 자기 자리를 채운다. 감싼 요소가 높이를 주지 않으면 틀의 높이가 0 이 되어 대화가 보이지 않는다.
    await expect(stage.querySelector("[data-density]")?.clientHeight).toBe(520);
  },
};

export const AfterOneExchange: Story = {
  args: { state: "conversation" },
  play: async ({ canvasElement }) => {
    const view = within(await expectState(canvasElement, "conversation"));
    await expect(view.getByText("주문한 상품은 언제 오나요?")).toBeVisible();
    await expect(view.getByText("도구 1개를 불렀습니다")).toBeVisible();
    await expect(
      view.getByText("주문 번호를 알려 주시면 배송 상태를 찾아 드릴게요."),
    ).toBeVisible();
  },
};

/** 로그인 전. 질문이 막히고 로그인 안내가 서며 예시 질문은 선택하지 않는다. */
export const BeforeLogin: Story = {
  args: { state: "logged-out" },
  play: async ({ canvasElement }) => {
    const view = within(await expectState(canvasElement, "logged-out"));
    await expect(view.getByText("로그인하지 않음")).toBeVisible();
    await expect(view.queryByText("환불은 어떻게 신청하나요?")).toBeNull();
  },
};

export const SignedIn: Story = {
  args: { state: "signed-in" },
  play: async ({ canvasElement }) => {
    const view = within(await expectState(canvasElement, "signed-in"));
    await expect(view.getByText("김하늘")).toBeVisible();
    await expect(view.getByText("로그아웃")).toBeVisible();
  },
};

export const BeforeNoticeConfirm: Story = {
  args: { state: "notice-gate" },
  play: async ({ canvasElement }) => {
    const view = within(await expectState(canvasElement, "notice-gate"));
    await expect(view.getByText("확인하고 질문하기")).toBeVisible();
  },
};

export const NoticeOpened: Story = {
  args: { state: "notice-open" },
  play: async ({ canvasElement }) => {
    const view = within(await expectState(canvasElement, "notice-open"));
    await expect(view.getByText(/로그인하면 질문이 계정과 함께 기록됩니다/)).toBeVisible();
  },
};

export const LoginExpired: Story = {
  args: { state: "expired" },
  play: async ({ canvasElement }) => {
    const view = within(await expectState(canvasElement, "expired"));
    await expect(view.getByText("로그인 시간이 끝났습니다")).toBeVisible();
    await expect(view.getByDisplayValue("주문 번호는 A-1042예요.")).toBeVisible();
  },
};

/** 다크. 밝기 단추의 "어둡게"를 누른 모양이다. 틀의 밝기는 그대로이고 미리보기의 위젯만 어둡게 그려진다. */
export const DarkWidget: Story = {
  args: { dark: true },
  play: async ({ canvasElement }) => {
    const stage = await expectHidden(canvasElement);
    const box = stage.querySelector("[data-mode]");
    const frame = box?.firstElementChild;
    if (!(box instanceof HTMLElement) || !(frame instanceof HTMLElement)) {
      throw new Error("위젯을 감싼 요소와 위젯의 틀이 없다");
    }
    await expect(box).toHaveAttribute("data-mode", "dark");
    await expect(getComputedStyle(frame).backgroundColor).toBe(semanticColor(frame, "bg-raised"));
    // 틀(문서)은 밝은 채다. 같은 토큰이 두 자리에서 다른 값으로 풀린다.
    await expect(semanticColor(frame, "bg-raised")).not.toBe(
      semanticColor(canvasElement, "bg-raised"),
    );
    await expect(within(canvasElement).getByRole("button", { name: "어둡게" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  },
};

/**
 * 좁은 폭의 미리보기. 머리의 "미리보기" 단추가 연 창이다. 창의 제목이 "미리보기"이고 안은 넓은 폭의 칸과 같은 미리보기다. 창은 `body`
 * 에 포털로 선다.
 */
export const NarrowDialog: Story = {
  args: { place: "dialog" },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const dialog = body.getByRole("dialog", { name: "미리보기" });
    // 창이 화면보다 높아도 제목이 화면 위로 잘려 닿지 못하는 일이 없어야 한다(가운데 정렬이 넘친 위쪽을 굴려도 닿지 못하게 자른다).
    const title = within(dialog).getByRole("heading", { name: "미리보기" });
    await expect(title.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
    await expect(within(dialog).getByRole("img", { name: NAME })).toBeVisible();
    await expect(
      within(dialog).getByText("저장하지 않은 값으로 그린다. 질문은 보내지 않는다."),
    ).toBeVisible();
    await expect(within(dialog).getByRole("combobox", { name: "보는 상태" })).toBeVisible();
    await expect(within(dialog).getByRole("button", { name: "닫기" })).toBeEnabled();
    await expect(
      within(dialog).getByText(
        '미리보기 안은 스크롤할 수 없다. 긴 글의 나머지는 저장한 뒤 "테스트"에서 본다.',
      ),
    ).toBeVisible();
  },
};
