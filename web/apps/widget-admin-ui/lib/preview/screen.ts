// 양식의 값과 "보는 상태"를 위젯의 화면 부품(`@agent-os/widget-ui` 의 `WidgetScreen`)이 받는 입력으로 옮긴다(portal-admin 티켓 11,
// 명세 "미리보기"). 순수 함수라 화면 없이 시험한다. 서버에 묻지 않는다. 처리기는 모두 아무 일도 하지 않는다.
//
// 미리보기와 실제 위젯이 다른 것은 입력뿐이다. 실제 위젯(`web/apps/widget/components/pages/ConnectedWidget.tsx`)은 위젯 설정을 받아
// 오고 사이트에 토큰을 물어 상태를 정한다. 여기서는 양식의 값을 위젯 설정으로 쓰고, 운영자가 고른 보는 상태가 견본 입력을 정한다.
// 상태마다 어떤 입력을 주는지는 ConnectedWidget 이 같은 상태에서 만드는 값을 그대로 따른다.
//
// - 양식의 값은 서버가 위젯에 내주는 답(`schema_version` 1)과 같은 꼴로 만들어 위젯이 쓰는 읽기(`readWidgetSettings`)를 지나게 한다.
//   빈 글과 공백만 든 글이 없는 것이 되고, 형식이 틀린 주소는 없는 것으로 그려지며, 목록 밖의 값은 기본값이 된다. 위젯이 그리는
//   것과 같은 규칙이라 미리보기가 그것을 따로 흉내 내지 않는다.
// - 값마다 위젯 설정, 기본값의 차례다(임베드 속성은 없다). 위젯의 이름은 위젯 설정의 이름, 에이전트 이름의 차례이고 둘 다 비면
//   빈 이름이다.
// - 보는 상태는 늘 일곱이다. 로그인 주소가 비어 있거나 고지 전문이 비어 있어 실제 위젯이 그 상태에서 그릴 것이 줄어도 미리보기는
//   실제 위젯이 그 입력에서 그리는 그대로 그린다. 상태를 숨기거나 따로 안내하지 않는다.
// - 견본 대화와 견본 이름은 위젯 관리 화면이 든 정해진 값이고 운영자가 바꾸지 못한다. 글은 완성 화면 `mk-preview-states.dc.html` 의
//   것이다.

import { DEFAULT_THEME, type ThemeKey } from "@agent-os/ui";
import {
  DEFAULT_LOGIN_LABEL,
  DEFAULT_PLACEHOLDER,
  EXPIRED_LOGIN_LABEL,
  noticeGateProblem,
  readWidgetSettings,
  selectExamples,
  type Exchange,
  type LoginView,
  type WidgetScreenProps,
  type WidgetSettings,
} from "@agent-os/widget-ui";
import type { SiteForm } from "../site-form/form";

/** 보는 상태. 늘 일곱이고 이 차례로 고른다. */
export const PREVIEW_STATES = [
  { key: "first", label: "첫 화면" },
  { key: "conversation", label: "대화가 한 번 오간 뒤" },
  { key: "logged-out", label: "로그인 전" },
  { key: "signed-in", label: "로그인한 뒤" },
  { key: "notice-gate", label: "고지 확인 전" },
  { key: "notice-open", label: "고지 전문을 연 뒤" },
  { key: "expired", label: "로그인 시간이 끝남" },
] as const;

export type PreviewStateKey = (typeof PREVIEW_STATES)[number]["key"];

/**
 * 화면 부품이 받는 요청 글자 수 상한. 위젯이 예시 질문을 거르는 상한(100)과 같은 수라, 양식이 받는 예시 질문(한 줄 100자까지)이
 * 미리보기에서 모두 보인다. 실제 위젯은 Agent OS 의 상한이 100 보다 작으면 그보다 긴 예시 질문을 숨긴다.
 */
export const PREVIEW_REQUEST_CHARS = 100;

/** 로그인한 뒤의 줄에 보이는 견본 이름. */
export const SAMPLE_NAME = "김하늘";

