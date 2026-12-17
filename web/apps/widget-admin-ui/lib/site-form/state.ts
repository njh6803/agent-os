// 사이트 화면이 들고 있는 양식의 상태와 그것을 바꾸는 규칙(portal-admin 티켓 07·08). 순수 함수라 화면 없이 시험한다. 서버 데이터를
// 복사해 두는 것이 아니라 "마지막으로 저장한 값"(`saved`) 기준선과 운영자가 고치는 중인 값(`form`)이다. 바뀐 칸은 둘의 차이다.
//
// - 저장을 보내는 동안(`saving`)에는 칸의 값이 바뀌지 않는다. 칸을 막지 않으면 저장이 된 뒤 서버가 돌려준 값으로 양식을 다시 채울 때
//   보내는 동안 고친 값이 사라진다("바뀜, 저장 띠, 떠날 때"). 화면의 칸이 막히는 모양(읽기 전용 등)과 상관없이 이 규칙이 값을 지킨다.
// - 응답이 오면 저장이 됐든 안 됐든 칸이 풀린다. 저장이 되면 서버가 돌려준 값으로 기준선과 양식을 다시 채운다(서버가 공백을 잘라 낸다).
// - 저장이 되지 못한 응답(거절, 저장 번호가 다름, 요청 실패, 로그인이 끝남)에서 양식은 그대로다. 그 까닭은 저장 띠의 글(`notice`)과
//   칸의 오류(`errors`)로 남는다. 거절이면 첫 오류의 탭을 고르고 그 칸에 포커스를 요청한다(`focus`). 포커스를 옮기는 것은 화면의 일이고,
//   옮기고 나면 `focus-handled` 로 요청한 것을 거둔다.

import type { components } from "@agent-os/widget-admin-client";
import {
  addressErrorText,
  errorCount,
  clearEdited,
  fieldErrorsOf,
  firstErrorTarget,
  NO_ERRORS,
  visibleErrors,
  type FieldErrors,
  type FocusTarget,
} from "./violations";
import { MAX_ADDRESS_CHARS, type AddressProblem } from "./address";
import {
  changedFields,
  formOf,
  type FieldKey,
  type Site,
  type SiteForm,
  type TextKey,
} from "./form";
import { FIRST_TAB, type TabId } from "./layout";

type Violation = components["schemas"]["Violation"];

/** 저장 띠가 말하는 까닭. 저장하지 못한 답마다 하나다. */
export type SaveNotice = "rejected" | "conflict" | "failed" | "signed-out";

/** 저장이 되지 못한 답. 거절은 칸마다의 오류를 싣는다. */
export type NotSaved =
  | { readonly kind: "rejected"; readonly errors: FieldErrors }
  | { readonly kind: "conflict" }
  | { readonly kind: "failed" }
  | { readonly kind: "signed-out" };

export interface EditorState {
  /** 마지막으로 저장한 값. 바뀐 칸을 가르는 기준선이다. */
  readonly saved: SiteForm;
  /** 화면이 읽은 저장 번호. 저장할 때 받은 대로 되돌려 보낸다. */
  readonly saveNumber: string;
  readonly form: SiteForm;
  readonly tab: TabId;
  readonly saving: boolean;
  /** 저장이 된 뒤 다음 바뀜까지 흐린 "저장했다." 글을 보인다. */
  readonly justSaved: boolean;
  readonly lastChangedAt: string | null;
  readonly lastChangedBy: string | null;
  /** 칸 아래에 보이는 오류. 서버가 거절한 칸과 주소 칸을 떠날 때 본 것이 섞여 든다. */
  readonly errors: FieldErrors;
  /** 저장 띠가 말하는 까닭. 저장하지 못한 채라면 있다. */
  readonly notice: SaveNotice | null;
  /** 화면이 포커스를 옮겨 주기를 요청한 자리. 옮기고 나면 거둔다. */
  readonly focus: FocusTarget | null;
}

export type EditorAction =
  | { readonly type: "edit"; readonly patch: Partial<SiteForm> }
  | { readonly type: "revert" }
  | { readonly type: "select-tab"; readonly tab: TabId }
  | { readonly type: "save-started" }
  /** 저장이 되어 서버가 돌려준 사이트가 왔다. */
  | { readonly type: "saved"; readonly site: Site }
  /** 저장이 되지 못한 응답이 왔다. */
  | { readonly type: "not-saved"; readonly outcome: NotSaved }
  /** 주소 칸을 떠나며 본 검사의 결과. 맞으면 `problem` 이 null 이고 아무것도 바꾸지 않는다. */
  | {
      readonly type: "address-checked";
      readonly field: TextKey;
      readonly problem: AddressProblem | null;
    }
  /** 요청한 포커스를 옮겼다. */
  | { readonly type: "focus-handled" };

