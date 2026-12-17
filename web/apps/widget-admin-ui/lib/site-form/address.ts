// 주소인 칸 넷(문의 링크, 로그인 주소, 로그아웃 주소, 보고서 링크)이 칸을 떠날 때 거는 형식 검사(portal-admin 티켓 08, 명세
// "주소의 검사"). 화면의 검사는 빨리 알리려는 것이고 받을지를 정하는 쪽은 위젯 관리 서버다(`widget_admin.address.url_problem`).
// 같은 규칙을 서버와 위젯(`@agent-os/widget-ui`의 `isAcceptedAddress`)도 따로 들고 있고, 사례 표(`tests/fixtures/url_cases/cases.json`)에
// 든 입력은 세 자리가 같은 판정을 내는지 그 표를 함께 읽는 시험이 잠근다(`address.test.ts`). 표에 없는 입력은 갈릴 수 있다. 숫자뿐인 호스트가
// 범위를 넘거나(`https://999.1.1.1/`, `https://1.2.3.4.5/`) 점이 빠진 퓨니코드 꼴(`https://xn--/`)이면 `new URL()` 이 던져 이 함수는
// `not_url` 이지만 서버는 받는다(둘 다 두 쪽에 넣어 돌려 봤다). 어긋나는 쪽은 서버가 받을 주소를 화면이 먼저 막는 쪽이다(운영자가 그 주소를 저장하지 못한다).
//
// 판정은 서버와 같은 차례로 본다. 글자 수 상한, 주소로 풀리는 꼴, 사용자 정보 자리다. 꼴이 어긋난 주소는 사용자 정보 자리를 따지지
// 않는다. 위젯이 받는지만 가르는 것과 달리 이 함수는 받지 않는 까닭도 가른다. 화면이 까닭마다 다른 글을 보이기 때문이다.

/** 받는 주소의 글자 수(코드 포인트) 상한. 서버와 위젯의 상한과 같다. */
export const MAX_ADDRESS_CHARS = 2000;

/** 받지 않는 까닭. 이름은 서버의 거절 한 줄의 `reason` 과 같은 글자다. */
export type AddressProblem = "not_url" | "url_userinfo" | "too_long";

const HTTPS = /^https:\/\//i;
const HTTP = /^http:\/\//i;
// 공백(`Z`), 제어 문자와 서식 문자와 짝 없는 서로게이트와 사용자 지정 영역과 배정되지 않은 글자(`C`). 파이썬의
// `isspace() or not isprintable()` 이 거르는 것과 같은 범주다.
const SPACE_OR_INVISIBLE = /[\p{C}\p{Z}]/u;
// 서버가 앞뒤에서 자르는 글자. 파이썬 `str.strip()` 은 유니코드의 공백과 U+001C~001F 와 U+0085 를 자르고 U+FEFF 는 자르지 않는다.
// 자바스크립트 `trim()` 은 U+001C~001F 와 U+0085 를 자르지 않고 U+FEFF 를 자르므로 서버와 같게 자르려고 글자를 따로 적는다.
const PYTHON_SPACE =
  "\\t\\n\\v\\f\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
const ONE_SPACE = new RegExp(`^[${PYTHON_SPACE}]$`, "u");

/**
 * 서버가 저장하기 전에 하는 대로 앞뒤의 공백을 자른다. 화면이 서버와 같은 값을 판정하려는 것이다. 글자를 하나씩 앞뒤에서 훑어
 * 걸리는 시간이 글자 수에 비례한다(`/[…]+$/` 꼴의 정규식은 공백이 길게 이어진 글에서 제곱에 가깝게 느려진다).
 */
export function trimLikeServer(value: string): string {
  const chars = Array.from(value);
  let start = 0;
  let end = chars.length;
  while (start < end && ONE_SPACE.test(chars[start] ?? "")) {
    start += 1;
  }
  while (end > start && ONE_SPACE.test(chars[end - 1] ?? "")) {
    end -= 1;
  }
  return chars.slice(start, end).join("");
}

function isLocalHost(hostname: string): boolean {
  return hostname === "localhost" || hostname.endsWith(".localhost");
}

/** `://` 뒤에서 첫 `/`, `?`, `#` 앞까지. 사용자 정보 자리와 호스트와 포트가 든 자리다. */
function authorityOf(value: string): string {
  const rest = value.slice(value.indexOf("://") + 3);
  const end = rest.search(/[/?#]/);
  return end === -1 ? rest : rest.slice(0, end);
}

/**
 * 주소를 받지 못하는 까닭. 받으면 null 이다. 앞뒤 공백은 부르는 쪽이 이미 잘랐다고 본다. 빈 글은 이 함수가 아니라 부르는 쪽이 거른다
 * (비운 칸은 위젯이 그 주소를 그리지 않을 뿐 틀린 값이 아니다).
 */
export function addressProblem(value: string): AddressProblem | null {
  // 서버가 세는 대로 유니코드 코드 포인트로 센다(`length` 는 UTF-16 단위라 이모지를 둘로 센다).
  if (Array.from(value).length > MAX_ADDRESS_CHARS) {
    return "too_long";
  }
  if (SPACE_OR_INVISIBLE.test(value)) {
    return "not_url";
  }
  const secure = HTTPS.test(value);
  if (!secure && !HTTP.test(value)) {
    return "not_url";
  }
  const authority = authorityOf(value);
  // 브라우저는 `\` 를 `/` 로 읽지만 파이썬의 주소 풀기는 호스트의 글자로 읽는다. 어느 쪽이 맞는지 가리지 않고 받지 않는다.
  if (authority.includes("\\")) {
    return "not_url";
  }
  const at = authority.lastIndexOf("@");
  const host = at === -1 ? authority : authority.slice(at + 1);
  // `new URL` 은 호스트의 `%41` 을 `a` 로 풀어 받지만 서버는 호스트에 `%` 가 있으면 받지 않는다. 풀기 전의 글자로 거른다.
  if (host.includes("%")) {
    return "not_url";
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return "not_url";
  }
  // `https:///host` 는 `new URL` 이 `host` 를 호스트로 읽지만 호스트 자리가 빈 주소다.
  if (host === "" || url.hostname === "") {
    return "not_url";
  }
  if (!secure && !isLocalHost(url.hostname)) {
    return "not_url";
  }
  // 이름만 있고 비밀번호가 없는 주소(`https://user@…`)와 빈 이름(`https://@…`)도 받지 않는다.
  return at === -1 ? null : "url_userinfo";
}

/** 칸의 글을 서버가 보는 값으로 바꿔 판정한다. 비웠으면 틀린 값이 아니다. */
export function fieldAddressProblem(raw: string): AddressProblem | null {
  const value = trimLikeServer(raw);
  return value === "" ? null : addressProblem(value);
}
