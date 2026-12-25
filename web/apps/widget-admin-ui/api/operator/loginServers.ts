// 로그인 서버 항목을 읽고 등록하는 요청(portal-login-admin 티켓 06·07, `GET`·`POST /operator/login-servers`). 요청은 모두 갱신 규칙의
// 층(`sendOperator`)을 지난다.

import type { components } from "@agent-os/widget-admin-client";
import { failureOf } from "../failure";
import { operatorClient, sendOperator } from "./session";

/** 로그인 서버 항목 하나. */
export type LoginServer = components["schemas"]["LoginServer"];
/** 등록한 항목의 목록과 회사에 등록할 주소의 틀. 틀은 위젯 테스트 페이지의 서버가 답하지 않으면 없다. */
export type LoginServerList = components["schemas"]["LoginServerList"];
export type LoginServerAddresses = components["schemas"]["LoginServerAddresses"];
export type LoginServerCreate = components["schemas"]["LoginServerCreate"];
export type LoginServerViolation = components["schemas"]["Violation"];

/**
 * 등록한 로그인 서버를 서버가 답한 차례(이름의 차례) 그대로 주소의 틀과 함께 읽는다. 2xx 가 아니면 던진다. 끝내 로그인하지 않은 401 도
 * 던지고, 그때 화면은 문(`OperatorScreen`)이 바꾼다.
 */
export async function readLoginServers(): Promise<LoginServerList> {
  const { data, error, response } = await sendOperator(() =>
    operatorClient().GET("/operator/login-servers"),
  );
  if (data !== undefined) {
    return data;
  }
  throw failureOf(response.status, error);
}

/**
 * 등록의 답. 등록됐다, 값이 어긋나 거절됐다(칸마다의 까닭), 비밀 값을 암호화할 위젯 테스트 페이지의 서버가 답하지 않았다, 로그인이 끝났다,
 * 그 밖의 실패다. 502 라도 답의 `code` 가 `portal_unavailable` 이 아니면 중계가 낸 것이라 그 밖의 실패다.
 */
export type RegisterLoginServerResult =
  | { readonly kind: "saved"; readonly name: string }
  | { readonly kind: "rejected"; readonly violations: readonly LoginServerViolation[] }
  | { readonly kind: "portal-unavailable" }
  | { readonly kind: "signed-out" }
  | { readonly kind: "failed" };

/** 거절된 등록의 답을 가른다. 로그인이 끝남, 칸의 거절, 암호화할 서버가 답하지 않음, 그 밖의 실패다. */
function rejectionOf(status: number, error: unknown): RegisterLoginServerResult {
  const { envelope } = failureOf(status, error);
  switch (status) {
    case 401:
      return { kind: "signed-out" };
    case 422:
      return envelope === null
        ? { kind: "failed" }
        : { kind: "rejected", violations: envelope.violations };
    case 502:
      return envelope?.code === "portal_unavailable"
        ? { kind: "portal-unavailable" }
        : { kind: "failed" };
    default:
      return { kind: "failed" };
  }
}

/** 로그인 서버 항목을 새로 등록한다(`POST /operator/login-servers`). 이름이 이미 있는 것도 칸의 거절(422)로 온다. */
export async function registerLoginServer(
  body: LoginServerCreate,
): Promise<RegisterLoginServerResult> {
  const send = () => operatorClient().POST("/operator/login-servers", { body });
  let sent: Awaited<ReturnType<typeof send>>;
  try {
    sent = await sendOperator(send);
  } catch {
    // 응답을 받지 못했거나 갱신이 로그인을 확인하지 못한 것이다(`sendOperator` 가 `RequestFailure` 로 던진다). 등록되지 않았다고 본다.
    return { kind: "failed" };
  }
  const { data, error, response } = sent;
  return data === undefined
    ? rejectionOf(response.status, error)
    : { kind: "saved", name: data.login_server.name };
}
