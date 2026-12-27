// 사이트 하나의 양식 값(portal-admin 티켓 07). 서버가 주는 사이트(`Site`)와 보내는 요청(`SiteUpdate`) 사이에서, 화면이 칸에 들고 있는
// 값의 꼴과 그 둘 사이의 옮김, 바뀐 칸을 가르는 규칙을 한 자리에 모았다. 모두 순수 함수라 화면 없이 시험한다.
//
// 칸의 이름은 계약의 항목 이름 그대로다(`login_url` 등). 화면의 이름과 서버의 이름이 둘이면 거절 한 줄의 `field` 를 칸에 잇는 길이
// 또 하나 생긴다. 글 칸은 `null` 이 아니라 빈 글로 든다(입력 칸이 `null` 을 받지 못한다). 서버가 앞뒤 공백을 자르고 빈 글을 비운
// 것으로 저장하므로("저장할 때의 검사") 화면은 자르지 않고 보낸다.

import type { components } from "@agent-os/widget-admin-client";

type Schemas = components["schemas"];

export type Site = Schemas["Site"];
export type SiteUpdate = Schemas["SiteUpdate"];
export type SiteCreate = Schemas["SiteCreate"];
export type Theme = Schemas["Theme"];
export type LogoutMethod = Schemas["LogoutMethod"];
export type Assurance = Schemas["Assurance"];
export type ExampleQuestionsStyle = Schemas["ExampleQuestionsStyle"];
export type LoginPromptStyle = Schemas["LoginPromptStyle"];
export type ExpiryNoticeStyle = Schemas["ExpiryNoticeStyle"];
export type NoticeFullStyle = Schemas["NoticeFullStyle"];

/** 처음 밝기. 서버는 비운 것(`null`)이고 화면은 "기기 설정을 따른다"라는 고르는 값으로 보인다. */
export type ModeChoice = "device" | Schemas["Mode"];

/** 예시 질문의 개수 상한. 위젯이 받는 상한과 같다(widget-login-state). */
export const EXAMPLE_QUESTIONS_MAX_COUNT = 4;

export interface SiteForm {
  /** 사이트 이름. 등록할 때만 고치고 그 뒤에는 바꾸지 못한다(저장 요청에는 싣지 않는다). */
  readonly name: string;
  readonly agent: string;
  readonly heading: string;
  readonly intro: string;
  readonly placeholder: string;
  readonly example_questions: readonly string[];
  readonly example_questions_style: ExampleQuestionsStyle;
  readonly contact_url: string;
  readonly theme: Theme;
  readonly mode: ModeChoice;
  readonly hide_mode_switch: boolean;
  readonly login_url: string;
  readonly login_label: string;
  readonly logout_url: string;
  readonly logout_method: LogoutMethod;
  readonly login_prompt_style: LoginPromptStyle;
  readonly expiry_notice_style: ExpiryNoticeStyle;
  readonly notice_summary: string;
  readonly notice_full: string;
  readonly notice_full_style: NoticeFullStyle;
  readonly tab_title: string;
  readonly portal_enabled: boolean;
  readonly issuer: string;
  /** 위젯 테스트 페이지에 담지 않으면 없다. 담는 사이트를 막 켰을 때도 고른 것이 없다("사이트 하나의 화면과 칸"). */
  readonly assurance: Assurance | null;
  /**
   * 사이트가 가리키는 로그인 서버의 이름. 고르지 않았으면 없다. 칸이 사라진 동안에도 값은 양식이 들고 있고(`hasLoginServerField`),
   * 저장할 때 비워 보낸다(`updateOf`).
   */
  readonly login_server: string | null;
  readonly report_url: string;
}

export type FieldKey = keyof SiteForm;

/**
 * 양식의 모든 칸. 타입 단언 없이 칸을 돌려면 이름 목록이 있어야 한다. 빠진 칸이 없다는 것은 시험이 본다(`form.test.ts`).
 */
export const FIELD_KEYS: readonly FieldKey[] = [
  "name",
  "agent",
  "heading",
  "intro",
  "placeholder",
  "example_questions",
  "example_questions_style",
  "contact_url",
  "theme",
  "mode",
  "hide_mode_switch",
  "login_url",
  "login_label",
  "logout_url",
  "logout_method",
  "login_prompt_style",
  "expiry_notice_style",
  "notice_summary",
  "notice_full",
  "notice_full_style",
  "tab_title",
  "portal_enabled",
  "issuer",
  "assurance",
  "login_server",
  "report_url",
];

/** 글로 고치는 칸. 한 줄 칸과 여러 줄 칸이 모두 든다. 서버의 거절 한 줄의 칸 이름을 이 목록에서 찾는다. */
export const TEXT_KEYS = [
  "name",
  "agent",
  "heading",
  "intro",
  "placeholder",
  "contact_url",
  "login_url",
  "login_label",
  "logout_url",
  "notice_summary",
  "notice_full",
  "tab_title",
  "issuer",
  "report_url",
] as const;

