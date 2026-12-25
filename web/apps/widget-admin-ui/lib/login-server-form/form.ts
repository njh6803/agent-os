// 로그인 서버 양식의 값(portal-login-admin 티켓 07). 처음 값과 요청 본문으로 옮기는 규칙이다. 순수 함수라 화면 없이 시험한다.
//
// 양식은 적는 대로의 글을 든다. 유지하는 시간은 글자이고 요청할 때 수로 옮긴다. 값의 검사는 서버가 하므로(명세 "항목의 칸"), 수로 읽지
// 못하는 시간은 비워 보낸다. 서버가 `required` 로 거절하고 화면은 "1에서 43200 사이의 수를 넣는다."를 보인다. 앞뒤 공백도 서버가 뗀다.

import type { components } from "@agent-os/widget-admin-client";

export type LoginServerCreate = components["schemas"]["LoginServerCreate"];
export type LoginServerUpdate = components["schemas"]["LoginServerUpdate"];
export type LoginServer = components["schemas"]["LoginServer"];
type ClientAuth = components["schemas"]["ClientAuth"];
type SessionKind = components["schemas"]["SessionKind"];
type LoginServerLogout = components["schemas"]["LoginServerLogout"];

export interface LoginServerForm {
  readonly name: string;
  readonly issuer: string;
  readonly client_id: string;
  readonly client_secret: string;
  readonly client_auth: ClientAuth;
  readonly subject_claim: string;
  /** 빈칸으로 가른 글. */
  readonly scopes: string;
  readonly session: SessionKind;
  /** 적는 대로의 글. */
  readonly session_minutes: string;
  readonly logout: LoginServerLogout;
}

export type LoginServerFieldKey = keyof LoginServerForm;

/** 등록 화면의 처음 값(명세 "항목의 칸"). */
export const NEW_LOGIN_SERVER_FORM: LoginServerForm = {
  name: "",
  issuer: "",
  client_id: "",
  client_secret: "",
  client_auth: "basic",
  subject_claim: "sub",
  scopes: "openid profile",
  session: "fixed",
  session_minutes: "480",
  logout: "local",
};

/**
 * 저장해 둔 항목을 채운 양식. 비밀 값은 서버가 주지 않아 빈 칸이다. 유지 시간의 기준이 로그인 서버가 정한 시간이면 길이가 없어,
 * 정한 시간으로 바꿨을 때 쓸 처음 값을 채워 둔다.
 */
export function formOf(server: LoginServer): LoginServerForm {
  return {
    name: server.name,
    issuer: server.issuer,
    client_id: server.client_id,
    client_secret: "",
    client_auth: server.client_auth,
    subject_claim: server.subject_claim,
    scopes: server.scopes.join(" "),
    session: server.session,
    session_minutes:
      server.session_minutes === null
        ? NEW_LOGIN_SERVER_FORM.session_minutes
        : String(server.session_minutes),
    logout: server.logout,
  };
}

/** 빈칸으로 가른 낱말들. 빈 것은 없다. */
export function scopeList(scopes: string): string[] {
  return scopes.split(/\s+/).filter((scope) => scope !== "");
}

const DIGITS = /^\d+$/;

/** 적은 글을 분으로 읽는다. 숫자만으로 된 글이 아니면 null 이다. */
export function minutesOf(text: string): number | null {
  const trimmed = text.trim();
  if (!DIGITS.test(trimmed)) {
    return null;
  }
  const minutes = Number(trimmed);
  return Number.isSafeInteger(minutes) ? minutes : null;
}

/** 양식의 칸 모두. 하나라도 빠지면 그 칸만 고친 운영자가 떠날 때 묻지 않는다(시험이 처음 값의 칸과 맞댄다). */
export const FIELD_KEYS: readonly LoginServerFieldKey[] = [
  "name",
  "issuer",
  "client_id",
  "client_secret",
  "client_auth",
  "subject_claim",
  "scopes",
  "session",
  "session_minutes",
  "logout",
];

/** 처음 값과 다른 칸. "바뀜" 표시와 저장하지 않고 떠날 때의 확인 창이 쓴다. */
export function changedKeys(
  saved: LoginServerForm,
  form: LoginServerForm,
): ReadonlySet<LoginServerFieldKey> {
  return new Set(FIELD_KEYS.filter((key) => saved[key] !== form[key]));
}

/** 등록 요청의 본문. 모든 칸을 싣는다. */
export function createOf(form: LoginServerForm): LoginServerCreate {
  return {
    name: form.name,
    method: "oidc",
    issuer: form.issuer,
    client_id: form.client_id,
    client_secret: form.client_secret,
    client_auth: form.client_auth,
    subject_claim: form.subject_claim,
    scopes: scopeList(form.scopes),
    session: form.session,
    session_minutes: form.session === "fixed" ? minutesOf(form.session_minutes) : null,
    logout: form.logout,
  };
}

/** 고치기 요청의 본문. 읽을 때 받은 저장 번호를 싣고, 비밀 값 칸이 비었으면 null 로 보내 저장해 둔 값을 그대로 둔다. */
export function updateOf(form: LoginServerForm, saveNumber: string): LoginServerUpdate {
  return {
    ...createOf(form),
    client_secret: form.client_secret === "" ? null : form.client_secret,
    save_number: saveNumber,
  };
}
