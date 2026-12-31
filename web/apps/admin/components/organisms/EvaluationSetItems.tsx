// 평가 세트 화면의 항목 표(answer-eval 티켓 17·18, 그림 set-detail·set-old). 넓은 갈래는 표, 좁은 갈래는 가로줄 목록이다. 고칠 수
// 있으면(`editing`) 질문을 누르거나 줄 끝의 메뉴로 고치고 지우며, 더하거나 고친 줄에는 번호 옆에 "새 항목"이나 "고침"이 선다. 읽기만
// 하면 질문을 꺾어 모두 보인다(항목 창이 없어 그 칸이 읽을 길이다).

import { Button } from "@agent-os/ui";
import type { EvaluationItem } from "../../api/evaluations";
import { EmptyLine } from "../molecules/EmptyLine";
import { ActionMenu } from "./ActionMenu";
import { rowState, type DraftRow, type RowState } from "./setDraft";
import { FIELD_LABELS } from "./setFile";

const HEAD_CELL =
  "h-row border-b border-border px-3 text-left text-small font-medium text-text-muted";
const CELL = "h-row border-b border-border px-3 py-1 align-middle wrap-anywhere";

const STATE_LABEL = { same: null, edited: "고침", added: "새 항목" } as const satisfies Record<
  RowState,
  string | null
>;

const REQUEST_BUTTON =
  "min-h-6 max-w-full rounded-s text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

/** 쓸 수 없음(저장 중)에는 올림의 클래스를 두지 않는다(`.claude/rules/web-design.md`). */
const REQUEST_STATE = {
  live: "cursor-pointer text-accent hover:text-text",
  busy: "text-text-disabled",
} satisfies Record<"live" | "busy", string>;

/** 질문 칸의 모양. 표는 한 줄로 줄이고, 좁은 갈래의 목록은 꺾는다. */
const REQUEST_SHAPE = {
  line: "block w-full truncate",
  wrapped: "wrap-anywhere",
} satisfies Record<"line" | "wrapped", string>;

/** 줄을 고치는 처리기. 없으면 읽기만 한다. */
export interface ItemEditing {
  readonly busy: boolean;
  readonly onEdit: (key: string) => void;
  readonly onRemove: (key: string) => void;
}

interface EvaluationSetItemsProps {
  readonly rows: readonly DraftRow[];
  /** 한 번에 그리는 항목의 수. 넘는 것은 "더 보기"로 본다. */
  readonly count: number;
  readonly onMore: () => void;
  readonly editing: ItemEditing | null;
}

export function EvaluationSetItems({ rows, count, onMore, editing }: EvaluationSetItemsProps) {
  const shown = rows.slice(0, count);
  return (
    <section aria-labelledby="evaluation-set-items" className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2 id="evaluation-set-items" className="text-body font-semibold">
          항목
        </h2>
        <span className="text-body text-text-muted">{rows.length}</span>
      </div>
      {rows.length === 0 ? (
        <EmptyLine icon="clipboard-check" iconSize="16">
          항목이 없다
        </EmptyLine>
      ) : (
        <>
          <table className="hidden w-full table-fixed border-collapse text-table @split:table">
            <caption className="sr-only">항목</caption>
            <thead>
              <tr>
                <th scope="col" className={HEAD_CELL} style={{ width: editing ? "15%" : "14%" }}>
                  항목
                </th>
                <th scope="col" className={HEAD_CELL} style={{ width: editing ? "47%" : "50%" }}>
                  질문
                </th>
                <th scope="col" className={HEAD_CELL} style={{ width: editing ? "12%" : "14%" }}>
                  유형
                </th>
                <th scope="col" className={HEAD_CELL} style={{ width: editing ? "19%" : "22%" }}>
                  검사
                </th>
                {editing === null ? null : (
                  <th scope="col" className={HEAD_CELL} style={{ width: "7%" }}>
                    <span className="sr-only">동작</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.key}>
                  <th scope="row" className={`${CELL} text-left font-regular`}>
                    <RowName row={row} />
                  </th>
                  <td className={CELL}>
                    <Request row={row} editing={editing} shape="line" />
                  </td>
                  <td className={CELL}>{typeOf(row.item)}</td>
                  <td className={CELL}>{checksOf(row.item)}</td>
                  {editing === null ? null : (
                    <td className={`${CELL} text-right`}>
                      <RowMenu row={row} editing={editing} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          <ul
            aria-label="항목"
            className="m-0 flex list-none flex-col border-t border-border p-0 @split:hidden"
          >
            {shown.map((row) => (
              <li key={row.key} className="flex flex-col gap-1 border-b border-border py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0">
                    <RowName row={row} />
                  </span>
                  {editing === null ? null : <RowMenu row={row} editing={editing} />}
                </div>
                <span className="text-body wrap-anywhere">
                  <Request row={row} editing={editing} shape="wrapped" />
                </span>
                <span className="text-small text-text-muted wrap-anywhere">
                  유형 {row.item.type ?? "없음"} · 검사 {checksOf(row.item)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {rows.length > shown.length ? (
        <div className="flex justify-center">
          <Button variant="secondary" onClick={onMore}>
            더 보기
          </Button>
        </div>
      ) : null}
    </section>
  );
}

function RowName({ row }: { readonly row: DraftRow }) {
  const label = STATE_LABEL[rowState(row)];
  return (
    <>
      <span className="font-mono text-mono wrap-anywhere">{row.item.id}</span>
      {label === null ? null : <span className="text-small text-text-muted"> {label}</span>}
    </>
  );
}

function Request({
  row,
  editing,
  shape,
}: {
  readonly row: DraftRow;
  readonly editing: ItemEditing | null;
  readonly shape: keyof typeof REQUEST_SHAPE;
}) {
  if (editing === null) {
    return row.item.request;
  }
  return (
    <button
      type="button"
      title={shape === "line" ? row.item.request : undefined}
      aria-disabled={editing.busy ? true : undefined}
      className={`${REQUEST_BUTTON} ${REQUEST_STATE[editing.busy ? "busy" : "live"]} ${REQUEST_SHAPE[shape]}`}
      onClick={() => {
        if (!editing.busy) {
          editing.onEdit(row.key);
        }
      }}
    >
      {row.item.request.trim() === "" ? "요청이 비어 있다" : row.item.request}
    </button>
  );
}

function RowMenu({ row, editing }: { readonly row: DraftRow; readonly editing: ItemEditing }) {
  return (
    <ActionMenu
      label={`${row.item.id === "" ? "번호 없는" : row.item.id} 항목의 동작`}
      busy={editing.busy}
      items={[
        {
          label: "수정",
          run: () => {
            editing.onEdit(row.key);
          },
        },
        {
          label: "삭제",
          separated: true,
          run: () => {
            editing.onRemove(row.key);
          },
        },
      ]}
    />
  );
}

/** 그 항목에 거는 검사의 이름. */
function checksOf(item: EvaluationItem): string {
  return [
    item.evidence.length > 0 ? FIELD_LABELS.evidence : null,
    item.tools.required.length + item.tools.forbidden.length > 0 ? FIELD_LABELS.tools : null,
    item.phrases.required.length + item.phrases.forbidden.length > 0 ? FIELD_LABELS.phrases : null,
    item.criterion === null || item.criterion === undefined ? null : FIELD_LABELS.criterion,
  ]
    .filter((name) => name !== null)
    .join(", ");
}

function typeOf(item: EvaluationItem) {
  return item.type ?? <span className="text-text-muted">없음</span>;
}
