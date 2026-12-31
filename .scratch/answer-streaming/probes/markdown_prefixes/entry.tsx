// 위젯이 답을 그리는 진짜 부품과 서버 렌더를 묶어 내보낸다(`prefixes.mjs` 가 쓴다).
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  Markdown,
  MarkdownText,
} from "../../../../web/packages/ui/src/components/molecules/Markdown.tsx";

export function html(text: string): string {
  return renderToStaticMarkup(createElement(Markdown, { text }));
}
export function spoken(text: string): string {
  return renderToStaticMarkup(createElement(MarkdownText, { text }));
}
