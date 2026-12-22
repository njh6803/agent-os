// 받은 토큰을 언제까지 다시 쓸 수 있는지 잰다(widget-login-state 명세 "토큰을 다시 쓰는 규칙"의 "끝을 재는 법"과 "읽지 못하는
// 토큰").
//
// 끝은 두 시각 가운데 이른 쪽이다. 하나는 받은 때에 수명(`exp − iat`)을 더한 시각이고, 다른 하나는 `exp` 를 그 PC 의 시계로
// 읽은 시각이다. PC 의 시계가 사이트보다 앞서 있으면 뒤의 것이 이미 지나 있고, 뒤처져 있으면 앞의 것이 끝을 정한다. 거기서
// 10초를 더 일찍 끝난 것으로 친다. `serve` 가 `exp` 뒤 30초를 더 받으므로 10초는 요청이 가는 시간의 여유다.

import { payloadOf } from "@agent-os/widget-ui";

/** 끝보다 이만큼 앞서 끝난 것으로 친다. */
export const SAFETY_MS = 10_000;

function seconds(claims: object, key: string): number | null {
  const value: unknown = Reflect.get(claims, key);
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * 받은 토큰을 이 시각(밀리초) 전까지 다시 쓸 수 있다. `receivedAt` 은 위젯이 토큰을 받은 때다. `iat` 나 `exp` 를 읽지 못하면
 * null 이고, 그 토큰은 받은 요청 하나에만 쓴다.
 */
export function usableUntil(token: string, receivedAt: number): number | null {
  const claims = payloadOf(token);
  if (claims === null) {
    return null;
  }
  const issuedAt = seconds(claims, "iat");
  const expiresAt = seconds(claims, "exp");
  if (issuedAt === null || expiresAt === null) {
    return null;
  }
  const byLifetime = receivedAt + (expiresAt - issuedAt) * 1_000;
  const byClock = expiresAt * 1_000;
  return Math.min(byLifetime, byClock) - SAFETY_MS;
}
