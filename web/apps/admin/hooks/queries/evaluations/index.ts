// 평가의 SWR 훅(answer-eval 티켓 16). 컴포넌트는 useSWR 이나 요청 함수를 직접 부르지 않고 이 훅을 쓴다. 읽기 정책은 다른
// 도메인과 함께 쓰는 `READ` 라, 도는 평가가 얼마나 끝났는지 알려고 저절로 다시 읽지 않는다(명세 "상태와 차례"). 화면 머리의
// "새로 고침"과 창으로 돌아온 때와 쓰기 직후에 다시 읽는다.

import { useCallback, useMemo } from "react";
import useSWR, { type SWRResponse, useSWRConfig } from "swr";
import useSWRInfinite, { type SWRInfiniteResponse } from "swr/infinite";
import {
  type EvaluationDetail,
  type EvaluationItemList,
  type EvaluationRun,
  type ItemFilter,
  type EvaluationAgent,
  type EvaluationPage,
  type EvaluationSet,
  type EvaluationSetVersion,
  type EvaluationStart,
  deleteEvaluation,
  deleteEvaluationSet,
  listEvaluationSets,
  listEvaluationItems,
  listEvaluations,
  readEvaluation,
  readEvaluationAgent,
  readEvaluationRun,
  readEvaluationSet,
  resumeEvaluation,
  retryEvaluation,
  startEvaluation,
  stopEvaluation,
} from "../../../api/evaluations";
import { READ } from "../admin";

export {
  comparisonReportOf,
  evaluationReportOf,
  useAllEvaluations,
  useComparison,
} from "./comparisons";
export {
  type SetFileActions,
  useCreateEvaluationSet,
  useEvaluationSet,
  useSaveEvaluationSet,
  useSetFileActions,
} from "./sets";

/** SWR 키. 쪽은 커서로 갈린다. 계정이 바뀌면 화면을 새로 불러와 캐시가 남지 않으므로 계정은 싣지 않는다. */
export const evaluationKeys = {
  page: (after: string | null) => ["evaluations", after] as const,
  sets: ["evaluation-sets"] as const,
  one: (id: string) => ["evaluation", id] as const,
  items: (id: string, show: ItemFilter) => ["evaluation-items", id, show] as const,
  run: (id: string, runId: string) => ["evaluation-run", id, runId] as const,
  set: (id: string, version: number | null, reading: number) =>
    ["evaluation-set", id, version, reading] as const,
  agent: (name: string) => ["evaluation-agent", name] as const,
};

/**
 * 평가 목록. 쪽을 잇고 다시 읽는 방식은 대화 목록과 같다. 새로 고침과 포커스와 더 보기는 본 쪽을 모두 차례로 다시 읽어,
 * 그 사이 새로 시작하거나 지워진 평가 때문에 옛 커서로 겹쳐 보이지 않는다.
 */
export function useEvaluationList(): SWRInfiniteResponse<EvaluationPage, unknown> {
  return useSWRInfinite(
    (index: number, previous: EvaluationPage | null) => {
      if (index === 0) {
        return evaluationKeys.page(null);
      }
      return previous === null || previous.next_cursor === null
        ? null
        : evaluationKeys.page(previous.next_cursor);
    },
    ([, after]) => listEvaluations(after),
    { ...READ, revalidateAll: true },
  );
}

/** 평가 하나의 결과. 목록과 같이 저절로 다시 읽지 않는다. */
export function useEvaluation(id: string): SWRResponse<EvaluationDetail, unknown> {
  return useSWR(evaluationKeys.one(id), () => readEvaluation(id), READ);
}

/** 평가의 항목. 거르기를 바꾸는 동안에는 앞의 답을 남겨 표가 비지 않는다. */
export function useEvaluationItems(
  id: string,
  show: ItemFilter,
): SWRResponse<EvaluationItemList, unknown> {
  return useSWR(evaluationKeys.items(id, show), () => listEvaluationItems(id, show), {
    ...READ,
    keepPreviousData: true,
  });
}

/** 실행 패널의 실행 하나. `runId` 가 null 이면 부르지 않는다. */
export function useEvaluationRun(
  id: string,
  runId: string | null,
): SWRResponse<EvaluationRun, unknown> {
  return useSWR(
    runId === null ? null : evaluationKeys.run(id, runId),
    runId === null ? null : () => readEvaluationRun(id, runId),
    READ,
  );
}

