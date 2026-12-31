// 판정 화면의 요청 함수(answer-eval 티켓 22, 명세 "관리 경로와 권한"의 "판정할 답의 한 쪽"과 "답 하나"). 공용 운영자
// 클라이언트만 쓰고 데이터만 돌려준다. 데이터가 아니면 RequestFailure 를 던진다(`index.ts` 의 머리 설명과 같다).

import type { components, paths } from "@agent-os/api-client";
import { failureOf, unreachable } from "../failure";
import { operatorClient } from "../session";

export type EvaluationAnswer = components["schemas"]["EvaluationAnswer"];
export type EvaluationAnswerRow = components["schemas"]["EvaluationAnswerRow"];
export type EvaluationAnswerCounts = components["schemas"]["EvaluationAnswerCounts"];
export type VerdictSave = components["schemas"]["EvaluationVerdictSave"];
/** 거르기 넷(`all`, `unseen`, `incorrect`, `unjudged`). */
export type AnswerFilter = NonNullable<
  NonNullable<paths["/evaluations/{evaluation_id}/answers"]["get"]["parameters"]["query"]>["show"]
>;

export interface EvaluationAnswers {
  /** 이 줄들을 고른 거르기. 다른 거르기를 읽는 동안 앞의 답이 남아 있어, 쓰는 쪽이 지금 고른 것인지 본다. */
  readonly show: AnswerFilter;
  /** 거르기에 상관없이 전체를 센 수. */
  readonly counts: EvaluationAnswerCounts;
  readonly answers: readonly EvaluationAnswerRow[];
}

/** 한 번에 받는 가장 많은 줄(`limit` 의 상한). */
const PAGE = 200;

/**
 * 판정할 답의 줄 전부(`GET /evaluations/{id}/answers`). "저장하고 다음"과 "건너뛰기"가 목록의 차례를 따라가므로 커서를
 * 끝까지 따라가 한 번에 모은다. 줄은 많아야 항목 1,000개에 5회차를 곱한 5,000개라 200줄씩 스물여섯 번 안에 끝난다.
 */
export async function listEvaluationAnswers(
  id: string,
  show: AnswerFilter,
): Promise<EvaluationAnswers> {
  const answers: EvaluationAnswerRow[] = [];
  let after: string | null = null;
  for (;;) {
    const page: components["schemas"]["EvaluationAnswerList"] = await readPage(id, show, after);
    answers.push(...page.answers);
    if (page.next_cursor === null) {
      return { show, counts: page.counts, answers };
    }
    after = page.next_cursor;
  }
}

async function readPage(
  id: string,
  show: AnswerFilter,
  after: string | null,
): Promise<components["schemas"]["EvaluationAnswerList"]> {
  const { data, error, response } = await operatorClient()
    .GET("/evaluations/{evaluation_id}/answers", {
      params: { path: { evaluation_id: id }, query: { show, after, limit: PAGE } },
    })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (data === undefined) {
    throw failureOf(response.status, error);
  }
  return data;
}

/** 답 하나(`GET /evaluations/{id}/answers/{run_id}`). 판정할 수 없는 실행이면 404 다. */
export async function readEvaluationAnswer(id: string, runId: string): Promise<EvaluationAnswer> {
  const { data, error, response } = await operatorClient()
    .GET("/evaluations/{evaluation_id}/answers/{run_id}", {
      params: { path: { evaluation_id: id, run_id: runId } },
    })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (data === undefined) {
    throw failureOf(response.status, error);
  }
  return data;
}

/** 사람의 판정을 적는다(`PUT …/verdict`, 204). 평가가 끝나지도 중단되지도 않았으면 409 다. */
export async function saveVerdict(id: string, runId: string, verdict: VerdictSave): Promise<void> {
  const { error, response } = await operatorClient()
    .PUT("/evaluations/{evaluation_id}/answers/{run_id}/verdict", {
      params: { path: { evaluation_id: id, run_id: runId } },
      body: verdict,
    })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (!response.ok) {
    throw failureOf(response.status, error);
  }
}

/** 사람의 판정을 지워 모델의 판정으로 되돌린다(`DELETE …/verdict`, 204). */
export async function deleteVerdict(id: string, runId: string): Promise<void> {
  const { error, response } = await operatorClient()
    .DELETE("/evaluations/{evaluation_id}/answers/{run_id}/verdict", {
      params: { path: { evaluation_id: id, run_id: runId } },
    })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (!response.ok) {
    throw failureOf(response.status, error);
  }
}