/** 대화가 한 번 오간 뒤의 견본 대화. 질문 하나, 도구 줄 하나, 출력 하나다. */
export const SAMPLE_EXCHANGES: readonly Exchange[] = [
  {
    id: 1,
    request: "주문한 상품은 언제 오나요?",
    runId: "preview",
    calling: [],
    steps: [{ kind: "tool", tool: "주문 조회", state: "ok" }],
    draft: null,
    draftNo: 0,
    outcome: {
      kind: "finished",
      output: "주문 번호를 알려 주시면 배송 상태를 찾아 드릴게요.",
    },
  },
];

/** 위젯의 이름도 에이전트도 비었을 때 머리에 흐리게 보이는 안내 글. 등록 화면의 그림(`mk-site-new.dc.html`)의 제안 그대로다. */
const HEADING_PLACEHOLDER = "위젯의 이름";

/** 로그인 시간이 끝남에서 입력창에 남아 있는 견본 글. */
const SAMPLE_DRAFT = "주문 번호는 A-1042예요.";

/** 고지 확인을 세울 수 있는지 볼 때 넘기는 사이트 이름. 있는지 없는지만 보므로 값은 상관없다. */
const SAMPLE_SITE_NAME = "preview";

/** 서버가 위젯에 내주는 답의 판. */
const SCHEMA_VERSION = 1;

const noop = (): void => undefined;

/** 위젯이 위젯 설정을 읽는 길(`readWidgetSettings`)로 양식의 값을 읽는다. 빈 글은 `null` 이다. */
export function previewSettingsOf(form: SiteForm): WidgetSettings {
  const reading = readWidgetSettings({
    schema_version: SCHEMA_VERSION,
    agent: form.agent,
    heading: form.heading,
    intro: form.intro,
    theme: form.theme,
    mode: form.mode === "device" ? null : form.mode,
    placeholder: form.placeholder,
    notice_summary: form.notice_summary,
    notice_full: form.notice_full,
    login_url: form.login_url,
    login_label: form.login_label,
    logout_url: form.logout_url,
    logout_method: form.logout_method,
    expiry_notice_style: form.expiry_notice_style,
    tab_title: form.tab_title,
    contact_url: form.contact_url,
    example_questions: form.example_questions,
    hide_mode_switch: form.hide_mode_switch,
    login_prompt_style: form.login_prompt_style,
    notice_full_style: form.notice_full_style,
    example_questions_style: form.example_questions_style,
  });
  if (reading.kind !== "ok") {
    // 칸의 꼴은 양식의 타입이 지킨다. 여기 닿으면 위젯 설정의 읽기와 이 함수가 어긋난 것이다.
    throw new Error(`미리보기가 만든 위젯 설정을 읽지 못했다: ${reading.reason}`);
  }
  return reading.settings;
}

/** 위젯을 감싼 요소에 달 색 테마. 위젯 설정의 테마이고 없으면 기본 테마다. */
export function previewThemeOf(form: SiteForm): ThemeKey {
  return previewSettingsOf(form).theme ?? DEFAULT_THEME;
}

/** 운영자가 고른 것. 보는 상태와 밝기 단추의 위치다. */
export interface PreviewChoice {
  readonly state: PreviewStateKey;
  /** 미리보기의 위젯이 어둡게 그려진다. */
  readonly dark: boolean;
}

/**
 * 로그인에 관한 입력(줄, 안내, 만료 알림)을 짓는다. 상태마다 어떤 입력을 주는지는 `ConnectedWidget` 이 같은 상태에서 만드는 값을
 * 그대로 따른다. 로그인 시간이 끝남에는 줄을 세우지 않는다. 실제 위젯이 만료 알림이 서는 동안 줄을 그리지 않기 때문이다.
 */
