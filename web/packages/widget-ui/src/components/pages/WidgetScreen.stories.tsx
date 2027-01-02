// 위젯의 첫 화면을 iframe 의 크기로 그린다. 폭은 지원하는 가장 좁은 320px 과 기준 폭(360px)을 넘는 400px 이고, 높이는
// 화면 디자인의 예시 560px 이다(web-widget 명세 "임베드"의 크기). 미리보기의 afterEach 가 클래스를, addon-a11y 가
// 접근성을, 사진 비교(visual/)가 그림을 판정한다.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ComponentProps, type ReactNode } from "react";
import { expect, fn, waitFor, within } from "storybook/test";
import type { Exchange } from "../../lib/conversation";
import type { ExampleStyle } from "../../lib/examples";
import {
  NO_EXAMPLES,
  NO_NOTICE,
  WidgetScreen,
  type ExampleProps,
  type LoginView,
  type NoticeProps,
} from "./WidgetScreen";

const HEIGHT = 560;

function Sized({ width, children }: { readonly width: number; readonly children: ReactNode }) {
  return <div style={{ width, height: HEIGHT }}>{children}</div>;
}

const meta = {
  title: "pages/WidgetScreen",
  component: WidgetScreen,
  args: {
    login: { line: null, gate: null, denial: null, onTouch: fn() },
    heading: "주문 도우미",
    modeSwitch: { dark: false, onChange: fn() },
    notice: NO_NOTICE,
    examples: NO_EXAMPLES,
    contactUrl: null,
    intro: "주문, 배송, 환불을 물어볼 수 있습니다.",
    placeholder: "무엇을 도와드릴까요?",
    misconfigured: false,
    received: "ready",
    onRetryReceived: fn(),
    exchanges: [],
    restarted: false,
    wait: null,
    invalid: false,
    announcements: [],
    sendBlocked: false,
    paused: false,
    newConversationDisabled: false,
    draft: "",
    onDraftChange: fn(),
    onSend: fn(),
    onRetry: fn(),
    onNewConversation: fn(),
    onDecide: fn(),
    requestChars: 20_000,
    restore: "ready",
    reconnect: null,
  },
  decorators: [
    (Story, { parameters }) => (
      <Sized width={typeof parameters["width"] === "number" ? parameters["width"] : 320}>
        <Story />
      </Sized>
    ),
  ],
} satisfies Meta<typeof WidgetScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * 가장 좁은 폭의 첫 화면. 위젯의 CSS 가 Storybook 에서 서는지도 본다. 위쪽 띠의 이름을 줄이는 `truncate` 는 디자인
 * 시스템 패키지의 소스에 없는 클래스라, 위젯의 CSS 가 `@source` 로 위젯 소스를 덮지 않으면 규칙이 생기지 않는다.
 */
export const Narrow: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const heading = canvas.getByRole("heading", { name: "주문 도우미" });
    await expect(getComputedStyle(heading).textOverflow).toBe("ellipsis");
    // 창이 자리를 채운다.
    const frame = canvas.getByRole("main").parentElement?.parentElement?.parentElement;
    await expect(frame?.getBoundingClientRect().width).toBe(320);
    await expect(frame?.getBoundingClientRect().height).toBe(HEIGHT);
  },
};

/** 기준 폭을 넘는 폭의 첫 화면. */
export const Wide: Story = {
  parameters: { width: 400 },
};

/** 할 수 있는 일을 주지 않은 첫 화면. 안내 한 줄만 선다. */
export const WithoutIntro: Story = {
  args: { heading: "order-helper", intro: null },
};

/** 설정이 잘못된 첫 화면. 대화 자리에 위험 알림이 서고 입력 자리가 막힌다. */
export const Misconfigured: Story = {
  args: { heading: "", intro: null, misconfigured: true },
};

/**
 * 열릴 때 값 파일과 위젯 설정을 받는 동안의 화면. 위쪽 띠와 빈 대화 자리만 서고 입력창과 보내기가 막힌다. 첫 화면의 안내도
 * 다 받은 뒤에 선다(widget-runtime-values 명세 "받는 동안").
 */
export const Receiving: Story = {
  args: { received: "receiving", sendBlocked: true, newConversationDisabled: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("textbox", { name: "질문" })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: "보내기" })).toBeDisabled();
    await expect(canvas.queryByText("주문, 배송, 환불을 물어볼 수 있습니다.")).toBeNull();
  },
};

/**
 * 값 파일이나 위젯 설정을 받아 오지 못한 화면. 다시 받으면 풀릴 수 있는 실패라 위험 알림 아래 "다시 시도" 단추가 서고, 입력창은
 * 막힌다. 어느 하나가 없는 404 는 아래 `Misconfigured` 와 같은 알림이라 단추가 없다.
 */
export const ReceiveFailed: Story = {
  args: { received: "failed", sendBlocked: true, newConversationDisabled: true },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("위젯 설정을 받아 오지 못했습니다.")).toBeVisible();
    await expect(canvas.getByRole("textbox", { name: "질문" })).toBeDisabled();
    canvas.getByRole("button", { name: "다시 시도" }).click();
    await expect(args.onRetryReceived).toHaveBeenCalledOnce();
  },
};

/**
 * 다크 모드의 첫 화면. 기준 폭을 넘는 폭으로 그린다. 스토리 테스트는 모드를 정하지 않은 스토리를 시스템 모드(헤드리스
 * chromium 에서는 라이트)로만 돌아, 다크의 대비는 이 스토리의 axe 가 본다. 사진은 `Wide` 의 다크 사진과 같다.
 */
export const WideDark: Story = {
  parameters: { width: 400 },
  globals: { mode: "dark" },
};

/**
 * 실행이 도는 동안의 화면(화면 디자인 mk-conversation 의 둘째). 보내기와 새 대화가 막힌다. 막힌 새 대화는 포커스를
 * 받지 않는다.
 */
export const Conversing: Story = {
  args: {
    exchanges: [
      {
        id: 0,
        request: "늦으면 환불 받을 수 있어요?",
        runId: "run_0",
        calling: ["refunds.policy"],
        steps: [{ kind: "tool", tool: "orders.lookup", state: "ok" }],
        draft: null,
        draftNo: 0,
        outcome: null,
      },
    ],
    sendBlocked: true,
    newConversationDisabled: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "보내기" })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: "새 대화" })).toBeDisabled();
    await expect(
      canvas.getByRole("progressbar", { name: "refunds.policy 부르는 중" }),
    ).toBeVisible();
  },
};

const PAUSED_EXCHANGE: Exchange = {
  id: 0,
  request: "배송이 늦었으니 우산 값 환불해 주세요.",
  runId: "run_0",
  calling: ["payments.refund"],
  steps: [
    { kind: "tool", tool: "orders.lookup", state: "ok" },
    {
      kind: "approval",
      pauseId: 3,
      tool: "payments.refund",
      args: JSON.stringify(
        { order_id: "ORD-2026-10-22-000184", amount: 18900, reason: "배송 지연" },
        null,
        2,
      ),
      state: { kind: "waiting", sending: null, notice: null },
    },
  ],
  draft: null,
  draftNo: 0,
  outcome: { kind: "paused" },
};

/**
 * 승인 묻기가 결정을 기다리는 화면(화면 디자인 mk-approval 의 첫째). 입력창과 보내기가 막히고 그 위 띠가 먼저 고르라고
 * 하며, 새 대화는 열려 있다. 입력창에는 글을 넣지 않는다(위 RETURNED_NARROW 의 주석).
 */
export const Paused: Story = {
  args: {
    exchanges: [PAUSED_EXCHANGE],
    paused: true,
    sendBlocked: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("group", { name: "승인 묻기" })).toBeVisible();
    await expect(canvas.getByRole("textbox", { name: "질문" })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: "보내기" })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: "새 대화" })).toBeEnabled();
    await expect(canvas.getByText("승인이나 거부를 먼저 골라 주세요.")).toBeVisible();
    // 포커스는 카드의 제목으로 가지만 대화를 굴리지 않아, 대화는 끝(카드의 버튼)을 보고 있다.
    await expect(document.activeElement?.textContent).toBe("승인이 필요합니다");
    const region = canvas.getByRole("region", { name: "대화" });
    await expect(region.scrollHeight).toBeGreaterThan(region.clientHeight);
    await expect(region.scrollHeight - region.scrollTop - region.clientHeight).toBeLessThanOrEqual(
      2,
    );
  },
};

/** 기준 폭을 넘는 폭에서 결정의 상한을 기다리는 화면. 띠가 "다시 고를 수 있습니다"로 끝맺고 결정 버튼이 막힌다. */
export const PausedLimitedWide: Story = {
  parameters: { width: 400 },
  args: {
    exchanges: [PAUSED_EXCHANGE],
    paused: true,
    sendBlocked: true,
    wait: { purpose: "decide", limit: "concurrent_runs", seconds: 5, until: 0, remaining: 5 },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "승인" })).toBeDisabled();
    await expect(canvas.getByText(/다시 고를 수 있습니다\.$/)).toBeVisible();
  },
};

