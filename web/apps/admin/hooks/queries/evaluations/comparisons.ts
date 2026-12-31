// 견주기 화면의 SWR 훅(answer-eval 티켓 23). 읽기 정책은 다른 평가 화면과 같은 `READ` 다. 보고서 파일은 읽어 두는 값이 아니라
// 누를 때마다 새로 받는 것이라 SWR 을 쓰지 않는다.

import useSWR, { type SWRResponse } from "swr";
import { type Evaluation, listEvaluations } from "../../../api/evaluations";
import {
  compareEvaluations,
  type ComparedPair,
  type DownloadReport,
  type EvaluationComparison,
  readComparisonReport,
  readEvaluationReport,
} from "../../../api/evaluations";
import { READ } from "../admin";

/** 서버가 받는 가장 큰 쪽 크기. 쪽마다 서버가 평가를 다시 훑으므로 적은 요청으로 읽는다. */
const PAGE_LIMIT = 200;

/**
 * 평가 목록의 모든 쪽을 이어 읽는다. 견주기의 고르는 칸은 오래된 평가도 고를 수 있어야 한다. 도는 것과 기다리는 것은
 * 쪽마다의 응답에 함께 온다. 쪽을 읽는 사이에 나머지에서 거기로 옮긴 평가(다시 돌리기, 이어 돌리기)가 빠지지 않게
 * 모든 응답의 것을 담고, 두 번 온 평가는 처음 것만 둔다.
 */
async function listAll(): Promise<readonly Evaluation[]> {
  const rows = new Map<string, Evaluation>();
  let cursor: string | null = null;
  do {
    const page = await listEvaluations(cursor, PAGE_LIMIT);
    for (const row of [...page.active, ...page.evaluations]) {
      if (!rows.has(row.id)) {
        rows.set(row.id, row);
      }
    }
    cursor = page.next_cursor;
  } while (cursor !== null);
  return [...rows.values()];
}

export function useAllEvaluations(): SWRResponse<readonly Evaluation[], unknown> {
  return useSWR(["evaluations-all"] as const, () => listAll(), READ);
}

/** 두 평가가 다 정해졌을 때만 부른다. */
export function useComparison(
  base: string | null,
  other: string | null,
): SWRResponse<EvaluationComparison, unknown> {
  return useSWR(
    base === null || other === null ? null : (["evaluation-comparison", base, other] as const),
    base === null || other === null ? null : () => compareEvaluations({ base, other }),
    READ,
  );
}

export function evaluationReportOf(id: string): DownloadReport {
  return (choice) => readEvaluationReport(id, choice);
}

export function comparisonReportOf(pair: ComparedPair): DownloadReport {
  return (choice) => readComparisonReport(pair, choice);
}
