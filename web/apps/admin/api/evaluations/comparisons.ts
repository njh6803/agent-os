// 평가 둘 견주기와 평가 보고서 파일의 요청 함수(answer-eval 티켓 23, 명세 "평가 둘 견주기", "보고서 파일"). 공용 운영자
// 클라이언트만 쓰고 데이터만 돌려준다. 데이터가 아니면 RequestFailure 를 던진다.

import type { components } from "@agent-os/api-client";
import { failureOf, unreachable } from "../failure";
import { operatorClient } from "../session";

/** 견주기의 답. `base` 가 기준이고 `other` 가 견줄 평가다. 차이는 견줄 평가에서 기준을 뺀 값이다. */
export type EvaluationComparison = components["schemas"]["EvaluationComparison"];
/** 내려받는 파일. 글을 응답으로 받아 브라우저가 파일로 저장한다. */
export type EvaluationReportFile = components["schemas"]["EvaluationReport"];
export type ReportFormat = "html" | "markdown" | "json";
/** 내려받는 창에서 고른 것. */
export interface ReportChoice {
  readonly format: ReportFormat;
  /** 질문과 답의 글도 싣는다. */
  readonly texts: boolean;
}
/** 고른 것으로 파일 하나를 받는다. 내려받는 창이 이 함수를 받는다. */
export type DownloadReport = (choice: ReportChoice) => Promise<EvaluationReportFile>;

/** 견주는 둘의 식별자. `base` 가 기준이다. */
export interface ComparedPair {
  readonly base: string;
  readonly other: string;
}

/** 견주기 하나(`GET /evaluation-comparison`). 다른 세트면 422, 도는 중이거나 돌지 않은 자리가 있으면 409 다. */
export async function compareEvaluations({
  base,
  other,
}: ComparedPair): Promise<EvaluationComparison> {
  const { data, error, response } = await operatorClient()
    .GET("/evaluation-comparison", { params: { query: { base, other } } })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (data === undefined) {
    throw failureOf(response.status, error);
  }
  return data;
}

/** 평가 하나의 보고서 파일(`GET /evaluations/{id}/report`). */
export async function readEvaluationReport(
  id: string,
  { format, texts }: ReportChoice,
): Promise<EvaluationReportFile> {
  const { data, error, response } = await operatorClient()
    .GET("/evaluations/{evaluation_id}/report", {
      params: { path: { evaluation_id: id }, query: { format, texts } },
    })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (data === undefined) {
    throw failureOf(response.status, error);
  }
  return data;
}

/** 견준 보고서 파일(`GET /evaluation-comparison/report`). */
export async function readComparisonReport(
  { base, other }: ComparedPair,
  { format, texts }: ReportChoice,
): Promise<EvaluationReportFile> {
  const { data, error, response } = await operatorClient()
    .GET("/evaluation-comparison/report", { params: { query: { base, other, format, texts } } })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (data === undefined) {
    throw failureOf(response.status, error);
  }
  return data;
}