const CUT_EXCHANGE: Exchange = {
  id: 0,
  request: "늦으면 환불 받을 수 있어요?",
  runId: "run_0",
  calling: ["refunds.policy"],
  steps: [{ kind: "tool", tool: "orders.lookup", state: "ok" }],
  draft: null,
  draftNo: 0,
  outcome: null,
};

const CUT_TEXT = "연결이 끊겨 다시 잇고 있습니다. 받은 내용은 그대로 있습니다.";

/**
 * 실행 도중 연결이 끊겨 다시 잇는 화면(화면 디자인 mk-reconnect). 받은 도구 줄은 남고 목록의 진행 표시는 숨으며, 입력창
 * 위 띠가 진행 표시와 함께 다시 잇는다고 말한다. 붙은 응답이 없어 새 대화는 열려 있다.
 */
export const Reconnecting: Story = {
  args: { exchanges: [CUT_EXCHANGE], sendBlocked: true, reconnect: { kind: "cut" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const band = canvas.getAllByRole("status").at(-1);
    await expect(band).toBeDefined();
    if (band !== undefined) {
      await expect(within(band).getByRole("progressbar", { name: CUT_TEXT })).toBeVisible();
    }
    await expect(canvas.getByText("orders.lookup")).toBeVisible();
    await expect(
      canvas.queryByRole("progressbar", { name: "refunds.policy 부르는 중" }),
    ).toBeNull();
    await expect(canvas.getByRole("button", { name: "보내기" })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: "새 대화" })).toBeEnabled();
  },
};

/** 기준 폭을 넘는 폭에서 구독이 상한에 걸려 기다리는 화면. 띠가 다시 이을 때까지의 시간을 보인다. 다크 모드다. */
export const ReconnectLimitedWideDark: Story = {
  parameters: { width: 400 },
  globals: { mode: "dark" },
  args: {
    exchanges: [CUT_EXCHANGE],
    sendBlocked: true,
    reconnect: {
      kind: "limited",
      wait: { purpose: "subscribe", limit: "subscriptions", seconds: 7, until: 0, remaining: 7 },
    },
  },
  play: async ({ canvasElement }) => {
    const band = within(canvasElement).getAllByRole("status").at(-1);
    await expect(band).toHaveTextContent("연결이 많아");
    await expect(band).toHaveTextContent("뒤에 다시 잇습니다. 받은 내용은 그대로 있습니다.");
    await expect(band?.querySelector("[aria-hidden='true']:not(svg)")).toHaveTextContent("7초");
  },
};

/**
 * 저장한 대화를 되돌리는 동안(web-widget 명세 "저장"의 묶음 견주기). 토큰을 받아 묶음을 견주기 전에는 앞 사람의 대화를
 * 그리지 않으려고 대화 자리에 진행 표시만 서고, 입력 자리와 새 대화가 막힌다.
 */
export const Restoring: Story = {
  args: { restore: "loading", sendBlocked: true, newConversationDisabled: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole("progressbar", { name: "이전 대화를 불러오고 있습니다." }),
    ).toBeVisible();
    await expect(canvas.getByRole("textbox", { name: "질문" })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: "새 대화" })).toBeDisabled();
  },
};

/**
 * 기준 폭을 넘는 폭에서 되돌리다 토큰을 받지 못한 화면. 401 과 같은 알림이 버튼 없이 서고 입력 자리가 막힌다. 위쪽 띠의
 * 새 대화는 열려 있다.
 */
export const RestoreUnauthorizedWide: Story = {
  parameters: { width: 400 },
  args: { restore: "unauthorized", sendBlocked: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const alert = canvas.getByRole("alert");
    await expect(alert).toHaveTextContent("로그인 정보를 받지 못했습니다.");
    await expect(within(alert).queryAllByRole("button")).toHaveLength(0);
    await expect(canvas.getByRole("textbox", { name: "질문" })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: "새 대화" })).toBeEnabled();
  },
};

const NEAR = "가".repeat(19_850);

/**
 * 글자 수 상한 근처(화면 디자인 mk-limit 의 다섯째). 입력창 아래에 센 수가 서고, 보내기는 입력창의 아래 끝에 맞춘
 * 그대로 그 글만큼 올라간다.
 */
export const NearLimit: Story = {
  args: { draft: NEAR },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const box = canvas.getByRole("textbox", { name: "질문" });
    await expect(canvas.getByText("19,850 / 20,000")).toBeVisible();
    const send = canvas.getByRole("button", { name: "보내기" });
    await expect(send).toBeEnabled();
    await expect(Math.round(send.getBoundingClientRect().bottom)).toBe(
      Math.round(box.getBoundingClientRect().bottom),
    );
  },
};

const RETURNED = "내일 오후까지 안 오면 환불도 되나요?";

// 폭 320px 에서 한 줄에 드는 요청이다. 입력창을 넘치는 글(RETURNED)이면 레이아웃은 같은데도 옆의 보내기 버튼
// 가장자리 픽셀이 찍을 때마다 색 값 1씩 갈려 사진 비교가 흔들렸다(손으로 봤다, 일지 2026-10-24-15 의 "사진
// 비교의 흔들림"). 가장 좁은 폭의 스토리는 이 글을 넣는다.
const RETURNED_NARROW = "환불도 되나요?";

const FINISHED_EXCHANGE: Exchange = {
  id: 0,
  request: "어제 주문한 우산 배송 어디쯤이에요?",
  runId: "run_0",
  calling: [],
  steps: [{ kind: "tool", tool: "shipping.track", state: "ok" }],
  draft: null,
  draftNo: 0,
  outcome: { kind: "finished", output: "오늘 저녁 6시 전에 도착할 예정입니다." },
};

/**
 * 상한에 걸려 기다리는 중(화면 디자인 mk-limit 의 첫째). 요청이 입력창으로 돌아오고, 입력창 위 띠가 상한의 문구와 남은
 * 시간을 보이며 보내기가 막힌다. 화면 읽기 프로그램은 숨긴 사본의 처음 시간(5초)을 읽는다.
 */
export const Limited: Story = {
  args: {
    exchanges: [FINISHED_EXCHANGE],
    draft: RETURNED_NARROW,
    wait: { purpose: "send", limit: "concurrent_runs", seconds: 5, until: 0, remaining: 3 },
    sendBlocked: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const band = canvas.getAllByRole("status").at(-1);
    await expect(band).toHaveTextContent("동시에 처리할 수 있는 요청이 가득 찼습니다.");
    await expect(band?.querySelector("[aria-hidden='true']:not(svg)")).toHaveTextContent("3초");
    await expect(canvas.getByRole("button", { name: "보내기" })).toBeDisabled();
  },
};

/** 시간당 상한에 걸려 분으로 적은 기다림. 기준 폭을 넘는 폭이고 다크 모드다. */
export const LimitedHourlyWideDark: Story = {
  parameters: { width: 400 },
  globals: { mode: "dark" },
  args: {
    exchanges: [FINISHED_EXCHANGE],
    draft: RETURNED,
    wait: { purpose: "send", limit: "hourly_runs", seconds: 720, until: 0, remaining: 720 },
    sendBlocked: true,
  },
};

/** 시간이 다 된 뒤. 띠는 다음에 보낼 때까지 남고 보내기가 열린다. */
export const LimitReady: Story = {
  parameters: { width: 400 },
  args: {
    exchanges: [FINISHED_EXCHANGE],
    draft: RETURNED,
    wait: { purpose: "send", limit: "concurrent_runs", seconds: 5, until: 0, remaining: 0 },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("status").at(-1)).toHaveTextContent(
      "이제 다시 보낼 수 있습니다.",
    );
    await expect(canvas.getByRole("button", { name: "보내기" })).toBeEnabled();
  },
};

/**
 * 422 로 돌아온 요청. 입력창 아래에 고쳐 보내라는 글이 서고, 그 글이 가장 좁은 폭에서 두 줄로 꺾여도 보내기는 입력창의
 * 아래 끝에 맞는다.
 */
export const Invalid: Story = {
  args: { exchanges: [FINISHED_EXCHANGE], draft: RETURNED_NARROW, invalid: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const box = canvas.getByRole("textbox", { name: "질문" });
    await expect(box).toHaveAccessibleDescription(
      "질문을 보낼 수 없습니다. 질문을 고쳐 다시 보내 주세요.",
    );
    const send = canvas.getByRole("button", { name: "보내기" });
    await expect(send).toBeEnabled();
    await expect(Math.round(send.getBoundingClientRect().bottom)).toBe(
      Math.round(box.getBoundingClientRect().bottom),
    );
  },
};

/**
 * 앞 교환의 실패 알림과 상한의 띠가 같이 선 화면. 알림은 `role="alert"`(곧바로 읽힌다)이고 띠는 `role="status"`(하던
 * 말을 마친 뒤 읽힌다)라 알림이 먼저 읽힌다. 기다리는 동안 알림의 "다시 보내기"도 막힌다.
 */
