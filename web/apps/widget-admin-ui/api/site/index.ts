// 사이트 하나를 읽고 저장하고 등록하고 지우는 요청(portal-admin 티켓 07·09). 같은 출처의 중계(`/operator/` 아래)로 부르고 모두 갱신 규칙의 층
// (`sendOperator`)을 지난다. 이 도메인의 함수들은 SWR 의 fetcher 나 이벤트 처리기에서만 부른다.
//
// 저장의 답은 갈래마다 화면이 다르게 다루므로 실패가 아니라 이 모듈의 결과로 낸다(`SaveResult`). 던지는 것은 읽기뿐이다.

import type { components } from "@agent-os/widget-admin-client";
import { failureOf, type RequestFailure } from "../failure";
import { operatorClient, sendOperator } from "../operator";

export type Site = components["schemas"]["Site"];
export type SiteUpdate = components["schemas"]["SiteUpdate"];
export type SiteCreate = components["schemas"]["SiteCreate"];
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
  return writeResult(() =>
    operatorClient().PUT("/operator/sites/{name}", { params: { path: { name } }, body }),
  );
}

/**
 * 새 사이트를 등록한다(`POST /operator/sites`). 답은 저장과 같은 갈래다. 이름이 이미 있는 것은 충돌(409)이 아니라 이름 칸의 거절(422)로
 * 온다. 등록에는 견줄 저장 번호가 없어 `conflict` 는 나오지 않는다.
 */
export async function registerSite(body: SiteCreate): Promise<SaveResult> {
  return writeResult(() => operatorClient().POST("/operator/sites", { body }));
}

/**
 * 지우기의 답. 지웠다, 다른 계정이 그사이 이 사이트를 고쳤다(저장 번호가 다르다), 로그인이 끝났다, 그 밖의 실패다. 이미 없는 사이트
 * (404)는 지웠다로 읽는다. 다른 계정이 먼저 지웠어도 바라던 결과가 서 있고, 실패로 읽으면 운영자가 다시 눌러도 끝나지 않는다.
 */
export type DeleteResult =
  | { readonly kind: "deleted" }
  | { readonly kind: "conflict" }
  | { readonly kind: "signed-out" }
  | { readonly kind: "failed" };

/** 사이트를 지운다(`DELETE /operator/sites/{name}?save_number=`). 화면이 읽은 저장 번호를 받은 대로 보낸다. */
export async function deleteSite(name: string, saveNumber: string): Promise<DeleteResult> {
  try {
    const { response } = await sendOperator(() =>
      operatorClient().DELETE("/operator/sites/{name}", {
        params: { path: { name }, query: { save_number: saveNumber } },
      }),
    );
    switch (response.status) {
      case 204:
      case 404:
        return { kind: "deleted" };
      case 401:
        return { kind: "signed-out" };
      case 409:
        return { kind: "conflict" };
      default:
        return { kind: "failed" };
    }
  } catch {
    // 응답을 받지 못했거나 갱신이 로그인을 확인하지 못한 것이다. 지워지지 않았다.
    return { kind: "failed" };
  }
}

/** 쓰는 요청이 받은 답. 생성 클라이언트의 답에서 이 모듈이 읽는 칸이다. */
interface WriteResponse {
  readonly data?: Site;
  readonly error?: unknown;
  readonly response: Response;
}

/** 저장과 등록이 함께 쓰는 답 읽기. 갈래는 `SaveResult` 다. */
async function writeResult(send: () => Promise<WriteResponse>): Promise<SaveResult> {
  try {
    const { data, error, response } = await sendOperator(send);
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
