// 결과 화면의 항목 탭(answer-eval 티켓 21, 그림 run-b-items·run-live·run-repeat-items). 거르기 단추, 항목 표, "더 보기"다.
// 거르는 일과 거르기마다의 수는 서버의 것이고 화면은 다시 거르지 않는다. 표의 열은 평가가 가리키는 세트의 판에 든 검사를
// 따른다. 표는 본문 칸이 `split` 이상일 때 서고 그 미만에서는 같은 줄을 목록으로 보인다(요약 탭의 "숫자"와 같은 갈래).
// 항목은 판 하나에 1,000개까지라 서버가 한 번에 모두 주고, 화면이 50줄씩 늘려 보인다(명세 "평가의 목록").
import { Button, Progress } from "@agent-os/ui";
import { useState } from "react";
import type {
  EvaluationItem,
  EvaluationItemList,
  EvaluationItemRow,
  EvaluationSetVersion,
  ItemFilter,
} from "../../api/evaluations";
import { describeFailure } from "../../api/failure";
import { AfterDelay } from "../atoms/AfterDelay";
import { EmptyLine } from "../molecules/EmptyLine";
import { FailureAlert } from "../molecules/FailureAlert";
import { CheckMark } from "./CheckMark";
import {
  attemptOfRound,
  type CellText,
  CHECK_NAMES,
  checkColumns,
  type CheckKey,
  consistencyCell,
  hasCheck,
  repeatCell,
  singleCell,
} from "./evaluationChecks";
import { failureCauseName, formatCount, formatDuration } from "./evaluationText";

const PAGE = 50;

const HEAD_CELL =
  "h-row border-b border-border px-3 text-left text-small font-medium text-text-muted";
const CELL = "h-row border-b border-border px-3 py-1 text-left align-middle wrap-anywhere";
/** 질문을 누르는 단추. 글자 링크와 같은 모양이고(`TextLink`) 한 줄로 줄인다. */
const OPEN =
  "block min-h-6 w-full truncate rounded-s text-left text-accent hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

const FILTER_NAMES = {
  all: "모두",
  finished: "끝난 것",
  remaining: "남은 것",
  failed: "실패",
  incorrect: "틀림",
  unexpected: "기대와 다름",
  varied: "회차마다 다름",
} as const satisfies Record<ItemFilter, string>;

/**
 * 그 평가에 서는 거르기. 도는 평가(기다리는 중과 중지하는 중도)는 "끝난 것", "실패", "남은 것" 셋이다. 그 밖에는 "회차마다
 * 다름"이 2회 이상에서만, "틀림"이 판정 기준이 붙은 항목이 있을 때만 선다. 첫 값이 처음 고른 것이다.
 */
export function itemFilters({
  live,
  rounds,
  criteria,
}: {
  readonly live: boolean;
  readonly rounds: number;
  readonly criteria: number;
}): readonly ItemFilter[] {
  if (live) {
    return ["finished", "failed", "remaining"];
  }
  const filters: (ItemFilter | null)[] = [
    "all",
    "unexpected",
    rounds > 1 ? "varied" : null,
    "failed",
    criteria > 0 ? "incorrect" : null,
  ];
  return filters.filter((filter) => filter !== null);
}

/** 항목 목록과 평가 세트의 판을 함께 읽은 것. 표는 둘 다 있어야 선다. */
export interface ItemsRead {
  readonly items: EvaluationItemList | undefined;
  readonly set: EvaluationSetVersion | undefined;
  readonly error: unknown;
  /** 이미 보인 줄을 다시 확인하는 중이다. 거르기를 바꾸면 앞의 줄이 남아 있어 표시를 세운다. */
  readonly isValidating: boolean;
}

interface EvaluationItemsProps {
  readonly read: ItemsRead;
  readonly rounds: number;
  readonly criteria: number;
  /** 시작할 때 고른 판정 모델의 이름. 판정 기준이 없는 세트면 null 이다. */
  readonly judgeModel: string | null;
  /** 도는 평가, 기다리는 평가, 중지하는 평가다. */
  readonly live: boolean;
  readonly filter: ItemFilter;
  readonly onFilterChange: (filter: ItemFilter) => void;
  /** 항목의 실행 패널을 연다. */
  readonly onOpen: (itemId: string) => void;
}

