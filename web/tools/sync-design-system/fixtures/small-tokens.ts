// 디자인 토큰 사본(`token-copies.ts`)의 시험에 넣는 작은 디자인 시스템. 짓기가 낼 수 있는 꼴을 하나씩 든다.
// 같은 폴더의 `page-small-tokens.css`·`page-small-tokens.md` 가 디자인 시스템 페이지의 코드가 이 입력에서 지은 두
// 파일의 바이트 그대로다. 프로브 `.scratch/design-reverse-sync/probes/page_token_copies.mjs` 가 그 둘을 짓고 다시 맞댄다.
// 이 파일을 고치면 그 프로브의 `--write` 로 두 파일을 다시 짓는다.

import type { ColorToken, TokensFile } from "../tokens-json.ts";

/** 벌마다 값을 든 색 토큰. */
function perTheme(
  name: string,
  values: readonly [string, string, string],
  usage: string,
): ColorToken {
  const [light, dark, moss] = values;
  return { name, value: { "sea-light": light, "sea-dark": dark, "moss-light": moss }, usage };
}

/**
 * 역할과 조작 상태를 가르는 이름마다 하나. 페이지는 색의 역할을 이름의 앞머리로, 조작 상태를 이름의 끝으로 가른다.
 * 마지막 줄은 앞머리가 온전하지 않아 어느 역할에도 들지 않는 이름이다.
 */
const NAMED: readonly ColorToken[] = [
  ...["page", "backdrop", "background", "canvas", "paper", "ground"],
  ...["oncolor", "ink", "fg", "foreground"],
  ...["on-brand", "bg-raised", "accent-600"],
  ...["border", "alpha-10", "shadow-color", "divider", "stroke", "outline", "hairline"],
  ...["bg-hovered", "bg-active", "bg-pressed", "bg-disabled", "bg-focus", "text-disabled"],
  ...["accent", "bg", "chart", "onyx", "primary-hover"],
].map((name) => ({ name, value: "#8a9ba8", usage: "" }));

export const SMALL_TOKENS: TokensFile = {
  version: 1,
  color: {
    themes: [
      { id: "sea-light", name: "바다 라이트 (Light)" },
      { id: "sea-dark", name: "바다 다크 (Dark)" },
      { id: "moss-light", name: "이끼 라이트 (Light)" },
    ],
    tokens: [
      perTheme("gray-100", ["#f2f4f5", "#f2f4f5", "#f2f4f5"], "라이트의 surface"),
      perTheme("gray-900", ["#171a1c", "#171a1c", "#171a1c"], "다크의 surface, 라이트의 text"),
      perTheme("teal-500", ["#0f7f80", "#5caeae", "#0f7f80"], "라이트의 brand"),
      perTheme("teal-50", ["#eefaf9", "#10302f", "#eefaf9"], ""),
      perTheme("lime-1000", ["#1d2b00", "#1d2b00", "#223300"], "단계의 차례와 다르게 적었다"),
      perTheme("lime-300", ["#d9f27e", "#d9f27e", "#c6e85a"], ""),
      perTheme("lime-050", ["#fbffe9", "#fbffe9", "#f6ffd6"], "앞자리가 0 인 단계"),
      { name: "scrim", value: "rgb(0 0 0 / 40%)", usage: "창 뒤를 덮는 막 | 모든 벌이 같다" },
      perTheme("surface", ["{gray-100}", "{gray-900}", "{gray-100}"], "화면 바탕"),
      perTheme("text", ["{gray-900}", "{gray-100}", "{gray-900}"], "본문 글"),
      perTheme("text-on-brand", ["#ffffff", "{gray-900}", "#ffffff"], "brand 위의 글"),
      { name: "brand", value: "{teal-500}", usage: "강조색 </b> 두 줄로\n적은 설명 */ 끝 " },
      { name: "fill-primary", value: "{brand}", usage: "주 버튼" },
      perTheme("fill-primary-hover", ["{teal-50}", "{brand}", "{teal-50}"], "주 버튼에 올린 때"),
      { name: "ring", value: "{fill-primary}", usage: "키보드 포커스 링" },
      perTheme("chart-1", ["{teal-500}", "{teal-50}", "{teal-500}"], "차트의 첫 색"),
      ...NAMED,
    ],
  },
  type: {
    families: { sans: '"Noto Sans KR", system-ui, sans-serif' },
    groups: [
      {
        name: "글자",
        family: "sans",
        styles: [
          {
            name: "text-title",
            fontSize: "24px",
            lineHeight: "32px",
            fontWeight: 600,
            usage: "제목",
          },
          { name: "text-note", fontSize: "0.75rem", usage: "작은 글 | 기본 줄 높이와 굵기" },
        ],
      },
    ],
  },
  spacing: {
    note: "",
    tokens: [
      { name: "spacing-1", value: "4px", usage: "좁은 여백" },
      { name: "spacing-2", value: "8px", usage: "" },
    ],
  },
  radius: { note: "", tokens: [{ name: "radius-s", value: "4px", usage: "작은 모서리" }] },
};
