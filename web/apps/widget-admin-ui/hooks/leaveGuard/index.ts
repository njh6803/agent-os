// 저장하지 않은 채 화면을 떠나려는 것을 막고 한 번 묻는 훅(portal-admin 티켓 08, 명세 "바뀜, 저장 띠, 떠날 때"). 바뀐 칸이 있는 동안
// (`active`) 두 가지를 한다.
//
// - 같은 탭에서 다른 곳으로 가는 링크를 누르면 가기 전에 멈추고 `asking` 을 참으로 한다. 쓰는 쪽이 확인 창을 띄운다. 링크는 `next/link`
//   든 평범한 `<a>` 든 같다. 문서의 누름을 가장 먼저(캡처 단계) 받아 Next 의 처리기에 닿기 전에 멈추기 때문이다. 새 탭으로 여는 링크
//   (`target`), 내려받기, 조합 키(새 탭으로 열기)를 누른 것, 주소가 같은 링크(탭 안의 이동)는 떠나는 것이 아니라 막지 않는다.
// - 브라우저 탭을 닫거나 새로 고칠 때는 브라우저가 띄우는 확인에 맡긴다(`beforeunload`). 우리 글을 싣지 못하는 확인이다.
//
// "버리고 떠나기"(`leave`)는 멈춘 링크를 다시 눌러 본래 가려던 길로 보낸다. 그 누름은 막지 않고, 하드 이동이면 브라우저의 확인도 한
// 번 더 띄우지 않는다. 뒤로 가기(`popstate`)는 막지 않는다. 막을 수 있는 정식 이벤트가 없고 기록을 어지럽히는 길뿐이다.
import { useCallback, useEffect, useRef, useState } from "react";

function leavesPage(link: HTMLAnchorElement): boolean {
  if ((link.target !== "" && link.target !== "_self") || link.hasAttribute("download")) {
    return false;
  }
  // 풀 수 없는 주소(`http://[` 꼴)는 `new URL` 이 던진다. 문서 전체의 누름을 받는 처리기에서 던지면 그 누름이 깨지므로 떠나는 링크로
  // 보지 않고 지나보낸다. 브라우저가 알아서 한다.
  let to: URL;
  try {
    to = new URL(link.href);
  } catch {
    return false;
  }
  if (to.protocol !== "https:" && to.protocol !== "http:") {
    return false;
  }
  const here = window.location;
  return to.origin !== here.origin || to.pathname !== here.pathname || to.search !== here.search;
}

export interface LeaveGuard {
  /** 떠나려는 링크를 멈췄고 답을 기다린다. */
  readonly asking: boolean;
  /** 머무른다. */
  readonly stay: () => void;
  /** 버리고 멈춘 링크로 간다. */
  readonly leave: () => void;
}

/** 바뀐 칸이 하나라도 있는 동안(`changedCount` 가 0 보다 큰 동안) 지킨다. */
export function useLeaveGuard(changedCount: number): LeaveGuard {
  const active = changedCount > 0;
  const [asking, setAsking] = useState(false);
  const stopped = useRef<HTMLAnchorElement | null>(null);
  const passing = useRef(false);

  useEffect(() => {
    if (!active) {
      return undefined;
    }
    passing.current = false;
    function onClick(event: MouseEvent): void {
      if (
        passing.current ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || !leavesPage(link)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      stopped.current = link;
      setAsking(true);
    }
    function onBeforeUnload(event: BeforeUnloadEvent): void {
      if (!passing.current) {
        event.preventDefault();
      }
    }
    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onBeforeUnload);
      // 지키는 일이 끊기면 멈춘 링크와 묻는 중이라는 표시도 함께 버린다. 남기면 다음에 다시 고칠 때 낡은 확인 창이 저절로 뜬다.
      stopped.current = null;
      setAsking(false);
    };
  }, [active]);

  const stay = useCallback(() => {
    stopped.current = null;
    setAsking(false);
  }, []);

  const leave = useCallback(() => {
    const link = stopped.current;
    stopped.current = null;
    setAsking(false);
    passing.current = true;
    link?.click();
  }, []);

  return { asking: asking && active, stay, leave };
}
