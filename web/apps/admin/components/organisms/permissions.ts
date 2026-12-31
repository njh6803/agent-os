// 계정의 단계에서 평가 화면의 권한을 내는 함수 하나(answer-eval 명세 "화면", "관리 경로와 권한"). 화면은 이 참과 거짓을
// props 로 받고, 거짓이면 그 단추를 보이지 않는다. 막는 것은 서버의 403 이고 화면은 헛되이 누르지 않게 할 뿐이다.
//
// 지금은 두 단계의 계정이 두 권한을 모두 가진다(ADR 0069, `agent_os.http.permissions`). 권한을 나누는 admin-roles 가 이
// 함수를 바꾼다. 그 앞에는 거짓을 보는 시험과 사진이 이 함수를 가짜로 바꾸거나 값을 바로 준다.

import type { Me } from "../../api/session";

export interface EvaluationPermissions {
  /** '평가 관리'(`manage_evaluations`). 시작, 중지, 이어 돌리기, 다시 돌리기, 지우기가 여기 든다. */
  readonly manage: boolean;
  /** '승인 결정'. 미리 승인한 도구가 있는 평가의 이어 돌리기와 다시 돌리기에는 이것도 있어야 한다. */
  readonly decideApprovals: boolean;
}

const BY_TIER = {
  system_admin: { manage: true, decideApprovals: true },
  admin: { manage: true, decideApprovals: true },
} as const satisfies Record<Me["tier"], EvaluationPermissions>;

export function evaluationPermissions(tier: Me["tier"]): EvaluationPermissions {
  return BY_TIER[tier];
}
