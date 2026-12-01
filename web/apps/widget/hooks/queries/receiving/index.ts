// 위젯이 열릴 때 받는 두 가지(값 파일, 위젯 설정)를 하나의 받는 상태로 주는 훅(widget-login-state 티켓 03).
// 받은 것은 문서 하나에 한 번만 받아 보관한다(lib/received.ts). 합치는 규칙은 lib/receiving.ts 다.
//
// - `site` 가 없으면 위젯 설정을 받지 않고 값 파일 하나만 받는다.
// - `site` 가 `.` 이나 `..` 이면 요청을 보내지 않고 등록되지 않은 사이트의 답을 받은 것과 같게 다룬다. 경로의 조각으로 실리면
//   다른 경로를 부르게 된다(widget-login-state 명세 "임베드 속성 `site`"). 그 밖의 꼴은 위젯이 검사하지 않고 위젯 관리
//   서버가 같은 404 로 답한다.
// - 위젯 설정을 옮기지 못한 답은 받아 오지 못한 것이다(다시 시도하면 풀릴 수 있다). 까닭은 console.error 로 남긴다. 기본값으로
//   그린 항목과 없는 것으로 다룬 주소도 항목의 이름을 든 글로 남긴다.
// - "다시 시도" 는 실패한 받기만 다시 부른다.

import { useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { readSiteSettings } from "../../../api/widget-settings";
import {
  LOADING,
  MISSING,
  ReceiveStoresContext,
  UNAVAILABLE,
  received,
  type Receipt,
  type Receive,
  type ReceiveStore,
} from "../../../lib/received";
import { combineReceipts, type Receiving } from "../../../lib/receiving";
import { receiveRuntimeValues, runtimeValuesUrl, type RuntimeValues } from "../../../lib/runtime";
import { readWidgetSettings, type WidgetSettings } from "../../../lib/widgetSettings";

function notRegistered(site: string): string {
  return `위젯 site: ${JSON.stringify(site)} 는 등록된 사이트가 아니다. 위젯 설정을 받지 못해 요청을 보내지 않는다`;
}

async function receiveWidgetSettings(
  baseUrl: URL,
  site: string,
  signal: AbortSignal,
): Promise<Receipt<WidgetSettings>> {
  if (site === "." || site === "..") {
    console.error(notRegistered(site));
    return MISSING;
  }
  const answer = await readSiteSettings(baseUrl, site, signal);
  if (answer.kind === "missing") {
    console.error(notRegistered(site));
    return MISSING;
  }
  if (answer.kind === "failed") {
    return UNAVAILABLE;
  }
  const reading = readWidgetSettings(answer.body);
  if (reading.kind === "unreadable") {
    console.error(`위젯 설정: 위젯 관리 서버의 답을 옮기지 못했다. ${reading.reason}`);
    return UNAVAILABLE;
  }
  for (const problem of reading.problems) {
    console.error(problem);
  }
  return received(reading.settings);
}

/**
 * 열쇠의 상태를 읽고, 시작하지 않았으면 받기 시작한다. 열쇠나 받는 일이 null 이면(요청을 보낼 수 없는 설정, `site` 없음) 받지
 * 않고 받는 중으로 남는다. 받기는 그리고 난 뒤의 효과가 시작한다. 서버에서 미리 그릴 때는 늘 받는 중이다.
 */
function useReceipt<T>(
  store: ReceiveStore<T>,
  key: string | null,
  receive: Receive<T> | null,
): Receipt<T> {
  const receipt = useSyncExternalStore(
    store.subscribe,
    () => store.get(key),
    () => LOADING,
  );
  useEffect(() => {
    if (key !== null && receive !== null) {
      store.start(key, receive);
    }
  }, [store, key, receive]);
  return receipt;
}

export interface ReceivingControls {
  readonly receiving: Receiving;
  /** 실패한 받기만 다시 받는다. */
  readonly retry: () => void;
}

/**
 * 임베드의 기준 주소 아래 값 파일과 `site` 의 위젯 설정을 받아 하나의 상태로 준다. `baseUrl` 이 null 이면(요청을 보낼 수 없는
 * 설정) 받지 않고 받는 중으로 남는다.
 */
export function useReceiving(baseUrl: URL | null, site: string | null): ReceivingControls {
  const stores = useContext(ReceiveStoresContext);
  const base = baseUrl === null ? null : baseUrl.href;
  const valuesKey = baseUrl === null ? null : runtimeValuesUrl(baseUrl);
  const settingsKey = base === null || site === null ? null : JSON.stringify([base, site]);

  const receiveValues = useMemo<Receive<RuntimeValues> | null>(
    () => (valuesKey === null ? null : (signal) => receiveRuntimeValues(valuesKey, signal)),
    [valuesKey],
  );
  const receiveSettings = useMemo<Receive<WidgetSettings> | null>(
    () =>
      base === null || site === null
        ? null
        : (signal) => receiveWidgetSettings(new URL(base), site, signal),
    [base, site],
  );

  const values = useReceipt(stores.values, valuesKey, receiveValues);
  const settings = useReceipt(stores.settings, settingsKey, receiveSettings);

  const retry = useCallback(() => {
    if (valuesKey !== null && receiveValues !== null) {
      stores.values.retry(valuesKey, receiveValues);
    }
    if (settingsKey !== null && receiveSettings !== null) {
      stores.settings.retry(settingsKey, receiveSettings);
    }
  }, [stores, valuesKey, receiveValues, settingsKey, receiveSettings]);

  return { receiving: combineReceipts(values, site === null ? null : settings), retry };
}