export const FailureWithLimit: Story = {
  parameters: { width: 400 },
  args: {
    exchanges: [
      {
        id: 0,
        request: "어제 주문한 우산 배송 어디쯤이에요?",
        runId: null,
        calling: [],
        steps: [],
        draft: null,
        draftNo: 0,
        outcome: { kind: "error", offerNew: false },
      },
    ],
    draft: RETURNED,
    wait: { purpose: "send", limit: "concurrent_runs", seconds: 5, until: 0, remaining: 5 },
    sendBlocked: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const alert = canvas.getByRole("alert");
    await expect(alert).toHaveTextContent("요청을 처리하지 못했습니다.");
    await expect(within(alert).getByRole("button", { name: "다시 보내기" })).toBeDisabled();
    await expect(canvas.getAllByRole("status").at(-1)).toHaveTextContent(
      "5초 뒤에 다시 보낼 수 있습니다.",
    );
  },
};

/**
 * 글자 수 상한을 넘음(화면 디자인 mk-limit 의 여섯째). 넘었다는 글을 위험 색으로 보이고 보내기가 막힌다.
 * 상한을 20자로 작게 준다. 2만 자를 넣어 입력창이 넘치던 판은 사진 비교가 실행마다 보내기 버튼 둥근 모서리의
 * 픽셀 몇 개를 한 단계씩 다르게 그려 흔들렸다(일지 2026-10-24-09).
 */
export const OverLimit: Story = {
  parameters: { width: 400 },
  args: { draft: "가".repeat(21), requestChars: 20 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("20자를 넘었습니다")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "보내기" })).toBeDisabled();
  },
};

/**
 * 설정 메뉴를 연 화면(화면 디자인 mk-12 의 첫째). 톱니 단추 아래에 이름이 "설정"인 묶음이 서고 그 안에 "다크 모드" 스위치가
 * 있다. 단추는 열렸다고 알리고(`aria-expanded`), 메뉴는 그림자 `shadow-float` 를 쓴다. 단추의 `click()` 은 맥락의
 * `userEvent` 가 아니라 정적 빌드에서도 돌아, 사진에 열린 메뉴가 든다. Esc 는 `userEvent` 라 스토리 테스트에서만 돈다.
 * 닫으면 포커스가 단추로 돌아온다.
 */
export const SettingsMenuOpen: Story = {
  parameters: { width: 400 },
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    const button = canvas.getByRole("button", { name: "설정" });
    await expect(button).toHaveAttribute("aria-expanded", "false");
    button.click();
    await waitFor(async () => {
      await expect(button).toHaveAttribute("aria-expanded", "true");
    });
    const menu = canvas.getByRole("group", { name: "설정" });
    await expect(within(menu).getByRole("switch", { name: "다크 모드" })).not.toBeChecked();
    await expect(getComputedStyle(menu).boxShadow).not.toBe("none");
    // 네이티브 click() 은 포커스를 옮기지 않아 키 입력이 메뉴에 닿도록 단추에 포커스를 둔다.
    button.focus();
    await userEvent.keyboard("{Escape}");
    await expect(canvas.queryByRole("group", { name: "설정" })).toBeNull();
    await expect(button).toHaveFocus();
  },
};

/** 다크 모드에서 연 설정 메뉴. 켜진 스위치와 어두운 바탕의 메뉴 테두리를 본다. */
export const SettingsMenuOpenDark: Story = {
  parameters: { width: 400 },
  globals: { mode: "dark" },
  args: { modeSwitch: { dark: true, onChange: fn() } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    canvas.getByRole("button", { name: "설정" }).click();
    await waitFor(async () => {
      await expect(canvas.getByRole("switch", { name: "다크 모드" })).toBeChecked();
    });
  },
};

/**
 * 밝기 스위치를 숨긴 위젯(화면 디자인 sa-06). 메뉴에 들 것이 없어 설정 단추를 그리지 않고 위쪽 띠에는 이름과 "새 대화"만
 * 남는다.
 */
export const ModeSwitchHidden: Story = {
  args: { modeSwitch: null },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("button", { name: "설정" })).toBeNull();
    await expect(canvas.getByRole("button", { name: "새 대화" })).toBeVisible();
  },
};

const LOGIN_URL = "https://shop.example.com/login";

function loginButton(
  window: "idle" | "opened" | "blocked" = "idle",
  label = "로그인하고 질문하기",
) {
  return { label, url: LOGIN_URL, window, onPress: fn() };
}

/** 만료 알림 덮개의 이름이자 제목. */
const COVER_NAME = "로그인 시간이 끝났습니다";

/** 만료 알림을 덮는 상자로 보이는 로그인 상태. 덮개 자리의 기본 틀로 쓴다(고지 확인 덮개는 아래 고지 스토리가 본다). */
const COVER_LOGIN: LoginView = {
  line: null,
  gate: null,
  denial: null,
  expiry: { style: "overlay", login: loginButton("idle", "다시 로그인"), anonymous: null },
  onTouch: fn(),
};

/**
 * 덮개가 선 화면(화면 디자인 mk-02, mk-08). 대화 자리와 입력 자리를 불투명한 면이 덮고 위쪽 띠는 남는다. 덮개는 이름이 붙은
 * 대화상자로 찾아지고 열리면 포커스가 그 안으로 들어가며, 덮인 입력창은 포커스를 받지 못한다(실제 브라우저의 `inert`).
 */
export const Covered: Story = {
  args: {
    login: COVER_LOGIN,
    sendBlocked: true,
    newConversationDisabled: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dialog = canvas.getByRole("dialog", { name: COVER_NAME });
    // 위쪽 띠는 덮이지 않아 설정 단추가 쓰이므로 모달이라고 알리지 않는다.
    await expect(dialog).not.toHaveAttribute("aria-modal");
    await expect(canvas.getByRole("button", { name: "설정" }).closest("[inert]")).toBeNull();
    await expect(dialog.contains(canvasElement.ownerDocument.activeElement)).toBe(true);
    const box = canvas.getByRole("textbox", { name: "질문", hidden: true });
    box.focus();
    await expect(box).not.toHaveFocus();
    await expect(box.closest("[inert]")).not.toBeNull();
  },
};

/** 기준 폭을 넘는 폭에서 다크 모드로 선 덮개. */
export const CoveredWideDark: Story = {
  parameters: { width: 400 },
  globals: { mode: "dark" },
  args: {
    login: COVER_LOGIN,
    sendBlocked: true,
    newConversationDisabled: true,
  },
};

/** 덮개를 열어 두었다가 "다시 로그인"으로 닫는 화면. 닫으면 덮개를 걷고 포커스를 입력창으로 보내는 것까지 본다. */
function Cycle(args: ComponentProps<typeof WidgetScreen>) {
  const [open, setOpen] = useState(true);
  return (
    <WidgetScreen
      {...args}
      login={{
        ...COVER_LOGIN,
        expiry: open
          ? {
              style: "overlay",
              login: {
                ...loginButton("idle", "다시 로그인"),
                onPress: () => {
                  setOpen(false);
                },
              },
              anonymous: null,
            }
          : null,
      }}
    />
  );
}

/** 덮개가 열리면 포커스가 안의 단추로 들어가고, 닫으면 포커스가 입력창으로 간다. */
export const CoverAndClose: Story = {
  render: (args) => <Cycle {...args} />,
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    const confirm = canvas.getByRole("button", { name: "다시 로그인" });
    await expect(confirm).toHaveFocus();
    await userEvent.click(confirm);
    await expect(canvas.queryByRole("dialog")).toBeNull();
    await waitFor(async () => {
      await expect(canvas.getByRole("textbox", { name: "질문" })).toHaveFocus();
    });
  },
};

// --- 고지(widget-login-state 티켓 06, 화면 디자인 mk-02·mk-03·ch-notice-1~3) ----------------------------------------------

const SUMMARY = "질문과 출력은 기록되고 모델 API로 보내집니다. 개인정보를 넣지 마세요.";
const FULL = [
  "이 위젯에서 보낸 질문과 받은 출력은 기록되고, 출력을 만들기 위해 모델 API로 보내집니다.",
  "이 브라우저를 알아보기 위해 익명 식별자를 쿠키로 둡니다. 쿠키는 마지막으로 질문한 뒤 30일 동안 남습니다.",
  "이름, 연락처, 주민등록번호 같은 개인정보를 질문에 넣지 마세요.",
].join("\n\n");
// 4,000자가 넘는 전문. 펼침의 200px 칸과 덮개의 전문 칸이 안에서 스크롤해야 한다.
const LONG = Array.from(
  { length: 40 },
  (_, index) =>
    `${String(index + 1)}번째 문단입니다. 이 위젯에서 보낸 질문과 받은 출력은 기록되고, 출력을 만들기 위해 모델 API로 보내집니다. 기록은 서비스를 개선하고 문제를 살피는 데 쓰이며, 사이트 관리자가 정한 기간이 지나면 지워집니다.`,
).join("\n\n");

