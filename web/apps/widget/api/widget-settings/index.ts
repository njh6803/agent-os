// 위젯 관리 서버에서 사이트 하나의 위젯 설정을 읽는 요청 함수(widget-login-state 티켓 03). 공개 경로
// `GET /widget-settings/{site}` 는 토큰이 없다. 생성 클라이언트의 공개 경로용 팩토리가 자격 증명을 싣지 않고 머리를 더하지
// 않으며, 위젯도 그 요청에 머리나 자격 증명을 더하지 않는다. CORS 안전 목록 밖의 머리를 달면 브라우저가 본 요청 앞에
// `OPTIONS` 물음을 보내는데 위젯 관리 서버는 그 물음에 답하지 않아 받기가 실패한다(widget-admin-server 명세 "응답 머리").
// 기준 주소는 부르는 쪽이 임베드마다 넘긴다. 값 파일을 받는 주소와 같은 출처다(lib/connection.ts).

import { createPublicClient } from "@agent-os/widget-admin-client";

export type WidgetSettingsAnswer =
  /** 200. 본문은 생성 타입을 믿지 않고 실행 중에 모양을 보는 쪽(lib/widgetSettings.ts)이 읽는다. */
  | { readonly kind: "found"; readonly body: unknown }
  /** 등록되지 않은 사이트(404). 다시 받아도 바뀌지 않는다. */
  | { readonly kind: "missing" }
  /** 그 밖. 네트워크 실패, 5xx, 중단, JSON 이 아닌 답이다. 다시 받으면 풀릴 수 있다. */
  | { readonly kind: "failed" };

/** 사이트 하나의 위젯 설정을 읽는다. 던지지 않는다. 연결은 `signal` 로 끊는다. */
export async function readSiteSettings(
  baseUrl: URL,
  site: string,
  signal: AbortSignal,
): Promise<WidgetSettingsAnswer> {
  try {
    const { data, response } = await createPublicClient(baseUrl).GET("/widget-settings/{site}", {
      params: { path: { site } },
      signal,
    });
    if (response.status === 404) {
      return { kind: "missing" };
    }
    return data === undefined ? { kind: "failed" } : { kind: "found", body: data };
  } catch {
    return { kind: "failed" };
  }
}
