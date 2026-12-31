// 평가 탭의 줄(answer-eval 명세 "상태와 차례", 그림 Main·home-m·viewer). 도는 것과 기다리는 것이 도는 차례로 위에, 나머지가
// 최근에 시작한 것부터 아래에 선다. 본문 칸이 `split` 이상이면 표, 미만이면 가로줄로 나눈 목록이다(백업 목록과 같은 갈래).
// 시작한 때가 그 평가의 결과 화면(`/evals/<평가>`)으로 가는 링크다(티켓 20).
import type { Evaluation } from "../../api/evaluations";
import { formatMinute } from "../atoms/clock";
import { TextLink } from "../atoms/TextLink";
import { EvaluationAccuracy, EvaluationStatus } from "./EvaluationStatus";
import { ActionMenu, type ActionMenuItem } from "./ActionMenu";

/** 표의 열 머리와 그림의 폭 비율. 마지막 열(동작)은 쓸 수 있는 계정에게만 선다. */
const COLUMNS = [
  { name: "시작한 때", width: "16%" },
  { name: "평가 세트", width: "18%" },
  { name: "에이전트", width: "10.5%" },
  { name: "모델", width: "13.5%" },
  { name: "상태", width: "20%" },
  { name: "정답률", width: "17%" },
] as const;

/** 쓸 수 없는 계정의 표는 동작 열의 몫을 평가 세트가 받는다(그림 viewer). */
const WIDE_SET = "23%";

const HEAD_CELL =
  "h-row border-b border-border px-3 text-left text-small font-medium text-text-muted";
const CELL = "h-row border-b border-border px-3 py-1 align-middle wrap-anywhere";

export interface EvaluationRowsProps {
  readonly rows: readonly Evaluation[];
  readonly clock: Intl.DateTimeFormat;
  /** 줄마다의 동작. 비면 메뉴가 없다. 동작 열은 `actionable` 이 참일 때만 선다. */
  readonly menuOf: (row: Evaluation) => readonly ActionMenuItem[];
  readonly actionable: boolean;
  /** 쓰기가 가는 중이다. */
  readonly busy: boolean;
  /** 처음부터 메뉴를 연 줄의 식별자. 스토리만 준다. */
  readonly openMenuOf: string | null;
}

function RowMenu({
  row,
  date,
  menuOf,
  busy,
  openMenuOf,
}: Pick<EvaluationRowsProps, "menuOf" | "busy" | "openMenuOf"> & {
  readonly row: Evaluation;
  readonly date: string;
}) {
  return (
    <ActionMenu
      label={`${date} 평가의 동작`}
      items={menuOf(row)}
      busy={busy}
      initiallyOpen={openMenuOf === row.id}
    />
  );
}

/** "이름 판 N". */
function setName(row: Evaluation) {
  return (
    <>
      {row.set_name} <span className="text-text-muted">판 {row.version}</span>
    </>
  );
}

/** 넓은 갈래. */
export function EvaluationTable({
  rows,
  clock,
  menuOf,
  actionable,
  busy,
  openMenuOf,
}: EvaluationRowsProps) {
  return (
    <table className="hidden w-full table-fixed border-collapse text-table @split:table">
      <caption className="sr-only">평가</caption>
      <thead>
        <tr>
          {COLUMNS.map(({ name, width }) => (
            <th
              key={name}
              scope="col"
              className={HEAD_CELL}
              style={{ width: !actionable && name === "평가 세트" ? WIDE_SET : width }}
            >
              {name}
            </th>
          ))}
          {actionable ? (
            <th scope="col" className={HEAD_CELL} style={{ width: "5%" }}>
              <span className="sr-only">동작</span>
            </th>
          ) : null}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const date = formatMinute(clock, row.started_at);
          return (
            <tr key={row.id}>
              <th scope="row" className={`${CELL} text-left font-regular`}>
                <TextLink href={`/evals/${row.id}`} font="mono">
                  {date}
                </TextLink>
              </th>
              <td className={CELL}>{setName(row)}</td>
              <td className={`${CELL} font-mono text-mono`}>{row.agent}</td>
              <td className={`${CELL} font-mono text-mono`}>{row.model}</td>
              <td className={CELL}>
                <EvaluationStatus row={row} />
              </td>
              <td className={CELL}>
                <EvaluationAccuracy row={row} />
              </td>
              {actionable ? (
                <td className={`${CELL} px-2 text-right`}>
                  <RowMenu
                    row={row}
                    date={date}
                    menuOf={menuOf}
                    busy={busy}
                    openMenuOf={openMenuOf}
                  />
                </td>
              ) : null}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** 이름표 열은 가장 긴 이름표의 폭만 쓰고 값이 나머지를 채운다(그림 home-m). */
function Field({ term, children }: { readonly term: string; readonly children: React.ReactNode }) {
  return (
    <div className="table-row">
      <dt className="table-cell pr-3 pb-1 whitespace-nowrap text-text-muted">{term}</dt>
      <dd className="m-0 table-cell w-full pb-1 wrap-anywhere">{children}</dd>
    </div>
  );
}

/** 좁은 갈래. 평가마다 이름과 시작한 때, 그 아래 에이전트·모델·상태·정답률이다(그림 home-m). */
export function EvaluationLines({
  rows,
  clock,
  menuOf,
  actionable,
  busy,
  openMenuOf,
}: EvaluationRowsProps) {
  return (
    <ul
      aria-label="평가"
      className="m-0 flex list-none flex-col border-t border-border p-0 @split:hidden"
    >
      {rows.map((row) => {
        const date = formatMinute(clock, row.started_at);
        return (
          <li key={row.id} className="flex flex-col gap-2 border-b border-border py-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-body font-medium wrap-anywhere">{setName(row)}</span>
                <TextLink href={`/evals/${row.id}`} font="mono">
                  {date}
                </TextLink>
              </div>
              {actionable ? (
                <RowMenu
                  row={row}
                  date={date}
                  menuOf={menuOf}
                  busy={busy}
                  openMenuOf={openMenuOf}
                />
              ) : null}
            </div>
            <dl className="m-0 table w-full text-table">
              <Field term="에이전트">
                <span className="font-mono text-mono">{row.agent}</span>
              </Field>
              <Field term="모델">
                <span className="font-mono text-mono">{row.model}</span>
              </Field>
              <Field term="상태">
                <EvaluationStatus row={row} />
              </Field>
              <Field term="정답률">
                <EvaluationAccuracy row={row} />
              </Field>
            </dl>
          </li>
        );
      })}
    </ul>
  );
}
