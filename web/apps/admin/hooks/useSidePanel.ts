import { type RefObject, useEffect, useRef } from "react";

/**
 * 화면 위에 뜨는 옆 패널(실행 패널)의 포커스와 Esc. 열리면 포커스가 닫기 버튼(이름 "닫기")으로 가고, 닫히면 처음 패널을 열 때
 * 포커스가 있던 곳으로 돌아온다. 키보드 사용자가 Esc 로 닫는 길과 같은 자리에서 시작하게 한다. 이미 열린 채 내용만 바뀔 때는
 * 포커스를 옮기지 않으므로, 돌아가는 곳은 처음 연 버튼이다. 돌려준 ref 를 패널의 뿌리에 단다.
 */
export function useSidePanel(onClose: () => void): RefObject<HTMLElement | null> {
  const panelRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const opener = document.activeElement;
    panelRef.current?.querySelector<HTMLElement>("button[aria-label='닫기']")?.focus();
    return () => {
      // 주소로 바로 열려 포커스가 문서 바탕에 있었으면 돌려줄 자리가 없다.
      if (opener instanceof HTMLElement && opener !== document.body && opener.isConnected) {
        opener.focus();
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  return panelRef;
}
