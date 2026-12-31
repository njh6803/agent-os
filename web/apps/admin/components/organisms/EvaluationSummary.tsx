// 결과 화면의 요약 탭(answer-eval 티켓 20, 그림 run-b·run-m·run-live-sum·run-repeat). "숫자" 표, 반복한 평가의 한결같음,
// 유형별 비율, 검색 횟수의 분포다. "숫자"는 본문 칸이 `split` 이상이면 표, 미만이면 가로줄로 나눈 목록이다(평가 목록과
// 같은 갈래). 나머지 셋은 어느 폭에서나 표이고 좁으면 막대의 열을 숨긴다.
// 막대마다 숫자가 글자로 함께 있어 막대를 보지 못해도 읽힌다.
import type { ReactNode } from "react";
import type { EvaluationDetail } from "../../api/evaluations";
import { Bar } from "../molecules/Bar";
import { summaryRows, type SummaryRow, TYPE_NOTE } from "./evaluationRows";
import { countWord, formatCount, percentOf, slotWords } from "./evaluationText";

const HEAD_CELL =
  "h-row border-b border-border px-3 text-left text-small font-medium text-text-muted";
const CELL = "h-row border-b border-border px-3 py-1 align-middle wrap-anywhere";
/** 막대의 열은 좁은 폭에서 숨긴다. 숫자가 옆에 글자로 있다. */
const BAR_CELL = `${CELL} hidden @split:table-cell`;
const BAR_HEAD = `${HEAD_CELL} hidden @split:table-cell`;
const HEADING = "text-body font-semibold";
const NOTE = "text-small text-text-muted";

const VALUE = {
  number: "font-mono text-mono font-medium",
  word: "text-text-muted",
} as const satisfies Record<SummaryRow["face"], string>;

function Value({ row }: { readonly row: SummaryRow }) {
  return <span className={VALUE[row.face]}>{row.value}</span>;
}

