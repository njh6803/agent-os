// 지난 토큰 답으로 로그인 화면을 가르는 규칙(widget-login-state 명세 "로그인 상태의 화면"과 "새 창 로그인과 돌아온 신호").
// 화면마다 따로 적지 않고 지난 토큰 답 하나로 가른다.
//
// - 로그인한 사람의 답은 `signedIn: true` 이거나 `name` 이 빈 글이 아닌 토큰(과 고지 확인 답)이다(lib/answer.ts 가 이미 읽었다).
// - `signed-out` 은 로그인해야 질문할 수 있는 화면(잠긴 화면)이다. `denied` 는 `anonymous` 가 참이면 로그인하지 않은 토큰의
//   화면과 같고 아니면 잠긴 화면과 같다.
// - `expired` 는 만료 알림이 서는 화면이다. 보내기만 막히고 대화는 비우지 않는다. 사이트가 `anonymous: true` 로 답했으면
//   "로그인 없이 계속"도 선다.
// - 토큰을 받지 못한 답(없음, 읽지 못함)과 아직 답이 없는 때는 지금 위젯의 동작 그대로 질문할 수 있다.

import type { TokenAnswer } from "./answer";

export type LoginScreen =
  /** 질문할 수 있다. 로그인 주소가 있으면 줄에 "로그인하지 않음"과 로그인 단추가 선다. */
  | { readonly kind: "open" }
  /** 로그인한 사람이다. `name` 이 없으면 "로그인됨"을 보인다. */
  | { readonly kind: "signed-in"; readonly name: string | null }
  /** 로그인해야 질문할 수 있다. 입력창과 "새 대화"가 막힌다. */
  | { readonly kind: "locked" }
  /** 로그인 시간이 끝났다. 만료 알림이 서고 보내기가 막힌다. */
  | { readonly kind: "expired"; readonly anonymous: boolean };

/** 지난 토큰 답이 가리키는 화면. 답이 아직 없으면 null 을 준다. */
export function screenOf(answer: TokenAnswer | null): LoginScreen {
  if (answer === null) {
    return { kind: "open" };
  }
  switch (answer.kind) {
    case "token":
    case "notice-required":
      return answer.signedIn ? { kind: "signed-in", name: answer.name } : { kind: "open" };
    case "signed-out":
      return { kind: "locked" };
    case "denied":
      return answer.anonymous ? { kind: "open" } : { kind: "locked" };
    case "expired":
      return { kind: "expired", anonymous: answer.anonymous };
    default:
      return { kind: "open" };
  }
}

/** 로그인 요구로 끝난 질문의 갈래(step-up-login 명세 "위젯의 로그인 안내"의 갈래 2 부터 5 까지). */
export type LoginBranch =
  /** 마지막으로 받은 토큰에 로그인 확인 표시가 있다. 안내를 그리지 않고 곧바로 다시 보낸다. */
  | "resend"
  /** 로그인 안내를 세우고 로그인을 기다린다. */
  | "wait"
  /** 답할 수 없는 질문 안내다. 로그인 주소가 없거나, 로그인한 사람의 토큰에 표시가 없다. */
  | "unanswerable";

/**
 * 로그인 요구로 끝난 실행의 갈래를 위에서부터 차례로 본다. `tokenVerified` 는 마지막으로 받은 토큰에 로그인 확인 표시가
 * 있는지이고, `lastAnswer` 는 마지막 답이다. 마지막 답이 토큰이 아니면 로그인한 사람이라고 답했어도 기다린다. 다음에 받을
 * 토큰에 표시가 있을지 아직 모르기 때문이다. 다시 보낸 질문이 또 걸린 것(갈래 1)은 대화의 표시가 안다.
 */
export function loginBranchOf({
  loginUrl,
  lastAnswer,
  tokenVerified,
}: {
  readonly loginUrl: string | null;
  readonly lastAnswer: TokenAnswer | null;
  readonly tokenVerified: boolean;
}): LoginBranch {
  if (loginUrl === null) {
    return "unanswerable";
  }
  if (tokenVerified) {
    return "resend";
  }
  return lastAnswer?.kind === "token" && lastAnswer.signedIn ? "unanswerable" : "wait";
}

/** 로그인한 사람의 답인가. 거절 알림은 이 답을 받아야 사라진다. */
export function isSignedInAnswer(answer: TokenAnswer | null): boolean {
  return screenOf(answer).kind === "signed-in";
}

/**
 * 질문을 보낼 수 없는 화면인가. 이런 화면에는 다음 요청이 없어 돌아온 신호를 놓치면 로그인된 것이 위젯에 닿을 길이 없으므로,
 * 사람이 위젯 안을 누를 때 토큰을 다시 묻는다. 거절(`denied`)은 사이트가 한 번만 답하므로 지난 답으로 치지 않는다. 화면이
 * 아니라 지난 토큰 답 하나로 가른다.
 */
