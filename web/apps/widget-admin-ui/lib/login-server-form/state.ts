// 로그인 서버 양식의 상태와 그것을 바꾸는 규칙(portal-login-admin 티켓 07). 순수 함수라 화면 없이 시험한다.
//
// - 저장을 보내는 동안(`saving`)에는 칸의 값이 바뀌지 않는다.
// - 저장이 되지 못한 응답에서 양식은 그대로다. 비밀 값도 남는다. 까닭은 저장 띠의 글(`notice`)과 칸 아래의 오류(`errors`)로 남는다.
// - 거절된 칸이 접힌 "나머지 설정" 안에 있으면 펼친다. 첫 오류 칸에 포커스를 요청한다(`focus`).
// - 저장이 되면 비밀 값을 버리고, 그 값을 마지막으로 저장한 값으로 삼아 바뀐 칸이 없게 한다. 화면을 떠날 때 묻지 않는다.

import type { components } from "@agent-os/widget-admin-client";
import { changedKeys, NEW_LOGIN_SERVER_FORM, type LoginServerForm } from "./form";
import {
  firstErrorField,
  loginServerErrorsOf,
  MORE_FIELDS,
  NO_ERRORS,
  type LoginServerErrors,
  type LoginServerField,
} from "./violations";

type Violation = components["schemas"]["Violation"];

/** 저장 띠가 말하는 까닭. 저장하지 못한 답마다 하나다. */
export type LoginServerNotice = "rejected" | "failed" | "signed-out" | "portal-unavailable";

export type LoginServerNotSaved =
  | { readonly kind: "rejected"; readonly errors: LoginServerErrors }
  | { readonly kind: "failed" }
  | { readonly kind: "signed-out" }
  | { readonly kind: "portal-unavailable" };

export interface LoginServerEditorState {
  /** 바뀐 칸을 가르는 기준선. */
  readonly saved: LoginServerForm;
  readonly form: LoginServerForm;
  readonly saving: boolean;
  readonly errors: LoginServerErrors;
  readonly notice: LoginServerNotice | null;
  /** "나머지 설정"이 펼쳐져 있다. */
  readonly moreOpen: boolean;
  /** 화면이 포커스를 옮겨 주기를 요청한 칸. 옮기고 나면 거둔다. */
  readonly focus: LoginServerField | null;
}

export type LoginServerAction =
  | { readonly type: "edit"; readonly patch: Partial<LoginServerForm> }
  | { readonly type: "toggle-more" }
  | { readonly type: "save-started" }
  | { readonly type: "saved" }
  | { readonly type: "not-saved"; readonly outcome: LoginServerNotSaved }
  | { readonly type: "focus-handled" };

/** 처음 상태를 고쳐 그린다. 사진 비교가 클릭하기 전의 그림이라 펼친 모양과 거절된 모양을 남기려는 스토리만 쓴다. */
export interface LoginServerPreview {
  readonly edit?: Partial<LoginServerForm>;
  readonly moreOpen?: boolean;
  readonly notSaved?: LoginServerNotSaved;
}

/** 서버의 거절 줄들로 저장하지 못한 답을 짓는다. 글을 정하지 못하는 거절은 요청 실패로 읽는다. */
export function rejectedOf(violations: readonly Violation[]): LoginServerNotSaved {
  const errors = loginServerErrorsOf(violations);
  return errors === null ? { kind: "failed" } : { kind: "rejected", errors };
}

export function initialLoginServerState(preview: LoginServerPreview = {}): LoginServerEditorState {
  const start: LoginServerEditorState = {
    saved: NEW_LOGIN_SERVER_FORM,
    form: { ...NEW_LOGIN_SERVER_FORM, ...preview.edit },
    saving: false,
    errors: NO_ERRORS,
    notice: null,
    moreOpen: preview.moreOpen ?? false,
    focus: null,
  };
  if (preview.notSaved === undefined) {
    return start;
  }
  return { ...reduce(start, { type: "not-saved", outcome: preview.notSaved }), focus: null };
}

/** 고친 칸의 오류를 지운다. 유지 시간의 기준을 바꾸면 길이 칸의 오류도 지운다(그 칸이 사라지거나 새로 선다). */
function clearEdited(
  errors: LoginServerErrors,
  before: LoginServerForm,
  after: LoginServerForm,
): LoginServerErrors {
  const edited = changedKeys(before, after);
  const stale = [...errors.keys()].filter(
    (field) => edited.has(field) || (field === "session_minutes" && edited.has("session")),
  );
  if (stale.length === 0) {
    return errors;
  }
  return new Map([...errors].filter(([field]) => !stale.includes(field)));
}

export function reduce(
  state: LoginServerEditorState,
  action: LoginServerAction,
): LoginServerEditorState {
  switch (action.type) {
    case "edit": {
      if (state.saving) {
        return state;
      }
      const form = { ...state.form, ...action.patch };
      const errors = clearEdited(state.errors, state.form, form);
      // 저장 띠가 거절을 말하려면 고칠 칸이 하나는 남아 있어야 한다.
      const notice = state.notice === "rejected" && errors.size === 0 ? null : state.notice;
      return { ...state, form, errors, notice };
    }
    case "toggle-more":
      return { ...state, moreOpen: !state.moreOpen };
    case "save-started":
      return { ...state, saving: true, notice: null };
    case "saved": {
      const form = { ...state.form, client_secret: "" };
      return {
        ...state,
        saved: form,
        form,
        saving: false,
        errors: NO_ERRORS,
        notice: null,
        focus: null,
      };
    }
    case "not-saved": {
      if (action.outcome.kind !== "rejected") {
        return { ...state, saving: false, notice: action.outcome.kind };
      }
      const { errors } = action.outcome;
      return {
        ...state,
        saving: false,
        errors,
        notice: "rejected",
        moreOpen: state.moreOpen || MORE_FIELDS.some((field) => errors.has(field)),
        focus: firstErrorField(errors),
      };
    }
    case "focus-handled":
      return { ...state, focus: null };
  }
}

/** 지금 바뀐 칸. */
export function changedOf(state: LoginServerEditorState) {
  return changedKeys(state.saved, state.form);
}
