// 견주기 화면의 "숫자"(그림 compare). 견줄 평가, 기준, 기준과의 차이의 차례다. 본문 칸이 `split` 이상이면 표, 미만이면
// 가로줄로 나눈 목록이다(결과 화면의 "숫자"와 같은 갈래). 정답률의 칸에는 판정이 없는 수도 선다(명세 "평가 둘 견주기").
import type { ReactNode } from "react";
import type { EvaluationComparison } from "../../api/evaluations";
import { countDifference, durationDifference, ratioDifference } from "./comparisonText";
import { formatCount, formatDuration, slotWords } from "./evaluationText";
import { OptionalRatio, RatioText } from "./RatioText";

const HEAD_CELL =
  "h-row border-b border-border px-3 text-left text-small font-medium text-text-muted";
const CELL = "h-row border-b border-border px-3 py-1 align-middle wrap-anywhere";

interface NumberRow {
  readonly name: string;
  readonly other: ReactNode;
  readonly base: ReactNode;
  readonly difference: string;
}

type Side = EvaluationComparison["numbers"]["accuracy"]["base"];

function Accuracy({ side, rounds }: { readonly side: Side; readonly rounds: number }) {
  if (side === null) {
    return <span className="text-text-muted">판정 기준 없음</span>;
  }
  return (
    <>
      <RatioText numerator={side.numerator} denominator={side.denominator} />
      {side.unjudged === 0 ? null : (
        <span className="block text-small text-text-muted">
          판정 없음 {formatCount(side.unjudged)}
          {slotWords(rounds).unit}
        </span>
      )}
    </>
  );
}

function Plain({ children }: { readonly children: string }) {
  return <span className="font-mono text-mono">{children}</span>;
}

function rowsOf({ base, other, numbers }: EvaluationComparison): readonly NumberRow[] {
  const { accuracy, search_hit: search, source_hit: source, ungrounded } = numbers;
  const { failed, duration_ms: duration, tokens } = numbers;
  const baseUnit = slotWords(base.rounds).unit;
  const otherUnit = slotWords(other.rounds).unit;
  const unit = base.rounds > 1 || other.rounds > 1 ? "번" : "개";
  const ratios = [
    ["검색 적중", search],
    ["출처 적중", source],
    ["근거 없는 문장이 섞인 답", ungrounded],
  ] as const;
  return [
    {
      name: "정답률",
      other: <Accuracy side={accuracy.other} rounds={other.rounds} />,
      base: <Accuracy side={accuracy.base} rounds={base.rounds} />,
      difference: ratioDifference(accuracy.base, accuracy.other),
    },
    ...ratios.map(([name, one]) => ({
      name,
      other: <OptionalRatio ratio={one.other} />,
      base: <OptionalRatio ratio={one.base} />,
      difference: ratioDifference(one.base, one.other),
    })),
    {
      name: "실패",
      other: <Plain>{`${formatCount(failed.other)}${otherUnit}`}</Plain>,
      base: <Plain>{`${formatCount(failed.base)}${baseUnit}`}</Plain>,
      difference: countDifference(failed.difference, unit),
    },
    {
      name: "걸린 시간",
      other: <Plain>{formatDuration(duration.other)}</Plain>,
      base: <Plain>{formatDuration(duration.base)}</Plain>,
      difference: durationDifference(duration.difference),
    },
    {
      name: "토큰",
      other: <Plain>{formatCount(tokens.other)}</Plain>,
      base: <Plain>{formatCount(tokens.base)}</Plain>,
      difference: countDifference(tokens.difference, ""),
    },
  ];
}

export function ComparisonNumbers({ comparison }: { readonly comparison: EvaluationComparison }) {
  const rows = rowsOf(comparison);
  const other = comparison.other.model;
  const base = `기준 ${comparison.base.model}`;
  return (
    <>
      <table className="hidden w-full table-fixed border-collapse text-table @split:table">
        <caption className="sr-only">숫자</caption>
        <thead>
          <tr>
            <th scope="col" className={HEAD_CELL} style={{ width: "26%" }}>
              숫자
            </th>
            <th scope="col" className={`${HEAD_CELL} wrap-anywhere`} style={{ width: "27%" }}>
              {other}
            </th>
            <th scope="col" className={`${HEAD_CELL} wrap-anywhere`} style={{ width: "27%" }}>
              {base}
            </th>
            <th scope="col" className={HEAD_CELL}>
              기준과의 차이
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}>
              <th scope="row" className={`${CELL} text-left font-regular`}>
                {row.name}
              </th>
              <td className={CELL}>{row.other}</td>
              <td className={CELL}>{row.base}</td>
              <td className={CELL}>{row.difference}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul
        aria-label="숫자"
        className="m-0 flex list-none flex-col border-t border-border p-0 @split:hidden"
      >
        {rows.map((row) => (
          <li key={row.name} className="flex flex-col gap-1 border-b border-border py-3 text-table">
            <span className="flex items-baseline justify-between gap-3">
              <span className="font-medium">{row.name}</span>
              <span className="text-text-muted">{row.difference}</span>
            </span>
            <span className="wrap-anywhere">
              {other}: {row.other}
            </span>
            <span className="wrap-anywhere">
              {base}: {row.base}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
