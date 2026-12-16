// 사이트 목록을 읽는 요청(portal-admin 티켓 06, `GET /operator/sites`). 요청은 모두 갱신 규칙의 층(`sendOperator`)을 지난다.

import type { components } from "@agent-os/widget-admin-client";
import { failureOf } from "../failure";
import { operatorClient, sendOperator } from "./session";

/** 사이트 목록의 줄 하나. */
export type SiteSummary = components["schemas"]["SiteSummary"];

/**
 * 등록한 사이트를 서버가 답한 차례 그대로 읽는다. 차례를 이 화면이 바꾸지 않는다(마지막으로 바꾼 때가 가까운 차례이고 바꾼 기록이
 * 없는 줄은 뒤에 서는 것은 서버가 정한다). 2xx 가 아니면 던진다. 끝내 로그인하지 않은 401 도 던지고, 그때 화면은 문
 * (`OperatorScreen`)이 바꾼다.
 */
export async function readSites(): Promise<readonly SiteSummary[]> {
  const { data, error, response } = await sendOperator(() =>
    operatorClient().GET("/operator/sites"),
  );
  if (data !== undefined) {
    return data.sites;
  }
  throw failureOf(response.status, error);
}
