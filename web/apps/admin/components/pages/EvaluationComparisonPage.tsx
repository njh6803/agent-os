"use client";

// 평가 둘 견주기 화면(answer-eval 티켓 23, 주소 `/evals/compare?base=…&other=…`). 평가 목록 전부와, 주소에 둘이 다 있으면
// 견주기를 읽어 `EvaluationComparison` 에 넘긴다. 고른 것은 주소의 질의에 적어, 연 화면의 주소를 다른 운영자에게 보내면 같은
// 견주기가 열린다. 화면은 저절로 바뀌지 않는다. "새로 고침"은 둘 다 다시 읽는다.

import { useCallback } from "react";
import {
  comparisonReportOf,
  useAllEvaluations,
  useComparison,
} from "../../hooks/queries/evaluations";
import { useMe } from "../../hooks/queries/session";
import { useQueryValue } from "../../hooks/useAddressQuery";
import { EvaluationComparison } from "../organisms/EvaluationComparison";
import { evaluationPermissions } from "../organisms/permissions";
import { AdminScreen } from "./AdminScreen";

export function EvaluationComparisonPage() {
  return (
    <AdminScreen current="evals">
      <ConnectedComparison />
    </AdminScreen>
  );
}

/** 빈 질의는 고르지 않은 것이다. */
function chosen(value: string | null): string | null {
  return value === "" ? null : value;
}

/** 로그인한 계정을 읽은 뒤에만 서므로(`AdminScreen`) 단계를 알고 있다. */
function ConnectedComparison() {
  const me = useMe();
  const [baseQuery, setBase] = useQueryValue("base");
  const [otherQuery, setOther] = useQueryValue("other");
  const base = chosen(baseQuery);
  const other = chosen(otherQuery);
  const list = useAllEvaluations();
  const compared = useComparison(base, other);
  const picked = base !== null && other !== null;
  const { mutate: reloadList } = list;
  const { mutate: reloadCompared } = compared;
  const onRefresh = useCallback(() => {
    void Promise.all([reloadList(), reloadCompared()]);
  }, [reloadList, reloadCompared]);
  if (me.data === undefined) {
    return null;
  }
  const found = picked ? compared.data : null;
  return (
    <EvaluationComparison
      data={list.data === undefined ? undefined : found}
      // 고르는 칸이 서기 전의 견주기 실패는 목록이 온 뒤에 보인다. 먼저 보이면 목록의 실패로 읽힌다
      error={list.error ?? (list.data === undefined ? undefined : compared.error)}
      isValidating={list.isValidating || compared.isValidating}
      onRefresh={onRefresh}
      rows={list.error === undefined ? list.data : undefined}
      base={base}
      other={other}
      onPick={(side, id) => {
        (side === "base" ? setBase : setOther)(id);
      }}
      onSwap={() => {
        setBase(other);
        setOther(base);
      }}
      permissions={evaluationPermissions(me.data.tier)}
      download={base === null || other === null ? null : comparisonReportOf({ base, other })}
    />
  );
}
