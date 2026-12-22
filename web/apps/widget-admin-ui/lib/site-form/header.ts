// 사이트 화면의 머리가 쓰는 두 값(portal-admin 티켓 07). 마지막으로 바꾼 때를 사람이 읽는 꼴로 바꾸는 것과, "위젯 테스트 페이지에서
// 열기"가 여는 주소를 짓는 것이다. 둘 다 순수 함수다.

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * `2026-11-16 10:42` 꼴. 값에 시간대가 붙어 있으면(서버의 열이 `timestamptz`) 보는 사람의 시간대로 바꾸고, 붙어 있지 않으면 보는 사람의
 * 시각으로 읽는다. 읽지 못하는 값은 받은 글 그대로 돌려준다.
 */
export function formatChangedAt(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) {
    return iso;
  }
  const day = `${String(at.getFullYear())}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
  return `${day} ${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

/**
 * 위젯 테스트 페이지에서 그 사이트를 고른 채 여는 주소(`?site=<사이트 이름>`). 위젯 테스트 페이지의 주소를 아직 모르면 null 이다.
 * 사이트 이름은 주소의 질의로 넣어 글자가 깨지지 않게 한다.
 */
export function portalOpenLink(portalLink: string | null, siteName: string): string | null {
  if (portalLink === null) {
    return null;
  }
  const url = new URL(portalLink);
  url.searchParams.set("site", siteName);
  return url.href;
}

/** 머리의 위젯 이름 자리. 위젯이 이름이 비면 에이전트의 이름을 그리므로 같은 차례로 고른다. 둘 다 비면 null 이다. */
export function widgetNameOf(heading: string, agent: string): string | null {
  if (heading !== "") {
    return heading;
  }
  return agent === "" ? null : agent;
}