function noticeOf(overrides: Partial<NoticeProps>): NoticeProps {
  return { ...NO_NOTICE, summary: SUMMARY, full: FULL, ...overrides };
}

/** 펼침과 접힘을 누르는 대로 바꾸는 화면. 고지 줄의 "고지 전문"과 덮개·카드의 "닫기"가 같은 상태를 바꾼다. */
function Noticed(args: ComponentProps<typeof WidgetScreen>) {
  const [open, setOpen] = useState(args.notice.open);
  return <WidgetScreen {...args} notice={{ ...args.notice, open, onOpenChange: setOpen }} />;
}

/** 짧은 줄과 전문이 둘 다 있는 고지 줄. 입력창 아래에 글과 "고지 전문" 단추가 선다. */
export const NoticeLineBoth: Story = {
  args: { notice: noticeOf({}) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const line = canvas.getByRole("group", { name: "고지" });
    await expect(within(line).getByText(SUMMARY, { exact: false })).toBeVisible();
    const button = within(line).getByRole("button", { name: "고지 전문" });
    await expect(button).toHaveAttribute("aria-expanded", "false");
  },
};

/** 전문만 있는 고지 줄. 단추만 선다. */
export const NoticeLineFullOnly: Story = {
  args: { notice: noticeOf({ summary: null }) },
  play: async ({ canvasElement }) => {
    const line = within(canvasElement).getByRole("group", { name: "고지" });
    await expect(within(line).getByRole("button", { name: "고지 전문" })).toBeVisible();
    await expect(within(line).queryByText(SUMMARY, { exact: false })).toBeNull();
  },
};

/** 짧은 줄만 있는 고지 줄. 글만 서고 단추가 없다. */
export const NoticeLineSummaryOnly: Story = {
  args: { notice: noticeOf({ full: null }) },
  play: async ({ canvasElement }) => {
    const line = within(canvasElement).getByRole("group", { name: "고지" });
    await expect(within(line).getByText(SUMMARY, { exact: false })).toBeVisible();
    await expect(within(line).queryByRole("button", { name: "고지 전문" })).toBeNull();
  },
};

/** 짧은 줄도 전문도 없으면 고지 줄이 없다. */
export const NoticeLineNone: Story = {
  args: { notice: noticeOf({ summary: null, full: null }) },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole("group", { name: "고지" })).toBeNull();
  },
};

/** 고지 줄 안에서 펼친 전문(기본). 줄의 글 아래로 문단마다 펼쳐진다(화면 디자인 mk-03). */
export const NoticeInlineOpen: Story = {
  args: { notice: noticeOf({ open: true }) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "고지 전문" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await expect(canvas.getByText("이름, 연락처, 주민등록번호", { exact: false })).toBeVisible();
  },
};

/**
 * 펼침을 누르는 대로 펼치고 접는다. 펼치면 전문이 보이고 단추가 펼쳤다고 알리며, 접으면 둘 다 돌아온다.
 */
export const NoticeInlineToggle: Story = {
  render: (args) => <Noticed {...args} />,
  args: { notice: noticeOf({}) },
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    const button = canvas.getByRole("button", { name: "고지 전문" });
    await expect(canvas.queryByRole("region", { name: "고지 전문" })).toBeNull();
    await userEvent.click(button);
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getByRole("region", { name: "고지 전문" })).toBeVisible();
    await userEvent.click(button);
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(canvas.queryByRole("region", { name: "고지 전문" })).toBeNull();
  },
};

/**
 * 전문이 4,000자가 넘는 펼침. 칸은 200px 까지만 자라고 안에서 스크롤하며, 키보드로도 스크롤할 수 있게 포커스를 받는다(axe 의
 * `scrollable-region-focusable`). 입력창은 화면 밖으로 밀려나지 않는다.
 */
export const NoticeInlineOpenLong: Story = {
  args: { notice: noticeOf({ full: LONG, open: true }) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(LONG.length).toBeGreaterThan(4_000);
    const region = canvas.getByRole("region", { name: "고지 전문" });
    await expect(region).toHaveAttribute("tabindex", "0");
    await expect(region).toHaveStyle({ maxHeight: "200px" });
    await expect(region.clientHeight).toBeLessThanOrEqual(200);
    await expect(region.scrollHeight).toBeGreaterThan(region.clientHeight);
    const frame = canvas.getByRole("main").parentElement;
    const box = canvas.getByRole("textbox", { name: "질문" }).getBoundingClientRect();
    await expect(box.bottom).toBeLessThanOrEqual(frame?.getBoundingClientRect().bottom ?? 0);
  },
};

/** 덮개로 보이기. "고지 전문"을 눌렀을 때 서는 덮개다(화면 디자인 ch-notice-2). 위쪽 띠가 남고 제목과 "닫기"가 선다. */
export const NoticeFullOverlay: Story = {
  args: { notice: noticeOf({ style: "overlay", open: true }), newConversationDisabled: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dialog = canvas.getByRole("dialog", { name: "고지 전문" });
    await expect(within(dialog).getByRole("heading", { name: "고지 전문" })).toBeVisible();
    await expect(within(dialog).getByRole("button", { name: "닫기" })).toBeVisible();
  },
};

/** 덮개로 보이기를 닫으면 덮개가 걷히고 포커스가 입력창으로 간다. */
export const NoticeFullOverlayClose: Story = {
  render: (args) => <Noticed {...args} />,
  args: { notice: noticeOf({ style: "overlay", open: true }) },
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "닫기" }));
    await expect(canvas.queryByRole("dialog")).toBeNull();
    await waitFor(async () => {
      await expect(canvas.getByRole("textbox", { name: "질문" })).toHaveFocus();
    });
  },
};

/** 대화 안의 카드로 보이기(화면 디자인 ch-notice-3). 대화 자리 끝에 테두리 카드가 선다. */
export const NoticeFullCard: Story = {
  args: { notice: noticeOf({ style: "card", open: true }) },
  play: async ({ canvasElement }) => {
    const card = within(canvasElement).getByRole("group", { name: "고지 전문" });
    await expect(
      within(card).getByText("이름, 연락처, 주민등록번호", { exact: false }),
    ).toBeVisible();
    await expect(within(card).getByRole("button", { name: "닫기" })).toBeVisible();
  },
};

/** 고지 확인 덮개(화면 디자인 mk-02). 전문과 "확인하고 질문하기"가 서고 입력창이 막히며, 위쪽 띠의 설정은 쓸 수 있다. */
export const NoticeGateOpen: Story = {
  args: {
    notice: noticeOf({ gate: { acknowledging: false, onAcknowledge: fn() } }),
    newConversationDisabled: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dialog = canvas.getByRole("dialog", { name: "질문하기 전에 읽어 주세요" });
    await expect(dialog).not.toHaveAttribute("aria-modal");
    await expect(within(dialog).getByRole("button", { name: "확인하고 질문하기" })).toBeVisible();
    await expect(canvas.getByRole("textbox", { name: "질문", hidden: true })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: "설정" }).closest("[inert]")).toBeNull();
  },
};

/** 기준 폭을 넘는 폭에서 다크 모드로 선 고지 확인 덮개. */
export const NoticeGateWideDark: Story = {
  parameters: { width: 400 },
  globals: { mode: "dark" },
  args: {
    modeSwitch: { dark: true, onChange: fn() },
    notice: noticeOf({ gate: { acknowledging: false, onAcknowledge: fn() } }),
    newConversationDisabled: true,
  },
};

/** "확인하고 질문하기"를 누른 뒤 답을 기다리는 덮개. 단추가 불러오는 중이고 누름을 무시한다. */
export const NoticeGateAcknowledging: Story = {
  args: {
    notice: noticeOf({ gate: { acknowledging: true, onAcknowledge: fn() } }),
    newConversationDisabled: true,
  },
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole("button", { name: "확인하고 질문하기" });
    await expect(button).toHaveAttribute("aria-busy", "true");
    button.click();
    await expect(args.notice.gate?.onAcknowledge).not.toHaveBeenCalled();
  },
};

/**
 * 전문이 4,000자가 넘는 고지 확인 덮개. 전문 칸만 스크롤하고(포커스를 받아 키보드로도 스크롤된다) 단추는 늘 화면 안에 있다.
 */
export const NoticeGateLong: Story = {
  args: {
    notice: noticeOf({ full: LONG, gate: { acknowledging: false, onAcknowledge: fn() } }),
    newConversationDisabled: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dialog = canvas.getByRole("dialog", { name: "질문하기 전에 읽어 주세요" });
    const region = within(dialog).getByRole("region", { name: "고지 전문" });
    await expect(region).toHaveAttribute("tabindex", "0");
    await expect(region.scrollHeight).toBeGreaterThan(region.clientHeight);
    const button = within(dialog).getByRole("button", { name: "확인하고 질문하기" });
    await expect(button.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      dialog.getBoundingClientRect().bottom,
    );
  },
};

/**
 * 고지 줄을 펼쳐 둔 채 고지 확인이 요구되면, 고지 확인이 먼저라 확인 덮개만 서고 덮인 자리의 줄은 접힌 채로 보인다
 * (덮인 자리는 `inert` 라 이름으로 찾을 때 `hidden` 을 켠다).
 */
