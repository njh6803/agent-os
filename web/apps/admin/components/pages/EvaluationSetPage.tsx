"use client";

// 평가 세트 하나의 화면(answer-eval 티켓 17). 주소의 세트 조각을 라우트가 그대로 넘긴다. 판과 보기는 주소의 질의
// (`?version=2&view=settings`)에 적어, 연 화면의 주소를 다른 운영자에게 보내면 같은 화면이 열린다. 판의 질의가 0 으로
// 시작하지 않는 숫자열이 아니면 최신 판으로 읽는다. 고친 것을 저장하는 일(티켓 18)은 여기서 훅을 넘기고, 고치는 단추를
// 보일지는 계정의 '평가 관리' 권한이 정한다.

import { useEvaluationSet, useSaveEvaluationSet } from "../../hooks/queries/evaluations";
import { useMe } from "../../hooks/queries/session";
import { useQueryValue } from "../../hooks/useAddressQuery";
import { FailureAlert } from "../molecules/FailureAlert";
import { EvaluationSetDetail } from "../organisms/EvaluationSetDetail";
import { evaluationPermissions } from "../organisms/permissions";
import { AdminScreen } from "./AdminScreen";
import { readOf } from "./read";
import { decodeSegment } from "./segment";

interface EvaluationSetPageProps {
  /** 주소의 조각 그대로다. 퍼센트 인코딩이 풀리지 않았을 수 있다. */
  readonly setId: string;
}

export function EvaluationSetPage({ setId }: EvaluationSetPageProps) {
  const decoded = decodeSegment(setId);
  return (
    <AdminScreen current="evals">
      {decoded === null ? (
        <FailureAlert
          title="평가 세트를 읽지 못했다"
          message={`주소를 풀 수 없다: ${setId}`}
          requestId={null}
        />
      ) : (
        <ConnectedEvaluationSet key={decoded} setId={decoded} />
      )}
    </AdminScreen>
  );
}

function versionOf(query: string | null): number | null {
  return query !== null && /^[1-9]\d*$/u.test(query) ? Number(query) : null;
}

/** 주소를 푼 뒤, 로그인한 계정을 읽은 뒤에만 서므로 읽기도 그때 시작한다. */
function ConnectedEvaluationSet({ setId }: { readonly setId: string }) {
  const [versionQuery, setVersionQuery] = useQueryValue("version");
  const [viewQuery, setViewQuery] = useQueryValue("view");
  const version = versionOf(versionQuery);
  const set = useEvaluationSet(setId, version);
  const me = useMe();
  const save = useSaveEvaluationSet(setId);
  if (me.data === undefined) {
    return null;
  }
  return (
    <EvaluationSetDetail
      {...readOf(set)}
      version={version}
      view={viewQuery === "settings" ? "settings" : "items"}
      onVersionChange={(next) => {
        setVersionQuery(next === null ? null : String(next));
      }}
      onViewChange={(next) => {
        setViewQuery(next === "settings" ? "settings" : null);
      }}
      manage={evaluationPermissions(me.data.tier).manage}
      onSave={save}
    />
  );
}