/**
 * 서버의 거절 줄들로 저장하지 못한 답을 짓는다. 화면이 글을 정하지 못하는 거절(모르는 칸이나 까닭, 형이 틀림, 예시 질문이 넷을 넘음)은
 * 요청 실패로 읽는다. 화면은 그런 값을 보내지 못하게 막기 때문이다.
 */
export function rejectedOf(violations: readonly Violation[]): NotSaved {
  const errors = fieldErrorsOf(violations);
  return errors === null ? { kind: "failed" } : { kind: "rejected", errors };
}

/**
 * 처음 상태를 고쳐 그린다. 사진 비교는 클릭하기 전의 그림이라, 고른 탭이나 바뀐 칸이나 저장한 직후나 저장하지 못한 모양을 사진에
 * 남기려는 스토리가 쓴다. 화면(pages)은 쓰지 않는다(`.claude/rules/web-design.md`).
 */
export interface StartPreview {
  readonly tab?: TabId;
  /** 처음부터 고쳐 둔 칸. 마지막으로 저장한 값은 그대로라 이 칸들이 바뀐 칸이 된다. */
  readonly edit?: Partial<SiteForm>;
  readonly justSaved?: boolean;
  /** 저장하지 못한 채로 시작한다. 거절이면 첫 오류의 탭이 골라지고 오류가 든 칸이 서지만 포커스는 요청하지 않는다. */
  readonly notSaved?: NotSaved;
}

export function initialState(site: Site, preview: StartPreview = {}): EditorState {
  const saved = formOf(site);
  const start: EditorState = {
    saved,
    saveNumber: site.save_number,
    form: { ...saved, ...preview.edit },
    tab: preview.tab ?? FIRST_TAB,
    saving: false,
    justSaved: preview.justSaved ?? false,
    lastChangedAt: site.last_changed_at,
    lastChangedBy: site.last_changed_by,
    errors: NO_ERRORS,
    notice: null,
    focus: null,
  };
  if (preview.notSaved === undefined) {
    return start;
  }
  return { ...reduce(start, { type: "not-saved", outcome: preview.notSaved }), focus: null };
}

/** 저장 띠가 거절을 말하려면 보이는 오류가 하나는 남아 있어야 한다. */
function noticeAfterEdit(
  notice: SaveNotice | null,
  errors: FieldErrors,
  form: SiteForm,
): SaveNotice | null {
  if (notice === "rejected" && errorCount(visibleErrors(errors, form)) === 0) {
    return null;
  }
  return notice;
}

export function reduce(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case "edit": {
      if (state.saving) {
        return state;
      }
      const form = { ...state.form, ...action.patch };
      const errors = clearEdited(state.errors, state.form, action.patch);
      return {
        ...state,
        form,
        errors,
        notice: noticeAfterEdit(state.notice, errors, form),
        justSaved: false,
      };
    }
    case "revert":
      return state.saving
        ? state
        : { ...state, form: state.saved, errors: NO_ERRORS, notice: null, focus: null };
    case "select-tab":
      return { ...state, tab: action.tab };
    case "save-started":
      return { ...state, saving: true, notice: null };
    case "saved": {
      const form = formOf(action.site);
      return {
        ...state,
        saved: form,
        form,
        saveNumber: action.site.save_number,
        saving: false,
        justSaved: true,
        lastChangedAt: action.site.last_changed_at,
        lastChangedBy: action.site.last_changed_by,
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
      const first = firstErrorTarget(visibleErrors(errors, state.form));
      return {
        ...state,
        saving: false,
        errors,
        notice: "rejected",
        tab: first?.tab ?? state.tab,
        focus: first?.target ?? null,
      };
    }
    case "address-checked": {
      if (action.problem === null) {
        return state;
      }
      const fields = new Map(state.errors.fields);
      fields.set(action.field, addressErrorText(action.problem, MAX_ADDRESS_CHARS));
      return { ...state, errors: { ...state.errors, fields } };
    }
    case "focus-handled":
      return { ...state, focus: null };
  }
}

/** 지금 바뀐 칸. */
export function changedOf(state: EditorState): ReadonlySet<FieldKey> {
  return changedFields(state.saved, state.form);
}
