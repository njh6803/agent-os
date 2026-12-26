// 로그인 서버 항목을 읽고 등록하고 고치고 지우는 요청(portal-login-admin 티켓 06·07·08·09, `GET`·`POST /operator/login-servers`,
// `GET`·`PUT`·`DELETE /operator/login-servers/{name}`). 요청은 모두 갱신 규칙의 층(`sendOperator`)을 지난다.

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
/** 항목 하나와 회사에 등록할 주소의 틀. */
export type LoginServerDetail = components["schemas"]["LoginServerDetail"];
export type LoginServerUpdate = components["schemas"]["LoginServerUpdate"];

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

/** 등록과 고치기가 같이 거절되는 갈래. */
type Rejection = Exclude<RegisterLoginServerResult, { readonly kind: "saved" }>;

/** 거절된 저장의 답을 가른다. 로그인이 끝남, 칸의 거절, 암호화할 서버가 답하지 않음, 그 밖의 실패다. */
function rejectionOf(status: number, error: unknown): Rejection {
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

/**
 * 항목 하나를 주소의 틀과 함께 읽는다. 2xx 가 아니면 던진다. 없는 이름은 `status` 가 404 인 `RequestFailure` 다.
 */
export async function readLoginServer(name: string): Promise<LoginServerDetail> {
  const { data, error, response } = await sendOperator(() =>
    operatorClient().GET("/operator/login-servers/{name}", { params: { path: { name } } }),
  );
  if (data !== undefined) {
    return data;
  }
  throw failureOf(response.status, error);
}

/**
 * 고치기의 답. 등록의 갈래에 더해, 받은 저장 번호가 낡아 다른 계정이 먼저 고친 것(409)이 있다. 저장됐으면 서버가 답한 항목이 함께 온다.
 */
export type SaveLoginServerResult =
  | { readonly kind: "saved"; readonly detail: LoginServerDetail }
  | { readonly kind: "conflict" }
  | Rejection;

/** 항목 하나를 고친다(`PUT /operator/login-servers/{name}`). 본문의 이름이 경로의 이름과 다르면 이름 바꾸기다. */
export async function saveLoginServer(
  name: string,
  body: LoginServerUpdate,
): Promise<SaveLoginServerResult> {
  const send = () =>
    operatorClient().PUT("/operator/login-servers/{name}", { params: { path: { name } }, body });
  let sent: Awaited<ReturnType<typeof send>>;
  try {
    sent = await sendOperator(send);
  } catch {
    // 응답을 받지 못했거나 갱신이 로그인을 확인하지 못한 것이다. 저장됐는지 모르므로 실패로 알린다. 저장이 실제로는 됐으면 다시
    // 저장할 때 낡은 저장 번호가 충돌(409)로 거절되어 새로 불러오게 된다. 이름을 바꾼 저장은 옛 이름이 없어 404 라 실패의 글이
    // 남는다(서버는 저장 번호보다 이름을 먼저 본다).
    return { kind: "failed" };
  }
  const { data, error, response } = sent;
  if (data !== undefined) {
    return { kind: "saved", detail: data };
  }
  return response.status === 409 ? { kind: "conflict" } : rejectionOf(response.status, error);
}

/**
 * 지우기의 답. 지워졌다(204. 이미 없는 404 도 그렇게 본다), 지우는 사이에 사이트가 골랐다(422 `in_use`, 그 사이트들), 받은 저장 번호가
 * 낡았다(409), 로그인이 끝났다, 그 밖의 실패다.
 */
export type DeleteLoginServerResult =
  | { readonly kind: "deleted" }
  | { readonly kind: "in-use"; readonly sites: readonly string[] }
  | { readonly kind: "conflict" }
  | { readonly kind: "signed-out" }
  | { readonly kind: "failed" };

/** 거절 줄에서 쓰는 사이트를 고른다. 하나도 없으면 다른 까닭의 422 라 요청 실패다. */
function inUseOf(error: unknown): DeleteLoginServerResult {
  const violations = failureOf(422, error).envelope?.violations ?? [];
  const sites = violations.flatMap((violation) =>
    violation.reason === "in_use" && violation.site !== null ? [violation.site] : [],
  );
  return sites.length === 0 ? { kind: "failed" } : { kind: "in-use", sites };
}

/** 항목 하나를 지운다(`DELETE /operator/login-servers/{name}`). */
export async function deleteLoginServer(
  name: string,
  saveNumber: string,
): Promise<DeleteLoginServerResult> {
  const send = () =>
    operatorClient().DELETE("/operator/login-servers/{name}", {
      params: { path: { name }, query: { save_number: saveNumber } },
    });
  let sent: Awaited<ReturnType<typeof send>>;
  try {
    sent = await sendOperator(send);
  } catch {
    // 응답을 받지 못했거나 갱신이 로그인을 확인하지 못한 것이다. 지워지지 않았다고 본다.
    return { kind: "failed" };
  }
  const { error, response } = sent;
  switch (response.status) {
    case 204:
    case 404:
      return { kind: "deleted" };
    case 401:
      return { kind: "signed-out" };
    case 409:
      return { kind: "conflict" };
    case 422:
      return inUseOf(error);
    default:
      return { kind: "failed" };
  }
}
