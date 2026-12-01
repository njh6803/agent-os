// iframe 방식의 토큰 손잡이(web-widget 명세 "임베드"의 iframe 방식). 위젯은 토큰이 필요할 때 부모 창에 묻고, 사이트는
// 그 iframe 의 창에만 위젯 출처를 대상으로 답한다.
//
// - 묻는 메시지 `{type: "agent-os/token-request", id}` 에는 비밀이 없어 대상 출처를 "*" 로 둔다. iframe 이 부모의
//   출처를 모든 브라우저에서 미리 알 길이 없다. `id` 는 묻는 메시지마다 새 무작위 문자열이다. 까닭이 있는 물음에만 `reason` 칸을
//   더 싣고(widget-login-state 명세 "위젯이 통로에 싣는 까닭"), 까닭이 없는 물음의 메시지는 칸이 늘기 전과 글자까지 같다.
// - 받는 메시지는 보낸 창이 부모이고, 출처가 값 파일로 받은 허용 출처이며, `id` 가 기다리는 요청과 같은
//   `{type: "agent-os/token", id, ...}` 뿐이다. 나머지는 버리고 계속 기다린다. `type` 과 `id` 옆의 칸들이 토큰 답이고
//   여섯 꼴로 읽는다(lib/answer).
// - 메시지의 `token: null`(`status` 없음)은 토큰을 받지 못한 것이다. 10초 안에 답이 없어도 같다.
// - `crypto.randomUUID` 는 보안 맥락(https, localhost)에만 있다. 그 밖에서 `id` 를 만들지 못하면 묻지 않고 받지 못한
//   것으로 끝낸다. 던지게 두면 부르는 쪽의 교환이 결말 없이 남는다.

import { receiveMessageAnswer, type TokenAnswer, type TokenReason } from "./answer";

export const TOKEN_TIMEOUT_MS = 10_000;

const NONE: TokenAnswer = { kind: "none" };

export function requestToken(
  allowedOrigins: readonly string[],
  reason?: TokenReason,
): Promise<TokenAnswer> {
  let id: string;
  try {
    id = crypto.randomUUID();
  } catch {
    return Promise.resolve(NONE);
  }
  const parent = window.parent;
  return new Promise((resolve) => {
    const finish = (answer: TokenAnswer) => {
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(answer);
    };
    const onMessage = (event: MessageEvent<unknown>) => {
      if (event.source !== parent || !allowedOrigins.includes(event.origin)) {
        return;
      }
      const data = event.data;
      if (
        typeof data !== "object" ||
        data === null ||
        !("type" in data) ||
        data.type !== "agent-os/token" ||
        !("id" in data) ||
        data.id !== id
      ) {
        return;
      }
      finish(receiveMessageAnswer(data));
    };
    const timer = window.setTimeout(() => {
      finish(NONE);
    }, TOKEN_TIMEOUT_MS);
    window.addEventListener("message", onMessage);
    parent.postMessage(
      reason === undefined
        ? { type: "agent-os/token-request", id }
        : { type: "agent-os/token-request", id, reason },
      "*",
    );
  });
}
