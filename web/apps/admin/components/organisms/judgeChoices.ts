// 판정 화면에서 어느 답을 여는지의 판단(answer-eval 티켓 22). 주소의 질의(`show`, `answer`)와 읽은 목록만으로 정하는 순수
// 함수들이다. 여는 답(`judgeSelection`)은 pages 가 읽기 전에 알아야 해 pages 가 부르고, 거르기의 이름과 앞뒤의 답은
// organisms 가 쓴다.

import type {
  AnswerFilter,
  EvaluationAnswerRow,
  EvaluationAnswers,
  EvaluationDetail,
} from "../../api/evaluations";

export const FILTERS = [
  { value: "all", label: "모두" },
  { value: "unseen", label: "사람이 보지 않은 것" },
  { value: "incorrect", label: "틀림" },
  { value: "unjudged", label: "판정 없음" },
] as const satisfies readonly { readonly value: AnswerFilter; readonly label: string }[];

/** 주소의 `show` 질의. 모르는 값은 "모두"다. */
export function answerFilter(query: string | null): AnswerFilter {
  return FILTERS.find((filter) => filter.value === query)?.value ?? "all";
}

/** 사람의 판정을 적을 수 있는 상태(명세 "언제 적나"). 그 밖은 도는 중, 기다리는 중, 중지하는 중이다. */
export function isSettled(state: EvaluationDetail["state"]): boolean {
  return state === "finished" || state === "interrupted";
}

/**
 * 화면이 여는 것. `done` 은 모든 답을 사람이 봤고 여는 답을 고르지 않은 끝난 화면이다. `answer` 의 `selected` 는 여는 답의
 * 실행이고, 아직 목록을 읽지 못했거나 걸리는 답이 없으면 null 이다.
 */
export type JudgeSelection =
  { readonly view: "done" } | { readonly view: "answer"; readonly selected: string | null };

/**
 * `answers` 는 지금 거르기의 답일 때만 준다. 주소가 실행을 가리키면 목록에 없어도 그 답을 연다. 끝난 화면은 평가가 끝났거나
 * 중단됐을 때(`settled`)만 선다. 다시 돌리는 동안에는 새 답이 남아 있을 수 있다.
 */
export function judgeSelection({
  answers,
  answerQuery,
  settled,
}: {
  readonly answers: EvaluationAnswers | undefined;
  readonly answerQuery: string | null;
  readonly settled: boolean;
}): JudgeSelection {
  if (answerQuery !== null) {
    return { view: "answer", selected: answerQuery };
  }
  if (answers === undefined) {
    return { view: "answer", selected: null };
  }
  if (settled && answers.counts.all > 0 && answers.counts.unseen === 0) {
    return { view: "done" };
  }
  return { view: "answer", selected: answers.answers[0]?.run_id ?? null };
}

export interface Neighbors {
  readonly previous: string | null;
  readonly next: string | null;
}

/** 목록에서 그 답의 앞과 뒤. 목록에 없는 답(주소로 연 것, 저장해 거르기에서 빠진 것)이면 뒤는 첫 답이다. */
export function neighborsOf(rows: readonly EvaluationAnswerRow[], runId: string): Neighbors {
  const at = rows.findIndex((row) => row.run_id === runId);
  return {
    previous: at > 0 ? (rows[at - 1]?.run_id ?? null) : null,
    next: rows[at + 1]?.run_id ?? null,
  };
}

/**
 * "저장하고 다음"이 여는 답. 저장하기 전의 목록에서 뒤의 답이고, 끝이면 사람이 아직 보지 않은 첫 답이다. 둘 다 없으면
 * null 이고 그 답에 머문다.
 */
export function afterSave(rows: readonly EvaluationAnswerRow[], runId: string): string | null {
  const { next } = neighborsOf(rows, runId);
  return (
    next ?? rows.find((row) => row.human_verdict === null && row.run_id !== runId)?.run_id ?? null
  );
}
