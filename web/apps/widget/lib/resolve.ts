// 임베드 속성과 위젯 설정과 기본값을 합쳐 화면이 쓸 값을 고른다(widget-login-state 명세 "위젯 설정의 항목과 앞서는 차례").
// 값마다 임베드 속성, 위젯 설정, 기본값의 차례로 앞선다. 위젯 설정의 항목 가운데 임베드 속성이 있는 것은 `agent`, `heading`,
// `intro`, `theme`, `mode` 다섯뿐이고 나머지 항목에는 임베드 속성을 더하지 않는다(속성 `site` 는 어느 항목의 값도 아니고
// 위젯 설정을 고르는 이름이다).
//
// - 위젯 설정이 null 이면 아직 받지 못했거나(받는 중) `site` 가 없어 받지 않은 것이다. 이때는 임베드 속성과 기본값만 쓴다.
// - 에이전트는 임베드 속성이 있으면(패턴 밖이어도) 그것만 쓴다. 속성이 없을 때만 위젯 설정의 에이전트를 보고, 그때 패턴
//   검사(`AGENT_PATTERN`)를 한다. 없거나 패턴 밖이면 에이전트가 없는 것이라 위젯은 "위젯 설정이 올바르지 않습니다."를 보인다.
// - 에이전트를 아직 정할 수 없는 때가 있다. `site` 가 있고 에이전트 속성이 없는데 위젯 설정을 받지 못한 때다. 그때는
//   `agentDecided` 가 거짓이라 화면이 설정이 틀렸다고 말하지 않고 받는 중의 틀을 그린다.
// - 밝기는 사람이 고른 값, 임베드 속성 `mode`, 위젯 설정의 처음 밝기, 기기의 설정(null) 차례다. 속성 `mode` 는 고정하는 값이
//   아니라 처음 값이다. 위젯 설정이 스위치를 숨겼으면(`hideModeSwitch`) 사람이 고른 값을 읽지도 쓰지도 않으므로 이 차례에서
//   빼고 나머지 셋으로 고정한다. 숨기는지는 위젯 설정을 받아야 알 수 있어(`modeSwitch` 가 `pending`), 받는 쪽은 그 전에는 저장된
//   값을 읽지 않는다. `site` 가 없으면 받을 위젯 설정이 없어 스위치는 늘 보이고 바로 안다.

import { DEFAULT_THEME, type Mode, type ThemeKey } from "@agent-os/ui";
import { AGENT_PATTERN, type Embed } from "./embed";
import { DEFAULT_LOGIN_LABEL } from "./login";
import { DEFAULT_EXAMPLE_STYLE, type ExampleStyle } from "./examples";
import {
  DEFAULT_NOTICE_FULL_STYLE,
  type ExpiryNoticeStyle,
  type LoginPromptStyle,
  type LogoutMethod,
  type NoticeFullStyle,
  type WidgetSettings,
} from "./widgetSettings";

/** 입력창 안내 문구의 기본값. 임베드 속성도 위젯 설정도 주지 않았을 때다. */
export const DEFAULT_PLACEHOLDER = "무엇을 도와드릴까요?";

export type ModeSwitchState = "shown" | "hidden" | "pending";

/** 위젯 설정을 받았으면 그것이 정하고, 받지 못했으면 `site` 가 없을 때만 바로 안다(받을 위젯 설정이 없어 늘 보인다). */
export function modeSwitchOf(embed: Embed, settings: WidgetSettings | null): ModeSwitchState {
  if (settings !== null) {
    return settings.hideModeSwitch ? "hidden" : "shown";
  }
  return embed.site === null ? "shown" : "pending";
}

