// 아직 덜 온 글에서 지금 그려도 되는 앞부분을 정한다(ADR 0075 결정 "덜 온 모양은 끝부분만 감춘다", answer-streaming 명세
// "덜 온 모양을 감추는 규칙"). 마크다운 부품의 `stage="arriving"` 이 쓴다. 규칙을 잰 것은
// `.scratch/answer-streaming/probes/markdown_prefixes/` 이다.
//
// 원문의 뒤를 자르기만 한다. 닫는 기호를 지어 붙이지 않는다. 다 온 줄을 앞에서부터 한 번 읽어 마지막 줄이 놓인 자리(문단, 표,
// 코드 블록)를 알고, 그 자리에서 모양이 아직 잡히지 않은 첫 기호부터 감춘다. 글 길이에 비례하는 시간에 돌고 재귀를 쓰지 않는다.
//
// 마지막 줄을 통째로 감추는 때(다음 글자나 다음 줄이 와야 무엇인지 안다)
// - 줄 머리의 표시만 왔다(`#`, `-`, `1.`, `>`, `[1]`, 문단 아래의 `---`). 내용이 한 글자 오면 보인다.
// - 코드 블록을 여는 줄과 닫는 줄. 여는 줄은 안의 첫 글자가 올 때, 닫는 줄은 줄이 바뀔 때 보인다.
// - `|` 로 시작하는 줄. 다음 줄이 칸 수가 같은 구분 줄로 다 오면 표로, 아닌 것이 분명해지면 글자로 보인다.
// - "출처" 표지. 다음 줄에 내용이 한 글자 오면 보인다.
// - 참조 링크의 정의(`[r]: https://…`). 줄이 바뀌면 읽는다. 주소가 다음 줄에 오면 그 줄이 바뀔 때까지다.
//
// 줄 안에서 여는 기호부터 감추는 때(짝이 오거나 그 문단, 제목, 표의 칸이 끝나면 보인다)
// - 굵게와 기울임의 별표, 취소선의 `~~`, 줄 안 코드의 역따옴표, 대괄호(링크, 이미지, 문장 끝 번호), 꺾쇠(주소, HTML).
// - 글의 맨 끝에 온 역슬래시, `!`, `&` 로 시작한 문자 참조.
//
// 기다리지 않는 것: 밑줄(부품이 밑줄 강조를 늘 글자로 둔다, `literal-marks.ts`), 물결표 하나(`1~3개월`), 앞이 글자나 숫자인
// 별표 하나(`2*3`, `가로*세로`), 바로 뒤가 공백이거나 닫는 괄호·마침표 같은 문장부호인 별표(`5 * 3`, `(*)`, `*.txt`). 다만
// 맨 끝의 별표 하나와 물결표 하나는 둘이 될 수 있어 다음 글자까지 기다린다.
//
// 맨 끝에 붙은 주소는 여기서 다루지 않는다. 글자로 보이되 링크가 되지 않아야 해서 자르기로 되지 않는다(`trailing-address.ts`).

/** 지금까지 온 글 가운데 지금 그려도 되는 앞부분. 줄 끝을 `\n` 으로 맞춘 글(`normalizeLineEnds`)을 받는다. */
export function settled(text: string): string {
  const blocks = new Blocks();
  let start = 0;
  for (let end = text.indexOf("\n"); end !== -1; end = text.indexOf("\n", start)) {
    blocks.read(text.slice(start, end), start);
    start = end + 1;
  }
  return text.slice(0, blocks.cut(text, start));
}

// ---- 줄 ----

/** 줄 머리의 인용과 목록 표시, 그리고 공백. 목록 표시는 뒤에 공백이 온 것만이다. */
const CONTAINER = /^(?:[ \t]*(?:>|(?:[-*+]|\d{1,9}[.)])(?=[ \t])))*[ \t]*/;

