// 위젯 관리 화면이 위젯 관리 서버의 운영자용 경로를 부르는 자리(portal-admin 티켓 03). 같은 출처의 중계(`/operator/` 아래)로
// 부르고, 쿠키는 브라우저가 스스로 싣는다. 클라이언트는 부를 때 만든다. 만들 때 `location` 을 읽어 브라우저에서만 설 수 있다.
// 그래서 이 도메인의 함수들은 SWR 의 fetcher 나 이벤트 처리기에서만 부른다.

import { createOperatorClient, type OperatorClient } from "@agent-os/widget-admin-client";
import { failureOf, unreachable } from "../failure";

/** 지금 누구인지의 답. 로그인하지 않은 것은 실패가 아니라 이 답의 한 갈래다. */
export type WhoAmI =
  { readonly kind: "signed-in"; readonly name: string } | { readonly kind: "signed-out" };

let client: OperatorClient | null = null;

function operatorClient(): OperatorClient {
  if (client === null) {
    client = createOperatorClient(new URL("/", location.origin));
  }
  return client;
}

/**
 * 지금 로그인한 운영자 계정을 읽는다(`GET /operator/me`). 200 이면 계정 이름, 401 이면 로그인하지 않았다는 답이다. 그 밖의
 * 응답과 네트워크 실패는 던진다. 서버가 로그인을 확인하지 못한 것(503)을 로그인하지 않은 것으로 읽지 않기 위해서다.
 */
export async function readWhoAmI(): Promise<WhoAmI> {
  const { data, error, response } = await operatorClient()
    .GET("/operator/me")
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (data !== undefined) {
    return { kind: "signed-in", name: data.name };
  }
  if (response.status === 401) {
    return { kind: "signed-out" };
  }
  throw failureOf(response.status, error);
}
