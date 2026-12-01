// 위젯이 열릴 때 받는 것(값 파일과 위젯 설정)을 문서 안에 보관하는 곳(widget-login-state 티켓 03).
//
// - 받는 것마다 열쇠(받는 주소)가 하나이고 상태는 넷이다. 받는 중(`loading`), 받음(`ready`), 다시 받으면 풀릴 수 있는 실패
//   (`unavailable`), 없음(`missing`, 404 라 다시 받아도 풀리지 않는다). 같은 열쇠는 문서 안에서 한 번만 받는다. 요소가 여럿
//   서거나 떼었다 붙여도 다시 받지 않는다. 값이 바뀐 것은 문서를 새로 열 때 반영된다. 스스로 다시 받지 않고 `retry` 가
//   불릴 때만, 그것도 `unavailable` 인 열쇠만 다시 받는다.
// - 받는 데 10초를 준다. 넘기면 받지 못한 것이다(`unavailable`).
// - 보관소는 받는 값의 종류마다 하나다(값 파일 하나, 위젯 설정 하나). 두 임베드는 문서 하나에 보관소 한 벌(`documentStores`)을
//   쓰고, 시험은 사례마다 새 한 벌을 지어 문맥(`ReceiveStoresContext`)으로 건넨다. 운영 코드에 시험만 부르는 함수가 없다.
//   시험이 미리 받은 상태로 시작하려면 `put` 을 부른다. `put` 은 받기가 끝날 때 보관소가 스스로 부르는 함수다.

import { createContext, useEffect, useSyncExternalStore } from "react";
import type { RuntimeValues } from "./runtime";
import type { WidgetSettings } from "./widgetSettings";

/** 받는 데 주는 시간. 넘기면 받지 못한 것이다. */
export const RECEIVE_TIMEOUT_MS = 10_000;

export type Receipt<T> =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly value: T }
  /** 다시 받으면 풀릴 수 있는 실패. */
  | { readonly status: "unavailable" }
  /** 없다(404). 다시 받아도 풀리지 않는다. */
  | { readonly status: "missing" };

export const LOADING: Receipt<never> = { status: "loading" };
export const UNAVAILABLE: Receipt<never> = { status: "unavailable" };
export const MISSING: Receipt<never> = { status: "missing" };

export function received<T>(value: T): Receipt<T> {
  return { status: "ready", value };
}

/** 받는 일 하나. 중단 신호를 받아 끝난 상태를 돌려준다. 던지지 않는다. */
export type Receive<T> = (signal: AbortSignal) => Promise<Receipt<T>>;

export class ReceiveStore<T> {
  readonly #entries = new Map<string, Receipt<T>>();
  readonly #listeners = new Set<() => void>();

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  /** 열쇠의 상태. 열쇠가 null 이거나 아직 시작하지 않았으면 받는 중이다. */
  get(key: string | null): Receipt<T> {
    return (key === null ? undefined : this.#entries.get(key)) ?? LOADING;
  }

  /** 열쇠의 상태를 정한다. 받기가 끝나면 이 함수가 불리고, 시험은 받은 상태로 시작하려고 부른다. */
  put(key: string, receipt: Receipt<T>): void {
    this.#entries.set(key, receipt);
    for (const listener of this.#listeners) {
      listener();
    }
  }

  /** 아직 시작하지 않은 열쇠만 받기 시작한다. */
  start(key: string, receive: Receive<T>): void {
    if (!this.#entries.has(key)) {
      this.#run(key, receive);
    }
  }

  /** 다시 받으면 풀릴 수 있는 실패인 열쇠만 다시 받는다. */
  retry(key: string, receive: Receive<T>): void {
    if (this.#entries.get(key)?.status === "unavailable") {
      this.#run(key, receive);
    }
  }

  #run(key: string, receive: Receive<T>): void {
    this.put(key, LOADING);
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, RECEIVE_TIMEOUT_MS);
    void receive(controller.signal).then((receipt) => {
      clearTimeout(timer);
      this.put(key, receipt);
    });
  }
}

/** 문서 하나가 쓰는 보관소 한 벌. */
export interface ReceiveStores {
  readonly values: ReceiveStore<RuntimeValues>;
  readonly settings: ReceiveStore<WidgetSettings>;
}

export function createReceiveStores(): ReceiveStores {
  return { values: new ReceiveStore(), settings: new ReceiveStore() };
}

/** 운영에서 쓰는 보관소. 문서 하나에 한 벌이다. */
export const documentStores: ReceiveStores = createReceiveStores();

export const ReceiveStoresContext = createContext<ReceiveStores>(documentStores);

/**
 * 열쇠의 상태를 읽고, 시작하지 않았으면 받기 시작한다. 열쇠나 받는 일이 null 이면(요청을 보낼 수 없는 설정, `site` 없음) 받지
 * 않고 받는 중으로 남는다. 받기는 그리고 난 뒤의 효과가 시작한다. 서버에서 미리 그릴 때는 늘 받는 중이다.
 */
export function useReceipt<T>(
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