interface Line {
  /** 인용과 목록 표시를 지난 자리. */
  readonly content: number;
  /** 두른 인용의 겹 수. */
  readonly quotes: number;
  /** 목록 항목이 시작하는 줄인가. */
  readonly item: boolean;
  /**
   * 표시 뒤의 글. 이어진 빈칸은 하나로 접고 끝의 빈칸은 뗐다. 아래 정규식은 모두 이 글을 본다. 빈칸이 놓일 자리가 여럿인
   * 정규식이 빈칸이 길게 이어진 줄에서 제곱으로 느려지지 않게 하려는 것이다.
   */
  readonly gist: string;
}

function readLine(line: string): Line {
  const marks = CONTAINER.exec(line)?.[0] ?? "";
  return {
    content: marks.length,
    quotes: marks.split(">").length - 1,
    item: /[-*+.)]/.test(marks),
    gist: line
      .slice(marks.length)
      .replace(/[ \t]+/g, " ")
      .trimEnd(),
  };
}

/** 표시만 있는 줄(빈 줄도 든다). 제목, 목록, 가로줄, 밑줄 친 제목, `[1] …` 줄의 처음이거나 그냥 글자다. */
const MARKS_ONLY =
  /^(?:#{1,6}(?: #+)?|\+|\d{1,9}[.)]?|=+|-(?: ?-)*|\*(?: ?\*)*|_(?: ?_)*|\[\d*\]?)?$/;
const HEADING = /^(#{1,6}) /;
const FENCE = /^(`{3,}|~{3,}(?!~))[^`]*$/;
/** 표의 구분 줄이거나 그 앞부분. */
const DELIMITER_ROW = /^[|:\- ]*$/;
/** 칸의 내용이 아직 없는 표의 줄. */
const EMPTY_ROW = /^[| ]*$/;
/** 출처 덩이의 표지이거나 그 앞부분. 부품이 표지로 보는 꼴은 `sources.ts` 가 정한다. */
const LABEL = /^(?:#{1,6} )?\*{0,3}출(?:처 ?[:：]? ?\*{0,3})?$/;
/** 참조 링크의 정의이거나 그 앞부분. 각주(`[^1]: 글`)는 부품이 글자로 두므로 들지 않는다. */
const DEFINITION = /^\[(?!\^)(?:\\.|[^[\]\\])+\]: ?\S*(?: ["'(].*)?$/;
/** 정의의 주소가 아직 없는 줄(`[r]:`). 주소는 다음 줄에 올 수 있다. */
const DEFINITION_WITHOUT_ADDRESS = /\]:$/;
/** 앞줄이 주소 없는 정의일 때 그 주소이거나 주소와 제목인 줄. */
const ADDRESS = /^\S+(?: ["'(].*)?$/;

// ---- 블록 ----

interface Fence {
  readonly mark: string;
  readonly start: number;
  readonly quotes: number;
  /** 여는 줄에서 울타리 글자가 선 칸. 인용 표시를 지난 자리부터 센다. */
  readonly column: number;
  /** 안에 글이 아직 없는가. */
  blank: boolean;
}

/** 다 온 줄들을 읽어 다음 줄이 어디에 놓이는지 안다. */
class Blocks {
  /** 열린 코드 블록. */
  private fence: Fence | null = null;
  /** 아직 끝나지 않은 문단. 목록 항목의 글도 문단이다. */
  private paragraph: { readonly start: number; readonly quotes: number } | null = null;
  /** 표 안이면 그 표를 두른 인용의 겹 수. */
  private table: number | null = null;
  /** 바로 앞줄이 표의 머리일 수 있으면 그 줄의 시작과 칸의 수. */
  private header: { readonly start: number; readonly cells: number } | null = null;
  /** 바로 앞 블록이 출처 덩이의 표지이면 그 줄의 시작. */
  private label: number | null = null;
  /** 바로 앞줄이 주소 없는 정의이면 그 줄의 시작. */
  private definition: number | null = null;

  /** 다 온 줄 하나를 읽는다. */
  read(raw: string, start: number): void {
    const line = readLine(raw);
    const { gist, quotes } = line;
    if (this.fence !== null && quotes >= this.fence.quotes) {
      if (fenceRun(raw, this.fence) >= this.fence.mark.length) this.fence = null;
      else if (raw.trim() !== "") this.fence.blank = false;
      return;
    }
    this.fence = null;
    const { header, definition } = this;
    this.header = null;
    this.definition = null;
    if (definition !== null && ADDRESS.test(gist)) return;
    if (MARKS_ONLY.test(gist)) {
      this.leave();
      return;
    }
    this.label = isLabel(line) ? start : null;
    const mark = FENCE.exec(gist)?.[1];
    if (mark !== undefined) {
      this.leave();
      const column = unquoted(raw, quotes).indexOf(mark.charAt(0));
      this.fence = { mark, start, quotes, column, blank: true };
    } else if (HEADING.test(gist)) {
      this.leave();
    } else if (DELIMITER_ROW.test(gist) && cellCount(gist) === header?.cells) {
      this.leave();
      this.table = quotes;
    } else if (!this.isRow(line)) {
      this.table = null;
      if (this.begins(line)) {
        if (DEFINITION.test(gist)) {
          if (DEFINITION_WITHOUT_ADDRESS.test(gist)) this.definition = start;
          return;
        }
        this.paragraph = { start: start + line.content, quotes };
      }
      if (gist.startsWith("|")) this.header = { start, cells: cellCount(gist) };
    }
  }

  /** 줄 끝이 아직 오지 않은 마지막 줄까지 보고 자를 자리를 정한다. */
  cut(text: string, start: number): number {
    const raw = text.slice(start);
    const line = readLine(raw);
    if (this.fence !== null && (raw === "" || line.quotes >= this.fence.quotes)) {
      const closing = fenceRun(raw, this.fence) > 0;
      if (this.fence.blank && (closing || raw.trim() === "")) return this.fence.start;
      return closing ? start : text.length;
    }
    // 덜 온 주소가 눌리지 않게, 주소를 쓰는 줄은 주소 없는 정의의 줄부터 감춘다.
    if (this.definition !== null) return this.open(text, this.definition);
    if (this.header !== null && DELIMITER_ROW.test(line.gist)) {
      return this.open(text, this.header.start);
    }
    if (this.isUnknown(line)) return this.open(text, this.label ?? start);
    const from = this.textStart(line, raw, start);
    const at = from + unresolved(text.slice(from));
    return at === text.length ? at : this.withoutBareMarks(text, at, start);
  }

  private leave(): void {
    this.paragraph = null;
    this.table = null;
  }

  private isRow(line: Line): boolean {
    return this.table === line.quotes && !line.item;
  }

  /** 이 줄에서 새 문단이 시작하는가. 아니면 앞 문단이 이어진다. */
  private begins(line: Line): boolean {
    return this.paragraph === null || line.item || line.quotes > this.paragraph.quotes;
  }

  /** 마지막 줄이 무엇인지 아직 알 수 없어 통째로 감출 것인가. */
  private isUnknown(line: Line): boolean {
    const { gist } = line;
    if (MARKS_ONLY.test(gist) || FENCE.test(gist) || isLabel(line)) return true;
    if (this.isRow(line)) return EMPTY_ROW.test(gist);
    return gist.startsWith("|") || (this.begins(line) && DEFINITION.test(gist));
  }

  /** `end` 부터 감춘다. 그 앞의 문단에 짝이 오지 않은 기호가 있으면 거기서부터다. */
  private open(text: string, end: number): number {
    if (this.paragraph === null || this.paragraph.start >= end) return end;
    const { start } = this.paragraph;
    const at = start + unresolved(text.slice(start, end));
    if (at === end) return end;
    // 항목이나 인용 줄의 첫 글자부터 감추면 표시만 남아 빈 글머리표나 빈 인용이 그려진다.
    const head = lineStart(text, at);
    return isBare(text.slice(head, at)) ? head : at;
  }

  /** 줄 안 기호를 찾기 시작할 자리. 표의 줄은 마지막 칸, 제목은 `#` 뒤, 그 밖에는 문단의 처음이다. */
  private textStart(line: Line, raw: string, start: number): number {
    const content = start + line.content;
    if (this.isRow(line)) return content + lastCell(raw.slice(line.content));
    const heading = HEADING.exec(line.gist)?.[1];
    if (heading !== undefined) return content + heading.length;
    return this.paragraph === null || this.begins(line) ? content : this.paragraph.start;
  }

  /** 자른 뒤 그 줄에 표시만 남으면(`- `, `1. `, `| `) 그 줄도 감춘다. */
  private withoutBareMarks(text: string, at: number, lastStart: number): number {
    const start = lineStart(text, at);
    if (!isBare(text.slice(start, at))) return at;
    return start === lastStart ? this.open(text, this.label ?? start) : start;
  }
}

/** 자리 `at` 이 든 줄이 시작하는 자리. */
function lineStart(text: string, at: number): number {
  return text.lastIndexOf("\n", at - 1) + 1;
}

/** 표시만 있고 내용이 없는 줄인가. */
function isBare(line: string): boolean {
  const { gist } = readLine(line);
  return MARKS_ONLY.test(gist) || EMPTY_ROW.test(gist);
}

/** 출처 덩이의 표지는 인용이나 목록 안에 있지 않은 줄이다. */
function isLabel(line: Line): boolean {
  return line.quotes === 0 && !line.item && LABEL.test(line.gist);
}

/** 인용 표시 `quotes` 겹을 지난 나머지. */
function unquoted(raw: string, quotes: number): string {
  let rest = raw;
  for (let depth = 0; depth < quotes; depth += 1) rest = rest.replace(/^[ \t]*> ?/, "");
  return rest;
}

/**
 * 코드 블록 안의 줄이 닫는 울타리이거나 그 앞부분이면 울타리 글자의 수. 아니면 0 이다. 블록을 두른
 * 인용만 벗긴다. 코드 내용의 `>` 와, 여는 울타리보다 네 칸 넘게 들여쓴 줄은 닫는 울타리가 아니다.
 */
function fenceRun(raw: string, fence: Fence): number {
  const rest = unquoted(raw, fence.quotes);
  if (rest.length - rest.trimStart().length > fence.column + 3) return 0;
  const run = rest.trim();
  return run !== "" && run === fence.mark.charAt(0).repeat(run.length) ? run.length : 0;
}

/** 칸을 나누는 세로줄의 자리들. 역슬래시로 쓴 세로줄은 칸을 나누지 않는다. */
function barsOf(row: string): readonly number[] {
  const bars: number[] = [];
  for (let at = 0; at < row.length; at += 1) {
    if (row[at] === "\\") at += 1;
    else if (row[at] === "|") bars.push(at);
  }
  return bars;
}

/** 표의 줄에서 마지막 칸이 시작하는 자리. */
function lastCell(row: string): number {
  return (barsOf(row).at(-1) ?? -1) + 1;
}

/** 표의 줄에 든 칸의 수. 줄의 처음과 끝에 있는 세로줄은 세지 않는다. 머리 줄과 구분 줄의 수가 다르면 표가 아니다. */
function cellCount(row: string): number {
  return barsOf(row).filter((at) => at > 0 && at < row.length - 1).length + 1;
}

// ---- 줄 안 ----

const SPACE = /\s/;
const WORD = /[\p{L}\p{N}]/u;
const DIGIT = /\d/;
/** 모양을 만들 수 있는 기호. 이어진 역따옴표, 별표, 물결표는 한 묶음이다. */
const MARK = /\\|`+|\*+|~+|!\[|!$|\[|\]|<|&/g;
/** 바로 뒤가 이 글자인 별표는 여는 기호로 보지 않는다. */
const NOT_OPENING = /[\s\p{Pe}\p{Pf}.,;:!?%/]/u;
/** 다 온 꺾쇠(HTML 태그와 `<주소>`). 안의 기호는 마크다운이 아니다. */
const ANGLE = /<[/!A-Za-z][^<>]*>/y;
/** 쓰고 있는 꺾쇠. 주소이거나 태그일 수 있는 동안만 맞는다. */
const ANGLE_BEGUN =
  /<(?:[A-Za-z][A-Za-z0-9+.-]*:[^\s<>]*|\/?(?:[A-Za-z][!-;=?-~]*(?:\s+(?:[A-Za-z_:/][^<>]*)?)?)?)$/y;
const ENTITY_BEGUN = /&(?:#(?:\d{0,7}|[xX][0-9A-Fa-f]{0,6})|[A-Za-z][A-Za-z0-9]{0,31})?$/y;
/** 링크 주소 안에서 겹칠 수 있는 괄호의 수(CommonMark 파서의 한도). */
const MAX_PARENS = 32;

/** 문단(제목, 표의 칸) 하나의 글에서 모양이 아직 잡히지 않은 첫 자리. 모두 잡혔으면 글의 길이다. */
function unresolved(body: string): number {
  const openers = new Openers();
  const ticks = new TickRuns(body);
  const closers = new TitleClosers(body);
  const inked = body.trimEnd().length;
  let at = 0;
  for (;;) {
    MARK.lastIndex = at;
    const found = MARK.exec(body);
    if (found === null) return openers.first(body.length);
    const start = found.index;
    const [mark] = found;
    const end = start + mark.length;
    at = end;
    switch (mark.charAt(0)) {
      case "\\":
        // 뒤에 글자가 오기 전에는 줄 끝의 강제 줄바꿈인지, 다음 글자를 글자로 두는 표시인지 알 수 없다.
        if (end >= inked) return openers.first(start);
        at = end + 1;
        break;
      case "`": {
        const close = ticks.next(mark.length, end);
        if (close !== undefined) at = close + mark.length;
        else return openers.first(start);
        break;
      }
      case "<":
        if (matchAt(ANGLE_BEGUN, body, start) > 0) return openers.first(start);
        at = start + Math.max(1, matchAt(ANGLE, body, start));
        break;
      case "&":
        if (matchAt(ENTITY_BEGUN, body, start) > 0) return openers.first(start);
        break;
      case "!":
        if (mark === "!") return openers.first(start);
        openers.open("[", start);
        break;
      case "[":
        openers.open("[", start);
        break;
      case "]": {
        const next = closeBracket(openers, closers, body, start);
        if (next === null) return openers.first(openers.nearest("[") ?? start);
        at = next;
        break;
      }
      case "*":
        readStars(openers, body, start, end);
        break;
      default:
        readTildes(openers, body, start, end);
    }
  }
}

type Opener = "*" | "**" | "~~" | "[";

/** 아직 짝이 오지 않은 여는 기호들. 종류마다 온 차례로 자리를 쌓는다. */
class Openers {
  private readonly stacks: Readonly<Record<Opener, number[]>> = {
    "*": [],
    "**": [],
    "~~": [],
    "[": [],
  };

  open(kind: Opener, at: number): void {
    this.stacks[kind].push(at);
  }

  nearest(kind: Opener): number | undefined {
    return this.stacks[kind].at(-1);
  }

  /** 가장 가까운 여는 기호를 닫는다. 그 안에서 열린 것은 짝이 엇갈리므로 함께 버린다. */
  close(kind: Opener): void {
    const opener = this.stacks[kind].pop();
    if (opener === undefined) return;
    for (const stack of Object.values(this.stacks)) {
      while ((stack.at(-1) ?? -1) > opener) stack.pop();
    }
  }

  /** 가장 가까운 여는 기호 하나를 글자로 둔다. 그 안에서 열린 것은 그대로 기다린다. */
  drop(kind: Opener): void {
    this.stacks[kind].pop();
  }

  /** 기다리는 것 가운데 맨 앞의 자리. 없으면 `end`. */
  first(end: number): number {
    return Math.min(end, ...Object.values(this.stacks).map((stack) => stack[0] ?? end));
  }
}

/** 역따옴표 묶음의 자리를 길이마다 모은 것. 줄 안 코드는 여는 묶음과 길이가 같은 다음 묶음이 닫는다. */
class TickRuns {
  private readonly runs = new Map<number, number[]>();

  constructor(body: string) {
    for (const match of [...body.matchAll(/`+/g)].reverse()) {
      const width = match[0].length;
      const same = this.runs.get(width);
      if (same === undefined) this.runs.set(width, [match.index]);
      else same.push(match.index);
    }
  }

  /** `from` 이나 그 뒤에서 길이가 `width` 인 첫 묶음. 지난 것은 버리므로 `from` 은 늘기만 해야 한다. */
  next(width: number, from: number): number | undefined {
    const same = this.runs.get(width);
    while ((same?.at(-1) ?? from) < from) same?.pop();
    return same?.at(-1);
  }
}

/** 자리 `at` 에서 맞은 글자 수. 맞지 않으면 0 이다. 정규식에는 `y` 깃발이 있어야 한다. */
function matchAt(pattern: RegExp, body: string, at: number): number {
  pattern.lastIndex = at;
  return pattern.exec(body)?.[0].length ?? 0;
}

/** 닫는 대괄호를 읽고 이어 볼 자리를 낸다. 링크인지 아직 알 수 없으면 null 이다. */
function closeBracket(
  openers: Openers,
  closers: TitleClosers,
  body: string,
  at: number,
): number | null {
  if (openers.nearest("[") === undefined) return at + 1;
  if (at + 1 === body.length) return null;
  if (body[at + 1] === "(") {
    const end = resourceEnd(body, closers, at + 1);
    if (end === "begun") return null;
    if (end !== null) {
      openers.close("[");
      return end;
    }
  }
  openers.drop("[");
  return at + 1;
}

/** 링크 글 뒤의 `(주소 "제목")` 이 끝나는 자리. 쓰고 있는 중이면 "begun", 링크의 꼴이 아니면 null 이다. */
function resourceEnd(body: string, closers: TitleClosers, open: number): number | "begun" | null {
  let at = skipSpaces(body, open + 1);
  let depth = 0;
  for (; at < body.length; at += 1) {
    const char = body.charAt(at);
    if (SPACE.test(char)) break;
    if (char === "\\") at += 1;
    else if (char === "(") depth += 1;
    else if (char === ")" && depth === 0) return at + 1;
    else if (char === ")") depth -= 1;
    if (depth > MAX_PARENS) return null;
  }
  at = skipSpaces(body, at);
  if (at >= body.length) return "begun";
  if (depth > 0) return null;
  if (body[at] === ")") return at + 1;
  const quote = body[at] === "(" ? ")" : body[at];
  if (quote !== '"' && quote !== "'" && quote !== ")") return null;
  at = closers.after(quote, at + 1);
  if (at >= body.length) return "begun";
  return body[at] === ")" ? at + 1 : null;
}

/**
 * 링크 제목을 닫는 글자(`"`, `'`, `)`)의 자리. 앞의 역슬래시가 짝수 개인 것만이다. 링크마다 글 끝까지 다시 찾으면 닫는 괄호가
 * 끝에만 있는 글에서 제곱으로 느려지므로, 글자마다 한 번 모아 둔다. `from` 은 늘기만 해야 한다.
 */
class TitleClosers {
  private readonly found = new Map<string, number[]>();
  /** 닫는 글자의 자리마다, 그 뒤의 빈칸을 지난 자리. 여러 링크가 같은 닫는 글자를 만나도 빈칸은 한 번만 지난다. */
  private readonly past = new Map<number, number>();
  private readonly body: string;

  constructor(body: string) {
    this.body = body;
  }

  /** `from` 이나 그 뒤의 첫 닫는 글자를 지나고 빈칸도 지난 자리. 닫는 글자가 없으면 글의 길이를 넘는다. */
  after(quote: string, from: number): number {
    const close = this.next(quote, from);
    let rest = this.past.get(close);
    if (rest === undefined) {
      rest = skipSpaces(this.body, close + 1);
      this.past.set(close, rest);
    }
    return rest;
  }

  /** `from` 이나 그 뒤의 첫 자리. 없으면 글의 길이다. */
  private next(quote: string, from: number): number {
    let left = this.found.get(quote);
    if (left === undefined) {
      left = unescapedPositions(this.body, quote).reverse();
      this.found.set(quote, left);
    }
    while ((left.at(-1) ?? from) < from) left.pop();
    return left.at(-1) ?? this.body.length;
  }
}

/** 역슬래시로 쓰지 않은 `char` 의 자리들. */
function unescapedPositions(body: string, char: string): number[] {
  const positions: number[] = [];
  for (let at = 0; at < body.length; at += 1) {
    if (body[at] === "\\") at += 1;
    else if (body[at] === char) positions.push(at);
  }
  return positions;
}

function skipSpaces(body: string, from: number): number {
  let at = from;
  while (at < body.length && SPACE.test(body.charAt(at))) at += 1;
  return at;
}

/** 별표 묶음을 읽는다. 부품이 되살리는 느슨한 짝짓기(`unclosed-emphasis.ts`)처럼 닫는 쪽은 앞이 공백만 아니면 된다. */
function readStars(openers: Openers, body: string, start: number, end: number): void {
  const width = end - start;
  const last = end === body.length;
  const before = body[start - 1];
  if (before !== undefined && !SPACE.test(before) && closesStars(openers, width, { last })) return;
  if (!last && (width > 3 || !opensStars(before, body.charAt(end), width))) return;
  if (width !== 2) openers.open("*", start);
  if (width !== 1) openers.open("**", start);
}

/** 별표 묶음이 앞의 여는 별표를 닫으면 닫고 참을 낸다. */
function closesStars(
  openers: Openers,
  width: number,
  { last }: { readonly last: boolean },
): boolean {
  const lone = openers.nearest("*") ?? -1;
  const pair = openers.nearest("**") ?? -1;
  if (width === 3 && Math.max(lone, pair) >= 0) {
    openers.close(lone > pair ? "*" : "**");
    openers.close(lone > pair ? "**" : "*");
    return true;
  }
  if (width > 2) return false;
  const [own, other] = width === 1 ? [lone, pair] : [pair, lone];
  // 맨 끝의 묶음은 더 길어질 수 있다. 다른 길이의 별표가 안쪽에 열려 있으면 `***` 를 쓰는 중일 수 있어 기다린다.
  if (own < 0 || (last && other > own)) return false;
  openers.close(width === 1 ? "*" : "**");
  return true;
}

/** 뒤에 글자가 온 별표 묶음을 여는 기호로 보고 기다릴 것인가. */
function opensStars(before: string | undefined, after: string, width: number): boolean {
  if (NOT_OPENING.test(after)) return false;
  if (before === undefined || !WORD.test(before)) return true;
  return width > 1 && !(DIGIT.test(before) && DIGIT.test(after));
}

/** 물결표 묶음을 읽는다. 둘일 때만 취소선으로 보고 기다린다. 맨 끝의 하나는 둘이 될 수 있어 한 글자만 기다린다. */
function readTildes(openers: Openers, body: string, start: number, end: number): void {
  const width = end - start;
  const last = end === body.length;
  if (width > 2 || (width === 1 && !last)) return;
  const before = body[start - 1] ?? " ";
  if (width === 2 && openers.nearest("~~") !== undefined && !SPACE.test(before)) {
    // 닫는 `~~` 앞이 문장부호이면 뒤에 글자가 붙는 순간 취소선이 아니게 된다(`~~취소(예)~~는`). 그래서 한 글자를 기다린다.
    if (!last || WORD.test(before)) openers.close("~~");
    return;
  }
  if (last || !SPACE.test(body.charAt(end))) openers.open("~~", start);
}