export const NoticeGateBeatsFull: Story = {
  args: {
    notice: noticeOf({ open: true, gate: { acknowledging: false, onAcknowledge: fn() } }),
    newConversationDisabled: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("dialog")).toHaveLength(1);
    await expect(canvas.getByRole("dialog", { name: "질문하기 전에 읽어 주세요" })).toBeVisible();
    const toggle = canvas.getByRole("button", { name: "고지 전문", hidden: true });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
  },
};

/** 고지 확인 덮개가 열리면 포커스가 전문 칸으로 들어가고, 확인으로 닫으면 포커스가 입력창으로 간다. */
function Acknowledged(args: ComponentProps<typeof WidgetScreen>) {
  const [gate, setGate] = useState(true);
  return (
    <WidgetScreen
      {...args}
      notice={{
        ...args.notice,
        gate: gate
          ? {
              acknowledging: false,
              onAcknowledge: () => {
                setGate(false);
              },
            }
          : null,
      }}
    />
  );
}

export const NoticeGateAcknowledge: Story = {
  render: (args) => <Acknowledged {...args} />,
  args: { notice: noticeOf({}), newConversationDisabled: true },
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("region", { name: "고지 전문" })).toHaveFocus();
    await userEvent.click(canvas.getByRole("button", { name: "확인하고 질문하기" }));
    await expect(canvas.queryByRole("dialog")).toBeNull();
    await waitFor(async () => {
      await expect(canvas.getByRole("textbox", { name: "질문" })).toHaveFocus();
    });
  },
};

const LOCKED_LINE = { kind: "logged-out", button: null } as const;

const LOGOUT_URL = "https://shop.example.com/logout";

/** 이름 줄의 로그아웃 단추. 창 없이 부르는 사이트의 기본 모양이 `idle` 이다. */
function logoutButton(options: { window?: "idle" | "opened" | "blocked"; busy?: boolean } = {}) {
  const { window = "idle", busy = false } = options;
  return { url: LOGOUT_URL, window, busy, onPress: fn() };
}

/** 로그인한 사람. 위쪽 띠 아래의 줄에 형광 초록 점과 이름이 서고, 로그아웃 주소가 있으면 오른쪽에 "로그아웃"이 선다(`mk-04`). */
export const SignedIn: Story = {
  args: {
    login: {
      line: { kind: "signed-in", name: "김지수", logout: logoutButton() },
      gate: null,
      denial: null,
      onTouch: fn(),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const line = canvas.getByRole("group", { name: "로그인 상태" });
    await expect(within(line).getByText("김지수")).toBeVisible();
    await expect(within(line).getByRole("button", { name: "로그아웃" })).toBeEnabled();
    // 점은 꾸밈이라 화면 읽기 프로그램에 숨긴다.
    await expect(line.querySelector("[aria-hidden='true']")).not.toBeNull();
  },
};

/** 이름이 길면 이름이 한 줄 말줄임으로 줄고 "로그아웃"은 줄지 않는다(`mk-07`). */
export const SignedInLongName: Story = {
  args: {
    login: {
      line: {
        kind: "signed-in",
        name: "아주아주긴이름을가진사용자의이름이이렇게길게이어지는경우에도줄이한줄입니다@example.com",
        logout: logoutButton(),
      },
      gate: null,
      denial: null,
      onTouch: fn(),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const name = canvas.getByText(/^아주아주긴이름/);
    await expect(getComputedStyle(name).textOverflow).toBe("ellipsis");
    const line = canvas.getByRole("group", { name: "로그인 상태" });
    const button = within(line).getByRole("button", { name: "로그아웃" });
    // 단추의 글이 잘리지 않고 단추가 줄 안에 든다.
    await expect(button.scrollWidth).toBeLessThanOrEqual(button.clientWidth);
    await expect(button.getBoundingClientRect().right).toBeLessThanOrEqual(
      line.getBoundingClientRect().right,
    );
  },
};

/** 창 없이 부른 로그아웃 요청을 기다리는 동안. 단추가 불러오는 중이고 눌러도 아무 일이 없다. */
export const LogoutInProgress: Story = {
  args: {
    login: {
      line: { kind: "signed-in", name: "김지수", logout: logoutButton({ busy: true }) },
      gate: null,
      denial: null,
      onTouch: fn(),
    },
  },
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole("button", { name: "로그아웃" });
    await expect(button).toHaveAttribute("aria-busy", "true");
  },
};

/** 로그아웃되지 않았을 때. 이름 줄과 대화는 그대로이고 대화 끝에 위험 알림이 선다(`mk-10`). */
export const LogoutFailed: Story = {
  args: {
    login: {
      line: { kind: "signed-in", name: "김지수", logout: logoutButton() },
      gate: null,
      denial: null,
      logoutNote: "failed",
      onTouch: fn(),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const alert = canvas.getByRole("alert");
    await expect(within(alert).getByText("로그아웃하지 못했습니다.")).toBeVisible();
    await expect(
      within(alert).getByText("아직 로그인되어 있습니다. 잠시 뒤 다시 눌러 주세요."),
    ).toBeVisible();
    await expect(canvas.getByText("김지수")).toBeVisible();
  },
};

/** 답을 받지 못해 로그아웃됐는지 판정하지 못했을 때. 경고 알림이 서고 화면은 그대로다. */
export const LogoutUnreceived: Story = {
  args: {
    login: {
      line: { kind: "signed-in", name: "김지수", logout: logoutButton() },
      gate: null,
      denial: null,
      logoutNote: "unreceived",
      onTouch: fn(),
    },
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("로그인 정보를 받지 못했습니다.")).toBeVisible();
  },
};

/** 로그아웃 주소를 새 창으로 연 뒤. 줄 아래에 안내가 서고 단추는 다시 누를 수 있다. */
export const LogoutWindowOpened: Story = {
  args: {
    login: {
      line: { kind: "signed-in", name: "김지수", logout: logoutButton({ window: "opened" }) },
      gate: null,
      denial: null,
      onTouch: fn(),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText("새 창에서 로그아웃한 뒤 이 창으로 돌아와 주세요."),
    ).toBeVisible();
    await expect(canvas.getByRole("button", { name: "로그아웃" })).toBeEnabled();
  },
};

/** 브라우저가 새 창을 막았을 때. 로그아웃 페이지로 가는 링크가 새 탭으로 열린다. */
export const LogoutWindowBlocked: Story = {
  args: {
    login: {
      line: { kind: "signed-in", name: "김지수", logout: logoutButton({ window: "blocked" }) },
      gate: null,
      denial: null,
      onTouch: fn(),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/새 창을 열지 못했습니다\./)).toBeVisible();
    const link = canvas.getByRole("link", { name: "로그아웃 페이지 열기" });
    await expect(link).toHaveAttribute("href", LOGOUT_URL);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener");
  },
};

/** 이름이 없는 토큰이면 "로그인됨"을 쓴다. 다크에서도 점이 선다. */
export const SignedInWithoutNameDark: Story = {
  args: {
    login: { line: { kind: "signed-in", name: null }, gate: null, denial: null, onTouch: fn() },
  },
  globals: { mode: "dark" },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("로그인됨")).toBeVisible();
  },
};

/** 로그인하지 않아도 질문할 수 있는 사이트. 줄에 "로그인하지 않음"과 로그인 단추가 선다. */
export const LoggedOutOptional: Story = {
  args: {
    login: {
      line: { kind: "logged-out", button: loginButton() },
      gate: null,
      denial: null,
      onTouch: fn(),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("로그인하지 않음")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "로그인하고 질문하기" })).toBeEnabled();
  },
};

/** 새 창을 연 뒤. 줄 아래 폭 가득 안내가 서고 단추는 다시 누를 수 있다. */
export const LoggedOutWindowOpened: Story = {
  args: {
    login: {
      line: { kind: "logged-out", button: loginButton("opened") },
      gate: null,
      denial: null,
      onTouch: fn(),
    },
  },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText("새 창에서 로그인한 뒤 이 창으로 돌아와 주세요."),
    ).toBeVisible();
  },
};

/** 브라우저가 새 창을 막았을 때. 로그인 페이지로 가는 링크가 새 탭으로 열린다. */
export const LoggedOutWindowBlocked: Story = {
  args: {
    login: {
      line: { kind: "logged-out", button: loginButton("blocked") },
      gate: null,
      denial: null,
      onTouch: fn(),
    },
  },
  play: async ({ canvasElement }) => {
    const link = within(canvasElement).getByRole("link", { name: "로그인 페이지 열기" });
    await expect(link).toHaveAttribute("href", LOGIN_URL);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener");
  },
};

