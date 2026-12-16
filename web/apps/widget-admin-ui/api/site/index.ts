// 사이트 하나를 읽고 저장하는 요청(portal-admin 티켓 07). 같은 출처의 중계(`/operator/` 아래)로 부르고 모두 갱신 규칙의 층
// (`sendOperator`)을 지난다. 이 도메인의 함수들은 SWR 의 fetcher 나 이벤트 처리기에서만 부른다.
//
// 저장의 답은 갈래마다 화면이 다르게 다루므로 실패가 아니라 이 모듈의 결과로 낸다(`SaveResult`). 던지는 것은 읽기뿐이다.

import type { components } from "@agent-os/widget-admin-client";
import { failureOf, type RequestFailure } from "../failure";
import { operatorClient, sendOperator } from "../operator";

export type Site = components["schemas"]["Site"];
export type SiteUpdate = components["schemas"]["SiteUpdate"];
export type Violation = components["schemas"]["Violation"];

/** 사이트 하나를 읽는다(`GET /operator/sites/{name}`). 없는 사이트는 상태 404 의 `RequestFailure` 로 던진다. */
export async function readSite(name: string): Promise<Site> {
  const { data, error, response } = await sendOperator(() =>
    operatorClient().GET("/operator/sites/{name}", { params: { path: { name } } }),
  );
  if (data !== undefined) {
    return data;
  }
  throw failureOf(response.status, error);
}

/**
 * 저장의 답. 저장이 됐다(서버가 돌려준 사이트), 값이 어긋나 거절됐다(칸마다의 까닭), 다른 계정이 먼저 고쳤다(저장 번호가 다르다),
 * 로그인이 끝났다, 그 밖의 실패(요청이 닿지 않았거나 서버가 오류를 냈다)다.
 */
export type SaveResult =
  | { readonly kind: "saved"; readonly site: Site }
  | { readonly kind: "rejected"; readonly violations: readonly Violation[] }
  | { readonly kind: "conflict" }
  | { readonly kind: "signed-out" }
  | { readonly kind: "failed" };

/** 사이트의 위젯 설정과 위젯 테스트 페이지 설정을 통째로 바꾼다(`PUT /operator/sites/{name}`). */
export async function saveSite(name: string, body: SiteUpdate): Promise<SaveResult> {
  try {
    const { data, error, response } = await sendOperator(() =>
      operatorClient().PUT("/operator/sites/{name}", { params: { path: { name } }, body }),
    );
    if (data !== undefined) {
      return { kind: "saved", site: data };
    }
    switch (response.status) {
      case 401:
        return { kind: "signed-out" };
      case 409:
        return { kind: "conflict" };
      case 422:
        return rejectionOf(failureOf(response.status, error));
      default:
        return { kind: "failed" };
    }
  } catch {
    // 응답을 받지 못했거나 갱신이 로그인을 확인하지 못한 것이다(`sendOperator` 가 `RequestFailure` 로 던진다). 저장은 되지 않았다.
    return { kind: "failed" };
  }
}

function rejectionOf(failure: RequestFailure): SaveResult {
  return failure.envelope === null
    ? { kind: "failed" }
    : { kind: "rejected", violations: failure.envelope.violations };
}
