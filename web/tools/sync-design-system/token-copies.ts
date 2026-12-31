/**
 * 디자인 토큰 사본. `tokens.json` 의 값과 설명을 옮겨 적은 파일 둘, `tokens.css` 와 `api/tokens.md` 를 짓는다
 * (design-reverse-sync 티켓 12, ADR 0025 의 2026-12-29 이력). 이 디자인 시스템으로 만드는 캔버스·슬라이드·대시보드가
 * 값을 이 둘에서 가져간다(형식의 `SKILL.md`). 짓기 명령(`assemble.ts`)이 산출에 넣고, 올리기의 계획(`upload.ts`)이
 * 아티팩트에 있는 것과 다를 때 `tokens.json` 과 같은 호출로 보낸다.
 *
 * Design System 형식의 페이지도 사람이 웹에서 저장할 때마다 이 둘을 다시 짓는다. 그래서 페이지가 짓는 바이트에
 * 맞춘다. 다르면 사람이 저장한 뒤의 올리기마다 값이 같은 파일을 다시 보낸다. 옮긴 것은 디자인 시스템 아티팩트의 판
 * `1798514170-9c6d` 에서 받은 `artifact-type/app.js` 이고, 프로브
 * `.scratch/design-reverse-sync/probes/page_token_copies.mjs` 가 그 코드를 돌려 바이트를 맞댄다. 페이지의 코드가 바뀌면
 * 꼴이 다시 갈라지지만 값은 그대로 맞고, 그 프로브로 다시 맞춘다.
 *
 * - `tokens.css`: 벌(페이지 테마)마다의 색 블록, 간격·모서리·글꼴·글자 스타일 변수의 블록, 글자 스타일마다의 클래스다.
 *   설명은 선언 끝의 주석이고 첫 벌에만 붙는다. 첫 벌 밖의 블록은 값을 스스로 든 토큰과 다른 토큰을 가리키는 토큰만
 *   든다. 가리키는 이름이 그 벌의 값으로 풀리려면 그 벌에서 다시 선언해야 한다.
 * - `api/tokens.md`: 색은 이름의 앞머리로 가른 역할(`ROLES`)마다 한 절이고, 그 뒤가 글자·간격·모서리다. 절마다 쓰는
 *   예와 표가 있고, 색의 값은 가리키는 토큰을 끝까지 따라간 색이다. 단계가 있는 원색은 설명 없이 한 줄에 모은다.
 *
 * 따라 하지 않는 것: 지금 짓기 명령의 산출에 나오지 않는 꼴이다. 그런 꼴에서는 페이지의 글과 갈릴 수 있다. 갈리는 것을
 * 본 꼴은 벌이 하나나 둘일 때의 문구, 글자 스타일이 하나도 없을 때의 쓰는 예, 색 토큰의 이름이 모두 같은 머리
 * (`ds-…`)로 시작할 때 그 머리를 떼고 역할을 가르는 것, 이름이 같은 토큰, 숫자로 시작하거나 `.` 이 든 이름의
 * 이스케이프, 계열의 설명(`note`), 한도를 넘은 설명을 자르는 것, 페이지가 고쳐 적거나 버리는 값(`.5px`, `calc()`, 줄
 * 높이 `normal`)이다. 짓기가 내지 않는 칸(글꼴 파일, 그림자, 다른 계열, 자간·기울임)을 적는 자리도 페이지에만 있다.
 * 디자인 토큰 CSS 가 새 꼴을 가지면 그 프로브로 다시 맞댄다.
 *
 * 못 보는 것: `tokens.css` 첫 줄의 시스템 이름은 페이지가 `manifest.json` 의 `name` 에서 읽는 것을 상수로 적은
 * 것이다(`SYSTEM_NAME`). 사람이 페이지에서 이름을 바꾸면 우리 사본의 첫 줄만 옛 이름이다.
 */

import { CommandError } from "./command.ts";
import type { ColorToken, Token, TokenFamily, TokensFile } from "./tokens-json.ts";

/** 디자인 시스템 아티팩트의 이름. */
const SYSTEM_NAME = "Agent OS 디자인 시스템";

