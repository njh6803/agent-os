// 위젯 관리 서버가 사이트가 열리는지 묻는 안쪽 길(`POST /internal/site-openness`)의 요청 읽기와 답 짓기(portal-admin 명세
// "닫힌 사이트를 알리는 길", 티켓 16). 순수 함수만 두고 소켓과 헤더는 모른다(`handler.ts` 가 잇는다).
//
// 판정은 요청 안에서 받은 사이트의 값으로 `judgeSite` 를 부른다. 위젯 테스트 페이지가 사이트를 열 때 쓰는 함수와 같아서 두 자리가
// 같은 사이트를 다르게 판정할 수 없다. 사이트의 값은 위젯 관리 서버가 요청에 실어 보내므로 이 서버는 앞서 받은 값을 기억하지 않는다.
// 요청과 답의 꼴은 위젯 관리 서버의 계약(`SiteOpennessRequest`, `SiteOpennessAnswer`)이 정하고 답은 그 타입으로 짓는다.

import type { components } from "@agent-os/widget-admin-client/internal";
import type { JudgedSite, SiteVerdict } from "./site-check.ts";
import { isAssurance, type Unchecked } from "./widget-admin.ts";

type Schemas = components["schemas"];
export type SiteOpennessAnswer = Schemas["SiteOpennessAnswer"];

/**
 * 요청의 사이트 하나에서 읽은 값. 이름은 답에 되돌리고 나머지는 판정에 쓴다. 요청의 칸 이름은 계약에서 뽑은 타입으로 읽어 위젯
 * 관리 서버가 그 이름을 바꾸면 타입 검사가 빨개진다.
 */
export type AskedSite = JudgedSite & Readonly<Pick<Schemas["SiteToCheck"], "name">>;

/** 한 번에 받는 사이트의 수. 위젯 관리 서버는 담은 사이트를 모두 보내므로 넉넉한 상한을 두어 터무니없는 요청을 거절한다. */
export const MAX_ASKED_SITES = 1000;

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function askedSiteOf(raw: unknown): AskedSite | undefined {
  if (!isRecord(raw)) {
    return undefined;
  }
  const asked: Unchecked<Schemas["SiteToCheck"]> = raw;
  const { name, issuer, assurance, login_server: loginServer } = asked;
  if (
    typeof name !== "string" ||
    typeof issuer !== "string" ||
    !isAssurance(assurance) ||
    !(loginServer === null || typeof loginServer === "string")
  ) {
    return undefined;
  }
  return { name, issuer, assurance, loginServer: loginServer ?? undefined };
}

/**
 * 요청 본문(JSON 글)에서 물은 사이트들을 읽는다. 계약의 꼴이 아니면 undefined 이다. 모르는 칸은 무시하고 사이트의 수가 상한을
 * 넘으면 꼴이 아닌 것으로 본다.
 */
export function parseAskedSites(text: string): readonly AskedSite[] | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isRecord(parsed) || !Array.isArray(parsed["sites"])) {
    return undefined;
  }
  const raws: readonly unknown[] = parsed["sites"];
  if (raws.length > MAX_ASKED_SITES) {
    return undefined;
  }
  const sites: AskedSite[] = [];
  for (const raw of raws) {
    const site = askedSiteOf(raw);
    if (site === undefined) {
      return undefined;
    }
    sites.push(site);
  }
  return sites;
}

/** 판정 하나를 계약의 `PortalOpen`·`PortalClosed` 로 옮긴다. 열린 사이트의 `audience` 는 싣지 않는다. */
function opennessOf(verdict: SiteVerdict): SiteOpennessAnswer["sites"][number]["openness"] {
  return verdict.kind === "open"
    ? { state: "open" }
    : { state: "closed", reasons: [...verdict.reasons] };
}

/** 물은 사이트마다 판정해 답을 짓는다. 같은 이름이 거듭 와도 온 차례대로 하나씩 답한다. */
export function answerOpenness(
  asked: readonly AskedSite[],
  judge: (site: AskedSite) => SiteVerdict,
): SiteOpennessAnswer {
  return {
    sites: asked.map((site) => ({ name: site.name, openness: opennessOf(judge(site)) })),
  };
}