export interface Resolved {
  /** null 이면 쓸 수 있는 에이전트가 없다. `agentDecided` 가 거짓이면 아직 정할 수 없는 것이다. */
  readonly agent: string | null;
  /** 에이전트가 있는지 없는지 정해졌다. */
  readonly agentDecided: boolean;
  /** 위쪽 띠의 이름. 에이전트가 없으면 빈 값이다. 설정이 잘못된 화면의 띠에 틀린 이름을 보이지 않는다. */
  readonly heading: string;
  /** URL 방식 창의 문서 제목. 위젯 설정만 준다(임베드 속성이 없다). 없으면 위젯의 이름(`heading`)이다. */
  readonly tabTitle: string | null;
  /** 첫 화면의 할 수 있는 일 한 줄. null 이면 그 줄을 그리지 않는다. */
  readonly intro: string | null;
  readonly theme: ThemeKey;
  /** 그릴 밝기. null 이면 기기의 설정을 따른다. */
  readonly mode: Mode | null;
  /**
   * 밝기 스위치. `shown` 은 보인다. `hidden` 은 위젯 설정이 숨겼다(설정 단추를 그리지 않고 사람이 고른 값을 읽지도 쓰지도
   * 않는다). `pending` 은 위젯 설정을 받아야 알 수 있다(정해지기 전에는 저장된 밝기를 읽지 않고 설정 단추도 그리지 않는다).
   */
  readonly modeSwitch: ModeSwitchState;
  readonly placeholder: string;
  /** 입력창 아래 고지 줄의 짧은 글. null 이면 그 글을 그리지 않는다. 위젯 설정만 준다(임베드 속성이 없다). */
  readonly noticeSummary: string | null;
  /** 고지 전문. null 이면 고지 줄의 "고지 전문" 단추도, 고지 확인 덮개의 글도 없다. */
  readonly noticeFull: string | null;
  /** 고지 전문을 보이는 법. */
  readonly noticeFullStyle: NoticeFullStyle;
  /** 예시 질문. 위젯 설정이 준 그대로이고 거르는 것은 부르는 쪽이 한다(lib/examples.ts). 없으면 빈 목록이다. */
  readonly exampleQuestions: readonly string[];
  /**
   * 예시 질문을 보이는 모양. 위젯 설정의 답으로 닿지 않아(명세 "모양 값 넷이 닿는 길") 늘 기본값이다. 그 값을 답에 싣는 일은
   * portal-admin 이 하고, 그때 이 줄이 위젯 설정에서 읽는다.
   */
  readonly exampleStyle: ExampleStyle;
  /** 문의 링크의 주소. 주소의 검사를 지난 값만 든다. 없으면 링크를 그리지 않는다. */
  readonly contactUrl: string | null;
  /** 로그인 주소. 주소의 검사를 지난 값만 든다(lib/widgetSettings.ts). 없으면 로그인 단추를 그리지 않는다. */
  readonly loginUrl: string | null;
  /** 로그인 단추의 글. */
  readonly loginLabel: string;
  /** 로그인해야 질문할 수 있는 사이트의 로그인 전 모양. */
  readonly loginPromptStyle: LoginPromptStyle;
  /** 로그아웃 주소. 주소의 검사를 지난 값만 든다. 없으면 로그아웃 단추를 그리지 않는다. */
  readonly logoutUrl: string | null;
  /** 로그아웃 주소를 부르는 방법. 창 없이 부르기(기본)와 새 창으로 열기다. */
  readonly logoutMethod: LogoutMethod;
  /** 로그인 시간이 끝났을 때 알림이 서는 모양(대화 안의 카드, 위젯을 덮는 상자, 입력창 위 띠). 기본은 카드다. */
  readonly expiryNoticeStyle: ExpiryNoticeStyle;
  /** 합치다가 알게 된 문제. 받는 쪽이 console.error 로 남긴다. */
  readonly problems: readonly string[];
}

/**
 * `chosen` 는 사람이 고른 밝기다(lib/mode.ts). 읽을 수 없는 때(스위치를 숨겼거나 아직 숨기는지 모른다)나 고르지 않았으면 null 이다.
 */
export function resolveWidget(
  embed: Embed,
  settings: WidgetSettings | null,
  chosen: Mode | null = null,
): Resolved {
  const problems: string[] = [];
  const modeSwitch = modeSwitchOf(embed, settings);
  let agent: string | null = null;
  if (embed.agentGiven) {
    agent = embed.agent;
  } else if (settings !== null) {
    const candidate = settings.agent;
    if (candidate === null) {
      problems.push(
        "위젯 설정 agent: 에이전트가 없고 속성 agent 도 주지 않았다. 요청을 보내지 않는다",
      );
    } else if (!AGENT_PATTERN.test(candidate)) {
      problems.push(
        `위젯 설정 agent: 플러그인 이름(${AGENT_PATTERN.source})이어야 한다. 받은 값: ${JSON.stringify(candidate)}. 요청을 보내지 않는다`,
      );
    } else {
      agent = candidate;
    }
  }
  return {
    agent,
    agentDecided: embed.agentGiven || embed.site === null || settings !== null,
    heading: embed.heading ?? settings?.heading ?? agent ?? "",
    tabTitle: settings?.tabTitle ?? null,
    intro: embed.intro ?? settings?.intro ?? null,
    theme: embed.theme ?? settings?.theme ?? DEFAULT_THEME,
    mode: (modeSwitch === "hidden" ? null : chosen) ?? embed.mode ?? settings?.mode ?? null,
    modeSwitch,
    placeholder: settings?.placeholder ?? DEFAULT_PLACEHOLDER,
    noticeSummary: settings?.noticeSummary ?? null,
    noticeFull: settings?.noticeFull ?? null,
    noticeFullStyle: settings?.noticeFullStyle ?? DEFAULT_NOTICE_FULL_STYLE,
    exampleQuestions: settings?.exampleQuestions ?? [],
    exampleStyle: DEFAULT_EXAMPLE_STYLE,
    contactUrl: settings?.contactUrl ?? null,
    loginUrl: settings?.loginUrl ?? null,
    loginLabel: settings?.loginLabel ?? DEFAULT_LOGIN_LABEL,
    loginPromptStyle: settings?.loginPromptStyle ?? "card",
    logoutUrl: settings?.logoutUrl ?? null,
    logoutMethod: settings?.logoutMethod ?? "background",
    expiryNoticeStyle: settings?.expiryNoticeStyle ?? "card",
    problems,
  };
}
