// 사이트가 토큰을 물은 위젯에 준 답을 위젯 안의 모형으로 옮긴다(widget-login-state 명세 "토큰 답의 꼴"). 페이지 안 방식은
// `tokenProvider` 의 Promise 가 풀린 값을, 메시지 방식(iframe 방식과 URL 방식)은 `agent-os/token` 메시지에서 `type` 과 `id`
// 옆의 칸들을 이 함수에 넘긴다. 답을 읽는 규칙은 페이지 안 방식과 메시지 방식이 같아야 해서 이 모듈 하나만 안다.
//
// 답은 여섯 꼴이다. 토큰 글자만, `{ token, signedIn?, name? }`, 상태 답 넷(`signed-out`, `expired`, `denied`,
// `notice-required`)이다. 어느 것도 아닌 답은 읽지 못한 답이고, 토큰을 받지 못한 것(함수가 없음, 던짐, 10초 안에 답 없음,
// 메시지의 `token: null`)은 "없음"이다. 둘을 가르는 것은 콘솔 기록 때문이다. 읽지 못한 답은 기록을 남기고 없음은 남기지
// 않는다(사이트가 토큰을 주지 않는다는 지금의 답이라서다). URL 방식의 창이 물을 곳을 잃은 것(`no-opener`)도 받지 못한 것의
// 한 갈래다. 사이트가 한 답이 아니라 위젯 창이 스스로 정한 것이라, 답을 읽는 이 모듈은 만들지 않고 `apps/widget/lib/token.ts` 가 낸다.
//
// `signedIn` 과 `name` 은 로그인 상태 줄이 쓴다(lib/login.ts). 상태 답 넷은 모두 그리는 화면이 있다. `signed-out` 은 잠긴
// 화면, `denied` 는 거절 알림, `expired` 는 만료 알림, `notice-required` 는 고지 확인 덮개다. 이름은 Agent OS 로 가는 요청에
// 싣지 않는다.

/** 위젯이 토큰을 물을 때 실을 수 있는 까닭. 사람이 고지를 확인했거나 "로그인 없이 계속"을 골랐다는 것이다. */
export type TokenReason = "notice-acknowledged" | "continue-anonymous";

export type TokenAnswer =
  /** 토큰. `signedIn` 은 `name` 이 빈 글이 아니면 칸이 없어도 참이다. */
  | {
      readonly kind: "token";
      readonly token: string;
      readonly signedIn: boolean;
      readonly name: string | null;
    }
  | { readonly kind: "signed-out" }
  | { readonly kind: "expired"; readonly anonymous: boolean }
  /** 거절. `message` 가 비었거나 글자가 아니면 문장이 없는 것(null)이다. */
  | { readonly kind: "denied"; readonly message: string | null; readonly anonymous: boolean }
  | { readonly kind: "notice-required"; readonly signedIn: boolean; readonly name: string | null }
  /** 토큰을 받지 못했다. 기록을 남기지 않는다. */
  | { readonly kind: "none" }
  /**
   * 토큰을 받지 못했다. URL 방식의 창에서 물을 곳이 없다(자기를 연 창이 없거나 닫혔다, 연 창이 10초 안에 답하지 않았다).
   * 받지 못한 다른 갈래와 같게 다루되, 화면은 "이 창을 연 페이지에서 다시 열어 주세요."를 보인다. 기록을 남기지 않는다.
   */
  | { readonly kind: "no-opener" }
  /** 여섯 꼴 가운데 어느 것도 아니다. */
  | { readonly kind: "unreadable" };

const KNOWN_FIELDS: readonly string[] = [
  "token",
  "signedIn",
  "name",
  "anonymous",
  "status",
  "message",
];
const KNOWN_STATUSES: readonly string[] = ["signed-out", "expired", "denied", "notice-required"];

