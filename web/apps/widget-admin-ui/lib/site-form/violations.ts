// 칸의 오류(portal-admin 티켓 08). 서버가 거절한 한 줄(`violations`)을 칸 아래에 보일 글로 옮기고, 오류가 든 탭을 세고, 첫 오류를
// 고르고, 칸을 고쳤을 때 그 칸의 오류를 지우는 규칙을 한 자리에 모았다. 모두 순수 함수라 화면 없이 시험한다.
//
// 서버는 까닭의 이름만 답하고 사람이 읽는 글은 화면이 든다(명세 "저장 경로"의 거절의 꼴, "문구"). 화면이 글을 정하지 못하는 답은
// 오류로 옮기지 않고 `null` 로 돌려준다. 모르는 칸 이름, 칸에 어울리지 않는 까닭, 고르는 값이 아니라는 까닭(`malformed`), 예시 질문이
// 넷을 넘는다는 줄이 그렇다. 이름이 겹친다는 줄은 이름 칸에만 어울려, 다른 칸에 오면 옮기지 못한다. 그 답은 저장 띠의 요청 실패
// 글로 알린다.

import type { components } from "@agent-os/widget-admin-client";
import type { AddressProblem } from "./address";
import {
  EXAMPLE_QUESTION_MAX_CHARS,
  isShown,
  textKeyOf,
  TEXT_LIMITS,
  URL_KEYS,
  type SiteForm,
  type TextKey,
} from "./form";
import { TABS, type TabId } from "./layout";

type Violation = components["schemas"]["Violation"];

/** 오류를 보일 수 있는 칸. 글 칸과 신원 확인 방식 묶음과 로그인 서버 칸이다. 예시 질문의 줄은 따로 센다. */
export type ErrorField = TextKey | "assurance" | "login_server";

export interface FieldErrors {
  readonly fields: ReadonlyMap<ErrorField, string>;
  /** 예시 질문의 줄마다. 키는 0부터 센 줄의 순번이다. */
  readonly questions: ReadonlyMap<number, string>;
}

export const NO_ERRORS: FieldErrors = { fields: new Map(), questions: new Map() };

/** 포커스를 줄 자리. */
export type FocusTarget =
  | { readonly kind: "field"; readonly field: ErrorField }
  | { readonly kind: "question"; readonly index: number };

// 비워 둘 수 없는 칸. 서버가 `required` 를 내는 칸이다(명세 "저장할 때의 검사"). 사이트 이름은 등록할 때만 낸다.
const REQUIRED_FIELDS: readonly ErrorField[] = [
  "name",
  "agent",
  "issuer",
  "notice_full",
  "assurance",
];

function formatLimit(limit: number): string {
  return limit.toLocaleString("en-US");
}

function tooLongText(limit: number): string {
  return `${formatLimit(limit)}자까지 적을 수 있다.`;
}

const NOT_URL_TEXT = "https://로 시작하는 완전한 주소를 넣는다.";
const USERINFO_TEXT = "주소에 이름이나 비밀번호를 넣을 수 없다.";
const REQUIRED_TEXT = "비워 둘 수 없다.";
const NOTICE_REQUIRED_TEXT = "위젯 테스트 페이지에 담는 사이트는 고지 전문을 비울 수 없다.";
const ONE_LINE_TEXT = "한 줄로 적는다.";
const UNKNOWN_LOGIN_SERVER_TEXT =
  "고른 로그인 서버가 없다. 이름이 바뀌었거나 지워졌다. 화면을 새로 열어 다시 고른다.";
const NAME_TAKEN_TEXT = "이 이름의 사이트가 이미 있다.";
// 사이트 이름의 꼴(영문 소문자로 시작하고 영문 소문자, 숫자, 하이픈으로 이어지는 2~63자)을 말로 옮긴 글. 서버가 정한 꼴이다.
export const NAME_FORMAT_TEXT =
  "영문 소문자로 시작하고 영문 소문자, 숫자, 하이픈으로 이어지는 2~63자로 적는다.";

