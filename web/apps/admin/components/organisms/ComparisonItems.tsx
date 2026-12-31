// 견주기 화면의 항목(그림 compare). 거르기(모두, 나빠짐, 나아짐, 같음, 견줄 수 없음)와 항목 표다. 서버가 나빠짐, 나아짐, 같음,
// 견줄 수 없음의 차례로 늘어놓아 준다. 처음에는 50개만 그리고 "더 보기"가 50개씩 더한다. 넓은 갈래는 표, 좁은 갈래는 목록이다.
import { Button, Icon } from "@agent-os/ui";
import { useState } from "react";
import type { EvaluationComparison } from "../../api/evaluations";
import { EmptyLine } from "../molecules/EmptyLine";
import { resultWords } from "./comparisonText";
import { formatCount } from "./evaluationText";

type Item = EvaluationComparison["items"][number];
type Filter = "all" | Item["change"];

const PAGE = 50;

const HEAD_CELL =
  "h-row border-b border-border px-3 text-left text-small font-medium text-text-muted wrap-anywhere";
const CELL = "h-row border-b border-border px-3 py-1 align-middle wrap-anywhere";

const FILTERS: readonly (readonly [Filter, string])[] = [
  ["all", "모두"],
  ["worse", "나빠짐"],
  ["better", "나아짐"],
  ["same", "같음"],
  ["incomparable", "견줄 수 없음"],
];

const CHANGE = {
  worse: { text: "나빠짐", className: "font-medium text-danger" },
  better: { text: "나아짐", className: "font-medium" },
  same: { text: "같음", className: "text-text-muted" },
  incomparable: { text: "견줄 수 없음", className: "text-text-muted" },
} as const satisfies Record<Item["change"], { text: string; className: string }>;

const PILL = {
  selected: "border-text bg-bg-selected font-medium",
  other: "border-border-control hover:bg-bg-hover",
} as const satisfies Record<"selected" | "other", string>;

function Change({ change }: { readonly change: Item["change"] }) {
  return <span className={CHANGE[change].className}>{CHANGE[change].text}</span>;
}

function Result({ outcome, rounds }: { readonly outcome: Item["base"]; readonly rounds: number }) {
  const { icon, text } = resultWords(outcome, rounds);
  return (
    <span className="flex items-center gap-1">
      {icon === null ? null : <Icon name={icon} size="14" />}
      {text}
    </span>
  );
}

function Filters({
  counts,
  selected,
  onSelect,
}: {
  readonly counts: EvaluationComparison["counts"];
  readonly selected: Filter;
  readonly onSelect: (filter: Filter) => void;
}) {
  return (
    <div role="group" aria-label="항목 거르기" className="flex flex-wrap gap-2">
      {FILTERS.map(([filter, label]) => (
        <button
          key={filter}
          type="button"
          aria-pressed={filter === selected}
          onClick={() => {
            onSelect(filter);
          }}
          className={`flex h-control items-center gap-1 rounded-full border px-3 text-body focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${PILL[filter === selected ? "selected" : "other"]}`}
        >
          {label} <span className="text-text-muted">{formatCount(counts[filter])}</span>
        </button>
      ))}
    </div>
  );
}

export function ComparisonItems({ comparison }: { readonly comparison: EvaluationComparison }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [shown, setShown] = useState(PAGE);
  const { base, other, counts, items } = comparison;
  const matched = filter === "all" ? items : items.filter((item) => item.change === filter);
  const rows = matched.slice(0, shown);
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div className="flex items-baseline gap-2">
        <h2 className="text-body font-semibold">항목</h2>
        <span className="text-small text-text-muted">{formatCount(counts.all)}</span>
      </div>
      <Filters
        counts={counts}
        selected={filter}
        onSelect={(next) => {
          setFilter(next);
          setShown(PAGE);
        }}
      />
      {rows.length === 0 ? (
        <EmptyLine icon="clipboard-check" iconSize="16">
          해당하는 항목이 없다
        </EmptyLine>
      ) : (
        <>
          <table className="hidden w-full table-fixed border-collapse text-table @split:table">
            <caption className="sr-only">항목</caption>
            <thead>
              <tr>
                <th scope="col" className={HEAD_CELL} style={{ width: "10%" }}>
                  항목
                </th>
                <th scope="col" className={HEAD_CELL} style={{ width: "34%" }}>
                  질문
                </th>
                <th scope="col" className={HEAD_CELL} style={{ width: "13%" }}>
                  유형
                </th>
                <th scope="col" className={HEAD_CELL} style={{ width: "15%" }}>
                  기준
                </th>
                <th scope="col" className={HEAD_CELL} style={{ width: "15%" }}>
                  {other.model}
                </th>
                <th scope="col" className={HEAD_CELL}>
                  바뀜
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((item) => (
                <tr key={item.item_id}>
                  <th scope="row" className={`${CELL} text-left font-mono text-mono font-regular`}>
                    {item.item_id}
                  </th>
                  <td className={CELL}>{item.request}</td>
                  <td className={CELL}>{item.type ?? "유형 없음"}</td>
                  <td className={CELL}>
                    <Result outcome={item.base} rounds={base.rounds} />
                  </td>
                  <td className={CELL}>
                    <Result outcome={item.other} rounds={other.rounds} />
                  </td>
                  <td className={CELL}>
                    <Change change={item.change} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul
            aria-label="항목"
            className="m-0 flex list-none flex-col border-t border-border p-0 @split:hidden"
          >
            {rows.map((item) => (
              <li
                key={item.item_id}
                className="flex flex-col gap-1 border-b border-border py-3 text-table"
              >
                <span className="flex items-baseline justify-between gap-3">
                  <span className="font-mono text-mono wrap-anywhere">{item.item_id}</span>
                  <Change change={item.change} />
                </span>
                <span className="wrap-anywhere">{item.request}</span>
                <span className="text-text-muted">{item.type ?? "유형 없음"}</span>
                <span className="flex flex-wrap items-center gap-1">
                  기준
                  <Result outcome={item.base} rounds={base.rounds} />
                </span>
                <span className="flex flex-wrap items-center gap-1">
                  <span className="wrap-anywhere">{other.model}</span>
                  <Result outcome={item.other} rounds={other.rounds} />
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {matched.length > shown ? (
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
    </section>
  );
}
