// ID 토큰의 주장에서 식별자와 화면에 보일 이름을 정하는 한 자리(portal-login 명세 "식별자와 이름"). 식별자는 사이트 토큰의
// 주체가 되므로 로그인 서버가 준 글자 그대로 쓰고, 쓸 수 없는 값이면 까닭의 이름으로 로그인을 거절한다.

import type { DenialReason } from "./login-cookies.ts";

/** 식별자의 길이 상한(유니코드 코드 포인트). OIDC 규격이 `sub` 에 둔 상한이다. */
const SUBJECT_LIMIT = 255;
/** 보일 이름의 길이 상한(유니코드 코드 포인트). */
const NAME_LIMIT = 64;
const UNNAMED = "로그인됨";
/** 익명 주체의 접두(`token.ts` 의 `anonymousSubject`). */
const ANONYMOUS_PREFIX = "anon-";
/** 식별자에 들 수 없는 글자: 제어 문자와, UTF-8 로 적을 수 없는 짝 없는 서로게이트. */
const UNUSABLE_IN_SUBJECT = /[\p{Cc}\p{Cs}]/u;
/** 이름에서 떼는 글자: 위의 둘과 줄·문단 구분 문자. */
const REMOVED_FROM_NAME = /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/gu;
const NAME_CLAIMS = ["name", "preferred_username"] as const;

export type Identification =
  | { readonly kind: "identified"; readonly subject: string; readonly name: string }
  | { readonly kind: "denied"; readonly reason: DenialReason };

type Claims = Readonly<Record<string, unknown>>;

function denied(reason: DenialReason): Identification {
  return { kind: "denied", reason };
}

function displayName(claims: Claims): string {
  for (const claim of NAME_CLAIMS) {
    const value = claims[claim];
    const cleaned = typeof value === "string" ? value.replace(REMOVED_FROM_NAME, "") : "";
    if (cleaned.trim() !== "") {
      return Array.from(cleaned).slice(0, NAME_LIMIT).join("");
    }
  }
  return UNNAMED;
}

/** `subjectClaim` 이 가리키는 주장을 식별자로 삼는다. 글은 그대로, 정수는 십진 글자로 쓰고 그 밖의 형은 받지 않는다. */
export function identify(claims: Claims, subjectClaim: string): Identification {
  const value = Object.hasOwn(claims, subjectClaim) ? claims[subjectClaim] : undefined;
  const integer = typeof value === "number" && Number.isInteger(value) ? value : undefined;
  // 배정밀도로 정확히 적지 못하는 정수는 JSON 을 읽을 때 이미 어긋났을 수 있어, 두 사람이 같은 식별자가 되지 않게 거절한다.
  if (integer !== undefined && !Number.isSafeInteger(integer)) {
    return denied("subject-invalid");
  }
  const subject = integer === undefined ? value : String(integer);
  if (typeof subject !== "string" || subject === "") {
    return denied("subject-missing");
  }
  if (subject.startsWith(ANONYMOUS_PREFIX)) {
    return denied("subject-anonymous");
  }
  if (Array.from(subject).length > SUBJECT_LIMIT || UNUSABLE_IN_SUBJECT.test(subject)) {
    return denied("subject-invalid");
  }
  return { kind: "identified", subject, name: displayName(claims) };
}
