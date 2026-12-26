// 위젯 관리 화면의 문(portal-admin 티켓 04). 어느 주소로 열든 먼저 "지금 누구인지"를 묻는다.
//
// - 답이 오기 전에는 틀(옆 탐색이나 위 막대)만 그린다. 본문도 "로그인이 필요하다" 화면도 그리지 않는다.
// - 로그인했으면 틀에 계정 자리와 본문(`children`)을 채운다.
// - 로그인하지 않았거나 확인하지 못했거나 보안 맥락이 아니면 같은 주소에서 "로그인이 필요하다" 화면을 그린다. 다른 주소로 옮기지
//   않아서 로그인한 뒤 이 탭으로 돌아오면 새로 고치지 않아도 열려던 화면이 선다.
//
// - 단, 저장하지 않은 바뀜이 있는 화면이 있으면(`useUnsavedHold`) 로그인이 끝났다는 답이 와도 "로그인이 필요하다" 화면으로 바꾸지 않는다.
//   마지막으로 보인 계정 이름과 본문을 그대로 그려 고치던 양식을 지킨다. 그 화면이 저장 띠에 까닭을 알린다. 바뀜이 없어지면 다시 답을 따른다.
//
// 읽기는 `useOperatorLogin` 이 하고 organisms 에는 값과 처리기만 넘긴다(서버를 부르는 일은 페이지의 몫이다).

"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, useState } from "react";
import { useLinks } from "../../hooks/links";
import { useOperatorLogin, type OperatorLogin } from "../../hooks/queries/operator";
import { UnsavedHoldProvider, useUnsavedHeld } from "../../hooks/unsaved";
import { AccountMenu } from "../organisms/AccountMenu";
import { LoginRequired } from "../organisms/LoginRequired";
import { WidgetAdminNav } from "../organisms/WidgetAdminNav";
import { EntryFrame } from "../templates/EntryFrame";
import { WidgetAdminFrame } from "../templates/WidgetAdminFrame";

export function OperatorScreen({ children }: { readonly children: ReactNode }) {
  return (
    <UnsavedHoldProvider>
      <Door>{children}</Door>
    </UnsavedHoldProvider>
  );
}

function Door({ children }: { readonly children: ReactNode }) {
  const links = useLinks();
  const path = usePathname();
  const { login: answered, recheck, rechecking } = useOperatorLogin();
  const held = useUnsavedHeld();
  // 이 탭에서 마지막으로 확인된 계정 이름. 바뀜을 붙잡아 두는 동안 계정 자리에 계속 보인다.
  const [lastName, setLastName] = useState<string | null>(null);
  if (answered.kind === "signed-in" && answered.name !== lastName) {
    setLastName(answered.name);
  }
  const login: OperatorLogin =
    held && lastName !== null && (answered.kind === "signed-out" || answered.kind === "unverified")
      ? { kind: "signed-in", name: lastName }
      : answered;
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
      return <WidgetAdminFrame nav={<WidgetAdminNav path={path} portalLink={portalLink} />} />;
    case "signed-in":
      return (
        <WidgetAdminFrame
          nav={<WidgetAdminNav path={path} portalLink={portalLink} />}
          account={<AccountMenu name={login.name} adminLink={adminLink} />}
        >
          {children}
        </WidgetAdminFrame>
      );
  }
}
