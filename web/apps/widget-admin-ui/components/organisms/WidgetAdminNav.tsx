// 위젯 관리 화면의 탐색 항목 셋(portal-admin 티켓 04, portal-login-admin 티켓 06). "사이트"와 "로그인 서버"는 이 앱의 화면이고
// 주소가 로그인 서버의 것(목록, 항목 하나, 등록)이면 "로그인 서버"가, 그 밖에는 "사이트"가 지금 화면이다. "테스트"는 위젯 테스트
// 페이지를 새 탭으로 여는 링크다. 그 주소는 서버 렌더에서는 알 수 없어(`useLinks` 가 null) 알 수 있을 때까지 항목을 두지 않는다.
import { LOGIN_SERVERS_PATH, NEW_LOGIN_SERVER_PATH } from "../../lib/paths";
import { NavItem } from "../molecules/NavItem";

interface WidgetAdminNavProps {
  /** 지금 화면의 주소(경로). */
  readonly path: string;
  /** 위젯 테스트 페이지의 주소. 아직 모르면 null. */
  readonly portalLink: string | null;
}

export function WidgetAdminNav({ path, portalLink }: WidgetAdminNavProps) {
  const onLoginServers =
    path === LOGIN_SERVERS_PATH ||
    path.startsWith(`${LOGIN_SERVERS_PATH}/`) ||
    path === NEW_LOGIN_SERVER_PATH;
  return (
    <>
      <NavItem href="/sites" icon="list" current={!onLoginServers}>
        사이트
      </NavItem>
      <NavItem href={LOGIN_SERVERS_PATH} icon="lock" current={onLoginServers}>
        로그인 서버
      </NavItem>
      {portalLink === null ? null : (
        <NavItem href={portalLink} icon="message-square" external>
          테스트
        </NavItem>
      )}
    </>
  );
}
