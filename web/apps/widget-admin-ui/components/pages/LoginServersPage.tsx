// 로그인 서버의 목록 화면(portal-login-admin 티켓 06). 읽기는 `useLoginServers` 가 하고 organisms 에는 값과 처리기만 넘긴다.
// 로그인을 확인하는 일은 문(`OperatorScreen`)이 이미 했다.
"use client";

import { useLoginServers } from "../../hooks/queries/loginServers";
import { LoginServerList } from "../organisms/LoginServerList";

export function LoginServersPage() {
  const { data, error, isValidating, refresh } = useLoginServers();
  return (
    <LoginServerList
      data={data?.login_servers}
      error={error}
      isValidating={isValidating}
      onRefresh={refresh}
    />
  );
}