/** 로그인해야 질문할 수 있는 화면, 대화 안의 카드 모양. */
export const LockedCard: Story = {
  args: {
    login: {
      line: LOCKED_LINE,
      gate: { kind: "button", style: "card", button: loginButton() },
      denial: null,
      onTouch: fn(),
    },
    sendBlocked: true,
    newConversationDisabled: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByRole("textbox", { name: "질문" });
    await expect(input).toBeDisabled();
    await expect(input).toHaveAttribute("placeholder", "로그인한 뒤 질문할 수 있습니다");
    await expect(canvas.getByRole("button", { name: "새 대화" })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: "로그인하고 질문하기" })).toBeEnabled();
  },
};

/** 입력 자리를 로그인 단추로 바꾼 모양. */
export const LockedInputButtonWide: Story = {
  args: {
    login: {
      line: LOCKED_LINE,
      gate: { kind: "button", style: "input_button", button: loginButton("opened") },
      denial: null,
      onTouch: fn(),
    },
    sendBlocked: true,
    newConversationDisabled: true,
  },
  parameters: { width: 400 },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole("textbox", { name: "질문" })).toBeNull();
  },
};

/** 첫 화면 안내 안에 단추를 둔 모양. 사이트가 바꾼 단추 글자를 쓴다. */
export const LockedIntroButtonDark: Story = {
  args: {
    login: {
      line: LOCKED_LINE,
      gate: { kind: "button", style: "intro_button", button: loginButton("idle", "회원 로그인") },
      denial: null,
      onTouch: fn(),
    },
    sendBlocked: true,
    newConversationDisabled: true,
  },
  globals: { mode: "dark" },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("button", { name: "회원 로그인" })).toBeEnabled();
  },
};

/** 로그인 주소가 없는 사이트에서 로그인이 필요할 때. 단추 없이 안내만 선다. */
export const LockedWithoutUrl: Story = {
  args: {
    login: { line: null, gate: { kind: "no-url" }, denial: null, onTouch: fn() },
    sendBlocked: true,
    newConversationDisabled: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText("이 사이트에서 로그인한 뒤 이 창으로 돌아와 주세요."),
    ).toBeVisible();
    await expect(canvas.getByRole("textbox", { name: "질문" })).toBeDisabled();
  },
};

/** 거절당했지만 로그인하지 않고도 질문할 수 있다. 위쪽 띠 아래 줄에 단추가 서고 그 아래 대화 자리에 위험 알림이 서며 입력창은 열려 있다. */
export const DeniedAnonymous: Story = {
  args: {
    login: {
      line: { kind: "logged-out", button: loginButton() },
      gate: null,
      denial: "이 계정은 사용할 수 없습니다.",
      onTouch: fn(),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("이 계정은 사용할 수 없습니다.")).toBeVisible();
    await expect(canvas.getByRole("textbox", { name: "질문" })).toBeEnabled();
  },
};

/** 거절당했고 로그인해야 질문할 수 있는 사이트. 위험 알림 아래에 로그인 카드가 서고 입력창이 막힌다. */
export const DeniedLockedWideDark: Story = {
  args: {
    login: {
      line: LOCKED_LINE,
      gate: { kind: "button", style: "card", button: loginButton() },
      denial: "로그인이 거절되었습니다.",
      onTouch: fn(),
    },
    sendBlocked: true,
    newConversationDisabled: true,
  },
  parameters: { width: 400 },
  globals: { mode: "dark" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("로그인이 거절되었습니다.")).toBeVisible();
    await expect(canvas.getByRole("textbox", { name: "질문" })).toBeDisabled();
  },
};

const EXAMPLES = ["배송은 언제 와요?", "환불은 어떻게 하나요?", "주문을 취소하고 싶어요."];

function examplesOf(style: ExampleStyle, questions: readonly string[] = EXAMPLES): ExampleProps {
  return { questions, style, onAsk: fn() };
}

/** 첫 화면의 예시 질문(기본 모양인 세로 목록). 안내 아래에 이름 붙은 묶음 "예시 질문"이 서고 눈에 보이는 제목은 없다. */
export const ExamplesList: Story = {
  args: { examples: examplesOf("list") },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const group = canvas.getByRole("group", { name: "예시 질문" });
    await expect(within(group).getAllByRole("button")).toHaveLength(3);
    await expect(within(group).queryByRole("heading")).toBeNull();
  },
};

/** 알약 모양. 위젯 설정으로는 고를 수 없어 스토리가 속성으로 직접 준다. */
export const ExamplesPillsWide: Story = {
  args: { examples: examplesOf("pills") },
  parameters: { width: 400 },
  play: async ({ canvasElement }) => {
    const group = within(canvasElement).getByRole("group", { name: "예시 질문" });
    await expect(within(group).getAllByRole("button")).toHaveLength(3);
  },
};

/** 입력창 위의 띠 모양. 대화 자리 밖, 입력창 바로 위에 선다. 다크로 그려 본다. */
export const ExamplesBandDark: Story = {
  args: { examples: examplesOf("band") },
  parameters: { width: 400 },
  globals: { mode: "dark" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const group = canvas.getByRole("group", { name: "예시 질문" });
    await expect(canvas.getByRole("main")).not.toContainElement(group);
    const box = canvas.getByRole("textbox", { name: "질문" }).getBoundingClientRect();
    await expect(group.getBoundingClientRect().bottom).toBeLessThanOrEqual(box.top);
  },
};

function longQuestion(n: number): string {
  return `${String(n)}번째 ${"가나다라마바사아자차".repeat(10)}`.slice(0, 100);
}

const LONG_QUESTIONS = [1, 2, 3, 4].map(longQuestion);

/**
 * 100자짜리 질문 넷을 가장 좁은 폭에 그린다. 글은 단추 안에서 줄을 바꾸고(단추 밖으로 넘치지 않고), 넘치는 높이는 대화
 * 자리가 세로로 스크롤한다. 스크롤하는 칸이 키보드로 닿을 수 있어야 해서(axe `scrollable-region-focusable`) 안의 단추가
 * 포커스를 받는지를 axe 가 함께 본다.
 */
export const ExamplesLongFour: Story = {
  args: { examples: examplesOf("list", LONG_QUESTIONS) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const main = canvas.getByRole("main");
    await expect(LONG_QUESTIONS.every((question) => question.length === 100)).toBe(true);
    const group = canvas.getByRole("group", { name: "예시 질문" });
    for (const button of within(group).getAllByRole("button")) {
      // 공백 없이 이어진 100자도 단추 안에서 줄을 바꾼다.
      await expect(button).toHaveStyle({ overflowWrap: "anywhere" });
      await expect(button.scrollWidth).toBeLessThanOrEqual(button.clientWidth);
    }
    await expect(main.scrollHeight).toBeGreaterThan(main.clientHeight);
    await expect(main.scrollWidth).toBeLessThanOrEqual(main.clientWidth);
  },
};

/** 키보드로 누른다. 포커스를 받은 예시 질문에서 Enter 를 치면 그 글이 질문으로 나가고 입력창의 글은 건드리지 않는다. */
export const ExamplesAskByKeyboard: Story = {
  args: { examples: examplesOf("list"), draft: "쓰던 글" },
  play: async ({ canvasElement, args, userEvent }) => {
    const canvas = within(canvasElement);
    canvas.getByRole("button", { name: "환불은 어떻게 하나요?" }).focus();
    await userEvent.keyboard("{Enter}");
    await expect(args.examples.onAsk).toHaveBeenCalledTimes(1);
    await expect(args.examples.onAsk).toHaveBeenCalledWith("환불은 어떻게 하나요?");
    await expect(args.onSend).not.toHaveBeenCalled();
    await expect(args.onDraftChange).not.toHaveBeenCalled();
    await expect(canvas.getByRole("textbox", { name: "질문" })).toHaveValue("쓰던 글");
  },
};

/**
 * 대화가 한 번이라도 시작되었으면 예시 질문이 서지 않는다. 끝난 대화로 그려 보내기가 막힌 덕에 숨는 것이 아니라 "대화가 비어
 * 있어야 한다"는 규칙으로 숨는지 본다. 띠 모양으로 그리는 까닭은, 세로 목록은 대화가 있으면 안내 화면 자체가 그려지지 않아
 * 이 규칙이 없어도 같게 보이기 때문이다.
 */
export const ExamplesHiddenInConversation: Story = {
  args: {
    examples: examplesOf("band"),
    exchanges: [
      {
        id: 0,
        request: "배송은 언제 와요?",
        runId: "run_0",
        calling: [],
        steps: [],
        draft: null,
        draftNo: 0,
        outcome: { kind: "finished", output: "내일 도착합니다." },
      },
    ],
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole("group", { name: "예시 질문" })).toBeNull();
  },
};

/** 질문을 보낼 수 없는 때(로그인해야 하는 사이트의 로그인 전)에는 예시 질문이 서지 않는다. */
export const ExamplesHiddenWhenLocked: Story = {
  args: {
    examples: examplesOf("list"),
    login: {
      line: LOCKED_LINE,
      gate: { kind: "button", style: "card", button: loginButton() },
      denial: null,
      onTouch: fn(),
    },
    sendBlocked: true,
    newConversationDisabled: true,
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole("group", { name: "예시 질문" })).toBeNull();
  },
};