function isObject(value: unknown): value is object {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function field(source: object, key: string): unknown {
  const value: unknown = Reflect.get(source, key);
  return value;
}

function nonEmptyText(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

/** 로그인 여부와 이름. `name` 이 빈 글이 아니면 `signedIn` 이 없어도 로그인한 것으로 본다. */
function identityOf(source: object): { readonly signedIn: boolean; readonly name: string | null } {
  const name = nonEmptyText(field(source, "name"));
  return { signedIn: field(source, "signedIn") === true || name !== null, name };
}

function readState(source: object, status: unknown): TokenAnswer {
  switch (status) {
    case "signed-out":
      return { kind: "signed-out" };
    case "expired":
      return { kind: "expired", anonymous: field(source, "anonymous") === true };
    case "denied":
      return {
        kind: "denied",
        message: nonEmptyText(field(source, "message")),
        anonymous: field(source, "anonymous") === true,
      };
    case "notice-required":
      return { kind: "notice-required", ...identityOf(source) };
    default:
      return { kind: "unreadable" };
  }
}

/** 받은 답 하나를 모형으로 옮긴다. 아무것도 남기지 않는다. */
export function readTokenAnswer(raw: unknown): TokenAnswer {
  if (typeof raw === "string") {
    return { kind: "token", token: raw, signedIn: false, name: null };
  }
  if (!isObject(raw)) {
    return { kind: "unreadable" };
  }
  const status = field(raw, "status");
  if (status !== undefined) {
    return readState(raw, status);
  }
  const token = field(raw, "token");
  if (typeof token === "string") {
    return { kind: "token", token, ...identityOf(raw) };
  }
  return { kind: "unreadable" };
}

/**
 * 받은 답의 꼴을 적는 글. 아는 칸의 이름과 아는 상태 값 넷만 그대로 싣는다. 모르는 칸은 이름도 값도 싣지 않고 있다는 것만,
 * 모르는 상태는 값 없이 모르는 상태라고만 적는다. 사이트가 토큰 글자를 `status` 값이나 칸 이름에 잘못 넣어도 그 글자가
 * 콘솔에 남지 않게 하려는 것이다(원칙 V). 토큰 글자와 이름과 거절 문장은 값이라 싣지 않는다.
 */
export function describeShape(raw: unknown): string {
  if (!isObject(raw)) {
    if (Array.isArray(raw)) {
      return "배열";
    }
    switch (typeof raw) {
      case "string":
        return "글자";
      case "number":
        return "숫자";
      case "boolean":
        return "참 거짓";
      case "function":
        return "함수";
      default:
        return raw === null ? "null" : typeof raw;
    }
  }
  const parts: string[] = [];
  let unknownField = false;
  for (const key of Object.keys(raw)) {
    if (!KNOWN_FIELDS.includes(key)) {
      unknownField = true;
    } else if (key === "status") {
      const status = field(raw, key);
      parts.push(
        typeof status === "string" && KNOWN_STATUSES.includes(status)
          ? `status: ${status}`
          : "status: 모르는 상태",
      );
    } else {
      parts.push(key);
    }
  }
  if (unknownField) {
    parts.push("모르는 칸 있음");
  }
  return parts.length === 0 ? "객체(칸 없음)" : `객체(${parts.join(", ")})`;
}

/**
 * 받은 답을 읽고, 요청의 토큰으로 쓰지 못하는 답(상태 답 셋, 읽지 못한 답)이면 받은 답의 꼴만 든 기록을 콘솔에 한 줄
 * 남긴다(명세 Further Notes "신뢰와 노출"의 끝 항목). 상태 답을 그리는 화면이 있어도 기록은 남긴다. 토큰 꼴의 답과
 * `notice-required` 는 기록을 남기지 않는다. 뒤의 것은 위젯이 고지 확인 덮개로 그리는 정상 답이라(widget-login-state
 * 티켓 06) 쓰지 못하는 답이 아니다.
 */
export function receiveTokenAnswer(raw: unknown): TokenAnswer {
  const answer = readOrUnreadable(raw);
  if (answer.kind !== "token" && answer.kind !== "notice-required") {
    console.error(`위젯 토큰 답: 쓰지 못하는 답이다. 받은 답의 꼴: ${shapeOrUnknown(raw)}`);
  }
  return answer;
}

// 사이트는 JS 라 칸을 읽는 순간 던지는 getter 나 폐기된 Proxy 를 줄 수 있다. 읽다가 던지면 답을 기다리는 쪽이 영영 풀리지
// 않으므로, 던진 답도 읽지 못한 답으로 돌린다.
function readOrUnreadable(raw: unknown): TokenAnswer {
  try {
    return readTokenAnswer(raw);
  } catch {
    return { kind: "unreadable" };
  }
}

function shapeOrUnknown(raw: unknown): string {
  try {
    return describeShape(raw);
  } catch {
    return "읽을 수 없는 값";
  }
}

/**
 * 메시지 방식의 답(`agent-os/token`)을 읽는다. `type` 과 `id` 는 어느 메시지인지 가리는 겉봉이라 뺀 칸들이 답이다. 칸을
 * 새 객체에 옮길 때 `Object.fromEntries` 를 쓰는 것은 사이트가 보낸 `__proto__` 칸이 새 객체의 프로토타입을 바꾸지 않고
 * 그냥 칸 하나가 되게 하려는 것이다. `status` 없이 `token: null` 이면 사이트가 토큰을 주지 않는다는 지금의 답이라 없음이고
 * 기록을 남기지 않는다.
 */
export function receiveMessageAnswer(message: object): TokenAnswer {
  const fields = Object.fromEntries(
    Object.keys(message)
      .filter((key) => key !== "type" && key !== "id")
      .map((key): [string, unknown] => [key, field(message, key)]),
  );
  if (field(fields, "token") === null && field(fields, "status") === undefined) {
    return { kind: "none" };
  }
  return receiveTokenAnswer(fields);
}
