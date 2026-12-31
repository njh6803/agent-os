// 평가의 요청 함수(answer-eval 티켓 16, 명세 "관리 경로와 권한"). 공용 운영자 클라이언트만 쓰고 데이터만 돌려준다. 데이터가
// 아니면 RequestFailure 를 던진다. 이 함수들은 SWR 의 fetcher 나 이벤트 처리기에서만 부른다(`api/plugins` 의 머리 설명과 같다).

import type { components } from "@agent-os/api-client";
import { failureOf, unreachable } from "../failure";
import { operatorClient } from "../session";

export {
  type AnswerFilter,
  deleteVerdict,
  type EvaluationAnswer,
  type EvaluationAnswerCounts,
  type EvaluationAnswerRow,
  type EvaluationAnswers,
  listEvaluationAnswers,
  readEvaluationAnswer,
  saveVerdict,
  type VerdictSave,
} from "./answers";
export {
  compareEvaluations,
  type ComparedPair,
  type DownloadReport,
  type EvaluationComparison,
  type EvaluationReportFile,
  readComparisonReport,
  readEvaluationReport,
  type ReportChoice,
  type ReportFormat,
} from "./comparisons";
export {
  checkEvaluationSetFile,
  createEvaluationSet,
  type EvaluationItem,
  type EvaluationSetSave,
  type EvaluationSetSettings,
  type EvaluationSetVersion,
  readEvaluationSet,
  type SaveTarget,
  type SetFileCheck,
  type SetFileProblem,
  updateEvaluationSet,
} from "./sets";

export type Evaluation = components["schemas"]["EvaluationSummaryRow"];
export type EvaluationPage = components["schemas"]["EvaluationList"];
export type EvaluationSet = components["schemas"]["EvaluationSetRow"];
/** 평가 하나의 결과 화면이 읽는 값. 평가의 줄(`Evaluation`)에 조건, 요약 숫자, 알림이 더해진다. */
export type EvaluationDetail = components["schemas"]["Evaluation"];
export type EvaluationAgent = components["schemas"]["EvaluationAgent"];
export type EvaluationStart = components["schemas"]["EvaluationStart"];
/** 항목 표의 줄과 회차와 시도(`GET /evaluations/{id}/items`), 실행 하나(`…/runs/{run_id}`). */
export type EvaluationItemList = components["schemas"]["EvaluationItemList"];
export type EvaluationItemRow = components["schemas"]["EvaluationItemRow"];
export type EvaluationRound = components["schemas"]["EvaluationItemRound"];
export type EvaluationAttempt = components["schemas"]["EvaluationAttemptRow"];
export type EvaluationRun = components["schemas"]["EvaluationRun"];
export type ItemFilter = keyof components["schemas"]["EvaluationItemCounts"];
export type ApprovedTool = components["schemas"]["EvaluationApprovedTool"];

/**
 * 평가 목록의 한 쪽(`GET /evaluations`). 도는 것과 기다리는 것(`active`)은 쪽과 상관없이 전부가 도는 차례로 오고, 나머지는
 * 최근에 시작한 것부터 쪽으로 온다. 커서가 null 이면 첫 쪽이다. `limit` 을 주지 않으면 서버의 기본 쪽 크기다.
 */
export async function listEvaluations(
  after: string | null,
  limit?: number,
): Promise<EvaluationPage> {
  const { data, error, response } = await operatorClient()
    .GET("/evaluations", { params: { query: { after, limit } } })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (data === undefined) {
    throw failureOf(response.status, error);
  }
  return data;
}

/** 평가 하나(`GET /evaluations/{id}`). 없는 평가면 404 이고, 식별자의 꼴이 틀리면 422 다. */
export async function readEvaluation(id: string): Promise<EvaluationDetail> {
  const { data, error, response } = await operatorClient()
    .GET("/evaluations/{evaluation_id}", { params: { path: { evaluation_id: id } } })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (data === undefined) {
    throw failureOf(response.status, error);
  }
  return data;
}

