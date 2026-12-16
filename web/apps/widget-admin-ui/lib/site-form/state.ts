// 사이트 화면이 들고 있는 양식의 상태와 그것을 바꾸는 규칙(portal-admin 티켓 07). 순수 함수라 화면 없이 시험한다. 서버 데이터를
// 복사해 두는 것이 아니라 "마지막으로 저장한 값"(`saved`) 기준선과 운영자가 고치는 중인 값(`form`)이다. 바뀐 칸은 둘의 차이다.
//
// - 저장을 보내는 동안(`saving`)에는 칸의 값이 바뀌지 않는다. 칸을 막지 않으면 저장이 된 뒤 서버가 돌려준 값으로 양식을 다시 채울 때
//   보내는 동안 고친 값이 사라진다("바뀜, 저장 띠, 떠날 때"). 화면의 칸이 막히는 모양(읽기 전용 등)과 상관없이 이 규칙이 값을 지킨다.
// - 응답이 오면 저장이 됐든 안 됐든 칸이 풀린다. 저장이 되면 서버가 돌려준 값으로 기준선과 양식을 다시 채운다(서버가 공백을 잘라 낸다).
// - 저장이 되지 못한 응답(거절, 저장 번호가 다름, 요청 실패, 로그인이 끝남)에서 양식은 그대로다. 그 까닭을 화면에 보이는 것은 티켓 08 이다.

import { changedFields, formOf, type FieldKey, type Site, type SiteForm } from "./form";
import { FIRST_TAB, type TabId } from "./layout";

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
}

export type EditorAction =
  | { readonly type: "edit"; readonly patch: Partial<SiteForm> }
  | { readonly type: "revert" }
  | { readonly type: "select-tab"; readonly tab: TabId }
  | { readonly type: "save-started" }
  /** 저장이 되어 서버가 돌려준 사이트가 왔다. */
  | { readonly type: "saved"; readonly site: Site }
  /** 저장이 되지 못한 응답이 왔다. */
  | { readonly type: "not-saved" };

/**
 * 처음 상태를 고쳐 그린다. 사진 비교는 클릭하기 전의 그림이라, 고른 탭이나 바뀐 칸이나 저장한 직후의 모양을 사진에 남기려는 스토리가
 * 쓴다. 화면(pages)은 쓰지 않는다(`.claude/rules/web-design.md`).
 */
export interface StartPreview {
  readonly tab?: TabId;
  /** 처음부터 고쳐 둔 칸. 마지막으로 저장한 값은 그대로라 이 칸들이 바뀐 칸이 된다. */
  readonly edit?: Partial<SiteForm>;
  readonly justSaved?: boolean;
}

export function initialState(site: Site, preview: StartPreview = {}): EditorState {
  const saved = formOf(site);
  return {
    saved,
    saveNumber: site.save_number,
    form: { ...saved, ...preview.edit },
    tab: preview.tab ?? FIRST_TAB,
    saving: false,
    justSaved: preview.justSaved ?? false,
    lastChangedAt: site.last_changed_at,
    lastChangedBy: site.last_changed_by,
  };
}

export function reduce(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case "edit":
      if (state.saving) {
        return state;
      }
      return { ...state, form: { ...state.form, ...action.patch }, justSaved: false };
    case "revert":
      return state.saving ? state : { ...state, form: state.saved };
    case "select-tab":
      return { ...state, tab: action.tab };
    case "save-started":
      return { ...state, saving: true };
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
      };
    }
    case "not-saved":
      return { ...state, saving: false };
  }
}

/** 지금 바뀐 칸. */
export function changedOf(state: EditorState): ReadonlySet<FieldKey> {
  return changedFields(state.saved, state.form);
}
