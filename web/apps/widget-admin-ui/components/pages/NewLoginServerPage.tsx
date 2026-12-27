// 로그인 서버 등록 화면(portal-login-admin 티켓 07). 회사에 등록할 주소의 틀은 목록 읽기(`useLoginServers`)가 함께 준다. 등록이 되면
// 그 항목의 화면(`/login-servers/<이름>`)으로 보낸다. 등록하는 중에 화면을 떠난 운영자를 늦게 온 성공 답이 끌어오지 않는다
// (`NewSitePage` 와 같다).

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import type { RegisterLoginServerResult } from "../../api/operator";
import { useLoginServers, useRegisterLoginServer } from "../../hooks/queries/loginServers";
import type { LoginServerCreate } from "../../lib/login-server-form/form";
import { loginServerPath } from "../../lib/paths";
import { LoginServerEditor } from "../organisms/LoginServerEditor";
import type { AddressesRead } from "../organisms/RegistrationAddresses";

export function NewLoginServerPage() {
  const { data, error } = useLoginServers();
  const register = useRegisterLoginServer();
  const router = useRouter();
  const left = useRef(false);
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
    };
  }, []);

  async function onRegister(body: LoginServerCreate): Promise<RegisterLoginServerResult> {
    const result = await register(body);
    if (result.kind === "saved" && !left.current) {
      router.push(loginServerPath(result.name));
    }
    return result;
  }

  let addresses: AddressesRead;
  if (data !== undefined) {
    addresses = { kind: "ready", addresses: data.addresses };
  } else {
    addresses = error === undefined ? { kind: "loading" } : { kind: "failed" };
  }

  return <LoginServerEditor addresses={addresses} onRegister={onRegister} />;
}
