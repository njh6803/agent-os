// 로그인 서버 항목의 목록을 읽는 요청(portal-login-admin 티켓 06, `GET /operator/login-servers`). 요청은 모두 갱신 규칙의
// 층(`sendOperator`)을 지난다.

import type { components } from "@agent-os/widget-admin-client";
import { failureOf } from "../failure";
import { operatorClient, sendOperator } from "./session";

/** 로그인 서버 항목 하나. */
export type LoginServer = components["schemas"]["LoginServer"];

/**
 * 등록한 로그인 서버를 서버가 답한 차례(이름의 차례) 그대로 읽는다. 2xx 가 아니면 던진다. 끝내 로그인하지 않은 401 도 던지고, 그때
 * 화면은 문(`OperatorScreen`)이 바꾼다. 답의 주소 틀(`addresses`)은 목록 화면이 쓰지 않아 버린다.
 */
export async function readLoginServers(): Promise<readonly LoginServer[]> {
  const { data, error, response } = await sendOperator(() =>
    operatorClient().GET("/operator/login-servers"),
  );
  if (data !== undefined) {
    return data.login_servers;
  }
  throw failureOf(response.status, error);
}
