// 접힌 "나머지 설정"의 한 문장과 유지하는 시간의 읽는 말(portal-login-admin 티켓 07, 완성 화면 `mk-new.dc.html`,
// `mk-item-more.dc.html`). 순수 함수라 화면 없이 시험한다.

import { minutesOf, NEW_LOGIN_SERVER_FORM, scopeList, type LoginServerForm } from "./form";
import { trimLikeServer } from "../site-form/address";

const MAX_MINUTES = 43200;
const DAY = 1440;
const HOUR = 60;

/** "8시간이다. " 처럼 뒤에 다른 문장을 잇는 글. 받지 못할 값이면 빈 글이다. */
export function durationText(text: string): string {
  const minutes = minutesOf(text);
  if (minutes === null || minutes < 1 || minutes > MAX_MINUTES) {
    return "";
  }
  if (minutes % DAY === 0) {
    return `${String(minutes / DAY)}일이다. `;
  }
  const hours = Math.floor(minutes / HOUR);
  const rest = minutes % HOUR;
  if (hours === 0) {
    return `${String(rest)}분이다. `;
  }
  return rest === 0 ? `${String(hours)}시간이다. ` : `${String(hours)}시간 ${String(rest)}분이다. `;
}

// 접힌 영역의 묶음마다 화면의 차례로. 이름은 화면의 묶음 이름이다.
const GROUPS: readonly {
  readonly name: string;
  readonly isDefault: (form: LoginServerForm) => boolean;
}[] = [
  {
    name: "로그인을 유지하는 시간",
    isDefault: (form) =>
      form.session === NEW_LOGIN_SERVER_FORM.session &&
      minutesOf(form.session_minutes) === minutesOf(NEW_LOGIN_SERVER_FORM.session_minutes),
  },
  { name: "로그아웃", isDefault: (form) => form.logout === NEW_LOGIN_SERVER_FORM.logout },
  {
    name: "사람을 구별하는 값의 이름",
    isDefault: (form) => trimLikeServer(form.subject_claim) === NEW_LOGIN_SERVER_FORM.subject_claim,
  },
  {
    name: "로그인 서버에 요청할 정보",
    isDefault: (form) => scopeList(form.scopes).join(" ") === NEW_LOGIN_SERVER_FORM.scopes,
  },
  {
    name: "비밀 값을 보내는 방법",
    isDefault: (form) => form.client_auth === NEW_LOGIN_SERVER_FORM.client_auth,
  },
];

export function moreSummary(form: LoginServerForm): string {
  const different = GROUPS.filter((group) => !group.isDefault(form)).map((group) => group.name);
  return different.length === 0
    ? "모두 기본값이다. 로그인은 8시간 동안 유지되고, 로그아웃은 위젯 테스트 페이지에서만 된다."
    : `기본값과 다른 칸이 ${String(different.length)}개다: ${different.join(", ")}.`;
}