const CSS_COPY = "tokens.css";
const CARD_COPY = "api/tokens.md";

/** 사본의 아티팩트 경로마다 페이지가 제 사본으로 알아보는 첫머리. 없으면 사람이나 다른 도구가 쓴 파일이다. */
const PAGE_MARKS: ReadonlyMap<string, RegExp> = new Map([
  [`project/${CSS_COPY}`, /^\uFEFF?\s*\/\*(?:(?!\*\/)[\s\S])*\bgenerated from tokens\.json \*\//i],
  [`project/${CARD_COPY}`, /^\uFEFF?\s*<!--\s*@generated\b/i],
]);

/** 페이지가 줄 높이와 굵기를 적지 않은 글자 스타일에 넣는 값. `tokens-json.ts` 의 정규 꼴과 같다. */
const DEFAULT_LINE_HEIGHT = "1.4";
const DEFAULT_WEIGHT = "400";

/** 색의 역할과 그 역할을 가르는 이름. 앞의 역할이 먼저 가져가고, 남은 것이 `PALETTE` 다. */
const ROLES: readonly (readonly [title: string, names: RegExp])[] = [
  ["Surfaces", /^(?:surface|page|backdrop|background|canvas|paper|ground)/],
  ["Text", /^(?:text|oncolor|ink|fg|foreground)/],
  ["Fills and status backgrounds", /^(?:fill|on|bg|accent)-/],
  ["Borders and rings", /^(?:border|ring|alpha|shadow-color|divider|stroke|outline|hairline)/],
  ["Charts", /^chart-/],
];
const PALETTE = "Palette ramps and brand";

/** 조작 상태의 토큰. 역할의 표에서 빼 따로 적는다. */
const STATE = /-(?:hover|hovered|active|pressed|disabled|focus)$/;
/** 단계가 있는 원색. 이름과 단계로 가른다. */
const RAMP = /^([a-z]+)-(\d+)$/;
const ALIAS = /^\{(.+)\}$/;

const BY_VARIABLE =
  "/* a page that links or inlines tokens.css: prefer the variables, so that a change to tokens.css reaches the page */";

/** 색 토큰과 벌. 벌마다의 값을 찾는다. */
interface Colors {
  readonly tokens: readonly ColorToken[];
  readonly themes: readonly string[];
  /** 그 벌에 스스로 적힌 값. 문자열 값은 첫 벌의 것이다. 없으면 첫 벌의 값을 물려받는다. */
  readonly own: (token: ColorToken, theme: string) => string | undefined;
  /** 가리키는 토큰을 끝까지 따라간 색. */
  readonly literal: (token: ColorToken, theme: string) => string;
}

function colorsOf(color: TokensFile["color"]): Colors {
  const themes = color.themes.map((theme) => theme.id);
  const byName = new Map(color.tokens.map((token) => [token.name, token]));
  const own = (token: ColorToken, theme: string): string | undefined => {
    if (typeof token.value !== "string") {
      return token.value[theme];
    }
    return theme === themes[0] ? token.value : undefined;
  };
  const literal = (token: ColorToken, theme: string): string => {
    let at: ColorToken | undefined = token;
    // 토큰 수보다 많이 따라가면 서로를 가리켜 도는 것이다
    for (let hops = 0; hops <= byName.size && at !== undefined; hops += 1) {
      const value: string = own(at, theme) ?? own(at, themes[0] ?? "") ?? "";
      const target = ALIAS.exec(value)?.[1];
      if (target === undefined) {
        return value;
      }
      at = byName.get(target);
    }
    throw new CommandError(
      "input",
      `색 토큰 ${token.name} 가 가리키는 토큰을 따라가도 색에 닿지 않는다`,
    );
  };
  return { tokens: color.tokens, themes, own, literal };
}

/** CSS 의 선언 한 줄. 설명은 주석을 닫거나 `<style>` 을 닫는 글자를 띄우고 한 줄로 만들어 붙인다. */
function declaration(name: string, value: string, usage = ""): string {
  const comment = usage
    .replaceAll("*/", "* /")
    .replaceAll("</", "< /")
    .replace(/[\r\n\f]+/g, " ")
    .trim();
  const text = `  ${name}: ${value.replace(ALIAS, "var(--$1)")};`;
  return comment === "" ? text : `${text} /* ${comment} */`;
}

/** 선언이 있을 때만 내는 CSS 블록. */
function block(selector: string, declarations: readonly string[]): string[] {
  return declarations.length === 0 ? [] : [`${selector} {`, ...declarations, "}"];
}

interface Style {
  readonly name: string;
  readonly usage: string;
  readonly size: string;
  readonly lineHeight: string;
  readonly weight: string;
  readonly family: string;
}

function stylesOf(type: TokensFile["type"]): Style[] {
  return type.groups.flatMap((group) =>
    group.styles.map((style) => ({
      name: style.name,
      usage: style.usage,
      size: style.fontSize,
      lineHeight: style.lineHeight ?? DEFAULT_LINE_HEIGHT,
      weight: String(style.fontWeight ?? DEFAULT_WEIGHT),
      family: group.family,
    })),
  );
}

function cssCopy(file: TokensFile): string {
  const colors = colorsOf(file.color);
  const [first = "", ...others] = colors.themes;
  const named = (tokens: readonly Token[]): string[] =>
    tokens.map((token) => declaration(`--${token.name}`, token.value, token.usage));
  const styles = stylesOf(file.type);
  const lines = [
    `/* ${SYSTEM_NAME} — generated from tokens.json */`,
    ...block(
      `:root, [data-theme="${first}"]`,
      colors.tokens.map((token) =>
        declaration(`--${token.name}`, colors.own(token, first) ?? "", token.usage),
      ),
    ),
    ...others.flatMap((theme) =>
      block(
        `[data-theme="${theme}"]`,
        colors.tokens.flatMap((token) => {
          const inherited = colors.own(token, first) ?? "";
          const value = colors.own(token, theme) ?? (ALIAS.test(inherited) ? inherited : undefined);
          return value === undefined ? [] : [declaration(`--${token.name}`, value)];
        }),
      ),
    ),
    ...block(":root", [
      ...named(file.spacing.tokens),
      ...named(file.radius.tokens),
      ...Object.entries(file.type.families).map(([key, stack]) =>
        declaration(`--font-${key}`, stack),
      ),
      ...styles.map((style) =>
        declaration(
          `--text-${style.name}`,
          `${style.weight} ${style.size}/${style.lineHeight} var(--font-${style.family})`,
          style.usage,
        ),
      ),
    ]),
    ...styles.flatMap((style) =>
      block(`.${style.name}`, [
        declaration("font-family", `var(--font-${style.family})`),
        declaration("font-size", style.size),
        declaration("line-height", style.lineHeight),
        declaration("font-weight", style.weight),
        declaration("letter-spacing", "0"),
      ]),
    ),
  ];
  return `${lines.join("\n")}\n`;
}

/** 마크다운 사본의 한 절. `summary` 는 파일 머리의 목록에 드는 이름이다. */
interface Section {
  readonly summary: string;
  readonly lines: readonly string[];
}

function counted(title: string, count: number): string {
  return `${title} — ${String(count)} ${count === 1 ? "token" : "tokens"}`;
}

/** 표의 칸에 넣을 설명. 줄바꿈과 `|` 는 표를 깨뜨린다. */
function cell(usage: string): string {
  return usage.replace(/[\r\n\u2028\u2029]+/g, " ").replaceAll("|", "\\|");
}

/** 마크다운 표와 그 뒤의 빈 줄. */
function table(head: readonly string[], rows: readonly (readonly string[])[]): string[] {
  const line = (cells: readonly string[]): string => `| ${cells.join(" | ")} |`;
  return [line(head), line(head.map(() => "---")), ...rows.map(line), ""];
}

/** 쓰는 예의 CSS 울타리와 그 뒤의 빈 줄. */
function use(lines: readonly string[]): string[] {
  return ["### Use", "", "```css", ...lines, "```", ""];
}

/** 단계가 있는 원색의 표. 첫 벌과 값이 모두 같은 벌은 첫 벌의 칸에 모은다. 단계는 이름에 적힌 글자 그대로 적는다. */
function rampTable(colors: Colors, tokens: readonly ColorToken[]): string[] {
  const ramps = new Map<string, { readonly step: string; readonly values: readonly string[] }[]>();
  for (const token of tokens) {
    const [, name = "", step = ""] = RAMP.exec(token.name) ?? [];
    const values = colors.themes.map((theme) => colors.literal(token, theme));
    ramps.set(name, [...(ramps.get(name) ?? []), { step, values }]);
  }
  const steps = [...ramps.values()].flat();
  const differs = colors.themes.map((_, at) =>
    steps.some(({ values }) => values[at] !== values[0]),
  );
  const columns = [
    { at: 0, themes: colors.themes.filter((_, at) => differs[at] !== true) },
    ...colors.themes.flatMap((theme, at) =>
      differs[at] === true ? [{ at, themes: [theme] }] : [],
    ),
  ];
  return table(
    ["ramp", ...columns.map(({ themes }) => `step and value (${themes.join(", ")})`)],
    [...ramps].map(([name, found]) => {
      const sorted = found.toSorted((left, right) => Number(left.step) - Number(right.step));
      return [
        `\`--${name}-*\``,
        ...columns.map(({ at }) =>
          sorted.map(({ step, values }) => `${step} ${values[at] ?? ""}`).join(", "),
        ),
      ];
    }),
  );
}

/** 한 역할의 색 절. */
function colorSection(colors: Colors, title: string, tokens: readonly ColorToken[]): Section[] {
  const [example] = tokens;
  if (example === undefined) {
    return [];
  }
  const [first = "", second = ""] = colors.themes;
  const values = (token: ColorToken): string[] => [
    `\`--${token.name}\``,
    ...colors.themes.map((theme) => colors.literal(token, theme)),
  ];
  const tokenTable = (rows: readonly ColorToken[]): string[] =>
    table(
      ["token", ...colors.themes, "usage"],
      rows.map((token) => [...values(token), cell(token.usage)]),
    );
  const apart = title === PALETTE ? RAMP : STATE;
  const plain = tokens.filter((token) => !apart.test(token.name));
  const gathered = tokens.filter((token) => apart.test(token.name));
  const others = colors.themes.slice(1).map((theme) => `"${theme}"`);
  return [
    {
      summary: counted(title, tokens.length),
      lines: [
        `## Color · ${title}`,
        "",
        ...use([
          `/* in a page’s CSS, in the ${first} theme: the token’s name, with its value from the same row of the table below as the fallback, so the page draws whether or not it links tokens.css */`,
          `color: var(--${example.name}, ${colors.literal(example, first)});`,
          `/* a page in another theme: link or inline tokens.css, put data-theme=${others.join(" or ")} on the element that wraps the page, and take each fallback from that theme’s column; where tokens.css cannot be linked, the value alone, from that theme’s column */`,
          `color: var(--${example.name}, ${colors.literal(example, second)});   /* the ${second} theme’s value */`,
          "/* on a slide, in a chart’s options, or anywhere else var() cannot go, and in an SVG attribute such as fill, which not every browser reads var() in: the value alone, from the column of the theme it is in */",
          `color: ${colors.literal(example, first)};`,
        ]),
        `### Tokens (${String(tokens.length)})`,
        "",
        ...(title === PALETTE
          ? [
              ...(plain.length === 0 ? [] : tokenTable(plain)),
              ...(gathered.length === 0 ? [] : rampTable(colors, gathered)),
            ]
          : [
              ...tokenTable(plain),
              ...(gathered.length === 0
                ? []
                : [
                    "**Interaction states** (same roles, suffixed):",
                    "",
                    ...table(["token", ...colors.themes], gathered.map(values)),
                  ]),
            ]),
      ],
    },
  ];
}

function colorSections(colors: Colors): Section[] {
  const roles = colors.tokens.map((token) => ({
    token,
    role: ROLES.find(([, names]) => names.test(token.name))?.[0] ?? PALETTE,
  }));
  return [...ROLES.map(([title]) => title), PALETTE].flatMap((title) =>
    colorSection(
      colors,
      title,
      roles.filter(({ role }) => role === title).map(({ token }) => token),
    ),
  );
}

function typeSection(type: TokensFile["type"]): Section {
  const styles = stylesOf(type);
  const [example] = styles;
  return {
    summary: "Type styles, families, font files",
    lines: [
      "## Type",
      "",
      ...(example === undefined
        ? []
        : [
            "Set text in one of the styles below: write its values from the Styles and Families tables, or, on a page that links or inlines tokens.css, prefer its variable, where the Styles table’s CSS column gives one.",
            "",
            ...use([
              "/* any surface: a style’s values from the Styles and Families tables */",
              `font: ${example.weight} ${example.size}/${example.lineHeight} ${type.families[example.family] ?? ""};`,
              BY_VARIABLE,
              `font: var(--text-${example.name});`,
              `font-family: var(--font-${example.family});   /* the family alone */`,
            ]),
            "### Styles",
            "",
            ...table(
              ["style", "CSS", "size / line", "weight", "family", "usage"],
              styles.map((style) => [
                `\`${style.name}\``,
                `\`.${style.name}\`, \`--text-${style.name}\``,
                `${style.size} / ${style.lineHeight}`,
                style.weight,
                `\`${style.family}\``,
                cell(style.usage),
              ]),
            ),
          ]),
      "### Families",
      "",
      ...table(
        ["family", "CSS variable", "stack"],
        Object.entries(type.families).map(([key, stack]) => [
          `\`${key}\``,
          `\`--font-${key}\``,
          `\`${stack}\``,
        ]),
      ),
    ],
  };
}

/** 간격이나 모서리의 절. `example` 은 첫 토큰으로 쓰는 예의 줄이다. */
function familySection(
  title: string,
  family: TokenFamily,
  example: (token: Token) => readonly string[],
): Section[] {
  const [first] = family.tokens;
  if (first === undefined) {
    return [];
  }
  return [
    {
      summary: counted(title, family.tokens.length),
      lines: [
        `## ${title}`,
        "",
        ...use(example(first)),
        `### Tokens (${String(family.tokens.length)})`,
        "",
        ...table(
          ["token", "value", "usage"],
          family.tokens.map((token) => [`\`--${token.name}\``, token.value, cell(token.usage)]),
        ),
      ],
    },
  ];
}

function cardCopy(file: TokensFile): string {
  const sections = [
    ...colorSections(colorsOf(file.color)),
    typeSection(file.type),
    ...familySection("Spacing", file.spacing, (token) => [
      "/* any surface: a token’s value from the table below */",
      `padding: ${token.value};`,
      "/* a page that links or inlines tokens.css: prefer the token’s name, so that a change to tokens.css reaches the page */",
      `padding: var(--${token.name});`,
    ]),
    ...familySection("Radius", file.radius, (token) => [
      `/* any surface: a token’s value from the table below (--${token.name}: ${token.value}) */`,
      `/* a page that links or inlines tokens.css: prefer var(--${token.name}), so that a change to tokens.css reaches the page */`,
    ]),
  ];
  return [
    "<!-- @generated by the Design System type on every save and build — do not edit -->",
    "# Tokens",
    "",
    `Every token of the system, a section per group: ${sections.map(({ summary }) => summary).join("; ")}.`,
    "",
    ...sections.flatMap(({ lines }) => lines),
  ].join("\n");
}

/** `tokens.json` 의 사본 둘. 산출 폴더 안의 경로마다의 글이다. 색에 닿지 않는 토큰이 있으면 `input` 오류다. */
export function tokenCopies(file: TokensFile): ReadonlyMap<string, string> {
  return new Map([
    [CSS_COPY, cssCopy(file)],
    [CARD_COPY, cardCopy(file)],
  ]);
}

/** 아티팩트 경로 `path` 가 디자인 토큰 사본의 자리인가. */
export function isTokenCopy(path: string): boolean {
  return PAGE_MARKS.has(path);
}

/** 아티팩트의 `path` 에서 받은 글이 페이지가 지은 사본인가. 첫머리의 표지로 가른다. */
export function isPageCopy(path: string, text: string): boolean {
  return PAGE_MARKS.get(path)?.test(text) ?? false;
}
