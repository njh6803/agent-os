"use client";

// 판정 화면(answer-eval 티켓 22, 주소 `/evals/<평가>/judge`). 평가와 판정할 답의 목록과 연 답 하나를 읽어 `EvaluationJudge`
// 에 넘긴다. 거르기(`?show=`)와 연 답(`?answer=`)은 주소의 질의에 적어, 그 주소를 받은 다른 운영자에게 같은 답이 열린다.
// 화면은 저절로 바뀌지 않는다. "새로 고침", 다시 열기, 창으로 돌아오기, 쓰기 직후에 다시 읽는다.

import { useCallback, useEffect } from "react";
import {
  useEvaluation,
  useEvaluationAnswer,
  useEvaluationAnswers,
  useVerdictActions,
} from "../../hooks/queries/evaluations";
import { useMe } from "../../hooks/queries/session";
import { useQueryValue } from "../../hooks/useAddressQuery";
import { EvaluationJudge, type JudgeData } from "../organisms/EvaluationJudge";
import { answerFilter, isSettled, judgeSelection } from "../organisms/judgeChoices";
import { evaluationPermissions } from "../organisms/permissions";
import type { ReadState } from "../organisms/ReadSection";
import { AdminScreen } from "./AdminScreen";
import { readOf } from "./read";
import { decodeSegment } from "./segment";

export function EvaluationJudgePage({ id }: { readonly id: string }) {
  return (
    <AdminScreen current="evals">
      <ConnectedJudge id={decodeSegment(id) ?? id} />
    </AdminScreen>
  );
}

/** 로그인한 계정을 읽은 뒤에만 서므로(`AdminScreen`) 단계를 알고 있다. */
function ConnectedJudge({ id }: { readonly id: string }) {
  const me = useMe();
  const [showQuery, setShowQuery] = useQueryValue("show");
  const [answerQuery, setAnswerQuery] = useQueryValue("answer");
  const show = answerFilter(showQuery);
  const evaluation = useEvaluation(id);
  const answers = useEvaluationAnswers(id, show);
  const list = readOf(answers);
  const detail = readOf(evaluation);
  const selection = judgeSelection({
    answers: list.data?.show === show ? list.data : undefined,
    answerQuery,
    settled: detail.data !== undefined && isSettled(detail.data.state),
  });
  const selected = selection.view === "answer" ? selection.selected : null;
  // 저절로 연 첫 답도 주소에 적는다. 그 주소를 받은 사람에게 같은 답이 열리고, 다른 사람의 저장으로 목록이 바뀌어도
  // 보던 답이 바뀌지 않는다. 평가를 읽는 동안(처음이든 다시 확인이든)에는 적지 않는다. 읽고 보니 끝난 평가면 첫 답이
  // 아니라 끝난 화면이 설 수 있다
  const fresh = !detail.isValidating;
  useEffect(() => {
    if (fresh && answerQuery === null && selected !== null) {
      setAnswerQuery(selected);
    }
  }, [fresh, answerQuery, selected, setAnswerQuery]);
  const one = useEvaluationAnswer(id, selected);
  const current = readOf(one);
  const { mutate: reloadEvaluation } = evaluation;
  const { mutate: reloadAnswers } = answers;
  const { mutate: reloadAnswer } = one;
  const reload = useCallback(
    () => Promise.all([reloadEvaluation(), reloadAnswers(), reloadAnswer()]),
    [reloadEvaluation, reloadAnswers, reloadAnswer],
  );
  const actions = useVerdictActions(id, reload);
  if (me.data === undefined) {
    return null;
  }
  const read: ReadState<JudgeData> = {
    data:
      detail.data === undefined || list.data === undefined
        ? undefined
        : { detail: detail.data, answers: list.data },
    error: detail.error ?? list.error,
    isValidating: detail.isValidating || list.isValidating || current.isValidating,
    onRefresh: () => {
      void reload();
    },
  };
  return (
    <EvaluationJudge
      {...read}
      evaluationId={id}
      show={show}
      onShowChange={(next) => {
        setAnswerQuery(null);
        setShowQuery(next === "all" ? null : next);
      }}
      selection={selection}
      onSelect={setAnswerQuery}
      answer={current}
      permissions={evaluationPermissions(me.data.tier)}
      actions={actions}
    />
  );
}
