// 사이트 등록 화면(portal-admin 티켓 04·09). 사이트 화면과 같은 양식(`SiteEditor`)을 처음 값으로 세우고, 등록은 훅이 준 처리기로 보낸다.
// 등록이 되면 그 사이트의 화면(`/sites/<이름>`)으로 보낸다. 되지 못한 까닭은 양식이 저장 띠와 칸 아래의 글로 알린다.
// 등록하는 중에도 "취소"와 "사이트 목록" 링크는 눌려 운영자가 화면을 떠날 수 있다. 요청은 취소되지 않아 등록은 끝나지만, 이미 떠난
// 운영자를 늦게 온 성공 답이 새 사이트의 화면으로 끌어오지 않게 한다.

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useLoginServerChoices } from "../../hooks/queries/loginServers";
import { useRegisterSite } from "../../hooks/queries/site";
import type { SaveResult, SiteCreate } from "../../api/site";
import { SiteEditor } from "../organisms/SiteEditor";

export function NewSitePage() {
  const register = useRegisterSite();
  const loginServers = useLoginServerChoices();
  const router = useRouter();
  const left = useRef(false);
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
    };
  }, []);

  async function onRegister(body: SiteCreate): Promise<SaveResult> {
    const result = await register(body);
    if (result.kind === "saved" && !left.current) {
      router.push(`/sites/${result.site.name}`);
    }
    return result;
  }

  return <SiteEditor registering onRegister={onRegister} loginServers={loginServers} />;
}
