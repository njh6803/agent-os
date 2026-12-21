// 위젯 테스트 페이지가 사이트를 여는지(portal-admin 티켓 16). 서버가 사이트 목록과 사이트 하나의 답에 싣는 열림(`portal_openness`)을
// 화면이 읽는 길을 한 자리에 모았다. 열림은 위젯 테스트 페이지에 담지 않은 사이트면 `null`, 담은 사이트면 열림(`open`), 닫힘(`closed`)과
// 그 까닭들, 확인하지 못함(`unknown`) 셋 중 하나다. 순수 함수라 화면 없이 시험한다.

import type { components } from "@agent-os/widget-admin-client";

type Schemas = components["schemas"];

/** 서버가 싣는 열림. 담지 않은 사이트는 `null` 이라 이 타입에는 없다. */
export type PortalOpenness = NonNullable<Schemas["SiteSummary"]["portal_openness"]>;
export type ClosedReason = Schemas["ClosedReason"];

/** 사이트가 열림을 싣는 두 모양(목록의 줄, 사이트 하나)에 공통인 칸. */
interface WithOpenness {
  readonly portal_openness: PortalOpenness | null;
}

/** 위젯 테스트 페이지가 이 사이트를 열지 않는가. 확인하지 못했거나 담지 않은 사이트는 닫힌 것이 아니다. */
export function isClosed(site: WithOpenness): boolean {
  return site.portal_openness?.state === "closed";
}

/** 닫힌 사이트의 까닭들. 닫히지 않았으면 빈 목록이다. */
export function closedReasonsOf(site: WithOpenness): readonly ClosedReason[] {
  const openness = site.portal_openness;
  return openness?.state === "closed" ? openness.reasons : [];
}

/** 위젯 테스트 페이지가 답하지 않아 열리는지 확인하지 못했는가. */
export function isUnknown(site: WithOpenness): boolean {
  return site.portal_openness?.state === "unknown";
}
