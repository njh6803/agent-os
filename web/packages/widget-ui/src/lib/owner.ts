// 대화의 주인과 새로 받은 토큰의 판정(step-up-login 명세 "위젯의 대화 넘겨받기와 열린 스트림 닫기"의 표). 위젯이 토큰을
// 받는 길(뜰 때, 돌아온 신호, 요청, 단추 뒤의 물음)이 같은 판정을 쓰고, 저장한 다른 에이전트의 대화에도 같은 표를 댄다.
//
// - 주인(lib/storage 의 `Owner`)은 토큰의 묶음(`iss`, `sub`)과, 그 대화를 든 동안 로그인 확인 표시(토큰의 `login_verified`)가
//   있었던 적이 있는지다.
// - 새 토큰을 받으면 아래를 위에서부터 보고 처음 맞는 것을 따른다.
//   1. 로그인한 사람의 대화를 든 채 같은 사람의 토큰을 받았는데 표시도 없고 로그인한 사람이라는 답(`signedIn`)도 아니면
//      로그아웃한 것이라 비운다. 로그인하기 전과 뒤에 같은 `sub` 를 쓰는 사이트는 사람이 바뀌지 않아 이것으로 가른다.
//   2. 같은 사람이면 남긴다.
//   3. 다른 사람이고, 발급자가 같고, 로그인 확인 표시가 있고, `anonymous_sub` 가 든 대화의 `sub` 이며, 든 대화가 로그인하기
//      전의 것이면 넘겨받는다. 로그인한 사람의 대화는 넘겨받지 않는다.
//   4. 그 밖의 다른 사람이면 비운다.

import type { TokenAnswer } from "./answer";
import { takenOver, type Conversation } from "./conversation";
import { payloadOf } from "./payload";
import {
  bundleOf,
  conversationKeys,
  conversationOf,
  load,
  remove,
  sameBundle,
  save,
  snapshotOf,
  type Bundle,
  type Owner,
  type Saved,
} from "./storage";

/** 토큰 답 하나에서 판정에 쓰는 것. */
export interface Identity {
  readonly bundle: Bundle;
  /** 토큰에 `login_verified: true` 가 있다. */
  readonly loginVerified: boolean;
  /** 사이트가 로그인한 사람이라고 답했다(`signedIn` 이 참이거나 `name` 이 있다). */
  readonly signedIn: boolean;
  /** 토큰의 `anonymous_sub`. 로그인하기 전에 이 브라우저가 쓰던 `sub` 다. 비지 않은 문자열이 아니면 null 이다. */
  readonly anonymousSub: string | null;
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
  const anonymousSub =
    claims !== null &&
    "anonymous_sub" in claims &&
    typeof claims.anonymous_sub === "string" &&
    claims.anonymous_sub !== ""
      ? claims.anonymous_sub
      : null;
  return { bundle, loginVerified, signedIn: answer.signedIn, anonymousSub };
}

function isLoggedOut(held: Owner, next: Identity): boolean {
  return (
    held.verified && sameBundle(held.bundle, next.bundle) && !next.loginVerified && !next.signedIn
  );
}

function isHandover(held: Owner, next: Identity): boolean {
  return (
    !held.verified &&
    !sameBundle(held.bundle, next.bundle) &&
    held.bundle.iss === next.bundle.iss &&
    next.loginVerified &&
    next.anonymousSub === held.bundle.sub
  );
}

/**
 * 비우는 대화의 걸린 질문을 새 대화로 보내는 사람인가(step-up-login 명세 "넘겨받지 못하면 걸린 질문을 새 대화로 보낸다"). 같은
 * 발급자의 다른 사람이고 로그인 확인 표시가 있으며 든 대화가 로그인하기 전의 것일 때다. 로그인한 사람의 대화면 앞사람의 질문이
 * 뒷사람의 이름으로 나간다. 넘겨받을 수 있는 사람(`meet` 이 `takes-over`)은 비우지 않으므로 부르는 쪽이 먼저 `meet` 을 본다.
 */
export function carriesPending(held: Owner, next: Identity): boolean {
  return (
    !held.verified &&
    !sameBundle(held.bundle, next.bundle) &&
    held.bundle.iss === next.bundle.iss &&
    next.loginVerified
  );
}

/** 비우는 대화의 걸린 질문에 답할 수 없는 로그인한 사람인가. 다른 사람이고 로그인 확인 표시가 빠졌다. */
export function lacksLoginMark(held: Owner, next: Identity): boolean {
  return !sameBundle(held.bundle, next.bundle) && next.signedIn && !next.loginVerified;
}

/** 앞의 대화를 남기는지, 비우는지, 로그인한 사람의 것으로 넘겨받는지. */
export type ConversationChange = "keeps" | "empties" | "takes-over";

export interface Meeting {
  /** 이제부터 든 주인. */
  readonly owner: Owner;
  readonly conversation: ConversationChange;
}

/**
 * 든 주인(처음이면 null)과 새 토큰을 견준다. 비우면 로그인 확인 표시를 새 토큰부터 다시 센다. 넘겨받은 대화는 로그인한
 * 사람의 것이다.
 */
export function meet(held: Owner | null, next: Identity): Meeting {
  if (held !== null && sameBundle(held.bundle, next.bundle) && !isLoggedOut(held, next)) {
    const verified = held.verified || next.loginVerified;
    return { owner: { bundle: next.bundle, verified }, conversation: "keeps" };
  }
  if (held !== null && isHandover(held, next)) {
    return { owner: { bundle: next.bundle, verified: true }, conversation: "takes-over" };
  }
  const conversation = held === null ? "keeps" : "empties";
  return { owner: { bundle: next.bundle, verified: next.loginVerified }, conversation };
}

/**
 * 저장한 대화를 넘겨받은 모양. 저장한 것만 보고는 답을 받던 중인지 알 수 없어 끝나지 않은 교환은 언제나 끊은 답으로
 * 닫는다.
 */
export function takenOverSaved(saved: Saved): Conversation {
  return takenOver(conversationOf(saved), "sent");
}

/**
 * 저장한 대화가 넘겨받을 것이면 주인을 로그인한 사람으로 바꾸고 끝나지 않은 교환을 닫아 저장한다. 아니면 아무것도 하지
 * 않는다.
 */
function takeOverStored(storage: Storage | null, key: string, next: Identity): void {
  const loaded = load(storage, key);
  if (loaded.kind !== "saved") {
    return;
  }
  const { owner, conversation } = meet(loaded.saved, next);
  if (conversation === "takes-over") {
    save(storage, key, owner, snapshotOf(takenOverSaved(loaded.saved)));
  }
}

/**
 * 저장한 다른 대화(`ownKey` 가 아닌 것)에 같은 표를 댄다. 로그아웃한 사람의 것은 지우고, 넘겨받을 것은 넘겨받는다. 그 대화를
 * 그릴 위젯이 지금 페이지에 없을 수 있어 토큰을 받는 위젯이 함께 본다. 그 밖의 대화는 건드리지 않고, 그 에이전트의 위젯이
 * 토큰을 받을 때 본다.
 */
export function judgeOthers(storage: Storage | null, ownKey: string, next: Identity): void {
  for (const key of conversationKeys(storage)) {
    if (key === ownKey) {
      continue;
    }
    const loaded = load(storage, key);
    if (loaded.kind === "saved" && isLoggedOut(loaded.saved, next)) {
      remove(storage, key);
    } else {
      takeOverStored(storage, key, next);
    }
  }
}
