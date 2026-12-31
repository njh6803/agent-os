"use client";

// 평가 메뉴의 첫 화면(answer-eval 티켓 16). 평가 목록과 평가 세트 목록을 읽어 `EvaluationHome` 에 넘긴다. 탭은 주소의 질의
// (`?tab=sets`)에 적어, 연 화면의 주소를 다른 운영자에게 보내면 같은 탭이 열린다. 화면은 저절로 바뀌지 않는다. "새로
// 고침", 다시 열기, 창으로 돌아오기가 다시 읽는다(명세 "상태와 차례").

import { useCallback } from "react";
import {
  useEvaluationActions,
  useEvaluationList,
  useEvaluationSets,
  useSetFileActions,
} from "../../hooks/queries/evaluations";
import { useMe } from "../../hooks/queries/session";
import { useQueryValue } from "../../hooks/useAddressQuery";
import { EvaluationHome, type EvaluationTab } from "../organisms/EvaluationHome";
import { evaluationPermissions } from "../organisms/permissions";
import { AdminScreen } from "./AdminScreen";
import { readOf } from "./read";

export function EvalsPage() {
  return (
    <AdminScreen current="evals">
      <ConnectedEvaluations />
    </AdminScreen>
  );
}

/** 로그인한 계정을 읽은 뒤에만 서므로(`AdminScreen`) 단계를 알고 있다. */
function ConnectedEvaluations() {
  const me = useMe();
  const list = useEvaluationList();
  const sets = useEvaluationSets();
  const [query, setQuery] = useQueryValue("tab");
  const tab: EvaluationTab = query === "sets" ? "sets" : "evaluations";
  const { mutate: reloadList } = list;
  const { mutate: reloadSets } = sets;
  const reload = useCallback(
    () => Promise.all([reloadList(), reloadSets()]),
    [reloadList, reloadSets],
  );
  const actions = useEvaluationActions(reload);
  const upload = useSetFileActions(reload);
  if (me.data === undefined) {
    return null;
  }
  return (
    <EvaluationHome
      {...readOf({
        data: list.data,
        error: list.error,
        isValidating: list.isValidating || sets.isValidating,
        mutate: reload,
      })}
      sets={{ data: sets.data, error: sets.error }}
      tab={tab}
      onTabChange={(next) => {
        setQuery(next === "evaluations" ? null : next);
      }}
      permissions={evaluationPermissions(me.data.tier)}
      actions={actions}
      upload={upload}
      onMore={() => {
        void list.setSize((size) => size + 1);
      }}
    />
  );
}
