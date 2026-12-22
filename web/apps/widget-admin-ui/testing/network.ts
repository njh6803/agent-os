// 페이지 테스트의 가짜 네트워크. 가짜는 바깥 경계(HTTP) 하나에만 두고 그 안(생성 클라이언트, SWR)은 진짜다(관리 화면 앱의
// `testing/network.ts` 와 같은 방침). 핸들러의 응답 본문은 생성 타입으로 적는다. 계약이 바뀌면 핸들러가 컴파일에서 깨진다.

import type { components } from "@agent-os/widget-admin-client";
import { setupServer } from "msw/node";

export type ErrorEnvelope = components["schemas"]["ErrorEnvelope"];

export const network = setupServer();

/** 처리하지 않은 요청(메서드와 주소). 테스트가 끝날 때 비어 있어야 한다. setup.ts 가 본다. */
export const unhandled: string[] = [];

/** 화면이 부르는 주소. 운영자용 경로는 지금 페이지의 출처에서 `/operator/` 아래 절대 주소다(중계가 같은 출처에서 받는다). */
export function operatorPath(path: string): string {
  return new URL(`/operator${path}`, location.origin).href;
}

/** 서버가 내는 에러 봉투. */
export function envelope(
  code: ErrorEnvelope["code"],
  message: string,
  requestId = "req-0001",
): ErrorEnvelope {
  return { code, message, request_id: requestId, violations: [] };
}