export function asksAgainOnTouch(answer: TokenAnswer | null): boolean {
  return answer !== null && (answer.kind === "signed-out" || answer.kind === "expired");
}

/** 로그인 단추의 글. 위젯 설정이 주지 않으면 이것이다. */
export const DEFAULT_LOGIN_LABEL = "로그인하고 질문하기";

/** 로그인 주소가 없는데 `signed-out` 을 받았을 때의 알림. */
export const SIGNED_OUT_WITHOUT_URL = "이 사이트에서 로그인한 뒤 이 창으로 돌아와 주세요.";

/** 문장이 없는 거절의 제목. */
export const DEFAULT_DENIAL = "로그인이 거절되었습니다.";

/** 막힌 입력창의 안내 문구(입력창이 남는 두 모양과 로그인 주소가 없는 때). */
export const LOCKED_PLACEHOLDER = "로그인한 뒤 질문할 수 있습니다";

/**
 * 만료 알림의 글(명세 "만료 알림과 되돌려 놓는 질문"과 "문구"). 제목은 띠 모양만 마침표를 붙이고, 본문의 첫 문장도 띠 모양만
 * 줄여 쓴다. 둘째 문장은 카드와 덮는 상자에만 있고 입력창에 글이 있을 때만 보인다.
 */
export const EXPIRED_TITLE = "로그인 시간이 끝났습니다";
export const EXPIRED_BODY = "다시 로그인하면 이 대화를 이어 갈 수 있습니다.";
export const EXPIRED_BODY_BAND = "다시 로그인하면 이 대화를 이어 갑니다.";
export const EXPIRED_KEPT = "적어 둔 질문은 입력창에 남아 있습니다.";
/** 로그인 주소가 없어 "다시 로그인" 단추를 그릴 수 없을 때의 본문. 첫 문장을 대신한다. */
export const EXPIRED_WITHOUT_URL = "이 사이트에서 다시 로그인한 뒤 이 창으로 돌아와 주세요.";
export const EXPIRED_LOGIN_LABEL = "다시 로그인";
export const EXPIRED_ANONYMOUS_LABEL = "로그인 없이 계속";
/** "로그인 없이 계속" 단추 아래의 흐린 글. 띠 모양에는 없다. */
export const EXPIRED_ANONYMOUS_NOTE = "로그인 없이 계속하면 새 대화로 시작합니다.";

/** URL 방식의 창이 물을 곳을 잃었을 때(자기를 연 창이 없거나 닫혔거나 답하지 않는다)의 알림 제목(디자인 `mk-11a`). */
export const NO_OPENER_SENTENCE = "이 창을 연 페이지에서 다시 열어 주세요.";

/** 물을 곳을 잃은 화면에서 막힌 입력창의 안내 문구(디자인 `mk-11a`). */
export const NO_OPENER_PLACEHOLDER = "이 창에서는 더 질문할 수 없습니다";

/**
 * 로그인 요구로 끝난 질문 아래의 안내(step-up-login 명세 "위젯의 로그인 안내"와 "문구"). 카드의 이름은 로그인해야 질문할 수 있을 때의
 * 카드("로그인 안내")와 겹치지 않는다.
 */
export const LOGIN_NOTICE_NAME = "로그인이 필요한 질문 안내";
export const LOGIN_NOTICE_TITLE = "이 질문에 답하려면 로그인이 필요합니다";
export const LOGIN_NOTICE_BODY = "로그인하고 돌아오면 이 질문을 자동으로 다시 보냅니다.";
export const LOGIN_NOTICE_BUTTON = "로그인하고 답 받기";
export const UNANSWERABLE_NAME = "답할 수 없는 질문 안내";
export const UNANSWERABLE_TITLE = "이 사이트에서는 답할 수 없는 질문입니다";
/** 로그인한 뒤 다시 보낸 질문 아래의 흐린 한 줄. */
export const RESENT_AFTER_LOGIN = "로그인한 뒤 질문을 다시 보냈습니다";

/**
 * 로그인한 사람의 토큰에 로그인 확인 표시가 없을 때 개발자 도구에 남기는 줄. 사이트 백엔드의 개발자가 고칠 일이라 화면이 아니라
 * 여기에 적는다.
 */
export const MISSING_LOGIN_MARK =
  "로그인한 사람의 토큰에 로그인 확인 표시(login_verified)가 없어 로그인이 필요한 질문에 답할 수 없습니다. 사이트 백엔드가 로그인한 사람의 토큰에 login_verified: true 를 적어 주세요.";
