// 위젯 설정의 모형과, 위젯 관리 서버의 답을 그 모형으로 옮기는 모듈(widget-login-state 티켓 03, 명세 "위젯 설정을 받아 오기"의
// 이음매와 옮기는 규칙). 답의 모양(widget-admin-server 명세 "답의 모양")을 아는 것은 이 파일뿐이고, 화면과 나머지 코드는
// 모형만 읽는다.
//
// - 모르는 칸은 무시한다. 판을 올리지 않고 칸을 더하는 것이 허락된 바꿈이기 때문이다(명세 "판 표시").
// - `schema_version` 이 정수 `1` 이 아니면 옮기지 못한 답이다. 아는 칸의 값이 그 칸의 꼴(글 또는 `null`, 글의 목록, 참·거짓)이
//   아니어도 그 칸만 버리지 않고 답 전체를 옮기지 못한 답으로 본다. 서버가 고칠 일이라 한 칸만 기본값으로 그리면 고지 같은
//   항목이 조용히 빠질 수 있기 때문이다. 칸이 아예 없는 것은 값이 없는 것과 같게 읽는다(서버는 모든 칸을 늘 싣는다).
// - 글인데 고르는 값의 목록 밖이면(모르는 테마, 모르는 모양) 그 항목만 기본값으로 담고 항목의 이름을 든 글을 문제로 낸다.
//   판을 올리지 않고 목록에 값을 더하는 것이 허락된 바꿈이기 때문이다.
// - 주소 셋(`login_url`, `logout_url`, `contact_url`)은 주소의 형식을 지나지 못하면 없는 것으로 담고 문제를 낸다(lib/address.ts).
// - 예시 질문의 모양(`example_questions_style`)은 다른 모양 칸 셋과 같게 읽는다. 없으면 세로 목록이고 목록 밖의 값이면 세로
//   목록과 문제 하나다.
// - `null`, 빈 목록 `[]`, 밝기 스위치 숨기기의 `false` 와 빈 글은 그 항목이 없는 것으로 담는다. 위젯 설정의 에이전트는
//   여기서 꼴을 보지 않는다. 임베드 속성 `agent` 가 있으면 위젯 설정의 에이전트를 쓰지 않으므로, 꼴 검사는 임베드 속성과
//   합친 뒤 고르는 자리가 한다(`apps/widget/lib/resolve.ts`).
// - 문제는 받은 값을 JSON 글자로 싣는다. 다만 주소는 `//사용자:암호@` 자리를 지우고 싣는다. 읽지 못한 답의 까닭은 칸의 이름만 들고
//   값은 싣지 않는다.

import { MODES, THEMES, type Mode, type ThemeKey } from "@agent-os/ui";
import { isAcceptedAddress, MAX_ADDRESS_CHARS } from "./address";
import { DEFAULT_EXAMPLE_STYLE, EXAMPLE_STYLES, type ExampleStyle } from "./examples";

/** 위젯 설정 답의 판. 모르는 판은 옮기지 못한 답이다. */
export const SCHEMA_VERSION = 1;

export const LOGOUT_METHODS = ["background", "new_window"] as const;
export const EXPIRY_NOTICE_STYLES = ["card", "overlay", "banner"] as const;
export const LOGIN_PROMPT_STYLES = ["card", "input_button", "intro_button"] as const;
export const NOTICE_FULL_STYLES = ["inline", "overlay", "card"] as const;

/** 고지 전문을 보이는 법의 기본값. 위젯 설정이 없거나 값이 없을 때다. */
export const DEFAULT_NOTICE_FULL_STYLE: NoticeFullStyle = "inline";

/**
 * 입력창 안내 문구의 기본값. 임베드 속성도 위젯 설정도 주지 않았을 때다. 위젯 앱(`lib/resolve.ts`)과 위젯 관리 화면의 미리보기가
 * 같은 글을 쓰도록 이 패키지가 든다(portal-admin 티켓 11).
 */
export const DEFAULT_PLACEHOLDER = "무엇을 도와드릴까요?";

export type LogoutMethod = (typeof LOGOUT_METHODS)[number];
export type ExpiryNoticeStyle = (typeof EXPIRY_NOTICE_STYLES)[number];
export type LoginPromptStyle = (typeof LOGIN_PROMPT_STYLES)[number];
export type NoticeFullStyle = (typeof NOTICE_FULL_STYLES)[number];

/**
 * 위젯 설정의 모형. 글과 주소는 값이 없으면 null 이다. 고르는 값은 없을 때의 값을 이미 담는다. 테마와 처음 밝기는 임베드
 * 속성과 기본값 사이의 차례가 있어 없음(null)을 그대로 둔다.
 */
export interface WidgetSettings {
  readonly agent: string | null;
  readonly heading: string | null;
  readonly intro: string | null;
  readonly theme: ThemeKey | null;
  readonly mode: Mode | null;
  readonly placeholder: string | null;
  readonly noticeSummary: string | null;
  readonly noticeFull: string | null;
  readonly loginUrl: string | null;
  readonly loginLabel: string | null;
  readonly logoutUrl: string | null;
  readonly logoutMethod: LogoutMethod;
  readonly expiryNoticeStyle: ExpiryNoticeStyle;
  readonly tabTitle: string | null;
  readonly contactUrl: string | null;
  readonly exampleQuestions: readonly string[];
  readonly hideModeSwitch: boolean;
  readonly loginPromptStyle: LoginPromptStyle;
  readonly noticeFullStyle: NoticeFullStyle;
  /** 예시 질문을 보이는 모양. 없거나 목록 밖이면 세로 목록이다. */
  readonly exampleQuestionsStyle: ExampleStyle;
}

