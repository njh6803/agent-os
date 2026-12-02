// 덮개(widget-login-state 명세 "화면의 뼈대와 덮개"). 위쪽 띠와 로그인 상태 줄 아래를 덮는 불투명한 면이다. 고지 확인, 만료의
// 덮는 상자, 고지 전문이 이 부품 하나를 쓰고, 그 덮개를 세우는 것은 뒤 티켓(06, 07, 09)이다. 위젯 앱의 부품이라 디자인
// 시스템에 올리지 않는다. 틀(`templates/WidgetFrame`)의 `overlay` 슬롯에 선다.
//
// - 모달 대화상자다. 역할과 속성은 WAI-ARIA Authoring Practices 의 모달 대화상자 패턴(Dialog (Modal) Pattern,
//   https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)의 "Keyboard Interaction" 절과 "WAI-ARIA Roles, States, and
//   Properties" 절에 맞췄다: `role="dialog"`, `aria-modal="true"`, 이름(`aria-label`), 열리면 포커스가 안으로 들어가고
//   덮개 안에서 누른 Tab·Shift+Tab 은 안에서만 돈다. 위쪽 띠는 덮이지 않아 마우스로는 눌린다(덮을지는 06 티켓이 정한다).
// - 이름은 반드시 받는다(`name` 이 필수라 빠뜨리면 타입 검사가 거절한다). 그 패턴은 이름을 `aria-labelledby` 나
//   `aria-label` 로 준다고 적는다. 이 부품은 안쪽의 차림을 모르므로 `aria-label` 로 이름을 받고, 보이는 제목은 내용이 그린다.
//   닫는 길(확인 단추 등)과 안쪽 여백도 내용이 정한다. 패턴의 Escape 는 닫지 않는다. 고지 확인처럼 사람이 고르기 전에는
//   닫히면 안 되는 덮개가 있기 때문이다.
// - 덮인 자리(대화 자리와 입력 자리)를 누르거나 포커스하지 못하게 하는 것은 틀이다(`inert`). 이 부품은 안쪽의 Tab 순환과
//   처음 포커스만 맡는다. 덮개가 닫힐 때 포커스를 입력창으로 보내는 것은 화면이다(WidgetScreen).
// - 덮개는 한 번에 하나다. 여럿이 서려 할 때의 차례(고지 확인, 만료, 고지 전문)는 덮개를 더하는 티켓이 단언하고, 이 부품은
//   틀의 슬롯 하나에만 서게 해 하나씩만 선다.
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";

export interface OverlayProps {
  /** 대화상자의 이름. 화면 읽기 프로그램이 덮개가 열렸다는 것과 함께 읽는다. */
  readonly name: string;
  readonly children: ReactNode;
}

const TABBABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function tabbables(dialog: HTMLElement): HTMLElement[] {
  return Array.from(dialog.querySelectorAll<HTMLElement>(TABBABLE));
}

export function Overlay({ name, children }: OverlayProps) {
  const dialog = useRef<HTMLDivElement>(null);

  // 열리면 포커스가 안으로 들어간다. 포커스를 받는 것이 없으면 대화상자 자신이 받아 화면 읽기 프로그램이 이름을 읽는다.
  useEffect(() => {
    const element = dialog.current;
    if (element !== null) {
      (tabbables(element)[0] ?? element).focus();
    }
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") {
      return;
    }
    const element = event.currentTarget;
    const items = tabbables(element);
    const first = items[0];
    const last = items.at(-1);
    if (first === undefined || last === undefined) {
      event.preventDefault();
      return;
    }
    // shadow root 안의 위젯(페이지 안 방식)은 문서의 포커스가 호스트 요소라, 포커스는 그 뿌리에서 읽는다.
    const root = element.getRootNode();
    const current = root instanceof ShadowRoot ? root.activeElement : document.activeElement;
    if (event.shiftKey && (current === first || current === element)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && current === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-label={name}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className="absolute inset-0 flex min-h-0 flex-col bg-bg-raised focus:outline-none"
    >
      {children}
    </div>
  );
}
