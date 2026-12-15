// 메시지 방식의 토큰 손잡이. iframe 방식과 URL 방식이 같이 쓴다(web-widget 명세 "임베드", widget-login-state 명세 "URL 방식").
// 위젯은 토큰이 필요할 때 묻는 상대에게 묻고, 사이트는 그 창에만 위젯 출처를 대상으로 답한다.
//
// - 묻는 상대는 위젯 페이지가 놓인 자리가 정한다. 다른 문서 안(iframe)이면 부모 창이고(iframe 방식), 최상위 창이면 자기를 연
//   창 `window.opener` 다(URL 방식). 주소와 질의의 이름과 뜻, 묻는 메시지와 답은 두 방식이 같다.
// - 묻는 메시지 `{type: "agent-os/token-request", id}` 에는 비밀이 없어 대상 출처를 "*" 로 둔다. 위젯이 부모나 연 창의
//   출처를 모든 브라우저에서 미리 알 길이 없다. `id` 는 묻는 메시지마다 새 무작위 문자열이다. 까닭이 있는 물음에만 `reason` 칸을
//   더 싣고(widget-login-state 명세 "위젯이 통로에 싣는 까닭"), 까닭이 없는 물음의 메시지는 칸이 늘기 전과 글자까지 같다.
// - 받는 메시지는 보낸 창이 묻는 상대이고, 출처가 값 파일로 받은 허용 출처이며, `id` 가 기다리는 요청과 같은
//   `{type: "agent-os/token", id, ...}` 뿐이다. 나머지는 버리고 계속 기다린다. `type` 과 `id` 옆의 칸들이 토큰 답이고
//   여섯 꼴로 읽는다(lib/answer).
// - 메시지의 `token: null`(`status` 없음)은 토큰을 받지 못한 것이다. iframe 방식은 10초 안에 답이 없어도 같다.
// - URL 방식에서 연 창이 없거나(`window.opener` 가 null) 닫혔으면(`closed` 가 참) 묻지 않고 곧바로 물을 곳이 없다(`no-opener`)고
//   돌려준다. 연 창이 있는데 10초 안에 답이 없을 때도 같다. 이 둘은 토큰을 받지 못한 다른 갈래와 같은 결과로 다뤄지고(로그아웃
//   판정도 판정하지 않는다), 화면만 그 까닭을 문장으로 보인다.
// - `crypto.randomUUID` 는 보안 맥락(https, localhost)에만 있다. 그 밖에서 `id` 를 만들지 못하면 묻지 않고 받지 못한
//   것으로 끝낸다. 던지게 두면 부르는 쪽의 교환이 결말 없이 남는다.

import { receiveMessageAnswer, type TokenAnswer, type TokenReason } from "@agent-os/widget-ui";

export const TOKEN_TIMEOUT_MS = 10_000;

const NONE: TokenAnswer = { kind: "none" };
const NO_OPENER: TokenAnswer = { kind: "no-opener" };

/** 위젯이 묻는 상대. `window` 가 null 이면 URL 방식인데 자기를 연 창이 없다. */
type Asked =
  | { readonly mode: "frame"; readonly window: Window }
  | { readonly mode: "opened"; readonly window: Window | null };

/**
 * 다른 출처의 창은 `instanceof Window` 가 거짓이라(프로토타입을 읽을 수 없다) 그 창에서도 읽을 수 있는 `postMessage` 와
 * `closed` 두 칸으로 창인지 본다.
 */
function isWindow(value: unknown): value is Window {
  return typeof value === "object" && value !== null && "postMessage" in value && "closed" in value;
}

/** 위젯 페이지가 URL 방식의 창(최상위 창)인가. iframe 안이 아니면 그렇다. */
export function isOpenedWindow(): boolean {
  return window.parent === window;
}

function asked(): Asked {
  if (!isOpenedWindow()) {
    return { mode: "frame", window: window.parent };
  }
  const opener: unknown = window.opener;
  return { mode: "opened", window: isWindow(opener) ? opener : null };
}

export function requestToken(
  allowedOrigins: readonly string[],
  reason?: TokenReason,
): Promise<TokenAnswer> {
  const target = asked();
  const asking = target.window;
  if (asking === null || (target.mode === "opened" && asking.closed)) {
    return Promise.resolve(NO_OPENER);
  }
  const silent = target.mode === "opened" ? NO_OPENER : NONE;
  let id: string;
  try {
    id = crypto.randomUUID();
  } catch {
    return Promise.resolve(NONE);
  }
  return new Promise((resolve) => {
    const finish = (answer: TokenAnswer) => {
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(answer);
    };
    const onMessage = (event: MessageEvent<unknown>) => {
      if (event.source !== asking || !allowedOrigins.includes(event.origin)) {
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
      finish(silent);
    }, TOKEN_TIMEOUT_MS);
    window.addEventListener("message", onMessage);
    asking.postMessage(
      reason === undefined
        ? { type: "agent-os/token-request", id }
        : { type: "agent-os/token-request", id, reason },
      "*",
    );
  });
}