/** 칸을 떠날 때 본 주소의 까닭을 칸 아래의 글로 옮긴다. 상한은 주소인 칸의 상한(2,000자)이다. */
export function addressErrorText(problem: AddressProblem, limit: number): string {
  switch (problem) {
    case "not_url":
      return NOT_URL_TEXT;
    case "url_userinfo":
      return USERINFO_TEXT;
    case "too_long":
      return tooLongText(limit);
  }
}

/** 서버의 칸 이름에서 "body." 를 뗀다. 요청 본문 밖의 이름은 읽지 못한 것이다. */
function bodyField(field: string): string | null {
  return field.startsWith("body.") ? field.slice("body.".length) : null;
}

/** 글 칸 하나의 거절 한 줄이 보일 글. 칸에 어울리지 않는 까닭이면 null 이다. */
function fieldText(key: TextKey, violation: Violation): string | null {
  switch (violation.reason) {
    case "required":
      if (!REQUIRED_FIELDS.includes(key)) {
        return null;
      }
      return key === "notice_full" ? NOTICE_REQUIRED_TEXT : REQUIRED_TEXT;
    case "too_long":
      return tooLongText(TEXT_LIMITS[key]);
    case "bad_format":
      if (key === "name") {
        return NAME_FORMAT_TEXT;
      }
      return key === "notice_full" ? null : ONE_LINE_TEXT;
    case "not_url":
      return URL_KEYS.includes(key) ? NOT_URL_TEXT : null;
    case "url_userinfo":
      return URL_KEYS.includes(key) ? USERINFO_TEXT : null;
    case "issuer_taken":
      return key === "issuer" && violation.site !== null
        ? `이 발급자는 사이트 ${violation.site}이 이미 쓴다. 발급자는 사이트마다 달라야 한다.`
        : null;
    case "name_taken":
      return key === "name" ? NAME_TAKEN_TEXT : null;
    // `out_of_range` 는 로그인 서버의 유지 시간에, `in_use` 는 로그인 서버를 지울 때만 나는 까닭이라 사이트의 글 칸에는
    // 어울리지 않는다. `unknown_login_server` 는 로그인 서버 칸의 것이라 글 칸에 오면 옮기지 못한다.
    case "out_of_range":
    case "unknown_login_server":
    case "in_use":
    case "malformed":
      return null;
  }
}

/** 예시 질문 한 줄의 거절 한 줄이 보일 글. */
function questionText(violation: Violation): string | null {
  switch (violation.reason) {
    case "too_long":
      return tooLongText(EXAMPLE_QUESTION_MAX_CHARS);
    case "bad_format":
      return ONE_LINE_TEXT;
    default:
      return null;
  }
}

const QUESTION_FIELD = /^example_questions\.(\d+)$/;

/**
 * 서버의 거절 줄들을 칸의 오류로 옮긴다. 한 칸에 줄이 둘이면 앞의 줄을 쓴다. 한 줄이라도 옮기지 못하면 전체를 null 로 돌려줘, 화면이
 * 일부 칸만 알리고 나머지를 놓치지 않고 저장 띠의 요청 실패 글을 보이게 한다.
 */
export function fieldErrorsOf(violations: readonly Violation[]): FieldErrors | null {
  if (violations.length === 0) {
    return null;
  }
  const fields = new Map<ErrorField, string>();
  const questions = new Map<number, string>();
  for (const violation of violations) {
    const name = bodyField(violation.field);
    if (name === null) {
      return null;
    }
    const line = QUESTION_FIELD.exec(name);
    if (line?.[1] !== undefined) {
      const text = questionText(violation);
      if (text === null) {
        return null;
      }
      const index = Number(line[1]);
      if (!questions.has(index)) {
        questions.set(index, text);
      }
      continue;
    }
    if (name === "assurance") {
      if (violation.reason !== "required") {
        return null;
      }
      if (!fields.has("assurance")) {
        fields.set("assurance", REQUIRED_TEXT);
      }
      continue;
    }
    if (name === "login_server") {
      if (violation.reason !== "unknown_login_server") {
        return null;
      }
      fields.set("login_server", UNKNOWN_LOGIN_SERVER_TEXT);
      continue;
    }
    const key = textKeyOf(name);
    const text = key === null ? null : fieldText(key, violation);
    if (key === null || text === null) {
      return null;
    }
    if (!fields.has(key)) {
      fields.set(key, text);
    }
  }
  return { fields, questions };
}

