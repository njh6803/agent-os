// 위젯 시험이 쓰는 받은 것의 보관소(lib/received.ts)와, 값 파일(lib/runtime.ts)에 미리 두는 값. 허용 출처는 사이트의 흉내 하나이고
// 글자 수 상한은 서버의 기본값 20,000 이다. 사례마다 새 보관소에 값 파일을 받은 상태로 시작하도록 testing/setup.ts 가
// `resetStores` 를 부른다. 값 파일을 실제로 받는 길(받기 전, 실패, 404, 10초)은 components/pages/WidgetRuntimeValues.test.tsx 가
// 응답을 흉내 내어 따로 본다. 운영 코드에는 시험만 부르는 함수가 없고, 시험은 보관소를 문맥(`ReceiveStoresContext`)으로 건넨다
// (testing/widget.tsx 의 `openWidget`).

import { createReceiveStores, received, type ReceiveStores } from "../lib/received";
import { runtimeValuesUrl, type RuntimeValues } from "../lib/runtime";
import { SITE_ORIGIN } from "./site";

export const DEFAULT_VALUES: RuntimeValues = {
  allowedOrigins: [SITE_ORIGIN],
  requestChars: 20_000,
};

let current: ReceiveStores = createReceiveStores();

/** 지금 사례의 보관소. 그릴 때마다 이것을 문맥으로 건넨다. */
export function currentStores(): ReceiveStores {
  return current;
}

/** 아무것도 받지 않은 새 보관소로 바꾼다. 받는 길을 보는 사례가 쓴다. */
export function emptyStores(): ReceiveStores {
  current = createReceiveStores();
  return current;
}

/** 새 보관소로 바꾸고 기준 주소 아래 값 파일을 받은 상태로 둔다. 값을 주지 않으면 기본값이다. */
export function resetStores(baseUrl: URL, values: RuntimeValues = DEFAULT_VALUES): void {
  emptyStores();
  seedValues(baseUrl, values);
}

/** 지금 보관소에서 기준 주소 아래 값 파일을 받은 상태로 둔다. 값을 주지 않으면 기본값이다. */
export function seedValues(baseUrl: URL, values: RuntimeValues = DEFAULT_VALUES): void {
  current.values.put(runtimeValuesUrl(baseUrl), received(values));
}
