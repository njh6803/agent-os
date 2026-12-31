// 대괄호 없이 쓴 주소의 끝을 바로잡는 변환(ADR 0053 이력 2026-12-31). 변환의 차례 1과 2 사이에 돈다.
//
// remark-gfm 은 도메인 뒤의 글자를 빈칸이나 `<` 앞까지 주소로 읽고 끝에 온 문장부호만 뗀다. 한국어는 주소 바로 뒤에 조사를
// 붙이므로 `https://www.example.co.kr에서` 가 다른 도메인으로 가는 링크가 된다. 이 변환은 글이 곧 주소인 링크를 주소가 끝나는
// 자리에서 끊고, 남은 글을 그 뒤의 글자로 돌려준다. 끊은 주소도 링크 정책(`link-url.ts`)을 똑같이 지난다.
// - 도메인 바로 뒤에 올 수 있는 글자는 `/`, `?`, `#`, `:` 뿐이다. 다른 글자가 오면 도메인의 끝에서 끊는다. 도메인의 마지막 점
//   뒤는 라틴 문자, 숫자, 줄표로 읽는다. 한글 같은 다른 글자로 시작하면(`www.example.한국에서`) 도메인과 조사를 가를 수 없어
//   그대로 둔다.
// - 눈에 보이지 않는 글자(빈 폭 공백 등), 전각 영문과 전각 숫자, 발음 부호가 붙은 라틴 문자(`ö`)에서는 끊지 않는다. 마지막 점
//   앞에서는 한글 같은 다른 글자와 퍼센트로 쓴 글자도 그렇다. 브라우저가 도메인의 글자로 읽거나 빼고 읽는 것이라, 거기서
//   끊으면 바르게 가던 주소가 다른 사이트로 간다.
// - 짝이 맞지 않는 닫는 괄호에서 끊는다(`(https://www.example.co.kr/refund)에서`). 주소 안에서 연 괄호는 주소의 것이다
//   (`/wiki/한국어_(언어)`). 괄호의 종류는 가리지 않는다. 괄호 바로 앞의 문장부호도 주소에서 뺀다.
// - 링크 정책이 막는 주소 가운데 둘은 앞쪽만 끊어 링크로 만들지 않는다. 막히던 글에 링크가 새로 생기기 때문이다. 하나는 호스트
//   자리에 `@` 가 있는 주소(`https://믿는곳@다른곳/`)이고, 다른 하나는 이스케이프한 기호나 대괄호로 싼 점 뒤로 도메인이
//   이어지는 주소(`https://my\_shop.example`, `https://shop.example[.]com`)다.
//
// 받아들이는 한계
// - 경로 바로 뒤에 붙은 조사(`…/refund에서`), 따옴표, 별표, 번호(`…/refund[1]`)는 주소의 글자와 가를 수 없어 주소에 남는다.
// - 위에 없는 글자가 든 도메인은 그 글자 앞에서 끊긴다. 도메인에 붙여 쓴 글과 가를 수 없다. 그림 문자(`https://i❤.ws`),
//   가운뎃점, 별표로 가린 도메인, 중괄호로 적은 틀(`https://api.{지역}.example.com`)이 그렇고, 브라우저가 도메인의 글자로 바꿔
//   읽는 것(점으로 읽는 `。`, 마지막 점 뒤에서 1 로 읽는 `①`)도 그렇다.
// - 끊고 남은 글은 다시 파싱하지 않는다. 별표와 번호는 뒤의 변환이 보지만 둘째 주소와 역슬래시, 코드·취소선의 기호는 글자로
//   남는다. 별표도 원문의 위치가 있는 글에서만 본다. 대괄호 안의 주소처럼 라이브러리가 글자에서 다시 찾은 주소와 그 둘레의
//   글에는 위치가 없다.
//
// 닫히지 않은 굵게의 변환(차례 2)보다 먼저 돈다. 주소가 삼켰던 닫는 별표(`**https://www.example.co.kr**에서`)를 글자로
// 돌려주어야 그 변환이 짝을 찾는다. 그래서 짧아진 주소와 남은 글에 원문의 위치를 달고, 남은 글을 바로 뒤의 글자 노드와 합친다.
import type { Link, PhrasingContent, Root, Text } from "mdast";
import { forEachPhrasingParent, mergeText, sourceRange, text } from "./tree";

/**
 * 호스트 자리에 `@` 가 있는 주소. 브라우저가 `@` 로 바꿔 읽는 전각 `＠` 와 작은 `﹫`, 이 셋을 퍼센트로 쓴 것도 본다. 역슬래시는
 * 링크 정책에 닿기 전에 `%5C` 로 바뀌므로 호스트 자리를 끝내지 않는다.
 */
