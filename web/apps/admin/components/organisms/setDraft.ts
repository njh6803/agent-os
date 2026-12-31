// 평가 세트를 화면에서 고친 것을 모아 두는 초안(answer-eval 티켓 18). 저장하기 전에는 서버에 가지 않는다(명세 "화면"의 "고친 것을
// 저장하지 않고 떠날 때"). 초안은 고치기 시작한 때의 판(`base`)을 통째로 들어, 저장할 때 보내는 바탕 판 번호와 바탕 이름이 그때의
// 것이 되게 한다. 고치는 동안 최신 판이 다시 읽혀도 바꾸지 않는다(명세 "읽기"). 저장할 것이 있는지는 `isDirty` 가 가른다. 이름 칸에
// 입력 중인 양끝 공백만 다른 초안은 남기되(칸의 글이 지워지지 않게) 저장할 것은 없다.

import type {
  EvaluationItem,
  EvaluationSetSettings,
  EvaluationSetVersion,
} from "../../api/evaluations";
import { READING_FIELDS } from "./setFile";

export interface DraftRow {
  /** 줄을 가리키는 값. 항목 번호는 고칠 수 있고 겹칠 수도 있어 따로 둔다. */
  readonly key: string;
  readonly item: EvaluationItem;
  /** 바탕 판의 항목. 새로 더한 항목이면 null 이다. */
  readonly origin: EvaluationItem | null;
}

export interface SetDraft {
  readonly base: EvaluationSetVersion;
  readonly name: string;
  readonly settings: EvaluationSetSettings;
  readonly rows: readonly DraftRow[];
  /** 지금까지 더한 항목의 수. 새 줄의 `key` 를 겹치지 않게 짓는다. */
  readonly added: number;
}

export interface DraftChanges {
  /** 더하거나 고치거나 지운 항목의 수. */
  readonly items: number;
  readonly settings: boolean;
  readonly name: boolean;
}

export type RowState = "same" | "edited" | "added";

export function startDraft(base: EvaluationSetVersion): SetDraft {
  return {
    base,
    name: base.name,
    settings: base.settings,
    rows: base.items.map((item, index) => ({
      key: `base-${String(index)}`,
      item,
      origin: item,
    })),
    added: 0,
  };
}

/** `key` 의 줄을 이 항목으로 바꾼다. `key` 가 null 이면 새 항목을 끝에 더한다. */
export function putItem(draft: SetDraft, key: string | null, item: EvaluationItem): SetDraft {
  if (key === null) {
    const added = draft.added + 1;
    return {
      ...draft,
      added,
      rows: [...draft.rows, { key: `added-${String(added)}`, item, origin: null }],
    };
  }
  return {
    ...draft,
    rows: draft.rows.map((row) => (row.key === key ? { ...row, item } : row)),
  };
}

export function removeItem(draft: SetDraft, key: string): SetDraft {
  return { ...draft, rows: draft.rows.filter((row) => row.key !== key) };
}

/** 항목의 내용. 빈 칸(null 과 없는 칸)을 같게 읽는다. */
function contentOf(item: EvaluationItem): string {
  return JSON.stringify([
    item.id,
    item.type ?? null,
    item.request,
    item.evidence.map((one) => [one.document, one.passage]),
    item.tools.required,
    item.tools.forbidden,
    item.phrases.required,
    item.phrases.forbidden,
    item.criterion ?? null,
  ]);
}

export function rowState(row: DraftRow): RowState {
  if (row.origin === null) {
    return "added";
  }
  return contentOf(row.item) === contentOf(row.origin) ? "same" : "edited";
}

function settingsOf(settings: EvaluationSetSettings): string {
  return JSON.stringify([
    ...READING_FIELDS.map(({ key }) => settings.reading[key]),
    settings.judging_instructions,
  ]);
}

/** 항목의 내용이 바탕과 차례까지 같은가. 서버는 이러면 판을 올리지 않는다(지운 뒤 끝에 똑같이 다시 더한 것도 같다). */
function sameItems(draft: SetDraft): boolean {
  const before = draft.base.items;
  return (
    draft.rows.length === before.length &&
    draft.rows.every((row, index) => {
      const origin = before[index];
      return origin !== undefined && contentOf(row.item) === contentOf(origin);
    })
  );
}

export function draftChanges(draft: SetDraft): DraftChanges {
  const kept = draft.rows.filter((row) => row.origin !== null).length;
  const touched = draft.rows.filter((row) => rowState(row) !== "same").length;
  return {
    items: sameItems(draft) ? 0 : touched + (draft.base.items.length - kept),
    settings: settingsOf(draft.settings) !== settingsOf(draft.base.settings),
    name: draft.name !== draft.base.name && draft.name.trim() !== draft.base.name,
  };
}

/** 저장할 것이 있는가. */
export function isDirty(changes: DraftChanges): boolean {
  return changes.items > 0 || changes.settings || changes.name;
}

/** 이름만 바꾼 저장은 판이 오르지 않는다(명세 "평가 세트와 판"). */
export function isNameOnly(changes: DraftChanges): boolean {
  return changes.name && changes.items === 0 && !changes.settings;
}

/** 바탕과 같은 초안은 버린다. 입력 중인 이름의 양끝 공백만 다른 초안은 칸의 글이 남게 둔다. */
export function keepDraft(draft: SetDraft): SetDraft | null {
  return !isDirty(draftChanges(draft)) && draft.name === draft.base.name ? null : draft;
}

export function toSave(draft: SetDraft) {
  return {
    base_version: draft.base.version,
    base_name: draft.base.name,
    name: draftChanges(draft).name ? draft.name.trim() : draft.base.name,
    settings: draft.settings,
    items: draft.rows.map((row) => row.item),
  };
}
