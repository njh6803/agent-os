// 위젯이 열릴 때 받는 값 파일(`/widget/runtime.json`, widget-runtime-values 티켓 01). 시작 래퍼가 뜰 때 사이트 파일에서 합친
// 허용 출처와 가장 작은 요청 글자 수 상한을 이 파일로 쓰고(tools/runtime.ts), 두 임베드가 열릴 때 받아 화면에 쓴다. 받은 것을
// 보관하고 위젯 설정 받기와 하나의 받는 상태로 합치는 것은 lib/received.ts 와 hooks/queries/receiving 이다. 이 파일은 값 파일을
// 한 번 받는 일과 그 답을 읽는 일만 한다.
//
// - 받는 자리는 임베드의 기준 주소 아래 `/widget/runtime.json` 이다. iframe 방식은 자기 페이지의 출처, 페이지 안 방식은 번들
//   스크립트가 실려 온 출처다(lib/connection.ts, element/base.ts). 쿠키와 자격 증명은 싣지 않는다. 응답의 CORS 머리는 설정
//   파일(next.config.ts)이 달아 어느 사이트 페이지에서도 읽힌다.
// - 받은 답은 두 키만 본다. 모르는 키는 무시한다. 허용 출처는 글자의 목록이고 상한은 1 이상의 정수다. 상한을 안전한 정수로
//   좁히지 않는다. 사이트 파일이 위로 막지 않고 받은 큰 상한에서 위젯이 닫히지 않게 하려는 것이다.
// - 실패는 둘로 가른다. 값 파일이 없는 404 는 설정이 틀린 것이라 다시 받아도 풀리지 않는다(`missing`). 요청 실패, 5xx, 10초
//   안에 답 없음, 읽지 못하는 답, 404 가 아닌 200 밖의 답은 다시 받으면 풀릴 수 있다(`unavailable`).
// - 전역 `fetch` 를 직접 쓰는 파일이다. 부르는 것이 Agent OS 의 API 가 아니라 위젯 자신의 정적 파일이라 생성 클라이언트를
//   거치지 않는다(web/eslint.config.mjs 의 예외가 이 파일 하나만 푼다).

import { MISSING, UNAVAILABLE, received, type Receipt } from "./received";

/** 값 파일의 경로. 위젯의 basePath(next.config.ts) 아래 공개 파일이다. */
export const RUNTIME_PATH = "/widget/runtime.json";

/** 값 파일의 내용. */
export interface RuntimeValues {
  /** 모든 사이트의 허용 출처를 합친 목록. 비면 postMessage 를 모두 버린다(ADR 0024 의 fail-closed). */
  readonly allowedOrigins: readonly string[];
  /** 모든 사이트의 요청 글자 수 상한 가운데 가장 작은 값. 세는 단위는 코드 포인트다. */
  readonly requestChars: number;
}

function isTexts(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

/** 받은 JSON 을 값으로 읽는다. 읽지 못하면 null. */
function readValues(body: unknown): RuntimeValues | null {
  if (typeof body !== "object" || body === null) {
    return null;
  }
  const allowedOrigins = "allowedOrigins" in body ? body.allowedOrigins : undefined;
  const requestChars = "requestChars" in body ? body.requestChars : undefined;
  if (
    !isTexts(allowedOrigins) ||
    typeof requestChars !== "number" ||
    !Number.isInteger(requestChars) ||
    requestChars < 1
  ) {
    return null;
  }
  return { allowedOrigins, requestChars };
}

/** 임베드의 기준 주소 아래 값 파일의 주소. 받은 것을 보관하는 열쇠이기도 하다. */
export function runtimeValuesUrl(baseUrl: URL): string {
  return new URL(RUNTIME_PATH, baseUrl).href;
}

/** 값 파일을 한 번 받는다. 던지지 않고 끝난 상태를 돌려준다. */
export async function receiveRuntimeValues(
  url: string,
  signal: AbortSignal,
): Promise<Receipt<RuntimeValues>> {
  try {
    const response = await fetch(url, { credentials: "omit", signal });
    if (response.status === 404) {
      return MISSING;
    }
    if (!response.ok) {
      return UNAVAILABLE;
    }
    const values = readValues(await response.json());
    return values === null ? UNAVAILABLE : received(values);
  } catch {
    // 요청 실패, 시간 초과(중단), JSON 이 아닌 답.
    return UNAVAILABLE;
  }
}
