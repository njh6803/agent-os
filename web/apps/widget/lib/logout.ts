// 로그아웃의 판정과 창 없이 부르는 요청(widget-login-state 명세 "로그아웃", 티켓 08).
//
// - 위젯은 로그아웃 주소의 응답을 읽지 않는다. 요청이 끝난 뒤 든 토큰을 버리고 새로 물어, 그 새 토큰 답으로 로그아웃됐는지
//   판정한다(`judgeLogout`). 응답은 다른 출처에서 읽히지 않을 수 있고, 거절로 끝난 요청도 서버에는 닿았을 수 있기 때문이다.
// - 요청을 내는 파일은 이 파일 하나다. 로그아웃 주소는 사이트의 끝점이라 생성 클라이언트가 없어 전역 `fetch` 로 부르고,
//   `web/eslint.config.mjs` 가 이 파일만 전역 `fetch` 금지에서 푼다.

import type { TokenAnswer } from "./answer";
import { isSignedInAnswer } from "./login";
import { bundleOf, sameBundle, type Bundle } from "./storage";

/** 로그아웃 요청을 기다리는 시간. 이 안에 끝나지 않으면 기다리기를 그만둔다(요청은 끊지 않는다). */
export const LOGOUT_TIMEOUT_MS = 10_000;

/**
 * 로그아웃 주소를 본문과 덧붙인 머리 없는 POST 로 부른다. 브라우저가 쿠키를 싣게 하고(`credentials: "include"`) 리다이렉트를
 * 따라가지 않는다(`redirect: "manual"`). 모드는 기본값(`cors`)이다. 응답을 읽지 않고, 요청이 거절로 끝나도 실패로 치지 않는다.
 * 10초 안에 끝나지 않으면 기다리기만 그만둔다. 서버에서 나중에 끝나더라도 요청은 끊지 않는다.
 */
export async function requestLogout(url: string): Promise<void> {
  let stopWaiting = () => {};
  const waited = new Promise<void>((resolve) => {
    stopWaiting = resolve;
  });
  const timer = setTimeout(stopWaiting, LOGOUT_TIMEOUT_MS);
  const sent = fetch(url, { method: "POST", credentials: "include", redirect: "manual" }).then(
    () => undefined,
    () => undefined,
  );
  try {
    await Promise.race([sent, waited]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 로그아웃 뒤 새로 받은 토큰 답의 판정.
 * - `unreceived`: 답을 받지 못했다. 로그아웃됐는지 모르므로 판정하지 않는다.
 * - `still-signed-in`: 아직 같은 사람이 로그인해 있다(앞서 든 주체를 알 수 없으면 같은 사람으로 본다).
 * - `other-subject`: 로그인한 다른 사람이다. 로그아웃하는 사이 다른 탭에서 새 사람이 로그인했다.
 * - `signed-out`: 로그인한 사람의 것이 아닌 답이다. 로그아웃된 것이다(`expired` 와 `denied` 도 그렇다).
 */
export type LogoutVerdict = "unreceived" | "still-signed-in" | "other-subject" | "signed-out";

export function judgeLogout(answer: TokenAnswer, held: Bundle | null): LogoutVerdict {
  if (answer.kind === "none" || answer.kind === "unreadable" || answer.kind === "no-opener") {
    return "unreceived";
  }
  if (!isSignedInAnswer(answer)) {
    return "signed-out";
  }
  if (answer.kind === "token" && held !== null) {
    const next = bundleOf(answer.token);
    if (next !== null && !sameBundle(held, next)) {
      return "other-subject";
    }
  }
  return "still-signed-in";
}

/** 로그아웃되지 않았을 때와 답을 받지 못했을 때의 알림. 본문은 `mk-10` 의 글이다. */
export const LOGOUT_FAILED = {
  title: "로그아웃하지 못했습니다.",
  body: "아직 로그인되어 있습니다. 잠시 뒤 다시 눌러 주세요.",
} as const;

export const LOGOUT_UNRECEIVED = {
  title: "로그인 정보를 받지 못했습니다.",
  body: "페이지를 새로 고쳐 주세요.",
} as const;

/** 로그아웃 단추를 누른 뒤의 새 창의 자리. 열었다, 브라우저가 막았다. */
export type LogoutWindow = "idle" | "opened" | "blocked";

/** 대화 끝에 서는 알림의 종류. 로그아웃하지 못했다, 답을 받지 못해 판정하지 못했다. */
export type LogoutNote = "failed" | "unreceived";
