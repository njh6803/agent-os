// 저장하지 않은 바뀜이 있는 화면이 문(`OperatorScreen`)에게 "지금은 로그인 화면으로 바꾸지 말아 달라"고 알리는 훅(portal-admin 티켓 08).
//
// 로그인이 끝난 것을 문이 알면 본문을 "로그인이 필요하다" 화면으로 바꾼다. 그러면 운영자가 고치던 양식이 사라진다. 바뀐 칸이 있는
// 화면은 그 동안 `useUnsavedHold(바뀐 칸 수)` 로 자리를 잡아 두고, 문은 그것이 있으면 마지막으로 보인 계정 이름과 본문을 그대로 그린다. 그
// 화면이 저장 띠에 "로그인이 끝났다"고 알린다. 바뀜이 없어지면(저장, 되돌리기, 화면을 떠남) 자리는 풀리고 문은 본래대로 답을 따른다.

"use client";

import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

interface Hold {
  /** 자리를 잡는다. 돌려받은 함수로 푼다. */
  readonly take: () => () => void;
  /** 자리를 잡은 화면이 있다. */
  readonly held: boolean;
}

const HoldContext = createContext<Hold | null>(null);

export function UnsavedHoldProvider({ children }: { readonly children: ReactNode }) {
  const [count, setCount] = useState(0);
  const take = useCallback(() => {
    setCount((now) => now + 1);
    return () => {
      setCount((now) => now - 1);
    };
  }, []);
  const value = useMemo(() => ({ take, held: count > 0 }), [take, count]);
  return <HoldContext value={value}>{children}</HoldContext>;
}

/**
 * 바뀐 칸 수를 넘겨 부른다. 0 보다 큰 동안 자리를 잡는다. 문이 없는 자리(스토리 등)에서는 아무 일도 하지 않는다. 바뀐 칸이 없어도
 * 화면을 지켜야 하는 창(지우기 확인 창)은 떠 있는 동안 1 을 넘긴다.
 */
export function useUnsavedHold(changedCount: number): void {
  const active = changedCount > 0;
  const hold = use(HoldContext);
  const take = hold?.take;
  useEffect(() => {
    if (!active || take === undefined) {
      return undefined;
    }
    return take();
  }, [active, take]);
}

/** 바뀜을 저장하지 않은 화면이 있는지. 문이 읽는다. */
export function useUnsavedHeld(): boolean {
  return use(HoldContext)?.held ?? false;
}
