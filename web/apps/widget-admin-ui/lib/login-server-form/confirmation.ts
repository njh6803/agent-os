// 로그인 서버를 저장하면 로그인이 풀리는지와, 저장하기 앞에 무엇을 물을지 정하는 규칙(portal-login-admin 티켓 09, 명세 "저장 띠와 확인
// 창"). 순수 함수다. 시험은 화면 시험(`LoginServerPage.confirm.test.tsx`)이 거친다. 저장 띠의 흐린 문장과 확인 창이 같은 칸 비교를
// 쓴다. 비었거나 꼴이 틀린 새 이름은 띠만 말하고 창은 뜨지 않는다.
//
// - 이름을 고쳤으면 이름 바꾸기를 묻는다. 로그인이 풀리는 다른 칸도 함께 고쳤으면 그 창 하나가 모아 말한다.
// - 이름은 그대로이고 로그인 서버 주소, 클라이언트 식별자, 사람을 구별하는 값의 이름 가운데 하나라도 고쳤으면 로그인이 풀린다고 묻는다.
// - 그 밖은 묻지 않는다. 새 이름이 비었거나 꼴이 틀려도 묻지 않는다. 서버가 그 저장을 거절해 아무것도 바뀌지 않기 때문이다.
//
// 서버가 앞뒤 공백을 떼고 견주므로 여기서도 서버가 떼는 글자를 뗀 값(`trimLikeServer`)으로 본다. 떼지 않으면 빈칸 하나를 더 적었을 때
// "corp에서 corp로 바꿀까"를 묻게 되고, 서버와 다른 글자를 떼면 서버가 바뀌었다고 보는 값을 화면은 같다고 볼 수 있다.

import { isLoginServerName } from "./addresses";
import type { LoginServerForm } from "./form";
import { trimLikeServer } from "../site-form/address";

/** 고치면 로그인해 있던 사람의 로그인이 풀리는 칸 가운데 이름이 아닌 것. 창이 이 차례로 이름을 든다. */
const ENDING_FIELDS = [
  ["issuer", "로그인 서버 주소"],
  ["client_id", "클라이언트 식별자"],
  ["subject_claim", "사람을 구별하는 값의 이름"],
] as const;

export type SaveConfirmation =
  | {
      readonly kind: "rename";
      readonly from: string;
      readonly to: string;
      /** 이름과 함께 고친 칸을 목적격 조사까지 붙여 말하는 글("이름과 로그인 서버 주소를"). 이름만 고쳤으면 null 이다. */
      readonly edited: string | null;
    }
  | {
      readonly kind: "logins-end";
      /** 고친 칸을 목적격 조사까지 붙여 말하는 글("로그인 서버 주소를"). */
      readonly edited: string;
    };

/** 끝 글자가 한글 음절인 글에만 맞다. 지금 넘기는 글은 `ENDING_FIELDS` 의 이름이나 "이름"으로 끝난다. */
function endsWithConsonant(word: string): boolean {
  return (word.charCodeAt(word.length - 1) - "가".charCodeAt(0)) % 28 !== 0;
}

/** 이름들을 "A와 B", "A, B, C" 로 잇고 끝말에 맞는 "을"이나 "를"을 붙인다. */
function asObject(names: readonly string[]): string {
  const [first = "", second] = names;
  const list =
    names.length === 2 && second !== undefined
      ? `${first}${endsWithConsonant(first) ? "과" : "와"} ${second}`
      : names.join(", ");
  return `${list}${endsWithConsonant(list) ? "을" : "를"}`;
}

function differs(
  saved: LoginServerForm,
  form: LoginServerForm,
  key: "name" | (typeof ENDING_FIELDS)[number][0],
): boolean {
  return trimLikeServer(saved[key]) !== trimLikeServer(form[key]);
}

/** 고친 칸 가운데 로그인이 풀리는 것의 이름(이름 칸은 뺀다). */
function endingLabels(saved: LoginServerForm, form: LoginServerForm): readonly string[] {
  return ENDING_FIELDS.filter(([key]) => differs(saved, form, key)).map(([, label]) => label);
}

/** 지금 값(`form`)을 저장하면 로그인해 있던 사람의 로그인이 풀린다(명세 "저장 띠"). */
export function endsLogins(saved: LoginServerForm, form: LoginServerForm): boolean {
  return differs(saved, form, "name") || endingLabels(saved, form).length > 0;
}

/** 저장해 둔 값(`saved`)과 지금 값(`form`)을 견줘 저장 앞에 띄울 창을 고른다. 묻지 않을 저장이면 null 이다. */
export function saveConfirmationOf(
  saved: LoginServerForm,
  form: LoginServerForm,
): SaveConfirmation | null {
  const others = endingLabels(saved, form);
  if (!differs(saved, form, "name")) {
    return others.length === 0 ? null : { kind: "logins-end", edited: asObject(others) };
  }
  if (!isLoginServerName(form.name)) {
    return null;
  }
  return {
    kind: "rename",
    from: saved.name,
    to: trimLikeServer(form.name),
    edited: others.length === 0 ? null : asObject(["이름", ...others]),
  };
}
