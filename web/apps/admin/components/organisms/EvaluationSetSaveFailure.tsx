// 평가 세트를 화면에서 저장하다 실패한 알림(answer-eval 티켓 18). 서버의 409 와 422 의 글을 그대로 보인다. 422 의 위치는
// `body.items.3.request` 같은 경로라, 몇 번째 항목인지를 보낸 때의 항목 번호로 바꿔 함께 적는다.

import { describeFailure, RequestFailure } from "../../api/failure";
import { FailureAlert } from "../molecules/FailureAlert";
import { fieldLabel } from "./setFile";

interface EvaluationSetSaveFailureProps {
  readonly cause: unknown;
  /** 보낸 때의 항목 번호들. 보낸 뒤 목록을 고쳐도 위치는 보낸 차례를 가리킨다. */
  readonly ids: readonly string[];
}

/** 위반의 자리를 화면의 말로 옮긴 머리. 본문 전체의 것이면 비어 있다. */
function placeOf(field: string, ids: readonly string[]): string {
  const [body, head, second, ...rest] = field.split(".");
  if (body !== "body") {
    return `${field}: `;
  }
  if (head === undefined) {
    return "";
  }
  if (head === "items") {
    if (second === undefined) {
      return "항목: ";
    }
    const id = ids[Number(second)];
    const item = `항목 ${id === undefined || id === "" ? `${String(Number(second) + 1)}번째` : id}`;
    return rest.length === 0 ? `${item}: ` : `${item}의 ${fieldLabel(rest.join("."))}: `;
  }
  if (head === "name") {
    return "이름: ";
  }
  return `${fieldLabel(field.slice("body.".length))}: `;
}

export function EvaluationSetSaveFailure({ cause, ids }: EvaluationSetSaveFailureProps) {
  const { message, requestId } = describeFailure(cause);
  const violations = cause instanceof RequestFailure ? (cause.envelope?.violations ?? []) : [];
  return (
    <FailureAlert title="평가 세트를 저장하지 못했다" message={message} requestId={requestId}>
      {violations.length === 0 ? null : (
        <ul className="m-0 list-disc pl-6">
          {violations.map((violation, index) => (
            <li key={`${violation.field} ${String(index)}`} className="wrap-anywhere">
              {`${placeOf(violation.field, ids)}${violation.message}`}
            </li>
          ))}
        </ul>
      )}
    </FailureAlert>
  );
}