/**
 * 결과 화면이 보이는 읽기를 모두 다시 읽는다. 그 평가의 결과, 항목, 실행과, 항목 표의 열이 따르는 평가 세트의 판이다. 새로
 * 고침과 쓰기 직후가 부른다.
 */
export function useReloadEvaluation(id: string): () => Promise<unknown> {
  const { mutate } = useSWRConfig();
  return useCallback(() => mutate((key) => Array.isArray(key) && ofResult(key, id)), [id, mutate]);
}

function ofResult(key: readonly unknown[], id: string): boolean {
  const [name, subject] = key;
  if (name === "evaluation-set") {
    return true;
  }
  return (
    (name === "evaluation" || name === "evaluation-items" || name === "evaluation-run") &&
    subject === id
  );
}

/** 평가 세트 전부. 평가 탭과 평가 세트 탭의 수를 함께 적으므로 탭과 상관없이 읽는다. */
export function useEvaluationSets(): SWRResponse<readonly EvaluationSet[], unknown> {
  return useSWR(evaluationKeys.sets, () => listEvaluationSets(), READ);
}

/**
 * 평가 세트의 판 하나. `id` 가 null 이면 부르지 않는다. `version` 이 null 이면 최신 판이고 그 답은 `reading` 마다 따로
 * 기억해, 새 `reading` 으로 부르면 전에 읽은 답 없이 새로 읽는다. 판을 정해 읽을 때는 다른 판을 읽는 동안 앞의 답을 남겨
 * 판 목록이 비지 않게 한다. 그래서 쓰는 쪽은 답의 `id` 와 `version` 이 고른 것과 같은지 본다.
 */
export function useEvaluationSetVersion(
  id: string | null,
  version: number | null,
  reading: number,
): SWRResponse<EvaluationSetVersion, unknown> {
  return useSWR(
    id === null ? null : evaluationKeys.set(id, version, version === null ? reading : 0),
    id === null ? null : () => readEvaluationSet(id, version),
    { ...READ, keepPreviousData: version !== null },
  );
}

/** 시작 창이 보는 에이전트 하나의 연결과 도구. `name` 이 null 이면 부르지 않는다. */
export function useEvaluationAgent(name: string | null): SWRResponse<EvaluationAgent, unknown> {
  return useSWR(
    name === null ? null : evaluationKeys.agent(name),
    name === null ? null : () => readEvaluationAgent(name),
    READ,
  );
}

/** 평가 화면의 쓰기. 응답 뒤에 목록과 세트를 다시 읽고, 그것이 끝나야 돌아온다. 실패해도 다시 읽고 실패를 그대로 던진다. */
export interface EvaluationActions {
  readonly stop: (id: string) => Promise<void>;
  readonly resume: (id: string) => Promise<void>;
  readonly retry: (id: string) => Promise<void>;
  readonly remove: (id: string) => Promise<void>;
  readonly removeSet: (id: string) => Promise<void>;
  readonly start: (body: EvaluationStart) => Promise<void>;
}

/**
 * `reload` 는 화면이 보이는 것을 다시 읽는다. 첫 화면은 평가 목록과 세트 목록 둘 다다(평가를 지우면 세트의 평가 수가
 * 달라진다). 결과 화면은 그 평가 하나다.
 */
export function useEvaluationActions(reload: () => Promise<unknown>): EvaluationActions {
  return useMemo(() => {
    // mutate 는 다시 읽기의 실패를 던지지 않고 그 키의 error 로 둔다. 그래서 이 finally 가 try 의 실패를 덮지 않는다.
    async function after(request: () => Promise<void>): Promise<void> {
      try {
        await request();
      } finally {
        await reload();
      }
    }
    return {
      stop: (id) => after(() => stopEvaluation(id)),
      resume: (id) => after(() => resumeEvaluation(id)),
      retry: (id) => after(() => retryEvaluation(id)),
      remove: (id) => after(() => deleteEvaluation(id)),
      removeSet: (id) => after(() => deleteEvaluationSet(id)),
      start: (body) => after(() => startEvaluation(body)),
    };
  }, [reload]);
}