/** 이름, 값, 무엇을 센 것인가의 표. 좁은 폭에서는 목록이다. 판정 화면의 끝난 화면도 쓴다. */
export function Numbers({
  rows,
  label = "숫자",
}: {
  readonly rows: readonly SummaryRow[];
  readonly label?: string;
}) {
  return (
    <>
      <table className="hidden w-full table-fixed border-collapse text-table @split:table">
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr>
            <th scope="col" className={HEAD_CELL} style={{ width: "24%" }}>
              숫자
            </th>
            <th scope="col" className={HEAD_CELL} style={{ width: "14%" }}>
              값
            </th>
            <th scope="col" className={HEAD_CELL}>
              무엇을 센 것인가
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}>
              <th scope="row" className={`${CELL} text-left font-regular`}>
                {row.name}
              </th>
              <td className={CELL}>
                <Value row={row} />
              </td>
              <td className={CELL}>{row.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul
        aria-label={label}
        className="m-0 flex list-none flex-col border-t border-border p-0 @split:hidden"
      >
        {rows.map((row) => (
          <li key={row.name} className="flex flex-col gap-1 border-b border-border py-3 text-table">
            <span className="flex items-baseline justify-between gap-3">
              <span className="font-medium">{row.name}</span>
              <Value row={row} />
            </span>
            <span className="text-text-muted">{row.note}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function Section({
  title,
  note,
  children,
}: {
  readonly title: string;
  readonly note: string | null;
  readonly children: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <h2 className={HEADING}>{title}</h2>
      {note === null ? null : <p className={NOTE}>{note}</p>}
      {children}
    </section>
  );
}

/** "85% 22 / 26". 분모가 0이면 "없음 0 / 0"이다. */
function RatioText({
  numerator,
  denominator,
}: {
  readonly numerator: number;
  readonly denominator: number;
}) {
  return (
    <>
      {denominator === 0 ? (
        <span className="text-text-muted">없음</span>
      ) : (
        <span className="font-mono text-mono font-medium">
          {percentOf(numerator, denominator)}%
        </span>
      )}{" "}
      <span className="text-text-muted">
        {formatCount(numerator)} / {formatCount(denominator)}
      </span>
    </>
  );
}

function Types({ types }: { readonly types: NonNullable<EvaluationDetail["numbers"]["types"]> }) {
  return (
    <Section title="유형별 기대대로 답한 비율" note={TYPE_NOTE}>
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
              비율
            </th>
          </tr>
        </thead>
        <tbody>
          {types.map((one) => (
            <tr key={one.type ?? ""}>
              <th scope="row" className={`${CELL} text-left font-regular`}>
                {one.type ?? "유형 없음"}
              </th>
              <td className={BAR_CELL}>
                <Bar value={one.numerator} max={one.denominator} />
              </td>
              <td className={CELL}>
                <RatioText numerator={one.numerator} denominator={one.denominator} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

function SearchCounts({
  counts,
}: {
  readonly counts: NonNullable<EvaluationDetail["numbers"]["search_counts"]>;
}) {
  if (counts.length === 0) {
    return (
      <Section title="검색 횟수" note={null}>
        <p className="text-body text-text-muted">검색 횟수를 센 실행이 없다</p>
      </Section>
    );
  }
  const total = counts.reduce((sum, one) => sum + one.runs, 0);
  const most = Math.max(...counts.map((one) => one.runs));
  return (
    <Section
      title="검색 횟수"
      note={`끝난 실행 ${formatCount(total)}번이 검색 도구를 몇 번 불렀는지 센다.`}
    >
      <table className="w-full table-fixed border-collapse text-table">
        <caption className="sr-only">검색 횟수</caption>
        <thead>
          <tr>
            <th scope="col" className={HEAD_CELL}>
              횟수
            </th>
            <th scope="col" className={BAR_HEAD}>
              <span className="sr-only">막대</span>
            </th>
            <th scope="col" className={HEAD_CELL}>
              실행 수
            </th>
          </tr>
        </thead>
        <tbody>
          {counts.map((one) => (
            <tr key={one.searches}>
              <th scope="row" className={`${CELL} text-left font-regular`}>
                {one.or_more ? `${String(one.searches)}회 이상` : `${String(one.searches)}회`}
              </th>
              <td className={BAR_CELL}>
                <Bar value={one.runs} max={most} />
              </td>
              <td className={CELL}>
                <span className="font-mono text-mono">{formatCount(one.runs)}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

/** 반복한 평가에서 모든 회차의 결과가 같았던 항목의 비율(그림 run-repeat). 셀 항목이 없는 검사의 줄은 서지 않는다. */
function Consistency({
  rounds,
  consistency,
}: {
  readonly rounds: number;
  readonly consistency: NonNullable<EvaluationDetail["numbers"]["consistency"]>;
}) {
  const times = `${countWord(rounds)} ${slotWords(rounds).unit}`;
  const rows = [
    { name: "검색 적중", ratio: consistency.search_hit, lead: `${times} 모두 끝난` },
    { name: "출처 적중", ratio: consistency.source_hit, lead: `${times} 모두 끝난` },
    { name: "도구 호출 검사", ratio: consistency.tool_check, lead: `${times} 모두 끝난` },
    { name: "글귀 검사", ratio: consistency.phrase_check, lead: `${times} 모두 끝난` },
    { name: "모델의 판정", ratio: consistency.verdict, lead: "판정 기준이 있는" },
  ].filter((row) => row.ratio.denominator > 0);
  const note = `같은 질문을 ${times} 돌려 ${times}의 결과가 모두 같았던 항목의 비율이다. 모델의 판정만 견주고 사람이 고친 것은 보지 않는다.`;
  // 모든 실행이 실패하면 견줄 항목이 검사마다 0개다. 줄 없는 표를 세우지 않는다
  if (rows.length === 0) {
    return (
      <Section title="한결같음" note={note}>
        <p className="text-body text-text-muted">{times} 모두의 결과가 있는 항목이 없다.</p>
      </Section>
    );
  }
  return (
    <Section title="한결같음" note={note}>
      <table className="w-full table-fixed border-collapse text-table">
        <caption className="sr-only">한결같음</caption>
        <thead>
          <tr>
            <th scope="col" className={HEAD_CELL} style={{ width: "28%" }}>
              검사
            </th>
            <th scope="col" className={BAR_HEAD}>
              <span className="sr-only">막대</span>
            </th>
            <th scope="col" className={HEAD_CELL} style={{ width: "20%" }}>
              비율
            </th>
            <th scope="col" className={HEAD_CELL}>
              무엇을 센 것인가
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ name, ratio, lead }) => (
            <tr key={name}>
              <th scope="row" className={`${CELL} text-left font-regular`}>
                {name}
              </th>
              <td className={BAR_CELL}>
                <Bar value={ratio.numerator} max={ratio.denominator} />
              </td>
              <td className={CELL}>
                <span className="font-mono text-mono font-medium">
                  {percentOf(ratio.numerator, ratio.denominator)}%
                </span>
              </td>
              <td className={CELL}>
                {lead} {formatCount(ratio.denominator)}개 가운데 {formatCount(ratio.numerator)}개
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

export function EvaluationSummary({ detail }: { readonly detail: EvaluationDetail }) {
  const { numbers, rounds } = detail;
  return (
    <div className="flex flex-col gap-6">
      <Numbers rows={summaryRows(detail)} />
      {numbers.consistency === null ? null : (
        <Consistency rounds={rounds} consistency={numbers.consistency} />
      )}
      {numbers.types === null && numbers.search_counts === null ? null : (
        <div className="grid grid-cols-1 gap-6 @split:grid-cols-2">
          {numbers.types === null ? null : <Types types={numbers.types} />}
          {numbers.search_counts === null ? null : <SearchCounts counts={numbers.search_counts} />}
        </div>
      )}
    </div>
  );
}
