// 비율 하나의 글(answer-eval 명세 "셈"). 결과 화면의 요약 탭과 견주기 화면이 함께 쓴다.
import { formatCount, percentOf } from "./evaluationText";

/** "85% 22 / 26". 분모가 0이면 "없음 0 / 0"이다. */
export function RatioText({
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

/** 그 값이 없는 쪽(분모를 셀 수 없는 평가, 그 유형이 없는 판)은 "없음"이다. */
export function OptionalRatio({
  ratio,
}: {
  readonly ratio: { readonly numerator: number; readonly denominator: number } | null;
}) {
  if (ratio === null) {
    return <span className="text-text-muted">없음</span>;
  }
  return <RatioText numerator={ratio.numerator} denominator={ratio.denominator} />;
}