const CONTACT = "https://example.com/contact";
/** 화면 읽기 프로그램이 읽는 링크 이름. CSS 가 있으면 글 사이에 공백이 낀다(components/molecules/ContactLink.tsx 의 주석). */
const LINK_NAME = /^문의하기\s?\(새 탭에서 열림\)$/;

/** 문의 링크만 있는 줄. 입력창 아래 줄의 오른쪽 끝에 "문의하기"가 서고 새 탭으로 열린다고 읽힌다. */
export const ContactLinkAlone: Story = {
  args: { contactUrl: CONTACT },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const link = canvas.getByRole("link", { name: LINK_NAME });
    await expect(link).toHaveAttribute("href", CONTACT);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener");
    const row = link.parentElement;
    // 고지가 없는 줄이라 링크가 줄의 오른쪽 끝에 붙는다(줄의 오른쪽 안쪽 여백 16px 만 남는다).
    await expect(row).toHaveStyle({ justifyContent: "flex-end" });
    await expect(row?.getBoundingClientRect().right).toBeCloseTo(
      link.getBoundingClientRect().right + 16,
      0,
    );
    await expect(getComputedStyle(link).textDecorationLine).toBe("underline");
  },
};

/**
 * 고지 줄과 문의 링크가 한 줄에 서는 가장 좁은 폭. 글이 길어도 링크는 줄어들거나 줄을 바꾸지 않고 오른쪽 끝에 남으며, 링크는
 * 고지 묶음 밖이다.
 */
export const NoticeLineWithContact: Story = {
  args: { notice: noticeOf({}), contactUrl: CONTACT },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const group = canvas.getByRole("group", { name: "고지" });
    const link = canvas.getByRole("link", { name: LINK_NAME });
    await expect(group).not.toContainElement(link);
    const box = link.getBoundingClientRect();
    await expect(box.left).toBeGreaterThanOrEqual(group.getBoundingClientRect().right);
    await expect(box.height).toBeLessThan(40);
  },
};

// --- 만료 알림(widget-login-state 티켓 09, 디자인 `mk-08`과 `ch-expiry-1~3`) ---

type ExpiryOptions = {
  readonly style: "card" | "overlay" | "banner";
  readonly login?: ReturnType<typeof loginButton> | null;
  readonly anonymous?: { readonly busy: boolean; readonly onPress: () => void } | null;
};

/** 만료 알림이 선 로그인 상태. 로그인 주소가 있는 사이트가 기본이다. */
function expiredLogin({
  style,
  login = loginButton("idle", "다시 로그인"),
  anonymous = null,
}: ExpiryOptions): LoginView {
  return {
    line: null,
    gate: null,
    denial: null,
    onTouch: fn(),
    expiry: { style, login, anonymous },
  };
}

const RETURNED_QUESTION = "1,284 더하기 3,716은?";
const EXPIRY_FIRST = "다시 로그인하면 이 대화를 이어 갈 수 있습니다.";
const EXPIRY_KEPT = "적어 둔 질문은 입력창에 남아 있습니다.";

/** 카드, 되돌린 질문이 있을 때. 지난 대화 아래에 카드가 서고 둘째 문장이 보이며 입력창에 글이 남는다. 보내기만 막힌다. */
export const ExpiryCardKept: Story = {
  args: {
    login: expiredLogin({ style: "card" }),
    exchanges: [FINISHED_EXCHANGE],
    draft: RETURNED_QUESTION,
    sendBlocked: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const card = canvas.getByRole("group", { name: "로그인 시간 만료" });
    await expect(within(card).getByText(`${EXPIRY_FIRST} ${EXPIRY_KEPT}`)).toBeVisible();
    await expect(within(card).getByRole("button", { name: "다시 로그인" })).toBeVisible();
    await expect(canvas.getByRole("textbox", { name: "질문" })).toHaveValue(RETURNED_QUESTION);
    await expect(canvas.getByRole("textbox", { name: "질문" })).toBeEnabled();
    await expect(canvas.getByRole("button", { name: "보내기" })).toBeDisabled();
    await expect(canvas.getByText("어제 주문한 우산 배송 어디쯤이에요?")).toBeVisible();
  },
};

/** 카드, 되돌린 질문이 없을 때. 둘째 문장이 없다. 다크로 그려 본다. */
export const ExpiryCardEmptyDark: Story = {
  args: {
    login: expiredLogin({ style: "card" }),
    exchanges: [FINISHED_EXCHANGE],
    sendBlocked: true,
  },
  globals: { mode: "dark" },
  play: async ({ canvasElement }) => {
    const card = within(canvasElement).getByRole("group", { name: "로그인 시간 만료" });
    await expect(within(card).getByText(EXPIRY_FIRST)).toBeVisible();
    await expect(within(card).queryByText(EXPIRY_KEPT, { exact: false })).toBeNull();
  },
};

/** 덮는 상자, 되돌린 질문이 있을 때. 덮개가 대화와 입력창을 덮고 단추는 주 "다시 로그인"이 먼저다. */
export const ExpiryOverlayKept: Story = {
  args: {
    login: expiredLogin({ style: "overlay" }),
    exchanges: [FINISHED_EXCHANGE],
    draft: RETURNED_QUESTION,
    sendBlocked: true,
  },
  play: async ({ canvasElement }) => {
    const dialog = within(canvasElement).getByRole("dialog", { name: "로그인 시간이 끝났습니다" });
    await expect(within(dialog).getByText(`${EXPIRY_FIRST} ${EXPIRY_KEPT}`)).toBeVisible();
    await expect(within(dialog).getByRole("button", { name: "다시 로그인" })).toBeVisible();
  },
};

/** 덮는 상자, 되돌린 질문이 없을 때. */
export const ExpiryOverlayEmpty: Story = {
  args: {
    login: expiredLogin({ style: "overlay" }),
    exchanges: [FINISHED_EXCHANGE],
    sendBlocked: true,
  },
  parameters: { width: 400 },
  play: async ({ canvasElement }) => {
    const dialog = within(canvasElement).getByRole("dialog", { name: "로그인 시간이 끝났습니다" });
    await expect(within(dialog).getByText(EXPIRY_FIRST)).toBeVisible();
  },
};

/** 띠, 되돌린 질문이 있을 때. 입력창 위에 서고 제목에 마침표가 붙으며 둘째 문장이 없다. */
export const ExpiryBannerKept: Story = {
  args: {
    login: expiredLogin({ style: "banner" }),
    exchanges: [FINISHED_EXCHANGE],
    draft: RETURNED_QUESTION,
    sendBlocked: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("로그인 시간이 끝났습니다.")).toBeVisible();
    await expect(canvas.getByText("다시 로그인하면 이 대화를 이어 갑니다.")).toBeVisible();
    await expect(canvas.queryByText(EXPIRY_KEPT, { exact: false })).toBeNull();
    await expect(canvas.getByRole("textbox", { name: "질문" })).toHaveValue(RETURNED_QUESTION);
  },
};

/** 띠, 되돌린 질문이 없을 때. 다크, 기준 폭을 넘는 폭이다. */
export const ExpiryBannerEmptyWideDark: Story = {
  args: {
    login: expiredLogin({ style: "banner" }),
    exchanges: [FINISHED_EXCHANGE],
    sendBlocked: true,
  },
  parameters: { width: 400 },
  globals: { mode: "dark" },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("로그인 시간이 끝났습니다.")).toBeVisible();
  },
};

/** 사이트가 익명 계속을 허락한 만료. 보조 "로그인 없이 계속"이 먼저, 주 "다시 로그인"이 나중이고 단추 아래에 흐린 안내가 선다. */
export const ExpiryAnonymous: Story = {
  args: {
    login: expiredLogin({ style: "card", anonymous: { busy: false, onPress: fn() } }),
    exchanges: [FINISHED_EXCHANGE],
    draft: RETURNED_QUESTION,
    sendBlocked: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const card = canvas.getByRole("group", { name: "로그인 시간 만료" });
    const buttons = within(card).getAllByRole("button");
    await expect(buttons.map((button) => button.textContent)).toEqual([
      "로그인 없이 계속",
      "다시 로그인",
    ]);
    await expect(
      within(card).getByText("로그인 없이 계속하면 새 대화로 시작합니다."),
    ).toBeVisible();
  },
};

/** "로그인 없이 계속"의 답을 기다리는 중. 단추가 불러오는 중이 된다. */
export const ExpiryAnonymousBusy: Story = {
  args: {
    login: expiredLogin({ style: "card", anonymous: { busy: true, onPress: fn() } }),
    exchanges: [FINISHED_EXCHANGE],
    sendBlocked: true,
  },
  play: async ({ canvasElement }) => {
    const card = within(canvasElement).getByRole("group", { name: "로그인 시간 만료" });
    await expect(within(card).getByRole("button", { name: "로그인 없이 계속" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
  },
};

/** 로그인 주소가 없는 만료. "다시 로그인"이 없고 이 사이트에서 로그인하라는 글이 선다. */
export const ExpiryWithoutLoginUrl: Story = {
  args: {
    login: expiredLogin({ style: "card", login: null }),
    exchanges: [FINISHED_EXCHANGE],
    sendBlocked: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const card = canvas.getByRole("group", { name: "로그인 시간 만료" });
    await expect(
      within(card).getByText("이 사이트에서 다시 로그인한 뒤 이 창으로 돌아와 주세요."),
    ).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "다시 로그인" })).toBeNull();
  },
};