/** 칸을 고쳤을 때 그 칸의 오류를 지운 오류. 아무것도 지우지 않았으면 받은 것을 그대로 돌려준다. */
export function clearEdited(
  errors: FieldErrors,
  before: SiteForm,
  patch: Partial<SiteForm>,
): FieldErrors {
  const fields = new Map(errors.fields);
  for (const key of errors.fields.keys()) {
    const next = patch[key];
    if (next !== undefined && next !== before[key]) {
      fields.delete(key);
    }
  }
  let questions = errors.questions;
  const lines = patch.example_questions;
  if (lines !== undefined && errors.questions.size > 0) {
    const old = before.example_questions;
    if (lines.length !== old.length) {
      // 줄을 더하거나 지우면 뒤 줄의 순번이 달라져 어느 줄의 오류인지 알 수 없다.
      questions = new Map();
    } else {
      questions = new Map([...errors.questions].filter(([index]) => lines[index] === old[index]));
    }
  }
  if (fields.size === errors.fields.size && questions.size === errors.questions.size) {
    return errors;
  }
  return { fields, questions };
}

// 지금 양식에서 보이지 않는 오류. 사라진 칸(`isShown`)의 오류와, 담을 때만 비울 수 없는 고지 전문의 "비울 수 없다"(글이 너무 길다는
// 오류는 담지 않아도 맞아 남는다)다.
function isHidden(key: ErrorField, text: string, form: SiteForm): boolean {
  return (
    !isShown(key, form) ||
    (!form.portal_enabled && key === "notice_full" && text === NOTICE_REQUIRED_TEXT)
  );
}

/** 지금 화면에 보이는 칸의 오류만. */
export function visibleErrors(errors: FieldErrors, form: SiteForm): FieldErrors {
  const shown = [...errors.fields].filter(([key, text]) => !isHidden(key, text, form));
  if (shown.length === errors.fields.size) {
    return errors;
  }
  return { fields: new Map(shown), questions: errors.questions };
}

export function errorCount(errors: FieldErrors): number {
  return errors.fields.size + errors.questions.size;
}

/** 탭마다 오류 칸의 수. 오류가 없는 탭도 0으로 든다. 예시 질문은 줄마다 센다. */
export function errorCountByTab(errors: FieldErrors): ReadonlyMap<TabId, number> {
  return new Map(
    TABS.map((tab) => [
      tab.id,
      tab.fields.reduce(
        (sum, field) =>
          sum +
          (field === "example_questions"
            ? errors.questions.size
            : Number(isErrorField(field) && errors.fields.has(field))),
        0,
      ),
    ]),
  );
}

function isErrorField(field: string): field is ErrorField {
  return textKeyOf(field) !== null || field === "assurance" || field === "login_server";
}

/** 첫 오류. 탭의 차례로, 같은 탭에서는 칸의 차례로, 예시 질문은 줄의 차례로 고른다. */
export function firstErrorTarget(
  errors: FieldErrors,
): { readonly tab: TabId; readonly target: FocusTarget } | null {
  for (const tab of TABS) {
    for (const field of tab.fields) {
      if (field === "example_questions") {
        if (errors.questions.size > 0) {
          const index = Math.min(...errors.questions.keys());
          return { tab: tab.id, target: { kind: "question", index } };
        }
      } else if (isErrorField(field) && errors.fields.has(field)) {
        return { tab: tab.id, target: { kind: "field", field } };
      }
    }
  }
  return null;
}
