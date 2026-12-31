// 판정 화면의 SWR 훅(answer-eval 티켓 22). 읽기 정책은 다른 평가 훅과 같은 `READ` 다. 쓰기 뒤에는 `reload` 가 목록, 답,
// 평가를 다시 읽어 판정을 센 숫자가 따라온다.

import { useMemo } from "react";
import useSWR, { type SWRResponse } from "swr";
import {
  type AnswerFilter,
  deleteVerdict,
  type EvaluationAnswer,
  type EvaluationAnswers,
  listEvaluationAnswers,
  readEvaluationAnswer,
  saveVerdict,
  type VerdictSave,
} from "../../../api/evaluations";
import { READ } from "../admin";
import { thenReload } from "./reload";

/** 판정할 답의 줄. 거르기를 바꾸는 동안 앞의 답이 남아 화면이 비지 않는다. 답의 `show` 가 지금 고른 것인지 쓰는 쪽이 본다. */
export function useEvaluationAnswers(
  id: string,
  show: AnswerFilter,
): SWRResponse<EvaluationAnswers, unknown> {
  return useSWR(["evaluation-answers", id, show], () => listEvaluationAnswers(id, show), {
    ...READ,
    keepPreviousData: true,
  });
}

/** 답 하나. `runId` 가 null 이면 부르지 않는다. 다른 답을 읽는 동안 앞의 답을 남기지 않는다(앞의 답에 저장하지 않게). */
export function useEvaluationAnswer(
  id: string,
  runId: string | null,
): SWRResponse<EvaluationAnswer, unknown> {
  return useSWR(
    runId === null ? null : ["evaluation-answer", id, runId],
    runId === null ? null : () => readEvaluationAnswer(id, runId),
    READ,
  );
}

/** 판정 화면의 쓰기. 응답 뒤에 다시 읽고, 그것이 끝나야 돌아온다. 실패해도 다시 읽고 실패를 그대로 던진다. */
export interface VerdictActions {
  readonly save: (runId: string, verdict: VerdictSave) => Promise<void>;
  readonly revert: (runId: string) => Promise<void>;
}

export function useVerdictActions(id: string, reload: () => Promise<unknown>): VerdictActions {
  return useMemo(() => {
    const after = thenReload(reload);
    return {
      save: (runId, verdict) => after(() => saveVerdict(id, runId, verdict)),
      revert: (runId) => after(() => deleteVerdict(id, runId)),
    };
  }, [id, reload]);
}