export type TextKey = (typeof TEXT_KEYS)[number];

/** 글 칸마다의 글자 수(유니코드 코드 포인트) 상한. 명세 "사이트 하나의 화면과 칸"의 표다. 서버가 거절할 때 글에 싣는 수이고 화면은 막지 않는다. */
export const TEXT_LIMITS: Readonly<Record<TextKey, number>> = {
  name: 63,
  agent: 100,
  heading: 60,
  intro: 200,
  placeholder: 100,
  contact_url: 2000,
  login_url: 2000,
  login_label: 40,
  logout_url: 2000,
  notice_summary: 200,
  notice_full: 4000,
  tab_title: 100,
  issuer: 500,
  report_url: 2000,
};

/** 예시 질문 한 줄의 글자 수 상한. */
export const EXAMPLE_QUESTION_MAX_CHARS = 100;

/** 주소인 칸 넷. 칸을 떠날 때 형식을 본다. */
export const URL_KEYS: readonly TextKey[] = [
  "contact_url",
  "login_url",
  "logout_url",
  "report_url",
];

/** 서버가 보낸 칸 이름이 글 칸이면 그 칸이다. */
export function textKeyOf(name: string): TextKey | null {
  return TEXT_KEYS.find((key) => key === name) ?? null;
}

/**
 * 글 칸 하나를 고친 바뀜. `{ [field]: value }` 는 칸 이름이 합집합이면 이름 없는 색인 꼴로 넓어져 `Partial<SiteForm>` 에 맞지 않고,
 * 맞추려면 타입 단언이 든다. 칸마다 적는 쪽이 단언이 없다.
 */
export function textPatch(field: TextKey, value: string): Partial<SiteForm> {
  switch (field) {
    case "name":
      return { name: value };
    case "agent":
      return { agent: value };
    case "heading":
      return { heading: value };
    case "intro":
      return { intro: value };
    case "placeholder":
      return { placeholder: value };
    case "contact_url":
      return { contact_url: value };
    case "login_url":
      return { login_url: value };
    case "login_label":
      return { login_label: value };
    case "logout_url":
      return { logout_url: value };
    case "notice_summary":
      return { notice_summary: value };
    case "notice_full":
      return { notice_full: value };
    case "tab_title":
      return { tab_title: value };
    case "issuer":
      return { issuer: value };
    case "report_url":
      return { report_url: value };
  }
}

/** 로그인 서버 칸이 있는 양식인가. 위젯 테스트 페이지에 담고 신원 확인 방식이 "로그인"이나 "둘 다"일 때다. */
export function hasLoginServerField(form: SiteForm): boolean {
  return form.portal_enabled && (form.assurance === "login" || form.assurance === "both");
}

/** 로그인 서버 항목 가운데 사이트 화면이 보는 것. 이름과, 로그아웃을 로그인 서버에서도 함께 하는지다. */
export type LoginServerChoice = Readonly<Pick<Schemas["LoginServer"], "name" | "logout">>;

/**
 * 로그인 서버 칸이 고를 수 있는 것. 목록을 받는 중, 받지 못함, 받은 항목들(등록한 것이 없으면 빈 목록)과 주소의 틀의 셋이다. 주소의
 * 틀은 위젯 테스트 페이지의 서버가 답하지 않으면 없다(null).
 */
export type LoginServerChoices =
  | { readonly kind: "loading" }
  | { readonly kind: "failed" }
  | {
      readonly kind: "ready";
      readonly servers: readonly LoginServerChoice[];
      readonly addresses: Schemas["LoginServerAddresses"] | null;
    };

/**
 * 저장하면 익명으로 질문하던 사람에게 영향이 가는가. 저장해 둔 사이트가 위젯 테스트 페이지에 담겨 "익명"이나 "둘 다"였는데 새 값이
 * "로그인"일 때다(명세 portal-login-admin "신원 확인 방식을 "로그인"으로 바꾸는 저장"). 화면은 이때 저장 앞에 확인 창을 띄운다.
 */
export function isSwitchToLoginOnly(saved: SiteForm, form: SiteForm): boolean {
  return (
    saved.portal_enabled &&
    (saved.assurance === "anonymous" || saved.assurance === "both") &&
    form.portal_enabled &&
    form.assurance === "login"
  );
}

/** 서버가 비운 칸(`null`)을 빈 글로 읽는다. */
function text(value: string | null): string {
  return value ?? "";
}

