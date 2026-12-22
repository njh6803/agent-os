// 고지의 글(widget-login-state 명세 "고지"). 고지 전문은 문단을 빈 줄로 가른 글이고, 문단마다 글자 그대로 그린다. 마크다운으로
// 읽지 않으므로 기호가 그대로 보이고, 문단 안의 줄바꿈도 그대로 남긴다.
//
// 고지 확인 덮개를 세울 수 없는 위젯(고지 확인을 요구받았는데 고지 전문이 없다)의 문제 글도 여기서 짓는다. 받는 쪽이
// console.error 로 남긴다.

/** 빈 줄(공백만 든 줄도 같다)로 문단을 가른다. 앞뒤 빈 줄과 빈 문단은 버린다. */
export function noticeParagraphs(full: string): readonly string[] {
  return full
    .replace(/\r\n?/g, "\n")
    .split(/\n(?:[ \t]*\n)+/)
    .map((paragraph) => paragraph.replace(/^(?:[ \t]*\n)+|(?:\n[ \t]*)+$/g, ""))
    .filter((paragraph) => paragraph.trim() !== "");
}

/**
 * 사이트가 고지 확인을 요구했는데 덮개에 보일 전문이 없는 까닭. 전문이 있으면 `null` 이다. `site` 는 속성 `site` 의 값이고
 * 없으면(`null`) 위젯 설정을 받을 수 없는 위젯이다.
 */
export function noticeGateProblem(site: string | null, full: string | null): string | null {
  if (full !== null && noticeParagraphs(full).length > 0) {
    return null;
  }
  return site !== null
    ? "위젯 설정 notice_full: 사이트가 고지 확인을 요구했는데 위젯 설정에 고지 전문이 없다. 질문을 막는다"
    : "속성 site: 사이트가 고지 확인을 요구했는데 위젯 설정을 받을 site 가 없어 고지 전문을 보일 수 없다. 질문을 막는다";
}
