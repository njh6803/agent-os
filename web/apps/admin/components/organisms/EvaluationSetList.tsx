// 평가 세트 탭의 줄(answer-eval 명세 "평가 세트와 판", 그림 home-a-sets). 이름, 최신 판, 항목 수, 판정 기준의 수, 마지막으로
// 저장한 때와 계정이다. 줄의 메뉴는 "삭제" 하나다. 이름은 세트 하나의 화면(`/evals/sets/<세트>`)으로 가는 링크다. 그림의
// "평가 세트 생성" 단추를 맡은 티켓은 아직 없다. 넓은 갈래는 표, 좁은 갈래는 가로줄 목록이다(평가 탭과 같다).
import type { EvaluationSet } from "../../api/evaluations";
import { formatMinute } from "../atoms/clock";
import { TextLink } from "../atoms/TextLink";
import { ActionMenu } from "./ActionMenu";

const COLUMNS = [
  { name: "이름", width: "30%" },
  { name: "최신 판", width: "11%" },
  { name: "항목", width: "11%" },
  { name: "판정 기준", width: "13%" },
  { name: "마지막 저장", width: "30%" },
] as const;

const HEAD_CELL =
  "h-row border-b border-border px-3 text-left text-small font-medium text-text-muted";
const CELL = "h-row border-b border-border px-3 py-1 align-middle wrap-anywhere";

export interface EvaluationSetRowsProps {
  readonly sets: readonly EvaluationSet[];
  readonly clock: Intl.DateTimeFormat;
  /** 거짓이면 메뉴가 없다. */
  readonly actionable: boolean;
  readonly busy: boolean;
  readonly onDelete: (set: EvaluationSet) => void;
}

function SetName({ set }: { readonly set: EvaluationSet }) {
  return <TextLink href={`/evals/sets/${set.id}`}>{set.name}</TextLink>;
}

function SetMenu({
  set,
  busy,
  onDelete,
}: Pick<EvaluationSetRowsProps, "busy" | "onDelete"> & {
  readonly set: EvaluationSet;
}) {
  return (
    <ActionMenu
      label={`${set.name} 평가 세트의 동작`}
      items={[
        {
          label: "삭제",
          run: () => {
            onDelete(set);
          },
        },
      ]}
      busy={busy}
    />
  );
}

/** 판정 기준의 수. 없으면 "없음"이다. */
function criteria(set: EvaluationSet) {
  return set.criterion_count === 0 ? (
    <span className="text-text-muted">없음</span>
  ) : (
    `${String(set.criterion_count)}개`
  );
}

function saved(clock: Intl.DateTimeFormat, set: EvaluationSet) {
  return (
    <>
      <span className="font-mono text-mono">{formatMinute(clock, set.saved_at)}</span>{" "}
      <span className="text-text-muted">{set.saved_by}</span>
    </>
  );
}

export function EvaluationSetTable({
  sets,
  clock,
  actionable,
  busy,
  onDelete,
}: EvaluationSetRowsProps) {
  return (
    <table className="hidden w-full table-fixed border-collapse text-table @split:table">
      <caption className="sr-only">평가 세트</caption>
      <thead>
        <tr>
          {COLUMNS.map(({ name, width }) => (
            <th key={name} scope="col" className={HEAD_CELL} style={{ width }}>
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
        {sets.map((set) => (
          <tr key={set.id}>
            <th scope="row" className={`${CELL} text-left font-regular`}>
              <SetName set={set} />
            </th>
            <td className={CELL}>판 {set.version}</td>
            <td className={CELL}>{set.item_count}개</td>
            <td className={CELL}>{criteria(set)}</td>
            <td className={CELL}>{saved(clock, set)}</td>
            {actionable ? (
              <td className={`${CELL} px-2 text-right`}>
                <SetMenu set={set} busy={busy} onDelete={onDelete} />
              </td>
            ) : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Field({ term, children }: { readonly term: string; readonly children: React.ReactNode }) {
  return (
    <div className="table-row">
      <dt className="table-cell pr-3 pb-1 whitespace-nowrap text-text-muted">{term}</dt>
      <dd className="m-0 table-cell w-full pb-1 wrap-anywhere">{children}</dd>
    </div>
  );
}

export function EvaluationSetLines({
  sets,
  clock,
  actionable,
  busy,
  onDelete,
}: EvaluationSetRowsProps) {
  return (
    <ul
      aria-label="평가 세트"
      className="m-0 flex list-none flex-col border-t border-border p-0 @split:hidden"
    >
      {sets.map((set) => (
        <li key={set.id} className="flex flex-col gap-2 border-b border-border py-3">
          <div className="flex items-start justify-between gap-2">
            <span className="min-w-0 font-medium wrap-anywhere">
              <SetName set={set} />
            </span>
            {actionable ? <SetMenu set={set} busy={busy} onDelete={onDelete} /> : null}
          </div>
          <dl className="m-0 table w-full text-table">
            <Field term="최신 판">판 {set.version}</Field>
            <Field term="항목">{set.item_count}개</Field>
            <Field term="판정 기준">{criteria(set)}</Field>
            <Field term="마지막 저장">{saved(clock, set)}</Field>
          </dl>
        </li>
      ))}
    </ul>
  );
}
