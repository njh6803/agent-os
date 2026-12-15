// 페이지 안 방식의 토큰 손잡이(web-widget 명세 "임베드"의 페이지 안 방식). 사이트는 요소의 속성 `tokenProvider` 에
// `(argument) => Promise<답>` 을 주고, 위젯은 토큰이 필요할 때 그것을 부른다. 인자는 객체 하나이고, 까닭이 없는 물음은 빈
// 객체, 까닭이 있는 물음은 `{ reason }` 이다(widget-login-state 명세 "위젯이 통로에 싣는 까닭"). 인자를 읽지 않는 함수는
// 지금과 똑같이 돈다.
//
// - 함수가 없거나, 던지거나, 거부하거나, 10초 안에 답하지 않으면 받지 못한 것("없음")이다. 위젯은 요청을 보내지 않고 401 과
//   같은 화면을 보인다(명세 "토큰을 받지 못한 경우"). iframe 방식과 같은 10초다.
// - 풀린 값은 토큰 답의 여섯 꼴로 읽는다(lib/answer). 사이트는 JS 라 무엇이든 줄 수 있어 값은 unknown 으로 받는다. 약속이
//   아니라 문자열을 곧바로 돌려줘도 받는다.

import { receiveTokenAnswer, type TokenAnswer, type TokenReason } from "@agent-os/widget-ui";
import { TOKEN_TIMEOUT_MS } from "../lib/token";

const NONE: TokenAnswer = { kind: "none" };

function isProvider(
  value: unknown,
): value is (argument: { readonly reason?: TokenReason }) => unknown {
  return typeof value === "function";
}

export function providerToken(provider: unknown, reason?: TokenReason): Promise<TokenAnswer> {
  if (!isProvider(provider)) {
    return Promise.resolve(NONE);
  }
  let answer: unknown;
  try {
    answer = provider(reason === undefined ? {} : { reason });
  } catch {
    return Promise.resolve(NONE);
  }
  return new Promise<TokenAnswer>((resolve) => {
    let settled = false;
    // 시간이 지난 뒤에 온 답은 읽지도 기록하지도 않고 버린다.
    const settle = (read: () => TokenAnswer) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      resolve(read());
    };
    const timer = setTimeout(() => {
      settle(() => NONE);
    }, TOKEN_TIMEOUT_MS);
    Promise.resolve(answer).then(
      (value: unknown) => {
        settle(() => receiveTokenAnswer(value));
      },
      () => {
        settle(() => NONE);
      },
    );
  });
}
