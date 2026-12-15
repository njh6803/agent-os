// 위젯 관리 화면의 탐색 항목 둘(portal-admin 티켓 04). "사이트"는 이 앱의 화면이고 지금은 어느 화면이든 사이트 아래라 늘 지금
// 화면이다. "테스트"는 위젯 테스트 페이지를 새 탭으로 여는 링크다. 그 주소는 서버 렌더에서는 알 수 없어(`useLinks` 가 null)
// 알 수 있을 때까지 항목을 두지 않는다.
import { NavItem } from "../molecules/NavItem";

interface WidgetAdminNavProps {
  /** 위젯 테스트 페이지의 주소. 아직 모르면 null. */
  readonly portalLink: string | null;
}

export function WidgetAdminNav({ portalLink }: WidgetAdminNavProps) {
  return (
    <>
      <NavItem href="/sites" icon="list" current>
        사이트
      </NavItem>
      {portalLink === null ? null : (
        <NavItem href={portalLink} icon="message-square" external>
          테스트
        </NavItem>
      )}
    </>
  );
}