/** 평가 세트 전부(`GET /evaluation-sets`). 쪽을 나누지 않는다. */
export async function listEvaluationSets(): Promise<readonly EvaluationSet[]> {
  const { data, error, response } = await operatorClient()
    .GET("/evaluation-sets")
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (data === undefined) {
    throw failureOf(response.status, error);
  }
  return data.evaluation_sets;
}

/** 평가를 중지한다(`POST /evaluations/{id}/stop`). 도는 평가는 지금 도는 항목이 끝난 뒤에 멈춘다. */
export async function stopEvaluation(id: string): Promise<void> {
  const { error, response } = await operatorClient()
    .POST("/evaluations/{evaluation_id}/stop", { params: { path: { evaluation_id: id } } })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (!response.ok) {
    throw failureOf(response.status, error);
  }
}

/** 중단된 평가를 남은 자리부터 이어 돌린다(`POST /evaluations/{id}/resume`). */
export async function resumeEvaluation(id: string): Promise<void> {
  const { error, response } = await operatorClient()
    .POST("/evaluations/{evaluation_id}/resume", { params: { path: { evaluation_id: id } } })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (!response.ok) {
    throw failureOf(response.status, error);
  }
}

/** 끝난 평가의 실패한 항목을 다시 돌린다(`POST /evaluations/{id}/retry`). */
export async function retryEvaluation(id: string): Promise<void> {
  const { error, response } = await operatorClient()
    .POST("/evaluations/{evaluation_id}/retry", { params: { path: { evaluation_id: id } } })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (!response.ok) {
    throw failureOf(response.status, error);
  }
}

/** 끝났거나 중단된 평가를 결과와 실행 기록까지 지운다(`DELETE /evaluations/{id}`, 204). 도는 중이거나 기다리는 중이면 409 다. */
export async function deleteEvaluation(id: string): Promise<void> {
  const { error, response } = await operatorClient()
    .DELETE("/evaluations/{evaluation_id}", { params: { path: { evaluation_id: id } } })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (!response.ok) {
    throw failureOf(response.status, error);
  }
}

/** 평가 세트를 지운다(`DELETE /evaluation-sets/{id}`, 204). 그 세트로 돌린 평가가 있으면 409 이고 글이 그 수를 적는다. */
export async function deleteEvaluationSet(id: string): Promise<void> {
  const { error, response } = await operatorClient()
    .DELETE("/evaluation-sets/{set_id}", { params: { path: { set_id: id } } })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (!response.ok) {
    throw failureOf(response.status, error);
  }
}

/** 그 에이전트의 연결과, 승인을 묻거나 막히는 도구 가운데 이름이 적힌 것(`GET /evaluation-agents/{name}`). */
export async function readEvaluationAgent(name: string): Promise<EvaluationAgent> {
  const { data, error, response } = await operatorClient()
    .GET("/evaluation-agents/{name}", { params: { path: { name } } })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (data === undefined) {
    throw failureOf(response.status, error);
  }
  return data;
}

/** 평가를 시작해 줄에 세운다(`POST /evaluations`, 202). 서버가 막으면 그 봉투를 던진다. */
export async function startEvaluation(body: EvaluationStart): Promise<void> {
  const { error, response } = await operatorClient()
    .POST("/evaluations", { body })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (!response.ok) {
    throw failureOf(response.status, error);
  }
}

/** 거르기에 맞는 항목 전부와 거르기마다의 수(`GET /evaluations/{id}/items`). 쪽을 나누지 않는다. */
export async function listEvaluationItems(
  id: string,
  show: ItemFilter,
): Promise<EvaluationItemList> {
  const { data, error, response } = await operatorClient()
    .GET("/evaluations/{evaluation_id}/items", {
      params: { path: { evaluation_id: id }, query: { show } },
    })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (data === undefined) {
    throw failureOf(response.status, error);
  }
  return data;
}

/** 평가의 실행 하나와 그 이벤트(`GET /evaluations/{id}/runs/{run_id}`). 기록이 없으면 `events` 가 null 이다. */
export async function readEvaluationRun(id: string, runId: string): Promise<EvaluationRun> {
  const { data, error, response } = await operatorClient()
    .GET("/evaluations/{evaluation_id}/runs/{run_id}", {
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
