// 사람이 고른 밝기를 브라우저에 남기고 읽는다(widget-login-state 명세 "다크 모드 스위치와 설정 메뉴"의 저장).
//
// - 값은 `localStorage` 의 열쇠 `agent-os-widget:mode` 하나에 `light` 나 `dark` 로 둔다. 사이트마다 나누지 않는다. 밝기는
//   사이트가 아니라 사람의 선호이기 때문이다. 그 저장소가 어느 출처의 것인지는 임베드 방식이 정한다(EMBED.md).
// - 읽지 못하면(저장소가 없거나 막혔다. 접근만 해도 던질 수 있다) 고른 값이 없는 것으로 읽고, 쓰지 못하면 아무 것도 남기지
//   않고 알리지도 않는다. 쓰지 못한 값은 부르는 쪽이 그 화면이 살아 있는 동안만 쓴다.
// - 저장소는 인자로 받는다. 시험이 막힌 저장소를 건넬 수 있고, DOM 이 없는 환경(node 시험)에서도 도는 순수한 함수로 둔다.
//   브라우저의 저장소는 `browserStorage()` 가 건넨다.
import { MODES, type Mode } from "@agent-os/ui";

export const MODE_STORAGE_KEY = "agent-os-widget:mode";

/** `localStorage` 가 갖는 것 가운데 이 파일이 쓰는 둘. */
export interface ModeStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** 브라우저의 `localStorage`. 없거나 접근이 막혔으면 null 이다(접근하는 것만으로 던지는 브라우저가 있다). */
export function browserStorage(): ModeStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function isMode(value: string): value is Mode {
  return MODES.some((mode) => mode === value);
}

/** 사람이 고른 값. 저장소가 없거나 읽지 못했거나 두 값 밖이면 null 이다. */
export function readChosenMode(storage: ModeStorage | null): Mode | null {
  if (storage === null) {
    return null;
  }
  try {
    const value = storage.getItem(MODE_STORAGE_KEY);
    return value !== null && isMode(value) ? value : null;
  } catch {
    return null;
  }
}

/** 고른 값을 남긴다. 저장소가 없거나 쓰지 못해도 던지지 않고 그냥 남기지 않는다. */
export function writeChosenMode(storage: ModeStorage | null, mode: Mode): void {
  if (storage === null) {
    return;
  }
  try {
    storage.setItem(MODE_STORAGE_KEY, mode);
  } catch {
    // 쓰지 못한 값은 부르는 쪽이 그 화면이 살아 있는 동안만 쓴다.
  }
}
