// `held.mjs` 가 묶어 쓰는 입구. 위젯이 답을 그리는 진짜 부품에 후보 둘(`settled.ts`, `trailing-address.ts`)을 끼워 그리고,
// 부품의 단위 시험이 쓰는 사례 모음과 판정(뼈대, 허용 목록의 규칙)을 함께 내보낸다.
//
// 부품의 "아직 덜 온 글" 방식(`stage="arriving"`)은 티켓 05가 더했다. 여기는 그 전에 재던 후보를 그대로 잰다. 다 온 답의
// 방식으로 부품을 그리면서, 부품이 그릴 때마다 읽는 진짜 옵션(`BASE_OPTIONS`)의 변환 목록에 후보 하나를 끼웠다가 되돌린다.
// 부품의 나머지(파서, 다른 변환, 허용 목록, 요소의 모양)는 그대로다.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Markdown } from "../../../../web/packages/ui/src/components/molecules/Markdown";
import { BASE_OPTIONS, normalizeLineEnds } from "../../../../web/packages/ui/src/markdown/options";
import { settled } from "./settled";
import { remarkTrailingAddress } from "./trailing-address";

export { BREAKS } from "../../../../web/packages/ui/src/markdown/cases/breaks";
export { CITE, CITE_EDGES } from "../../../../web/packages/ui/src/markdown/cases/cite";
export { COMBINED } from "../../../../web/packages/ui/src/markdown/cases/combined";
export { DANGER_CASES } from "../../../../web/packages/ui/src/markdown/cases/danger";
export { CJK, INTERPLAY, LITERAL } from "../../../../web/packages/ui/src/markdown/cases/emphasis";
export { analyze, violations } from "../../../../web/packages/ui/src/markdown/cases/rules";
export { ALIGNED_TABLE, LINKS, SHAPE } from "../../../../web/packages/ui/src/markdown/cases/shape";
export { skeletonOf } from "../../../../web/packages/ui/src/markdown/cases/skeleton";
export { SOURCE_EDGES, SOURCES } from "../../../../web/packages/ui/src/markdown/cases/sources";
export { STRESS_INPUTS } from "../../../../web/packages/ui/src/markdown/cases/stress";
export { normalizeLineEnds, settled };

const [gfm, answer] = BASE_OPTIONS.remarkPlugins;
if (gfm === undefined || answer === undefined || BASE_OPTIONS.remarkPlugins.length !== 2) {
  throw new Error(
    "부품의 변환 목록이 [remarkGfm, remarkAnswer] 가 아니다. 끼울 자리를 다시 정한다",
  );
}
const WHOLE = [gfm, answer];
const ARRIVING = [gfm, remarkTrailingAddress, answer];
/** 닫는 괄호도 주소의 끝으로 보는 판. ADR 0075 의 글자 그대로이고, 후보와 견주려고 둔다. */
const ARRIVING_PAREN = [gfm, () => remarkTrailingAddress({ ends: /[\s)]/ }), answer];

function draw(text: string): string {
  return renderToStaticMarkup(createElement(Markdown, { text }));
}

/** 다 온 답. 지금 제품이 그리는 그대로다. */
export function whole(text: string): string {
  BASE_OPTIONS.remarkPlugins = WHOLE;
  return draw(text);
}

/** 아직 덜 온 글. `text` 는 `settled` 를 지난 앞부분이다. */
export function arriving(text: string): string {
  BASE_OPTIONS.remarkPlugins = ARRIVING;
  return draw(text);
}

/** `arriving` 에서 닫는 괄호도 주소의 끝으로 본 판. */
export function arrivingParen(text: string): string {
  BASE_OPTIONS.remarkPlugins = ARRIVING_PAREN;
  return draw(text);
}
