// 위젯 관리 화면의 창(portal-admin 티켓 08, 완성 화면 `mk-leave.dc.html`). 어두운 막 위에 가운데 정렬한 카드가 뜨고, 제목과 내용이
// 선다. 디자인 시스템의 부품이 아니라 앱이 짓는다(ADR 0026). 관리 화면 앱(`web/apps/admin`)의 창과 같은 방식이고, 앱 사이에서는
// import 하지 않으므로 사본이다.
//
// 가운데 정렬은 카드의 `m-auto` 가 한다. 바깥 요소를 `items-center` 로 가운데 정렬하면 창이 화면보다 높을 때 위쪽이 스크롤 범위 밖으로
// 밀려 닿지 못한다(좁은 폭의 미리보기 창에서 제목이 -91px 에 있었다). `m-auto` 는 짧은 창을 가운데에 두고 긴 창은 위에서부터 굴린다.
//
// 본문 칸의 `fixed` 요소가 그 칸을 기준으로 서지 않게 문서 `body` 에 포털로 그린다. 창이 열리면 첫 조작 요소에 포커스가 가고, Tab 은 창
// 안에서 돌며, 닫히면 포커스가 열기 전의 자리로 돌아온다(그 자리가 아직 문서에 있을 때만이다). Esc 로 닫는다. 막을 눌러서는 닫지 않고
// 포커스도 창 밖으로 옮기지 않는다.
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
} from "react";
import { createPortal } from "react-dom";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusables(box: HTMLElement | null): HTMLElement[] {
  return box === null ? [] : Array.from(box.querySelectorAll<HTMLElement>(FOCUSABLE));
}

interface DialogProps {
  /** 창의 제목(`h2`). 창의 이름이 된다. */
  readonly title: ReactNode;
  /** 닫는다. Esc 가 부른다. 닫는 단추는 쓰는 쪽이 창 안에 두고 같은 함수를 이어 준다. */
  readonly onClose: () => void;
  /**
   * 카드의 폭. `form` 은 확인 창의 폭(`max-w-form`)에 묶고, `fill` 은 묶지 않고 화면의 폭만큼 채우며 여백을 줄인다. 좁은 폭의
   * 미리보기가 `fill` 을 쓴다(portal-admin 티켓 11).
   */
  readonly width?: "form" | "fill";
  readonly children: ReactNode;
}

export function Dialog({ title, onClose, width = "form", children }: DialogProps) {
  const fill = width === "fill";
  const titleId = useId();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const before = document.activeElement;
    const first = focusables(box.current)[0];
    if (first === undefined) {
      box.current?.focus();
    } else {
      first.focus();
    }
    return () => {
      if (before instanceof HTMLElement && before.isConnected) {
        before.focus();
      }
    };
  }, []);

  // Esc 는 포커스가 창 안에 없어도 닫는다. 화면 읽기 프로그램이 창 밖을 읽고 있을 수 있다.
  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        onClose();
      }
    }
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [onClose]);

  function onKeyDown(event: ReactKeyboardEvent): void {
    if (event.key !== "Tab") {
      return;
    }
    const items = focusables(box.current);
    const first = items[0];
    const last = items.at(-1);
    if (first === undefined || last === undefined) {
      event.preventDefault();
      return;
    }
    // 창 안의 빈 곳을 눌러 포커스가 상자 자신(`tabIndex={-1}`)에 있을 때도 거꾸로 가면 맨 끝으로 돈다.
    if (
      event.shiftKey &&
      (document.activeElement === first || document.activeElement === box.current)
    ) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return createPortal(
    <div className={`fixed inset-0 z-20 flex overflow-y-auto ${fill ? "p-2" : "p-4"}`}>
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-text opacity-30"
        onMouseDown={(event) => {
          event.preventDefault();
        }}
      />
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className={`relative m-auto flex w-full flex-col gap-4 rounded-l border border-border bg-bg-raised text-text shadow-float focus:outline-none ${fill ? "p-4" : "max-w-form p-6"}`}
      >
        <h2 id={titleId} className="text-title wrap-anywhere">
          {title}
        </h2>
        {children}
      </div>
    </div>,
    document.body,
  );
}
