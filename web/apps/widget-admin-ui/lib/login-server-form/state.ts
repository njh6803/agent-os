// 로그인 서버 양식의 상태와 그것을 바꾸는 규칙(portal-login-admin 티켓 07·08). 순수 함수다. 시험은 화면 시험
// (`NewLoginServerPage.test.tsx`, `LoginServerPage*.test.tsx`)이 거친다. 등록(`server` 가 null)과 저장해 둔 항목을 고치는
// 것(`server` 가 그 항목)을 함께 든다.
//
// - 저장을 보내는 동안(`saving`)에는 칸의 값이 바뀌지 않는다.
// - 저장이 되지 못한 응답에서 양식은 그대로다. 비밀 값도 남는다. 까닭은 저장 띠의 글(`notice`)과 칸 아래의 오류(`errors`)로 남는다.
// - 거절된 칸이 접힌 "나머지 설정" 안에 있으면 펼친다. 첫 오류 칸에 포커스를 요청한다(`focus`).
// - 저장이 되면 비밀 값을 버리고, 그 값을 마지막으로 저장한 값으로 삼아 바뀐 칸이 없게 한다. 화면을 떠날 때 묻지 않는다. 고친 항목이면
//   서버가 답한 값으로 양식을 다시 채운다.
// - 고치는 양식의 비밀 값 칸은 닫혀 있다가 "바꾸기"를 누르거나 비밀 값을 새로 넣어야 하는 때에 열린다(`secretViewOf`).

import type { components } from "@agent-os/widget-admin-client";
import {
  changedKeys,
  formOf,
  NEW_LOGIN_SERVER_FORM,
  type LoginServer,
  type LoginServerFieldKey,
  type LoginServerForm,
} from "./form";
import {
  firstErrorField,
  loginServerErrorsOf,
  MORE_FIELDS,
  NO_ERRORS,
  type LoginServerErrors,
  type LoginServerField,
} from "./violations";

type Violation = components["schemas"]["Violation"];
export type SecretState = LoginServer["secret_state"];

/** 저장 띠가 말하는 까닭. 저장하지 못한 답마다 하나이고, 서버가 답하지 않은 것은 비밀 값의 저장과 이름만 바꾼 저장의 글이 다르다. */
export type LoginServerNotice =
  | "rejected"
  | "failed"
  | "signed-out"
  | "portal-unavailable"
  | "portal-unavailable-rename"
  | "conflict";

export type LoginServerNotSaved =
  | { readonly kind: "rejected"; readonly errors: LoginServerErrors }
  | { readonly kind: "failed" }
  | { readonly kind: "signed-out" }
  | { readonly kind: "portal-unavailable" }
  | { readonly kind: "conflict" };

