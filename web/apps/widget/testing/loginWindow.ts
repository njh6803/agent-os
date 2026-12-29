// 로그인 단추가 여는 새 창의 흉내(widget-login-state 티켓 07). jsdom 에는 `window.open` 이 실제로 서 있지 않아(불러도 아무것도
// 열리지 않고 "Not implemented" 만 남는다) 시험이 그 함수를 엿보고, 연 창의 `closed` 를 시험이 정한다. 부른 인자와 부른 차례를
// 적어, 위젯이 누른 처리 안에서 곧바로(토큰을 묻기 전에) 열었는지를 가른다. 엿본 함수는 setup.ts 의 `vi.restoreAllMocks` 가 걷는다.

import { vi } from "vitest";

export interface FakeLogin {
  /** `window.open` 을 부른 인자. 부른 차례대로. 인자를 안 준 칸은 비어 있다. */
  readonly calls: (readonly unknown[])[];
  /** 부른 일과 시험이 더하는 일을 적는 차례. `window.open` 은 "open" 을 적는다. */
  readonly log: string[];
  /** 연 창을 닫는다. 위젯이 1초마다 `closed` 를 보다가 알아챈다. */
  close: () => void;
}

/**
 * `window.open` 을 엿본다. `blocked` 면 브라우저가 막은 것처럼 아무 창도 돌려주지 않고(null), 아니면 `closed` 를 시험이 정하는
 * 창을 돌려준다. `onOpen` 은 `window.open` 이 불리는 그 순간에 부른다(그 순간의 저장소를 볼 때 쓴다).
 */
export function fakeWindowOpen(
  options: { readonly blocked?: boolean; readonly onOpen?: () => void } = {},
): FakeLogin {
  let closed = false;
  const handle = new Proxy(window, {
    get(target, property) {
      if (property === "closed") {
        return closed;
      }
      const value: unknown = Reflect.get(target, property);
      return value;
    },
  });
  const fake: FakeLogin = {
    calls: [],
    log: [],
    close: () => {
      closed = true;
    },
  };
  vi.spyOn(window, "open").mockImplementation((...args: unknown[]) => {
    fake.calls.push(args);
    fake.log.push("open");
    options.onOpen?.();
    return options.blocked === true ? null : handle;
  });
  return fake;
}