const USERINFO = /^(?:https?:\/\/)?[^/?#]*(?:[@＠﹫]|%40|%EF%BC%A0|%EF%B9%AB)/i;
/** 스킴과 도메인의 마지막 점까지. 바로 뒤에 도메인의 글자가 오는 점만 도메인 안의 점으로 본다. `DI` 는 보이지 않는 글자다. */
const UP_TO_LAST_DOT =
  /^(?:https?:\/\/)?(?:(?:[\p{L}\p{M}\p{N}\p{DI}_-]|%[\da-f]{2})+\.(?=[\p{L}\p{M}\p{N}\p{DI}_%-]))*/iu;
/** 도메인의 마지막 칸(라틴 문자, 숫자, 줄표). 글자와 숫자는 전각 꼴도 든다. 글자나 숫자로 끝난다. */
const LAST_LABEL = /^[\p{Script=Latin}\p{M}\p{Nd}\p{DI}-]*[\p{Script=Latin}\p{Nd}]/u;
/** 도메인 바로 뒤에 올 수 있는 것. 도메인 끝의 점 하나(`example.co.kr./`)는 도메인의 것이다. */
const AFTER_DOMAIN = /^\.?\p{DI}*(?:[/?#:]|$)/u;
/**
 * 끊을 자리 뒤로 도메인이 이어지는 글. 역슬래시로 이스케이프한 점·밑줄·줄표나 대괄호로 싼 점(`[.]`, `[dot]`) 뒤에 글자나
 * 숫자가 온 것이다. 역슬래시와 대괄호가 호스트 자리에 있어, 끊지 않으면 링크 정책이 막는다.
 */
const DOMAIN_GOES_ON = /^(?:(?:\\+[._-])+|\[(?:\.|dot)\])[\p{L}\p{N}]/iu;
/** 여는 괄호와 닫는 괄호. 전각 괄호(`（）`)와 낫표(`「」`)도 든다. */
const OPENING = /\p{Ps}/u;
const CLOSING = /\p{Pe}/u;
/**
 * 주소의 끝에 오면 주소로 보지 않는 문장부호. 라이브러리(micromark-extension-gfm-autolink-literal)가 주소의 끝에서 떼는
 * 문장부호에서 닫는 괄호를 뺀 것이다. 라이브러리가 함께 떼는 문자 참조(`&lt;`)는 옮기지 않았다.
 */
const TRAILING: ReadonlySet<string> = new Set("!\"'*,.:;?_~");

/** 대괄호 없이 쓴 주소이면 그 글을, 아니면 null 을 낸다. 위치가 없는 링크는 라이브러리가 글자에서 찾은 주소라 늘 그렇다. */
function bareAddress(link: Link, source: string): string | null {
  const [label] = link.children;
  if (label?.type !== "text" || link.children.length > 1) return null;
  const range = sourceRange(link);
  const bare = range === null || source.slice(range.start, range.end) === label.value;
  return bare ? label.value : null;
}

/**
 * 도메인 바로 뒤에 주소가 아닌 글이 붙었으면 도메인의 끝 자리를, 아니면 null 을 낸다. `UP_TO_LAST_DOT` 과 `LAST_LABEL` 은
 * 함께 고친다. 마지막 칸의 첫 글자가 될 수 있는 글자가 `UP_TO_LAST_DOT` 의 앞보기에 없으면 그 앞의 점에서 끊는다.
 */
function domainEnd(address: string): number | null {
  const start = UP_TO_LAST_DOT.exec(address)?.[0].length ?? 0;
  const label = LAST_LABEL.exec(address.slice(start));
  if (label === null) return null;
  const end = start + label[0].length;
  const rest = address.slice(end);
  return AFTER_DOMAIN.test(rest) || DOMAIN_GOES_ON.test(rest) ? null : end;
}

/** 짝이 맞지 않는 닫는 괄호가 있으면 그 괄호와 바로 앞의 문장부호를 뺀 끝 자리를, 아니면 null 을 낸다. */
function bracketEnd(address: string): number | null {
  let depth = 0;
  for (let at = 0; at < address.length; at += 1) {
    const char = address.charAt(at);
    if (OPENING.test(char)) depth += 1;
    if (!CLOSING.test(char)) continue;
    if (depth === 0) {
      let end = at;
      while (TRAILING.has(address.charAt(end - 1))) end -= 1;
      return end;
    }
    depth -= 1;
  }
  return null;
}

/** 주소가 끝나는 자리. 끊지 않을 주소이면 null 이다. */
function addressEnd(address: string): number | null {
  return USERINFO.test(address) ? null : (domainEnd(address) ?? bracketEnd(address));
}

/**
 * 주소의 `from` 부터 `to` 앞까지를 글자 노드로 낸다. 링크에 위치가 있으면 원문의 위치를 단다. 주소는 한 줄이고 쓴 글자
 * 그대로라, 링크의 처음에서 글자 수만큼 옮긴 자리가 그 글의 자리다.
 */
function partOf(link: Link, address: string, from: number, to: number): Text {
  const part = text(address.slice(from, to));
  const origin = link.position?.start;
  const offset = origin?.offset;
  if (origin === undefined || offset === undefined) return part;
  const pointAt = (at: number) => ({
    line: origin.line,
    column: origin.column + at,
    offset: offset + at,
  });
  return { ...part, position: { start: pointAt(from), end: pointAt(to) } };
}

/** 링크를 주소가 끝나는 자리에서 끊어 짧아진 링크와 남은 글을 낸다. 끊지 않으면 그 링크 하나다. */
function cut(link: Link, source: string): PhrasingContent[] {
  const address = bareAddress(link, source);
  const end = address === null ? null : addressEnd(address);
  if (address === null || end === null) return [link];
  // `www.` 로 쓴 주소는 `url` 에만 `http://` 가 붙어 있다. 뒤에서 자르면 그 머리가 남는다.
  const url = link.url.slice(0, link.url.length - (address.length - end));
  return [
    { type: "link", url, children: [partOf(link, address, 0, end)] },
    partOf(link, address, end, address.length),
  ];
}

export function cutBareLinks(tree: Root, source: string): void {
  forEachPhrasingParent(tree, (parent) => {
    const next = parent.children.flatMap<PhrasingContent>((child) =>
      child.type === "link" ? cut(child, source) : [child],
    );
    if (next.length > parent.children.length) parent.children = mergeText(next);
  });
}
