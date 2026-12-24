// 로그인 서버의 비밀 값을 암호화하는 길(`POST /internal/login-server-secret`)과 항목의 상태를 답하는 길(`POST
// /internal/login-server-states`)의 요청 읽기와 답 짓기(portal-login-admin 명세 "비밀 값이 지나는 길", 티켓 01). 순수 함수만
// 두고 소켓과 헤더는 모른다(`handler.ts` 가 잇는다). 요청과 답의 꼴은 위젯 관리 서버의 계약이 정하고 답은 그 타입으로 짓는다.
// 비밀 값과 암호화한 글은 답의 제자리 밖 어디에도 싣지 않는다. 상태의 길은 풀리지 않는 값을 로그에 남기지 않는다.

import type { components } from "@agent-os/widget-admin-client/internal";
import { LOGIN_SERVER_ADDRESS_PATHS } from "./paths.ts";
import type { SecretSeal } from "./secret-seal.ts";

type Schemas = components["schemas"];
export type LoginServerSecretRequest = Readonly<Schemas["LoginServerSecretRequest"]>;
export type LoginServerToCheck = Readonly<Schemas["LoginServerToCheck"]>;

/** 한 번에 받는 항목의 수. 위젯 관리 서버는 항목을 모두 보내므로 넉넉한 상한을 두어 터무니없는 요청을 거절한다. */
export const MAX_ASKED_LOGIN_SERVERS = 1000;

/** 상태의 길의 본문에서 항목의 목록이 든 칸. 계약의 칸 이름에 묶어 위젯 관리 서버가 그 이름을 바꾸면 타입 검사가 빨개진다. */
const LOGIN_SERVERS_FIELD = "login_servers" satisfies keyof Schemas["LoginServerStatesRequest"];

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function jsonRecordOf(text: string): Readonly<Record<string, unknown>> | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  return isRecord(parsed) ? parsed : undefined;
}

/** 암호화하는 길의 본문을 읽는다. 계약의 꼴이 아니면 undefined 이다. 모르는 칸은 무시한다. */
export function parseSecretRequest(text: string): LoginServerSecretRequest | undefined {
  const record = jsonRecordOf(text);
  if (record === undefined) {
    return undefined;
  }
  const { issuer, client_id, client_secret } = record;
  return typeof issuer === "string" &&
    typeof client_id === "string" &&
    typeof client_secret === "string"
    ? { issuer, client_id, client_secret }
    : undefined;
}

function toCheckOf(raw: unknown): LoginServerToCheck | undefined {
  if (!isRecord(raw)) {
    return undefined;
  }
  const { name, issuer, client_id, client_secret_sealed } = raw;
  return typeof name === "string" &&
    typeof issuer === "string" &&
    typeof client_id === "string" &&
    typeof client_secret_sealed === "string"
    ? { name, issuer, client_id, client_secret_sealed }
    : undefined;
}

/** 상태의 길의 본문에서 물은 항목들을 읽는다. 계약의 꼴이 아니거나 항목의 수가 상한을 넘으면 undefined 이다. */
export function parseStatesRequest(text: string): readonly LoginServerToCheck[] | undefined {
  const raws = jsonRecordOf(text)?.[LOGIN_SERVERS_FIELD];
  if (!Array.isArray(raws) || raws.length > MAX_ASKED_LOGIN_SERVERS) {
    return undefined;
  }
  const entries: LoginServerToCheck[] = [];
  for (const raw of raws) {
    const entry = toCheckOf(raw);
    if (entry === undefined) {
      return undefined;
    }
    entries.push(entry);
  }
  return entries;
}

/** 비밀 값 하나를 발급자와 클라이언트 식별자에 묶어 암호화한다. */
export function answerSecret(
  asked: LoginServerSecretRequest,
  secretSeal: SecretSeal,
): Schemas["LoginServerSecretAnswer"] {
  return {
    client_secret_sealed: secretSeal.seal(asked.client_secret, {
      issuer: asked.issuer,
      clientId: asked.client_id,
    }),
  };
}

/** 등록할 주소 넷의 틀. 앞부분은 설정 파일의 공개 주소이고 이름이 들 자리는 `{name}` 이다. */
function addressTemplates(publicOrigin: string): Schemas["AddressTemplates"] {
  const { login, logout, loginCallback, logoutDone } = LOGIN_SERVER_ADDRESS_PATHS;
  return {
    login: `${publicOrigin}${login}`,
    logout: `${publicOrigin}${logout}`,
    login_callback: `${publicOrigin}${loginCallback}`,
    logout_done: `${publicOrigin}${logoutDone}`,
  };
}

/** 풀리지 않는 항목의 이름을 물은 차례대로 답하고 주소의 틀을 함께 싣는다. */
export function answerStates(
  asked: readonly LoginServerToCheck[],
  secretSeal: SecretSeal,
  publicOrigin: string,
): Schemas["LoginServerStatesAnswer"] {
  return {
    unreadable: asked
      .filter(
        (entry) =>
          secretSeal.open(entry.client_secret_sealed, {
            issuer: entry.issuer,
            clientId: entry.client_id,
          }) === undefined,
      )
      .map((entry) => entry.name),
    addresses: addressTemplates(publicOrigin),
  };
}
