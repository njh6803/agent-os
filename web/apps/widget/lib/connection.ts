// 위젯이 최종 사용자 경로에 닿는 길. 두 임베드는 기준 주소와 토큰을 받는 길이 달라(web-widget 명세 "임베드"), 대화를
// 돌리는 쪽(components/pages/useConversation)은 이것을 받아 쓰고 어느 임베드인지 모른다.
//
// - iframe 방식: 기준 주소는 자기 페이지의 출처이고, 토큰은 부모 창에 postMessage 로 묻는다(lib/token.ts).
// - 페이지 안 방식: 기준 주소는 번들 스크립트의 출처이고(element/base.ts), 토큰은 요소의 `tokenProvider` 를
//   부른다(element/token.ts).
//
// 임베드가 짓는 길(`EmbedConnection`)은 허용 출처를 모른다. 허용 출처는 열릴 때 값 파일(lib/runtime.ts)에서 받고, 받은 뒤에야
// 위젯 한 벌(components/pages/ConnectedWidget)이 그것을 넣어 대화가 쓰는 길(`Connection`)을 짓는다. 그래서 값을 받기 전에는
// 토큰을 묻지도 요청을 보내지도 않는다.
//
// 대화가 쓰는 길은 받은 토큰을 메모리에 들고 끝나기 전까지 다시 쓴다(lib/keeper.ts). 길 하나가 보관소 하나이고, 값 파일을
// 다시 받아 길을 새로 지으면 든 토큰도 버려진다.

import type { TokenAnswer, TokenReason } from "@agent-os/widget-ui";
import { createKeeper, type Checked, type Observer, type Used } from "./keeper";

/** 임베드가 짓는 길. 값 파일을 받기 전의 길이다. 기준 주소는 값 파일을 받는 주소이기도 하다. */
export interface EmbedConnection {
  /** 최종 사용자 경로의 기준 주소. 출처만 든다. 계약의 경로 키가 `/end-user` 를 이미 든다. */
  readonly baseUrl: URL;
  /**
   * 사이트에 토큰을 물을 때마다 부른다. 값 파일에서 받은 허용 출처와, 있으면 까닭을 넘긴다. 사이트의 답을 읽은 모형을 돌려주고,
   * 받지 못했으면 `{ kind: "none" }` 이다.
   */
  readonly token: (allowedOrigins: readonly string[], reason?: TokenReason) => Promise<TokenAnswer>;
}

export interface Connection {
  /** 최종 사용자 경로의 기준 주소. 출처만 든다. 계약의 경로 키가 `/end-user` 를 이미 든다. */
  readonly baseUrl: URL;
  /** 요청이 쓸 토큰. 든 토큰이 끝나지 않았으면 그것을 쓰고, 아니면 사이트에 묻는다. */
  readonly token: () => Promise<Used>;
  /** 뜰 때와 돌아온 신호의 물음. 든 토큰과 상관없이 사이트에 묻는다. */
  readonly check: () => Promise<Checked>;
  /** 든 토큰을 버리고 앞선 물음이 끝난 뒤 한 번 묻는다(401 뒤, 로그인·로그아웃 단추 뒤). */
  readonly renew: () => Promise<TokenAnswer>;
  /** 까닭을 실어 앞선 물음이 끝난 뒤 한 번 묻는다(고지 확인, "로그인 없이 계속"). */
  readonly ask: (reason: TokenReason) => Promise<TokenAnswer>;
}

/** 값 파일에서 받은 허용 출처를 넣어 대화가 쓰는 길을 짓는다. */
export function connect(
  embedded: EmbedConnection,
  allowedOrigins: readonly string[],
  observe?: Observer,
): Connection {
  const keeper = createKeeper((reason) => embedded.token(allowedOrigins, reason), observe);
  return {
    baseUrl: embedded.baseUrl,
    token: keeper.use,
    check: keeper.check,
    renew: keeper.renew,
    ask: keeper.ask,
  };
}
