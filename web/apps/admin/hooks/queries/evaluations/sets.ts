// 평가 세트 하나의 읽기와 저장(answer-eval 티켓 17·18), 파일 올리기의 쓰기(티켓 17), 빈 세트 만들기(티켓 27). 컴포넌트는
// useSWR 이나 요청 함수를 직접 부르지 않고 이 훅을 쓴다. 읽기 정책은 다른 도메인과 함께 쓰는 `READ` 다.

import { useCallback, useMemo } from "react";
import useSWR, { type SWRResponse, useSWRConfig } from "swr";
import {
  checkEvaluationSetFile,
  createEvaluationSet,
  type EvaluationSetSave,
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

/**
 * 화면에서 고친 것을 저장한다(answer-eval 티켓 18). 성공하면 최신 판의 캐시를 저장된 판으로 바꿔, 고친 것을 비운 화면이 앞 판을
 * 잠깐 보이지 않는다. 거절당하면 화면에 떠 있는 그 세트의 읽기를 다시 읽어 그사이 바뀐 판 번호와 이름을 알고 실패를 던진다.
 */
export function useSaveEvaluationSet(id: string): (body: EvaluationSetSave) => Promise<void> {
  const { mutate } = useSWRConfig();
  return useCallback(
    async (body: EvaluationSetSave) => {
      let saved: EvaluationSetVersion;
      try {
        saved = await updateEvaluationSet(id, body);
      } catch (cause) {
        // mutate 는 다시 읽기의 실패를 던지지 않고 그 키의 error 로 둔다.
        await mutate((key) => Array.isArray(key) && key[0] === "evaluation-set" && key[1] === id);
        throw cause;
      }
      await mutate(["evaluation-set", id, null], saved, { revalidate: false });
    },
    [id, mutate],
  );
}

/**
 * 이름만 적어 빈 평가 세트를 만든다(answer-eval 티켓 27). 생성 타입이 항목과 설정을 꼭 요구해, 서버가 빠진 자리에 두는 것과
 * 같은 빈 값을 보낸다. 겹친 이름으로 거절당해도 `reload` 로 평가 목록과 세트 목록을 다시 읽고 실패를 던진다.
 */
export function useCreateEvaluationSet(
  reload: () => Promise<unknown>,
): (name: string) => Promise<EvaluationSetVersion> {
  return useCallback(
    async (name: string) => {
      // mutate 는 다시 읽기의 실패를 던지지 않고 그 키의 error 로 둔다. 그래서 이 finally 가 try 의 실패를 덮지 않는다.
      try {
        return await createEvaluationSet({
          name,
          settings: {
            reading: {
              tool: "",
              document: "",
              text: "",
              title: "",
              updated_at: "",
              source_line: "",
            },
            judging_instructions: "",
          },
          items: [],
        });
      } finally {
        await reload();
      }
    },
    [reload],
  );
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
