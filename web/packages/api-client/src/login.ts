// 로그인 확인 클라이언트(portal-admin 티켓 13). 위젯 테스트 페이지의 서버(와 위젯 관리 서버)가 운영자의 로그인을 Agent OS 에
// 물을 때 쓴다(portal-admin 명세 "로그인 확인").
//
// 이 파일은 패키지의 입구(`index.ts`)와 따로 `@agent-os/api-client/login` 으로 나간다. 서버는 이 소스를 Node 가 번들 없이 곧바로
// 읽고, Node 는 확장자 없는 상대 import 를 풀지 못한다. 입구(`index.ts`)는 번들러가 읽는 화면 쪽과 나눠 쓰므로 거기에 `.ts`
// 확장자를 붙이지 않는다(붙이자 관리 화면 e2e 의 승인 뒤 스트림이 끝맺지 못했다). 그래서 Node 가 읽는 이 파일은 값으로 들이는
// 것이 패키지 이름(`openapi-fetch`)뿐이고, 생성 타입은 타입으로만 들여 실행 때 지워진다. 그 타입 import 에 `.ts` 를 붙인 것은
// 서버 앱의 타입 검사(`nodenext`)가 이 소스를 따라가며 확장자를 요구하기 때문이다.

import createClient, { type Client } from "openapi-fetch";
import type { paths } from "./generated/openapi.ts";

/**
 * 로그인 확인 클라이언트가 아는 경로. "지금 누구인지"와 "갱신" 둘뿐이다. 로그인, 로그아웃, 계정을 다루는 경로는 모른다.
 */
export type LoginPaths = Pick<paths, "/auth/me" | "/auth/refresh">;

export type LoginClient = Client<LoginPaths>;

/**
 * Agent OS 의 로그인 확인 두 경로를 부르는 클라이언트(서버 쪽 코드가 쓴다). 토큰 머리를 싣지 않는다. 부르는 쪽이 호출마다
 * 받은 `Cookie` 머리와 제한 시간의 신호(`AbortSignal.timeout`)를 넘긴다. 쿠키를 기억하는 통이 없다(Node 의 `fetch` 는 응답의
 * `Set-Cookie` 를 저장하지 않는다). `Set-Cookie` 는 호출이 돌려준 응답에서 `response.headers.getSetCookie()` 로 줄마다 꺼낸다.
 */
export function createLoginClient(baseUrl: string): LoginClient {
  return createClient<LoginPaths>({ baseUrl });
}
