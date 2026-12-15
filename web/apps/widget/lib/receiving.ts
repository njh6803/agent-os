// 값 파일과 위젯 설정 받기를 하나의 받는 상태로 합친다(widget-login-state 명세 "값 파일과 합치기"). 화면은 두 받기를 가르지
// 않고 아래 넷 가운데 하나만 본다.
//
// - 하나라도 끝나지 않았으면 받는 중이다(`receiving`).
// - 하나라도 404 면 올바르지 않음이다(`invalid`). 다른 하나가 실패했어도 같다. 404 는 다시 시도해도 바뀌지 않기 때문이다.
// - 404 가 없고 하나라도 실패했으면(네트워크, 5xx, 10초 넘게 답 없음, 옮기지 못한 답) 받아 오지 못함이다(`failed`). 그때
//   "다시 시도" 는 실패한 받기만 다시 부른다(hooks/queries/receiving). 이미 받은 것은 다시 부르지 않는다.
// - 위젯 설정이 null 이면(`site` 가 없어 받지 않는다) 값 파일 하나만 보고, 넷의 뜻은 같다.

import type { WidgetSettings } from "@agent-os/widget-ui";
import type { Receipt } from "./received";
import type { RuntimeValues } from "./runtime";

export type Receiving =
  | { readonly status: "receiving" }
  | {
      readonly status: "ready";
      readonly values: RuntimeValues;
      /** `site` 가 없으면 받지 않아 null 이다. */
      readonly settings: WidgetSettings | null;
    }
  | { readonly status: "failed" }
  | { readonly status: "invalid" };

export function combineReceipts(
  values: Receipt<RuntimeValues>,
  settings: Receipt<WidgetSettings> | null,
): Receiving {
  const parts = settings === null ? [values] : [values, settings];
  if (parts.some((part) => part.status === "loading")) {
    return { status: "receiving" };
  }
  if (parts.some((part) => part.status === "missing")) {
    return { status: "invalid" };
  }
  if (values.status !== "ready") {
    return { status: "failed" };
  }
  if (settings === null) {
    return { status: "ready", values: values.value, settings: null };
  }
  if (settings.status !== "ready") {
    return { status: "failed" };
  }
  return { status: "ready", values: values.value, settings: settings.value };
}
