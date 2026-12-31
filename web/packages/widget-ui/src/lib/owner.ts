// 대화의 주인과 새로 받은 토큰의 판정(step-up-login 명세 "위젯의 대화 넘겨받기와 열린 스트림 닫기"의 표). 위젯이 토큰을
// 받는 길(뜰 때, 돌아온 신호, 요청, 단추 뒤의 물음)이 같은 판정을 쓰고, 저장한 다른 에이전트의 대화에는 이 가운데
// 로그아웃 판정만 댄다.
//
// - 주인(lib/storage 의 `Owner`)은 토큰의 묶음(`iss`, `sub`)과, 그 대화를 든 동안 로그인 확인 표시(토큰의 `login_verified`)가
//   있었던 적이 있는지다.
// - 로그인한 사람의 대화를 든 채 같은 사람의 토큰을 받았는데 표시도 없고 로그인한 사람이라는 답(`signedIn`)도 아니면 로그아웃한
//   것이다. 로그인하기 전과 뒤에 같은 `sub` 를 쓰는 사이트는 사람이 바뀌지 않아 이것으로 가른다.
// - 사람이 바뀌었거나 로그아웃한 것이면 대화를 비운다.

import type { TokenAnswer } from "./answer";
import { payloadOf } from "./payload";
import {
  bundleOf,
  conversationKeys,
  load,
  remove,
  sameBundle,
  type Bundle,
  type Owner,
} from "./storage";

/** 토큰 답 하나에서 판정에 쓰는 것. */
export interface Identity {
  readonly bundle: Bundle;
  /** 토큰에 `login_verified: true` 가 있다. */
  readonly loginVerified: boolean;
  /** 사이트가 로그인한 사람이라고 답했다(`signedIn` 이 참이거나 `name` 이 있다). */
  readonly signedIn: boolean;
}

/** 토큰이 아닌 답과 주체를 읽지 못하는 토큰은 null 이다. */
export function tokenIdentity(answer: TokenAnswer): Identity | null {
  if (answer.kind !== "token") {
    return null;
  }
  const bundle = bundleOf(answer.token);
  if (bundle === null) {
    return null;
  }
  const claims = payloadOf(answer.token);
  const loginVerified =
    claims !== null && "login_verified" in claims && claims.login_verified === true;
  return { bundle, loginVerified, signedIn: answer.signedIn };
}

function isLoggedOut(held: Owner, next: Identity): boolean {
  return (
    held.verified && sameBundle(held.bundle, next.bundle) && !next.loginVerified && !next.signedIn
  );
}

/** 앞의 대화를 남기는지 비우는지. */
export type ConversationChange = "keeps" | "empties";

export interface Meeting {
  /** 이제부터 든 주인. */
  readonly owner: Owner;
  readonly conversation: ConversationChange;
}

/** 든 주인(처음이면 null)과 새 토큰을 견준다. 비우면 로그인 확인 표시를 새 토큰부터 다시 센다. */
export function meet(held: Owner | null, next: Identity): Meeting {
  if (held !== null && sameBundle(held.bundle, next.bundle) && !isLoggedOut(held, next)) {
    const verified = held.verified || next.loginVerified;
    return { owner: { bundle: next.bundle, verified }, conversation: "keeps" };
  }
  const conversation = held === null ? "keeps" : "empties";
  return { owner: { bundle: next.bundle, verified: next.loginVerified }, conversation };
}

/**
 * 저장한 다른 대화(`ownKey` 가 아닌 것) 가운데 로그아웃한 사람의 것을 지운다. 그 대화를 그릴 위젯이 지금 페이지에 없을 수
 * 있어 토큰을 받는 위젯이 함께 본다. 그 밖의 대화는 건드리지 않는다.
 */
export function forgetLoggedOut(storage: Storage | null, ownKey: string, next: Identity): void {
  for (const key of conversationKeys(storage)) {
    if (key === ownKey) {
      continue;
    }
    const loaded = load(storage, key);
    if (loaded.kind === "saved" && isLoggedOut(loaded.saved, next)) {
      remove(storage, key);
    }
  }
}
