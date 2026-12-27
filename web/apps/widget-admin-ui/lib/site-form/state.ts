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
import { fillFor, type FillNote } from "./fill";
import {
  changedFields,
  formOf,
  type FieldKey,
  type LoginServerChoices,
  type Site,
  type SiteForm,
  type TextKey,
} from "./form";
import { FIRST_TAB, type TabId } from "./layout";
import { newSiteForm, startNoticeFull } from "./new-site";

type Violation = components["schemas"]["Violation"];

/** 양식 화면이 하는 일. 새 사이트를 등록하거나(`register`) 등록한 사이트를 고친다(`edit`). 저장 띠와 칸의 글이 이것으로 갈린다. */
export type EditorKind = "register" | "edit";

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
  /** 로그인 서버를 따라 화면이 주소를 채우거나 비우며 마지막으로 한 일. 저장하거나 되돌리면 걷힌다. */
  readonly fillNote: ShownFillNote | null;
}

/** 화면에 서 있는 알리는 글. */
export interface ShownFillNote extends FillNote {
  /** 몇 번째로 세운 글인지. 글이 앞의 것과 같아도 화면 읽기 프로그램이 다시 읽게 글을 새로 넣는 데 쓴다. */
  readonly turn: number;
}

export type EditorAction =
  /**
   * 칸을 고쳤다. 로그인 서버를 바꾸는 고침은 고를 수 있는 것(`loginServers`)을 보고 두 주소를 함께 채우거나 비운다. 없으면 아직 받지
   * 못한 것으로 보아 채우지 않는다.
   */
  | {
      readonly type: "edit";
      readonly patch: Partial<SiteForm>;
      readonly loginServers?: LoginServerChoices;
    }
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
  /** 처음 상태에 차례로 거는 행동. 고른 직후의 알리는 글처럼 고침이 지어 내는 모양을 남기려는 스토리가 쓴다. */
  readonly actions?: readonly EditorAction[];
}

export function initialState(site: Site, preview: StartPreview = {}): EditorState {
  return withPreview(
    {
      saved: formOf(site),
      saveNumber: site.save_number,
      lastChangedAt: site.last_changed_at,
      lastChangedBy: site.last_changed_by,
    },
    preview,
  );
}

/**
 * 사이트 등록 화면의 처음 상태. 처음 값(`newSiteForm`)이 마지막으로 저장한 값이라 바뀐 칸이 없다. 저장 번호와 바꾼 때는 아직 없는
 * 사이트라 비어 있다. 등록에 성공하면 서버가 돌려준 사이트로 `saved` 행동이 이 값들을 채운다.
 */
export function initialNewState(preview: StartPreview = {}): EditorState {
  return withPreview(
    { saved: newSiteForm(), saveNumber: "", lastChangedAt: null, lastChangedBy: null },
    preview,
  );
}

interface Baseline {
  readonly saved: SiteForm;
  readonly saveNumber: string;
  readonly lastChangedAt: string | null;
  readonly lastChangedBy: string | null;
}

function withPreview(baseline: Baseline, preview: StartPreview): EditorState {
  const start: EditorState = {
    ...baseline,
    form: { ...baseline.saved, ...preview.edit },
    tab: preview.tab ?? FIRST_TAB,
    saving: false,
    justSaved: preview.justSaved ?? false,
    errors: NO_ERRORS,
    notice: null,
    focus: null,
    fillNote: null,
  };
  const acted = (preview.actions ?? []).reduce(reduce, start);
  if (preview.notSaved === undefined) {
    return acted;
  }
  return { ...reduce(acted, { type: "not-saved", outcome: preview.notSaved }), focus: null };
}

/**
 * 위젯 테스트 페이지에 담기를 막 켜는 고침이면 비어 있던 고지 전문에 처음 값을 더한다. 담는 사이트는 고지 전문을 비울 수 없기
 * 때문이다. 글이 있으면 그대로 두고, 같은 고침에 고지 전문이 들어 있으면 그 글을 따르며, 끌 때는 건드리지 않는다. 처음 값은 이 때와
 * 등록 화면을 열 때만 들어가고 그 뒤 그 칸은 운영자의 것이다.
 */
function withStartNotice(form: SiteForm, patch: Partial<SiteForm>): Partial<SiteForm> {
  const turningOn = patch.portal_enabled === true && !form.portal_enabled;
  const empty = (patch.notice_full ?? form.notice_full).trim() === "";
  return turningOn && empty ? { ...patch, notice_full: startNoticeFull() } : patch;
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
      const noticed = withStartNotice(state.form, action.patch);
      const fill = fillFor(state.form, noticed, action.loginServers ?? { kind: "loading" });
      const patch = { ...noticed, ...fill.patch };
      const form = { ...state.form, ...patch };
      const errors = clearEdited(state.errors, state.form, patch);
      return {
        ...state,
        form,
        errors,
        notice: noticeAfterEdit(state.notice, errors, form),
        justSaved: false,
        fillNote:
          fill.note === null
            ? state.fillNote
            : { ...fill.note, turn: (state.fillNote?.turn ?? 0) + 1 },
      };
    }
    case "revert":
      return state.saving
        ? state
        : {
            ...state,
            form: state.saved,
            errors: NO_ERRORS,
            notice: null,
            focus: null,
            fillNote: null,
          };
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
        fillNote: null,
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
