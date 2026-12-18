// 사이트 등록 화면(portal-admin 티켓 04·09). 사이트 화면과 같은 양식(`SiteEditor`)을 처음 값으로 세우고, 등록은 훅이 준 처리기로 보낸다.
// 등록이 되면 그 사이트의 화면(`/sites/<이름>`)으로 보낸다. 되지 못한 까닭은 양식이 저장 띠와 칸 아래의 글로 알린다.

"use client";

import { useRouter } from "next/navigation";
import { useRegisterSite } from "../../hooks/queries/site";
import type { SaveResult, SiteCreate } from "../../api/site";
import { SiteEditor } from "../organisms/SiteEditor";

export function NewSitePage() {
  const register = useRegisterSite();
  const router = useRouter();

  async function onRegister(body: SiteCreate): Promise<SaveResult> {
    const result = await register(body);
    if (result.kind === "saved") {
      router.push(`/sites/${result.site.name}`);
    }
    return result;
  }

  return <SiteEditor registering onRegister={onRegister} />;
}
