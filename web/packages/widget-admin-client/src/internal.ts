// 안쪽 길 클라이언트(portal-admin 티켓 15). 위젯 테스트 페이지의 서버가 위젯 관리 서버의 안쪽 길(`/internal/` 아래)을 부를 때 쓴다.
//
// 이 파일은 패키지의 입구(`index.ts`)와 따로 `@agent-os/widget-admin-client/internal` 로도 나간다. 서버는 이 소스를 Node 가
// 번들 없이 곧바로 읽고, Node 는 확장자 없는 상대 import 를 풀지 못한다. 입구는 번들러가 읽는 화면 쪽과 나눠 쓰므로 거기에 `.ts`
// 확장자를 붙이지 않는다(`@agent-os/api-client/login` 과 같은 까닭이다). 그래서 Node 가 읽는 이 파일은 값으로 들이는 것이 패키지
// 이름(`openapi-fetch`)뿐이고, 생성 타입은 타입으로만 들여 실행 때 지워진다. 그 타입 import 에 `.ts` 를 붙인 것은 서버 앱의
// 타입 검사(`nodenext`)가 이 소스를 따라가며 확장자를 요구하기 때문이다.

import createClient, { type Client } from "openapi-fetch";
import type { paths } from "./generated/openapi.ts";

// 위젯 관리 서버가 위젯 테스트 페이지의 서버를 부르는 안쪽 길(사이트의 열림, 로그인 서버의 비밀 값 암호화와 상태)의 요청과 답은
// 계약의 컴포넌트로만 있고 경로가 없다. 서버가 그 타입으로 답을 지을 수 있게 컴포넌트의 타입을 여기서도 내보낸다(입구의 `index.ts`
// 는 확장자 없는 import 라 Node 의 타입 검사가 따라가지 못한다).
export type { components } from "./generated/openapi.ts";

/** 안쪽 길 클라이언트가 아는 경로. 위젯 테스트 페이지에 담은 사이트의 설정 하나뿐이다. */
export type InternalPaths = Pick<paths, "/internal/portal-settings">;

export type InternalClient = Client<InternalPaths>;

/**
 * 위젯 테스트 페이지의 서버가 위젯 관리 서버의 안쪽 길(`/internal/` 아래)을 부르는 클라이언트. 기준 주소는 위젯 관리 서버의
 * 주소이고 부르는 쪽이 정한다. 브라우저가 아니라 서버가 부르므로 `credentials: "omit"` 이고 토큰 머리도 로그인 쿠키도 싣지
 * 않는다. 위젯 관리 서버는 `Sec-Fetch-Site` 나 `Origin` 이 있는 요청을 거절하는데, Node 의 fetch 는 그 둘을 붙이지 않는다.
 *
 * 제한 시간은 이 팩토리가 걸지 않는다. 호출마다 `signal`(`AbortSignal.timeout(...)`)을 넘긴다.
 */
export function createInternalClient(baseUrl: URL): InternalClient {
  return createClient<InternalPaths>({ baseUrl: baseUrl.href, credentials: "omit" });
}
