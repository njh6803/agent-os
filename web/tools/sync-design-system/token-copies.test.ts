// 디자인 토큰 사본의 테스트(design-reverse-sync 티켓 12). 바이트의 정답은 디자인 시스템 페이지의 코드가 같은 입력에서
// 지은 두 파일이다(그 유래는 `fixtures/small-tokens.ts` 의 머리).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { buildTokensFile, DEFAULT_CSS } from "./build.ts";
import { CommandError } from "./command.ts";
import { SMALL_TOKENS } from "./fixtures/small-tokens.ts";
import { parseThemeCss } from "./theme-css.ts";
import { isPageCopy, tokenCopies } from "./token-copies.ts";
import { readTokens, type ColorToken, type TokensFile } from "./tokens-json.ts";

function fixture(name: string): string {
  return readFileSync(join(import.meta.dirname, "fixtures", name), "utf-8");
}

function copy(file: TokensFile, path: string): string {
  return tokenCopies(file).get(path) ?? "";
}

/** 색 토큰만 바꾼 작은 시스템. */
function withColors(tokens: readonly ColorToken[]): TokensFile {
  return { ...SMALL_TOKENS, color: { ...SMALL_TOKENS.color, tokens } };
}

/** 마크다운 사본에서 `title` 절의 글. 다음 절의 머리 앞까지다. */
function section(card: string, title: string): string {
  const parts = card.split(/^(?=## )/m);
  return parts.find((part) => part.startsWith(`## ${title}\n`)) ?? "";
}

describe("디자인 토큰 사본", () => {
  test("tokens.css 와 api/tokens.md 를 짓는다", () => {
    expect([...tokenCopies(SMALL_TOKENS).keys()]).toEqual(["tokens.css", "api/tokens.md"]);
  });

  test.each([
    ["tokens.css", "page-small-tokens.css"],
    ["api/tokens.md", "page-small-tokens.md"],
  ])("%s 는 페이지가 같은 디자인 토큰에서 짓는 것과 바이트까지 같다", (path, expected) => {
    expect(copy(SMALL_TOKENS, path)).toBe(fixture(expected));
  });

  test("지금 디자인 토큰 CSS 의 모든 벌에서 tokens.css 의 값과 설명이 tokens.json 과 같다", () => {
    const file = buildTokensFile(readFileSync(DEFAULT_CSS, "utf-8"));
    const { themes, families } = readTokens(file);
    const parsed = parseThemeCss(copy(file, "tokens.css"));
    const written = themes.map((theme) => {
      const winners = parsed.winners(theme, "light");
      return file.color.tokens.map(({ name }) => winners.get(`--${name}`)?.value);
    });
    const colors = [...(families.get("color")?.tokens.values() ?? [])];
    const expected = themes.map((theme) =>
      colors.map(({ value }) =>
        (typeof value === "string" ? value : value.get(theme))?.replace(/^\{(.*)\}$/, "var(--$1)"),
      ),
    );
    const root = parsed.winners(themes[0] ?? "", "light");
    const described = [
      ...file.color.tokens,
      ...file.spacing.tokens,
      ...file.radius.tokens,
      ...file.type.groups.flatMap((group) =>
        group.styles.map((style) => ({ name: `text-${style.name}`, usage: style.usage })),
      ),
    ];

    expect(written).toEqual(expected);
    expect(described.map(({ name }) => [name, root.get(`--${name}`)?.comment])).toEqual(
      described.map(({ name, usage }) => [name, usage]),
    );
  });

  test("단계가 있는 원색뿐이면 원색 표만 적는다", () => {
    const ramps = SMALL_TOKENS.color.tokens.filter(({ name }) => /^(?:gray|teal)-/.test(name));
    const palette = section(
      copy(withColors(ramps), "api/tokens.md"),
      "Color · Palette ramps and brand",
    );

    expect(palette).not.toContain("| token |");
    expect(palette).toContain(
      "### Tokens (4)\n\n| ramp | step and value (sea-light, moss-light) | step and value (sea-dark) |\n",
    );
  });

  test("간격이나 모서리가 없으면 그 절을 적지 않는다", () => {
    const none = { note: "", tokens: [] };
    const card = copy({ ...SMALL_TOKENS, spacing: none, radius: none }, "api/tokens.md");

    expect(section(card, "Spacing")).toBe("");
    expect(section(card, "Radius")).toBe("");
    expect(card).toContain("Type styles, families, font files.\n");
  });

  test("글자 스타일이 없으면 글자 절에 글꼴 묶음만 적는다", () => {
    const groups = SMALL_TOKENS.type.groups.map((group) => ({ ...group, styles: [] }));
    const card = copy({ ...SMALL_TOKENS, type: { ...SMALL_TOKENS.type, groups } }, "api/tokens.md");

    expect(section(card, "Type")).toMatch(/^## Type\n\n### Families\n/);
  });

  test("서로를 가리켜 색에 닿지 않는 토큰이 있으면 멈춘다", () => {
    const loop = withColors([
      { name: "text", value: "{brand}", usage: "" },
      { name: "brand", value: "{text}", usage: "" },
    ]);

    expect(() => tokenCopies(loop)).toThrow(
      new CommandError("input", "색 토큰 text 가 가리키는 토큰을 따라가도 색에 닿지 않는다"),
    );
  });
});

describe("페이지의 사본인지 가르기", () => {
  test.each([
    ["project/tokens.css", fixture("page-tokens.css"), true],
    ["project/tokens.css", "/* generated from tokens.json */\n:root{}\n", true],
    ["project/tokens.css", "/* 손으로 쓴 CSS */\n/* generated from tokens.json */\n", false],
    ["project/tokens.css", ":root { --a: 1px; } /* generated from tokens.json */\n", false],
    ["project/tokens.css", "", false],
    ["project/api/tokens.md", fixture("page-small-tokens.md"), true],
    ["project/api/tokens.md", "<!-- @generated -->\n# Tokens\n", true],
    ["project/api/tokens.md", "# Tokens\n\n<!-- @generated -->\n", false],
    ["project/api/tokens.md", "", false],
  ])("%s 는 첫머리에 페이지의 표지가 있어야 페이지의 사본이다", (path, text, expected) => {
    expect(isPageCopy(path, text)).toBe(expected);
  });
});
