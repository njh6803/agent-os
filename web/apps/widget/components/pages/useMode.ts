// 위젯의 밝기를 위한 두 훅(widget-login-state 명세 "다크 모드 스위치와 설정 메뉴"). 사람이 고른 밝기와 기기의 설정이다.
import type { Mode } from "@agent-os/ui";
import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { browserStorage, readChosenMode, writeChosenMode } from "../../lib/mode";

/**
 * 사람이 고른 밝기와 고르는 함수. `readable` 이 참일 때만 저장소를 읽는다. 스위치를 숨긴 위젯은 브라우저에 남은 값을 읽지도
 * 쓰지도 않아야 하는데 숨기는지는 위젯 설정을 받아야 알 수 있어서, 거짓인 동안은 읽지 않고 처음 참이 될 때 한 번 읽는다.
 * 읽기는 그리기 전(useLayoutEffect)이라 남은 값으로 한 번 칠해지지 않는 일이 없다. 다른 탭에서 바꾼 값은 열려 있는 위젯에
 * 닿지 않고 다음에 뜰 때 닿는다. 쓰지 못해도 고른 값은 이 화면이 살아 있는 동안 쓴다.
 */
export function useChosenMode({ readable }: { readonly readable: boolean }): {
  readonly chosen: Mode | null;
  readonly choose: (mode: Mode) => void;
} {
  const [chosen, setChosen] = useState<Mode | null>(() =>
    readable ? readChosenMode(browserStorage()) : null,
  );
  const loaded = useRef(readable);
  useLayoutEffect(() => {
    if (readable && !loaded.current) {
      loaded.current = true;
      setChosen(readChosenMode(browserStorage()));
    }
  }, [readable]);
  const choose = useCallback((mode: Mode) => {
    setChosen(mode);
    writeChosenMode(browserStorage(), mode);
  }, []);
  return { chosen, choose };
}

const DARK_QUERY = "(prefers-color-scheme: dark)";

function systemQuery(): MediaQueryList | null {
  return typeof window.matchMedia === "function" ? window.matchMedia(DARK_QUERY) : null;
}

function subscribeSystem(onChange: () => void): () => void {
  const query = systemQuery();
  query?.addEventListener("change", onChange);
  return () => {
    query?.removeEventListener("change", onChange);
  };
}

/** 기기의 설정이 어둡다. 설정을 읽을 수 없는 환경이면 밝은 것으로 본다. */
export function useSystemDark(): boolean {
  return useSyncExternalStore(
    subscribeSystem,
    () => systemQuery()?.matches ?? false,
    () => false,
  );
}
