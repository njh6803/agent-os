// 로그인 서버 양식의 칸 오류(portal-login-admin 티켓 07). 서버가 거절한 한 줄(`violations`)을 칸 아래의 글로 옮긴다. 순수 함수라
// 화면 없이 시험한다.
//
// 서버는 까닭의 이름만 답하고 글은 화면이 든다(명세 "문구"). 화면이 글을 정하지 못하는 답(모르는 칸, 그 칸에 어울리지 않는 까닭, 고르는
// 값이 아니라는 `malformed`)이 한 줄이라도 있으면 전체를 옮기지 않고(null) 저장 띠의 저장 실패 글로 알린다. 일부만 알리면 나머지를
// 놓친다.

import type { components } from "@agent-os/widget-admin-client";
import { NAME_FORMAT_TEXT } from "../site-form/violations";

type Violation = components["schemas"]["Violation"];
type Reason = components["schemas"]["Reason"];

/** 거절될 수 있는 칸. 화면의 차례다. 첫 오류를 고르는 차례이기도 하다. */
export const ERROR_FIELDS = [
  "name",
  "issuer",
  "client_id",
  "client_secret",
  "session_minutes",
  "subject_claim",
  "scopes",
] as const;

export type LoginServerField = (typeof ERROR_FIELDS)[number];

/** 거절될 수 있는 칸 가운데 접힌 "나머지 설정" 안에 있는 것. */
export const MORE_FIELDS: readonly LoginServerField[] = [
  "session_minutes",
  "subject_claim",
  "scopes",
];

const REQUIRED = "비워 둘 수 없다.";
const ISSUER_FORMAT =
  "https://로 시작하는 주소를 넣는다. 주소에 사용자 이름과 비밀번호, ?와 # 뒤의 글을 넣지 않는다.";
const VISIBLE_CHARS =
  "영문, 숫자, 기호로 된 한 줄만 받는다. 복사할 때 다른 글자가 섞이지 않았는지 본다.";
const MINUTES_RANGE = "1에서 43200 사이의 수를 넣는다.";
const tooLong = (limit: string): string => `${limit}자까지 적을 수 있다.`;

const TEXTS: Readonly<Record<LoginServerField, Partial<Record<Reason, string>>>> = {
  name: {
    required: REQUIRED,
    bad_format: NAME_FORMAT_TEXT,
    name_taken: "이 이름의 로그인 서버가 이미 있다.",
  },
  issuer: {
    required: REQUIRED,
    too_long: tooLong("2,000"),
    not_url: ISSUER_FORMAT,
    url_userinfo: ISSUER_FORMAT,
  },
  client_id: { required: REQUIRED, too_long: tooLong("200"), bad_format: VISIBLE_CHARS },
  client_secret: {
    required: "비밀 값을 넣는다.",
    too_long: tooLong("2,000"),
    bad_format: VISIBLE_CHARS,
  },
  session_minutes: { required: MINUTES_RANGE, out_of_range: MINUTES_RANGE },
  subject_claim: { required: REQUIRED, bad_format: "한 줄로 적는다.", too_long: tooLong("100") },
  scopes: {
    required: "openid가 들어 있어야 한다.",
    bad_format: "빈칸으로 가른 영문 글자만 받는다.",
    too_long: tooLong("1,000"),
  },
};

export type LoginServerErrors = ReadonlyMap<LoginServerField, string>;

export const NO_ERRORS: LoginServerErrors = new Map();

function fieldOf(field: string): LoginServerField | null {
  const name = field.startsWith("body.") ? field.slice("body.".length) : null;
  return ERROR_FIELDS.find((known) => known === name) ?? null;
}

/** 서버의 거절 줄들을 칸의 오류로 옮긴다. 옮기지 못하는 줄이 있거나 줄이 없으면 null 이다. 한 칸에 줄이 둘이면 앞의 줄을 쓴다. */
export function loginServerErrorsOf(violations: readonly Violation[]): LoginServerErrors | null {
  if (violations.length === 0) {
    return null;
  }
  const errors = new Map<LoginServerField, string>();
  for (const violation of violations) {
    const field = fieldOf(violation.field);
    const text = field === null ? undefined : TEXTS[field][violation.reason];
    if (field === null || text === undefined) {
      return null;
    }
    if (!errors.has(field)) {
      errors.set(field, text);
    }
  }
  return errors;
}

/** 지금 화면에 있는 칸의 첫 오류. 화면의 차례로 고른다. */
export function firstErrorField(errors: LoginServerErrors): LoginServerField | null {
  return ERROR_FIELDS.find((field) => errors.has(field)) ?? null;
}
