"use client";

// 평가 하나의 결과 화면(answer-eval 티켓 20, 주소 `/evals/<평가>`). 그 평가를 읽어 `EvaluationResult` 에 넘긴다. 탭은 주소의
// 질의(`?tab=conditions`)에 적어, 연 화면의 주소를 다른 운영자에게 보내면 같은 탭이 열린다. 화면은 저절로 바뀌지 않는다.
// "새로 고침", 다시 열기, 창으로 돌아오기, 쓰기 직후에 다시 읽는다(명세 "상태와 차례").

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { useEvaluation, useEvaluationActions } from "../../hooks/queries/evaluations";
import { evaluationReportOf } from "../../hooks/queries/evaluations";
import { useMe } from "../../hooks/queries/session";
import { useQueryValue } from "../../hooks/useAddressQuery";
import { EvaluationResult, type EvaluationResultTab } from "../organisms/EvaluationResult";
import { evaluationPermissions } from "../organisms/permissions";
import { AdminScreen } from "./AdminScreen";
import { readOf } from "./read";
import { decodeSegment } from "./segment";

export function EvaluationResultPage({ id }: { readonly id: string }) {
  return (
    <AdminScreen current="evals">
      <ConnectedResult id={decodeSegment(id) ?? id} />
    </AdminScreen>
  );
}

/** 로그인한 계정을 읽은 뒤에만 서므로(`AdminScreen`) 단계를 알고 있다. */
function ConnectedResult({ id }: { readonly id: string }) {
  const router = useRouter();
  const me = useMe();
  const read = useEvaluation(id);
  const [query, setQuery] = useQueryValue("tab");
  const tab: EvaluationResultTab = query === "conditions" ? "conditions" : "summary";
  const { mutate } = read;
  const reload = useCallback(() => mutate(), [mutate]);
  const actions = useEvaluationActions(reload);
  if (me.data === undefined) {
    return null;
  }
  return (
    <EvaluationResult
      {...readOf(read)}
      tab={tab}
      onTabChange={(next) => {
        setQuery(next === "summary" ? null : next);
      }}
      permissions={evaluationPermissions(me.data.tier)}
      actions={actions}
      onCompare={() => {
        router.push(`/evals/compare?other=${encodeURIComponent(id)}`);
      }}
      download={evaluationReportOf(id)}
    />
  );
}
