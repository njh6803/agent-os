// 견주기 화면의 유형별 비율(그림 compare). 유형마다 막대 둘이다. 견줄 평가는 채운 막대, 기준은 테두리 막대이고 위의 두 이름표가
// 그것을 말한다. 막대 열은 좁은 폭에서 숨기고 숫자는 늘 글자로 있다.
import type { EvaluationComparison } from "../../api/evaluations";
import { Bar } from "../molecules/Bar";
import { OptionalRatio } from "./RatioText";

const HEAD_CELL =
  "h-row border-b border-border px-3 text-left text-small font-medium text-text-muted wrap-anywhere";
const CELL = "h-row border-b border-border px-3 py-1 align-middle wrap-anywhere";
const BAR_CELL = `${CELL} hidden @split:table-cell`;
const BAR_HEAD = `${HEAD_CELL} hidden @split:table-cell`;

function Legend({ other, base }: { readonly other: string; readonly base: string }) {
  return (
    <div aria-hidden="true" className="hidden gap-4 text-small text-text-muted @split:flex">
      <span className="flex items-center gap-2">
        <span className="block w-8">
          <Bar value={1} max={1} />
        </span>
        {other}
      </span>
      <span className="flex items-center gap-2">
        <span className="block w-8">
          <Bar value={1} max={1} kind="outline" />
        </span>
        {base}
      </span>
    </div>
  );
}

export function ComparisonTypes({ comparison }: { readonly comparison: EvaluationComparison }) {
  const other = comparison.other.model;
  const base = `기준 ${comparison.base.model}`;
  if (comparison.types.length === 0) {
    return null;
  }
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <h2 className="text-body font-semibold">유형별 기대대로 답한 비율</h2>
      <Legend other={other} base={base} />
      <table className="w-full table-fixed border-collapse text-table">
        <caption className="sr-only">유형별 기대대로 답한 비율</caption>
        <thead>
          <tr>
            <th scope="col" className={HEAD_CELL}>
              유형
            </th>
            <th scope="col" className={BAR_HEAD}>
              <span className="sr-only">막대</span>
            </th>
            <th scope="col" className={HEAD_CELL}>
              {other}
            </th>
            <th scope="col" className={HEAD_CELL}>
              {base}
            </th>
          </tr>
        </thead>
        <tbody>
          {comparison.types.map((one) => (
            <tr key={one.type ?? ""}>
              <th scope="row" className={`${CELL} text-left font-regular`}>
                {one.type ?? "유형 없음"}
              </th>
              <td className={BAR_CELL}>
                <span className="flex flex-col gap-1">
                  <Bar value={one.other?.numerator ?? 0} max={one.other?.denominator ?? 0} />
                  <Bar
                    value={one.base?.numerator ?? 0}
                    max={one.base?.denominator ?? 0}
                    kind="outline"
                  />
                </span>
              </td>
              <td className={CELL}>
                <OptionalRatio ratio={one.other} />
              </td>
              <td className={CELL}>
                <OptionalRatio ratio={one.base} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