export type WidgetSettingsReading =
  | {
      readonly kind: "ok";
      readonly settings: WidgetSettings;
      /** 기본값으로 그리거나 없는 것으로 담은 항목마다 글 하나. 받는 쪽이 console.error 로 남긴다. */
      readonly problems: readonly string[];
    }
  | {
      readonly kind: "unreadable";
      /** 옮기지 못한 까닭. 칸의 이름만 들고 받은 값은 싣지 않는다. */
      readonly reason: string;
    };

function isOneOf<K extends string>(list: readonly K[], value: string): value is K {
  return list.some((item) => item === value);
}

function fieldOf(body: object, key: string): unknown {
  return Object.hasOwn(body, key) ? Reflect.get(body, key) : undefined;
}

export function readWidgetSettings(body: unknown): WidgetSettingsReading {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { kind: "unreadable", reason: "답이 객체가 아니다" };
  }
  const version = fieldOf(body, "schema_version");
  if (version !== SCHEMA_VERSION) {
    return {
      kind: "unreadable",
      reason: `schema_version 이 정수 ${String(SCHEMA_VERSION)} 이 아니다(이 위젯이 모르는 판이다)`,
    };
  }

  const problems: string[] = [];
  const wrongShape: string[] = [];

  /** 글 또는 null. 빈 글과 공백만 든 글은 없는 것이다. */
  const text = (key: string): string | null => {
    const value = fieldOf(body, key);
    if (value === undefined || value === null) {
      return null;
    }
    if (typeof value !== "string") {
      wrongShape.push(key);
      return null;
    }
    return value.trim() === "" ? null : value;
  };

  const address = (key: string): string | null => {
    const value = text(key);
    if (value === null || isAcceptedAddress(value)) {
      return value;
    }
    // 주소에는 `사용자:암호@` 자리가 들 수 있어 그 자리를 지우고 싣는다. 암호가 console.error 에 남지 않게 한다.
    const shown = value.replace(/\/\/[^/?#]*@/, "//");
    problems.push(
      `위젯 설정 ${key}: https:// 로 시작하거나 localhost 의 http:// 인 주소여야 하고 공백과 사용자 정보 자리가 없고 호스트 자리에 \`\\\`나 \`%\` 가 없으며 ${String(MAX_ADDRESS_CHARS)}자까지다. 받은 값: ${JSON.stringify(shown)}. 없는 것으로 다룬다`,
    );
    return null;
  };

  /** 고르는 값. 없으면 `fallback`, 목록 밖이면 `fallback` 과 문제 하나, 글이 아니면 옮기지 못한 답이다. */
  const choice = <K extends string, F extends K | null>(
    key: string,
    list: readonly K[],
    fallback: F,
  ): K | F => {
    const value = fieldOf(body, key);
    if (value === undefined || value === null) {
      return fallback;
    }
    if (typeof value !== "string") {
      wrongShape.push(key);
      return fallback;
    }
    if (isOneOf(list, value)) {
      return value;
    }
    problems.push(
      `위젯 설정 ${key}: 목록(${list.join(", ")})의 값이어야 한다. 받은 값: ${JSON.stringify(value)}. ${
        fallback === null ? "없는 것으로 다룬다" : `기본값 ${fallback} 로 그린다`
      }`,
    );
    return fallback;
  };

  const texts = (key: string): readonly string[] => {
    const value = fieldOf(body, key);
    if (value === undefined || value === null) {
      return [];
    }
    if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) {
      wrongShape.push(key);
      return [];
    }
    return value.filter((item): item is string => typeof item === "string");
  };

  const flag = (key: string): boolean => {
    const value = fieldOf(body, key);
    if (value === undefined || value === null) {
      return false;
    }
    if (typeof value !== "boolean") {
      wrongShape.push(key);
      return false;
    }
    return value;
  };

  const settings: WidgetSettings = {
    agent: text("agent"),
    heading: text("heading"),
    intro: text("intro"),
    theme: choice(
      "theme",
      THEMES.map((theme) => theme.key),
      null,
    ),
    mode: choice("mode", MODES, null),
    placeholder: text("placeholder"),
    noticeSummary: text("notice_summary"),
    noticeFull: text("notice_full"),
    loginUrl: address("login_url"),
    loginLabel: text("login_label"),
    logoutUrl: address("logout_url"),
    logoutMethod: choice("logout_method", LOGOUT_METHODS, "background"),
    expiryNoticeStyle: choice("expiry_notice_style", EXPIRY_NOTICE_STYLES, "card"),
    tabTitle: text("tab_title"),
    contactUrl: address("contact_url"),
    exampleQuestions: texts("example_questions"),
    hideModeSwitch: flag("hide_mode_switch"),
    loginPromptStyle: choice("login_prompt_style", LOGIN_PROMPT_STYLES, "card"),
    noticeFullStyle: choice("notice_full_style", NOTICE_FULL_STYLES, DEFAULT_NOTICE_FULL_STYLE),
    exampleQuestionsStyle: choice("example_questions_style", EXAMPLE_STYLES, DEFAULT_EXAMPLE_STYLE),
  };

  if (wrongShape.length > 0) {
    return { kind: "unreadable", reason: `칸의 꼴이 틀리다: ${wrongShape.join(", ")}` };
  }
  return { kind: "ok", settings, problems };
}
