// 사이트 토큰(JWT 꼴)의 페이로드를 푼다. 위젯은 서명을 검증하지 않는다. 검증은 서버의 일이고, 위젯은 주체(`iss`, `sub`)와 끝
// (`iat`, `exp`)을 읽어 화면과 다시 쓰는 때를 고를 뿐이다(widget-login-state 명세 "토큰 답의 꼴"의 둘째 항목).

/**
 * 점으로 나눈 둘째 조각을 base64url 로 풀어 JSON 으로 읽는다. 풀지 못하거나 JSON 객체(배열 포함)가 아니면 null 이다.
 * 배열도 객체로 지나가며, 칸을 읽는 쪽이 `iss` 같은 이름이 없는 것으로 다룬다.
 */
export function payloadOf(token: string): object | null {
  const payload = token.split(".")[1];
  if (payload === undefined) {
    return null;
  }
  let claims: unknown;
  try {
    const binary = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    claims = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return null;
  }
  return typeof claims === "object" && claims !== null ? claims : null;
}