export interface LoginServerEditorState {
  /** 고치는 항목의 서버 값(저장 번호, 비밀 값의 상태, 쓰는 사이트, 마지막으로 바꾼 때). 등록이면 null 이다. */
  readonly server: LoginServer | null;
  /** 바뀐 칸을 가르는 기준선. */
  readonly saved: LoginServerForm;
  readonly form: LoginServerForm;
  /** 운영자가 비밀 값 칸을 열었다("바꾸기"를 눌렀거나 글자를 적었다). 꼭 넣어야 해서 열린 것은 여기 들지 않는다. */
  readonly secretOpen: boolean;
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
  | { readonly type: "open-secret" }
  | { readonly type: "close-secret" }
  | { readonly type: "revert" }
  | { readonly type: "toggle-more" }
  | { readonly type: "save-started" }
  /** 저장이 됐다. 고친 항목이면 서버가 답한 값이 함께 온다. */
  | { readonly type: "saved"; readonly server?: LoginServer }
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

/** 양식의 처음 상태. `server` 를 주면 그 항목을 고치는 양식이다. */
export function initialLoginServerState(
  preview: LoginServerPreview = {},
  server: LoginServer | null = null,
): LoginServerEditorState {
  const saved = server === null ? NEW_LOGIN_SERVER_FORM : formOf(server);
  const start: LoginServerEditorState = {
    server,
    saved,
    form: { ...saved, ...preview.edit },
    secretOpen: false,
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

/**
 * 로그인 서버 주소나 클라이언트 식별자가 저장해 둔 값과 다르다. 그러면 화면은 비밀 값을 새로 넣게 한다. 적은 글 그대로 견주므로 앞뒤
 * 공백만 달라도 칸을 연다(서버는 공백을 떼고 견주어 그때는 비워도 받는다).
 */
function connectionChanged(saved: LoginServerForm, form: LoginServerForm): boolean {
  return saved.issuer !== form.issuer || saved.client_id !== form.client_id;
}

/**
 * 고친 칸의 오류를 지운다. 유지 시간의 기준을 바꾸면 길이 칸의 오류도 지운다(그 칸이 사라지거나 새로 선다). 고치는 양식에서 주소나
 * 식별자를 저장해 둔 값으로 되돌리면 비어 있는 비밀 값의 오류도 지운다. 되돌리면 비워도 저장되기 때문이다.
 */
function clearEdited(state: LoginServerEditorState, after: LoginServerForm): LoginServerErrors {
  const edited = changedKeys(state.form, after);
  // 주소나 식별자를 고치는 동안에는 저장해 둔 값과 다르면 여전히 넣어야 하므로 오류를 남긴다.
  const secretNoLongerAsked =
    state.server !== null &&
    after.client_secret === "" &&
    (edited.has("issuer") || edited.has("client_id")) &&
    !connectionChanged(state.saved, after);
  const stale = [...state.errors.keys()].filter(
    (field) =>
      edited.has(field) ||
      (field === "session_minutes" && edited.has("session")) ||
      (field === "client_secret" && secretNoLongerAsked),
  );
  if (stale.length === 0) {
    return state.errors;
  }
  return new Map([...state.errors].filter(([field]) => !stale.includes(field)));
}

function edited(
  state: LoginServerEditorState,
  patch: Partial<LoginServerForm>,
): LoginServerEditorState {
  const form = { ...state.form, ...patch };
  const errors = clearEdited(state, form);
  // 저장 띠가 거절을 말하려면 고칠 칸이 하나는 남아 있어야 한다.
  const notice = state.notice === "rejected" && errors.size === 0 ? null : state.notice;
  const secretOpen = state.secretOpen || (patch.client_secret ?? "") !== "";
  return { ...state, form, errors, notice, secretOpen };
}

export function reduce(
  state: LoginServerEditorState,
  action: LoginServerAction,
): LoginServerEditorState {
  switch (action.type) {
    case "edit":
      return state.saving ? state : edited(state, action.patch);
    case "open-secret":
      return state.saving ? state : { ...state, secretOpen: true };
    case "close-secret":
      return state.saving ? state : { ...edited(state, { client_secret: "" }), secretOpen: false };
    case "revert":
      return state.saving
        ? state
        : {
            ...state,
            form: state.saved,
            secretOpen: false,
            errors: NO_ERRORS,
            notice: null,
            focus: null,
          };
    case "toggle-more":
      return { ...state, moreOpen: !state.moreOpen };
    case "save-started":
      return { ...state, saving: true, notice: null };
    case "saved": {
      const form =
        action.server === undefined ? { ...state.form, client_secret: "" } : formOf(action.server);
      return {
        ...state,
        server: action.server ?? state.server,
        saved: form,
        form,
        secretOpen: false,
        saving: false,
        errors: NO_ERRORS,
        notice: null,
        focus: null,
      };
    }
    case "not-saved": {
      const { outcome } = action;
      if (outcome.kind !== "rejected") {
        const renameWithoutSecret =
          outcome.kind === "portal-unavailable" &&
          state.server !== null &&
          state.form.client_secret === "" &&
          state.form.name.trim() !== state.server.name;
        return {
          ...state,
          saving: false,
          notice: renameWithoutSecret ? "portal-unavailable-rename" : outcome.kind,
        };
      }
      const { errors } = outcome;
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
export function changedOf(state: LoginServerEditorState): ReadonlySet<LoginServerFieldKey> {
  return changedKeys(state.saved, state.form);
}

/** 저장하면 로그인해 있던 사람의 로그인이 풀리는 칸(명세 "저장 띠"). */
const LOGIN_ENDING: readonly LoginServerFieldKey[] = [
  "name",
  "issuer",
  "client_id",
  "subject_claim",
];

export function endsLogins(changed: ReadonlySet<LoginServerFieldKey>): boolean {
  return LOGIN_ENDING.some((field) => changed.has(field));
}

/** 고치는 양식의 비밀 값 칸이 지금 보이는 모양. */
export type SecretView =
  | { readonly kind: "closed"; readonly state: SecretState }
  | {
      readonly kind: "open";
      /** 왜 열려 있는지 말하는 도움말의 갈래. `change` 는 꼭 넣어야 해서 열린 것이 아니라 "그만두기"로 닫을 수 있다. */
      readonly help: "connection" | "reenter" | "change";
      /** 칸 위에 세울 상태. 저장해 둔 값을 풀지 못할 때만 있다. */
      readonly mark: "must_reenter" | null;
    };

/** 등록 양식(`server` 가 null)에는 상태가 없어 null 이다. */
export function secretViewOf(state: LoginServerEditorState): SecretView | null {
  if (state.server === null) {
    return null;
  }
  const reenter = state.server.secret_state === "must_reenter";
  const connection = connectionChanged(state.saved, state.form);
  const forced = reenter || connection;
  // 서버가 비밀 값을 거절했으면 칸이 열려 있어야 까닭과 초점이 선다.
  const opened =
    state.secretOpen || state.form.client_secret !== "" || state.errors.has("client_secret");
  if (!forced && !opened) {
    return { kind: "closed", state: state.server.secret_state };
  }
  return {
    kind: "open",
    help: connection ? "connection" : reenter ? "reenter" : "change",
    mark: reenter ? "must_reenter" : null,
  };
}
