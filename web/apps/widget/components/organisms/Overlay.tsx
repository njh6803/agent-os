// 덮개(widget-login-state 명세 "화면의 뼈대와 덮개"). 위쪽 띠와 로그인 상태 줄 아래를 덮는 불투명한 면이다. 고지 확인, 만료의
// 덮는 상자, 고지 전문이 이 부품 하나를 쓴다. 덮개를 세우는 것은 화면(pages/WidgetScreen)이고, 안쪽의 차림은 내용이 그린다
// (organisms/NoticeGate, NoticeFull). 위젯 앱의 부품이라 디자인 시스템에 올리지 않는다. 틀(`templates/WidgetFrame`)의
// `overlay` 슬롯에 선다.
//
// - 모달이 아닌 대화상자다. 역할과 속성은 WAI-ARIA Authoring Practices 의 대화상자 패턴(Dialog (Modal) Pattern,
//   https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)의 "WAI-ARIA Roles, States, and Properties" 절을 따르되 모달의
//   속성만 뺐다: `role="dialog"`, 이름(`aria-label`)이고 `aria-modal` 은 달지 않는다. 덮개가 위쪽 띠를 덮지 않아 띠의 "설정"
//   단추가 덮개가 선 동안에도 쓰이기 때문이다(고지 확인 티켓 06이 정했다). 모달이라고 알리면 화면 읽기 프로그램이 덮개 밖을
//   읽지 않아 그 단추가 사라지고, 모달의 Tab 순환은 그 단추로 가는 길을 막는다. 그래서 Tab 을 가두지 않는다. 덮인 자리
//   (대화 자리와 입력 자리)는 틀이 `inert` 로 막아, 덮개 안에서 Tab 을 누르면 덮개 안의 것을 지나 문서의 다음 자리로 나간다.
// - 열리면 포커스가 안으로 들어간다. 안에 포커스를 받는 것이 있으면 그 첫 번째가, 없으면 대화상자 자신이 받아 화면 읽기
//   프로그램이 이름을 읽는다. 안의 첫 포커스는 스크롤하는 전문 칸일 수 있다(키보드로 읽을 길이다).
// - 이름은 반드시 받는다(`name` 이 필수라 빠뜨리면 타입 검사가 거절한다). 이 부품은 안쪽의 차림을 모르므로 `aria-label` 로
//   이름을 받고, 보이는 제목은 내용이 그린다. 닫는 길(확인 단추 등)과 안쪽 여백도 내용이 정한다. Escape 는 닫지 않는다.
//   고지 확인처럼 사람이 고르기 전에는 닫히면 안 되는 덮개가 있기 때문이다.
// - 덮개가 닫힐 때 포커스를 입력창으로 보내는 것은 화면이다(WidgetScreen).
// - 덮개는 한 번에 하나다. 여럿이 서려 할 때의 차례(고지 확인, 만료, 고지 전문)는 화면이 정하고, 이 부품은 틀의 슬롯
//   하나에만 서게 해 하나씩만 선다.
import { useEffect, useRef, type ReactNode } from "react";

export interface OverlayProps {
  /** 대화상자의 이름. 화면 읽기 프로그램이 덮개가 열렸다는 것과 함께 읽는다. */
  readonly name: string;
  readonly children: ReactNode;
}

/** 키보드로 포커스를 받는 것. 단추, 링크, 입력 칸, 포커스를 받게 만든 스크롤 칸(`tabindex="0"`)이다. */
const TABBABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Overlay({ name, children }: OverlayProps) {
  const dialog = useRef<HTMLDivElement>(null);

  // 열리면 포커스가 안으로 들어간다. 포커스를 받는 것이 없으면 대화상자 자신이 받아 화면 읽기 프로그램이 이름을 읽는다.
  useEffect(() => {
    const element = dialog.current;
    if (element !== null) {
      (element.querySelector<HTMLElement>(TABBABLE) ?? element).focus();
    }
  }, []);

  return (
    <div
      ref={dialog}
      role="dialog"
      aria-label={name}
      tabIndex={-1}
      className="absolute inset-0 flex min-h-0 flex-col bg-bg-raised focus:outline-none"
    >
      {children}
    </div>
  );
}
