// 사람이 다른 창에 다녀온 것을 알리는 신호(widget-login-state 명세 "새 창 로그인과 돌아온 신호")의 흉내. jsdom 의 문서는
// `visibilityState` 가 늘 `visible` 이라 시험이 그 값을 바꾸고 `visibilitychange`, `focus`, `pageshow` 를 직접 낸다.

let state: DocumentVisibilityState = "visible";
let patched = false;

function patch(): void {
  if (patched) {
    return;
  }
  patched = true;
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => state,
  });
}

/** 문서가 가려진다. 다른 창이나 탭으로 갔다. 아직 돌아온 것이 아니라 위젯은 묻지 않는다. */
export function hideDocument(): void {
  patch();
  state = "hidden";
  document.dispatchEvent(new Event("visibilitychange"));
}

/** 문서가 다시 보인다. */
export function showDocument(): void {
  patch();
  state = "visible";
  document.dispatchEvent(new Event("visibilitychange"));
}

/** 창이 포커스를 받는다. */
export function focusWindow(): void {
  window.dispatchEvent(new Event("focus"));
}

/** 되살아난 페이지(`persisted` 가 참인 `pageshow`). 뒤로 가기 캐시에서 되살아난 것이다. */
export function showRevivedPage(): void {
  window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
}

/** 처음 뜬 페이지(`persisted` 가 거짓인 `pageshow`). 돌아온 것이 아니라 위젯은 묻지 않는다. */
export function showFirstPage(): void {
  window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: false }));
}

/** setup.ts 가 시험마다 부른다. */
export function resetSignals(): void {
  state = "visible";
  if (patched) {
    Reflect.deleteProperty(document, "visibilityState");
    patched = false;
  }
}