export function EvaluationItems({
  read,
  rounds,
  criteria,
  judgeModel,
  live,
  filter,
  onFilterChange,
  onOpen,
}: EvaluationItemsProps) {
  const { items, set, error } = read;
  if (error !== undefined) {
    return <FailureAlert title="항목을 읽지 못했다" {...describeFailure(error)} />;
  }
  if (items === undefined || set === undefined) {
    return (
      <AfterDelay>
        <Progress label="항목을 불러오는 중" />
      </AfterDelay>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="항목 거르기" className="flex flex-wrap items-center gap-2">
        {itemFilters({ live, rounds, criteria }).map((one) => (
          <FilterButton
            key={one}
            name={FILTER_NAMES[one]}
            count={items.counts[one]}
            pressed={one === filter}
            onPress={() => {
              onFilterChange(one);
            }}
          />
        ))}
      </div>
      {live && criteria > 0 ? (
        <p className="text-small text-text-muted">판정은 평가가 끝난 뒤에 고칠 수 있다.</p>
      ) : null}
      {rounds > 1 ? (
        <p className="text-small text-text-muted">
          항목을 누르면 회차마다의 실행을 골라 볼 수 있다.
        </p>
      ) : null}
      {read.isValidating ? <Progress label="항목을 다시 확인하는 중" /> : null}
      {/* 거르기를 바꾸면 "더 보기"로 늘린 것이 처음으로 돌아간다 */}
      <Rows
        key={filter}
        caption={live && filter === "finished" ? "끝난 항목" : "항목"}
        rows={items.items}
        setItems={set.items}
        rounds={rounds}
        judgeModel={judgeModel}
        onOpen={onOpen}
      />
    </div>
  );
}

function FilterButton({
  name,
  count,
  pressed,
  onPress,
}: {
  readonly name: string;
  readonly count: number;
  readonly pressed: boolean;
  readonly onPress: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onPress}
      className={`h-control rounded-m border border-border px-3 text-body focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${pressed ? "bg-bg-selected font-medium" : "font-regular hover:bg-bg-hover"}`}
    >
      {name} <span className="font-regular text-text-muted">{formatCount(count)}</span>
    </button>
  );
}

/** 검사 하나의 칸. 첫 검사 열에는 시도의 수가 붙는다. */
interface CheckView {
  readonly column: CheckKey;
  readonly cell: CellText;
  readonly attempts: number;
}

/** 표와 좁은 폭의 목록이 함께 그리는 줄 하나. */
interface RowView {
  readonly id: string;
  readonly request: string;
  readonly type: string | null;
  readonly notes: readonly string[];
  readonly checks: readonly CheckView[];
  readonly consistency: CellText | null;
  readonly duration: string;
  readonly openable: boolean;
}

/** 회차마다 시도의 수 가운데 가장 큰 것. */
function mostAttempts(row: EvaluationItemRow): number {
  return Math.max(
    0,
    ...row.rounds.map(
      (round) => row.attempts.filter((attempt) => attempt.round === round.round).length,
    ),
  );
}

/**
 * 질문 아래에 서는 글. 실패한 회차의 실패의 글(글이 없으면 원인)과, 검색의 칸이 말하지 못하는 도구 실패다. 칸이 말하는 것은
 * 검색의 열이 있고 그 항목에 문서 근거 검사가 있으며 모든 회차가 도구 실패일 때뿐이다("도구 실패", "3번 도구 실패"). 그 밖에는
 * 일부 회차의 도구 실패가 "2번 적중"에 묻혀 못 찾은 것으로 읽힌다.
 */
function notesOf({
  row,
  item,
  columns,
  rounds,
}: {
  readonly row: EvaluationItemRow;
  readonly item: EvaluationItem;
  readonly columns: readonly CheckKey[];
  readonly rounds: number;
}): readonly string[] {
  const toldByCell =
    columns.includes("search") &&
    hasCheck("search", item) &&
    row.rounds.every((round) => round.answered === true && round.tool_failure === true);
  return row.rounds.flatMap((round) => {
    const lead = rounds > 1 ? `${String(round.round)}회차: ` : "";
    if (round.answered === false) {
      const attempt = attemptOfRound(row, round);
      const cause = attempt?.failure_cause ?? null;
      const text = attempt?.failure_text ?? (cause === null ? null : failureCauseName(cause));
      return text === null ? [] : [`${lead}${text}`];
    }
    return round.tool_failure === true && !toldByCell ? [`${lead}검색 도구가 실패했다`] : [];
  });
}

function rowView({
  row,
  item,
  columns,
  rounds,
  judgeModel,
}: {
  readonly row: EvaluationItemRow;
  readonly item: EvaluationItem;
  readonly columns: readonly CheckKey[];
  readonly rounds: number;
  readonly judgeModel: string | null;
}): RowView {
  const [only] = row.rounds;
  const attempts = mostAttempts(row);
  return {
    id: row.item_id,
    request: row.request,
    type: row.type,
    notes: notesOf({ row, item, columns, rounds }),
    checks: columns.map((column, index) => ({
      column,
      cell:
        rounds > 1 || only === undefined
          ? repeatCell({ column, item, rounds: row.rounds, first: index === 0, judgeModel })
          : singleCell({ column, item, round: only, first: index === 0, judgeModel }),
      attempts: index === 0 ? attempts : 0,
    })),
    consistency: rounds > 1 ? consistencyCell(columns, item, row.rounds) : null,
    duration:
      rounds > 1 || only?.duration_ms === undefined || only.duration_ms === null
        ? ""
        : formatDuration(only.duration_ms),
    openable: row.attempts.length > 0,
  };
}

