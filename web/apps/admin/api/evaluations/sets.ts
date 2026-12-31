// 평가 세트 하나와 평가 세트 파일의 요청 함수(answer-eval 티켓 17, 명세 "평가 세트와 판", "파일을 올리는 길"). 공용 운영자
// 클라이언트만 쓰고 데이터만 돌려준다. 데이터가 아니면 RequestFailure 를 던진다. 이 함수들은 SWR 의 fetcher 나 이벤트
// 처리기에서만 부른다(`api/plugins` 의 머리 설명과 같다). 세트 목록과 지우기는 첫 화면의 것이라 `./index` 에 있다.

import type { components } from "@agent-os/api-client";
import { failureOf, unreachable } from "../failure";
import { operatorClient } from "../session";

export type EvaluationSetVersion = components["schemas"]["EvaluationSetVersion"];
export type EvaluationItem = components["schemas"]["EvaluationItem"];
export type EvaluationSetSettings = components["schemas"]["EvaluationSetSettings"];
export type EvaluationSetSave = components["schemas"]["EvaluationSetSave"];
export type SetFileCheck = components["schemas"]["EvaluationSetFileCheck"];
export type SetFileProblem = components["schemas"]["SetFileProblemRow"];

/** 저장할 곳. 새 평가 세트이거나 있는 세트의 새 판이다. */
export type SaveTarget =
  | { readonly kind: "new"; readonly name: string }
  | {
      readonly kind: "version";
      readonly setId: string;
      readonly baseVersion: number;
      readonly baseName: string;
    };

/** 평가 세트의 판 하나(`GET /evaluation-sets/{id}`). `version` 이 null 이면 최신 판이다. 옛 판은 읽기만 한다. */
export async function readEvaluationSet(
  id: string,
  version: number | null,
): Promise<EvaluationSetVersion> {
  const { data, error, response } = await operatorClient()
    .GET("/evaluation-sets/{set_id}", {
      params: { path: { set_id: id }, query: { version } },
    })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (data === undefined) {
    throw failureOf(response.status, error);
  }
  return data;
}

/**
 * 파일의 글을 검사한다(`POST /evaluation-sets/check`). 아무것도 저장하지 않는다. `setId` 를 주면 파일에 설정 줄이 없을 때 그
 * 세트의 최신 설정을 쓴다. 틀린 줄이 있어도 200 이다.
 */
export async function checkEvaluationSetFile(
  text: string,
  setId: string | null,
): Promise<SetFileCheck> {
  const { data, error, response } = await operatorClient()
    .POST("/evaluation-sets/check", { body: { text, set_id: setId } })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (data === undefined) {
    throw failureOf(response.status, error);
  }
  return data;
}

/** 평가 세트를 만들고 만든 판을 돌려준다(`POST /evaluation-sets`, 201). 이름이 겹치면 409 다. */
export async function createEvaluationSet(
  body: components["schemas"]["NewEvaluationSet"],
): Promise<EvaluationSetVersion> {
  const { data, error, response } = await operatorClient()
    .POST("/evaluation-sets", { body })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (data === undefined) {
    throw failureOf(response.status, error);
  }
  return data;
}

/**
 * 있는 세트에 저장하고 저장된 판을 돌려준다(`PUT /evaluation-sets/{id}`). 바탕으로 삼은 판 번호와 그때의 이름을 함께 보내, 그사이 다른 사람이
 * 저장했으면 409 다.
 */
export async function updateEvaluationSet(
  id: string,
  body: EvaluationSetSave,
): Promise<EvaluationSetVersion> {
  const { data, error, response } = await operatorClient()
    .PUT("/evaluation-sets/{set_id}", { params: { path: { set_id: id } }, body })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (data === undefined) {
    throw failureOf(response.status, error);
  }
  return data;
}