/** 서버가 준 사이트에서 양식의 처음 값을 짓는다. 서버가 돌려준 값으로 양식을 다시 채울 때도 쓴다. */
export function formOf(site: Site): SiteForm {
  return {
    name: site.name,
    agent: text(site.agent),
    heading: text(site.heading),
    intro: text(site.intro),
    placeholder: text(site.placeholder),
    example_questions: site.example_questions,
    example_questions_style: site.example_questions_style,
    contact_url: text(site.contact_url),
    theme: site.theme,
    mode: site.mode ?? "device",
    hide_mode_switch: site.hide_mode_switch,
    login_url: text(site.login_url),
    login_label: text(site.login_label),
    logout_url: text(site.logout_url),
    logout_method: site.logout_method,
    login_prompt_style: site.login_prompt_style,
    expiry_notice_style: site.expiry_notice_style,
    notice_summary: text(site.notice_summary),
    notice_full: text(site.notice_full),
    notice_full_style: site.notice_full_style,
    tab_title: text(site.tab_title),
    portal_enabled: site.portal_enabled,
    issuer: text(site.issuer),
    assurance: site.assurance,
    login_server: site.login_server,
    report_url: text(site.report_url),
  };
}

/**
 * 저장 요청의 본문. 양식의 모든 칸과 화면이 읽은 저장 번호를 한 번에 보낸다. 위젯 테스트 페이지에 담지 않는 사이트의 네 칸(발급자,
 * 신원 확인 방식, 로그인 서버, 보고서 링크)은 보내지 않고 비운다. 그래서 끄고 저장하면 네 값이 지워진다. 로그인 서버는 신원 확인
 * 방식이 "익명"일 때도 비운다.
 */
export function updateOf(form: SiteForm, saveNumber: string): SiteUpdate {
  return { ...valuesOf(form), save_number: saveNumber };
}

/**
 * 등록 요청의 본문. 저장 요청과 같은 칸에 사이트 이름을 더한 것이다. 새 사이트라 저장 번호가 없다. 담지 않는 사이트의 네 칸을
 * 비우는 규칙도 저장 요청과 같다.
 */
export function createOf(form: SiteForm): SiteCreate {
  return { name: form.name, ...valuesOf(form) };
}

/** 저장 요청과 등록 요청이 함께 싣는 칸들. 사이트 이름과 저장 번호는 싣지 않는다. */
function valuesOf(form: SiteForm): Omit<SiteUpdate, "save_number"> {
  const portal = form.portal_enabled;
  return {
    agent: form.agent,
    heading: form.heading,
    intro: form.intro,
    placeholder: form.placeholder,
    example_questions: [...form.example_questions],
    example_questions_style: form.example_questions_style,
    contact_url: form.contact_url,
    theme: form.theme,
    mode: form.mode === "device" ? null : form.mode,
    hide_mode_switch: form.hide_mode_switch,
    login_url: form.login_url,
    login_label: form.login_label,
    logout_url: form.logout_url,
    logout_method: form.logout_method,
    login_prompt_style: form.login_prompt_style,
    expiry_notice_style: form.expiry_notice_style,
    notice_summary: form.notice_summary,
    notice_full: form.notice_full,
    notice_full_style: form.notice_full_style,
    tab_title: form.tab_title,
    portal_enabled: portal,
    issuer: portal ? form.issuer : null,
    assurance: portal ? form.assurance : null,
    login_server: hasLoginServerField(form) ? form.login_server : null,
    report_url: portal ? form.report_url : null,
  };
}

function sameList(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

/** 위젯 테스트 페이지에 담는 사이트에만 있는 칸 넷. */
const PORTAL_ONLY: readonly FieldKey[] = ["issuer", "assurance", "login_server", "report_url"];

function differs(key: FieldKey, saved: SiteForm, current: SiteForm): boolean {
  if (key === "example_questions") {
    return !sameList(saved.example_questions, current.example_questions);
  }
  return saved[key] !== current[key];
}

/**
 * 바뀐 칸. 지금 값이 마지막으로 저장한 값과 다른 칸이다. 고쳤다가 되돌려 놓은 칸은 바뀐 칸이 아니고, 예시 질문은 목록 전체가 한
 * 칸이다. 보이지 않는 칸(위젯 테스트 페이지에 담지 않는 사이트의 네 칸, 신원 확인 방식이 로그인을 받지 않을 때의 로그인 서버)은
 * 세지 않는다.
 */
export function changedFields(saved: SiteForm, current: SiteForm): ReadonlySet<FieldKey> {
  return new Set(FIELD_KEYS.filter((key) => isShown(key, current) && differs(key, saved, current)));
}

/** 지금 양식에서 보이는 칸인가. 바뀐 칸을 셀 때와 칸의 오류를 보일 때 같이 쓴다. */
export function isShown(key: FieldKey, form: SiteForm): boolean {
  if (key === "login_server") {
    return hasLoginServerField(form);
  }
  return form.portal_enabled || !PORTAL_ONLY.includes(key);
}
