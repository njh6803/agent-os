// 사이트 목록 화면(portal-admin 티켓 06). 읽기는 `useSites` 가 하고 organisms 에는 값과 처리기만 넘긴다. 로그인을 확인하는 일은
// 문(`OperatorScreen`)이 이미 했다.
"use client";

import { useSites } from "../../hooks/queries/sites";
import { SiteList } from "../organisms/SiteList";

export function SitesPage() {
  const { data, error, isValidating, refresh } = useSites();
  return <SiteList data={data} error={error} isValidating={isValidating} onRefresh={refresh} />;
}
