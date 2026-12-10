// 페이지 테스트의 가짜 네트워크. 가짜는 바깥 경계(HTTP) 하나에만 두고 그 안(생성 클라이언트, SWR, 스토어)은
// 진짜다(web-admin 명세 "주 이음매 — 페이지"). 핸들러의 응답 본문은 생성 타입으로 적는다. 계약이 바뀌면 핸들러가
// 컴파일에서 깨진다(스토리 81).

import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import type { ErrorEnvelope } from "../api/failure";

export type { RunEvent } from "../api/approval";
export type {
  Conversation,
  ConversationPage,
  ConversationRow,
  UnreadableTrace,
} from "../api/conversations";
export type { Plugin, PluginRow } from "../api/plugins";
export type { Trace } from "../api/traces";

// 처음부터 두는 핸들러는 둘이다. 탐색의 '백업' 항목이 경고를 읽는 `GET /backup-status` 로, 시스템 관리자가 연 모든 화면이
// 부른다(`AdminScreen`). 그리고 백업 화면이 목록과 함께 읽는 `GET /backup-schedules` 로, 백업 목록을 보려는 시험이 예약을
// 따로 챙기지 않게 예약이 없다는 답을 기본으로 둔다. 경고나 예약을 보려는 시험이 `network.use` 로 덮는다. `resetHandlers` 가
// 이 상태로 되돌린다.
export const network = setupServer(
  http.get(api("/backup-status"), () => HttpResponse.json({ warning: null })),
  http.get(api("/backup-schedules"), () => HttpResponse.json({ schedules: [] })),
);

/** 처리하지 않은 요청(메서드와 주소). 테스트가 끝날 때 비어 있어야 한다. setup.ts 가 본다. */
export const unhandled: string[] = [];

/** 페이지가 부르는 주소. 생성 클라이언트처럼 지금 페이지의 출처에서 /api 아래 절대 주소다. */
export function api(path: string): string {
  return new URL(`/api${path}`, location.origin).href;
}

/** 서버가 내는 에러 봉투. */
export function envelope(
  code: ErrorEnvelope["code"],
  message: string,
  requestId = "req-0001",
): ErrorEnvelope {
  return { code, message, request_id: requestId, violations: [] };
}