/**
 * 입력창 위의 띠 차례. 위에서부터 예시 질문의 띠, 만료 알림의 띠, 지금의 띠(끊김을 잇는 중)가 한 화면에 서고, 지금의 띠가
 * 입력창 바로 위에 남는다. 질문을 보낼 수 있는 화면으로 그려 예시 질문이 선다.
 */
export const BandOrder: Story = {
  args: {
    login: expiredLogin({ style: "banner" }),
    examples: examplesOf("band"),
    reconnect: { kind: "cut" },
  },
  parameters: { width: 400 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const examples = canvas.getByRole("group", { name: "예시 질문" });
    const expiry = canvas.getByText("로그인 시간이 끝났습니다.");
    const box = canvas.getByRole("textbox", { name: "질문" });
    await expect(examples.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      expiry.getBoundingClientRect().top,
    );
    await expect(expiry.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      box.getBoundingClientRect().top,
    );
  },
};

/** 로그인 모드 사이트의 로그인 전(`mk-05`·`sa-04`). 고지 줄이 없고 문의 링크만 입력창 아래 줄의 오른쪽 끝에 혼자 선다. 예시 질문도 없다. */
export const LoginModeBeforeLogin: Story = {
  args: {
    login: {
      line: LOCKED_LINE,
      gate: { kind: "button", style: "card", button: loginButton() },
      denial: null,
      onTouch: fn(),
    },
    notice: noticeOf({}),
    examples: examplesOf("list"),
    contactUrl: CONTACT,
    sendBlocked: true,
    newConversationDisabled: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("group", { name: "고지" })).toBeNull();
    await expect(canvas.getByRole("link", { name: LINK_NAME })).toBeVisible();
    await expect(canvas.queryByRole("group", { name: "예시 질문" })).toBeNull();
  },
};

/** 로그인한 뒤의 첫 화면(`sa-03`). 이름 줄 아래에 예시 질문이 서고, 고지 줄의 오른쪽 끝에 문의 링크가 선다. */
export const AfterLoginFirstScreen: Story = {
  args: {
    login: {
      line: { kind: "signed-in", name: "김지수", logout: logoutButton() },
      gate: null,
      denial: null,
      onTouch: fn(),
    },
    notice: noticeOf({}),
    examples: examplesOf("list"),
    contactUrl: CONTACT,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("group", { name: "예시 질문" })).toBeVisible();
    await expect(canvas.getByRole("group", { name: "고지" })).toBeVisible();
    await expect(canvas.getByRole("link", { name: LINK_NAME })).toBeVisible();
  },
};

/** 로그인한 뒤 고지를 확인하기 전(`mk-05`). 덮개 위에도 이름 줄이 서고 덮개 아래 입력창은 막힌다. */
export const SignedInBeforeNoticeAck: Story = {
  args: {
    login: {
      line: { kind: "signed-in", name: "김지수", logout: logoutButton() },
      gate: null,
      denial: null,
      onTouch: fn(),
    },
    notice: noticeOf({ gate: { acknowledging: false, onAcknowledge: fn() } }),
    sendBlocked: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("김지수")).toBeVisible();
    await expect(canvas.getByRole("dialog")).toBeVisible();
  },
};

// --- URL 방식의 창(widget-login-state 티켓 11, 화면 디자인 mk-11a·mk-11b·sa-07) -------------------------------------------

const NO_OPENER_SENTENCE = "이 창을 연 페이지에서 다시 열어 주세요.";

/**
 * 연 페이지가 닫힌 뒤(화면 디자인 mk-11a 의 첫째). 이름 줄은 앞서 받은 답대로 남고 줄의 "로그아웃"은 쓸 수 없다. 대화는 그대로이고
 * 끝에 경고 알림이 서며, 입력창은 막히고 안내 문구가 바뀐다.
 */
export const NoOpenerAfterClosed: Story = {
  parameters: { width: 420 },
  args: {
    shape: "window",
    login: {
      line: { kind: "signed-in", name: "김지수", logout: logoutButton(), frozen: true },
      gate: null,
      denial: null,
      noOpener: true,
      onTouch: fn(),
    },
    exchanges: [FINISHED_EXCHANGE],
    sendBlocked: true,
    newConversationDisabled: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(NO_OPENER_SENTENCE)).toBeVisible();
    await expect(canvas.getByText("김지수")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "로그아웃" })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: "새 대화" })).toBeDisabled();
    const input = canvas.getByRole("textbox", { name: "질문" });
    await expect(input).toBeDisabled();
    await expect(input).toHaveAttribute("placeholder", "이 창에서는 더 질문할 수 없습니다");
    // 이미 나눈 대화는 지워지지 않는다.
    await expect(canvas.getByText("어제 주문한 우산 배송 어디쯤이에요?")).toBeVisible();
  },
};

/** 주소창으로 직접 연 화면(화면 디자인 mk-11a 의 둘째). 받은 답이 없어 "로그인하지 않음"과 쓸 수 없는 로그인 단추가 선다. */
export const NoOpenerOpenedDirectly: Story = {
  parameters: { width: 420 },
  args: {
    shape: "window",
    login: {
      line: { kind: "logged-out", button: loginButton(), frozen: true },
      gate: null,
      denial: null,
      noOpener: true,
      onTouch: fn(),
    },
    sendBlocked: true,
    newConversationDisabled: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(NO_OPENER_SENTENCE)).toBeVisible();
    await expect(canvas.getByText("로그인하지 않음")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "로그인하고 질문하기" })).toBeDisabled();
    await expect(canvas.getByRole("textbox", { name: "질문" })).toBeDisabled();
  },
};

/**
 * 넓은 창(화면 디자인 mk-11b). 창 전체가 위젯이라 폭 480px 가운데 열로 서고 그림자와 둥근 모서리 없이 양옆 경계선만 둔다.
 * 열 바깥은 위젯의 바탕이다.
 */
export const WindowWide: Story = {
  parameters: { width: 1100 },
  args: {
    shape: "window",
    login: {
      line: { kind: "signed-in", name: "김지수", logout: logoutButton() },
      gate: null,
      denial: null,
      onTouch: fn(),
    },
    exchanges: [FINISHED_EXCHANGE],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const column = canvasElement.querySelector(".window-column");
    await expect(column).not.toBeNull();
    await expect(column?.getBoundingClientRect().width).toBe(480);
    const style = column === null ? null : getComputedStyle(column);
    await expect(style?.borderInlineStartWidth).toBe("1px");
    await expect(style?.borderInlineEndWidth).toBe("1px");
    await expect(canvas.getByText("김지수")).toBeVisible();
  },
};

/**
 * URL 방식 창의 로그인 뒤 첫 화면(화면 디자인 sa-07). 예시 질문과 문의 링크를 둘 다 고른 사이트라 안내 아래에 예시 질문이,
 * 입력창 아래 줄에 문의 링크가 선다. 열이 창 폭을 채우고(420px는 열의 폭 480px 이하) 양옆 경계선은 서지 않는다.
 */
export const WindowFirstScreen: Story = {
  parameters: { width: 420 },
  args: {
    shape: "window",
    login: {
      line: { kind: "signed-in", name: "김지수", logout: logoutButton() },
      gate: null,
      denial: null,
      onTouch: fn(),
    },
    examples: examplesOf("list"),
    contactUrl: CONTACT,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("김지수")).toBeVisible();
    const group = canvas.getByRole("group", { name: "예시 질문" });
    await expect(within(group).getAllByRole("button")).toHaveLength(EXAMPLES.length);
    await expect(canvas.getByRole("link", { name: LINK_NAME })).toHaveAttribute("href", CONTACT);
    await expect(canvas.getByRole("textbox", { name: "질문" })).toBeEnabled();
    const column = canvasElement.querySelector(".window-column");
    await expect(column?.getBoundingClientRect().width).toBe(420);
  },
};

/** 좁은 창. 열이 창 폭을 채우고 양옆 경계선이 서지 않는다. */
export const WindowNarrow: Story = {
  args: {
    shape: "window",
    login: {
      line: { kind: "signed-in", name: "김지수", logout: logoutButton() },
      gate: null,
      denial: null,
      onTouch: fn(),
    },
    exchanges: [FINISHED_EXCHANGE],
  },
  play: async ({ canvasElement }) => {
    const column = canvasElement.querySelector(".window-column");
    await expect(column?.getBoundingClientRect().width).toBe(320);
    const style = column === null ? null : getComputedStyle(column);
    await expect(style?.borderInlineStartWidth).toBe("0px");
  },
};
