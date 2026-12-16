// 위젯이 열거나 부르기 전에 주소의 형식을 보는 함수 하나(widget-login-state 명세 "주소의 검사", portal-admin 명세 "주소의
// 검사", ADR 0064 결정 "주소의 검사"). 위젯 설정의 로그인 주소, 로그아웃 주소, 문의 링크가 이 함수를 지난 것만 쓰인다.
//
// - 2,000자(코드 포인트)까지 받는다.
// - 공백과 제어 문자와 보이지 않는 글자(유니코드의 `C`·`Z` 범주)가 하나라도 있으면 받지 않는다.
// - `https://` 로 시작하는 완전한 주소는 받는다.
// - `http://` 는 호스트 이름이 `localhost` 이거나 `.localhost` 로 끝날 때만 받는다. 자기 PC 에서 시험할 때 쓰는 주소다.
//   호스트 이름은 주소를 풀어 이름 전체로 견준다. `http://localhost.example.test` 는 받지 않는다.
// - 사용자 정보 자리(`https://이름:비밀번호@…` 의 `@` 앞)가 있으면 받지 않는다. 이름만 있어도, 비어 있어도 받지 않는다.
// - 브라우저는 `\` 를 `/` 로 읽는다. `\` 가 호스트 자리(첫 `/`, `?`, `#` 앞)에 있으면 받지 않는다.
// - 호스트 자리에 `%` 가 있으면 받지 않는다. `new URL` 은 `%41` 을 풀어 받지만 서버는 풀기 전의 글자로 거절한다.
// - 그 밖은 받지 않는다. `mailto:`, `javascript:`, 상대 경로, 빈 글, 호스트가 빈 주소가 든다. 쿼리와 `#` 뒤는 받는다.
//
// 주소를 받는지만 가르는 함수다. 위젯은 통과하지 못한 주소를 없는 것으로 다룰 뿐 까닭을 보이지 않는다. 같은 규칙을
// 위젯 관리 서버(`widget_admin.address.url_problem`)와 위젯 관리 화면도 따로 들고 있고, 세 자리가 같은 판정을 내는지는
// 사례 표(`tests/fixtures/url_cases/cases.json`)를 함께 읽는 시험이 잠근다.

import { charCount } from "./chars";

/** 받는 주소의 글자 수(코드 포인트) 상한. 위젯 관리 서버와 위젯 관리 화면의 상한과 같다. */
export const MAX_ADDRESS_CHARS = 2000;

const HTTPS = /^https:\/\//i;
const HTTP = /^http:\/\//i;
// 공백(`Z`), 제어 문자와 서식 문자와 짝 없는 서로게이트와 사용자 지정 영역과 배정되지 않은 글자(`C`). 파이썬의
// `isspace() or not isprintable()` 이 거르는 것과 같은 범주다. 두 언어가 쓰는 유니코드 판이 다르면 새로 배정된 글자는
// 한쪽만 받을 수 있다(이 저장소가 시험하는 파이썬 3.12 는 15.0, node 24.19 는 17.0 이다. 브라우저는 판이 또 다를 수 있다).
const SPACE_OR_INVISIBLE = /[\p{C}\p{Z}]/u;

function isLocalHost(hostname: string): boolean {
  return hostname === "localhost" || hostname.endsWith(".localhost");
}

/** `://` 뒤에서 첫 `/`, `?`, `#` 앞까지. 사용자 정보 자리와 호스트와 포트가 든 자리다. */
function authorityOf(value: string): string {
  const rest = value.slice(value.indexOf("://") + 3);
  const end = rest.search(/[/?#]/);
  return end === -1 ? rest : rest.slice(0, end);
}

export function isAcceptedAddress(value: string): boolean {
  if (charCount(value) > MAX_ADDRESS_CHARS || SPACE_OR_INVISIBLE.test(value)) {
    return false;
  }
  const secure = HTTPS.test(value);
  if (!secure && !HTTP.test(value)) {
    return false;
  }
  const authority = authorityOf(value);
  // 브라우저는 `\` 를 `/` 로 읽지만 파이썬의 주소 풀기는 호스트의 글자로 읽는다. 어느 쪽이 맞는지 가리지 않고 받지 않는다.
  if (authority.includes("\\") || authority.includes("@")) {
    return false;
  }
  // `new URL` 은 호스트의 `%41` 을 `a` 로 풀어 받지만 서버는 호스트에 `%` 가 있으면 받지 않는다. 풀기 전의 글자로 거른다.
  if (authority.includes("%")) {
    return false;
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  // `https:///host` 는 `new URL` 이 `host` 를 호스트로 읽지만 호스트 자리가 빈 주소다.
  if (authority === "" || url.hostname === "") {
    return false;
  }
  return secure || isLocalHost(url.hostname);
}
