// 위젯 관리 서버의 생성 클라이언트(ADR 0064). 위젯이 widget-login-state 에서, 위젯 관리 화면이 portal-admin 에서 이 패키지를
// 부른다. 이 파일의 팩토리는 둘이다. 공개 경로용 하나와, 위젯 관리 화면이 운영자용 경로(`/operator/` 아래)를 부르는 운영자용
// 하나다. 운영자용 경로가 늘면 `OperatorPaths` 에 더한다. 위젯 테스트 페이지의 서버가 안쪽 길(`/internal/` 아래)을 부르는 셋째
// 팩토리는 Node 가 곧바로 읽는 파일이라 따로 `internal.ts` 에 있다.
//
// 공개 경로 `/widget-settings/<이름>` 은 토큰이 없고, 위젯 관리 서버는 어느 출처의 페이지든 답을 읽게 한다
// (`Access-Control-Allow-Origin: *`). 브라우저는 `*` 와 자격 증명을 함께 쓰는 답을 읽지 않으므로(명세가 Fetch 표준을
// 기억에 기대어 읽은 어림이다) 요청이 자격 증명을 싣지 않아야 한다. 서버는 preflight(`OPTIONS` 물음)에 답하지 않으므로 요청이 CORS 안전 목록 밖의 머리도 달지 않아야
// 한다. openapi-fetch 0.17.0 은 본문 없는 요청에 `Content-Type` 도 `Accept` 도 붙이지 않는다(`clients.test.ts` 가 잰다).

import createClient, { type Client } from "openapi-fetch";
import type { paths } from "./generated/openapi";

/** 공개 경로 클라이언트가 아는 경로. 토큰 없이 읽히는 위젯 설정 하나뿐이다. */
export type PublicPaths = Pick<paths, "/widget-settings/{site}">;

export type PublicClient = Client<PublicPaths>;

/**
 * 공개 경로를 부르는 클라이언트. 기준 주소는 위젯 관리 서버의 출처(와 있다면 그 접두사)이고 부르는 쪽이 정한다.
 *
 * 기본으로 모든 요청에 `credentials: "omit"` 을 싣고 머리를 더하지 않는다. 호출마다 `credentials` 나 `headers` 를 넘기면
 * 그 값이 기본값을 덮는다(`openapi-fetch` 0.17.0 은 `...baseOptions, ...init` 순서로 요청을 짓는다). 공개 경로를 부르는 쪽은
 * 그 둘을 넘기지 않는다.
 */
export function createPublicClient(baseUrl: URL): PublicClient {
  return createClient<PublicPaths>({ baseUrl: baseUrl.href, credentials: "omit" });
}

/**
 * 운영자용 클라이언트가 아는 경로. 지금 누구인지, 갱신, 사이트 목록, 사이트 하나(읽기와 저장), 로그인 서버 목록(읽기와 등록), 로그인
 * 서버 하나다. 나머지 운영자용 경로는 짓는 티켓이 더한다.
 */
export type OperatorPaths = Pick<
  paths,
  | "/operator/me"
  | "/operator/refresh"
  | "/operator/sites"
  | "/operator/sites/{name}"
  | "/operator/login-servers"
  | "/operator/login-servers/{name}"
>;

export type OperatorClient = Client<OperatorPaths>;

/**
 * 운영자용 경로를 부르는 클라이언트. 기준 주소는 위젯 관리 화면의 출처이고 부르는 쪽이 정한다. 화면의 중계가 `/operator/` 아래만
 * 위젯 관리 서버로 넘기므로 이 클라이언트가 부르는 경로가 곧 그 접두사 아래다.
 *
 * 공개 경로용과 달리 자격 증명을 끄지 않는다. 로그인 쿠키는 브라우저가 같은 출처의 요청에 스스로 싣고(기본값 `same-origin`),
 * 화면은 쿠키를 읽지도 쓰지도 않는다(HttpOnly). 요청 출처 머리(`Sec-Fetch-Site`, `Origin`)도 브라우저가 단다. 중계는 그것을
 * 고치지 않고 전하고 판정은 위젯 관리 서버가 한다.
 */
export function createOperatorClient(baseUrl: URL): OperatorClient {
  return createClient<OperatorPaths>({ baseUrl: baseUrl.href });
}