function loginViewOf(settings: WidgetSettings, state: PreviewStateKey): LoginView {
  const loginButton =
    settings.loginUrl === null
      ? null
      : {
          label: settings.loginLabel ?? DEFAULT_LOGIN_LABEL,
          url: settings.loginUrl,
          window: "idle" as const,
          onPress: noop,
        };

  let line: LoginView["line"] = null;
  if (state === "signed-in") {
    line = {
      kind: "signed-in",
      name: SAMPLE_NAME,
      logout:
        settings.logoutUrl === null
          ? null
          : { url: settings.logoutUrl, window: "idle", busy: false, onPress: noop },
    };
  } else if (loginButton !== null && state !== "expired") {
    // 질문이 막힌 화면은 단추를 안내(카드 등) 쪽에 두므로 줄에는 글만 선다.
    line = { kind: "logged-out", button: state === "logged-out" ? null : loginButton };
  }

  let gate: LoginView["gate"] = null;
  if (state === "logged-out") {
    gate =
      loginButton === null
        ? { kind: "no-url" }
        : { kind: "button", style: settings.loginPromptStyle, button: loginButton };
  }

  const expiry: LoginView["expiry"] =
    state === "expired"
      ? {
          style: settings.expiryNoticeStyle,
          login:
            settings.loginUrl === null
              ? null
              : {
                  label: EXPIRED_LOGIN_LABEL,
                  url: settings.loginUrl,
                  window: "idle",
                  onPress: noop,
                },
          anonymous: null,
        }
      : null;

  return { line, gate, denial: null, expiry, onTouch: noop };
}

/**
 * 양식의 값과 운영자가 고른 것으로 위젯의 화면 부품이 받는 입력을 짓는다. `dark` 는 위젯 위쪽 띠의 설정 메뉴에 드는 다크 모드
 * 스위치의 처음 상태이고, 위젯을 어둡게 그리는 것은 감싼 요소의 `data-mode` 가 한다.
 */
export function previewScreenOf(form: SiteForm, choice: PreviewChoice): WidgetScreenProps {
  const { state, dark } = choice;
  const settings = previewSettingsOf(form);

  // 고지 확인을 요구받았는데 보일 전문이 없으면 실제 위젯은 덮개를 세우지 못하고 설정이 올바르지 않은 화면을 그린다.
  const gating = state === "notice-gate";
  const gateless = gating && noticeGateProblem(SAMPLE_SITE_NAME, settings.noticeFull) !== null;

  const shown = state === "conversation" || state === "expired";

  // 설정이 올바르지 않은 화면에서는 실제 위젯이 줄도 세우지 않는다(`ConnectedWidget` 은 줄을 준비가 끝난 때만 짓는다).
  const login = loginViewOf(settings, state);

  const heading = settings.heading ?? settings.agent ?? "";

  return {
    login: gateless ? { ...login, line: null } : login,
    heading,
    // 이름도 에이전트도 없으면 머리가 비어 보이지 않게 흐린 안내 글을 둔다. 실제 위젯은 그때 제목을 그리지 않는다.
    headingPlaceholder: heading === "" ? HEADING_PLACEHOLDER : undefined,
    modeSwitch: settings.hideModeSwitch ? null : { dark, onChange: noop },
    notice: {
      summary: settings.noticeSummary,
      full: settings.noticeFull,
      style: settings.noticeFullStyle,
      open: state === "notice-open" && settings.noticeFull !== null,
      onOpenChange: noop,
      gate: gating && !gateless ? { acknowledging: false, onAcknowledge: noop } : null,
    },
    examples: {
      questions: selectExamples(settings.exampleQuestions, PREVIEW_REQUEST_CHARS).shown,
      style: settings.exampleQuestionsStyle,
      onAsk: noop,
    },
    contactUrl: settings.contactUrl,
    intro: settings.intro,
    placeholder: settings.placeholder ?? DEFAULT_PLACEHOLDER,
    misconfigured: gateless,
    received: "ready",
    onRetryReceived: noop,
    exchanges: shown ? SAMPLE_EXCHANGES : [],
    restarted: false,
    announcements: [],
    sendBlocked: state === "logged-out" || state === "expired",
    wait: null,
    invalid: false,
    paused: false,
    onDecide: noop,
    newConversationDisabled: state === "logged-out",
    draft: state === "expired" ? SAMPLE_DRAFT : "",
    onDraftChange: noop,
    onSend: noop,
    onRetry: noop,
    onNewConversation: noop,
    requestChars: PREVIEW_REQUEST_CHARS,
    restore: "ready",
    reconnect: null,
  };
}