function Cell({ cell, attempts }: { readonly cell: CellText; readonly attempts: number }) {
  return (
    <span className="flex flex-wrap items-center gap-x-1">
      <CheckMark cell={cell} />
      {attempts > 1 ? <span className="text-small text-text-muted"> 시도 {attempts}번</span> : null}
      {cell.by === undefined ? null : (
        <span className="w-full text-small text-text-muted wrap-anywhere">{cell.by}</span>
      )}
    </span>
  );
}

function Question({
  row,
  onOpen,
}: {
  readonly row: RowView;
  readonly onOpen: (itemId: string) => void;
}) {
  return (
    <>
      {row.openable ? (
        <button
          type="button"
          title={row.request}
          className={OPEN}
          onClick={() => {
            onOpen(row.id);
          }}
        >
          {row.request}
        </button>
      ) : (
        <span title={row.request} className="block truncate">
          {row.request}
        </span>
      )}
      {row.notes.map((note, index) => (
        // 같은 글이 두 번 설 수 있어 차례를 열쇠로 쓴다
        <span key={index} className="block text-small text-text-muted wrap-anywhere">
          {note}
        </span>
      ))}
    </>
  );
}

function Rows({
  caption,
  rows,
  setItems,
  rounds,
  judgeModel,
  onOpen,
}: {
  readonly caption: string;
  readonly rows: readonly EvaluationItemRow[];
  readonly setItems: readonly EvaluationItem[];
  readonly rounds: number;
  readonly judgeModel: string | null;
  readonly onOpen: (itemId: string) => void;
}) {
  const [shown, setShown] = useState(PAGE);
  if (rows.length === 0) {
    return (
      <EmptyLine icon="circle-minus" iconSize="20">
        해당하는 항목이 없다.
      </EmptyLine>
    );
  }
  const columns = checkColumns(setItems);
  const byId = new Map(setItems.map((item) => [item.id, item]));
  const views = rows.slice(0, shown).flatMap((row) => {
    const item = byId.get(row.item_id);
    // 항목 목록과 세트의 판은 같은 평가의 것이라 늘 있다
    return item === undefined ? [] : [rowView({ row, item, columns, rounds, judgeModel })];
  });
  const single = rounds <= 1;
  return (
    <>
      <table className="hidden w-full table-fixed border-collapse text-table @split:table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col" className={HEAD_CELL} style={{ width: "9%" }}>
              항목
            </th>
            <th scope="col" className={HEAD_CELL}>
              질문
            </th>
            {single ? (
              <th scope="col" className={HEAD_CELL} style={{ width: "10%" }}>
                유형
              </th>
            ) : null}
            {columns.map((column) => (
              <th key={column} scope="col" className={HEAD_CELL} style={{ width: "12%" }}>
                {CHECK_NAMES[column]}
              </th>
            ))}
            <th scope="col" className={HEAD_CELL} style={{ width: "10%" }}>
              {single ? "걸린 시간" : "한결같음"}
            </th>
          </tr>
        </thead>
        <tbody>
          {views.map((row) => (
            <tr key={row.id}>
              <th scope="row" className={`${CELL} font-regular`}>
                <span className="font-mono text-mono">{row.id}</span>
              </th>
              <td className={CELL}>
                <Question row={row} onOpen={onOpen} />
              </td>
              {single ? <td className={CELL}>{row.type ?? ""}</td> : null}
              {row.checks.map((check) => (
                <td key={check.column} className={CELL}>
                  <Cell cell={check.cell} attempts={check.attempts} />
                </td>
              ))}
              <td className={CELL}>
                {row.consistency === null ? (
                  <span className="font-mono text-mono">{row.duration}</span>
                ) : (
                  <Cell cell={row.consistency} attempts={0} />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul
        aria-label={caption}
        className="m-0 flex list-none flex-col border-t border-border p-0 @split:hidden"
      >
        {views.map((row) => (
          <li key={row.id} className="flex flex-col gap-1 border-b border-border py-3 text-table">
            <span className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="font-mono text-mono wrap-anywhere">{row.id}</span>
              <span className="text-text-muted">{row.type}</span>
            </span>
            <Question row={row} onOpen={onOpen} />
            <dl className="m-0 flex flex-wrap gap-x-4 gap-y-1">
              {row.checks.map((check) => (
                <div key={check.column} className="flex items-baseline gap-1">
                  <dt className="text-text-muted">{CHECK_NAMES[check.column]}</dt>
                  <dd className="m-0">
                    <Cell cell={check.cell} attempts={check.attempts} />
                  </dd>
                </div>
              ))}
              <div className="flex items-baseline gap-1">
                <dt className="text-text-muted">{single ? "걸린 시간" : "한결같음"}</dt>
                <dd className="m-0">
                  {row.consistency === null ? (
                    <span className="font-mono text-mono">{row.duration}</span>
                  ) : (
                    <Cell cell={row.consistency} attempts={0} />
                  )}
                </dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
      {rows.length > shown ? (
        <div className="flex justify-center">
          <Button
            variant="secondary"
            onClick={() => {
              setShown(shown + PAGE);
            }}
          >
            더 보기
          </Button>
        </div>
      ) : null}
    </>
  );
}
