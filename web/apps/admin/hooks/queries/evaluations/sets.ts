// 평가 세트 하나의 읽기와 파일 올리기의 쓰기(answer-eval 티켓 17). 컴포넌트는 useSWR 이나 요청 함수를 직접 부르지 않고 이
// 훅을 쓴다. 읽기 정책은 다른 도메인과 함께 쓰는 `READ` 다.

import { useMemo } from "react";
import useSWR, { type SWRResponse } from "swr";
import {
  checkEvaluationSetFile,
  createEvaluationSet,
  type EvaluationSetVersion,
  readEvaluationSet,
  type SaveTarget,
  type SetFileCheck,
  updateEvaluationSet,
} from "../../../api/evaluations";
import { READ } from "../admin";

/**
 * 판 하나. `version` 이 null 이면 최신 판이다. 판을 바꾸는 동안 앞 판을 남겨 두어, 판을 고르는 칸이 사라졌다 다시 서며
 * 포커스를 잃지 않는다. 머리의 진행 표시가 다시 확인하는 중임을 알린다.
 */
export function useEvaluationSet(
  id: string,
  version: number | null,
): SWRResponse<EvaluationSetVersion, unknown> {
  return useSWR(["evaluation-set", id, version] as const, () => readEvaluationSet(id, version), {
    ...READ,
    keepPreviousData: true,
  });
}

export interface SetFileActions {
  readonly check: (text: string, setId: string | null) => Promise<SetFileCheck>;
  readonly save: (target: SaveTarget, checked: SetFileCheck) => Promise<void>;
}

/** `reload` 는 평가 목록과 세트 목록을 다시 읽는다. 저장이 거절당해도 읽어, 그사이 바뀐 판 번호를 안다. */
export function useSetFileActions(reload: () => Promise<unknown>): SetFileActions {
  return useMemo(
    () => ({
      check: checkEvaluationSetFile,
      async save(target: SaveTarget, checked: SetFileCheck): Promise<void> {
        const content = { settings: checked.settings, items: checked.items };
        // mutate 는 다시 읽기의 실패를 던지지 않고 그 키의 error 로 둔다. 그래서 이 finally 가 try 의 실패를 덮지 않는다.
        try {
          if (target.kind === "new") {
            await createEvaluationSet({ name: target.name, ...content });
          } else {
            await updateEvaluationSet(target.setId, {
              base_version: target.baseVersion,
              base_name: target.baseName,
              name: target.baseName,
              ...content,
            });
          }
        } finally {
          await reload();
        }
      },
    }),
    [reload],
  );
}
