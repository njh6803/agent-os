// 견주기 화면의 차이와 결과의 말(answer-eval 명세 "평가 둘 견주기"). 견준 보고서(`agent_os.evaluation.comparison_layout`)와 같은
// 말과 같은 반올림이라, 화면과 내려받은 파일이 어긋나지 않는다. 차이는 견줄 평가에서 기준을 뺀 것이다.
import type { EvaluationComparison } from "../../api/evaluations";
import { formatCount, formatDuration } from "./evaluationText";

type Ratio = NonNullable<EvaluationComparison["numbers"]["search_hit"]["base"]>;
type Outcome = NonNullable<EvaluationComparison["items"][number]["base"]>;

/**
 * 비율의 차이를 백분율 점으로 적는다. 분모가 없는 쪽이 있으면 "-"이다. 서버의 `difference` 는 실수라 끝자리가 흔들릴 수 있어
 * 분자와 분모에서 다시 센다. 반올림해 0이 되는 차이는 같다고 적지 않는다.
 */
export function ratioDifference(base: Ratio | null, other: Ratio | null): string {
  if (base === null || other === null || base.denominator === 0 || other.denominator === 0) {
    return "-";
  }
  const cross = other.numerator * base.denominator - base.numerator * other.denominator;
  if (cross === 0) {
    return "같다";
  }
  const whole = base.denominator * other.denominator;
  const points = Math.floor((Math.abs(cross) * 200 + whole) / (2 * whole));
  const word = cross > 0 ? "높다" : "낮다";
  return points === 0 ? `1%p 미만 ${word}` : `${String(points)}%p ${word}`;
}

/** "2개 많다". `unit` 이 비면 수만 적는다(토큰). */
export function countDifference(difference: number, unit: string): string {
  if (difference === 0) {
    return "같다";
  }
  return `${formatCount(Math.abs(difference))}${unit} ${difference > 0 ? "많다" : "적다"}`;
}

/** 파이썬의 `round` 로 0초가 되는 차이(0.5초 이하)는 "1초 미만"이다. */
export function durationDifference(milliseconds: number): string {
  if (milliseconds === 0) {
    return "같다";
  }
  const word = milliseconds > 0 ? "길다" : "짧다";
  const size = Math.abs(milliseconds);
  return size <= 500 ? `1초 미만 ${word}` : `${formatDuration(size)} ${word}`;
}

export interface ResultWords {
  /** 화면에 함께 서는 아이콘. 없으면 글자만이다. */
  readonly icon: "check" | "x" | "circle-x" | null;
  readonly text: string;
}

/**
 * 항목 하나의 한쪽 결과. 판에 없으면 "이 판에 없음", 잴 수 있는 회차가 없으면 "잴 수 없음"이다. 1회면 맞음·틀림·실패, 여러
 * 회차면 "3번 가운데 2번 맞음"이다.
 */
export function resultWords(outcome: Outcome | null, rounds: number): ResultWords {
  if (outcome === null) {
    return { icon: null, text: "이 판에 없음" };
  }
  if (outcome.measured === 0) {
    return { icon: null, text: "잴 수 없음" };
  }
  if (rounds === 1) {
    if (outcome.failed > 0) {
      return { icon: "circle-x", text: "실패" };
    }
    return outcome.good > 0 ? { icon: "check", text: "맞음" } : { icon: "x", text: "틀림" };
  }
  const counted = `${formatCount(outcome.measured)}번 가운데 ${formatCount(outcome.good)}번 맞음`;
  return {
    icon: null,
    text: outcome.failed > 0 ? `${counted}, 실패 ${formatCount(outcome.failed)}번` : counted,
  };
}
