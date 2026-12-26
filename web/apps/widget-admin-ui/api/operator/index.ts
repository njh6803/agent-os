// 위젯 관리 화면이 위젯 관리 서버의 운영자용 경로를 부르는 자리(portal-admin 티켓 03·04). 같은 출처의 중계(`/operator/` 아래)로
// 부르고, 쿠키는 브라우저가 스스로 싣는다. 요청은 모두 갱신 규칙의 층(`sendOperator`)을 지난다. 이 도메인의 함수들은 SWR 의
// fetcher 나 이벤트 처리기에서만 부른다(클라이언트가 `location` 을 읽어 브라우저에서만 설 수 있다).

import { operatorClient, sendOperator } from "./session";

export { onSessionVerdict, sendOperator, operatorClient, type SessionVerdict } from "./session";
export { readSites, type SiteSummary } from "./sites";
export {
  deleteLoginServer,
  readLoginServer,
  readLoginServers,
  registerLoginServer,
  saveLoginServer,
  type DeleteLoginServerResult,
  type LoginServer,
  type LoginServerAddresses,
  type LoginServerCreate,
  type LoginServerDetail,
  type LoginServerList,
  type LoginServerUpdate,
  type RegisterLoginServerResult,
  type SaveLoginServerResult,
} from "./loginServers";

/**
 * 지금 누구인지의 답. 로그인하지 않은 것과 로그인을 확인하지 못한 것은 실패가 아니라 이 답의 갈래다. 확인하지 못한 것을 로그인하지
 * 않은 것으로 읽으면 로그인한 사람에게 로그인이 끝났다고 하게 된다.
 */
export type WhoAmI =
  | { readonly kind: "signed-in"; readonly name: string }
  | { readonly kind: "signed-out" }
  | { readonly kind: "unverified" };

/**
 * 지금 로그인한 운영자 계정을 읽는다(`GET /operator/me`). 2xx 면 계정 이름, 401 이면(갱신까지 해 보고도) 로그인하지 않았다는 답이다.
 * 그 밖의 응답(서버가 로그인을 확인하지 못했다는 503 을 포함)과 닿지 못한 요청은 모두 확인하지 못한 것이다.
 */
export async function readWhoAmI(): Promise<WhoAmI> {
  try {
    const { data, response } = await sendOperator(() => operatorClient().GET("/operator/me"));
    if (data !== undefined) {
      return { kind: "signed-in", name: data.name };
    }
    return response.status === 401 ? { kind: "signed-out" } : { kind: "unverified" };
  } catch {
    return { kind: "unverified" };
  }
}
