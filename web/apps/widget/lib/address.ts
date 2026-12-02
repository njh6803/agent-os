// 위젯이 열거나 부르기 전에 주소의 형식을 보는 함수 하나(widget-login-state 명세 "주소의 검사", ADR 0064 결정 "주소의
// 검사"). 위젯 설정의 로그인 주소, 로그아웃 주소, 문의 링크가 이 함수를 지난 것만 쓰인다.
//
// - `https://` 로 시작하는 완전한 주소는 받는다.
// - `http://` 는 호스트 이름이 `localhost` 이거나 `.localhost` 로 끝날 때만 받는다. 자기 PC 에서 시험할 때 쓰는 주소다.
//   호스트 이름은 주소를 풀어 이름 전체로 견준다. `http://localhost.example.test` 는 받지 않는다.
// - 그 밖은 받지 않는다. `mailto:`, `javascript:`, 상대 경로, 빈 글이 든다.
//
// 주소를 받는지만 가르는 함수다. 사용자 정보 자리의 규칙과 2,000자 상한은 portal-admin 이 같은 함수에 더한다
// (`.scratch/portal-admin/spec.md` "주소의 검사").

const HTTPS = /^https:\/\//i;
const HTTP = /^http:\/\//i;

function isLocalHost(hostname: string): boolean {
  return hostname === "localhost" || hostname.endsWith(".localhost");
}

export function isAcceptedAddress(value: string): boolean {
  const secure = HTTPS.test(value);
  if (!secure && !HTTP.test(value)) {
    return false;
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return secure || isLocalHost(url.hostname);
}
