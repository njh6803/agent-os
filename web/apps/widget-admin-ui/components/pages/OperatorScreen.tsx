// 위젯 관리 화면의 문(portal-admin 티켓 04). 어느 주소로 열든 먼저 "지금 누구인지"를 묻는다.
//
// - 답이 오기 전에는 틀(옆 탐색이나 위 막대)만 그린다. 본문도 "로그인이 필요하다" 화면도 그리지 않는다.
// - 로그인했으면 틀에 계정 자리와 본문(`children`)을 채운다.
// - 로그인하지 않았거나 확인하지 못했거나 보안 맥락이 아니면 같은 주소에서 "로그인이 필요하다" 화면을 그린다. 다른 주소로 옮기지
//   않아서 로그인한 뒤 이 탭으로 돌아오면 새로 고치지 않아도 열려던 화면이 선다.
//
// 읽기는 `useOperatorLogin` 이 하고 organisms 에는 값과 처리기만 넘긴다(서버를 부르는 일은 페이지의 몫이다).

"use client";

import type { ReactNode } from "react";
import { useLinks } from "../../hooks/links";
import { useOperatorLogin } from "../../hooks/queries/operator";
import { AccountMenu } from "../organisms/AccountMenu";
import { LoginRequired } from "../organisms/LoginRequired";
import { WidgetAdminNav } from "../organisms/WidgetAdminNav";
import { EntryFrame } from "../templates/EntryFrame";
import { WidgetAdminFrame } from "../templates/WidgetAdminFrame";

export function OperatorScreen({ children }: { readonly children: ReactNode }) {
  const links = useLinks();
  const { login, recheck, rechecking } = useOperatorLogin();
  const adminLink = links?.adminLink ?? null;
  const portalLink = links?.portalLink ?? null;

  switch (login.kind) {
    case "signed-out":
      return (
        <EntryFrame>
          <LoginRequired
            state={login.expired ? "expired" : "signed-out"}
            adminLink={adminLink}
            rechecking={rechecking}
            onRecheck={recheck}
          />
        </EntryFrame>
      );
    case "unverified":
    case "insecure":
      return (
        <EntryFrame>
          <LoginRequired
            state={login.kind}
            adminLink={adminLink}
            rechecking={rechecking}
            onRecheck={recheck}
          />
        </EntryFrame>
      );
    case "checking":
      return <WidgetAdminFrame nav={<WidgetAdminNav portalLink={portalLink} />} />;
    case "signed-in":
      return (
        <WidgetAdminFrame
          nav={<WidgetAdminNav portalLink={portalLink} />}
          account={<AccountMenu name={login.name} adminLink={adminLink} />}
        >
          {children}
        </WidgetAdminFrame>
      );
  }
}
